import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Download,
  Play,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Webhook,
  Zap,
} from 'lucide-react';
import { apiFetch, AuthUser, faNum, faPrice, getAccessToken } from '../lib/api';
import { formatJalaliDate, formatJalaliDateTime, Locale } from '../i18n';

// ============================================================================
// 1. SMS Center Tab (Templates + Queue + Masked Logs)
// ============================================================================

interface SmsOverviewPayload {
  templates: Array<{
    id: number;
    code: string;
    title: string;
    body_template: string;
    provider_pattern: string;
    is_active: number;
  }>;
  queue: Array<{
    id: string;
    recipient_masked: string;
    template_code: string;
    rendered_body: string;
    status: string;
    attempt_count: number;
    max_attempts: number;
    last_error: string;
    source_type: string;
    created_at: string;
    sent_at: string | null;
  }>;
  logs: Array<{
    id: number;
    recipient_masked: string;
    template_code: string;
    provider: string;
    status: string;
    provider_message_id: string;
    error_message: string;
    attempt_number: number;
    created_at: string;
  }>;
}

export function SmsCenterTab({
  locale,
  onFeedback,
}: {
  locale: Locale;
  onFeedback: (msg: string) => void;
}) {
  const [data, setData] = useState<SmsOverviewPayload | null>(null);
  const [busy, setBusy] = useState(false);

  const [sendForm, setSendForm] = useState({
    phone: '',
    template_code: '',
    custom_body: '',
    owner_name: '',
    business_name: '',
  });

  const [tplForm, setTplForm] = useState({
    code: '',
    title: '',
    body_template: '',
    provider_pattern: '',
  });

  const load = async () => {
    try {
      const res = await apiFetch<SmsOverviewPayload>('/api/admin/sms/overview');
      setData(res);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری مرکز پیامک');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/sms/send', {
        method: 'POST',
        body: JSON.stringify({
          phone: sendForm.phone,
          template_code: sendForm.template_code || undefined,
          custom_body: sendForm.template_code ? undefined : sendForm.custom_body,
          variables: {
            owner_name: sendForm.owner_name,
            business_name: sendForm.business_name,
          },
          dispatch_now: true,
        }),
      });
      onFeedback(res.message);
      setSendForm((p) => ({ ...p, phone: '', custom_body: '' }));
      await load();
    } catch (e2) {
      onFeedback(e2 instanceof Error ? e2.message : 'خطا در ثبت پیامک');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/sms/templates', {
        method: 'POST',
        body: JSON.stringify(tplForm),
      });
      onFeedback(res.message);
      setTplForm({ code: '', title: '', body_template: '', provider_pattern: '' });
      await load();
    } catch (e2) {
      onFeedback(e2 instanceof Error ? e2.message : 'خطا در ذخیره قالب');
    }
  };

  const handleProcessQueue = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/sms/process-queue', { method: 'POST' });
      onFeedback(res.message);
      await load();
    } catch (e2) {
      onFeedback(e2 instanceof Error ? e2.message : 'خطا در پردازش صف پیامک');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {locale === 'en' ? 'SMS Queue & Masked Delivery Logs' : 'مرکز ارسال پیامک، قالب‌ها و صف تلاش مجدد'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ارسال واقعی فقط با کلید پیکربندی‌شده در خزانه رازها انجام می‌شود و تمامی شماره‌ها در گزارش‌ها به‌صورت ماسک‌شده ثبت می‌گردند.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleProcessQueue()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-200 hover:bg-slate-50 rounded-lg"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            پردازش فوری صف پیامک
          </button>
        </div>

        <form onSubmit={handleSend} className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
          <input
            required
            dir="ltr"
            placeholder="0912xxxxxxx"
            value={sendForm.phone}
            onChange={(e) => setSendForm({ ...sendForm, phone: e.target.value })}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <select
            value={sendForm.template_code}
            onChange={(e) => setSendForm({ ...sendForm, template_code: e.target.value })}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="">متن آزاد (بدون قالب)</option>
            {(data?.templates || []).map((t) => (
              <option key={t.code} value={t.code}>
                {t.title} ({t.code})
              </option>
            ))}
          </select>
          <input
            placeholder="متغیر owner_name (اختیاری)"
            value={sendForm.owner_name}
            onChange={(e) => setSendForm({ ...sendForm, owner_name: e.target.value })}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          {!sendForm.template_code ? (
            <textarea
              required
              rows={2}
              placeholder="متن پیامک..."
              value={sendForm.custom_body}
              onChange={(e) => setSendForm({ ...sendForm, custom_body: e.target.value })}
              className="sm:col-span-3 p-2.5 text-sm border border-slate-200 rounded-lg"
            />
          ) : (
            <input
              placeholder="متغیر business_name (اختیاری)"
              value={sendForm.business_name}
              onChange={(e) => setSendForm({ ...sendForm, business_name: e.target.value })}
              className="sm:col-span-3 px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          )}
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg"
            >
              <Send className="w-3.5 h-3.5" />
              ثبت در صف و ارسال
            </button>
          </div>
        </form>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">قالب‌های پیامکی با متغیرها</h3>
        <form onSubmit={handleSaveTemplate} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            required
            dir="ltr"
            placeholder="کد قالب (مثلاً followup_1)"
            value={tplForm.code}
            onChange={(e) => setTplForm({ ...tplForm, code: e.target.value })}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
          <input
            required
            placeholder="عنوان فارسی قالب"
            value={tplForm.title}
            onChange={(e) => setTplForm({ ...tplForm, title: e.target.value })}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
          <input
            dir="ltr"
            placeholder="کد پترن پنل پیامک (اختیاری)"
            value={tplForm.provider_pattern}
            onChange={(e) => setTplForm({ ...tplForm, provider_pattern: e.target.value })}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
          <textarea
            required
            rows={2}
            placeholder="متن قالب با متغیر مثل {{owner_name}} و {{business_name}}"
            value={tplForm.body_template}
            onChange={(e) => setTplForm({ ...tplForm, body_template: e.target.value })}
            className="sm:col-span-3 p-2.5 text-xs border border-slate-200 rounded-lg"
          />
          <div className="sm:col-span-3">
            <button type="submit" className="px-4 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg">
              ذخیره / به‌روزرسانی قالب
            </button>
          </div>
        </form>

        <div className="divide-y divide-slate-100 text-xs">
          {(data?.templates || []).map((t) => (
            <div key={t.code} className="py-2.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <strong className="text-slate-900">{t.title}</strong>
                <span dir="ltr" className="font-mono text-teal-800">{t.code}</span>
              </div>
              <p className="text-slate-600">{t.body_template}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">گزارش پیامک‌ها (شماره ماسک‌شده)</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right tabular-nums">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 px-2">شماره گیرنده</th>
                <th className="py-2 px-2">قالب / سرویس‌دهنده</th>
                <th className="py-2 px-2">وضعیت</th>
                <th className="py-2 px-2">توضیح / خطا</th>
                <th className="py-2 px-2">زمان</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.logs || []).map((l) => (
                <tr key={l.id}>
                  <td className="py-2 px-2 font-mono" dir="ltr">{l.recipient_masked}</td>
                  <td className="py-2 px-2">{l.template_code || 'آزاد'} · {l.provider}</td>
                  <td className="py-2 px-2">
                    <span
                      className={
                        l.status === 'sent'
                          ? 'text-emerald-700 font-bold'
                          : l.status === 'not_configured'
                            ? 'text-amber-700 font-bold'
                            : 'text-rose-700 font-bold'
                      }
                    >
                      {l.status === 'sent' ? 'ارسال‌شده' : l.status === 'not_configured' ? 'کلید تنظیم‌نشده' : 'ناموفق'}
                    </span>
                  </td>
                  <td className="py-2 px-2 text-slate-600 max-w-xs truncate">{l.error_message || l.provider_message_id || '—'}</td>
                  <td className="py-2 px-2 text-slate-500">{formatJalaliDateTime(l.created_at)}</td>
                </tr>
              ))}
              {(data?.logs || []).length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">هنوز لاگ پیامکی ثبت نشده است.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// 2. Outbound HTTPS HMAC Webhooks Tab
// ============================================================================

interface WebhooksPayload {
  items: Array<{
    id: string;
    title: string;
    url: string;
    secret_hint: string;
    subscribed_events: string[];
    is_active: number;
    created_at: string;
  }>;
  deliveries: Array<{
    id: string;
    webhook_title: string;
    event_type: string;
    status: string;
    http_status: number | null;
    attempt_count: number;
    last_error: string;
    created_at: string;
  }>;
  event_types: Array<{ key: string; label_fa: string }>;
}

export function WebhooksTab({
  onFeedback,
}: {
  locale: Locale;
  onFeedback: (msg: string) => void;
}) {
  const [data, setData] = useState<WebhooksPayload | null>(null);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>(['lead.created', 'payment.succeeded']);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await apiFetch<WebhooksPayload>('/api/admin/webhooks');
      setData(res);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری وب‌هوک‌ها');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleEvent = (key: string) => {
    setSelectedEvents((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevealedSecret(null);
    try {
      const res = await apiFetch<{ message: string; secret_once?: string }>('/api/admin/webhooks', {
        method: 'POST',
        body: JSON.stringify({ title, url, subscribed_events: selectedEvents, is_active: true }),
      });
      onFeedback(res.message);
      if (res.secret_once) setRevealedSecret(res.secret_once);
      setTitle('');
      setUrl('');
      await load();
    } catch (e2) {
      onFeedback(e2 instanceof Error ? e2.message : 'خطا در ثبت وب‌هوک');
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Webhook className="w-5 h-5 text-teal-700" />
          <div>
            <h2 className="text-base font-bold text-slate-900">وب‌هوک‌های خروجی امن (HTTPS + امضای HMAC)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              فقط نشانی‌های HTTPS معتبر پذیرفته می‌شوند و آدرس‌های داخلی یا محلی پس از بررسی DNS به‌طور خودکار مسدود می‌گردند.
            </p>
          </div>
        </div>

        {revealedSecret && (
          <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 space-y-1">
            <strong>کلید امضای HMAC (فقط یک‌بار نمایش داده می‌شود — همین حالا ذخیره کنید):</strong>
            <div dir="ltr" className="font-mono bg-white px-2.5 py-1.5 border border-amber-200 rounded select-all">
              {revealedSecret}
            </div>
          </div>
        )}

        <form onSubmit={handleCreate} className="space-y-3 pt-2 border-t border-slate-100">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              required
              placeholder="عنوان وب‌هوک (مثلاً سیستم حسابداری)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <input
              required
              dir="ltr"
              placeholder="https://hooks.example.com/kojaqom"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex flex-wrap gap-3 text-xs">
            {(data?.event_types || []).map((ev) => (
              <label key={ev.key} className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={selectedEvents.includes(ev.key)}
                  onChange={() => toggleEvent(ev.key)}
                />
                <span>{ev.label_fa}</span>
              </label>
            ))}
          </div>
          <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 text-white text-xs font-semibold rounded-lg">
            <Plus className="w-3.5 h-3.5" />
            ثبت وب‌هوک خروجی
          </button>
        </form>

        <div className="divide-y divide-slate-100 pt-2">
          {(data?.items || []).map((w) => (
            <div key={w.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <strong className="text-sm text-slate-900">{w.title}</strong>
                <div dir="ltr" className="font-mono text-slate-600">{w.url}</div>
                <div className="text-slate-500">
                  امضا: <span dir="ltr" className="font-mono">{w.secret_hint}</span> · رویدادها: {w.subscribed_events.join('، ')}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const r = await apiFetch<{ message: string }>(`/api/admin/webhooks/${w.id}/test`, { method: 'POST' });
                    onFeedback(r.message);
                    await load();
                  }}
                  className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg font-semibold"
                >
                  تست ارسال
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/admin/webhooks/${w.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ is_active: w.is_active !== 1 }),
                    });
                    await load();
                  }}
                  className="px-2.5 py-1.5 border border-slate-200 rounded-lg font-semibold"
                >
                  {w.is_active === 1 ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/admin/webhooks/${w.id}`, { method: 'DELETE' });
                    await load();
                  }}
                  className="p-1.5 text-rose-700 border border-rose-200 rounded-lg"
                  title="حذف"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">تاریخچه ارسال وب‌هوک‌ها</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right tabular-nums">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 px-2">وب‌هوک / رویداد</th>
                <th className="py-2 px-2">وضعیت / کد HTTP</th>
                <th className="py-2 px-2">تلاش</th>
                <th className="py-2 px-2">جزئیات</th>
                <th className="py-2 px-2">زمان</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.deliveries || []).map((d) => (
                <tr key={d.id}>
                  <td className="py-2 px-2">
                    <strong className="text-slate-900 block">{d.webhook_title}</strong>
                    <span dir="ltr" className="font-mono text-slate-500">{d.event_type}</span>
                  </td>
                  <td className="py-2 px-2">
                    <span className={d.status === 'delivered' ? 'text-emerald-700 font-bold' : d.status === 'blocked_ssrf' ? 'text-rose-700 font-bold' : 'text-amber-700 font-semibold'}>
                      {d.status} {d.http_status ? `(${d.http_status})` : ''}
                    </span>
                  </td>
                  <td className="py-2 px-2">{faNum(d.attempt_count)}</td>
                  <td className="py-2 px-2 text-slate-600 max-w-xs truncate">{d.last_error || '—'}</td>
                  <td className="py-2 px-2 text-slate-500">{formatJalaliDateTime(d.created_at)}</td>
                </tr>
              ))}
              {(data?.deliveries || []).length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">هنوز درخواستی ارسال نشده است.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// 3. Automation Rules Tab (Event -> Conditions -> Actions)
// ============================================================================

interface AutomationsPayload {
  rules: Array<{
    id: string;
    name: string;
    trigger_event: string;
    conditions: Record<string, unknown>;
    actions: Array<Record<string, unknown>>;
    is_active: number;
    created_at: string;
  }>;
  recent_runs: Array<{
    id: number;
    rule_name: string;
    trigger_event: string;
    entity_type: string;
    entity_id: string;
    status: string;
    created_at: string;
  }>;
  trigger_events: Array<{ key: string; label_fa: string }>;
  sms_templates: Array<{ code: string; title: string }>;
  webhooks: Array<{ id: string; title: string }>;
  staff: Array<{ id: number; name: string; role: string }>;
}

export function AutomationsTab({
  onFeedback,
}: {
  locale: Locale;
  onFeedback: (msg: string) => void;
}) {
  const [data, setData] = useState<AutomationsPayload | null>(null);
  const [name, setName] = useState('');
  const [triggerEvent, setTriggerEvent] = useState('lead.created');
  const [daysBeforeExpiry, setDaysBeforeExpiry] = useState('7');
  const [unansweredHours, setUnansweredHours] = useState('4');
  const [minScore, setMinScore] = useState('');
  const [actionType, setActionType] = useState<'create_task' | 'send_sms' | 'trigger_webhook' | 'assign_lead'>('create_task');
  const [taskTitle, setTaskTitle] = useState('پیگیری فوری {{business_name}}');
  const [smsTemplateCode, setSmsTemplateCode] = useState('lead_welcome');
  const [assignUserId, setAssignUserId] = useState('');
  const [webhookId, setWebhookId] = useState('');

  const load = async () => {
    try {
      const res = await apiFetch<AutomationsPayload>('/api/admin/automations');
      setData(res);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری قوانین اتوماسیون');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const conditions: Record<string, unknown> = {};
    if (triggerEvent === 'subscription.expiring') conditions.days_before_expiry = Number(daysBeforeExpiry);
    if (triggerEvent === 'ticket.unanswered') conditions.unanswered_hours = Number(unansweredHours);
    if (minScore.trim()) conditions.min_priority_score = Number(minScore);

    let action: Record<string, unknown>;
    if (actionType === 'send_sms') {
      action = { type: 'send_sms', template_code: smsTemplateCode };
    } else if (actionType === 'trigger_webhook') {
      action = { type: 'trigger_webhook', ...(webhookId ? { webhook_id: webhookId } : {}) };
    } else if (actionType === 'assign_lead') {
      action = { type: 'assign_lead', user_id: Number(assignUserId) };
    } else {
      action = {
        type: 'create_task',
        title_template: taskTitle,
        due_in_hours: 24,
        priority: 'high',
        assign_to_user_id: assignUserId ? Number(assignUserId) : null,
      };
    }

    try {
      const res = await apiFetch<{ message: string }>('/api/admin/automations', {
        method: 'POST',
        body: JSON.stringify({ name, trigger_event: triggerEvent, conditions, actions: [action], is_active: true }),
      });
      onFeedback(res.message);
      setName('');
      await load();
    } catch (e2) {
      onFeedback(e2 instanceof Error ? e2.message : 'خطا در ثبت قانون اتوماسیون');
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-teal-700" />
            <div>
              <h2 className="text-base font-bold text-slate-900">موتور قوانین اتوماسیون (رویداد ← شرط ← اقدام)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                تعریف اقدام خودکار (پیامک، وظیفه یادآوری، وب‌هوک یا ارجاع کارشناس) برای رویدادهای فروش، انقضای پلن ۷/۳/۱ روزه و تیکت بی‌پاسخ.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              const r = await apiFetch<{ message: string }>('/api/admin/automations/run-cycle', { method: 'POST' });
              onFeedback(r.message);
              await load();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-200 hover:bg-slate-50 rounded-lg"
          >
            <Play className="w-3.5 h-3.5" />
            اجرای دستی چرخه زمان‌بندی
          </button>
        </div>

        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
          <input
            required
            placeholder="نام قانون (مثلاً یادآوری ۳ روز مانده به انقضا)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <select
            value={triggerEvent}
            onChange={(e) => setTriggerEvent(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            {(data?.trigger_events || []).map((ev) => (
              <option key={ev.key} value={ev.key}>{ev.label_fa}</option>
            ))}
          </select>
          <select
            value={actionType}
            onChange={(e) => setActionType(e.target.value as typeof actionType)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="create_task">اقدام: ساخت وظیفه یادآوری</option>
            <option value="send_sms">اقدام: ارسال پیامک با قالب</option>
            <option value="trigger_webhook">اقدام: ارسال وب‌هوک خروجی</option>
            <option value="assign_lead">اقدام: ارجاع خودکار لید به کارشناس</option>
          </select>

          {triggerEvent === 'subscription.expiring' && (
            <select
              value={daysBeforeExpiry}
              onChange={(e) => setDaysBeforeExpiry(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="7">شرط: ۷ روز پیش از انقضا</option>
              <option value="3">شرط: ۳ روز پیش از انقضا</option>
              <option value="1">شرط: ۱ روز پیش از انقضا</option>
            </select>
          )}
          {triggerEvent === 'ticket.unanswered' && (
            <input
              type="number"
              min={1}
              value={unansweredHours}
              onChange={(e) => setUnansweredHours(e.target.value)}
              placeholder="حداقل ساعت بی‌پاسخ (مثلاً 4)"
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          )}
          {(triggerEvent === 'lead.created' || triggerEvent === 'lead.stage_changed') && (
            <input
              type="number"
              min={0}
              max={100}
              value={minScore}
              onChange={(e) => setMinScore(e.target.value)}
              placeholder="شرط حداقل امتیاز لید (اختیاری)"
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          )}

          {actionType === 'create_task' && (
            <input
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="عنوان وظیفه (با متغیر {{business_name}})"
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          )}
          {actionType === 'send_sms' && (
            <select
              value={smsTemplateCode}
              onChange={(e) => setSmsTemplateCode(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              {(data?.sms_templates || []).map((t) => (
                <option key={t.code} value={t.code}>{t.title}</option>
              ))}
            </select>
          )}
          {actionType === 'trigger_webhook' && (
            <select
              value={webhookId}
              onChange={(e) => setWebhookId(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="">همه وب‌هوک‌های مشترک این رویداد</option>
              {(data?.webhooks || []).map((w) => (
                <option key={w.id} value={w.id}>{w.title}</option>
              ))}
            </select>
          )}
          {(actionType === 'create_task' || actionType === 'assign_lead') && (
            <select
              required={actionType === 'assign_lead'}
              value={assignUserId}
              onChange={(e) => setAssignUserId(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="">{actionType === 'assign_lead' ? 'انتخاب کارشناس مقصد...' : 'مسئول وظیفه (اختیاری)'}</option>
              {(data?.staff || []).map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          )}

          <div className="sm:col-span-3">
            <button type="submit" className="px-4 py-2 bg-teal-700 text-white text-xs font-semibold rounded-lg">
              ثبت قانون اتوماسیون
            </button>
          </div>
        </form>

        <div className="divide-y divide-slate-100 pt-2">
          {(data?.rules || []).map((r) => (
            <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <strong className="text-sm text-slate-900">{r.name}</strong>
                <div className="text-slate-600">
                  رویداد: <span dir="ltr" className="font-mono text-teal-800">{r.trigger_event}</span> · وضعیت:{' '}
                  <strong className={r.is_active === 1 ? 'text-emerald-700' : 'text-slate-400'}>
                    {r.is_active === 1 ? 'فعال' : 'متوقف'}
                  </strong>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/admin/automations/${r.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ is_active: r.is_active !== 1 }),
                    });
                    await load();
                  }}
                  className="px-2.5 py-1.5 border border-slate-200 rounded-lg font-semibold"
                >
                  {r.is_active === 1 ? 'توقف' : 'فعال‌سازی'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/admin/automations/${r.id}`, { method: 'DELETE' });
                    await load();
                  }}
                  className="p-1.5 text-rose-700 border border-rose-200 rounded-lg"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">آخرین اجراهای خودکار</h3>
        <div className="divide-y divide-slate-100 text-xs">
          {(data?.recent_runs || []).map((run) => (
            <div key={run.id} className="py-2 flex items-center justify-between gap-2">
              <div>
                <strong className="text-slate-900">{run.rule_name}</strong> —{' '}
                <span dir="ltr" className="font-mono text-teal-800">{run.trigger_event}</span> ({run.entity_type} #{run.entity_id})
              </div>
              <span className="text-slate-500">{formatJalaliDateTime(run.created_at)}</span>
            </div>
          ))}
          {(data?.recent_runs || []).length === 0 && (
            <p className="py-4 text-slate-500 text-center">هنوز اجرای اتوماسیونی ثبت نشده است.</p>
          )}
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// 4. Follow-up Tasks Tab (tasks)
// ============================================================================

interface TasksPayload {
  items: Array<{
    id: string;
    title: string;
    description: string;
    entity_type: string;
    entity_id: string;
    assigned_to: number | null;
    assignee_name: string | null;
    due_at: string;
    priority: string;
    status: string;
    created_at: string;
  }>;
  staff: Array<{ id: number; name: string; role: string }>;
}

export function TasksTab({
  onFeedback,
}: {
  user: AuthUser;
  locale: Locale;
  onFeedback: (msg: string) => void;
}) {
  const [data, setData] = useState<TasksPayload | null>(null);
  const [filterScope, setFilterScope] = useState<'all' | 'mine'>('all');
  const [filterStatus, setFilterStatus] = useState('');
  const [form, setForm] = useState({
    title: '',
    description: '',
    entity_type: 'lead',
    entity_id: '',
    assigned_to: '',
    due_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16),
    priority: 'normal',
  });

  const load = async () => {
    try {
      const qs = new URLSearchParams();
      if (filterScope === 'mine') qs.set('assigned_to', 'mine');
      if (filterStatus) qs.set('status', filterStatus);
      const res = await apiFetch<TasksPayload>(`/api/admin/tasks?${qs.toString()}`);
      setData(res);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری وظایف');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterScope, filterStatus]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/tasks', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          assigned_to: form.assigned_to ? Number(form.assigned_to) : undefined,
        }),
      });
      onFeedback(res.message);
      setForm((f) => ({ ...f, title: '', description: '', entity_id: '' }));
      await load();
    } catch (e2) {
      onFeedback(e2 instanceof Error ? e2.message : 'خطا در ثبت وظیفه');
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">وظایف پیگیری کارشناسان</h2>
          <p className="text-xs text-slate-500 mt-0.5">مدیریت یادآوری‌های تماس، پیگیری تمدید پلن و رسیدگی به پرونده‌ها با سررسید شمسی.</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <select value={filterScope} onChange={(e) => setFilterScope(e.target.value as 'all' | 'mine')} className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">
            <option value="all">همه کارشناسان</option>
            <option value="mine">فقط وظایف من</option>
          </select>
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">
            <option value="">همه وضعیت‌ها</option>
            <option value="open">باز</option>
            <option value="in_progress">در حال پیگیری</option>
            <option value="done">انجام‌شده</option>
          </select>
        </div>
      </div>

      <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
        <input
          required
          placeholder="عنوان وظیفه پیگیری"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
        />
        <select value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
          <option value="">محول به خودم</option>
          {(data?.staff || []).map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <input
          type="datetime-local"
          required
          value={form.due_at}
          onChange={(e) => setForm({ ...form, due_at: e.target.value })}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
        />
        <select value={form.entity_type} onChange={(e) => setForm({ ...form, entity_type: e.target.value })} className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
          <option value="lead">مرتبط با لید</option>
          <option value="owner">مرتبط با مالک</option>
          <option value="place">مرتبط با مکان</option>
          <option value="ticket">مرتبط با تیکت</option>
          <option value="general">عمومی</option>
        </select>
        <input
          placeholder="شناسه مرجع (اختیاری)"
          value={form.entity_id}
          onChange={(e) => setForm({ ...form, entity_id: e.target.value })}
          className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
        />
        <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
          <option value="low">اولویت پایین</option>
          <option value="normal">اولویت عادی</option>
          <option value="high">اولویت بالا</option>
          <option value="urgent">فوری</option>
        </select>
        <div className="sm:col-span-3">
          <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 text-white text-xs font-semibold rounded-lg">
            <Plus className="w-3.5 h-3.5" />
            ثبت وظیفه پیگیری
          </button>
        </div>
      </form>

      <div className="divide-y divide-slate-100">
        {(data?.items || []).map((tk) => {
          const isOverdue = tk.status !== 'done' && tk.status !== 'cancelled' && new Date(tk.due_at).getTime() < Date.now();
          return (
            <div key={tk.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <strong className={`text-sm ${tk.status === 'done' ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                    {tk.title}
                  </strong>
                  {isOverdue && <span className="text-rose-700 font-bold">عقب‌افتاده</span>}
                </div>
                <div className="text-slate-500 tabular-nums">
                  مسئول: {tk.assignee_name || 'تعیین‌نشده'} · سررسید: {formatJalaliDateTime(tk.due_at)} · اولویت: {tk.priority}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {tk.status !== 'done' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/tasks/${tk.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'done' }) });
                      await load();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 border border-emerald-300 text-emerald-800 font-semibold rounded-lg"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    تکمیل شد
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/admin/tasks/${tk.id}`, { method: 'DELETE' });
                    await load();
                  }}
                  className="p-1.5 text-rose-700 border border-rose-200 rounded-lg"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
        {(data?.items || []).length === 0 && (
          <p className="py-6 text-center text-xs text-slate-500">وظیفه‌ای در این فیلتر ثبت نشده است.</p>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 5. Analytics Reports Dashboard + CSV Export (report.view)
// ============================================================================

interface AnalyticsPayload {
  range: { from: string; to: string };
  conversion: {
    total_leads: number;
    won_leads: number;
    lost_leads: number;
    open_leads: number;
    avg_priority_score: number;
    conversion_rate_percent: number;
    by_stage: Array<{ code: string; title_fa: string; count: number }>;
  };
  breakdowns: {
    by_source: Array<{ source: string; total: number; won: number }>;
    by_category: Array<{ category_name: string; total: number; won: number }>;
    by_neighborhood: Array<{ neighborhood_name: string; total: number; won: number }>;
  };
  revenue: {
    paid_count: number;
    total_toman: number;
    avg_order_toman: number;
    by_day: Array<{ day: string; tx_count: number; amount_toman: number }>;
    by_plan: Array<{ plan_title: string; tx_count: number; amount_toman: number }>;
  };
  staff_performance: Array<{
    id: number;
    name: string;
    role: string;
    assigned_leads: number;
    won_leads: number;
    tasks_done: number;
    tasks_open: number;
    ticket_replies: number;
  }>;
  support_sla: {
    tickets_with_reply: number;
    avg_first_response_minutes: number;
    unanswered_open_tickets: number;
  };
  expiring_plans: Array<{
    id: string;
    place_title: string;
    owner_name: string;
    owner_brand: string;
    plan_title: string;
    ends_at: string;
    days_left: number;
    price_toman: number;
  }>;
  knowledge_metrics?: {
    total_knowledge_places: number;
    published_count: number;
    in_review_count: number;
    in_progress_count: number;
    stale_over_12m_count: number;
    pending_suggestions: number;
    resolved_suggestions: number;
    published_routes: number;
    saved_trips_count: number;
    translation_coverage: {
      published_knowledge: number;
      ar_published: number;
      en_published: number;
    };
    by_kind: Array<{
      kind_code: string;
      kind_title_fa: string;
      total: number;
      published: number;
      stale: number;
    }>;
  };
  zero_result_searches?: Array<{
    id: number;
    query_text: string;
    locale: string;
    layer_filter: string;
    kind_code: string;
    hit_count: number;
    last_searched_at: string;
  }>;
}

export function AnalyticsReportsTab({
  onFeedback,
}: {
  locale: Locale;
  onFeedback: (msg: string) => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400 * 1000).toISOString().slice(0, 10);
  const [fromDate, setFromDate] = useState(thirtyDaysAgo);
  const [toDate, setToDate] = useState(today);
  const [report, setReport] = useState<AnalyticsPayload | null>(null);

  const load = async (f = fromDate, t = toDate) => {
    try {
      const res = await apiFetch<AnalyticsPayload>(`/api/admin/analytics/reports?from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}`);
      setReport(res);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری گزارش‌های مدیریتی');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyPresetDays = (days: number) => {
    const f = new Date(Date.now() - days * 86400 * 1000).toISOString().slice(0, 10);
    setFromDate(f);
    setToDate(today);
    void load(f, today);
  };

  const downloadExport = async (section: 'revenue' | 'staff' | 'sources' | 'expiring' | 'zero_results' | 'knowledge') => {
    const token = getAccessToken();
    const res = await fetch(
      `/api/admin/analytics/export?section=${section}&from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'include' }
    );
    if (!res.ok) {
      onFeedback('خطا در تولید فایل CSV گزارش');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kojaqom-analytics-${section}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-teal-700" />
            <div>
              <h2 className="text-base font-bold text-slate-900">گزارش‌های تحلیلی و مدیریتی CRM</h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                بازه انتخابی: {formatJalaliDate(fromDate)} تا {formatJalaliDate(toDate)}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button type="button" onClick={() => applyPresetDays(7)} className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg">۷ روز</button>
            <button type="button" onClick={() => applyPresetDays(30)} className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg">۳۰ روز</button>
            <button type="button" onClick={() => applyPresetDays(90)} className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg">۹۰ روز</button>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-2 py-1 border border-slate-200 rounded-lg" />
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-2 py-1 border border-slate-200 rounded-lg" />
            <button type="button" onClick={() => void load()} className="px-3 py-1.5 bg-teal-700 text-white font-semibold rounded-lg">اعمال بازه</button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 text-xs">
          {([
            ['revenue', 'خروجی CSV درآمد'],
            ['staff', 'خروجی CSV عملکرد کارشناسان'],
            ['sources', 'خروجی CSV منابع لید'],
            ['expiring', 'خروجی CSV پلن‌های در حال انقضا'],
            ['knowledge', 'خروجی CSV مرجع دانش'],
            ['zero_results', 'خروجی CSV جست‌وجوهای بی‌نتیجه'],
          ] as const).map(([sec, label]) => (
            <button
              key={sec}
              type="button"
              onClick={() => void downloadExport(sec)}
              className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </section>

      {report && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 tabular-nums">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">نرخ تبدیل لیدها</div>
              <div className="text-2xl font-extrabold text-teal-800 mt-1">{faNum(report.conversion.conversion_rate_percent)}٪</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{faNum(report.conversion.won_leads || 0)} از {faNum(report.conversion.total_leads || 0)} لید</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">درآمد تاییدشده دوره</div>
              <div className="text-xl font-extrabold text-slate-900 mt-1">{faPrice(report.revenue.total_toman)}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{faNum(report.revenue.paid_count)} تراکنش موفق</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">میانگین اولین پاسخ تیکت</div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">{faNum(report.support_sla.avg_first_response_minutes)} دقیقه</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{faNum(report.support_sla.unanswered_open_tickets)} تیکت بی‌پاسخ باز</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">پلن‌های در حال انقضا (۳۰ روز)</div>
              <div className="text-2xl font-extrabold text-amber-700 mt-1">{faNum(report.expiring_plans.length)}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">آماده پیگیری تمدید</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5 text-xs">
              <h3 className="text-sm font-bold text-slate-900">تفکیک لید بر اساس منبع</h3>
              {report.breakdowns.by_source.map((s) => (
                <div key={s.source} className="flex justify-between py-1.5 border-b border-slate-100 tabular-nums">
                  <span className="font-semibold text-slate-700">{s.source}</span>
                  <span>{faNum(s.total)} کل / <strong className="text-teal-800">{faNum(s.won || 0)} تبدیل</strong></span>
                </div>
              ))}
            </section>
            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5 text-xs">
              <h3 className="text-sm font-bold text-slate-900">تفکیک بر اساس دسته</h3>
              {report.breakdowns.by_category.map((c) => (
                <div key={c.category_name} className="flex justify-between py-1.5 border-b border-slate-100 tabular-nums">
                  <span className="text-slate-700">{c.category_name}</span>
                  <span>{faNum(c.total)} کل / <strong className="text-teal-800">{faNum(c.won || 0)} تبدیل</strong></span>
                </div>
              ))}
            </section>
            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5 text-xs">
              <h3 className="text-sm font-bold text-slate-900">تفکیک بر اساس محله قم</h3>
              {report.breakdowns.by_neighborhood.map((n) => (
                <div key={n.neighborhood_name} className="flex justify-between py-1.5 border-b border-slate-100 tabular-nums">
                  <span className="text-slate-700">{n.neighborhood_name}</span>
                  <span>{faNum(n.total)} کل / <strong className="text-teal-800">{faNum(n.won || 0)} تبدیل</strong></span>
                </div>
              ))}
            </section>
          </div>

          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">عملکرد کارشناسان در بازه انتخابی</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right tabular-nums">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 px-2">کارشناس</th>
                    <th className="py-2 px-2">نقش</th>
                    <th className="py-2 px-2">لید محول‌شده</th>
                    <th className="py-2 px-2">لید برنده</th>
                    <th className="py-2 px-2">وظایف انجام‌شده</th>
                    <th className="py-2 px-2">پاسخ تیکت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.staff_performance.map((st) => (
                    <tr key={st.id}>
                      <td className="py-2 px-2 font-bold text-slate-900">{st.name}</td>
                      <td className="py-2 px-2 text-slate-500">{st.role}</td>
                      <td className="py-2 px-2">{faNum(st.assigned_leads)}</td>
                      <td className="py-2 px-2 font-bold text-emerald-700">{faNum(st.won_leads)}</td>
                      <td className="py-2 px-2">{faNum(st.tasks_done)}</td>
                      <td className="py-2 px-2">{faNum(st.ticket_replies)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">پلن‌های در حال انقضا (۳۰ روز آینده)</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right tabular-nums">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 px-2">کسب‌وکار</th>
                    <th className="py-2 px-2">مالک</th>
                    <th className="py-2 px-2">پلن</th>
                    <th className="py-2 px-2">تاریخ انقضا</th>
                    <th className="py-2 px-2">باقی‌مانده</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.expiring_plans.map((ex) => (
                    <tr key={ex.id}>
                      <td className="py-2 px-2 font-bold text-slate-900">{ex.place_title}</td>
                      <td className="py-2 px-2">{ex.owner_brand || ex.owner_name}</td>
                      <td className="py-2 px-2 text-teal-800 font-semibold">{ex.plan_title}</td>
                      <td className="py-2 px-2">{formatJalaliDate(ex.ends_at)}</td>
                      <td className="py-2 px-2 font-bold text-amber-700">{faNum(ex.days_left)} روز</td>
                    </tr>
                  ))}
                  {report.expiring_plans.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">پلن در حال انقضایی در ۳۰ روز آینده یافت نشد.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {report.knowledge_metrics && (
            <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">شاخص‌های مرجع دانش، ترجمه و زندگی شهر (لایه ۱ و ۳)</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  پوشش راستی‌آزمایی محتوای مرجع شهر قم، وضعیت ترجمه عربی/انگلیسی، پیشنهادهای شهروندان و مسیرهای گردش.
                </p>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs tabular-nums">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">مکان‌های مرجع دانش (منتشر / کل)</div>
                  <div className="text-lg font-extrabold text-teal-800 mt-1">
                    {faNum(report.knowledge_metrics.published_count || 0)} / {faNum(report.knowledge_metrics.total_knowledge_places || 0)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">نیازمند راستی‌آزمایی مجدد (&gt;۱۲ ماه)</div>
                  <div className="text-lg font-extrabold text-amber-700 mt-1">
                    {faNum(report.knowledge_metrics.stale_over_12m_count || 0)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">پوشش ترجمه منتشرشده (عربی / انگلیسی)</div>
                  <div className="text-lg font-extrabold text-slate-900 mt-1">
                    {faNum(report.knowledge_metrics.translation_coverage.ar_published || 0)} / {faNum(report.knowledge_metrics.translation_coverage.en_published || 0)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">مسیرهای گردش / سفرهای ذخیره‌شده</div>
                  <div className="text-lg font-extrabold text-slate-900 mt-1">
                    {faNum(report.knowledge_metrics.published_routes || 0)} / {faNum(report.knowledge_metrics.saved_trips_count || 0)}
                  </div>
                </div>
              </div>
            </section>
          )}

          {report.zero_result_searches && (
            <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">گزارش شکاف محتوا (جست‌وجوهای بی‌نتیجه کاربران)</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    عبارت‌هایی که کاربران در کجاقم جست‌وجو کرده‌اند اما نتیجه‌ای نداشته؛ راهنمای مستقیم برای تحریریه و تیم فروش.
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right tabular-nums">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 px-2">عبارت جست‌وجو</th>
                      <th className="py-2 px-2">زبان</th>
                      <th className="py-2 px-2">لایه / نوع</th>
                      <th className="py-2 px-2">تعداد تکرار</th>
                      <th className="py-2 px-2">آخرین جست‌وجو</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.zero_result_searches.map((zr) => (
                      <tr key={zr.id}>
                        <td className="py-2 px-2 font-bold text-slate-900">{zr.query_text}</td>
                        <td className="py-2 px-2 font-mono uppercase">{zr.locale}</td>
                        <td className="py-2 px-2 text-slate-500">
                          {zr.layer_filter || 'همه'}{zr.kind_code ? ` / ${zr.kind_code}` : ''}
                        </td>
                        <td className="py-2 px-2 font-extrabold text-amber-800">{faNum(zr.hit_count)}</td>
                        <td className="py-2 px-2 text-slate-500">{formatJalaliDate(zr.last_searched_at)}</td>
                      </tr>
                    ))}
                    {report.zero_result_searches.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500">
                          تاکنون جست‌وجوی بی‌نتیجه‌ای ثبت نشده است.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
