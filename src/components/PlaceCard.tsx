import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Bookmark, BookOpen, MapPin, ShieldCheck, Star } from 'lucide-react';
import { faDate, faNum, labelOf, PlaceSummary } from '../lib/api';
import { useApp } from '../context/AppContext';

export function PlaceCard({ place }: { place: PlaceSummary }) {
  const { bookmarkIds, toggleBookmark } = useApp();
  const [imgErr, setImgErr] = useState(false);
  const isSaved = bookmarkIds.includes(place.id);
  const isOnline = place.place_type === 'online_business';
  const isKnowledge = place.content_layer === 'knowledge';
  const isSponsored = Boolean(place.is_sponsored) && !isKnowledge;

  return (
    <article
      className={`group rounded-xl overflow-hidden flex flex-col transition-colors border ${
        isKnowledge
          ? 'bg-[#FBF9F5] border-stone-200 hover:border-stone-300'
          : 'bg-white border-slate-200 hover:border-slate-300'
      }`}
    >
      <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
        {!imgErr && place.cover_image ? (
          <img
            src={place.cover_image}
            alt={place.title}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImgErr(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-stone-100 to-teal-50 text-slate-500 p-4 text-center">
            {isKnowledge ? (
              <BookOpen className="w-7 h-7 mb-2 text-teal-800" />
            ) : (
              <MapPin className="w-7 h-7 mb-2 text-teal-700" />
            )}
            <span className="text-sm font-semibold text-slate-700">{place.title}</span>
          </div>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            void toggleBookmark(place.id);
          }}
          aria-label={isSaved ? 'حذف از نشان‌شده‌ها' : 'نشان کردن مکان'}
          className={`absolute top-3 left-3 p-2 rounded-lg transition-colors ${
            isSaved ? 'bg-teal-700 text-white' : 'bg-white/90 text-slate-700 hover:bg-white'
          }`}
        >
          <Bookmark className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
        </button>

        {/* Transparent Commercial Label — NEVER shown on Knowledge/Religious places */}
        {isSponsored && (
          <div className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-amber-950/85 text-amber-200 text-[11px] font-semibold backdrop-blur-xs">
            {place.sponsored_label || 'پیشنهاد ویژه / حمایت‌شده'}
          </div>
        )}

        {!isKnowledge && place.active_offer && (
          <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent px-4 pt-8 pb-3">
            <p className="text-xs font-semibold text-amber-300 truncate">
              پیشنهاد فعال: {place.active_offer.discount_label} — {place.active_offer.title}
            </p>
          </div>
        )}
      </div>

      <div className="p-4 flex-1 flex flex-col">
        {/* Clean Unboxed Metadata Line (Zero-Pill Discipline) */}
        <div className="flex items-center flex-wrap gap-1.5 text-xs text-slate-500 mb-1.5">
          {place.kind_title_fa ? (
            <span className={isKnowledge ? 'font-semibold text-teal-900' : 'font-medium text-slate-700'}>
              {place.kind_title_fa}
            </span>
          ) : (
            <span>{isOnline ? 'کسب‌وکار آنلاین' : place.neighborhood_name || 'شهر قم'}</span>
          )}

          {(place.subkind_title_fa || place.neighborhood_name) && (
            <>
              <span aria-hidden="true">·</span>
              <span>{place.subkind_title_fa || place.neighborhood_name}</span>
            </>
          )}

          {isKnowledge && place.last_verified_at && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-0.5 text-emerald-800 font-medium">
                <ShieldCheck className="w-3.5 h-3.5" />
                راستی‌آزمایی‌شده
              </span>
            </>
          )}
        </div>

        <Link to={`/place/${place.slug}`} className="group-hover:text-teal-800 transition-colors">
          <h3 className="text-base font-bold text-slate-900 leading-snug flex items-center gap-1.5">
            <span className="line-clamp-1">{place.title}</span>
            {!isKnowledge && place.gold_tick && (
              <BadgeCheck className="w-4 h-4 text-amber-500 shrink-0" aria-label="تیک طلایی ویژه" />
            )}
            {!isKnowledge && !place.gold_tick && place.blue_tick && (
              <BadgeCheck className="w-4 h-4 text-sky-600 shrink-0" aria-label="تاییدشده" />
            )}
          </h3>
        </Link>

        <p className="text-sm text-slate-600 line-clamp-2 mt-1.5 flex-1 leading-relaxed">{place.excerpt}</p>

        <div className="mt-4 pt-3 border-t border-slate-200/70 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2 tabular-nums">
            {isKnowledge ? (
              <span className="text-stone-600">
                {place.last_verified_at ? `بررسی: ${faDate(place.last_verified_at)}` : 'مرجع دانش قم'}
              </span>
            ) : (
              <>
                {place.rating > 0 ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                    {faNum(place.rating.toFixed(1))}
                  </span>
                ) : (
                  <span>جدید</span>
                )}
                <span aria-hidden="true">·</span>
                <span className={place.is_open_now ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                  {isOnline && place.delivery_scope
                    ? labelOf('delivery_scope', place.delivery_scope)
                    : place.is_open_now
                      ? 'اکنون باز است'
                      : 'بسته است'}
                </span>
              </>
            )}
          </div>

          <Link
            to={`/place/${place.slug}`}
            className="text-teal-700 font-semibold hover:text-teal-900 whitespace-nowrap"
          >
            {isKnowledge ? 'مطالعه پرونده' : 'مشاهده'}
          </Link>
        </div>
      </div>
    </article>
  );
}
