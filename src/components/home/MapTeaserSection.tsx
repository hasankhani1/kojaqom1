import React from 'react';
import { useApp } from '../../context/AppContext';
import { MapPin, Navigation, ArrowLeft } from 'lucide-react';

interface MapTeaserSectionProps {
  title?: string;
  subtitle?: string;
  itemLimit?: number;
}

export const MapTeaserSection: React.FC<MapTeaserSectionProps> = ({ title, subtitle, itemLimit = 8 }) => {
  const { neighborhoods, getNeighborhoodPlaceCount, navigateToView, navigateToNeighborhood } = useApp();

  const visibleNeighborhoods = neighborhoods.slice(0, itemLimit);

  return (
    <section className="py-14 bg-slate-50 border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 lg:p-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 space-y-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-700">
                <Navigation className="w-4 h-4" />
                <span>کاوش موقعیت‌محور</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                {title || 'کشف نزدیک‌ترین مکان‌ها روی نقشه قم'}
              </h2>

              <p className="text-sm text-slate-600 leading-relaxed">
                {subtitle ||
                  'می‌خواهید بدانید در محله فعلی شما یا اطراف حرم و مناطق تجاری قم چه امکاناتی وجود دارد؟ از نقشه هوشمند کجاقم استفاده کنید یا راهنمای هر محله را ببینید.'}
              </p>

              <div className="pt-2">
                <button
                  onClick={() => navigateToView('map')}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors shadow-xs"
                >
                  <MapPin className="w-4 h-4 text-teal-400" />
                  <span>باز کردن نقشه تعاملی شهر</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="text-xs font-bold text-slate-500 mb-3">محله‌های پرتردد قم:</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {visibleNeighborhoods.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => navigateToNeighborhood(n.id)}
                    className="p-3.5 bg-slate-50 hover:bg-teal-50/70 border border-slate-200 hover:border-teal-300 rounded-xl transition-all text-right group"
                  >
                    <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-500 group-hover:text-teal-700 group-hover:border-teal-200 mb-2">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div className="font-bold text-xs text-slate-900 group-hover:text-teal-800 line-clamp-1">
                      {n.name}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                      {getNeighborhoodPlaceCount(n.id)} مکان فعال
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
