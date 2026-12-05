import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ArrowUp, BookOpen, Compass, Globe, Home, Map as MapIcon, Menu, Search, User, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LOCALE_LABELS, SupportedLocale, useLocale } from '../i18n';

export function Layout() {
  const { bootstrap, user } = useApp();
  const { locale, setLocale } = useLocale();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [showBackTop, setShowBackTop] = useState(false);
  const s = bootstrap?.settings;

  useEffect(() => {
    const onScroll = () => {
      setShowBackTop(window.scrollY > 420);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickQuery.trim();
    setQuickSearchOpen(false);
    setQuickQuery('');
    navigate(trimmed ? `/places?q=${encodeURIComponent(trimmed)}` : '/places');
  };

  const staff = Boolean(user?.is_staff);
  const isSteward = user?.role === 'steward';
  const accountTarget = staff ? '/admin' : isSteward ? '/steward' : user?.owner_id ? '/portal' : '/account';

  const accountLabel = !user
    ? 'ورود / ثبت‌نام'
    : staff
      ? 'پنل مدیریت'
      : isSteward
        ? 'پنل متولی نهاد'
        : user.owner_id
          ? 'پنل کسب‌وکار'
          : 'حساب کاربری';

  const navLinks = [
    { to: '/places', label: 'کاوش قم' },
    { to: '/routes', label: 'مسیرها و سفر' },
    { to: '/events', label: 'رویدادها' },
    { to: '/reference', label: 'دانشنامه قم' },
    { to: '/map', label: 'نقشه لایه‌ای' },
  ];

  const mobileBottomNav = [
    { to: '/', label: 'خانه', icon: Home, end: true },
    { to: '/places', label: 'کاوش', icon: Compass, end: false },
    { to: '/routes', label: 'مسیرها', icon: BookOpen, end: false },
    { to: '/map', label: 'نقشه', icon: MapIcon, end: false },
    { to: accountTarget, label: user ? 'پروفایل' : 'ورود', icon: User, end: false },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 pb-16 md:pb-0">
      {/* Accessible Skip Link for Keyboard & Screen Reader Users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:right-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-teal-800 focus:text-white focus:text-sm focus:font-bold focus:shadow-lg"
      >
        پرش به محتوای اصلی
      </a>

      {/* 3-Zone Top Bar Contract: Wordmark | 5 single-line nav links | Quick Search + Language + Primary action */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-6">
          {/* Zone 1: Brand Wordmark */}
          <Link
            to="/"
            className="text-xl font-extrabold tracking-tight text-teal-800 whitespace-nowrap shrink-0"
          >
            {s?.site_title || 'کجاقم'}
          </Link>

          {/* Zone 2: 5 Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600" aria-label="منوی اصلی">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                    isActive
                      ? 'text-teal-800 border-teal-700 font-semibold'
                      : 'border-transparent hover:text-slate-900 hover:border-slate-300'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: Quick Search + Locale Switcher + Primary Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setQuickSearchOpen((v) => !v)}
              aria-label="جست‌وجوی سریع در قم"
              aria-expanded={quickSearchOpen}
              className={`p-2 rounded-lg border transition-colors ${
                quickSearchOpen
                  ? 'border-teal-600 bg-teal-50 text-teal-800'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>

            <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50 px-1.5 py-1 text-xs">
              <Globe className="w-3.5 h-3.5 text-slate-500 ml-1" aria-hidden="true" />
              {(['fa', 'ar', 'en'] as SupportedLocale[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLocale(code)}
                  aria-label={`زبان ${LOCALE_LABELS[code]}`}
                  className={`px-1.5 py-0.5 rounded font-semibold transition-colors ${
                    locale === code ? 'bg-teal-700 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {code === 'fa' ? 'فا' : code === 'ar' ? 'ع' : 'EN'}
                </button>
              ))}
            </div>

            <Link
              to={accountTarget}
              className="hidden sm:inline-flex px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {accountLabel}
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="باز کردن منوی موبایل"
              className="md:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Compact Quick-Search Bar */}
        {quickSearchOpen && (
          <div className="border-t border-slate-200 bg-slate-50/95 px-4 sm:px-6 py-3">
            <form onSubmit={handleQuickSearch} className="max-w-3xl mx-auto flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  autoFocus
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder="جست‌وجوی سریع مکان مذهبی، تاریخی، محله، کافه یا فروشگاه آنلاین..."
                  className="w-full pr-9 pl-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:border-teal-700 outline-none"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg whitespace-nowrap"
              >
                جست‌وجو
              </button>
              <button
                type="button"
                onClick={() => setQuickSearchOpen(false)}
                aria-label="بستن جست‌وجوی سریع"
                className="p-2 text-slate-500 hover:text-slate-800 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `block px-3 py-2.5 rounded-lg text-sm font-medium ${
                    isActive ? 'bg-teal-50 text-teal-800 font-semibold' : 'text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <div className="pt-2 mt-2 border-t border-slate-100 grid grid-cols-2 gap-2">
              <Link
                to="/submit"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2 text-center text-xs font-semibold rounded-lg border border-slate-200 text-slate-700"
              >
                ثبت کسب‌وکار
              </Link>
              <Link
                to="/track"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2 text-center text-xs font-semibold rounded-lg border border-slate-200 text-slate-700"
              >
                پیشنهاد و پیگیری
              </Link>
            </div>
          </div>
        )}
      </header>

      <main id="main-content" className="flex-1 focus:outline-none">
        <Outlet />
      </main>

      {/* Smooth Back-to-Top Floating Button */}
      {showBackTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="بازگشت به بالای صفحه"
          className="fixed bottom-20 md:bottom-6 left-4 z-30 inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-slate-900/90 hover:bg-teal-800 text-white text-xs font-semibold shadow-lg transition-colors print:hidden"
        >
          <ArrowUp className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">بازگشت به بالا</span>
        </button>
      )}

      {/* Quiet Editorial Footer */}
      <footer className="bg-slate-900 text-slate-300 mt-16 border-t border-slate-800 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-1 space-y-3">
            <div className="text-lg font-extrabold text-white">{s?.site_title || 'کجاقم'}</div>
            <p className="text-sm text-slate-400 leading-relaxed">
              {s?.site_description || 'پلتفرم جامع شهر قم: مرجع دانش شهری، خدمات و کسب‌وکارها، و زندگی فرهنگی قم.'}
            </p>
            {s?.office_address && <p className="text-xs text-slate-400">{s.office_address}</p>}
          </div>

          <div>
            <h4 className="text-sm font-bold text-white mb-3">دانش شهر و زندگی در قم</h4>
            <ul className="space-y-2 text-sm text-slate-400">
              <li><Link to="/explore/religious" className="hover:text-white transition-colors">اماکن مذهبی و زیارتی قم</Link></li>
              <li><Link to="/explore/historic" className="hover:text-white transition-colors">میراث تاریخی و بناهای قم</Link></li>
              <li><Link to="/routes" className="hover:text-white transition-colors">مسیرهای گردش و برنامه‌ریز سفر</Link></li>
              <li><Link to="/events" className="hover:text-white transition-colors">تقویم رویدادهای شمسی و قمری</Link></li>
              <li><Link to="/reference" className="hover:text-white transition-colors">شخصیت‌ها، نهادها و واژه‌نامه قم</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-bold text-white mb-3">خدمات کسب‌وکار و مشارکت</h4>
            <ul className="space-y-2 text-sm text-slate-400">
              <li><Link to="/online" className="hover:text-white transition-colors">کسب‌وکارهای آنلاین و تخفیف‌ها</Link></li>
              <li><Link to="/track" className="hover:text-white transition-colors">پیشنهاد اصلاح و پیگیری کد رهگیری</Link></li>
              <li><Link to="/steward" className="hover:text-white transition-colors">پرتال متولیان نهادهای قم</Link></li>
              <li><Link to="/portal" className="hover:text-white transition-colors">ورود به پنل کسب‌وکار</Link></li>
              <li><Link to="/admin" className="hover:text-white transition-colors">میز تحریریه و مدیریت CRM</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-bold text-white mb-3">ارتباط، شفافیت و راهنما</h4>
            <ul className="space-y-2 text-sm text-slate-400">
              <li dir="ltr" className="text-right tabular-nums">{s?.contact_phone || '025-32900100'}</li>
              <li dir="ltr" className="text-right">{s?.contact_email || 'info@kojaqom.ir'}</li>
              <li><Link to="/contact" className="text-teal-400 hover:text-teal-300 font-medium">فرم تماس با ما</Link></li>
              <li><Link to="/submit" className="hover:text-white transition-colors">ثبت رایگان کسب‌وکار</Link></li>
              <li className="pt-1 flex items-center gap-3 text-xs">
                <Link to="/about" className="hover:text-white">درباره ما و اصول تحریریه</Link>
                <span>·</span>
                <a href="/sitemap.xml" className="hover:text-white">نقشه سایت</a>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800 py-4 text-center text-xs text-slate-500">
          {s?.copyright_text || 'تمامی حقوق برای پلتفرم جامع شهر قم (کجاقم) محفوظ است.'}
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="ناوبری پایین موبایل"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 px-2 py-1.5 print:hidden"
      >
        <div className="grid grid-cols-5 gap-1">
          {mobileBottomNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center py-1 rounded-lg text-[11px] font-medium transition-colors ${
                    isActive ? 'text-teal-800 bg-teal-50 font-bold' : 'text-slate-600'
                  }`
                }
              >
                <Icon className="w-4 h-4 mb-0.5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

