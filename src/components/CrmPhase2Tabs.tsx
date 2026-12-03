import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Ban,
  Building2,
  Check,
  CheckCircle2,
  Columns3,
  Download,
  FileSpreadsheet,
  GitMerge,
  MessageSquarePlus,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  Table2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch, AuthUser, faNum, getAccessToken, hasPermission, labelOf } from '../lib/api';
import { formatJalaliDateTime, Locale } from '../i18n';

interface PipelineStage {
  id: number;
  uuid: string;
  code: string;
  title: string;
  sort_order: number;
  kind: 'open' | 'won' | 'lost' | 'blocked';
  requires_reason: number;
  allowed_next_codes: string[];
  color: string;
  leads_count?: number;
}

interface LeadItem {
  id: number;
  uuid: string;
  business_name: string;
  place_type: string;
  category_slug: string;
  category_name?: string;
  neighborhood_slug: string;
  neighborhood_name?: string;
  owner_name: string;
  phone: string;
  phone_e164: string;
  address: string;
  description: string;
  website: string;
  instagram: string;
  eitaa: string;
  telegram: string;
  delivery_scope: string;
  requested_plan: string;
  source: string;
  priority_score: number;
  stage_id: number | null;
  stage_code?: string;
  stage_title?: string;
  stage_kind?: string;
  stage_color?: string;
  status: string;
  lost_reason: string;
  assigned_to: number | null;
  assignee_name?: string;
  converted_owner_id: number | null;
  converted_place_id: number | null;
  created_at: string;
  updated_at: string;
  has_phone_duplicate?: boolean;
  score_breakdown?: Array<{ key: string; label: string; points: number }>;
}

interface LeadEvent {
  id: number;
  uuid: string;
  actor_name: string;
  event_type: string;
  note: string;
  diff_json: string | null;
  created_at: string;
}

interface DuplicateMatch {
  id: number;
  uuid: string;
  business_name: string;
  owner_name: string;
  phone_e164: string;
  address: string;
  status: string;
  match_reason: 'phone' | 'name_and_address';
}

interface LeadScoringConfig {
  completeness: {
    phone: number;
    address: number;
    description: number;
    digital_channel: number;
    coordinates: number;
  };
  source_weights: {
    referral: number;
    form: number;
    manual: number;
    import: number;
  };
  high_value_categories: Record<string, number>;
  high_value_neighborhoods: Record<string, number>;
}

const SOURCE_LABELS: Record<string, string> = {
  form: 'فرم وب‌سایت',
  manual: 'ثبت دستی',
  import: 'ایمپورت CSV',
  referral: 'معرفی / ارجاع',
};

const EVENT_LABELS: Record<string, string> = {
  created: 'ایجاد لید',
  stage_changed: 'تغییر مرحله',
  updated: 'ویرایش اطلاعات',
  assigned: 'تغییر مسئول',
  note: 'یادداشت',
  call: 'تماس تلفنی',
  sms: 'پیامک',
  merged: 'ادغام تکراری',
  converted: 'تبدیل به مالک و مکان',
  blocked: 'مسدودسازی',
};

const STAGE_ACCENT: Record<string, string> = {
  sky: 'border-t-sky-600',
  indigo: 'border-t-indigo-600',
  amber: 'border-t-amber-500',
  violet: 'border-t-violet-600',
  teal: 'border-t-teal-600',
  emerald: 'border-t-emerald-600',
  rose: 'border-t-rose-600',
  slate: 'border-t-slate-600',
};

function scoreTone(score: number): string {
  if (score >= 70) return 'text-emerald-800 font-extrabold';
  if (score >= 45) return 'text-amber-800 font-bold';
  return 'text-slate-600 font-semibold';
}

// ============================================================================
// 1. LEADS & PIPELINE WORKSPACE (Kanban + Table + Drawer + Merge + CSV + Scoring)
// ============================================================================

export function LeadsPipelineTab({
  user,
  locale,
  onFeedback,
}: {
  user: AuthUser;
  locale: Locale;
  onFeedback: (msg: string) => void;
}) {
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [pipelineTitle, setPipelineTitle] = useState('پایپ‌لاین جذب کسب‌وکار کجاقم');
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [assignees, setAssignees] = useState<Array<{ id: number; name: string; role: string }>>([]);
  const [categories, setCategories] = useState<Array<{ id: number; slug: string; name: string }>>([]);
  const [neighborhoods, setNeighborhoods] = useState<Array<{ id: number; slug: string; name: string }>>([]);
  const [scoringConfig, setScoringConfig] = useState<LeadScoringConfig | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [q, setQ] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [stageFilter, setStageFilter] = useState('');

  // Detail Drawer
  const [selectedLeadId, setSelectedLeadId] = useState<number | null>(null);
  const [detail, setDetail] = useState<{
    lead: LeadItem;
    score_breakdown: Array<{ key: string; label: string; points: number }>;
    events: LeadEvent[];
    duplicates: DuplicateMatch[];
    allowed_next_stages: PipelineStage[];
  } | null>(null);
  const [eventType, setEventType] = useState<'note' | 'call' | 'sms'>('call');
  const [eventNote, setEventNote] = useState('');

  // Stage transition reason prompt modal
  const [reasonPrompt, setReasonPrompt] = useState<{
    leadId: number;
    leadName: string;
    targetStage: PipelineStage;
    reason: string;
  } | null>(null);

  // Modals: Create Lead, CSV Import, Scoring Config, Pipeline Stage Editor
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    business_name: '',
    owner_name: '',
    phone: '',
    place_type: 'business',
    category_slug: '',
    neighborhood_slug: '',
    address: '',
    description: '',
    website: '',
    instagram: '',
    source: 'manual',
    assigned_to: '',
  });

  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvPreview, setCsvPreview] = useState<{
    totalRows: number;
    validRows: Array<{ rowNumber: number; business_name: string; owner_name: string; phone_e164: string; priority_score: number }>;
    rejectedRows: Array<{ rowNumber: number; raw: Record<string, string>; reason: string }>;
  } | null>(null);

  const [scoreModalOpen, setScoreModalOpen] = useState(false);
  const [scoreDraft, setScoreDraft] = useState<LeadScoringConfig | null>(null);

  const [stagesModalOpen, setStagesModalOpen] = useState(false);
  const [stagesDraft, setStagesDraft] = useState<PipelineStage[]>([]);
  const [newStageCode, setNewStageCode] = useState('');
  const [newStageTitle, setNewStageTitle] = useState('');

  const canCreate = hasPermission(user, 'lead.create');
  const canUpdate = hasPermission(user, 'lead.update');
  const canMerge = hasPermission(user, 'lead.merge');
  const canImport = hasPermission(user, 'lead.import');
  const canExport = hasPermission(user, 'lead.export');
  const canManagePipeline = hasPermission(user, 'pipeline.manage');
  const canConvert = hasPermission(user, 'owner.manage');

  const loadLeads = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (q.trim()) qs.set('q', q.trim());
      if (sourceFilter) qs.set('source', sourceFilter);
      if (assigneeFilter) qs.set('assigned_to', assigneeFilter);
      if (stageFilter) qs.set('stage_id', stageFilter);
      const res = await apiFetch<{
        pipeline: { title: string };
        stages: PipelineStage[];
        items: LeadItem[];
        assignees: Array<{ id: number; name: string; role: string }>;
        categories: Array<{ id: number; slug: string; name: string }>;
        neighborhoods: Array<{ id: number; slug: string; name: string }>;
        scoring_config: LeadScoringConfig;
      }>(`/api/admin/leads?${qs.toString()}`);

      setPipelineTitle(res.pipeline.title);
      setStages(res.stages);
      setLeads(res.items);
      setAssignees(res.assignees);
      setCategories(res.categories);
      setNeighborhoods(res.neighborhoods);
      setScoringConfig(res.scoring_config);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در دریافت لیدها');
    } finally {
      setLoading(false);
    }
  };

  const loadLeadDetail = async (id: number) => {
    setSelectedLeadId(id);
    try {
      const res = await apiFetch<NonNullable<typeof detail>>(`/api/admin/leads/${id}`);
      setDetail(res);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری پرونده لید');
    }
  };

  useEffect(() => {
    void loadLeads();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceFilter, assigneeFilter, stageFilter]);

  const stageByCode = useMemo(() => new Map(stages.map((s) => [s.code, s])), [stages]);

  const executeStageTransition = async (leadId: number, targetStage: PipelineStage, reason?: string) => {
    if (targetStage.requires_reason === 1 && !reason) {
      const targetLead = leads.find((l) => l.id === leadId) || detail?.lead;
      setReasonPrompt({
        leadId,
        leadName: targetLead?.business_name || `#${leadId}`,
        targetStage,
        reason: '',
      });
      return;
    }

    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/leads/${leadId}/stage`, {
        method: 'POST',
        body: JSON.stringify({ target_stage_id: targetStage.id, reason }),
      });
      onFeedback(res.message);
      setReasonPrompt(null);
      await loadLeads();
      if (selectedLeadId === leadId) await loadLeadDetail(leadId);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در انتقال مرحله');
    }
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/leads', {
        method: 'POST',
        body: JSON.stringify({
          ...createForm,
          assigned_to: createForm.assigned_to ? Number(createForm.assigned_to) : null,
        }),
      });
      onFeedback(res.message);
      setCreateOpen(false);
      setCreateForm({
        business_name: '',
        owner_name: '',
        phone: '',
        place_type: 'business',
        category_slug: '',
        neighborhood_slug: '',
        address: '',
        description: '',
        website: '',
        instagram: '',
        source: 'manual',
        assigned_to: '',
      });
      await loadLeads();
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در ثبت لید');
    }
  };

  const handleExportCsv = async () => {
    const token = getAccessToken();
    const res = await fetch('/api/admin/leads/export', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) {
      onFeedback('خطا در دریافت خروجی CSV لیدها');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kojaqom-leads.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadRejectedCsv = () => {
    if (!csvPreview || csvPreview.rejectedRows.length === 0) return;
    const lines = [
      'ردیف,نام کسب‌وکار,تلفن,دلیل رد شدن',
      ...csvPreview.rejectedRows.map((r) =>
        [r.rowNumber, r.raw.business_name || '', r.raw.phone || '', r.reason]
          .map((v) => `"${String(v).replaceAll('"', '""')}"`)
          .join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kojaqom-rejected-leads.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const savePipelineStages = async () => {
    try {
      const payload = {
        title: pipelineTitle,
        stages: stagesDraft.map((st) => ({
          id: st.id || undefined,
          code: st.code,
          title: st.title,
          kind: st.kind,
          requires_reason: st.requires_reason === 1,
          allowed_next_codes: st.allowed_next_codes,
          color: st.color || 'slate',
        })),
      };
      const res = await apiFetch<{ message: string }>('/api/admin/pipeline/stages', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      onFeedback(res.message);
      setStagesModalOpen(false);
      await loadLeads();
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در ذخیره مراحل پایپ‌لاین');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">{pipelineTitle}</h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {faNum(leads.length)} لید فعال · اعتبارسنجی تلفن E.164، امتیاز اولویت شفاف و کنترل انتقال مراحل
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented View Toggle */}
            <div className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold ${
                  viewMode === 'kanban' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Columns3 className="w-3.5 h-3.5" />
                کانبان
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold ${
                  viewMode === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                جدولی
              </button>
            </div>

            {canCreate && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                لید جدید
              </button>
            )}
            {canImport && (
              <button
                type="button"
                onClick={() => {
                  setCsvPreview(null);
                  setCsvOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 rounded-lg"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                ایمپورت CSV
              </button>
            )}
            {canExport && (
              <button
                type="button"
                onClick={() => void handleExportCsv()}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                اکسپورت
              </button>
            )}
            {canManagePipeline && scoringConfig && (
              <button
                type="button"
                onClick={() => {
                  setScoreDraft(JSON.parse(JSON.stringify(scoringConfig)));
                  setScoreModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 rounded-lg"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                امتیازدهی
              </button>
            )}
            {canManagePipeline && (
              <button
                type="button"
                onClick={() => {
                  setStagesDraft(JSON.parse(JSON.stringify(stages)));
                  setStagesModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 rounded-lg"
              >
                <Settings2 className="w-3.5 h-3.5" />
                مراحل پایپ‌لاین
              </button>
            )}
          </div>
        </div>

        {/* Filter Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadLeads();
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs"
        >
          <div className="lg:col-span-2 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="جستجوی نام کسب‌وکار، مالک، تلفن یا آدرس..."
              className="w-full pr-8 pl-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
          >
            <option value="">همه مراحل</option>
            {stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
          >
            <option value="">همه منابع جذب</option>
            <option value="form">فرم وب‌سایت</option>
            <option value="manual">ثبت دستی</option>
            <option value="import">ایمپورت CSV</option>
            <option value="referral">معرفی / ارجاع</option>
          </select>
          <div className="flex gap-1.5">
            <select
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="flex-1 px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
            >
              <option value="">همه کارشناسان</option>
              {assignees.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <button type="submit" className="px-3 py-2 bg-slate-900 text-white rounded-lg font-semibold">
              اعمال
            </button>
          </div>
        </form>
      </div>

      {/* KANBAN VIEW */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          در حال بارگذاری لیدها و پایپ‌لاین...
        </div>
      ) : viewMode === 'kanban' ? (
        <div className="overflow-x-auto pb-2">
          <div className="flex gap-3 min-w-max items-start">
            {stages.map((st) => {
              const colLeads = leads.filter((l) => l.stage_id === st.id);
              const accent = STAGE_ACCENT[st.color] || 'border-t-slate-500';
              return (
                <div
                  key={st.id}
                  className={`w-72 shrink-0 bg-slate-50 border border-slate-200 border-t-4 ${accent} rounded-xl p-3 space-y-2.5`}
                >
                  <div className="flex items-center justify-between px-1">
                    <h3 className="text-xs font-extrabold text-slate-900">{st.title}</h3>
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums">{faNum(colLeads.length)}</span>
                  </div>

                  {colLeads.length === 0 ? (
                    <div className="py-8 text-center text-[11px] text-slate-400 border border-dashed border-slate-200 rounded-lg">
                      لیدی در این مرحله نیست
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[62vh] overflow-y-auto pl-0.5">
                      {colLeads.map((ld) => {
                        const allowedNext = st.allowed_next_codes
                          .map((c) => stageByCode.get(c))
                          .filter((x): x is PipelineStage => Boolean(x));
                        return (
                          <div
                            key={ld.id}
                            className="bg-white border border-slate-200 rounded-xl p-3 space-y-2 hover:border-teal-400 transition-colors"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => void loadLeadDetail(ld.id)}
                                className="text-right text-xs font-bold text-slate-900 hover:text-teal-800 leading-snug"
                              >
                                {ld.business_name}
                              </button>
                              <span className={`text-xs tabular-nums shrink-0 ${scoreTone(ld.priority_score)}`}>
                                {faNum(ld.priority_score)}
                              </span>
                            </div>

                            <div className="text-[11px] text-slate-600 flex items-center justify-between gap-2">
                              <span className="truncate">{ld.owner_name}</span>
                              <span dir="ltr" className="font-mono text-slate-700 shrink-0">
                                {ld.phone_e164 || ld.phone}
                              </span>
                            </div>

                            <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
                              <span>{SOURCE_LABELS[ld.source] || ld.source}</span>
                              <span>{ld.assignee_name || 'بدون مسئول'}</span>
                            </div>

                            {ld.has_phone_duplicate && (
                              <div className="flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1">
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                احتمال تکراری (قابل ادغام)
                              </div>
                            )}

                            {ld.lost_reason && (
                              <div className="text-[11px] text-rose-700 border-t border-slate-100 pt-1.5">
                                دلیل: {ld.lost_reason}
                              </div>
                            )}

                            <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void loadLeadDetail(ld.id)}
                                className="px-2 py-1 text-[11px] font-semibold border border-slate-200 hover:bg-slate-50 rounded text-slate-700"
                              >
                                جزئیات
                              </button>
                              {canUpdate &&
                                allowedNext.slice(0, 2).map((nextSt) => (
                                  <button
                                    key={nextSt.id}
                                    type="button"
                                    onClick={() => void executeStageTransition(ld.id, nextSt)}
                                    className={`px-2 py-1 text-[11px] font-semibold rounded border ${
                                      nextSt.kind === 'lost' || nextSt.kind === 'blocked'
                                        ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                                        : 'border-teal-200 text-teal-800 hover:bg-teal-50'
                                    }`}
                                  >
                                    ← {nextSt.title}
                                  </button>
                                ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* TABLE VIEW */
        <div className="bg-white border border-slate-200 rounded-2xl p-4 overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2.5 px-2">کسب‌وکار / منبع</th>
                <th className="py-2.5 px-2">مالک / تلفن E.164</th>
                <th className="py-2.5 px-2">مرحله</th>
                <th className="py-2.5 px-2">امتیاز</th>
                <th className="py-2.5 px-2">مسئول</th>
                <th className="py-2.5 px-2">ثبت (شمسی)</th>
                <th className="py-2.5 px-2">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leads.map((ld) => (
                <tr key={ld.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-2">
                    <button
                      type="button"
                      onClick={() => void loadLeadDetail(ld.id)}
                      className="font-bold text-slate-900 hover:text-teal-800 block text-right"
                    >
                      {ld.business_name}
                    </button>
                    <span className="text-[11px] text-slate-500">
                      {labelOf('place_type', ld.place_type)} · {SOURCE_LABELS[ld.source] || ld.source}
                      {ld.has_phone_duplicate ? ' · تکراری احتمالی' : ''}
                    </span>
                  </td>
                  <td className="py-3 px-2">
                    <div className="text-slate-800">{ld.owner_name}</div>
                    <div dir="ltr" className="font-mono text-slate-600 text-[11px] text-right">
                      {ld.phone_e164 || ld.phone}
                    </div>
                  </td>
                  <td className="py-3 px-2">
                    <div className="font-semibold text-slate-900">{ld.stage_title || '—'}</div>
                    {ld.lost_reason && <div className="text-[11px] text-rose-700">{ld.lost_reason}</div>}
                  </td>
                  <td className={`py-3 px-2 tabular-nums ${scoreTone(ld.priority_score)}`}>{faNum(ld.priority_score)}</td>
                  <td className="py-3 px-2">
                    {canUpdate ? (
                      <select
                        value={ld.assigned_to || ''}
                        onChange={async (e) => {
                          await apiFetch(`/api/admin/leads/${ld.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ assigned_to: e.target.value ? Number(e.target.value) : null }),
                          });
                          await loadLeads();
                        }}
                        className="px-2 py-1 border border-slate-200 rounded bg-white text-[11px]"
                      >
                        <option value="">بدون مسئول</option>
                        {assignees.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span>{ld.assignee_name || '—'}</span>
                    )}
                  </td>
                  <td className="py-3 px-2 text-slate-500 tabular-nums">{formatJalaliDateTime(ld.created_at, locale)}</td>
                  <td className="py-3 px-2">
                    <button
                      type="button"
                      onClick={() => void loadLeadDetail(ld.id)}
                      className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-100 rounded-lg font-semibold text-slate-800"
                    >
                      پرونده و تاریخچه
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* LEAD DETAIL DRAWER */}
      {selectedLeadId && detail && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex justify-end">
          <div className="bg-white w-full max-w-xl h-full overflow-y-auto p-6 space-y-5 shadow-2xl border-r border-slate-200">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <div className="text-[11px] text-slate-500 font-mono">UUID: {detail.lead.uuid}</div>
                <h3 className="text-lg font-extrabold text-slate-900 mt-0.5">{detail.lead.business_name}</h3>
                <div className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-2">
                  <span>مالک: {detail.lead.owner_name}</span>
                  <span>·</span>
                  <span dir="ltr" className="font-mono">
                    {detail.lead.phone_e164 || detail.lead.phone}
                  </span>
                  <span>·</span>
                  <span className="font-bold text-teal-800">مرحله: {detail.lead.stage_title}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedLeadId(null);
                  setDetail(null);
                }}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Priority Score Breakdown */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between text-xs">
                <strong className="text-slate-900">امتیاز اولویت (فرمول شفاف)</strong>
                <span className={`text-base tabular-nums ${scoreTone(detail.lead.priority_score)}`}>
                  {faNum(detail.lead.priority_score)} / ۱۰۰
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-600">
                {detail.score_breakdown.map((b) => (
                  <div key={b.key} className="flex items-center justify-between bg-white border border-slate-200/80 rounded px-2 py-1">
                    <span>{b.label}</span>
                    <strong className="text-teal-800 tabular-nums">+{faNum(b.points)}</strong>
                  </div>
                ))}
              </div>
            </div>

            {/* Duplicate Detection + One-Click Merge */}
            {detail.duplicates.length > 0 && (
              <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <AlertTriangle className="w-4 h-4" />
                  {faNum(detail.duplicates.length)} لید تکراری شناسایی شد
                </div>
                {detail.duplicates.map((dup) => (
                  <div
                    key={dup.id}
                    className="bg-white border border-amber-200 rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <strong className="text-slate-900 block">
                        #{faNum(dup.id)} — {dup.business_name}
                      </strong>
                      <span className="text-[11px] text-slate-600">
                        تطابق بر اساس: {dup.match_reason === 'phone' ? 'شماره تماس یکسان' : 'نام و نشانی یکسان'}
                      </span>
                    </div>
                    {canMerge && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const r = await apiFetch<{ message: string }>('/api/admin/leads/merge', {
                              method: 'POST',
                              body: JSON.stringify({ source_lead_id: dup.id, target_lead_id: detail.lead.id }),
                            });
                            onFeedback(r.message);
                            await loadLeads();
                            await loadLeadDetail(detail.lead.id);
                          } catch (err) {
                            onFeedback(err instanceof Error ? err.message : 'خطا در ادغام');
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-700 text-white font-semibold rounded-lg shrink-0"
                      >
                        <GitMerge className="w-3.5 h-3.5" />
                        ادغام با حفظ تاریخچه
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Allowed Stage Transitions & Convert to Owner */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-slate-800">انتقال مجاز به مرحله بعدی</div>
              <div className="flex flex-wrap gap-2">
                {canUpdate &&
                  detail.allowed_next_stages.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => void executeStageTransition(detail.lead.id, st)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                        st.kind === 'lost' || st.kind === 'blocked'
                          ? 'border-rose-300 bg-rose-50 text-rose-800'
                          : 'border-teal-300 bg-teal-50 text-teal-900'
                      }`}
                    >
                      انتقال به «{st.title}»
                    </button>
                  ))}

                {canConvert && !detail.lead.converted_place_id && detail.lead.status !== 'blocked' && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const r = await apiFetch<{ message: string }>(`/api/admin/leads/${detail.lead.id}/convert`, {
                          method: 'POST',
                        });
                        onFeedback(r.message);
                        await loadLeads();
                        await loadLeadDetail(detail.lead.id);
                      } catch (err) {
                        onFeedback(err instanceof Error ? err.message : 'خطا در تبدیل لید');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    تبدیل به مالک و انتشار مکان
                  </button>
                )}
              </div>
              {detail.lead.converted_place_id && (
                <div className="text-xs text-emerald-800 font-semibold">
                  تبدیل‌شده به مالک #{faNum(detail.lead.converted_owner_id || 0)} و مکان #{faNum(detail.lead.converted_place_id)}
                </div>
              )}
            </div>

            {/* Metadata Details */}
            <div className="grid grid-cols-2 gap-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              <div>
                <span className="text-slate-500 block">نشانی:</span>
                <strong className="text-slate-800">{detail.lead.address || '—'}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">منبع / نوع:</span>
                <strong className="text-slate-800">
                  {SOURCE_LABELS[detail.lead.source] || detail.lead.source} · {labelOf('place_type', detail.lead.place_type)}
                </strong>
              </div>
              {detail.lead.description && (
                <div className="col-span-2">
                  <span className="text-slate-500 block">توضیحات:</span>
                  <p className="text-slate-700 mt-0.5">{detail.lead.description}</p>
                </div>
              )}
            </div>

            {/* Log Note / Call / SMS */}
            {canUpdate && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (eventNote.trim().length < 2) return;
                  try {
                    await apiFetch(`/api/admin/leads/${detail.lead.id}/events`, {
                      method: 'POST',
                      body: JSON.stringify({ event_type: eventType, note: eventNote.trim() }),
                    });
                    setEventNote('');
                    await loadLeadDetail(detail.lead.id);
                  } catch (err) {
                    onFeedback(err instanceof Error ? err.message : 'خطا در ثبت رویداد');
                  }
                }}
                className="space-y-2 border-t border-slate-200 pt-4"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <MessageSquarePlus className="w-4 h-4 text-teal-700" />
                  ثبت تماس، پیامک یا یادداشت پیگیری
                </div>
                <div className="flex gap-2">
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value as 'note' | 'call' | 'sms')}
                    className="px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="call">تماس تلفنی</option>
                    <option value="note">یادداشت داخلی</option>
                    <option value="sms">گزارش پیامک</option>
                  </select>
                  <input
                    value={eventNote}
                    onChange={(e) => setEventNote(e.target.value)}
                    placeholder="خلاصه مکالمه یا یادداشت پیگیری..."
                    className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                  <button type="submit" className="px-3.5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg">
                    ثبت
                  </button>
                </div>
              </form>
            )}

            {/* Events Timeline */}
            <div className="space-y-2.5 border-t border-slate-200 pt-4">
              <div className="text-xs font-bold text-slate-800">تاریخچه تغییرات و پیگیری‌ها ({faNum(detail.events.length)})</div>
              <div className="space-y-2">
                {detail.events.map((ev) => (
                  <div key={ev.id} className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl text-xs space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-bold text-slate-800">
                        {EVENT_LABELS[ev.event_type] || ev.event_type} · {ev.actor_name}
                      </span>
                      <span className="tabular-nums">{formatJalaliDateTime(ev.created_at, locale)}</span>
                    </div>
                    {ev.note && <p className="text-slate-700">{ev.note}</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REASON PROMPT MODAL (Mandatory Lost / Blocked Reason) */}
      {reasonPrompt && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void executeStageTransition(reasonPrompt.leadId, reasonPrompt.targetStage, reasonPrompt.reason);
            }}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-900">
              انتقال «{reasonPrompt.leadName}» به مرحله «{reasonPrompt.targetStage.title}»
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">دلیل الزامی (حداقل ۳ کاراکتر)</label>
              <textarea
                required
                minLength={3}
                rows={3}
                value={reasonPrompt.reason}
                onChange={(e) => setReasonPrompt({ ...reasonPrompt, reason: e.target.value })}
                placeholder="علت از دست رفتن لید یا مسدودسازی کسب‌وکار را بنویسید..."
                className="w-full p-3 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReasonPrompt(null)}
                className="px-4 py-2 text-xs font-semibold border border-slate-200 rounded-lg"
              >
                انصراف
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold bg-rose-700 text-white rounded-lg">
                ثبت و انتقال
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE MANUAL LEAD MODAL */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleCreateLead} className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">ثبت لید جدید در CRM</h3>
              <button type="button" onClick={() => setCreateOpen(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                required
                placeholder="نام کسب‌وکار *"
                value={createForm.business_name}
                onChange={(e) => setCreateForm({ ...createForm, business_name: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg"
              />
              <input
                required
                placeholder="نام مالک یا رابط *"
                value={createForm.owner_name}
                onChange={(e) => setCreateForm({ ...createForm, owner_name: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg"
              />
              <input
                required
                dir="ltr"
                placeholder="تلفن (0912... یا 025...)"
                value={createForm.phone}
                onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg"
              />
              <select
                value={createForm.source}
                onChange={(e) => setCreateForm({ ...createForm, source: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="manual">منبع: ثبت دستی</option>
                <option value="referral">منبع: معرفی / ارجاع</option>
                <option value="form">منبع: فرم وب‌سایت</option>
              </select>
              <select
                value={createForm.category_slug}
                onChange={(e) => setCreateForm({ ...createForm, category_slug: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="">انتخاب دسته‌بندی</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={createForm.neighborhood_slug}
                onChange={(e) => setCreateForm({ ...createForm, neighborhood_slug: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="">انتخاب محله</option>
                {neighborhoods.map((n) => (
                  <option key={n.id} value={n.slug}>
                    {n.name}
                  </option>
                ))}
              </select>
              <input
                placeholder="نشانی دقیق"
                value={createForm.address}
                onChange={(e) => setCreateForm({ ...createForm, address: e.target.value })}
                className="sm:col-span-2 px-3 py-2 border border-slate-200 rounded-lg"
              />
              <input
                dir="ltr"
                placeholder="وب‌سایت (https://...)"
                value={createForm.website}
                onChange={(e) => setCreateForm({ ...createForm, website: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg"
              />
              <select
                value={createForm.assigned_to}
                onChange={(e) => setCreateForm({ ...createForm, assigned_to: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="">تخصیص به کارشناس (اختیاری)</option>
                {assignees.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <textarea
                rows={2}
                placeholder="توضیحات تکمیلی"
                value={createForm.description}
                onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                className="sm:col-span-2 p-2.5 border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-xs border border-slate-200 rounded-lg">
                انصراف
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold bg-teal-700 text-white rounded-lg">
                ذخیره لید
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CSV IMPORT WIZARD MODAL */}
      {csvOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">ایمپورت گروهی لیدها از CSV (با پیش‌نمایش خطا و تکراری‌ها)</h3>
              <button type="button" onClick={() => setCsvOpen(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              سرستون‌های مجاز: <code className="font-mono">business_name, owner_name, phone, address, category, neighborhood, description</code>
            </p>
            <div className="flex items-center gap-2">
              <label className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                انتخاب فایل CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setCsvText(await f.text());
                  }}
                />
              </label>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await apiFetch<NonNullable<typeof csvPreview>>('/api/admin/leads/import/preview', {
                      method: 'POST',
                      body: JSON.stringify({ csv: csvText }),
                    });
                    setCsvPreview(res);
                  } catch (err) {
                    onFeedback(err instanceof Error ? err.message : 'خطا در پیش‌نمایش CSV');
                  }
                }}
                className="px-3.5 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg"
              >
                بررسی و پیش‌نمایش خطاها
              </button>
            </div>
            <textarea
              dir="ltr"
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={'business_name,owner_name,phone,address,category,neighborhood\nکافه نمونه قم,علی رضایی,09123456789,صفائیه کوچه ۱۰,cafe-restaurant,safaeieh'}
              className="w-full p-3 text-xs font-mono border border-slate-200 rounded-lg"
            />

            {csvPreview && (
              <div className="space-y-3 border-t border-slate-200 pt-3">
                <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                    کل ردیف‌ها: <strong>{faNum(csvPreview.totalRows)}</strong>
                  </div>
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg">
                    معتبر جهت ثبت: <strong>{faNum(csvPreview.validRows.length)}</strong>
                  </div>
                  <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-900 rounded-lg">
                    ردشده / تکراری: <strong>{faNum(csvPreview.rejectedRows.length)}</strong>
                  </div>
                </div>

                {csvPreview.rejectedRows.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-rose-800">گزارش ردیف‌های ردشده</span>
                      <button
                        type="button"
                        onClick={downloadRejectedCsv}
                        className="text-xs font-semibold text-teal-800 hover:underline"
                      >
                        دانلود گزارش ردیف‌های ردشده (CSV)
                      </button>
                    </div>
                    <div className="max-h-36 overflow-y-auto border border-rose-200 rounded-lg divide-y divide-rose-100 text-[11px]">
                      {csvPreview.rejectedRows.map((rej, idx) => (
                        <div key={idx} className="p-2 flex items-center justify-between gap-2">
                          <span className="font-mono text-slate-600">ردیف {faNum(rej.rowNumber)}</span>
                          <span className="text-rose-800 flex-1">{rej.reason}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={csvPreview.validRows.length === 0}
                    onClick={async () => {
                      try {
                        const r = await apiFetch<{ message: string }>('/api/admin/leads/import/commit', {
                          method: 'POST',
                          body: JSON.stringify({ csv: csvText }),
                        });
                        onFeedback(r.message);
                        setCsvOpen(false);
                        setCsvText('');
                        setCsvPreview(null);
                        await loadLeads();
                      } catch (err) {
                        onFeedback(err instanceof Error ? err.message : 'خطا در ایمپورت نهایی');
                      }
                    }}
                    className="px-4 py-2 text-xs font-semibold bg-teal-700 disabled:opacity-40 text-white rounded-lg"
                  >
                    تأیید و واردکردن {faNum(csvPreview.validRows.length)} لید معتبر
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PRIORITY SCORING CONFIG MODAL */}
      {scoreModalOpen && scoreDraft && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">تنظیم فرمول شفاف امتیازدهی لید (Priority Score)</h3>
              <button type="button" onClick={() => setScoreModalOpen(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="font-bold text-slate-700">وزن کامل‌بودن اطلاعات</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {Object.entries(scoreDraft.completeness).map(([k, v]) => (
                  <label key={k} className="block p-2 border border-slate-200 rounded-lg">
                    <span className="text-slate-500 block mb-1">{k}</span>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      dir="ltr"
                      value={v}
                      onChange={(e) =>
                        setScoreDraft({
                          ...scoreDraft,
                          completeness: { ...scoreDraft.completeness, [k]: Number(e.target.value) },
                        })
                      }
                      className="w-full px-2 py-1 border border-slate-200 rounded"
                    />
                  </label>
                ))}
              </div>
              <div className="font-bold text-slate-700">وزن منبع جذب</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Object.entries(scoreDraft.source_weights).map(([k, v]) => (
                  <label key={k} className="block p-2 border border-slate-200 rounded-lg">
                    <span className="text-slate-500 block mb-1">{SOURCE_LABELS[k] || k}</span>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      dir="ltr"
                      value={v}
                      onChange={(e) =>
                        setScoreDraft({
                          ...scoreDraft,
                          source_weights: { ...scoreDraft.source_weights, [k]: Number(e.target.value) },
                        })
                      }
                      className="w-full px-2 py-1 border border-slate-200 rounded"
                    />
                  </label>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setScoreModalOpen(false)} className="px-4 py-2 text-xs border border-slate-200 rounded-lg">
                انصراف
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const r = await apiFetch<{ message: string }>('/api/admin/leads/scoring-config', {
                      method: 'PUT',
                      body: JSON.stringify({ ...scoreDraft, recalculate_existing: true }),
                    });
                    onFeedback(r.message);
                    setScoreModalOpen(false);
                    await loadLeads();
                  } catch (err) {
                    onFeedback(err instanceof Error ? err.message : 'خطا در ذخیره فرمول');
                  }
                }}
                className="px-4 py-2 text-xs font-semibold bg-teal-700 text-white rounded-lg"
              >
                ذخیره و بازمحاسبه لیدها
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PIPELINE STAGES CONFIG MODAL */}
      {stagesModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">تنظیم مراحل و قوانین انتقال پایپ‌لاین</h3>
              <button type="button" onClick={() => setStagesModalOpen(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              {stagesDraft.map((st, idx) => (
                <div key={st.code} className="p-3 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-500 w-28 shrink-0" dir="ltr">
                      {st.code}
                    </span>
                    <input
                      value={st.title}
                      onChange={(e) => {
                        const copy = [...stagesDraft];
                        copy[idx] = { ...copy[idx], title: e.target.value };
                        setStagesDraft(copy);
                      }}
                      className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-lg font-semibold"
                    />
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 shrink-0">
                      <input
                        type="checkbox"
                        checked={st.requires_reason === 1}
                        onChange={(e) => {
                          const copy = [...stagesDraft];
                          copy[idx] = { ...copy[idx], requires_reason: e.target.checked ? 1 : 0 };
                          setStagesDraft(copy);
                        }}
                      />
                      دلیل اجباری
                    </label>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        const copy = [...stagesDraft];
                        [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                        setStagesDraft(copy);
                      }}
                      className="p-1 border border-slate-200 rounded disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === stagesDraft.length - 1}
                      onClick={() => {
                        const copy = [...stagesDraft];
                        [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                        setStagesDraft(copy);
                      }}
                      className="p-1 border border-slate-200 rounded disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-600">
                    <span className="font-semibold">انتقال‌های مجاز:</span>
                    {stagesDraft
                      .filter((other) => other.code !== st.code)
                      .map((other) => {
                        const checked = st.allowed_next_codes.includes(other.code);
                        return (
                          <label key={other.code} className="inline-flex items-center gap-1 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const copy = [...stagesDraft];
                                const next = e.target.checked
                                  ? [...st.allowed_next_codes, other.code]
                                  : st.allowed_next_codes.filter((c) => c !== other.code);
                                copy[idx] = { ...copy[idx], allowed_next_codes: next };
                                setStagesDraft(copy);
                              }}
                            />
                            {other.title}
                          </label>
                        );
                      })}
                  </div>
                </div>
              ))}

              {/* Add Custom Stage */}
              <div className="p-3 bg-slate-50 border border-dashed border-slate-300 rounded-xl flex flex-wrap gap-2 items-center">
                <input
                  dir="ltr"
                  placeholder="کد انگلیسی (مثلاً follow_up)"
                  value={newStageCode}
                  onChange={(e) => setNewStageCode(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                  className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                />
                <input
                  placeholder="عنوان فارسی مرحله جدید"
                  value={newStageTitle}
                  onChange={(e) => setNewStageTitle(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newStageCode.length < 2 || newStageTitle.trim().length < 2) return;
                    if (stagesDraft.some((s) => s.code === newStageCode)) return;
                    setStagesDraft([
                      ...stagesDraft,
                      {
                        id: 0,
                        uuid: '',
                        code: newStageCode,
                        title: newStageTitle.trim(),
                        sort_order: (stagesDraft.length + 1) * 10,
                        kind: 'open',
                        requires_reason: 0,
                        allowed_next_codes: ['lost', 'blocked'],
                        color: 'indigo',
                      },
                    ]);
                    setNewStageCode('');
                    setNewStageTitle('');
                  }}
                  className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold"
                >
                  + افزودن مرحله
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setStagesModalOpen(false)} className="px-4 py-2 text-xs border border-slate-200 rounded-lg">
                انصراف
              </button>
              <button type="button" onClick={() => void savePipelineStages()} className="px-4 py-2 text-xs font-semibold bg-teal-700 text-white rounded-lg">
                ذخیره تغییرات پایپ‌لاین
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. BRANCHES MODERATION TAB (Approve / Reject Pending Branches)
// ============================================================================

export function BranchesModerationTab({
  locale,
  onFeedback,
}: {
  locale: Locale;
  onFeedback: (msg: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [items, setItems] = useState<
    Array<{
      id: number;
      uuid: string;
      title: string;
      manager_name: string;
      phone: string;
      address: string;
      neighborhood: string;
      status: string;
      reject_reason: string;
      place_title?: string;
      place_slug?: string;
      owner_brand?: string;
      owner_name?: string;
      reviewer_name?: string;
      reviewed_at?: string;
      updated_at?: string;
    }>
  >([]);
  const [rejectModal, setRejectModal] = useState<{ id: number; title: string; reason: string } | null>(null);

  const loadBranches = async () => {
    try {
      const res = await apiFetch<{ items: typeof items }>(`/api/admin/branches?status=${statusFilter}`);
      setItems(res.items);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در دریافت لیست شعبه‌ها');
    }
  };

  useEffect(() => {
    void loadBranches();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">صف بررسی و تأیید شعب کسب‌وکارها</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            هر ایجاد یا ویرایش شعبه توسط مالک به وضعیت «در انتظار بررسی» برمی‌گردد و تا تأیید مدیر منتشر نمی‌شود.
          </p>
        </div>
        <div className="inline-flex p-1 bg-slate-100 border border-slate-200 rounded-lg text-xs">
          {(
            [
              ['pending', 'در انتظار بررسی'],
              ['approved', 'تأییدشده'],
              ['rejected', 'ردشده'],
              ['all', 'همه'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setStatusFilter(k)}
              className={`px-3 py-1.5 rounded-md font-semibold ${
                statusFilter === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500">شعبه‌ای با این وضعیت یافت نشد.</div>
      ) : (
        <div className="divide-y divide-slate-100">
          {items.map((br) => (
            <div key={br.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Building2 className="w-4 h-4 text-teal-700" />
                  <strong className="text-sm text-slate-900">{br.title}</strong>
                  <span
                    className={`font-bold ${
                      br.status === 'approved'
                        ? 'text-emerald-700'
                        : br.status === 'rejected'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {br.status === 'approved' ? 'تأیید و منتشرشده' : br.status === 'rejected' ? 'ردشده' : 'در انتظار بررسی'}
                  </span>
                </div>
                <div className="text-slate-600">
                  برند/مالک: <strong>{br.owner_brand || br.owner_name || '—'}</strong>
                  {br.place_title && br.place_slug && (
                    <>
                      {' · '}مکان:{' '}
                      <Link to={`/place/${br.place_slug}`} className="text-teal-800 hover:underline font-semibold">
                        {br.place_title}
                      </Link>
                    </>
                  )}
                  {br.manager_name && <> · مدیر شعبه: {br.manager_name}</>}
                </div>
                <div className="text-slate-500">
                  نشانی: {br.address} {br.phone ? `· تلفن: ${br.phone}` : ''}
                </div>
                {br.reject_reason && <div className="text-rose-700 font-semibold">دلیل رد: {br.reject_reason}</div>}
                {br.reviewed_at && (
                  <div className="text-[11px] text-slate-400">
                    بررسی توسط {br.reviewer_name || 'مدیر'} در {formatJalaliDateTime(br.reviewed_at, locale)}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {br.status !== 'approved' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await apiFetch<{ message: string }>(`/api/admin/branches/${br.id}/decision`, {
                        method: 'PATCH',
                        body: JSON.stringify({ decision: 'approved' }),
                      });
                      onFeedback(r.message);
                      await loadBranches();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg"
                  >
                    <Check className="w-3.5 h-3.5" />
                    تأیید و انتشار
                  </button>
                )}
                {br.status !== 'rejected' && (
                  <button
                    type="button"
                    onClick={() => setRejectModal({ id: br.id, title: br.title, reason: '' })}
                    className="inline-flex items-center gap-1 px-3 py-2 border border-rose-300 text-rose-700 hover:bg-rose-50 font-semibold rounded-lg"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    رد با دلیل
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {rejectModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const r = await apiFetch<{ message: string }>(`/api/admin/branches/${rejectModal.id}/decision`, {
                  method: 'PATCH',
                  body: JSON.stringify({ decision: 'rejected', reject_reason: rejectModal.reason }),
                });
                onFeedback(r.message);
                setRejectModal(null);
                await loadBranches();
              } catch (err) {
                onFeedback(err instanceof Error ? err.message : 'خطا در ثبت رد شعبه');
              }
            }}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-900">رد شعبه «{rejectModal.title}»</h3>
            <textarea
              required
              minLength={3}
              rows={3}
              value={rejectModal.reason}
              onChange={(e) => setRejectModal({ ...rejectModal, reason: e.target.value })}
              placeholder="دلیل رد شعبه جهت نمایش به مالک کسب‌وکار..."
              className="w-full p-3 text-xs border border-slate-200 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectModal(null)} className="px-4 py-2 text-xs border border-slate-200 rounded-lg">
                انصراف
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold bg-rose-700 text-white rounded-lg">
                ثبت رد شعبه
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. OWNERSHIP CLAIMS TAB
// ============================================================================

export function OwnershipClaimsTab({
  locale,
  onFeedback,
}: {
  locale: Locale;
  onFeedback: (msg: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [items, setItems] = useState<
    Array<{
      id: number;
      uuid: string;
      place_id: number;
      place_title: string;
      place_slug: string;
      claimant_name: string;
      claimant_phone_e164: string;
      evidence_note?: string;
      notes?: string;
      status: string;
      decision_note: string;
      reviewer_name?: string;
      reviewed_at?: string;
      created_at: string;
    }>
  >([]);
  const [rejectModal, setRejectModal] = useState<{ id: number; title: string; note: string } | null>(null);

  const loadClaims = async () => {
    try {
      const res = await apiFetch<{ items: typeof items }>(`/api/admin/claims?status=${statusFilter}`);
      setItems(res.items);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در دریافت ادعاهای مالکیت');
    }
  };

  useEffect(() => {
    void loadClaims();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">بررسی درخواست‌های ادعای مالکیت (Claims)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            تأیید ادعای مالکیت به‌صورت اتمیک مالک را به مکان متصل می‌کند و تیکت مرتبط را می‌بندد.
          </p>
        </div>
        <div className="inline-flex p-1 bg-slate-100 border border-slate-200 rounded-lg text-xs">
          {(
            [
              ['pending', 'در انتظار بررسی'],
              ['approved', 'تأییدشده'],
              ['rejected', 'ردشده'],
              ['all', 'همه'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setStatusFilter(k)}
              className={`px-3 py-1.5 rounded-md font-semibold ${
                statusFilter === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500">ادعای مالکیتی در این وضعیت ثبت نشده است.</div>
      ) : (
        <div className="divide-y divide-slate-100">
          {items.map((cl) => (
            <div key={cl.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/place/${cl.place_slug}`} className="text-sm font-bold text-slate-900 hover:text-teal-800">
                    {cl.place_title}
                  </Link>
                  <span
                    className={`font-bold ${
                      cl.status === 'approved'
                        ? 'text-emerald-700'
                        : cl.status === 'rejected'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {cl.status === 'approved' ? 'تأییدشده' : cl.status === 'rejected' ? 'ردشده' : 'در انتظار بررسی'}
                  </span>
                </div>
                <div className="text-slate-600">
                  متقاضی: <strong>{cl.claimant_name}</strong> · تلفن:{' '}
                  <span dir="ltr" className="font-mono">
                    {cl.claimant_phone_e164}
                  </span>
                </div>
                {(cl.evidence_note || cl.notes) && <p className="text-slate-500">{cl.evidence_note || cl.notes}</p>}
                {cl.decision_note && <div className="text-slate-700 font-semibold">نتیجه بررسی: {cl.decision_note}</div>}
                <div className="text-[11px] text-slate-400">
                  ثبت در {formatJalaliDateTime(cl.created_at, locale)}
                  {cl.reviewed_at && ` · بررسی توسط ${cl.reviewer_name || 'مدیر'} در ${formatJalaliDateTime(cl.reviewed_at, locale)}`}
                </div>
              </div>

              {cl.status === 'pending' && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const r = await apiFetch<{ message: string }>(`/api/admin/claims/${cl.id}/decision`, {
                          method: 'PATCH',
                          body: JSON.stringify({ decision: 'approved' }),
                        });
                        onFeedback(r.message);
                        await loadClaims();
                      } catch (err) {
                        onFeedback(err instanceof Error ? err.message : 'خطا در تأیید ادعای مالکیت');
                      }
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 bg-teal-700 text-white font-semibold rounded-lg"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    تأیید و اتصال مالک
                  </button>
                  <button
                    type="button"
                    onClick={() => setRejectModal({ id: cl.id, title: cl.place_title, note: '' })}
                    className="px-3 py-2 border border-rose-300 text-rose-700 font-semibold rounded-lg"
                  >
                    رد ادعا
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {rejectModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const r = await apiFetch<{ message: string }>(`/api/admin/claims/${rejectModal.id}/decision`, {
                  method: 'PATCH',
                  body: JSON.stringify({ decision: 'rejected', decision_note: rejectModal.note }),
                });
                onFeedback(r.message);
                setRejectModal(null);
                await loadClaims();
              } catch (err) {
                onFeedback(err instanceof Error ? err.message : 'خطا در رد ادعا');
              }
            }}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-900">رد ادعای مالکیت «{rejectModal.title}»</h3>
            <textarea
              required
              minLength={3}
              rows={3}
              value={rejectModal.note}
              onChange={(e) => setRejectModal({ ...rejectModal, note: e.target.value })}
              placeholder="توضیح دلیل رد ادعای مالکیت..."
              className="w-full p-3 text-xs border border-slate-200 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectModal(null)} className="px-4 py-2 text-xs border border-slate-200 rounded-lg">
                انصراف
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold bg-rose-700 text-white rounded-lg">
                ثبت رد ادعا
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 4. BLOCKED BUSINESSES REGISTRY PANEL (Mounted inside Owners Tab)
// ============================================================================

export function BlockedBusinessesPanel({
  user,
  locale,
  onFeedback,
  onChanged,
}: {
  user: AuthUser;
  locale: Locale;
  onFeedback: (msg: string) => void;
  onChanged?: () => void;
}) {
  const [items, setItems] = useState<
    Array<{
      id: number;
      uuid: string;
      business_name: string;
      phone_e164: string;
      reason: string;
      is_active: number;
      blocked_by_name?: string;
      blocked_at: string;
    }>
  >([]);
  const [form, setForm] = useState({ business_name: '', phone: '', reason: '' });
  const canBlock = hasPermission(user, 'owner.block');

  const loadBlocked = async () => {
    try {
      const res = await apiFetch<{ items: typeof items }>('/api/admin/blocked-businesses');
      setItems(res.items);
    } catch {
      // ignore if user lacks read
    }
  };

  useEffect(() => {
    void loadBlocked();
  }, []);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Ban className="w-4 h-4 text-rose-700" />
        <h3 className="text-sm font-bold text-slate-900">فهرست کسب‌وکارهای مسدودشده (Blocked Businesses)</h3>
      </div>

      {canBlock && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const r = await apiFetch<{ message: string }>('/api/admin/blocked-businesses', {
                method: 'POST',
                body: JSON.stringify(form),
              });
              onFeedback(r.message);
              setForm({ business_name: '', phone: '', reason: '' });
              await loadBlocked();
              onChanged?.();
            } catch (err) {
              onFeedback(err instanceof Error ? err.message : 'خطا در ثبت مسدودی');
            }
          }}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs"
        >
          <input
            required
            placeholder="نام کسب‌وکار"
            value={form.business_name}
            onChange={(e) => setForm({ ...form, business_name: e.target.value })}
            className="px-3 py-2 border border-slate-200 rounded-lg"
          />
          <input
            dir="ltr"
            placeholder="تلفن (اختیاری)"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="px-3 py-2 border border-slate-200 rounded-lg"
          />
          <input
            required
            minLength={3}
            placeholder="دلیل مسدودسازی *"
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            className="px-3 py-2 border border-slate-200 rounded-lg"
          />
          <button type="submit" className="px-3 py-2 bg-rose-700 text-white font-semibold rounded-lg">
            ثبت مسدودسازی
          </button>
        </form>
      )}

      {items.length === 0 ? (
        <p className="text-xs text-slate-500">مورد مسدودی ثبت نشده است.</p>
      ) : (
        <div className="divide-y divide-slate-100 text-xs">
          {items.map((b) => (
            <div key={b.id} className="py-3 flex items-center justify-between gap-3">
              <div>
                <strong className="text-slate-900">{b.business_name}</strong>{' '}
                {b.phone_e164 && (
                  <span dir="ltr" className="font-mono text-slate-500">
                    ({b.phone_e164})
                  </span>
                )}
                <div className="text-rose-700 mt-0.5">دلیل: {b.reason}</div>
                <div className="text-[11px] text-slate-400">
                  توسط {b.blocked_by_name || 'سیستم'} · {formatJalaliDateTime(b.blocked_at, locale)}
                </div>
              </div>
              <div className="shrink-0">
                {b.is_active === 1 ? (
                  canBlock ? (
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await apiFetch<{ message: string }>(`/api/admin/blocked-businesses/${b.id}/unblock`, {
                          method: 'PATCH',
                        });
                        onFeedback(r.message);
                        await loadBlocked();
                        onChanged?.();
                      }}
                      className="px-3 py-1.5 border border-emerald-300 text-emerald-800 rounded-lg font-semibold"
                    >
                      رفع مسدودی
                    </button>
                  ) : (
                    <span className="text-rose-700 font-bold">مسدود فعال</span>
                  )
                ) : (
                  <span className="text-slate-400">رفع‌شده</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
