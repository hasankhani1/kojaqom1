import { Router } from 'express';
import { z } from 'zod';
import { db, logAudit, recomputePlaceRating } from '../db.ts';
import { AuthedRequest, getClientIp } from '../middleware.ts';

export const adminThreeLayerOpsRouter = Router();

export interface UnifiedApprovalItem {
  key: string;
  item_type: 'suggestion' | 'knowledge_review' | 'review' | 'branch' | 'claim' | 'report';
  layer: 'knowledge' | 'commercial' | 'city_life';
  id: number;
  title: string;
  subtitle: string;
  badge: string;
  priority: 'high' | 'normal';
  target_tab: string;
  created_at: string;
  meta: Record<string, unknown>;
}

/**
 * GET /api/admin/approvals/unified
 * Unified RBAC-scoped approval inbox aggregating pending moderation items
 * across all 3 platform layers (Knowledge, Commercial/CRM, City Life).
 * Strictly filters every queue by req.user.permissions (default deny).
 */
adminThreeLayerOpsRouter.get('/approvals/unified', (req: AuthedRequest, res) => {
  const perms = new Set(req.user!.permissions || []);
  const typeFilter = String(req.query.type || '').trim();
  const allowedTypes = new Set(['suggestion', 'knowledge_review', 'review', 'branch', 'claim', 'report']);

  const counts = {
    suggestion: 0,
    knowledge_review: 0,
    review: 0,
    branch: 0,
    claim: 0,
    report: 0,
  };
  const items: UnifiedApprovalItem[] = [];
  const activeQueues: string[] = [];

  // 1) Public & Steward Suggestions (City Life / Knowledge feedback)
  if (perms.has('suggestion.decide')) {
    activeQueues.push('suggestion');
    const rows = db
      .prepare(`
        SELECT s.id, s.tracking_code, s.submitter_type, s.submitter_name, s.suggestion_kind,
               s.summary, s.status, s.created_at, p.title AS place_title, org.name_fa AS organization_name
        FROM suggestions s
        LEFT JOIN places p ON p.id = s.place_id
        LEFT JOIN organizations org ON org.id = s.organization_id
        WHERE s.status IN ('submitted', 'in_review')
        ORDER BY CASE WHEN s.submitter_type = 'steward' THEN 0 ELSE 1 END ASC, s.id DESC
        LIMIT 40
      `)
      .all() as Array<Record<string, unknown>>;
    counts.suggestion = rows.length;
    if (!typeFilter || typeFilter === 'suggestion') {
      for (const r of rows) {
        const isSteward = r.submitter_type === 'steward';
        items.push({
          key: `suggestion:${r.id}`,
          item_type: 'suggestion',
          layer: 'city_life',
          id: Number(r.id),
          title: String(r.summary || ''),
          subtitle: `${String(r.tracking_code || '')} — ${isSteward ? `متولی (${String(r.organization_name || r.submitter_name)})` : String(r.submitter_name || 'شهروند')}${r.place_title ? ` • ${String(r.place_title)}` : ''}`,
          badge: isSteward ? 'پیشنهاد رسمی متولی' : 'پیشنهاد مردمی',
          priority: isSteward ? 'high' : 'normal',
          target_tab: 'citylife',
          created_at: String(r.created_at || ''),
          meta: {
            tracking_code: r.tracking_code,
            submitter_type: r.submitter_type,
            status: r.status,
          },
        });
      }
    }
  }

  // 2) Knowledge Places waiting in editorial review (`in_review` / `fact_checked` / `approved`)
  if (perms.has('place.publish')) {
    activeQueues.push('knowledge_review');
    const rows = db
      .prepare(`
        SELECT p.id, p.slug, p.title, p.editorial_status, p.updated_at,
               pk.code AS kind_code, pk.title_fa AS kind_title_fa
        FROM places p
        LEFT JOIN place_kinds pk ON pk.id = p.kind_id
        WHERE p.content_layer = 'knowledge'
          AND p.editorial_status IN ('in_review', 'approved')
        ORDER BY p.updated_at DESC
        LIMIT 40
      `)
      .all() as Array<Record<string, unknown>>;
    counts.knowledge_review = rows.length;
    if (!typeFilter || typeFilter === 'knowledge_review') {
      for (const r of rows) {
        const isReligious = r.kind_code === 'religious';
        items.push({
          key: `knowledge_review:${r.id}`,
          item_type: 'knowledge_review',
          layer: 'knowledge',
          id: Number(r.id),
          title: String(r.title || ''),
          subtitle: `${String(r.kind_title_fa || 'مرجع دانش')} • وضعیت فعلی: ${String(r.editorial_status || '')}`,
          badge: 'در صف انتشار دانش',
          priority: isReligious ? 'high' : 'normal',
          target_tab: 'knowledge',
          created_at: String(r.updated_at || ''),
          meta: {
            slug: r.slug,
            editorial_status: r.editorial_status,
            kind_code: r.kind_code,
          },
        });
      }
    }
  }

  // 3) Pending User Reviews (Sacred / strict moderation places prioritized)
  if (perms.has('review.moderate')) {
    activeQueues.push('review');
    const rows = db
      .prepare(`
        SELECT r.id, r.place_id, r.author_name, r.rating, r.body, r.created_at,
               p.title AS place_title, p.content_layer,
               pk.code AS kind_code, COALESCE(pk.strict_moderation, 0) AS strict_mod
        FROM reviews r
        INNER JOIN places p ON p.id = r.place_id
        LEFT JOIN place_kinds pk ON pk.id = p.kind_id
        WHERE r.status = 'pending'
        ORDER BY strict_mod DESC, r.id DESC
        LIMIT 40
      `)
      .all() as Array<Record<string, unknown>>;
    counts.review = rows.length;
    if (!typeFilter || typeFilter === 'review') {
      for (const r of rows) {
        const isStrict = Number(r.strict_mod) === 1 || r.kind_code === 'religious';
        items.push({
          key: `review:${r.id}`,
          item_type: 'review',
          layer: r.content_layer === 'knowledge' ? 'knowledge' : 'commercial',
          id: Number(r.id),
          title: `دیدگاه ${String(r.author_name || 'کاربر')} درباره «${String(r.place_title || '')}»`,
          subtitle: String(r.body || '').slice(0, 140),
          badge: isStrict ? 'دیدگاه مکان مذهبی/حساس' : 'دیدگاه در انتظار تأیید',
          priority: isStrict ? 'high' : 'normal',
          target_tab: 'reviews',
          created_at: String(r.created_at || ''),
          meta: {
            place_id: r.place_id,
            rating: r.rating,
            strict_moderation: isStrict,
          },
        });
      }
    }
  }

  // 4) Pending Commercial Branches
  if (perms.has('branch.approve')) {
    activeQueues.push('branch');
    const rows = db
      .prepare(`
        SELECT b.id, b.title, b.address, b.neighborhood, b.created_at,
               o.name AS owner_name, o.brand_name, p.title AS place_title
        FROM branches b
        INNER JOIN owners o ON o.id = b.owner_id
        LEFT JOIN places p ON p.id = b.place_id
        WHERE b.status = 'pending'
        ORDER BY b.id DESC
        LIMIT 40
      `)
      .all() as Array<Record<string, unknown>>;
    counts.branch = rows.length;
    if (!typeFilter || typeFilter === 'branch') {
      for (const r of rows) {
        items.push({
          key: `branch:${r.id}`,
          item_type: 'branch',
          layer: 'commercial',
          id: Number(r.id),
          title: `شعبه جدید: ${String(r.title || '')}`,
          subtitle: `${String(r.brand_name || r.owner_name || '')}${r.neighborhood ? ` • ${String(r.neighborhood)}` : ''} — ${String(r.address || '').slice(0, 80)}`,
          badge: 'تأیید شعبه کسب‌وکار',
          priority: 'normal',
          target_tab: 'branches',
          created_at: String(r.created_at || ''),
          meta: {
            place_title: r.place_title,
          },
        });
      }
    }
  }

  // 5) Pending Ownership Claims
  if (perms.has('claim.manage')) {
    activeQueues.push('claim');
    const rows = db
      .prepare(`
        SELECT c.id, c.claimant_name, c.claimant_phone_e164, c.evidence_note, c.created_at,
               p.title AS place_title
        FROM ownership_claims c
        INNER JOIN places p ON p.id = c.place_id
        WHERE c.status = 'pending'
        ORDER BY c.id DESC
        LIMIT 40
      `)
      .all() as Array<Record<string, unknown>>;
    counts.claim = rows.length;
    if (!typeFilter || typeFilter === 'claim') {
      for (const r of rows) {
        items.push({
          key: `claim:${r.id}`,
          item_type: 'claim',
          layer: 'commercial',
          id: Number(r.id),
          title: `درخواست مالکیت «${String(r.place_title || '')}»`,
          subtitle: `${String(r.claimant_name || '')} (${String(r.claimant_phone_e164 || '')})${r.evidence_note ? ` — ${String(r.evidence_note).slice(0, 80)}` : ''}`,
          badge: 'ادعای مالکیت صفحه',
          priority: 'high',
          target_tab: 'claims',
          created_at: String(r.created_at || ''),
          meta: {
            claimant_name: r.claimant_name,
          },
        });
      }
    }
  }

  // 6) Open / Reviewing Violation Reports
  if (perms.has('report.decide')) {
    activeQueues.push('report');
    const rows = db
      .prepare(`
        SELECT vr.id, vr.target_type, vr.reason_code, vr.reason_details, vr.status, vr.created_at,
               p.title AS place_title
        FROM violation_reports vr
        LEFT JOIN places p ON p.id = vr.place_id
        WHERE vr.status IN ('open', 'reviewing')
        ORDER BY vr.id DESC
        LIMIT 40
      `)
      .all() as Array<Record<string, unknown>>;
    counts.report = rows.length;
    if (!typeFilter || typeFilter === 'report') {
      for (const r of rows) {
        items.push({
          key: `report:${r.id}`,
          item_type: 'report',
          layer: 'commercial',
          id: Number(r.id),
          title: `گزارش تخلف (${String(r.reason_code || 'other')})${r.place_title ? ` — ${String(r.place_title)}` : ''}`,
          subtitle: String(r.reason_details || '').slice(0, 140),
          badge: r.status === 'reviewing' ? 'تخلف در حال بررسی' : 'گزارش تخلف جدید',
          priority: 'high',
          target_tab: 'reports',
          created_at: String(r.created_at || ''),
          meta: {
            target_type: r.target_type,
            status: r.status,
          },
        });
      }
    }
  }

  // Sort high-priority first, then newest created_at descending
  items.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority === 'high' ? -1 : 1;
    return b.created_at.localeCompare(a.created_at);
  });

  const totalPending =
    counts.suggestion +
    counts.knowledge_review +
    counts.review +
    counts.branch +
    counts.claim +
    counts.report;

  res.json({
    filter: allowedTypes.has(typeFilter) ? typeFilter : 'all',
    active_queues: activeQueues,
    counts,
    total_pending: totalPending,
    items,
  });
});

/**
 * GET /api/admin/command-search?q=...
 * Global Staff Command Palette search strictly filtered by each user's granular permissions.
 */
adminThreeLayerOpsRouter.get('/command-search', (req: AuthedRequest, res) => {
  const q = String(req.query.q || '').trim().slice(0, 80);
  const perms = new Set(req.user!.permissions || []);

  if (q.length < 1) {
    res.json({
      query: '',
      total: 0,
      groups: { places: [], leads: [], suggestions: [], owners: [], routes: [] },
    });
    return;
  }

  const like = `%${q}%`;

  const places = perms.has('place.read')
    ? db
        .prepare(`
          SELECT p.id, p.slug, p.title, COALESCE(p.content_layer, 'commercial') AS content_layer,
                 p.editorial_status, pk.title_fa AS kind_title_fa
          FROM places p
          LEFT JOIN place_kinds pk ON pk.id = p.kind_id
          WHERE p.title LIKE ? OR p.slug LIKE ? OR p.address LIKE ?
          ORDER BY p.id DESC
          LIMIT 6
        `)
        .all(like, like, like)
    : [];

  const leads = perms.has('lead.read')
    ? db
        .prepare(`
          SELECT l.id, l.business_name, l.owner_name, l.phone, l.status, ps.title AS stage_title
          FROM leads l
          LEFT JOIN pipeline_stages ps ON ps.id = l.stage_id
          WHERE l.merged_into_lead_id IS NULL
            AND (l.business_name LIKE ? OR l.owner_name LIKE ? OR l.phone LIKE ?)
          ORDER BY l.id DESC
          LIMIT 6
        `)
        .all(like, like, like)
    : [];

  const suggestions = perms.has('suggestion.decide')
    ? db
        .prepare(`
          SELECT s.id, s.tracking_code, s.summary, s.submitter_type, s.status
          FROM suggestions s
          WHERE s.tracking_code LIKE ? OR s.summary LIKE ? OR s.submitter_name LIKE ?
          ORDER BY s.id DESC
          LIMIT 6
        `)
        .all(like, like, like)
    : [];

  const owners = perms.has('owner.read')
    ? db
        .prepare(`
          SELECT o.id, o.name, o.brand_name, o.phone, o.is_blocked
          FROM owners o
          WHERE o.name LIKE ? OR o.brand_name LIKE ? OR o.phone LIKE ?
          ORDER BY o.id DESC
          LIMIT 6
        `)
        .all(like, like, like)
    : [];

  const routes = perms.has('place.read')
    ? db
        .prepare(`
          SELECT r.id, r.slug, r.title_fa, r.transport_mode, r.is_published
          FROM routes r
          WHERE r.title_fa LIKE ? OR r.slug LIKE ? OR r.excerpt_fa LIKE ?
          ORDER BY r.id DESC
          LIMIT 5
        `)
        .all(like, like, like)
    : [];

  const total = places.length + leads.length + suggestions.length + owners.length + routes.length;

  res.json({
    query: q,
    total,
    groups: {
      places,
      leads,
      suggestions,
      owners,
      routes,
    },
  });
});

const quickDecideSchema = z.object({
  item_type: z.enum(['suggestion', 'review', 'branch', 'claim', 'report', 'knowledge_review']),
  id: z.number().int().positive(),
  decision: z.enum(['approve', 'reject']),
  reason: z.string().trim().max(500).optional().default(''),
});

/**
 * POST /api/admin/approvals/quick-decide
 * Inline Approve / Reject directly from the Unified Approval Queue.
 * Strictly checks per-queue granular RBAC permissions, enforces mandatory reject reason,
 * protects Knowledge Layer publish checklist integrity, and records immutable audit logs.
 */
adminThreeLayerOpsRouter.post('/approvals/quick-decide', (req: AuthedRequest, res) => {
  const parsed = quickDecideSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات تصمیم‌گیری نامعتبر است.' });
    return;
  }

  const { item_type, id, decision, reason } = parsed.data;
  const perms = new Set(req.user!.permissions || []);

  if (decision === 'reject' && reason.length < 3) {
    res.status(400).json({ error: 'برای رد کردن مورد، ثبت دلیل (حداقل ۳ کاراکتر) الزامی است.' });
    return;
  }

  if (item_type === 'knowledge_review') {
    res.status(400).json({
      error: 'انتشار یا رد محتوای مرجع دانش نیازمند بررسی چک‌لیست کامل در میز کار تحریریه است.',
    });
    return;
  }

  const requiredPermMap: Record<Exclude<typeof item_type, 'knowledge_review'>, string> = {
    suggestion: 'suggestion.decide',
    review: 'review.moderate',
    branch: 'branch.approve',
    claim: 'claim.manage',
    report: 'report.decide',
  };

  const neededPerm = requiredPermMap[item_type];
  if (!perms.has(neededPerm)) {
    res.status(403).json({ error: `شما مجوز لازم (${neededPerm}) برای تصمیم‌گیری درباره این صف را ندارید.` });
    return;
  }

  const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19);

  if (item_type === 'suggestion') {
    const row = db.prepare('SELECT id, tracking_code FROM suggestions WHERE id = ?').get(id) as
      | { id: number; tracking_code: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'پیشنهاد مورد نظر یافت نشد.' });
      return;
    }
    const nextStatus = decision === 'approve' ? 'approved' : 'rejected';
    const responseText = reason || (decision === 'approve' ? 'پیشنهاد شما تایید و برای اعمال ثبت شد.' : 'پیشنهاد رد شد.');
    db.prepare(
      `UPDATE suggestions
       SET status = ?, public_response = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(nextStatus, responseText, req.user!.id, nowUtc, nowUtc, id);

    logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorName: req.user!.name,
      action: `approval.quick_${decision}`,
      refType: 'suggestion',
      refId: row.tracking_code,
      details: `تصمیم سریع روی پیشنهاد ${row.tracking_code}: ${nextStatus}${reason ? ` (${reason})` : ''}`,
      ip: getClientIp(req),
    });
    res.json({ ok: true, status: nextStatus, message: decision === 'approve' ? 'پیشنهاد با موفقیت تایید شد.' : 'پیشنهاد با ثبت دلیل رد شد.' });
    return;
  }

  if (item_type === 'review') {
    const row = db.prepare('SELECT id, place_id FROM reviews WHERE id = ?').get(id) as
      | { id: number; place_id: number }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'دیدگاه مورد نظر یافت نشد.' });
      return;
    }
    const nextStatus = decision === 'approve' ? 'approved' : 'rejected';
    db.prepare('UPDATE reviews SET status = ? WHERE id = ?').run(nextStatus, id);
    recomputePlaceRating(row.place_id);

    logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorName: req.user!.name,
      action: `approval.quick_${decision}`,
      refType: 'review',
      refId: id,
      details: `تصمیم سریع روی دیدگاه #${id}: ${nextStatus}${reason ? ` (${reason})` : ''}`,
      ip: getClientIp(req),
    });
    res.json({ ok: true, status: nextStatus, message: decision === 'approve' ? 'دیدگاه تایید و منتشر شد.' : 'دیدگاه رد شد.' });
    return;
  }

  if (item_type === 'branch') {
    const row = db.prepare('SELECT id, title FROM branches WHERE id = ?').get(id) as
      | { id: number; title: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'شعبه مورد نظر یافت نشد.' });
      return;
    }
    const nextStatus = decision === 'approve' ? 'approved' : 'rejected';
    db.prepare(
      `UPDATE branches SET status = ?, reject_reason = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ?`
    ).run(nextStatus, decision === 'reject' ? reason : '', req.user!.id, nowUtc, nowUtc, id);

    logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorName: req.user!.name,
      action: `approval.quick_${decision}`,
      refType: 'branch',
      refId: id,
      details: `تصمیم سریع روی شعبه «${row.title}»: ${nextStatus}${reason ? ` (${reason})` : ''}`,
      ip: getClientIp(req),
    });
    res.json({ ok: true, status: nextStatus, message: decision === 'approve' ? 'شعبه تایید شد.' : 'شعبه با ثبت دلیل رد شد.' });
    return;
  }

  if (item_type === 'claim') {
    const row = db.prepare('SELECT id, place_id, claimant_name FROM ownership_claims WHERE id = ?').get(id) as
      | { id: number; place_id: number; claimant_name: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'درخواست مالکیت یافت نشد.' });
      return;
    }
    const nextStatus = decision === 'approve' ? 'approved' : 'rejected';
    db.prepare(
      `UPDATE ownership_claims SET status = ?, decision_note = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?`
    ).run(nextStatus, reason || (decision === 'approve' ? 'تایید سریع از صندوق بررسی' : reason), req.user!.id, nowUtc, id);

    logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorName: req.user!.name,
      action: `approval.quick_${decision}`,
      refType: 'ownership_claim',
      refId: id,
      details: `تصمیم سریع روی ادعای مالکیت #${id} (${row.claimant_name}): ${nextStatus}${reason ? ` (${reason})` : ''}`,
      ip: getClientIp(req),
    });
    res.json({ ok: true, status: nextStatus, message: decision === 'approve' ? 'ادعای مالکیت تایید شد.' : 'ادعای مالکیت رد شد.' });
    return;
  }

  if (item_type === 'report') {
    const row = db.prepare('SELECT id, reason_code FROM violation_reports WHERE id = ?').get(id) as
      | { id: number; reason_code: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'گزارش تخلف یافت نشد.' });
      return;
    }
    const nextStatus = decision === 'approve' ? 'resolved' : 'dismissed';
    db.prepare(
      `UPDATE violation_reports SET status = ?, decision = ?, decision_note = ?, decided_by = ?, decided_at = ? WHERE id = ?`
    ).run(nextStatus, nextStatus, reason || (decision === 'approve' ? 'رسیدگی و بسته شد' : reason), req.user!.id, nowUtc, id);

    logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      actorName: req.user!.name,
      action: `approval.quick_${decision}`,
      refType: 'violation_report',
      refId: id,
      details: `تصمیم سریع روی گزارش تخلف #${id} (${row.reason_code}): ${nextStatus}${reason ? ` (${reason})` : ''}`,
      ip: getClientIp(req),
    });
    res.json({ ok: true, status: nextStatus, message: decision === 'approve' ? 'گزارش تخلف رسیدگی و بسته شد.' : 'گزارش تخلف رد (مختومه) شد.' });
    return;
  }
});
