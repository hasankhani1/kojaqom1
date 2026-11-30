import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { PlaceCard } from '../places/PlaceCard';
import { ArrowLeft, Sparkles } from 'lucide-react';

interface FeaturedPlacesProps {
  title?: string;
  subtitle?: string;
  itemLimit?: number;
}

export const FeaturedPlaces: React.FC<FeaturedPlacesProps> = ({ title, subtitle, itemLimit = 6 }) => {
  const { places, navigateToView, setSelectedCategory } = useApp();
  const [activeTab, setActiveTab] = useState<string>('all');

  const filterTabs = [
    { id: 'all', title: 'همه برگزیده‌ها' },
    { id: 'tourism-culture', title: 'اماکن تاریخی و فرهنگی' },
    { id: 'food-cafe', title: 'کافه و رستوران‌ها' },
    { id: 'shopping', title: 'مراکز خرید' },
    { id: 'souvenirs', title: 'سوهان و سوغات' },
  ];

  const filteredPlaces = places
    .filter((place) => place.status === 'published' && place.isFeatured)
    .filter((place) => (activeTab === 'all' ? true : place.categoryId === activeTab))
    .sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount)
    .slice(0, itemLimit);

  return (
    <section className="py-14 bg-slate-50 border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-700 mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>پیشنهاد ویژه کجاقم</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {title || 'مکان‌ها و مقاصد منتخب شهر قم'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {subtitle || 'جاذبه‌ها و کسب‌وکارهایی با بالاترین رضایت شهروندان و گردشگران'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.title}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPlaces.map((place) => (
            <PlaceCard key={place.id} place={place} />
          ))}
        </div>

        <div className="mt-10 text-center">
          <button
            onClick={() => {
              setSelectedCategory(activeTab === 'all' ? 'all' : activeTab);
              navigateToView('explore');
            }}
            className="inline-flex items-center gap-2 px-6 py-3 bg-white border border-slate-300 hover:border-teal-700 hover:text-teal-800 text-slate-800 text-sm font-semibold rounded-xl transition-all shadow-xs"
          >
            <span>مشاهده همه مکان‌ها و کسب‌وکارهای قم</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
};
