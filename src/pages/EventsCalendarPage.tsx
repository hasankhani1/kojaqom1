import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Calendar, CalendarPlus, Clock, MapPin, Search, Sparkles, Ticket } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useSeoMeta } from '../lib/seo';

interface EventOccurrence {
  id: number;
  start_at_utc: string;
  end_at_utc: string | null;
  jalali_label: string;
  hijri_label: string;
  venue_note: string;
  status: string;
}

interface CalendarEvent {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  description: string;
  event_date: string;
  location: string;
  cover_image: string;
  event_type: 'religious' | 'cultural' | 'national' | 'commercial';
  calendar_system: 'jalali' | 'hijri' | 'gregorian';
  jalali_date: string;
  hijri_date: string;
  gregorian_date: string;
  occasion_title: string;
  ticket_info: string;
  is_free: boolean;
  place_slug?: string | null;
  place_title?: string | null;
  lat: number;
  lng: number;
  occurrences: EventOccurrence[];
}

const EVENT_TYPE_TABS: Array<{ key: string; label: string }> = [
  { key: '', label: 'همه رویدادها' },
  { key: 'religious', label: 'مذهبی و زیارتی' },
  { key: 'cultural', label: 'فرهنگی و هنری' },
  { key: 'national', label: 'ملی و شهری' },
  { key: 'commercial', label: 'نمایشگاهی و تجاری' },
];

const EVENT_TYPE_LABEL: Record<string, string> = {
  religious: 'آیین مذهبی',
  cultural: 'رویداد فرهنگی',
  national: 'مناسبت ملی',
  commercial: 'رویداد تجاری',
};

export function EventsCalendarPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [activeEvent, setActiveEvent] = useState<CalendarEvent | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [today, setToday] = useState<{ jalali: string; hijri: string; gregorian: string } | null>(null);
  const [eventType, setEventType] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const eventJsonLd = useMemo(() => {
    if (!activeEvent) return null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://kojaqom.ir';
    return {
      '@context': 'https://schema.org',
      '@type': 'Event',
      name: activeEvent.title,
      description: activeEvent.description || activeEvent.excerpt,
      startDate: activeEvent.occurrences?.[0]?.start_at_utc || activeEvent.event_date,
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      eventStatus: 'https://schema.org/EventScheduled',
      location: {
        '@type': 'Place',
        name: activeEvent.location,
        address: {
          '@type': 'PostalAddress',
          addressLocality: 'قم',
          addressCountry: 'IR',
        },
      },
      image: activeEvent.cover_image?.startsWith('http')
        ? activeEvent.cover_image
        : `${origin}${activeEvent.cover_image}`,
      isAccessibleForFree: activeEvent.is_free,
      url: `${origin}/events/${activeEvent.slug}`,
    };
  }, [activeEvent]);

  useSeoMeta({
    title: activeEvent
      ? `${activeEvent.title} | تقویم رویدادهای قم`
      : 'تقویم رویدادها و مناسبت‌های قم (شمسی، قمری و میلادی) | کجاقم',
    description:
      activeEvent?.excerpt ||
      'تقویم جامع رویدادهای مذهبی، فرهنگی، هنری و نمایشگاهی شهر قم با نمایش هم‌زمان تاریخ شمسی، قمری و میلادی.',
    canonicalPath: slug ? `/events/${slug}` : '/events',
    ogImage: activeEvent?.cover_image || undefined,
    jsonLd: eventJsonLd,
  });

  // Load single event detail when /events/:slug is visited
  useEffect(() => {
    if (!slug) {
      setActiveEvent(null);
      return;
    }
    let alive = true;
    setLoadingDetail(true);
    apiFetch<{ event: CalendarEvent }>(`/api/events/${encodeURIComponent(slug)}`)
      .then((d) => {
        if (alive) setActiveEvent(d.event || null);
      })
      .catch(() => {
        if (alive) setActiveEvent(null);
      })
      .finally(() => {
        if (alive) setLoadingDetail(false);
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const qs = new URLSearchParams();
    if (eventType) qs.set('event_type', eventType);
    if (query.trim()) qs.set('q', query.trim());

    apiFetch<{ today: { jalali: string; hijri: string; gregorian: string }; items: CalendarEvent[] }>(
      `/api/events/calendar?${qs.toString()}`
    )
      .then((d) => {
        if (!alive) return;
        setToday(d.today);
        setEvents(d.items || []);
      })
      .catch(() => {
        if (alive) setEvents([]);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [eventType, query]);

  if (slug) {
    return (
      <div className="bg-[#FBF9F5] min-h-screen py-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <Link to="/events" className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-800 hover:underline">
              <ArrowRight className="w-4 h-4" />
              بازگشت به تقویم رویدادهای قم
            </Link>
          </div>

          {loadingDetail ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center text-slate-500">
              در حال بارگذاری جزئیات رویداد...
            </div>
          ) : !activeEvent ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-3">
              <h1 className="text-xl font-bold text-slate-900">رویداد مورد نظر یافت نشد</h1>
              <Link to="/events" className="inline-block px-5 py-2 bg-teal-800 text-white text-sm font-semibold rounded-lg">
                مشاهده همه رویدادها
              </Link>
            </div>
          ) : (
            <article className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
              <div className="h-64 sm:h-80 relative bg-stone-100">
                <img src={activeEvent.cover_image} alt={activeEvent.title} className="w-full h-full object-cover" />
                <div className="absolute top-4 right-4 bg-slate-900/85 text-white text-xs font-semibold px-3 py-1.5 rounded-lg">
                  {EVENT_TYPE_LABEL[activeEvent.event_type] || 'رویداد شهری'}
                </div>
              </div>
              <div className="p-6 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-teal-800 bg-teal-50/70 border border-teal-100 rounded-lg px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span>شمسی: {activeEvent.jalali_date}</span>
                    {activeEvent.hijri_date && <span>قمری: {activeEvent.hijri_date}</span>}
                    <span dir="ltr" className="text-slate-600 font-normal">
                      {activeEvent.gregorian_date}
                    </span>
                  </div>
                  <a
                    href={`/api/events/${encodeURIComponent(activeEvent.slug)}/ics`}
                    download={`kojaqom-${activeEvent.slug}.ics`}
                    title="افزودن به تقویم (.ics)"
                    aria-label="افزودن به تقویم (.ics)"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white hover:bg-teal-100 border border-teal-200 text-base leading-none transition shrink-0"
                  >
                    📅
                  </a>
                </div>

                <div className="space-y-2">
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">{activeEvent.title}</h1>
                  {activeEvent.occasion_title && (
                    <p className="text-xs font-semibold text-amber-800 inline-flex items-center gap-1">
                      <Sparkles className="w-4 h-4" />
                      مناسبت: {activeEvent.occasion_title}
                    </p>
                  )}
                </div>

                <p className="text-sm sm:text-base text-slate-700 leading-8 whitespace-pre-line">
                  {activeEvent.description || activeEvent.excerpt}
                </p>

                {activeEvent.occurrences.length > 0 && (
                  <div className="pt-4 border-t border-stone-100 space-y-2">
                    <h2 className="text-sm font-bold text-slate-900">زمان‌بندی دقیق برگزاری</h2>
                    <div className="space-y-2">
                      {activeEvent.occurrences.map((oc) => (
                        <div key={oc.id} className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold">
                            <Clock className="w-3.5 h-3.5 text-teal-700" />
                            {oc.jalali_label || activeEvent.jalali_date}
                            {oc.hijri_label && <span className="text-slate-500 font-normal">({oc.hijri_label})</span>}
                          </span>
                          {oc.venue_note && <span className="text-slate-600">{oc.venue_note}</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-4 border-t border-stone-200 flex flex-wrap items-center justify-between gap-4 text-sm">
                  <div className="flex flex-wrap items-center gap-5 text-slate-700">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-teal-700" />
                      {activeEvent.location}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <Ticket className="w-4 h-4 text-teal-700" />
                      {activeEvent.ticket_info || (activeEvent.is_free ? 'ورود رایگان' : 'نیازمند بلیت')}
                    </span>
                  </div>
                  {activeEvent.place_slug && (
                    <Link
                      to={`/place/${activeEvent.place_slug}`}
                      className="px-4 py-2 rounded-lg bg-stone-100 hover:bg-teal-800 hover:text-white text-slate-900 text-xs font-bold transition"
                    >
                      مشاهده صفحه مکان میزبان ({activeEvent.place_title || activeEvent.location})
                    </Link>
                  )}
                </div>
              </div>
            </article>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#FBF9F5] min-h-screen py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Multi-Calendar Header */}
        <header className="border-b border-stone-200 pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-teal-800">تقویم فرهنگی و مذهبی شهر قم</p>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
              رویدادها و مناسبت‌های پیش‌رو
            </h1>
            <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
              برنامه‌های مذهبی، جشنواره‌های صنایع‌دستی، شب‌های فرهنگی و رویدادهای شهری قم با تقویم سه‌گانهٔ شمسی، هجری قمری و میلادی و امکان ذخیره در تقویم شخصی.
            </p>
          </div>
          {today && (
            <div className="bg-white border border-stone-200 rounded-xl px-5 py-3.5 text-xs space-y-1 shrink-0">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-teal-700" />
                امروز در قم: {today.jalali}
              </div>
              <div className="text-slate-600 flex items-center gap-3">
                <span>قمری: {today.hijri}</span>
                <span>·</span>
                <span dir="ltr">{today.gregorian}</span>
              </div>
            </div>
          )}
        </header>

        {/* Filter Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {EVENT_TYPE_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setEventType(t.key)}
                className={`px-3.5 py-2 rounded-lg text-sm font-semibold border transition ${
                  eventType === t.key
                    ? 'bg-teal-800 text-white border-teal-800'
                    : 'bg-white text-slate-700 border-stone-200 hover:border-teal-700'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جست‌وجوی رویداد یا مکان..."
              className="w-full bg-white border border-stone-300 rounded-lg pr-9 pl-3 py-2 text-sm focus:outline-none focus:border-teal-700"
            />
          </div>
        </div>

        {/* Events List */}
        {loading ? (
          <div className="text-center py-12 text-slate-500">در حال بارگذاری تقویم رویدادها...</div>
        ) : events.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-slate-500">
            رویدادی با فیلتر انتخاب‌شده یافت نشد.
          </div>
        ) : (
          <div className="space-y-5">
            {events.map((ev) => (
              <article
                key={ev.id}
                className="bg-white border border-stone-200 rounded-2xl overflow-hidden grid md:grid-cols-12 hover:border-teal-700 transition"
              >
                <div className="md:col-span-4 h-52 md:h-auto relative">
                  <img
                    src={ev.cover_image}
                    alt={ev.title}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <div className="absolute top-3 right-3 bg-slate-900/85 text-white text-xs font-semibold px-2.5 py-1 rounded">
                    {EVENT_TYPE_LABEL[ev.event_type] || 'رویداد شهری'}
                  </div>
                </div>

                <div className="md:col-span-8 p-6 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    {/* Triple Calendar Strip */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-teal-800 bg-teal-50/70 border border-teal-100 rounded-lg px-3 py-2">
                      <span>شمسی: {ev.jalali_date}</span>
                      {ev.hijri_date && <span>قمری: {ev.hijri_date}</span>}
                      <span dir="ltr" className="text-slate-600 font-normal">
                        {ev.gregorian_date}
                      </span>
                    </div>

                    <h2 className="text-xl font-extrabold text-slate-900">
                      <Link to={`/events/${ev.slug}`} className="hover:text-teal-800">
                        {ev.title}
                      </Link>
                    </h2>
                    {ev.occasion_title && (
                      <p className="text-xs font-semibold text-amber-800 inline-flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" />
                        مناسبت: {ev.occasion_title}
                      </p>
                    )}
                    <p className="text-sm text-slate-600 leading-7">{ev.description || ev.excerpt}</p>

                    {ev.occurrences.length > 0 && (
                      <div className="pt-2 border-t border-stone-100 space-y-1.5">
                        <p className="text-xs font-bold text-slate-700">زمان‌بندی برگزاری:</p>
                        {ev.occurrences.map((oc) => (
                          <div key={oc.id} className="text-xs text-slate-600 flex items-center gap-2">
                            <Clock className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                            <span>{oc.jalali_label || ev.jalali_date}</span>
                            {oc.hijri_label && <span className="text-slate-400">({oc.hijri_label})</span>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-stone-100 text-xs">
                    <div className="flex flex-wrap items-center gap-4 text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-teal-700" />
                        {ev.location}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                        <Ticket className="w-3.5 h-3.5 text-teal-700" />
                        {ev.ticket_info || (ev.is_free ? 'ورود رایگان' : 'نیازمند بلیت')}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <a
                        href={`/api/events/${encodeURIComponent(ev.slug)}/ics`}
                        download={`kojaqom-${ev.slug}.ics`}
                        className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-teal-800"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                        افزودن به تقویم
                      </a>
                      <Link to={`/events/${ev.slug}`} className="font-bold text-teal-800 hover:underline">
                        جزئیات رویداد
                      </Link>
                      {ev.place_slug && (
                        <Link
                          to={`/place/${ev.place_slug}`}
                          className="font-semibold text-slate-600 hover:text-teal-800 hover:underline"
                        >
                          مکان میزبان ←
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
