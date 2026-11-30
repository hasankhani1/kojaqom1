import React from 'react';
import { useApp } from '../../context/AppContext';
import {
  Landmark,
  Utensils,
  ShoppingBag,
  Sparkles,
  Compass,
  Briefcase,
  ChevronLeft,
} from 'lucide-react';

interface CategoryGridProps {
  title?: string;
  subtitle?: string;
  itemLimit?: number;
}

export const CategoryGrid: React.FC<CategoryGridProps> = ({ title, subtitle, itemLimit = 6 }) => {
  const { categories, getCategoryPlaceCount, navigateToCategory } = useApp();

  const getCategoryIcon = (iconName: string) => {
    switch (iconName) {
      case 'Landmark':
        return <Landmark className="w-6 h-6 text-teal-700" />;
      case 'Utensils':
        return <Utensils className="w-6 h-6 text-amber-700" />;
      case 'ShoppingBag':
        return <ShoppingBag className="w-6 h-6 text-sky-700" />;
      case 'Sparkles':
        return <Sparkles className="w-6 h-6 text-yellow-700" />;
      case 'Compass':
        return <Compass className="w-6 h-6 text-emerald-700" />;
      case 'Briefcase':
        return <Briefcase className="w-6 h-6 text-indigo-700" />;
      default:
        return <Compass className="w-6 h-6 text-teal-700" />;
    }
  };

  const getBgClass = (iconName: string) => {
    switch (iconName) {
      case 'Landmark':
        return 'bg-teal-50 group-hover:bg-teal-100';
      case 'Utensils':
        return 'bg-amber-50 group-hover:bg-amber-100';
      case 'ShoppingBag':
        return 'bg-sky-50 group-hover:bg-sky-100';
      case 'Sparkles':
        return 'bg-yellow-50 group-hover:bg-yellow-100';
      case 'Compass':
        return 'bg-emerald-50 group-hover:bg-emerald-100';
      case 'Briefcase':
        return 'bg-indigo-50 group-hover:bg-indigo-100';
      default:
        return 'bg-slate-50 group-hover:bg-slate-100';
    }
  };

  const visibleCategories = categories.slice(0, itemLimit);

  return (
    <section className="py-14 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <div className="text-xs font-semibold text-teal-700 mb-1">دسترسی موضوعی سریع</div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {title || 'دسته‌بندی‌های برگزیده شهر قم'}
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md">
            {subtitle || 'بر اساس علاقه خود موضوع مورد نظر را انتخاب کنید تا فهرست برترین مکان‌ها و اصناف را ببینید.'}
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {visibleCategories.map((category) => (
            <button
              key={category.id}
              onClick={() => navigateToCategory(category.id)}
              className="group p-5 bg-white rounded-xl border border-slate-200 hover:border-slate-300 hover:shadow-md transition-all text-right flex flex-col justify-between"
            >
              <div>
                <div
                  className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 transition-colors ${getBgClass(
                    category.iconName
                  )}`}
                >
                  {getCategoryIcon(category.iconName)}
                </div>

                <h3 className="text-sm font-bold text-slate-900 group-hover:text-teal-700 transition-colors mb-1">
                  {category.title}
                </h3>

                <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                  {category.description}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                <span className="tabular-nums font-medium text-slate-600">
                  {getCategoryPlaceCount(category.id)} مکان ثبت‌شده
                </span>
                <ChevronLeft className="w-3.5 h-3.5 group-hover:-translate-x-1 text-slate-400 group-hover:text-teal-700 transition-all" />
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
