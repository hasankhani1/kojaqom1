import {
  buildMaskedHint,
  decryptVaultValue,
  encryptVaultValue,
  getActiveMasterKeyVersion,
  isSecretsMasterKeyConfigured,
  MasterKeyMissingError,
} from './crypto.ts';
import { db } from './db.ts';

export interface SecretDefinition {
  key: string;
  envVar: string;
  category: 'payment' | 'sms' | 'captcha' | 'webhook';
  label_fa: string;
  label_en: string;
  description_fa: string;
}

export const SECRET_CATALOG: SecretDefinition[] = [
  {
    key: 'zarinpal_merchant_id',
    envVar: 'ZARINPAL_MERCHANT_ID',
    category: 'payment',
    label_fa: 'کد پذیرنده زرین‌پال (Merchant ID)',
    label_en: 'Zarinpal Merchant ID',
    description_fa: 'شناسه ۳۶ کاراکتری پذیرنده واقعی درگاه زرین‌پال برای شروع و تایید پرداخت‌ها.',
  },
  {
    key: 'zibal_merchant_id',
    envVar: 'ZIBAL_MERCHANT_ID',
    category: 'payment',
    label_fa: 'کد پذیرنده زیبال (Merchant)',
    label_en: 'Zibal Merchant ID',
    description_fa: 'کلید پذیرنده واقعی درگاه پرداخت زیبال.',
  },
  {
    key: 'sms_api_key',
    envVar: 'SMS_API_KEY',
    category: 'sms',
    label_fa: 'کلید API سرویس پیامک',
    label_en: 'SMS Provider API Key',
    description_fa: 'کلید احراز هویت واقعی پنل پیامک برای ارسال OTP مالکان و پیامک‌های اتوماسیون.',
  },
  {
    key: 'sms_sender_number',
    envVar: 'SMS_SENDER_NUMBER',
    category: 'sms',
    label_fa: 'شماره خط ارسال پیامک',
    label_en: 'SMS Sender Line Number',
    description_fa: 'شماره خط اختصاصی ارسال پیامک (مثلاً 1000xxxx).',
  },
  {
    key: 'hcaptcha_secret_key',
    envVar: 'HCAPTCHA_SECRET_KEY',
    category: 'captcha',
    label_fa: 'کلید محرمانه hCaptcha',
    label_en: 'hCaptcha Secret Key',
    description_fa: 'کلید سمت سرور برای اعتبارسنجی توکن‌های hCaptcha.',
  },
  {
    key: 'hcaptcha_site_key',
    envVar: 'HCAPTCHA_SITE_KEY',
    category: 'captcha',
    label_fa: 'کلید سایت hCaptcha (Site Key)',
    label_en: 'hCaptcha Site Key',
    description_fa: 'کلید عمومی نمایش ویجت hCaptcha در فرم‌ها.',
  },
  {
    key: 'webhook_signing_secret',
    envVar: 'WEBHOOK_SIGNING_SECRET',
    category: 'webhook',
    label_fa: 'کلید امضای HMAC وب‌هوک‌های خروجی',
    label_en: 'Outbound Webhook HMAC Secret',
    description_fa: 'کلید امضای دیجیتال بدنه درخواست‌های وب‌هوک خروجی.',
  },
];

const SECRET_DEF_MAP = new Map(SECRET_CATALOG.map((d) => [d.key, d]));

export function isAllowedSecretKey(key: string): boolean {
  return SECRET_DEF_MAP.has(key);
}

/**
 * Stores a secret encrypted with AES-256-GCM.
 * STRICT POLICY: If SECRETS_MASTER_KEY is missing, throws MasterKeyMissingError and REFUSES plaintext storage!
 */
export function setVaultSecret(secretKey: string, plaintext: string, actorUserId: number | null): {
  key: string;
  masked_hint: string;
  key_version: string;
} {
  if (!isAllowedSecretKey(secretKey)) {
    throw new Error('کلید راز انتخاب‌شده معتبر نیست.');
  }
  const clean = plaintext.trim();
  if (clean.length < 4) {
    throw new Error('مقدار واردشده برای کلید کوتاه‌تر از حد مجاز است.');
  }
  if (!isSecretsMasterKeyConfigured()) {
    throw new MasterKeyMissingError();
  }

  const enc = encryptVaultValue(clean);
  const maskedHint = buildMaskedHint(clean);

  db.prepare(`
    INSERT INTO encrypted_secrets (secret_key, ciphertext, iv, auth_tag, key_version, masked_hint, updated_by, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(secret_key) DO UPDATE SET
      ciphertext = excluded.ciphertext,
      iv = excluded.iv,
      auth_tag = excluded.auth_tag,
      key_version = excluded.key_version,
      masked_hint = excluded.masked_hint,
      updated_by = excluded.updated_by,
      updated_at = datetime('now')
  `).run(secretKey, enc.ciphertext, enc.iv, enc.authTag, enc.keyVersion, maskedHint, actorUserId);

  return { key: secretKey, masked_hint: maskedHint, key_version: enc.keyVersion };
}

export function deleteVaultSecret(secretKey: string): boolean {
  const info = db.prepare('DELETE FROM encrypted_secrets WHERE secret_key = ?').run(secretKey);
  return info.changes > 0;
}

/**
 * Server-side only decryption (NEVER expose directly in API responses!).
 */
export function resolveServerSecret(secretKey: string): string | null {
  const def = SECRET_DEF_MAP.get(secretKey);
  if (!def) return null;

  const row = db
    .prepare('SELECT ciphertext, iv, auth_tag, key_version FROM encrypted_secrets WHERE secret_key = ?')
    .get(secretKey) as
    | { ciphertext: string; iv: string; auth_tag: string; key_version: string }
    | undefined;

  if (row) {
    try {
      return decryptVaultValue({
        ciphertext: row.ciphertext,
        iv: row.iv,
        authTag: row.auth_tag,
        keyVersion: row.key_version,
      });
    } catch {
      return null;
    }
  }

  const envVal = (process.env[def.envVar] || '').trim();
  return envVal.length > 0 ? envVal : null;
}

export interface SecretStatusView {
  key: string;
  category: string;
  label_fa: string;
  label_en: string;
  description_fa: string;
  configured: boolean;
  source: 'vault' | 'env' | 'none';
  masked_hint: string;
  key_version: string | null;
  needs_rotation: boolean;
  updated_at: string | null;
}

export function listVaultSecretStatuses(): {
  masterKeyConfigured: boolean;
  activeKeyVersion: string;
  warning: string | null;
  secrets: SecretStatusView[];
} {
  const masterKeyConfigured = isSecretsMasterKeyConfigured();
  const activeKeyVersion = getActiveMasterKeyVersion();

  const rows = db
    .prepare('SELECT secret_key, key_version, masked_hint, updated_at FROM encrypted_secrets')
    .all() as Array<{ secret_key: string; key_version: string; masked_hint: string; updated_at: string }>;
  const rowMap = new Map(rows.map((r) => [r.secret_key, r]));

  const secrets: SecretStatusView[] = SECRET_CATALOG.map((def) => {
    const dbRow = rowMap.get(def.key);
    if (dbRow) {
      return {
        key: def.key,
        category: def.category,
        label_fa: def.label_fa,
        label_en: def.label_en,
        description_fa: def.description_fa,
        configured: true,
        source: 'vault',
        masked_hint: dbRow.masked_hint,
        key_version: dbRow.key_version,
        needs_rotation: dbRow.key_version !== activeKeyVersion,
        updated_at: dbRow.updated_at,
      };
    }

    const envVal = (process.env[def.envVar] || '').trim();
    if (envVal) {
      return {
        key: def.key,
        category: def.category,
        label_fa: def.label_fa,
        label_en: def.label_en,
        description_fa: def.description_fa,
        configured: true,
        source: 'env',
        masked_hint: buildMaskedHint(envVal),
        key_version: 'env',
        needs_rotation: false,
        updated_at: null,
      };
    }

    return {
      key: def.key,
      category: def.category,
      label_fa: def.label_fa,
      label_en: def.label_en,
      description_fa: def.description_fa,
      configured: false,
      source: 'none',
      masked_hint: '',
      key_version: null,
      needs_rotation: false,
      updated_at: null,
    };
  });

  return {
    masterKeyConfigured,
    activeKeyVersion,
    warning: masterKeyConfigured
      ? null
      : 'هشدار امنیتی: متغیر محیطی SECRETS_MASTER_KEY تنظیم نشده است. امکان ذخیره رمزنگاری‌شده کلیدهای درگاه و پیامک تا زمان تنظیم این کلید در سرور مسدود است.',
    secrets,
  };
}

/**
 * Re-encrypts all vault rows encrypted with older key versions using the current active key version.
 */
export function rotateAllVaultSecrets(actorUserId: number | null): {
  rotatedCount: number;
  skippedCount: number;
  activeKeyVersion: string;
} {
  if (!isSecretsMasterKeyConfigured()) {
    throw new MasterKeyMissingError();
  }
  const activeKeyVersion = getActiveMasterKeyVersion();
  const rows = db
    .prepare('SELECT secret_key, ciphertext, iv, auth_tag, key_version FROM encrypted_secrets')
    .all() as Array<{ secret_key: string; ciphertext: string; iv: string; auth_tag: string; key_version: string }>;

  let rotatedCount = 0;
  let skippedCount = 0;

  const tx = db.transaction(() => {
    const upd = db.prepare(`
      UPDATE encrypted_secrets
      SET ciphertext = ?, iv = ?, auth_tag = ?, key_version = ?, updated_by = ?, updated_at = datetime('now')
      WHERE secret_key = ?
    `);

    for (const row of rows) {
      if (row.key_version === activeKeyVersion) {
        skippedCount += 1;
        continue;
      }
      const plaintext = decryptVaultValue({
        ciphertext: row.ciphertext,
        iv: row.iv,
        authTag: row.auth_tag,
        keyVersion: row.key_version,
      });
      const reEncrypted = encryptVaultValue(plaintext);
      upd.run(
        reEncrypted.ciphertext,
        reEncrypted.iv,
        reEncrypted.authTag,
        reEncrypted.keyVersion,
        actorUserId,
        row.secret_key
      );
      rotatedCount += 1;
    }
  });
  tx();

  return { rotatedCount, skippedCount, activeKeyVersion };
}
