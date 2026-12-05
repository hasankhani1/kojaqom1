import React, { useEffect, useMemo, useState } from 'react';
import { Database, Filter, Layers, Lock, Plus, Search, ShieldCheck, Sliders } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Locale, pickLocalizedText, translate } from '../i18n';
import { apiFetch, AuthUser, faNum, hasPermission } from '../lib/api';
import { KIND_EMOJI_PRESETS, KIND_VECTOR_PRESETS, KindIconBadge } from './KindIconBadge';

interface FieldOption {
  value: string;
  label_fa: string;
  label_ar?: string;
  label_en?: string;
}

interface SubkindItem {
  id: number;
  kind_id: number;
  code: string;
  title_fa: string;
  title_ar: string;
  title_en: string;
  sort_order: number;
  is_active: boolean;
}

interface FieldDefItem {
  id: number;
  kind_id: number;
  field_key: string;
  label_fa: string;
  label_ar: string;
  label_en: string;
  field_type: 'text' | 'textarea' | 'number' | 'boolean' | 'select' | 'multiselect' | 'json';
  options: FieldOption[];
  is_required: boolean;
  is_filterable: boolean;
  sort_order: number;
  is_active: boolean;
}

interface KindBundle {
  id: number;
  code: string;
  layer: 'knowledge' | 'commercial';
  title_fa: string;
  title_ar: string;
  title_en: string;
  icon: string;
  color: string;
  allow_commercial_ads: boolean;
  strict_moderation: boolean;
  sort_order: number;
  is_active: boolean;
  subkinds: SubkindItem[];
  fields: FieldDefItem[];
}

interface TabProps {
  user: AuthUser;
  locale: Locale;
  onFeedback: (msg: string) => void;
}

const FIELD_TYPE_LABELS: Record<FieldDefItem['field_type'], string> = {
  text: 'متن کوتاه (text)',
  textarea: 'متن بلند (textarea)',
  number: 'عددی (number)',
  boolean: 'بله/خیر (boolean)',
  select: 'تک‌انتخابی (select)',
  multiselect: 'چندانتخابی (multiselect)',
  json: 'ساختاریافته (json)',
};

export function FieldRegistryTab({ user, locale, onFeedback }: TabProps) {
  const { refreshBootstrap } = useApp();
  const [kinds, setKinds] = useState<KindBundle[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedKindId, setSelectedKindId] = useState<number | null>(null);
  const [layerFilter, setLayerFilter] = useState<'all' | 'knowledge' | 'commercial'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Inline creation forms
  const [showNewKind, setShowNewKind] = useState(false);
  const [kindForm, setKindForm] = useState({
    code: '',
    layer: 'knowledge' as 'knowledge' | 'commercial',
    title_fa: '',
    title_ar: '',
    title_en: '',
    icon: '📍',
    color: '#0F766E',
    allow_commercial_ads: false,
    strict_moderation: false,
  });

  // Active kind appearance editor (icon/emoji + color)
  const [iconDraft, setIconDraft] = useState('📍');
  const [colorDraft, setColorDraft] = useState('#0F766E');

  const [subForm, setSubForm] = useState({ code: '', title_fa: '', title_ar: '', title_en: '' });
  const [fieldForm, setFieldForm] = useState({
    field_key: '',
    label_fa: '',
    label_ar: '',
    label_en: '',
    field_type: 'text' as FieldDefItem['field_type'],
    optionsRaw: '',
    is_required: false,
    is_filterable: false,
  });
  const [busy, setBusy] = useState(false);

  const canManage = hasPermission(user, 'field_registry.manage');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ kinds: KindBundle[] }>('/api/admin/field-registry');
      setKinds(res.kinds);
      if (res.kinds.length > 0 && selectedKindId === null) {
        setSelectedKindId(res.kinds[0].id);
      }
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری رجیستری فیلدها');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredKinds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return kinds.filter((k) => {
      if (layerFilter !== 'all' && k.layer !== layerFilter) return false;
      if (!q) return true;
      return (
        k.code.toLowerCase().includes(q) ||
        k.title_fa.toLowerCase().includes(q) ||
        k.title_ar.toLowerCase().includes(q) ||
        k.title_en.toLowerCase().includes(q)
      );
    });
  }, [kinds, layerFilter, searchQuery]);

  const activeKind = useMemo(
    () => kinds.find((k) => k.id === selectedKindId) || filteredKinds[0] || null,
    [kinds, filteredKinds, selectedKindId]
  );

  useEffect(() => {
    if (activeKind) {
      setIconDraft(activeKind.icon || '📍');
      setColorDraft(activeKind.color || '#0F766E');
    }
  }, [activeKind]);

  const createKind = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch<{ id: number; kinds: KindBundle[]; message: string }>('/api/admin/field-registry/kinds', {
        method: 'POST',
        body: JSON.stringify(kindForm),
      });
      setKinds(res.kinds);
      setSelectedKindId(res.id);
      setShowNewKind(false);
      setKindForm({
        code: '',
        layer: 'knowledge',
        title_fa: '',
        title_ar: '',
        title_en: '',
        icon: '📍',
        color: '#0F766E',
        allow_commercial_ads: false,
        strict_moderation: false,
      });
      void refreshBootstrap();
      onFeedback(res.message);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در افزودن نوع مکان');
    } finally {
      setBusy(false);
    }
  };

  const toggleKindFlag = async (kind: KindBundle, patch: Record<string, unknown>) => {
    setBusy(true);
    try {
      const res = await apiFetch<{ kinds: KindBundle[]; message: string }>(`/api/admin/field-registry/kinds/${kind.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setKinds(res.kinds);
      void refreshBootstrap();
      onFeedback(res.message);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در به‌روزرسانی نوع مکان');
    } finally {
      setBusy(false);
    }
  };

  const createSubkind = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeKind) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ kinds: KindBundle[]; message: string }>('/api/admin/field-registry/subkinds', {
        method: 'POST',
        body: JSON.stringify({ kind_id: activeKind.id, ...subForm }),
      });
      setKinds(res.kinds);
      setSubForm({ code: '', title_fa: '', title_ar: '', title_en: '' });
      onFeedback(res.message);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در افزودن زیرنوع');
    } finally {
      setBusy(false);
    }
  };

  const toggleSubkind = async (sub: SubkindItem) => {
    setBusy(true);
    try {
      const res = await apiFetch<{ kinds: KindBundle[]; message: string }>(`/api/admin/field-registry/subkinds/${sub.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !sub.is_active }),
      });
      setKinds(res.kinds);
      onFeedback(res.message);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در تغییر وضعیت زیرنوع');
    } finally {
      setBusy(false);
    }
  };

  const createField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeKind) return;
    setBusy(true);
    try {
      const options: FieldOption[] =
        fieldForm.field_type === 'select' || fieldForm.field_type === 'multiselect'
          ? fieldForm.optionsRaw
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean)
              .map((line) => {
                const [val, labelFa, labelEn] = line.split('|').map((s) => s.trim());
                return {
                  value: val || labelFa,
                  label_fa: labelFa || val,
                  label_en: labelEn || '',
                };
              })
          : [];

      const res = await apiFetch<{ kinds: KindBundle[]; message: string }>('/api/admin/field-registry/fields', {
        method: 'POST',
        body: JSON.stringify({
          kind_id: activeKind.id,
          field_key: fieldForm.field_key,
          label_fa: fieldForm.label_fa,
          label_ar: fieldForm.label_ar,
          label_en: fieldForm.label_en,
          field_type: fieldForm.field_type,
          options,
          is_required: fieldForm.is_required,
          is_filterable: fieldForm.is_filterable,
        }),
      });
      setKinds(res.kinds);
      setFieldForm({
        field_key: '',
        label_fa: '',
        label_ar: '',
        label_en: '',
        field_type: 'text',
        optionsRaw: '',
        is_required: false,
        is_filterable: false,
      });
      onFeedback(res.message);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در افزودن فیلد پویا');
    } finally {
      setBusy(false);
    }
  };

  const toggleFieldFlag = async (field: FieldDefItem, patch: Record<string, unknown>) => {
    setBusy(true);
    try {
      const res = await apiFetch<{ kinds: KindBundle[]; message: string }>(`/api/admin/field-registry/fields/${field.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setKinds(res.kinds);
      onFeedback(res.message);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در ویرایش فیلد');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-20 bg-white border border-slate-200 rounded-xl animate-pulse" />
        <div className="h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Bar Contract: Title + 1 Primary Action */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Sliders className="w-4 h-4 text-teal-700 shrink-0" />
            <span>{translate(locale, 'registry.title')}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">{translate(locale, 'registry.subtitle')}</p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowNewKind((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showNewKind ? 'بستن فرم' : 'افزودن نوع مکان جدید'}</span>
          </button>
        )}
      </div>

      {/* Add New Place Kind Form */}
      {showNewKind && canManage && (
        <form onSubmit={createKind} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="text-sm font-bold text-slate-900">تعریف نوع مکان جدید در رجیستری</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">کد سیستمی (انگلیسی)</label>
              <input
                type="text"
                dir="ltr"
                required
                pattern="[a-z][a-z0-9_]{1,48}"
                value={kindForm.code}
                onChange={(e) => setKindForm({ ...kindForm, code: e.target.value })}
                placeholder="example: sports_complex"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">لایه حاکمیتی</label>
              <select
                value={kindForm.layer}
                onChange={(e) => setKindForm({ ...kindForm, layer: e.target.value as 'knowledge' | 'commercial' })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="knowledge">لایه دانش شهر (تحریریه، بدون پلن تجاری)</option>
                <option value="commercial">لایه تجاری و خدمات (مالک، پلن، پرداخت)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">رنگ نشانگر روی نقشه (Hex)</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={kindForm.color}
                  onChange={(e) => setKindForm({ ...kindForm, color: e.target.value })}
                  className="h-9 w-12 border border-slate-200 rounded cursor-pointer"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={kindForm.color}
                  onChange={(e) => setKindForm({ ...kindForm, color: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">عنوان فارسی</label>
              <input
                type="text"
                required
                value={kindForm.title_fa}
                onChange={(e) => setKindForm({ ...kindForm, title_fa: e.target.value })}
                placeholder="مثال: مجموعه‌های ورزشی"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">العنوان بالعربية</label>
              <input
                type="text"
                value={kindForm.title_ar}
                onChange={(e) => setKindForm({ ...kindForm, title_ar: e.target.value })}
                placeholder="المجمعات الرياضية"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">English Title</label>
              <input
                type="text"
                dir="ltr"
                value={kindForm.title_en}
                onChange={(e) => setKindForm({ ...kindForm, title_en: e.target.value })}
                placeholder="Sports Venues"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div className="md:col-span-3 space-y-2">
              <label className="block font-semibold text-slate-700">ایموجی پین یا شکل دکمه</label>
              <div className="flex flex-wrap items-center gap-1.5">
                {KIND_EMOJI_PRESETS.slice(0, 10).map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setKindForm({ ...kindForm, icon: p.value })}
                    className={`px-2 py-1 rounded-md border text-sm ${
                      kindForm.icon === p.value ? 'bg-teal-50 border-teal-600' : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                    title={p.label}
                  >
                    {p.value}
                  </button>
                ))}
                <input
                  type="text"
                  value={kindForm.icon}
                  onChange={(e) => setKindForm({ ...kindForm, icon: e.target.value })}
                  placeholder="ایموجی دلخواه یا map-pin"
                  className="px-2.5 py-1 border border-slate-200 rounded-lg text-xs w-40"
                />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
            <div className="flex flex-wrap items-center gap-5">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={kindForm.allow_commercial_ads}
                  onChange={(e) => setKindForm({ ...kindForm, allow_commercial_ads: e.target.checked })}
                  className="accent-teal-700"
                />
                <span>مجاز به نمایش تبلیغات برچسب‌دار</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={kindForm.strict_moderation}
                  onChange={(e) => setKindForm({ ...kindForm, strict_moderation: e.target.checked })}
                  className="accent-teal-700"
                />
                <span>نظارت سخت‌گیرانه پیش از انتشار دیدگاه و تصویر</span>
              </label>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white font-semibold rounded-lg"
            >
              ثبت نوع مکان
            </button>
          </div>
        </form>
      )}

      {/* Split Workspace: Left Kind Selector + Right Subkinds & Dynamic Field Definitions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Kinds List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-3.5 border-b border-slate-200 space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute top-2.5 right-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجو در انواع مکان..."
                className="w-full pr-8 pl-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-3 gap-1 text-[11px] font-semibold">
              {(['all', 'knowledge', 'commercial'] as const).map((lf) => (
                <button
                  key={lf}
                  type="button"
                  onClick={() => setLayerFilter(lf)}
                  className={`py-1.5 rounded-md border transition-colors ${
                    layerFilter === lf
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {lf === 'all' ? `همه (${faNum(kinds.length)})` : lf === 'knowledge' ? 'لایه دانش' : 'لایه تجاری'}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
            {filteredKinds.map((k) => {
              const selected = activeKind?.id === k.id;
              return (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setSelectedKindId(k.id)}
                  className={`w-full text-right px-4 py-3 flex items-start justify-between gap-2 transition-colors ${
                    selected ? 'bg-teal-50/80' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <KindIconBadge icon={k.icon} color={k.color} className="w-3.5 h-3.5" />
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {pickLocalizedText(locale, { fa: k.title_fa, ar: k.title_ar, en: k.title_en })}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5 font-mono">
                      <span>{k.code}</span>
                      <span>·</span>
                      <span className="font-sans">
                        {k.layer === 'knowledge'
                          ? translate(locale, 'registry.layer.knowledge')
                          : translate(locale, 'registry.layer.commercial')}
                      </span>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums shrink-0 text-left">
                    <div>{faNum(k.subkinds.length)} زیرنوع</div>
                    <div>{faNum(k.fields.length)} فیلد</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Kind Details: Governance Flags + Subkinds + Field Definitions */}
        <div className="lg:col-span-8 space-y-5">
          {!activeKind ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              یک نوع مکان را از ستون سمت راست انتخاب کنید.
            </div>
          ) : (
            <>
              {/* Kind Governance Summary */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <KindIconBadge icon={activeKind.icon} color={activeKind.color} className="w-4 h-4" />
                      <h3 className="text-sm font-bold text-slate-900">
                        {activeKind.title_fa}
                        {activeKind.title_ar ? ` · ${activeKind.title_ar}` : ''}
                        {activeKind.title_en ? ` · ${activeKind.title_en}` : ''}
                      </h3>
                    </div>
                    <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                      <span className="font-mono" dir="ltr">{activeKind.code}</span>
                      <span>·</span>
                      <span className={activeKind.layer === 'knowledge' ? 'text-teal-800 font-semibold' : 'text-amber-800 font-semibold'}>
                        {activeKind.layer === 'knowledge' ? 'لایه دانش شهر (بدون پلن و مالک تجاری)' : 'لایه تجاری و خدمات (مالک و پلن)'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    {activeKind.code === 'religious' ? (
                      <span className="inline-flex items-center gap-1 text-teal-800 font-semibold">
                        <Lock className="w-3.5 h-3.5" />
                        بدون تبلیغ تجاری در بدنه اصلی (قفل حاکمیتی)
                      </span>
                    ) : canManage ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void toggleKindFlag(activeKind, {
                            allow_commercial_ads: !activeKind.allow_commercial_ads,
                          })
                        }
                        className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg font-semibold text-slate-700"
                      >
                        تبلیغ برچسب‌دار: {activeKind.allow_commercial_ads ? 'مجاز' : 'ممنوع'}
                      </button>
                    ) : null}
                    {canManage && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void toggleKindFlag(activeKind, {
                            strict_moderation: !activeKind.strict_moderation,
                          })
                        }
                        className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg font-semibold text-slate-700"
                      >
                        نظارت سخت‌گیرانه: {activeKind.strict_moderation ? 'فعال' : 'عادی'}
                      </button>
                    )}
                  </div>
                </div>

                {/* CRM Icon / Pin Emoji & Color Editor for Explore & Map Buttons */}
                {canManage && (
                  <div className="pt-3 border-t border-slate-100 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-slate-800">
                        تنظیم ایموجی پین یا شکل دکمه در صفحه کاوش و نقشه
                      </div>
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-slate-300 text-slate-800 font-semibold">
                        <span className="text-[11px] text-slate-400 ml-1">پیش‌نمایش:</span>
                        <KindIconBadge icon={iconDraft} color={colorDraft} className="w-3.5 h-3.5" />
                        <span>{activeKind.title_fa}</span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-slate-500 ml-1">ایموجی‌ها:</span>
                        {KIND_EMOJI_PRESETS.map((p) => (
                          <button
                            key={p.value}
                            type="button"
                            onClick={() => setIconDraft(p.value)}
                            title={p.label}
                            className={`px-2 py-1 rounded-lg border text-sm transition-colors ${
                              iconDraft === p.value
                                ? 'bg-teal-50 border-teal-600 ring-1 ring-teal-600/30'
                                : 'bg-white border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {p.value}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-slate-500 ml-1">شکل‌های برداری:</span>
                        {KIND_VECTOR_PRESETS.map((v) => (
                          <button
                            key={v.value}
                            type="button"
                            onClick={() => setIconDraft(v.value)}
                            title={v.label}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                              iconDraft === v.value
                                ? 'bg-teal-50 border-teal-600 text-teal-900'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <KindIconBadge icon={v.value} color={colorDraft} className="w-3.5 h-3.5" />
                            <span>{v.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <div className="flex items-center gap-1.5">
                        <label className="text-slate-600 font-semibold">ایموجی/کد دلخواه:</label>
                        <input
                          type="text"
                          value={iconDraft}
                          onChange={(e) => setIconDraft(e.target.value)}
                          placeholder="📍 یا map-pin"
                          className="w-32 px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-center"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <label className="text-slate-600 font-semibold">رنگ:</label>
                        <input
                          type="color"
                          value={colorDraft}
                          onChange={(e) => setColorDraft(e.target.value)}
                          className="h-8 w-10 border border-slate-200 rounded cursor-pointer"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={busy || !iconDraft.trim()}
                        onClick={() =>
                          void toggleKindFlag(activeKind, {
                            icon: iconDraft.trim(),
                            color: colorDraft,
                          })
                        }
                        className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white font-semibold rounded-lg"
                      >
                        ذخیره ایموجی / آیکون دکمه
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Subkinds Table & Add Form */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Layers className="w-4 h-4 text-teal-700" />
                    <span>زیرنوع‌ها ({faNum(activeKind.subkinds.length)})</span>
                  </h4>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-right">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 px-2">کد</th>
                        <th className="py-2 px-2">فارسی</th>
                        <th className="py-2 px-2">عربی</th>
                        <th className="py-2 px-2">انگلیسی</th>
                        <th className="py-2 px-2">وضعیت</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeKind.subkinds.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="py-2 px-2 font-mono text-slate-600" dir="ltr">{s.code}</td>
                          <td className="py-2 px-2 font-semibold text-slate-900">{s.title_fa}</td>
                          <td className="py-2 px-2 text-slate-600">{s.title_ar || '—'}</td>
                          <td className="py-2 px-2 text-slate-600" dir="ltr">{s.title_en || '—'}</td>
                          <td className="py-2 px-2">
                            {canManage ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void toggleSubkind(s)}
                                className={`font-semibold ${s.is_active ? 'text-emerald-700' : 'text-slate-400'}`}
                              >
                                {s.is_active ? 'فعال' : 'غیرفعال'}
                              </button>
                            ) : (
                              <span className={s.is_active ? 'text-emerald-700' : 'text-slate-400'}>
                                {s.is_active ? 'فعال' : 'غیرفعال'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {canManage && (
                  <form onSubmit={createSubkind} className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-5 gap-2 text-xs">
                    <input
                      type="text"
                      dir="ltr"
                      required
                      pattern="[a-z][a-z0-9_]{1,48}"
                      value={subForm.code}
                      onChange={(e) => setSubForm({ ...subForm, code: e.target.value })}
                      placeholder="code (e.g. tekyeh)"
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                    />
                    <input
                      type="text"
                      required
                      value={subForm.title_fa}
                      onChange={(e) => setSubForm({ ...subForm, title_fa: e.target.value })}
                      placeholder="عنوان فارسی زیرنوع"
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      value={subForm.title_ar}
                      onChange={(e) => setSubForm({ ...subForm, title_ar: e.target.value })}
                      placeholder="العربي (اختیاری)"
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={subForm.title_en}
                      onChange={(e) => setSubForm({ ...subForm, title_en: e.target.value })}
                      placeholder="English (optional)"
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg whitespace-nowrap"
                    >
                      + افزودن زیرنوع
                    </button>
                  </form>
                )}
              </div>

              {/* Dynamic Field Definitions Table & Add Form */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Database className="w-4 h-4 text-teal-700" />
                    <span>فیلدهای اختصاصی این نوع مکان ({faNum(activeKind.fields.length)})</span>
                  </h4>
                  <span className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Filter className="w-3.5 h-3.5" />
                    فیلدهای قابل فیلتر به‌طور خودکار در جستجوی عمومی ظاهر می‌شوند
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-right">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 px-2">کلید و برچسب</th>
                        <th className="py-2 px-2">نوع داده</th>
                        <th className="py-2 px-2">الزامی</th>
                        <th className="py-2 px-2">قابل فیلتر</th>
                        <th className="py-2 px-2">وضعیت</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeKind.fields.map((f) => (
                        <tr key={f.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-2">
                            <div className="font-semibold text-slate-900">{f.label_fa}</div>
                            <div className="text-[11px] font-mono text-slate-500" dir="ltr">
                              {f.field_key}
                              {f.options.length > 0 ? ` (${f.options.length} options)` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-slate-700">{FIELD_TYPE_LABELS[f.field_type]}</td>
                          <td className="py-2.5 px-2">
                            {canManage ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void toggleFieldFlag(f, { is_required: !f.is_required })}
                                className={f.is_required ? 'text-rose-700 font-semibold' : 'text-slate-400'}
                              >
                                {f.is_required ? 'الزامی' : 'اختیاری'}
                              </button>
                            ) : (
                              <span>{f.is_required ? 'الزامی' : 'اختیاری'}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-2">
                            {canManage ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void toggleFieldFlag(f, { is_filterable: !f.is_filterable })}
                                className={f.is_filterable ? 'text-teal-700 font-semibold' : 'text-slate-400'}
                              >
                                {f.is_filterable ? 'بله (فیلتر جستجو)' : 'خیر'}
                              </button>
                            ) : (
                              <span>{f.is_filterable ? 'بله' : 'خیر'}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-2">
                            {canManage ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void toggleFieldFlag(f, { is_active: !f.is_active })}
                                className={f.is_active ? 'text-emerald-700 font-semibold' : 'text-slate-400'}
                              >
                                {f.is_active ? 'فعال' : 'غیرفعال'}
                              </button>
                            ) : (
                              <span>{f.is_active ? 'فعال' : 'غیرفعال'}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {canManage && (
                  <form onSubmit={createField} className="pt-4 border-t border-slate-100 space-y-3 text-xs">
                    <div className="font-bold text-slate-800 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-teal-700" />
                      <span>افزودن فیلد پویا به «{activeKind.title_fa}»</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        dir="ltr"
                        required
                        pattern="[a-z][a-z0-9_]{1,48}"
                        value={fieldForm.field_key}
                        onChange={(e) => setFieldForm({ ...fieldForm, field_key: e.target.value })}
                        placeholder="field_key (e.g. audio_guide_langs)"
                        className="px-2.5 py-2 border border-slate-200 rounded-lg font-mono"
                      />
                      <input
                        type="text"
                        required
                        value={fieldForm.label_fa}
                        onChange={(e) => setFieldForm({ ...fieldForm, label_fa: e.target.value })}
                        placeholder="برچسب فارسی فیلد"
                        className="px-2.5 py-2 border border-slate-200 rounded-lg"
                      />
                      <select
                        value={fieldForm.field_type}
                        onChange={(e) =>
                          setFieldForm({ ...fieldForm, field_type: e.target.value as FieldDefItem['field_type'] })
                        }
                        className="px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
                      >
                        {(Object.keys(FIELD_TYPE_LABELS) as Array<FieldDefItem['field_type']>).map((ft) => (
                          <option key={ft} value={ft}>{FIELD_TYPE_LABELS[ft]}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={fieldForm.label_ar}
                        onChange={(e) => setFieldForm({ ...fieldForm, label_ar: e.target.value })}
                        placeholder="التسمية بالعربية (اختیاری)"
                        className="px-2.5 py-2 border border-slate-200 rounded-lg"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={fieldForm.label_en}
                        onChange={(e) => setFieldForm({ ...fieldForm, label_en: e.target.value })}
                        placeholder="English Label (optional)"
                        className="px-2.5 py-2 border border-slate-200 rounded-lg"
                      />
                      <div className="flex items-center gap-4 px-1">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={fieldForm.is_required}
                            onChange={(e) => setFieldForm({ ...fieldForm, is_required: e.target.checked })}
                            className="accent-teal-700"
                          />
                          <span>الزامی</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={fieldForm.is_filterable}
                            onChange={(e) => setFieldForm({ ...fieldForm, is_filterable: e.target.checked })}
                            className="accent-teal-700"
                          />
                          <span>فیلتر جستجو</span>
                        </label>
                      </div>
                    </div>

                    {(fieldForm.field_type === 'select' || fieldForm.field_type === 'multiselect') && (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          گزینه‌ها (هر خط یک گزینه با فرمت <code dir="ltr" className="font-mono">value|عنوان فارسی|English</code>)
                        </label>
                        <textarea
                          rows={3}
                          required
                          value={fieldForm.optionsRaw}
                          onChange={(e) => setFieldForm({ ...fieldForm, optionsRaw: e.target.value })}
                          placeholder={'free|رایگان|Free\npaid|با بلیت|Paid'}
                          className="w-full p-2.5 border border-slate-200 rounded-lg font-mono text-xs"
                        />
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={busy}
                        className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white font-semibold rounded-lg"
                      >
                        افزودن فیلد به رجیستری
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
