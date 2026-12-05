import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  BadgeCheck,
  Bookmark,
  BookOpen,
  Building2,
  Check,
  Compass,
  Copy,
  ExternalLink,
  Flag,
  Headphones,
  Info,
  MapPin,
  Phone,
  Route as RouteIcon,
  Share2,
  ShieldCheck,
  Star,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useLocale } from '../i18n';
import { apiFetch, faDate, faNum, FieldRegistryDefinition, labelOf, PlaceSummary } from '../lib/api';
import { buildPlaceSchemaJsonLd, useSeoMeta } from '../lib/seo';
import { LeafletMap } from '../components/LeafletMap';
import { CaptchaPayload, DualCaptchaField, EMPTY_CAPTCHA_PAYLOAD } from '../components/DualCaptchaField';

interface KnowledgeMediaAsset {
  uuid: string;
  media_type: 'image' | 'audio_guide' | 'tour_360' | 'document';
  url: string;
  alt_fa: string;
  caption_fa?: string;
  credit_author?: string;
  license_type?: string;
  language?: string;
  duration_sec?: number | null;
  is_cover?: number;
}

interface KnowledgeSourceItem {
  title_fa: string;
  author?: string;
  publisher?: string;
  publication_year?: string;
  source_type?: string;
  url?: string;
  reliability_level?: string;
  citation_note?: string;
  page_ref?: string;
}

interface KnowledgePersonItem {
  id: number;
  slug: string;
  full_name_fa: string;
  title_fa?: string;
  era?: string;
  birth_year?: string;
  death_year?: string;
  biography_fa?: string;
  relation_role?: string;
  note_fa?: string;
}

interface PlaceDetailPayload {
  place: PlaceSummary;
  noindex?: boolean;
  staff_preview: {
    owner_blocked: boolean;
    visibility_status: string;
    confidential_note: string;
    visibility_notice: string;
    hidden_until: string;
  } | null;
  offers: Array<{
    id: number;
    title: string;
    discount_label: string;
    coupon_code: string;
    offer_scope: string;
    description: string;
    expires_at: string;
  }>;
  branches: Array<{ id: number; title: string; address: string; phone: string }>;
  reviews: Array<{
    id: number;
    author_name: string;
    rating: number;
    body: string;
    owner_reply: string;
    created_at: string;
  }>;
  related_articles: Array<{ id: number; slug: string; title: string; excerpt: string; cover_image: string }>;
  nearby: Array<{ id: number; slug: string; title: string; rating: number; neighborhood_name?: string; kind_title_fa?: string }>;
  knowledge?: {
    field_values: Record<string, unknown>;
    field_definitions: FieldRegistryDefinition[];
    sources: KnowledgeSourceItem[];
    persons: KnowledgePersonItem[];
    media: KnowledgeMediaAsset[];
    organization: {
      slug: string;
      name_fa: string;
      official_phone?: string;
      website?: string;
    } | null;
  };
}

const DAY_LABELS: Record<string, string> = {
  saturday: 'شنبه',
  sunday: 'یکشنبه',
  monday: 'دوشنبه',
  tuesday: 'سه‌شنبه',
  wednesday: 'چهارشنبه',
  thursday: 'پنج‌شنبه',
  friday: 'جمعه',
};

const RELATION_ROLE_FA: Record<string, string> = {
  founder: 'بنیان‌گذار',
  buried_here: 'مدفن',
  resident: 'محل سکونت / فعالیت',
  scholar: 'عالم و پژوهشگر مرتبط',
  architect: 'معمار و طراح',
  related: 'شخصیت مرتبط',
};

const SOURCE_RELIABILITY_FA: Record<string, string> = {
  primary: 'منبع دست‌اول',
  official: 'منبع رسمی',
  secondary: 'منبع پژوهشی',
};

const LICENSE_FA: Record<string, string> = {
  editorial_owned: 'اختصاصی تحریریه کجاقم',
  cc_by: 'مجوز CC-BY',
  cc_by_sa: 'مجوز CC-BY-SA',
  public_domain: 'مالکیت عمومی',
  steward_licensed: 'مجوز رسمی نهاد متولی',
};

function formatDynamicFieldValue(def: FieldRegistryDefinition, raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  if (def.field_type === 'boolean') return raw === true || raw === 'true' ? 'بله' : 'خیر';
  if (def.field_type === 'select') {
    const opt = def.options.find((o) => o.value === String(raw));
    return opt?.label_fa || String(raw);
  }
  if (def.field_type === 'multiselect' && Array.isArray(raw)) {
    return raw
      .map((item) => def.options.find((o) => o.value === String(item))?.label_fa || String(item))
      .join('، ');
  }
  return String(raw);
}

export function PlaceDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user, bookmarkIds, toggleBookmark } = useApp();
  const { locale } = useLocale();
  const [data, setData] = useState<PlaceDetailPayload | null>(null);
  const [unavailable, setUnavailable] = useState<{ title: string; notice: string; hidden_until?: string; reason?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [lightboxImg, setLightboxImg] = useState<{ url: string; alt: string; caption?: string } | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [addedToRoute, setAddedToRoute] = useState(false);

  // Modals
  const [errorModalOpen, setErrorModalOpen] = useState(false);
  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [errReason, setErrReason] = useState('تغییر شماره تماس یا آدرس');
  const [errDetails, setErrDetails] = useState('');
  const [claimName, setClaimName] = useState('');
  const [claimPhone, setClaimPhone] = useState('');
  const [claimNotes, setClaimNotes] = useState('');
  const [modalCaptcha, setModalCaptcha] = useState<CaptchaPayload>(EMPTY_CAPTCHA_PAYLOAD);
  const [modalCaptchaReset, setModalCaptchaReset] = useState(0);
  const [modalFeedback, setModalFeedback] = useState('');

  // Review Form
  const [revRating, setRevRating] = useState(5);
  const [revBody, setRevBody] = useState('');
  const [revStatus, setRevStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadPlace = async () => {
    if (!slug) return;
    setLoading(true);
    setUnavailable(null);
    try {
      const res = await apiFetch<PlaceDetailPayload>(`/api/places/${encodeURIComponent(slug)}?locale=${locale}`);
      setData(res);
    } catch (err) {
      const e = err as Error & { payload?: Record<string, unknown> };
      if (e.payload?.unavailable) {
        setUnavailable({
          title: String(e.payload.title || 'این صفحه در دسترس نیست'),
          notice: String(e.payload.notice || ''),
          hidden_until: String(e.payload.hidden_until || ''),
          reason: String(e.payload.reason || ''),
        });
      } else {
        setUnavailable({ title: 'مکان مورد نظر یافت نشد', notice: e.message });
      }
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPlace();
    setAddedToRoute(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, locale]);

  useEffect(() => {
    if (!data?.place) return;
    try {
      const raw = localStorage.getItem('kq_planner_draft_stops');
      const existing = raw ? (JSON.parse(raw) as Array<{ id: number }>) : [];
      setAddedToRoute(existing.some((item) => item.id === data.place.id));
    } catch {
      // ignore
    }
  }, [data?.place?.id]);

  const pageUrl =
    typeof window !== 'undefined' && data?.place
      ? `${window.location.origin}/place/${data.place.slug}`
      : 'https://kojaqom.ir';

  useSeoMeta({
    title: data?.place
      ? `${data.place.title} | ${data.place.kind_title_fa || 'کجاقم'}`
      : unavailable
        ? `${unavailable.title} | کجاقم`
        : 'کجاقم | مرجع شهر قم',
    description: data?.place?.excerpt || unavailable?.notice || 'معرفی و راهنمای کامل مکان در شهر قم.',
    canonicalPath: data?.place ? `/place/${data.place.slug}` : undefined,
    noindex: Boolean(unavailable || data?.noindex || data?.staff_preview),
    ogType: 'place',
    ogImage: data?.place?.cover_image || undefined,
    jsonLd: data?.place && !data?.noindex && !data?.staff_preview ? buildPlaceSchemaJsonLd(data.place, pageUrl) : null,
  });

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (unavailable || !data) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 mx-auto flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">{unavailable?.title || 'صفحه در دسترس نیست'}</h1>
          <p className="text-sm text-slate-600 leading-relaxed">{unavailable?.notice}</p>
          {unavailable?.hidden_until && (
            <p className="text-xs font-semibold text-amber-800">
              تاریخ بازگشت برنامه‌ریزی‌شده: {faDate(unavailable.hidden_until)}
            </p>
          )}
          <div className="pt-2">
            <Link to="/places" className="inline-block px-5 py-2.5 bg-teal-700 text-white text-sm font-semibold rounded-lg">
              بازگشت به کاوش شهر قم
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { place, staff_preview, offers, branches, reviews, related_articles, nearby, knowledge } = data;
  const isOnline = place.place_type === 'online_business';
  const isKnowledge = place.content_layer === 'knowledge';
  const isReligious = place.kind_code === 'religious';
  const allowCommercialAds = Boolean(place.allow_commercial_ads) && !isKnowledge && !isReligious;
  const isSaved = bookmarkIds.includes(place.id);

  const fieldValues = knowledge?.field_values || {};
  const fieldDefs = knowledge?.field_definitions || [];
  const visitingEtiquette = typeof fieldValues.visiting_etiquette === 'string' ? fieldValues.visiting_etiquette.trim() : '';

  const structuredFields = fieldDefs
    .filter((fd) => fd.field_key !== 'visiting_etiquette')
    .map((fd) => ({
      def: fd,
      display: formatDynamicFieldValue(fd, fieldValues[fd.field_key]),
    }))
    .filter((entry) => entry.display.length > 0);

  const audioGuides = (knowledge?.media || []).filter((m) => m.media_type === 'audio_guide');
  const tours360 = (knowledge?.media || []).filter((m) => m.media_type === 'tour_360');
  const knowledgeImages = (knowledge?.media || []).filter((m) => m.media_type === 'image');

  const trackClick = (metric: 'phone' | 'map' | 'social') => {
    void apiFetch(`/api/places/${place.id}/track`, {
      method: 'POST',
      body: JSON.stringify({ metric }),
    });
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleAddToMyRoute = () => {
    if (isOnline) return;
    try {
      const raw = localStorage.getItem('kq_planner_draft_stops');
      const list = raw ? (JSON.parse(raw) as PlaceSummary[]) : [];
      if (!list.some((p) => p.id === place.id)) {
        list.push(place);
        localStorage.setItem('kq_planner_draft_stops', JSON.stringify(list.slice(0, 15)));
      }
      setAddedToRoute(true);
    } catch {
      // ignore
    }
  };

  const handleCopyCoupon = async (offerId: number, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(offerId);
      setTimeout(() => setCopiedId(null), 2000);
      void apiFetch(`/api/offers/${offerId}/copy`, { method: 'POST' });
    } catch {
      // ignore
    }
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevStatus(null);
    try {
      const res = await apiFetch<{ message?: string; moderated?: boolean }>(`/api/places/${place.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ rating: revRating, body: revBody }),
      });
      setRevBody('');
      setRevStatus({
        type: 'ok',
        text: res.message || 'دیدگاه و امتیاز شما با موفقیت ثبت شد.',
      });
      if (!res.moderated) {
        await loadPlace();
      }
    } catch (err) {
      setRevStatus({ type: 'err', text: err instanceof Error ? err.message : 'خطا در ثبت دیدگاه' });
    }
  };

  const submitErrorReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalFeedback('');
    try {
      const res = await apiFetch<{ message: string }>(`/api/places/${place.id}/report-error`, {
        method: 'POST',
        body: JSON.stringify({ reason: errReason, details: errDetails, ...modalCaptcha }),
      });
      setModalFeedback(res.message);
      setErrDetails('');
      setModalCaptcha(EMPTY_CAPTCHA_PAYLOAD);
      setModalCaptchaReset((n) => n + 1);
    } catch (err) {
      setModalFeedback(err instanceof Error ? err.message : 'خطا در ارسال گزارش');
      setModalCaptchaReset((n) => n + 1);
    }
  };

  const submitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalFeedback('');
    try {
      const res = await apiFetch<{ message: string }>(`/api/places/${place.id}/claim`, {
        method: 'POST',
        body: JSON.stringify({ owner_name: claimName, phone: claimPhone, notes: claimNotes, ...modalCaptcha }),
      });
      setModalFeedback(res.message);
      setClaimName('');
      setClaimPhone('');
      setClaimNotes('');
      setModalCaptcha(EMPTY_CAPTCHA_PAYLOAD);
      setModalCaptchaReset((n) => n + 1);
    } catch (err) {
      setModalFeedback(err instanceof Error ? err.message : 'خطا در ثبت درخواست مالکیت');
      setModalCaptchaReset((n) => n + 1);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Staff Confidential Preview Banner when Blocked / Temp Hidden / Draft */}
      {staff_preview && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-rose-900">
              پیش‌نمایش اختصاصی مدیریت (noindex) — وضعیت:{' '}
              {staff_preview.owner_blocked ? 'مسدودی کل کسب‌وکار' : labelOf('visibility_status', staff_preview.visibility_status)}
            </p>
            <p className="text-xs text-rose-800 mt-1">
              {staff_preview.confidential_note || staff_preview.visibility_notice || 'این صفحه برای عموم نمایش داده نمی‌شود.'}
            </p>
          </div>
          <Link to="/admin" className="px-4 py-2 text-xs font-semibold bg-rose-700 text-white rounded-lg whitespace-nowrap">
            مدیریت در کنسول
          </Link>
        </div>
      )}

      {/* Breadcrumbs */}
      <nav className="flex items-center flex-wrap gap-2 text-xs text-slate-500" aria-label="مسیر راهنما">
        <Link to="/" className="hover:text-slate-900">خانه</Link>
        <span>/</span>
        <Link
          to={isOnline ? '/online' : isKnowledge ? '/places?layer=knowledge' : '/places?layer=commercial'}
          className="hover:text-slate-900"
        >
          {isOnline ? 'کسب‌وکارهای آنلاین قم' : isKnowledge ? 'مرجع دانش شهر قم' : 'خدمات و اصناف قم'}
        </Link>
        {place.kind_title_fa && (
          <>
            <span>/</span>
            <Link to={`/places?kind=${place.kind_code}`} className="hover:text-slate-900">
              {place.kind_title_fa}
            </Link>
          </>
        )}
        <span>/</span>
        <span className="text-slate-800 font-medium">{place.title}</span>
      </nav>

      {/* Hero Split Card — Museum/Archival Paper treatment for Knowledge Layer */}
      <section
        className={`rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch border ${
          isKnowledge ? 'bg-[#FBF9F5] border-stone-200' : 'bg-white border-slate-200'
        }`}
      >
        <div className="lg:col-span-5 bg-stone-100">
          <img
            src={place.cover_image}
            alt={place.title}
            referrerPolicy="no-referrer"
            className="w-full h-64 lg:h-full object-cover"
          />
        </div>

        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            {/* Clean Unboxed Metadata */}
            <div className="flex items-center flex-wrap gap-2 text-xs text-slate-500">
              <span className="font-bold text-teal-900">
                {place.kind_title_fa || labelOf('place_type', place.place_type)}
              </span>
              {place.subkind_title_fa && (
                <>
                  <span>·</span>
                  <span>{place.subkind_title_fa}</span>
                </>
              )}
              {place.neighborhood_name && (
                <>
                  <span>·</span>
                  <span>محله {place.neighborhood_name}</span>
                </>
              )}
              {!isKnowledge && place.is_sponsored && (
                <>
                  <span>·</span>
                  <span className="font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                    {place.sponsored_label || 'پیشنهاد ویژه / حمایت‌شده'}
                  </span>
                </>
              )}
              {!isKnowledge && place.rating > 0 && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-800 tabular-nums">
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                    {faNum(place.rating.toFixed(1))} ({faNum(place.reviews_count)} دیدگاه)
                  </span>
                </>
              )}
              <span>·</span>
              <span className={place.is_open_now ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                {place.is_open_now ? 'اکنون باز است' : 'بسته است'}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 flex items-center gap-2 flex-wrap">
              <span>{place.title}</span>
              {!isKnowledge && place.gold_tick && <BadgeCheck className="w-6 h-6 text-amber-500 shrink-0" />}
              {!isKnowledge && !place.gold_tick && place.blue_tick && <BadgeCheck className="w-6 h-6 text-sky-600 shrink-0" />}
            </h1>

            <p className="text-sm sm:text-base text-slate-700 leading-relaxed">{place.excerpt}</p>

            {/* Knowledge Layer Editorial Trust Ribbon */}
            {isKnowledge && (
              <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-stone-600 border-t border-stone-200/80">
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                  <ShieldCheck className="w-4 h-4" />
                  راستی‌آزمایی تحریریه: {place.last_verified_at ? faDate(place.last_verified_at) : 'تاییدشده'}
                </span>
                {place.verified_by_name && <span>ویراستار: {place.verified_by_name}</span>}
                {knowledge?.organization && (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-stone-500" />
                    متولی: {knowledge.organization.name_fa}
                  </span>
                )}
                {isReligious && (
                  <span className="text-teal-900 font-medium">بدون تبلیغات تجاری در بدنهٔ صفحه</span>
                )}
              </div>
            )}

            {place.fallback_to_fa && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 shrink-0" />
                ترجمهٔ منتشرشده برای زبان انتخابی هنوز تکمیل نشده است؛ متن مرجع فارسی نمایش داده می‌شود.
              </p>
            )}
          </div>

          <div className="space-y-3">
            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-2.5">
              {place.phone && (
                <a
                  href={`tel:${place.phone.replace(/[^0-9+]/g, '')}`}
                  onClick={() => trackClick('phone')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  <span dir="ltr" className="tabular-nums">{place.phone}</span>
                </a>
              )}

              {isOnline ? (
                <>
                  {place.website && (
                    <a
                      href={place.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackClick('social')}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg"
                    >
                      فروشگاه اینترنتی
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                  {place.instagram && (
                    <a
                      href={`https://instagram.com/${place.instagram}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackClick('social')}
                      className="px-4 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg"
                    >
                      اینستاگرام
                    </a>
                  )}
                  {place.eitaa && (
                    <a
                      href={`https://eitaa.com/${place.eitaa}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackClick('social')}
                      className="px-4 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg"
                    >
                      ایتا
                    </a>
                  )}
                </>
              ) : (
                <>
                  <a
                    href={`https://neshan.org/maps/routing/car/destination/${place.lat},${place.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackClick('map')}
                    className="px-4 py-2.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg"
                  >
                    مسیریابی نشان
                  </a>
                  <a
                    href={`https://balad.ir/directions/driving?destination=${place.lng},${place.lat}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackClick('map')}
                    className="px-4 py-2.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg"
                  >
                    مسیریابی بلد
                  </a>
                </>
              )}

              <button
                type="button"
                onClick={() => void toggleBookmark(place.id)}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 border text-sm font-semibold rounded-lg transition-colors ${
                  isSaved
                    ? 'bg-teal-50 border-teal-300 text-teal-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Bookmark className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
                {isSaved ? 'نشان‌شده' : 'نشان کردن'}
              </button>

              {!isOnline && (
                addedToRoute ? (
                  <Link
                    to="/planner"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-emerald-300 bg-emerald-50 text-emerald-900 text-sm font-semibold rounded-lg transition-colors"
                  >
                    <Check className="w-4 h-4" />
                    در مسیر من (مشاهده برنامه‌ریز)
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={handleAddToMyRoute}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-teal-200 bg-teal-50/60 hover:bg-teal-100 text-teal-900 text-sm font-semibold rounded-lg transition-colors"
                  >
                    <RouteIcon className="w-4 h-4" />
                    افزودن به مسیر من
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold rounded-lg"
              >
                <Share2 className="w-4 h-4" />
                {shareCopied ? 'لینک کپی شد' : 'اشتراک‌گذاری'}
              </button>
            </div>

            {/* Secondary Trust & Citizen Reporting Row */}
            <div className="pt-3 border-t border-slate-200/70 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setModalFeedback('');
                  setErrorModalOpen(true);
                }}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                {isKnowledge ? 'گزارش خطای سریع' : 'اصلاح اطلاعات (آدرس/تلفن)'}
              </button>
              <Link
                to={`/track?place_id=${place.id}&place_title=${encodeURIComponent(place.title)}`}
                className="px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg"
              >
                ثبت پیشنهاد اصلاح با کد رهگیری
              </Link>

              {/* Commercial violation report & ownership claim are strictly for Commercial Layer (NEVER on Knowledge/Sacred pages) */}
              {allowCommercialAds && (
                <>
                  <Link
                    to={`/tickets?report_place=${place.id}&place_title=${encodeURIComponent(place.title)}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 border border-rose-200 bg-rose-50/50 hover:bg-rose-50 rounded-lg transition-colors"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    گزارش تخلف کسب‌وکار
                  </Link>

                  {!place.owner_id && (
                    <button
                      type="button"
                      onClick={() => {
                        setModalFeedback('');
                        setClaimModalOpen(true);
                      }}
                      className="px-3.5 py-2 text-xs font-semibold text-teal-800 border border-teal-200 hover:bg-teal-50 rounded-lg"
                    >
                      ثبت مالکیت این کسب‌وکار
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content + Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-6">
          {/* Dignified Visiting Etiquette Panel for Religious / Sacred Places */}
          {isReligious && visitingEtiquette && (
            <section className="bg-[#FBF9F5] border border-teal-900/20 rounded-xl p-6 space-y-2.5">
              <div className="flex items-center gap-2 text-teal-900">
                <ShieldCheck className="w-5 h-5" />
                <h2 className="text-base font-extrabold">آداب زیارت، پوشش و شأن بازدید</h2>
              </div>
              <p className="text-sm sm:text-base text-stone-800 leading-8 whitespace-pre-line">{visitingEtiquette}</p>
            </section>
          )}

          {/* Active Timed Offers — Strictly Commercial Layer Only (Never rendered on Religious / Knowledge pages) */}
          {allowCommercialAds && offers.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900">تخفیف‌ها و کدهای تخفیف فعال</h2>
              <div className="divide-y divide-slate-100">
                {offers.map((off) => (
                  <div key={off.id} className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="text-xs text-slate-500 mb-1">
                        <span className="font-bold text-rose-700">{off.discount_label}</span>
                        <span> · </span>
                        <span>{labelOf('offer_scope', off.offer_scope)}</span>
                        <span> · </span>
                        <span>اعتبار تا {faDate(off.expires_at)}</span>
                      </div>
                      <h3 className="font-bold text-slate-900">{off.title}</h3>
                      {off.description && <p className="text-xs text-slate-600 mt-1">{off.description}</p>}
                    </div>
                    {off.coupon_code && (
                      <div className="flex items-center gap-2 shrink-0">
                        <code dir="ltr" className="px-3 py-1.5 bg-slate-100 rounded-lg text-sm font-mono font-bold text-slate-800">
                          {off.coupon_code}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopyCoupon(off.id, off.coupon_code)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg"
                        >
                          {copiedId === off.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedId === off.id ? 'کپی شد' : 'کپی کد'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Description & Editorial Reading Column */}
          <section className={`rounded-xl p-6 sm:p-8 space-y-5 border ${isKnowledge ? 'bg-[#FBF9F5] border-stone-200' : 'bg-white border-slate-200'}`}>
            <h2 className="text-lg font-extrabold text-slate-900">
              {isKnowledge ? 'معرفی، پیشینه و توضیحات تحریریه' : 'معرفی و توضیحات'}
            </h2>
            <p className="text-sm sm:text-base text-slate-700 leading-8 max-w-prose whitespace-pre-line">{place.description}</p>

            {/* Accession-Style Structured Field Registry Grid (dl) */}
            {structuredFields.length > 0 && (
              <div className="pt-5 border-t border-stone-200/80">
                <h3 className="text-sm font-bold text-stone-900 mb-3">
                  مشخصات تخصصی ({place.kind_title_fa})
                </h3>
                <dl className="divide-y divide-stone-200/70 border-y border-stone-200/70">
                  {structuredFields.map(({ def, display }) => (
                    <div key={def.id} className="py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 text-sm">
                      <dt className="font-semibold text-stone-600">{def.label_fa}</dt>
                      <dd className="sm:col-span-2 text-stone-900">{display}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {place.amenities && place.amenities.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-sm font-bold text-slate-900 mb-3">امکانات و دسترسی‌پذیری</h3>
                <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-700">
                  {place.amenities.map((am) => (
                    <span key={am} className="inline-flex items-center gap-1.5">
                      <Check className="w-4 h-4 text-teal-700" />
                      {am}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Audio Guides & 360 Virtual Tours (Knowledge Media Assets) */}
          {(audioGuides.length > 0 || tours360.length > 0) && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <h2 className="text-lg font-bold text-slate-900">راهنمای صوتی و تور مجازی ۳۶۰ درجه</h2>

              {audioGuides.length > 0 && (
                <div className="space-y-3">
                  {audioGuides.map((ag) => (
                    <div key={ag.uuid} className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs text-stone-600">
                        <span className="inline-flex items-center gap-1.5 font-bold text-stone-900">
                          <Headphones className="w-4 h-4 text-teal-800" />
                          {ag.alt_fa}
                        </span>
                        {ag.credit_author && <span>پدیدآورنده: {ag.credit_author}</span>}
                      </div>
                      <audio controls preload="none" className="w-full">
                        <source src={ag.url} />
                      </audio>
                    </div>
                  ))}
                </div>
              )}

              {tours360.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {tours360.map((tr) => (
                    <a
                      key={tr.uuid}
                      href={tr.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-4 rounded-xl border border-teal-200 bg-teal-50/50 hover:bg-teal-50 flex items-center justify-between gap-3 transition-colors"
                    >
                      <div>
                        <div className="inline-flex items-center gap-1.5 text-sm font-bold text-teal-900">
                          <Compass className="w-4 h-4" />
                          <span>{tr.alt_fa}</span>
                        </div>
                        {tr.credit_author && (
                          <p className="text-xs text-teal-800 mt-1">تهیه و مجوز: {tr.credit_author}</p>
                        )}
                      </div>
                      <ExternalLink className="w-4 h-4 text-teal-800 shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Gallery (Knowledge EXIF-stripped assets with captions/licenses + base gallery) */}
          {(knowledgeImages.length > 0 || (place.gallery && place.gallery.length > 0)) && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900">گالری تصاویر</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {knowledgeImages.map((img) => (
                  <figure key={img.uuid} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setLightboxImg({ url: img.url, alt: img.alt_fa, caption: img.caption_fa || img.credit_author })}
                      className="w-full aspect-[4/3] rounded-lg overflow-hidden bg-stone-100 border border-stone-200 hover:opacity-90 transition-opacity"
                    >
                      <img src={img.url} alt={img.alt_fa} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    </button>
                    <figcaption className="text-[11px] text-stone-500 line-clamp-1">
                      {img.caption_fa || img.alt_fa}
                      {img.license_type ? ` · ${LICENSE_FA[img.license_type] || img.license_type}` : ''}
                    </figcaption>
                  </figure>
                ))}
                {(place.gallery || []).map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setLightboxImg({ url: imgUrl, alt: place.title })}
                    className="aspect-[4/3] rounded-lg overflow-hidden bg-slate-100 border border-slate-200 hover:opacity-90 transition-opacity"
                  >
                    <img src={imgUrl} alt={place.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Related Historical / Religious Figures (Knowledge Layer) */}
          {knowledge?.persons && knowledge.persons.length > 0 && (
            <section className="bg-[#FBF9F5] border border-stone-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-teal-900" />
                <h2 className="text-lg font-extrabold text-stone-900">شخصیت‌های تاریخی و مذهبی مرتبط</h2>
              </div>
              <div className="divide-y divide-stone-200">
                {knowledge.persons.map((pr) => (
                  <div key={pr.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-stone-900">{pr.full_name_fa}</h3>
                        <p className="text-xs text-stone-500">
                          {[pr.title_fa, pr.era, pr.birth_year && pr.death_year ? `${pr.birth_year} – ${pr.death_year}` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      {pr.relation_role && (
                        <span className="text-xs font-semibold text-teal-900 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded">
                          {RELATION_ROLE_FA[pr.relation_role] || pr.relation_role}
                        </span>
                      )}
                    </div>
                    {(pr.note_fa || pr.biography_fa) && (
                      <p className="text-sm text-stone-700 leading-relaxed">{pr.note_fa || pr.biography_fa}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Credible Sources & Citations (Institutional Footnotes) */}
          {knowledge?.sources && knowledge.sources.length > 0 && (
            <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-stone-700" />
                <h2 className="text-base font-extrabold text-stone-900">منابع و مراجع راستی‌آزمایی</h2>
              </div>
              <ol className="space-y-2.5 text-xs sm:text-sm text-stone-700 list-decimal list-inside">
                {knowledge.sources.map((src, idx) => (
                  <li key={`${src.title_fa}-${idx}`} className="leading-relaxed">
                    <span className="font-bold text-stone-900">{src.title_fa}</span>
                    {src.author && <span> — {src.author}</span>}
                    {src.publisher && <span> ({src.publisher}{src.publication_year ? `، ${src.publication_year}` : ''})</span>}
                    {src.page_ref && <span className="text-stone-500"> · {src.page_ref}</span>}
                    {src.reliability_level && (
                      <span className="mr-2 text-[11px] font-semibold text-emerald-800">
                        [{SOURCE_RELIABILITY_FA[src.reliability_level] || src.reliability_level}]
                      </span>
                    )}
                    {src.url && (
                      <a
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mr-2 text-teal-800 hover:underline inline-flex items-center gap-0.5"
                      >
                        مشاهده منبع
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* Branches (Commercial Only) */}
          {allowCommercialAds && branches.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900">شعب فعال این برند</h2>
              <ul className="divide-y divide-slate-100">
                {branches.map((br) => (
                  <li key={br.id} className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                    <div>
                      <strong className="text-slate-900 block">{br.title}</strong>
                      <span className="text-slate-600 text-xs">{br.address}</span>
                    </div>
                    {br.phone && (
                      <span dir="ltr" className="text-xs font-semibold text-slate-700 tabular-nums">{br.phone}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Related Articles */}
          {related_articles.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900">مطالب مرتبط در مجله شهری</h2>
              <div className="space-y-3">
                {related_articles.map((art) => (
                  <Link key={art.id} to="/magazine" className="block p-3 rounded-lg border border-slate-100 hover:border-slate-300 transition-colors">
                    <h3 className="font-bold text-sm text-slate-900">{art.title}</h3>
                    <p className="text-xs text-slate-500 mt-1">{art.excerpt}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Reviews & Authenticated Review Submission */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {isKnowledge ? 'تجربه و یادداشت زائران و بازدیدکنندگان' : 'دیدگاه شهروندان و پاسخ رسمی مالک'}
              </h2>
              {place.strict_moderation && (
                <p className="text-xs text-stone-600 mt-1">
                  به‌منظور حفظ شأن و احترام اماکن مذهبی، تمامی دیدگاه‌ها پیش از انتشار توسط تحریریه بررسی می‌شوند.
                </p>
              )}
            </div>

            {reviews.length === 0 ? (
              <p className="text-sm text-slate-500">هنوز دیدگاهی منتشر نشده است. اولین نفری باشید که تجربه خود را ثبت می‌کند.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {reviews.map((rev) => (
                  <div key={rev.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <div className="flex items-center gap-2">
                        <strong className="text-sm text-slate-900">{rev.author_name}</strong>
                        <span>·</span>
                        <span className="inline-flex items-center gap-0.5 text-amber-600 font-semibold tabular-nums">
                          <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                          {faNum(rev.rating)} از ۵
                        </span>
                      </div>
                      <span>{faDate(rev.created_at)}</span>
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed">{rev.body}</p>
                    {rev.owner_reply && (
                      <div className="mt-2 bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-700">
                        <strong className="text-teal-800 block mb-1">پاسخ رسمی:</strong>
                        {rev.owner_reply}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="pt-5 border-t border-slate-200">
              <h3 className="text-base font-bold text-slate-900 mb-3">ثبت دیدگاه و تجربه شما</h3>
              {user ? (
                <form onSubmit={submitReview} className="space-y-3">
                  <div className="flex items-center gap-3">
                    <label className="text-xs font-semibold text-slate-700">امتیاز شما:</label>
                    <select
                      value={revRating}
                      onChange={(e) => setRevRating(Number(e.target.value))}
                      className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      <option value={5}>۵ — عالی</option>
                      <option value={4}>۴ — خوب</option>
                      <option value={3}>۳ — متوسط</option>
                      <option value={2}>۲ — ضعیف</option>
                      <option value={1}>۱ — بسیار ضعیف</option>
                    </select>
                  </div>
                  <textarea
                    value={revBody}
                    onChange={(e) => setRevBody(e.target.value)}
                    rows={3}
                    required
                    minLength={6}
                    placeholder="تجربه و نکات مفید خود برای سایر بازدیدکنندگان را بنویسید..."
                    className="w-full p-3 text-sm border border-slate-200 rounded-lg focus:border-teal-600 outline-none"
                  />
                  <div className="flex items-center gap-3">
                    <button type="submit" className="px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg">
                      ارسال دیدگاه
                    </button>
                    {revStatus && (
                      <span className={`text-xs font-medium ${revStatus.type === 'ok' ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {revStatus.text}
                      </span>
                    )}
                  </div>
                </form>
              ) : (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-slate-600">برای جلوگیری از نظرات جعلی، ثبت دیدگاه نیازمند ورود به حساب کاربری است.</p>
                  <Link to="/account" className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg whitespace-nowrap">
                    ورود یا ثبت‌نام سریع
                  </Link>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Sidebar */}
        <aside className="lg:col-span-4 space-y-6">
          {/* Steward Organization Card (Knowledge Layer) */}
          {knowledge?.organization && (
            <div className="bg-[#FBF9F5] border border-stone-200 rounded-xl p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-stone-900">
                <Building2 className="w-4 h-4 text-teal-800" />
                <h3 className="text-sm font-extrabold">نهاد و متولی رسمی</h3>
              </div>
              <p className="text-sm font-bold text-stone-900">{knowledge.organization.name_fa}</p>
              {knowledge.organization.official_phone && (
                <p className="text-xs text-stone-600">
                  تلفن رسمی: <span dir="ltr" className="font-semibold tabular-nums">{knowledge.organization.official_phone}</span>
                </p>
              )}
              {knowledge.organization.website && (
                <a
                  href={knowledge.organization.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline"
                >
                  درگاه رسمی نهاد
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          {/* Location / Delivery Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              {isOnline ? 'نحوه سفارش و ارسال آنلاین' : 'موقعیت روی نقشه قم'}
            </h3>
            {isOnline && place.delivery_scope && (
              <p className="text-sm text-slate-700">
                <strong className="text-slate-900">محدوده ارائه خدمت: </strong>
                {labelOf('delivery_scope', place.delivery_scope)}
              </p>
            )}
            {place.address && (
              <p className="text-sm text-slate-600 flex items-start gap-2">
                <MapPin className="w-4 h-4 text-teal-700 shrink-0 mt-1" />
                <span>{place.address}</span>
              </p>
            )}
            {(!isOnline || place.has_physical_address === 1) && (
              <LeafletMap
                markers={[
                  {
                    id: place.id,
                    slug: place.slug,
                    title: place.title,
                    content_layer: place.content_layer,
                    kind_code: place.kind_code || undefined,
                    kind_title_fa: place.kind_title_fa || undefined,
                    kind_color: place.kind_color || undefined,
                    neighborhood_name: place.neighborhood_name,
                    category_name: place.category_name,
                    lat: place.lat,
                    lng: place.lng,
                  },
                ]}
                center={[place.lat, place.lng]}
                zoom={15}
                heightClass="h-56"
              />
            )}
          </div>

          {/* Working / Visiting Hours */}
          {place.working_hours && Object.keys(place.working_hours).length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-base font-bold text-slate-900">
                {isKnowledge ? 'ساعات بازدید و دسترسی' : isOnline ? 'ساعات پاسخگویی و ثبت سفارش' : 'ساعات کاری هفته'}
              </h3>
              <ul className="divide-y divide-slate-100 text-sm">
                {Object.entries(DAY_LABELS).map(([key, label]) => {
                  const cfg = place.working_hours?.[key];
                  return (
                    <li key={key} className="py-2 flex items-center justify-between">
                      <span className="text-slate-600">{label}</span>
                      <span dir="ltr" className="font-semibold text-slate-900 tabular-nums">
                        {cfg && !cfg.closed ? `${cfg.open} - ${cfg.close}` : 'تعطیل'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Nearby Places */}
          {nearby.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-base font-bold text-slate-900">نقاط نزدیک به این مکان</h3>
              <ul className="divide-y divide-slate-100">
                {nearby.map((nb) => (
                  <li key={nb.id} className="py-2.5 first:pt-0 last:pb-0">
                    <Link to={`/place/${nb.slug}`} className="flex items-center justify-between gap-2 text-sm hover:text-teal-800">
                      <span className="font-medium text-slate-800">{nb.title}</span>
                      <span className="text-xs text-slate-500 shrink-0">{nb.kind_title_fa || nb.neighborhood_name || 'قم'}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      {/* Lightbox Modal */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4"
          onClick={() => setLightboxImg(null)}
        >
          <div className="relative max-w-4xl w-full space-y-2" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxImg(null)}
              aria-label="بستن گالری"
              className="absolute -top-11 left-0 px-3 py-1.5 bg-white text-slate-900 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
            >
              <X className="w-4 h-4" />
              بستن
            </button>
            <img src={lightboxImg.url} alt={lightboxImg.alt} referrerPolicy="no-referrer" className="w-full max-h-[78vh] object-contain rounded-xl" />
            {lightboxImg.caption && (
              <p className="text-center text-xs text-slate-200">{lightboxImg.caption}</p>
            )}
          </div>
        </div>
      )}

      {/* Error Report / Editorial Suggestion Modal */}
      {errorModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {isKnowledge ? 'پیشنهاد اصلاح محتوای تحریریه' : 'پیشنهاد اصلاح اطلاعات مکان'}
              </h3>
              <button type="button" onClick={() => setErrorModalOpen(false)} className="p-1 text-slate-500 hover:text-slate-900">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submitErrorReport} className="space-y-3">
              <select value={errReason} onChange={(e) => setErrReason(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg">
                <option value="تغییر شماره تماس یا آدرس">تغییر شماره تماس یا آدرس</option>
                <option value="تغییر ساعات کاری / بازدید">تغییر ساعات کاری / بازدید</option>
                <option value="اصلاح متن تاریخی یا منبع">اصلاح متن تاریخی یا منبع</option>
                <option value="سایر موارد">سایر موارد</option>
              </select>
              <textarea
                value={errDetails}
                onChange={(e) => setErrDetails(e.target.value)}
                rows={3}
                required
                placeholder="اطلاعات صحیح یا منبع پیشنهادی را بنویسید..."
                className="w-full p-3 text-sm border border-slate-200 rounded-lg"
              />
              <DualCaptchaField value={modalCaptcha} onChange={setModalCaptcha} resetSignal={modalCaptchaReset} />
              {modalFeedback && <p className="text-xs font-medium text-teal-800">{modalFeedback}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setErrorModalOpen(false)} className="px-4 py-2 text-xs font-semibold border border-slate-200 rounded-lg">
                  بستن
                </button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold bg-teal-700 text-white rounded-lg">
                  ارسال گزارش اصلاحی
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Claim Ownership Modal (Commercial Layer Only) */}
      {allowCommercialAds && claimModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">درخواست ثبت مالکیت کسب‌وکار</h3>
              <button type="button" onClick={() => setClaimModalOpen(false)} className="p-1 text-slate-500 hover:text-slate-900">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submitClaim} className="space-y-3">
              <input
                type="text"
                value={claimName}
                onChange={(e) => setClaimName(e.target.value)}
                required
                placeholder="نام و نام خانوادگی مالک یا مدیر"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <input
                type="tel"
                dir="ltr"
                value={claimPhone}
                onChange={(e) => setClaimPhone(e.target.value)}
                required
                placeholder="09123456789"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <textarea
                value={claimNotes}
                onChange={(e) => setClaimNotes(e.target.value)}
                rows={3}
                placeholder="شماره جواز کسب یا توضیحات احراز هویت (اختیاری)"
                className="w-full p-3 text-sm border border-slate-200 rounded-lg"
              />
              <DualCaptchaField value={modalCaptcha} onChange={setModalCaptcha} resetSignal={modalCaptchaReset} />
              {modalFeedback && <p className="text-xs font-medium text-teal-800">{modalFeedback}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setClaimModalOpen(false)} className="px-4 py-2 text-xs font-semibold border border-slate-200 rounded-lg">
                  بستن
                </button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold bg-teal-700 text-white rounded-lg">
                  ارسال درخواست مالکیت
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
