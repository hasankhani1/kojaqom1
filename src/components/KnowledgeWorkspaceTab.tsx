import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Building,
  CheckCircle2,
  Clock,
  FileCheck2,
  Globe2,
  History,
  ImagePlus,
  Plus,
  RotateCcw,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { formatJalaliDateTime, Locale } from '../i18n';
import { apiFetch, AuthUser, faNum, hasPermission } from '../lib/api';

interface TabProps {
  user: AuthUser;
  locale: Locale;
  onFeedback: (msg: string) => void;
}

interface KnowledgePlaceRow {
  id: number;
  uuid: string;
  slug: string;
  title: string;
  excerpt: string;
  kind_id: number | null;
  kind_code: string | null;
  kind_title_fa: string | null;
  kind_color: string | null;
  organization_name: string | null;
  editorial_status: string;
  last_verified_at: string | null;
  verified_by_name: string | null;
  sources_count: number;
  revisions_count: number;
  is_stale: boolean;
  translations: Record<string, string>;
  updated_at: string;
}

interface ChecklistItem {
  code: string;
  label_fa: string;
  required: boolean;
  passed: boolean;
  detail: string;
}

interface PlaceDossier {
  place: {
    id: number;
    slug: string;
    title: string;
    excerpt: string;
    description: string;
    address: string;
    phone: string;
    lat: number;
    lng: number;
    kind_id: number | null;
    kind_code: string | null;
    kind_title_fa: string | null;
    organization_id: number | null;
    organization_name: string | null;
    editorial_status: string;
    editorial_notes: string;
    last_verified_at: string | null;
    verified_by_name: string | null;
    allow_commercial_ads: boolean;
    cover_image: string;
  };
  field_values: Record<string, unknown>;
  translations: Array<{
    id: number;
    locale: 'fa' | 'ar' | 'en';
    title: string;
    excerpt: string;
    description: string;
    visiting_notes: string;
    status: 'draft' | 'review' | 'published';
    translator_name?: string;
    approver_name?: string;
  }>;
  sources: Array<{ link_id: number; id: number; title_fa: string; author: string; source_type: string; citation_note: string }>;
  persons: Array<{ link_id: number; id: number; full_name_fa: string; title_fa: string; relation_role: string }>;
  media: Array<{ link_id: number; id: number; media_type: string; url: string; alt_fa: string; license_type: string; exif_stripped: number }>;
  revisions: Array<{
    id: number;
    version_no: number;
    editorial_status: string;
    diff_json: string | null;
    change_summary: string;
    editor_name: string;
    created_at: string;
  }>;
  verifications: Array<{
    id: number;
    verifier_name: string;
    verification_method: string;
    notes: string;
    next_review_due_at: string;
    created_at: string;
  }>;
  checklist: {
    canPublish: boolean;
    score: number;
    totalRequired: number;
    passedRequired: number;
    items: ChecklistItem[];
  };
}

interface KindOption {
  id: number;
  code: string;
  layer: string;
  title_fa: string;
}

const STATUS_LABELS: Record<string, string> = {
  draft: 'پیش‌نویس (draft)',
  in_research: 'در حال پژوهش (in_research)',
  in_review: 'در صف بازبینی (in_review)',
  approved: 'تأییدشده (approved)',
  published: 'منتشرشده (published)',
  archived: 'بایگانی (archived)',
};

const NEXT_TRANSITIONS: Record<string, string[]> = {
  draft: ['in_research', 'in_review', 'archived'],
  in_research: ['in_review', 'draft', 'archived'],
  in_review: ['approved', 'in_research', 'archived'],
  approved: ['published', 'in_review', 'archived'],
  published: ['in_review', 'archived'],
  archived: ['draft'],
};

export function KnowledgeWorkspaceTab({ user, locale, onFeedback }: TabProps) {
  const [subTab, setSubTab] = useState<'places' | 'entities' | 'sources_glossary'>('places');
  const [statusFilter, setStatusFilter] = useState('');
  const [places, setPlaces] = useState<KnowledgePlaceRow[]>([]);
  const [staleCount, setStaleCount] = useState(0);
  const [kinds, setKinds] = useState<KindOption[]>([]);
  const [orgs, setOrgs] = useState<Array<{ id: number; slug: string; name_fa: string; org_type: string }>>([]);
  const [persons, setPersons] = useState<Array<{ id: number; slug: string; full_name_fa: string; title_fa: string; era: string }>>([]);
  const [sources, setSources] = useState<Array<{ id: number; title_fa: string; author: string; source_type: string; reliability_level: string }>>([]);
  const [glossary, setGlossary] = useState<Array<{ id: number; slug: string; term_fa: string; definition_fa: string; category: string; is_faq: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Selected Place Dossier
  const [dossier, setDossier] = useState<PlaceDossier | null>(null);
  const [expandedRev, setExpandedRev] = useState<number | null>(null);
  const [showCreatePlace, setShowCreatePlace] = useState(false);

  // Create Place form
  const [newPlace, setNewPlace] = useState({
    slug: '',
    title: '',
    excerpt: '',
    description: '',
    kind_id: '',
    organization_id: '',
    address: '',
  });

  // Verification form
  const [verifyMethod, setVerifyMethod] = useState<'field_visit' | 'steward_confirm' | 'official_source' | 'phone_check'>('official_source');
  const [verifyNotes, setVerifyNotes] = useState('');

  // Translation editor
  const [transLocale, setTransLocale] = useState<'fa' | 'ar' | 'en'>('ar');
  const [transForm, setTransForm] = useState({
    title: '',
    excerpt: '',
    description: '',
    visiting_notes: '',
    status: 'draft' as 'draft' | 'review' | 'published',
  });

  // Link source & person
  const [linkSourceId, setLinkSourceId] = useState('');
  const [linkSourceNote, setLinkSourceNote] = useState('');
  const [linkPersonId, setLinkPersonId] = useState('');
  const [linkPersonRole, setLinkPersonRole] = useState<'founder' | 'buried_here' | 'resident' | 'scholar' | 'architect' | 'related'>('related');

  // Media upload
  const [mediaAltFa, setMediaAltFa] = useState('');
  const [mediaCredit, setMediaCredit] = useState('');
  const [mediaLicense, setMediaLicense] = useState<'editorial_owned' | 'cc_by' | 'cc_by_sa' | 'public_domain' | 'steward_licensed'>('editorial_owned');

  // Entities / Sources / Glossary creation forms
  const [orgForm, setOrgForm] = useState({ slug: '', name_fa: '', org_type: 'cultural', official_phone: '' });
  const [personForm, setPersonForm] = useState({ slug: '', full_name_fa: '', title_fa: '', era: '', biography_fa: '' });
  const [sourceForm, setSourceForm] = useState({ title_fa: '', author: '', publisher: '', source_type: 'book', url: '' });
  const [glossForm, setGlossForm] = useState({ slug: '', term_fa: '', definition_fa: '', category: 'pilgrimage', is_faq: false });

  const canEditPlace = hasPermission(user, 'place.edit');
  const canPublishPlace = hasPermission(user, 'place.publish');
  const canVerify = hasPermission(user, 'knowledge.verify');
  const canEditTrans = hasPermission(user, 'translation.edit');
  const canPublishTrans = hasPermission(user, 'translation.publish');
  const canManageMedia = hasPermission(user, 'media.manage');
  const canManageRoutes = hasPermission(user, 'route.manage');
  const canManageContent = hasPermission(user, 'content.manage');

  const loadAll = async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?editorial_status=${encodeURIComponent(statusFilter)}` : '';
      const [plRes, regRes, orgRes, perRes, srcRes, gloRes] = await Promise.all([
        apiFetch<{ items: KnowledgePlaceRow[]; stale_count: number }>(`/api/admin/knowledge/places${qs}`),
        apiFetch<{ kinds: KindOption[] }>('/api/admin/field-registry'),
        apiFetch<{ items: typeof orgs }>('/api/admin/knowledge/organizations'),
        apiFetch<{ items: typeof persons }>('/api/admin/knowledge/persons'),
        apiFetch<{ items: typeof sources }>('/api/admin/knowledge/sources'),
        apiFetch<{ items: typeof glossary }>('/api/admin/knowledge/glossary'),
      ]);
      setPlaces(plRes.items);
      setStaleCount(plRes.stale_count);
      setKinds(regRes.kinds.filter((k) => k.layer === 'knowledge'));
      setOrgs(orgRes.items);
      setPersons(perRes.items);
      setSources(srcRes.items);
      setGlossary(gloRes.items);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری فضای تحریریه دانش');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const openDossier = async (placeId: number) => {
    try {
      const res = await apiFetch<PlaceDossier>(`/api/admin/knowledge/places/${placeId}`);
      setDossier(res);
      const existing = res.translations.find((t) => t.locale === transLocale);
      setTransForm({
        title: existing?.title || '',
        excerpt: existing?.excerpt || '',
        description: existing?.description || '',
        visiting_notes: existing?.visiting_notes || '',
        status: existing?.status || 'draft',
      });
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در دریافت پرونده مکان');
    }
  };

  const selectTransLocale = (loc: 'fa' | 'ar' | 'en') => {
    setTransLocale(loc);
    if (!dossier) return;
    const existing = dossier.translations.find((t) => t.locale === loc);
    setTransForm({
      title: existing?.title || (loc === 'fa' ? dossier.place.title : ''),
      excerpt: existing?.excerpt || (loc === 'fa' ? dossier.place.excerpt : ''),
      description: existing?.description || (loc === 'fa' ? dossier.place.description : ''),
      visiting_notes: existing?.visiting_notes || '',
      status: existing?.status || 'draft',
    });
  };

  const createKnowledgePlace = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch<{ id: number; message: string }>('/api/admin/knowledge/places', {
        method: 'POST',
        body: JSON.stringify({
          slug: newPlace.slug,
          title: newPlace.title,
          excerpt: newPlace.excerpt,
          description: newPlace.description,
          kind_id: Number(newPlace.kind_id),
          organization_id: newPlace.organization_id ? Number(newPlace.organization_id) : null,
          address: newPlace.address,
        }),
      });
      onFeedback(res.message);
      setShowCreatePlace(false);
      setNewPlace({ slug: '', title: '', excerpt: '', description: '', kind_id: '', organization_id: '', address: '' });
      await loadAll();
      await openDossier(res.id);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در ایجاد مکان دانش');
    } finally {
      setBusy(false);
    }
  };

  const transitionPlace = async (toStatus: string) => {
    if (!dossier) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/knowledge/places/${dossier.place.id}/transition`, {
        method: 'POST',
        body: JSON.stringify({ to_status: toStatus }),
      });
      onFeedback(res.message);
      await loadAll();
      await openDossier(dossier.place.id);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'انتقال وضعیت مجاز نبود');
    } finally {
      setBusy(false);
    }
  };

  const verifyPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dossier) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/knowledge/places/${dossier.place.id}/verify`, {
        method: 'POST',
        body: JSON.stringify({ method: verifyMethod, notes: verifyNotes }),
      });
      setVerifyNotes('');
      onFeedback(res.message);
      await loadAll();
      await openDossier(dossier.place.id);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در ثبت راستی‌آزمایی');
    } finally {
      setBusy(false);
    }
  };

  const saveTranslation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dossier) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>(
        `/api/admin/knowledge/places/${dossier.place.id}/translations/${transLocale}`,
        {
          method: 'PUT',
          body: JSON.stringify(transForm),
        }
      );
      onFeedback(res.message);
      await loadAll();
      await openDossier(dossier.place.id);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در ذخیره ترجمه');
    } finally {
      setBusy(false);
    }
  };

  const rollbackVersion = async (versionNo: number) => {
    if (!dossier) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/knowledge/places/${dossier.place.id}/rollback`, {
        method: 'POST',
        body: JSON.stringify({ version_no: versionNo }),
      });
      onFeedback(res.message);
      await loadAll();
      await openDossier(dossier.place.id);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در بازگردانی نسخه');
    } finally {
      setBusy(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !dossier) return;
    if (mediaAltFa.trim().length < 3) {
      onFeedback('پیش از انتخاب فایل، متن جایگزین فارسی (Alt) را وارد کنید.');
      return;
    }
    setBusy(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('خواندن فایل ناموفق بود'));
        reader.readAsDataURL(file);
      });
      const res = await apiFetch<{ message: string; removed_metadata_bytes: number }>('/api/admin/knowledge/media/upload', {
        method: 'POST',
        body: JSON.stringify({
          place_id: dossier.place.id,
          media_type: file.type.startsWith('audio/') ? 'audio_guide' : 'image',
          base64_data: base64,
          alt_fa: mediaAltFa.trim(),
          credit_author: mediaCredit.trim(),
          license_type: mediaLicense,
          is_cover: dossier.media.length === 0,
        }),
      });
      setMediaAltFa('');
      setMediaCredit('');
      onFeedback(`${res.message} (${faNum(res.removed_metadata_bytes)} بایت فراداده حذف شد)`);
      await openDossier(dossier.place.id);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در بارگذاری رسانه');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  if (loading) {
    return <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />;
  }

  return (
    <div className="space-y-5">
      {/* Header & Sub-navigation */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-teal-700" />
            <span>میز تحریریه و مرجع دانش شهر قم (لایه ۱)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            گردش‌کار انتشار تحریریه، چک‌لیست اعتماد و منبع، ترجمه سه‌زبانه (fa/ar/en)، نسخه‌بندی با بازگردانی و حذف EXIF تصاویر
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          {(
            [
              ['places', 'مکان‌های دانش و تحریریه'],
              ['entities', 'نهادها و شخصیت‌ها'],
              ['sources_glossary', 'منابع و واژه‌نامه'],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSubTab(k)}
              className={`px-3 py-1.5 rounded-lg border whitespace-nowrap ${
                subTab === k ? 'bg-teal-700 text-white border-teal-700' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Stale Content Warning Banner (> 12 months unverified) */}
      {staleCount > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-center justify-between gap-3 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>هشدار محتوای نیازمند بازبینی:</strong> {faNum(staleCount)} مکان منتشرشده در لایه دانش بیش از ۱۲ ماه است که راستی‌آزمایی نشده‌اند.
            </span>
          </div>
        </div>
      )}

      {/* SUB-TAB 1: KNOWLEDGE PLACES & EDITORIAL DOSSIER */}
      {subTab === 'places' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">همه وضعیت‌های تحریریه ({faNum(places.length)})</option>
                  {Object.entries(STATUS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
              {canEditPlace && (
                <button
                  type="button"
                  onClick={() => setShowCreatePlace((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showCreatePlace ? 'بستن فرم' : 'ایجاد مکان دانش جدید'}</span>
                </button>
              )}
            </div>

            {showCreatePlace && canEditPlace && (
              <form onSubmit={createKnowledgePlace} className="p-4 border border-slate-200 rounded-xl space-y-3 text-xs bg-slate-50/50">
                <div className="font-bold text-slate-900">ثبت پیش‌نویس جدید در لایه دانش (شروع از وضعیت draft)</div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    type="text"
                    dir="ltr"
                    required
                    pattern="[a-z0-9][a-z0-9-]{1,90}"
                    value={newPlace.slug}
                    onChange={(e) => setNewPlace({ ...newPlace, slug: e.target.value })}
                    placeholder="slug (e.g. feyziyeh-school)"
                    className="px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono"
                  />
                  <input
                    type="text"
                    required
                    value={newPlace.title}
                    onChange={(e) => setNewPlace({ ...newPlace, title: e.target.value })}
                    placeholder="عنوان فارسی مکان (مثال: مدرسه علمیه فیضیه)"
                    className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  />
                  <select
                    required
                    value={newPlace.kind_id}
                    onChange={(e) => setNewPlace({ ...newPlace, kind_id: e.target.value })}
                    className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">انتخاب نوع مکان دانش...</option>
                    {kinds.map((k) => (
                      <option key={k.id} value={String(k.id)}>{k.title_fa}</option>
                    ))}
                  </select>
                  <select
                    value={newPlace.organization_id}
                    onChange={(e) => setNewPlace({ ...newPlace, organization_id: e.target.value })}
                    className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">نهاد متولی (اختیاری)...</option>
                    {orgs.map((o) => (
                      <option key={o.id} value={String(o.id)}>{o.name_fa}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newPlace.address}
                    onChange={(e) => setNewPlace({ ...newPlace, address: e.target.value })}
                    placeholder="نشانی دقیق در شهر قم"
                    className="px-3 py-2 border border-slate-200 rounded-lg bg-white md:col-span-2"
                  />
                  <input
                    type="text"
                    value={newPlace.excerpt}
                    onChange={(e) => setNewPlace({ ...newPlace, excerpt: e.target.value })}
                    placeholder="چکیده یک‌خطی"
                    className="px-3 py-2 border border-slate-200 rounded-lg bg-white md:col-span-3"
                  />
                  <textarea
                    rows={3}
                    value={newPlace.description}
                    onChange={(e) => setNewPlace({ ...newPlace, description: e.target.value })}
                    placeholder="متن کامل پژوهشی و معرفی (حداقل ۴۰ کاراکتر برای انتشار)"
                    className="p-2.5 border border-slate-200 rounded-lg bg-white md:col-span-3"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg"
                  >
                    ثبت پیش‌نویس (نسخه ۱)
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 px-2">مکان و نوع</th>
                    <th className="py-2 px-2">وضعیت تحریریه</th>
                    <th className="py-2 px-2">آخرین راستی‌آزمایی</th>
                    <th className="py-2 px-2">ترجمه‌ها</th>
                    <th className="py-2 px-2">منابع / نسخه‌ها</th>
                    <th className="py-2 px-2">پرونده</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {places.map((p) => (
                    <tr key={p.id} className={dossier?.place.id === p.id ? 'bg-teal-50/60' : 'hover:bg-slate-50/70'}>
                      <td className="py-2.5 px-2">
                        <div className="font-bold text-slate-900">{p.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {p.kind_title_fa || '—'}
                          {p.organization_name ? ` · ${p.organization_name}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 font-semibold text-slate-800">
                        {STATUS_LABELS[p.editorial_status] || p.editorial_status}
                      </td>
                      <td className="py-2.5 px-2 tabular-nums">
                        {p.last_verified_at ? (
                          <span className={p.is_stale ? 'text-amber-700 font-semibold' : 'text-emerald-700'}>
                            {formatJalaliDateTime(p.last_verified_at, locale)}
                          </span>
                        ) : (
                          <span className="text-rose-700 font-semibold">راستی‌آزمایی نشده</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-[11px]" dir="ltr">
                        {(['fa', 'ar', 'en'] as const)
                          .map((loc) => `${loc}:${p.translations[loc] || '—'}`)
                          .join(' · ')}
                      </td>
                      <td className="py-2.5 px-2 tabular-nums text-slate-600">
                        {faNum(p.sources_count)} منبع · {faNum(p.revisions_count)} نسخه
                      </td>
                      <td className="py-2.5 px-2">
                        <button
                          type="button"
                          onClick={() => void openDossier(p.id)}
                          className="px-2.5 py-1 border border-slate-300 hover:bg-slate-100 rounded-md font-semibold text-slate-800"
                        >
                          باز کردن پرونده
                        </button>
                      </td>
                    </tr>
                  ))}
                  {places.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        هیچ مکان دانشی با این فیلتر یافت نشد.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* EDITORIAL DOSSIER DETAIL VIEW */}
          {dossier && (
            <div className="space-y-5">
              {/* Workflow & Publish Checklist */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{dossier.place.title}</h3>
                      <div className="text-xs text-slate-500 mt-0.5">
                        وضعیت فعلی: <strong className="text-teal-800">{STATUS_LABELS[dossier.place.editorial_status]}</strong>
                        {!dossier.place.allow_commercial_ads && ' · بدون تبلیغات تجاری در بدنه اصلی'}
                      </div>
                    </div>
                    <div className="text-xs font-bold tabular-nums text-slate-800">
                      آمادگی انتشار: {faNum(dossier.checklist.score)}٪
                    </div>
                  </div>

                  {/* Checklist Items */}
                  <div className="divide-y divide-slate-100 text-xs">
                    {dossier.checklist.items.map((item) => (
                      <div key={item.code} className="py-2 flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2">
                          {item.passed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className="font-semibold text-slate-900">{item.label_fa}</div>
                            <div className="text-slate-500">{item.detail}</div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Valid State Transitions */}
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-slate-500 font-semibold">انتقال گردش‌کار:</span>
                    {(NEXT_TRANSITIONS[dossier.place.editorial_status] || []).map((nextSt) => {
                      const needsPub = nextSt === 'approved' || nextSt === 'published' || nextSt === 'archived';
                      const allowed = needsPub ? canPublishPlace : canEditPlace;
                      return (
                        <button
                          key={nextSt}
                          type="button"
                          disabled={busy || !allowed}
                          onClick={() => void transitionPlace(nextSt)}
                          className={`px-3 py-1.5 rounded-lg font-semibold border disabled:opacity-40 ${
                            nextSt === 'published'
                              ? 'bg-teal-700 text-white border-teal-700 hover:bg-teal-800'
                              : 'border-slate-300 text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          ← {STATUS_LABELS[nextSt]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Verification & Freshness Card */}
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <FileCheck2 className="w-4 h-4 text-teal-700" />
                    <span>راستی‌آزمایی و تاریخ بازبینی</span>
                  </h4>
                  <div className="text-xs text-slate-600 space-y-1">
                    <div>
                      آخرین راستی‌آزمایی:{' '}
                      <strong className="tabular-nums text-slate-900">
                        {formatJalaliDateTime(dossier.place.last_verified_at, locale)}
                      </strong>
                    </div>
                    <div>ویراستار تاییدکننده: <strong>{dossier.place.verified_by_name || 'تحریریه کجاقم'}</strong></div>
                  </div>
                  {canVerify && (
                    <form onSubmit={verifyPlace} className="space-y-2.5 text-xs pt-2 border-t border-slate-100">
                      <select
                        value={verifyMethod}
                        onChange={(e) => setVerifyMethod(e.target.value as typeof verifyMethod)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="official_source">تطبیق با منبع رسمی / کتاب مرجع</option>
                        <option value="steward_confirm">تایید رسمی نهاد متولی</option>
                        <option value="field_visit">بازدید میدانی کارشناس کجاقم</option>
                        <option value="phone_check">استعلام تلفنی معتبر</option>
                      </select>
                      <input
                        type="text"
                        required
                        minLength={3}
                        value={verifyNotes}
                        onChange={(e) => setVerifyNotes(e.target.value)}
                        placeholder="شرح کوتاه نتیجه راستی‌آزمایی..."
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg"
                      >
                        ثبت راستی‌آزمایی جدید (اعتبار ۱۲ ماه)
                      </button>
                    </form>
                  )}
                  <div className="divide-y divide-slate-100 text-[11px] max-h-36 overflow-y-auto">
                    {dossier.verifications.map((v) => (
                      <div key={v.id} className="py-1.5 flex items-center justify-between gap-2">
                        <span className="text-slate-700 truncate">{v.verifier_name}: {v.notes}</span>
                        <span className="text-slate-400 tabular-nums shrink-0">{formatJalaliDateTime(v.created_at, locale)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Multilingual Translations (fa / ar / en) */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Globe2 className="w-4 h-4 text-teal-700" />
                    <span>مدیریت ترجمه‌های چندزبانه (فارسی / عربی / انگلیسی)</span>
                  </h4>
                  <div className="flex items-center gap-1.5 text-xs">
                    {(['fa', 'ar', 'en'] as const).map((loc) => (
                      <button
                        key={loc}
                        type="button"
                        onClick={() => selectTransLocale(loc)}
                        className={`px-3 py-1 rounded-md border font-semibold ${
                          transLocale === loc ? 'bg-teal-700 text-white border-teal-700' : 'border-slate-200 text-slate-700'
                        }`}
                      >
                        {loc === 'fa' ? 'فارسی (fa)' : loc === 'ar' ? 'العربية (ar)' : 'English (en)'}
                      </button>
                    ))}
                  </div>
                </div>
                {canEditTrans && (
                  <form onSubmit={saveTranslation} dir={transLocale === 'en' ? 'ltr' : 'rtl'} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <input
                      type="text"
                      required
                      value={transForm.title}
                      onChange={(e) => setTransForm({ ...transForm, title: e.target.value })}
                      placeholder="Translated Title"
                      className="px-3 py-2 border border-slate-200 rounded-lg"
                    />
                    <select
                      value={transForm.status}
                      onChange={(e) => setTransForm({ ...transForm, status: e.target.value as 'draft' | 'review' | 'published' })}
                      className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="draft">پیش‌نویس (draft)</option>
                      <option value="review">آماده بازبینی (review)</option>
                      {canPublishTrans && <option value="published">منتشرشده (published)</option>}
                    </select>
                    <input
                      type="text"
                      value={transForm.excerpt}
                      onChange={(e) => setTransForm({ ...transForm, excerpt: e.target.value })}
                      placeholder="Short Excerpt"
                      className="px-3 py-2 border border-slate-200 rounded-lg md:col-span-2"
                    />
                    <textarea
                      rows={3}
                      value={transForm.description}
                      onChange={(e) => setTransForm({ ...transForm, description: e.target.value })}
                      placeholder="Full Localized Description"
                      className="p-2.5 border border-slate-200 rounded-lg md:col-span-2"
                    />
                    <div className="md:col-span-2 flex justify-end">
                      <button
                        type="submit"
                        disabled={busy}
                        className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg"
                      >
                        ذخیره ترجمه ({transLocale})
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Linked Sources, Persons & EXIF-Stripped Media */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
                {/* Sources */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="font-bold text-slate-900">منابع متصل ({faNum(dossier.sources.length)})</div>
                  <div className="divide-y divide-slate-100">
                    {dossier.sources.map((s) => (
                      <div key={s.link_id} className="py-2 flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-800">{s.title_fa}</div>
                          <div className="text-[11px] text-slate-500">{s.author || s.source_type}</div>
                        </div>
                        {canEditPlace && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/admin/knowledge/places/${dossier.place.id}/sources/${s.link_id}`, { method: 'DELETE' });
                              await openDossier(dossier.place.id);
                            }}
                            className="text-rose-700 hover:underline shrink-0"
                          >
                            حذف
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  {canEditPlace && (
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <select
                        value={linkSourceId}
                        onChange={(e) => setLinkSourceId(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="">انتخاب منبع برای اتصال...</option>
                        {sources.map((s) => (
                          <option key={s.id} value={String(s.id)}>{s.title_fa}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={linkSourceNote}
                        onChange={(e) => setLinkSourceNote(e.target.value)}
                        placeholder="یادداشت استناد / شماره صفحه"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                      />
                      <button
                        type="button"
                        disabled={!linkSourceId || busy}
                        onClick={async () => {
                          await apiFetch(`/api/admin/knowledge/places/${dossier.place.id}/sources`, {
                            method: 'POST',
                            body: JSON.stringify({ source_id: Number(linkSourceId), citation_note: linkSourceNote }),
                          });
                          setLinkSourceId('');
                          setLinkSourceNote('');
                          await openDossier(dossier.place.id);
                        }}
                        className="w-full py-1.5 bg-slate-900 text-white rounded-lg font-semibold disabled:opacity-50"
                      >
                        اتصال منبع
                      </button>
                    </div>
                  )}
                </div>

                {/* Persons */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="font-bold text-slate-900">شخصیت‌های مرتبط ({faNum(dossier.persons.length)})</div>
                  <div className="divide-y divide-slate-100">
                    {dossier.persons.map((p) => (
                      <div key={p.link_id} className="py-2 flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-800">{p.full_name_fa}</div>
                          <div className="text-[11px] text-slate-500">{p.relation_role} · {p.title_fa}</div>
                        </div>
                        {canEditPlace && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/admin/knowledge/places/${dossier.place.id}/persons/${p.link_id}`, { method: 'DELETE' });
                              await openDossier(dossier.place.id);
                            }}
                            className="text-rose-700 hover:underline shrink-0"
                          >
                            حذف
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  {canEditPlace && (
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <select
                        value={linkPersonId}
                        onChange={(e) => setLinkPersonId(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="">انتخاب شخصیت...</option>
                        {persons.map((p) => (
                          <option key={p.id} value={String(p.id)}>{p.full_name_fa}</option>
                        ))}
                      </select>
                      <select
                        value={linkPersonRole}
                        onChange={(e) => setLinkPersonRole(e.target.value as typeof linkPersonRole)}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="buried_here">مدفن / آرامگاه</option>
                        <option value="founder">بانی / مؤسس</option>
                        <option value="architect">معمار</option>
                        <option value="scholar">عالم / استاد</option>
                        <option value="related">مرتبط</option>
                      </select>
                      <button
                        type="button"
                        disabled={!linkPersonId || busy}
                        onClick={async () => {
                          await apiFetch(`/api/admin/knowledge/places/${dossier.place.id}/persons`, {
                            method: 'POST',
                            body: JSON.stringify({ person_id: Number(linkPersonId), relation_role: linkPersonRole }),
                          });
                          setLinkPersonId('');
                          await openDossier(dossier.place.id);
                        }}
                        className="w-full py-1.5 bg-slate-900 text-white rounded-lg font-semibold disabled:opacity-50"
                      >
                        اتصال شخصیت
                      </button>
                    </div>
                  )}
                </div>

                {/* EXIF-Stripped Media Upload */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <ImagePlus className="w-4 h-4 text-teal-700" />
                    <span>رسانه و صوت ({faNum(dossier.media.length)})</span>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-36 overflow-y-auto">
                    {dossier.media.map((m) => (
                      <div key={m.link_id} className="py-2">
                        <div className="font-semibold text-slate-800 truncate">{m.alt_fa}</div>
                        <div className="text-[11px] text-slate-500">
                          {m.media_type} · {m.license_type} · {m.exif_stripped ? 'EXIF/GPS حذف‌شده' : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                  {canManageMedia && (
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <input
                        type="text"
                        value={mediaAltFa}
                        onChange={(e) => setMediaAltFa(e.target.value)}
                        placeholder="متن جایگزین فارسی Alt (الزامی)"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                      />
                      <input
                        type="text"
                        value={mediaCredit}
                        onChange={(e) => setMediaCredit(e.target.value)}
                        placeholder="نام عکاس / منبع (اختیاری)"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                      />
                      <select
                        value={mediaLicense}
                        onChange={(e) => setMediaLicense(e.target.value as typeof mediaLicense)}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="editorial_owned">اختصاصی کجاقم</option>
                        <option value="steward_licensed">مجوز رسمی نهاد متولی</option>
                        <option value="cc_by">CC-BY</option>
                        <option value="cc_by_sa">CC-BY-SA</option>
                        <option value="public_domain">مالکیت عمومی</option>
                      </select>
                      <label className="block w-full text-center py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg cursor-pointer">
                        بارگذاری تصویر / صوت راهنما
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,audio/mpeg,audio/ogg,audio/mp4"
                          onChange={(e) => void handleImageUpload(e)}
                          className="hidden"
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>

              {/* Revisions History + Diff + Rollback */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-teal-700" />
                  <span>تاریخچه نسخه‌ها (Revisions) و بازگردانی (Rollback)</span>
                </h4>
                <div className="divide-y divide-slate-100 text-xs">
                  {dossier.revisions.map((r) => (
                    <div key={r.id} className="py-2.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-teal-800">v{r.version_no}</span>
                          <span className="font-semibold text-slate-900">{r.change_summary}</span>
                          <span className="text-slate-500">({r.editor_name})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-slate-400 tabular-nums flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatJalaliDateTime(r.created_at, locale)}
                          </span>
                          {r.diff_json && (
                            <button
                              type="button"
                              onClick={() => setExpandedRev(expandedRev === r.id ? null : r.id)}
                              className="text-teal-700 font-semibold hover:underline"
                            >
                              {expandedRev === r.id ? 'بستن Diff' : 'مشاهده Diff'}
                            </button>
                          )}
                          {canPublishPlace && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void rollbackVersion(r.version_no)}
                              className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 hover:bg-slate-100 rounded font-semibold text-slate-700"
                            >
                              <RotateCcw className="w-3 h-3" />
                              بازگردانی
                            </button>
                          )}
                        </div>
                      </div>
                      {expandedRev === r.id && r.diff_json && (
                        <pre dir="ltr" className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-mono overflow-x-auto">
                          {r.diff_json}
                        </pre>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: ORGANIZATIONS & PERSONS */}
      {subTab === 'entities' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Building className="w-4 h-4 text-teal-700" />
              <span>نهادها و متولیان شهر قم ({faNum(orgs.length)})</span>
            </h3>
            {canManageRoutes && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const r = await apiFetch<{ message: string }>('/api/admin/knowledge/organizations', {
                    method: 'POST',
                    body: JSON.stringify(orgForm),
                  });
                  setOrgForm({ slug: '', name_fa: '', org_type: 'cultural', official_phone: '' });
                  onFeedback(r.message);
                  await loadAll();
                }}
                className="grid grid-cols-2 gap-2 pt-1"
              >
                <input required dir="ltr" placeholder="slug" value={orgForm.slug} onChange={(e) => setOrgForm({ ...orgForm, slug: e.target.value })} className="px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono" />
                <input required placeholder="نام نهاد (فارسی)" value={orgForm.name_fa} onChange={(e) => setOrgForm({ ...orgForm, name_fa: e.target.value })} className="px-2.5 py-1.5 border border-slate-200 rounded-lg" />
                <select value={orgForm.org_type} onChange={(e) => setOrgForm({ ...orgForm, org_type: e.target.value })} className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">
                  <option value="religious">مذهبی / آستان</option>
                  <option value="historic">میراث فرهنگی</option>
                  <option value="cultural">فرهنگی / هنری</option>
                  <option value="education">علمی / دانشگاهی</option>
                  <option value="municipal">شهرداری / عمومی</option>
                </select>
                <button type="submit" className="py-1.5 bg-teal-700 text-white font-semibold rounded-lg">ثبت نهاد</button>
              </form>
            )}
            <div className="divide-y divide-slate-100">
              {orgs.map((o) => (
                <div key={o.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-900">{o.name_fa}</div>
                    <div className="font-mono text-[11px] text-slate-500">{o.slug} · {o.org_type}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-teal-700" />
              <span>شخصیت‌ها، علما و معماران قم ({faNum(persons.length)})</span>
            </h3>
            {canManageRoutes && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const r = await apiFetch<{ message: string }>('/api/admin/knowledge/persons', {
                    method: 'POST',
                    body: JSON.stringify(personForm),
                  });
                  setPersonForm({ slug: '', full_name_fa: '', title_fa: '', era: '', biography_fa: '' });
                  onFeedback(r.message);
                  await loadAll();
                }}
                className="grid grid-cols-2 gap-2 pt-1"
              >
                <input required dir="ltr" placeholder="slug" value={personForm.slug} onChange={(e) => setPersonForm({ ...personForm, slug: e.target.value })} className="px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono" />
                <input required placeholder="نام کامل شخصیت" value={personForm.full_name_fa} onChange={(e) => setPersonForm({ ...personForm, full_name_fa: e.target.value })} className="px-2.5 py-1.5 border border-slate-200 rounded-lg" />
                <input placeholder="لقب / عنوان" value={personForm.title_fa} onChange={(e) => setPersonForm({ ...personForm, title_fa: e.target.value })} className="px-2.5 py-1.5 border border-slate-200 rounded-lg" />
                <input placeholder="دوره تاریخی" value={personForm.era} onChange={(e) => setPersonForm({ ...personForm, era: e.target.value })} className="px-2.5 py-1.5 border border-slate-200 rounded-lg" />
                <button type="submit" className="col-span-2 py-1.5 bg-teal-700 text-white font-semibold rounded-lg">ثبت شخصیت</button>
              </form>
            )}
            <div className="divide-y divide-slate-100">
              {persons.map((p) => (
                <div key={p.id} className="py-2.5">
                  <div className="font-bold text-slate-900">{p.full_name_fa}</div>
                  <div className="text-[11px] text-slate-500">{p.title_fa} · {p.era}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: CREDIBLE SOURCES & GLOSSARY/FAQ */}
      {subTab === 'sources_glossary' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-700" />
              <span>منابع معتبر مرجع ({faNum(sources.length)})</span>
            </h3>
            {canVerify && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const r = await apiFetch<{ message: string }>('/api/admin/knowledge/sources', {
                    method: 'POST',
                    body: JSON.stringify(sourceForm),
                  });
                  setSourceForm({ title_fa: '', author: '', publisher: '', source_type: 'book', url: '' });
                  onFeedback(r.message);
                  await loadAll();
                }}
                className="grid grid-cols-2 gap-2"
              >
                <input required placeholder="عنوان کتاب یا منبع رسمی" value={sourceForm.title_fa} onChange={(e) => setSourceForm({ ...sourceForm, title_fa: e.target.value })} className="col-span-2 px-2.5 py-1.5 border border-slate-200 rounded-lg" />
                <input placeholder="نویسنده / نهاد" value={sourceForm.author} onChange={(e) => setSourceForm({ ...sourceForm, author: e.target.value })} className="px-2.5 py-1.5 border border-slate-200 rounded-lg" />
                <select value={sourceForm.source_type} onChange={(e) => setSourceForm({ ...sourceForm, source_type: e.target.value })} className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">
                  <option value="book">کتاب مرجع</option>
                  <option value="archive">آرشیو / پرونده ثبتی</option>
                  <option value="official_site">وب‌سایت رسمی</option>
                  <option value="field_visit">بازدید میدانی</option>
                  <option value="academic_paper">مقاله علمی</option>
                </select>
                <button type="submit" className="col-span-2 py-1.5 bg-teal-700 text-white font-semibold rounded-lg">افزودن منبع</button>
              </form>
            )}
            <div className="divide-y divide-slate-100">
              {sources.map((s) => (
                <div key={s.id} className="py-2">
                  <div className="font-bold text-slate-900">{s.title_fa}</div>
                  <div className="text-[11px] text-slate-500">{s.author} · {s.source_type} ({s.reliability_level})</div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">واژه‌نامه و پرسش‌های متداول قم ({faNum(glossary.length)})</h3>
            {canManageContent && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const r = await apiFetch<{ message: string }>('/api/admin/knowledge/glossary', {
                    method: 'POST',
                    body: JSON.stringify(glossForm),
                  });
                  setGlossForm({ slug: '', term_fa: '', definition_fa: '', category: 'pilgrimage', is_faq: false });
                  onFeedback(r.message);
                  await loadAll();
                }}
                className="space-y-2"
              >
                <div className="grid grid-cols-2 gap-2">
                  <input required dir="ltr" placeholder="slug" value={glossForm.slug} onChange={(e) => setGlossForm({ ...glossForm, slug: e.target.value })} className="px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono" />
                  <input required placeholder="واژه یا پرسش متداول" value={glossForm.term_fa} onChange={(e) => setGlossForm({ ...glossForm, term_fa: e.target.value })} className="px-2.5 py-1.5 border border-slate-200 rounded-lg" />
                </div>
                <textarea required rows={2} placeholder="تعریف یا پاسخ دقیق..." value={glossForm.definition_fa} onChange={(e) => setGlossForm({ ...glossForm, definition_fa: e.target.value })} className="w-full p-2 border border-slate-200 rounded-lg" />
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={glossForm.is_faq} onChange={(e) => setGlossForm({ ...glossForm, is_faq: e.target.checked })} className="accent-teal-700" />
                    <span>نمایش به عنوان پرسش متداول (FAQ)</span>
                  </label>
                  <button type="submit" className="px-3.5 py-1.5 bg-teal-700 text-white font-semibold rounded-lg">ثبت مدخل</button>
                </div>
              </form>
            )}
            <div className="divide-y divide-slate-100">
              {glossary.map((g) => (
                <div key={g.id} className="py-2">
                  <div className="font-bold text-slate-900">
                    {g.is_faq ? 'سوال: ' : ''}{g.term_fa}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">{g.definition_fa}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
