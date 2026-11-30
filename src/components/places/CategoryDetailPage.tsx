import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { PlaceCard } from './PlaceCard';
import { Breadcrumb, EmptyState, StatusBadge } from '../ui/Primitives';
import { Layers, ChevronLeft, Compass, BookOpen, MapPin, Star, Sparkles } from 'lucide-react';

export const CategoryDetailPage: React.FC = () => {
  const {
    categories,
    places,
    articles,
    neighborhoods,
    selectedCategory,
    selectedSubcategory,
    setSelectedSubcategory,
    getCategoryPlaceCount,
    getSubcategoryPlaceCount,
    navigateToCategory,
    navigateToArticle,
    navigateToView,
  } = useApp();

  const category = categories.find((c) => c.id === selectedCategory) || categories[0];
  const [neighborhoodFilter, setNeighborhoodFilter] = useState<string>('all');
  const [sortMode, setSortMode] = useState<'featured' | 'rating' | 'reviews'>('featured');
  const [onlyTopRated, setOnlyTopRated] = useState(false);

  const categoryPlaces = useMemo(() => {
    return places
      .filter((p) => p.status === 'published' && p.categoryId === category.id)
      .filter((p) => (selectedSubcategory === 'all' ? true : p.subcategoryId === selectedSubcategory))
      .filter((p) => (neighborhoodFilter === 'all' ? true : p.neighborhoodId === neighborhoodFilter))
      .filter((p) => (onlyTopRated ? p.rating >= 4.5 : true))
      .sort((a, b) => {
        if (sortMode === 'rating') return b.rating - a.rating;
        if (sortMode === 'reviews') return b.reviewCount - a.reviewCount;
        return (b.isPromoted ? 2 : b.isFeatured ? 1 : 0) - (a.isPromoted ? 2 : a.isFeatured ? 1 : 0);
      });
  }, [places, category.id, selectedSubcategory, neighborhoodFilter, onlyTopRated, sortMode]);

  const highlightedPlaces = useMemo(() => {
    return places
      .filter((p) => p.status === 'published' && p.categoryId === category.id && (p.isFeatured || p.isPromoted))
      .slice(0, 3);
  }, [places, category.id]);

  const activeNeighborhoodIds = useMemo(() => {
    const ids = new Set(places.filter((p) => p.status === 'published' && p.categoryId === category.id).map((p) => p.neighborhoodId));
    return neighborhoods.filter((n) => ids.has(n.id));
  }, [places, neighborhoods, category.id]);

  const relatedArticles = useMemo(() => {
    const catPlaceIds = new Set(places.filter((p) => p.categoryId === category.id).map((p) => p.id));
    const matched = articles.filter(
      (a) =>
        a.relatedPlaceIds?.some((id) => catPlaceIds.has(id)) ||
        a.category.includes(category.title.split(' ')[0])
    );
    return (matched.length > 0 ? matched : articles).slice(0, 3);
  }, [articles, places, category]);

  const relatedCategories = categories.filter((c) => c.id !== category.id).slice(0, 4);

  return (
    <div className="min-h-screen bg-slate-50 py-8 text-right">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <Breadcrumb
          items={[
            { label: 'صفحه نخست', onClick: () => navigateToView('home') },
            { label: 'مکان‌ها و اصناف', onClick: () => navigateToView('explore') },
            { label: category.title },
          ]}
        />

        {/* Distinct Visual Category Banner */}
        <header className="bg-slate-900 text-white rounded-2xl overflow-hidden border border-slate-800 shadow-sm relative">
          <div className="p-6 sm:p-8 lg:p-10 space-y-5 relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-teal-300 mb-2">
                  <Layers className="w-4 h-4" />
                  <span>راهنمای تخصصی دسته‌بندی شهر قم</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                  {category.title}
                </h1>
              </div>
              <StatusBadge tone="teal" className="bg-teal-800/80 text-teal-100 border-teal-700 self-start">
                <span className="tabular-nums">{getCategoryPlaceCount(category.id)} مکان فعال در این شاخه</span>
              </StatusBadge>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed max-w-3xl">{category.description}</p>

            {/* Subcategories */}
            {category.subcategories.length > 0 && (
              <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedSubcategory('all')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    selectedSubcategory === 'all'
                      ? 'bg-teal-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  همه زیردسته‌ها
                </button>
                {category.subcategories.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSelectedSubcategory(sub.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors tabular-nums ${
                      selectedSubcategory === sub.id
                        ? 'bg-teal-600 text-white font-semibold'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {sub.title} ({getSubcategoryPlaceCount(category.id, sub.id)})
                  </button>
                ))}
              </div>
            )}
          </div>
        </header>

        {/* Category Selected Picks */}
        {highlightedPlaces.length > 0 && selectedSubcategory === 'all' && neighborhoodFilter === 'all' && (
          <section className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Sparkles className="w-4 h-4 text-amber-600" />
              <h2>مکان‌های منتخب در {category.title}</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {highlightedPlaces.map((place) => (
                <PlaceCard key={place.id} place={place} />
              ))}
            </div>
          </section>
        )}

        {/* Dedicated Category Filters (Neighborhood + Sort + Top Rated) */}
        <section className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-700 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-teal-700" />
              <span>محله:</span>
            </span>
            <select
              value={neighborhoodFilter}
              onChange={(e) => setNeighborhoodFilter(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="all">همه محله‌های دارای این دسته</option>
              {activeNeighborhoodIds.map((n) => (
                <option key={n.id} value={n.id}>{n.name}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setOnlyTopRated(!onlyTopRated)}
              className={`px-3 py-1.5 rounded-lg border font-semibold inline-flex items-center gap-1 ${
                onlyTopRated
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              <span>امتیاز ۴.۵ به بالا</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-500">مرتب‌سازی:</span>
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as 'featured' | 'rating' | 'reviews')}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="featured">پیشنهاد کجاقم</option>
              <option value="rating">بالاترین امتیاز</option>
              <option value="reviews">بیشترین نظر</option>
            </select>
            <span className="text-slate-500 tabular-nums mr-2">
              {categoryPlaces.length} نتیجه
            </span>
          </div>
        </section>

        {/* Category Places Grid */}
        {categoryPlaces.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {categoryPlaces.map((place) => (
              <PlaceCard key={place.id} place={place} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Compass className="w-6 h-6" />}
            title="موردی با این فیلتر یافت نشد"
            description="فیلتر محله یا زیردسته را تغییر دهید تا تمام مکان‌های این بخش نمایش داده شوند."
            actionLabel={`نمایش همه مکان‌های ${category.title}`}
            onAction={() => {
              setSelectedSubcategory('all');
              setNeighborhoodFilter('all');
              setOnlyTopRated(false);
            }}
          />
        )}

        {/* Related Guides & Articles for Category */}
        {relatedArticles.length > 0 && (
          <section className="pt-6 border-t border-slate-200 space-y-4">
            <div className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <BookOpen className="w-5 h-5 text-teal-700" />
              <h2>مقالات و راهنمای مرتبط با این دسته‌بندی</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {relatedArticles.map((art) => (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => navigateToArticle(art.id)}
                  className="bg-white rounded-2xl border border-slate-200 hover:border-teal-600 p-4 text-right transition-all group flex flex-col justify-between"
                >
                  <div>
                    <div className="text-[11px] font-semibold text-teal-700 mb-1">
                      {art.category} · <span className="tabular-nums">{art.readTimeMinutes}</span> دقیقه مطالعه
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-teal-700 line-clamp-2">
                      {art.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1.5 line-clamp-2 leading-relaxed">{art.excerpt}</p>
                  </div>
                  <span className="text-xs font-bold text-teal-700 mt-3 inline-flex items-center gap-1">
                    <span>مطالعه راهنما</span>
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Related Categories */}
        <section className="pt-6 border-t border-slate-200">
          <h2 className="text-lg font-bold text-slate-900 mb-4">سایر دسته‌بندی‌های مرتبط</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {relatedCategories.map((rel) => (
              <button
                key={rel.id}
                onClick={() => navigateToCategory(rel.id)}
                className="p-4 bg-white rounded-xl border border-slate-200 hover:border-teal-600 text-right transition-all group flex items-center justify-between"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900 group-hover:text-teal-700">
                    {rel.title}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                    {getCategoryPlaceCount(rel.id)} مکان فعال
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-slate-400 group-hover:text-teal-700 group-hover:-translate-x-1 transition-all" />
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
