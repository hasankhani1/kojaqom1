import React from 'react';
import { useApp } from '../../context/AppContext';
import { PlaceCard } from '../places/PlaceCard';
import { normalizePersian } from '../../utils/geoAndSearch';
import { Search, Calendar, BookOpen, MapPin, X } from 'lucide-react';

export const GlobalSearchPage: React.FC = () => {
  const {
    searchQuery,
    setSearchQuery,
    places,
    events,
    articles,
    navigateToArticle,
    navigateToView,
  } = useApp();

  const q = normalizePersian(searchQuery);

  const matchingPlaces = places.filter((p) => {
    if (p.status !== 'published') return false;
    if (!q) return true;
    const text = normalizePersian(
      `${p.title} ${p.excerpt} ${p.neighborhood} ${p.address} ${p.brandName || ''} ${p.amenities.join(' ')}`
    );
    return text.includes(q);
  });

  const matchingEvents = events.filter((e) => {
    if (!q) return true;
    return normalizePersian(`${e.title} ${e.excerpt} ${e.locationName} ${e.neighborhood}`).includes(q);
  });

  const matchingArticles = articles.filter((a) => {
    if (!q) return true;
    return normalizePersian(`${a.title} ${a.excerpt} ${a.tags.join(' ')}`).includes(q);
  });

  const totalCount = matchingPlaces.length + matchingEvents.length + matchingArticles.length;

  return (
    <div className="min-h-screen bg-slate-50 py-10 text-right">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mb-3">نتایج جستجوی سراسری در کجاقم</h1>
          <div className="relative max-w-2xl">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="عبارت مورد نظر در قم را بنویسید (مثال: سوهان، سالاریه، تیمچه، هتل)..."
              className="w-full pr-10 pl-10 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 shadow-2xs"
            />
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5" />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute left-3.5 top-3.5 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            مجموع {totalCount} نتیجه یافت شد ({matchingPlaces.length} مکان، {matchingEvents.length} رویداد،{' '}
            {matchingArticles.length} مقاله)
          </p>
        </div>

        {/* Places Results */}
        {matchingPlaces.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                <MapPin className="w-4 h-4 text-teal-700" />
                <h2>مکان‌ها، جاذبه‌ها و کسب‌وکارها</h2>
              </div>
              <button
                onClick={() => navigateToView('explore')}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                نمایش روی نقشه و فیلتر پیشرفته
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {matchingPlaces.map((p) => (
                <PlaceCard key={p.id} place={p} />
              ))}
            </div>
          </section>
        )}

        {/* Events Results */}
        {matchingEvents.length > 0 && (
          <section className="space-y-4 pt-4 border-t border-slate-200">
            <div className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Calendar className="w-4 h-4 text-teal-700" />
              <h2>رویدادها و برنامه‌ها</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {matchingEvents.map((ev) => (
                <div
                  key={ev.id}
                  onClick={() => navigateToView('events')}
                  className="bg-white p-4 rounded-xl border border-slate-200 hover:border-teal-600 cursor-pointer space-y-2"
                >
                  <div className="text-xs text-teal-700 font-semibold">{ev.dateLabel}</div>
                  <h3 className="text-sm font-bold text-slate-900">{ev.title}</h3>
                  <p className="text-xs text-slate-500 line-clamp-2">{ev.excerpt}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Articles Results */}
        {matchingArticles.length > 0 && (
          <section className="space-y-4 pt-4 border-t border-slate-200">
            <div className="flex items-center gap-2 text-base font-bold text-slate-900">
              <BookOpen className="w-4 h-4 text-teal-700" />
              <h2>مقالات و راهنماهای شهر</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {matchingArticles.map((art) => (
                <div
                  key={art.id}
                  onClick={() => navigateToArticle(art.id)}
                  className="bg-white p-4 rounded-xl border border-slate-200 hover:border-teal-600 cursor-pointer space-y-2"
                >
                  <div className="text-xs text-teal-700 font-semibold">{art.category}</div>
                  <h3 className="text-sm font-bold text-slate-900">{art.title}</h3>
                  <p className="text-xs text-slate-500 line-clamp-2">{art.excerpt}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {totalCount === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-lg mx-auto space-y-3">
            <Search className="w-8 h-8 text-slate-400 mx-auto" />
            <h2 className="text-base font-bold text-slate-900">نتیجه‌ای یافت نشد</h2>
            <p className="text-xs text-slate-500">لطفاً عبارت دیگری را جستجو کنید یا از منوی دسته‌بندی‌ها استفاده نمایید.</p>
          </div>
        )}
      </div>
    </div>
  );
};
