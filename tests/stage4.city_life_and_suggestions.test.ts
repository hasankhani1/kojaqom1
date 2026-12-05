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
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kq-stage4-data-'));
process.env.JWT_SECRET = 'stage4-test-jwt-secret-key-at-least-32-chars-long';
process.env.SECRETS_MASTER_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const dbMod = await import('../server/db.ts');
const authMod = await import('../server/auth.ts');
const mwMod = await import('../server/middleware.ts');
const { adminRouter } = await import('../server/routes/admin.ts');
const { stewardRouter } = await import('../server/routes/fieldRegistry.ts');
const { publicCityLifeRouter, stewardSuggestionsRouter } = await import('../server/routes/cityLife.ts');
const { publicRouter } = await import('../server/routes/public.ts');
const { seoRouter } = await import('../server/routes/seo.ts');

let server: http.Server;
let baseUrl = '';
let contentManagerToken = '';
let salesToken = '';
let citizen1Token = '';
let citizen2Token = '';
let stewardToken = '';
let org1Id = 0;
let org2Id = 0;
let pubPlace1Id = 0;
let pubPlace2Id = 0;
let draftPlaceId = 0;
let personSlug = '';
let org1Slug = '';

describe('Stage 4 — City Life Layer: Routes, Trip Planner, Multi-Calendar Events, Collections, Reference & Suggestions (/track)', () => {
  before(async () => {
    dbMod.initSchema();

    dbMod.db.prepare(`INSERT OR IGNORE INTO categories (slug, name, sort_order) VALUES ('cat-s4', 'میراث و گردشگری', 1)`).run();
    const cat = dbMod.db.prepare(`SELECT id FROM categories WHERE slug = 'cat-s4'`).get() as { id: number };
    dbMod.db
      .prepare(`INSERT OR IGNORE INTO neighborhoods (slug, name, lat, lng) VALUES ('hood-s4', 'بافت تاریخی قم', 34.642, 50.879)`)
      .run();
    const hood = dbMod.db.prepare(`SELECT id FROM neighborhoods WHERE slug = 'hood-s4'`).get() as { id: number };

    const relKind = dbMod.db.prepare(`SELECT id FROM place_kinds WHERE code = 'religious'`).get() as { id: number };
    const histKind = dbMod.db.prepare(`SELECT id FROM place_kinds WHERE code = 'historic'`).get() as { id: number };

    const orgs = dbMod.db.prepare('SELECT id, slug FROM organizations ORDER BY id ASC LIMIT 2').all() as Array<{
      id: number;
      slug: string;
    }>;
    org1Id = orgs[0].id;
    org1Slug = orgs[0].slug;
    org2Id = orgs[1].id;

    const person = dbMod.db.prepare('SELECT id, slug FROM persons ORDER BY id ASC LIMIT 1').get() as {
      id: number;
      slug: string;
    };
    personSlug = person.slug;

    // Seed published place 1 (owned by org1), published place 2 (owned by org2), and draft place
    const p1 = dbMod.db
      .prepare(`
        INSERT INTO places (
          uuid, slug, title, excerpt, description, place_type, content_layer, kind_id, organization_id,
          editorial_status, last_verified_at, category_id, neighborhood_id, address, phone, lat, lng,
          status, visibility_status
        ) VALUES (?, 'shrine-s4', 'حرم مطهر مرحله۴', 'مرکز زیارت قم', 'شرح کامل', 'landmark', 'knowledge', ?, ?, 'published', datetime('now'), ?, ?, 'میدان آستانه', '025-37175000', 34.6416, 50.8789, 'published', 'public')
      `)
      .run(crypto.randomUUID(), relKind.id, org1Id, cat.id, hood.id);
    pubPlace1Id = Number(p1.lastInsertRowid);

    const p2 = dbMod.db
      .prepare(`
        INSERT INTO places (
          uuid, slug, title, excerpt, description, place_type, content_layer, kind_id, organization_id,
          editorial_status, last_verified_at, category_id, neighborhood_id, address, phone, lat, lng,
          status, visibility_status
        ) VALUES (?, 'timcheh-s4', 'تیمچه بزرگ مرحله۴', 'بنای تاریخی بازار', 'شرح تاریخی', 'landmark', 'knowledge', ?, ?, 'published', datetime('now'), ?, ?, 'بازار کهنه قم', '025-37701234', 34.6458, 50.8812, 'published', 'public')
      `)
      .run(crypto.randomUUID(), histKind.id, org2Id, cat.id, hood.id);
    pubPlace2Id = Number(p2.lastInsertRowid);

    const pDraft = dbMod.db
      .prepare(`
        INSERT INTO places (
          uuid, slug, title, excerpt, description, place_type, content_layer, kind_id, organization_id,
          editorial_status, category_id, neighborhood_id, address, lat, lng, status, visibility_status
        ) VALUES (?, 'draft-s4', 'مکان پیش‌نویس مرحله۴', 'پیش‌نویس', 'متن', 'landmark', 'knowledge', ?, ?, 'draft', ?, ?, 'قم', 34.65, 50.89, 'draft', 'public')
      `)
      .run(crypto.randomUUID(), histKind.id, org1Id, cat.id, hood.id);
    draftPlaceId = Number(pDraft.lastInsertRowid);

    // Link person to pubPlace1
    dbMod.db
      .prepare(`INSERT OR IGNORE INTO place_persons (place_id, person_id, relation_role, note_fa) VALUES (?, ?, 'related', 'مرتبط تاریخی')`)
      .run(pubPlace1Id, person.id);

    // Seed a collection with structured collection_items (including a draft place to test filtering)
    const colInfo = dbMod.db
      .prepare(`
        INSERT INTO collections (slug, title, subtitle, description, place_ids_json)
        VALUES ('qom-heritage-s4', 'منتخب میراث قم', 'بناهای ماندگار', 'فهرست منتخب تحریریه', ?)
      `)
      .run(JSON.stringify([pubPlace1Id, pubPlace2Id, draftPlaceId]));
    const colId = Number(colInfo.lastInsertRowid);
    dbMod.db
      .prepare(`INSERT INTO collection_items (collection_id, place_id, sort_order, editorial_note_fa) VALUES (?, ?, 1, 'یادداشت تحریریه ایستگاه اول')`)
      .run(colId, pubPlace1Id);
    dbMod.db
      .prepare(`INSERT INTO collection_items (collection_id, place_id, sort_order, editorial_note_fa) VALUES (?, ?, 2, 'یادداشت پیش‌نویس مخفی')`)
      .run(colId, draftPlaceId);

    const mkToken = (name: string, email: string, role: string, totpEnabled: number, orgId: number | null = null) => {
      const info = dbMod.db
        .prepare(`INSERT INTO users (uuid, name, email, password_hash, role, is_active, totp_enabled, steward_organization_id) VALUES (?, ?, ?, ?, ?, 1, ?, ?)`)
        .run(crypto.randomUUID(), name, email, authMod.hashPassword('Stage4Pass123!'), role, totpEnabled, orgId);
      const u = authMod.getUserById(Number(info.lastInsertRowid))!;
      return authMod.signAccessToken({ sub: u.id, role: u.role, jv: u.jwt_version, scope: 'full' });
    };

    contentManagerToken = mkToken('سردبیر زندگی شهر', 'cm.s4@kojaqom.ir', 'content_manager', 1);
    salesToken = mkToken('فروشنده تجاری', 'sales.s4@kojaqom.ir', 'sales', 0);
    citizen1Token = mkToken('مسافر اول', 'c1.s4@kojaqom.ir', 'citizen', 0);
    citizen2Token = mkToken('مسافر دوم', 'c2.s4@kojaqom.ir', 'citizen', 0);
    stewardToken = mkToken('متولی آستانه', 'steward.s4@kojaqom.ir', 'steward', 0, org1Id);

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use(mwMod.attachOptionalAuth);
    app.use(seoRouter);
    app.use('/api/admin', adminRouter);
    app.use('/api/steward', stewardRouter);
    app.use('/api/steward', stewardSuggestionsRouter);
    app.use('/api', publicCityLifeRouter);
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
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('serves curated routes, enforces RBAC on admin route creation, excludes draft stops, and lists published routes in sitemap', async () => {
    // Sales role cannot create routes (lacks route.manage)
    const denyRes = await fetch(`${baseUrl}/api/admin/routes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${salesToken}` },
      body: JSON.stringify({
        slug: 'unauthorized-route',
        title_fa: 'مسیر غیرمجاز',
        transport_mode: 'walking',
      }),
    });
    assert.equal(denyRes.status, 403);

    // Content manager creates route with 2 published stops + 1 draft stop
    const createRes = await fetch(`${baseUrl}/api/admin/routes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contentManagerToken}` },
      body: JSON.stringify({
        slug: 'pilgrim-heritage-s4',
        title_fa: 'مسیر آزمایشی زیارت و میراث قم',
        excerpt_fa: 'مسیر پیاده بین حرم و تیمچه بزرگ',
        transport_mode: 'walking',
        audience: 'pilgrim',
        duration_minutes: 130,
        stops: [
          { place_id: pubPlace1Id, duration_minutes: 60, note_fa: 'ایستگاه اول زیارت' },
          { place_id: draftPlaceId, duration_minutes: 30, note_fa: 'پیش‌نویس نباید دیده شود' },
          { place_id: pubPlace2Id, duration_minutes: 50, note_fa: 'ایستگاه دوم تیمچه' },
        ],
      }),
    });
    assert.equal(createRes.status, 201);

    // Public route detail returns ONLY the 2 published stops + computed metrics
    const detailRes = await fetch(`${baseUrl}/api/routes/pilgrim-heritage-s4`);
    assert.equal(detailRes.status, 200);
    const detail = (await detailRes.json()) as {
      route: { slug: string };
      stops: Array<{ place_id: number }>;
      metrics: { total_distance_km: number; dwell_minutes: number; total_minutes: number };
    };
    assert.equal(detail.route.slug, 'pilgrim-heritage-s4');
    assert.equal(detail.stops.length, 2);
    assert.ok(!detail.stops.some((s) => s.place_id === draftPlaceId));
    assert.equal(detail.metrics.dwell_minutes, 110);
    assert.ok(detail.metrics.total_distance_km > 0);
    assert.ok(detail.metrics.total_minutes >= 115);

    // Sitemap includes the published route
    const smXml = await (await fetch(`${baseUrl}/sitemap.xml`)).text();
    assert.ok(smXml.includes('/routes/pilgrim-heritage-s4'));
    assert.ok(smXml.includes('/collections/qom-heritage-s4'));
  });

  it('creates shareable custom trips, strips draft stops, lists user trips, and prevents IDOR deletion by other citizens', async () => {
    const createRes = await fetch(`${baseUrl}/api/trips`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${citizen1Token}` },
      body: JSON.stringify({
        title: 'سفر یک‌روزه من به قم',
        persona: 'pilgrim',
        transport_mode: 'walking',
        stops: [
          { place_id: pubPlace1Id, duration_minutes: 60, note: 'صبح زود' },
          { place_id: draftPlaceId, duration_minutes: 45, note: 'نامعتبر' },
          { place_id: pubPlace2Id, duration_minutes: 45, note: 'ظهر' },
        ],
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      trip: { id: number; share_code: string; stops: Array<{ place_id: number }>; metrics: { total_minutes: number } };
    };
    assert.ok(created.trip.share_code.startsWith('trip-'));
    assert.equal(created.trip.stops.length, 2);
    assert.ok(!created.trip.stops.some((s) => s.place_id === draftPlaceId));
    assert.ok(created.trip.metrics.total_minutes >= 105);

    // Public share link resolves cleanly
    const shareRes = await fetch(`${baseUrl}/api/trips/${created.trip.share_code}`);
    assert.equal(shareRes.status, 200);
    const shareData = (await shareRes.json()) as { trip: { title: string; stops: unknown[] } };
    assert.equal(shareData.trip.title, 'سفر یک‌روزه من به قم');
    assert.equal(shareData.trip.stops.length, 2);

    // Owner sees trip in /api/trips/my
    const myRes = await fetch(`${baseUrl}/api/trips/my`, {
      headers: { Authorization: `Bearer ${citizen1Token}` },
    });
    assert.equal(myRes.status, 200);
    const myData = (await myRes.json()) as { items: Array<{ id: number }> };
    assert.ok(myData.items.some((t) => t.id === created.trip.id));

    // Another citizen CANNOT delete citizen1's trip (IDOR 403)
    const idorRes = await fetch(`${baseUrl}/api/trips/${created.trip.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${citizen2Token}` },
    });
    assert.equal(idorRes.status, 403);

    // Owner CAN delete their own trip
    const delRes = await fetch(`${baseUrl}/api/trips/${created.trip.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${citizen1Token}` },
    });
    assert.equal(delRes.status, 200);
  });

  it('serves multi-calendar (Jalali/Hijri/Gregorian) events, structured collection items, and person/organization reference pages', async () => {
    // Admin creates a religious multi-calendar event
    const evCreate = await fetch(`${baseUrl}/api/admin/events/calendar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contentManagerToken}` },
      body: JSON.stringify({
        slug: 'qom-mouloud-s4',
        title: 'آیین جشن میلاد و شعرخوانی در قم',
        excerpt: 'ویژه‌برنامه فرهنگی و مذهبی',
        event_date: '2026-12-20',
        location: 'قم، حرم مطهر',
        event_type: 'religious',
        calendar_system: 'hijri',
        occasion_title: 'مناسبت مذهبی قم',
        place_id: pubPlace1Id,
      }),
    });
    assert.equal(evCreate.status, 201);

    // Calendar endpoint returns Jalali, Hijri, Gregorian dates + occurrences
    const calRes = await fetch(`${baseUrl}/api/events/calendar?event_type=religious`);
    assert.equal(calRes.status, 200);
    const calData = (await calRes.json()) as {
      today: { jalali: string; hijri: string; gregorian: string };
      items: Array<{
        slug: string;
        jalali_date: string;
        hijri_date: string;
        gregorian_date: string;
        occurrences: unknown[];
      }>;
    };
    assert.ok(calData.today.jalali.length > 3);
    assert.ok(calData.today.hijri.length > 3);
    const targetEv = calData.items.find((e) => e.slug === 'qom-mouloud-s4');
    assert.ok(targetEv);
    assert.ok(targetEv.jalali_date.length > 3);
    assert.ok(targetEv.hijri_date.length > 3);
    assert.ok(targetEv.gregorian_date.includes('2026'));
    assert.ok(targetEv.occurrences.length >= 1);

    // Collection detail returns editorial note and excludes draft place
    const colRes = await fetch(`${baseUrl}/api/collections/qom-heritage-s4`);
    assert.equal(colRes.status, 200);
    const colData = (await colRes.json()) as {
      items: Array<{ id: number; editorial_note_fa: string }>;
    };
    assert.equal(colData.items.length, 1);
    assert.equal(colData.items[0].id, pubPlace1Id);
    assert.equal(colData.items[0].editorial_note_fa, 'یادداشت تحریریه ایستگاه اول');

    // Person & Organization detail endpoints return linked published places
    const perRes = await fetch(`${baseUrl}/api/knowledge/persons/${personSlug}`);
    assert.equal(perRes.status, 200);
    const perData = (await perRes.json()) as { places: Array<{ id: number }> };
    assert.ok(perData.places.some((p) => p.id === pubPlace1Id));

    const orgRes = await fetch(`${baseUrl}/api/knowledge/organizations/${org1Slug}`);
    assert.equal(orgRes.status, 200);
    const orgData = (await orgRes.json()) as { places: Array<{ id: number }> };
    assert.ok(orgData.places.some((p) => p.id === pubPlace1Id));
    assert.ok(!orgData.places.some((p) => p.id === draftPlaceId));
  });

  it('validates CAPTCHA on public suggestions, hides submitter PII on /track, and atomically applies approved changes with revision history', async () => {
    // Missing CAPTCHA must fail (400)
    const noCap = await fetch(`${baseUrl}/api/suggestions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target_type: 'place',
        place_id: pubPlace1Id,
        suggestion_kind: 'correction',
        submitter_name: 'زائر گرامی',
        submitter_contact: '09129998877',
        summary: 'اصلاح شماره تلفن حرم مطهر',
        proposed_changes: { phone: '025-37175999' },
      }),
    });
    assert.equal(noCap.status, 400);

    // Issue internal CAPTCHA challenge and compute answer
    const chRes = await fetch(`${baseUrl}/api/captcha/challenge`, { method: 'POST' });
    assert.equal(chRes.status, 200);
    const ch = (await chRes.json()) as { challenge_id: string; prompt_en: string };
    const nums = ch.prompt_en.match(/\d+/g)?.map(Number) || [0, 0];
    const answer = ch.prompt_en.includes('-') ? String(nums[0] - nums[1]) : String(nums[0] + nums[1]);

    // Submit suggestion with valid CAPTCHA
    const sugRes = await fetch(`${baseUrl}/api/suggestions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target_type: 'place',
        place_id: pubPlace1Id,
        suggestion_kind: 'correction',
        submitter_name: 'زائر گرامی',
        submitter_contact: '09129998877',
        summary: 'اصلاح شماره تلفن جدید پاسخگویی',
        details: 'شماره جدید از تابلوی رسمی ورودی',
        proposed_changes: { phone: '025-37175999' },
        captcha_challenge_id: ch.challenge_id,
        captcha_answer: answer,
      }),
    });
    assert.equal(sugRes.status, 201);
    const sugBody = (await sugRes.json()) as { id: number; tracking_code: string; status: string };
    assert.match(sugBody.tracking_code, /^KQ-SUG-[A-Z0-9]{6}$/);
    assert.equal(sugBody.status, 'submitted');

    // Public /api/track/:code MUST NOT leak submitter_contact PII
    const track1 = await fetch(`${baseUrl}/api/track/${sugBody.tracking_code}`);
    assert.equal(track1.status, 200);
    const trackBody1 = (await track1.json()) as { tracking: Record<string, unknown> };
    assert.equal(trackBody1.tracking.status, 'submitted');
    assert.equal(trackBody1.tracking.submitter_contact, undefined);
    assert.ok(!JSON.stringify(trackBody1).includes('09129998877'));

    // Content manager approves & atomically applies phone update to pubPlace1
    const decideRes = await fetch(`${baseUrl}/api/admin/suggestions/${sugBody.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contentManagerToken}` },
      body: JSON.stringify({
        status: 'applied',
        apply_to_place: true,
        public_response: 'سپاس از گزارش شما؛ شماره تلفن جدید راستی‌آزمایی و اعمال شد.',
      }),
    });
    assert.equal(decideRes.status, 200);
    const decBody = (await decideRes.json()) as { applied_fields: string[] };
    assert.deepEqual(decBody.applied_fields, ['phone']);

    // Verify place phone updated AND a content revision snapshot was recorded
    const updatedPlace = dbMod.db.prepare('SELECT phone FROM places WHERE id = ?').get(pubPlace1Id) as { phone: string };
    assert.equal(updatedPlace.phone, '025-37175999');
    const revCnt = (
      dbMod.db.prepare(`SELECT COUNT(*) AS cnt FROM content_revisions WHERE entity_type = 'place' AND entity_id = ?`).get(pubPlace1Id) as {
        cnt: number;
      }
    ).cnt;
    assert.ok(revCnt >= 1, 'applying suggestion must record a content revision snapshot');

    // Public tracking reflects applied status and editorial public response
    const track2 = await fetch(`${baseUrl}/api/track/${sugBody.tracking_code}`);
    const trackBody2 = (await track2.json()) as { tracking: { status: string; public_response: string } };
    assert.equal(trackBody2.tracking.status, 'applied');
    assert.ok(trackBody2.tracking.public_response.includes('راستی‌آزمایی'));
  });

  it('allows institutional stewards to submit scoped suggestions for own org without direct publish and blocks cross-org IDOR', async () => {
    // Own org place (pubPlace1Id belongs to org1Id) -> allowed, creates KQ-STW-XXXXXX in review queue
    const okRes = await fetch(`${baseUrl}/api/steward/places/${pubPlace1Id}/suggestions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${stewardToken}` },
      body: JSON.stringify({
        summary: 'به‌روزرسانی ساعات زیارت ماه مبارک',
        details: 'اعلام رسمی روابط عمومی آستانه',
        proposed_changes: { address: 'قم، میدان آستانه، درب صحن پیامبر اعظم' },
      }),
    });
    assert.equal(okRes.status, 201);
    const okBody = (await okRes.json()) as { tracking_code: string; status: string };
    assert.match(okBody.tracking_code, /^KQ-STW-[A-Z0-9]{6}$/);
    assert.equal(okBody.status, 'submitted');

    // Verify live place address was NOT directly modified by steward
    const unchanged = dbMod.db.prepare('SELECT address FROM places WHERE id = ?').get(pubPlace1Id) as { address: string };
    assert.equal(unchanged.address, 'میدان آستانه');

    // Steward sees their suggestion in /api/steward/suggestions
    const listRes = await fetch(`${baseUrl}/api/steward/suggestions`, {
      headers: { Authorization: `Bearer ${stewardToken}` },
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as { items: Array<{ tracking_code: string }> };
    assert.ok(listBody.items.some((s) => s.tracking_code === okBody.tracking_code));

    // Cross-org IDOR attempt (pubPlace2Id belongs to org2Id) -> strictly 403!
    const idorRes = await fetch(`${baseUrl}/api/steward/places/${pubPlace2Id}/suggestions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${stewardToken}` },
      body: JSON.stringify({
        summary: 'تلاش برای ثبت پیشنهاد روی مکان نهاد دیگر',
      }),
    });
    assert.equal(idorRes.status, 403);
  });
});
