import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { BusinessClaimSubmission, CrmStage } from '../../types';
import {
  CRM_ROLE_META,
  CRM_STAGE_META,
  formatToman,
  normalizePersian,
} from '../../utils/geoAndSearch';
import { Modal, StatusBadge, ToastBanner } from '../ui/Primitives';
import {
  ClipboardPlus,
  Clock,
  History,
  Search,
  Send,
  X,
} from 'lucide-react';

const PIPELINE_STAGES: CrmStage[] = [
  'new_lead',
  'contacted',
  'awaiting_docs',
  'published_free',
  'upsell_pitched',
  'active_vip',
  'rejected',
];

export const CrmPipelineView: React.FC = () => {
  const {
    submissions,
    updateSubmissionStatus,
    updateSubmissionCrm,
    crmActivities,
    addCrmActivity,
    addCrmTask,
    activeCrmRole,
  } = useApp();

  const isViewer = activeCrmRole === 'viewer';

  const [selectedPipelineSub, setSelectedPipelineSub] = useState<BusinessClaimSubmission | null>(null);
  const [searchFilter, setSearchFilter] = useState('');
  const [agentFilter, setAgentFilter] = useState('all');
  const [draggedSubId, setDraggedSubId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<CrmStage | null>(null);

  // Rejection Reason Modal
  const [rejectModalSub, setRejectModalSub] = useState<BusinessClaimSubmission | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');

  // Inline note & follow-up task
  const [noteInput, setNoteInput] = useState('');
  const [noteType, setNoteType] = useState<'call' | 'meeting' | 'note'>('call');
  const [followUpTitle, setFollowUpTitle] = useState('');
  const [followUpDue, setFollowUpDue] = useState('فردا ساعت ۱۰:۰۰');
  const [notice, setNotice] = useState('');

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3500);
  };

  const agentsList = useMemo(
    () => Array.from(new Set(submissions.map((s) => s.assignedTo).filter(Boolean))),
    [submissions]
  );

  const filteredSubs = useMemo(() => {
    const q = normalizePersian(searchFilter);
    return submissions.filter((s) => {
      if (agentFilter !== 'all' && s.assignedTo !== agentFilter) return false;
      if (!q) return true;
      return normalizePersian(`${s.businessName} ${s.ownerName} ${s.neighborhood} ${s.phone}`).includes(q);
    });
  }, [submissions, searchFilter, agentFilter]);

  const handleStageTransition = (sub: BusinessClaimSubmission, nextStage: CrmStage) => {
    if (isViewer || sub.crmStage === nextStage) return;
    if (nextStage === 'rejected') {
      setRejectModalSub(sub);
      setRejectReasonInput(sub.rejectionReason || '');
      return;
    }
    updateSubmissionCrm(sub.id, { crmStage: nextStage });
    if (selectedPipelineSub?.id === sub.id) {
      setSelectedPipelineSub({ ...sub, crmStage: nextStage });
    }
    showToast(`«${sub.businessName}» به مرحله «${CRM_STAGE_META[nextStage].label}» منتقل شد.`);
  };

  const handleConfirmReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModalSub || !rejectReasonInput.trim()) return;
    updateSubmissionCrm(
      rejectModalSub.id,
      { crmStage: 'rejected', rejectionReason: rejectReasonInput.trim() },
      rejectReasonInput.trim()
    );
    showToast(`پرونده «${rejectModalSub.businessName}» با ثبت دلیل به مرحله رد/نیازمند اصلاح منتقل شد.`);
    setRejectModalSub(null);
    setRejectReasonInput('');
  };

  const handleAddActivity = (targetId: string) => {
    if (isViewer || !noteInput.trim()) return;
    addCrmActivity({
      targetType: 'submission',
      targetId,
      authorName: CRM_ROLE_META[activeCrmRole].agentName,
      authorRole: activeCrmRole,
      type: noteType,
      content: noteInput.trim(),
    });
    setNoteInput('');
    showToast('گزارش پیگیری در تاریخچه ثبت شد.');
  };

  const handleCreateFollowUpTask = (sub: BusinessClaimSubmission) => {
    if (isViewer || !followUpTitle.trim()) return;
    addCrmTask({
      title: followUpTitle.trim(),
      targetType: 'submission',
      targetId: sub.id,
      targetName: sub.businessName,
      assigneeName: sub.assignedTo,
      assigneeRole: activeCrmRole,
      dueDate: followUpDue,
      priority: 'high',
      completed: false,
    });
    setFollowUpTitle('');
    showToast('وظیفه پیگیری برای این پرونده ثبت شد.');
  };

  const activeLead = selectedPipelineSub
    ? submissions.find((s) => s.id === selectedPipelineSub.id) || selectedPipelineSub
    : null;

  return (
    <div className="space-y-5">
      {notice && <ToastBanner message={notice} onDismiss={() => setNotice('')} />}

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-wrap items-center gap-3 text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
          <input
            type="text"
            placeholder="فیلتر کارت‌ها در بورد پایپ‌لاین..."
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            className="w-full pr-9 pl-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          />
        </div>
        <select
          value={agentFilter}
          onChange={(e) => setAgentFilter(e.target.value)}
          className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
        >
          <option value="all">همه کارشناسان فروش</option>
          {agentsList.map((ag) => (
            <option key={ag} value={ag}>
              {ag}
            </option>
          ))}
        </select>
        {!isViewer && (
          <span className="text-[11px] text-slate-500">
            می‌توانید کارت‌ها را بین ستون‌ها بکشید (Drag & Drop) یا از منوی زیر کارت جابه‌جا کنید.
          </span>
        )}
      </div>

      {/* Horizontal Scrollable 7-Stage Kanban Board */}
      <div className="flex gap-4 overflow-x-auto pb-3">
        {PIPELINE_STAGES.map((stageKey) => {
          const stageSubs = filteredSubs.filter((s) => s.crmStage === stageKey);
          const stageTotal = stageSubs.reduce((sum, s) => sum + (s.estimatedValue || 0), 0);
          const meta = CRM_STAGE_META[stageKey];
          const isDropTarget = dragOverStage === stageKey;

          return (
            <div
              key={stageKey}
              onDragOver={(e) => {
                if (isViewer) return;
                e.preventDefault();
                setDragOverStage(stageKey);
              }}
              onDragLeave={() => setDragOverStage(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverStage(null);
                if (isViewer || !draggedSubId) return;
                const dragged = submissions.find((s) => s.id === draggedSubId);
                if (dragged) handleStageTransition(dragged, stageKey);
                setDraggedSubId(null);
              }}
              className={`w-[300px] shrink-0 bg-white rounded-2xl border p-3.5 space-y-3 transition-colors ${
                isDropTarget ? 'border-teal-600 ring-2 ring-teal-200 bg-teal-50/20' : 'border-slate-200'
              }`}
            >
              <div className="pb-2.5 border-b border-slate-100 space-y-1">
                <div className="flex items-center justify-between">
                  <span className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${meta.colorClass}`}>
                    {meta.label}
                  </span>
                  <span className="text-xs font-black text-slate-700 tabular-nums">
                    {stageSubs.length.toLocaleString('fa-IR')}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  مجموع ارزش: {formatToman(stageTotal)}
                </div>
              </div>

              <div className="space-y-2.5 min-h-[160px]">
                {stageSubs.map((sub) => (
                  <div
                    key={sub.id}
                    draggable={!isViewer}
                    onDragStart={() => setDraggedSubId(sub.id)}
                    onDragEnd={() => {
                      setDraggedSubId(null);
                      setDragOverStage(null);
                    }}
                    className={`p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2 text-xs ${
                      !isViewer ? 'cursor-grab active:cursor-grabbing hover:border-teal-400' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900">{sub.businessName}</div>
                        <div className="text-[11px] text-slate-500">
                          {sub.ownerName} · {sub.neighborhood}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedPipelineSub(sub)}
                        className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-teal-700 hover:bg-teal-50 shrink-0"
                      >
                        پرونده
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-600">
                      <span dir="ltr" className="tabular-nums">
                        {sub.phone}
                      </span>
                      {sub.estimatedValue ? (
                        <span className="font-bold text-teal-800 tabular-nums">
                          {sub.estimatedValue.toLocaleString('fa-IR')} ت
                        </span>
                      ) : null}
                    </div>

                    {sub.rejectionReason && sub.crmStage === 'rejected' && (
                      <div className="p-2 rounded-lg bg-rose-50 text-rose-800 text-[11px]">
                        دلیل: {sub.rejectionReason}
                      </div>
                    )}

                    {!isViewer && (
                      <div className="pt-2 border-t border-slate-200/70 flex items-center gap-1.5">
                        <select
                          value={sub.crmStage}
                          onChange={(e) => handleStageTransition(sub, e.target.value as CrmStage)}
                          className="flex-1 bg-white border border-slate-200 rounded-lg px-2 py-1 text-[11px] text-slate-700"
                        >
                          {Object.entries(CRM_STAGE_META).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v.label}
                            </option>
                          ))}
                        </select>

                        {sub.status !== 'approved' && sub.crmStage !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => updateSubmissionStatus(sub.id, 'approved')}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold"
                          >
                            انتشار
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
                {stageSubs.length === 0 && (
                  <div className="text-center text-[11px] text-slate-400 py-10 border border-dashed border-slate-200 rounded-xl">
                    کارت سرنخ را به اینجا بکشید
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Pipeline Lead Detail Panel */}
      {activeLead && (
        <div className="bg-white rounded-2xl border border-teal-300 p-5 space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-slate-900">
                  پرونده کامل پیگیری: {activeLead.businessName}
                </h3>
                <StatusBadge tone="teal">{CRM_STAGE_META[activeLead.crmStage].label}</StatusBadge>
              </div>
              <p className="text-slate-500 mt-0.5">
                کارشناس مسئول: {activeLead.assignedTo} · پیگیری بعدی: {activeLead.nextFollowUp || 'تعیین نشده'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPipelineSub(null)}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Activity Logger */}
            <div className="space-y-3">
              <div className="font-bold text-slate-800">ثبت تماس یا یادداشت جدید:</div>
              {!isViewer && (
                <div className="space-y-2">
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
                      placeholder="شرح مکالمه..."
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddActivity(activeLead.id)}
                      className="px-3.5 py-2 bg-teal-700 text-white font-bold rounded-xl inline-flex items-center gap-1"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>ثبت</span>
                    </button>
                  </div>

                  {/* Quick Follow-up Task */}
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="font-bold text-slate-800 flex items-center gap-1.5">
                      <ClipboardPlus className="w-3.5 h-3.5 text-amber-600" />
                      <span>تعریف وظیفه پیگیری مستقیم:</span>
                    </div>
                    <input
                      type="text"
                      value={followUpTitle}
                      onChange={(e) => setFollowUpTitle(e.target.value)}
                      placeholder="مثال: ارسال پیش‌فاکتور پکیج ویژه..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={followUpDue}
                        onChange={(e) => setFollowUpDue(e.target.value)}
                        className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                      />
                      <button
                        type="button"
                        onClick={() => handleCreateFollowUpTask(activeLead)}
                        className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl"
                      >
                        افزودن وظیفه
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Activities Feed */}
            <div className="space-y-2 max-h-56 overflow-y-auto">
              <div className="font-bold text-slate-800 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-teal-700" />
                <span>گزارش‌های ثبت‌شده</span>
              </div>
              {crmActivities
                .filter((a) => a.targetId === activeLead.id)
                .map((act) => (
                  <div key={act.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="flex justify-between font-bold text-teal-800 mb-0.5">
                      <span>{act.authorName}</span>
                      <span className="text-[10px] text-slate-400">{act.createdAt}</span>
                    </div>
                    <p className="text-slate-600">{act.content}</p>
                  </div>
                ))}
            </div>

            {/* Stage History Log */}
            <div className="space-y-2 max-h-56 overflow-y-auto">
              <div className="font-bold text-slate-800 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-indigo-700" />
                <span>تاریخچه تغییر مراحل (Stage History)</span>
              </div>
              {(activeLead.stageHistory || []).length > 0 ? (
                (activeLead.stageHistory || []).map((entry, idx) => (
                  <div key={idx} className="p-2.5 rounded-xl bg-indigo-50/50 border border-indigo-100">
                    <div className="font-bold text-slate-900">
                      {entry.fromStage ? `${CRM_STAGE_META[entry.fromStage].label} ← ` : ''}
                      {CRM_STAGE_META[entry.toStage].label}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      توسط {entry.changedBy} · {entry.changedAt}
                    </div>
                    {entry.note && <p className="text-[11px] text-slate-700 mt-1">{entry.note}</p>}
                  </div>
                ))
              ) : (
                <p className="text-slate-400">تاریخچه جابه‌جایی جدیدی ثبت نشده است.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Rejection Reason Modal */}
      <Modal
        open={Boolean(rejectModalSub)}
        onClose={() => setRejectModalSub(null)}
        title={`ثبت دلیل انتقال «${rejectModalSub?.businessName || ''}» به مرحله رد/اصلاح`}
      >
        <form onSubmit={handleConfirmReject} className="space-y-3 text-xs">
          <p className="text-slate-600">
            لطفاً علت ردشدن یا موارد نیازمند اصلاح را دقیق بنویسید تا در تاریخچه پرونده ثبت شود:
          </p>
          <textarea
            rows={3}
            required
            placeholder="مثال: شماره تماس پاسخگو نبود / نیاز به ارسال تصویر مجوز کسب..."
            value={rejectReasonInput}
            onChange={(e) => setRejectReasonInput(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectModalSub(null)}
              className="px-4 py-2 bg-slate-100 rounded-xl"
            >
              انصراف
            </button>
            <button type="submit" className="px-4 py-2 bg-rose-600 text-white font-bold rounded-xl">
              ثبت دلیل و انتقال
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
