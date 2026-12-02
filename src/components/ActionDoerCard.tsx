import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Flame,
  Landmark,
  MessageSquareShare,
  PhoneCall,
  StickyNote,
  TrainFront,
} from 'lucide-react';
import { ActionPlanPayload } from '../types/aether';
import {
  executeAuthorizedLpgBooking,
  readCitizenVault,
  saveUtilityActionRecord,
} from '../utils/actionDoerEngine';

interface ActionDoerCardProps {
  plan: ActionPlanPayload;
  onOpenHub?: (appId: 'gov_utility' | 'calendar' | 'keep_tasks') => void;
}

const LPG_IVRS: Record<'Indane' | 'HP Gas' | 'Bharatgas', string> = {
  Indane: '7718955555',
  Bharatgas: '7715012345',
  'HP Gas': '8888823456',
};

export const ActionDoerCard: React.FC<ActionDoerCardProps> = ({ plan, onOpenHub }) => {
  const vault = useMemo(() => readCitizenVault(), []);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // IRCTC interactive pack state
  const [passengerName, setPassengerName] = useState(vault.fullName || '');
  const [passengerMobile, setPassengerMobile] = useState(vault.mobile || '');
  const [pnrInput, setPnrInput] = useState(plan.irctc?.savedPnr || '');
  const [pnrSaved, setPnrSaved] = useState(Boolean(plan.irctc?.savedPnr));

  // LPG Cylinder Booking state (non-monetary refill booking & reminder)
  const [lpgProvider, setLpgProvider] = useState<'Indane' | 'HP Gas' | 'Bharatgas'>(
    plan.lpg?.provider || vault.lpgProvider || 'Indane'
  );
  const [lpgConsumer, setLpgConsumer] = useState(
    plan.lpg?.consumerIdOrMobile || vault.lpgConsumerId || vault.mobile || ''
  );
  const [lpgExecResult, setLpgExecResult] = useState<{
    ok: boolean;
    message: string;
    bookingRef?: string;
    expectedDelivery?: string;
  } | null>(null);

  // Editable WhatsApp/message draft
  const [draftText, setDraftText] = useState(plan.message?.messageText || '');

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleSavePnr = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pnrInput.replace(/\D/g, '').slice(0, 10);
    if (cleaned.length < 10 || !plan.irctc) return;
    setPnrInput(cleaned);
    setPnrSaved(true);
    saveUtilityActionRecord({
      type: 'irctc',
      title: `${plan.irctc.originCode} -> ${plan.irctc.destinationCode} (PNR ${cleaned})`,
      detail: `${plan.irctc.travelDate} · ${plan.irctc.travelClass} · ${passengerName || 'Passenger'}`,
      refCode: cleaned,
      portalUrl: 'https://www.indianrail.gov.in/enquiry/PNR/PnrEnquiry.html',
    });
  };

  const handleExecuteLpgBooking = (e: React.FormEvent) => {
    e.preventDefault();
    const res = executeAuthorizedLpgBooking({
      provider: lpgProvider,
      consumerIdOrMobile: lpgConsumer,
      cylinderType: plan.lpg?.cylinderType || '14.2 kg Domestic Cylinder',
    });
    setLpgExecResult(res);
  };

  const irctcPassengerPack = plan.irctc
    ? [
        `Route: ${plan.irctc.origin} (${plan.irctc.originCode}) -> ${plan.irctc.destination} (${plan.irctc.destinationCode})`,
        `Date: ${plan.irctc.travelDate} | Class: ${plan.irctc.travelClass} | Quota: ${plan.irctc.quota}`,
        `Passenger: ${passengerName || 'Add Name'} | Mobile: ${passengerMobile || 'Add Mobile'}`,
        `Trains: ${plan.irctc.suggestedTrains.join(' / ')}`,
      ].join('\n')
    : '';

  return (
    <div className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-blue-600 dark:text-blue-400 font-medium">
            {plan.intent === 'irctc_booking' ? (
              <TrainFront className="w-3.5 h-3.5" />
            ) : plan.intent === 'lpg_booking' ? (
              <Flame className="w-3.5 h-3.5 text-orange-500" />
            ) : plan.intent === 'govt_form' ? (
              <Landmark className="w-3.5 h-3.5" />
            ) : plan.intent === 'calendar_event' ? (
              <CalendarPlus className="w-3.5 h-3.5" />
            ) : plan.intent === 'message_draft' ? (
              <MessageSquareShare className="w-3.5 h-3.5" />
            ) : (
              <StickyNote className="w-3.5 h-3.5" />
            )}
            <span>INDIA Action Assistant</span>
            <span aria-hidden="true">·</span>
            <span>{plan.executedLocally ? 'Completed on Device' : 'Ready to Execute'}</span>
          </div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            {plan.title}
          </h3>
        </div>
      </div>

      {/* Step Execution Timeline */}
      {plan.steps && plan.steps.length > 0 && (
        <div className="space-y-2">
          {plan.steps.map((step, idx) => (
            <div key={`${step.label}-${idx}`} className="flex items-start gap-2.5 text-xs">
              {step.status === 'done' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <span className="font-medium text-slate-900 dark:text-slate-100">{step.label}: </span>
                <span className="text-slate-600 dark:text-slate-400">{step.detail}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 0. Autonomous LPG Gas Cylinder Refill Booking */}
      {plan.intent === 'lpg_booking' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
              {(['Indane', 'HP Gas', 'Bharatgas'] as const).map((prov) => (
                <button
                  key={prov}
                  type="button"
                  onClick={() => setLpgProvider(prov)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    lpgProvider === prov
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {prov}
                </button>
              ))}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400">
              14.2 kg Domestic Cylinder Refill
            </div>
          </div>

          {lpgExecResult?.ok ? (
            <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-200">
                <CheckCircle2 className="w-4 h-4" />
                <span>{lpgProvider} Refill Reminder Pack Saved</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 tabular-nums text-emerald-900 dark:text-emerald-100">
                <div>
                  <span className="text-emerald-700 dark:text-emerald-400">Local Ref:</span>{' '}
                  <strong>{lpgExecResult.bookingRef}</strong>
                </div>
                <div>
                  <span className="text-emerald-700 dark:text-emerald-400">Follow-up Date:</span>{' '}
                  <strong>{lpgExecResult.expectedDelivery}</strong>
                </div>
              </div>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                Reminder INDIA Tasks me save ho gaya hai. Live agency booking ke liye Official IVRS ({LPG_IVRS[lpgProvider]}) par call karein.
              </p>
            </div>
          ) : (
            <form onSubmit={handleExecuteLpgBooking} className="space-y-3 text-xs">
              <input
                type="text"
                value={lpgConsumer}
                onChange={(e) => setLpgConsumer(e.target.value)}
                placeholder="Registered 10-digit Mobile or LPG Consumer ID"
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-slate-900 dark:text-white tabular-nums"
              />

              {lpgExecResult && !lpgExecResult.ok && (
                <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-red-700 dark:text-red-300">
                  {lpgExecResult.message}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>Save {lpgProvider} Reminder Pack</span>
                </button>
                <a
                  href={`tel:${LPG_IVRS[lpgProvider]}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[40px] tabular-nums"
                >
                  <PhoneCall className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Official IVRS Call ({LPG_IVRS[lpgProvider]})</span>
                </a>
              </div>
            </form>
          )}
        </div>
      )}

      {/* 1. IRCTC Express Journey & PNR Pack */}
      {plan.intent === 'irctc_booking' && plan.irctc && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <div className="text-slate-500 dark:text-slate-400">From · To</div>
              <div className="font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {plan.irctc.originCode} → {plan.irctc.destinationCode}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">Travel Date</div>
              <div className="font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {plan.irctc.travelDate}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">Class · Quota</div>
              <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                {plan.irctc.travelClass} · {plan.irctc.quota}
              </div>
            </div>
          </div>

          {plan.irctc.suggestedTrains.length > 0 && (
            <div className="space-y-1 text-xs">
              <div className="font-medium text-slate-700 dark:text-slate-300">Fastest Trains Ready:</div>
              <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                {plan.irctc.suggestedTrains.map((tr) => (
                  <li key={tr} className="tabular-nums">• {tr}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <input
              type="text"
              value={passengerName}
              onChange={(e) => setPassengerName(e.target.value)}
              placeholder="Passenger Full Name (for Autofill)"
              className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-slate-900 dark:text-white"
            />
            <input
              type="tel"
              value={passengerMobile}
              onChange={(e) => setPassengerMobile(e.target.value)}
              placeholder="Mobile Number (for SMS/PNR)"
              className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href="https://www.irctc.co.in/nget/train-search"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <span>Complete on IRCTC</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => handleCopy('irctc_pack', irctcPassengerPack)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {copiedKey === 'irctc_pack' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'irctc_pack' ? 'Pack Copied' : 'Copy Journey Pack'}</span>
            </button>
            {onOpenHub && (
              <button
                type="button"
                onClick={() => onOpenHub('gov_utility')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <span>Open Rail Hub</span>
              </button>
            )}
          </div>

          <form onSubmit={handleSavePnr} className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
            <input
              type="text"
              inputMode="numeric"
              maxLength={10}
              value={pnrInput}
              onChange={(e) => {
                setPnrInput(e.target.value.replace(/\D/g, '').slice(0, 10));
                setPnrSaved(false);
              }}
              placeholder="Booking ke baad 10-digit PNR yahan save karein"
              className="flex-1 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs tabular-nums text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={pnrInput.length < 10}
              className="h-10 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              {pnrSaved ? 'PNR Saved & Tracked' : 'Save PNR'}
            </button>
            {pnrInput.length === 10 && (
              <a
                href="https://www.indianrail.gov.in/enquiry/PNR/PnrEnquiry.html"
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-blue-600 dark:text-blue-400 whitespace-nowrap shrink-0"
              >
                <span>Verify PNR</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </form>
        </div>
      )}

      {/* 2. Govt Form Action Pack */}
      {plan.intent === 'govt_form' && plan.govt && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-3 text-xs">
          <div className="font-medium text-slate-800 dark:text-slate-200">
            Required DigiLocker Docs: {plan.govt.requiredDocs.join(', ')}
          </div>
          <pre className="whitespace-pre-wrap font-sans rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-slate-700 dark:text-slate-300 max-h-48 overflow-y-auto">
            {plan.govt.formDraftText}
          </pre>
          <div className="flex flex-wrap gap-2">
            <a
              href={plan.govt.portalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <span>Open {plan.govt.portalName}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => handleCopy('govt_draft', plan.govt?.formDraftText || '')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {copiedKey === 'govt_draft' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'govt_draft' ? 'Draft Copied' : 'Copy Filled Draft'}</span>
            </button>
          </div>
        </div>
      )}

      {/* 3. Local Device Execution Confirmation (Calendar / Task / Keep) */}
      {(plan.intent === 'calendar_event' || plan.intent === 'task_reminder' || plan.intent === 'keep_note') && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-emerald-900 dark:text-emerald-200 font-medium">
            {plan.intent === 'calendar_event' && plan.calendar
              ? `Saved to Calendar: ${plan.calendar.title} (${plan.calendar.date} at ${plan.calendar.time})`
              : plan.intent === 'task_reminder' && plan.task
              ? `Added to INDIA Tasks: ${plan.task.title} (Due ${plan.task.dueDate})`
              : plan.note
              ? `Pinned to INDIA Keep: ${plan.note.title}`
              : 'Saved to your device workspace.'}
          </div>
          {onOpenHub && (
            <button
              type="button"
              onClick={() => onOpenHub(plan.intent === 'calendar_event' ? 'calendar' : 'keep_tasks')}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
            >
              View in App
            </button>
          )}
        </div>
      )}

      {/* 4. WhatsApp / Message Ready-to-Send Draft */}
      {plan.intent === 'message_draft' && plan.message && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2.5 text-xs">
          <div className="font-medium text-slate-700 dark:text-slate-300">
            Ready {plan.message.channel} for {plan.message.recipient}:
          </div>
          <textarea
            rows={3}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-slate-900 dark:text-white"
          />
          <div className="flex flex-wrap gap-2">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(draftText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <span>Send on WhatsApp</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => handleCopy('msg_draft', draftText)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {copiedKey === 'msg_draft' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'msg_draft' ? 'Copied' : 'Copy Message'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
