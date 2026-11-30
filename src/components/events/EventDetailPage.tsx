import React from 'react';
import { useApp } from '../../context/AppContext';
import { InteractiveQomMap } from '../common/InteractiveQomMap';
import { PlaceCard } from '../places/PlaceCard';
import { Breadcrumb, StatusBadge } from '../ui/Primitives';
import { Calendar, Clock, MapPin, Ticket, UserCheck, ExternalLink, ArrowRight } from 'lucide-react';

export const EventDetailPage: React.FC = () => {
  const {
    events,
    selectedEventId,
    getNearbyPlaces,
    navigateToView,
    navigateToPlace,
    navigateToNeighborhood,
    navigateToEvent,
  } = useApp();

  const event = events.find((e) => e.id === selectedEventId) || events[0];
  if (!event) return null;

  const nearbyPlaces = getNearbyPlaces(event.lat, event.lng, event.placeId, 3.5).slice(0, 3);
  const otherEvents = events.filter((e) => e.id !== event.id).slice(0, 3);

  return (
    <div className="min-h-screen bg-slate-50 py-8 text-right">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <Breadcrumb
          items={[
            { label: 'صفحه نخست', onClick: () => navigateToView('home') },
            { label: 'رویدادهای قم', onClick: () => navigateToView('events') },
            { label: event.title },
          ]}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
              <div className="aspect-[16/9] bg-slate-100 relative">
                <img
                  src={event.coverImage}
                  alt={event.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-4 right-4">
                  <StatusBadge tone={event.status === 'ongoing' ? 'emerald' : 'teal'}>
                    {event.status === 'ongoing'
                      ? 'در حال برگزاری'
                      : event.status === 'ended'
                      ? 'برگزار شده'
                      : 'رویداد پیش‌رو'}
                  </StatusBadge>
                </div>
              </div>

              <div className="p-6 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-bold text-teal-700">{event.category}</span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => navigateToNeighborhood(event.neighborhoodId)}
                    className="hover:text-teal-700 hover:underline"
                  >
                    محله {event.neighborhood}
                  </button>
                </div>

                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 leading-snug">
                  {event.title}
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">{event.excerpt}</p>
                <div className="pt-4 border-t border-slate-100 text-sm text-slate-700 leading-loose text-justify">
                  {event.description}
                </div>
              </div>
            </div>

            {nearbyPlaces.length > 0 && (
              <section className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">
                  جاذبه‌ها و کافه‌های نزدیک محل برگزاری این رویداد
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                  {nearbyPlaces.map(({ place }) => (
                    <PlaceCard key={place.id} place={place} />
                  ))}
                </div>
              </section>
            )}
          </div>

          <aside className="lg:col-span-4 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 text-xs">
              <h2 className="text-sm font-extrabold text-slate-900 border-b border-slate-100 pb-3">
                اطلاعات زمان و محل برگزاری
              </h2>
              <div className="space-y-3 text-slate-700">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>تاریخ: {event.dateLabel}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>ساعت: {event.timeLabel}</span>
                </div>
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                  <span>محل: {event.locationName}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>شرایط شرکت: {event.priceLabel}</span>
                </div>
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>برگزارکننده: {event.organizer}</span>
                </div>
              </div>

              {event.placeId && (
                <button
                  type="button"
                  onClick={() => navigateToPlace(event.placeId!)}
                  className="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>مشاهده صفحه مکان میزبان</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => navigateToView('events')}
                className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold flex items-center justify-center gap-1.5"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>بازگشت به فهرست رویدادها</span>
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-extrabold text-slate-900">موقعیت روی نقشه قم</h3>
              <InteractiveQomMap
                places={nearbyPlaces.map((x) => x.place)}
                events={[event]}
                centerCoords={{ lat: event.lat, lng: event.lng, label: event.locationName }}
                radiusKm={2.5}
                onSelectPlace={(id) => navigateToPlace(id)}
                heightClass="h-[240px]"
              />
            </div>

            {otherEvents.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">سایر رویدادهای قم</h3>
                {otherEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => navigateToEvent(ev.id)}
                    className="w-full p-2.5 rounded-xl bg-slate-50 hover:bg-teal-50 border border-slate-100 text-right block"
                  >
                    <div className="text-xs font-bold text-slate-900">{ev.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{ev.dateLabel}</div>
                  </button>
                ))}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
};
