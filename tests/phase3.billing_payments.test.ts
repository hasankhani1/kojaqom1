import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import express from 'express';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kojaqom-p3-test-'));
process.env.DB_PATH = path.join(tmpDir, 'test.db');
delete process.env.ZARINPAL_MERCHANT_ID;
delete process.env.ZIBAL_MERCHANT_ID;

const dbMod = await import('../server/db.ts');
const authMod = await import('../server/auth.ts');
const mwMod = await import('../server/middleware.ts');
const paymentsMod = await import('../server/payments.ts');
const { portalRouter } = await import('../server/routes/portal.ts');
const { adminRouter } = await import('../server/routes/admin.ts');
const { paymentCallbackRouter } = await import('../server/routes/crmPhase3.ts');

let server: http.Server;
let baseUrl = '';
let adminToken = '';
let salesToken = '';
let owner1Token = '';
let owner2Token = '';
let owner1Id = 0;
let owner1UserId = 0;
let owner1PlaceId = 0;
let owner1LeadId = 0;
let physicalVipPlanId = 0;
let physicalFeaturedPlanId = 0;

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

before(async () => {
  dbMod.initSchema();

  // Seed owner_admin & sales staff
  const adminInfo = dbMod.db.prepare(`
    INSERT INTO users (uuid, name, email, phone, password_hash, role, is_active, totp_enabled)
    VALUES (?, 'مدیر مالی تست', 'admin@test.ir', '+989120000011', ?, 'owner_admin', 1, 1)
  `).run(crypto.randomUUID(), authMod.hashPassword('AdminPass!2026'));
  adminToken = authMod.signAccessToken({ sub: Number(adminInfo.lastInsertRowid), role: 'owner_admin', jv: 1, scope: 'full' });

  const salesInfo = dbMod.db.prepare(`
    INSERT INTO users (uuid, name, email, phone, password_hash, role, is_active, totp_enabled)
    VALUES (?, 'کارشناس فروش تست', 'sales@test.ir', '+989120000012', ?, 'sales', 1, 0)
  `).run(crypto.randomUUID(), authMod.hashPassword('SalesPass!2026'));
  salesToken = authMod.signAccessToken({ sub: Number(salesInfo.lastInsertRowid), role: 'sales', jv: 1, scope: 'full' });

  // Seed a lead converted to Owner 1 so we verify automatic pipeline advancement on payment
  const convStage = dbMod.db.prepare(`SELECT id FROM pipeline_stages WHERE code = 'converted_owner' LIMIT 1`).get() as { id: number };
  const leadInfo = dbMod.db.prepare(`
    INSERT INTO leads (uuid, business_name, place_type, phone, owner_name, source, stage_id, status)
    VALUES (?, 'شیرینی سرای تست قم', 'business', '+989123334444', 'مالک یک', 'manual', ?, 'open')
  `).run(crypto.randomUUID(), convStage.id);
  owner1LeadId = Number(leadInfo.lastInsertRowid);

  // Seed Owner 1 + physical place
  const u1 = dbMod.db.prepare(`
    INSERT INTO users (uuid, name, email, phone, mobile_verified, password_hash, role, is_active)
    VALUES (?, 'مالک یک', 'o1@test.ir', '+989123334444', 1, ?, 'owner', 1)
  `).run(crypto.randomUUID(), authMod.hashPassword('Owner1Pass!2026'));
  owner1UserId = Number(u1.lastInsertRowid);
  const o1 = dbMod.db.prepare(`
    INSERT INTO owners (uuid, user_id, name, brand_name, phone, email, verified, portal_active, is_blocked, status, created_from_lead_id)
    VALUES (?, ?, 'مالک یک', 'شیرینی سرای تست قم', '+989123334444', 'o1@test.ir', 1, 1, 0, 'active', ?)
  `).run(crypto.randomUUID(), owner1UserId, owner1LeadId);
  owner1Id = Number(o1.lastInsertRowid);
  owner1Token = authMod.signAccessToken({ sub: owner1UserId, role: 'owner', jv: 1, scope: 'full' });

  const p1 = dbMod.db.prepare(`
    INSERT INTO places (uuid, slug, title, place_type, owner_id, address, phone, plan_type, status, visibility_status, is_visible, publish_status)
    VALUES (?, 'pastry-test-qom', 'شیرینی سرای تست قم', 'business', ?, 'قم بلوار امین پلاک ۱۰', '+982532900001', 'free', 'publish', 'public', 1, 'published')
  `).run(crypto.randomUUID(), owner1Id);
  owner1PlaceId = Number(p1.lastInsertRowid);

  // Seed Owner 2 (for IDOR test)
  const u2 = dbMod.db.prepare(`
    INSERT INTO users (uuid, name, email, phone, mobile_verified, password_hash, role, is_active)
    VALUES (?, 'مالک دو', 'o2@test.ir', '+989125556666', 1, ?, 'owner', 1)
  `).run(crypto.randomUUID(), authMod.hashPassword('Owner2Pass!2026'));
  dbMod.db.prepare(`
    INSERT INTO owners (uuid, user_id, name, brand_name, phone, email, verified, portal_active, is_blocked, status)
    VALUES (?, ?, 'مالک دو', 'کافه دو', '+989125556666', 'o2@test.ir', 1, 1, 0, 'active')
  `).run(crypto.randomUUID(), Number(u2.lastInsertRowid));
  owner2Token = authMod.signAccessToken({ sub: Number(u2.lastInsertRowid), role: 'owner', jv: 1, scope: 'full' });

  const plans = paymentsMod.listPlansWithFeatures(true);
  physicalVipPlanId = plans.find((p) => p.code === 'physical_vip')!.id;
  physicalFeaturedPlanId = plans.find((p) => p.code === 'physical_featured')!.id;

  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use(mwMod.attachOptionalAuth);
  app.use('/api/payments', paymentCallbackRouter);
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
  delete process.env.ZARINPAL_MERCHANT_ID;
  delete process.env.ZIBAL_MERCHANT_ID;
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
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${pathname}`, {
    ...init,
    headers: { ...headers, ...(init.headers as Record<string, string>) },
  });
  const data = await res.json();
  return { status: res.status, data };
}

describe('Phase 3: Plans, Zarinpal/Zibal Real-Key Guard, Signed Callback, Atomic Activation & 48h Recovery', () => {
  it('strictly refuses checkout with 503 PAYMENT_GATEWAY_NOT_CONFIGURED when real keys are missing (never mocks paid)', async () => {
    delete process.env.ZARINPAL_MERCHANT_ID;
    delete process.env.ZIBAL_MERCHANT_ID;

    const zp = await apiJson(
      '/api/portal/checkout',
      {
        method: 'POST',
        body: JSON.stringify({
          place_id: owner1PlaceId,
          plan_id: physicalVipPlanId,
          gateway: 'zarinpal',
          amount_toman: 1, // spoof attempt
        }),
      },
      owner1Token
    );
    assert.equal(zp.status, 503);
    assert.equal(zp.data.code, 'PAYMENT_GATEWAY_NOT_CONFIGURED');

    const zb = await apiJson(
      '/api/portal/checkout',
      {
        method: 'POST',
        body: JSON.stringify({
          place_id: owner1PlaceId,
          plan_id: physicalVipPlanId,
          gateway: 'zibal',
        }),
      },
      owner1Token
    );
    assert.equal(zb.status, 503);
    assert.equal(zb.data.code, 'PAYMENT_GATEWAY_NOT_CONFIGURED');

    // Confirm zero fake transactions or plan upgrades occurred
    const txCount = (dbMod.db.prepare('SELECT COUNT(*) AS cnt FROM transactions').get() as { cnt: number }).cnt;
    assert.equal(txCount, 0);
  });

  it('enforces RBAC on billing routes and allows owner_admin to manage plans & feature matrix', async () => {
    const denied = await apiJson('/api/admin/billing/transactions', {}, salesToken);
    assert.equal(denied.status, 403);

    const allowed = await apiJson('/api/admin/billing/transactions', {}, adminToken);
    assert.equal(allowed.status, 200);
    assert.equal(allowed.data.gateways.length, 2);

    const createPlan = await apiJson(
      '/api/admin/plans',
      {
        method: 'POST',
        body: JSON.stringify({
          code: 'physical_quarter_test',
          title: 'پلن فصلی ویژه تست',
          place_scope: 'physical',
          tier_level: 'vip',
          price_toman: 4800000,
          duration_days: 90,
          is_active: true,
          sort_order: 20,
          features: [
            { feature_key: 'max_gallery', feature_label: 'سقف گالری', feature_value: '25' },
            { feature_key: 'gold_tick', feature_label: 'تیک طلایی', feature_value: 'true' },
          ],
        }),
      },
      adminToken
    );
    assert.equal(createPlan.status, 201);
    assert.equal(createPlan.data.plan.price_toman, 4800000);
    assert.equal(createPlan.data.plan.features.length, 2);
  });

  it('executes Zarinpal initiate -> rejects tampered sig/token -> verifies once atomically -> prevents replay & double activation -> advances lead', async () => {
    process.env.ZARINPAL_MERCHANT_ID = '11111111-2222-3333-4444-555555555555';

    const vipPlan = paymentsMod.getPlanWithFeatures(physicalVipPlanId)!;
    let sentRialsToGateway = 0;

    const fakeZarinpalFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      if (url.includes('/payment/request.json')) {
        sentRialsToGateway = Number(body.amount);
        return makeJsonResponse({
          data: { code: 100, authority: 'A00000000000000000000000000000999999' },
        });
      }
      if (url.includes('/payment/verify.json')) {
        return makeJsonResponse({
          data: { code: 100, ref_id: 987654321, card_pan: '6037997512345678' },
        });
      }
      throw new Error(`Unexpected URL ${url}`);
    };

    const initiated = await paymentsMod.initiatePlanTransaction({
      ownerId: owner1Id,
      placeId: owner1PlaceId,
      planId: physicalVipPlanId,
      gateway: 'zarinpal',
      publicOrigin: 'https://kojaqom.ir',
      idempotencyKey: 'idem-zp-1',
      actor: { userId: owner1UserId, role: 'owner', name: 'مالک یک', ip: '127.0.0.1' },
      fetchFn: fakeZarinpalFetch,
    });

    // Server price ONLY (converted to Rials = price_toman * 10)
    assert.equal(initiated.amountToman, vipPlan.price_toman);
    assert.equal(sentRialsToGateway, vipPlan.price_toman * 10);

    // Parse signed callback query params
    const cbUrl = new URL(initiated.callbackUrl);
    const tx = cbUrl.searchParams.get('tx')!;
    const ct = cbUrl.searchParams.get('ct')!;
    const sig = cbUrl.searchParams.get('sig')!;

    // 1. Invalid HMAC signature -> 403
    const badSig = await paymentsMod.handleGatewayCallback({
      gateway: 'zarinpal',
      transactionId: tx,
      callbackToken: ct,
      signature: '0'.repeat(64),
      gatewayStatus: 'OK',
      authorityParam: initiated.authority,
      ip: '127.0.0.1',
      fetchFn: fakeZarinpalFetch,
    });
    assert.equal(badSig.httpStatus, 403);

    // 2. Valid signed callback -> 200 & paid + atomic activation
    const goodCb = await paymentsMod.handleGatewayCallback({
      gateway: 'zarinpal',
      transactionId: tx,
      callbackToken: ct,
      signature: sig,
      gatewayStatus: 'OK',
      authorityParam: initiated.authority,
      ip: '127.0.0.1',
      fetchFn: fakeZarinpalFetch,
    });
    assert.equal(goodCb.ok, true);
    assert.equal(goodCb.status, 'paid');
    assert.equal(goodCb.refId, '987654321');

    // 3. Replaying the same one-time callback URL -> 409
    const replayCb = await paymentsMod.handleGatewayCallback({
      gateway: 'zarinpal',
      transactionId: tx,
      callbackToken: ct,
      signature: sig,
      gatewayStatus: 'OK',
      authorityParam: initiated.authority,
      ip: '127.0.0.1',
      fetchFn: fakeZarinpalFetch,
    });
    assert.equal(replayCb.httpStatus, 409);

    // 4. Verify masked PAN, place upgrade, subscription created once, and CRM lead advanced to plan_purchased
    const txRow = dbMod.db.prepare('SELECT status, ref_id, card_pan_masked FROM transactions WHERE id = ?').get(tx) as {
      status: string;
      ref_id: string;
      card_pan_masked: string;
    };
    assert.equal(txRow.status, 'paid');
    assert.equal(txRow.card_pan_masked, '603799******5678');

    const placeRow = dbMod.db
      .prepare('SELECT plan_id, plan_type, gold_tick, blue_tick, plan_expires_at FROM places WHERE id = ?')
      .get(owner1PlaceId) as { plan_id: number; plan_type: string; gold_tick: number; blue_tick: number; plan_expires_at: string };
    assert.equal(placeRow.plan_id, physicalVipPlanId);
    assert.equal(placeRow.plan_type, 'vip');
    assert.equal(placeRow.gold_tick, 1);
    assert.equal(placeRow.blue_tick, 1);

    // Second verify attempt must NOT double-extend plan_expires_at
    const secondVerify = await paymentsMod.verifyAndFinalizeTransaction({ transactionId: tx, fetchFn: fakeZarinpalFetch });
    assert.equal(secondVerify.alreadyFinalized, true);
    const placeAfter = dbMod.db.prepare('SELECT plan_expires_at FROM places WHERE id = ?').get(owner1PlaceId) as { plan_expires_at: string };
    assert.equal(placeAfter.plan_expires_at, placeRow.plan_expires_at);

    // Linked CRM lead auto-advanced to `plan_purchased`
    const leadRow = dbMod.db
      .prepare(`SELECT l.status, s.code AS stage_code FROM leads l INNER JOIN pipeline_stages s ON s.id = l.stage_id WHERE l.id = ?`)
      .get(owner1LeadId) as { status: string; stage_code: string };
    assert.equal(leadRow.stage_code, 'plan_purchased');
    assert.equal(leadRow.status, 'won');

    // 5. Owner Invoice IDOR Check: Owner 1 gets 200, Owner 2 gets 404!
    const invOwn = await apiJson(`/api/portal/transactions/${tx}/invoice`, {}, owner1Token);
    assert.equal(invOwn.status, 200);
    assert.equal(invOwn.data.invoice.ref_id, '987654321');
    assert.equal(invOwn.data.invoice.card_pan_masked, '603799******5678');

    const invIdor = await apiJson(`/api/portal/transactions/${tx}/invoice`, {}, owner2Token);
    assert.equal(invIdor.status, 404);
  });

  it('transitions ambiguous/network verify error to verify_pending (NEVER failed) and recovers via 48h recovery worker; expires >48h pending', async () => {
    process.env.ZIBAL_MERCHANT_ID = 'zibal-real-merchant-test-key';

    const fakeZibalInitFetch: typeof fetch = async () =>
      makeJsonResponse({ result: 100, trackId: 4455667788, message: 'success' });

    const initiated = await paymentsMod.initiatePlanTransaction({
      ownerId: owner1Id,
      placeId: owner1PlaceId,
      planId: physicalFeaturedPlanId,
      gateway: 'zibal',
      publicOrigin: 'https://kojaqom.ir',
      actor: { userId: owner1UserId, role: 'owner', name: 'مالک یک', ip: '127.0.0.1' },
      fetchFn: fakeZibalInitFetch,
    });

    // Simulate network outage during verify -> MUST become `verify_pending`, NEVER `failed`!
    const outageFetch: typeof fetch = async () => {
      throw new Error('ECONNRESET: gateway timeout');
    };
    const ambiguous = await paymentsMod.verifyAndFinalizeTransaction({
      transactionId: initiated.transactionId,
      fetchFn: outageFetch,
    });
    assert.equal(ambiguous.status, 'verify_pending');

    const rowPending = dbMod.db
      .prepare('SELECT status, verify_attempts, verify_deadline_at FROM transactions WHERE id = ?')
      .get(initiated.transactionId) as { status: string; verify_attempts: number; verify_deadline_at: string };
    assert.equal(rowPending.status, 'verify_pending');
    assert.equal(rowPending.verify_attempts, 1);
    assert.ok(rowPending.verify_deadline_at);

    // Move next_verify_at to the past so the 48h recovery worker picks it up now
    dbMod.db
      .prepare(`UPDATE transactions SET next_verify_at = datetime('now', '-5 minutes') WHERE id = ?`)
      .run(initiated.transactionId);

    // Also insert an abandoned `pending` transaction older than 48 hours
    const staleTxId = crypto.randomUUID();
    dbMod.db.prepare(`
      INSERT INTO transactions (id, invoice_number, owner_id, place_id, plan_id, amount_toman, gateway, authority, callback_token_hash, status, created_at)
      VALUES (?, 'KQ-STALE-01', ?, ?, ?, 950000, 'zibal', '9999', 'hash', 'pending', datetime('now', '-50 hours'))
    `).run(staleTxId, owner1Id, owner1PlaceId, physicalFeaturedPlanId);

    // Now Zibal recovers and returns paid (100) with matching Rials amount
    const featPlan = paymentsMod.getPlanWithFeatures(physicalFeaturedPlanId)!;
    const recoveredFetch: typeof fetch = async () =>
      makeJsonResponse({
        result: 100,
        refNumber: 778899001,
        amount: featPlan.price_toman * 10,
        cardNumber: '6219861098765432',
      });

    const cycle = await paymentsMod.runPaymentRecoveryCycle(recoveredFetch);
    assert.equal(cycle.expiredPendingCount, 1);
    assert.equal(cycle.retriedCount, 1);
    assert.equal(cycle.recoveredPaidCount, 1);

    const recoveredRow = dbMod.db
      .prepare('SELECT status, ref_id, card_pan_masked FROM transactions WHERE id = ?')
      .get(initiated.transactionId) as { status: string; ref_id: string; card_pan_masked: string };
    assert.equal(recoveredRow.status, 'paid');
    assert.equal(recoveredRow.ref_id, '778899001');
    assert.equal(recoveredRow.card_pan_masked, '621986******5432');

    const staleRow = dbMod.db.prepare('SELECT status FROM transactions WHERE id = ?').get(staleTxId) as { status: string };
    assert.equal(staleRow.status, 'expired');
  });

  it('allows owner_admin to cancel active subscriptions and synchronizes place tier when none remain active', async () => {
    const subsRes = await apiJson('/api/admin/billing/subscriptions?status=active', {}, adminToken);
    assert.equal(subsRes.status, 200);
    assert.ok(subsRes.data.items.length >= 1);

    for (const sub of subsRes.data.items as Array<{ id: number }>) {
      const cancelRes = await apiJson(`/api/admin/billing/subscriptions/${sub.id}/cancel`, { method: 'PATCH' }, adminToken);
      assert.equal(cancelRes.status, 200);
    }

    const placeRow = dbMod.db.prepare('SELECT plan_type, is_promoted FROM places WHERE id = ?').get(owner1PlaceId) as {
      plan_type: string;
      is_promoted: number;
    };
    assert.equal(placeRow.plan_type, 'free');
    assert.equal(placeRow.is_promoted, 0);
  });
});
