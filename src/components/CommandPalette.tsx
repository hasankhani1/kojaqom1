import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpLeft,
  BookOpen,
  Building2,
  Compass,
  Inbox,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, faNum } from '../lib/api';

interface QuickNavTarget {
  key: string;
  label: string;
}

interface CommandSearchPayload {
  query: string;
  total: number;
  groups: {
    places: Array<{ id: number; slug: string; title: string; content_layer: string; editorial_status?: string; kind_title_fa?: string }>;
    leads: Array<{ id: number; business_name: string; owner_name: string; phone: string; status: string; stage_title?: string }>;
    suggestions: Array<{ id: number; tracking_code: string; summary: string; submitter_type: string; status: string }>;
    owners: Array<{ id: number; name: string; brand_name: string; phone: string; is_blocked: number }>;
    routes: Array<{ id: number; slug: string; title_fa: string; transport_mode: string; is_published: number }>;
  };
}

export function CommandPalette({
  open,
  onClose,
  navTargets,
  onSelectSection,
}: {
  open: boolean;
  onClose: () => void;
  navTargets: QuickNavTarget[];
  onSelectSection: (sectionKey: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<CommandSearchPayload | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery('');
      setResults(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      setLoading(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await apiFetch<CommandSearchPayload>(
          `/api/admin/command-search?q=${encodeURIComponent(trimmed)}`
        );
        setResults(res);
      } catch {
        setResults(null);
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [open, query]);

  if (!open) return null;

  const filteredTabs = query.trim()
    ? navTargets.filter((t) => t.label.toLowerCase().includes(query.trim().toLowerCase()))
    : navTargets.slice(0, 8);

  const jumpTo = (sec: string) => {
    onSelectSection(sec);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-start justify-center pt-16 px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="جست‌وجوی سریع پنل مدیریت"
    >
      <div
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-2xl w-full overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200">
          <Search className="w-5 h-5 text-teal-700 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جست‌وجو در مکان‌ها، لیدها، کد رهگیری پیشنهاد (KQ-SUG)، مالکان یا بخش‌های پنل..."
            className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
            aria-label="بستن"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-4 space-y-5 text-xs">
          {/* Quick Section Jump */}
          {filteredTabs.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-bold text-slate-500">پرش سریع به بخش‌های مجاز شما</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {filteredTabs.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => jumpTo(t.key)}
                    className="flex items-center justify-between gap-1 px-3 py-2 rounded-xl border border-slate-200 hover:border-teal-400 hover:bg-teal-50/50 text-slate-800 font-semibold text-right transition-colors"
                  >
                    <span className="truncate">{t.label}</span>
                    <ArrowUpLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {loading && (
            <div className="py-6 text-center text-slate-500">در حال جست‌وجو در سه لایه پلتفرم...</div>
          )}

          {!loading && results && results.query && (
            <div className="space-y-4">
              {results.total === 0 ? (
                <div className="py-6 text-center text-slate-500">
                  نتیجه‌ای در محدوده مجوزهای شما برای «{results.query}» یافت نشد.
                </div>
              ) : (
                <>
                  {results.groups.places.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 font-bold text-slate-600">
                        <BookOpen className="w-3.5 h-3.5 text-teal-700" />
                        مکان‌ها ({faNum(results.groups.places.length)})
                      </div>
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                        {results.groups.places.map((p) => (
                          <div key={p.id} className="px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50">
                            <div>
                              <div className="font-bold text-slate-900">{p.title}</div>
                              <div className="text-[11px] text-slate-500">
                                {p.content_layer === 'knowledge' ? 'مرجع دانش' : 'لایه تجاری'}
                                {p.kind_title_fa ? ` · ${p.kind_title_fa}` : ''}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => jumpTo(p.content_layer === 'knowledge' ? 'knowledge' : 'places')}
                                className="px-2.5 py-1 bg-teal-50 text-teal-800 font-semibold rounded-lg"
                              >
                                مدیریت
                              </button>
                              <Link
                                to={`/place/${p.slug}`}
                                onClick={onClose}
                                className="px-2 py-1 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-100"
                              >
                                نمایش
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {results.groups.suggestions.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 font-bold text-slate-600">
                        <Inbox className="w-3.5 h-3.5 text-amber-700" />
                        پیشنهادها و اصلاحات ({faNum(results.groups.suggestions.length)})
                      </div>
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                        {results.groups.suggestions.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => jumpTo('citylife')}
                            className="w-full px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 text-right"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate">{s.summary}</div>
                              <div className="text-[11px] text-slate-500 font-mono" dir="ltr">
                                {s.tracking_code} · {s.submitter_type} · {s.status}
                              </div>
                            </div>
                            <ArrowUpLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {results.groups.leads.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 font-bold text-slate-600">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
                        لیدهای فروش ({faNum(results.groups.leads.length)})
                      </div>
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                        {results.groups.leads.map((l) => (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => jumpTo('leads')}
                            className="w-full px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 text-right"
                          >
                            <div>
                              <div className="font-bold text-slate-900">{l.business_name}</div>
                              <div className="text-[11px] text-slate-500">
                                {l.owner_name} · {l.stage_title || l.status}
                              </div>
                            </div>
                            <span className="text-[11px] font-mono text-slate-500" dir="ltr">{l.phone}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {results.groups.owners.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 font-bold text-slate-600">
                        <Users className="w-3.5 h-3.5 text-slate-700" />
                        صاحبان کسب‌وکار ({faNum(results.groups.owners.length)})
                      </div>
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                        {results.groups.owners.map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            onClick={() => jumpTo('owners')}
                            className="w-full px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 text-right"
                          >
                            <div>
                              <div className="font-bold text-slate-900">{o.brand_name || o.name}</div>
                              <div className="text-[11px] text-slate-500">{o.name}</div>
                            </div>
                            <span className="text-[11px] font-mono text-slate-500" dir="ltr">{o.phone}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {results.groups.routes.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 font-bold text-slate-600">
                        <Compass className="w-3.5 h-3.5 text-teal-700" />
                        مسیرهای گردش ({faNum(results.groups.routes.length)})
                      </div>
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                        {results.groups.routes.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => jumpTo('citylife')}
                            className="w-full px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 text-right"
                          >
                            <div className="font-bold text-slate-900">{r.title_fa}</div>
                            <Building2 className="w-3.5 h-3.5 text-slate-400" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span>نتایج به‌صورت خودکار مطابق سطح دسترسی RBAC شما فیلتر می‌شوند.</span>
          <span className="font-mono" dir="ltr">ESC / Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
