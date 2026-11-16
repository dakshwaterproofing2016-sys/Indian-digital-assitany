import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), '.aether-data');
const AUTH_FILE = path.join(DATA_DIR, 'founder-auth.json');

interface FounderAuthStore {
  salt: string;
  passkeyHash: string;
  tokenSecret: string;
  updatedAt: string;
}

function getAllowedOwnerEmail(): string {
  return (process.env.FOUNDER_EMAIL || 'dakshwaterproofing2016@gmail.com').trim().toLowerCase();
}

function ensureDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readStore(): FounderAuthStore | null {
  try {
    if (!fs.existsSync(AUTH_FILE)) return null;
    const raw = fs.readFileSync(AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<FounderAuthStore>;
    if (parsed?.salt && parsed?.passkeyHash && parsed?.tokenSecret) {
      return parsed as FounderAuthStore;
    }
    return null;
  } catch {
    return null;
  }
}

function writeStore(store: FounderAuthStore): void {
  ensureDir();
  fs.writeFileSync(AUTH_FILE, JSON.stringify(store, null, 2), 'utf8');
}

function hashPasskey(passkey: string, salt: string): string {
  return crypto.scryptSync(passkey, salt, 64).toString('hex');
}

function signToken(tokenSecret: string): string {
  const issuedAt = Date.now().toString();
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = `${issuedAt}.${nonce}`;
  const sig = crypto.createHmac('sha256', tokenSecret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function isFounderConfigured(): boolean {
  if (process.env.FOUNDER_PASSKEY && process.env.FOUNDER_PASSKEY.trim().length >= 4) {
    return true;
  }
  return Boolean(readStore());
}

export function verifyFounderToken(token: string | undefined | null): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [issuedAt, nonce, sig] = parts;
  if (!issuedAt || !nonce || !sig) return false;

  const store = readStore();
  const secret =
    store?.tokenSecret ||
    (process.env.FOUNDER_PASSKEY
      ? crypto.createHash('sha256').update(process.env.FOUNDER_PASSKEY).digest('hex')
      : '');
  if (!secret) return false;

  const expected = crypto.createHmac('sha256', secret).update(`${issuedAt}.${nonce}`).digest('hex');
  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function setupFounderPasskey(ownerEmail: string, passkey: string): { ok: true; token: string } | { ok: false; error: string } {
  const existing = readStore();
  if (existing || (process.env.FOUNDER_PASSKEY && process.env.FOUNDER_PASSKEY.trim().length >= 4)) {
    return { ok: false, error: 'Founder passkey is already set. Please unlock using your passkey.' };
  }

  const normalizedEmail = (ownerEmail || '').trim().toLowerCase();
  if (normalizedEmail !== getAllowedOwnerEmail()) {
    return { ok: false, error: 'Owner verification failed. Only the founder can configure this lock.' };
  }

  const cleanPasskey = (passkey || '').trim();
  if (cleanPasskey.length < 4) {
    return { ok: false, error: 'Please choose a passkey of at least 4 characters.' };
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const tokenSecret = crypto.randomBytes(32).toString('hex');
  const passkeyHash = hashPasskey(cleanPasskey, salt);

  writeStore({
    salt,
    passkeyHash,
    tokenSecret,
    updatedAt: new Date().toISOString(),
  });

  return { ok: true, token: signToken(tokenSecret) };
}

export function unlockFounderWithPasskey(passkey: string): { ok: true; token: string } | { ok: false; error: string } {
  const cleanPasskey = (passkey || '').trim();
  if (!cleanPasskey) {
    return { ok: false, error: 'Please enter your founder passkey.' };
  }

  const store = readStore();
  if (store) {
    const candidateHex = hashPasskey(cleanPasskey, store.salt);
    try {
      const a = Buffer.from(candidateHex, 'hex');
      const b = Buffer.from(store.passkeyHash, 'hex');
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        return { ok: true, token: signToken(store.tokenSecret) };
      }
    } catch {
      // fall through
    }
    return { ok: false, error: 'Incorrect founder passkey.' };
  }

  if (process.env.FOUNDER_PASSKEY && process.env.FOUNDER_PASSKEY.trim().length >= 4) {
    const envPass = process.env.FOUNDER_PASSKEY.trim();
    const a = Buffer.from(cleanPasskey);
    const b = Buffer.from(envPass);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      const secret = crypto.createHash('sha256').update(envPass).digest('hex');
      return { ok: true, token: signToken(secret) };
    }
    return { ok: false, error: 'Incorrect founder passkey.' };
  }

  return { ok: false, error: 'Founder passkey is not configured yet.' };
}

export function changeFounderPasskey(
  currentPasskey: string,
  newPasskey: string
): { ok: true; token: string } | { ok: false; error: string } {
  const check = unlockFounderWithPasskey(currentPasskey);
  if (!check.ok) {
    return check;
  }

  const cleanNext = (newPasskey || '').trim();
  if (cleanNext.length < 4) {
    return { ok: false, error: 'New passkey must be at least 4 characters.' };
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const tokenSecret = crypto.randomBytes(32).toString('hex');
  const passkeyHash = hashPasskey(cleanNext, salt);

  writeStore({
    salt,
    passkeyHash,
    tokenSecret,
    updatedAt: new Date().toISOString(),
  });

  return { ok: true, token: signToken(tokenSecret) };
}
