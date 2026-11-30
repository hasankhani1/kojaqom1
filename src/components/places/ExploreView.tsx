import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { PlaceCard } from './PlaceCard';
import { InteractiveQomMap } from '../common/InteractiveQomMap';
import { Drawer, Pagination } from '../ui/Primitives';
import { calcHaversineKm, normalizePersian } from '../../utils/geoAndSearch';
import {
  Search,
  SlidersHorizontal,
  X,
  RotateCcw,
  LayoutGrid,
  List,
  Map,
  Columns2,
  Star,
} from 'lucide-react';

export const ExploreView: React.FC = () => {
  const {
    places,
    events,
    categories,
    neighborhoods,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    selectedSubcategory,
    setSelectedSubcategory,
    selectedNeighborhood,
    setSelectedNeighborhood,
    selectedPlaceType,
    setSelectedPlaceType,
    selectedPriceLevel,
    setSelectedPriceLevel,
    minRating,
    setMinRating,
    filterOnlyOpen,
    setFilterOnlyOpen,
    sortBy,
    setSortBy,
    searchSettings,
    isPlaceOpenNow,
    navigateToView,
    navigateToPlace,
    navigateToCategory,
  } = useApp();

  const [viewLayout, setViewLayout] = useState<'grid' | 'list' | 'split'>('grid');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [hoveredPlaceId, setHoveredPlaceId] = useState<string | null>(null);
  const [radiusTarget, setRadiusTarget] = useState<string>('none');
  const [radiusKm, setRadiusKm] = useState<number>(3);

  const activeCatObj = categories.find((c) => c.id === selectedCategory);

  const radiusCenter = useMemo(() => {
    if (radiusTarget === 'none') return null;
    if (radiusTarget.startsWith('neighborhood:')) {
      const id = radiusTarget.replace('neighborhood:', '');
      const n = neighborhoods.find((item) => item.id === id);
      return n ? { lat: n.lat, lng: n.lng, label: n.name, id: n.id, kind: 'neighborhood' as const } : null;
    }
    if (radiusTarget.startsWith('place:')) {
      const id = radiusTarget.replace('place:', '');
      const p = places.find((item) => item.id === id);
      return p ? { lat: p.lat, lng: p.lng, label: p.title, id: p.id, kind: 'place' as const } : null;
    }
    return null;
  }, [radiusTarget, neighborhoods, places]);

  // Search-driven proximity suggestion when user searches a landmark, place, or neighborhood
  const searchProximitySuggestion = useMemo(() => {
    const normQuery = normalizePersian(searchQuery);
    if (normQuery.length < 2 || radiusTarget !== 'none') return null;

    const matchedPlace = places.find(
      (p) =>
        p.status === 'published' &&
        (normalizePersian(p.title).includes(normQuery) ||
          (p.brandName && normalizePersian(p.brandName).includes(normQuery)))
    );
    if (matchedPlace) {
      return {
        targetKey: `place:${matchedPlace.id}`,
        label: matchedPlace.title,
        kind: 'place' as const,
      };
    }

    const matchedNeighborhood = neighborhoods.find((n) =>
      normalizePersian(n.name).includes(normQuery)
    );
    if (matchedNeighborhood) {
      return {
        targetKey: `neighborhood:${matchedNeighborhood.id}`,
        label: `محله ${matchedNeighborhood.name}`,
        kind: 'neighborhood' as const,
      };
    }

    return null;
  }, [searchQuery, radiusTarget, places, neighborhoods]);

  const filteredPlaces = useMemo(() => {
    const normQuery = normalizePersian(searchQuery);

    return places
      .filter((place) => place.status === 'published')
      .filter((place) => (selectedPlaceType === 'all' ? true : place.placeType === selectedPlaceType))
      .filter((place) => {
        if (!normQuery) return true;
        const haystack = normalizePersian(
          `${place.title} ${place.description} ${place.address} ${place.neighborhood} ${place.brandName || ''} ${place.amenities.join(' ')}`
        );
        return haystack.includes(normQuery);
      })
      .filter((place) => {
        if (selectedCategory === 'all') return true;
        return place.categoryId === selectedCategory;
      })
      .filter((place) => {
        if (selectedSubcategory === 'all' || selectedCategory === 'all') return true;
        return place.subcategoryId === selectedSubcategory;
      })
      .filter((place) => {
        if (selectedNeighborhood === 'all') return true;
        return place.neighborhoodId === selectedNeighborhood;
      })
      .filter((place) => {
        if (selectedPriceLevel === 'all') return true;
        return place.priceLevel === selectedPriceLevel;
      })
      .filter((place) => (minRating > 0 ? place.rating >= minRating : true))
      .filter((place) => {
        if (!filterOnlyOpen) return true;
        return isPlaceOpenNow(place).isOpen;
      })
      .map((place) => {
        const distanceKm = radiusCenter
          ? calcHaversineKm(radiusCenter.lat, radiusCenter.lng, place.lat, place.lng)
          : undefined;
        return { place, distanceKm };
      })
      .filter((item) => {
        if (!radiusCenter || typeof item.distanceKm !== 'number') return true;
        return item.distanceKm <= radiusKm;
      })
      .sort((a, b) => {
        if (sortBy === 'distance' && typeof a.distanceKm === 'number' && typeof b.distanceKm === 'number') {
          return a.distanceKm - b.distanceKm;
        }
        if (sortBy === 'rating') return b.place.rating - a.place.rating;
        if (sortBy === 'reviews') return b.place.reviewCount - a.place.reviewCount;
        if (sortBy === 'views') return b.place.viewsCount - a.place.viewsCount;
        // Relevance boost if query matches title directly
        if (normQuery) {
          const aMatch = normalizePersian(a.place.title).includes(normQuery) ? 1 : 0;
          const bMatch = normalizePersian(b.place.title).includes(normQuery) ? 1 : 0;
          if (aMatch !== bMatch) return bMatch - aMatch;
        }
        return (b.place.isPromoted ? 2 : b.place.isFeatured ? 1 : 0) - (a.place.isPromoted ? 2 : a.place.isFeatured ? 1 : 0);
      });
  }, [
    places,
    searchQuery,
    selectedPlaceType,
    selectedCategory,
    selectedSubcategory,
    selectedNeighborhood,
    selectedPriceLevel,
    minRating,
    filterOnlyOpen,
    sortBy,
    isPlaceOpenNow,
    radiusCenter,
    radiusKm,
  ]);

  const perPage = viewLayout === 'split' ? 12 : searchSettings.resultsPerPage || 6;
  const totalPages = Math.max(1, Math.ceil(filteredPlaces.length / perPage));

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    selectedPlaceType,
    selectedCategory,
    selectedSubcategory,
    selectedNeighborhood,
    selectedPriceLevel,
    minRating,
    filterOnlyOpen,
    sortBy,
    radiusTarget,
    radiusKm,
    perPage,
  ]);

  const paginatedPlaces = useMemo(() => {
    const start = (currentPage - 1) * perPage;
    return filteredPlaces.slice(start, start + perPage);
  }, [filteredPlaces, currentPage, perPage]);

  const resetAllFilters = () => {
    setSearchQuery('');
    setSelectedPlaceType('all');
    setSelectedCategory('all');
    setSelectedSubcategory('all');
    setSelectedNeighborhood('all');
    setSelectedPriceLevel('all');
    setMinRating(0);
    setFilterOnlyOpen(false);
    setRadiusTarget('none');
    setSortBy('featured');
  };

  const hasActiveFilters =
    searchQuery ||
    selectedPlaceType !== 'all' ||
    selectedCategory !== 'all' ||
    selectedSubcategory !== 'all' ||
    selectedNeighborhood !== 'all' ||
    selectedPriceLevel !== 'all' ||
    minRating > 0 ||
    radiusTarget !== 'none' ||
    filterOnlyOpen;

  return (
    <div className="min-h-screen bg-slate-50 py-8 text-right">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb & Title */}
        <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
              <button onClick={() => navigateToView('home')} className="hover:text-teal-700">
                صفحه نخست
              </button>
              <span aria-hidden="true">/</span>
              <span className="text-slate-800 font-medium">کشف مکان‌ها، جاذبه‌ها و اصناف قم</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              جستجو و کشف مکان‌ها روی لیست و نقشه
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {/* View Layout Toggle (Grid / List / Split Map+Cards) */}
            <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
              <button
                onClick={() => setViewLayout('grid')}
                className={`p-1.5 rounded transition-colors ${
                  viewLayout === 'grid' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-900'
                }`}
                title="نمای شبکه‌ای"
                aria-label="نمای شبکه‌ای"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewLayout('list')}
                className={`p-1.5 rounded transition-colors ${
                  viewLayout === 'list' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-900'
                }`}
                title="نمای لیستی"
                aria-label="نمای لیستی"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewLayout('split')}
                className={`px-2 py-1.5 rounded text-xs font-semibold flex items-center gap-1 transition-colors ${
                  viewLayout === 'split' ? 'bg-teal-700 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
                title="نمای هم‌زمان کارت و نقشه"
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">کارت + نقشه</span>
              </button>
            </div>

            <button
              onClick={() => setMobileFilterOpen(!mobileFilterOpen)}
              className="md:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-700"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>فیلترها</span>
            </button>

            <button
              onClick={() => navigateToView('map')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors"
            >
              <Map className="w-4 h-4 text-teal-700" />
              <span>نقشه تمام‌صفحه</span>
            </button>
          </div>
        </div>

        {/* Place Type Cross-Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          {[
            { id: 'all', label: 'همه مکان‌ها' },
            { id: 'landmark', label: 'جاذبه‌های دیدنی و تاریخی' },
            { id: 'business', label: 'کسب‌وکارها، کافه و اصناف' },
            { id: 'service', label: 'هتل‌ها و خدمات شهری' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedPlaceType(tab.id as 'all' | 'landmark' | 'business' | 'service')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                selectedPlaceType === tab.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Filter bar */}
        <div className={`bg-white rounded-xl border border-slate-200 p-4 mb-6 shadow-2xs ${mobileFilterOpen ? 'block' : 'hidden md:block'}`}>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-4 relative">
              <input
                type="text"
                placeholder="جستجو بر اساس نام، برند، آدرس یا ویژگی..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pr-9 pl-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white text-slate-900"
              />
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute left-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {searchSettings.enableCategoryFilter && (
              <div className="md:col-span-3">
                <select
                  value={selectedCategory}
                  onChange={(e) => {
                    setSelectedCategory(e.target.value);
                    setSelectedSubcategory('all');
                  }}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 text-slate-700 cursor-pointer"
                >
                  <option value="all">همه دسته‌بندی‌ها</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {searchSettings.enableNeighborhoodFilter && (
              <div className="md:col-span-3">
                <select
                  value={selectedNeighborhood}
                  onChange={(e) => setSelectedNeighborhood(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 text-slate-700 cursor-pointer"
                >
                  <option value="all">همه محله‌های قم</option>
                  {neighborhoods.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="md:col-span-2">
              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'featured' | 'rating' | 'reviews' | 'views' | 'distance')
                }
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 text-slate-700 cursor-pointer"
              >
                <option value="featured">پیشنهادی و ویژه</option>
                <option value="rating">بالاترین امتیاز</option>
                <option value="reviews">بیشترین نظرات</option>
                <option value="views">پربازدیدترین</option>
                {radiusCenter && <option value="distance">نزدیک‌ترین فاصله</option>}
              </select>
            </div>
          </div>

          {/* Search-Driven Proximity Suggestion Banner */}
          {searchProximitySuggestion && (
            <div className="mt-3 p-3 rounded-lg bg-teal-50 border border-teal-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="text-teal-900">
                می‌خواهید جاذبه‌ها، کافه‌ها و کسب‌وکارهای اطراف{' '}
                <strong>{searchProximitySuggestion.label}</strong> را روی کارت و نقشه ببینید؟
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setRadiusTarget(searchProximitySuggestion.targetKey);
                  setRadiusKm(2.5);
                  setSortBy('distance');
                  setViewLayout('split');
                }}
                className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg shrink-0 transition-colors"
              >
                مشاهده اطراف {searchProximitySuggestion.label} (شعاع ۲.۵ کیلومتر + نقشه)
              </button>
            </div>
          )}

          {/* Geo-Radius Proximity Bar (Neighborhood OR Place/Landmark) */}
          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-slate-700">جستجو در اطراف نقطه یا محله:</span>
            <select
              value={radiusTarget}
              onChange={(e) => {
                setRadiusTarget(e.target.value);
                if (e.target.value !== 'none') setSortBy('distance');
              }}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 cursor-pointer max-w-xs"
            >
              <option value="none">بدون محدودیت شعاع</option>
              <optgroup label="جاذبه‌ها و مکان‌های شاخص قم">
                {places
                  .filter((p) => p.status === 'published')
                  .map((p) => (
                    <option key={p.id} value={`place:${p.id}`}>
                      اطراف {p.title}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="محله‌های شهر قم">
                {neighborhoods.map((n) => (
                  <option key={n.id} value={`neighborhood:${n.id}`}>
                    اطراف محله {n.name}
                  </option>
                ))}
              </optgroup>
            </select>

            {radiusTarget !== 'none' && (
              <div className="flex flex-wrap items-center gap-1.5">
                {[1.5, 2.5, 4, 6].map((km) => (
                  <button
                    key={km}
                    onClick={() => setRadiusKm(km)}
                    className={`px-2.5 py-1 rounded-md font-medium tabular-nums ${
                      radiusKm === km ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    شعاع {km} کیلومتر
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Subcategories strip if category is selected */}
          {searchSettings.enableSubcategoryFilter && activeCatObj && activeCatObj.subcategories.length > 0 && (
            <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-500 font-medium ml-1">زیردسته‌ها:</span>
                <button
                  onClick={() => setSelectedSubcategory('all')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    selectedSubcategory === 'all' ? 'bg-teal-700 text-white font-semibold' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  همه
                </button>
                {activeCatObj.subcategories.map((sub) => (
                  <button
                    key={sub.id}
                    onClick={() => setSelectedSubcategory(sub.id)}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      selectedSubcategory === sub.id ? 'bg-teal-700 text-white font-semibold' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {sub.title}
                  </button>
                ))}
              </div>
              <button
                onClick={() => navigateToCategory(activeCatObj.id)}
                className="text-teal-700 hover:text-teal-900 font-semibold text-[11px]"
              >
                مشاهده صفحه اختصاصی این دسته
              </button>
            </div>
          )}

          {/* Secondary filter strip */}
          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {searchSettings.enableOpenNowFilter && (
                <button
                  type="button"
                  onClick={() => setFilterOnlyOpen(!filterOnlyOpen)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors flex items-center gap-1.5 ${
                    filterOnlyOpen
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${filterOnlyOpen ? 'bg-emerald-600' : 'bg-slate-400'}`} />
                  <span>فقط مکان‌های باز الان</span>
                </button>
              )}

              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                {[
                  { val: 0, label: 'همه امتیازها' },
                  { val: 4, label: '۴+ ستاره' },
                  { val: 4.5, label: '۴.۵+ عالی' },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setMinRating(opt.val)}
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors flex items-center gap-1 ${
                      minRating === opt.val
                        ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.val > 0 && <Star className="w-3 h-3 fill-amber-400 text-amber-400" />}
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>

              {searchSettings.enablePriceFilter && (
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                  {[
                    { id: 'all', label: 'همه قیمت‌ها' },
                    { id: 'economic', label: 'اقتصادی' },
                    { id: 'moderate', label: 'متوسط' },
                    { id: 'upscale', label: 'لوکس' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      onClick={() => setSelectedPriceLevel(item.id)}
                      className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                        selectedPriceLevel === item.id
                          ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-3">
              {hasActiveFilters && (
                <button
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-600 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>پاکسازی فیلترها</span>
                </button>
              )}

              <span className="text-slate-500 font-medium tabular-nums">
                نمایش {paginatedPlaces.length} از {filteredPlaces.length} مکان
              </span>
            </div>
          </div>
        </div>

        {/* Mobile Filter Drawer */}
        <Drawer
          open={mobileFilterOpen}
          onClose={() => setMobileFilterOpen(false)}
          title="فیلترهای جستجو و اکتشاف"
        >
          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">عبارت جستجو</label>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="نام مکان، برند یا آدرس..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">دسته‌بندی</label>
              <select
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value);
                  setSelectedSubcategory('all');
                }}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="all">همه دسته‌بندی‌ها</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">محله قم</label>
              <select
                value={selectedNeighborhood}
                onChange={(e) => setSelectedNeighborhood(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="all">همه محله‌ها</option>
                {neighborhoods.map((n) => (
                  <option key={n.id} value={n.id}>{n.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">حداقل امتیاز</label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { val: 0, label: 'همه' },
                  { val: 4, label: '۴+ ستاره' },
                  { val: 4.5, label: '۴.۵+ عالی' },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setMinRating(opt.val)}
                    className={`py-2 rounded-lg border font-semibold ${
                      minRating === opt.val
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFilterOnlyOpen(!filterOnlyOpen)}
              className={`w-full py-2.5 rounded-xl border font-bold ${
                filterOnlyOpen
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              {filterOnlyOpen ? 'فقط مکان‌های باز فعال است' : 'فیلتر فقط مکان‌های باز الان'}
            </button>
            <div className="pt-2 flex gap-2">
              <button
                type="button"
                onClick={resetAllFilters}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 font-bold text-slate-600"
              >
                پاکسازی
              </button>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-teal-700 text-white font-bold"
              >
                مشاهده {filteredPlaces.length} نتیجه
              </button>
            </div>
          </div>
        </Drawer>

        {/* Results: Split Map+Cards OR Grid/List */}
        {paginatedPlaces.length > 0 ? (
          viewLayout === 'split' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-6 space-y-4 max-h-[680px] overflow-y-auto pl-1">
                {paginatedPlaces.map(({ place, distanceKm }) => (
                  <PlaceCard
                    key={place.id}
                    place={place}
                    layout="list"
                    distanceKm={distanceKm}
                    isHighlighted={hoveredPlaceId === place.id}
                    onHoverPlace={setHoveredPlaceId}
                  />
                ))}
              </div>
              <div className="lg:col-span-6 lg:sticky lg:top-20">
                <InteractiveQomMap
                  places={filteredPlaces.map((item) => item.place)}
                  events={events}
                  activePlaceId={radiusCenter?.kind === 'place' ? radiusCenter.id : undefined}
                  highlightedPlaceId={hoveredPlaceId}
                  centerCoords={
                    radiusCenter
                      ? {
                          lat: radiusCenter.lat,
                          lng: radiusCenter.lng,
                          label: `مرکز: ${radiusCenter.label}`,
                        }
                      : null
                  }
                  radiusKm={radiusCenter ? radiusKm : undefined}
                  onSelectPlace={(id) => navigateToPlace(id)}
                  onSelectEvent={() => navigateToView('events')}
                  heightClass="h-[520px] lg:h-[660px]"
                />
              </div>
            </div>
          ) : (
            <>
              <div
                className={
                  viewLayout === 'grid'
                    ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6'
                    : 'flex flex-col gap-4'
                }
              >
                {paginatedPlaces.map(({ place, distanceKm }) => (
                  <PlaceCard
                    key={place.id}
                    place={place}
                    layout={viewLayout}
                    distanceKm={distanceKm}
                  />
                ))}
              </div>

              <div className="mt-8">
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  totalItems={filteredPlaces.length}
                  onPageChange={(page) => {
                    setCurrentPage(page);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              </div>
            </>
          )
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-lg mx-auto my-8">
            <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center mx-auto text-slate-400 mb-4">
              <Search className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-2">
              مکانی با مشخصات انتخابی شما یافت نشد
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed mb-6">
              می‌توانید شعاع جستجو را افزایش دهید، کلمه جستجو را کوتاه‌تر کنید یا فیلترها را پاک کنید.
            </p>
            <button
              onClick={resetAllFilters}
              className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg transition-colors"
            >
              نمایش همه مکان‌های شهر قم
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
