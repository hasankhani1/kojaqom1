import crypto from 'node:crypto';
import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import {
  clearRefreshCookie,
  createOtpChallenge,
  getUserById,
  hasAdminConfigured,
  hashPassword,
  isLegacyPasswordHash,
  issueSessionTokens,
  loadUserTotpSecret,
  normalizeIranMobile,
  normalizeIranMobileE164,
  REFRESH_COOKIE_NAME,
  revokeAllUserSessions,
  revokeSingleRefreshToken,
  rotateRefreshToken,
  saveUserTotpSecret,
  setRefreshCookie,
  signAccessToken,
  verifyAccessToken,
  verifyCookieOrigin,
  verifyOtpChallenge,
  verifyPassword,
} from '../auth.ts';
import { buildOtpAuthUri, generateTotpSecret, maskMobileNumber, verifyTotpCode } from '../crypto.ts';
import { consumeRateLimit, db, getCrmSystemSettings, logAudit } from '../db.ts';
import { AuthedRequest, getClientIp, noStoreCache, rateLimit, requireAuth } from '../middleware.ts';
import { isStaffRole } from '../rbac.ts';
import { dispatchRealOtpSms } from '../sms.ts';

export const authRouter = Router();
authRouter.use(noStoreCache);

const setupAdminSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(150),
  password: z.string().min(10, 'رمز عبور مدیر اصلی باید حداقل ۱۰ کاراکتر باشد.').max(128),
});

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(150),
  password: z.string().min(8).max(128),
  phone: z.string().trim().max(25).optional(),
  account_type: z.enum(['citizen', 'owner']).optional(),
  brand_name: z.string().trim().max(120).optional(),
});

const loginSchema = z
  .object({
    email: z.string().trim().email().max(150).optional(),
    mobile: z.string().trim().min(10).max(20).optional(),
    password: z.string().min(1).max(128),
  })
  .refine((v) => Boolean(v.email || v.mobile), {
    message: 'نشانی ایمیل یا شماره موبایل معتبر و رمز عبور الزامی است.',
  });

const totpCodeSchema = z.object({
  token: z.string().min(20),
  code: z.string().trim().min(6).max(10),
});

const otpRequestSchema = z.object({
  mobile: z.string().trim().min(10).max(20),
});

const otpVerifySchema = z.object({
  mobile: z.string().trim().min(10).max(20),
  code: z.string().trim().min(6).max(10),
  name: z.string().trim().min(2).max(100).optional(),
  brand_name: z.string().trim().max(120).optional(),
});

async function buildTotpSetupPayload(user: NonNullable<ReturnType<typeof getUserById>>) {
  let existing = loadUserTotpSecret(user.id);
  let secret = existing?.secret;
  if (!secret) {
    secret = generateTotpSecret();
    saveUserTotpSecret(user.id, secret);
  }
  const otpauthUrl = buildOtpAuthUri(user.email, secret, 'KojaQom CRM');
  const qrDataUrl = await QRCode.toDataURL(otpauthUrl, { width: 220, margin: 1 });
  const setupToken = signAccessToken({ sub: user.id, role: user.role, jv: user.jwt_version, scope: 'totp_setup' });
  return {
    requires2faSetup: true,
    setupToken,
    secret,
    otpauthUrl,
    qrDataUrl,
    email: user.email,
    role: user.role,
  };
}

authRouter.get('/status', (req: AuthedRequest, res) => {
  const crmCfg = getCrmSystemSettings();
  res.json({
    adminSetupRequired: !hasAdminConfigured(),
    user: req.user || null,
    defaultLocale: crmCfg.default_locale,
    captchaProvider: crmCfg.captcha_provider,
  });
});

/**
 * First-Run owner_admin Bootstrap (Argon2id + immediate mandatory TOTP 2FA setup)
 */
authRouter.post('/setup-admin', rateLimit('auth_setup', 5, 15 * 60 * 1000), async (req: AuthedRequest, res) => {
  if (hasAdminConfigured()) {
    res.status(409).json({ error: 'حساب مدیر اصلی قبلاً راه‌اندازی شده است.' });
    return;
  }

  const parsed = setupAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات ورودی نامعتبر است.' });
    return;
  }

  const name = parsed.data.name;
  const email = parsed.data.email.toLowerCase();
  const pwHash = hashPassword(parsed.data.password);

  try {
    const createTx = db.transaction(() => {
      const existingAdmin = db.prepare(`SELECT id FROM users WHERE role = 'owner_admin' LIMIT 1`).get();
      if (existingAdmin) throw new Error('ALREADY_CLAIMED');
      const existingEmail = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
      if (existingEmail) throw new Error('EMAIL_EXISTS');

      const info = db.prepare(`
        INSERT INTO users (uuid, name, email, phone, password_hash, role, is_active, totp_enabled)
        VALUES (?, ?, ?, '', ?, 'owner_admin', 1, 0)
      `).run(crypto.randomUUID(), name, email, pwHash);
      return Number(info.lastInsertRowid);
    });

    const userId = createTx();
    const user = getUserById(userId)!;

    logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      actorName: user.name,
      action: 'owner_admin_first_run_setup',
      refType: 'user',
      refId: user.uuid || user.id,
      details: 'راه‌اندازی اولیه حساب مدیر اصلی (owner_admin) و شروع فعال‌سازی 2FA',
      ip: getClientIp(req),
    });

    const setupPayload = await buildTotpSetupPayload(user);
    res.status(201).json(setupPayload);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'ALREADY_CLAIMED') {
      res.status(409).json({ error: 'حساب مدیر اصلی قبلاً ثبت شده است.' });
      return;
    }
    if (msg === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'این نشانی ایمیل قبلاً در سامانه ثبت شده است.' });
      return;
    }
    res.status(500).json({ error: 'خطا در راه‌اندازی حساب مدیر اصلی.' });
  }
});

/**
 * Citizen & Business Owner Registration (Note: phone is stored unverified until verified via OTP!)
 */
authRouter.post('/register', rateLimit('auth_register', 8, 15 * 60 * 1000), (req: AuthedRequest, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات ثبت‌نام نامعتبر است.' });
    return;
  }

  const name = parsed.data.name;
  const email = parsed.data.email.toLowerCase();
  const rawPhone = parsed.data.phone || '';
  const accountType = parsed.data.account_type === 'owner' ? 'owner' : 'citizen';
  const brandName = parsed.data.brand_name || '';

  let phone = '';
  if (rawPhone) {
    phone = normalizeIranMobile(rawPhone);
    if (!phone) {
      res.status(400).json({ error: 'فرمت شماره موبایل معتبر نیست (مثال: 09123456789).' });
      return;
    }
  }

  const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
  if (existing) {
    res.status(409).json({ error: 'امکان ثبت‌نام با این مشخصات وجود ندارد. در صورت داشتن حساب، وارد شوید.' });
    return;
  }

  if (phone) {
    const mobileE164 = normalizeIranMobileE164(phone);
    const existingPhone = db
      .prepare(`SELECT id FROM users WHERE phone = ? OR (mobile_e164 IS NOT NULL AND mobile_e164 = ?) LIMIT 1`)
      .get(phone, mobileE164 || '');
    if (existingPhone) {
      res.status(409).json({ error: 'امکان ثبت‌نام با این مشخصات وجود ندارد. در صورت داشتن حساب، وارد شوید.' });
      return;
    }
  }

  const pwHash = hashPassword(parsed.data.password);
  const role = accountType === 'owner' ? 'owner' : 'citizen';

  const registerTx = db.transaction(() => {
    // mobile_e164 & mobile_verified remain NULL/0 until explicitly verified by SMS OTP
    const info = db.prepare(`
      INSERT INTO users (uuid, name, email, phone, mobile_e164, mobile_verified, password_hash, role, is_active)
      VALUES (?, ?, ?, ?, NULL, 0, ?, ?, 1)
    `).run(crypto.randomUUID(), name, email, phone, pwHash, role);
    const uid = Number(info.lastInsertRowid);

    if (accountType === 'owner') {
      db.prepare(`
        INSERT INTO owners (user_id, name, brand_name, phone, email, verified, portal_active, is_blocked)
        VALUES (?, ?, ?, ?, ?, 0, 1, 0)
      `).run(uid, name, brandName || name, phone, email);
    }
    return uid;
  });

  const userId = registerTx();
  const user = getUserById(userId)!;
  const tokens = issueSessionTokens(user, { ip: getClientIp(req), userAgent: String(req.headers['user-agent'] || '') });
  setRefreshCookie(res, tokens.refreshToken);

  logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    actorName: user.name,
    action: 'user_registered',
    refType: 'user',
    refId: user.uuid || user.id,
    details: `ثبت‌نام با نقش ${role}`,
    ip: getClientIp(req),
  });

  res.status(201).json({
    accessToken: tokens.accessToken,
    csrfToken: tokens.csrfToken,
    expiresIn: tokens.expiresIn,
    user,
  });
});

/**
 * Staff & User Email+Password Login (Argon2id + brute-force lockout + mandatory TOTP 2FA gate)
 */
async function handlePasswordLogin(req: AuthedRequest, res: import('express').Response, staffOnly: boolean) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'نشانی ایمیل یا شماره موبایل معتبر و رمز عبور الزامی است.' });
    return;
  }

  const email = parsed.data.email ? parsed.data.email.toLowerCase() : '';
  const rawMobile = parsed.data.mobile || '';
  const password = parsed.data.password;
  const clientIp = getClientIp(req);

  if (staffOnly && !email) {
    res.status(400).json({ error: 'ورود کارکنان فقط با نشانی ایمیل و رمز عبور مجاز است.' });
    return;
  }

  // Environment-configured owner_admin override (always overrides any claimed fallback hash)
  const envAdminPass = (process.env.ADMIN_PASSCODE || '').trim();
  const envAdminEmail = (process.env.ADMIN_EMAIL || 'admin@kojaqom.ir').trim().toLowerCase();
  if (email && envAdminPass.length >= 10 && email === envAdminEmail) {
    const passBuf = Buffer.from(password);
    const envBuf = Buffer.from(envAdminPass);
    const matches = passBuf.length === envBuf.length && crypto.timingSafeEqual(passBuf, envBuf);
    if (matches) {
      let adminRow = db.prepare(`SELECT id FROM users WHERE email = ?`).get(envAdminEmail) as { id: number } | undefined;
      if (!adminRow) {
        const info = db.prepare(`
          INSERT INTO users (uuid, name, email, phone, password_hash, role, is_active)
          VALUES (?, 'مدیر اصلی سامانه', ?, '', ?, 'owner_admin', 1)
        `).run(crypto.randomUUID(), envAdminEmail, hashPassword(envAdminPass));
        adminRow = { id: Number(info.lastInsertRowid) };
      } else {
        db.prepare(`UPDATE users SET role = 'owner_admin', is_active = 1 WHERE id = ?`).run(adminRow.id);
      }
      const user = getUserById(adminRow.id)!;
      if (user.requires_2fa) {
        if (!user.totp_enabled) {
          res.json(await buildTotpSetupPayload(user));
          return;
        }
        const challengeToken = signAccessToken({ sub: user.id, role: user.role, jv: user.jwt_version, scope: 'totp_verify' });
        res.json({ requires2faVerify: true, challengeToken, email: user.email, role: user.role });
        return;
      }
      const tokens = issueSessionTokens(user, { ip: clientIp, userAgent: String(req.headers['user-agent'] || '') });
      setRefreshCookie(res, tokens.refreshToken);
      res.json({ accessToken: tokens.accessToken, csrfToken: tokens.csrfToken, expiresIn: tokens.expiresIn, user });
      return;
    }
  }

  type UserLoginRow = {
    id: number;
    email: string;
    password_hash: string;
    role: string;
    is_active: number;
    failed_login_attempts: number;
    locked_until: string | null;
  };

  let row: UserLoginRow | undefined;
  let auditActorLabel = email;

  if (email) {
    row = db.prepare(`
      SELECT id, email, password_hash, role, is_active, failed_login_attempts, locked_until
      FROM users WHERE email = ?
    `).get(email) as UserLoginRow | undefined;
  } else {
    const localMobile = normalizeIranMobile(rawMobile);
    const mobileE164 = normalizeIranMobileE164(rawMobile);
    if (!localMobile || !mobileE164) {
      res.status(400).json({ error: 'فرمت شماره موبایل معتبر نیست (مثال: 09123456789).' });
      return;
    }
    auditActorLabel = maskMobileNumber(mobileE164);
    row = db.prepare(`
      SELECT id, email, password_hash, role, is_active, failed_login_attempts, locked_until
      FROM users
      WHERE (mobile_e164 = ? AND mobile_verified = 1) OR phone = ?
      ORDER BY mobile_verified DESC, id ASC
      LIMIT 1
    `).get(mobileE164, localMobile) as UserLoginRow | undefined;

    if (row && isStaffRole(row.role)) {
      res.status(403).json({ error: 'کارکنان سامانه باید با ایمیل و رمز عبور + تایید دومرحله‌ای وارد شوند.' });
      return;
    }
  }

  if (!row) {
    res.status(401).json({ error: email ? 'ایمیل یا رمز عبور اشتباه است.' : 'شماره موبایل یا رمز عبور اشتباه است.' });
    return;
  }

  if (row.is_active === 0) {
    res.status(403).json({ error: 'حساب کاربری غیرفعال شده است. با مدیر سیستم تماس بگیرید.' });
    return;
  }

  if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) {
    const mins = Math.max(1, Math.ceil((new Date(row.locked_until).getTime() - Date.now()) / 60000));
    res.status(423).json({ error: `حساب کاربری به‌دلیل تلاش‌های ناموفق متعدد موقتاً قفل شده است (${mins} دقیقه باقی‌مانده).` });
    return;
  }

  if (!verifyPassword(password, row.password_hash)) {
    const nextFails = (row.failed_login_attempts || 0) + 1;
    const lockUntil = nextFails >= 5 ? new Date(Date.now() + 10 * 60 * 1000).toISOString() : null;
    db.prepare('UPDATE users SET failed_login_attempts = ?, locked_until = ? WHERE id = ?').run(nextFails, lockUntil, row.id);

    logAudit({
      actorUserId: row.id,
      actorRole: row.role,
      actorName: auditActorLabel,
      action: 'auth_login_failed',
      refType: 'user',
      refId: row.id,
      details: lockUntil ? 'قفل موقت حساب پس از ۵ تلاش ناموفق' : `تلاش ناموفق ورود (${nextFails})`,
      ip: clientIp,
    });

    res.status(401).json({ error: email ? 'ایمیل یا رمز عبور اشتباه است.' : 'شماره موبایل یا رمز عبور اشتباه است.' });
    return;
  }

  // Transparently upgrade legacy scrypt$ hashes to Argon2id on successful login
  if (isLegacyPasswordHash(row.password_hash)) {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), row.id);
  }

  const user = getUserById(row.id)!;
  if (staffOnly && !isStaffRole(user.role)) {
    res.status(403).json({ error: 'این صفحه منحصراً برای ورود کارکنان کجاقم است.' });
    return;
  }

  // Enforce mandatory TOTP 2FA for owner_admin, manager, and any staff role holding settings.* or payment.*
  if (user.requires_2fa) {
    if (!user.totp_enabled) {
      res.json(await buildTotpSetupPayload(user));
      return;
    }
    const challengeToken = signAccessToken({ sub: user.id, role: user.role, jv: user.jwt_version, scope: 'totp_verify' });
    res.json({ requires2faVerify: true, challengeToken, email: user.email, role: user.role });
    return;
  }

  const tokens = issueSessionTokens(user, { ip: clientIp, userAgent: String(req.headers['user-agent'] || '') });
  setRefreshCookie(res, tokens.refreshToken);

  logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    actorName: user.name,
    action: 'auth_login_success',
    refType: 'user',
    refId: user.uuid || user.id,
    details: `ورود موفق (${user.role})`,
    ip: clientIp,
  });

  res.json({
    accessToken: tokens.accessToken,
    csrfToken: tokens.csrfToken,
    expiresIn: tokens.expiresIn,
    user,
  });
}

authRouter.post('/login', rateLimit('auth_login', 15, 15 * 60 * 1000), (req: AuthedRequest, res) => {
  void handlePasswordLogin(req, res, false);
});

authRouter.post('/staff/login', rateLimit('auth_staff_login', 12, 15 * 60 * 1000), (req: AuthedRequest, res) => {
  void handlePasswordLogin(req, res, true);
});

/**
 * Complete Mandatory TOTP 2FA Enrollment
 */
authRouter.post('/totp/enable', rateLimit('auth_totp', 10, 10 * 60 * 1000), (req: AuthedRequest, res) => {
  const parsed = totpCodeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'توکن راه‌اندازی و کد ۶ رقمی تایید الزامی است.' });
    return;
  }

  const payload = verifyAccessToken(parsed.data.token, 'totp_setup');
  if (!payload) {
    res.status(401).json({ error: 'توکن راه‌اندازی 2FA منقضی یا نامعتبر است؛ لطفاً دوباره وارد شوید.' });
    return;
  }

  const user = getUserById(payload.sub);
  if (!user || !user.is_active || user.jwt_version !== payload.jv) {
    res.status(401).json({ error: 'نشست معتبر نیست.' });
    return;
  }

  const totp = loadUserTotpSecret(user.id);
  if (!totp) {
    res.status(400).json({ error: 'کلید 2FA یافت نشد؛ مجدداً فرآیند ورود را آغاز کنید.' });
    return;
  }

  const check = verifyTotpCode(totp.secret, parsed.data.code, totp.lastStep);
  if (!check.valid) {
    res.status(401).json({ error: 'کد ۶ رقمی اپلیکیشن احراز هویت اشتباه یا منقضی است.' });
    return;
  }

  db.prepare('UPDATE users SET totp_enabled = 1, totp_last_step = ? WHERE id = ?').run(check.matchedStep, user.id);
  const refreshedUser = getUserById(user.id)!;
  const tokens = issueSessionTokens(refreshedUser, {
    ip: getClientIp(req),
    userAgent: String(req.headers['user-agent'] || ''),
  });
  setRefreshCookie(res, tokens.refreshToken);

  logAudit({
    actorUserId: refreshedUser.id,
    actorRole: refreshedUser.role,
    actorName: refreshedUser.name,
    action: 'auth_totp_enabled',
    refType: 'user',
    refId: refreshedUser.uuid || refreshedUser.id,
    details: 'فعال‌سازی موفق تایید دومرحله‌ای (TOTP) و ورود به CRM',
    ip: getClientIp(req),
  });

  res.json({
    accessToken: tokens.accessToken,
    csrfToken: tokens.csrfToken,
    expiresIn: tokens.expiresIn,
    user: refreshedUser,
  });
});

/**
 * Verify TOTP 2FA Code on Returning Staff Login
 */
authRouter.post('/totp/verify', rateLimit('auth_totp_verify', 10, 10 * 60 * 1000), (req: AuthedRequest, res) => {
  const parsed = totpCodeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'توکن تایید و کد ۶ رقمی الزامی است.' });
    return;
  }

  const payload = verifyAccessToken(parsed.data.token, 'totp_verify');
  if (!payload) {
    res.status(401).json({ error: 'زمان تایید دومرحله‌ای به پایان رسیده است؛ مجدداً وارد شوید.' });
    return;
  }

  const user = getUserById(payload.sub);
  if (!user || !user.is_active || user.jwt_version !== payload.jv) {
    res.status(401).json({ error: 'حساب کاربری معتبر نیست.' });
    return;
  }

  const totp = loadUserTotpSecret(user.id);
  if (!totp || !totp.enabled) {
    res.status(400).json({ error: 'تایید دومرحله‌ای برای این حساب فعال نیست.' });
    return;
  }

  const check = verifyTotpCode(totp.secret, parsed.data.code, totp.lastStep);
  if (!check.valid) {
    logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      actorName: user.name,
      action: 'auth_totp_failed',
      refType: 'user',
      refId: user.uuid || user.id,
      details: 'ورود کد 2FA اشتباه یا تکراری',
      ip: getClientIp(req),
    });
    res.status(401).json({ error: 'کد ۶ رقمی نامعتبر یا قبلاً استفاده شده است.' });
    return;
  }

  db.prepare('UPDATE users SET totp_last_step = ? WHERE id = ?').run(check.matchedStep, user.id);
  const tokens = issueSessionTokens(user, {
    ip: getClientIp(req),
    userAgent: String(req.headers['user-agent'] || ''),
  });
  setRefreshCookie(res, tokens.refreshToken);

  logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    actorName: user.name,
    action: 'auth_staff_login_2fa_verified',
    refType: 'user',
    refId: user.uuid || user.id,
    details: `ورود کارکنان با تایید دومرحله‌ای (${user.role})`,
    ip: getClientIp(req),
  });

  res.json({
    accessToken: tokens.accessToken,
    csrfToken: tokens.csrfToken,
    expiresIn: tokens.expiresIn,
    user,
  });
});

/**
 * Owner SMS OTP Request:
 * - 6-digit OTP, HMAC-SHA256 hashed, 2-min TTL, max 5 attempts
 * - Atomic rate limit: max 3 requests / 10 min per phone AND max 10 requests / 10 min per IP
 * - Strictly requires real SMS_API_KEY (never fakes OTP delivery)
 * - Uniform response text & timing whether phone exists or not (blocks enumeration)
 */
authRouter.post('/otp/request', async (req: AuthedRequest, res) => {
  const startedAt = Date.now();
  const parsed = otpRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'لطفاً شماره موبایل معتبر ایران وارد کنید (مثال: 09123456789).' });
    return;
  }

  const mobileE164 = normalizeIranMobileE164(parsed.data.mobile);
  if (!mobileE164) {
    res.status(400).json({ error: 'فرمت شماره موبایل ایران معتبر نیست.' });
    return;
  }

  const clientIp = getClientIp(req);

  // Separate atomic rate limits for IP and mobile number
  const ipLimit = consumeRateLimit(`otp_req_ip:${clientIp}`, 10, 10 * 60 * 1000);
  if (!ipLimit.allowed) {
    res.setHeader('Retry-After', String(ipLimit.retryAfterSec));
    res.status(429).json({ error: `تعداد درخواست‌های این نشانی IP از حد مجاز گذشته است. لطفاً ${ipLimit.retryAfterSec} ثانیه دیگر تلاش کنید.` });
    return;
  }

  const phoneLimit = consumeRateLimit(`otp_req_phone:${mobileE164}`, 3, 10 * 60 * 1000);
  if (!phoneLimit.allowed) {
    res.setHeader('Retry-After', String(phoneLimit.retryAfterSec));
    res.status(429).json({ error: `حداکثر ۳ درخواست کد تایید در ۱۰ دقیقه برای هر شماره مجاز است. لطفاً ${phoneLimit.retryAfterSec} ثانیه صبر کنید.` });
    return;
  }

  // Create challenge & dispatch via REAL SMS provider
  const challenge = createOtpChallenge(mobileE164, clientIp);
  const smsResult = await dispatchRealOtpSms(mobileE164, challenge.otpCode);

  if (!smsResult.ok) {
    // Consume the undelivered challenge so it cannot linger
    db.prepare(`UPDATE otp_challenges SET consumed_at = datetime('now') WHERE id = ?`).run(challenge.challengeId);
    const status = smsResult.code === 'PROVIDER_NOT_CONFIGURED' ? 503 : 502;
    res.status(status).json({ error: smsResult.message, code: smsResult.code });
    return;
  }

  logAudit({
    actorRole: 'owner',
    actorName: maskMobileNumber(mobileE164),
    action: 'otp_requested',
    refType: 'otp',
    refId: challenge.challengeId,
    details: `ارسال کد تایید به ${maskMobileNumber(mobileE164)} از طریق ${smsResult.provider}`,
    ip: clientIp,
  });

  // Pad response timing slightly so existing vs non-existing numbers exhibit identical latency
  const elapsed = Date.now() - startedAt;
  if (elapsed < 180) {
    await new Promise((r) => setTimeout(r, 180 - elapsed));
  }

  // Exact same response message for existing and non-existing numbers!
  res.json({
    ok: true,
    expiresInSec: 120,
    message: 'در صورت معتبر بودن شماره، کد تایید ۶ رقمی پیامک شد (اعتبار ۲ دقیقه).',
  });
});

/**
 * Owner SMS OTP Verify:
 * - Constant-time hash check, 2-min expiry, max 5 attempts
 * - Staff accounts are strictly forbidden from OTP login
 * - Mobile is bound & marked verified ONLY after successful OTP verification (unique verified mobile)
 */
authRouter.post('/otp/verify', rateLimit('otp_verify_ip', 20, 10 * 60 * 1000), (req: AuthedRequest, res) => {
  const parsed = otpVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'شماره موبایل و کد ۶ رقمی الزامی است.' });
    return;
  }

  const mobileE164 = normalizeIranMobileE164(parsed.data.mobile);
  if (!mobileE164) {
    res.status(400).json({ error: 'شماره موبایل معتبر نیست.' });
    return;
  }

  const check = verifyOtpChallenge(mobileE164, parsed.data.code);
  if (!check.ok) {
    const msg =
      check.reason === 'expired'
        ? 'اعتبار کد تایید ۲ دقیقه‌ای به پایان رسیده است؛ لطفاً کد جدید دریافت کنید.'
        : check.reason === 'locked'
          ? 'تعداد تلاش‌های اشتباه برای این کد به حداکثر (۵ بار) رسید؛ کد جدید درخواست کنید.'
          : 'کد تایید واردشده نامعتبر است.';
    res.status(401).json({ error: msg });
    return;
  }

  const localMobile = `0${mobileE164.slice(3)}`;
  const clientIp = getClientIp(req);

  // Check if mobile already belongs to an existing verified user
  const existingUser = db
    .prepare('SELECT id, role, is_active FROM users WHERE mobile_e164 = ? AND mobile_verified = 1 LIMIT 1')
    .get(mobileE164) as { id: number; role: string; is_active: number } | undefined;

  if (existingUser) {
    if (isStaffRole(existingUser.role)) {
      res.status(403).json({ error: 'کارکنان سامانه نمی‌توانند با کد پیامکی وارد شوند؛ از ورود ایمیل و رمز عبور + 2FA استفاده کنید.' });
      return;
    }
    if (existingUser.is_active === 0) {
      res.status(403).json({ error: 'حساب کاربری شما غیرفعال شده است.' });
      return;
    }

    const user = getUserById(existingUser.id)!;
    const tokens = issueSessionTokens(user, { ip: clientIp, userAgent: String(req.headers['user-agent'] || '') });
    setRefreshCookie(res, tokens.refreshToken);

    logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      actorName: user.name,
      action: 'owner_otp_login',
      refType: 'user',
      refId: user.uuid || user.id,
      details: `ورود مالک با OTP (${maskMobileNumber(mobileE164)})`,
      ip: clientIp,
    });

    res.json({ accessToken: tokens.accessToken, csrfToken: tokens.csrfToken, expiresIn: tokens.expiresIn, user });
    return;
  }

  // If authenticated non-staff user is binding their verified mobile, bind atomically
  if (req.user) {
    if (isStaffRole(req.user.role)) {
      res.status(403).json({ error: 'حساب‌های کارکنان از مسیر OTP پشتیبانی نمی‌کنند.' });
      return;
    }
    db.prepare('UPDATE users SET mobile_e164 = ?, phone = ?, mobile_verified = 1 WHERE id = ?').run(
      mobileE164,
      localMobile,
      req.user.id
    );
    const updatedUser = getUserById(req.user.id)!;
    res.json({ ok: true, user: updatedUser, message: 'شماره موبایل شما با موفقیت تایید و به حساب متصل شد.' });
    return;
  }

  // Otherwise create a new verified Owner account atomically
  const syntheticEmail = `owner_${mobileE164.slice(1)}@mobile.kojaqom.ir`;
  const displayName = parsed.data.name || `مالک ${maskMobileNumber(mobileE164)}`;
  const brandName = parsed.data.brand_name || displayName;
  const randomPasswordHash = hashPassword(crypto.randomBytes(24).toString('base64url'));

  const newUserId = db.transaction(() => {
    const uInfo = db.prepare(`
      INSERT INTO users (uuid, name, email, phone, mobile_e164, mobile_verified, password_hash, role, is_active)
      VALUES (?, ?, ?, ?, ?, 1, ?, 'owner', 1)
    `).run(crypto.randomUUID(), displayName, syntheticEmail, localMobile, mobileE164, randomPasswordHash);
    const uid = Number(uInfo.lastInsertRowid);

    db.prepare(`
      INSERT INTO owners (user_id, name, brand_name, phone, email, verified, portal_active, is_blocked)
      VALUES (?, ?, ?, ?, ?, 1, 1, 0)
    `).run(uid, displayName, brandName, localMobile, syntheticEmail);

    return uid;
  })();

  const user = getUserById(newUserId)!;
  const tokens = issueSessionTokens(user, { ip: clientIp, userAgent: String(req.headers['user-agent'] || '') });
  setRefreshCookie(res, tokens.refreshToken);

  logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    actorName: user.name,
    action: 'owner_otp_registered',
    refType: 'user',
    refId: user.uuid || user.id,
    details: `ایجاد و تایید حساب مالک با OTP (${maskMobileNumber(mobileE164)})`,
    ip: clientIp,
  });

  res.status(201).json({
    accessToken: tokens.accessToken,
    csrfToken: tokens.csrfToken,
    expiresIn: tokens.expiresIn,
    user,
  });
});

/**
 * Rotate Refresh Token -> New Access Token
 */
authRouter.post('/refresh', rateLimit('auth_refresh', 30, 15 * 60 * 1000), (req: AuthedRequest, res) => {
  if (!verifyCookieOrigin(req)) {
    res.status(403).json({ error: 'درخواست نامعتبر از مبدا ناشناس.' });
    return;
  }
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
  if (!rawToken || typeof rawToken !== 'string') {
    res.status(401).json({ error: 'نشست فعال یافت نشد.' });
    return;
  }

  const rotated = rotateRefreshToken(rawToken, {
    ip: getClientIp(req),
    userAgent: String(req.headers['user-agent'] || ''),
  });
  if ('error' in rotated) {
    clearRefreshCookie(res);
    res.status(401).json({ error: rotated.error });
    return;
  }

  setRefreshCookie(res, rotated.refreshToken);
  res.json({
    accessToken: rotated.accessToken,
    csrfToken: rotated.csrfToken,
    expiresIn: rotated.expiresIn,
    user: rotated.user,
  });
});

authRouter.post('/logout', (req: AuthedRequest, res) => {
  if (!verifyCookieOrigin(req)) {
    res.status(403).json({ error: 'درخواست نامعتبر.' });
    return;
  }
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
  if (rawToken && typeof rawToken === 'string') {
    revokeSingleRefreshToken(rawToken);
  }
  clearRefreshCookie(res);
  res.json({ ok: true });
});

authRouter.post('/revoke-all', requireAuth, (req: AuthedRequest, res) => {
  revokeAllUserSessions(req.user!.id);
  clearRefreshCookie(res);
  logAudit({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    actorName: req.user!.name,
    action: 'user_revoke_all_sessions',
    refType: 'user',
    refId: req.user!.uuid || req.user!.id,
    details: 'لغو تمام نشست‌های فعال توسط کاربر',
    ip: getClientIp(req),
  });
  res.json({ ok: true, message: 'تمام نشست‌های فعال شما در همه دستگاه‌ها لغو شد.' });
});
