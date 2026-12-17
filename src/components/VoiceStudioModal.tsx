import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Volume2,
  Play,
  Square,
  Loader2,
  Mic,
  Sparkles,
  Check,
  Wand2,
  VolumeX
} from 'lucide-react';

import { acquireMicrophoneWithFallback } from '../utils/audioDevice';

export type GeminiVoiceName =
  // Female Voices
  | 'Kore'
  | 'Zephyr'
  | 'Aoede'
  | 'Leda'
  | 'Autonoe'
  | 'Callirrhoe'
  | 'Despina'
  | 'Erinome'
  | 'Laomedeia'
  | 'Sulafat'
  // Male Voices
  | 'Puck'
  | 'Charon'
  | 'Fenrir'
  | 'Orus'
  | 'Achird'
  | 'Algenib'
  | 'Algieba'
  | 'Alnilam'
  | 'Enceladus'
  | 'Gacrux';

export interface VoiceSettings {
  voiceName: GeminiVoiceName;
  voiceStyle: string;
  useVoiceDesign: boolean;
  autoSpeak: boolean;
  calibrationSummary?: string;
}

export const GEMINI_VOICES: {
  name: GeminiVoiceName;
  gender: 'female' | 'male';
  tone: string;
  tag: string;
}[] = [
  // Female
  { name: 'Kore', gender: 'female', tone: 'Clear, balanced & poised', tag: 'Default' },
  { name: 'Zephyr', gender: 'female', tone: 'Smooth, airy & conversational', tag: 'Natural' },
  { name: 'Aoede', gender: 'female', tone: 'Warm, melodic & articulate', tag: 'Warm' },
  { name: 'Leda', gender: 'female', tone: 'Crisp, bright & refined', tag: 'Studio' },
  { name: 'Autonoe', gender: 'female', tone: 'Bright, optimistic & lively', tag: 'Upbeat' },
  { name: 'Callirrhoe', gender: 'female', tone: 'Easy-going & approachable', tag: 'Friendly' },
  { name: 'Despina', gender: 'female', tone: 'Smooth, polished & calm', tag: 'Calm' },
  { name: 'Erinome', gender: 'female', tone: 'Clear, direct & expressive', tag: 'Crisp' },
  { name: 'Laomedeia', gender: 'female', tone: 'Upbeat, bright storytelling voice', tag: 'Story' },
  { name: 'Sulafat', gender: 'female', tone: 'Warm, rich & empathetic tone', tag: 'Empathy' },
  // Male
  { name: 'Puck', gender: 'male', tone: 'Upbeat, expressive & energetic', tag: 'Dynamic' },
  { name: 'Charon', gender: 'male', tone: 'Deep, authoritative & calm', tag: 'Executive' },
  { name: 'Fenrir', gender: 'male', tone: 'Bold, resonant & direct', tag: 'Strong' },
  { name: 'Orus', gender: 'male', tone: 'Steady, grounded & composed', tag: 'Focused' },
  { name: 'Achird', gender: 'male', tone: 'Friendly, youthful & clear', tag: 'Friendly' },
  { name: 'Algenib', gender: 'male', tone: 'Textured, gravelly & dramatic', tag: 'Cinema' },
  { name: 'Algieba', gender: 'male', tone: 'Smooth baritone narrator', tag: 'Narrator' },
  { name: 'Alnilam', gender: 'male', tone: 'Firm, confident & precise', tag: 'Direct' },
  { name: 'Enceladus', gender: 'male', tone: 'Soft-spoken, calm & airy', tag: 'Gentle' },
  { name: 'Gacrux', gender: 'male', tone: 'Mature, steady documentary voice', tag: 'Mature' },
];

const STYLE_PRESETS = [
  { label: 'Natural', value: '' },
  { label: 'Executive Brief', value: 'Clear, concise executive assistant with confident pacing' },
  { label: 'Warm & Friendly', value: 'Warm, approachable, conversational and clear' },
  { label: 'Deep & Calm', value: 'Deep, relaxed, steady measured pacing' },
  { label: 'High Energy', value: 'Upbeat, lively, crisp articulation and energetic tone' },
];

interface VoiceStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: VoiceSettings;
  onUpdateSettings: (next: VoiceSettings) => void;
  onPreviewVoice: (voiceName: GeminiVoiceName, style?: string, useVoiceDesign?: boolean) => Promise<void>;
  previewingVoice: string | null;
  onStopPlayback: () => void;
  isPlayingAudio: boolean;
}

async function parseJsonSafe(res: Response) {
  const contentType = res.headers.get('content-type') || '';
  const rawBody = await res.text();
  if (contentType.includes('application/json') || (!rawBody.trimStart().startsWith('<') && rawBody.trim().length > 0)) {
    try {
      return JSON.parse(rawBody);
    } catch {
      return null;
    }
  }
  return null;
}

export function VoiceStudioModal({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  onPreviewVoice,
  previewingVoice,
  onStopPlayback,
  isPlayingAudio,
}: VoiceStudioModalProps) {
  const [isRecordingSample, setIsRecordingSample] = useState(false);
  const [isAnalyzingSample, setIsAnalyzingSample] = useState(false);
  const [sampleSeconds, setSampleSeconds] = useState(0);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const [genderFilter, setGenderFilter] = useState<'all' | 'female' | 'male'>('all');

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
      }
    };
  }, []);

  if (!isOpen) return null;

  const filteredVoices = GEMINI_VOICES.filter(
    v => genderFilter === 'all' || v.gender === genderFilter
  );

  const stopRecordingSample = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setIsRecordingSample(false);
  };

  const startRecordingSample = async () => {
    setSampleError(null);
    const { stream, notice } = await acquireMicrophoneWithFallback();
    if (!stream) {
      setSampleError(notice || 'No microphone available on this device.');
      return;
    }

    try {
      streamRef.current = stream;
      chunksRef.current = [];

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorderRef.current = recorder;

      recorder.ondataavailable = event => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        streamRef.current = null;

        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 500) {
          setSampleError('Recording was too short. Please speak clearly for a few seconds.');
          return;
        }

        setIsAnalyzingSample(true);
        try {
          const base64Audio = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const result = String(reader.result || '');
              const idx = result.indexOf(',');
              resolve(idx >= 0 ? result.slice(idx + 1) : result);
            };
            reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
            reader.readAsDataURL(blob);
          });

          const res = await fetch('/api/analyze-voice', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: base64Audio,
              mimeType: blob.type || 'audio/webm',
            }),
          });

          const data = await parseJsonSafe(res);
          if (!data || !res.ok) {
            throw new Error(data?.error || `Voice calibration failed (HTTP ${res.status})`);
          }

          const matchedVoice = data.recommendedVoice as GeminiVoiceName;
          const matchedStyle = String(data.voiceStyle || '');
          const summary = String(data.summary || `Matched to ${matchedVoice}.`);

          onUpdateSettings({
            ...settings,
            voiceName: matchedVoice,
            voiceStyle: matchedStyle,
            useVoiceDesign: true,
            calibrationSummary: summary,
          });
        } catch (err: any) {
          setSampleError(err?.message || 'Unable to analyze voice sample.');
        } finally {
          setIsAnalyzingSample(false);
        }
      };

      recorder.start();
      setSampleSeconds(0);
      setIsRecordingSample(true);
      timerRef.current = window.setInterval(() => {
        setSampleSeconds(s => {
          if (s >= 29) {
            stopRecordingSample();
            return 30;
          }
          return s + 1;
        });
      }, 1000);
    } catch (err: any) {
      setSampleError(err?.message || 'Microphone access denied.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#0d1426] border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-800 bg-[#0a1020] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <Volume2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">NeXuS Voice Studio</h3>
              <p className="text-[11px] text-slate-400">
                Select any neural voice, tune speaking style, or match your own tone
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isPlayingAudio && (
              <button
                onClick={onStopPlayback}
                className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                Stop Audio
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Auto-Speak & Voice Design Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={() => onUpdateSettings({ ...settings, autoSpeak: !settings.autoSpeak })}
              className={`p-3.5 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                settings.autoSpeak
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                  : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {settings.autoSpeak ? (
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-500" />
                )}
                <div>
                  <div className="text-xs font-bold">Auto-Speak Replies</div>
                  <div className="text-[11px] text-slate-400">
                    {settings.autoSpeak ? 'Reads every reply automatically' : 'Click speaker on messages'}
                  </div>
                </div>
              </div>
              <span
                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                  settings.autoSpeak ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {settings.autoSpeak ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              onClick={() => onUpdateSettings({ ...settings, useVoiceDesign: !settings.useVoiceDesign })}
              className={`p-3.5 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                settings.useVoiceDesign
                  ? 'bg-indigo-500/10 border-indigo-500/40 text-indigo-200'
                  : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Sparkles className={`w-4 h-4 ${settings.useVoiceDesign ? 'text-indigo-400' : 'text-slate-500'}`} />
                <div>
                  <div className="text-xs font-bold">Voice Design Engine</div>
                  <div className="text-[11px] text-slate-400">
                    {settings.useVoiceDesign ? 'Expressive style direction active' : 'Fast standard speech'}
                  </div>
                </div>
              </div>
              <span
                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                  settings.useVoiceDesign ? 'bg-indigo-500/20 text-indigo-300' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {settings.useVoiceDesign ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>

          {/* All Voices Grid */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Available Voices ({filteredVoices.length})
              </h4>
              <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-lg p-0.5 text-[11px] font-semibold">
                {(['all', 'female', 'male'] as const).map(tab => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setGenderFilter(tab)}
                    className={`px-2.5 py-1 rounded-md capitalize transition-colors cursor-pointer ${
                      genderFilter === tab
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab === 'all' ? 'All (20)' : tab === 'female' ? 'Female (10)' : 'Male (10)'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredVoices.map(voice => {
                const isSelected = settings.voiceName === voice.name;
                const isPreviewing = previewingVoice === voice.name;

                return (
                  <div
                    key={voice.name}
                    onClick={() => onUpdateSettings({ ...settings, voiceName: voice.name })}
                    className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-indigo-600/20 border-indigo-500/60 shadow-sm'
                        : 'bg-[#0a0f1d] border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{voice.name}</span>
                        <span className="text-[10px] font-medium text-slate-400">
                          {voice.gender === 'female' ? 'Female' : 'Male'} · {voice.tag}
                        </span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-indigo-400 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">{voice.tone}</p>
                    </div>

                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        onUpdateSettings({ ...settings, voiceName: voice.name });
                        onPreviewVoice(voice.name, settings.voiceStyle, settings.useVoiceDesign);
                      }}
                      title={`Preview ${voice.name}`}
                      className="p-2 rounded-lg bg-slate-800/80 hover:bg-indigo-600 text-slate-200 hover:text-white transition-colors shrink-0 cursor-pointer"
                    >
                      {isPreviewing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Style Direction / Mood */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">
              Speaking Style Prompt
            </label>
            <div className="flex flex-wrap gap-1.5">
              {STYLE_PRESETS.map(preset => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      voiceStyle: preset.value,
                      useVoiceDesign: Boolean(preset.value),
                    })
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                    settings.voiceStyle === preset.value
                      ? 'bg-indigo-600/25 border-indigo-500/50 text-indigo-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={settings.voiceStyle}
              onChange={e =>
                onUpdateSettings({
                  ...settings,
                  voiceStyle: e.target.value,
                  useVoiceDesign: Boolean(e.target.value.trim()) || settings.useVoiceDesign,
                })
              }
              placeholder="Optional tone prompt, e.g. Calm, crisp, warm baritone pacing..."
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Match My Voice (Optional A-Z Calibration) */}
          <div className="p-4 rounded-xl bg-gradient-to-br from-indigo-950/40 to-cyan-950/20 border border-indigo-500/30 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-300 shrink-0 mt-0.5">
                  <Wand2 className="w-4 h-4" />
                </div>
                <div>
                  <h5 className="text-xs font-bold text-white">
                    Match My Voice Profile (Optional A–Z Sample)
                  </h5>
                  <p className="text-[11px] text-slate-300 leading-relaxed mt-0.5">
                    Want NeXuS to mirror your pacing and tone? Tap record and pronounce{' '}
                    <span className="text-cyan-300 font-semibold">A to Z</span> or speak a short sentence.
                    NeXuS analyzes your pitch and cadence to pick the closest voice and build a custom style profile.
                  </p>
                </div>
              </div>
            </div>

            {sampleError && (
              <div className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                {sampleError}
              </div>
            )}

            {settings.calibrationSummary && !isAnalyzingSample && (
              <div className="text-[11px] text-emerald-200 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                <span>
                  <strong className="text-emerald-300">Calibrated ({settings.voiceName}):</strong>{' '}
                  {settings.calibrationSummary}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onPreviewVoice(settings.voiceName, settings.voiceStyle, true)
                  }
                  className="px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 font-semibold shrink-0 cursor-pointer"
                >
                  Test Match
                </button>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              {!isRecordingSample ? (
                <button
                  type="button"
                  disabled={isAnalyzingSample}
                  onClick={startRecordingSample}
                  className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
                >
                  {isAnalyzingSample ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Analyzing Your Voice...</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5" />
                      <span>Record A–Z Voice Sample</span>
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecordingSample}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-2 animate-pulse transition-all cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop & Match ({sampleSeconds}s)</span>
                </button>
              )}
              <span className="text-[11px] text-slate-400">
                Note: Uses Voice Design style matching (no biometric cloning).
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-800 bg-[#0a1020] flex items-center justify-between">
          <span className="text-[11px] text-slate-400">
            Active Voice: <strong className="text-indigo-300">{settings.voiceName}</strong>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
