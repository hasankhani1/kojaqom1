import React from 'react';
import { useApp } from '../../context/AppContext';
import { PlaceCard } from './PlaceCard';
import { Bookmark, Trash2, Compass } from 'lucide-react';

export const BookmarksPage: React.FC = () => {
  const { places, bookmarkedPlaceIds, clearBookmarks, navigateToView } = useApp();

  const bookmarkedPlaces = places.filter((p) => bookmarkedPlaceIds.includes(p.id));

  return (
    <div className="min-h-screen bg-slate-50 py-10 text-right">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 mb-1">
              <Bookmark className="w-4 h-4 fill-current" />
              <span>فهرست شخصی شما</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
              مکان‌های نشان‌شده و علاقه‌مندی‌ها
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              مکان‌ها و مقاصدی که برای بازدید یا مراجعه بعدی ذخیره کرده‌اید.
            </p>
          </div>

          {bookmarkedPlaces.length > 0 && (
            <button
              onClick={clearBookmarks}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg self-start sm:self-auto transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>پاک کردن همه نشان‌ها</span>
            </button>
          )}
        </div>

        {bookmarkedPlaces.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {bookmarkedPlaces.map((place) => (
              <PlaceCard key={place.id} place={place} />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-lg mx-auto space-y-4">
            <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <Bookmark className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-slate-900">هنوز مکانی را نشان نکرده‌اید</h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              هنگام گشت‌وگذار در فهرست مکان‌ها، آیکون نشانگر بالای کارت‌ها را بزنید تا مکان‌های محبوبتان اینجا ذخیره شوند.
            </p>
            <button
              onClick={() => navigateToView('explore')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-xl"
            >
              <Compass className="w-4 h-4" />
              <span>کاوش مکان‌های قم</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
