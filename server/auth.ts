import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import {
  decryptTotpSecret,
  encryptTotpSecret,
  hashPassword,
  hmacSha256Hex,
  isLegacyPasswordHash,
  normalizeIranMobileE164,
  normalizeIranMobileLocal,
  timingSafeEqualHex,
  verifyPassword,
} from './crypto.ts';
import { db } from './db.ts';
import { getPermissionsForRole, isStaffRole, normalizeRole, roleRequiresTwoFactor, UserRole } from './rbac.ts';

export { hashPassword, isLegacyPasswordHash, normalizeIranMobileE164, verifyPassword };

const JWT_SECRET = process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16
  ? process.env.JWT_SECRET
  : crypto.randomBytes(32).toString('hex');

const OTP_HMAC_SECRET = process.env.OTP_SECRET && process.env.OTP_SECRET.length >= 16
  ? process.env.OTP_SECRET
  : JWT_SECRET;

const ACCESS_TTL_SEC = 15 * 60; // 15 minutes
const CHALLENGE_TTL_SEC = 5 * 60; // 5 minutes for 2FA setup/verify challenge tokens
const REFRESH_TTL_DAYS = 14;
export const REFRESH_COOKIE_NAME = 'kq_refresh';
export const CSRF_COOKIE_NAME = 'kq_csrf';

export interface AuthUser {
  id: number;
  uuid: string;
  name: string;
  email: string;
  phone: string;
  mobile_e164: string | null;
  mobile_verified: boolean;
  role: UserRole;
  permissions: string[];
  is_staff: boolean;
  is_active: boolean;
  totp_enabled: boolean;
  requires_2fa: boolean;
  jwt_version: number;
  owner_id: number | null;
  owner_blocked: boolean;
  portal_active: boolean;
  steward_organization_id: number | null;
  steward_organization_name: string | null;
}

export type TokenScope = 'full' | 'totp_setup' | 'totp_verify';

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function signHmac(data: string): string {
  return crypto.createHmac('sha256', JWT_SECRET).update(data).digest('base64url');
}

export function signAccessToken(payload: {
  sub: number;
  role: string;
  jv: number;
  scope?: TokenScope;
}): string {
  const scope: TokenScope = payload.scope || 'full';
  const ttl = scope === 'full' ? ACCESS_TTL_SEC : CHALLENGE_TTL_SEC;
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(
    JSON.stringify({
      sub: payload.sub,
      role: payload.role,
      jv: payload.jv,
      scope,
      iat: now,
      exp: now + ttl,
    })
  );
  const signature = signHmac(`${header}.${body}`);
  return `${header}.${body}.${signature}`;
}

export function verifyAccessToken(
  token: string,
  expectedScope: TokenScope = 'full'
): { sub: number; role: string; jv: number; scope: TokenScope; exp: number } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = signHmac(`${header}.${body}`);
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      sub: number;
      role: string;
      jv: number;
      scope?: TokenScope;
      exp: number;
    };
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    const tokenScope: TokenScope = decoded.scope || 'full';
    if (tokenScope !== expectedScope) {
      return null;
    }
    return { ...decoded, scope: tokenScope };
  } catch {
    return null;
  }
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function getUserById(userId: number): AuthUser | null {
  const row = db.prepare(`
    SELECT u.id, u.uuid, u.name, u.email, u.phone, u.mobile_e164, u.mobile_verified,
           u.role, u.is_active, u.totp_enabled, u.jwt_version, u.steward_organization_id,
           org.name_fa AS steward_organization_name,
           o.id AS owner_id, COALESCE(o.is_blocked, 0) AS owner_blocked, COALESCE(o.portal_active, 1) AS portal_active
    FROM users u
    LEFT JOIN owners o ON o.user_id = u.id
    LEFT JOIN organizations org ON org.id = u.steward_organization_id
    WHERE u.id = ?
  `).get(userId) as
    | {
        id: number;
        uuid: string | null;
        name: string;
        email: string;
        phone: string;
        mobile_e164: string | null;
        mobile_verified: number;
        role: string;
        is_active: number;
        totp_enabled: number;
        jwt_version: number;
        steward_organization_id: number | null;
        steward_organization_name: string | null;
        owner_id: number | null;
        owner_blocked: number;
        portal_active: number;
      }
    | undefined;

  if (!row) return null;
  const role = normalizeRole(row.role);
  const permissions = getPermissionsForRole(db, role);
  const requires2fa = roleRequiresTwoFactor(db, role);

  return {
    id: row.id,
    uuid: row.uuid || '',
    name: row.name,
    email: row.email,
    phone: row.phone,
    mobile_e164: row.mobile_e164,
    mobile_verified: row.mobile_verified === 1,
    role,
    permissions,
    is_staff: isStaffRole(role),
    is_active: row.is_active !== 0,
    totp_enabled: row.totp_enabled === 1,
    requires_2fa: requires2fa,
    jwt_version: row.jwt_version,
    owner_id: row.owner_id,
    owner_blocked: row.owner_blocked === 1,
    portal_active: row.portal_active === 1,
    steward_organization_id: row.steward_organization_id ?? null,
    steward_organization_name: row.steward_organization_name ?? null,
  };
}

export function saveUserTotpSecret(userId: number, secretBase32: string): void {
  const enc = encryptTotpSecret(secretBase32);
  db.prepare(`
    UPDATE users
    SET totp_secret_enc = ?, totp_iv = ?, totp_tag = ?, totp_key_version = ?
    WHERE id = ?
  `).run(enc.ciphertext, enc.iv, enc.authTag, enc.keyVersion, userId);
}

export function loadUserTotpSecret(userId: number): { secret: string; lastStep: number; enabled: boolean } | null {
  const row = db
    .prepare('SELECT totp_secret_enc, totp_iv, totp_tag, totp_key_version, totp_enabled, totp_last_step FROM users WHERE id = ?')
    .get(userId) as
    | {
        totp_secret_enc: string | null;
        totp_iv: string | null;
        totp_tag: string | null;
        totp_key_version: string | null;
        totp_enabled: number;
        totp_last_step: number;
      }
    | undefined;

  if (!row || !row.totp_secret_enc || !row.totp_iv || !row.totp_tag || !row.totp_key_version) {
    return null;
  }
  try {
    const secret = decryptTotpSecret({
      ciphertext: row.totp_secret_enc,
      iv: row.totp_iv,
      authTag: row.totp_tag,
      keyVersion: row.totp_key_version,
    });
    return { secret, lastStep: Number(row.totp_last_step || 0), enabled: row.totp_enabled === 1 };
  } catch {
    return null;
  }
}

export function issueSessionTokens(
  user: AuthUser,
  opts?: { familyId?: string; ip?: string; userAgent?: string }
): {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
  expiresIn: number;
} {
  const accessToken = signAccessToken({ sub: user.id, role: user.role, jv: user.jwt_version, scope: 'full' });
  const refreshToken = crypto.randomBytes(40).toString('base64url');
  const csrfToken = crypto.randomBytes(24).toString('base64url');
  const tokenHash = sha256(refreshToken);
  const csrfHash = sha256(csrfToken);
  const fam = opts?.familyId || crypto.randomUUID();
  const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 86400 * 1000).toISOString();

  db.prepare(`
    INSERT INTO refresh_tokens (user_id, token_hash, family_id, csrf_token_hash, ip_address, user_agent, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(user.id, tokenHash, fam, csrfHash, opts?.ip || '', (opts?.userAgent || '').slice(0, 240), expiresAt);

  db.prepare(`UPDATE users SET last_login_at = datetime('now'), failed_login_attempts = 0, locked_until = NULL WHERE id = ?`).run(user.id);

  return { accessToken, refreshToken, csrfToken, expiresIn: ACCESS_TTL_SEC };
}

export function rotateRefreshToken(
  rawToken: string,
  meta?: { ip?: string; userAgent?: string }
):
  | {
      user: AuthUser;
      accessToken: string;
      refreshToken: string;
      csrfToken: string;
      expiresIn: number;
    }
  | { error: string; reused?: boolean } {
  const hash = sha256(rawToken);
  const row = db.prepare(`
    SELECT id, user_id, family_id, expires_at, revoked_at, replaced_by_hash
    FROM refresh_tokens
    WHERE token_hash = ?
  `).get(hash) as
    | {
        id: number;
        user_id: number;
        family_id: string;
        expires_at: string;
        revoked_at: string | null;
        replaced_by_hash: string | null;
      }
    | undefined;

  if (!row) {
    return { error: 'توکن نوسازی نامعتبر است.' };
  }

  // Refresh Token Reuse Detection: revoke ALL user sessions immediately
  if (row.revoked_at || row.replaced_by_hash) {
    revokeAllUserSessions(row.user_id);
    return { error: 'تلاش مجدد با توکن منقضی شناسایی شد؛ همه نشست‌ها برای امنیت بیشتر لغو شدند.', reused: true };
  }

  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare(`UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE id = ?`).run(row.id);
    return { error: 'نشست شما منقضی شده است. لطفاً مجدداً وارد شوید.' };
  }

  const user = getUserById(row.user_id);
  if (!user || !user.is_active) {
    revokeAllUserSessions(row.user_id);
    return { error: 'حساب کاربری غیرفعال یا یافت نشد.' };
  }

  const next = issueSessionTokens(user, { familyId: row.family_id, ip: meta?.ip, userAgent: meta?.userAgent });
  const nextHash = sha256(next.refreshToken);
  db.prepare(`
    UPDATE refresh_tokens
    SET revoked_at = datetime('now'), replaced_by_hash = ?
    WHERE id = ?
  `).run(nextHash, row.id);

  return { user, ...next };
}

export function revokeSingleRefreshToken(rawToken: string): void {
  const hash = sha256(rawToken);
  db.prepare(`UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE token_hash = ?`).run(hash);
}

export function revokeAllUserSessions(userId: number): void {
  db.prepare('UPDATE users SET jwt_version = jwt_version + 1 WHERE id = ?').run(userId);
  db.prepare(`UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL`).run(userId);
}

function getCookieSameSiteAttrs(): string {
  // Default SameSite=None; Partitioned for embedded preview iframes;
  // Set COOKIE_SAMESITE=lax on standalone cPanel domains to emit SameSite=Lax.
  const mode = (process.env.COOKIE_SAMESITE || 'none').toLowerCase();
  if (mode === 'lax') {
    return 'HttpOnly; Secure; SameSite=Lax';
  }
  return 'HttpOnly; Secure; SameSite=None; Partitioned';
}

export function setRefreshCookie(res: Response, refreshToken: string): void {
  res.setHeader(
    'Set-Cookie',
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(refreshToken)}; Path=/api/auth; Max-Age=${REFRESH_TTL_DAYS * 86400}; ${getCookieSameSiteAttrs()}`
  );
}

export function clearRefreshCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${REFRESH_COOKIE_NAME}=; Path=/api/auth; Max-Age=0; ${getCookieSameSiteAttrs()}`
  );
}

export function hasAdminConfigured(): boolean {
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPass.length >= 10) return true;
  const row = db.prepare(`SELECT id FROM users WHERE role = 'owner_admin' AND is_active = 1 LIMIT 1`).get();
  return Boolean(row);
}

export function verifyCookieOrigin(req: Request): boolean {
  const requestedWith = req.headers['x-requested-with'];
  if (requestedWith === 'KojaQomSPA') return true;
  const csrfHeader = req.headers['x-csrf-token'];
  if (typeof csrfHeader === 'string' && csrfHeader.length >= 16) return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    return parsed.host === host;
  } catch {
    return false;
  }
}

export function normalizeIranMobile(raw: string): string {
  return normalizeIranMobileLocal(raw);
}

// ============================================================================
// Owner SMS OTP Engine (6-digit, HMAC-SHA256 hashed, 2-min TTL, max 5 attempts,
// constant-time verification)
// ============================================================================

export function hashOtpMobile(mobileE164: string): string {
  return hmacSha256Hex(OTP_HMAC_SECRET, `mobile:${mobileE164}`);
}

export function hashOtpCode(mobileE164: string, code: string): string {
  return hmacSha256Hex(OTP_HMAC_SECRET, `otp:${mobileE164}:${code}`);
}

export function generateSixDigitOtp(): string {
  const num = crypto.randomInt(100000, 1000000);
  return String(num);
}

export function createOtpChallenge(mobileE164: string, clientIp: string): {
  challengeId: string;
  otpCode: string;
  expiresAtIso: string;
} {
  const challengeId = crypto.randomUUID();
  const otpCode = generateSixDigitOtp();
  const mobileHash = hashOtpMobile(mobileE164);
  const codeHash = hashOtpCode(mobileE164, otpCode);
  const ipHash = hmacSha256Hex(OTP_HMAC_SECRET, `ip:${clientIp}`);
  const expiresAtIso = new Date(Date.now() + 2 * 60 * 1000).toISOString(); // Exact 2-minute expiry

  const tx = db.transaction(() => {
    // Invalidate previous active OTPs for this mobile
    db.prepare(`UPDATE otp_challenges SET consumed_at = datetime('now') WHERE mobile_e164_hash = ? AND consumed_at IS NULL`).run(mobileHash);
    db.prepare(`
      INSERT INTO otp_challenges (id, mobile_e164_hash, code_hash, expires_at, attempts, max_attempts, ip_hash)
      VALUES (?, ?, ?, ?, 0, 5, ?)
    `).run(challengeId, mobileHash, codeHash, expiresAtIso, ipHash);
  });
  tx();

  return { challengeId, otpCode, expiresAtIso };
}

export function verifyOtpChallenge(
  mobileE164: string,
  inputCode: string
): { ok: true } | { ok: false; reason: 'invalid' | 'expired' | 'locked' } {
  const mobileHash = hashOtpMobile(mobileE164);
  const row = db.prepare(`
    SELECT id, code_hash, expires_at, attempts, max_attempts, consumed_at
    FROM otp_challenges
    WHERE mobile_e164_hash = ? AND consumed_at IS NULL
    ORDER BY created_at DESC
    LIMIT 1
  `).get(mobileHash) as
    | {
        id: string;
        code_hash: string;
        expires_at: string;
        attempts: number;
        max_attempts: number;
        consumed_at: string | null;
      }
    | undefined;

  // Always compute candidate hash so timing stays uniform even if no challenge exists
  const candidateHash = hashOtpCode(mobileE164, inputCode.trim());
  const dummyHash = hashOtpCode('+989000000000', '000000');

  if (!row) {
    timingSafeEqualHex(candidateHash, dummyHash);
    return { ok: false, reason: 'invalid' };
  }

  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare(`UPDATE otp_challenges SET consumed_at = datetime('now') WHERE id = ?`).run(row.id);
    timingSafeEqualHex(candidateHash, dummyHash);
    return { ok: false, reason: 'expired' };
  }

  if (row.attempts >= row.max_attempts) {
    db.prepare(`UPDATE otp_challenges SET consumed_at = datetime('now') WHERE id = ?`).run(row.id);
    timingSafeEqualHex(candidateHash, dummyHash);
    return { ok: false, reason: 'locked' };
  }

  const matched = timingSafeEqualHex(candidateHash, row.code_hash);
  if (!matched) {
    const nextAttempts = row.attempts + 1;
    db.prepare(`
      UPDATE otp_challenges
      SET attempts = ?, consumed_at = CASE WHEN ? >= max_attempts THEN datetime('now') ELSE NULL END
      WHERE id = ?
    `).run(nextAttempts, nextAttempts, row.id);
    return { ok: false, reason: nextAttempts >= row.max_attempts ? 'locked' : 'invalid' };
  }

  db.prepare(`UPDATE otp_challenges SET consumed_at = datetime('now') WHERE id = ?`).run(row.id);
  return { ok: true };
}
