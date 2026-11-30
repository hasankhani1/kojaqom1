import React, { useRef, useState } from 'react';
import { ImagePlus, Trash2, Upload, Star } from 'lucide-react';

export const CURATED_IMAGE_ASSETS: Array<{ label: string; url: string }> = [
  { label: 'کافه و رستوران سالاریه', url: '/src/assets/images/place_cafe_restaurant_1794248981879.jpg' },
  { label: 'تیمچه و بازار سنتی قم', url: '/src/assets/images/place_timcheh_bazaar_1794248980212.jpg' },
  { label: 'مجتمع تجاری و خرید مدرن', url: '/src/assets/images/place_shopping_mall_1794248982201.jpg' },
  { label: 'طبیعت و جاذبه کویری قم', url: '/src/assets/images/place_desert_attraction_1794248981691.jpg' },
  { label: 'نمای شهری و چشم‌انداز قم', url: '/src/assets/images/hero_qom_skyline_1794248980296.jpg' },
  { label: 'جشنواره و رویداد فرهنگی', url: '/src/assets/images/event_cultural_festival_1795948309558.jpg' },
  { label: 'رصد ستارگان و تور شبانه کویر', url: '/src/assets/images/event_astronomy_desert_1795948309892.jpg' },
];

export async function readAndCompressImage(file: File, maxWidth = 1200): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('خطا در خواندن فایل تصویر'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        try {
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const targetW = Math.round(img.width * scale);
          const targetH = Math.round(img.height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

interface ImagePickerControlProps {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
}

export const ImagePickerControl: React.FC<ImagePickerControlProps> = ({
  label,
  value,
  onChange,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [urlDraft, setUrlDraft] = useState('');
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const compressed = await readAndCompressImage(file);
      onChange(compressed);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleApplyUrl = () => {
    const clean = urlDraft.trim();
    if (!clean) return;
    onChange(clean);
    setUrlDraft('');
  };

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-slate-800">{label}</span>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>{uploading ? 'در حال پردازش...' : 'آپلود عکس از سیستم'}</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      <div className="flex flex-col sm:flex-row gap-3 items-start">
        <div className="w-full sm:w-32 h-24 rounded-lg overflow-hidden border border-slate-200 bg-white shrink-0">
          {value ? (
            <img src={value} alt={label} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-slate-400">
              بدون تصویر
            </div>
          )}
        </div>

        <div className="flex-1 w-full space-y-2">
          <select
            value={CURATED_IMAGE_ASSETS.some((a) => a.url === value) ? value : ''}
            onChange={(e) => {
              if (e.target.value) onChange(e.target.value);
            }}
            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="">انتخاب از آرشیو تصاویر آماده...</option>
            {CURATED_IMAGE_ASSETS.map((asset) => (
              <option key={asset.url} value={asset.url}>
                {asset.label}
              </option>
            ))}
          </select>

          <div className="flex gap-1.5">
            <input
              type="url"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="یا لینک مستقیم تصویر (https://...) را وارد کنید"
              dir="ltr"
              className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-left"
            />
            <button
              type="button"
              onClick={handleApplyUrl}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-lg shrink-0"
            >
              اعمال لینک
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface GalleryManagerControlProps {
  featuredImage: string;
  gallery: string[];
  onChangeFeatured: (url: string) => void;
  onChangeGallery: (nextGallery: string[]) => void;
}

export const GalleryManagerControl: React.FC<GalleryManagerControlProps> = ({
  featuredImage,
  gallery,
  onChangeFeatured,
  onChangeGallery,
}) => {
  const multiFileRef = useRef<HTMLInputElement | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [uploading, setUploading] = useState(false);

  const addImages = (urls: string[]) => {
    const cleaned = urls.map((u) => u.trim()).filter(Boolean);
    if (cleaned.length === 0) return;
    const merged = Array.from(new Set([...gallery, ...cleaned]));
    onChangeGallery(merged);
  };

  const handleMultiFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const encoded = await Promise.all(files.map((f) => readAndCompressImage(f)));
      addImages(encoded);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleRemove = (idx: number) => {
    const removedUrl = gallery[idx];
    const next = gallery.filter((_, i) => i !== idx);
    onChangeGallery(next);
    if (removedUrl === featuredImage && next.length > 0) {
      onChangeFeatured(next[0]);
    }
  };

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-bold text-slate-800 flex items-center gap-1.5">
          <ImagePlus className="w-4 h-4 text-teal-700" />
          <span>گالری تصاویر مکان ({gallery.length} عکس)</span>
        </div>
        <button
          type="button"
          onClick={() => multiFileRef.current?.click()}
          disabled={uploading}
          className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>{uploading ? 'در حال آپلود...' : 'افزودن عکس به گالری'}</span>
        </button>
        <input
          ref={multiFileRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleMultiFileChange}
          className="hidden"
        />
      </div>

      {gallery.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {gallery.map((imgUrl, idx) => {
            const isMain = imgUrl === featuredImage;
            return (
              <div
                key={`${idx}-${imgUrl.slice(0, 24)}`}
                className={`relative rounded-lg overflow-hidden border bg-white ${
                  isMain ? 'border-teal-600 ring-2 ring-teal-600/30' : 'border-slate-200'
                }`}
              >
                <div className="h-20 bg-slate-100">
                  <img src={imgUrl} alt="" className="w-full h-full object-cover" />
                </div>
                <div className="p-1.5 flex items-center justify-between gap-1 bg-white">
                  <button
                    type="button"
                    onClick={() => onChangeFeatured(imgUrl)}
                    className={`text-[10px] font-bold inline-flex items-center gap-0.5 ${
                      isMain ? 'text-teal-700' : 'text-slate-500 hover:text-teal-700'
                    }`}
                  >
                    <Star className={`w-3 h-3 ${isMain ? 'fill-teal-600 text-teal-600' : ''}`} />
                    <span>{isMain ? 'تصویر اصلی' : 'اصلی شود'}</span>
                  </button>
                  {gallery.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemove(idx)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded"
                      title="حذف تصویر"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <select
          value=""
          onChange={(e) => {
            if (e.target.value) addImages([e.target.value]);
          }}
          className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-700"
        >
          <option value="">افزودن از تصاویر آماده به گالری...</option>
          {CURATED_IMAGE_ASSETS.map((preset) => (
            <option key={preset.url} value={preset.url}>
              {preset.label}
            </option>
          ))}
        </select>
        <div className="flex flex-1 min-w-[200px] gap-1.5">
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="افزودن لینک تصویر جدید به گالری (https://...)"
            dir="ltr"
            className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-left"
          />
          <button
            type="button"
            onClick={() => {
              addImages([urlInput]);
              setUrlInput('');
            }}
            className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg"
          >
            افزودن
          </button>
        </div>
      </div>
    </div>
  );
};
