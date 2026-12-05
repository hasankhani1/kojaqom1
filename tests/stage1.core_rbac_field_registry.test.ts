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
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kq-stage1-data-'));
process.env.JWT_SECRET = 'stage1-test-jwt-secret-key-at-least-32-chars-long';
process.env.SECRETS_MASTER_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const dbMod = await import('../server/db.ts');
const authMod = await import('../server/auth.ts');
const rbacMod = await import('../server/rbac.ts');
const mwMod = await import('../server/middleware.ts');
const { adminRouter } = await import('../server/routes/admin.ts');
const { authRouter } = await import('../server/routes/auth.ts');
const { publicFieldRegistryRouter, stewardRouter } = await import('../server/routes/fieldRegistry.ts');
const i18nMod = await import('../src/i18n/index.ts');

let server: http.Server;
let baseUrl = '';
let adminToken = '';
let contentManagerNo2faToken = '';
let contentManager2faToken = '';
let salesToken = '';
let stewardOrgAToken = '';
let orgAId = 0;
let orgBId = 0;
let placeOrgAId = 0;
let placeOrgBId = 0;

describe('Stage 1 — 3-Layer Platform Core: 10-Role RBAC, Mandatory 2FA, Steward IDOR & Dynamic Field Registry', () => {
  before(async () => {
    dbMod.initSchema();

    // Verify seeded organizations
    const orgs = dbMod.db.prepare('SELECT id, slug FROM organizations ORDER BY id ASC').all() as Array<{ id: number; slug: string }>;
    assert.ok(orgs.length >= 2, 'Expected seeded Qom organizations');
    orgAId = orgs[0].id;
    orgBId = orgs[1].id;

    // Seed category & neighborhood + 2 knowledge places under different organizations
    const catInfo = dbMod.db.prepare(`INSERT INTO categories (slug, name, sort_order) VALUES ('shrines-s1', 'زیارتگاه', 1)`).run();
    const neighInfo = dbMod.db
      .prepare(`INSERT INTO neighborhoods (slug, name, lat, lng) VALUES ('astaneh-s1', 'آستانه', 34.6416, 50.8789)`)
      .run();

    const relKind = dbMod.db.prepare(`SELECT id FROM place_kinds WHERE code = 'religious'`).get() as { id: number };
    const histKind = dbMod.db.prepare(`SELECT id FROM place_kinds WHERE code = 'historic'`).get() as { id: number };

    const pA = dbMod.db
      .prepare(`
        INSERT INTO places (uuid, slug, title, excerpt, place_type, kind_id, content_layer, organization_id, category_id, neighborhood_id, address, phone, lat, lng, status, visibility_status)
        VALUES (?, 'shrine-org-a', 'حرم مطهر (نهاد الف)', 'شرح کوتاه', 'landmark', ?, 'knowledge', ?, ?, ?, 'قم، میدان آستانه', '02537175000', 34.6416, 50.8789, 'published', 'public')
      `)
      .run(crypto.randomUUID(), relKind.id, orgAId, Number(catInfo.lastInsertRowid), Number(neighInfo.lastInsertRowid));
    placeOrgAId = Number(pA.lastInsertRowid);

    const pB = dbMod.db
      .prepare(`
        INSERT INTO places (uuid, slug, title, excerpt, place_type, kind_id, content_layer, organization_id, category_id, neighborhood_id, address, phone, lat, lng, status, visibility_status)
        VALUES (?, 'historic-org-b', 'تیمچه بزرگ (نهاد ب)', 'شرح کوتاه', 'landmark', ?, 'knowledge', ?, ?, ?, 'قم، بازار کهنه', '02537740001', 34.642, 50.881, 'published', 'public')
      `)
      .run(crypto.randomUUID(), histKind.id, orgBId, Number(catInfo.lastInsertRowid), Number(neighInfo.lastInsertRowid));
    placeOrgBId = Number(pB.lastInsertRowid);

    // Users
    const adminInfo = dbMod.db
      .prepare(`INSERT INTO users (uuid, name, email, password_hash, role, is_active, totp_enabled) VALUES (?, ?, ?, ?, 'owner_admin', 1, 1)`)
      .run(crypto.randomUUID(), 'مدیر اصلی مرحله۱', 'owneradmin.s1@kojaqom.ir', authMod.hashPassword('AdminStrong123!'));
    const adminUser = authMod.getUserById(Number(adminInfo.lastInsertRowid))!;
    adminToken = authMod.signAccessToken({ sub: adminUser.id, role: adminUser.role, jv: adminUser.jwt_version, scope: 'full' });

    const cmNo2faInfo = dbMod.db
      .prepare(`INSERT INTO users (uuid, name, email, password_hash, role, is_active, totp_enabled) VALUES (?, ?, ?, ?, 'content_manager', 1, 0)`)
      .run(crypto.randomUUID(), 'سردبیر بدون 2FA', 'cm.no2fa@kojaqom.ir', authMod.hashPassword('ContentMgr123!'));
    const cmNo2faUser = authMod.getUserById(Number(cmNo2faInfo.lastInsertRowid))!;
    contentManagerNo2faToken = authMod.signAccessToken({
      sub: cmNo2faUser.id,
      role: cmNo2faUser.role,
      jv: cmNo2faUser.jwt_version,
      scope: 'full',
    });

    const cm2faInfo = dbMod.db
      .prepare(`INSERT INTO users (uuid, name, email, password_hash, role, is_active, totp_enabled) VALUES (?, ?, ?, ?, 'content_manager', 1, 1)`)
      .run(crypto.randomUUID(), 'سردبیر با 2FA', 'cm.2fa@kojaqom.ir', authMod.hashPassword('ContentMgr123!'));
    const cm2faUser = authMod.getUserById(Number(cm2faInfo.lastInsertRowid))!;
    contentManager2faToken = authMod.signAccessToken({
      sub: cm2faUser.id,
      role: cm2faUser.role,
      jv: cm2faUser.jwt_version,
      scope: 'full',
    });

    const salesInfo = dbMod.db
      .prepare(`INSERT INTO users (uuid, name, email, password_hash, role, is_active, totp_enabled) VALUES (?, ?, ?, ?, 'sales', 1, 0)`)
      .run(crypto.randomUUID(), 'فروش مرحله۱', 'sales.s1@kojaqom.ir', authMod.hashPassword('SalesPass123!'));
    const salesUser = authMod.getUserById(Number(salesInfo.lastInsertRowid))!;
    salesToken = authMod.signAccessToken({ sub: salesUser.id, role: salesUser.role, jv: salesUser.jwt_version, scope: 'full' });

    const stewardInfo = dbMod.db
      .prepare(`INSERT INTO users (uuid, name, email, mobile_e164, mobile_verified, password_hash, role, steward_organization_id, is_active, totp_enabled) VALUES (?, ?, ?, '+989121112233', 1, ?, 'steward', ?, 1, 0)`)
      .run(crypto.randomUUID(), 'نماینده آستان', 'steward.a@kojaqom.ir', authMod.hashPassword('StewardPass123!'), orgAId);
    const stewardUser = authMod.getUserById(Number(stewardInfo.lastInsertRowid))!;
    stewardOrgAToken = authMod.signAccessToken({
      sub: stewardUser.id,
      role: stewardUser.role,
      jv: stewardUser.jwt_version,
      scope: 'full',
    });

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use(mwMod.attachOptionalAuth);
    app.use('/api/auth', authRouter);
    app.use('/api/steward', stewardRouter);
    app.use('/api/admin', adminRouter);
    app.use('/api', publicFieldRegistryRouter);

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
    fs.rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
  });

  it('enforces 10-role RBAC invariants and blocks restricted permissions below manager', async () => {
    for (const role of ['content_manager', 'researcher', 'translator', 'media_editor', 'sales', 'support']) {
      const res = await fetch(`${baseUrl}/api/admin/rbac/matrix`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ role, permissions: ['place.read', 'settings.manage'] }),
      });
      assert.equal(res.status, 403, `Expected 403 when granting settings.manage to ${role}`);

      const resPay = await fetch(`${baseUrl}/api/admin/rbac/matrix`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ role, permissions: ['place.read', 'payment.manage'] }),
      });
      assert.equal(resPay.status, 403, `Expected 403 when granting payment.manage to ${role}`);
    }

    assert.equal(rbacMod.roleHasPermission(dbMod.db, 'researcher', 'place.edit'), true);
    assert.equal(rbacMod.roleHasPermission(dbMod.db, 'researcher', 'place.publish'), false);
    assert.equal(rbacMod.roleHasPermission(dbMod.db, 'translator', 'translation.edit'), true);
    assert.equal(rbacMod.roleHasPermission(dbMod.db, 'translator', 'translation.publish'), false);
    assert.equal(rbacMod.roleHasPermission(dbMod.db, 'content_manager', 'place.publish'), true);
  });

  it('enforces mandatory TOTP 2FA for content_manager (holds place.publish) and blocks un-enrolled staff', async () => {
    assert.equal(rbacMod.roleRequiresTwoFactor(dbMod.db, 'content_manager'), true);
    assert.equal(rbacMod.roleRequiresTwoFactor(dbMod.db, 'researcher'), false);
    assert.equal(rbacMod.roleRequiresTwoFactor(dbMod.db, 'translator'), false);

    // Login without 2FA enabled must return requires2faSetup instead of full accessToken
    const loginRes = await fetch(`${baseUrl}/api/auth/staff/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'cm.no2fa@kojaqom.ir', password: 'ContentMgr123!' }),
    });
    assert.equal(loginRes.status, 200);
    const loginBody = (await loginRes.json()) as { requires2faSetup?: boolean; accessToken?: string };
    assert.equal(loginBody.requires2faSetup, true);
    assert.equal(loginBody.accessToken, undefined);

    // Direct admin API call with un-enrolled content_manager token is blocked with 403 TWO_FACTOR_REQUIRED
    const blockedRes = await fetch(`${baseUrl}/api/admin/field-registry`, {
      headers: { Authorization: `Bearer ${contentManagerNo2faToken}` },
    });
    assert.equal(blockedRes.status, 403);
    const blockedJson = (await blockedRes.json()) as { code?: string };
    assert.equal(blockedJson.code, 'TWO_FACTOR_REQUIRED');

    // Enrolled content_manager with 2FA enabled succeeds
    const okRes = await fetch(`${baseUrl}/api/admin/field-registry`, {
      headers: { Authorization: `Bearer ${contentManager2faToken}` },
    });
    assert.equal(okRes.status, 200);
  });

  it('enforces institutional steward organization scoping (IDOR prevention) and forbids direct publish', async () => {
    // Steward can list ONLY Org A places
    const listRes = await fetch(`${baseUrl}/api/steward/places`, {
      headers: { Authorization: `Bearer ${stewardOrgAToken}` },
    });
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as { organization_id: number; items: Array<{ id: number }> };
    assert.equal(listJson.organization_id, orgAId);
    assert.deepEqual(
      listJson.items.map((x) => x.id),
      [placeOrgAId]
    );

    // Steward can inspect own Org A place
    const ownRes = await fetch(`${baseUrl}/api/steward/places/${placeOrgAId}`, {
      headers: { Authorization: `Bearer ${stewardOrgAToken}` },
    });
    assert.equal(ownRes.status, 200);

    // IDOR attempt: Steward A tries to read Org B place -> 403
    const idorRes = await fetch(`${baseUrl}/api/steward/places/${placeOrgBId}`, {
      headers: { Authorization: `Bearer ${stewardOrgAToken}` },
    });
    assert.equal(idorRes.status, 403);

    // Steward cannot directly publish even its own organization's place -> 403
    const pubRes = await fetch(`${baseUrl}/api/steward/places/${placeOrgAId}/publish`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${stewardOrgAToken}` },
    });
    assert.equal(pubRes.status, 403);
    const pubJson = (await pubRes.json()) as { code?: string };
    assert.equal(pubJson.code, 'STEWARD_DIRECT_PUBLISH_FORBIDDEN');

    // Steward cannot access staff admin endpoints -> 403
    const adminAttempt = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${stewardOrgAToken}` },
    });
    assert.equal(adminAttempt.status, 403);

    // Steward CAN log in via SMS OTP (verified mobile), while staff cannot
    const otpCh = authMod.createOtpChallenge('+989121112233', '127.0.0.1');
    const otpVerifyRes = await fetch(`${baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '09121112233', code: otpCh.otpCode }),
    });
    assert.equal(otpVerifyRes.status, 200);
    const otpBody = (await otpVerifyRes.json()) as { user: { role: string; steward_organization_id: number } };
    assert.equal(otpBody.user.role, 'steward');
    assert.equal(otpBody.user.steward_organization_id, orgAId);
  });

  it('serves all 9 seeded Qom kinds, locks religious zero-ads invariant, and validates dynamic fields CRUD', async () => {
    const pubRes = await fetch(`${baseUrl}/api/field-registry`);
    assert.equal(pubRes.status, 200);
    const pubJson = (await pubRes.json()) as {
      kinds: Array<{
        id: number;
        code: string;
        layer: string;
        allow_commercial_ads: boolean;
        strict_moderation: boolean;
        subkinds: unknown[];
        fields: unknown[];
      }>;
    };
    assert.equal(pubJson.kinds.length, 9);

    const religious = pubJson.kinds.find((k) => k.code === 'religious')!;
    assert.ok(religious);
    assert.equal(religious.layer, 'knowledge');
    assert.equal(religious.allow_commercial_ads, false);
    assert.equal(religious.strict_moderation, true);
    assert.ok(religious.subkinds.length >= 6);
    assert.ok(religious.fields.length >= 5);

    // Cannot enable commercial ads on religious kind (hard governance invariant)
    const adHack = await fetch(`${baseUrl}/api/admin/field-registry/kinds/${religious.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ allow_commercial_ads: true }),
    });
    assert.equal(adHack.status, 400);

    // Sales role lacks field_registry.manage -> 403
    const salesDenied = await fetch(`${baseUrl}/api/admin/field-registry/subkinds`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${salesToken}` },
      body: JSON.stringify({ kind_id: religious.id, code: 'tekyeh', title_fa: 'تکیه' }),
    });
    assert.equal(salesDenied.status, 403);

    // Content manager (with 2FA) adds custom subkind & typed dynamic field to religious kind
    const addSub = await fetch(`${baseUrl}/api/admin/field-registry/subkinds`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contentManager2faToken}` },
      body: JSON.stringify({
        kind_id: religious.id,
        code: 'quran_house',
        title_fa: 'دارالقرآن',
        title_ar: 'دار القرآن',
        title_en: 'Quran House',
      }),
    });
    assert.equal(addSub.status, 201);

    const addField = await fetch(`${baseUrl}/api/admin/field-registry/fields`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contentManager2faToken}` },
      body: JSON.stringify({
        kind_id: religious.id,
        field_key: 'has_wheelchair_ramp',
        label_fa: 'رمپ ویلچر',
        label_ar: 'منحدر كرسي متحرك',
        label_en: 'Wheelchair Ramp',
        field_type: 'boolean',
        is_required: true,
        is_filterable: true,
      }),
    });
    assert.equal(addField.status, 201);

    // Reject missing required dynamic field & invalid option value
    const badVals = await fetch(`${baseUrl}/api/admin/field-registry/places/${placeOrgAId}/values`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contentManager2faToken}` },
      body: JSON.stringify({
        kind_id: religious.id,
        values: { gender_sections: 'invalid_option' },
      }),
    });
    assert.equal(badVals.status, 400);

    // Valid dynamic field values persist cleanly
    const goodVals = await fetch(`${baseUrl}/api/admin/field-registry/places/${placeOrgAId}/values`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contentManager2faToken}` },
      body: JSON.stringify({
        kind_id: religious.id,
        values: {
          has_wheelchair_ramp: true,
          gender_sections: 'open_courtyard',
          photography_rules: 'courtyard_only',
          visiting_etiquette: 'رعایت حجاب کامل و آرامش در رواق‌ها الزامی است.',
        },
      }),
    });
    assert.equal(goodVals.status, 200);
    const saved = (await goodVals.json()) as { values: Record<string, unknown> };
    assert.equal(saved.values.has_wheelchair_ramp, true);
    assert.equal(saved.values.gender_sections, 'open_courtyard');
  });

  it('supports trilingual fa/ar/en directionality and Persian fallback', () => {
    assert.equal(i18nMod.getLocaleDir('fa'), 'rtl');
    assert.equal(i18nMod.getLocaleDir('ar'), 'rtl');
    assert.equal(i18nMod.getLocaleDir('en'), 'ltr');
    assert.equal(i18nMod.cycleLocale('fa'), 'ar');
    assert.equal(i18nMod.cycleLocale('ar'), 'en');
    assert.equal(i18nMod.cycleLocale('en'), 'fa');
    assert.equal(i18nMod.pickLocalizedText('ar', { fa: 'حرم مطهر', ar: '', en: 'Holy Shrine' }), 'حرم مطهر');
    assert.equal(i18nMod.pickLocalizedText('ar', { fa: 'حرم مطهر', ar: 'العتبة المقدسة', en: 'Holy Shrine' }), 'العتبة المقدسة');
  });
});
