import React, { useState } from 'react';
import JSZip from 'jszip';
import { WORDPRESS_FILES, WordPressTemplateFile } from '../../data/wordpressTemplates';
import { useApp } from '../../context/AppContext';
import {
  Code2,
  Copy,
  Check,
  Download,
  FolderOpen,
  FileCode2,
  ArrowRight,
  PackageCheck,
  Archive,
  ShieldCheck,
} from 'lucide-react';

export const WordPressPackageView: React.FC = () => {
  const { navigateToView } = useApp();
  const [selectedPackage, setSelectedPackage] = useState<'all' | 'theme' | 'plugin' | 'docs'>('all');
  const [activeFileId, setActiveFileId] = useState<string>(WORDPRESS_FILES[0]?.id || '');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportingType, setExportingType] = useState<string | null>(null);

  const themeFiles = WORDPRESS_FILES.filter((f) => f.package === 'theme');
  const pluginFiles = WORDPRESS_FILES.filter((f) => f.package === 'plugin');

  const visibleFiles = WORDPRESS_FILES.filter((f) =>
    selectedPackage === 'all' ? true : f.package === selectedPackage
  );

  const activeFile: WordPressTemplateFile | undefined =
    WORDPRESS_FILES.find((f) => f.id === activeFileId) || visibleFiles[0] || WORDPRESS_FILES[0];

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopy = () => {
    if (!activeFile) return;
    navigator.clipboard.writeText(activeFile.content);
    setCopiedId(activeFile.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDownloadSingle = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    triggerBlobDownload(blob, activeFile.title.split('/').pop() || 'file.php');
  };

  const handleDownloadZip = async (mode: 'theme' | 'plugin' | 'full') => {
    setExportingType(mode);
    try {
      const zip = new JSZip();
      if (mode === 'theme') {
        themeFiles.forEach((f) => zip.file(f.zipPath, f.content));
        const blob = await zip.generateAsync({ type: 'blob' });
        triggerBlobDownload(blob, 'kojaqom-theme-v1.0.0.zip');
      } else if (mode === 'plugin') {
        pluginFiles.forEach((f) => zip.file(f.zipPath, f.content));
        const blob = await zip.generateAsync({ type: 'blob' });
        triggerBlobDownload(blob, 'kojaqom-core-v1.0.0.zip');
      } else {
        WORDPRESS_FILES.forEach((f) => zip.file(f.path, f.content));
        const blob = await zip.generateAsync({ type: 'blob' });
        triggerBlobDownload(blob, 'kojaqom-wordpress-release-v1.0.0.zip');
      }
    } finally {
      setExportingType(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col text-right">
      {/* Header */}
      <header className="bg-slate-900 border-b border-slate-800 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-600 flex items-center justify-center text-white">
            <Code2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-white">
                بسته انتشار PHP و وردپرس کجاقم (Release v1.0.0)
              </h1>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-700/60 rounded-md">
                {WORDPRESS_FILES.length} فایل آماده نصب
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              خروجی مستقیم ZIP برای پوسته <code className="text-teal-300">kojaqom</code> ({themeFiles.length} فایل) و افزونه{' '}
              <code className="text-indigo-300">kojaqom-core</code> ({pluginFiles.length} فایل) — مطابق استاندارد WordPress 6.4+ / PHP 8.1+
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleDownloadZip('theme')}
            disabled={exportingType !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-teal-700 hover:bg-teal-600 disabled:opacity-60 text-white text-xs font-bold rounded-lg"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>{exportingType === 'theme' ? 'در حال فشرده‌سازی...' : 'دانلود ZIP پوسته'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleDownloadZip('plugin')}
            disabled={exportingType !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold rounded-lg"
          >
            <PackageCheck className="w-3.5 h-3.5" />
            <span>{exportingType === 'plugin' ? 'در حال فشرده‌سازی...' : 'دانلود ZIP افزونه'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleDownloadZip('full')}
            disabled={exportingType !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 text-xs font-extrabold rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exportingType === 'full' ? 'در حال آماده‌سازی...' : 'دانلود بسته کامل انتشار'}</span>
          </button>

          <button
            type="button"
            onClick={() => navigateToView('admin')}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg"
          >
            پنل مدیریت
          </button>
          <button
            type="button"
            onClick={() => navigateToView('home')}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-lg"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>سایت</span>
          </button>
        </div>
      </header>

      {/* Main Split */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Sidebar Tree */}
        <aside className="w-full lg:w-80 bg-slate-900/70 border-l border-slate-800 p-4 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800">
            {[
              { id: 'all', label: 'همه' },
              { id: 'theme', label: 'پوسته' },
              { id: 'plugin', label: 'افزونه' },
              { id: 'docs', label: 'راهنما' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedPackage(tab.id as 'all' | 'theme' | 'plugin' | 'docs')}
                className={`py-1.5 text-[11px] font-semibold rounded-md transition-colors ${
                  selectedPackage === tab.id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            {visibleFiles.map((file) => (
              <button
                key={file.id}
                type="button"
                onClick={() => setActiveFileId(file.id)}
                className={`w-full text-right p-2.5 rounded-lg border transition-colors flex items-start gap-2.5 ${
                  activeFile?.id === file.id
                    ? 'bg-indigo-950/60 border-indigo-500/60 text-white'
                    : 'bg-transparent border-transparent text-slate-300 hover:bg-slate-800/60'
                }`}
              >
                <FileCode2
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    file.package === 'theme'
                      ? 'text-teal-400'
                      : file.package === 'plugin'
                      ? 'text-indigo-400'
                      : 'text-amber-400'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-mono font-bold truncate" dir="ltr">
                    {file.title}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate mt-0.5" dir="ltr">
                    {file.path}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </aside>

        {/* Code Viewer */}
        <main className="flex-1 flex flex-col bg-slate-950 overflow-hidden">
          <div className="px-6 py-3 bg-slate-900/70 border-b border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px]">
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
              <div className="font-bold text-teal-400 mb-1">پوسته اختصاصی (Theme: kojaqom)</div>
              <p className="text-slate-400 leading-relaxed">
                لایه نمایش مستقل RTL با استایل‌شیت کامل، نقشه Leaflet خوشه‌ای، صفحه نخست ۱۰بخشی و تمام قالب‌های اکتشاف/تکی/تاکسونومی.
              </p>
            </div>
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
              <div className="font-bold text-indigo-400 mb-1">افزونه هسته (kojaqom-core)</div>
              <p className="text-slate-400 leading-relaxed">
                ساخت خودکار ۹ جدول SQL، ثبت ۳ CPT و ۳ تاکسونومی، ساخت خودکار برگه‌ها، ۵ شورت‌کد عمومی، نصب داده‌های نمونه و پنل CRM پیشخوان.
              </p>
            </div>
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
              <div className="font-bold text-amber-400 mb-1 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>سخت‌سازی امنیتی انتشار</span>
              </div>
              <p className="text-slate-400 leading-relaxed">
                Nonce روی تمام فرم‌ها، Prepared SQL (`$wpdb-&gt;prepare`)، `esc_html`/`esc_url` و تفکیک نقش ۸گانه از صاحب کسب‌وکار.
              </p>
            </div>
          </div>

          {activeFile && (
            <>
              <div className="px-6 py-4 bg-slate-900/40 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-mono text-indigo-300" dir="ltr">
                    <FolderOpen className="w-4 h-4" />
                    <span>{activeFile.path}</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{activeFile.description}</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg"
                  >
                    {copiedId === activeFile.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>کپی شد</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>کپی کد</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadSingle}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>دانلود همین فایل</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 p-6 overflow-auto">
                <pre className="font-mono text-xs text-emerald-300 leading-relaxed" dir="ltr">
                  {activeFile.content}
                </pre>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
};
