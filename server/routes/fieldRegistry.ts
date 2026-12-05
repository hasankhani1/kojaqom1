import { Router } from 'express';
import { z } from 'zod';
import { db, logAudit } from '../db.ts';
import {
  getFieldRegistryTree,
  getPlaceFieldValuesMap,
  savePlaceFieldValues,
  validatePlaceFieldValues,
} from '../fieldRegistry.ts';
import {
  assertStewardOwnsPlace,
  AuthedRequest,
  getClientIp,
  noStoreCache,
  requirePermission,
  requireSteward,
} from '../middleware.ts';

const CODE_REGEX = /^[a-z][a-z0-9_]{1,48}$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

const fieldOptionSchema = z.object({
  value: z.string().trim().min(1).max(60),
  label_fa: z.string().trim().min(1).max(120),
  label_ar: z.string().trim().max(120).optional().default(''),
  label_en: z.string().trim().max(120).optional().default(''),
});

const createKindSchema = z.object({
  code: z.string().trim().regex(CODE_REGEX, 'کد نوع مکان باید حروف کوچک انگلیسی، عدد یا _ باشد.'),
  layer: z.enum(['knowledge', 'commercial']),
  title_fa: z.string().trim().min(2).max(120),
  title_ar: z.string().trim().max(120).optional().default(''),
  title_en: z.string().trim().max(120).optional().default(''),
  icon: z.string().trim().min(1).max(40).optional().default('map-pin'),
  color: z.string().trim().regex(HEX_COLOR_REGEX, 'کد رنگ باید فرمت Hex معتبر (#RRGGBB) باشد.').optional().default('#0F766E'),
  allow_commercial_ads: z.boolean().optional().default(true),
  strict_moderation: z.boolean().optional().default(false),
  sort_order: z.number().int().min(0).max(999).optional().default(50),
});

const updateKindSchema = z.object({
  layer: z.enum(['knowledge', 'commercial']).optional(),
  title_fa: z.string().trim().min(2).max(120).optional(),
  title_ar: z.string().trim().max(120).optional(),
  title_en: z.string().trim().max(120).optional(),
  icon: z.string().trim().min(1).max(40).optional(),
  color: z.string().trim().regex(HEX_COLOR_REGEX, 'کد رنگ باید فرمت Hex معتبر (#RRGGBB) باشد.').optional(),
  allow_commercial_ads: z.boolean().optional(),
  strict_moderation: z.boolean().optional(),
  sort_order: z.number().int().min(0).max(999).optional(),
  is_active: z.boolean().optional(),
});

const createSubkindSchema = z.object({
  kind_id: z.number().int().positive(),
  code: z.string().trim().regex(CODE_REGEX, 'کد زیرنوع باید حروف کوچک انگلیسی، عدد یا _ باشد.'),
  title_fa: z.string().trim().min(2).max(120),
  title_ar: z.string().trim().max(120).optional().default(''),
  title_en: z.string().trim().max(120).optional().default(''),
  sort_order: z.number().int().min(0).max(999).optional().default(50),
});

const updateSubkindSchema = z.object({
  title_fa: z.string().trim().min(2).max(120).optional(),
  title_ar: z.string().trim().max(120).optional(),
  title_en: z.string().trim().max(120).optional(),
  sort_order: z.number().int().min(0).max(999).optional(),
  is_active: z.boolean().optional(),
});

const createFieldSchema = z.object({
  kind_id: z.number().int().positive(),
  field_key: z.string().trim().regex(CODE_REGEX, 'کلید فیلد باید حروف کوچک انگلیسی، عدد یا _ باشد.'),
  label_fa: z.string().trim().min(2).max(120),
  label_ar: z.string().trim().max(120).optional().default(''),
  label_en: z.string().trim().max(120).optional().default(''),
  field_type: z.enum(['text', 'textarea', 'number', 'boolean', 'select', 'multiselect', 'json']),
  options: z.array(fieldOptionSchema).max(60).optional().default([]),
  is_required: z.boolean().optional().default(false),
  is_filterable: z.boolean().optional().default(false),
  sort_order: z.number().int().min(0).max(999).optional().default(50),
});

const updateFieldSchema = z.object({
  label_fa: z.string().trim().min(2).max(120).optional(),
  label_ar: z.string().trim().max(120).optional(),
  label_en: z.string().trim().max(120).optional(),
  field_type: z.enum(['text', 'textarea', 'number', 'boolean', 'select', 'multiselect', 'json']).optional(),
  options: z.array(fieldOptionSchema).max(60).optional(),
  is_required: z.boolean().optional(),
  is_filterable: z.boolean().optional(),
  sort_order: z.number().int().min(0).max(999).optional(),
  is_active: z.boolean().optional(),
});

const placeFieldValuesSchema = z.object({
  kind_id: z.number().int().positive().optional(),
  subkind_id: z.number().int().positive().nullable().optional(),
  values: z.record(z.string(), z.unknown()),
});

// ============================================================================
// 1. Public Read-Only Field Registry (Active Kinds, Subkinds & Filterable Fields)
// ============================================================================
export const publicFieldRegistryRouter = Router();

publicFieldRegistryRouter.get('/field-registry', (_req, res) => {
  const kinds = getFieldRegistryTree(db, false);
  res.json({ kinds });
});

// ============================================================================
// 2. Admin Dynamic Field Registry CRUD (Requires field_registry.manage for writes)
// ============================================================================
export const adminFieldRegistryRouter = Router();

adminFieldRegistryRouter.get('/field-registry', requirePermission('place.read'), (_req, res) => {
  const kinds = getFieldRegistryTree(db, true);
  const organizations = db
    .prepare('SELECT id, uuid, slug, name_fa, name_ar, name_en, org_type, is_verified FROM organizations ORDER BY id ASC')
    .all();
  res.json({ kinds, organizations });
});

adminFieldRegistryRouter.post('/field-registry/kinds', requirePermission('field_registry.manage'), (req: AuthedRequest, res) => {
  const parsed = createKindSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات نوع مکان نامعتبر است.' });
    return;
  }

  const d = parsed.data;
  const dup = db.prepare('SELECT id FROM place_kinds WHERE code = ?').get(d.code);
  if (dup) {
    res.status(409).json({ error: `کد نوع مکان «${d.code}» قبلاً ثبت شده است.` });
    return;
  }

  // Sacred-site safety invariant
  const allowAds = d.code === 'religious' ? 0 : d.allow_commercial_ads ? 1 : 0;
  const strictMod = d.code === 'religious' ? 1 : d.strict_moderation ? 1 : 0;

  const info = db.prepare(`
    INSERT INTO place_kinds (code, layer, title_fa, title_ar, title_en, icon, color, allow_commercial_ads, strict_moderation, sort_order, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run(d.code, d.layer, d.title_fa, d.title_ar, d.title_en, d.icon, d.color, allowAds, strictMod, d.sort_order);

  const id = Number(info.lastInsertRowid);
  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'field_registry_kind_created',
    refType: 'place_kind',
    refId: d.code,
    details: `افزودن نوع مکان «${d.title_fa}» (${d.layer})`,
    diff: d,
    ip: getClientIp(req),
  });

  res.status(201).json({ ok: true, id, kinds: getFieldRegistryTree(db, true), message: 'نوع مکان جدید ثبت شد.' });
});

adminFieldRegistryRouter.patch('/field-registry/kinds/:id', requirePermission('field_registry.manage'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = updateKindSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات ویرایش نوع مکان نامعتبر است.' });
    return;
  }

  const existing = db.prepare('SELECT * FROM place_kinds WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'نوع مکان یافت نشد.' });
    return;
  }

  const d = parsed.data;
  if (String(existing.code) === 'religious' && d.allow_commercial_ads === true) {
    res.status(400).json({ error: 'در اماکن مذهبی و مقدس، نمایش تبلیغات تجاری در بدنهٔ اصلی مطلقاً ممنوع است.' });
    return;
  }

  const nextLayer = d.layer ?? String(existing.layer);
  const nextFa = d.title_fa ?? String(existing.title_fa);
  const nextAr = d.title_ar ?? String(existing.title_ar || '');
  const nextEn = d.title_en ?? String(existing.title_en || '');
  const nextIcon = d.icon ?? String(existing.icon || 'map-pin');
  const nextColor = d.color ?? String(existing.color || '#0F766E');
  const nextAds = String(existing.code) === 'religious' ? 0 : d.allow_commercial_ads !== undefined ? (d.allow_commercial_ads ? 1 : 0) : Number(existing.allow_commercial_ads);
  const nextStrict = d.strict_moderation !== undefined ? (d.strict_moderation ? 1 : 0) : Number(existing.strict_moderation);
  const nextSort = d.sort_order ?? Number(existing.sort_order || 0);
  const nextActive = d.is_active !== undefined ? (d.is_active ? 1 : 0) : Number(existing.is_active);

  db.prepare(`
    UPDATE place_kinds
    SET layer = ?, title_fa = ?, title_ar = ?, title_en = ?, icon = ?, color = ?,
        allow_commercial_ads = ?, strict_moderation = ?, sort_order = ?, is_active = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(nextLayer, nextFa, nextAr, nextEn, nextIcon, nextColor, nextAds, nextStrict, nextSort, nextActive, id);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'field_registry_kind_updated',
    refType: 'place_kind',
    refId: String(existing.code),
    details: `ویرایش نوع مکان «${nextFa}»`,
    diff: { before: existing, after: d },
    ip: getClientIp(req),
  });

  res.json({ ok: true, kinds: getFieldRegistryTree(db, true), message: 'تغییرات نوع مکان ذخیره شد.' });
});

adminFieldRegistryRouter.post('/field-registry/subkinds', requirePermission('field_registry.manage'), (req: AuthedRequest, res) => {
  const parsed = createSubkindSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات زیرنوع نامعتبر است.' });
    return;
  }
  const d = parsed.data;
  const kind = db.prepare('SELECT id, code FROM place_kinds WHERE id = ?').get(d.kind_id) as { id: number; code: string } | undefined;
  if (!kind) {
    res.status(404).json({ error: 'نوع مکان والد یافت نشد.' });
    return;
  }
  const dup = db.prepare('SELECT id FROM place_subkinds WHERE code = ?').get(d.code);
  if (dup) {
    res.status(409).json({ error: `کد زیرنوع «${d.code}» قبلاً وجود دارد.` });
    return;
  }

  const info = db.prepare(`
    INSERT INTO place_subkinds (kind_id, code, title_fa, title_ar, title_en, sort_order, is_active)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run(d.kind_id, d.code, d.title_fa, d.title_ar, d.title_en, d.sort_order);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'field_registry_subkind_created',
    refType: 'place_subkind',
    refId: d.code,
    details: `افزودن زیرنوع «${d.title_fa}» به نوع ${kind.code}`,
    diff: d,
    ip: getClientIp(req),
  });

  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid), kinds: getFieldRegistryTree(db, true), message: 'زیرنوع جدید اضافه شد.' });
});

adminFieldRegistryRouter.patch('/field-registry/subkinds/:id', requirePermission('field_registry.manage'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = updateSubkindSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'داده نامعتبر است.' });
    return;
  }
  const existing = db.prepare('SELECT * FROM place_subkinds WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'زیرنوع یافت نشد.' });
    return;
  }
  const d = parsed.data;
  db.prepare(`
    UPDATE place_subkinds
    SET title_fa = ?, title_ar = ?, title_en = ?, sort_order = ?, is_active = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    d.title_fa ?? String(existing.title_fa),
    d.title_ar ?? String(existing.title_ar || ''),
    d.title_en ?? String(existing.title_en || ''),
    d.sort_order ?? Number(existing.sort_order || 0),
    d.is_active !== undefined ? (d.is_active ? 1 : 0) : Number(existing.is_active),
    id
  );

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'field_registry_subkind_updated',
    refType: 'place_subkind',
    refId: String(existing.code),
    details: `ویرایش زیرنوع ${String(existing.code)}`,
    diff: d,
    ip: getClientIp(req),
  });

  res.json({ ok: true, kinds: getFieldRegistryTree(db, true), message: 'زیرنوع به‌روزرسانی شد.' });
});

adminFieldRegistryRouter.post('/field-registry/fields', requirePermission('field_registry.manage'), (req: AuthedRequest, res) => {
  const parsed = createFieldSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'تعریف فیلد نامعتبر است.' });
    return;
  }
  const d = parsed.data;
  const kind = db.prepare('SELECT id, code FROM place_kinds WHERE id = ?').get(d.kind_id) as { id: number; code: string } | undefined;
  if (!kind) {
    res.status(404).json({ error: 'نوع مکان والد یافت نشد.' });
    return;
  }
  if ((d.field_type === 'select' || d.field_type === 'multiselect') && d.options.length === 0) {
    res.status(400).json({ error: 'برای فیلدهای انتخابی (select/multiselect) حداقل یک گزینه الزامی است.' });
    return;
  }
  const dup = db.prepare('SELECT id FROM field_definitions WHERE kind_id = ? AND field_key = ?').get(d.kind_id, d.field_key);
  if (dup) {
    res.status(409).json({ error: `کلید فیلد «${d.field_key}» در این نوع مکان تکراری است.` });
    return;
  }

  const info = db.prepare(`
    INSERT INTO field_definitions
      (kind_id, field_key, label_fa, label_ar, label_en, field_type, options_json, is_required, is_filterable, sort_order, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run(
    d.kind_id,
    d.field_key,
    d.label_fa,
    d.label_ar,
    d.label_en,
    d.field_type,
    JSON.stringify(d.options),
    d.is_required ? 1 : 0,
    d.is_filterable ? 1 : 0,
    d.sort_order
  );

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'field_registry_field_created',
    refType: 'field_definition',
    refId: `${kind.code}.${d.field_key}`,
    details: `افزودن فیلد پویا «${d.label_fa}» (${d.field_type}) به ${kind.code}`,
    diff: d,
    ip: getClientIp(req),
  });

  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid), kinds: getFieldRegistryTree(db, true), message: 'فیلد پویای جدید اضافه شد.' });
});

adminFieldRegistryRouter.patch('/field-registry/fields/:id', requirePermission('field_registry.manage'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = updateFieldSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات ویرایش فیلد نامعتبر است.' });
    return;
  }
  const existing = db.prepare('SELECT * FROM field_definitions WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'تعریف فیلد یافت نشد.' });
    return;
  }
  const d = parsed.data;
  const nextType = d.field_type ?? String(existing.field_type);
  const nextOptionsJson = d.options !== undefined ? JSON.stringify(d.options) : String(existing.options_json || '[]');

  if ((nextType === 'select' || nextType === 'multiselect') && JSON.parse(nextOptionsJson).length === 0) {
    res.status(400).json({ error: 'برای فیلدهای انتخابی حداقل یک گزینه الزامی است.' });
    return;
  }

  db.prepare(`
    UPDATE field_definitions
    SET label_fa = ?, label_ar = ?, label_en = ?, field_type = ?, options_json = ?,
        is_required = ?, is_filterable = ?, sort_order = ?, is_active = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    d.label_fa ?? String(existing.label_fa),
    d.label_ar ?? String(existing.label_ar || ''),
    d.label_en ?? String(existing.label_en || ''),
    nextType,
    nextOptionsJson,
    d.is_required !== undefined ? (d.is_required ? 1 : 0) : Number(existing.is_required),
    d.is_filterable !== undefined ? (d.is_filterable ? 1 : 0) : Number(existing.is_filterable),
    d.sort_order ?? Number(existing.sort_order || 0),
    d.is_active !== undefined ? (d.is_active ? 1 : 0) : Number(existing.is_active),
    id
  );

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'field_registry_field_updated',
    refType: 'field_definition',
    refId: String(existing.field_key),
    details: `ویرایش فیلد پویا ${String(existing.field_key)}`,
    diff: d,
    ip: getClientIp(req),
  });

  res.json({ ok: true, kinds: getFieldRegistryTree(db, true), message: 'فیلد پویا به‌روزرسانی شد.' });
});

adminFieldRegistryRouter.get('/field-registry/places/:placeId/values', requirePermission('place.read'), (req, res) => {
  const placeId = Number(req.params.placeId);
  const place = db.prepare('SELECT id, kind_id, subkind_id, content_layer FROM places WHERE id = ?').get(placeId) as
    | { id: number; kind_id: number | null; subkind_id: number | null; content_layer: string }
    | undefined;
  if (!place) {
    res.status(404).json({ error: 'مکان یافت نشد.' });
    return;
  }
  const values = getPlaceFieldValuesMap(db, placeId);
  res.json({ place_id: place.id, kind_id: place.kind_id, subkind_id: place.subkind_id, content_layer: place.content_layer, values });
});

adminFieldRegistryRouter.put('/field-registry/places/:placeId/values', requirePermission('place.update'), (req: AuthedRequest, res) => {
  const placeId = Number(req.params.placeId);
  const parsed = placeFieldValuesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'مقادیر فیلدهای مکان نامعتبر است.' });
    return;
  }
  const place = db.prepare('SELECT id, title, kind_id, subkind_id FROM places WHERE id = ?').get(placeId) as
    | { id: number; title: string; kind_id: number | null; subkind_id: number | null }
    | undefined;
  if (!place) {
    res.status(404).json({ error: 'مکان یافت نشد.' });
    return;
  }

  const targetKindId = parsed.data.kind_id ?? place.kind_id;
  if (!targetKindId) {
    res.status(400).json({ error: 'ابتدا نوع مکان (kind_id) باید تعیین شود.' });
    return;
  }
  const kind = db.prepare('SELECT id, layer FROM place_kinds WHERE id = ? AND is_active = 1').get(targetKindId) as
    | { id: number; layer: string }
    | undefined;
  if (!kind) {
    res.status(404).json({ error: 'نوع مکان انتخاب‌شده فعال یا معتبر نیست.' });
    return;
  }

  if (parsed.data.subkind_id) {
    const sub = db
      .prepare('SELECT id FROM place_subkinds WHERE id = ? AND kind_id = ? AND is_active = 1')
      .get(parsed.data.subkind_id, targetKindId);
    if (!sub) {
      res.status(400).json({ error: 'زیرنوع انتخاب‌شده متعلق به این نوع مکان نیست.' });
      return;
    }
  }

  const validation = validatePlaceFieldValues(db, targetKindId, parsed.data.values);
  if (!validation.ok) {
    res.status(400).json({ error: validation.errors[0], errors: validation.errors });
    return;
  }

  db.prepare(`
    UPDATE places SET kind_id = ?, subkind_id = ?, content_layer = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    targetKindId,
    parsed.data.subkind_id !== undefined ? parsed.data.subkind_id : place.subkind_id,
    kind.layer,
    placeId
  );

  savePlaceFieldValues(db, placeId, validation.entries);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'place_field_values_updated',
    refType: 'place',
    refId: placeId,
    details: `به‌روزرسانی فیلدهای پویا برای «${place.title}»`,
    diff: { kind_id: targetKindId, values: parsed.data.values },
    ip: getClientIp(req),
  });

  res.json({
    ok: true,
    place_id: placeId,
    kind_id: targetKindId,
    values: getPlaceFieldValuesMap(db, placeId),
    message: 'فیلدهای اختصاصی مکان با موفقیت اعتبارسنجی و ذخیره شدند.',
  });
});

// ============================================================================
// 3. Institutional Steward Scoped Routes (IDOR-Protected, No Direct Publish!)
// ============================================================================
export const stewardRouter = Router();
stewardRouter.use(noStoreCache, requireSteward);

stewardRouter.get('/places', (req: AuthedRequest, res) => {
  const orgId = req.user!.steward_organization_id!;
  const items = db
    .prepare(`
      SELECT p.id, p.uuid, p.slug, p.title, p.content_layer, p.editorial_status, p.last_verified_at,
             pk.code AS kind_code, pk.title_fa AS kind_title_fa
      FROM places p
      LEFT JOIN place_kinds pk ON pk.id = p.kind_id
      WHERE p.organization_id = ?
      ORDER BY p.id DESC
    `)
    .all(orgId);
  res.json({
    organization_id: orgId,
    organization_name: req.user!.steward_organization_name,
    items,
  });
});

stewardRouter.get('/places/:placeId', (req: AuthedRequest, res) => {
  const placeId = Number(req.params.placeId);
  const check = assertStewardOwnsPlace(req.user!, placeId);
  if (!check.ok) {
    res.status(check.status).json({ error: check.error });
    return;
  }
  const values = getPlaceFieldValuesMap(db, placeId);
  res.json({ place: check.place, values });
});

stewardRouter.post('/places/:placeId/publish', (req: AuthedRequest, res) => {
  const placeId = Number(req.params.placeId);
  const check = assertStewardOwnsPlace(req.user!, placeId);
  if (!check.ok) {
    res.status(check.status).json({ error: check.error });
    return;
  }
  res.status(403).json({
    error: 'متولی نهاد مجاز به انتشار مستقیم نیست؛ تغییرات باید به عنوان پیشنهاد اصلاح در صف تحریریه ثبت شوند.',
    code: 'STEWARD_DIRECT_PUBLISH_FORBIDDEN',
  });
});
