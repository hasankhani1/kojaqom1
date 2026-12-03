import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  BadgeCheck,
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Flag,
  MapPin,
  Phone,
  Share2,
  Star,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, faDate, faNum, labelOf, PlaceSummary } from '../lib/api';
import { LeafletMap } from '../components/LeafletMap';

interface PlaceDetailPayload {
  place: PlaceSummary;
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
  nearby: Array<{ id: number; slug: string; title: string; rating: number; neighborhood_name?: string }>;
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

export function PlaceDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user, bookmarkIds, toggleBookmark } = useApp();
  const [data, setData] = useState<PlaceDetailPayload | null>(null);
  const [unavailable, setUnavailable] = useState<{ title: string; notice: string; hidden_until?: string; reason?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

  // Modals
  const [errorModalOpen, setErrorModalOpen] = useState(false);
  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [errReason, setErrReason] = useState('تغییر شماره تماس یا آدرس');
  const [errDetails, setErrDetails] = useState('');
  const [claimName, setClaimName] = useState('');
  const [claimPhone, setClaimPhone] = useState('');
  const [claimNotes, setClaimNotes] = useState('');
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
      const res = await apiFetch<PlaceDetailPayload>(`/api/places/${encodeURIComponent(slug)}`);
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
        setUnavailable({ title: 'کسب‌وکار مورد نظر یافت نشد', notice: e.message });
      }
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPlace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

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
              بازگشت به کاوش مکان‌های قم
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { place, staff_preview, offers, branches, reviews, related_articles, nearby } = data;
  const isOnline = place.place_type === 'online_business';
  const isSaved = bookmarkIds.includes(place.id);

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
      await apiFetch(`/api/places/${place.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ rating: revRating, body: revBody }),
      });
      setRevBody('');
      setRevStatus({ type: 'ok', text: 'دیدگاه و امتیاز شما با موفقیت ثبت شد.' });
      await loadPlace();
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
        body: JSON.stringify({ reason: errReason, details: errDetails }),
      });
      setModalFeedback(res.message);
      setErrDetails('');
    } catch (err) {
      setModalFeedback(err instanceof Error ? err.message : 'خطا در ارسال گزارش');
    }
  };

  const submitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalFeedback('');
    try {
      const res = await apiFetch<{ message: string }>(`/api/places/${place.id}/claim`, {
        method: 'POST',
        body: JSON.stringify({ owner_name: claimName, phone: claimPhone, notes: claimNotes }),
      });
      setModalFeedback(res.message);
      setClaimName('');
      setClaimPhone('');
      setClaimNotes('');
    } catch (err) {
      setModalFeedback(err instanceof Error ? err.message : 'خطا در ثبت درخواست مالکیت');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Staff Confidential Preview Banner when Blocked / Temp Hidden / Page Blocked */}
      {staff_preview && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-rose-900">
              پیش‌نمایش اختصاصی مدیریت — وضعیت: {staff_preview.owner_blocked ? 'مسدودی کل کسب‌وکار' : labelOf('visibility_status', staff_preview.visibility_status)}
            </p>
            <p className="text-xs text-rose-800 mt-1">
              {staff_preview.confidential_note || staff_preview.visibility_notice || 'این صفحه برای عموم نمایش داده نمی‌شود.'}
            </p>
          </div>
          <Link to="/admin" className="px-4 py-2 text-xs font-semibold bg-rose-700 text-white rounded-lg whitespace-nowrap">
            مدیریت در کنسول CRM
          </Link>
        </div>
      )}

      {/* Breadcrumbs */}
      <nav className="flex items-center flex-wrap gap-2 text-xs text-slate-500" aria-label="مسیر راهنما">
        <Link to="/" className="hover:text-slate-900">خانه</Link>
        <span>/</span>
        <Link to={isOnline ? '/online' : '/places'} className="hover:text-slate-900">
          {isOnline ? 'کسب‌وکارهای آنلاین قم' : 'مکان‌های قم'}
        </Link>
        {place.category_name && (
          <>
            <span>/</span>
            <span>{place.category_name}</span>
          </>
        )}
        <span>/</span>
        <span className="text-slate-800 font-medium">{place.title}</span>
      </nav>

      {/* Hero Split Card */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 bg-slate-100">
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
              <span className="font-semibold text-teal-800">{labelOf('place_type', place.place_type)}</span>
              {place.neighborhood_name && (
                <>
                  <span>·</span>
                  <span>محله {place.neighborhood_name}</span>
                </>
              )}
              {place.rating > 0 && (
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
              {place.gold_tick && <BadgeCheck className="w-6 h-6 text-amber-500 shrink-0" />}
              {!place.gold_tick && place.blue_tick && <BadgeCheck className="w-6 h-6 text-sky-600 shrink-0" />}
            </h1>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">{place.excerpt}</p>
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
                    className="px-4 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg"
                  >
                    مسیریابی نشان
                  </a>
                  <a
                    href={`https://balad.ir/directions/driving?destination=${place.lng},${place.lat}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackClick('map')}
                    className="px-4 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg"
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
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Bookmark className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
                {isSaved ? 'نشان‌شده' : 'نشان کردن'}
              </button>

              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold rounded-lg"
              >
                <Share2 className="w-4 h-4" />
                {shareCopied ? 'لینک کپی شد' : 'اشتراک‌گذاری'}
              </button>
            </div>

            {/* Secondary Trust & Citizen Reporting Row */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setModalFeedback('');
                  setErrorModalOpen(true);
                }}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                اصلاح اطلاعات (آدرس/تلفن)
              </button>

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
            </div>
          </div>
        </div>
      </section>

      {/* Main Content + Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-6">
          {/* Active Timed Offers */}
          {offers.length > 0 && (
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

          {/* Description & Amenities */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <h2 className="text-lg font-bold text-slate-900">معرفی و توضیحات</h2>
            <p className="text-sm sm:text-base text-slate-700 leading-8 whitespace-pre-line">{place.description}</p>

            {place.amenities && place.amenities.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-sm font-bold text-slate-900 mb-3">امکانات و ویژگی‌ها</h3>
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

          {/* Gallery */}
          {place.gallery && place.gallery.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900">گالری تصاویر</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {place.gallery.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setLightboxImg(imgUrl)}
                    className="aspect-[4/3] rounded-lg overflow-hidden bg-slate-100 border border-slate-200 hover:opacity-90 transition-opacity"
                  >
                    <img src={imgUrl} alt={place.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Branches */}
          {branches.length > 0 && (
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
            <h2 className="text-lg font-bold text-slate-900">دیدگاه شهروندان و پاسخ رسمی مالک</h2>

            {reviews.length === 0 ? (
              <p className="text-sm text-slate-500">هنوز دیدگاهی ثبت نشده است. اولین شهروندی باشید که تجربه خود را می‌نویسد.</p>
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
                        <strong className="text-teal-800 block mb-1">پاسخ رسمی مالک کسب‌وکار:</strong>
                        {rev.owner_reply}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="pt-5 border-t border-slate-200">
              <h3 className="text-base font-bold text-slate-900 mb-3">ثبت دیدگاه و امتیاز شما</h3>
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
                    placeholder="تجربه واقعی خود از کیفیت خدمات، برخورد و قیمت را بنویسید..."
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
                  <p className="text-xs text-slate-600">برای جلوگیری از نظرات جعلی، ثبت دیدگاه و امتیاز نیازمند ورود به حساب کاربری است.</p>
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

          {/* Working Hours */}
          {place.working_hours && Object.keys(place.working_hours).length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-base font-bold text-slate-900">
                {isOnline ? 'ساعات پاسخگویی و ثبت سفارش' : 'ساعات کاری هفته'}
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
              <h3 className="text-base font-bold text-slate-900">مکان‌های نزدیک به این نقطه</h3>
              <ul className="divide-y divide-slate-100">
                {nearby.map((nb) => (
                  <li key={nb.id} className="py-2.5 first:pt-0 last:pb-0">
                    <Link to={`/place/${nb.slug}`} className="flex items-center justify-between gap-2 text-sm hover:text-teal-800">
                      <span className="font-medium text-slate-800">{nb.title}</span>
                      <span className="text-xs text-slate-500 shrink-0">{nb.neighborhood_name || 'قم'}</span>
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
          <div className="relative max-w-4xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxImg(null)}
              aria-label="بستن گالری"
              className="absolute -top-11 left-0 px-3 py-1.5 bg-white text-slate-900 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
            >
              <X className="w-4 h-4" />
              بستن
            </button>
            <img src={lightboxImg} alt={place.title} referrerPolicy="no-referrer" className="w-full max-h-[82vh] object-contain rounded-xl" />
          </div>
        </div>
      )}

      {/* Error Report Modal */}
      {errorModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">پیشنهاد اصلاح اطلاعات مکان</h3>
              <button type="button" onClick={() => setErrorModalOpen(false)} className="p-1 text-slate-500 hover:text-slate-900">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submitErrorReport} className="space-y-3">
              <select value={errReason} onChange={(e) => setErrReason(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg">
                <option value="تغییر شماره تماس یا آدرس">تغییر شماره تماس یا آدرس</option>
                <option value="تغییر ساعات کاری">تغییر ساعات کاری</option>
                <option value="مکان تعطیل شده است">مکان تعطیل شده است</option>
                <option value="سایر موارد">سایر موارد</option>
              </select>
              <textarea
                value={errDetails}
                onChange={(e) => setErrDetails(e.target.value)}
                rows={3}
                required
                placeholder="اطلاعات صحیح را وارد کنید..."
                className="w-full p-3 text-sm border border-slate-200 rounded-lg"
              />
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

      {/* Claim Ownership Modal */}
      {claimModalOpen && (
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
