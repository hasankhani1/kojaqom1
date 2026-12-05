import crypto from 'node:crypto';
import type { NextFunction, Response } from 'express';
import { db, getCrmSystemSettings } from './db.ts';
import { logger } from './logger.ts';
import { AuthedRequest, getClientIp } from './middleware.ts';
import { resolveServerSecret } from './secrets.ts';

const CAPTCHA_TTL_SEC = 5 * 60;
const FALLBACK_CAPTCHA_KEY = crypto.randomBytes(32).toString('hex');

function getCaptchaHmacKey(): string {
  return (process.env.OTP_SECRET || process.env.JWT_SECRET || FALLBACK_CAPTCHA_KEY).trim();
}

function hashCaptchaAnswer(challengeId: string, normalizedAnswer: string): string {
  return crypto
    .createHmac('sha256', getCaptchaHmacKey())
    .update(`${challengeId}:${normalizedAnswer}`)
    .digest('hex');
}

function hashIp(ip: string): string {
  return crypto.createHash('sha256').update(`captcha-ip:${ip}`).digest('hex');
}

function toAsciiDigits(raw: string): string {
  return raw
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .trim();
}

function toPersianDigits(num: number): string {
  return String(num).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}

export type HcaptchaVerifyResult =
  | { ok: true }
  | { ok: false; unavailable: boolean; error: string };

type HcaptchaVerifierFn = (
  token: string,
  secret: string,
  remoteIp: string
) => Promise<HcaptchaVerifyResult>;

let hcaptchaVerifierOverride: HcaptchaVerifierFn | null = null;

/** Test hook to simulate hCaptcha success, rejection, or network outage deterministically. */
export function setHcaptchaVerifierOverride(fn: HcaptchaVerifierFn | null): void {
  hcaptchaVerifierOverride = fn;
}

async function defaultVerifyHcaptcha(
  token: string,
  secret: string,
  remoteIp: string
): Promise<HcaptchaVerifyResult> {
  try {
    const body = new URLSearchParams({
      secret,
      response: token,
      remoteip: remoteIp,
    });
    const res = await fetch('https://api.hcaptcha.com/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) {
      return { ok: false, unavailable: true, error: `HTTP ${res.status}` };
    }
    const json = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (json.success === true) {
      return { ok: true };
    }
    return {
      ok: false,
      unavailable: false,
      error: (json['error-codes'] || ['invalid-input-response']).join(','),
    };
  } catch (err) {
    return {
      ok: false,
      unavailable: true,
      error: err instanceof Error ? err.message : 'hcaptcha_network_error',
    };
  }
}

export interface PublicCaptchaConfig {
  provider: 'internal' | 'hcaptcha';
  fallback_policy: 'fallback_to_internal' | 'fail_closed' | 'fail_open';
  hcaptcha_site_key: string | null;
  hcaptcha_ready: boolean;
  effective_mode: 'hcaptcha' | 'internal';
}

export function getPublicCaptchaConfig(): PublicCaptchaConfig {
  const cfg = getCrmSystemSettings();
  const siteKey = resolveServerSecret('hcaptcha_site_key');
  const secretKey = resolveServerSecret('hcaptcha_secret_key');
  const hcaptchaReady = Boolean(siteKey && secretKey);

  let effectiveMode: 'hcaptcha' | 'internal' = 'internal';
  if (cfg.captcha_provider === 'hcaptcha') {
    if (hcaptchaReady) {
      effectiveMode = 'hcaptcha';
    } else if (cfg.captcha_fallback_policy === 'fallback_to_internal') {
      effectiveMode = 'internal';
    } else {
      effectiveMode = 'hcaptcha';
    }
  }

  return {
    provider: cfg.captcha_provider,
    fallback_policy: cfg.captcha_fallback_policy,
    hcaptcha_site_key: hcaptchaReady ? siteKey : null,
    hcaptcha_ready: hcaptchaReady,
    effective_mode: effectiveMode,
  };
}

export function issueInternalCaptchaChallenge(ip: string): {
  challenge_id: string;
  prompt_fa: string;
  prompt_en: string;
  expires_in_sec: number;
} {
  const id = crypto.randomUUID();
  const isAdd = crypto.randomInt(0, 2) === 0;
  let a = crypto.randomInt(4, 19);
  let b = crypto.randomInt(2, 12);
  if (!isAdd && b > a) {
    [a, b] = [b, a];
  }
  const answer = isAdd ? a + b : a - b;
  const op = isAdd ? '+' : '-';

  const expiresAt = new Date(Date.now() + CAPTCHA_TTL_SEC * 1000)
    .toISOString()
    .replace('T', ' ')
    .slice(0, 19);

  db.prepare(`
    INSERT INTO captcha_challenges (id, answer_hash, ip_hash, expires_at)
    VALUES (?, ?, ?, ?)
  `).run(id, hashCaptchaAnswer(id, String(answer)), hashIp(ip), expiresAt);

  return {
    challenge_id: id,
    prompt_fa: `حاصل ${toPersianDigits(a)} ${op} ${toPersianDigits(b)} چند می‌شود؟`,
    prompt_en: `What is ${a} ${op} ${b}?`,
    expires_in_sec: CAPTCHA_TTL_SEC,
  };
}

function verifyInternalChallenge(challengeId: string, rawAnswer: string): { ok: true } | { ok: false; error: string } {
  const cleanId = challengeId.trim();
  const normalizedAnswer = toAsciiDigits(rawAnswer);
  if (!cleanId || !/^-?\d{1,4}$/.test(normalizedAnswer)) {
    return { ok: false, error: 'پاسخ کپچای امنیتی وارد نشده یا نامعتبر است.' };
  }

  const row = db
    .prepare('SELECT id, answer_hash, expires_at, consumed_at FROM captcha_challenges WHERE id = ?')
    .get(cleanId) as
    | { id: string; answer_hash: string; expires_at: string; consumed_at: string | null }
    | undefined;

  if (!row || row.consumed_at) {
    return { ok: false, error: 'چالش امنیتی نامعتبر است یا قبلاً استفاده شده است. لطفاً کد جدید دریافت کنید.' };
  }

  const nowSqlite = new Date().toISOString().replace('T', ' ').slice(0, 19);
  if (row.expires_at < nowSqlite) {
    return { ok: false, error: 'مهلت پاسخ به کپچای امنیتی به پایان رسیده است. لطفاً کد جدید دریافت کنید.' };
  }

  // Atomic single-use consumption (anti-replay + anti-brute-force)
  const consumed = db
    .prepare(`UPDATE captcha_challenges SET consumed_at = datetime('now') WHERE id = ? AND consumed_at IS NULL`)
    .run(cleanId);
  if (consumed.changes !== 1) {
    return { ok: false, error: 'چالش امنیتی قبلاً مصرف شده است. لطفاً کد جدید دریافت کنید.' };
  }

  const expected = Buffer.from(row.answer_hash, 'hex');
  const provided = Buffer.from(hashCaptchaAnswer(cleanId, normalizedAnswer), 'hex');
  if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
    return { ok: false, error: 'پاسخ کپچای امنیتی اشتباه است. لطفاً دوباره تلاش کنید.' };
  }

  return { ok: true };
}

export interface CaptchaVerificationOutcome {
  ok: boolean;
  statusCode?: number;
  code?: string;
  error?: string;
  usedFallback?: boolean;
}

export async function verifyPublicFormSubmission(params: {
  action: string;
  ip: string;
  honeypot?: unknown;
  hcaptchaToken?: unknown;
  challengeId?: unknown;
  answer?: unknown;
}): Promise<CaptchaVerificationOutcome> {
  // 1) Honeypot check: bots fill hidden trap fields
  const hp = typeof params.honeypot === 'string' ? params.honeypot.trim() : '';
  if (hp.length > 0) {
    logger.warn('captcha_honeypot_triggered', { action: params.action, ip_hash: hashIp(params.ip) });
    return {
      ok: false,
      statusCode: 400,
      code: 'CAPTCHA_HONEYPOT_TRIGGERED',
      error: 'درخواست نامعتبر تشخیص داده شد.',
    };
  }

  const cfg = getCrmSystemSettings();
  const hcaptchaToken = typeof params.hcaptchaToken === 'string' ? params.hcaptchaToken.trim() : '';
  const challengeId = typeof params.challengeId === 'string' ? params.challengeId.trim() : '';
  const answer = typeof params.answer === 'string' || typeof params.answer === 'number' ? String(params.answer) : '';

  if (cfg.captcha_provider === 'hcaptcha') {
    const secretKey = resolveServerSecret('hcaptcha_secret_key');
    const siteKey = resolveServerSecret('hcaptcha_site_key');

    if (!secretKey || !siteKey) {
      if (cfg.captcha_fallback_policy === 'fail_open') {
        logger.warn('hcaptcha_unconfigured_fail_open', { action: params.action });
        return { ok: true, usedFallback: true };
      }
      if (cfg.captcha_fallback_policy === 'fail_closed') {
        return {
          ok: false,
          statusCode: 503,
          code: 'CAPTCHA_UNAVAILABLE',
          error: 'سرویس hCaptcha هنوز پیکربندی نشده است و سیاست سامانه بر مسدودسازی امن قرار دارد.',
        };
      }
      // fallback_to_internal
      if (!challengeId) {
        return {
          ok: false,
          statusCode: 400,
          code: 'CAPTCHA_FALLBACK_INTERNAL',
          error: 'سرویس hCaptcha فعال نیست؛ لطفاً کپچای داخلی امنیتی را تکمیل کنید.',
        };
      }
      const internal = verifyInternalChallenge(challengeId, answer);
      return internal.ok
        ? { ok: true, usedFallback: true }
        : { ok: false, statusCode: 400, code: 'CAPTCHA_INVALID', error: internal.error };
    }

    // If client already submitted an internal fallback challenge (e.g., hCaptcha widget failed to load in browser)
    if (!hcaptchaToken && challengeId && cfg.captcha_fallback_policy === 'fallback_to_internal') {
      const internal = verifyInternalChallenge(challengeId, answer);
      return internal.ok
        ? { ok: true, usedFallback: true }
        : { ok: false, statusCode: 400, code: 'CAPTCHA_INVALID', error: internal.error };
    }

    if (!hcaptchaToken) {
      return {
        ok: false,
        statusCode: 400,
        code: 'CAPTCHA_REQUIRED',
        error: 'تأیید کپچای امنیتی hCaptcha الزامی است.',
      };
    }

    const verifier = hcaptchaVerifierOverride || defaultVerifyHcaptcha;
    const hRes = await verifier(hcaptchaToken, secretKey, params.ip);
    if (hRes.ok) {
      return { ok: true };
    }

    if (hRes.unavailable) {
      logger.warn('hcaptcha_upstream_unavailable', { action: params.action, policy: cfg.captcha_fallback_policy, reason: hRes.error });
      if (cfg.captcha_fallback_policy === 'fail_open') {
        return { ok: true, usedFallback: true };
      }
      if (cfg.captcha_fallback_policy === 'fail_closed') {
        return {
          ok: false,
          statusCode: 503,
          code: 'CAPTCHA_UNAVAILABLE',
          error: 'سرویس hCaptcha موقتاً در دسترس نیست. لطفاً دقایقی دیگر تلاش کنید.',
        };
      }
      // fallback_to_internal
      if (challengeId) {
        const internal = verifyInternalChallenge(challengeId, answer);
        return internal.ok
          ? { ok: true, usedFallback: true }
          : { ok: false, statusCode: 400, code: 'CAPTCHA_INVALID', error: internal.error };
      }
      return {
        ok: false,
        statusCode: 400,
        code: 'CAPTCHA_FALLBACK_INTERNAL',
        error: 'ارتباط با hCaptcha برقرار نشد؛ لطفاً کپچای داخلی امنیتی را تکمیل کنید.',
      };
    }

    return {
      ok: false,
      statusCode: 400,
      code: 'CAPTCHA_INVALID',
      error: 'تأیید hCaptcha ناموفق بود. لطفاً دوباره تلاش کنید.',
    };
  }

  // Default: internal CAPTCHA
  const internal = verifyInternalChallenge(challengeId, answer);
  if (!internal.ok) {
    return {
      ok: false,
      statusCode: 400,
      code: 'CAPTCHA_INVALID',
      error: internal.error,
    };
  }
  return { ok: true };
}

/**
 * Express middleware enforcing honeypot + Dual CAPTCHA (hCaptcha + internal fallback)
 * on public form endpoints.
 */
export function requirePublicCaptcha(actionName: string) {
  return async (req: AuthedRequest, res: Response, next: NextFunction): Promise<void> => {
    const body = (req.body || {}) as Record<string, unknown>;
    const outcome = await verifyPublicFormSubmission({
      action: actionName,
      ip: getClientIp(req),
      honeypot: body._hp ?? body.website_hp ?? body.honeypot,
      hcaptchaToken: body.hcaptcha_token ?? body.captcha_token,
      challengeId: body.captcha_challenge_id,
      answer: body.captcha_answer,
    });

    if (!outcome.ok) {
      res.status(outcome.statusCode || 400).json({
        error: outcome.error || 'اعتبارسنجی امنیتی فرم ناموفق بود.',
        code: outcome.code || 'CAPTCHA_INVALID',
      });
      return;
    }

    next();
  };
}
