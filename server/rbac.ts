import type Database from 'better-sqlite3';

export type CrmRole =
  | 'owner_admin'
  | 'manager'
  | 'content_manager'
  | 'researcher'
  | 'translator'
  | 'media_editor'
  | 'sales'
  | 'support'
  | 'editor'
  | 'owner'
  | 'steward';

export type UserRole = CrmRole | 'citizen';

export const CRM_ROLES: CrmRole[] = [
  'owner_admin',
  'manager',
  'content_manager',
  'researcher',
  'translator',
  'media_editor',
  'sales',
  'support',
  'editor',
  'owner',
  'steward',
];

export const STAFF_ROLES: CrmRole[] = [
  'owner_admin',
  'manager',
  'content_manager',
  'researcher',
  'translator',
  'media_editor',
  'sales',
  'support',
  'editor',
];

export interface PermissionDef {
  key: string;
  group: string;
  label_fa: string;
  label_ar: string;
  label_en: string;
  managerOrAboveOnly?: boolean;
  ownerAdminOnly?: boolean;
}

export const PERMISSION_CATALOG: PermissionDef[] = [
  // Knowledge Layer, Field Registry & Editorial Workflow
  {
    key: 'place.read',
    group: 'knowledge',
    label_fa: 'مشاهده مکان‌ها',
    label_ar: 'عرض الأماكن',
    label_en: 'Read Places',
  },
  {
    key: 'place.edit',
    group: 'knowledge',
    label_fa: 'ایجاد و ویرایش پیش‌نویس دانش مکان',
    label_ar: 'إنشاء وتعديل مسودة المكان',
    label_en: 'Create & Edit Place Drafts',
  },
  {
    key: 'place.update',
    group: 'knowledge',
    label_fa: 'ویرایش اطلاعات مکان‌ها',
    label_ar: 'تحديث بيانات الأماكن',
    label_en: 'Update Places',
  },
  {
    key: 'place.publish',
    group: 'knowledge',
    label_fa: 'انتشار و بازگردانی نسخه مکان‌ها (نیازمند 2FA)',
    label_ar: 'نشر واستعادة إصدارات الأماكن (يتطلب 2FA)',
    label_en: 'Publish & Rollback Places (2FA Required)',
  },
  {
    key: 'place.visibility',
    group: 'knowledge',
    label_fa: 'کنترل نمایش صفحه و مخفی موقت',
    label_ar: 'التحكم في ظهور الصفحة',
    label_en: 'Manage Place Visibility',
  },
  {
    key: 'field_registry.manage',
    group: 'knowledge',
    label_fa: 'مدیریت انواع مکان و فیلدهای پویا (Field Registry)',
    label_ar: 'إدارة أنواع الأماكن والحقول الديناميكية',
    label_en: 'Manage Dynamic Field Registry',
  },
  {
    key: 'knowledge.verify',
    group: 'knowledge',
    label_fa: 'راستی‌آزمایی منابع و ثبت تاریخ بازبینی',
    label_ar: 'توثيق المصادر وتحديث تاريخ المراجعة',
    label_en: 'Verify Knowledge Sources & Freshness',
  },
  {
    key: 'translation.edit',
    group: 'knowledge',
    label_fa: 'ویرایش ترجمه‌های عربی و انگلیسی',
    label_ar: 'تحرير الترجمات العربية والإنجليزية',
    label_en: 'Edit Multilingual Translations',
  },
  {
    key: 'translation.publish',
    group: 'knowledge',
    label_fa: 'تأیید و انتشار ترجمه‌ها',
    label_ar: 'اعتماد ونشر الترجمات',
    label_en: 'Publish Multilingual Translations',
  },
  {
    key: 'media.manage',
    group: 'knowledge',
    label_fa: 'مدیریت رسانه، صوت راهنما، تور ۳۶۰ و حق‌نشر',
    label_ar: 'إدارة الوسائط والدليل الصوتي والجولة ٣٦٠',
    label_en: 'Manage Media, Audio Guides & 360 Tours',
  },
  {
    key: 'suggestion.decide',
    group: 'knowledge',
    label_fa: 'بررسی و اعمال پیشنهادهای مردمی و متولیان',
    label_ar: 'مراجعة واعتماد مقترحات الزوار والجهات',
    label_en: 'Review Public & Steward Suggestions',
  },
  {
    key: 'route.manage',
    group: 'knowledge',
    label_fa: 'مدیریت مسیرهای گردش، نهادها و شخصیت‌ها',
    label_ar: 'إدارة مسارات الزيارة والجهات والشخصيات',
    label_en: 'Manage Routes, Organizations & Persons',
  },
  {
    key: 'content.manage',
    group: 'knowledge',
    label_fa: 'مدیریت مقالات، رویدادها، مجموعه‌ها و واژه‌نامه',
    label_ar: 'إدارة المقالات والفعاليات والمجموعات',
    label_en: 'Manage Editorial Content & Events',
  },

  // Leads & Pipeline
  { key: 'lead.read', group: 'leads', label_fa: 'مشاهده لیدها', label_ar: 'عرض العملاء المحتملين', label_en: 'Read Leads' },
  { key: 'lead.create', group: 'leads', label_fa: 'ایجاد لید', label_ar: 'إنشاء عميل محتمل', label_en: 'Create Leads' },
  { key: 'lead.update', group: 'leads', label_fa: 'ویرایش و انتقال مرحله لید', label_ar: 'تحديث ونقل مراحل العميل', label_en: 'Update & Move Leads' },
  { key: 'lead.merge', group: 'leads', label_fa: 'ادغام لیدهای تکراری', label_ar: 'دمج العملاء المكررين', label_en: 'Merge Duplicate Leads' },
  { key: 'lead.import', group: 'leads', label_fa: 'ایمپورت CSV لیدها', label_ar: 'استيراد CSV', label_en: 'Import Leads CSV' },
  { key: 'lead.export', group: 'leads', label_fa: 'اکسپورت CSV لیدها', label_ar: 'تصدير CSV', label_en: 'Export Leads CSV' },
  { key: 'pipeline.manage', group: 'leads', label_fa: 'تنظیم مراحل پایپ‌لاین', label_ar: 'إدارة مراحل المسار', label_en: 'Manage Pipeline Stages' },

  // Owners & Commercial Directory
  { key: 'owner.read', group: 'directory', label_fa: 'مشاهده مالکان', label_ar: 'عرض أصحاب الأعمال', label_en: 'Read Owners' },
  { key: 'owner.manage', group: 'directory', label_fa: 'ویرایش و تبدیل مالک', label_ar: 'إدارة أصحاب الأعمال', label_en: 'Manage Owners' },
  { key: 'owner.block', group: 'directory', label_fa: 'مسدودسازی و رفع مسدودی کسب‌وکار', label_ar: 'حظر وإلغاء حظر الأعمال', label_en: 'Block/Unblock Businesses' },
  { key: 'branch.approve', group: 'directory', label_fa: 'تأیید و رد شعبه‌ها', label_ar: 'اعتماد ورفض الفروع', label_en: 'Approve/Reject Branches' },
  { key: 'claim.manage', group: 'directory', label_fa: 'بررسی ادعای مالکیت', label_ar: 'مراجعة مطالبات الملكية', label_en: 'Manage Ownership Claims' },

  // Plans & Payments (payment.* strictly restricted to manager+)
  { key: 'plan.read', group: 'billing', label_fa: 'مشاهده پلن‌ها', label_ar: 'عرض الباقات', label_en: 'Read Plans' },
  { key: 'plan.manage', group: 'billing', label_fa: 'مدیریت پلن‌ها و ماتریس قابلیت‌ها', label_ar: 'إدارة الباقات والمزايا', label_en: 'Manage Plans' },
  { key: 'payment.read', group: 'billing', label_fa: 'مشاهده تراکنش‌ها و پرداخت‌ها', label_ar: 'عرض المدفوعات والمعاملات', label_en: 'Read Payments', managerOrAboveOnly: true },
  { key: 'payment.manage', group: 'billing', label_fa: 'مدیریت و بازیابی تراکنش‌ها', label_ar: 'إدارة واسترداد المدفوعات', label_en: 'Manage & Recover Payments', managerOrAboveOnly: true },

  // Support & Moderation
  { key: 'ticket.read', group: 'support', label_fa: 'مشاهده تیکت‌ها', label_ar: 'عرض التذاكر', label_en: 'Read Tickets' },
  { key: 'ticket.reply', group: 'support', label_fa: 'پاسخ و تغییر وضعیت تیکت', label_ar: 'الرد وتحديث التذاكر', label_en: 'Reply & Update Tickets' },
  { key: 'review.moderate', group: 'support', label_fa: 'تأیید و رد دیدگاه‌ها', label_ar: 'مراجعة التعليقات', label_en: 'Moderate Reviews' },
  { key: 'report.decide', group: 'support', label_fa: 'تصمیم‌گیری گزارش تخلف‌ها', label_ar: 'البت في البلاغات', label_en: 'Decide Violation Reports' },
  { key: 'offer.manage', group: 'support', label_fa: 'مدیریت تخفیف‌ها و پیشنهادها', label_ar: 'إدارة العروض والخصومات', label_en: 'Manage Offers' },

  // Communications, Automation & Reports
  { key: 'sms.send', group: 'automation', label_fa: 'ارسال پیامک و مشاهده لاگ پیامک', label_ar: 'إرسال الرسائل النصية', label_en: 'Send SMS & View Logs' },
  { key: 'webhook.manage', group: 'automation', label_fa: 'مدیریت وب‌هوک‌های خروجی', label_ar: 'إدارة الويب هوك', label_en: 'Manage Webhooks', managerOrAboveOnly: true },
  { key: 'automation.manage', group: 'automation', label_fa: 'مدیریت قوانین اتوماسیون', label_ar: 'إدارة قواعد الأتمتة', label_en: 'Manage Automations' },
  { key: 'task.manage', group: 'automation', label_fa: 'مدیریت وظایف پیگیری', label_ar: 'إدارة مهام المتابعة', label_en: 'Manage Tasks' },
  { key: 'report.view', group: 'automation', label_fa: 'مشاهده و اکسپورت گزارش‌ها', label_ar: 'عرض وتصدير التقارير', label_en: 'View & Export Reports' },

  // System, Users, Settings & Secrets (STRICTLY manager+ or owner_admin only!)
  { key: 'settings.read', group: 'system', label_fa: 'مشاهده تنظیمات سیستم', label_ar: 'عرض إعدادات النظام', label_en: 'Read Settings', managerOrAboveOnly: true },
  { key: 'settings.manage', group: 'system', label_fa: 'ویرایش تنظیمات و خزانه رازها', label_ar: 'إدارة الإعدادات وخزنة المفاتيح', label_en: 'Manage Settings & Secrets', managerOrAboveOnly: true },
  { key: 'user.read', group: 'system', label_fa: 'مشاهده کارکنان و کاربران', label_ar: 'عرض الموظفين والمستخدمين', label_en: 'Read Users', managerOrAboveOnly: true },
  { key: 'user.manage', group: 'system', label_fa: 'ایجاد و مدیریت حساب کارکنان', label_ar: 'إدارة حسابات الموظفين', label_en: 'Manage Staff Users', managerOrAboveOnly: true },
  { key: 'rbac.manage', group: 'system', label_fa: 'ویرایش ماتریس نقش و مجوزها', label_ar: 'تعديل مصفوفة الصلاحيات', label_en: 'Edit RBAC Matrix', managerOrAboveOnly: true, ownerAdminOnly: true },
  { key: 'audit.read', group: 'system', label_fa: 'مشاهده لاگ حسابرسی', label_ar: 'عرض سجل التدقيق', label_en: 'Read Audit Logs', managerOrAboveOnly: true },

  // Self-Scoped Portals (Owner & Institutional Steward)
  { key: 'portal.access', group: 'portal', label_fa: 'دسترسی به پورتال مالک (محدود به منابع خود)', label_ar: 'بوابة صاحب العمل (مقيدة بموارده)', label_en: 'Owner Portal Self Access' },
  { key: 'steward.suggest', group: 'portal', label_fa: 'ارسال پیشنهاد اصلاح توسط متولی نهاد (محدود به نهاد خود، بدون انتشار مستقیم)', label_ar: 'تقديم مقترح تعديل من الجهة المتولية (دون نشر مباشر)', label_en: 'Institutional Steward Scoped Suggestions' },
];

export const ALL_PERMISSION_KEYS = PERMISSION_CATALOG.map((p) => p.key);
export const PERMISSION_SET = new Set(ALL_PERMISSION_KEYS);

const RESTRICTED_PREFIXES = ['settings.', 'user.', 'payment.', 'rbac.', 'secrets.'];
const BELOW_MANAGER_ROLES = new Set<string>([
  'content_manager',
  'researcher',
  'translator',
  'media_editor',
  'sales',
  'support',
  'editor',
  'owner',
  'steward',
  'citizen',
]);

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
  if (role === 'steward' && permission !== 'steward.suggest') {
    return false;
  }
  if (role !== 'owner' && role !== 'owner_admin' && permission === 'portal.access') {
    return false;
  }
  if (role !== 'steward' && role !== 'owner_admin' && permission === 'steward.suggest') {
    return false;
  }
  return true;
}

export const DEFAULT_ROLE_PERMISSIONS: Record<CrmRole, string[]> = {
  owner_admin: [...ALL_PERMISSION_KEYS],
  manager: ALL_PERMISSION_KEYS.filter(
    (p) => p !== 'rbac.manage' && p !== 'portal.access' && p !== 'steward.suggest'
  ),
  content_manager: [
    'place.read',
    'place.edit',
    'place.update',
    'place.publish',
    'place.visibility',
    'field_registry.manage',
    'knowledge.verify',
    'translation.edit',
    'translation.publish',
    'media.manage',
    'suggestion.decide',
    'route.manage',
    'content.manage',
    'review.moderate',
    'task.manage',
    'report.view',
  ],
  researcher: [
    'place.read',
    'place.edit',
    'place.update',
    'knowledge.verify',
    'route.manage',
    'content.manage',
    'task.manage',
  ],
  translator: [
    'place.read',
    'translation.edit',
    'task.manage',
  ],
  media_editor: [
    'place.read',
    'media.manage',
    'review.moderate',
    'task.manage',
  ],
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
    'suggestion.decide',
    'offer.manage',
    'task.manage',
    'report.view',
  ],
  editor: [
    'place.read',
    'place.edit',
    'place.update',
    'branch.approve',
    'review.moderate',
    'offer.manage',
    'content.manage',
    'media.manage',
  ],
  owner: ['portal.access'],
  steward: ['steward.suggest'],
};

const VALID_ROLES = new Set<string>([...CRM_ROLES, 'citizen']);

export function normalizeRole(rawRole: string): UserRole {
  if (rawRole === 'admin') return 'owner_admin';
  if (rawRole === 'operator') return 'support';
  if (VALID_ROLES.has(rawRole)) {
    return rawRole as UserRole;
  }
  return 'citizen';
}

export function isStaffRole(role: string): boolean {
  const norm = normalizeRole(role);
  return STAFF_ROLES.includes(norm as CrmRole);
}

export function seedDefaultRolePermissions(db: Database.Database): void {
  const insert = db.prepare('INSERT OR IGNORE INTO role_permissions (role, permission) VALUES (?, ?)');
  const existingTotal = (db.prepare('SELECT COUNT(*) AS c FROM role_permissions').get() as { c: number }).c;

  if (existingTotal === 0) {
    const tx = db.transaction(() => {
      for (const [role, perms] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
        for (const perm of perms) {
          insert.run(role, perm);
        }
      }
    });
    tx();
    db.prepare(`
      INSERT INTO settings (key, value_json, updated_at)
      VALUES ('rbac_stage1_seeded', '{"v":1}', datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')
    `).run();
    return;
  }

  // Incremental migration for pre-existing Phase 1-6 databases:
  // Seed any newly introduced roles that currently have zero permissions, and add Stage 1 knowledge permissions to manager once.
  const stage1Flag = db.prepare(`SELECT value_json FROM settings WHERE key = 'rbac_stage1_seeded'`).get();
  if (!stage1Flag) {
    const tx = db.transaction(() => {
      for (const [role, perms] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
        const cnt = (db.prepare('SELECT COUNT(*) AS c FROM role_permissions WHERE role = ?').get(role) as { c: number }).c;
        if (cnt === 0) {
          for (const perm of perms) {
            insert.run(role, perm);
          }
        }
      }
      // Grant newly introduced Stage 1 knowledge/registry permissions to manager (respecting existing customizations)
      const newManagerPerms = [
        'place.edit',
        'place.publish',
        'field_registry.manage',
        'knowledge.verify',
        'translation.edit',
        'translation.publish',
        'media.manage',
        'suggestion.decide',
        'route.manage',
      ];
      for (const perm of newManagerPerms) {
        insert.run('manager', perm);
      }
      db.prepare(`
        INSERT INTO settings (key, value_json, updated_at)
        VALUES ('rbac_stage1_seeded', '{"v":1}', datetime('now'))
        ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')
      `).run();
    });
    tx();
  }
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
 * Required for owner_admin, manager, content_manager, AND any staff role that holds
 * settings.*, payment.*, secrets.*, or place.publish permissions.
 */
export function roleRequiresTwoFactor(db: Database.Database, roleInput: string): boolean {
  const role = normalizeRole(roleInput);
  if (!isStaffRole(role)) return false;
  if (role === 'owner_admin' || role === 'manager') return true;
  const perms = getPermissionsForRole(db, role);
  return perms.some(
    (p) =>
      p.startsWith('settings.') ||
      p.startsWith('payment.') ||
      p.startsWith('secrets.') ||
      p === 'place.publish'
  );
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
  if (targetRole === 'steward') {
    return { ok: false, status: 400, error: 'دسترسی نقش متولی نهاد (steward) همواره محدود به ارسال پیشنهاد اصلاح برای نهاد خود است.' };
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
