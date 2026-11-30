import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { EventItem } from '../../types';
import { Calendar, Clock, MapPin, X, Ticket, UserCheck, ExternalLink } from 'lucide-react';

export const EventsView: React.FC = () => {
  const { events, navigateToView, navigateToEvent, navigateToPlace, navigateToNeighborhood } = useApp();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeEvent, setActiveEvent] = useState<EventItem | null>(null);

  const eventCategories = ['all', ...Array.from(new Set(events.map((e) => e.category)))];

  const filteredEvents = events.filter((e) =>
    selectedCategory === 'all' ? true : e.category === selectedCategory
  );

  return (
    <div className="min-h-screen bg-slate-50 py-10 text-right">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Breadcrumb */}
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <button onClick={() => navigateToView('home')} className="hover:text-teal-700">
            صفحه نخست
          </button>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900 font-medium">رویدادها و برنامه‌های شهری قم</span>
        </div>

        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-700 mb-1">
              <Calendar className="w-4 h-4" />
              <span>تقویم فرهنگی و گردشگری قم</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              رویدادها، جشنواره‌ها و تورهای پیش‌رو
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl">
              اطلاع از تازه‌ترین نمایشگاه‌های صنایع دستی، تورهای قم‌گردی، همایش‌ها و برنامه‌های کویرنوردی در استان قم.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {eventCategories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  selectedCategory === cat
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {cat === 'all' ? 'همه رویدادها' : cat}
              </button>
            ))}
          </div>
        </div>

        {/* Events Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredEvents.map((ev) => (
            <article
              key={ev.id}
              onClick={() => navigateToEvent(ev.id)}
              className="group bg-white rounded-xl border border-slate-200 hover:border-slate-300 hover:shadow-md transition-all flex flex-col overflow-hidden cursor-pointer"
            >
              <div className="aspect-[16/10] bg-slate-100 overflow-hidden relative">
                <img
                  src={ev.coverImage}
                  alt={ev.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                />
                <div className="absolute bottom-3 right-3 px-2.5 py-1 bg-slate-900/85 backdrop-blur-md text-white text-[11px] font-semibold rounded-md">
                  {ev.dateLabel}
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                    <span className="text-teal-700 font-semibold">{ev.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ev.neighborhood}</span>
                  </div>
                  <h2 className="text-base font-bold text-slate-900 group-hover:text-teal-700 transition-colors mb-2 leading-snug">
                    {ev.title}
                  </h2>
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{ev.excerpt}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{ev.locationName}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span className="tabular-nums">{ev.timeLabel}</span>
                    </span>
                    <span className="font-semibold text-teal-800">{ev.priceLabel}</span>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Event Detail Modal */}
      {activeEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full overflow-hidden shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setActiveEvent(null)}
              className="absolute top-4 left-4 z-10 p-2 rounded-lg bg-white/90 text-slate-700 hover:bg-white shadow-sm"
              aria-label="بستن"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="aspect-[16/9] bg-slate-100">
              <img
                src={activeEvent.coverImage}
                alt={activeEvent.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="text-teal-700 font-bold">{activeEvent.category}</span>
                <span aria-hidden="true">·</span>
                <button
                  onClick={() => {
                    const nid = activeEvent.neighborhoodId;
                    setActiveEvent(null);
                    navigateToNeighborhood(nid);
                  }}
                  className="hover:text-teal-700 hover:underline"
                >
                  {activeEvent.neighborhood}
                </button>
              </div>

              <h2 className="text-xl sm:text-2xl font-black text-slate-900">{activeEvent.title}</h2>

              <p className="text-sm text-slate-700 leading-loose text-justify">{activeEvent.description}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                <div className="flex items-center gap-2 text-slate-700">
                  <Calendar className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>تاریخ: {activeEvent.dateLabel}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700">
                  <Clock className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>ساعت: {activeEvent.timeLabel}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700">
                  <MapPin className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>مکان: {activeEvent.locationName}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700">
                  <Ticket className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>هزینه: {activeEvent.priceLabel}</span>
                </div>
                <div className="sm:col-span-2 flex items-center gap-2 text-slate-700">
                  <UserCheck className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>برگزارکننده: {activeEvent.organizer}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {activeEvent.placeId ? (
                  <button
                    onClick={() => {
                      const pid = activeEvent.placeId!;
                      setActiveEvent(null);
                      navigateToPlace(pid);
                    }}
                    className="px-4 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>مشاهده محل برگزاری و اماکن اطراف</span>
                  </button>
                ) : (
                  <span />
                )}

                <button
                  onClick={() => setActiveEvent(null)}
                  className="px-5 py-2.5 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800"
                >
                  بستن
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
