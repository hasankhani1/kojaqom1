import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { InteractiveQomMap } from '../common/InteractiveQomMap';
import {
  calcHaversineKm,
  formatDistancePersian,
  getPlaceTypeMeta,
  normalizePersian,
} from '../../utils/geoAndSearch';
import { MapPin, Navigation, Star, ChevronLeft, Store, Search, LocateFixed, X } from 'lucide-react';

export const MapView: React.FC = () => {
  const {
    places,
    owners,
    events,
    neighborhoods,
    categories,
    selectedCategory,
    setSelectedCategory,
    selectedNeighborhood,
    setSelectedNeighborhood,
    selectedPlaceType,
    setSelectedPlaceType,
    getNearbyPlaces,
    navigateToPlace,
    navigateToEvent,
    navigateToBrandProfile,
    navigateToView,
    trackPlaceInteraction,
  } = useApp();

  const [activePinPlaceId, setActivePinPlaceId] = useState<string>(places[0]?.id || '');
  const [showEventsOnMap, setShowEventsOnMap] = useState(true);
  const [mapSearch, setMapSearch] = useState('');
  const [radiusKm, setRadiusKm] = useState<number>(5);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number; label: string } | null>(
    null
  );
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  const HARAM_LAT = 34.6416;
  const HARAM_LNG = 50.8789;

  const handleUseMyLocation = () => {
    setGeoNotice(null);
    if (!navigator.geolocation) {
      setUserLocation({ lat: 34.6399, lng: 50.8759, label: 'موقعیت تقریبی مرکز شهر قم' });
      setGeoNotice('مرورگر موقعیت‌یاب را پشتیبانی نمی‌کند؛ مرکز شهر قم انتخاب شد.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const distFromQom = calcHaversineKm(HARAM_LAT, HARAM_LNG, latitude, longitude);
        if (distFromQom > 35) {
          setUserLocation({ lat: HARAM_LAT, lng: HARAM_LNG, label: 'مرکز شهر قم (شبیه‌سازی)' });
          setGeoNotice('موقعیت فعلی شما خارج از محدوده قم است؛ مرکز قم روی نقشه تنظیم شد.');
        } else {
          setUserLocation({ lat: latitude, lng: longitude, label: 'موقعیت فعلی شما' });
          setGeoNotice('موقعیت مکانی شما روی نقشه قم ثبت شد.');
        }
      },
      () => {
        setUserLocation({ lat: 34.6295, lng: 50.8615, label: 'موقعیت تقریبی بلوار امین' });
        setGeoNotice('دسترسی به GPS در دسترس نبود؛ موقعیت نمونه بلوار امین تنظیم شد.');
      },
      { timeout: 3500 }
    );
  };

  const mapPlaces = useMemo(() => {
    const q = normalizePersian(mapSearch);
    return places
      .filter((p) => p.status === 'published')
      .filter((p) => (selectedPlaceType === 'all' ? true : p.placeType === selectedPlaceType))
      .filter((p) => (selectedCategory === 'all' ? true : p.categoryId === selectedCategory))
      .filter((p) => (selectedNeighborhood === 'all' ? true : p.neighborhoodId === selectedNeighborhood))
      .filter((p) => {
        if (!q) return true;
        return normalizePersian(`${p.title} ${p.address} ${p.neighborhood}`).includes(q);
      })
      .filter((p) => {
        if (!userLocation) return true;
        return calcHaversineKm(userLocation.lat, userLocation.lng, p.lat, p.lng) <= radiusKm;
      });
  }, [
    places,
    mapSearch,
    selectedPlaceType,
    selectedCategory,
    selectedNeighborhood,
    userLocation,
    radiusKm,
  ]);

  const activePlace = mapPlaces.find((p) => p.id === activePinPlaceId) || mapPlaces[0] || places[0];
  const activeOwner = activePlace?.ownerId ? owners.find((o) => o.id === activePlace.ownerId) : undefined;
  const ownerSiblingBranches = activeOwner
    ? places.filter((p) => p.status === 'published' && p.ownerId === activeOwner.id && p.id !== activePlace.id)
    : [];

  const nearbyAroundActive = activePlace
    ? getNearbyPlaces(activePlace.lat, activePlace.lng, activePlace.id, radiusKm).slice(0, 4)
    : [];

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Top Map Filter Bar */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 z-20">
        <div className="max-w-7xl mx-auto space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigateToView('explore')}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors"
                aria-label="بازگشت"
              >
                <ChevronLeft className="w-4 h-4 rotate-180" />
              </button>
              <div>
                <h1 className="text-sm font-bold text-slate-900">نقشه تعاملی گردشگری، اصناف و رویدادهای قم</h1>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  نمایش {mapPlaces.length} مکان روی نقشه · زوم نزدیک پین‌ها را از خوشه‌بندی باز می‌کند
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleUseMyLocation}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-teal-700 hover:bg-teal-800 text-white transition-colors"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>موقعیت من / اطراف من</span>
              </button>
              {userLocation && (
                <button
                  type="button"
                  onClick={() => {
                    setUserLocation(null);
                    setGeoNotice(null);
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                >
                  حذف مرکز من
                </button>
              )}
              <button
                onClick={() => setShowEventsOnMap(!showEventsOnMap)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  showEventsOnMap
                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {showEventsOnMap ? 'رویدادها فعال' : 'نمایش رویدادها'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <input
                type="text"
                value={mapSearch}
                onChange={(e) => setMapSearch(e.target.value)}
                placeholder="جستجو در نقشه (نام مکان، محله، خیابان)..."
                className="w-full pr-8 pl-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2" />
              {mapSearch && (
                <button
                  type="button"
                  onClick={() => setMapSearch('')}
                  className="absolute left-2 top-2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={selectedPlaceType}
              onChange={(e) => setSelectedPlaceType(e.target.value as 'all' | 'landmark' | 'business' | 'service')}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 cursor-pointer"
            >
              <option value="all">همه نوع مکان‌ها</option>
              <option value="landmark">جاذبه‌های دیدنی</option>
              <option value="business">کسب‌وکارها و اصناف</option>
              <option value="service">خدمات شهری</option>
            </select>

            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 cursor-pointer"
            >
              <option value="all">همه دسته‌ها</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>

            <select
              value={selectedNeighborhood}
              onChange={(e) => setSelectedNeighborhood(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 cursor-pointer"
            >
              <option value="all">همه محله‌ها</option>
              {neighborhoods.map((n) => (
                <option key={n.id} value={n.id}>{n.name}</option>
              ))}
            </select>

            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[11px]">
              {[1.5, 3, 5, 10].map((km) => (
                <button
                  key={km}
                  type="button"
                  onClick={() => setRadiusKm(km)}
                  className={`px-2 py-1 rounded-md font-semibold tabular-nums ${
                    radiusKm === km ? 'bg-white text-teal-800 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  {km} کیلومتر
                </button>
              ))}
            </div>
          </div>

          {geoNotice && (
            <div className="text-[11px] font-medium text-teal-800 bg-teal-50 border border-teal-200 px-3 py-1.5 rounded-lg">
              {geoNotice}
            </div>
          )}
        </div>
      </div>

      {/* Map Viewport & Linked Drawer */}
      <div className="flex-1 flex flex-col lg:flex-row p-4 gap-4 max-w-7xl w-full mx-auto">
        {/* Synchronized Visible Places List (Desktop left rail / mobile below) */}
        <div className="w-full lg:w-72 bg-white rounded-xl border border-slate-200 p-3 flex flex-col max-h-[320px] lg:max-h-[640px] order-2 lg:order-1">
          <div className="px-1 pb-2 border-b border-slate-100 flex items-center justify-between text-xs font-bold text-slate-800">
            <span>فهرست مکان‌های نقشه</span>
            <span className="tabular-nums text-teal-700">{mapPlaces.length}</span>
          </div>
          <div className="overflow-y-auto space-y-1.5 pt-2 flex-1">
            {mapPlaces.map((p) => {
              const isSelected = activePlace?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActivePinPlaceId(p.id)}
                  className={`w-full p-2 rounded-lg text-right border transition-colors flex items-center gap-2.5 ${
                    isSelected
                      ? 'bg-teal-50 border-teal-400'
                      : 'bg-white border-slate-100 hover:bg-slate-50'
                  }`}
                >
                  <img
                    src={p.featuredImage}
                    alt={p.title}
                    className="w-11 h-11 rounded-lg object-cover shrink-0 bg-slate-100"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-900 truncate">{p.title}</div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {p.neighborhood} · {p.rating.toFixed(1)}
                    </div>
                  </div>
                </button>
              );
            })}
            {mapPlaces.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-6">
                مکانی با فیلتر فعلی روی نقشه یافت نشد.
              </p>
            )}
          </div>
        </div>

        <div className="flex-1 order-1 lg:order-2">
          <InteractiveQomMap
            places={mapPlaces}
            events={showEventsOnMap ? events : []}
            activePlaceId={activePlace?.id}
            centerCoords={
              userLocation
                ? userLocation
                : activePlace
                ? { lat: activePlace.lat, lng: activePlace.lng }
                : null
            }
            radiusKm={radiusKm}
            onSelectPlace={(id) => setActivePinPlaceId(id)}
            onSelectEvent={(ev) => navigateToEvent(ev.id)}
            heightClass="h-[440px] lg:h-[640px]"
          />
        </div>

        {/* Selected Place & Proximity Drawer */}
        {activePlace && (
          <div className="w-full lg:w-88 bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between shadow-sm text-right order-3">
            <div className="space-y-3.5">
              <div className="relative aspect-[16/9] rounded-xl overflow-hidden bg-slate-100">
                <img
                  src={activePlace.featuredImage}
                  alt={activePlace.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-900/80 backdrop-blur-md text-white text-xs flex items-center gap-1">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  <span className="tabular-nums font-bold">{activePlace.rating.toFixed(1)}</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className={`font-semibold ${getPlaceTypeMeta(activePlace.placeType).textColor}`}>
                    {getPlaceTypeMeta(activePlace.placeType).shortLabel} · {activePlace.neighborhood}
                  </span>
                  <span className="text-slate-500 tabular-nums">
                    تا حرم: {formatDistancePersian(calcHaversineKm(HARAM_LAT, HARAM_LNG, activePlace.lat, activePlace.lng))}
                  </span>
                </div>

                <h2 className="text-base font-bold text-slate-900 mb-1">{activePlace.title}</h2>
                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{activePlace.excerpt}</p>
                <div className="text-xs text-slate-500 mt-2 flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span>{activePlace.address}</span>
                </div>
              </div>

              {activeOwner && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => navigateToBrandProfile(activeOwner.id)}
                      className="font-bold text-slate-800 hover:text-teal-700 flex items-center gap-1.5"
                    >
                      <Store className="w-3.5 h-3.5 text-teal-700" />
                      <span>{activeOwner.brandName || activeOwner.name}</span>
                    </button>
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                      مالک تاییدشده
                    </span>
                  </div>
                  {ownerSiblingBranches.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {ownerSiblingBranches.map((branch) => (
                        <button
                          key={branch.id}
                          onClick={() => setActivePinPlaceId(branch.id)}
                          className="px-2 py-1 rounded-md bg-teal-50 hover:bg-teal-100 text-teal-800 text-[11px] font-medium border border-teal-200 transition-colors"
                        >
                          شعبه: {branch.neighborhood}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {nearbyAroundActive.length > 0 && (
                <div className="pt-3 border-t border-slate-100">
                  <div className="text-xs font-bold text-slate-800 mb-2">
                    دیدنی‌ها و کسب‌وکارهای اطراف:
                  </div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {nearbyAroundActive.map(({ place, distanceKm }) => (
                      <button
                        key={place.id}
                        onClick={() => setActivePinPlaceId(place.id)}
                        className="w-full p-2 rounded-lg border border-slate-100 hover:border-teal-500 bg-slate-50 flex items-center justify-between text-right transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-800 truncate">{place.title}</div>
                          <div className="text-[10px] text-slate-500">
                            {getPlaceTypeMeta(place.placeType).shortLabel}
                          </div>
                        </div>
                        <span className="text-[11px] font-bold text-teal-700 tabular-nums shrink-0 mr-2">
                          {formatDistancePersian(distanceKm)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 mt-4 border-t border-slate-100 flex items-center gap-2">
              <button
                onClick={() => navigateToPlace(activePlace.id)}
                className="flex-1 py-2.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold transition-colors text-center"
              >
                مشاهده اطلاعات کامل
              </button>

              <a
                href={`https://neshan.org/maps/@${activePlace.lat},${activePlace.lng},16z`}
                target="_blank"
                rel="noreferrer"
                onClick={() => trackPlaceInteraction(activePlace.id, 'map')}
                className="px-3 py-2.5 border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-medium transition-colors"
              >
                نشان
              </a>

              <a
                href={`https://www.google.com/maps/search/?api=1&query=${activePlace.lat},${activePlace.lng}`}
                target="_blank"
                rel="noreferrer"
                onClick={() => trackPlaceInteraction(activePlace.id, 'map')}
                className="p-2.5 border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg transition-colors"
                title="مسیریابی در گوگل مپ"
              >
                <Navigation className="w-4 h-4" />
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
