import { requestBrowserNotificationPermission } from './remindersEngine';

export type PermissionKey = 'microphone' | 'camera' | 'gallery' | 'location' | 'notifications';

export interface AppPermissionsState {
  promptedOnce: boolean;
  microphone: boolean;
  camera: boolean;
  gallery: boolean;
  location: boolean;
  notifications: boolean;
  updatedAt: number;
}

const PERMISSIONS_STORAGE_KEY = 'india_app_permissions_v1';
const USER_NAME_STORAGE_KEY = 'india_user_profile_name_v1';
const GEO_COORDS_STORAGE_KEY = 'india_geo_coords_v1';

const DEFAULT_PERMISSIONS: AppPermissionsState = {
  promptedOnce: false,
  microphone: true,
  camera: true,
  gallery: true,
  location: true,
  notifications: true,
  updatedAt: 0,
};

export function emitPermissionsUpdated(next?: AppPermissionsState): void {
  try {
    window.dispatchEvent(new CustomEvent('india-permissions-updated', { detail: next }));
  } catch {
    // ignore
  }
}

export function readAppPermissions(): AppPermissionsState {
  try {
    const raw = window.localStorage.getItem(PERMISSIONS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PERMISSIONS };
    const parsed = JSON.parse(raw) as Partial<AppPermissionsState>;
    return {
      promptedOnce: Boolean(parsed.promptedOnce),
      microphone: parsed.microphone !== false,
      camera: parsed.camera !== false,
      gallery: parsed.gallery !== false,
      location: parsed.location !== false,
      notifications: parsed.notifications !== false,
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch {
    return { ...DEFAULT_PERMISSIONS };
  }
}

export function saveAppPermissions(next: AppPermissionsState): AppPermissionsState {
  const normalized: AppPermissionsState = {
    promptedOnce: Boolean(next.promptedOnce),
    microphone: Boolean(next.microphone),
    camera: Boolean(next.camera),
    gallery: Boolean(next.gallery),
    location: Boolean(next.location),
    notifications: Boolean(next.notifications),
    updatedAt: Date.now(),
  };
  try {
    window.localStorage.setItem(PERMISSIONS_STORAGE_KEY, JSON.stringify(normalized));
    window.localStorage.setItem(
      'india_notifications_enabled_v1',
      normalized.notifications ? '1' : '0'
    );
  } catch {
    // ignore storage quota errors
  }
  emitPermissionsUpdated(normalized);
  return normalized;
}

export function isPermissionAllowed(key: PermissionKey): boolean {
  return readAppPermissions()[key];
}

export function setSingleAppPermission(
  key: PermissionKey,
  enabled: boolean
): AppPermissionsState {
  const cur = readAppPermissions();
  return saveAppPermissions({
    ...cur,
    promptedOnce: true,
    [key]: enabled,
  });
}

export function disableAllAppPermissions(): AppPermissionsState {
  return saveAppPermissions({
    promptedOnce: true,
    microphone: false,
    camera: false,
    gallery: false,
    location: false,
    notifications: false,
    updatedAt: Date.now(),
  });
}

export async function requestSelectedBrowserPermissionsOnce(
  selection: Omit<AppPermissionsState, 'promptedOnce' | 'updatedAt'>
): Promise<AppPermissionsState> {
  const saved = saveAppPermissions({
    ...selection,
    promptedOnce: true,
    updatedAt: Date.now(),
  });

  // 1. Combined Camera + Microphone single browser prompt (tracks immediately closed)
  if ((selection.microphone || selection.camera) && navigator.mediaDevices?.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selection.microphone,
        video: selection.camera,
      });
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      // Fallback: if combined camera+mic rejected (e.g. desktop without webcam), try audio-only once
      if (selection.microphone && selection.camera) {
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          audioStream.getTracks().forEach((t) => t.stop());
        } catch {
          // ignore declined/missing hardware
        }
      }
    }
  }

  // 2. Single Location lookup & cache so subsequent screens don't re-prompt
  if (selection.location && navigator.geolocation) {
    await new Promise<void>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          try {
            window.localStorage.setItem(
              GEO_COORDS_STORAGE_KEY,
              JSON.stringify({
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
                savedAt: Date.now(),
              })
            );
          } catch {
            // ignore
          }
          resolve();
        },
        () => resolve(),
        { timeout: 3500, maximumAge: 300_000 }
      );
    });
  }

  // 3. Single Notification prompt
  if (selection.notifications) {
    try {
      await requestBrowserNotificationPermission();
    } catch {
      // ignore
    }
  }

  return saved;
}

export function readSavedUserName(): string {
  try {
    return (window.localStorage.getItem(USER_NAME_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveUserProfileName(name: string): string {
  const clean = name.trim().slice(0, 80);
  try {
    if (clean) {
      window.localStorage.setItem(USER_NAME_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(USER_NAME_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
  return clean;
}

export function resolveUserProfileName(
  savedCustomName: string,
  firebaseUser?: { displayName?: string | null; email?: string | null } | null
): string {
  const custom = savedCustomName.trim();
  if (custom) return custom;
  const fbDisplay = firebaseUser?.displayName?.trim();
  if (fbDisplay) return fbDisplay;
  const email = firebaseUser?.email?.trim();
  if (email && email.includes('@')) {
    const local = email.split('@')[0].replace(/[._-]+/g, ' ').trim();
    if (local) {
      return local.replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }
  return 'Guest User';
}
