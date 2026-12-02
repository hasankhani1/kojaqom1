import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const VERSION = '2.8.0';
const RELEASES_DIR = path.join(__dirname, 'public', 'releases');
const FONTS_DIR = path.join(__dirname, 'wordpress-release', 'kojaqom', 'assets', 'fonts');

const ALLOWED_DOWNLOADS = new Set([
  `kojaqom-wordpress-release-v${VERSION}.zip`,
  `kojaqom-theme-v${VERSION}.zip`,
  `kojaqom-core-v${VERSION}.zip`,
]);

function formatSize(filePath) {
  try {
    const bytes = fs.statSync(filePath).size;
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }
    return `${(bytes / 1024).toFixed(1)} KB`;
  } catch {
    return '—';
  }
}

function renderHtml() {
  const fullFile = `kojaqom-wordpress-release-v${VERSION}.zip`;
  const themeFile = `kojaqom-theme-v${VERSION}.zip`;
  const pluginFile = `kojaqom-core-v${VERSION}.zip`;

  const fullPath = path.join(RELEASES_DIR, fullFile);
  const themePath = path.join(RELEASES_DIR, themeFile);
  const pluginPath = path.join(RELEASES_DIR, pluginFile);

  const hasFull = fs.existsSync(fullPath);
  const hasTheme = fs.existsSync(themePath);
  const hasPlugin = fs.existsSync(pluginPath);

  const fullSize = formatSize(fullPath);
  const themeSize = formatSize(themePath);
  const pluginSize = formatSize(pluginPath);

  const actionHtml = (exists, href, label, isAlt) =>
    exists
      ? `<a class="btn${isAlt ? ' btn-alt' : ''}" href="${href}">${label}</a>`
      : `<span class="btn" style="background:#cbd5e1;color:#475569;cursor:default;">در حال ویرایش — هنوز زیپ نشده</span>`;

  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>کجاقم | مرکز انتشار و دانلود نسخه ۲.۸.۰ وردپرس (PHP)</title>
  <meta name="description" content="نسخه نهایی و تولیدی پوسته اختصاصی و افزونه هسته و CRM وردپرس کجاقم (v2.8.0)" />
  <style>
    @font-face { font-family: 'Vazirmatn'; font-weight: 400; font-display: swap; src: url('/fonts/vazirmatn-arabic-400-normal.woff2') format('woff2'); }
    @font-face { font-family: 'Vazirmatn'; font-weight: 700; font-display: swap; src: url('/fonts/vazirmatn-arabic-700-normal.woff2') format('woff2'); }
    @font-face { font-family: 'Vazirmatn'; font-weight: 900; font-display: swap; src: url('/fonts/vazirmatn-arabic-900-normal.woff2') format('woff2'); }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: 'Vazirmatn', Tahoma, sans-serif; background: #f8fafc; color: #0f172a; line-height: 1.8; }
    .wrap { width: min(1040px, 100% - 2rem); margin: 2.5rem auto; }
    .hero { background: linear-gradient(135deg, #0f172a, #0f766e); color: #fff; border-radius: 20px; padding: 2.25rem; margin-bottom: 1.5rem; }
    .hero h1 { margin: 0.4rem 0 0.5rem; font-size: clamp(1.5rem, 3vw, 2.2rem); font-weight: 900; }
    .hero p { margin: 0; color: #cbd5e1; max-width: 740px; }
    .badge { display: inline-block; padding: 0.2rem 0.7rem; border-radius: 8px; background: rgba(245, 158, 11, 0.2); color: #fde68a; font-size: 0.82rem; font-weight: 700; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1rem; margin-bottom: 1.5rem; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 1.35rem; display: flex; flex-direction: column; justify-content: space-between; gap: 0.85rem; }
    .card h2 { margin: 0; font-size: 1.08rem; font-weight: 800; }
    .muted { color: #64748b; font-size: 0.9rem; margin: 0; }
    .meta { font-size: 0.84rem; font-weight: 700; color: #0f766e; }
    .btn { display: inline-flex; align-items: center; justify-content: center; padding: 0.65rem 1.15rem; border-radius: 12px; font-weight: 700; text-decoration: none; background: #0f766e; color: #fff; font-size: 0.9rem; }
    .btn:hover { background: #115e59; }
    .btn-alt { background: #f59e0b; color: #0f172a; }
    .btn-alt:hover { background: #fbbf24; }
    .list { margin: 0; padding-right: 1.25rem; display: grid; gap: 0.45rem; font-size: 0.92rem; color: #334155; }
  </style>
</head>
<body>
  <main class="wrap">
    <section class="hero">
      <span class="badge">نسخه انتشار تولیدی v${VERSION} — PHP 8.1+ / WordPress 6.4+</span>
      <h1>مرکز انتشار پوسته و افزونه وردپرس کجاقم (KojaQom)</h1>
      <p>پروژه کامل PHP وردپرس شامل پوسته اختصاصی راست‌چین با فونت و نقشه ۱۰۰٪ محلی (Leaflet + نقشه آفلاین استان قم)، افزونه هسته و CRM (۱۳ جدول SQL)، تخفیف‌های زمان‌دار، تیک آبی/طلایی، درگاه‌های زرین‌پال و زیبال، پیامک ملی‌پیامک و کاوه‌نگار، مدیریت سطوح دسترسی و گزارش ممیزی امنیتی.</p>
    </section>

    <section class="grid">
      <article class="card">
        <div>
          <h2>بسته کامل انتشار (Master Release)</h2>
          <p class="muted">شامل هر دو فایل ZIP قابل نصب پوسته و افزونه به همراه راهنمای نصب فارسی (به‌شدت کم‌حجم و بدون تکرار).</p>
        </div>
        <div class="meta">حجم بسته: <span dir="ltr">${fullSize}</span></div>
        ${actionHtml(hasFull, `/releases/${fullFile}`, `دانلود بسته کامل v${VERSION}`, true)}
      </article>

      <article class="card">
        <div>
          <h2>پوسته اختصاصی وردپرس کجاقم</h2>
          <p class="muted">قالب RTL با فونت وزیرمتن، نقشه محلی Leaflet و موتور بومی آفلاین استان قم، کالکشن‌ها، جستجوی تب‌بندی‌شده و سازگاری کامل با Rank Math.</p>
        </div>
        <div class="meta">حجم فایل: <span dir="ltr">${themeSize}</span></div>
        ${actionHtml(hasTheme, `/releases/${themeFile}`, 'دانلود پوسته (kojaqom-theme)', false)}
      </article>

      <article class="card">
        <div>
          <h2>افزونه هسته، پرتال و CRM کجاقم</h2>
          <p class="muted">۱۳ جدول SQL، ۵ نقش، ۴۱ مسیر REST (شامل JWT Authentication)، ۱۴ شورت‌کد، ۴ نوع محتوا، درگاه زرین‌پال/زیبال (HMAC + ضدتکرار پلن)، پیامک OTP، تخفیف‌های زمان‌دار و کنترل وضعیت نمایشی.</p>
        </div>
        <div class="meta">حجم فایل: <span dir="ltr">${pluginSize}</span></div>
        ${actionHtml(hasPlugin, `/releases/${pluginFile}`, 'دانلود افزونه (kojaqom-core)', false)}
      </article>
    </section>

    <section class="card">
      <h2>بهبودهای کلیدی نسخه ۲.۸.۰ (یکپارچگی کامل، امنیت، UX و امکانات جدید)</h2>
      <ul class="list">
        <li>یکپارچگی وضعیت نمایشی و سئو: حذف خودکار کسب‌وکارهای مسدود و مخفی موقت از صفحه نخست، کالکشن‌ها، برندها، نقشه، آرشیوها، نقشه سایت و اعمال خودکار <code>noindex, nofollow</code> با سازگاری کامل Rank Math.</li>
        <li>سخت‌سازی امنیتی: محدودسازی نرخ ورود رمز عبور (قفل ۱۵ دقیقه‌ای پس از ۸ تلاش ناموفق)، جداسازی گزارش‌های مهمان از صندوق تیکت مالک، بستن دیدگاه و آمار در صفحات غیرفعال، تایید دومرحله‌ای موبایل با OTP، هدرهای امنیتی HTTP و پاکسازی خودکار Transientها در کرون روزانه.</li>
        <li>ثبت‌نام و حساب کاربری کامل: ثبت‌نام سریع کاربران عادی (مستقل از تنظیم وردپرس)، ویرایش نام نمایشی و تغییر رمز عبور، تایید یکتایی موبایل در کل سامانه و مشاهده آخرین تیکت‌ها در حساب کاربری.</li>
        <li>ارتقای پرتال و کشف مکان‌ها: ویرایش مستقیم تخفیف زمان‌دار، حذف تصویر شاخص با پاکسازی فایل یتیم، فیلترهای «دارای تخفیف فعال» و «تاییدشده (تیک آبی)» در کاوش حضوری و آنلاین، نشان «رو به اتمام» و جستجوی سراسری با تب نوع محتوا.</li>
        <li>بهینه‌سازی رابط کاربری و CRM: سربرگ خلوت‌تر با آیکون نشان‌شده‌ها، حذف تکرارهای صفحه جزئیات کسب‌وکار، پاکسازی فیلدهای منسوخ CMS و فیلترهای سریع وضعیت نمایشی در لیست مکان‌ها و CRM.</li>
      </ul>
    </section>
  </main>
</body>
</html>`;
}

const server = http.createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/' || urlPath === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(renderHtml());
    return;
  }

  if (urlPath.startsWith('/releases/')) {
    const fileName = path.basename(urlPath);
    if (!ALLOWED_DOWNLOADS.has(fileName)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const filePath = path.join(RELEASES_DIR, fileName);
    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Release archive not built yet.');
      return;
    }
    const stat = fs.statSync(filePath);
    res.writeHead(200, {
      'Content-Type': 'application/zip',
      'Content-Length': stat.size,
      'Content-Disposition': `attachment; filename="${fileName}"`,
    });
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  if (urlPath.startsWith('/fonts/')) {
    const fontName = path.basename(urlPath);
    if (!/^vazirmatn-arabic-(400|500|600|700|800|900)-normal\.woff2$/.test(fontName)) {
      res.writeHead(404);
      res.end();
      return;
    }
    const fontPath = path.join(FONTS_DIR, fontName);
    if (!fs.existsSync(fontPath)) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'font/woff2', 'Cache-Control': 'public, max-age=31536000' });
    fs.createReadStream(fontPath).pipe(res);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not Found');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`KojaQom v${VERSION} WordPress Release Center running at http://0.0.0.0:${PORT}`);
});
