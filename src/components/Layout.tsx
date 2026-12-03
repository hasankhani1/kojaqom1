import React, { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function Layout() {
  const { bootstrap, user } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const s = bootstrap?.settings;

  const staff = Boolean(user?.is_staff);
  const accountTarget = staff ? '/admin' : user?.owner_id ? '/portal' : '/account';

  const accountLabel = !user
    ? 'ورود / ثبت‌نام'
    : staff
      ? 'پنل مدیریت CRM'
      : user.owner_id
        ? 'پنل کسب‌وکار'
        : 'حساب کاربری';

  const navLinks = [
    { to: '/places', label: 'کاوش مکان‌ها' },
    { to: '/online', label: 'کسب‌وکار آنلاین' },
    { to: '/map', label: 'نقشه قم' },
    { to: '/offers', label: 'تخفیف‌ها' },
    { to: '/magazine', label: 'مجله و رویداد' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* 3-Zone Top Bar Contract: Single-line Wordmark | 5 concise nav links | 1 primary action */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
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

          {/* Zone 3: Primary Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-3 shrink-0">
            <Link
              to={accountTarget}
              className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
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
                to="/tickets"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2 text-center text-xs font-semibold rounded-lg border border-slate-200 text-slate-700"
              >
                تیکت و گزارش تخلف
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="bg-slate-900 text-slate-300 mt-16 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-1 space-y-3">
            <div className="text-lg font-extrabold text-white">{s?.site_title || 'کجاقم'}</div>
            <p className="text-sm text-slate-400 leading-relaxed">
              {s?.site_description || 'مرجع مستقل معرفی مکان‌ها و کسب‌وکارهای حضوری و آنلاین شهر قم.'}
            </p>
            {s?.office_address && <p className="text-xs text-slate-400">{s.office_address}</p>}
          </div>

          <div>
            <h4 className="text-sm font-bold text-white mb-3">کاوش در شهر قم</h4>
            <ul className="space-y-2 text-sm text-slate-400">
              <li><Link to="/places" className="hover:text-white transition-colors">مکان‌ها و اصناف حضوری</Link></li>
              <li><Link to="/online" className="hover:text-white transition-colors">کسب‌وکارهای آنلاین قم</Link></li>
              <li><Link to="/map" className="hover:text-white transition-colors">نقشه هوشمند شهر قم</Link></li>
              <li><Link to="/offers" className="hover:text-white transition-colors">تخفیف‌ها و کدهای تخفیف</Link></li>
              <li><Link to="/magazine" className="hover:text-white transition-colors">مجله، کالکشن و رویدادها</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-bold text-white mb-3">خدمات صاحبان کسب‌وکار و شهروندان</h4>
            <ul className="space-y-2 text-sm text-slate-400">
              <li><Link to="/submit" className="hover:text-white transition-colors">ثبت رایگان کسب‌وکار</Link></li>
              <li><Link to="/advertising" className="hover:text-white transition-colors">تعرفه‌ها و پلن‌های ویژه</Link></li>
              <li><Link to="/portal" className="hover:text-white transition-colors">ورود به پنل کسب‌وکار</Link></li>
              <li><Link to="/tickets" className="hover:text-white transition-colors">تیکت پشتیبانی و گزارش تخلف</Link></li>
              <li><Link to="/admin" className="hover:text-white transition-colors">کنسول مدیریت CRM</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-bold text-white mb-3">ارتباط و راهنما</h4>
            <ul className="space-y-2 text-sm text-slate-400">
              <li dir="ltr" className="text-right tabular-nums">{s?.contact_phone || '025-32900100'}</li>
              <li dir="ltr" className="text-right">{s?.contact_email || 'info@kojaqom.ir'}</li>
              <li><Link to="/contact" className="text-teal-400 hover:text-teal-300 font-medium">فرم تماس با ما</Link></li>
              <li className="pt-1 flex items-center gap-3 text-xs">
                <Link to="/about" className="hover:text-white">درباره ما و قوانین</Link>
                <span>·</span>
                <Link to="/account" className="hover:text-white">حساب کاربری</Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800 py-4 text-center text-xs text-slate-500">
          {s?.copyright_text || 'تمامی حقوق برای سامانه مستقل کجاقم محفوظ است.'}
        </div>
      </footer>
    </div>
  );
}
