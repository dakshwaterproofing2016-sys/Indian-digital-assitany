import React, { useState } from 'react';
import {
  Bell,
  Camera,
  Check,
  Images,
  Loader2,
  MapPin,
  Mic,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  requestSelectedBrowserPermissionsOnce,
  saveAppPermissions,
  type AppPermissionsState,
} from '../utils/permissionsStore';

interface PermissionOnboardingModalProps {
  open: boolean;
  initialName: string;
  onComplete: (savedPermissions: AppPermissionsState, savedName: string) => void;
}

export const PermissionOnboardingModal: React.FC<PermissionOnboardingModalProps> = ({
  open,
  initialName,
  onComplete,
}) => {
  const [nameInput, setNameInput] = useState(initialName);
  const [mic, setMic] = useState(true);
  const [camera, setCamera] = useState(true);
  const [gallery, setGallery] = useState(true);
  const [location, setLocation] = useState(true);
  const [notifications, setNotifications] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleAllowOnce = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const saved = await requestSelectedBrowserPermissionsOnce({
        microphone: mic,
        camera,
        gallery,
        location,
        notifications,
      });
      onComplete(saved, nameInput.trim());
    } finally {
      setSubmitting(false);
    }
  };

  const handleSkipOnce = () => {
    const saved = saveAppPermissions({
      promptedOnce: true,
      microphone: mic,
      camera,
      gallery,
      location,
      notifications,
      updatedAt: Date.now(),
    });
    onComplete(saved, nameInput.trim());
  };

  const items = [
    {
      id: 'mic',
      label: 'Microphone',
      desc: 'Pro India Voice aur bolkar search ke liye',
      icon: Mic,
      checked: mic,
      onToggle: () => setMic((v) => !v),
    },
    {
      id: 'camera',
      label: 'Camera',
      desc: 'Seedhe photo khinchne aur video record ke liye',
      icon: Camera,
      checked: camera,
      onToggle: () => setCamera((v) => !v),
    },
    {
      id: 'gallery',
      label: 'Phone Gallery & Files',
      desc: 'Gallery se photo, video aur PDF upload ke liye',
      icon: Images,
      checked: gallery,
      onToggle: () => setGallery((v) => !v),
    },
    {
      id: 'location',
      label: 'Location',
      desc: 'Aapke shehar ka mausam, mandi aur maps ke liye',
      icon: MapPin,
      checked: location,
      onToggle: () => setLocation((v) => !v),
    },
    {
      id: 'notifications',
      label: 'Notifications',
      desc: 'Time par reminders aur alerts dikhane ke liye',
      icon: Bell,
      checked: notifications,
      onToggle: () => setNotifications((v) => !v),
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="india-perm-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-4 overflow-y-auto"
    >
      <form
        onSubmit={(e) => void handleAllowOnce(e)}
        className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-cyan-400/35 bg-white dark:bg-[#05102C] text-slate-900 dark:text-white shadow-2xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-cyan-300 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 id="india-perm-title" className="font-display text-lg font-bold leading-snug">
              One-Time App Setup
            </h2>
            <p className="text-xs text-slate-600 dark:text-sky-100/80 leading-relaxed">
              Bas ek baar apna naam aur zaroori permissions chunein — app har baar popup nahi dikhayega. Baad me Profile se koi bhi permission band kar sakte hain.
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="india-onboarding-name"
            className="text-xs font-semibold text-slate-700 dark:text-sky-200 flex items-center gap-1.5"
          >
            <User className="w-3.5 h-3.5 text-sky-500 dark:text-cyan-300" />
            <span>Aapka Naam (Profile me dikhega)</span>
          </label>
          <input
            id="india-onboarding-name"
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Apna naam likhein..."
            maxLength={60}
            className="w-full h-11 rounded-xl border border-slate-300 dark:border-sky-400/30 bg-slate-50 dark:bg-[#09183E] px-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-sky-200/50 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          />
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-sky-400/20 divide-y divide-slate-200 dark:divide-sky-400/15 overflow-hidden">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                role="switch"
                aria-checked={item.checked}
                onClick={item.onToggle}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#0A1B45] transition-colors min-h-[52px]"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-sky-500/12 text-sky-600 dark:text-cyan-300 flex items-center justify-center shrink-0">
                    <Icon className="w-4.5 h-4.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                      {item.label}
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-sky-200/70 truncate">
                      {item.desc}
                    </span>
                  </span>
                </span>
                <span
                  className={`w-10 h-6 rounded-full flex items-center px-0.5 transition-colors shrink-0 ${
                    item.checked ? 'bg-sky-600 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleSkipOnce}
            disabled={submitting}
            className="h-11 px-4 rounded-xl border border-slate-300 dark:border-sky-400/25 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors shrink-0"
          >
            Baad Me
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 h-11 rounded-xl bg-gradient-to-r from-[#1D6BFF] to-[#06B6D4] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-[0_6px_22px_rgba(37,99,235,0.4)] hover:brightness-110 disabled:opacity-60 transition-all"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            <span>{submitting ? 'Setting up...' : 'Ek Baar Allow Karein'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
