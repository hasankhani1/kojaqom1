import crypto from 'node:crypto';
import { Router } from 'express';
import { hasAdminConfigured, hashPassword, normalizeIranMobile, revokeAllUserSessions, verifyPassword } from '../auth.ts';
import { getPublicCaptchaConfig, issueInternalCaptchaChallenge, requirePublicCaptcha } from '../captcha.ts';
import {
  db,
  getCrmSystemSettings,
  getEntitlementMatrix,
  getPlaceEntitlements,
  getSiteSettings,
  isPlaceOpenNow,
  logAudit,
  recomputePlaceRating,
  runMaintenanceSweep,
} from '../db.ts';
import { getFieldRegistryTree, getPlaceFieldValuesMap } from '../fieldRegistry.ts';
import { resolvePlaceLocalizedContent } from '../knowledge.ts';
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

const PUBLIC_PLACE_VISIBLE_SQL = `
  p.status IN ('publish', 'published')
  AND p.visibility_status = 'public'
  AND COALESCE(o.is_blocked, 0) = 0
  AND (COALESCE(p.content_layer, 'commercial') != 'knowledge' OR COALESCE(p.editorial_status, 'published') = 'published')
`;

const PERSONA_KINDS: Record<string, string[]> = {
  pilgrim: ['religious', 'hospitality', 'shopping', 'service'],
  tourist: ['historic', 'cultural', 'nature', 'religious', 'hospitality'],
  resident: ['service', 'shopping', 'hospitality', 'nature', 'online_business'],
  student: ['education', 'cultural', 'religious', 'hospitality'],
  family: ['nature', 'cultural', 'hospitality', 'shopping'],
};

const PLACE_PUBLIC_COLS = `
  p.id, p.uuid, p.slug, p.title, p.excerpt, p.description, p.place_type,
  p.kind_id, p.subkind_id, COALESCE(p.content_layer, 'commercial') AS content_layer,
  p.organization_id, COALESCE(p.editorial_status, 'published') AS editorial_status,
  p.last_verified_at, p.verified_by,
  p.category_id, p.neighborhood_id, p.owner_id, p.address, p.phone,
  p.website, p.instagram, p.telegram, p.whatsapp, p.eitaa,
  p.delivery_scope, p.has_physical_address, p.lat, p.lng, p.price_level,
  p.working_hours_json, p.amenities_json, p.cover_image, p.gallery_json,
  p.rating, p.reviews_count, p.status, p.visibility_status, p.visibility_notice,
  p.hidden_until, p.is_featured, p.is_promoted, p.plan_type, p.promotion_expires_at,
  p.blue_tick, p.gold_tick, p.views_count, p.phone_clicks, p.map_clicks,
  p.social_clicks, p.bookmarks_count, p.created_at, p.updated_at
`;

interface ActiveOfferSummary {
  id: number;
  uuid: string | null;
  place_id: number;
  title: string;
  discount_label: string;
  coupon_code: string;
  offer_scope: string;
  expires_at: string;
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Batch-load the earliest active offer per place_id in a single query (eliminates N+1 queries).
 */
function batchLoadActiveOffers(placeIds: number[]): Map<number, Omit<ActiveOfferSummary, 'place_id'>> {
  const map = new Map<number, Omit<ActiveOfferSummary, 'place_id'>>();
  if (placeIds.length === 0) return map;
  const uniqueIds = Array.from(new Set(placeIds));
  const placeholders = uniqueIds.map(() => '?').join(',');
  const rows = db
    .prepare(`
      SELECT id, uuid, place_id, title, discount_label, coupon_code, offer_scope, expires_at
      FROM offers
      WHERE place_id IN (${placeholders})
        AND status = 'active'
        AND COALESCE(starts_at, date('now')) <= date('now')
        AND COALESCE(ends_at, expires_at) >= date('now')
      ORDER BY COALESCE(ends_at, expires_at) ASC, id ASC
    `)
    .all(...uniqueIds) as ActiveOfferSummary[];

  for (const r of rows) {
    if (!map.has(r.place_id)) {
      map.set(r.place_id, {
        id: r.id,
        uuid: r.uuid,
        title: r.title,
        discount_label: r.discount_label,
        coupon_code: r.coupon_code,
        offer_scope: r.offer_scope,
        expires_at: r.expires_at,
      });
    }
  }
  return map;
}

function enrichPlace(
  row: Record<string, unknown>,
  offerMap: Map<number, Omit<ActiveOfferSummary, 'place_id'>>,
  locale: 'fa' | 'ar' | 'en' = 'fa'
) {
  const ent = getPlaceEntitlements({
    place_type: String(row.place_type || 'business'),
    plan_type: String(row.plan_type || 'free'),
    promotion_expires_at: row.promotion_expires_at ? String(row.promotion_expires_at) : null,
  });

  const contentLayer = String(row.content_layer || 'commercial');
  const kindCode = String(row.kind_code || '');
  const allowCommercialAds =
    contentLayer !== 'knowledge' &&
    kindCode !== 'religious' &&
    (row.allow_commercial_ads === undefined || row.allow_commercial_ads === null || Number(row.allow_commercial_ads) === 1);

  const isSponsored = allowCommercialAds && (Number(row.is_promoted) === 1 || ent.effectivePlan === 'vip');

  let localizedTitle = String(row.title || '');
  let localizedExcerpt = String(row.excerpt || '');
  let localizedDescription = String(row.description || '');
  let localeUsed: 'fa' | 'ar' | 'en' = 'fa';
  let fallbackToFa = false;

  if (contentLayer === 'knowledge' && locale !== 'fa') {
    const loc = resolvePlaceLocalizedContent(
      db,
      {
        id: Number(row.id),
        title: localizedTitle,
        excerpt: localizedExcerpt,
        description: localizedDescription,
      },
      locale
    );
    localizedTitle = loc.title;
    localizedExcerpt = loc.excerpt;
    localizedDescription = loc.description;
    localeUsed = loc.localeUsed;
    fallbackToFa = loc.fallbackToFa;
  }

  return {
    ...row,
    title: localizedTitle,
    excerpt: localizedExcerpt,
    description: localizedDescription,
    locale_used: localeUsed,
    fallback_to_fa: fallbackToFa,
    content_layer: contentLayer,
    allow_commercial_ads: allowCommercialAds,
    strict_moderation: Number(row.strict_moderation || 0) === 1 || kindCode === 'religious',
    is_sponsored: isSponsored,
    sponsored_label: isSponsored ? 'پیشنهاد ویژه / حمایت‌شده' : '',
    is_promoted: allowCommercialAds ? Number(row.is_promoted || 0) : 0,
    is_open_now: isPlaceOpenNow(String(row.working_hours_json || '{}')),
    amenities: safeJsonParse<string[]>(row.amenities_json, []),
    gallery: safeJsonParse<string[]>(row.gallery_json, []),
    working_hours: safeJsonParse<Record<string, { open: string; close: string; closed: boolean }>>(
      row.working_hours_json,
      {}
    ),
    effective_plan: allowCommercialAds ? ent.effectivePlan : 'free',
    blue_tick: Boolean(row.blue_tick) || Boolean(row.owner_verified) || (allowCommercialAds && ent.config.has_blue_tick_included),
    gold_tick: allowCommercialAds && (Boolean(row.gold_tick) || ent.config.has_gold_tick),
    active_offer: allowCommercialAds ? offerMap.get(Number(row.id)) || null : null,
  };
}

function recordZeroResultSearch(queryText: string, locale: string, layerFilter: string, kindCode: string): void {
  const cleaned = queryText.trim().slice(0, 120);
  if (cleaned.length < 2) return;
  const normalized = cleaned.toLowerCase().replace(/\s+/g, ' ');
  try {
    db.prepare(`
      INSERT INTO search_zero_results (query_text, normalized_query, locale, layer_filter, kind_code, hit_count, last_searched_at)
      VALUES (?, ?, ?, ?, ?, 1, datetime('now'))
      ON CONFLICT(normalized_query) DO UPDATE SET
        hit_count = hit_count + 1,
        locale = excluded.locale,
        layer_filter = excluded.layer_filter,
        kind_code = excluded.kind_code,
        last_searched_at = datetime('now')
    `).run(cleaned, normalized, locale, layerFilter, kindCode);
  } catch {
    // Non-fatal analytics write
  }
}

/**
 * Haversine distance in kilometers between two WGS84 coordinates.
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function computeBoundingBox(lat: number, lng: number, radiusKm: number): {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
} {
  const latDelta = radiusKm / 111.32;
  const cosLat = Math.max(0.1, Math.cos((lat * Math.PI) / 180));
  const lngDelta = radiusKm / (111.32 * cosLat);
  return {
    minLat: lat - latDelta,
    maxLat: lat + latDelta,
    minLng: lng - lngDelta,
    maxLng: lng + lngDelta,
  };
}

interface PlaceCursor {
  s: string; // sort mode
  id: number;
  v1?: number;
  v2?: number;
  v3?: number;
}

function encodeCursor(cursor: PlaceCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeCursor(raw: string, expectedSort: string): PlaceCursor | null {
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as PlaceCursor;
    if (!parsed || parsed.s !== expectedSort || !Number.isInteger(parsed.id) || parsed.id <= 0) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function buildPlaceCursorFromRow(row: Record<string, unknown>, sort: string): string {
  const id = Number(row.id);
  if (sort === 'newest') {
    return encodeCursor({ s: sort, id });
  }
  if (sort === 'rating') {
    return encodeCursor({ s: sort, id, v1: Number(row.rating || 0), v2: Number(row.reviews_count || 0) });
  }
  if (sort === 'views') {
    return encodeCursor({ s: sort, id, v1: Number(row.views_count || 0) });
  }
  return encodeCursor({
    s: 'featured',
    id,
    v1: Number(row.is_promoted || 0),
    v2: Number(row.is_featured || 0),
    v3: Number(row.rating || 0),
  });
}

// ================= Dual CAPTCHA Endpoints =================

publicRouter.get('/captcha/config', noStoreCache, (_req, res) => {
  res.json(getPublicCaptchaConfig());
});

publicRouter.post('/captcha/challenge', noStoreCache, rateLimit('captcha_issue', 30, 5 * 60 * 1000), (req, res) => {
  const challenge = issueInternalCaptchaChallenge(getClientIp(req));
  res.json(challenge);
});

// ================= Bootstrap =================

publicRouter.get('/bootstrap', (req: AuthedRequest, res) => {
  runMaintenanceSweep();
  const settings = getSiteSettings();
  const crmCfg = getCrmSystemSettings();
  const entitlements = getEntitlementMatrix();
  const categories = db
    .prepare('SELECT id, slug, name, parent_id, sort_order FROM categories ORDER BY sort_order ASC, name ASC')
    .all();
  const neighborhoods = db
    .prepare('SELECT id, slug, name, lat, lng FROM neighborhoods ORDER BY name ASC')
    .all();

  const stats = db
    .prepare(`
      SELECT
        (SELECT COUNT(*) FROM places p LEFT JOIN owners o ON o.id = p.owner_id
         WHERE ${PUBLIC_PLACE_VISIBLE_SQL} AND p.place_type != 'online_business') AS physical_count,
        (SELECT COUNT(*) FROM places p LEFT JOIN owners o ON o.id = p.owner_id
         WHERE ${PUBLIC_PLACE_VISIBLE_SQL} AND p.place_type = 'online_business') AS online_count,
        (SELECT COUNT(*) FROM places p LEFT JOIN owners o ON o.id = p.owner_id
         WHERE ${PUBLIC_PLACE_VISIBLE_SQL} AND p.content_layer = 'knowledge') AS knowledge_count,
        (SELECT COUNT(*) FROM events WHERE COALESCE(publish_status, 'published') = 'published') AS events_count,
        (SELECT COUNT(*) FROM offers o INNER JOIN places p ON p.id = o.place_id LEFT JOIN owners ow ON ow.id = p.owner_id
         WHERE o.status = 'active' AND COALESCE(o.starts_at, date('now')) <= date('now') AND COALESCE(o.ends_at, o.expires_at) >= date('now')
           AND p.status IN ('publish', 'published') AND p.visibility_status = 'public' AND COALESCE(ow.is_blocked, 0) = 0) AS active_offers_count,
        (SELECT COUNT(*) FROM reviews WHERE status = 'approved') AS reviews_count
    `)
    .get();

  res.json({
    settings,
    map_config: {
      tile_url: crmCfg.map_tile_url,
      attribution: crmCfg.map_tile_attribution,
    },
    captcha: getPublicCaptchaConfig(),
    entitlements,
    categories,
    neighborhoods,
    kinds: getFieldRegistryTree(db),
    stats,
    adminSetupRequired: !hasAdminConfigured(),
    user: req.user || null,
  });
});

// ================= Live Search Autocomplete (3-Layer Unified Suggest) =================

publicRouter.get('/search/suggest', (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 80);
  const localeRaw = String(req.query.locale || 'fa').toLowerCase();
  const locale: 'fa' | 'ar' | 'en' = localeRaw === 'ar' ? 'ar' : localeRaw === 'en' ? 'en' : 'fa';

  if (q.length < 1) {
    res.json({ query: q, suggestions: { places: [], neighborhoods: [], kinds: [], persons: [], glossary: [] } });
    return;
  }

  const like = `%${q}%`;

  const placeRows = db
    .prepare(`
      SELECT p.id, p.slug, p.title, p.excerpt, p.place_type, COALESCE(p.content_layer, 'commercial') AS content_layer,
             pk.code AS kind_code, pk.title_fa AS kind_title_fa, pk.color AS kind_color,
             n.name AS neighborhood_name
      FROM places p
      LEFT JOIN place_kinds pk ON pk.id = p.kind_id
      LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
      LEFT JOIN owners o ON o.id = p.owner_id
      WHERE ${PUBLIC_PLACE_VISIBLE_SQL}
        AND (
          p.title LIKE ? OR p.excerpt LIKE ? OR p.address LIKE ?
          OR EXISTS (
            SELECT 1 FROM place_translations pt
            WHERE pt.place_id = p.id AND pt.status = 'published' AND (pt.title LIKE ? OR pt.excerpt LIKE ?)
          )
        )
      ORDER BY CASE WHEN p.content_layer = 'knowledge' THEN 0 ELSE 1 END ASC, p.rating DESC, p.id DESC
      LIMIT 6
    `)
    .all(like, like, like, like, like) as Array<Record<string, unknown>>;

  const places = placeRows.map((r) => {
    if (r.content_layer === 'knowledge' && locale !== 'fa') {
      const loc = resolvePlaceLocalizedContent(
        db,
        { id: Number(r.id), title: String(r.title || ''), excerpt: String(r.excerpt || ''), description: '' },
        locale
      );
      return { ...r, title: loc.title, excerpt: loc.excerpt, locale_used: loc.localeUsed };
    }
    return { ...r, locale_used: 'fa' };
  });

  const neighborhoods = db
    .prepare('SELECT id, slug, name FROM neighborhoods WHERE name LIKE ? ORDER BY name ASC LIMIT 4')
    .all(like);

  const kinds = db
    .prepare(
      'SELECT id, code, layer, title_fa, title_ar, title_en, color FROM place_kinds WHERE is_active = 1 AND (title_fa LIKE ? OR title_ar LIKE ? OR title_en LIKE ?) ORDER BY sort_order ASC LIMIT 4'
    )
    .all(like, like, like);

  const persons = db
    .prepare(
      'SELECT id, slug, full_name_fa, full_name_ar, full_name_en, title_fa, era FROM persons WHERE is_published = 1 AND (full_name_fa LIKE ? OR full_name_ar LIKE ? OR full_name_en LIKE ? OR title_fa LIKE ?) ORDER BY id ASC LIMIT 3'
    )
    .all(like, like, like, like);

  const glossary = db
    .prepare(
      'SELECT id, slug, term_fa, term_ar, term_en, is_faq FROM glossary_terms WHERE is_published = 1 AND (term_fa LIKE ? OR definition_fa LIKE ?) ORDER BY id ASC LIMIT 3'
    )
    .all(like, like);

  res.json({
    query: q,
    suggestions: { places, neighborhoods, kinds, persons, glossary },
  });
});

// ================= Places Search (3-Layer + Dynamic Field Registry + Geo + Cursor Pagination, Zero N+1) =================

publicRouter.get('/places', (req: AuthedRequest, res) => {
  runMaintenanceSweep();
  const type = String(req.query.type || '');
  const layer = String(req.query.layer || '').trim();
  const kindRaw = String(req.query.kind || '').trim();
  const subkind = String(req.query.subkind || '').trim();
  const persona = String(req.query.persona || '').trim();
  const localeRaw = String(req.query.locale || 'fa').toLowerCase();
  const locale: 'fa' | 'ar' | 'en' = localeRaw === 'ar' ? 'ar' : localeRaw === 'en' ? 'en' : 'fa';
  const q = String(req.query.q || '').trim();
  const category = String(req.query.category || '').trim();
  const neighborhood = String(req.query.neighborhood || '').trim();
  const deliveryScope = String(req.query.delivery_scope || '').trim();
  const sortParam = String(req.query.sort || 'featured');
  const sort = ['featured', 'rating', 'newest', 'views', 'distance'].includes(sortParam) ? sortParam : 'featured';
  const vipOnly = req.query.vip === '1';
  const hasOffer = req.query.has_offer === '1';
  const verifiedOnly = req.query.verified === '1';
  const openNowOnly = req.query.open_now === '1';
  const cursorRaw = String(req.query.cursor || '').trim();
  const page = Math.max(1, Number(req.query.page) || 1);
  const perPage = Math.min(48, Math.max(1, Number(req.query.limit || req.query.per_page) || 12));

  // Optional geo search parameters
  const latNum = req.query.lat !== undefined ? Number(req.query.lat) : NaN;
  const lngNum = req.query.lng !== undefined ? Number(req.query.lng) : NaN;
  const hasGeoCenter = Number.isFinite(latNum) && Number.isFinite(lngNum) && Math.abs(latNum) <= 90 && Math.abs(lngNum) <= 180;
  const radiusKm = hasGeoCenter ? Math.min(50, Math.max(0.2, Number(req.query.radius_km) || 5)) : null;

  // Optional explicit map bounding box
  const minLatQ = req.query.min_lat !== undefined ? Number(req.query.min_lat) : NaN;
  const maxLatQ = req.query.max_lat !== undefined ? Number(req.query.max_lat) : NaN;
  const minLngQ = req.query.min_lng !== undefined ? Number(req.query.min_lng) : NaN;
  const maxLngQ = req.query.max_lng !== undefined ? Number(req.query.max_lng) : NaN;
  const hasExplicitBbox = [minLatQ, maxLatQ, minLngQ, maxLngQ].every(Number.isFinite) && minLatQ <= maxLatQ && minLngQ <= maxLngQ;

  const conditions: string[] = [PUBLIC_PLACE_VISIBLE_SQL];
  const params: unknown[] = [];

  if (type === 'online') {
    conditions.push(`p.place_type = 'online_business'`);
  } else if (type === 'physical') {
    conditions.push(`p.place_type != 'online_business'`);
  } else if (['business', 'landmark', 'service', 'online_business'].includes(type)) {
    conditions.push(`p.place_type = ?`);
    params.push(type);
  }

  if (layer === 'knowledge' || layer === 'commercial') {
    conditions.push(`COALESCE(p.content_layer, 'commercial') = ?`);
    params.push(layer);
  }

  const kindCodes = kindRaw
    .split(',')
    .map((k) => k.trim())
    .filter((k) => /^[a-z0-9_]{2,40}$/.test(k));
  if (kindCodes.length === 1) {
    conditions.push(`pk.code = ?`);
    params.push(kindCodes[0]);
  } else if (kindCodes.length > 1) {
    conditions.push(`pk.code IN (${kindCodes.map(() => '?').join(',')})`);
    params.push(...kindCodes);
  }

  if (subkind && /^[a-z0-9_]{2,50}$/.test(subkind)) {
    conditions.push(`ps.code = ?`);
    params.push(subkind);
  }

  if (persona && PERSONA_KINDS[persona]) {
    const pKinds = PERSONA_KINDS[persona];
    conditions.push(`pk.code IN (${pKinds.map(() => '?').join(',')})`);
    params.push(...pKinds);
  }

  // Dynamic Field Registry filters (query keys: field_<field_key>=<value>)
  const filterableDefs = db
    .prepare('SELECT id, field_key, field_type FROM field_definitions WHERE is_active = 1 AND is_filterable = 1')
    .all() as Array<{ id: number; field_key: string; field_type: string }>;
  const filterDefMap = new Map(filterableDefs.map((d) => [d.field_key, d]));

  for (const [qKey, rawVal] of Object.entries(req.query)) {
    if (!qKey.startsWith('field_')) continue;
    const fKey = qKey.slice('field_'.length);
    const valStr = String(rawVal || '').trim();
    const def = filterDefMap.get(fKey);
    if (!def || !valStr) continue;

    if (def.field_type === 'boolean') {
      const boolJson = valStr === 'true' || valStr === '1' ? 'true' : 'false';
      conditions.push(`
        EXISTS (
          SELECT 1 FROM place_field_values pfv
          INNER JOIN field_definitions fd ON fd.id = pfv.field_definition_id
          WHERE pfv.place_id = p.id AND fd.field_key = ? AND pfv.value_json = ?
        )
      `);
      params.push(fKey, boolJson);
    } else if (def.field_type === 'select' || def.field_type === 'multiselect') {
      const exactJson = JSON.stringify(valStr);
      conditions.push(`
        EXISTS (
          SELECT 1 FROM place_field_values pfv
          INNER JOIN field_definitions fd ON fd.id = pfv.field_definition_id
          WHERE pfv.place_id = p.id AND fd.field_key = ? AND (pfv.value_json = ? OR pfv.value_json LIKE ?)
        )
      `);
      params.push(fKey, exactJson, `%${exactJson}%`);
    } else {
      conditions.push(`
        EXISTS (
          SELECT 1 FROM place_field_values pfv
          INNER JOIN field_definitions fd ON fd.id = pfv.field_definition_id
          WHERE pfv.place_id = p.id AND fd.field_key = ? AND pfv.value_json LIKE ?
        )
      `);
      params.push(fKey, `%${valStr}%`);
    }
  }

  if (q) {
    conditions.push(`(
      p.title LIKE ? OR p.excerpt LIKE ? OR p.address LIKE ? OR c.name LIKE ? OR n.name LIKE ? OR pk.title_fa LIKE ?
      OR EXISTS (
        SELECT 1 FROM place_translations pt
        WHERE pt.place_id = p.id AND pt.status = 'published' AND (pt.title LIKE ? OR pt.excerpt LIKE ?)
      )
    )`);
    const like = `%${q}%`;
    params.push(like, like, like, like, like, like, like, like);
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
    conditions.push(`p.is_promoted = 1 AND COALESCE(p.content_layer, 'commercial') != 'knowledge'`);
  }

  if (verifiedOnly) {
    conditions.push(`(p.blue_tick = 1 OR COALESCE(o.verified, 0) = 1 OR (p.content_layer = 'knowledge' AND p.last_verified_at IS NOT NULL))`);
  }

  if (hasOffer) {
    conditions.push(
      `COALESCE(p.content_layer, 'commercial') != 'knowledge' AND EXISTS (SELECT 1 FROM offers ofr WHERE ofr.place_id = p.id AND ofr.status = 'active' AND COALESCE(ofr.starts_at, date('now')) <= date('now') AND COALESCE(ofr.ends_at, ofr.expires_at) >= date('now'))`
    );
  }

  // Geo Step 1: Indexed Bounding-Box Pre-Filter before distance computation
  if (hasExplicitBbox) {
    conditions.push(`(p.place_type != 'online_business' OR p.has_physical_address = 1)`);
    conditions.push(`p.lat BETWEEN ? AND ? AND p.lng BETWEEN ? AND ?`);
    params.push(minLatQ, maxLatQ, minLngQ, maxLngQ);
  } else if (hasGeoCenter && radiusKm !== null) {
    const box = computeBoundingBox(latNum, lngNum, radiusKm);
    conditions.push(`(p.place_type != 'online_business' OR p.has_physical_address = 1)`);
    conditions.push(`p.lat BETWEEN ? AND ? AND p.lng BETWEEN ? AND ?`);
    params.push(box.minLat, box.maxLat, box.minLng, box.maxLng);
  }

  const effectiveSort = sort === 'distance' && !hasGeoCenter ? 'featured' : sort;
  const isKnowledgeOnlyQuery = layer === 'knowledge' || (kindCodes.length > 0 && kindCodes.every((k) => ['religious', 'historic', 'cultural', 'nature', 'education'].includes(k)));

  // Commercial transparency: Knowledge/Editorial queries NEVER rank by paid promotion
  let orderBy = isKnowledgeOnlyQuery
    ? `p.is_featured DESC, p.rating DESC, p.id DESC`
    : `p.is_promoted DESC, p.is_featured DESC, p.rating DESC, p.id DESC`;
  if (effectiveSort === 'rating') orderBy = `p.rating DESC, p.reviews_count DESC, p.id DESC`;
  else if (effectiveSort === 'newest') orderBy = `p.id DESC`;
  else if (effectiveSort === 'views') orderBy = `p.views_count DESC, p.id DESC`;

  const baseWhereSql = conditions.join(' AND ');
  const placeJoins = `
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
    LEFT JOIN owners o ON o.id = p.owner_id
    LEFT JOIN place_kinds pk ON pk.id = p.kind_id
    LEFT JOIN place_subkinds ps ON ps.id = p.subkind_id
    LEFT JOIN organizations org ON org.id = p.organization_id
    LEFT JOIN users vu ON vu.id = p.verified_by
  `;
  const placeExtraCols = `
    c.name AS category_name, c.slug AS category_slug,
    n.name AS neighborhood_name, n.slug AS neighborhood_slug,
    COALESCE(o.verified, 0) AS owner_verified, o.brand_name AS owner_brand,
    pk.code AS kind_code, pk.title_fa AS kind_title_fa, pk.title_ar AS kind_title_ar, pk.title_en AS kind_title_en,
    pk.color AS kind_color, pk.allow_commercial_ads, pk.strict_moderation,
    ps.code AS subkind_code, ps.title_fa AS subkind_title_fa,
    org.name_fa AS organization_name, vu.name AS verified_by_name
  `;

  // Fast SQL Keyset Cursor Pagination path (when no open_now in-memory filter and not distance sort)
  const canUseSqlCursor = !openNowOnly && !hasGeoCenter && !isKnowledgeOnlyQuery && (Boolean(cursorRaw) || req.query.page === undefined);
  if (canUseSqlCursor && effectiveSort !== 'distance') {
    const cursorConditions = [...conditions];
    const cursorParams = [...params];

    if (cursorRaw) {
      const decoded = decodeCursor(cursorRaw, effectiveSort);
      if (!decoded) {
        res.status(400).json({ error: 'نشانگر صفحه‌بندی (cursor) نامعتبر است.' });
        return;
      }
      if (effectiveSort === 'newest') {
        cursorConditions.push(`p.id < ?`);
        cursorParams.push(decoded.id);
      } else if (effectiveSort === 'views') {
        cursorConditions.push(`(p.views_count < ? OR (p.views_count = ? AND p.id < ?))`);
        cursorParams.push(decoded.v1 ?? 0, decoded.v1 ?? 0, decoded.id);
      } else if (effectiveSort === 'rating') {
        cursorConditions.push(
          `(p.rating < ? OR (p.rating = ? AND p.reviews_count < ?) OR (p.rating = ? AND p.reviews_count = ? AND p.id < ?))`
        );
        const r = decoded.v1 ?? 0;
        const rc = decoded.v2 ?? 0;
        cursorParams.push(r, r, rc, r, rc, decoded.id);
      } else {
        const pr = decoded.v1 ?? 0;
        const ft = decoded.v2 ?? 0;
        const rt = decoded.v3 ?? 0;
        cursorConditions.push(
          `(p.is_promoted < ? OR (p.is_promoted = ? AND p.is_featured < ?) OR (p.is_promoted = ? AND p.is_featured = ? AND p.rating < ?) OR (p.is_promoted = ? AND p.is_featured = ? AND p.rating = ? AND p.id < ?))`
        );
        cursorParams.push(pr, pr, ft, pr, ft, rt, pr, ft, rt, decoded.id);
      }
    }

    const total = (
      db
        .prepare(`SELECT COUNT(*) AS c FROM places p ${placeJoins} WHERE ${baseWhereSql}`)
        .get(...params) as { c: number }
    ).c;

    if (q && total === 0) {
      recordZeroResultSearch(q, locale, layer, kindRaw);
    }

    const rows = db
      .prepare(`
        SELECT ${PLACE_PUBLIC_COLS}, ${placeExtraCols}
        FROM places p
        ${placeJoins}
        WHERE ${cursorConditions.join(' AND ')}
        ORDER BY ${orderBy}
        LIMIT ?
      `)
      .all(...cursorParams, perPage + 1) as Record<string, unknown>[];

    const hasMore = rows.length > perPage;
    const pageRows = hasMore ? rows.slice(0, perPage) : rows;
    const offerMap = batchLoadActiveOffers(pageRows.map((r) => Number(r.id)));
    const items = pageRows.map((r) => enrichPlace(r, offerMap, locale));
    const nextCursor = hasMore && pageRows.length > 0 ? buildPlaceCursorFromRow(pageRows[pageRows.length - 1], effectiveSort) : null;

    res.json({
      items,
      total,
      page: cursorRaw ? undefined : 1,
      totalPages: Math.max(1, Math.ceil(total / perPage)),
      has_more: hasMore,
      next_cursor: nextCursor,
      pagination_mode: 'cursor',
    });
    return;
  }

  // Geo / open_now / knowledge / legacy page-number query path (still bounding-box filtered + zero N+1)
  const rows = db
    .prepare(`
      SELECT ${PLACE_PUBLIC_COLS}, ${placeExtraCols}
      FROM places p
      ${placeJoins}
      WHERE ${baseWhereSql}
      ORDER BY ${orderBy}
    `)
    .all(...params) as Record<string, unknown>[];

  // Geo Step 2: Exact Haversine distance filter on bounding-box candidates
  let candidateRows: Array<Record<string, unknown> & { distance_km?: number }> = rows;
  if (hasGeoCenter && radiusKm !== null) {
    candidateRows = rows
      .map((r) => {
        const d = haversineKm(latNum, lngNum, Number(r.lat), Number(r.lng));
        return { ...r, distance_km: Math.round(d * 100) / 100 };
      })
      .filter((r) => (r.distance_km ?? Infinity) <= radiusKm);

    if (effectiveSort === 'distance') {
      candidateRows.sort((a, b) => (a.distance_km ?? 0) - (b.distance_km ?? 0) || Number(b.id) - Number(a.id));
    }
  }

  if (openNowOnly) {
    candidateRows = candidateRows.filter((r) => isPlaceOpenNow(String(r.working_hours_json || '{}')));
  }

  const total = candidateRows.length;
  if (q && total === 0) {
    recordZeroResultSearch(q, locale, layer, kindRaw);
  }

  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const offset = (page - 1) * perPage;
  const pageSlice = candidateRows.slice(offset, offset + perPage);
  const offerMap = batchLoadActiveOffers(pageSlice.map((r) => Number(r.id)));
  const items = pageSlice.map((r) => enrichPlace(r, offerMap, locale));
  const hasMore = offset + pageSlice.length < total;
  const nextCursor =
    hasMore && effectiveSort !== 'distance' && !isKnowledgeOnlyQuery && pageSlice.length > 0
      ? buildPlaceCursorFromRow(pageSlice[pageSlice.length - 1], effectiveSort)
      : null;

  res.json({
    items,
    total,
    page,
    totalPages,
    has_more: hasMore,
    next_cursor: nextCursor,
    geo: hasGeoCenter ? { lat: latNum, lng: lngNum, radius_km: radiusKm } : null,
    pagination_mode: 'offset',
  });
});

function queryMapPlaces(query: Record<string, unknown>): Array<Record<string, unknown>> {
  runMaintenanceSweep();
  const minLat = query.min_lat !== undefined ? Number(query.min_lat) : NaN;
  const maxLat = query.max_lat !== undefined ? Number(query.max_lat) : NaN;
  const minLng = query.min_lng !== undefined ? Number(query.min_lng) : NaN;
  const maxLng = query.max_lng !== undefined ? Number(query.max_lng) : NaN;
  const hasBbox = [minLat, maxLat, minLng, maxLng].every(Number.isFinite) && minLat <= maxLat && minLng <= maxLng;

  const lat = query.lat !== undefined ? Number(query.lat) : NaN;
  const lng = query.lng !== undefined ? Number(query.lng) : NaN;
  const hasGeo = Number.isFinite(lat) && Number.isFinite(lng);
  const radiusKm = hasGeo ? Math.min(50, Math.max(0.2, Number(query.radius_km) || 5)) : null;

  const layer = String(query.layer || '').trim();
  const kindRaw = String(query.kind || '').trim();
  const q = String(query.q || '').trim();
  const openNow = query.open_now === '1';

  const conditions = [
    PUBLIC_PLACE_VISIBLE_SQL,
    `(p.place_type != 'online_business' OR p.has_physical_address = 1)`,
  ];
  const params: unknown[] = [];

  if (layer === 'knowledge' || layer === 'commercial') {
    conditions.push(`COALESCE(p.content_layer, 'commercial') = ?`);
    params.push(layer);
  }

  const kindCodes = kindRaw
    .split(',')
    .map((k) => k.trim())
    .filter((k) => /^[a-z0-9_]{2,40}$/.test(k));
  if (kindCodes.length === 1) {
    conditions.push(`pk.code = ?`);
    params.push(kindCodes[0]);
  } else if (kindCodes.length > 1) {
    conditions.push(`pk.code IN (${kindCodes.map(() => '?').join(',')})`);
    params.push(...kindCodes);
  }

  if (q) {
    const like = `%${q}%`;
    conditions.push(`(p.title LIKE ? OR p.address LIKE ? OR pk.title_fa LIKE ?)`);
    params.push(like, like, like);
  }

  if (hasBbox) {
    conditions.push(`p.lat BETWEEN ? AND ? AND p.lng BETWEEN ? AND ?`);
    params.push(minLat, maxLat, minLng, maxLng);
  } else if (hasGeo && radiusKm !== null) {
    const box = computeBoundingBox(lat, lng, radiusKm);
    conditions.push(`p.lat BETWEEN ? AND ? AND p.lng BETWEEN ? AND ?`);
    params.push(box.minLat, box.maxLat, box.minLng, box.maxLng);
  }

  const rows = db
    .prepare(`
      SELECT p.id, p.uuid, p.slug, p.title, p.excerpt, p.place_type, COALESCE(p.content_layer, 'commercial') AS content_layer,
             p.address, p.phone, p.lat, p.lng, p.rating, p.cover_image, p.is_promoted, p.blue_tick, p.gold_tick,
             p.working_hours_json, p.plan_type, p.promotion_expires_at,
             pk.code AS kind_code, pk.title_fa AS kind_title_fa, pk.color AS kind_color, pk.allow_commercial_ads,
             c.name AS category_name, c.slug AS category_slug,
             n.name AS neighborhood_name, n.slug AS neighborhood_slug,
             COALESCE(o.verified, 0) AS owner_verified
      FROM places p
      LEFT JOIN place_kinds pk ON pk.id = p.kind_id
      LEFT JOIN categories c ON c.id = p.category_id
      LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
      LEFT JOIN owners o ON o.id = p.owner_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY CASE WHEN p.content_layer = 'knowledge' THEN 0 ELSE 1 END ASC, p.rating DESC
      LIMIT 500
    `)
    .all(...params) as Record<string, unknown>[];

  let items: Array<Record<string, unknown>> = rows.map((r) => {
    const distance_km = hasGeo ? Math.round(haversineKm(lat, lng, Number(r.lat), Number(r.lng)) * 100) / 100 : undefined;
    return {
      ...r,
      allow_commercial_ads: Number(r.allow_commercial_ads ?? 1) === 1 && r.kind_code !== 'religious',
      is_open_now: isPlaceOpenNow(String(r.working_hours_json || '{}')),
      ...(distance_km !== undefined ? { distance_km } : {}),
    };
  });

  if (openNow) {
    items = items.filter((i) => i.is_open_now);
  }

  if (hasGeo && radiusKm !== null) {
    items = items
      .filter((i) => ((i as { distance_km?: number }).distance_km ?? Infinity) <= radiusKm)
      .sort((a, b) => ((a as { distance_km?: number }).distance_km ?? 0) - ((b as { distance_km?: number }).distance_km ?? 0));
  }

  return items;
}

publicRouter.get('/places/map', (req, res) => {
  const items = queryMapPlaces(req.query as Record<string, unknown>);
  res.json({ items });
});

publicRouter.get('/places/geojson', (req, res) => {
  const items = queryMapPlaces(req.query as Record<string, unknown>);
  const features = items
    .filter((i) => Number.isFinite(Number(i.lat)) && Number.isFinite(Number(i.lng)))
    .map((i) => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [Number(i.lng), Number(i.lat)],
      },
      properties: {
        id: i.id,
        uuid: i.uuid,
        slug: i.slug,
        title: i.title,
        content_layer: i.content_layer,
        kind_code: i.kind_code || null,
        kind_title_fa: i.kind_title_fa || null,
        kind_color: i.kind_color || '#0F766E',
        neighborhood_name: i.neighborhood_name || null,
        category_name: i.category_name || null,
        rating: i.rating,
        is_open_now: i.is_open_now,
      },
    }));

  res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
  res.json({
    type: 'FeatureCollection',
    features,
  });
});

publicRouter.get('/places/:slug', (req: AuthedRequest, res) => {
  runMaintenanceSweep();
  const slug = String(req.params.slug || '').trim();
  const localeRaw = String(req.query.locale || 'fa').toLowerCase();
  const locale: 'fa' | 'ar' | 'en' = localeRaw === 'ar' ? 'ar' : localeRaw === 'en' ? 'en' : 'fa';

  const row = db
    .prepare(`
      SELECT ${PLACE_PUBLIC_COLS},
             c.name AS category_name, c.slug AS category_slug,
             n.name AS neighborhood_name, n.slug AS neighborhood_slug,
             pk.code AS kind_code, pk.title_fa AS kind_title_fa, pk.title_ar AS kind_title_ar, pk.title_en AS kind_title_en,
             pk.color AS kind_color, pk.allow_commercial_ads, pk.strict_moderation,
             ps.code AS subkind_code, ps.title_fa AS subkind_title_fa,
             org.slug AS organization_slug, org.name_fa AS organization_name, org.official_phone AS organization_phone, org.website AS organization_website,
             vu.name AS verified_by_name,
             COALESCE(o.verified, 0) AS owner_verified,
             COALESCE(o.is_blocked, 0) AS owner_blocked,
             o.block_note AS owner_block_note,
             o.public_block_notice AS owner_public_notice,
             o.brand_name AS owner_brand
      FROM places p
      LEFT JOIN categories c ON c.id = p.category_id
      LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
      LEFT JOIN place_kinds pk ON pk.id = p.kind_id
      LEFT JOIN place_subkinds ps ON ps.id = p.subkind_id
      LEFT JOIN organizations org ON org.id = p.organization_id
      LEFT JOIN users vu ON vu.id = p.verified_by
      LEFT JOIN owners o ON o.id = p.owner_id
      WHERE p.slug = ? OR p.uuid = ? OR CAST(p.id AS TEXT) = ?
      LIMIT 1
    `)
    .get(slug, slug, slug) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'مکان یا کسب‌وکار مورد نظر یافت نشد.' });
    return;
  }

  const isStaff = Boolean(req.user?.is_staff);
  const ownerBlocked = Number(row.owner_blocked) === 1;
  const visStatus = String(row.visibility_status || 'public');
  const isKnowledge = String(row.content_layer || 'commercial') === 'knowledge';
  const statusPublished = row.status === 'publish' || row.status === 'published';
  const editorialPublished = !isKnowledge || String(row.editorial_status || 'published') === 'published';
  const isUnavailable = !statusPublished || !editorialPublished || ownerBlocked || visStatus !== 'public';

  if (isUnavailable && !isStaff) {
    res.status(403).json({
      unavailable: true,
      noindex: true,
      reason: ownerBlocked ? 'business_blocked' : !editorialPublished ? 'editorial_draft' : visStatus,
      title: ownerBlocked
        ? 'این کسب‌وکار در حال حاضر در دسترس نیست'
        : !editorialPublished
          ? 'این صفحه در دست پژوهش و بازبینی تحریریه است'
          : visStatus === 'page_blocked'
            ? 'صفحه نمایشی این کسب‌وکار مسدود شده است'
            : 'این کسب‌وکار موقتاً از نمایش عمومی مخفی شده است',
      notice: ownerBlocked
        ? String(row.owner_public_notice || 'نمایش عمومی صفحه این کسب‌وکار توسط مدیریت سامانه موقتاً متوقف شده است.')
        : !editorialPublished
          ? 'اطلاعات این مکان هنوز به تایید نهایی و انتشار تحریریه کجاقم نرسیده است.'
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

  const allowCommercialAds =
    !isKnowledge &&
    String(row.kind_code || '') !== 'religious' &&
    (row.allow_commercial_ads === undefined || row.allow_commercial_ads === null || Number(row.allow_commercial_ads) === 1);

  // Sacred & Knowledge Layer Guarantee: Zero commercial offers/ads on religious or knowledge places
  const offers = allowCommercialAds
    ? db
        .prepare(`
          SELECT id, uuid, place_id, title, discount_label, coupon_code, offer_scope, description, starts_at, ends_at, expires_at, status, usage_clicks
          FROM offers
          WHERE place_id = ? AND status = 'active'
            AND COALESCE(starts_at, date('now')) <= date('now')
            AND COALESCE(ends_at, expires_at) >= date('now')
          ORDER BY COALESCE(ends_at, expires_at) ASC
        `)
        .all(row.id)
    : [];

  const branches =
    allowCommercialAds && row.owner_id
      ? db
          .prepare(`
            SELECT id, uuid, owner_id, place_id, title, manager_name, address, phone, neighborhood, lat, lng, hours_json, is_primary, status
            FROM branches
            WHERE status = 'approved' AND (place_id = ? OR (place_id IS NULL AND owner_id = ?))
            ORDER BY is_primary DESC, id DESC
          `)
          .all(row.id, row.owner_id)
      : [];

  const reviews = db
    .prepare(`
      SELECT id, uuid, author_name, rating, body, owner_reply, owner_replied_at, created_at
      FROM reviews
      WHERE place_id = ? AND status = 'approved'
      ORDER BY id DESC LIMIT 40
    `)
    .all(row.id);

  const relatedArticles = db
    .prepare(`
      SELECT id, uuid, slug, title, excerpt, category_label, cover_image, read_minutes, created_at
      FROM articles
      WHERE related_place_id = ? AND COALESCE(status, 'published') = 'published'
      ORDER BY id DESC LIMIT 3
    `)
    .all(row.id);

  // Dynamic Field Registry values + field metadata
  const fieldValues = getPlaceFieldValuesMap(db, Number(row.id));
  const fieldDefinitions = row.kind_id
    ? (db
        .prepare(`
          SELECT id, field_key, label_fa, label_ar, label_en, field_type, options_json, is_filterable
          FROM field_definitions
          WHERE kind_id = ? AND is_active = 1
          ORDER BY sort_order ASC, id ASC
        `)
        .all(row.kind_id) as Array<Record<string, unknown>>).map((fd) => ({
        ...fd,
        options: safeJsonParse<Array<{ value: string; label_fa: string; label_ar?: string; label_en?: string }>>(fd.options_json, []),
      }))
    : [];

  // Knowledge Layer references: Sources, Persons, Media (images, audio guides, 360 tours)
  const sources = db
    .prepare(`
      SELECT s.title_fa, s.author, s.publisher, s.publication_year, s.source_type, s.url, s.reliability_level,
             ps.citation_note, ps.page_ref
      FROM place_sources ps
      INNER JOIN sources s ON s.id = ps.source_id
      WHERE ps.place_id = ?
      ORDER BY ps.id ASC
    `)
    .all(row.id);

  const persons = db
    .prepare(`
      SELECT pe.id, pe.slug, pe.full_name_fa, pe.full_name_ar, pe.full_name_en, pe.title_fa, pe.era,
             pe.birth_year, pe.death_year, pe.biography_fa, pp.relation_role, pp.note_fa
      FROM place_persons pp
      INNER JOIN persons pe ON pe.id = pp.person_id
      WHERE pp.place_id = ? AND pe.is_published = 1
      ORDER BY pp.id ASC
    `)
    .all(row.id);

  const media = db
    .prepare(`
      SELECT ma.uuid, ma.media_type, ma.url, ma.alt_fa, ma.alt_ar, ma.alt_en,
             ma.caption_fa, ma.credit_author, ma.license_type, ma.language, ma.duration_sec, pm.is_cover
      FROM place_media pm
      INNER JOIN media_assets ma ON ma.id = pm.media_id
      WHERE pm.place_id = ? AND ma.moderation_status = 'approved'
      ORDER BY pm.is_cover DESC, pm.sort_order ASC
    `)
    .all(row.id);

  let nearby: Record<string, unknown>[] = [];
  if (row.place_type !== 'online_business' && Number.isFinite(Number(row.lat)) && Number.isFinite(Number(row.lng))) {
    const pLat = Number(row.lat);
    const pLng = Number(row.lng);
    const box = computeBoundingBox(pLat, pLng, 10);
    // For religious places, exclude promoted commercial ads from nearby sidebar too
    const nearbyLayerGuard = String(row.kind_code || '') === 'religious' ? `AND p.is_promoted = 0` : '';
    const nearbyRaw = db
      .prepare(`
        SELECT p.id, p.uuid, p.slug, p.title, p.rating, p.cover_image, p.lat, p.lng,
               COALESCE(p.content_layer, 'commercial') AS content_layer,
               pk.code AS kind_code, pk.title_fa AS kind_title_fa,
               n.name AS neighborhood_name
        FROM places p
        LEFT JOIN place_kinds pk ON pk.id = p.kind_id
        LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
        LEFT JOIN owners o ON o.id = p.owner_id
        WHERE p.id != ? AND ${PUBLIC_PLACE_VISIBLE_SQL}
          AND p.place_type != 'online_business' ${nearbyLayerGuard}
          AND p.lat BETWEEN ? AND ? AND p.lng BETWEEN ? AND ?
        LIMIT 24
      `)
      .all(row.id, box.minLat, box.maxLat, box.minLng, box.maxLng) as Record<string, unknown>[];

    nearby = nearbyRaw
      .map((nr) => ({
        ...nr,
        distance_km: Math.round(haversineKm(pLat, pLng, Number(nr.lat), Number(nr.lng)) * 100) / 100,
      }))
      .sort((a, b) => a.distance_km - b.distance_km)
      .slice(0, 4);
  }

  // Strip confidential staff note from public payload
  const sanitized = { ...row };
  if (!isStaff) {
    delete sanitized.owner_block_note;
  }

  const offerMap = allowCommercialAds ? batchLoadActiveOffers([Number(row.id)]) : new Map();
  const enrichedPlace = enrichPlace(sanitized, offerMap, locale);

  res.json({
    place: enrichedPlace,
    noindex: isUnavailable,
    staff_preview:
      isStaff && isUnavailable
        ? {
            owner_blocked: ownerBlocked,
            visibility_status: visStatus,
            confidential_note: String(row.owner_block_note || ''),
            visibility_notice: String(row.visibility_notice || ''),
            hidden_until: String(row.hidden_until || ''),
          }
        : null,
    offers,
    branches,
    reviews,
    related_articles: relatedArticles,
    nearby,
    knowledge: {
      field_values: fieldValues,
      field_definitions: fieldDefinitions,
      sources,
      persons,
      media,
      organization: row.organization_name
        ? {
            slug: row.organization_slug,
            name_fa: row.organization_name,
            official_phone: row.organization_phone || '',
            website: row.organization_website || '',
          }
        : null,
    },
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

  const place = db
    .prepare(`
      SELECT p.id, p.status, p.visibility_status, COALESCE(p.content_layer, 'commercial') AS content_layer,
             COALESCE(p.editorial_status, 'published') AS editorial_status,
             pk.code AS kind_code, COALESCE(pk.strict_moderation, 0) AS strict_moderation
      FROM places p
      LEFT JOIN place_kinds pk ON pk.id = p.kind_id
      WHERE p.id = ?
    `)
    .get(placeId) as
    | {
        id: number;
        status: string;
        visibility_status: string;
        content_layer: string;
        editorial_status: string;
        kind_code: string | null;
        strict_moderation: number;
      }
    | undefined;

  const isPublished = place && (place.status === 'publish' || place.status === 'published') && (place.content_layer !== 'knowledge' || place.editorial_status === 'published');
  if (!place || !isPublished || place.visibility_status !== 'public') {
    res.status(404).json({ error: 'مکان مورد نظر در دسترس نیست.' });
    return;
  }

  const dup = db.prepare(`SELECT id FROM reviews WHERE place_id = ? AND user_id = ?`).get(placeId, req.user!.id);
  if (dup) {
    res.status(409).json({ error: 'شما قبلاً برای این مکان دیدگاه و امتیاز ثبت کرده‌اید.' });
    return;
  }

  const requiresModeration = place.strict_moderation === 1 || place.kind_code === 'religious';
  const reviewStatus = requiresModeration ? 'pending' : 'approved';

  const revUuid = crypto.randomUUID();
  const info = db
    .prepare(`
      INSERT INTO reviews (uuid, place_id, user_id, author_name, rating, body, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(revUuid, placeId, req.user!.id, req.user!.name, rating, body, reviewStatus);

  if (reviewStatus === 'approved') {
    recomputePlaceRating(placeId);
  }
  res.status(201).json({
    ok: true,
    moderated: requiresModeration,
    message: requiresModeration
      ? 'دیدگاه شما ثبت شد و پس از بررسی تحریریه (با رعایت شأن اماکن مذهبی) منتشر می‌شود.'
      : 'دیدگاه و امتیاز شما با موفقیت ثبت شد.',
    review: db
      .prepare('SELECT id, uuid, place_id, author_name, rating, body, status, created_at FROM reviews WHERE id = ?')
      .get(info.lastInsertRowid),
  });
});

publicRouter.get('/offers', (req, res) => {
  runMaintenanceSweep();
  const scope = String(req.query.scope || '');
  let scopeSql = '';
  if (scope === 'in_person') scopeSql = `AND o.offer_scope IN ('in_person', 'both')`;
  else if (scope === 'online') scopeSql = `AND o.offer_scope IN ('online', 'both')`;

  const items = db
    .prepare(`
      SELECT o.id, o.uuid, o.place_id, o.title, o.discount_label, o.coupon_code, o.offer_scope,
             o.description, o.starts_at, o.ends_at, o.expires_at, o.status, o.usage_clicks,
             p.title AS place_title, p.slug AS place_slug, p.uuid AS place_uuid, p.place_type,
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
    `)
    .all();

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
  const items = db
    .prepare(`
      SELECT e.id, e.uuid, e.slug, e.title, e.excerpt, e.description, e.event_date,
             e.location, e.cover_image, e.status, e.lat, e.lng, e.related_place_id,
             p.title AS related_place_title, p.slug AS related_place_slug
      FROM events e
      LEFT JOIN places p ON p.id = e.related_place_id
      WHERE COALESCE(e.publish_status, 'published') = 'published'
      ORDER BY e.event_date ASC, e.id DESC
    `)
    .all();
  res.json({ items });
});

publicRouter.get('/articles', (_req, res) => {
  const items = db
    .prepare(`
      SELECT a.id, a.uuid, a.slug, a.title, a.excerpt, a.body, a.category_label,
             a.cover_image, a.read_minutes, a.related_place_id, a.created_at,
             p.title AS related_place_title, p.slug AS related_place_slug
      FROM articles a
      LEFT JOIN places p ON p.id = a.related_place_id
      WHERE COALESCE(a.status, 'published') = 'published'
      ORDER BY a.id DESC
    `)
    .all();
  res.json({ items });
});

publicRouter.get('/collections', (_req, res) => {
  const cols = db
    .prepare(`
      SELECT id, uuid, slug, title, subtitle, description, cover_image, place_ids_json
      FROM collections
      WHERE COALESCE(status, 'published') = 'published'
      ORDER BY id ASC
    `)
    .all() as Array<Record<string, unknown>>;

  // Batch-load all unique referenced places in ONE query (zero N+1)
  const parsedIdsByCol = cols.map((col) => safeJsonParse<number[]>(col.place_ids_json, []));
  const allPlaceIds = Array.from(new Set(parsedIdsByCol.flat().filter((id) => Number.isInteger(id) && id > 0)));
  const placeById = new Map<number, Record<string, unknown>>();

  if (allPlaceIds.length > 0) {
    const placeholders = allPlaceIds.map(() => '?').join(',');
    const placeRows = db
      .prepare(`
        SELECT p.id, p.uuid, p.slug, p.title, p.excerpt, p.place_type, p.cover_image, p.rating,
               c.name AS category_name, n.name AS neighborhood_name
        FROM places p
        LEFT JOIN categories c ON c.id = p.category_id
        LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
        LEFT JOIN owners o ON o.id = p.owner_id
        WHERE p.id IN (${placeholders}) AND p.status = 'publish' AND p.visibility_status = 'public' AND COALESCE(o.is_blocked, 0) = 0
      `)
      .all(...allPlaceIds) as Record<string, unknown>[];
    for (const pr of placeRows) {
      placeById.set(Number(pr.id), pr);
    }
  }

  const enriched = cols.map((col, idx) => ({
    ...col,
    places: parsedIdsByCol[idx]
      .map((pid) => placeById.get(pid))
      .filter((p): p is Record<string, unknown> => Boolean(p)),
  }));

  res.json({ items: enriched });
});

// ================= Public Submissions (Honeypot + Dual CAPTCHA Protected) =================

publicRouter.post(
  '/leads',
  rateLimit('submit_lead', 5, 15 * 60 * 1000),
  idempotencyGuard,
  requirePublicCaptcha('submit_lead'),
  (req: AuthedRequest, res) => {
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
      res.status(400).json({
        error: 'برای کسب‌وکار آنلاین وارد کردن حداقل یکی از کانال‌های وب‌سایت، اینستاگرام، ایتا یا تلگرام الزامی است.',
      });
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
  }
);

publicRouter.post(
  '/contact',
  rateLimit('contact_form', 5, 15 * 60 * 1000),
  idempotencyGuard,
  requirePublicCaptcha('contact_form'),
  (req, res) => {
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
  }
);

publicRouter.post(
  '/places/:id/report-error',
  rateLimit('error_report', 5, 15 * 60 * 1000),
  requirePublicCaptcha('report_error'),
  (req: AuthedRequest, res) => {
    const placeId = Number(req.params.id);
    const reason = String(req.body?.reason || '').trim();
    const details = String(req.body?.details || '').trim();
    const place = db.prepare('SELECT id, title FROM places WHERE id = ?').get(placeId) as { id: number; title: string } | undefined;

    if (!place || details.length < 5) {
      res.status(400).json({ error: 'لطفاً توضیحات اصلاحی را به‌طور دقیق وارد کنید.' });
      return;
    }

    const info = db
      .prepare(`
        INSERT INTO tickets (uuid, owner_id, reporter_user_id, place_id, subject, category, priority, status)
        VALUES (?, NULL, ?, ?, ?, 'error_report', 'normal', 'open')
      `)
      .run(crypto.randomUUID(), req.user?.id ?? null, placeId, `پیشنهاد اصلاح اطلاعات: ${place.title} (${reason || 'اصلاحیه'})`);

    const tid = Number(info.lastInsertRowid);
    db.prepare(`
      INSERT INTO ticket_messages (ticket_id, sender_user_id, sender_role, sender_name, body)
      VALUES (?, ?, 'citizen', ?, ?)
    `).run(tid, req.user?.id ?? null, req.user?.name || 'کاربر مهمان', `${reason ? `موضوع: ${reason}\n` : ''}${details}`);

    res.status(201).json({ ok: true, ticket_id: tid, message: 'گزارش اصلاح اطلاعات شما ثبت شد و توسط تیم تحریریه بررسی می‌گردد.' });
  }
);

publicRouter.post(
  '/places/:id/claim',
  rateLimit('claim_place', 4, 30 * 60 * 1000),
  requirePublicCaptcha('claim_place'),
  (req: AuthedRequest, res) => {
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

    const dupClaim = db
      .prepare(`
        SELECT id FROM ownership_claims WHERE place_id = ? AND status = 'pending'
        UNION ALL
        SELECT id FROM tickets WHERE place_id = ? AND category = 'claim' AND status != 'closed'
        LIMIT 1
      `)
      .get(placeId, placeId);
    if (dupClaim) {
      res.status(409).json({ error: 'یک درخواست احراز مالکیت باز برای این کسب‌وکار در حال بررسی است.' });
      return;
    }

    const claimUuid = crypto.randomUUID();
    const created = db.transaction(() => {
      const info = db
        .prepare(`
          INSERT INTO tickets (uuid, owner_id, reporter_user_id, place_id, subject, category, priority, status)
          VALUES (?, NULL, ?, ?, ?, 'claim', 'normal', 'open')
        `)
        .run(crypto.randomUUID(), req.user?.id ?? null, placeId, `درخواست احراز مالکیت: ${place.title}`);

      const tid = Number(info.lastInsertRowid);
      db.prepare(`
        INSERT INTO ticket_messages (ticket_id, sender_user_id, sender_role, sender_name, body)
        VALUES (?, ?, 'citizen', ?, ?)
      `).run(tid, req.user?.id ?? null, owner_name, `شماره تماس جهت احراز هویت: ${phoneE164}\n${notes}`);

      const claimInfo = db
        .prepare(`
          INSERT INTO ownership_claims (uuid, place_id, claimant_user_id, claimant_name, claimant_phone_e164, evidence_note, status, ticket_id)
          VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
        `)
        .run(claimUuid, placeId, req.user?.id ?? null, owner_name, phoneE164, notes, tid);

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
  }
);

// ================= Authenticated Citizen Routes + Self-Service DSAR =================

publicRouter.get('/user/bookmarks', noStoreCache, requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(`
      SELECT p.id, p.uuid, p.slug, p.title, p.excerpt, p.place_type, p.cover_image, p.rating,
             c.name AS category_name, n.name AS neighborhood_name
      FROM bookmarks b
      INNER JOIN places p ON p.id = b.place_id
      LEFT JOIN categories c ON c.id = p.category_id
      LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
      LEFT JOIN owners o ON o.id = p.owner_id
      WHERE b.user_id = ? AND p.status = 'publish' AND p.visibility_status = 'public' AND COALESCE(o.is_blocked, 0) = 0
      ORDER BY b.id DESC
    `)
    .all(req.user!.id);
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
  const reviews = db
    .prepare(`
      SELECT r.id, r.uuid, r.place_id, r.author_name, r.rating, r.body, r.owner_reply, r.status, r.created_at,
             p.title AS place_title, p.slug AS place_slug
      FROM reviews r
      INNER JOIN places p ON p.id = r.place_id
      WHERE r.user_id = ?
      ORDER BY r.id DESC LIMIT 20
    `)
    .all(req.user!.id);

  const ticketsCount = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM tickets WHERE reporter_user_id = ?`).get(req.user!.id) as { cnt: number }
  ).cnt;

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

/**
 * Self-Service DSAR Export: authenticated user downloads a JSON snapshot of their personal data.
 */
publicRouter.get('/user/data-export', noStoreCache, requireAuth, rateLimit('dsar_export', 5, 15 * 60 * 1000), (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const profile = db
    .prepare('SELECT uuid, name, email, phone, mobile_e164, mobile_verified, role, created_at, last_login_at FROM users WHERE id = ?')
    .get(userId);
  const bookmarks = db
    .prepare(`
      SELECT p.uuid AS place_uuid, p.slug, p.title, b.created_at
      FROM bookmarks b INNER JOIN places p ON p.id = b.place_id
      WHERE b.user_id = ?
    `)
    .all(userId);
  const reviews = db
    .prepare(`
      SELECT r.uuid, p.title AS place_title, r.rating, r.body, r.status, r.created_at
      FROM reviews r INNER JOIN places p ON p.id = r.place_id
      WHERE r.user_id = ?
    `)
    .all(userId);
  const tickets = db
    .prepare('SELECT id, uuid, subject, category, priority, status, created_at FROM tickets WHERE reporter_user_id = ?')
    .all(userId);
  const ownerRecord = req.user!.owner_id
    ? db
        .prepare('SELECT uuid, name, brand_name, phone, email, verified, created_at FROM owners WHERE id = ?')
        .get(req.user!.owner_id)
    : null;

  logAudit({
    actorUserId: userId,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'user_dsar_exported',
    refType: 'user',
    refId: userId,
    details: 'دریافت خروجی داده‌های شخصی کاربر (DSAR)',
    ip: getClientIp(req),
  });

  res.setHeader('Content-Disposition', `attachment; filename="kojaqom-my-data-${new Date().toISOString().slice(0, 10)}.json"`);
  res.json({
    exported_at_utc: new Date().toISOString(),
    profile,
    owner_profile: ownerRecord,
    bookmarks,
    reviews,
    tickets,
  });
});

/**
 * Self-Service DSAR Erasure / Anonymization (non-owner_admin accounts).
 * Requires current password confirmation for password-based accounts.
 */
publicRouter.post('/user/data-delete', noStoreCache, requireAuth, rateLimit('dsar_delete', 3, 30 * 60 * 1000), (req: AuthedRequest, res) => {
  if (req.user!.role === 'owner_admin') {
    res.status(403).json({ error: 'حساب مدیر اصلی (owner_admin) از این مسیر قابل حذف نیست.' });
    return;
  }
  const confirmText = String(req.body?.confirm || '').trim();
  const currentPassword = String(req.body?.current_password || '');
  if (confirmText !== 'DELETE') {
    res.status(400).json({ error: 'برای تأیید حذف و ناشناس‌سازی داده‌ها باید عبارت DELETE را وارد کنید.' });
    return;
  }

  const userRow = db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(req.user!.id) as
    | { id: number; password_hash: string }
    | undefined;
  if (!userRow) {
    res.status(404).json({ error: 'کاربر یافت نشد.' });
    return;
  }
  if (!currentPassword || !verifyPassword(currentPassword, userRow.password_hash)) {
    res.status(400).json({ error: 'رمز عبور فعلی برای تأیید حذف حساب صحیح نیست.' });
    return;
  }

  const anonTag = crypto.randomBytes(6).toString('hex');
  db.transaction(() => {
    db.prepare('DELETE FROM bookmarks WHERE user_id = ?').run(req.user!.id);
    db.prepare(`UPDATE reviews SET author_name = 'کاربر حذف‌شده', user_id = NULL WHERE user_id = ?`).run(req.user!.id);
    db.prepare(`UPDATE ticket_messages SET sender_name = 'کاربر حذف‌شده' WHERE sender_user_id = ?`).run(req.user!.id);
    db.prepare(`
      UPDATE users
      SET name = 'کاربر حذف‌شده',
          email = ?,
          phone = '',
          mobile_e164 = NULL,
          mobile_verified = 0,
          is_active = 0,
          totp_secret_enc = NULL,
          totp_iv = NULL,
          totp_tag = NULL,
          totp_enabled = 0,
          jwt_version = jwt_version + 1
      WHERE id = ?
    `).run(`deleted+${anonTag}@anonymized.kojaqom.local`, req.user!.id);
  })();

  revokeAllUserSessions(req.user!.id);
  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: 'کاربر حذف‌شده',
    action: 'user_dsar_anonymized',
    refType: 'user',
    refId: req.user!.id,
    details: 'ناشناس‌سازی و غیرفعال‌سازی حساب کاربری به درخواست کاربر (DSAR)',
    ip: getClientIp(req),
  });

  res.json({ ok: true, message: 'اطلاعات شخصی شما ناشناس‌سازی و حساب کاربری شما با موفقیت غیرفعال شد.' });
});

publicRouter.get('/user/tickets', noStoreCache, requireAuth, (req: AuthedRequest, res) => {
  const tickets = db
    .prepare(`
      SELECT t.id, t.uuid, t.owner_id, t.reporter_user_id, t.place_id, t.subject,
             t.category, t.priority, t.status, t.created_at, t.updated_at,
             p.title AS place_title, p.slug AS place_slug
      FROM tickets t
      LEFT JOIN places p ON p.id = t.place_id
      WHERE t.reporter_user_id = ?
      ORDER BY t.updated_at DESC, t.id DESC
    `)
    .all(req.user!.id) as Array<Record<string, unknown>>;

  // Batch-load ticket messages in ONE query (zero N+1)
  const msgByTicket = new Map<number, Record<string, unknown>[]>();
  if (tickets.length > 0) {
    const ids = tickets.map((t) => Number(t.id));
    const placeholders = ids.map(() => '?').join(',');
    const msgs = db
      .prepare(`
        SELECT id, ticket_id, sender_user_id, sender_role, sender_name, body, created_at
        FROM ticket_messages
        WHERE ticket_id IN (${placeholders})
        ORDER BY id ASC
      `)
      .all(...ids) as Record<string, unknown>[];
    for (const m of msgs) {
      const tid = Number(m.ticket_id);
      const list = msgByTicket.get(tid) || [];
      list.push(m);
      msgByTicket.set(tid, list);
    }
  }

  const withMsgs = tickets.map((tk) => ({
    ...tk,
    messages: msgByTicket.get(Number(tk.id)) || [],
  }));

  res.json({ items: withMsgs });
});

publicRouter.post(
  '/user/tickets',
  noStoreCache,
  requireAuth,
  rateLimit('user_ticket', 8, 15 * 60 * 1000),
  idempotencyGuard,
  (req: AuthedRequest, res) => {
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

    const info = db
      .prepare(`
        INSERT INTO tickets (uuid, owner_id, reporter_user_id, place_id, subject, category, priority, status)
        VALUES (?, NULL, ?, ?, ?, ?, ?, 'open')
      `)
      .run(
        crypto.randomUUID(),
        req.user!.id,
        placeId,
        subject,
        category,
        category === 'violation_report' ? 'urgent' : 'normal'
      );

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
  }
);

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
  const info = db
    .prepare(`
      INSERT INTO violation_reports (
        uuid, target_type, target_id, place_id, reporter_user_id, reporter_name, reason_code, reason_details, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open')
    `)
    .run(reportUuid, targetType, targetId, resolvedPlaceId, req.user!.id, req.user!.name, reasonCode, reasonDetails);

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
