export type StoredMediaKind = 'video' | 'image' | 'audio';

export interface StoredMediaRecord {
  id: string;
  kind: StoredMediaKind;
  title: string;
  prompt: string;
  mimeType: string;
  aspectRatio?: string;
  duration?: string;
  model?: string;
  createdAt: number;
  blob?: Blob;
  remoteUrl?: string;
}

export interface StoredMediaEntry {
  id: string;
  kind: StoredMediaKind;
  title: string;
  prompt: string;
  mimeType: string;
  aspectRatio?: string;
  duration?: string;
  model?: string;
  createdAt: number;
  url: string;
  sizeBytes?: number;
}

const DB_NAME = 'nexus_media_library_db';
const DB_VERSION = 1;
const STORE_NAME = 'media_items';
const MAX_STORED_ITEMS = 60;

const activeObjectUrls = new Map<string, string>();

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open media library database.'));
  });
}

async function resolveSrcToBlobOrRemote(
  src: string,
  fallbackMime: string
): Promise<{ blob?: Blob; remoteUrl?: string; mimeType: string }> {
  const trimmed = (src || '').trim();
  if (!trimmed) {
    throw new Error('Empty media source.');
  }

  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    const res = await fetch(trimmed);
    const blob = await res.blob();
    return {
      blob,
      mimeType: blob.type || fallbackMime,
    };
  }

  try {
    const res = await fetch(trimmed, { signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const blob = await res.blob();
      return {
        blob,
        remoteUrl: trimmed,
        mimeType: blob.type || fallbackMime,
      };
    }
  } catch {
    // CORS or transient network error on third-party video CDN — store remote URL
  }

  return {
    remoteUrl: trimmed,
    mimeType: fallbackMime,
  };
}

function hydrateRecord(record: StoredMediaRecord): StoredMediaEntry | null {
  let url = record.remoteUrl || '';
  if (record.blob) {
    const cached = activeObjectUrls.get(record.id);
    if (cached) {
      url = cached;
    } else {
      url = URL.createObjectURL(record.blob);
      activeObjectUrls.set(record.id, url);
    }
  }
  if (!url) return null;

  return {
    id: record.id,
    kind: record.kind,
    title: record.title,
    prompt: record.prompt,
    mimeType: record.mimeType,
    aspectRatio: record.aspectRatio,
    duration: record.duration,
    model: record.model,
    createdAt: record.createdAt,
    url,
    sizeBytes: record.blob?.size,
  };
}

export async function saveMediaToLibrary(input: {
  id?: string;
  kind: StoredMediaKind;
  title?: string;
  prompt: string;
  src: string;
  mimeType?: string;
  aspectRatio?: string;
  duration?: string;
  model?: string;
}): Promise<StoredMediaEntry | null> {
  try {
    const defaultMime =
      input.kind === 'video' ? 'video/webm' : input.kind === 'audio' ? 'audio/wav' : 'image/png';
    const fallbackTitle =
      input.kind === 'video' ? 'NeXuS Video' : input.kind === 'audio' ? 'NeXuS Voice' : 'NeXuS Image';
    const resolved = await resolveSrcToBlobOrRemote(input.src, input.mimeType || defaultMime);
    const id = input.id || `${input.kind}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const record: StoredMediaRecord = {
      id,
      kind: input.kind,
      title: (input.title || input.prompt || fallbackTitle).slice(0, 120),
      prompt: (input.prompt || '').slice(0, 400),
      mimeType: resolved.mimeType,
      aspectRatio: input.aspectRatio,
      duration: input.duration,
      model: input.model,
      createdAt: Date.now(),
      blob: resolved.blob,
      remoteUrl: resolved.remoteUrl,
    };

    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    // Enforce max cap cleanly
    const all = await listMediaFromLibrary();
    if (all.length > MAX_STORED_ITEMS) {
      const toRemove = all.slice(MAX_STORED_ITEMS);
      for (const item of toRemove) {
        await deleteMediaFromLibrary(item.id);
      }
    }

    const hydrated = hydrateRecord(record);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nexus-media-library-updated'));
    }
    return hydrated;
  } catch {
    return null;
  }
}

export async function listMediaFromLibrary(): Promise<StoredMediaEntry[]> {
  try {
    const db = await openMediaDb();
    const rows = await new Promise<StoredMediaRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as StoredMediaRecord[]) || []);
      req.onerror = () => reject(req.error);
    });

    rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return rows.map(hydrateRecord).filter((x): x is StoredMediaEntry => Boolean(x));
  } catch {
    return [];
  }
}

export async function deleteMediaFromLibrary(id: string): Promise<void> {
  try {
    const existingUrl = activeObjectUrls.get(id);
    if (existingUrl) {
      URL.revokeObjectURL(existingUrl);
      activeObjectUrls.delete(id);
    }
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nexus-media-library-updated'));
    }
  } catch {
    // Ignore storage delete errors
  }
}

export async function clearMediaLibrary(): Promise<void> {
  try {
    for (const url of activeObjectUrls.values()) {
      URL.revokeObjectURL(url);
    }
    activeObjectUrls.clear();
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nexus-media-library-updated'));
    }
  } catch {
    // Ignore clear errors
  }
}
