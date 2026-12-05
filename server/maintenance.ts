import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { revokeAllUserSessions } from './auth.ts';
import {
  db,
  getCrmSystemSettings,
  getDataDirPath,
  getDatabaseFilePath,
  logAudit,
  purgeExpiredAuditLogs,
} from './db.ts';
import { logger } from './logger.ts';

const SAFE_BACKUP_NAME_RE = /^kojaqom-backup-[a-zA-Z0-9._-]{4,80}\.sqlite$/;

export function getBackupsDir(): string {
  const dir = path.join(getDataDirPath(), 'backups');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function resolveSafeBackupPath(filename: string): string {
  const clean = filename.trim();
  if (!SAFE_BACKUP_NAME_RE.test(clean) || clean.includes('..') || clean.includes('/') || clean.includes('\\')) {
    throw new Error('نام فایل پشتیبان نامعتبر است.');
  }
  const baseDir = path.resolve(getBackupsDir());
  const fullPath = path.resolve(baseDir, clean);
  if (!fullPath.startsWith(baseDir + path.sep)) {
    throw new Error('مسیر فایل پشتیبان خارج از دایرکتوری مجاز است.');
  }
  return fullPath;
}

export function getHealthStatus() {
  const dbPath = getDatabaseFilePath();
  let dbOk = false;
  let storageStatus: 'ok' | 'memory' | 'error' = 'ok';
  let queues = { verify_pending_tx: 0, sms_pending: 0, webhook_pending: 0 };

  try {
    const ping = db.prepare('SELECT 1 AS ok').get() as { ok: number } | undefined;
    dbOk = ping?.ok === 1;
    queues = {
      verify_pending_tx: (
        db.prepare(`SELECT COUNT(*) AS c FROM transactions WHERE status = 'verify_pending'`).get() as { c: number }
      ).c,
      sms_pending: (
        db.prepare(`SELECT COUNT(*) AS c FROM sms_queue WHERE status = 'pending'`).get() as { c: number }
      ).c,
      webhook_pending: (
        db.prepare(`SELECT COUNT(*) AS c FROM webhook_deliveries WHERE status = 'pending'`).get() as { c: number }
      ).c,
    };
  } catch {
    dbOk = false;
  }

  if (dbPath === ':memory:') {
    storageStatus = 'memory';
  } else {
    try {
      const dataDir = getDataDirPath();
      fs.accessSync(dataDir, fs.constants.R_OK | fs.constants.W_OK);
      storageStatus = 'ok';
    } catch {
      storageStatus = 'error';
    }
  }

  const healthy = dbOk && storageStatus !== 'error';
  return {
    ok: healthy,
    status: healthy ? ('healthy' as const) : ('degraded' as const),
    service: 'kojaqom-crm',
    version: '3.0.0',
    timestamp_utc: new Date().toISOString(),
    uptime_sec: Math.round(process.uptime()),
    checks: {
      database: dbOk ? 'ok' : 'error',
      storage: storageStatus,
    },
    queues,
  };
}

export async function createDatabaseBackup(label?: string): Promise<{
  filename: string;
  size_bytes: number;
  sha256: string;
  created_at_utc: string;
}> {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const safeLabel = (label || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 20);
  const rand = crypto.randomBytes(3).toString('hex');
  const filename = `kojaqom-backup-${stamp}${safeLabel ? `-${safeLabel}` : ''}-${rand}.sqlite`;
  const destPath = resolveSafeBackupPath(filename);

  await db.backup(destPath);

  const stat = fs.statSync(destPath);
  const sha256 = crypto.createHash('sha256').update(fs.readFileSync(destPath)).digest('hex');

  logger.info('db_backup_created', { filename, size_bytes: stat.size });
  return {
    filename,
    size_bytes: stat.size,
    sha256,
    created_at_utc: stat.mtime.toISOString(),
  };
}

export function listDatabaseBackups(): Array<{
  filename: string;
  size_bytes: number;
  created_at_utc: string;
}> {
  const dir = getBackupsDir();
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && SAFE_BACKUP_NAME_RE.test(e.name))
    .map((e) => {
      const st = fs.statSync(path.join(dir, e.name));
      return {
        filename: e.name,
        size_bytes: st.size,
        created_at_utc: st.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.created_at_utc.localeCompare(a.created_at_utc));
}

export function verifyBackupIntegrity(filename: string): {
  ok: boolean;
  integrity: string;
  tables_verified: boolean;
  error?: string;
} {
  const fullPath = resolveSafeBackupPath(filename);
  if (!fs.existsSync(fullPath)) {
    return { ok: false, integrity: 'missing', tables_verified: false, error: 'فایل پشتیبان یافت نشد.' };
  }

  let checkDb: Database.Database | null = null;
  try {
    checkDb = new Database(fullPath, { readonly: true, fileMustExist: true });
    const res = checkDb.pragma('quick_check', { simple: true }) as string;
    const required = ['users', 'places', 'leads', 'audit_logs'];
    const found = (
      checkDb
        .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('users','places','leads','audit_logs')`)
        .all() as Array<{ name: string }>
    ).map((r) => r.name);
    const tablesVerified = required.every((t) => found.includes(t));
    const ok = res === 'ok' && tablesVerified;
    return { ok, integrity: String(res), tables_verified: tablesVerified };
  } catch (err) {
    return {
      ok: false,
      integrity: 'corrupt',
      tables_verified: false,
      error: err instanceof Error ? err.message : 'فایل پشتیبان معتبر نیست.',
    };
  } finally {
    checkDb?.close();
  }
}

export interface PurgeResult {
  dry_run: boolean;
  retention_days: number;
  audit_retention_days: number;
  counts: {
    sms_logs: number;
    sms_queue: number;
    webhook_deliveries: number;
    automation_runs: number;
    refresh_tokens: number;
    idempotency_keys: number;
    otp_challenges: number;
    captcha_challenges: number;
    audit_logs: number;
  };
}

export function runDataPurge(options?: {
  retentionDays?: number;
  auditRetentionDays?: number;
  dryRun?: boolean;
}): PurgeResult {
  const cfg = getCrmSystemSettings();
  const retentionDays = Math.max(30, Math.floor(options?.retentionDays ?? cfg.data_retention_days ?? 365));
  const auditRetentionDays = Math.max(90, Math.floor(options?.auditRetentionDays ?? cfg.audit_retention_days ?? 90));
  const dryRun = Boolean(options?.dryRun);

  const countOf = (sql: string, ...args: unknown[]) => (db.prepare(sql).get(...args) as { c: number }).c;

  if (dryRun) {
    return {
      dry_run: true,
      retention_days: retentionDays,
      audit_retention_days: auditRetentionDays,
      counts: {
        sms_logs: countOf(`SELECT COUNT(*) AS c FROM sms_logs WHERE created_at < datetime('now', '-' || ? || ' days')`, retentionDays),
        sms_queue: countOf(
          `SELECT COUNT(*) AS c FROM sms_queue WHERE status IN ('sent', 'failed') AND created_at < datetime('now', '-' || ? || ' days')`,
          retentionDays
        ),
        webhook_deliveries: countOf(
          `SELECT COUNT(*) AS c FROM webhook_deliveries WHERE status IN ('delivered', 'failed', 'blocked_ssrf') AND created_at < datetime('now', '-' || ? || ' days')`,
          retentionDays
        ),
        automation_runs: countOf(
          `SELECT COUNT(*) AS c FROM automation_runs WHERE created_at < datetime('now', '-' || ? || ' days')`,
          retentionDays
        ),
        refresh_tokens: countOf(
          `SELECT COUNT(*) AS c FROM refresh_tokens WHERE (revoked_at IS NOT NULL OR expires_at < datetime('now')) AND created_at < datetime('now', '-14 days')`
        ),
        idempotency_keys: countOf(`SELECT COUNT(*) AS c FROM idempotency_keys WHERE created_at < datetime('now', '-7 days')`),
        otp_challenges: countOf(`SELECT COUNT(*) AS c FROM otp_challenges WHERE expires_at < datetime('now', '-1 day')`),
        captcha_challenges: countOf(`SELECT COUNT(*) AS c FROM captcha_challenges WHERE expires_at < datetime('now', '-1 hour')`),
        audit_logs: countOf(`SELECT COUNT(*) AS c FROM audit_logs WHERE created_at < datetime('now', '-' || ? || ' days')`, auditRetentionDays),
      },
    };
  }

  const counts = {
    sms_logs: db
      .prepare(`DELETE FROM sms_logs WHERE created_at < datetime('now', '-' || ? || ' days')`)
      .run(retentionDays).changes,
    sms_queue: db
      .prepare(
        `DELETE FROM sms_queue WHERE status IN ('sent', 'failed') AND created_at < datetime('now', '-' || ? || ' days')`
      )
      .run(retentionDays).changes,
    webhook_deliveries: db
      .prepare(
        `DELETE FROM webhook_deliveries WHERE status IN ('delivered', 'failed', 'blocked_ssrf') AND created_at < datetime('now', '-' || ? || ' days')`
      )
      .run(retentionDays).changes,
    automation_runs: db
      .prepare(`DELETE FROM automation_runs WHERE created_at < datetime('now', '-' || ? || ' days')`)
      .run(retentionDays).changes,
    refresh_tokens: db
      .prepare(
        `DELETE FROM refresh_tokens WHERE (revoked_at IS NOT NULL OR expires_at < datetime('now')) AND created_at < datetime('now', '-14 days')`
      )
      .run().changes,
    idempotency_keys: db
      .prepare(`DELETE FROM idempotency_keys WHERE created_at < datetime('now', '-7 days')`)
      .run().changes,
    otp_challenges: db.prepare(`DELETE FROM otp_challenges WHERE expires_at < datetime('now', '-1 day')`).run().changes,
    captcha_challenges: db
      .prepare(`DELETE FROM captcha_challenges WHERE expires_at < datetime('now', '-1 hour')`)
      .run().changes,
    audit_logs: purgeExpiredAuditLogs(auditRetentionDays),
  };

  logger.info('data_purge_executed', { retention_days: retentionDays, audit_retention_days: auditRetentionDays, counts });
  return {
    dry_run: false,
    retention_days: retentionDays,
    audit_retention_days: auditRetentionDays,
    counts,
  };
}

export function exportUserDataBundle(targetUserId: number): Record<string, unknown> | null {
  const user = db
    .prepare(
      'SELECT id, uuid, name, email, phone, mobile_e164, mobile_verified, role, is_active, created_at, last_login_at FROM users WHERE id = ?'
    )
    .get(targetUserId) as Record<string, unknown> | undefined;
  if (!user) return null;

  const owner = db
    .prepare('SELECT id, uuid, name, brand_name, phone, email, verified, is_blocked, created_at FROM owners WHERE user_id = ?')
    .get(targetUserId) as { id: number } | undefined;

  const bookmarks = db
    .prepare(`
      SELECT p.uuid AS place_uuid, p.slug, p.title, b.created_at
      FROM bookmarks b INNER JOIN places p ON p.id = b.place_id
      WHERE b.user_id = ?
    `)
    .all(targetUserId);

  const reviews = db
    .prepare(`
      SELECT r.uuid, p.title AS place_title, r.rating, r.body, r.status, r.created_at
      FROM reviews r INNER JOIN places p ON p.id = r.place_id
      WHERE r.user_id = ?
    `)
    .all(targetUserId);

  const tickets = db
    .prepare('SELECT id, uuid, subject, category, priority, status, created_at FROM tickets WHERE reporter_user_id = ? OR owner_id = ?')
    .all(targetUserId, owner?.id ?? -1);

  const transactions = owner
    ? db
        .prepare('SELECT id, plan_id, amount_toman, gateway, status, ref_id, card_pan_masked, created_at, paid_at FROM transactions WHERE owner_id = ?')
        .all(owner.id)
    : [];

  return {
    exported_at_utc: new Date().toISOString(),
    user,
    owner: owner || null,
    bookmarks,
    reviews,
    tickets,
    transactions,
  };
}

export function anonymizeUserRecord(
  targetUserId: number,
  actor: { id: number; role: string; name: string; ip: string }
): { ok: true } | { ok: false; status: number; error: string } {
  const user = db.prepare('SELECT id, role, name FROM users WHERE id = ?').get(targetUserId) as
    | { id: number; role: string; name: string }
    | undefined;
  if (!user) {
    return { ok: false, status: 404, error: 'کاربر مورد نظر یافت نشد.' };
  }
  if (user.role === 'owner_admin') {
    return { ok: false, status: 403, error: 'حذف یا ناشناس‌سازی مدیر اصلی (owner_admin) مجاز نیست.' };
  }

  const anonTag = crypto.randomBytes(6).toString('hex');
  db.transaction(() => {
    db.prepare('DELETE FROM bookmarks WHERE user_id = ?').run(targetUserId);
    db.prepare(`UPDATE reviews SET author_name = 'کاربر حذف‌شده', user_id = NULL WHERE user_id = ?`).run(targetUserId);
    db.prepare(`UPDATE ticket_messages SET sender_name = 'کاربر حذف‌شده' WHERE sender_user_id = ?`).run(targetUserId);
    db.prepare(`
      UPDATE owners
      SET name = 'مالک ناشناس‌شده', phone = '', email = '', portal_active = 0
      WHERE user_id = ?
    `).run(targetUserId);
    db.prepare(`
      UPDATE users
      SET name = 'کاربر حذف‌شده',
          email = ?,
          phone = '',
          mobile_e164 = NULL,
          mobile_verified = 0,
          is_active = 0,
          totp_secret_enc = NULL,
          totp_iv = NULL,
          totp_tag = NULL,
          totp_enabled = 0,
          jwt_version = jwt_version + 1
      WHERE id = ?
    `).run(`deleted+${anonTag}@anonymized.kojaqom.local`, targetUserId);
  })();

  revokeAllUserSessions(targetUserId);
  logAudit({
    actorUserId: actor.id,
    actorRole: actor.role,
    actorName: actor.name,
    action: 'admin_dsar_user_anonymized',
    refType: 'user',
    refId: targetUserId,
    details: `ناشناس‌سازی و حذف داده‌های شخصی کاربر #${targetUserId}`,
    ip: actor.ip,
  });

  return { ok: true };
}
