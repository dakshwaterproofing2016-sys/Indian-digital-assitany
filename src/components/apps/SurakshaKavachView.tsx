import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Link2,
  Loader2,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { LanguagePreference } from '../../types/aether';
import { resilientJsonFetch } from '../../utils/resilientFetch';

interface SurakshaKavachViewProps {
  language: LanguagePreference;
  lockInDevice?: boolean;
}

interface ScamScanResult {
  id: string;
  inputPreview: string;
  riskLevel: 'safe' | 'suspicious' | 'high_danger';
  riskScore: number;
  scamCategory: string;
  redFlags: string[];
  userAdvice: string;
  reportDraft: string;
  scannedAt: number;
}

const HISTORY_KEY = 'india_scam_history_v1';

const SAMPLE_MESSAGES = [
  {
    label: 'Fake KYC / Bank Block',
    text: 'Dear Customer your SBI YONO KYC is expired today. Update immediately at http://sbi-kyc-verify-now.xyz/login or account will be blocked tonight.',
  },
  {
    label: 'UPI Collect PIN Fraud',
    text: 'Bhai OLX par saman kharidne ke liye main QR bhej raha hoon, scan karke 5000 par apna UPI PIN daalo, paise aapke account mein aa jayenge.',
  },
  {
    label: 'Electricity Cut Threat',
    text: 'URGENT: Your electricity power will be disconnected tonight 9:30 PM because previous month bill not updated. Call officer 98210XXXXX immediately.',
  },
  {
    label: 'Safe Official Alert',
    text: 'Your Indane LPG refill request Ref 884210 is confirmed. Delivery expected within 2 days. Never share OTP with anyone.',
  },
];

function safeReadHistory(): ScamScanResult[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeWriteHistory(items: ScamScanResult[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 12)));
  } catch {
    // ignore storage errors
  }
}

function runLocalScamHeuristics(rawText: string): ScamScanResult {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const flags: string[] = [];
  let score = 5;
  let category = 'Likely Safe Message';

  if (/\b(kyc|pan\s*update|account\s*(?:will\s*be\s*)?block|yono|suspended|deactivate)\b/i.test(lower)) {
    score += 38;
    category = 'Fake KYC / Bank Suspension Trap';
    flags.push('Account block ya KYC expiry ka darr dikhaya ja raha hai (Banks link se KYC nahi maangte).');
  }
  if (/\b(upi\s*pin|scan.*receive|paise\s*(?:aayenge|lene)|collect\s*request|enter\s*pin\s*to\s*(?:get|receive))\b/i.test(lower)) {
    score += 50;
    category = 'UPI Receive-Money PIN Scam';
    flags.push('Paise lene (receive karne) ke liye KABHI bhi UPI PIN ya QR scan nahi lagta!');
  }
  if (/\b(electricity|bijli|power\s*(?:will\s*be\s*)?disconnect|meter\s*update)\b/i.test(lower) && /\b(call|tonight|9:30|immediately)\b/i.test(lower)) {
    score += 45;
    category = 'Fake Bijli Bill Disconnection Scam';
    flags.push('Raat ko bijli kaatne ki dhamki aur personal mobile number par call karne ko kaha gaya hai.');
  }
  if (/\.(xyz|top|tk|ml|ga|cf|club|vip|apk)\b|bit\.ly|tinyurl|t\.co/i.test(lower)) {
    score += 35;
    if (category === 'Likely Safe Message') category = 'Suspicious Unverified Link / APK';
    flags.push('Unknown, shortened ya risky domain (.xyz / .apk / shortener) shaamil hai.');
  }
  if (/\b(lottery|kbc|prize|winner|jackpot|crore|gift\s*won|free\s*iphone|5g\s*recharge\s*free)\b/i.test(lower)) {
    score += 45;
    category = 'Fake Lottery / Free Recharge Scam';
    flags.push('Bina khele inaam, lottery ya free recharge ka lalach diya gaya hai.');
  }
  if (/\b(customs|parcel|fedex|drugs|police\s*arrest|digital\s*arrest|trai\s*block)\b/i.test(lower)) {
    score += 48;
    category = 'Digital Arrest / Fake Customs Extortion';
    flags.push('Police/TRAI/Customs ke naam par darane wala extortion pattern mila hai.');
  }
  if (/\b(part\s*time\s*job|daily\s*income|telegram\s*task|like\s*video\s*earn)\b/i.test(lower)) {
    score += 40;
    category = 'Telegram Task / Fake Job Scam';
    flags.push('Ghar baithe asaan task se rozana kamai ka task-scam pattern mila hai.');
  }

  const hasOfficialGov = /\.(gov\.in|nic\.in)\b/i.test(lower);
  if (hasOfficialGov && flags.length === 0) {
    score = Math.max(0, score - 5);
  }

  const clamped = Math.min(99, score);
  const riskLevel: ScamScanResult['riskLevel'] =
    clamped >= 60 ? 'high_danger' : clamped >= 30 ? 'suspicious' : 'safe';

  if (flags.length === 0) {
    flags.push('Koi bada phishing, fake KYC ya UPI trap keyword nahi mila — phir bhi OTP/PIN kabhi share na karein.');
  }

  const userAdvice =
    riskLevel === 'high_danger'
      ? 'KHATRA: Is link par click mat karein, na hi kisi number par call karein aur na hi UPI PIN/OTP daalein. Number turant block karein aur 1930 par report karein.'
      : riskLevel === 'suspicious'
      ? 'SAVDHAAN: Ye message sandigdh lag raha hai. Official bank app ya .gov.in website par jaakar khud verify karein.'
      : 'SURAKSHIT: Koi obvious scam pattern nahi mila. Hamesha dhyan rakhein ki kisi anjaan ko OTP/PIN nahi dena hai.';

  const reportDraft = `Cyber Fraud Alert Report (For 1930 / cybercrime.gov.in):
Category: ${category}
Risk Score: ${clamped}/100
Suspicious Content: "${text.slice(0, 260)}"
Flags Detected: ${flags.join(' | ')}
Action Requested: Please block sender number/domain and flag for financial fraud prevention.`;

  return {
    id: `scan-${Date.now()}`,
    inputPreview: text.slice(0, 120),
    riskLevel,
    riskScore: clamped,
    scamCategory: category,
    redFlags: flags,
    userAdvice,
    reportDraft,
    scannedAt: Date.now(),
  };
}

export const SurakshaKavachView: React.FC<SurakshaKavachViewProps> = ({
  language,
  lockInDevice = false,
}) => {
  const [inputText, setInputText] = useState('');
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<ScamScanResult | null>(null);
  const [history, setHistory] = useState<ScamScanResult[]>(() => safeReadHistory());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleScan = async (textOverride?: string) => {
    const target = (textOverride ?? inputText).trim();
    if (!target || scanning) return;

    if (textOverride) setInputText(textOverride);
    setScanning(true);

    // Always run instant local heuristic check first (works offline + Lock-in-Device!)
    let finalResult = runLocalScamHeuristics(target);

    if (!lockInDevice && navigator.onLine) {
      try {
        const aiRes = await resilientJsonFetch<{
          fallbackRequired?: boolean;
          riskLevel?: 'safe' | 'suspicious' | 'high_danger';
          riskScore?: number;
          scamCategory?: string;
          redFlags?: string[];
          userAdvice?: string;
          reportDraft?: string;
        }>(
          '/api/security/scan-scam',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: target, language }),
          },
          0,
          10000
        );

        if (!aiRes.fallbackRequired && aiRes.scamCategory && Array.isArray(aiRes.redFlags)) {
          finalResult = {
            ...finalResult,
            riskLevel:
              aiRes.riskLevel === 'high_danger' || aiRes.riskLevel === 'suspicious' || aiRes.riskLevel === 'safe'
                ? aiRes.riskLevel
                : finalResult.riskLevel,
            riskScore:
              typeof aiRes.riskScore === 'number'
                ? Math.max(finalResult.riskScore, Math.min(100, aiRes.riskScore))
                : finalResult.riskScore,
            scamCategory: aiRes.scamCategory,
            redFlags: aiRes.redFlags.length > 0 ? aiRes.redFlags : finalResult.redFlags,
            userAdvice: aiRes.userAdvice || finalResult.userAdvice,
            reportDraft: aiRes.reportDraft || finalResult.reportDraft,
          };
        }
      } catch {
        // Local heuristic result already ready
      }
    }

    setResult(finalResult);
    const updated = [finalResult, ...history].slice(0, 10);
    setHistory(updated);
    safeWriteHistory(updated);
    setScanning(false);
  };

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/80 bg-white/90 dark:bg-[#0D1528]/82 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Suraksha Kavach · Cyber Scam &amp; Link Shield
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Koi bhi SMS, WhatsApp link, ya UPI message paste karein — turant scam check aur 1930 report draft paayein.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="tel:1930"
              className="h-9 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Call 1930 Fraud Helpline</span>
            </a>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_MESSAGES.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => void handleScan(s.text)}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-blue-500 transition-colors"
            >
              Test: {s.label}
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          <textarea
            rows={3}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Suspicious SMS, WhatsApp forward, unknown link (.xyz/.apk) ya UPI request yahan paste karein..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
              <Link2 className="w-3.5 h-3.5" />
              <span>Works 100% offline &amp; Lock-in-Device safe</span>
            </span>
            <button
              type="button"
              onClick={() => void handleScan()}
              disabled={!inputText.trim() || scanning}
              className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldAlert className="w-4 h-4" />}
              <span>{scanning ? 'Scanning...' : 'Scan for Scam'}</span>
            </button>
          </div>
        </div>

        {result && (
          <div
            className={`rounded-2xl border p-4 space-y-3 ${
              result.riskLevel === 'high_danger'
                ? 'border-red-300 dark:border-red-900/70 bg-red-50/90 dark:bg-red-950/35'
                : result.riskLevel === 'suspicious'
                ? 'border-amber-300 dark:border-amber-900/70 bg-amber-50/90 dark:bg-amber-950/35'
                : 'border-emerald-300 dark:border-emerald-900/70 bg-emerald-50/90 dark:bg-emerald-950/35'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {result.riskLevel === 'high_danger' ? (
                  <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
                ) : result.riskLevel === 'suspicious' ? (
                  <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                )}
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  {result.scamCategory}
                </span>
              </div>
              <span className="text-xs font-bold tabular-nums px-2.5 py-1 rounded-lg bg-white/80 dark:bg-slate-900 text-slate-900 dark:text-white">
                Risk Score: {result.riskScore}/100
              </span>
            </div>

            <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100">
              {result.userAdvice}
            </p>

            <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-5">
              {result.redFlags.map((flag, i) => (
                <li key={i}>{flag}</li>
              ))}
            </ul>

            {result.riskLevel !== 'safe' && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    1930 / CyberCrime.gov.in Complaint Draft
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(result.reportDraft, 'report')}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedId === 'report' ? 'Copied' : 'Copy Draft'}</span>
                  </button>
                </div>
                <pre className="text-[11px] text-slate-600 dark:text-slate-400 whitespace-pre-wrap font-mono">
                  {result.reportDraft}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>

      {history.length > 0 && (
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/80 bg-white/90 dark:bg-[#0D1528]/82 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Recent Local Scans
            </h3>
            <button
              type="button"
              onClick={() => {
                setHistory([]);
                safeWriteHistory([]);
              }}
              className="text-xs text-slate-400 hover:text-red-500 inline-flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
          <div className="space-y-1.5">
            {history.slice(0, 5).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setResult(item)}
                className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 px-3 py-2 flex items-center justify-between gap-3 hover:border-blue-500/50"
              >
                <span className="text-xs text-slate-700 dark:text-slate-200 truncate">
                  {item.scamCategory} — {item.inputPreview}
                </span>
                <span
                  className={`text-[11px] font-bold tabular-nums shrink-0 ${
                    item.riskLevel === 'high_danger'
                      ? 'text-red-600 dark:text-red-400'
                      : item.riskLevel === 'suspicious'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {item.riskScore}/100
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
