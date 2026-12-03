import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Download,
  Edit3,
  FileText,
  Layers,
  Paperclip,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, AuthUser, faNum, getAccessToken, hasPermission, labelOf } from '../lib/api';
import { formatJalaliDate, formatJalaliDateTime, Locale } from '../i18n';

export interface AttachmentMetaItem {
  id: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
}

export async function downloadPrivateAttachment(att: AttachmentMetaItem): Promise<void> {
  const token = getAccessToken();
  const res = await fetch(`/api/attachments/${encodeURIComponent(att.id)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error('امکان دانلود فایل ضمیمه وجود ندارد.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = att.original_name || 'attachment';
  a.click();
  URL.revokeObjectURL(url);
}

export function readFileAsAttachmentInput(file: File): Promise<{ filename: string; data_url: string }> {
  return new Promise((resolve, reject) => {
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('حجم فایل ضمیمه نباید بیش از ۵ مگابایت باشد.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve({ filename: file.name, data_url: String(reader.result || '') });
    reader.onerror = () => reject(new Error('خطا در خواندن فایل انتخابی.'));
    reader.readAsDataURL(file);
  });
}

// ============================================================================
// 1. Enhanced Support Tickets Tab (Assignment + Priority + Secure Attachments)
// ============================================================================

interface TicketItem {
  id: number;
  subject: string;
  category: string;
  priority: string;
  status: string;
  assigned_to: number | null;
  assignee_name?: string | null;
  place_id: number | null;
  place_title?: string;
  place_visibility?: string;
  owner_brand?: string;
  reporter_name?: string;
  updated_at: string;
  messages: Array<{
    id: number;
    sender_role: string;
    sender_name: string;
    body: string;
    created_at: string;
    attachments?: AttachmentMetaItem[];
  }>;
}

export function SupportTicketsTab({
  user,
  locale,
  onFeedback,
}: {
  user: AuthUser;
  locale: Locale;
  onFeedback: (msg: string) => void;
}) {
  const canReply = hasPermission(user, 'ticket.reply');
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [agents, setAgents] = useState<Array<{ id: number; name: string; role: string }>>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [assignedFilter, setAssignedFilter] = useState('');
  const [replies, setReplies] = useState<Record<number, string>>({});
  const [replyStatuses, setReplyStatuses] = useState<Record<number, string>>({});
  const [pendingFiles, setPendingFiles] = useState<Record<number, Array<{ filename: string; data_url: string }>>>({});

  const loadTickets = async () => {
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (assignedFilter) params.set('assigned_to', assignedFilter);
      const res = await apiFetch<{ items: TicketItem[]; staff_agents: typeof agents }>(
        `/api/admin/support/tickets?${params.toString()}`
      );
      setTickets(res.items);
      setAgents(res.staff_agents);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری تیکت‌ها');
    }
  };

  useEffect(() => {
    void loadTickets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, assignedFilter]);

  const updateTicketMeta = async (tid: number, patch: { status?: string; priority?: string; assigned_to?: number | null }) => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/support/tickets/${tid}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      onFeedback(res.message);
      await loadTickets();
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در به‌روزرسانی تیکت');
    }
  };

  const attachFile = async (tid: number, file: File | null) => {
    if (!file) return;
    try {
      const item = await readFileAsAttachmentInput(file);
      setPendingFiles((prev) => ({ ...prev, [tid]: [...(prev[tid] || []).slice(0, 3), item] }));
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'فایل نامعتبر است');
    }
  };

  const submitReply = async (tid: number, e: React.FormEvent) => {
    e.preventDefault();
    const body = (replies[tid] || '').trim();
    if (body.length < 2) return;
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/support/tickets/${tid}/reply`, {
        method: 'POST',
        body: JSON.stringify({
          body,
          status: replyStatuses[tid] || 'answered',
          attachments: pendingFiles[tid] || [],
        }),
      });
      onFeedback(res.message);
      setReplies((p) => ({ ...p, [tid]: '' }));
      setPendingFiles((p) => ({ ...p, [tid]: [] }));
      await loadTickets();
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در ارسال پاسخ');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">تیکت‌های پشتیبانی و پیگیری اصناف ({faNum(tickets.length)})</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            ارجاع به کارشناس، مدیریت اولویت و ارسال ضمیمه‌های امن (فقط تصویر یا PDF خارج از webroot).
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
          >
            <option value="">همه وضعیت‌ها</option>
            <option value="open">باز</option>
            <option value="in_progress">در حال بررسی</option>
            <option value="answered">پاسخ داده‌شده</option>
            <option value="closed">بسته‌شده</option>
          </select>
          <select
            value={assignedFilter}
            onChange={(e) => setAssignedFilter(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
          >
            <option value="">همه کارشناسان</option>
            <option value="unassigned">بدون مسئول</option>
            {agents.map((ag) => (
              <option key={ag.id} value={String(ag.id)}>
                {ag.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {tickets.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
          تیکتی با این فیلتر یافت نشد.
        </div>
      ) : (
        tickets.map((tk) => (
          <div key={tk.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-slate-700">#{faNum(tk.id)}</span>
                  <span>·</span>
                  <span className={tk.category === 'violation_report' ? 'text-rose-700 font-bold' : 'text-teal-800 font-semibold'}>
                    {labelOf('ticket_category', tk.category)}
                  </span>
                  {tk.priority === 'urgent' && <span className="text-rose-700 font-bold">· فوری</span>}
                  {tk.place_title && <span>· {tk.place_title}</span>}
                  {tk.owner_brand && <span>· {tk.owner_brand}</span>}
                </div>
                <h3 className="text-sm font-bold text-slate-900 mt-1">{tk.subject}</h3>
              </div>

              {canReply && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={tk.assigned_to ? String(tk.assigned_to) : ''}
                    onChange={(e) =>
                      void updateTicketMeta(tk.id, { assigned_to: e.target.value ? Number(e.target.value) : null })
                    }
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">بدون مسئول</option>
                    {agents.map((ag) => (
                      <option key={ag.id} value={String(ag.id)}>
                        {ag.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={tk.status}
                    onChange={(e) => void updateTicketMeta(tk.id, { status: e.target.value })}
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white font-semibold"
                  >
                    <option value="open">باز</option>
                    <option value="in_progress">در حال بررسی</option>
                    <option value="answered">پاسخ داده‌شده</option>
                    <option value="closed">بسته‌شده</option>
                  </select>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              {tk.messages.map((m) => (
                <div
                  key={m.id}
                  className={`p-3 rounded-xl text-xs space-y-2 ${
                    m.sender_role === 'admin' ? 'bg-teal-50/70 border border-teal-100' : 'bg-slate-50 border border-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <strong className="text-slate-900">
                      {m.sender_name} ({m.sender_role === 'admin' ? 'پشتیبانی' : m.sender_role === 'owner' ? 'مالک' : 'شهروند'})
                    </strong>
                    <span>{formatJalaliDateTime(m.created_at, locale)}</span>
                  </div>
                  <p className="text-slate-700 whitespace-pre-line leading-relaxed">{m.body}</p>
                  {m.attachments && m.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {m.attachments.map((att) => (
                        <button
                          key={att.id}
                          type="button"
                          onClick={async () => {
                            try {
                              await downloadPrivateAttachment(att);
                            } catch (err) {
                              onFeedback(err instanceof Error ? err.message : 'خطا در دانلود');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-200 hover:border-teal-400 rounded-lg text-[11px] font-semibold text-slate-700"
                        >
                          <Download className="w-3 h-3 text-teal-700" />
                          <span className="max-w-[160px] truncate">{att.original_name}</span>
                          <span className="text-slate-400">({faNum(Math.max(1, Math.round(att.size_bytes / 1024)))} KB)</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {canReply && (
              <form onSubmit={(e) => void submitReply(tk.id, e)} className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap gap-2">
                  <input
                    value={replies[tk.id] || ''}
                    onChange={(e) => setReplies((p) => ({ ...p, [tk.id]: e.target.value }))}
                    placeholder="پاسخ رسمی کارشناس پشتیبانی..."
                    className="flex-1 min-w-[220px] px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                  <select
                    value={replyStatuses[tk.id] || 'answered'}
                    onChange={(e) => setReplyStatuses((p) => ({ ...p, [tk.id]: e.target.value }))}
                    className="px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="in_progress">در حال بررسی</option>
                    <option value="answered">پاسخ داده‌شده</option>
                    <option value="closed">بستن تیکت</option>
                  </select>
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer text-slate-700">
                    <Paperclip className="w-3.5 h-3.5" />
                    ضمیمه
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        void attachFile(tk.id, e.target.files?.[0] || null);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <button type="submit" className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg">
                    ارسال پاسخ
                  </button>
                </div>

                {(pendingFiles[tk.id] || []).length > 0 && (
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    {(pendingFiles[tk.id] || []).map((pf, idx) => (
                      <span
                        key={`${pf.filename}-${idx}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 rounded-lg text-slate-700"
                      >
                        <FileText className="w-3 h-3" />
                        {pf.filename}
                        <button
                          type="button"
                          onClick={() =>
                            setPendingFiles((prev) => ({
                              ...prev,
                              [tk.id]: (prev[tk.id] || []).filter((_, i) => i !== idx),
                            }))
                          }
                        >
                          <X className="w-3 h-3 text-rose-600" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </form>
            )}
          </div>
        ))
      )}
    </div>
  );
}

// ============================================================================
// 2. Violation Reports & Atomic Decisions Tab
// ============================================================================

interface ViolationReportItem {
  id: number;
  uuid: string;
  target_type: string;
  target_id: number;
  place_id: number | null;
  place_title?: string;
  reporter_name: string;
  reason_code: string;
  reason_details: string;
  status: string;
  decision: string;
  decision_note: string;
  decider_name?: string;
  decided_at?: string;
  created_at: string;
}

const TARGET_LABELS: Record<string, string> = {
  place: 'کسب‌وکار',
  review: 'دیدگاه',
  offer: 'تخفیف',
  branch: 'شعبه',
};

const REASON_LABELS: Record<string, string> = {
  inaccurate_info: 'اطلاعات نادرست',
  closed_business: 'تعطیلی دائم کسب‌وکار',
  fraud: 'تخلف یا کلاهبرداری',
  inappropriate: 'محتوای نامناسب',
  spam: 'هرزنامه',
  other: 'سایر موارد',
};

export function ViolationReportsTab({
  locale,
  onFeedback,
}: {
  locale: Locale;
  onFeedback: (msg: string) => void;
}) {
  const [reports, setReports] = useState<ViolationReportItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [decisions, setDecisions] = useState<Record<number, { status: string; decision: string; note: string }>>({});

  const loadReports = async () => {
    try {
      const res = await apiFetch<{ items: ViolationReportItem[] }>(
        `/api/admin/reports${statusFilter ? `?status=${statusFilter}` : ''}`
      );
      setReports(res.items);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری گزارش تخلف‌ها');
    }
  };

  useEffect(() => {
    void loadReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const submitDecision = async (rep: ViolationReportItem) => {
    const draft = decisions[rep.id] || { status: 'resolved', decision: 'warning', note: '' };
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/reports/${rep.id}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          status: draft.status,
          decision: draft.decision,
          decision_note: draft.note,
        }),
      });
      onFeedback(res.message);
      await loadReports();
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در ثبت تصمیم');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">گزارش‌های تخلف و تصمیم‌گیری نظارتی ({faNum(reports.length)})</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            ثبت تصمیم رسمی، اعمال اقدام مستقیم روی مکان/دیدگاه/تخفیف و ثبت نام تصمیم‌گیرنده در لاگ حسابرسی.
          </p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="">همه گزارش‌ها</option>
          <option value="open">باز</option>
          <option value="reviewing">در حال بررسی</option>
          <option value="resolved">رسیدگی‌شده</option>
          <option value="dismissed">رد شده</option>
        </select>
      </div>

      {reports.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
          گزارش تخلفی با این فیلتر ثبت نشده است.
        </div>
      ) : (
        reports.map((rep) => {
          const draft = decisions[rep.id] || {
            status: rep.status === 'open' ? 'resolved' : rep.status,
            decision: rep.decision || 'warning',
            note: rep.decision_note || '',
          };
          return (
            <div key={rep.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-600" />
                    <strong className="text-slate-900">
                      #{faNum(rep.id)} — {TARGET_LABELS[rep.target_type] || rep.target_type} #{faNum(rep.target_id)}
                      {rep.place_title ? ` (${rep.place_title})` : ''}
                    </strong>
                    <span className="text-rose-700 font-semibold">{REASON_LABELS[rep.reason_code] || rep.reason_code}</span>
                  </div>
                  <div className="text-slate-500">
                    گزارش‌دهنده: {rep.reporter_name || 'کاربر'} · {formatJalaliDateTime(rep.created_at, locale)}
                  </div>
                </div>
                <span
                  className={`font-bold ${
                    rep.status === 'open'
                      ? 'text-rose-700'
                      : rep.status === 'reviewing'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {rep.status === 'open'
                    ? 'باز'
                    : rep.status === 'reviewing'
                      ? 'در حال بررسی'
                      : rep.status === 'resolved'
                        ? 'رسیدگی‌شده'
                        : 'ردشده'}
                </span>
              </div>

              <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl whitespace-pre-line">{rep.reason_details}</p>

              {rep.decider_name && (
                <div className="text-[11px] text-teal-800 bg-teal-50 px-3 py-2 rounded-lg">
                  آخرین تصمیم: <strong>{rep.decision}</strong> توسط <strong>{rep.decider_name}</strong> ({formatJalaliDateTime(rep.decided_at, locale)})
                  {rep.decision_note ? ` — ${rep.decision_note}` : ''}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-slate-100 text-xs">
                <select
                  value={draft.status}
                  onChange={(e) => setDecisions((p) => ({ ...p, [rep.id]: { ...draft, status: e.target.value } }))}
                  className="sm:col-span-2 px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="reviewing">در حال بررسی</option>
                  <option value="resolved">رسیدگی‌شده</option>
                  <option value="dismissed">رد گزارش</option>
                </select>
                <select
                  value={draft.decision}
                  onChange={(e) => setDecisions((p) => ({ ...p, [rep.id]: { ...draft, decision: e.target.value } }))}
                  className="sm:col-span-3 px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="warning">اخطار کتبی بدون مسدودی</option>
                  <option value="temp_hide_place">مخفی موقت صفحه کسب‌وکار</option>
                  <option value="block_place_page">مسدودسازی صفحه نمایشی</option>
                  <option value="block_owner">مسدودی کامل پرونده مالک</option>
                  <option value="reject_review">حذف/رد دیدگاه گزارش‌شده</option>
                  <option value="deactivate_offer">غیرفعال‌سازی تخفیف گزارش‌شده</option>
                  <option value="dismissed">تخلفی احراز نشد</option>
                </select>
                <input
                  value={draft.note}
                  onChange={(e) => setDecisions((p) => ({ ...p, [rep.id]: { ...draft, note: e.target.value } }))}
                  placeholder="توضیح تصمیم کارشناس..."
                  className="sm:col-span-5 px-3 py-2 border border-slate-200 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => void submitDecision(rep)}
                  className="sm:col-span-2 px-3 py-2 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg"
                >
                  ثبت تصمیم
                </button>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

// ============================================================================
// 3. Reviews Moderation Tab
// ============================================================================

export function ReviewsModerationTab({
  locale,
  onFeedback,
}: {
  locale: Locale;
  onFeedback: (msg: string) => void;
}) {
  const [reviews, setReviews] = useState<
    Array<{
      id: number;
      place_title: string;
      author_name: string;
      rating: number;
      body: string;
      owner_reply: string;
      status: string;
      moderator_name?: string;
      moderation_note?: string;
      created_at: string;
    }>
  >([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [notes, setNotes] = useState<Record<number, string>>({});

  const loadReviews = async () => {
    try {
      const res = await apiFetch<{ items: typeof reviews }>(
        `/api/admin/moderation/reviews${statusFilter ? `?status=${statusFilter}` : ''}`
      );
      setReviews(res.items);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری دیدگاه‌ها');
    }
  };

  useEffect(() => {
    void loadReviews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const moderate = async (id: number, status: 'approved' | 'rejected' | 'pending') => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/moderation/reviews/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, moderation_note: notes[id] || '' }),
      });
      onFeedback(res.message);
      await loadReviews();
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در اعمال نظر');
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">نظارت و تأیید دیدگاه‌های مشتریان ({faNum(reviews.length)})</h2>
          <p className="text-xs text-slate-500 mt-0.5">تغییر وضعیت دیدگاه بلافاصله امتیاز کل کسب‌وکار را بازمحاسبه می‌کند.</p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="">همه دیدگاه‌ها</option>
          <option value="pending">در انتظار تأیید</option>
          <option value="approved">تأییدشده</option>
          <option value="rejected">ردشده</option>
        </select>
      </div>

      <div className="divide-y divide-slate-100">
        {reviews.map((rev) => (
          <div key={rev.id} className="py-4 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong className="text-slate-900">{rev.author_name}</strong> درباره{' '}
                <strong className="text-teal-800">{rev.place_title}</strong> · امتیاز {faNum(rev.rating)} از ۵ ·{' '}
                <span className="text-slate-500">{formatJalaliDateTime(rev.created_at, locale)}</span>
              </div>
              <span
                className={`font-bold ${
                  rev.status === 'approved' ? 'text-emerald-700' : rev.status === 'rejected' ? 'text-rose-700' : 'text-amber-700'
                }`}
              >
                {rev.status === 'approved' ? 'تأییدشده' : rev.status === 'rejected' ? 'ردشده' : 'در انتظار تأیید'}
              </span>
            </div>
            <p className="text-slate-700">{rev.body}</p>
            {rev.owner_reply && (
              <div className="p-2.5 bg-slate-50 rounded-lg text-slate-600">
                <strong className="text-slate-800">پاسخ مالک:</strong> {rev.owner_reply}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                value={notes[rev.id] ?? rev.moderation_note ?? ''}
                onChange={(e) => setNotes((p) => ({ ...p, [rev.id]: e.target.value }))}
                placeholder="یادداشت ناظر (اختیاری)..."
                className="flex-1 min-w-[200px] px-2.5 py-1.5 border border-slate-200 rounded-lg"
              />
              <button
                type="button"
                onClick={() => void moderate(rev.id, 'approved')}
                className="px-3 py-1.5 border border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold rounded-lg"
              >
                تأیید انتشار
              </button>
              <button
                type="button"
                onClick={() => void moderate(rev.id, 'rejected')}
                className="px-3 py-1.5 border border-rose-300 bg-rose-50 text-rose-700 font-semibold rounded-lg"
              >
                رد دیدگاه
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 4. Timed Offers Management Tab
// ============================================================================

export function OffersManagementTab({
  locale,
  onFeedback,
}: {
  locale: Locale;
  onFeedback: (msg: string) => void;
}) {
  const [offers, setOffers] = useState<
    Array<{
      id: number;
      place_id: number;
      place_title: string;
      title: string;
      discount_label: string;
      coupon_code: string;
      starts_at: string;
      ends_at: string;
      expires_at: string;
      status: string;
      usage_clicks: number;
    }>
  >([]);
  const [placesPicker, setPlacesPicker] = useState<Array<{ id: number; title: string }>>([]);
  const [form, setForm] = useState({
    place_id: '',
    title: '',
    discount_label: '',
    coupon_code: '',
    offer_scope: 'in_person',
    starts_at: new Date().toISOString().slice(0, 10),
    ends_at: new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10),
    description: '',
  });

  const loadOffers = async () => {
    try {
      const res = await apiFetch<{ items: typeof offers; places_picker: typeof placesPicker }>('/api/admin/offers');
      setOffers(res.items);
      setPlacesPicker(res.places_picker);
      if (!form.place_id && res.places_picker.length > 0) {
        setForm((f) => ({ ...f, place_id: String(res.places_picker[0].id) }));
      }
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری تخفیف‌ها');
    }
  };

  useEffect(() => {
    void loadOffers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/offers', {
        method: 'POST',
        body: JSON.stringify({ ...form, place_id: Number(form.place_id) }),
      });
      onFeedback(res.message);
      setForm((f) => ({ ...f, title: '', discount_label: '', coupon_code: '', description: '' }));
      await loadOffers();
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در ثبت تخفیف');
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={createOffer} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs">
        <h2 className="text-base font-bold text-slate-900">ثبت و مدیریت پیشنهادهای تخفیف زمان‌دار</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            required
            value={form.place_id}
            onChange={(e) => setForm({ ...form, place_id: e.target.value })}
            className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
          >
            {placesPicker.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
          <input
            required
            placeholder="عنوان پیشنهاد"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="px-3 py-2 border border-slate-200 rounded-lg"
          />
          <input
            required
            placeholder="برچسب (مثلاً ۲۵٪ تخفیف)"
            value={form.discount_label}
            onChange={(e) => setForm({ ...form, discount_label: e.target.value })}
            className="px-3 py-2 border border-slate-200 rounded-lg"
          />
          <input
            dir="ltr"
            placeholder="کد تخفیف (اختیاری)"
            value={form.coupon_code}
            onChange={(e) => setForm({ ...form, coupon_code: e.target.value })}
            className="px-3 py-2 border border-slate-200 rounded-lg"
          />
          <div>
            <label className="text-[11px] text-slate-500 block mb-0.5">تاریخ شروع</label>
            <input
              type="date"
              required
              value={form.starts_at}
              onChange={(e) => setForm({ ...form, starts_at: e.target.value })}
              className="w-full px-3 py-1.5 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-500 block mb-0.5">تاریخ پایان</label>
            <input
              type="date"
              required
              value={form.ends_at}
              onChange={(e) => setForm({ ...form, ends_at: e.target.value })}
              className="w-full px-3 py-1.5 border border-slate-200 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2 flex items-end gap-2">
            <input
              placeholder="توضیحات کوتاه..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="flex-1 px-3 py-2 border border-slate-200 rounded-lg"
            />
            <button type="submit" className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg shrink-0">
              انتشار پیشنهاد
            </button>
          </div>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 overflow-x-auto">
        <table className="w-full text-xs text-right tabular-nums">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="py-2.5 px-2">پیشنهاد / کسب‌وکار</th>
              <th className="py-2.5 px-2">کد</th>
              <th className="py-2.5 px-2">بازه اعتبار</th>
              <th className="py-2.5 px-2">وضعیت</th>
              <th className="py-2.5 px-2">عملیات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {offers.map((off) => (
              <tr key={off.id}>
                <td className="py-3 px-2">
                  <div className="font-bold text-slate-900">
                    {off.title} ({off.discount_label})
                  </div>
                  <div className="text-slate-500">{off.place_title} · {faNum(off.usage_clicks)} کپی</div>
                </td>
                <td className="py-3 px-2 font-mono" dir="ltr">
                  {off.coupon_code || '—'}
                </td>
                <td className="py-3 px-2">
                  {formatJalaliDate(off.starts_at, locale)} تا {formatJalaliDate(off.ends_at || off.expires_at, locale)}
                </td>
                <td className="py-3 px-2 font-semibold">
                  {off.status === 'active' ? (
                    <span className="text-emerald-700">فعال</span>
                  ) : off.status === 'paused' ? (
                    <span className="text-amber-700">متوقف</span>
                  ) : (
                    <span className="text-rose-700">{off.status}</span>
                  )}
                </td>
                <td className="py-3 px-2 flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/offers/${off.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ status: off.status === 'active' ? 'paused' : 'active' }),
                      });
                      await loadOffers();
                    }}
                    className="px-2.5 py-1 border border-slate-200 rounded hover:bg-slate-50 font-semibold"
                  >
                    {off.status === 'active' ? 'توقف' : 'فعال‌سازی'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/offers/${off.id}`, { method: 'DELETE' });
                      await loadOffers();
                    }}
                    className="px-2 py-1 text-rose-700 hover:underline font-semibold"
                  >
                    حذف
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// 5. Editorial Content CMS (Articles, Events, Collections linked to Places)
// ============================================================================

export function EditorialCmsTab({
  locale,
  onFeedback,
}: {
  locale: Locale;
  onFeedback: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<'articles' | 'events' | 'collections'>('articles');
  const [articles, setArticles] = useState<Array<{ id: number; title: string; slug: string; excerpt: string; body: string; category_label: string; read_minutes: number; related_place_id: number | null; related_place_title?: string; status: string; created_at: string }>>([]);
  const [events, setEvents] = useState<Array<{ id: number; title: string; slug: string; excerpt: string; description: string; event_date: string; location: string; status: string; publish_status: string; related_place_id: number | null; related_place_title?: string }>>([]);
  const [collections, setCollections] = useState<Array<{ id: number; title: string; slug: string; subtitle: string; description: string; place_ids: number[]; status: string }>>([]);
  const [placesPicker, setPlacesPicker] = useState<Array<{ id: number; title: string }>>([]);

  // Article form
  const [artEditId, setArtEditId] = useState<number | null>(null);
  const [artForm, setArtForm] = useState({ title: '', excerpt: '', body: '', category_label: 'مجله شهری', read_minutes: 4, related_place_id: '', status: 'published' });

  // Event form
  const [evEditId, setEvEditId] = useState<number | null>(null);
  const [evForm, setEvForm] = useState({ title: '', excerpt: '', description: '', event_date: new Date().toISOString().slice(0, 10), location: '', status: 'upcoming', publish_status: 'published', related_place_id: '' });

  // Collection form
  const [colEditId, setColEditId] = useState<number | null>(null);
  const [colForm, setColForm] = useState({ title: '', subtitle: '', description: '', place_ids: [] as number[], status: 'published' });

  const loadEditorial = async () => {
    try {
      const res = await apiFetch<{
        articles: typeof articles;
        events: typeof events;
        collections: typeof collections;
        places_picker: typeof placesPicker;
      }>('/api/admin/editorial/overview');
      setArticles(res.articles);
      setEvents(res.events);
      setCollections(res.collections);
      setPlacesPicker(res.places_picker);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری محتوای ویراستاری');
    }
  };

  useEffect(() => {
    void loadEditorial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...artForm,
        read_minutes: Number(artForm.read_minutes) || 4,
        related_place_id: artForm.related_place_id ? Number(artForm.related_place_id) : null,
      };
      const res = await apiFetch<{ message: string }>(
        artEditId ? `/api/admin/editorial/articles/${artEditId}` : '/api/admin/editorial/articles',
        { method: artEditId ? 'PUT' : 'POST', body: JSON.stringify(payload) }
      );
      onFeedback(res.message);
      setArtEditId(null);
      setArtForm({ title: '', excerpt: '', body: '', category_label: 'مجله شهری', read_minutes: 4, related_place_id: '', status: 'published' });
      await loadEditorial();
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در ذخیره مقاله');
    }
  };

  const saveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...evForm,
        related_place_id: evForm.related_place_id ? Number(evForm.related_place_id) : null,
      };
      const res = await apiFetch<{ message: string }>(
        evEditId ? `/api/admin/editorial/events/${evEditId}` : '/api/admin/editorial/events',
        { method: evEditId ? 'PUT' : 'POST', body: JSON.stringify(payload) }
      );
      onFeedback(res.message);
      setEvEditId(null);
      setEvForm({ title: '', excerpt: '', description: '', event_date: new Date().toISOString().slice(0, 10), location: '', status: 'upcoming', publish_status: 'published', related_place_id: '' });
      await loadEditorial();
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در ذخیره رویداد');
    }
  };

  const saveCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string }>(
        colEditId ? `/api/admin/editorial/collections/${colEditId}` : '/api/admin/editorial/collections',
        { method: colEditId ? 'PUT' : 'POST', body: JSON.stringify(colForm) }
      );
      onFeedback(res.message);
      setColEditId(null);
      setColForm({ title: '', subtitle: '', description: '', place_ids: [], status: 'published' });
      await loadEditorial();
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در ذخیره مجموعه');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">محتوای ویراستاری و مجله شهری کجاقم</h2>
          <p className="text-xs text-slate-500 mt-0.5">مدیریت مقالات، رویدادها و مجموعه‌های منتخب متصل به کسب‌وکارهای قم.</p>
        </div>
        <div className="flex gap-1 p-1 bg-slate-100 rounded-xl text-xs">
          <button
            type="button"
            onClick={() => setSubTab('articles')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold ${
              subTab === 'articles' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            مقالات ({faNum(articles.length)})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('events')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold ${
              subTab === 'events' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            رویدادها ({faNum(events.length)})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('collections')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold ${
              subTab === 'collections' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            مجموعه‌ها ({faNum(collections.length)})
          </button>
        </div>
      </div>

      {/* ARTICLES */}
      {subTab === 'articles' && (
        <div className="space-y-4">
          <form onSubmit={saveArticle} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs">
            <strong className="text-sm text-slate-900 block">{artEditId ? 'ویرایش مقاله' : 'نگارش مقاله جدید'}</strong>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                required
                placeholder="عنوان مقاله"
                value={artForm.title}
                onChange={(e) => setArtForm({ ...artForm, title: e.target.value })}
                className="sm:col-span-2 px-3 py-2 border border-slate-200 rounded-lg"
              />
              <input
                placeholder="دسته‌بندی (مثلاً راهنمای شهر)"
                value={artForm.category_label}
                onChange={(e) => setArtForm({ ...artForm, category_label: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg"
              />
              <select
                value={artForm.related_place_id}
                onChange={(e) => setArtForm({ ...artForm, related_place_id: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="">بدون اتصال به کسب‌وکار خاص</option>
                {placesPicker.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    مرتبط با: {p.title}
                  </option>
                ))}
              </select>
              <select
                value={artForm.status}
                onChange={(e) => setArtForm({ ...artForm, status: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="published">منتشرشده</option>
                <option value="draft">پیش‌نویس</option>
              </select>
              <input
                type="number"
                min={1}
                value={artForm.read_minutes}
                onChange={(e) => setArtForm({ ...artForm, read_minutes: Number(e.target.value) })}
                placeholder="زمان مطالعه (دقیقه)"
                className="px-3 py-2 border border-slate-200 rounded-lg"
              />
              <input
                placeholder="خلاصه کوتاه..."
                value={artForm.excerpt}
                onChange={(e) => setArtForm({ ...artForm, excerpt: e.target.value })}
                className="sm:col-span-3 px-3 py-2 border border-slate-200 rounded-lg"
              />
              <textarea
                required
                rows={4}
                placeholder="متن کامل مقاله..."
                value={artForm.body}
                onChange={(e) => setArtForm({ ...artForm, body: e.target.value })}
                className="sm:col-span-3 p-3 border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="inline-flex items-center gap-1 px-4 py-2 bg-teal-700 text-white font-semibold rounded-lg">
                <Plus className="w-3.5 h-3.5" />
                {artEditId ? 'ذخیره تغییرات مقاله' : 'انتشار مقاله'}
              </button>
              {artEditId && (
                <button
                  type="button"
                  onClick={() => {
                    setArtEditId(null);
                    setArtForm({ title: '', excerpt: '', body: '', category_label: 'مجله شهری', read_minutes: 4, related_place_id: '', status: 'published' });
                  }}
                  className="px-3 py-2 border border-slate-200 rounded-lg"
                >
                  انصراف
                </button>
              )}
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 divide-y divide-slate-100 text-xs">
            {articles.map((art) => (
              <div key={art.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong className="text-slate-900">{art.title}</strong> ·{' '}
                  <span className={art.status === 'published' ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                    {art.status === 'published' ? 'منتشرشده' : 'پیش‌نویس'}
                  </span>
                  <div className="text-slate-500 mt-0.5">
                    {art.category_label} {art.related_place_title ? `· مرتبط با ${art.related_place_title}` : ''} · {formatJalaliDate(art.created_at, locale)}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setArtEditId(art.id);
                      setArtForm({
                        title: art.title,
                        excerpt: art.excerpt || '',
                        body: art.body || '',
                        category_label: art.category_label || 'مجله شهری',
                        read_minutes: art.read_minutes || 4,
                        related_place_id: art.related_place_id ? String(art.related_place_id) : '',
                        status: art.status || 'published',
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 rounded-lg font-semibold"
                  >
                    <Edit3 className="w-3 h-3" />
                    ویرایش
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/editorial/articles/${art.id}`, { method: 'DELETE' });
                      await loadEditorial();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-rose-700 hover:underline font-semibold"
                  >
                    <Trash2 className="w-3 h-3" />
                    حذف
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* EVENTS */}
      {subTab === 'events' && (
        <div className="space-y-4">
          <form onSubmit={saveEvent} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs">
            <strong className="text-sm text-slate-900 block">{evEditId ? 'ویرایش رویداد' : 'ثبت رویداد شهری جدید'}</strong>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                required
                placeholder="عنوان رویداد"
                value={evForm.title}
                onChange={(e) => setEvForm({ ...evForm, title: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg"
              />
              <input
                type="date"
                required
                value={evForm.event_date}
                onChange={(e) => setEvForm({ ...evForm, event_date: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg"
              />
              <input
                required
                placeholder="محل برگزاری در قم"
                value={evForm.location}
                onChange={(e) => setEvForm({ ...evForm, location: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg"
              />
              <select
                value={evForm.related_place_id}
                onChange={(e) => setEvForm({ ...evForm, related_place_id: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="">بدون مکان متصل</option>
                {placesPicker.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.title}
                  </option>
                ))}
              </select>
              <select
                value={evForm.publish_status}
                onChange={(e) => setEvForm({ ...evForm, publish_status: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="published">منتشرشده</option>
                <option value="draft">پیش‌نویس</option>
              </select>
              <input
                placeholder="خلاصه کوتاه"
                value={evForm.excerpt}
                onChange={(e) => setEvForm({ ...evForm, excerpt: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg"
              />
              <textarea
                rows={3}
                placeholder="توضیحات رویداد..."
                value={evForm.description}
                onChange={(e) => setEvForm({ ...evForm, description: e.target.value })}
                className="sm:col-span-3 p-3 border border-slate-200 rounded-lg"
              />
            </div>
            <button type="submit" className="px-4 py-2 bg-teal-700 text-white font-semibold rounded-lg">
              {evEditId ? 'ذخیره تغییرات رویداد' : 'ثبت رویداد'}
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 divide-y divide-slate-100 text-xs">
            {events.map((ev) => (
              <div key={ev.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong className="text-slate-900">{ev.title}</strong> · {formatJalaliDate(ev.event_date, locale)} · {ev.location}
                  <div className="text-slate-500">
                    {ev.publish_status === 'draft' ? 'پیش‌نویس' : 'منتشرشده'}
                    {ev.related_place_title ? ` · میزبان: ${ev.related_place_title}` : ''}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEvEditId(ev.id);
                      setEvForm({
                        title: ev.title,
                        excerpt: ev.excerpt || '',
                        description: ev.description || '',
                        event_date: ev.event_date,
                        location: ev.location,
                        status: ev.status || 'upcoming',
                        publish_status: ev.publish_status || 'published',
                        related_place_id: ev.related_place_id ? String(ev.related_place_id) : '',
                      });
                    }}
                    className="px-2.5 py-1 border border-slate-200 rounded-lg font-semibold"
                  >
                    ویرایش
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/editorial/events/${ev.id}`, { method: 'DELETE' });
                      await loadEditorial();
                    }}
                    className="px-2.5 py-1 text-rose-700 hover:underline font-semibold"
                  >
                    حذف
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* COLLECTIONS */}
      {subTab === 'collections' && (
        <div className="space-y-4">
          <form onSubmit={saveCollection} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs">
            <strong className="text-sm text-slate-900 block">{colEditId ? 'ویرایش مجموعه منتخب' : 'ساخت مجموعه منتخب جدید'}</strong>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                required
                placeholder="عنوان مجموعه (مثلاً بهترین کافه‌های صفائیه)"
                value={colForm.title}
                onChange={(e) => setColForm({ ...colForm, title: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg"
              />
              <input
                placeholder="زیرتیتر"
                value={colForm.subtitle}
                onChange={(e) => setColForm({ ...colForm, subtitle: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg"
              />
              <select
                value={colForm.status}
                onChange={(e) => setColForm({ ...colForm, status: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="published">منتشرشده</option>
                <option value="draft">پیش‌نویس</option>
              </select>
              <textarea
                rows={2}
                placeholder="توضیحات مجموعه..."
                value={colForm.description}
                onChange={(e) => setColForm({ ...colForm, description: e.target.value })}
                className="sm:col-span-3 p-2.5 border border-slate-200 rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-slate-700">مکان‌های عضو این مجموعه ({faNum(colForm.place_ids.length)} انتخاب‌شده):</div>
              <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-xl p-2.5 grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {placesPicker.map((p) => {
                  const checked = colForm.place_ids.includes(p.id);
                  return (
                    <label key={p.id} className="flex items-center gap-1.5 cursor-pointer truncate">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setColForm((prev) => ({
                            ...prev,
                            place_ids: e.target.checked
                              ? [...prev.place_ids, p.id]
                              : prev.place_ids.filter((id) => id !== p.id),
                          }))
                        }
                      />
                      <span className="truncate">{p.title}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <button type="submit" className="px-4 py-2 bg-teal-700 text-white font-semibold rounded-lg">
              {colEditId ? 'ذخیره تغییرات مجموعه' : 'ذخیره و انتشار مجموعه'}
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 divide-y divide-slate-100 text-xs">
            {collections.map((col) => (
              <div key={col.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong className="text-slate-900">{col.title}</strong> · {faNum(col.place_ids.length)} کسب‌وکار متصل ·{' '}
                  <span className={col.status === 'published' ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                    {col.status === 'published' ? 'منتشرشده' : 'پیش‌نویس'}
                  </span>
                  {col.subtitle && <div className="text-slate-500">{col.subtitle}</div>}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setColEditId(col.id);
                      setColForm({
                        title: col.title,
                        subtitle: col.subtitle || '',
                        description: col.description || '',
                        place_ids: col.place_ids || [],
                        status: col.status || 'published',
                      });
                    }}
                    className="px-2.5 py-1 border border-slate-200 rounded-lg font-semibold"
                  >
                    ویرایش
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/editorial/collections/${col.id}`, { method: 'DELETE' });
                      await loadEditorial();
                    }}
                    className="px-2.5 py-1 text-rose-700 hover:underline font-semibold"
                  >
                    حذف
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
