import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Place, TicketCategory, TicketStatus } from '../../types';
import { CRM_ROLE_META } from '../../utils/geoAndSearch';
import { StatusBadge } from '../ui/Primitives';
import { Clock, Edit, LifeBuoy, Lock, Paperclip, Send } from 'lucide-react';

interface CrmTicketsViewProps {
  onEditPlace: (place: Place) => void;
}

const CATEGORY_LABELS: Record<TicketCategory, string> = {
  content_edit: 'اصلاح متن / اطلاعات صفحه',
  billing: 'مالی، پلن و تبلیغات',
  event_request: 'ثبت رویداد',
  technical: 'پشتیبانی فنی',
};

const STATUS_META: Record<TicketStatus, { label: string; cls: string }> = {
  open: { label: 'در انتظار بررسی', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  in_progress: { label: 'در حال انجام', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  answered: { label: 'پاسخ داده شده', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  closed: { label: 'بسته شده', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export const CrmTicketsView: React.FC<CrmTicketsViewProps> = ({ onEditPlace }) => {
  const {
    tickets,
    owners,
    places,
    activeCrmRole,
    canAccess,
    replyToSupportTicket,
    updateSupportTicketMeta,
  } = useApp();

  const isViewer = activeCrmRole === 'viewer';
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [selectedTicketId, setSelectedTicketId] = useState<string>(tickets[0]?.id || '');
  const [replyBody, setReplyBody] = useState('');
  const [internalNoteInput, setInternalNoteInput] = useState('');

  const filteredTickets = tickets.filter((t) =>
    statusFilter === 'all' ? true : t.status === statusFilter
  );

  const selectedTicket =
    filteredTickets.find((t) => t.id === selectedTicketId) || filteredTickets[0] || null;

  const canEditPlaceContent = canAccess('manageContent');

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewer || !selectedTicket || !replyBody.trim()) return;
    replyToSupportTicket(
      selectedTicket.id,
      'admin',
      CRM_ROLE_META[activeCrmRole].agentName,
      replyBody
    );
    setReplyBody('');
  };

  const handleAddInternalNote = () => {
    if (isViewer || !selectedTicket || !internalNoteInput.trim()) return;
    const nextNotes = [
      ...(selectedTicket.internalNotes || []),
      `${CRM_ROLE_META[activeCrmRole].agentName}: ${internalNoteInput.trim()}`,
    ];
    updateSupportTicketMeta(selectedTicket.id, { internalNotes: nextNotes });
    setInternalNoteInput('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-3.5 text-xs">
        <div className="flex items-center gap-2 font-bold text-slate-800">
          <LifeBuoy className="w-4 h-4 text-teal-700" />
          <span>تیکت‌های ارسالی صاحبان کسب‌وکار ({tickets.length})</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: 'همه' },
            { id: 'open', label: 'باز / در انتظار' },
            { id: 'in_progress', label: 'در حال انجام' },
            { id: 'answered', label: 'پاسخ داده‌شده' },
            { id: 'closed', label: 'بسته‌شده' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id as 'all' | TicketStatus)}
              className={`px-3 py-1.5 rounded-lg font-semibold ${
                statusFilter === f.id
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {filteredTickets.length > 0 ? (
            filteredTickets.map((t) => {
              const owner = owners.find((o) => o.id === t.ownerId);
              const place = places.find((p) => p.id === t.placeId);
              const meta = STATUS_META[t.status];
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTicketId(t.id)}
                  className={`w-full p-4 text-right space-y-1.5 transition-colors ${
                    selectedTicket?.id === t.id ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-teal-800">
                      {owner?.brandName || owner?.name || 'صاحب کسب‌وکار'}
                    </span>
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${meta.cls}`}>
                      {meta.label}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-900 line-clamp-1">{t.subject}</div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                    <span>#{t.id}</span>
                    <span>·</span>
                    <span>{CATEGORY_LABELS[t.category]}</span>
                    {place && (
                      <>
                        <span>·</span>
                        <span className="text-slate-700 font-medium">{place.title}</span>
                      </>
                    )}
                    {t.priority === 'urgent' && <span className="text-rose-700 font-bold">· فوری</span>}
                  </div>
                </button>
              );
            })
          ) : (
            <div className="p-8 text-center text-xs text-slate-500">تیکتی در این فیلتر وجود ندارد.</div>
          )}
        </div>

        {selectedTicket && (
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
            {(() => {
              const owner = owners.find((o) => o.id === selectedTicket.ownerId);
              const linkedPlace = places.find((p) => p.id === selectedTicket.placeId);
              return (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                    <div className="space-y-1">
                      <div className="text-base font-black text-slate-900">{selectedTicket.subject}</div>
                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                        <span>
                          ارسال‌کننده: {owner?.name} ({owner?.brandName})
                        </span>
                        <span>·</span>
                        <span>{CATEGORY_LABELS[selectedTicket.category]}</span>
                        {selectedTicket.responseTimeMinutes && (
                          <StatusBadge tone="emerald">
                            <Clock className="w-3 h-3" />
                            <span>SLA پاسخ: {selectedTicket.responseTimeMinutes} دقیقه</span>
                          </StatusBadge>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {linkedPlace && canEditPlaceContent && (
                        <button
                          type="button"
                          onClick={() => onEditPlace(linkedPlace)}
                          className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg inline-flex items-center gap-1.5"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>اصلاح صفحه «{linkedPlace.title}»</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Ticket Assignment & Priority Controls */}
                  {!isViewer && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <select
                        value={selectedTicket.assignedTo || CRM_ROLE_META.support_agent.agentName}
                        onChange={(e) =>
                          updateSupportTicketMeta(selectedTicket.id, { assignedTo: e.target.value })
                        }
                        className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-semibold"
                      >
                        <option value={CRM_ROLE_META.support_agent.agentName}>
                          {CRM_ROLE_META.support_agent.agentName}
                        </option>
                        <option value={CRM_ROLE_META.content_editor.agentName}>
                          {CRM_ROLE_META.content_editor.agentName}
                        </option>
                        <option value={CRM_ROLE_META.crm_manager.agentName}>
                          {CRM_ROLE_META.crm_manager.agentName}
                        </option>
                      </select>

                      <select
                        value={selectedTicket.priority}
                        onChange={(e) =>
                          updateSupportTicketMeta(selectedTicket.id, {
                            priority: e.target.value as 'normal' | 'urgent',
                          })
                        }
                        className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-semibold"
                      >
                        <option value="normal">اولویت عادی</option>
                        <option value="urgent">اولویت فوری</option>
                      </select>

                      <select
                        value={selectedTicket.status}
                        onChange={(e) =>
                          updateSupportTicketMeta(selectedTicket.id, {
                            status: e.target.value as TicketStatus,
                          })
                        }
                        className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-bold"
                      >
                        <option value="open">در انتظار بررسی</option>
                        <option value="in_progress">در حال انجام</option>
                        <option value="answered">پاسخ داده شده</option>
                        <option value="closed">بسته شده</option>
                      </select>
                    </div>
                  )}

                  {/* Messages Thread */}
                  <div className="space-y-3 max-h-72 overflow-y-auto">
                    {selectedTicket.messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`p-3.5 rounded-xl border ${
                          msg.senderRole === 'admin'
                            ? 'bg-teal-50/70 border-teal-200'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-slate-900">
                            {msg.senderName}{' '}
                            <span className="text-[10px] font-normal text-slate-500">
                              ({msg.senderRole === 'admin' ? 'مدیریت / CRM' : 'صاحب کسب‌وکار'})
                            </span>
                          </span>
                          <span className="text-[10px] text-slate-400">{msg.createdAt}</span>
                        </div>
                        <p className="text-slate-700 leading-relaxed">{msg.body}</p>
                        {msg.attachmentName && (
                          <div className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] text-slate-700">
                            <Paperclip className="w-3 h-3" />
                            <span>{msg.attachmentName}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Internal Admin Notes (Hidden from Owner) */}
                  <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200 space-y-2">
                    <div className="font-bold text-amber-900 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" />
                      <span>یادداشت‌های محرمانه داخلی تیم (صاحب کسب‌وکار نمی‌بیند)</span>
                    </div>
                    {(selectedTicket.internalNotes || []).map((n, i) => (
                      <div key={i} className="text-[11px] text-slate-800 bg-white/80 p-2 rounded-lg border border-amber-100">
                        {n}
                      </div>
                    ))}
                    {!isViewer && (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={internalNoteInput}
                          onChange={(e) => setInternalNoteInput(e.target.value)}
                          placeholder="افزودن یادداشت داخلی برای همکاران..."
                          className="flex-1 px-3 py-1.5 bg-white border border-amber-200 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={handleAddInternalNote}
                          className="px-3 py-1.5 bg-amber-700 text-white font-bold rounded-lg"
                        >
                          ثبت یادداشت
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Public Reply Form */}
                  {!isViewer && (
                    <form onSubmit={handleSendReply} className="flex gap-2 pt-2 border-t border-slate-100">
                      <input
                        type="text"
                        required
                        placeholder="پاسخ رسمی مدیریت به این تیکت..."
                        value={replyBody}
                        onChange={(e) => setReplyBody(e.target.value)}
                        className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl inline-flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>ارسال پاسخ</span>
                      </button>
                    </form>
                  )}
                </>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
};
