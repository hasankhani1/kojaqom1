import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { seedCityLifeData } from './cityLife.ts';
import { maskPhonesInObject, maskPhonesInText } from './crypto.ts';
import { seedFieldRegistryAndOrganizations } from './fieldRegistry.ts';
import { seedKnowledgeLayerData } from './knowledge.ts';
import { seedDefaultRolePermissions } from './rbac.ts';

// Support cPanel-friendly DATA_DIR outside public/ webroot (or DB_PATH override for tests/deployments)
const defaultDataDir = process.env.DATA_DIR
  ? path.resolve(process.cwd(), process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'data');
const dbPath = process.env.DB_PATH
  ? (process.env.DB_PATH === ':memory:' ? ':memory:' : path.resolve(process.cwd(), process.env.DB_PATH))
  : path.join(defaultDataDir, 'kojaqom.db');

if (dbPath !== ':memory:') {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
}

function quarantineFile(filePath: string, suffix: string): void {
  try {
    if (fs.existsSync(filePath)) {
      fs.renameSync(filePath, `${filePath}.${suffix}`);
    }
  } catch {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // ignore
    }
  }
}

function configureAndVerifyDb(conn: Database.Database, targetPath: string): void {
  if (targetPath !== ':memory:') {
    conn.pragma('journal_mode = WAL');
    conn.pragma('synchronous = NORMAL');
  }
  conn.pragma('foreign_keys = ON');
  conn.pragma('busy_timeout = 5000');
  if (targetPath !== ':memory:') {
    const check = conn.pragma('quick_check(1)', { simple: true });
    if (check !== 'ok') {
      throw Object.assign(new Error(`SQLite integrity check failed: ${String(check)}`), { code: 'SQLITE_CORRUPT' });
    }
  }
}

function openDatabaseSafely(targetPath: string): Database.Database {
  if (targetPath === ':memory:') {
    const mem = new Database(':memory:');
    configureAndVerifyDb(mem, ':memory:');
    return mem;
  }

  let conn: Database.Database | null = null;
  try {
    conn = new Database(targetPath);
    configureAndVerifyDb(conn, targetPath);
    return conn;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    const isCorrupt = code === 'SQLITE_CORRUPT' || code === 'SQLITE_NOTADB' || /malformed|corrupt|not a database/i.test(msg);
    if (conn) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    if (!isCorrupt) throw err;

    const suffix = `corrupt-${Date.now()}`;
    console.warn(`[db] Detected corrupted SQLite state (${msg}); attempting WAL sidecar recovery...`);
    quarantineFile(`${targetPath}-wal`, suffix);
    quarantineFile(`${targetPath}-shm`, suffix);

    try {
      conn = new Database(targetPath);
      configureAndVerifyDb(conn, targetPath);
      console.warn('[db] Recovered main SQLite file after quarantining corrupted WAL/SHM sidecars.');
      return conn;
    } catch (retryErr) {
      if (conn) {
        try {
          conn.close();
        } catch {
          // ignore
        }
      }
      console.warn(
        `[db] Main SQLite file is also corrupted (${retryErr instanceof Error ? retryErr.message : String(retryErr)}); quarantining and recreating clean database.`
      );
      quarantineFile(targetPath, suffix);
      quarantineFile(`${targetPath}-wal`, `${suffix}-2`);
      quarantineFile(`${targetPath}-shm`, `${suffix}-2`);
      const fresh = new Database(targetPath);
      configureAndVerifyDb(fresh, targetPath);
      return fresh;
    }
  }
}

export const db = openDatabaseSafely(dbPath);

export function getDataDirPath(): string {
  return defaultDataDir;
}

export function getDatabaseFilePath(): string {
  return dbPath;
}

export interface EntitlementTier {
  duration_days: number;
  max_gallery: number;
  max_offers: number;
  max_branches: number;
  can_reply_reviews: boolean;
  can_urgent_ticket: boolean;
  has_gold_tick: boolean;
  has_blue_tick_included: boolean;
  price_toman: number;
}

export type EntitlementMatrix = Record<
  'physical_free' | 'physical_featured' | 'physical_vip' | 'online_free' | 'online_featured' | 'online_vip',
  EntitlementTier
>;

export const DEFAULT_ENTITLEMENTS: EntitlementMatrix = {
  physical_free: {
    duration_days: 30,
    max_gallery: 2,
    max_offers: 0,
    max_branches: 0,
    can_reply_reviews: false,
    can_urgent_ticket: false,
    has_gold_tick: false,
    has_blue_tick_included: false,
    price_toman: 0,
  },
  physical_featured: {
    duration_days: 30,
    max_gallery: 8,
    max_offers: 2,
    max_branches: 3,
    can_reply_reviews: true,
    can_urgent_ticket: false,
    has_gold_tick: false,
    has_blue_tick_included: true,
    price_toman: 950000,
  },
  physical_vip: {
    duration_days: 30,
    max_gallery: 15,
    max_offers: 6,
    max_branches: 10,
    can_reply_reviews: true,
    can_urgent_ticket: true,
    has_gold_tick: true,
    has_blue_tick_included: true,
    price_toman: 2400000,
  },
  online_free: {
    duration_days: 30,
    max_gallery: 2,
    max_offers: 0,
    max_branches: 0,
    can_reply_reviews: false,
    can_urgent_ticket: false,
    has_gold_tick: false,
    has_blue_tick_included: false,
    price_toman: 0,
  },
  online_featured: {
    duration_days: 30,
    max_gallery: 8,
    max_offers: 3,
    max_branches: 0,
    can_reply_reviews: true,
    can_urgent_ticket: false,
    has_gold_tick: false,
    has_blue_tick_included: true,
    price_toman: 650000,
  },
  online_vip: {
    duration_days: 30,
    max_gallery: 15,
    max_offers: 8,
    max_branches: 0,
    can_reply_reviews: true,
    can_urgent_ticket: true,
    has_gold_tick: true,
    has_blue_tick_included: true,
    price_toman: 1650000,
  },
};

export const HOMEPAGE_SECTION_KEYS = [
  'knowledge',
  'time_budget',
  'events',
  'neighborhoods',
  'commercial',
  'offers',
  'magazine',
  'participate',
] as const;

export type HomepageSectionKey = (typeof HOMEPAGE_SECTION_KEYS)[number];

export interface SiteSettings {
  site_title: string;
  site_tagline: string;
  site_description: string;
  hero_heading: string;
  hero_subtitle: string;
  hero_image: string;
  contact_phone: string;
  contact_email: string;
  office_address: string;
  working_hours: string;
  instagram: string;
  telegram: string;
  eitaa: string;
  enable_submissions: boolean;
  about_body: string;
  guide_body: string;
  terms_body: string;
  primary_color: string;
  copyright_text: string;
  homepage_section_order?: HomepageSectionKey[];
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  site_title: 'کجاقم',
  site_tagline: 'مرجع هوشمند کشف شهر قم',
  site_description: 'پلتفرم جامع معرفی مکان‌ها، رستوران‌ها، کسب‌وکارهای حضوری و آنلاین، نقشه تعاملی و تخفیف‌های شهر قم',
  hero_heading: 'بهترین مکان‌ها، اصناف و کسب‌وکارهای آنلاین شهر قم را کشف کنید',
  hero_subtitle: 'از کافه‌های صفائیه و بازار تاریخی تیمچه تا فروشگاه‌های آنلاین معتبر قم — با نقشه هوشمند، نظرات واقعی شهروندان و تخفیف‌های زمان‌دار.',
  hero_image: '/assets/images/hero_qom_skyline_1794248980296.jpg',
  contact_phone: '025-32900100',
  contact_email: 'info@kojaqom.ir',
  office_address: 'قم، بلوار امین، ساختمان فناوری و نوآوری، طبقه سوم',
  working_hours: 'شنبه تا چهارشنبه ۹ تا ۱۷ · پنج‌شنبه ۹ تا ۱۳',
  instagram: 'kojaqom_ir',
  telegram: 'kojaqom_ir',
  eitaa: 'kojaqom_ir',
  enable_submissions: true,
  about_body: 'کجاقم یک سامانه مستقل و اختصاصی برای اتصال شهروندان و زائران قم به کسب‌وکارهای معتبر حضوری و آنلاین شهر است. تمامی اطلاعات مکان‌ها، ساعات کاری، تخفیف‌ها و دیدگاه‌ها به‌صورت ساختاریافته پایش و به‌روزرسانی می‌شود.',
  guide_body: 'صاحبان کسب‌وکار پس از تایید پرونده می‌توانند مستقیماً از پنل کسب‌وکار خود نسبت به ویرایش مشخصات، بارگذاری تصویر شاخص و گالری، تنظیم ساعات کاری ۷ روز هفته، تعریف شعب، انتشار کدهای تخفیف زمان‌دار و پاسخ رسمی به دیدگاه مشتریان اقدام کنند.',
  terms_body: 'ثبت هرگونه اطلاعات نادرست، تبلیغ کالاهای غیرمجاز یا نقض حقوق مصرف‌کنندگان موجب محدودیت نمایش یا مسدودی پرونده کسب‌وکار خواهد شد. شهروندان می‌توانند پس از ورود به حساب کاربری، هرگونه تخلف را مستقیماً از صفحه همان کسب‌وکار گزارش دهند.',
  primary_color: '#0f766e',
  copyright_text: 'تمامی حقوق مادی و معنوی برای سامانه مستقل کجاقم محفوظ است.',
  homepage_section_order: [...HOMEPAGE_SECTION_KEYS],
};

export interface CrmSystemSettings {
  default_locale: 'fa' | 'ar' | 'en';
  payment_default_gateway: 'zarinpal' | 'zibal';
  payment_sandbox_mode: boolean;
  sms_provider: 'kavenegar' | 'melipayamak' | 'farazsms' | 'ghasedak' | 'custom_http';
  sms_custom_endpoint: string;
  sms_otp_template: string;
  captcha_provider: 'internal' | 'hcaptcha';
  captcha_fallback_policy: 'fallback_to_internal' | 'fail_closed' | 'fail_open';
  trusted_proxies: string[];
  audit_retention_days: number;
  data_retention_days: number;
  map_tile_url: string;
  map_tile_attribution: string;
}

export const DEFAULT_CRM_SYSTEM_SETTINGS: CrmSystemSettings = {
  default_locale: 'fa',
  payment_default_gateway: 'zarinpal',
  payment_sandbox_mode: false,
  sms_provider: 'kavenegar',
  sms_custom_endpoint: '',
  sms_otp_template: 'kojaqom-otp',
  captcha_provider: 'internal',
  captcha_fallback_policy: 'fallback_to_internal',
  trusted_proxies: ['127.0.0.1', '::1'],
  audit_retention_days: 90,
  data_retention_days: 365,
  map_tile_url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
  map_tile_attribution: '© CARTO · نقشه شهری قم',
};

function hasColumn(table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return cols.some((c) => c.name === column);
}

function addColumnIfMissing(table: string, column: string, definition: string): void {
  if (!hasColumn(table, column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT DEFAULT '',
      mobile_e164 TEXT DEFAULT NULL,
      mobile_verified INTEGER NOT NULL DEFAULT 0,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'citizen',
      is_active INTEGER NOT NULL DEFAULT 1,
      jwt_version INTEGER NOT NULL DEFAULT 1,
      totp_secret_enc TEXT DEFAULT NULL,
      totp_iv TEXT DEFAULT NULL,
      totp_tag TEXT DEFAULT NULL,
      totp_key_version TEXT DEFAULT NULL,
      totp_enabled INTEGER NOT NULL DEFAULT 0,
      totp_last_step INTEGER NOT NULL DEFAULT 0,
      failed_login_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT DEFAULT NULL,
      last_login_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS role_permissions (
      role TEXT NOT NULL,
      permission TEXT NOT NULL,
      PRIMARY KEY (role, permission)
    );

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      family_id TEXT NOT NULL,
      csrf_token_hash TEXT DEFAULT '',
      ip_address TEXT DEFAULT '',
      user_agent TEXT DEFAULT '',
      expires_at TEXT NOT NULL,
      revoked_at TEXT DEFAULT NULL,
      replaced_by_hash TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS otp_challenges (
      id TEXT PRIMARY KEY,
      mobile_e164_hash TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 5,
      consumed_at TEXT DEFAULT NULL,
      ip_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS rate_limit_buckets (
      bucket_key TEXT PRIMARY KEY,
      count INTEGER NOT NULL,
      reset_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS encrypted_secrets (
      secret_key TEXT PRIMARY KEY,
      ciphertext TEXT NOT NULL,
      iv TEXT NOT NULL,
      auth_tag TEXT NOT NULL,
      key_version TEXT NOT NULL,
      masked_hint TEXT NOT NULL,
      updated_by INTEGER DEFAULT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS owners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE,
      name TEXT NOT NULL,
      brand_name TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      verified INTEGER NOT NULL DEFAULT 0,
      portal_active INTEGER NOT NULL DEFAULT 1,
      is_blocked INTEGER NOT NULL DEFAULT 0,
      block_note TEXT DEFAULT '',
      public_block_notice TEXT DEFAULT '',
      blocked_at TEXT DEFAULT NULL,
      blocked_by INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      parent_id INTEGER DEFAULT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS neighborhoods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      lat REAL NOT NULL DEFAULT 34.6416,
      lng REAL NOT NULL DEFAULT 50.8789
    );

    CREATE TABLE IF NOT EXISTS places (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      excerpt TEXT DEFAULT '',
      description TEXT DEFAULT '',
      place_type TEXT NOT NULL DEFAULT 'business',
      category_id INTEGER,
      neighborhood_id INTEGER,
      owner_id INTEGER DEFAULT NULL,
      address TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      website TEXT DEFAULT '',
      instagram TEXT DEFAULT '',
      telegram TEXT DEFAULT '',
      whatsapp TEXT DEFAULT '',
      eitaa TEXT DEFAULT '',
      delivery_scope TEXT DEFAULT '',
      has_physical_address INTEGER NOT NULL DEFAULT 1,
      lat REAL NOT NULL DEFAULT 34.6416,
      lng REAL NOT NULL DEFAULT 50.8789,
      price_level TEXT NOT NULL DEFAULT 'moderate',
      working_hours_json TEXT DEFAULT '{}',
      amenities_json TEXT DEFAULT '[]',
      cover_image TEXT DEFAULT '/assets/images/hero_qom_skyline_1794248980296.jpg',
      gallery_json TEXT DEFAULT '[]',
      rating REAL NOT NULL DEFAULT 0,
      reviews_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'publish',
      visibility_status TEXT NOT NULL DEFAULT 'public',
      visibility_notice TEXT DEFAULT '',
      hidden_until TEXT DEFAULT '',
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_promoted INTEGER NOT NULL DEFAULT 0,
      plan_type TEXT NOT NULL DEFAULT 'free',
      promotion_expires_at TEXT DEFAULT NULL,
      blue_tick INTEGER NOT NULL DEFAULT 0,
      gold_tick INTEGER NOT NULL DEFAULT 0,
      views_count INTEGER NOT NULL DEFAULT 0,
      phone_clicks INTEGER NOT NULL DEFAULT 0,
      map_clicks INTEGER NOT NULL DEFAULT 0,
      social_clicks INTEGER NOT NULL DEFAULT 0,
      bookmarks_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
      FOREIGN KEY (neighborhood_id) REFERENCES neighborhoods(id) ON DELETE SET NULL,
      FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS place_daily_stats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id INTEGER NOT NULL,
      stat_date TEXT NOT NULL,
      views INTEGER NOT NULL DEFAULT 0,
      phone_clicks INTEGER NOT NULL DEFAULT 0,
      map_clicks INTEGER NOT NULL DEFAULT 0,
      social_clicks INTEGER NOT NULL DEFAULT 0,
      UNIQUE(place_id, stat_date),
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS branches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL,
      place_id INTEGER DEFAULT NULL,
      title TEXT NOT NULL,
      address TEXT NOT NULL,
      phone TEXT DEFAULT '',
      neighborhood TEXT DEFAULT '',
      lat REAL DEFAULT 34.6416,
      lng REAL DEFAULT 50.8789,
      is_primary INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE CASCADE,
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS offers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL,
      place_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      discount_label TEXT NOT NULL,
      coupon_code TEXT DEFAULT '',
      offer_scope TEXT NOT NULL DEFAULT 'in_person',
      description TEXT DEFAULT '',
      expires_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      usage_clicks INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE CASCADE,
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id INTEGER NOT NULL,
      user_id INTEGER DEFAULT NULL,
      author_name TEXT NOT NULL,
      rating INTEGER NOT NULL,
      body TEXT NOT NULL,
      owner_reply TEXT DEFAULT '',
      owner_replied_at TEXT DEFAULT NULL,
      status TEXT NOT NULL DEFAULT 'approved',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER DEFAULT NULL,
      reporter_user_id INTEGER DEFAULT NULL,
      place_id INTEGER DEFAULT NULL,
      subject TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'support',
      priority TEXT NOT NULL DEFAULT 'normal',
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE SET NULL,
      FOREIGN KEY (reporter_user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS ticket_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL,
      sender_user_id INTEGER DEFAULT NULL,
      sender_role TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL,
      place_id INTEGER NOT NULL,
      plan_type TEXT NOT NULL,
      amount_toman INTEGER NOT NULL,
      duration_days INTEGER NOT NULL DEFAULT 30,
      gateway TEXT NOT NULL DEFAULT 'zarinpal',
      authority TEXT NOT NULL,
      ref_id TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      idempotency_key TEXT UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      verified_at TEXT DEFAULT NULL,
      FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE CASCADE,
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      excerpt TEXT DEFAULT '',
      description TEXT DEFAULT '',
      event_date TEXT NOT NULL,
      location TEXT NOT NULL,
      cover_image TEXT DEFAULT '/assets/images/event_cultural_festival_1795948309558.jpg',
      status TEXT NOT NULL DEFAULT 'upcoming',
      lat REAL DEFAULT 34.6416,
      lng REAL DEFAULT 50.8789,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      excerpt TEXT DEFAULT '',
      body TEXT DEFAULT '',
      category_label TEXT DEFAULT 'مجله شهری',
      cover_image TEXT DEFAULT '/assets/images/place_timcheh_bazaar_1794248980212.jpg',
      read_minutes INTEGER NOT NULL DEFAULT 4,
      related_place_id INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (related_place_id) REFERENCES places(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS collections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      subtitle TEXT DEFAULT '',
      description TEXT DEFAULT '',
      cover_image TEXT DEFAULT '/assets/images/place_cafe_restaurant_1794248981879.jpg',
      place_ids_json TEXT DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_name TEXT NOT NULL,
      place_type TEXT NOT NULL DEFAULT 'business',
      category_slug TEXT DEFAULT '',
      neighborhood_slug TEXT DEFAULT '',
      owner_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT DEFAULT '',
      description TEXT DEFAULT '',
      website TEXT DEFAULT '',
      instagram TEXT DEFAULT '',
      eitaa TEXT DEFAULT '',
      telegram TEXT DEFAULT '',
      delivery_scope TEXT DEFAULT '',
      has_physical_address INTEGER NOT NULL DEFAULT 1,
      lat REAL DEFAULT 34.6416,
      lng REAL DEFAULT 50.8789,
      requested_plan TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      contact_info TEXT NOT NULL,
      subject TEXT DEFAULT '',
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bookmarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      place_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, place_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT DEFAULT NULL,
      actor_user_id INTEGER DEFAULT NULL,
      actor_role TEXT DEFAULT 'system',
      actor_name TEXT DEFAULT 'سیستم',
      action TEXT NOT NULL,
      ref_type TEXT DEFAULT '',
      ref_id TEXT DEFAULT '',
      details TEXT DEFAULT '',
      diff_json TEXT DEFAULT NULL,
      ip_address TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      key TEXT PRIMARY KEY,
      method TEXT NOT NULL,
      route TEXT NOT NULL,
      user_id INTEGER DEFAULT NULL,
      status_code INTEGER NOT NULL,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Idempotent migrations for databases created prior to Phase 1
  addColumnIfMissing('users', 'uuid', 'TEXT');
  addColumnIfMissing('users', 'mobile_e164', 'TEXT DEFAULT NULL');
  addColumnIfMissing('users', 'mobile_verified', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfMissing('users', 'is_active', 'INTEGER NOT NULL DEFAULT 1');
  addColumnIfMissing('users', 'totp_secret_enc', 'TEXT DEFAULT NULL');
  addColumnIfMissing('users', 'totp_iv', 'TEXT DEFAULT NULL');
  addColumnIfMissing('users', 'totp_tag', 'TEXT DEFAULT NULL');
  addColumnIfMissing('users', 'totp_key_version', 'TEXT DEFAULT NULL');
  addColumnIfMissing('users', 'totp_enabled', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfMissing('users', 'totp_last_step', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfMissing('users', 'failed_login_attempts', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfMissing('users', 'locked_until', 'TEXT DEFAULT NULL');
  addColumnIfMissing('users', 'last_login_at', 'TEXT DEFAULT NULL');

  addColumnIfMissing('refresh_tokens', 'csrf_token_hash', "TEXT DEFAULT ''");
  addColumnIfMissing('refresh_tokens', 'ip_address', "TEXT DEFAULT ''");
  addColumnIfMissing('refresh_tokens', 'user_agent', "TEXT DEFAULT ''");

  addColumnIfMissing('audit_logs', 'uuid', 'TEXT DEFAULT NULL');
  addColumnIfMissing('audit_logs', 'actor_role', "TEXT DEFAULT 'system'");
  addColumnIfMissing('audit_logs', 'diff_json', 'TEXT DEFAULT NULL');

  // Backfill UUIDs & migrate legacy role names cleanly
  const usersWithoutUuid = db.prepare(`SELECT id FROM users WHERE uuid IS NULL OR uuid = ''`).all() as Array<{ id: number }>;
  if (usersWithoutUuid.length > 0) {
    const upd = db.prepare('UPDATE users SET uuid = ? WHERE id = ?');
    for (const u of usersWithoutUuid) {
      upd.run(crypto.randomUUID(), u.id);
    }
  }
  db.prepare(`UPDATE users SET role = 'owner_admin' WHERE role = 'admin'`).run();
  db.prepare(`UPDATE users SET role = 'support' WHERE role = 'operator'`).run();

  // ============================================================================
  // Phase 2 Schema: Pipelines, Pipeline Stages, Lead Events, Ownership Claims,
  // Blocked Businesses, and Enhanced Leads / Owners / Places / Branches
  // ============================================================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS pipelines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT UNIQUE,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pipeline_stages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT UNIQUE,
      pipeline_id INTEGER NOT NULL,
      code TEXT NOT NULL,
      title TEXT NOT NULL,
      sort_order INTEGER NOT NULL,
      kind TEXT NOT NULL DEFAULT 'open',
      requires_reason INTEGER NOT NULL DEFAULT 0,
      allowed_next_codes_json TEXT NOT NULL DEFAULT '[]',
      color TEXT NOT NULL DEFAULT 'slate',
      UNIQUE(pipeline_id, code),
      FOREIGN KEY (pipeline_id) REFERENCES pipelines(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS lead_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT UNIQUE,
      lead_id INTEGER NOT NULL,
      actor_user_id INTEGER DEFAULT NULL,
      actor_name TEXT NOT NULL DEFAULT 'سیستم',
      event_type TEXT NOT NULL,
      note TEXT DEFAULT '',
      diff_json TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
      FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS ownership_claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT UNIQUE,
      place_id INTEGER NOT NULL,
      claimant_user_id INTEGER DEFAULT NULL,
      claimant_name TEXT NOT NULL,
      claimant_phone_e164 TEXT NOT NULL,
      evidence_note TEXT DEFAULT '',
      ticket_id INTEGER DEFAULT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      reviewed_by INTEGER DEFAULT NULL,
      reviewed_at TEXT DEFAULT NULL,
      decision_note TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE,
      FOREIGN KEY (claimant_user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS blocked_businesses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT UNIQUE,
      owner_id INTEGER DEFAULT NULL,
      place_id INTEGER DEFAULT NULL,
      lead_id INTEGER DEFAULT NULL,
      business_name TEXT NOT NULL,
      phone_e164 TEXT DEFAULT '',
      reason TEXT NOT NULL,
      public_notice TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      blocked_by INTEGER DEFAULT NULL,
      blocked_at TEXT NOT NULL DEFAULT (datetime('now')),
      unblocked_by INTEGER DEFAULT NULL,
      unblocked_at TEXT DEFAULT NULL,
      FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE SET NULL,
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE SET NULL,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL
    );
  `);

  // Idempotent Phase 2 column migrations
  addColumnIfMissing('leads', 'uuid', 'TEXT');
  addColumnIfMissing('leads', 'category_id', 'INTEGER DEFAULT NULL');
  addColumnIfMissing('leads', 'neighborhood_id', 'INTEGER DEFAULT NULL');
  addColumnIfMissing('leads', 'phone_e164', "TEXT DEFAULT ''");
  addColumnIfMissing('leads', 'source', "TEXT NOT NULL DEFAULT 'form'");
  addColumnIfMissing('leads', 'priority_score', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfMissing('leads', 'stage_id', 'INTEGER DEFAULT NULL');
  addColumnIfMissing('leads', 'lost_reason', "TEXT DEFAULT ''");
  addColumnIfMissing('leads', 'assigned_to', 'INTEGER DEFAULT NULL');
  addColumnIfMissing('leads', 'merged_into_lead_id', 'INTEGER DEFAULT NULL');
  addColumnIfMissing('leads', 'converted_owner_id', 'INTEGER DEFAULT NULL');
  addColumnIfMissing('leads', 'converted_place_id', 'INTEGER DEFAULT NULL');
  addColumnIfMissing('leads', 'updated_at', 'TEXT DEFAULT NULL');

  addColumnIfMissing('owners', 'uuid', 'TEXT');
  addColumnIfMissing('owners', 'status', "TEXT NOT NULL DEFAULT 'active'");
  addColumnIfMissing('owners', 'created_from_lead_id', 'INTEGER DEFAULT NULL');

  addColumnIfMissing('places', 'uuid', 'TEXT');
  addColumnIfMissing('places', 'is_visible', 'INTEGER NOT NULL DEFAULT 1');
  addColumnIfMissing('places', 'publish_status', "TEXT NOT NULL DEFAULT 'published'");

  addColumnIfMissing('branches', 'uuid', 'TEXT');
  addColumnIfMissing('branches', 'manager_name', "TEXT DEFAULT ''");
  addColumnIfMissing('branches', 'hours_json', "TEXT DEFAULT '{}'");
  addColumnIfMissing('branches', 'reviewed_by', 'INTEGER DEFAULT NULL');
  addColumnIfMissing('branches', 'reviewed_at', 'TEXT DEFAULT NULL');
  addColumnIfMissing('branches', 'reject_reason', "TEXT DEFAULT ''");
  addColumnIfMissing('branches', 'updated_at', 'TEXT DEFAULT NULL');

  // Migrate legacy branch status 'active' -> 'approved'
  db.prepare(`UPDATE branches SET status = 'approved' WHERE status = 'active'`).run();

  // Seed default sales pipeline & 8 stages idempotently
  let defaultPipeline = db.prepare(`SELECT id FROM pipelines WHERE code = 'sales_default' LIMIT 1`).get() as
    | { id: number }
    | undefined;
  if (!defaultPipeline) {
    const pInfo = db
      .prepare(`INSERT INTO pipelines (uuid, code, title, is_default) VALUES (?, 'sales_default', 'پایپ‌لاین فروش کجاقم', 1)`)
      .run(crypto.randomUUID());
    defaultPipeline = { id: Number(pInfo.lastInsertRowid) };
  }

  const stageCount = (
    db.prepare('SELECT COUNT(*) AS c FROM pipeline_stages WHERE pipeline_id = ?').get(defaultPipeline.id) as { c: number }
  ).c;
  if (stageCount === 0) {
    const insStage = db.prepare(`
      INSERT INTO pipeline_stages (uuid, pipeline_id, code, title, sort_order, kind, requires_reason, allowed_next_codes_json, color)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const defaultStages: Array<[string, string, number, string, number, string[], string]> = [
      ['new', 'جدید', 1, 'open', 0, ['contacted', 'lost', 'blocked'], 'sky'],
      ['contacted', 'تماس‌گرفته‌شده', 2, 'open', 0, ['interested', 'new', 'lost', 'blocked'], 'indigo'],
      ['interested', 'علاقه‌مند', 3, 'open', 0, ['proposal_sent', 'contacted', 'lost', 'blocked'], 'amber'],
      ['proposal_sent', 'پیشنهاد داده‌شده', 4, 'open', 0, ['converted_owner', 'interested', 'lost', 'blocked'], 'violet'],
      ['converted_owner', 'تبدیل به مالک', 5, 'won', 0, ['plan_purchased', 'blocked'], 'teal'],
      ['plan_purchased', 'پلن خریداری‌شده', 6, 'won', 0, ['blocked'], 'emerald'],
      ['lost', 'از دست رفته', 7, 'lost', 1, ['new', 'contacted'], 'rose'],
      ['blocked', 'مسدود', 8, 'blocked', 1, ['new'], 'slate'],
    ];
    for (const [code, title, sortOrder, kind, reqReason, nextCodes, color] of defaultStages) {
      insStage.run(crypto.randomUUID(), defaultPipeline.id, code, title, sortOrder, kind, reqReason, JSON.stringify(nextCodes), color);
    }
  }

  // Backfill UUIDs on leads, owners, places, branches + default stage on existing leads
  const firstStage = db
    .prepare(`SELECT id FROM pipeline_stages WHERE pipeline_id = ? AND code = 'new' LIMIT 1`)
    .get(defaultPipeline.id) as { id: number } | undefined;

  for (const tbl of ['leads', 'owners', 'places', 'branches'] as const) {
    const rows = db.prepare(`SELECT id FROM ${tbl} WHERE uuid IS NULL OR uuid = ''`).all() as Array<{ id: number }>;
    if (rows.length > 0) {
      const upd = db.prepare(`UPDATE ${tbl} SET uuid = ? WHERE id = ?`);
      for (const r of rows) upd.run(crypto.randomUUID(), r.id);
    }
  }
  if (firstStage) {
    db.prepare(`UPDATE leads SET stage_id = ?, updated_at = COALESCE(updated_at, created_at) WHERE stage_id IS NULL`).run(firstStage.id);
    db.prepare(`UPDATE leads SET status = 'open' WHERE status IN ('new', 'contacted')`).run();
    db.prepare(`UPDATE leads SET status = 'won' WHERE status = 'approved'`).run();
    db.prepare(`UPDATE leads SET status = 'lost' WHERE status = 'rejected'`).run();
  }

  // Create indexes & enforce unique verified mobile (partial unique index)
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_uuid ON users(uuid);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_verified_mobile ON users(mobile_e164) WHERE mobile_verified = 1 AND mobile_e164 IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_uuid ON leads(uuid);
    CREATE INDEX IF NOT EXISTS idx_leads_phone_e164 ON leads(phone_e164);
    CREATE INDEX IF NOT EXISTS idx_leads_stage_status ON leads(stage_id, status, priority_score DESC);
    CREATE INDEX IF NOT EXISTS idx_leads_assigned ON leads(assigned_to);
    CREATE INDEX IF NOT EXISTS idx_lead_events_lead ON lead_events(lead_id, created_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_owners_uuid ON owners(uuid);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_places_uuid ON places(uuid);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_branches_uuid ON branches(uuid);
    CREATE INDEX IF NOT EXISTS idx_branches_status ON branches(status, place_id);
    CREATE INDEX IF NOT EXISTS idx_claims_status ON ownership_claims(status, place_id);
    CREATE INDEX IF NOT EXISTS idx_blocked_active ON blocked_businesses(is_active, owner_id);
    CREATE INDEX IF NOT EXISTS idx_otp_mobile_created ON otp_challenges(mobile_e164_hash, created_at);
    CREATE INDEX IF NOT EXISTS idx_rate_limit_reset ON rate_limit_buckets(reset_at);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action);
    CREATE INDEX IF NOT EXISTS idx_places_type_status ON places(place_type, status, visibility_status);
    CREATE INDEX IF NOT EXISTS idx_places_owner ON places(owner_id);
    CREATE INDEX IF NOT EXISTS idx_offers_place_status ON offers(place_id, status, expires_at);
    CREATE INDEX IF NOT EXISTS idx_tickets_owner ON tickets(owner_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_reporter ON tickets(reporter_user_id);
    CREATE INDEX IF NOT EXISTS idx_reviews_place ON reviews(place_id, status);
    CREATE INDEX IF NOT EXISTS idx_daily_stats_place_date ON place_daily_stats(place_id, stat_date);
  `);

  // ============================================================================
  // Phase 3 Schema: Plans, Plan Features, Subscriptions & Transactions
  // ============================================================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT UNIQUE,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      place_scope TEXT NOT NULL DEFAULT 'all',
      tier_level TEXT NOT NULL DEFAULT 'featured',
      price_toman INTEGER NOT NULL DEFAULT 0,
      duration_days INTEGER NOT NULL DEFAULT 30,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS plan_features (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_id INTEGER NOT NULL,
      feature_key TEXT NOT NULL,
      feature_label TEXT NOT NULL,
      feature_value TEXT NOT NULL,
      UNIQUE(plan_id, feature_key),
      FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT UNIQUE,
      owner_id INTEGER NOT NULL,
      place_id INTEGER NOT NULL,
      plan_id INTEGER NOT NULL,
      transaction_id TEXT DEFAULT NULL,
      starts_at TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      cancelled_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE CASCADE,
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE,
      FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      invoice_number TEXT NOT NULL UNIQUE,
      owner_id INTEGER NOT NULL,
      place_id INTEGER NOT NULL,
      plan_id INTEGER NOT NULL,
      amount_toman INTEGER NOT NULL,
      gateway TEXT NOT NULL,
      authority TEXT DEFAULT '',
      callback_token_hash TEXT NOT NULL,
      callback_used_at TEXT DEFAULT NULL,
      idempotency_key TEXT DEFAULT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending',
      ref_id TEXT DEFAULT '',
      card_pan_masked TEXT DEFAULT '',
      raw_response TEXT DEFAULT '',
      verify_attempts INTEGER NOT NULL DEFAULT 0,
      next_verify_at TEXT DEFAULT NULL,
      verify_deadline_at TEXT DEFAULT NULL,
      last_error TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      paid_at TEXT DEFAULT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE CASCADE,
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE,
      FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE RESTRICT
    );
  `);

  addColumnIfMissing('subscriptions', 'cancelled_at', 'TEXT DEFAULT NULL');
  addColumnIfMissing('places', 'plan_id', 'INTEGER DEFAULT NULL');
  addColumnIfMissing('places', 'plan_expires_at', 'TEXT DEFAULT NULL');

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_plans_uuid ON plans(uuid);
    CREATE INDEX IF NOT EXISTS idx_plan_features_plan ON plan_features(plan_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_uuid ON subscriptions(uuid);
    CREATE INDEX IF NOT EXISTS idx_subscriptions_place_status ON subscriptions(place_id, status, ends_at);
    CREATE INDEX IF NOT EXISTS idx_subscriptions_owner ON subscriptions(owner_id, status);
    CREATE INDEX IF NOT EXISTS idx_transactions_owner ON transactions(owner_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_transactions_status_next ON transactions(status, next_verify_at, created_at);
    CREATE INDEX IF NOT EXISTS idx_transactions_authority ON transactions(gateway, authority);
  `);

  // Seed default plans + feature matrix idempotently
  const existingPlansCount = (db.prepare('SELECT COUNT(*) AS c FROM plans').get() as { c: number }).c;
  if (existingPlansCount === 0) {
    const insPlan = db.prepare(`
      INSERT INTO plans (uuid, code, title, description, place_scope, tier_level, price_toman, duration_days, is_active, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    const insFeat = db.prepare(`
      INSERT INTO plan_features (plan_id, feature_key, feature_label, feature_value)
      VALUES (?, ?, ?, ?)
    `);

    const defaultPlans: Array<{
      code: string;
      title: string;
      description: string;
      scope: string;
      tier: string;
      price: number;
      days: number;
      sort: number;
      features: Array<[string, string, string]>;
    }> = [
      {
        code: 'physical_free',
        title: 'پایه حضوری (رایگان)',
        description: 'ثبت استاندارد کسب‌وکار حضوری در دایرکتوری و نقشه قم',
        scope: 'physical',
        tier: 'free',
        price: 0,
        days: 365,
        sort: 10,
        features: [
          ['max_gallery', 'حداکثر تصاویر گالری', '2'],
          ['max_branches', 'تعداد شعبه مجاز', '1'],
          ['max_offers', 'تخفیف فعال هم‌زمان', '0'],
          ['can_highlight', 'برجسته‌سازی در نتایج جستجو', 'false'],
          ['can_reply_reviews', 'پاسخ رسمی به دیدگاه‌ها', 'false'],
          ['blue_tick', 'نشان تیک آبی اصالت', 'false'],
          ['gold_tick', 'نشان تیک طلایی VIP', 'false'],
        ],
      },
      {
        code: 'physical_featured',
        title: 'برگزیده حضوری (۳۰ روزه)',
        description: 'نمایش متمایز در جستجو، گالری گسترده و انتشار تخفیف زمان‌دار',
        scope: 'physical',
        tier: 'featured',
        price: 390000,
        days: 30,
        sort: 20,
        features: [
          ['max_gallery', 'حداکثر تصاویر گالری', '8'],
          ['max_branches', 'تعداد شعبه مجاز', '3'],
          ['max_offers', 'تخفیف فعال هم‌زمان', '3'],
          ['can_highlight', 'برجسته‌سازی در نتایج جستجو', 'true'],
          ['can_reply_reviews', 'پاسخ رسمی به دیدگاه‌ها', 'true'],
          ['blue_tick', 'نشان تیک آبی اصالت', 'true'],
          ['gold_tick', 'نشان تیک طلایی VIP', 'false'],
        ],
      },
      {
        code: 'physical_vip',
        title: 'ویژه VIP حضوری (۳۰ روزه)',
        description: 'اولویت نخست در صفحه اول، نقشه و جستجو همراه با تیک طلایی و ۱۰ شعبه',
        scope: 'physical',
        tier: 'vip',
        price: 790000,
        days: 30,
        sort: 30,
        features: [
          ['max_gallery', 'حداکثر تصاویر گالری', '20'],
          ['max_branches', 'تعداد شعبه مجاز', '10'],
          ['max_offers', 'تخفیف فعال هم‌زمان', '10'],
          ['can_highlight', 'برجسته‌سازی در نتایج جستجو', 'true'],
          ['can_reply_reviews', 'پاسخ رسمی به دیدگاه‌ها', 'true'],
          ['blue_tick', 'نشان تیک آبی اصالت', 'true'],
          ['gold_tick', 'نشان تیک طلایی VIP', 'true'],
        ],
      },
      {
        code: 'online_free',
        title: 'پایه آنلاین (رایگان)',
        description: 'حضور استاندارد فروشگاه‌ها و خدمات آنلاین قم در کجاقم',
        scope: 'online',
        tier: 'free',
        price: 0,
        days: 365,
        sort: 40,
        features: [
          ['max_gallery', 'حداکثر تصاویر گالری', '3'],
          ['max_branches', 'تعداد شعبه مجاز', '0'],
          ['max_offers', 'تخفیف فعال هم‌زمان', '0'],
          ['can_highlight', 'برجسته‌سازی در نتایج جستجو', 'false'],
          ['can_reply_reviews', 'پاسخ رسمی به دیدگاه‌ها', 'false'],
          ['blue_tick', 'نشان تیک آبی اصالت', 'false'],
          ['gold_tick', 'نشان تیک طلایی VIP', 'false'],
        ],
      },
      {
        code: 'online_featured',
        title: 'برگزیده آنلاین (۳۰ روزه)',
        description: 'ارتقای جایگاه فروشگاه آنلاین با دکمه سفارش مستقیم و کد تخفیف',
        scope: 'online',
        tier: 'featured',
        price: 340000,
        days: 30,
        sort: 50,
        features: [
          ['max_gallery', 'حداکثر تصاویر گالری', '10'],
          ['max_branches', 'تعداد شعبه مجاز', '1'],
          ['max_offers', 'تخفیف فعال هم‌زمان', '4'],
          ['can_highlight', 'برجسته‌سازی در نتایج جستجو', 'true'],
          ['can_reply_reviews', 'پاسخ رسمی به دیدگاه‌ها', 'true'],
          ['blue_tick', 'نشان تیک آبی اصالت', 'true'],
          ['gold_tick', 'نشان تیک طلایی VIP', 'false'],
        ],
      },
      {
        code: 'online_vip',
        title: 'ویژه VIP آنلاین (۳۰ روزه)',
        description: 'حداکثر دیده‌شدن برای برندهای آنلاین قم همراه با تیک طلایی و ۱۲ پیشنهاد فعال',
        scope: 'online',
        tier: 'vip',
        price: 690000,
        days: 30,
        sort: 60,
        features: [
          ['max_gallery', 'حداکثر تصاویر گالری', '24'],
          ['max_branches', 'تعداد شعبه مجاز', '2'],
          ['max_offers', 'تخفیف فعال هم‌زمان', '12'],
          ['can_highlight', 'برجسته‌سازی در نتایج جستجو', 'true'],
          ['can_reply_reviews', 'پاسخ رسمی به دیدگاه‌ها', 'true'],
          ['blue_tick', 'نشان تیک آبی اصالت', 'true'],
          ['gold_tick', 'نشان تیک طلایی VIP', 'true'],
        ],
      },
    ];

    const seedPlansTx = db.transaction(() => {
      for (const p of defaultPlans) {
        const info = insPlan.run(crypto.randomUUID(), p.code, p.title, p.description, p.scope, p.tier, p.price, p.days, p.sort);
        const planId = Number(info.lastInsertRowid);
        for (const [k, label, val] of p.features) {
          insFeat.run(planId, k, label, val);
        }
      }
    });
    seedPlansTx();
  }

  // ============================================================================
  // Phase 4 Schema: Secure Private Attachments, Violation Reports, Ticket Assignment,
  // Timed Offers (starts_at/ends_at), Review Moderation, & Editorial Publishing
  // ============================================================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      ticket_id INTEGER DEFAULT NULL,
      ticket_message_id INTEGER DEFAULT NULL,
      owner_id INTEGER DEFAULT NULL,
      uploaded_by_user_id INTEGER DEFAULT NULL,
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL UNIQUE,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      sha256_hex TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
      FOREIGN KEY (ticket_message_id) REFERENCES ticket_messages(id) ON DELETE CASCADE,
      FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE SET NULL,
      FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS violation_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT UNIQUE,
      target_type TEXT NOT NULL DEFAULT 'place',
      target_id INTEGER NOT NULL,
      place_id INTEGER DEFAULT NULL,
      ticket_id INTEGER DEFAULT NULL,
      reporter_user_id INTEGER DEFAULT NULL,
      reporter_name TEXT DEFAULT '',
      reason_code TEXT NOT NULL DEFAULT 'other',
      reason_details TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      decision TEXT DEFAULT '',
      decision_note TEXT DEFAULT '',
      decided_by INTEGER DEFAULT NULL,
      decided_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE SET NULL,
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE SET NULL,
      FOREIGN KEY (reporter_user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL
    );
  `);

  addColumnIfMissing('tickets', 'uuid', 'TEXT DEFAULT NULL');
  addColumnIfMissing('tickets', 'assigned_to', 'INTEGER DEFAULT NULL');
  addColumnIfMissing('ticket_messages', 'attachments_json', "TEXT NOT NULL DEFAULT '[]'");

  addColumnIfMissing('reviews', 'uuid', 'TEXT DEFAULT NULL');
  addColumnIfMissing('reviews', 'moderated_by', 'INTEGER DEFAULT NULL');
  addColumnIfMissing('reviews', 'moderated_at', 'TEXT DEFAULT NULL');
  addColumnIfMissing('reviews', 'moderation_note', "TEXT DEFAULT ''");

  addColumnIfMissing('offers', 'uuid', 'TEXT DEFAULT NULL');
  addColumnIfMissing('offers', 'starts_at', 'TEXT DEFAULT NULL');
  addColumnIfMissing('offers', 'ends_at', 'TEXT DEFAULT NULL');

  addColumnIfMissing('articles', 'uuid', 'TEXT DEFAULT NULL');
  addColumnIfMissing('articles', 'status', "TEXT NOT NULL DEFAULT 'published'");
  addColumnIfMissing('articles', 'author_user_id', 'INTEGER DEFAULT NULL');
  addColumnIfMissing('articles', 'updated_at', 'TEXT DEFAULT NULL');

  addColumnIfMissing('events', 'uuid', 'TEXT DEFAULT NULL');
  addColumnIfMissing('events', 'related_place_id', 'INTEGER DEFAULT NULL');
  addColumnIfMissing('events', 'publish_status', "TEXT NOT NULL DEFAULT 'published'");
  addColumnIfMissing('events', 'updated_at', 'TEXT DEFAULT NULL');

  addColumnIfMissing('collections', 'uuid', 'TEXT DEFAULT NULL');
  addColumnIfMissing('collections', 'status', "TEXT NOT NULL DEFAULT 'published'");
  addColumnIfMissing('collections', 'updated_at', 'TEXT DEFAULT NULL');

  // Keep starts_at & ends_at aligned with existing expires_at on legacy rows
  db.prepare(`UPDATE offers SET ends_at = expires_at WHERE ends_at IS NULL AND expires_at IS NOT NULL`).run();
  db.prepare(`UPDATE offers SET starts_at = date(created_at) WHERE starts_at IS NULL`).run();

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_attachments_ticket ON attachments(ticket_id, ticket_message_id);
    CREATE INDEX IF NOT EXISTS idx_attachments_owner ON attachments(owner_id);
    CREATE INDEX IF NOT EXISTS idx_violation_reports_status ON violation_reports(status, target_type, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tickets_assigned ON tickets(assigned_to, status);
    CREATE INDEX IF NOT EXISTS idx_offers_window ON offers(place_id, status, starts_at, ends_at);
    CREATE INDEX IF NOT EXISTS idx_articles_status ON articles(status, id DESC);
    CREATE INDEX IF NOT EXISTS idx_events_status ON events(publish_status, event_date ASC);
    CREATE INDEX IF NOT EXISTS idx_collections_status ON collections(status, id ASC);
  `);

  // ============================================================================
  // Phase 5 Schema: Pluggable SMS Queue & Masked Logs, Outbound HTTPS Webhooks
  // (HMAC + DNS-resolved SSRF guard), Automation Rules Engine, & Staff Tasks
  // ============================================================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS sms_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      body_template TEXT NOT NULL,
      provider_pattern TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sms_queue (
      id TEXT PRIMARY KEY,
      recipient_e164 TEXT NOT NULL,
      recipient_masked TEXT NOT NULL,
      template_code TEXT DEFAULT '',
      rendered_body TEXT NOT NULL,
      variables_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'pending',
      attempt_count INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 4,
      next_attempt_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_error TEXT DEFAULT '',
      provider_message_id TEXT DEFAULT '',
      source_type TEXT DEFAULT 'manual',
      source_id TEXT DEFAULT '',
      created_by INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      sent_at TEXT DEFAULT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sms_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      queue_id TEXT DEFAULT NULL,
      recipient_masked TEXT NOT NULL,
      template_code TEXT DEFAULT '',
      provider TEXT NOT NULL DEFAULT 'kavenegar',
      status TEXT NOT NULL,
      provider_message_id TEXT DEFAULT '',
      error_message TEXT DEFAULT '',
      attempt_number INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (queue_id) REFERENCES sms_queue(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS webhooks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      secret_ciphertext TEXT NOT NULL,
      secret_hint TEXT NOT NULL DEFAULT '****',
      subscribed_events_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS webhook_deliveries (
      id TEXT PRIMARY KEY,
      webhook_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      http_status INTEGER DEFAULT NULL,
      response_excerpt TEXT DEFAULT '',
      attempt_count INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 4,
      next_attempt_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_error TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      delivered_at TEXT DEFAULT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (webhook_id) REFERENCES webhooks(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS automation_rules (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      trigger_event TEXT NOT NULL,
      conditions_json TEXT NOT NULL DEFAULT '{}',
      actions_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS automation_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rule_id TEXT NOT NULL,
      trigger_event TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      dedupe_key TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'executed',
      summary_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (rule_id) REFERENCES automation_rules(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      entity_type TEXT NOT NULL DEFAULT 'general',
      entity_id TEXT DEFAULT '',
      assigned_to INTEGER DEFAULT NULL,
      created_by INTEGER DEFAULT NULL,
      due_at TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'normal',
      status TEXT NOT NULL DEFAULT 'open',
      completed_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sms_queue_due ON sms_queue(status, next_attempt_at);
    CREATE INDEX IF NOT EXISTS idx_sms_logs_created ON sms_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_due ON webhook_deliveries(status, next_attempt_at);
    CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_wh ON webhook_deliveries(webhook_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_automation_rules_event ON automation_rules(trigger_event, is_active);
    CREATE INDEX IF NOT EXISTS idx_tasks_assignee_status ON tasks(assigned_to, status, due_at);
    CREATE INDEX IF NOT EXISTS idx_tasks_entity ON tasks(entity_type, entity_id);
  `);

  // Seed default Persian SMS templates idempotently
  const smsTplCount = (db.prepare('SELECT COUNT(*) AS c FROM sms_templates').get() as { c: number }).c;
  if (smsTplCount === 0) {
    const insTpl = db.prepare(`
      INSERT OR IGNORE INTO sms_templates (code, title, body_template, provider_pattern, is_active)
      VALUES (?, ?, ?, ?, 1)
    `);
    const seedTpls = [
      [
        'lead_welcome',
        'خوش‌آمدگویی ثبت لید جدید',
        'سلام {{owner_name}} عزیز، درخواست ثبت کسب‌وکار «{{business_name}}» در کجاقم ثبت شد. کارشناسان ما به‌زودی با شما تماس می‌گیرند.',
        'kojaqom-lead-welcome',
      ],
      [
        'lead_stage_changed',
        'اطلاع‌رسانی تغییر مرحله لید',
        'سلام {{owner_name}}، وضعیت پرونده «{{business_name}}» در کجاقم به مرحله «{{stage_title}}» به‌روزرسانی شد.',
        'kojaqom-stage-update',
      ],
      [
        'plan_expiring_soon',
        'یادآوری نزدیک شدن به انقضای پلن',
        'سلام {{owner_name}}، تنها {{days_left}} روز تا پایان اعتبار پلن «{{plan_title}}» کسب‌وکار «{{place_title}}» باقی مانده است. جهت تمدید به پنل کجاقم مراجعه فرمایید.',
        'kojaqom-plan-expiry',
      ],
      [
        'payment_success',
        'تأیید پرداخت موفق اشتراک',
        'سلام {{owner_name}}، پرداخت شما به مبلغ {{amount_toman}} تومان برای پلن «{{plan_title}}» تایید شد. کد رهگیری: {{ref_id}}',
        'kojaqom-payment-ok',
      ],
      [
        'ticket_reminder',
        'پیگیری تیکت پشتیبانی',
        'سلام {{owner_name}}، تیکت شماره #{{ticket_id}} شما در کجاقم در حال بررسی تیم پشتیبانی است.',
        'kojaqom-ticket-update',
      ],
    ];
    for (const row of seedTpls) {
      insTpl.run(...row);
    }
  }

  // Enforce audit_logs immutability via SQLite triggers:
  // 1. NEVER allow UPDATE on audit_logs.
  // 2. NEVER allow DELETE on audit_logs newer than 90 days (only retention purge may delete expired rows > 90 days).
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_update
    BEFORE UPDATE ON audit_logs
    BEGIN
      SELECT RAISE(ABORT, 'AUDIT_LOG_IMMUTABLE: ویرایش رکوردهای لاگ حسابرسی مجاز نیست');
    END;

    CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_delete_recent
    BEFORE DELETE ON audit_logs
    WHEN OLD.created_at >= datetime('now', '-90 days')
    BEGIN
      SELECT RAISE(ABORT, 'AUDIT_LOG_IMMUTABLE: حذف رکوردهای لاگ حسابرسی زیر ۹۰ روز مجاز نیست');
    END;
  `);

  // ============================================================================
  // Phase 6 Schema: Public UUIDs, Geo Bounding-Box & Cursor Indexes, Dual CAPTCHA
  // ============================================================================
  const uuidTables = ['places', 'owners', 'branches', 'offers', 'reviews', 'articles', 'events', 'collections'];
  for (const tbl of uuidTables) {
    addColumnIfMissing(tbl, 'uuid', 'TEXT');
    const missing = db.prepare(`SELECT id FROM ${tbl} WHERE uuid IS NULL OR uuid = ''`).all() as Array<{ id: number }>;
    if (missing.length > 0) {
      const upd = db.prepare(`UPDATE ${tbl} SET uuid = ? WHERE id = ?`);
      const fillTx = db.transaction(() => {
        for (const r of missing) {
          upd.run(crypto.randomUUID(), r.id);
        }
      });
      fillTx();
    }
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS captcha_challenges (
      id TEXT PRIMARY KEY,
      answer_hash TEXT NOT NULL,
      ip_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      consumed_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_places_uuid ON places(uuid);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_owners_uuid ON owners(uuid);
    CREATE INDEX IF NOT EXISTS idx_places_geo_public ON places(status, visibility_status, lat, lng);
    CREATE INDEX IF NOT EXISTS idx_places_cursor_featured ON places(status, visibility_status, is_promoted DESC, is_featured DESC, rating DESC, id DESC);
    CREATE INDEX IF NOT EXISTS idx_places_cat_neigh ON places(category_id, neighborhood_id, status, visibility_status);
    CREATE INDEX IF NOT EXISTS idx_offers_active_place ON offers(place_id, status, expires_at);
    CREATE INDEX IF NOT EXISTS idx_captcha_expires ON captcha_challenges(expires_at);
  `);

  // ============================================================================
  // Stage 1 (3-Layer City Platform): Organizations, Steward Binding, & Dynamic Field Registry
  // ============================================================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS organizations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      name_fa TEXT NOT NULL,
      name_ar TEXT DEFAULT '',
      name_en TEXT DEFAULT '',
      org_type TEXT NOT NULL DEFAULT 'religious',
      official_phone TEXT DEFAULT '',
      official_email TEXT DEFAULT '',
      website TEXT DEFAULT '',
      address TEXT DEFAULT '',
      description_fa TEXT DEFAULT '',
      is_verified INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS place_kinds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      layer TEXT NOT NULL DEFAULT 'commercial',
      title_fa TEXT NOT NULL,
      title_ar TEXT NOT NULL DEFAULT '',
      title_en TEXT NOT NULL DEFAULT '',
      icon TEXT NOT NULL DEFAULT 'map-pin',
      color TEXT NOT NULL DEFAULT '#0F766E',
      allow_commercial_ads INTEGER NOT NULL DEFAULT 1,
      strict_moderation INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS place_subkinds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind_id INTEGER NOT NULL,
      code TEXT NOT NULL UNIQUE,
      title_fa TEXT NOT NULL,
      title_ar TEXT NOT NULL DEFAULT '',
      title_en TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (kind_id) REFERENCES place_kinds(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS field_definitions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind_id INTEGER NOT NULL,
      field_key TEXT NOT NULL,
      label_fa TEXT NOT NULL,
      label_ar TEXT NOT NULL DEFAULT '',
      label_en TEXT NOT NULL DEFAULT '',
      field_type TEXT NOT NULL DEFAULT 'text',
      options_json TEXT NOT NULL DEFAULT '[]',
      is_required INTEGER NOT NULL DEFAULT 0,
      is_filterable INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(kind_id, field_key),
      FOREIGN KEY (kind_id) REFERENCES place_kinds(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS place_field_values (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id INTEGER NOT NULL,
      field_definition_id INTEGER NOT NULL,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(place_id, field_definition_id),
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE,
      FOREIGN KEY (field_definition_id) REFERENCES field_definitions(id) ON DELETE CASCADE
    );
  `);

  addColumnIfMissing('users', 'steward_organization_id', 'INTEGER DEFAULT NULL');
  addColumnIfMissing('places', 'kind_id', 'INTEGER DEFAULT NULL');
  addColumnIfMissing('places', 'subkind_id', 'INTEGER DEFAULT NULL');
  addColumnIfMissing('places', 'content_layer', "TEXT NOT NULL DEFAULT 'commercial'");
  addColumnIfMissing('places', 'organization_id', 'INTEGER DEFAULT NULL');
  addColumnIfMissing('places', 'editorial_status', "TEXT NOT NULL DEFAULT 'published'");
  addColumnIfMissing('places', 'last_verified_at', 'TEXT DEFAULT NULL');
  addColumnIfMissing('places', 'verified_by', 'INTEGER DEFAULT NULL');

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_place_subkinds_kind ON place_subkinds(kind_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_field_definitions_kind ON field_definitions(kind_id, is_active, sort_order);
    CREATE INDEX IF NOT EXISTS idx_place_field_values_place ON place_field_values(place_id);
    CREATE INDEX IF NOT EXISTS idx_places_kind_layer ON places(kind_id, content_layer, editorial_status);
    CREATE INDEX IF NOT EXISTS idx_places_org ON places(organization_id);
    CREATE INDEX IF NOT EXISTS idx_users_steward_org ON users(steward_organization_id);
  `);

  // ============================================================================
  // Stage 2 (Knowledge Layer): Translations, Persons, Sources, Media, Glossary,
  // Editorial Revisions (Diff/Rollback), & Verification Freshness Logs
  // ============================================================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS place_translations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id INTEGER NOT NULL,
      locale TEXT NOT NULL,
      title TEXT NOT NULL,
      excerpt TEXT DEFAULT '',
      description TEXT DEFAULT '',
      visiting_notes TEXT DEFAULT '',
      seo_title TEXT DEFAULT '',
      seo_description TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'draft',
      translator_user_id INTEGER DEFAULT NULL,
      approved_by INTEGER DEFAULT NULL,
      published_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(place_id, locale),
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE,
      FOREIGN KEY (translator_user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS persons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      full_name_fa TEXT NOT NULL,
      full_name_ar TEXT DEFAULT '',
      full_name_en TEXT DEFAULT '',
      title_fa TEXT DEFAULT '',
      era TEXT DEFAULT '',
      birth_year TEXT DEFAULT '',
      death_year TEXT DEFAULT '',
      biography_fa TEXT DEFAULT '',
      biography_ar TEXT DEFAULT '',
      biography_en TEXT DEFAULT '',
      portrait_url TEXT DEFAULT '',
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS place_persons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id INTEGER NOT NULL,
      person_id INTEGER NOT NULL,
      relation_role TEXT NOT NULL DEFAULT 'related',
      note_fa TEXT DEFAULT '',
      UNIQUE(place_id, person_id, relation_role),
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE,
      FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT NOT NULL UNIQUE,
      title_fa TEXT NOT NULL,
      author TEXT DEFAULT '',
      publisher TEXT DEFAULT '',
      publication_year TEXT DEFAULT '',
      source_type TEXT NOT NULL DEFAULT 'book',
      url TEXT DEFAULT '',
      isbn_or_ref TEXT DEFAULT '',
      reliability_level TEXT NOT NULL DEFAULT 'primary',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS place_sources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id INTEGER NOT NULL,
      source_id INTEGER NOT NULL,
      citation_note TEXT DEFAULT '',
      page_ref TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(place_id, source_id),
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE,
      FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS media_assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT NOT NULL UNIQUE,
      media_type TEXT NOT NULL DEFAULT 'image',
      url TEXT NOT NULL,
      stored_name TEXT DEFAULT '',
      mime_type TEXT DEFAULT '',
      size_bytes INTEGER NOT NULL DEFAULT 0,
      alt_fa TEXT NOT NULL DEFAULT '',
      alt_ar TEXT DEFAULT '',
      alt_en TEXT DEFAULT '',
      caption_fa TEXT DEFAULT '',
      credit_author TEXT DEFAULT '',
      license_type TEXT NOT NULL DEFAULT 'editorial_owned',
      exif_stripped INTEGER NOT NULL DEFAULT 1,
      language TEXT NOT NULL DEFAULT 'fa',
      duration_sec INTEGER DEFAULT NULL,
      moderation_status TEXT NOT NULL DEFAULT 'approved',
      uploaded_by_user_id INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS place_media (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id INTEGER NOT NULL,
      media_id INTEGER NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_cover INTEGER NOT NULL DEFAULT 0,
      UNIQUE(place_id, media_id),
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE,
      FOREIGN KEY (media_id) REFERENCES media_assets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS glossary_terms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      term_fa TEXT NOT NULL,
      term_ar TEXT DEFAULT '',
      term_en TEXT DEFAULT '',
      definition_fa TEXT NOT NULL,
      definition_ar TEXT DEFAULT '',
      definition_en TEXT DEFAULT '',
      category TEXT NOT NULL DEFAULT 'culture',
      is_faq INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS content_revisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL DEFAULT 'place',
      entity_id INTEGER NOT NULL,
      version_no INTEGER NOT NULL,
      editorial_status TEXT NOT NULL DEFAULT 'draft',
      snapshot_json TEXT NOT NULL,
      diff_json TEXT DEFAULT NULL,
      change_summary TEXT DEFAULT '',
      editor_user_id INTEGER DEFAULT NULL,
      editor_name TEXT NOT NULL DEFAULT 'سیستم',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(entity_type, entity_id, version_no),
      FOREIGN KEY (editor_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS verification_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id INTEGER NOT NULL,
      verified_by INTEGER DEFAULT NULL,
      verifier_name TEXT NOT NULL DEFAULT 'تحریریه کجاقم',
      verification_method TEXT NOT NULL DEFAULT 'official_source',
      notes TEXT DEFAULT '',
      next_review_due_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE,
      FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_place_translations_lookup ON place_translations(place_id, locale, status);
    CREATE INDEX IF NOT EXISTS idx_place_persons_place ON place_persons(place_id);
    CREATE INDEX IF NOT EXISTS idx_place_sources_place ON place_sources(place_id);
    CREATE INDEX IF NOT EXISTS idx_place_media_place ON place_media(place_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_revisions_entity ON content_revisions(entity_type, entity_id, version_no DESC);
    CREATE INDEX IF NOT EXISTS idx_verification_place ON verification_logs(place_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_glossary_published ON glossary_terms(is_published, is_faq, category);

    -- Stage 3: Zero-result public search tracking for editorial content gap insights
    CREATE TABLE IF NOT EXISTS search_zero_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      query_text TEXT NOT NULL,
      normalized_query TEXT NOT NULL UNIQUE,
      locale TEXT NOT NULL DEFAULT 'fa',
      layer_filter TEXT DEFAULT '',
      kind_code TEXT DEFAULT '',
      hit_count INTEGER NOT NULL DEFAULT 1,
      last_searched_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_zero_results_hits ON search_zero_results(hit_count DESC, last_searched_at DESC);
    -- Stage 4: City Life Layer (Routes, Stops, Saved Trips, Multi-Calendar Event Occurrences, Collection Items, Article Links, Public & Steward Suggestions)
    CREATE TABLE IF NOT EXISTS routes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      title_fa TEXT NOT NULL,
      title_ar TEXT DEFAULT '',
      title_en TEXT DEFAULT '',
      excerpt_fa TEXT DEFAULT '',
      description_fa TEXT DEFAULT '',
      transport_mode TEXT NOT NULL DEFAULT 'walking',
      duration_minutes INTEGER NOT NULL DEFAULT 120,
      best_season TEXT DEFAULT 'چهارفصل',
      audience TEXT NOT NULL DEFAULT 'all',
      difficulty TEXT NOT NULL DEFAULT 'easy',
      cover_image TEXT DEFAULT '/assets/images/place_timcheh_bazaar_1794248980212.jpg',
      is_published INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 10,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS route_stops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      route_id INTEGER NOT NULL,
      place_id INTEGER NOT NULL,
      stop_order INTEGER NOT NULL DEFAULT 1,
      duration_minutes INTEGER NOT NULL DEFAULT 45,
      note_fa TEXT DEFAULT '',
      transit_note_fa TEXT DEFAULT '',
      UNIQUE(route_id, stop_order),
      FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE CASCADE,
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS saved_trips (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT NOT NULL UNIQUE,
      share_code TEXT NOT NULL UNIQUE,
      user_id INTEGER DEFAULT NULL,
      title TEXT NOT NULL,
      persona TEXT DEFAULT 'tourist',
      trip_date TEXT DEFAULT '',
      transport_mode TEXT NOT NULL DEFAULT 'walking',
      stops_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT DEFAULT '',
      is_public INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS event_occurrences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL,
      start_at_utc TEXT NOT NULL,
      end_at_utc TEXT DEFAULT NULL,
      jalali_label TEXT DEFAULT '',
      hijri_label TEXT DEFAULT '',
      venue_note TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'scheduled',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS collection_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      collection_id INTEGER NOT NULL,
      place_id INTEGER NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 1,
      editorial_note_fa TEXT DEFAULT '',
      UNIQUE(collection_id, place_id),
      FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE,
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS article_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      article_id INTEGER NOT NULL,
      target_type TEXT NOT NULL,
      target_id INTEGER NOT NULL,
      label TEXT DEFAULT '',
      UNIQUE(article_id, target_type, target_id),
      FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS suggestions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT NOT NULL UNIQUE,
      tracking_code TEXT NOT NULL UNIQUE,
      target_type TEXT NOT NULL DEFAULT 'place',
      place_id INTEGER DEFAULT NULL,
      organization_id INTEGER DEFAULT NULL,
      suggestion_kind TEXT NOT NULL DEFAULT 'correction',
      submitter_type TEXT NOT NULL DEFAULT 'public',
      submitter_user_id INTEGER DEFAULT NULL,
      submitter_name TEXT DEFAULT '',
      submitter_contact TEXT DEFAULT '',
      proposed_changes_json TEXT NOT NULL DEFAULT '{}',
      summary TEXT NOT NULL,
      details TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'submitted',
      public_response TEXT DEFAULT '',
      reviewed_by INTEGER DEFAULT NULL,
      reviewed_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE SET NULL,
      FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL,
      FOREIGN KEY (submitter_user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_routes_published ON routes(is_published, sort_order ASC);
    CREATE INDEX IF NOT EXISTS idx_route_stops_route ON route_stops(route_id, stop_order ASC);
    CREATE INDEX IF NOT EXISTS idx_saved_trips_user ON saved_trips(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_event_occ_event ON event_occurrences(event_id, start_at_utc ASC);
    CREATE INDEX IF NOT EXISTS idx_collection_items_col ON collection_items(collection_id, sort_order ASC);
    CREATE INDEX IF NOT EXISTS idx_suggestions_status ON suggestions(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_suggestions_org ON suggestions(organization_id, created_at DESC);
  `);

  addColumnIfMissing('places', 'editorial_notes', "TEXT DEFAULT ''");
  addColumnIfMissing('events', 'event_type', "TEXT NOT NULL DEFAULT 'cultural'");
  addColumnIfMissing('events', 'calendar_system', "TEXT NOT NULL DEFAULT 'jalali'");
  addColumnIfMissing('events', 'jalali_date', "TEXT DEFAULT ''");
  addColumnIfMissing('events', 'hijri_date', "TEXT DEFAULT ''");
  addColumnIfMissing('events', 'occasion_title', "TEXT DEFAULT ''");
  addColumnIfMissing('events', 'ticket_info', "TEXT DEFAULT ''");
  addColumnIfMissing('events', 'is_free', 'INTEGER NOT NULL DEFAULT 1');
  addColumnIfMissing('events', 'place_id', 'INTEGER DEFAULT NULL');

  // Seed default 10-role RBAC permission matrix, 9-kind Dynamic Field Registry, Knowledge Layer & City Life Qom content idempotently
  seedDefaultRolePermissions(db);
  seedFieldRegistryAndOrganizations(db);
  seedKnowledgeLayerData(db);
  seedCityLifeData(db);
}

export function getSetting<T>(key: string, fallback: T): T {
  const row = db.prepare('SELECT value_json FROM settings WHERE key = ?').get(key) as { value_json: string } | undefined;
  if (!row) return fallback;
  try {
    return { ...fallback, ...JSON.parse(row.value_json) };
  } catch {
    return fallback;
  }
}

export function setSetting(key: string, value: unknown): void {
  db.prepare(`
    INSERT INTO settings (key, value_json, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')
  `).run(key, JSON.stringify(value));
}

export function getSiteSettings(): SiteSettings {
  return getSetting<SiteSettings>('site_settings', DEFAULT_SITE_SETTINGS);
}

export function getCrmSystemSettings(): CrmSystemSettings {
  return getSetting<CrmSystemSettings>('crm_system_settings', DEFAULT_CRM_SYSTEM_SETTINGS);
}

export function getEntitlementMatrix(): EntitlementMatrix {
  return getSetting<EntitlementMatrix>('entitlements', DEFAULT_ENTITLEMENTS);
}

export function getPlaceEntitlements(place: { place_type: string; plan_type: string; promotion_expires_at?: string | null }): {
  effectivePlan: 'free' | 'featured' | 'vip';
  tierKey: keyof EntitlementMatrix;
  config: EntitlementTier;
} {
  const matrix = getEntitlementMatrix();
  const isOnline = place.place_type === 'online_business';
  let effectivePlan: 'free' | 'featured' | 'vip' = 'free';

  if (place.plan_type === 'vip' || place.plan_type === 'featured') {
    if (!place.promotion_expires_at || new Date(place.promotion_expires_at).getTime() > Date.now()) {
      effectivePlan = place.plan_type;
    }
  }

  const tierKey = `${isOnline ? 'online' : 'physical'}_${effectivePlan}` as keyof EntitlementMatrix;
  return {
    effectivePlan,
    tierKey,
    config: matrix[tierKey],
  };
}

export function recomputePlaceRating(placeId: number): void {
  const row = db.prepare(`
    SELECT COUNT(*) AS cnt, COALESCE(AVG(rating), 0) AS avg_rating
    FROM reviews
    WHERE place_id = ? AND status = 'approved' AND rating BETWEEN 1 AND 5
  `).get(placeId) as { cnt: number; avg_rating: number };

  const rounded = row.cnt > 0 ? Math.round(row.avg_rating * 10) / 10 : 0;
  db.prepare('UPDATE places SET rating = ?, reviews_count = ? WHERE id = ?').run(rounded, row.cnt, placeId);
}

/**
 * Immutable Audit Logger with automatic Iranian mobile masking and UTC ISO timestamp.
 */
export function logAudit(params: {
  actorUserId?: number | null;
  actorRole?: string;
  actorName?: string;
  action: string;
  refType?: string;
  refId?: string | number;
  details?: string;
  diff?: unknown;
  ip?: string;
}): void {
  const maskedActor = maskPhonesInText(params.actorName || 'سیستم');
  const maskedDetails = maskPhonesInText(params.details || '');
  const maskedDiff = params.diff !== undefined ? JSON.stringify(maskPhonesInObject(params.diff)) : null;

  db.prepare(`
    INSERT INTO audit_logs (uuid, actor_user_id, actor_role, actor_name, action, ref_type, ref_id, details, diff_json, ip_address, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    params.actorUserId ?? null,
    params.actorRole || 'system',
    maskedActor,
    params.action,
    params.refType || '',
    params.refId !== undefined ? String(params.refId) : '',
    maskedDetails,
    maskedDiff,
    params.ip || '',
    new Date().toISOString().replace('T', ' ').slice(0, 19)
  );
}

/**
 * Atomic SQLite sliding-window rate limiter (cPanel compatible — no external Redis daemon required).
 */
export function consumeRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const tx = db.transaction(() => {
    const existing = db
      .prepare('SELECT count, reset_at FROM rate_limit_buckets WHERE bucket_key = ?')
      .get(bucketKey) as { count: number; reset_at: number } | undefined;

    if (!existing || existing.reset_at <= now) {
      const resetAt = now + windowMs;
      db.prepare(`
        INSERT INTO rate_limit_buckets (bucket_key, count, reset_at)
        VALUES (?, 1, ?)
        ON CONFLICT(bucket_key) DO UPDATE SET count = 1, reset_at = excluded.reset_at
      `).run(bucketKey, resetAt);
      return { allowed: true, remaining: Math.max(0, maxRequests - 1), retryAfterSec: 0 };
    }

    if (existing.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.reset_at - now) / 1000));
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    const nextCount = existing.count + 1;
    db.prepare('UPDATE rate_limit_buckets SET count = ? WHERE bucket_key = ?').run(nextCount, bucketKey);
    return { allowed: true, remaining: Math.max(0, maxRequests - nextCount), retryAfterSec: 0 };
  });

  return tx();
}

export function purgeExpiredAuditLogs(retentionDays = 90): number {
  const days = Math.max(90, Math.floor(retentionDays));
  const info = db
    .prepare(`DELETE FROM audit_logs WHERE created_at < datetime('now', '-' || ? || ' days')`)
    .run(days);
  return info.changes;
}

export function runMaintenanceSweep(): void {
  const nowIso = new Date().toISOString();
  const todayDate = nowIso.slice(0, 10);

  db.prepare(`
    UPDATE places
    SET visibility_status = 'public', hidden_until = '', updated_at = datetime('now')
    WHERE visibility_status = 'temp_hidden' AND hidden_until != '' AND hidden_until < ?
  `).run(todayDate);

  db.prepare(`
    UPDATE offers
    SET status = 'expired'
    WHERE status = 'active' AND expires_at < ?
  `).run(todayDate);

  db.prepare(`
    UPDATE places
    SET plan_type = 'free', is_promoted = 0, gold_tick = 0, plan_id = NULL, plan_expires_at = NULL, updated_at = datetime('now')
    WHERE plan_type IN ('featured', 'vip') AND promotion_expires_at IS NOT NULL AND promotion_expires_at < ?
  `).run(nowIso);

  // Expire active subscriptions whose ends_at has passed
  db.prepare(`
    UPDATE subscriptions
    SET status = 'expired', updated_at = datetime('now')
    WHERE status = 'active' AND ends_at < ?
  `).run(nowIso);

  // Expire pending transactions older than 48 hours
  db.prepare(`
    UPDATE transactions
    SET status = 'expired', last_error = COALESCE(NULLIF(last_error, ''), 'منقضی‌شده پس از ۴۸ ساعت بدون تکمیل پرداخت'), updated_at = datetime('now')
    WHERE status = 'pending' AND created_at < datetime('now', '-48 hours')
  `).run();

  // Clean expired rate-limit buckets, old consumed/expired OTPs, and expired CAPTCHA challenges
  db.prepare('DELETE FROM rate_limit_buckets WHERE reset_at < ?').run(Date.now());
  db.prepare(`DELETE FROM otp_challenges WHERE expires_at < datetime('now', '-1 day')`).run();
  db.prepare(`DELETE FROM captcha_challenges WHERE expires_at < datetime('now', '-1 hour')`).run();

  // Retain audit logs for configured period (minimum 90 days)
  const crmCfg = getCrmSystemSettings();
  purgeExpiredAuditLogs(Math.max(90, crmCfg.audit_retention_days || 90));
}

export function isPlaceOpenNow(workingHoursJson?: string | null): boolean {
  if (!workingHoursJson) return true;
  try {
    const hours = JSON.parse(workingHoursJson) as Record<string, { open?: string; close?: string; closed?: boolean }>;
    if (!hours || Object.keys(hours).length === 0) return true;

    const now = new Date();
    const tehranMs = now.getTime() + 3.5 * 60 * 60 * 1000;
    const tehran = new Date(tehranMs);
    const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const dayKey = days[tehran.getUTCDay()];
    const dayCfg = hours[dayKey];
    if (!dayCfg) return true;
    if (dayCfg.closed) return false;
    if (!dayCfg.open || !dayCfg.close) return true;

    const [oh, om] = dayCfg.open.split(':').map(Number);
    const [ch, cm] = dayCfg.close.split(':').map(Number);
    const curMin = tehran.getUTCHours() * 60 + tehran.getUTCMinutes();
    const openMin = oh * 60 + (om || 0);
    const closeMin = ch * 60 + (cm || 0);

    if (closeMin <= openMin) {
      return curMin >= openMin || curMin <= closeMin;
    }
    return curMin >= openMin && curMin <= closeMin;
  } catch {
    return true;
  }
}
