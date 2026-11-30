import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Clock, Search } from 'lucide-react';

export const ArticlesView: React.FC = () => {
  const { articles, navigateToArticle, setCurrentView } = useApp();
  const [filterTag, setFilterTag] = useState<string>('all');
  const [articleSearch, setArticleSearch] = useState<string>('');

  const allTags = ['all', 'سفر یک روزه', 'سوهان اصیل', 'کافه گردی', 'بازار کهنه'];

  const filteredArticles = articles
    .filter((art) => {
      if (!articleSearch.trim()) return true;
      const q = articleSearch.toLowerCase();
      return art.title.toLowerCase().includes(q) || art.excerpt.toLowerCase().includes(q);
    })
    .filter((art) => (filterTag === 'all' ? true : art.tags.includes(filterTag)));

  return (
    <div className="min-h-screen bg-slate-50 py-10 text-right">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Breadcrumb */}
        <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-4">
          <button onClick={() => setCurrentView('home')} className="hover:text-teal-700">
            صفحه نخست
          </button>
          <span aria-hidden="true">/</span>
          <span className="text-slate-800 font-medium">راهنمای جامع شهر و مقالات قم</span>
        </div>

        {/* Title */}
        <div className="mb-8">
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mb-2">
            راهنماهای گردشگری، تاریخ و زندگی در قم
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
            مجموعه نوشتارهای مستند برای کشف زوایای پنهان معماری، سوغات باکیفیت، سبک زندگی و سفر به کهن‌شهر قم.
          </p>
        </div>

        {/* Filter bar */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 mb-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="relative w-full sm:w-72">
            <input
              type="text"
              placeholder="جستجو در مقالات و راهنماها..."
              value={articleSearch}
              onChange={(e) => setArticleSearch(e.target.value)}
              className="w-full pr-9 pl-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 text-slate-900"
            />
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {allTags.map((tag) => (
              <button
                key={tag}
                onClick={() => setFilterTag(tag)}
                className={`px-3 py-1.5 text-xs rounded-lg transition-colors ${
                  filterTag === tag
                    ? 'bg-slate-900 text-white font-medium'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tag === 'all' ? 'همه موضوعات' : tag}
              </button>
            ))}
          </div>
        </div>

        {/* Articles Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {filteredArticles.map((article) => (
            <article
              key={article.id}
              onClick={() => navigateToArticle(article.id)}
              className="group bg-white rounded-xl border border-slate-200 hover:border-slate-300 hover:shadow-md transition-all flex flex-col overflow-hidden cursor-pointer"
            >
              <div className="aspect-[16/10] bg-slate-100 overflow-hidden relative">
                <img
                  src={article.coverImage}
                  alt={article.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                />
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                    <span className="text-teal-700 font-semibold">{article.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>{article.readTimeMinutes} دقیقه</span>
                    </span>
                  </div>

                  <h2 className="text-base font-bold text-slate-900 group-hover:text-teal-700 transition-colors mb-2 leading-snug">
                    {article.title}
                  </h2>

                  <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed mb-4">
                    {article.excerpt}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>{article.author.name}</span>
                  <span>{article.publishedDate}</span>
                </div>
              </div>
            </article>
          ))}
        </div>

      </div>
    </div>
  );
};
