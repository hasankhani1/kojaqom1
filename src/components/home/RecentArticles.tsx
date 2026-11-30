import React from 'react';
import { useApp } from '../../context/AppContext';
import { BookOpen, Clock, ArrowLeft } from 'lucide-react';

interface RecentArticlesProps {
  title?: string;
  subtitle?: string;
  itemLimit?: number;
}

export const RecentArticles: React.FC<RecentArticlesProps> = ({ title, subtitle, itemLimit = 3 }) => {
  const { articles, navigateToArticle, navigateToView } = useApp();

  return (
    <section className="py-14 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-700 mb-1">
              <BookOpen className="w-3.5 h-3.5" />
              <span>قم‌شناسی و گردشگری</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {title || 'راهنماهای اختصاصی سفر و زندگی در قم'}
            </h2>
            {subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-1">{subtitle}</p>}
          </div>

          <button
            onClick={() => navigateToView('articles')}
            className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-teal-700 hover:text-teal-800 self-start sm:self-auto"
          >
            <span>مشاهده همه مقالات و راهنماها</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {articles.slice(0, itemLimit).map((article) => (
            <article
              key={article.id}
              onClick={() => navigateToArticle(article.id)}
              className="group bg-white rounded-xl border border-slate-200/80 hover:border-slate-300 hover:shadow-md transition-all duration-200 flex flex-col overflow-hidden cursor-pointer"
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
                    <span className="text-teal-700 font-medium">{article.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>{article.readTimeMinutes} دقیقه مطالعه</span>
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 group-hover:text-teal-700 transition-colors leading-snug line-clamp-2 mb-2">
                    {article.title}
                  </h3>

                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed mb-4">
                    {article.excerpt}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span className="font-medium text-slate-700">{article.author.name}</span>
                  <span>{article.publishedDate}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};
