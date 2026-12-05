import React, { useCallback, useEffect, useState } from 'react';
import { Activity, CheckCircle2, Database, Download, ExternalLink, RefreshCw, Trash2 } from 'lucide-react';
import { apiFetch, AuthUser, faDate, faNum, getAccessToken, hasPermission } from '../lib/api';

interface HealthPayload {
  ok: boolean;
  status: 'healthy' | 'degraded';
  version: string;
  uptime_sec: number;
  checks: { database: string; storage: string };
  queues: { verify_pending_tx: number; sms_pending: number; webhook_pending: number };
}

interface BackupItem {
  filename: string;
  size_bytes: number;
  created_at_utc: string;
}

interface PurgeResult {
  dry_run: boolean;
  retention_days: number;
  audit_retention_days: number;
  counts: Record<string, number>;
  message: string;
}

export function CrmOpsMaintenanceCard({
  user,
  onFeedback,
}: {
  user: AuthUser;
  onFeedback: (msg: string) => void;
}) {
  const canSettings = hasPermission(user, 'settings.manage');
  const isOwnerAdmin = user.role === 'owner_admin';
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [purgePreview, setPurgePreview] = useState<PurgeResult | null>(null);
  const [busy, setBusy] = useState(false);

  const loadOps = useCallback(async () => {
    if (!canSettings) return;
    try {
      const [h, b] = await Promise.all([
        apiFetch<HealthPayload>('/api/admin/ops/health'),
        apiFetch<{ items: BackupItem[] }>('/api/admin/ops/backups'),
      ]);
      setHealth(h);
      setBackups(b.items);
    } catch {
      // ignore
    }
  }, [canSettings]);

  useEffect(() => {
    void loadOps();
  }, [loadOps]);

  if (!canSettings) return null;

  const triggerBackup = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/ops/backups', {
        method: 'POST',
        body: JSON.stringify({ label: 'panel' }),
      });
      onFeedback(res.message);
      await loadOps();
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در پشتیبان‌گیری');
    } finally {
      setBusy(false);
    }
  };

  const verifyBackup = async (filename: string) => {
    try {
      const res = await apiFetch<{ message?: string; integrity: string }>(`/api/admin/ops/backups/${encodeURIComponent(filename)}/verify`, {
        method: 'POST',
      });
      onFeedback(res.message || `نتیجه بررسی سلامت: ${res.integrity}`);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'فایل پشتیبان معتبر نیست.');
    }
  };

  const downloadBackup = async (filename: string) => {
    const token = getAccessToken();
    const res = await fetch(`/api/admin/ops/backups/${encodeURIComponent(filename)}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) {
      onFeedback('امکان دانلود فایل پشتیبان وجود ندارد.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runPurge = async (dryRun: boolean) => {
    setBusy(true);
    try {
      const res = await apiFetch<PurgeResult>('/api/admin/ops/purge', {
        method: 'POST',
        body: JSON.stringify({ dry_run: dryRun }),
      });
      setPurgePreview(res);
      onFeedback(res.message);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : 'خطا در اجرای پاک‌سازی دوره‌ای');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Database className="w-5 h-5 text-teal-700" />
            عملیات نگهداری، سلامت سرویس، پشتیبان‌گیری و پاک‌سازی داده‌ها
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            سازگار با هاست cPanel (بک‌آپ اتمیک SQLite بیرون از ریشه وب) و استقرار Docker
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/openapi.json"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-700"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            مستندات OpenAPI
          </a>
          <button
            type="button"
            onClick={() => void loadOps()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-700"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            بروزرسانی وضعیت
          </button>
        </div>
      </div>

      {/* Live Health Metrics */}
      {health && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 tabular-nums">
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
            <div className="text-[11px] text-slate-500 flex items-center gap-1">
              <Activity className="w-3.5 h-3.5 text-emerald-600" /> وضعیت سرویس
            </div>
            <div className={`text-sm font-bold mt-1 ${health.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
              {health.ok ? 'سالم (Healthy)' : 'نیازمند بررسی'}
            </div>
          </div>
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
            <div className="text-[11px] text-slate-500">دیتابیس / فضای ذخیره</div>
            <div className="text-sm font-bold text-slate-900 mt-1">
              {health.checks.database} / {health.checks.storage}
            </div>
          </div>
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
            <div className="text-[11px] text-slate-500">تراکنش‌های در صف بازیابی</div>
            <div className="text-sm font-bold text-slate-900 mt-1">{faNum(health.queues.verify_pending_tx)}</div>
          </div>
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
            <div className="text-[11px] text-slate-500">پیامک‌های در صف ارسال</div>
            <div className="text-sm font-bold text-slate-900 mt-1">{faNum(health.queues.sms_pending)}</div>
          </div>
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
            <div className="text-[11px] text-slate-500">وب‌هوک‌های در صف ارسال</div>
            <div className="text-sm font-bold text-slate-900 mt-1">{faNum(health.queues.webhook_pending)}</div>
          </div>
        </div>
      )}

      {/* Backups List */}
      <div className="space-y-3 pt-2 border-t border-slate-100">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold text-slate-900">نسخه‌های پشتیبان دیتابیس ({faNum(backups.length)})</h4>
          {isOwnerAdmin && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void triggerBackup()}
              className="px-3.5 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-lg"
            >
              تهیه پشتیبان آنلاین جدید
            </button>
          )}
        </div>

        {backups.length === 0 ? (
          <p className="text-xs text-slate-500">هنوز فایل پشتیبانی ایجاد نشده است.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right tabular-nums">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 px-2">نام فایل</th>
                  <th className="py-2 px-2">حجم</th>
                  <th className="py-2 px-2">تاریخ ایجاد</th>
                  <th className="py-2 px-2">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {backups.slice(0, 10).map((b) => (
                  <tr key={b.filename}>
                    <td className="py-2 px-2 font-mono" dir="ltr">{b.filename}</td>
                    <td className="py-2 px-2">{faNum(Math.max(1, Math.round(b.size_bytes / 1024)))} کیلوبایت</td>
                    <td className="py-2 px-2 text-slate-500">{faDate(b.created_at_utc)}</td>
                    <td className="py-2 px-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void verifyBackup(b.filename)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 hover:bg-slate-50 rounded-md font-semibold text-slate-700"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        بررسی سلامت
                      </button>
                      {isOwnerAdmin && (
                        <button
                          type="button"
                          onClick={() => void downloadBackup(b.filename)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 border border-teal-200 hover:bg-teal-50 rounded-md font-semibold text-teal-800"
                        >
                          <Download className="w-3.5 h-3.5" />
                          دانلود
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Data Retention Purge */}
      {isOwnerAdmin && (
        <div className="space-y-3 pt-4 border-t border-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-slate-900">پاک‌سازی داده‌های منقضی‌شده (Retention Purge)</h4>
              <p className="text-xs text-slate-500">
                حذف گزارش‌های عملیاتی قدیمی، توکن‌های منقضی‌شده و لاگ‌های حسابرسی بالای ۹۰ روز مطابق سیاست نگه‌داری
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void runPurge(true)}
                className="px-3 py-1.5 text-xs font-semibold border border-slate-300 hover:bg-slate-50 rounded-lg text-slate-800"
              >
                پیش‌نمایش پاک‌سازی
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runPurge(false)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-rose-700 hover:bg-rose-800 text-white rounded-lg"
              >
                <Trash2 className="w-3.5 h-3.5" />
                اجرای پاک‌سازی
              </button>
            </div>
          </div>

          {purgePreview && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex flex-wrap gap-4 tabular-nums">
              <span>حالت: <strong>{purgePreview.dry_run ? 'پیش‌نمایش (بدون حذف)' : 'اجراشده'}</strong></span>
              <span>لاگ پیامک: <strong>{faNum(purgePreview.counts.sms_logs || 0)}</strong></span>
              <span>وب‌هوک‌ها: <strong>{faNum(purgePreview.counts.webhook_deliveries || 0)}</strong></span>
              <span>توکن نشست منقضی: <strong>{faNum(purgePreview.counts.refresh_tokens || 0)}</strong></span>
              <span>کدهای OTP/کپچا: <strong>{faNum((purgePreview.counts.otp_challenges || 0) + (purgePreview.counts.captcha_challenges || 0))}</strong></span>
              <span>لاگ حسابرسی منقضی: <strong>{faNum(purgePreview.counts.audit_logs || 0)}</strong></span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
