import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, faNum, PlaceSummary } from '../lib/api';
import { PlaceCard } from '../components/PlaceCard';

export function ExplorePage({ mode }: { mode: 'physical' | 'online' }) {
  const { bootstrap } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [neighborhood, setNeighborhood] = useState(searchParams.get('neighborhood') || '');
  const [deliveryScope, setDeliveryScope] = useState(searchParams.get('delivery_scope') || '');
  const [sort, setSort] = useState(searchParams.get('sort') || 'featured');
  const [openNow, setOpenNow] = useState(searchParams.get('open_now') === '1');
  const [vipOnly, setVipOnly] = useState(searchParams.get('vip') === '1');
  const [hasOffer, setHasOffer] = useState(searchParams.get('has_offer') === '1');
  const [verifiedOnly, setVerifiedOnly] = useState(searchParams.get('verified') === '1');
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);

  const [items, setItems] = useState<PlaceSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setPage(1);
  }, [mode]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    params.set('type', mode);
    params.set('page', String(page));
    params.set('per_page', '12');
    params.set('sort', sort);
    if (q.trim()) params.set('q', q.trim());
    if (category) params.set('category', category);
    if (mode === 'physical' && neighborhood) params.set('neighborhood', neighborhood);
    if (mode === 'online' && deliveryScope) params.set('delivery_scope', deliveryScope);
    if (openNow) params.set('open_now', '1');
    if (vipOnly) params.set('vip', '1');
    if (hasOffer) params.set('has_offer', '1');
    if (verifiedOnly) params.set('verified', '1');

    apiFetch<{ items: PlaceSummary[]; total: number; totalPages: number }>(`/api/places?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [mode, q, category, neighborhood, deliveryScope, sort, openNow, vipOnly, hasOffer, verifiedOnly, page]);

  const resetFilters = () => {
    setQ('');
    setCategory('');
    setNeighborhood('');
    setDeliveryScope('');
    setSort('featured');
    setOpenNow(false);
    setVipOnly(false);
    setHasOffer(false);
    setVerifiedOnly(false);
    setPage(1);
    setSearchParams({});
  };

  const hasFilters = Boolean(q || category || neighborhood || deliveryScope || openNow || vipOnly || hasOffer || verifiedOnly || sort !== 'featured');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Segmented Switcher: Physical vs Online */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            {mode === 'online' ? 'کسب‌وکارها و فروشگاه‌های آنلاین قم' : 'مکان‌ها و کسب‌وکارهای حضوری قم'}
          </h1>
          <p className="text-sm text-slate-500 mt-1 tabular-nums">
            {faNum(total)} مورد فعال یافت شد
          </p>
        </div>

        <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start">
          <Link
            to="/places"
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              mode === 'physical' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            اصناف و مکان‌های حضوری
          </Link>
          <Link
            to="/online"
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              mode === 'online' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            کسب‌وکارهای آنلاین قم
          </Link>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="جستجوی نام، آدرس یا خدمت..."
              className="w-full pr-9 pl-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:border-teal-600 outline-none"
            />
          </div>

          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="">همه دسته‌بندی‌ها</option>
            {bootstrap?.categories.map((c) => (
              <option key={c.id} value={c.slug}>{c.name}</option>
            ))}
          </select>

          {mode === 'physical' ? (
            <select
              value={neighborhood}
              onChange={(e) => {
                setNeighborhood(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="">همه محله‌های قم</option>
              {bootstrap?.neighborhoods.map((n) => (
                <option key={n.id} value={n.slug}>{n.name}</option>
              ))}
            </select>
          ) : (
            <select
              value={deliveryScope}
              onChange={(e) => {
                setDeliveryScope(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="">همه محدوده‌های ارسال</option>
              <option value="qom_only">ارسال درون‌شهری قم</option>
              <option value="qom_and_iran">ارسال به قم و سراسر کشور</option>
              <option value="digital_service">خدمات آنلاین و غیرحضوری</option>
            </select>
          )}

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="featured">پیشنهاد کجاقم</option>
            <option value="rating">بالاترین امتیاز</option>
            <option value="views">پربازدیدترین</option>
            <option value="newest">جدیدترین</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-700">
            <span className="inline-flex items-center gap-1 text-slate-400">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              فیلتر سریع:
            </span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={openNow} onChange={(e) => setOpenNow(e.target.checked)} className="accent-teal-700" />
              <span>اکنون باز</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={hasOffer} onChange={(e) => setHasOffer(e.target.checked)} className="accent-teal-700" />
              <span>دارای تخفیف فعال</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} className="accent-teal-700" />
              <span>تاییدشده</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={vipOnly} onChange={(e) => setVipOnly(e.target.checked)} className="accent-teal-700" />
              <span>جایگاه ویژه VIP</span>
            </label>
          </div>

          <div className="flex items-center gap-3">
            {hasFilters && (
              <button type="button" onClick={resetFilters} className="text-xs font-semibold text-rose-700 hover:underline">
                پاک‌سازی فیلترها
              </button>
            )}
            <Link
              to={mode === 'online' ? '/submit?type=online_business' : '/submit'}
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              + ثبت کسب‌وکار جدید
            </Link>
          </div>
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <h3 className="text-lg font-bold text-slate-900">موردی با این فیلترها پیدا نشد</h3>
          <p className="text-sm text-slate-500">فیلترها را تغییر دهید یا کسب‌وکار مورد نظر خود را ثبت کنید.</p>
          <div className="pt-2 flex justify-center gap-3">
            {hasFilters && (
              <button type="button" onClick={resetFilters} className="px-4 py-2 text-sm font-semibold border border-slate-300 rounded-lg">
                نمایش همه موارد
              </button>
            )}
            <Link to="/submit" className="px-4 py-2 text-sm font-semibold bg-teal-700 text-white rounded-lg">
              ثبت رایگان کسب‌وکار
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {items.map((place) => (
              <PlaceCard key={place.id} place={place} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex justify-center gap-2 pt-4">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPage(p)}
                  className={`px-3.5 py-1.5 text-sm font-semibold rounded-lg border tabular-nums ${
                    p === page
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {faNum(p)}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
