import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Place, TicketCategory } from '../../types';
import { normalizePhone } from '../../utils/geoAndSearch';
import { ToastBanner } from '../ui/Primitives';
import {
  PortalAnalyticsSection,
  PortalBranchesSection,
  PortalGalleryAndInfoSection,
  PortalOverviewSection,
} from '../portal/PortalOverviewAndBranches';
import {
  PortalPlansAndAdsSection,
  PortalReviewsSection,
  PortalTicketsAndNotifsSection,
} from '../portal/PortalCommerceAndTickets';
import {
  BarChart3,
  Bell,
  Building2,
  Crown,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  Lock,
  LogOut,
  Megaphone,
  MessageSquare,
  Settings,
  ShieldCheck,
  Store,
} from 'lucide-react';

type PortalTab =
  | 'overview'
  | 'branches'
  | 'gallery'
  | 'reviews'
  | 'analytics'
  | 'plans'
  | 'ads'
  | 'tickets'
  | 'notifications'
  | 'settings';

export const BusinessPortalPage: React.FC = () => {
  const {
    owners,
    places,
    reviews,
    tickets,
    portalNotifications,
    authenticatedOwnerId,
    loginOwnerWithCredentials,
    logoutOwner,
  } = useApp();

  // Auth State
  const [authMode, setAuthMode] = useState<'access_code' | 'otp'>('access_code');
  const [phoneInput, setPhoneInput] = useState('');
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [otpStep, setOtpStep] = useState<'phone' | 'verify'>('phone');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [authError, setAuthError] = useState('');

  // Portal UI State
  const [activeTab, setActiveTab] = useState<PortalTab>('overview');
  const [savedNotice, setSavedNotice] = useState('');
  const [selectedAdPlaceId, setSelectedAdPlaceId] = useState('');
  const [ticketCategory, setTicketCategory] = useState<TicketCategory>('content_edit');
  const [ticketPlaceId, setTicketPlaceId] = useState('');
  const [ticketSubject, setTicketSubject] = useState('');

  const authenticatedOwner = owners.find((o) => o.id === authenticatedOwnerId) || null;

  const showNotice = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(''), 4000);
  };

  const handleAccessCodeLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const res = loginOwnerWithCredentials(phoneInput, accessCodeInput);
    if (res.owner) {
      setAuthError('');
      return;
    }
    if (res.errorReason === 'disabled') {
      setAuthError('دسترسی این پنل توسط ادمین اصلی موقتاً غیرفعال شده است.');
    } else if (res.errorReason === 'bad_code') {
      setAuthError('کد دسترسی پنل مطابقت ندارد.');
    } else {
      setAuthError('پنلی با این شماره موبایل توسط ادمین اصلی ایجاد نشده است.');
    }
  };

  const handleRequestOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const norm = normalizePhone(phoneInput);
    if (norm.length < 10) {
      setAuthError('لطفاً شماره موبایل معتبر کسب‌وکار (۱۰ تا ۱۱ رقم) را وارد کنید.');
      return;
    }
    const matchedOwner = owners.find((o) => normalizePhone(o.phone) === norm);
    if (!matchedOwner) {
      setAuthError('حساب کسب‌وکاری با این شماره توسط ادمین اصلی ثبت نشده است.');
      return;
    }
    if (matchedOwner.portalEnabled === false) {
      setAuthError('دسترسی این پنل توسط ادمین اصلی غیرفعال شده است.');
      return;
    }
    const code = String(Math.floor(1000 + Math.random() * 9000));
    setGeneratedOtp(code);
    setOtpInput(code);
    setAuthError('');
    setOtpStep('verify');
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (otpInput.trim() !== generatedOtp) {
      setAuthError('کد تایید واردشده صحیح نیست.');
      return;
    }
    const res = loginOwnerWithCredentials(phoneInput);
    if (res.owner) {
      setAuthError('');
      setOtpStep('phone');
    } else {
      setAuthError('خطا در شناسایی مالک کسب‌وکار.');
    }
  };

  if (!authenticatedOwner) {
    return (
      <div className="min-h-screen bg-slate-50 py-12 text-right">
        <div className="max-w-lg mx-auto px-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-lg font-black text-slate-900">ورود به پنل صاحبان کسب‌وکار (فضای ۳)</h1>
                <p className="text-xs text-slate-500">
                  این پنل توسط ادمین اصلی ایجاد و به کسب‌وکار شما متصل می‌شود.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 leading-relaxed flex items-start gap-2">
              <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <span>
                در این پنل می‌توانید آمار را ببینید، شعب خود را ثبت کنید، به نظرات پاسخ دهید و پلن یا جایگاه تبلیغاتی سفارش دهید. تغییر متن صفحه کسب‌وکار صرفاً از طریق تیکت اصلاح به سردبیر انجام می‌شود.
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('access_code');
                  setAuthError('');
                }}
                className={`py-2 rounded-lg font-bold transition-colors ${
                  authMode === 'access_code' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                ورود با کد دسترسی پنل
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('otp');
                  setAuthError('');
                }}
                className={`py-2 rounded-lg font-bold transition-colors ${
                  authMode === 'otp' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                ورود با کد پیامکی (دمو)
              </button>
            </div>

            {authMode === 'access_code' ? (
              <form onSubmit={handleAccessCodeLogin} className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">شماره موبایل ثبت‌شده:</label>
                  <input
                    type="tel"
                    required
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="09121518800"
                    dir="ltr"
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-left tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">کد دسترسی پنل:</label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={accessCodeInput}
                      onChange={(e) => setAccessCodeInput(e.target.value)}
                      placeholder="4050"
                      dir="ltr"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-left tabular-nums"
                    />
                    <KeyRound className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
                  </div>
                </div>
                {authError && (
                  <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                    {authError}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl"
                >
                  ورود به پنل کسب‌وکار
                </button>
              </form>
            ) : otpStep === 'phone' ? (
              <form onSubmit={handleRequestOtp} className="space-y-4 text-xs">
                <input
                  type="tel"
                  required
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="09121518800"
                  dir="ltr"
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-left tabular-nums"
                />
                {authError && (
                  <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                    {authError}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl"
                >
                  دریافت کد تایید آزمایشی
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4 text-xs">
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800">
                  کد تایید آزمایشی (شبیه‌سازی پیش‌نمایش): <strong className="tabular-nums">{generatedOtp}</strong>
                </div>
                <input
                  type="text"
                  required
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  dir="ltr"
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-center tracking-widest tabular-nums"
                />
                {authError && (
                  <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                    {authError}
                  </p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setOtpStep('phone')}
                    className="px-4 py-2.5 bg-slate-100 rounded-xl font-semibold"
                  >
                    تغییر شماره
                  </button>
                  <button type="submit" className="flex-1 py-2.5 bg-teal-700 text-white font-bold rounded-xl">
                    تایید و ورود
                  </button>
                </div>
              </form>
            )}

            <div className="pt-4 border-t border-slate-100 space-y-2">
              <div className="text-[11px] text-slate-500 font-semibold">
                پنل‌های نمونه ایجادشده (برای تست سریع کلیک کنید):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {owners.slice(0, 4).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      setPhoneInput(o.phone);
                      setAccessCodeInput(o.accessCode || '1234');
                      setAuthError('');
                    }}
                    className="p-2.5 bg-slate-50 hover:bg-teal-50 border border-slate-200 rounded-xl text-right text-[11px]"
                  >
                    <div className="font-bold text-slate-900 truncate">{o.brandName || o.name}</div>
                    <div className="text-slate-500 mt-0.5 tabular-nums flex items-center justify-between">
                      <span dir="ltr">{o.phone}</span>
                      <span>کد: {o.accessCode || '1234'}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const ownerPlaces = places.filter((p) => p.ownerId === authenticatedOwner.id);
  const ownerPlaceIds = ownerPlaces.map((p) => p.id);
  const unansweredReviewsCount = reviews.filter(
    (r) => ownerPlaceIds.includes(r.placeId) && r.status === 'approved' && !r.ownerReply
  ).length;
  const ownerTicketsCount = tickets.filter((t) => t.ownerId === authenticatedOwner.id).length;
  const unreadNotifCount = portalNotifications.filter(
    (n) => n.ownerId === authenticatedOwner.id && !n.read
  ).length;

  const handleRequestContentEdit = (place?: Place, customSubject?: string) => {
    setTicketCategory('content_edit');
    setTicketPlaceId(place?.id || '');
    setTicketSubject(
      customSubject || `درخواست اصلاح متن یا اطلاعات صفحه «${place?.title || authenticatedOwner.brandName}»`
    );
    setActiveTab('tickets');
  };

  const handleBuyAdForPlace = (place: Place) => {
    setSelectedAdPlaceId(place.id);
    setActiveTab('ads');
  };

  const navTabs: Array<{ id: PortalTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: 'داشبورد', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'branches', label: 'کسب‌وکارها و شعب من', icon: <Building2 className="w-4 h-4" /> },
    { id: 'gallery', label: 'اطلاعات و گالری', icon: <ImageIcon className="w-4 h-4" /> },
    {
      id: 'reviews',
      label: 'نظرات مشتریان',
      icon: <MessageSquare className="w-4 h-4" />,
      badge: unansweredReviewsCount,
    },
    { id: 'analytics', label: 'آمار و عملکرد', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'plans', label: 'اشتراک و فاکتورها', icon: <Crown className="w-4 h-4" /> },
    { id: 'ads', label: 'تبلیغات و جایگاه‌ها', icon: <Megaphone className="w-4 h-4" /> },
    {
      id: 'tickets',
      label: 'تیکت و درخواست اصلاح',
      icon: <LifeBuoy className="w-4 h-4" />,
      badge: ownerTicketsCount,
    },
    {
      id: 'notifications',
      label: 'اعلان‌ها',
      icon: <Bell className="w-4 h-4" />,
      badge: unreadNotifCount,
    },
    { id: 'settings', label: 'تنظیمات حساب', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 py-8 text-right">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Top Portal Header */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-teal-700">
              <Store className="w-4 h-4" />
              <span>فضای ۳: پنل اختصاصی صاحبان کسب‌وکار کجاقم</span>
              <span className="text-slate-300">·</span>
              <span className="text-amber-700 font-bold">
                پلن فعلی:{' '}
                {authenticatedOwner.planType === 'vip'
                  ? 'سازمانی VIP'
                  : authenticatedOwner.planType === 'featured'
                  ? 'ویژه (Featured)'
                  : 'پایه (رایگان)'}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">
              {authenticatedOwner.brandName || authenticatedOwner.name}
            </h1>
            <p className="text-xs text-slate-500">
              مدیر مسئول: {authenticatedOwner.name} ·{' '}
              <span dir="ltr" className="tabular-nums">
                {authenticatedOwner.phone}
              </span>{' '}
              · {ownerPlaces.length} کسب‌وکار متصل
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('plans')}
              className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>خرید / تمدید پلن</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ads')}
              className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5"
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>خرید جایگاه تبلیغاتی</span>
            </button>
            <button
              type="button"
              onClick={logoutOwner}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج</span>
            </button>
          </div>
        </div>

        {savedNotice && <ToastBanner message={savedNotice} onDismiss={() => setSavedNotice('')} />}

        {/* Modular Sidebar + Content Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <aside className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-2.5 space-y-1 text-xs">
            {navTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold transition-colors ${
                  activeTab === tab.id
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {tab.icon}
                  <span>{tab.label}</span>
                </span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                      activeTab === tab.id ? 'bg-white text-teal-900' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </aside>

          <div className="lg:col-span-9">
            {activeTab === 'overview' && (
              <PortalOverviewSection
                owner={authenticatedOwner}
                ownerPlaces={ownerPlaces}
                onRequestContentEdit={handleRequestContentEdit}
                onBuyAdForPlace={handleBuyAdForPlace}
                onShowNotice={showNotice}
              />
            )}
            {activeTab === 'branches' && (
              <PortalBranchesSection
                owner={authenticatedOwner}
                ownerPlaces={ownerPlaces}
                onShowNotice={showNotice}
              />
            )}
            {activeTab === 'gallery' && (
              <PortalGalleryAndInfoSection
                ownerPlaces={ownerPlaces}
                onRequestContentEdit={handleRequestContentEdit}
              />
            )}
            {activeTab === 'reviews' && (
              <PortalReviewsSection
                owner={authenticatedOwner}
                ownerPlaces={ownerPlaces}
                onShowNotice={showNotice}
              />
            )}
            {activeTab === 'analytics' && <PortalAnalyticsSection ownerPlaces={ownerPlaces} />}
            {(activeTab === 'plans' || activeTab === 'ads') && (
              <PortalPlansAndAdsSection
                mode={activeTab}
                owner={authenticatedOwner}
                ownerPlaces={ownerPlaces}
                selectedAdPlaceId={selectedAdPlaceId}
                setSelectedAdPlaceId={setSelectedAdPlaceId}
                onShowNotice={showNotice}
              />
            )}
            {(activeTab === 'tickets' || activeTab === 'notifications' || activeTab === 'settings') && (
              <PortalTicketsAndNotifsSection
                mode={activeTab}
                owner={authenticatedOwner}
                ownerPlaces={ownerPlaces}
                ticketCategory={ticketCategory}
                setTicketCategory={setTicketCategory}
                ticketPlaceId={ticketPlaceId}
                setTicketPlaceId={setTicketPlaceId}
                ticketSubject={ticketSubject}
                setTicketSubject={setTicketSubject}
                onShowNotice={showNotice}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
