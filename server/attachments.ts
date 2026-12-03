import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AuthUser } from './auth.ts';
import { db } from './db.ts';
import { isStaffRole, roleHasPermission } from './rbac.ts';

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_ATTACHMENTS_PER_MESSAGE = 4;

export interface AttachmentMeta {
  id: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  created_at?: string;
}

export interface StoredAttachmentRecord {
  id: string;
  ticket_id: number | null;
  ticket_message_id: number | null;
  owner_id: number | null;
  uploaded_by_user_id: number | null;
  original_name: string;
  stored_name: string;
  mime_type: string;
  size_bytes: number;
  sha256_hex: string;
  created_at: string;
}

/**
 * Private attachment directory STRICTLY OUTSIDE /public webroot.
 * Never exposed via express.static() — downloaded exclusively through authenticated API with IDOR/RBAC checks!
 */
export function getPrivateStorageDir(): string {
  const custom = (process.env.PRIVATE_STORAGE_DIR || '').trim();
  const dir = custom ? path.resolve(custom) : path.resolve(process.cwd(), 'storage', 'attachments');
  fs.mkdirSync(dir, { recursive: true, mode: 0o750 });
  return dir;
}

export function sanitizeDisplayFilename(raw: string): string {
  const base = path.basename(String(raw || 'file'))
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return (base || 'attachment').slice(0, 120);
}

/**
 * Strict magic-byte inspection ONLY (NEVER trusts client filename extension or MIME header).
 * Allowed formats: JPEG, PNG, WebP, and PDF.
 */
export function inspectAttachmentMagicBytes(
  buf: Buffer
): { ok: true; ext: 'jpg' | 'png' | 'webp' | 'pdf'; mimeType: string } | { ok: false; error: string } {
  if (!Buffer.isBuffer(buf) || buf.length < 16) {
    return { ok: false, error: 'فایل ضمیمه خالی یا نامعتبر است.' };
  }
  if (buf.length > MAX_ATTACHMENT_BYTES) {
    return { ok: false, error: 'حجم هر فایل ضمیمه باید حداکثر ۵ مگابایت باشد.' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length > 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (width < 10 || height < 10 || width > 8000 || height > 8000) {
      return { ok: false, error: 'ابعاد تصویر PNG غیرمجاز است.' };
    }
    return { ok: true, ext: 'png', mimeType: 'image/png' };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ok: true, ext: 'jpg', mimeType: 'image/jpeg' };
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ok: true, ext: 'webp', mimeType: 'image/webp' };
  }

  // PDF: %PDF-
  if (
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46 &&
    buf[4] === 0x2d
  ) {
    return { ok: true, ext: 'pdf', mimeType: 'application/pdf' };
  }

  return {
    ok: false,
    error: 'فرمت فایل مجاز نیست؛ فقط تصاویر معتبر (JPEG, PNG, WebP) یا فایل PDF پذیرفته می‌شوند.',
  };
}

export function decodeBase64AttachmentInput(input: {
  filename?: string;
  data_url?: string;
  data_base64?: string;
}): { ok: true; originalName: string; buffer: Buffer } | { ok: false; error: string } {
  const originalName = sanitizeDisplayFilename(input.filename || 'attachment');
  let b64 = String(input.data_base64 || '').trim();
  if (!b64 && input.data_url) {
    const m = String(input.data_url).trim().match(/^data:[^;]+;base64,([A-Za-z0-9+/=\s]+)$/);
    if (!m) {
      return { ok: false, error: 'ساختار داده Base64 ضمیمه نامعتبر است.' };
    }
    b64 = m[1].replace(/\s+/g, '');
  }
  if (!b64) {
    return { ok: false, error: 'محتوای فایل ضمیمه ارسال نشده است.' };
  }
  // Rough pre-decode cap to prevent memory blowup (base64 is ~4/3x binary)
  if (b64.length > Math.ceil((MAX_ATTACHMENT_BYTES * 4) / 3) + 128) {
    return { ok: false, error: 'حجم فایل ضمیمه از سقف مجاز ۵ مگابایت بیشتر است.' };
  }

  const buffer = Buffer.from(b64, 'base64');
  return { ok: true, originalName, buffer };
}

export function saveSecureAttachment(params: {
  ticketId: number;
  ticketMessageId: number;
  ownerId: number | null;
  uploadedByUserId: number;
  filename: string;
  buffer: Buffer;
}): { ok: true; meta: AttachmentMeta } | { ok: false; error: string } {
  const inspected = inspectAttachmentMagicBytes(params.buffer);
  if (!inspected.ok) {
    return inspected;
  }

  const storageDir = getPrivateStorageDir();
  const id = crypto.randomUUID();
  const storedName = `${crypto.randomBytes(20).toString('hex')}.${inspected.ext}`;
  const fullPath = path.resolve(storageDir, storedName);

  // Strict path traversal guard
  if (!fullPath.startsWith(storageDir + path.sep)) {
    return { ok: false, error: 'مسیر ذخیره‌سازی نامعتبر است.' };
  }

  const sha256Hex = crypto.createHash('sha256').update(params.buffer).digest('hex');
  const safeName = sanitizeDisplayFilename(params.filename);

  fs.writeFileSync(fullPath, params.buffer, { mode: 0o640 });

  db.prepare(`
    INSERT INTO attachments (
      id, ticket_id, ticket_message_id, owner_id, uploaded_by_user_id,
      original_name, stored_name, mime_type, size_bytes, sha256_hex
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.ticketId,
    params.ticketMessageId,
    params.ownerId,
    params.uploadedByUserId,
    safeName,
    storedName,
    inspected.mimeType,
    params.buffer.length,
    sha256Hex
  );

  return {
    ok: true,
    meta: {
      id,
      original_name: safeName,
      mime_type: inspected.mimeType,
      size_bytes: params.buffer.length,
    },
  };
}

export function canUserAccessAttachment(user: AuthUser, rec: StoredAttachmentRecord): boolean {
  if (isStaffRole(user.role)) {
    return roleHasPermission(db, user.role, 'ticket.read');
  }
  if (user.owner_id && rec.owner_id && user.owner_id === rec.owner_id) {
    return true;
  }
  if (rec.uploaded_by_user_id && rec.uploaded_by_user_id === user.id) {
    return true;
  }
  return false;
}

export function readAttachmentForDownload(
  attachmentId: string,
  user: AuthUser
):
  | { ok: true; record: StoredAttachmentRecord; buffer: Buffer }
  | { ok: false; status: number; error: string } {
  const rec = db.prepare('SELECT * FROM attachments WHERE id = ?').get(attachmentId) as
    | StoredAttachmentRecord
    | undefined;
  if (!rec || !canUserAccessAttachment(user, rec)) {
    return { ok: false, status: 404, error: 'فایل ضمیمه یافت نشد یا مجوز دسترسی به آن ندارید.' };
  }

  const storageDir = getPrivateStorageDir();
  const fullPath = path.resolve(storageDir, rec.stored_name);
  if (!fullPath.startsWith(storageDir + path.sep) || !fs.existsSync(fullPath)) {
    return { ok: false, status: 404, error: 'فایل فیزیکی ضمیمه روی سرور یافت نشد.' };
  }

  return {
    ok: true,
    record: rec,
    buffer: fs.readFileSync(fullPath),
  };
}
