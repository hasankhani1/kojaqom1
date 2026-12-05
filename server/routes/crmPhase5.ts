import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  AUTOMATION_TRIGGER_EVENTS,
  AUTOMATION_TRIGGER_SET,
  runScheduledAutomationCycle,
} from '../automation.ts';
import { db, logAudit } from '../db.ts';
import { AuthedRequest, getClientIp, requirePermission } from '../middleware.ts';
import { enqueueSms, processSmsQueue } from '../sms.ts';
import {
  encryptWebhookSecret,
  enqueueWebhookEvent,
  processWebhookDeliveries,
  validateOutboundWebhookUrl,
  WEBHOOK_EVENT_SET,
  WEBHOOK_EVENT_TYPES,
} from '../webhooks.ts';

function safeJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function csvSafeCell(v: unknown): string {
  let s = String(v ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export const crmPhase5Router = Router();

// ============================================================================
// 1. SMS Templates, Send Queue & Masked Logs (sms.send)
// ============================================================================

crmPhase5Router.get('/sms/overview', requirePermission('sms.send'), (_req, res) => {
  const templates = db.prepare('SELECT * FROM sms_templates ORDER BY id ASC').all();
  // NEVER return raw recipient_e164 in UI responses; always expose recipient_masked only
  const queue = db.prepare(`
    SELECT id, recipient_masked, template_code, rendered_body, status,
           attempt_count, max_attempts, next_attempt_at, last_error,
           provider_message_id, source_type, created_at, sent_at
    FROM sms_queue
    ORDER BY created_at DESC
    LIMIT 80
  `).all();

  const logs = db.prepare(`
    SELECT id, queue_id, recipient_masked, template_code, provider, status,
           provider_message_id, error_message, attempt_number, created_at
    FROM sms_logs
    ORDER BY id DESC
    LIMIT 120
  `).all();

  res.json({ templates, queue, logs });
});

const smsTemplateSchema = z.object({
  code: z.string().trim().min(2).max(60).regex(/^[a-z0-9_.-]+$/i, 'کد قالب باید حروف انگلیسی، عدد یا _ باشد.'),
  title: z.string().trim().min(2).max(120),
  body_template: z.string().trim().min(5).max(800),
  provider_pattern: z.string().trim().max(80).optional().default(''),
  is_active: z.boolean().optional().default(true),
});

crmPhase5Router.post('/sms/templates', requirePermission('sms.send'), (req: AuthedRequest, res) => {
  const parsed = smsTemplateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات قالب پیامک نامعتبر است.' });
    return;
  }

  db.prepare(`
    INSERT INTO sms_templates (code, title, body_template, provider_pattern, is_active, updated_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(code) DO UPDATE SET
      title = excluded.title,
      body_template = excluded.body_template,
      provider_pattern = excluded.provider_pattern,
      is_active = excluded.is_active,
      updated_at = datetime('now')
  `).run(
    parsed.data.code,
    parsed.data.title,
    parsed.data.body_template,
    parsed.data.provider_pattern,
    parsed.data.is_active ? 1 : 0
  );

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'sms_template_saved',
    refType: 'sms_template',
    refId: parsed.data.code,
    details: `ذخیره قالب پیامک «${parsed.data.title}» (${parsed.data.code})`,
    ip: getClientIp(req),
  });

  res.status(201).json({ ok: true, message: 'قالب پیامک با موفقیت ذخیره شد.' });
});

const sendSmsSchema = z.object({
  phone: z.string().trim().min(9).max(20),
  template_code: z.string().trim().max(60).optional().default(''),
  custom_body: z.string().trim().max(1000).optional().default(''),
  variables: z.record(z.string(), z.union([z.string(), z.number()])).optional().default({}),
  dispatch_now: z.boolean().optional().default(true),
});

crmPhase5Router.post('/sms/send', requirePermission('sms.send'), async (req: AuthedRequest, res) => {
  const parsed = sendSmsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات ارسال پیامک نامعتبر است.' });
    return;
  }

  const enqueued = enqueueSms({
    recipientPhone: parsed.data.phone,
    templateCode: parsed.data.template_code || undefined,
    customBody: parsed.data.custom_body || undefined,
    variables: parsed.data.variables,
    sourceType: 'manual',
    createdBy: req.user!.id,
  });

  if (!enqueued.ok) {
    res.status(400).json({ error: enqueued.error });
    return;
  }

  let dispatchStats = null;
  if (parsed.data.dispatch_now) {
    dispatchStats = await processSmsQueue(10);
  }

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'sms_enqueued',
    refType: 'sms_queue',
    refId: enqueued.queueId,
    details: `ثبت پیامک در صف برای ${enqueued.recipientMasked}`,
    ip: getClientIp(req),
  });

  res.status(201).json({
    ok: true,
    queue_id: enqueued.queueId,
    recipient_masked: enqueued.recipientMasked,
    dispatch: dispatchStats,
    message: 'پیامک در صف ارسال ثبت شد.',
  });
});

crmPhase5Router.post('/sms/process-queue', requirePermission('sms.send'), async (_req, res) => {
  const result = await processSmsQueue(30);
  res.json({ ok: true, result, message: `صف پیامک پردازش شد (${result.sent} موفق، ${result.retried} در صف تلاش مجدد، ${result.failed} ناموفق).` });
});

// ============================================================================
// 2. Outbound Webhooks (HTTPS-Only + HMAC Signature + DNS-Resolved SSRF Guard)
// ============================================================================

crmPhase5Router.get('/webhooks', requirePermission('webhook.manage'), (_req, res) => {
  const items = (
    db.prepare(`
      SELECT id, title, url, secret_hint, subscribed_events_json, is_active, created_at, updated_at
      FROM webhooks
      ORDER BY created_at DESC
    `).all() as Array<Record<string, unknown>>
  ).map((w) => ({
    ...w,
    subscribed_events: safeJson<string[]>(w.subscribed_events_json, []),
  }));

  const deliveries = db.prepare(`
    SELECT d.id, d.webhook_id, w.title AS webhook_title, d.event_type, d.status,
           d.http_status, d.response_excerpt, d.attempt_count, d.max_attempts,
           d.last_error, d.created_at, d.delivered_at
    FROM webhook_deliveries d
    INNER JOIN webhooks w ON w.id = d.webhook_id
    ORDER BY d.created_at DESC
    LIMIT 100
  `).all();

  res.json({ items, deliveries, event_types: WEBHOOK_EVENT_TYPES });
});

const webhookSchema = z.object({
  title: z.string().trim().min(2).max(120),
  url: z.string().trim().min(10).max(500),
  secret: z.string().trim().min(12, 'کلید امضای HMAC باید حداقل ۱۲ کاراکتر باشد.').max(200).optional(),
  subscribed_events: z.array(z.string()).min(1, 'حداقل یک رویداد باید انتخاب شود.'),
  is_active: z.boolean().optional().default(true),
});

crmPhase5Router.post('/webhooks', requirePermission('webhook.manage'), async (req: AuthedRequest, res) => {
  const parsed = webhookSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات وب‌هوک نامعتبر است.' });
    return;
  }

  const invalidEvents = parsed.data.subscribed_events.filter((e) => !WEBHOOK_EVENT_SET.has(e));
  if (invalidEvents.length > 0) {
    res.status(400).json({ error: `رویداد نامعتبر: ${invalidEvents.join(', ')}` });
    return;
  }

  // Strict HTTPS + DNS-resolved SSRF check on create!
  const urlCheck = await validateOutboundWebhookUrl(parsed.data.url);
  if (!urlCheck.ok) {
    res.status(400).json({ error: urlCheck.error, code: 'SSRF_BLOCKED' });
    return;
  }

  const plainSecret = parsed.data.secret || `whsec_${crypto.randomBytes(24).toString('hex')}`;
  const { ciphertextJson, hint } = encryptWebhookSecret(plainSecret);
  const id = crypto.randomUUID();

  db.prepare(`
    INSERT INTO webhooks (id, title, url, secret_ciphertext, secret_hint, subscribed_events_json, is_active, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    parsed.data.title,
    urlCheck.normalizedUrl,
    ciphertextJson,
    hint,
    JSON.stringify(Array.from(new Set(parsed.data.subscribed_events))),
    parsed.data.is_active ? 1 : 0,
    req.user!.id
  );

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'webhook_created',
    refType: 'webhook',
    refId: id,
    details: `ثبت وب‌هوک «${parsed.data.title}» (${urlCheck.normalizedUrl})`,
    ip: getClientIp(req),
  });

  res.status(201).json({
    ok: true,
    id,
    secret_once: parsed.data.secret ? undefined : plainSecret,
    secret_hint: hint,
    message: 'وب‌هوک خروجی ثبت شد. کلید امضای HMAC فقط همین یک‌بار قابل مشاهده است.',
  });
});

crmPhase5Router.patch('/webhooks/:id', requirePermission('webhook.manage'), async (req: AuthedRequest, res) => {
  const id = String(req.params.id || '').trim();
  const existing = db.prepare('SELECT * FROM webhooks WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'وب‌هوک یافت نشد.' });
    return;
  }

  let nextUrl = String(existing.url);
  if (req.body?.url && String(req.body.url).trim() !== nextUrl) {
    const check = await validateOutboundWebhookUrl(String(req.body.url));
    if (!check.ok) {
      res.status(400).json({ error: check.error, code: 'SSRF_BLOCKED' });
      return;
    }
    nextUrl = check.normalizedUrl;
  }

  let nextEventsJson = String(existing.subscribed_events_json);
  if (Array.isArray(req.body?.subscribed_events)) {
    const evs = (req.body.subscribed_events as string[]).filter((e) => WEBHOOK_EVENT_SET.has(e));
    if (evs.length === 0) {
      res.status(400).json({ error: 'حداقل یک رویداد معتبر انتخاب کنید.' });
      return;
    }
    nextEventsJson = JSON.stringify(Array.from(new Set(evs)));
  }

  const nextActive = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : Number(existing.is_active);
  const nextTitle = req.body?.title ? String(req.body.title).trim().slice(0, 120) : String(existing.title);

  db.prepare(`
    UPDATE webhooks
    SET title = ?, url = ?, subscribed_events_json = ?, is_active = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(nextTitle, nextUrl, nextEventsJson, nextActive, id);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'webhook_updated',
    refType: 'webhook',
    refId: id,
    details: `به‌روزرسانی وب‌هوک «${nextTitle}»`,
    ip: getClientIp(req),
  });

  res.json({ ok: true, message: 'تنظیمات وب‌هوک به‌روزرسانی شد.' });
});

crmPhase5Router.delete('/webhooks/:id', requirePermission('webhook.manage'), (req: AuthedRequest, res) => {
  const id = String(req.params.id || '').trim();
  db.prepare('DELETE FROM webhooks WHERE id = ?').run(id);
  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'webhook_deleted',
    refType: 'webhook',
    refId: id,
    details: `حذف وب‌هوک ${id}`,
    ip: getClientIp(req),
  });
  res.json({ ok: true, message: 'وب‌هوک حذف شد.' });
});

crmPhase5Router.post('/webhooks/:id/test', requirePermission('webhook.manage'), async (req: AuthedRequest, res) => {
  const id = String(req.params.id || '').trim();
  const wh = db.prepare('SELECT id, title FROM webhooks WHERE id = ?').get(id) as { id: string; title: string } | undefined;
  if (!wh) {
    res.status(404).json({ error: 'وب‌هوک یافت نشد.' });
    return;
  }

  const ids = enqueueWebhookEvent(
    'task.created',
    { test_ping: true, triggered_by: req.user!.name, webhook_title: wh.title },
    wh.id
  );
  const result = await processWebhookDeliveries(10);
  res.json({ ok: true, delivery_ids: ids, result, message: 'درخواست آزمایشی وب‌هوک ارسال شد.' });
});

// ============================================================================
// 3. Automation Rules Engine (Event -> Conditions -> Actions)
// ============================================================================

crmPhase5Router.get('/automations', requirePermission('automation.manage'), (_req, res) => {
  const rules = (db.prepare('SELECT * FROM automation_rules ORDER BY created_at DESC').all() as Array<Record<string, unknown>>).map(
    (r) => ({
      ...r,
      conditions: safeJson<Record<string, unknown>>(r.conditions_json, {}),
      actions: safeJson<Array<Record<string, unknown>>>(r.actions_json, []),
    })
  );

  const recentRuns = (
    db.prepare(`
      SELECT ar.*, r.name AS rule_name
      FROM automation_runs ar
      INNER JOIN automation_rules r ON r.id = ar.rule_id
      ORDER BY ar.id DESC
      LIMIT 60
    `).all() as Array<Record<string, unknown>>
  ).map((run) => ({
    ...run,
    summary: safeJson<Array<Record<string, unknown>>>(run.summary_json, []),
  }));

  const templates = db.prepare('SELECT code, title FROM sms_templates WHERE is_active = 1 ORDER BY id ASC').all();
  const webhooks = db.prepare('SELECT id, title FROM webhooks WHERE is_active = 1 ORDER BY title ASC').all();
  const staff = db
    .prepare(`SELECT id, name, role FROM users WHERE role IN ('owner_admin', 'manager', 'content_manager', 'researcher', 'translator', 'media_editor', 'sales', 'support', 'editor') AND is_active = 1 ORDER BY name ASC`)
    .all();

  res.json({
    rules,
    recent_runs: recentRuns,
    trigger_events: AUTOMATION_TRIGGER_EVENTS,
    sms_templates: templates,
    webhooks,
    staff,
  });
});

const automationActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('send_sms'), template_code: z.string().trim().min(1).max(60) }),
  z.object({ type: z.literal('trigger_webhook'), webhook_id: z.string().trim().max(80).optional() }),
  z.object({
    type: z.literal('create_task'),
    title_template: z.string().trim().min(2).max(180),
    description_template: z.string().trim().max(800).optional(),
    due_in_hours: z.coerce.number().int().min(1).max(1440).optional().default(24),
    priority: z.enum(['low', 'normal', 'high', 'urgent']).optional().default('normal'),
    assign_to_user_id: z.coerce.number().int().positive().nullable().optional(),
  }),
  z.object({ type: z.literal('assign_lead'), user_id: z.coerce.number().int().positive() }),
]);

const automationRuleSchema = z.object({
  name: z.string().trim().min(2).max(140),
  trigger_event: z.string().refine((v) => AUTOMATION_TRIGGER_SET.has(v), 'رویداد انتخاب‌شده نامعتبر است.'),
  conditions: z
    .object({
      source: z.string().trim().max(40).optional(),
      stage_code: z.string().trim().max(60).optional(),
      min_priority_score: z.coerce.number().int().min(0).max(100).optional(),
      days_before_expiry: z.coerce.number().int().refine((v) => [1, 3, 7].includes(v), 'بازه انقضا باید ۷، ۳ یا ۱ روز باشد.').optional(),
      unanswered_hours: z.coerce.number().int().min(1).max(720).optional(),
      min_amount_toman: z.coerce.number().int().min(0).optional(),
      submitter_type: z.enum(['public', 'steward']).optional(),
      kind_code: z.string().trim().max(60).optional(),
    })
    .optional()
    .default({}),
  actions: z.array(automationActionSchema).min(1, 'حداقل یک اقدام برای قانون اتوماسیون انتخاب کنید.').max(6),
  is_active: z.boolean().optional().default(true),
});

crmPhase5Router.post('/automations', requirePermission('automation.manage'), (req: AuthedRequest, res) => {
  const parsed = automationRuleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات قانون اتوماسیون نامعتبر است.' });
    return;
  }

  const id = crypto.randomUUID();
  db.prepare(`
    INSERT INTO automation_rules (id, name, trigger_event, conditions_json, actions_json, is_active, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    parsed.data.name,
    parsed.data.trigger_event,
    JSON.stringify(parsed.data.conditions),
    JSON.stringify(parsed.data.actions),
    parsed.data.is_active ? 1 : 0,
    req.user!.id
  );

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'automation_rule_created',
    refType: 'automation_rule',
    refId: id,
    details: `ایجاد قانون اتوماسیون «${parsed.data.name}» روی ${parsed.data.trigger_event}`,
    ip: getClientIp(req),
  });

  res.status(201).json({ ok: true, id, message: 'قانون اتوماسیون با موفقیت ثبت شد.' });
});

crmPhase5Router.patch('/automations/:id', requirePermission('automation.manage'), (req: AuthedRequest, res) => {
  const id = String(req.params.id || '').trim();
  const existing = db.prepare('SELECT * FROM automation_rules WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'قانون اتوماسیون یافت نشد.' });
    return;
  }

  const nextActive = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : Number(existing.is_active);
  const nextName = req.body?.name ? String(req.body.name).trim().slice(0, 140) : String(existing.name);

  db.prepare(`UPDATE automation_rules SET name = ?, is_active = ?, updated_at = datetime('now') WHERE id = ?`).run(
    nextName,
    nextActive,
    id
  );

  res.json({ ok: true, message: 'وضعیت قانون اتوماسیون به‌روزرسانی شد.' });
});

crmPhase5Router.delete('/automations/:id', requirePermission('automation.manage'), (req: AuthedRequest, res) => {
  const id = String(req.params.id || '').trim();
  db.prepare('DELETE FROM automation_rules WHERE id = ?').run(id);
  res.json({ ok: true, message: 'قانون اتوماسیون حذف شد.' });
});

crmPhase5Router.post('/automations/run-cycle', requirePermission('automation.manage'), async (_req, res) => {
  const report = await runScheduledAutomationCycle();
  res.json({
    ok: true,
    report,
    message: 'چرخه زمان‌بندی اتوماسیون، صف پیامک و وب‌هوک‌ها اجرا شد.',
  });
});

// ============================================================================
// 4. Follow-up Tasks (tasks) — task.manage
// ============================================================================

crmPhase5Router.get('/tasks', requirePermission('task.manage'), (req: AuthedRequest, res) => {
  const status = String(req.query.status || '').trim();
  const assignedTo = String(req.query.assigned_to || '').trim();
  const entityType = String(req.query.entity_type || '').trim();

  const where: string[] = [];
  const params: unknown[] = [];

  if (['open', 'in_progress', 'done', 'cancelled'].includes(status)) {
    where.push('t.status = ?');
    params.push(status);
  }
  if (assignedTo === 'mine') {
    where.push('t.assigned_to = ?');
    params.push(req.user!.id);
  } else if (/^\d+$/.test(assignedTo)) {
    where.push('t.assigned_to = ?');
    params.push(Number(assignedTo));
  }
  if (['lead', 'owner', 'place', 'ticket', 'general'].includes(entityType)) {
    where.push('t.entity_type = ?');
    params.push(entityType);
  }

  const sqlWhere = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const items = db.prepare(`
    SELECT t.*, a.name AS assignee_name, c.name AS creator_name
    FROM tasks t
    LEFT JOIN users a ON a.id = t.assigned_to
    LEFT JOIN users c ON c.id = t.created_by
    ${sqlWhere}
    ORDER BY
      CASE WHEN t.status IN ('open', 'in_progress') THEN 0 ELSE 1 END,
      t.due_at ASC
    LIMIT 150
  `).all(...params);

  const staff = db
    .prepare(`SELECT id, name, role FROM users WHERE role IN ('owner_admin', 'manager', 'sales', 'support', 'editor') AND is_active = 1 ORDER BY name ASC`)
    .all();

  res.json({ items, staff });
});

const taskCreateSchema = z.object({
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().max(1500).optional().default(''),
  entity_type: z.enum(['lead', 'owner', 'place', 'ticket', 'general']).default('general'),
  entity_id: z.string().trim().max(80).optional().default(''),
  assigned_to: z.coerce.number().int().positive().nullable().optional(),
  due_at: z.string().trim().min(8).max(40),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
});

crmPhase5Router.post('/tasks', requirePermission('task.manage'), (req: AuthedRequest, res) => {
  const parsed = taskCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات وظیفه پیگیری نامعتبر است.' });
    return;
  }

  const dueDate = new Date(parsed.data.due_at);
  if (Number.isNaN(dueDate.getTime())) {
    res.status(400).json({ error: 'تاریخ سررسید وظیفه نامعتبر است.' });
    return;
  }

  const id = crypto.randomUUID();
  const assignee = parsed.data.assigned_to !== undefined ? parsed.data.assigned_to : req.user!.id;

  db.prepare(`
    INSERT INTO tasks (id, title, description, entity_type, entity_id, assigned_to, created_by, due_at, priority, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open')
  `).run(
    id,
    parsed.data.title,
    parsed.data.description,
    parsed.data.entity_type,
    parsed.data.entity_id,
    assignee,
    req.user!.id,
    dueDate.toISOString(),
    parsed.data.priority
  );

  enqueueWebhookEvent('task.created', {
    task_id: id,
    title: parsed.data.title,
    entity_type: parsed.data.entity_type,
    entity_id: parsed.data.entity_id,
    assigned_to: assignee,
    due_at: dueDate.toISOString(),
  });

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'task_created',
    refType: 'task',
    refId: id,
    details: `ایجاد وظیفه «${parsed.data.title}»`,
    ip: getClientIp(req),
  });

  res.status(201).json({ ok: true, id, message: 'وظیفه پیگیری ثبت شد.' });
});

const taskPatchSchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  description: z.string().trim().max(1500).optional(),
  assigned_to: z.coerce.number().int().positive().nullable().optional(),
  due_at: z.string().trim().min(8).max(40).optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
  status: z.enum(['open', 'in_progress', 'done', 'cancelled']).optional(),
});

crmPhase5Router.patch('/tasks/:id', requirePermission('task.manage'), (req: AuthedRequest, res) => {
  const id = String(req.params.id || '').trim();
  const parsed = taskPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات به‌روزرسانی وظیفه نامعتبر است.' });
    return;
  }

  const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'وظیفه یافت نشد.' });
    return;
  }

  let nextDue = String(existing.due_at);
  if (parsed.data.due_at) {
    const d = new Date(parsed.data.due_at);
    if (Number.isNaN(d.getTime())) {
      res.status(400).json({ error: 'تاریخ سررسید نامعتبر است.' });
      return;
    }
    nextDue = d.toISOString();
  }

  const nextStatus = parsed.data.status ?? String(existing.status);
  const completedAt =
    nextStatus === 'done'
      ? existing.completed_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
      : null;

  db.prepare(`
    UPDATE tasks
    SET title = ?, description = ?, assigned_to = ?, due_at = ?, priority = ?,
        status = ?, completed_at = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    parsed.data.title ?? existing.title,
    parsed.data.description ?? existing.description,
    parsed.data.assigned_to !== undefined ? parsed.data.assigned_to : existing.assigned_to,
    nextDue,
    parsed.data.priority ?? existing.priority,
    nextStatus,
    completedAt,
    id
  );

  res.json({ ok: true, message: 'وظیفه پیگیری به‌روزرسانی شد.' });
});

crmPhase5Router.delete('/tasks/:id', requirePermission('task.manage'), (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM tasks WHERE id = ?').run(String(req.params.id || '').trim());
  res.json({ ok: true, message: 'وظیفه حذف شد.' });
});

// ============================================================================
// 5. Analytics Reports & CSV Export (report.view)
// ============================================================================

function parseDateRange(fromRaw: unknown, toRaw: unknown): { fromDate: string; toDate: string; fromTs: string; toTs: string } {
  const today = new Date().toISOString().slice(0, 10);
  const defaultFrom = new Date(Date.now() - 30 * 86400 * 1000).toISOString().slice(0, 10);

  const fromDate = /^\d{4}-\d{2}-\d{2}$/.test(String(fromRaw || '').trim())
    ? String(fromRaw).trim()
    : defaultFrom;
  const toDate = /^\d{4}-\d{2}-\d{2}$/.test(String(toRaw || '').trim())
    ? String(toRaw).trim()
    : today;

  return {
    fromDate,
    toDate,
    fromTs: `${fromDate} 00:00:00`,
    toTs: `${toDate} 23:59:59`,
  };
}

function buildAnalyticsReport(fromRaw: unknown, toRaw: unknown) {
  const range = parseDateRange(fromRaw, toRaw);

  // 1) Lead Conversion & Funnel
  const leadSummary = db.prepare(`
    SELECT
      COUNT(*) AS total_leads,
      SUM(CASE WHEN status = 'won' OR converted_owner_id IS NOT NULL THEN 1 ELSE 0 END) AS won_leads,
      SUM(CASE WHEN status = 'lost' THEN 1 ELSE 0 END) AS lost_leads,
      SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_leads,
      ROUND(COALESCE(AVG(priority_score), 0), 1) AS avg_priority_score
    FROM leads
    WHERE substr(replace(created_at, 'T', ' '), 1, 19) BETWEEN ? AND ?
  `).get(range.fromTs, range.toTs) as {
    total_leads: number;
    won_leads: number;
    lost_leads: number;
    open_leads: number;
    avg_priority_score: number;
  };

  const conversionRate =
    leadSummary.total_leads > 0
      ? Math.round(((leadSummary.won_leads || 0) / leadSummary.total_leads) * 1000) / 10
      : 0;

  const byStage = db.prepare(`
    SELECT ps.code, ps.title AS title_fa, ps.sort_order, COUNT(l.id) AS count
    FROM pipeline_stages ps
    LEFT JOIN leads l ON l.stage_id = ps.id AND substr(replace(l.created_at, 'T', ' '), 1, 19) BETWEEN ? AND ?
    GROUP BY ps.id
    ORDER BY ps.sort_order ASC
  `).all(range.fromTs, range.toTs);

  // 2) Leads Breakdown by Source, Category, Neighborhood
  const bySource = db.prepare(`
    SELECT COALESCE(NULLIF(source, ''), 'form') AS source,
           COUNT(*) AS total,
           SUM(CASE WHEN status = 'won' OR converted_owner_id IS NOT NULL THEN 1 ELSE 0 END) AS won
    FROM leads
    WHERE substr(replace(created_at, 'T', ' '), 1, 19) BETWEEN ? AND ?
    GROUP BY source
    ORDER BY total DESC
  `).all(range.fromTs, range.toTs);

  const byCategory = db.prepare(`
    SELECT COALESCE(c.name, 'دسته‌بندی نشده') AS category_name,
           COUNT(l.id) AS total,
           SUM(CASE WHEN l.status = 'won' OR l.converted_owner_id IS NOT NULL THEN 1 ELSE 0 END) AS won
    FROM leads l
    LEFT JOIN categories c ON c.id = l.category_id
    WHERE substr(replace(l.created_at, 'T', ' '), 1, 19) BETWEEN ? AND ?
    GROUP BY l.category_id
    ORDER BY total DESC
    LIMIT 15
  `).all(range.fromTs, range.toTs);

  const byNeighborhood = db.prepare(`
    SELECT COALESCE(n.name, 'نامشخص') AS neighborhood_name,
           COUNT(l.id) AS total,
           SUM(CASE WHEN l.status = 'won' OR l.converted_owner_id IS NOT NULL THEN 1 ELSE 0 END) AS won
    FROM leads l
    LEFT JOIN neighborhoods n ON n.id = l.neighborhood_id
    WHERE substr(replace(l.created_at, 'T', ' '), 1, 19) BETWEEN ? AND ?
    GROUP BY l.neighborhood_id
    ORDER BY total DESC
    LIMIT 15
  `).all(range.fromTs, range.toTs);

  // 3) Periodic Revenue (from verified paid transactions + legacy payments if any)
  const revenueSummary = db.prepare(`
    SELECT
      COUNT(*) AS paid_count,
      COALESCE(SUM(amount_toman), 0) AS total_toman,
      ROUND(COALESCE(AVG(amount_toman), 0), 0) AS avg_order_toman
    FROM transactions
    WHERE status = 'paid'
      AND substr(replace(COALESCE(paid_at, created_at), 'T', ' '), 1, 19) BETWEEN ? AND ?
  `).get(range.fromTs, range.toTs) as {
    paid_count: number;
    total_toman: number;
    avg_order_toman: number;
  };

  const revenueByDay = db.prepare(`
    SELECT substr(COALESCE(paid_at, created_at), 1, 10) AS day,
           COUNT(*) AS tx_count,
           COALESCE(SUM(amount_toman), 0) AS amount_toman
    FROM transactions
    WHERE status = 'paid'
      AND substr(replace(COALESCE(paid_at, created_at), 'T', ' '), 1, 19) BETWEEN ? AND ?
    GROUP BY day
    ORDER BY day ASC
  `).all(range.fromTs, range.toTs);

  const revenueByPlan = db.prepare(`
    SELECT pl.title AS plan_title, pl.code AS plan_code,
           COUNT(t.id) AS tx_count,
           COALESCE(SUM(t.amount_toman), 0) AS amount_toman
    FROM transactions t
    INNER JOIN plans pl ON pl.id = t.plan_id
    WHERE t.status = 'paid'
      AND substr(replace(COALESCE(t.paid_at, t.created_at), 'T', ' '), 1, 19) BETWEEN ? AND ?
    GROUP BY t.plan_id
    ORDER BY amount_toman DESC
  `).all(range.fromTs, range.toTs);

  // 4) Staff Performance (Leads assigned/won, tasks completed, ticket replies)
  const staffPerformance = db.prepare(`
    SELECT
      u.id, u.name, u.role,
      (SELECT COUNT(*) FROM leads l WHERE l.assigned_to = u.id AND substr(replace(l.created_at, 'T', ' '), 1, 19) BETWEEN ? AND ?) AS assigned_leads,
      (SELECT COUNT(*) FROM leads l WHERE l.assigned_to = u.id AND (l.status = 'won' OR l.converted_owner_id IS NOT NULL) AND substr(replace(l.created_at, 'T', ' '), 1, 19) BETWEEN ? AND ?) AS won_leads,
      (SELECT COUNT(*) FROM tasks tk WHERE tk.assigned_to = u.id AND tk.status = 'done' AND substr(replace(COALESCE(tk.completed_at, tk.updated_at), 'T', ' '), 1, 19) BETWEEN ? AND ?) AS tasks_done,
      (SELECT COUNT(*) FROM tasks tk WHERE tk.assigned_to = u.id AND tk.status IN ('open', 'in_progress')) AS tasks_open,
      (SELECT COUNT(*) FROM ticket_messages tm WHERE tm.sender_user_id = u.id AND tm.sender_role = 'admin' AND substr(replace(tm.created_at, 'T', ' '), 1, 19) BETWEEN ? AND ?) AS ticket_replies
    FROM users u
    WHERE u.role IN ('owner_admin', 'manager', 'content_manager', 'researcher', 'translator', 'media_editor', 'sales', 'support', 'editor')
      AND u.is_active = 1
    ORDER BY won_leads DESC, tasks_done DESC, ticket_replies DESC
  `).all(
    range.fromTs, range.toTs,
    range.fromTs, range.toTs,
    range.fromTs, range.toTs,
    range.fromTs, range.toTs
  );

  // 5) Ticket First Response Time (FRT in minutes)
  const frtRow = db.prepare(`
    SELECT
      COUNT(*) AS tickets_with_reply,
      ROUND(AVG((julianday(first_reply_at) - julianday(ticket_created_at)) * 24.0 * 60.0), 1) AS avg_frt_minutes
    FROM (
      SELECT
        t.id,
        t.created_at AS ticket_created_at,
        (SELECT MIN(m.created_at) FROM ticket_messages m WHERE m.ticket_id = t.id AND m.sender_role = 'admin') AS first_reply_at
      FROM tickets t
      WHERE substr(replace(t.created_at, 'T', ' '), 1, 19) BETWEEN ? AND ?
    ) sub
    WHERE first_reply_at IS NOT NULL
  `).get(range.fromTs, range.toTs) as {
    tickets_with_reply: number;
    avg_frt_minutes: number | null;
  };

  const unansweredTicketsCount = (
    db.prepare(`
      SELECT COUNT(*) AS c
      FROM tickets t
      WHERE t.status = 'open'
        AND NOT EXISTS (SELECT 1 FROM ticket_messages m WHERE m.ticket_id = t.id AND m.sender_role = 'admin')
    `).get() as { c: number }
  ).c;

  // 6) Expiring Subscriptions (next 30 days)
  const expiringPlans = db.prepare(`
    SELECT s.id, s.ends_at,
           CAST(ceil((julianday(s.ends_at) - julianday('now'))) AS INTEGER) AS days_left,
           p.title AS place_title, o.name AS owner_name, o.brand_name AS owner_brand,
           pl.title AS plan_title, pl.price_toman
    FROM subscriptions s
    INNER JOIN places p ON p.id = s.place_id
    INNER JOIN owners o ON o.id = s.owner_id
    INNER JOIN plans pl ON pl.id = s.plan_id
    WHERE s.status = 'active'
      AND datetime(s.ends_at) > datetime('now')
      AND datetime(s.ends_at) <= datetime('now', '+30 days')
    ORDER BY datetime(s.ends_at) ASC
    LIMIT 60
  `).all();

  // 7) 3-Layer Knowledge & City Life Metrics
  const knowledgeSummary = db.prepare(`
    SELECT
      COUNT(*) AS total_knowledge_places,
      SUM(CASE WHEN editorial_status = 'published' THEN 1 ELSE 0 END) AS published_count,
      SUM(CASE WHEN editorial_status = 'in_review' THEN 1 ELSE 0 END) AS in_review_count,
      SUM(CASE WHEN editorial_status IN ('draft', 'in_research', 'approved') THEN 1 ELSE 0 END) AS in_progress_count,
      SUM(CASE WHEN editorial_status = 'published' AND (last_verified_at IS NULL OR last_verified_at < datetime('now', '-365 days')) THEN 1 ELSE 0 END) AS stale_over_12m_count
    FROM places
    WHERE content_layer = 'knowledge'
  `).get() as {
    total_knowledge_places: number;
    published_count: number;
    in_review_count: number;
    in_progress_count: number;
    stale_over_12m_count: number;
  };

  const translationCoverage = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM places WHERE content_layer = 'knowledge' AND editorial_status = 'published') AS published_knowledge,
      (SELECT COUNT(DISTINCT pt.place_id) FROM place_translations pt INNER JOIN places p ON p.id = pt.place_id WHERE p.content_layer = 'knowledge' AND p.editorial_status = 'published' AND pt.locale = 'ar' AND pt.status = 'published') AS ar_published,
      (SELECT COUNT(DISTINCT pt.place_id) FROM place_translations pt INNER JOIN places p ON p.id = pt.place_id WHERE p.content_layer = 'knowledge' AND p.editorial_status = 'published' AND pt.locale = 'en' AND pt.status = 'published') AS en_published
  `).get() as {
    published_knowledge: number;
    ar_published: number;
    en_published: number;
  };

  const cityLifeCounts = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM suggestions WHERE status IN ('submitted', 'in_review')) AS pending_suggestions,
      (SELECT COUNT(*) FROM suggestions WHERE status IN ('approved', 'applied')) AS resolved_suggestions,
      (SELECT COUNT(*) FROM routes WHERE is_published = 1) AS published_routes,
      (SELECT COUNT(*) FROM saved_trips) AS saved_trips_count
  `).get() as {
    pending_suggestions: number;
    resolved_suggestions: number;
    published_routes: number;
    saved_trips_count: number;
  };

  const knowledgeByKind = db.prepare(`
    SELECT pk.code AS kind_code, pk.title_fa AS kind_title_fa,
           COUNT(p.id) AS total,
           SUM(CASE WHEN p.editorial_status = 'published' THEN 1 ELSE 0 END) AS published,
           SUM(CASE WHEN p.editorial_status = 'published' AND (p.last_verified_at IS NULL OR p.last_verified_at < datetime('now', '-365 days')) THEN 1 ELSE 0 END) AS stale
    FROM place_kinds pk
    LEFT JOIN places p ON p.kind_id = pk.id AND p.content_layer = 'knowledge'
    WHERE pk.layer = 'knowledge'
    GROUP BY pk.id
    ORDER BY total DESC, pk.sort_order ASC
  `).all();

  // 8) Zero-Result Search Gap Insights (drives editorial & commercial growth priorities)
  const zeroResultSearches = db.prepare(`
    SELECT id, query_text, locale, layer_filter, kind_code, hit_count, last_searched_at
    FROM search_zero_results
    ORDER BY hit_count DESC, last_searched_at DESC
    LIMIT 25
  `).all();

  return {
    range: { from: range.fromDate, to: range.toDate },
    conversion: {
      ...leadSummary,
      conversion_rate_percent: conversionRate,
      by_stage: byStage,
    },
    breakdowns: {
      by_source: bySource,
      by_category: byCategory,
      by_neighborhood: byNeighborhood,
    },
    revenue: {
      ...revenueSummary,
      by_day: revenueByDay,
      by_plan: revenueByPlan,
    },
    staff_performance: staffPerformance,
    support_sla: {
      tickets_with_reply: frtRow.tickets_with_reply || 0,
      avg_first_response_minutes: frtRow.avg_frt_minutes ?? 0,
      unanswered_open_tickets: unansweredTicketsCount,
    },
    expiring_plans: expiringPlans,
    knowledge_metrics: {
      ...knowledgeSummary,
      translation_coverage: translationCoverage,
      ...cityLifeCounts,
      by_kind: knowledgeByKind,
    },
    zero_result_searches: zeroResultSearches,
  };
}

crmPhase5Router.get('/analytics/reports', requirePermission('report.view'), (req, res) => {
  const report = buildAnalyticsReport(req.query.from, req.query.to);
  res.json(report);
});

crmPhase5Router.get('/analytics/export', requirePermission('report.view'), (req, res) => {
  const section = String(req.query.section || 'revenue').trim();
  const report = buildAnalyticsReport(req.query.from, req.query.to);

  let headers: string[] = [];
  let rows: unknown[][] = [];

  if (section === 'staff') {
    headers = ['کارشناس', 'نقش', 'لیدهای محول‌شده', 'لیدهای برنده', 'وظایف تکمیل‌شده', 'وظایف باز', 'پاسخ‌های تیکت'];
    rows = (report.staff_performance as Array<Record<string, unknown>>).map((s) => [
      s.name,
      s.role,
      s.assigned_leads,
      s.won_leads,
      s.tasks_done,
      s.tasks_open,
      s.ticket_replies,
    ]);
  } else if (section === 'expiring') {
    headers = ['کسب‌وکار', 'مالک', 'پلن', 'تاریخ انقضا (UTC)', 'روز باقی‌مانده', 'مبلغ پلن (تومان)'];
    rows = (report.expiring_plans as Array<Record<string, unknown>>).map((e) => [
      e.place_title,
      e.owner_brand || e.owner_name,
      e.plan_title,
      e.ends_at,
      e.days_left,
      e.price_toman,
    ]);
  } else if (section === 'sources') {
    headers = ['منبع جذب لید', 'تعداد کل', 'تبدیل‌شده / برنده'];
    rows = (report.breakdowns.by_source as Array<Record<string, unknown>>).map((b) => [b.source, b.total, b.won]);
  } else if (section === 'zero_results') {
    headers = ['عبارت جست‌وجوی بی‌نتیجه', 'زبان', 'فیلتر لایه', 'فیلتر نوع', 'تعداد تکرار', 'آخرین جست‌وجو (UTC)'];
    rows = (report.zero_result_searches as Array<Record<string, unknown>>).map((z) => [
      z.query_text,
      z.locale,
      z.layer_filter || 'همه',
      z.kind_code || 'همه',
      z.hit_count,
      z.last_searched_at,
    ]);
  } else if (section === 'knowledge') {
    headers = ['کد نوع', 'عنوان نوع در مرجع دانش', 'تعداد کل', 'منتشرشده', 'نیازمند بازبینی (>۱۲ ماه)'];
    rows = (report.knowledge_metrics.by_kind as Array<Record<string, unknown>>).map((k) => [
      k.kind_code,
      k.kind_title_fa,
      k.total,
      k.published,
      k.stale,
    ]);
  } else {
    headers = ['تاریخ', 'تعداد تراکنش موفق', 'مبلغ کل (تومان)'];
    rows = (report.revenue.by_day as Array<Record<string, unknown>>).map((d) => [d.day, d.tx_count, d.amount_toman]);
  }

  const lines = [headers.map(csvSafeCell).join(','), ...rows.map((r) => r.map(csvSafeCell).join(','))];
  const csv = `\uFEFF${lines.join('\r\n')}`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="kojaqom-report-${section}-${report.range.from}_${report.range.to}.csv"`
  );
  res.send(csv);
});
