import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import cookieParser from 'cookie-parser';
import express from 'express';

process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kq-stage6-data-'));
process.env.JWT_SECRET = 'stage6-test-jwt-secret-key-at-least-32-chars-long';
process.env.SECRETS_MASTER_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const dbMod = await import('../server/db.ts');
const authMod = await import('../server/auth.ts');
const mwMod = await import('../server/middleware.ts');
const { adminRouter } = await import('../server/routes/admin.ts');
const { publicRouter } = await import('../server/routes/public.ts');
const { publicCityLifeRouter } = await import('../server/routes/cityLife.ts');
const { seoRouter } = await import('../server/routes/seo.ts');

let server: http.Server;
let baseUrl = '';
let adminToken = '';
let salesToken = '';

async function req(
  reqPath: string,
  opts: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; json: Record<string, unknown>; text: string; contentType: string }> {
  const headers: Record<string, string> = {};
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${reqPath}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    json = {};
  }
  return {
    status: res.status,
    json,
    text,
    contentType: res.headers.get('content-type') || '',
  };
}

describe('Stage 6 — Platform Completeness (Events .ics, SEO Sitemap, Quick-Decide RBAC, Homepage Order)', () => {
  before(async () => {
    dbMod.initSchema();
    dbMod.db
      .prepare(`INSERT OR IGNORE INTO neighborhoods (slug, name, lat, lng) VALUES ('safaiyeh', 'صفائیه', 34.639, 50.876)`)
      .run();
    dbMod.db
      .prepare(
        `INSERT OR IGNORE INTO events (slug, title, excerpt, description, event_date, location, event_type, calendar_system, publish_status, is_free)
         VALUES ('qom-heritage-night', 'شب فرهنگی میراث قم', 'معرفی آثار تاریخی قم', 'برنامه ویژه معرفی بناهای تاریخی قم', '2026-04-20', 'تیمچه بزرگ بازار قم', 'cultural', 'jalali', 'published', 1)`
      )
      .run();

    const makeStaff = (email: string, name: string, role: string): string => {
      const info = dbMod.db
        .prepare(
          `INSERT INTO users (uuid, name, email, password_hash, role, is_active, totp_enabled, jwt_version)
           VALUES (?, ?, ?, 'hash', ?, 1, ?, 1)`
        )
        .run(`stage6-${role}-${Date.now()}`, name, email, role, role === 'owner_admin' ? 1 : 0);
      const id = Number(info.lastInsertRowid);
      return authMod.signAccessToken({ sub: id, role, jv: 1, scope: 'full' });
    };

    adminToken = makeStaff('stage6.admin@kojaqom.ir', 'مدیر تست مرحله ۶', 'owner_admin');
    salesToken = makeStaff('stage6.sales@kojaqom.ir', 'کارشناس فروش تست مرحله ۶', 'sales');

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use(mwMod.attachOptionalAuth);
    app.use('/', seoRouter);
    app.use('/api', publicRouter);
    app.use('/api', publicCityLifeRouter);
    app.use('/api/admin', adminRouter);

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('serves single event detail (/api/events/:slug) and valid RFC 5545 .ics calendar file', async () => {
    const listRes = await req('/api/events/calendar');
    assert.equal(listRes.status, 200);
    const items = (listRes.json.items || []) as Array<{ slug: string; title: string }>;
    assert.ok(items.length > 0, 'Expected at least one seeded published event');

    const first = items[0];
    const detailRes = await req(`/api/events/${encodeURIComponent(first.slug)}`);
    assert.equal(detailRes.status, 200);
    const ev = detailRes.json.event as Record<string, unknown>;
    assert.equal(ev.slug, first.slug);
    assert.ok(String(ev.jalali_date || '').length > 0, 'Expected jalali_date on event detail');

    const icsRes = await req(`/api/events/${encodeURIComponent(first.slug)}/ics`);
    assert.equal(icsRes.status, 200);
    assert.ok(icsRes.contentType.includes('text/calendar'), `Expected text/calendar, got ${icsRes.contentType}`);
    assert.ok(icsRes.text.includes('BEGIN:VCALENDAR'));
    assert.ok(icsRes.text.includes('BEGIN:VEVENT'));
    assert.ok(icsRes.text.includes('SUMMARY:'));
    assert.ok(icsRes.text.includes('END:VCALENDAR'));
  });

  it('includes Kind (/explore/:kind), Neighborhood (/area/:slug), and Event (/events/:slug) URLs in /sitemap.xml', async () => {
    const res = await req('/sitemap.xml');
    assert.equal(res.status, 200);
    assert.ok(res.contentType.includes('application/xml'));
    assert.ok(res.text.includes('/explore/religious'), 'Sitemap should include /explore/religious');
    assert.ok(res.text.includes('/area/'), 'Sitemap should include /area/:slug neighborhood landings');
    assert.ok(res.text.includes('/events/'), 'Sitemap should include /events/:slug event details');
  });

  it('enforces RBAC, mandatory reject reason, and checklist protection on POST /api/admin/approvals/quick-decide', async () => {
    const trackCode = `KQ-S6-${Date.now()}`;
    const ins = dbMod.db
      .prepare(
        `INSERT INTO suggestions (uuid, tracking_code, target_type, submitter_type, submitter_name, suggestion_kind, summary, status)
         VALUES (?, ?, 'general', 'citizen', 'شهروند تست ۶', 'correction', 'تست تصمیم سریع صندوق بررسی', 'submitted')`
      )
      .run(`s6-sugg-${Date.now()}`, trackCode);
    const suggestionId = Number(ins.lastInsertRowid);

    // 1) Sales lacks `suggestion.decide` -> 403 Forbidden
    const denied = await req('/api/admin/approvals/quick-decide', {
      method: 'POST',
      token: salesToken,
      body: { item_type: 'suggestion', id: suggestionId, decision: 'approve' },
    });
    assert.equal(denied.status, 403);

    // 2) Reject without reason -> 400 Bad Request
    const missingReason = await req('/api/admin/approvals/quick-decide', {
      method: 'POST',
      token: adminToken,
      body: { item_type: 'suggestion', id: suggestionId, decision: 'reject', reason: '' },
    });
    assert.equal(missingReason.status, 400);

    // 3) Knowledge review bypass blocked -> 400 Bad Request (must use editorial checklist)
    const knowledgeBypass = await req('/api/admin/approvals/quick-decide', {
      method: 'POST',
      token: adminToken,
      body: { item_type: 'knowledge_review', id: 1, decision: 'approve' },
    });
    assert.equal(knowledgeBypass.status, 400);

    // 4) Admin approves suggestion -> 200 + DB status updated + immutable audit log
    const approved = await req('/api/admin/approvals/quick-decide', {
      method: 'POST',
      token: adminToken,
      body: { item_type: 'suggestion', id: suggestionId, decision: 'approve', reason: 'تایید و اعمال شد' },
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.json.status, 'approved');

    const row = dbMod.db.prepare('SELECT status FROM suggestions WHERE id = ?').get(suggestionId) as { status: string };
    assert.equal(row.status, 'approved');

    const audit = dbMod.db
      .prepare(`SELECT action FROM audit_logs WHERE ref_type = 'suggestion' AND ref_id = ? ORDER BY id DESC LIMIT 1`)
      .get(trackCode) as { action: string } | undefined;
    assert.equal(audit?.action, 'approval.quick_approve');
  });

  it('sanitizes and persists configurable homepage_section_order via admin settings and exposes it in /api/bootstrap', async () => {
    const customOrder = ['events', 'time_budget', 'knowledge', 'malicious_unknown_key', 'commercial'];
    const putRes = await req('/api/admin/settings', {
      method: 'PUT',
      token: adminToken,
      body: {
        site_settings: {
          homepage_section_order: customOrder,
        },
      },
    });
    assert.equal(putRes.status, 200);

    const boot = await req('/api/bootstrap');
    assert.equal(boot.status, 200);
    const settings = boot.json.settings as { homepage_section_order?: string[] };
    assert.deepEqual(settings.homepage_section_order, ['events', 'time_budget', 'knowledge', 'commercial']);
  });
});
