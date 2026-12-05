import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { hashPassword, normalizeIranMobile, revokeAllUserSessions } from '../auth.ts';
import { MasterKeyMissingError } from '../crypto.ts';
import {
  CrmSystemSettings,
  db,
  getCrmSystemSettings,
  getEntitlementMatrix,
  getSiteSettings,
  HOMEPAGE_SECTION_KEYS,
  HomepageSectionKey,
  logAudit,
  purgeExpiredAuditLogs,
  recomputePlaceRating,
  runMaintenanceSweep,
  setSetting,
} from '../db.ts';
import {
  AuthedRequest,
  csvCell,
  getClientIp,
  noStoreCache,
  requireAdmin,
  requireOwnerAdmin,
  requirePermission,
} from '../middleware.ts';
import {
  CRM_ROLES,
  getFullRbacMatrix,
  normalizeRole,
  PERMISSION_CATALOG,
  roleRequiresTwoFactor,
  STAFF_ROLES,
  updateRolePermissions,
} from '../rbac.ts';
import {
  deleteVaultSecret,
  isAllowedSecretKey,
  listVaultSecretStatuses,
  rotateAllVaultSecrets,
  setVaultSecret,
} from '../secrets.ts';
import { crmPhase2Router } from './crmPhase2.ts';
import { crmPhase3Router } from './crmPhase3.ts';
import { crmPhase4Router } from './crmPhase4.ts';
import { crmPhase5Router } from './crmPhase5.ts';
import { crmPhase6Router } from './crmPhase6.ts';
import { adminCityLifeRouter } from './cityLife.ts';
import { adminFieldRegistryRouter } from './fieldRegistry.ts';
import { adminKnowledgeRouter } from './knowledge.ts';
import { adminThreeLayerOpsRouter } from './threeLayerOps.ts';

export const adminRouter = Router();
adminRouter.use(noStoreCache, requireAdmin);
adminRouter.use(adminFieldRegistryRouter);
adminRouter.use(adminKnowledgeRouter);
adminRouter.use(adminCityLifeRouter);
adminRouter.use(adminThreeLayerOpsRouter);
adminRouter.use(crmPhase2Router);
adminRouter.use(crmPhase3Router);
adminRouter.use(crmPhase4Router);
adminRouter.use(crmPhase5Router);
adminRouter.use(crmPhase6Router);

// ============================================================================
// Dashboard Overview (any authenticated active staff with 2FA satisfied)
// ============================================================================

adminRouter.get('/overview', (req: AuthedRequest, res) => {
  runMaintenanceSweep();
  const stats = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM places) AS total_places,
      (SELECT COUNT(*) FROM places WHERE place_type = 'online_business') AS online_places,
      (SELECT COUNT(*) FROM places WHERE visibility_status = 'temp_hidden') AS temp_hidden_places,
      (SELECT COUNT(*) FROM places WHERE visibility_status = 'page_blocked') AS page_blocked_places,
      (SELECT COUNT(*) FROM owners) AS total_owners,
      (SELECT COUNT(*) FROM owners WHERE is_blocked = 1) AS blocked_owners,
      (SELECT COUNT(*) FROM leads WHERE status = 'open' AND merged_into_lead_id IS NULL) AS new_leads,
      (SELECT COUNT(*) FROM branches WHERE status = 'pending') AS pending_branches,
      (SELECT COUNT(*) FROM ownership_claims WHERE status = 'pending') AS pending_claims,
      (SELECT COUNT(*) FROM tickets WHERE status IN ('open', 'in_progress')) AS open_tickets,
      (SELECT COUNT(*) FROM tickets WHERE category = 'violation_report' AND status != 'closed') AS open_violations,
      (SELECT COUNT(*) FROM violation_reports WHERE status IN ('open', 'reviewing')) AS open_reports,
      (SELECT COUNT(*) FROM reviews WHERE status = 'pending') AS pending_reviews,
      (
        (SELECT COALESCE(SUM(amount_toman), 0) FROM transactions WHERE status = 'paid') +
        (SELECT COALESCE(SUM(amount_toman), 0) FROM payments WHERE status = 'paid' AND (idempotency_key IS NULL OR idempotency_key NOT LIKE 'tx:%'))
      ) AS total_revenue,
      (SELECT COUNT(*) FROM transactions WHERE status = 'verify_pending') AS verify_pending_transactions,
      (SELECT COUNT(*) FROM subscriptions WHERE status = 'active' AND ends_at > datetime('now')) AS active_subscriptions,
      (SELECT COUNT(*) FROM tasks WHERE status IN ('open', 'in_progress')) AS open_tasks,
      (SELECT COUNT(*) FROM contact_messages WHERE status = 'new') AS new_contacts,
      (SELECT COUNT(*) FROM suggestions WHERE status IN ('submitted', 'in_review')) AS pending_suggestions,
      (SELECT COUNT(*) FROM users WHERE role IN ('owner_admin','manager','content_manager','researcher','translator','media_editor','sales','support','editor') AND is_active = 1) AS active_staff
  `).get();

  const recentLogs = req.user!.permissions.includes('audit.read')
    ? db.prepare('SELECT id, uuid, actor_name, actor_role, action, ref_type, ref_id, details, ip_address, created_at FROM audit_logs ORDER BY id DESC LIMIT 12').all()
    : [];

  res.json({ stats, recent_logs: recentLogs });
});

// ============================================================================
// PHASE 1 CORE GOVERNANCE: RBAC Matrix, Staff Users, Secrets Vault, System Settings, Audit Logs
// ============================================================================

adminRouter.get('/rbac/matrix', requirePermission('user.read'), (req: AuthedRequest, res) => {
  res.json({
    roles: CRM_ROLES,
    catalog: PERMISSION_CATALOG,
    matrix: getFullRbacMatrix(db),
    canEdit: req.user!.role === 'owner_admin',
  });
});

const rbacUpdateSchema = z.object({
  role: z.enum([
    'manager',
    'content_manager',
    'researcher',
    'translator',
    'media_editor',
    'sales',
    'support',
    'editor',
  ]),
  permissions: z.array(z.string()).max(100),
});

adminRouter.put('/rbac/matrix', requireOwnerAdmin, (req: AuthedRequest, res) => {
  const parsed = rbacUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'داده ماتریس دسترسی نامعتبر است.' });
    return;
  }

  const result = updateRolePermissions(db, req.user!.role, parsed.data.role, parsed.data.permissions);
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'rbac_matrix_updated',
    refType: 'role',
    refId: parsed.data.role,
    details: `به‌روزرسانی مجوزهای نقش ${parsed.data.role}`,
    diff: { role: parsed.data.role, before: result.before, after: result.after },
    ip: getClientIp(req),
  });

  res.json({ ok: true, matrix: getFullRbacMatrix(db), message: `مجوزهای نقش «${parsed.data.role}» ذخیره شد.` });
});

// Staff & Steward User Management (STRICT protection against deleting or demoting owner_admin!)
adminRouter.get('/staff', requirePermission('user.read'), (_req, res) => {
  const rows = db.prepare(`
    SELECT u.id, u.uuid, u.name, u.email, u.phone, u.role, u.is_active, u.totp_enabled,
           u.steward_organization_id, org.name_fa AS steward_organization_name,
           u.last_login_at, u.created_at
    FROM users u
    LEFT JOIN organizations org ON org.id = u.steward_organization_id
    WHERE u.role IN ('owner_admin', 'manager', 'content_manager', 'researcher', 'translator', 'media_editor', 'sales', 'support', 'editor', 'steward')
    ORDER BY CASE u.role
      WHEN 'owner_admin' THEN 1
      WHEN 'manager' THEN 2
      WHEN 'content_manager' THEN 3
      WHEN 'researcher' THEN 4
      WHEN 'translator' THEN 5
      WHEN 'media_editor' THEN 6
      WHEN 'sales' THEN 7
      WHEN 'support' THEN 8
      WHEN 'editor' THEN 9
      WHEN 'steward' THEN 10
      ELSE 11 END, u.id ASC
  `).all() as Array<Record<string, unknown>>;

  const items = rows.map((u) => ({
    ...u,
    is_active: Number(u.is_active) === 1,
    totp_enabled: Number(u.totp_enabled) === 1,
    requires_2fa: roleRequiresTwoFactor(db, String(u.role)),
  }));

  res.json({ items });
});

const STAFF_OR_STEWARD_ROLES = [
  'owner_admin',
  'manager',
  'content_manager',
  'researcher',
  'translator',
  'media_editor',
  'sales',
  'support',
  'editor',
  'steward',
] as const;

const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(150),
  password: z.string().min(10, 'رمز عبور کارکنان باید حداقل ۱۰ کاراکتر باشد.').max(128),
  role: z.enum(STAFF_OR_STEWARD_ROLES),
  steward_organization_id: z.number().int().positive().nullable().optional(),
});

adminRouter.post('/staff', requirePermission('user.manage'), (req: AuthedRequest, res) => {
  const parsed = createStaffSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات کارمند نامعتبر است.' });
    return;
  }

  // Only owner_admin can create another owner_admin or manager
  if ((parsed.data.role === 'owner_admin' || parsed.data.role === 'manager') && req.user!.role !== 'owner_admin') {
    res.status(403).json({ error: 'فقط مدیر اصلی (owner_admin) مجاز به تعریف مدیر یا مدیر اصلی جدید است.' });
    return;
  }

  let stewardOrgId: number | null = null;
  if (parsed.data.role === 'steward') {
    if (!parsed.data.steward_organization_id) {
      res.status(400).json({ error: 'برای نقش متولی (steward) انتخاب نهاد متولی الزامی است.' });
      return;
    }
    const org = db.prepare('SELECT id FROM organizations WHERE id = ?').get(parsed.data.steward_organization_id);
    if (!org) {
      res.status(404).json({ error: 'نهاد متولی انتخاب‌شده یافت نشد.' });
      return;
    }
    stewardOrgId = parsed.data.steward_organization_id;
  }

  const email = parsed.data.email.toLowerCase();
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) {
    res.status(409).json({ error: 'این نشانی ایمیل قبلاً در سامانه ثبت شده است.' });
    return;
  }

  const uuid = crypto.randomUUID();
  const pwHash = hashPassword(parsed.data.password);
  const info = db.prepare(`
    INSERT INTO users (uuid, name, email, phone, password_hash, role, steward_organization_id, is_active, totp_enabled)
    VALUES (?, ?, ?, '', ?, ?, ?, 1, 0)
  `).run(uuid, parsed.data.name, email, pwHash, parsed.data.role, stewardOrgId);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'staff_user_created',
    refType: 'user',
    refId: uuid,
    details: `ایجاد کارمند ${parsed.data.name} با نقش ${parsed.data.role}`,
    diff: { email, role: parsed.data.role, steward_organization_id: stewardOrgId },
    ip: getClientIp(req),
  });

  res.status(201).json({
    ok: true,
    id: Number(info.lastInsertRowid),
    uuid,
    message: 'حساب کارمند با رمزنگاری Argon2id ایجاد شد.',
  });
});

const updateStaffSchema = z.object({
  role: z.enum(STAFF_OR_STEWARD_ROLES).optional(),
  steward_organization_id: z.number().int().positive().nullable().optional(),
  is_active: z.boolean().optional(),
  reset_2fa: z.boolean().optional(),
  revoke_sessions: z.boolean().optional(),
});

adminRouter.patch('/staff/:id', requirePermission('user.manage'), (req: AuthedRequest, res) => {
  const targetId = Number(req.params.id);
  const parsed = updateStaffSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'داده نامعتبر است.' });
    return;
  }

  const target = db
    .prepare('SELECT id, uuid, name, email, role, is_active, totp_enabled FROM users WHERE id = ?')
    .get(targetId) as
    | { id: number; uuid: string; name: string; email: string; role: string; is_active: number; totp_enabled: number }
    | undefined;

  if (!target || (!STAFF_ROLES.includes(normalizeRole(target.role) as (typeof STAFF_ROLES)[number]) && normalizeRole(target.role) !== 'steward')) {
    res.status(404).json({ error: 'حساب کارمند یافت نشد.' });
    return;
  }

  const currentRole = normalizeRole(target.role);

  // HARD INVARIANT: owner_admin can NEVER be demoted or deactivated by anyone!
  if (currentRole === 'owner_admin') {
    if (parsed.data.role && parsed.data.role !== 'owner_admin') {
      res.status(403).json({ error: 'مدیر اصلی (owner_admin) هرگز قابل تنزل نقش نیست.' });
      return;
    }
    if (parsed.data.is_active === false) {
      res.status(403).json({ error: 'مدیر اصلی (owner_admin) قابل غیرفعال‌سازی نیست.' });
      return;
    }
    if (req.user!.role !== 'owner_admin') {
      res.status(403).json({ error: 'کاربران دیگر مجاز به تغییر حساب مدیر اصلی نیستند.' });
      return;
    }
  }

  // Non-owner_admin cannot promote someone to owner_admin or manager
  if (
    parsed.data.role &&
    (parsed.data.role === 'owner_admin' || parsed.data.role === 'manager') &&
    req.user!.role !== 'owner_admin'
  ) {
    res.status(403).json({ error: 'فقط مدیر اصلی می‌تواند نقش manager یا owner_admin اعطا کند.' });
    return;
  }

  const nextRole = parsed.data.role || currentRole;
  const nextActive = parsed.data.is_active !== undefined ? (parsed.data.is_active ? 1 : 0) : target.is_active;

  if (parsed.data.steward_organization_id !== undefined) {
    if (parsed.data.steward_organization_id !== null) {
      const org = db.prepare('SELECT id FROM organizations WHERE id = ?').get(parsed.data.steward_organization_id);
      if (!org) {
        res.status(404).json({ error: 'نهاد متولی انتخاب‌شده یافت نشد.' });
        return;
      }
    }
    db.prepare('UPDATE users SET role = ?, is_active = ?, steward_organization_id = ? WHERE id = ?').run(
      nextRole,
      nextActive,
      parsed.data.steward_organization_id,
      targetId
    );
  } else {
    db.prepare('UPDATE users SET role = ?, is_active = ? WHERE id = ?').run(nextRole, nextActive, targetId);
  }

  if (parsed.data.reset_2fa) {
    db.prepare(`
      UPDATE users
      SET totp_enabled = 0, totp_secret_enc = NULL, totp_iv = NULL, totp_tag = NULL, totp_key_version = NULL, totp_last_step = 0
      WHERE id = ?
    `).run(targetId);
    revokeAllUserSessions(targetId);
  } else if (parsed.data.revoke_sessions || nextActive === 0 || nextRole !== currentRole) {
    revokeAllUserSessions(targetId);
  }

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'staff_user_updated',
    refType: 'user',
    refId: target.uuid || target.id,
    details: `به‌روزرسانی حساب کارمند ${target.name}`,
    diff: {
      before: { role: currentRole, is_active: target.is_active === 1 },
      after: { role: nextRole, is_active: nextActive === 1, reset_2fa: Boolean(parsed.data.reset_2fa) },
    },
    ip: getClientIp(req),
  });

  res.json({ ok: true, message: 'تغییرات حساب کارمند ذخیره شد.' });
});

adminRouter.delete('/staff/:id', requirePermission('user.manage'), (req: AuthedRequest, res) => {
  const targetId = Number(req.params.id);
  const target = db.prepare('SELECT id, uuid, name, email, role FROM users WHERE id = ?').get(targetId) as
    | { id: number; uuid: string; name: string; email: string; role: string }
    | undefined;

  if (!target) {
    res.status(404).json({ error: 'حساب کارمند یافت نشد.' });
    return;
  }

  // HARD INVARIANT: owner_admin can NEVER be deleted!
  if (normalizeRole(target.role) === 'owner_admin') {
    res.status(403).json({ error: 'مدیر اصلی (owner_admin) هرگز قابل حذف نیست.' });
    return;
  }

  if (normalizeRole(target.role) === 'manager' && req.user!.role !== 'owner_admin') {
    res.status(403).json({ error: 'فقط مدیر اصلی مجاز به حذف نقش manager است.' });
    return;
  }

  revokeAllUserSessions(targetId);
  db.prepare('DELETE FROM users WHERE id = ?').run(targetId);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'staff_user_deleted',
    refType: 'user',
    refId: target.uuid || target.id,
    details: `حذف حساب کارمند ${target.name} (${target.role})`,
    ip: getClientIp(req),
  });

  res.json({ ok: true, message: 'حساب کارمند حذف شد.' });
});

// Secrets Vault (AES-256-GCM + Key Rotation + NEVER returns plaintext!)
adminRouter.get('/secrets', requirePermission('settings.read'), (_req, res) => {
  res.json(listVaultSecretStatuses());
});

const putSecretSchema = z.object({
  value: z.string().trim().min(4, 'مقدار کلید باید حداقل ۴ کاراکتر باشد.').max(512),
});

adminRouter.put('/secrets/:key', requirePermission('settings.manage'), (req: AuthedRequest, res) => {
  const secretKey = String(req.params.key || '');
  if (!isAllowedSecretKey(secretKey)) {
    res.status(400).json({ error: 'شناسه راز معتبر نیست.' });
    return;
  }
  const parsed = putSecretSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'مقدار کلید نامعتبر است.' });
    return;
  }

  try {
    const saved = setVaultSecret(secretKey, parsed.data.value, req.user!.id);
    logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorName: req.user!.name,
      action: 'secret_vault_updated',
      refType: 'secret',
      refId: secretKey,
      details: `ذخیره رمزنگاری‌شده کلید ${secretKey} (نسخه ${saved.key_version})`,
      diff: { key: secretKey, masked_hint: saved.masked_hint, key_version: saved.key_version },
      ip: getClientIp(req),
    });
    res.json({ ok: true, ...saved, message: 'کلید با رمزنگاری AES-256-GCM ذخیره شد.' });
  } catch (err) {
    if (err instanceof MasterKeyMissingError) {
      res.status(412).json({ error: err.message, code: err.code });
      return;
    }
    res.status(400).json({ error: err instanceof Error ? err.message : 'خطا در ذخیره راز.' });
  }
});

adminRouter.delete('/secrets/:key', requirePermission('settings.manage'), (req: AuthedRequest, res) => {
  const secretKey = String(req.params.key || '');
  if (!isAllowedSecretKey(secretKey)) {
    res.status(400).json({ error: 'شناسه راز معتبر نیست.' });
    return;
  }
  deleteVaultSecret(secretKey);
  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'secret_vault_deleted',
    refType: 'secret',
    refId: secretKey,
    details: `حذف کلید ${secretKey} از خزانه رمزنگاری`,
    ip: getClientIp(req),
  });
  res.json({ ok: true, message: 'کلید از خزانه حذف شد.' });
});

adminRouter.post('/secrets/rotate', requirePermission('settings.manage'), (req: AuthedRequest, res) => {
  try {
    const result = rotateAllVaultSecrets(req.user!.id);
    logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorName: req.user!.name,
      action: 'secret_vault_rotated',
      refType: 'secret',
      refId: result.activeKeyVersion,
      details: `چرخش کلید خزانه به نسخه ${result.activeKeyVersion} (${result.rotatedCount} کلید بازرمزنگاری شد)`,
      diff: result,
      ip: getClientIp(req),
    });
    res.json({ ok: true, ...result, message: `چرخش کلید انجام شد (${result.rotatedCount} مورد به‌روزرسانی گردید).` });
  } catch (err) {
    if (err instanceof MasterKeyMissingError) {
      res.status(412).json({ error: err.message, code: err.code });
      return;
    }
    res.status(400).json({ error: err instanceof Error ? err.message : 'خطا در چرخش کلید.' });
  }
});

// CRM System Settings (Gateways, SMS, CAPTCHA, Trusted Proxies, Retention)
adminRouter.get('/system-settings', requirePermission('settings.read'), (_req, res) => {
  res.json({ crm_settings: getCrmSystemSettings() });
});

const crmSystemSettingsSchema = z.object({
  default_locale: z.enum(['fa', 'ar', 'en']).optional(),
  payment_default_gateway: z.enum(['zarinpal', 'zibal']).optional(),
  payment_sandbox_mode: z.boolean().optional(),
  sms_provider: z.enum(['kavenegar', 'melipayamak', 'farazsms', 'ghasedak', 'custom_http']).optional(),
  sms_custom_endpoint: z.string().trim().max(300).optional(),
  sms_otp_template: z.string().trim().min(1).max(80).optional(),
  captcha_provider: z.enum(['internal', 'hcaptcha']).optional(),
  captcha_fallback_policy: z.enum(['fallback_to_internal', 'fail_closed', 'fail_open']).optional(),
  trusted_proxies: z.array(z.string().trim().min(2).max(64)).max(30).optional(),
  audit_retention_days: z.number().int().min(90).max(3650).optional(),
  data_retention_days: z.number().int().min(30).max(3650).optional(),
  map_tile_url: z.string().trim().url().max(400).optional(),
  map_tile_attribution: z.string().trim().max(200).optional(),
});

adminRouter.put('/system-settings', requirePermission('settings.manage'), (req: AuthedRequest, res) => {
  const parsed = crmSystemSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'مقادیر تنظیمات سیستم نامعتبر است.' });
    return;
  }

  const before = getCrmSystemSettings();
  const next: CrmSystemSettings = { ...before, ...parsed.data };
  setSetting('crm_system_settings', next);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'crm_system_settings_updated',
    refType: 'settings',
    refId: 'crm_system_settings',
    details: 'به‌روزرسانی تنظیمات درگاه، پیامک، کپچا، پروکسی‌های مجاز و نگه‌داری داده',
    diff: { before, after: next },
    ip: getClientIp(req),
  });

  res.json({ ok: true, crm_settings: next, message: 'تنظیمات سیستم با موفقیت ذخیره شد.' });
});

// Immutable Audit Logs (Filterable + 90-day retention purge)
adminRouter.get('/audit-logs', requirePermission('audit.read'), (req, res) => {
  const action = String(req.query.action || '').trim();
  const actor = String(req.query.actor || '').trim();
  const limit = Math.min(300, Math.max(10, Number(req.query.limit) || 120));

  const where: string[] = [];
  const params: unknown[] = [];
  if (action) {
    where.push('action LIKE ?');
    params.push(`%${action}%`);
  }
  if (actor) {
    where.push('(actor_name LIKE ? OR actor_role LIKE ?)');
    params.push(`%${actor}%`, `%${actor}%`);
  }

  const sqlWhere = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const items = db
    .prepare(`SELECT id, uuid, actor_user_id, actor_role, actor_name, action, ref_type, ref_id, details, diff_json, ip_address, created_at FROM audit_logs ${sqlWhere} ORDER BY id DESC LIMIT ?`)
    .all(...params, limit);

  res.json({ items });
});

adminRouter.post('/audit-logs/purge-expired', requirePermission('settings.manage'), (req: AuthedRequest, res) => {
  const cfg = getCrmSystemSettings();
  const days = Math.max(90, cfg.audit_retention_days || 90);
  const purged = purgeExpiredAuditLogs(days);
  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'audit_retention_purge',
    refType: 'audit_logs',
    refId: `${days}d`,
    details: `پاک‌سازی رکوردهای منقضی‌شده بالای ${days} روز (${purged} مورد)`,
    ip: getClientIp(req),
  });
  res.json({ ok: true, purged, retention_days: days, message: `${purged} رکورد قدیمی‌تر از ${days} روز پاک‌سازی شد.` });
});

// ============================================================================
// Operational Directory, Owners, Leads, Tickets, Reviews, Payments, Settings
// (All strictly guarded by centralized RBAC permissions!)
// ============================================================================

adminRouter.get('/places', requirePermission('place.read'), (_req, res) => {
  runMaintenanceSweep();
  const items = db.prepare(`
    SELECT p.*, c.name AS category_name, n.name AS neighborhood_name,
           o.name AS owner_name, o.brand_name AS owner_brand, COALESCE(o.is_blocked, 0) AS owner_blocked
    FROM places p
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
    LEFT JOIN owners o ON o.id = p.owner_id
    ORDER BY p.id DESC
  `).all();
  res.json({ items });
});

adminRouter.patch('/places/:id/visibility', requirePermission('place.visibility'), (req: AuthedRequest, res) => {
  const placeId = Number(req.params.id);
  const status = ['public', 'temp_hidden', 'page_blocked'].includes(req.body?.visibility_status)
    ? req.body.visibility_status
    : 'public';
  const notice = String(req.body?.visibility_notice || '').trim().slice(0, 500);
  const hiddenUntil = status === 'temp_hidden' ? String(req.body?.hidden_until || '').trim().slice(0, 20) : '';

  const place = db.prepare('SELECT id, title, visibility_status FROM places WHERE id = ?').get(placeId) as
    | { id: number; title: string; visibility_status: string }
    | undefined;
  if (!place) {
    res.status(404).json({ error: 'کسب‌وکار یافت نشد.' });
    return;
  }

  const isVisible = status === 'public' ? 1 : 0;
  const publishStatus = status === 'page_blocked' ? 'blocked' : status === 'temp_hidden' ? 'pending' : 'published';

  db.prepare(`
    UPDATE places
    SET visibility_status = ?, is_visible = ?, publish_status = ?, visibility_notice = ?, hidden_until = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(status, isVisible, publishStatus, notice, hiddenUntil, placeId);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: `place_visibility_${status}`,
    refType: 'place',
    refId: placeId,
    details: `${place.title}${hiddenUntil ? ` (تا ${hiddenUntil})` : ''}`,
    diff: { before: place.visibility_status, after: status, hidden_until: hiddenUntil },
    ip: getClientIp(req),
  });

  res.json({ ok: true, message: 'وضعیت نمایش صفحه کسب‌وکار با موفقیت به‌روزرسانی شد.' });
});

adminRouter.patch('/places/:id/meta', requirePermission('place.update'), (req: AuthedRequest, res) => {
  const placeId = Number(req.params.id);
  const place = db.prepare('SELECT * FROM places WHERE id = ?').get(placeId) as Record<string, unknown> | undefined;
  if (!place) {
    res.status(404).json({ error: 'کسب‌وکار یافت نشد.' });
    return;
  }

  const blueTick = req.body?.blue_tick !== undefined ? (req.body.blue_tick ? 1 : 0) : Number(place.blue_tick);
  const goldTick = req.body?.gold_tick !== undefined ? (req.body.gold_tick ? 1 : 0) : Number(place.gold_tick);
  const isFeatured = req.body?.is_featured !== undefined ? (req.body.is_featured ? 1 : 0) : Number(place.is_featured);
  const ownerId = req.body?.owner_id !== undefined ? (req.body.owner_id ? Number(req.body.owner_id) : null) : (place.owner_id as number | null);

  db.prepare(`
    UPDATE places SET blue_tick = ?, gold_tick = ?, is_featured = ?, owner_id = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(blueTick, goldTick, isFeatured, ownerId, placeId);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'admin_place_meta_updated',
    refType: 'place',
    refId: placeId,
    details: String(place.title),
    ip: getClientIp(req),
  });

  res.json({ ok: true });
});

adminRouter.get('/owners', requirePermission('owner.read'), (_req, res) => {
  const items = db.prepare(`
    SELECT o.*, u.email AS user_email, u.role AS user_role, u.mobile_verified AS user_mobile_verified,
           (SELECT COUNT(*) FROM places p WHERE p.owner_id = o.id) AS places_count
    FROM owners o
    LEFT JOIN users u ON u.id = o.user_id
    ORDER BY o.id DESC
  `).all();
  res.json({ items });
});

adminRouter.patch('/owners/:id/block', requirePermission('owner.block'), (req: AuthedRequest, res) => {
  const ownerId = Number(req.params.id);
  const isBlocked = req.body?.is_blocked ? 1 : 0;
  const blockNote = String(req.body?.block_note || '').trim().slice(0, 1000);
  const publicNotice = String(req.body?.public_block_notice || '').trim().slice(0, 500);

  const owner = db.prepare('SELECT id, name, brand_name FROM owners WHERE id = ?').get(ownerId) as
    | { id: number; name: string; brand_name: string }
    | undefined;
  if (!owner) {
    res.status(404).json({ error: 'پرونده صاحب کسب‌وکار یافت نشد.' });
    return;
  }

  const ownerFull = db.prepare('SELECT id, name, brand_name, phone FROM owners WHERE id = ?').get(ownerId) as {
    id: number;
    name: string;
    brand_name: string;
    phone: string;
  };

  db.transaction(() => {
    db.prepare(`
      UPDATE owners
      SET is_blocked = ?,
          status = CASE WHEN ? = 1 THEN 'blocked' ELSE 'active' END,
          block_note = CASE WHEN ? = 1 THEN ? ELSE block_note END,
          public_block_notice = CASE WHEN ? = 1 THEN ? ELSE '' END,
          blocked_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END,
          blocked_by = CASE WHEN ? = 1 THEN ? ELSE NULL END
      WHERE id = ?
    `).run(isBlocked, isBlocked, isBlocked, blockNote, isBlocked, publicNotice, isBlocked, isBlocked, req.user!.id, ownerId);

    if (isBlocked === 1) {
      db.prepare(`
        INSERT INTO blocked_businesses (uuid, owner_id, business_name, phone_e164, reason, is_active, blocked_by, blocked_at)
        VALUES (?, ?, ?, ?, ?, 1, ?, datetime('now'))
      `).run(
        crypto.randomUUID(),
        ownerId,
        ownerFull.brand_name || ownerFull.name,
        ownerFull.phone || '',
        blockNote || publicNotice || 'مسدودسازی پرونده مالک',
        req.user!.id
      );
    } else {
      db.prepare('UPDATE blocked_businesses SET is_active = 0 WHERE owner_id = ? AND is_active = 1').run(ownerId);
    }
  })();

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: isBlocked ? 'owner_blocked' : 'owner_unblocked',
    refType: 'owner',
    refId: ownerId,
    details: owner.brand_name || owner.name,
    ip: getClientIp(req),
  });

  res.json({ ok: true, message: isBlocked ? 'پرونده کسب‌وکار مسدود شد و دسترسی پنل (به‌جز تیکت) قفل گردید.' : 'مسدودی پرونده رفع شد.' });
});

adminRouter.patch('/owners/:id', requirePermission('owner.manage'), (req: AuthedRequest, res) => {
  const ownerId = Number(req.params.id);
  const owner = db.prepare('SELECT * FROM owners WHERE id = ?').get(ownerId) as Record<string, unknown> | undefined;
  if (!owner) {
    res.status(404).json({ error: 'پرونده یافت نشد.' });
    return;
  }
  const verified = req.body?.verified !== undefined ? (req.body.verified ? 1 : 0) : Number(owner.verified);
  const portalActive = req.body?.portal_active !== undefined ? (req.body.portal_active ? 1 : 0) : Number(owner.portal_active);
  const phone = req.body?.phone !== undefined ? (normalizeIranMobile(String(req.body.phone)) || String(req.body.phone).trim()) : String(owner.phone || '');

  db.prepare('UPDATE owners SET verified = ?, portal_active = ?, phone = ? WHERE id = ?').run(verified, portalActive, phone, ownerId);
  res.json({ ok: true });
});

adminRouter.post('/owners/:id/revoke-jwt', requirePermission('owner.block'), (req: AuthedRequest, res) => {
  const ownerId = Number(req.params.id);
  const owner = db.prepare('SELECT id, user_id, name, brand_name FROM owners WHERE id = ?').get(ownerId) as
    | { id: number; user_id: number | null; name: string; brand_name: string }
    | undefined;
  if (!owner || !owner.user_id) {
    res.status(404).json({ error: 'این پرونده به حساب کاربری متصل نیست.' });
    return;
  }
  revokeAllUserSessions(owner.user_id);
  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'admin_revoke_owner_jwt',
    refType: 'owner',
    refId: ownerId,
    details: `لغو تمام نشست‌های JWT برای ${owner.brand_name || owner.name}`,
    ip: getClientIp(req),
  });
  res.json({ ok: true, message: 'تمام توکن‌ها و نشست‌های فعال این صاحب کسب‌وکار لغو شد.' });
});

// Leads, Pipelines, Branches Moderation, Claims & Blocked Businesses are handled by crmPhase2Router mounted above.

adminRouter.get('/tickets', requirePermission('ticket.read'), (_req, res) => {
  const tickets = db.prepare(`
    SELECT t.*, p.title AS place_title, p.slug AS place_slug, p.visibility_status AS place_visibility,
           p.owner_id AS place_owner_id, o.brand_name AS owner_brand, COALESCE(o.is_blocked, 0) AS owner_blocked,
           u.name AS reporter_name, u.email AS reporter_email
    FROM tickets t
    LEFT JOIN places p ON p.id = t.place_id
    LEFT JOIN owners o ON o.id = COALESCE(t.owner_id, p.owner_id)
    LEFT JOIN users u ON u.id = t.reporter_user_id
    ORDER BY CASE WHEN t.category = 'violation_report' AND t.status != 'closed' THEN 0 ELSE 1 END, t.updated_at DESC
  `).all() as Record<string, unknown>[];

  const enriched = tickets.map((tk) => ({
    ...tk,
    messages: db.prepare('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY id ASC').all(tk.id),
  }));
  res.json({ items: enriched });
});

adminRouter.post('/tickets/:id/reply', requirePermission('ticket.reply'), (req: AuthedRequest, res) => {
  const tid = Number(req.params.id);
  const body = String(req.body?.body || '').trim();
  const nextStatus = ['open', 'in_progress', 'answered', 'closed'].includes(req.body?.status) ? req.body.status : 'answered';
  if (body.length < 2) {
    res.status(400).json({ error: 'متن پاسخ الزامی است.' });
    return;
  }

  db.prepare(`
    INSERT INTO ticket_messages (ticket_id, sender_user_id, sender_role, sender_name, body)
    VALUES (?, ?, 'admin', ?, ?)
  `).run(tid, req.user!.id, req.user!.name, body);
  db.prepare(`UPDATE tickets SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(nextStatus, tid);
  res.json({ ok: true });
});

adminRouter.post('/tickets/:id/enforce', requirePermission('report.decide'), (req: AuthedRequest, res) => {
  const tid = Number(req.params.id);
  const action = String(req.body?.action || '');
  const notice = String(req.body?.notice || '').trim().slice(0, 500);
  const hiddenUntil = String(req.body?.hidden_until || '').trim().slice(0, 20);

  const tk = db.prepare(`
    SELECT t.id, t.place_id, p.title AS place_title, p.owner_id AS place_owner_id
    FROM tickets t
    LEFT JOIN places p ON p.id = t.place_id
    WHERE t.id = ?
  `).get(tid) as { id: number; place_id: number | null; place_title: string | null; place_owner_id: number | null } | undefined;

  if (!tk || !tk.place_id) {
    res.status(404).json({ error: 'تیکت یا کسب‌وکار مرتبط یافت نشد.' });
    return;
  }

  let summary = '';
  if (action === 'temp_hide') {
    db.prepare(`UPDATE places SET visibility_status = 'temp_hidden', visibility_notice = ?, hidden_until = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(notice || 'مخفی موقت جهت بررسی گزارش تخلف', hiddenUntil, tk.place_id);
    summary = `صفحه «${tk.place_title}» به‌صورت موقت مخفی شد${hiddenUntil ? ` (تا ${hiddenUntil})` : ''}.`;
  } else if (action === 'page_blocked') {
    db.prepare(`UPDATE places SET visibility_status = 'page_blocked', visibility_notice = ?, hidden_until = '', updated_at = datetime('now') WHERE id = ?`)
      .run(notice || 'صفحه نمایشی به دلیل گزارش تخلف مسدود شد.', tk.place_id);
    summary = `صفحه نمایشی «${tk.place_title}» مسدود شد (پنل مالک همچنان باز است).`;
  } else if (action === 'block_owner') {
    if (!tk.place_owner_id) {
      res.status(400).json({ error: 'این کسب‌وکار به پرونده صاحب کسب‌وکار متصل نیست؛ از گزینه مسدود کردن صفحه نمایشی استفاده کنید.' });
      return;
    }
    db.prepare(`
      UPDATE owners SET is_blocked = 1, block_note = ?, public_block_notice = ?, blocked_at = datetime('now'), blocked_by = ?
      WHERE id = ?
    `).run(notice || `مسدودی از طریق تیکت #${tid}`, notice || 'مسدودی موقت جهت بررسی گزارش تخلف', req.user!.id, tk.place_owner_id);
    summary = `پرونده کل کسب‌وکار «${tk.place_title}» مسدود و پنل مالک قفل شد.`;
  } else if (action === 'restore_public') {
    db.prepare(`UPDATE places SET visibility_status = 'public', visibility_notice = '', hidden_until = '', updated_at = datetime('now') WHERE id = ?`)
      .run(tk.place_id);
    summary = `نمایش عمومی صفحه «${tk.place_title}» بازیابی شد.`;
  } else {
    res.status(400).json({ error: 'عملیات نامعتبر است.' });
    return;
  }

  db.prepare(`
    INSERT INTO ticket_messages (ticket_id, sender_user_id, sender_role, sender_name, body)
    VALUES (?, ?, 'admin', ?, ?)
  `).run(tid, req.user!.id, req.user!.name, `اقدام مدیریتی انجام شد: ${summary}`);
  db.prepare(`UPDATE tickets SET status = 'in_progress', updated_at = datetime('now') WHERE id = ?`).run(tid);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: `ticket_enforce_${action}`,
    refType: 'ticket',
    refId: tid,
    details: summary,
    ip: getClientIp(req),
  });

  res.json({ ok: true, message: summary });
});

adminRouter.get('/reviews', requirePermission('review.moderate'), (_req, res) => {
  const items = db.prepare(`
    SELECT r.*, p.title AS place_title
    FROM reviews r
    INNER JOIN places p ON p.id = r.place_id
    ORDER BY r.id DESC LIMIT 100
  `).all();
  res.json({ items });
});

adminRouter.patch('/reviews/:id', requirePermission('review.moderate'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const status = ['approved', 'pending', 'rejected'].includes(req.body?.status) ? req.body.status : 'approved';
  const row = db.prepare('SELECT place_id FROM reviews WHERE id = ?').get(id) as { place_id: number } | undefined;
  if (!row) {
    res.status(404).json({ error: 'دیدگاه یافت نشد.' });
    return;
  }
  db.prepare('UPDATE reviews SET status = ? WHERE id = ?').run(status, id);
  recomputePlaceRating(row.place_id);
  res.json({ ok: true });
});

adminRouter.get('/payments', requirePermission('payment.read'), (_req, res) => {
  const items = db.prepare(`
    SELECT pay.*, o.name AS owner_name, o.brand_name, p.title AS place_title
    FROM payments pay
    LEFT JOIN owners o ON o.id = pay.owner_id
    LEFT JOIN places p ON p.id = pay.place_id
    ORDER BY pay.id DESC LIMIT 100
  `).all();
  res.json({ items });
});

adminRouter.get('/contacts', requirePermission('ticket.read'), (_req, res) => {
  const items = db.prepare('SELECT * FROM contact_messages ORDER BY id DESC LIMIT 100').all();
  res.json({ items });
});

adminRouter.get('/settings', requirePermission('settings.read'), (_req, res) => {
  res.json({
    site_settings: getSiteSettings(),
    entitlements: getEntitlementMatrix(),
    crm_settings: getCrmSystemSettings(),
  });
});

adminRouter.put('/settings', requirePermission('settings.manage'), (req: AuthedRequest, res) => {
  if (req.body?.site_settings && typeof req.body.site_settings === 'object') {
    const current = getSiteSettings();
    const incoming = { ...req.body.site_settings };
    if (Array.isArray(incoming.homepage_section_order)) {
      const allowed = new Set<string>(HOMEPAGE_SECTION_KEYS);
      const filtered = Array.from(
        new Set(incoming.homepage_section_order.filter((k: unknown): k is HomepageSectionKey => typeof k === 'string' && allowed.has(k)))
      );
      incoming.homepage_section_order = filtered.length > 0 ? filtered : [...HOMEPAGE_SECTION_KEYS];
    }
    setSetting('site_settings', { ...current, ...incoming });
  }
  if (req.body?.entitlements && typeof req.body.entitlements === 'object') {
    const current = getEntitlementMatrix();
    setSetting('entitlements', { ...current, ...req.body.entitlements });
  }
  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'admin_settings_updated',
    refType: 'settings',
    refId: 'global',
    details: 'به‌روزرسانی تنظیمات نمایشی و ماتریس تعرفه‌ها',
    ip: getClientIp(req),
  });
  res.json({ ok: true, message: 'تنظیمات سامانه و ماتریس پلن‌ها ذخیره شد.' });
});

adminRouter.get('/export/:entity', requirePermission('report.view'), (req: AuthedRequest, res) => {
  const entity = String(req.params.entity || '');
  let headers: string[] = [];
  let rows: unknown[][] = [];

  if (entity === 'places') {
    headers = ['شناسه', 'نام کسب‌وکار', 'نوع', 'وضعیت نمایش', 'پلن', 'بازدید', 'امتیاز'];
    const data = db.prepare('SELECT id, title, place_type, visibility_status, plan_type, views_count, rating FROM places ORDER BY id DESC').all() as Record<string, unknown>[];
    rows = data.map((r) => [r.id, r.title, r.place_type === 'online_business' ? 'آنلاین' : 'حضوری', r.visibility_status, r.plan_type, r.views_count, r.rating]);
  } else if (entity === 'payments') {
    if (!req.user!.permissions.includes('payment.read')) {
      res.status(403).json({ error: 'مجوز مشاهده پرداخت‌ها (payment.read) برای اکسپورت الزامی است.' });
      return;
    }
    headers = ['شناسه', 'کسب‌وکار', 'پلن', 'مبلغ (تومان)', 'کد رهگیری', 'وضعیت', 'تاریخ'];
    const data = db.prepare(`
      SELECT pay.id, p.title AS place_title, pay.plan_type, pay.amount_toman, pay.ref_id, pay.status, pay.created_at
      FROM payments pay LEFT JOIN places p ON p.id = pay.place_id ORDER BY pay.id DESC
    `).all() as Record<string, unknown>[];
    rows = data.map((r) => [r.id, r.place_title || '—', r.plan_type === 'vip' ? 'ویژه VIP' : 'برگزیده', r.amount_toman, r.ref_id, r.status === 'paid' ? 'پرداخت‌شده' : 'ناموفق', r.created_at]);
  } else if (entity === 'tickets') {
    headers = ['شناسه', 'موضوع', 'دسته', 'اولویت', 'وضعیت', 'تاریخ ایجاد'];
    const data = db.prepare('SELECT id, subject, category, priority, status, created_at FROM tickets ORDER BY id DESC').all() as Record<string, unknown>[];
    rows = data.map((r) => [r.id, r.subject, r.category, r.priority, r.status, r.created_at]);
  } else if (entity === 'audit_logs') {
    if (!req.user!.permissions.includes('audit.read')) {
      res.status(403).json({ error: 'مجوز مشاهده لاگ حسابرسی (audit.read) الزامی است.' });
      return;
    }
    headers = ['شناسه', 'کاربر', 'نقش', 'رویداد', 'موجودیت', 'جزئیات', 'IP', 'تاریخ UTC'];
    const data = db.prepare('SELECT uuid, actor_name, actor_role, action, ref_type, details, ip_address, created_at FROM audit_logs ORDER BY id DESC LIMIT 1000').all() as Record<string, unknown>[];
    rows = data.map((r) => [r.uuid, r.actor_name, r.actor_role, r.action, r.ref_type, r.details, r.ip_address, r.created_at]);
  } else {
    res.status(400).json({ error: 'موجودیت خروجی نامعتبر است.' });
    return;
  }

  const csvBody = '\uFEFF' + [headers.map(csvCell).join(','), ...rows.map((row) => row.map(csvCell).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="kojaqom-${entity}.csv"`);
  res.send(csvBody);
});
