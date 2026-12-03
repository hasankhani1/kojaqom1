import crypto from 'node:crypto';
import { Router } from 'express';
import { hasAdminConfigured, hashPassword, normalizeIranMobile, verifyPassword } from '../auth.ts';
import {
  db,
  getEntitlementMatrix,
  getPlaceEntitlements,
  getSiteSettings,
  isPlaceOpenNow,
  logAudit,
  recomputePlaceRating,
  runMaintenanceSweep,
} from '../db.ts';
import { createLeadRecord, normalizeIranPhoneE164 } from '../leads.ts';
import {
  AuthedRequest,
  getClientIp,
  idempotencyGuard,
  noStoreCache,
  rateLimit,
  requireAuth,
  sanitizeExternalUrl,
} from '../middleware.ts';

export const publicRouter = Router();

// View dedup memory cache (IP + PlaceId -> expiresAt)
const viewDedup = new Map<string, number>();

function enrichPlace(row: Record<string, unknown>) {
  const ent = getPlaceEntitlements({
    place_type: String(row.place_type || 'business'),
    plan_type: String(row.plan_type || 'free'),
    promotion_expires_at: row.promotion_expires_at ? String(row.promotion_expires_at) : null,
  });
  const activeOffer = db.prepare(`
    SELECT id, title, discount_label, coupon_code, offer_scope, expires_at
    FROM offers
    WHERE place_id = ? AND status = 'active' AND expires_at >= date('now')
    ORDER BY expires_at ASC LIMIT 1
  `).get(row.id);

  return {
    ...row,
    is_open_now: isPlaceOpenNow(String(row.working_hours_json || '{}')),
    amenities: safeJsonParse<string[]>(row.amenities_json, []),
    gallery: safeJsonParse<string[]>(row.gallery_json, []),
    working_hours: safeJsonParse<Record<string, { open: string; close: string; closed: boolean }>>(row.working_hours_json, {}),
    effective_plan: ent.effectivePlan,
    blue_tick: Boolean(row.blue_tick) || Boolean(row.owner_verified) || ent.config.has_blue_tick_included,
    gold_tick: Boolean(row.gold_tick) || ent.config.has_gold_tick,
    active_offer: activeOffer || null,
  };
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

publicRouter.get('/bootstrap', (req: AuthedRequest, res) => {
  runMaintenanceSweep();
  const settings = getSiteSettings();
  const entitlements = getEntitlementMatrix();
  const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order ASC, name ASC').all();
  const neighborhoods = db.prepare('SELECT * FROM neighborhoods ORDER BY name ASC').all();

  const stats = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM places p LEFT JOIN owners o ON o.id = p.owner_id
       WHERE p.status = 'publish' AND p.visibility_status = 'public' AND COALESCE(o.is_blocked, 0) = 0 AND p.place_type != 'online_business') AS physical_count,
      (SELECT COUNT(*) FROM places p LEFT JOIN owners o ON o.id = p.owner_id
       WHERE p.status = 'publish' AND p.visibility_status = 'public' AND COALESCE(o.is_blocked, 0) = 0 AND p.place_type = 'online_business') AS online_count,
      (SELECT COUNT(*) FROM offers o INNER JOIN places p ON p.id = o.place_id LEFT JOIN owners ow ON ow.id = p.owner_id
       WHERE o.status = 'active' AND o.expires_at >= date('now') AND p.status = 'publish' AND p.visibility_status = 'public' AND COALESCE(ow.is_blocked, 0) = 0) AS active_offers_count,
      (SELECT COUNT(*) FROM reviews WHERE status = 'approved') AS reviews_count
  `).get();

  res.json({
    settings,
    entitlements,
    categories,
    neighborhoods,
    stats,
    adminSetupRequired: !hasAdminConfigured(),
    user: req.user || null,
  });
});

publicRouter.get('/places', (req: AuthedRequest, res) => {
  runMaintenanceSweep();
  const type = String(req.query.type || '');
  const q = String(req.query.q || '').trim();
  const category = String(req.query.category || '').trim();
  const neighborhood = String(req.query.neighborhood || '').trim();
  const deliveryScope = String(req.query.delivery_scope || '').trim();
  const sort = String(req.query.sort || 'featured');
  const vipOnly = req.query.vip === '1';
  const hasOffer = req.query.has_offer === '1';
  const verifiedOnly = req.query.verified === '1';
  const openNowOnly = req.query.open_now === '1';
  const page = Math.max(1, Number(req.query.page) || 1);
  const perPage = Math.min(48, Math.max(1, Number(req.query.per_page) || 12));

  const conditions: string[] = [
    `p.status = 'publish'`,
    `p.visibility_status = 'public'`,
    `COALESCE(o.is_blocked, 0) = 0`,
  ];
  const params: unknown[] = [];

  if (type === 'online') {
    conditions.push(`p.place_type = 'online_business'`);
  } else if (type === 'physical') {
    conditions.push(`p.place_type != 'online_business'`);
  } else if (['business', 'landmark', 'service', 'online_business'].includes(type)) {
    conditions.push(`p.place_type = ?`);
    params.push(type);
  }

  if (q) {
    conditions.push(`(p.title LIKE ? OR p.excerpt LIKE ? OR p.address LIKE ? OR c.name LIKE ? OR n.name LIKE ?)`);
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }

  if (category) {
    conditions.push(`c.slug = ?`);
    params.push(category);
  }

  if (neighborhood) {
    conditions.push(`n.slug = ?`);
    params.push(neighborhood);
  }

  if (['qom_only', 'qom_and_iran', 'digital_service'].includes(deliveryScope)) {
    conditions.push(`p.delivery_scope = ?`);
    params.push(deliveryScope);
  }

  if (vipOnly) {
    conditions.push(`p.is_promoted = 1`);
  }

  if (verifiedOnly) {
    conditions.push(`(p.blue_tick = 1 OR COALESCE(o.verified, 0) = 1)`);
  }

  if (hasOffer) {
    conditions.push(`EXISTS (SELECT 1 FROM offers ofr WHERE ofr.place_id = p.id AND ofr.status = 'active' AND ofr.expires_at >= date('now'))`);
  }

  let orderBy = `p.is_promoted DESC, p.is_featured DESC, p.rating DESC, p.id DESC`;
  if (sort === 'rating') orderBy = `p.rating DESC, p.reviews_count DESC, p.id DESC`;
  else if (sort === 'newest') orderBy = `p.id DESC`;
  else if (sort === 'views') orderBy = `p.views_count DESC, p.id DESC`;

  const whereSql = conditions.join(' AND ');
  const rows = db.prepare(`
    SELECT p.*, c.name AS category_name, c.slug AS category_slug,
           n.name AS neighborhood_name, n.slug AS neighborhood_slug,
           COALESCE(o.verified, 0) AS owner_verified, o.brand_name AS owner_brand
    FROM places p
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
    LEFT JOIN owners o ON o.id = p.owner_id
    WHERE ${whereSql}
    ORDER BY ${orderBy}
  `).all(...params) as Record<string, unknown>[];

  let enriched = rows.map(enrichPlace);
  if (openNowOnly) {
    enriched = enriched.filter((item) => item.is_open_now);
  }

  const total = enriched.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const offset = (page - 1) * perPage;
  const items = enriched.slice(offset, offset + perPage);

  res.json({ items, total, page, totalPages });
});

publicRouter.get('/places/map', (_req, res) => {
  runMaintenanceSweep();
  const rows = db.prepare(`
    SELECT p.id, p.slug, p.title, p.excerpt, p.place_type, p.address, p.phone,
           p.lat, p.lng, p.rating, p.cover_image, p.is_promoted, p.blue_tick, p.gold_tick,
           p.working_hours_json, p.plan_type, p.promotion_expires_at,
           c.name AS category_name, c.slug AS category_slug,
           n.name AS neighborhood_name, n.slug AS neighborhood_slug,
           COALESCE(o.verified, 0) AS owner_verified
    FROM places p
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
    LEFT JOIN owners o ON o.id = p.owner_id
    WHERE p.status = 'publish'
      AND p.visibility_status = 'public'
      AND COALESCE(o.is_blocked, 0) = 0
      AND (p.place_type != 'online_business' OR p.has_physical_address = 1)
    ORDER BY p.is_promoted DESC, p.rating DESC
  `).all() as Record<string, unknown>[];

  res.json({
    items: rows.map((r) => ({
      ...r,
      is_open_now: isPlaceOpenNow(String(r.working_hours_json || '{}')),
    })),
  });
});

publicRouter.get('/places/:slug', (req: AuthedRequest, res) => {
  runMaintenanceSweep();
  const slug = String(req.params.slug || '').trim();
  const row = db.prepare(`
    SELECT p.*, c.name AS category_name, c.slug AS category_slug,
           n.name AS neighborhood_name, n.slug AS neighborhood_slug,
           COALESCE(o.verified, 0) AS owner_verified,
           COALESCE(o.is_blocked, 0) AS owner_blocked,
           o.block_note AS owner_block_note,
           o.public_block_notice AS owner_public_notice,
           o.brand_name AS owner_brand
    FROM places p
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
    LEFT JOIN owners o ON o.id = p.owner_id
    WHERE p.slug = ? OR CAST(p.id AS TEXT) = ?
    LIMIT 1
  `).get(slug, slug) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'مکان یا کسب‌وکار مورد نظر یافت نشد.' });
    return;
  }

  const isStaff = Boolean(req.user?.is_staff);
  const ownerBlocked = Number(row.owner_blocked) === 1;
  const visStatus = String(row.visibility_status || 'public');
  const isUnavailable = row.status !== 'publish' || ownerBlocked || visStatus !== 'public';

  if (isUnavailable && !isStaff) {
    res.status(403).json({
      unavailable: true,
      reason: ownerBlocked ? 'business_blocked' : visStatus,
      title: ownerBlocked
        ? 'این کسب‌وکار در حال حاضر در دسترس نیست'
        : visStatus === 'page_blocked'
          ? 'صفحه نمایشی این کسب‌وکار مسدود شده است'
          : 'این کسب‌وکار موقتاً از نمایش عمومی مخفی شده است',
      notice: ownerBlocked
        ? String(row.owner_public_notice || 'نمایش عمومی صفحه این کسب‌وکار توسط مدیریت سامانه موقتاً متوقف شده است.')
        : String(row.visibility_notice || 'دسترسی عمومی به صفحه این کسب‌وکار توسط مدیریت سامانه محدود شده است.'),
      hidden_until: visStatus === 'temp_hidden' ? String(row.hidden_until || '') : '',
    });
    return;
  }

  // Record authentic view with 30-min IP dedup
  if (!isUnavailable) {
    const ip = getClientIp(req);
    const key = `${ip}:${row.id}`;
    const now = Date.now();
    if (!viewDedup.has(key) || (viewDedup.get(key) || 0) < now) {
      viewDedup.set(key, now + 30 * 60 * 1000);
      const today = new Date().toISOString().slice(0, 10);
      db.prepare('UPDATE places SET views_count = views_count + 1 WHERE id = ?').run(row.id);
      db.prepare(`
        INSERT INTO place_daily_stats (place_id, stat_date, views)
        VALUES (?, ?, 1)
        ON CONFLICT(place_id, stat_date) DO UPDATE SET views = views + 1
      `).run(row.id, today);
    }
  }

  const offers = db.prepare(`
    SELECT * FROM offers
    WHERE place_id = ? AND status = 'active' AND expires_at >= date('now')
    ORDER BY expires_at ASC
  `).all(row.id);

  const branches = row.owner_id
    ? db
        .prepare(`
          SELECT * FROM branches
          WHERE status = 'approved' AND (place_id = ? OR (place_id IS NULL AND owner_id = ?))
          ORDER BY is_primary DESC, id DESC
        `)
        .all(row.id, row.owner_id)
    : [];

  const reviews = db.prepare(`
    SELECT id, author_name, rating, body, owner_reply, owner_replied_at, created_at
    FROM reviews
    WHERE place_id = ? AND status = 'approved'
    ORDER BY id DESC LIMIT 40
  `).all(row.id);

  const relatedArticles = db.prepare(`
    SELECT id, slug, title, excerpt, category_label, cover_image, read_minutes, created_at
    FROM articles
    WHERE related_place_id = ?
    ORDER BY id DESC LIMIT 3
  `).all(row.id);

  const nearby = row.place_type !== 'online_business'
    ? db.prepare(`
        SELECT p.id, p.slug, p.title, p.rating, p.cover_image, p.lat, p.lng, n.name AS neighborhood_name
        FROM places p
        LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
        LEFT JOIN owners o ON o.id = p.owner_id
        WHERE p.id != ? AND p.status = 'publish' AND p.visibility_status = 'public'
          AND COALESCE(o.is_blocked, 0) = 0 AND p.place_type != 'online_business'
        ORDER BY ((p.lat - ?) * (p.lat - ?) + (p.lng - ?) * (p.lng - ?)) ASC
        LIMIT 4
      `).all(row.id, row.lat, row.lat, row.lng, row.lng)
    : [];

  // Strip confidential staff note from public payload
  const sanitized = { ...row };
  if (!isStaff) {
    delete sanitized.owner_block_note;
  }

  res.json({
    place: enrichPlace(sanitized),
    staff_preview: isStaff && isUnavailable ? {
      owner_blocked: ownerBlocked,
      visibility_status: visStatus,
      confidential_note: String(row.owner_block_note || ''),
      visibility_notice: String(row.visibility_notice || ''),
      hidden_until: String(row.hidden_until || ''),
    } : null,
    offers,
    branches,
    reviews,
    related_articles: relatedArticles,
    nearby,
  });
});

publicRouter.post('/places/:id/track', rateLimit('track_metric', 60, 5 * 60 * 1000), (req, res) => {
  const placeId = Number(req.params.id);
  const metric = String(req.body?.metric || '');
  const columnMap: Record<string, string> = {
    phone: 'phone_clicks',
    map: 'map_clicks',
    social: 'social_clicks',
  };
  const col = columnMap[metric];
  if (!placeId || !col) {
    res.status(400).json({ error: 'نوع متریک نامعتبر است.' });
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  db.prepare(`UPDATE places SET ${col} = ${col} + 1 WHERE id = ?`).run(placeId);
  db.prepare(`
    INSERT INTO place_daily_stats (place_id, stat_date, ${col})
    VALUES (?, ?, 1)
    ON CONFLICT(place_id, stat_date) DO UPDATE SET ${col} = ${col} + 1
  `).run(placeId, today);
  res.json({ ok: true });
});

publicRouter.post('/places/:id/reviews', requireAuth, rateLimit('submit_review', 5, 15 * 60 * 1000), (req: AuthedRequest, res) => {
  const placeId = Number(req.params.id);
  const rating = Math.round(Number(req.body?.rating || 0));
  const body = String(req.body?.body || '').trim();

  if (!placeId || rating < 1 || rating > 5 || body.length < 6 || body.length > 1200) {
    res.status(400).json({ error: 'امتیاز (۱ تا ۵) و متن دیدگاه (حداقل ۶ کاراکتر) الزامی است.' });
    return;
  }

  const place = db.prepare(`SELECT id, status, visibility_status FROM places WHERE id = ?`).get(placeId) as
    | { id: number; status: string; visibility_status: string }
    | undefined;
  if (!place || place.status !== 'publish' || place.visibility_status !== 'public') {
    res.status(404).json({ error: 'مکان مورد نظر در دسترس نیست.' });
    return;
  }

  const dup = db.prepare(`SELECT id FROM reviews WHERE place_id = ? AND user_id = ?`).get(placeId, req.user!.id);
  if (dup) {
    res.status(409).json({ error: 'شما قبلاً برای این کسب‌وکار دیدگاه و امتیاز ثبت کرده‌اید.' });
    return;
  }

  const info = db.prepare(`
    INSERT INTO reviews (place_id, user_id, author_name, rating, body, status)
    VALUES (?, ?, ?, ?, ?, 'approved')
  `).run(placeId, req.user!.id, req.user!.name, rating, body);

  recomputePlaceRating(placeId);
  res.status(201).json({
    ok: true,
    review: db.prepare('SELECT * FROM reviews WHERE id = ?').get(info.lastInsertRowid),
  });
});

publicRouter.get('/offers', (req, res) => {
  runMaintenanceSweep();
  const scope = String(req.query.scope || '');
  let scopeSql = '';
  if (scope === 'in_person') scopeSql = `AND o.offer_scope IN ('in_person', 'both')`;
  else if (scope === 'online') scopeSql = `AND o.offer_scope IN ('online', 'both')`;

  const items = db.prepare(`
    SELECT o.*, p.title AS place_title, p.slug AS place_slug, p.place_type,
           p.blue_tick, p.gold_tick, COALESCE(ow.verified, 0) AS owner_verified
    FROM offers o
    INNER JOIN places p ON p.id = o.place_id
    LEFT JOIN owners ow ON ow.id = p.owner_id
    WHERE o.status = 'active'
      AND COALESCE(o.starts_at, date('now')) <= date('now')
      AND COALESCE(o.ends_at, o.expires_at) >= date('now')
      AND p.status = 'publish' AND p.visibility_status = 'public' AND COALESCE(ow.is_blocked, 0) = 0
      ${scopeSql}
    ORDER BY COALESCE(o.ends_at, o.expires_at) ASC, o.id DESC
    LIMIT 40
  `).all();

  res.json({ items });
});

publicRouter.post('/offers/:id/copy', rateLimit('copy_offer', 40, 5 * 60 * 1000), (req, res) => {
  const offerId = Number(req.params.id);
  if (offerId > 0) {
    db.prepare('UPDATE offers SET usage_clicks = usage_clicks + 1 WHERE id = ?').run(offerId);
  }
  res.json({ ok: true });
});

publicRouter.get('/events', (_req, res) => {
  const items = db.prepare(`
    SELECT e.*, p.title AS related_place_title, p.slug AS related_place_slug
    FROM events e
    LEFT JOIN places p ON p.id = e.related_place_id
    WHERE COALESCE(e.publish_status, 'published') = 'published'
    ORDER BY e.event_date ASC, e.id DESC
  `).all();
  res.json({ items });
});

publicRouter.get('/articles', (_req, res) => {
  const items = db.prepare(`
    SELECT a.*, p.title AS related_place_title, p.slug AS related_place_slug
    FROM articles a
    LEFT JOIN places p ON p.id = a.related_place_id
    WHERE COALESCE(a.status, 'published') = 'published'
    ORDER BY a.id DESC
  `).all();
  res.json({ items });
});

publicRouter.get('/collections', (_req, res) => {
  const cols = db
    .prepare(`SELECT * FROM collections WHERE COALESCE(status, 'published') = 'published' ORDER BY id ASC`)
    .all() as Record<string, unknown>[];
  const enriched = cols.map((col) => {
    const ids = safeJsonParse<number[]>(col.place_ids_json, []);
    let places: Record<string, unknown>[] = [];
    if (ids.length > 0) {
      const placeholders = ids.map(() => '?').join(',');
      places = db.prepare(`
        SELECT p.id, p.slug, p.title, p.excerpt, p.place_type, p.cover_image, p.rating,
               c.name AS category_name, n.name AS neighborhood_name
        FROM places p
        LEFT JOIN categories c ON c.id = p.category_id
        LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
        LEFT JOIN owners o ON o.id = p.owner_id
        WHERE p.id IN (${placeholders}) AND p.status = 'publish' AND p.visibility_status = 'public' AND COALESCE(o.is_blocked, 0) = 0
      `).all(...ids) as Record<string, unknown>[];
    }
    return { ...col, places };
  });
  res.json({ items: enriched });
});

publicRouter.post('/leads', rateLimit('submit_lead', 5, 15 * 60 * 1000), idempotencyGuard, (req: AuthedRequest, res) => {
  const settings = getSiteSettings();
  if (!settings.enable_submissions) {
    res.status(403).json({ error: 'ثبت درخواست جدید موقتاً توسط مدیریت غیرفعال شده است.' });
    return;
  }

  const business_name = String(req.body?.business_name || '').trim();
  const place_type = ['business', 'online_business', 'landmark', 'service'].includes(req.body?.place_type)
    ? req.body.place_type
    : 'business';
  const category_slug = String(req.body?.category || '').trim();
  const neighborhood_slug = String(req.body?.neighborhood || '').trim();
  const owner_name = String(req.body?.owner_name || '').trim();
  const phoneE164 = normalizeIranPhoneE164(String(req.body?.phone || ''));
  const address = String(req.body?.address || '').trim();
  const description = String(req.body?.description || '').trim();
  const website = sanitizeExternalUrl(req.body?.website);
  const instagram = String(req.body?.instagram || '').trim().replace(/^@/, '');
  const eitaa = String(req.body?.eitaa || '').trim().replace(/^@/, '');
  const telegram = String(req.body?.telegram || '').trim().replace(/^@/, '');
  const delivery_scope = String(req.body?.delivery_scope || '').trim();
  const has_physical_address = place_type === 'online_business' ? (req.body?.has_physical_address ? 1 : 0) : 1;
  const lat = Number(req.body?.lat) || 34.6416;
  const lng = Number(req.body?.lng) || 50.8789;
  const requested_plan = ['featured', 'vip'].includes(req.body?.requested_plan) ? req.body.requested_plan : '';

  if (business_name.length < 2 || owner_name.length < 2 || !phoneE164) {
    res.status(400).json({ error: 'نام کسب‌وکار، نام مالک/رابط و شماره تماس معتبر ایران الزامی است.' });
    return;
  }
  if (place_type === 'online_business' && !website && !instagram && !eitaa && !telegram) {
    res.status(400).json({ error: 'برای کسب‌وکار آنلاین وارد کردن حداقل یکی از کانال‌های وب‌سایت، اینستاگرام، ایتا یا تلگرام الزامی است.' });
    return;
  }
  if (place_type !== 'online_business' && address.length < 5) {
    res.status(400).json({ error: 'وارد کردن نشانی دقیق برای کسب‌وکارهای حضوری الزامی است.' });
    return;
  }

  try {
    const created = createLeadRecord(
      {
        business_name,
        place_type,
        category_slug,
        neighborhood_slug,
        owner_name,
        phone: phoneE164,
        address,
        description,
        website,
        instagram,
        eitaa,
        telegram,
        delivery_scope,
        has_physical_address,
        lat,
        lng,
        requested_plan,
        source: 'form',
      },
      {
        userId: req.user?.id,
        role: req.user?.role || 'public',
        name: owner_name,
        ip: getClientIp(req),
      }
    );

    res.status(201).json({
      ok: true,
      lead_id: created.id,
      lead_uuid: created.uuid,
      message: 'درخواست ثبت کسب‌وکار شما با موفقیت در صف بررسی تیم کجاقم ثبت شد.',
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'خطا در ثبت درخواست.' });
  }
});

publicRouter.post('/contact', rateLimit('contact_form', 5, 15 * 60 * 1000), idempotencyGuard, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const contact_info = String(req.body?.contact_info || '').trim();
  const subject = String(req.body?.subject || '').trim();
  const message = String(req.body?.message || '').trim();

  if (name.length < 2 || contact_info.length < 4 || message.length < 8) {
    res.status(400).json({ error: 'لطفاً نام، راه ارتباطی و متن پیام (حداقل ۸ کاراکتر) را کامل وارد کنید.' });
    return;
  }

  db.prepare(`
    INSERT INTO contact_messages (name, contact_info, subject, message)
    VALUES (?, ?, ?, ?)
  `).run(name, contact_info, subject || 'پیام عمومی از فرم تماس', message);

  res.status(201).json({ ok: true, message: 'پیام شما با موفقیت ارسال شد و در CRM کجاقم ثبت گردید.' });
});

publicRouter.post('/places/:id/report-error', rateLimit('error_report', 5, 15 * 60 * 1000), (req: AuthedRequest, res) => {
  const placeId = Number(req.params.id);
  const reason = String(req.body?.reason || '').trim();
  const details = String(req.body?.details || '').trim();
  const place = db.prepare('SELECT id, title FROM places WHERE id = ?').get(placeId) as { id: number; title: string } | undefined;

  if (!place || details.length < 5) {
    res.status(400).json({ error: 'لطفاً توضیحات اصلاحی را به‌طور دقیق وارد کنید.' });
    return;
  }

  const info = db.prepare(`
    INSERT INTO tickets (owner_id, reporter_user_id, place_id, subject, category, priority, status)
    VALUES (NULL, ?, ?, ?, 'error_report', 'normal', 'open')
  `).run(req.user?.id ?? null, placeId, `پیشنهاد اصلاح اطلاعات: ${place.title} (${reason || 'اصلاحیه'})`);

  const tid = Number(info.lastInsertRowid);
  db.prepare(`
    INSERT INTO ticket_messages (ticket_id, sender_user_id, sender_role, sender_name, body)
    VALUES (?, ?, 'citizen', ?, ?)
  `).run(tid, req.user?.id ?? null, req.user?.name || 'کاربر مهمان', `${reason ? `موضوع: ${reason}\n` : ''}${details}`);

  res.status(201).json({ ok: true, ticket_id: tid, message: 'گزارش اصلاح اطلاعات شما ثبت شد و توسط تیم تحریریه بررسی می‌گردد.' });
});

publicRouter.post('/places/:id/claim', rateLimit('claim_place', 4, 30 * 60 * 1000), (req: AuthedRequest, res) => {
  const placeId = Number(req.params.id);
  const owner_name = String(req.body?.owner_name || '').trim();
  const phoneE164 = normalizeIranPhoneE164(String(req.body?.phone || ''));
  const notes = String(req.body?.notes || '').trim();

  const place = db.prepare('SELECT id, title, owner_id FROM places WHERE id = ?').get(placeId) as
    | { id: number; title: string; owner_id: number | null }
    | undefined;
  if (!place) {
    res.status(404).json({ error: 'کسب‌وکار یافت نشد.' });
    return;
  }
  if (place.owner_id) {
    res.status(409).json({ error: 'این کسب‌وکار قبلاً مالک تاییدشده دارد.' });
    return;
  }
  if (owner_name.length < 2 || !phoneE164) {
    res.status(400).json({ error: 'نام مالک و شماره تماس معتبر ایران الزامی است.' });
    return;
  }

  // Prevent duplicate open claim for the same place
  const dupClaim = db.prepare(`
    SELECT id FROM ownership_claims WHERE place_id = ? AND status = 'pending'
    UNION ALL
    SELECT id FROM tickets WHERE place_id = ? AND category = 'claim' AND status != 'closed'
    LIMIT 1
  `).get(placeId, placeId);
  if (dupClaim) {
    res.status(409).json({ error: 'یک درخواست احراز مالکیت باز برای این کسب‌وکار در حال بررسی است.' });
    return;
  }

  const claimUuid = crypto.randomUUID();
  const created = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO tickets (owner_id, reporter_user_id, place_id, subject, category, priority, status)
      VALUES (NULL, ?, ?, ?, 'claim', 'normal', 'open')
    `).run(req.user?.id ?? null, placeId, `درخواست احراز مالکیت: ${place.title}`);

    const tid = Number(info.lastInsertRowid);
    db.prepare(`
      INSERT INTO ticket_messages (ticket_id, sender_user_id, sender_role, sender_name, body)
      VALUES (?, ?, 'citizen', ?, ?)
    `).run(tid, req.user?.id ?? null, owner_name, `شماره تماس جهت احراز هویت: ${phoneE164}\n${notes}`);

    const claimInfo = db.prepare(`
      INSERT INTO ownership_claims (uuid, place_id, claimant_user_id, claimant_name, claimant_phone_e164, evidence_note, status, ticket_id)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
    `).run(claimUuid, placeId, req.user?.id ?? null, owner_name, phoneE164, notes, tid);

    return { tid, claimId: Number(claimInfo.lastInsertRowid) };
  })();

  logAudit({
    actorUserId: req.user?.id,
    actorRole: req.user?.role || 'public',
    actorName: owner_name,
    action: 'ownership_claim_submitted',
    refType: 'claim',
    refId: claimUuid,
    details: `ادعای مالکیت برای «${place.title}»`,
    ip: getClientIp(req),
  });

  res.status(201).json({
    ok: true,
    ticket_id: created.tid,
    claim_id: created.claimId,
    claim_uuid: claimUuid,
    message: 'درخواست احراز مالکیت شما ثبت شد؛ کارشناسان ما با شما تماس می‌گیرند.',
  });
});

// ================= Authenticated Citizen Routes =================
publicRouter.get('/user/bookmarks', noStoreCache, requireAuth, (req: AuthedRequest, res) => {
  const rows = db.prepare(`
    SELECT p.id, p.slug, p.title, p.excerpt, p.place_type, p.cover_image, p.rating,
           c.name AS category_name, n.name AS neighborhood_name
    FROM bookmarks b
    INNER JOIN places p ON p.id = b.place_id
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
    LEFT JOIN owners o ON o.id = p.owner_id
    WHERE b.user_id = ? AND p.status = 'publish' AND p.visibility_status = 'public' AND COALESCE(o.is_blocked, 0) = 0
    ORDER BY b.id DESC
  `).all(req.user!.id);
  res.json({ items: rows });
});

publicRouter.post('/user/bookmarks/:placeId', noStoreCache, requireAuth, (req: AuthedRequest, res) => {
  const placeId = Number(req.params.placeId);
  const existing = db.prepare('SELECT id FROM bookmarks WHERE user_id = ? AND place_id = ?').get(req.user!.id, placeId);
  if (existing) {
    db.prepare('DELETE FROM bookmarks WHERE user_id = ? AND place_id = ?').run(req.user!.id, placeId);
    db.prepare('UPDATE places SET bookmarks_count = MAX(0, bookmarks_count - 1) WHERE id = ?').run(placeId);
    res.json({ bookmarked: false });
  } else {
    db.prepare('INSERT OR IGNORE INTO bookmarks (user_id, place_id) VALUES (?, ?)').run(req.user!.id, placeId);
    db.prepare('UPDATE places SET bookmarks_count = bookmarks_count + 1 WHERE id = ?').run(placeId);
    res.json({ bookmarked: true });
  }
});

publicRouter.get('/user/profile', noStoreCache, requireAuth, (req: AuthedRequest, res) => {
  const reviews = db.prepare(`
    SELECT r.*, p.title AS place_title, p.slug AS place_slug
    FROM reviews r
    INNER JOIN places p ON p.id = r.place_id
    WHERE r.user_id = ?
    ORDER BY r.id DESC LIMIT 20
  `).all(req.user!.id);

  const ticketsCount = (db.prepare(`
    SELECT COUNT(*) AS cnt FROM tickets WHERE reporter_user_id = ?
  `).get(req.user!.id) as { cnt: number }).cnt;

  res.json({ user: req.user, reviews, tickets_count: ticketsCount });
});

publicRouter.patch('/user/profile', noStoreCache, requireAuth, (req: AuthedRequest, res) => {
  const name = String(req.body?.name || '').trim();
  const rawPhone = String(req.body?.phone || '').trim();
  const currentPassword = String(req.body?.current_password || '');
  const newPassword = String(req.body?.new_password || '');

  if (name.length < 2) {
    res.status(400).json({ error: 'نام نمایشی باید حداقل ۲ کاراکتر باشد.' });
    return;
  }

  let phone = req.user!.phone;
  if (rawPhone) {
    const norm = normalizeIranMobile(rawPhone);
    if (!norm) {
      res.status(400).json({ error: 'فرمت شماره موبایل معتبر نیست.' });
      return;
    }
    phone = norm;
  }

  db.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?').run(name, phone, req.user!.id);

  if (newPassword) {
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'رمز عبور جدید باید حداقل ۸ کاراکتر باشد.' });
      return;
    }
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as { password_hash: string };
    if (!verifyPassword(currentPassword, row.password_hash)) {
      res.status(400).json({ error: 'رمز عبور فعلی اشتباه است.' });
      return;
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), req.user!.id);
  }

  res.json({ ok: true, message: 'مشخصات حساب کاربری با موفقیت به‌روزرسانی شد.' });
});

publicRouter.get('/user/tickets', noStoreCache, requireAuth, (req: AuthedRequest, res) => {
  const tickets = db.prepare(`
    SELECT t.*, p.title AS place_title, p.slug AS place_slug
    FROM tickets t
    LEFT JOIN places p ON p.id = t.place_id
    WHERE t.reporter_user_id = ?
    ORDER BY t.updated_at DESC, t.id DESC
  `).all(req.user!.id) as Record<string, unknown>[];

  const withMsgs = tickets.map((tk) => ({
    ...tk,
    messages: db.prepare('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY id ASC').all(tk.id),
  }));

  res.json({ items: withMsgs });
});

publicRouter.post('/user/tickets', noStoreCache, requireAuth, rateLimit('user_ticket', 8, 15 * 60 * 1000), idempotencyGuard, (req: AuthedRequest, res) => {
  const subject = String(req.body?.subject || '').trim();
  const category = req.body?.category === 'violation_report' ? 'violation_report' : 'support';
  const placeId = req.body?.place_id ? Number(req.body.place_id) : null;
  const body = String(req.body?.body || '').trim();

  if (subject.length < 3 || body.length < 10) {
    res.status(400).json({ error: 'موضوع تیکت (حداقل ۳ کاراکتر) و شرح کامل (حداقل ۱۰ کاراکتر) الزامی است.' });
    return;
  }

  if (category === 'violation_report' && !placeId) {
    res.status(400).json({ error: 'برای ثبت گزارش تخلف، انتخاب کسب‌وکار مربوطه الزامی است.' });
    return;
  }

  const info = db.prepare(`
    INSERT INTO tickets (uuid, owner_id, reporter_user_id, place_id, subject, category, priority, status)
    VALUES (?, NULL, ?, ?, ?, ?, ?, 'open')
  `).run(crypto.randomUUID(), req.user!.id, placeId, subject, category, category === 'violation_report' ? 'urgent' : 'normal');

  const tid = Number(info.lastInsertRowid);
  db.prepare(`
    INSERT INTO ticket_messages (ticket_id, sender_user_id, sender_role, sender_name, body)
    VALUES (?, ?, 'citizen', ?, ?)
  `).run(tid, req.user!.id, req.user!.name, body);

  if (category === 'violation_report' && placeId) {
    db.prepare(`
      INSERT INTO violation_reports (uuid, target_type, target_id, place_id, ticket_id, reporter_user_id, reporter_name, reason_code, reason_details, status)
      VALUES (?, 'place', ?, ?, ?, ?, ?, ?, ?, 'open')
    `).run(crypto.randomUUID(), placeId, placeId, tid, req.user!.id, req.user!.name, 'other', `${subject}\n${body}`);
  }

  logAudit({
    actorUserId: req.user!.id,
    actorName: req.user!.name,
    action: category === 'violation_report' ? 'violation_report_created' : 'citizen_ticket_created',
    refType: 'ticket',
    refId: tid,
    details: subject,
    ip: getClientIp(req),
  });

  res.status(201).json({ ok: true, ticket_id: tid, message: 'تیکت شما با موفقیت ثبت شد و قابل پیگیری است.' });
});

publicRouter.post('/reports', noStoreCache, requireAuth, rateLimit('submit_report', 8, 15 * 60 * 1000), (req: AuthedRequest, res) => {
  const targetType = ['place', 'review', 'offer', 'branch'].includes(req.body?.target_type) ? req.body.target_type : 'place';
  const targetId = Number(req.body?.target_id || 0);
  const reasonCode = ['inaccurate_info', 'closed_business', 'fraud', 'inappropriate', 'spam', 'other'].includes(req.body?.reason_code)
    ? req.body.reason_code
    : 'other';
  const reasonDetails = String(req.body?.reason_details || '').trim().slice(0, 1500);

  if (!targetId || reasonDetails.length < 6) {
    res.status(400).json({ error: 'شناسه مورد گزارش و شرح دقیق تخلف (حداقل ۶ کاراکتر) الزامی است.' });
    return;
  }

  let resolvedPlaceId: number | null = targetType === 'place' ? targetId : null;
  if (targetType === 'review') {
    const rev = db.prepare('SELECT place_id FROM reviews WHERE id = ?').get(targetId) as { place_id: number } | undefined;
    if (!rev) {
      res.status(404).json({ error: 'دیدگاه مورد نظر یافت نشد.' });
      return;
    }
    resolvedPlaceId = rev.place_id;
  } else if (targetType === 'offer') {
    const off = db.prepare('SELECT place_id FROM offers WHERE id = ?').get(targetId) as { place_id: number } | undefined;
    if (!off) {
      res.status(404).json({ error: 'تخفیف مورد نظر یافت نشد.' });
      return;
    }
    resolvedPlaceId = off.place_id;
  }

  const reportUuid = crypto.randomUUID();
  const info = db.prepare(`
    INSERT INTO violation_reports (
      uuid, target_type, target_id, place_id, reporter_user_id, reporter_name, reason_code, reason_details, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open')
  `).run(reportUuid, targetType, targetId, resolvedPlaceId, req.user!.id, req.user!.name, reasonCode, reasonDetails);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'violation_report_submitted',
    refType: 'violation_report',
    refId: reportUuid,
    details: `گزارش تخلف روی ${targetType}:${targetId} (${reasonCode})`,
    ip: getClientIp(req),
  });

  res.status(201).json({
    ok: true,
    id: Number(info.lastInsertRowid),
    uuid: reportUuid,
    message: 'گزارش تخلف با موفقیت ثبت شد و توسط کارشناسان نظارت بررسی می‌شود.',
  });
});

publicRouter.post('/user/tickets/:id/reply', noStoreCache, requireAuth, rateLimit('ticket_reply', 15, 10 * 60 * 1000), (req: AuthedRequest, res) => {
  const tid = Number(req.params.id);
  const body = String(req.body?.body || '').trim();
  if (body.length < 2) {
    res.status(400).json({ error: 'متن پاسخ نمی‌تواند خالی باشد.' });
    return;
  }
  const tk = db.prepare('SELECT id, reporter_user_id, status FROM tickets WHERE id = ?').get(tid) as
    | { id: number; reporter_user_id: number | null; status: string }
    | undefined;
  if (!tk || tk.reporter_user_id !== req.user!.id) {
    res.status(404).json({ error: 'تیکت یافت نشد.' });
    return;
  }
  if (tk.status === 'closed') {
    res.status(400).json({ error: 'این تیکت بسته شده است.' });
    return;
  }

  db.prepare(`
    INSERT INTO ticket_messages (ticket_id, sender_user_id, sender_role, sender_name, body)
    VALUES (?, ?, 'citizen', ?, ?)
  `).run(tid, req.user!.id, req.user!.name, body);
  db.prepare(`UPDATE tickets SET status = 'open', updated_at = datetime('now') WHERE id = ?`).run(tid);
  res.json({ ok: true });
});
