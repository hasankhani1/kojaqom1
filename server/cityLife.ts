import crypto from 'node:crypto';
import type Database from 'better-sqlite3';

export type TransportMode = 'walking' | 'car' | 'transit' | 'mixed';
export type RouteAudience = 'pilgrim' | 'tourist' | 'family' | 'student' | 'resident' | 'all';
export type EventType = 'religious' | 'cultural' | 'national' | 'commercial';
export type CalendarSystem = 'jalali' | 'hijri' | 'gregorian';

export function generateTrackingCode(prefix = 'KQ-SUG'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `${prefix}-${suffix}`;
}

export function generateTripShareCode(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(8);
  let code = 'trip-';
  for (let i = 0; i < 8; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

export function formatCalendarTriple(isoDateStr: string): {
  jalali: string;
  hijri: string;
  gregorian: string;
} {
  try {
    const normalized = isoDateStr.includes('T')
      ? isoDateStr
      : isoDateStr.includes(' ')
        ? `${isoDateStr.replace(' ', 'T')}Z`
        : `${isoDateStr}T12:00:00Z`;
    const dt = new Date(normalized);
    if (Number.isNaN(dt.getTime())) {
      return { jalali: isoDateStr, hijri: '', gregorian: isoDateStr };
    }
    const jalali = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(dt);
    const hijri = new Intl.DateTimeFormat('fa-IR-u-ca-islamic-umalqura', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(dt);
    const gregorian = new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(dt);
    return { jalali, hijri, gregorian };
  } catch {
    return { jalali: isoDateStr, hijri: '', gregorian: isoDateStr };
  }
}

export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function estimateRouteMetrics(
  stops: Array<{ lat?: number | null; lng?: number | null; duration_minutes?: number | null }>,
  transportMode: TransportMode
): { total_distance_km: number; travel_minutes: number; dwell_minutes: number; total_minutes: number } {
  let distanceKm = 0;
  let dwellMinutes = 0;

  for (let i = 0; i < stops.length; i++) {
    dwellMinutes += Math.max(15, Number(stops[i].duration_minutes || 45));
    if (i > 0) {
      const prev = stops[i - 1];
      const curr = stops[i];
      if (
        Number.isFinite(Number(prev.lat)) &&
        Number.isFinite(Number(prev.lng)) &&
        Number.isFinite(Number(curr.lat)) &&
        Number.isFinite(Number(curr.lng))
      ) {
        distanceKm += haversineDistanceKm(Number(prev.lat), Number(prev.lng), Number(curr.lat), Number(curr.lng));
      }
    }
  }

  // Approximate city movement speed (km/h) accounting for street grid factor (1.3x)
  const routeDistance = Math.round(distanceKm * 1.3 * 100) / 100;
  const speedKmh = transportMode === 'walking' ? 4.2 : transportMode === 'transit' ? 18 : transportMode === 'mixed' ? 10 : 28;
  const travelMinutes = routeDistance > 0 ? Math.max(5, Math.round((routeDistance / speedKmh) * 60)) : 0;

  return {
    total_distance_km: routeDistance,
    travel_minutes: travelMinutes,
    dwell_minutes: dwellMinutes,
    total_minutes: dwellMinutes + travelMinutes,
  };
}

/**
 * Idempotently seeds authentic Stage 4 City Life data:
 * - 3 curated Qom routes with ordered stops linked to existing published places
 * - Multi-calendar (Jalali / Hijri / Gregorian) metadata & occurrences for events + religious occasion
 * - Structured collection_items with per-place editorial commentary
 */
export function seedCityLifeData(db: Database.Database): void {
  // 1. Seed 3 curated Qom Routes idempotently
  const routeCount = (db.prepare('SELECT COUNT(*) AS cnt FROM routes').get() as { cnt: number }).cnt;
  if (routeCount === 0) {
    const insertRoute = db.prepare(`
      INSERT OR IGNORE INTO routes (
        uuid, slug, title_fa, title_ar, title_en, excerpt_fa, description_fa,
        transport_mode, duration_minutes, best_season, audience, difficulty, cover_image, is_published, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    insertRoute.run(
      crypto.randomUUID(),
      'ziyarat-half-day-walk',
      'مسیر زیارتی نیم‌روزهٔ حرم مطهر تا بازار کهنه',
      'مسار الزيارة نصف اليومي من الحرم المطهر إلى السوق القديم',
      'Half-Day Pilgrimage Walk: Holy Shrine to Historic Bazaar',
      'تجربه‌ای آرام و پیاده از زیارت حرم مطهر حضرت معصومه (س) تا گذر از بافت تاریخی، تیمچه بزرگ و خرید سوغات اصیل.',
      'این مسیر برای زائران و خانواده‌هایی طراحی شده که می‌خواهند در حدود ۳.۵ ساعت، هم از فضای معنوی حرم مطهر بهره‌مند شوند و هم با معماری تاریخی بازار قدیم قم و سوغات اصیل آشنا گردند. تمام مسیر پیاده‌رو و مناسب سالمندان و خانواده‌ها است.',
      'walking',
      210,
      'بهار و پاییز (چهارفصل)',
      'pilgrim',
      'easy',
      '/assets/images/place_timcheh_bazaar_1794248980212.jpg',
      1
    );

    insertRoute.run(
      crypto.randomUUID(),
      'historic-qom-heritage',
      'گذر میراث و معماری قم: تیمچه، بافت تاریخی و کافه‌نشینی',
      'جولة التراث والعمارة في قم: التيمجة والسوق التاريخي',
      'Qom Architectural Heritage & Tea House Trail',
      'سفری فرهنگی در دل معماری قاجاری و صفوی قم؛ از نورگیرهای هندسی تیمچه بزرگ تا توقف در فضاهای سنتی صفائیه.',
      'مناسب گردشگران، عکاسان معماری و پژوهشگران فرهنگ شهری. شروع مسیر از بازار کهنه در ساعات صبح (۹ تا ۱۱) برای تماشای تابش نور بر سقف تیمچه پیشنهاد می‌شود و پایان آن در محلهٔ تاریخی صفائیه خواهد بود.',
      'mixed',
      180,
      'پاییز، زمستان و بهار',
      'tourist',
      'easy',
      '/assets/images/place_cafe_restaurant_1794248981879.jpg',
      2
    );

    insertRoute.run(
      crypto.randomUUID(),
      'family-evening-qom',
      'گردش عصرگاهی خانواده، سوهان اصیل و خرید در قم',
      'جولة عائلية مسائية وتذوق السوهان الأصيل في قم',
      'Family Evening Out: Authentic Sohan, Dining & Leisure',
      'برنامه‌ای سبک و خانوادگی برای عصر و شب؛ شامل صرف غذای سنتی، خرید سوهان تازه و گشت‌وگذار شهری.',
      'اگر با خانواده در قم حضور دارید، این مسیر با خودرو و توقف‌های کوتاه طراحی شده تا بدون خستگی از بهترین طعم‌ها، سوهان تازهٔ پخت روز و فضای دلپذیر عصرگاهی شهر لذت ببرید.',
      'car',
      150,
      'چهارفصل (عصر و شب)',
      'family',
      'easy',
      '/assets/images/place_shopping_mall_1794248982201.jpg',
      3
    );
  }

  // Attach stops to routes if none exist yet and published places exist
  const stopsCount = (db.prepare('SELECT COUNT(*) AS cnt FROM route_stops').get() as { cnt: number }).cnt;
  if (stopsCount === 0) {
    const publishedPlaces = db
      .prepare(`
        SELECT id, slug, title, place_type, content_layer
        FROM places
        WHERE status IN ('publish', 'published') AND visibility_status = 'public' AND place_type != 'online_business'
        ORDER BY CASE WHEN content_layer = 'knowledge' THEN 0 ELSE 1 END ASC, id ASC
        LIMIT 10
      `)
      .all() as Array<{ id: number; slug: string; title: string; place_type: string; content_layer: string }>;

    if (publishedPlaces.length >= 2) {
      const findPlace = (keyword: string, fallbackIdx: number) =>
        publishedPlaces.find((p) => p.slug.includes(keyword) || p.title.includes(keyword)) ||
        publishedPlaces[fallbackIdx % publishedPlaces.length];

      const insertStop = db.prepare(`
        INSERT OR IGNORE INTO route_stops (route_id, place_id, stop_order, duration_minutes, note_fa, transit_note_fa)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      const r1 = db.prepare(`SELECT id FROM routes WHERE slug = 'ziyarat-half-day-walk'`).get() as { id: number } | undefined;
      if (r1) {
        const s1 = findPlace('timcheh', 0);
        const s2 = findPlace('sohan', 1);
        const s3 = findPlace('cafe', 2);
        const uniqueStops = Array.from(new Map([s1, s2, s3].map((p) => [p.id, p])).values());
        uniqueStops.forEach((p, idx) => {
          insertStop.run(
            r1.id,
            p.id,
            idx + 1,
            idx === 0 ? 75 : 45,
            idx === 0
              ? 'شروع پیاده‌روی در فضای تاریخی و آرام صبحگاهی با فرصت عکاسی و بازدید کامل.'
              : idx === 1
                ? 'توقف برای خرید سوغات اصیل قم و استراحت کوتاه.'
                : 'صرف نوشیدنی سنتی یا وعده غذایی در پایان مسیر.',
            idx === 0 ? 'نقطه شروع مسیر' : 'حدود ۱۰ دقیقه پیاده‌روی در گذر اصلی'
          );
        });
      }

      const r2 = db.prepare(`SELECT id FROM routes WHERE slug = 'historic-qom-heritage'`).get() as { id: number } | undefined;
      if (r2) {
        const stops = publishedPlaces.slice(0, Math.min(3, publishedPlaces.length));
        stops.forEach((p, idx) => {
          insertStop.run(
            r2.id,
            p.id,
            idx + 1,
            55,
            idx === 0
              ? 'بازدید از معماری سنتی و جزئیات تاریخی بنا در بهترین نور روز.'
              : 'ادامه مسیر در بافت شهری و آشنایی با فرهنگ بومی قم.',
            idx === 0 ? 'شروع در بافت تاریخی' : '۱۲ دقیقه پیاده یا ۵ دقیقه با تاکسی'
          );
        });
      }

      const r3 = db.prepare(`SELECT id FROM routes WHERE slug = 'family-evening-qom'`).get() as { id: number } | undefined;
      if (r3) {
        const stops = publishedPlaces.slice(-Math.min(3, publishedPlaces.length));
        stops.forEach((p, idx) => {
          insertStop.run(
            r3.id,
            p.id,
            idx + 1,
            50,
            idx === 0 ? 'توقف اول خانوادگی با دسترسی آسان پارکینگ.' : 'ادامه گشت عصرگاهی و پذیرایی.',
            idx === 0 ? 'شروع با خودرو' : '۱۰ دقیقه رانندگی داخل شهری'
          );
        });
      }
    }
  }

  // 2. Enrich existing events with multi-calendar metadata + seed a religious evening event if missing
  const religiousEvt = db.prepare(`SELECT id FROM events WHERE slug = 'shab-haye-ziyarat-qom'`).get();
  if (!religiousEvt) {
    const in3Days = new Date(Date.now() + 3 * 86400 * 1000).toISOString().slice(0, 10);
    const triple = formatCalendarTriple(in3Days);
    db.prepare(`
      INSERT OR IGNORE INTO events (
        slug, title, excerpt, description, event_date, location, cover_image, status, lat, lng,
        event_type, calendar_system, jalali_date, hijri_date, occasion_title, ticket_info, is_free, publish_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'upcoming', 34.6416, 50.8789, 'religious', 'hijri', ?, ?, ?, 'ورود برای عموم آزاد و رایگان', 1, 'published')
    `).run(
      'shab-haye-ziyarat-qom',
      'آیین شب‌های زیارت و قرائت دعای کمیل در حرم مطهر',
      'برنامه معنوی شب‌های جمعه همراه با تلاوت قرآن، سخنرانی معارفی و قرائت دعای پرفیض کمیل.',
      'این مراسم مذهبی هر هفته شب‌های جمعه در شبستان امام خمینی (ره) حرم مطهر حضرت فاطمه معصومه (س) با حضور زائران و مجاوران برگزار می‌شود. بخش‌های مجزای آقایان و بانوان و خدمات ویلچر در ورودی‌های اصلی فراهم است.',
      in3Days,
      'قم، حرم مطهر حضرت معصومه (س)، شبستان امام خمینی (ره)',
      '/assets/images/place_timcheh_bazaar_1794248980212.jpg',
      triple.jalali,
      triple.hijri,
      'مناسبت هفتگی شب جمعه و زیارت'
    );
  }

  // Backfill jalali_date, hijri_date, and event_occurrences for all published events missing them
  const allEvents = db
    .prepare('SELECT id, slug, event_date, location, jalali_date, hijri_date, event_type FROM events')
    .all() as Array<{
    id: number;
    slug: string;
    event_date: string;
    location: string;
    jalali_date: string;
    hijri_date: string;
    event_type: string;
  }>;

  const updateEvt = db.prepare(`
    UPDATE events
    SET jalali_date = CASE WHEN COALESCE(jalali_date, '') = '' THEN ? ELSE jalali_date END,
        hijri_date = CASE WHEN COALESCE(hijri_date, '') = '' THEN ? ELSE hijri_date END,
        event_type = CASE WHEN COALESCE(event_type, '') = '' THEN ? ELSE event_type END,
        ticket_info = CASE WHEN COALESCE(ticket_info, '') = '' THEN 'بازدید آزاد / ثبت‌نام در محل' ELSE ticket_info END
    WHERE id = ?
  `);

  const hasOccStmt = db.prepare('SELECT COUNT(*) AS cnt FROM event_occurrences WHERE event_id = ?');
  const insertOcc = db.prepare(`
    INSERT INTO event_occurrences (event_id, start_at_utc, end_at_utc, jalali_label, hijri_label, venue_note, status)
    VALUES (?, ?, ?, ?, ?, ?, 'scheduled')
  `);

  for (const ev of allEvents) {
    const triple = formatCalendarTriple(ev.event_date);
    const inferredType = ev.slug.includes('ziyarat') ? 'religious' : ev.slug.includes('handicrafts') ? 'cultural' : 'cultural';
    updateEvt.run(triple.jalali, triple.hijri, inferredType, ev.id);

    const occCnt = (hasOccStmt.get(ev.id) as { cnt: number }).cnt;
    if (occCnt === 0) {
      insertOcc.run(
        ev.id,
        `${ev.event_date}T14:30:00Z`,
        `${ev.event_date}T17:30:00Z`,
        `${triple.jalali} — ساعت ۱۸:۰۰ تا ۲۱:۰۰`,
        triple.hijri,
        ev.location
      );
    }
  }

  // 3. Backfill structured collection_items from collections.place_ids_json if empty
  const colItemCnt = (db.prepare('SELECT COUNT(*) AS cnt FROM collection_items').get() as { cnt: number }).cnt;
  if (colItemCnt === 0) {
    const cols = db.prepare('SELECT id, title, place_ids_json FROM collections').all() as Array<{
      id: number;
      title: string;
      place_ids_json: string;
    }>;
    const placeExists = db.prepare('SELECT id FROM places WHERE id = ?');
    const insertColItem = db.prepare(`
      INSERT OR IGNORE INTO collection_items (collection_id, place_id, sort_order, editorial_note_fa)
      VALUES (?, ?, ?, ?)
    `);
    for (const col of cols) {
      let ids: number[] = [];
      try {
        ids = JSON.parse(col.place_ids_json || '[]') as number[];
      } catch {
        ids = [];
      }
      ids.forEach((pid, idx) => {
        if (Number.isInteger(pid) && placeExists.get(pid)) {
          insertColItem.run(
            col.id,
            pid,
            idx + 1,
            `منتخب تحریریه کجاقم در مجموعه «${col.title}» — بررسی‌شده از نظر کیفیت، دسترسی و تجربه بازدید.`
          );
        }
      });
    }
  }
}
