import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import express from 'express';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kojaqom-p4-test-'));
const privateStorageDir = path.join(tmpDir, 'private-attachments');
process.env.DB_PATH = path.join(tmpDir, 'test.db');
process.env.PRIVATE_STORAGE_DIR = privateStorageDir;

const dbMod = await import('../server/db.ts');
const authMod = await import('../server/auth.ts');
const mwMod = await import('../server/middleware.ts');
const { portalRouter } = await import('../server/routes/portal.ts');
const { adminRouter } = await import('../server/routes/admin.ts');
const { publicRouter } = await import('../server/routes/public.ts');
const { attachmentDownloadRouter } = await import('../server/routes/crmPhase4.ts');

let server: http.Server;
let baseUrl = '';

let adminToken = '';
let supportToken = '';
let supportUserId = 0;
let editorToken = '';
let salesToken = '';
let owner1Token = '';
let owner2Token = '';
let citizenToken = '';
let citizenUserId = 0;
let owner1PlaceId = 0;

// Valid 32x32 PNG binary header + chunks (passes strict magic-byte & >=10x10 dimension validation)
const VALID_PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000020000000200806000000737a7af40000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);
// Minimal valid PDF header bytes
const VALID_PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n', 'utf8');

before(async () => {
  dbMod.initSchema();

  const mkUser = (name: string, email: string, phone: string, role: string, totp = 0) => {
    const info = dbMod.db.prepare(`
      INSERT INTO users (uuid, name, email, phone, mobile_verified, password_hash, role, is_active, totp_enabled)
      VALUES (?, ?, ?, ?, 1, ?, ?, 1, ?)
    `).run(crypto.randomUUID(), name, email, phone, authMod.hashPassword('TestPass!2026'), role, totp);
    const id = Number(info.lastInsertRowid);
    const token = authMod.signAccessToken({ sub: id, role, jv: 1, scope: 'full' });
    return { id, token };
  };

  adminToken = mkUser('مدیر اصلی تست', 'admin4@test.ir', '+989120000401', 'owner_admin', 1).token;
  const sup = mkUser('پشتیبان تست', 'support4@test.ir', '+989120000402', 'support', 0);
  supportUserId = sup.id;
  supportToken = sup.token;
  editorToken = mkUser('سردبیر تست', 'editor4@test.ir', '+989120000403', 'editor', 0).token;
  salesToken = mkUser('فروش تست', 'sales4@test.ir', '+989120000404', 'sales', 0).token;

  const cit = mkUser('شهروند تست', 'citizen4@test.ir', '+989120000405', 'user', 0);
  citizenUserId = cit.id;
  citizenToken = cit.token;

  const u1 = mkUser('مالک یک', 'owner1-p4@test.ir', '+989120000411', 'owner', 0);
  owner1Token = u1.token;
  const o1Info = dbMod.db.prepare(`
    INSERT INTO owners (uuid, user_id, name, brand_name, phone, email, verified, portal_active, is_blocked, status)
    VALUES (?, ?, 'مالک یک', 'رستوران نمونه قم', '+989120000411', 'owner1-p4@test.ir', 1, 1, 0, 'active')
  `).run(crypto.randomUUID(), u1.id);
  const owner1Id = Number(o1Info.lastInsertRowid);

  const p1Info = dbMod.db.prepare(`
    INSERT INTO places (uuid, slug, title, place_type, owner_id, address, phone, plan_type, status, visibility_status, is_visible, publish_status)
    VALUES (?, 'sample-rest-p4', 'رستوران نمونه قم', 'business', ?, 'قم بلوار الغدیر', '+982532904444', 'vip', 'publish', 'public', 1, 'published')
  `).run(crypto.randomUUID(), owner1Id);
  owner1PlaceId = Number(p1Info.lastInsertRowid);

  const u2 = mkUser('مالک دو', 'owner2-p4@test.ir', '+989120000412', 'owner', 0);
  owner2Token = u2.token;
  dbMod.db.prepare(`
    INSERT INTO owners (uuid, user_id, name, brand_name, phone, email, verified, portal_active, is_blocked, status)
    VALUES (?, ?, 'مالک دو', 'کافه دیگر قم', '+989120000412', 'owner2-p4@test.ir', 1, 1, 0, 'active')
  `).run(crypto.randomUUID(), u2.id);

  const app = express();
  app.use(express.json({ limit: '12mb' }));
  app.use(mwMod.attachOptionalAuth);
  app.use('/api/attachments', attachmentDownloadRouter);
  app.use('/api/portal', portalRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', publicRouter);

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
  await new Promise<void>((resolve) => server.close(() => resolve()));
  dbMod.db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('Phase 4 — Support Tickets, Secure Private Attachments, Violation Reports, Reviews, Offers & Editorial CMS', () => {
  let ticketId = 0;
  let ownerAttachmentId = '';
  let staffAttachmentId = '';

  it('rejects spoofed/malicious attachment payloads (magic-byte check) and >5MB files with 400 and writes nothing to disk', async () => {
    // 1) Spoofed .pdf containing HTML/XSS script
    const fakePdf = Buffer.from('<script>alert(1)</script><html>not a pdf</html>', 'utf8').toString('base64');
    const r1 = await fetch(`${baseUrl}/api/portal/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner1Token}` },
      body: JSON.stringify({
        subject: 'تست فایل جعلی',
        category: 'support',
        place_id: owner1PlaceId,
        body: 'تلاش برای آپلود فایل با پسوند جعلی',
        attachments: [{ filename: 'invoice.pdf', data_base64: fakePdf }],
      }),
    });
    assert.equal(r1.status, 400);

    // 2) Spoofed .jpg containing plain text
    const fakeJpg = Buffer.from('PLAIN_TEXT_NOT_A_JPEG_IMAGE', 'utf8').toString('base64');
    const r2 = await fetch(`${baseUrl}/api/portal/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner1Token}` },
      body: JSON.stringify({
        subject: 'تست تصویر جعلی',
        category: 'support',
        place_id: owner1PlaceId,
        body: 'فایل متنی با نام عکس',
        attachments: [{ filename: 'photo.jpg', data_url: `data:image/jpeg;base64,${fakeJpg}` }],
      }),
    });
    assert.equal(r2.status, 400);

    // 3) Oversized valid-header PNG (> 5 MB)
    const oversized = Buffer.concat([VALID_PNG_BYTES, Buffer.alloc(5 * 1024 * 1024 + 256, 0)]);
    const r3 = await fetch(`${baseUrl}/api/portal/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner1Token}` },
      body: JSON.stringify({
        subject: 'تست فایل حجیم',
        category: 'support',
        place_id: owner1PlaceId,
        body: 'بیش از پنج مگابایت',
        attachments: [{ filename: 'huge.png', data_base64: oversized.toString('base64') }],
      }),
    });
    assert.equal(r3.status, 400);

    // Ensure no leaked attachment files exist in private storage
    const files = fs.existsSync(privateStorageDir) ? fs.readdirSync(privateStorageDir) : [];
    assert.equal(files.length, 0);
  });

  it('stores valid PNG outside webroot with random filename and enforces strict RBAC + IDOR protection on download', async () => {
    const rCreate = await fetch(`${baseUrl}/api/portal/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner1Token}` },
      body: JSON.stringify({
        subject: 'درخواست بررسی مدرک صنفی',
        category: 'support',
        place_id: owner1PlaceId,
        body: 'تصویر مجوز پیوست شده است.',
        attachments: [
          {
            filename: 'my-license.png',
            data_url: `data:image/png;base64,${VALID_PNG_BYTES.toString('base64')}`,
          },
        ],
      }),
    });
    assert.equal(rCreate.status, 201);
    const created = (await rCreate.json()) as { ticket_id: number; attachments: Array<{ id: string; original_name: string }> };
    ticketId = created.ticket_id;
    assert.ok(ticketId > 0);
    assert.equal(created.attachments.length, 1);
    ownerAttachmentId = created.attachments[0].id;

    // Verify stored outside /public with randomized filename
    const attRow = dbMod.db.prepare('SELECT stored_name, original_name, mime_type FROM attachments WHERE id = ?').get(ownerAttachmentId) as {
      stored_name: string;
      original_name: string;
      mime_type: string;
    };
    assert.ok(attRow);
    assert.notEqual(attRow.stored_name, 'my-license.png');
    assert.equal(attRow.mime_type, 'image/png');
    assert.ok(fs.existsSync(path.join(privateStorageDir, attRow.stored_name)));
    assert.ok(!privateStorageDir.includes(`${path.sep}public`));

    // Unauthenticated download -> 401
    const dlUnauth = await fetch(`${baseUrl}/api/attachments/${ownerAttachmentId}`);
    assert.equal(dlUnauth.status, 401);

    // Owner 2 (IDOR attempt) -> 404
    const dlOtherOwner = await fetch(`${baseUrl}/api/attachments/${ownerAttachmentId}`, {
      headers: { Authorization: `Bearer ${owner2Token}` },
    });
    assert.equal(dlOtherOwner.status, 404);

    // Citizen (unauthorized) -> 404
    const dlCitizen = await fetch(`${baseUrl}/api/attachments/${ownerAttachmentId}`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    assert.equal(dlCitizen.status, 404);

    // Owner 1 (legitimate owner) -> 200 with security headers + exact bytes
    const dlOwner1 = await fetch(`${baseUrl}/api/attachments/${ownerAttachmentId}`, {
      headers: { Authorization: `Bearer ${owner1Token}` },
    });
    assert.equal(dlOwner1.status, 200);
    assert.equal(dlOwner1.headers.get('x-content-type-options'), 'nosniff');
    assert.ok((dlOwner1.headers.get('content-disposition') || '').includes('attachment'));
    assert.ok((dlOwner1.headers.get('content-security-policy') || '').includes('sandbox'));
    const bodyBuf = Buffer.from(await dlOwner1.arrayBuffer());
    assert.deepEqual(bodyBuf, VALID_PNG_BYTES);

    // Support staff -> 200
    const dlSupport = await fetch(`${baseUrl}/api/attachments/${ownerAttachmentId}`, {
      headers: { Authorization: `Bearer ${supportToken}` },
    });
    assert.equal(dlSupport.status, 200);
  });

  it('assigns ticket to support staff, updates priority/status, and replies with PDF attachment visible to owner', async () => {
    // Assign & elevate priority
    const rPatch = await fetch(`${baseUrl}/api/admin/support/tickets/${ticketId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${supportToken}` },
      body: JSON.stringify({ status: 'in_progress', priority: 'urgent', assigned_to: supportUserId }),
    });
    assert.equal(rPatch.status, 200);

    // Reply with PDF attachment
    const rReply = await fetch(`${baseUrl}/api/admin/support/tickets/${ticketId}/reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${supportToken}` },
      body: JSON.stringify({
        body: 'مدرک شما بررسی و تاییدنامه PDF ارسال شد.',
        status: 'answered',
        attachments: [{ filename: 'approval.pdf', data_base64: VALID_PDF_BYTES.toString('base64') }],
      }),
    });
    assert.equal(rReply.status, 201);
    const replyJson = (await rReply.json()) as { attachments: Array<{ id: string; mime_type: string }> };
    assert.equal(replyJson.attachments.length, 1);
    assert.equal(replyJson.attachments[0].mime_type, 'application/pdf');
    staffAttachmentId = replyJson.attachments[0].id;

    // Verify Owner 1 sees both attachments on dashboard and can download staff PDF
    const rDash = await fetch(`${baseUrl}/api/portal/dashboard`, {
      headers: { Authorization: `Bearer ${owner1Token}` },
    });
    assert.equal(rDash.status, 200);
    const dash = (await rDash.json()) as {
      tickets: Array<{ id: number; status: string; messages: Array<{ attachments: Array<{ id: string }> }> }>;
    };
    const tk = dash.tickets.find((t) => t.id === ticketId);
    assert.ok(tk);
    assert.equal(tk.status, 'answered');
    assert.ok(tk.messages.some((m) => m.attachments.some((a) => a.id === staffAttachmentId)));

    const dlPdf = await fetch(`${baseUrl}/api/attachments/${staffAttachmentId}`, {
      headers: { Authorization: `Bearer ${owner1Token}` },
    });
    assert.equal(dlPdf.status, 200);
    assert.equal(dlPdf.headers.get('content-type'), 'application/pdf');
  });

  it('handles structured violation reports with RBAC and atomic target enforcement (reject review + temp-hide place)', async () => {
    // Seed an approved review on owner1PlaceId
    const revInfo = dbMod.db.prepare(`
      INSERT INTO reviews (uuid, place_id, user_id, author_name, rating, body, status)
      VALUES (?, ?, ?, 'کاربر تست', 2, 'دیدگاه شامل محتوای نامناسب تستی', 'approved')
    `).run(crypto.randomUUID(), owner1PlaceId, citizenUserId);
    const reviewId = Number(revInfo.lastInsertRowid);
    dbMod.recomputePlaceRating(owner1PlaceId);

    // Citizen reports the review
    const rRep1 = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${citizenToken}` },
      body: JSON.stringify({
        target_type: 'review',
        target_id: reviewId,
        reason_code: 'abusive_content',
        reason_details: 'الفاظ نامناسب در دیدگاه ثبت شده است.',
      }),
    });
    assert.equal(rRep1.status, 201);
    const rep1 = (await rRep1.json()) as { id: number };

    // Sales role MUST NOT access violation reports (403)
    const rSales = await fetch(`${baseUrl}/api/admin/reports`, {
      headers: { Authorization: `Bearer ${salesToken}` },
    });
    assert.equal(rSales.status, 403);

    // Support decides reject_review -> review rejected atomically
    const rDec1 = await fetch(`${baseUrl}/api/admin/reports/${rep1.id}/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${supportToken}` },
      body: JSON.stringify({
        status: 'resolved',
        decision: 'reject_review',
        decision_note: 'به دلیل نقض قوانین انتشار دیدگاه حذف شد.',
      }),
    });
    assert.equal(rDec1.status, 200);

    const revAfter = dbMod.db.prepare('SELECT status, moderated_by FROM reviews WHERE id = ?').get(reviewId) as {
      status: string;
      moderated_by: number;
    };
    assert.equal(revAfter.status, 'rejected');
    assert.equal(revAfter.moderated_by, supportUserId);

    // Citizen reports the place; support decides temp_hide_place -> place hidden atomically
    const rRep2 = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${citizenToken}` },
      body: JSON.stringify({
        target_type: 'place',
        target_id: owner1PlaceId,
        reason_code: 'wrong_info',
        reason_details: 'نشانی درج‌شده با محل واقعی مغایرت دارد.',
      }),
    });
    assert.equal(rRep2.status, 201);
    const rep2 = (await rRep2.json()) as { id: number };

    const rDec2 = await fetch(`${baseUrl}/api/admin/reports/${rep2.id}/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${supportToken}` },
      body: JSON.stringify({
        status: 'resolved',
        decision: 'temp_hide_place',
        decision_note: 'تا اصلاح نشانی مخفی شد.',
      }),
    });
    assert.equal(rDec2.status, 200);

    const placeAfter = dbMod.db.prepare('SELECT visibility_status, is_visible FROM places WHERE id = ?').get(owner1PlaceId) as {
      visibility_status: string;
      is_visible: number;
    };
    assert.equal(placeAfter.visibility_status, 'temp_hidden');
    assert.equal(placeAfter.is_visible, 0);

    // Restore place to public for subsequent offers test
    dbMod.db.prepare(`UPDATE places SET visibility_status = 'public', is_visible = 1, publish_status = 'published' WHERE id = ?`).run(owner1PlaceId);
  });

  it('moderates pending reviews and recomputes place rating average', async () => {
    const revInfo = dbMod.db.prepare(`
      INSERT INTO reviews (uuid, place_id, user_id, author_name, rating, body, status)
      VALUES (?, ?, ?, 'مشتری راضی', 5, 'کیفیت غذا و برخورد پرسنل عالی بود.', 'pending')
    `).run(crypto.randomUUID(), owner1PlaceId, citizenUserId);
    const revId = Number(revInfo.lastInsertRowid);

    const rMod = await fetch(`${baseUrl}/api/admin/moderation/reviews/${revId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${editorToken}` },
      body: JSON.stringify({ status: 'approved', moderation_note: 'تایید سردبیر' }),
    });
    assert.equal(rMod.status, 200);

    const pl = dbMod.db.prepare('SELECT rating, reviews_count FROM places WHERE id = ?').get(owner1PlaceId) as {
      rating: number;
      reviews_count: number;
    };
    assert.equal(pl.reviews_count, 1);
    assert.equal(pl.rating, 5);
  });

  it('enforces starts_at / ends_at active date window and status on public offers', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const nextWeek = new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10);
    const nextMonth = new Date(Date.now() + 30 * 86400 * 1000).toISOString().slice(0, 10);

    // 1) Active offer within [today, nextWeek]
    const rActive = await fetch(`${baseUrl}/api/admin/offers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        place_id: owner1PlaceId,
        title: 'تخفیف فعال امروز',
        discount_label: '۲۰٪ تخفیف',
        coupon_code: 'QOM20',
        starts_at: today,
        ends_at: nextWeek,
        status: 'active',
      }),
    });
    assert.equal(rActive.status, 201);
    const activeOffer = (await rActive.json()) as { id: number };

    // 2) Future scheduled offer (starts nextWeek -> MUST NOT appear publicly yet)
    const rFuture = await fetch(`${baseUrl}/api/admin/offers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        place_id: owner1PlaceId,
        title: 'تخفیف زمان‌بندی‌شده آینده',
        discount_label: '۳۰٪ تخفیف',
        coupon_code: 'FUTURE30',
        starts_at: nextWeek,
        ends_at: nextMonth,
        status: 'active',
      }),
    });
    assert.equal(rFuture.status, 201);

    const pub1 = (await (await fetch(`${baseUrl}/api/offers`)).json()) as { items: Array<{ title: string }> };
    assert.ok(pub1.items.some((o) => o.title === 'تخفیف فعال امروز'));
    assert.ok(!pub1.items.some((o) => o.title === 'تخفیف زمان‌بندی‌شده آینده'));

    // Pause active offer -> disappears from public listing
    const rPause = await fetch(`${baseUrl}/api/admin/offers/${activeOffer.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'paused' }),
    });
    assert.equal(rPause.status, 200);

    const pub2 = (await (await fetch(`${baseUrl}/api/offers`)).json()) as { items: Array<{ title: string }> };
    assert.ok(!pub2.items.some((o) => o.title === 'تخفیف فعال امروز'));
  });

  it('enforces content.manage RBAC on Editorial CMS and hides draft articles, events & collections from public routes', async () => {
    // Sales role forbidden on editorial CMS
    const rSales = await fetch(`${baseUrl}/api/admin/editorial/articles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${salesToken}` },
      body: JSON.stringify({
        title: 'مقاله غیرمجاز فروش',
        body: 'متن آزمایشی برای بررسی رد دسترسی فروش.',
        status: 'published',
      }),
    });
    assert.equal(rSales.status, 403);

    // Editor creates 1 draft + 1 published article linked to owner1PlaceId
    const rArtDraft = await fetch(`${baseUrl}/api/admin/editorial/articles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${editorToken}` },
      body: JSON.stringify({
        title: 'مقاله پیش‌نویس مخفی',
        body: 'این مقاله هنوز در حالت پیش‌نویس است و نباید در سایت دیده شود.',
        related_place_id: owner1PlaceId,
        status: 'draft',
      }),
    });
    assert.equal(rArtDraft.status, 201);

    const rArtPub = await fetch(`${baseUrl}/api/admin/editorial/articles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${editorToken}` },
      body: JSON.stringify({
        title: 'راهنمای بهترین رستوران‌های قم',
        body: 'متن کامل راهنمای منتشرشده برای بازدیدکنندگان شهر قم.',
        related_place_id: owner1PlaceId,
        status: 'published',
      }),
    });
    assert.equal(rArtPub.status, 201);

    // Editor creates draft & published event
    const nextWeek = new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10);
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/editorial/events`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${editorToken}` },
          body: JSON.stringify({
            title: 'رویداد پیش‌نویس مخفی',
            event_date: nextWeek,
            location: 'قم، سالن همایش',
            publish_status: 'draft',
            related_place_id: owner1PlaceId,
          }),
        })
      ).status,
      201
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/editorial/events`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${editorToken}` },
          body: JSON.stringify({
            title: 'جشنواره غذای محلی قم',
            event_date: nextWeek,
            location: 'قم، بلوار الغدیر',
            publish_status: 'published',
            related_place_id: owner1PlaceId,
          }),
        })
      ).status,
      201
    );

    // Editor creates draft & published collection linked to owner1PlaceId
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/editorial/collections`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${editorToken}` },
          body: JSON.stringify({
            title: 'مجموعه پیش‌نویس مخفی',
            place_ids: [owner1PlaceId],
            status: 'draft',
          }),
        })
      ).status,
      201
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/editorial/collections`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${editorToken}` },
          body: JSON.stringify({
            title: 'منتخب شام خانوادگی قم',
            subtitle: 'پیشنهاد سردبیر کجاقم',
            place_ids: [owner1PlaceId],
            status: 'published',
          }),
        })
      ).status,
      201
    );

    // Public endpoints ONLY return published items
    const pubArticles = (await (await fetch(`${baseUrl}/api/articles`)).json()) as { items: Array<{ title: string }> };
    assert.ok(pubArticles.items.some((a) => a.title === 'راهنمای بهترین رستوران‌های قم'));
    assert.ok(!pubArticles.items.some((a) => a.title === 'مقاله پیش‌نویس مخفی'));

    const pubEvents = (await (await fetch(`${baseUrl}/api/events`)).json()) as { items: Array<{ title: string }> };
    assert.ok(pubEvents.items.some((e) => e.title === 'جشنواره غذای محلی قم'));
    assert.ok(!pubEvents.items.some((e) => e.title === 'رویداد پیش‌نویس مخفی'));

    const pubCollections = (await (await fetch(`${baseUrl}/api/collections`)).json()) as {
      items: Array<{ title: string; places?: Array<{ id: number }> }>;
    };
    const foundCol = pubCollections.items.find((c) => c.title === 'منتخب شام خانوادگی قم');
    assert.ok(foundCol);
    assert.ok(!pubCollections.items.some((c) => c.title === 'مجموعه پیش‌نویس مخفی'));
  });
});
