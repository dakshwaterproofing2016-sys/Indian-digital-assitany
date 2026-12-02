import React, { useState } from 'react';
import {
  Check,
  MessageSquare,
  Pin,
  Plus,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { CustomExpertPersona } from '../../types/aether';
import { readExperts, saveExperts, recordStreakAction } from '../../utils/superFeaturesStore';

interface AiExpertsStudioProps {
  activeExpertId?: string | null;
  onActivateExpert: (expert: CustomExpertPersona) => void;
}

const ACCENT_MAP: Record<CustomExpertPersona['accent'], string> = {
  blue: 'bg-blue-500/12 text-blue-600 dark:text-blue-400',
  emerald: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
  amber: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  violet: 'bg-violet-500/12 text-violet-600 dark:text-violet-400',
  rose: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
};

export const AiExpertsStudio: React.FC<AiExpertsStudioProps> = ({
  activeExpertId,
  onActivateExpert,
}) => {
  const [experts, setExperts] = useState<CustomExpertPersona[]>(() => readExperts());
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [tagline, setTagline] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [accent, setAccent] = useState<CustomExpertPersona['accent']>('blue');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !systemPrompt.trim()) return;
    const newItem: CustomExpertPersona = {
      id: `exp-${Date.now()}`,
      name: name.trim(),
      role: role.trim() || 'Personal AI Specialist',
      tagline: tagline.trim() || systemPrompt.trim().slice(0, 90),
      language: 'hinglish',
      systemPrompt: systemPrompt.trim(),
      accent,
      pinned: true,
      isBuiltIn: false,
    };
    const next = [newItem, ...experts];
    setExperts(next);
    saveExperts(next);
    setCreating(false);
    setName('');
    setRole('');
    setTagline('');
    setSystemPrompt('');
    recordStreakAction('expert_creator');
  };

  const togglePin = (id: string) => {
    const next = experts.map((item) =>
      item.id === id ? { ...item, pinned: !item.pinned } : item
    );
    setExperts(next);
    saveExperts(next);
  };

  const removeCustom = (id: string) => {
    const next = experts.filter((item) => item.id !== id);
    setExperts(next);
    saveExperts(next);
  };

  const sortedExperts = [...experts].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span>Custom AI Experts &amp; Role Studio</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            CA Tax Expert, English Coach, Fitness Guru chunein ya apna khud ka specialist bot banayein.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold min-h-[42px] shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{creating ? 'Cancel' : 'Create Custom Expert'}</span>
        </button>
      </div>

      {creating && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-[#101828] p-4 sm:p-5 space-y-3.5"
        >
          <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Apna Naya AI Specialist Banayein</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Expert Name (e.g., Pandit Ji / UPSC Mentor)"
              className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Role (e.g., Dukaan Marketing Expert)"
              className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <input
            type="text"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            placeholder="Short 1-line description"
            className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
          />
          <textarea
            rows={3}
            required
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            placeholder="Instructions: Ye expert kaise baat kare aur kya madad kare? (e.g., Tum ek strict UPSC Prelims mentor ho jo har jawab ke baad 2 MCQ poochhta hai)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-white"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">Badge Color:</span>
              {(['blue', 'emerald', 'amber', 'violet', 'rose'] as CustomExpertPersona['accent'][]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setAccent(c)}
                  className={`w-7 h-7 rounded-lg capitalize text-[10px] font-bold border ${
                    accent === c
                      ? 'border-blue-600 ring-2 ring-blue-500/30'
                      : 'border-slate-200 dark:border-slate-700'
                  } ${ACCENT_MAP[c]}`}
                >
                  {c[0].toUpperCase()}
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 text-xs font-semibold min-h-[40px]"
            >
              Save Expert
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {sortedExperts.map((expert) => {
          const isActive = activeExpertId === expert.id;
          return (
            <div
              key={expert.id}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 transition-all ${
                isActive
                  ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/25'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828]'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${ACCENT_MAP[expert.accent]}`}
                    >
                      <UserCheck className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {expert.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {expert.role}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => togglePin(expert.id)}
                      title={expert.pinned ? 'Unpin' : 'Pin to top'}
                      className={`p-1.5 rounded-lg ${
                        expert.pinned
                          ? 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40'
                          : 'text-slate-400 hover:text-slate-600'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    {!expert.isBuiltIn && (
                      <button
                        type="button"
                        onClick={() => removeCustom(expert.id)}
                        title="Delete custom expert"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                  {expert.tagline}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  recordStreakAction('expert_chat');
                  onActivateExpert(expert);
                }}
                className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold min-h-[40px] transition-colors ${
                  isActive
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white'
                }`}
              >
                {isActive ? <Check className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
                <span>{isActive ? 'Active in Chat' : 'Chat With Expert'}</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
