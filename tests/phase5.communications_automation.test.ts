import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import express from 'express';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kojaqom-p5-test-'));
process.env.DB_PATH = path.join(tmpDir, 'test.db');
delete process.env.SMS_API_KEY;

const dbMod = await import('../server/db.ts');
const authMod = await import('../server/auth.ts');
const mwMod = await import('../server/middleware.ts');
const smsMod = await import('../server/sms.ts');
const whMod = await import('../server/webhooks.ts');
const autoMod = await import('../server/automation.ts');
const leadsMod = await import('../server/leads.ts');
const paymentsMod = await import('../server/payments.ts');
const { adminRouter } = await import('../server/routes/admin.ts');

let server: http.Server;
let baseUrl = '';
let adminToken = '';
let salesToken = '';
let salesUserId = 0;
let owner1Id = 0;
let place1Id = 0;

before(async () => {
  dbMod.initSchema();

  const mkUser = (name: string, email: string, phone: string, role: string, totp = 0) => {
    const info = dbMod.db.prepare(`
      INSERT INTO users (uuid, name, email, phone, mobile_verified, password_hash, role, is_active, totp_enabled)
      VALUES (?, ?, ?, ?, 1, ?, ?, 1, ?)
    `).run(crypto.randomUUID(), name, email, phone, authMod.hashPassword('TestPass!2026'), role, totp);
    const id = Number(info.lastInsertRowid);
    return { id, token: authMod.signAccessToken({ sub: id, role, jv: 1, scope: 'full' }) };
  };

  adminToken = mkUser('مدیر اصلی فاز۵', 'admin5@test.ir', '+989120000501', 'owner_admin', 1).token;
  const sales = mkUser('کارشناس فروش فاز۵', 'sales5@test.ir', '+989120000502', 'sales', 0);
  salesUserId = sales.id;
  salesToken = sales.token;

  const uOwn = mkUser('مالک فاز۵', 'owner5@test.ir', '+989120000510', 'owner', 0);
  const oInfo = dbMod.db.prepare(`
    INSERT INTO owners (uuid, user_id, name, brand_name, phone, email, verified, portal_active, is_blocked, status)
    VALUES (?, ?, 'مالک فاز۵', 'کافه نمونه فاز۵', '+989120000510', 'owner5@test.ir', 1, 1, 0, 'active')
  `).run(crypto.randomUUID(), uOwn.id);
  owner1Id = Number(oInfo.lastInsertRowid);

  const pInfo = dbMod.db.prepare(`
    INSERT INTO places (uuid, slug, title, place_type, owner_id, address, phone, plan_type, status, visibility_status, is_visible, publish_status)
    VALUES (?, 'cafe-p5-test', 'کافه نمونه فاز۵', 'business', ?, 'قم، صفائیه', '+982532905555', 'vip', 'publish', 'public', 1, 'published')
  `).run(crypto.randomUUID(), owner1Id);
  place1Id = Number(pInfo.lastInsertRowid);

  const app = express();
  app.use(express.json());
  app.use(mwMod.attachOptionalAuth);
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
  smsMod.setSmsProviderOverride(null);
  whMod.setWebhookDnsLookupOverride(null);
  await new Promise<void>((resolve) => server.close(() => resolve()));
  dbMod.db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('Phase 5 — SMS Queue, SSRF-Safe HMAC Webhooks, Automations, Tasks & Analytics', () => {
  it('enforces real-key SMS requirement, retries transient failures, and masks mobile numbers in sms_logs and queue', async () => {
    // 1) With no SMS_API_KEY configured, never fakes sent -> logs not_configured with masked mobile
    const rUnconf = await fetch(`${baseUrl}/api/admin/sms/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        phone: '09123456789',
        template_code: 'lead_welcome',
        variables: { owner_name: 'علی', business_name: 'کافه قم' },
        dispatch_now: true,
      }),
    });
    assert.equal(rUnconf.status, 201);
    const body1 = (await rUnconf.json()) as { queue_id: string; recipient_masked: string };
    assert.equal(body1.recipient_masked, '+98912***6789');

    const logRow1 = dbMod.db.prepare('SELECT recipient_masked, status FROM sms_logs WHERE queue_id = ?').get(body1.queue_id) as {
      recipient_masked: string;
      status: string;
    };
    assert.equal(logRow1.status, 'not_configured');
    assert.equal(logRow1.recipient_masked, '+98912***6789');

    // 2) With pluggable provider: attempt 1 fails transiently -> retry_pending; attempt 2 succeeds -> sent & redacted
    let attempts = 0;
    smsMod.setSmsProviderOverride({
      name: 'mock-test-provider',
      async sendOtp() {
        return { ok: true, provider: 'mock-test-provider' };
      },
      async sendText() {
        attempts++;
        if (attempts === 1) {
          return { ok: false, provider: 'mock-test-provider', code: 'NETWORK_ERROR', message: 'timeout' };
        }
        return { ok: true, provider: 'mock-test-provider', providerMessageId: 'msg-ok-2' };
      },
    });

    const enq = smsMod.enqueueSms({
      recipientPhone: '09129998877',
      customBody: 'پیام آزمایشی صف پیامک کجاقم',
    });
    assert.equal(enq.ok, true);
    if (!enq.ok) return;

    const p1 = await smsMod.processSmsQueue(10);
    assert.equal(p1.retried, 1);

    // Move next_attempt_at to past to trigger retry immediately
    dbMod.db.prepare(`UPDATE sms_queue SET next_attempt_at = datetime('now', '-1 minute') WHERE id = ?`).run(enq.queueId);
    const p2 = await smsMod.processSmsQueue(10);
    assert.equal(p2.sent, 1);

    const qRow = dbMod.db.prepare('SELECT status, recipient_e164, recipient_masked FROM sms_queue WHERE id = ?').get(enq.queueId) as {
      status: string;
      recipient_e164: string;
      recipient_masked: string;
    };
    assert.equal(qRow.status, 'sent');
    assert.equal(qRow.recipient_e164, '+98912***8877'); // Raw phone redacted after terminal delivery!
    assert.equal(qRow.recipient_masked, '+98912***8877');

    // Ensure raw number NEVER appears in sms_logs
    const rawHits = dbMod.db.prepare(`SELECT COUNT(*) AS c FROM sms_logs WHERE recipient_masked LIKE '%9998877%'`).get() as { c: number };
    assert.equal(rawHits.c, 0);
    smsMod.setSmsProviderOverride(null);
  });

  it('blocks non-HTTPS, private/loopback/metadata IPs, and DNS-rebinding SSRF attacks on outbound webhooks, and verifies HMAC signature', async () => {
    // Sales role forbidden from managing webhooks (403)
    const rSales = await fetch(`${baseUrl}/api/admin/webhooks`, {
      headers: { Authorization: `Bearer ${salesToken}` },
    });
    assert.equal(rSales.status, 403);

    // Direct URL SSRF & scheme rejection checks
    const badUrls = [
      'http://hooks.example.com/insecure',
      'https://localhost/hook',
      'https://127.0.0.1/hook',
      'https://169.254.169.254/latest/meta-data',
      'https://10.0.0.8/internal',
      'https://192.168.1.10/internal',
      'https://[::1]/hook',
      'https://[::ffff:127.0.0.1]/hook',
      'https://user:pass@hooks.example.com/hook',
    ];
    for (const u of badUrls) {
      const check = await whMod.validateOutboundWebhookUrl(u);
      assert.equal(check.ok, false, `Expected URL to be rejected: ${u}`);
    }

    // DNS resolves domain to private IP -> rejected at creation!
    whMod.setWebhookDnsLookupOverride(async (host) => {
      if (host === 'evil-internal.test') return [{ address: '169.254.169.254', family: 4 }];
      if (host === 'rebind.test') return [{ address: '93.184.216.34', family: 4 }];
      return [{ address: '93.184.216.34', family: 4 }];
    });

    const rEvil = await fetch(`${baseUrl}/api/admin/webhooks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        title: 'وب‌هوک مخرب داخلی',
        url: 'https://evil-internal.test/hook',
        subscribed_events: ['lead.created'],
      }),
    });
    assert.equal(rEvil.status, 400);

    // Valid public DNS webhook creation
    const secret = 'whsec_test_signing_key_123456';
    const rGood = await fetch(`${baseUrl}/api/admin/webhooks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        title: 'وب‌هوک معتبر حسابداری',
        url: 'https://rebind.test/crm-hook',
        secret,
        subscribed_events: ['lead.created'],
      }),
    });
    assert.equal(rGood.status, 201);
    const createdWh = (await rGood.json()) as { id: string };

    // Test 1: Valid delivery verifies HMAC-SHA256 signature & manual redirect mode
    const origFetch = globalThis.fetch;
    let capturedHeaders: Record<string, string> = {};
    let capturedBody = '';
    let capturedRedirect: string | undefined;

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (urlStr.startsWith('https://rebind.test/')) {
        capturedRedirect = init?.redirect;
        capturedHeaders = Object.fromEntries(new Headers(init?.headers).entries());
        capturedBody = String(init?.body || '');
        return new Response('{"received":true}', { status: 200 });
      }
      return origFetch(input, init);
    }) as typeof fetch;

    try {
      whMod.enqueueWebhookEvent('lead.created', { lead_id: 99, business_name: 'رستوران قم' }, createdWh.id);
      const deliv1 = await whMod.processWebhookDeliveries(10);
      assert.equal(deliv1.delivered, 1);
      assert.equal(capturedRedirect, 'manual');
      assert.equal(capturedHeaders['x-kojaqom-event'], 'lead.created');
      const ts = Number(capturedHeaders['x-kojaqom-timestamp']);
      const expectedSig = whMod.signWebhookPayload(secret, ts, capturedBody);
      assert.equal(capturedHeaders['x-kojaqom-signature'], expectedSig);

      // Test 2: DNS Rebinding right before send -> blocked_ssrf, ZERO outbound fetch!
      let fetchCalledOnRebind = false;
      whMod.setWebhookDnsLookupOverride(async () => [{ address: '127.0.0.1', family: 4 }]);
      globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
        const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (urlStr.startsWith('https://rebind.test/')) {
          fetchCalledOnRebind = true;
        }
        return origFetch(input, init);
      }) as typeof fetch;

      whMod.enqueueWebhookEvent('lead.created', { lead_id: 100 }, createdWh.id);
      const deliv2 = await whMod.processWebhookDeliveries(10);
      assert.equal(deliv2.blockedSsrf, 1);
      assert.equal(fetchCalledOnRebind, false);
    } finally {
      globalThis.fetch = origFetch;
      whMod.setWebhookDnsLookupOverride(null);
    }
  });

  it('executes automation rules on lead.created, 3-day plan expiry, and unanswered tickets with idempotent deduplication', async () => {
    // 1) Rule on lead.created -> auto-assign to salesUserId + create follow-up task + enqueue welcome SMS
    const rRule1 = await fetch(`${baseUrl}/api/admin/automations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: 'پاسخگویی سریع لید جدید',
        trigger_event: 'lead.created',
        conditions: { min_priority_score: 10 },
        actions: [
          { type: 'assign_lead', user_id: salesUserId },
          { type: 'create_task', title_template: 'تماس با {{business_name}}', due_in_hours: 12, priority: 'high', assign_to_user_id: salesUserId },
          { type: 'send_sms', template_code: 'lead_welcome' },
        ],
      }),
    });
    assert.equal(rRule1.status, 201);

    const createdLead = leadsMod.createLeadRecord(
      {
        business_name: 'شیرینی‌سرای اتوماسیون قم',
        owner_name: 'حسین رضایی',
        phone: '09127776655',
        source: 'form',
        address: 'قم، بلوار امین',
      },
      { userId: null, role: 'public', name: 'حسین رضایی', ip: '127.0.0.1' }
    );

    const leadRow = dbMod.db.prepare('SELECT assigned_to FROM leads WHERE id = ?').get(createdLead.id) as { assigned_to: number };
    assert.equal(leadRow.assigned_to, salesUserId);

    const taskRow = dbMod.db.prepare(`SELECT title, assigned_to FROM tasks WHERE entity_type = 'lead' AND entity_id = ?`).get(String(createdLead.id)) as {
      title: string;
      assigned_to: number;
    };
    assert.ok(taskRow);
    assert.equal(taskRow.title, 'تماس با شیرینی‌سرای اتوماسیون قم');
    assert.equal(taskRow.assigned_to, salesUserId);

    // 2) Rule on subscription.expiring (days_before_expiry = 3)
    const rRule2 = await fetch(`${baseUrl}/api/admin/automations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: 'یادآوری ۳ روز مانده به انقضا',
        trigger_event: 'subscription.expiring',
        conditions: { days_before_expiry: 3 },
        actions: [
          { type: 'create_task', title_template: 'تمدید پلن {{place_title}} ({{days_left}} روز)', due_in_hours: 24, priority: 'urgent' },
          { type: 'send_sms', template_code: 'plan_expiring_soon' },
        ],
      }),
    });
    assert.equal(rRule2.status, 201);

    const plans = paymentsMod.listPlansWithFeatures(true);
    const vipPlan = plans.find((p) => p.code === 'physical_vip')!;
    const subId = crypto.randomUUID();
    const inThreeDays = new Date(Date.now() + 2.6 * 86400 * 1000).toISOString();
    dbMod.db.prepare(`
      INSERT INTO subscriptions (uuid, owner_id, place_id, plan_id, starts_at, ends_at, status)
      VALUES (?, ?, ?, ?, datetime('now', '-27 days'), ?, 'active')
    `).run(subId, owner1Id, place1Id, vipPlan.id, inThreeDays);

    // 3) Rule on ticket.unanswered (unanswered_hours = 2)
    const rRule3 = await fetch(`${baseUrl}/api/admin/automations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: 'هشدار تیکت بی‌پاسخ بالای ۲ ساعت',
        trigger_event: 'ticket.unanswered',
        conditions: { unanswered_hours: 2 },
        actions: [{ type: 'create_task', title_template: 'رسیدگی فوری به تیکت #{{ticket_id}}', due_in_hours: 2, priority: 'urgent' }],
      }),
    });
    assert.equal(rRule3.status, 201);

    const tkInfo = dbMod.db.prepare(`
      INSERT INTO tickets (uuid, owner_id, place_id, subject, category, priority, status, created_at)
      VALUES (?, ?, ?, 'تیکت بی‌پاسخ تستی', 'support', 'normal', 'open', datetime('now', '-5 hours'))
    `).run(crypto.randomUUID(), owner1Id, place1Id);
    const unansweredTkId = Number(tkInfo.lastInsertRowid);

    // Run cycle twice -> fires once and deduplicates on second run!
    const cycle1 = await autoMod.runScheduledAutomationCycle();
    assert.ok(cycle1.expiringMatches >= 1);
    assert.ok(cycle1.unansweredTicketMatches >= 1);

    const tasksBefore = (dbMod.db.prepare('SELECT COUNT(*) AS c FROM tasks').get() as { c: number }).c;
    const cycle2 = await autoMod.runScheduledAutomationCycle();
    assert.equal(cycle2.expiringMatches, 0);
    assert.equal(cycle2.unansweredTicketMatches, 0);
    const tasksAfter = (dbMod.db.prepare('SELECT COUNT(*) AS c FROM tasks').get() as { c: number }).c;
    assert.equal(tasksAfter, tasksBefore);

    // Verify unanswered ticket task was created
    const tkTask = dbMod.db.prepare(`SELECT title FROM tasks WHERE entity_type = 'ticket' AND entity_id = ?`).get(String(unansweredTkId)) as {
      title: string;
    };
    assert.ok(tkTask);
    assert.ok(tkTask.title.includes(String(unansweredTkId)));
  });

  it('manages follow-up tasks CRUD and computes accurate analytics reports + formula-safe CSV export', async () => {
    // Create & complete a task via API
    const rCreateTask = await fetch(`${baseUrl}/api/admin/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${salesToken}` },
      body: JSON.stringify({
        title: 'پیگیری قرارداد سالانه',
        entity_type: 'place',
        entity_id: String(place1Id),
        due_at: new Date(Date.now() + 3600 * 1000).toISOString(),
        priority: 'high',
      }),
    });
    assert.equal(rCreateTask.status, 201);
    const { id: taskId } = (await rCreateTask.json()) as { id: string };

    const rDone = await fetch(`${baseUrl}/api/admin/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${salesToken}` },
      body: JSON.stringify({ status: 'done' }),
    });
    assert.equal(rDone.status, 200);

    // Seed a paid transaction & a replied ticket for analytics verification
    const plans = paymentsMod.listPlansWithFeatures(true);
    const vipPlan = plans.find((p) => p.code === 'physical_vip')!;
    dbMod.db.prepare(`
      INSERT INTO transactions (id, invoice_number, owner_id, place_id, plan_id, amount_toman, gateway, callback_token_hash, status, ref_id, paid_at)
      VALUES (?, 'INV-TEST-P5', ?, ?, ?, ?, 'zarinpal', 'hash-p5-test', 'paid', 'REF-P5-999', datetime('now'))
    `).run(crypto.randomUUID(), owner1Id, place1Id, vipPlan.id, vipPlan.price_toman);

    const tk2 = dbMod.db.prepare(`
      INSERT INTO tickets (uuid, owner_id, place_id, subject, category, priority, status, created_at)
      VALUES (?, ?, ?, 'سوال مالی', 'billing', 'normal', 'answered', datetime('now', '-30 minutes'))
    `).run(crypto.randomUUID(), owner1Id, place1Id);
    dbMod.db.prepare(`
      INSERT INTO ticket_messages (ticket_id, sender_user_id, sender_role, sender_name, body, created_at)
      VALUES (?, ?, 'admin', 'مدیر اصلی فاز۵', 'پاسخ داده شد.', datetime('now', '-10 minutes'))
    `).run(Number(tk2.lastInsertRowid), salesUserId);

    const today = new Date().toISOString().slice(0, 10);
    const from = new Date(Date.now() - 7 * 86400 * 1000).toISOString().slice(0, 10);

    const rAnalytics = await fetch(`${baseUrl}/api/admin/analytics/reports?from=${from}&to=${today}`, {
      headers: { Authorization: `Bearer ${salesToken}` },
    });
    assert.equal(rAnalytics.status, 200);
    const report = (await rAnalytics.json()) as {
      conversion: { total_leads: number };
      revenue: { paid_count: number; total_toman: number };
      support_sla: { tickets_with_reply: number; avg_first_response_minutes: number };
      expiring_plans: Array<{ place_title: string }>;
      staff_performance: Array<{ id: number; tasks_done: number; ticket_replies: number }>;
    };

    assert.ok(report.conversion.total_leads >= 1);
    assert.equal(report.revenue.paid_count, 1);
    assert.equal(report.revenue.total_toman, vipPlan.price_toman);
    assert.ok(report.support_sla.tickets_with_reply >= 1);
    assert.ok(report.support_sla.avg_first_response_minutes >= 15 && report.support_sla.avg_first_response_minutes <= 25);
    assert.ok(report.expiring_plans.some((e) => e.place_title === 'کافه نمونه فاز۵'));

    const salesPerf = report.staff_performance.find((s) => s.id === salesUserId);
    assert.ok(salesPerf);
    assert.ok(salesPerf.tasks_done >= 1);
    assert.ok(salesPerf.ticket_replies >= 1);

    // Export CSV check
    const rCsv = await fetch(`${baseUrl}/api/admin/analytics/export?section=staff&from=${from}&to=${today}`, {
      headers: { Authorization: `Bearer ${salesToken}` },
    });
    assert.equal(rCsv.status, 200);
    assert.ok((rCsv.headers.get('content-type') || '').includes('text/csv'));
    const csvBuf = Buffer.from(await rCsv.arrayBuffer());
    assert.equal(csvBuf[0], 0xef);
    assert.equal(csvBuf[1], 0xbb);
    assert.equal(csvBuf[2], 0xbf);
    const csvText = csvBuf.subarray(3).toString('utf8');
    assert.ok(csvText.includes('کارشناس فروش فاز۵'));
  });
});
