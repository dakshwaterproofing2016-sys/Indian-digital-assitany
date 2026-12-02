import { type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { DirectGeneratedApp } from '../types/aether';
import { resilientJsonFetch } from './resilientFetch';

const SAFE_APP_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;

export function makeShareableAppId(title: string): string {
  const slug = (title || 'india-app')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24) || 'app';
  const rand = Math.random().toString(36).slice(2, 8);
  const candidate = `${slug}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '-');
  return candidate.length >= 4 ? candidate.slice(0, 64) : `app-${rand}`;
}

export async function publishMiniApp(
  app: DirectGeneratedApp,
  currentUser: User | null,
  lockInDevice = false
): Promise<{ appId: string; shareUrl: string; storedInCloud: boolean }> {
  const existingId = app.id && SAFE_APP_ID_RE.test(app.id) ? app.id : '';
  const appId = existingId || makeShareableAppId(app.title);
  const safeTitle = (app.title || 'INDIA Mini App').trim().slice(0, 100) || 'INDIA Mini App';
  const safeTagline = (app.tagline || '').trim().slice(0, 240);
  const safeCategory = (app.category || 'Utility').trim().slice(0, 48) || 'Utility';
  const safeHtml = (app.html || '').slice(0, 524288);

  if (safeHtml.length < 10) {
    throw new Error('App HTML is too short to publish.');
  }

  let storedInCloud = false;
  if (!lockInDevice && currentUser && currentUser.uid && currentUser.emailVerified) {
    const docPath = `publishedApps/${appId}`;
    const docRef = doc(db, 'publishedApps', appId);
    let alreadyExists = false;
    try {
      const snap = await getDoc(docRef);
      alreadyExists = snap.exists();
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, docPath);
    }

    if (!alreadyExists) {
      try {
        await setDoc(docRef, {
          id: appId,
          ownerId: currentUser.uid,
          title: safeTitle,
          tagline: safeTagline,
          category: safeCategory,
          html: safeHtml,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        storedInCloud = true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, docPath);
      }
    } else {
      try {
        await updateDoc(docRef, {
          title: safeTitle,
          tagline: safeTagline,
          category: safeCategory,
          html: safeHtml,
          updatedAt: serverTimestamp(),
        });
        storedInCloud = true;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, docPath);
      }
    }
  }

  // Always mirror on server store too so shared ?app=<id> links resolve cleanly across visitors/devices
  try {
    await resilientJsonFetch<{ appId: string }>('/api/apps/publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        appId,
        title: safeTitle,
        tagline: safeTagline,
        category: safeCategory,
        html: safeHtml,
      }),
    });
  } catch (err) {
    if (!storedInCloud) {
      throw err;
    }
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return {
    appId,
    shareUrl: `${origin}/?app=${encodeURIComponent(appId)}`,
    storedInCloud,
  };
}

export async function fetchPublishedMiniApp(appId: string): Promise<DirectGeneratedApp | null> {
  const cleanId = appId.trim();
  if (!SAFE_APP_ID_RE.test(cleanId)) return null;

  try {
    const res = await fetch(`/api/apps/shared/${encodeURIComponent(cleanId)}`);
    if (res.ok) {
      const data = (await res.json()) as {
        id: string;
        title: string;
        tagline: string;
        category: string;
        html: string;
      };
      if (data && typeof data.html === 'string') {
        return {
          id: data.id || cleanId,
          title: data.title || 'INDIA Mini App',
          tagline: data.tagline || '',
          category: data.category || 'Utility',
          html: data.html,
          prompt: data.tagline || data.title || '',
        };
      }
    }
  } catch {
    // fallback to Firestore below
  }

  const docPath = `publishedApps/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'publishedApps', cleanId));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (!data || typeof data.html !== 'string') return null;
    return {
      id: String(data.id || cleanId),
      title: String(data.title || 'INDIA Mini App'),
      tagline: String(data.tagline || ''),
      category: String(data.category || 'Utility'),
      html: data.html,
      prompt: String(data.tagline || data.title || ''),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, docPath);
  }
}
