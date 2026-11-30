import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Compass,
  MapPin,
  BookOpen,
  PlusCircle,
  Search,
  Menu,
  X,
  Store,
  Bookmark,
  Calendar,
} from 'lucide-react';

interface HeaderProps {
  onOpenSubmitModal: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenSubmitModal }) => {
  const {
    currentView,
    navigateToView,
    searchQuery,
    setSearchQuery,
    siteSettings,
    bookmarkedPlaceIds,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setQuickSearchOpen(false);
    setMobileMenuOpen(false);
    navigateToView('search');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-8 h-16">
          {/* Zone 1: Single-line Brand Wordmark (Clean Top Bar Contract) */}
          <button
            onClick={() => {
              navigateToView('home');
              setMobileMenuOpen(false);
            }}
            className="group flex items-center gap-2.5 text-right focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded-lg p-1 whitespace-nowrap shrink-0"
          >
            <div className="w-9 h-9 rounded-xl bg-teal-700 flex items-center justify-center text-white shadow-xs group-hover:bg-teal-800 transition-colors">
              <Compass className="w-5 h-5 text-teal-100" />
            </div>
            <span className="text-xl font-black tracking-tight text-slate-900 group-hover:text-teal-700 transition-colors whitespace-nowrap shrink-0">
              {siteSettings.logoText || 'کجاقم'}
            </span>
          </button>

          {/* Zone 2: 5 concise single-line text navigation links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-700">
            <button
              onClick={() => navigateToView('home')}
              className={`hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                currentView === 'home'
                  ? 'border-teal-700 text-teal-800 font-semibold'
                  : 'border-transparent'
              }`}
            >
              صفحه نخست
            </button>
            <button
              onClick={() => navigateToView('explore')}
              className={`hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                currentView === 'explore' ||
                currentView === 'place-detail' ||
                currentView === 'category-detail' ||
                currentView === 'neighborhood-detail'
                  ? 'border-teal-700 text-teal-800 font-semibold'
                  : 'border-transparent'
              }`}
            >
              مکان‌ها و اصناف
            </button>
            <button
              onClick={() => navigateToView('events')}
              className={`hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                currentView === 'events'
                  ? 'border-teal-700 text-teal-800 font-semibold'
                  : 'border-transparent'
              }`}
            >
              رویدادها
            </button>
            <button
              onClick={() => navigateToView('map')}
              className={`hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                currentView === 'map'
                  ? 'border-teal-700 text-teal-800 font-semibold'
                  : 'border-transparent'
              }`}
            >
              نقشه قم
            </button>
            <button
              onClick={() => navigateToView('articles')}
              className={`hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                currentView === 'articles' || currentView === 'article-detail'
                  ? 'border-teal-700 text-teal-800 font-semibold'
                  : 'border-transparent'
              }`}
            >
              راهنمای شهر
            </button>
          </nav>

          {/* Zone 3: Search, Bookmarks & Primary CTA */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => setQuickSearchOpen(!quickSearchOpen)}
              aria-label="جستجوی سراسری"
              title="جستجوی سراسری"
              className="p-2 text-slate-600 hover:text-teal-700 hover:bg-slate-100 rounded-lg transition-colors hidden md:flex items-center"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              onClick={() => navigateToView('bookmarks')}
              aria-label="مکان‌های نشان‌شده"
              title="مکان‌های نشان‌شده"
              className={`relative p-2 rounded-lg transition-colors flex items-center gap-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                currentView === 'bookmarks'
                  ? 'bg-amber-50 text-amber-700'
                  : 'text-slate-600 hover:text-amber-600 hover:bg-slate-100'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${bookmarkedPlaceIds.length > 0 ? 'fill-amber-400 text-amber-500' : ''}`} />
              {bookmarkedPlaceIds.length > 0 && (
                <span className="tabular-nums text-[11px] font-bold text-slate-700">
                  {bookmarkedPlaceIds.length}
                </span>
              )}
            </button>

            {siteSettings.enableSubmissions && (
              <button
                onClick={onOpenSubmitModal}
                className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 shadow-xs"
              >
                <PlusCircle className="w-4 h-4" />
                <span>ثبت رایگان مکان</span>
              </button>
            )}

            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 text-slate-600 hover:text-slate-900 lg:hidden rounded-lg hover:bg-slate-100"
              aria-label="منوی سایت"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Global Quick Search Bar */}
        {quickSearchOpen && (
          <form onSubmit={handleGlobalSearchSubmit} className="py-3 border-t border-slate-100 hidden md:flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="جستجوی سراسری در مکان‌ها، رویدادها و راهنماهای قم..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoFocus
                className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white text-slate-800"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap"
            >
              مشاهده نتایج
            </button>
          </form>
        )}
      </div>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 pt-3 pb-6 space-y-3">
          <form onSubmit={handleGlobalSearchSubmit} className="relative mb-3">
            <input
              type="text"
              placeholder="جستجو در مکان‌ها، رویدادها و محله‌های قم..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            />
            <button type="submit" aria-label="جستجو" className="absolute left-3 top-3 text-slate-400">
              <Search className="w-4 h-4" />
            </button>
          </form>

          <div className="flex flex-col space-y-1">
            <button
              onClick={() => {
                navigateToView('home');
                setMobileMenuOpen(false);
              }}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                currentView === 'home' ? 'bg-teal-50 text-teal-800' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Compass className="w-4 h-4 text-teal-700" />
              <span>صفحه نخست</span>
            </button>
            <button
              onClick={() => {
                navigateToView('explore');
                setMobileMenuOpen(false);
              }}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                currentView === 'explore' ? 'bg-teal-50 text-teal-800' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Store className="w-4 h-4 text-teal-700" />
              <span>مکان‌ها و اصناف</span>
            </button>
            <button
              onClick={() => {
                navigateToView('events');
                setMobileMenuOpen(false);
              }}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                currentView === 'events' ? 'bg-teal-50 text-teal-800' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Calendar className="w-4 h-4 text-teal-700" />
              <span>رویدادها</span>
            </button>
            <button
              onClick={() => {
                navigateToView('map');
                setMobileMenuOpen(false);
              }}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                currentView === 'map' ? 'bg-teal-50 text-teal-800' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <MapPin className="w-4 h-4 text-teal-700" />
              <span>نقشه قم</span>
            </button>
            <button
              onClick={() => {
                navigateToView('articles');
                setMobileMenuOpen(false);
              }}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                currentView === 'articles' ? 'bg-teal-50 text-teal-800' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <BookOpen className="w-4 h-4 text-teal-700" />
              <span>راهنمای شهر</span>
            </button>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                navigateToView('business-portal');
              }}
              className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg"
            >
              <Store className="w-4 h-4" />
              <span>پنل صاحب کسب‌وکار</span>
            </button>
            {siteSettings.enableSubmissions && (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenSubmitModal();
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-white bg-teal-700 rounded-lg"
              >
                <PlusCircle className="w-4 h-4" />
                <span>ثبت رایگان مکان یا کسب‌وکار</span>
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
