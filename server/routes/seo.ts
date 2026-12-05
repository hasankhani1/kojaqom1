import { Router } from 'express';
import { db } from '../db.ts';

export const seoRouter = Router();

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getBaseOrigin(req: { protocol: string; get: (h: string) => string | undefined }): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  const host = req.get('host') || 'localhost:3000';
  const proto = req.protocol === 'https' ? 'https' : 'http';
  return `${proto}://${host}`;
}

/**
 * Dynamic XML Sitemap:
 * Strictly includes ONLY published, public, unblocked places (Knowledge & Commercial),
 * published articles, and published events. Draft, archived, temp_hidden, page_blocked,
 * and owner-blocked records are strictly excluded.
 */
seoRouter.get('/sitemap.xml', (req, res) => {
  const origin = getBaseOrigin(req);

  const staticPaths = [
    '/',
    '/places',
    '/online',
    '/routes',
    '/events',
    '/reference',
    '/map',
    '/offers',
    '/magazine',
    '/track',
    '/about',
    '/contact',
  ];

  const places = db
    .prepare(`
      SELECT p.slug, p.updated_at, p.content_layer
      FROM places p
      LEFT JOIN owners o ON o.id = p.owner_id
      WHERE p.status IN ('publish', 'published')
        AND p.visibility_status = 'public'
        AND COALESCE(o.is_blocked, 0) = 0
        AND (p.content_layer != 'knowledge' OR COALESCE(p.editorial_status, 'published') = 'published')
      ORDER BY p.updated_at DESC, p.id DESC
      LIMIT 5000
    `)
    .all() as Array<{ slug: string; updated_at: string; content_layer: string }>;

  const routes = db
    .prepare('SELECT slug, updated_at FROM routes WHERE is_published = 1 ORDER BY sort_order ASC LIMIT 500')
    .all() as Array<{ slug: string; updated_at: string }>;

  const collections = db
    .prepare(`SELECT slug, created_at FROM collections WHERE COALESCE(status, 'published') = 'published' ORDER BY id ASC LIMIT 200`)
    .all() as Array<{ slug: string; created_at: string }>;

  const articles = db
    .prepare(`
      SELECT slug, created_at
      FROM articles
      WHERE COALESCE(status, 'published') = 'published'
      ORDER BY id DESC
      LIMIT 1000
    `)
    .all() as Array<{ slug: string; created_at: string }>;

  const urls: string[] = [];

  for (const p of staticPaths) {
    urls.push(
      `  <url>\n    <loc>${escapeXml(`${origin}${p}`)}</loc>\n    <changefreq>${p === '/' ? 'daily' : 'weekly'}</changefreq>\n    <priority>${p === '/' ? '1.0' : '0.8'}</priority>\n  </url>`
    );
  }

  for (const pl of places) {
    const lastmod = (pl.updated_at || '').slice(0, 10);
    const priority = pl.content_layer === 'knowledge' ? '0.9' : '0.7';
    urls.push(
      `  <url>\n    <loc>${escapeXml(`${origin}/place/${encodeURIComponent(pl.slug)}`)}</loc>${
        lastmod ? `\n    <lastmod>${escapeXml(lastmod)}</lastmod>` : ''
      }\n    <changefreq>weekly</changefreq>\n    <priority>${priority}</priority>\n  </url>`
    );
  }

  for (const rt of routes) {
    const lastmod = (rt.updated_at || '').slice(0, 10);
    urls.push(
      `  <url>\n    <loc>${escapeXml(`${origin}/routes/${encodeURIComponent(rt.slug)}`)}</loc>${
        lastmod ? `\n    <lastmod>${escapeXml(lastmod)}</lastmod>` : ''
      }\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`
    );
  }

  for (const col of collections) {
    const lastmod = (col.created_at || '').slice(0, 10);
    urls.push(
      `  <url>\n    <loc>${escapeXml(`${origin}/collections/${encodeURIComponent(col.slug)}`)}</loc>${
        lastmod ? `\n    <lastmod>${escapeXml(lastmod)}</lastmod>` : ''
      }\n    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>\n  </url>`
    );
  }

  const kinds = db
    .prepare('SELECT code FROM place_kinds WHERE is_active = 1 ORDER BY sort_order ASC')
    .all() as Array<{ code: string }>;

  const neighborhoods = db
    .prepare('SELECT slug FROM neighborhoods ORDER BY id ASC LIMIT 200')
    .all() as Array<{ slug: string }>;

  const events = db
    .prepare(`SELECT slug, event_date FROM events WHERE COALESCE(publish_status, 'published') = 'published' ORDER BY event_date DESC LIMIT 300`)
    .all() as Array<{ slug: string; event_date: string }>;

  for (const k of kinds) {
    urls.push(
      `  <url>\n    <loc>${escapeXml(`${origin}/explore/${encodeURIComponent(k.code)}`)}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>0.85</priority>\n  </url>`
    );
  }

  for (const nb of neighborhoods) {
    urls.push(
      `  <url>\n    <loc>${escapeXml(`${origin}/area/${encodeURIComponent(nb.slug)}`)}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>0.75</priority>\n  </url>`
    );
  }

  for (const ev of events) {
    const lastmod = (ev.event_date || '').slice(0, 10);
    urls.push(
      `  <url>\n    <loc>${escapeXml(`${origin}/events/${encodeURIComponent(ev.slug)}`)}</loc>${
        lastmod ? `\n    <lastmod>${escapeXml(lastmod)}</lastmod>` : ''
      }\n    <changefreq>weekly</changefreq>\n    <priority>0.75</priority>\n  </url>`
    );
  }

  for (const art of articles) {
    const lastmod = (art.created_at || '').slice(0, 10);
    urls.push(
      `  <url>\n    <loc>${escapeXml(`${origin}/magazine?article=${encodeURIComponent(art.slug)}`)}</loc>${
        lastmod ? `\n    <lastmod>${escapeXml(lastmod)}</lastmod>` : ''
      }\n    <changefreq>monthly</changefreq>\n    <priority>0.6</priority>\n  </url>`
    );
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.send(xml);
});

seoRouter.get('/robots.txt', (req, res) => {
  const origin = getBaseOrigin(req);
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /portal',
    'Disallow: /account',
    'Disallow: /api/',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(body);
});
