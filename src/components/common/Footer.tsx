import React from 'react';
import { useApp } from '../../context/AppContext';
import { Compass, Phone, Mail, MapPin, Send, Instagram } from 'lucide-react';

export const Footer: React.FC = () => {
  const { categories, navigateToCategory, navigateToView, siteSettings, setSelectedCategory } = useApp();

  return (
    <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 text-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Col 1: Brand & Contact */}
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-teal-600 flex items-center justify-center text-white">
                <Compass className="w-5 h-5 text-teal-100" />
              </div>
              <span className="text-xl font-bold text-white tracking-tight">
                {siteSettings.logoText || 'کجاقم'}
              </span>
            </div>
            <p className="text-slate-400 text-xs leading-relaxed text-justify">
              {siteSettings.siteDescription}
            </p>
            <div className="pt-2 text-xs text-slate-400 space-y-1.5">
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                <span>استان قم، شهر قم، مرکز نوآوری و گردشگری شهری</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                <span className="tabular-nums" dir="ltr">
                  {siteSettings.contactPhone}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                <span>{siteSettings.contactEmail}</span>
              </div>
            </div>
          </div>

          {/* Col 2: Top Categories */}
          <div>
            <h4 className="text-white font-semibold text-sm mb-4">دسته‌بندی‌های اصلی</h4>
            <ul className="space-y-2.5 text-xs text-slate-400">
              {categories.map((cat) => (
                <li key={cat.id}>
                  <button
                    onClick={() => navigateToCategory(cat.id)}
                    className="hover:text-teal-400 transition-colors text-right"
                  >
                    {cat.title}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Col 3: Platform Pages */}
          <div>
            <h4 className="text-white font-semibold text-sm mb-4">بخش‌ها و راهنما</h4>
            <ul className="space-y-2.5 text-xs text-slate-400">
              <li>
                <button
                  onClick={() => {
                    setSelectedCategory('all');
                    navigateToView('explore');
                  }}
                  className="hover:text-teal-400 transition-colors"
                >
                  همه مکان‌ها و کسب‌وکارها
                </button>
              </li>
              <li>
                <button
                  onClick={() => navigateToView('offers')}
                  className="hover:text-teal-400 transition-colors"
                >
                  پیشنهادهای ویژه کجاقم
                </button>
              </li>
              <li>
                <button
                  onClick={() => navigateToView('events')}
                  className="hover:text-teal-400 transition-colors"
                >
                  رویدادها و جشنواره‌های قم
                </button>
              </li>
              <li>
                <button
                  onClick={() => navigateToView('map')}
                  className="hover:text-teal-400 transition-colors"
                >
                  نقشه تعاملی شهر قم
                </button>
              </li>
              <li>
                <button
                  onClick={() => navigateToView('account')}
                  className="hover:text-teal-400 transition-colors"
                >
                  حساب کاربری و نشان‌شده‌ها
                </button>
              </li>
              <li>
                <button
                  onClick={() => navigateToView('business-portal')}
                  className="hover:text-teal-400 transition-colors"
                >
                  پنل صاحبان کسب‌وکار
                </button>
              </li>
              <li>
                <button
                  onClick={() => navigateToView('articles')}
                  className="hover:text-teal-400 transition-colors"
                >
                  راهنمای گردشگری و مقالات
                </button>
              </li>
            </ul>
          </div>

          {/* Col 4: Info & Socials */}
          <div className="space-y-4">
            <h4 className="text-white font-semibold text-sm mb-2">ارتباط و قوانین</h4>
            <ul className="space-y-2 text-xs text-slate-400 mb-4">
              <li>
                <button onClick={() => navigateToView('advertising')} className="hover:text-teal-400 transition-colors">
                  تبلیغات و معرفی کسب‌وکار
                </button>
              </li>
              <li>
                <button onClick={() => navigateToView('guide')} className="hover:text-teal-400 transition-colors">
                  راهنمای ثبت کسب‌وکار و FAQ
                </button>
              </li>
              <li>
                <button onClick={() => navigateToView('about')} className="hover:text-teal-400 transition-colors">
                  درباره کجاقم
                </button>
              </li>
              <li>
                <button onClick={() => navigateToView('contact')} className="hover:text-teal-400 transition-colors">
                  تماس با ما و پشتیبانی
                </button>
              </li>
              <li>
                <button onClick={() => navigateToView('terms')} className="hover:text-teal-400 transition-colors">
                  قوانین و راهنمای ثبت اصناف
                </button>
              </li>
            </ul>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
              <a
                href={`https://instagram.com/${siteSettings.socials?.instagram || 'kojaqom_ir'}`}
                target="_blank"
                rel="noreferrer"
                className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-slate-300 hover:text-white hover:bg-teal-700 transition-colors"
                aria-label="Instagram"
              >
                <Instagram className="w-4 h-4" />
              </a>
              <a
                href={`https://t.me/${siteSettings.socials?.telegram || 'kojaqom'}`}
                target="_blank"
                rel="noreferrer"
                className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-slate-300 hover:text-white hover:bg-teal-700 transition-colors"
                aria-label="Telegram"
              >
                <Send className="w-4 h-4" />
              </a>
              <span className="text-xs text-slate-400 px-2 py-1 bg-slate-800 rounded-md">
                ایتا: {siteSettings.socials?.eitaa || 'kojaqom'}@
              </span>
            </div>
          </div>
        </div>

        {/* Clean copyright bar */}
        <div className="mt-12 pt-6 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>{siteSettings.copyrightText}</p>
          <div className="flex items-center gap-4 text-slate-400">
            <button onClick={() => navigateToView('about')} className="hover:text-white">
              درباره ما
            </button>
            <span aria-hidden="true">·</span>
            <button onClick={() => navigateToView('terms')} className="hover:text-white">
              حریم خصوصی
            </button>
            <span aria-hidden="true">·</span>
            <button onClick={() => navigateToView('contact')} className="hover:text-white">
              پشتیبانی
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
