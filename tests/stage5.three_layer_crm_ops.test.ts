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
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kq-stage5-data-'));
process.env.JWT_SECRET = 'stage5-test-jwt-secret-key-at-least-32-chars-long';
process.env.SECRETS_MASTER_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const dbMod = await import('../server/db.ts');
const authMod = await import('../server/auth.ts');
const mwMod = await import('../server/middleware.ts');
const autoMod = await import('../server/automation.ts');
const { adminRouter } = await import('../server/routes/admin.ts');
const { publicCityLifeRouter, stewardSuggestionsRouter } = await import('../server/routes/cityLife.ts');

let server: http.Server;
let baseUrl = '';
let ownerAdminToken = '';
let contentManagerToken = '';
let salesToken = '';
let supportToken = '';
let stewardToken = '';
let org1Id = 0;
let pubKnowledgeId = 0;
let staleKnowledgeId = 0;
let inReviewKnowledgeId = 0;
let commercialPlaceId = 0;
let stewardSuggestionCode = '';

describe('Stage 5 — 3-Layer CRM Operations: Automations, Unified Approvals, Command Search & Gap Analytics', () => {
  before(async () => {
    dbMod.initSchema();

    dbMod.db.prepare(`INSERT OR IGNORE INTO categories (slug, name, sort_order) VALUES ('cat-s5', 'تاریخی و مذهبی', 1)`).run();
    const cat = dbMod.db.prepare(`SELECT id FROM categories WHERE slug = 'cat-s5'`).get() as { id: number };
    dbMod.db
      .prepare(`INSERT OR IGNORE INTO neighborhoods (slug, name, lat, lng) VALUES ('hood-s5', 'محله چهارمردان', 34.642, 50.879)`)
      .run();
    const hood = dbMod.db.prepare(`SELECT id FROM neighborhoods WHERE slug = 'hood-s5'`).get() as { id: number };

    const relKind = dbMod.db.prepare(`SELECT id FROM place_kinds WHERE code = 'religious'`).get() as { id: number };
    const histKind = dbMod.db.prepare(`SELECT id FROM place_kinds WHERE code = 'historic'`).get() as { id: number };
    const hospKind = dbMod.db.prepare(`SELECT id FROM place_kinds WHERE code = 'hospitality'`).get() as { id: number };

    const org = dbMod.db.prepare('SELECT id FROM organizations ORDER BY id ASC LIMIT 1').get() as { id: number };
    org1Id = org.id;

    const createUser = async (email: string, name: string, role: string, orgId: number | null = null) => {
      const hash = await authMod.hashPassword('Stage5Pass!2026');
      const info = dbMod.db
        .prepare(`
          INSERT INTO users (uuid, email, name, password_hash, role, steward_organization_id, is_active, totp_enabled)
          VALUES (?, ?, ?, ?, ?, ?, 1, 1)
        `)
        .run(crypto.randomUUID(), email, name, hash, role, orgId);
      const u = authMod.getUserById(Number(info.lastInsertRowid))!;
      return authMod.signAccessToken({
        sub: u.id,
        role: u.role,
        jv: u.jwt_version,
        scope: 'full',
      });
    };

    ownerAdminToken = await createUser('owner-s5@kojaqom.ir', 'مدیر ارشد مرحله۵', 'owner_admin');
    contentManagerToken = await createUser('cm-s5@kojaqom.ir', 'سردبیر دانش مرحله۵', 'content_manager');
    salesToken = await createUser('sales-s5@kojaqom.ir', 'کارشناس فروش مرحله۵', 'sales');
    supportToken = await createUser('support-s5@kojaqom.ir', 'کارشناس پشتیبانی مرحله۵', 'support');
    stewardToken = await createUser('steward-s5@kojaqom.ir', 'متولی رسمی مرحله۵', 'steward', org1Id);

    // Seed published religious knowledge place (linked to org1)
    const p1 = dbMod.db
      .prepare(`
        INSERT INTO places (
          uuid, slug, title, excerpt, description, place_type, content_layer, kind_id, organization_id,
          editorial_status, last_verified_at, category_id, neighborhood_id, address, phone, lat, lng,
          status, visibility_status, cover_image
        ) VALUES (?, 'shrine-s5', 'حرم مطهر مرحله۵', 'مرکز زیارت', 'توضیح کامل تاریخی و مذهبی قم برای آزمون مرحله ۵', 'landmark', 'knowledge', ?, ?, 'published', datetime('now'), ?, ?, 'میدان آستانه قم', '025-37175000', 34.6416, 50.8789, 'published', 'public', '/uploads/shrine.jpg')
      `)
      .run(crypto.randomUUID(), relKind.id, org1Id, cat.id, hood.id);
    pubKnowledgeId = Number(p1.lastInsertRowid);

    // Seed stale knowledge place (> 12 months since verification)
    const pStale = dbMod.db
      .prepare(`
        INSERT INTO places (
          uuid, slug, title, excerpt, description, place_type, content_layer, kind_id, organization_id,
          editorial_status, last_verified_at, category_id, neighborhood_id, address, lat, lng,
          status, visibility_status, cover_image
        ) VALUES (?, 'stale-house-s5', 'خانه تاریخی کهنه مرحله۵', 'خانه قدیمی', 'نیازمند راستی‌آزمایی مجدد', 'landmark', 'knowledge', ?, ?, 'published', datetime('now', '-420 days'), ?, ?, 'چهارمردان قم', 34.643, 50.880, 'published', 'public', '/uploads/house.jpg')
      `)
      .run(crypto.randomUUID(), histKind.id, org1Id, cat.id, hood.id);
    staleKnowledgeId = Number(pStale.lastInsertRowid);

    // Seed knowledge place in `approved` status with checklist satisfied (ready to transition -> published)
    const pRev = dbMod.db
      .prepare(`
        INSERT INTO places (
          uuid, slug, title, excerpt, description, place_type, content_layer, kind_id, organization_id,
          editorial_status, last_verified_at, category_id, neighborhood_id, address, lat, lng,
          status, visibility_status, cover_image
        ) VALUES (?, 'bazaar-s5', 'سرای تاریخی بازار مرحله۵', 'سرای قدیمی قم', 'شرح مستند تاریخی و معماری سرای تاریخی بازار قم در دوره صفویه و قاجار با جزئیات کامل برای انتشار.', 'landmark', 'knowledge', ?, ?, 'in_review', datetime('now'), ?, ?, 'بازار کهنه قم', 34.645, 50.882, 'draft', 'public', '/uploads/bazaar.jpg')
      `)
      .run(crypto.randomUUID(), histKind.id, org1Id, cat.id, hood.id);
    inReviewKnowledgeId = Number(pRev.lastInsertRowid);

    // Attach source + Persian translation so publish checklist passes when transitioning
    const srcInfo = dbMod.db
      .prepare(`INSERT INTO sources (uuid, title_fa, author, publisher, source_type) VALUES (?, 'تاریخ جامع قم', 'حسن قمی', 'انتشارات میراث', 'book')`)
      .run(crypto.randomUUID());
    dbMod.db
      .prepare(`INSERT INTO place_sources (place_id, source_id, citation_note) VALUES (?, ?, 'صفحه ۱۲۴')`)
      .run(inReviewKnowledgeId, Number(srcInfo.lastInsertRowid));
    dbMod.db
      .prepare(`
        INSERT INTO place_translations (place_id, locale, title, excerpt, description, status)
        VALUES (?, 'ar', 'ضريح قم المقدس', 'وصف قصير', 'وصف تفصيلي باللغة العربية', 'published')
      `)
      .run(pubKnowledgeId);

    // Seed Commercial Owner + Commercial Place + Pending Branch + Pending Claim + Pending Review + Open Report + Lead
    const owInfo = dbMod.db
      .prepare(`INSERT INTO owners (name, brand_name, phone, email, verified) VALUES ('حسین محمدی', 'سوهان اصیل مرحله۵', '+989123450055', 'sohan5@example.com', 1)`)
      .run();
    const ownerId = Number(owInfo.lastInsertRowid);

    const pCom = dbMod.db
      .prepare(`
        INSERT INTO places (
          uuid, slug, title, excerpt, description, place_type, content_layer, kind_id, owner_id,
          category_id, neighborhood_id, address, phone, lat, lng, status, visibility_status
        ) VALUES (?, 'sohan-s5', 'سوهان اصیل مرحله۵', 'سوغات قم', 'فروشگاه سوهان', 'business', 'commercial', ?, ?, ?, ?, 'خیابان ارم قم', '025-37711223', 34.640, 50.878, 'published', 'public')
      `)
      .run(crypto.randomUUID(), hospKind.id, ownerId, cat.id, hood.id);
    commercialPlaceId = Number(pCom.lastInsertRowid);

    dbMod.db
      .prepare(`INSERT INTO branches (owner_id, place_id, title, address, neighborhood, status) VALUES (?, ?, 'شعبه صفائیه مرحله۵', 'خیابان صفائیه پلاک ۵', 'صفائیه', 'pending')`)
      .run(ownerId, commercialPlaceId);

    dbMod.db
      .prepare(`INSERT INTO ownership_claims (uuid, place_id, claimant_name, claimant_phone_e164, evidence_note, status) VALUES (?, ?, 'علی رضایی', '+989121112233', 'جواز کسب رسمی', 'pending')`)
      .run(crypto.randomUUID(), commercialPlaceId);

    dbMod.db
      .prepare(`INSERT INTO reviews (place_id, author_name, rating, body, status) VALUES (?, 'زائر محترم', 5, 'محیط بسیار معنوی و منظم برای زیارت', 'pending')`)
      .run(pubKnowledgeId);

    dbMod.db
      .prepare(`INSERT INTO violation_reports (uuid, target_type, target_id, place_id, reporter_name, reason_code, reason_details, status) VALUES (?, 'place', ?, ?, 'شهروند قم', 'wrong_info', 'شماره تماس فروشگاه تغییر کرده است', 'open')`)
      .run(crypto.randomUUID(), commercialPlaceId, commercialPlaceId);

    dbMod.db
      .prepare(`INSERT INTO leads (business_name, owner_name, phone, address, status) VALUES ('کافه سنتی مرحله۵', 'رضا کریمی', '09127778899', 'بلوار امین قم', 'open')`)
      .run();

    // Seed Zero-Result Search Gap entries including a CSV formula injection attempt
    dbMod.db
      .prepare(`
        INSERT INTO search_zero_results (query_text, normalized_query, locale, layer_filter, kind_code, hit_count)
        VALUES
          ('پارکینگ رایگان شبانه‌روزی حرم', 'پارکینگ رایگان شبانه‌روزی حرم', 'fa', 'all', '', 19),
          ('=HYPERLINK("http://evil.example","کلیک")', '=hyperlink("http://evil.example","کلیک")', 'fa', 'commercial', 'shopping', 7)
      `)
      .run();

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use(mwMod.attachOptionalAuth);
    app.use('/api/admin', adminRouter);
    app.use('/api/steward', stewardSuggestionsRouter);
    app.use('/api', publicCityLifeRouter);

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('triggers 3-layer automations for suggestion.submitted, content.published, and deduplicated content.stale', async () => {
    // 1) Create automation rules for all three new 3-layer events
    const createRule = async (body: Record<string, unknown>) => {
      const res = await fetch(`${baseUrl}/api/admin/automations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerAdminToken}`,
        },
        body: JSON.stringify(body),
      });
      assert.equal(res.status, 201);
      return res.json();
    };

    await createRule({
      name: 'ارجاع فوری پیشنهاد متولی',
      trigger_event: 'suggestion.submitted',
      conditions: { submitter_type: 'steward' },
      actions: [
        {
          type: 'create_task',
          title_template: 'بررسی پیشنهاد متولی: {{tracking_code}}',
          priority: 'high',
          due_in_hours: 12,
        },
      ],
    });

    await createRule({
      name: 'پیگیری ترجمه پس از انتشار دانش',
      trigger_event: 'content.published',
      conditions: { kind_code: 'historic' },
      actions: [
        {
          type: 'create_task',
          title_template: 'شروع ترجمه عربی و انگلیسی: {{place_title}}',
          priority: 'normal',
          due_in_hours: 48,
        },
      ],
    });

    await createRule({
      name: 'هشدار راستی‌آزمایی سالانه دانش',
      trigger_event: 'content.stale',
      conditions: {},
      actions: [
        {
          type: 'create_task',
          title_template: 'راستی‌آزمایی مجدد (>۱۲ ماه): {{place_title}}',
          priority: 'high',
          due_in_hours: 72,
        },
      ],
    });

    // 2) Steward submits a suggestion -> fires suggestion.submitted automation
    const sugRes = await fetch(`${baseUrl}/api/steward/places/${pubKnowledgeId}/suggestions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${stewardToken}`,
      },
      body: JSON.stringify({
        summary: 'بروزرسانی ساعات زیارت شبانه صحن',
        details: 'ساعات ورود از درب صحن جوادالائمه در ایام ماه مبارک به‌روز شد.',
        proposed_changes: { phone: '025-37175001' },
      }),
    });
    assert.equal(sugRes.status, 201);
    const sugJson = (await sugRes.json()) as { tracking_code: string };
    stewardSuggestionCode = sugJson.tracking_code;
    assert.match(stewardSuggestionCode, /^KQ-STW-/);

    const sugTask = dbMod.db
      .prepare('SELECT title, priority FROM tasks WHERE title LIKE ?')
      .get(`%${stewardSuggestionCode}%`) as { title: string; priority: string } | undefined;
    assert.ok(sugTask, 'Automation should create a follow-up task for steward suggestion');
    assert.equal(sugTask.priority, 'high');

    // 3) Transition in_review -> approved -> published -> fires content.published automation
    for (const nextStatus of ['approved', 'published']) {
      const trRes = await fetch(`${baseUrl}/api/admin/knowledge/places/${inReviewKnowledgeId}/transition`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${contentManagerToken}`,
        },
        body: JSON.stringify({ to_status: nextStatus, note: `انتقال آزمایشی به ${nextStatus}` }),
      });
      assert.equal(trRes.status, 200, `Expected 200 transitioning to ${nextStatus}`);
    }

    const pubTask = dbMod.db
      .prepare('SELECT title FROM tasks WHERE title LIKE ?')
      .get('%شروع ترجمه عربی و انگلیسی: سرای تاریخی بازار مرحله۵%') as { title: string } | undefined;
    assert.ok(pubTask, 'Automation should create a translation follow-up task on content.published');

    // 4) Run scheduled automation cycle twice -> content.stale fires once and deduplicates on 2nd run
    const cycle1 = await autoMod.runScheduledAutomationCycle();
    assert.ok(cycle1.staleKnowledgeMatches >= 1, 'First cycle should detect stale knowledge place');

    const staleTasksCount1 = (
      dbMod.db.prepare('SELECT COUNT(*) AS c FROM tasks WHERE title LIKE ?').get('%خانه تاریخی کهنه مرحله۵%') as {
        c: number;
      }
    ).c;
    assert.equal(staleTasksCount1, 1);

    const cycle2 = await autoMod.runScheduledAutomationCycle();
    assert.equal(cycle2.staleKnowledgeMatches, 0, 'Second cycle in same month must deduplicate stale alert');

    const staleTasksCount2 = (
      dbMod.db.prepare('SELECT COUNT(*) AS c FROM tasks WHERE title LIKE ?').get('%خانه تاریخی کهنه مرحله۵%') as {
        c: number;
      }
    ).c;
    assert.equal(staleTasksCount2, 1);
    assert.ok(staleKnowledgeId > 0);
  });

  it('enforces strict RBAC scoping in Unified Approval Queue across owner_admin, sales, and support roles', async () => {
    // Re-add one in_review knowledge place so all 6 queues have at least 1 pending item
    const histKind = dbMod.db.prepare(`SELECT id FROM place_kinds WHERE code = 'historic'`).get() as { id: number };
    const cat = dbMod.db.prepare(`SELECT id FROM categories WHERE slug = 'cat-s5'`).get() as { id: number };
    const hood = dbMod.db.prepare(`SELECT id FROM neighborhoods WHERE slug = 'hood-s5'`).get() as { id: number };
    dbMod.db
      .prepare(`
        INSERT INTO places (uuid, slug, title, excerpt, description, place_type, content_layer, kind_id, editorial_status, category_id, neighborhood_id, address, lat, lng, status, visibility_status)
        VALUES (?, 'pending-review-s5', 'مدرسه تاریخی در صف بررسی', 'توضیح کوتاه', 'متن کامل', 'landmark', 'knowledge', ?, 'in_review', ?, ?, 'قم', 34.64, 50.88, 'draft', 'public')
      `)
      .run(crypto.randomUUID(), histKind.id, cat.id, hood.id);

    // 1) owner_admin sees all 6 queues
    const adminRes = await fetch(`${baseUrl}/api/admin/approvals/unified`, {
      headers: { Authorization: `Bearer ${ownerAdminToken}` },
    });
    assert.equal(adminRes.status, 200);
    const adminData = (await adminRes.json()) as {
      counts: Record<string, number>;
      total_pending: number;
      active_queues: string[];
      items: Array<{ item_type: string; priority: string }>;
    };
    assert.equal(adminData.active_queues.length, 6);
    assert.ok(adminData.counts.suggestion >= 1);
    assert.ok(adminData.counts.knowledge_review >= 1);
    assert.ok(adminData.counts.review >= 1);
    assert.ok(adminData.counts.branch >= 1);
    assert.ok(adminData.counts.claim >= 1);
    assert.ok(adminData.counts.report >= 1);
    assert.ok(adminData.total_pending >= 6);
    assert.equal(adminData.items[0].priority, 'high', 'High-priority items must sort to top');

    // 2) sales MUST NOT see suggestion, knowledge_review, review, or report queues
    const salesRes = await fetch(`${baseUrl}/api/admin/approvals/unified`, {
      headers: { Authorization: `Bearer ${salesToken}` },
    });
    assert.equal(salesRes.status, 200);
    const salesData = (await salesRes.json()) as {
      counts: Record<string, number>;
      active_queues: string[];
      items: Array<{ item_type: string }>;
    };
    assert.equal(salesData.counts.suggestion, 0);
    assert.equal(salesData.counts.knowledge_review, 0);
    assert.equal(salesData.counts.review, 0);
    assert.equal(salesData.counts.report, 0);
    assert.ok(!salesData.active_queues.includes('suggestion'));
    assert.ok(!salesData.active_queues.includes('knowledge_review'));
    assert.ok(salesData.items.every((i) => !['suggestion', 'knowledge_review', 'review', 'report'].includes(i.item_type)));

    // 3) support sees review, report, claim — MUST NOT see knowledge_review (place.publish)
    const supRes = await fetch(`${baseUrl}/api/admin/approvals/unified`, {
      headers: { Authorization: `Bearer ${supportToken}` },
    });
    assert.equal(supRes.status, 200);
    const supData = (await supRes.json()) as {
      counts: Record<string, number>;
      active_queues: string[];
    };
    assert.ok(supData.counts.review >= 1);
    assert.ok(supData.counts.report >= 1);
    assert.ok(supData.counts.claim >= 1);
    assert.equal(supData.counts.knowledge_review, 0);
    assert.ok(!supData.active_queues.includes('knowledge_review'));

    // 4) content_manager sees knowledge_review & suggestion — MUST NOT see commercial branch, claim, or report
    const cmRes = await fetch(`${baseUrl}/api/admin/approvals/unified`, {
      headers: { Authorization: `Bearer ${contentManagerToken}` },
    });
    assert.equal(cmRes.status, 200);
    const cmData = (await cmRes.json()) as {
      counts: Record<string, number>;
      active_queues: string[];
    };
    assert.ok(cmData.counts.knowledge_review >= 1);
    assert.ok(cmData.counts.suggestion >= 1);
    assert.equal(cmData.counts.branch, 0);
    assert.equal(cmData.counts.claim, 0);
    assert.equal(cmData.counts.report, 0);
  });

  it('scopes Global Staff Command Search (Ctrl+K) strictly by user RBAC permissions', async () => {
    // 1) owner_admin searches 'مرحله۵' -> gets places, leads, and owners
    const adminRes = await fetch(`${baseUrl}/api/admin/command-search?q=${encodeURIComponent('مرحله۵')}`, {
      headers: { Authorization: `Bearer ${ownerAdminToken}` },
    });
    assert.equal(adminRes.status, 200);
    const adminJson = (await adminRes.json()) as {
      total: number;
      groups: {
        places: unknown[];
        leads: unknown[];
        suggestions: unknown[];
        owners: unknown[];
        routes: unknown[];
      };
    };
    assert.ok(adminJson.groups.places.length >= 1);
    assert.ok(adminJson.groups.leads.length >= 1);
    assert.ok(adminJson.groups.owners.length >= 1);

    // 2) owner_admin searches steward tracking code -> finds suggestion
    const sugSearchRes = await fetch(`${baseUrl}/api/admin/command-search?q=${encodeURIComponent(stewardSuggestionCode)}`, {
      headers: { Authorization: `Bearer ${ownerAdminToken}` },
    });
    const sugSearchJson = (await sugSearchRes.json()) as { groups: { suggestions: Array<{ tracking_code: string }> } };
    assert.equal(sugSearchJson.groups.suggestions.length, 1);
    assert.equal(sugSearchJson.groups.suggestions[0].tracking_code, stewardSuggestionCode);

    // 3) content_manager searches 'مرحله۵' -> sees places, MUST NOT leak leads or owners
    const cmRes = await fetch(`${baseUrl}/api/admin/command-search?q=${encodeURIComponent('مرحله۵')}`, {
      headers: { Authorization: `Bearer ${contentManagerToken}` },
    });
    assert.equal(cmRes.status, 200);
    const cmJson = (await cmRes.json()) as {
      groups: { places: unknown[]; leads: unknown[]; owners: unknown[] };
    };
    assert.ok(cmJson.groups.places.length >= 1);
    assert.equal(cmJson.groups.leads.length, 0, 'content_manager must not receive commercial leads');
    assert.equal(cmJson.groups.owners.length, 0, 'content_manager must not receive commercial owners');

    // 4) sales searches steward tracking code -> MUST NOT leak suggestions
    const salesSugRes = await fetch(`${baseUrl}/api/admin/command-search?q=${encodeURIComponent(stewardSuggestionCode)}`, {
      headers: { Authorization: `Bearer ${salesToken}` },
    });
    const salesSugJson = (await salesSugRes.json()) as { groups: { suggestions: unknown[] } };
    assert.equal(salesSugJson.groups.suggestions.length, 0, 'sales must not receive editorial suggestions');
  });

  it('exposes 3-layer knowledge metrics, zero-result search gaps, and formula-safe CSV exports', async () => {
    const repRes = await fetch(`${baseUrl}/api/admin/analytics/reports`, {
      headers: { Authorization: `Bearer ${ownerAdminToken}` },
    });
    assert.equal(repRes.status, 200);
    const report = (await repRes.json()) as {
      knowledge_metrics: {
        total_knowledge_places: number;
        published_count: number;
        stale_over_12m_count: number;
        pending_suggestions: number;
        translation_coverage: { published_knowledge: number; ar_published: number; en_published: number };
        by_kind: Array<{ kind_code: string; total: number }>;
      };
      zero_result_searches: Array<{ query_text: string; hit_count: number }>;
    };

    assert.ok(report.knowledge_metrics.total_knowledge_places >= 3);
    assert.ok(report.knowledge_metrics.published_count >= 2);
    assert.ok(report.knowledge_metrics.stale_over_12m_count >= 1);
    assert.ok(report.knowledge_metrics.translation_coverage.ar_published >= 1);
    assert.ok(report.knowledge_metrics.pending_suggestions >= 1);
    assert.ok(report.zero_result_searches.length >= 2);
    assert.equal(report.zero_result_searches[0].query_text, 'پارکینگ رایگان شبانه‌روزی حرم');
    assert.equal(report.zero_result_searches[0].hit_count, 19);

    // Export zero_results CSV and verify formula injection protection (=HYPERLINK -> '=HYPERLINK)
    const csvRes = await fetch(`${baseUrl}/api/admin/analytics/export?section=zero_results`, {
      headers: { Authorization: `Bearer ${ownerAdminToken}` },
    });
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(csvText.includes('پارکینگ رایگان شبانه‌روزی حرم'));
    assert.ok(csvText.includes("'=HYPERLINK"), 'CSV export must neutralize formula injection payloads');

    // Export knowledge CSV
    const kCsvRes = await fetch(`${baseUrl}/api/admin/analytics/export?section=knowledge`, {
      headers: { Authorization: `Bearer ${ownerAdminToken}` },
    });
    assert.equal(kCsvRes.status, 200);
    const kCsvText = await kCsvRes.text();
    assert.ok(kCsvText.includes('religious'));
    assert.ok(kCsvText.includes('historic'));
  });
});
