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
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kq-stage3-data-'));
process.env.JWT_SECRET = 'stage3-test-jwt-secret-key-at-least-32-chars-long';
process.env.SECRETS_MASTER_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const dbMod = await import('../server/db.ts');
const authMod = await import('../server/auth.ts');
const mwMod = await import('../server/middleware.ts');
const { publicRouter } = await import('../server/routes/public.ts');
const { seoRouter } = await import('../server/routes/seo.ts');
const { savePlaceFieldValues, validatePlaceFieldValues } = await import('../server/fieldRegistry.ts');
const { buildPlaceSchemaJsonLd } = await import('../src/lib/seo.ts');

let server: http.Server;
let baseUrl = '';
let citizenToken = '';
let religiousPlaceId = 0;
let religiousSlug = 'haram-stage3-test';
let draftKnowledgeSlug = 'draft-historic-stage3-test';
let promotedCommercialSlug = 'vip-restaurant-stage3-test';
let blockedCommercialSlug = 'blocked-shop-stage3-test';

describe('Stage 3 — Public Site Core: 3-Layer Search, Sacred Zero-Ads, GeoJSON Map, Strict Moderation & SEO', () => {
  before(async () => {
    dbMod.initSchema();

    dbMod.db.prepare(`INSERT OR IGNORE INTO categories (slug, name, sort_order) VALUES ('cat-s3', 'خدمات و گردشگری', 1)`).run();
    const catRow = dbMod.db.prepare(`SELECT id FROM categories WHERE slug = 'cat-s3'`).get() as { id: number };

    dbMod.db
      .prepare(`INSERT OR IGNORE INTO neighborhoods (slug, name, lat, lng) VALUES ('astaneh-s3', 'میدان آستانه مرحله۳', 34.6416, 50.8789)`)
      .run();
    const neighRow = dbMod.db.prepare(`SELECT id FROM neighborhoods WHERE slug = 'astaneh-s3'`).get() as { id: number };

    const relKind = dbMod.db.prepare(`SELECT id FROM place_kinds WHERE code = 'religious'`).get() as { id: number };
    const histKind = dbMod.db.prepare(`SELECT id FROM place_kinds WHERE code = 'historic'`).get() as { id: number };
    const hospKind = dbMod.db.prepare(`SELECT id FROM place_kinds WHERE code = 'hospitality'`).get() as { id: number };
    const shopKind = dbMod.db.prepare(`SELECT id FROM place_kinds WHERE code = 'shopping'`).get() as { id: number };

    const orgRow = dbMod.db.prepare('SELECT id FROM organizations ORDER BY id ASC LIMIT 1').get() as { id: number };
    const srcRow = dbMod.db.prepare('SELECT id FROM sources ORDER BY id ASC LIMIT 1').get() as { id: number };
    const personRow = dbMod.db.prepare('SELECT id FROM persons ORDER BY id ASC LIMIT 1').get() as { id: number };

    // Create a citizen account for review submission test
    const citizenInfo = dbMod.db
      .prepare(`INSERT INTO users (uuid, name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, 'citizen', 1)`)
      .run(crypto.randomUUID(), 'شهروند آزمایشی', 'citizen.s3@kojaqom.ir', authMod.hashPassword('CitizenPass123!'));
    const citizenUser = authMod.getUserById(Number(citizenInfo.lastInsertRowid))!;
    citizenToken = authMod.signAccessToken({ sub: citizenUser.id, role: citizenUser.role, jv: citizenUser.jwt_version, scope: 'full' });

    const ownerInfo = dbMod.db
      .prepare(`INSERT INTO owners (user_id, name, brand_name, phone, verified) VALUES (?, ?, ?, ?, 1)`)
      .run(citizenUser.id, 'مالک آزمایشی مرحله۳', 'رستوران ممتاز', '09120001234');
    const testOwnerId = Number(ownerInfo.lastInsertRowid);

    // 1. Published Religious Knowledge Place (with photography_rules='courtyard_only', source, person, AND a sneaky active offer in DB to verify zero-ads stripping)
    const relInfo = dbMod.db
      .prepare(`
        INSERT INTO places (
          uuid, slug, title, excerpt, description, place_type, content_layer, kind_id, organization_id,
          editorial_status, last_verified_at, category_id, neighborhood_id, address, lat, lng,
          status, visibility_status, is_promoted, plan_type
        ) VALUES (?, ?, ?, ?, ?, 'landmark', 'knowledge', ?, ?, 'published', datetime('now'), ?, ?, ?, 34.6416, 50.8789, 'published', 'public', 1, 'vip')
      `)
      .run(
        crypto.randomUUID(),
        religiousSlug,
        'آستان مقدس حضرت معصومه (مرحله۳)',
        'مرجع زیارتی و تاریخی شهر قم با صحن‌های تاریخی.',
        'توضیحات کامل پژوهشی درباره آستان مقدس و آداب زیارت.',
        relKind.id,
        orgRow.id,
        catRow.id,
        neighRow.id,
        'قم، میدان آستانه'
      );
    religiousPlaceId = Number(relInfo.lastInsertRowid);

    const validatedFields = validatePlaceFieldValues(dbMod.db, relKind.id, {
      photography_rules: 'courtyard_only',
      visiting_etiquette: 'رعایت حجاب کامل و آرامش در صحن‌ها الزامی است.',
    });
    assert.equal(validatedFields.ok, true);
    if (validatedFields.ok) {
      savePlaceFieldValues(dbMod.db, religiousPlaceId, validatedFields.entries);
    }

    dbMod.db
      .prepare(`INSERT INTO place_sources (place_id, source_id, citation_note, page_ref) VALUES (?, ?, ?, ?)`)
      .run(religiousPlaceId, srcRow.id, 'مستند تاریخ قم', 'ص ۴۲');

    dbMod.db
      .prepare(`INSERT INTO place_persons (place_id, person_id, relation_role, note_fa) VALUES (?, ?, 'buried', 'مدفن شریف')`)
      .run(religiousPlaceId, personRow.id);

    // Attach an active commercial offer directly in DB on the religious place to prove API strips it
    dbMod.db
      .prepare(`
        INSERT INTO offers (uuid, owner_id, place_id, title, discount_label, coupon_code, offer_scope, starts_at, ends_at, expires_at, status)
        VALUES (?, ?, ?, 'تخفیف غیرمجاز روی مکان مذهبی', '۲۰٪', 'NOADS', 'in_person', date('now', '-1 day'), date('now', '+30 day'), date('now', '+30 day'), 'active')
      `)
      .run(crypto.randomUUID(), testOwnerId, religiousPlaceId);

    // 2. Draft Historic Knowledge Place (must NOT appear in search, suggest, geojson, sitemap, or public detail)
    dbMod.db
      .prepare(`
        INSERT INTO places (
          uuid, slug, title, excerpt, description, place_type, content_layer, kind_id,
          editorial_status, category_id, neighborhood_id, address, lat, lng,
          status, visibility_status
        ) VALUES (?, ?, ?, ?, ?, 'landmark', 'knowledge', ?, 'draft', ?, ?, ?, 34.643, 50.881, 'draft', 'public')
      `)
      .run(
        crypto.randomUUID(),
        draftKnowledgeSlug,
        'خانه تاریخی پیش‌نویس مرحله۳',
        'پیش‌نویس منتشرنشده',
        'متن پیش‌نویس',
        histKind.id,
        catRow.id,
        neighRow.id,
        'قم، بافت تاریخی'
      );

    // 3. Promoted Commercial Place (VIP hospitality near the shrine)
    const commInfo = dbMod.db
      .prepare(`
        INSERT INTO places (
          uuid, slug, title, excerpt, description, place_type, content_layer, kind_id,
          editorial_status, category_id, neighborhood_id, address, lat, lng,
          status, visibility_status, is_promoted, plan_type, promotion_expires_at
        ) VALUES (?, ?, ?, ?, ?, 'business', 'commercial', ?, 'published', ?, ?, ?, 34.6420, 50.8795, 'publish', 'public', 1, 'vip', datetime('now', '+30 day'))
      `)
      .run(
        crypto.randomUUID(),
        promotedCommercialSlug,
        'رستوران سنتی ممتاز مرحله۳',
        'غذای سنتی ایرانی در نزدیکی مرکز شهر.',
        'رستوران تجاری با پلن ویژه.',
        hospKind.id,
        catRow.id,
        neighRow.id,
        'قم، خیابان ارم'
      );
    const commId = Number(commInfo.lastInsertRowid);
    dbMod.db
      .prepare(`
        INSERT INTO offers (uuid, owner_id, place_id, title, discount_label, coupon_code, offer_scope, starts_at, ends_at, expires_at, status)
        VALUES (?, ?, ?, 'تخفیف ناهار سنتی', '۱۵٪', 'LUNCH15', 'in_person', date('now', '-1 day'), date('now', '+30 day'), date('now', '+30 day'), 'active')
      `)
      .run(crypto.randomUUID(), testOwnerId, commId);

    // 4. Blocked Commercial Place (page_blocked — must be excluded from search, suggest, geojson, and sitemap)
    dbMod.db
      .prepare(`
        INSERT INTO places (
          uuid, slug, title, excerpt, description, place_type, content_layer, kind_id,
          editorial_status, category_id, neighborhood_id, address, lat, lng,
          status, visibility_status
        ) VALUES (?, ?, ?, ?, ?, 'business', 'commercial', ?, 'published', ?, ?, ?, 34.644, 50.882, 'publish', 'page_blocked')
      `)
      .run(
        crypto.randomUUID(),
        blockedCommercialSlug,
        'فروشگاه مسدود مرحله۳',
        'صفحه مسدودشده',
        'نباید نمایش داده شود',
        shopKind.id,
        catRow.id,
        neighRow.id,
        'قم، خیابان صفائیه'
      );

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use(mwMod.attachOptionalAuth);
    app.use(seoRouter);
    app.use('/api', publicRouter);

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
  });

  it('filters 3-layer search by layer, kind, dynamic Field Registry field, persona, commercial transparency & logs zero-result queries', async () => {
    // Knowledge + religious + dynamic field_photography_rules=courtyard_only
    const knRes = await fetch(
      `${baseUrl}/api/places?layer=knowledge&kind=religious&field_photography_rules=courtyard_only`
    );
    assert.equal(knRes.status, 200);
    const knData = (await knRes.json()) as {
      items: Array<Record<string, unknown>>;
      total: number;
    };
    assert.equal(knData.total, 1);
    assert.equal(knData.items[0].slug, religiousSlug);
    assert.equal(knData.items[0].allow_commercial_ads, false);
    assert.equal(knData.items[0].is_sponsored, false);
    assert.equal(knData.items[0].sponsored_label, '');
    assert.equal(knData.items[0].active_offer, null);

    // Persona filter (pilgrim includes religious + hospitality, excludes draft & blocked)
    const pilRes = await fetch(`${baseUrl}/api/places?persona=pilgrim`);
    assert.equal(pilRes.status, 200);
    const pilData = (await pilRes.json()) as { items: Array<{ slug: string }> };
    const pilSlugs = pilData.items.map((i) => i.slug);
    assert.ok(pilSlugs.includes(religiousSlug));
    assert.ok(pilSlugs.includes(promotedCommercialSlug));
    assert.ok(!pilSlugs.includes(draftKnowledgeSlug));
    assert.ok(!pilSlugs.includes(blockedCommercialSlug));

    // Commercial layer returns sponsored badge transparently and excludes blocked place
    const comRes = await fetch(`${baseUrl}/api/places?layer=commercial`);
    assert.equal(comRes.status, 200);
    const comData = (await comRes.json()) as { items: Array<Record<string, unknown>> };
    const vipItem = comData.items.find((i) => i.slug === promotedCommercialSlug);
    assert.ok(vipItem, 'promoted commercial place should be present');
    assert.equal(vipItem.is_sponsored, true);
    assert.equal(vipItem.sponsored_label, 'پیشنهاد ویژه / حمایت‌شده');
    assert.ok(vipItem.active_offer, 'commercial place should expose its active offer');
    assert.ok(!comData.items.some((i) => i.slug === blockedCommercialSlug));

    // Zero-result query tracking (hit_count increments on repeat)
    const zeroQuery = 'عبارت_ناموجود_مرحله۳';
    const z1 = await fetch(`${baseUrl}/api/places?q=${encodeURIComponent(zeroQuery)}`);
    assert.equal(z1.status, 200);
    assert.equal(((await z1.json()) as { total: number }).total, 0);

    const z2 = await fetch(`${baseUrl}/api/places?q=${encodeURIComponent(zeroQuery)}`);
    assert.equal(z2.status, 200);
    assert.equal(((await z2.json()) as { total: number }).total, 0);

    const row = dbMod.db
      .prepare('SELECT hit_count FROM search_zero_results WHERE query_text = ?')
      .get(zeroQuery) as { hit_count: number } | undefined;
    assert.ok(row && row.hit_count >= 2, 'zero-result query should be tracked and incremented');
  });

  it('serves live search autocomplete across 3 layers while hiding draft and blocked places', async () => {
    const res = await fetch(`${baseUrl}/api/search/suggest?q=${encodeURIComponent('مرحله۳')}`);
    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      suggestions: {
        places: Array<{ slug: string }>;
        neighborhoods: Array<{ slug: string }>;
      };
    };
    const placeSlugs = data.suggestions.places.map((p) => p.slug);
    assert.ok(placeSlugs.includes(religiousSlug));
    assert.ok(placeSlugs.includes(promotedCommercialSlug));
    assert.ok(!placeSlugs.includes(draftKnowledgeSlug));
    assert.ok(!placeSlugs.includes(blockedCommercialSlug));
    assert.ok(data.suggestions.neighborhoods.some((n) => n.slug === 'astaneh-s3'));
  });

  it('serves layered map & GeoJSON FeatureCollection with valid coordinates and excludes draft/blocked places', async () => {
    const res = await fetch(`${baseUrl}/api/places/geojson?kind=religious`);
    assert.equal(res.status, 200);
    assert.ok((res.headers.get('content-type') || '').includes('application/geo+json'));
    const geo = (await res.json()) as {
      type: string;
      features: Array<{
        type: string;
        geometry: { type: string; coordinates: [number, number] };
        properties: { slug: string; kind_code: string; kind_color: string };
      }>;
    };
    assert.equal(geo.type, 'FeatureCollection');
    assert.equal(geo.features.length, 1);
    const feat = geo.features[0];
    assert.equal(feat.type, 'Feature');
    assert.equal(feat.geometry.type, 'Point');
    assert.deepEqual(feat.geometry.coordinates, [50.8789, 34.6416]);
    assert.equal(feat.properties.slug, religiousSlug);
    assert.equal(feat.properties.kind_code, 'religious');
    assert.ok(feat.properties.kind_color.startsWith('#'));

    // Full GeoJSON must still exclude draft & blocked
    const allGeo = (await (await fetch(`${baseUrl}/api/places/geojson`)).json()) as {
      features: Array<{ properties: { slug: string } }>;
    };
    const slugs = allGeo.features.map((f) => f.properties.slug);
    assert.ok(!slugs.includes(draftKnowledgeSlug));
    assert.ok(!slugs.includes(blockedCommercialSlug));
  });

  it('enforces sacred zero-ads on religious place detail, hides draft with noindex 403, and enforces pending moderation on religious reviews', async () => {
    // 1. Religious place detail: zero commercial offers, zero promoted nearby, full knowledge dossier
    const relRes = await fetch(`${baseUrl}/api/places/${religiousSlug}`);
    assert.equal(relRes.status, 200);
    const relData = (await relRes.json()) as {
      place: Record<string, unknown>;
      noindex: boolean;
      offers: unknown[];
      nearby: Array<{ slug: string }>;
      knowledge: {
        field_values: Record<string, unknown>;
        sources: Array<{ citation_note: string }>;
        persons: Array<{ relation_role: string }>;
        organization: { name_fa: string } | null;
      };
    };
    assert.equal(relData.noindex, false);
    assert.equal(relData.place.allow_commercial_ads, false);
    assert.equal(relData.place.strict_moderation, true);
    assert.equal(relData.place.is_promoted, 0);
    assert.equal(relData.place.is_sponsored, false);
    assert.equal(relData.offers.length, 0, 'religious place must NEVER expose commercial offers');
    assert.ok(
      !relData.nearby.some((n) => n.slug === promotedCommercialSlug),
      'religious place nearby sidebar must exclude promoted commercial listings'
    );
    assert.equal(relData.knowledge.field_values.photography_rules, 'courtyard_only');
    assert.equal(relData.knowledge.sources.length, 1);
    assert.equal(relData.knowledge.persons.length, 1);
    assert.ok(relData.knowledge.organization?.name_fa);

    // 2. Draft knowledge place returns 403 unavailable + noindex for public visitors
    const draftRes = await fetch(`${baseUrl}/api/places/${draftKnowledgeSlug}`);
    assert.equal(draftRes.status, 403);
    const draftBody = (await draftRes.json()) as { unavailable: boolean; noindex: boolean };
    assert.equal(draftBody.unavailable, true);
    assert.equal(draftBody.noindex, true);

    // 3. Review submitted on a religious place enters pending moderation queue (not auto-approved)
    const revRes = await fetch(`${baseUrl}/api/places/${religiousPlaceId}/reviews`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${citizenToken}`,
      },
      body: JSON.stringify({
        rating: 5,
        body: 'فضای معنوی بسیار آرامش‌بخش و دسترسی مناسب برای زائران.',
      }),
    });
    assert.equal(revRes.status, 201);
    const revBody = (await revRes.json()) as {
      ok: boolean;
      moderated: boolean;
      review: { status: string };
    };
    assert.equal(revBody.ok, true);
    assert.equal(revBody.moderated, true);
    assert.equal(revBody.review.status, 'pending');

    // Confirm pending review is NOT visible publicly on place detail yet
    const afterRevRes = await fetch(`${baseUrl}/api/places/${religiousSlug}`);
    const afterRevData = (await afterRevRes.json()) as { reviews: unknown[] };
    assert.equal(afterRevData.reviews.length, 0);
  });

  it('serves clean XML sitemap excluding draft/blocked records, robots.txt, and accurate Schema.org JSON-LD types', async () => {
    const smRes = await fetch(`${baseUrl}/sitemap.xml`);
    assert.equal(smRes.status, 200);
    assert.ok((smRes.headers.get('content-type') || '').includes('application/xml'));
    const xml = await smRes.text();
    assert.ok(xml.includes(`/place/${religiousSlug}`));
    assert.ok(xml.includes(`/place/${promotedCommercialSlug}`));
    assert.ok(!xml.includes(draftKnowledgeSlug), 'sitemap must exclude draft knowledge places');
    assert.ok(!xml.includes(blockedCommercialSlug), 'sitemap must exclude blocked commercial places');

    const rbRes = await fetch(`${baseUrl}/robots.txt`);
    assert.equal(rbRes.status, 200);
    const robots = await rbRes.text();
    assert.ok(robots.includes('Disallow: /admin'));
    assert.ok(robots.includes('Disallow: /portal'));
    assert.ok(robots.includes('Disallow: /api/'));
    assert.ok(robots.includes('/sitemap.xml'));

    // Verify Schema.org JSON-LD builder mapping
    const basePlace = {
      id: 1,
      uuid: 'u-1',
      slug: 's',
      title: 'مکان نمونه',
      excerpt: 'توضیح کوتاه',
      description: 'توضیح کامل',
      place_type: 'landmark' as const,
      content_layer: 'knowledge' as const,
      kind_code: 'religious',
      category_id: 1,
      neighborhood_id: 1,
      address: 'قم',
      phone: '',
      website: '',
      instagram: '',
      telegram: '',
      whatsapp: '',
      eitaa: '',
      delivery_scope: 'qom_only' as const,
      has_physical_address: 1,
      lat: 34.64,
      lng: 50.88,
      price_level: 1,
      working_hours: {},
      amenities: [],
      cover_image: '',
      gallery: [],
      rating: 4.9,
      reviews_count: 10,
      is_featured: 1,
      is_promoted: 0,
      plan_type: 'free' as const,
      effective_plan: 'free' as const,
      blue_tick: false,
      gold_tick: false,
      views_count: 100,
      bookmarks_count: 12,
      is_open_now: true,
    };

    const relSchema = buildPlaceSchemaJsonLd(basePlace, 'https://kojaqom.ir/place/haram');
    assert.equal(relSchema['@type'], 'PlaceOfWorship');

    const histSchema = buildPlaceSchemaJsonLd(
      { ...basePlace, kind_code: 'historic' },
      'https://kojaqom.ir/place/house'
    );
    assert.equal(histSchema['@type'], 'LandmarksOrHistoricalBuildings');

    const commSchema = buildPlaceSchemaJsonLd(
      { ...basePlace, place_type: 'business', content_layer: 'commercial', kind_code: 'hospitality' },
      'https://kojaqom.ir/place/restaurant'
    );
    assert.equal(commSchema['@type'], 'LocalBusiness');
  });
});
