import fs from 'node:fs';
import { Router } from 'express';
import { z } from 'zod';
import { logAudit } from '../db.ts';
import {
  anonymizeUserRecord,
  createDatabaseBackup,
  exportUserDataBundle,
  getHealthStatus,
  listDatabaseBackups,
  resolveSafeBackupPath,
  runDataPurge,
  verifyBackupIntegrity,
} from '../maintenance.ts';
import { AuthedRequest, getClientIp, requireOwnerAdmin, requirePermission } from '../middleware.ts';

export const crmPhase6Router = Router();

crmPhase6Router.get('/ops/health', requirePermission('settings.manage'), (_req, res) => {
  res.json(getHealthStatus());
});

crmPhase6Router.get('/ops/backups', requirePermission('settings.manage'), (_req, res) => {
  res.json({ items: listDatabaseBackups() });
});

crmPhase6Router.post('/ops/backups', requireOwnerAdmin, async (req: AuthedRequest, res) => {
  try {
    const label = typeof req.body?.label === 'string' ? req.body.label : 'manual';
    const created = await createDatabaseBackup(label);
    logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorName: req.user!.name,
      action: 'db_backup_created',
      refType: 'backup',
      refId: created.filename,
      details: `ایجاد نسخه پشتیبان دیتابیس (${created.size_bytes} بایت)`,
      ip: getClientIp(req),
    });
    res.status(201).json({ ok: true, backup: created, message: 'نسخه پشتیبان دیتابیس با موفقیت ایجاد شد.' });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'خطا در ایجاد نسخه پشتیبان.' });
  }
});

crmPhase6Router.post('/ops/backups/:filename/verify', requirePermission('settings.manage'), (req, res) => {
  try {
    const result = verifyBackupIntegrity(String(req.params.filename || ''));
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json({ ...result, message: 'سلامت و ساختار فایل پشتیبان تایید شد.' });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'فایل پشتیبان نامعتبر است.' });
  }
});

crmPhase6Router.get('/ops/backups/:filename/download', requireOwnerAdmin, (req: AuthedRequest, res) => {
  try {
    const filename = String(req.params.filename || '');
    const fullPath = resolveSafeBackupPath(filename);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'فایل پشتیبان یافت نشد.' });
      return;
    }

    logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorName: req.user!.name,
      action: 'db_backup_downloaded',
      refType: 'backup',
      refId: filename,
      details: `دانلود فایل پشتیبان ${filename}`,
      ip: getClientIp(req),
    });

    res.setHeader('Content-Type', 'application/x-sqlite3');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(fullPath);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'درخواست دانلود نامعتبر است.' });
  }
});

const purgeSchema = z.object({
  retention_days: z.coerce.number().int().min(30).max(3650).optional(),
  audit_retention_days: z.coerce.number().int().min(90).max(3650).optional(),
  dry_run: z.boolean().optional().default(true),
});

crmPhase6Router.post('/ops/purge', requireOwnerAdmin, (req: AuthedRequest, res) => {
  const parsed = purgeSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'پارامترهای پاک‌سازی دوره‌ای نامعتبر است.' });
    return;
  }

  const result = runDataPurge({
    retentionDays: parsed.data.retention_days,
    auditRetentionDays: parsed.data.audit_retention_days,
    dryRun: parsed.data.dry_run,
  });

  if (!result.dry_run) {
    logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorName: req.user!.name,
      action: 'data_retention_purge_executed',
      refType: 'system',
      refId: 'purge',
      details: `پاک‌سازی داده‌های منقضی‌شده (بازه ${result.retention_days} روز / لاگ حسابرسی ${result.audit_retention_days} روز)`,
      diff: result.counts,
      ip: getClientIp(req),
    });
  }

  res.json({
    ok: true,
    ...result,
    message: result.dry_run
      ? 'پیش‌نمایش پاک‌سازی محاسبه شد (هیچ رکوردی حذف نشد).'
      : 'پاک‌سازی داده‌های قدیمی مطابق سیاست نگه‌داری اجرا شد.',
  });
});

crmPhase6Router.get('/ops/dsar/users/:id/export', requirePermission('user.manage'), (req: AuthedRequest, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    res.status(400).json({ error: 'شناسه کاربر نامعتبر است.' });
    return;
  }
  const bundle = exportUserDataBundle(targetId);
  if (!bundle) {
    res.status(404).json({ error: 'کاربر یافت نشد.' });
    return;
  }

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'admin_dsar_user_exported',
    refType: 'user',
    refId: targetId,
    details: `تهیه خروجی داده‌های شخصی کاربر #${targetId}`,
    ip: getClientIp(req),
  });

  res.setHeader('Content-Disposition', `attachment; filename="kojaqom-user-${targetId}-dsar.json"`);
  res.json(bundle);
});

crmPhase6Router.post('/ops/dsar/users/:id/anonymize', requireOwnerAdmin, (req: AuthedRequest, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    res.status(400).json({ error: 'شناسه کاربر نامعتبر است.' });
    return;
  }

  const result = anonymizeUserRecord(targetId, {
    id: req.user!.id,
    role: req.user!.role,
    name: req.user!.name,
    ip: getClientIp(req),
  });

  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  res.json({ ok: true, message: 'اطلاعات شخصی کاربر ناشناس‌سازی و حساب وی غیرفعال شد.' });
});
