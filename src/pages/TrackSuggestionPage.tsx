import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock, FileEdit, Search, Send, ShieldCheck } from 'lucide-react';
import { CaptchaPayload, DualCaptchaField, EMPTY_CAPTCHA_PAYLOAD } from '../components/DualCaptchaField';
import { formatJalaliDateTime } from '../i18n';
import { apiFetch } from '../lib/api';
import { useSeoMeta } from '../lib/seo';

interface TrackingRecord {
  tracking_code: string;
  target_type: string;
  suggestion_kind: string;
  submitter_type: string;
  summary: string;
  status: 'submitted' | 'in_review' | 'approved' | 'rejected' | 'applied';
  public_response: string;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  place_slug: string | null;
  place_title: string | null;
}

const STATUS_META: Record<string, { label: string; tone: string }> = {
  submitted: { label: 'ثبت‌شده — در انتظار بررسی تحریریه', tone: 'bg-amber-50 text-amber-800 border-amber-200' },
  in_review: { label: 'در حال بررسی و راستی‌آزمایی', tone: 'bg-sky-50 text-sky-800 border-sky-200' },
  approved: { label: 'تأییدشده توسط تحریریه', tone: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  applied: { label: 'اعمال‌شده در صفحه رسمی کجاقم', tone: 'bg-teal-50 text-teal-900 border-teal-200' },
  rejected: { label: 'ردشده / نیازمند مستندات بیشتر', tone: 'bg-rose-50 text-rose-800 border-rose-200' },
};

export function TrackSuggestionPage() {
  const [searchParams] = useSearchParams();
  const initialPlaceId = searchParams.get('place_id') ? Number(searchParams.get('place_id')) : null;
  const initialPlaceTitle = searchParams.get('place_title') || '';
  const initialCode = searchParams.get('code') || '';

  const [tab, setTab] = useState<'submit' | 'track'>(initialCode ? 'track' : 'submit');

  // Submit form state
  const [suggestionKind, setSuggestionKind] = useState<'correction' | 'new_place' | 'hours_update' | 'photo_report'>(
    initialPlaceId ? 'correction' : 'new_place'
  );
  const [submitterName, setSubmitterName] = useState('');
  const [submitterContact, setSubmitterContact] = useState('');
  const [summary, setSummary] = useState(initialPlaceTitle ? `پیشنهاد اصلاح اطلاعات برای «${initialPlaceTitle}»` : '');
  const [details, setDetails] = useState('');
  const [proposedAddress, setProposedAddress] = useState('');
  const [proposedPhone, setProposedPhone] = useState('');
  const [captcha, setCaptcha] = useState<CaptchaPayload>(EMPTY_CAPTCHA_PAYLOAD);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [issuedCode, setIssuedCode] = useState('');

  // Track lookup state
  const [lookupCode, setLookupCode] = useState(initialCode);
  const [tracking, setTracking] = useState<TrackingRecord | null>(null);
  const [trackError, setTrackError] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);

  useSeoMeta({
    title: 'پیشنهاد اصلاح اطلاعات و پیگیری با کد رهگیری | کجاقم',
    description:
      'ثبت پیشنهاد اصلاح ساعت کاری، آدرس یا معرفی مکان جدید در شهر قم و پیگیری شفاف وضعیت بررسی تحریریه با کد رهگیری.',
    canonicalPath: '/track',
  });

  const performLookup = async (codeToCheck: string) => {
    const cleaned = codeToCheck.trim().toUpperCase();
    if (!cleaned) return;
    setTrackError('');
    setTracking(null);
    setTrackLoading(true);
    try {
      const res = await apiFetch<{ tracking: TrackingRecord }>(`/api/track/${encodeURIComponent(cleaned)}`);
      setTracking(res.tracking);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'کد رهگیری یافت نشد.');
    } finally {
      setTrackLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      void performLookup(initialCode);
    }
  }, [initialCode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; tracking_code: string }>('/api/suggestions', {
        method: 'POST',
        body: JSON.stringify({
          target_type: initialPlaceId ? 'place' : suggestionKind === 'new_place' ? 'new_place' : 'general',
          place_id: initialPlaceId || null,
          suggestion_kind: suggestionKind,
          submitter_name: submitterName.trim(),
          submitter_contact: submitterContact.trim(),
          summary: summary.trim(),
          details: details.trim(),
          proposed_changes: {
            ...(proposedAddress.trim() ? { address: proposedAddress.trim() } : {}),
            ...(proposedPhone.trim() ? { phone: proposedPhone.trim() } : {}),
          },
          ...captcha,
        }),
      });
      setIssuedCode(res.tracking_code);
      setLookupCode(res.tracking_code);
      setDetails('');
      setProposedAddress('');
      setProposedPhone('');
      setCaptcha(EMPTY_CAPTCHA_PAYLOAD);
      setCaptchaReset((n) => n + 1);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'خطا در ثبت پیشنهاد.');
      setCaptchaReset((n) => n + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#FBF9F5] min-h-screen py-10">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-8">
        <header className="border-b border-stone-200 pb-6 space-y-2">
          <p className="text-xs font-semibold text-teal-800">مشارکت مردمی و شفافیت تحریریه</p>
          <h1 className="text-3xl font-extrabold text-slate-900">پیشنهاد اصلاح و پیگیری وضعیت</h1>
          <p className="text-sm text-slate-600 leading-7">
            اگر اطلاعات مکانی تغییر کرده، ساعت زیارت یا بازدید به‌روز شده یا مکان ارزشمندی در قم هنوز ثبت نشده است، گزارش کنید و با کد رهگیری وضعیت آن را ببینید.
          </p>
        </header>

        {/* Mode Switcher */}
        <div className="inline-flex border border-stone-300 bg-white rounded-lg p-1">
          <button
            type="button"
            onClick={() => setTab('submit')}
            className={`px-4 py-2 rounded-md text-sm font-bold transition ${
              tab === 'submit' ? 'bg-teal-800 text-white' : 'text-slate-700 hover:bg-stone-100'
            }`}
          >
            ثبت پیشنهاد / گزارش اصلاح
          </button>
          <button
            type="button"
            onClick={() => setTab('track')}
            className={`px-4 py-2 rounded-md text-sm font-bold transition ${
              tab === 'track' ? 'bg-teal-800 text-white' : 'text-slate-700 hover:bg-stone-100'
            }`}
          >
            پیگیری با کد رهگیری
          </button>
        </div>

        {tab === 'submit' ? (
          <form onSubmit={handleSubmit} className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-5">
            {initialPlaceTitle && (
              <div className="bg-teal-50 border border-teal-200 rounded-xl px-4 py-3 text-sm text-teal-900 flex items-center gap-2">
                <FileEdit className="w-4 h-4 shrink-0" />
                در حال ثبت اصلاح برای صفحه: <strong>{initialPlaceTitle}</strong>
              </div>
            )}

            {issuedCode && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 space-y-2">
                <div className="flex items-center gap-2 text-emerald-900 font-extrabold text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                  پیشنهاد شما با موفقیت در صف تحریریه ثبت شد
                </div>
                <p className="text-xs text-emerald-800">
                  کد رهگیری شما:{' '}
                  <strong dir="ltr" className="font-mono text-sm bg-white px-2 py-0.5 rounded border border-emerald-300">
                    {issuedCode}
                  </strong>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setTab('track');
                    void performLookup(issuedCode);
                  }}
                  className="text-xs font-bold text-emerald-800 underline"
                >
                  مشاهده وضعیت لحظه‌ای این کد ←
                </button>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">نوع درخواست</label>
                <select
                  value={suggestionKind}
                  onChange={(e) => setSuggestionKind(e.target.value as typeof suggestionKind)}
                  className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="correction">اصلاح اطلاعات مکان موجود</option>
                  <option value="hours_update">تغییر ساعت کاری یا زیارت</option>
                  <option value="new_place">معرفی مکان جدید در قم</option>
                  <option value="photo_report">گزارش مشکل تصویر یا متن</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">نام شما *</label>
                <input
                  type="text"
                  required
                  value={submitterName}
                  onChange={(e) => setSubmitterName(e.target.value)}
                  placeholder="نام و نام خانوادگی"
                  className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                راه ارتباطی اختیاری (موبایل یا ایمیل — محرمانه می‌ماند)
              </label>
              <input
                type="text"
                value={submitterContact}
                onChange={(e) => setSubmitterContact(e.target.value)}
                placeholder="برای پیگیری کارشناس در صورت نیاز (هرگز عمومی نمایش داده نمی‌شود)"
                className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">خلاصه پیشنهاد *</label>
              <input
                type="text"
                required
                minLength={6}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="مثلاً: اصلاح شماره تلفن یا ساعت بازدید عصرانه"
                className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">آدرس پیشنهادی (در صورت اصلاح)</label>
                <input
                  type="text"
                  value={proposedAddress}
                  onChange={(e) => setProposedAddress(e.target.value)}
                  className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">تلفن پیشنهادی (در صورت اصلاح)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={proposedPhone}
                  onChange={(e) => setProposedPhone(e.target.value)}
                  className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">توضیحات تکمیلی و منبع (اختیاری)</label>
              <textarea
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="جزئیات بیشتر یا منبع معتبر برای کمک به راستی‌آزمایی سریع‌تر تحریریه..."
                className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <DualCaptchaField value={captcha} onChange={setCaptcha} resetSignal={captchaReset} />

            {submitError && (
              <div className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-4 py-2.5">
                {submitError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-lg bg-teal-800 text-white text-sm font-bold hover:bg-teal-900 disabled:opacity-50 transition"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'در حال ثبت...' : 'ارسال به تحریریه و دریافت کد رهگیری'}
            </button>
          </form>
        ) : (
          <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void performLookup(lookupCode);
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                dir="ltr"
                required
                value={lookupCode}
                onChange={(e) => setLookupCode(e.target.value)}
                placeholder="KQ-SUG-XXXXXX"
                className="flex-1 border border-stone-300 rounded-lg px-4 py-2.5 text-sm font-mono uppercase focus:outline-none focus:border-teal-700"
              />
              <button
                type="submit"
                disabled={trackLoading}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-teal-800 text-white text-sm font-bold hover:bg-teal-900 disabled:opacity-50"
              >
                <Search className="w-4 h-4" />
                {trackLoading ? 'جست‌وجو...' : 'استعلام وضعیت'}
              </button>
            </form>

            {trackError && (
              <div className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-4 py-3">
                {trackError}
              </div>
            )}

            {tracking && (
              <div className="border border-stone-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span dir="ltr" className="font-mono text-sm font-bold text-slate-900 bg-stone-100 px-3 py-1 rounded">
                    {tracking.tracking_code}
                  </span>
                  <span
                    className={`text-xs font-bold px-3 py-1 rounded border ${
                      STATUS_META[tracking.status]?.tone || 'bg-stone-100 text-slate-700'
                    }`}
                  >
                    {STATUS_META[tracking.status]?.label || tracking.status}
                  </span>
                </div>

                <div className="space-y-1">
                  <p className="font-extrabold text-slate-900">{tracking.summary}</p>
                  {tracking.place_title && tracking.place_slug && (
                    <p className="text-xs text-slate-500">
                      مکان مرتبط:{' '}
                      <Link to={`/place/${tracking.place_slug}`} className="text-teal-800 font-bold hover:underline">
                        {tracking.place_title}
                      </Link>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-4 text-xs text-slate-500 pt-2 border-t border-stone-100">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    ثبت‌شده در: {formatJalaliDateTime(tracking.created_at)}
                  </span>
                  {tracking.reviewed_at && (
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-teal-700" />
                      آخرین بررسی: {formatJalaliDateTime(tracking.reviewed_at)}
                    </span>
                  )}
                </div>

                {tracking.public_response && (
                  <div className="bg-teal-50/70 border border-teal-200 rounded-lg p-4 space-y-1">
                    <p className="text-xs font-bold text-teal-900">پاسخ رسمی تحریریه کجاقم:</p>
                    <p className="text-sm text-slate-800 leading-7">{tracking.public_response}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
