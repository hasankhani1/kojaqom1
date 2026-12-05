import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Car,
  Check,
  Clock,
  Compass,
  Copy,
  Download,
  Footprints,
  MapPin,
  Plus,
  Printer,
  Route as RouteIcon,
  Save,
  Share2,
  Trash2,
  Train,
  Users,
} from 'lucide-react';
import { LeafletMap, MapMarkerItem } from '../components/LeafletMap';
import { useApp } from '../context/AppContext';
import { apiFetch, PlaceSummary } from '../lib/api';
import { useSeoMeta } from '../lib/seo';

interface RouteMetrics {
  total_distance_km: number;
  travel_minutes: number;
  dwell_minutes: number;
  total_minutes: number;
}

interface RouteStopItem {
  id?: number;
  stop_order: number;
  place_id: number;
  place_slug: string;
  place_title: string;
  place_excerpt?: string;
  place_address?: string;
  lat: number;
  lng: number;
  cover_image?: string;
  content_layer?: string;
  kind_code?: string;
  kind_title_fa?: string;
  kind_color?: string;
  neighborhood_name?: string;
  duration_minutes: number;
  note_fa?: string;
  transit_note_fa?: string;
  note?: string;
}

interface RouteSummary {
  id: number;
  uuid: string;
  slug: string;
  title_fa: string;
  excerpt_fa: string;
  description_fa: string;
  transport_mode: 'walking' | 'car' | 'transit' | 'mixed';
  duration_minutes: number;
  best_season: string;
  audience: string;
  difficulty: string;
  cover_image: string;
  stops_count: number;
  stops_preview: Array<{
    stop_order: number;
    place_id: number;
    place_slug: string;
    place_title: string;
    kind_color: string;
  }>;
  metrics: RouteMetrics;
}

interface SavedTrip {
  id: number;
  uuid: string;
  share_code: string;
  title: string;
  persona: string;
  trip_date: string;
  transport_mode: 'walking' | 'car' | 'transit' | 'mixed';
  notes: string;
  is_public: boolean;
  created_at: string;
  stops: RouteStopItem[];
  metrics: RouteMetrics;
}

const TRANSPORT_LABELS: Record<string, string> = {
  walking: 'پیاده‌روی',
  car: 'خودرو شخصی',
  transit: 'حمل‌ونقل عمومی',
  mixed: 'ترکیبی (پیاده و خودرو)',
};

const AUDIENCE_LABELS: Record<string, string> = {
  all: 'همه مخاطبان',
  pilgrim: 'زائر',
  tourist: 'گردشگر',
  family: 'خانواده',
  student: 'دانشجو و طلبه',
  resident: 'ساکن قم',
};

function formatDurationFa(mins: number): string {
  if (!mins || mins < 60) return `${mins || 0} دقیقه`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h} ساعت و ${m} دقیقه` : `${h} ساعت`;
}

export function RoutesAndPlannerPage({ initialTab = 'routes' }: { initialTab?: 'routes' | 'planner' }) {
  const { slug, shareCode } = useParams<{ slug?: string; shareCode?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useApp();

  const [tab, setTab] = useState<'routes' | 'planner'>(shareCode ? 'planner' : initialTab);
  const [routes, setRoutes] = useState<RouteSummary[]>([]);
  const [loadingRoutes, setLoadingRoutes] = useState(true);
  const [audienceFilter, setAudienceFilter] = useState(searchParams.get('audience') || '');
  const [transportFilter, setTransportFilter] = useState(searchParams.get('transport_mode') || '');

  // Selected curated route detail
  const [activeRoute, setActiveRoute] = useState<{
    route: RouteSummary;
    stops: RouteStopItem[];
    metrics: RouteMetrics;
  } | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Interactive Trip Planner state
  const [tripTitle, setTripTitle] = useState('برنامه گردش یک‌روزه من در قم');
  const [tripPersona, setTripPersona] = useState<'pilgrim' | 'tourist' | 'resident' | 'student' | 'family'>('pilgrim');
  const [tripTransport, setTripTransport] = useState<'walking' | 'car' | 'transit' | 'mixed'>('walking');
  const [tripDate, setTripDate] = useState('');
  const [tripNotes, setTripNotes] = useState('');
  const [plannerStops, setPlannerStops] = useState<
    Array<{ place: PlaceSummary; duration_minutes: number; note: string }>
  >([]);
  const [placeSearch, setPlaceSearch] = useState('');
  const [placeCatalog, setPlaceCatalog] = useState<PlaceSummary[]>([]);
  const [savingTrip, setSavingTrip] = useState(false);
  const [savedTripResult, setSavedTripResult] = useState<SavedTrip | null>(null);
  const [sharedTripView, setSharedTripView] = useState<SavedTrip | null>(null);
  const [myTrips, setMyTrips] = useState<SavedTrip[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);
  const [plannerError, setPlannerError] = useState('');

  useSeoMeta({
    title: activeRoute
      ? `${activeRoute.route.title_fa} | مسیرهای گردش کجاقم`
      : sharedTripView
        ? `${sharedTripView.title} | برنامه‌ریز سفر کجاقم`
        : 'مسیرهای گردش و برنامه‌ریز سفر قم | کجاقم',
    description:
      'مسیرهای پیشنهادی زیارتی، تاریخی و خانوادگی شهر قم همراه با نقشه، زمان هر ایستگاه و برنامه‌ریز تعاملی سفر شخصی.',
    canonicalPath: slug ? `/routes/${slug}` : shareCode ? `/planner/${shareCode}` : '/routes',
  });

  // Load curated routes list
  useEffect(() => {
    let alive = true;
    setLoadingRoutes(true);
    const qs = new URLSearchParams();
    if (audienceFilter) qs.set('audience', audienceFilter);
    if (transportFilter) qs.set('transport_mode', transportFilter);
    apiFetch<{ items: RouteSummary[] }>(`/api/routes?${qs.toString()}`)
      .then((d) => {
        if (alive) setRoutes(d.items || []);
      })
      .catch(() => {
        if (alive) setRoutes([]);
      })
      .finally(() => {
        if (alive) setLoadingRoutes(false);
      });
    return () => {
      alive = false;
    };
  }, [audienceFilter, transportFilter]);

  // Load route detail if :slug present
  useEffect(() => {
    if (!slug) {
      setActiveRoute(null);
      return;
    }
    let alive = true;
    setTab('routes');
    setLoadingDetail(true);
    apiFetch<{ route: RouteSummary; stops: RouteStopItem[]; metrics: RouteMetrics }>(
      `/api/routes/${encodeURIComponent(slug)}`
    )
      .then((d) => {
        if (alive) setActiveRoute(d);
      })
      .catch(() => {
        if (alive) setActiveRoute(null);
      })
      .finally(() => {
        if (alive) setLoadingDetail(false);
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  // Load shared trip if :shareCode present
  useEffect(() => {
    if (!shareCode) {
      setSharedTripView(null);
      return;
    }
    let alive = true;
    setTab('planner');
    apiFetch<{ trip: SavedTrip }>(`/api/trips/${encodeURIComponent(shareCode)}`)
      .then((d) => {
        if (alive) setSharedTripView(d.trip);
      })
      .catch(() => {
        if (alive) setSharedTripView(null);
      });
    return () => {
      alive = false;
    };
  }, [shareCode]);

  // Load published physical places for planner picker
  useEffect(() => {
    if (tab !== 'planner') return;
    let alive = true;
    const qs = new URLSearchParams({ type: 'physical', limit: '30' });
    if (placeSearch.trim()) qs.set('q', placeSearch.trim());
    apiFetch<{ items: PlaceSummary[] }>(`/api/places?${qs.toString()}`)
      .then((d) => {
        if (alive) setPlaceCatalog(d.items || []);
      })
      .catch(() => {
        if (alive) setPlaceCatalog([]);
      });
    return () => {
      alive = false;
    };
  }, [tab, placeSearch]);

  // Hydrate any places queued via "افزودن به مسیر من" from PlaceDetailPage
  useEffect(() => {
    if (tab !== 'planner') return;
    try {
      const raw = localStorage.getItem('kq_planner_draft_stops');
      if (!raw) return;
      const queued = JSON.parse(raw) as PlaceSummary[];
      if (Array.isArray(queued) && queued.length > 0) {
        setPlannerStops((prev) => {
          const existingIds = new Set(prev.map((s) => s.place.id));
          const additions = queued
            .filter((p) => p && typeof p.id === 'number' && !existingIds.has(p.id))
            .map((p) => ({ place: p, duration_minutes: 45, note: '' }));
          return additions.length > 0 ? [...prev, ...additions] : prev;
        });
        localStorage.removeItem('kq_planner_draft_stops');
      }
    } catch {
      // ignore
    }
  }, [tab]);

  // Load signed-in user's saved trips
  useEffect(() => {
    if (!user || tab !== 'planner') return;
    apiFetch<{ items: SavedTrip[] }>('/api/trips/my')
      .then((d) => setMyTrips(d.items || []))
      .catch(() => {});
  }, [user, tab, savedTripResult]);

  const activeRouteMarkers: MapMarkerItem[] = useMemo(() => {
    const stops = activeRoute?.stops || [];
    return stops.map((s) => ({
      id: s.place_id,
      slug: s.place_slug,
      title: `${s.stop_order}. ${s.place_title}`,
      content_layer: s.content_layer,
      kind_code: s.kind_code,
      kind_title_fa: s.kind_title_fa,
      kind_color: s.kind_color || '#0F766E',
      neighborhood_name: s.neighborhood_name,
      address: s.place_address,
      lat: Number(s.lat),
      lng: Number(s.lng),
    }));
  }, [activeRoute]);

  const plannerMarkers: MapMarkerItem[] = useMemo(() => {
    const src = sharedTripView
      ? sharedTripView.stops.map((s) => ({
          id: s.place_id,
          slug: s.place_slug,
          title: `${s.stop_order}. ${s.place_title}`,
          kind_color: s.kind_color || '#0F766E',
          lat: Number(s.lat),
          lng: Number(s.lng),
        }))
      : plannerStops.map((s, idx) => ({
          id: s.place.id,
          slug: s.place.slug,
          title: `${idx + 1}. ${s.place.title}`,
          kind_color: s.place.kind_color || '#0F766E',
          lat: Number(s.place.lat),
          lng: Number(s.place.lng),
        }));
    return src.filter((m) => Number.isFinite(m.lat) && Number.isFinite(m.lng));
  }, [plannerStops, sharedTripView]);

  const plannerTotalMinutes = useMemo(
    () => plannerStops.reduce((sum, s) => sum + (s.duration_minutes || 45), 0),
    [plannerStops]
  );

  const addStopToPlanner = (place: PlaceSummary) => {
    if (plannerStops.some((s) => s.place.id === place.id)) return;
    setPlannerStops((prev) => [...prev, { place, duration_minutes: 45, note: '' }]);
  };

  const moveStop = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= plannerStops.length) return;
    setPlannerStops((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const cloneRouteToPlanner = () => {
    if (!activeRoute) return;
    setTripTitle(`برنامه شخصی بر اساس «${activeRoute.route.title_fa}»`);
    setTripTransport(activeRoute.route.transport_mode);
    setPlannerStops(
      activeRoute.stops.map((s) => ({
        place: {
          id: s.place_id,
          uuid: '',
          slug: s.place_slug,
          title: s.place_title,
          excerpt: s.place_excerpt || '',
          description: '',
          place_type: 'landmark',
          content_layer: (s.content_layer as 'knowledge' | 'commercial') || 'knowledge',
          kind_code: s.kind_code,
          kind_title_fa: s.kind_title_fa,
          kind_color: s.kind_color,
          category_id: 0,
          neighborhood_id: 0,
          neighborhood_name: s.neighborhood_name,
          address: s.place_address || '',
          phone: '',
          website: '',
          instagram: '',
          telegram: '',
          whatsapp: '',
          eitaa: '',
          delivery_scope: 'qom_only',
          has_physical_address: 1,
          lat: s.lat,
          lng: s.lng,
          price_level: 'free',
          working_hours: {},
          amenities: [],
          cover_image: s.cover_image || '',
          gallery: [],
          rating: 0,
          reviews_count: 0,
          is_featured: 0,
          is_promoted: 0,
          plan_type: 'free',
          effective_plan: 'free',
          blue_tick: false,
          gold_tick: false,
          views_count: 0,
          bookmarks_count: 0,
          is_open_now: true,
        },
        duration_minutes: s.duration_minutes || 45,
        note: s.note_fa || '',
      }))
    );
    setSharedTripView(null);
    setTab('planner');
    navigate('/routes');
  };

  const handleSaveTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlannerError('');
    if (plannerStops.length === 0) {
      setPlannerError('ابتدا حداقل یک مکان را از فهرست قم به برنامه سفر خود اضافه کنید.');
      return;
    }
    setSavingTrip(true);
    try {
      const res = await apiFetch<{ ok: boolean; trip: SavedTrip }>('/api/trips', {
        method: 'POST',
        body: JSON.stringify({
          title: tripTitle.trim(),
          persona: tripPersona,
          trip_date: tripDate.trim(),
          transport_mode: tripTransport,
          notes: tripNotes.trim(),
          is_public: true,
          stops: plannerStops.map((s) => ({
            place_id: s.place.id,
            duration_minutes: s.duration_minutes,
            note: s.note,
          })),
        }),
      });
      setSavedTripResult(res.trip);
    } catch (err) {
      setPlannerError(err instanceof Error ? err.message : 'خطا در ذخیره برنامه سفر.');
    } finally {
      setSavingTrip(false);
    }
  };

  const copyShareUrl = (code: string) => {
    const url = `${window.location.origin}/planner/${code}`;
    void navigator.clipboard?.writeText(url);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const downloadOfflineGuide = (
    guideTitle: string,
    transport: string,
    totalMins: number,
    distanceKm: number | null,
    stops: Array<{ order: number; title: string; address?: string; duration: number; note?: string }>
  ) => {
    const lines = [
      `کجاقم — راهنمای آفلاین مسیر گردش قم`,
      `====================================`,
      `عنوان: ${guideTitle}`,
      `شیوه حرکت: ${TRANSPORT_LABELS[transport] || transport}`,
      `زمان کل تخمینی: ${formatDurationFa(totalMins)}${distanceKm !== null ? ` · مسافت تقریبی: ${distanceKm} کیلومتر` : ''}`,
      ``,
      `ایستگاه‌های مسیر به ترتیب:`,
      ...stops.map(
        (st) =>
          `${st.order}. ${st.title} (${st.duration} دقیقه)${st.address ? `\n   آدرس: ${st.address}` : ''}${st.note ? `\n   نکته: ${st.note}` : ''}`
      ),
      ``,
      `تهیه‌شده در پلتفرم جامع شهر قم (کجاقم)`,
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kojaqom-route-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const deleteMyTrip = async (id: number) => {
    try {
      await apiFetch(`/api/trips/${id}`, { method: 'DELETE' });
      setMyTrips((prev) => prev.filter((t) => t.id !== id));
    } catch {
      // ignore
    }
  };

  return (
    <div className="bg-[#FBF9F5] min-h-screen py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Archival Editorial Header */}
        <header className="border-b border-stone-200 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold tracking-wide text-teal-800">لایه زندگی شهر قم</p>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
              مسیرهای گردش و برنامه‌ریز سفر
            </h1>
            <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
              مسیرهای پیاده‌روی زیارتی، تاریخی و خانوادگی با زمان‌بندی ایستگاه‌ها یا ساخت برنامهٔ سفر اختصاصی قابل اشتراک‌گذاری.
            </p>
          </div>
          <div className="inline-flex border border-stone-300 bg-white rounded-lg p-1 self-start">
            <button
              type="button"
              onClick={() => {
                setTab('routes');
                if (shareCode) navigate('/routes');
              }}
              className={`px-4 py-2 text-sm font-semibold rounded-md transition ${
                tab === 'routes' ? 'bg-teal-800 text-white' : 'text-slate-700 hover:bg-stone-100'
              }`}
            >
              مسیرهای پیشنهادی قم
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('planner');
                if (slug) navigate('/routes');
              }}
              className={`px-4 py-2 text-sm font-semibold rounded-md transition ${
                tab === 'planner' ? 'bg-teal-800 text-white' : 'text-slate-700 hover:bg-stone-100'
              }`}
            >
              برنامه‌ریز سفر شخصی
            </button>
          </div>
        </header>

        {/* ================= TAB 1: CURATED ROUTES ================= */}
        {tab === 'routes' && (
          <>
            {slug && (loadingDetail || activeRoute) ? (
              loadingDetail ? (
                <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-slate-500">
                  در حال بارگذاری جزئیات مسیر...
                </div>
              ) : activeRoute ? (
                <section className="space-y-8">
                  <div className="flex items-center justify-between flex-wrap gap-3 print:hidden">
                    <Link
                      to="/routes"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-800 hover:underline"
                    >
                      <ArrowRight className="w-4 h-4" />
                      بازگشت به فهرست مسیرها
                    </Link>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-slate-800 text-xs font-semibold transition"
                      >
                        <Printer className="w-4 h-4" />
                        چاپ مسیر
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadOfflineGuide(
                            activeRoute.route.title_fa,
                            activeRoute.route.transport_mode,
                            activeRoute.metrics.total_minutes || activeRoute.route.duration_minutes,
                            activeRoute.metrics.total_distance_km,
                            activeRoute.stops.map((s) => ({
                              order: s.stop_order,
                              title: s.place_title,
                              address: s.place_address,
                              duration: s.duration_minutes,
                              note: s.note_fa,
                            }))
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-slate-800 text-xs font-semibold transition"
                      >
                        <Download className="w-4 h-4" />
                        دانلود آفلاین
                      </button>
                      <button
                        type="button"
                        onClick={cloneRouteToPlanner}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-800 text-white text-sm font-semibold hover:bg-teal-900 transition"
                      >
                        <Compass className="w-4 h-4" />
                        سفارشی‌سازی در برنامه‌ریز شخصی
                      </button>
                    </div>
                  </div>

                  {/* Route Overview Banner */}
                  <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden grid lg:grid-cols-12">
                    <div className="lg:col-span-5 h-64 lg:h-auto">
                      <img
                        src={activeRoute.route.cover_image}
                        alt={activeRoute.route.title_fa}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="lg:col-span-7 p-6 sm:p-8 space-y-5">
                      <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-teal-800">
                        <span>{AUDIENCE_LABELS[activeRoute.route.audience] || 'همه مخاطبان'}</span>
                        <span>·</span>
                        <span>{TRANSPORT_LABELS[activeRoute.route.transport_mode]}</span>
                        <span>·</span>
                        <span>فصل مناسب: {activeRoute.route.best_season}</span>
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                        {activeRoute.route.title_fa}
                      </h2>
                      <p className="text-slate-600 leading-8 text-sm sm:text-base">
                        {activeRoute.route.description_fa || activeRoute.route.excerpt_fa}
                      </p>
                      <dl className="grid grid-cols-3 gap-4 pt-4 border-t border-stone-200">
                        <div>
                          <dt className="text-xs text-slate-500">تعداد ایستگاه</dt>
                          <dd className="text-lg font-bold text-slate-900 mt-0.5">
                            {activeRoute.stops.length} ایستگاه
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">زمان کل تخمینی</dt>
                          <dd className="text-lg font-bold text-slate-900 mt-0.5">
                            {formatDurationFa(activeRoute.metrics.total_minutes || activeRoute.route.duration_minutes)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">مسافت تقریبی</dt>
                          <dd className="text-lg font-bold text-slate-900 mt-0.5">
                            {activeRoute.metrics.total_distance_km} کیلومتر
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>

                  {/* Stops Timeline + Interactive Map */}
                  <div className="grid lg:grid-cols-12 gap-8 items-start">
                    <div className="lg:col-span-7 space-y-4">
                      <h3 className="text-lg font-bold text-slate-900">ایستگاه‌های مسیر به ترتیب</h3>
                      <ol className="space-y-4">
                        {activeRoute.stops.map((st) => (
                          <li
                            key={`${st.place_id}-${st.stop_order}`}
                            className="bg-white border border-stone-200 rounded-xl p-5 flex gap-4"
                          >
                            <div
                              className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-white font-bold text-sm"
                              style={{ backgroundColor: st.kind_color || '#0F766E' }}
                            >
                              {st.stop_order}
                            </div>
                            <div className="flex-1 space-y-2">
                              <div className="flex items-start justify-between gap-2 flex-wrap">
                                <div>
                                  <Link
                                    to={`/place/${st.place_slug}`}
                                    className="text-base font-bold text-slate-900 hover:text-teal-800"
                                  >
                                    {st.place_title}
                                  </Link>
                                  <p className="text-xs text-slate-500 mt-0.5">
                                    {st.kind_title_fa || 'مکان شهری'}
                                    {st.neighborhood_name ? ` · ${st.neighborhood_name}` : ''}
                                  </p>
                                </div>
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 bg-stone-100 px-2.5 py-1 rounded">
                                  <Clock className="w-3.5 h-3.5" />
                                  {st.duration_minutes} دقیقه توقف
                                </span>
                              </div>
                              {st.note_fa && <p className="text-sm text-slate-600 leading-7">{st.note_fa}</p>}
                              {st.transit_note_fa && (
                                <p className="text-xs text-teal-800 font-medium pt-1 border-t border-stone-100">
                                  دسترسی: {st.transit_note_fa}
                                </p>
                              )}
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="lg:col-span-5 space-y-3 lg:sticky lg:top-20">
                      <h3 className="text-lg font-bold text-slate-900">نقشه ایستگاه‌های مسیر</h3>
                      <div className="border border-stone-200 rounded-xl overflow-hidden bg-white">
                        <LeafletMap markers={activeRouteMarkers} heightClass="h-[420px]" zoom={13} />
                      </div>
                    </div>
                  </div>
                </section>
              ) : null
            ) : (
              <section className="space-y-6">
                {/* Clean Filter Bar */}
                <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2 text-sm">
                    <Users className="w-4 h-4 text-slate-500" />
                    <span className="font-semibold text-slate-700">مخاطب:</span>
                    <select
                      value={audienceFilter}
                      onChange={(e) => setAudienceFilter(e.target.value)}
                      className="border border-stone-300 rounded-lg px-3 py-1.5 text-sm bg-white"
                    >
                      <option value="">همه مخاطبان</option>
                      <option value="pilgrim">زائر</option>
                      <option value="tourist">گردشگر</option>
                      <option value="family">خانواده</option>
                      <option value="student">دانشجو و طلبه</option>
                      <option value="resident">ساکن قم</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <RouteIcon className="w-4 h-4 text-slate-500" />
                    <span className="font-semibold text-slate-700">نوع حرکت:</span>
                    <select
                      value={transportFilter}
                      onChange={(e) => setTransportFilter(e.target.value)}
                      className="border border-stone-300 rounded-lg px-3 py-1.5 text-sm bg-white"
                    >
                      <option value="">همه روش‌ها</option>
                      <option value="walking">پیاده‌روی</option>
                      <option value="car">خودرو شخصی</option>
                      <option value="transit">حمل‌ونقل عمومی</option>
                      <option value="mixed">ترکیبی</option>
                    </select>
                  </div>
                </div>

                {loadingRoutes ? (
                  <div className="text-center py-12 text-slate-500">در حال بارگذاری مسیرهای گردش قم...</div>
                ) : routes.length === 0 ? (
                  <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-slate-500">
                    مسیری با این فیلتر یافت نشد.
                  </div>
                ) : (
                  <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {routes.map((rt) => (
                      <article
                        key={rt.id}
                        className="bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col hover:border-teal-700 transition"
                      >
                        <div className="h-48 overflow-hidden relative">
                          <img
                            src={rt.cover_image}
                            alt={rt.title_fa}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                          <div className="absolute top-3 right-3 bg-slate-900/85 text-white text-xs font-semibold px-2.5 py-1 rounded">
                            {AUDIENCE_LABELS[rt.audience] || 'عمومی'}
                          </div>
                        </div>
                        <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                          <div className="space-y-2">
                            <div className="flex items-center gap-3 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                {rt.transport_mode === 'walking' ? (
                                  <Footprints className="w-3.5 h-3.5 text-teal-700" />
                                ) : rt.transport_mode === 'car' ? (
                                  <Car className="w-3.5 h-3.5 text-teal-700" />
                                ) : (
                                  <Train className="w-3.5 h-3.5 text-teal-700" />
                                )}
                                {TRANSPORT_LABELS[rt.transport_mode]}
                              </span>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5" />
                                {formatDurationFa(rt.metrics?.total_minutes || rt.duration_minutes)}
                              </span>
                            </div>
                            <h2 className="text-lg font-extrabold text-slate-900 leading-snug">
                              <Link to={`/routes/${rt.slug}`} className="hover:text-teal-800">
                                {rt.title_fa}
                              </Link>
                            </h2>
                            <p className="text-sm text-slate-600 line-clamp-2 leading-6">{rt.excerpt_fa}</p>

                            {rt.stops_preview.length > 0 && (
                              <ol className="pt-2 space-y-1 text-xs text-slate-600 border-t border-stone-100">
                                {rt.stops_preview.map((sp) => (
                                  <li key={sp.place_id} className="flex items-center gap-2">
                                    <span
                                      className="w-4 h-4 rounded-full text-[10px] font-bold text-white flex items-center justify-center shrink-0"
                                      style={{ backgroundColor: sp.kind_color || '#0F766E' }}
                                    >
                                      {sp.stop_order}
                                    </span>
                                    <span className="truncate">{sp.place_title}</span>
                                  </li>
                                ))}
                              </ol>
                            )}
                          </div>

                          <Link
                            to={`/routes/${rt.slug}`}
                            className="inline-flex items-center justify-center w-full py-2.5 rounded-lg bg-stone-100 text-slate-900 text-sm font-bold hover:bg-teal-800 hover:text-white transition"
                          >
                            مشاهده نقشه و جزئیات ایستگاه‌ها
                          </Link>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {/* ================= TAB 2: INTERACTIVE TRIP PLANNER ================= */}
        {tab === 'planner' && (
          <section className="space-y-8">
            {sharedTripView ? (
              <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4">
                  <div>
                    <p className="text-xs font-semibold text-teal-800">برنامه سفر اشتراک‌گذاری‌شده</p>
                    <h2 className="text-2xl font-extrabold text-slate-900 mt-1">{sharedTripView.title}</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      مخاطب: {AUDIENCE_LABELS[sharedTripView.persona] || sharedTripView.persona} ·{' '}
                      {TRANSPORT_LABELS[sharedTripView.transport_mode]} · زمان کل:{' '}
                      {formatDurationFa(sharedTripView.metrics.total_minutes)} ({sharedTripView.metrics.total_distance_km} کیلومتر)
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 print:hidden">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 text-xs font-semibold hover:bg-stone-100"
                    >
                      <Printer className="w-4 h-4" />
                      چاپ
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadOfflineGuide(
                          sharedTripView.title,
                          sharedTripView.transport_mode,
                          sharedTripView.metrics.total_minutes,
                          sharedTripView.metrics.total_distance_km,
                          sharedTripView.stops.map((s) => ({
                            order: s.stop_order,
                            title: s.place_title,
                            address: s.place_address,
                            duration: s.duration_minutes,
                            note: s.note,
                          }))
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 text-xs font-semibold hover:bg-stone-100"
                    >
                      <Download className="w-4 h-4" />
                      دانلود آفلاین
                    </button>
                    <button
                      type="button"
                      onClick={() => copyShareUrl(sharedTripView.share_code)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 text-sm font-semibold hover:bg-stone-100"
                    >
                      {copiedCode ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                      {copiedCode ? 'لینک کپی شد' : 'کپی لینک اشتراک'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSharedTripView(null);
                        navigate('/routes');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-teal-800 text-white text-sm font-semibold hover:bg-teal-900"
                    >
                      ساخت برنامه جدید
                    </button>
                  </div>
                </div>

                {sharedTripView.notes && (
                  <p className="text-sm text-slate-700 bg-stone-50 border border-stone-200 rounded-lg p-4">
                    {sharedTripView.notes}
                  </p>
                )}

                <div className="grid lg:grid-cols-12 gap-6">
                  <ol className="lg:col-span-6 space-y-3">
                    {sharedTripView.stops.map((st) => (
                      <li
                        key={`${st.place_id}-${st.stop_order}`}
                        className="border border-stone-200 rounded-xl p-4 flex items-start gap-3"
                      >
                        <span
                          className="w-7 h-7 rounded-full text-xs font-bold text-white flex items-center justify-center shrink-0"
                          style={{ backgroundColor: st.kind_color || '#0F766E' }}
                        >
                          {st.stop_order}
                        </span>
                        <div className="flex-1">
                          <Link
                            to={`/place/${st.place_slug}`}
                            className="font-bold text-slate-900 hover:text-teal-800 text-sm"
                          >
                            {st.place_title}
                          </Link>
                          <p className="text-xs text-slate-500 mt-0.5">
                            مدت توقف: {st.duration_minutes} دقیقه
                            {st.neighborhood_name ? ` · ${st.neighborhood_name}` : ''}
                          </p>
                          {st.note && <p className="text-xs text-slate-600 mt-1">{st.note}</p>}
                        </div>
                      </li>
                    ))}
                  </ol>
                  <div className="lg:col-span-6 border border-stone-200 rounded-xl overflow-hidden">
                    <LeafletMap markers={plannerMarkers} heightClass="h-[360px]" zoom={13} />
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid lg:grid-cols-12 gap-8 items-start">
                {/* Left: Place Picker Catalog */}
                <div className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
                  <h2 className="text-base font-extrabold text-slate-900">۱. انتخاب مکان‌ها از شهر قم</h2>
                  <input
                    type="text"
                    value={placeSearch}
                    onChange={(e) => setPlaceSearch(e.target.value)}
                    placeholder="جست‌وجوی حرم، تیمچه، رستوران، سوغات..."
                    className="w-full border border-stone-300 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-teal-700"
                  />
                  <div className="max-h-[420px] overflow-y-auto divide-y divide-stone-100">
                    {placeCatalog.map((pl) => {
                      const added = plannerStops.some((s) => s.place.id === pl.id);
                      return (
                        <div key={pl.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">{pl.title}</p>
                            <p className="text-xs text-slate-500 truncate">
                              {pl.kind_title_fa || pl.category_name}
                              {pl.neighborhood_name ? ` · ${pl.neighborhood_name}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={added}
                            onClick={() => addStopToPlanner(pl)}
                            className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                              added
                                ? 'bg-emerald-50 text-emerald-700 cursor-default'
                                : 'bg-stone-100 text-slate-800 hover:bg-teal-800 hover:text-white'
                            }`}
                          >
                            {added ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                            {added ? 'افزوده شد' : 'افزودن'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right: Active Itinerary Builder + Save */}
                <form onSubmit={handleSaveTrip} className="lg:col-span-7 space-y-5">
                  <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
                    <h2 className="text-base font-extrabold text-slate-900">۲. تنظیم برنامه و چیدمان ایستگاه‌ها</h2>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">عنوان برنامه سفر</label>
                        <input
                          type="text"
                          required
                          value={tripTitle}
                          onChange={(e) => setTripTitle(e.target.value)}
                          className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">تاریخ پیشنهادی (اختیاری)</label>
                        <input
                          type="text"
                          placeholder="مثلاً ۱۵ فروردین"
                          value={tripDate}
                          onChange={(e) => setTripDate(e.target.value)}
                          className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">نوع سفر</label>
                        <select
                          value={tripPersona}
                          onChange={(e) => setTripPersona(e.target.value as typeof tripPersona)}
                          className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm bg-white"
                        >
                          <option value="pilgrim">زائر</option>
                          <option value="tourist">گردشگر</option>
                          <option value="family">خانواده</option>
                          <option value="student">دانشجو و طلبه</option>
                          <option value="resident">ساکن قم</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">وسیله حرکت</label>
                        <select
                          value={tripTransport}
                          onChange={(e) => setTripTransport(e.target.value as typeof tripTransport)}
                          className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm bg-white"
                        >
                          <option value="walking">پیاده‌روی</option>
                          <option value="car">خودرو شخصی</option>
                          <option value="transit">حمل‌ونقل عمومی</option>
                          <option value="mixed">ترکیبی</option>
                        </select>
                      </div>
                    </div>

                    {/* Stops list */}
                    {plannerStops.length === 0 ? (
                      <div className="border border-dashed border-stone-300 rounded-xl p-6 text-center text-sm text-slate-500">
                        هنوز ایستگاهی انتخاب نکرده‌اید. از ستون کناری مکان‌ها را اضافه کنید.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-xs text-slate-600">
                          <span>تعداد ایستگاه: {plannerStops.length}</span>
                          <span>مجموع زمان توقف: {formatDurationFa(plannerTotalMinutes)}</span>
                        </div>
                        {plannerStops.map((st, idx) => (
                          <div
                            key={st.place.id}
                            className="border border-stone-200 rounded-xl p-3.5 bg-stone-50/70 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-6 h-6 rounded-full bg-teal-800 text-white text-xs font-bold flex items-center justify-center shrink-0">
                                  {idx + 1}
                                </span>
                                <span className="font-bold text-sm text-slate-900 truncate">{st.place.title}</span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => moveStop(idx, -1)}
                                  disabled={idx === 0}
                                  className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                                  aria-label="بالا"
                                >
                                  <ArrowUp className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveStop(idx, 1)}
                                  disabled={idx === plannerStops.length - 1}
                                  className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                                  aria-label="پایین"
                                >
                                  <ArrowDown className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPlannerStops((prev) => prev.filter((item) => item.place.id !== st.place.id))
                                  }
                                  className="p-1 text-rose-600 hover:text-rose-800"
                                  aria-label="حذف"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                            <div className="grid sm:grid-cols-3 gap-2">
                              <input
                                type="number"
                                min={15}
                                max={360}
                                step={15}
                                value={st.duration_minutes}
                                onChange={(e) => {
                                  const v = Math.max(15, Number(e.target.value) || 45);
                                  setPlannerStops((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, duration_minutes: v } : item))
                                  );
                                }}
                                className="border border-stone-300 rounded px-2.5 py-1 text-xs bg-white"
                                placeholder="دقیقه توقف"
                              />
                              <input
                                type="text"
                                value={st.note}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  setPlannerStops((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, note: v } : item))
                                  );
                                }}
                                className="sm:col-span-2 border border-stone-300 rounded px-2.5 py-1 text-xs bg-white"
                                placeholder="یادداشت شخصی برای این ایستگاه..."
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">یادداشت کلی سفر (اختیاری)</label>
                      <textarea
                        rows={2}
                        value={tripNotes}
                        onChange={(e) => setTripNotes(e.target.value)}
                        placeholder="مثلاً: حرکت از صبح زود، پارکینگ اطراف میدان آستانه..."
                        className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
                      />
                    </div>

                    {plannerError && (
                      <div className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2">
                        {plannerError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={savingTrip || plannerStops.length === 0}
                      className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-lg bg-teal-800 text-white text-sm font-bold hover:bg-teal-900 disabled:opacity-50 transition"
                    >
                      <Save className="w-4 h-4" />
                      {savingTrip ? 'در حال ذخیره...' : 'ذخیره برنامه و دریافت لینک اشتراک‌گذاری'}
                    </button>

                    {savedTripResult && (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2">
                        <p className="text-sm font-bold text-emerald-900">
                          برنامه سفر با موفقیت ذخیره شد!
                        </p>
                        <p className="text-xs text-emerald-800">
                          مسافت تخمینی: {savedTripResult.metrics.total_distance_km} کیلومتر · زمان کل:{' '}
                          {formatDurationFa(savedTripResult.metrics.total_minutes)}
                        </p>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => copyShareUrl(savedTripResult.share_code)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            {copiedCode ? 'لینک کپی شد!' : 'کپی لینک اشتراک‌گذاری'}
                          </button>
                          <Link
                            to={`/planner/${savedTripResult.share_code}`}
                            className="text-xs font-bold text-emerald-800 underline"
                          >
                            مشاهده صفحه عمومی سفر
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>

                  {plannerMarkers.length > 0 && (
                    <div className="border border-stone-200 rounded-2xl overflow-hidden bg-white">
                      <LeafletMap markers={plannerMarkers} heightClass="h-[300px]" zoom={13} />
                    </div>
                  )}

                  {user && myTrips.length > 0 && (
                    <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
                      <h3 className="text-sm font-extrabold text-slate-900">برنامه‌های سفر ذخیره‌شده من</h3>
                      <div className="divide-y divide-stone-100">
                        {myTrips.map((tr) => (
                          <div key={tr.id} className="py-2.5 flex items-center justify-between gap-3">
                            <div>
                              <Link
                                to={`/planner/${tr.share_code}`}
                                className="text-sm font-bold text-teal-800 hover:underline"
                              >
                                {tr.title}
                              </Link>
                              <p className="text-xs text-slate-500">
                                {tr.stops.length} ایستگاه · {formatDurationFa(tr.metrics.total_minutes)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => deleteMyTrip(tr.id)}
                              className="text-xs text-rose-600 hover:underline"
                            >
                              حذف
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </form>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
