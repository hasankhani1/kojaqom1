import React from 'react';
import { useApp } from '../../context/AppContext';
import { CrmStage } from '../../types';
import {
  CRM_ROLE_META,
  CRM_STAGE_META,
  formatToman,
  getPlaceTypeMeta,
  isPromotionExpired,
} from '../../utils/geoAndSearch';
import { MiniBarChart, StatCard, StatusBadge } from '../ui/Primitives';
import {
  Kanban,
  Users,
  ClipboardList,
  LifeBuoy,
  Sparkles,
  TrendingUp,
  AlertTriangle,
  ArrowUpLeft,
  Phone,
  Clock,
} from 'lucide-react';

interface CrmDashboardViewProps {
  onNavigateTab: (tab: string) => void;
}

const FUNNEL_ORDER: CrmStage[] = [
  'new_lead',
  'contacted',
  'awaiting_docs',
  'published_free',
  'upsell_pitched',
  'active_vip',
];

export const CrmDashboardView: React.FC<CrmDashboardViewProps> = ({ onNavigateTab }) => {
  const {
    submissions,
    owners,
    places,
    crmTasks,
    tickets,
    orders,
    adCampaigns,
    crmActivities,
    activeCrmRole,
    canAccess,
  } = useApp();

  const roleMeta = CRM_ROLE_META[activeCrmRole];
  const isExecutive =
    activeCrmRole === 'super_admin' ||
    activeCrmRole === 'crm_manager' ||
    activeCrmRole === 'sales_supervisor';

  const newLeadsCount = submissions.filter((s) => s.crmStage === 'new_lead').length;
  const pendingCount = submissions.filter((s) => s.status === 'pending').length;
  const openTasks = crmTasks.filter((t) => !t.completed && t.status !== 'cancelled');
  const myTasks = isExecutive
    ? openTasks
    : openTasks.filter((t) => t.assigneeRole === activeCrmRole || t.assigneeName === roleMeta.agentName);
  const urgentTickets = tickets.filter((t) => t.status !== 'closed' && (t.priority === 'urgent' || t.status === 'open'));
  const expiringPlaces = places.filter((p) => isPromotionExpired(p) || (p.isPromoted && p.promotionExpiresAt));
  const totalRevenue = orders.reduce((s, o) => s + (o.status === 'paid' ? o.amountToman : 0), 0);
  const pipelineValue = submissions
    .filter((s) => s.crmStage !== 'rejected')
    .reduce((s, x) => s + (x.estimatedValue || 0), 0);
  const activeAdsCount = adCampaigns.filter((c) => c.status === 'active').length;

  const funnelData = FUNNEL_ORDER.map((stage) => ({
    label: CRM_STAGE_META[stage].label,
    value: submissions.filter((s) => s.crmStage === stage).length,
    colorClass:
      stage === 'active_vip'
        ? 'bg-teal-700'
        : stage === 'upsell_pitched'
        ? 'bg-indigo-600'
        : stage === 'published_free'
        ? 'bg-emerald-600'
        : stage === 'awaiting_docs'
        ? 'bg-amber-500'
        : 'bg-sky-600',
  }));

  const conversionRate =
    submissions.length > 0
      ? Math.round(
          (submissions.filter((s) => ['published_free', 'upsell_pitched', 'active_vip'].includes(s.crmStage)).length /
            submissions.length) *
            100
        )
      : 0;

  return (
    <div className="space-y-6">
      {/* Role Focus Strip */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-teal-300 font-bold">
            <Sparkles className="w-4 h-4" />
            <span>
              {isExecutive
                ? 'نمای مدیریتی و نظارت کلان تیم CRM'
                : `میز کار اختصاصی ${roleMeta.label}`}
            </span>
          </div>
          <h2 className="text-lg font-black">{roleMeta.agentName}</h2>
          <p className="text-xs text-slate-300">{roleMeta.description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canAccess('crmLeads') && (
            <button
              type="button"
              onClick={() => onNavigateTab('crm_leads')}
              className="px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold rounded-xl"
            >
              کارتابل سرنخ‌ها ({newLeadsCount})
            </button>
          )}
          {canAccess('crmPipeline') && (
            <button
              type="button"
              onClick={() => onNavigateTab('crm_pipeline')}
              className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-xl"
            >
              بورد پایپ‌لاین فروش
            </button>
          )}
        </div>
      </div>

      {/* Top KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="ارزش پایپ‌لاین فعال"
          value={formatToman(pipelineValue)}
          hint={`${submissions.length} پرونده · نرخ تبدیل ${conversionRate.toLocaleString('fa-IR')}٪`}
          icon={<Kanban className="w-5 h-5" />}
          accent="teal"
          onClick={() => canAccess('crmPipeline') && onNavigateTab('crm_pipeline')}
        />
        <StatCard
          label="درآمد ثبت‌شده اشتراک و تبلیغ"
          value={formatToman(totalRevenue)}
          hint={`${orders.length} سفارش · ${activeAdsCount} کمپین فعال`}
          icon={<TrendingUp className="w-5 h-5" />}
          accent="emerald"
          onClick={() => canAccess('crmSubscriptions') && onNavigateTab('crm_subscriptions')}
        />
        <StatCard
          label="مشتریان و کسب‌وکارهای ۳۶۰°"
          value={owners.length.toLocaleString('fa-IR')}
          hint={`${owners.filter((o) => o.planType !== 'free').length} اشتراک ویژه / VIP`}
          icon={<Users className="w-5 h-5" />}
          accent="indigo"
          onClick={() => canAccess('crmCustomers') && onNavigateTab('crm_owners')}
        />
        <StatCard
          label="وظایف باز و پیگیری‌ها"
          value={myTasks.length.toLocaleString('fa-IR')}
          hint={`${urgentTickets.length} تیکت باز · ${pendingCount} درخواست در انتظار`}
          icon={<ClipboardList className="w-5 h-5" />}
          accent="amber"
          onClick={() => canAccess('crmTasks') && onNavigateTab('crm_tasks')}
        />
      </div>

      {/* Funnel Chart + Today's Action Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5">
          <MiniBarChart
            title="قیف مراحل جذب و فروش (CRM Funnel)"
            subtitle="توزیع پرونده‌های فعلی در ۶ مرحله کلیدی پایپ‌لاین"
            data={funnelData}
            formatValue={(v) => `${v.toLocaleString('fa-IR')} پرونده`}
          />
        </div>

        {/* Today's Follow-ups & Alerts */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">اقدامات فوری و کارتابل امروز</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                پیگیری‌های سررسیدشده، سرنخ‌های تازه و تیکت‌های نیازمند پاسخ
              </p>
            </div>
            {canAccess('crmTasks') && (
              <button
                type="button"
                onClick={() => onNavigateTab('crm_tasks')}
                className="text-xs font-bold text-teal-700 hover:text-teal-900 inline-flex items-center gap-1"
              >
                <span>مدیریت همه وظایف</span>
                <ArrowUpLeft className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {/* Tasks Box */}
            <div className="space-y-2">
              <div className="font-bold text-slate-700 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                <span>وظایف باز ({myTasks.length})</span>
              </div>
              {myTasks.slice(0, 4).map((t) => (
                <div
                  key={t.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">{t.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {t.assigneeName} · {t.dueDate}
                    </div>
                  </div>
                  <StatusBadge tone={t.priority === 'high' ? 'rose' : 'amber'}>
                    {t.priority === 'high' ? 'فوری' : 'متوسط'}
                  </StatusBadge>
                </div>
              ))}
              {myTasks.length === 0 && (
                <p className="text-slate-400 p-3 bg-slate-50 rounded-xl">وظیفه بازی وجود ندارد.</p>
              )}
            </div>

            {/* Tickets & Expiring VIPs Box */}
            <div className="space-y-2">
              <div className="font-bold text-slate-700 flex items-center gap-1.5">
                <LifeBuoy className="w-3.5 h-3.5 text-sky-600" />
                <span>تیکت‌ها و تمدیدهای پیش‌رو</span>
              </div>
              {urgentTickets.slice(0, 2).map((tk) => (
                <div
                  key={tk.id}
                  onClick={() => canAccess('crmTickets') && onNavigateTab('crm_tickets')}
                  className="p-3 rounded-xl bg-sky-50/60 border border-sky-200 cursor-pointer hover:border-sky-400"
                >
                  <div className="font-bold text-slate-900 truncate">{tk.subject}</div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    تیکت #{tk.id} · {tk.priority === 'urgent' ? 'اولویت فوری' : 'در انتظار'}
                  </div>
                </div>
              ))}
              {expiringPlaces.slice(0, 2).map((pl) => (
                <div
                  key={pl.id}
                  className="p-3 rounded-xl bg-amber-50/60 border border-amber-200 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">{pl.title}</div>
                    <div className="text-[11px] text-amber-800 mt-0.5">
                      {pl.promotionExpiresAt || 'پکیج تبلیغاتی فعال'}
                    </div>
                  </div>
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom: Top Lead-Generating Places + Recent Activity Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Phone className="w-4 h-4 text-teal-700" />
              <span>کسب‌وکارهای با بیشترین سرنخ دریافتی (نمایشگر تعامل کاربران)</span>
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="p-2.5">مکان</th>
                  <th className="p-2.5">نوع</th>
                  <th className="p-2.5">تماس</th>
                  <th className="p-2.5">مسیریابی</th>
                  <th className="p-2.5">بازدید</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...places]
                  .sort(
                    (a, b) =>
                      (b.leadStats?.phoneClicks || 0) +
                      (b.leadStats?.mapClicks || 0) -
                      ((a.leadStats?.phoneClicks || 0) + (a.leadStats?.mapClicks || 0))
                  )
                  .slice(0, 5)
                  .map((p) => (
                    <tr key={p.id}>
                      <td className="p-2.5 font-bold text-slate-900">{p.title}</td>
                      <td className="p-2.5 text-slate-500">{getPlaceTypeMeta(p.placeType).shortLabel}</td>
                      <td className="p-2.5 tabular-nums font-bold text-emerald-700">
                        {p.leadStats?.phoneClicks || 0}
                      </td>
                      <td className="p-2.5 tabular-nums font-bold text-teal-700">
                        {p.leadStats?.mapClicks || 0}
                      </td>
                      <td className="p-2.5 tabular-nums text-slate-600">{p.viewsCount}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900">تایم‌لاین آخرین فعالیت‌های تیم CRM</h3>
          <div className="space-y-2.5 max-h-64 overflow-y-auto">
            {crmActivities.slice(0, 6).map((act) => (
              <div key={act.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-teal-800">{act.authorName}</span>
                  <span className="text-[10px] text-slate-400">{act.createdAt}</span>
                </div>
                <p className="text-slate-600 leading-relaxed">{act.content}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
