/**
 * NeXuS Encrypted Smart Memory Vault (Web Crypto AES-GCM 256-bit)
 * Encrypts user memory records client-side before saving to localStorage.
 * Key material is stored strictly in IndexedDB (never hardcoded in source).
 */

export type MemoryCategory = 'Identity' | 'Preference' | 'Project' | 'Goal' | 'Rule';

export interface SmartMemoryItem {
  id: string;
  category: MemoryCategory;
  title: string;
  content: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

const VAULT_STORAGE_KEY_PREFIX = 'nexus_encrypted_memory_v1_';
const KEY_DB_NAME = 'nexus_crypto_vault_db';
const KEY_STORE_NAME = 'vault_keys';
const KEY_RECORD_ID = 'smart_memory_aes_256';

interface EncryptedEnvelope {
  v: 1;
  iv: string;
  ct: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(KEY_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KEY_STORE_NAME)) {
        db.createObjectStore(KEY_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open key DB'));
  });
}

async function getOrCreateVaultKey(): Promise<CryptoKey | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  try {
    const db = await openKeyDb();
    const existing = await new Promise<CryptoKey | null>(resolve => {
      const tx = db.transaction(KEY_STORE_NAME, 'readonly');
      const req = tx.objectStore(KEY_STORE_NAME).get(KEY_RECORD_ID);
      req.onsuccess = () => resolve(req.result?.key || null);
      req.onerror = () => resolve(null);
    });
    if (existing) return existing;

    const generated = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(KEY_STORE_NAME, 'readwrite');
      tx.objectStore(KEY_STORE_NAME).put({ id: KEY_RECORD_ID, key: generated });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    return generated;
  } catch {
    return null;
  }
}

export function getMemoryStorageKey(uid: string | null): string {
  return `${VAULT_STORAGE_KEY_PREFIX}${uid || 'guest'}`;
}

export async function loadEncryptedMemories(uid: string | null): Promise<{
  items: SmartMemoryItem[];
  encrypted: boolean;
}> {
  const storageKey = getMemoryStorageKey(uid);
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      const key = await getOrCreateVaultKey();
      return { items: [], encrypted: Boolean(key) };
    }

    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return { items: parsed as SmartMemoryItem[], encrypted: false };
    }

    if (parsed && parsed.v === 1 && typeof parsed.iv === 'string' && typeof parsed.ct === 'string') {
      const key = await getOrCreateVaultKey();
      if (!key) return { items: [], encrypted: false };
      const ivBytes = base64ToBytes(parsed.iv);
      const ctBytes = base64ToBytes(parsed.ct);
      const decrypted = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: ivBytes as BufferSource },
        key,
        ctBytes as BufferSource
      );
      const jsonStr = new TextDecoder().decode(decrypted);
      const list = JSON.parse(jsonStr);
      return {
        items: Array.isArray(list) ? (list as SmartMemoryItem[]) : [],
        encrypted: true,
      };
    }

    return { items: [], encrypted: false };
  } catch {
    return { items: [], encrypted: false };
  }
}

export async function saveEncryptedMemories(
  uid: string | null,
  items: SmartMemoryItem[]
): Promise<{ encrypted: boolean }> {
  const storageKey = getMemoryStorageKey(uid);
  const safeItems = items.slice(0, 100);
  try {
    const key = await getOrCreateVaultKey();
    if (key) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encoded = new TextEncoder().encode(JSON.stringify(safeItems));
      const cipherBuf = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        encoded
      );
      const envelope: EncryptedEnvelope = {
        v: 1,
        iv: bytesToBase64(iv),
        ct: bytesToBase64(new Uint8Array(cipherBuf)),
      };
      localStorage.setItem(storageKey, JSON.stringify(envelope));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('nexus-memory-updated', { detail: { count: safeItems.length } }));
      }
      return { encrypted: true };
    }

    localStorage.setItem(storageKey, JSON.stringify(safeItems));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nexus-memory-updated', { detail: { count: safeItems.length } }));
    }
    return { encrypted: false };
  } catch {
    return { encrypted: false };
  }
}

export async function buildActiveMemoryPromptBlock(uid: string | null): Promise<string> {
  const { items } = await loadEncryptedMemories(uid);
  const active = items.filter(m => m.active && m.content.trim().length > 0).slice(0, 18);
  if (active.length === 0) return '';
  const lines = active.map(m => `- [${m.category}] ${m.title}: ${m.content.trim()}`);
  return `USER SMART MEMORY CONTEXT (use subtly to personalize answers):\n${lines.join('\n')}`;
}
