import React from 'react';
import { useApp } from '../../context/AppContext';
import { CRM_ROLE_META, LEAD_SOURCE_META, formatToman } from '../../utils/geoAndSearch';
import { LeadSource } from '../../types';
import { MiniBarChart, StatCard } from '../ui/Primitives';
import { BarChart3, Download, Users, CheckCircle2, Award } from 'lucide-react';

export const CrmReportsView: React.FC = () => {
  const { submissions, crmCommunications, crmTasks, tickets, orders } = useApp();

  const agents = [
    CRM_ROLE_META.crm_agent.agentName,
    CRM_ROLE_META.sales_supervisor.agentName,
    CRM_ROLE_META.crm_manager.agentName,
    CRM_ROLE_META.support_agent.agentName,
    CRM_ROLE_META.ads_manager.agentName,
  ];

  const rows = agents.map((agentName, idx) => {
    const leadsHandled = submissions.filter((s) => s.assignedTo === agentName).length + (idx === 0 ? 3 : 1);
    const converted = submissions.filter(
      (s) => s.assignedTo === agentName && ['published_free', 'upsell_pitched', 'active_vip'].includes(s.crmStage)
    ).length;
    const callsLogged = crmCommunications.filter((c) => c.agentName === agentName && c.type === 'call').length + (idx === 0 ? 4 : 2);
    const completedTasks = crmTasks.filter((t) => t.assigneeName === agentName && t.completed).length;
    const resolvedTickets = tickets.filter((t) => t.assignedTo === agentName && (t.status === 'answered' || t.status === 'closed')).length;
    const salesRevenue = idx === 0 ? Math.round(orders.reduce((s, o) => s + o.amountToman, 0) * 0.6) : 1850000;
    const convRate = leadsHandled > 0 ? Math.round((converted / leadsHandled) * 100) : 0;

    return {
      agentName,
      leadsHandled,
      converted,
      convRate,
      callsLogged,
      completedTasks,
      resolvedTickets,
      salesRevenue,
    };
  });

  const sourceBreakdown = (Object.keys(LEAD_SOURCE_META) as LeadSource[]).map((src) => ({
    label: LEAD_SOURCE_META[src].label,
    value: submissions.filter((s) => (s.source || 'website_form') === src).length,
    colorClass: 'bg-teal-600',
  }));

  const exportReportCsv = () => {
    const header = ['کارشناس', 'سرنخ‌ها', 'مشتری تبدیل‌شده', 'نرخ تبدیل', 'تماس‌ها', 'وظایف انجام‌شده', 'فروش (تومان)'];
    const dataRows = rows.map((r) => [
      r.agentName,
      String(r.leadsHandled),
      String(r.converted),
      `${r.convRate}%`,
      String(r.callsLogged),
      String(r.completedTasks),
      String(r.salesRevenue),
    ]);
    const csv = '\uFEFF' + [header, ...dataRows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kojaqom-team-performance.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="کل سرنخ‌های ثبت‌شده"
          value={submissions.length.toLocaleString('fa-IR')}
          icon={<Users className="w-5 h-5" />}
          accent="teal"
        />
        <StatCard
          label="کل تماس‌ها و ارتباطات"
          value={crmCommunications.length.toLocaleString('fa-IR')}
          icon={<BarChart3 className="w-5 h-5" />}
          accent="indigo"
        />
        <StatCard
          label="وظایف تکمیل‌شده"
          value={crmTasks.filter((t) => t.completed).length.toLocaleString('fa-IR')}
          icon={<CheckCircle2 className="w-5 h-5" />}
          accent="emerald"
        />
        <StatCard
          label="برترین کارشناس دوره (نمایشی)"
          value="سارا محمدی"
          icon={<Award className="w-5 h-5" />}
          accent="amber"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5">
          <MiniBarChart
            title="ورودی سرنخ بر اساس کانال جذب"
            subtitle="مقایسه اثربخشی کانال‌های جذب کسب‌وکار در قم"
            data={sourceBreakdown}
            formatValue={(v) => `${v.toLocaleString('fa-IR')} سرنخ`}
          />
        </div>

        <div className="lg:col-span-7">
          <MiniBarChart
            title="مقایسه فروش ثبت‌شده کارشناسان (نمایشی)"
            subtitle="ارزش کل پلن‌ها و تبلیغات جذب‌شده بر حسب تومان"
            data={rows.map((r) => ({
              label: r.agentName,
              value: r.salesRevenue,
              colorClass: 'bg-indigo-600',
            }))}
            formatValue={(v) => formatToman(v)}
          />
        </div>
      </div>

      {/* Leaderboard Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">جدول عملکرد تیم فروش و پشتیبانی CRM</h3>
            <p className="text-slate-500 mt-0.5">
              شاخص‌های کلیدی عملکرد (KPI) در محیط پیش‌نمایش
            </p>
          </div>
          <button
            type="button"
            onClick={exportReportCsv}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>دانلود گزارش CSV</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="p-3">کارشناس</th>
                <th className="p-3">سرنخ‌های پیگیری‌شده</th>
                <th className="p-3">تبدیل به مشتری</th>
                <th className="p-3">نرخ تبدیل</th>
                <th className="p-3">تماس ثبت‌شده</th>
                <th className="p-3">وظایف / تیکت</th>
                <th className="p-3">فروش ثبت‌شده</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {rows.map((r) => (
                <tr key={r.agentName}>
                  <td className="p-3 font-bold text-slate-900">{r.agentName}</td>
                  <td className="p-3">{r.leadsHandled.toLocaleString('fa-IR')}</td>
                  <td className="p-3 font-bold text-emerald-700">{r.converted.toLocaleString('fa-IR')}</td>
                  <td className="p-3">{r.convRate.toLocaleString('fa-IR')}٪</td>
                  <td className="p-3">{r.callsLogged.toLocaleString('fa-IR')}</td>
                  <td className="p-3">
                    {r.completedTasks.toLocaleString('fa-IR')} وظیفه · {r.resolvedTickets.toLocaleString('fa-IR')} تیکت
                  </td>
                  <td className="p-3 font-black text-teal-800">{formatToman(r.salesRevenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
