import {
  BusinessClaimSubmission,
  CommunicationType,
  CrmRole,
  CrmStage,
  LeadSource,
  Place,
  PlaceType,
  TaskStatus,
} from '../types';

/**
 * Normalizes Persian/Arabic characters and digits for accurate local search.
 */
export function normalizePersian(input: string): string {
  if (!input) return '';
  return input
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[\u064B-\u065F\u0670]/g, '') // remove diacritics
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\u200c/g, ' ') // zero-width non-joiner to space
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Normalizes Iranian phone numbers for exact matching (converts Persian/Arabic digits, +98 -> 0).
 */
export function normalizePhone(input: string): string {
  if (!input) return '';
  const digits = normalizePersian(input).replace(/[^0-9]/g, '');
  if (digits.startsWith('0098')) return `0${digits.slice(4)}`;
  if (digits.startsWith('98') && digits.length >= 12) return `0${digits.slice(2)}`;
  if (digits.length === 10 && digits.startsWith('9')) return `0${digits}`;
  return digits;
}

export function formatToman(amount: number): string {
  return `${amount.toLocaleString('fa-IR')} تومان`;
}

/**
 * Computes profile completeness score (0-100) and missing recommendations for CRM & Owners.
 */
export function calcProfileCompleteness(place: Place): { score: number; missing: string[] } {
  const missing: string[] = [];
  let points = 0;

  if (place.title && place.description && place.description.length > 40) {
    points += 20;
  } else {
    missing.push('توضیحات کامل');
  }

  if (place.phone && place.phone.trim().length >= 8) {
    points += 15;
  } else {
    missing.push('شماره تماس معتبر');
  }

  if (place.address && place.address.length > 10) {
    points += 15;
  } else {
    missing.push('آدرس دقیق');
  }

  if (place.lat && place.lng && place.lat !== 0 && place.lng !== 0) {
    points += 15;
  } else {
    missing.push('مختصات روی نقشه');
  }

  if (place.gallery && place.gallery.length >= 2) {
    points += 15;
  } else {
    missing.push('حداقل ۲ تصویر در گالری');
  }

  if (place.workingHours && Object.keys(place.workingHours).length >= 5) {
    points += 10;
  } else {
    missing.push('ساعات کاری هفتگی');
  }

  if (place.instagram || place.eitaa || place.website || place.telegram) {
    points += 10;
  } else {
    missing.push('شبکه اجتماعی یا وب‌سایت');
  }

  return { score: points, missing };
}

export function isPromotionExpired(place: Place): boolean {
  if (!place.isPromoted || !place.promotionExpiresAtIso) return false;
  const expiry = new Date(place.promotionExpiresAtIso).getTime();
  if (Number.isNaN(expiry)) return false;
  return expiry < Date.now();
}

export function calcHaversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistancePersian(km: number): string {
  if (km < 0.05) return 'چند قدمی';
  if (km < 1) return `${Math.round(km * 1000)} متر`;
  return `${km.toFixed(1)} کیلومتر`;
}

export function getPlaceTypeMeta(placeType: PlaceType): {
  label: string;
  shortLabel: string;
  pinBg: string;
  pinRing: string;
  textColor: string;
} {
  switch (placeType) {
    case 'landmark':
      return {
        label: 'جاذبه دیدنی و تاریخی',
        shortLabel: 'جاذبه دیدنی',
        pinBg: 'bg-amber-600',
        pinRing: 'ring-amber-400',
        textColor: 'text-amber-700',
      };
    case 'service':
      return {
        label: 'خدمات شهری و اقامتی',
        shortLabel: 'خدمت شهری',
        pinBg: 'bg-indigo-600',
        pinRing: 'ring-indigo-400',
        textColor: 'text-indigo-700',
      };
    case 'business':
    default:
      return {
        label: 'کسب‌وکار و صنف محلی',
        shortLabel: 'کسب‌وکار',
        pinBg: 'bg-teal-700',
        pinRing: 'ring-teal-400',
        textColor: 'text-teal-700',
      };
  }
}

export const CRM_STAGE_META: Record<
  CrmStage,
  { label: string; colorClass: string; order: number }
> = {
  new_lead: {
    label: 'سرنخ جدید',
    colorClass: 'bg-sky-50 text-sky-800 border-sky-200',
    order: 1,
  },
  contacted: {
    label: 'تماس اولیه',
    colorClass: 'bg-amber-50 text-amber-800 border-amber-200',
    order: 2,
  },
  awaiting_docs: {
    label: 'در انتظار مدارک',
    colorClass: 'bg-orange-50 text-orange-800 border-orange-200',
    order: 3,
  },
  published_free: {
    label: 'منتشرشده رایگان',
    colorClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    order: 4,
  },
  upsell_pitched: {
    label: 'پیشنهاد پکیج ویژه',
    colorClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    order: 5,
  },
  active_vip: {
    label: 'مشتری ویژه / VIP',
    colorClass: 'bg-teal-50 text-teal-800 border-teal-200',
    order: 6,
  },
  rejected: {
    label: 'نیازمند اصلاح / ردشده',
    colorClass: 'bg-rose-50 text-rose-800 border-rose-200',
    order: 7,
  },
};

export const LEAD_SOURCE_META: Record<LeadSource, { label: string; colorClass: string }> = {
  website_form: { label: 'فرم سایت', colorClass: 'bg-teal-50 text-teal-800 border-teal-200' },
  phone_call: { label: 'تماس تلفنی', colorClass: 'bg-sky-50 text-sky-800 border-sky-200' },
  social_media: { label: 'اینستاگرام / ایتا', colorClass: 'bg-violet-50 text-violet-800 border-violet-200' },
  ads: { label: 'کمپین تبلیغاتی', colorClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  referral: { label: 'معرفی اصناف', colorClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  in_person: { label: 'مراجعه حضوری', colorClass: 'bg-orange-50 text-orange-800 border-orange-200' },
  manual: { label: 'ثبت دستی کارشناس', colorClass: 'bg-slate-100 text-slate-700 border-slate-200' },
};

export const TASK_STATUS_META: Record<TaskStatus, { label: string; colorClass: string }> = {
  new: { label: 'جدید', colorClass: 'bg-sky-50 text-sky-800 border-sky-200' },
  in_progress: { label: 'در حال انجام', colorClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  done: { label: 'انجام‌شده', colorClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  cancelled: { label: 'لغوشده', colorClass: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export const COMM_TYPE_META: Record<CommunicationType, { label: string; colorClass: string }> = {
  call: { label: 'تماس تلفنی', colorClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  message: { label: 'پیامک / پیام‌رسان', colorClass: 'bg-sky-50 text-sky-800 border-sky-200' },
  email: { label: 'ایمیل', colorClass: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  meeting: { label: 'جلسه حضوری', colorClass: 'bg-violet-50 text-violet-800 border-violet-200' },
  note: { label: 'یادداشت داخلی', colorClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  request: { label: 'درخواست وب‌سایت', colorClass: 'bg-amber-50 text-amber-800 border-amber-200' },
};

export function findDuplicateSubmission(
  submissions: BusinessClaimSubmission[],
  phone: string,
  businessName: string,
  excludeId?: string
): BusinessClaimSubmission | undefined {
  const cleanPhone = normalizePhone(phone);
  const cleanName = normalizePersian(businessName);
  return submissions.find((sub) => {
    if (excludeId && sub.id === excludeId) return false;
    const phoneMatch = cleanPhone.length >= 8 && normalizePhone(sub.phone) === cleanPhone;
    const nameMatch = cleanName.length >= 4 && normalizePersian(sub.businessName) === cleanName;
    return phoneMatch || nameMatch;
  });
}

export const CRM_ROLE_META: Record<
  CrmRole,
  { label: string; agentName: string; description: string; badgeClass: string }
> = {
  super_admin: {
    label: 'مدیر کل سیستم',
    agentName: 'مهندس کریمی (مدیر کل)',
    description: 'دسترسی کامل به کل CRM، محتوا، تنظیمات سیستم، نقش‌ها و معماری وردپرس',
    badgeClass: 'bg-slate-900 text-white border-slate-900',
  },
  crm_manager: {
    label: 'مدیر CRM',
    agentName: 'مریم کاظمی (مدیر CRM)',
    description: 'نظارت کامل بر تمام ۱۱ ماژول CRM، گزارش تیم فروش، اشتراک‌ها و تبلیغات',
    badgeClass: 'bg-teal-700 text-white border-teal-700',
  },
  sales_supervisor: {
    label: 'سرپرست فروش و جذب',
    agentName: 'رضا جعفری (سرپرست فروش)',
    description: 'مدیریت سرنخ‌ها، پایپ‌لاین فروش، عملکرد کارشناسان و اشتراک‌های ویژه',
    badgeClass: 'bg-indigo-700 text-white border-indigo-700',
  },
  crm_agent: {
    label: 'کارشناس فروش / جذب',
    agentName: 'سارا محمدی (کارشناس CRM)',
    description: 'پیگیری سرنخ‌ها، ثبت تماس و یادداشت، مدیریت وظایف و پرونده مشتریان',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  support_agent: {
    label: 'کارشناس پشتیبانی',
    agentName: 'حسین طاهری (پشتیبانی)',
    description: 'پاسخگویی به تیکت‌ها، پیام‌های تماس با ما و درخواست‌های اصلاح اطلاعات',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  content_editor: {
    label: 'سردبیر محتوا',
    agentName: 'مهدی رحمانی (سردبیر)',
    description: 'مدیریت مکان‌ها، دسته‌بندی‌ها، رویدادها، مقالات راهنما، نظرات و صفحه اصلی',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  ads_manager: {
    label: 'مدیر تبلیغات',
    agentName: 'نگار حسینی (مدیر تبلیغات)',
    description: 'مدیریت کمپین‌ها، جایگاه‌های تبلیغاتی نقشه و صفحه نخست و گزارش بازدهی',
    badgeClass: 'bg-violet-50 text-violet-800 border-violet-200',
  },
  viewer: {
    label: 'مشاهده‌گر (فقط خواندنی)',
    agentName: 'ناظر سیستم (فقط گزارش)',
    description: 'مشاهده داشبورد و گزارش‌ها بدون دسترسی به ویرایش یا تغییر اطلاعات',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

export type AppPermissionKey =
  | 'crmDashboard'
  | 'crmLeads'
  | 'crmPipeline'
  | 'crmCustomers'
  | 'crmTasks'
  | 'crmComms'
  | 'crmTickets'
  | 'crmSubscriptions'
  | 'crmCampaigns'
  | 'crmReports'
  | 'crmUsers'
  | 'manageContent'
  | 'manageSystem';

export const PERMISSION_LABELS: Record<AppPermissionKey, string> = {
  crmDashboard: 'داشبورد CRM',
  crmLeads: 'مدیریت سرنخ‌ها',
  crmPipeline: 'پایپ‌لاین فروش',
  crmCustomers: 'پرونده مشتریان و کسب‌وکارها',
  crmTasks: 'مدیریت وظایف و پیگیری‌ها',
  crmComms: 'ارتباطات و یادداشت‌ها',
  crmTickets: 'تیکت‌ها و پشتیبانی',
  crmSubscriptions: 'مدیریت اشتراک‌ها و پلن‌ها',
  crmCampaigns: 'مدیریت تبلیغات و کمپین‌ها',
  crmReports: 'گزارش عملکرد تیم',
  crmUsers: 'کاربران و نقش‌ها (RBAC)',
  manageContent: 'مدیریت محتوای سایت (مکان، مقاله، رویداد)',
  manageSystem: 'تنظیمات کل سیستم و معماری وردپرس',
};

export const ROLE_PERMISSIONS: Record<CrmRole, Record<AppPermissionKey, boolean>> = {
  super_admin: {
    crmDashboard: true,
    crmLeads: true,
    crmPipeline: true,
    crmCustomers: true,
    crmTasks: true,
    crmComms: true,
    crmTickets: true,
    crmSubscriptions: true,
    crmCampaigns: true,
    crmReports: true,
    crmUsers: true,
    manageContent: true,
    manageSystem: true,
  },
  crm_manager: {
    crmDashboard: true,
    crmLeads: true,
    crmPipeline: true,
    crmCustomers: true,
    crmTasks: true,
    crmComms: true,
    crmTickets: true,
    crmSubscriptions: true,
    crmCampaigns: true,
    crmReports: true,
    crmUsers: true,
    manageContent: false,
    manageSystem: false,
  },
  sales_supervisor: {
    crmDashboard: true,
    crmLeads: true,
    crmPipeline: true,
    crmCustomers: true,
    crmTasks: true,
    crmComms: true,
    crmTickets: false,
    crmSubscriptions: true,
    crmCampaigns: true,
    crmReports: true,
    crmUsers: false,
    manageContent: false,
    manageSystem: false,
  },
  crm_agent: {
    crmDashboard: true,
    crmLeads: true,
    crmPipeline: true,
    crmCustomers: true,
    crmTasks: true,
    crmComms: true,
    crmTickets: false,
    crmSubscriptions: false,
    crmCampaigns: false,
    crmReports: false,
    crmUsers: false,
    manageContent: false,
    manageSystem: false,
  },
  support_agent: {
    crmDashboard: true,
    crmLeads: false,
    crmPipeline: false,
    crmCustomers: true,
    crmTasks: true,
    crmComms: true,
    crmTickets: true,
    crmSubscriptions: false,
    crmCampaigns: false,
    crmReports: false,
    crmUsers: false,
    manageContent: false,
    manageSystem: false,
  },
  content_editor: {
    crmDashboard: false,
    crmLeads: false,
    crmPipeline: false,
    crmCustomers: false,
    crmTasks: false,
    crmComms: false,
    crmTickets: true,
    crmSubscriptions: false,
    crmCampaigns: false,
    crmReports: false,
    crmUsers: false,
    manageContent: true,
    manageSystem: false,
  },
  ads_manager: {
    crmDashboard: true,
    crmLeads: true,
    crmPipeline: true,
    crmCustomers: true,
    crmTasks: true,
    crmComms: true,
    crmTickets: false,
    crmSubscriptions: true,
    crmCampaigns: true,
    crmReports: true,
    crmUsers: false,
    manageContent: false,
    manageSystem: false,
  },
  viewer: {
    crmDashboard: true,
    crmLeads: true,
    crmPipeline: true,
    crmCustomers: true,
    crmTasks: false,
    crmComms: true,
    crmTickets: false,
    crmSubscriptions: true,
    crmCampaigns: true,
    crmReports: true,
    crmUsers: false,
    manageContent: false,
    manageSystem: false,
  },
};

export function canRoleAccess(role: CrmRole, perm: AppPermissionKey): boolean {
  return Boolean(ROLE_PERMISSIONS[role]?.[perm]);
}
