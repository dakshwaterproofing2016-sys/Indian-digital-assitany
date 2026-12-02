import React, { useState } from 'react';
import {
  AudioLines,
  HelpCircle,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Play,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import indiaLogo from '../assets/images/india_app_logo_1794727269228.jpg';

export type ProVoiceStage = 'listening' | 'typing' | 'searching' | 'speaking' | 'paused' | 'error';

interface ProIndiaModeLauncherProps {
  open: boolean;
  onSelectNormal: () => void;
  onSelectProIndia: () => void;
}

export const ProIndiaModeLauncher: React.FC<ProIndiaModeLauncherProps> = ({
  open,
  onSelectNormal,
  onSelectProIndia,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="india-mode-launcher-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#020718]/92 backdrop-blur-xl p-4 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-2xl rounded-[28px] border border-cyan-400/35 bg-[#05102C]/95 shadow-[0_24px_90px_rgba(14,165,233,0.32)] p-5 sm:p-8 space-y-6 text-white">
        <div className="flex flex-col items-center text-center gap-3">
          <div className="w-16 h-16 rounded-full overflow-hidden ring-2 ring-cyan-400/80 shadow-[0_0_26px_rgba(34,211,238,0.65)] bg-[#030B22]">
            <img
              src={indiaLogo}
              alt="INDIA"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover scale-[1.22]"
            />
          </div>
          <div className="space-y-1.5 max-w-lg">
            <h2
              id="india-mode-launcher-title"
              className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white"
            >
              Welcome to INDIA Super-OS
            </h2>
            <p className="text-sm text-sky-100/80 leading-relaxed">
              Shuru karne ke liye apna mode chunein — aap kabhi bhi upar ya Settings se mode badal sakte hain.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Option 1: Normal Mode */}
          <button
            type="button"
            onClick={onSelectNormal}
            className="group text-left rounded-2xl border border-sky-400/25 bg-[#08173D]/85 hover:bg-[#0B1E4F] hover:border-sky-300/60 p-5 flex flex-col justify-between gap-4 transition-all min-h-[196px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="w-11 h-11 rounded-2xl bg-sky-500/20 border border-sky-400/35 text-sky-300 flex items-center justify-center">
                  <MessageSquare className="w-5 h-5" />
                </span>
                <span className="text-xs font-medium text-sky-200/75">Standard UI</span>
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-bold text-white">Normal Mode</h3>
                <p className="text-xs sm:text-[13px] text-sky-100/75 leading-relaxed">
                  Jaisa aapka app abhi chalta hai bilkul waisa — haath se type aur tap karke chat, search, photo, video aur apps chalayein.
                </p>
              </div>
            </div>
            <div className="w-full rounded-xl border border-sky-400/40 bg-sky-500/15 group-hover:bg-sky-500/25 py-2.5 px-4 text-center text-xs font-semibold text-sky-100 transition-colors min-h-[44px] flex items-center justify-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-300" />
              <span>Open Normal Mode</span>
            </div>
          </button>

          {/* Option 2: Pro India Mode */}
          <button
            type="button"
            onClick={onSelectProIndia}
            className="group text-left rounded-2xl border border-cyan-400/65 bg-gradient-to-b from-[#0A225A]/95 to-[#06153A]/95 hover:border-cyan-300 p-5 flex flex-col justify-between gap-4 shadow-[0_0_32px_rgba(34,211,238,0.22)] transition-all min-h-[196px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 text-white shadow-[0_0_18px_rgba(34,211,238,0.55)] flex items-center justify-center">
                  <AudioLines className="w-5 h-5" />
                </span>
                <span className="text-xs font-semibold text-cyan-300">Full Voice Hands-Free</span>
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-bold text-white">Pro India Mode</h3>
                <p className="text-xs sm:text-[13px] text-sky-100/85 leading-relaxed">
                  Normal screen par bolkar sab kuch karein: search bar me query likhna, 3x compare, apps/features kholna, Khatabook/Reminders likhna, aur answer bolkar sunna.
                </p>
              </div>
            </div>
            <div className="w-full rounded-xl bg-gradient-to-r from-[#1D6BFF] to-[#06B6D4] shadow-[0_6px_22px_rgba(6,182,212,0.45)] py-2.5 px-4 text-center text-xs font-bold text-white transition-all group-hover:brightness-110 min-h-[44px] flex items-center justify-center gap-2">
              <Mic className="w-4 h-4" />
              <span>Start Pro India Mode</span>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};

interface ProIndiaFloatingBarProps {
  active: boolean;
  stage: ProVoiceStage;
  transcriptPreview: string;
  errorMessage: string | null;
  isPaused: boolean;
  isSpeaking: boolean;
  autoInterruptEnabled: boolean;
  wakeOnlyMode?: boolean;
  hasSpeechRec: boolean;
  isRecordingFallback: boolean;
  onTogglePause: () => void;
  onToggleAutoInterrupt: () => void;
  onToggleWakeOnlyMode?: () => void;
  onStopSpeaking: () => void;
  onInterruptAndSpeak: () => void;
  onManualMicTrigger: () => void;
  onRunQuickCommand: (commandText: string) => void;
  onSwitchToNormal: () => void;
}

const PRO_VOICE_EXAMPLES = [
  'Apps section kholo',
  'Dukaan khatabook kholo',
  'Search bar me Bharat ka PM kaun hai search karo',
  'Solar panel search karo aur isse inverter se 3x compare karo',
  'Ramesh ke naam 500 udhaar likho',
  '10 minute baad dawai ka reminder lagao',
  'Patna Junction ka route dikhao',
  'Translate Hello how are you',
  'Camera kholo',
  'Phone ki gallery kholo',
  'Dark mode on karo aur home screen kholo',
  'Bhojpuri me bolo',
];

export const ProIndiaFloatingBar: React.FC<ProIndiaFloatingBarProps> = ({
  active,
  stage,
  transcriptPreview,
  errorMessage,
  isPaused,
  isSpeaking,
  autoInterruptEnabled,
  wakeOnlyMode = false,
  hasSpeechRec,
  isRecordingFallback,
  onTogglePause,
  onToggleAutoInterrupt,
  onToggleWakeOnlyMode,
  onStopSpeaking,
  onInterruptAndSpeak,
  onManualMicTrigger,
  onRunQuickCommand,
  onSwitchToNormal,
}) => {
  const [guideOpen, setGuideOpen] = useState(false);

  if (!active) return null;

  const statusText =
    stage === 'speaking' || isSpeaking
      ? 'INDIA answer bol raha hai...'
      : stage === 'searching'
      ? 'Search aur jawab taiyaar ho raha hai...'
      : stage === 'typing'
      ? 'Search bar mein likha ja raha hai...'
      : stage === 'error'
      ? errorMessage || 'Mic permission check karein ya tap karke bolein'
      : isPaused
      ? 'Pro Voice paused hai — Listen dabaiye'
      : hasSpeechRec
      ? wakeOnlyMode
        ? 'Sun raha hai ("Hey India" bolein)...'
        : 'Pro India sun raha hai — boliye...'
      : isRecordingFallback
      ? 'Sun raha hai — bolkar tap karein...'
      : 'Bolne ke liye Mic button dabaiye';

  return (
    <div className="px-3 sm:px-5 pb-2 pt-1 shrink-0 z-20 relative">
      {guideOpen && (
        <div className="mx-auto max-w-3xl mb-2 rounded-2xl border border-cyan-400/40 bg-[#05102C]/98 backdrop-blur-xl p-3.5 shadow-[0_12px_36px_rgba(6,182,212,0.32)] text-white space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-cyan-200">
              Pro India Voice Commands · Tap ya Boliye
            </span>
            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              aria-label="Close voice commands guide"
              className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-sky-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto">
            {PRO_VOICE_EXAMPLES.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => {
                  setGuideOpen(false);
                  onRunQuickCommand(cmd);
                }}
                className="text-left rounded-xl border border-sky-400/20 bg-[#081A45]/90 hover:border-cyan-400/60 hover:bg-[#0D235C] px-3 py-2 text-xs text-sky-100 transition-colors min-h-[40px]"
              >
                &ldquo;{cmd}&rdquo;
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mx-auto max-w-3xl rounded-2xl border border-cyan-400/55 bg-[#061539]/95 dark:bg-[#051234]/95 backdrop-blur-xl px-2.5 sm:px-3 py-2 shadow-[0_8px_28px_rgba(6,182,212,0.28)] flex items-center justify-between gap-2 text-white">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={
              isSpeaking
                ? onInterruptAndSpeak
                : hasSpeechRec
                ? onTogglePause
                : onManualMicTrigger
            }
            aria-label={
              isSpeaking
                ? 'Interrupt and speak'
                : isPaused
                ? 'Resume Pro India voice listening'
                : 'Toggle voice listening'
            }
            title={isSpeaking ? 'Bich me rokein aur bolein' : 'Mic toggle'}
            className={`w-11 h-11 rounded-xl shrink-0 flex items-center justify-center transition-all ${
              isSpeaking
                ? 'bg-emerald-500 hover:bg-emerald-400 text-white shadow-[0_0_14px_rgba(16,185,129,0.65)]'
                : isPaused || stage === 'error'
                ? 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                : 'bg-gradient-to-br from-cyan-400 to-blue-600 text-white shadow-[0_0_16px_rgba(34,211,238,0.6)]'
            }`}
          >
            {isSpeaking ? (
              <Volume2 className="w-4.5 h-4.5" />
            ) : isPaused || stage === 'error' ? (
              <MicOff className="w-4.5 h-4.5" />
            ) : (
              <Mic className="w-4.5 h-4.5" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-200">
              <span className="whitespace-nowrap shrink-0">Pro India</span>
              <span aria-hidden="true" className="text-cyan-400/60">·</span>
              <span className="truncate font-normal text-sky-100/90">{statusText}</span>
            </div>
            {transcriptPreview && (
              <p className="text-[11px] text-cyan-300 truncate mt-0.5">
                &ldquo;{transcriptPreview}&rdquo;
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onToggleWakeOnlyMode && (
            <button
              type="button"
              onClick={onToggleWakeOnlyMode}
              aria-pressed={wakeOnlyMode}
              title='Jab ON ho tab sirf "Hey India" bolne ya turant follow-up par jawab dega'
              className={`hidden md:inline-flex items-center gap-1 rounded-xl border px-2.5 h-10 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                wakeOnlyMode
                  ? 'border-cyan-400/65 bg-cyan-500/25 text-cyan-100'
                  : 'border-sky-400/25 bg-white/5 text-sky-200/80 hover:bg-white/10'
              }`}
            >
              <span>{wakeOnlyMode ? 'Hey India: ON' : 'Hey India: OFF'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleAutoInterrupt}
            aria-pressed={autoInterruptEnabled}
            title={
              autoInterruptEnabled
                ? 'Hands-Free Auto-Interrupt ON (bolte hi answer rukega)'
                : 'Auto-Interrupt OFF (Speak Now ya Spacebar se rokein)'
            }
            className={`hidden sm:inline-flex items-center gap-1 rounded-xl border px-2.5 h-10 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
              autoInterruptEnabled
                ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                : 'border-sky-400/25 bg-white/5 text-sky-200/80 hover:bg-white/10'
            }`}
          >
            <AudioLines className="w-3.5 h-3.5" />
            <span>{autoInterruptEnabled ? 'Barge-In ON' : 'Barge-In OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => setGuideOpen((v) => !v)}
            aria-label="Voice commands help"
            title="Kya bol sakte hain?"
            className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors shrink-0 ${
              guideOpen
                ? 'border-cyan-300 bg-cyan-500/25 text-white'
                : 'border-sky-400/25 bg-white/5 hover:bg-white/15 text-sky-200'
            }`}
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          {isSpeaking ? (
            <>
              <button
                type="button"
                onClick={onInterruptAndSpeak}
                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/25 border border-cyan-300/60 hover:bg-cyan-500/35 px-2.5 py-2 text-xs font-semibold text-cyan-100 min-h-[40px] whitespace-nowrap shrink-0"
                title="Bolne ke liye turant rokein"
              >
                <Mic className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Speak Now</span>
                <span className="sm:hidden">Speak</span>
              </button>
              <button
                type="button"
                onClick={onStopSpeaking}
                aria-label="Stop reading answer"
                className="inline-flex items-center gap-1 rounded-xl bg-amber-500/20 border border-amber-400/50 hover:bg-amber-500/30 px-2.5 py-2 text-xs font-semibold text-amber-200 min-h-[40px] whitespace-nowrap shrink-0"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span className="hidden sm:inline">Stop</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={hasSpeechRec ? onTogglePause : onManualMicTrigger}
              className="inline-flex items-center gap-1 rounded-xl bg-cyan-500/15 border border-cyan-400/40 hover:bg-cyan-500/25 px-2.5 py-2 text-xs font-semibold text-cyan-100 min-h-[40px] whitespace-nowrap shrink-0"
            >
              {hasSpeechRec ? (
                isPaused ? (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Listen</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </>
                )
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5" />
                  <span>{isRecordingFallback ? 'Send' : 'Speak'}</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onSwitchToNormal}
            title="Switch to Normal Mode"
            className="inline-flex items-center gap-1 rounded-xl border border-sky-400/25 bg-white/5 hover:bg-white/15 px-2.5 py-2 text-xs font-medium text-sky-100 min-h-[40px] whitespace-nowrap shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Normal</span>
          </button>
        </div>
      </div>
    </div>
  );
};
