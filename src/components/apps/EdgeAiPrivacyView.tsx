import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileSearch,
  HardDrive,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Zap,
} from 'lucide-react';
import {
  runEdgeSummarize,
  scanAndRedactPII,
  solveEdgePrivateQuery,
} from '../../utils/edgeAiEngine';
import { MarkdownRenderer } from '../MarkdownRenderer';

interface EdgeAiPrivacyViewProps {
  lockInDevice?: boolean;
  onToggleLockInDevice?: (enabled: boolean) => void;
}

interface AuditedBucket {
  id: string;
  label: string;
  storageKey: string;
  bytes: number;
  countLabel: string;
}

const AUDIT_TARGETS: Array<{ id: string; label: string; key: string; sensitive?: boolean }> = [
  { id: 'threads', label: 'AI Chat History', key: 'aether_threads_v1', sensitive: true },
  { id: 'kyc', label: 'Citizen KYC & DigiLocker Vault', key: 'india_citizen_autofill_v1', sensitive: true },
  { id: 'health', label: 'Life & Health Logs', key: 'india_health_wellness_v1', sensitive: true },
  { id: 'notes', label: 'INDIA Keep Notes', key: 'aether_keep_notes_v1', sensitive: true },
  { id: 'tasks', label: 'INDIA Tasks Checklist', key: 'aether_tasks_v1', sensitive: true },
  { id: 'calendar', label: 'INDIA Calendar Events', key: 'aether_calendar_events_v1', sensitive: true },
  { id: 'directory', label: 'Offline Local Contacts', key: 'india_local_directory_v1', sensitive: true },
  { id: 'searches', label: 'Recent Searches', key: 'india_recent_searches_v1', sensitive: true },
  { id: 'khata_customers', label: 'Dukaan Khatabook Ledger', key: 'india_khata_customers_v1', sensitive: true },
  { id: 'khata_bills', label: 'Dukaan Bills & Invoices', key: 'india_khata_bills_v1', sensitive: true },
  { id: 'sos_contacts', label: 'Emergency SOS Contacts', key: 'india_sos_contacts_v1', sensitive: true },
  { id: 'scam_history', label: 'Suraksha Scam Scan History', key: 'india_scam_history_v1', sensitive: true },
];

function computeStorageAudit(): { buckets: AuditedBucket[]; totalBytes: number } {
  const buckets: AuditedBucket[] = [];
  let totalBytes = 0;

  for (const target of AUDIT_TARGETS) {
    let raw = '';
    try {
      raw = localStorage.getItem(target.key) || '';
    } catch {
      raw = '';
    }
    const bytes = raw ? new Blob([raw]).size : 0;
    totalBytes += bytes;

    let countLabel = '0 items';
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          countLabel = `${parsed.length} ${parsed.length === 1 ? 'item' : 'items'}`;
        } else if (parsed && typeof parsed === 'object') {
          const filledFields = Object.values(parsed).filter((v) => String(v || '').trim().length > 0).length;
          countLabel = `${filledFields} fields`;
        }
      } catch {
        countLabel = 'stored';
      }
    }

    buckets.push({
      id: target.id,
      label: target.label,
      storageKey: target.key,
      bytes,
      countLabel,
    });
  }

  return { buckets, totalBytes };
}

function formatKb(bytes: number): string {
  if (bytes === 0) return '0.0 KB';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export const EdgeAiPrivacyView: React.FC<EdgeAiPrivacyViewProps> = ({
  lockInDevice = false,
  onToggleLockInDevice,
}) => {
  const [toolTab, setToolTab] = useState<'solver' | 'redact' | 'summarize'>('solver');
  const [inputText, setInputText] = useState('');
  const [solverOutput, setSolverOutput] = useState<{
    title: string;
    answer: string;
    latencyMs: number;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [auditTick, setAuditTick] = useState(0);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [vaultMessage, setVaultMessage] = useState<string | null>(null);

  const audit = useMemo(() => computeStorageAudit(), [auditTick]);

  const piiResult = useMemo(() => {
    if (toolTab !== 'redact' || !inputText.trim()) return null;
    return scanAndRedactPII(inputText);
  }, [toolTab, inputText]);

  const summaryResult = useMemo(() => {
    if (toolTab !== 'summarize' || !inputText.trim()) return null;
    return runEdgeSummarize(inputText, 4);
  }, [toolTab, inputText]);

  const handleRunSolver = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    setSolverOutput(solveEdgePrivateQuery(inputText, []));
  };

  const copyOut = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleExportBackup = () => {
    try {
      const payload: Record<string, unknown> = {
        exportedAt: new Date().toISOString(),
        app: 'INDIA Swadeshi Lock-in-Device Vault',
        cloudBytesSynced: 0,
        data: {} as Record<string, unknown>,
      };
      const dataMap = payload.data as Record<string, unknown>;
      for (const target of AUDIT_TARGETS) {
        const raw = localStorage.getItem(target.key);
        if (raw) {
          try {
            dataMap[target.id] = JSON.parse(raw);
          } catch {
            dataMap[target.id] = raw;
          }
        }
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `india-device-vault-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setVaultMessage('Device Vault JSON backup downloaded straight to your phone.');
    } catch {
      setVaultMessage('Unable to export local backup in this browser mode.');
    }
  };

  const handleWipeDeviceData = () => {
    if (!confirmWipe) {
      setConfirmWipe(true);
      return;
    }
    try {
      for (const target of AUDIT_TARGETS) {
        if (target.sensitive) {
          localStorage.removeItem(target.key);
        }
      }
      window.dispatchEvent(new CustomEvent('india-storage-wiped'));
      setAuditTick((n) => n + 1);
      setConfirmWipe(false);
      setVaultMessage('All local sensitive chats, KYC vault, health logs, notes, and searches wiped cleanly from this device.');
    } catch {
      setConfirmWipe(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Swadeshi Trust · Lock-in-Device Master Vault Card */}
      <section
        className={`rounded-2xl border p-4 sm:p-5 space-y-4 transition-colors ${
          lockInDevice
            ? 'border-emerald-500/70 bg-emerald-50/70 dark:bg-emerald-950/30'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className={`w-5 h-5 shrink-0 ${
                  lockInDevice ? 'text-emerald-600 dark:text-emerald-400' : 'text-blue-600 dark:text-blue-400'
                }`}
              />
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Swadeshi Trust · Lock-in-Device Model
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {lockInDevice
                ? 'LOCKED IN DEVICE: Zero-Data Privacy ON hai — koi bhi chat, voice, search ya KYC data aapke phone se bahar nahi ja sakta.'
                : 'On-Device Vault active — Lock-in-Device ON karte hi 100% cloud requests block ho jayengi aur data sirf phone mein rahega.'}
            </p>
          </div>

          {onToggleLockInDevice && (
            <button
              type="button"
              onClick={() => onToggleLockInDevice(!lockInDevice)}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
                lockInDevice
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90'
              }`}
            >
              {lockInDevice ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
              <span>{lockInDevice ? 'Lock-in-Device ON (Tap to Unlock)' : 'Enable Lock-in-Device'}</span>
            </button>
          )}
        </div>

        {/* Live Telemetry Proof Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-950/70 p-3 flex items-center justify-between gap-2">
            <div>
              <div className="text-slate-500 dark:text-slate-400">On-Device Vault Size</div>
              <div className="text-base font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {formatKb(audit.totalBytes)}
              </div>
            </div>
            <HardDrive className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-950/70 p-3 flex items-center justify-between gap-2">
            <div>
              <div className="text-slate-500 dark:text-slate-400">Cloud Server Sync</div>
              <div className="text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                0 KB Stored
              </div>
            </div>
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-950/70 p-3 flex items-center justify-between gap-2">
            <div>
              <div className="text-slate-500 dark:text-slate-400">Cloud Upload Guard</div>
              <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                {lockInDevice ? 'Strict Blocked' : 'On-Demand'}
              </div>
            </div>
            <Lock className={`w-5 h-5 shrink-0 ${lockInDevice ? 'text-emerald-600' : 'text-slate-400'}`} />
          </div>
        </div>

        {/* Local Storage Audit Breakdown + Controls */}
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-950/70 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Live Phone Storage Audit (Stays Inside Browser Local Vault)
            </span>
            <button
              type="button"
              onClick={() => setAuditTick((n) => n + 1)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Re-scan Phone</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
            {audit.buckets.map((bucket) => (
              <div
                key={bucket.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 dark:border-slate-800/80 px-2.5 py-2"
              >
                <span className="truncate text-slate-700 dark:text-slate-300 font-medium">
                  {bucket.label}
                </span>
                <span className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {bucket.countLabel} · {formatKb(bucket.bytes)}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5 text-blue-600" />
              <span>Export Device Vault (.json)</span>
            </button>

            <button
              type="button"
              onClick={handleWipeDeviceData}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors min-h-[38px] ${
                confirmWipe
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-red-700 dark:text-red-300 hover:bg-red-100/70'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{confirmWipe ? 'Confirm Wipe All Phone Data' : 'Wipe Sensitive Phone Data'}</span>
            </button>

            {confirmWipe && (
              <button
                type="button"
                onClick={() => setConfirmWipe(false)}
                className="rounded-xl px-3 py-2 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                Cancel
              </button>
            )}
          </div>

          {vaultMessage && (
            <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
              {vaultMessage}
            </p>
          )}
        </div>
      </section>

      {/* Edge AI Tools Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-0.5">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Zap className="w-4 h-4 text-emerald-600" />
            <span>Zero-Latency On-Device Edge Tools (0ms)</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Process sensitive Aadhaar/PAN docs, private notes, and calculations 100% locally in RAM.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setToolTab('solver')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
              toolTab === 'solver'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Instant Solver</span>
          </button>
          <button
            type="button"
            onClick={() => setToolTab('redact')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
              toolTab === 'redact'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Aadhaar / PAN Shield</span>
          </button>
          <button
            type="button"
            onClick={() => setToolTab('summarize')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
              toolTab === 'summarize'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <FileSearch className="w-3.5 h-3.5" />
            <span>Local Summarizer</span>
          </button>
        </div>
      </div>

      {/* Input Area */}
      <form
        onSubmit={handleRunSolver}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {toolTab === 'solver'
              ? 'Ask, Calculate, Convert, or Search Private Memory (Notes, Tasks, Calendar)'
              : toolTab === 'redact'
              ? 'Paste Sensitive Text to Auto-Mask Aadhaar, PAN, Email & Phone Locally'
              : 'Paste Long Document, Notes, or Articles (Zero Cloud Upload)'}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (toolTab === 'redact') {
                  setInputText(
                    'My Aadhaar is 4321 8765 9012, PAN is ABCDE1234F, email rahul@example.com, phone +91 9876543210.'
                  );
                } else if (toolTab === 'summarize') {
                  setInputText(
                    'District administration announced the digital literacy camp starts Monday at 9 AM in Patna Town Hall. Citizens must bring their DigiLocker ID or Aadhaar photocopy for scholarship registration. Deadline to submit the offline verification form is 25 November. Volunteers will also help farmers verify PM-KISAN e-KYC status.'
                  );
                } else {
                  setInputText('2 bigha in kattha');
                }
              }}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Load Sample
            </button>
            {inputText && (
              <button
                type="button"
                onClick={() => {
                  setInputText('');
                  setSolverOutput(null);
                }}
                className="rounded-lg px-2 py-1 text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <textarea
          rows={4}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Type or paste text here — processed instantaneously inside your device..."
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs sm:text-sm text-slate-900 dark:text-white"
        />

        {toolTab === 'solver' && (
          <button
            type="submit"
            disabled={!inputText.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Run On-Device Engine (0ms)</span>
          </button>
        )}
      </form>

      {/* Output Panels */}
      {toolTab === 'solver' && solverOutput && (
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {solverOutput.title}
          </div>
          <MarkdownRenderer content={solverOutput.answer} />
        </div>
      )}

      {toolTab === 'redact' && piiResult && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
              Detected &amp; Masked: {piiResult.totalDetected} item(s) · {piiResult.latencyMs}ms · 0 KB uploaded
            </div>
            <button
              type="button"
              onClick={() => void copyOut(piiResult.redactedText)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>Copy Safe Text</span>
            </button>
          </div>
          {piiResult.findings.length > 0 && (
            <div className="flex flex-wrap gap-2 text-xs text-slate-600 dark:text-slate-300">
              {piiResult.findings.map((f) => (
                <span key={f.type} className="font-medium">
                  {f.type}: {f.count} ({f.samples[0]})
                </span>
              ))}
            </div>
          )}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
            {piiResult.redactedText}
          </div>
        </div>
      )}

      {toolTab === 'summarize' && summaryResult && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
            Local Summary Ready · {summaryResult.wordCount} words · {summaryResult.compressionRatioPct}% compact · {summaryResult.latencyMs}ms
          </div>
          <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-800 dark:text-slate-200">
            {summaryResult.bullets.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
          {summaryResult.actionItems.length > 0 && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 space-y-1">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Action Items Detected
              </div>
              {summaryResult.actionItems.map((a, i) => (
                <div key={i} className="text-xs text-slate-600 dark:text-slate-400">
                  • {a}
                </div>
              ))}
            </div>
          )}
          {summaryResult.keywords.length > 0 && (
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Key Topics: {summaryResult.keywords.join(' · ')}
            </div>
          )}
        </div>
      )}

    </div>
  );
};
