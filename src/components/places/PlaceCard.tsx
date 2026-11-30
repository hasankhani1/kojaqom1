import React, { useState } from 'react';
import { Place } from '../../types';
import { useApp } from '../../context/AppContext';
import { formatDistancePersian, getPlaceTypeMeta } from '../../utils/geoAndSearch';
import { Star, Bookmark, ChevronLeft, MapPin } from 'lucide-react';

interface PlaceCardProps {
  place: Place;
  layout?: 'grid' | 'list';
  distanceKm?: number;
  isHighlighted?: boolean;
  onHoverPlace?: (id: string | null) => void;
}

export const PlaceCard: React.FC<PlaceCardProps> = ({
  place,
  layout = 'grid',
  distanceKm,
  isHighlighted = false,
  onHoverPlace,
}) => {
  const { categories, navigateToPlace, isPlaceOpenNow, bookmarkedPlaceIds, toggleBookmark } = useApp();
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);

  const category = categories.find((c) => c.id === place.categoryId);
  const openStatus = isPlaceOpenNow(place);
  const isBookmarked = bookmarkedPlaceIds.includes(place.id);
  const typeMeta = getPlaceTypeMeta(place.placeType);

  const highlightClass = isHighlighted
    ? 'border-teal-600 ring-2 ring-teal-500/20 shadow-md'
    : 'border-slate-200/80 hover:border-slate-300 hover:shadow-md';

  if (layout === 'list') {
    return (
      <article
        onMouseEnter={() => onHoverPlace?.(place.id)}
        onMouseLeave={() => onHoverPlace?.(null)}
        className={`group bg-white rounded-xl border ${highlightClass} transition-all duration-200 flex flex-col sm:flex-row overflow-hidden text-right`}
      >
        <div
          className="relative sm:w-64 aspect-[4/3] sm:aspect-auto bg-slate-100 overflow-hidden cursor-pointer shrink-0"
          onClick={() => navigateToPlace(place.id)}
        >
          {(!imageLoaded || imageError) && (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center text-slate-400">
              <span className="text-xs font-medium text-slate-500">{place.title}</span>
            </div>
          )}
          <img
            src={place.featuredImage}
            alt={place.title}
            referrerPolicy="no-referrer"
            onLoad={() => setImageLoaded(true)}
            onError={() => setImageError(true)}
            className={`w-full h-full object-cover group-hover:scale-102 transition-transform duration-300 ${
              imageLoaded && !imageError ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleBookmark(place.id);
            }}
            aria-label={isBookmarked ? 'حذف از نشان‌شده‌ها' : 'نشان کردن این مکان'}
            className={`absolute top-3 left-3 p-2 rounded-lg backdrop-blur-md transition-colors ${
              isBookmarked
                ? 'bg-amber-500 text-white'
                : 'bg-white/85 text-slate-700 hover:bg-white hover:text-amber-600'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
          </button>
        </div>

        <div className="p-5 flex-1 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <span className={`font-semibold ${typeMeta.textColor}`}>{typeMeta.shortLabel}</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="font-medium text-slate-700">{category?.title || 'گردشگری'}</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>{place.neighborhood}</span>
                {typeof distanceKm === 'number' && (
                  <>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="text-teal-700 font-semibold tabular-nums">
                      فاصله: {formatDistancePersian(distanceKm)}
                    </span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-1 text-xs text-amber-600 font-semibold shrink-0">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                <span className="tabular-nums">{place.rating.toFixed(1)}</span>
                <span className="text-slate-400 font-normal">({place.reviewCount})</span>
              </div>
            </div>

            <h3
              onClick={() => navigateToPlace(place.id)}
              className="text-lg font-bold text-slate-900 group-hover:text-teal-700 transition-colors cursor-pointer mb-2"
            >
              {place.title}
            </h3>

            <p className="text-xs sm:text-sm text-slate-600 line-clamp-2 leading-relaxed mb-3">
              {place.excerpt}
            </p>

            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{place.address}</span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${openStatus.isOpen ? 'bg-emerald-600' : 'bg-rose-500'}`}
                aria-hidden="true"
              />
              <span className={`text-[11px] font-medium ${openStatus.isOpen ? 'text-emerald-700' : 'text-rose-700'}`}>
                {openStatus.label}
              </span>
            </div>

            <button
              onClick={() => navigateToPlace(place.id)}
              className="inline-flex items-center gap-1 text-teal-700 hover:text-teal-900 font-semibold text-xs"
            >
              <span>مشاهده جزئیات</span>
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      onMouseEnter={() => onHoverPlace?.(place.id)}
      onMouseLeave={() => onHoverPlace?.(null)}
      className={`group bg-white rounded-xl border ${highlightClass} transition-all duration-200 flex flex-col overflow-hidden text-right`}
    >
      <div
        className="relative aspect-[4/3] bg-slate-100 overflow-hidden cursor-pointer"
        onClick={() => navigateToPlace(place.id)}
      >
        {(!imageLoaded || imageError) && (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center text-slate-400">
            <span className="text-xs font-medium text-slate-500">{place.title}</span>
          </div>
        )}

        <img
          src={place.featuredImage}
          alt={place.title}
          referrerPolicy="no-referrer"
          onLoad={() => setImageLoaded(true)}
          onError={() => setImageError(true)}
          className={`w-full h-full object-cover group-hover:scale-102 transition-transform duration-300 ${
            imageLoaded && !imageError ? 'opacity-100' : 'opacity-0'
          }`}
        />

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleBookmark(place.id);
          }}
          aria-label={isBookmarked ? 'حذف از نشان‌شده‌ها' : 'نشان کردن این مکان'}
          className={`absolute top-3 left-3 p-2 rounded-lg backdrop-blur-md transition-colors ${
            isBookmarked
              ? 'bg-amber-500 text-white'
              : 'bg-white/85 text-slate-700 hover:bg-white hover:text-amber-600'
          }`}
        >
          <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
        </button>

        <div className="absolute bottom-3 right-3 flex items-center gap-1 px-2.5 py-1 bg-slate-900/80 backdrop-blur-md rounded-md text-white text-xs">
          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
          <span className="font-semibold tabular-nums">{place.rating.toFixed(1)}</span>
          <span className="text-slate-300 text-[10px]">({place.reviewCount})</span>
        </div>

        {typeof distanceKm === 'number' && (
          <div className="absolute bottom-3 left-3 px-2 py-1 bg-teal-800/90 backdrop-blur-md rounded-md text-white text-[10px] font-semibold tabular-nums">
            {formatDistancePersian(distanceKm)}
          </div>
        )}
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mb-2">
            <span className={`font-semibold ${typeMeta.textColor}`}>{typeMeta.shortLabel}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="truncate max-w-[130px]">{category?.title || 'گردشگری'}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="truncate">{place.neighborhood}</span>
          </div>

          <h3
            onClick={() => navigateToPlace(place.id)}
            className="text-base font-bold text-slate-900 group-hover:text-teal-700 transition-colors cursor-pointer line-clamp-1 mb-1.5"
          >
            {place.title}
          </h3>

          <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed mb-3">
            {place.excerpt}
          </p>
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${openStatus.isOpen ? 'bg-emerald-600' : 'bg-rose-500'}`}
              aria-hidden="true"
            />
            <span className={`text-[11px] font-medium ${openStatus.isOpen ? 'text-emerald-700' : 'text-rose-700'}`}>
              {openStatus.label}
            </span>
          </div>

          <button
            onClick={() => navigateToPlace(place.id)}
            className="inline-flex items-center gap-1 text-teal-700 hover:text-teal-900 font-medium text-xs group-hover:-translate-x-0.5 transition-transform"
          >
            <span>مشاهده</span>
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
};
