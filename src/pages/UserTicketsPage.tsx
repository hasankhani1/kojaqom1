import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Flag, MessageSquare } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, createIdempotencyKey, faDate, faNum, labelOf, PlaceSummary } from '../lib/api';
import { AuthGate } from '../components/AuthGate';

interface TicketThread {
  id: number;
  subject: string;
  category: string;
  status: string;
  place_title?: string;
  updated_at: string;
  messages: Array<{ id: number; sender_role: string; sender_name: string; body: string; created_at: string }>;
}

export function UserTicketsPage() {
  const { user } = useApp();
  const [params] = useSearchParams();
  const reportPlaceId = Number(params.get('report_place') || 0);
  const reportPlaceTitle = params.get('place_title') || '';

  const [places, setPlaces] = useState<PlaceSummary[]>([]);
  const [tickets, setTickets] = useState<TicketThread[]>([]);
  const [category, setCategory] = useState<'violation_report' | 'support'>(
    reportPlaceId > 0 ? 'violation_report' : 'support'
  );
  const [placeId, setPlaceId] = useState<number>(reportPlaceId || 0);
  const [subject, setSubject] = useState(
    reportPlaceTitle ? `گزارش تخلف کسب‌وکار: ${reportPlaceTitle}` : ''
  );
  const [body, setBody] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [replyText, setReplyText] = useState<Record<number, string>>({});

  const loadTickets = async () => {
    const res = await apiFetch<{ items: TicketThread[] }>('/api/user/tickets');
    setTickets(res.items);
  };

  useEffect(() => {
    void apiFetch<{ items: PlaceSummary[] }>('/api/places?per_page=48').then((d) => setPlaces(d.items));
  }, []);

  useEffect(() => {
    if (user) void loadTickets();
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        {reportPlaceId > 0 && (
          <div className="max-w-md mx-auto bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-rose-900 flex items-start gap-2">
            <Flag className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              برای ثبت گزارش تخلف درباره <strong>{reportPlaceTitle || 'این کسب‌وکار'}</strong> و پیگیری نتیجه، ابتدا وارد حساب کاربری خود شوید یا سریع ثبت‌نام کنید.
            </span>
          </div>
        )}
        <AuthGate
          title="ورود شهروند جهت ثبت تیکت و گزارش تخلف"
          subtitle="پس از ورود، مستقیماً به فرم ثبت گزارش تخلف و پیگیری تیکت‌های خود هدایت می‌شوید."
        />
      </div>
    );
  }

  const createTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/user/tickets', {
        method: 'POST',
        idempotencyKey: createIdempotencyKey('utk'),
        body: JSON.stringify({
          subject,
          category,
          place_id: category === 'violation_report' ? placeId : null,
          body,
        }),
      });
      setStatusMsg({ type: 'ok', text: res.message });
      setSubject('');
      setBody('');
      await loadTickets();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'خطا در ثبت تیکت' });
    }
  };

  const sendReply = async (tid: number, e: React.FormEvent) => {
    e.preventDefault();
    const txt = (replyText[tid] || '').trim();
    if (!txt) return;
    await apiFetch(`/api/user/tickets/${tid}/reply`, {
      method: 'POST',
      body: JSON.stringify({ body: txt }),
    });
    setReplyText((prev) => ({ ...prev, [tid]: '' }));
    await loadTickets();
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">تیکت پشتیبانی و گزارش تخلف کسب‌وکار</h1>
        <p className="text-sm text-slate-500 mt-1">گزارش‌های تخلف به‌صورت فوری توسط تیم نظارت کجاقم بررسی و نتیجه در همین صفحه اعلام می‌شود.</p>
      </div>

      {/* Create Ticket Form */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">ارسال تیکت یا گزارش جدید</h2>
        <form onSubmit={createTicket} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">دسته‌بندی</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as 'violation_report' | 'support')}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="violation_report">گزارش تخلف کسب‌وکار (اولویت فوری)</option>
              <option value="support">پشتیبانی عمومی شهروندان</option>
            </select>
          </div>

          {category === 'violation_report' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">کسب‌وکار مورد گزارش *</label>
              <select
                value={placeId}
                onChange={(e) => setPlaceId(Number(e.target.value))}
                required
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value={0}>— انتخاب کسب‌وکار —</option>
                {places.map((pl) => (
                  <option key={pl.id} value={pl.id}>{pl.title}</option>
                ))}
              </select>
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">موضوع *</label>
            <input
              required
              minLength={3}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="مثلاً: مغایرت قیمت، رفتار نامناسب یا اطلاعات جعلی"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">شرح کامل گزارش یا درخواست *</label>
            <textarea
              required
              minLength={10}
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="جزئیات دقیق، تاریخ مراجعه و مستندات خود را بنویسید..."
              className="w-full p-3 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="sm:col-span-2 flex items-center gap-3">
            <button type="submit" className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg">
              ثبت و ارسال به مدیریت
            </button>
            {statusMsg && (
              <span className={`text-xs font-semibold ${statusMsg.type === 'ok' ? 'text-emerald-700' : 'text-rose-700'}`}>
                {statusMsg.text}
              </span>
            )}
          </div>
        </form>
      </section>

      {/* Ticket Threads */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">تیکت‌ها و گزارش‌های من ({faNum(tickets.length)})</h2>
        {tickets.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            هنوز تیکت یا گزارش تخلفی ثبت نکرده‌اید.
          </div>
        ) : (
          tickets.map((tk) => (
            <div key={tk.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <div className="text-xs text-slate-500 flex items-center gap-2">
                    <span className="font-mono">#{faNum(tk.id)}</span>
                    <span>·</span>
                    <span className={tk.category === 'violation_report' ? 'text-rose-700 font-semibold' : 'text-teal-800 font-semibold'}>
                      {labelOf('ticket_category', tk.category)}
                    </span>
                    {tk.place_title && (
                      <>
                        <span>·</span>
                        <span>{tk.place_title}</span>
                      </>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-1">{tk.subject}</h3>
                </div>
                <span className="text-xs font-semibold text-slate-700">{labelOf('ticket_status', tk.status)}</span>
              </div>

              <div className="space-y-2.5">
                {tk.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3.5 rounded-xl text-sm ${
                      m.sender_role === 'admin'
                        ? 'bg-teal-50/70 border border-teal-100 text-slate-800'
                        : 'bg-slate-50 border border-slate-100 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                      <strong className="text-slate-900">
                        {m.sender_role === 'admin' ? `پشتیبانی کجاقم (${m.sender_name})` : m.sender_name}
                      </strong>
                      <span>{faDate(m.created_at)}</span>
                    </div>
                    <p className="whitespace-pre-line leading-relaxed">{m.body}</p>
                  </div>
                ))}
              </div>

              {tk.status !== 'closed' && (
                <form onSubmit={(e) => void sendReply(tk.id, e)} className="flex gap-2">
                  <input
                    value={replyText[tk.id] || ''}
                    onChange={(e) => setReplyText((prev) => ({ ...prev, [tk.id]: e.target.value }))}
                    placeholder="ارسال پاسخ تکمیلی..."
                    className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                  <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg">
                    <MessageSquare className="w-3.5 h-3.5" />
                    ارسال
                  </button>
                </form>
              )}
            </div>
          ))
        )}
      </section>
    </div>
  );
}
