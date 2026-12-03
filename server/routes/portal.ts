import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import {
  db,
  getEntitlementMatrix,
  getPlaceEntitlements,
  getSiteSettings,
  logAudit,
  runMaintenanceSweep,
} from '../db.ts';
import {
  AuthedRequest,
  getClientIp,
  idempotencyGuard,
  noStoreCache,
  rateLimit,
  requireOwner,
  sanitizeExternalUrl,
  validateImageBuffer,
} from '../middleware.ts';
import {
  AttachmentMeta,
  decodeBase64AttachmentInput,
  inspectAttachmentMagicBytes,
  MAX_ATTACHMENTS_PER_MESSAGE,
  saveSecureAttachment,
} from '../attachments.ts';
import {
  getPlanWithFeatures,
  initiatePlanTransaction,
  listPaymentGatewayStatuses,
  listPlansWithFeatures,
  PaymentGatewayCode,
  PaymentGatewayNotConfiguredError,
} from '../payments.ts';

export const portalRouter = Router();
portalRouter.use(noStoreCache);

const UPLOADS_DIR = path.resolve(process.cwd(), 'public', 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function safeJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Portal Dashboard (accessible even when blocked so owner sees lock banner + appeal tickets)
 */
portalRouter.get('/dashboard', requireOwner(true), (req: AuthedRequest, res) => {
  runMaintenanceSweep();
  const ownerId = req.user!.owner_id!;
  const owner = db.prepare(`
    SELECT id, user_id, name, brand_name, phone, email, verified, portal_active,
           is_blocked, public_block_notice, blocked_at, created_at
    FROM owners WHERE id = ?
  `).get(ownerId) as Record<string, unknown>;

  const tickets = db.prepare(`
    SELECT t.*, p.title AS place_title
    FROM tickets t
    LEFT JOIN places p ON p.id = t.place_id
    WHERE t.owner_id = ?
    ORDER BY t.updated_at DESC, t.id DESC
  `).all(ownerId) as Record<string, unknown>[];

  const ticketsWithMsgs = tickets.map((tk) => ({
    ...tk,
    messages: (db.prepare('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY id ASC').all(tk.id) as Array<Record<string, unknown>>).map(
      (m) => ({
        ...m,
        attachments: safeJson<AttachmentMeta[]>(m.attachments_json, []),
      })
    ),
  }));

  const placesRaw = db.prepare(`
    SELECT p.*, c.name AS category_name, n.name AS neighborhood_name
    FROM places p
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
    WHERE p.owner_id = ?
    ORDER BY p.id DESC
  `).all(ownerId) as Record<string, unknown>[];

  const places = placesRaw.map((p) => {
    const ent = getPlaceEntitlements({
      place_type: String(p.place_type),
      plan_type: String(p.plan_type),
      promotion_expires_at: p.promotion_expires_at ? String(p.promotion_expires_at) : null,
    });
    return {
      ...p,
      id: Number(p.id),
      title: String(p.title ?? ''),
      slug: String(p.slug ?? ''),
      gallery: safeJson<string[]>(p.gallery_json, []),
      working_hours: safeJson<Record<string, { open: string; close: string; closed: boolean }>>(p.working_hours_json, {}),
      amenities: safeJson<string[]>(p.amenities_json, []),
      effective_plan: ent.effectivePlan,
      entitlements: ent.config,
    };
  });

  if (Number(owner.is_blocked) === 1) {
    res.json({
      locked: true,
      owner,
      places: places.map((p) => ({ id: p.id, title: p.title, slug: p.slug })),
      tickets: ticketsWithMsgs,
    });
    return;
  }

  const placeIds = places.map((p) => Number(p.id));
  let kpis = { views: 0, phone_clicks: 0, map_clicks: 0, social_clicks: 0, bookmarks: 0 };
  let daily14: Array<{ stat_date: string; views: number; clicks: number }> = [];
  let reviews: Record<string, unknown>[] = [];

  if (placeIds.length > 0) {
    const ph = placeIds.map(() => '?').join(',');
    const agg = db.prepare(`
      SELECT COALESCE(SUM(views_count),0) AS views,
             COALESCE(SUM(phone_clicks),0) AS phone_clicks,
             COALESCE(SUM(map_clicks),0) AS map_clicks,
             COALESCE(SUM(social_clicks),0) AS social_clicks,
             COALESCE(SUM(bookmarks_count),0) AS bookmarks
      FROM places WHERE id IN (${ph})
    `).get(...placeIds) as typeof kpis;
    if (agg) kpis = agg;

    daily14 = db.prepare(`
      SELECT stat_date,
             SUM(views) AS views,
             SUM(phone_clicks + map_clicks + social_clicks) AS clicks
      FROM place_daily_stats
      WHERE place_id IN (${ph}) AND stat_date >= date('now', '-13 days')
      GROUP BY stat_date
      ORDER BY stat_date ASC
    `).all(...placeIds) as typeof daily14;

    reviews = db.prepare(`
      SELECT r.*, p.title AS place_title, p.place_type, p.plan_type, p.promotion_expires_at
      FROM reviews r
      INNER JOIN places p ON p.id = r.place_id
      WHERE r.place_id IN (${ph}) AND r.status = 'approved'
      ORDER BY r.id DESC LIMIT 30
    `).all(...placeIds) as Record<string, unknown>[];

    reviews = reviews.map((rev) => {
      const ent = getPlaceEntitlements({
        place_type: String(rev.place_type),
        plan_type: String(rev.plan_type),
        promotion_expires_at: rev.promotion_expires_at ? String(rev.promotion_expires_at) : null,
      });
      return { ...rev, can_reply: ent.config.can_reply_reviews };
    });
  }

  const branches = db.prepare(`SELECT * FROM branches WHERE owner_id = ? ORDER BY is_primary DESC, id DESC`).all(ownerId);
  const offers = db.prepare(`
    SELECT o.*, p.title AS place_title
    FROM offers o
    INNER JOIN places p ON p.id = o.place_id
    WHERE o.owner_id = ?
    ORDER BY o.id DESC LIMIT 40
  `).all(ownerId);
  const payments = db.prepare(`
    SELECT pay.*, p.title AS place_title
    FROM payments pay
    LEFT JOIN places p ON p.id = pay.place_id
    WHERE pay.owner_id = ?
    ORDER BY pay.id DESC LIMIT 30
  `).all(ownerId);

  const transactions = db.prepare(`
    SELECT t.id, t.invoice_number, t.place_id, t.plan_id, t.amount_toman, t.gateway, t.status,
           t.ref_id, t.card_pan_masked, t.verify_attempts, t.last_error, t.created_at, t.paid_at,
           p.title AS place_title, pl.title AS plan_title, pl.code AS plan_code, pl.duration_days AS plan_duration_days
    FROM transactions t
    LEFT JOIN places p ON p.id = t.place_id
    LEFT JOIN plans pl ON pl.id = t.plan_id
    WHERE t.owner_id = ?
    ORDER BY t.created_at DESC LIMIT 40
  `).all(ownerId);

  const subscriptions = db.prepare(`
    SELECT s.*, p.title AS place_title, pl.title AS plan_title, pl.code AS plan_code, pl.price_toman, pl.duration_days
    FROM subscriptions s
    LEFT JOIN places p ON p.id = s.place_id
    LEFT JOIN plans pl ON pl.id = s.plan_id
    WHERE s.owner_id = ?
    ORDER BY s.id DESC LIMIT 30
  `).all(ownerId);

  res.json({
    locked: false,
    owner,
    places,
    kpis,
    daily14,
    branches,
    offers,
    reviews,
    payments,
    transactions,
    subscriptions,
    plans: listPlansWithFeatures(true),
    gateways: listPaymentGatewayStatuses(),
    tickets: ticketsWithMsgs,
    entitlements: getEntitlementMatrix(),
  });
});

portalRouter.patch('/places/:id', requireOwner(false), (req: AuthedRequest, res) => {
  const placeId = Number(req.params.id);
  const ownerId = req.user!.owner_id!;
  const place = db.prepare('SELECT * FROM places WHERE id = ? AND owner_id = ?').get(placeId, ownerId) as Record<string, unknown> | undefined;
  if (!place) {
    res.status(404).json({ error: 'کسب‌وکار یافت نشد یا متعلق به شما نیست.' });
    return;
  }

  const excerpt = String(req.body?.excerpt ?? place.excerpt).trim().slice(0, 300);
  const description = String(req.body?.description ?? place.description).trim().slice(0, 4000);
  const address = String(req.body?.address ?? place.address).trim().slice(0, 300);
  const phone = String(req.body?.phone ?? place.phone).trim().slice(0, 40);
  const website = req.body?.website !== undefined ? sanitizeExternalUrl(req.body.website) : String(place.website || '');
  const instagram = String(req.body?.instagram ?? place.instagram).trim().replace(/^@/, '').slice(0, 80);
  const telegram = String(req.body?.telegram ?? place.telegram).trim().replace(/^@/, '').slice(0, 80);
  const whatsapp = String(req.body?.whatsapp ?? place.whatsapp).trim().slice(0, 40);
  const eitaa = String(req.body?.eitaa ?? place.eitaa).trim().replace(/^@/, '').slice(0, 80);
  const lat = req.body?.lat !== undefined ? Number(req.body.lat) : Number(place.lat);
  const lng = req.body?.lng !== undefined ? Number(req.body.lng) : Number(place.lng);
  const workingHoursJson = req.body?.working_hours
    ? JSON.stringify(req.body.working_hours)
    : String(place.working_hours_json || '{}');

  db.prepare(`
    UPDATE places
    SET excerpt = ?, description = ?, address = ?, phone = ?, website = ?,
        instagram = ?, telegram = ?, whatsapp = ?, eitaa = ?,
        lat = ?, lng = ?, working_hours_json = ?, updated_at = datetime('now')
    WHERE id = ? AND owner_id = ?
  `).run(excerpt, description, address, phone, website, instagram, telegram, whatsapp, eitaa, lat, lng, workingHoursJson, placeId, ownerId);

  logAudit({
    actorUserId: req.user!.id,
    actorName: req.user!.name,
    action: 'portal_place_updated',
    refType: 'place',
    refId: placeId,
    details: String(place.title),
    ip: getClientIp(req),
  });

  res.json({ ok: true, message: 'اطلاعات کسب‌وکار با موفقیت ذخیره شد.' });
});

portalRouter.post('/places/:id/upload', requireOwner(false), rateLimit('portal_upload', 15, 10 * 60 * 1000), (req: AuthedRequest, res) => {
  const placeId = Number(req.params.id);
  const ownerId = req.user!.owner_id!;
  const kind = req.body?.kind === 'cover' ? 'cover' : 'gallery';
  const dataUrl = String(req.body?.dataUrl || '');

  const place = db.prepare('SELECT * FROM places WHERE id = ? AND owner_id = ?').get(placeId, ownerId) as Record<string, unknown> | undefined;
  if (!place) {
    res.status(404).json({ error: 'کسب‌وکار یافت نشد.' });
    return;
  }

  const gallery = safeJson<string[]>(place.gallery_json, []);
  if (kind === 'gallery') {
    const ent = getPlaceEntitlements({
      place_type: String(place.place_type),
      plan_type: String(place.plan_type),
      promotion_expires_at: place.promotion_expires_at ? String(place.promotion_expires_at) : null,
    });
    if (gallery.length >= ent.config.max_gallery) {
      res.status(403).json({
        error: `سقف گالری پلن فعلی این کسب‌وکار (${ent.config.max_gallery} تصویر) تکمیل شده است.`,
      });
      return;
    }
  }

  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({ error: 'فرمت تصویر ارسالی نامعتبر است.' });
    return;
  }

  const buf = Buffer.from(match[2], 'base64');
  const check = validateImageBuffer(buf);
  if (!check.ok) {
    res.status(400).json({ error: check.error });
    return;
  }

  const filename = `place-${placeId}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${check.ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'مسیر فایل نامعتبر است.' });
    return;
  }

  fs.writeFileSync(targetPath, buf);
  const publicUrl = `/uploads/${filename}`;

  if (kind === 'cover') {
    db.prepare(`UPDATE places SET cover_image = ?, updated_at = datetime('now') WHERE id = ?`).run(publicUrl, placeId);
  } else {
    gallery.push(publicUrl);
    db.prepare(`UPDATE places SET gallery_json = ?, updated_at = datetime('now') WHERE id = ?`).run(JSON.stringify(gallery), placeId);
  }

  res.status(201).json({ ok: true, url: publicUrl, gallery });
});

portalRouter.delete('/places/:id/gallery', requireOwner(false), (req: AuthedRequest, res) => {
  const placeId = Number(req.params.id);
  const ownerId = req.user!.owner_id!;
  const url = String(req.body?.url || '');
  const place = db.prepare('SELECT gallery_json FROM places WHERE id = ? AND owner_id = ?').get(placeId, ownerId) as
    | { gallery_json: string }
    | undefined;
  if (!place) {
    res.status(404).json({ error: 'کسب‌وکار یافت نشد.' });
    return;
  }
  const next = safeJson<string[]>(place.gallery_json, []).filter((u) => u !== url);
  db.prepare(`UPDATE places SET gallery_json = ?, updated_at = datetime('now') WHERE id = ?`).run(JSON.stringify(next), placeId);
  res.json({ ok: true, gallery: next });
});

portalRouter.post('/branches', requireOwner(false), (req: AuthedRequest, res) => {
  const ownerId = req.user!.owner_id!;
  const placeId = Number(req.body?.place_id || 0);
  const title = String(req.body?.title || '').trim().slice(0, 120);
  const managerName = String(req.body?.manager_name || '').trim().slice(0, 100);
  const address = String(req.body?.address || '').trim().slice(0, 300);
  const phone = String(req.body?.phone || '').trim().slice(0, 40);
  const neighborhood = String(req.body?.neighborhood || '').trim().slice(0, 100);
  const hoursJson = req.body?.hours ? JSON.stringify(req.body.hours) : String(req.body?.hours_json || '{}');
  const lat = Number.isFinite(Number(req.body?.lat)) && Number(req.body?.lat) !== 0 ? Number(req.body.lat) : 34.6416;
  const lng = Number.isFinite(Number(req.body?.lng)) && Number(req.body?.lng) !== 0 ? Number(req.body.lng) : 50.8789;

  if (title.length < 2 || address.length < 5) {
    res.status(400).json({ error: 'عنوان شعبه و نشانی دقیق الزامی است.' });
    return;
  }

  // Enforce ownership check on place_id (prevent IDOR)
  let resolvedPlaceId: number | null = null;
  if (placeId > 0) {
    const ownedPlace = db.prepare('SELECT id FROM places WHERE id = ? AND owner_id = ?').get(placeId, ownerId) as
      | { id: number }
      | undefined;
    if (!ownedPlace) {
      res.status(404).json({ error: 'کسب‌وکار انتخاب‌شده متعلق به شما نیست.' });
      return;
    }
    resolvedPlaceId = ownedPlace.id;
  }

  // Determine highest branch quota among owner's physical places
  const ownerPlaces = db.prepare(`SELECT place_type, plan_type, promotion_expires_at FROM places WHERE owner_id = ?`).all(ownerId) as Array<{
    place_type: string;
    plan_type: string;
    promotion_expires_at: string | null;
  }>;
  const maxBranches = ownerPlaces.reduce((acc, p) => Math.max(acc, getPlaceEntitlements(p).config.max_branches), 0);
  const currentBranches = (db.prepare(`SELECT COUNT(*) AS cnt FROM branches WHERE owner_id = ?`).get(ownerId) as { cnt: number }).cnt;
  if (currentBranches >= maxBranches) {
    res.status(403).json({ error: `سقف ثبت شعبه در پلن فعلی شما (${maxBranches} شعبه) تکمیل است.` });
    return;
  }

  const branchUuid = crypto.randomUUID();
  const info = db.prepare(`
    INSERT INTO branches (uuid, owner_id, place_id, title, manager_name, address, phone, neighborhood, hours_json, lat, lng, status, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', datetime('now'))
  `).run(branchUuid, ownerId, resolvedPlaceId, title, managerName, address, phone, neighborhood, hoursJson, lat, lng);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'portal_branch_created_pending',
    refType: 'branch',
    refId: branchUuid,
    details: title,
    ip: getClientIp(req),
  });

  res.status(201).json({
    ok: true,
    id: Number(info.lastInsertRowid),
    uuid: branchUuid,
    status: 'pending',
    message: 'شعبه ثبت شد و پس از بررسی و تأیید مدیر در صفحه عمومی منتشر خواهد شد.',
  });
});

portalRouter.put('/branches/:id', requireOwner(false), (req: AuthedRequest, res) => {
  const ownerId = req.user!.owner_id!;
  const branchId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM branches WHERE id = ? AND owner_id = ?').get(branchId, ownerId) as
    | Record<string, unknown>
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'شعبه مورد نظر یافت نشد یا متعلق به شما نیست.' });
    return;
  }

  const title = String(req.body?.title ?? existing.title).trim().slice(0, 120);
  const managerName = String(req.body?.manager_name ?? existing.manager_name ?? '').trim().slice(0, 100);
  const address = String(req.body?.address ?? existing.address).trim().slice(0, 300);
  const phone = String(req.body?.phone ?? existing.phone ?? '').trim().slice(0, 40);
  const neighborhood = String(req.body?.neighborhood ?? existing.neighborhood ?? '').trim().slice(0, 100);
  const hoursJson = req.body?.hours ? JSON.stringify(req.body.hours) : String(req.body?.hours_json ?? existing.hours_json ?? '{}');
  const lat = req.body?.lat !== undefined && Number.isFinite(Number(req.body.lat)) ? Number(req.body.lat) : Number(existing.lat || 34.6416);
  const lng = req.body?.lng !== undefined && Number.isFinite(Number(req.body.lng)) ? Number(req.body.lng) : Number(existing.lng || 50.8789);

  if (title.length < 2 || address.length < 5) {
    res.status(400).json({ error: 'عنوان شعبه و نشانی دقیق الزامی است.' });
    return;
  }

  // HARD INVARIANT: Every branch edit resets status to 'pending' until re-approved by admin!
  db.prepare(`
    UPDATE branches
    SET title = ?, manager_name = ?, address = ?, phone = ?, neighborhood = ?, hours_json = ?, lat = ?, lng = ?,
        status = 'pending', reviewed_by = NULL, reviewed_at = NULL, reject_reason = '', updated_at = datetime('now')
    WHERE id = ? AND owner_id = ?
  `).run(title, managerName, address, phone, neighborhood, hoursJson, lat, lng, branchId, ownerId);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'portal_branch_edited_pending',
    refType: 'branch',
    refId: String(existing.uuid || branchId),
    details: `ویرایش شعبه «${title}» (بازگشت به صف بررسی مدیر)`,
    ip: getClientIp(req),
  });

  res.json({
    ok: true,
    status: 'pending',
    message: 'تغییرات شعبه ذخیره شد و تا تأیید مجدد مدیر در وضعیت «در انتظار بررسی» قرار گرفت.',
  });
});

portalRouter.delete('/branches/:id', requireOwner(false), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM branches WHERE id = ? AND owner_id = ?').run(id, req.user!.owner_id!);
  res.json({ ok: true });
});

portalRouter.post('/offers', requireOwner(false), (req: AuthedRequest, res) => {
  const ownerId = req.user!.owner_id!;
  const placeId = Number(req.body?.place_id || 0);
  const title = String(req.body?.title || '').trim();
  const discount_label = String(req.body?.discount_label || '').trim();
  const coupon_code = String(req.body?.coupon_code || '').trim().toUpperCase().slice(0, 32);
  const offer_scope = ['in_person', 'online', 'both'].includes(req.body?.offer_scope) ? req.body.offer_scope : 'in_person';
  const description = String(req.body?.description || '').trim().slice(0, 500);
  const starts_at = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.starts_at || '').trim())
    ? String(req.body.starts_at).trim()
    : new Date().toISOString().slice(0, 10);
  const expires_at = String(req.body?.ends_at || req.body?.expires_at || '').trim();

  const place = db.prepare('SELECT * FROM places WHERE id = ? AND owner_id = ?').get(placeId, ownerId) as Record<string, unknown> | undefined;
  if (!place) {
    res.status(404).json({ error: 'کسب‌وکار انتخاب‌شده معتبر نیست.' });
    return;
  }
  if (title.length < 3 || discount_label.length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(expires_at)) {
    res.status(400).json({ error: 'عنوان تخفیف، برچسب تخفیف و تاریخ انقضا (YYYY-MM-DD) الزامی است.' });
    return;
  }
  if (expires_at < starts_at) {
    res.status(400).json({ error: 'تاریخ پایان تخفیف نمی‌تواند پیش از تاریخ شروع باشد.' });
    return;
  }

  const ent = getPlaceEntitlements({
    place_type: String(place.place_type),
    plan_type: String(place.plan_type),
    promotion_expires_at: place.promotion_expires_at ? String(place.promotion_expires_at) : null,
  });
  const activeCount = (db.prepare(`
    SELECT COUNT(*) AS cnt FROM offers WHERE place_id = ? AND status = 'active' AND COALESCE(ends_at, expires_at) >= date('now')
  `).get(placeId) as { cnt: number }).cnt;

  if (activeCount >= ent.config.max_offers) {
    res.status(403).json({
      error: `سقف تخفیف فعال پلن این کسب‌وکار (${ent.config.max_offers} تخفیف) تکمیل است. برای افزایش سقف، پلن این مکان را ارتقا دهید.`,
    });
    return;
  }

  const offerUuid = crypto.randomUUID();
  const info = db.prepare(`
    INSERT INTO offers (uuid, owner_id, place_id, title, discount_label, coupon_code, offer_scope, description, starts_at, ends_at, expires_at, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
  `).run(offerUuid, ownerId, placeId, title, discount_label, coupon_code, offer_scope, description, starts_at, expires_at, expires_at);

  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid), uuid: offerUuid });
});

portalRouter.delete('/offers/:id', requireOwner(false), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM offers WHERE id = ? AND owner_id = ?').run(id, req.user!.owner_id!);
  res.json({ ok: true });
});

portalRouter.post('/reviews/:id/reply', requireOwner(false), (req: AuthedRequest, res) => {
  const reviewId = Number(req.params.id);
  const ownerId = req.user!.owner_id!;
  const reply = String(req.body?.reply || '').trim();
  if (reply.length < 2 || reply.length > 1000) {
    res.status(400).json({ error: 'متن پاسخ رسمی باید بین ۲ تا ۱۰۰۰ کاراکتر باشد.' });
    return;
  }

  const row = db.prepare(`
    SELECT r.id, p.owner_id, p.place_type, p.plan_type, p.promotion_expires_at
    FROM reviews r
    INNER JOIN places p ON p.id = r.place_id
    WHERE r.id = ?
  `).get(reviewId) as
    | { id: number; owner_id: number | null; place_type: string; plan_type: string; promotion_expires_at: string | null }
    | undefined;

  if (!row || row.owner_id !== ownerId) {
    res.status(404).json({ error: 'دیدگاه مورد نظر متعلق به کسب‌وکارهای شما نیست.' });
    return;
  }

  const ent = getPlaceEntitlements(row);
  if (!ent.config.can_reply_reviews) {
    res.status(403).json({ error: 'پاسخ رسمی به دیدگاه‌ها در پلن فعلی این کسب‌وکار غیرفعال است.' });
    return;
  }

  db.prepare(`UPDATE reviews SET owner_reply = ?, owner_replied_at = datetime('now') WHERE id = ?`).run(reply, reviewId);
  res.json({ ok: true, message: 'پاسخ رسمی شما ثبت شد.' });
});

/**
 * Owner Tickets (Allowed even when blocked so owner can submit unblock appeals!)
 * Supports secure image/PDF attachments validated by magic bytes & stored outside webroot.
 */
portalRouter.post('/tickets', requireOwner(true), rateLimit('owner_ticket', 10, 15 * 60 * 1000), idempotencyGuard, (req: AuthedRequest, res) => {
  const ownerId = req.user!.owner_id!;
  const subject = String(req.body?.subject || '').trim();
  const category = ['support', 'unblock_appeal', 'billing', 'blog_link'].includes(req.body?.category)
    ? req.body.category
    : 'support';
  const priority = req.body?.priority === 'urgent' ? 'urgent' : 'normal';
  const placeId = req.body?.place_id ? Number(req.body.place_id) : null;
  const body = String(req.body?.body || '').trim();
  const rawAttachments = Array.isArray(req.body?.attachments) ? req.body.attachments : [];

  if (subject.length < 3 || body.length < 8) {
    res.status(400).json({ error: 'موضوع و متن تیکت الزامی است.' });
    return;
  }
  if (rawAttachments.length > MAX_ATTACHMENTS_PER_MESSAGE) {
    res.status(400).json({ error: `حداکثر ${MAX_ATTACHMENTS_PER_MESSAGE} فایل ضمیمه در هر پیام مجاز است.` });
    return;
  }

  // Validate all attachments upfront (magic bytes + 5MB limit) before creating ticket
  const decodedFiles: Array<{ originalName: string; buffer: Buffer }> = [];
  for (const att of rawAttachments) {
    const dec = decodeBase64AttachmentInput(att || {});
    if (!dec.ok) {
      res.status(400).json({ error: dec.error });
      return;
    }
    const check = inspectAttachmentMagicBytes(dec.buffer);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    decodedFiles.push({ originalName: dec.originalName, buffer: dec.buffer });
  }

  const tkUuid = crypto.randomUUID();
  const info = db.prepare(`
    INSERT INTO tickets (uuid, owner_id, reporter_user_id, place_id, subject, category, priority, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'open')
  `).run(tkUuid, ownerId, req.user!.id, placeId, subject, category, priority);

  const tid = Number(info.lastInsertRowid);
  const msgInfo = db.prepare(`
    INSERT INTO ticket_messages (ticket_id, sender_user_id, sender_role, sender_name, body, attachments_json)
    VALUES (?, ?, 'owner', ?, ?, '[]')
  `).run(tid, req.user!.id, req.user!.name, body);
  const msgId = Number(msgInfo.lastInsertRowid);

  const savedMetas: AttachmentMeta[] = [];
  for (const f of decodedFiles) {
    const saved = saveSecureAttachment({
      ticketId: tid,
      ticketMessageId: msgId,
      ownerId,
      uploadedByUserId: req.user!.id,
      filename: f.originalName,
      buffer: f.buffer,
    });
    if (saved.ok) savedMetas.push(saved.meta);
  }
  if (savedMetas.length > 0) {
    db.prepare('UPDATE ticket_messages SET attachments_json = ? WHERE id = ?').run(JSON.stringify(savedMetas), msgId);
  }

  res.status(201).json({
    ok: true,
    ticket_id: tid,
    ticket_uuid: tkUuid,
    attachments: savedMetas,
    message: 'تیکت پشتیبانی با موفقیت ثبت شد.',
  });
});

portalRouter.post('/tickets/:id/reply', requireOwner(true), (req: AuthedRequest, res) => {
  const tid = Number(req.params.id);
  const body = String(req.body?.body || '').trim();
  const rawAttachments = Array.isArray(req.body?.attachments) ? req.body.attachments : [];
  const tk = db.prepare('SELECT id, owner_id, status FROM tickets WHERE id = ?').get(tid) as
    | { id: number; owner_id: number | null; status: string }
    | undefined;
  if (!tk || tk.owner_id !== req.user!.owner_id) {
    res.status(404).json({ error: 'تیکت یافت نشد.' });
    return;
  }
  if (tk.status === 'closed' || body.length < 2) {
    res.status(400).json({ error: 'امکان ارسال پاسخ در این تیکت وجود ندارد.' });
    return;
  }
  if (rawAttachments.length > MAX_ATTACHMENTS_PER_MESSAGE) {
    res.status(400).json({ error: `حداکثر ${MAX_ATTACHMENTS_PER_MESSAGE} فایل ضمیمه مجاز است.` });
    return;
  }

  const decodedFiles: Array<{ originalName: string; buffer: Buffer }> = [];
  for (const att of rawAttachments) {
    const dec = decodeBase64AttachmentInput(att || {});
    if (!dec.ok) {
      res.status(400).json({ error: dec.error });
      return;
    }
    const check = inspectAttachmentMagicBytes(dec.buffer);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    decodedFiles.push({ originalName: dec.originalName, buffer: dec.buffer });
  }

  const msgInfo = db.prepare(`
    INSERT INTO ticket_messages (ticket_id, sender_user_id, sender_role, sender_name, body, attachments_json)
    VALUES (?, ?, 'owner', ?, ?, '[]')
  `).run(tid, req.user!.id, req.user!.name, body);
  const msgId = Number(msgInfo.lastInsertRowid);

  const savedMetas: AttachmentMeta[] = [];
  for (const f of decodedFiles) {
    const saved = saveSecureAttachment({
      ticketId: tid,
      ticketMessageId: msgId,
      ownerId: req.user!.owner_id!,
      uploadedByUserId: req.user!.id,
      filename: f.originalName,
      buffer: f.buffer,
    });
    if (saved.ok) savedMetas.push(saved.meta);
  }
  if (savedMetas.length > 0) {
    db.prepare('UPDATE ticket_messages SET attachments_json = ? WHERE id = ?').run(JSON.stringify(savedMetas), msgId);
  }

  db.prepare(`UPDATE tickets SET status = 'open', updated_at = datetime('now') WHERE id = ?`).run(tid);
  res.json({ ok: true, attachments: savedMetas });
});

/**
 * Owner Billing Overview: Active Plans, Gateway Readiness, Subscriptions & Transactions
 */
portalRouter.get('/billing', requireOwner(true), (req: AuthedRequest, res) => {
  runMaintenanceSweep();
  const ownerId = req.user!.owner_id!;
  const transactions = db.prepare(`
    SELECT t.id, t.invoice_number, t.place_id, t.plan_id, t.amount_toman, t.gateway, t.status,
           t.ref_id, t.card_pan_masked, t.verify_attempts, t.next_verify_at, t.last_error,
           t.created_at, t.paid_at,
           p.title AS place_title, pl.title AS plan_title, pl.code AS plan_code, pl.duration_days AS plan_duration_days
    FROM transactions t
    LEFT JOIN places p ON p.id = t.place_id
    LEFT JOIN plans pl ON pl.id = t.plan_id
    WHERE t.owner_id = ?
    ORDER BY t.created_at DESC LIMIT 60
  `).all(ownerId);

  const subscriptions = db.prepare(`
    SELECT s.*, p.title AS place_title, pl.title AS plan_title, pl.code AS plan_code, pl.price_toman, pl.duration_days
    FROM subscriptions s
    LEFT JOIN places p ON p.id = s.place_id
    LEFT JOIN plans pl ON pl.id = s.plan_id
    WHERE s.owner_id = ?
    ORDER BY s.id DESC LIMIT 40
  `).all(ownerId);

  res.json({
    plans: listPlansWithFeatures(true),
    gateways: listPaymentGatewayStatuses(),
    transactions,
    subscriptions,
  });
});

/**
 * Owner Invoice Details (Strict IDOR protection: owner_id MUST match req.user.owner_id!)
 */
portalRouter.get('/transactions/:id/invoice', requireOwner(true), (req: AuthedRequest, res) => {
  const ownerId = req.user!.owner_id!;
  const txId = String(req.params.id || '').trim();

  const tx = db.prepare(`
    SELECT t.id, t.invoice_number, t.owner_id, t.place_id, t.plan_id, t.amount_toman, t.gateway,
           t.status, t.ref_id, t.card_pan_masked, t.created_at, t.paid_at, t.last_error,
           o.name AS owner_name, o.brand_name AS owner_brand, o.phone AS owner_phone, o.email AS owner_email,
           p.title AS place_title, p.place_type, p.address AS place_address
    FROM transactions t
    INNER JOIN owners o ON o.id = t.owner_id
    INNER JOIN places p ON p.id = t.place_id
    WHERE t.id = ? AND t.owner_id = ?
  `).get(txId, ownerId) as Record<string, unknown> | undefined;

  if (!tx) {
    res.status(404).json({ error: 'فاکتور مورد نظر یافت نشد یا متعلق به حساب شما نیست.' });
    return;
  }

  const plan = getPlanWithFeatures(Number(tx.plan_id));
  const site = getSiteSettings();

  res.json({
    invoice: {
      transaction_id: tx.id,
      invoice_number: tx.invoice_number,
      status: tx.status,
      gateway: tx.gateway,
      amount_toman: Number(tx.amount_toman),
      ref_id: tx.ref_id || '',
      card_pan_masked: tx.card_pan_masked || '',
      created_at: tx.created_at,
      paid_at: tx.paid_at,
      last_error: tx.last_error || '',
      seller: {
        name: site.site_title || 'کجاقم',
        tagline: site.site_tagline || 'مرجع کسب‌وکارهای شهر قم',
        phone: site.contact_phone || '',
        email: site.contact_email || '',
      },
      buyer: {
        name: tx.owner_name,
        brand_name: tx.owner_brand,
        phone: tx.owner_phone,
        email: tx.owner_email,
      },
      place: {
        id: Number(tx.place_id),
        title: tx.place_title,
        place_type: tx.place_type,
        address: tx.place_address,
      },
      plan: plan
        ? {
            id: plan.id,
            code: plan.code,
            title: plan.title,
            duration_days: plan.duration_days,
            features: plan.features,
          }
        : null,
    },
  });
});

/**
 * Per-Place Real Gateway Plan Checkout (Zarinpal v4 / Zibal v1)
 * - Price is ALWAYS derived on server from `plans` table (NEVER client amount!)
 * - Strictly requires real merchant keys in Vault or env (503 if missing; NEVER mock paid!)
 * - Generates HMAC-signed one-time callback URL stored hashed in DB
 */
const portalCheckoutSchema = z.object({
  place_id: z.coerce.number().int().positive(),
  plan_id: z.coerce.number().int().positive().optional(),
  plan_type: z.enum(['featured', 'vip']).optional(),
  gateway: z.enum(['zarinpal', 'zibal']).default('zarinpal'),
});

portalRouter.post('/checkout', requireOwner(false), rateLimit('portal_checkout', 10, 15 * 60 * 1000), async (req: AuthedRequest, res) => {
  const ownerId = req.user!.owner_id!;
  const parsed = portalCheckoutSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'انتخاب کسب‌وکار، پلن و درگاه پرداخت الزامی است.' });
    return;
  }

  let resolvedPlanId = parsed.data.plan_id || 0;
  if (!resolvedPlanId && parsed.data.plan_type) {
    const placeRow = db.prepare('SELECT place_type FROM places WHERE id = ? AND owner_id = ?').get(parsed.data.place_id, ownerId) as
      | { place_type: string }
      | undefined;
    if (!placeRow) {
      res.status(404).json({ error: 'کسب‌وکار انتخاب‌شده متعلق به شما نیست.' });
      return;
    }
    const scope = placeRow.place_type === 'online_business' ? 'online' : 'physical';
    const planRow = db
      .prepare(`SELECT id FROM plans WHERE place_scope = ? AND tier_level = ? AND is_active = 1 LIMIT 1`)
      .get(scope, parsed.data.plan_type) as { id: number } | undefined;
    if (planRow) resolvedPlanId = planRow.id;
  }

  if (!resolvedPlanId) {
    res.status(400).json({ error: 'لطفاً یک پلن فعال را انتخاب کنید.' });
    return;
  }

  const configuredOrigin = String(process.env.PUBLIC_APP_URL || '').trim();
  const publicOrigin =
    configuredOrigin && /^https?:\/\//i.test(configuredOrigin)
      ? configuredOrigin
      : `${req.protocol}://${req.get('host')}`;

  const idemHeader = String(req.headers['idempotency-key'] || '').trim().slice(0, 120) || undefined;

  try {
    const initiated = await initiatePlanTransaction({
      ownerId,
      placeId: parsed.data.place_id,
      planId: resolvedPlanId,
      gateway: parsed.data.gateway as PaymentGatewayCode,
      publicOrigin,
      idempotencyKey: idemHeader,
      actor: {
        userId: req.user!.id,
        role: req.user!.role,
        name: req.user!.name,
        ip: getClientIp(req),
      },
    });

    res.status(201).json({
      ok: true,
      transaction_id: initiated.transactionId,
      invoice_number: initiated.invoiceNumber,
      amount_toman: initiated.amountToman,
      gateway: initiated.gateway,
      authority: initiated.authority,
      payment_url: initiated.paymentUrl,
      replayed: Boolean(initiated.replayed),
      message: 'درخواست پرداخت ایجاد شد. در حال انتقال به درگاه بانکی...',
    });
  } catch (err) {
    if (err instanceof PaymentGatewayNotConfiguredError) {
      res.status(503).json({
        error: err.message,
        code: err.code,
        gateway: err.gateway,
      });
      return;
    }
    const status = (err as { status?: number })?.status || 502;
    res.status(status).json({
      error: err instanceof Error ? err.message : 'خطا در اتصال به درگاه پرداخت.',
    });
  }
});
