import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  Compass,
  Copy,
  Loader2,
  MapPin,
  Plus,
  Square,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import {
  readTripWorkspace,
  recordStreakAction,
  saveTripWorkspace,
  TripWorkspace,
} from '../../utils/superFeaturesStore';

function computeSettlements(workspace: TripWorkspace) {
  const balances: Record<string, number> = {};
  workspace.members.forEach((m) => (balances[m] = 0));

  for (const exp of workspace.expenses) {
    const participants = exp.splitAmong.length > 0 ? exp.splitAmong : workspace.members;
    if (participants.length === 0) continue;
    const share = exp.amountInr / participants.length;
    balances[exp.paidBy] = (balances[exp.paidBy] || 0) + exp.amountInr;
    for (const p of participants) {
      balances[p] = (balances[p] || 0) - share;
    }
  }

  const debtors: Array<{ name: string; amount: number }> = [];
  const creditors: Array<{ name: string; amount: number }> = [];

  for (const [name, bal] of Object.entries(balances)) {
    if (bal < -0.5) debtors.push({ name, amount: -bal });
    else if (bal > 0.5) creditors.push({ name, amount: bal });
  }

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const settlements: Array<{ from: string; to: string; amount: number }> = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amount, creditors[j].amount);
    if (pay >= 1) {
      settlements.push({
        from: debtors[i].name,
        to: creditors[j].name,
        amount: Math.round(pay),
      });
    }
    debtors[i].amount -= pay;
    creditors[j].amount -= pay;
    if (debtors[i].amount < 1) i++;
    if (creditors[j].amount < 1) j++;
  }

  const totalSpend = workspace.expenses.reduce((s, e) => s + e.amountInr, 0);
  return { settlements, totalSpend };
}

export const TripSplitStudio: React.FC<{ language: string }> = ({ language }) => {
  const [workspace, setWorkspace] = useState<TripWorkspace>(() => readTripWorkspace());
  const [tab, setTab] = useState<'split' | 'plan' | 'pack'>('split');
  const [newMember, setNewMember] = useState('');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [paidBy, setPaidBy] = useState(() => workspace.members[0] || 'Aap');
  const [splitBetween, setSplitBetween] = useState<string[]>(() => workspace.members);
  const [budgetStyle, setBudgetStyle] = useState('Budget / Mid-Range');
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [newPackItem, setNewPackItem] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedRowIdx, setCopiedRowIdx] = useState<number | null>(null);

  const updateWorkspace = (next: TripWorkspace) => {
    setWorkspace(next);
    saveTripWorkspace(next);
  };

  const { settlements, totalSpend } = useMemo(() => computeSettlements(workspace), [workspace]);

  const addMember = () => {
    const clean = newMember.trim();
    if (!clean || workspace.members.includes(clean)) return;
    const nextMembers = [...workspace.members, clean];
    updateWorkspace({ ...workspace, members: nextMembers });
    setSplitBetween((prev) => [...prev, clean]);
    setNewMember('');
  };

  const toggleSplitMember = (m: string) => {
    setSplitBetween((prev) =>
      prev.includes(m)
        ? prev.length > 1
          ? prev.filter((x) => x !== m)
          : prev
        : [...prev, m]
    );
  };

  const addExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount);
    if (!expTitle.trim() || !Number.isFinite(amt) || amt <= 0) return;
    const participants = splitBetween.filter((m) => workspace.members.includes(m));
    const nextExp = {
      id: `exp-${Date.now()}`,
      title: expTitle.trim(),
      amountInr: amt,
      paidBy: paidBy || workspace.members[0] || 'Aap',
      splitAmong: participants.length > 0 ? participants : workspace.members,
      createdAt: Date.now(),
    };
    updateWorkspace({ ...workspace, expenses: [nextExp, ...workspace.expenses] });
    setExpTitle('');
    setExpAmount('');
    recordStreakAction('trip_split');
  };

  React.useEffect(() => {
    const onVoiceCmd = (ev: Event) => {
      const detail = (ev as CustomEvent<{ command?: string; text?: string; amount?: number; tab?: string }>).detail;
      if (!detail) return;
      if (detail.command === 'trip_add_expense' && typeof detail.amount === 'number' && detail.amount > 0) {
        const nextExp = {
          id: `exp-${Date.now()}`,
          title: (detail.text || 'Trip Expense').trim(),
          amountInr: detail.amount,
          paidBy: paidBy || workspace.members[0] || 'Aap',
          splitAmong: workspace.members,
          createdAt: Date.now(),
        };
        setTab('split');
        updateWorkspace({ ...workspace, expenses: [nextExp, ...workspace.expenses] });
        recordStreakAction('trip_split');
      } else if (
        detail.command === 'trip_tab' &&
        (detail.tab === 'split' || detail.tab === 'plan' || detail.tab === 'pack')
      ) {
        setTab(detail.tab);
      }
    };
    window.addEventListener('india-studio-voice-cmd', onVoiceCmd);
    return () => window.removeEventListener('india-studio-voice-cmd', onVoiceCmd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace, paidBy]);

  const generateItinerary = async () => {
    if (!workspace.destination.trim()) return;
    setLoadingPlan(true);
    setPlanError(null);
    try {
      const data = await resilientJsonFetch<{
        itineraryMarkdown?: string;
        error?: string;
      }>('/api/features/trip-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination: workspace.destination,
          days: workspace.days,
          membersCount: Math.max(1, workspace.members.length),
          budgetStyle,
          language,
        }),
      });
      if (!data?.itineraryMarkdown) {
        throw new Error(data?.error || 'Could not generate itinerary.');
      }
      updateWorkspace({ ...workspace, itineraryMarkdown: data.itineraryMarkdown });
      recordStreakAction('trip_planner');
    } catch (err: any) {
      setPlanError(err?.message || 'Trip plan banane me dikkat aayi.');
    } finally {
      setLoadingPlan(false);
    }
  };

  const copySettlementWhatsApp = () => {
    const lines = [
      `*${workspace.tripName} — Hisab Summary*`,
      `Total Kharch: ₹${totalSpend.toLocaleString('en-IN')}`,
      '',
      ...(settlements.length > 0
        ? settlements.map((s) => `• ${s.from} → ${s.to}: ₹${s.amount.toLocaleString('en-IN')}`)
        : ['Sab hisab barabar hai!']),
    ];
    navigator.clipboard?.writeText(lines.join('\n')).catch(() => {});
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 1800);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Compass className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <span>Trip Planner &amp; Group Kharch Split</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Chunein kis-kis ke beech bill divide karna hai, settle reminder bhejein aur AI trip plan banayein.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1 gap-1">
          {[
            { id: 'split', label: 'Kharch Split', icon: Wallet },
            { id: 'plan', label: 'AI Trip Plan', icon: MapPin },
            { id: 'pack', label: 'Packing List', icon: CheckSquare },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium min-h-[36px] ${
                  tab === t.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'split' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-blue-500" />
                <span>Group Members ({workspace.members.length})</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {workspace.members.map((m) => (
                  <span
                    key={m}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    <span>{m}</span>
                    {workspace.members.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextMembers = workspace.members.filter((x) => x !== m);
                          updateWorkspace({
                            ...workspace,
                            members: nextMembers,
                          });
                          if (paidBy === m) {
                            setPaidBy(nextMembers[0] || 'Aap');
                          }
                          setSplitBetween((prev) => {
                            const filtered = prev.filter((x) => x !== m);
                            return filtered.length > 0 ? filtered : nextMembers.slice(0, 1);
                          });
                        }}
                        className="text-slate-400 hover:text-red-500"
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={newMember}
                  onChange={(e) => setNewMember(e.target.value)}
                  placeholder="Friend ka naam add karein"
                  className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={addMember}
                  className="rounded-xl bg-slate-900 dark:bg-blue-600 text-white px-3.5 h-10 text-xs font-semibold"
                >
                  Add
                </button>
              </div>
            </div>

            <form onSubmit={addExpense} className="space-y-2.5 border-t border-slate-100 dark:border-slate-800 pt-3">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">Naya Kharch Likhein</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="Kis cheez par? (e.g., Hotel)"
                  className="sm:col-span-2 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                />
                <input
                  required
                  type="number"
                  min={1}
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="₹ Amount"
                  className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Split between:</div>
                <div className="flex flex-wrap gap-1.5">
                  {workspace.members.map((m) => {
                    const checked = splitBetween.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleSplitMember(m)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-medium border ${
                          checked
                            ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-400'
                        }`}
                      >
                        {checked ? '✓ ' : ''}
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-2">
                <select
                  value={paidBy}
                  onChange={(e) => setPaidBy(e.target.value)}
                  className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                >
                  {workspace.members.map((m) => (
                    <option key={m} value={m}>
                      Paid by: {m}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 h-10 text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Expense</span>
                </button>
              </div>
            </form>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    Final Hisab — Kisne Kisko Kitne Dene Hain
                  </div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                    Total Spend: ₹{totalSpend.toLocaleString('en-IN')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={copySettlementWhatsApp}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                >
                  {copiedSummary ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSummary ? 'Copied!' : 'Copy All'}</span>
                </button>
              </div>

              {settlements.length === 0 ? (
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  Sabka hisab bilkul barabar hai!
                </div>
              ) : (
                <div className="space-y-2">
                  {settlements.map((s, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-white dark:bg-[#101828] border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between text-xs gap-2"
                    >
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {s.from} <span className="text-slate-400">→</span> {s.to}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          ₹{s.amount.toLocaleString('en-IN')}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard
                              ?.writeText(
                                `Hi ${s.from}, ${workspace.tripName} me aapka hisab ₹${s.amount.toLocaleString('en-IN')} (${s.to} ko) baaki hai.`
                              )
                              .catch(() => {});
                            setCopiedRowIdx(idx);
                            setTimeout(() => setCopiedRowIdx(null), 1500);
                          }}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                        >
                          {copiedRowIdx === idx ? 'Copied ✓' : 'Remind'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 space-y-2">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Expense Log ({workspace.expenses.length})
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {workspace.expenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">{exp.title}</div>
                      <div className="text-[11px] text-slate-500">
                        Paid by {exp.paidBy} · Split ({exp.splitAmong.length})
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                        ₹{exp.amountInr.toLocaleString('en-IN')}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateWorkspace({
                            ...workspace,
                            expenses: workspace.expenses.filter((x) => x.id !== exp.id),
                          })
                        }
                        className="text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'plan' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              value={workspace.destination}
              onChange={(e) => updateWorkspace({ ...workspace, destination: e.target.value })}
              placeholder="Destination (e.g., Rishikesh, Goa)"
              className="sm:col-span-2 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="number"
              min={1}
              max={14}
              value={workspace.days}
              onChange={(e) => updateWorkspace({ ...workspace, days: Number(e.target.value) || 3 })}
              placeholder="Days"
              className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
            />
            <select
              value={budgetStyle}
              onChange={(e) => setBudgetStyle(e.target.value)}
              className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
            >
              <option value="Backpacker Budget">Backpacker Budget</option>
              <option value="Mid-Range Family">Mid-Range Family</option>
              <option value="Comfort Luxury">Comfort Luxury</option>
            </select>
          </div>
          <button
            type="button"
            disabled={loadingPlan}
            onClick={generateItinerary}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 text-xs font-semibold min-h-[42px]"
          >
            {loadingPlan ? <Loader2 className="w-4 h-4 animate-spin" /> : <MapPin className="w-4 h-4" />}
            <span>{loadingPlan ? 'Planning Trip...' : 'Generate Day-by-Day Itinerary'}</span>
          </button>
          {planError && <div className="text-xs text-red-500">{planError}</div>}
          {workspace.itineraryMarkdown && (
            <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
              <MarkdownRenderer content={workspace.itineraryMarkdown} />
            </div>
          )}
        </div>
      )}

      {tab === 'pack' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 sm:p-5 space-y-3">
          <div className="flex gap-2">
            <input
              value={newPackItem}
              onChange={(e) => setNewPackItem(e.target.value)}
              placeholder="Add item to pack (e.g., Sunglasses, Sweater)"
              className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={() => {
                if (!newPackItem.trim()) return;
                updateWorkspace({
                  ...workspace,
                  checklist: [
                    ...workspace.checklist,
                    { id: `pk-${Date.now()}`, label: newPackItem.trim(), done: false },
                  ],
                });
                setNewPackItem('');
              }}
              className="rounded-xl bg-blue-600 text-white px-4 h-10 text-xs font-semibold"
            >
              Add Item
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {workspace.checklist.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  updateWorkspace({
                    ...workspace,
                    checklist: workspace.checklist.map((c) =>
                      c.id === item.id ? { ...c, done: !c.done } : c
                    ),
                  })
                }
                className="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-left text-xs"
              >
                {item.done ? (
                  <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className={item.done ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-100'}>
                  {item.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
