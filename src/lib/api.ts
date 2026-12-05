import { formatJalaliDate, formatJalaliDateTime } from '../i18n';

// In-memory JWT access token & CSRF token store (never written to localStorage or sessionStorage)
let memoryAccessToken: string | null = null;
let memoryCsrfToken: string | null = null;
let refreshInFlight: Promise<string | null> | null = null;

export function setAccessToken(token: string | null, csrfToken?: string | null): void {
  memoryAccessToken = token;
  if (csrfToken !== undefined) {
    memoryCsrfToken = csrfToken;
  } else if (token === null) {
    memoryCsrfToken = null;
  }
}

export function getAccessToken(): string | null {
  return memoryAccessToken;
}

export function createIdempotencyKey(prefix = 'kq'): string {
  const rand = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
}

export async function silentRefresh(): Promise<{ accessToken: string; csrfToken?: string; user: AuthUser } | null> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'KojaQomSPA',
    };
    if (memoryCsrfToken) headers['X-CSRF-Token'] = memoryCsrfToken;

    const res = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers,
    });
    if (!res.ok) {
      memoryAccessToken = null;
      memoryCsrfToken = null;
      return null;
    }
    const data = (await res.json()) as { accessToken: string; csrfToken?: string; user: AuthUser };
    memoryAccessToken = data.accessToken;
    if (data.csrfToken) memoryCsrfToken = data.csrfToken;
    return data;
  } catch {
    memoryAccessToken = null;
    memoryCsrfToken = null;
    return null;
  }
}

export async function apiFetch<T = Record<string, unknown>>(
  url: string,
  options: RequestInit & { idempotencyKey?: string; skipRetry?: boolean } = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'KojaQomSPA');
  if (memoryCsrfToken) {
    headers.set('X-CSRF-Token', memoryCsrfToken);
  }
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryAccessToken) {
    headers.set('Authorization', `Bearer ${memoryAccessToken}`);
  }
  if (options.idempotencyKey) {
    headers.set('Idempotency-Key', options.idempotencyKey);
  }

  let res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && !options.skipRetry && !url.startsWith('/api/auth/')) {
    if (!refreshInFlight) {
      refreshInFlight = silentRefresh().then((r) => {
        refreshInFlight = null;
        return r ? r.accessToken : null;
      });
    }
    const nextToken = await refreshInFlight;
    if (nextToken) {
      headers.set('Authorization', `Bearer ${nextToken}`);
      res = await fetch(url, { ...options, headers, credentials: 'include' });
    }
  }

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const errObj = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
    const err = new Error(String(errObj.error || errObj.title || 'خطا در ارتباط با سرور')) as Error & {
      status?: number;
      code?: string;
      payload?: Record<string, unknown>;
    };
    err.status = res.status;
    err.code = typeof errObj.code === 'string' ? errObj.code : undefined;
    err.payload = errObj;
    throw err;
  }

  return data as T;
}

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

export interface AuthUser {
  id: number;
  uuid?: string;
  name: string;
  email: string;
  phone: string;
  mobile_e164?: string | null;
  mobile_verified?: boolean;
  role: UserRole;
  permissions?: string[];
  is_staff?: boolean;
  is_active?: boolean;
  totp_enabled?: boolean;
  requires_2fa?: boolean;
  owner_id: number | null;
  owner_blocked: boolean;
  portal_active: boolean;
  steward_organization_id?: number | null;
  steward_organization_name?: string | null;
}

export function isStaffUser(user?: AuthUser | null): boolean {
  if (!user) return false;
  if (typeof user.is_staff === 'boolean') return user.is_staff;
  return [
    'owner_admin',
    'manager',
    'content_manager',
    'researcher',
    'translator',
    'media_editor',
    'sales',
    'support',
    'editor',
  ].includes(user.role);
}

export function hasPermission(user: AuthUser | null | undefined, perm: string): boolean {
  if (!user) return false;
  if (user.role === 'owner_admin') return true;
  return Boolean(user.permissions?.includes(perm));
}

export interface Category {
  id: number;
  slug: string;
  name: string;
}

export interface Neighborhood {
  id: number;
  slug: string;
  name: string;
  lat: number;
  lng: number;
}

export interface EntitlementTier {
  duration_days: number;
  max_gallery: number;
  max_offers: number;
  max_branches: number;
  can_reply_reviews: boolean;
  can_urgent_ticket: boolean;
  has_gold_tick: boolean;
  has_blue_tick_included: boolean;
  price_toman: number;
}

export interface FieldRegistryOption {
  value: string;
  label_fa: string;
  label_ar?: string;
  label_en?: string;
}

export interface FieldRegistryDefinition {
  id: number;
  kind_id: number;
  field_key: string;
  label_fa: string;
  label_ar: string;
  label_en: string;
  field_type: 'text' | 'textarea' | 'number' | 'boolean' | 'select' | 'multiselect' | 'url';
  options: FieldRegistryOption[];
  is_required: boolean;
  is_filterable: boolean;
  sort_order: number;
}

export interface FieldRegistryKind {
  id: number;
  code: string;
  layer: 'knowledge' | 'commercial';
  title_fa: string;
  title_ar: string;
  title_en: string;
  icon: string;
  color: string;
  allow_commercial_ads: boolean;
  strict_moderation: boolean;
  subkinds: Array<{
    id: number;
    code: string;
    title_fa: string;
    title_ar: string;
    title_en: string;
  }>;
  fields: FieldRegistryDefinition[];
}

export interface PlaceSummary {
  id: number;
  uuid?: string;
  slug: string;
  title: string;
  excerpt: string;
  description?: string;
  place_type: 'business' | 'online_business' | 'landmark' | 'service';
  content_layer?: 'knowledge' | 'commercial';
  editorial_status?: string;
  kind_id?: number | null;
  kind_code?: string | null;
  kind_title_fa?: string | null;
  kind_title_ar?: string | null;
  kind_title_en?: string | null;
  kind_color?: string | null;
  subkind_code?: string | null;
  subkind_title_fa?: string | null;
  organization_name?: string | null;
  last_verified_at?: string | null;
  verified_by_name?: string | null;
  allow_commercial_ads?: boolean;
  strict_moderation?: boolean;
  is_sponsored?: boolean;
  sponsored_label?: string;
  locale_used?: 'fa' | 'ar' | 'en';
  fallback_to_fa?: boolean;
  category_name?: string;
  category_slug?: string;
  neighborhood_name?: string;
  neighborhood_slug?: string;
  address: string;
  phone: string;
  website?: string;
  instagram?: string;
  telegram?: string;
  whatsapp?: string;
  eitaa?: string;
  delivery_scope?: string;
  has_physical_address?: number;
  lat: number;
  lng: number;
  price_level?: string;
  cover_image: string;
  gallery?: string[];
  amenities?: string[];
  working_hours?: Record<string, { open: string; close: string; closed: boolean }>;
  rating: number;
  reviews_count: number;
  is_open_now?: boolean;
  is_featured?: number;
  is_promoted?: number;
  effective_plan?: 'free' | 'featured' | 'vip';
  blue_tick?: boolean;
  gold_tick?: boolean;
  owner_id?: number | null;
  owner_brand?: string;
  views_count?: number;
  active_offer?: {
    id: number;
    title: string;
    discount_label: string;
    coupon_code: string;
    expires_at: string;
  } | null;
}

export function faNum(value: number | string | null | undefined): string {
  const s = String(value ?? '');
  return s.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}

export function faPrice(amount: number): string {
  if (!amount) return 'رایگان';
  return `${faNum(amount.toLocaleString('en-US'))} تومان`;
}

export function faDate(iso?: string | null): string {
  return formatJalaliDate(iso, 'fa');
}

export function faDateTime(iso?: string | null): string {
  return formatJalaliDateTime(iso, 'fa');
}

export const LABELS: Record<string, Record<string, string>> = {
  crm_role: {
    owner_admin: 'مدیر اصلی (owner_admin)',
    manager: 'مدیر عملیات (manager)',
    content_manager: 'سردبیر / مدیر محتوا (content_manager)',
    researcher: 'پژوهشگر دانش شهر (researcher)',
    translator: 'مترجم عربی/انگلیسی (translator)',
    media_editor: 'ویراستار رسانه (media_editor)',
    sales: 'کارشناس فروش (sales)',
    support: 'پشتیبان و نظارت (support)',
    editor: 'ویراستار محتوا (editor)',
    owner: 'صاحب کسب‌وکار (owner)',
    steward: 'متولی نهاد (steward)',
    citizen: 'شهروند',
  },
  place_type: {
    business: 'کسب‌وکار حضوری',
    online_business: 'کسب‌وکار آنلاین قم',
    landmark: 'جاذبه گردشگری',
    service: 'خدمات شهری و اقامت',
  },
  delivery_scope: {
    qom_only: 'ارسال درون‌شهری قم',
    qom_and_iran: 'ارسال به قم و سراسر کشور',
    digital_service: 'خدمات آنلاین و غیرحضوری',
  },
  price_level: {
    economic: 'اقتصادی',
    moderate: 'متوسط',
    upscale: 'ویژه',
    luxury: 'لوکس',
  },
  offer_scope: {
    in_person: 'حضوری',
    online: 'آنلاین',
    both: 'حضوری و آنلاین',
  },
  ticket_category: {
    support: 'پشتیبانی عمومی',
    violation_report: 'گزارش تخلف کسب‌وکار',
    unblock_appeal: 'درخواست رفع مسدودیت',
    billing: 'مالی و پکیج‌ها',
    blog_link: 'درخواست لینک مقاله',
    claim: 'احراز مالکیت کسب‌وکار',
    error_report: 'اصلاح اطلاعات مکان',
  },
  ticket_status: {
    open: 'باز / در انتظار بررسی',
    in_progress: 'در حال پیگیری',
    answered: 'پاسخ داده‌شده',
    closed: 'بسته‌شده',
  },
  visibility_status: {
    public: 'انتشار عمومی',
    temp_hidden: 'مخفی موقت',
    page_blocked: 'صفحه نمایشی مسدود',
  },
  plan: {
    free: 'پایه (رایگان)',
    featured: 'برگزیده',
    vip: 'ویژه VIP',
  },
  lead_status: {
    new: 'جدید',
    contacted: 'تماس گرفته شده',
    approved: 'تایید و منتشرشده',
    rejected: 'رد شده',
  },
};

export function labelOf(group: string, key?: string | null): string {
  if (!key) return '—';
  return LABELS[group]?.[key] || key;
}
