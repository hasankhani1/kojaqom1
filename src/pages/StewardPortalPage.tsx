import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, CheckCircle2, FileEdit, Lock, Send, ShieldAlert } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatJalaliDate, formatJalaliDateTime } from '../i18n';
import { apiFetch } from '../lib/api';
import { useSeoMeta } from '../lib/seo';

interface StewardPlace {
  id: number;
  slug: string;
  title: string;
  content_layer: string;
  editorial_status: string;
  last_verified_at: string | null;
  kind_title_fa: string | null;
}

interface StewardSuggestion {
  id: number;
  tracking_code: string;
  place_id: number;
  place_slug: string | null;
  place_title: string | null;
  summary: string;
  status: string;
  public_response: string;
  created_at: string;
}

export function StewardPortalPage() {
  const { user } = useApp();
  const [orgName, setOrgName] = useState('');
  const [places, setPlaces] = useState<StewardPlace[]>([]);
  const [suggestions, setSuggestions] = useState<StewardSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Proposal form state
  const [targetPlace, setTargetPlace] = useState<StewardPlace | null>(null);
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  useSeoMeta({
    title: 'پنل متولیان نهادهای قم | کجاقم',
    description: 'پرتال اختصاصی متولیان نهادهای مذهبی، تاریخی و فرهنگی قم برای ارسال پیشنهادهای رسمی اصلاح به تحریریه.',
    canonicalPath: '/steward',
    noindex: true,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [plRes, sugRes] = await Promise.all([
        apiFetch<{ organization_name: string; items: StewardPlace[] }>('/api/steward/places'),
        apiFetch<{ items: StewardSuggestion[] }>('/api/steward/suggestions'),
      ]);
      setOrgName(plRes.organization_name || 'نهاد متولی');
      setPlaces(plRes.items || []);
      setSuggestions(sugRes.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'دسترسی به پرتال متولی میسر نشد.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'steward') {
      void loadData();
    } else {
      setLoading(false);
    }
  }, [user, loadData]);

  const handleSubmitSuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetPlace) return;
    setSubmitting(true);
    setSuccessMsg('');
    setError('');
    try {
      const res = await apiFetch<{ tracking_code: string; message: string }>(
        `/api/steward/places/${targetPlace.id}/suggestions`,
        {
          method: 'POST',
          body: JSON.stringify({
            summary: summary.trim(),
            details: details.trim(),
            proposed_changes: {
              ...(address.trim() ? { address: address.trim() } : {}),
              ...(phone.trim() ? { phone: phone.trim() } : {}),
            },
          }),
        }
      );
      setSuccessMsg(`${res.message} — کد رهگیری: ${res.tracking_code}`);
      setTargetPlace(null);
      setSummary('');
      setDetails('');
      setAddress('');
      setPhone('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ارسال پیشنهاد.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!user || user.role !== 'steward') {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <Lock className="w-10 h-10 text-teal-800 mx-auto" />
        <h1 className="text-2xl font-extrabold text-slate-900">پنل اختصاصی متولیان نهاد</h1>
        <p className="text-sm text-slate-600 leading-7">
          این بخش ویژه حساب‌های کاربری با نقش <strong>متولی نهاد (steward)</strong> است. متولیان می‌توانند برای مکان‌های زیرمجموعهٔ نهاد خود پیشنهاد اصلاح رسمی ثبت کنند.
        </p>
        <Link
          to="/account"
          className="inline-flex px-5 py-2.5 rounded-lg bg-teal-800 text-white text-sm font-bold hover:bg-teal-900"
        >
          ورود به حساب کاربری
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-[#FBF9F5] min-h-screen py-10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
        <header className="border-b border-stone-200 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-teal-800 inline-flex items-center gap-1.5">
              <Building2 className="w-4 h-4" />
              پرتال متولی نهاد
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">{orgName}</h1>
            <p className="text-xs sm:text-sm text-slate-600">
              تغییرات پیشنهادی شما به‌صورت رسمی در صف تحریریه ثبت می‌شوند و پس از راستی‌آزمایی سردبیر منتشر خواهند شد (انتشار مستقیم غیرفعال است).
            </p>
          </div>
        </header>

        {successMsg && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-sm text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            {successMsg}
          </div>
        )}

        {error && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-sm text-rose-800 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            {error}
          </div>
        )}

        {loading ? (
          <div className="text-center py-12 text-slate-500">در حال بارگذاری مکان‌های نهاد...</div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            {/* Organization Places */}
            <section className="lg:col-span-7 space-y-4">
              <h2 className="text-lg font-extrabold text-slate-900">مکان‌های زیرمجموعه نهاد ({places.length})</h2>
              {places.length === 0 ? (
                <div className="bg-white border border-stone-200 rounded-xl p-8 text-center text-sm text-slate-500">
                  هنوز مکانی به این نهاد منتسب نشده است.
                </div>
              ) : (
                <div className="space-y-3">
                  {places.map((pl) => (
                    <div
                      key={pl.id}
                      className="bg-white border border-stone-200 rounded-xl p-5 flex items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <Link to={`/place/${pl.slug}`} className="font-bold text-slate-900 hover:text-teal-800">
                          {pl.title}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {pl.kind_title_fa || 'دانش شهر'} · وضعیت: {pl.editorial_status} · آخرین راستی‌آزمایی:{' '}
                          {pl.last_verified_at ? formatJalaliDate(pl.last_verified_at) : 'ثبت‌نشده'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setTargetPlace(pl);
                          setSummary(`به‌روزرسانی رسمی برای «${pl.title}»`);
                        }}
                        className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-800 text-white text-xs font-bold hover:bg-teal-900"
                      >
                        <FileEdit className="w-3.5 h-3.5" />
                        پیشنهاد اصلاح
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Proposal Form Drawer */}
              {targetPlace && (
                <form
                  onSubmit={handleSubmitSuggestion}
                  className="bg-white border-2 border-teal-700 rounded-2xl p-6 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-extrabold text-slate-900">
                      پیشنهاد اصلاح رسمی برای: {targetPlace.title}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setTargetPlace(null)}
                      className="text-xs text-slate-500 hover:text-slate-900"
                    >
                      بستن
                    </button>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">خلاصه اصلاح *</label>
                    <input
                      type="text"
                      required
                      minLength={6}
                      value={summary}
                      onChange={(e) => setSummary(e.target.value)}
                      className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">اصلاح آدرس (اختیاری)</label>
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">اصلاح تلفن رسمی (اختیاری)</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">شرح دقیق تغییرات / ساعات جدید</label>
                    <textarea
                      rows={3}
                      value={details}
                      onChange={(e) => setDetails(e.target.value)}
                      className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-800 text-white text-sm font-bold hover:bg-teal-900 disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    {submitting ? 'در حال ارسال...' : 'ارسال به صف بررسی تحریریه'}
                  </button>
                </form>
              )}
            </section>

            {/* Steward Suggestions History */}
            <section className="lg:col-span-5 space-y-4">
              <h2 className="text-lg font-extrabold text-slate-900">سوابق پیشنهادهای ارسالی ({suggestions.length})</h2>
              {suggestions.length === 0 ? (
                <div className="bg-white border border-stone-200 rounded-xl p-6 text-center text-xs text-slate-500">
                  هنوز پیشنهادی از سوی این نهاد ثبت نشده است.
                </div>
              ) : (
                <div className="space-y-3">
                  {suggestions.map((s) => (
                    <div key={s.id} className="bg-white border border-stone-200 rounded-xl p-4 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span dir="ltr" className="font-mono font-bold text-teal-800">
                          {s.tracking_code}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-stone-100 text-slate-700 font-semibold">
                          {s.status}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900">{s.summary}</p>
                      <p className="text-xs text-slate-500">
                        {s.place_title || '—'} · {formatJalaliDateTime(s.created_at)}
                      </p>
                      {s.public_response && (
                        <p className="text-xs text-teal-900 bg-teal-50 rounded p-2.5">
                          پاسخ تحریریه: {s.public_response}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
