import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy } from 'lucide-react';
import { apiFetch, faDate, faNum, labelOf } from '../lib/api';

interface OfferItem {
  id: number;
  place_id: number;
  place_title: string;
  place_slug: string;
  title: string;
  discount_label: string;
  coupon_code: string;
  offer_scope: string;
  description: string;
  expires_at: string;
  usage_clicks: number;
}

export function OffersPage() {
  const [scope, setScope] = useState<'all' | 'in_person' | 'online'>('all');
  const [items, setItems] = useState<OfferItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  useEffect(() => {
    setLoading(true);
    const qs = scope === 'all' ? '' : `?scope=${scope}`;
    apiFetch<{ items: OfferItem[] }>(`/api/offers${qs}`)
      .then((d) => setItems(d.items))
      .finally(() => setLoading(false));
  }, [scope]);

  const copyCode = async (off: OfferItem) => {
    try {
      await navigator.clipboard.writeText(off.coupon_code);
      setCopiedId(off.id);
      setTimeout(() => setCopiedId(null), 2000);
      void apiFetch(`/api/offers/${off.id}/copy`, { method: 'POST' });
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">تخفیف‌ها و کدهای تخفیف زمان‌دار قم</h1>
          <p className="text-sm text-slate-500 mt-1">پیشنهادهای معتبر از کسب‌وکارهای حضوری و آنلاین شهر قم</p>
        </div>
        <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start">
          {[
            { key: 'all', label: 'همه تخفیف‌ها' },
            { key: 'in_person', label: 'حضوری' },
            { key: 'online', label: 'آنلاین' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setScope(tab.key as 'all' | 'in_person' | 'online')}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors ${
                scope === tab.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-48 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          تخفیف زمان‌دار فعالی در این دسته‌بندی ثبت نشده است.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {items.map((off) => (
            <article key={off.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-bold text-rose-700">{off.discount_label}</span>
                  <span>{labelOf('offer_scope', off.offer_scope)}</span>
                </div>
                <h2 className="text-base font-bold text-slate-900">{off.title}</h2>
                <Link to={`/place/${off.place_slug}`} className="inline-block text-sm font-semibold text-teal-700 hover:underline">
                  {off.place_title}
                </Link>
                {off.description && <p className="text-xs text-slate-600 leading-relaxed">{off.description}</p>}
              </div>

              <div className="space-y-3 pt-3 border-t border-slate-100">
                {off.coupon_code && (
                  <div className="flex items-center justify-between gap-2">
                    <code dir="ltr" className="px-3 py-1.5 bg-slate-100 rounded-lg text-sm font-mono font-bold text-slate-800">
                      {off.coupon_code}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copyCode(off)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg"
                    >
                      {copiedId === off.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedId === off.id ? 'کپی شد' : 'کپی کد'}
                    </button>
                  </div>
                )}
                <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                  <span>اعتبار تا {faDate(off.expires_at)}</span>
                  <span>{faNum(off.usage_clicks)} استفاده</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
