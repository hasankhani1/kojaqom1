import type { NextFunction, Request, Response } from 'express';
import { AuthUser, getUserById, verifyAccessToken } from './auth.ts';
import { consumeRateLimit, db, getCrmSystemSettings } from './db.ts';
import { isStaffRole, roleHasPermission } from './rbac.ts';

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

function normalizeIp(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('::ffff:')) return trimmed.slice(7);
  return trimmed;
}

function getTrustedProxies(): Set<string> {
  const set = new Set<string>();
  const cfg = getCrmSystemSettings();
  for (const p of cfg.trusted_proxies || []) {
    if (p && typeof p === 'string') set.add(normalizeIp(p));
  }
  const envRaw = (process.env.TRUSTED_PROXIES || '').trim();
  if (envRaw) {
    for (const p of envRaw.split(',')) {
      if (p.trim()) set.add(normalizeIp(p));
    }
  }
  return set;
}

/**
 * Trusted-Proxy-Only Client IP extraction.
 * Ignores spoofed X-Forwarded-For headers unless the direct peer socket is explicitly listed in trusted_proxies!
 */
export function getClientIp(req: Request): string {
  const peerIp = normalizeIp(req.socket?.remoteAddress || '127.0.0.1');
  const trusted = getTrustedProxies();

  if (trusted.has(peerIp) || trusted.has('*')) {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.trim().length > 0) {
      const parts = fwd.split(',').map((s) => normalizeIp(s)).filter(Boolean);
      // Walk from right to left and take the first non-trusted proxy hop (prevents client-prepended spoofed IPs)
      for (let i = parts.length - 1; i >= 0; i--) {
        if (!trusted.has(parts[i])) {
          return parts[i];
        }
      }
      if (parts.length > 0) return parts[0];
    }
  }
  return peerIp;
}

export function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  // Optional X-Frame-Options for standalone cPanel deployments (keep off inside AI Studio preview iframe)
  if (process.env.ENABLE_FRAME_DENY === 'true') {
    res.setHeader('X-Frame-Options', 'DENY');
  }
  // Strict CSP in production (dev mode needs Vite HMR/module transform friendliness)
  if (process.env.NODE_ENV === 'production') {
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' https://js.hcaptcha.com",
        "style-src 'self'",
        "img-src 'self' data: https://*.basemaps.cartocdn.com https://*.tile.openstreetmap.org",
        "font-src 'self'",
        "connect-src 'self' https://hcaptcha.com https://*.hcaptcha.com",
        "frame-src https://newassets.hcaptcha.com https://*.hcaptcha.com",
        "object-src 'none'",
        "base-uri 'self'",
      ].join('; ')
    );
  }
  next();
}

export function noStoreCache(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  next();
}

/**
 * Atomic SQLite Sliding-Window Rate Limiter (cPanel shared-hosting compatible).
 */
export function rateLimit(bucketName: string, maxRequests: number, windowMs: number) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const id = req.user ? `u:${req.user.id}` : `ip:${getClientIp(req)}`;
    const key = `${bucketName}:${id}`;
    const result = consumeRateLimit(key, maxRequests, windowMs);

    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
      res.status(429).json({
        error: `تعداد درخواست‌های شما از حد مجاز فراتر رفته است. لطفاً ${result.retryAfterSec} ثانیه دیگر تلاش کنید.`,
      });
      return;
    }

    next();
  };
}

export function attachOptionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    // STRICT: Only 'full' scope tokens authenticate API routes (2FA challenge tokens are rejected here!)
    const payload = verifyAccessToken(token, 'full');
    if (payload) {
      const user = getUserById(payload.sub);
      if (user && user.is_active && user.jwt_version === payload.jv) {
        req.user = user;
      }
    }
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'برای انجام این عملیات باید وارد حساب کاربری خود شوید.' });
    return;
  }
  if (!req.user.is_active) {
    res.status(403).json({ error: 'حساب کاربری شما غیرفعال شده است.' });
    return;
  }
  next();
}

/**
 * Centralized Deny-by-Default RBAC Permission Guard.
 * Every CRM endpoint declares the exact permission required.
 */
export function requirePermission(permission: string) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'احراز هویت کارکنان الزامی است.' });
      return;
    }
    if (!req.user.is_active) {
      res.status(403).json({ error: 'حساب کاربری شما غیرفعال شده است.' });
      return;
    }
    if (!isStaffRole(req.user.role)) {
      res.status(403).json({ error: 'دسترسی به پنل مدیریت CRM فقط برای کارکنان مجاز است.' });
      return;
    }
    if (req.user.requires_2fa && !req.user.totp_enabled) {
      res.status(403).json({
        error: 'برای نقش شما فعال‌سازی احراز هویت دو‌مرحله‌ای (TOTP) اجباری است.',
        code: 'TWO_FACTOR_REQUIRED',
      });
      return;
    }
    if (!roleHasPermission(db, req.user.role, permission)) {
      res.status(403).json({
        error: `نقش «${req.user.role}» فاقد مجوز «${permission}» برای انجام این عملیات است.`,
        code: 'PERMISSION_DENIED',
      });
      return;
    }
    next();
  };
}

export function requireOwnerAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'احراز هویت مدیر اصلی الزامی است.' });
    return;
  }
  if (!req.user.is_active || req.user.role !== 'owner_admin') {
    res.status(403).json({ error: 'این عملیات منحصراً در اختیار مدیر اصلی (owner_admin) است.' });
    return;
  }
  if (req.user.requires_2fa && !req.user.totp_enabled) {
    res.status(403).json({ error: 'تکمیل احراز هویت دو‌مرحله‌ای (TOTP) الزامی است.', code: 'TWO_FACTOR_REQUIRED' });
    return;
  }
  next();
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'احراز هویت مدیریت الزامی است.' });
    return;
  }
  if (!req.user.is_active || !isStaffRole(req.user.role)) {
    res.status(403).json({ error: 'شما مجوز دسترسی به پنل مدیریت CRM را ندارید.' });
    return;
  }
  if (req.user.requires_2fa && !req.user.totp_enabled) {
    res.status(403).json({ error: 'تکمیل احراز هویت دو‌مرحله‌ای (TOTP) الزامی است.', code: 'TWO_FACTOR_REQUIRED' });
    return;
  }
  next();
}

export function requireOwner(allowBlocked = false) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'برای دسترسی به پنل کسب‌وکار ابتدا وارد شوید.' });
      return;
    }
    if (!req.user.is_active) {
      res.status(403).json({ error: 'حساب کاربری شما غیرفعال شده است.' });
      return;
    }
    if (!req.user.owner_id) {
      res.status(403).json({ error: 'حساب کاربری شما به پرونده صاحب کسب‌وکار متصل نیست.' });
      return;
    }
    if (!req.user.portal_active) {
      res.status(403).json({ error: 'دسترسی پنل کسب‌وکار شما موقتاً غیرفعال شده است.' });
      return;
    }
    if (req.user.owner_blocked && !allowBlocked) {
      res.status(423).json({
        error: 'پرونده کسب‌وکار شما مسدود است و فقط بخش تیکت پشتیبانی برای درخواست رفع مسدودیت باز است.',
      });
      return;
    }
    next();
  };
}

/**
 * Institutional Steward Guard (IDOR-safe):
 * Restricts steward access strictly to users with role='steward' bound to a verified organization.
 * Stewards can ONLY suggest edits for places owned by their assigned organization, never direct publish.
 */
export function requireSteward(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'برای دسترسی متولی نهاد ابتدا وارد شوید.' });
    return;
  }
  if (!req.user.is_active) {
    res.status(403).json({ error: 'حساب کاربری شما غیرفعال شده است.' });
    return;
  }
  if (req.user.role !== 'steward' || !req.user.steward_organization_id) {
    res.status(403).json({ error: 'حساب شما به عنوان متولی تاییدشده هیچ نهادی ثبت نشده است.' });
    return;
  }
  next();
}

export function assertStewardOwnsPlace(
  user: AuthUser,
  placeId: number
): { ok: true; place: { id: number; title: string; organization_id: number; content_layer: string } } | { ok: false; status: number; error: string } {
  if (user.role !== 'steward' || !user.steward_organization_id) {
    return { ok: false, status: 403, error: 'دسترسی متولی معتبر نیست.' };
  }
  const place = db
    .prepare('SELECT id, title, organization_id, content_layer FROM places WHERE id = ?')
    .get(placeId) as { id: number; title: string; organization_id: number | null; content_layer: string } | undefined;

  if (!place) {
    return { ok: false, status: 404, error: 'مکان مورد نظر یافت نشد.' };
  }
  if (!place.organization_id || place.organization_id !== user.steward_organization_id) {
    return {
      ok: false,
      status: 403,
      error: 'دسترسی غیرمجاز: متولی هر نهاد فقط به مکان‌های زیرمجموعهٔ همان نهاد دسترسی دارد.',
    };
  }
  return {
    ok: true,
    place: {
      id: place.id,
      title: place.title,
      organization_id: place.organization_id,
      content_layer: place.content_layer,
    },
  };
}

export function idempotencyGuard(req: AuthedRequest, res: Response, next: NextFunction): void {
  const rawKey = req.headers['idempotency-key'];
  if (typeof rawKey !== 'string' || rawKey.trim().length < 8 || rawKey.trim().length > 120) {
    return next();
  }
  const key = `${req.method}:${req.path}:${req.user?.id || 'guest'}:${rawKey.trim()}`;
  const existing = db.prepare(`SELECT status_code, response_json FROM idempotency_keys WHERE key = ?`).get(key) as
    | { status_code: number; response_json: string }
    | undefined;

  if (existing) {
    res.setHeader('X-Idempotent-Replayed', 'true');
    res.status(existing.status_code).json(JSON.parse(existing.response_json));
    return;
  }

  const origJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.statusCode >= 200 && res.statusCode < 500) {
      try {
        db.prepare(`
          INSERT OR IGNORE INTO idempotency_keys (key, method, route, user_id, status_code, response_json)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(key, req.method, req.path, req.user?.id ?? null, res.statusCode, JSON.stringify(body));
      } catch {
        // Ignore storage collision
      }
    }
    return origJson(body);
  }) as Response['json'];

  next();
}

export function sanitizeExternalUrl(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function csvCell(value: unknown): string {
  const raw = String(value ?? '');
  const trimmed = raw.trimStart();
  const safe = /^[=+\-@\t\r]/.test(trimmed) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function validateImageBuffer(buf: Buffer): { ok: true; ext: 'jpg' | 'png' | 'webp' } | { ok: false; error: string } {
  if (buf.length === 0 || buf.length > 3 * 1024 * 1024) {
    return { ok: false, error: 'حجم تصویر باید کمتر از ۳ مگابایت باشد.' };
  }
  if (buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (width < 20 || height < 20 || width > 5000 || height > 5000) {
      return { ok: false, error: 'ابعاد تصویر PNG باید بین ۲۰ تا ۵۰۰۰ پیکسل باشد.' };
    }
    return { ok: true, ext: 'png' };
  }
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ok: true, ext: 'jpg' };
  }
  if (
    buf.length > 16 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ok: true, ext: 'webp' };
  }
  return { ok: false, error: 'فرمت فایل مجاز نیست؛ فقط تصاویر JPEG، PNG یا WebP پذیرفته می‌شوند.' };
}
