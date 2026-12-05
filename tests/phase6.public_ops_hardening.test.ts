import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import cookieParser from 'cookie-parser';
import express from 'express';

process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kq-phase6-data-'));
process.env.JWT_SECRET = 'phase6-test-jwt-secret-key-at-least-32-chars-long';
process.env.SECRETS_MASTER_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const dbMod = await import('../server/db.ts');
const authMod = await import('../server/auth.ts');
const mwMod = await import('../server/middleware.ts');
const captchaMod = await import('../server/captcha.ts');
const secretsMod = await import('../server/secrets.ts');
const maintMod = await import('../server/maintenance.ts');
const loggerMod = await import('../server/logger.ts');
const { publicRouter } = await import('../server/routes/public.ts');
const { adminRouter } = await import('../server/routes/admin.ts');

let server: http.Server;
let baseUrl = '';
let adminToken = '';
let salesToken = '';
let citizenToken = '';
let citizenUserId = 0;

function solvePromptEn(promptEn: string): string {
  const m = promptEn.match(/(\d+)\s*([+-])\s*(\d+)/);
  assert.ok(m, `unexpected prompt_en: ${promptEn}`);
  const a = Number(m[1]);
  const b = Number(m[3]);
  return String(m[2] === '+' ? a + b : a - b);
}

describe('Phase 6 — Geo Search, Cursor Pagination, Dual CAPTCHA, Health, Backup/Purge & DSAR', () => {
  before(async () => {
    dbMod.initSchema();

    // Seed category & neighborhood
    dbMod.db.prepare(`INSERT OR IGNORE INTO categories (slug, name, sort_order) VALUES ('cafe-p6', 'کافه فاز۶', 1)`).run();
    dbMod.db
      .prepare(`INSERT OR IGNORE INTO neighborhoods (slug, name, lat, lng) VALUES ('haram-p6', 'اطراف حرم', 34.6416, 50.8789)`)
      .run();

    // Owner Admin with 2FA enabled
    const adminInfo = dbMod.db
      .prepare(`INSERT INTO users (uuid, name, email, password_hash, role, is_active, totp_enabled) VALUES (?, ?, ?, ?, 'owner_admin', 1, 1)`)
      .run(crypto.randomUUID(), 'مدیر اصلی فاز۶', 'owneradmin.p6@kojaqom.ir', authMod.hashPassword('AdminPass123!'));
    const adminUser = authMod.getUserById(Number(adminInfo.lastInsertRowid))!;
    adminToken = authMod.signAccessToken({ sub: adminUser.id, role: adminUser.role, jv: adminUser.jwt_version, scope: 'full' });

    // Sales user
    const salesInfo = dbMod.db
      .prepare(`INSERT INTO users (uuid, name, email, password_hash, role, is_active, totp_enabled) VALUES (?, ?, ?, ?, 'sales', 1, 0)`)
      .run(crypto.randomUUID(), 'کارشناس فاز۶', 'sales.p6@kojaqom.ir', authMod.hashPassword('SalesPass123!'));
    const salesUser = authMod.getUserById(Number(salesInfo.lastInsertRowid))!;
    salesToken = authMod.signAccessToken({ sub: salesUser.id, role: salesUser.role, jv: salesUser.jwt_version, scope: 'full' });

    // Citizen user for DSAR tests
    const citizenInfo = dbMod.db
      .prepare(`INSERT INTO users (uuid, name, email, phone, password_hash, role, is_active) VALUES (?, ?, ?, ?, ?, 'citizen', 1)`)
      .run(crypto.randomUUID(), 'شهروند آزمایشی فاز۶', 'citizen.p6@kojaqom.ir', '09123334455', authMod.hashPassword('CitizenPass123!'));
    citizenUserId = Number(citizenInfo.lastInsertRowid);
    const citizenUser = authMod.getUserById(citizenUserId)!;
    citizenToken = authMod.signAccessToken({ sub: citizenUser.id, role: citizenUser.role, jv: citizenUser.jwt_version, scope: 'full' });

    const app = express();
    app.use(mwMod.securityHeaders);
    app.use(loggerMod.requestLogger);
    app.use(cookieParser());
    app.use(express.json());
    app.use(mwMod.attachOptionalAuth);
    app.get('/healthz', mwMod.noStoreCache, (_req, res) => {
      const st = maintMod.getHealthStatus();
      res.status(st.ok ? 200 : 503).json(st);
    });
    app.get('/api/openapi.json', (_req, res) => {
      res.sendFile(path.resolve(process.cwd(), 'docs/openapi.json'));
    });
    app.use('/api/admin', adminRouter);
    app.use('/api', publicRouter);

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    captchaMod.setHcaptchaVerifierOverride(null);
    await new Promise<void>((resolve) => server.close(() => resolve()));
    try {
      fs.rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup errors
    }
  });

  it('performs bounding-box + Haversine geo search, public UUID lookup, and disjoint SQL cursor pagination', async () => {
    const catId = (dbMod.db.prepare(`SELECT id FROM categories WHERE slug = 'cafe-p6'`).get() as { id: number }).id;
    const neighId = (dbMod.db.prepare(`SELECT id FROM neighborhoods WHERE slug = 'haram-p6'`).get() as { id: number }).id;

    const near1Uuid = crypto.randomUUID();
    const near2Uuid = crypto.randomUUID();
    const farUuid = crypto.randomUUID();

    const ins = dbMod.db.prepare(`
      INSERT INTO places (uuid, slug, title, place_type, category_id, neighborhood_id, address, lat, lng, rating, status, visibility_status)
      VALUES (?, ?, ?, 'business', ?, ?, 'قم', ?, ?, ?, 'publish', 'public')
    `);
    ins.run(near1Uuid, 'p6-near-1', 'کافه نزدیک یک', catId, neighId, 34.642, 50.879, 4.8);
    ins.run(near2Uuid, 'p6-near-2', 'کافه نزدیک دو', catId, neighId, 34.651, 50.885, 4.5);
    ins.run(farUuid, 'p6-far-away', 'مجتمع خارج از شعاع', catId, neighId, 34.81, 51.09, 4.9);

    // 1. Geo radius search (3km around 34.6416, 50.8789) sorted by distance
    const rGeo = await fetch(`${baseUrl}/api/places?lat=34.6416&lng=50.8789&radius_km=3&sort=distance`);
    assert.equal(rGeo.status, 200);
    const geoBody = (await rGeo.json()) as { items: Array<{ slug: string; distance_km: number }> };
    assert.ok(geoBody.items.some((i) => i.slug === 'p6-near-1'));
    assert.ok(geoBody.items.some((i) => i.slug === 'p6-near-2'));
    assert.ok(!geoBody.items.some((i) => i.slug === 'p6-far-away'), 'far place must be excluded by bbox + Haversine');
    assert.equal(geoBody.items[0].slug, 'p6-near-1', 'closest place must appear first');
    assert.ok(geoBody.items[0].distance_km <= geoBody.items[1].distance_km);

    // 2. Public UUID lookup on /api/places/:slug
    const rUuid = await fetch(`${baseUrl}/api/places/${near1Uuid}`);
    assert.equal(rUuid.status, 200);
    const uuidBody = (await rUuid.json()) as { place: { uuid: string; slug: string } };
    assert.equal(uuidBody.place.uuid, near1Uuid);
    assert.equal(uuidBody.place.slug, 'p6-near-1');

    // 3. Keyset cursor pagination (limit=2, sort=newest)
    const rPage1 = await fetch(`${baseUrl}/api/places?sort=newest&limit=2`);
    assert.equal(rPage1.status, 200);
    const p1 = (await rPage1.json()) as {
      items: Array<{ id: number; uuid: string }>;
      has_more: boolean;
      next_cursor: string | null;
      pagination_mode: string;
    };
    assert.equal(p1.pagination_mode, 'cursor');
    assert.equal(p1.items.length, 2);
    assert.equal(p1.has_more, true);
    assert.ok(p1.next_cursor);

    const rPage2 = await fetch(`${baseUrl}/api/places?sort=newest&limit=2&cursor=${encodeURIComponent(p1.next_cursor!)}`);
    assert.equal(rPage2.status, 200);
    const p2 = (await rPage2.json()) as { items: Array<{ id: number }> };
    assert.ok(p2.items.length >= 1);
    const p1Ids = new Set(p1.items.map((i) => i.id));
    for (const item of p2.items) {
      assert.ok(!p1Ids.has(item.id), 'cursor pages must be strictly disjoint');
    }
  });

  it('enforces honeypot, single-use internal CAPTCHA anti-replay, and hCaptcha fallback policies', async () => {
    // 1. Filled honeypot must be rejected
    const rHp = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'ربات',
        contact_info: 'bot@example.com',
        message: 'این یک پیام آزمایشی رباتی است',
        _hp: 'http://spam.example',
      }),
    });
    assert.equal(rHp.status, 400);
    assert.equal(((await rHp.json()) as { code: string }).code, 'CAPTCHA_HONEYPOT_TRIGGERED');

    // 2. Internal CAPTCHA: issue -> solve -> succeed once -> replay MUST fail
    const rCh = await fetch(`${baseUrl}/api/captcha/challenge`, { method: 'POST' });
    assert.equal(rCh.status, 200);
    const ch = (await rCh.json()) as { challenge_id: string; prompt_en: string };
    const ans = solvePromptEn(ch.prompt_en);

    const rOk = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'کاربر واقعی',
        contact_info: '09121112233',
        subject: 'سؤال',
        message: 'این پیام با کپچای داخلی ارسال شده است.',
        captcha_challenge_id: ch.challenge_id,
        captcha_answer: ans,
      }),
    });
    assert.equal(rOk.status, 201);

    // Replay same challenge -> MUST fail!
    const rReplay = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'تلاش تکرار',
        contact_info: '09121112233',
        message: 'تلاش برای استفاده مجدد از چالش مصرف‌شده',
        captcha_challenge_id: ch.challenge_id,
        captcha_answer: ans,
      }),
    });
    assert.equal(rReplay.status, 400);

    // 3. Switch to hCaptcha + configure vault keys
    secretsMod.setVaultSecret('hcaptcha_site_key', 'site-key-test-1234', null);
    secretsMod.setVaultSecret('hcaptcha_secret_key', 'secret-key-test-5678', null);
    const cfg = dbMod.getCrmSystemSettings();
    dbMod.setSetting('crm_system_settings', {
      ...cfg,
      captcha_provider: 'hcaptcha',
      captcha_fallback_policy: 'fail_closed',
    });

    // Simulate hCaptcha outage with fail_closed -> 503
    captchaMod.setHcaptchaVerifierOverride(async () => ({ ok: false, unavailable: true, error: 'timeout' }));
    const rClosed = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'تست اختلال',
        contact_info: '09121112244',
        message: 'تست سیاست مسدودسازی هنگام اختلال hCaptcha',
        hcaptcha_token: 'tok-outage',
      }),
    });
    assert.equal(rClosed.status, 503);

    // Switch to fallback_to_internal -> accepts valid internal challenge during hCaptcha outage!
    dbMod.setSetting('crm_system_settings', {
      ...cfg,
      captcha_provider: 'hcaptcha',
      captcha_fallback_policy: 'fallback_to_internal',
    });
    const rCh2 = await fetch(`${baseUrl}/api/captcha/challenge`, { method: 'POST' });
    const ch2 = (await rCh2.json()) as { challenge_id: string; prompt_en: string };
    const rFallbackOk = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'تست جایگزین داخلی',
        contact_info: '09121112255',
        message: 'تست موفقیت‌آمیز جایگزینی کپچای داخلی هنگام اختلال',
        captcha_challenge_id: ch2.challenge_id,
        captcha_answer: solvePromptEn(ch2.prompt_en),
      }),
    });
    assert.equal(rFallbackOk.status, 201);

    // Reset back to internal default
    captchaMod.setHcaptchaVerifierOverride(null);
    dbMod.setSetting('crm_system_settings', { ...cfg, captcha_provider: 'internal' });
  });

  it('serves /healthz & /api/openapi.json without leaking secrets and enforces trusted-proxy IP extraction', async () => {
    const rHealth = await fetch(`${baseUrl}/healthz`);
    assert.equal(rHealth.status, 200);
    const healthText = await rHealth.text();
    assert.ok(!healthText.includes(process.env.JWT_SECRET!));
    assert.ok(!healthText.includes(process.env.SECRETS_MASTER_KEY!));
    const health = JSON.parse(healthText) as { ok: boolean; checks: { database: string } };
    assert.equal(health.ok, true);
    assert.equal(health.checks.database, 'ok');

    const rSpec = await fetch(`${baseUrl}/api/openapi.json`);
    assert.equal(rSpec.status, 200);
    const spec = (await rSpec.json()) as { openapi: string; paths: Record<string, unknown> };
    assert.equal(spec.openapi, '3.1.0');
    assert.ok(spec.paths['/healthz']);
    assert.ok(spec.paths['/api/places']);

    // Trusted proxy check: spoofed X-Forwarded-For from untrusted peer MUST be ignored
    const untrustedReq = {
      socket: { remoteAddress: '203.0.113.99' },
      headers: { 'x-forwarded-for': '1.2.3.4' },
    } as unknown as express.Request;
    assert.equal(mwMod.getClientIp(untrustedReq), '203.0.113.99');

    // Trusted proxy (127.0.0.1) walks right-to-left and extracts real client IP
    const trustedReq = {
      socket: { remoteAddress: '127.0.0.1' },
      headers: { 'x-forwarded-for': '9.9.9.9, 198.51.100.42, 127.0.0.1' },
    } as unknown as express.Request;
    assert.equal(mwMod.getClientIp(trustedReq), '198.51.100.42');
  });

  it('supports online SQLite backup + integrity verification + retention purge + DSAR export & erasure', async () => {
    // Sales role MUST be blocked from creating backups
    const rSalesBackup = await fetch(`${baseUrl}/api/admin/ops/backups`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${salesToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'unauthorized' }),
    });
    assert.equal(rSalesBackup.status, 403);

    // Owner Admin creates online SQLite backup
    const rBackup = await fetch(`${baseUrl}/api/admin/ops/backups`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'p6test' }),
    });
    assert.equal(rBackup.status, 201);
    const backupBody = (await rBackup.json()) as { backup: { filename: string; size_bytes: number; sha256: string } };
    assert.ok(backupBody.backup.filename.startsWith('kojaqom-backup-'));
    assert.ok(backupBody.backup.size_bytes > 1024);

    // Verify backup integrity
    const rVerify = await fetch(
      `${baseUrl}/api/admin/ops/backups/${encodeURIComponent(backupBody.backup.filename)}/verify`,
      { method: 'POST', headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(rVerify.status, 200);
    assert.equal(((await rVerify.json()) as { integrity: string }).integrity, 'ok');

    // Path traversal attempt on backup download MUST be rejected
    const rTrav = await fetch(`${baseUrl}/api/admin/ops/backups/..%2Fkojaqom.db/download`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(rTrav.status, 400);

    // Seed old operational sms_log (400 days old) + recent audit_log -> purge removes old sms_log, keeps <90d audit_log
    dbMod.db
      .prepare(`
        INSERT INTO sms_logs (recipient_masked, template_code, provider, status, created_at)
        VALUES ('+98912***4455', 'old', 'kavenegar', 'sent', datetime('now', '-400 days'))
      `)
      .run();
    const recentAuditBefore = (
      dbMod.db.prepare(`SELECT COUNT(*) AS c FROM audit_logs WHERE created_at >= datetime('now', '-90 days')`).get() as { c: number }
    ).c;

    const rPurge = await fetch(`${baseUrl}/api/admin/ops/purge`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ dry_run: false, retention_days: 365, audit_retention_days: 90 }),
    });
    assert.equal(rPurge.status, 200);
    const purgeBody = (await rPurge.json()) as { counts: { sms_logs: number } };
    assert.ok(purgeBody.counts.sms_logs >= 1);
    const recentAuditAfter = (
      dbMod.db.prepare(`SELECT COUNT(*) AS c FROM audit_logs WHERE created_at >= datetime('now', '-90 days')`).get() as { c: number }
    ).c;
    assert.ok(recentAuditAfter >= recentAuditBefore, 'audit logs under 90 days must never be deleted');

    // Citizen DSAR Export
    const rExport = await fetch(`${baseUrl}/api/user/data-export`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    assert.equal(rExport.status, 200);
    const dsarBundle = (await rExport.json()) as { profile: { email: string } };
    assert.equal(dsarBundle.profile.email, 'citizen.p6@kojaqom.ir');

    // Owner Admin self-delete MUST be blocked (403)
    const rAdminDel = await fetch(`${baseUrl}/api/user/data-delete`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: 'DELETE', current_password: 'AdminPass123!' }),
    });
    assert.equal(rAdminDel.status, 403);

    // Citizen self-service DSAR erasure anonymizes record & invalidates active JWT
    const rCitizenDel = await fetch(`${baseUrl}/api/user/data-delete`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${citizenToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: 'DELETE', current_password: 'CitizenPass123!' }),
    });
    assert.equal(rCitizenDel.status, 200);

    const anonymized = dbMod.db
      .prepare('SELECT email, phone, is_active FROM users WHERE id = ?')
      .get(citizenUserId) as { email: string; phone: string; is_active: number };
    assert.ok(anonymized.email.endsWith('@anonymized.kojaqom.local'));
    assert.equal(anonymized.phone, '');
    assert.equal(anonymized.is_active, 0);

    // Subsequent API call with old JWT MUST be rejected (401)
    const rAfterDel = await fetch(`${baseUrl}/api/user/profile`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    assert.equal(rAfterDel.status, 401);
  });
});
