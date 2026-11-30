import React, { useEffect } from 'react';
import { ChevronLeft, X, AlertCircle, CheckCircle2, Info } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

export const Breadcrumb: React.FC<{ items: BreadcrumbItem[]; className?: string }> = ({
  items,
  className = '',
}) => (
  <nav
    aria-label="مسیر صفحه"
    className={`flex items-center flex-wrap gap-1.5 text-xs text-slate-500 ${className}`}
  >
    {items.map((item, idx) => {
      const isLast = idx === items.length - 1;
      return (
        <React.Fragment key={`${item.label}-${idx}`}>
          {idx > 0 && <ChevronLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
          {item.onClick && !isLast ? (
            <button
              type="button"
              onClick={item.onClick}
              className="hover:text-teal-700 font-medium transition-colors"
            >
              {item.label}
            </button>
          ) : (
            <span className={isLast ? 'text-slate-900 font-semibold' : ''}>{item.label}</span>
          )}
        </React.Fragment>
      );
    })}
  </nav>
);

export type BadgeTone = 'neutral' | 'teal' | 'amber' | 'sky' | 'emerald' | 'rose' | 'indigo' | 'slate';

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  teal: 'bg-teal-50 text-teal-800 border-teal-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  sky: 'bg-sky-50 text-sky-800 border-sky-200',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  rose: 'bg-rose-50 text-rose-800 border-rose-200',
  indigo: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  slate: 'bg-slate-900 text-white border-slate-900',
};

export const StatusBadge: React.FC<{
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}> = ({ children, tone = 'neutral', className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-[11px] font-bold leading-5 ${BADGE_TONES[tone]} ${className}`}
  >
    {children}
  </span>
);

export const StatCard: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  accent?: 'teal' | 'sky' | 'amber' | 'rose' | 'indigo' | 'emerald' | 'slate';
  onClick?: () => void;
}> = ({ label, value, hint, icon, accent = 'teal', onClick }) => {
  const accentMap: Record<string, string> = {
    teal: 'bg-teal-50 text-teal-700',
    sky: 'bg-sky-50 text-sky-700',
    amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-700',
    indigo: 'bg-indigo-50 text-indigo-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    slate: 'bg-slate-100 text-slate-700',
  };

  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`bg-white border border-slate-200 rounded-2xl p-4 text-right transition-all ${
        onClick ? 'hover:border-teal-300 hover:shadow-sm cursor-pointer w-full' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">{value}</p>
          {hint && <p className="text-[11px] text-slate-500 mt-1">{hint}</p>}
        </div>
        {icon && (
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${accentMap[accent]}`}>
            {icon}
          </div>
        )}
      </div>
    </Tag>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon, title, description, actionLabel, onAction }) => (
  <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 text-center">
    <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
      {icon}
    </div>
    <h3 className="text-base font-bold text-slate-900">{title}</h3>
    <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto mt-1.5 leading-relaxed">
      {description}
    </p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-4 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold transition-colors"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const Pagination: React.FC<{
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  totalItems?: number;
}> = ({ currentPage, totalPages, onPageChange, totalItems }) => {
  if (totalPages <= 1) return null;
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
      <div className="text-xs text-slate-500 tabular-nums">
        صفحه {currentPage.toLocaleString('fa-IR')} از {totalPages.toLocaleString('fa-IR')}
        {typeof totalItems === 'number' ? ` (${totalItems.toLocaleString('fa-IR')} مورد)` : ''}
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          قبلی
        </button>
        {pages.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange(p)}
            className={`w-8 h-8 rounded-lg text-xs font-bold tabular-nums transition-colors ${
              p === currentPage
                ? 'bg-teal-700 text-white'
                : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {p.toLocaleString('fa-IR')}
          </button>
        ))}
        <button
          type="button"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          بعدی
        </button>
      </div>
    </div>
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidthClass = 'max-w-lg', children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className={`bg-white border border-slate-200 rounded-2xl shadow-xl w-full ${maxWidthClass} max-h-[90vh] flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

export const Drawer: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  side?: 'right' | 'left';
  children: React.ReactNode;
}> = ({ open, onClose, title, side = 'right', children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex" onClick={onClose}>
      <div
        className={`bg-white w-full max-w-sm h-full shadow-2xl flex flex-col ${
          side === 'right' ? 'mr-auto' : 'ml-auto'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنل"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
}> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'تایید و ادامه',
  destructive = false,
}) => (
  <Modal open={open} onClose={onClose} title={title} maxWidthClass="max-w-md">
    <p className="text-sm text-slate-600 leading-relaxed">{description}</p>
    <div className="mt-5 flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={onClose}
        className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
      >
        انصراف
      </button>
      <button
        type="button"
        onClick={() => {
          onConfirm();
          onClose();
        }}
        className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition-colors ${
          destructive ? 'bg-rose-600 hover:bg-rose-700' : 'bg-teal-700 hover:bg-teal-800'
        }`}
      >
        {confirmLabel}
      </button>
    </div>
  </Modal>
);

export const ToastBanner: React.FC<{
  tone?: 'success' | 'warning' | 'info';
  message: string;
  onDismiss?: () => void;
}> = ({ tone = 'success', message, onDismiss }) => {
  const styles =
    tone === 'success'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
      : tone === 'warning'
      ? 'bg-amber-50 border-amber-200 text-amber-900'
      : 'bg-sky-50 border-sky-200 text-sky-900';

  const Icon = tone === 'success' ? CheckCircle2 : tone === 'warning' ? AlertCircle : Info;

  return (
    <div className={`border rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs font-semibold ${styles}`}>
      <div className="flex items-center gap-2">
        <Icon className="w-4 h-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="opacity-70 hover:opacity-100">
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

export interface BarChartDatum {
  label: string;
  value: number;
  hint?: string;
  colorClass?: string;
}

export const MiniBarChart: React.FC<{
  title: string;
  subtitle?: string;
  data: BarChartDatum[];
  formatValue?: (val: number) => string;
}> = ({ title, subtitle, data, formatValue = (v) => v.toLocaleString('fa-IR') }) => {
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
      <div className="mb-4">
        <h4 className="text-sm font-extrabold text-slate-900">{title}</h4>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      <div className="space-y-3">
        {data.map((item) => {
          const pct = Math.max(4, Math.round((item.value / maxVal) * 100));
          return (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 truncate">{item.label}</span>
                <span className="font-bold text-slate-900 tabular-nums shrink-0 mr-2">
                  {formatValue(item.value)}
                </span>
              </div>
              <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${item.colorClass || 'bg-teal-600'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              {item.hint && <p className="text-[11px] text-slate-400">{item.hint}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const StaticPageLayout: React.FC<{
  breadcrumbs: BreadcrumbItem[];
  title: string;
  subtitle?: string;
  badge?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}> = ({ breadcrumbs, title, subtitle, badge, maxWidthClass = 'max-w-5xl', children }) => (
  <div className="bg-slate-50/70 min-h-screen py-8 sm:py-10">
    <div className={`${maxWidthClass} mx-auto px-4 sm:px-6 lg:px-8 space-y-6`}>
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs">
        <Breadcrumb items={breadcrumbs} className="mb-4" />
        {badge && (
          <div className="mb-2">
            <StatusBadge tone="teal">{badge}</StatusBadge>
          </div>
        )}
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-slate-600 mt-2 leading-relaxed max-w-3xl">{subtitle}</p>}
      </div>
      {children}
    </div>
  </div>
);
