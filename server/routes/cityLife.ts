import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { emitCrmEvent } from '../automation.ts';
import { requirePublicCaptcha } from '../captcha.ts';
import {
  estimateRouteMetrics,
  formatCalendarTriple,
  generateTrackingCode,
  generateTripShareCode,
  TransportMode,
} from '../cityLife.ts';
import { db, logAudit } from '../db.ts';
import { capturePlaceSnapshot, createPlaceRevision } from '../knowledge.ts';
import {
  assertStewardOwnsPlace,
  AuthedRequest,
  getClientIp,
  noStoreCache,
  rateLimit,
  requireAuth,
  requirePermission,
  requireSteward,
} from '../middleware.ts';

const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,90}$/;

const PUBLIC_PLACE_JOIN_GUARD = `
  p.status IN ('publish', 'published')
  AND p.visibility_status = 'public'
  AND COALESCE(o.is_blocked, 0) = 0
  AND (COALESCE(p.content_layer, 'commercial') != 'knowledge' OR COALESCE(p.editorial_status, 'published') = 'published')
`;

// ============================================================================
// Validation Schemas
// ============================================================================

const createTripSchema = z.object({
  title: z.string().trim().min(2, 'عنوان برنامه سفر الزامی است.').max(120),
  persona: z.enum(['pilgrim', 'tourist', 'resident', 'student', 'family']).optional().default('tourist'),
  trip_date: z.string().trim().max(30).optional().default(''),
  transport_mode: z.enum(['walking', 'car', 'transit', 'mixed']).optional().default('walking'),
  notes: z.string().trim().max(1500).optional().default(''),
  is_public: z.boolean().optional().default(true),
  stops: z
    .array(
      z.object({
        place_id: z.number().int().positive(),
        duration_minutes: z.number().int().min(15).max(480).optional().default(45),
        note: z.string().trim().max(300).optional().default(''),
      })
    )
    .min(1, 'حداقل یک ایستگاه باید در برنامه سفر انتخاب شود.')
    .max(15, 'حداکثر ۱۵ ایستگاه در هر برنامه سفر مجاز است.'),
});

const publicSuggestionSchema = z.object({
  target_type: z.enum(['place', 'new_place', 'event', 'route', 'general']).default('place'),
  place_id: z.number().int().positive().nullable().optional().default(null),
  suggestion_kind: z
    .enum(['correction', 'new_place', 'hours_update', 'photo_report'])
    .default('correction'),
  submitter_name: z.string().trim().min(2, 'نام ارسال‌کننده الزامی است.').max(100),
  submitter_contact: z.string().trim().max(120).optional().default(''),
  summary: z.string().trim().min(6, 'خلاصه پیشنهاد (حداقل ۶ کاراکتر) الزامی است.').max(240),
  details: z.string().trim().max(3000).optional().default(''),
  proposed_changes: z
    .object({
      address: z.string().trim().max(300).optional(),
      phone: z.string().trim().max(60).optional(),
      working_hours_note: z.string().trim().max(400).optional(),
      excerpt: z.string().trim().max(400).optional(),
      new_place_title: z.string().trim().max(160).optional(),
      new_place_kind: z.string().trim().max(50).optional(),
    })
    .optional()
    .default({}),
  website_hp: z.string().optional().default(''),
});

const stewardSuggestionSchema = z.object({
  summary: z.string().trim().min(6, 'خلاصه اصلاح پیشنهادی الزامی است.').max(240),
  details: z.string().trim().max(3000).optional().default(''),
  proposed_changes: z
    .object({
      address: z.string().trim().max(300).optional(),
      phone: z.string().trim().max(60).optional(),
      excerpt: z.string().trim().max(400).optional(),
      description: z.string().trim().max(10000).optional(),
      visiting_etiquette: z.string().trim().max(2000).optional(),
      pilgrimage_hours: z.string().trim().max(1000).optional(),
    })
    .optional()
    .default({}),
});

const decideSuggestionSchema = z.object({
  status: z.enum(['in_review', 'approved', 'rejected', 'applied']),
  public_response: z.string().trim().max(1200).optional().default(''),
  apply_to_place: z.boolean().optional().default(false),
});

const adminRouteSchema = z.object({
  slug: z.string().trim().regex(SLUG_REGEX, 'اسلاگ مسیر نامعتبر است.'),
  title_fa: z.string().trim().min(3).max(180),
  title_ar: z.string().trim().max(180).optional().default(''),
  title_en: z.string().trim().max(180).optional().default(''),
  excerpt_fa: z.string().trim().max(400).optional().default(''),
  description_fa: z.string().trim().max(8000).optional().default(''),
  transport_mode: z.enum(['walking', 'car', 'transit', 'mixed']).default('walking'),
  duration_minutes: z.number().int().min(30).max(1440).default(150),
  best_season: z.string().trim().max(100).optional().default('چهارفصل'),
  audience: z.enum(['pilgrim', 'tourist', 'family', 'student', 'resident', 'all']).default('all'),
  difficulty: z.enum(['easy', 'moderate', 'challenging']).default('easy'),
  cover_image: z.string().trim().max(500).optional().default('/assets/images/place_timcheh_bazaar_1794248980212.jpg'),
  is_published: z.boolean().optional().default(true),
  sort_order: z.number().int().min(0).max(999).optional().default(10),
  stops: z
    .array(
      z.object({
        place_id: z.number().int().positive(),
        duration_minutes: z.number().int().min(15).max(360).default(45),
        note_fa: z.string().trim().max(500).optional().default(''),
        transit_note_fa: z.string().trim().max(300).optional().default(''),
      })
    )
    .max(20)
    .optional()
    .default([]),
});

const adminEventSchema = z.object({
  slug: z.string().trim().regex(SLUG_REGEX, 'اسلاگ رویداد نامعتبر است.'),
  title: z.string().trim().min(3).max(180),
  excerpt: z.string().trim().max(400).optional().default(''),
  description: z.string().trim().max(8000).optional().default(''),
  event_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'تاریخ رویداد باید فرمت YYYY-MM-DD باشد.'),
  location: z.string().trim().min(2).max(240),
  cover_image: z.string().trim().max(500).optional().default('/assets/images/event_cultural_festival_1795948309558.jpg'),
  event_type: z.enum(['religious', 'cultural', 'national', 'commercial']).default('cultural'),
  calendar_system: z.enum(['jalali', 'hijri', 'gregorian']).default('jalali'),
  jalali_date: z.string().trim().max(80).optional().default(''),
  hijri_date: z.string().trim().max(80).optional().default(''),
  occasion_title: z.string().trim().max(180).optional().default(''),
  ticket_info: z.string().trim().max(200).optional().default('بازدید آزاد'),
  is_free: z.boolean().optional().default(true),
  place_id: z.number().int().positive().nullable().optional().default(null),
  lat: z.number().min(33.5).max(35.5).optional().default(34.6416),
  lng: z.number().min(49.5).max(52.0).optional().default(50.8789),
  publish_status: z.enum(['draft', 'published']).optional().default('published'),
  occurrences: z
    .array(
      z.object({
        start_at_utc: z.string().trim().min(10).max(40),
        end_at_utc: z.string().trim().max(40).optional().default(''),
        jalali_label: z.string().trim().max(140).optional().default(''),
        hijri_label: z.string().trim().max(140).optional().default(''),
        venue_note: z.string().trim().max(240).optional().default(''),
      })
    )
    .max(20)
    .optional(),
});

function loadRouteStops(routeId: number) {
  return db
    .prepare(`
      SELECT rs.id, rs.stop_order, rs.duration_minutes, rs.note_fa, rs.transit_note_fa,
             p.id AS place_id, p.uuid AS place_uuid, p.slug AS place_slug, p.title AS place_title,
             p.excerpt AS place_excerpt, p.address AS place_address, p.lat, p.lng, p.cover_image,
             COALESCE(p.content_layer, 'commercial') AS content_layer,
             pk.code AS kind_code, pk.title_fa AS kind_title_fa, pk.color AS kind_color,
             n.name AS neighborhood_name
      FROM route_stops rs
      INNER JOIN places p ON p.id = rs.place_id
      LEFT JOIN owners o ON o.id = p.owner_id
      LEFT JOIN place_kinds pk ON pk.id = p.kind_id
      LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
      WHERE rs.route_id = ? AND ${PUBLIC_PLACE_JOIN_GUARD}
      ORDER BY rs.stop_order ASC
    `)
    .all(routeId) as Array<Record<string, unknown>>;
}

// ============================================================================
// 1. Public City Life & Reference Router (mounted at /api)
// ============================================================================
export const publicCityLifeRouter = Router();

// ---- Curated Routes ----
publicCityLifeRouter.get('/routes', (req, res) => {
  const audience = String(req.query.audience || '').trim();
  const transport = String(req.query.transport_mode || '').trim();
  const q = String(req.query.q || '').trim();

  const conditions = ['r.is_published = 1'];
  const params: unknown[] = [];

  if (audience && ['pilgrim', 'tourist', 'family', 'student', 'resident', 'all'].includes(audience)) {
    conditions.push(`(r.audience = ? OR r.audience = 'all')`);
    params.push(audience);
  }
  if (transport && ['walking', 'car', 'transit', 'mixed'].includes(transport)) {
    conditions.push('r.transport_mode = ?');
    params.push(transport);
  }
  if (q) {
    const like = `%${q}%`;
    conditions.push('(r.title_fa LIKE ? OR r.excerpt_fa LIKE ? OR r.description_fa LIKE ?)');
    params.push(like, like, like);
  }

  const rows = db
    .prepare(`
      SELECT r.*
      FROM routes r
      WHERE ${conditions.join(' AND ')}
      ORDER BY r.sort_order ASC, r.id ASC
    `)
    .all(...params) as Array<Record<string, unknown>>;

  const items = rows.map((r) => {
    const stops = loadRouteStops(Number(r.id));
    const metrics = estimateRouteMetrics(
      stops.map((s) => ({
        lat: Number(s.lat),
        lng: Number(s.lng),
        duration_minutes: Number(s.duration_minutes),
      })),
      (String(r.transport_mode || 'walking') as TransportMode)
    );
    return {
      ...r,
      stops_count: stops.length,
      stops_preview: stops.slice(0, 4).map((s) => ({
        stop_order: s.stop_order,
        place_id: s.place_id,
        place_slug: s.place_slug,
        place_title: s.place_title,
        kind_color: s.kind_color || '#0F766E',
      })),
      metrics,
    };
  });

  res.json({ items });
});

publicCityLifeRouter.get('/routes/:slug', (req, res) => {
  const key = String(req.params.slug || '').trim();
  const route = db
    .prepare(`SELECT * FROM routes WHERE is_published = 1 AND (slug = ? OR uuid = ?) LIMIT 1`)
    .get(key, key) as Record<string, unknown> | undefined;

  if (!route) {
    res.status(404).json({ error: 'مسیر گردش مورد نظر یافت نشد.' });
    return;
  }

  const stops = loadRouteStops(Number(route.id));
  const metrics = estimateRouteMetrics(
    stops.map((s) => ({
      lat: Number(s.lat),
      lng: Number(s.lng),
      duration_minutes: Number(s.duration_minutes),
    })),
    (String(route.transport_mode || 'walking') as TransportMode)
  );

  res.json({ route, stops, metrics });
});

// ---- Interactive Trip Planner (Saved & Shareable Trips) ----
function hydrateTrip(row: Record<string, unknown>) {
  let rawStops: Array<{ place_id: number; duration_minutes?: number; note?: string }> = [];
  try {
    rawStops = JSON.parse(String(row.stops_json || '[]'));
  } catch {
    rawStops = [];
  }

  const placeIds = rawStops.map((s) => Number(s.place_id)).filter((id) => Number.isInteger(id) && id > 0);
  const placeMap = new Map<number, Record<string, unknown>>();
  if (placeIds.length > 0) {
    const placeholders = placeIds.map(() => '?').join(',');
    const places = db
      .prepare(`
        SELECT p.id, p.uuid, p.slug, p.title, p.excerpt, p.address, p.lat, p.lng, p.cover_image,
               COALESCE(p.content_layer, 'commercial') AS content_layer,
               pk.code AS kind_code, pk.title_fa AS kind_title_fa, pk.color AS kind_color,
               n.name AS neighborhood_name
        FROM places p
        LEFT JOIN owners o ON o.id = p.owner_id
        LEFT JOIN place_kinds pk ON pk.id = p.kind_id
        LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
        WHERE p.id IN (${placeholders}) AND ${PUBLIC_PLACE_JOIN_GUARD}
      `)
      .all(...placeIds) as Array<Record<string, unknown>>;
    for (const p of places) {
      placeMap.set(Number(p.id), p);
    }
  }

  const stops = rawStops
    .map((s, idx) => {
      const p = placeMap.get(Number(s.place_id));
      if (!p) return null;
      return {
        stop_order: idx + 1,
        place_id: Number(p.id),
        place_slug: String(p.slug),
        place_title: String(p.title),
        place_address: String(p.address || ''),
        lat: Number(p.lat),
        lng: Number(p.lng),
        cover_image: String(p.cover_image || ''),
        content_layer: String(p.content_layer || 'commercial'),
        kind_code: String(p.kind_code || ''),
        kind_title_fa: String(p.kind_title_fa || ''),
        kind_color: String(p.kind_color || '#0F766E'),
        neighborhood_name: String(p.neighborhood_name || ''),
        duration_minutes: Number(s.duration_minutes || 45),
        note: String(s.note || ''),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const metrics = estimateRouteMetrics(stops, (String(row.transport_mode || 'walking') as TransportMode));

  return {
    id: row.id,
    uuid: row.uuid,
    share_code: row.share_code,
    title: row.title,
    persona: row.persona,
    trip_date: row.trip_date,
    transport_mode: row.transport_mode,
    notes: row.notes,
    is_public: Number(row.is_public) === 1,
    created_at: row.created_at,
    stops,
    metrics,
  };
}

publicCityLifeRouter.get('/trips/my', noStoreCache, requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM saved_trips WHERE user_id = ? ORDER BY id DESC LIMIT 30')
    .all(req.user!.id) as Array<Record<string, unknown>>;
  res.json({ items: rows.map(hydrateTrip) });
});

publicCityLifeRouter.get('/trips/:shareCode', (req: AuthedRequest, res) => {
  const code = String(req.params.shareCode || '').trim();
  const row = db
    .prepare('SELECT * FROM saved_trips WHERE share_code = ? OR uuid = ? LIMIT 1')
    .get(code, code) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'برنامه سفر مورد نظر یافت نشد.' });
    return;
  }

  const isOwner = Boolean(req.user && row.user_id && Number(row.user_id) === req.user.id);
  if (Number(row.is_public) !== 1 && !isOwner && !req.user?.is_staff) {
    res.status(403).json({ error: 'این برنامه سفر خصوصی است.' });
    return;
  }

  res.json({ trip: hydrateTrip(row) });
});

publicCityLifeRouter.post('/trips', rateLimit('create_trip', 15, 10 * 60 * 1000), (req: AuthedRequest, res) => {
  const parsed = createTripSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات برنامه سفر نامعتبر است.' });
    return;
  }

  const d = parsed.data;
  // Validate that every stop belongs to a published, public, unblocked place
  const requestedIds = Array.from(new Set(d.stops.map((s) => s.place_id)));
  const placeholders = requestedIds.map(() => '?').join(',');
  const validPlaces = db
    .prepare(`
      SELECT p.id FROM places p
      LEFT JOIN owners o ON o.id = p.owner_id
      WHERE p.id IN (${placeholders}) AND ${PUBLIC_PLACE_JOIN_GUARD}
    `)
    .all(...requestedIds) as Array<{ id: number }>;
  const validSet = new Set(validPlaces.map((p) => p.id));

  const cleanStops = d.stops.filter((s) => validSet.has(s.place_id));
  if (cleanStops.length === 0) {
    res.status(400).json({ error: 'هیچ مکان منتشرشده و معتبری برای ایستگاه‌های سفر یافت نشد.' });
    return;
  }

  const tripUuid = crypto.randomUUID();
  const shareCode = generateTripShareCode();
  const info = db
    .prepare(`
      INSERT INTO saved_trips (uuid, share_code, user_id, title, persona, trip_date, transport_mode, stops_json, notes, is_public)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      tripUuid,
      shareCode,
      req.user?.id || null,
      d.title,
      d.persona,
      d.trip_date,
      d.transport_mode,
      JSON.stringify(cleanStops),
      d.notes,
      d.is_public ? 1 : 0
    );

  const created = db.prepare('SELECT * FROM saved_trips WHERE id = ?').get(info.lastInsertRowid) as Record<string, unknown>;
  res.status(201).json({
    ok: true,
    trip: hydrateTrip(created),
    message: 'برنامه سفر شما با موفقیت ذخیره شد و لینک اشتراک‌گذاری آماده است.',
  });
});

publicCityLifeRouter.delete('/trips/:id', noStoreCache, requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, user_id FROM saved_trips WHERE id = ?').get(id) as
    | { id: number; user_id: number | null }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'برنامه سفر یافت نشد.' });
    return;
  }
  if (existing.user_id !== req.user!.id && !req.user!.is_staff) {
    res.status(403).json({ error: 'شما مجاز به حذف این برنامه سفر نیستید.' });
    return;
  }
  db.prepare('DELETE FROM saved_trips WHERE id = ?').run(id);
  res.json({ ok: true, message: 'برنامه سفر حذف شد.' });
});

// ---- Multi-Calendar Events (Jalali / Hijri / Gregorian + Occurrences) ----
publicCityLifeRouter.get('/events/calendar', (req, res) => {
  const eventType = String(req.query.event_type || '').trim();
  const calSystem = String(req.query.calendar_system || '').trim();
  const q = String(req.query.q || '').trim();

  const conditions = [`COALESCE(e.publish_status, 'published') = 'published'`];
  const params: unknown[] = [];

  if (eventType && ['religious', 'cultural', 'national', 'commercial'].includes(eventType)) {
    conditions.push('e.event_type = ?');
    params.push(eventType);
  }
  if (calSystem && ['jalali', 'hijri', 'gregorian'].includes(calSystem)) {
    conditions.push('e.calendar_system = ?');
    params.push(calSystem);
  }
  if (q) {
    const like = `%${q}%`;
    conditions.push('(e.title LIKE ? OR e.excerpt LIKE ? OR e.location LIKE ? OR e.occasion_title LIKE ?)');
    params.push(like, like, like, like);
  }

  const rows = db
    .prepare(`
      SELECT e.*, p.slug AS place_slug, p.title AS place_title
      FROM events e
      LEFT JOIN places p ON p.id = e.place_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY e.event_date ASC, e.id DESC
      LIMIT 60
    `)
    .all(...params) as Array<Record<string, unknown>>;

  const occStmt = db.prepare(
    'SELECT id, start_at_utc, end_at_utc, jalali_label, hijri_label, venue_note, status FROM event_occurrences WHERE event_id = ? ORDER BY start_at_utc ASC'
  );

  const items = rows.map((ev) => {
    const triple = formatCalendarTriple(String(ev.event_date || ''));
    return {
      ...ev,
      is_free: Number(ev.is_free ?? 1) === 1,
      jalali_date: String(ev.jalali_date || '') || triple.jalali,
      hijri_date: String(ev.hijri_date || '') || triple.hijri,
      gregorian_date: triple.gregorian,
      occurrences: occStmt.all(Number(ev.id)),
    };
  });

  const todayTriple = formatCalendarTriple(new Date().toISOString().slice(0, 10));
  res.json({ today: todayTriple, items });
});

function escapeIcsText(raw: string): string {
  return String(raw || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .slice(0, 1000);
}

function toIcsUtcStamp(isoOrDate: string, fallbackHourUtc = '060000'): string {
  const clean = String(isoOrDate || '').trim();
  const parsed = new Date(clean);
  if (!Number.isNaN(parsed.getTime()) && clean.includes('T')) {
    return parsed.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  }
  const dateOnly = clean.slice(0, 10).replace(/-/g, '');
  if (/^\d{8}$/.test(dateOnly)) {
    return `${dateOnly}T${fallbackHourUtc}Z`;
  }
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

publicCityLifeRouter.get('/events/:slug', (req, res) => {
  const slug = String(req.params.slug || '').trim();
  const ev = db
    .prepare(`
      SELECT e.*, p.slug AS place_slug, p.title AS place_title
      FROM events e
      LEFT JOIN places p ON p.id = e.place_id
      WHERE COALESCE(e.publish_status, 'published') = 'published'
        AND (e.slug = ? OR CAST(e.id AS TEXT) = ?)
      LIMIT 1
    `)
    .get(slug, slug) as Record<string, unknown> | undefined;

  if (!ev) {
    res.status(404).json({ error: 'رویداد مورد نظر یافت نشد.' });
    return;
  }

  const occurrences = db
    .prepare(
      'SELECT id, start_at_utc, end_at_utc, jalali_label, hijri_label, venue_note, status FROM event_occurrences WHERE event_id = ? ORDER BY start_at_utc ASC'
    )
    .all(Number(ev.id));

  const triple = formatCalendarTriple(String(ev.event_date || ''));
  res.json({
    event: {
      ...ev,
      is_free: Number(ev.is_free ?? 1) === 1,
      jalali_date: String(ev.jalali_date || '') || triple.jalali,
      hijri_date: String(ev.hijri_date || '') || triple.hijri,
      gregorian_date: triple.gregorian,
      occurrences,
    },
  });
});

publicCityLifeRouter.get('/events/:slug/ics', (req, res) => {
  const slug = String(req.params.slug || '').trim();
  const ev = db
    .prepare(`
      SELECT e.*, p.slug AS place_slug, p.title AS place_title
      FROM events e
      LEFT JOIN places p ON p.id = e.place_id
      WHERE COALESCE(e.publish_status, 'published') = 'published'
        AND (e.slug = ? OR CAST(e.id AS TEXT) = ?)
      LIMIT 1
    `)
    .get(slug, slug) as Record<string, unknown> | undefined;

  if (!ev) {
    res.status(404).json({ error: 'رویداد مورد نظر یافت نشد.' });
    return;
  }

  const occ = db
    .prepare('SELECT start_at_utc, end_at_utc FROM event_occurrences WHERE event_id = ? ORDER BY start_at_utc ASC LIMIT 1')
    .get(Number(ev.id)) as { start_at_utc?: string; end_at_utc?: string } | undefined;

  const dtStart = toIcsUtcStamp(occ?.start_at_utc || String(ev.event_date || ''), '060000');
  const dtEnd = toIcsUtcStamp(occ?.end_at_utc || String(ev.event_date || ''), '090000');
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const safeFileSlug = String(ev.slug || `event-${ev.id}`).replace(/[^a-z0-9-]/gi, '').slice(0, 64) || 'event';

  const descriptionParts = [
    String(ev.excerpt || ev.description || ''),
    ev.occasion_title ? `مناسبت: ${String(ev.occasion_title)}` : '',
    ev.ticket_info ? `ورودی: ${String(ev.ticket_info)}` : '',
  ].filter(Boolean);

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//KojaQom//Qom City Platform//FA',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:event-${Number(ev.id)}@kojaqom.ir`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(String(ev.title || 'رویداد قم'))}`,
    `DESCRIPTION:${escapeIcsText(descriptionParts.join(' — '))}`,
    `LOCATION:${escapeIcsText(String(ev.location || 'قم'))}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];

  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="kojaqom-${safeFileSlug}.ics"`);
  res.send(icsLines.join('\r\n'));
});

// ---- Curated Collection Detail (with per-item editorial commentary) ----
publicCityLifeRouter.get('/collections/:slug', (req, res) => {
  const key = String(req.params.slug || '').trim();
  const col = db
    .prepare(`SELECT * FROM collections WHERE COALESCE(status, 'published') = 'published' AND (slug = ? OR uuid = ?) LIMIT 1`)
    .get(key, key) as Record<string, unknown> | undefined;

  if (!col) {
    res.status(404).json({ error: 'مجموعه مورد نظر یافت نشد.' });
    return;
  }

  const structuredItems = db
    .prepare(`
      SELECT ci.sort_order, ci.editorial_note_fa,
             p.id, p.uuid, p.slug, p.title, p.excerpt, p.address, p.cover_image, p.rating, p.reviews_count,
             p.place_type, COALESCE(p.content_layer, 'commercial') AS content_layer,
             p.lat, p.lng,
             pk.code AS kind_code, pk.title_fa AS kind_title_fa, pk.color AS kind_color,
             n.name AS neighborhood_name
      FROM collection_items ci
      INNER JOIN places p ON p.id = ci.place_id
      LEFT JOIN owners o ON o.id = p.owner_id
      LEFT JOIN place_kinds pk ON pk.id = p.kind_id
      LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
      WHERE ci.collection_id = ? AND ${PUBLIC_PLACE_JOIN_GUARD}
      ORDER BY ci.sort_order ASC, ci.id ASC
    `)
    .all(Number(col.id)) as Array<Record<string, unknown>>;

  res.json({ collection: col, items: structuredItems });
});

// ---- Public Knowledge Detail: Person & Organization ----
publicCityLifeRouter.get('/knowledge/persons/:slug', (req, res) => {
  const key = String(req.params.slug || '').trim();
  const person = db
    .prepare('SELECT * FROM persons WHERE is_published = 1 AND (slug = ? OR uuid = ?) LIMIT 1')
    .get(key, key) as Record<string, unknown> | undefined;
  if (!person) {
    res.status(404).json({ error: 'شخصیت مورد نظر یافت نشد.' });
    return;
  }
  const places = db
    .prepare(`
      SELECT p.id, p.slug, p.title, p.excerpt, p.cover_image, pp.relation_role, pp.note_fa,
             pk.code AS kind_code, pk.title_fa AS kind_title_fa
      FROM place_persons pp
      INNER JOIN places p ON p.id = pp.place_id
      LEFT JOIN owners o ON o.id = p.owner_id
      LEFT JOIN place_kinds pk ON pk.id = p.kind_id
      WHERE pp.person_id = ? AND ${PUBLIC_PLACE_JOIN_GUARD}
      ORDER BY p.id ASC
    `)
    .all(Number(person.id));
  res.json({ person, places });
});

publicCityLifeRouter.get('/knowledge/organizations/:slug', (req, res) => {
  const key = String(req.params.slug || '').trim();
  const organization = db
    .prepare('SELECT * FROM organizations WHERE is_verified = 1 AND (slug = ? OR uuid = ?) LIMIT 1')
    .get(key, key) as Record<string, unknown> | undefined;
  if (!organization) {
    res.status(404).json({ error: 'نهاد مورد نظر یافت نشد.' });
    return;
  }
  const places = db
    .prepare(`
      SELECT p.id, p.slug, p.title, p.excerpt, p.cover_image, p.last_verified_at,
             pk.code AS kind_code, pk.title_fa AS kind_title_fa
      FROM places p
      LEFT JOIN owners o ON o.id = p.owner_id
      LEFT JOIN place_kinds pk ON pk.id = p.kind_id
      WHERE p.organization_id = ? AND ${PUBLIC_PLACE_JOIN_GUARD}
      ORDER BY p.id ASC
    `)
    .all(Number(organization.id));
  res.json({ organization, places });
});

// ---- Public Suggestions & Privacy-Safe Tracking (/track) ----
publicCityLifeRouter.post(
  '/suggestions',
  rateLimit('public_suggestion', 8, 15 * 60 * 1000),
  requirePublicCaptcha('public_suggestion'),
  (req: AuthedRequest, res) => {
    const parsed = publicSuggestionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات پیشنهاد نامعتبر است.' });
      return;
    }

    const d = parsed.data;
    // Honeypot anti-spam trap (silent accept without persisting spam)
    if (d.website_hp && d.website_hp.trim().length > 0) {
      res.status(201).json({
        ok: true,
        tracking_code: generateTrackingCode('KQ-SUG'),
        message: 'پیشنهاد شما ثبت شد.',
      });
      return;
    }

    let orgId: number | null = null;
    if (d.place_id) {
      const pl = db
        .prepare('SELECT id, organization_id FROM places WHERE id = ?')
        .get(d.place_id) as { id: number; organization_id: number | null } | undefined;
      if (!pl) {
        res.status(404).json({ error: 'مکان انتخاب‌شده یافت نشد.' });
        return;
      }
      orgId = pl.organization_id;
    }

    const trackingCode = generateTrackingCode('KQ-SUG');
    const sugUuid = crypto.randomUUID();
    const info = db
      .prepare(`
        INSERT INTO suggestions (
          uuid, tracking_code, target_type, place_id, organization_id, suggestion_kind,
          submitter_type, submitter_user_id, submitter_name, submitter_contact,
          proposed_changes_json, summary, details, status
        ) VALUES (?, ?, ?, ?, ?, ?, 'public', ?, ?, ?, ?, ?, ?, 'submitted')
      `)
      .run(
        sugUuid,
        trackingCode,
        d.target_type,
        d.place_id,
        orgId,
        d.suggestion_kind,
        req.user?.id || null,
        d.submitter_name,
        d.submitter_contact,
        JSON.stringify(d.proposed_changes || {}),
        d.summary,
        d.details
      );

    logAudit({
      actorUserId: req.user?.id || null,
      actorRole: req.user?.role || 'public',
      actorName: d.submitter_name,
      action: 'public_suggestion_submitted',
      refType: 'suggestion',
      refId: trackingCode,
      details: `ثبت پیشنهاد عمومی (${d.suggestion_kind}): ${d.summary.slice(0, 80)}`,
      ip: getClientIp(req),
    });

    emitCrmEvent({
      eventType: 'suggestion.submitted',
      entityType: 'suggestion',
      entityId: Number(info.lastInsertRowid),
      dedupeScope: `sug:${trackingCode}`,
      payload: {
        suggestion_id: Number(info.lastInsertRowid),
        tracking_code: trackingCode,
        submitter_type: 'public',
        submitter_name: d.submitter_name,
        suggestion_kind: d.suggestion_kind,
        place_id: d.place_id || 0,
        summary: d.summary.slice(0, 140),
      },
    });

    res.status(201).json({
      ok: true,
      id: Number(info.lastInsertRowid),
      tracking_code: trackingCode,
      status: 'submitted',
      message: 'پیشنهاد شما ثبت شد و برای بررسی به تحریریه کجاقم ارسال گردید.',
    });
  }
);

publicCityLifeRouter.get('/track/:trackingCode', noStoreCache, rateLimit('track_lookup', 30, 5 * 60 * 1000), (req, res) => {
  const code = String(req.params.trackingCode || '').trim().toUpperCase();
  if (!/^KQ-[A-Z]{2,5}-[A-Z0-9]{4,10}$/.test(code)) {
    res.status(400).json({ error: 'فرمت کد رهگیری نامعتبر است (مثال: KQ-SUG-AB12CD).' });
    return;
  }

  const row = db
    .prepare(`
      SELECT s.tracking_code, s.target_type, s.suggestion_kind, s.submitter_type,
             s.summary, s.status, s.public_response, s.reviewed_at, s.created_at, s.updated_at,
             p.slug AS place_slug, p.title AS place_title
      FROM suggestions s
      LEFT JOIN places p ON p.id = s.place_id
      WHERE s.tracking_code = ?
      LIMIT 1
    `)
    .get(code) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'پیشنهادی با این کد رهگیری یافت نشد.' });
    return;
  }

  // Strictly return ONLY privacy-safe public fields (never submitter_contact or private notes)
  res.json({ tracking: row });
});

// ============================================================================
// 2. Steward Scoped Suggestions Router (mounted on /api/steward)
// ============================================================================
export const stewardSuggestionsRouter = Router();
stewardSuggestionsRouter.use(noStoreCache, requireSteward);

stewardSuggestionsRouter.get('/suggestions', (req: AuthedRequest, res) => {
  const orgId = req.user!.steward_organization_id!;
  const items = db
    .prepare(`
      SELECT s.id, s.tracking_code, s.place_id, s.suggestion_kind, s.summary, s.details,
             s.proposed_changes_json, s.status, s.public_response, s.reviewed_at, s.created_at,
             p.slug AS place_slug, p.title AS place_title
      FROM suggestions s
      LEFT JOIN places p ON p.id = s.place_id
      WHERE s.organization_id = ?
      ORDER BY s.id DESC
      LIMIT 50
    `)
    .all(orgId);
  res.json({ organization_id: orgId, items });
});

stewardSuggestionsRouter.post('/places/:placeId/suggestions', (req: AuthedRequest, res) => {
  const placeId = Number(req.params.placeId);
  const check = assertStewardOwnsPlace(req.user!, placeId);
  if (!check.ok) {
    res.status(check.status).json({ error: check.error });
    return;
  }

  const parsed = stewardSuggestionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات پیشنهاد متولی نامعتبر است.' });
    return;
  }

  const d = parsed.data;
  const trackingCode = generateTrackingCode('KQ-STW');
  const sugUuid = crypto.randomUUID();
  const orgId = req.user!.steward_organization_id!;

  const info = db
    .prepare(`
      INSERT INTO suggestions (
        uuid, tracking_code, target_type, place_id, organization_id, suggestion_kind,
        submitter_type, submitter_user_id, submitter_name, submitter_contact,
        proposed_changes_json, summary, details, status
      ) VALUES (?, ?, 'place', ?, ?, 'steward_update', 'steward', ?, ?, ?, ?, ?, ?, 'submitted')
    `)
    .run(
      sugUuid,
      trackingCode,
      placeId,
      orgId,
      req.user!.id,
      req.user!.name,
      req.user!.email || '',
      JSON.stringify(d.proposed_changes || {}),
      d.summary,
      d.details
    );

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'steward_suggestion_submitted',
    refType: 'suggestion',
    refId: trackingCode,
    details: `پیشنهاد اصلاح رسمی متولی برای مکان #${placeId}: ${d.summary.slice(0, 80)}`,
    ip: getClientIp(req),
  });

  emitCrmEvent({
    eventType: 'suggestion.submitted',
    entityType: 'suggestion',
    entityId: Number(info.lastInsertRowid),
    dedupeScope: `sug:${trackingCode}`,
    payload: {
      suggestion_id: Number(info.lastInsertRowid),
      tracking_code: trackingCode,
      submitter_type: 'steward',
      submitter_name: req.user!.name,
      suggestion_kind: 'steward_update',
      organization_id: orgId,
      place_id: placeId,
      summary: d.summary.slice(0, 140),
    },
  });

  res.status(201).json({
    ok: true,
    id: Number(info.lastInsertRowid),
    tracking_code: trackingCode,
    status: 'submitted',
    message: 'پیشنهاد اصلاح رسمی نهاد در صف بررسی تحریریه ثبت شد (انتشار پس از تأیید سردبیر انجام می‌شود).',
  });
});

// ============================================================================
// 3. Admin City Life & Suggestions Moderation Router (mounted on /api/admin)
// ============================================================================
export const adminCityLifeRouter = Router();

// ---- Admin Suggestions Moderation Queue ----
adminCityLifeRouter.get('/suggestions', requirePermission('suggestion.decide'), (req, res) => {
  const status = String(req.query.status || '').trim();
  const submitterType = String(req.query.submitter_type || '').trim();
  const conds: string[] = ['1=1'];
  const params: unknown[] = [];

  if (status && ['submitted', 'in_review', 'approved', 'rejected', 'applied'].includes(status)) {
    conds.push('s.status = ?');
    params.push(status);
  }
  if (submitterType && ['public', 'steward'].includes(submitterType)) {
    conds.push('s.submitter_type = ?');
    params.push(submitterType);
  }

  const items = db
    .prepare(`
      SELECT s.*, p.slug AS place_slug, p.title AS place_title,
             org.name_fa AS organization_name,
             ru.name AS reviewer_name
      FROM suggestions s
      LEFT JOIN places p ON p.id = s.place_id
      LEFT JOIN organizations org ON org.id = s.organization_id
      LEFT JOIN users ru ON ru.id = s.reviewed_by
      WHERE ${conds.join(' AND ')}
      ORDER BY CASE WHEN s.status = 'submitted' THEN 0 WHEN s.status = 'in_review' THEN 1 ELSE 2 END ASC, s.id DESC
      LIMIT 120
    `)
    .all(...params);

  res.json({ items });
});

adminCityLifeRouter.patch('/suggestions/:id', requirePermission('suggestion.decide'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = decideSuggestionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات بررسی پیشنهاد نامعتبر است.' });
    return;
  }

  const existing = db.prepare('SELECT * FROM suggestions WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'پیشنهاد یافت نشد.' });
    return;
  }

  const d = parsed.data;
  let finalStatus = d.status;
  let appliedFields: string[] = [];

  // Optional atomic apply of safe proposed fields directly to the linked place (with revision snapshot!)
  if (d.apply_to_place && existing.place_id && (d.status === 'approved' || d.status === 'applied')) {
    const placeId = Number(existing.place_id);
    let proposed: Record<string, unknown> = {};
    try {
      proposed = JSON.parse(String(existing.proposed_changes_json || '{}'));
    } catch {
      proposed = {};
    }

    const allowedKeys = ['address', 'phone', 'excerpt', 'description'] as const;
    const updates: string[] = [];
    const vals: unknown[] = [];

    for (const k of allowedKeys) {
      if (typeof proposed[k] === 'string' && proposed[k].trim().length > 0) {
        updates.push(`${k} = ?`);
        vals.push(proposed[k].trim());
        appliedFields.push(k);
      }
    }

    if (updates.length > 0) {
      const previousSnapshot = capturePlaceSnapshot(db, placeId);
      db.prepare(`UPDATE places SET ${updates.join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(
        ...vals,
        placeId
      );
      createPlaceRevision(db, {
        placeId,
        previousSnapshot,
        editorUserId: req.user!.id,
        editorName: req.user!.name,
        changeSummary: `اعمال پیشنهاد ${String(existing.tracking_code)} (${appliedFields.join(', ')})`,
      });
      finalStatus = 'applied';
    }
  }

  db.prepare(`
    UPDATE suggestions
    SET status = ?, public_response = ?, reviewed_by = ?, reviewed_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ?
  `).run(finalStatus, d.public_response, req.user!.id, id);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'suggestion_decided',
    refType: 'suggestion',
    refId: String(existing.tracking_code),
    details: `تغییر وضعیت پیشنهاد ${String(existing.tracking_code)} به ${finalStatus}`,
    diff: { status: finalStatus, applied_fields: appliedFields, public_response: d.public_response },
    ip: getClientIp(req),
  });

  const updated = db.prepare('SELECT * FROM suggestions WHERE id = ?').get(id);
  res.json({
    ok: true,
    suggestion: updated,
    applied_fields: appliedFields,
    message: 'وضعیت پیشنهاد به‌روزرسانی شد.',
  });
});

// ---- Admin Routes CRUD ----
adminCityLifeRouter.get('/routes', requirePermission('place.read'), (_req, res) => {
  const rows = db.prepare('SELECT * FROM routes ORDER BY sort_order ASC, id DESC').all() as Array<Record<string, unknown>>;
  const items = rows.map((r) => ({
    ...r,
    stops: db
      .prepare(`
        SELECT rs.*, p.title AS place_title, p.slug AS place_slug
        FROM route_stops rs
        INNER JOIN places p ON p.id = rs.place_id
        WHERE rs.route_id = ?
        ORDER BY rs.stop_order ASC
      `)
      .all(Number(r.id)),
  }));
  res.json({ items });
});

adminCityLifeRouter.post('/routes', requirePermission('route.manage'), (req: AuthedRequest, res) => {
  const parsed = adminRouteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات مسیر نامعتبر است.' });
    return;
  }
  const d = parsed.data;
  const dup = db.prepare('SELECT id FROM routes WHERE slug = ?').get(d.slug);
  if (dup) {
    res.status(409).json({ error: 'اسلاگ این مسیر قبلاً ثبت شده است.' });
    return;
  }

  const routeUuid = crypto.randomUUID();
  const tx = db.transaction(() => {
    const info = db
      .prepare(`
        INSERT INTO routes (
          uuid, slug, title_fa, title_ar, title_en, excerpt_fa, description_fa,
          transport_mode, duration_minutes, best_season, audience, difficulty,
          cover_image, is_published, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        routeUuid,
        d.slug,
        d.title_fa,
        d.title_ar,
        d.title_en,
        d.excerpt_fa,
        d.description_fa,
        d.transport_mode,
        d.duration_minutes,
        d.best_season,
        d.audience,
        d.difficulty,
        d.cover_image,
        d.is_published ? 1 : 0,
        d.sort_order
      );
    const routeId = Number(info.lastInsertRowid);
    const insertStop = db.prepare(`
      INSERT INTO route_stops (route_id, place_id, stop_order, duration_minutes, note_fa, transit_note_fa)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    d.stops.forEach((s, idx) => {
      insertStop.run(routeId, s.place_id, idx + 1, s.duration_minutes, s.note_fa, s.transit_note_fa);
    });
    return routeId;
  });

  const routeId = tx();
  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'route_created',
    refType: 'route',
    refId: d.slug,
    details: `ایجاد مسیر گردش «${d.title_fa}» با ${d.stops.length} ایستگاه`,
    ip: getClientIp(req),
  });

  res.status(201).json({ ok: true, id: routeId, slug: d.slug, message: 'مسیر گردش جدید ثبت شد.' });
});

adminCityLifeRouter.patch('/routes/:id', requirePermission('route.manage'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM routes WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'مسیر یافت نشد.' });
    return;
  }

  const partial = adminRouteSchema.partial().safeParse(req.body);
  if (!partial.success) {
    res.status(400).json({ error: partial.error.issues[0]?.message || 'اطلاعات ویرایش مسیر نامعتبر است.' });
    return;
  }
  const d = partial.data;

  db.transaction(() => {
    db.prepare(`
      UPDATE routes
      SET title_fa = ?, excerpt_fa = ?, description_fa = ?, transport_mode = ?,
          duration_minutes = ?, best_season = ?, audience = ?, difficulty = ?,
          is_published = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      d.title_fa ?? String(existing.title_fa),
      d.excerpt_fa ?? String(existing.excerpt_fa || ''),
      d.description_fa ?? String(existing.description_fa || ''),
      d.transport_mode ?? String(existing.transport_mode || 'walking'),
      d.duration_minutes ?? Number(existing.duration_minutes || 120),
      d.best_season ?? String(existing.best_season || 'چهارفصل'),
      d.audience ?? String(existing.audience || 'all'),
      d.difficulty ?? String(existing.difficulty || 'easy'),
      d.is_published !== undefined ? (d.is_published ? 1 : 0) : Number(existing.is_published),
      id
    );

    if (d.stops) {
      db.prepare('DELETE FROM route_stops WHERE route_id = ?').run(id);
      const insertStop = db.prepare(`
        INSERT INTO route_stops (route_id, place_id, stop_order, duration_minutes, note_fa, transit_note_fa)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      d.stops.forEach((s, idx) => {
        insertStop.run(id, s.place_id, idx + 1, s.duration_minutes, s.note_fa, s.transit_note_fa);
      });
    }
  })();

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'route_updated',
    refType: 'route',
    refId: String(existing.slug),
    details: `ویرایش مسیر «${d.title_fa ?? String(existing.title_fa)}»`,
    ip: getClientIp(req),
  });

  res.json({ ok: true, message: 'مسیر گردش به‌روزرسانی شد.' });
});

adminCityLifeRouter.delete('/routes/:id', requirePermission('route.manage'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, slug, title_fa FROM routes WHERE id = ?').get(id) as
    | { id: number; slug: string; title_fa: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'مسیر یافت نشد.' });
    return;
  }
  db.prepare('DELETE FROM routes WHERE id = ?').run(id);
  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'route_deleted',
    refType: 'route',
    refId: existing.slug,
    details: `حذف مسیر «${existing.title_fa}»`,
    ip: getClientIp(req),
  });
  res.json({ ok: true, message: 'مسیر گردش حذف شد.' });
});

// ---- Admin Multi-Calendar Events CRUD ----
adminCityLifeRouter.post('/events/calendar', requirePermission('content.manage'), (req: AuthedRequest, res) => {
  const parsed = adminEventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات رویداد نامعتبر است.' });
    return;
  }
  const d = parsed.data;
  const dup = db.prepare('SELECT id FROM events WHERE slug = ?').get(d.slug);
  if (dup) {
    res.status(409).json({ error: 'اسلاگ این رویداد قبلاً ثبت شده است.' });
    return;
  }

  const triple = formatCalendarTriple(d.event_date);
  const jalali = d.jalali_date || triple.jalali;
  const hijri = d.hijri_date || triple.hijri;

  const eventId = db.transaction(() => {
    const info = db
      .prepare(`
        INSERT INTO events (
          slug, title, excerpt, description, event_date, location, cover_image, status,
          lat, lng, event_type, calendar_system, jalali_date, hijri_date,
          occasion_title, ticket_info, is_free, place_id, publish_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'upcoming', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        d.slug,
        d.title,
        d.excerpt,
        d.description,
        d.event_date,
        d.location,
        d.cover_image,
        d.lat,
        d.lng,
        d.event_type,
        d.calendar_system,
        jalali,
        hijri,
        d.occasion_title,
        d.ticket_info,
        d.is_free ? 1 : 0,
        d.place_id,
        d.publish_status
      );
    const id = Number(info.lastInsertRowid);
    const occs = d.occurrences && d.occurrences.length > 0
      ? d.occurrences
      : [
          {
            start_at_utc: `${d.event_date}T14:30:00Z`,
            end_at_utc: `${d.event_date}T17:30:00Z`,
            jalali_label: jalali,
            hijri_label: hijri,
            venue_note: d.location,
          },
        ];
    const insertOcc = db.prepare(`
      INSERT INTO event_occurrences (event_id, start_at_utc, end_at_utc, jalali_label, hijri_label, venue_note, status)
      VALUES (?, ?, ?, ?, ?, ?, 'scheduled')
    `);
    for (const o of occs) {
      insertOcc.run(id, o.start_at_utc, o.end_at_utc || null, o.jalali_label || jalali, o.hijri_label || hijri, o.venue_note || d.location);
    }
    return id;
  })();

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'calendar_event_created',
    refType: 'event',
    refId: d.slug,
    details: `ایجاد رویداد چندتقویمی «${d.title}» (${d.event_type})`,
    ip: getClientIp(req),
  });

  res.status(201).json({ ok: true, id: eventId, slug: d.slug, jalali_date: jalali, hijri_date: hijri });
});
