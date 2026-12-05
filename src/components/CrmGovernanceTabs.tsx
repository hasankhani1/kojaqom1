import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Download,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { formatJalaliDateTime, Locale, translate } from '../i18n';
import { apiFetch, AuthUser, CrmRole, getAccessToken, labelOf } from '../lib/api';

interface TabProps {
  user: AuthUser;
  locale: Locale;
  onFeedback: (msg: string) => void;
}

// ============================================================================
// 1. Staff Users Management Tab (owner_admin protected from deletion/demotion)
// ============================================================================

interface StaffRow {
  id: number;
  uuid: string;
  name: string;
  email: string;
  role: CrmRole;
  steward_organization_id?: number | null;
  steward_organization_name?: string | null;
  is_active: boolean;
  totp_enabled: boolean;
  requires_2fa: boolean;
  last_login_at: string | null;
  created_at: string;
}

interface OrgOption {
  id: number;
  name_fa: string;
}

const ASSIGNABLE_STAFF_ROLES: CrmRole[] = [
  'content_manager',
  'researcher',
  'translator',
  'media_editor',
  'sales',
  'support',
  'editor',
  'steward',
];

export function StaffManagementTab({ user, locale, onFeedback }: TabProps) {
  const [items, setItems] = useState<StaffRow[]>([]);
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'sales' as CrmRole,
    steward_organization_id: '' as string,
  });
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [staffRes, regRes] = await Promise.all([
        apiFetch<{ items: StaffRow[] }>('/api/admin/staff'),
        apiFetch<{ organizations?: OrgOption[] }>('/api/admin/field-registry').catch(() => ({ organizations: [] })),
      ]);
      setItems(staffRes.items);
      setOrgs(regRes.organizations || []);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در دریافت لیست کارکنان');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        name: form.name,
        email: form.email,
        password: form.password,
        role: form.role,
      };
      if (form.role === 'steward' && form.steward_organization_id) {
        payload.steward_organization_id = Number(form.steward_organization_id);
      }
      const res = await apiFetch<{ message: string }>('/api/admin/staff', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onFeedback(res.message);
      setForm({ name: '', email: '', password: '', role: 'sales', steward_organization_id: '' });
      await load();
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در ایجاد کارمند');
    } finally {
      setSubmitting(false);
    }
  };

  const patchStaff = async (id: number, body: Record<string, unknown>) => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/staff/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      onFeedback(res.message);
      await load();
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در به‌روزرسانی کارمند');
    }
  };

  const removeStaff = async (id: number) => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/staff/${id}`, {
        method: 'DELETE',
      });
      onFeedback(res.message);
      await load();
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در حذف کارمند');
    }
  };

  const canManage = user.role === 'owner_admin' || Boolean(user.permissions?.includes('user.manage'));

  return (
    <div className="space-y-5">
      {canManage && (
        <form onSubmit={createStaff} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-teal-700" />
            <h2 className="text-sm font-bold text-slate-900">
              {locale === 'fa' ? 'افزودن کارمند جدید به پنل CRM' : 'Add Staff Account'}
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="text"
              required
              minLength={2}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={locale === 'fa' ? 'نام و نام خانوادگی' : 'Full Name'}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <input
              type="email"
              dir="ltr"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="staff@kojaqom.ir"
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <input
              type="password"
              dir="ltr"
              required
              minLength={10}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder={locale === 'fa' ? 'رمز عبور (حداقل ۱۰ کاراکتر)' : 'Password (10+ chars)'}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as CrmRole })}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              {user.role === 'owner_admin' && <option value="manager">{labelOf('crm_role', 'manager')}</option>}
              {ASSIGNABLE_STAFF_ROLES.map((r) => (
                <option key={r} value={r}>{labelOf('crm_role', r)}</option>
              ))}
            </select>
          </div>
          {form.role === 'steward' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <select
                required
                value={form.steward_organization_id}
                onChange={(e) => setForm({ ...form, steward_organization_id: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="">انتخاب نهاد متولی (الزامی برای نقش steward)...</option>
                {orgs.map((o) => (
                  <option key={o.id} value={String(o.id)}>{o.name_fa}</option>
                ))}
              </select>
              <p className="text-xs text-slate-500 self-center">
                متولی هر نهاد فقط به مکان‌های زیرمجموعه همان نهاد دسترسی پیشنهادی دارد و مجاز به انتشار مستقیم نیست.
              </p>
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              {locale === 'fa'
                ? 'رمز عبور با Argon2id هش می‌شود. برای manager، owner_admin، content_manager و نقش‌های دارای دسترسی تنظیمات، پرداخت یا انتشار مکان، 2FA اجباری است.'
                : 'Passwords use Argon2id. TOTP 2FA is mandatory for owner_admin, manager, content_manager, and roles with settings, payment, or place.publish permissions.'}
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0"
            >
              {submitting ? '...' : locale === 'fa' ? 'ایجاد کارمند' : 'Create Staff'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900">
          {locale === 'fa' ? 'فهرست کارکنان سامانه' : 'Staff Directory'}
        </h2>
        {loading ? (
          <div className="h-24 bg-slate-100 rounded-xl animate-pulse" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-2">نام و ایمیل</th>
                  <th className="py-2.5 px-2">نقش</th>
                  <th className="py-2.5 px-2">وضعیت 2FA</th>
                  <th className="py-2.5 px-2">آخرین ورود</th>
                  <th className="py-2.5 px-2">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((row) => {
                  const lockedOwnerAdmin = row.role === 'owner_admin';
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-2">
                        <div className="font-semibold text-slate-900">{row.name}</div>
                        <div className="text-slate-500 font-mono" dir="ltr">{row.email}</div>
                      </td>
                      <td className="py-3 px-2">
                        {lockedOwnerAdmin || !canManage ? (
                          <span className="font-semibold text-slate-900">
                            {labelOf('crm_role', row.role)}
                          </span>
                        ) : (
                          <select
                            value={row.role}
                            onChange={(e) => void patchStaff(row.id, { role: e.target.value })}
                            className="px-2 py-1 border border-slate-200 rounded-md bg-white text-xs"
                          >
                            {user.role === 'owner_admin' && <option value="manager">manager</option>}
                            {ASSIGNABLE_STAFF_ROLES.map((r) => (
                              <option key={r} value={r}>{r}</option>
                            ))}
                          </select>
                        )}
                        {row.steward_organization_name && (
                          <div className="text-[11px] text-teal-800 mt-0.5">{row.steward_organization_name}</div>
                        )}
                      </td>
                      <td className="py-3 px-2">
                        <span className={row.totp_enabled ? 'text-emerald-700 font-semibold' : row.requires_2fa ? 'text-amber-700 font-semibold' : 'text-slate-500'}>
                          {row.totp_enabled ? 'فعال (TOTP)' : row.requires_2fa ? 'اجباری در ورود بعدی' : 'اختیاری'}
                        </span>
                        <span className="text-slate-300 mx-1.5">·</span>
                        <span className={row.is_active ? 'text-emerald-700' : 'text-rose-700 font-semibold'}>
                          {row.is_active ? 'فعال' : 'غیرفعال'}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-slate-500 tabular-nums">
                        {formatJalaliDateTime(row.last_login_at, locale)}
                      </td>
                      <td className="py-3 px-2">
                        {lockedOwnerAdmin ? (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Lock className="w-3.5 h-3.5" />
                            محافظت‌شده (غیرقابل حذف/تنزل)
                          </span>
                        ) : canManage ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void patchStaff(row.id, { is_active: !row.is_active })}
                              className="px-2.5 py-1 border border-slate-200 hover:bg-slate-100 rounded-md font-semibold text-slate-700"
                            >
                              {row.is_active ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void patchStaff(row.id, { reset_2fa: true })}
                              className="px-2.5 py-1 border border-slate-200 hover:bg-slate-100 rounded-md font-semibold text-slate-700"
                            >
                              ریست 2FA
                            </button>
                            <button
                              type="button"
                              onClick={() => void patchStaff(row.id, { revoke_sessions: true })}
                              className="px-2.5 py-1 border border-slate-200 hover:bg-slate-100 rounded-md font-semibold text-slate-700"
                            >
                              ابطال نشست‌ها
                            </button>
                            <button
                              type="button"
                              onClick={() => void removeStaff(row.id)}
                              className="px-2.5 py-1 border border-rose-200 text-rose-700 hover:bg-rose-50 rounded-md font-semibold"
                            >
                              حذف
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">فقط خواندنی</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 2. Granular RBAC Matrix Tab (Editable ONLY by owner_admin)
// ============================================================================

interface RbacCatalogItem {
  key: string;
  group: string;
  label_fa: string;
  label_ar?: string;
  label_en: string;
  managerOrAboveOnly?: boolean;
  ownerAdminOnly?: boolean;
}

export function RbacMatrixTab({ locale, onFeedback }: TabProps) {
  const [roles, setRoles] = useState<CrmRole[]>([]);
  const [catalog, setCatalog] = useState<RbacCatalogItem[]>([]);
  const [matrix, setMatrix] = useState<Record<string, string[]>>({});
  const [canEdit, setCanEdit] = useState(false);
  const [savingRole, setSavingRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        roles: CrmRole[];
        catalog: RbacCatalogItem[];
        matrix: Record<string, string[]>;
        canEdit: boolean;
      }>('/api/admin/rbac/matrix');
      setRoles(res.roles);
      setCatalog(res.catalog);
      setMatrix(res.matrix);
      setCanEdit(res.canEdit);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در دریافت ماتریس دسترسی');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const togglePerm = (role: CrmRole, permKey: string) => {
    if (!canEdit || role === 'owner_admin' || role === 'owner' || role === 'steward') return;
    const current = new Set(matrix[role] || []);
    if (current.has(permKey)) current.delete(permKey);
    else current.add(permKey);
    setMatrix({ ...matrix, [role]: Array.from(current) });
  };

  const saveRole = async (role: CrmRole) => {
    setSavingRole(role);
    try {
      const res = await apiFetch<{ message: string; matrix: Record<string, string[]> }>('/api/admin/rbac/matrix', {
        method: 'PUT',
        body: JSON.stringify({ role, permissions: matrix[role] || [] }),
      });
      setMatrix(res.matrix);
      onFeedback(res.message);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در ذخیره ماتریس');
      await load();
    } finally {
      setSavingRole(null);
    }
  };

  const isCellLocked = (role: CrmRole, perm: RbacCatalogItem): boolean => {
    if (role === 'owner_admin' || role === 'owner' || role === 'steward') return true;
    if (perm.ownerAdminOnly) return true;
    if (perm.key === 'portal.access' || perm.key === 'steward.suggest') return true;
    const belowManager = role !== 'manager';
    if (
      belowManager &&
      (perm.managerOrAboveOnly ||
        perm.key.startsWith('settings.') ||
        perm.key.startsWith('user.') ||
        perm.key.startsWith('payment.') ||
        perm.key.startsWith('rbac.') ||
        perm.key.startsWith('secrets.'))
    ) {
      return true;
    }
    return false;
  };

  if (loading) return <div className="h-64 bg-white border border-slate-200 rounded-2xl animate-pulse" />;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-700" />
            {locale === 'fa' ? 'ماتریس کنترل دسترسی نقش‌محور (RBAC)' : 'Role-Based Access Control Matrix'}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {locale === 'fa'
              ? 'پیش‌فرض سیستم رد دسترسی است. ویرایش ماتریس فقط در اختیار owner_admin است و مجوزهای settings.*، user.* و payment.* هرگز به نقش‌های پایین‌تر از manager داده نمی‌شوند.'
              : 'Deny-by-default. Only owner_admin may edit. Restricted settings.*, user.*, payment.* are locked below manager.'}
          </p>
        </div>
        {!canEdit && (
          <span className="text-xs font-semibold text-amber-800">
            حالت فقط‌خواندنی (ویرایش مخصوص owner_admin)
          </span>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-right border-collapse">
          <thead className="border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-2.5 px-2 min-w-52">مجوز (Permission)</th>
              {roles.map((r) => (
                <th key={r} className="py-2.5 px-2 text-center whitespace-nowrap">
                  <div className="font-bold text-slate-900">{r}</div>
                  {canEdit && r !== 'owner_admin' && r !== 'owner' && r !== 'steward' && (
                    <button
                      type="button"
                      disabled={savingRole === r}
                      onClick={() => void saveRole(r)}
                      className="mt-1 px-2 py-0.5 text-[11px] bg-teal-700 hover:bg-teal-800 text-white rounded font-semibold"
                    >
                      {savingRole === r ? '...' : 'ذخیره'}
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {catalog.map((perm) => (
              <tr key={perm.key} className="hover:bg-slate-50/70">
                <td className="py-2 px-2">
                  <div className="font-semibold text-slate-900">
                    {locale === 'ar' ? perm.label_ar || perm.label_fa : locale === 'en' ? perm.label_en : perm.label_fa}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500" dir="ltr">
                    {perm.key}
                    {perm.managerOrAboveOnly ? ' · manager+' : ''}
                  </div>
                </td>
                {roles.map((role) => {
                  const checked = (matrix[role] || []).includes(perm.key);
                  const locked = isCellLocked(role, perm);
                  return (
                    <td key={role} className="py-2 px-2 text-center">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!canEdit || locked}
                        onChange={() => togglePerm(role, perm.key)}
                        aria-label={`${role} ${perm.key}`}
                        className="w-4 h-4 accent-teal-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// 3. AES-256-GCM Secrets Vault Tab (Key Rotation + Master Key Warning)
// ============================================================================

interface SecretStatus {
  key: string;
  category: string;
  label_fa: string;
  label_en: string;
  description_fa: string;
  configured: boolean;
  source: 'vault' | 'env' | 'none';
  masked_hint: string;
  key_version: string | null;
  needs_rotation: boolean;
  updated_at: string | null;
}

export function SecretsVaultTab({ user, locale, onFeedback }: TabProps) {
  const [data, setData] = useState<{
    masterKeyConfigured: boolean;
    activeKeyVersion: string;
    warning: string | null;
    secrets: SecretStatus[];
  } | null>(null);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await apiFetch<NonNullable<typeof data>>('/api/admin/secrets');
      setData(res);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری خزانه رازها');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const canManage = user.role === 'owner_admin' || Boolean(user.permissions?.includes('settings.manage'));

  const saveSecret = async (key: string) => {
    const val = (inputs[key] || '').trim();
    if (!val) return;
    setBusyKey(key);
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/secrets/${key}`, {
        method: 'PUT',
        body: JSON.stringify({ value: val }),
      });
      setInputs({ ...inputs, [key]: '' });
      onFeedback(res.message);
      await load();
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در ذخیره راز');
    } finally {
      setBusyKey(null);
    }
  };

  const removeSecret = async (key: string) => {
    setBusyKey(key);
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/secrets/${key}`, { method: 'DELETE' });
      onFeedback(res.message);
      await load();
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در حذف راز');
    } finally {
      setBusyKey(null);
    }
  };

  const rotateAll = async () => {
    setBusyKey('__rotate__');
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/secrets/rotate', { method: 'POST' });
      onFeedback(res.message);
      await load();
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در چرخش کلید');
    } finally {
      setBusyKey(null);
    }
  };

  if (!data) return <div className="h-64 bg-white border border-slate-200 rounded-2xl animate-pulse" />;

  return (
    <div className="space-y-4">
      {!data.masterKeyConfigured && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex items-start gap-3 text-amber-950">
          <AlertTriangle className="w-5 h-5 shrink-0 text-amber-700 mt-0.5" />
          <div className="space-y-1 text-xs leading-relaxed">
            <div className="font-bold text-sm">کلید اصلی رمزنگاری (SECRETS_MASTER_KEY) تنظیم نشده است</div>
            <p>{data.warning}</p>
            <p className="text-amber-800">
              برای فعال‌سازی ذخیره امن کلیدهای زرین‌پال، زیبال، پیامک و hCaptcha، متغیر محیطی <code dir="ltr" className="font-mono font-bold">SECRETS_MASTER_KEY</code> (حداقل ۳۲ کاراکتر تصادفی) را در تنظیمات سرور/cPanel وارد کنید. سیستم هرگز کلیدها را بدون رمزنگاری ذخیره نمی‌کند.
            </p>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-teal-700" />
              {translate(locale, 'vault.title')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              نسخه کلید فعال: <strong className="font-mono text-slate-800">{data.activeKeyVersion}</strong> · کلیدها پس از ذخیره هرگز به مرورگر بازگردانده نمی‌شوند.
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              disabled={!data.masterKeyConfigured || busyKey === '__rotate__'}
              onClick={() => void rotateAll()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {translate(locale, 'vault.rotate')}
            </button>
          )}
        </div>

        <div className="divide-y divide-slate-100">
          {data.secrets.map((sec) => (
            <div key={sec.key} className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-slate-900">{locale === 'fa' ? sec.label_fa : sec.label_en}</span>
                  <span className="text-slate-300">·</span>
                  <span className={sec.configured ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                    {sec.configured ? translate(locale, 'vault.configured') : translate(locale, 'vault.not_configured')}
                  </span>
                  {sec.configured && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-slate-600" dir="ltr">{sec.masked_hint}</span>
                      <span className="text-slate-400">({sec.source === 'vault' ? `Vault ${sec.key_version}` : 'ENV'})</span>
                    </>
                  )}
                  {sec.needs_rotation && (
                    <span className="text-amber-700 font-semibold">· نیازمند چرخش کلید</span>
                  )}
                </div>
                <p className="text-xs text-slate-500">{sec.description_fa}</p>
              </div>

              {canManage && (
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="password"
                    dir="ltr"
                    value={inputs[sec.key] || ''}
                    onChange={(e) => setInputs({ ...inputs, [sec.key]: e.target.value })}
                    placeholder={sec.configured ? 'مقدار جدید برای جایگزینی...' : 'مقدار کلید واقعی...'}
                    disabled={!data.masterKeyConfigured}
                    className="w-52 px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    disabled={!data.masterKeyConfigured || !(inputs[sec.key] || '').trim() || busyKey === sec.key}
                    onClick={() => void saveSecret(sec.key)}
                    className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0"
                  >
                    {translate(locale, 'vault.save')}
                  </button>
                  {sec.source === 'vault' && (
                    <button
                      type="button"
                      disabled={busyKey === sec.key}
                      onClick={() => void removeSecret(sec.key)}
                      title="حذف از خزانه"
                      className="p-1.5 border border-rose-200 text-rose-700 hover:bg-rose-50 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 4. CRM Core System Settings Tab (Gateways, SMS, CAPTCHA, Proxies, Retention)
// ============================================================================

interface CrmSettingsModel {
  default_locale: 'fa' | 'ar' | 'en';
  payment_default_gateway: 'zarinpal' | 'zibal';
  payment_sandbox_mode: boolean;
  sms_provider: 'kavenegar' | 'melipayamak' | 'farazsms' | 'ghasedak' | 'custom_http';
  sms_custom_endpoint: string;
  sms_otp_template: string;
  captcha_provider: 'internal' | 'hcaptcha';
  captcha_fallback_policy: 'fallback_to_internal' | 'fail_closed' | 'fail_open';
  trusted_proxies: string[];
  audit_retention_days: number;
  data_retention_days: number;
  map_tile_url: string;
  map_tile_attribution: string;
}

export function CrmSystemSettingsCard({ user, onFeedback }: { user: AuthUser; onFeedback: (m: string) => void }) {
  const [cfg, setCfg] = useState<CrmSettingsModel | null>(null);
  const [proxiesText, setProxiesText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<{ crm_settings: CrmSettingsModel }>('/api/admin/system-settings')
      .then((res) => {
        setCfg(res.crm_settings);
        setProxiesText((res.crm_settings.trusted_proxies || []).join(', '));
      })
      .catch(() => {});
  }, []);

  if (!cfg) return null;
  const canManage = user.role === 'owner_admin' || Boolean(user.permissions?.includes('settings.manage'));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const proxies = proxiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await apiFetch<{ message: string; crm_settings: CrmSettingsModel }>('/api/admin/system-settings', {
        method: 'PUT',
        body: JSON.stringify({ ...cfg, trusted_proxies: proxies }),
      });
      setCfg(res.crm_settings);
      onFeedback(res.message);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات سیستم');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900">تنظیمات هسته CRM (درگاه، پیامک، کپچا، پروکسی و نگه‌داری داده)</h2>
        <p className="text-xs text-slate-500 mt-0.5">کلیدهای محرمانه هر سرویس در بخش «خزانه رازها» با AES-256-GCM ذخیره می‌شوند.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">درگاه پرداخت پیش‌فرض</label>
          <select
            value={cfg.payment_default_gateway}
            onChange={(e) => setCfg({ ...cfg, payment_default_gateway: e.target.value as 'zarinpal' | 'zibal' })}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
          >
            <option value="zarinpal">زرین‌پال (Zarinpal)</option>
            <option value="zibal">زیبال (Zibal)</option>
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">ارائه‌دهنده پیامک (OTP و اتوماسیون)</label>
          <select
            value={cfg.sms_provider}
            onChange={(e) => setCfg({ ...cfg, sms_provider: e.target.value as CrmSettingsModel['sms_provider'] })}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
          >
            <option value="kavenegar">کاوه‌نگار (Kavenegar)</option>
            <option value="melipayamak">ملی‌پیامک (Melipayamak)</option>
            <option value="farazsms">فرازاس‌ام‌اس / IPPanel</option>
            <option value="ghasedak">قاصدک (Ghasedak)</option>
            <option value="custom_http">درگاه HTTP سفارشی (HTTPS)</option>
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">نام الگوی پیامک OTP</label>
          <input
            type="text"
            dir="ltr"
            value={cfg.sms_otp_template}
            onChange={(e) => setCfg({ ...cfg, sms_otp_template: e.target.value })}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">موتور CAPTCHA فرم‌های عمومی</label>
          <select
            value={cfg.captcha_provider}
            onChange={(e) => setCfg({ ...cfg, captcha_provider: e.target.value as 'internal' | 'hcaptcha' })}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
          >
            <option value="internal">کپچای داخلی خودمیزبان (بدون وابستگی خارجی)</option>
            <option value="hcaptcha">hCaptcha (با کلید واقعی)</option>
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">سیاست Fallback هنگام قطع hCaptcha</label>
          <select
            value={cfg.captcha_fallback_policy}
            onChange={(e) =>
              setCfg({ ...cfg, captcha_fallback_policy: e.target.value as CrmSettingsModel['captcha_fallback_policy'] })
            }
            className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
          >
            <option value="fallback_to_internal">سوییچ خودکار به کپچای داخلی</option>
            <option value="fail_closed">مسدودسازی درخواست (Fail-Closed)</option>
            <option value="fail_open">پذیرش با ریت‌لیمیت سخت‌گیرانه (Fail-Open)</option>
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">مدت نگه‌داری لاگ حسابرسی (حداقل ۹۰ روز)</label>
          <input
            type="number"
            min={90}
            max={3650}
            value={cfg.audit_retention_days}
            onChange={(e) => setCfg({ ...cfg, audit_retention_days: Math.max(90, Number(e.target.value) || 90) })}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block font-semibold text-slate-700 mb-1">پروکسی‌های مورد اعتماد (IP با کاما — جلوگیری از جعل IP)</label>
          <input
            type="text"
            dir="ltr"
            value={proxiesText}
            onChange={(e) => setProxiesText(e.target.value)}
            placeholder="127.0.0.1, ::1"
            className="w-full px-3 py-2 font-mono border border-slate-200 rounded-lg"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">زبان پیش‌فرض پنل</label>
          <select
            value={cfg.default_locale}
            onChange={(e) => setCfg({ ...cfg, default_locale: e.target.value as 'fa' | 'ar' | 'en' })}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
          >
            <option value="fa">فارسی (راست‌چین + تاریخ شمسی)</option>
            <option value="ar">العربية (راست‌چین + تاریخ هجری)</option>
            <option value="en">English (LTR + Gregorian)</option>
          </select>
        </div>
      </div>

      {canManage && (
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold rounded-lg"
          >
            {saving ? 'در حال ذخیره...' : 'ذخیره تنظیمات هسته CRM'}
          </button>
        </div>
      )}
    </form>
  );
}

// ============================================================================
// 5. Immutable Audit Logs Tab (Masked Phones + JSON Diff + 90-day Purge)
// ============================================================================

interface AuditRow {
  id: number;
  uuid?: string;
  actor_name: string;
  actor_role?: string;
  action: string;
  ref_type: string;
  ref_id: string;
  details: string;
  diff_json?: string | null;
  ip_address: string;
  created_at: string;
}

export function ImmutableAuditTab({ user, locale, onFeedback }: TabProps) {
  const [items, setItems] = useState<AuditRow[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (actionFilter.trim()) qs.set('action', actionFilter.trim());
      if (actorFilter.trim()) qs.set('actor', actorFilter.trim());
      const res = await apiFetch<{ items: AuditRow[] }>(`/api/admin/audit-logs?${qs.toString()}`);
      setItems(res.items);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در دریافت لاگ حسابرسی');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const purgeExpired = async () => {
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/audit-logs/purge-expired', { method: 'POST' });
      onFeedback(res.message);
      await load();
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در پاک‌سازی');
    }
  };

  const exportCsv = async () => {
    const token = getAccessToken();
    const res = await fetch('/api/admin/export/audit_logs', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kojaqom-audit-logs.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">{translate(locale, 'audit.title')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            ویرایش و حذف رکوردهای زیر ۹۰ روز در سطح دیتابیس قفل است و شماره‌های موبایل به‌صورت خودکار ماسک می‌شوند.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void exportCsv()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 hover:bg-slate-50 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            {translate(locale, 'audit.export')}
          </button>
          {(user.role === 'owner_admin' || user.permissions?.includes('settings.manage')) && (
            <button
              type="button"
              onClick={() => void purgeExpired()}
              className="px-3 py-1.5 text-xs font-semibold border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              {translate(locale, 'audit.purge')}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          placeholder="فیلتر بر اساس نام رویداد (مثلاً rbac یا auth)..."
          className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg w-64"
        />
        <input
          type="text"
          value={actorFilter}
          onChange={(e) => setActorFilter(e.target.value)}
          placeholder="فیلتر بر اساس نام یا نقش کاربر..."
          className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg w-52"
        />
        <button
          type="button"
          onClick={() => void load()}
          className="px-3.5 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg"
        >
          اعمال فیلتر
        </button>
      </div>

      {loading ? (
        <div className="h-32 bg-slate-100 rounded-xl animate-pulse" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 px-2">عامل (Actor)</th>
                <th className="py-2 px-2">رویداد</th>
                <th className="py-2 px-2">جزئیات (ماسک‌شده)</th>
                <th className="py-2 px-2">IP</th>
                <th className="py-2 px-2">تاریخ شمسی</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((l) => (
                <React.Fragment key={l.id}>
                  <tr className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-2">
                      <div className="font-semibold text-slate-900">{l.actor_name}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{l.actor_role || 'system'}</div>
                    </td>
                    <td className="py-2.5 px-2 font-mono text-teal-800">{l.action}</td>
                    <td className="py-2.5 px-2 text-slate-600">
                      <div>{l.details || '—'}</div>
                      {l.diff_json && (
                        <button
                          type="button"
                          onClick={() => setExpandedId(expandedId === l.id ? null : l.id)}
                          className="text-[11px] font-semibold text-teal-700 hover:underline mt-0.5"
                        >
                          {expandedId === l.id ? 'بستن تغییرات (Diff)' : 'مشاهده تغییرات (Diff)'}
                        </button>
                      )}
                    </td>
                    <td className="py-2.5 px-2 font-mono text-slate-500 tabular-nums" dir="ltr">
                      {l.ip_address || '—'}
                    </td>
                    <td className="py-2.5 px-2 text-slate-500 tabular-nums whitespace-nowrap">
                      {formatJalaliDateTime(l.created_at, locale)}
                    </td>
                  </tr>
                  {expandedId === l.id && l.diff_json && (
                    <tr className="bg-slate-50">
                      <td colSpan={5} className="p-3">
                        <pre dir="ltr" className="text-[11px] font-mono text-slate-700 overflow-x-auto">
                          {l.diff_json}
                        </pre>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
