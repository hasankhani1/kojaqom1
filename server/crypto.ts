import crypto from 'node:crypto';
import { argon2id } from '@noble/hashes/argon2.js';

// ============================================================================
// Password Hashing: RFC 9106 Argon2id (Pure JS — 100% cPanel compatible)
// Plus seamless backward verification for legacy scrypt$ hashes
// ============================================================================

const ARGON2_M = 19456; // 19 MiB (OWASP recommended minimum for Argon2id)
const ARGON2_T = 2;     // 2 iterations
const ARGON2_P = 1;     // 1 lane
const ARGON2_DKLEN = 32;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const derived = argon2id(new TextEncoder().encode(password), salt, {
    m: ARGON2_M,
    t: ARGON2_T,
    p: ARGON2_P,
    dkLen: ARGON2_DKLEN,
  });
  const saltB64 = Buffer.from(salt).toString('base64');
  const hashB64 = Buffer.from(derived).toString('base64');
  return `$argon2id$v=19$m=${ARGON2_M},t=${ARGON2_T},p=${ARGON2_P}$${saltB64}$${hashB64}`;
}

export function isLegacyPasswordHash(stored: string): boolean {
  return stored.startsWith('scrypt$');
}

export function verifyPassword(password: string, stored: string): boolean {
  if (!stored || typeof stored !== 'string') return false;

  if (stored.startsWith('$argon2id$')) {
    try {
      const parts = stored.split('$');
      // ['', 'argon2id', 'v=19', 'm=...,t=...,p=...', saltB64, hashB64]
      if (parts.length !== 6) return false;
      const paramPairs = Object.fromEntries(
        parts[3].split(',').map((kv) => {
          const [k, v] = kv.split('=');
          return [k, Number(v)];
        })
      );
      const salt = Buffer.from(parts[4], 'base64');
      const expected = Buffer.from(parts[5], 'base64');
      if (!paramPairs.m || !paramPairs.t || !paramPairs.p || expected.length < 16) {
        return false;
      }
      const derived = Buffer.from(
        argon2id(new TextEncoder().encode(password), salt, {
          m: paramPairs.m,
          t: paramPairs.t,
          p: paramPairs.p,
          dkLen: expected.length,
        })
      );
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }

  // Legacy scrypt$ fallback for existing accounts
  if (stored.startsWith('scrypt$')) {
    try {
      const parts = stored.split('$');
      if (parts.length !== 3) return false;
      const [, salt, hashHex] = parts;
      const derived = crypto.scryptSync(password, salt, 64);
      const expected = Buffer.from(hashHex, 'hex');
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }

  return false;
}

// ============================================================================
// Iranian Mobile Normalization (E.164 +989xxxxxxxxx & Local 09xxxxxxxxx)
// + Automatic Phone Masking for Audit Logs and SMS Logs
// ============================================================================

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function toAsciiDigits(input: string): string {
  let s = input;
  for (let i = 0; i < 10; i++) {
    s = s.replaceAll(FA_DIGITS[i], String(i)).replaceAll(AR_DIGITS[i], String(i));
  }
  return s;
}

export function normalizeIranMobileLocal(raw: string): string {
  let s = toAsciiDigits(raw.trim()).replace(/[^\d+]/g, '');
  if (s.startsWith('+98')) s = '0' + s.slice(3);
  else if (s.startsWith('0098')) s = '0' + s.slice(4);
  else if (s.startsWith('98') && s.length === 12) s = '0' + s.slice(2);
  else if (s.startsWith('9') && s.length === 10) s = '0' + s;
  return /^09\d{9}$/.test(s) ? s : '';
}

export function normalizeIranMobileE164(raw: string): string {
  const local = normalizeIranMobileLocal(raw);
  return local ? `+98${local.slice(1)}` : '';
}

export function maskMobileNumber(mobile: string): string {
  const ascii = toAsciiDigits(mobile.trim());
  const e164 = normalizeIranMobileE164(ascii);
  if (e164) {
    // +989123456789 -> +98912***6789
    return `${e164.slice(0, 6)}***${e164.slice(-4)}`;
  }
  if (ascii.length >= 8) {
    return `${ascii.slice(0, 4)}***${ascii.slice(-3)}`;
  }
  return '***';
}

export function maskPhonesInText(text: string): string {
  if (!text) return text;
  const ascii = toAsciiDigits(text);
  // Match +989xxxxxxxxx, 00989xxxxxxxxx, 989xxxxxxxxx, or 09xxxxxxxxx
  return ascii.replace(/(?:\+98|0098|98|0)9\d{9}\b/g, (match) => maskMobileNumber(match));
}

export function maskPhonesInObject<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return maskPhonesInText(value) as T;
  if (Array.isArray(value)) return value.map((item) => maskPhonesInObject(item)) as T;
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const lower = k.toLowerCase();
      if (lower.includes('password') || lower.includes('secret') || lower.includes('token') || lower.includes('apikey')) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = maskPhonesInObject(v);
      }
    }
    return out as T;
  }
  return value;
}

// ============================================================================
// AES-256-GCM Secrets Vault with Key Versioning & Rotation
// Refuses silent plaintext storage when SECRETS_MASTER_KEY is missing!
// ============================================================================

export class MasterKeyMissingError extends Error {
  code = 'SECRETS_MASTER_KEY_MISSING';
  constructor() {
    super('کلید اصلی رمزنگاری (SECRETS_MASTER_KEY) در متغیرهای محیطی سرور تنظیم نشده است. سیستم برای حفظ امنیت، ذخیره بدون رمزنگاری را مسدود کرده است.');
    this.name = 'MasterKeyMissingError';
  }
}

function deriveKey32(rawKey: string): Buffer {
  const trimmed = rawKey.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }
  try {
    const b64 = Buffer.from(trimmed, 'base64');
    if (b64.length === 32 && b64.toString('base64').replace(/=+$/, '') === trimmed.replace(/=+$/, '')) {
      return b64;
    }
  } catch {
    // Fallback to scrypt derivation below
  }
  return crypto.scryptSync(trimmed, 'kojaqom-crm-vault-v1', 32);
}

export function getActiveMasterKeyVersion(): string {
  return (process.env.SECRETS_KEY_VERSION || 'v1').trim() || 'v1';
}

export function isSecretsMasterKeyConfigured(): boolean {
  const raw = (process.env.SECRETS_MASTER_KEY || '').trim();
  return raw.length >= 16;
}

function getKeyRing(): Map<string, Buffer> {
  const ring = new Map<string, Buffer>();
  const activeRaw = (process.env.SECRETS_MASTER_KEY || '').trim();
  if (activeRaw.length >= 16) {
    ring.set(getActiveMasterKeyVersion(), deriveKey32(activeRaw));
  }
  const prevRaw = (process.env.SECRETS_PREVIOUS_KEYS || '').trim();
  if (prevRaw) {
    try {
      if (prevRaw.startsWith('{')) {
        const parsed = JSON.parse(prevRaw) as Record<string, string>;
        for (const [ver, val] of Object.entries(parsed)) {
          if (val && val.trim().length >= 16 && !ring.has(ver)) {
            ring.set(ver, deriveKey32(val));
          }
        }
      } else {
        for (const pair of prevRaw.split(',')) {
          const idx = pair.indexOf(':');
          if (idx > 0) {
            const ver = pair.slice(0, idx).trim();
            const val = pair.slice(idx + 1).trim();
            if (ver && val.length >= 16 && !ring.has(ver)) {
              ring.set(ver, deriveKey32(val));
            }
          }
        }
      }
    } catch {
      // Ignore malformed previous keys string
    }
  }
  return ring;
}

export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
  authTag: string;
  keyVersion: string;
}

export function encryptVaultValue(plaintext: string): EncryptedPayload {
  if (!isSecretsMasterKeyConfigured()) {
    throw new MasterKeyMissingError();
  }
  const keyVersion = getActiveMasterKeyVersion();
  const key = getKeyRing().get(keyVersion)!;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    keyVersion,
  };
}

export function decryptVaultValue(payload: EncryptedPayload): string {
  const ring = getKeyRing();
  const key = ring.get(payload.keyVersion);
  if (!key) {
    throw new Error(`کلید رمزگشایی نسخه ${payload.keyVersion} در متغیرهای محیطی یافت نشد.`);
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(payload.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(payload.authTag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function buildMaskedHint(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 4) return '••••';
  return `••••${trimmed.slice(-4)}`;
}

// Ephemeral fallback key ONLY for TOTP secret encryption at rest when SECRETS_MASTER_KEY is unset
// (So staff 2FA still works cleanly in first-run preview while Vault still strictly requires SECRETS_MASTER_KEY)
let totpFallbackKey: Buffer | null = null;
function getTotpKey(keyVersion?: string): { key: Buffer; version: string } {
  if (isSecretsMasterKeyConfigured()) {
    const ring = getKeyRing();
    if (keyVersion && ring.has(keyVersion)) {
      return { key: ring.get(keyVersion)!, version: keyVersion };
    }
    const activeVer = getActiveMasterKeyVersion();
    return { key: ring.get(activeVer)!, version: activeVer };
  }
  const jwtFallback = (process.env.JWT_SECRET || '').trim();
  if (jwtFallback.length >= 16) {
    return { key: deriveKey32(`totp:${jwtFallback}`), version: 'jwt-derived' };
  }
  if (!totpFallbackKey) {
    totpFallbackKey = crypto.randomBytes(32);
  }
  return { key: totpFallbackKey, version: 'ephemeral' };
}

export function encryptTotpSecret(secret: string): EncryptedPayload {
  const { key, version } = getTotpKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
    keyVersion: version,
  };
}

export function decryptTotpSecret(payload: EncryptedPayload): string {
  const { key } = getTotpKey(payload.keyVersion);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(payload.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(payload.authTag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

// ============================================================================
// RFC 6238 TOTP 2FA (Pure Node Crypto — Base32 + SHA1 + 30s Step + Replay Guard)
// ============================================================================

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/=+$/g, '').replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20)); // 160-bit secret
}

export function buildOtpAuthUri(email: string, secret: string, issuer = 'KojaQom CRM'): string {
  const label = encodeURIComponent(`${issuer}:${email}`);
  const iss = encodeURIComponent(issuer);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${iss}&algorithm=SHA1&digits=6&period=30`;
}

export function computeTotpCode(secretBase32: string, step: number): string {
  const key = base32Decode(secretBase32);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(step));
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(
  secretBase32: string,
  inputCode: string,
  lastUsedStep = 0,
  nowMs = Date.now()
): { valid: true; matchedStep: number } | { valid: false } {
  const clean = toAsciiDigits(inputCode.trim()).replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return { valid: false };

  const currentStep = Math.floor(nowMs / 1000 / 30);
  const inputBuf = Buffer.from(clean, 'utf8');

  for (const delta of [-1, 0, 1]) {
    const step = currentStep + delta;
    if (step <= lastUsedStep) continue; // Replay protection: block reusing an already-accepted TOTP step
    const expected = computeTotpCode(secretBase32, step);
    const expBuf = Buffer.from(expected, 'utf8');
    if (crypto.timingSafeEqual(inputBuf, expBuf)) {
      return { valid: true, matchedStep: step };
    }
  }
  return { valid: false };
}

// ============================================================================
// Constant-time HMAC Helper for OTP & CSRF
// ============================================================================

export function hmacSha256Hex(secret: string, value: string): string {
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}
