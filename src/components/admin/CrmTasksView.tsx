import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { TaskStatus } from '../../types';
import { CRM_ROLE_META, TASK_STATUS_META } from '../../utils/geoAndSearch';
import { ToastBanner } from '../ui/Primitives';
import { Calendar, Check, List, RefreshCw, Trash2 } from 'lucide-react';

export const CrmTasksView: React.FC = () => {
  const {
    crmTasks,
    addCrmTask,
    toggleCrmTask,
    updateTaskStatus,
    deleteCrmTask,
    owners,
    activeCrmRole,
    runPromotionExpirationCheck,
  } = useApp();

  const isViewer = activeCrmRole === 'viewer';

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskTargetId, setTaskTargetId] = useState('');
  const [taskDue, setTaskDue] = useState('فردا');
  const [taskPriority, setTaskPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [automationMessage, setAutomationMessage] = useState<string | null>(null);

  const assignees = useMemo(
    () => Array.from(new Set(crmTasks.map((t) => t.assigneeName).filter(Boolean))),
    [crmTasks]
  );

  const filteredTasks = useMemo(() => {
    return crmTasks.filter((t) => {
      const currentStatus: TaskStatus = t.status || (t.completed ? 'done' : 'new');
      if (statusFilter !== 'all' && currentStatus !== statusFilter) return false;
      if (assigneeFilter !== 'all' && t.assigneeName !== assigneeFilter) return false;
      return true;
    });
  }, [crmTasks, statusFilter, assigneeFilter]);

  const handleAddTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewer || !taskTitle.trim()) return;
    const ownerObj = owners.find((o) => o.id === taskTargetId);
    addCrmTask({
      title: taskTitle.trim(),
      targetType: ownerObj ? 'owner' : undefined,
      targetId: ownerObj?.id,
      targetName: ownerObj?.brandName || ownerObj?.name,
      assigneeName: CRM_ROLE_META[activeCrmRole].agentName,
      assigneeRole: activeCrmRole,
      dueDate: taskDue,
      priority: taskPriority,
      status: 'new',
      reminderEnabled,
      completed: false,
    });
    setTaskTitle('');
    setTaskTargetId('');
  };

  const handleRunExpirationCheck = () => {
    const expiredCount = runPromotionExpirationCheck();
    setAutomationMessage(
      expiredCount > 0
        ? `${expiredCount} آگهی ویژه منقضی‌شده شناسایی، غیرفعال و به کارتابل پیگیری فوری اضافه شد.`
        : 'همه آگهی‌های ویژه فعال دارای اعتبار زمانی هستند.'
    );
    setTimeout(() => setAutomationMessage(null), 4000);
  };

  const calendarBuckets = [
    { key: 'امروز', label: 'امروز' },
    { key: 'فردا', label: 'فردا' },
    { key: 'این هفته', label: 'این هفته و آتی' },
  ];

  return (
    <div className="space-y-4">
      {/* Automation Control Strip */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div>
          <div className="font-bold text-slate-900">اتوماسیون CRM و پایش انقضای تبلیغات VIP</div>
          <div className="text-slate-500 mt-0.5">
            بررسی خودکار تاریخ انقضای جایگاه‌های ویژه، لغو نمایش تبلیغاتی و ایجاد وظیفه تمدید
          </div>
        </div>
        {!isViewer && (
          <button
            type="button"
            onClick={handleRunExpirationCheck}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl inline-flex items-center gap-1.5 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>بررسی انقضای تبلیغات VIP</span>
          </button>
        )}
      </div>

      {automationMessage && <ToastBanner message={automationMessage} onDismiss={() => setAutomationMessage(null)} />}

      {/* Filter & View Switch Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'new', 'in_progress', 'done', 'cancelled'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg font-bold ${
                statusFilter === st ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {st === 'all' ? 'همه' : TASK_STATUS_META[st].label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
          >
            <option value="all">همه کارشناسان</option>
            {assignees.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <div className="flex p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1 ${
                viewMode === 'list' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>فهرست</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1 ${
                viewMode === 'calendar' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>تقویم</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {!isViewer && (
          <form
            onSubmit={handleAddTaskSubmit}
            className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900">تعریف وظیفه و یادآور جدید</h3>
            <input
              type="text"
              required
              placeholder="عنوان وظیفه..."
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            />
            <select
              value={taskTargetId}
              onChange={(e) => setTaskTargetId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="">اتصال به مشتری / برند (اختیاری)</option>
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.brandName || o.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={taskDue}
                onChange={(e) => setTaskDue(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              >
                <option value="امروز">امروز</option>
                <option value="فردا">فردا</option>
                <option value="پس‌فردا">پس‌فردا</option>
                <option value="این هفته">این هفته</option>
              </select>
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as 'low' | 'medium' | 'high')}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              >
                <option value="high">اولویت بالا</option>
                <option value="medium">اولویت متوسط</option>
                <option value="low">اولویت عادی</option>
              </select>
            </div>
            <label className="flex items-center gap-2 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => setReminderEnabled(e.target.checked)}
                className="accent-teal-700"
              />
              <span>فعال‌سازی یادآور در داشبورد کارشناس</span>
            </label>
            <button
              type="submit"
              className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl"
            >
              ثبت در کارتابل
            </button>
          </form>
        )}

        <div className={isViewer ? 'lg:col-span-12' : 'lg:col-span-8'}>
          {viewMode === 'list' ? (
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
              {filteredTasks.map((task) => {
                const st: TaskStatus = task.status || (task.completed ? 'done' : 'new');
                return (
                  <div key={task.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-start gap-3">
                      {!isViewer && (
                        <button
                          type="button"
                          onClick={() => toggleCrmTask(task.id)}
                          className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                            task.completed
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {task.completed && <Check className="w-3.5 h-3.5" />}
                        </button>
                      )}
                      <div>
                        <div className={`font-bold ${task.completed ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                          {task.title}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {task.targetName ? `${task.targetName} · ` : ''}
                          مسئول: {task.assigneeName} · سررسید: {task.dueDate}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${TASK_STATUS_META[st].colorClass}`}
                      >
                        {TASK_STATUS_META[st].label}
                      </span>
                      {!isViewer && (
                        <>
                          <select
                            value={st}
                            onChange={(e) => updateTaskStatus(task.id, e.target.value as TaskStatus)}
                            className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[11px]"
                          >
                            <option value="new">جدید</option>
                            <option value="in_progress">در حال انجام</option>
                            <option value="done">انجام‌شده</option>
                            <option value="cancelled">لغوشده</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => deleteCrmTask(task.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
              {filteredTasks.length === 0 && (
                <div className="p-8 text-center text-xs text-slate-500">وظیفه‌ای در این فیلتر یافت نشد.</div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {calendarBuckets.map((bucket) => {
                const bucketTasks = filteredTasks.filter((t) => {
                  if (bucket.key === 'امروز') return t.dueDate.includes('امروز');
                  if (bucket.key === 'فردا') return t.dueDate.includes('فردا');
                  return !t.dueDate.includes('امروز') && !t.dueDate.includes('فردا');
                });
                return (
                  <div key={bucket.key} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 text-xs">
                    <div className="font-extrabold text-slate-900 pb-2 border-b border-slate-100 flex justify-between">
                      <span>{bucket.label}</span>
                      <span className="tabular-nums text-teal-700">{bucketTasks.length}</span>
                    </div>
                    {bucketTasks.map((t) => (
                      <div key={t.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                        <div className={`font-bold ${t.completed ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                          {t.title}
                        </div>
                        <div className="text-[11px] text-slate-500">{t.assigneeName}</div>
                      </div>
                    ))}
                    {bucketTasks.length === 0 && (
                      <div className="text-slate-400 text-[11px] py-6 text-center">موردی ثبت نشده</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
