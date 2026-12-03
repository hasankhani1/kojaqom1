import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, CreditCard, Download, Lock, Paperclip, Printer, Trash2, Upload, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, createIdempotencyKey, EntitlementTier, faDate, faNum, faPrice, labelOf } from '../lib/api';
import { formatJalaliDate, formatJalaliDateTime } from '../i18n';
import { AuthGate } from '../components/AuthGate';
import type { CrmPlan, CrmSubscription, CrmTransaction, GatewayStatusItem } from '../components/CrmPhase3Tabs';
import {
  AttachmentMetaItem,
  downloadPrivateAttachment,
  readFileAsAttachmentInput,
} from '../components/CrmPhase4Tabs';

interface PortalPlace {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  description: string;
  place_type: string;
  address: string;
  phone: string;
  website: string;
  instagram: string;
  eitaa: string;
  telegram: string;
  cover_image: string;
  gallery: string[];
  working_hours: Record<string, { open: string; close: string; closed: boolean }>;
  effective_plan: 'free' | 'featured' | 'vip';
  promotion_expires_at: string | null;
  visibility_status: string;
  views_count: number;
  entitlements: EntitlementTier;
}

interface PortalPayload {
  locked: boolean;
  owner: {
    id: number;
    name: string;
    brand_name: string;
    public_block_notice?: string;
    verified: number;
  };
  places: PortalPlace[];
  kpis?: { views: number; phone_clicks: number; map_clicks: number; social_clicks: number; bookmarks: number };
  daily14?: Array<{ stat_date: string; views: number; clicks: number }>;
  branches?: Array<{ id: number; title: string; manager_name?: string; address: string; phone: string; status: string; reject_reason?: string }>;
  offers?: Array<{ id: number; place_id: number; place_title: string; title: string; discount_label: string; coupon_code: string; offer_scope: string; starts_at?: string; ends_at?: string; expires_at: string; status: string; usage_clicks: number }>;
  reviews?: Array<{ id: number; place_title: string; author_name: string; rating: number; body: string; owner_reply: string; can_reply: boolean }>;
  payments?: Array<{ id: number; place_title: string; plan_type: string; amount_toman: number; duration_days: number; ref_id: string; status: string; created_at: string }>;
  transactions?: CrmTransaction[];
  subscriptions?: CrmSubscription[];
  plans?: CrmPlan[];
  gateways?: GatewayStatusItem[];
  tickets: Array<{
    id: number;
    subject: string;
    category: string;
    status: string;
    messages: Array<{ id: number; sender_role: string; sender_name: string; body: string; created_at: string; attachments?: AttachmentMetaItem[] }>;
  }>;
  entitlements?: Record<string, EntitlementTier>;
}

interface PortalInvoiceDetail {
  transaction_id: string;
  invoice_number: string;
  status: string;
  gateway: string;
  amount_toman: number;
  ref_id: string;
  card_pan_masked: string;
  created_at: string;
  paid_at: string | null;
  last_error: string;
  seller: { name: string; tagline: string; phone: string; email: string };
  buyer: { name: string; brand_name: string; phone: string; email: string };
  place: { id: number; title: string; place_type: string; address: string };
  plan: { id: number; code: string; title: string; duration_days: number; features: Array<{ feature_key: string; feature_label: string; feature_value: string }> } | null;
}

export function BusinessPortalPage() {
  const { user, logout } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<PortalPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [activeTab, setActiveTab] = useState<'overview' | 'places' | 'offers' | 'branches' | 'reviews' | 'billing' | 'tickets'>('overview');
  const [selectedPlaceId, setSelectedPlaceId] = useState<number>(0);
  const [feedback, setFeedback] = useState('');
  const [selectedGateway, setSelectedGateway] = useState<'zarinpal' | 'zibal'>('zarinpal');
  const [checkoutBusyKey, setCheckoutBusyKey] = useState<string | null>(null);
  const [paymentBanner, setPaymentBanner] = useState<{ status: string; invoice: string; ref: string; msg: string } | null>(null);

  // Sub-forms
  const [placeForm, setPlaceForm] = useState({ excerpt: '', description: '', address: '', phone: '', website: '', instagram: '', eitaa: '', telegram: '' });
  const [offerForm, setOfferForm] = useState({ place_id: 0, title: '', discount_label: '', coupon_code: '', offer_scope: 'in_person', starts_at: new Date().toISOString().slice(0, 10), expires_at: new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10), description: '' });
  const [branchForm, setBranchForm] = useState({ title: '', manager_name: '', address: '', phone: '' });
  const [editingBranchId, setEditingBranchId] = useState<number | null>(null);
  const [ticketForm, setTicketForm] = useState({ subject: '', category: 'support', body: '' });
  const [ticketAttachments, setTicketAttachments] = useState<Array<{ filename: string; data_url: string }>>([]);
  const [replyAttachments, setReplyAttachments] = useState<Record<number, Array<{ filename: string; data_url: string }>>>({});
  const [reviewReplies, setReviewReplies] = useState<Record<number, string>>({});
  const [ticketReplies, setTicketReplies] = useState<Record<number, string>>({});
  const [receipt, setReceipt] = useState<NonNullable<PortalPayload['payments']>[number] | null>(null);
  const [invoiceModal, setInvoiceModal] = useState<PortalInvoiceDetail | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await apiFetch<PortalPayload>('/api/portal/dashboard');
      setData(res);
      if (res.places.length > 0) {
        const first = res.places.find((p) => p.id === selectedPlaceId) || res.places[0];
        setSelectedPlaceId(first.id);
        setPlaceForm({
          excerpt: first.excerpt || '',
          description: first.description || '',
          address: first.address || '',
          phone: first.phone || '',
          website: first.website || '',
          instagram: first.instagram || '',
          eitaa: first.eitaa || '',
          telegram: first.telegram || '',
        });
        setOfferForm((f) => ({ ...f, place_id: f.place_id || first.id }));
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'خطا در بارگذاری پنل کسب‌وکار');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    const payStatus = searchParams.get('payment_status');
    if (tabParam === 'billing' || payStatus) {
      setActiveTab('billing');
    }
    if (payStatus) {
      setPaymentBanner({
        status: payStatus,
        invoice: searchParams.get('invoice') || '',
        ref: searchParams.get('ref') || '',
        msg: searchParams.get('msg') || '',
      });
      const next = new URLSearchParams(searchParams);
      next.delete('payment_status');
      next.delete('invoice');
      next.delete('ref');
      next.delete('msg');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (user?.owner_id) {
      void loadDashboard();
    } else {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <AuthGate
          title="پنل اختصاصی صاحبان کسب‌وکار کجاقم"
          subtitle="برای مدیریت صفحه کسب‌وکار، گالری، تخفیف‌ها و آمار بازدید وارد شوید یا حساب کسب‌وکار بسازید."
          defaultAccountType="owner"
        />
      </div>
    );
  }

  if (!user.owner_id) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 space-y-4 text-center">
          <h1 className="text-xl font-bold text-slate-900">حساب شما به پرونده صاحب کسب‌وکار متصل نیست</h1>
          <p className="text-sm text-slate-600">
            می‌توانید کسب‌وکار خود را ثبت کنید تا پس از تایید، پنل مدیریت اختصاصی برای شما فعال شود.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link to="/submit" className="px-5 py-2.5 bg-teal-700 text-white text-sm font-semibold rounded-lg">
              ثبت کسب‌وکار جدید
            </Link>
            {user.is_staff && (
              <Link to="/admin" className="px-5 py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-lg">
                ورود به کنسول مدیریت CRM
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        {err ? (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-6 text-sm text-rose-800">{err}</div>
        ) : (
          <div className="h-64 bg-white border border-slate-200 rounded-2xl animate-pulse" />
        )}
      </div>
    );
  }

  const handleAttachFiles = async (
    files: FileList | null,
    target: 'new' | number
  ) => {
    if (!files || files.length === 0) return;
    setFeedback('');
    try {
      const prepared: Array<{ filename: string; data_url: string }> = [];
      for (const file of Array.from(files).slice(0, 3)) {
        if (file.size > 5 * 1024 * 1024) {
          throw new Error(`حجم فایل ${file.name} بیش از ۵ مگابایت است.`);
        }
        prepared.push(await readFileAsAttachmentInput(file));
      }
      if (target === 'new') {
        setTicketAttachments((prev) => [...prev, ...prepared].slice(0, 3));
      } else {
        setReplyAttachments((prev) => ({
          ...prev,
          [target]: [...(prev[target] || []), ...prepared].slice(0, 3),
        }));
      }
    } catch (e2) {
      setFeedback(e2 instanceof Error ? e2.message : 'خطا در آماده‌سازی فایل پیوست');
    }
  };

  const submitOwnerTicket = async (e: React.FormEvent, defaultCategory?: string) => {
    e.preventDefault();
    setFeedback('');
    try {
      const res = await apiFetch<{ message: string }>('/api/portal/tickets', {
        method: 'POST',
        idempotencyKey: createIdempotencyKey('ptk'),
        body: JSON.stringify({
          subject: ticketForm.subject,
          category: defaultCategory || ticketForm.category,
          place_id: selectedPlaceId || null,
          body: ticketForm.body,
          attachments: ticketAttachments,
        }),
      });
      setFeedback(res.message);
      setTicketForm({ subject: '', category: defaultCategory || 'support', body: '' });
      setTicketAttachments([]);
      await loadDashboard();
    } catch (e2) {
      setFeedback(e2 instanceof Error ? e2.message : 'خطا در ثبت تیکت');
    }
  };

  const replyOwnerTicket = async (tid: number, e: React.FormEvent) => {
    e.preventDefault();
    const txt = (ticketReplies[tid] || '').trim();
    if (!txt) return;
    setFeedback('');
    try {
      await apiFetch(`/api/portal/tickets/${tid}/reply`, {
        method: 'POST',
        body: JSON.stringify({ body: txt, attachments: replyAttachments[tid] || [] }),
      });
      setTicketReplies((p) => ({ ...p, [tid]: '' }));
      setReplyAttachments((p) => ({ ...p, [tid]: [] }));
      await loadDashboard();
    } catch (e2) {
      setFeedback(e2 instanceof Error ? e2.message : 'خطا در ارسال پاسخ تیکت');
    }
  };

  // ==================== LOCKED PORTAL MODE (BLOCKED BUSINESS) ====================
  if (data.locked) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-rose-100 text-rose-700 rounded-xl shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold text-rose-950">پنل کسب‌وکار شما قفل شده است</h1>
                <p className="text-sm text-rose-900 mt-1 leading-relaxed">
                  {data.owner.public_block_notice ||
                    'به دلیل بررسی گزارش تخلف یا مغایرت با قوانین سامانه، دسترسی ویرایش، گالری، تخفیف‌ها و خرید پکیج به‌صورت موقت قفل شده و نمایش عمومی صفحه متوقف است.'}
                </p>
              </div>
            </div>
            <button type="button" onClick={() => void logout()} className="px-3.5 py-2 text-xs font-semibold border border-rose-300 text-rose-800 rounded-lg">
              خروج
            </button>
          </div>
          <div className="text-xs text-rose-800 pt-2 border-t border-rose-200">
            بخش تیکت پشتیبانی برای ارائه توضیحات و درخواست رفع مسدودیت همچنان برای شما باز است.
          </div>
        </div>

        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">ارسال تیکت درخواست رفع مسدودیت</h2>
          <form onSubmit={(e) => void submitOwnerTicket(e, 'unblock_appeal')} className="space-y-3">
            <input
              required
              value={ticketForm.subject}
              onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
              placeholder="موضوع (مثلاً: ارائه توضیحات و درخواست بازگشایی پنل)"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <textarea
              required
              rows={4}
              value={ticketForm.body}
              onChange={(e) => setTicketForm({ ...ticketForm, body: e.target.value })}
              placeholder="توضیحات و اصلاحات انجام‌شده خود را جهت بررسی مدیریت بنویسید..."
              className="w-full p-3 text-sm border border-slate-200 rounded-lg"
            />
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer text-slate-700">
                <Paperclip className="w-3.5 h-3.5" />
                پیوست تصویر یا PDF (حداکثر ۵MB)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void handleAttachFiles(e.target.files, 'new');
                    e.currentTarget.value = '';
                  }}
                />
              </label>
              <button type="submit" className="px-5 py-2 bg-teal-700 text-white text-sm font-semibold rounded-lg">
                ارسال درخواست رفع مسدودیت
              </button>
              {feedback && <span className="text-xs font-semibold text-teal-800">{feedback}</span>}
            </div>
            {ticketAttachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {ticketAttachments.map((f, idx) => (
                  <span key={`${f.filename}-${idx}`} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-700">
                    {f.filename}
                    <button type="button" onClick={() => setTicketAttachments((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-700">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </form>

          {data.tickets.length > 0 && (
            <div className="pt-4 border-t border-slate-100 space-y-4">
              {data.tickets.map((tk) => (
                <div key={tk.id} className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <strong className="text-sm text-slate-900">#{faNum(tk.id)} — {tk.subject}</strong>
                    <span className="text-slate-600">{labelOf('ticket_status', tk.status)}</span>
                  </div>
                  {tk.messages.map((m) => (
                    <div key={m.id} className="p-3 bg-slate-50 rounded-lg text-xs text-slate-700 space-y-2">
                      <strong className="block text-slate-900">{m.sender_name}</strong>
                      <div>{m.body}</div>
                      {m.attachments && m.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {m.attachments.map((att) => (
                            <button
                              key={att.id}
                              type="button"
                              onClick={() => void downloadPrivateAttachment(att).catch((e2) => setFeedback(e2 instanceof Error ? e2.message : 'خطا در دانلود'))}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 hover:border-teal-500 rounded-lg text-[11px] font-semibold text-teal-800"
                            >
                              <Download className="w-3 h-3" />
                              {att.original_name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                  {tk.status !== 'closed' && (
                    <form onSubmit={(e) => void replyOwnerTicket(tk.id, e)} className="flex gap-2">
                      <input
                        value={ticketReplies[tk.id] || ''}
                        onChange={(e) => setTicketReplies((p) => ({ ...p, [tk.id]: e.target.value }))}
                        placeholder="ارسال پاسخ جدید..."
                        className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg"
                      />
                      <button type="submit" className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg">ارسال</button>
                    </form>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // ==================== ACTIVE BUSINESS PORTAL ====================
  const activePlace = data.places.find((p) => p.id === selectedPlaceId) || data.places[0];

  const selectPlace = (p: PortalPlace) => {
    setSelectedPlaceId(p.id);
    setPlaceForm({
      excerpt: p.excerpt || '',
      description: p.description || '',
      address: p.address || '',
      phone: p.phone || '',
      website: p.website || '',
      instagram: p.instagram || '',
      eitaa: p.eitaa || '',
      telegram: p.telegram || '',
    });
  };

  const savePlace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlace) return;
    setFeedback('');
    try {
      const res = await apiFetch<{ message: string }>(`/api/portal/places/${activePlace.id}`, {
        method: 'PATCH',
        body: JSON.stringify(placeForm),
      });
      setFeedback(res.message);
      await loadDashboard();
    } catch (e2) {
      setFeedback(e2 instanceof Error ? e2.message : 'خطا در ذخیره');
    }
  };

  const handleUpload = (kind: 'cover' | 'gallery', file: File | null) => {
    if (!file || !activePlace) return;
    const reader = new FileReader();
    reader.onload = async () => {
      setFeedback('');
      try {
        await apiFetch(`/api/portal/places/${activePlace.id}/upload`, {
          method: 'POST',
          body: JSON.stringify({ kind, dataUrl: reader.result }),
        });
        setFeedback('تصویر با موفقیت بارگذاری شد.');
        await loadDashboard();
      } catch (e2) {
        setFeedback(e2 instanceof Error ? e2.message : 'خطا در بارگذاری تصویر');
      }
    };
    reader.readAsDataURL(file);
  };

  const deleteGalleryImg = async (url: string) => {
    if (!activePlace) return;
    await apiFetch(`/api/portal/places/${activePlace.id}/gallery`, {
      method: 'DELETE',
      body: JSON.stringify({ url }),
    });
    await loadDashboard();
  };

  const createOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      await apiFetch('/api/portal/offers', {
        method: 'POST',
        body: JSON.stringify({ ...offerForm, ends_at: offerForm.expires_at }),
      });
      setFeedback('تخفیف زمان‌دار با موفقیت منتشر شد.');
      setOfferForm((f) => ({ ...f, title: '', discount_label: '', coupon_code: '', description: '' }));
      await loadDashboard();
    } catch (e2) {
      setFeedback(e2 instanceof Error ? e2.message : 'خطا در ثبت تخفیف');
    }
  };

  const createBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      if (editingBranchId) {
        const res = await apiFetch<{ message: string }>(`/api/portal/branches/${editingBranchId}`, {
          method: 'PUT',
          body: JSON.stringify(branchForm),
        });
        setFeedback(res.message);
        setEditingBranchId(null);
      } else {
        const res = await apiFetch<{ message: string }>('/api/portal/branches', {
          method: 'POST',
          body: JSON.stringify({ ...branchForm, place_id: activePlace?.id || 0 }),
        });
        setFeedback(res.message || 'شعبه جدید ثبت شد و در صف بررسی مدیر قرار گرفت.');
      }
      setBranchForm({ title: '', manager_name: '', address: '', phone: '' });
      await loadDashboard();
    } catch (e2) {
      setFeedback(e2 instanceof Error ? e2.message : 'خطا در ذخیره شعبه');
    }
  };

  const checkoutPlan = async (placeId: number, planId: number) => {
    setFeedback('');
    setCheckoutBusyKey(`${placeId}-${planId}`);
    try {
      const res = await apiFetch<{
        ok: boolean;
        payment_url: string;
        invoice_number: string;
        message: string;
      }>('/api/portal/checkout', {
        method: 'POST',
        idempotencyKey: createIdempotencyKey(`chk-${placeId}-${planId}-${selectedGateway}`),
        body: JSON.stringify({ place_id: placeId, plan_id: planId, gateway: selectedGateway }),
      });
      setFeedback(res.message);
      if (res.payment_url && /^https:\/\//i.test(res.payment_url)) {
        window.location.assign(res.payment_url);
      } else {
        await loadDashboard();
      }
    } catch (e2) {
      setFeedback(e2 instanceof Error ? e2.message : 'خطا در اتصال به درگاه پرداخت');
    } finally {
      setCheckoutBusyKey(null);
    }
  };

  const openInvoice = async (txId: string) => {
    try {
      const res = await apiFetch<{ invoice: PortalInvoiceDetail }>(`/api/portal/transactions/${txId}/invoice`);
      setInvoiceModal(res.invoice);
    } catch (e2) {
      setFeedback(e2 instanceof Error ? e2.message : 'خطا در دریافت فاکتور');
    }
  };

  const replyReview = async (reviewId: number, e: React.FormEvent) => {
    e.preventDefault();
    const reply = (reviewReplies[reviewId] || '').trim();
    if (!reply) return;
    setFeedback('');
    try {
      const res = await apiFetch<{ message: string }>(`/api/portal/reviews/${reviewId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ reply }),
      });
      setFeedback(res.message);
      await loadDashboard();
    } catch (e2) {
      setFeedback(e2 instanceof Error ? e2.message : 'خطا در ارسال پاسخ');
    }
  };

  const maxChartViews = Math.max(1, ...(data.daily14 || []).map((d) => d.views));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Portal Top Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-teal-800 font-semibold">پنل اختصاصی کسب‌وکار</div>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-0.5">{data.owner.brand_name || data.owner.name}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/submit" className="px-4 py-2 text-xs font-semibold border border-slate-200 hover:bg-slate-50 rounded-lg">
            + ثبت کسب‌وکار جدید
          </Link>
          <button type="button" onClick={() => void logout()} className="px-4 py-2 text-xs font-semibold text-rose-700 border border-rose-200 rounded-lg">
            خروج
          </button>
        </div>
      </div>

      {/* Section Navigation */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
        {[
          { k: 'overview', l: 'آمار و عملکرد' },
          { k: 'places', l: 'ویرایش و گالری' },
          { k: 'offers', l: 'تخفیف‌های زمان‌دار' },
          { k: 'branches', l: 'شعب' },
          { k: 'reviews', l: 'دیدگاه مشتریان' },
          { k: 'billing', l: 'ارتقای پلن و فاکتورها' },
          { k: 'tickets', l: 'تیکت پشتیبانی' },
        ].map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => { setActiveTab(t.k as typeof activeTab); setFeedback(''); }}
            className={`px-4 py-2 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
              activeTab === t.k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.l}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="bg-teal-50 border border-teal-200 text-teal-900 text-sm font-medium px-4 py-3 rounded-xl">
          {feedback}
        </div>
      )}

      {/* TAB: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              { l: 'بازدید واقعی کل', v: data.kpis?.views || 0 },
              { l: 'کلیک تماس تلفنی', v: data.kpis?.phone_clicks || 0 },
              { l: 'کلیک مسیریابی نقشه', v: data.kpis?.map_clicks || 0 },
              { l: 'کلیک شبکه‌های اجتماعی', v: data.kpis?.social_clicks || 0 },
              { l: 'نشان‌شده توسط کاربران', v: data.kpis?.bookmarks || 0 },
            ].map((kpi) => (
              <div key={kpi.l} className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">{kpi.l}</div>
                <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{faNum(kpi.v)}</div>
              </div>
            ))}
          </div>

          {/* 14-day Views Chart */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">نمودار بازدید واقعی ۱۴ روز اخیر</h2>
            {(data.daily14 || []).length === 0 ? (
              <p className="text-sm text-slate-500">هنوز داده‌ای در ۱۴ روز اخیر ثبت نشده است.</p>
            ) : (
              <div className="h-48 flex items-end gap-2 pt-4">
                {(data.daily14 || []).map((day) => {
                  const pct = Math.max(8, Math.round((day.views / maxChartViews) * 100));
                  return (
                    <div key={day.stat_date} className="flex-1 flex flex-col items-center gap-1.5">
                      <span className="text-[10px] text-slate-500 tabular-nums">{faNum(day.views)}</span>
                      <div className="w-full bg-teal-700/85 hover:bg-teal-700 rounded-t-md transition-all" style={{ height: `${pct}%` }} />
                      <span className="text-[10px] text-slate-400 tabular-nums">{day.stat_date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: PLACES & GALLERY */}
      {activeTab === 'places' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
          {data.places.length === 0 ? (
            <div className="text-center py-8 space-y-3">
              <p className="text-sm text-slate-500">هنوز کسب‌وکاری به پرونده شما متصل نشده است.</p>
              <Link to="/submit" className="inline-block px-5 py-2 bg-teal-700 text-white text-sm font-semibold rounded-lg">
                ثبت اولین کسب‌وکار
              </Link>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2 flex-wrap">
                  {data.places.map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => selectPlace(pl)}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg border ${
                        activePlace?.id === pl.id ? 'bg-teal-700 text-white border-teal-700' : 'border-slate-200 text-slate-700'
                      }`}
                    >
                      {pl.title}
                    </button>
                  ))}
                </div>
                {activePlace && (
                  <div className="text-xs text-slate-500 flex items-center gap-2">
                    <span>پلن این مکان: <strong className="text-teal-800">{labelOf('plan', activePlace.effective_plan)}</strong></span>
                    <span>·</span>
                    <span>وضعیت نمایش: <strong>{labelOf('visibility_status', activePlace.visibility_status)}</strong></span>
                    <Link to={`/place/${activePlace.slug}`} className="text-teal-700 font-semibold hover:underline">مشاهده صفحه</Link>
                  </div>
                )}
              </div>

              {activePlace && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form onSubmit={savePlace} className="lg:col-span-7 space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">خلاصه معرفی</label>
                      <input value={placeForm.excerpt} onChange={(e) => setPlaceForm({ ...placeForm, excerpt: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">توضیحات کامل</label>
                      <textarea rows={4} value={placeForm.description} onChange={(e) => setPlaceForm({ ...placeForm, description: e.target.value })} className="w-full p-3 text-sm border border-slate-200 rounded-lg" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input value={placeForm.address} onChange={(e) => setPlaceForm({ ...placeForm, address: e.target.value })} placeholder="نشانی دقیق" className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
                      <input dir="ltr" value={placeForm.phone} onChange={(e) => setPlaceForm({ ...placeForm, phone: e.target.value })} placeholder="شماره تماس" className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
                      <input dir="ltr" value={placeForm.website} onChange={(e) => setPlaceForm({ ...placeForm, website: e.target.value })} placeholder="https://example.ir" className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
                      <input dir="ltr" value={placeForm.instagram} onChange={(e) => setPlaceForm({ ...placeForm, instagram: e.target.value })} placeholder="اینستاگرام" className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
                      <input dir="ltr" value={placeForm.eitaa} onChange={(e) => setPlaceForm({ ...placeForm, eitaa: e.target.value })} placeholder="ایتا" className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
                      <input dir="ltr" value={placeForm.telegram} onChange={(e) => setPlaceForm({ ...placeForm, telegram: e.target.value })} placeholder="تلگرام" className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
                    </div>
                    <button type="submit" className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg">
                      ذخیره مشخصات کسب‌وکار
                    </button>
                  </form>

                  {/* Cover & Gallery Direct Uploader */}
                  <div className="lg:col-span-5 space-y-4">
                    <div className="p-4 border border-slate-200 rounded-xl space-y-3">
                      <div className="flex items-center justify-between">
                        <strong className="text-sm text-slate-900">تصویر شاخص</strong>
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          تغییر تصویر
                          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => handleUpload('cover', e.target.files?.[0] || null)} />
                        </label>
                      </div>
                      <img src={activePlace.cover_image} alt={activePlace.title} referrerPolicy="no-referrer" className="w-full h-36 object-cover rounded-lg border border-slate-200" />
                    </div>

                    <div className="p-4 border border-slate-200 rounded-xl space-y-3">
                      <div className="flex items-center justify-between">
                        <strong className="text-sm text-slate-900">
                          گالری تصاویر ({faNum(activePlace.gallery.length)} / {faNum(activePlace.entitlements.max_gallery)})
                        </strong>
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 text-white text-xs font-semibold rounded-lg cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          افزودن به گالری
                          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => handleUpload('gallery', e.target.files?.[0] || null)} />
                        </label>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {activePlace.gallery.map((g, i) => (
                          <div key={`${g}-${i}`} className="relative aspect-square rounded-lg overflow-hidden border border-slate-200">
                            <img src={g} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => void deleteGalleryImg(g)}
                              aria-label="حذف تصویر"
                              className="absolute top-1 left-1 p-1 bg-rose-700 text-white rounded"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB: OFFERS */}
      {activeTab === 'offers' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
          <h2 className="text-base font-bold text-slate-900">انتشار تخفیف و کد تخفیف زمان‌دار</h2>
          <form onSubmit={createOffer} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={offerForm.place_id} onChange={(e) => setOfferForm({ ...offerForm, place_id: Number(e.target.value) })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
              {data.places.map((pl) => (
                <option key={pl.id} value={pl.id}>{pl.title} (سقف {faNum(pl.entitlements.max_offers)})</option>
              ))}
            </select>
            <input required placeholder="عنوان تخفیف" value={offerForm.title} onChange={(e) => setOfferForm({ ...offerForm, title: e.target.value })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            <input required placeholder="برچسب (مثلاً ۲۰٪ تخفیف)" value={offerForm.discount_label} onChange={(e) => setOfferForm({ ...offerForm, discount_label: e.target.value })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            <input dir="ltr" placeholder="کد تخفیف (اختیاری)" value={offerForm.coupon_code} onChange={(e) => setOfferForm({ ...offerForm, coupon_code: e.target.value })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            <select value={offerForm.offer_scope} onChange={(e) => setOfferForm({ ...offerForm, offer_scope: e.target.value })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
              <option value="in_person">حضوری</option>
              <option value="online">آنلاین</option>
              <option value="both">حضوری و آنلاین</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input type="date" title="تاریخ شروع" value={offerForm.starts_at} onChange={(e) => setOfferForm({ ...offerForm, starts_at: e.target.value })} className="px-2 py-2 text-xs border border-slate-200 rounded-lg" />
              <input type="date" title="تاریخ پایان" required value={offerForm.expires_at} onChange={(e) => setOfferForm({ ...offerForm, expires_at: e.target.value })} className="px-2 py-2 text-xs border border-slate-200 rounded-lg" />
            </div>
            <div className="sm:col-span-3">
              <button type="submit" className="px-5 py-2 bg-teal-700 text-white text-sm font-semibold rounded-lg">انتشار تخفیف</button>
            </div>
          </form>

          <div className="divide-y divide-slate-100">
            {(data.offers || []).map((off) => (
              <div key={off.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                <div>
                  <strong>{off.title}</strong> ({off.discount_label}) — <span className="text-slate-500">{off.place_title} · {off.starts_at ? `از ${faDate(off.starts_at)} تا ` : 'تا '}{faDate(off.ends_at || off.expires_at)}</span>
                </div>
                <button
                  type="button"
                  onClick={async () => { await apiFetch(`/api/portal/offers/${off.id}`, { method: 'DELETE' }); await loadDashboard(); }}
                  className="text-xs font-semibold text-rose-700 hover:underline"
                >
                  حذف
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: BRANCHES */}
      {activeTab === 'branches' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">مدیریت شعب برند</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              هر ثبت یا ویرایش شعبه جهت اطمینان از صحت اطلاعات به وضعیت «در انتظار تأیید مدیر» می‌رود و پس از تأیید در صفحه عمومی نمایش داده می‌شود.
            </p>
          </div>
          <form onSubmit={createBranch} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input required placeholder="عنوان شعبه" value={branchForm.title} onChange={(e) => setBranchForm({ ...branchForm, title: e.target.value })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            <input placeholder="نام مدیر شعبه" value={branchForm.manager_name} onChange={(e) => setBranchForm({ ...branchForm, manager_name: e.target.value })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            <input required placeholder="نشانی دقیق شعبه" value={branchForm.address} onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            <input dir="ltr" placeholder="تلفن تماس" value={branchForm.phone} onChange={(e) => setBranchForm({ ...branchForm, phone: e.target.value })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            <div className="sm:col-span-4 flex items-center gap-2">
              <button type="submit" className="px-5 py-2 bg-teal-700 text-white text-sm font-semibold rounded-lg">
                {editingBranchId ? 'ذخیره ویرایش (ارسال مجدد جهت تأیید)' : 'ثبت شعبه جدید'}
              </button>
              {editingBranchId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingBranchId(null);
                    setBranchForm({ title: '', manager_name: '', address: '', phone: '' });
                  }}
                  className="px-4 py-2 text-xs font-semibold border border-slate-200 rounded-lg text-slate-600"
                >
                  انصراف
                </button>
              )}
            </div>
          </form>
          <div className="divide-y divide-slate-100">
            {(data.branches || []).map((br) => (
              <div key={br.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong>{br.title}</strong>
                    <span
                      className={`text-xs font-bold ${
                        br.status === 'approved'
                          ? 'text-emerald-700'
                          : br.status === 'rejected'
                            ? 'text-rose-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {br.status === 'approved' ? 'تأیید و منتشرشده' : br.status === 'rejected' ? 'ردشده' : 'در انتظار تأیید مدیر'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {br.address}
                    {br.manager_name ? ` · مدیر شعبه: ${br.manager_name}` : ''}
                    {br.phone ? ` · ${br.phone}` : ''}
                  </div>
                  {br.reject_reason && <div className="text-xs text-rose-700 font-semibold">دلیل رد: {br.reject_reason}</div>}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBranchId(br.id);
                      setBranchForm({
                        title: br.title || '',
                        manager_name: br.manager_name || '',
                        address: br.address || '',
                        phone: br.phone || '',
                      });
                    }}
                    className="text-xs font-semibold text-teal-800 hover:underline"
                  >
                    ویرایش
                  </button>
                  <button
                    type="button"
                    onClick={async () => { await apiFetch(`/api/portal/branches/${br.id}`, { method: 'DELETE' }); await loadDashboard(); }}
                    className="text-xs font-semibold text-rose-700 hover:underline"
                  >
                    حذف
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: REVIEWS */}
      {activeTab === 'reviews' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">دیدگاه مشتریان و پاسخ رسمی</h2>
          {(data.reviews || []).length === 0 ? (
            <p className="text-sm text-slate-500">هنوز دیدگاهی برای کسب‌وکارهای شما ثبت نشده است.</p>
          ) : (
            (data.reviews || []).map((rev) => (
              <div key={rev.id} className="p-4 border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <strong className="text-sm text-slate-900">{rev.author_name}</strong>
                  <span>{rev.place_title} · امتیاز {faNum(rev.rating)} از ۵</span>
                </div>
                <p className="text-sm text-slate-700">{rev.body}</p>
                {rev.can_reply ? (
                  <form onSubmit={(e) => void replyReview(rev.id, e)} className="flex gap-2">
                    <input
                      value={reviewReplies[rev.id] ?? rev.owner_reply ?? ''}
                      onChange={(e) => setReviewReplies((p) => ({ ...p, [rev.id]: e.target.value }))}
                      placeholder="پاسخ رسمی مالک کسب‌وکار..."
                      className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                    <button type="submit" className="px-4 py-2 bg-teal-700 text-white text-xs font-semibold rounded-lg">ذخیره پاسخ</button>
                  </form>
                ) : (
                  <p className="text-xs text-amber-800">پاسخ رسمی به دیدگاه‌ها برای پلن برگزیده و VIP فعال است.</p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: BILLING & PER-PLACE REAL GATEWAY UPGRADE */}
      {activeTab === 'billing' && (
        <div className="space-y-6">
          {/* Callback Return Result Banner */}
          {paymentBanner && (
            <div
              className={`rounded-2xl p-5 border flex items-start justify-between gap-4 ${
                paymentBanner.status === 'paid'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : paymentBanner.status === 'verify_pending'
                    ? 'bg-amber-50 border-amber-200 text-amber-950'
                    : 'bg-rose-50 border-rose-200 text-rose-950'
              }`}
            >
              <div className="space-y-1 text-sm">
                <div className="font-extrabold flex items-center gap-2">
                  {paymentBanner.status === 'paid' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-amber-600" />
                  )}
                  <span>
                    {paymentBanner.status === 'paid'
                      ? 'پرداخت تأیید و اشتراک فعال شد'
                      : paymentBanner.status === 'verify_pending'
                        ? 'تراکنش در صف استعلام خودکار ۴۸ ساعته قرار گرفت'
                        : 'نتیجه پرداخت بانکی'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed">{paymentBanner.msg}</p>
                <div className="text-xs font-mono opacity-80" dir="ltr">
                  {paymentBanner.invoice ? `Invoice: ${paymentBanner.invoice}` : ''}{' '}
                  {paymentBanner.ref ? `· Ref: ${paymentBanner.ref}` : ''}
                </div>
              </div>
              <button type="button" onClick={() => setPaymentBanner(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Gateway Selection & Real-Key Readiness */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">انتخاب درگاه پرداخت بانکی و ارتقای اختصاصی کسب‌وکار</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  مبلغ پلن مستقیماً از سرور خوانده می‌شود و پرداخت فقط با کلید واقعی پذیرنده زرین‌پال یا زیبال انجام می‌گردد.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(data.gateways || [
                  { code: 'zarinpal' as const, label_fa: 'زرین‌پال', configured: false, is_default: true },
                  { code: 'zibal' as const, label_fa: 'زیبال', configured: false, is_default: false },
                ]).map((gw) => (
                  <button
                    key={gw.code}
                    type="button"
                    onClick={() => setSelectedGateway(gw.code)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                      selectedGateway === gw.code
                        ? 'border-teal-700 bg-teal-50 text-teal-900'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>{gw.label_fa}</span>
                    <span className={gw.configured ? 'text-emerald-700' : 'text-amber-700'}>
                      ({gw.configured ? 'فعال' : 'کلید تنظیم نشده'})
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {data.places.map((pl) => {
                const scope = pl.place_type === 'online_business' ? 'online' : 'physical';
                const paidPlans = (data.plans || []).filter(
                  (plan) => plan.price_toman > 0 && (plan.place_scope === scope || plan.place_scope === 'all')
                );
                return (
                  <div key={pl.id} className="p-5 border border-slate-200 rounded-xl space-y-4">
                    <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <strong className="text-sm text-slate-900 block">{pl.title}</strong>
                        <span className="text-xs text-slate-500">{labelOf('place_type', pl.place_type)}</span>
                      </div>
                      <div className="text-left">
                        <span className="text-xs font-bold text-teal-800 block">
                          پلن فعلی: {labelOf('plan', pl.effective_plan)}
                        </span>
                        {pl.promotion_expires_at && (
                          <span className="text-[11px] text-slate-500">
                            اعتبار تا: {formatJalaliDate(pl.promotion_expires_at)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {paidPlans.map((plan) => {
                        const busy = checkoutBusyKey === `${pl.id}-${plan.id}`;
                        return (
                          <div key={plan.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col justify-between gap-3">
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <strong className="text-xs text-slate-900">{plan.title}</strong>
                                <span className="text-[11px] text-slate-500">{faNum(plan.duration_days)} روز</span>
                              </div>
                              <div className="text-sm font-extrabold text-teal-800 tabular-nums">
                                {faPrice(plan.price_toman)}
                              </div>
                              <ul className="space-y-0.5 text-[11px] text-slate-600 pt-1">
                                {plan.features.slice(0, 4).map((f) => (
                                  <li key={f.feature_key} className="flex justify-between gap-1">
                                    <span className="truncate">{f.feature_label}</span>
                                    <strong className="text-slate-800 shrink-0">
                                      {f.feature_value === 'true' ? '✓' : f.feature_value === 'false' ? '—' : faNum(Number(f.feature_value) || f.feature_value)}
                                    </strong>
                                  </li>
                                ))}
                              </ul>
                            </div>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void checkoutPlan(pl.id, plan.id)}
                              className={`w-full py-2 text-xs font-semibold rounded-lg transition-colors disabled:opacity-60 ${
                                plan.tier_level === 'vip'
                                  ? 'bg-teal-700 hover:bg-teal-800 text-white'
                                  : 'border border-teal-700 text-teal-800 hover:bg-teal-50 bg-white'
                              }`}
                            >
                              {busy
                                ? 'در حال اتصال به درگاه...'
                                : `پرداخت از ${selectedGateway === 'zibal' ? 'زیبال' : 'زرین‌پال'}`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Active & Past Subscriptions */}
          {(data.subscriptions || []).length > 0 && (
            <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="text-base font-bold text-slate-900">اشتراک‌های ثبت‌شده</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right tabular-nums">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2.5 px-2">کسب‌وکار</th>
                      <th className="py-2.5 px-2">پلن</th>
                      <th className="py-2.5 px-2">شروع</th>
                      <th className="py-2.5 px-2">انقضا</th>
                      <th className="py-2.5 px-2">وضعیت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data.subscriptions || []).map((sub) => (
                      <tr key={sub.id}>
                        <td className="py-2.5 px-2 font-semibold text-slate-900">{sub.place_title || '—'}</td>
                        <td className="py-2.5 px-2 text-teal-800 font-semibold">{sub.plan_title || '—'}</td>
                        <td className="py-2.5 px-2">{formatJalaliDate(sub.starts_at)}</td>
                        <td className="py-2.5 px-2">{formatJalaliDate(sub.ends_at)}</td>
                        <td className="py-2.5 px-2">
                          <span
                            className={
                              sub.status === 'active'
                                ? 'text-emerald-700 font-bold'
                                : sub.status === 'cancelled'
                                  ? 'text-rose-700 font-semibold'
                                  : 'text-slate-500'
                            }
                          >
                            {sub.status === 'active' ? 'فعال' : sub.status === 'cancelled' ? 'لغوشده' : 'منقضی‌شده'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Transactions & Printable Invoices */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">تاریخچه تراکنش‌ها و فاکتورهای رسمی</h2>
            {(data.transactions || []).length === 0 && (data.payments || []).length === 0 ? (
              <p className="text-sm text-slate-500">هنوز تراکنش یا فاکتوری برای حساب شما ثبت نشده است.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right tabular-nums">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2.5 px-2">شماره فاکتور</th>
                      <th className="py-2.5 px-2">کسب‌وکار / پلن</th>
                      <th className="py-2.5 px-2">مبلغ</th>
                      <th className="py-2.5 px-2">درگاه / کارت</th>
                      <th className="py-2.5 px-2">وضعیت / رهگیری</th>
                      <th className="py-2.5 px-2">تاریخ</th>
                      <th className="py-2.5 px-2">فاکتور</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data.transactions || []).map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2.5 px-2 font-mono font-bold" dir="ltr">{tx.invoice_number}</td>
                        <td className="py-2.5 px-2">
                          <div className="font-semibold text-slate-900">{tx.place_title || '—'}</div>
                          <div className="text-slate-500">{tx.plan_title || '—'}</div>
                        </td>
                        <td className="py-2.5 px-2 font-bold text-teal-800">{faPrice(tx.amount_toman)}</td>
                        <td className="py-2.5 px-2">
                          <div>{tx.gateway === 'zibal' ? 'زیبال' : 'زرین‌پال'}</div>
                          {tx.card_pan_masked && (
                            <div className="font-mono text-[11px] text-slate-500" dir="ltr">{tx.card_pan_masked}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-2">
                          <div
                            className={
                              tx.status === 'paid'
                                ? 'text-emerald-700 font-bold'
                                : tx.status === 'verify_pending'
                                  ? 'text-amber-700 font-bold'
                                  : tx.status === 'failed'
                                    ? 'text-rose-700 font-semibold'
                                    : 'text-slate-500'
                            }
                          >
                            {tx.status === 'paid'
                              ? 'پرداخت‌شده'
                              : tx.status === 'verify_pending'
                                ? 'در صف استعلام ۴۸ ساعته'
                                : tx.status === 'pending'
                                  ? 'در انتظار پرداخت'
                                  : tx.status === 'expired'
                                    ? 'منقضی‌شده'
                                    : 'ناموفق'}
                          </div>
                          {tx.ref_id && (
                            <div className="font-mono text-[11px] text-slate-500" dir="ltr">Ref: {tx.ref_id}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-slate-500">{formatJalaliDateTime(tx.created_at)}</td>
                        <td className="py-2.5 px-2">
                          <button
                            type="button"
                            onClick={() => void openInvoice(tx.id)}
                            className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            فاکتور
                          </button>
                        </td>
                      </tr>
                    ))}
                    {(data.payments || [])
                      .filter((p) => !(data.transactions || []).some((t) => t.ref_id && t.ref_id === p.ref_id))
                      .map((pay) => (
                        <tr key={`legacy-${pay.id}`}>
                          <td className="py-2.5 px-2 font-mono" dir="ltr">#{pay.id}</td>
                          <td className="py-2.5 px-2">
                            <div className="font-semibold text-slate-900">{pay.place_title}</div>
                            <div className="text-slate-500">{labelOf('plan', pay.plan_type)} ({faNum(pay.duration_days)} روز)</div>
                          </td>
                          <td className="py-2.5 px-2 font-bold">{faPrice(pay.amount_toman)}</td>
                          <td className="py-2.5 px-2">سوابق قبلی</td>
                          <td className="py-2.5 px-2">
                            <div className="text-emerald-700 font-semibold">پرداخت‌شده</div>
                            <div className="font-mono text-[11px] text-slate-500" dir="ltr">{pay.ref_id}</div>
                          </td>
                          <td className="py-2.5 px-2 text-slate-500">{faDate(pay.created_at)}</td>
                          <td className="py-2.5 px-2">
                            <button
                              type="button"
                              onClick={() => setReceipt(pay)}
                              className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              رسید
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB: TICKETS */}
      {activeTab === 'tickets' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">تیکت پشتیبانی اصناف</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              امکان پیوست تصاویر (JPG/PNG/WebP) و فایل PDF تا سقف ۵ مگابایت با ذخیره‌سازی امن خارج از مسیر عمومی فراهم است.
            </p>
          </div>
          <form onSubmit={(e) => void submitOwnerTicket(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input required placeholder="موضوع تیکت" value={ticketForm.subject} onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            <select value={ticketForm.category} onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
              <option value="support">پشتیبانی فنی</option>
              <option value="billing">مالی و پکیج‌ها</option>
              <option value="blog_link">درخواست لینک مقاله مجله</option>
            </select>
            <textarea required rows={3} placeholder="متن پیام..." value={ticketForm.body} onChange={(e) => setTicketForm({ ...ticketForm, body: e.target.value })} className="sm:col-span-2 p-3 text-sm border border-slate-200 rounded-lg" />
            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer text-slate-700">
                <Paperclip className="w-3.5 h-3.5" />
                پیوست فایل (تصویر یا PDF)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void handleAttachFiles(e.target.files, 'new');
                    e.currentTarget.value = '';
                  }}
                />
              </label>
              <button type="submit" className="px-5 py-2 bg-teal-700 text-white text-sm font-semibold rounded-lg">ارسال تیکت</button>
            </div>
            {ticketAttachments.length > 0 && (
              <div className="sm:col-span-2 flex flex-wrap gap-2">
                {ticketAttachments.map((f, idx) => (
                  <span key={`${f.filename}-${idx}`} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-700">
                    {f.filename}
                    <button type="button" onClick={() => setTicketAttachments((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-700">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </form>

          <div className="space-y-3 pt-4 border-t border-slate-100">
            {data.tickets.map((tk) => (
              <div key={tk.id} className="p-4 border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <strong className="text-sm text-slate-900">#{faNum(tk.id)} — {tk.subject}</strong>
                  <span className="text-slate-600">{labelOf('ticket_status', tk.status)}</span>
                </div>
                {tk.messages.map((m) => (
                  <div key={m.id} className="p-3 bg-slate-50 rounded-lg text-xs text-slate-700 space-y-2">
                    <strong className="block text-slate-900">{m.sender_name}</strong>
                    <div>{m.body}</div>
                    {m.attachments && m.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {m.attachments.map((att) => (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() => void downloadPrivateAttachment(att).catch((e2) => setFeedback(e2 instanceof Error ? e2.message : 'خطا در دانلود'))}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 hover:border-teal-500 rounded-lg text-[11px] font-semibold text-teal-800"
                          >
                            <Download className="w-3 h-3" />
                            {att.original_name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {tk.status !== 'closed' && (
                  <form onSubmit={(e) => void replyOwnerTicket(tk.id, e)} className="space-y-2">
                    <div className="flex gap-2">
                      <input value={ticketReplies[tk.id] || ''} onChange={(e) => setTicketReplies((p) => ({ ...p, [tk.id]: e.target.value }))} placeholder="پاسخ جدید..." className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-lg" />
                      <label className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs text-slate-700 cursor-pointer">
                        <Paperclip className="w-3.5 h-3.5" />
                        پیوست
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            void handleAttachFiles(e.target.files, tk.id);
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                      <button type="submit" className="px-3.5 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg">ارسال</button>
                    </div>
                    {(replyAttachments[tk.id] || []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {(replyAttachments[tk.id] || []).map((f, idx) => (
                          <span key={`${f.filename}-${idx}`} className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 border border-slate-200 rounded text-[11px] text-slate-700">
                            {f.filename}
                            <button
                              type="button"
                              onClick={() =>
                                setReplyAttachments((prev) => ({
                                  ...prev,
                                  [tk.id]: (prev[tk.id] || []).filter((_, i) => i !== idx),
                                }))
                              }
                              className="text-rose-700"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </form>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Official Printable Invoice Modal (Phase 3 Transactions) */}
      {invoiceModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 my-8">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <strong className="text-base text-teal-800 block">صورتحساب رسمی {invoiceModal.seller.name}</strong>
                <span className="text-xs text-slate-500">{invoiceModal.seller.tagline}</span>
              </div>
              <button type="button" onClick={() => setInvoiceModal(null)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 rounded-xl p-3.5">
              <div>
                <span className="text-slate-500 block">خریدار / مالک</span>
                <strong className="text-slate-900">{invoiceModal.buyer.brand_name || invoiceModal.buyer.name}</strong>
                {invoiceModal.buyer.phone && <div dir="ltr" className="text-slate-500">{invoiceModal.buyer.phone}</div>}
              </div>
              <div>
                <span className="text-slate-500 block">شماره فاکتور</span>
                <strong dir="ltr" className="font-mono text-slate-900">{invoiceModal.invoice_number}</strong>
                <div className="text-slate-500">{formatJalaliDateTime(invoiceModal.paid_at || invoiceModal.created_at)}</div>
              </div>
            </div>

            <ul className="divide-y divide-slate-100 text-xs tabular-nums">
              <li className="py-2 flex justify-between">
                <span className="text-slate-500">کسب‌وکار</span>
                <strong className="text-slate-900">{invoiceModal.place.title}</strong>
              </li>
              <li className="py-2 flex justify-between">
                <span className="text-slate-500">پلن انتخابی</span>
                <strong className="text-slate-900">
                  {invoiceModal.plan ? `${invoiceModal.plan.title} (${faNum(invoiceModal.plan.duration_days)} روز)` : '—'}
                </strong>
              </li>
              <li className="py-2 flex justify-between">
                <span className="text-slate-500">مبلغ قابل پرداخت / پرداخت‌شده</span>
                <strong className="text-teal-800 text-sm">{faPrice(invoiceModal.amount_toman)}</strong>
              </li>
              <li className="py-2 flex justify-between">
                <span className="text-slate-500">درگاه بانکی</span>
                <strong>{invoiceModal.gateway === 'zibal' ? 'زیبال' : 'زرین‌پال'}</strong>
              </li>
              <li className="py-2 flex justify-between">
                <span className="text-slate-500">وضعیت تراکنش</span>
                <strong className={invoiceModal.status === 'paid' ? 'text-emerald-700' : 'text-amber-700'}>
                  {invoiceModal.status === 'paid'
                    ? 'تأیید و پرداخت‌شده'
                    : invoiceModal.status === 'verify_pending'
                      ? 'در صف استعلام ۴۸ ساعته'
                      : invoiceModal.status === 'failed'
                        ? 'ناموفق'
                        : invoiceModal.status === 'expired'
                          ? 'منقضی‌شده'
                          : 'در انتظار پرداخت'}
                </strong>
              </li>
              {invoiceModal.ref_id && (
                <li className="py-2 flex justify-between">
                  <span className="text-slate-500">کد رهگیری بانکی</span>
                  <strong dir="ltr" className="font-mono">{invoiceModal.ref_id}</strong>
                </li>
              )}
              {invoiceModal.card_pan_masked && (
                <li className="py-2 flex justify-between">
                  <span className="text-slate-500">شماره کارت پرداخت‌کننده</span>
                  <strong dir="ltr" className="font-mono">{invoiceModal.card_pan_masked}</strong>
                </li>
              )}
            </ul>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 bg-teal-700 text-white text-xs font-semibold rounded-lg"
              >
                چاپ / ذخیره PDF
              </button>
              <button
                type="button"
                onClick={() => setInvoiceModal(null)}
                className="px-4 py-2 border border-slate-200 text-xs font-semibold rounded-lg"
              >
                بستن
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Legacy Receipt Print Modal */}
      {receipt && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <strong className="text-base text-teal-800">رسید رسمی پرداخت کجاقم</strong>
              <button type="button" onClick={() => setReceipt(null)}><X className="w-5 h-5" /></button>
            </div>
            <ul className="divide-y divide-slate-100 text-sm tabular-nums">
              <li className="py-2 flex justify-between"><span className="text-slate-500">شماره فاکتور</span><strong>#{faNum(receipt.id)}</strong></li>
              <li className="py-2 flex justify-between"><span className="text-slate-500">کسب‌وکار</span><strong>{receipt.place_title}</strong></li>
              <li className="py-2 flex justify-between"><span className="text-slate-500">پکیج</span><strong>{labelOf('plan', receipt.plan_type)} ({faNum(receipt.duration_days)} روز)</strong></li>
              <li className="py-2 flex justify-between"><span className="text-slate-500">مبلغ</span><strong>{faPrice(receipt.amount_toman)}</strong></li>
              <li className="py-2 flex justify-between"><span className="text-slate-500">کد رهگیری</span><strong dir="ltr" className="font-mono">{receipt.ref_id}</strong></li>
              <li className="py-2 flex justify-between"><span className="text-slate-500">تاریخ</span><strong>{faDate(receipt.created_at)}</strong></li>
            </ul>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => window.print()} className="px-4 py-2 bg-teal-700 text-white text-xs font-semibold rounded-lg">چاپ / PDF</button>
              <button type="button" onClick={() => setReceipt(null)} className="px-4 py-2 border border-slate-200 text-xs font-semibold rounded-lg">بستن</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
