import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Compass, MessageSquareMore, RefreshCw, Route as RouteIcon, XCircle } from 'lucide-react';
import { formatJalaliDateTime } from '../i18n';
import { apiFetch } from '../lib/api';

interface AdminSuggestion {
  id: number;
  tracking_code: string;
  target_type: string;
  place_id: number | null;
  place_slug: string | null;
  place_title: string | null;
  organization_name: string | null;
  suggestion_kind: string;
  submitter_type: 'public' | 'steward';
  submitter_name: string;
  submitter_contact: string;
  proposed_changes_json: string;
  summary: string;
  details: string;
  status: string;
  public_response: string;
  reviewer_name: string | null;
  reviewed_at: string | null;
  created_at: string;
}

interface AdminRouteRow {
  id: number;
  slug: string;
  title_fa: string;
  transport_mode: string;
  duration_minutes: number;
  audience: string;
  is_published: number;
  stops: Array<{ stop_order: number; place_title: string; duration_minutes: number }>;
}

export function CityLifeAdminTab({ permissions }: { permissions: string[] }) {
  const canDecide = permissions.includes('suggestion.decide');
  const canManageRoutes = permissions.includes('route.manage');

  const [subTab, setSubTab] = useState<'suggestions' | 'routes'>(canDecide ? 'suggestions' : 'routes');
  const [suggestions, setSuggestions] = useState<AdminSuggestion[]>([]);
  const [routes, setRoutes] = useState<AdminRouteRow[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [feedback, setFeedback] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const tasks: Promise<void>[] = [];
      if (canDecide) {
        const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
        tasks.push(
          apiFetch<{ items: AdminSuggestion[] }>(`/api/admin/suggestions${qs}`).then((d) =>
            setSuggestions(d.items || [])
          )
        );
      }
      tasks.push(
        apiFetch<{ items: AdminRouteRow[] }>('/api/admin/routes').then((d) => setRoutes(d.items || []))
      );
      await Promise.all(tasks);
    } finally {
      setLoading(false);
    }
  }, [canDecide, statusFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const decideSuggestion = async (
    id: number,
    status: 'in_review' | 'approved' | 'rejected' | 'applied',
    applyToPlace = false
  ) => {
    setFeedback('');
    try {
      const res = await apiFetch<{ message: string; applied_fields?: string[] }>(`/api/admin/suggestions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          public_response: (replyDrafts[id] || '').trim(),
          apply_to_place: applyToPlace,
        }),
      });
      setFeedback(
        res.applied_fields && res.applied_fields.length > 0
          ? `${res.message} (فیلدهای اعمال‌شده: ${res.applied_fields.join('، ')})`
          : res.message
      );
      await loadAll();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'خطا در به‌روزرسانی پیشنهاد');
    }
  };

  const toggleRoutePublish = async (rt: AdminRouteRow) => {
    if (!canManageRoutes) return;
    await apiFetch(`/api/admin/routes/${rt.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_published: rt.is_published !== 1 }),
    });
    await loadAll();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex border border-slate-200 bg-white rounded-lg p-1">
          {canDecide && (
            <button
              type="button"
              onClick={() => setSubTab('suggestions')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-bold ${
                subTab === 'suggestions' ? 'bg-teal-800 text-white' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <MessageSquareMore className="w-3.5 h-3.5" />
              صف پیشنهادهای مردمی و متولیان ({suggestions.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('routes')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-bold ${
              subTab === 'routes' ? 'bg-teal-800 text-white' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <RouteIcon className="w-3.5 h-3.5" />
            مسیرهای گردش قم ({routes.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold hover:bg-slate-50"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          به‌روزرسانی
        </button>
      </div>

      {feedback && (
        <div className="bg-teal-50 border border-teal-200 text-teal-900 rounded-xl px-4 py-2.5 text-xs font-semibold">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="text-center py-10 text-sm text-slate-500">در حال بارگذاری...</div>
      ) : subTab === 'suggestions' && canDecide ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600">فیلتر وضعیت:</span>
            {['', 'submitted', 'in_review', 'approved', 'applied', 'rejected'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded border ${
                  statusFilter === st ? 'bg-teal-800 text-white border-teal-800' : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {st || 'همه'}
              </button>
            ))}
          </div>

          {suggestions.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              پیشنهادی در این وضعیت وجود ندارد.
            </div>
          ) : (
            <div className="space-y-3">
              {suggestions.map((s) => (
                <div key={s.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span dir="ltr" className="font-mono font-bold bg-slate-100 px-2 py-0.5 rounded">
                        {s.tracking_code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold ${
                          s.submitter_type === 'steward'
                            ? 'bg-indigo-50 text-indigo-800'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {s.submitter_type === 'steward' ? 'متولی نهاد' : 'پیشنهاد مردمی'}
                      </span>
                      <span className="text-slate-500">{s.submitter_name}</span>
                    </div>
                    <span className="text-slate-500">{formatJalaliDateTime(s.created_at)}</span>
                  </div>

                  <div>
                    <p className="font-bold text-slate-900 text-sm">{s.summary}</p>
                    {s.place_title && (
                      <p className="text-xs text-teal-800 mt-0.5">
                        مکان هدف: {s.place_title} {s.organization_name ? `(${s.organization_name})` : ''}
                      </p>
                    )}
                    {s.details && <p className="text-xs text-slate-600 mt-1 leading-6">{s.details}</p>}
                  </div>

                  {s.proposed_changes_json && s.proposed_changes_json !== '{}' && (
                    <pre
                      dir="ltr"
                      className="text-[11px] bg-slate-50 border border-slate-200 rounded p-2.5 overflow-x-auto text-slate-700"
                    >
                      {s.proposed_changes_json}
                    </pre>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
                    <input
                      type="text"
                      value={replyDrafts[s.id] ?? s.public_response ?? ''}
                      onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))}
                      placeholder="پاسخ عمومی تحریریه (در صفحه /track نمایش داده می‌شود)..."
                      className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 text-xs"
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      {s.place_id && (
                        <button
                          type="button"
                          onClick={() => void decideSuggestion(s.id, 'applied', true)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-800 text-white text-xs font-bold hover:bg-teal-900"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          تأیید و اعمال مستقیم
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void decideSuggestion(s.id, 'approved', false)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800"
                      >
                        تأیید
                      </button>
                      <button
                        type="button"
                        onClick={() => void decideSuggestion(s.id, 'rejected', false)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold hover:bg-rose-100"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        رد
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {routes.map((rt) => (
            <div key={rt.id} className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-teal-700" />
                  <span className="font-bold text-slate-900 text-sm">{rt.title_fa}</span>
                  <span className="text-xs text-slate-500">({rt.stops.length} ایستگاه)</span>
                </div>
                <p className="text-xs text-slate-500">
                  اسلاگ: {rt.slug} · مخاطب: {rt.audience} · حرکت: {rt.transport_mode}
                </p>
              </div>
              {canManageRoutes && (
                <button
                  type="button"
                  onClick={() => void toggleRoutePublish(rt)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                    rt.is_published === 1
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-100 text-slate-700 border border-slate-300'
                  }`}
                >
                  {rt.is_published === 1 ? 'منتشرشده' : 'پیش‌نویس'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
