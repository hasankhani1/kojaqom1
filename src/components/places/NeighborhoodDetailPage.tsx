import React, { useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { PlaceCard } from './PlaceCard';
import { InteractiveQomMap } from '../common/InteractiveQomMap';
import { Breadcrumb } from '../ui/Primitives';
import { MapPin, CheckCircle2, ChevronLeft, Calendar, BookOpen, Layers, Landmark, Store } from 'lucide-react';

export const NeighborhoodDetailPage: React.FC = () => {
  const {
    neighborhoods,
    categories,
    selectedNeighborhoodId,
    places,
    events,
    articles,
    getNeighborhoodPlaceCount,
    navigateToNeighborhood,
    navigateToCategory,
    navigateToPlace,
    navigateToEvent,
    navigateToArticle,
    navigateToView,
    setSelectedNeighborhood,
  } = useApp();

  const neighborhood = neighborhoods.find((n) => n.id === selectedNeighborhoodId) || neighborhoods[0];
  const neighborhoodPlaces = places.filter(
    (p) =>
      p.status === 'published' &&
      (p.neighborhoodId === neighborhood.id || p.neighborhood === neighborhood.name)
  );
  const landmarksInNeighborhood = neighborhoodPlaces.filter((p) => p.placeType === 'landmark');
  const businessesInNeighborhood = neighborhoodPlaces.filter((p) => p.placeType !== 'landmark');

  const activeCategoriesInNeighborhood = useMemo(() => {
    const counts = new Map<string, number>();
    neighborhoodPlaces.forEach((p) => {
      counts.set(p.categoryId, (counts.get(p.categoryId) || 0) + 1);
    });
    return categories
      .filter((c) => counts.has(c.id))
      .map((c) => ({ category: c, count: counts.get(c.id) || 0 }));
  }, [categories, neighborhoodPlaces]);

  const neighborhoodEvents = events.filter(
    (e) => e.neighborhoodId === neighborhood.id || e.neighborhood === neighborhood.name
  );
  const neighborhoodArticles = articles.filter((a) => a.neighborhoodId === neighborhood.id);
  const otherNeighborhoods = neighborhoods.filter((n) => n.id !== neighborhood.id).slice(0, 4);

  return (
    <div className="min-h-screen bg-slate-50 py-8 text-right">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <Breadcrumb
          items={[
            { label: 'صفحه نخست', onClick: () => navigateToView('home') },
            { label: 'محله‌های قم', onClick: () => navigateToView('map') },
            { label: neighborhood.name },
          ]}
        />

        {/* Neighborhood Header + Map */}
        <header className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-700 mb-1">
                  <MapPin className="w-4 h-4" />
                  <span>راهنمای محله‌ای شهر قم</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black text-slate-900">{neighborhood.name}</h1>
              </div>

              <button
                onClick={() => {
                  setSelectedNeighborhood(neighborhood.id);
                  navigateToView('map');
                }}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg self-start"
              >
                نقشه تمام‌صفحه محله
              </button>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">{neighborhood.description}</p>

            <div className="pt-4 border-t border-slate-100">
              <div className="text-xs font-bold text-slate-700 mb-2">نقاط شاخص و معروف این محله:</div>
              <div className="flex flex-wrap gap-3">
                {neighborhood.highlights.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-1.5 text-xs text-slate-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <InteractiveQomMap
              places={neighborhoodPlaces}
              events={neighborhoodEvents}
              centerCoords={{ lat: neighborhood.lat, lng: neighborhood.lng, label: neighborhood.name }}
              radiusKm={2.5}
              onSelectPlace={(id) => navigateToPlace(id)}
              onSelectEvent={(ev) => navigateToEvent(ev.id)}
              heightClass="h-[260px]"
            />
          </div>
        </header>

        {/* Active Categories in Neighborhood */}
        {activeCategoriesInNeighborhood.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Layers className="w-4 h-4 text-teal-700" />
              <h2>دسته‌بندی‌های فعال در محله {neighborhood.name}</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {activeCategoriesInNeighborhood.map(({ category, count }) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => navigateToCategory(category.id)}
                  className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-teal-50 border border-slate-200 hover:border-teal-400 text-xs font-semibold text-slate-800 flex items-center gap-2 transition-colors"
                >
                  <span>{category.title}</span>
                  <span className="text-[11px] font-bold text-teal-700 tabular-nums">({count})</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Landmarks in Neighborhood */}
        {landmarksInNeighborhood.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Landmark className="w-5 h-5 text-amber-600" />
                <h2 className="text-lg font-bold text-slate-900">جاذبه‌های دیدنی و تاریخی در {neighborhood.name}</h2>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">{landmarksInNeighborhood.length} جاذبه</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {landmarksInNeighborhood.map((place) => (
                <PlaceCard key={place.id} place={place} />
              ))}
            </div>
          </section>
        )}

        {/* Businesses & Services in Neighborhood */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Store className="w-5 h-5 text-teal-700" />
              <h2 className="text-lg font-bold text-slate-900">کسب‌وکارها، کافه‌ها و خدمات {neighborhood.name}</h2>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">{businessesInNeighborhood.length} مورد فعال</span>
          </div>

          {businessesInNeighborhood.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {businessesInNeighborhood.map((place) => (
                <PlaceCard key={place.id} place={place} />
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              در حال حاضر کسب‌وکار تاییدشده دیگری در این محله ثبت نشده است.
            </div>
          )}
        </section>

        {/* Events & Articles in this Neighborhood */}
        {(neighborhoodEvents.length > 0 || neighborhoodArticles.length > 0) && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-200">
            {neighborhoodEvents.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Calendar className="w-4 h-4 text-rose-600" />
                  <span>رویدادهای پیش‌رو در {neighborhood.name}</span>
                </div>
                {neighborhoodEvents.map((ev) => (
                  <button
                    key={ev.id}
                    onClick={() => navigateToEvent(ev.id)}
                    className="w-full p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-100 text-right transition-colors block"
                  >
                    <div className="text-xs font-bold text-slate-900">{ev.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {ev.dateLabel} · {ev.locationName}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {neighborhoodArticles.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <BookOpen className="w-4 h-4 text-teal-700" />
                  <span>راهنماهای مرتبط با این محله</span>
                </div>
                {neighborhoodArticles.map((art) => (
                  <button
                    key={art.id}
                    onClick={() => navigateToArticle(art.id)}
                    className="w-full p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-100 text-right transition-colors block"
                  >
                    <div className="text-xs font-bold text-slate-900">{art.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{art.excerpt}</div>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Other Neighborhoods */}
        <section className="pt-6 border-t border-slate-200">
          <h2 className="text-lg font-bold text-slate-900 mb-4">محله‌های دیگر شهر قم</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {otherNeighborhoods.map((item) => (
              <button
                key={item.id}
                onClick={() => navigateToNeighborhood(item.id)}
                className="p-4 bg-white rounded-xl border border-slate-200 hover:border-teal-600 text-right transition-all group flex items-center justify-between"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900 group-hover:text-teal-700">{item.name}</div>
                  <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                    {getNeighborhoodPlaceCount(item.id)} مکان فعال
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-slate-400 group-hover:text-teal-700" />
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
