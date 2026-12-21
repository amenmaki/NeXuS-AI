import { GeminiVoiceName } from '../components/VoiceStudioModal';

export type WakeVoiceSlotIndex = 1 | 2 | 3 | 4;

export interface WakeVoiceSlot {
  slotIndex: WakeVoiceSlotIndex;
  enabled: boolean;
  speakerName: string;
  wakePhrase: string;
  responseVoice: GeminiVoiceName;
  sampleDurationMs: number;
  avgPitchHz: number;
  energyLevel: number;
  enrolledAt?: number;
}

export interface HelperSettings {
  activeVoiceCount: WakeVoiceSlotIndex;
  alwaysListening: boolean;
  speakReplies: boolean;
  slots: WakeVoiceSlot[];
}

export const HELPER_SETTINGS_UPDATED_EVENT = 'nexus-helper-settings-updated';

const DEFAULT_SLOTS: WakeVoiceSlot[] = [
  {
    slotIndex: 1,
    enabled: true,
    speakerName: 'Primary Voice',
    wakePhrase: 'Hey NeXuS',
    responseVoice: 'Kore',
    sampleDurationMs: 0,
    avgPitchHz: 0,
    energyLevel: 0,
  },
  {
    slotIndex: 2,
    enabled: false,
    speakerName: 'Voice 2',
    wakePhrase: 'NeXuS Wake Up',
    responseVoice: 'Zephyr',
    sampleDurationMs: 0,
    avgPitchHz: 0,
    energyLevel: 0,
  },
  {
    slotIndex: 3,
    enabled: false,
    speakerName: 'Voice 3',
    wakePhrase: 'Open NeXuS',
    responseVoice: 'Aoede',
    sampleDurationMs: 0,
    avgPitchHz: 0,
    energyLevel: 0,
  },
  {
    slotIndex: 4,
    enabled: false,
    speakerName: 'Voice 4',
    wakePhrase: 'NeXuS Pro',
    responseVoice: 'Fenrir',
    sampleDurationMs: 0,
    avgPitchHz: 0,
    energyLevel: 0,
  },
];

export function getHelperStorageKey(uid?: string | null): string {
  return `nexus_helper_settings_v1_${uid || 'guest'}`;
}

export function loadHelperSettings(uid?: string | null): HelperSettings {
  try {
    const raw =
      localStorage.getItem(getHelperStorageKey(uid)) ||
      localStorage.getItem(getHelperStorageKey(null));
    if (!raw) {
      return {
        activeVoiceCount: 1,
        alwaysListening: false,
        speakReplies: true,
        slots: DEFAULT_SLOTS.map(s => ({ ...s })),
      };
    }
    const parsed = JSON.parse(raw);
    const count = Math.max(1, Math.min(4, Number(parsed?.activeVoiceCount || 1))) as WakeVoiceSlotIndex;
    const mergedSlots: WakeVoiceSlot[] = DEFAULT_SLOTS.map(def => {
      const found = Array.isArray(parsed?.slots)
        ? parsed.slots.find((s: any) => Number(s?.slotIndex) === def.slotIndex)
        : null;
      return {
        ...def,
        ...(found && typeof found === 'object' ? found : {}),
        slotIndex: def.slotIndex,
        enabled: def.slotIndex <= count,
        speakerName: String(found?.speakerName || def.speakerName),
        wakePhrase: String(found?.wakePhrase || def.wakePhrase),
        responseVoice: (found?.responseVoice || def.responseVoice) as GeminiVoiceName,
        sampleDurationMs: Number(found?.sampleDurationMs || 0),
        avgPitchHz: Number(found?.avgPitchHz || 0),
        energyLevel: Number(found?.energyLevel || 0),
      };
    });
    return {
      activeVoiceCount: count,
      alwaysListening: Boolean(parsed?.alwaysListening),
      speakReplies: parsed?.speakReplies !== false,
      slots: mergedSlots,
    };
  } catch {
    return {
      activeVoiceCount: 1,
      alwaysListening: false,
      speakReplies: true,
      slots: DEFAULT_SLOTS.map(s => ({ ...s })),
    };
  }
}

export function saveHelperSettings(uid: string | null | undefined, settings: HelperSettings): void {
  try {
    const normalized: HelperSettings = {
      ...settings,
      slots: settings.slots.map(s => ({
        ...s,
        enabled: s.slotIndex <= settings.activeVoiceCount,
      })),
    };
    localStorage.setItem(getHelperStorageKey(uid), JSON.stringify(normalized));
    window.dispatchEvent(new CustomEvent(HELPER_SETTINGS_UPDATED_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function matchWakePhrase(
  transcript: string,
  settings: HelperSettings
): { matchedSlot: WakeVoiceSlot | null; remainderCommand: string } {
  const raw = transcript.trim();
  if (!raw) return { matchedSlot: null, remainderCommand: '' };
  const lower = raw.toLowerCase();

  const activeSlots = settings.slots.filter(s => s.slotIndex <= settings.activeVoiceCount && s.enabled);

  // 1. Check specific / longest wake phrases first so Slot 1 ("Hey NeXuS") never hijacks Slots 2–4
  const sortedSlots = [...activeSlots].sort(
    (a, b) => b.wakePhrase.trim().length - a.wakePhrase.trim().length
  );

  for (const slot of sortedSlots) {
    const phrase = slot.wakePhrase.trim();
    if (!phrase) continue;
    const phraseLower = phrase.toLowerCase();
    const phoneticVariant = phraseLower.replace(/nexus/g, 'nexis');
    if (lower.includes(phraseLower) || (phoneticVariant !== phraseLower && lower.includes(phoneticVariant))) {
      const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const cleaned = raw
        .replace(new RegExp(escaped, 'gi'), '')
        .replace(/\bhey\s+nex(us|is)\b/gi, '')
        .replace(/^[\s,!.:;-]+/, '')
        .trim();
      return { matchedSlot: slot, remainderCommand: cleaned };
    }
  }

  // 2. Generic fallback: bare "nexus" / "nexis" only if no specific phrase matched
  if (/\bnex(us|is)\b/i.test(raw) && activeSlots.length > 0) {
    const fallbackSlot =
      activeSlots.find(s => s.wakePhrase.toLowerCase().includes('nexus')) || activeSlots[0];
    const cleaned = raw
      .replace(/\bhey\s+nex(us|is)\b/gi, '')
      .replace(/\bnex(us|is)\b/gi, '')
      .replace(/^[\s,!.:;-]+/, '')
      .trim();
    return { matchedSlot: fallbackSlot, remainderCommand: cleaned };
  }

  return { matchedSlot: null, remainderCommand: raw };
}

export async function recordWakeVoiceSample(durationMs = 2000): Promise<{
  sampleDurationMs: number;
  avgPitchHz: number;
  energyLevel: number;
}> {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    throw new Error('Microphone recording is not supported in this browser.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) {
    stream.getTracks().forEach(t => t.stop());
    return { sampleDurationMs: durationMs, avgPitchHz: 185, energyLevel: 42 };
  }

  const audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => {});
  }

  const source = audioCtx.createMediaStreamSource(stream);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);

  const freqData = new Uint8Array(analyser.frequencyBinCount);
  const timeData = new Uint8Array(analyser.fftSize);
  let energyAcc = 0;
  let pitchAcc = 0;
  let samples = 0;
  const start = performance.now();

  try {
    await new Promise<void>(resolve => {
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        resolve();
      };
      const safetyTimer = window.setTimeout(done, durationMs + 1000);

      const tick = () => {
        if (finished) return;
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);

        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const norm = (timeData[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        energyAcc += rms * 100;

        let weightedSum = 0;
        let magSum = 0;
        const binHz = audioCtx.sampleRate / analyser.fftSize;
        for (let b = 2; b < Math.min(80, freqData.length); b++) {
          const m = freqData[b];
          weightedSum += b * binHz * m;
          magSum += m;
        }
        if (magSum > 0) {
          pitchAcc += weightedSum / magSum;
        } else {
          pitchAcc += 165;
        }
        samples += 1;

        if (performance.now() - start >= durationMs) {
          window.clearTimeout(safetyTimer);
          done();
        } else {
          window.setTimeout(tick, 90);
        }
      };
      tick();
    });
  } finally {
    stream.getTracks().forEach(t => t.stop());
    audioCtx.close().catch(() => {});
  }

  return {
    sampleDurationMs: durationMs,
    avgPitchHz: Math.max(85, Math.min(420, Math.round(pitchAcc / Math.max(1, samples)))),
    energyLevel: Math.max(8, Math.min(100, Math.round((energyAcc / Math.max(1, samples)) * 2.5))),
  };
}
