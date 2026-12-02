import React, { useState } from 'react';
import { Delete, KeyRound, Lock, ShieldCheck, Unlock, X } from 'lucide-react';
import {
  PinLockConfig,
  savePinLockConfig,
  simpleHashPin,
} from '../utils/superFeaturesStore';

interface PinLockOverlayProps {
  locked: boolean;
  setupOpen: boolean;
  config: PinLockConfig;
  currentUserEmail?: string | null;
  onUnlockSuccess: () => void;
  onUpdateConfig: (next: PinLockConfig) => void;
  onCloseSetup: () => void;
  onRecoverWithGoogle?: () => Promise<boolean>;
}

export const PinLockOverlay: React.FC<PinLockOverlayProps> = ({
  locked,
  setupOpen,
  config,
  currentUserEmail,
  onUnlockSuccess,
  onUpdateConfig,
  onCloseSetup,
  onRecoverWithGoogle,
}) => {
  const [enteredPin, setEnteredPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [hint, setHint] = useState(config.hint || '');
  const [lockOnStart, setLockOnStart] = useState(config.lockOnStart);
  const [error, setError] = useState('');
  const [recoverBusy, setRecoverBusy] = useState(false);

  const appendDigit = (d: string) => {
    if (enteredPin.length >= 4) return;
    const next = enteredPin + d;
    setEnteredPin(next);
    setError('');
    if (next.length === 4) {
      if (simpleHashPin(next) === config.pinHash) {
        setEnteredPin('');
        onUnlockSuccess();
      } else {
        setError('Galat PIN — dobara koshish karein.');
        setTimeout(() => setEnteredPin(''), 350);
      }
    }
  };

  const handleForgotPinReset = async () => {
    if (!onRecoverWithGoogle || recoverBusy) return;
    setRecoverBusy(true);
    setError('');
    try {
      const verified = await onRecoverWithGoogle();
      if (verified) {
        const resetCfg: PinLockConfig = {
          enabled: false,
          pinHash: '',
          lockOnStart: false,
          hint: '',
        };
        savePinLockConfig(resetCfg);
        onUpdateConfig(resetCfg);
        setEnteredPin('');
        onUnlockSuccess();
      } else {
        setError('PIN reset karne ke liye Google account verify nahi ho paya.');
      }
    } catch {
      setError('Google verification cancel ya fail hui.');
    } finally {
      setRecoverBusy(false);
    }
  };

  if (locked && config.enabled) {
    return (
      <div className="fixed inset-0 z-[90] bg-slate-950/95 flex items-center justify-center p-4">
        <div className="w-full max-w-xs rounded-3xl border border-slate-800 bg-[#101828] p-6 text-center space-y-5 shadow-2xl">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-blue-600/20 text-blue-400 flex items-center justify-center">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-white">INDIA Vault Locked</h2>
            <p className="text-xs text-slate-400">Apna 4-digit security PIN enter karein</p>
          </div>

          <div className="flex justify-center gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`w-4 h-4 rounded-full border transition-all ${
                  i < enteredPin.length
                    ? 'bg-blue-500 border-blue-400 scale-110'
                    : 'border-slate-700 bg-slate-900'
                }`}
              />
            ))}
          </div>

          {error && <div className="text-xs text-red-400">{error}</div>}
          {config.hint && !error && (
            <div className="text-[11px] text-slate-500">Hint: {config.hint}</div>
          )}

          <div className="grid grid-cols-3 gap-2.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((key, idx) =>
              key === '' ? (
                <div key={idx} />
              ) : key === 'del' ? (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setEnteredPin((p) => p.slice(0, -1))}
                  className="h-12 rounded-2xl bg-slate-900 hover:bg-slate-800 text-slate-300 flex items-center justify-center"
                >
                  <Delete className="w-5 h-5" />
                </button>
              ) : (
                <button
                  key={idx}
                  type="button"
                  onClick={() => appendDigit(key)}
                  className="h-12 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-lg"
                >
                  {key}
                </button>
              )
            )}
          </div>

          {onRecoverWithGoogle && (
            <button
              type="button"
              disabled={recoverBusy}
              onClick={() => void handleForgotPinReset()}
              className="w-full rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 px-3 py-2 text-[11px] font-medium text-sky-300 transition-colors disabled:opacity-60"
            >
              {recoverBusy
                ? 'Verifying Google account...'
                : currentUserEmail
                ? `PIN bhool gaye? (${currentUserEmail} se Reset)`
                : 'PIN bhool gaye? Google se Reset karein'}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!setupOpen) return null;

  return (
    <div className="fixed inset-0 z-[80] bg-slate-950/60 flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              App Privacy PIN Lock
            </h3>
          </div>
          <button
            type="button"
            onClick={onCloseSetup}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400">
          4-digit PIN set karein taaki aapke bina koi aapka app, Khatabook ya private chats na khol sake.
        </p>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {config.enabled ? 'Naya 4-Digit PIN (change karne ke liye)' : '4-Digit PIN Set Karein'}
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="e.g., 2580"
              className="mt-1 w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm tracking-widest text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Optional Hint
            </label>
            <input
              type="text"
              value={hint}
              onChange={(e) => setHint(e.target.value)}
              placeholder="e.g., Birth year"
              className="mt-1 w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={lockOnStart}
              onChange={(e) => setLockOnStart(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>App khulte hi automatic PIN maange</span>
          </label>
        </div>

        {error && <div className="text-xs text-red-500">{error}</div>}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {config.enabled ? (
            <button
              type="button"
              onClick={() => {
                const offCfg: PinLockConfig = {
                  enabled: false,
                  pinHash: '',
                  lockOnStart: false,
                  hint: '',
                };
                savePinLockConfig(offCfg);
                onUpdateConfig(offCfg);
                onCloseSetup();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900/60 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>Disable PIN</span>
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={() => {
              if (newPin.length !== 4 && !config.enabled) {
                setError('4 digits ka PIN daalein.');
                return;
              }
              const nextCfg: PinLockConfig = {
                enabled: true,
                pinHash: newPin.length === 4 ? simpleHashPin(newPin) : config.pinHash,
                lockOnStart,
                hint: hint.trim(),
              };
              savePinLockConfig(nextCfg);
              onUpdateConfig(nextCfg);
              setNewPin('');
              onCloseSetup();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Save &amp; Enable PIN</span>
          </button>
        </div>
      </div>
    </div>
  );
};
