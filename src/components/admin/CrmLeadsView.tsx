import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { BusinessClaimSubmission, CrmStage, LeadSource, PlaceType } from '../../types';
import {
  CRM_ROLE_META,
  CRM_STAGE_META,
  LEAD_SOURCE_META,
  findDuplicateSubmission,
  formatToman,
  normalizePersian,
} from '../../utils/geoAndSearch';
import { EmptyState, Modal, StatusBadge, ToastBanner } from '../ui/Primitives';
import {
  AlertTriangle,
  Download,
  Phone,
  Plus,
  Search,
  UserCheck,
  UserPlus,
  Upload,
  CheckCircle2,
  ClipboardPlus,
} from 'lucide-react';

export const CrmLeadsView: React.FC = () => {
  const {
    submissions,
    categories,
    neighborhoods,
    addSubmission,
    updateSubmissionCrm,
    updateSubmissionStatus,
    addCrmCommunication,
    addCrmTask,
    activeCrmRole,
  } = useApp();

  const isViewer = activeCrmRole === 'viewer';

  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | CrmStage>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | LeadSource>('all');
  const [agentFilter, setAgentFilter] = useState<string>('all');
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [notice, setNotice] = useState('');

  // Quick call log modal
  const [callTarget, setCallTarget] = useState<BusinessClaimSubmission | null>(null);
  const [callSummary, setCallSummary] = useState('');

  // New lead form state
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [placeType, setPlaceType] = useState<PlaceType>('business');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'food-cafe');
  const [neighborhoodId, setNeighborhoodId] = useState(neighborhoods[0]?.id || 'salariyeh');
  const [source, setSource] = useState<LeadSource>('phone_call');
  const [estimatedValue, setEstimatedValue] = useState(2500000);
  const [priorityScore, setPriorityScore] = useState(80);
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 4000);
  };

  const duplicateMatch = useMemo(() => {
    if (!phone.trim() && !businessName.trim()) return undefined;
    return findDuplicateSubmission(submissions, phone, businessName);
  }, [submissions, phone, businessName]);

  const agentsList = useMemo(
    () => Array.from(new Set(submissions.map((s) => s.assignedTo).filter(Boolean))),
    [submissions]
  );

  const filteredLeads = useMemo(() => {
    const q = normalizePersian(query);
    return submissions.filter((s) => {
      if (stageFilter !== 'all' && s.crmStage !== stageFilter) return false;
      if (sourceFilter !== 'all' && (s.source || 'website_form') !== sourceFilter) return false;
      if (agentFilter !== 'all' && s.assignedTo !== agentFilter) return false;
      if (!q) return true;
      return normalizePersian(`${s.businessName} ${s.ownerName} ${s.phone} ${s.neighborhood}`).includes(q);
    });
  }, [submissions, query, stageFilter, sourceFilter, agentFilter]);

  const handleCreateLead = (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewer || !businessName.trim() || !phone.trim()) return;
    const catObj = categories.find((c) => c.id === categoryId) || categories[0];
    const nObj = neighborhoods.find((n) => n.id === neighborhoodId) || neighborhoods[0];
    addSubmission({
      businessName: businessName.trim(),
      ownerName: ownerName.trim() || 'مدیریت مجموعه',
      phone: phone.trim(),
      placeType,
      category: catObj?.title || 'کسب‌وکار',
      categoryId: catObj?.id,
      neighborhoodId: nObj?.id || 'salariyeh',
      neighborhood: nObj?.name || 'سالاریه',
      address: address.trim() || `قم، ${nObj?.name || 'سالاریه'}`,
      description: description.trim() || `سرنخ ثبت‌شده از کانال ${LEAD_SOURCE_META[source].label}`,
      source,
      estimatedValue,
      priorityScore,
    });
    setBusinessName('');
    setOwnerName('');
    setPhone('');
    setAddress('');
    setDescription('');
    setNewModalOpen(false);
    showToast('سرنخ جدید با موفقیت ثبت و به کارتابل فروش اضافه شد.');
  };

  const handleImportSampleBatch = () => {
    if (isViewer) return;
    addSubmission({
      businessName: 'کافه کتاب نخلستان (نمونه)',
      ownerName: 'امیرحسین رضایی',
      phone: '09123519944',
      placeType: 'business',
      category: categories[0]?.title || 'کافه و رستوران‌ها',
      categoryId: categories[0]?.id,
      neighborhoodId: 'salariyeh',
      neighborhood: 'سالاریه',
      address: 'قم، بلوار امین، کوچه ۱۵',
      description: 'سرنخ نمونه واردشده از فهرست بازاریابی میدانی (پیش‌نمایش)',
      source: 'in_person',
      estimatedValue: 3200000,
      priorityScore: 85,
    });
    showToast('یک سرنخ نمونه (نمایشی) از لیست میدانی وارد شد.');
  };

  const handleExportCsv = () => {
    const header = ['شناسه', 'نام کسب‌وکار', 'مالک', 'تلفن', 'محله', 'کانال', 'مرحله', 'کارشناس', 'ارزش برآوردی'];
    const rows = filteredLeads.map((s) => [
      s.id,
      s.businessName,
      s.ownerName,
      s.phone,
      s.neighborhood,
      LEAD_SOURCE_META[s.source || 'website_form'].label,
      CRM_STAGE_META[s.crmStage].label,
      s.assignedTo,
      String(s.estimatedValue || 0),
    ]);
    const csv = '\uFEFF' + [header, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kojaqom-crm-leads.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('فایل CSV سرنخ‌ها با کدگذاری استاندارد اکسل دانلود شد.');
  };

  const handleQuickCallSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!callTarget || !callSummary.trim()) return;
    addCrmCommunication({
      type: 'call',
      targetType: 'submission',
      targetId: callTarget.id,
      targetName: callTarget.businessName,
      contactInfo: callTarget.phone,
      subject: `تماس پیگیری با ${callTarget.ownerName}`,
      summary: callSummary.trim(),
      agentName: CRM_ROLE_META[activeCrmRole].agentName,
      direction: 'outbound',
    });
    if (callTarget.crmStage === 'new_lead') {
      updateSubmissionCrm(callTarget.id, { crmStage: 'contacted' }, 'تماس اولیه ثبت شد');
    }
    setCallTarget(null);
    setCallSummary('');
    showToast('تماس ثبت و وضعیت سرنخ به‌روزرسانی شد.');
  };

  return (
    <div className="space-y-4">
      {notice && <ToastBanner message={notice} onDismiss={() => setNotice('')} />}

      {/* Top Filter & Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجو بر اساس نام کسب‌وکار، مالک، شماره تماس یا محله..."
              className="w-full pr-9 pl-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isViewer && (
              <>
                <button
                  type="button"
                  onClick={handleImportSampleBatch}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>ورود دسته نمونه (دمو)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewModalOpen(true)}
                  className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>ثبت سرنخ جدید</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>خروجی CSV</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as 'all' | CrmStage)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
          >
            <option value="all">همه مراحل ({submissions.length})</option>
            {(Object.keys(CRM_STAGE_META) as CrmStage[]).map((k) => (
              <option key={k} value={k}>
                {CRM_STAGE_META[k].label}
              </option>
            ))}
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as 'all' | LeadSource)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
          >
            <option value="all">همه کانال‌های ورودی</option>
            {(Object.keys(LEAD_SOURCE_META) as LeadSource[]).map((k) => (
              <option key={k} value={k}>
                {LEAD_SOURCE_META[k].label}
              </option>
            ))}
          </select>

          <select
            value={agentFilter}
            onChange={(e) => setAgentFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
          >
            <option value="all">همه کارشناسان</option>
            {agentsList.map((ag) => (
              <option key={ag} value={ag}>
                {ag}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Leads Table */}
      {filteredLeads.length > 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="p-3.5">کسب‌وکار / تماس</th>
                <th className="p-3.5">کانال ورودی</th>
                <th className="p-3.5">مرحله</th>
                <th className="p-3.5">کارشناس مسئول</th>
                <th className="p-3.5">امتیاز / ارزش</th>
                <th className="p-3.5 text-center">اقدام سریع</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLeads.map((lead) => {
                const src = lead.source || 'website_form';
                const stageMeta = CRM_STAGE_META[lead.crmStage];
                return (
                  <tr key={lead.id} className="hover:bg-slate-50/70">
                    <td className="p-3.5">
                      <div className="font-bold text-slate-900">{lead.businessName}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {lead.ownerName} · {lead.neighborhood} ·{' '}
                        <span dir="ltr" className="tabular-nums">
                          {lead.phone}
                        </span>
                      </div>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-lg border text-[11px] font-bold ${LEAD_SOURCE_META[src].colorClass}`}
                      >
                        {LEAD_SOURCE_META[src].label}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-lg border text-[11px] font-bold ${stageMeta.colorClass}`}
                      >
                        {stageMeta.label}
                      </span>
                    </td>
                    <td className="p-3.5">
                      {!isViewer ? (
                        <select
                          value={lead.assignedTo}
                          onChange={(e) => updateSubmissionCrm(lead.id, { assignedTo: e.target.value })}
                          className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-semibold"
                        >
                          <option value={CRM_ROLE_META.crm_agent.agentName}>
                            {CRM_ROLE_META.crm_agent.agentName}
                          </option>
                          <option value={CRM_ROLE_META.sales_supervisor.agentName}>
                            {CRM_ROLE_META.sales_supervisor.agentName}
                          </option>
                          <option value={CRM_ROLE_META.ads_manager.agentName}>
                            {CRM_ROLE_META.ads_manager.agentName}
                          </option>
                          <option value={CRM_ROLE_META.crm_manager.agentName}>
                            {CRM_ROLE_META.crm_manager.agentName}
                          </option>
                        </select>
                      ) : (
                        <span className="text-slate-700">{lead.assignedTo}</span>
                      )}
                    </td>
                    <td className="p-3.5 tabular-nums">
                      <div className="font-bold text-slate-900">
                        {lead.estimatedValue ? formatToman(lead.estimatedValue) : '—'}
                      </div>
                      <div className="text-[11px] text-teal-700 font-semibold">
                        امتیاز: {(lead.priorityScore || 70).toLocaleString('fa-IR')} از ۱۰۰
                      </div>
                    </td>
                    <td className="p-3.5">
                      <div className="flex items-center justify-center gap-1.5">
                        {!isViewer && (
                          <>
                            <button
                              type="button"
                              onClick={() => setCallTarget(lead)}
                              className="p-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg"
                              title="ثبت تماس پیگیری"
                            >
                              <Phone className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                addCrmTask({
                                  title: `پیگیری سرنخ ${lead.businessName}`,
                                  targetType: 'submission',
                                  targetId: lead.id,
                                  targetName: lead.businessName,
                                  assigneeName: lead.assignedTo,
                                  assigneeRole: 'crm_agent',
                                  dueDate: 'فردا',
                                  priority: 'medium',
                                  completed: false,
                                });
                                showToast(`وظیفه پیگیری برای «${lead.businessName}» ایجاد شد.`);
                              }}
                              className="p-1.5 bg-amber-50 text-amber-700 hover:bg-amber-100 rounded-lg"
                              title="ایجاد وظیفه پیگیری"
                            >
                              <ClipboardPlus className="w-3.5 h-3.5" />
                            </button>
                            {lead.status !== 'approved' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  updateSubmissionStatus(lead.id, 'approved');
                                  showToast(`سرنخ «${lead.businessName}» به مشتری تاییدشده تبدیل شد.`);
                                }}
                                className="px-2.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg inline-flex items-center gap-1"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>تبدیل به مشتری</span>
                              </button>
                            ) : (
                              <StatusBadge tone="emerald">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>منتشرشده</span>
                              </StatusBadge>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={<UserPlus className="w-6 h-6" />}
          title="سرنخی با این فیلتر یافت نشد"
          description="عبارت جستجو یا فیلترهای مرحله و کانال ورودی را تغییر دهید یا یک سرنخ جدید ثبت کنید."
        />
      )}

      {/* New Lead Capture Modal with Duplicate Detection */}
      <Modal
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        title="ثبت سرنخ جدید (Lead Capture)"
        subtitle="بررسی خودکار تکراری‌بودن شماره یا نام کسب‌وکار قبل از ثبت"
      >
        <form onSubmit={handleCreateLead} className="space-y-3 text-xs">
          {duplicateMatch && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">هشدار احتمال سرنخ تکراری!</div>
                <p className="mt-0.5">
                  پرونده مشابهی با نام «{duplicateMatch.businessName}» و شماره{' '}
                  <span dir="ltr">{duplicateMatch.phone}</span> در مرحله «
                  {CRM_STAGE_META[duplicateMatch.crmStage].label}» وجود دارد.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">نام کسب‌وکار / برند: *</label>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">نام مالک / رابط: *</label>
              <input
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">شماره تماس: *</label>
              <input
                type="tel"
                required
                dir="ltr"
                placeholder="0912..."
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-left tabular-nums"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">کانال ورودی:</label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as LeadSource)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              >
                {(Object.keys(LEAD_SOURCE_META) as LeadSource[]).map((k) => (
                  <option key={k} value={k}>
                    {LEAD_SOURCE_META[k].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={placeType}
              onChange={(e) => setPlaceType(e.target.value as PlaceType)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="business">کسب‌وکار</option>
              <option value="service">خدمت شهری</option>
              <option value="landmark">جاذبه دیدنی</option>
            </select>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <select
              value={neighborhoodId}
              onChange={(e) => setNeighborhoodId(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            >
              {neighborhoods.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">ارزش برآوردی (تومان):</label>
              <input
                type="number"
                value={estimatedValue}
                onChange={(e) => setEstimatedValue(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl tabular-nums"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">امتیاز اولویت (۰ تا ۱۰۰):</label>
              <input
                type="number"
                min={0}
                max={100}
                value={priorityScore}
                onChange={(e) => setPriorityScore(Number(e.target.value) || 50)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl tabular-nums"
              />
            </div>
          </div>

          <input
            type="text"
            placeholder="آدرس تقریبی..."
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          />

          <textarea
            rows={2}
            placeholder="یادداشت اولیه مذاکره..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          />

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewModalOpen(false)}
              className="px-4 py-2 bg-slate-100 rounded-xl font-semibold"
            >
              انصراف
            </button>
            <button type="submit" className="px-5 py-2 bg-teal-700 text-white font-bold rounded-xl">
              ثبت نهایی سرنخ
            </button>
          </div>
        </form>
      </Modal>

      {/* Quick Call Log Modal */}
      <Modal
        open={Boolean(callTarget)}
        onClose={() => setCallTarget(null)}
        title={`ثبت تماس با ${callTarget?.businessName || ''}`}
      >
        <form onSubmit={handleQuickCallSubmit} className="space-y-3 text-xs">
          <p className="text-slate-600">
            مخاطب: <strong>{callTarget?.ownerName}</strong> ·{' '}
            <span dir="ltr" className="tabular-nums">
              {callTarget?.phone}
            </span>
          </p>
          <textarea
            rows={3}
            required
            placeholder="خلاصه نتیجه مکالمه تلفنی..."
            value={callSummary}
            onChange={(e) => setCallSummary(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCallTarget(null)}
              className="px-4 py-2 bg-slate-100 rounded-xl"
            >
              انصراف
            </button>
            <button type="submit" className="px-4 py-2 bg-emerald-700 text-white font-bold rounded-xl">
              ذخیره گزارش تماس
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
