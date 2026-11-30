import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { CommunicationType } from '../../types';
import { COMM_TYPE_META, CRM_ROLE_META } from '../../utils/geoAndSearch';
import { EmptyState, StatusBadge, ToastBanner } from '../ui/Primitives';
import {
  Mail,
  MessageSquareText,
  PhoneCall,
  Send,
  Trash2,
  UserPlus,
  CheckCircle2,
} from 'lucide-react';

export const CrmCommsView: React.FC = () => {
  const {
    crmCommunications,
    addCrmCommunication,
    contactMessages,
    markContactMessageRead,
    deleteContactMessage,
    convertMessageToLead,
    owners,
    submissions,
    activeCrmRole,
  } = useApp();

  const isViewer = activeCrmRole === 'viewer';
  const [sectionTab, setSectionTab] = useState<'logs' | 'inbox'>('logs');
  const [typeFilter, setTypeFilter] = useState<'all' | CommunicationType>('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'inbound' | 'outbound'>('all');
  const [notice, setNotice] = useState('');

  // Form state
  const [commType, setCommType] = useState<CommunicationType>('call');
  const [direction, setDirection] = useState<'inbound' | 'outbound'>('outbound');
  const [targetKey, setTargetKey] = useState<string>(
    owners[0] ? `owner:${owners[0].id}` : submissions[0] ? `submission:${submissions[0].id}` : ''
  );
  const [subject, setSubject] = useState('');
  const [summary, setSummary] = useState('');

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 4000);
  };

  const handleLogCommunication = (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewer || !subject.trim() || !summary.trim()) return;
    const [rawType, rawId] = targetKey.split(':');
    const isOwner = rawType === 'owner';
    const targetOwner = isOwner ? owners.find((o) => o.id === rawId) : undefined;
    const targetSub = !isOwner ? submissions.find((s) => s.id === rawId) : undefined;

    addCrmCommunication({
      type: commType,
      targetType: isOwner ? 'owner' : 'submission',
      targetId: rawId || 'general',
      targetName: targetOwner?.brandName || targetOwner?.name || targetSub?.businessName || 'مخاطب عمومی',
      contactInfo: targetOwner?.phone || targetSub?.phone || '—',
      subject: subject.trim(),
      summary: summary.trim(),
      agentName: CRM_ROLE_META[activeCrmRole].agentName,
      direction,
    });
    setSubject('');
    setSummary('');
    showToast('سابقه تماس/ارتباط در تایم‌لاین CRM ثبت شد.');
  };

  const filteredLogs = crmCommunications.filter((c) => {
    if (typeFilter !== 'all' && c.type !== typeFilter) return false;
    if (directionFilter !== 'all' && c.direction !== directionFilter) return false;
    return true;
  });

  const unreadCount = contactMessages.filter((m) => !m.read).length;

  return (
    <div className="space-y-5">
      {notice && <ToastBanner message={notice} onDismiss={() => setNotice('')} />}

      {/* Switcher */}
      <div className="bg-white border border-slate-200 rounded-2xl p-2 flex flex-wrap gap-2 text-xs">
        <button
          type="button"
          onClick={() => setSectionTab('logs')}
          className={`px-4 py-2 rounded-xl font-bold inline-flex items-center gap-2 ${
            sectionTab === 'logs' ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <PhoneCall className="w-4 h-4" />
          <span>دفتر ارتباطات، تماس‌ها و یادداشت‌ها ({crmCommunications.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSectionTab('inbox')}
          className={`px-4 py-2 rounded-xl font-bold inline-flex items-center gap-2 ${
            sectionTab === 'inbox' ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Mail className="w-4 h-4" />
          <span>
            صندوق پیام‌های وب‌سایت ({contactMessages.length}
            {unreadCount > 0 ? ` · ${unreadCount} خوانده‌نشده` : ''})
          </span>
        </button>
      </div>

      {sectionTab === 'logs' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Logger Form */}
          {!isViewer && (
            <form
              onSubmit={handleLogCommunication}
              className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs"
            >
              <h3 className="text-sm font-extrabold text-slate-900">ثبت ارتباط جدید با مشتری یا سرنخ</h3>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={commType}
                  onChange={(e) => setCommType(e.target.value as CommunicationType)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  {(Object.keys(COMM_TYPE_META) as CommunicationType[]).map((k) => (
                    <option key={k} value={k}>
                      {COMM_TYPE_META[k].label}
                    </option>
                  ))}
                </select>
                <select
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as 'inbound' | 'outbound')}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="outbound">خروجی (تماس ما)</option>
                  <option value="inbound">ورودی (تماس مشتری)</option>
                </select>
              </div>

              <select
                value={targetKey}
                onChange={(e) => setTargetKey(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
              >
                <optgroup label="مشتریان و صاحبان کسب‌وکار">
                  {owners.map((o) => (
                    <option key={o.id} value={`owner:${o.id}`}>
                      {o.brandName || o.name} ({o.phone})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="سرنخ‌های پایپ‌لاین">
                  {submissions.map((s) => (
                    <option key={s.id} value={`submission:${s.id}`}>
                      {s.businessName} ({s.ownerName})
                    </option>
                  ))}
                </optgroup>
              </select>

              <input
                type="text"
                required
                placeholder="موضوع ارتباط..."
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              />

              <textarea
                rows={4}
                required
                placeholder="شرح دقیق مکالمه، تصمیمات و نتیجه پیگیری..."
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              />

              <button
                type="submit"
                className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl inline-flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>ثبت در دفتر ارتباطات</span>
              </button>
            </form>
          )}

          {/* Communications Feed */}
          <div className={`${isViewer ? 'lg:col-span-12' : 'lg:col-span-8'} space-y-3`}>
            <div className="bg-white border border-slate-200 rounded-2xl p-3 flex flex-wrap gap-2 text-xs">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | CommunicationType)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
              >
                <option value="all">همه انواع ارتباط</option>
                {(Object.keys(COMM_TYPE_META) as CommunicationType[]).map((k) => (
                  <option key={k} value={k}>
                    {COMM_TYPE_META[k].label}
                  </option>
                ))}
              </select>
              <select
                value={directionFilter}
                onChange={(e) => setDirectionFilter(e.target.value as 'all' | 'inbound' | 'outbound')}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
              >
                <option value="all">ورودی و خروجی</option>
                <option value="outbound">خروجی</option>
                <option value="inbound">ورودی</option>
              </select>
            </div>

            {filteredLogs.length > 0 ? (
              <div className="space-y-3">
                {filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${COMM_TYPE_META[log.type].colorClass}`}
                        >
                          {COMM_TYPE_META[log.type].label}
                        </span>
                        <span className="font-extrabold text-slate-900">{log.subject}</span>
                        <StatusBadge tone={log.direction === 'inbound' ? 'sky' : 'neutral'}>
                          {log.direction === 'inbound' ? 'ورودی' : 'خروجی'}
                        </StatusBadge>
                      </div>
                      <span className="text-[11px] text-slate-400">{log.createdAt}</span>
                    </div>
                    <p className="text-slate-600 leading-relaxed">{log.summary}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                      <span>
                        مخاطب: <strong className="text-slate-800">{log.targetName}</strong>{' '}
                        <span dir="ltr">({log.contactInfo})</span>
                      </span>
                      <span>ثبت‌کننده: {log.agentName}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<MessageSquareText className="w-6 h-6" />}
                title="سابقه‌ای یافت نشد"
                description="برای این فیلتر هیچ تماس یا ارتباطی ثبت نشده است."
              />
            )}
          </div>
        </div>
      ) : (
        /* Website Contact & Correction Inbox */
        <div className="space-y-3">
          {contactMessages.length > 0 ? (
            contactMessages.map((msg) => (
              <div
                key={msg.id}
                className={`bg-white rounded-2xl border p-5 space-y-2.5 text-xs ${
                  msg.read ? 'border-slate-200' : 'border-teal-400'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-black text-slate-900 text-sm">{msg.subject}</span>
                    <span className="text-slate-400 mx-2">·</span>
                    <span className="text-slate-700 font-semibold">{msg.name}</span>
                    <span className="text-slate-400 mx-2">·</span>
                    <span dir="ltr" className="tabular-nums text-slate-600">
                      {msg.emailOrPhone}
                    </span>
                    <span className="text-slate-400 mx-2">·</span>
                    <span className="text-slate-400">{msg.date}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {!isViewer && !msg.convertedLeadId && (
                      <button
                        type="button"
                        onClick={() => {
                          const created = convertMessageToLead(msg.id);
                          if (created) {
                            showToast(`پیام به سرنخ «${created.businessName}» در پایپ‌لاین تبدیل شد.`);
                          }
                        }}
                        className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg inline-flex items-center gap-1.5"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>تبدیل پیام به سرنخ CRM</span>
                      </button>
                    )}
                    {msg.convertedLeadId && (
                      <StatusBadge tone="emerald">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>تبدیل‌شده به سرنخ</span>
                      </StatusBadge>
                    )}
                    {!msg.read && !isViewer && (
                      <button
                        type="button"
                        onClick={() => markContactMessageRead(msg.id)}
                        className="px-2.5 py-1.5 bg-slate-100 text-slate-700 font-semibold rounded-lg"
                      >
                        خوانده شد
                      </button>
                    )}
                    {!isViewer && (
                      <button
                        type="button"
                        onClick={() => deleteContactMessage(msg.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-slate-600 leading-relaxed">{msg.message}</p>
              </div>
            ))
          ) : (
            <EmptyState
              icon={<Mail className="w-6 h-6" />}
              title="صندوق پیام‌های وب‌سایت خالی است"
              description="پیام‌های فرم تماس با ما و گزارش‌های مغایرت از صفحات مکان‌ها در اینجا نمایش داده می‌شوند."
            />
          )}
        </div>
      )}
    </div>
  );
};
