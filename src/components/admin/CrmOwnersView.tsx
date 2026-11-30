import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  CRM_ROLE_META,
  COMM_TYPE_META,
  calcProfileCompleteness,
  formatToman,
  isPromotionExpired,
  normalizePersian,
} from '../../utils/geoAndSearch';
import { StatusBadge, ToastBanner } from '../ui/Primitives';
import {
  AlertTriangle,
  Building2,
  ClipboardList,
  Clock,
  Eye,
  FileText,
  KeyRound,
  LifeBuoy,
  Link2,
  Lock,
  Megaphone,
  MessageSquareText,
  Navigation,
  Phone,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  Unlink,
} from 'lucide-react';

type CustomerSubTab =
  | 'overview'
  | 'branches'
  | 'plans'
  | 'comms'
  | 'tasks'
  | 'tickets'
  | 'ads'
  | 'timeline'
  | 'docs';

export const CrmOwnersView: React.FC = () => {
  const {
    owners,
    places,
    branches,
    orders,
    tickets,
    crmTasks,
    crmActivities,
    crmCommunications,
    adCampaigns,
    addOwner,
    updateOwner,
    assignPlaceToOwner,
    detachPlaceFromOwner,
    addCrmActivity,
    addCrmCommunication,
    addBranch,
    neighborhoods,
    activeCrmRole,
    navigateToPlace,
  } = useApp();

  const isSuperAdmin = activeCrmRole === 'super_admin';
  const isViewer = activeCrmRole === 'viewer';

  const [selectedOwnerId, setSelectedOwnerId] = useState<string>(owners[0]?.id || '');
  const [ownerSearch, setOwnerSearch] = useState('');
  const [subTab, setSubTab] = useState<CustomerSubTab>('overview');
  const [noteInput, setNoteInput] = useState('');
  const [noteType, setNoteType] = useState<'call' | 'meeting' | 'note'>('call');

  // New Owner Panel Provisioning State (Super Admin Only)
  const [newOwnerName, setNewOwnerName] = useState('');
  const [newOwnerPhone, setNewOwnerPhone] = useState('');
  const [newOwnerBrand, setNewOwnerBrand] = useState('');
  const [newAccessCode, setNewAccessCode] = useState('4580');
  const [newPlanType, setNewPlanType] = useState<'free' | 'featured' | 'vip'>('free');
  const [newLinkedPlaceIds, setNewLinkedPlaceIds] = useState<string[]>([]);

  // Connect Place to Selected Owner State
  const [placeToAssignId, setPlaceToAssignId] = useState<string>('');
  const [accessCodeDrafts, setAccessCodeDrafts] = useState<Record<string, string>>({});
  const [newDocName, setNewDocName] = useState('');
  const [newBranchTitle, setNewBranchTitle] = useState('');
  const [newBranchNeighborhoodId, setNewBranchNeighborhoodId] = useState(neighborhoods[0]?.id || 'salariyeh');
  const [newBranchAddress, setNewBranchAddress] = useState('');
  const [newBranchPhone, setNewBranchPhone] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  const filteredOwners = useMemo(() => {
    const q = normalizePersian(ownerSearch);
    if (!q) return owners;
    return owners.filter((o) =>
      normalizePersian(`${o.name} ${o.brandName || ''} ${o.phone}`).includes(q)
    );
  }, [owners, ownerSearch]);

  const selectedOwnerObj = owners.find((o) => o.id === selectedOwnerId) || filteredOwners[0] || owners[0];

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(''), 3500);
  };

  const toggleNewPlaceSelection = (placeId: string) => {
    setNewLinkedPlaceIds((prev) =>
      prev.includes(placeId) ? prev.filter((id) => id !== placeId) : [...prev, placeId]
    );
  };

  const handleAddOwnerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin || !newOwnerName.trim() || !newOwnerPhone.trim()) return;

    const created = addOwner({
      name: newOwnerName.trim(),
      phone: newOwnerPhone.trim(),
      brandName: newOwnerBrand.trim() || newOwnerName.trim(),
      verified: true,
      planType: newPlanType,
      portalEnabled: true,
      accessCode: newAccessCode.trim() || '1234',
      createdByAdmin: true,
    });

    newLinkedPlaceIds.forEach((pid) => assignPlaceToOwner(pid, created.id));

    setSelectedOwnerId(created.id);
    setNewOwnerName('');
    setNewOwnerPhone('');
    setNewOwnerBrand('');
    setNewAccessCode(String(Math.floor(1000 + Math.random() * 9000)));
    setNewPlanType('free');
    setNewLinkedPlaceIds([]);
    showFeedback(`پنل «${created.brandName}» ایجاد و به ${newLinkedPlaceIds.length} کسب‌وکار متصل شد.`);
  };

  const handleAddActivity = (targetId: string) => {
    if (isViewer || !noteInput.trim()) return;
    addCrmActivity({
      targetType: 'owner',
      targetId,
      authorName: CRM_ROLE_META[activeCrmRole].agentName,
      authorRole: activeCrmRole,
      type: noteType,
      content: noteInput.trim(),
    });
    addCrmCommunication({
      type: noteType === 'call' ? 'call' : noteType === 'meeting' ? 'meeting' : 'note',
      targetType: 'owner',
      targetId,
      targetName: selectedOwnerObj?.brandName || selectedOwnerObj?.name || '',
      contactInfo: selectedOwnerObj?.phone || '',
      subject: noteType === 'call' ? 'تماس ثبت‌شده در پرونده ۳۶۰°' : 'یادداشت پرونده مشتری',
      summary: noteInput.trim(),
      agentName: CRM_ROLE_META[activeCrmRole].agentName,
      direction: 'outbound',
    });
    setNoteInput('');
    showFeedback('گزارش در تایم‌لاین یکپارچه مشتری ثبت شد.');
  };

  const ownerPlaces = selectedOwnerObj ? places.filter((p) => p.ownerId === selectedOwnerObj.id) : [];
  const ownerBranches = selectedOwnerObj ? branches.filter((b) => b.ownerId === selectedOwnerObj.id) : [];
  const availablePlacesToLink = selectedOwnerObj
    ? places.filter((p) => p.ownerId !== selectedOwnerObj.id)
    : [];
  const ownerOrders = selectedOwnerObj ? orders.filter((o) => o.ownerId === selectedOwnerObj.id) : [];
  const ownerTickets = selectedOwnerObj ? tickets.filter((t) => t.ownerId === selectedOwnerObj.id) : [];
  const ownerTasks = selectedOwnerObj
    ? crmTasks.filter((t) => t.targetId === selectedOwnerObj.id)
    : [];
  const ownerComms = selectedOwnerObj
    ? crmCommunications.filter((c) => c.targetId === selectedOwnerObj.id)
    : [];
  const ownerAds = selectedOwnerObj
    ? adCampaigns.filter((a) => a.ownerId === selectedOwnerObj.id)
    : [];
  const ownerActivities = selectedOwnerObj
    ? crmActivities.filter((a) => a.targetId === selectedOwnerObj.id)
    : [];

  // Unified timeline
  const unifiedTimeline = selectedOwnerObj
    ? [
        ...ownerActivities.map((a) => ({
          id: a.id,
          kind: a.type,
          title: a.authorName,
          body: a.content,
          date: a.createdAt,
        })),
        ...ownerOrders.map((o) => ({
          id: o.id,
          kind: 'order',
          title: 'سفارش و پرداخت (دمو)',
          body: `${o.title} — ${formatToman(o.amountToman)}`,
          date: o.createdAt,
        })),
        ...ownerTickets.map((t) => ({
          id: t.id,
          kind: 'ticket',
          title: `تیکت #${t.id}`,
          body: t.subject,
          date: t.updatedAt,
        })),
      ]
    : [];

  return (
    <div className="space-y-4">
      {!isSuperAdmin && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            ایجاد پنل صاحب کسب‌وکار، تغییر وضعیت دسترسی پنل و اتصال یا قطع اتصال کسب‌وکار فقط توسط{' '}
            <strong>ادمین اصلی (مدیر کل سیستم)</strong> مجاز است.
          </span>
        </div>
      )}

      {feedbackMsg && <ToastBanner message={feedbackMsg} onDismiss={() => setFeedbackMsg('')} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Customer List + Provisioner */}
        <div className="lg:col-span-4 space-y-4">
          {isSuperAdmin && (
            <form
              onSubmit={handleAddOwnerSubmit}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-teal-700" />
                  <span>ایجاد پنل جدید توسط ادمین اصلی</span>
                </div>
                <StatusBadge tone="teal">Super Admin</StatusBadge>
              </div>

              <input
                type="text"
                required
                placeholder="نام مدیر مجموعه"
                value={newOwnerName}
                onChange={(e) => setNewOwnerName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              />

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="نام برند / کسب‌وکار"
                  value={newOwnerBrand}
                  onChange={(e) => setNewOwnerBrand(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
                <input
                  type="tel"
                  required
                  placeholder="0912..."
                  dir="ltr"
                  value={newOwnerPhone}
                  onChange={(e) => setNewOwnerPhone(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-left tabular-nums"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">کد دسترسی پنل:</label>
                  <input
                    type="text"
                    required
                    value={newAccessCode}
                    onChange={(e) => setNewAccessCode(e.target.value)}
                    dir="ltr"
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-left tabular-nums font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">پلن اولیه:</label>
                  <select
                    value={newPlanType}
                    onChange={(e) => setNewPlanType(e.target.value as 'free' | 'featured' | 'vip')}
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="free">رایگان</option>
                    <option value="featured">ویژه (Featured)</option>
                    <option value="vip">VIP سازمانی</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-600">
                  اتصال کسب‌وکارهای موجود ({newLinkedPlaceIds.length}):
                </div>
                <div className="max-h-28 overflow-y-auto border border-slate-200 rounded-xl p-2 bg-slate-50 space-y-1">
                  {places
                    .filter((p) => p.placeType !== 'landmark')
                    .map((p) => (
                      <label
                        key={p.id}
                        className="flex items-center justify-between gap-2 text-[11px] py-1 px-1.5 rounded hover:bg-white cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <input
                            type="checkbox"
                            checked={newLinkedPlaceIds.includes(p.id)}
                            onChange={() => toggleNewPlaceSelection(p.id)}
                            className="accent-teal-700"
                          />
                          <span className="truncate font-medium text-slate-800">{p.title}</span>
                        </span>
                      </label>
                    ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl"
              >
                ایجاد پنل و اتصال به کسب‌وکارها
              </button>
            </form>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-3 border-b border-slate-100">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
                <input
                  type="text"
                  placeholder="جستجوی مشتری یا برند..."
                  value={ownerSearch}
                  onChange={(e) => setOwnerSearch(e.target.value)}
                  className="w-full pr-9 pl-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
              {filteredOwners.map((o) => {
                const countPlaces = places.filter((p) => p.ownerId === o.id).length;
                const countBranches = branches.filter((b) => b.ownerId === o.id).length;
                const isDisabled = o.portalEnabled === false;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setSelectedOwnerId(o.id)}
                    className={`w-full p-4 text-right flex items-center justify-between transition-colors ${
                      selectedOwnerObj?.id === o.id ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <span className="truncate">{o.brandName || o.name}</span>
                        {isDisabled && <StatusBadge tone="rose">مسدود</StatusBadge>}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        {o.name} · {countPlaces} مکان · {countBranches} شعبه
                      </div>
                    </div>
                    <StatusBadge
                      tone={o.planType === 'vip' ? 'amber' : o.planType === 'featured' ? 'teal' : 'neutral'}
                    >
                      {o.planType.toUpperCase()}
                    </StatusBadge>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: 360° Customer Workspace */}
        {selectedOwnerObj && (
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5 text-xs">
            {/* Customer Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="text-[11px] font-bold text-teal-700">پرونده ۳۶۰ درجه مشتری / برند</div>
                <h2 className="text-xl font-black text-slate-900 mt-0.5">
                  {selectedOwnerObj.brandName || selectedOwnerObj.name}
                </h2>
                <div className="text-slate-500 mt-0.5">
                  مدیر: {selectedOwnerObj.name} · عضویت: {selectedOwnerObj.joinedAt} ·{' '}
                  <span dir="ltr" className="tabular-nums">
                    {selectedOwnerObj.phone}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextState = selectedOwnerObj.portalEnabled === false;
                      updateOwner(selectedOwnerObj.id, { portalEnabled: nextState });
                      showFeedback(nextState ? 'دسترسی پنل فعال شد.' : 'دسترسی پنل مسدود شد.');
                    }}
                    className={`px-3 py-1.5 rounded-xl font-bold border ${
                      selectedOwnerObj.portalEnabled === false
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    {selectedOwnerObj.portalEnabled === false ? 'پنل مسدود (فعال‌سازی)' : 'پنل فعال'}
                  </button>
                )}
                <select
                  disabled={!isSuperAdmin}
                  value={selectedOwnerObj.planType}
                  onChange={(e) =>
                    updateOwner(selectedOwnerObj.id, {
                      planType: e.target.value as 'free' | 'featured' | 'vip',
                    })
                  }
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 disabled:opacity-60"
                >
                  <option value="free">پکیج رایگان</option>
                  <option value="featured">پکیج ویژه (Featured)</option>
                  <option value="vip">پکیج سازمانی VIP</option>
                </select>
              </div>
            </div>

            {/* 9 Sub-Tabs inside 360° Customer Record */}
            <div className="flex flex-wrap gap-1.5 p-1.5 bg-slate-100 rounded-xl">
              {[
                { id: 'overview', label: 'نمای کلی', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
                { id: 'branches', label: `شعب و مکان‌ها (${ownerPlaces.length + ownerBranches.length})`, icon: <Building2 className="w-3.5 h-3.5" /> },
                { id: 'plans', label: `پلن‌ها و فاکتور (${ownerOrders.length})`, icon: <Receipt className="w-3.5 h-3.5" /> },
                { id: 'comms', label: `ارتباطات (${ownerComms.length})`, icon: <MessageSquareText className="w-3.5 h-3.5" /> },
                { id: 'tasks', label: `وظایف (${ownerTasks.length})`, icon: <ClipboardList className="w-3.5 h-3.5" /> },
                { id: 'tickets', label: `تیکت‌ها (${ownerTickets.length})`, icon: <LifeBuoy className="w-3.5 h-3.5" /> },
                { id: 'ads', label: `کمپین‌ها (${ownerAds.length})`, icon: <Megaphone className="w-3.5 h-3.5" /> },
                { id: 'timeline', label: 'تایم‌لاین یکپارچه', icon: <Clock className="w-3.5 h-3.5" /> },
                { id: 'docs', label: 'مدارک و فایل‌ها', icon: <FileText className="w-3.5 h-3.5" /> },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id as CustomerSubTab)}
                  className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 transition-colors ${
                    subTab === t.id ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            {/* Sub-tab 1: Overview */}
            {subTab === 'overview' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">کسب‌وکار متصل</div>
                    <div className="text-xl font-black text-slate-900 tabular-nums mt-1">{ownerPlaces.length}</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">شعب ثبت‌شده</div>
                    <div className="text-xl font-black text-slate-900 tabular-nums mt-1">{ownerBranches.length}</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">کل ارزش سفارش‌ها</div>
                    <div className="text-sm font-black text-teal-700 tabular-nums mt-1.5">
                      {formatToman(ownerOrders.reduce((s, o) => s + o.amountToman, 0))}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">تیکت‌های باز</div>
                    <div className="text-xl font-black text-amber-600 tabular-nums mt-1">
                      {ownerTickets.filter((t) => t.status !== 'closed').length}
                    </div>
                  </div>
                </div>

                {/* Access Code Control */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-teal-700" />
                    <div>
                      <div className="font-bold text-slate-800">کد دسترسی ورود به پنل صاحب کسب‌وکار</div>
                      <div className="text-[11px] text-slate-500">
                        صاحب کسب‌وکار با شماره موبایل و این کد وارد پنل اختصاصی خود می‌شود.
                      </div>
                    </div>
                  </div>
                  {isSuperAdmin ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        value={accessCodeDrafts[selectedOwnerObj.id] ?? (selectedOwnerObj.accessCode || '1234')}
                        onChange={(e) =>
                          setAccessCodeDrafts((prev) => ({
                            ...prev,
                            [selectedOwnerObj.id]: e.target.value,
                          }))
                        }
                        className="w-24 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-center font-bold tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const nextCode = (
                            accessCodeDrafts[selectedOwnerObj.id] ??
                            selectedOwnerObj.accessCode ??
                            '1234'
                          ).trim();
                          if (!nextCode) return;
                          updateOwner(selectedOwnerObj.id, { accessCode: nextCode });
                          showFeedback('کد دسترسی جدید ذخیره شد.');
                        }}
                        className="px-3 py-1.5 bg-slate-900 text-white font-semibold rounded-lg"
                      >
                        ثبت کد
                      </button>
                    </div>
                  ) : (
                    <span className="font-bold text-slate-500">محفوظ برای ادمین اصلی</span>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-bold text-slate-800">یادداشت مدیریتی پرونده:</div>
                  <p className="text-slate-600 leading-relaxed">
                    {selectedOwnerObj.notes || 'یادداشت ثابتی ثبت نشده است.'}
                  </p>
                </div>
              </div>
            )}

            {/* Sub-tab 2: Businesses & Branches */}
            {subTab === 'branches' && (
              <div className="space-y-4">
                <div className="font-bold text-slate-900">مکان‌های متصل در دایرکتوری ({ownerPlaces.length})</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {ownerPlaces.map((place) => {
                    const completeness = calcProfileCompleteness(place);
                    const expired = isPromotionExpired(place);
                    return (
                      <div key={place.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-slate-900">{place.title}</div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-3 mt-0.5 tabular-nums">
                              <span className="inline-flex items-center gap-1">
                                <Phone className="w-3 h-3 text-emerald-600" />
                                {place.leadStats?.phoneClicks || 0}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Navigation className="w-3 h-3 text-teal-600" />
                                {place.leadStats?.mapClicks || 0}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => navigateToPlace(place.id)}
                              className="p-1.5 text-teal-700 hover:bg-teal-50 rounded"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  detachPlaceFromOwner(place.id);
                                  showFeedback(`اتصال «${place.title}» قطع شد.`);
                                }}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                              >
                                <Unlink className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-[10px] pt-1 border-t border-slate-200/70">
                          <span className={completeness.score >= 85 ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                            تکمیل پروفایل: {completeness.score}٪
                          </span>
                          {expired ? (
                            <span className="text-rose-700 font-bold inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" /> منقضی
                            </span>
                          ) : place.isPromoted ? (
                            <StatusBadge tone="amber">تبلیغ فعال</StatusBadge>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {isSuperAdmin && availablePlacesToLink.length > 0 && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={placeToAssignId}
                      onChange={(e) => setPlaceToAssignId(e.target.value)}
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <option value="">اتصال یک کسب‌وکار دیگر به این پنل...</option>
                      {availablePlacesToLink.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title} ({p.neighborhood})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!placeToAssignId}
                      onClick={() => {
                        if (!placeToAssignId) return;
                        assignPlaceToOwner(placeToAssignId, selectedOwnerObj.id);
                        setPlaceToAssignId('');
                        showFeedback('کسب‌وکار به پنل متصل شد.');
                      }}
                      className="px-4 py-2 bg-teal-700 text-white font-bold rounded-xl disabled:opacity-40 inline-flex items-center gap-1.5"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>اتصال کسب‌وکار</span>
                    </button>
                  </div>
                )}

                {/* Registered Branches */}
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <div className="font-bold text-slate-900">شعب ثبت‌شده در ساختار برند ({ownerBranches.length})</div>
                  {ownerBranches.map((br) => (
                    <div key={br.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900">{br.title}</div>
                        <div className="text-[11px] text-slate-500">
                          مدیر شعبه: {br.managerName} · {br.neighborhood} · {br.address}
                        </div>
                      </div>
                      <StatusBadge tone={br.status === 'active' ? 'emerald' : 'amber'}>
                        {br.status === 'active' ? 'فعال' : 'در انتظار بررسی'}
                      </StatusBadge>
                    </div>
                  ))}
                  {!isViewer && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input
                        type="text"
                        placeholder="نام شعبه جدید..."
                        value={newBranchTitle}
                        onChange={(e) => setNewBranchTitle(e.target.value)}
                        className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg"
                      />
                      <select
                        value={newBranchNeighborhoodId}
                        onChange={(e) => setNewBranchNeighborhoodId(e.target.value)}
                        className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg"
                      >
                        {neighborhoods.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder="آدرس و تلفن شعبه"
                        value={newBranchAddress}
                        onChange={(e) => {
                          setNewBranchAddress(e.target.value);
                          setNewBranchPhone(selectedOwnerObj.phone);
                        }}
                        className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newBranchTitle.trim()) return;
                          addBranch({
                            ownerId: selectedOwnerObj.id,
                            title: newBranchTitle.trim(),
                            managerName: selectedOwnerObj.name,
                            phone: newBranchPhone || selectedOwnerObj.phone,
                            neighborhoodId: newBranchNeighborhoodId,
                            neighborhood: '',
                            address: newBranchAddress.trim() || 'قم',
                            workingHoursLabel: '۰۹:۰۰ تا ۲۲:۰۰',
                            status: 'active',
                          });
                          setNewBranchTitle('');
                          setNewBranchAddress('');
                          showFeedback('شعبه جدید ثبت شد.');
                        }}
                        className="px-3 py-1.5 bg-teal-700 text-white font-bold rounded-lg inline-flex items-center justify-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>افزودن شعبه</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Sub-tab 3: Plans & Invoices */}
            {subTab === 'plans' && (
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-900">
                      پلن فعلی: {selectedOwnerObj.planType === 'vip' ? 'VIP سازمانی' : selectedOwnerObj.planType === 'featured' ? 'ویژه' : 'پایه رایگان'}
                    </div>
                    <div className="text-[11px] text-slate-600">{selectedOwnerObj.planExpiresAt || 'بدون تاریخ انقضا'}</div>
                  </div>
                </div>
                {ownerOrders.map((ord) => (
                  <div key={ord.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900">{ord.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {ord.createdAt} · {ord.expiresAt}
                      </div>
                    </div>
                    <span className="font-black text-teal-800 tabular-nums">{formatToman(ord.amountToman)}</span>
                  </div>
                ))}
                {ownerOrders.length === 0 && <p className="text-slate-500">سفارشی ثبت نشده است.</p>}
              </div>
            )}

            {/* Sub-tab 4: Communications */}
            {subTab === 'comms' && (
              <div className="space-y-4">
                {!isViewer && (
                  <div className="flex gap-2">
                    <select
                      value={noteType}
                      onChange={(e) => setNoteType(e.target.value as 'call' | 'meeting' | 'note')}
                      className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <option value="call">تماس</option>
                      <option value="meeting">جلسه</option>
                      <option value="note">یادداشت</option>
                    </select>
                    <input
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="ثبت یادداشت یا گزارش تماس جدید..."
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddActivity(selectedOwnerObj.id)}
                      className="px-4 py-2 bg-teal-700 text-white font-bold rounded-xl"
                    >
                      ثبت
                    </button>
                  </div>
                )}
                <div className="space-y-2">
                  {ownerComms.map((c) => (
                    <div key={c.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <div className="flex justify-between font-bold">
                        <span>{c.subject}</span>
                        <span className="text-[10px] text-slate-400">{COMM_TYPE_META[c.type].label} · {c.createdAt}</span>
                      </div>
                      <p className="text-slate-600">{c.summary}</p>
                    </div>
                  ))}
                  {ownerComms.length === 0 && <p className="text-slate-500">ارتباطی ثبت نشده است.</p>}
                </div>
              </div>
            )}

            {/* Sub-tab 5: Tasks */}
            {subTab === 'tasks' && (
              <div className="space-y-2">
                {ownerTasks.map((t) => (
                  <div key={t.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div>
                      <div className={`font-bold ${t.completed ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                        {t.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        مسئول: {t.assigneeName} · سررسید: {t.dueDate}
                      </div>
                    </div>
                    <StatusBadge tone={t.completed ? 'emerald' : 'amber'}>
                      {t.completed ? 'تکمیل‌شده' : 'باز'}
                    </StatusBadge>
                  </div>
                ))}
                {ownerTasks.length === 0 && <p className="text-slate-500">وظیفه‌ای متصل به این مشتری نیست.</p>}
              </div>
            )}

            {/* Sub-tab 6: Tickets */}
            {subTab === 'tickets' && (
              <div className="space-y-2">
                {ownerTickets.map((t) => (
                  <div key={t.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900">#{t.id} · {t.subject}</div>
                      <div className="text-[11px] text-slate-500">{t.updatedAt}</div>
                    </div>
                    <StatusBadge tone={t.status === 'answered' ? 'emerald' : 'sky'}>{t.status}</StatusBadge>
                  </div>
                ))}
                {ownerTickets.length === 0 && <p className="text-slate-500">تیکتی ثبت نشده است.</p>}
              </div>
            )}

            {/* Sub-tab 7: Ad Campaigns */}
            {subTab === 'ads' && (
              <div className="space-y-2">
                {ownerAds.map((c) => (
                  <div key={c.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900">{c.title}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {c.impressions} نمایش · {c.clicks} کلیک · پایان: {c.endDate}
                      </div>
                    </div>
                    <StatusBadge tone={c.status === 'active' ? 'emerald' : 'amber'}>{c.status}</StatusBadge>
                  </div>
                ))}
                {ownerAds.length === 0 && <p className="text-slate-500">کمپین تبلیغاتی فعالی ندارد.</p>}
              </div>
            )}

            {/* Sub-tab 8: Unified Timeline */}
            {subTab === 'timeline' && (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {unifiedTimeline.map((item) => (
                  <div key={item.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="flex justify-between font-bold text-teal-800">
                      <span>{item.title}</span>
                      <span className="text-[10px] text-slate-400">{item.date}</span>
                    </div>
                    <p className="text-slate-700 mt-1">{item.body}</p>
                  </div>
                ))}
                {unifiedTimeline.length === 0 && <p className="text-slate-500">رویدادی ثبت نشده است.</p>}
              </div>
            )}

            {/* Sub-tab 9: Docs & Attachments */}
            {subTab === 'docs' && (
              <div className="space-y-3">
                {!isViewer && (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="نام فایل یا مدرک (مثال: پروانه_کسب_۱۴۰۵.pdf)..."
                      value={newDocName}
                      onChange={(e) => setNewDocName(e.target.value)}
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newDocName.trim()) return;
                        const nextDocs = [
                          ...(selectedOwnerObj.attachments || []),
                          {
                            id: `doc-${Date.now()}`,
                            name: newDocName.trim(),
                            type: 'مدرک احراز',
                            uploadedAt: 'امروز',
                          },
                        ];
                        updateOwner(selectedOwnerObj.id, { attachments: nextDocs });
                        setNewDocName('');
                        showFeedback('سند به پرونده مشتری پیوست شد (شبیه‌سازی).');
                      }}
                      className="px-4 py-2 bg-teal-700 text-white font-bold rounded-xl"
                    >
                      افزودن مدرک
                    </button>
                  </div>
                )}
                {(selectedOwnerObj.attachments || []).map((doc) => (
                  <div key={doc.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-2 font-bold text-slate-800">
                      <FileText className="w-4 h-4 text-teal-700" />
                      <span>{doc.name}</span>
                    </div>
                    <span className="text-[11px] text-slate-500">{doc.uploadedAt}</span>
                  </div>
                ))}
                {(selectedOwnerObj.attachments || []).length === 0 && (
                  <p className="text-slate-500">هنوز مدرکی در پرونده بارگذاری نشده است.</p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
