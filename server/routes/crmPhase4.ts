import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  AttachmentMeta,
  decodeBase64AttachmentInput,
  inspectAttachmentMagicBytes,
  MAX_ATTACHMENTS_PER_MESSAGE,
  readAttachmentForDownload,
  saveSecureAttachment,
} from '../attachments.ts';
import { db, logAudit, recomputePlaceRating } from '../db.ts';
import {
  AuthedRequest,
  getClientIp,
  noStoreCache,
  requireAuth,
  requirePermission,
} from '../middleware.ts';

function safeJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function makeSlug(title: string, prefix: string): string {
  const ascii = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 48);
  const rand = crypto.randomBytes(3).toString('hex');
  return ascii ? `${ascii}-${rand}` : `${prefix}-${rand}`;
}

export const attachmentDownloadRouter = Router();
attachmentDownloadRouter.use(noStoreCache);

/**
 * Authenticated Private Attachment Download (STRICTLY OUTSIDE WEBROOT)
 * Enforces RBAC (staff with ticket.read) OR Owner ownership match (prevents IDOR).
 */
attachmentDownloadRouter.get('/:id', requireAuth, (req: AuthedRequest, res) => {
  const id = String(req.params.id || '').trim();
  if (!id || id.length > 80) {
    res.status(400).json({ error: 'شناسه ضمیمه نامعتبر است.' });
    return;
  }

  const result = readAttachmentForDownload(id, req.user!);
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  const safeFilename = encodeURIComponent(result.record.original_name);
  res.setHeader('Content-Type', result.record.mime_type);
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${safeFilename}`);
  res.setHeader('Content-Length', String(result.buffer.length));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
  res.send(result.buffer);
});

export const crmPhase4Router = Router();

// ============================================================================
// 1. Enhanced Support Tickets (Assignment, Priority, Status, Secure Attachments)
// ============================================================================

const attachmentInputSchema = z.object({
  filename: z.string().trim().min(1).max(150),
  data_url: z.string().optional(),
  data_base64: z.string().optional(),
});

crmPhase4Router.get('/support/tickets', requirePermission('ticket.read'), (req, res) => {
  const status = String(req.query.status || '').trim();
  const category = String(req.query.category || '').trim();
  const assignedTo = String(req.query.assigned_to || '').trim();

  const where: string[] = [];
  const params: unknown[] = [];
  if (['open', 'in_progress', 'answered', 'closed'].includes(status)) {
    where.push('t.status = ?');
    params.push(status);
  }
  if (category) {
    where.push('t.category = ?');
    params.push(category);
  }
  if (assignedTo === 'unassigned') {
    where.push('t.assigned_to IS NULL');
  } else if (/^\d+$/.test(assignedTo)) {
    where.push('t.assigned_to = ?');
    params.push(Number(assignedTo));
  }

  const sqlWhere = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const tickets = db.prepare(`
    SELECT t.*, p.title AS place_title, p.slug AS place_slug, p.visibility_status AS place_visibility,
           p.owner_id AS place_owner_id, o.brand_name AS owner_brand, o.name AS owner_name,
           COALESCE(o.is_blocked, 0) AS owner_blocked,
           u.name AS reporter_name, u.email AS reporter_email,
           a.name AS assignee_name
    FROM tickets t
    LEFT JOIN places p ON p.id = t.place_id
    LEFT JOIN owners o ON o.id = COALESCE(t.owner_id, p.owner_id)
    LEFT JOIN users u ON u.id = t.reporter_user_id
    LEFT JOIN users a ON a.id = t.assigned_to
    ${sqlWhere}
    ORDER BY CASE WHEN t.priority = 'urgent' AND t.status != 'closed' THEN 0 ELSE 1 END, t.updated_at DESC
    LIMIT 120
  `).all(...params) as Array<Record<string, unknown>>;

  const msgStmt = db.prepare('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY id ASC');
  const enriched = tickets.map((tk) => {
    const msgs = (msgStmt.all(tk.id) as Array<Record<string, unknown>>).map((m) => ({
      ...m,
      attachments: safeJson<AttachmentMeta[]>(m.attachments_json, []),
    }));
    return { ...tk, messages: msgs };
  });

  const staffAgents = db.prepare(`
    SELECT id, name, role FROM users
    WHERE role IN ('owner_admin', 'manager', 'support', 'sales', 'editor') AND is_active = 1
    ORDER BY name ASC
  `).all();

  res.json({ items: enriched, staff_agents: staffAgents });
});

const patchTicketSchema = z.object({
  status: z.enum(['open', 'in_progress', 'answered', 'closed']).optional(),
  priority: z.enum(['normal', 'urgent']).optional(),
  assigned_to: z.number().int().positive().nullable().optional(),
});

crmPhase4Router.patch('/support/tickets/:id', requirePermission('ticket.reply'), (req: AuthedRequest, res) => {
  const tid = Number(req.params.id);
  const parsed = patchTicketSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'مقادیر وضعیت یا ارجاع تیکت نامعتبر است.' });
    return;
  }

  const tk = db.prepare('SELECT id, status, priority, assigned_to, subject FROM tickets WHERE id = ?').get(tid) as
    | { id: number; status: string; priority: string; assigned_to: number | null; subject: string }
    | undefined;
  if (!tk) {
    res.status(404).json({ error: 'تیکت یافت نشد.' });
    return;
  }

  const nextStatus = parsed.data.status ?? tk.status;
  const nextPriority = parsed.data.priority ?? tk.priority;
  const nextAssigned = parsed.data.assigned_to !== undefined ? parsed.data.assigned_to : tk.assigned_to;

  db.prepare(`
    UPDATE tickets
    SET status = ?, priority = ?, assigned_to = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(nextStatus, nextPriority, nextAssigned, tid);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'ticket_updated',
    refType: 'ticket',
    refId: tid,
    details: `به‌روزرسانی تیکت #${tid} (${tk.subject})`,
    diff: {
      before: { status: tk.status, priority: tk.priority, assigned_to: tk.assigned_to },
      after: { status: nextStatus, priority: nextPriority, assigned_to: nextAssigned },
    },
    ip: getClientIp(req),
  });

  res.json({ ok: true, message: 'تغییرات تیکت با موفقیت ذخیره شد.' });
});

const staffReplySchema = z.object({
  body: z.string().trim().min(2, 'متن پاسخ الزامی است.').max(4000),
  status: z.enum(['open', 'in_progress', 'answered', 'closed']).default('answered'),
  attachments: z.array(attachmentInputSchema).max(MAX_ATTACHMENTS_PER_MESSAGE).optional().default([]),
});

crmPhase4Router.post('/support/tickets/:id/reply', requirePermission('ticket.reply'), (req: AuthedRequest, res) => {
  const tid = Number(req.params.id);
  const parsed = staffReplySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات پاسخ نامعتبر است.' });
    return;
  }

  const tk = db.prepare('SELECT id, owner_id, subject FROM tickets WHERE id = ?').get(tid) as
    | { id: number; owner_id: number | null; subject: string }
    | undefined;
  if (!tk) {
    res.status(404).json({ error: 'تیکت یافت نشد.' });
    return;
  }

  // Validate all attachments upfront (magic bytes + size) before writing anything
  const decodedFiles: Array<{ originalName: string; buffer: Buffer }> = [];
  for (const att of parsed.data.attachments) {
    const dec = decodeBase64AttachmentInput(att);
    if (!dec.ok) {
      res.status(400).json({ error: dec.error });
      return;
    }
    const check = inspectAttachmentMagicBytes(dec.buffer);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    decodedFiles.push({ originalName: dec.originalName, buffer: dec.buffer });
  }

  const msgInfo = db.prepare(`
    INSERT INTO ticket_messages (ticket_id, sender_user_id, sender_role, sender_name, body, attachments_json)
    VALUES (?, ?, 'admin', ?, ?, '[]')
  `).run(tid, req.user!.id, req.user!.name, parsed.data.body);
  const messageId = Number(msgInfo.lastInsertRowid);

  const savedMetas: AttachmentMeta[] = [];
  for (const f of decodedFiles) {
    const saved = saveSecureAttachment({
      ticketId: tid,
      ticketMessageId: messageId,
      ownerId: tk.owner_id,
      uploadedByUserId: req.user!.id,
      filename: f.originalName,
      buffer: f.buffer,
    });
    if (saved.ok) savedMetas.push(saved.meta);
  }

  if (savedMetas.length > 0) {
    db.prepare('UPDATE ticket_messages SET attachments_json = ? WHERE id = ?').run(JSON.stringify(savedMetas), messageId);
  }

  db.prepare(`UPDATE tickets SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(parsed.data.status, tid);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'ticket_replied',
    refType: 'ticket',
    refId: tid,
    details: `پاسخ کارشناس به تیکت #${tid} (${savedMetas.length} ضمیمه)`,
    ip: getClientIp(req),
  });

  res.status(201).json({ ok: true, message_id: messageId, attachments: savedMetas, message: 'پاسخ پشتیبانی ثبت شد.' });
});

// ============================================================================
// 2. Structured Violation Reports (target, reason, status, decision, decided_by)
// ============================================================================

crmPhase4Router.get('/reports', requirePermission('report.decide'), (req, res) => {
  const status = String(req.query.status || '').trim();
  const targetType = String(req.query.target_type || '').trim();

  const where: string[] = [];
  const params: unknown[] = [];
  if (['open', 'reviewing', 'resolved', 'dismissed'].includes(status)) {
    where.push('r.status = ?');
    params.push(status);
  }
  if (['place', 'review', 'offer', 'branch'].includes(targetType)) {
    where.push('r.target_type = ?');
    params.push(targetType);
  }

  const sqlWhere = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const items = db.prepare(`
    SELECT r.*, p.title AS place_title, p.slug AS place_slug, p.visibility_status AS place_visibility,
           d.name AS decider_name
    FROM violation_reports r
    LEFT JOIN places p ON p.id = r.place_id
    LEFT JOIN users d ON d.id = r.decided_by
    ${sqlWhere}
    ORDER BY CASE WHEN r.status IN ('open', 'reviewing') THEN 0 ELSE 1 END, r.id DESC
    LIMIT 150
  `).all(...params);

  res.json({ items });
});

const decideReportSchema = z.object({
  status: z.enum(['reviewing', 'resolved', 'dismissed']),
  decision: z.enum([
    'none',
    'warning',
    'temp_hide_place',
    'block_place_page',
    'block_owner',
    'reject_review',
    'deactivate_offer',
    'dismissed',
  ]),
  decision_note: z.string().trim().max(1000).optional().default(''),
  hidden_until: z.string().trim().max(20).optional().default(''),
});

crmPhase4Router.post('/reports/:id/decide', requirePermission('report.decide'), (req: AuthedRequest, res) => {
  const reportId = Number(req.params.id);
  const parsed = decideReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'تصمیم یا وضعیت انتخاب‌شده برای گزارش تخلف نامعتبر است.' });
    return;
  }

  const rep = db.prepare('SELECT * FROM violation_reports WHERE id = ?').get(reportId) as
    | {
        id: number;
        uuid: string;
        target_type: string;
        target_id: number;
        place_id: number | null;
        ticket_id: number | null;
        status: string;
      }
    | undefined;
  if (!rep) {
    res.status(404).json({ error: 'گزارش تخلف یافت نشد.' });
    return;
  }

  const { status, decision, decision_note, hidden_until } = parsed.data;
  let enforcementSummary = '';

  db.transaction(() => {
    // Apply target enforcement atomically when requested
    if (decision === 'temp_hide_place' && rep.place_id) {
      db.prepare(`
        UPDATE places
        SET visibility_status = 'temp_hidden', is_visible = 0, publish_status = 'pending',
            visibility_notice = ?, hidden_until = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(decision_note || 'مخفی موقت به دلیل بررسی گزارش تخلف', hidden_until, rep.place_id);
      enforcementSummary = 'صفحه کسب‌وکار موقتاً مخفی شد.';
    } else if (decision === 'block_place_page' && rep.place_id) {
      db.prepare(`
        UPDATE places
        SET visibility_status = 'page_blocked', is_visible = 0, publish_status = 'blocked',
            visibility_notice = ?, hidden_until = '', updated_at = datetime('now')
        WHERE id = ?
      `).run(decision_note || 'صفحه نمایشی به دلیل تخلف مسدود شد.', rep.place_id);
      enforcementSummary = 'صفحه نمایشی کسب‌وکار مسدود شد.';
    } else if (decision === 'block_owner' && rep.place_id) {
      const pl = db.prepare('SELECT owner_id, title FROM places WHERE id = ?').get(rep.place_id) as
        | { owner_id: number | null; title: string }
        | undefined;
      if (pl?.owner_id) {
        db.prepare(`
          UPDATE owners
          SET is_blocked = 1, status = 'blocked', block_note = ?, public_block_notice = ?,
              blocked_at = datetime('now'), blocked_by = ?
          WHERE id = ?
        `).run(
          decision_note || `مسدودی در پی گزارش تخلف #${rep.id}`,
          decision_note || 'مسدودی پرونده به دلیل گزارش تخلف تاییدشده',
          req.user!.id,
          pl.owner_id
        );
        enforcementSummary = `پرونده مالک «${pl.title}» مسدود گردید.`;
      }
    } else if (decision === 'reject_review' && rep.target_type === 'review') {
      const rev = db.prepare('SELECT place_id FROM reviews WHERE id = ?').get(rep.target_id) as { place_id: number } | undefined;
      if (rev) {
        db.prepare(`
          UPDATE reviews
          SET status = 'rejected', moderated_by = ?, moderated_at = datetime('now'), moderation_note = ?
          WHERE id = ?
        `).run(req.user!.id, decision_note || 'رد شده در بررسی گزارش تخلف', rep.target_id);
        recomputePlaceRating(rev.place_id);
        enforcementSummary = 'دیدگاه گزارش‌شده رد و از نمایش عمومی حذف شد.';
      }
    } else if (decision === 'deactivate_offer' && rep.target_type === 'offer') {
      db.prepare(`UPDATE offers SET status = 'rejected' WHERE id = ?`).run(rep.target_id);
      enforcementSummary = 'تخفیف گزارش‌شده غیرفعال شد.';
    }

    db.prepare(`
      UPDATE violation_reports
      SET status = ?, decision = ?, decision_note = ?, decided_by = ?, decided_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ?
    `).run(status, decision, decision_note, req.user!.id, rep.id);

    if (rep.ticket_id) {
      const nextTkStatus = status === 'resolved' || status === 'dismissed' ? 'closed' : 'in_progress';
      db.prepare(`UPDATE tickets SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(nextTkStatus, rep.ticket_id);
      db.prepare(`
        INSERT INTO ticket_messages (ticket_id, sender_user_id, sender_role, sender_name, body)
        VALUES (?, ?, 'admin', ?, ?)
      `).run(
        rep.ticket_id,
        req.user!.id,
        req.user!.name,
        `تصمیم نهایی گزارش تخلف ثبت شد (${decision}). ${enforcementSummary} ${decision_note}`.trim()
      );
    }
  })();

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'violation_report_decided',
    refType: 'violation_report',
    refId: rep.uuid || rep.id,
    details: `تصمیم «${decision}» برای گزارش #${rep.id} (${rep.target_type}:${rep.target_id})`,
    diff: { status, decision, decision_note, enforcementSummary },
    ip: getClientIp(req),
  });

  res.json({
    ok: true,
    message: `تصمیم گزارش تخلف ثبت شد. ${enforcementSummary}`.trim(),
  });
});

// ============================================================================
// 3. Reviews Moderation (pending / approved / rejected + moderator audit)
// ============================================================================

crmPhase4Router.get('/moderation/reviews', requirePermission('review.moderate'), (req, res) => {
  const status = String(req.query.status || '').trim();
  const q = String(req.query.q || '').trim();

  const where: string[] = [];
  const params: unknown[] = [];
  if (['pending', 'approved', 'rejected'].includes(status)) {
    where.push('r.status = ?');
    params.push(status);
  }
  if (q) {
    where.push('(r.author_name LIKE ? OR r.body LIKE ? OR p.title LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  const sqlWhere = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const items = db.prepare(`
    SELECT r.*, p.title AS place_title, p.slug AS place_slug, m.name AS moderator_name
    FROM reviews r
    INNER JOIN places p ON p.id = r.place_id
    LEFT JOIN users m ON m.id = r.moderated_by
    ${sqlWhere}
    ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.id DESC
    LIMIT 150
  `).all(...params);

  res.json({ items });
});

const moderateReviewSchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected']),
  moderation_note: z.string().trim().max(500).optional().default(''),
});

crmPhase4Router.patch('/moderation/reviews/:id', requirePermission('review.moderate'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = moderateReviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'وضعیت تایید/رد دیدگاه نامعتبر است.' });
    return;
  }

  const row = db.prepare('SELECT id, place_id, status FROM reviews WHERE id = ?').get(id) as
    | { id: number; place_id: number; status: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'دیدگاه یافت نشد.' });
    return;
  }

  db.prepare(`
    UPDATE reviews
    SET status = ?, moderated_by = ?, moderated_at = datetime('now'), moderation_note = ?
    WHERE id = ?
  `).run(parsed.data.status, req.user!.id, parsed.data.moderation_note, id);

  recomputePlaceRating(row.place_id);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'review_moderated',
    refType: 'review',
    refId: id,
    details: `تغییر وضعیت دیدگاه #${id} به ${parsed.data.status}`,
    diff: { before: row.status, after: parsed.data.status, note: parsed.data.moderation_note },
    ip: getClientIp(req),
  });

  res.json({ ok: true, message: 'وضعیت دیدگاه به‌روزرسانی و امتیاز کسب‌وکار بازمحاسبه شد.' });
});

// ============================================================================
// 4. Timed Offers Management (place_id, title, description, code, starts_at, ends_at, status)
// ============================================================================

crmPhase4Router.get('/offers', requirePermission('offer.manage'), (req, res) => {
  const status = String(req.query.status || '').trim();
  const whereSql = ['active', 'paused', 'expired', 'rejected'].includes(status) ? 'WHERE o.status = ?' : '';
  const params = whereSql ? [status] : [];

  const items = db.prepare(`
    SELECT o.*, p.title AS place_title, p.slug AS place_slug, ow.brand_name AS owner_brand
    FROM offers o
    INNER JOIN places p ON p.id = o.place_id
    LEFT JOIN owners ow ON ow.id = o.owner_id
    ${whereSql}
    ORDER BY o.id DESC
    LIMIT 150
  `).all(...params);

  const placesPicker = db.prepare('SELECT id, title, owner_id FROM places ORDER BY title ASC LIMIT 300').all();
  res.json({ items, places_picker: placesPicker });
});

const adminOfferSchema = z.object({
  place_id: z.coerce.number().int().positive(),
  title: z.string().trim().min(3).max(160),
  discount_label: z.string().trim().min(2).max(60),
  coupon_code: z.string().trim().max(40).optional().default(''),
  offer_scope: z.enum(['in_person', 'online', 'both']).default('in_person'),
  description: z.string().trim().max(800).optional().default(''),
  starts_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ends_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(['active', 'paused', 'expired', 'rejected']).default('active'),
});

crmPhase4Router.post('/offers', requirePermission('offer.manage'), (req: AuthedRequest, res) => {
  const parsed = adminOfferSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات پیشنهاد تخفیف نامعتبر است.' });
    return;
  }
  if (parsed.data.ends_at < parsed.data.starts_at) {
    res.status(400).json({ error: 'تاریخ پایان تخفیف نمی‌تواند پیش از تاریخ شروع باشد.' });
    return;
  }

  const place = db.prepare('SELECT id, owner_id, title FROM places WHERE id = ?').get(parsed.data.place_id) as
    | { id: number; owner_id: number | null; title: string }
    | undefined;
  if (!place) {
    res.status(404).json({ error: 'کسب‌وکار انتخاب‌شده یافت نشد.' });
    return;
  }

  let ownerId = place.owner_id;
  if (!ownerId) {
    const firstOwner = db.prepare('SELECT id FROM owners ORDER BY id ASC LIMIT 1').get() as { id: number } | undefined;
    ownerId = firstOwner?.id || 1;
  }

  const uuid = crypto.randomUUID();
  const info = db.prepare(`
    INSERT INTO offers (
      uuid, owner_id, place_id, title, discount_label, coupon_code, offer_scope,
      description, starts_at, ends_at, expires_at, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uuid,
    ownerId,
    place.id,
    parsed.data.title,
    parsed.data.discount_label,
    parsed.data.coupon_code.toUpperCase(),
    parsed.data.offer_scope,
    parsed.data.description,
    parsed.data.starts_at,
    parsed.data.ends_at,
    parsed.data.ends_at,
    parsed.data.status
  );

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'offer_created',
    refType: 'offer',
    refId: uuid,
    details: `ثبت پیشنهاد «${parsed.data.title}» برای «${place.title}»`,
    ip: getClientIp(req),
  });

  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid), uuid, message: 'پیشنهاد تخفیف ثبت شد.' });
});

const patchOfferSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  discount_label: z.string().trim().min(2).max(60).optional(),
  coupon_code: z.string().trim().max(40).optional(),
  description: z.string().trim().max(800).optional(),
  starts_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  ends_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(['active', 'paused', 'expired', 'rejected']).optional(),
});

crmPhase4Router.patch('/offers/:id', requirePermission('offer.manage'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = patchOfferSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات تخفیف نامعتبر است.' });
    return;
  }
  const existing = db.prepare('SELECT * FROM offers WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'پیشنهاد یافت نشد.' });
    return;
  }

  const nextStarts = parsed.data.starts_at ?? String(existing.starts_at || new Date().toISOString().slice(0, 10));
  const nextEnds = parsed.data.ends_at ?? String(existing.ends_at || existing.expires_at);
  if (nextEnds < nextStarts) {
    res.status(400).json({ error: 'تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد.' });
    return;
  }

  db.prepare(`
    UPDATE offers
    SET title = ?, discount_label = ?, coupon_code = ?, description = ?,
        starts_at = ?, ends_at = ?, expires_at = ?, status = ?
    WHERE id = ?
  `).run(
    parsed.data.title ?? existing.title,
    parsed.data.discount_label ?? existing.discount_label,
    parsed.data.coupon_code !== undefined ? parsed.data.coupon_code.toUpperCase() : existing.coupon_code,
    parsed.data.description ?? existing.description,
    nextStarts,
    nextEnds,
    nextEnds,
    parsed.data.status ?? existing.status,
    id
  );

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'offer_updated',
    refType: 'offer',
    refId: id,
    details: `به‌روزرسانی پیشنهاد #${id} (${parsed.data.status || existing.status})`,
    ip: getClientIp(req),
  });

  res.json({ ok: true, message: 'تغییرات پیشنهاد تخفیف ذخیره شد.' });
});

crmPhase4Router.delete('/offers/:id', requirePermission('offer.manage'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM offers WHERE id = ?').run(id);
  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'offer_deleted',
    refType: 'offer',
    refId: id,
    details: `حذف پیشنهاد #${id}`,
    ip: getClientIp(req),
  });
  res.json({ ok: true, message: 'پیشنهاد تخفیف حذف شد.' });
});

// ============================================================================
// 5. Editorial Content CMS: Articles, Events & Place Collections (content.manage)
// ============================================================================

crmPhase4Router.get('/editorial/overview', requirePermission('content.manage'), (_req, res) => {
  const articles = db.prepare(`
    SELECT a.*, p.title AS related_place_title
    FROM articles a
    LEFT JOIN places p ON p.id = a.related_place_id
    ORDER BY a.id DESC LIMIT 100
  `).all();

  const events = db.prepare(`
    SELECT e.*, p.title AS related_place_title
    FROM events e
    LEFT JOIN places p ON p.id = e.related_place_id
    ORDER BY e.event_date DESC, e.id DESC LIMIT 100
  `).all();

  const collections = (db.prepare('SELECT * FROM collections ORDER BY id DESC LIMIT 100').all() as Array<Record<string, unknown>>).map(
    (c) => ({
      ...c,
      place_ids: safeJson<number[]>(c.place_ids_json, []),
    })
  );

  const placesPicker = db.prepare('SELECT id, title, slug FROM places ORDER BY title ASC LIMIT 300').all();

  res.json({ articles, events, collections, places_picker: placesPicker });
});

// --- Articles ---
const articleSchema = z.object({
  title: z.string().trim().min(3).max(200),
  slug: z.string().trim().max(120).optional().default(''),
  excerpt: z.string().trim().max(500).optional().default(''),
  body: z.string().trim().min(10).max(20000),
  category_label: z.string().trim().min(2).max(60).default('مجله شهری'),
  read_minutes: z.coerce.number().int().min(1).max(60).default(4),
  related_place_id: z.coerce.number().int().positive().nullable().optional().default(null),
  status: z.enum(['draft', 'published']).default('published'),
});

crmPhase4Router.post('/editorial/articles', requirePermission('content.manage'), (req: AuthedRequest, res) => {
  const parsed = articleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات مقاله نامعتبر است.' });
    return;
  }
  const slug = parsed.data.slug || makeSlug(parsed.data.title, 'article');
  const uuid = crypto.randomUUID();
  const info = db.prepare(`
    INSERT INTO articles (uuid, slug, title, excerpt, body, category_label, read_minutes, related_place_id, status, author_user_id, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(
    uuid,
    slug,
    parsed.data.title,
    parsed.data.excerpt,
    parsed.data.body,
    parsed.data.category_label,
    parsed.data.read_minutes,
    parsed.data.related_place_id,
    parsed.data.status,
    req.user!.id
  );

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'editorial_article_created',
    refType: 'article',
    refId: uuid,
    details: `انتشار/ایجاد مقاله «${parsed.data.title}» (${parsed.data.status})`,
    ip: getClientIp(req),
  });

  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid), uuid, slug, message: 'مقاله با موفقیت ثبت شد.' });
});

crmPhase4Router.put('/editorial/articles/:id', requirePermission('content.manage'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = articleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات مقاله نامعتبر است.' });
    return;
  }
  const existing = db.prepare('SELECT id, uuid FROM articles WHERE id = ?').get(id) as { id: number; uuid: string | null } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'مقاله یافت نشد.' });
    return;
  }

  db.prepare(`
    UPDATE articles
    SET title = ?, excerpt = ?, body = ?, category_label = ?, read_minutes = ?,
        related_place_id = ?, status = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    parsed.data.title,
    parsed.data.excerpt,
    parsed.data.body,
    parsed.data.category_label,
    parsed.data.read_minutes,
    parsed.data.related_place_id,
    parsed.data.status,
    id
  );

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'editorial_article_updated',
    refType: 'article',
    refId: existing.uuid || id,
    details: `ویرایش مقاله «${parsed.data.title}»`,
    ip: getClientIp(req),
  });

  res.json({ ok: true, message: 'تغییرات مقاله ذخیره شد.' });
});

crmPhase4Router.delete('/editorial/articles/:id', requirePermission('content.manage'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM articles WHERE id = ?').run(id);
  res.json({ ok: true, message: 'مقاله حذف شد.' });
});

// --- Events ---
const eventSchema = z.object({
  title: z.string().trim().min(3).max(200),
  slug: z.string().trim().max(120).optional().default(''),
  excerpt: z.string().trim().max(500).optional().default(''),
  description: z.string().trim().max(10000).optional().default(''),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'تاریخ رویداد باید در قالب YYYY-MM-DD باشد.'),
  location: z.string().trim().min(2).max(200),
  status: z.enum(['upcoming', 'ongoing', 'ended']).default('upcoming'),
  publish_status: z.enum(['draft', 'published']).default('published'),
  related_place_id: z.coerce.number().int().positive().nullable().optional().default(null),
});

crmPhase4Router.post('/editorial/events', requirePermission('content.manage'), (req: AuthedRequest, res) => {
  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات رویداد نامعتبر است.' });
    return;
  }
  const slug = parsed.data.slug || makeSlug(parsed.data.title, 'event');
  const uuid = crypto.randomUUID();
  const info = db.prepare(`
    INSERT INTO events (uuid, slug, title, excerpt, description, event_date, location, status, publish_status, related_place_id, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(
    uuid,
    slug,
    parsed.data.title,
    parsed.data.excerpt,
    parsed.data.description,
    parsed.data.event_date,
    parsed.data.location,
    parsed.data.status,
    parsed.data.publish_status,
    parsed.data.related_place_id
  );

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'editorial_event_created',
    refType: 'event',
    refId: uuid,
    details: `ایجاد رویداد «${parsed.data.title}»`,
    ip: getClientIp(req),
  });

  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid), uuid, slug, message: 'رویداد جدید ثبت شد.' });
});

crmPhase4Router.put('/editorial/events/:id', requirePermission('content.manage'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات رویداد نامعتبر است.' });
    return;
  }
  const existing = db.prepare('SELECT id FROM events WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'رویداد یافت نشد.' });
    return;
  }

  db.prepare(`
    UPDATE events
    SET title = ?, excerpt = ?, description = ?, event_date = ?, location = ?,
        status = ?, publish_status = ?, related_place_id = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    parsed.data.title,
    parsed.data.excerpt,
    parsed.data.description,
    parsed.data.event_date,
    parsed.data.location,
    parsed.data.status,
    parsed.data.publish_status,
    parsed.data.related_place_id,
    id
  );

  res.json({ ok: true, message: 'تغییرات رویداد ذخیره شد.' });
});

crmPhase4Router.delete('/editorial/events/:id', requirePermission('content.manage'), (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM events WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true, message: 'رویداد حذف شد.' });
});

// --- Collections (curated lists linked to places) ---
const collectionSchema = z.object({
  title: z.string().trim().min(3).max(160),
  slug: z.string().trim().max(120).optional().default(''),
  subtitle: z.string().trim().max(240).optional().default(''),
  description: z.string().trim().max(3000).optional().default(''),
  place_ids: z.array(z.coerce.number().int().positive()).max(50).default([]),
  status: z.enum(['draft', 'published']).default('published'),
});

crmPhase4Router.post('/editorial/collections', requirePermission('content.manage'), (req: AuthedRequest, res) => {
  const parsed = collectionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات مجموعه نامعتبر است.' });
    return;
  }
  const slug = parsed.data.slug || makeSlug(parsed.data.title, 'collection');
  const uuid = crypto.randomUUID();
  const uniqueIds = Array.from(new Set(parsed.data.place_ids));

  const info = db.prepare(`
    INSERT INTO collections (uuid, slug, title, subtitle, description, place_ids_json, status, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(uuid, slug, parsed.data.title, parsed.data.subtitle, parsed.data.description, JSON.stringify(uniqueIds), parsed.data.status);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'editorial_collection_created',
    refType: 'collection',
    refId: uuid,
    details: `ایجاد مجموعه «${parsed.data.title}» (${uniqueIds.length} مکان مرتبط)`,
    ip: getClientIp(req),
  });

  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid), uuid, slug, message: 'مجموعه جدید ثبت شد.' });
});

crmPhase4Router.put('/editorial/collections/:id', requirePermission('content.manage'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = collectionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات مجموعه نامعتبر است.' });
    return;
  }
  const existing = db.prepare('SELECT id FROM collections WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'مجموعه یافت نشد.' });
    return;
  }
  const uniqueIds = Array.from(new Set(parsed.data.place_ids));

  db.prepare(`
    UPDATE collections
    SET title = ?, subtitle = ?, description = ?, place_ids_json = ?, status = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(parsed.data.title, parsed.data.subtitle, parsed.data.description, JSON.stringify(uniqueIds), parsed.data.status, id);

  res.json({ ok: true, message: 'تغییرات مجموعه ذخیره شد.' });
});

crmPhase4Router.delete('/editorial/collections/:id', requirePermission('content.manage'), (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM collections WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true, message: 'مجموعه حذف شد.' });
});
