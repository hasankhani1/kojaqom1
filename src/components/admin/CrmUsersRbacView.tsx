import React from 'react';
import { useApp } from '../../context/AppContext';
import { CrmRole } from '../../types';
import {
  AppPermissionKey,
  CRM_ROLE_META,
  PERMISSION_LABELS,
  ROLE_PERMISSIONS,
} from '../../utils/geoAndSearch';
import { StatusBadge } from '../ui/Primitives';
import { Check, Lock, Shield, UserCheck } from 'lucide-react';

const ALL_ROLES = Object.keys(CRM_ROLE_META) as CrmRole[];
const ALL_PERMS = Object.keys(PERMISSION_LABELS) as AppPermissionKey[];

export const CrmUsersRbacView: React.FC = () => {
  const { activeCrmRole, setActiveCrmRole } = useApp();

  return (
    <div className="space-y-6">
      {/* Team Roles Cards */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Shield className="w-4 h-4 text-teal-700" />
            <span>نقش‌های سازمانی و سطح دسترسی تیم (۸ نقش RBAC)</span>
          </h3>
          <p className="text-slate-500 mt-0.5">
            در محیط پیش‌نمایش می‌توانید نقش کاربری فعال را جابه‌جا کنید و رفتار هر نقش را در منوها و مجوزها ببینید.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {ALL_ROLES.map((roleKey) => {
            const meta = CRM_ROLE_META[roleKey];
            const isActive = activeCrmRole === roleKey;
            return (
              <div
                key={roleKey}
                className={`rounded-2xl border p-4 flex flex-col justify-between space-y-3 ${
                  isActive ? 'border-teal-600 bg-teal-50/40' : 'border-slate-200 bg-slate-50/40'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${meta.badgeClass}`}>
                      {meta.label}
                    </span>
                    {isActive && <StatusBadge tone="teal">نقش فعال</StatusBadge>}
                  </div>
                  <div className="font-bold text-slate-900 pt-1">{meta.agentName}</div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">{meta.description}</p>
                </div>

                <button
                  type="button"
                  disabled={isActive}
                  onClick={() => setActiveCrmRole(roleKey)}
                  className={`w-full py-2 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 ${
                    isActive
                      ? 'bg-teal-700 text-white cursor-default'
                      : 'bg-white border border-slate-200 text-slate-700 hover:border-teal-600 hover:text-teal-700'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{isActive ? 'در حال شبیه‌سازی این نقش' : 'تغییر به این نقش'}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Granular Permission Matrix */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">ماتریس مجوزهای دسترسی (Permission Matrix)</h3>
          <p className="text-slate-500 mt-0.5">
            تفکیک دقیق ماژول‌های CRM، مدیریت محتوا و تنظیمات سیستم برای پیاده‌سازی در افزونه وردپرس (`kojaqom-core`)
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="p-3 min-w-[200px]">ماژول / قابلیت</th>
                {ALL_ROLES.map((r) => (
                  <th
                    key={r}
                    className={`p-2.5 text-center whitespace-nowrap ${
                      r === activeCrmRole ? 'bg-teal-50 text-teal-900 font-black' : ''
                    }`}
                  >
                    {CRM_ROLE_META[r].label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ALL_PERMS.map((perm) => (
                <tr key={perm} className="hover:bg-slate-50/70">
                  <td className="p-3 font-bold text-slate-800">{PERMISSION_LABELS[perm]}</td>
                  {ALL_ROLES.map((roleKey) => {
                    const allowed = ROLE_PERMISSIONS[roleKey][perm];
                    return (
                      <td
                        key={roleKey}
                        className={`p-2.5 text-center ${roleKey === activeCrmRole ? 'bg-teal-50/40' : ''}`}
                      >
                        {allowed ? (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-emerald-50 text-emerald-700">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        ) : (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-slate-100 text-slate-400">
                            <Lock className="w-3 h-3" />
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
