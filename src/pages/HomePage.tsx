import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Check,
  Clock,
  Compass,
  Copy,
  Edit3,
  GraduationCap,
  Home as HomeIcon,
  Landmark,
  MapPin,
  Search,
  ShieldCheck,
  ShoppingBag,
  Trees,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useLocale } from '../i18n';
import { apiFetch, faDate, faNum, labelOf, PlaceSummary } from '../lib/api';
import { useSeoMeta } from '../lib/seo';
import { PlaceCard } from '../components/PlaceCard';

interface OfferItem {
  id: number;
  place_id: number;
  place_title: string;
  place_slug: string;
  title: string;
  discount_label: string;
  coupon_code: string;
  offer_scope: string;
  expires_at: string;
}

interface CollectionItem {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  cover_image: string;
  places: PlaceSummary[];
}

interface EventItem {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  event_date: string;
  location: string;
  related_place_slug?: string | null;
}

interface SuggestPayload {
  query: string;
  suggestions: {
    places: Array<{
      id: number;
      slug: string;
      title: string;
      content_layer: string;
      kind_title_fa?: string;
      neighborhood_name?: string;
    }>;
    neighborhoods: Array<{ id: number; slug: string; name: string }>;
    kinds: Array<{ id: number; code: string; layer: string; title_fa: string }>;
    persons: Array<{ id: number; slug: string; full_name_fa: string; era: string }>;
    glossary: Array<{ id: number; slug: string; term_fa: string }>;
  };
}

type PersonaKey = 'pilgrim' | 'tourist' | 'resident' | 'student' | 'family';

const DEFAULT_SECTION_ORDER = [
  'knowledge',
  'time_budget',
  'events',
  'neighborhoods',
  'commercial',
  'offers',
  'magazine',
  'participate',
];

const PERSONAS: Array<{
  key: PersonaKey;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  quickLinks: Array<{ label: string; to: string }>;
}> = [
  {
    key: 'pilgrim',
    label: 'زائر',
    subtitle: 'زیارت، آداب حرم مطهر، اقامتگاه نزدیک و سوغات اصیل قم',
    icon: Landmark,
    quickLinks: [
      { label: 'اماکن مذهبی و آداب زیارت', to: '/explore/religious' },
      { label: 'هتل‌ها و اقامتگاه‌ها', to: '/explore/hospitality' },
      { label: 'سوهان و سوغات اصیل', to: '/explore/shopping' },
    ],
  },
  {
    key: 'tourist',
    label: 'گردشگر',
    subtitle: 'بناهای تاریخی، تیمچه بازار، موزه‌ها، کاروانسراها و نقشه گشت',
    icon: Compass,
    quickLinks: [
      { label: 'میراث و بناهای تاریخی', to: '/explore/historic' },
      { label: 'موزه‌ها و فضاهای فرهنگی', to: '/explore/cultural' },
      { label: 'نقشه لایه‌ای قم', to: '/map' },
    ],
  },
  {
    key: 'resident',
    label: 'ساکن قم',
    subtitle: 'خدمات شهری، بهترین کافه‌ها، تخفیف‌های فعال و کسب‌وکارهای آنلاین',
    icon: HomeIcon,
    quickLinks: [
      { label: 'کسب‌وکارهای آنلاین قم', to: '/online' },
      { label: 'تخفیف‌های فعال امروز', to: '/offers' },
      { label: 'خدمات و اصناف محله‌ها', to: '/places?layer=commercial' },
    ],
  },
  {
    key: 'student',
    label: 'دانشجو و طلبه',
    subtitle: 'حوزه‌های علمیه، دانشگاه‌ها، کتابخانه‌ها و فضاهای مطالعه',
    icon: GraduationCap,
    quickLinks: [
      { label: 'مراکز علمی و حوزوی', to: '/explore/education' },
      { label: 'کتابخانه‌ها و فرهنگسراها', to: '/explore/cultural' },
      { label: 'کافه‌ها و رستوران‌های اقتصادی', to: '/explore/hospitality' },
    ],
  },
  {
    key: 'family',
    label: 'خانواده',
    subtitle: 'بوستان‌ها، فضاهای مناسب کودک و سالمند، رستوران‌های خانوادگی',
    icon: Users,
    quickLinks: [
      { label: 'بوستان‌ها و طبیعت قم', to: '/explore/nature' },
      { label: 'رستوران‌ها و پذیرایی', to: '/explore/hospitality' },
      { label: 'مسیرهای گردش خانوادگی', to: '/routes' },
    ],
  },
];

const HERO_QUICK_ENTRIES = [
  { label: 'زیارت و اماکن مقدس', to: '/explore/religious', icon: Landmark },
  { label: 'تاریخ و فرهنگ', to: '/explore/historic', icon: BookOpen },
  { label: 'طبیعت و بوستان', to: '/explore/nature', icon: Trees },
  { label: 'خدمات و خرید', to: '/places?layer=commercial', icon: ShoppingBag },
];

const TIME_BUDGET_PLANS = [
  {
    duration: '۱ تا ۲ ساعت',
    title: 'گشت کوتاه اطراف حرم مطهر',
    desc: 'زیارت حرم حضرت معصومه (س)، میدان آستانه و بازار قدیم قم با پیاده‌روی کوتاه.',
    to: '/routes?audience=pilgrim',
    cta: 'مشاهده مسیر کوتاه',
  },
  {
    duration: 'نیم‌روز (۴ ساعت)',
    title: 'مسیر تاریخ، تیمچه و سوغات',
    desc: 'بازدید از تیمچه بزرگ بازار، مسجد جامع، خانه تاریخی زند و خرید سوهان اصیل.',
    to: '/routes?audience=tourist',
    cta: 'مسیر نیم‌روزه قم',
  },
  {
    duration: 'یک روز کامل',
    title: 'ساخت برنامه سفر شخصی قم',
    desc: 'ایستگاه‌های دلخواه خود را از نقشه بچینید، زمان توقف را تنظیم و لینک سفر را ذخیره کنید.',
    to: '/planner',
    cta: 'ورود به برنامه‌ریز سفر',
  },
];

export function HomePage() {
  const { bootstrap } = useApp();
  const { locale } = useLocale();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [searchScope, setSearchScope] = useState<'all' | 'knowledge' | 'commercial' | 'online'>('all');
  const [suggest, setSuggest] = useState<SuggestPayload['suggestions'] | null>(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const searchBoxRef = useRef<HTMLFormElement | null>(null);

  const [persona, setPersona] = useState<PersonaKey>('pilgrim');
  const [personaPlaces, setPersonaPlaces] = useState<PlaceSummary[]>([]);
  const [knowledgePlaces, setKnowledgePlaces] = useState<PlaceSummary[]>([]);
  const [commercialPlaces, setCommercialPlaces] = useState<PlaceSummary[]>([]);
  const [onlinePlaces, setOnlinePlaces] = useState<PlaceSummary[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [offers, setOffers] = useState<OfferItem[]>([]);
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const s = bootstrap?.settings;
  const stats = bootstrap?.stats;
  const activePersona = PERSONAS.find((p) => p.key === persona) || PERSONAS[0];
  const sectionOrder =
    s?.homepage_section_order && s.homepage_section_order.length > 0
      ? s.homepage_section_order
      : DEFAULT_SECTION_ORDER;

  useSeoMeta({
    title: s?.site_title ? `${s.site_title} | پلتفرم جامع شهر قم` : 'کجاقم | پلتفرم جامع شهر قم',
    description:
      s?.site_description ||
      'مرجع دانش شهر قم (اماکن مذهبی، تاریخی و فرهنگی)، بستر خدمات و کسب‌وکارهای حضوری و آنلاین، و زندگی فرهنگی شهر قم.',
    canonicalPath: '/',
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: s?.site_title || 'کجاقم',
      url: typeof window !== 'undefined' ? window.location.origin : 'https://kojaqom.ir',
      inLanguage: locale,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${typeof window !== 'undefined' ? window.location.origin : 'https://kojaqom.ir'}/places?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  });

  useEffect(() => {
    void apiFetch<{ items: PlaceSummary[] }>(`/api/places?layer=knowledge&per_page=6&locale=${locale}`).then((d) =>
      setKnowledgePlaces(d.items)
    );
    void apiFetch<{ items: PlaceSummary[] }>(`/api/places?layer=commercial&type=physical&per_page=6&locale=${locale}`).then((d) =>
      setCommercialPlaces(d.items)
    );
    void apiFetch<{ items: PlaceSummary[] }>(`/api/places?type=online&per_page=4&locale=${locale}`).then((d) =>
      setOnlinePlaces(d.items)
    );
    void apiFetch<{ items: EventItem[] }>('/api/events').then((d) => setEvents(d.items.slice(0, 3)));
    void apiFetch<{ items: OfferItem[] }>('/api/offers').then((d) => setOffers(d.items.slice(0, 3)));
    void apiFetch<{ items: CollectionItem[] }>('/api/collections').then((d) => setCollections(d.items.slice(0, 3)));
  }, [locale]);

  useEffect(() => {
    let active = true;
    void apiFetch<{ items: PlaceSummary[] }>(`/api/places?persona=${persona}&per_page=3&locale=${locale}`).then((d) => {
      if (active) setPersonaPlaces(d.items);
    });
    return () => {
      active = false;
    };
  }, [persona, locale]);

  // Debounced live autocomplete
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggest(null);
      return;
    }
    const timer = setTimeout(() => {
      void apiFetch<SuggestPayload>(`/api/search/suggest?q=${encodeURIComponent(trimmed)}&locale=${locale}`)
        .then((res) => {
          setSuggest(res.suggestions);
          setSuggestOpen(true);
        })
        .catch(() => setSuggest(null));
    }, 220);
    return () => clearTimeout(timer);
  }, [query, locale]);

  // Close suggest dropdown on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSuggestOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSuggestOpen(false);
    const trimmed = query.trim();
    if (searchScope === 'online') {
      navigate(trimmed ? `/online?q=${encodeURIComponent(trimmed)}` : '/online');
      return;
    }
    const params = new URLSearchParams();
    if (searchScope === 'knowledge') params.set('layer', 'knowledge');
    if (searchScope === 'commercial') params.set('layer', 'commercial');
    if (trimmed) params.set('q', trimmed);
    const qs = params.toString();
    navigate(qs ? `/places?${qs}` : '/places');
  };

  const handleCopyCoupon = async (offer: OfferItem) => {
    try {
      await navigator.clipboard.writeText(offer.coupon_code);
      setCopiedId(offer.id);
      setTimeout(() => setCopiedId(null), 2000);
      void apiFetch(`/api/offers/${offer.id}/copy`, { method: 'POST' });
    } catch {
      // ignore
    }
  };

  const hasSuggestItems = Boolean(
    suggest &&
      (suggest.places.length > 0 ||
        suggest.kinds.length > 0 ||
        suggest.neighborhoods.length > 0 ||
        suggest.persons.length > 0 ||
        suggest.glossary.length > 0)
  );

  const todayIso = new Date().toISOString();

  const renderSection = (key: string) => {
    if (key === 'events') {
      return (
        <section key="events" className="bg-[#FBF9F5] border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-200 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-900 text-amber-200 flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-stone-900">امروز در قم</h2>
                <p className="text-xs text-stone-600 mt-0.5">
                  تقویم امروز: {faDate(todayIso)} · رویدادهای فرهنگی، زیارتی و پیشنهادهای روز شهر
                </p>
              </div>
            </div>
            <Link
              to="/events"
              className="text-xs font-semibold text-teal-800 hover:text-teal-950 inline-flex items-center gap-1"
            >
              تقویم کامل رویدادها (شمسی و قمری)
              <ArrowLeft className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {events.length > 0 ? (
              events.map((ev) => (
                <Link
                  key={ev.id}
                  to={`/events/${ev.slug}`}
                  className="bg-white border border-stone-200 hover:border-teal-700 rounded-xl p-4 space-y-2 transition-colors block"
                >
                  <div className="flex items-center justify-between text-xs text-stone-500">
                    <span className="font-semibold text-teal-800">{faDate(ev.event_date)}</span>
                    <span className="inline-flex items-center gap-1 truncate max-w-[55%]">
                      <MapPin className="w-3 h-3 shrink-0" />
                      {ev.location}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-stone-900">{ev.title}</h3>
                  <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">{ev.excerpt}</p>
                </Link>
              ))
            ) : (
              <div className="md:col-span-3 text-sm text-stone-600">
                رویدادهای فرهنگی و مناسبتی آیندهٔ شهر قم در بخش مجله و تقویم شهری به‌روزرسانی می‌شوند.
              </div>
            )}
          </div>
        </section>
      );
    }

    if (key === 'time_budget') {
      return (
        <section key="time_budget" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-800 mb-1">
                <Clock className="w-3.5 h-3.5" />
                <span>برنامه‌ریزی سریع بر اساس زمان شما</span>
              </div>
              <h2 className="text-2xl font-extrabold text-slate-900">«من X ساعت وقت دارم» — مسیرهای پیشنهادی قم</h2>
              <p className="text-sm text-slate-600 mt-1">
                بر اساس زمان حضور خود در قم، مسیر پیاده‌روی آماده انتخاب کنید یا برنامه سفر شخصی بسازید
              </p>
            </div>
            <Link to="/routes" className="text-sm font-semibold text-teal-800 hover:underline inline-flex items-center gap-1 whitespace-nowrap">
              همه مسیرها و برنامه‌ریز
              <ArrowLeft className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {TIME_BUDGET_PLANS.map((plan) => (
              <Link
                key={plan.duration}
                to={plan.to}
                className="group bg-white border border-slate-200 hover:border-teal-700 rounded-2xl p-6 flex flex-col justify-between gap-4 transition-colors"
              >
                <div className="space-y-2">
                  <span className="inline-block text-xs font-bold text-teal-900 bg-teal-50 border border-teal-100 px-2.5 py-1 rounded-md">
                    {plan.duration}
                  </span>
                  <h3 className="text-lg font-extrabold text-slate-900 group-hover:text-teal-800">{plan.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{plan.desc}</p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-800">
                  {plan.cta}
                  <ArrowLeft className="w-3.5 h-3.5" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      );
    }

    if (key === 'knowledge') {
      return (
        <section key="knowledge">
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-900 mb-1">
                <BookOpen className="w-3.5 h-3.5" />
                <span>لایهٔ اول — مرجع دانش شهر قم (تحریریه و بدون تبلیغات)</span>
              </div>
              <h2 className="text-2xl font-extrabold text-stone-900">اماکن مذهبی، میراث تاریخی و مراکز فرهنگی قم</h2>
              <p className="text-sm text-stone-600 mt-1">
                دارای منبع معتبر، تاریخ آخرین راستی‌آزمایی و آداب بازدید؛ مستقل از هرگونه تبلیغ تجاری
              </p>
            </div>
            <Link
              to="/places?layer=knowledge"
              className="text-sm font-semibold text-teal-800 hover:text-teal-950 inline-flex items-center gap-1 whitespace-nowrap"
            >
              همه پرونده‌های دانش
              <ArrowLeft className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {knowledgePlaces.map((place) => (
              <PlaceCard key={place.id} place={place} />
            ))}
          </div>
        </section>
      );
    }

    if (key === 'neighborhoods' && (bootstrap?.neighborhoods || []).length > 0) {
      return (
        <section key="neighborhoods" className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">کاوش قم بر اساس محله و نقشه لایه‌ای</h2>
              <p className="text-sm text-slate-500 mt-1">
                صفحهٔ اختصاصی هر محله را ببینید یا مستقیماً لایه‌های مذهبی، تاریخی و خدماتی را روی نقشه بررسی کنید
              </p>
            </div>
            <Link
              to="/map"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-800 hover:bg-teal-900 text-white text-xs font-semibold whitespace-nowrap self-start"
            >
              <MapPin className="w-4 h-4" />
              باز کردن نقشه لایه‌ای قم
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {(bootstrap?.neighborhoods || []).map((nb) => (
              <Link
                key={nb.id}
                to={`/area/${nb.slug}`}
                className="px-3.5 py-2 rounded-xl border border-slate-200 hover:border-teal-700 hover:bg-teal-50/50 text-xs sm:text-sm font-semibold text-slate-800 transition-colors"
              >
                محله {nb.name}
              </Link>
            ))}
          </div>
        </section>
      );
    }

    if (key === 'commercial') {
      return (
        <section key="commercial" className="pt-8 border-t border-slate-200 space-y-12">
          <div>
            <div className="flex items-end justify-between gap-4 mb-6">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 mb-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-teal-700" />
                  <span>لایهٔ دوم — بستر خدمات، اقامت و کسب‌وکارهای قم</span>
                </div>
                <h2 className="text-2xl font-bold text-slate-900">کافه‌ها، رستوران‌ها، خرید و خدمات حضوری</h2>
                <p className="text-sm text-slate-500 mt-1">
                  پیشنهادهای حمایت‌شده همواره با برچسب شفاف مشخص می‌شوند و ترتیب طبیعی امتیاز را پنهان نمی‌کنند
                </p>
              </div>
              <Link
                to="/places?layer=commercial"
                className="text-sm font-semibold text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 whitespace-nowrap"
              >
                مشاهده همه کسب‌وکارها
                <ArrowLeft className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {commercialPlaces.map((place) => (
                <PlaceCard key={place.id} place={place} />
              ))}
            </div>
          </div>

          {onlinePlaces.length > 0 && (
            <div className="pt-8 border-t border-slate-200">
              <div className="flex items-end justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">کسب‌وکارهای آنلاین شهر قم</h2>
                  <p className="text-sm text-slate-500 mt-1">فروشگاه‌های اینترنتی، پیج‌ها و خدمات غیرحضوری معتبر با ارسال سریع در قم</p>
                </div>
                <Link to="/online" className="text-sm font-semibold text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 whitespace-nowrap">
                  دایرکتوری آنلاین قم
                  <ArrowLeft className="w-4 h-4" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {onlinePlaces.map((place) => (
                  <PlaceCard key={place.id} place={place} />
                ))}
              </div>
            </div>
          )}
        </section>
      );
    }

    if (key === 'offers' && offers.length > 0) {
      return (
        <section key="offers" className="pt-8 border-t border-slate-200">
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">تخفیف‌ها و کدهای تخفیف فعال (لایهٔ تجاری)</h2>
              <p className="text-sm text-slate-500 mt-1">پیشنهادهای واقعی و زمان‌دار از کسب‌وکارهای حضوری و آنلاین قم</p>
            </div>
            <Link to="/offers" className="text-sm font-semibold text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 whitespace-nowrap">
              همه تخفیف‌ها
              <ArrowLeft className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {offers.map((off) => (
              <div key={off.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                    <span className="font-bold text-rose-700">{off.discount_label}</span>
                    <span>{labelOf('offer_scope', off.offer_scope)} · تا {faDate(off.expires_at)}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mb-1">{off.title}</h3>
                  <Link to={`/place/${off.place_slug}`} className="text-sm font-medium text-teal-700 hover:underline">
                    {off.place_title}
                  </Link>
                </div>

                {off.coupon_code && (
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <code dir="ltr" className="text-sm font-mono font-bold text-slate-800 bg-slate-100 px-3 py-1.5 rounded-lg">
                      {off.coupon_code}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyCoupon(off)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                    >
                      {copiedId === off.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedId === off.id ? 'کپی شد' : 'کپی کد'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      );
    }

    if (key === 'magazine' && collections.length > 0) {
      return (
        <section key="magazine" className="pt-8 border-t border-slate-200">
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <span className="text-xs font-bold text-teal-800">لایهٔ سوم — زندگی شهر</span>
              <h2 className="text-2xl font-bold text-slate-900 mt-1">کالکشن‌ها و راهنماهای منتخب قم</h2>
              <p className="text-sm text-slate-500 mt-1">فهرست‌های موضوعی برای تجربه بهتر زیارت، گردشگری و خرید در قم</p>
            </div>
            <div className="flex items-center gap-4">
              <Link to="/routes" className="text-sm font-semibold text-teal-800 hover:text-teal-950 inline-flex items-center gap-1 whitespace-nowrap">
                مسیرها و برنامه‌ریز سفر
                <ArrowLeft className="w-4 h-4" />
              </Link>
              <Link to="/magazine" className="text-sm font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 whitespace-nowrap">
                مجله شهری
                <ArrowLeft className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {collections.map((col) => (
              <Link
                key={col.id}
                to={`/collections/${col.slug}`}
                className="group bg-white border border-slate-200 rounded-xl overflow-hidden hover:border-slate-300 transition-colors"
              >
                <div className="aspect-[16/9] bg-slate-100 overflow-hidden">
                  <img
                    src={col.cover_image}
                    alt={col.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-4">
                  <div className="text-xs text-slate-500 mb-1">{faNum(col.places.length)} مکان منتخب</div>
                  <h3 className="text-base font-bold text-slate-900 group-hover:text-teal-800">{col.title}</h3>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">{col.subtitle}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      );
    }

    if (key === 'participate') {
      return (
        <section key="participate" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Citizen Knowledge Participation CTA */}
          <div className="bg-[#FBF9F5] border border-stone-200 rounded-2xl p-7 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-900">
                <Edit3 className="w-4 h-4" />
                مشارکت شهروندی و متولیان
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-stone-900">اطلاعاتی برای اصلاح یا تکمیل دارید؟</h2>
              <p className="text-sm text-stone-600 leading-relaxed">
                اگر ساعت بازدید، آدرس یا جزئیات مکانی در قم تغییر کرده یا مکان ارزشمندی را می‌شناسید، با کد رهگیری رسمی به تحریریه کجاقم اطلاع دهید.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/track"
                className="px-5 py-2.5 bg-teal-800 hover:bg-teal-900 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                ثبت پیشنهاد اصلاح و پیگیری
              </Link>
              <Link
                to="/steward"
                className="px-5 py-2.5 border border-stone-300 hover:border-stone-500 text-stone-800 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                پرتال متولیان نهادها
              </Link>
            </div>
          </div>

          {/* Business Owner Conversion Strip */}
          <div className="bg-slate-900 text-white rounded-2xl p-7 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-2">
              <span className="text-xs font-bold text-teal-300">لایهٔ خدمات و کسب‌وکار قم</span>
              <h2 className="text-xl sm:text-2xl font-bold">صاحب کسب‌وکار حضوری یا آنلاین در قم هستید؟</h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                صفحه اختصاصی کسب‌وکار خود را به‌رایگان ثبت کنید، ساعات کاری، گالری تصاویر و تخفیف‌های زمان‌دار خود را مستقیماً مدیریت کنید و آمار بازدید واقعی بگیرید.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/submit"
                className="px-5 py-2.5 bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                ثبت رایگان کسب‌وکار
              </Link>
              <Link
                to="/advertising"
                className="px-5 py-2.5 border border-slate-600 hover:border-slate-400 text-slate-100 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                مشاهده تعرفه‌های VIP
              </Link>
            </div>
          </div>
        </section>
      );
    }

    return null;
  };

  return (
    <div>
      {/* Institutional + City Platform Hero with Unified Live Search & 4 Quick Entries */}
      <section className="relative bg-slate-900 text-white overflow-visible">
        <div className="absolute inset-0 overflow-hidden">
          <img
            src={s?.hero_image || '/assets/images/hero_qom_skyline_1794248980296.jpg'}
            alt="نمای شهر قم"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-900/72 to-slate-900/55" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-14 md:py-20">
          <div className="max-w-3xl">
            <p className="text-xs sm:text-sm font-semibold text-teal-300 tracking-wide mb-3">
              مرجع دانش شهر · خدمات و کسب‌وکارها · زندگی فرهنگی قم
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold leading-tight tracking-tight mb-4">
              {s?.hero_heading || 'قم را عمیق‌تر بشناسید؛ از حرم مطهر و تاریخ تا خدمات روزمره شهر'}
            </h1>
            <p className="text-sm sm:text-lg text-slate-200 leading-relaxed mb-7 max-w-2xl">
              {s?.hero_subtitle ||
                'پلتفرم جامع شهر قم: معرفی راستی‌آزمایی‌شدهٔ اماکن مذهبی، تاریخی و فرهنگی در کنار بستر شفاف اقامت، خرید، کسب‌وکارهای آنلاین و نقشه هوشمند.'}
            </p>

            {/* Unified 3-Layer Search Box with Live Typeahead */}
            <form ref={searchBoxRef} onSubmit={handleSearch} className="relative bg-white rounded-xl p-2 shadow-xl max-w-2xl">
              <div className="flex items-center flex-wrap gap-1 mb-2 border-b border-slate-100 pb-2 px-1">
                {(
                  [
                    { id: 'all', label: 'همه لایه‌های قم' },
                    { id: 'knowledge', label: 'مرجع دانش (مذهبی/تاریخی)' },
                    { id: 'commercial', label: 'اقامت، غذا و اصناف' },
                    { id: 'online', label: 'کسب‌وکار آنلاین' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSearchScope(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      searchScope === tab.id ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={query}
                    onFocus={() => suggest && setSuggestOpen(true)}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="جستجوی حرم مطهر، تیمچه، مسجد، محله، کافه یا فروشگاه آنلاین در قم..."
                    className="w-full pr-10 pl-3 py-2.5 text-sm text-slate-900 bg-slate-50 rounded-lg border border-slate-200 focus:bg-white focus:border-teal-600 outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  جستجو در قم
                </button>
              </div>

              {/* Live Autocomplete Dropdown */}
              {suggestOpen && hasSuggestItems && suggest && (
                <div className="absolute right-0 left-0 top-full mt-2 bg-white text-slate-900 border border-slate-200 rounded-xl shadow-2xl z-50 overflow-hidden divide-y divide-slate-100">
                  {suggest.places.length > 0 && (
                    <div className="p-2.5">
                      <div className="text-[11px] font-bold text-slate-400 px-2 mb-1">مکان‌ها و کسب‌وکارها</div>
                      {suggest.places.map((pl) => (
                        <Link
                          key={pl.id}
                          to={`/place/${pl.slug}`}
                          onClick={() => setSuggestOpen(false)}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-slate-50 text-sm"
                        >
                          <span className="font-semibold text-slate-900">{pl.title}</span>
                          <span className="text-xs text-slate-500 shrink-0">
                            {pl.kind_title_fa || (pl.content_layer === 'knowledge' ? 'مرجع دانش' : 'خدمات')}
                            {pl.neighborhood_name ? ` · ${pl.neighborhood_name}` : ''}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}

                  {(suggest.kinds.length > 0 || suggest.neighborhoods.length > 0) && (
                    <div className="p-2.5 flex flex-wrap gap-2 bg-slate-50/70">
                      {suggest.kinds.map((k) => (
                        <Link
                          key={`k-${k.id}`}
                          to={`/explore/${k.code}`}
                          onClick={() => setSuggestOpen(false)}
                          className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-xs font-semibold text-teal-800 hover:border-teal-400"
                        >
                          دسته: {k.title_fa}
                        </Link>
                      ))}
                      {suggest.neighborhoods.map((n) => (
                        <Link
                          key={`n-${n.id}`}
                          to={`/area/${n.slug}`}
                          onClick={() => setSuggestOpen(false)}
                          className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-slate-400"
                        >
                          محله {n.name}
                        </Link>
                      ))}
                    </div>
                  )}

                  {(suggest.persons.length > 0 || suggest.glossary.length > 0) && (
                    <div className="p-2.5 text-xs text-slate-600 space-y-1">
                      {suggest.persons.map((pr) => (
                        <div key={`p-${pr.id}`} className="px-2 py-1 flex items-center justify-between">
                          <span className="font-semibold text-stone-800">شخصیت: {pr.full_name_fa}</span>
                          <span className="text-slate-400">{pr.era}</span>
                        </div>
                      ))}
                      {suggest.glossary.map((g) => (
                        <div key={`g-${g.id}`} className="px-2 py-1">
                          <span className="font-semibold text-teal-800">واژه‌نامه قم: {g.term_fa}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </form>

            {/* 4 Quick Entry Buttons inside Hero (Spec 11.4) */}
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-w-2xl">
              {HERO_QUICK_ENTRIES.map((entry) => {
                const Icon = entry.icon;
                return (
                  <Link
                    key={entry.to}
                    to={entry.to}
                    className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 backdrop-blur-xs text-xs sm:text-sm font-semibold text-white transition-colors"
                  >
                    <Icon className="w-4 h-4 text-teal-300 shrink-0" />
                    <span className="truncate">{entry.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Operational & Quantitative Proof Ribbon */}
      <section className="bg-[#FBF9F5] border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 grid grid-cols-2 md:grid-cols-4 gap-6">
          <div>
            <div className="text-2xl font-extrabold text-stone-900 tabular-nums">
              {faNum(stats?.knowledge_count ?? knowledgePlaces.length)}+
            </div>
            <div className="text-xs text-stone-600 mt-0.5">پروندهٔ راستی‌آزمایی‌شدهٔ دانش قم</div>
          </div>
          <div>
            <div className="text-2xl font-extrabold text-stone-900 tabular-nums">
              {faNum(stats?.physical_count ?? 8)}+
            </div>
            <div className="text-xs text-stone-600 mt-0.5">مکان و کسب‌وکار حضوری فعال</div>
          </div>
          <div>
            <div className="text-2xl font-extrabold text-stone-900 tabular-nums">
              {faNum(stats?.online_count ?? 4)}+
            </div>
            <div className="text-xs text-stone-600 mt-0.5">کسب‌وکار آنلاین تاییدشده قم</div>
          </div>
          <div>
            <div className="text-2xl font-extrabold text-stone-900 tabular-nums">
              {faNum(stats?.events_count ?? events.length)}
            </div>
            <div className="text-xs text-stone-600 mt-0.5">رویداد فرهنگی و شهری ثبت‌شده</div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-16 py-12">
        {/* Interactive Persona Selector ("برای چه منظوری به قم آمده‌اید؟") */}
        <section className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold text-teal-800 tracking-wide">مسیر اختصاصی شما در قم</span>
              <h2 className="text-2xl font-extrabold text-slate-900 mt-1">انتخاب مخاطب و راهنمای سریع</h2>
            </div>
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="انتخاب مخاطب">
              {PERSONAS.map((p) => {
                const Icon = p.icon;
                const active = p.key === persona;
                return (
                  <button
                    key={p.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setPersona(p.key)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold border transition-colors ${
                      active
                        ? 'bg-teal-800 text-white border-teal-800'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">راهنمای ویژهٔ «{activePersona.label}»</h3>
                <p className="text-sm text-slate-600 mt-0.5">{activePersona.subtitle}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {activePersona.quickLinks.map((ql) => (
                  <Link
                    key={ql.to}
                    to={ql.to}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 text-slate-700 transition-colors"
                  >
                    {ql.label}
                  </Link>
                ))}
              </div>
            </div>

            {personaPlaces.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {personaPlaces.map((pl) => (
                  <PlaceCard key={pl.id} place={pl} />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Admin-Configurable Ordered Sections */}
        {sectionOrder.map((secKey) => renderSection(secKey))}
      </div>
    </div>
  );
}
