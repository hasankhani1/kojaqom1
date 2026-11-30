import React from 'react';
import { Store, PlusCircle, CheckCircle2 } from 'lucide-react';

interface PromotionalBannerProps {
  onOpenSubmitModal: () => void;
  title?: string;
  subtitle?: string;
}

export const PromotionalBanner: React.FC<PromotionalBannerProps> = ({
  onOpenSubmitModal,
  title,
  subtitle,
}) => {
  return (
    <section className="py-12 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-teal-900 to-slate-900 text-white p-8 sm:p-10 lg:p-12 border border-teal-800/40 shadow-sm">
          <div className="relative z-10 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-teal-300 mb-2">
              <Store className="w-4 h-4" />
              <span>ویژه اصناف، رستوران‌ها و فعالان گردشگری قم</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mb-4">
              {title || 'مجموعه یا کسب‌وکار خود را رایگان در «کجاقم» معرفی کنید'}
            </h2>

            <p className="text-sm text-slate-300 leading-relaxed mb-6">
              {subtitle ||
                'روزانه هزاران شهروند و مسافر برای یافتن بهترین خدمات و جاذبه‌های قم به کجاقم مراجعه می‌کنند. صفحه اختصاصی کسب‌وکار خود را بسازید تا ساعات کاری، لوکیشن، تصاویر و تخفیف‌های شما در دسترس عموم قرار گیرد.'}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-200 mb-8">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
                <span>نمایش رایگان در جستجوی موضوعی و محله‌ای</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
                <span>درج لینک شبکه‌های اجتماعی (ایتا، اینستاگرام)</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
                <span>پنل مدیریتی ویرایش اطلاعات و تصاویر</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
                <span>پاسخگویی به نظرات و امتیازدهی کاربران</span>
              </div>
            </div>

            <button
              onClick={onOpenSubmitModal}
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm rounded-xl transition-colors shadow-sm"
            >
              <PlusCircle className="w-4 h-4" />
              <span>ثبت رایگان مکان جدید</span>
            </button>
          </div>

          <div className="absolute -left-20 -bottom-20 w-80 h-80 rounded-full bg-teal-700/20 blur-3xl pointer-events-none" />
        </div>
      </div>
    </section>
  );
};
