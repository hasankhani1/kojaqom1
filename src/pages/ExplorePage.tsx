import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Columns2, Filter, LayoutGrid, Map as MapIcon, MapPin, Search, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useLocale } from '../i18n';
import { apiFetch, faNum, FieldRegistryKind, PlaceSummary } from '../lib/api';
import { useSeoMeta } from '../lib/seo';
import { KindIconBadge } from '../components/KindIconBadge';
import { LeafletMap, MapMarkerItem } from '../components/LeafletMap';
import { PlaceCard } from '../components/PlaceCard';

interface SuggestPlace {
  id: number;
  slug: string;
  title: string;
  kind_title_fa?: string;
  neighborhood_name?: string;
}

export function ExplorePage({ mode }: { mode: 'physical' | 'online' }) {
  const { bootstrap } = useApp();
  const { locale } = useLocale();
  const routeParams = useParams<{ kind?: string; area?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialKind = routeParams.kind || searchParams.get('kind') || '';
  const initialArea = routeParams.area || searchParams.get('neighborhood') || '';

  const [layer, setLayer] = useState<string>(searchParams.get('layer') || '');
  const [kindCode, setKindCode] = useState<string>(initialKind);
  const [subkindCode, setSubkindCode] = useState<string>(searchParams.get('subkind') || '');
  const [persona, setPersona] = useState<string>(searchParams.get('persona') || '');
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [neighborhood, setNeighborhood] = useState(initialArea);
  const [deliveryScope, setDeliveryScope] = useState(searchParams.get('delivery_scope') || '');
  const [sort, setSort] = useState(searchParams.get('sort') || 'featured');
  const [openNow, setOpenNow] = useState(searchParams.get('open_now') === '1');
  const [vipOnly, setVipOnly] = useState(searchParams.get('vip') === '1');
  const [hasOffer, setHasOffer] = useState(searchParams.get('has_offer') === '1');
  const [verifiedOnly, setVerifiedOnly] = useState(searchParams.get('verified') === '1');
  const [dynamicFields, setDynamicFields] = useState<Record<string, string>>({});
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);
  const [appendMode, setAppendMode] = useState(false);

  // Desktop: 'grid' | 'split' (list + sticky map); Mobile can also switch to 'map'
  const [viewMode, setViewMode] = useState<'grid' | 'split' | 'map'>(
    (searchParams.get('view') as 'grid' | 'split' | 'map') || 'grid'
  );

  const [items, setItems] = useState<PlaceSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [suggestPlaces, setSuggestPlaces] = useState<SuggestPlace[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const suggestRef = useRef<HTMLDivElement | null>(null);

  const kinds: FieldRegistryKind[] = useMemo(() => {
    const all = bootstrap?.kinds || [];
    if (mode === 'online') return all.filter((k) => k.code === 'online_business');
    if (layer === 'knowledge') return all.filter((k) => k.layer === 'knowledge');
    if (layer === 'commercial') return all.filter((k) => k.layer === 'commercial' && k.code !== 'online_business');
    return all.filter((k) => k.code !== 'online_business');
  }, [bootstrap?.kinds, mode, layer]);

  const activeKindObj = useMemo(
    () => (bootstrap?.kinds || []).find((k) => k.code === kindCode) || null,
    [bootstrap?.kinds, kindCode]
  );

  const activeAreaObj = useMemo(
    () => (bootstrap?.neighborhoods || []).find((n) => n.slug === neighborhood) || null,
    [bootstrap?.neighborhoods, neighborhood]
  );

  const filterableFields = useMemo(
    () => (activeKindObj?.fields || []).filter((f) => f.is_filterable),
    [activeKindObj]
  );

  const isKnowledgeContext = layer === 'knowledge' || activeKindObj?.layer === 'knowledge';
  const isSeoLanding = Boolean(routeParams.kind || routeParams.area);

  const canonicalPath = useMemo(() => {
    if (mode === 'online') return '/online';
    if (routeParams.kind && routeParams.area) return `/explore/${routeParams.kind}/${routeParams.area}`;
    if (routeParams.kind) return `/explore/${routeParams.kind}`;
    if (routeParams.area) return `/area/${routeParams.area}`;
    return '/places';
  }, [mode, routeParams.kind, routeParams.area]);

  const seoTitle = useMemo(() => {
    if (mode === 'online') return 'کسب‌وکارها و فروشگاه‌های آنلاین قم | کجاقم';
    if (activeKindObj && activeAreaObj) return `${activeKindObj.title_fa} در محله ${activeAreaObj.name} قم | کجاقم`;
    if (activeKindObj) return `${activeKindObj.title_fa} در قم | کجاقم`;
    if (activeAreaObj) return `مکان‌ها و خدمات محله ${activeAreaObj.name} قم | کجاقم`;
    if (layer === 'knowledge') return 'مرجع دانش شهر قم (اماکن مذهبی، تاریخی و فرهنگی) | کجاقم';
    return 'کاوش جامع مکان‌ها و خدمات شهر قم | کجاقم';
  }, [mode, activeKindObj, activeAreaObj, layer]);

  useSeoMeta({
    title: seoTitle,
    description: activeKindObj && activeAreaObj
      ? `فهرست کامل و نقشه تعاملی ${activeKindObj.title_fa} در محله ${activeAreaObj.name} شهر قم با ساعات کاری و راهنمای بازدید.`
      : 'جست‌وجوی زنده با فیلترهای پویا و نقشه تعاملی در مرجع دانش شهر، اماکن مذهبی و تاریخی، و خدمات و کسب‌وکارهای قم.',
    canonicalPath,
  });

  // Sync route params when navigating between SEO landing pages (/explore/:kind, /area/:area)
  useEffect(() => {
    if (routeParams.kind !== undefined) {
      setKindCode(routeParams.kind);
      setPage(1);
      setAppendMode(false);
    }
    if (routeParams.area !== undefined) {
      setNeighborhood(routeParams.area);
      setPage(1);
      setAppendMode(false);
    }
  }, [routeParams.kind, routeParams.area]);

  // Sync URL query params when mode changes or external link updates them
  const queryKey = searchParams.toString();
  useEffect(() => {
    if (isSeoLanding) return;
    setLayer(searchParams.get('layer') || '');
    setKindCode(searchParams.get('kind') || '');
    setSubkindCode(searchParams.get('subkind') || '');
    setPersona(searchParams.get('persona') || '');
    setQ(searchParams.get('q') || '');
    setCategory(searchParams.get('category') || '');
    setNeighborhood(searchParams.get('neighborhood') || '');
    setDeliveryScope(searchParams.get('delivery_scope') || '');
    setSort(searchParams.get('sort') || 'featured');
    setOpenNow(searchParams.get('open_now') === '1');
    setVipOnly(searchParams.get('vip') === '1');
    setHasOffer(searchParams.get('has_offer') === '1');
    setVerifiedOnly(searchParams.get('verified') === '1');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, queryKey]);

  // Shareable filter URLs: sync active filters back to URL query string
  useEffect(() => {
    if (isSeoLanding) return;
    const next = new URLSearchParams();
    if (mode === 'physical' && layer) next.set('layer', layer);
    if (kindCode) next.set('kind', kindCode);
    if (subkindCode) next.set('subkind', subkindCode);
    if (persona) next.set('persona', persona);
    if (q.trim()) next.set('q', q.trim());
    if (category) next.set('category', category);
    if (mode === 'physical' && neighborhood) next.set('neighborhood', neighborhood);
    if (mode === 'online' && deliveryScope) next.set('delivery_scope', deliveryScope);
    if (sort && sort !== 'featured') next.set('sort', sort);
    if (openNow) next.set('open_now', '1');
    if (!isKnowledgeContext && vipOnly) next.set('vip', '1');
    if (!isKnowledgeContext && hasOffer) next.set('has_offer', '1');
    if (verifiedOnly) next.set('verified', '1');
    if (viewMode !== 'grid') next.set('view', viewMode);
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    mode,
    isSeoLanding,
    layer,
    kindCode,
    subkindCode,
    persona,
    q,
    category,
    neighborhood,
    deliveryScope,
    sort,
    openNow,
    vipOnly,
    hasOffer,
    verifiedOnly,
    viewMode,
    isKnowledgeContext,
  ]);

  // Clear subkind & dynamic fields when kind changes
  useEffect(() => {
    setSubkindCode('');
    setDynamicFields({});
  }, [kindCode]);

  // Live autocomplete
  useEffect(() => {
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setSuggestPlaces([]);
      return;
    }
    const timer = setTimeout(() => {
      void apiFetch<{ suggestions: { places: SuggestPlace[] } }>(
        `/api/search/suggest?q=${encodeURIComponent(trimmed)}&locale=${locale}`
      )
        .then((res) => {
          setSuggestPlaces(res.suggestions.places || []);
          setSuggestOpen(true);
        })
        .catch(() => setSuggestPlaces([]));
    }, 200);
    return () => clearTimeout(timer);
  }, [q, locale]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (suggestRef.current && !suggestRef.current.contains(e.target as Node)) {
        setSuggestOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    let active = true;
    if (appendMode) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    const params = new URLSearchParams();
    params.set('type', mode);
    params.set('page', String(page));
    params.set('per_page', '12');
    params.set('sort', sort);
    params.set('locale', locale);
    if (mode === 'physical' && layer) params.set('layer', layer);
    if (kindCode) params.set('kind', kindCode);
    if (subkindCode) params.set('subkind', subkindCode);
    if (persona) params.set('persona', persona);
    if (q.trim()) params.set('q', q.trim());
    if (category) params.set('category', category);
    if (mode === 'physical' && neighborhood) params.set('neighborhood', neighborhood);
    if (mode === 'online' && deliveryScope) params.set('delivery_scope', deliveryScope);
    if (openNow) params.set('open_now', '1');
    if (!isKnowledgeContext && vipOnly) params.set('vip', '1');
    if (!isKnowledgeContext && hasOffer) params.set('has_offer', '1');
    if (verifiedOnly) params.set('verified', '1');

    for (const [fKey, fVal] of Object.entries(dynamicFields)) {
      if (fVal) params.set(`field_${fKey}`, fVal);
    }

    apiFetch<{ items: PlaceSummary[]; total: number; totalPages: number }>(`/api/places?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setItems((prev) => {
          if (!appendMode || page === 1) return res.items;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...res.items.filter((p) => !seen.has(p.id))];
        });
        setTotal(res.total);
        setTotalPages(res.totalPages);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setLoadingMore(false);
        }
      });

    return () => {
      active = false;
    };
  }, [
    mode,
    layer,
    kindCode,
    subkindCode,
    persona,
    q,
    category,
    neighborhood,
    deliveryScope,
    sort,
    openNow,
    vipOnly,
    hasOffer,
    verifiedOnly,
    dynamicFields,
    page,
    appendMode,
    locale,
    isKnowledgeContext,
  ]);

  const mapMarkers: MapMarkerItem[] = useMemo(
    () =>
      items
        .filter((p) => Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)) && p.place_type !== 'online_business')
        .map((p) => ({
          id: p.id,
          slug: p.slug,
          title: p.title,
          content_layer: p.content_layer,
          kind_code: p.kind_code ?? undefined,
          kind_title_fa: p.kind_title_fa ?? undefined,
          kind_color: p.kind_color || '#0F766E',
          neighborhood_name: p.neighborhood_name ?? undefined,
          address: p.address ?? undefined,
          lat: Number(p.lat),
          lng: Number(p.lng),
          rating: p.rating,
        })),
    [items]
  );

  const resetFilters = () => {
    setLayer('');
    setKindCode(routeParams.kind || '');
    setSubkindCode('');
    setPersona('');
    setQ('');
    setCategory('');
    setNeighborhood(routeParams.area || '');
    setDeliveryScope('');
    setSort('featured');
    setOpenNow(false);
    setVipOnly(false);
    setHasOffer(false);
    setVerifiedOnly(false);
    setDynamicFields({});
    setPage(1);
    setAppendMode(false);
    if (!isSeoLanding) setSearchParams({});
  };

  const hasDynamicFilters = Object.values(dynamicFields).some(Boolean);
  const hasFilters = Boolean(
    layer ||
      kindCode ||
      subkindCode ||
      persona ||
      q ||
      category ||
      neighborhood ||
      deliveryScope ||
      openNow ||
      vipOnly ||
      hasOffer ||
      verifiedOnly ||
      hasDynamicFilters ||
      sort !== 'featured'
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* SEO Breadcrumb for Kind / Neighborhood Landing Pages */}
      {isSeoLanding && (
        <nav className="flex items-center flex-wrap gap-2 text-xs text-slate-500" aria-label="مسیر راهنما">
          <Link to="/" className="hover:text-slate-900">خانه</Link>
          <span>/</span>
          <Link to="/places" className="hover:text-slate-900">کاوش قم</Link>
          {activeKindObj && (
            <>
              <span>/</span>
              <Link to={`/explore/${activeKindObj.code}`} className="hover:text-slate-900">
                {activeKindObj.title_fa}
              </Link>
            </>
          )}
          {activeAreaObj && (
            <>
              <span>/</span>
              <span className="text-slate-900 font-semibold">محله {activeAreaObj.name}</span>
            </>
          )}
        </nav>
      )}

      {/* Header + 3-Layer Segmented Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            {mode === 'online'
              ? 'کسب‌وکارها و فروشگاه‌های آنلاین قم'
              : activeKindObj && activeAreaObj
                ? `${activeKindObj.title_fa} در محله ${activeAreaObj.name} قم`
                : activeKindObj
                  ? `${activeKindObj.title_fa} در قم`
                  : activeAreaObj
                    ? `مکان‌ها و خدمات محله ${activeAreaObj.name} قم`
                    : layer === 'knowledge'
                      ? 'مرجع دانش شهر قم (اماکن مذهبی، تاریخی و فرهنگی)'
                      : layer === 'commercial'
                        ? 'خدمات، اقامت، غذا و کسب‌وکارهای حضوری قم'
                        : 'کاوش جامع شهر قم'}
          </h1>
          <p className="text-sm text-slate-500 mt-1 tabular-nums">
            {faNum(total)} مورد منتشرشده یافت شد
            {isKnowledgeContext ? ' · بدون تبلیغات تجاری' : ''}
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center p-1 bg-slate-200/70 rounded-lg self-start gap-1">
          {mode === 'physical' ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setLayer('');
                  setKindCode('');
                  setPage(1);
                  setAppendMode(false);
                }}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  layer === '' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                همه لایه‌ها
              </button>
              <button
                type="button"
                onClick={() => {
                  setLayer('knowledge');
                  setKindCode('');
                  setVipOnly(false);
                  setHasOffer(false);
                  setPage(1);
                  setAppendMode(false);
                }}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  layer === 'knowledge' ? 'bg-white text-teal-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                مرجع دانش شهر
              </button>
              <button
                type="button"
                onClick={() => {
                  setLayer('commercial');
                  setKindCode('');
                  setPage(1);
                  setAppendMode(false);
                }}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  layer === 'commercial' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                خدمات و کسب‌وکار
              </button>
              <Link
                to="/online"
                className="px-3.5 py-2 text-xs font-semibold rounded-md text-slate-600 hover:text-slate-900 whitespace-nowrap"
              >
                کسب‌وکار آنلاین
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/places"
                className="px-3.5 py-2 text-xs font-semibold rounded-md text-slate-600 hover:text-slate-900 whitespace-nowrap"
              >
                کاوش حضوری و دانش قم
              </Link>
              <span className="px-3.5 py-2 text-xs font-semibold rounded-md bg-white text-slate-900 shadow-xs whitespace-nowrap">
                کسب‌وکارهای آنلاین قم
              </span>
            </>
          )}
        </div>
      </div>

      {/* Dynamic Field Registry Kind Selector Strip */}
      {mode === 'physical' && kinds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setKindCode('');
              setPage(1);
              setAppendMode(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              kindCode === ''
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
            }`}
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>همه انواع مکان</span>
          </button>
          {kinds.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => {
                setKindCode(k.code === kindCode ? '' : k.code);
                setPage(1);
                setAppendMode(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                kindCode === k.code
                  ? 'bg-teal-800 text-white border-teal-800'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
              }`}
            >
              <KindIconBadge
                icon={k.icon}
                color={kindCode === k.code ? '#99f6e4' : k.color}
                className="w-3.5 h-3.5"
              />
              <span>{k.title_fa}</span>
            </button>
          ))}
        </div>
      )}

      {/* Search & Filter Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Live Search Input + Suggest */}
          <div ref={suggestRef} className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={q}
              onFocus={() => suggestPlaces.length > 0 && setSuggestOpen(true)}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
                setAppendMode(false);
              }}
              placeholder="جستجوی زنده مکان، آدرس، خدمت..."
              className="w-full pr-9 pl-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:border-teal-600 outline-none"
            />
            {suggestOpen && suggestPlaces.length > 0 && (
              <div className="absolute right-0 left-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-30 p-1.5 space-y-0.5">
                {suggestPlaces.map((sp) => (
                  <Link
                    key={sp.id}
                    to={`/place/${sp.slug}`}
                    onClick={() => setSuggestOpen(false)}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-50 text-xs"
                  >
                    <span className="font-semibold text-slate-900 truncate">{sp.title}</span>
                    <span className="text-slate-500 shrink-0">{sp.kind_title_fa || sp.neighborhood_name || 'قم'}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Subkind (when a kind is selected) OR Category */}
          {activeKindObj && activeKindObj.subkinds.length > 0 ? (
            <select
              value={subkindCode}
              onChange={(e) => {
                setSubkindCode(e.target.value);
                setPage(1);
                setAppendMode(false);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="">همه زیرانواع {activeKindObj.title_fa}</option>
              {activeKindObj.subkinds.map((sk) => (
                <option key={sk.id} value={sk.code}>
                  {sk.title_fa}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
                setAppendMode(false);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="">همه دسته‌بندی‌ها</option>
              {bootstrap?.categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          {mode === 'physical' ? (
            <select
              value={neighborhood}
              onChange={(e) => {
                setNeighborhood(e.target.value);
                setPage(1);
                setAppendMode(false);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="">همه محله‌های قم</option>
              {bootstrap?.neighborhoods.map((n) => (
                <option key={n.id} value={n.slug}>
                  {n.name}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={deliveryScope}
              onChange={(e) => {
                setDeliveryScope(e.target.value);
                setPage(1);
                setAppendMode(false);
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
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
              setAppendMode(false);
            }}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="featured">{isKnowledgeContext ? 'پیشنهاد تحریریه' : 'پیشنهاد کجاقم'}</option>
            <option value="rating">بالاترین امتیاز (طبیعی)</option>
            <option value="views">پربازدیدترین (طبیعی)</option>
            <option value="newest">جدیدترین</option>
          </select>
        </div>

        {/* Dynamic Field Registry Filters (rendered automatically for the active Kind!) */}
        {filterableFields.length > 0 && (
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-800">
              <Filter className="w-3.5 h-3.5" />
              <span>فیلترهای تخصصی «{activeKindObj?.title_fa}» (رجیستری پویا)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {filterableFields.map((fd) => {
                const val = dynamicFields[fd.field_key] || '';
                if (fd.field_type === 'boolean') {
                  return (
                    <label
                      key={fd.id}
                      className="inline-flex items-center gap-2 px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 cursor-pointer bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={val === 'true'}
                        onChange={(e) => {
                          setDynamicFields((prev) => ({ ...prev, [fd.field_key]: e.target.checked ? 'true' : '' }));
                          setPage(1);
                          setAppendMode(false);
                        }}
                        className="accent-teal-700"
                      />
                      <span>{fd.label_fa}</span>
                    </label>
                  );
                }
                if (fd.field_type === 'select' || fd.field_type === 'multiselect') {
                  return (
                    <select
                      key={fd.id}
                      value={val}
                      onChange={(e) => {
                        setDynamicFields((prev) => ({ ...prev, [fd.field_key]: e.target.value }));
                        setPage(1);
                        setAppendMode(false);
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">{fd.label_fa}: همه</option>
                      {fd.options.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label_fa}
                        </option>
                      ))}
                    </select>
                  );
                }
                return (
                  <input
                    key={fd.id}
                    type="text"
                    value={val}
                    onChange={(e) => {
                      setDynamicFields((prev) => ({ ...prev, [fd.field_key]: e.target.value }));
                      setPage(1);
                      setAppendMode(false);
                    }}
                    placeholder={fd.label_fa}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Quick Filter Bar + 1-Click Split Map / List Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-700">
            <span className="inline-flex items-center gap-1 text-slate-400">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              فیلتر سریع:
            </span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={openNow}
                onChange={(e) => {
                  setOpenNow(e.target.checked);
                  setPage(1);
                  setAppendMode(false);
                }}
                className="accent-teal-700"
              />
              <span>اکنون باز</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => {
                  setVerifiedOnly(e.target.checked);
                  setPage(1);
                  setAppendMode(false);
                }}
                className="accent-teal-700"
              />
              <span>{isKnowledgeContext ? 'راستی‌آزمایی‌شده' : 'تاییدشده'}</span>
            </label>
            {!isKnowledgeContext && (
              <>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasOffer}
                    onChange={(e) => {
                      setHasOffer(e.target.checked);
                      setPage(1);
                      setAppendMode(false);
                    }}
                    className="accent-teal-700"
                  />
                  <span>دارای تخفیف فعال</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={vipOnly}
                    onChange={(e) => {
                      setVipOnly(e.target.checked);
                      setPage(1);
                      setAppendMode(false);
                    }}
                    className="accent-teal-700"
                  />
                  <span>پیشنهاد ویژه VIP</span>
                </label>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {hasFilters && (
              <button type="button" onClick={resetFilters} className="text-xs font-semibold text-rose-700 hover:underline">
                پاک‌سازی فیلترها
              </button>
            )}

            {/* 1-Click List / Split Map / Map Switcher */}
            {mode === 'physical' && (
              <div className="inline-flex items-center bg-slate-100 rounded-lg p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                    viewMode === 'grid' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>لیست</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('split')}
                  className={`hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                    viewMode === 'split' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span>لیست + نقشه</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('map')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                    viewMode === 'map' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>نقشه</span>
                </button>
              </div>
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

      {/* Results Area: Grid, Split (List + Sticky Map), or Full Map */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <h3 className="text-lg font-bold text-slate-900">موردی با این فیلترها پیدا نشد</h3>
          <p className="text-sm text-slate-500">
            عبارت جست‌وجوی شما برای تکمیل محتوای شهر قم ثبت شد. می‌توانید فیلترها را تغییر دهید یا مکان مورد نظرتان را پیشنهاد کنید.
          </p>
          <div className="pt-2 flex justify-center gap-3">
            {hasFilters && (
              <button type="button" onClick={resetFilters} className="px-4 py-2 text-sm font-semibold border border-slate-300 rounded-lg">
                نمایش همه موارد
              </button>
            )}
            <Link to="/submit" className="px-4 py-2 text-sm font-semibold bg-teal-700 text-white rounded-lg">
              ثبت مکان یا کسب‌وکار
            </Link>
          </div>
        </div>
      ) : viewMode === 'map' && mode === 'physical' ? (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <LeafletMap markers={mapMarkers} heightClass="h-[560px]" zoom={13} />
        </div>
      ) : viewMode === 'split' && mode === 'physical' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {items.map((place) => (
                <PlaceCard key={place.id} place={place} />
              ))}
            </div>
            {page < totalPages && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => {
                    setAppendMode(true);
                    setPage((p) => p + 1);
                  }}
                  className="px-6 py-2.5 bg-white border border-slate-300 hover:border-teal-700 text-slate-800 text-sm font-semibold rounded-lg disabled:opacity-50"
                >
                  {loadingMore ? 'در حال بارگذاری...' : `نمایش بیشتر (${faNum(items.length)} از ${faNum(total)})`}
                </button>
              </div>
            )}
          </div>
          <div className="lg:col-span-5 lg:sticky lg:top-20 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800">نقشه نتایج فعلی ({faNum(mapMarkers.length)} مکان)</span>
              <Link to="/map" className="text-teal-700 font-semibold hover:underline">
                نقشه تمام‌صفحه
              </Link>
            </div>
            <LeafletMap markers={mapMarkers} heightClass="h-[540px]" zoom={13} />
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
            <div className="flex flex-col items-center gap-3 pt-4">
              {page < totalPages && (
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => {
                    setAppendMode(true);
                    setPage((p) => p + 1);
                  }}
                  className="px-6 py-2.5 bg-white border border-slate-300 hover:border-teal-700 text-slate-800 text-sm font-semibold rounded-lg disabled:opacity-50"
                >
                  {loadingMore ? 'در حال بارگذاری...' : `نمایش بیشتر (${faNum(items.length)} از ${faNum(total)})`}
                </button>
              )}
              <div className="flex justify-center flex-wrap gap-2">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setAppendMode(false);
                      setPage(p);
                    }}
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
            </div>
          )}
        </>
      )}

      {/* Mobile Floating Map / List Toggle Button */}
      {mode === 'physical' && items.length > 0 && (
        <button
          type="button"
          onClick={() => setViewMode((v) => (v === 'map' ? 'grid' : 'map'))}
          className="md:hidden fixed bottom-20 right-1/2 translate-x-1/2 z-30 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-teal-800 text-white text-xs font-bold shadow-lg"
        >
          {viewMode === 'map' ? (
            <>
              <LayoutGrid className="w-4 h-4" />
              <span>نمایش لیست</span>
            </>
          ) : (
            <>
              <MapIcon className="w-4 h-4" />
              <span>نمایش نقشه ({faNum(mapMarkers.length)})</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}
