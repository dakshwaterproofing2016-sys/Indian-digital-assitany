import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), '.aether-data');
const SYNC_DIR = path.join(DATA_DIR, 'cloud-sync');
const MAX_PAYLOAD_BYTES = 6 * 1024 * 1024; // 6 MB safe vault cap

interface StoredVaultRecord {
  syncCode: string;
  salt: string;
  iv: string;
  authTag: string;
  ciphertext: string;
  storeCount: number;
  updatedAt: string;
  deviceLabel?: string;
}

export function normalizeSyncCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 32);
}

export function generateNewSyncCode(): string {
  const partA = crypto.randomBytes(2).toString('hex').toUpperCase();
  const partB = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `INDIA-${partA}-${partB}`;
}

function vaultFilePath(syncCode: string): string | null {
  const clean = normalizeSyncCode(syncCode);
  if (clean.length < 6) return null;
  const hash = crypto.createHash('sha256').update(clean).digest('hex');
  return path.join(SYNC_DIR, `${hash}.json`);
}

function deriveKey(pin: string, saltHex: string): Buffer {
  return crypto.scryptSync(pin, Buffer.from(saltHex, 'hex'), 32);
}

export async function pushCloudVault(input: {
  syncCode?: string;
  pin: string;
  stores: Record<string, string>;
  deviceLabel?: string;
}): Promise<{ syncCode: string; updatedAt: string; storeCount: number }> {
  const cleanPin = String(input.pin || '').trim();
  if (cleanPin.length < 4) {
    throw new Error('Sync PIN must be at least 4 characters.');
  }

  const syncCode = input.syncCode && normalizeSyncCode(input.syncCode).length >= 6
    ? normalizeSyncCode(input.syncCode)
    : generateNewSyncCode();

  const filePath = vaultFilePath(syncCode);
  if (!filePath) {
    throw new Error('Invalid Sync ID format.');
  }

  const sanitizedStores: Record<string, string> = {};
  for (const [k, v] of Object.entries(input.stores || {})) {
    if ((k.startsWith('india_') || k.startsWith('aether_')) && typeof v === 'string') {
      sanitizedStores[k] = v;
    }
  }

  const plaintext = JSON.stringify({
    app: 'INDIA',
    syncedAt: new Date().toISOString(),
    data: sanitizedStores,
  });

  if (Buffer.byteLength(plaintext, 'utf8') > MAX_PAYLOAD_BYTES) {
    throw new Error('Workspace size exceeds 6 MB cloud vault limit.');
  }

  await fsp.mkdir(SYNC_DIR, { recursive: true });

  // Verify existing PIN if vault already exists so nobody can overwrite someone else's Sync ID
  if (fs.existsSync(filePath)) {
    const existingRaw = await fsp.readFile(filePath, 'utf8');
    const existing = JSON.parse(existingRaw) as StoredVaultRecord;
    try {
      const checkKey = deriveKey(cleanPin, existing.salt);
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        checkKey,
        Buffer.from(existing.iv, 'hex')
      );
      decipher.setAuthTag(Buffer.from(existing.authTag, 'hex'));
      decipher.update(existing.ciphertext, 'hex', 'utf8');
      decipher.final('utf8');
    } catch {
      throw new Error('Incorrect PIN for this existing Sync ID.');
    }
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const iv = crypto.randomBytes(12);
  const key = deriveKey(cleanPin, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let ciphertext = cipher.update(plaintext, 'utf8', 'hex');
  ciphertext += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  const updatedAt = new Date().toISOString();

  const record: StoredVaultRecord = {
    syncCode,
    salt,
    iv: iv.toString('hex'),
    authTag,
    ciphertext,
    storeCount: Object.keys(sanitizedStores).length,
    updatedAt,
    deviceLabel: input.deviceLabel ? String(input.deviceLabel).slice(0, 48) : undefined,
  };

  await fsp.writeFile(filePath, JSON.stringify(record, null, 2), 'utf8');

  return {
    syncCode,
    updatedAt,
    storeCount: record.storeCount,
  };
}

export async function pullCloudVault(input: {
  syncCode: string;
  pin: string;
}): Promise<{
  syncCode: string;
  updatedAt: string;
  storeCount: number;
  deviceLabel?: string;
  data: Record<string, string>;
}> {
  const cleanCode = normalizeSyncCode(input.syncCode);
  const cleanPin = String(input.pin || '').trim();
  const filePath = vaultFilePath(cleanCode);

  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error('No Cloud Vault found for this Sync ID.');
  }
  if (cleanPin.length < 4) {
    throw new Error('Enter your 4+ character Sync PIN.');
  }

  const raw = await fsp.readFile(filePath, 'utf8');
  const record = JSON.parse(raw) as StoredVaultRecord;

  try {
    const key = deriveKey(cleanPin, record.salt);
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(record.iv, 'hex')
    );
    decipher.setAuthTag(Buffer.from(record.authTag, 'hex'));
    let decrypted = decipher.update(record.ciphertext, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    const parsed = JSON.parse(decrypted) as { data?: Record<string, string> };
    return {
      syncCode: record.syncCode,
      updatedAt: record.updatedAt,
      storeCount: record.storeCount,
      deviceLabel: record.deviceLabel,
      data: parsed.data || {},
    };
  } catch {
    throw new Error('Incorrect PIN for this Cloud Vault.');
  }
}

export async function getCloudVaultMeta(syncCode: string): Promise<{
  exists: boolean;
  updatedAt?: string;
  storeCount?: number;
  deviceLabel?: string;
}> {
  const filePath = vaultFilePath(syncCode);
  if (!filePath || !fs.existsSync(filePath)) {
    return { exists: false };
  }
  try {
    const raw = await fsp.readFile(filePath, 'utf8');
    const record = JSON.parse(raw) as StoredVaultRecord;
    return {
      exists: true,
      updatedAt: record.updatedAt,
      storeCount: record.storeCount,
      deviceLabel: record.deviceLabel,
    };
  } catch {
    return { exists: false };
  }
}
