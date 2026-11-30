import React from 'react';
import { useApp } from '../../context/AppContext';
import { getPlaceTypeMeta } from '../../utils/geoAndSearch';
import { BadgePercent, MapPin, Star, ArrowLeft } from 'lucide-react';

interface SpecialOffersSectionProps {
  title?: string;
  subtitle?: string;
  itemLimit?: number;
}

export const SpecialOffersSection: React.FC<SpecialOffersSectionProps> = ({
  title,
  subtitle,
  itemLimit = 3,
}) => {
  const { places, navigateToPlace, navigateToView } = useApp();

  const promotedPlaces = places
    .filter((p) => p.status === 'published' && (p.isPromoted || p.isFeatured))
    .slice(0, itemLimit);

  if (promotedPlaces.length === 0) return null;

  return (
    <section className="py-12 bg-slate-50 border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 mb-1">
              <BadgePercent className="w-3.5 h-3.5" />
              <span>پیشنهادهای ویژه و جایگاه‌های برتر</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {title || 'پیشنهادهای ویژه کجاقم'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {subtitle || 'کسب‌وکارهای دارای جایگاه ویژه و پیشنهادهای برگزیده این هفته در قم'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigateToView('offers')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:text-teal-900 shrink-0"
          >
            <span>مشاهده صفحه پیشنهادهای ویژه</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {promotedPlaces.map((place) => {
            const meta = getPlaceTypeMeta(place.placeType);
            return (
              <div
                key={place.id}
                onClick={() => navigateToPlace(place.id)}
                className="group bg-white rounded-2xl border border-amber-200/80 hover:border-teal-600 p-4 cursor-pointer transition-all flex gap-4 items-center shadow-2xs"
              >
                <img
                  src={place.featuredImage}
                  alt={place.title}
                  className="w-24 h-24 rounded-xl object-cover shrink-0 bg-slate-100"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-amber-700">
                      {place.isPromoted ? 'پیشنهاد ویژه' : meta.shortLabel}
                    </span>
                    <span className="flex items-center gap-0.5 font-bold text-slate-700 tabular-nums">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      {place.rating.toFixed(1)}
                    </span>
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-teal-700 truncate">
                    {place.title}
                  </h3>
                  <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">{place.excerpt}</p>
                  <div className="flex items-center gap-1 text-[11px] text-slate-500">
                    <MapPin className="w-3 h-3 text-teal-700 shrink-0" />
                    <span className="truncate">{place.neighborhood}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
