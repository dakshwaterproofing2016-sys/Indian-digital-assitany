import React, { useEffect, useState } from 'react';
import {
  Calendar,
  KeyRound,
  Loader2,
  Lock,
  Play,
  Plus,
  ShieldCheck,
  Trash2,
  Unlock,
  Wrench,
  X,
} from 'lucide-react';
import { DailyFeature } from '../types/aether';
import { resilientJsonFetch } from '../utils/resilientFetch';

interface DailyToolsViewProps {
  onRunToolInChat: (title: string, prompt: string) => void;
}

const FOUNDER_TOKEN_KEY = 'india_founder_token_v1';
const FEATURES_CACHE_KEY = 'aether_daily_features_cache';

function safeReadToken(): string {
  try {
    return localStorage.getItem(FOUNDER_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

function safeSaveToken(token: string): void {
  try {
    if (token) {
      localStorage.setItem(FOUNDER_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(FOUNDER_TOKEN_KEY);
    }
  } catch {
    // Ignore restricted WebView storage errors
  }
}

function safeReadCache(): DailyFeature[] {
  try {
    const raw = localStorage.getItem(FEATURES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DailyFeature[]) : [];
  } catch {
    return [];
  }
}

function safeWriteCache(features: DailyFeature[]): void {
  try {
    localStorage.setItem(FEATURES_CACHE_KEY, JSON.stringify(features));
  } catch {
    // Ignore storage errors
  }
}

export const DailyToolsView: React.FC<DailyToolsViewProps> = ({ onRunToolInChat }) => {
  const [features, setFeatures] = useState<DailyFeature[]>([]);
  const [todayDate, setTodayDate] = useState<string>('');
  const [selectedFeature, setSelectedFeature] = useState<DailyFeature | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [customGoal, setCustomGoal] = useState('');
  const [loading, setLoading] = useState(true);
  const [synthesizing, setSynthesizing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [founderToken, setFounderToken] = useState<string>(() => safeReadToken());
  const [founderConfigured, setFounderConfigured] = useState<boolean>(true);
  const [isFounder, setIsFounder] = useState<boolean>(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [ownerEmailInput, setOwnerEmailInput] = useState('');
  const [passkeyInput, setPasskeyInput] = useState('');
  const [newPasskeyInput, setNewPasskeyInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [changeMode, setChangeMode] = useState(false);

  const loadFeatures = async (tokenOverride?: string) => {
    setLoading(true);
    setError(null);
    const activeToken = tokenOverride !== undefined ? tokenOverride : founderToken;
    try {
      const data = await resilientJsonFetch<{
        today: string;
        todayFeature: DailyFeature;
        features: DailyFeature[];
        founderConfigured?: boolean;
        isFounder?: boolean;
      }>(
        '/api/daily-feature/today',
        {
          headers: activeToken ? { 'x-founder-token': activeToken } : {},
        },
        2,
        30000
      );

      setTodayDate(data.today);
      setFeatures(data.features || []);
      setSelectedFeature((prev) => {
        if (prev && data.features?.some((f) => f.id === prev.id)) return prev;
        return data.todayFeature || data.features?.[0] || null;
      });
      setFounderConfigured(Boolean(data.founderConfigured));
      const verified = Boolean(data.isFounder);
      setIsFounder(verified);
      if (!verified && activeToken) {
        safeSaveToken('');
        setFounderToken('');
      }
      safeWriteCache(data.features || []);
    } catch (err) {
      const cached = safeReadCache();
      if (cached.length > 0) {
        setFeatures(cached);
        setSelectedFeature(cached[0] || null);
      }
      setError(err instanceof Error ? err.message : 'Could not fetch daily features.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFeatures();
  }, []);

  useEffect(() => {
    if (!selectedFeature) return;
    const defaults: Record<string, string> = {};
    for (const inp of selectedFeature.inputs) {
      defaults[inp.name] = inp.options?.[0] || '';
    }
    setFormValues(defaults);
  }, [selectedFeature?.id]);

  const handleSynthesize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFounder || !founderToken) {
      setAuthModalOpen(true);
      return;
    }
    setSynthesizing(true);
    setError(null);
    try {
      const data = await resilientJsonFetch<{
        feature: DailyFeature;
        features: DailyFeature[];
      }>(
        '/api/daily-feature/synthesize',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-founder-token': founderToken,
          },
          body: JSON.stringify({ goal: customGoal }),
        },
        1,
        40000
      );
      setFeatures(data.features);
      setSelectedFeature(data.feature);
      setCustomGoal('');
      safeWriteCache(data.features);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to synthesize new feature right now.';
      if (msg.toLowerCase().includes('founder')) {
        setIsFounder(false);
        setFounderToken('');
        safeSaveToken('');
      }
      setError(msg);
    } finally {
      setSynthesizing(false);
    }
  };

  const handleDeleteFeature = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isFounder || !founderToken) return;
    try {
      const data = await resilientJsonFetch<{ ok: boolean; features: DailyFeature[] }>(
        `/api/daily-feature/${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: { 'x-founder-token': founderToken },
        },
        0,
        15000
      );
      setFeatures(data.features);
      if (selectedFeature?.id === id) {
        setSelectedFeature(data.features[0] || null);
      }
      safeWriteCache(data.features);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove feature.');
    }
  };

  const handleFounderAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);

    try {
      if (changeMode && isFounder) {
        const res = await resilientJsonFetch<{ ok: boolean; token: string }>(
          '/api/founder/change-passkey',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-founder-token': founderToken,
            },
            body: JSON.stringify({
              currentPasskey: passkeyInput,
              newPasskey: newPasskeyInput,
            }),
          },
          0,
          15000
        );
        setFounderToken(res.token);
        safeSaveToken(res.token);
        setPasskeyInput('');
        setNewPasskeyInput('');
        setChangeMode(false);
        setAuthModalOpen(false);
        return;
      }

      if (!founderConfigured) {
        const res = await resilientJsonFetch<{ ok: boolean; token: string }>(
          '/api/founder/setup',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ownerEmail: ownerEmailInput,
              passkey: passkeyInput,
            }),
          },
          0,
          15000
        );
        setFounderConfigured(true);
        setIsFounder(true);
        setFounderToken(res.token);
        safeSaveToken(res.token);
        setOwnerEmailInput('');
        setPasskeyInput('');
        setAuthModalOpen(false);
        return;
      }

      const res = await resilientJsonFetch<{ ok: boolean; token: string }>(
        '/api/founder/unlock',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passkey: passkeyInput }),
        },
        0,
        15000
      );
      setIsFounder(true);
      setFounderToken(res.token);
      safeSaveToken(res.token);
      setPasskeyInput('');
      setAuthModalOpen(false);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLockFounder = () => {
    setIsFounder(false);
    setFounderToken('');
    safeSaveToken('');
    setChangeMode(false);
  };

  const handleExecuteWorkflow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFeature) return;
    let prompt = selectedFeature.promptTemplate;
    for (const inp of selectedFeature.inputs) {
      const val = formValues[inp.name]?.trim() || inp.placeholder || 'General';
      prompt = prompt.replaceAll(`{{${inp.name}}}`, val);
    }
    onRunToolInChat(selectedFeature.title, prompt);
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6 pb-28 md:pb-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Daily Self-Evolving Tools
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              INDIA automatically builds one new working capability every day{todayDate ? ` (${todayDate})` : ''}. Pick any tool below to run it instantly.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isFounder ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setChangeMode(true);
                    setAuthError(null);
                    setPasskeyInput('');
                    setNewPasskeyInput('');
                    setAuthModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px] whitespace-nowrap shrink-0"
                >
                  <KeyRound className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Passkey</span>
                </button>
                <button
                  type="button"
                  onClick={handleLockFounder}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 min-h-[40px] whitespace-nowrap shrink-0"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Founder Active · Lock</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setChangeMode(false);
                  setAuthError(null);
                  setAuthModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-blue-500/60 hover:text-slate-900 dark:hover:text-white min-h-[40px] whitespace-nowrap shrink-0"
                title="Founder-only tool builder access"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Founder Access</span>
              </button>
            )}
          </div>
        </div>

        {/* Founder-only Feature Builder */}
        {isFounder && (
          <form
            onSubmit={handleSynthesize}
            className="rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-slate-900 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 text-xs text-blue-600 dark:text-blue-400 font-medium">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                <span>Founder Feature Builder (Private to Owner)</span>
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={customGoal}
                onChange={(e) => setCustomGoal(e.target.value)}
                placeholder="Describe a new feature to add right now (e.g. GST & Profit Calculator)..."
                className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                disabled={synthesizing}
                className="h-11 px-4 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                {synthesizing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                <span>{synthesizing ? 'Building Feature...' : 'Add Feature Now'}</span>
              </button>
            </div>
          </form>
        )}

        {error && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
            <div className="lg:col-span-5 h-64 rounded-2xl bg-slate-200 dark:bg-slate-800" />
            <div className="lg:col-span-7 h-64 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-2.5">
              <h2 className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Installed Capabilities ({features.length})
              </h2>
              <div className="space-y-2">
                {features.map((feat) => {
                  const isActive = selectedFeature?.id === feat.id;
                  return (
                    <div
                      key={feat.id}
                      onClick={() => setSelectedFeature(feat)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedFeature(feat);
                        }
                      }}
                      className={`w-full text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                        isActive
                          ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-blue-600 dark:text-blue-400">{feat.category}</span>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Calendar className="w-3 h-3" />
                            <span>{feat.date}</span>
                          </span>
                          {isFounder && features.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => void handleDeleteFeature(feat.id, e)}
                              className="p-1 rounded-md text-slate-400 hover:text-red-500 transition-colors"
                              aria-label={`Remove ${feat.title}`}
                              title="Remove feature"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                        {feat.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                        {feat.summary}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7">
              {selectedFeature ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
                  <div className="space-y-1 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <Wrench className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>{selectedFeature.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Added {selectedFeature.date}</span>
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                      {selectedFeature.title}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      {selectedFeature.summary}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {selectedFeature.howItHelps}
                    </p>
                  </div>

                  {selectedFeature.mode === 'interactive_widget' && selectedFeature.htmlWidget ? (
                    <div className="space-y-3">
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white">
                        <iframe
                          title={selectedFeature.title}
                          sandbox="allow-scripts"
                          srcDoc={selectedFeature.htmlWidget}
                          className="w-full h-[360px] border-0"
                        />
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleExecuteWorkflow} className="space-y-4">
                      {selectedFeature.inputs.map((inp) => (
                        <div key={inp.name} className="space-y-1.5">
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            {inp.label}
                          </label>
                          {inp.type === 'select' && inp.options && inp.options.length > 0 ? (
                            <select
                              value={formValues[inp.name] ?? inp.options[0]}
                              onChange={(e) =>
                                setFormValues((prev) => ({ ...prev, [inp.name]: e.target.value }))
                              }
                              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                            >
                              {inp.options.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type={inp.type === 'number' ? 'number' : 'text'}
                              value={formValues[inp.name] ?? ''}
                              onChange={(e) =>
                                setFormValues((prev) => ({ ...prev, [inp.name]: e.target.value }))
                              }
                              placeholder={inp.placeholder}
                              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          )}
                        </div>
                      ))}

                      <button
                        type="submit"
                        className="w-full sm:w-auto h-11 px-5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors inline-flex items-center justify-center gap-2"
                      >
                        <Play className="w-4 h-4" />
                        <span>Run Tool with Live AI</span>
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
                  Select a tool from the list to run it.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Founder Verification / Passkey Modal */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleFounderAuthSubmit}
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {changeMode
                    ? 'Change Founder Passkey'
                    : founderConfigured
                    ? 'Founder Access Only'
                    : 'Set Founder Passkey'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {changeMode
                    ? 'Enter your current passkey and choose a new private passkey.'
                    : founderConfigured
                    ? 'Enter your private founder passkey to add or manage daily features.'
                    : 'Verify your owner email once and create a private passkey so only you can add features.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white min-w-[40px] min-h-[40px] flex items-center justify-center"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!founderConfigured && !changeMode && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Owner Email Verification
                </label>
                <input
                  type="email"
                  required
                  value={ownerEmailInput}
                  onChange={(e) => setOwnerEmailInput(e.target.value)}
                  placeholder="Enter founder email"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {changeMode
                  ? 'Current Passkey'
                  : founderConfigured
                  ? 'Founder Passkey'
                  : 'Create Secret Passkey (min 4 chars)'}
              </label>
              <input
                type="password"
                required
                minLength={4}
                value={passkeyInput}
                onChange={(e) => setPasskeyInput(e.target.value)}
                placeholder="Enter passkey..."
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {changeMode && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  New Passkey (min 4 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={newPasskeyInput}
                  onChange={(e) => setNewPasskeyInput(e.target.value)}
                  placeholder="Enter new passkey..."
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            {authError && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full h-11 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2"
            >
              {authBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              <span>
                {changeMode
                  ? 'Update Passkey'
                  : founderConfigured
                  ? 'Unlock Founder Controls'
                  : 'Save & Unlock'}
              </span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
