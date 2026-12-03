export type Locale = 'fa' | 'en';

const DICT: Record<Locale, Record<string, string>> = {
  fa: {
    'crm.title': 'مرکز مدیریت CRM کجاقم',
    'crm.subtitle': 'مدیریت نقش‌ها، امنیت، لیدها، کسب‌وکارها و نظارت',
    'crm.logout': 'خروج امن',
    'crm.lang.toggle': 'EN',
    'crm.nav.overview': 'داشبورد کلی',
    'crm.nav.leads': 'لیدها و پایپ‌لاین',
    'crm.nav.places': 'کسب‌وکارها و نمایش',
    'crm.nav.branches': 'تأیید شعبه‌ها',
    'crm.nav.claims': 'ادعای مالکیت',
    'crm.nav.owners': 'مالکان و مسدودی‌ها',
    'crm.nav.tickets': 'تیکت‌های پشتیبانی',
    'crm.nav.reports': 'گزارش‌های تخلف',
    'crm.nav.reviews': 'دیدگاه‌ها',
    'crm.nav.offers': 'تخفیف‌های زمان‌دار',
    'crm.nav.editorial': 'محتوای ویراستاری',
    'crm.nav.plans': 'پلن‌ها و تعرفه‌ها',
    'crm.nav.billing': 'پرداخت‌ها و اشتراک‌ها',
    'crm.nav.payments': 'تراکنش‌ها',
    'crm.nav.contacts': 'پیام‌های تماس',
    'crm.nav.sms': 'مرکز پیامک و صف',
    'crm.nav.webhooks': 'وب‌هوک خروجی',
    'crm.nav.automations': 'اتوماسیون',
    'crm.nav.tasks': 'وظایف پیگیری',
    'crm.nav.analytics': 'گزارش‌های تحلیلی',
    'crm.nav.staff': 'کارکنان سیستم',
    'crm.nav.rbac': 'نقش‌ها و مجوزها',
    'crm.nav.secrets': 'خزانه رازها',
    'crm.nav.settings': 'تنظیمات سیستم',
    'crm.nav.audit': 'لاگ حسابرسی',
    'auth.staff.title': 'ورود کارکنان CRM کجاقم',
    'auth.staff.desc': 'ورود کارکنان منحصراً با ایمیل، رمز عبور (Argon2id) و تایید دومرحله‌ای TOTP انجام می‌شود.',
    'auth.setup.title': 'راه‌اندازی مدیر اصلی سامانه (owner_admin)',
    'auth.setup.desc': 'این فرم یک‌بارمصرف است و بلافاصله پس از ثبت مدیر اصلی قفل می‌شود. پس از ایجاد، فعال‌سازی 2FA الزامی است.',
    'auth.2fa.setup.title': 'فعال‌سازی اجباری تایید دومرحله‌ای (TOTP)',
    'auth.2fa.setup.desc': 'کد QR زیر را با اپلیکیشن Google Authenticator یا مشابه اسکن کرده و کد ۶ رقمی را وارد کنید.',
    'auth.2fa.verify.title': 'تایید دومرحله‌ای (2FA)',
    'auth.2fa.verify.desc': 'کد ۶ رقمی فعلی اپلیکیشن احراز هویت خود را برای تکمیل ورود وارد کنید.',
    'role.owner_admin': 'مدیر اصلی (owner_admin)',
    'role.manager': 'مدیر عملیات (manager)',
    'role.sales': 'کارشناس فروش (sales)',
    'role.support': 'پشتیبان و نظارت (support)',
    'role.editor': 'ویراستار محتوا (editor)',
    'role.owner': 'صاحب کسب‌وکار (owner)',
    'role.citizen': 'شهروند',
    'vault.title': 'خزانه کلیدها و رازهای رمزنگاری‌شده (AES-256-GCM)',
    'vault.rotate': 'چرخش کلید رمزنگاری',
    'vault.save': 'ذخیره رمزنگاری‌شده',
    'vault.delete': 'حذف کلید',
    'vault.configured': 'پیکربندی‌شده',
    'vault.not_configured': 'تنظیم‌نشده',
    'audit.title': 'لاگ حسابرسی غیرقابل‌ویرایش',
    'audit.purge': 'پاک‌سازی رکوردهای بالای ۹۰ روز',
    'audit.export': 'خروجی CSV',
    'common.save': 'ذخیره تغییرات',
    'common.cancel': 'انصراف',
    'common.loading': 'در حال بارگذاری...',
    'common.no_permission': 'نقش فعلی شما فاقد مجوز دسترسی به این بخش است.',
  },
  en: {
    'crm.title': 'KojaQom CRM Console',
    'crm.subtitle': 'Governance, RBAC, Security, Leads & Operations',
    'crm.logout': 'Sign Out',
    'crm.lang.toggle': 'فا',
    'crm.nav.overview': 'Overview',
    'crm.nav.leads': 'Leads & Pipeline',
    'crm.nav.places': 'Places & Visibility',
    'crm.nav.branches': 'Branch Approvals',
    'crm.nav.claims': 'Ownership Claims',
    'crm.nav.owners': 'Owners & Blocks',
    'crm.nav.tickets': 'Support Tickets',
    'crm.nav.reports': 'Violation Reports',
    'crm.nav.reviews': 'Reviews',
    'crm.nav.offers': 'Timed Offers',
    'crm.nav.editorial': 'Editorial CMS',
    'crm.nav.plans': 'Plans & Matrix',
    'crm.nav.billing': 'Billing & Recovery',
    'crm.nav.payments': 'Payments',
    'crm.nav.contacts': 'Contacts',
    'crm.nav.sms': 'SMS Queue & Logs',
    'crm.nav.webhooks': 'Outbound Webhooks',
    'crm.nav.automations': 'Automations',
    'crm.nav.tasks': 'Follow-up Tasks',
    'crm.nav.analytics': 'Analytics Reports',
    'crm.nav.staff': 'Staff Users',
    'crm.nav.rbac': 'Roles & RBAC',
    'crm.nav.secrets': 'Secrets Vault',
    'crm.nav.settings': 'System Settings',
    'crm.nav.audit': 'Audit Logs',
    'auth.staff.title': 'KojaQom CRM Staff Sign In',
    'auth.staff.desc': 'Staff authenticate strictly via Email, Argon2id password, and mandatory TOTP 2FA.',
    'auth.setup.title': 'First-Run Owner Admin Setup',
    'auth.setup.desc': 'One-time bootstrap that permanently locks once claimed. Mandatory TOTP 2FA follows immediately.',
    'auth.2fa.setup.title': 'Mandatory TOTP 2FA Enrollment',
    'auth.2fa.setup.desc': 'Scan the QR code in Google Authenticator (or enter the manual key) and submit the 6-digit code.',
    'auth.2fa.verify.title': 'Two-Factor Verification (2FA)',
    'auth.2fa.verify.desc': 'Enter the current 6-digit code from your authenticator app to complete sign-in.',
    'role.owner_admin': 'Owner Admin',
    'role.manager': 'Manager',
    'role.sales': 'Sales Rep',
    'role.support': 'Support Agent',
    'role.editor': 'Content Editor',
    'role.owner': 'Business Owner',
    'role.citizen': 'Citizen',
    'vault.title': 'Encrypted Secrets Vault (AES-256-GCM)',
    'vault.rotate': 'Rotate Master Key',
    'vault.save': 'Encrypt & Save',
    'vault.delete': 'Remove',
    'vault.configured': 'Configured',
    'vault.not_configured': 'Not Configured',
    'audit.title': 'Immutable Audit Logs',
    'audit.purge': 'Purge Logs > 90 Days',
    'audit.export': 'Export CSV',
    'common.save': 'Save Changes',
    'common.cancel': 'Cancel',
    'common.loading': 'Loading...',
    'common.no_permission': 'Your role does not hold permission for this section.',
  },
};

export function translate(locale: Locale, key: string): string {
  return DICT[locale]?.[key] || DICT.fa[key] || key;
}

export function formatJalaliDate(utcInput?: string | null, locale: Locale = 'fa'): string {
  if (!utcInput) return '—';
  try {
    const normalized = utcInput.includes('T')
      ? utcInput
      : utcInput.includes(' ')
        ? `${utcInput.replace(' ', 'T')}Z`
        : `${utcInput}T00:00:00Z`;
    const dt = new Date(normalized);
    if (Number.isNaN(dt.getTime())) return utcInput;
    if (locale === 'en') {
      return new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric' }).format(dt);
    }
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(dt);
  } catch {
    return utcInput;
  }
}

export function formatJalaliDateTime(utcInput?: string | null, locale: Locale = 'fa'): string {
  if (!utcInput) return '—';
  try {
    const normalized = utcInput.includes('T')
      ? utcInput
      : utcInput.includes(' ')
        ? `${utcInput.replace(' ', 'T')}Z`
        : `${utcInput}T00:00:00Z`;
    const dt = new Date(normalized);
    if (Number.isNaN(dt.getTime())) return utcInput;
    if (locale === 'en') {
      return new Intl.DateTimeFormat('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(dt);
    }
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Tehran',
    }).format(dt);
  } catch {
    return utcInput;
  }
}
