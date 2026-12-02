import React from 'react';
import { Lock, ShieldCheck, WifiOff, Zap } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { BandwidthMode } from '../types/aether';
import { detectNetworkProfile } from '../utils/offlineEngine';

interface OfflineIndicatorProps {
  bandwidthMode?: BandwidthMode;
  lockInDevice?: boolean;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({
  bandwidthMode = 'auto',
  lockInDevice = false,
}) => {
  const isOnline = useOnlineStatus();
  const effectiveBandwidth = bandwidthMode === 'edge' ? 'auto' : bandwidthMode;
  const net = detectNetworkProfile(effectiveBandwidth);

  if (lockInDevice) {
    return (
      <div
        role="status"
        className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-lg border border-emerald-400 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/95 px-3.5 py-2 text-xs font-medium text-emerald-900 dark:text-emerald-200 shadow-lg"
      >
        <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <span>Lock-in-Device Active · Swadeshi Zero-Cloud Vault (0 KB leaves phone)</span>
      </div>
    );
  }

  if (bandwidthMode === 'edge') {
    return (
      <div
        role="status"
        className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/95 px-3.5 py-2 text-xs font-medium text-emerald-900 dark:text-emerald-200 shadow-lg"
      >
        <Lock className="w-3.5 h-3.5 shrink-0" />
        <span>Edge AI Private Mode (0ms · Zero Cloud) — All processing stays strictly on your device.</span>
      </div>
    );
  }

  if (isOnline && net.profile === 'normal') return null;

  const isOffline = !isOnline || net.profile === 'offline';

  return (
    <div
      role="status"
      className={`fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium shadow-lg ${
        isOffline
          ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/90 text-amber-900 dark:text-amber-200'
          : 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/90 text-emerald-900 dark:text-emerald-200'
      }`}
    >
      {isOffline ? <WifiOff className="w-3.5 h-3.5 shrink-0" /> : <Zap className="w-3.5 h-3.5 shrink-0" />}
      <span>
        {isOffline
          ? 'Offline-First Bharat Engine Active — Local Directory, Math & Desi Units work without internet.'
          : `2G/3G Lite Mode (${net.effectiveType.toUpperCase()}) — Compressed fast responses active.`}
      </span>
    </div>
  );
};
