import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db, logAudit } from '../db.ts';
import {
  addLeadEvent,
  calculateLeadPriorityScore,
  commitLeadsCsvImport,
  convertLeadToOwnerAndPlace,
  createLeadRecord,
  findDuplicateLeads,
  getDefaultPipelineWithStages,
  getLeadScoringConfig,
  LeadScoreInput,
  mergeDuplicateLeads,
  normalizeIranPhoneE164,
  previewLeadsCsvImport,
  saveLeadScoringConfig,
  transitionLeadStage,
} from '../leads.ts';
import {
  AuthedRequest,
  csvCell,
  getClientIp,
  requirePermission,
  sanitizeExternalUrl,
} from '../middleware.ts';

export const crmPhase2Router = Router();

// ============================================================================
// LEADS & PIPELINE ENDPOINTS
// ============================================================================

crmPhase2Router.get('/pipeline', requirePermission('lead.read'), (_req, res) => {
  const { pipeline, stages } = getDefaultPipelineWithStages();
  const counts = db.prepare(`
    SELECT stage_id, COUNT(*) AS cnt
    FROM leads
    WHERE merged_into_lead_id IS NULL
    GROUP BY stage_id
  `).all() as Array<{ stage_id: number | null; cnt: number }>;

  const countMap = new Map<number, number>();
  for (const row of counts) {
    if (row.stage_id) countMap.set(row.stage_id, row.cnt);
  }

  res.json({
    pipeline,
    stages: stages.map((s) => ({
      ...s,
      leads_count: countMap.get(s.id) || 0,
    })),
  });
});

const stageConfigItemSchema = z.object({
  id: z.number().int().positive().optional(),
  code: z.string().trim().min(2).max(40).regex(/^[a-z0-9_]+$/, 'کد مرحله فقط می‌تواند حروف انگلیسی کوچک، عدد و خط زیر باشد.'),
  title: z.string().trim().min(2).max(60),
  kind: z.enum(['open', 'won', 'lost', 'blocked']),
  requires_reason: z.boolean(),
  allowed_next_codes: z.array(z.string().trim().min(2).max(40)).max(20),
  color: z.string().trim().min(2).max(24).default('slate'),
});

const updatePipelineStagesSchema = z.object({
  title: z.string().trim().min(2).max(80).optional(),
  stages: z.array(stageConfigItemSchema).min(3).max(16),
});

crmPhase2Router.put('/pipeline/stages', requirePermission('pipeline.manage'), (req: AuthedRequest, res) => {
  const parsed = updatePipelineStagesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'پیکربندی مراحل پایپ‌لاین نامعتبر است.' });
    return;
  }

  const { pipeline, stages: existingStages } = getDefaultPipelineWithStages();
  const incomingCodes = new Set(parsed.data.stages.map((s) => s.code));
  if (incomingCodes.size !== parsed.data.stages.length) {
    res.status(400).json({ error: 'کد مراحل پایپ‌لاین باید یکتا باشد.' });
    return;
  }
  if (!incomingCodes.has('new') || !incomingCodes.has('lost') || !incomingCodes.has('blocked')) {
    res.status(400).json({ error: 'مراحل پایه (new، lost و blocked) قابل حذف نیستند.' });
    return;
  }

  // Ensure every referenced allowed_next_code exists in incoming stage codes
  for (const st of parsed.data.stages) {
    for (const nextCode of st.allowed_next_codes) {
      if (!incomingCodes.has(nextCode)) {
        res.status(400).json({ error: `کد انتقال نامعتبر «${nextCode}» در مرحله «${st.title}» یافت شد.` });
        return;
      }
    }
  }

  const existingByCode = new Map(existingStages.map((s) => [s.code, s]));

  // Prevent deleting a stage that still holds active leads
  for (const oldStage of existingStages) {
    if (!incomingCodes.has(oldStage.code)) {
      const used = (db.prepare('SELECT COUNT(*) AS cnt FROM leads WHERE stage_id = ? AND merged_into_lead_id IS NULL').get(oldStage.id) as { cnt: number }).cnt;
      if (used > 0) {
        res.status(409).json({
          error: `مرحله «${oldStage.title}» دارای ${used} لید فعال است؛ ابتدا لیدها را منتقل کنید و سپس آن را حذف نمایید.`,
        });
        return;
      }
    }
  }

  db.transaction(() => {
    if (parsed.data.title) {
      db.prepare('UPDATE pipelines SET title = ? WHERE id = ?').run(parsed.data.title, pipeline.id);
    }

    // Delete removed empty stages
    for (const oldStage of existingStages) {
      if (!incomingCodes.has(oldStage.code)) {
        db.prepare('DELETE FROM pipeline_stages WHERE id = ?').run(oldStage.id);
      }
    }

    parsed.data.stages.forEach((st, idx) => {
      const sortOrder = (idx + 1) * 10;
      const existing = existingByCode.get(st.code);
      if (existing) {
        db.prepare(`
          UPDATE pipeline_stages
          SET title = ?, sort_order = ?, kind = ?, requires_reason = ?, allowed_next_codes_json = ?, color = ?
          WHERE id = ?
        `).run(
          st.title,
          sortOrder,
          st.kind,
          st.requires_reason ? 1 : 0,
          JSON.stringify(Array.from(new Set(st.allowed_next_codes))),
          st.color || 'slate',
          existing.id
        );
      } else {
        db.prepare(`
          INSERT INTO pipeline_stages (uuid, pipeline_id, code, title, sort_order, kind, requires_reason, allowed_next_codes_json, color)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          crypto.randomUUID(),
          pipeline.id,
          st.code,
          st.title,
          sortOrder,
          st.kind,
          st.requires_reason ? 1 : 0,
          JSON.stringify(Array.from(new Set(st.allowed_next_codes))),
          st.color || 'slate'
        );
      }
    });
  })();

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'pipeline_stages_updated',
    refType: 'pipeline',
    refId: pipeline.uuid,
    details: `به‌روزرسانی ${parsed.data.stages.length} مرحله در پایپ‌لاین «${parsed.data.title || pipeline.title}»`,
    ip: getClientIp(req),
  });

  res.json({ ok: true, ...getDefaultPipelineWithStages(), message: 'مراحل پایپ‌لاین ذخیره شد.' });
});

crmPhase2Router.get('/leads', requirePermission('lead.read'), (req, res) => {
  const q = String(req.query.q || '').trim();
  const stageId = req.query.stage_id ? Number(req.query.stage_id) : 0;
  const status = String(req.query.status || '').trim();
  const source = String(req.query.source || '').trim();
  const assignedTo = req.query.assigned_to ? Number(req.query.assigned_to) : 0;
  const includeMerged = req.query.include_merged === '1';

  const where: string[] = [];
  const params: unknown[] = [];

  if (!includeMerged) {
    where.push('l.merged_into_lead_id IS NULL');
  }
  if (q) {
    where.push('(l.business_name LIKE ? OR l.owner_name LIKE ? OR l.phone LIKE ? OR l.phone_e164 LIKE ? OR l.address LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }
  if (stageId > 0) {
    where.push('l.stage_id = ?');
    params.push(stageId);
  }
  if (['open', 'won', 'lost', 'blocked'].includes(status)) {
    where.push('l.status = ?');
    params.push(status);
  }
  if (['form', 'manual', 'import', 'referral'].includes(source)) {
    where.push('l.source = ?');
    params.push(source);
  }
  if (assignedTo > 0) {
    where.push('l.assigned_to = ?');
    params.push(assignedTo);
  }

  const sqlWhere = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT l.*,
           ps.code AS stage_code, ps.title AS stage_title, ps.kind AS stage_kind, ps.color AS stage_color,
           u.name AS assignee_name,
           c.name AS category_name,
           n.name AS neighborhood_name
    FROM leads l
    LEFT JOIN pipeline_stages ps ON ps.id = l.stage_id
    LEFT JOIN users u ON u.id = l.assigned_to
    LEFT JOIN categories c ON c.id = l.category_id OR (l.category_id IS NULL AND c.slug = l.category_slug)
    LEFT JOIN neighborhoods n ON n.id = l.neighborhood_id OR (l.neighborhood_id IS NULL AND n.slug = l.neighborhood_slug)
    ${sqlWhere}
    ORDER BY l.priority_score DESC, l.id DESC
    LIMIT 300
  `).all(...params) as Array<Record<string, unknown>>;

  const cfg = getLeadScoringConfig();
  const phoneCounts = new Map<string, number>();
  for (const r of rows) {
    const p = String(r.phone_e164 || '');
    if (p) phoneCounts.set(p, (phoneCounts.get(p) || 0) + 1);
  }

  const items = rows.map((r) => {
    const { breakdown } = calculateLeadPriorityScore(
      {
        phone_e164: String(r.phone_e164 || ''),
        address: String(r.address || ''),
        description: String(r.description || ''),
        website: String(r.website || ''),
        instagram: String(r.instagram || ''),
        eitaa: String(r.eitaa || ''),
        telegram: String(r.telegram || ''),
        lat: Number(r.lat || 0),
        lng: Number(r.lng || 0),
        source: String(r.source || 'form'),
        category_slug: String(r.category_slug || ''),
        neighborhood_slug: String(r.neighborhood_slug || ''),
        requested_plan: String(r.requested_plan || ''),
      },
      cfg
    );
    const phoneKey = String(r.phone_e164 || '');
    return {
      ...r,
      score_breakdown: breakdown,
      has_phone_duplicate: phoneKey ? (phoneCounts.get(phoneKey) || 0) > 1 : false,
    };
  });

  const { pipeline, stages } = getDefaultPipelineWithStages();
  const assignees = db.prepare(`
    SELECT id, name, role FROM users
    WHERE role IN ('owner_admin', 'manager', 'sales', 'support', 'editor') AND is_active = 1
    ORDER BY name ASC
  `).all();
  const categories = db.prepare('SELECT id, slug, name FROM categories ORDER BY sort_order ASC, name ASC').all();
  const neighborhoods = db.prepare('SELECT id, slug, name FROM neighborhoods ORDER BY name ASC').all();

  res.json({
    pipeline,
    stages,
    items,
    assignees,
    categories,
    neighborhoods,
    scoring_config: cfg,
  });
});

const createLeadSchema = z.object({
  business_name: z.string().trim().min(2, 'نام کسب‌وکار حداقل ۲ کاراکتر است.').max(140),
  owner_name: z.string().trim().min(2, 'نام مالک یا رابط حداقل ۲ کاراکتر است.').max(120),
  phone: z.string().trim().min(8, 'شماره تماس الزامی است.').max(32),
  place_type: z.enum(['business', 'online_business', 'landmark', 'service']).default('business'),
  category_slug: z.string().trim().max(80).optional(),
  neighborhood_slug: z.string().trim().max(80).optional(),
  address: z.string().trim().max(300).optional(),
  description: z.string().trim().max(2500).optional(),
  website: z.string().trim().max(250).optional(),
  instagram: z.string().trim().max(80).optional(),
  eitaa: z.string().trim().max(80).optional(),
  telegram: z.string().trim().max(80).optional(),
  delivery_scope: z.string().trim().max(60).optional(),
  lat: z.number().min(24).max(41).optional(),
  lng: z.number().min(43).max(64).optional(),
  requested_plan: z.enum(['', 'featured', 'vip']).optional(),
  source: z.enum(['form', 'manual', 'import', 'referral']).default('manual'),
  assigned_to: z.number().int().positive().nullable().optional(),
});

crmPhase2Router.post('/leads', requirePermission('lead.create'), (req: AuthedRequest, res) => {
  const parsed = createLeadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات لید نامعتبر است.' });
    return;
  }

  try {
    const created = createLeadRecord(parsed.data, {
      userId: req.user!.id,
      role: req.user!.role,
      name: req.user!.name,
      ip: getClientIp(req),
    });
    res.status(201).json({
      ok: true,
      ...created,
      message: created.duplicates.length > 0
        ? `لید ثبت شد (هشدار: ${created.duplicates.length} لید مشابه احتمالی شناسایی شد).`
        : 'لید جدید با موفقیت ثبت شد.',
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'خطا در ثبت لید.' });
  }
});

crmPhase2Router.get('/leads/scoring-config', requirePermission('lead.read'), (_req, res) => {
  res.json({ scoring_config: getLeadScoringConfig() });
});

const scoringConfigSchema = z.object({
  completeness: z.object({
    phone: z.number().int().min(0).max(50),
    address: z.number().int().min(0).max(50),
    description: z.number().int().min(0).max(50),
    digital_channel: z.number().int().min(0).max(50),
    coordinates: z.number().int().min(0).max(50),
  }),
  source_weights: z.object({
    referral: z.number().int().min(0).max(50),
    form: z.number().int().min(0).max(50),
    manual: z.number().int().min(0).max(50),
    import: z.number().int().min(0).max(50),
  }),
  high_value_categories: z.record(z.string(), z.number().int().min(0).max(40)),
  high_value_neighborhoods: z.record(z.string(), z.number().int().min(0).max(40)),
  recalculate_existing: z.boolean().optional(),
});

crmPhase2Router.put('/leads/scoring-config', requirePermission('pipeline.manage'), (req: AuthedRequest, res) => {
  const parsed = scoringConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'تنظیمات امتیازدهی نامعتبر است.' });
    return;
  }

  const saved = saveLeadScoringConfig({
    completeness: parsed.data.completeness,
    source_weights: parsed.data.source_weights,
    high_value_categories: parsed.data.high_value_categories,
    high_value_neighborhoods: parsed.data.high_value_neighborhoods,
  });

  let recalculated = 0;
  if (parsed.data.recalculate_existing !== false) {
    const leads = db.prepare('SELECT * FROM leads WHERE merged_into_lead_id IS NULL').all() as Array<Record<string, unknown>>;
    const upd = db.prepare('UPDATE leads SET priority_score = ? WHERE id = ?');
    db.transaction(() => {
      for (const l of leads) {
        const { score } = calculateLeadPriorityScore(l as unknown as LeadScoreInput, saved);
        upd.run(score, l.id);
        recalculated += 1;
      }
    })();
  }

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'lead_scoring_config_updated',
    refType: 'settings',
    refId: 'lead_scoring_config',
    details: `به‌روزرسانی فرمول امتیاز اولویت (${recalculated} لید بازمحاسبه شد)`,
    ip: getClientIp(req),
  });

  res.json({ ok: true, scoring_config: saved, recalculated, message: 'فرمول امتیازدهی ذخیره و لیدها بازمحاسبه شدند.' });
});

crmPhase2Router.post('/leads/import/preview', requirePermission('lead.import'), (req, res) => {
  const csv = String(req.body?.csv || '');
  if (!csv.trim()) {
    res.status(400).json({ error: 'محتوای CSV خالی است.' });
    return;
  }
  if (csv.length > 2 * 1024 * 1024) {
    res.status(413).json({ error: 'حجم فایل CSV نباید بیش از ۲ مگابایت باشد.' });
    return;
  }
  const preview = previewLeadsCsvImport(csv);
  res.json({ ok: true, ...preview });
});

crmPhase2Router.post('/leads/import/commit', requirePermission('lead.import'), (req: AuthedRequest, res) => {
  const csv = String(req.body?.csv || '');
  if (!csv.trim()) {
    res.status(400).json({ error: 'محتوای CSV خالی است.' });
    return;
  }
  if (csv.length > 2 * 1024 * 1024) {
    res.status(413).json({ error: 'حجم فایل CSV نباید بیش از ۲ مگابایت باشد.' });
    return;
  }

  const result = commitLeadsCsvImport(csv, {
    userId: req.user!.id,
    role: req.user!.role,
    name: req.user!.name,
    ip: getClientIp(req),
  });

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'leads_csv_imported',
    refType: 'lead',
    refId: 'csv_batch',
    details: `ایمپورت ${result.importedCount} لید از ${result.totalRows} ردیف (${result.rejectedRows.length} ردیف ردشده)`,
    ip: getClientIp(req),
  });

  res.status(201).json({
    ok: true,
    ...result,
    message: `${result.importedCount} لید با موفقیت وارد شد (${result.rejectedRows.length} ردیف رد شد).`,
  });
});

crmPhase2Router.get('/leads/export', requirePermission('lead.export'), (_req, res) => {
  const headers = [
    'UUID',
    'نام کسب‌وکار',
    'نوع',
    'نام مالک',
    'تلفن E.164',
    'دسته',
    'محله',
    'نشانی',
    'منبع',
    'امتیاز اولویت',
    'مرحله',
    'وضعیت',
    'دلیل از دست رفتن/مسدودی',
    'مسئول پیگیری',
    'تاریخ ایجاد UTC',
  ];

  const rows = db.prepare(`
    SELECT l.uuid, l.business_name, l.place_type, l.owner_name, l.phone_e164,
           l.category_slug, l.neighborhood_slug, l.address, l.source,
           l.priority_score, ps.title AS stage_title, l.status, l.lost_reason,
           u.name AS assignee_name, l.created_at
    FROM leads l
    LEFT JOIN pipeline_stages ps ON ps.id = l.stage_id
    LEFT JOIN users u ON u.id = l.assigned_to
    WHERE l.merged_into_lead_id IS NULL
    ORDER BY l.priority_score DESC, l.id DESC
  `).all() as Array<Record<string, unknown>>;

  const csvBody =
    '\uFEFF' +
    [
      headers.map(csvCell).join(','),
      ...rows.map((r) =>
        [
          r.uuid,
          r.business_name,
          r.place_type,
          r.owner_name,
          r.phone_e164,
          r.category_slug,
          r.neighborhood_slug,
          r.address,
          r.source,
          r.priority_score,
          r.stage_title || '',
          r.status,
          r.lost_reason || '',
          r.assignee_name || '',
          r.created_at,
        ]
          .map(csvCell)
          .join(',')
      ),
    ].join('\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="kojaqom-leads.csv"');
  res.send(csvBody);
});

const mergeLeadsSchema = z.object({
  source_lead_id: z.number().int().positive(),
  target_lead_id: z.number().int().positive(),
});

crmPhase2Router.post('/leads/merge', requirePermission('lead.merge'), (req: AuthedRequest, res) => {
  const parsed = mergeLeadsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'شناسه لید مبدأ و مقصد معتبر نیست.' });
    return;
  }

  const result = mergeDuplicateLeads({
    sourceLeadId: parsed.data.source_lead_id,
    targetLeadId: parsed.data.target_lead_id,
    actor: {
      userId: req.user!.id,
      role: req.user!.role,
      name: req.user!.name,
      ip: getClientIp(req),
    },
  });

  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  res.json({
    ok: true,
    merged_events_count: result.mergedEventsCount,
    message: `ادغام با حفظ کامل تاریخچه (${result.mergedEventsCount} رویداد) انجام شد.`,
  });
});

crmPhase2Router.get('/leads/:id', requirePermission('lead.read'), (req, res) => {
  const leadId = Number(req.params.id);
  const lead = db.prepare(`
    SELECT l.*,
           ps.code AS stage_code, ps.title AS stage_title, ps.kind AS stage_kind, ps.color AS stage_color,
           ps.allowed_next_codes_json,
           u.name AS assignee_name
    FROM leads l
    LEFT JOIN pipeline_stages ps ON ps.id = l.stage_id
    LEFT JOIN users u ON u.id = l.assigned_to
    WHERE l.id = ?
  `).get(leadId) as Record<string, unknown> | undefined;

  if (!lead) {
    res.status(404).json({ error: 'لید یافت نشد.' });
    return;
  }

  const events = db.prepare(`
    SELECT id, uuid, actor_user_id, actor_name, event_type, note, diff_json, created_at
    FROM lead_events
    WHERE lead_id = ?
    ORDER BY id DESC
    LIMIT 100
  `).all(leadId);

  const duplicates = findDuplicateLeads(
    {
      phone_e164: String(lead.phone_e164 || ''),
      business_name: String(lead.business_name || ''),
      address: String(lead.address || ''),
    },
    leadId
  );

  const { stages } = getDefaultPipelineWithStages();
  let allowedCodes: string[] = [];
  try {
    allowedCodes = JSON.parse(String(lead.allowed_next_codes_json || '[]'));
  } catch {
    allowedCodes = [];
  }
  const allowedNextStages = stages.filter((s) => allowedCodes.includes(s.code));

  const { breakdown } = calculateLeadPriorityScore(lead as unknown as LeadScoreInput);

  res.json({
    lead,
    score_breakdown: breakdown,
    events,
    duplicates,
    allowed_next_stages: allowedNextStages,
  });
});

const updateLeadSchema = z.object({
  business_name: z.string().trim().min(2).max(140).optional(),
  owner_name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(8).max(32).optional(),
  address: z.string().trim().max(300).optional(),
  description: z.string().trim().max(2500).optional(),
  website: z.string().trim().max(250).optional(),
  instagram: z.string().trim().max(80).optional(),
  eitaa: z.string().trim().max(80).optional(),
  telegram: z.string().trim().max(80).optional(),
  delivery_scope: z.string().trim().max(60).optional(),
  category_slug: z.string().trim().max(80).optional(),
  neighborhood_slug: z.string().trim().max(80).optional(),
  assigned_to: z.number().int().positive().nullable().optional(),
});

crmPhase2Router.patch('/leads/:id', requirePermission('lead.update'), (req: AuthedRequest, res) => {
  const leadId = Number(req.params.id);
  const parsed = updateLeadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات ویرایش لید نامعتبر است.' });
    return;
  }

  const existing = db.prepare('SELECT * FROM leads WHERE id = ?').get(leadId) as Record<string, unknown> | undefined;
  if (!existing || existing.merged_into_lead_id) {
    res.status(404).json({ error: 'لید یافت نشد.' });
    return;
  }

  const nextPhone = parsed.data.phone !== undefined ? normalizeIranPhoneE164(parsed.data.phone) : String(existing.phone_e164 || existing.phone || '');
  if (parsed.data.phone !== undefined && !nextPhone) {
    res.status(400).json({ error: 'فرمت شماره تماس ایرانی معتبر نیست.' });
    return;
  }

  const nextCatSlug = parsed.data.category_slug !== undefined ? parsed.data.category_slug : String(existing.category_slug || '');
  const nextHoodSlug = parsed.data.neighborhood_slug !== undefined ? parsed.data.neighborhood_slug : String(existing.neighborhood_slug || '');
  const cat = nextCatSlug ? (db.prepare('SELECT id FROM categories WHERE slug = ?').get(nextCatSlug) as { id: number } | undefined) : undefined;
  const hood = nextHoodSlug ? (db.prepare('SELECT id FROM neighborhoods WHERE slug = ?').get(nextHoodSlug) as { id: number } | undefined) : undefined;

  const updatedFields = {
    business_name: parsed.data.business_name ?? String(existing.business_name),
    owner_name: parsed.data.owner_name ?? String(existing.owner_name),
    phone: nextPhone,
    phone_e164: nextPhone,
    address: parsed.data.address ?? String(existing.address || ''),
    description: parsed.data.description ?? String(existing.description || ''),
    website: parsed.data.website !== undefined ? sanitizeExternalUrl(parsed.data.website) : String(existing.website || ''),
    instagram: parsed.data.instagram !== undefined ? parsed.data.instagram.replace(/^@/, '') : String(existing.instagram || ''),
    eitaa: parsed.data.eitaa !== undefined ? parsed.data.eitaa.replace(/^@/, '') : String(existing.eitaa || ''),
    telegram: parsed.data.telegram !== undefined ? parsed.data.telegram.replace(/^@/, '') : String(existing.telegram || ''),
    delivery_scope: parsed.data.delivery_scope ?? String(existing.delivery_scope || ''),
    category_slug: nextCatSlug,
    category_id: cat?.id ?? (existing.category_id as number | null),
    neighborhood_slug: nextHoodSlug,
    neighborhood_id: hood?.id ?? (existing.neighborhood_id as number | null),
    assigned_to: parsed.data.assigned_to !== undefined ? parsed.data.assigned_to : (existing.assigned_to as number | null),
  };

  const { score } = calculateLeadPriorityScore({
    ...updatedFields,
    lat: Number(existing.lat || 0),
    lng: Number(existing.lng || 0),
    source: String(existing.source || 'form'),
    requested_plan: String(existing.requested_plan || ''),
  });

  const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const diff: Record<string, { before: unknown; after: unknown }> = {};
  for (const [k, v] of Object.entries(updatedFields)) {
    if (existing[k] !== v) {
      diff[k] = { before: existing[k], after: v };
    }
  }

  db.transaction(() => {
    db.prepare(`
      UPDATE leads
      SET business_name = ?, owner_name = ?, phone = ?, phone_e164 = ?,
          address = ?, description = ?, website = ?, instagram = ?, eitaa = ?, telegram = ?,
          delivery_scope = ?, category_slug = ?, category_id = ?, neighborhood_slug = ?, neighborhood_id = ?,
          assigned_to = ?, priority_score = ?, updated_at = ?
      WHERE id = ?
    `).run(
      updatedFields.business_name,
      updatedFields.owner_name,
      updatedFields.phone,
      updatedFields.phone_e164,
      updatedFields.address,
      updatedFields.description,
      updatedFields.website,
      updatedFields.instagram,
      updatedFields.eitaa,
      updatedFields.telegram,
      updatedFields.delivery_scope,
      updatedFields.category_slug,
      updatedFields.category_id,
      updatedFields.neighborhood_slug,
      updatedFields.neighborhood_id,
      updatedFields.assigned_to,
      score,
      nowUtc,
      leadId
    );

    if (Object.keys(diff).length > 0) {
      const isOnlyAssignment = Object.keys(diff).length === 1 && 'assigned_to' in diff;
      addLeadEvent({
        leadId,
        actorUserId: req.user!.id,
        actorName: req.user!.name,
        eventType: isOnlyAssignment ? 'assigned' : 'updated',
        note: isOnlyAssignment ? 'تغییر مسئول پیگیری لید' : 'به‌روزرسانی مشخصات لید',
        diff,
      });
    }
  })();

  res.json({ ok: true, priority_score: score, message: 'اطلاعات لید ذخیره شد.' });
});

const stageMoveSchema = z.object({
  target_stage_id: z.number().int().positive(),
  reason: z.string().trim().max(400).optional(),
});

crmPhase2Router.post('/leads/:id/stage', requirePermission('lead.update'), (req: AuthedRequest, res) => {
  const leadId = Number(req.params.id);
  const parsed = stageMoveSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'شناسه مرحله مقصد الزامی است.' });
    return;
  }

  const result = transitionLeadStage({
    leadId,
    targetStageId: parsed.data.target_stage_id,
    reason: parsed.data.reason,
    actor: {
      userId: req.user!.id,
      role: req.user!.role,
      name: req.user!.name,
      ip: getClientIp(req),
    },
  });

  if (!result.ok) {
    res.status(result.status).json({ error: result.error, code: result.code });
    return;
  }

  res.json({
    ok: true,
    lead_status: result.lead_status,
    stage_title: result.stage_title,
    message: `لید به مرحله «${result.stage_title}» منتقل شد.`,
  });
});

const addLeadEventSchema = z.object({
  event_type: z.enum(['note', 'call', 'sms']),
  note: z.string().trim().min(2, 'متن یادداشت یا گزارش تماس الزامی است.').max(1500),
});

crmPhase2Router.post('/leads/:id/events', requirePermission('lead.update'), (req: AuthedRequest, res) => {
  const leadId = Number(req.params.id);
  const parsed = addLeadEventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات رویداد نامعتبر است.' });
    return;
  }

  const exists = db.prepare('SELECT id FROM leads WHERE id = ? AND merged_into_lead_id IS NULL').get(leadId);
  if (!exists) {
    res.status(404).json({ error: 'لید یافت نشد.' });
    return;
  }

  const eventId = addLeadEvent({
    leadId,
    actorUserId: req.user!.id,
    actorName: req.user!.name,
    eventType: parsed.data.event_type,
    note: parsed.data.note,
  });

  db.prepare(`UPDATE leads SET updated_at = datetime('now') WHERE id = ?`).run(leadId);
  res.status(201).json({ ok: true, id: eventId, message: 'رویداد در تاریخچه لید ثبت شد.' });
});

crmPhase2Router.post('/leads/:id/convert', requirePermission('owner.manage'), (req: AuthedRequest, res) => {
  const leadId = Number(req.params.id);
  const result = convertLeadToOwnerAndPlace(leadId, {
    userId: req.user!.id,
    role: req.user!.role,
    name: req.user!.name,
    ip: getClientIp(req),
  });

  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  res.json({
    ok: true,
    owner_id: result.ownerId,
    place_id: result.placeId,
    slug: result.slug,
    message: 'لید با موفقیت به مالک و مکان منتشرشده تبدیل گردید.',
  });
});

// Keep legacy alias working seamlessly via the new atomic conversion engine
crmPhase2Router.post('/leads/:id/approve', requirePermission('owner.manage'), (req: AuthedRequest, res) => {
  const leadId = Number(req.params.id);
  const result = convertLeadToOwnerAndPlace(leadId, {
    userId: req.user!.id,
    role: req.user!.role,
    name: req.user!.name,
    ip: getClientIp(req),
  });

  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  res.json({
    ok: true,
    owner_id: result.ownerId,
    place_id: result.placeId,
    slug: result.slug,
    message: 'درخواست تأیید و صفحه کسب‌وکار منتشر شد.',
  });
});

// ============================================================================
// BRANCHES MODERATION (Every create/edit starts as pending until approved)
// ============================================================================

crmPhase2Router.get('/branches', requirePermission('branch.approve'), (req, res) => {
  const status = String(req.query.status || 'all').trim();
  const whereSql = ['pending', 'approved', 'rejected'].includes(status) ? 'WHERE b.status = ?' : '';
  const params = ['pending', 'approved', 'rejected'].includes(status) ? [status] : [];

  const items = db.prepare(`
    SELECT b.*,
           p.title AS place_title, p.slug AS place_slug,
           o.name AS owner_name, o.brand_name AS owner_brand,
           u.name AS reviewer_name
    FROM branches b
    LEFT JOIN places p ON p.id = b.place_id
    LEFT JOIN owners o ON o.id = b.owner_id
    LEFT JOIN users u ON u.id = b.reviewed_by
    ${whereSql}
    ORDER BY CASE b.status WHEN 'pending' THEN 0 WHEN 'rejected' THEN 1 ELSE 2 END, b.id DESC
  `).all(...params);

  const counts = db.prepare(`
    SELECT status, COUNT(*) AS cnt FROM branches GROUP BY status
  `).all() as Array<{ status: string; cnt: number }>;

  res.json({ items, counts });
});

const branchDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  reject_reason: z.string().trim().max(400).optional(),
});

crmPhase2Router.patch('/branches/:id/decision', requirePermission('branch.approve'), (req: AuthedRequest, res) => {
  const branchId = Number(req.params.id);
  const parsed = branchDecisionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'تصمیم بررسی شعبه نامعتبر است.' });
    return;
  }

  const branch = db.prepare('SELECT id, uuid, title, status, place_id, owner_id FROM branches WHERE id = ?').get(branchId) as
    | { id: number; uuid: string; title: string; status: string; place_id: number | null; owner_id: number }
    | undefined;
  if (!branch) {
    res.status(404).json({ error: 'شعبه یافت نشد.' });
    return;
  }

  const rejectReason = parsed.data.decision === 'rejected' ? String(parsed.data.reject_reason || '').trim() : '';
  if (parsed.data.decision === 'rejected' && rejectReason.length < 3) {
    res.status(400).json({ error: 'برای رد شعبه، وارد کردن دلیل (حداقل ۳ کاراکتر) الزامی است.' });
    return;
  }

  const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19);
  db.prepare(`
    UPDATE branches
    SET status = ?, reviewed_by = ?, reviewed_at = ?, reject_reason = ?, updated_at = ?
    WHERE id = ?
  `).run(parsed.data.decision, req.user!.id, nowUtc, rejectReason, nowUtc, branchId);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: parsed.data.decision === 'approved' ? 'branch_approved' : 'branch_rejected',
    refType: 'branch',
    refId: branch.uuid || branchId,
    details: `${branch.title}${rejectReason ? ` — دلیل رد: ${rejectReason}` : ''}`,
    diff: { before: branch.status, after: parsed.data.decision, reject_reason: rejectReason || null },
    ip: getClientIp(req),
  });

  res.json({
    ok: true,
    status: parsed.data.decision,
    message: parsed.data.decision === 'approved' ? 'شعبه تأیید و در صفحه عمومی منتشر شد.' : 'شعبه رد شد و دلیل به مالک اعلام گردید.',
  });
});

// ============================================================================
// OWNERSHIP CLAIMS (Structured Claim Approval -> Atomic Owner Link)
// ============================================================================

crmPhase2Router.get('/claims', requirePermission('claim.manage'), (req, res) => {
  const status = String(req.query.status || 'all').trim();
  const whereSql = ['pending', 'approved', 'rejected'].includes(status) ? 'WHERE c.status = ?' : '';
  const params = ['pending', 'approved', 'rejected'].includes(status) ? [status] : [];

  const items = db.prepare(`
    SELECT c.*,
           p.title AS place_title, p.slug AS place_slug, p.owner_id AS current_place_owner_id,
           u.name AS reviewer_name
    FROM ownership_claims c
    INNER JOIN places p ON p.id = c.place_id
    LEFT JOIN users u ON u.id = c.reviewed_by
    ${whereSql}
    ORDER BY CASE c.status WHEN 'pending' THEN 0 ELSE 1 END, c.id DESC
  `).all(...params);

  res.json({ items });
});

const claimDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  decision_note: z.string().trim().max(500).optional(),
});

crmPhase2Router.patch('/claims/:id/decision', requirePermission('claim.manage'), (req: AuthedRequest, res) => {
  const claimId = Number(req.params.id);
  const parsed = claimDecisionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'تصمیم ادعای مالکیت نامعتبر است.' });
    return;
  }

  const claim = db.prepare(`
    SELECT c.*, p.title AS place_title, p.owner_id AS place_owner_id
    FROM ownership_claims c
    INNER JOIN places p ON p.id = c.place_id
    WHERE c.id = ?
  `).get(claimId) as
    | {
        id: number;
        uuid: string;
        place_id: number;
        claimant_user_id: number | null;
        claimant_name: string;
        claimant_phone_e164: string;
        status: string;
        ticket_id: number | null;
        place_title: string;
        place_owner_id: number | null;
      }
    | undefined;

  if (!claim) {
    res.status(404).json({ error: 'درخواست ادعای مالکیت یافت نشد.' });
    return;
  }
  if (claim.status !== 'pending') {
    res.status(409).json({ error: 'این ادعای مالکیت قبلاً تعیین تکلیف شده است.' });
    return;
  }

  const decisionNote = String(parsed.data.decision_note || '').trim();
  if (parsed.data.decision === 'rejected' && decisionNote.length < 3) {
    res.status(400).json({ error: 'برای رد ادعای مالکیت، ثبت توضیح (حداقل ۳ کاراکتر) الزامی است.' });
    return;
  }

  const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19);

  if (parsed.data.decision === 'approved') {
    if (claim.place_owner_id) {
      res.status(409).json({ error: 'این مکان در حال حاضر مالک فعال دارد.' });
      return;
    }

    const assignedOwnerId = db.transaction(() => {
      // Reuse existing owner if matching claimant_user_id or claimant_phone_e164
      let owner = claim.claimant_user_id
        ? (db.prepare('SELECT id FROM owners WHERE user_id = ? LIMIT 1').get(claim.claimant_user_id) as { id: number } | undefined)
        : undefined;

      if (!owner && claim.claimant_phone_e164) {
        owner = db.prepare('SELECT id FROM owners WHERE phone = ? LIMIT 1').get(claim.claimant_phone_e164) as
          | { id: number }
          | undefined;
      }

      let ownerId: number;
      if (owner) {
        ownerId = owner.id;
      } else {
        const info = db.prepare(`
          INSERT INTO owners (uuid, user_id, name, brand_name, phone, email, verified, portal_active, is_blocked, status)
          VALUES (?, ?, ?, ?, ?, '', 1, 1, 0, 'active')
        `).run(crypto.randomUUID(), claim.claimant_user_id, claim.claimant_name, claim.place_title, claim.claimant_phone_e164);
        ownerId = Number(info.lastInsertRowid);
      }

      if (claim.claimant_user_id) {
        db.prepare(`UPDATE users SET role = CASE WHEN role = 'citizen' THEN 'owner' ELSE role END WHERE id = ?`).run(
          claim.claimant_user_id
        );
      }

      db.prepare(`UPDATE places SET owner_id = ?, updated_at = ? WHERE id = ?`).run(ownerId, nowUtc, claim.place_id);
      db.prepare(`
        UPDATE ownership_claims
        SET status = 'approved', decision_note = ?, reviewed_by = ?, reviewed_at = ?
        WHERE id = ?
      `).run(decisionNote || 'تأیید و اتصال مالکیت مکان', req.user!.id, nowUtc, claimId);

      if (claim.ticket_id) {
        db.prepare(`UPDATE tickets SET owner_id = ?, status = 'closed', updated_at = ? WHERE id = ?`).run(
          ownerId,
          nowUtc,
          claim.ticket_id
        );
      }

      return ownerId;
    })();

    logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorName: req.user!.name,
      action: 'ownership_claim_approved',
      refType: 'claim',
      refId: claim.uuid,
      details: `تأیید مالکیت «${claim.place_title}» برای ${claim.claimant_name} (مالک #${assignedOwnerId})`,
      diff: { place_id: claim.place_id, owner_id: assignedOwnerId },
      ip: getClientIp(req),
    });

    res.json({ ok: true, owner_id: assignedOwnerId, message: 'ادعای مالکیت تأیید و مکان به مالک متصل شد.' });
    return;
  }

  // Rejected
  db.transaction(() => {
    db.prepare(`
      UPDATE ownership_claims
      SET status = 'rejected', decision_note = ?, reviewed_by = ?, reviewed_at = ?
      WHERE id = ?
    `).run(decisionNote, req.user!.id, nowUtc, claimId);

    if (claim.ticket_id) {
      db.prepare(`UPDATE tickets SET status = 'closed', updated_at = ? WHERE id = ?`).run(nowUtc, claim.ticket_id);
    }
  })();

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'ownership_claim_rejected',
    refType: 'claim',
    refId: claim.uuid,
    details: `رد ادعای مالکیت «${claim.place_title}» — ${decisionNote}`,
    ip: getClientIp(req),
  });

  res.json({ ok: true, message: 'ادعای مالکیت رد شد.' });
});

// ============================================================================
// BLOCKED BUSINESSES REGISTRY
// ============================================================================

crmPhase2Router.get('/blocked-businesses', requirePermission('owner.read'), (_req, res) => {
  const items = db.prepare(`
    SELECT bb.*,
           o.brand_name AS owner_brand,
           p.title AS place_title,
           u.name AS blocked_by_name
    FROM blocked_businesses bb
    LEFT JOIN owners o ON o.id = bb.owner_id
    LEFT JOIN places p ON p.id = bb.place_id
    LEFT JOIN users u ON u.id = bb.blocked_by
    ORDER BY bb.is_active DESC, bb.id DESC
    LIMIT 200
  `).all();
  res.json({ items });
});

const createBlockedSchema = z.object({
  business_name: z.string().trim().min(2).max(140),
  phone: z.string().trim().max(32).optional(),
  owner_id: z.number().int().positive().nullable().optional(),
  place_id: z.number().int().positive().nullable().optional(),
  reason: z.string().trim().min(3, 'ثبت دلیل مسدودسازی الزامی است.').max(600),
});

crmPhase2Router.post('/blocked-businesses', requirePermission('owner.block'), (req: AuthedRequest, res) => {
  const parsed = createBlockedSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات مسدودسازی نامعتبر است.' });
    return;
  }

  const phoneE164 = parsed.data.phone ? normalizeIranPhoneE164(parsed.data.phone) : '';
  const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const uuid = crypto.randomUUID();

  const id = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO blocked_businesses (uuid, owner_id, place_id, business_name, phone_e164, reason, is_active, blocked_by, blocked_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      uuid,
      parsed.data.owner_id ?? null,
      parsed.data.place_id ?? null,
      parsed.data.business_name,
      phoneE164,
      parsed.data.reason,
      req.user!.id,
      nowUtc
    );

    if (parsed.data.owner_id) {
      db.prepare(`
        UPDATE owners
        SET is_blocked = 1, status = 'blocked', block_note = ?, blocked_at = ?, blocked_by = ?
        WHERE id = ?
      `).run(parsed.data.reason, nowUtc, req.user!.id, parsed.data.owner_id);
    }

    if (parsed.data.place_id) {
      db.prepare(`
        UPDATE places
        SET visibility_status = 'page_blocked', is_visible = 0, publish_status = 'blocked', visibility_notice = ?, updated_at = ?
        WHERE id = ?
      `).run(parsed.data.reason, nowUtc, parsed.data.place_id);
    }

    return Number(info.lastInsertRowid);
  })();

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'blocked_business_created',
    refType: 'blocked_business',
    refId: uuid,
    details: `${parsed.data.business_name} — ${parsed.data.reason}`,
    ip: getClientIp(req),
  });

  res.status(201).json({ ok: true, id, uuid, message: 'کسب‌وکار در فهرست مسدودشده‌ها ثبت شد.' });
});

crmPhase2Router.patch('/blocked-businesses/:id/unblock', requirePermission('owner.block'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM blocked_businesses WHERE id = ?').get(id) as
    | { id: number; uuid: string; owner_id: number | null; place_id: number | null; business_name: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'رکورد مسدودی یافت نشد.' });
    return;
  }

  db.transaction(() => {
    db.prepare('UPDATE blocked_businesses SET is_active = 0 WHERE id = ?').run(id);
    if (row.owner_id) {
      db.prepare(`UPDATE owners SET is_blocked = 0, status = 'active', blocked_at = NULL, blocked_by = NULL WHERE id = ?`).run(
        row.owner_id
      );
    }
    if (row.place_id) {
      db.prepare(`UPDATE places SET visibility_status = 'public', is_visible = 1, publish_status = 'published', updated_at = datetime('now') WHERE id = ?`).run(
        row.place_id
      );
    }
  })();

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'blocked_business_unblocked',
    refType: 'blocked_business',
    refId: row.uuid,
    details: `رفع مسدودی ${row.business_name}`,
    ip: getClientIp(req),
  });

  res.json({ ok: true, message: 'مسدودی کسب‌وکار با موفقیت برطرف شد.' });
});
