import React from 'react';
import { useApp } from '../../context/AppContext';
import { PlaceCard } from '../places/PlaceCard';
import { InteractiveQomMap } from '../common/InteractiveQomMap';
import { Clock, Calendar, ArrowRight, ChevronLeft, MapPin } from 'lucide-react';

export const ArticleDetailPage: React.FC = () => {
  const { selectedArticleId, articles, places, navigateToView, navigateToArticle, navigateToPlace } =
    useApp();

  const article = articles.find((a) => a.id === selectedArticleId) || articles[0];
  const otherArticles = articles.filter((a) => a.id !== article.id).slice(0, 2);

  const linkedPlaces = (article.relatedPlaceIds || [])
    .map((pid) => places.find((p) => p.status === 'published' && p.id === pid))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <article className="min-h-screen bg-slate-50 py-10 text-right">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <button onClick={() => navigateToView('home')} className="hover:text-teal-700">
            صفحه نخست
          </button>
          <span aria-hidden="true">/</span>
          <button onClick={() => navigateToView('articles')} className="hover:text-teal-700">
            راهنمای شهر و مقالات
          </button>
          <span aria-hidden="true">/</span>
          <span className="text-slate-800 font-medium truncate">{article.title}</span>
        </div>

        {/* Article Box */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 shadow-2xs space-y-6">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="text-teal-700 font-bold">{article.category}</span>
            <span aria-hidden="true">·</span>
            <span className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              <span>{article.publishedDate}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              <span>{article.readTimeMinutes} دقیقه زمان مطالعه</span>
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-slate-900 tracking-tight leading-tight">
            {article.title}
          </h1>

          <div className="flex items-center gap-3 py-3 border-y border-slate-100">
            <div className="w-10 h-10 rounded-full bg-teal-100 text-teal-800 font-bold flex items-center justify-center text-sm">
              {article.author.name.charAt(0)}
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900">{article.author.name}</div>
              <div className="text-[11px] text-slate-500">{article.author.role}</div>
            </div>
          </div>

          <div className="relative aspect-[16/9] rounded-xl overflow-hidden bg-slate-100">
            <img
              src={article.coverImage}
              alt={article.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <p className="text-base text-slate-700 font-semibold leading-relaxed border-r-2 border-teal-600 pr-4">
            {article.excerpt}
          </p>

          <div className="prose prose-slate max-w-none space-y-4 text-sm sm:text-base text-slate-700 leading-loose text-justify">
            {article.content.map((paragraph, idx) => (
              <p key={idx}>{paragraph}</p>
            ))}
          </div>

          <div className="pt-6 border-t border-slate-100 flex items-center gap-2 flex-wrap">
            <span className="text-xs text-slate-400 font-medium">برچسب‌ها:</span>
            {article.tags.map((tag, i) => (
              <span key={i} className="text-xs text-slate-600 bg-slate-100 px-2.5 py-1 rounded-md">
                #{tag}
              </span>
            ))}
          </div>
        </div>

        {/* Mentioned / Linked Places & Itinerary Route Map */}
        {linkedPlaces.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <MapPin className="w-5 h-5 text-teal-700" />
                <h2>مسیر پیشنهادی و مکان‌های معرفی‌شده در این راهنما</h2>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">{linkedPlaces.length} ایستگاه</span>
            </div>

            {linkedPlaces.length > 1 && (
              <InteractiveQomMap
                places={linkedPlaces}
                routePlaces={linkedPlaces}
                onSelectPlace={(id) => navigateToPlace(id)}
                heightClass="h-[300px]"
              />
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {linkedPlaces.map((place) => (
                <PlaceCard key={place.id} place={place} />
              ))}
            </div>
          </section>
        )}

        {/* Related Guides / Other Articles */}
        {otherArticles.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900">سایر راهنماهای مرتبط</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {otherArticles.map((other) => (
                <article
                  key={other.id}
                  onClick={() => navigateToArticle(other.id)}
                  className="group bg-white rounded-xl border border-slate-200 hover:border-teal-600 p-4 flex items-center gap-4 cursor-pointer transition-all"
                >
                  <div className="w-24 h-20 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                    <img
                      src={other.coverImage}
                      alt={other.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] text-teal-700 font-semibold mb-1">{other.category}</div>
                    <h3 className="text-sm font-bold text-slate-900 group-hover:text-teal-700 line-clamp-2">
                      {other.title}
                    </h3>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-slate-400 group-hover:text-teal-700 shrink-0" />
                </article>
              ))}
            </div>
          </section>
        )}

        <div className="flex items-center justify-between">
          <button
            onClick={() => navigateToView('articles')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
            <span>بازگشت به فهرست مقالات</span>
          </button>
        </div>
      </div>
    </article>
  );
};
