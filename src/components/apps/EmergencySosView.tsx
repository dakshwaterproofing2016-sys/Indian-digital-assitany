import React, { useEffect, useRef, useState } from 'react';
import { isPermissionAllowed } from '../../utils/permissionsStore';
import {
  Check,
  Copy,
  LocateFixed,
  MessageCircle,
  MessageSquareWarning,
  PhoneCall,
  Plus,
  ShieldAlert,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface SosContact {
  id: string;
  name: string;
  phone: string;
}

const SOS_KEY = 'india_sos_contacts_v1';

const EMERGENCY_NUMBERS = [
  { code: '112', label: 'All-in-One Police / SOS', color: 'bg-red-600 text-white' },
  { code: '108', label: 'Ambulance / Medical', color: 'bg-emerald-600 text-white' },
  { code: '1091', label: 'Women Helpline', color: 'bg-rose-600 text-white' },
  { code: '1930', label: 'Cyber Fraud Helpline', color: 'bg-amber-600 text-white' },
  { code: '101', label: 'Fire Brigade', color: 'bg-orange-600 text-white' },
  { code: '1098', label: 'Childline India', color: 'bg-indigo-600 text-white' },
];

function safeReadContacts(): SosContact[] {
  try {
    const raw = localStorage.getItem(SOS_KEY);
    if (!raw) return [{ id: 'sos-1', name: 'Family Primary', phone: '112' }];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeWriteContacts(list: SosContact[]): void {
  try {
    localStorage.setItem(SOS_KEY, JSON.stringify(list.slice(0, 5)));
  } catch {
    // ignore
  }
}

function normalizeWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export const EmergencySosView: React.FC = () => {
  const [contacts, setContacts] = useState<SosContact[]>(() => safeReadContacts());
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Loud Web Audio Siren + Screen Strobe state
  const [sirenActive, setSirenActive] = useState(false);
  const [strobeFlash, setStrobeFlash] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const sirenTimerRef = useRef<number | null>(null);
  const strobeTimerRef = useRef<number | null>(null);

  const stopSiren = () => {
    if (sirenTimerRef.current !== null) {
      window.clearInterval(sirenTimerRef.current);
      sirenTimerRef.current = null;
    }
    if (strobeTimerRef.current !== null) {
      window.clearInterval(strobeTimerRef.current);
      strobeTimerRef.current = null;
    }
    if (oscRef.current) {
      try {
        oscRef.current.stop();
        oscRef.current.disconnect();
      } catch {
        // ignore
      }
      oscRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close().catch(() => {});
    }
    audioCtxRef.current = null;
    setSirenActive(false);
    setStrobeFlash(false);
  };

  useEffect(() => {
    return () => {
      stopSiren();
    };
  }, []);

  const toggleSiren = () => {
    if (sirenActive) {
      stopSiren();
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 880;
      gain.gain.value = 0.28;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();

      audioCtxRef.current = ctx;
      oscRef.current = osc;

      let high = false;
      sirenTimerRef.current = window.setInterval(() => {
        if (!audioCtxRef.current || !oscRef.current) return;
        high = !high;
        oscRef.current.frequency.setTargetAtTime(
          high ? 1240 : 780,
          audioCtxRef.current.currentTime,
          0.08
        );
      }, 360);

      strobeTimerRef.current = window.setInterval(() => {
        setStrobeFlash((f) => !f);
      }, 280);

      setSirenActive(true);
    } catch {
      setLocError('Audio siren blocked by browser — tap again to allow sound.');
    }
  };

  const grabLocation = () => {
    if (!isPermissionAllowed('location')) {
      setLocError('Location permission Profile me band hai. Istemal karne ke liye Profile me Location ON karein.');
      return;
    }
    if (!navigator.geolocation) {
      setLocError('GPS browser mein supported nahi hai.');
      return;
    }
    setLocating(true);
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lon: Number(pos.coords.longitude.toFixed(5)),
        });
        setLocating(false);
      },
      () => {
        setLocError('GPS permission allow karein ya city details share karein.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const sosMessage = coords
    ? `EMERGENCY SOS! Mujhe turant madad chahiye. Meri live GPS location: https://maps.google.com/?q=${coords.lat},${coords.lon} (Lat ${coords.lat}, Lon ${coords.lon})`
    : `EMERGENCY SOS! Mujhe turant madad chahiye. Kripya jaldi call karein!`;

  const primaryPhone = contacts[0]?.phone || '112';
  const primaryWaDigits = normalizeWhatsAppPhone(primaryPhone);

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim() || !phoneInput.trim()) return;
    const next = [
      ...contacts,
      { id: `sos-${Date.now()}`, name: nameInput.trim(), phone: phoneInput.trim() },
    ].slice(0, 5);
    setContacts(next);
    safeWriteContacts(next);
    setNameInput('');
    setPhoneInput('');
  };

  return (
    <div className="space-y-5">
      {sirenActive && (
        <div
          className={`rounded-2xl border-2 px-4 py-3 flex flex-wrap items-center justify-between gap-3 transition-colors ${
            strobeFlash
              ? 'bg-red-600 border-white text-white'
              : 'bg-slate-950 border-red-500 text-red-200'
          }`}
        >
          <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold tracking-wide uppercase">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <span>EMERGENCY SOS SIREN + STROBE ACTIVE — HELP ALERT!</span>
          </div>
          <button
            type="button"
            onClick={stopSiren}
            className="h-9 px-3.5 rounded-xl bg-white text-red-700 text-xs font-bold"
          >
            Stop Siren
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-red-200/90 dark:border-red-900/60 bg-white/90 dark:bg-[#0D1528]/82 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-red-600/15 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                One-Tap Emergency SOS &amp; Family Safety
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Bina internet ke direct dial, Loud SOS Siren, live GPS link aur family SMS / WhatsApp alert.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleSiren}
              className={`h-10 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                sirenActive
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/40'
              }`}
            >
              {sirenActive ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span>{sirenActive ? 'Stop SOS Siren' : 'Loud SOS Siren'}</span>
            </button>

            <button
              type="button"
              onClick={grabLocation}
              disabled={locating}
              className="h-10 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <LocateFixed className="w-4 h-4" />
              <span>{locating ? 'Getting GPS...' : coords ? 'Refresh GPS' : 'Get My GPS Location'}</span>
            </button>
          </div>
        </div>

        {/* Emergency Quick Dial Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {EMERGENCY_NUMBERS.map((em) => (
            <a
              key={em.code}
              href={`tel:${em.code}`}
              className={`rounded-xl p-3 flex items-center justify-between gap-2 shadow-xs hover:opacity-95 transition-opacity ${em.color}`}
            >
              <div>
                <div className="text-base font-extrabold tabular-nums">{em.code}</div>
                <div className="text-[11px] font-medium opacity-95">{em.label}</div>
              </div>
              <PhoneCall className="w-4 h-4 shrink-0" />
            </a>
          ))}
        </div>

        {/* Live SOS Alert Composer */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Ready SOS Message {coords ? `(GPS ${coords.lat}, ${coords.lon})` : '(Tap Get GPS for map link)'}
            </span>
          </div>
          {locError && <p className="text-[11px] text-amber-600 dark:text-amber-400">{locError}</p>}
          <p className="text-xs text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 rounded-lg p-2.5 border border-slate-200 dark:border-slate-800">
            {sosMessage}
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href={`sms:${encodeURIComponent(primaryPhone)}?body=${encodeURIComponent(sosMessage)}`}
              className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <MessageSquareWarning className="w-4 h-4" />
              <span>Send Offline SOS SMS</span>
            </a>
            {primaryWaDigits.length >= 10 && (
              <a
                href={`https://wa.me/${primaryWaDigits}?text=${encodeURIComponent(sosMessage)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp SOS Alert</span>
              </a>
            )}
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(sosMessage);
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1600);
                } catch {
                  // ignore
                }
              }}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'SOS Copied' : 'Copy SOS Alert'}</span>
            </button>
          </div>
        </div>

        {/* Trusted Contacts */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Trusted Family Contacts (Max 5)
          </h3>
          <form onSubmit={handleAddContact} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Name (e.g. Papa / Mummy)"
              className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="Mobile number"
              className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={!nameInput.trim() || !phoneInput.trim()}
              className="h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save Contact</span>
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {contacts.map((c) => {
              const waNum = normalizeWhatsAppPhone(c.phone);
              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-white truncate">{c.name}</div>
                    <div className="text-slate-500 tabular-nums">{c.phone}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={`tel:${c.phone}`}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                    >
                      Call
                    </a>
                    <a
                      href={`sms:${encodeURIComponent(c.phone)}?body=${encodeURIComponent(sosMessage)}`}
                      className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white font-semibold"
                    >
                      SMS
                    </a>
                    {waNum.length >= 10 && (
                      <a
                        href={`https://wa.me/${waNum}?text=${encodeURIComponent(sosMessage)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1.5 rounded-lg bg-green-600 text-white font-semibold"
                        title="Send WhatsApp SOS"
                      >
                        WA
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const next = contacts.filter((x) => x.id !== c.id);
                        setContacts(next);
                        safeWriteContacts(next);
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-500"
                      aria-label="Remove contact"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
