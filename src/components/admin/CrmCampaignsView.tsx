import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { AdSlotType } from '../../types';
import { formatToman } from '../../utils/geoAndSearch';
import { Modal, StatCard, StatusBadge, ToastBanner } from '../ui/Primitives';
import { Eye, Megaphone, MousePointerClick, Pause, Play, Plus, RefreshCw } from 'lucide-react';

const SLOT_LABELS: Record<AdSlotType, string> = {
  map_pin_vip: 'پین طلایی نقشه و ردیف اول جستجو',
  homepage_featured: 'جایگاه ویژه صفحه نخست',
  category_top: 'پیشنهاد اول دسته‌بندی و محله',
};

export const CrmCampaignsView: React.FC = () => {
  const {
    adCampaigns,
    places,
    owners,
    addAdCampaign,
    toggleAdCampaignStatus,
    renewAdCampaign,
    activeCrmRole,
  } = useApp();

  const isViewer = activeCrmRole === 'viewer';
  const [modalOpen, setModalOpen] = useState(false);
  const [notice, setNotice] = useState('');

  const [title, setTitle] = useState('');
  const [placeId, setPlaceId] = useState(places[0]?.id || '');
  const [slotType, setSlotType] = useState<AdSlotType>('homepage_featured');
  const [budgetToman, setBudgetToman] = useState(2400000);
  const [endDate, setEndDate] = useState('۱۴۰۵/۰۲/۰۱');

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 4000);
  };

  const totalImpressions = adCampaigns.reduce((s, c) => s + c.impressions, 0);
  const totalClicks = adCampaigns.reduce((s, c) => s + c.clicks, 0);
  const avgCtr = totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100).toFixed(1) : '0';
  const activeBudget = adCampaigns
    .filter((c) => c.status === 'active')
    .reduce((s, c) => s + c.budgetToman, 0);

  const handleCreateCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewer || !title.trim() || !placeId) return;
    const pObj = places.find((p) => p.id === placeId);
    addAdCampaign({
      title: title.trim(),
      placeId,
      ownerId: pObj?.ownerId || owners[0]?.id || 'owner-1',
      slotType,
      status: 'active',
      startDate: 'امروز',
      endDate: endDate.trim() || '۳۰ روزه',
      budgetToman,
    });
    setTitle('');
    setModalOpen(false);
    showToast('کمپین تبلیغاتی جدید ایجاد و جایگاه مکان فعال شد.');
  };

  return (
    <div className="space-y-6">
      {notice && <ToastBanner message={notice} onDismiss={() => setNotice('')} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="کمپین‌های فعال"
          value={adCampaigns.filter((c) => c.status === 'active').length.toLocaleString('fa-IR')}
          hint={`از مجموع ${adCampaigns.length} کمپین`}
          icon={<Megaphone className="w-5 h-5" />}
          accent="teal"
        />
        <StatCard
          label="مجموع نمایش (Impressions)"
          value={totalImpressions.toLocaleString('fa-IR')}
          hint="داده‌های نمایشی پیش‌نمایش"
          icon={<Eye className="w-5 h-5" />}
          accent="indigo"
        />
        <StatCard
          label="کلیک و نرخ کلیک (CTR)"
          value={`${totalClicks.toLocaleString('fa-IR')} (${avgCtr}٪)`}
          hint="میانگین تعامل جایگاه‌ها"
          icon={<MousePointerClick className="w-5 h-5" />}
          accent="emerald"
        />
        <StatCard
          label="ارزش کمپین‌های فعال"
          value={formatToman(activeBudget)}
          icon={<Megaphone className="w-5 h-5" />}
          accent="amber"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">فهرست کمپین‌ها و جایگاه‌های تبلیغاتی</h3>
            <p className="text-slate-500 mt-0.5">
              کنترل نمایش بنری، پین طلایی نقشه و پیشنهاد اول دسته‌بندی‌ها
            </p>
          </div>
          {!isViewer && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>ایجاد کمپین جدید</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="p-3">عنوان کمپین و مکان</th>
                <th className="p-3">جایگاه</th>
                <th className="p-3">نمایش / کلیک (CTR)</th>
                <th className="p-3">بودجه و پایان</th>
                <th className="p-3">وضعیت</th>
                <th className="p-3 text-center">کنترل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {adCampaigns.map((camp) => {
                const place = places.find((p) => p.id === camp.placeId);
                const ctr = camp.impressions > 0 ? ((camp.clicks / camp.impressions) * 100).toFixed(1) : '0';
                return (
                  <tr key={camp.id}>
                    <td className="p-3">
                      <div className="font-bold text-slate-900">{camp.title}</div>
                      <div className="text-[11px] text-slate-500">{place?.title || camp.placeId}</div>
                    </td>
                    <td className="p-3 text-slate-700 font-semibold">{SLOT_LABELS[camp.slotType]}</td>
                    <td className="p-3 tabular-nums">
                      <span className="font-bold text-slate-900">{camp.impressions.toLocaleString('fa-IR')}</span>{' '}
                      نمایش · <span className="font-bold text-teal-700">{camp.clicks.toLocaleString('fa-IR')}</span>{' '}
                      کلیک ({ctr}٪)
                    </td>
                    <td className="p-3 tabular-nums">
                      <div className="font-bold text-slate-900">{formatToman(camp.budgetToman)}</div>
                      <div className="text-[11px] text-slate-500">پایان: {camp.endDate}</div>
                    </td>
                    <td className="p-3">
                      <StatusBadge
                        tone={camp.status === 'active' ? 'emerald' : camp.status === 'paused' ? 'amber' : 'neutral'}
                      >
                        {camp.status === 'active' ? 'فعال' : camp.status === 'paused' ? 'متوقف' : 'پایان‌یافته'}
                      </StatusBadge>
                    </td>
                    <td className="p-3">
                      {!isViewer && (
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              toggleAdCampaignStatus(camp.id);
                              showToast('وضعیت نمایش کمپین به‌روزرسانی شد.');
                            }}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg"
                            title={camp.status === 'active' ? 'توقف موقت' : 'فعال‌سازی'}
                          >
                            {camp.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              renewAdCampaign(camp.id);
                              showToast('کمپین برای ۳۰ روز آینده تمدید شد.');
                            }}
                            className="px-2.5 py-1 bg-teal-50 text-teal-800 hover:bg-teal-100 rounded-lg font-bold inline-flex items-center gap-1"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>تمدید ۳۰ روزه</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="ایجاد کمپین تبلیغاتی جدید">
        <form onSubmit={handleCreateCampaign} className="space-y-3 text-xs">
          <input
            type="text"
            required
            placeholder="عنوان کمپین..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          />
          <select
            value={placeId}
            onChange={(e) => setPlaceId(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          >
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.neighborhood})
              </option>
            ))}
          </select>
          <select
            value={slotType}
            onChange={(e) => setSlotType(e.target.value as AdSlotType)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          >
            {(Object.keys(SLOT_LABELS) as AdSlotType[]).map((s) => (
              <option key={s} value={s}>
                {SLOT_LABELS[s]}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              value={budgetToman}
              onChange={(e) => setBudgetToman(Number(e.target.value) || 0)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl tabular-nums"
            />
            <input
              type="text"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 bg-slate-100 rounded-xl">
              انصراف
            </button>
            <button type="submit" className="px-5 py-2 bg-teal-700 text-white font-bold rounded-xl">
              ثبت و فعال‌سازی کمپین
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
