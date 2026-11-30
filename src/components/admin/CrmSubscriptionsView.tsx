import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { formatToman } from '../../utils/geoAndSearch';
import { StatCard, StatusBadge, ToastBanner } from '../ui/Primitives';
import { Crown, Receipt, RefreshCw, ShieldCheck, Users } from 'lucide-react';

export const CrmSubscriptionsView: React.FC = () => {
  const { owners, orders, purchaseOwnerPlan, updateOwner, activeCrmRole } = useApp();
  const isViewer = activeCrmRole === 'viewer';
  const [planFilter, setPlanFilter] = useState<'all' | 'free' | 'featured' | 'vip'>('all');
  const [notice, setNotice] = useState('');

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 4000);
  };

  const vipCount = owners.filter((o) => o.planType === 'vip').length;
  const featuredCount = owners.filter((o) => o.planType === 'featured').length;
  const planOrders = orders.filter((o) => o.kind === 'plan');
  const planRevenue = planOrders.reduce((s, o) => s + o.amountToman, 0);

  const filteredOwners = owners.filter((o) => (planFilter === 'all' ? true : o.planType === planFilter));

  const handleRenew = (ownerId: string, planType: 'featured' | 'vip', months: 1 | 3 | 12) => {
    if (isViewer) return;
    const base = planType === 'vip' ? 1850000 : 950000;
    const mult = months === 3 ? 0.85 : months === 12 ? 0.7 : 1;
    const total = Math.round(base * months * mult);
    purchaseOwnerPlan(ownerId, planType, months, total);
    showToast(`اشتراک ${planType === 'vip' ? 'VIP' : 'ویژه'} برای ${months} ماه تمدید/فعال شد (شبیه‌سازی فاکتور).`);
  };

  return (
    <div className="space-y-6">
      {notice && <ToastBanner message={notice} onDismiss={() => setNotice('')} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="کل درآمد اشتراک‌ها (دمو)"
          value={formatToman(planRevenue)}
          hint={`${planOrders.length} فاکتور صادرشده`}
          icon={<Receipt className="w-5 h-5" />}
          accent="teal"
        />
        <StatCard
          label="مشتریان سازمانی VIP"
          value={vipCount.toLocaleString('fa-IR')}
          hint="بالاترین سطح دیده‌شدن"
          icon={<Crown className="w-5 h-5" />}
          accent="amber"
        />
        <StatCard
          label="مشتریان پلن ویژه"
          value={featuredCount.toLocaleString('fa-IR')}
          hint="پکیج Featured"
          icon={<ShieldCheck className="w-5 h-5" />}
          accent="indigo"
        />
        <StatCard
          label="مشتریان پلن پایه (رایگان)"
          value={(owners.length - vipCount - featuredCount).toLocaleString('fa-IR')}
          hint="ظرفیت ارتقا به پکیج"
          icon={<Users className="w-5 h-5" />}
          accent="slate"
        />
      </div>

      {/* Plan Filter & Active Customers */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-extrabold text-slate-900">وضعیت اشتراک صاحبان کسب‌وکار</h3>
          <div className="flex gap-1.5">
            {[
              { id: 'all', label: 'همه' },
              { id: 'vip', label: 'VIP' },
              { id: 'featured', label: 'ویژه' },
              { id: 'free', label: 'رایگان' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPlanFilter(item.id as 'all' | 'free' | 'featured' | 'vip')}
                className={`px-3 py-1.5 rounded-lg font-bold ${
                  planFilter === item.id ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="p-3">کسب‌وکار / مالک</th>
                <th className="p-3">پلن فعلی</th>
                <th className="p-3">اعتبار زمانی</th>
                <th className="p-3 text-center">مدیریت و تمدید</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOwners.map((o) => (
                <tr key={o.id}>
                  <td className="p-3">
                    <div className="font-bold text-slate-900">{o.brandName || o.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {o.name} · <span dir="ltr">{o.phone}</span>
                    </div>
                  </td>
                  <td className="p-3">
                    <StatusBadge
                      tone={o.planType === 'vip' ? 'amber' : o.planType === 'featured' ? 'teal' : 'neutral'}
                    >
                      {o.planType === 'vip'
                        ? 'VIP سازمانی'
                        : o.planType === 'featured'
                        ? 'ویژه (Featured)'
                        : 'پایه رایگان'}
                    </StatusBadge>
                  </td>
                  <td className="p-3 text-slate-600">{o.planExpiresAt || 'نامحدود / رایگان'}</td>
                  <td className="p-3">
                    {!isViewer && (
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleRenew(o.id, 'featured', 3)}
                          className="px-2.5 py-1 bg-teal-50 text-teal-800 hover:bg-teal-100 rounded-lg font-bold inline-flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>تمدید ۳ ماهه ویژه</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRenew(o.id, 'vip', 3)}
                          className="px-2.5 py-1 bg-amber-50 text-amber-800 hover:bg-amber-100 rounded-lg font-bold"
                        >
                          ارتقا / تمدید VIP
                        </button>
                        {o.planType !== 'free' && (
                          <button
                            type="button"
                            onClick={() => {
                              updateOwner(o.id, { planType: 'free', planExpiresAt: undefined });
                              showToast(`اشتراک «${o.brandName || o.name}» به پلن پایه برگشت داده شد.`);
                            }}
                            className="px-2 py-1 bg-slate-100 text-slate-600 rounded-lg"
                          >
                            بازگشت به رایگان
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invoices / Orders Ledger */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs">
        <h3 className="text-sm font-extrabold text-slate-900">دفتر فاکتورها و تراکنش‌های ثبت‌شده ({orders.length})</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-right">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="p-3">شناسه</th>
                <th className="p-3">شرح سفارش</th>
                <th className="p-3">مشتری</th>
                <th className="p-3">مبلغ</th>
                <th className="p-3">اعتبار</th>
                <th className="p-3">وضعیت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((ord) => {
                const owner = owners.find((o) => o.id === ord.ownerId);
                return (
                  <tr key={ord.id}>
                    <td className="p-3 font-mono text-[11px] text-slate-500" dir="ltr">
                      {ord.id}
                    </td>
                    <td className="p-3 font-bold text-slate-900">{ord.title}</td>
                    <td className="p-3 text-slate-600">{owner?.brandName || owner?.name || '—'}</td>
                    <td className="p-3 font-bold text-teal-800 tabular-nums">{formatToman(ord.amountToman)}</td>
                    <td className="p-3 text-slate-500">{ord.expiresAt}</td>
                    <td className="p-3">
                      <StatusBadge tone={ord.status === 'paid' ? 'emerald' : 'amber'}>
                        {ord.status === 'paid' ? 'تسویه‌شده (نمونه)' : 'در انتظار'}
                      </StatusBadge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
