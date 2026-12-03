import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, AuthUser, faNum, faPrice, getAccessToken, hasPermission } from '../lib/api';
import { formatJalaliDate, formatJalaliDateTime, Locale } from '../i18n';

export interface PlanFeatureItem {
  feature_key: string;
  feature_label: string;
  feature_value: string;
}

export interface CrmPlan {
  id: number;
  uuid: string;
  code: string;
  title: string;
  description: string;
  place_scope: 'physical' | 'online' | 'all';
  tier_level: 'free' | 'featured' | 'vip';
  price_toman: number;
  duration_days: number;
  is_active: boolean;
  sort_order: number;
  features: PlanFeatureItem[];
}

export interface GatewayStatusItem {
  code: 'zarinpal' | 'zibal';
  label_fa: string;
  configured: boolean;
  is_default: boolean;
}

export interface CrmTransaction {
  id: string;
  invoice_number: string;
  owner_id: number;
  place_id: number;
  plan_id: number;
  amount_toman: number;
  gateway: 'zarinpal' | 'zibal';
  authority: string;
  status: 'pending' | 'verify_pending' | 'paid' | 'failed' | 'expired';
  ref_id: string;
  card_pan_masked: string;
  verify_attempts: number;
  next_verify_at: string | null;
  verify_deadline_at: string | null;
  last_error: string;
  created_at: string;
  paid_at: string | null;
  owner_name?: string;
  owner_brand?: string;
  place_title?: string;
  plan_title?: string;
  plan_code?: string;
}

export interface CrmSubscription {
  id: number;
  uuid: string;
  owner_id: number;
  place_id: number;
  plan_id: number;
  starts_at: string;
  ends_at: string;
  status: 'active' | 'expired' | 'cancelled';
  cancelled_at: string | null;
  owner_name?: string;
  owner_brand?: string;
  place_title?: string;
  plan_title?: string;
  price_toman?: number;
  invoice_number?: string;
  ref_id?: string;
}

const DEFAULT_FEATURES: PlanFeatureItem[] = [
  { feature_key: 'max_gallery', feature_label: 'سقف تصاویر گالری', feature_value: '10' },
  { feature_key: 'max_branches', feature_label: 'سقف ثبت شعبه', feature_value: '2' },
  { feature_key: 'max_offers', feature_label: 'تخفیف‌های فعال هم‌زمان', feature_value: '4' },
  { feature_key: 'can_highlight', feature_label: 'برجسته‌سازی در فهرست و نقشه', feature_value: 'true' },
  { feature_key: 'can_reply_reviews', feature_label: 'پاسخ رسمی به دیدگاه مشتریان', feature_value: 'true' },
  { feature_key: 'blue_tick', feature_label: 'تیک آبی احراز هویت', feature_value: 'true' },
  { feature_key: 'gold_tick', feature_label: 'تیک طلایی VIP', feature_value: 'false' },
];

const SCOPE_LABELS: Record<string, string> = {
  physical: 'حضوری',
  online: 'آنلاین',
  all: 'همه کسب‌وکارها',
};

const TIER_LABELS: Record<string, string> = {
  free: 'پایه / رایگان',
  featured: 'برگزیده',
  vip: 'ویژه VIP',
};

const TX_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  paid: { label: 'پرداخت‌شده', cls: 'text-emerald-700 font-bold' },
  verify_pending: { label: 'در صف استعلام ۴۸ ساعته', cls: 'text-amber-700 font-bold' },
  pending: { label: 'در انتظار پرداخت', cls: 'text-slate-600 font-semibold' },
  failed: { label: 'ناموفق / لغوشده', cls: 'text-rose-700 font-semibold' },
  expired: { label: 'منقضی‌شده', cls: 'text-slate-400 font-semibold' },
};

const SUB_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  active: { label: 'فعال', cls: 'text-emerald-700 font-bold' },
  expired: { label: 'منقضی‌شده', cls: 'text-slate-500 font-semibold' },
  cancelled: { label: 'لغوشده', cls: 'text-rose-700 font-semibold' },
};

function formatFeatureVal(v: string): string {
  if (v === 'true') return 'فعال';
  if (v === 'false') return 'غیرفعال';
  return /^\d+$/.test(v) ? faNum(Number(v)) : v;
}

// ============================================================================
// 1. Plans & Features Matrix Management Tab
// ============================================================================

export function PlansManagementTab({
  user,
  onFeedback,
}: {
  user: AuthUser;
  locale: Locale;
  onFeedback: (msg: string) => void;
}) {
  const canManage = hasPermission(user, 'plan.manage');
  const [plans, setPlans] = useState<CrmPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<{
    id: number | null;
    code: string;
    title: string;
    description: string;
    place_scope: 'physical' | 'online' | 'all';
    tier_level: 'free' | 'featured' | 'vip';
    price_toman: number;
    duration_days: number;
    is_active: boolean;
    sort_order: number;
    features: PlanFeatureItem[];
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const loadPlans = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: CrmPlan[] }>('/api/admin/plans');
      setPlans(res.items);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری پلن‌ها');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPlans();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openCreate = () => {
    setEditing({
      id: null,
      code: '',
      title: '',
      description: '',
      place_scope: 'physical',
      tier_level: 'featured',
      price_toman: 350000,
      duration_days: 30,
      is_active: true,
      sort_order: plans.length + 1,
      features: DEFAULT_FEATURES.map((f) => ({ ...f })),
    });
  };

  const openEdit = (p: CrmPlan) => {
    setEditing({
      id: p.id,
      code: p.code,
      title: p.title,
      description: p.description,
      place_scope: p.place_scope,
      tier_level: p.tier_level,
      price_toman: p.price_toman,
      duration_days: p.duration_days,
      is_active: p.is_active,
      sort_order: p.sort_order,
      features: p.features.length > 0 ? p.features.map((f) => ({ ...f })) : DEFAULT_FEATURES.map((f) => ({ ...f })),
    });
  };

  const savePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const payload = {
        ...(editing.id === null && editing.code.trim() ? { code: editing.code.trim() } : {}),
        title: editing.title,
        description: editing.description,
        place_scope: editing.place_scope,
        tier_level: editing.tier_level,
        price_toman: Number(editing.price_toman),
        duration_days: Math.max(1, Number(editing.duration_days)),
        is_active: editing.is_active,
        sort_order: Number(editing.sort_order),
        features: editing.features.filter((f) => f.feature_key.trim() && f.feature_label.trim()),
      };
      const url = editing.id === null ? '/api/admin/plans' : `/api/admin/plans/${editing.id}`;
      const method = editing.id === null ? 'POST' : 'PUT';
      const res = await apiFetch<{ message: string }>(url, { method, body: JSON.stringify(payload) });
      onFeedback(res.message);
      setEditing(null);
      await loadPlans();
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در ذخیره پلن');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">مدیریت پلن‌ها و ماتریس قابلیت‌ها</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            مبلغ پرداخت در درگاه‌های بانکی منحصراً از جدول پلن‌های سرور خوانده می‌شود و هرگز از سمت مرورگر پذیرفته نمی‌شود.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg"
          >
            <Plus className="w-4 h-4" />
            تعریف پلن جدید
          </button>
        )}
      </div>

      {loading ? (
        <div className="h-48 bg-white border border-slate-200 rounded-2xl animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className={`bg-white border rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                plan.is_active ? 'border-slate-200' : 'border-slate-200 opacity-65'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-mono text-slate-400" dir="ltr">
                      {plan.code}
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">{plan.title}</h3>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {SCOPE_LABELS[plan.place_scope]} · {TIER_LABELS[plan.tier_level]} ·{' '}
                      <span className={plan.is_active ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                        {plan.is_active ? 'فعال برای خرید' : 'غیرفعال'}
                      </span>
                    </div>
                  </div>
                  <div className="text-left shrink-0 tabular-nums">
                    <div className="text-base font-extrabold text-teal-800">
                      {plan.price_toman === 0 ? 'رایگان' : faPrice(plan.price_toman)}
                    </div>
                    <div className="text-[11px] text-slate-500">اعتبار {faNum(plan.duration_days)} روز</div>
                  </div>
                </div>

                {plan.description && <p className="text-xs text-slate-600">{plan.description}</p>}

                <div className="border-t border-slate-100 pt-3">
                  <div className="text-[11px] font-bold text-slate-500 mb-2">ماتریس قابلیت‌ها</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                    {plan.features.map((f) => (
                      <div key={f.feature_key} className="flex items-center justify-between gap-2 border-b border-slate-50 pb-1">
                        <span className="text-slate-600 truncate">{f.feature_label}</span>
                        <strong className="text-slate-900 shrink-0 tabular-nums">{formatFeatureVal(f.feature_value)}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {canManage && (
                <div className="pt-2 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    onClick={() => openEdit(plan)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-800"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    ویرایش قیمت و قابلیت‌ها
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Plan Create / Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={savePlan} className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editing.id === null ? 'تعریف پلن جدید' : `ویرایش پلن: ${editing.title}`}
              </h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {editing.id === null && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">کد یکتای انگلیسی</label>
                  <input
                    required
                    dir="ltr"
                    placeholder="physical_gold_90d"
                    value={editing.code}
                    onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              )}
              <div className={editing.id === null ? '' : 'sm:col-span-2'}>
                <label className="block font-semibold text-slate-700 mb-1">عنوان فارسی پلن</label>
                <input
                  required
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">مبلغ (تومان)</label>
                <input
                  type="number"
                  min={0}
                  dir="ltr"
                  required
                  value={editing.price_toman}
                  onChange={(e) => setEditing({ ...editing, price_toman: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">مدت اعتبار (روز)</label>
                <input
                  type="number"
                  min={1}
                  dir="ltr"
                  required
                  value={editing.duration_days}
                  onChange={(e) => setEditing({ ...editing, duration_days: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">نوع کسب‌وکار هدف</label>
                <select
                  value={editing.place_scope}
                  onChange={(e) => setEditing({ ...editing, place_scope: e.target.value as 'physical' | 'online' | 'all' })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="physical">کسب‌وکار حضوری</option>
                  <option value="online">کسب‌وکار آنلاین</option>
                  <option value="all">همه کسب‌وکارها</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">سطح نمایش</label>
                <select
                  value={editing.tier_level}
                  onChange={(e) => setEditing({ ...editing, tier_level: e.target.value as 'free' | 'featured' | 'vip' })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="free">پایه (رایگان)</option>
                  <option value="featured">برگزیده</option>
                  <option value="vip">ویژه VIP</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">توضیحات کوتاه</label>
                <input
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <label className="flex items-center gap-2 font-semibold text-slate-700 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={editing.is_active}
                  onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
                />
                پلن فعال و قابل خرید در پنل مالکان باشد
              </label>
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-2">
              <div className="flex items-center justify-between">
                <strong className="text-xs text-slate-800">ماتریس قابلیت‌های پلن</strong>
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      ...editing,
                      features: [...editing.features, { feature_key: '', feature_label: '', feature_value: 'true' }],
                    })
                  }
                  className="text-xs font-semibold text-teal-800 hover:underline"
                >
                  + افزودن قابلیت
                </button>
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto pl-1">
                {editing.features.map((f, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center text-xs">
                    <input
                      dir="ltr"
                      placeholder="key"
                      value={f.feature_key}
                      onChange={(e) => {
                        const next = [...editing.features];
                        next[idx] = { ...next[idx], feature_key: e.target.value };
                        setEditing({ ...editing, features: next });
                      }}
                      className="col-span-3 px-2 py-1.5 border border-slate-200 rounded"
                    />
                    <input
                      placeholder="برچسب فارسی"
                      value={f.feature_label}
                      onChange={(e) => {
                        const next = [...editing.features];
                        next[idx] = { ...next[idx], feature_label: e.target.value };
                        setEditing({ ...editing, features: next });
                      }}
                      className="col-span-5 px-2 py-1.5 border border-slate-200 rounded"
                    />
                    <input
                      dir="ltr"
                      placeholder="value"
                      value={f.feature_value}
                      onChange={(e) => {
                        const next = [...editing.features];
                        next[idx] = { ...next[idx], feature_value: e.target.value };
                        setEditing({ ...editing, features: next });
                      }}
                      className="col-span-3 px-2 py-1.5 border border-slate-200 rounded"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          features: editing.features.filter((_, i) => i !== idx),
                        })
                      }
                      className="col-span-1 text-rose-600 hover:text-rose-800 flex justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-xs font-semibold border border-slate-200 rounded-lg"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-lg disabled:opacity-60"
              >
                {saving ? 'در حال ذخیره...' : 'ذخیره پلن'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. Transactions, Subscriptions & 48h Recovery Console Tab
// ============================================================================

export function BillingTransactionsTab({
  user,
  locale,
  onFeedback,
}: {
  user: AuthUser;
  locale: Locale;
  onFeedback: (msg: string) => void;
}) {
  const canManage = hasPermission(user, 'payment.manage');
  const [subTab, setSubTab] = useState<'transactions' | 'subscriptions'>('transactions');
  const [txs, setTxs] = useState<CrmTransaction[]>([]);
  const [subs, setSubs] = useState<CrmSubscription[]>([]);
  const [gateways, setGateways] = useState<GatewayStatusItem[]>([]);
  const [summary, setSummary] = useState<{
    total_paid_toman: number;
    paid_count: number;
    verify_pending_count: number;
    pending_count: number;
    active_subscriptions: number;
  } | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [gwFilter, setGwFilter] = useState('');
  const [search, setSearch] = useState('');
  const [subStatusFilter, setSubStatusFilter] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [runningRecovery, setRunningRecovery] = useState(false);

  const loadBilling = async () => {
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (gwFilter) params.set('gateway', gwFilter);
      if (search.trim()) params.set('q', search.trim());

      const [txRes, subRes] = await Promise.all([
        apiFetch<{ items: CrmTransaction[]; gateways: GatewayStatusItem[]; summary: typeof summary }>(
          `/api/admin/billing/transactions?${params.toString()}`
        ),
        apiFetch<{ items: CrmSubscription[] }>(
          `/api/admin/billing/subscriptions${subStatusFilter ? `?status=${subStatusFilter}` : ''}`
        ),
      ]);
      setTxs(txRes.items);
      setGateways(txRes.gateways);
      setSummary(txRes.summary);
      setSubs(subRes.items);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری اطلاعات مالی');
    }
  };

  useEffect(() => {
    void loadBilling();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, gwFilter, subStatusFilter]);

  const handleReverify = async (txId: string) => {
    setBusyId(txId);
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/billing/transactions/${txId}/reverify`, {
        method: 'POST',
      });
      onFeedback(res.message);
      await loadBilling();
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در استعلام مجدد');
    } finally {
      setBusyId(null);
    }
  };

  const handleRunRecovery = async () => {
    setRunningRecovery(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/billing/recovery/run', { method: 'POST' });
      onFeedback(res.message);
      await loadBilling();
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در اجرای چرخه بازیابی');
    } finally {
      setRunningRecovery(false);
    }
  };

  const handleCancelSub = async (subId: number) => {
    setBusyId(`sub-${subId}`);
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/billing/subscriptions/${subId}/cancel`, {
        method: 'PATCH',
      });
      onFeedback(res.message);
      await loadBilling();
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در لغو اشتراک');
    } finally {
      setBusyId(null);
    }
  };

  const downloadTransactionsCsv = async () => {
    const token = getAccessToken();
    const res = await fetch('/api/admin/billing/export', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kojaqom-transactions.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Live Gateway Key Readiness Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <strong className="text-slate-900">وضعیت اتصال درگاه‌های واقعی:</strong>
          {gateways.map((gw) => (
            <div key={gw.code} className="flex items-center gap-1.5">
              {gw.configured ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600" />
              )}
              <span className="font-semibold text-slate-800">{gw.label_fa}:</span>
              <span className={gw.configured ? 'text-emerald-700 font-bold' : 'text-amber-700 font-semibold'}>
                {gw.configured ? 'کلید واقعی تنظیم شده' : 'کلید تنظیم نشده (غیرفعال)'}
              </span>
            </div>
          ))}
        </div>
        <span className="text-[11px] text-slate-500">تنظیم کلیدهای پذیرنده از بخش «خزانه رازها» یا فایل env سرور</span>
      </div>

      {/* KPI Row */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">کل تراکنش‌های موفق</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">{faPrice(summary.total_paid_toman || 0)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">اشتراک‌های فعال</div>
            <div className="text-xl font-extrabold text-emerald-800 mt-1 tabular-nums">{faNum(summary.active_subscriptions || 0)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">صف بازیابی (verify_pending)</div>
            <div className="text-xl font-extrabold text-amber-700 mt-1 tabular-nums">{faNum(summary.verify_pending_count || 0)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">در انتظار پرداخت (pending)</div>
            <div className="text-xl font-extrabold text-slate-700 mt-1 tabular-nums">{faNum(summary.pending_count || 0)}</div>
          </div>
        </div>
      )}

      {/* Sub-Tabs & Actions */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setSubTab('transactions')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg ${
                subTab === 'transactions' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              تراکنش‌ها و بازیابی ({faNum(txs.length)})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('subscriptions')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg ${
                subTab === 'subscriptions' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              اشتراک‌های مکان‌ها ({faNum(subs.length)})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <button
                type="button"
                disabled={runningRecovery}
                onClick={() => void handleRunRecovery()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 rounded-lg disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${runningRecovery ? 'animate-spin' : ''}`} />
                اجرای سرویس بازیابی ۴۸ ساعته
              </button>
            )}
            <button
              type="button"
              onClick={() => void downloadTransactionsCsv()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-700"
            >
              <Download className="w-3.5 h-3.5" />
              خروجی CSV
            </button>
          </div>
        </div>

        {subTab === 'transactions' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="">همه وضعیت‌ها</option>
                <option value="paid">پرداخت‌شده (paid)</option>
                <option value="verify_pending">صف بازیابی (verify_pending)</option>
                <option value="pending">انتظار پرداخت (pending)</option>
                <option value="failed">ناموفق (failed)</option>
                <option value="expired">منقضی‌شده (expired)</option>
              </select>
              <select
                value={gwFilter}
                onChange={(e) => setGwFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="">همه درگاه‌ها</option>
                <option value="zarinpal">زرین‌پال</option>
                <option value="zibal">زیبال</option>
              </select>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void loadBilling();
                }}
                className="flex gap-1.5 flex-1 min-w-[200px]"
              >
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="جستجو بر اساس شماره فاکتور، کد رهگیری یا نام کسب‌وکار..."
                  className="flex-1 px-3 py-2 border border-slate-200 rounded-lg"
                />
                <button type="submit" className="px-3.5 py-2 bg-slate-900 text-white font-semibold rounded-lg">
                  جستجو
                </button>
              </form>
            </div>

            {txs.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">تراکنشی با این فیلتر یافت نشد.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right tabular-nums">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2.5 px-2">فاکتور / تاریخ</th>
                      <th className="py-2.5 px-2">کسب‌وکار / مالک</th>
                      <th className="py-2.5 px-2">پلن / مبلغ</th>
                      <th className="py-2.5 px-2">درگاه / کارت</th>
                      <th className="py-2.5 px-2">وضعیت / رهگیری</th>
                      {canManage && <th className="py-2.5 px-2">اقدام</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {txs.map((tx) => {
                      const st = TX_STATUS_LABELS[tx.status] || { label: tx.status, cls: 'text-slate-600' };
                      return (
                        <tr key={tx.id}>
                          <td className="py-3 px-2">
                            <div className="font-mono font-bold text-slate-900" dir="ltr">
                              {tx.invoice_number}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {formatJalaliDateTime(tx.created_at, locale)}
                            </div>
                          </td>
                          <td className="py-3 px-2">
                            <div className="font-bold text-slate-900">{tx.place_title || '—'}</div>
                            <div className="text-[11px] text-slate-500">{tx.owner_brand || tx.owner_name || '—'}</div>
                          </td>
                          <td className="py-3 px-2">
                            <div className="font-semibold text-slate-800">{tx.plan_title || '—'}</div>
                            <div className="text-teal-800 font-bold">{faPrice(tx.amount_toman)}</div>
                          </td>
                          <td className="py-3 px-2">
                            <div className="font-semibold">{tx.gateway === 'zibal' ? 'زیبال' : 'زرین‌پال'}</div>
                            {tx.card_pan_masked && (
                              <div className="font-mono text-[11px] text-slate-500" dir="ltr">
                                {tx.card_pan_masked}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-2">
                            <div className={st.cls}>{st.label}</div>
                            {tx.ref_id && (
                              <div className="font-mono text-[11px] text-slate-600" dir="ltr">
                                Ref: {tx.ref_id}
                              </div>
                            )}
                            {tx.last_error && (
                              <div className="text-[11px] text-rose-700 mt-0.5 max-w-[240px] truncate" title={tx.last_error}>
                                {tx.last_error}
                              </div>
                            )}
                            {tx.status === 'verify_pending' && (
                              <div className="text-[10px] text-amber-800 mt-0.5">
                                تلاش {faNum(tx.verify_attempts)} · استعلام بعدی: {formatJalaliDateTime(tx.next_verify_at, locale)}
                              </div>
                            )}
                          </td>
                          {canManage && (
                            <td className="py-3 px-2">
                              {(tx.status === 'verify_pending' || tx.status === 'pending') && (
                                <button
                                  type="button"
                                  disabled={busyId === tx.id}
                                  onClick={() => void handleReverify(tx.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-teal-300 bg-teal-50 text-teal-900 font-semibold rounded-lg disabled:opacity-50"
                                >
                                  <RefreshCw className={`w-3 h-3 ${busyId === tx.id ? 'animate-spin' : ''}`} />
                                  استعلام مجدد
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {subTab === 'subscriptions' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs">
              <select
                value={subStatusFilter}
                onChange={(e) => setSubStatusFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="">همه اشتراک‌ها</option>
                <option value="active">فعال (active)</option>
                <option value="expired">منقضی‌شده (expired)</option>
                <option value="cancelled">لغوشده (cancelled)</option>
              </select>
            </div>

            {subs.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">اشتراکی ثبت نشده است.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right tabular-nums">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2.5 px-2">کسب‌وکار / مالک</th>
                      <th className="py-2.5 px-2">پلن</th>
                      <th className="py-2.5 px-2">شروع / انقضا</th>
                      <th className="py-2.5 px-2">فاکتور / رهگیری</th>
                      <th className="py-2.5 px-2">وضعیت</th>
                      {canManage && <th className="py-2.5 px-2">اقدام</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {subs.map((sub) => {
                      const st = SUB_STATUS_LABELS[sub.status] || { label: sub.status, cls: 'text-slate-600' };
                      return (
                        <tr key={sub.id}>
                          <td className="py-3 px-2">
                            <div className="font-bold text-slate-900">{sub.place_title || '—'}</div>
                            <div className="text-[11px] text-slate-500">{sub.owner_brand || sub.owner_name || '—'}</div>
                          </td>
                          <td className="py-3 px-2 font-semibold text-teal-800">{sub.plan_title || '—'}</td>
                          <td className="py-3 px-2">
                            <div>از {formatJalaliDate(sub.starts_at, locale)}</div>
                            <div className="text-slate-500">تا {formatJalaliDate(sub.ends_at, locale)}</div>
                          </td>
                          <td className="py-3 px-2 font-mono text-[11px]" dir="ltr">
                            <div>{sub.invoice_number || '—'}</div>
                            {sub.ref_id && <div className="text-slate-500">Ref: {sub.ref_id}</div>}
                          </td>
                          <td className="py-3 px-2">
                            <span className={st.cls}>{st.label}</span>
                          </td>
                          {canManage && (
                            <td className="py-3 px-2">
                              {sub.status === 'active' && (
                                <button
                                  type="button"
                                  disabled={busyId === `sub-${sub.id}`}
                                  onClick={() => void handleCancelSub(sub.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-rose-300 text-rose-700 hover:bg-rose-50 font-semibold rounded-lg"
                                >
                                  <ShieldAlert className="w-3 h-3" />
                                  لغو اشتراک
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
