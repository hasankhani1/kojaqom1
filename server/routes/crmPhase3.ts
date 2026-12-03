import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db, logAudit, runMaintenanceSweep } from '../db.ts';
import {
  AuthedRequest,
  csvCell,
  getClientIp,
  noStoreCache,
  requirePermission,
} from '../middleware.ts';
import {
  getPlanWithFeatures,
  handleGatewayCallback,
  listPaymentGatewayStatuses,
  listPlansWithFeatures,
  PaymentGatewayCode,
  runPaymentRecoveryCycle,
  verifyAndFinalizeTransaction,
} from '../payments.ts';

export const crmPhase3Router = Router();

// ============================================================================
// 1. Plans & Features Matrix Management (plan.read / plan.manage)
// ============================================================================

const planFeatureSchema = z.object({
  feature_key: z.string().trim().min(2).max(60).regex(/^[a-z0-9_]+$/i, 'کلید قابلیت باید حروف انگلیسی و زیرخط باشد.'),
  feature_label: z.string().trim().min(2).max(120),
  feature_value: z.string().trim().min(1).max(120),
});

const upsertPlanSchema = z.object({
  code: z.string().trim().min(2).max(60).regex(/^[a-z0-9_]+$/i, 'کد پلن فقط شامل حروف انگلیسی، عدد و زیرخط است.').optional(),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().default(''),
  place_scope: z.enum(['physical', 'online', 'all']).default('all'),
  tier_level: z.enum(['free', 'featured', 'vip']).default('featured'),
  price_toman: z.number().int().min(0).max(500_000_000),
  duration_days: z.number().int().min(1).max(1095),
  is_active: z.boolean().default(true),
  sort_order: z.number().int().min(0).max(999).default(10),
  features: z.array(planFeatureSchema).max(30).optional(),
});

crmPhase3Router.get('/plans', requirePermission('plan.read'), (_req, res) => {
  res.json({ items: listPlansWithFeatures(false) });
});

crmPhase3Router.post('/plans', requirePermission('plan.manage'), (req: AuthedRequest, res) => {
  const parsed = upsertPlanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات پلن نامعتبر است.' });
    return;
  }

  const code = (parsed.data.code || `plan_${crypto.randomBytes(3).toString('hex')}`).toLowerCase();
  const exists = db.prepare('SELECT id FROM plans WHERE code = ?').get(code);
  if (exists) {
    res.status(409).json({ error: 'پلنی با این کد قبلاً ثبت شده است.' });
    return;
  }

  const uuid = crypto.randomUUID();
  const planId = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO plans (uuid, code, title, description, place_scope, tier_level, price_toman, duration_days, is_active, sort_order, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(
      uuid,
      code,
      parsed.data.title,
      parsed.data.description,
      parsed.data.place_scope,
      parsed.data.tier_level,
      parsed.data.price_toman,
      parsed.data.duration_days,
      parsed.data.is_active ? 1 : 0,
      parsed.data.sort_order
    );
    const id = Number(info.lastInsertRowid);

    if (parsed.data.features && parsed.data.features.length > 0) {
      const insFeat = db.prepare(`
        INSERT OR REPLACE INTO plan_features (plan_id, feature_key, feature_label, feature_value)
        VALUES (?, ?, ?, ?)
      `);
      for (const f of parsed.data.features) {
        insFeat.run(id, f.feature_key, f.feature_label, f.feature_value);
      }
    }
    return id;
  })();

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'plan_created',
    refType: 'plan',
    refId: uuid,
    details: `ایجاد پلن «${parsed.data.title}» (${parsed.data.price_toman} تومان / ${parsed.data.duration_days} روز)`,
    diff: { code, price_toman: parsed.data.price_toman, duration_days: parsed.data.duration_days },
    ip: getClientIp(req),
  });

  res.status(201).json({ ok: true, plan: getPlanWithFeatures(planId), message: 'پلن جدید با موفقیت ثبت شد.' });
});

crmPhase3Router.put('/plans/:id', requirePermission('plan.manage'), (req: AuthedRequest, res) => {
  const planId = Number(req.params.id);
  const existing = getPlanWithFeatures(planId);
  if (!existing) {
    res.status(404).json({ error: 'پلن مورد نظر یافت نشد.' });
    return;
  }

  const parsed = upsertPlanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات پلن نامعتبر است.' });
    return;
  }

  db.transaction(() => {
    db.prepare(`
      UPDATE plans
      SET title = ?, description = ?, place_scope = ?, tier_level = ?,
          price_toman = ?, duration_days = ?, is_active = ?, sort_order = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      parsed.data.title,
      parsed.data.description,
      parsed.data.place_scope,
      parsed.data.tier_level,
      parsed.data.price_toman,
      parsed.data.duration_days,
      parsed.data.is_active ? 1 : 0,
      parsed.data.sort_order,
      planId
    );

    if (parsed.data.features) {
      db.prepare('DELETE FROM plan_features WHERE plan_id = ?').run(planId);
      const insFeat = db.prepare(`
        INSERT INTO plan_features (plan_id, feature_key, feature_label, feature_value)
        VALUES (?, ?, ?, ?)
      `);
      for (const f of parsed.data.features) {
        insFeat.run(planId, f.feature_key, f.feature_label, f.feature_value);
      }
    }
  })();

  const updated = getPlanWithFeatures(planId);

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'plan_updated',
    refType: 'plan',
    refId: existing.uuid || planId,
    details: `ویرایش پلن «${parsed.data.title}» (${parsed.data.price_toman} تومان / ${parsed.data.duration_days} روز)`,
    diff: {
      before: { price_toman: existing.price_toman, duration_days: existing.duration_days, is_active: existing.is_active },
      after: { price_toman: parsed.data.price_toman, duration_days: parsed.data.duration_days, is_active: parsed.data.is_active },
    },
    ip: getClientIp(req),
  });

  res.json({ ok: true, plan: updated, message: 'تغییرات پلن و ماتریس قابلیت‌ها ذخیره شد.' });
});

// ============================================================================
// 2. Transactions, Subscriptions & 48h Recovery (payment.read / payment.manage)
// ============================================================================

crmPhase3Router.get('/billing/transactions', requirePermission('payment.read'), (req, res) => {
  runMaintenanceSweep();
  const status = String(req.query.status || '').trim();
  const gateway = String(req.query.gateway || '').trim();
  const q = String(req.query.q || '').trim();
  const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 100));

  const where: string[] = [];
  const params: unknown[] = [];
  if (['pending', 'verify_pending', 'paid', 'failed', 'expired'].includes(status)) {
    where.push('t.status = ?');
    params.push(status);
  }
  if (['zarinpal', 'zibal'].includes(gateway)) {
    where.push('t.gateway = ?');
    params.push(gateway);
  }
  if (q) {
    where.push('(t.invoice_number LIKE ? OR t.ref_id LIKE ? OR t.authority LIKE ? OR p.title LIKE ? OR o.name LIKE ? OR o.brand_name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like, like, like);
  }

  const sqlWhere = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const items = db.prepare(`
    SELECT t.id, t.invoice_number, t.owner_id, t.place_id, t.plan_id, t.amount_toman, t.gateway,
           t.authority, t.status, t.ref_id, t.card_pan_masked, t.verify_attempts, t.next_verify_at,
           t.verify_deadline_at, t.last_error, t.created_at, t.paid_at, t.updated_at,
           o.name AS owner_name, o.brand_name AS owner_brand, o.phone AS owner_phone,
           p.title AS place_title, pl.title AS plan_title, pl.code AS plan_code, pl.duration_days AS plan_duration_days
    FROM transactions t
    LEFT JOIN owners o ON o.id = t.owner_id
    LEFT JOIN places p ON p.id = t.place_id
    LEFT JOIN plans pl ON pl.id = t.plan_id
    ${sqlWhere}
    ORDER BY t.created_at DESC
    LIMIT ?
  `).all(...params, limit);

  const summary = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN status = 'paid' THEN amount_toman ELSE 0 END), 0) AS total_paid_toman,
      SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid_count,
      SUM(CASE WHEN status = 'verify_pending' THEN 1 ELSE 0 END) AS verify_pending_count,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
      SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed_count,
      SUM(CASE WHEN status = 'expired' THEN 1 ELSE 0 END) AS expired_count,
      (SELECT COUNT(*) FROM subscriptions WHERE status = 'active' AND ends_at > datetime('now')) AS active_subscriptions
    FROM transactions
  `).get();

  res.json({
    items,
    gateways: listPaymentGatewayStatuses(),
    summary,
  });
});

crmPhase3Router.post('/billing/transactions/:id/reverify', requirePermission('payment.manage'), async (req: AuthedRequest, res) => {
  const txId = String(req.params.id || '').trim();
  if (!txId) {
    res.status(400).json({ error: 'شناسه تراکنش الزامی است.' });
    return;
  }

  try {
    const result = await verifyAndFinalizeTransaction({
      transactionId: txId,
      actor: {
        userId: req.user!.id,
        role: req.user!.role,
        name: req.user!.name,
        ip: getClientIp(req),
      },
    });
    res.json({ ok: result.status === 'paid', ...result });
  } catch (err) {
    const status = (err as { status?: number })?.status || 500;
    res.status(status).json({ error: err instanceof Error ? err.message : 'خطا در استعلام مجدد تراکنش.' });
  }
});

crmPhase3Router.post('/billing/recovery/run', requirePermission('payment.manage'), async (req: AuthedRequest, res) => {
  const report = await runPaymentRecoveryCycle();
  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'payment_recovery_manual_run',
    refType: 'billing',
    refId: 'recovery_worker',
    details: `اجرای دستی سرویس بازیابی پرداخت‌ها: بازیابی ${report.recoveredPaidCount}، تلاش مجدد ${report.retriedCount}، انقضای pending ${report.expiredPendingCount}`,
    diff: report,
    ip: getClientIp(req),
  });
  res.json({
    ok: true,
    ...report,
    message: `چرخه بازیابی اجرا شد (بازیابی موفق: ${report.recoveredPaidCount}، بررسی مجدد: ${report.retriedCount}، منقضی‌شده: ${report.expiredPendingCount + report.expiredVerifyPendingCount}).`,
  });
});

crmPhase3Router.get('/billing/subscriptions', requirePermission('payment.read'), (req, res) => {
  runMaintenanceSweep();
  const status = String(req.query.status || '').trim();
  const whereSql = ['active', 'expired', 'cancelled'].includes(status) ? 'WHERE s.status = ?' : '';
  const params = whereSql ? [status] : [];

  const items = db.prepare(`
    SELECT s.*, o.name AS owner_name, o.brand_name AS owner_brand,
           p.title AS place_title, pl.title AS plan_title, pl.code AS plan_code, pl.price_toman,
           t.invoice_number, t.ref_id
    FROM subscriptions s
    LEFT JOIN owners o ON o.id = s.owner_id
    LEFT JOIN places p ON p.id = s.place_id
    LEFT JOIN plans pl ON pl.id = s.plan_id
    LEFT JOIN transactions t ON t.id = s.transaction_id
    ${whereSql}
    ORDER BY s.id DESC
    LIMIT 150
  `).all(...params);

  res.json({ items });
});

crmPhase3Router.patch('/billing/subscriptions/:id/cancel', requirePermission('payment.manage'), (req: AuthedRequest, res) => {
  const subId = Number(req.params.id);
  const sub = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(subId) as
    | { id: number; uuid: string; owner_id: number; place_id: number; plan_id: number; status: string }
    | undefined;
  if (!sub) {
    res.status(404).json({ error: 'اشتراک مورد نظر یافت نشد.' });
    return;
  }
  if (sub.status === 'cancelled') {
    res.json({ ok: true, message: 'این اشتراک قبلاً لغو شده است.' });
    return;
  }

  db.transaction(() => {
    db.prepare(`
      UPDATE subscriptions
      SET status = 'cancelled', cancelled_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ?
    `).run(subId);

    const otherActive = db.prepare(`
      SELECT id, plan_id, ends_at FROM subscriptions
      WHERE place_id = ? AND status = 'active' AND ends_at > datetime('now')
      ORDER BY ends_at DESC LIMIT 1
    `).get(sub.place_id) as { id: number; plan_id: number; ends_at: string } | undefined;

    if (!otherActive) {
      db.prepare(`
        UPDATE places
        SET plan_id = NULL, plan_type = 'free', plan_expires_at = NULL, promotion_expires_at = NULL,
            is_promoted = 0, is_featured = 0, updated_at = datetime('now')
        WHERE id = ?
      `).run(sub.place_id);
    } else {
      db.prepare(`
        UPDATE places
        SET plan_id = ?, plan_expires_at = ?, promotion_expires_at = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(otherActive.plan_id, otherActive.ends_at, otherActive.ends_at, sub.place_id);
    }
  })();

  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'subscription_cancelled',
    refType: 'subscription',
    refId: sub.uuid || sub.id,
    details: `لغو اشتراک #${sub.id} برای مکان #${sub.place_id}`,
    ip: getClientIp(req),
  });

  res.json({ ok: true, message: 'اشتراک لغو و وضعیت مکان همگام‌سازی شد.' });
});

crmPhase3Router.get('/billing/export', requirePermission('payment.read'), (_req, res) => {
  const rows = db.prepare(`
    SELECT t.invoice_number, o.brand_name, o.name AS owner_name, p.title AS place_title,
           pl.title AS plan_title, t.amount_toman, t.gateway, t.status, t.ref_id, t.card_pan_masked,
           t.created_at, t.paid_at
    FROM transactions t
    LEFT JOIN owners o ON o.id = t.owner_id
    LEFT JOIN places p ON p.id = t.place_id
    LEFT JOIN plans pl ON pl.id = t.plan_id
    ORDER BY t.created_at DESC
    LIMIT 1000
  `).all() as Array<Record<string, unknown>>;

  const headers = [
    'شماره فاکتور',
    'مالک / برند',
    'کسب‌وکار',
    'پلن',
    'مبلغ (تومان)',
    'درگاه',
    'وضعیت',
    'کد رهگیری',
    'شماره کارت ماسک‌شده',
    'تاریخ ایجاد UTC',
    'تاریخ پرداخت UTC',
  ];

  const csvBody =
    '\uFEFF' +
    [
      headers.map(csvCell).join(','),
      ...rows.map((r) =>
        [
          r.invoice_number,
          r.brand_name || r.owner_name || '—',
          r.place_title || '—',
          r.plan_title || '—',
          r.amount_toman,
          r.gateway,
          r.status,
          r.ref_id || '',
          r.card_pan_masked || '',
          r.created_at || '',
          r.paid_at || '',
        ]
          .map(csvCell)
          .join(',')
      ),
    ].join('\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="kojaqom-transactions.csv"');
  res.send(csvBody);
});

// ============================================================================
// 3. Signed One-Time Payment Gateway Callback Router (/api/payments/callback/:gateway)
// ============================================================================

export const paymentCallbackRouter = Router();
paymentCallbackRouter.use(noStoreCache);

async function processCallbackRequest(req: import('express').Request, res: import('express').Response) {
  const rawGateway = String(req.params.gateway || '').toLowerCase();
  if (rawGateway !== 'zarinpal' && rawGateway !== 'zibal') {
    res.status(400).json({ ok: false, error: 'درگاه پرداخت نامعتبر است.' });
    return;
  }
  const gateway = rawGateway as PaymentGatewayCode;

  const q = req.query as Record<string, unknown>;
  const b = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

  const transactionId = String(q.tx || b.tx || '').trim();
  const callbackToken = String(q.ct || b.ct || '').trim();
  const signature = String(q.sig || b.sig || '').trim();

  const gatewayStatus =
    gateway === 'zarinpal'
      ? String(q.Status || q.status || b.Status || b.status || '').trim()
      : String(q.success ?? b.success ?? '').trim();

  const authorityParam =
    gateway === 'zarinpal'
      ? String(q.Authority || q.authority || b.Authority || b.authority || '').trim()
      : String(q.trackId || q.trackid || b.trackId || b.trackid || '').trim();

  const result = await handleGatewayCallback({
    gateway,
    transactionId,
    callbackToken,
    signature,
    gatewayStatus,
    authorityParam,
    ip: getClientIp(req),
  });

  const wantsJson =
    String(q.format || '').toLowerCase() === 'json' ||
    (String(req.headers.accept || '').includes('application/json') && !String(req.headers.accept || '').includes('text/html'));

  if (wantsJson) {
    res.status(result.httpStatus).json(result);
    return;
  }

  const redirectParams = new URLSearchParams({
    tab: 'billing',
    payment_status: result.status || (result.ok ? 'paid' : 'failed'),
    invoice: result.invoiceNumber || '',
    ref: result.refId || '',
    msg: result.message,
  });
  res.redirect(302, `/portal?${redirectParams.toString()}`);
}

paymentCallbackRouter.get('/callback/:gateway', (req, res) => {
  void processCallbackRequest(req, res);
});

paymentCallbackRouter.post('/callback/:gateway', (req, res) => {
  void processCallbackRequest(req, res);
});
