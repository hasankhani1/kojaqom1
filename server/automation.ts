import crypto from 'node:crypto';
import { db } from './db.ts';
import { listStaleKnowledgePlaces } from './knowledge.ts';
import { enqueueSms, processSmsQueue, renderSmsTemplate } from './sms.ts';
import { enqueueWebhookEvent, processWebhookDeliveries } from './webhooks.ts';

export const AUTOMATION_TRIGGER_EVENTS = [
  { key: 'lead.created', label_fa: 'لید جدید ثبت شد' },
  { key: 'lead.stage_changed', label_fa: 'مرحله لید تغییر کرد' },
  { key: 'subscription.expiring', label_fa: 'نزدیک شدن به انقضای پلن (۷ / ۳ / ۱ روز قبل)' },
  { key: 'ticket.unanswered', label_fa: 'تیکت بی‌پاسخ مانده است' },
  { key: 'payment.succeeded', label_fa: 'پرداخت اشتراک با موفقیت انجام شد' },
  { key: 'suggestion.submitted', label_fa: 'پیشنهاد مردمی یا متولی ثبت شد' },
  { key: 'content.published', label_fa: 'محتوای مرجع دانش منتشر شد' },
  { key: 'content.stale', label_fa: 'محتوای دانش بیش از ۱۲ ماه راستی‌آزمایی نشده' },
] as const;

export type AutomationTriggerEvent = (typeof AUTOMATION_TRIGGER_EVENTS)[number]['key'];
export const AUTOMATION_TRIGGER_SET = new Set<string>(AUTOMATION_TRIGGER_EVENTS.map((e) => e.key));

export interface AutomationConditions {
  source?: string;
  stage_code?: string;
  min_priority_score?: number;
  days_before_expiry?: number;
  unanswered_hours?: number;
  min_amount_toman?: number;
  category_id?: number;
  neighborhood_id?: number;
  submitter_type?: string;
  kind_code?: string;
}

export type AutomationAction =
  | { type: 'send_sms'; template_code: string }
  | { type: 'trigger_webhook'; webhook_id?: string }
  | {
      type: 'create_task';
      title_template: string;
      description_template?: string;
      due_in_hours?: number;
      priority?: 'low' | 'normal' | 'high' | 'urgent';
      assign_to_user_id?: number | null;
    }
  | { type: 'assign_lead'; user_id: number };

export interface CrmDomainEvent {
  eventType: AutomationTriggerEvent;
  entityType: 'lead' | 'owner' | 'place' | 'subscription' | 'ticket' | 'transaction' | 'suggestion' | 'general';
  entityId: string | number;
  dedupeScope?: string;
  recipientPhone?: string;
  assignedToUserId?: number | null;
  payload: Record<string, string | number | boolean | null | undefined>;
}

function safeJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function evaluateAutomationConditions(
  cond: AutomationConditions,
  payload: Record<string, string | number | boolean | null | undefined>
): boolean {
  if (!cond || typeof cond !== 'object') return true;

  if (cond.source && String(payload.source || '') !== cond.source) return false;
  if (cond.stage_code && String(payload.stage_code || '') !== cond.stage_code) return false;

  if (cond.min_priority_score !== undefined && cond.min_priority_score !== null) {
    const score = Number(payload.priority_score ?? 0);
    if (score < Number(cond.min_priority_score)) return false;
  }

  if (cond.days_before_expiry !== undefined && cond.days_before_expiry !== null) {
    const daysLeft = Number(payload.days_left ?? -1);
    if (daysLeft !== Number(cond.days_before_expiry)) return false;
  }

  if (cond.unanswered_hours !== undefined && cond.unanswered_hours !== null) {
    const hours = Number(payload.hours_unanswered ?? 0);
    if (hours < Number(cond.unanswered_hours)) return false;
  }

  if (cond.min_amount_toman !== undefined && cond.min_amount_toman !== null) {
    const amount = Number(payload.amount_toman ?? 0);
    if (amount < Number(cond.min_amount_toman)) return false;
  }

  if (cond.category_id && Number(payload.category_id || 0) !== Number(cond.category_id)) return false;
  if (cond.neighborhood_id && Number(payload.neighborhood_id || 0) !== Number(cond.neighborhood_id)) return false;
  if (cond.submitter_type && String(payload.submitter_type || '') !== cond.submitter_type) return false;
  if (cond.kind_code && String(payload.kind_code || '') !== cond.kind_code) return false;

  return true;
}

/**
 * Dispatches a CRM domain event:
 * 1) Enqueues outbound webhooks subscribed to this event type
 * 2) Evaluates all active automation_rules (Event -> Conditions -> Actions)
 * 3) Deduplicates runs using `dedupe_key` to prevent duplicate reminders/SMS
 */
export function emitCrmEvent(event: CrmDomainEvent): {
  webhooksQueued: number;
  rulesExecuted: number;
  tasksCreated: number;
  smsQueued: number;
} {
  let webhooksQueued = 0;
  let rulesExecuted = 0;
  let tasksCreated = 0;
  let smsQueued = 0;

  try {
    const directWh = enqueueWebhookEvent(event.eventType, {
      entity_type: event.entityType,
      entity_id: String(event.entityId),
      ...event.payload,
    });
    webhooksQueued += directWh.length;
  } catch {
    // Never block domain workflow on webhook queue failure
  }

  const rules = db
    .prepare('SELECT * FROM automation_rules WHERE trigger_event = ? AND is_active = 1 ORDER BY created_at ASC')
    .all(event.eventType) as Array<{
    id: string;
    name: string;
    conditions_json: string;
    actions_json: string;
  }>;

  const stringVars: Record<string, string | number | null | undefined> = {};
  for (const [k, v] of Object.entries(event.payload)) {
    if (typeof v === 'boolean') stringVars[k] = v ? 'بله' : 'خیر';
    else stringVars[k] = v;
  }

  for (const rule of rules) {
    const cond = safeJson<AutomationConditions>(rule.conditions_json, {});
    if (!evaluateAutomationConditions(cond, event.payload)) {
      continue;
    }

    const dedupeKey = event.dedupeScope
      ? `${rule.id}:${event.dedupeScope}`
      : `${rule.id}:${event.eventType}:${event.entityId}:${crypto.randomUUID()}`;

    const alreadyRan = db.prepare('SELECT 1 FROM automation_runs WHERE dedupe_key = ? LIMIT 1').get(dedupeKey);
    if (alreadyRan) continue;

    const actions = safeJson<AutomationAction[]>(rule.actions_json, []);
    const actionResults: Array<Record<string, unknown>> = [];

    for (const action of actions) {
      if (action.type === 'send_sms') {
        const phone = event.recipientPhone || String(event.payload.phone || event.payload.owner_phone || '');
        if (!phone) {
          actionResults.push({ type: 'send_sms', ok: false, reason: 'missing_phone' });
          continue;
        }
        const q = enqueueSms({
          recipientPhone: phone,
          templateCode: action.template_code,
          variables: stringVars,
          sourceType: 'automation',
          sourceId: rule.id,
        });
        if (q.ok) {
          smsQueued++;
          actionResults.push({ type: 'send_sms', ok: true, queue_id: q.queueId, recipient: q.recipientMasked });
        } else {
          actionResults.push({ type: 'send_sms', ok: false, reason: q.error });
        }
      } else if (action.type === 'trigger_webhook') {
        const ids = enqueueWebhookEvent(
          event.eventType,
          {
            automation_rule: rule.name,
            entity_type: event.entityType,
            entity_id: String(event.entityId),
            ...event.payload,
          },
          action.webhook_id || undefined
        );
        webhooksQueued += ids.length;
        actionResults.push({ type: 'trigger_webhook', ok: true, deliveries: ids.length });
      } else if (action.type === 'create_task') {
        const taskId = crypto.randomUUID();
        const title = renderSmsTemplate(action.title_template || `پیگیری: ${rule.name}`, stringVars).slice(0, 180);
        const description = renderSmsTemplate(action.description_template || '', stringVars).slice(0, 1000);
        const dueHours = Math.max(1, Math.min(24 * 60, Number(action.due_in_hours ?? 24)));
        const dueAt = new Date(Date.now() + dueHours * 3600 * 1000).toISOString();
        const assignee = action.assign_to_user_id ?? event.assignedToUserId ?? null;
        const prio = ['low', 'normal', 'high', 'urgent'].includes(String(action.priority))
          ? String(action.priority)
          : 'normal';
        const entityType = ['lead', 'owner', 'place', 'ticket', 'general'].includes(event.entityType)
          ? event.entityType
          : 'general';

        db.prepare(`
          INSERT INTO tasks (id, title, description, entity_type, entity_id, assigned_to, due_at, priority, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open')
        `).run(taskId, title, description, entityType, String(event.entityId), assignee, dueAt, prio);
        tasksCreated++;
        actionResults.push({ type: 'create_task', ok: true, task_id: taskId });
      } else if (action.type === 'assign_lead' && event.entityType === 'lead' && action.user_id) {
        const leadIdNum = Number(event.entityId);
        const staff = db
          .prepare('SELECT id, name FROM users WHERE id = ? AND is_active = 1')
          .get(action.user_id) as { id: number; name: string } | undefined;
        if (leadIdNum > 0 && staff) {
          db.prepare(`UPDATE leads SET assigned_to = ?, updated_at = datetime('now') WHERE id = ?`).run(
            staff.id,
            leadIdNum
          );
          db.prepare(`
            INSERT INTO lead_events (lead_id, actor_user_id, actor_name, event_type, note, diff_json)
            VALUES (?, NULL, ?, 'assigned', ?, ?)
          `).run(
            leadIdNum,
            `اتوماسیون: ${rule.name}`,
            `ارجاع خودکار به ${staff.name}`,
            JSON.stringify({ assigned_to: staff.id, rule_id: rule.id })
          );
          actionResults.push({ type: 'assign_lead', ok: true, assigned_to: staff.id });
        }
      }
    }

    db.prepare(`
      INSERT INTO automation_runs (rule_id, trigger_event, entity_type, entity_id, dedupe_key, status, summary_json)
      VALUES (?, ?, ?, ?, ?, 'executed', ?)
    `).run(rule.id, event.eventType, event.entityType, String(event.entityId), dedupeKey, JSON.stringify(actionResults));
    rulesExecuted++;
  }

  return { webhooksQueued, rulesExecuted, tasksCreated, smsQueued };
}

/**
 * Periodic / On-Demand Scanner (cPanel compatible — no external cron daemon required):
 * 1) Scans active subscriptions expiring in 7, 3, or 1 day(s) -> emits `subscription.expiring`
 * 2) Scans open unanswered tickets -> emits `ticket.unanswered`
 * 3) Flushes due SMS queue & outbound webhook deliveries
 */
export async function runScheduledAutomationCycle(): Promise<{
  expiringMatches: number;
  unansweredTicketMatches: number;
  staleKnowledgeMatches: number;
  sms: { processed: number; sent: number; retried: number; failed: number };
  webhooks: { processed: number; delivered: number; retried: number; failed: number; blockedSsrf: number };
}> {
  let expiringMatches = 0;
  let unansweredTicketMatches = 0;
  let staleKnowledgeMatches = 0;

  // 1) Scan active subscriptions expiring within 1..7 days (specifically 7, 3, 1 day windows)
  const expiringSubs = db.prepare(`
    SELECT s.id, s.owner_id, s.place_id, s.ends_at,
           o.name AS owner_name, o.phone AS owner_phone,
           p.title AS place_title,
           pl.title AS plan_title
    FROM subscriptions s
    INNER JOIN owners o ON o.id = s.owner_id
    INNER JOIN places p ON p.id = s.place_id
    INNER JOIN plans pl ON pl.id = s.plan_id
    WHERE s.status = 'active'
      AND s.ends_at > datetime('now')
      AND s.ends_at <= datetime('now', '+8 days')
  `).all() as Array<{
    id: string;
    owner_id: number;
    place_id: number;
    ends_at: string;
    owner_name: string;
    owner_phone: string;
    place_title: string;
    plan_title: string;
  }>;

  const nowMs = Date.now();
  for (const sub of expiringSubs) {
    const endsMs = new Date(sub.ends_at).getTime();
    if (Number.isNaN(endsMs)) continue;
    const daysLeft = Math.ceil((endsMs - nowMs) / 86400000);
    if (daysLeft === 7 || daysLeft === 3 || daysLeft === 1) {
      const res = emitCrmEvent({
        eventType: 'subscription.expiring',
        entityType: 'subscription',
        entityId: sub.id,
        dedupeScope: `sub:${sub.id}:d${daysLeft}`,
        recipientPhone: sub.owner_phone,
        payload: {
          subscription_id: sub.id,
          owner_id: sub.owner_id,
          owner_name: sub.owner_name,
          place_id: sub.place_id,
          place_title: sub.place_title,
          plan_title: sub.plan_title,
          days_left: daysLeft,
          ends_at: sub.ends_at,
        },
      });
      if (res.rulesExecuted > 0 || res.webhooksQueued > 0) expiringMatches++;
    }
  }

  // 2) Scan open tickets with ZERO admin replies yet
  const unansweredTickets = db.prepare(`
    SELECT t.id, t.subject, t.owner_id, t.assigned_to, t.created_at,
           o.name AS owner_name, o.phone AS owner_phone
    FROM tickets t
    LEFT JOIN owners o ON o.id = t.owner_id
    WHERE t.status = 'open'
      AND NOT EXISTS (
        SELECT 1 FROM ticket_messages m
        WHERE m.ticket_id = t.id AND m.sender_role = 'admin'
      )
    LIMIT 100
  `).all() as Array<{
    id: number;
    subject: string;
    owner_id: number | null;
    assigned_to: number | null;
    created_at: string;
    owner_name: string | null;
    owner_phone: string | null;
  }>;

  const todayTag = new Date().toISOString().slice(0, 10);
  for (const tk of unansweredTickets) {
    const createdMs = new Date(tk.created_at.includes('T') ? tk.created_at : `${tk.created_at.replace(' ', 'T')}Z`).getTime();
    if (Number.isNaN(createdMs)) continue;
    const hoursUnanswered = Math.floor((nowMs - createdMs) / 3600000);
    if (hoursUnanswered < 1) continue;
    const res = emitCrmEvent({
      eventType: 'ticket.unanswered',
      entityType: 'ticket',
      entityId: tk.id,
      dedupeScope: `tk:${tk.id}:${todayTag}`,
      recipientPhone: tk.owner_phone || undefined,
      assignedToUserId: tk.assigned_to,
      payload: {
        ticket_id: tk.id,
        subject: tk.subject,
        owner_name: tk.owner_name || 'کاربر',
        hours_unanswered: hoursUnanswered,
      },
    });
    if (res.rulesExecuted > 0 || res.webhooksQueued > 0) unansweredTicketMatches++;
  }

  // 2b) Scan published knowledge places whose verification is older than 12 months (>365 days)
  const monthTag = new Date().toISOString().slice(0, 7);
  const stalePlaces = listStaleKnowledgePlaces(db);
  for (const sp of stalePlaces) {
    const placeId = Number(sp.id);
    const res = emitCrmEvent({
      eventType: 'content.stale',
      entityType: 'place',
      entityId: placeId,
      dedupeScope: `stale:${placeId}:${monthTag}`,
      payload: {
        place_id: placeId,
        place_slug: String(sp.slug || ''),
        place_title: String(sp.title || ''),
        kind_code: String(sp.kind_code || ''),
        kind_title_fa: String(sp.kind_title_fa || ''),
        last_verified_at: sp.last_verified_at ? String(sp.last_verified_at) : 'هرگز',
      },
    });
    if (res.rulesExecuted > 0 || res.webhooksQueued > 0) staleKnowledgeMatches++;
  }

  // 3) Flush SMS & Webhook queues
  const sms = await processSmsQueue(25);
  const webhooks = await processWebhookDeliveries(25);

  return { expiringMatches, unansweredTicketMatches, staleKnowledgeMatches, sms, webhooks };
}

let workerTimer: NodeJS.Timeout | null = null;

export function startPhase5BackgroundWorkers(): void {
  if (workerTimer) return;
  workerTimer = setInterval(() => {
    void runScheduledAutomationCycle().catch(() => {
      // Background worker errors are logged via queue rows; never crash process
    });
  }, 5 * 60 * 1000);
  if (typeof workerTimer.unref === 'function') {
    workerTimer.unref();
  }
}
