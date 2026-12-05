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
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kq-stage2-data-'));
process.env.JWT_SECRET = 'stage2-test-jwt-secret-key-at-least-32-chars-long';
process.env.SECRETS_MASTER_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const dbMod = await import('../server/db.ts');
const authMod = await import('../server/auth.ts');
const mwMod = await import('../server/middleware.ts');
const { adminRouter } = await import('../server/routes/admin.ts');
const { publicKnowledgeRouter } = await import('../server/routes/knowledge.ts');

let server: http.Server;
let baseUrl = '';
let researcherToken = '';
let translatorToken = '';
let contentManagerToken = '';
let mediaEditorToken = '';
let religiousKindId = 0;
let firstSourceId = 0;
let firstPersonId = 0;
const createdMediaFiles: string[] = [];

/**
 * Builds a minimal valid JPEG containing APP0 (JFIF), APP1 (EXIF/GPS payload),
 * COM (comment payload), SOS scan data, and EOI marker.
 */
function buildJpegWithExifAndGps(secretExifText: string, secretCommentText: string): Buffer {
  const soi = Buffer.from([0xff, 0xd8]);

  // APP0 JFIF segment
  const jfifPayload = Buffer.from('JFIF\0\x01\x01\x00\x00\x01\x00\x01\x00\x00', 'binary');
  const app0 = Buffer.alloc(4 + jfifPayload.length);
  app0[0] = 0xff;
  app0[1] = 0xe0;
  app0.writeUInt16BE(jfifPayload.length + 2, 2);
  jfifPayload.copy(app0, 4);

  // APP1 EXIF/GPS segment
  const exifPayload = Buffer.from(`Exif\0\0${secretExifText}`, 'utf8');
  const app1 = Buffer.alloc(4 + exifPayload.length);
  app1[0] = 0xff;
  app1[1] = 0xe1;
  app1.writeUInt16BE(exifPayload.length + 2, 2);
  exifPayload.copy(app1, 4);

  // COM segment
  const comPayload = Buffer.from(secretCommentText, 'utf8');
  const com = Buffer.alloc(4 + comPayload.length);
  com[0] = 0xff;
  com[1] = 0xfe;
  com.writeUInt16BE(comPayload.length + 2, 2);
  comPayload.copy(com, 4);

  // SOS + dummy entropy bytes + EOI
  const sosAndEoi = Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x11, 0x22, 0x33, 0xff, 0xd9]);

  return Buffer.concat([soi, app0, app1, com, sosAndEoi]);
}

describe('Stage 2 — Knowledge Layer: Editorial Workflow, Checklist, Revisions, Verification, Translations & EXIF Stripping', () => {
  before(async () => {
    dbMod.initSchema();

    dbMod.db.prepare(`INSERT OR IGNORE INTO categories (slug, name, sort_order) VALUES ('shrines-s2', 'اماکن مذهبی', 1)`).run();
    dbMod.db
      .prepare(`INSERT OR IGNORE INTO neighborhoods (slug, name, lat, lng) VALUES ('astaneh-s2', 'میدان آستانه', 34.6416, 50.8789)`)
      .run();

    const relKind = dbMod.db.prepare(`SELECT id FROM place_kinds WHERE code = 'religious'`).get() as { id: number };
    religiousKindId = relKind.id;

    const src = dbMod.db.prepare('SELECT id FROM sources ORDER BY id ASC LIMIT 1').get() as { id: number };
    firstSourceId = src.id;

    const person = dbMod.db.prepare('SELECT id FROM persons ORDER BY id ASC LIMIT 1').get() as { id: number };
    firstPersonId = person.id;

    const mkStaffToken = (name: string, email: string, role: string, totpEnabled: number) => {
      const info = dbMod.db
        .prepare(`INSERT INTO users (uuid, name, email, password_hash, role, is_active, totp_enabled) VALUES (?, ?, ?, ?, ?, 1, ?)`)
        .run(crypto.randomUUID(), name, email, authMod.hashPassword('Stage2Pass123!'), role, totpEnabled);
      const u = authMod.getUserById(Number(info.lastInsertRowid))!;
      return authMod.signAccessToken({ sub: u.id, role: u.role, jv: u.jwt_version, scope: 'full' });
    };

    researcherToken = mkStaffToken('پژوهشگر تحریریه', 'researcher.s2@kojaqom.ir', 'researcher', 0);
    translatorToken = mkStaffToken('مترجم عربی/انگلیسی', 'translator.s2@kojaqom.ir', 'translator', 0);
    contentManagerToken = mkStaffToken('سردبیر دانش', 'cm.s2@kojaqom.ir', 'content_manager', 1);
    mediaEditorToken = mkStaffToken('ویراستار رسانه', 'media.s2@kojaqom.ir', 'media_editor', 0);

    const app = express();
    app.use(cookieParser());
    app.use(express.json({ limit: '12mb' }));
    app.use(mwMod.attachOptionalAuth);
    app.use('/api/admin', adminRouter);
    app.use('/api', publicKnowledgeRouter);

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
    for (const f of createdMediaFiles) {
      if (fs.existsSync(f)) {
        fs.unlinkSync(f);
      }
    }
    fs.rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
  });

  it('enforces editorial workflow state machine, RBAC publish guard, and strict publish checklist before publishing', async () => {
    // 1. Researcher creates a new religious knowledge place (starts in draft)
    const createRes = await fetch(`${baseUrl}/api/admin/knowledge/places`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${researcherToken}` },
      body: JSON.stringify({
        slug: 'masjed-emam-hasan-askari-s2',
        title: 'مسجد امام حسن عسکری (ع)',
        excerpt: 'از کهن‌ترین مساجد تاریخی و مذهبی شهر قم در جوار حرم مطهر.',
        description:
          'مسجد امام حسن عسکری (ع) یکی از قدیمی‌ترین مساجد تاریخی و مذهبی شهر قم است که بنای اولیه آن به سده سوم هجری قمری بازمی‌گردد و دارای شبستان‌های متعدد است.',
        kind_id: religiousKindId,
        address: 'قم، خیابان آیت‌الله طالقانی (آذر)، جوار حرم مطهر',
        lat: 34.6431,
        lng: 50.8802,
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as { id: number; editorial_status: string; checklist: { canPublish: boolean } };
    assert.equal(created.editorial_status, 'draft');
    assert.equal(created.checklist.canPublish, false);
    const placeId = created.id;

    // Draft place MUST NOT be visible publicly (404)
    const draftPubRes = await fetch(`${baseUrl}/api/knowledge/places/masjed-emam-hasan-askari-s2`);
    assert.equal(draftPubRes.status, 404);

    // 2. Illegal direct jump draft -> published:
    //    - researcher gets 403 PUBLISH_PERMISSION_REQUIRED
    const rJump = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${researcherToken}` },
      body: JSON.stringify({ to_status: 'published' }),
    });
    assert.equal(rJump.status, 403);
    assert.equal(((await rJump.json()) as { code?: string }).code, 'PUBLISH_PERMISSION_REQUIRED');

    //    - content_manager gets 409 INVALID_EDITORIAL_TRANSITION (cannot skip review & approval)
    const cmJump = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contentManagerToken}` },
      body: JSON.stringify({ to_status: 'published' }),
    });
    assert.equal(cmJump.status, 409);
    assert.equal(((await cmJump.json()) as { code?: string }).code, 'INVALID_EDITORIAL_TRANSITION');

    // 3. Valid researcher workflow: draft -> in_research -> in_review
    const toResearch = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${researcherToken}` },
      body: JSON.stringify({ to_status: 'in_research', note: 'شروع پژوهش میدانی' }),
    });
    assert.equal(toResearch.status, 200);

    const toReview = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${researcherToken}` },
      body: JSON.stringify({ to_status: 'in_review', note: 'ارسال برای بازبینی سردبیر' }),
    });
    assert.equal(toReview.status, 200);

    // Researcher cannot approve -> 403
    const rApprove = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${researcherToken}` },
      body: JSON.stringify({ to_status: 'approved' }),
    });
    assert.equal(rApprove.status, 403);

    // 4. Content manager approves: in_review -> approved
    const cmApprove = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contentManagerToken}` },
      body: JSON.stringify({ to_status: 'approved', note: 'تایید تحریریه' }),
    });
    assert.equal(cmApprove.status, 200);

    // 5. Publish attempt BEFORE checklist completion fails with 422 PUBLISH_CHECKLIST_FAILED
    const failPub = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contentManagerToken}` },
      body: JSON.stringify({ to_status: 'published' }),
    });
    assert.equal(failPub.status, 422);
    const failBody = (await failPub.json()) as {
      code?: string;
      checklist: { canPublish: boolean; items: Array<{ code: string; passed: boolean }> };
    };
    assert.equal(failBody.code, 'PUBLISH_CHECKLIST_FAILED');
    assert.equal(failBody.checklist.canPublish, false);
    const failedCodes = failBody.checklist.items.filter((i) => !i.passed).map((i) => i.code);
    assert.ok(failedCodes.includes('credible_source'));
    assert.ok(failedCodes.includes('fresh_verification'));
    assert.ok(failedCodes.includes('media_with_alt'));
    assert.ok(failedCodes.includes('religious_etiquette_and_sacred_policy'));

    // 6. Complete all required checklist items:
    //    a) Link credible source & person
    const linkSrc = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}/sources`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${researcherToken}` },
      body: JSON.stringify({ source_id: firstSourceId, citation_note: 'فصل تاریخ مساجد کهن قم', page_ref: 'ص ۱۴۲' }),
    });
    assert.equal(linkSrc.status, 201);

    const linkPerson = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}/persons`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${researcherToken}` },
      body: JSON.stringify({ person_id: firstPersonId, relation_role: 'related', note_fa: 'مرتبط با تاریخ مذهبی قم' }),
    });
    assert.equal(linkPerson.status, 201);

    //    b) Record verification
    const verRes = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${researcherToken}` },
      body: JSON.stringify({ method: 'field_visit', notes: 'بازدید میدانی از شبستان‌ها و تایید ساعات بازدید انجام شد.' }),
    });
    assert.equal(verRes.status, 200);

    //    c) Fill mandatory religious visiting etiquette dynamic field
    const patchEtiquette = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${researcherToken}` },
      body: JSON.stringify({
        field_values: {
          visiting_etiquette: 'رعایت پوشش اسلامی، سکوت در شبستان و احترام به نمازگزاران الزامی است.',
          photography_rules: 'courtyard_only',
        },
        change_summary: 'افزودن آداب زیارت و قوانین عکاسی',
      }),
    });
    assert.equal(patchEtiquette.status, 200);

    //    d) Upload EXIF-stripped cover image with alt_fa
    const jpegWithExif = buildJpegWithExifAndGps('GPS_SECRET_34.6431_50.8802', 'PRIVATE_EDITOR_CAMERA_ID');
    const upRes = await fetch(`${baseUrl}/api/admin/knowledge/media/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${mediaEditorToken}` },
      body: JSON.stringify({
        place_id: placeId,
        media_type: 'image',
        base64_data: `data:image/jpeg;base64,${jpegWithExif.toString('base64')}`,
        alt_fa: 'نمای صحن و ایوان مسجد امام حسن عسکری قم',
        credit_author: 'تحریریه کجاقم',
        license_type: 'editorial_owned',
        is_cover: true,
      }),
    });
    assert.equal(upRes.status, 201);
    const upBody = (await upRes.json()) as {
      stored_name: string;
      exif_stripped: boolean;
      removed_metadata_bytes: number;
    };
    assert.equal(upBody.exif_stripped, true);
    assert.ok(upBody.removed_metadata_bytes > 20, 'Expected EXIF/GPS & COM bytes to be stripped');
    const savedPath = path.resolve(process.cwd(), 'public', 'uploads', 'media', upBody.stored_name);
    createdMediaFiles.push(savedPath);
    const savedBuf = fs.readFileSync(savedPath);
    assert.equal(savedBuf.includes(Buffer.from('GPS_SECRET_34.6431_50.8802')), false, 'GPS EXIF string must be removed');
    assert.equal(savedBuf.includes(Buffer.from('PRIVATE_EDITOR_CAMERA_ID')), false, 'COM comment string must be removed');

    // 7. Now approved -> published MUST succeed!
    const okPub = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contentManagerToken}` },
      body: JSON.stringify({ to_status: 'published', note: 'انتشار نهایی پس از تکمیل چک‌لیست' }),
    });
    assert.equal(okPub.status, 200);

    // Public knowledge endpoint now serves the published place with zero commercial ads!
    const pubRes = await fetch(`${baseUrl}/api/knowledge/places/masjed-emam-hasan-askari-s2?locale=fa`);
    assert.equal(pubRes.status, 200);
    const pubJson = (await pubRes.json()) as {
      place: {
        allow_commercial_ads: boolean;
        localeUsed: string;
        fallbackToFa: boolean;
        sources: unknown[];
        persons: unknown[];
        media: unknown[];
      };
    };
    assert.equal(pubJson.place.allow_commercial_ads, false);
    assert.equal(pubJson.place.localeUsed, 'fa');
    assert.equal(pubJson.place.fallbackToFa, false);
    assert.equal(pubJson.place.sources.length, 1);
    assert.equal(pubJson.place.persons.length, 1);
    assert.equal(pubJson.place.media.length, 1);
  });

  it('tracks content revisions with diffs and supports atomic rollback (restricted to place.publish)', async () => {
    const placeRow = dbMod.db
      .prepare(`SELECT id, title FROM places WHERE slug = 'masjed-emam-hasan-askari-s2'`)
      .get() as { id: number; title: string };
    const placeId = placeRow.id;
    const originalTitle = placeRow.title;

    // Edit title -> creates new revision with diff
    const editRes = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${researcherToken}` },
      body: JSON.stringify({
        title: 'عنوان موقت اشتباه برای آزمون بازگردانی',
        change_summary: 'ویرایش آزمایشی عنوان',
      }),
    });
    assert.equal(editRes.status, 200);
    const editJson = (await editRes.json()) as { version_no: number; diff: Record<string, { before: unknown; after: unknown }> };
    assert.ok(editJson.version_no >= 2);
    assert.equal(editJson.diff.title?.before, originalTitle);
    assert.equal(editJson.diff.title?.after, 'عنوان موقت اشتباه برای آزمون بازگردانی');

    // Researcher cannot rollback -> 403
    const rRollback = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}/rollback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${researcherToken}` },
      body: JSON.stringify({ version_no: 1 }),
    });
    assert.equal(rRollback.status, 403);

    // Content manager rolls back to v1 -> original title restored + new revision recorded
    const cmRollback = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}/rollback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contentManagerToken}` },
      body: JSON.stringify({ version_no: 1 }),
    });
    assert.equal(cmRollback.status, 200);
    const rbJson = (await cmRollback.json()) as { newVersionNo: number; restoredFromVersion: number };
    assert.equal(rbJson.restoredFromVersion, 1);
    assert.equal(rbJson.newVersionNo, editJson.version_no + 1);

    const afterRow = dbMod.db.prepare('SELECT title FROM places WHERE id = ?').get(placeId) as { title: string };
    assert.equal(afterRow.title, originalTitle);
  });

  it('detects stale knowledge pages (>12 months since verification) and clears alert upon re-verification', async () => {
    const placeRow = dbMod.db
      .prepare(`SELECT id FROM places WHERE slug = 'masjed-emam-hasan-askari-s2'`)
      .get() as { id: number };
    const placeId = placeRow.id;

    // Backdate verification to 400 days ago
    dbMod.db.prepare(`UPDATE places SET last_verified_at = datetime('now', '-400 days') WHERE id = ?`).run(placeId);

    const staleRes1 = await fetch(`${baseUrl}/api/admin/knowledge/stale`, {
      headers: { Authorization: `Bearer ${researcherToken}` },
    });
    assert.equal(staleRes1.status, 200);
    const stale1 = (await staleRes1.json()) as { items: Array<{ id: number }> };
    assert.ok(stale1.items.some((x) => x.id === placeId), 'Expected backdated place to appear in stale alert list');

    // Re-verify -> disappears from stale list
    const verifyRes = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${researcherToken}` },
      body: JSON.stringify({ method: 'official_source', notes: 'بازبینی سالانه مجدد انجام شد.' }),
    });
    assert.equal(verifyRes.status, 200);

    const staleRes2 = await fetch(`${baseUrl}/api/admin/knowledge/stale`, {
      headers: { Authorization: `Bearer ${researcherToken}` },
    });
    const stale2 = (await staleRes2.json()) as { items: Array<{ id: number }> };
    assert.equal(stale2.items.some((x) => x.id === placeId), false, 'Re-verified place must leave stale list');
  });

  it('enforces translation publish RBAC and falls back to Persian until target locale is published', async () => {
    const placeRow = dbMod.db
      .prepare(`SELECT id FROM places WHERE slug = 'masjed-emam-hasan-askari-s2'`)
      .get() as { id: number };
    const placeId = placeRow.id;

    // Translator saves Arabic translation in 'review' -> 200
    const saveReview = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}/translations/ar`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${translatorToken}` },
      body: JSON.stringify({
        title: 'مسجد الإمام الحسن العسكري (ع)',
        excerpt: 'من أقدم المساجد التاريخية في مدينة قم المقدسة.',
        description: 'يقع مسجد الإمام الحسن العسكري (ع) بالقرب من الحرم المطهر ويُعد من أقدم مساجد قم.',
        status: 'review',
      }),
    });
    assert.equal(saveReview.status, 200);

    // Translator attempting to set status='published' -> 403 TRANSLATION_PUBLISH_DENIED
    const translatorPub = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}/translations/ar`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${translatorToken}` },
      body: JSON.stringify({
        title: 'مسجد الإمام الحسن العسكري (ع)',
        excerpt: 'من أقدم المساجد التاريخية في مدينة قم المقدسة.',
        description: 'يقع مسجد الإمام الحسن العسكري (ع) بالقرب من الحرم المطهر.',
        status: 'published',
      }),
    });
    assert.equal(translatorPub.status, 403);
    assert.equal(((await translatorPub.json()) as { code?: string }).code, 'TRANSLATION_PUBLISH_DENIED');

    // Public Arabic request while translation is still in 'review' MUST fall back to Persian!
    const pubArDraft = await fetch(`${baseUrl}/api/knowledge/places/masjed-emam-hasan-askari-s2?locale=ar`);
    assert.equal(pubArDraft.status, 200);
    const arDraftJson = (await pubArDraft.json()) as { place: { localeUsed: string; fallbackToFa: boolean; title: string } };
    assert.equal(arDraftJson.place.localeUsed, 'fa');
    assert.equal(arDraftJson.place.fallbackToFa, true);
    assert.ok(arDraftJson.place.title.includes('مسجد امام حسن عسکری'));

    // Content manager publishes Arabic translation -> public Arabic request now serves Arabic!
    const cmPubAr = await fetch(`${baseUrl}/api/admin/knowledge/places/${placeId}/translations/ar`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contentManagerToken}` },
      body: JSON.stringify({
        title: 'مسجد الإمام الحسن العسكري (ع)',
        excerpt: 'من أقدم المساجد التاريخية في مدينة قم المقدسة.',
        description: 'يقع مسجد الإمام الحسن العسكري (ع) بالقرب من الحرم المطهر ويُعد من أقدم مساجد قم.',
        status: 'published',
      }),
    });
    assert.equal(cmPubAr.status, 200);

    const pubArLive = await fetch(`${baseUrl}/api/knowledge/places/masjed-emam-hasan-askari-s2?locale=ar`);
    assert.equal(pubArLive.status, 200);
    const arLiveJson = (await pubArLive.json()) as { place: { localeUsed: string; fallbackToFa: boolean; title: string } };
    assert.equal(arLiveJson.place.localeUsed, 'ar');
    assert.equal(arLiveJson.place.fallbackToFa, false);
    assert.equal(arLiveJson.place.title, 'مسجد الإمام الحسن العسكري (ع)');
  });

  it('rejects unsafe external media URLs and serves seeded public organizations, persons, and glossary', async () => {
    const unsafeUrls = ['http://example.com/tour', 'https://127.0.0.1/internal', 'https://localhost:3000/secret', 'javascript:alert(1)'];
    for (const url of unsafeUrls) {
      const badRes = await fetch(`${baseUrl}/api/admin/knowledge/media/external`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${mediaEditorToken}` },
        body: JSON.stringify({
          media_type: 'tour_360',
          url,
          alt_fa: 'تور ۳۶۰ درجه آزمون',
        }),
      });
      assert.equal(badRes.status, 400, `Expected 400 for unsafe external media URL: ${url}`);
    }

    const goodExt = await fetch(`${baseUrl}/api/admin/knowledge/media/external`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${mediaEditorToken}` },
      body: JSON.stringify({
        media_type: 'tour_360',
        url: 'https://tour.kojaqom.ir/shrine-360',
        alt_fa: 'تور مجازی ۳۶۰ درجه صحن عتیق قم',
        credit_author: 'واحد رسانه کجاقم',
      }),
    });
    assert.equal(goodExt.status, 201);

    // Public read-only Knowledge reference APIs
    const [orgsRes, personsRes, glossaryRes] = await Promise.all([
      fetch(`${baseUrl}/api/knowledge/organizations`),
      fetch(`${baseUrl}/api/knowledge/persons`),
      fetch(`${baseUrl}/api/knowledge/glossary`),
    ]);
    assert.equal(orgsRes.status, 200);
    assert.equal(personsRes.status, 200);
    assert.equal(glossaryRes.status, 200);

    const orgs = (await orgsRes.json()) as { items: unknown[] };
    const persons = (await personsRes.json()) as { items: unknown[] };
    const glossary = (await glossaryRes.json()) as { items: unknown[] };
    assert.ok(orgs.items.length >= 3, 'Expected seeded Qom organizations');
    assert.ok(persons.items.length >= 3, 'Expected seeded Qom historical/religious persons');
    assert.ok(glossary.items.length >= 4, 'Expected seeded Qom glossary & FAQ entries');
  });
});
