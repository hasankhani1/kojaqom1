import crypto from 'node:crypto';
import { emitCrmEvent } from './automation.ts';
import { hmacSha256Hex, timingSafeEqualHex } from './crypto.ts';
import { db, getCrmSystemSettings, logAudit } from './db.ts';
import { resolveServerSecret } from './secrets.ts';

export type PaymentGatewayCode = 'zarinpal' | 'zibal';
export type TransactionStatus = 'pending' | 'verify_pending' | 'paid' | 'failed' | 'expired';

export class PaymentGatewayNotConfiguredError extends Error {
  code = 'PAYMENT_GATEWAY_NOT_CONFIGURED';
  status = 503;
  gateway: PaymentGatewayCode;

  constructor(gateway: PaymentGatewayCode) {
    const label = gateway === 'zarinpal' ? 'زرین‌پال (ZARINPAL_MERCHANT_ID)' : 'زیبال (ZIBAL_MERCHANT_ID)';
    super(`کلید واقعی درگاه ${label} پیکربندی نشده است. لطفاً ابتدا کلید پذیرنده واقعی را در خزانه رازها یا فایل env تنظیم کنید.`);
    this.name = 'PaymentGatewayNotConfiguredError';
    this.gateway = gateway;
  }
}

export interface PlanFeatureRow {
  feature_key: string;
  feature_label: string;
  feature_value: string;
}

export interface PlanWithFeatures {
  id: number;
  uuid: string;
  code: string;
  title: string;
  description: string;
  place_scope: 'physical' | 'online' | 'all';
  tier_level: 'free' | 'featured' | 'vip';
  price_toman: number;
  duration_days: number;
  is_active: boolean;
  sort_order: number;
  features: PlanFeatureRow[];
  feature_map: Record<string, string>;
}

export interface GatewayRequestParams {
  transactionId: string;
  amountToman: number;
  callbackUrl: string;
  description: string;
  mobile?: string;
  email?: string;
  sandboxMode: boolean;
}

export interface GatewayRequestResult {
  ok: true;
  authority: string;
  paymentUrl: string;
  raw: unknown;
}

export type GatewayVerifyResult =
  | {
      outcome: 'paid';
      refId: string;
      cardPanMasked: string;
      raw: unknown;
    }
  | {
      outcome: 'failed';
      reason: string;
      raw: unknown;
    }
  | {
      outcome: 'ambiguous';
      reason: string;
      raw: unknown;
    };

export interface PaymentGateway {
  readonly code: PaymentGatewayCode;
  isConfigured(): boolean;
  requestPayment(params: GatewayRequestParams, fetchFn?: typeof fetch): Promise<GatewayRequestResult>;
  verifyPayment(
    params: { authority: string; amountToman: number; sandboxMode: boolean },
    fetchFn?: typeof fetch
  ): Promise<GatewayVerifyResult>;
}

const CALLBACK_SIGNING_SECRET =
  process.env.PAYMENT_CALLBACK_SECRET && process.env.PAYMENT_CALLBACK_SECRET.length >= 16
    ? process.env.PAYMENT_CALLBACK_SECRET
    : process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16
      ? process.env.JWT_SECRET
      : crypto.randomBytes(32).toString('hex');

export function maskCardPan(raw?: string | null): string {
  const digits = String(raw || '').replace(/[^\d*]/g, '');
  if (!digits) return '';
  if (digits.includes('*')) return digits.slice(0, 20);
  if (digits.length >= 12) {
    return `${digits.slice(0, 6)}******${digits.slice(-4)}`;
  }
  return `****${digits.slice(-4)}`;
}

async function fetchJsonWithTimeout(
  url: string,
  body: Record<string, unknown>,
  fetchFn: typeof fetch = globalThis.fetch,
  timeoutMs = 12000
): Promise<{ ok: boolean; httpStatus: number; data: Record<string, unknown> | null; networkError?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    } catch {
      parsed = null;
    }
    return { ok: res.ok, httpStatus: res.status, data: parsed };
  } catch (err) {
    return {
      ok: false,
      httpStatus: 0,
      data: null,
      networkError: err instanceof Error ? err.message : 'خطای ارتباط شبکه‌ای با درگاه پرداخت',
    };
  } finally {
    clearTimeout(timer);
  }
}

// ============================================================================
// Zarinpal v4 PaymentGateway Implementation (STRICT real merchant key!)
// ============================================================================

const ZARINPAL_DEFINITIVE_FAIL_CODES = new Set([-9, -10, -11, -12, -15, -16, -50, -51, -53, -54, -55]);

export class ZarinpalGateway implements PaymentGateway {
  readonly code: PaymentGatewayCode = 'zarinpal';

  private getMerchantId(): string | null {
    return resolveServerSecret('zarinpal_merchant_id');
  }

  isConfigured(): boolean {
    return Boolean(this.getMerchantId());
  }

  async requestPayment(params: GatewayRequestParams, fetchFn: typeof fetch = globalThis.fetch): Promise<GatewayRequestResult> {
    const merchantId = this.getMerchantId();
    if (!merchantId) {
      throw new PaymentGatewayNotConfiguredError('zarinpal');
    }

    const baseHost = params.sandboxMode ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com';
    const endpoint = `${baseHost}/pg/v4/payment/request.json`;

    const resp = await fetchJsonWithTimeout(
      endpoint,
      {
        merchant_id: merchantId,
        amount: params.amountToman * 10, // Rials
        currency: 'IRR',
        callback_url: params.callbackUrl,
        description: params.description,
        metadata: {
          order_id: params.transactionId,
          ...(params.mobile ? { mobile: params.mobile } : {}),
          ...(params.email ? { email: params.email } : {}),
        },
      },
      fetchFn
    );

    if (resp.networkError || !resp.data) {
      throw new Error(resp.networkError || 'پاسخ نامعتبر از درگاه زرین‌پال دریافت شد.');
    }

    const dataObj = (resp.data.data || {}) as Record<string, unknown>;
    const code = Number(dataObj.code || 0);
    const authority = String(dataObj.authority || '').trim();
    if (code === 100 && authority) {
      return {
        ok: true,
        authority,
        paymentUrl: `${baseHost}/pg/StartPay/${authority}`,
        raw: resp.data,
      };
    }

    const errorsObj = (resp.data.errors || {}) as Record<string, unknown>;
    throw new Error(`خطای درگاه زرین‌پال (کد ${errorsObj.code ?? code}): ${String(errorsObj.message || 'امکان ایجاد تراکنش نبود')}`);
  }

  async verifyPayment(
    params: { authority: string; amountToman: number; sandboxMode: boolean },
    fetchFn: typeof fetch = globalThis.fetch
  ): Promise<GatewayVerifyResult> {
    const merchantId = this.getMerchantId();
    if (!merchantId) {
      return { outcome: 'ambiguous', reason: 'کلید پذیرنده زرین‌پال در سرور تنظیم نشده است.', raw: null };
    }

    const baseHost = params.sandboxMode ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com';
    const endpoint = `${baseHost}/pg/v4/payment/verify.json`;

    const resp = await fetchJsonWithTimeout(
      endpoint,
      {
        merchant_id: merchantId,
        amount: params.amountToman * 10, // Rials
        authority: params.authority,
      },
      fetchFn
    );

    // Network error, timeout, 5xx, or non-JSON -> ALWAYS ambiguous (verify_pending), NEVER failed!
    if (resp.networkError || resp.httpStatus >= 500 || !resp.data) {
      return {
        outcome: 'ambiguous',
        reason: resp.networkError || `پاسخ مبهم یا خطای سرور درگاه زرین‌پال (HTTP ${resp.httpStatus})`,
        raw: resp.data,
      };
    }

    const dataObj = (resp.data.data || {}) as Record<string, unknown>;
    const errorsObj = (resp.data.errors || {}) as Record<string, unknown>;
    const code = Number(dataObj.code ?? errorsObj.code ?? 0);

    if (code === 100 || code === 101) {
      return {
        outcome: 'paid',
        refId: String(dataObj.ref_id || ''),
        cardPanMasked: maskCardPan(String(dataObj.card_pan || '')),
        raw: resp.data,
      };
    }

    if (ZARINPAL_DEFINITIVE_FAIL_CODES.has(code)) {
      return {
        outcome: 'failed',
        reason: `تراکنش توسط زرین‌پال ناموفق اعلام شد (کد ${code}): ${String(errorsObj.message || 'تأیید نشد')}`,
        raw: resp.data,
      };
    }

    return {
      outcome: 'ambiguous',
      reason: `کد وضعیت نامشخص از زرین‌پال (${code})؛ در صف بازیابی مجدد قرار گرفت.`,
      raw: resp.data,
    };
  }
}

// ============================================================================
// Zibal v1 PaymentGateway Implementation (STRICT real merchant key!)
// ============================================================================

const ZIBAL_DEFINITIVE_FAIL_CODES = new Set([102, 103, 104, 202, 203]);

export class ZibalGateway implements PaymentGateway {
  readonly code: PaymentGatewayCode = 'zibal';

  private getMerchantId(): string | null {
    return resolveServerSecret('zibal_merchant_id');
  }

  isConfigured(): boolean {
    return Boolean(this.getMerchantId());
  }

  async requestPayment(params: GatewayRequestParams, fetchFn: typeof fetch = globalThis.fetch): Promise<GatewayRequestResult> {
    const merchant = this.getMerchantId();
    if (!merchant) {
      throw new PaymentGatewayNotConfiguredError('zibal');
    }

    const resp = await fetchJsonWithTimeout(
      'https://gateway.zibal.ir/v1/request',
      {
        merchant,
        amount: params.amountToman * 10, // Rials
        callbackUrl: params.callbackUrl,
        description: params.description,
        orderId: params.transactionId,
        ...(params.mobile ? { mobile: params.mobile } : {}),
      },
      fetchFn
    );

    if (resp.networkError || !resp.data) {
      throw new Error(resp.networkError || 'پاسخ نامعتبر از درگاه زیبال دریافت شد.');
    }

    const resultCode = Number(resp.data.result || 0);
    const trackId = String(resp.data.trackId || '').trim();
    if (resultCode === 100 && trackId) {
      return {
        ok: true,
        authority: trackId,
        paymentUrl: `https://gateway.zibal.ir/start/${trackId}`,
        raw: resp.data,
      };
    }

    throw new Error(`خطای درگاه زیبال (کد ${resultCode}): ${String(resp.data.message || 'امکان ایجاد تراکنش نبود')}`);
  }

  async verifyPayment(
    params: { authority: string; amountToman: number; sandboxMode: boolean },
    fetchFn: typeof fetch = globalThis.fetch
  ): Promise<GatewayVerifyResult> {
    const merchant = this.getMerchantId();
    if (!merchant) {
      return { outcome: 'ambiguous', reason: 'کلید پذیرنده زیبال در سرور تنظیم نشده است.', raw: null };
    }

    const resp = await fetchJsonWithTimeout(
      'https://gateway.zibal.ir/v1/verify',
      {
        merchant,
        trackId: Number(params.authority) || params.authority,
      },
      fetchFn
    );

    if (resp.networkError || resp.httpStatus >= 500 || !resp.data) {
      return {
        outcome: 'ambiguous',
        reason: resp.networkError || `پاسخ مبهم یا خطای سرور درگاه زیبال (HTTP ${resp.httpStatus})`,
        raw: resp.data,
      };
    }

    const resultCode = Number(resp.data.result || 0);
    if (resultCode === 100 || resultCode === 201) {
      // Cross-check paid amount in Rials if gateway returned it
      const returnedAmount = Number(resp.data.amount || 0);
      if (returnedAmount > 0 && returnedAmount !== params.amountToman * 10) {
        return {
          outcome: 'failed',
          reason: 'مبلغ بازگشتی از درگاه زیبال با مبلغ پلن تطابق ندارد.',
          raw: resp.data,
        };
      }
      return {
        outcome: 'paid',
        refId: String(resp.data.refNumber || params.authority),
        cardPanMasked: maskCardPan(String(resp.data.cardNumber || '')),
        raw: resp.data,
      };
    }

    if (ZIBAL_DEFINITIVE_FAIL_CODES.has(resultCode)) {
      return {
        outcome: 'failed',
        reason: `تراکنش توسط زیبال ناموفق اعلام شد (کد ${resultCode}): ${String(resp.data.message || 'تأیید نشد')}`,
        raw: resp.data,
      };
    }

    return {
      outcome: 'ambiguous',
      reason: `کد وضعیت نامشخص از زیبال (${resultCode})؛ در صف بازیابی مجدد قرار گرفت.`,
      raw: resp.data,
    };
  }
}

export function getPaymentGateway(code: PaymentGatewayCode): PaymentGateway {
  return code === 'zibal' ? new ZibalGateway() : new ZarinpalGateway();
}

export function listPaymentGatewayStatuses(): Array<{
  code: PaymentGatewayCode;
  label_fa: string;
  configured: boolean;
  is_default: boolean;
}> {
  const cfg = getCrmSystemSettings();
  const zp = new ZarinpalGateway();
  const zb = new ZibalGateway();
  return [
    {
      code: 'zarinpal',
      label_fa: 'زرین‌پال (Zarinpal v4)',
      configured: zp.isConfigured(),
      is_default: cfg.payment_default_gateway === 'zarinpal',
    },
    {
      code: 'zibal',
      label_fa: 'زیبال (Zibal v1)',
      configured: zb.isConfigured(),
      is_default: cfg.payment_default_gateway === 'zibal',
    },
  ];
}

// ============================================================================
// Plans & Feature Matrix Service
// ============================================================================

export function listPlansWithFeatures(activeOnly = false): PlanWithFeatures[] {
  const whereSql = activeOnly ? 'WHERE is_active = 1' : '';
  const plans = db
    .prepare(`SELECT * FROM plans ${whereSql} ORDER BY sort_order ASC, id ASC`)
    .all() as Array<Record<string, unknown>>;

  const allFeatures = db
    .prepare('SELECT plan_id, feature_key, feature_label, feature_value FROM plan_features ORDER BY id ASC')
    .all() as Array<{ plan_id: number; feature_key: string; feature_label: string; feature_value: string }>;

  const featByPlan = new Map<number, PlanFeatureRow[]>();
  for (const f of allFeatures) {
    const arr = featByPlan.get(f.plan_id) || [];
    arr.push({ feature_key: f.feature_key, feature_label: f.feature_label, feature_value: f.feature_value });
    featByPlan.set(f.plan_id, arr);
  }

  return plans.map((p) => {
    const feats = featByPlan.get(Number(p.id)) || [];
    const fmap: Record<string, string> = {};
    for (const f of feats) fmap[f.feature_key] = f.feature_value;
    return {
      id: Number(p.id),
      uuid: String(p.uuid || ''),
      code: String(p.code),
      title: String(p.title),
      description: String(p.description || ''),
      place_scope: String(p.place_scope || 'all') as 'physical' | 'online' | 'all',
      tier_level: String(p.tier_level || 'featured') as 'free' | 'featured' | 'vip',
      price_toman: Number(p.price_toman || 0),
      duration_days: Number(p.duration_days || 30),
      is_active: Number(p.is_active) === 1,
      sort_order: Number(p.sort_order || 0),
      features: feats,
      feature_map: fmap,
    };
  });
}

export function getPlanWithFeatures(planId: number): PlanWithFeatures | null {
  const all = listPlansWithFeatures(false);
  return all.find((p) => p.id === planId) || null;
}

// ============================================================================
// Callback HMAC Signing & One-Time Token Verification
// ============================================================================

export function signCallbackParams(transactionId: string, callbackToken: string): string {
  return hmacSha256Hex(CALLBACK_SIGNING_SECRET, `${transactionId}.${callbackToken}`);
}

export function hashCallbackToken(callbackToken: string): string {
  return hmacSha256Hex(CALLBACK_SIGNING_SECRET, `ct:${callbackToken}`);
}

export function verifyCallbackSignature(transactionId: string, callbackToken: string, signature: string): boolean {
  if (!transactionId || !callbackToken || !signature) return false;
  const expected = signCallbackParams(transactionId, callbackToken);
  return timingSafeEqualHex(signature, expected);
}

// ============================================================================
// Backoff Schedule (up to 48 hours for verify_pending recovery)
// ============================================================================

const BACKOFF_MINUTES = [2, 5, 15, 30, 60, 120, 240, 360];

export function computeNextVerifyIso(attemptsSoFar: number, nowMs = Date.now()): string {
  const idx = Math.min(BACKOFF_MINUTES.length - 1, Math.max(0, attemptsSoFar));
  const mins = BACKOFF_MINUTES[idx];
  return new Date(nowMs + mins * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);
}

function generateInvoiceNumber(): string {
  const d = new Date();
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const rnd = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `KQ-${ymd}-${rnd}`;
}

// ============================================================================
// Initiate Payment Transaction (Server-Side Price ONLY + Real Gateway Guard)
// ============================================================================

export async function initiatePlanTransaction(params: {
  ownerId: number;
  placeId: number;
  planId: number;
  gateway: PaymentGatewayCode;
  publicOrigin: string;
  idempotencyKey?: string;
  actor: { userId: number; role: string; name: string; ip: string };
  fetchFn?: typeof fetch;
}): Promise<{
  transactionId: string;
  invoiceNumber: string;
  amountToman: number;
  gateway: PaymentGatewayCode;
  authority: string;
  paymentUrl: string;
  callbackUrl: string;
  replayed?: boolean;
}> {
  // 1. Validate ownership (strict IDOR guard)
  const place = db
    .prepare('SELECT id, title, owner_id, place_type FROM places WHERE id = ? AND owner_id = ?')
    .get(params.placeId, params.ownerId) as { id: number; title: string; owner_id: number; place_type: string } | undefined;
  if (!place) {
    throw Object.assign(new Error('کسب‌وکار انتخاب‌شده یافت نشد یا متعلق به شما نیست.'), { status: 404 });
  }

  // 2. Fetch authoritative plan price strictly from `plans` table (NEVER from client!)
  const plan = getPlanWithFeatures(params.planId);
  if (!plan || !plan.is_active) {
    throw Object.assign(new Error('پلن انتخاب‌شده یافت نشد یا غیرفعال است.'), { status: 404 });
  }
  if (plan.price_toman <= 0) {
    throw Object.assign(new Error('این پلن رایگان است و نیازی به پرداخت درگاه ندارد.'), { status: 400 });
  }

  const isOnline = place.place_type === 'online_business';
  if ((plan.place_scope === 'online' && !isOnline) || (plan.place_scope === 'physical' && isOnline)) {
    throw Object.assign(new Error('این پلن با نوع کسب‌وکار انتخاب‌شده (حضوری/آنلاین) مطابقت ندارد.'), { status: 400 });
  }

  // 3. Idempotency replay check
  if (params.idempotencyKey) {
    const existing = db
      .prepare('SELECT id, invoice_number, amount_toman, gateway, authority, status FROM transactions WHERE idempotency_key = ? AND owner_id = ?')
      .get(params.idempotencyKey, params.ownerId) as
      | { id: string; invoice_number: string; amount_toman: number; gateway: PaymentGatewayCode; authority: string; status: string }
      | undefined;
    if (existing && existing.authority && existing.status === 'pending') {
      const cfg = getCrmSystemSettings();
      const paymentUrl =
        existing.gateway === 'zibal'
          ? `https://gateway.zibal.ir/start/${existing.authority}`
          : `${cfg.payment_sandbox_mode ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com'}/pg/StartPay/${existing.authority}`;
      return {
        transactionId: existing.id,
        invoiceNumber: existing.invoice_number,
        amountToman: existing.amount_toman,
        gateway: existing.gateway,
        authority: existing.authority,
        paymentUrl,
        callbackUrl: '',
        replayed: true,
      };
    }
  }

  // 4. Verify real gateway credentials BEFORE creating transaction!
  const gw = getPaymentGateway(params.gateway);
  if (!gw.isConfigured()) {
    throw new PaymentGatewayNotConfiguredError(params.gateway);
  }

  const owner = db.prepare('SELECT phone, email FROM owners WHERE id = ?').get(params.ownerId) as
    | { phone: string; email: string }
    | undefined;

  const txId = crypto.randomUUID();
  const invoiceNumber = generateInvoiceNumber();
  const callbackToken = crypto.randomBytes(24).toString('hex');
  const callbackTokenHash = hashCallbackToken(callbackToken);
  const sig = signCallbackParams(txId, callbackToken);
  const cleanOrigin = params.publicOrigin.replace(/\/+$/, '');
  const callbackUrl = `${cleanOrigin}/api/payments/callback/${params.gateway}?tx=${encodeURIComponent(txId)}&ct=${encodeURIComponent(callbackToken)}&sig=${encodeURIComponent(sig)}`;

  const cfg = getCrmSystemSettings();

  // 5. Call real payment gateway to obtain authority / trackId
  const gwRes = await gw.requestPayment(
    {
      transactionId: txId,
      amountToman: plan.price_toman,
      callbackUrl,
      description: `خرید پلن «${plan.title}» برای «${place.title}» - فاکتور ${invoiceNumber}`,
      mobile: owner?.phone || undefined,
      email: owner?.email || undefined,
      sandboxMode: cfg.payment_sandbox_mode,
    },
    params.fetchFn
  );

  // 6. Persist pending transaction with hashed one-time callback token & server-derived amount
  db.prepare(`
    INSERT INTO transactions (
      id, invoice_number, owner_id, place_id, plan_id, amount_toman, gateway,
      authority, callback_token_hash, idempotency_key, status, raw_response
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
  `).run(
    txId,
    invoiceNumber,
    params.ownerId,
    params.placeId,
    plan.id,
    plan.price_toman,
    params.gateway,
    gwRes.authority,
    callbackTokenHash,
    params.idempotencyKey || null,
    JSON.stringify(gwRes.raw)
  );

  logAudit({
    actorUserId: params.actor.userId,
    actorRole: params.actor.role,
    actorName: params.actor.name,
    action: 'payment_transaction_initiated',
    refType: 'transaction',
    refId: txId,
    details: `شروع پرداخت ${plan.title} (${plan.price_toman} تومان) از درگاه ${params.gateway} — فاکتور ${invoiceNumber}`,
    diff: { place_id: params.placeId, plan_id: plan.id, amount_toman: plan.price_toman, gateway: params.gateway },
    ip: params.actor.ip,
  });

  return {
    transactionId: txId,
    invoiceNumber,
    amountToman: plan.price_toman,
    gateway: params.gateway,
    authority: gwRes.authority,
    paymentUrl: gwRes.paymentUrl,
    callbackUrl,
  };
}

// ============================================================================
// Atomic Verification & Subscription Activation (Conditional UPDATE WHERE status IN ('pending','verify_pending'))
// ============================================================================

export async function verifyAndFinalizeTransaction(params: {
  transactionId: string;
  actor?: { userId?: number | null; role?: string; name?: string; ip?: string };
  fetchFn?: typeof fetch;
}): Promise<{
  status: TransactionStatus;
  refId: string;
  cardPanMasked: string;
  subscriptionEndsAt?: string;
  message: string;
  alreadyFinalized?: boolean;
}> {
  const tx = db
    .prepare(`
      SELECT t.*, p.title AS place_title, p.plan_expires_at AS place_plan_expires_at, p.promotion_expires_at AS place_promo_expires_at,
             pl.code AS plan_code, pl.title AS plan_title, pl.tier_level AS plan_tier_level, pl.duration_days AS plan_duration_days
      FROM transactions t
      INNER JOIN places p ON p.id = t.place_id
      INNER JOIN plans pl ON pl.id = t.plan_id
      WHERE t.id = ?
    `)
    .get(params.transactionId) as
    | {
        id: string;
        invoice_number: string;
        owner_id: number;
        place_id: number;
        plan_id: number;
        amount_toman: number;
        gateway: PaymentGatewayCode;
        authority: string;
        status: TransactionStatus;
        ref_id: string;
        card_pan_masked: string;
        verify_attempts: number;
        verify_deadline_at: string | null;
        place_title: string;
        place_plan_expires_at: string | null;
        place_promo_expires_at: string | null;
        plan_code: string;
        plan_title: string;
        plan_tier_level: string;
        plan_duration_days: number;
      }
    | undefined;

  if (!tx) {
    throw Object.assign(new Error('تراکنش یافت نشد.'), { status: 404 });
  }

  if (tx.status === 'paid') {
    return {
      status: 'paid',
      refId: tx.ref_id,
      cardPanMasked: tx.card_pan_masked,
      message: 'این تراکنش قبلاً تأیید و اشتراک فعال شده است.',
      alreadyFinalized: true,
    };
  }
  if (tx.status === 'failed' || tx.status === 'expired') {
    return {
      status: tx.status,
      refId: tx.ref_id,
      cardPanMasked: tx.card_pan_masked,
      message: tx.status === 'expired' ? 'مهلت این تراکنش منقضی شده است.' : 'این تراکنش قبلاً ناموفق ثبت شده است.',
      alreadyFinalized: true,
    };
  }

  const gw = getPaymentGateway(tx.gateway);
  const cfg = getCrmSystemSettings();
  const verifyRes = await gw.verifyPayment(
    {
      authority: tx.authority,
      amountToman: tx.amount_toman,
      sandboxMode: cfg.payment_sandbox_mode,
    },
    params.fetchFn
  );

  const nowIso = new Date().toISOString();
  const nowUtcSql = nowIso.replace('T', ' ').slice(0, 19);

  // Case 1: Ambiguous / network / 5xx -> NEVER set 'failed'! Persist 'verify_pending' with 48h backoff!
  if (verifyRes.outcome === 'ambiguous') {
    const nextAttempts = tx.verify_attempts + 1;
    const nextVerifyAt = computeNextVerifyIso(nextAttempts);
    const deadlineAt =
      tx.verify_deadline_at ||
      new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);

    db.prepare(`
      UPDATE transactions
      SET status = 'verify_pending',
          verify_attempts = ?,
          next_verify_at = ?,
          verify_deadline_at = ?,
          last_error = ?,
          raw_response = COALESCE(?, raw_response),
          updated_at = ?
      WHERE id = ? AND status IN ('pending', 'verify_pending')
    `).run(
      nextAttempts,
      nextVerifyAt,
      deadlineAt,
      verifyRes.reason,
      verifyRes.raw ? JSON.stringify(verifyRes.raw) : null,
      nowUtcSql,
      tx.id
    );

    logAudit({
      actorUserId: params.actor?.userId,
      actorRole: params.actor?.role || 'system',
      actorName: params.actor?.name || 'سیستم بازیابی پرداخت',
      action: 'payment_verify_pending',
      refType: 'transaction',
      refId: tx.id,
      details: `پاسخ مبهم درگاه ${tx.gateway} (تلاش ${nextAttempts}) — انتقال به verify_pending`,
      diff: { reason: verifyRes.reason, next_verify_at: nextVerifyAt },
      ip: params.actor?.ip,
    });

    return {
      status: 'verify_pending',
      refId: '',
      cardPanMasked: '',
      message: 'ارتباط با درگاه در لحظه تأیید نامشخص بود. تراکنش شما ناموفق نشده و سامانه تا ۴۸ ساعت به‌صورت خودکار آن را مجدداً استعلام و فعال می‌کند.',
    };
  }

  // Case 2: Definitive gateway failure
  if (verifyRes.outcome === 'failed') {
    db.prepare(`
      UPDATE transactions
      SET status = 'failed',
          verify_attempts = verify_attempts + 1,
          next_verify_at = NULL,
          last_error = ?,
          raw_response = ?,
          updated_at = ?
      WHERE id = ? AND status IN ('pending', 'verify_pending')
    `).run(verifyRes.reason, JSON.stringify(verifyRes.raw || {}), nowUtcSql, tx.id);

    logAudit({
      actorUserId: params.actor?.userId,
      actorRole: params.actor?.role || 'system',
      actorName: params.actor?.name || 'درگاه پرداخت',
      action: 'payment_failed',
      refType: 'transaction',
      refId: tx.id,
      details: verifyRes.reason,
      ip: params.actor?.ip,
    });

    return {
      status: 'failed',
      refId: '',
      cardPanMasked: '',
      message: verifyRes.reason,
    };
  }

  // Case 3: PAID — Atomic Conditional UPDATE + Subscription + Place Activation in ONE DB Transaction!
  const plan = getPlanWithFeatures(tx.plan_id);
  const hasBlueTick = plan?.feature_map.blue_tick === 'true' ? 1 : 0;
  const hasGoldTick = plan?.feature_map.gold_tick === 'true' ? 1 : 0;
  const canHighlight = plan?.feature_map.can_highlight === 'true' ? 1 : 0;
  const durationDays = Math.max(1, tx.plan_duration_days || 30);

  const activationResult = db.transaction(() => {
    // STRICT ATOMIC CONDITIONAL UPDATE: guarantees exactly-once activation even under concurrent callbacks/workers!
    const upd = db.prepare(`
      UPDATE transactions
      SET status = 'paid',
          ref_id = ?,
          card_pan_masked = ?,
          raw_response = ?,
          verify_attempts = verify_attempts + 1,
          next_verify_at = NULL,
          last_error = '',
          paid_at = ?,
          updated_at = ?
      WHERE id = ? AND status IN ('pending', 'verify_pending')
    `).run(
      verifyRes.refId,
      verifyRes.cardPanMasked,
      JSON.stringify(verifyRes.raw || {}),
      nowUtcSql,
      nowUtcSql,
      tx.id
    );

    if (upd.changes !== 1) {
      return { wonRace: false, endsAtIso: '' };
    }

    // Stack early renewal strictly on this target place's active expiry (zero leakage to sibling places)
    const existingExpStr = tx.place_plan_expires_at || tx.place_promo_expires_at;
    const existingExpMs = existingExpStr ? new Date(existingExpStr).getTime() : 0;
    const startsAtMs = existingExpMs > Date.now() ? existingExpMs : Date.now();
    const startsAtIso = new Date(startsAtMs).toISOString();
    const endsAtIso = new Date(startsAtMs + durationDays * 86400 * 1000).toISOString();

    db.prepare(`
      INSERT INTO subscriptions (uuid, owner_id, place_id, plan_id, transaction_id, starts_at, ends_at, status, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)
    `).run(crypto.randomUUID(), tx.owner_id, tx.place_id, tx.plan_id, tx.id, startsAtIso, endsAtIso, nowUtcSql);

    db.prepare(`
      UPDATE places
      SET plan_id = ?,
          plan_type = ?,
          plan_expires_at = ?,
          promotion_expires_at = ?,
          is_promoted = ?,
          is_featured = ?,
          blue_tick = CASE WHEN ? = 1 THEN 1 ELSE blue_tick END,
          gold_tick = CASE WHEN ? = 1 THEN 1 ELSE gold_tick END,
          updated_at = ?
      WHERE id = ?
    `).run(
      tx.plan_id,
      tx.plan_tier_level === 'vip' ? 'vip' : 'featured',
      endsAtIso,
      endsAtIso,
      canHighlight,
      canHighlight,
      hasBlueTick,
      hasGoldTick,
      nowUtcSql,
      tx.place_id
    );

    // Mirror into legacy payments ledger for backward dashboard compatibility
    db.prepare(`
      INSERT OR IGNORE INTO payments (
        owner_id, place_id, plan_type, amount_toman, duration_days, gateway,
        authority, ref_id, status, idempotency_key, verified_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?)
    `).run(
      tx.owner_id,
      tx.place_id,
      tx.plan_tier_level === 'vip' ? 'vip' : 'featured',
      tx.amount_toman,
      durationDays,
      tx.gateway,
      tx.authority,
      verifyRes.refId,
      `tx:${tx.id}`,
      nowUtcSql
    );

    // Automatically advance linked CRM Lead to `plan_purchased` stage if owner originated from a lead
    const ownerRow = db.prepare('SELECT created_from_lead_id FROM owners WHERE id = ?').get(tx.owner_id) as
      | { created_from_lead_id: number | null }
      | undefined;
    if (ownerRow?.created_from_lead_id) {
      const paidStage = db.prepare(`SELECT id FROM pipeline_stages WHERE code = 'plan_purchased' LIMIT 1`).get() as
        | { id: number }
        | undefined;
      if (paidStage) {
        db.prepare(`UPDATE leads SET stage_id = ?, status = 'won', updated_at = ? WHERE id = ?`).run(
          paidStage.id,
          nowUtcSql,
          ownerRow.created_from_lead_id
        );
      }
    }

    return { wonRace: true, endsAtIso };
  })();

  if (!activationResult.wonRace) {
    return {
      status: 'paid',
      refId: verifyRes.refId,
      cardPanMasked: verifyRes.cardPanMasked,
      message: 'این تراکنش قبلاً نهایی و فعال شده است.',
      alreadyFinalized: true,
    };
  }

  logAudit({
    actorUserId: params.actor?.userId,
    actorRole: params.actor?.role || 'system',
    actorName: params.actor?.name || `درگاه ${tx.gateway}`,
    action: 'payment_verified_and_subscription_activated',
    refType: 'transaction',
    refId: tx.id,
    details: `تأیید پرداخت فاکتور ${tx.invoice_number} (${tx.amount_toman} تومان، کد رهگیری ${verifyRes.refId}) و فعال‌سازی پلن ${tx.plan_title} برای ${tx.place_title}`,
    diff: {
      invoice_number: tx.invoice_number,
      ref_id: verifyRes.refId,
      card_pan_masked: verifyRes.cardPanMasked,
      ends_at: activationResult.endsAtIso,
    },
    ip: params.actor?.ip,
  });

  try {
    const ownerContact = db.prepare('SELECT name, phone FROM owners WHERE id = ?').get(tx.owner_id) as
      | { name: string; phone: string }
      | undefined;
    emitCrmEvent({
      eventType: 'payment.succeeded',
      entityType: 'transaction',
      entityId: tx.id,
      dedupeScope: `tx-paid:${tx.id}`,
      recipientPhone: ownerContact?.phone || undefined,
      payload: {
        transaction_id: tx.id,
        invoice_number: tx.invoice_number,
        owner_id: tx.owner_id,
        owner_name: ownerContact?.name || '',
        place_id: tx.place_id,
        place_title: tx.place_title,
        plan_id: tx.plan_id,
        plan_title: tx.plan_title,
        amount_toman: tx.amount_toman,
        ref_id: verifyRes.refId,
        gateway: tx.gateway,
        ends_at: activationResult.endsAtIso,
      },
    });
  } catch {
    // Automation errors never fail finalized payment response
  }

  return {
    status: 'paid',
    refId: verifyRes.refId,
    cardPanMasked: verifyRes.cardPanMasked,
    subscriptionEndsAt: activationResult.endsAtIso,
    message: `پرداخت با موفقیت تأیید شد (کد رهگیری ${verifyRes.refId}) و پلن «${tx.plan_title}» برای «${tx.place_title}» فعال گردید.`,
  };
}

// ============================================================================
// Handle Signed One-Time Gateway Callback (Zarinpal / Zibal)
// ============================================================================

export async function handleGatewayCallback(params: {
  gateway: PaymentGatewayCode;
  transactionId: string;
  callbackToken: string;
  signature: string;
  gatewayStatus?: string; // Zarinpal Status=OK|NOK or Zibal success=1|0
  authorityParam?: string; // Zarinpal Authority or Zibal trackId
  ip: string;
  fetchFn?: typeof fetch;
}): Promise<{
  ok: boolean;
  httpStatus: number;
  status?: TransactionStatus;
  refId?: string;
  invoiceNumber?: string;
  message: string;
}> {
  // 1. Constant-time HMAC signature check on callback query
  if (!verifyCallbackSignature(params.transactionId, params.callbackToken, params.signature)) {
    return {
      ok: false,
      httpStatus: 403,
      message: 'امضای دیجیتال بازگشت درگاه نامعتبر است.',
    };
  }

  const tx = db
    .prepare('SELECT id, invoice_number, gateway, authority, callback_token_hash, callback_used_at, status, ref_id FROM transactions WHERE id = ?')
    .get(params.transactionId) as
    | {
        id: string;
        invoice_number: string;
        gateway: PaymentGatewayCode;
        authority: string;
        callback_token_hash: string;
        callback_used_at: string | null;
        status: TransactionStatus;
        ref_id: string;
      }
    | undefined;

  if (!tx || tx.gateway !== params.gateway) {
    return { ok: false, httpStatus: 404, message: 'تراکنش متناظر یافت نشد.' };
  }

  // 2. Match hashed one-time callback token stored in DB (constant-time)
  const providedHash = hashCallbackToken(params.callbackToken);
  if (!timingSafeEqualHex(providedHash, tx.callback_token_hash)) {
    return { ok: false, httpStatus: 403, message: 'توکن یک‌بارمصرف بازگشت درگاه معتبر نیست.' };
  }

  // 3. Cross-check authority / trackId if provided by gateway
  if (params.authorityParam && tx.authority && params.authorityParam !== tx.authority) {
    return { ok: false, httpStatus: 400, message: 'شناسه تراکنش درگاه با رکورد سامانه مطابقت ندارد.' };
  }

  // 4. Consume one-time callback atomically (prevents replay attacks!)
  if (tx.callback_used_at) {
    return {
      ok: false,
      httpStatus: 409,
      status: tx.status,
      refId: tx.ref_id,
      invoiceNumber: tx.invoice_number,
      message: 'لینک بازگشت یک‌بارمصرف این تراکنش قبلاً مصرف شده است.',
    };
  }

  const consume = db
    .prepare(`UPDATE transactions SET callback_used_at = datetime('now'), updated_at = datetime('now') WHERE id = ? AND callback_used_at IS NULL`)
    .run(tx.id);
  if (consume.changes !== 1) {
    return {
      ok: false,
      httpStatus: 409,
      status: tx.status,
      invoiceNumber: tx.invoice_number,
      message: 'لینک بازگشت یک‌بارمصرف این تراکنش قبلاً مصرف شده است.',
    };
  }

  // 5. Explicit user cancellation at gateway (Zarinpal Status=NOK or Zibal success=0)
  const normalizedGwStatus = String(params.gatewayStatus || '').toUpperCase();
  const explicitlyCancelled =
    (params.gateway === 'zarinpal' && normalizedGwStatus === 'NOK') ||
    (params.gateway === 'zibal' && normalizedGwStatus === '0');

  if (explicitlyCancelled) {
    db.prepare(`
      UPDATE transactions
      SET status = 'failed', last_error = 'پرداخت توسط کاربر در صفحه درگاه لغو شد.', updated_at = datetime('now')
      WHERE id = ? AND status = 'pending'
    `).run(tx.id);

    logAudit({
      actorRole: 'public',
      actorName: `درگاه ${params.gateway}`,
      action: 'payment_cancelled_by_user',
      refType: 'transaction',
      refId: tx.id,
      details: `انصراف کاربر در درگاه ${params.gateway} — فاکتور ${tx.invoice_number}`,
      ip: params.ip,
    });

    return {
      ok: false,
      httpStatus: 200,
      status: 'failed',
      invoiceNumber: tx.invoice_number,
      message: 'پرداخت در صفحه درگاه لغو شد.',
    };
  }

  // 6. Server-to-server verify + atomic activation
  const result = await verifyAndFinalizeTransaction({
    transactionId: tx.id,
    actor: { role: 'system', name: `بازگشت ${params.gateway}`, ip: params.ip },
    fetchFn: params.fetchFn,
  });

  return {
    ok: result.status === 'paid',
    httpStatus: 200,
    status: result.status,
    refId: result.refId,
    invoiceNumber: tx.invoice_number,
    message: result.message,
  };
}

// ============================================================================
// 48-Hour Background Recovery & Expiry Worker (cPanel-friendly in-process / cron)
// ============================================================================

export async function runPaymentRecoveryCycle(fetchFn: typeof fetch = globalThis.fetch): Promise<{
  expiredPendingCount: number;
  expiredVerifyPendingCount: number;
  retriedCount: number;
  recoveredPaidCount: number;
}> {
  // 1. Expire untouched `pending` transactions older than 48 hours
  const expPending = db.prepare(`
    UPDATE transactions
    SET status = 'expired',
        last_error = COALESCE(NULLIF(last_error, ''), 'منقضی‌شده پس از ۴۸ ساعت در وضعیت انتظار پرداخت'),
        updated_at = datetime('now')
    WHERE status = 'pending' AND created_at < datetime('now', '-48 hours')
  `).run();

  // 2. Expire `verify_pending` transactions past their 48-hour recovery window
  const expVerify = db.prepare(`
    UPDATE transactions
    SET status = 'expired',
        next_verify_at = NULL,
        last_error = COALESCE(NULLIF(last_error, ''), 'مهلت ۴۸ ساعته بازیابی خودکار استعلام درگاه به پایان رسید'),
        updated_at = datetime('now')
    WHERE status = 'verify_pending'
      AND verify_deadline_at IS NOT NULL
      AND verify_deadline_at <= datetime('now')
  `).run();

  // 3. Retry due `verify_pending` transactions
  const dueRows = db.prepare(`
    SELECT id FROM transactions
    WHERE status = 'verify_pending'
      AND (next_verify_at IS NULL OR next_verify_at <= datetime('now'))
      AND (verify_deadline_at IS NULL OR verify_deadline_at > datetime('now'))
    ORDER BY next_verify_at ASC
    LIMIT 10
  `).all() as Array<{ id: string }>;

  let recoveredPaidCount = 0;
  for (const row of dueRows) {
    try {
      const res = await verifyAndFinalizeTransaction({
        transactionId: row.id,
        actor: { role: 'system', name: 'سرویس بازیابی ۴۸ ساعته پرداخت' },
        fetchFn,
      });
      if (res.status === 'paid') recoveredPaidCount += 1;
    } catch {
      // keep loop resilient
    }
  }

  return {
    expiredPendingCount: expPending.changes,
    expiredVerifyPendingCount: expVerify.changes,
    retriedCount: dueRows.length,
    recoveredPaidCount,
  };
}
