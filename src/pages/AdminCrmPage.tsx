import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Download,
  EyeOff,
  Flag,
  GitBranch,
  Inbox,
  KeyRound,
  Layers,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Tag,
  UserCheck,
  UserCog,
  Users,
  Webhook,
  Zap,
} from 'lucide-react';
import { useApp, SiteSettings } from '../context/AppContext';
import { apiFetch, EntitlementTier, faDate, faNum, faPrice, getAccessToken, hasPermission, isStaffUser, labelOf } from '../lib/api';
import { cycleLocale, getLocaleDir, Locale, translate } from '../i18n';
import { AuthGate } from '../components/AuthGate';
import {
  CrmSystemSettingsCard,
  ImmutableAuditTab,
  RbacMatrixTab,
  SecretsVaultTab,
  StaffManagementTab,
} from '../components/CrmGovernanceTabs';
import {
  BlockedBusinessesPanel,
  BranchesModerationTab,
  LeadsPipelineTab,
  OwnershipClaimsTab,
} from '../components/CrmPhase2Tabs';
import { BillingTransactionsTab, PlansManagementTab } from '../components/CrmPhase3Tabs';
import {
  EditorialCmsTab,
  OffersManagementTab,
  ReviewsModerationTab,
  SupportTicketsTab,
  ViolationReportsTab,
} from '../components/CrmPhase4Tabs';
import {
  AnalyticsReportsTab,
  AutomationsTab,
  SmsCenterTab,
  TasksTab,
  WebhooksTab,
} from '../components/CrmPhase5Tabs';
import { CrmOpsMaintenanceCard } from '../components/CrmOpsMaintenanceCard';
import { CityLifeAdminTab } from '../components/CityLifeAdminTab';
import { CommandPalette } from '../components/CommandPalette';
import { FieldRegistryTab } from '../components/FieldRegistryTab';
import { KnowledgeWorkspaceTab } from '../components/KnowledgeWorkspaceTab';
import { UnifiedApprovalQueueTab } from '../components/UnifiedApprovalQueueTab';

type SectionKey =
  | 'overview'
  | 'approvals'
  | 'knowledge'
  | 'citylife'
  | 'field_registry'
  | 'places'
  | 'branches'
  | 'claims'
  | 'owners'
  | 'leads'
  | 'plans'
  | 'billing'
  | 'tickets'
  | 'reports'
  | 'reviews'
  | 'offers'
  | 'editorial'
  | 'sms'
  | 'webhooks'
  | 'automations'
  | 'tasks'
  | 'analytics'
  | 'staff'
  | 'rbac'
  | 'secrets'
  | 'settings'
  | 'audit';

export function AdminCrmPage() {
  const { user, bootstrap, refreshBootstrap } = useApp();
  const [section, setSection] = useState<SectionKey>('overview');
  const [locale, setLocale] = useState<Locale>('fa');
  const [feedback, setFeedback] = useState('');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [pendingBadges, setPendingBadges] = useState<{
    total_pending: number;
    counts: Record<string, number>;
  }>({ total_pending: 0, counts: {} });

  // Data states
  const [overview, setOverview] = useState<{ stats: Record<string, number>; recent_logs: Array<{ id: number; actor_name: string; action: string; details: string; created_at: string }> } | null>(null);
  const [places, setPlaces] = useState<Array<{ id: number; slug: string; title: string; place_type: string; visibility_status: string; visibility_notice: string; hidden_until: string; owner_brand?: string; owner_blocked: number; blue_tick: number; gold_tick: number; is_featured: number; plan_type: string; views_count: number }>>([]);
  const [owners, setOwners] = useState<Array<{ id: number; user_id: number | null; name: string; brand_name: string; phone: string; email: string; verified: number; portal_active: number; is_blocked: number; block_note: string; public_block_notice: string; places_count: number }>>([]);
  const [payments, setPayments] = useState<Array<{ id: number; place_title: string; owner_name: string; plan_type: string; amount_toman: number; ref_id: string; status: string; created_at: string }>>([]);

  // Editable CMS + Entitlements
  const [siteForm, setSiteForm] = useState<SiteSettings | null>(null);
  const [entForm, setEntForm] = useState<Record<string, EntitlementTier> | null>(null);

  // Visibility modal state
  const [visEdit, setVisEdit] = useState<{ id: number; title: string; status: string; notice: string; hidden_until: string } | null>(null);
  // Owner block modal state
  const [blkEdit, setBlkEdit] = useState<{ id: number; name: string; is_blocked: boolean; block_note: string; public_block_notice: string } | null>(null);

  const isStaff = isStaffUser(user);

  const loadSection = async (sec: SectionKey) => {
    setFeedback('');
    try {
      if (sec === 'overview') {
        const res = await apiFetch<typeof overview>('/api/admin/overview');
        setOverview(res);
      } else if (sec === 'places') {
        const res = await apiFetch<{ items: typeof places }>('/api/admin/places');
        setPlaces(res.items);
      } else if (sec === 'owners') {
        const res = await apiFetch<{ items: typeof owners }>('/api/admin/owners');
        setOwners(res.items);
      } else if (sec === 'settings') {
        const setRes = await apiFetch<{ site_settings: SiteSettings; entitlements: Record<string, EntitlementTier> }>('/api/admin/settings');
        setSiteForm(setRes.site_settings);
        setEntForm(setRes.entitlements);
        if (hasPermission(user, 'payment.read')) {
          const payRes = await apiFetch<{ items: typeof payments }>('/api/admin/payments');
          setPayments(payRes.items);
        }
      }
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'خطا در دریافت اطلاعات مدیریت');
    }
  };

  const refreshPendingBadges = async () => {
    try {
      const res = await apiFetch<{ total_pending: number; counts: Record<string, number> }>('/api/admin/approvals/unified');
      setPendingBadges({
        total_pending: res.total_pending || 0,
        counts: res.counts || {},
      });
    } catch {
      // ignore if user lacks queue perms
    }
  };

  useEffect(() => {
    if (isStaff) {
      void loadSection(section);
      void refreshPendingBadges();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStaff, section]);

  useEffect(() => {
    if (!isStaff) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isStaff]);

  if (!user) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <AuthGate
          title={bootstrap?.adminSetupRequired ? translate(locale, 'auth.setup.title') : translate(locale, 'auth.staff.title')}
          subtitle={bootstrap?.adminSetupRequired ? translate(locale, 'auth.setup.desc') : translate(locale, 'auth.staff.desc')}
          defaultTab={bootstrap?.adminSetupRequired ? 'admin_setup' : 'login'}
          staffOnly
        />
      </div>
    );
  }

  if (!isStaff) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          <h1 className="text-xl font-bold text-slate-900">عدم دسترسی به کنسول مدیریت</h1>
          <p className="text-sm text-slate-600">حساب فعلی شما مجوز مدیریت CRM ندارد.</p>
          <Link to="/" className="inline-block px-5 py-2 bg-teal-700 text-white text-sm font-semibold rounded-lg">بازگشت به خانه</Link>
        </div>
      </div>
    );
  }

  const downloadCsv = async (entity: 'places' | 'payments' | 'tickets') => {
    const token = getAccessToken();
    const res = await fetch(`/api/admin/export/${entity}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kojaqom-${entity}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const saveVisibility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visEdit) return;
    const res = await apiFetch<{ message: string }>(`/api/admin/places/${visEdit.id}/visibility`, {
      method: 'PATCH',
      body: JSON.stringify({
        visibility_status: visEdit.status,
        visibility_notice: visEdit.notice,
        hidden_until: visEdit.hidden_until,
      }),
    });
    setFeedback(res.message);
    setVisEdit(null);
    await loadSection('places');
  };

  const saveOwnerBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blkEdit) return;
    const res = await apiFetch<{ message: string }>(`/api/admin/owners/${blkEdit.id}/block`, {
      method: 'PATCH',
      body: JSON.stringify({
        is_blocked: blkEdit.is_blocked,
        block_note: blkEdit.block_note,
        public_block_notice: blkEdit.public_block_notice,
      }),
    });
    setFeedback(res.message);
    setBlkEdit(null);
    await loadSection('owners');
  };

  const allNavItems: Array<{ k: SectionKey; l: string; perm?: string; icon: React.ReactNode }> = [
    { k: 'overview', l: translate(locale, 'crm.nav.overview'), icon: <LayoutDashboard className="w-4 h-4" /> },
    { k: 'approvals', l: 'صندوق یکپارچه بررسی', icon: <Inbox className="w-4 h-4" /> },
    { k: 'knowledge', l: translate(locale, 'crm.nav.knowledge'), perm: 'place.read', icon: <BookOpen className="w-4 h-4" /> },
    { k: 'citylife', l: 'پیشنهادها و مسیرها', perm: 'suggestion.decide', icon: <MessageSquare className="w-4 h-4" /> },
    { k: 'field_registry', l: translate(locale, 'crm.nav.field_registry'), perm: 'field_registry.manage', icon: <Sliders className="w-4 h-4" /> },
    { k: 'leads', l: translate(locale, 'crm.nav.leads'), perm: 'lead.read', icon: <CheckCircle2 className="w-4 h-4" /> },
    { k: 'places', l: translate(locale, 'crm.nav.places'), perm: 'place.read', icon: <Building2 className="w-4 h-4" /> },
    { k: 'branches', l: translate(locale, 'crm.nav.branches'), perm: 'branch.approve', icon: <GitBranch className="w-4 h-4" /> },
    { k: 'claims', l: translate(locale, 'crm.nav.claims'), perm: 'claim.manage', icon: <UserCheck className="w-4 h-4" /> },
    { k: 'owners', l: translate(locale, 'crm.nav.owners'), perm: 'owner.read', icon: <Users className="w-4 h-4" /> },
    { k: 'plans', l: translate(locale, 'crm.nav.plans'), perm: 'plan.read', icon: <Layers className="w-4 h-4" /> },
    { k: 'billing', l: translate(locale, 'crm.nav.billing'), perm: 'payment.read', icon: <CreditCard className="w-4 h-4" /> },
    { k: 'tickets', l: translate(locale, 'crm.nav.tickets'), perm: 'ticket.read', icon: <Flag className="w-4 h-4" /> },
    { k: 'reports', l: translate(locale, 'crm.nav.reports'), perm: 'report.decide', icon: <AlertTriangle className="w-4 h-4" /> },
    { k: 'reviews', l: translate(locale, 'crm.nav.reviews'), perm: 'review.moderate', icon: <MessageSquare className="w-4 h-4" /> },
    { k: 'offers', l: translate(locale, 'crm.nav.offers'), perm: 'offer.manage', icon: <Tag className="w-4 h-4" /> },
    { k: 'editorial', l: translate(locale, 'crm.nav.editorial'), perm: 'content.manage', icon: <BookOpen className="w-4 h-4" /> },
    { k: 'sms', l: translate(locale, 'crm.nav.sms'), perm: 'sms.send', icon: <Send className="w-4 h-4" /> },
    { k: 'webhooks', l: translate(locale, 'crm.nav.webhooks'), perm: 'webhook.manage', icon: <Webhook className="w-4 h-4" /> },
    { k: 'automations', l: translate(locale, 'crm.nav.automations'), perm: 'automation.manage', icon: <Zap className="w-4 h-4" /> },
    { k: 'tasks', l: translate(locale, 'crm.nav.tasks'), perm: 'task.manage', icon: <ClipboardList className="w-4 h-4" /> },
    { k: 'analytics', l: translate(locale, 'crm.nav.analytics'), perm: 'report.view', icon: <BarChart3 className="w-4 h-4" /> },
    { k: 'staff', l: translate(locale, 'crm.nav.staff'), perm: 'user.read', icon: <UserCog className="w-4 h-4" /> },
    { k: 'rbac', l: translate(locale, 'crm.nav.rbac'), perm: 'user.read', icon: <ShieldCheck className="w-4 h-4" /> },
    { k: 'secrets', l: translate(locale, 'crm.nav.secrets'), perm: 'settings.read', icon: <KeyRound className="w-4 h-4" /> },
    { k: 'settings', l: translate(locale, 'crm.nav.settings'), perm: 'settings.read', icon: <Settings className="w-4 h-4" /> },
    { k: 'audit', l: translate(locale, 'crm.nav.audit'), perm: 'audit.read', icon: <ShieldAlert className="w-4 h-4" /> },
  ];

  const navItems = allNavItems.filter((item) => !item.perm || hasPermission(user, item.perm));

  return (
    <div dir={getLocaleDir(locale)} className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Sidebar Navigation */}
      <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-4 space-y-1.5">
        <div className="px-3 py-2 border-b border-slate-100 mb-2 flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-teal-800">{translate(locale, 'crm.title')}</div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5">{user.name}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{labelOf('crm_role', user.role)}</div>
          </div>
          <button
            type="button"
            onClick={() => setLocale(cycleLocale(locale))}
            className="px-2 py-1 text-[11px] font-bold border border-slate-200 hover:bg-slate-100 rounded-md text-slate-700"
            title="Switch Language (fa / ar / en)"
          >
            {translate(locale, 'crm.lang.toggle')}
          </button>
        </div>
        <button
          type="button"
          onClick={() => setCmdOpen(true)}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 mb-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-teal-50/60 hover:border-teal-300 text-xs text-slate-600 transition-colors"
        >
          <span className="inline-flex items-center gap-2 font-semibold">
            <Search className="w-3.5 h-3.5 text-teal-700" />
            جست‌وجوی سریع پنل...
          </span>
          <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-white border border-slate-200 rounded text-slate-500" dir="ltr">
            Ctrl+K
          </kbd>
        </button>
        {navItems.map((item) => {
          const badgeMap: Partial<Record<SectionKey, number>> = {
            approvals: pendingBadges.total_pending,
            citylife: pendingBadges.counts.suggestion || 0,
            knowledge: pendingBadges.counts.knowledge_review || 0,
            reviews: pendingBadges.counts.review || 0,
            branches: pendingBadges.counts.branch || 0,
            claims: pendingBadges.counts.claim || 0,
            reports: pendingBadges.counts.report || 0,
            tickets: overview?.stats?.open_tickets || 0,
          };
          const count = badgeMap[item.k] || 0;
          return (
            <button
              key={item.k}
              type="button"
              onClick={() => setSection(item.k)}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                section === item.k
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                {item.icon}
                <span className="truncate">{item.l}</span>
              </span>
              {count > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums shrink-0 ${
                    section === item.k
                      ? 'bg-white/20 text-white'
                      : item.k === 'approvals' || item.k === 'reports'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-slate-200 text-slate-800'
                  }`}
                >
                  {faNum(count)}
                </span>
              )}
            </button>
          );
        })}
      </aside>

      {/* Main Content Viewport */}
      <div className="lg:col-span-9 space-y-5 min-w-0">
        {feedback && (
          <div className="bg-teal-50 border border-teal-200 text-teal-900 text-sm font-medium px-4 py-3 rounded-xl">
            {feedback}
          </div>
        )}

        {/* OVERVIEW */}
        {section === 'overview' && overview && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { l: 'کل کسب‌وکارها', v: faNum(overview.stats.total_places) },
                { l: 'کسب‌وکار آنلاین', v: faNum(overview.stats.online_places) },
                { l: 'مخفی موقت / صفحه مسدود', v: `${faNum(overview.stats.temp_hidden_places)} / ${faNum(overview.stats.page_blocked_places)}` },
                { l: 'پرونده مسدود کل', v: faNum(overview.stats.blocked_owners) },
                { l: 'لیدهای باز پایپ‌لاین', v: faNum(overview.stats.new_leads) },
                { l: 'شعبه در انتظار تأیید', v: faNum(overview.stats.pending_branches || 0) },
                { l: 'ادعای مالکیت باز', v: faNum(overview.stats.pending_claims || 0) },
                { l: 'تیکت / تخلف باز', v: `${faNum(overview.stats.open_tickets)} / ${faNum(overview.stats.open_reports ?? overview.stats.open_violations)}` },
                { l: 'دیدگاه در صف تایید', v: faNum(overview.stats.pending_reviews || 0) },
                { l: 'اشتراک فعال / صف بازیابی', v: `${faNum(overview.stats.active_subscriptions || 0)} / ${faNum(overview.stats.verify_pending_transactions || 0)}` },
                { l: 'درآمد تاییدشده', v: faPrice(overview.stats.total_revenue) },
              ].map((k) => (
                <div key={k.l} className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">{k.l}</div>
                  <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">{k.v}</div>
                </div>
              ))}
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">خروجی اکسل / CSV استاندارد</h2>
                <p className="text-xs text-slate-500 mt-0.5">کلیه خروجی‌ها با برچسب فارسی و محافظت در برابر تزریق فرمول تولید می‌شوند.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(['places', 'payments', 'tickets'] as const).map((ent) => (
                  <button
                    key={ent}
                    type="button"
                    onClick={() => void downloadCsv(ent)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-200 hover:bg-slate-50 rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" />
                    خروجی {ent === 'places' ? 'کسب‌وکارها' : ent === 'payments' ? 'پرداخت‌ها' : 'تیکت‌ها'}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">آخرین رویدادهای سامانه</h2>
              <div className="divide-y divide-slate-100 text-xs">
                {overview.recent_logs.map((log) => (
                  <div key={log.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <strong className="text-slate-900">{log.actor_name}</strong> — <span className="font-mono text-teal-800">{log.action}</span>{' '}
                      <span className="text-slate-600">{log.details}</span>
                    </div>
                    <span className="text-slate-400 shrink-0">{faDate(log.created_at)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* PLACES & SEPARATE VISIBILITY CONTROLS */}
        {section === 'places' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">مدیریت کسب‌وکارها و کنترل مجزای صفحه نمایشی</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                جدا از مسدودی کامل پرونده صاحب کسب‌وکار، می‌توانید هر صفحه را به‌صورت مستقل «مخفی موقت (با تاریخ بازگشت)» یا «مسدودی صفحه نمایشی» کنید.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-2">کسب‌وکار</th>
                    <th className="py-2.5 px-2">نوع / پلن</th>
                    <th className="py-2.5 px-2">وضعیت نمایش صفحه</th>
                    <th className="py-2.5 px-2">تیک‌ها</th>
                    <th className="py-2.5 px-2">اقدامات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {places.map((pl) => (
                    <tr key={pl.id}>
                      <td className="py-3 px-2">
                        <Link to={`/place/${pl.slug}`} className="font-bold text-slate-900 hover:text-teal-800 block">
                          {pl.title}
                        </Link>
                        <span className="text-slate-500">{pl.owner_brand || 'بدون مالک'} · {faNum(pl.views_count)} بازدید</span>
                      </td>
                      <td className="py-3 px-2">
                        <div>{labelOf('place_type', pl.place_type)}</div>
                        <div className="text-teal-800 font-semibold">{labelOf('plan', pl.plan_type)}</div>
                      </td>
                      <td className="py-3 px-2">
                        <span className={`font-semibold ${
                          pl.visibility_status === 'page_blocked'
                            ? 'text-rose-700'
                            : pl.visibility_status === 'temp_hidden'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}>
                          {labelOf('visibility_status', pl.visibility_status)}
                        </span>
                        {pl.hidden_until && <div className="text-slate-500">تا {faDate(pl.hidden_until)}</div>}
                        {pl.owner_blocked === 1 && <div className="text-rose-700 font-bold">مالک مسدود کل</div>}
                      </td>
                      <td className="py-3 px-2 space-x-1 space-x-reverse">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/places/${pl.id}/meta`, { method: 'PATCH', body: JSON.stringify({ blue_tick: !pl.blue_tick }) });
                            await loadSection('places');
                          }}
                          className={`px-2 py-1 rounded border ${pl.blue_tick ? 'bg-sky-50 border-sky-300 text-sky-800 font-bold' : 'border-slate-200 text-slate-500'}`}
                        >
                          آبی
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/places/${pl.id}/meta`, { method: 'PATCH', body: JSON.stringify({ gold_tick: !pl.gold_tick }) });
                            await loadSection('places');
                          }}
                          className={`px-2 py-1 rounded border ${pl.gold_tick ? 'bg-amber-50 border-amber-300 text-amber-800 font-bold' : 'border-slate-200 text-slate-500'}`}
                        >
                          طلایی
                        </button>
                      </td>
                      <td className="py-3 px-2">
                        <button
                          type="button"
                          onClick={() =>
                            setVisEdit({
                              id: pl.id,
                              title: pl.title,
                              status: pl.visibility_status,
                              notice: pl.visibility_notice || '',
                              hidden_until: pl.hidden_until || '',
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 hover:bg-slate-50 rounded-lg font-semibold text-slate-800"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          کنترل نمایش صفحه
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* OWNERS & FULL BLOCK + JWT REVOKE */}
        {section === 'owners' && (
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900">صاحبان کسب‌وکار، مسدودی کل پرونده و لغو نشست JWT</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2.5 px-2">برند / مالک</th>
                      <th className="py-2.5 px-2">تماس</th>
                      <th className="py-2.5 px-2">وضعیت پرونده</th>
                      <th className="py-2.5 px-2">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {owners.map((ow) => (
                      <tr key={ow.id}>
                        <td className="py-3 px-2">
                          <strong className="text-slate-900 block">{ow.brand_name || ow.name}</strong>
                          <span className="text-slate-500">{ow.name} · {faNum(ow.places_count)} کسب‌وکار</span>
                        </td>
                        <td className="py-3 px-2" dir="ltr">
                          <div>{ow.phone}</div>
                          <div className="text-slate-500">{ow.email}</div>
                        </td>
                        <td className="py-3 px-2">
                          {ow.is_blocked ? (
                            <span className="text-rose-700 font-bold">مسدود کل (پنل قفل)</span>
                          ) : (
                            <span className="text-emerald-700 font-semibold">فعال</span>
                          )}
                        </td>
                        <td className="py-3 px-2 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setBlkEdit({
                                id: ow.id,
                                name: ow.brand_name || ow.name,
                                is_blocked: !ow.is_blocked,
                                block_note: ow.block_note || '',
                                public_block_notice: ow.public_block_notice || '',
                              })
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold border ${
                              ow.is_blocked
                                ? 'border-emerald-300 text-emerald-800 bg-emerald-50'
                                : 'border-rose-300 text-rose-800 bg-rose-50'
                            }`}
                          >
                            <Lock className="w-3.5 h-3.5" />
                            {ow.is_blocked ? 'رفع مسدودیت کل' : 'مسدودی کل کسب‌وکار'}
                          </button>
                          {ow.user_id && (
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await apiFetch<{ message: string }>(`/api/admin/owners/${ow.id}/revoke-jwt`, { method: 'POST' });
                                setFeedback(r.message);
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold text-slate-700"
                            >
                              لغو JWT
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <BlockedBusinessesPanel
              user={user}
              locale={locale}
              onFeedback={setFeedback}
              onChanged={() => void loadSection('owners')}
            />
          </div>
        )}

        {/* PHASE 2: LEADS & PIPELINE (Kanban + Table + Drawer + Merge + CSV + Scoring) */}
        {section === 'leads' && <LeadsPipelineTab user={user} locale={locale} onFeedback={setFeedback} />}

        {/* PHASE 2: BRANCHES MODERATION */}
        {section === 'branches' && <BranchesModerationTab locale={locale} onFeedback={setFeedback} />}

        {/* PHASE 2: OWNERSHIP CLAIMS */}
        {section === 'claims' && <OwnershipClaimsTab locale={locale} onFeedback={setFeedback} />}

        {/* PHASE 3: PLANS MATRIX & REAL GATEWAY BILLING / RECOVERY */}
        {section === 'plans' && <PlansManagementTab user={user} locale={locale} onFeedback={setFeedback} />}
        {section === 'billing' && <BillingTransactionsTab user={user} locale={locale} onFeedback={setFeedback} />}

        {/* PHASE 4: SUPPORT TICKETS, VIOLATION REPORTS, REVIEWS, OFFERS & EDITORIAL CMS */}
        {section === 'tickets' && <SupportTicketsTab user={user} locale={locale} onFeedback={setFeedback} />}
        {section === 'reports' && <ViolationReportsTab locale={locale} onFeedback={setFeedback} />}
        {section === 'reviews' && <ReviewsModerationTab locale={locale} onFeedback={setFeedback} />}
        {section === 'offers' && <OffersManagementTab locale={locale} onFeedback={setFeedback} />}
        {section === 'editorial' && <EditorialCmsTab locale={locale} onFeedback={setFeedback} />}

        {/* PHASE 5: SMS QUEUE, HTTPS HMAC WEBHOOKS, AUTOMATIONS, TASKS & ANALYTICS REPORTS */}
        {section === 'sms' && <SmsCenterTab locale={locale} onFeedback={setFeedback} />}
        {section === 'webhooks' && <WebhooksTab locale={locale} onFeedback={setFeedback} />}
        {section === 'automations' && <AutomationsTab locale={locale} onFeedback={setFeedback} />}
        {section === 'tasks' && <TasksTab user={user} locale={locale} onFeedback={setFeedback} />}
        {section === 'analytics' && <AnalyticsReportsTab locale={locale} onFeedback={setFeedback} />}

        {/* CMS SETTINGS & ENTITLEMENTS MATRIX & PAYMENTS */}
        {section === 'settings' && siteForm && entForm && (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await apiFetch<{ message: string }>('/api/admin/settings', {
                  method: 'PUT',
                  body: JSON.stringify({ site_settings: siteForm, entitlements: entForm }),
                });
                setFeedback(res.message);
                await refreshBootstrap();
              }}
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
            >
              <h2 className="text-base font-bold text-slate-900">ویرایشگر صفحات نمایشی (CMS) و ماتریس تعرفه‌ها</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">عنوان برند سایت</label>
                  <input value={siteForm.site_title} onChange={(e) => setSiteForm({ ...siteForm, site_title: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">تلفن تماس دفتر</label>
                  <input dir="ltr" value={siteForm.contact_phone} onChange={(e) => setSiteForm({ ...siteForm, contact_phone: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">تیتر اصلی هیرو صفحه نخست</label>
                  <input value={siteForm.hero_heading} onChange={(e) => setSiteForm({ ...siteForm, hero_heading: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">زیرتیتر هیرو</label>
                  <textarea rows={2} value={siteForm.hero_subtitle} onChange={(e) => setSiteForm({ ...siteForm, hero_subtitle: e.target.value })} className="w-full p-2.5 border border-slate-200 rounded-lg" />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">تعرفه و مدت اعتبار پلن‌های پولی (تومان / روز)</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {(['physical_featured', 'physical_vip', 'online_featured', 'online_vip'] as const).map((tierKey) => (
                    <div key={tierKey} className="p-3 border border-slate-200 rounded-xl space-y-2">
                      <strong className="text-slate-800 block">{tierKey}</strong>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-slate-500 block">قیمت (تومان)</label>
                          <input
                            type="number"
                            dir="ltr"
                            value={entForm[tierKey]?.price_toman || 0}
                            onChange={(e) =>
                              setEntForm({
                                ...entForm,
                                [tierKey]: { ...entForm[tierKey], price_toman: Number(e.target.value) },
                              })
                            }
                            className="w-full px-2 py-1.5 border border-slate-200 rounded"
                          />
                        </div>
                        <div>
                          <label className="text-slate-500 block">مدت (روز)</label>
                          <input
                            type="number"
                            dir="ltr"
                            value={entForm[tierKey]?.duration_days || 30}
                            onChange={(e) =>
                              setEntForm({
                                ...entForm,
                                [tierKey]: { ...entForm[tierKey], duration_days: Math.max(1, Number(e.target.value)) },
                              })
                            }
                            className="w-full px-2 py-1.5 border border-slate-200 rounded"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Configurable Homepage Section Order (Spec 11.4) */}
              <div className="pt-4 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">چیدمان بخش‌های صفحهٔ اصلی</h3>
                    <p className="text-xs text-slate-500">ترتیب نمایش بخش‌های صفحهٔ اول سایت را با دکمه‌های بالا و پایین جابه‌جا کنید.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSiteForm({
                        ...siteForm,
                        homepage_section_order: [
                          'knowledge',
                          'time_budget',
                          'events',
                          'neighborhoods',
                          'commercial',
                          'offers',
                          'magazine',
                          'participate',
                        ],
                      })
                    }
                    className="text-xs font-semibold text-teal-700 hover:underline"
                  >
                    بازنشانی پیش‌فرض
                  </button>
                </div>
                <div className="space-y-1.5 text-xs">
                  {(
                    siteForm.homepage_section_order && siteForm.homepage_section_order.length > 0
                      ? siteForm.homepage_section_order
                      : ['knowledge', 'time_budget', 'events', 'neighborhoods', 'commercial', 'offers', 'magazine', 'participate']
                  ).map((secKey, idx, arr) => {
                    const labels: Record<string, string> = {
                      knowledge: 'لایه اول: مرجع دانش (اماکن مذهبی، تاریخی و فرهنگی)',
                      time_budget: 'بخش «من X ساعت وقت دارم» و مسیرهای پیشنهادی',
                      events: 'بخش «امروز در قم» و تقویم رویدادها',
                      neighborhoods: 'بخش کاوش محله‌های قم و نقشه لایه‌ای',
                      commercial: 'لایه دوم: خدمات، کسب‌وکارهای حضوری و آنلاین',
                      offers: 'تخفیف‌ها و کدهای تخفیف فعال',
                      magazine: 'لایه سوم: کالکشن‌ها و مجله شهری',
                      participate: 'فراخوان مشارکت مردمی و ثبت کسب‌وکار',
                    };
                    const moveSec = (delta: -1 | 1) => {
                      const next = [...arr];
                      const target = idx + delta;
                      if (target < 0 || target >= next.length) return;
                      const [moved] = next.splice(idx, 1);
                      next.splice(target, 0, moved);
                      setSiteForm({ ...siteForm, homepage_section_order: next });
                    };
                    return (
                      <div key={secKey} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50">
                        <span className="font-semibold text-slate-800">
                          {faNum(idx + 1)}. {labels[secKey] || secKey}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveSec(-1)}
                            className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-35"
                          >
                            بالا
                          </button>
                          <button
                            type="button"
                            disabled={idx === arr.length - 1}
                            onClick={() => moveSec(1)}
                            className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-35"
                          >
                            پایین
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <button type="submit" className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg">
                ذخیره تنظیمات CMS و تعرفه‌ها
              </button>
            </form>

            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">گزارش تراکنش‌های مالی ({faNum(payments.length)})</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right tabular-nums">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 px-2">کسب‌وکار</th>
                      <th className="py-2 px-2">پلن</th>
                      <th className="py-2 px-2">مبلغ</th>
                      <th className="py-2 px-2">کد رهگیری</th>
                      <th className="py-2 px-2">تاریخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((pay) => (
                      <tr key={pay.id}>
                        <td className="py-2 px-2 font-semibold">{pay.place_title}</td>
                        <td className="py-2 px-2">{labelOf('plan', pay.plan_type)}</td>
                        <td className="py-2 px-2">{faPrice(pay.amount_toman)}</td>
                        <td className="py-2 px-2 font-mono" dir="ltr">{pay.ref_id}</td>
                        <td className="py-2 px-2 text-slate-500">{faDate(pay.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* STAGE 1, 2, 4 & 5: UNIFIED APPROVALS, KNOWLEDGE LAYER, CITY LIFE & FIELD REGISTRY */}
        {section === 'approvals' && (
          <UnifiedApprovalQueueTab
            onJumpToTab={(tabKey) => setSection(tabKey as SectionKey)}
            onFeedback={setFeedback}
            onQueueMutated={() => void refreshPendingBadges()}
          />
        )}
        {section === 'knowledge' && <KnowledgeWorkspaceTab user={user} locale={locale} onFeedback={setFeedback} />}
        {section === 'citylife' && <CityLifeAdminTab permissions={user.permissions || []} />}
        {section === 'field_registry' && <FieldRegistryTab user={user} locale={locale} onFeedback={setFeedback} />}

        {/* PHASE 1 CORE GOVERNANCE TABS */}
        {section === 'staff' && <StaffManagementTab user={user} locale={locale} onFeedback={setFeedback} />}
        {section === 'rbac' && <RbacMatrixTab user={user} locale={locale} onFeedback={setFeedback} />}
        {section === 'secrets' && <SecretsVaultTab user={user} locale={locale} onFeedback={setFeedback} />}
        {section === 'settings' && (
          <div className="space-y-6">
            <CrmSystemSettingsCard user={user} onFeedback={setFeedback} />
            <CrmOpsMaintenanceCard user={user} onFeedback={setFeedback} />
          </div>
        )}
        {section === 'audit' && <ImmutableAuditTab user={user} locale={locale} onFeedback={setFeedback} />}
      </div>

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        navTargets={navItems.map((n) => ({ key: n.k, label: n.l }))}
        onSelectSection={(k) => setSection(k as SectionKey)}
      />

      {/* Modal: Independent Display Page Visibility Control */}
      {visEdit && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={saveVisibility} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">کنترل وضعیت نمایش صفحه: {visEdit.title}</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">وضعیت نمایش عمومی صفحه</label>
              <select
                value={visEdit.status}
                onChange={(e) => setVisEdit({ ...visEdit, status: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="public">انتشار عمومی (عادی)</option>
                <option value="temp_hidden">مخفی کردن موقت (حذف موقت از جستجو و نقشه)</option>
                <option value="page_blocked">مسدود کردن صفحه نمایشی (پنل مالک همچنان باز است)</option>
              </select>
            </div>
            {visEdit.status === 'temp_hidden' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">تاریخ بازگشت خودکار (اختیاری)</label>
                <input
                  type="date"
                  value={visEdit.hidden_until}
                  onChange={(e) => setVisEdit({ ...visEdit, hidden_until: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">پیام نمایشی به بازدیدکنندگان (اختیاری)</label>
              <textarea
                rows={3}
                value={visEdit.notice}
                onChange={(e) => setVisEdit({ ...visEdit, notice: e.target.value })}
                placeholder="توضیح عمومی علت مخفی‌سازی یا محدودیت صفحه..."
                className="w-full p-3 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setVisEdit(null)} className="px-4 py-2 text-xs font-semibold border border-slate-200 rounded-lg">انصراف</button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold bg-teal-700 text-white rounded-lg">اعمال وضعیت نمایش</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Full Business Owner Block / Unblock */}
      {blkEdit && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={saveOwnerBlock} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              {blkEdit.is_blocked ? `مسدودسازی کامل پرونده: ${blkEdit.name}` : `رفع مسدودیت پرونده: ${blkEdit.name}`}
            </h3>
            {blkEdit.is_blocked && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">یادداشت محرمانه تخلف (فقط قابل مشاهده برای ادمین)</label>
                  <textarea
                    rows={2}
                    value={blkEdit.block_note}
                    onChange={(e) => setBlkEdit({ ...blkEdit, block_note: e.target.value })}
                    className="w-full p-2.5 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">اعلان نمایشی برای مالک در پنل قفل‌شده</label>
                  <textarea
                    rows={2}
                    value={blkEdit.public_block_notice}
                    onChange={(e) => setBlkEdit({ ...blkEdit, public_block_notice: e.target.value })}
                    className="w-full p-2.5 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setBlkEdit(null)} className="px-4 py-2 text-xs font-semibold border border-slate-200 rounded-lg">انصراف</button>
              <button type="submit" className={`px-4 py-2 text-xs font-semibold text-white rounded-lg ${blkEdit.is_blocked ? 'bg-rose-700' : 'bg-emerald-700'}`}>
                {blkEdit.is_blocked ? 'تایید مسدودی کامل' : 'تایید رفع مسدودیت'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
