import type Database from 'better-sqlite3';

export type CrmRole = 'owner_admin' | 'manager' | 'sales' | 'support' | 'editor' | 'owner';
export type UserRole = CrmRole | 'citizen';

export const CRM_ROLES: CrmRole[] = ['owner_admin', 'manager', 'sales', 'support', 'editor', 'owner'];
export const STAFF_ROLES: CrmRole[] = ['owner_admin', 'manager', 'sales', 'support', 'editor'];

export interface PermissionDef {
  key: string;
  group: string;
  label_fa: string;
  label_en: string;
  managerOrAboveOnly?: boolean;
  ownerAdminOnly?: boolean;
}

export const PERMISSION_CATALOG: PermissionDef[] = [
  // Leads & Pipeline
  { key: 'lead.read', group: 'leads', label_fa: 'مشاهده لیدها', label_en: 'Read Leads' },
  { key: 'lead.create', group: 'leads', label_fa: 'ایجاد لید', label_en: 'Create Leads' },
  { key: 'lead.update', group: 'leads', label_fa: 'ویرایش و انتقال مرحله لید', label_en: 'Update & Move Leads' },
  { key: 'lead.merge', group: 'leads', label_fa: 'ادغام لیدهای تکراری', label_en: 'Merge Duplicate Leads' },
  { key: 'lead.import', group: 'leads', label_fa: 'ایمپورت CSV لیدها', label_en: 'Import Leads CSV' },
  { key: 'lead.export', group: 'leads', label_fa: 'اکسپورت CSV لیدها', label_en: 'Export Leads CSV' },
  { key: 'pipeline.manage', group: 'leads', label_fa: 'تنظیم مراحل پایپ‌لاین', label_en: 'Manage Pipeline Stages' },

  // Owners, Places & Branches
  { key: 'owner.read', group: 'directory', label_fa: 'مشاهده مالکان', label_en: 'Read Owners' },
  { key: 'owner.manage', group: 'directory', label_fa: 'ویرایش و تبدیل مالک', label_en: 'Manage Owners' },
  { key: 'owner.block', group: 'directory', label_fa: 'مسدودسازی و رفع مسدودی کسب‌وکار', label_en: 'Block/Unblock Businesses' },
  { key: 'place.read', group: 'directory', label_fa: 'مشاهده مکان‌ها', label_en: 'Read Places' },
  { key: 'place.update', group: 'directory', label_fa: 'ویرایش اطلاعات مکان‌ها', label_en: 'Update Places' },
  { key: 'place.visibility', group: 'directory', label_fa: 'کنترل نمایش صفحه و مخفی موقت', label_en: 'Manage Place Visibility' },
  { key: 'branch.approve', group: 'directory', label_fa: 'تأیید و رد شعبه‌ها', label_en: 'Approve/Reject Branches' },
  { key: 'claim.manage', group: 'directory', label_fa: 'بررسی ادعای مالکیت', label_en: 'Manage Ownership Claims' },

  // Plans & Payments (payment.* restricted to manager+)
  { key: 'plan.read', group: 'billing', label_fa: 'مشاهده پلن‌ها', label_en: 'Read Plans' },
  { key: 'plan.manage', group: 'billing', label_fa: 'مدیریت پلن‌ها و ماتریس قابلیت‌ها', label_en: 'Manage Plans' },
  { key: 'payment.read', group: 'billing', label_fa: 'مشاهده تراکنش‌ها و پرداخت‌ها', label_en: 'Read Payments', managerOrAboveOnly: true },
  { key: 'payment.manage', group: 'billing', label_fa: 'مدیریت و بازیابی تراکنش‌ها', label_en: 'Manage & Recover Payments', managerOrAboveOnly: true },

  // Support & Moderation
  { key: 'ticket.read', group: 'support', label_fa: 'مشاهده تیکت‌ها', label_en: 'Read Tickets' },
  { key: 'ticket.reply', group: 'support', label_fa: 'پاسخ و تغییر وضعیت تیکت', label_en: 'Reply & Update Tickets' },
  { key: 'review.moderate', group: 'support', label_fa: 'تأیید و رد دیدگاه‌ها', label_en: 'Moderate Reviews' },
  { key: 'report.decide', group: 'support', label_fa: 'تصمیم‌گیری گزارش تخلف‌ها', label_en: 'Decide Violation Reports' },
  { key: 'offer.manage', group: 'support', label_fa: 'مدیریت تخفیف‌ها و پیشنهادها', label_en: 'Manage Offers' },
  { key: 'content.manage', group: 'support', label_fa: 'مدیریت مقالات، رویدادها و مجموعه‌ها', label_en: 'Manage Editorial Content' },

  // Communications, Automation & Reports
  { key: 'sms.send', group: 'automation', label_fa: 'ارسال پیامک و مشاهده لاگ پیامک', label_en: 'Send SMS & View Logs' },
  { key: 'webhook.manage', group: 'automation', label_fa: 'مدیریت وب‌هوک‌های خروجی', label_en: 'Manage Webhooks', managerOrAboveOnly: true },
  { key: 'automation.manage', group: 'automation', label_fa: 'مدیریت قوانین اتوماسیون', label_en: 'Manage Automations' },
  { key: 'task.manage', group: 'automation', label_fa: 'مدیریت وظایف پیگیری', label_en: 'Manage Tasks' },
  { key: 'report.view', group: 'automation', label_fa: 'مشاهده و اکسپورت گزارش‌ها', label_en: 'View & Export Reports' },

  // System, Users, Settings & Secrets (STRICTLY manager+ or owner_admin only!)
  { key: 'settings.read', group: 'system', label_fa: 'مشاهده تنظیمات سیستم', label_en: 'Read Settings', managerOrAboveOnly: true },
  { key: 'settings.manage', group: 'system', label_fa: 'ویرایش تنظیمات و خزانه رازها', label_en: 'Manage Settings & Secrets', managerOrAboveOnly: true },
  { key: 'user.read', group: 'system', label_fa: 'مشاهده کارکنان و کاربران', label_en: 'Read Users', managerOrAboveOnly: true },
  { key: 'user.manage', group: 'system', label_fa: 'ایجاد و مدیریت حساب کارکنان', label_en: 'Manage Staff Users', managerOrAboveOnly: true },
  { key: 'rbac.manage', group: 'system', label_fa: 'ویرایش ماتریس نقش و مجوزها', label_en: 'Edit RBAC Matrix', managerOrAboveOnly: true, ownerAdminOnly: true },
  { key: 'audit.read', group: 'system', label_fa: 'مشاهده لاگ حسابرسی', label_en: 'Read Audit Logs', managerOrAboveOnly: true },

  // Business Owner Self-Scoped Access
  { key: 'portal.access', group: 'portal', label_fa: 'دسترسی به پورتال مالک (محدود به منابع خود)', label_en: 'Owner Portal Self Access' },
];

export const ALL_PERMISSION_KEYS = PERMISSION_CATALOG.map((p) => p.key);
export const PERMISSION_SET = new Set(ALL_PERMISSION_KEYS);

const RESTRICTED_PREFIXES = ['settings.', 'user.', 'payment.', 'rbac.'];
const BELOW_MANAGER_ROLES = new Set<string>(['sales', 'support', 'editor', 'owner', 'citizen']);

export function isRestrictedPermission(permission: string): boolean {
  return RESTRICTED_PREFIXES.some((prefix) => permission.startsWith(prefix));
}

export function isPermissionAllowedForRole(role: string, permission: string): boolean {
  if (!PERMISSION_SET.has(permission)) return false;
  if (permission === 'rbac.manage' && role !== 'owner_admin') return false;
  if (BELOW_MANAGER_ROLES.has(role) && isRestrictedPermission(permission)) {
    return false;
  }
  if (role === 'owner' && permission !== 'portal.access') {
    return false;
  }
  return true;
}

export const DEFAULT_ROLE_PERMISSIONS: Record<CrmRole, string[]> = {
  owner_admin: [...ALL_PERMISSION_KEYS],
  manager: ALL_PERMISSION_KEYS.filter((p) => p !== 'rbac.manage' && p !== 'portal.access'),
  sales: [
    'lead.read',
    'lead.create',
    'lead.update',
    'lead.merge',
    'lead.import',
    'lead.export',
    'owner.read',
    'owner.manage',
    'place.read',
    'plan.read',
    'sms.send',
    'task.manage',
    'report.view',
  ],
  support: [
    'owner.read',
    'owner.block',
    'place.read',
    'place.visibility',
    'branch.approve',
    'claim.manage',
    'ticket.read',
    'ticket.reply',
    'review.moderate',
    'report.decide',
    'offer.manage',
    'task.manage',
    'report.view',
  ],
  editor: [
    'place.read',
    'place.update',
    'branch.approve',
    'review.moderate',
    'offer.manage',
    'content.manage',
  ],
  owner: ['portal.access'],
};

export function normalizeRole(rawRole: string): UserRole {
  if (rawRole === 'admin') return 'owner_admin';
  if (rawRole === 'operator') return 'support';
  if (
    rawRole === 'owner_admin' ||
    rawRole === 'manager' ||
    rawRole === 'sales' ||
    rawRole === 'support' ||
    rawRole === 'editor' ||
    rawRole === 'owner' ||
    rawRole === 'citizen'
  ) {
    return rawRole;
  }
  return 'citizen';
}

export function isStaffRole(role: string): boolean {
  const norm = normalizeRole(role);
  return STAFF_ROLES.includes(norm as CrmRole);
}

export function seedDefaultRolePermissions(db: Database.Database): void {
  const existing = db.prepare('SELECT COUNT(*) AS c FROM role_permissions').get() as { c: number };
  if (existing.c > 0) return;

  const insert = db.prepare('INSERT OR IGNORE INTO role_permissions (role, permission) VALUES (?, ?)');
  const tx = db.transaction(() => {
    for (const [role, perms] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
      for (const perm of perms) {
        insert.run(role, perm);
      }
    }
  });
  tx();
}

export function getPermissionsForRole(db: Database.Database, roleInput: string): string[] {
  const role = normalizeRole(roleInput);
  if (role === 'owner_admin') return [...ALL_PERMISSION_KEYS];
  if (role === 'citizen') return [];
  const rows = db
    .prepare('SELECT permission FROM role_permissions WHERE role = ? ORDER BY permission ASC')
    .all(role) as Array<{ permission: string }>;
  // Re-enforce hard invariant at read time too (defense-in-depth)
  return rows.map((r) => r.permission).filter((p) => isPermissionAllowedForRole(role, p));
}

export function roleHasPermission(db: Database.Database, roleInput: string, permission: string): boolean {
  const role = normalizeRole(roleInput);
  if (role === 'owner_admin') return true;
  if (!isPermissionAllowedForRole(role, permission)) return false;
  const row = db
    .prepare('SELECT 1 AS ok FROM role_permissions WHERE role = ? AND permission = ? LIMIT 1')
    .get(role, permission);
  return Boolean(row);
}

/**
 * Mandatory 2FA (TOTP) policy:
 * Required for owner_admin, manager, AND any staff role that holds settings.* or payment.* permissions.
 */
export function roleRequiresTwoFactor(db: Database.Database, roleInput: string): boolean {
  const role = normalizeRole(roleInput);
  if (!isStaffRole(role)) return false;
  if (role === 'owner_admin' || role === 'manager') return true;
  const perms = getPermissionsForRole(db, role);
  return perms.some((p) => p.startsWith('settings.') || p.startsWith('payment.'));
}

export function getFullRbacMatrix(db: Database.Database): Record<CrmRole, string[]> {
  const out = {} as Record<CrmRole, string[]>;
  for (const role of CRM_ROLES) {
    out[role] = getPermissionsForRole(db, role);
  }
  return out;
}

export function updateRolePermissions(
  db: Database.Database,
  actorRole: string,
  targetRole: string,
  requestedPermissions: string[]
): { ok: true; before: string[]; after: string[] } | { ok: false; status: number; error: string } {
  if (normalizeRole(actorRole) !== 'owner_admin') {
    return { ok: false, status: 403, error: 'فقط مدیر اصلی (owner_admin) مجاز به ویرایش ماتریس نقش و مجوزها است.' };
  }
  if (!CRM_ROLES.includes(targetRole as CrmRole)) {
    return { ok: false, status: 400, error: 'نقش انتخاب‌شده معتبر نیست.' };
  }
  if (targetRole === 'owner_admin') {
    return { ok: false, status: 400, error: 'مجوزهای مدیر اصلی (owner_admin) قابل تغییر یا محدودسازی نیست.' };
  }
  if (targetRole === 'owner') {
    return { ok: false, status: 400, error: 'دسترسی نقش مالک (owner) همواره به پورتال و منابع شخصی خود محدود است.' };
  }

  const deduped = Array.from(new Set(requestedPermissions));
  for (const perm of deduped) {
    if (!PERMISSION_SET.has(perm)) {
      return { ok: false, status: 400, error: `مجوز ناشناخته: ${perm}` };
    }
    if (!isPermissionAllowedForRole(targetRole, perm)) {
      return {
        ok: false,
        status: 403,
        error: `مجوز «${perm}» هرگز نمی‌تواند به نقش «${targetRole}» (پایین‌تر از manager) اعطا شود.`,
      };
    }
  }

  const before = getPermissionsForRole(db, targetRole);
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM role_permissions WHERE role = ?').run(targetRole);
    const ins = db.prepare('INSERT INTO role_permissions (role, permission) VALUES (?, ?)');
    for (const perm of deduped) {
      ins.run(targetRole, perm);
    }
  });
  tx();
  const after = getPermissionsForRole(db, targetRole);
  return { ok: true, before, after };
}
