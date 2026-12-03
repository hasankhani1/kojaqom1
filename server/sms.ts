import crypto from 'node:crypto';
import { maskMobileNumber, normalizeIranMobileE164 } from './crypto.ts';
import { db, getCrmSystemSettings } from './db.ts';
import { resolveServerSecret } from './secrets.ts';

export interface SmsSendResult {
  ok: boolean;
  provider: string;
  code?: 'PROVIDER_NOT_CONFIGURED' | 'PROVIDER_HTTP_ERROR' | 'NETWORK_ERROR';
  message?: string;
  providerMessageId?: string;
}

export interface SmsTextPayload {
  mobileE164: string;
  message: string;
  templateCode?: string;
  providerPattern?: string;
  variables?: Record<string, string>;
}

export interface SmsProvider {
  name: string;
  sendOtp(mobileE164: string, otpCode: string): Promise<SmsSendResult>;
  sendText(payload: SmsTextPayload): Promise<SmsSendResult>;
}

let customProviderOverride: SmsProvider | null = null;

/**
 * Allows replacing the SMS provider implementation (pluggable adapter or isolated unit tests).
 */
export function setSmsProviderOverride(provider: SmsProvider | null): void {
  customProviderOverride = provider;
}

/**
 * Safely renders {{variable}} placeholders in SMS templates (plain string replace, never eval).
 */
export function renderSmsTemplate(
  template: string,
  variables: Record<string, string | number | null | undefined> = {}
): string {
  return String(template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const val = variables[key];
    if (val === undefined || val === null) return '';
    return String(val).slice(0, 120);
  });
}

async function dispatchRealTextViaHttp(payload: SmsTextPayload): Promise<SmsSendResult> {
  const cfg = getCrmSystemSettings();
  const apiKey = resolveServerSecret('sms_api_key');
  const sender = resolveServerSecret('sms_sender_number') || '';
  const provider = cfg.sms_provider || 'kavenegar';

  if (!apiKey) {
    return {
      ok: false,
      provider,
      code: 'PROVIDER_NOT_CONFIGURED',
      message: 'کلید واقعی سرویس پیامک (SMS_API_KEY) تنظیم نشده است. ارسال پیامک تا پیکربندی کلید واقعی متوقف می‌ماند.',
    };
  }

  const localMobile = payload.mobileE164.startsWith('+98')
    ? `0${payload.mobileE164.slice(3)}`
    : payload.mobileE164;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      let url = '';
      let init: RequestInit;

      if (provider === 'kavenegar') {
        url = `https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/sms/send.json`;
        const params = new URLSearchParams({
          receptor: localMobile,
          message: payload.message,
          ...(sender ? { sender } : {}),
        });
        init = {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString(),
          signal: controller.signal,
        };
      } else if (provider === 'melipayamak') {
        url = 'https://rest.payamak-panel.com/api/SendSMS/SendSMS';
        init = {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: sender,
            password: apiKey,
            to: localMobile,
            from: sender,
            text: payload.message,
            isFlash: false,
          }),
          signal: controller.signal,
        };
      } else if (provider === 'ghasedak') {
        url = 'https://api.ghasedak.me/v2/sms/send/simple';
        const params = new URLSearchParams({
          receptor: localMobile,
          message: payload.message,
          ...(sender ? { linenumber: sender } : {}),
        });
        init = {
          method: 'POST',
          headers: { apikey: apiKey, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString(),
          signal: controller.signal,
        };
      } else if (provider === 'farazsms') {
        url = 'https://api2.ippanel.com/api/v1/sms/send/webservice/single';
        init = {
          method: 'POST',
          headers: { apikey: apiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sender,
            recipient: [localMobile],
            message: payload.message,
          }),
          signal: controller.signal,
        };
      } else {
        if (!cfg.sms_custom_endpoint || !cfg.sms_custom_endpoint.startsWith('https://')) {
          return {
            ok: false,
            provider,
            code: 'PROVIDER_NOT_CONFIGURED',
            message: 'آدرس HTTPS درگاه پیامک سفارشی در تنظیمات سیستم وارد نشده است.',
          };
        }
        url = cfg.sms_custom_endpoint;
        init = {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: payload.mobileE164,
            sender,
            template: payload.providerPattern || payload.templateCode || '',
            message: payload.message,
            variables: payload.variables || {},
          }),
          signal: controller.signal,
        };
      }

      const resp = await fetch(url, init);
      if (!resp.ok) {
        return {
          ok: false,
          provider,
          code: 'PROVIDER_HTTP_ERROR',
          message: `خطای سرویس‌دهنده پیامک (${provider} - HTTP ${resp.status}) برای شماره ${maskMobileNumber(payload.mobileE164)}`,
        };
      }
      return { ok: true, provider, providerMessageId: `${provider}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}` };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return {
      ok: false,
      provider,
      code: 'NETWORK_ERROR',
      message: `عدم برقراری ارتباط با سرویس‌دهنده پیامک (${provider}). صف پیامک مجدداً تلاش خواهد کرد.`,
    };
  }
}

/**
 * Real SMS Provider dispatcher for Owner OTP.
 * Strictly enforces real configured credentials (never fakes OTP delivery when SMS_API_KEY is unset).
 */
export async function dispatchRealOtpSms(mobileE164: string, otpCode: string): Promise<SmsSendResult> {
  if (customProviderOverride) {
    return customProviderOverride.sendOtp(mobileE164, otpCode);
  }

  const cfg = getCrmSystemSettings();
  const apiKey = resolveServerSecret('sms_api_key');
  const sender = resolveServerSecret('sms_sender_number') || '';
  const provider = cfg.sms_provider || 'kavenegar';

  if (!apiKey) {
    return {
      ok: false,
      provider,
      code: 'PROVIDER_NOT_CONFIGURED',
      message: 'کلید واقعی سرویس پیامک (SMS_API_KEY) در خزانه رازها یا متغیرهای محیطی تنظیم نشده است. ارسال کد تایید تا زمان پیکربندی سرویس پیامک غیرفعال است.',
    };
  }

  const localMobile = mobileE164.startsWith('+98') ? `0${mobileE164.slice(3)}` : mobileE164;
  const template = cfg.sms_otp_template || 'kojaqom-otp';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      let url = '';
      let init: RequestInit;

      if (provider === 'kavenegar') {
        url = `https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/verify/lookup.json`;
        const params = new URLSearchParams({ receptor: localMobile, token: otpCode, template });
        init = {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString(),
          signal: controller.signal,
        };
      } else if (provider === 'melipayamak') {
        url = 'https://rest.payamak-panel.com/api/SendSMS/BaseServiceNumber';
        init = {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: sender,
            password: apiKey,
            to: localMobile,
            bodyId: Number(template) || 0,
            text: otpCode,
          }),
          signal: controller.signal,
        };
      } else if (provider === 'ghasedak') {
        url = 'https://api.ghasedak.me/v2/verification/send/simple';
        const params = new URLSearchParams({
          receptor: localMobile,
          template,
          type: '1',
          param1: otpCode,
        });
        init = {
          method: 'POST',
          headers: { apikey: apiKey, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString(),
          signal: controller.signal,
        };
      } else if (provider === 'farazsms') {
        url = 'https://api2.ippanel.com/api/v1/sms/pattern/normal/send';
        init = {
          method: 'POST',
          headers: { apikey: apiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: template,
            sender,
            recipient: localMobile,
            variable: { code: otpCode },
          }),
          signal: controller.signal,
        };
      } else {
        if (!cfg.sms_custom_endpoint || !cfg.sms_custom_endpoint.startsWith('https://')) {
          return {
            ok: false,
            provider,
            code: 'PROVIDER_NOT_CONFIGURED',
            message: 'آدرس HTTPS درگاه پیامک سفارشی در تنظیمات سیستم وارد نشده است.',
          };
        }
        url = cfg.sms_custom_endpoint;
        init = {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ to: mobileE164, sender, template, code: otpCode }),
          signal: controller.signal,
        };
      }

      const resp = await fetch(url, init);
      if (!resp.ok) {
        return {
          ok: false,
          provider,
          code: 'PROVIDER_HTTP_ERROR',
          message: `خطای سرویس‌دهنده پیامک (${provider} - HTTP ${resp.status}) برای شماره ${maskMobileNumber(mobileE164)}`,
        };
      }
      return { ok: true, provider, providerMessageId: `${provider}-${Date.now()}` };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return {
      ok: false,
      provider,
      code: 'NETWORK_ERROR',
      message: `عدم برقراری ارتباط با سرویس‌دهنده پیامک (${provider}). لطفاً لحظاتی دیگر تلاش کنید.`,
    };
  }
}

export function getActiveSmsProvider(): SmsProvider {
  if (customProviderOverride) return customProviderOverride;
  const cfg = getCrmSystemSettings();
  return {
    name: cfg.sms_provider || 'kavenegar',
    sendOtp: dispatchRealOtpSms,
    sendText: dispatchRealTextViaHttp,
  };
}

// ============================================================================
// Phase 5: SQLite-Backed SMS Queue, Exponential Retry & Masked SMS Logs
// (100% cPanel compatible — zero Redis dependency)
// ============================================================================

export function enqueueSms(params: {
  recipientPhone: string;
  templateCode?: string;
  customBody?: string;
  variables?: Record<string, string | number | null | undefined>;
  sourceType?: string;
  sourceId?: string;
  createdBy?: number | null;
  maxAttempts?: number;
}): { ok: true; queueId: string; recipientMasked: string; renderedBody: string } | { ok: false; error: string } {
  const e164 = normalizeIranMobileE164(params.recipientPhone || '');
  if (!e164) {
    return { ok: false, error: 'شماره موبایل گیرنده معتبر نیست (باید موبایل معتبر ایران باشد).' };
  }

  let renderedBody = String(params.customBody || '').trim();
  const templateCode = String(params.templateCode || '').trim();

  if (templateCode) {
    const tpl = db
      .prepare('SELECT body_template, is_active FROM sms_templates WHERE code = ?')
      .get(templateCode) as { body_template: string; is_active: number } | undefined;
    if (!tpl || tpl.is_active !== 1) {
      return { ok: false, error: `قالب پیامک «${templateCode}» یافت نشد یا غیرفعال است.` };
    }
    renderedBody = renderSmsTemplate(tpl.body_template, params.variables || {});
  }

  if (renderedBody.length < 3 || renderedBody.length > 1000) {
    return { ok: false, error: 'متن پیامک باید بین ۳ تا ۱۰۰۰ کاراکتر باشد.' };
  }

  const queueId = crypto.randomUUID();
  const masked = maskMobileNumber(e164);
  const cleanVars: Record<string, string> = {};
  for (const [k, v] of Object.entries(params.variables || {})) {
    if (v !== undefined && v !== null) cleanVars[k] = String(v).slice(0, 120);
  }

  db.prepare(`
    INSERT INTO sms_queue (
      id, recipient_e164, recipient_masked, template_code, rendered_body, variables_json,
      status, attempt_count, max_attempts, next_attempt_at, source_type, source_id, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, ?, datetime('now'), ?, ?, ?)
  `).run(
    queueId,
    e164,
    masked,
    templateCode,
    renderedBody,
    JSON.stringify(cleanVars),
    Math.min(6, Math.max(1, params.maxAttempts ?? 4)),
    params.sourceType || 'manual',
    String(params.sourceId || ''),
    params.createdBy ?? null
  );

  return { ok: true, queueId, recipientMasked: masked, renderedBody };
}

export async function processSmsQueue(limit = 20): Promise<{
  processed: number;
  sent: number;
  retried: number;
  failed: number;
}> {
  const dueRows = db.prepare(`
    SELECT * FROM sms_queue
    WHERE status IN ('pending', 'retry_pending')
      AND next_attempt_at <= datetime('now')
    ORDER BY created_at ASC
    LIMIT ?
  `).all(Math.max(1, Math.min(100, limit))) as Array<{
    id: string;
    recipient_e164: string;
    recipient_masked: string;
    template_code: string;
    rendered_body: string;
    variables_json: string;
    attempt_count: number;
    max_attempts: number;
  }>;

  const provider = getActiveSmsProvider();
  let sent = 0;
  let retried = 0;
  let failed = 0;

  for (const row of dueRows) {
    const attemptNum = row.attempt_count + 1;
    let variables: Record<string, string> = {};
    try {
      variables = JSON.parse(row.variables_json || '{}');
    } catch {
      variables = {};
    }

    const tplRow = row.template_code
      ? (db.prepare('SELECT provider_pattern FROM sms_templates WHERE code = ?').get(row.template_code) as
          | { provider_pattern: string }
          | undefined)
      : undefined;

    const result = await provider.sendText({
      mobileE164: row.recipient_e164,
      message: row.rendered_body,
      templateCode: row.template_code || undefined,
      providerPattern: tplRow?.provider_pattern || undefined,
      variables,
    });

    const logStatus = result.ok
      ? 'sent'
      : result.code === 'PROVIDER_NOT_CONFIGURED'
        ? 'not_configured'
        : 'failed';

    // ALWAYS store strictly masked mobile number in sms_logs
    db.prepare(`
      INSERT INTO sms_logs (
        queue_id, recipient_masked, template_code, provider, status,
        provider_message_id, error_message, attempt_number
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      row.id,
      row.recipient_masked,
      row.template_code || '',
      result.provider || provider.name,
      logStatus,
      result.providerMessageId || '',
      result.ok ? '' : (result.message || 'خطا در ارسال پیامک'),
      attemptNum
    );

    if (result.ok) {
      sent++;
      // Redact raw E.164 recipient once delivered
      db.prepare(`
        UPDATE sms_queue
        SET status = 'sent', recipient_e164 = recipient_masked, attempt_count = ?,
            provider_message_id = ?, last_error = '', sent_at = datetime('now'), updated_at = datetime('now')
        WHERE id = ?
      `).run(attemptNum, result.providerMessageId || '', row.id);
    } else if (result.code === 'PROVIDER_NOT_CONFIGURED' || attemptNum >= row.max_attempts) {
      failed++;
      db.prepare(`
        UPDATE sms_queue
        SET status = 'failed', recipient_e164 = recipient_masked, attempt_count = ?,
            last_error = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(attemptNum, result.message || 'ارسال پیامک ناموفق بود.', row.id);
    } else {
      retried++;
      // Exponential backoff: 2m, 4m, 8m, ...
      const backoffMinutes = Math.min(60, Math.pow(2, attemptNum));
      db.prepare(`
        UPDATE sms_queue
        SET status = 'retry_pending', attempt_count = ?,
            last_error = ?, next_attempt_at = datetime('now', '+' || ? || ' minutes'),
            updated_at = datetime('now')
        WHERE id = ?
      `).run(attemptNum, result.message || 'خطای موقت درگاه پیامک', backoffMinutes, row.id);
    }
  }

  return { processed: dueRows.length, sent, retried, failed };
}
