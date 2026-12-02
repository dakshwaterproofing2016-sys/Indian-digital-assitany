import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  Bell,
  Compass,
  LayoutGrid,
  MessageSquare,
  PhoneCall,
  Plus,
  Search,
  ShieldCheck,
  Telescope,
  Wrench,
  X,
} from 'lucide-react';
import { AppView, ChatThread } from '../types/aether';
import { SUITE_APPS, SuiteAppId } from './GoogleAppsSuiteView';

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  threads: ChatThread[];
  pendingReminderCount: number;
  onSelectApp: (appId: SuiteAppId) => void;
  onSelectView: (view: AppView) => void;
  onSelectThread: (threadId: string) => void;
  onNewChat: () => void;
  onOpenVoiceCall: () => void;
  onOpenReminders: () => void;
  onOpenPinSetup?: () => void;
  onOpenRewards?: () => void;
  onAskAi: (prompt: string) => void;
}

interface PaletteItem {
  id: string;
  title: string;
  subtitle: string;
  group: 'Quick Actions' | string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg?: string;
  iconColor?: string;
  run: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  onClose,
  threads,
  pendingReminderCount,
  onSelectApp,
  onSelectView,
  onSelectThread,
  onNewChat,
  onOpenVoiceCall,
  onOpenReminders,
  onOpenPinSetup,
  onOpenRewards,
  onAskAi,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setSelectedIndex(0);
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const actions: PaletteItem[] = [
      {
        id: 'act-voice',
        title: 'Live Voice & Camera Call',
        subtitle: 'Hands-free Hindi/Hinglish/Regional speech conversation',
        group: 'Quick Actions',
        icon: AudioLines,
        iconBg: 'bg-violet-500/12 dark:bg-violet-500/20',
        iconColor: 'text-violet-600 dark:text-violet-400',
        run: () => onOpenVoiceCall(),
      },
      {
        id: 'act-reminders',
        title: `Smart Reminders (${pendingReminderCount} pending)`,
        subtitle: 'Set medicine, water, study or bill alarm alerts',
        group: 'Quick Actions',
        icon: Bell,
        iconBg: 'bg-blue-500/12 dark:bg-blue-500/20',
        iconColor: 'text-blue-600 dark:text-blue-400',
        run: () => onOpenReminders(),
      },
      {
        id: 'act-new-chat',
        title: 'Start New Chat',
        subtitle: 'Fresh AI conversation in your preferred language',
        group: 'Quick Actions',
        icon: Plus,
        iconBg: 'bg-emerald-500/12 dark:bg-emerald-500/20',
        iconColor: 'text-emerald-600 dark:text-emerald-400',
        run: () => onNewChat(),
      },
      {
        id: 'act-search',
        title: 'Live Ground Reality Search',
        subtitle: 'Verified web, weather, train & mandi search',
        group: 'Quick Actions',
        icon: Compass,
        iconBg: 'bg-emerald-500/12 dark:bg-emerald-500/20',
        iconColor: 'text-emerald-600 dark:text-emerald-400',
        run: () => onSelectView('search'),
      },
      {
        id: 'act-telescope',
        title: 'INDIA TELESCOPE',
        subtitle: 'Live rear camera zoom, planets & night sky finder',
        group: 'Quick Actions',
        icon: Telescope,
        iconBg: 'bg-sky-500/12 dark:bg-sky-500/20',
        iconColor: 'text-sky-600 dark:text-sky-400',
        run: () => onSelectView('telescope'),
      },
      {
        id: 'act-apps',
        title: `Browse All ${SUITE_APPS.length} INDIA Apps`,
        subtitle: 'Full INDIA suite directory',
        group: 'Quick Actions',
        icon: LayoutGrid,
        iconBg: 'bg-indigo-500/12 dark:bg-indigo-500/20',
        iconColor: 'text-indigo-600 dark:text-indigo-400',
        run: () => onSelectView('apps'),
      },
      ...(onOpenPinSetup
        ? [
            {
              id: 'act-pin',
              title: 'App Privacy PIN Lock',
              subtitle: 'Set 4-digit passcode to protect private chats & Khatabook',
              group: 'Quick Actions',
              icon: ShieldCheck,
              iconBg: 'bg-emerald-500/12 dark:bg-emerald-500/20',
              iconColor: 'text-emerald-600 dark:text-emerald-400',
              run: () => onOpenPinSetup(),
            },
          ]
        : []),
      ...(onOpenRewards
        ? [
            {
              id: 'act-rewards',
              title: 'Daily Streak, Badges & Themes',
              subtitle: 'View streak badges, share link & unlock Royal Saffron/Cyber themes',
              group: 'Quick Actions',
              icon: Compass,
              iconBg: 'bg-amber-500/12 dark:bg-amber-500/20',
              iconColor: 'text-amber-600 dark:text-amber-400',
              run: () => onOpenRewards(),
            },
          ]
        : []),
      {
        id: 'act-daily',
        title: 'Daily Tools & Utilities',
        subtitle: 'Today’s fresh productivity tool',
        group: 'Quick Actions',
        icon: Wrench,
        iconBg: 'bg-amber-500/12 dark:bg-amber-500/20',
        iconColor: 'text-amber-600 dark:text-amber-400',
        run: () => onSelectView('tools'),
      },
      {
        id: 'act-heal',
        title: 'Self-Heal & Diagnostics',
        subtitle: 'System health, error recovery logs & network status',
        group: 'Quick Actions',
        icon: ShieldCheck,
        iconBg: 'bg-teal-500/12 dark:bg-teal-500/20',
        iconColor: 'text-teal-600 dark:text-teal-400',
        run: () => onSelectView('diagnostics'),
      },
      {
        id: 'act-sos',
        title: 'Emergency SOS (112)',
        subtitle: 'One-tap 112/108/1930 helpline & GPS SOS message',
        group: 'Quick Actions',
        icon: PhoneCall,
        iconBg: 'bg-rose-500/12 dark:bg-rose-500/20',
        iconColor: 'text-rose-600 dark:text-rose-400',
        run: () => onSelectApp('sos_safety'),
      },
    ];

    const appItems: PaletteItem[] = SUITE_APPS.map((app) => ({
      id: `app-${app.id}`,
      title: app.label,
      subtitle: app.desc,
      group: `INDIA Apps (${SUITE_APPS.length})`,
      icon: app.icon,
      iconBg: app.tileBg,
      iconColor: app.iconColor,
      run: () => onSelectApp(app.id),
    }));

    const chatItems: PaletteItem[] = threads
      .filter((t) => t.messages.length > 0)
      .slice(0, 8)
      .map((t) => ({
        id: `chat-${t.id}`,
        title: t.title,
        subtitle: `${t.messages.length} messages · ${new Date(t.updatedAt).toLocaleDateString('en-IN')}`,
        group: 'Recent Chats',
        icon: MessageSquare,
        iconBg: 'bg-slate-500/10 dark:bg-slate-500/20',
        iconColor: 'text-slate-600 dark:text-slate-300',
        run: () => onSelectThread(t.id),
      }));

    return [...actions, ...appItems, ...chatItems];
  }, [
    threads,
    pendingReminderCount,
    onOpenVoiceCall,
    onOpenReminders,
    onNewChat,
    onSelectView,
    onSelectApp,
    onSelectThread,
    onOpenPinSetup,
    onOpenRewards,
  ]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = !q
      ? allItems.slice(0, 14)
      : allItems.filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            item.subtitle.toLowerCase().includes(q) ||
            item.group.toLowerCase().includes(q)
        );

    if (q) {
      const askItem: PaletteItem = {
        id: 'ask-ai-direct',
        title: `Ask INDIA Assistant: "${query.trim()}"`,
        subtitle: 'Press Enter to send directly to AI chat',
        group: 'Ask AI',
        icon: ArrowRight,
        iconBg: 'bg-blue-600',
        iconColor: 'text-white',
        run: () => onAskAi(query.trim()),
      };
      return [...matched, askItem];
    }
    return matched;
  }, [query, allItems, onAskAi]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((idx) => (filteredItems.length ? (idx + 1) % filteredItems.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((idx) =>
        filteredItems.length ? (idx - 1 + filteredItems.length) % filteredItems.length : 0
      );
    } else if (e.key === 'Enter' && filteredItems[selectedIndex]) {
      e.preventDefault();
      filteredItems[selectedIndex].run();
      onClose();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-3 sm:pt-20"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] shadow-2xl overflow-hidden flex flex-col max-h-[80dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Kuch bhi dhundhein — App, Tool, Reminder, ya Sawal likhein..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none min-h-[36px]"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white min-w-[36px] min-h-[36px] flex items-center justify-center"
            aria-label="Close quick finder"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredItems.map((item, idx) => {
            const Icon = item.icon;
            const active = idx === selectedIndex;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => {
                  item.run();
                  onClose();
                }}
                className={`w-full text-left rounded-xl px-3 py-2.5 flex items-center gap-3 transition-colors min-h-[48px] ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-950/50 text-slate-900 dark:text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl ${item.iconBg || 'bg-slate-100 dark:bg-slate-800'} ${
                    item.iconColor || 'text-slate-600 dark:text-slate-300'
                  } flex items-center justify-center shrink-0`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{item.title}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {item.subtitle}
                  </div>
                </div>
                <span className="hidden sm:inline text-[11px] text-slate-400 shrink-0">
                  {item.group}
                </span>
              </button>
            );
          })}
        </div>

        <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>↑↓ Navigate · Enter Open · Esc Close</span>
          <span className="font-mono">Ctrl / ⌘ + K</span>
        </div>
      </div>
    </div>
  );
};
