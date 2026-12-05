import crypto from 'node:crypto';
import dns from 'node:dns';
import net from 'node:net';
import { buildMaskedHint, decryptTotpSecret, encryptTotpSecret, EncryptedPayload, hmacSha256Hex } from './crypto.ts';
import { db } from './db.ts';

export const WEBHOOK_EVENT_TYPES = [
  { key: 'lead.created', label_fa: 'ثبت لید جدید' },
  { key: 'lead.stage_changed', label_fa: 'تغییر مرحله لید در پایپ‌لاین' },
  { key: 'payment.succeeded', label_fa: 'پرداخت موفق اشتراک' },
  { key: 'subscription.expiring', label_fa: 'نزدیک شدن به انقضای پلن (۷/۳/۱ روز)' },
  { key: 'ticket.unanswered', label_fa: 'تیکت بی‌پاسخ مانده' },
  { key: 'task.created', label_fa: 'ایجاد وظیفه پیگیری' },
  { key: 'suggestion.submitted', label_fa: 'ثبت پیشنهاد اصلاح مردمی یا متولی' },
  { key: 'content.published', label_fa: 'انتشار محتوای جدید در مرجع دانش' },
  { key: 'content.stale', label_fa: 'هشدار نیاز به راستی‌آزمایی مجدد (>۱۲ ماه)' },
] as const;

export type WebhookEventType = (typeof WEBHOOK_EVENT_TYPES)[number]['key'];
export const WEBHOOK_EVENT_SET = new Set<string>(WEBHOOK_EVENT_TYPES.map((e) => e.key));

export type DnsLookupFn = (
  hostname: string
) => Promise<Array<{ address: string; family: number }>>;

let dnsLookupOverride: DnsLookupFn | null = null;

/**
 * Allows deterministic DNS resolution testing (e.g. verifying SSRF DNS-rebinding & private IP blocking).
 */
export function setWebhookDnsLookupOverride(fn: DnsLookupFn | null): void {
  dnsLookupOverride = fn;
}

async function resolveHostAddresses(hostname: string): Promise<Array<{ address: string; family: number }>> {
  if (dnsLookupOverride) {
    return dnsLookupOverride(hostname);
  }
  const results = await dns.promises.lookup(hostname, { all: true, verbatim: true });
  return results.map((r) => ({ address: r.address, family: r.family }));
}

function parseIpv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let val = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    val = (val << 8) | n;
  }
  return val >>> 0;
}

function ipv4InCidr(ipInt: number, baseIp: string, prefixLen: number): boolean {
  const baseInt = parseIpv4ToInt(baseIp);
  if (baseInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

/**
 * Comprehensive SSRF IPv4 & IPv6 blocklist:
 * Blocks loopback, RFC1918 private, link-local (AWS/GCP metadata 169.254.169.254),
 * CGNAT (100.64.0.0/10), IPv6 ULA (fc00::/7), link-local (fe80::/10), multicast,
 * unspecified, documentation, and IPv4-mapped IPv6 addresses (::ffff:127.0.0.1).
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  const ipType = net.isIP(ip);

  if (ipType === 4) {
    const ipInt = parseIpv4ToInt(ip);
    if (ipInt === null) return true;
    const blockedRanges: Array<[string, number]> = [
      ['0.0.0.0', 8],          // "This" network
      ['10.0.0.0', 8],         // RFC 1918 private
      ['100.64.0.0', 10],      // Carrier-grade NAT (RFC 6598)
      ['127.0.0.0', 8],        // Loopback
      ['169.254.0.0', 16],     // Link-local & cloud metadata (169.254.169.254)
      ['172.16.0.0', 12],      // RFC 1918 private
      ['192.0.0.0', 24],       // IETF protocol assignments
      ['192.0.2.0', 24],       // TEST-NET-1
      ['192.88.99.0', 24],     // 6to4 relay anycast
      ['192.168.0.0', 16],     // RFC 1918 private
      ['198.18.0.0', 15],      // Benchmarking
      ['198.51.100.0', 24],    // TEST-NET-2
      ['203.0.113.0', 24],     // TEST-NET-3
      ['224.0.0.0', 4],        // Multicast
      ['240.0.0.0', 4],        // Reserved / Broadcast
    ];
    return blockedRanges.some(([base, len]) => ipv4InCidr(ipInt, base, len));
  }

  if (ipType === 6) {
    if (ip === '::' || ip === '::1') return true;
    // Check IPv4-mapped IPv6 addresses (::ffff:127.0.0.1 or ::ffff:7f00:1)
    if (ip.startsWith('::ffff:')) {
      const tail = ip.slice(7);
      if (net.isIP(tail) === 4) {
        return isPrivateOrReservedIp(tail);
      }
      const hexParts = tail.split(':');
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          const mappedV4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
          return isPrivateOrReservedIp(mappedV4);
        }
      }
      return true;
    }

    // Expand leading hextet for prefix checks
    const firstHextetStr = ip.split(':')[0] || '0';
    const first = parseInt(firstHextetStr, 16);
    if (Number.isNaN(first)) return true;

    // fc00::/7 (Unique Local Addresses: fc00..fdff)
    if ((first & 0xfe00) === 0xfc00) return true;
    // fe80::/10 (Link-local: fe80..febf)
    if ((first & 0xffc0) === 0xfe80) return true;
    // fec0::/10 (Deprecated site-local)
    if ((first & 0xffc0) === 0xfec0) return true;
    // ff00::/8 (Multicast)
    if ((first & 0xff00) === 0xff00) return true;
    // 0000::/8 (Unspecified / reserved)
    if ((first & 0xff00) === 0x0000) return true;
    // 2001:db8::/32 (Documentation)
    if (ip.startsWith('2001:db8:') || ip.startsWith('2001:0db8:')) return true;
    return false;
  }

  // Unrecognized address -> fail closed!
  return true;
}

const FORBIDDEN_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
  'metadata',
  'instance-data',
]);

/**
 * Validates an outbound webhook URL strictly:
 * 1) HTTPS scheme ONLY (rejects http://, file://, etc.)
 * 2) Rejects embedded credentials (user:pass@host)
 * 3) Rejects forbidden local/internal hostnames
 * 4) Resolves DNS A/AAAA records and rejects if ANY resolved IP is private, loopback, or link-local!
 */
export async function validateOutboundWebhookUrl(
  rawUrl: string
): Promise<{ ok: true; normalizedUrl: string; resolvedIps: string[] } | { ok: false; error: string }> {
  let parsed: URL;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    return { ok: false, error: 'آدرس وب‌هوک نامعتبر است.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'وب‌هوک خروجی فقط با پروتکل امن HTTPS مجاز است.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'آدرس وب‌هوک نباید شامل نام کاربری یا رمز عبور در URL باشد.' };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname) {
    return { ok: false, error: 'نام دامنه وب‌هوک نامعتبر است.' };
  }

  if (
    FORBIDDEN_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    return { ok: false, error: 'ارسال وب‌هوک به دامنه‌های محلی یا داخلی مجاز نیست (محافظت SSRF).' };
  }

  // If hostname is a literal IP, inspect directly without DNS
  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrReservedIp(hostname)) {
      return { ok: false, error: 'ارسال وب‌هوک به نشانی IP خصوصی، محلی یا لینک-لوکال مسدود است (محافظت SSRF).' };
    }
    return { ok: true, normalizedUrl: parsed.toString(), resolvedIps: [hostname] };
  }

  // Resolve DNS records and inspect ALL returned A / AAAA addresses
  let records: Array<{ address: string; family: number }>;
  try {
    records = await resolveHostAddresses(hostname);
  } catch {
    return { ok: false, error: 'امکان ترجمه DNS دامنه وب‌هوک وجود ندارد.' };
  }

  if (!records || records.length === 0) {
    return { ok: false, error: 'هیچ رکورد IP معتبری برای دامنه وب‌هوک یافت نشد.' };
  }

  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      return {
        ok: false,
        error: `دامنه وب‌هوک به نشانی غیرمجاز داخلی (${rec.address}) اشاره دارد و توسط محافظ SSRF مسدود شد.`,
      };
    }
  }

  return {
    ok: true,
    normalizedUrl: parsed.toString(),
    resolvedIps: records.map((r) => r.address),
  };
}

export function encryptWebhookSecret(plainSecret: string): { ciphertextJson: string; hint: string } {
  const enc = encryptTotpSecret(plainSecret);
  return {
    ciphertextJson: JSON.stringify(enc),
    hint: buildMaskedHint(plainSecret),
  };
}

export function decryptWebhookSecret(ciphertextJson: string): string {
  const payload = JSON.parse(ciphertextJson) as EncryptedPayload;
  return decryptTotpSecret(payload);
}

export function signWebhookPayload(secret: string, timestampSec: number, rawBody: string): string {
  return `sha256=${hmacSha256Hex(secret, `${timestampSec}.${rawBody}`)}`;
}

export function enqueueWebhookEvent(
  eventType: string,
  payload: Record<string, unknown>,
  specificWebhookId?: string
): string[] {
  const rows = specificWebhookId
    ? (db.prepare('SELECT id, subscribed_events_json FROM webhooks WHERE id = ? AND is_active = 1').all(specificWebhookId) as Array<{
        id: string;
        subscribed_events_json: string;
      }>)
    : (db.prepare('SELECT id, subscribed_events_json FROM webhooks WHERE is_active = 1').all() as Array<{
        id: string;
        subscribed_events_json: string;
      }>);

  const deliveryIds: string[] = [];
  const ins = db.prepare(`
    INSERT INTO webhook_deliveries (
      id, webhook_id, event_type, payload_json, status, attempt_count, max_attempts, next_attempt_at
    ) VALUES (?, ?, ?, ?, 'pending', 0, 4, datetime('now'))
  `);

  const envelope = {
    event: eventType,
    occurred_at: new Date().toISOString(),
    data: payload,
  };
  const payloadJson = JSON.stringify(envelope);

  for (const wh of rows) {
    if (!specificWebhookId) {
      let subscribed: string[] = [];
      try {
        subscribed = JSON.parse(wh.subscribed_events_json || '[]');
      } catch {
        subscribed = [];
      }
      if (!subscribed.includes(eventType)) continue;
    }
    const deliveryId = crypto.randomUUID();
    ins.run(deliveryId, wh.id, eventType, payloadJson);
    deliveryIds.push(deliveryId);
  }

  return deliveryIds;
}

export async function processWebhookDeliveries(limit = 20): Promise<{
  processed: number;
  delivered: number;
  retried: number;
  failed: number;
  blockedSsrf: number;
}> {
  const rows = db.prepare(`
    SELECT d.*, w.url AS webhook_url, w.secret_ciphertext, w.is_active AS webhook_active
    FROM webhook_deliveries d
    INNER JOIN webhooks w ON w.id = d.webhook_id
    WHERE d.status IN ('pending', 'retry_pending')
      AND d.next_attempt_at <= datetime('now')
    ORDER BY d.created_at ASC
    LIMIT ?
  `).all(Math.max(1, Math.min(100, limit))) as Array<{
    id: string;
    webhook_id: string;
    event_type: string;
    payload_json: string;
    attempt_count: number;
    max_attempts: number;
    webhook_url: string;
    secret_ciphertext: string;
    webhook_active: number;
  }>;

  let delivered = 0;
  let retried = 0;
  let failed = 0;
  let blockedSsrf = 0;

  for (const row of rows) {
    const attemptNum = row.attempt_count + 1;

    if (row.webhook_active !== 1) {
      failed++;
      db.prepare(`
        UPDATE webhook_deliveries
        SET status = 'failed', attempt_count = ?, last_error = 'وب‌هوک غیرفعال شده است.', updated_at = datetime('now')
        WHERE id = ?
      `).run(attemptNum, row.id);
      continue;
    }

    // Re-validate DNS & SSRF right before EVERY outbound request (prevents DNS rebinding!)
    const ssrfCheck = await validateOutboundWebhookUrl(row.webhook_url);
    if (!ssrfCheck.ok) {
      blockedSsrf++;
      db.prepare(`
        UPDATE webhook_deliveries
        SET status = 'blocked_ssrf', attempt_count = ?, last_error = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(attemptNum, ssrfCheck.error, row.id);
      continue;
    }

    let secret = '';
    try {
      secret = decryptWebhookSecret(row.secret_ciphertext);
    } catch {
      failed++;
      db.prepare(`
        UPDATE webhook_deliveries
        SET status = 'failed', attempt_count = ?, last_error = 'خطا در رمزگشایی کلید امضای وب‌هوک.', updated_at = datetime('now')
        WHERE id = ?
      `).run(attemptNum, row.id);
      continue;
    }

    const timestampSec = Math.floor(Date.now() / 1000);
    const signature = signWebhookPayload(secret, timestampSec, row.payload_json);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetch(ssrfCheck.normalizedUrl, {
        method: 'POST',
        redirect: 'manual', // NEVER follow 3xx redirects (blocks redirect-to-localhost/metadata SSRF)
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'User-Agent': 'KojaQom-CRM-Webhook/1.0',
          'X-KojaQom-Event': row.event_type,
          'X-KojaQom-Delivery': row.id,
          'X-KojaQom-Timestamp': String(timestampSec),
          'X-KojaQom-Signature': signature,
        },
        body: row.payload_json,
        signal: controller.signal,
      });

      const bodyText = (await resp.text().catch(() => '')).slice(0, 300);

      if (resp.status >= 200 && resp.status < 300) {
        delivered++;
        db.prepare(`
          UPDATE webhook_deliveries
          SET status = 'delivered', http_status = ?, response_excerpt = ?,
              attempt_count = ?, last_error = '', delivered_at = datetime('now'), updated_at = datetime('now')
          WHERE id = ?
        `).run(resp.status, bodyText, attemptNum, row.id);
      } else if (resp.status >= 300 && resp.status < 400) {
        // Reject redirects for SSRF safety
        failed++;
        db.prepare(`
          UPDATE webhook_deliveries
          SET status = 'blocked_ssrf', http_status = ?, response_excerpt = ?, attempt_count = ?,
              last_error = 'تغییر مسیر (HTTP Redirect) در وب‌هوک خروجی به دلایل امنیتی مسدود است.',
              updated_at = datetime('now')
          WHERE id = ?
        `).run(resp.status, bodyText, attemptNum, row.id);
      } else if (attemptNum >= row.max_attempts || (resp.status >= 400 && resp.status < 500 && resp.status !== 429)) {
        failed++;
        db.prepare(`
          UPDATE webhook_deliveries
          SET status = 'failed', http_status = ?, response_excerpt = ?, attempt_count = ?,
              last_error = ?, updated_at = datetime('now')
          WHERE id = ?
        `).run(resp.status, bodyText, attemptNum, `HTTP ${resp.status}`, row.id);
      } else {
        retried++;
        const backoffMinutes = Math.min(60, Math.pow(2, attemptNum));
        db.prepare(`
          UPDATE webhook_deliveries
          SET status = 'retry_pending', http_status = ?, response_excerpt = ?, attempt_count = ?,
              last_error = ?, next_attempt_at = datetime('now', '+' || ? || ' minutes'), updated_at = datetime('now')
          WHERE id = ?
        `).run(resp.status, bodyText, attemptNum, `HTTP ${resp.status}`, backoffMinutes, row.id);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message.slice(0, 200) : 'خطای شبکه در ارسال وب‌هوک';
      if (attemptNum >= row.max_attempts) {
        failed++;
        db.prepare(`
          UPDATE webhook_deliveries
          SET status = 'failed', attempt_count = ?, last_error = ?, updated_at = datetime('now')
          WHERE id = ?
        `).run(attemptNum, msg, row.id);
      } else {
        retried++;
        const backoffMinutes = Math.min(60, Math.pow(2, attemptNum));
        db.prepare(`
          UPDATE webhook_deliveries
          SET status = 'retry_pending', attempt_count = ?, last_error = ?,
              next_attempt_at = datetime('now', '+' || ? || ' minutes'), updated_at = datetime('now')
          WHERE id = ?
        `).run(attemptNum, msg, backoffMinutes, row.id);
      }
    } finally {
      clearTimeout(timer);
    }
  }

  return { processed: rows.length, delivered, retried, failed, blockedSsrf };
}
