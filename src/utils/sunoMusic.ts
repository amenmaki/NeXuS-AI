export interface SunoTrack {
  id: string;
  title: string;
  audioUrl: string;
  streamAudioUrl?: string;
  imageUrl?: string;
  tags?: string;
  duration?: number;
  prompt?: string;
  model?: string;
  createdAt: number;
  taskId?: string;
}

export interface SunoConfigResponse {
  sunoConfigured: boolean;
  defaultModel: string;
  models: string[];
  note?: string;
}

export interface SunoGenerateRequest {
  prompt: string;
  style?: string;
  title?: string;
  instrumental?: boolean;
  customMode?: boolean;
  model?: string;
}

export interface SunoGenerateResponse {
  provider: 'suno';
  taskId: string;
  model: string;
  status: string;
  error?: string;
}

export type SunoTaskStatus =
  | 'PENDING'
  | 'TEXT_SUCCESS'
  | 'FIRST_SUCCESS'
  | 'SUCCESS'
  | 'CREATE_TASK_FAILED'
  | 'GENERATE_AUDIO_FAILED'
  | 'CALLBACK_EXCEPTION'
  | 'SENSITIVE_WORD_ERROR'
  | string;

export interface SunoStatusResponse {
  taskId: string;
  status: SunoTaskStatus;
  tracks: SunoTrack[];
  error?: string;
}

export const SUNO_MODEL_OPTIONS: { id: string; label: string; desc: string }[] = [
  { id: 'V6', label: 'V6', desc: 'Latest flagship vocal & instrumentation' },
  { id: 'V6_1', label: 'V6.1', desc: 'Refined arrangement & crisp mastering' },
  { id: 'V5', label: 'V5', desc: 'Warm studio balance & fast generation' },
  { id: 'V4_5PLUS', label: 'V4.5+', desc: 'Rich dynamic range & longer structure' },
  { id: 'V4_5', label: 'V4.5', desc: 'Reliable genre fusion & clear vocals' },
  { id: 'V4', label: 'V4', desc: 'Classic Suno fidelity' },
];

export const SUNO_VAULT_STORAGE_KEY = 'nexus_suno_vault_v1';
export const SUNO_VAULT_UPDATED_EVENT = 'nexus-music-vault-updated';
const MAX_VAULT_TRACKS = 25;

export function isSafeHttpUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatAudioTime(seconds?: number | null): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function isSunoTerminalStatus(status: string): boolean {
  const upper = status.toUpperCase();
  return (
    upper === 'SUCCESS' ||
    upper.includes('FAIL') ||
    upper.includes('ERROR') ||
    upper.includes('EXCEPTION')
  );
}

export function isSunoErrorStatus(status: string): boolean {
  const upper = status.toUpperCase();
  return upper.includes('FAIL') || upper.includes('ERROR') || upper.includes('EXCEPTION');
}

export function loadMusicVault(): SunoTrack[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SUNO_VAULT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SunoTrack =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.title === 'string' &&
          Boolean(isSafeHttpUrl(item.audioUrl) || isSafeHttpUrl(item.streamAudioUrl))
      )
      .slice(0, MAX_VAULT_TRACKS);
  } catch {
    return [];
  }
}

export function saveTracksToMusicVault(newTracks: SunoTrack[]): SunoTrack[] {
  if (typeof window === 'undefined' || newTracks.length === 0) {
    return loadMusicVault();
  }
  try {
    const existing = loadMusicVault();
    const map = new Map<string, SunoTrack>();
    for (const track of newTracks) {
      const safeAudio = isSafeHttpUrl(track.audioUrl) || isSafeHttpUrl(track.streamAudioUrl);
      if (!safeAudio) continue;
      map.set(track.id, {
        ...track,
        audioUrl: safeAudio,
        streamAudioUrl: isSafeHttpUrl(track.streamAudioUrl) || undefined,
        imageUrl: isSafeHttpUrl(track.imageUrl) || undefined,
      });
    }
    for (const track of existing) {
      if (!map.has(track.id)) {
        map.set(track.id, track);
      }
    }
    const merged = Array.from(map.values())
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .slice(0, MAX_VAULT_TRACKS);
    window.localStorage.setItem(SUNO_VAULT_STORAGE_KEY, JSON.stringify(merged));
    window.dispatchEvent(new CustomEvent(SUNO_VAULT_UPDATED_EVENT));
    return merged;
  } catch {
    return loadMusicVault();
  }
}

export function removeTrackFromMusicVault(trackId: string): SunoTrack[] {
  if (typeof window === 'undefined') return [];
  try {
    const filtered = loadMusicVault().filter((t) => t.id !== trackId);
    window.localStorage.setItem(SUNO_VAULT_STORAGE_KEY, JSON.stringify(filtered));
    window.dispatchEvent(new CustomEvent(SUNO_VAULT_UPDATED_EVENT));
    return filtered;
  } catch {
    return loadMusicVault();
  }
}

export function clearMusicVault(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SUNO_VAULT_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(SUNO_VAULT_UPDATED_EVENT));
  } catch {
    // ignore storage errors
  }
}

export async function fetchSunoConfig(): Promise<SunoConfigResponse> {
  const res = await fetch('/api/music/config', { method: 'GET' });
  if (!res.ok) {
    return {
      sunoConfigured: false,
      defaultModel: 'V6',
      models: SUNO_MODEL_OPTIONS.map((m) => m.id),
    };
  }
  return res.json();
}

export async function startSunoGeneration(
  payload: SunoGenerateRequest
): Promise<SunoGenerateResponse> {
  const res = await fetch('/api/music/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider: 'suno',
      prompt: payload.prompt.trim(),
      style: payload.style?.trim() || undefined,
      title: payload.title?.trim() || undefined,
      instrumental: Boolean(payload.instrumental),
      customMode: Boolean(payload.customMode),
      model: payload.model || 'V6',
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === 'string' && data.error.trim()
        ? data.error
        : `Music generation failed (HTTP ${res.status}).`
    );
  }
  if (!data?.taskId) {
    throw new Error('Music service did not return a task ID.');
  }
  return data as SunoGenerateResponse;
}

export async function pollSunoStatus(taskId: string): Promise<SunoStatusResponse> {
  const res = await fetch(`/api/music/status?taskId=${encodeURIComponent(taskId)}`, {
    method: 'GET',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === 'string' && data.error.trim()
        ? data.error
        : `Failed to check music status (HTTP ${res.status}).`
    );
  }
  const rawTracks = Array.isArray(data?.tracks) ? data.tracks : [];
  const tracks: SunoTrack[] = rawTracks
    .map((t: any, idx: number): SunoTrack | null => {
      const audioUrl = isSafeHttpUrl(t?.audioUrl) || isSafeHttpUrl(t?.streamAudioUrl);
      if (!audioUrl) return null;
      return {
        id: String(t?.id || `${taskId}_${idx}`),
        title: String(t?.title || `NeXuS Track ${idx + 1}`),
        audioUrl,
        streamAudioUrl: isSafeHttpUrl(t?.streamAudioUrl) || undefined,
        imageUrl: isSafeHttpUrl(t?.imageUrl) || undefined,
        tags: typeof t?.tags === 'string' ? t.tags : undefined,
        duration: typeof t?.duration === 'number' ? t.duration : undefined,
        prompt: typeof t?.prompt === 'string' ? t.prompt : undefined,
        model: typeof t?.model === 'string' ? t.model : undefined,
        createdAt: typeof t?.createdAt === 'number' ? t.createdAt : Date.now(),
        taskId,
      };
    })
    .filter((t: SunoTrack | null): t is SunoTrack => Boolean(t));

  return {
    taskId: String(data?.taskId || taskId),
    status: String(data?.status || 'PENDING'),
    tracks,
    error: typeof data?.error === 'string' ? data.error : undefined,
  };
}
