import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { BusinessOwner, Place } from '../../types';
import {
  CRM_STAGE_META,
  calcProfileCompleteness,
  isPromotionExpired,
} from '../../utils/geoAndSearch';
import { MiniBarChart, StatCard, StatusBadge } from '../ui/Primitives';
import {
  AlertTriangle,
  BarChart3,
  Bookmark,
  Building2,
  Clock,
  Eye,
  FileEdit,
  Image as ImageIcon,
  Lock,
  MapPin,
  Megaphone,
  Navigation,
  Phone,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';

interface PortalSectionProps {
  owner: BusinessOwner;
  ownerPlaces: Place[];
  onRequestContentEdit: (place?: Place, customSubject?: string) => void;
  onBuyAdForPlace: (place: Place) => void;
  onShowNotice: (msg: string) => void;
}

export const PortalOverviewSection: React.FC<PortalSectionProps> = ({
  owner,
  ownerPlaces,
  onRequestContentEdit,
  onBuyAdForPlace,
}) => {
  const { submissions, portalNotifications, navigateToPlace } = useApp();

  const totalViews = ownerPlaces.reduce((s, p) => s + (p.viewsCount || 0), 0);
  const totalPhoneClicks = ownerPlaces.reduce((s, p) => s + (p.leadStats?.phoneClicks || 0), 0);
  const totalMapClicks = ownerPlaces.reduce((s, p) => s + (p.leadStats?.mapClicks || 0), 0);
  const totalSocialClicks = ownerPlaces.reduce((s, p) => s + (p.leadStats?.socialClicks || 0), 0);
  const totalBookmarks = ownerPlaces.reduce((s, p) => s + (p.leadStats?.bookmarks || 0), 0);

  const ownerSubmissions = submissions.filter((s) => s.ownerId === owner.id);
  const unreadNotifs = portalNotifications.filter((n) => n.ownerId === owner.id && !n.read);

  return (
    <div className="space-y-6">
      {/* Read-Only Governance Policy Banner */}
      <div className="p-4 rounded-2xl bg-slate-900 text-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-bold text-white">
              متن و مشخصات عمومی کسب‌وکار در حالت فقط‌خواندنی (Read-Only) هستند
            </div>
            <p className="text-slate-300">
              برای حفظ کیفیت و صحت اطلاعات شهری، تغییر متن معرفی، ساعات کاری یا آدرس مستقیم توسط مالک امکان‌پذیر نیست و پس از ارسال تیکت به سردبیر اعمال می‌شود.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onRequestContentEdit(ownerPlaces[0])}
          className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl shrink-0 whitespace-nowrap"
        >
          ارسال تیکت درخواست اصلاح به سردبیر
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <StatCard label="کل بازدید صفحات" value={totalViews} icon={<Eye className="w-4 h-4" />} accent="slate" />
        <StatCard label="کلیک شماره تماس" value={totalPhoneClicks} icon={<Phone className="w-4 h-4" />} accent="emerald" />
        <StatCard label="کلیک مسیریابی" value={totalMapClicks} icon={<Navigation className="w-4 h-4" />} accent="teal" />
        <StatCard label="شبکه اجتماعی" value={totalSocialClicks} icon={<Share2 className="w-4 h-4" />} accent="indigo" />
        <StatCard label="ذخیره علاقه‌مندی" value={totalBookmarks} icon={<Bookmark className="w-4 h-4" />} accent="amber" />
      </div>

      {unreadNotifs.length > 0 && (
        <div className="bg-sky-50/80 border border-sky-200 rounded-2xl p-4 space-y-2 text-xs">
          <div className="font-bold text-sky-900">اعلان‌های خوانده‌نشده ({unreadNotifs.length}):</div>
          {unreadNotifs.slice(0, 2).map((n) => (
            <div key={n.id} className="text-sky-800">
              • <strong>{n.title}:</strong> {n.body}
            </div>
          ))}
        </div>
      )}

      {/* Connected Businesses Summary */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-black text-slate-900">
            صفحات کسب‌وکار متصل به پنل شما ({ownerPlaces.length})
          </h2>
          <span className="text-[11px] text-slate-500">
            ایجاد و اتصال صفحه جدید به پنل فقط توسط ادمین اصلی انجام می‌شود
          </span>
        </div>

        {ownerPlaces.length > 0 ? (
          <div className="space-y-4">
            {ownerPlaces.map((place) => {
              const completeness = calcProfileCompleteness(place);
              const expired = isPromotionExpired(place);
              return (
                <div
                  key={place.id}
                  className="p-4 sm:p-5 rounded-xl border border-slate-200 space-y-4 bg-slate-50/40"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-black text-slate-900">{place.title}</h3>
                        <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {place.neighborhood}
                        </span>
                        {place.isPromoted && !expired && (
                          <StatusBadge tone="amber">جایگاه تبلیغاتی فعال</StatusBadge>
                        )}
                        {expired && (
                          <StatusBadge tone="rose">
                            <AlertTriangle className="w-3 h-3" /> انقضای تبلیغ
                          </StatusBadge>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        بازدید: {place.viewsCount} · تماس: {place.leadStats?.phoneClicks || 0} · مسیریابی:{' '}
                        {place.leadStats?.mapClicks || 0}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigateToPlace(place.id)}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-teal-700 bg-white border border-slate-200 rounded-lg inline-flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>مشاهده صفحه عمومی</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onBuyAdForPlace(place)}
                        className="px-3 py-1.5 text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg inline-flex items-center gap-1.5"
                      >
                        <Megaphone className="w-3.5 h-3.5" />
                        <span>{expired ? 'تمدید تبلیغ' : 'خرید جایگاه تبلیغاتی'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestContentEdit(place)}
                        className="px-3 py-1.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg inline-flex items-center gap-1.5"
                      >
                        <FileEdit className="w-3.5 h-3.5" />
                        <span>درخواست اصلاح متن</span>
                      </button>
                    </div>
                  </div>

                  {/* Read-Only Public Copy */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 rounded-xl bg-white border border-slate-200/80 text-xs">
                    <div className="md:col-span-2 space-y-1">
                      <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                        <Lock className="w-3 h-3 text-slate-400" />
                        <span>متن منتشرشده روی صفحه عمومی (غیرقابل ویرایش مستقیم توسط مالک):</span>
                      </div>
                      <p className="text-slate-700 leading-relaxed">{place.excerpt}</p>
                      <p className="text-[11px] text-slate-500 line-clamp-2">{place.description}</p>
                    </div>
                    <div className="space-y-1.5 border-t md:border-t-0 md:border-r border-slate-100 pt-2 md:pt-0 md:pr-3">
                      <div className="text-[11px] text-slate-500">
                        <strong className="text-slate-700">نشانی:</strong> {place.address}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        <strong className="text-slate-700">تلفن:</strong>{' '}
                        <span dir="ltr" className="tabular-nums">
                          {place.phone || 'ثبت نشده'}
                        </span>
                      </div>
                      <div className="pt-1">
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="text-slate-600 font-semibold">تکمیل پروفایل:</span>
                          <span className="font-black tabular-nums text-teal-700">{completeness.score}٪</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div className="h-full bg-teal-600" style={{ width: `${completeness.score}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-600">
            هنوز کسب‌وکاری توسط ادمین اصلی به این پنل متصل نشده است.
          </div>
        )}
      </section>

      {ownerSubmissions.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3 text-xs">
          <h2 className="text-base font-bold text-slate-900">وضعیت پرونده‌های در جریان CRM</h2>
          {ownerSubmissions.map((sub) => (
            <div
              key={sub.id}
              className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-slate-900">{sub.businessName}</div>
                <div className="text-slate-500 mt-0.5">
                  کارشناس: {sub.assignedTo} · {sub.submissionDate}
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg border font-semibold ${
                  CRM_STAGE_META[sub.crmStage].colorClass
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{CRM_STAGE_META[sub.crmStage].label}</span>
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
};

export const PortalBranchesSection: React.FC<{
  owner: BusinessOwner;
  ownerPlaces: Place[];
  onShowNotice: (msg: string) => void;
}> = ({ owner, ownerPlaces, onShowNotice }) => {
  const { branches, neighborhoods, addBranch, deleteBranch, navigateToPlace } = useApp();
  const ownerBranches = branches.filter((b) => b.ownerId === owner.id);

  const [title, setTitle] = useState('');
  const [managerName, setManagerName] = useState(owner.name);
  const [phone, setPhone] = useState(owner.phone);
  const [neighborhoodId, setNeighborhoodId] = useState(neighborhoods[0]?.id || 'salariyeh');
  const [address, setAddress] = useState('');
  const [hours, setHours] = useState('۰۹:۰۰ تا ۲۲:۳۰');

  const handleAddBranch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !address.trim()) return;
    addBranch({
      ownerId: owner.id,
      title: title.trim(),
      managerName: managerName.trim() || owner.name,
      phone: phone.trim(),
      neighborhoodId,
      neighborhood: '',
      address: address.trim(),
      workingHoursLabel: hours.trim(),
      status: 'pending_review',
    });
    setTitle('');
    setAddress('');
    onShowNotice('شعبه جدید ثبت شد و جهت تایید نهایی به تیم CRM ارسال گردید.');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleAddBranch}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-3.5 text-xs"
        >
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-teal-700" />
            <span>افزودن شعبه جدید برند</span>
          </h2>
          <p className="text-slate-500">
            شعب جدید پس از بررسی توسط کارشناسان کجاقم روی صفحه برند و نقشه شهر منتشر می‌شوند.
          </p>
          <input
            type="text"
            required
            placeholder="نام شعبه (مثال: شعبه بلوار امین)..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="نام مسئول شعبه"
              value={managerName}
              onChange={(e) => setManagerName(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            />
            <input
              type="tel"
              dir="ltr"
              placeholder="025..."
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-left tabular-nums"
            />
          </div>
          <select
            value={neighborhoodId}
            onChange={(e) => setNeighborhoodId(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          >
            {neighborhoods.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="نشانی دقیق شعبه..."
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          />
          <input
            type="text"
            placeholder="ساعات کاری..."
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          />
          <button
            type="submit"
            className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>ثبت شعبه برای بررسی</span>
          </button>
        </form>

        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
            <h3 className="text-sm font-black text-slate-900">فهرست شعب ثبت‌شده ({ownerBranches.length})</h3>
            {ownerBranches.map((br) => (
              <div
                key={br.id}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">{br.title}</span>
                    {br.isPrimary && <StatusBadge tone="teal">شعبه مرکزی</StatusBadge>}
                    <StatusBadge tone={br.status === 'active' ? 'emerald' : 'amber'}>
                      {br.status === 'active' ? 'فعال در سایت' : 'در انتظار تایید'}
                    </StatusBadge>
                  </div>
                  <div className="text-slate-600">
                    {br.neighborhood} · {br.address}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    مسئول: {br.managerName} · تلفن: <span dir="ltr">{br.phone}</span> · ساعات: {br.workingHoursLabel}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {br.placeId && (
                    <button
                      type="button"
                      onClick={() => navigateToPlace(br.placeId!)}
                      className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-semibold text-teal-700"
                    >
                      مشاهده صفحه
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      deleteBranch(br.id);
                      onShowNotice('شعبه از فهرست حذف شد.');
                    }}
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
            {ownerBranches.length === 0 && (
              <p className="text-slate-500">هنوز شعبه‌ای جداگانه برای این برند ثبت نشده است.</p>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2 text-xs">
            <h3 className="text-sm font-black text-slate-900">صفحات عمومی متصل ({ownerPlaces.length})</h3>
            {ownerPlaces.map((pl) => (
              <div key={pl.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="font-bold text-slate-800">{pl.title} ({pl.neighborhood})</span>
                <button
                  type="button"
                  onClick={() => navigateToPlace(pl.id)}
                  className="text-teal-700 font-bold"
                >
                  مشاهده صفحه
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export const PortalGalleryAndInfoSection: React.FC<{
  ownerPlaces: Place[];
  onRequestContentEdit: (place?: Place, customSubject?: string) => void;
}> = ({ ownerPlaces, onRequestContentEdit }) => (
  <div className="space-y-5">
    <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <Lock className="w-4 h-4 text-amber-700 shrink-0" />
        <span>
          متن معرفی، نشانی و گالری رسمی صفحات توسط تحریریه کجاقم کنترل می‌شود. برای تغییر متن یا افزودن تصاویر جدید درخواست تیکتی ثبت کنید.
        </span>
      </div>
      <button
        type="button"
        onClick={() => onRequestContentEdit(ownerPlaces[0], 'درخواست به‌روزرسانی تصاویر گالری و معرفی کسب‌وکار')}
        className="px-3.5 py-2 bg-slate-900 text-white font-bold rounded-xl"
      >
        درخواست افزودن عکس / اصلاح متن
      </button>
    </div>

    {ownerPlaces.map((place) => (
      <div key={place.id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-black text-slate-900">{place.title}</h3>
            <p className="text-slate-500">{place.address}</p>
          </div>
          <button
            type="button"
            onClick={() => onRequestContentEdit(place, `درخواست اصلاح اطلاعات و گالری «${place.title}»`)}
            className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl inline-flex items-center gap-1.5"
          >
            <FileEdit className="w-3.5 h-3.5" />
            <span>ارسال تیکت اصلاح این صفحه</span>
          </button>
        </div>

        <div className="space-y-2">
          <div className="font-bold text-slate-800 flex items-center gap-1.5">
            <ImageIcon className="w-4 h-4 text-teal-700" />
            <span>گالری فعلی منتشرشده ({place.gallery.length} تصویر):</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {place.gallery.map((img, i) => (
              <div key={i} className="aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <img src={img} alt={`${place.title} - ${i + 1}`} className="w-full h-full object-cover" />
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
          <div className="font-bold text-slate-700">متن کامل معرفی (فقط خواندنی):</div>
          <p className="text-slate-600 leading-relaxed">{place.description}</p>
        </div>
      </div>
    ))}
  </div>
);

export const PortalAnalyticsSection: React.FC<{ ownerPlaces: Place[] }> = ({ ownerPlaces }) => {
  const totalViews = ownerPlaces.reduce((s, p) => s + (p.viewsCount || 0), 0);
  const totalPhone = ownerPlaces.reduce((s, p) => s + (p.leadStats?.phoneClicks || 0), 0);
  const totalMap = ownerPlaces.reduce((s, p) => s + (p.leadStats?.mapClicks || 0), 0);
  const totalSocial = ownerPlaces.reduce((s, p) => s + (p.leadStats?.socialClicks || 0), 0);
  const totalBookmarks = ownerPlaces.reduce((s, p) => s + (p.leadStats?.bookmarks || 0), 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <MiniBarChart
          title="توزیع تعاملات و سرنخ‌های دریافتی"
          subtitle="داده‌های تعاملی ثبت‌شده در صفحات کسب‌وکارهای شما"
          data={[
            { label: 'بازدید صفحه', value: totalViews, colorClass: 'bg-slate-700' },
            { label: 'کلیک روی شماره تماس', value: totalPhone, colorClass: 'bg-emerald-600' },
            { label: 'درخواست مسیریابی نقشه', value: totalMap, colorClass: 'bg-teal-600' },
            { label: 'کلیک شبکه‌های اجتماعی', value: totalSocial, colorClass: 'bg-indigo-600' },
            { label: 'ذخیره در نشان‌شده‌ها', value: totalBookmarks, colorClass: 'bg-amber-500' },
          ]}
        />

        <MiniBarChart
          title="مقایسه سرنخ تماس و نقشه بین کسب‌وکارهای متصل"
          subtitle="عملکرد هر صفحه در تبدیل بازدیدکننده به تماس یا مراجعه"
          data={ownerPlaces.map((p) => ({
            label: p.title,
            value: (p.leadStats?.phoneClicks || 0) + (p.leadStats?.mapClicks || 0),
            hint: `${p.viewsCount} بازدید صفحه`,
            colorClass: 'bg-teal-700',
          }))}
          formatValue={(v) => `${v.toLocaleString('fa-IR')} سرنخ`}
        />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 text-xs text-slate-600 flex items-center gap-2">
        <BarChart3 className="w-4 h-4 text-teal-700 shrink-0" />
        <span>
          نکته پیش‌نمایش: آمار بازدید و کلیک‌ها به صورت آنی با تعامل کاربران در این نشست به‌روزرسانی می‌شوند.
        </span>
      </div>
    </div>
  );
};
