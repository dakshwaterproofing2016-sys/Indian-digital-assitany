import React, { useEffect, useMemo, useState } from 'react';
import { Bell, BellOff, Check, Clock, Plus, Repeat, Trash2, X } from 'lucide-react';
import {
  addReminder,
  deleteReminder,
  getBrowserNotificationPermission,
  getSavedPushEndpoint,
  IndiaReminder,
  registerAndSyncWebPush,
  ReminderCategory,
  ReminderRepeat,
  requestBrowserNotificationPermission,
  snoozeReminder,
  toggleCompleteReminder,
} from '../utils/remindersEngine';

interface SmartRemindersModalProps {
  open: boolean;
  reminders: IndiaReminder[];
  onChange: (next: IndiaReminder[]) => void;
  onClose: () => void;
}

function toLocalDateTimeInputValue(timestamp: number): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

export const SmartRemindersModal: React.FC<SmartRemindersModalProps> = ({
  open,
  reminders,
  onChange,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [dueInput, setDueInput] = useState(() =>
    toLocalDateTimeInputValue(Date.now() + 60 * 60_000)
  );
  const [repeat, setRepeat] = useState<ReminderRepeat>('none');
  const [category, setCategory] = useState<ReminderCategory>('task');
  const [filterTab, setFilterTab] = useState<'pending' | 'completed'>('pending');
  const [permission, setPermission] = useState(() => getBrowserNotificationPermission());
  const [pushActive, setPushActive] = useState(() => Boolean(getSavedPushEndpoint()));
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open || permission !== 'granted') return;
    void registerAndSyncWebPush(reminders).then((res) => {
      if (res.ok) setPushActive(true);
    });
  }, [open, permission]);

  const pendingList = useMemo(
    () => reminders.filter((r) => !r.completed).sort((a, b) => a.dueAt - b.dueAt),
    [reminders]
  );
  const completedList = useMemo(
    () => reminders.filter((r) => r.completed).sort((a, b) => b.dueAt - a.dueAt),
    [reminders]
  );

  if (!open) return null;

  const handleEnableNotifications = async () => {
    const res = await requestBrowserNotificationPermission();
    setPermission(res);
    if (res === 'granted') {
      const pushRes = await registerAndSyncWebPush(reminders);
      setPushActive(pushRes.ok);
      setNotice(
        pushRes.ok
          ? 'Background Web Push Active! App band hone par bhi alerts milenge.'
          : 'Device alerts ON! Samay par notification aur gentle chime milega.'
      );
    } else if (res === 'denied') {
      setNotice('Browser alerts blocked hain — in-app banner aur gentle chime active rahega.');
    } else {
      setNotice('Browser alerts unavailable — in-app reminder banner active rahega.');
    }
  };

  const handleCreatePreset = (
    presetTitle: string,
    offsetMinutes: number,
    presetRepeat: ReminderRepeat,
    presetCategory: ReminderCategory
  ) => {
    const next = addReminder({
      title: presetTitle,
      dueAt: Date.now() + offsetMinutes * 60_000,
      repeat: presetRepeat,
      category: presetCategory,
    });
    onChange(next);
    setFilterTab('pending');
    setNotice(`"${presetTitle}" set ho gaya.`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const parsedDue = new Date(dueInput).getTime();
    const dueAt = Number.isFinite(parsedDue) ? parsedDue : Date.now() + 30 * 60_000;
    const next = addReminder({
      title: title.trim(),
      dueAt,
      repeat,
      category,
    });
    onChange(next);
    setTitle('');
    setDueInput(toLocalDateTimeInputValue(Date.now() + 60 * 60_000));
    setFilterTab('pending');
    setNotice('Reminder saved.');
  };

  const visibleItems = filterTab === 'pending' ? pendingList : completedList;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600/12 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                Smart Reminders &amp; Alerts
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {pendingList.length} pending · On-device alarm &amp; gentle chime
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0"
            aria-label="Close reminders"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Notification Permission Strip */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3.5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {permission === 'granted' ? (
                <Bell className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <BellOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              )}
              <div className="text-xs text-slate-700 dark:text-slate-300 truncate">
                {permission === 'granted'
                  ? pushActive
                    ? 'Background Web Push Active (24×7)'
                    : 'Browser alerts active'
                  : permission === 'denied'
                  ? 'Alerts blocked in browser settings'
                  : 'Enable phone/desktop alerts'}
              </div>
            </div>
            {permission !== 'granted' && permission !== 'unsupported' && (
              <button
                type="button"
                onClick={() => void handleEnableNotifications()}
                className="rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 min-h-[38px]"
              >
                Enable Alerts
              </button>
            )}
          </div>

          {notice && (
            <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">{notice}</p>
          )}

          {/* 1-Tap Quick Presets */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              1-Tap Quick Presets
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => handleCreatePreset('Paani peena hai', 120, 'none', 'health')}
                className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-left hover:border-blue-500/60 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors min-h-[44px]"
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-white">Water</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">In 2 hrs</div>
              </button>
              <button
                type="button"
                onClick={() => handleCreatePreset('Dawai lene ka samay', 60, 'daily', 'health')}
                className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-left hover:border-blue-500/60 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors min-h-[44px]"
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-white">Medicine</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Daily</div>
              </button>
              <button
                type="button"
                onClick={() => handleCreatePreset('Study & Revision Session', 45, 'none', 'study')}
                className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-left hover:border-blue-500/60 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors min-h-[44px]"
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-white">Study</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">45 min</div>
              </button>
              <button
                type="button"
                onClick={() => handleCreatePreset('Bijli / Recharge Bill Check', 240, 'none', 'bill')}
                className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-left hover:border-blue-500/60 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors min-h-[44px]"
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-white">Bills</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">In 4 hrs</div>
              </button>
            </div>
          </div>

          {/* Custom Reminder Form */}
          <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Kya yaad dilana hai? (e.g., Mummy ko call karna hai)"
              className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="datetime-local"
                value={dueInput}
                onChange={(e) => setDueInput(e.target.value)}
                className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-white tabular-nums"
              />
              <select
                value={repeat}
                onChange={(e) => setRepeat(e.target.value as ReminderRepeat)}
                className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-white"
              >
                <option value="none">One-time</option>
                <option value="daily">Repeat Daily</option>
              </select>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ReminderCategory)}
                className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-white"
              >
                <option value="task">Personal Task</option>
                <option value="health">Health</option>
                <option value="study">Study / Exam</option>
                <option value="bill">Bills &amp; Money</option>
                <option value="general">General</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={!title.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 py-2.5 text-xs font-semibold text-white min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              <span>Add Reminder</span>
            </button>
          </form>

          {/* Pending / Completed Tabs */}
          <div className="space-y-3">
            <div className="flex items-center gap-4 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setFilterTab('pending')}
                className={`pb-2 border-b-2 transition-colors tabular-nums ${
                  filterTab === 'pending'
                    ? 'border-blue-600 text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-500 dark:text-slate-400'
                }`}
              >
                Pending ({pendingList.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterTab('completed')}
                className={`pb-2 border-b-2 transition-colors tabular-nums ${
                  filterTab === 'completed'
                    ? 'border-blue-600 text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-500 dark:text-slate-400'
                }`}
              >
                Completed ({completedList.length})
              </button>
            </div>

            {visibleItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {filterTab === 'pending'
                  ? 'Abhi koi pending reminder nahi hai. Upar se 1-tap preset add karein.'
                  : 'Koi completed reminder nahi hai.'}
              </div>
            ) : (
              <div className="space-y-2">
                {visibleItems.map((rem) => {
                  const isOverdue = !rem.completed && rem.dueAt <= Date.now();
                  return (
                    <div
                      key={rem.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-3 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="text-sm font-medium text-slate-900 dark:text-white break-words">
                          {rem.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span className={isOverdue ? 'text-rose-600 dark:text-rose-400 font-semibold' : ''}>
                            {new Date(rem.dueAt).toLocaleString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {rem.repeat === 'daily' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400">
                                <Repeat className="w-3 h-3" />
                                Daily
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{rem.category}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {!rem.completed && (
                          <button
                            type="button"
                            onClick={() => onChange(snoozeReminder(rem.id, 15))}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                            title="Snooze 15 minutes"
                          >
                            +15m
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onChange(toggleCompleteReminder(rem.id))}
                          className={`p-2 rounded-lg transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center ${
                            rem.completed
                              ? 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                              : 'text-slate-500 hover:text-emerald-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                          aria-label={rem.completed ? 'Mark pending' : 'Mark done'}
                          title={rem.completed ? 'Restore reminder' : 'Complete'}
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onChange(deleteReminder(rem.id))}
                          className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[36px] min-h-[36px] flex items-center justify-center"
                          aria-label="Delete reminder"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
