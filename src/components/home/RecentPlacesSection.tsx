import React from 'react';
import { useApp } from '../../context/AppContext';
import { PlaceCard } from '../places/PlaceCard';
import { Clock, ArrowLeft } from 'lucide-react';

interface RecentPlacesSectionProps {
  title?: string;
  subtitle?: string;
  itemLimit?: number;
}

export const RecentPlacesSection: React.FC<RecentPlacesSectionProps> = ({
  title,
  subtitle,
  itemLimit = 3,
}) => {
  const { places, navigateToView } = useApp();

  const recentPlaces = [...places]
    .filter((p) => p.status === 'published')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, itemLimit);

  if (recentPlaces.length === 0) return null;

  return (
    <section className="py-12 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-700 mb-1">
              <Clock className="w-3.5 h-3.5" />
              <span>تازه‌های دایرکتوری شهر قم</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {title || 'مکان‌های تازه اضافه‌شده به کجاقم'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {subtitle || 'جدیدترین مکان‌ها و کسب‌وکارهای تاییدشده در محله‌های مختلف قم'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigateToView('explore')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:text-teal-900 shrink-0"
          >
            <span>مشاهده همه</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {recentPlaces.map((place) => (
            <PlaceCard key={place.id} place={place} />
          ))}
        </div>
      </div>
    </section>
  );
};
