import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Search, MapPin, Layers, ArrowLeft } from 'lucide-react';

interface HeroSectionProps {
  title?: string;
  subtitle?: string;
}

export const HeroSection: React.FC<HeroSectionProps> = ({ title, subtitle }) => {
  const {
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    selectedNeighborhood,
    setSelectedNeighborhood,
    categories,
    neighborhoods,
    navigateToView,
  } = useApp();

  const [localSearch, setLocalSearch] = useState(searchQuery);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchQuery(localSearch);
    navigateToView('explore');
  };

  const popularTags = [
    { label: 'تیمچه بازار کهنه', query: 'تیمچه' },
    { label: 'کافه‌های سالاریه', query: 'سالاریه', cat: 'food-cafe' },
    { label: 'سوهان اصیل قم', query: 'سوهان', cat: 'souvenirs' },
    { label: 'دریاچه نمک', query: 'دریاچه', cat: 'nature-recreation' },
    { label: 'مراکز خرید لوکس', cat: 'shopping' },
  ];

  return (
    <section className="relative min-h-[560px] lg:min-h-[620px] flex items-center justify-center text-white overflow-hidden bg-slate-900">
      <div className="absolute inset-0 z-0">
        <img
          src="/src/assets/images/hero_qom_skyline_1794248980296.jpg"
          alt="افق شهری و اماکن تاریخی قم"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-900/75 to-slate-900/50" />
      </div>

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center flex flex-col items-center">
        <div className="flex items-center gap-2 text-xs font-medium text-teal-300 tracking-wide mb-4">
          <span>دایرکتوری جامع گردشگری، اصناف و خدمات</span>
          <span aria-hidden="true">·</span>
          <span>پلتفرم رسمی کشف کهن‌شهر قم</span>
        </div>

        <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-black tracking-tight text-white leading-tight max-w-4xl mb-6 text-balance">
          {title || 'قم را مثل یک بومی کاربلد زندگی و کشف کنید'}
        </h1>

        <p className="text-sm sm:text-base md:text-lg text-slate-200/90 font-normal max-w-2xl mx-auto mb-10 leading-relaxed text-balance">
          {subtitle ||
            'راهنمای سریع و معتبر صدها مکان تاریخی، رستوران‌ها و کافه‌های دنج، مراکز خرید مدرن، سوهان‌پزی‌های اصیل و خدمات شهری با اطلاعات دقیق ساعات کاری و نظرات کاربران.'}
        </p>

        <div className="w-full max-w-3xl bg-white/95 backdrop-blur-md rounded-2xl p-2.5 sm:p-3 text-slate-800 shadow-xl border border-white/20">
          <form onSubmit={handleSearchSubmit} className="flex flex-col md:flex-row items-stretch gap-2">
            <div className="flex-1 relative flex items-center">
              <Search className="w-5 h-5 text-slate-400 absolute right-3 pointer-events-none" />
              <input
                type="text"
                placeholder="دنبال چه مکانی در قم می‌گردید؟ (مثلاً: کافه ارگ، سوهان حاج حسین...)"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                className="w-full pr-10 pl-3 py-3 text-sm bg-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 text-slate-900 placeholder:text-slate-400"
              />
            </div>

            <div className="relative md:w-48 flex items-center border-t md:border-t-0 md:border-r border-slate-200 pt-2 md:pt-0">
              <Layers className="w-4 h-4 text-slate-400 absolute right-3 pointer-events-none" />
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full pr-9 pl-3 py-3 text-xs sm:text-sm bg-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 text-slate-700 cursor-pointer"
              >
                <option value="all">همه دسته‌ها</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative md:w-48 flex items-center border-t md:border-t-0 md:border-r border-slate-200 pt-2 md:pt-0">
              <MapPin className="w-4 h-4 text-slate-400 absolute right-3 pointer-events-none" />
              <select
                value={selectedNeighborhood}
                onChange={(e) => setSelectedNeighborhood(e.target.value)}
                className="w-full pr-9 pl-3 py-3 text-xs sm:text-sm bg-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 text-slate-700 cursor-pointer"
              >
                <option value="all">همه محله‌ها</option>
                {neighborhoods.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="px-6 py-3.5 bg-teal-700 hover:bg-teal-800 text-white rounded-xl font-semibold text-sm transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-sm"
            >
              <span>جستجو</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </form>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-300">
          <span className="text-slate-400">جستجوهای پرطرفدار:</span>
          {popularTags.map((tag, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setSearchQuery(tag.query || '');
                setSelectedCategory(tag.cat || 'all');
                navigateToView('explore');
              }}
              className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white transition-colors"
            >
              {tag.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
