import React from 'react';
import { useApp } from '../../context/AppContext';
import { Calendar, Clock, MapPin, ArrowLeft } from 'lucide-react';

interface EventsHighlightProps {
  title?: string;
  subtitle?: string;
  itemLimit?: number;
}

export const EventsHighlight: React.FC<EventsHighlightProps> = ({ title, subtitle, itemLimit = 3 }) => {
  const { events, navigateToView } = useApp();

  const visibleEvents = events.slice(0, itemLimit);
  if (visibleEvents.length === 0) return null;

  return (
    <section className="py-14 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-700 mb-1">
              <Calendar className="w-3.5 h-3.5" />
              <span>تقویم شهری قم</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {title || 'رویدادها و برنامه‌های پیش‌رو در قم'}
            </h2>
            {subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-1">{subtitle}</p>}
          </div>

          <button
            onClick={() => navigateToView('events')}
            className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-teal-700 hover:text-teal-800 self-start sm:self-auto"
          >
            <span>مشاهده تقویم کامل رویدادها</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {visibleEvents.map((ev) => (
            <article
              key={ev.id}
              onClick={() => navigateToView('events')}
              className="group bg-slate-50 rounded-xl border border-slate-200 hover:border-slate-300 hover:shadow-md transition-all flex flex-col overflow-hidden cursor-pointer"
            >
              <div className="aspect-[16/10] bg-slate-200 overflow-hidden relative">
                <img
                  src={ev.coverImage}
                  alt={ev.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                />
                <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 bg-slate-900/85 backdrop-blur-md text-white text-[11px] font-semibold rounded-md">
                  {ev.dateLabel}
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-3 bg-white">
                <div>
                  <div className="text-xs text-teal-700 font-semibold mb-1.5">{ev.category}</div>
                  <h3 className="text-base font-bold text-slate-900 group-hover:text-teal-700 transition-colors line-clamp-2 mb-1.5">
                    {ev.title}
                  </h3>
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{ev.excerpt}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="flex items-center gap-1 truncate max-w-[60%]">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{ev.locationName}</span>
                  </span>
                  <span className="flex items-center gap-1 tabular-nums">
                    <Clock className="w-3 h-3" />
                    <span>{ev.timeLabel}</span>
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};
