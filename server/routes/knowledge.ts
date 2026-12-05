import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { emitCrmEvent } from '../automation.ts';
import { db, logAudit } from '../db.ts';
import { getPlaceFieldValuesMap, savePlaceFieldValues, validatePlaceFieldValues } from '../fieldRegistry.ts';
import {
  capturePlaceSnapshot,
  createPlaceRevision,
  EDITORIAL_STATUSES,
  EditorialStatus,
  evaluatePublishChecklist,
  isEditorialTransitionAllowed,
  listStaleKnowledgePlaces,
  recordPlaceVerification,
  resolvePlaceLocalizedContent,
  rollbackPlaceToRevision,
  transitionRequiresPublishPermission,
} from '../knowledge.ts';
import { sanitizeUploadedImage, validateUploadedAudio } from '../mediaSanitizer.ts';
import { AuthedRequest, getClientIp, requirePermission, sanitizeExternalUrl } from '../middleware.ts';
import { roleHasPermission } from '../rbac.ts';

const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,90}$/;

const createKnowledgePlaceSchema = z.object({
  slug: z.string().trim().regex(SLUG_REGEX, 'اسلاگ باید حروف کوچک انگلیسی، عدد و خط تیره باشد.'),
  title: z.string().trim().min(2).max(180),
  excerpt: z.string().trim().max(400).optional().default(''),
  description: z.string().trim().max(15000).optional().default(''),
  kind_id: z.number().int().positive(),
  subkind_id: z.number().int().positive().nullable().optional().default(null),
  organization_id: z.number().int().positive().nullable().optional().default(null),
  neighborhood_id: z.number().int().positive().nullable().optional().default(null),
  address: z.string().trim().max(300).optional().default(''),
  phone: z.string().trim().max(60).optional().default(''),
  lat: z.number().min(33.5).max(35.5).optional().default(34.6416),
  lng: z.number().min(49.5).max(52.0).optional().default(50.8789),
  cover_image: z.string().trim().max(500).optional().default(''),
  editorial_notes: z.string().trim().max(2000).optional().default(''),
  field_values: z.record(z.string(), z.unknown()).optional(),
});

const updateKnowledgePlaceSchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  excerpt: z.string().trim().max(400).optional(),
  description: z.string().trim().max(15000).optional(),
  kind_id: z.number().int().positive().optional(),
  subkind_id: z.number().int().positive().nullable().optional(),
  organization_id: z.number().int().positive().nullable().optional(),
  neighborhood_id: z.number().int().positive().nullable().optional(),
  address: z.string().trim().max(300).optional(),
  phone: z.string().trim().max(60).optional(),
  lat: z.number().min(33.5).max(35.5).optional(),
  lng: z.number().min(49.5).max(52.0).optional(),
  cover_image: z.string().trim().max(500).optional(),
  editorial_notes: z.string().trim().max(2000).optional(),
  change_summary: z.string().trim().max(300).optional(),
  field_values: z.record(z.string(), z.unknown()).optional(),
});

const transitionSchema = z.object({
  to_status: z.enum(EDITORIAL_STATUSES as [EditorialStatus, ...EditorialStatus[]]),
  note: z.string().trim().max(500).optional().default(''),
});

const rollbackSchema = z.object({
  version_no: z.number().int().positive(),
});

const verifySchema = z.object({
  method: z.enum(['field_visit', 'steward_confirm', 'official_source', 'phone_check']),
  notes: z.string().trim().min(3).max(1000),
});

const translationSchema = z.object({
  title: z.string().trim().min(2).max(200),
  excerpt: z.string().trim().max(500).optional().default(''),
  description: z.string().trim().max(15000).optional().default(''),
  visiting_notes: z.string().trim().max(4000).optional().default(''),
  seo_title: z.string().trim().max(160).optional().default(''),
  seo_description: z.string().trim().max(320).optional().default(''),
  status: z.enum(['draft', 'review', 'published']).default('draft'),
});

const organizationSchema = z.object({
  slug: z.string().trim().regex(SLUG_REGEX),
  name_fa: z.string().trim().min(2).max(160),
  name_ar: z.string().trim().max(160).optional().default(''),
  name_en: z.string().trim().max(160).optional().default(''),
  org_type: z.enum(['religious', 'cultural', 'historic', 'education', 'municipal', 'ngo']).default('cultural'),
  official_phone: z.string().trim().max(60).optional().default(''),
  official_email: z.string().trim().max(120).optional().default(''),
  website: z.string().trim().max(300).optional().default(''),
  address: z.string().trim().max(300).optional().default(''),
  description_fa: z.string().trim().max(4000).optional().default(''),
});

const personSchema = z.object({
  slug: z.string().trim().regex(SLUG_REGEX),
  full_name_fa: z.string().trim().min(2).max(160),
  full_name_ar: z.string().trim().max(160).optional().default(''),
  full_name_en: z.string().trim().max(160).optional().default(''),
  title_fa: z.string().trim().max(160).optional().default(''),
  era: z.string().trim().max(120).optional().default(''),
  birth_year: z.string().trim().max(40).optional().default(''),
  death_year: z.string().trim().max(40).optional().default(''),
  biography_fa: z.string().trim().max(8000).optional().default(''),
  biography_ar: z.string().trim().max(8000).optional().default(''),
  biography_en: z.string().trim().max(8000).optional().default(''),
  portrait_url: z.string().trim().max(400).optional().default(''),
});

const sourceSchema = z.object({
  title_fa: z.string().trim().min(2).max(240),
  author: z.string().trim().max(160).optional().default(''),
  publisher: z.string().trim().max(160).optional().default(''),
  publication_year: z.string().trim().max(30).optional().default(''),
  source_type: z.enum(['book', 'archive', 'official_site', 'field_visit', 'academic_paper']).default('book'),
  url: z.string().trim().max(400).optional().default(''),
  isbn_or_ref: z.string().trim().max(100).optional().default(''),
  reliability_level: z.enum(['primary', 'secondary', 'official']).default('primary'),
});

const linkSourceSchema = z.object({
  source_id: z.number().int().positive(),
  citation_note: z.string().trim().max(400).optional().default(''),
  page_ref: z.string().trim().max(80).optional().default(''),
});

const linkPersonSchema = z.object({
  person_id: z.number().int().positive(),
  relation_role: z.enum(['founder', 'buried_here', 'resident', 'scholar', 'architect', 'related']).default('related'),
  note_fa: z.string().trim().max(300).optional().default(''),
});

const uploadMediaSchema = z.object({
  place_id: z.number().int().positive().optional(),
  media_type: z.enum(['image', 'audio_guide']).default('image'),
  base64_data: z.string().min(20).max(16_000_000),
  alt_fa: z.string().trim().min(3, 'متن جایگزین فارسی (Alt) برای دسترس‌پذیری الزامی است.').max(250),
  alt_ar: z.string().trim().max(250).optional().default(''),
  alt_en: z.string().trim().max(250).optional().default(''),
  caption_fa: z.string().trim().max(400).optional().default(''),
  credit_author: z.string().trim().max(160).optional().default(''),
  license_type: z.enum(['cc_by', 'cc_by_sa', 'editorial_owned', 'public_domain', 'steward_licensed']).default('editorial_owned'),
  language: z.enum(['fa', 'ar', 'en']).default('fa'),
  duration_sec: z.number().int().min(1).max(7200).nullable().optional().default(null),
  is_cover: z.boolean().optional().default(false),
});

const externalMediaSchema = z.object({
  place_id: z.number().int().positive().optional(),
  media_type: z.enum(['tour_360', 'audio_guide', 'image', 'document']).default('tour_360'),
  url: z.string().trim().url().max(600),
  alt_fa: z.string().trim().min(3).max(250),
  caption_fa: z.string().trim().max(400).optional().default(''),
  credit_author: z.string().trim().max(160).optional().default(''),
  license_type: z.enum(['cc_by', 'cc_by_sa', 'editorial_owned', 'public_domain', 'steward_licensed']).default('editorial_owned'),
  language: z.enum(['fa', 'ar', 'en']).default('fa'),
});

const glossarySchema = z.object({
  slug: z.string().trim().regex(SLUG_REGEX),
  term_fa: z.string().trim().min(2).max(220),
  term_ar: z.string().trim().max(220).optional().default(''),
  term_en: z.string().trim().max(220).optional().default(''),
  definition_fa: z.string().trim().min(5).max(4000),
  definition_ar: z.string().trim().max(4000).optional().default(''),
  definition_en: z.string().trim().max(4000).optional().default(''),
  category: z.enum(['pilgrimage', 'architecture', 'history', 'culture', 'local_life']).default('culture'),
  is_faq: z.boolean().optional().default(false),
  is_published: z.boolean().optional().default(true),
});

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function getKnowledgeMediaDir(): string {
  const dir = path.resolve(process.cwd(), 'public', 'uploads', 'media');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// ============================================================================
// 1. Admin Knowledge Layer & Editorial Workspace Router
// ============================================================================
export const adminKnowledgeRouter = Router();

adminKnowledgeRouter.get('/knowledge/places', requirePermission('place.read'), (req, res) => {
  const statusFilter = String(req.query.editorial_status || '').trim();
  const kindFilter = String(req.query.kind_code || '').trim();

  const where: string[] = ["p.content_layer = 'knowledge'"];
  const params: unknown[] = [];

  if (statusFilter && EDITORIAL_STATUSES.includes(statusFilter as EditorialStatus)) {
    where.push('p.editorial_status = ?');
    params.push(statusFilter);
  }
  if (kindFilter) {
    where.push('pk.code = ?');
    params.push(kindFilter);
  }

  const rows = db
    .prepare(`
      SELECT p.id, p.uuid, p.slug, p.title, p.excerpt, p.kind_id, p.subkind_id, p.organization_id,
             p.editorial_status, p.last_verified_at, p.updated_at, p.cover_image,
             pk.code AS kind_code, pk.title_fa AS kind_title_fa, pk.color AS kind_color, pk.allow_commercial_ads,
             ps.title_fa AS subkind_title_fa,
             org.name_fa AS organization_name,
             u.name AS verified_by_name,
             (SELECT COUNT(*) FROM place_sources psr WHERE psr.place_id = p.id) AS sources_count,
             (SELECT COUNT(*) FROM content_revisions cr WHERE cr.entity_type = 'place' AND cr.entity_id = p.id) AS revisions_count
      FROM places p
      LEFT JOIN place_kinds pk ON pk.id = p.kind_id
      LEFT JOIN place_subkinds ps ON ps.id = p.subkind_id
      LEFT JOIN organizations org ON org.id = p.organization_id
      LEFT JOIN users u ON u.id = p.verified_by
      WHERE ${where.join(' AND ')}
      ORDER BY p.updated_at DESC, p.id DESC
    `)
    .all(...params) as Array<Record<string, unknown>>;

  const transRows = db
    .prepare('SELECT place_id, locale, status FROM place_translations')
    .all() as Array<{ place_id: number; locale: string; status: string }>;
  const transByPlace = new Map<number, Record<string, string>>();
  for (const t of transRows) {
    const map = transByPlace.get(t.place_id) || {};
    map[t.locale] = t.status;
    transByPlace.set(t.place_id, map);
  }

  const staleThresholdMs = Date.now() - 365 * 24 * 60 * 60 * 1000;
  const items = rows.map((r) => {
    const id = Number(r.id);
    const verifiedAt = r.last_verified_at ? String(r.last_verified_at) : null;
    const verifiedMs = verifiedAt ? new Date(`${verifiedAt.replace(' ', 'T')}Z`).getTime() : 0;
    const isStale = !verifiedAt || Number.isNaN(verifiedMs) || verifiedMs < staleThresholdMs;
    return {
      ...r,
      allow_commercial_ads: Number(r.allow_commercial_ads) === 1,
      is_stale: isStale,
      translations: transByPlace.get(id) || {},
    };
  });

  const stalePlaces = listStaleKnowledgePlaces(db);
  res.json({ items, stale_count: stalePlaces.length });
});

adminKnowledgeRouter.post('/knowledge/places', requirePermission('place.edit'), (req: AuthedRequest, res) => {
  const parsed = createKnowledgePlaceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات مکان دانش نامعتبر است.' });
    return;
  }

  const d = parsed.data;
  const kind = db.prepare('SELECT id, layer FROM place_kinds WHERE id = ? AND is_active = 1').get(d.kind_id) as
    | { id: number; layer: string }
    | undefined;
  if (!kind || kind.layer !== 'knowledge') {
    res.status(400).json({ error: 'نوع مکان انتخاب‌شده باید متعلق به لایهٔ دانش شهر باشد.' });
    return;
  }

  const dup = db.prepare('SELECT id FROM places WHERE slug = ?').get(d.slug);
  if (dup) {
    res.status(409).json({ error: `شناسه نشانی (slug) «${d.slug}» قبلاً ثبت شده است.` });
    return;
  }

  if (d.field_values) {
    const valCheck = validatePlaceFieldValues(db, d.kind_id, d.field_values);
    if (!valCheck.ok) {
      res.status(400).json({ error: valCheck.errors[0], errors: valCheck.errors });
      return;
    }
  }

  // Fallback category & neighborhood IDs to keep relational integrity with base directory tables
  const defaultCat = db.prepare('SELECT id FROM categories ORDER BY id ASC LIMIT 1').get() as { id: number } | undefined;
  const defaultNeigh = d.neighborhood_id
    ? { id: d.neighborhood_id }
    : (db.prepare('SELECT id FROM neighborhoods ORDER BY id ASC LIMIT 1').get() as { id: number } | undefined);

  const uuid = crypto.randomUUID();
  const createdId = db.transaction(() => {
    const info = db
      .prepare(`
        INSERT INTO places
          (uuid, slug, title, excerpt, description, place_type, kind_id, subkind_id, content_layer,
           organization_id, category_id, neighborhood_id, address, phone, lat, lng, cover_image,
           status, visibility_status, editorial_status, editorial_notes)
        VALUES (?, ?, ?, ?, ?, 'landmark', ?, ?, 'knowledge', ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 'public', 'draft', ?)
      `)
      .run(
        uuid,
        d.slug,
        d.title,
        d.excerpt,
        d.description,
        d.kind_id,
        d.subkind_id ?? null,
        d.organization_id ?? null,
        defaultCat?.id ?? null,
        defaultNeigh?.id ?? null,
        d.address,
        d.phone,
        d.lat,
        d.lng,
        d.cover_image,
        d.editorial_notes
      );
    const pid = Number(info.lastInsertRowid);

    // Create base Persian translation draft
    db.prepare(`
      INSERT INTO place_translations (place_id, locale, title, excerpt, description, status, translator_user_id)
      VALUES (?, 'fa', ?, ?, ?, 'draft', ?)
    `).run(pid, d.title, d.excerpt, d.description, req.user!.id);

    if (d.field_values) {
      const valCheck = validatePlaceFieldValues(db, d.kind_id, d.field_values);
      if (valCheck.ok) {
        savePlaceFieldValues(db, pid, valCheck.entries);
      }
    }

    createPlaceRevision(db, {
      placeId: pid,
      previousSnapshot: null,
      changeSummary: 'ایجاد پیش‌نویس اولیه مکان دانش',
      editorUserId: req.user!.id,
      editorName: req.user!.name,
    });

    return pid;
  })();

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'knowledge_place_created',
    refType: 'place',
    refId: uuid,
    details: `ایجاد مکان دانش «${d.title}» در وضعیت پیش‌نویس (draft)`,
    ip: getClientIp(req),
  });

  res.status(201).json({
    ok: true,
    id: createdId,
    uuid,
    editorial_status: 'draft',
    checklist: evaluatePublishChecklist(db, createdId),
    message: 'مکان دانش در وضعیت پیش‌نویس (draft) ایجاد شد.',
  });
});

adminKnowledgeRouter.get('/knowledge/places/:id', requirePermission('place.read'), (req, res) => {
  const placeId = Number(req.params.id);
  const place = db
    .prepare(`
      SELECT p.*, pk.code AS kind_code, pk.title_fa AS kind_title_fa, pk.allow_commercial_ads,
             org.name_fa AS organization_name, u.name AS verified_by_name
      FROM places p
      LEFT JOIN place_kinds pk ON pk.id = p.kind_id
      LEFT JOIN organizations org ON org.id = p.organization_id
      LEFT JOIN users u ON u.id = p.verified_by
      WHERE p.id = ?
    `)
    .get(placeId) as Record<string, unknown> | undefined;

  if (!place) {
    res.status(404).json({ error: 'مکان یافت نشد.' });
    return;
  }

  const field_values = getPlaceFieldValuesMap(db, placeId);
  const translations = db
    .prepare(`
      SELECT pt.*, tu.name AS translator_name, au.name AS approver_name
      FROM place_translations pt
      LEFT JOIN users tu ON tu.id = pt.translator_user_id
      LEFT JOIN users au ON au.id = pt.approved_by
      WHERE pt.place_id = ?
      ORDER BY CASE pt.locale WHEN 'fa' THEN 1 WHEN 'ar' THEN 2 ELSE 3 END
    `)
    .all(placeId);

  const sources = db
    .prepare(`
      SELECT ps.id AS link_id, ps.citation_note, ps.page_ref, s.*
      FROM place_sources ps
      INNER JOIN sources s ON s.id = ps.source_id
      WHERE ps.place_id = ?
      ORDER BY ps.id ASC
    `)
    .all(placeId);

  const persons = db
    .prepare(`
      SELECT pp.id AS link_id, pp.relation_role, pp.note_fa, pe.*
      FROM place_persons pp
      INNER JOIN persons pe ON pe.id = pp.person_id
      WHERE pp.place_id = ?
      ORDER BY pp.id ASC
    `)
    .all(placeId);

  const media = db
    .prepare(`
      SELECT pm.id AS link_id, pm.sort_order, pm.is_cover, ma.*
      FROM place_media pm
      INNER JOIN media_assets ma ON ma.id = pm.media_id
      WHERE pm.place_id = ?
      ORDER BY pm.is_cover DESC, pm.sort_order ASC, ma.id DESC
    `)
    .all(placeId);

  const revisions = db
    .prepare(`
      SELECT id, version_no, editorial_status, diff_json, change_summary, editor_name, created_at
      FROM content_revisions
      WHERE entity_type = 'place' AND entity_id = ?
      ORDER BY version_no DESC
      LIMIT 40
    `)
    .all(placeId);

  const verifications = db
    .prepare(`
      SELECT id, verifier_name, verification_method, notes, next_review_due_at, created_at
      FROM verification_logs
      WHERE place_id = ?
      ORDER BY id DESC
      LIMIT 20
    `)
    .all(placeId);

  const checklist = evaluatePublishChecklist(db, placeId);

  res.json({
    place: { ...place, allow_commercial_ads: Number(place.allow_commercial_ads) === 1 },
    field_values,
    translations,
    sources,
    persons,
    media,
    revisions,
    verifications,
    checklist,
  });
});

adminKnowledgeRouter.patch('/knowledge/places/:id', requirePermission('place.edit'), (req: AuthedRequest, res) => {
  const placeId = Number(req.params.id);
  const parsed = updateKnowledgePlaceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات ویرایش نامعتبر است.' });
    return;
  }

  const prevSnap = capturePlaceSnapshot(db, placeId);
  if (!prevSnap) {
    res.status(404).json({ error: 'مکان یافت نشد.' });
    return;
  }

  const d = parsed.data;
  const targetKindId = d.kind_id ?? prevSnap.kind_id;

  if (d.field_values && targetKindId) {
    const valCheck = validatePlaceFieldValues(db, targetKindId, d.field_values);
    if (!valCheck.ok) {
      res.status(400).json({ error: valCheck.errors[0], errors: valCheck.errors });
      return;
    }
  }

  const rev = db.transaction(() => {
    db.prepare(`
      UPDATE places
      SET title = ?, excerpt = ?, description = ?, kind_id = ?, subkind_id = ?,
          organization_id = ?, address = ?, phone = ?, lat = ?, lng = ?,
          cover_image = ?, editorial_notes = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      d.title ?? prevSnap.title,
      d.excerpt ?? prevSnap.excerpt,
      d.description ?? prevSnap.description,
      targetKindId,
      d.subkind_id !== undefined ? d.subkind_id : prevSnap.subkind_id,
      d.organization_id !== undefined ? d.organization_id : prevSnap.organization_id,
      d.address ?? prevSnap.address,
      d.phone ?? prevSnap.phone,
      d.lat ?? prevSnap.lat,
      d.lng ?? prevSnap.lng,
      d.cover_image ?? prevSnap.cover_image,
      d.editorial_notes ?? prevSnap.editorial_notes,
      placeId
    );

    if (d.field_values && targetKindId) {
      const valCheck = validatePlaceFieldValues(db, targetKindId, d.field_values);
      if (valCheck.ok) {
        savePlaceFieldValues(db, placeId, valCheck.entries);
      }
    }

    // Keep base 'fa' translation in sync if title/excerpt/description changed
    if (d.title !== undefined || d.excerpt !== undefined || d.description !== undefined) {
      db.prepare(`
        INSERT INTO place_translations (place_id, locale, title, excerpt, description, status, translator_user_id)
        VALUES (?, 'fa', ?, ?, ?, 'draft', ?)
        ON CONFLICT(place_id, locale) DO UPDATE SET
          title = excluded.title,
          excerpt = excluded.excerpt,
          description = excluded.description,
          updated_at = datetime('now')
      `).run(
        placeId,
        d.title ?? prevSnap.title,
        d.excerpt ?? prevSnap.excerpt,
        d.description ?? prevSnap.description,
        req.user!.id
      );
    }

    return createPlaceRevision(db, {
      placeId,
      previousSnapshot: prevSnap,
      changeSummary: d.change_summary || 'ویرایش محتوای دانش و فیلدهای اختصاصی',
      editorUserId: req.user!.id,
      editorName: req.user!.name,
    });
  })();

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'knowledge_place_updated',
    refType: 'place',
    refId: placeId,
    details: `ویرایش مکان دانش (نسخه ${rev.versionNo})`,
    diff: rev.diff,
    ip: getClientIp(req),
  });

  res.json({
    ok: true,
    version_no: rev.versionNo,
    diff: rev.diff,
    checklist: evaluatePublishChecklist(db, placeId),
    message: `تغییرات ذخیره شد و نسخه شماره ${rev.versionNo} ثبت گردید.`,
  });
});

/**
 * Editorial Workflow Transition Endpoint:
 * - Enforces valid state transitions (blocks draft -> published jump)
 * - Enforces place.publish RBAC for approved/published/archived
 * - Enforces mandatory Publish Checklist before transitioning to 'published'
 */
adminKnowledgeRouter.post('/knowledge/places/:id/transition', requirePermission('place.edit'), (req: AuthedRequest, res) => {
  const placeId = Number(req.params.id);
  const parsed = transitionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'وضعیت مقصد گردش‌کار نامعتبر است.' });
    return;
  }

  const prevSnap = capturePlaceSnapshot(db, placeId);
  if (!prevSnap) {
    res.status(404).json({ error: 'مکان یافت نشد.' });
    return;
  }

  const fromStatus = prevSnap.editorial_status || 'draft';
  const toStatus = parsed.data.to_status;

  if (transitionRequiresPublishPermission(toStatus) && !roleHasPermission(db, req.user!.role, 'place.publish')) {
    res.status(403).json({
      error: `انتقال به وضعیت «${toStatus}» نیازمند مجوز انتشار (place.publish) و احراز هویت دومرحله‌ای است.`,
      code: 'PUBLISH_PERMISSION_REQUIRED',
    });
    return;
  }

  if (!isEditorialTransitionAllowed(fromStatus, toStatus)) {
    res.status(409).json({
      error: `انتقال مستقیم از «${fromStatus}» به «${toStatus}» در گردش‌کار تحریریه مجاز نیست.`,
      code: 'INVALID_EDITORIAL_TRANSITION',
    });
    return;
  }

  if (toStatus === 'published') {
    const checklist = evaluatePublishChecklist(db, placeId);
    if (!checklist.canPublish) {
      res.status(422).json({
        error: 'چک‌لیست کیفیت و اعتماد پیش از انتشار تکمیل نیست.',
        code: 'PUBLISH_CHECKLIST_FAILED',
        checklist,
      });
      return;
    }
  }

  const rev = db.transaction(() => {
    const nextPublicStatus = toStatus === 'published' ? 'published' : toStatus === 'archived' ? 'archived' : 'draft';
    db.prepare(`
      UPDATE places
      SET editorial_status = ?, status = ?, editorial_notes = CASE WHEN ? != '' THEN ? ELSE editorial_notes END, updated_at = datetime('now')
      WHERE id = ?
    `).run(toStatus, nextPublicStatus, parsed.data.note, parsed.data.note, placeId);

    if (toStatus === 'published') {
      db.prepare(`
        UPDATE place_translations
        SET status = 'published', approved_by = ?, published_at = datetime('now'), updated_at = datetime('now')
        WHERE place_id = ? AND locale = 'fa'
      `).run(req.user!.id, placeId);
    }

    return createPlaceRevision(db, {
      placeId,
      previousSnapshot: prevSnap,
      changeSummary: `تغییر وضعیت تحریریه: ${fromStatus} ← ${toStatus}${parsed.data.note ? ` (${parsed.data.note})` : ''}`,
      editorUserId: req.user!.id,
      editorName: req.user!.name,
    });
  })();

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'knowledge_editorial_transition',
    refType: 'place',
    refId: placeId,
    details: `انتقال گردش‌کار از ${fromStatus} به ${toStatus}`,
    diff: { from: fromStatus, to: toStatus, note: parsed.data.note },
    ip: getClientIp(req),
  });

  if (toStatus === 'published' && fromStatus !== 'published') {
    const placeMeta = db
      .prepare(`
        SELECT p.slug, pk.code AS kind_code, pk.title_fa AS kind_title_fa
        FROM places p
        LEFT JOIN place_kinds pk ON pk.id = p.kind_id
        WHERE p.id = ?
      `)
      .get(placeId) as { slug: string; kind_code: string | null; kind_title_fa: string | null } | undefined;
    emitCrmEvent({
      eventType: 'content.published',
      entityType: 'place',
      entityId: placeId,
      dedupeScope: `pub:${placeId}:v${rev.versionNo}`,
      payload: {
        place_id: placeId,
        place_slug: placeMeta?.slug || '',
        place_title: prevSnap.title,
        kind_code: placeMeta?.kind_code || '',
        kind_title_fa: placeMeta?.kind_title_fa || '',
        publisher_name: req.user!.name,
        version_no: rev.versionNo,
      },
    });
  }

  res.json({
    ok: true,
    editorial_status: toStatus,
    version_no: rev.versionNo,
    message: `وضعیت مکان با موفقیت به «${toStatus}» تغییر یافت.`,
  });
});

adminKnowledgeRouter.post('/knowledge/places/:id/rollback', requirePermission('place.publish'), (req: AuthedRequest, res) => {
  const placeId = Number(req.params.id);
  const parsed = rollbackSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'شماره نسخه معتبر الزامی است.' });
    return;
  }

  const result = rollbackPlaceToRevision(db, {
    placeId,
    targetVersionNo: parsed.data.version_no,
    editorUserId: req.user!.id,
    editorName: req.user!.name,
  });
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'knowledge_revision_rollback',
    refType: 'place',
    refId: placeId,
    details: `بازگردانی محتوای مکان به نسخه ${result.restoredFromVersion} (نسخه جدید ${result.newVersionNo})`,
    ip: getClientIp(req),
  });

  res.json({
    ...result,
    message: `محتوای مکان به نسخه ${result.restoredFromVersion} بازگردانی شد.`,
  });
});

adminKnowledgeRouter.post('/knowledge/places/:id/verify', requirePermission('knowledge.verify'), (req: AuthedRequest, res) => {
  const placeId = Number(req.params.id);
  const parsed = verifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات راستی‌آزمایی نامعتبر است.' });
    return;
  }
  const exists = db.prepare('SELECT id, title FROM places WHERE id = ?').get(placeId) as { id: number; title: string } | undefined;
  if (!exists) {
    res.status(404).json({ error: 'مکان یافت نشد.' });
    return;
  }

  const rec = recordPlaceVerification(db, {
    placeId,
    verifierUserId: req.user!.id,
    verifierName: req.user!.name,
    method: parsed.data.method,
    notes: parsed.data.notes,
  });

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'knowledge_place_verified',
    refType: 'place',
    refId: placeId,
    details: `راستی‌آزمایی مکان «${exists.title}» (${parsed.data.method})`,
    ip: getClientIp(req),
  });

  res.json({
    ok: true,
    ...rec,
    checklist: evaluatePublishChecklist(db, placeId),
    message: 'تاریخ راستی‌آزمایی و نام ویراستار با موفقیت ثبت شد.',
  });
});

adminKnowledgeRouter.get('/knowledge/stale', requirePermission('place.read'), (_req, res) => {
  res.json({ items: listStaleKnowledgePlaces(db) });
});

/**
 * Multilingual Translation Upsert (fa / ar / en):
 * - translator role (translation.edit) can save 'draft' or 'review'
 * - publishing ('published') STRICTLY requires translation.publish!
 */
adminKnowledgeRouter.put(
  '/knowledge/places/:id/translations/:locale',
  requirePermission('translation.edit'),
  (req: AuthedRequest, res) => {
    const placeId = Number(req.params.id);
    const locale = String(req.params.locale || '').trim();
    if (locale !== 'fa' && locale !== 'ar' && locale !== 'en') {
      res.status(400).json({ error: 'زبان نامعتبر است؛ فقط fa، ar و en پشتیبانی می‌شود.' });
      return;
    }

    const parsed = translationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'داده ترجمه نامعتبر است.' });
      return;
    }

    const d = parsed.data;
    if (d.status === 'published' && !roleHasPermission(db, req.user!.role, 'translation.publish')) {
      res.status(403).json({
        error: 'نقش مترجم فقط می‌تواند ترجمه را در وضعیت پیش‌نویس (draft) یا بررسی (review) ذخیره کند؛ انتشار ترجمه نیازمند مجوز translation.publish است.',
        code: 'TRANSLATION_PUBLISH_DENIED',
      });
      return;
    }

    const exists = db.prepare('SELECT id FROM places WHERE id = ?').get(placeId);
    if (!exists) {
      res.status(404).json({ error: 'مکان یافت نشد.' });
      return;
    }

    const publishedAt = d.status === 'published' ? new Date().toISOString().replace('T', ' ').slice(0, 19) : null;
    const approverId = d.status === 'published' ? req.user!.id : null;

    db.prepare(`
      INSERT INTO place_translations
        (place_id, locale, title, excerpt, description, visiting_notes, seo_title, seo_description, status, translator_user_id, approved_by, published_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(place_id, locale) DO UPDATE SET
        title = excluded.title,
        excerpt = excluded.excerpt,
        description = excluded.description,
        visiting_notes = excluded.visiting_notes,
        seo_title = excluded.seo_title,
        seo_description = excluded.seo_description,
        status = excluded.status,
        translator_user_id = excluded.translator_user_id,
        approved_by = COALESCE(excluded.approved_by, place_translations.approved_by),
        published_at = COALESCE(excluded.published_at, place_translations.published_at),
        updated_at = datetime('now')
    `).run(
      placeId,
      locale,
      d.title,
      d.excerpt,
      d.description,
      d.visiting_notes,
      d.seo_title,
      d.seo_description,
      d.status,
      req.user!.id,
      approverId,
      publishedAt
    );

    logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorName: req.user!.name,
      action: 'knowledge_translation_saved',
      refType: 'place_translation',
      refId: `${placeId}:${locale}`,
      details: `ذخیره ترجمه ${locale} در وضعیت ${d.status}`,
      ip: getClientIp(req),
    });

    res.json({ ok: true, locale, status: d.status, message: `ترجمه (${locale}) در وضعیت «${d.status}» ذخیره شد.` });
  }
);

// ---- Organizations CRUD ----
adminKnowledgeRouter.get('/knowledge/organizations', requirePermission('place.read'), (_req, res) => {
  const items = db.prepare('SELECT * FROM organizations ORDER BY id DESC').all();
  res.json({ items });
});

adminKnowledgeRouter.post('/knowledge/organizations', requirePermission('route.manage'), (req: AuthedRequest, res) => {
  const parsed = organizationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات نهاد نامعتبر است.' });
    return;
  }
  const d = parsed.data;
  const dup = db.prepare('SELECT id FROM organizations WHERE slug = ?').get(d.slug);
  if (dup) {
    res.status(409).json({ error: 'اسلاگ نهاد تکراری است.' });
    return;
  }
  const uuid = crypto.randomUUID();
  const info = db
    .prepare(`
      INSERT INTO organizations (uuid, slug, name_fa, name_ar, name_en, org_type, official_phone, official_email, website, address, description_fa, is_verified)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `)
    .run(uuid, d.slug, d.name_fa, d.name_ar, d.name_en, d.org_type, d.official_phone, d.official_email, sanitizeExternalUrl(d.website), d.address, d.description_fa);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'knowledge_organization_created',
    refType: 'organization',
    refId: uuid,
    details: `ثبت نهاد «${d.name_fa}»`,
    ip: getClientIp(req),
  });
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid), uuid, message: 'نهاد جدید ثبت شد.' });
});

// ---- Persons CRUD & Place Linking ----
adminKnowledgeRouter.get('/knowledge/persons', requirePermission('place.read'), (_req, res) => {
  const items = db.prepare('SELECT * FROM persons ORDER BY id DESC').all();
  res.json({ items });
});

adminKnowledgeRouter.post('/knowledge/persons', requirePermission('route.manage'), (req: AuthedRequest, res) => {
  const parsed = personSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات شخصیت نامعتبر است.' });
    return;
  }
  const d = parsed.data;
  const dup = db.prepare('SELECT id FROM persons WHERE slug = ?').get(d.slug);
  if (dup) {
    res.status(409).json({ error: 'اسلاگ شخصیت تکراری است.' });
    return;
  }
  const uuid = crypto.randomUUID();
  const info = db
    .prepare(`
      INSERT INTO persons (uuid, slug, full_name_fa, full_name_ar, full_name_en, title_fa, era, birth_year, death_year, biography_fa, biography_ar, biography_en, portrait_url, is_published)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `)
    .run(
      uuid,
      d.slug,
      d.full_name_fa,
      d.full_name_ar,
      d.full_name_en,
      d.title_fa,
      d.era,
      d.birth_year,
      d.death_year,
      d.biography_fa,
      d.biography_ar,
      d.biography_en,
      sanitizeExternalUrl(d.portrait_url)
    );
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid), uuid, message: 'شخصیت جدید ثبت شد.' });
});

adminKnowledgeRouter.post('/knowledge/places/:id/persons', requirePermission('place.edit'), (req: AuthedRequest, res) => {
  const placeId = Number(req.params.id);
  const parsed = linkPersonSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'اطلاعات اتصال شخصیت نامعتبر است.' });
    return;
  }
  db.prepare(`
    INSERT OR REPLACE INTO place_persons (place_id, person_id, relation_role, note_fa)
    VALUES (?, ?, ?, ?)
  `).run(placeId, parsed.data.person_id, parsed.data.relation_role, parsed.data.note_fa);
  res.status(201).json({ ok: true, message: 'شخصیت به مکان متصل شد.' });
});

adminKnowledgeRouter.delete('/knowledge/places/:id/persons/:linkId', requirePermission('place.edit'), (req, res) => {
  db.prepare('DELETE FROM place_persons WHERE id = ? AND place_id = ?').run(Number(req.params.linkId), Number(req.params.id));
  res.json({ ok: true, message: 'اتصال شخصیت حذف شد.' });
});

// ---- Credible Sources CRUD & Place Linking ----
adminKnowledgeRouter.get('/knowledge/sources', requirePermission('place.read'), (_req, res) => {
  const items = db.prepare('SELECT * FROM sources ORDER BY id DESC').all();
  res.json({ items });
});

adminKnowledgeRouter.post('/knowledge/sources', requirePermission('knowledge.verify'), (req: AuthedRequest, res) => {
  const parsed = sourceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات منبع نامعتبر است.' });
    return;
  }
  const d = parsed.data;
  const uuid = crypto.randomUUID();
  const info = db
    .prepare(`
      INSERT INTO sources (uuid, title_fa, author, publisher, publication_year, source_type, url, isbn_or_ref, reliability_level)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(uuid, d.title_fa, d.author, d.publisher, d.publication_year, d.source_type, sanitizeExternalUrl(d.url), d.isbn_or_ref, d.reliability_level);
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid), uuid, message: 'منبع مرجع جدید ثبت شد.' });
});

adminKnowledgeRouter.post('/knowledge/places/:id/sources', requirePermission('place.edit'), (req, res) => {
  const placeId = Number(req.params.id);
  const parsed = linkSourceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'اطلاعات اتصال منبع نامعتبر است.' });
    return;
  }
  db.prepare(`
    INSERT OR REPLACE INTO place_sources (place_id, source_id, citation_note, page_ref)
    VALUES (?, ?, ?, ?)
  `).run(placeId, parsed.data.source_id, parsed.data.citation_note, parsed.data.page_ref);
  res.status(201).json({ ok: true, checklist: evaluatePublishChecklist(db, placeId), message: 'منبع به مکان متصل شد.' });
});

adminKnowledgeRouter.delete('/knowledge/places/:id/sources/:linkId', requirePermission('place.edit'), (req, res) => {
  const placeId = Number(req.params.id);
  db.prepare('DELETE FROM place_sources WHERE id = ? AND place_id = ?').run(Number(req.params.linkId), placeId);
  res.json({ ok: true, checklist: evaluatePublishChecklist(db, placeId), message: 'اتصال منبع حذف شد.' });
});

// ---- Media Assets Upload (EXIF/GPS Stripped) & External 360 Tours ----
adminKnowledgeRouter.post('/knowledge/media/upload', requirePermission('media.manage'), (req: AuthedRequest, res) => {
  const parsed = uploadMediaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات فایل رسانه نامعتبر است.' });
    return;
  }
  const d = parsed.data;
  const rawBase64 = d.base64_data.includes(',') ? d.base64_data.split(',')[1] : d.base64_data;
  const inputBuf = Buffer.from(rawBase64, 'base64');

  let finalBuf: Buffer;
  let ext: string;
  let mime: string;
  let exifStripped = 1;
  let removedBytes = 0;

  if (d.media_type === 'image') {
    const clean = sanitizeUploadedImage(inputBuf);
    if (!clean.ok) {
      res.status(400).json({ error: clean.error });
      return;
    }
    finalBuf = clean.buffer;
    ext = clean.ext;
    mime = clean.mime;
    exifStripped = clean.exifStripped ? 1 : 0;
    removedBytes = clean.removedBytes;
  } else {
    const audio = validateUploadedAudio(inputBuf);
    if (!audio.ok) {
      res.status(400).json({ error: audio.error });
      return;
    }
    finalBuf = audio.buffer;
    ext = audio.ext;
    mime = audio.mime;
    exifStripped = 1;
  }

  const uuid = crypto.randomUUID();
  const storedName = `${uuid}.${ext}`;
  const mediaDir = getKnowledgeMediaDir();
  const targetPath = path.resolve(mediaDir, storedName);
  if (!targetPath.startsWith(mediaDir + path.sep)) {
    res.status(400).json({ error: 'مسیر ذخیره‌سازی نامعتبر است.' });
    return;
  }
  fs.writeFileSync(targetPath, finalBuf);
  const publicUrl = `/uploads/media/${storedName}`;

  const mediaId = db.transaction(() => {
    const info = db
      .prepare(`
        INSERT INTO media_assets
          (uuid, media_type, url, stored_name, mime_type, size_bytes, alt_fa, alt_ar, alt_en,
           caption_fa, credit_author, license_type, exif_stripped, language, duration_sec, moderation_status, uploaded_by_user_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?)
      `)
      .run(
        uuid,
        d.media_type,
        publicUrl,
        storedName,
        mime,
        finalBuf.length,
        d.alt_fa,
        d.alt_ar,
        d.alt_en,
        d.caption_fa,
        d.credit_author,
        d.license_type,
        exifStripped,
        d.language,
        d.duration_sec ?? null,
        req.user!.id
      );
    const mid = Number(info.lastInsertRowid);
    if (d.place_id) {
      if (d.is_cover) {
        db.prepare('UPDATE place_media SET is_cover = 0 WHERE place_id = ?').run(d.place_id);
        db.prepare('UPDATE places SET cover_image = ? WHERE id = ?').run(publicUrl, d.place_id);
      }
      db.prepare('INSERT OR REPLACE INTO place_media (place_id, media_id, sort_order, is_cover) VALUES (?, ?, 0, ?)').run(
        d.place_id,
        mid,
        d.is_cover ? 1 : 0
      );
    }
    return mid;
  })();

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'knowledge_media_uploaded',
    refType: 'media_asset',
    refId: uuid,
    details: `بارگذاری ${d.media_type} (${mime}) — حذف فراداده EXIF/GPS: ${removedBytes} بایت`,
    ip: getClientIp(req),
  });

  res.status(201).json({
    ok: true,
    id: mediaId,
    uuid,
    url: publicUrl,
    stored_name: storedName,
    mime_type: mime,
    size_bytes: finalBuf.length,
    exif_stripped: true,
    removed_metadata_bytes: removedBytes,
    message: 'فایل رسانه پس از حذف فراداده‌های EXIF/GPS با موفقیت ذخیره شد.',
  });
});

adminKnowledgeRouter.post('/knowledge/media/external', requirePermission('media.manage'), (req: AuthedRequest, res) => {
  const parsed = externalMediaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات رسانه بیرونی نامعتبر است.' });
    return;
  }
  const d = parsed.data;
  if (!isSafeHttpsUrl(d.url)) {
    res.status(400).json({ error: 'فقط نشانی‌های امن HTTPS عمومی (غیرداخلی) برای تور ۳۶۰ و رسانه مجاز است.' });
    return;
  }
  const uuid = crypto.randomUUID();
  const info = db
    .prepare(`
      INSERT INTO media_assets
        (uuid, media_type, url, alt_fa, caption_fa, credit_author, license_type, exif_stripped, language, moderation_status, uploaded_by_user_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, 'approved', ?)
    `)
    .run(uuid, d.media_type, d.url, d.alt_fa, d.caption_fa, d.credit_author, d.license_type, d.language, req.user!.id);
  const mediaId = Number(info.lastInsertRowid);
  if (d.place_id) {
    db.prepare('INSERT OR REPLACE INTO place_media (place_id, media_id, sort_order, is_cover) VALUES (?, ?, 10, 0)').run(
      d.place_id,
      mediaId
    );
  }
  res.status(201).json({ ok: true, id: mediaId, uuid, message: 'رسانه / تور ۳۶۰ ثبت و متصل شد.' });
});

// ---- Glossary & FAQ CRUD ----
adminKnowledgeRouter.get('/knowledge/glossary', requirePermission('place.read'), (_req, res) => {
  const items = db.prepare('SELECT * FROM glossary_terms ORDER BY is_faq ASC, id DESC').all();
  res.json({ items });
});

adminKnowledgeRouter.post('/knowledge/glossary', requirePermission('content.manage'), (req: AuthedRequest, res) => {
  const parsed = glossarySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات واژه‌نامه نامعتبر است.' });
    return;
  }
  const d = parsed.data;
  const dup = db.prepare('SELECT id FROM glossary_terms WHERE slug = ?').get(d.slug);
  if (dup) {
    res.status(409).json({ error: 'اسلاگ واژه تکراری است.' });
    return;
  }
  const uuid = crypto.randomUUID();
  const info = db
    .prepare(`
      INSERT INTO glossary_terms (uuid, slug, term_fa, term_ar, term_en, definition_fa, definition_ar, definition_en, category, is_faq, is_published)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(uuid, d.slug, d.term_fa, d.term_ar, d.term_en, d.definition_fa, d.definition_ar, d.definition_en, d.category, d.is_faq ? 1 : 0, d.is_published ? 1 : 0);
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid), uuid, message: 'مدخل واژه‌نامه / پرسش متداول ثبت شد.' });
});

adminKnowledgeRouter.delete('/knowledge/glossary/:id', requirePermission('content.manage'), (req, res) => {
  db.prepare('DELETE FROM glossary_terms WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true, message: 'مدخل حذف شد.' });
});

// ============================================================================
// 2. Public Read-Only Knowledge Layer APIs (Published Only + Persian Fallback)
// ============================================================================
export const publicKnowledgeRouter = Router();

publicKnowledgeRouter.get('/knowledge/places/:slugOrId', (req, res) => {
  const key = String(req.params.slugOrId || '').trim();
  const reqLocaleRaw = String(req.query.locale || 'fa').toLowerCase();
  const locale: 'fa' | 'ar' | 'en' = reqLocaleRaw === 'ar' ? 'ar' : reqLocaleRaw === 'en' ? 'en' : 'fa';

  const isNumeric = /^\d+$/.test(key);
  const place = db
    .prepare(`
      SELECT p.id, p.uuid, p.slug, p.title, p.excerpt, p.description, p.address, p.phone,
             p.lat, p.lng, p.cover_image, p.content_layer, p.editorial_status, p.last_verified_at,
             pk.code AS kind_code, pk.title_fa AS kind_title_fa, pk.title_ar AS kind_title_ar, pk.title_en AS kind_title_en,
             pk.color AS kind_color, pk.allow_commercial_ads, pk.strict_moderation,
             ps.code AS subkind_code, ps.title_fa AS subkind_title_fa,
             org.slug AS organization_slug, org.name_fa AS organization_name_fa,
             u.name AS verified_by_name
      FROM places p
      LEFT JOIN place_kinds pk ON pk.id = p.kind_id
      LEFT JOIN place_subkinds ps ON ps.id = p.subkind_id
      LEFT JOIN organizations org ON org.id = p.organization_id
      LEFT JOIN users u ON u.id = p.verified_by
      WHERE p.content_layer = 'knowledge'
        AND p.editorial_status = 'published'
        AND p.visibility_status = 'public'
        AND (${isNumeric ? 'p.id = ?' : 'p.slug = ? OR p.uuid = ?'})
      LIMIT 1
    `)
    .get(...(isNumeric ? [Number(key)] : [key, key])) as Record<string, unknown> | undefined;

  if (!place) {
    res.status(404).json({ error: 'صفحه دانش منتشرشده یافت نشد.' });
    return;
  }

  const placeId = Number(place.id);
  const localized = resolvePlaceLocalizedContent(
    db,
    {
      id: placeId,
      title: String(place.title || ''),
      excerpt: String(place.excerpt || ''),
      description: String(place.description || ''),
    },
    locale
  );

  const sources = db
    .prepare(`
      SELECT s.title_fa, s.author, s.publisher, s.publication_year, s.source_type, s.url, s.reliability_level,
             ps.citation_note, ps.page_ref
      FROM place_sources ps
      INNER JOIN sources s ON s.id = ps.source_id
      WHERE ps.place_id = ?
    `)
    .all(placeId);

  const persons = db
    .prepare(`
      SELECT pe.slug, pe.full_name_fa, pe.full_name_ar, pe.full_name_en, pe.title_fa, pe.era,
             pp.relation_role, pp.note_fa
      FROM place_persons pp
      INNER JOIN persons pe ON pe.id = pp.person_id
      WHERE pp.place_id = ? AND pe.is_published = 1
    `)
    .all(placeId);

  const media = db
    .prepare(`
      SELECT ma.uuid, ma.media_type, ma.url, ma.alt_fa, ma.alt_ar, ma.alt_en,
             ma.caption_fa, ma.credit_author, ma.license_type, ma.language, ma.duration_sec, pm.is_cover
      FROM place_media pm
      INNER JOIN media_assets ma ON ma.id = pm.media_id
      WHERE pm.place_id = ? AND ma.moderation_status = 'approved'
      ORDER BY pm.is_cover DESC, pm.sort_order ASC
    `)
    .all(placeId);

  res.json({
    place: {
      ...place,
      ...localized,
      allow_commercial_ads: Number(place.allow_commercial_ads) === 1,
      strict_moderation: Number(place.strict_moderation) === 1,
      field_values: getPlaceFieldValuesMap(db, placeId),
      sources,
      persons,
      media,
    },
  });
});

publicKnowledgeRouter.get('/knowledge/organizations', (_req, res) => {
  const items = db
    .prepare('SELECT id, uuid, slug, name_fa, name_ar, name_en, org_type, official_phone, website, address, description_fa FROM organizations WHERE is_verified = 1 ORDER BY id ASC')
    .all();
  res.json({ items });
});

publicKnowledgeRouter.get('/knowledge/persons', (_req, res) => {
  const items = db
    .prepare('SELECT id, uuid, slug, full_name_fa, full_name_ar, full_name_en, title_fa, era, birth_year, death_year, biography_fa, biography_ar, biography_en, portrait_url FROM persons WHERE is_published = 1 ORDER BY id ASC')
    .all();
  res.json({ items });
});

publicKnowledgeRouter.get('/knowledge/glossary', (_req, res) => {
  const items = db
    .prepare('SELECT id, uuid, slug, term_fa, term_ar, term_en, definition_fa, definition_ar, definition_en, category, is_faq FROM glossary_terms WHERE is_published = 1 ORDER BY is_faq ASC, id ASC')
    .all();
  res.json({ items });
});
