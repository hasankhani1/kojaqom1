import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import express from 'express';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kojaqom-p2-test-'));
process.env.DB_PATH = path.join(tmpDir, 'test.db');

const dbMod = await import('../server/db.ts');
const leadsMod = await import('../server/leads.ts');
const authMod = await import('../server/auth.ts');
const mwMod = await import('../server/middleware.ts');
const { publicRouter } = await import('../server/routes/public.ts');
const { portalRouter } = await import('../server/routes/portal.ts');
const { adminRouter } = await import('../server/routes/admin.ts');

let server: http.Server;
let baseUrl = '';
let adminToken = '';
let owner1Token = '';
let owner2Token = '';
let owner1PlaceId = 0;
let owner1PlaceSlug = '';
let unclaimedPlaceId = 0;

before(async () => {
  dbMod.initSchema();

  // Seed categories & neighborhoods for scoring tests
  dbMod.db.prepare(`INSERT OR IGNORE INTO categories (slug, name, sort_order) VALUES ('cafe-restaurant', 'کافه و رستوران', 1)`).run();
  dbMod.db.prepare(`INSERT OR IGNORE INTO neighborhoods (slug, name) VALUES ('safaeieh', 'صفائیه')`).run();

  // Seed owner_admin with 2FA enabled + active session token
  const adminUuid = crypto.randomUUID();
  const adminInfo = dbMod.db.prepare(`
    INSERT INTO users (uuid, name, email, phone, password_hash, role, is_active, totp_enabled)
    VALUES (?, 'مدیر کل تست', 'admin@test.ir', '+989120000001', ?, 'owner_admin', 1, 1)
  `).run(adminUuid, authMod.hashPassword('AdminPass!2026'));
  const adminId = Number(adminInfo.lastInsertRowid);
  adminToken = authMod.signAccessToken({ sub: adminId, role: 'owner_admin', jv: 1, scope: 'full' });

  // Seed Owner 1 with a VIP place (quota allows branches)
  const u1 = dbMod.db.prepare(`
    INSERT INTO users (uuid, name, email, phone, mobile_verified, password_hash, role, is_active)
    VALUES (?, 'مالک اول', 'o1@test.ir', '+989121111111', 1, ?, 'owner', 1)
  `).run(crypto.randomUUID(), authMod.hashPassword('Owner1Pass!2026'));
  const o1 = dbMod.db.prepare(`
    INSERT INTO owners (uuid, user_id, name, brand_name, phone, email, verified, portal_active, is_blocked, status)
    VALUES (?, ?, 'مالک اول', 'کافه تست قم', '+989121111111', 'o1@test.ir', 1, 1, 0, 'active')
  `).run(crypto.randomUUID(), Number(u1.lastInsertRowid));
  const owner1Id = Number(o1.lastInsertRowid);
  owner1Token = authMod.signAccessToken({ sub: Number(u1.lastInsertRowid), role: 'owner', jv: 1, scope: 'full' });

  owner1PlaceSlug = 'test-cafe-qom';
  const p1 = dbMod.db.prepare(`
    INSERT INTO places (uuid, slug, title, place_type, owner_id, address, phone, plan_type, is_promoted, promotion_expires_at, status, visibility_status, is_visible, publish_status)
    VALUES (?, ?, 'کافه تست قم', 'business', ?, 'قم صفائیه کوچه ۱۲', '+982537740001', 'vip', 1, datetime('now', '+30 days'), 'publish', 'public', 1, 'published')
  `).run(crypto.randomUUID(), owner1PlaceSlug, owner1Id);
  owner1PlaceId = Number(p1.lastInsertRowid);

  // Seed Owner 2 (for IDOR check)
  const u2 = dbMod.db.prepare(`
    INSERT INTO users (uuid, name, email, phone, mobile_verified, password_hash, role, is_active)
    VALUES (?, 'مالک دوم', 'o2@test.ir', '+989122222222', 1, ?, 'owner', 1)
  `).run(crypto.randomUUID(), authMod.hashPassword('Owner2Pass!2026'));
  dbMod.db.prepare(`
    INSERT INTO owners (uuid, user_id, name, brand_name, phone, email, verified, portal_active, is_blocked, status)
    VALUES (?, ?, 'مالک دوم', 'رستوران دوم', '+989122222222', 'o2@test.ir', 1, 1, 0, 'active')
  `).run(crypto.randomUUID(), Number(u2.lastInsertRowid));
  owner2Token = authMod.signAccessToken({ sub: Number(u2.lastInsertRowid), role: 'owner', jv: 1, scope: 'full' });

  // Seed Unclaimed Place (for Ownership Claim test)
  const pUnclaimed = dbMod.db.prepare(`
    INSERT INTO places (uuid, slug, title, place_type, owner_id, address, status, visibility_status, is_visible, publish_status)
    VALUES (?, 'unclaimed-shop-qom', 'فروشگاه بدون مالک', 'business', NULL, 'قم بلوار امین پلاک ۴۴', 'publish', 'public', 1, 'published')
  `).run(crypto.randomUUID());
  unclaimedPlaceId = Number(pUnclaimed.lastInsertRowid);

  const app = express();
  app.use(express.json());
  app.use(mwMod.attachOptionalAuth);
  app.use('/api', publicRouter);
  app.use('/api/portal', portalRouter);
  app.use('/api/admin', adminRouter);

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  try {
    dbMod.db.close();
  } catch {
    // ignore
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

async function apiJson(pathname: string, init: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${pathname}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) } });
  const data = await res.json();
  return { status: res.status, data };
}

describe('Phase 2: Phone E.164 Validation & Transparent Lead Scoring', () => {
  it('normalizes Iranian mobile and landline numbers with Persian digits to E.164', () => {
    assert.equal(leadsMod.normalizeIranPhoneE164('۰۹۱۲ ۳۴۵ ۶۷۸۹'), '+989123456789');
    assert.equal(leadsMod.normalizeIranPhoneE164('00989123456789'), '+989123456789');
    assert.equal(leadsMod.normalizeIranPhoneE164('02537741234'), '+982537741234');
    assert.equal(leadsMod.normalizeIranPhoneE164('12345'), '');
    assert.equal(leadsMod.normalizeIranPhoneE164('+14155550199'), '');
  });

  it('computes transparent priority score with breakdown and honors updated config', () => {
    const r1 = leadsMod.calculateLeadPriorityScore({
      phone_e164: '+989123456789',
      address: 'قم صفائیه کوچه ۱۰ پلاک ۲۲',
      description: 'کافه تخصصی قهوه با محیط آرام در صفائیه قم',
      instagram: 'qomcafe',
      source: 'referral',
      category_slug: 'cafe-restaurant',
      neighborhood_slug: 'safaeieh',
    });
    assert.ok(r1.score >= 85, `Expected high score, got ${r1.score}`);
    assert.ok(r1.breakdown.some((b) => b.key === 'source' && b.points === 25));

    const saved = leadsMod.saveLeadScoringConfig({
      ...leadsMod.DEFAULT_LEAD_SCORING_CONFIG,
      source_weights: { referral: 40, form: 20, manual: 15, import: 5 },
    });
    assert.equal(saved.source_weights.referral, 40);
  });
});

describe('Phase 2: Duplicate Detection, Merge with History, and CSV Import', () => {
  it('detects duplicates by phone AND normalized Persian name+address, then merges preserving full lead_events history', () => {
    const actor = { userId: 1, role: 'owner_admin', name: 'مدیر کل تست', ip: '127.0.0.1' };
    const leadA = leadsMod.createLeadRecord(
      {
        business_name: 'رستوران سنتی کوثر',
        owner_name: 'رضا محمدی',
        phone: '09125550101',
        address: 'قم، بلوار امین پلاک ۱۵',
        source: 'manual',
      },
      actor
    );

    // Extra event on leadB before merging into leadA
    const leadB = leadsMod.createLeadRecord(
      {
        business_name: 'رستوران سنتي كوثر', // Arabic yeh/kaf variation
        owner_name: 'رضا محمدی',
        phone: '09125550199', // different phone, same normalized name + address!
        address: 'قم بلوار امین پلاک ۱۵',
        website: 'https://kowsar-qom.ir',
        source: 'form',
      },
      actor
    );

    assert.ok(leadB.duplicates.some((d) => d.id === leadA.id && d.match_reason === 'name_and_address'));

    leadsMod.addLeadEvent({
      leadId: leadB.id,
      actorUserId: 1,
      actorName: 'مدیر کل تست',
      eventType: 'call',
      note: 'تماس اولیه با مشتری برقرار شد',
    });

    const mergeRes = leadsMod.mergeDuplicateLeads({
      sourceLeadId: leadB.id,
      targetLeadId: leadA.id,
      actor,
    });
    assert.equal(mergeRes.ok, true);
    if (mergeRes.ok) {
      assert.ok(mergeRes.mergedEventsCount >= 2, 'must migrate all events from source lead');
    }

    // Verify copied missing field (website) and full event history on target
    const targetRow = dbMod.db.prepare('SELECT website FROM leads WHERE id = ?').get(leadA.id) as { website: string };
    assert.equal(targetRow.website, 'https://kowsar-qom.ir/');

    const targetEvents = dbMod.db.prepare('SELECT event_type, note FROM lead_events WHERE lead_id = ?').all(leadA.id) as Array<{
      event_type: string;
      note: string;
    }>;
    assert.ok(targetEvents.some((e) => e.event_type === 'call' && e.note.includes('تماس اولیه')));
    assert.ok(targetEvents.some((e) => e.event_type === 'merged'));
  });

  it('previews and commits CSV import with rejected-rows report for invalid phones and duplicates', () => {
    const csv = [
      'business_name,owner_name,phone,address,category,neighborhood',
      'کلینیک دندانپزشکی نور,دکتر کریمی,09127770001,قم صفائیه کوچه ۵,medical-beauty,safaeieh',
      'ردیف شماره نامعتبر,احمد,1234,قم,business,safaeieh',
      'تکراری داخل فایل,سارا,09127770001,قم زنبیل آباد,business,safaeieh',
      'تکراری با دیتابیس,مهدی,09125550101,قم,business,safaeieh',
    ].join('\n');

    const preview = leadsMod.previewLeadsCsvImport(csv);
    assert.equal(preview.totalRows, 4);
    assert.equal(preview.validRows.length, 1);
    assert.equal(preview.rejectedRows.length, 3);

    const committed = leadsMod.commitLeadsCsvImport(csv, {
      userId: 1,
      role: 'owner_admin',
      name: 'مدیر کل تست',
      ip: '127.0.0.1',
    });
    assert.equal(committed.importedCount, 1);
    assert.equal(committed.rejectedRows.length, 3);
  });
});

describe('Phase 2: Pipeline Stage Transitions & Atomic Lead Conversion', () => {
  it('enforces allowed stage transition graph and mandatory lost/blocked reasons', () => {
    const actor = { userId: 1, role: 'owner_admin', name: 'مدیر کل تست', ip: '127.0.0.1' };
    const { stages } = leadsMod.getDefaultPipelineWithStages();
    const byCode = new Map(stages.map((s) => [s.code, s]));

    const lead = leadsMod.createLeadRecord(
      {
        business_name: 'شیرینی سرای گلستان',
        owner_name: 'حسین رضایی',
        phone: '09128880001',
        address: 'قم سالاریه خیابان اقاقیا',
        source: 'referral',
      },
      actor
    );

    // Illegal direct jump: new -> plan_purchased must be rejected with 422
    const badJump = leadsMod.transitionLeadStage({
      leadId: lead.id,
      targetStageId: byCode.get('plan_purchased')!.id,
      actor,
    });
    assert.equal(badJump.ok, false);
    if (!badJump.ok) {
      assert.equal(badJump.status, 422);
      assert.equal(badJump.code, 'INVALID_STAGE_TRANSITION');
    }

    // Valid step: new -> contacted
    const step1 = leadsMod.transitionLeadStage({
      leadId: lead.id,
      targetStageId: byCode.get('contacted')!.id,
      actor,
    });
    assert.equal(step1.ok, true);

    // Lost without reason must be rejected with 400 REASON_REQUIRED
    const lostNoReason = leadsMod.transitionLeadStage({
      leadId: lead.id,
      targetStageId: byCode.get('lost')!.id,
      reason: '',
      actor,
    });
    assert.equal(lostNoReason.ok, false);
    if (!lostNoReason.ok) {
      assert.equal(lostNoReason.status, 400);
      assert.equal(lostNoReason.code, 'REASON_REQUIRED');
    }

    // Lost WITH valid reason succeeds
    const lostWithReason = leadsMod.transitionLeadStage({
      leadId: lead.id,
      targetStageId: byCode.get('lost')!.id,
      reason: 'بودجه تبلیغاتی در این فصل ندارند',
      actor,
    });
    assert.equal(lostWithReason.ok, true);
  });

  it('atomically converts lead to owner + place and prevents duplicate conversion', () => {
    const actor = { userId: 1, role: 'owner_admin', name: 'مدیر کل تست', ip: '127.0.0.1' };
    const lead = leadsMod.createLeadRecord(
      {
        business_name: 'نانوایی سنتی پردیسان',
        owner_name: 'جواد صادقی',
        phone: '09128880002',
        address: 'قم پردیسان بلوار سلمان',
        source: 'form',
      },
      actor
    );

    const conv = leadsMod.convertLeadToOwnerAndPlace(lead.id, actor);
    assert.equal(conv.ok, true);
    if (conv.ok) {
      const owner = dbMod.db.prepare('SELECT created_from_lead_id FROM owners WHERE id = ?').get(conv.ownerId) as {
        created_from_lead_id: number;
      };
      assert.equal(owner.created_from_lead_id, lead.id);
    }

    const second = leadsMod.convertLeadToOwnerAndPlace(lead.id, actor);
    assert.equal(second.ok, false);
    if (!second.ok) assert.equal(second.status, 409);
  });
});

describe('Phase 2 HTTP E2E: Branch Moderation Lifecycle & Ownership Claims', () => {
  it('enforces pending status on branch creation, hides pending branches publicly, publishes on approval, and resets to pending on edit + blocks IDOR', async () => {
    // 1. Owner 1 creates branch -> MUST start as pending
    const createRes = await apiJson(
      '/api/portal/branches',
      {
        method: 'POST',
        body: JSON.stringify({
          place_id: owner1PlaceId,
          title: 'شعبه سالاریه',
          manager_name: 'امیر حسینی',
          address: 'قم سالاریه میدان میثم پلاک ۵',
          phone: '02532901122',
        }),
      },
      owner1Token
    );
    assert.equal(createRes.status, 201);
    assert.equal(createRes.data.status, 'pending');
    const branchId = Number(createRes.data.id);

    // 2. Public place detail MUST NOT expose pending branch
    const pubBefore = await apiJson(`/api/places/${owner1PlaceSlug}`);
    assert.equal(pubBefore.status, 200);
    assert.equal((pubBefore.data.branches as unknown[]).length, 0);

    // 3. Owner 2 attempting to edit Owner 1's branch -> IDOR blocked (404)
    const idorAttempt = await apiJson(
      `/api/portal/branches/${branchId}`,
      {
        method: 'PUT',
        body: JSON.stringify({ title: 'هک شعبه', address: 'نشانی جعلی تست' }),
      },
      owner2Token
    );
    assert.equal(idorAttempt.status, 404);

    // 4. Admin approves branch -> now visible publicly
    const approveRes = await apiJson(
      `/api/admin/branches/${branchId}/decision`,
      {
        method: 'PATCH',
        body: JSON.stringify({ decision: 'approved' }),
      },
      adminToken
    );
    assert.equal(approveRes.status, 200);

    const pubAfterApprove = await apiJson(`/api/places/${owner1PlaceSlug}`);
    assert.equal((pubAfterApprove.data.branches as Array<{ id: number }>).length, 1);
    assert.equal((pubAfterApprove.data.branches as Array<{ id: number }>)[0].id, branchId);

    // 5. Owner 1 edits approved branch -> MUST reset back to pending & vanish from public page!
    const editRes = await apiJson(
      `/api/portal/branches/${branchId}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          title: 'شعبه سالاریه (ویرایش‌شده)',
          address: 'قم سالاریه میدان میثم پلاک ۷',
        }),
      },
      owner1Token
    );
    assert.equal(editRes.status, 200);
    assert.equal(editRes.data.status, 'pending');

    const pubAfterEdit = await apiJson(`/api/places/${owner1PlaceSlug}`);
    assert.equal((pubAfterEdit.data.branches as unknown[]).length, 0, 'edited branch must return to pending and hide from public until re-approved');
  });

  it('creates structured ownership claim and atomically assigns owner upon admin approval', async () => {
    const chRes = await apiJson('/api/captcha/challenge', { method: 'POST' });
    assert.equal(chRes.status, 200);
    const match = String(chRes.data.prompt_en || '').match(/(\d+)\s*([+-])\s*(\d+)/);
    assert.ok(match, 'expected arithmetic prompt_en');
    const answer = match![2] === '+' ? Number(match![1]) + Number(match![3]) : Number(match![1]) - Number(match![3]);

    const claimRes = await apiJson(`/api/places/${unclaimedPlaceId}/claim`, {
      method: 'POST',
      body: JSON.stringify({
        owner_name: 'محمدجواد عسگری',
        phone: '09129990001',
        notes: 'پروانه کسب به نام بنده است',
        captcha_challenge_id: chRes.data.challenge_id,
        captcha_answer: String(answer),
      }),
    });
    assert.equal(claimRes.status, 201);
    const claimId = Number(claimRes.data.claim_id);
    assert.ok(claimId > 0);

    const approveClaim = await apiJson(
      `/api/admin/claims/${claimId}/decision`,
      {
        method: 'PATCH',
        body: JSON.stringify({ decision: 'approved', decision_note: 'مدارک بررسی و تایید شد' }),
      },
      adminToken
    );
    assert.equal(approveClaim.status, 200);
    assert.ok(Number(approveClaim.data.owner_id) > 0);

    const placeRow = dbMod.db.prepare('SELECT owner_id FROM places WHERE id = ?').get(unclaimedPlaceId) as {
      owner_id: number | null;
    };
    assert.equal(placeRow.owner_id, approveClaim.data.owner_id);
  });
});
