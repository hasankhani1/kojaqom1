import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpLeft,
  BookOpen,
  Check,
  CheckCircle2,
  GitBranch,
  Inbox,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { apiFetch, faDate, faNum } from '../lib/api';

interface UnifiedItem {
  key: string;
  item_type: 'suggestion' | 'knowledge_review' | 'review' | 'branch' | 'claim' | 'report';
  layer: 'knowledge' | 'commercial' | 'city_life';
  id: number;
  title: string;
  subtitle: string;
  badge: string;
  priority: 'high' | 'normal';
  target_tab: string;
  created_at: string;
}

interface UnifiedPayload {
  filter: string;
  active_queues: string[];
  counts: {
    suggestion: number;
    knowledge_review: number;
    review: number;
    branch: number;
    claim: number;
    report: number;
  };
  total_pending: number;
  items: UnifiedItem[];
}

const QUEUE_META: Array<{
  key: keyof UnifiedPayload['counts'];
  label: string;
  icon: React.ReactNode;
}> = [
  { key: 'suggestion', label: 'پیشنهاد مردمی / متولی', icon: <Inbox className="w-4 h-4" /> },
  { key: 'knowledge_review', label: 'در صف انتشار دانش', icon: <BookOpen className="w-4 h-4" /> },
  { key: 'review', label: 'دیدگاه در انتظار تأیید', icon: <MessageSquare className="w-4 h-4" /> },
  { key: 'branch', label: 'تأیید شعبه', icon: <GitBranch className="w-4 h-4" /> },
  { key: 'claim', label: 'ادعای مالکیت', icon: <UserCheck className="w-4 h-4" /> },
  { key: 'report', label: 'گزارش تخلف', icon: <ShieldAlert className="w-4 h-4" /> },
];

export function UnifiedApprovalQueueTab({
  onJumpToTab,
  onFeedback,
  onQueueMutated,
}: {
  onJumpToTab: (tabKey: string) => void;
  onFeedback: (msg: string) => void;
  onQueueMutated?: () => void;
}) {
  const [filterType, setFilterType] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<UnifiedPayload | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [rejectingKey, setRejectingKey] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const load = async (nextType = filterType) => {
    setLoading(true);
    try {
      const qs = nextType !== 'all' ? `?type=${encodeURIComponent(nextType)}` : '';
      const res = await apiFetch<UnifiedPayload>(`/api/admin/approvals/unified${qs}`);
      setData(res);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری صف یکپارچه بررسی');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(filterType);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterType]);

  const handleQuickDecide = async (item: UnifiedItem, decision: 'approve' | 'reject', reason = '') => {
    setBusyKey(item.key);
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/approvals/quick-decide', {
        method: 'POST',
        body: JSON.stringify({
          item_type: item.item_type,
          id: item.id,
          decision,
          reason,
        }),
      });
      onFeedback(res.message);
      setRejectingKey(null);
      setRejectReason('');
      await load(filterType);
      onQueueMutated?.();
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در ثبت تصمیم سریع');
    } finally {
      setBusyKey(null);
    }
  };

  const activeSet = new Set(data?.active_queues || []);

  return (
    <div className="space-y-5">
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">صندوق یکپارچه بررسی و تأیید (۳ لایه)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              تأیید یا رد سریع (با ثبت دلیل الزامی و لاگ ممیزی) در محدودهٔ مجوزهای RBAC شما؛ انتشار محتوای مرجع دانش از طریق چک‌لیست کامل میز تحریریه انجام می‌شود.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load(filterType)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            بروزرسانی صف
          </button>
        </div>

        {/* Queue Summary Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5 text-xs">
          <button
            type="button"
            onClick={() => setFilterType('all')}
            className={`p-3 rounded-xl border text-right transition-colors ${
              filterType === 'all'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-800'
            }`}
          >
            <div className="text-[11px] opacity-80">همه موارد باز</div>
            <div className="text-lg font-extrabold mt-1 tabular-nums">{faNum(data?.total_pending || 0)}</div>
          </button>

          {QUEUE_META.filter((q) => activeSet.has(q.key)).map((q) => {
            const count = data?.counts[q.key] || 0;
            const active = filterType === q.key;
            return (
              <button
                key={q.key}
                type="button"
                onClick={() => setFilterType(q.key)}
                className={`p-3 rounded-xl border text-right transition-colors ${
                  active
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px] opacity-80">
                  <span className="truncate">{q.label}</span>
                  {q.icon}
                </div>
                <div className="text-lg font-extrabold mt-1 tabular-nums">{faNum(count)}</div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-5">
        {loading && !data ? (
          <div className="py-10 text-center text-xs text-slate-500">در حال دریافت موارد در انتظار بررسی...</div>
        ) : (data?.items || []).length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <div className="text-sm font-bold text-slate-800">صف بررسی شما کاملاً پاک است</div>
            <p className="text-xs text-slate-500">در حال حاضر مورد معوقه‌ای در محدوده مجوزهای شما وجود ندارد.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {(data?.items || []).map((item) => {
              const canQuickDecide = item.item_type !== 'knowledge_review';
              const isBusy = busyKey === item.key;
              const isRejecting = rejectingKey === item.key;

              return (
                <div key={item.key} className="py-3.5 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md font-bold text-[11px] ${
                            item.priority === 'high'
                              ? 'bg-amber-50 text-amber-900 border border-amber-200'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {item.priority === 'high' && <AlertTriangle className="w-3 h-3 inline ml-1" />}
                          {item.badge}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {item.layer === 'knowledge'
                            ? 'مرجع دانش'
                            : item.layer === 'city_life'
                              ? 'زندگی شهر'
                              : 'لایه تجاری'}
                        </span>
                        <span className="text-[11px] text-slate-400">{faDate(item.created_at)}</span>
                      </div>
                      <div className="text-sm font-bold text-slate-900">{item.title}</div>
                      <div className="text-slate-600 line-clamp-2">{item.subtitle}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {canQuickDecide && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickDecide(item, 'approve')}
                            className="inline-flex items-center gap-1 px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            تأیید سریع
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setRejectingKey(isRejecting ? null : item.key);
                              setRejectReason('');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-2 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 font-semibold rounded-lg disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            رد
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onJumpToTab(item.target_tab)}
                        className="inline-flex items-center gap-1 px-3 py-2 bg-slate-100 hover:bg-teal-700 hover:text-white text-slate-800 font-semibold rounded-lg transition-colors"
                      >
                        {canQuickDecide ? 'جزئیات' : 'بررسی در میز تحریریه'}
                        <ArrowUpLeft className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Mandatory Rejection Reason Drawer */}
                  {isRejecting && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleQuickDecide(item, 'reject', rejectReason);
                      }}
                      className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-rose-50/70 border border-rose-200 rounded-xl p-2.5"
                    >
                      <input
                        type="text"
                        required
                        minLength={3}
                        autoFocus
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="دلیل رد کردن این مورد را بنویسید (الزامی، حداقل ۳ کاراکتر)..."
                        className="flex-1 px-3 py-1.5 bg-white border border-rose-200 rounded-lg text-xs text-slate-900 outline-none focus:border-rose-500"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="submit"
                          disabled={isBusy || rejectReason.trim().length < 3}
                          className="px-3.5 py-1.5 bg-rose-700 hover:bg-rose-800 text-white font-semibold rounded-lg disabled:opacity-50"
                        >
                          ثبت رد
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingKey(null);
                            setRejectReason('');
                          }}
                          className="px-3 py-1.5 bg-white border border-slate-200 text-slate-600 rounded-lg"
                        >
                          انصراف
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
