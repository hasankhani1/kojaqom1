import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Copy, Check, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, faDate, faNum, labelOf, PlaceSummary } from '../lib/api';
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

export function HomePage() {
  const { bootstrap } = useApp();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [searchScope, setSearchScope] = useState<'physical' | 'online'>('physical');
  const [physicalPlaces, setPhysicalPlaces] = useState<PlaceSummary[]>([]);
  const [onlinePlaces, setOnlinePlaces] = useState<PlaceSummary[]>([]);
  const [offers, setOffers] = useState<OfferItem[]>([]);
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  useEffect(() => {
    void apiFetch<{ items: PlaceSummary[] }>('/api/places?type=physical&per_page=6').then((d) => setPhysicalPlaces(d.items));
    void apiFetch<{ items: PlaceSummary[] }>('/api/places?type=online&per_page=4').then((d) => setOnlinePlaces(d.items));
    void apiFetch<{ items: OfferItem[] }>('/api/offers').then((d) => setOffers(d.items.slice(0, 3)));
    void apiFetch<{ items: CollectionItem[] }>('/api/collections').then((d) => setCollections(d.items.slice(0, 3)));
  }, []);

  const s = bootstrap?.settings;
  const stats = bootstrap?.stats;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const target = searchScope === 'online' ? '/online' : '/places';
    navigate(query.trim() ? `${target}?q=${encodeURIComponent(query.trim())}` : target);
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

  return (
    <div>
      {/* Hero Section with Qom Skyline & Clean Search Bar */}
      <section className="relative bg-slate-900 text-white overflow-hidden">
        <img
          src={s?.hero_image || '/assets/images/hero_qom_skyline_1794248980296.jpg'}
          alt="نمای شهر قم"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/65 to-slate-900/50" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-16 md:py-24">
          <div className="max-w-3xl">
            <p className="text-sm font-semibold text-teal-300 mb-3">
              {s?.site_tagline || 'مرجع هوشمند کشف شهر قم'}
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold leading-tight tracking-tight mb-4">
              {s?.hero_heading || 'بهترین مکان‌ها، اصناف و کسب‌وکارهای آنلاین شهر قم را کشف کنید'}
            </h1>
            <p className="text-base sm:text-lg text-slate-200 leading-relaxed mb-8 max-w-2xl">
              {s?.hero_subtitle || 'از کافه‌های صفائیه و بازار تاریخی تیمچه تا فروشگاه‌های آنلاین معتبر قم — با نقشه هوشمند و تخفیف‌های زمان‌دار.'}
            </p>

            {/* Search Panel */}
            <form onSubmit={handleSearch} className="bg-white rounded-xl p-2 shadow-lg max-w-2xl">
              <div className="flex items-center gap-1 mb-2 border-b border-slate-100 pb-2 px-1">
                <button
                  type="button"
                  onClick={() => setSearchScope('physical')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    searchScope === 'physical' ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  مکان‌ها و اصناف حضوری
                </button>
                <button
                  type="button"
                  onClick={() => setSearchScope('online')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    searchScope === 'online' ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  کسب‌وکارهای آنلاین قم
                </button>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      searchScope === 'online'
                        ? 'جستجوی فروشگاه آنلاین، پیج یا خدمت در قم...'
                        : 'نام کافه، رستوران، محله یا مرکز خرید در قم...'
                    }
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
            </form>
          </div>
        </div>
      </section>

      {/* Clean Full-Width 4-Column Quantitative Proof Strip */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-2 md:grid-cols-4 gap-6">
          <div>
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {faNum(stats?.physical_count ?? 8)}+
            </div>
            <div className="text-xs text-slate-500 mt-1">مکان و صنف حضوری فعال در قم</div>
          </div>
          <div>
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {faNum(stats?.online_count ?? 4)}+
            </div>
            <div className="text-xs text-slate-500 mt-1">کسب‌وکار آنلاین تاییدشده قم</div>
          </div>
          <div>
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {faNum(stats?.active_offers_count ?? 3)}
            </div>
            <div className="text-xs text-slate-500 mt-1">تخفیف و کد تخفیف فعال امروز</div>
          </div>
          <div>
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {faNum(stats?.reviews_count ?? 6)}+
            </div>
            <div className="text-xs text-slate-500 mt-1">دیدگاه و امتیاز ثبت‌شده شهروندان</div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-16 py-12">
        {/* Section 1: Featured Physical Places */}
        <section>
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">برگزیده‌های شهر قم</h2>
              <p className="text-sm text-slate-500 mt-1">کافه‌ها، بازارهای تاریخی، مراکز خرید و خدمات معتبر قم</p>
            </div>
            <Link to="/places" className="text-sm font-semibold text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 whitespace-nowrap">
              مشاهده همه مکان‌ها
              <ArrowLeft className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {physicalPlaces.map((place) => (
              <PlaceCard key={place.id} place={place} />
            ))}
          </div>
        </section>

        {/* Section 2: Active Timed Offers */}
        {offers.length > 0 && (
          <section className="pt-8 border-t border-slate-200">
            <div className="flex items-end justify-between gap-4 mb-6">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">تخفیف‌ها و کدهای تخفیف فعال</h2>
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
        )}

        {/* Section 3: Dedicated Online Businesses of Qom */}
        <section className="pt-8 border-t border-slate-200">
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
        </section>

        {/* Section 4: Curated Collections */}
        {collections.length > 0 && (
          <section className="pt-8 border-t border-slate-200">
            <div className="flex items-end justify-between gap-4 mb-6">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">کالکشن‌ها و راهنماهای منتخب</h2>
                <p className="text-sm text-slate-500 mt-1">فهرست‌های موضوعی برای تجربه بهتر گردشگری و خرید در قم</p>
              </div>
              <Link to="/magazine" className="text-sm font-semibold text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 whitespace-nowrap">
                مجله و کالکشن‌ها
                <ArrowLeft className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {collections.map((col) => (
                <Link
                  key={col.id}
                  to="/magazine"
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
                    <div className="text-xs text-slate-500 mb-1">
                      {faNum(col.places.length)} مکان منتخب
                    </div>
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-teal-800">{col.title}</h3>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">{col.subtitle}</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Section 5: Business Owner Conversion Strip */}
        <section className="bg-slate-900 text-white rounded-2xl p-8 md:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="text-2xl font-bold mb-2">صاحب کسب‌وکار حضوری یا آنلاین در قم هستید؟</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              صفحه اختصاصی کسب‌وکار خود را به‌رایگان ثبت کنید، ساعات کاری، گالری تصاویر و تخفیف‌های زمان‌دار خود را مستقیماً مدیریت کنید و آمار بازدید واقعی بگیرید.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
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
        </section>
      </div>
    </div>
  );
}
