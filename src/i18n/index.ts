import { useCallback, useEffect, useState } from 'react';

export type Locale = 'fa' | 'ar' | 'en';
export type SupportedLocale = Locale;

export const SUPPORTED_LOCALES: Locale[] = ['fa', 'ar', 'en'];

export const LOCALE_LABELS: Record<Locale, string> = {
  fa: 'فا',
  ar: 'ع',
  en: 'EN',
};

const LOCALE_STORAGE_KEY = 'kq_locale';
const LOCALE_CHANGE_EVENT = 'kq:locale-change';

function readStoredLocale(): Locale {
  if (typeof window === 'undefined') return 'fa';
  try {
    const raw = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (raw === 'ar' || raw === 'en' || raw === 'fa') return raw;
  } catch {
    // ignore storage errors
  }
  return 'fa';
}

function applyDocumentLocale(locale: Locale): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = locale;
  document.documentElement.dir = getLocaleDir(locale);
}

export function useLocale() {
  const [locale, setLocaleState] = useState<Locale>(() => readStoredLocale());

  useEffect(() => {
    applyDocumentLocale(locale);
  }, [locale]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onChange = () => setLocaleState(readStoredLocale());
    window.addEventListener(LOCALE_CHANGE_EVENT, onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener(LOCALE_CHANGE_EVENT, onChange);
      window.removeEventListener('storage', onChange);
    };
  }, []);

  const setLocale = useCallback((next: Locale) => {
    const valid: Locale = next === 'ar' || next === 'en' ? next : 'fa';
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, valid);
    } catch {
      // ignore storage errors
    }
    applyDocumentLocale(valid);
    setLocaleState(valid);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(LOCALE_CHANGE_EVENT));
    }
  }, []);

  return {
    locale,
    dir: getLocaleDir(locale),
    setLocale,
    t: (key: string) => translate(locale, key),
  };
}

export function getLocaleDir(locale: Locale): 'rtl' | 'ltr' {
  return locale === 'en' ? 'ltr' : 'rtl';
}

export function cycleLocale(current: Locale): Locale {
  if (current === 'fa') return 'ar';
  if (current === 'ar') return 'en';
  return 'fa';
}

export function pickLocalizedText(
  locale: Locale,
  item: { fa?: string | null; ar?: string | null; en?: string | null }
): string {
  const target = locale === 'ar' ? item.ar : locale === 'en' ? item.en : item.fa;
  if (target && target.trim().length > 0) return target.trim();
  // Persian fallback rule per spec: never render empty strings when translation is incomplete
  return (item.fa || item.en || item.ar || '').trim();
}

const DICT: Record<Locale, Record<string, string>> = {
  fa: {
    'crm.title': 'مرکز مدیریت پلتفرم کجاقم',
    'crm.subtitle': 'مرجع دانش شهر، کسب‌وکار، CRM و زندگی شهر قم',
    'crm.logout': 'خروج امن',
    'crm.lang.toggle': 'عربي',
    'crm.nav.overview': 'داشبورد کلی',
    'crm.nav.knowledge': 'مرجع دانش و تحریریه',
    'crm.nav.field_registry': 'رجیستری انواع و فیلدهای پویا',
    'crm.nav.leads': 'لیدها و پایپ‌لاین',
    'crm.nav.places': 'مکان‌ها و کسب‌وکارها',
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
    'crm.nav.staff': 'کارکنان و متولیان',
    'crm.nav.rbac': 'نقش‌ها و مجوزها',
    'crm.nav.secrets': 'خزانه رازها',
    'crm.nav.settings': 'تنظیمات سیستم',
    'crm.nav.audit': 'لاگ حسابرسی',
    'auth.staff.title': 'ورود کارکنان پلتفرم کجاقم',
    'auth.staff.desc': 'ورود کارکنان منحصراً با ایمیل، رمز عبور (Argon2id) و تایید دومرحله‌ای TOTP انجام می‌شود.',
    'auth.setup.title': 'راه‌اندازی مدیر اصلی سامانه (owner_admin)',
    'auth.setup.desc': 'این فرم یک‌بارمصرف است و بلافاصله پس از ثبت مدیر اصلی قفل می‌شود. پس از ایجاد، فعال‌سازی 2FA الزامی است.',
    'auth.2fa.setup.title': 'فعال‌سازی اجباری تایید دومرحله‌ای (TOTP)',
    'auth.2fa.setup.desc': 'کد QR زیر را با اپلیکیشن Google Authenticator یا مشابه اسکن کرده و کد ۶ رقمی را وارد کنید.',
    'auth.2fa.verify.title': 'تایید دومرحله‌ای (2FA)',
    'auth.2fa.verify.desc': 'کد ۶ رقمی فعلی اپلیکیشن احراز هویت خود را برای تکمیل ورود وارد کنید.',
    'role.owner_admin': 'مدیر اصلی (owner_admin)',
    'role.manager': 'مدیر عملیات (manager)',
    'role.content_manager': 'سردبیر / مدیر محتوا (content_manager)',
    'role.researcher': 'پژوهشگر دانش شهر (researcher)',
    'role.translator': 'مترجم عربی/انگلیسی (translator)',
    'role.media_editor': 'ویراستار رسانه (media_editor)',
    'role.sales': 'کارشناس فروش (sales)',
    'role.support': 'پشتیبان و نظارت (support)',
    'role.editor': 'ویراستار محتوا (editor)',
    'role.owner': 'صاحب کسب‌وکار (owner)',
    'role.steward': 'متولی نهاد (steward)',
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
    'registry.title': 'رجیستری انواع مکان و فیلدهای پویا',
    'registry.subtitle': 'تعریف انواع سه‌لایه (دانش و تجاری)، زیرنوع‌ها و فیلدهای اختصاصی قابل فیلتر بدون نیاز به تغییر کد',
    'registry.layer.knowledge': 'لایه دانش شهر',
    'registry.layer.commercial': 'لایه تجاری و خدمات',
    'common.save': 'ذخیره تغییرات',
    'common.cancel': 'انصراف',
    'common.loading': 'در حال بارگذاری...',
    'common.no_permission': 'نقش فعلی شما فاقد مجوز دسترسی به این بخش است.',
  },
  ar: {
    'crm.title': 'لوحة إدارة منصة كجاقم',
    'crm.subtitle': 'مرجع معرفة مدينة قم، الأعمال، وعلاقات العملاء',
    'crm.logout': 'تسجيل الخروج الآمن',
    'crm.lang.toggle': 'EN',
    'crm.nav.overview': 'لوحة المعلومات',
    'crm.nav.knowledge': 'مرجع المعرفة والتحرير',
    'crm.nav.field_registry': 'سجل الأنواع والحقول الديناميكية',
    'crm.nav.leads': 'العملاء المحتملون والمسار',
    'crm.nav.places': 'الأماكن والأعمال',
    'crm.nav.branches': 'اعتماد الفروع',
    'crm.nav.claims': 'مطالبات الملكية',
    'crm.nav.owners': 'أصحاب الأعمال والحظر',
    'crm.nav.tickets': 'تذاكر الدعم',
    'crm.nav.reports': 'بلاغات المخالفات',
    'crm.nav.reviews': 'مراجعة التعليقات',
    'crm.nav.offers': 'العروض المؤقتة',
    'crm.nav.editorial': 'المحتوى التحريري',
    'crm.nav.plans': 'الباقات والأسعار',
    'crm.nav.billing': 'المدفوعات والاشتراكات',
    'crm.nav.payments': 'المعاملات',
    'crm.nav.contacts': 'رسائل التواصل',
    'crm.nav.sms': 'مركز الرسائل النصية',
    'crm.nav.webhooks': 'الويب هوك الصادر',
    'crm.nav.automations': 'الأتمتة',
    'crm.nav.tasks': 'مهام المتابعة',
    'crm.nav.analytics': 'التقارير التحليلية',
    'crm.nav.staff': 'الموظفون والمتولون',
    'crm.nav.rbac': 'الأدوار والصلاحيات',
    'crm.nav.secrets': 'خزنة المفاتيح السرية',
    'crm.nav.settings': 'إعدادات النظام',
    'crm.nav.audit': 'سجل التدقيق',
    'auth.staff.title': 'دخول موظفي منصة كجاقم',
    'auth.staff.desc': 'يتم دخول الموظفين عبر البريد الإلكتروني وكلمة المرور والتحقق الثنائي TOTP فقط.',
    'auth.setup.title': 'إعداد المدير الرئيسي (owner_admin)',
    'auth.setup.desc': 'نموذج إعداد لمرة واحدة يُغلق فور التسجيل ويُفعّل التحقق الثنائي.',
    'auth.2fa.setup.title': 'تفعيل التحقق الثنائي الإلزامي (TOTP)',
    'auth.2fa.setup.desc': 'امسح رمز QR بتطبيق المصادقة وأدخل الرمز المكون من ٦ أرقام.',
    'auth.2fa.verify.title': 'التحقق الثنائي (2FA)',
    'auth.2fa.verify.desc': 'أدخل الرمز المكون من ٦ أرقام من تطبيق المصادقة لإتمام الدخول.',
    'role.owner_admin': 'المدير الرئيسي (owner_admin)',
    'role.manager': 'مدير العمليات (manager)',
    'role.content_manager': 'رئيس التحرير / مدير المحتوى',
    'role.researcher': 'باحث وكاتب محتوى معرفي',
    'role.translator': 'مترجم (عربي / إنجليزي)',
    'role.media_editor': 'محرر الوسائط',
    'role.sales': 'مسؤول المبيعات',
    'role.support': 'الدعم والإشراف',
    'role.editor': 'محرر المحتوى',
    'role.owner': 'صاحب عمل',
    'role.steward': 'ممثل جهة متولية (steward)',
    'role.citizen': 'زائر / مواطن',
    'vault.title': 'خزنة المفاتيح المشفرة (AES-256-GCM)',
    'vault.rotate': 'تدوير مفتاح التشفير',
    'vault.save': 'حفظ مشفر',
    'vault.delete': 'حذف المفتاح',
    'vault.configured': 'مُعدّ',
    'vault.not_configured': 'غير مُعدّ',
    'audit.title': 'سجل التدقيق غير القابل للتعديل',
    'audit.purge': 'تنظيف السجلات الأقدم من ٩٠ يوماً',
    'audit.export': 'تصدير CSV',
    'registry.title': 'سجل أنواع الأماكن والحقول الديناميكية',
    'registry.subtitle': 'تخصيص أنواع الأماكن المعرفية والتجارية والحقول القابلة للتصفية دون تعديل الشيفرة',
    'registry.layer.knowledge': 'طبقة المعرفة',
    'registry.layer.commercial': 'الطبقة التجارية',
    'common.save': 'حفظ التغييرات',
    'common.cancel': 'إلغاء',
    'common.loading': 'جاري التحميل...',
    'common.no_permission': 'دورك الحالي لا يملك صلاحية الوصول إلى هذا القسم.',
  },
  en: {
    'crm.title': 'KojaQom Platform Console',
    'crm.subtitle': 'Qom City Knowledge, Commercial Directory & CRM Governance',
    'crm.logout': 'Sign Out',
    'crm.lang.toggle': 'فا',
    'crm.nav.overview': 'Overview',
    'crm.nav.knowledge': 'Knowledge & Editorial',
    'crm.nav.field_registry': 'Dynamic Field Registry',
    'crm.nav.leads': 'Leads & Pipeline',
    'crm.nav.places': 'Places & Directory',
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
    'crm.nav.staff': 'Staff & Stewards',
    'crm.nav.rbac': 'Roles & RBAC',
    'crm.nav.secrets': 'Secrets Vault',
    'crm.nav.settings': 'System Settings',
    'crm.nav.audit': 'Audit Logs',
    'auth.staff.title': 'KojaQom Staff Sign In',
    'auth.staff.desc': 'Staff authenticate strictly via Email, Argon2id password, and mandatory TOTP 2FA.',
    'auth.setup.title': 'First-Run Owner Admin Setup',
    'auth.setup.desc': 'One-time bootstrap that permanently locks once claimed. Mandatory TOTP 2FA follows immediately.',
    'auth.2fa.setup.title': 'Mandatory TOTP 2FA Enrollment',
    'auth.2fa.setup.desc': 'Scan the QR code in Google Authenticator (or enter the manual key) and submit the 6-digit code.',
    'auth.2fa.verify.title': 'Two-Factor Verification (2FA)',
    'auth.2fa.verify.desc': 'Enter the current 6-digit code from your authenticator app to complete sign-in.',
    'role.owner_admin': 'Owner Admin',
    'role.manager': 'Operations Manager',
    'role.content_manager': 'Content Manager',
    'role.researcher': 'Knowledge Researcher',
    'role.translator': 'Translator (AR/EN)',
    'role.media_editor': 'Media Editor',
    'role.sales': 'Sales Rep',
    'role.support': 'Support & Moderation',
    'role.editor': 'Content Editor',
    'role.owner': 'Business Owner',
    'role.steward': 'Institutional Steward',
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
    'registry.title': 'Dynamic Place Kinds & Field Registry',
    'registry.subtitle': 'Manage 3-layer place kinds, subkinds, and typed filterable fields dynamically without code changes',
    'registry.layer.knowledge': 'Knowledge Layer',
    'registry.layer.commercial': 'Commercial Layer',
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
    if (locale === 'ar') {
      return new Intl.DateTimeFormat('ar-SA-u-ca-islamic', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(dt);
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
    if (locale === 'ar') {
      return new Intl.DateTimeFormat('ar-SA-u-ca-islamic', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Tehran',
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
