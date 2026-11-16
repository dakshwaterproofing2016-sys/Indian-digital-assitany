import React, { useEffect, useState } from 'react';
import { Activity, CheckCircle2, Loader2, RefreshCw, ShieldAlert, Trash2, Wrench } from 'lucide-react';
import { SelfHealLogEntry } from '../types/aether';
import { resilientJsonFetch } from '../utils/resilientFetch';
import { clearHealLogs } from '../utils/storage';
import { MarkdownRenderer } from './MarkdownRenderer';

interface DiagnosticsViewProps {
  logs: SelfHealLogEntry[];
  onRefreshLogs: () => void;
  onAddLog: (entry: SelfHealLogEntry) => void;
}

interface HealthResponse {
  ok: boolean;
  service: string;
  model: string;
  geminiConfigured: boolean;
  timestamp: string;
}

interface HealResult {
  diagnosis: string;
  autoAction: string;
  userGuidance: string;
  fixedCodeSnippet?: string;
}

export const DiagnosticsView: React.FC<DiagnosticsViewProps> = ({
  logs,
  onRefreshLogs,
  onAddLog,
}) => {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [checking, setChecking] = useState(false);
  const [errorInput, setErrorInput] = useState('');
  const [fixing, setFixing] = useState(false);
  const [healResult, setHealResult] = useState<HealResult | null>(null);

  const runHealthCheck = async () => {
    setChecking(true);
    try {
      const res = await resilientJsonFetch<HealthResponse>('/api/health', {}, 1, 10000);
      setHealth(res);
    } catch (err) {
      onAddLog({
        id: `heal-${Date.now()}`,
        timestamp: Date.now(),
        source: 'Health Probe',
        errorMessage: err instanceof Error ? err.message : 'Server unreachable',
        actionTaken: 'Switched client to offline-resilient mode and preserved local threads.',
        resolved: true,
      });
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    void runHealthCheck();
  }, []);

  const handleSolveError = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!errorInput.trim()) return;
    setFixing(true);
    setHealResult(null);
    try {
      const res = await resilientJsonFetch<HealResult>(
        '/api/self-heal',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            errorMessage: errorInput.trim(),
            component: 'UserDiagnosticRequest',
          }),
        },
        1,
        25000
      );
      setHealResult(res);
      onAddLog({
        id: `heal-${Date.now()}`,
        timestamp: Date.now(),
        source: 'Auto-Fix Solver',
        errorMessage: errorInput.trim().slice(0, 120),
        actionTaken: res.diagnosis,
        resolved: true,
      });
    } catch (err) {
      setHealResult({
        diagnosis: err instanceof Error ? err.message : 'Diagnosis fallback activated.',
        autoAction: 'none',
        userGuidance: 'Try checking your network connection and retrying.',
      });
    } finally {
      setFixing(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6 pb-28 md:pb-10">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Self-Healing &amp; Diagnostics
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Automatic crash isolation, storage repair, API fallback recovery, and instant error solver.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void runHealthCheck()}
            disabled={checking}
            className="h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>Run Health Check</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Activity className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Engine Connection</span>
            </div>
            <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
              {health?.ok ? 'Connected & Ready' : checking ? 'Checking...' : 'Offline Fallback'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>AI Core Status</span>
            </div>
            <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
              {health?.geminiConfigured ? 'INDIA AI Core Active' : 'Pending Secret'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Auto-Repairs Logged</span>
            </div>
            <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
              {logs.length}
            </p>
          </div>
        </div>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Wrench className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Instant Error &amp; Code Auto-Fixer</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Paste any error message, stack trace, or broken code snippet and INDIA will diagnose and repair it.
            </p>
          </div>

          <form onSubmit={handleSolveError} className="space-y-3">
            <textarea
              rows={3}
              value={errorInput}
              onChange={(e) => setErrorInput(e.target.value)}
              placeholder="Paste an error message, console stack trace, or broken code here..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={fixing || !errorInput.trim()}
              className="h-11 px-5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              {fixing && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{fixing ? 'Diagnosing & Fixing...' : 'Diagnose & Fix Error'}</span>
            </button>
          </form>

          {healResult && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                {healResult.diagnosis}
              </p>
              <p className="text-sm text-slate-700 dark:text-slate-300">{healResult.userGuidance}</p>
              {healResult.fixedCodeSnippet && (
                <MarkdownRenderer content={`\`\`\`\n${healResult.fixedCodeSnippet}\n\`\`\``} />
              )}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Self-Healing Event History
            </h2>
            {logs.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  clearHealLogs();
                  onRefreshLogs();
                }}
                className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Log</span>
              </button>
            )}
          </div>

          {logs.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              No errors encountered — all systems running smoothly. Any future runtime or network hiccup is automatically caught and logged here.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              {logs.map((entry) => (
                <div key={entry.id} className="p-4 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-900 dark:text-slate-200">
                      {entry.source}
                    </span>
                    <span className="tabular-nums">
                      {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-xs font-mono text-amber-700 dark:text-amber-300 break-words">
                    {entry.errorMessage}
                  </p>
                  <p className="text-xs text-emerald-700 dark:text-emerald-400">
                    Recovered: {entry.actionTaken}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
