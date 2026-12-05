import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import { getPlaceFieldValuesMap, savePlaceFieldValues, validatePlaceFieldValues } from './fieldRegistry.ts';

export type EditorialStatus = 'draft' | 'in_research' | 'in_review' | 'approved' | 'published' | 'archived';

export const EDITORIAL_STATUSES: EditorialStatus[] = [
  'draft',
  'in_research',
  'in_review',
  'approved',
  'published',
  'archived',
];

/**
 * Strict Editorial Workflow State Machine:
 * draft -> in_research -> in_review -> approved -> published -> archived
 * Also allows structured revision returns, while BLOCKING direct draft -> published bypasses!
 */
export const ALLOWED_EDITORIAL_TRANSITIONS: Record<EditorialStatus, EditorialStatus[]> = {
  draft: ['in_research', 'in_review', 'archived'],
  in_research: ['draft', 'in_review', 'archived'],
  in_review: ['in_research', 'approved', 'archived'],
  approved: ['in_review', 'published', 'archived'],
  published: ['in_review', 'archived'],
  archived: ['draft'],
};

export function isEditorialTransitionAllowed(from: string, to: EditorialStatus): boolean {
  const allowed = ALLOWED_EDITORIAL_TRANSITIONS[from as EditorialStatus];
  return Boolean(allowed && allowed.includes(to));
}

export function transitionRequiresPublishPermission(to: EditorialStatus): boolean {
  return to === 'approved' || to === 'published' || to === 'archived';
}

export interface PublishChecklistItem {
  code: string;
  label_fa: string;
  required: boolean;
  passed: boolean;
  detail: string;
}

export interface PublishChecklistResult {
  canPublish: boolean;
  score: number;
  totalRequired: number;
  passedRequired: number;
  items: PublishChecklistItem[];
}

/**
 * Evaluates the editorial trust & quality checklist before allowing a Knowledge Layer place to transition to 'published'.
 */
export function evaluatePublishChecklist(db: Database.Database, placeId: number): PublishChecklistResult {
  const place = db
    .prepare(`
      SELECT p.id, p.title, p.excerpt, p.description, p.kind_id, p.lat, p.lng,
             p.cover_image, p.last_verified_at, pk.code AS kind_code, pk.allow_commercial_ads
      FROM places p
      LEFT JOIN place_kinds pk ON pk.id = p.kind_id
      WHERE p.id = ?
    `)
    .get(placeId) as
    | {
        id: number;
        title: string;
        excerpt: string;
        description: string;
        kind_id: number | null;
        lat: number;
        lng: number;
        cover_image: string;
        last_verified_at: string | null;
        kind_code: string | null;
        allow_commercial_ads: number | null;
      }
    | undefined;

  if (!place) {
    return { canPublish: false, score: 0, totalRequired: 1, passedRequired: 0, items: [] };
  }

  const sourceCount = (
    db.prepare('SELECT COUNT(*) AS c FROM place_sources WHERE place_id = ?').get(placeId) as { c: number }
  ).c;

  const approvedMediaWithAlt = (
    db
      .prepare(`
        SELECT COUNT(*) AS c
        FROM place_media pm
        INNER JOIN media_assets ma ON ma.id = pm.media_id
        WHERE pm.place_id = ? AND ma.moderation_status = 'approved' AND LENGTH(TRIM(ma.alt_fa)) >= 3
      `)
      .get(placeId) as { c: number }
  ).c;

  const fieldValues = getPlaceFieldValuesMap(db, placeId);

  const hasValidCoords = Number.isFinite(place.lat) && Number.isFinite(place.lng) && place.lat > 33.5 && place.lat < 35.5 && place.lng > 49.5 && place.lng < 52.0;
  const hasDesc = (place.title || '').trim().length >= 3 && (place.description || '').trim().length >= 40;
  const hasVerifiedFresh = (() => {
    if (!place.last_verified_at) return false;
    const ts = new Date(place.last_verified_at.includes('T') ? place.last_verified_at : `${place.last_verified_at.replace(' ', 'T')}Z`).getTime();
    if (Number.isNaN(ts)) return false;
    return Date.now() - ts <= 365 * 24 * 60 * 60 * 1000;
  })();

  const items: PublishChecklistItem[] = [
    {
      code: 'title_and_description',
      label_fa: 'عنوان و متن معرفی کامل فارسی (حداقل ۴۰ کاراکتر)',
      required: true,
      passed: hasDesc,
      detail: hasDesc ? 'تکمیل شده' : 'متن معرفی فارسی کوتاه یا ناقص است',
    },
    {
      code: 'kind_and_location',
      label_fa: 'تعیین نوع مکان در رجیستری و مختصات معتبر شهر قم',
      required: true,
      passed: Boolean(place.kind_id) && hasValidCoords,
      detail: Boolean(place.kind_id) && hasValidCoords ? 'مختصات و نوع معتبر است' : 'نوع مکان یا مختصات جغرافیایی قم ناقص است',
    },
    {
      code: 'credible_source',
      label_fa: 'ثبت حداقل یک منبع معتبر (کتاب، آرشیو، سایت رسمی یا بازدید میدانی)',
      required: true,
      passed: sourceCount > 0,
      detail: sourceCount > 0 ? `${sourceCount} منبع متصل است` : 'هیچ منبعی برای این مکان ثبت نشده است',
    },
    {
      code: 'fresh_verification',
      label_fa: 'راستی‌آزمایی اطلاعات توسط تحریریه (حداکثر ۱۲ ماه گذشته)',
      required: true,
      passed: hasVerifiedFresh,
      detail: hasVerifiedFresh ? 'تایید و راستی‌آزمایی‌شده' : 'هنوز راستی‌آزمایی نشده یا بیش از ۱۲ ماه از بررسی گذشته است',
    },
    {
      code: 'media_with_alt',
      label_fa: 'تصویر شاخص یا رسانه تاییدشده همراه با متن جایگزین (Alt)',
      required: true,
      passed: approvedMediaWithAlt > 0 || (place.cover_image || '').trim().length > 4,
      detail:
        approvedMediaWithAlt > 0
          ? `${approvedMediaWithAlt} رسانه با متن جایگزین`
          : (place.cover_image || '').trim().length > 4
            ? 'تصویر شاخص ثبت شده است'
            : 'تصویر شاخص یا رسانه تاییدشده وجود ندارد',
    },
  ];

  if (place.kind_code === 'religious') {
    const etiquetteVal = String(fieldValues.visiting_etiquette || '').trim();
    const zeroAdsOk = Number(place.allow_commercial_ads) === 0;
    items.push({
      code: 'religious_etiquette_and_sacred_policy',
      label_fa: 'ثبت آداب و پوشش بازدید + قفل عدم نمایش تبلیغات تجاری در بدنه اصلی',
      required: true,
      passed: etiquetteVal.length >= 10 && zeroAdsOk,
      detail:
        etiquetteVal.length >= 10 && zeroAdsOk
          ? 'آداب زیارت ثبت و سیاست بدون تبلیغ فعال است'
          : 'فیلد «آداب و پوشش بازدید» برای مکان مذهبی باید تکمیل شود',
    });
  }

  const requiredItems = items.filter((i) => i.required);
  const passedRequired = requiredItems.filter((i) => i.passed).length;
  const score = Math.round((passedRequired / Math.max(1, requiredItems.length)) * 100);

  return {
    canPublish: passedRequired === requiredItems.length,
    score,
    totalRequired: requiredItems.length,
    passedRequired,
    items,
  };
}

export interface PlaceSnapshot {
  title: string;
  excerpt: string;
  description: string;
  address: string;
  phone: string;
  lat: number;
  lng: number;
  kind_id: number | null;
  subkind_id: number | null;
  organization_id: number | null;
  cover_image: string;
  editorial_status: string;
  editorial_notes: string;
  field_values: Record<string, unknown>;
}

export function capturePlaceSnapshot(db: Database.Database, placeId: number): PlaceSnapshot | null {
  const p = db
    .prepare(`
      SELECT title, excerpt, description, address, phone, lat, lng,
             kind_id, subkind_id, organization_id, cover_image,
             editorial_status, COALESCE(editorial_notes, '') AS editorial_notes
      FROM places WHERE id = ?
    `)
    .get(placeId) as Omit<PlaceSnapshot, 'field_values'> | undefined;
  if (!p) return null;
  return {
    ...p,
    field_values: getPlaceFieldValuesMap(db, placeId),
  };
}

export function computeSnapshotDiff(
  prev: PlaceSnapshot | null,
  next: PlaceSnapshot
): Record<string, { before: unknown; after: unknown }> {
  const diff: Record<string, { before: unknown; after: unknown }> = {};
  const keys = Object.keys(next) as Array<keyof PlaceSnapshot>;
  for (const k of keys) {
    const a = prev ? prev[k] : null;
    const b = next[k];
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      diff[k] = { before: a, after: b };
    }
  }
  return diff;
}

export function createPlaceRevision(
  db: Database.Database,
  params: {
    placeId: number;
    previousSnapshot: PlaceSnapshot | null;
    changeSummary: string;
    editorUserId?: number | null;
    editorName: string;
  }
): { versionNo: number; diff: Record<string, { before: unknown; after: unknown }> } {
  const currentSnapshot = capturePlaceSnapshot(db, params.placeId);
  if (!currentSnapshot) {
    throw new Error('PLACE_NOT_FOUND');
  }
  const latest = db
    .prepare(`SELECT COALESCE(MAX(version_no), 0) AS max_v FROM content_revisions WHERE entity_type = 'place' AND entity_id = ?`)
    .get(params.placeId) as { max_v: number };
  const nextVersion = Number(latest.max_v || 0) + 1;
  const diff = computeSnapshotDiff(params.previousSnapshot, currentSnapshot);

  db.prepare(`
    INSERT INTO content_revisions
      (entity_type, entity_id, version_no, editorial_status, snapshot_json, diff_json, change_summary, editor_user_id, editor_name)
    VALUES ('place', ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.placeId,
    nextVersion,
    currentSnapshot.editorial_status,
    JSON.stringify(currentSnapshot),
    JSON.stringify(diff),
    params.changeSummary,
    params.editorUserId ?? null,
    params.editorName
  );

  return { versionNo: nextVersion, diff };
}

/**
 * Rolls back a place to an archived revision snapshot atomically and records a new revision entry.
 */
export function rollbackPlaceToRevision(
  db: Database.Database,
  params: {
    placeId: number;
    targetVersionNo: number;
    editorUserId: number;
    editorName: string;
  }
): { ok: true; newVersionNo: number; restoredFromVersion: number } | { ok: false; status: number; error: string } {
  const targetRev = db
    .prepare(`
      SELECT version_no, snapshot_json
      FROM content_revisions
      WHERE entity_type = 'place' AND entity_id = ? AND version_no = ?
    `)
    .get(params.placeId, params.targetVersionNo) as { version_no: number; snapshot_json: string } | undefined;

  if (!targetRev) {
    return { ok: false, status: 404, error: `نسخه شماره ${params.targetVersionNo} برای این مکان یافت نشد.` };
  }

  let snap: PlaceSnapshot;
  try {
    snap = JSON.parse(targetRev.snapshot_json) as PlaceSnapshot;
  } catch {
    return { ok: false, status: 500, error: 'داده نسخه ذخیره‌شده قابل بازیابی نیست.' };
  }

  const prevSnap = capturePlaceSnapshot(db, params.placeId);
  if (!prevSnap) {
    return { ok: false, status: 404, error: 'مکان مورد نظر یافت نشد.' };
  }

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE places
      SET title = ?, excerpt = ?, description = ?, address = ?, phone = ?,
          lat = ?, lng = ?, kind_id = ?, subkind_id = ?, organization_id = ?,
          cover_image = ?, editorial_notes = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      snap.title,
      snap.excerpt,
      snap.description,
      snap.address,
      snap.phone,
      snap.lat,
      snap.lng,
      snap.kind_id,
      snap.subkind_id,
      snap.organization_id,
      snap.cover_image,
      snap.editorial_notes || '',
      params.placeId
    );

    db.prepare(`
      UPDATE place_translations
      SET title = ?, excerpt = ?, description = ?, updated_at = datetime('now')
      WHERE place_id = ? AND locale = 'fa'
    `).run(snap.title, snap.excerpt, snap.description, params.placeId);

    if (snap.kind_id && snap.field_values) {
      db.prepare('DELETE FROM place_field_values WHERE place_id = ?').run(params.placeId);
      const valCheck = validatePlaceFieldValues(db, snap.kind_id, snap.field_values);
      if (valCheck.ok) {
        savePlaceFieldValues(db, params.placeId, valCheck.entries);
      }
    }

    const created = createPlaceRevision(db, {
      placeId: params.placeId,
      previousSnapshot: prevSnap,
      changeSummary: `بازگردانی به نسخه ${params.targetVersionNo}`,
      editorUserId: params.editorUserId,
      editorName: params.editorName,
    });
    return created.versionNo;
  });

  const newVersionNo = tx();
  return { ok: true, newVersionNo, restoredFromVersion: params.targetVersionNo };
}

export function recordPlaceVerification(
  db: Database.Database,
  params: {
    placeId: number;
    verifierUserId: number;
    verifierName: string;
    method: 'field_visit' | 'steward_confirm' | 'official_source' | 'phone_check';
    notes: string;
  }
): { verifiedAt: string; nextReviewDueAt: string } {
  const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const nextDue = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE places
      SET last_verified_at = ?, verified_by = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(nowUtc, params.verifierUserId, params.placeId);

    db.prepare(`
      INSERT INTO verification_logs (place_id, verified_by, verifier_name, verification_method, notes, next_review_due_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(params.placeId, params.verifierUserId, params.verifierName, params.method, params.notes, nextDue, nowUtc);
  });
  tx();

  return { verifiedAt: nowUtc, nextReviewDueAt: nextDue };
}

/**
 * Returns published knowledge places whose verification is missing or older than 12 months (> 365 days).
 */
export function listStaleKnowledgePlaces(db: Database.Database): Array<Record<string, unknown>> {
  return db
    .prepare(`
      SELECT p.id, p.uuid, p.slug, p.title, p.editorial_status, p.last_verified_at,
             pk.code AS kind_code, pk.title_fa AS kind_title_fa,
             u.name AS verified_by_name
      FROM places p
      LEFT JOIN place_kinds pk ON pk.id = p.kind_id
      LEFT JOIN users u ON u.id = p.verified_by
      WHERE p.content_layer = 'knowledge'
        AND p.editorial_status = 'published'
        AND (p.last_verified_at IS NULL OR p.last_verified_at < datetime('now', '-365 days'))
      ORDER BY COALESCE(p.last_verified_at, '1970-01-01') ASC
    `)
    .all() as Array<Record<string, unknown>>;
}

/**
 * Resolves a knowledge place for a public locale ('fa' | 'ar' | 'en').
 * Strictly uses ONLY 'published' translations; falls back to Persian ('fa') whenever translation is missing or unpublished.
 */
export function resolvePlaceLocalizedContent(
  db: Database.Database,
  place: { id: number; title: string; excerpt: string; description: string },
  requestedLocale: 'fa' | 'ar' | 'en'
): {
  localeUsed: 'fa' | 'ar' | 'en';
  fallbackToFa: boolean;
  title: string;
  excerpt: string;
  description: string;
  visiting_notes: string;
  seo_title: string;
  seo_description: string;
} {
  const row = db
    .prepare(`
      SELECT locale, title, excerpt, description, visiting_notes, seo_title, seo_description
      FROM place_translations
      WHERE place_id = ? AND locale = ? AND status = 'published'
      LIMIT 1
    `)
    .get(place.id, requestedLocale) as
    | {
        locale: 'fa' | 'ar' | 'en';
        title: string;
        excerpt: string;
        description: string;
        visiting_notes: string;
        seo_title: string;
        seo_description: string;
      }
    | undefined;

  if (row && row.title.trim().length > 0) {
    return {
      localeUsed: requestedLocale,
      fallbackToFa: false,
      title: row.title,
      excerpt: row.excerpt || place.excerpt,
      description: row.description || place.description,
      visiting_notes: row.visiting_notes || '',
      seo_title: row.seo_title || row.title,
      seo_description: row.seo_description || row.excerpt || place.excerpt,
    };
  }

  // Fallback to published 'fa' translation or base places table Persian fields
  const faRow =
    requestedLocale !== 'fa'
      ? (db
          .prepare(`
            SELECT title, excerpt, description, visiting_notes, seo_title, seo_description
            FROM place_translations
            WHERE place_id = ? AND locale = 'fa' AND status = 'published'
            LIMIT 1
          `)
          .get(place.id) as
          | {
              title: string;
              excerpt: string;
              description: string;
              visiting_notes: string;
              seo_title: string;
              seo_description: string;
            }
          | undefined)
      : undefined;

  return {
    localeUsed: 'fa',
    fallbackToFa: requestedLocale !== 'fa',
    title: faRow?.title || place.title,
    excerpt: faRow?.excerpt || place.excerpt,
    description: faRow?.description || place.description,
    visiting_notes: faRow?.visiting_notes || '',
    seo_title: faRow?.seo_title || place.title,
    seo_description: faRow?.seo_description || place.excerpt,
  };
}

/**
 * Seeds authentic Qom Knowledge Layer entities (Sources, Persons, Glossary/FAQ, and Knowledge Places with translations & verification) idempotently.
 */
export function seedKnowledgeLayerData(db: Database.Database): void {
  // 1. Seed credible reference sources
  const sourceCount = (db.prepare('SELECT COUNT(*) AS c FROM sources').get() as { c: number }).c;
  if (sourceCount === 0) {
    const insSrc = db.prepare(`
      INSERT OR IGNORE INTO sources
        (uuid, title_fa, author, publisher, publication_year, source_type, url, isbn_or_ref, reliability_level)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const seedSources = [
      [
        'تاریخ قم (ترجمه حسن بن علی قمی)',
        'حسن بن محمد قمی',
        'انتشارات توس',
        '۱۳۸۵',
        'book',
        '',
        'ISBN 978-964-315-120-1',
        'primary',
      ],
      [
        'درگاه رسمی آستان مقدس حضرت فاطمه معصومه (س)',
        'معاونت فرهنگی آستان مقدس',
        'آستان مقدس حضرت معصومه (س)',
        '۱۴۰۴',
        'official_site',
        'https://amfm.ir',
        'AMFM-OFFICIAL',
        'official',
      ],
      [
        'فهرست آثار ملی ایران — پرونده‌های ثبتی استان قم',
        'اداره کل میراث فرهنگی استان قم',
        'وزارت میراث فرهنگی، گردشگری و صنایع‌دستی',
        '۱۴۰۳',
        'archive',
        'https://qom.mcth.ir',
        'MCTH-QOM-REG',
        'official',
      ],
      [
        'پایش میدانی و راستی‌آزمایی تحریریه کجاقم',
        'تیم پژوهش میدانی کجاقم',
        'کجاقم',
        '۱۴۰۴',
        'field_visit',
        '',
        'KQ-FIELD-1404',
        'primary',
      ],
    ];
    for (const s of seedSources) {
      insSrc.run(crypto.randomUUID(), ...s);
    }
  }

  // 2. Seed authentic Qom historical & religious figures (persons)
  const personCount = (db.prepare('SELECT COUNT(*) AS c FROM persons').get() as { c: number }).c;
  if (personCount === 0) {
    const insPerson = db.prepare(`
      INSERT OR IGNORE INTO persons
        (uuid, slug, full_name_fa, full_name_ar, full_name_en, title_fa, era, birth_year, death_year, biography_fa, biography_ar, biography_en, is_published)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    const seedPersons = [
      [
        'hazrat-fatemeh-masoumeh',
        'حضرت فاطمه معصومه (س)',
        'السيدة فاطمة المعصومة (ع)',
        'Hazrat Fatemeh Masoumeh (SA)',
        'کریمهٔ اهل‌بیت',
        'سدهٔ دوم هجری قمری',
        '۱۷۳ ق',
        '۲۰۱ ق',
        'دختر گرامی امام موسی کاظم (ع) و خواهر امام رضا (ع) که هجرت ایشان به شهر قم، این شهر را به یکی از مهم‌ترین کانون‌های زیارتی و علمی جهان تشیع تبدیل کرد.',
        'كريمة أهل البيت وابنة الإمام موسى الكاظم (ع)، أصبحت مدينة قم بفضل مرقدها الشريف مركزاً للزيارة والعلم.',
        'Daughter of Imam Musa al-Kazim (AS) and sister of Imam Reza (AS), whose shrine transformed Qom into one of the foremost centers of pilgrimage and Islamic scholarship.',
      ],
      [
        'ostad-hassan-qomi',
        'استاد حسن قمی',
        'الأستاذ حسن القمي',
        'Master Hassan Qomi',
        'معمار برجسته دوره قاجار',
        'دورهٔ قاجار',
        'سدهٔ ۱۳ ق',
        'سدهٔ ۱۳ ق',
        'معمار برجستهٔ قمی و طراح سقف مقرنس و کاربندی باشکوه تیمچهٔ بزرگ بازار قم که یکی از شاهکارهای معماری سنتی ایران به شمار می‌رود.',
        'معماري بارز من العصر القاجاري ومصمم قبة ومقرنصات تيمجة سوق قم الكبير.',
        'Renowned Qajar-era master architect who designed the intricate muqarnas dome of the Grand Timcheh in Qom Historical Bazaar.',
      ],
      [
        'ayatollah-boroujerdi',
        'آیت‌الله العظمی سید حسین بروجردی',
        'آية الله العظمى السيد حسين البروجردي',
        'Grand Ayatollah Hossein Boroujerdi',
        'مرجع تقلید و بانی مسجد اعظم قم',
        'دورهٔ معاصر',
        '۱۲۵۴ ش',
        '۱۳۴۰ ش',
        'از برجسته‌ترین مراجع تقلید و سازمان‌دهندهٔ حوزه علمیه قم؛ بانی مسجد اعظم قم و از پیشگامان تقریب مذاهب اسلامی.',
        'من أبرز مراجع التقليد ومؤسس المسجد الأعظم في قم ورائد التطوير العلمي في الحوزة العلمية.',
        'Leading 20th-century Shia jurist and reformer of the Qom Seminary; founder of the Grand Azam Mosque adjacent to the Holy Shrine.',
      ],
    ];
    for (const p of seedPersons) {
      insPerson.run(crypto.randomUUID(), ...p);
    }
  }

  // 3. Seed Qom Glossary & Pilgrim FAQ
  const glossaryCount = (db.prepare('SELECT COUNT(*) AS c FROM glossary_terms').get() as { c: number }).c;
  if (glossaryCount === 0) {
    const insGloss = db.prepare(`
      INSERT OR IGNORE INTO glossary_terms
        (uuid, slug, term_fa, term_ar, term_en, definition_fa, definition_ar, definition_en, category, is_faq, is_published)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    const terms = [
      [
        'sahn',
        'صحن',
        'الصحن',
        'Sahn (Courtyard)',
        'حیاط بزرگ و روباز پیرامون حرم مطهر یا مسجد که محل اجتماع زائران، اقامه نماز جماعت و دسترسی به رواق‌ها و ایوان‌ها است؛ مانند صحن عتیق و صحن پیامبر اعظم.',
        'الفناء الواسع المفتوح المحيط بالمرقد الشريف أو المسجد، مثل الصحن العتيق.',
        'A grand open courtyard surrounding a shrine or mosque, serving as a gathering space and passageway to arcades (riwaqs).',
        'pilgrimage',
        0,
      ],
      [
        'timcheh',
        'تیمچه',
        'التيمجة',
        'Timcheh (Domed Arcade)',
        'فضای سرپوشیده و باشکوه در بازار سنتی ایران برای تجارت کالاهای نفیس مانند فرش؛ تیمچهٔ بزرگ بازار قم با کاربندی سقفی بی‌نظیر، از نمونه‌های شاخص معماری قاجاری است.',
        'فضاء تجاري مسقوف ومزخرف في الأسواق الإيرانية التاريخية لتجارة السجاد والسلع النفيسة.',
        'A covered, vaulted architectural hall within traditional Persian bazaars built for high-value trade such as silk carpets.',
        'architecture',
        0,
      ],
      [
        'pilgrimage-dress-code-faq',
        'آداب پوشش و ورود به حرم مطهر حضرت معصومه (س) چیست؟',
        'ما هي آداب اللباس والدخول إلى الحرم المطهر؟',
        'What is the dress code for visiting the Holy Shrine of Hazrat Masoumeh?',
        'برای بانوان پوشش کامل همراه با چادر الزامی است (چادر امانتی به‌صورت رایگان در ورودی‌های حرم ارائه می‌شود) و برای آقایان پوشش متناسب و غیرآستین‌کوتاه توصیه می‌شود. عکاسی تنها در صحن‌های روباز و با رعایت شأن زائران مجاز است.',
        'يُشترط للنساء ارتداء العباءة (تتوفر مجاناً عند المداخل) ويُراعى الهدوء والوقار داخل الأروقة.',
        'Modest attire is required; women wear a chador (available free of charge at shrine entrances). Photography is permitted respectfully in open courtyards only.',
        'pilgrimage',
        1,
      ],
      [
        'best-time-visit-qom-faq',
        'بهترین فصل و ساعت برای بازدید و زیارت در شهر قم چه زمانی است؟',
        'ما هو أفضل وقت لزيارة مدينة قم؟',
        'When is the best season and time of day to visit Qom?',
        'فصل‌های بهار (فروردین و اردیبهشت) و پاییز (مهر و آبان) بهترین آب‌وهوا را دارند. در تابستان، ساعات اولیهٔ صبح و پس از غروب آفتاب برای زیارت حرم مطهر، مسجد جمکران و گشت در بازار تاریخی ایده‌آل است.',
        'أفضل الفصول هي الربيع والخريف، وفي الصيف يُفضل الصباح الباكر أو المساء.',
        'Spring (April–May) and Autumn (October–November) offer the mildest weather. In summer, early mornings and evenings are ideal.',
        'local_life',
        1,
      ],
    ];
    for (const t of terms) {
      insGloss.run(crypto.randomUUID(), ...t);
    }
  }

  // 4. Link existing seeded landmarks/knowledge places with sources, persons, translations, verification & initial revision
  const knowledgePlaces = db
    .prepare(`
      SELECT p.id, p.slug, p.title, p.excerpt, p.description, pk.code AS kind_code
      FROM places p
      LEFT JOIN place_kinds pk ON pk.id = p.kind_id
      WHERE p.content_layer = 'knowledge'
    `)
    .all() as Array<{
    id: number;
    slug: string;
    title: string;
    excerpt: string;
    description: string;
    kind_code: string | null;
  }>;

  if (knowledgePlaces.length > 0) {
    const firstOrg = db.prepare(`SELECT id FROM organizations WHERE slug = 'astan-masoumeh'`).get() as { id: number } | undefined;
    const heritageOrg = db.prepare(`SELECT id FROM organizations WHERE slug = 'qom-mcth'`).get() as { id: number } | undefined;
    const amfmSrc = db.prepare(`SELECT id FROM sources WHERE isbn_or_ref = 'AMFM-OFFICIAL'`).get() as { id: number } | undefined;
    const mcthSrc = db.prepare(`SELECT id FROM sources WHERE isbn_or_ref = 'MCTH-QOM-REG'`).get() as { id: number } | undefined;
    const fieldSrc = db.prepare(`SELECT id FROM sources WHERE isbn_or_ref = 'KQ-FIELD-1404'`).get() as { id: number } | undefined;
    const masoumehPerson = db.prepare(`SELECT id FROM persons WHERE slug = 'hazrat-fatemeh-masoumeh'`).get() as { id: number } | undefined;
    const ostadPerson = db.prepare(`SELECT id FROM persons WHERE slug = 'ostad-hassan-qomi'`).get() as { id: number } | undefined;

    const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const nextDue = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);

    for (const kp of knowledgePlaces) {
      const hasTrans = (db.prepare('SELECT COUNT(*) AS c FROM place_translations WHERE place_id = ?').get(kp.id) as { c: number }).c;
      if (hasTrans === 0) {
        db.prepare(`
          INSERT OR IGNORE INTO place_translations (place_id, locale, title, excerpt, description, status, published_at)
          VALUES (?, 'fa', ?, ?, ?, 'published', ?)
        `).run(kp.id, kp.title, kp.excerpt, kp.description, nowUtc);
      }

      const hasSrc = (db.prepare('SELECT COUNT(*) AS c FROM place_sources WHERE place_id = ?').get(kp.id) as { c: number }).c;
      if (hasSrc === 0) {
        const srcId = kp.kind_code === 'religious' ? amfmSrc?.id || fieldSrc?.id : mcthSrc?.id || fieldSrc?.id;
        if (srcId) {
          db.prepare('INSERT OR IGNORE INTO place_sources (place_id, source_id, citation_note) VALUES (?, ?, ?)').run(
            kp.id,
            srcId,
            'منبع رسمی راستی‌آزمایی‌شده توسط تحریریه کجاقم'
          );
        }
      }

      // Bind default steward organization & initial verification if missing
      const orgId = kp.kind_code === 'religious' ? firstOrg?.id || null : heritageOrg?.id || null;
      db.prepare(`
        UPDATE places
        SET organization_id = COALESCE(organization_id, ?),
            last_verified_at = COALESCE(last_verified_at, ?)
        WHERE id = ?
      `).run(orgId, nowUtc, kp.id);

      const hasVer = (db.prepare('SELECT COUNT(*) AS c FROM verification_logs WHERE place_id = ?').get(kp.id) as { c: number }).c;
      if (hasVer === 0) {
        db.prepare(`
          INSERT INTO verification_logs (place_id, verifier_name, verification_method, notes, next_review_due_at, created_at)
          VALUES (?, 'تحریریه کجاقم', 'official_source', 'بازبینی و تطبیق اولیه با منابع معتبر شهر قم', ?, ?)
        `).run(kp.id, nextDue, nowUtc);
      }

      const hasRev = (db.prepare(`SELECT COUNT(*) AS c FROM content_revisions WHERE entity_type = 'place' AND entity_id = ?`).get(kp.id) as { c: number }).c;
      if (hasRev === 0) {
        createPlaceRevision(db, {
          placeId: kp.id,
          previousSnapshot: null,
          changeSummary: 'ثبت نسخه پایه در مرجع دانش کجاقم',
          editorName: 'تحریریه کجاقم',
        });
      }

      // Link famous Qom persons to matching places
      if (kp.title.includes('حرم') && masoumehPerson) {
        db.prepare(`INSERT OR IGNORE INTO place_persons (place_id, person_id, relation_role, note_fa) VALUES (?, ?, 'buried_here', 'مضجع شریف کریمه اهل‌بیت (س)')`).run(
          kp.id,
          masoumehPerson.id
        );
      }
      if (kp.title.includes('تیمچه') && ostadPerson) {
        db.prepare(`INSERT OR IGNORE INTO place_persons (place_id, person_id, relation_role, note_fa) VALUES (?, ?, 'architect', 'طراح و معمار سقف کاربندی و مقرنس تیمچه بزرگ')`).run(
          kp.id,
          ostadPerson.id
        );
      }
    }
  }
}
