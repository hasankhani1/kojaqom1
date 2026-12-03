import crypto from 'node:crypto';
import { emitCrmEvent } from './automation.ts';
import { maskPhonesInObject, maskPhonesInText, normalizeIranMobileE164, toAsciiDigits } from './crypto.ts';
import { db, getSetting, logAudit, setSetting } from './db.ts';
import { sanitizeExternalUrl } from './middleware.ts';

// ============================================================================
// Iranian Phone Normalization (E.164: mobile +989xxxxxxxxx OR landline +98...)
// ============================================================================

export function normalizeIranPhoneE164(raw: string): string {
  const mobile = normalizeIranMobileE164(raw);
  if (mobile) return mobile;

  let s = toAsciiDigits(String(raw || '').trim()).replace(/[^\d+]/g, '');
  if (s.startsWith('0098')) s = `+98${s.slice(4)}`;
  else if (s.startsWith('98') && s.length >= 11 && s.length <= 12) s = `+${s}`;
  else if (s.startsWith('0') && s.length === 11 && /^0[1-8]\d{9}$/.test(s)) s = `+98${s.slice(1)}`;
  else if (/^[1-8]\d{9}$/.test(s)) s = `+98${s}`;

  return /^\+98[1-9]\d{9}$/.test(s) ? s : '';
}

export function normalizePersianComparable(raw?: string | null): string {
  return toAsciiDigits(String(raw || ''))
    .replaceAll('ي', 'ی')
    .replaceAll('ك', 'ک')
    .replaceAll('\u200c', ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase();
}

// ============================================================================
// Transparent & Configurable Priority Scoring Formula
// ============================================================================

export interface LeadScoringConfig {
  completeness: {
    phone: number;
    address: number;
    description: number;
    digital_channel: number;
    coordinates: number;
  };
  source_weights: {
    referral: number;
    form: number;
    manual: number;
    import: number;
  };
  high_value_categories: Record<string, number>;
  high_value_neighborhoods: Record<string, number>;
}

export const DEFAULT_LEAD_SCORING_CONFIG: LeadScoringConfig = {
  completeness: {
    phone: 15,
    address: 10,
    description: 10,
    digital_channel: 10,
    coordinates: 5,
  },
  source_weights: {
    referral: 25,
    form: 20,
    manual: 15,
    import: 10,
  },
  high_value_categories: {
    'cafe-restaurant': 15,
    'medical-beauty': 15,
    'shopping-fashion': 10,
    'home-services': 10,
  },
  high_value_neighborhoods: {
    safaeieh: 15,
    salarieh: 15,
    'bolvar-amin': 10,
    zanbilabad: 10,
  },
};

export function getLeadScoringConfig(): LeadScoringConfig {
  const saved = getSetting<Partial<LeadScoringConfig>>('lead_scoring_config', {});
  return {
    completeness: { ...DEFAULT_LEAD_SCORING_CONFIG.completeness, ...(saved.completeness || {}) },
    source_weights: { ...DEFAULT_LEAD_SCORING_CONFIG.source_weights, ...(saved.source_weights || {}) },
    high_value_categories: {
      ...DEFAULT_LEAD_SCORING_CONFIG.high_value_categories,
      ...(saved.high_value_categories || {}),
    },
    high_value_neighborhoods: {
      ...DEFAULT_LEAD_SCORING_CONFIG.high_value_neighborhoods,
      ...(saved.high_value_neighborhoods || {}),
    },
  };
}

export function saveLeadScoringConfig(cfg: LeadScoringConfig): LeadScoringConfig {
  setSetting('lead_scoring_config', cfg);
  return getLeadScoringConfig();
}

export interface LeadScoreInput {
  phone_e164?: string | null;
  address?: string | null;
  description?: string | null;
  website?: string | null;
  instagram?: string | null;
  eitaa?: string | null;
  telegram?: string | null;
  lat?: number | null;
  lng?: number | null;
  source?: string | null;
  category_slug?: string | null;
  neighborhood_slug?: string | null;
  requested_plan?: string | null;
}

export function calculateLeadPriorityScore(
  input: LeadScoreInput,
  cfg: LeadScoringConfig = getLeadScoringConfig()
): { score: number; breakdown: Array<{ key: string; label: string; points: number }> } {
  const breakdown: Array<{ key: string; label: string; points: number }> = [];

  if (input.phone_e164) {
    breakdown.push({ key: 'phone', label: 'شماره تماس معتبر E.164', points: cfg.completeness.phone });
  }
  if (input.address && input.address.trim().length >= 5) {
    breakdown.push({ key: 'address', label: 'نشانی کامل', points: cfg.completeness.address });
  }
  if (input.description && input.description.trim().length >= 20) {
    breakdown.push({ key: 'description', label: 'توضیحات کافی', points: cfg.completeness.description });
  }
  if (input.website || input.instagram || input.eitaa || input.telegram) {
    breakdown.push({ key: 'digital', label: 'وب‌سایت یا شبکه اجتماعی', points: cfg.completeness.digital_channel });
  }
  if (
    typeof input.lat === 'number' &&
    typeof input.lng === 'number' &&
    (Math.abs(input.lat - 34.6416) > 0.0005 || Math.abs(input.lng - 50.8789) > 0.0005)
  ) {
    breakdown.push({ key: 'coords', label: 'مختصات دقیق نقشه', points: cfg.completeness.coordinates });
  }

  const src = (input.source || 'form') as keyof LeadScoringConfig['source_weights'];
  const srcPts = cfg.source_weights[src] ?? cfg.source_weights.form;
  breakdown.push({ key: 'source', label: `منبع جذب (${src})`, points: srcPts });

  const catBonus = input.category_slug ? cfg.high_value_categories[input.category_slug] || 0 : 0;
  if (catBonus > 0) {
    breakdown.push({ key: 'category', label: `دسته پرتقاضا (${input.category_slug})`, points: catBonus });
  }

  const hoodBonus = input.neighborhood_slug ? cfg.high_value_neighborhoods[input.neighborhood_slug] || 0 : 0;
  if (hoodBonus > 0) {
    breakdown.push({ key: 'neighborhood', label: `محله کلیدی (${input.neighborhood_slug})`, points: hoodBonus });
  }

  if (input.requested_plan === 'vip') {
    breakdown.push({ key: 'plan', label: 'درخواست پلن VIP', points: 15 });
  } else if (input.requested_plan === 'featured') {
    breakdown.push({ key: 'plan', label: 'درخواست پلن برگزیده', points: 10 });
  }

  const total = Math.min(100, breakdown.reduce((sum, item) => sum + item.points, 0));
  return { score: total, breakdown };
}

// ============================================================================
// Pipeline Stages & Strict Transition Engine
// ============================================================================

export interface PipelineStageRow {
  id: number;
  uuid: string;
  pipeline_id: number;
  code: string;
  title: string;
  sort_order: number;
  kind: 'open' | 'won' | 'lost' | 'blocked';
  requires_reason: number;
  allowed_next_codes_json: string;
  color: string;
}

export function getDefaultPipelineWithStages(): {
  pipeline: { id: number; uuid: string; code: string; title: string };
  stages: Array<PipelineStageRow & { allowed_next_codes: string[] }>;
} {
  const pipeline = db
    .prepare(`SELECT id, uuid, code, title FROM pipelines WHERE is_default = 1 ORDER BY id ASC LIMIT 1`)
    .get() as { id: number; uuid: string; code: string; title: string };

  const stagesRaw = db
    .prepare(`SELECT * FROM pipeline_stages WHERE pipeline_id = ? ORDER BY sort_order ASC, id ASC`)
    .all(pipeline.id) as PipelineStageRow[];

  const stages = stagesRaw.map((s) => {
    let allowed: string[] = [];
    try {
      allowed = JSON.parse(s.allowed_next_codes_json);
    } catch {
      allowed = [];
    }
    return { ...s, allowed_next_codes: allowed };
  });

  return { pipeline, stages };
}

export function addLeadEvent(params: {
  leadId: number;
  actorUserId?: number | null;
  actorName?: string;
  eventType: string;
  note?: string;
  diff?: unknown;
}): number {
  const info = db.prepare(`
    INSERT INTO lead_events (uuid, lead_id, actor_user_id, actor_name, event_type, note, diff_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    params.leadId,
    params.actorUserId ?? null,
    maskPhonesInText(params.actorName || 'سیستم'),
    params.eventType,
    maskPhonesInText(params.note || ''),
    params.diff !== undefined ? JSON.stringify(maskPhonesInObject(params.diff)) : null,
    new Date().toISOString().replace('T', ' ').slice(0, 19)
  );
  return Number(info.lastInsertRowid);
}

// ============================================================================
// Duplicate Detection (Phone E.164 OR Normalized Business Name + Address)
// ============================================================================

export interface DuplicateMatch {
  id: number;
  uuid: string;
  business_name: string;
  owner_name: string;
  phone_e164: string;
  address: string;
  status: string;
  match_reason: 'phone' | 'name_and_address';
}

export function findDuplicateLeads(
  candidate: { phone_e164?: string; business_name?: string; address?: string },
  excludeLeadId?: number
): DuplicateMatch[] {
  const matches = new Map<number, DuplicateMatch>();

  if (candidate.phone_e164) {
    const byPhone = db.prepare(`
      SELECT id, uuid, business_name, owner_name, phone_e164, address, status
      FROM leads
      WHERE phone_e164 = ? AND merged_into_lead_id IS NULL AND (? IS NULL OR id != ?)
    `).all(candidate.phone_e164, excludeLeadId ?? null, excludeLeadId ?? null) as Array<{
      id: number;
      uuid: string;
      business_name: string;
      owner_name: string;
      phone_e164: string;
      address: string;
      status: string;
    }>;

    for (const r of byPhone) {
      matches.set(r.id, { ...r, match_reason: 'phone' });
    }
  }

  const normName = normalizePersianComparable(candidate.business_name);
  const normAddr = normalizePersianComparable(candidate.address);
  if (normName.length >= 2 && normAddr.length >= 4) {
    const allOpen = db.prepare(`
      SELECT id, uuid, business_name, owner_name, phone_e164, address, status
      FROM leads
      WHERE merged_into_lead_id IS NULL AND (? IS NULL OR id != ?)
      ORDER BY id DESC LIMIT 1000
    `).all(excludeLeadId ?? null, excludeLeadId ?? null) as Array<{
      id: number;
      uuid: string;
      business_name: string;
      owner_name: string;
      phone_e164: string;
      address: string;
      status: string;
    }>;

    for (const r of allOpen) {
      if (matches.has(r.id)) continue;
      if (
        normalizePersianComparable(r.business_name) === normName &&
        normalizePersianComparable(r.address) === normAddr
      ) {
        matches.set(r.id, { ...r, match_reason: 'name_and_address' });
      }
    }
  }

  return Array.from(matches.values());
}

// ============================================================================
// Create Lead (Normalized E.164, UUID, Scoring, Initial Stage + Event)
// ============================================================================

export interface CreateLeadPayload {
  business_name: string;
  place_type?: string;
  category_slug?: string;
  category_id?: number | null;
  neighborhood_slug?: string;
  neighborhood_id?: number | null;
  owner_name: string;
  phone: string;
  address?: string;
  description?: string;
  website?: string;
  instagram?: string;
  eitaa?: string;
  telegram?: string;
  delivery_scope?: string;
  has_physical_address?: boolean | number;
  lat?: number;
  lng?: number;
  requested_plan?: string;
  source?: 'form' | 'manual' | 'import' | 'referral';
  assigned_to?: number | null;
}

export function createLeadRecord(
  input: CreateLeadPayload,
  actor: { userId?: number | null; role?: string; name?: string; ip?: string }
): { id: number; uuid: string; phone_e164: string; priority_score: number; duplicates: DuplicateMatch[] } {
  const phoneE164 = normalizeIranPhoneE164(input.phone);
  if (!phoneE164) {
    throw new Error('شماره تماس معتبر ایران (موبایل یا تلفن ثابت با کد شهر) الزامی است.');
  }

  let catId = input.category_id ?? null;
  let catSlug = (input.category_slug || '').trim();
  if (!catId && catSlug) {
    const c = db.prepare('SELECT id FROM categories WHERE slug = ?').get(catSlug) as { id: number } | undefined;
    catId = c?.id ?? null;
  } else if (catId && !catSlug) {
    const c = db.prepare('SELECT slug FROM categories WHERE id = ?').get(catId) as { slug: string } | undefined;
    catSlug = c?.slug || '';
  }

  let hoodId = input.neighborhood_id ?? null;
  let hoodSlug = (input.neighborhood_slug || '').trim();
  if (!hoodId && hoodSlug) {
    const n = db.prepare('SELECT id FROM neighborhoods WHERE slug = ?').get(hoodSlug) as { id: number } | undefined;
    hoodId = n?.id ?? null;
  } else if (hoodId && !hoodSlug) {
    const n = db.prepare('SELECT slug FROM neighborhoods WHERE id = ?').get(hoodId) as { slug: string } | undefined;
    hoodSlug = n?.slug || '';
  }

  const placeType = ['business', 'online_business', 'landmark', 'service'].includes(input.place_type || '')
    ? input.place_type!
    : 'business';
  const source = ['form', 'manual', 'import', 'referral'].includes(input.source || '')
    ? (input.source as 'form' | 'manual' | 'import' | 'referral')
    : 'form';

  const lat = Number.isFinite(Number(input.lat)) && Number(input.lat) !== 0 ? Number(input.lat) : 34.6416;
  const lng = Number.isFinite(Number(input.lng)) && Number(input.lng) !== 0 ? Number(input.lng) : 50.8789;
  const website = sanitizeExternalUrl(input.website);
  const instagram = String(input.instagram || '').trim().replace(/^@/, '');
  const eitaa = String(input.eitaa || '').trim().replace(/^@/, '');
  const telegram = String(input.telegram || '').trim().replace(/^@/, '');
  const hasPhysical = placeType === 'online_business' ? (input.has_physical_address ? 1 : 0) : 1;

  const { score } = calculateLeadPriorityScore({
    phone_e164: phoneE164,
    address: input.address,
    description: input.description,
    website,
    instagram,
    eitaa,
    telegram,
    lat,
    lng,
    source,
    category_slug: catSlug,
    neighborhood_slug: hoodSlug,
    requested_plan: input.requested_plan,
  });

  const { stages } = getDefaultPipelineWithStages();
  const initialStage = stages.find((s) => s.code === 'new') || stages[0];
  const duplicates = findDuplicateLeads({
    phone_e164: phoneE164,
    business_name: input.business_name,
    address: input.address,
  });

  const uuid = crypto.randomUUID();
  const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19);

  const leadId = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO leads (
        uuid, business_name, place_type, category_id, category_slug, neighborhood_id, neighborhood_slug,
        owner_name, phone, phone_e164, address, description, website, instagram, eitaa, telegram,
        delivery_scope, has_physical_address, lat, lng, requested_plan, source, priority_score,
        stage_id, status, assigned_to, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?)
    `).run(
      uuid,
      input.business_name.trim(),
      placeType,
      catId,
      catSlug,
      hoodId,
      hoodSlug,
      input.owner_name.trim(),
      phoneE164,
      phoneE164,
      String(input.address || '').trim(),
      String(input.description || '').trim(),
      website,
      instagram,
      eitaa,
      telegram,
      String(input.delivery_scope || '').trim(),
      hasPhysical,
      lat,
      lng,
      ['featured', 'vip'].includes(input.requested_plan || '') ? input.requested_plan : '',
      source,
      score,
      initialStage?.id ?? null,
      input.assigned_to ?? null,
      nowUtc,
      nowUtc
    );
    const id = Number(info.lastInsertRowid);

    addLeadEvent({
      leadId: id,
      actorUserId: actor.userId,
      actorName: actor.name || input.owner_name,
      eventType: 'created',
      note: `ثبت لید جدید از منبع ${source} با امتیاز اولویت ${score}`,
      diff: { source, stage: initialStage?.code || 'new', priority_score: score, duplicates_detected: duplicates.length },
    });

    return id;
  })();

  logAudit({
    actorUserId: actor.userId,
    actorRole: actor.role || 'public',
    actorName: actor.name || input.owner_name,
    action: 'lead_created',
    refType: 'lead',
    refId: uuid,
    details: `${input.business_name.trim()} (${source})`,
    ip: actor.ip,
  });

  try {
    emitCrmEvent({
      eventType: 'lead.created',
      entityType: 'lead',
      entityId: leadId,
      recipientPhone: phoneE164,
      assignedToUserId: input.assigned_to ?? null,
      payload: {
        lead_id: leadId,
        lead_uuid: uuid,
        business_name: input.business_name.trim(),
        owner_name: input.owner_name.trim(),
        source,
        priority_score: score,
        category_id: catId,
        neighborhood_id: hoodId,
        stage_code: initialStage?.code || 'new',
      },
    });
  } catch {
    // Automation hook errors never fail lead creation
  }

  return { id: leadId, uuid, phone_e164: phoneE164, priority_score: score, duplicates };
}

// ============================================================================
// Stage Transition with Strict Allowed-Graph Validation & Mandatory Lost Reason
// ============================================================================

export function transitionLeadStage(params: {
  leadId: number;
  targetStageId: number;
  reason?: string;
  actor: { userId: number; role: string; name: string; ip: string };
}): { ok: true; lead_status: string; stage_title: string } | { ok: false; status: number; code: string; error: string } {
  const lead = db.prepare(`SELECT id, uuid, business_name, phone_e164, stage_id, status, merged_into_lead_id FROM leads WHERE id = ?`).get(params.leadId) as
    | { id: number; uuid: string; business_name: string; phone_e164: string; stage_id: number | null; status: string; merged_into_lead_id: number | null }
    | undefined;

  if (!lead || lead.merged_into_lead_id) {
    return { ok: false, status: 404, code: 'LEAD_NOT_FOUND', error: 'لید مورد نظر یافت نشد یا قبلاً ادغام شده است.' };
  }

  const targetStage = db.prepare('SELECT * FROM pipeline_stages WHERE id = ?').get(params.targetStageId) as
    | PipelineStageRow
    | undefined;
  if (!targetStage) {
    return { ok: false, status: 404, code: 'STAGE_NOT_FOUND', error: 'مرحله مقصد پایپ‌لاین یافت نشد.' };
  }

  if (lead.stage_id === targetStage.id) {
    return { ok: true, lead_status: lead.status, stage_title: targetStage.title };
  }

  const currentStage = lead.stage_id
    ? (db.prepare('SELECT * FROM pipeline_stages WHERE id = ?').get(lead.stage_id) as PipelineStageRow | undefined)
    : undefined;

  if (currentStage) {
    let allowedNext: string[] = [];
    try {
      allowedNext = JSON.parse(currentStage.allowed_next_codes_json);
    } catch {
      allowedNext = [];
    }
    if (!allowedNext.includes(targetStage.code)) {
      return {
        ok: false,
        status: 422,
        code: 'INVALID_STAGE_TRANSITION',
        error: `انتقال مستقیم از مرحله «${currentStage.title}» به «${targetStage.title}» مجاز نیست.`,
      };
    }
  }

  const reason = String(params.reason || '').trim();
  if (targetStage.requires_reason === 1 && reason.length < 3) {
    return {
      ok: false,
      status: 400,
      code: 'REASON_REQUIRED',
      error: `برای انتقال به مرحله «${targetStage.title}» ثبت دلیل (حداقل ۳ کاراکتر) الزامی است.`,
    };
  }

  const nextStatus = targetStage.kind; // open | won | lost | blocked
  const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19);

  db.transaction(() => {
    db.prepare(`
      UPDATE leads
      SET stage_id = ?, status = ?, lost_reason = ?, updated_at = ?
      WHERE id = ?
    `).run(targetStage.id, nextStatus, targetStage.requires_reason === 1 ? reason : '', nowUtc, lead.id);

    addLeadEvent({
      leadId: lead.id,
      actorUserId: params.actor.userId,
      actorName: params.actor.name,
      eventType: targetStage.kind === 'blocked' ? 'blocked' : 'stage_changed',
      note: reason || `انتقال از «${currentStage?.title || '—'}» به «${targetStage.title}»`,
      diff: {
        from_stage: currentStage?.code || null,
        to_stage: targetStage.code,
        from_status: lead.status,
        to_status: nextStatus,
        reason: reason || null,
      },
    });

    if (targetStage.kind === 'blocked') {
      db.prepare(`
        INSERT INTO blocked_businesses (uuid, lead_id, business_name, phone_e164, reason, is_active, blocked_by, blocked_at)
        VALUES (?, ?, ?, ?, ?, 1, ?, ?)
      `).run(crypto.randomUUID(), lead.id, lead.business_name, lead.phone_e164, reason, params.actor.userId, nowUtc);
    }
  })();

  logAudit({
    actorUserId: params.actor.userId,
    actorRole: params.actor.role,
    actorName: params.actor.name,
    action: 'lead_stage_changed',
    refType: 'lead',
    refId: lead.uuid || lead.id,
    details: `${lead.business_name}: ${currentStage?.title || '—'} ← ${targetStage.title}`,
    diff: { from: currentStage?.code, to: targetStage.code, reason },
    ip: params.actor.ip,
  });

  try {
    const leadMeta = db
      .prepare('SELECT owner_name, source, priority_score, assigned_to, category_id, neighborhood_id FROM leads WHERE id = ?')
      .get(lead.id) as
      | { owner_name: string; source: string; priority_score: number; assigned_to: number | null; category_id: number | null; neighborhood_id: number | null }
      | undefined;
    emitCrmEvent({
      eventType: 'lead.stage_changed',
      entityType: 'lead',
      entityId: lead.id,
      recipientPhone: lead.phone_e164,
      assignedToUserId: leadMeta?.assigned_to ?? null,
      payload: {
        lead_id: lead.id,
        lead_uuid: lead.uuid,
        business_name: lead.business_name,
        owner_name: leadMeta?.owner_name || '',
        from_stage_code: currentStage?.code || '',
        stage_code: targetStage.code,
        stage_title: targetStage.title,
        status: nextStatus,
        source: leadMeta?.source || '',
        priority_score: leadMeta?.priority_score || 0,
        category_id: leadMeta?.category_id || 0,
        neighborhood_id: leadMeta?.neighborhood_id || 0,
      },
    });
  } catch {
    // Automation hook errors never fail stage transition
  }

  return { ok: true, lead_status: nextStatus, stage_title: targetStage.title };
}

// ============================================================================
// Duplicate Merge with Complete History Preservation
// ============================================================================

export function mergeDuplicateLeads(params: {
  sourceLeadId: number;
  targetLeadId: number;
  actor: { userId: number; role: string; name: string; ip: string };
}): { ok: true; mergedEventsCount: number } | { ok: false; status: number; error: string } {
  if (params.sourceLeadId === params.targetLeadId) {
    return { ok: false, status: 400, error: 'لید مبدأ و مقصد نمی‌توانند یکسان باشند.' };
  }

  const source = db.prepare('SELECT * FROM leads WHERE id = ?').get(params.sourceLeadId) as Record<string, unknown> | undefined;
  const target = db.prepare('SELECT * FROM leads WHERE id = ?').get(params.targetLeadId) as Record<string, unknown> | undefined;

  if (!source || !target) {
    return { ok: false, status: 404, error: 'یکی از لیدهای انتخاب‌شده یافت نشد.' };
  }
  if (source.merged_into_lead_id || target.merged_into_lead_id) {
    return { ok: false, status: 409, error: 'لید قبلاً ادغام شده است.' };
  }

  const mergeableFields = [
    'address',
    'description',
    'website',
    'instagram',
    'eitaa',
    'telegram',
    'delivery_scope',
    'category_slug',
    'neighborhood_slug',
    'requested_plan',
  ];

  const copiedFields: Record<string, unknown> = {};
  const setClauses: string[] = [];
  const setValues: unknown[] = [];

  for (const field of mergeableFields) {
    const tgtVal = String(target[field] ?? '').trim();
    const srcVal = String(source[field] ?? '').trim();
    if (!tgtVal && srcVal) {
      copiedFields[field] = srcVal;
      setClauses.push(`${field} = ?`);
      setValues.push(srcVal);
    }
  }
  if (!target.category_id && source.category_id) {
    setClauses.push('category_id = ?');
    setValues.push(source.category_id);
  }
  if (!target.neighborhood_id && source.neighborhood_id) {
    setClauses.push('neighborhood_id = ?');
    setValues.push(source.neighborhood_id);
  }

  const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19);

  const mergedEventsCount = db.transaction(() => {
    // 1. Copy missing metadata into target
    if (setClauses.length > 0) {
      setClauses.push('updated_at = ?');
      setValues.push(nowUtc, params.targetLeadId);
      db.prepare(`UPDATE leads SET ${setClauses.join(', ')} WHERE id = ?`).run(...setValues);
    }

    // 2. Preserve FULL history: move all lead_events from source to target
    const moved = db.prepare('UPDATE lead_events SET lead_id = ? WHERE lead_id = ?').run(params.targetLeadId, params.sourceLeadId);

    // 3. Recompute target priority score
    const refreshed = db.prepare('SELECT * FROM leads WHERE id = ?').get(params.targetLeadId) as LeadScoreInput;
    const { score } = calculateLeadPriorityScore(refreshed);
    db.prepare('UPDATE leads SET priority_score = ?, updated_at = ? WHERE id = ?').run(score, nowUtc, params.targetLeadId);

    // 4. Mark source lead as merged
    db.prepare(`
      UPDATE leads
      SET merged_into_lead_id = ?, status = 'lost', lost_reason = ?, updated_at = ?
      WHERE id = ?
    `).run(params.targetLeadId, `ادغام‌شده با لید #${params.targetLeadId}`, nowUtc, params.sourceLeadId);

    // 5. Log explicit merge event on target
    addLeadEvent({
      leadId: params.targetLeadId,
      actorUserId: params.actor.userId,
      actorName: params.actor.name,
      eventType: 'merged',
      note: `لید «${String(source.business_name)}» (#${params.sourceLeadId}) با حفظ ${moved.changes} رویداد تاریخچه ادغام شد.`,
      diff: { source_lead_id: params.sourceLeadId, source_uuid: source.uuid, copied_fields: copiedFields },
    });

    return moved.changes;
  })();

  logAudit({
    actorUserId: params.actor.userId,
    actorRole: params.actor.role,
    actorName: params.actor.name,
    action: 'leads_merged',
    refType: 'lead',
    refId: String(target.uuid || params.targetLeadId),
    details: `ادغام لید #${params.sourceLeadId} در لید #${params.targetLeadId}`,
    diff: { source: params.sourceLeadId, target: params.targetLeadId, copied: copiedFields },
    ip: params.actor.ip,
  });

  return { ok: true, mergedEventsCount };
}

// ============================================================================
// CSV Parser & Import Preview / Commit with Rejected Rows Report
// ============================================================================

export function parseCsvMatrix(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v !== '')) rows.push(row);
  return rows;
}

const HEADER_ALIASES: Record<string, string> = {
  business_name: 'business_name',
  'نام کسب‌وکار': 'business_name',
  'نام کسب و کار': 'business_name',
  title: 'business_name',
  owner_name: 'owner_name',
  'نام مالک': 'owner_name',
  phone: 'phone',
  mobile: 'phone',
  'تلفن': 'phone',
  'شماره تماس': 'phone',
  'موبایل': 'phone',
  place_type: 'place_type',
  'نوع': 'place_type',
  category: 'category_slug',
  category_slug: 'category_slug',
  'دسته': 'category_slug',
  neighborhood: 'neighborhood_slug',
  neighborhood_slug: 'neighborhood_slug',
  'محله': 'neighborhood_slug',
  address: 'address',
  'آدرس': 'address',
  'نشانی': 'address',
  website: 'website',
  instagram: 'instagram',
  eitaa: 'eitaa',
  telegram: 'telegram',
  description: 'description',
  'توضیحات': 'description',
  delivery_scope: 'delivery_scope',
};

export interface CsvImportRowResult {
  rowNumber: number;
  business_name: string;
  owner_name: string;
  phone_e164: string;
  place_type: string;
  category_slug: string;
  neighborhood_slug: string;
  address: string;
  website: string;
  instagram: string;
  eitaa: string;
  telegram: string;
  description: string;
  delivery_scope: string;
  priority_score: number;
  duplicate_of?: number;
}

export interface CsvRejectedRow {
  rowNumber: number;
  raw: Record<string, string>;
  reason: string;
}

export function previewLeadsCsvImport(csvText: string): {
  totalRows: number;
  validRows: CsvImportRowResult[];
  rejectedRows: CsvRejectedRow[];
} {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return {
      totalRows: 0,
      validRows: [],
      rejectedRows: [{ rowNumber: 1, raw: {}, reason: 'فایل CSV باید شامل ردیف سرستون و حداقل یک ردیف داده باشد.' }],
    };
  }

  const headers = matrix[0].map((h) => HEADER_ALIASES[h.toLowerCase().trim()] || HEADER_ALIASES[h.trim()] || h.trim());
  const validRows: CsvImportRowResult[] = [];
  const rejectedRows: CsvRejectedRow[] = [];
  const seenPhones = new Set<string>();
  const seenNameAddr = new Set<string>();
  const cfg = getLeadScoringConfig();

  for (let i = 1; i < matrix.length; i++) {
    const rowNum = i + 1;
    const rawObj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rawObj[h] = matrix[i][idx] || '';
    });

    const businessName = (rawObj.business_name || '').trim();
    const ownerName = (rawObj.owner_name || '').trim() || 'نامشخص';
    const phoneE164 = normalizeIranPhoneE164(rawObj.phone || '');
    const placeType = ['business', 'online_business', 'landmark', 'service'].includes(rawObj.place_type)
      ? rawObj.place_type
      : 'business';
    const address = (rawObj.address || '').trim();

    if (businessName.length < 2) {
      rejectedRows.push({ rowNumber: rowNum, raw: rawObj, reason: 'نام کسب‌وکار خالی یا کمتر از ۲ کاراکتر است.' });
      continue;
    }
    if (!phoneE164) {
      rejectedRows.push({ rowNumber: rowNum, raw: rawObj, reason: 'شماره تماس معتبر ایران نیست.' });
      continue;
    }
    if (seenPhones.has(phoneE164)) {
      rejectedRows.push({ rowNumber: rowNum, raw: rawObj, reason: 'شماره تماس تکراری در همین فایل CSV.' });
      continue;
    }

    const nameAddrKey = address.length >= 4
      ? `${normalizePersianComparable(businessName)}::${normalizePersianComparable(address)}`
      : '';
    if (nameAddrKey && seenNameAddr.has(nameAddrKey)) {
      rejectedRows.push({ rowNumber: rowNum, raw: rawObj, reason: 'ترکیب نام و نشانی تکراری در همین فایل CSV.' });
      continue;
    }

    const dbDups = findDuplicateLeads({ phone_e164: phoneE164, business_name: businessName, address });
    if (dbDups.length > 0) {
      rejectedRows.push({
        rowNumber: rowNum,
        raw: rawObj,
        reason: `تکراری با لید موجود #${dbDups[0].id} (${dbDups[0].match_reason === 'phone' ? 'تلفن یکسان' : 'نام و نشانی یکسان'})`,
      });
      continue;
    }

    seenPhones.add(phoneE164);
    if (nameAddrKey) seenNameAddr.add(nameAddrKey);

    const { score } = calculateLeadPriorityScore(
      {
        phone_e164: phoneE164,
        address,
        description: rawObj.description,
        website: rawObj.website,
        instagram: rawObj.instagram,
        eitaa: rawObj.eitaa,
        telegram: rawObj.telegram,
        source: 'import',
        category_slug: rawObj.category_slug,
        neighborhood_slug: rawObj.neighborhood_slug,
      },
      cfg
    );

    validRows.push({
      rowNumber: rowNum,
      business_name: businessName,
      owner_name: ownerName,
      phone_e164: phoneE164,
      place_type: placeType,
      category_slug: rawObj.category_slug || '',
      neighborhood_slug: rawObj.neighborhood_slug || '',
      address,
      website: sanitizeExternalUrl(rawObj.website),
      instagram: (rawObj.instagram || '').replace(/^@/, ''),
      eitaa: (rawObj.eitaa || '').replace(/^@/, ''),
      telegram: (rawObj.telegram || '').replace(/^@/, ''),
      description: rawObj.description || '',
      delivery_scope: rawObj.delivery_scope || '',
      priority_score: score,
    });
  }

  return { totalRows: matrix.length - 1, validRows, rejectedRows };
}

export function commitLeadsCsvImport(
  csvText: string,
  actor: { userId: number; role: string; name: string; ip: string }
): { importedCount: number; rejectedRows: CsvRejectedRow[]; totalRows: number } {
  const preview = previewLeadsCsvImport(csvText);
  let importedCount = 0;

  for (const row of preview.validRows) {
    createLeadRecord(
      {
        business_name: row.business_name,
        owner_name: row.owner_name,
        phone: row.phone_e164,
        place_type: row.place_type,
        category_slug: row.category_slug,
        neighborhood_slug: row.neighborhood_slug,
        address: row.address,
        website: row.website,
        instagram: row.instagram,
        eitaa: row.eitaa,
        telegram: row.telegram,
        description: row.description,
        delivery_scope: row.delivery_scope,
        source: 'import',
      },
      actor
    );
    importedCount += 1;
  }

  return {
    importedCount,
    rejectedRows: preview.rejectedRows,
    totalRows: preview.totalRows,
  };
}

// ============================================================================
// Lead -> Owner + Place Conversion (Atomic Transaction)
// ============================================================================

export function convertLeadToOwnerAndPlace(
  leadId: number,
  actor: { userId: number; role: string; name: string; ip: string }
): { ok: true; ownerId: number; placeId: number; slug: string } | { ok: false; status: number; error: string } {
  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(leadId) as Record<string, unknown> | undefined;
  if (!lead) return { ok: false, status: 404, error: 'لید یافت نشد.' };
  if (lead.merged_into_lead_id) return { ok: false, status: 409, error: 'این لید ادغام شده و قابل تبدیل نیست.' };
  if (lead.converted_place_id) {
    return { ok: false, status: 409, error: 'این لید قبلاً به مالک و مکان تبدیل شده است.' };
  }
  if (lead.status === 'blocked') {
    return { ok: false, status: 403, error: 'لید مسدودشده قابل تبدیل به مالک نیست.' };
  }

  const cat = lead.category_id
    ? { id: Number(lead.category_id) }
    : (db.prepare('SELECT id FROM categories WHERE slug = ?').get(lead.category_slug) as { id: number } | undefined);
  const hood = lead.neighborhood_id
    ? { id: Number(lead.neighborhood_id) }
    : (db.prepare('SELECT id FROM neighborhoods WHERE slug = ?').get(lead.neighborhood_slug) as { id: number } | undefined);

  const { stages } = getDefaultPipelineWithStages();
  const convertedStage = stages.find((s) => s.code === 'converted_owner');
  const slug = `place-${leadId}-${Date.now().toString(36)}`;
  const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19);

  const result = db.transaction(() => {
    const ownerUuid = crypto.randomUUID();
    const ownerInfo = db.prepare(`
      INSERT INTO owners (uuid, name, brand_name, phone, email, verified, portal_active, is_blocked, status, created_from_lead_id)
      VALUES (?, ?, ?, ?, '', 0, 1, 0, 'active', ?)
    `).run(ownerUuid, lead.owner_name, lead.business_name, lead.phone_e164 || lead.phone, leadId);
    const ownerId = Number(ownerInfo.lastInsertRowid);

    const placeUuid = crypto.randomUUID();
    const placeInfo = db.prepare(`
      INSERT INTO places (
        uuid, slug, title, excerpt, description, place_type, category_id, neighborhood_id, owner_id,
        address, phone, website, instagram, telegram, eitaa, delivery_scope,
        has_physical_address, lat, lng, status, visibility_status, is_visible, publish_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'publish', 'public', 1, 'published')
    `).run(
      placeUuid,
      slug,
      lead.business_name,
      String(lead.description || '').slice(0, 180),
      lead.description || '',
      lead.place_type || 'business',
      cat?.id ?? null,
      hood?.id ?? null,
      ownerId,
      lead.address || '',
      lead.phone_e164 || lead.phone || '',
      lead.website || '',
      lead.instagram || '',
      lead.telegram || '',
      lead.eitaa || '',
      lead.delivery_scope || '',
      lead.has_physical_address ?? 1,
      lead.lat || 34.6416,
      lead.lng || 50.8789
    );
    const placeId = Number(placeInfo.lastInsertRowid);

    db.prepare(`
      UPDATE leads
      SET status = 'won', stage_id = COALESCE(?, stage_id), converted_owner_id = ?, converted_place_id = ?, updated_at = ?
      WHERE id = ?
    `).run(convertedStage?.id ?? null, ownerId, placeId, nowUtc, leadId);

    addLeadEvent({
      leadId,
      actorUserId: actor.userId,
      actorName: actor.name,
      eventType: 'converted',
      note: `تبدیل لید به مالک #${ownerId} و انتشار مکان «${String(lead.business_name)}» (#${placeId})`,
      diff: { owner_id: ownerId, place_id: placeId, slug },
    });

    return { ownerId, placeId };
  })();

  logAudit({
    actorUserId: actor.userId,
    actorRole: actor.role,
    actorName: actor.name,
    action: 'lead_converted_to_owner',
    refType: 'place',
    refId: result.placeId,
    details: `${String(lead.business_name)} (لید #${leadId})`,
    diff: result,
    ip: actor.ip,
  });

  return { ok: true, ownerId: result.ownerId, placeId: result.placeId, slug };
}
