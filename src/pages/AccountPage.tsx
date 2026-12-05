import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, LogOut, ShieldAlert, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, faDate, faNum, getAccessToken, PlaceSummary } from '../lib/api';
import { AuthGate } from '../components/AuthGate';

export function AccountPage() {
  const { user, logout, refreshBootstrap } = useApp();
  const [bookmarks, setBookmarks] = useState<PlaceSummary[]>([]);
  const [reviews, setReviews] = useState<Array<{ id: number; place_title: string; place_slug: string; rating: number; body: string; created_at: string }>>([]);
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [dsarMsg, setDsarMsg] = useState('');

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setPhone(user.phone || '');
    void apiFetch<{ items: PlaceSummary[] }>('/api/user/bookmarks').then((d) => setBookmarks(d.items));
    void apiFetch<{ reviews: typeof reviews }>('/api/user/profile').then((d) => setReviews(d.reviews));
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <AuthGate
          title="حساب کاربری شهروندان کجاقم"
          subtitle="برای مدیریت نشان‌شده‌ها، دیدگاه‌ها و ثبت گزارش تخلف وارد شوید."
        />
      </div>
    );
  }

  const updateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<{ message: string }>('/api/user/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          phone,
          current_password: currentPassword || undefined,
          new_password: newPassword || undefined,
        }),
      });
      setMsg(res.message);
      setCurrentPassword('');
      setNewPassword('');
      await refreshBootstrap();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'خطا در ذخیره پروفایل');
    }
  };

  const revokeAll = async () => {
    try {
      await apiFetch('/api/auth/revoke-all', { method: 'POST' });
      await logout();
    } catch {
      await logout();
    }
  };

  const downloadMyData = async () => {
    setDsarMsg('');
    const token = getAccessToken();
    const res = await fetch('/api/user/data-export', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) {
      setDsarMsg('خطا در تهیه خروجی داده‌های شخصی.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kojaqom-my-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setDsarMsg('فایل داده‌های شخصی شما دانلود شد.');
  };

  const handleAnonymizeAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDsarMsg('');
    try {
      const res = await apiFetch<{ message: string }>('/api/user/data-delete', {
        method: 'POST',
        body: JSON.stringify({ confirm: deleteConfirm, current_password: deletePassword }),
      });
      setDsarMsg(res.message);
      await logout();
    } catch (e2) {
      setDsarMsg(e2 instanceof Error ? e2.message : 'خطا در ناشناس‌سازی حساب');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">سلام، {user.name}</h1>
          <p className="text-sm text-slate-500 mt-0.5" dir="ltr">{user.email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/tickets" className="px-4 py-2 text-xs font-semibold border border-slate-200 hover:bg-slate-50 rounded-lg">
            تیکت‌ها و گزارش‌های تخلف
          </Link>
          {user.owner_id && (
            <Link to="/portal" className="px-4 py-2 text-xs font-semibold bg-teal-700 text-white rounded-lg">
              پنل کسب‌وکار من
            </Link>
          )}
          {user.is_staff && (
            <Link to="/admin" className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg">
              کنسول مدیریت CRM
            </Link>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-rose-700 border border-rose-200 hover:bg-rose-50 rounded-lg"
          >
            <LogOut className="w-3.5 h-3.5" />
            خروج
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Profile + Security */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <h2 className="text-base font-bold text-slate-900">ویرایش مشخصات و امنیت نشست</h2>
          <form onSubmit={updateProfile} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">نام نمایشی</label>
              <input value={name} onChange={(e) => setName(e.target.value)} required className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">شماره موبایل</label>
              <input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09123456789" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            </div>
            <div className="pt-2 border-t border-slate-100 space-y-2.5">
              <div className="text-xs font-semibold text-slate-500">تغییر رمز عبور (اختیاری)</div>
              <input type="password" dir="ltr" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="رمز عبور فعلی" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
              <input type="password" dir="ltr" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="رمز عبور جدید (حداقل ۸ کاراکتر)" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            </div>
            {msg && <p className="text-xs font-medium text-emerald-700">{msg}</p>}
            {err && <p className="text-xs font-medium text-rose-700">{err}</p>}
            <button type="submit" className="px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg">
              ذخیره تغییرات
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <button
              type="button"
              onClick={() => void revokeAll()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 hover:underline"
            >
              <ShieldAlert className="w-4 h-4" />
              خروج امن از همه دستگاه‌های متصل (لغو تمام توکن‌های JWT)
            </button>

            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="text-xs font-bold text-slate-800">حریم خصوصی و داده‌های شخصی (DSAR)</div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void downloadMyData()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 hover:bg-slate-50 rounded-lg text-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  دریافت خروجی JSON داده‌های من
                </button>
                {user.role !== 'owner_admin' && (
                  <button
                    type="button"
                    onClick={() => setDeleteOpen((v) => !v)}
                    className="px-3 py-1.5 text-xs font-semibold border border-rose-200 text-rose-700 hover:bg-rose-50 rounded-lg"
                  >
                    حذف و ناشناس‌سازی حساب
                  </button>
                )}
              </div>
              {deleteOpen && user.role !== 'owner_admin' && (
                <form onSubmit={handleAnonymizeAccount} className="p-3 bg-rose-50 border border-rose-200 rounded-xl space-y-2">
                  <p className="text-xs text-rose-800">
                    این عملیات غیرقابل بازگشت است و اطلاعات شخصی شما ناشناس‌سازی و حساب غیرفعال می‌شود.
                  </p>
                  <input
                    type="password"
                    dir="ltr"
                    required
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder="رمز عبور فعلی"
                    className="w-full px-3 py-1.5 text-xs border border-rose-200 rounded-lg bg-white"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={deleteConfirm}
                    onChange={(e) => setDeleteConfirm(e.target.value)}
                    placeholder="برای تأیید عبارت DELETE را بنویسید"
                    className="w-full px-3 py-1.5 text-xs border border-rose-200 rounded-lg bg-white"
                  />
                  <button type="submit" className="px-3 py-1.5 text-xs font-semibold bg-rose-700 text-white rounded-lg">
                    تأیید نهایی حذف داده‌ها
                  </button>
                </form>
              )}
              {dsarMsg && <p className="text-xs font-medium text-teal-800">{dsarMsg}</p>}
            </div>
          </div>
        </section>

        {/* Bookmarks & Reviews */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">مکان‌های نشان‌شده ({faNum(bookmarks.length)})</h2>
            {bookmarks.length === 0 ? (
              <p className="text-sm text-slate-500">هنوز مکانی را نشان نکرده‌اید.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {bookmarks.map((bm) => (
                  <Link key={bm.id} to={`/place/${bm.slug}`} className="flex items-center gap-3 p-3 border border-slate-200 rounded-xl hover:border-teal-600 transition-colors">
                    <img src={bm.cover_image} alt={bm.title} referrerPolicy="no-referrer" className="w-14 h-14 rounded-lg object-cover shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">{bm.title}</div>
                      <div className="text-xs text-slate-500 truncate">{bm.neighborhood_name || 'آنلاین قم'}</div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">دیدگاه‌های ثبت‌شده من</h2>
            {reviews.length === 0 ? (
              <p className="text-sm text-slate-500">هنوز دیدگاهی ثبت نکرده‌اید.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {reviews.map((rev) => (
                  <div key={rev.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <Link to={`/place/${rev.place_slug}`} className="font-bold text-teal-800 hover:underline">{rev.place_title}</Link>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        {faNum(rev.rating)} · {faDate(rev.created_at)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700">{rev.body}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
