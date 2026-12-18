import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Music,
  Loader2,
  Upload,
  X,
  Download,
  AlertCircle,
  Lock,
  Sparkles,
  Wand2,
  Disc3,
  Mic,
  MicOff,
  Radio,
  FileAudio,
  Copy,
  Check,
  Trash2,
  FolderHeart,
  AudioLines,
  Square
} from 'lucide-react';
import { acquireMicrophoneWithFallback } from '../utils/audioDevice';
import { saveMediaToLibrary } from '../utils/mediaLibraryDb';

interface StudioLockProps {
  isTimeLocked?: boolean;
  onOpenParentalControls?: () => void;
}

type MusicModelId = 'lyria-4' | 'lyria-3.5' | 'lyria-3-clip-preview';

interface GeneratedMusicTrack {
  id: string;
  prompt: string;
  model: MusicModelId;
  mimeType: string;
  audioUrl: string;
  lyrics: string;
  interactionId?: string;
  createdAt: number;
  isSaved?: boolean;
}

const MUSIC_PRESETS: Array<{ label: string; prompt: string; model: MusicModelId }> = [
  {
    label: 'Cyberpunk Synthwave',
    prompt: 'Energetic cyberpunk synthwave anthem at 118 BPM with punchy analog bass, shimmering arpeggios, gated drums, and soaring lead synth',
    model: 'lyria-4',
  },
  {
    label: 'Lo-Fi Study Rain',
    prompt: 'Warm dusty lo-fi chillhop beat with Fender Rhodes jazz chords, gentle vinyl crackle, soft rain ambience, and mellow boom-bap groove',
    model: 'lyria-4',
  },
  {
    label: 'Orchestral Trailer',
    prompt: 'Epic cinematic orchestral score with heroic French horns, driving staccato strings, taiko percussion, and dramatic choir swell',
    model: 'lyria-4',
  },
  {
    label: '30s Podcast Intro',
    prompt: 'Upbeat modern tech podcast intro jingle with clean plucks, crisp electronic beat, and uplifting resolution',
    model: 'lyria-3-clip-preview',
  },
];

export const MusicGeneratorStudio: React.FC<StudioLockProps> = ({
  isTimeLocked = false,
  onOpenParentalControls,
}) => {
  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState<MusicModelId>('lyria-4');
  const [outputFormat, setOutputFormat] = useState<'mp3' | 'wav'>('mp3');
  const [refFile, setRefFile] = useState<File | null>(null);
  const [refPreviewUrl, setRefPreviewUrl] = useState<string | null>(null);
  const [activeParentId, setActiveParentId] = useState<string | null>(null);
  const [editInstruction, setEditInstruction] = useState('');

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tracks, setTracks] = useState<GeneratedMusicTrack[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (refPreviewUrl) URL.revokeObjectURL(refPreviewUrl);
    };
  }, [refPreviewUrl]);

  const handleReferenceUpload = (file: File | undefined) => {
    if (!file) return;
    if (refPreviewUrl) URL.revokeObjectURL(refPreviewUrl);
    setRefFile(file);
    if (file.type.startsWith('image/')) {
      setRefPreviewUrl(URL.createObjectURL(file));
      setModel('lyria-3.5');
    } else if (file.type.startsWith('audio/')) {
      setRefPreviewUrl(null);
      setModel('lyria-4');
    }
    setErrorMsg(null);
  };

  const clearReference = () => {
    if (refPreviewUrl) URL.revokeObjectURL(refPreviewUrl);
    setRefFile(null);
    setRefPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const generateTrack = async (customPrompt?: string, previousInteractionId?: string) => {
    if (isTimeLocked) {
      onOpenParentalControls?.();
      return;
    }
    const effectivePrompt = (customPrompt ?? prompt).trim();
    if (!effectivePrompt) {
      setErrorMsg('Describe the music genre, mood, instruments, or edit you want to compose.');
      return;
    }

    setIsGenerating(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      formData.append('prompt', effectivePrompt);
      formData.append('model', previousInteractionId ? 'lyria-4' : model);
      formData.append('outputFormat', model === 'lyria-4' || previousInteractionId ? outputFormat : 'mp3');
      if (previousInteractionId) {
        formData.append('previousInteractionId', previousInteractionId);
      } else if (refFile) {
        formData.append('referenceFile', refFile);
      }

      const res = await fetch('/api/music/generate', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Music generation failed.');
      }

      const newTrack: GeneratedMusicTrack = {
        id: `music_${Date.now()}`,
        prompt: effectivePrompt,
        model: (data.model || model) as MusicModelId,
        mimeType: data.mimeType || 'audio/mpeg',
        audioUrl: data.dataUrl || data.audioUrl,
        lyrics: data.lyrics || '',
        interactionId: data.interactionId,
        createdAt: Date.now(),
      };

      setTracks(prev => [newTrack, ...prev]);
      if (newTrack.interactionId && newTrack.model === 'lyria-4') {
        setActiveParentId(newTrack.interactionId);
      }
      if (previousInteractionId) {
        setEditInstruction('');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not generate music track.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveToGallery = async (track: GeneratedMusicTrack) => {
    const saved = await saveMediaToLibrary({
      id: track.id,
      kind: 'audio',
      title: `Music: ${track.prompt.slice(0, 60)}`,
      prompt: track.prompt,
      src: track.audioUrl,
      mimeType: track.mimeType,
      model: track.model,
    });
    if (saved) {
      setTracks(prev => prev.map(t => (t.id === track.id ? { ...t, isSaved: true } : t)));
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Music className="w-5 h-5 text-fuchsia-500" />
              <span>AI Music Composer (Lyria 4 &amp; Lyria 3.5)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compose full studio songs with vocals/lyrics, lossless WAV, instrumental remixing, image-to-music, and multi-turn track editing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
            {(
              [
                { id: 'lyria-4', label: 'Lyria 4 (Full Song)' },
                { id: 'lyria-3.5', label: 'Lyria 3.5 (Image/Clip)' },
                { id: 'lyria-3-clip-preview', label: 'Lyria 3 (30s Loop)' },
              ] as const
            ).map(m => (
              <button
                key={m.id}
                type="button"
                onClick={() => setModel(m.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                  model === m.id
                    ? 'bg-gradient-to-r from-fuchsia-600 to-indigo-600 text-white shadow'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Starter Presets */}
        <div className="flex flex-wrap gap-2">
          {MUSIC_PRESETS.map(p => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setPrompt(p.prompt);
                setModel(p.model);
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900/90 hover:bg-fuchsia-500/15 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
            >
              + {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 space-y-3">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Song Prompt, Genre, Vocals &amp; Instrumentation
            </label>
            <textarea
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              rows={4}
              placeholder="Describe tempo, genre, instruments, vocal style, and optional [Verse] / [Chorus] lyrics..."
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-fuchsia-500"
            />
          </div>

          <div className="space-y-3">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Reference &amp; Audio Format
            </label>

            {model === 'lyria-4' && (
              <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setOutputFormat('mp3')}
                  className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    outputFormat === 'mp3'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  MP3 (Stream)
                </button>
                <button
                  type="button"
                  onClick={() => setOutputFormat('wav')}
                  className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    outputFormat === 'wav'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Lossless WAV
                </button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/mpeg,audio/mp3,audio/wav,image/png,image/jpeg,image/webp"
              onChange={e => handleReferenceUpload(e.target.files?.[0])}
              className="hidden"
            />

            {!refFile ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-5 px-3 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-fuchsia-400 bg-slate-50 dark:bg-slate-950/60 text-xs text-slate-600 dark:text-slate-400 flex flex-col items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Upload className="w-4 h-4 text-fuchsia-500" />
                <span className="font-semibold">Attach Instrumental (.mp3/.wav) or Cover Image</span>
                <span className="text-[10px] opacity-75">Audio uses Lyria 4 · Image uses Lyria 3.5</span>
              </button>
            ) : (
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-fuchsia-500/40 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {refPreviewUrl ? (
                    <img src={refPreviewUrl} alt="Cover ref" className="w-10 h-10 rounded-lg object-cover shrink-0" />
                  ) : (
                    <FileAudio className="w-5 h-5 text-fuchsia-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{refFile.name}</div>
                    <div className="text-[10px] text-fuchsia-500 font-semibold">
                      {refFile.type.startsWith('image/') ? 'Image-to-Music' : 'Instrumental Ref'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearReference}
                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void generateTrack()}
              disabled={isGenerating}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-fuchsia-600 via-purple-600 to-indigo-600 hover:brightness-110 text-white font-bold text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Composing Track...</span>
                </>
              ) : isTimeLocked ? (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Locked (Parent PIN)</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Compose Music</span>
                </>
              )}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Multi-turn Lyria 4 Edit Bar */}
      {activeParentId && (
        <div className="bg-white dark:bg-[#0f1629] border border-fuchsia-500/40 rounded-2xl p-4 shadow-lg flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <Wand2 className="w-4 h-4 text-fuchsia-400" />
            <span className="text-xs font-extrabold text-slate-900 dark:text-white">
              Refine Last Lyria 4 Track:
            </span>
          </div>
          <input
            type="text"
            value={editInstruction}
            onChange={e => setEditInstruction(e.target.value)}
            placeholder="e.g. Add soaring electric guitar solo in the chorus and punchier bass..."
            className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white"
          />
          <button
            type="button"
            disabled={isGenerating || !editInstruction.trim()}
            onClick={() => void generateTrack(editInstruction, activeParentId)}
            className="px-4 py-2 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
          >
            {isGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>Apply Stem/Lyric Edit</span>
          </button>
        </div>
      )}

      {/* Generated Tracks List */}
      {tracks.length > 0 && (
        <div className="space-y-4">
          {tracks.map(track => {
            const ext = track.mimeType.includes('wav') ? 'wav' : 'mp3';
            return (
              <div
                key={track.id}
                className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-lg space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-fuchsia-600 to-indigo-600 flex items-center justify-center text-white shrink-0">
                      <Disc3 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white break-words">
                        {track.prompt}
                      </div>
                      <div className="text-[11px] font-mono text-fuchsia-500 dark:text-fuchsia-300 mt-0.5">
                        {track.model} · {track.mimeType}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {track.interactionId && track.model === 'lyria-4' && (
                      <button
                        type="button"
                        onClick={() => setActiveParentId(track.interactionId!)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                          activeParentId === track.interactionId
                            ? 'bg-fuchsia-600 text-white border-fuchsia-400'
                            : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        Edit This Track
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={track.isSaved}
                      onClick={() => void handleSaveToGallery(track)}
                      className="px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-700 dark:text-indigo-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <FolderHeart className="w-3.5 h-3.5" />
                      <span>{track.isSaved ? 'Saved' : 'Save to Gallery'}</span>
                    </button>

                    <a
                      href={track.audioUrl}
                      download={`nexus-music-${track.id}.${ext}`}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download .{ext.toUpperCase()}</span>
                    </a>
                  </div>
                </div>

                <audio controls src={track.audioUrl} className="w-full" />

                {track.lyrics && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap max-h-48 overflow-y-auto font-mono">
                    {track.lyrics}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

function downsampleToPcm16Base64(float32: Float32Array, sourceRate: number): string {
  let samples = float32;
  if (sourceRate !== 16000 && sourceRate > 0) {
    const ratio = sourceRate / 16000;
    const outLen = Math.max(1, Math.floor(float32.length / ratio));
    const resampled = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      resampled[i] = float32[Math.min(float32.length - 1, Math.floor(i * ratio))];
    }
    samples = resampled;
  }
  const int16 = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export const AudioTranscriberStudio: React.FC<StudioLockProps> = ({
  isTimeLocked = false,
  onOpenParentalControls,
}) => {
  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'listening'>('idle');
  const [liveFinalText, setLiveFinalText] = useState('');
  const [liveInterimText, setLiveInterimText] = useState('');
  const [liveMicLevel, setLiveMicLevel] = useState(0);

  const [languageHint, setLanguageHint] = useState('');
  const [isRecordingClip, setIsRecordingClip] = useState(false);
  const [isTranscribingFile, setIsTranscribingFile] = useState(false);
  const [fileTranscript, setFileTranscript] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'live' | 'file' | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopLiveTranscription = useCallback(() => {
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setLiveStatus('idle');
    setLiveMicLevel(0);
    setLiveInterimText('');
  }, []);

  useEffect(() => {
    return () => {
      stopLiveTranscription();
    };
  }, [stopLiveTranscription]);

  const startLiveTranscription = async () => {
    if (isTimeLocked) {
      onOpenParentalControls?.();
      return;
    }
    stopLiveTranscription();
    setErrorMsg(null);
    setLiveStatus('connecting');

    const micResult = await acquireMicrophoneWithFallback();
    if (!micResult.stream) {
      setLiveStatus('idle');
      setErrorMsg(micResult.notice || 'Microphone permission is required for live transcription.');
      return;
    }
    streamRef.current = micResult.stream;

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/api/transcribe-live`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'start' }));
    };

    ws.onmessage = async evt => {
      try {
        const msg = JSON.parse(String(evt.data || '{}'));
        if (msg.type === 'ready') {
          setLiveStatus('listening');
          let ctx: AudioContext;
          try {
            ctx = new AudioContext({ sampleRate: 16000 });
          } catch {
            ctx = new AudioContext();
          }
          audioCtxRef.current = ctx;
          if (ctx.state === 'suspended') {
            await ctx.resume();
          }

          const source = ctx.createMediaStreamSource(micResult.stream!);
          const processor = ctx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          processor.onaudioprocess = e => {
            if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
            const channel = e.inputBuffer.getChannelData(0);
            let sum = 0;
            for (let i = 0; i < channel.length; i++) {
              sum += Math.abs(channel[i]);
            }
            setLiveMicLevel(Math.min(1, (sum / channel.length) * 6));
            const pcmB64 = downsampleToPcm16Base64(channel, ctx.sampleRate);
            wsRef.current.send(JSON.stringify({ audio: pcmB64 }));
          };

          source.connect(processor);
          processor.connect(ctx.destination);
        } else if (msg.type === 'interimTranscript') {
          setLiveInterimText(String(msg.text || ''));
        } else if (msg.type === 'transcript') {
          const piece = String(msg.text || '').trim();
          if (piece) {
            setLiveFinalText(prev => (prev ? `${prev} ${piece}` : piece));
          }
          setLiveInterimText('');
        } else if (msg.type === 'error') {
          setErrorMsg(String(msg.error || 'Live transcription error.'));
          stopLiveTranscription();
        } else if (msg.type === 'closed') {
          stopLiveTranscription();
        }
      } catch {
        // ignore parse failure
      }
    };

    ws.onerror = () => {
      setErrorMsg('WebSocket error connecting to live transcription stream.');
      stopLiveTranscription();
    };
  };

  const handleUploadFile = async (file: File | undefined) => {
    if (!file) return;
    if (isTimeLocked) {
      onOpenParentalControls?.();
      return;
    }
    setIsTranscribingFile(true);
    setErrorMsg(null);

    try {
      const formData = new FormData();
      formData.append('audio', file);
      if (languageHint.trim()) {
        formData.append('languageHint', languageHint.trim());
      }
      const res = await fetch('/api/transcribe', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Audio file transcription failed.');
      setFileTranscript(data.text || '(No speech detected in audio file.)');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to transcribe uploaded audio file.');
    } finally {
      setIsTranscribingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const toggleRecordClip = async () => {
    if (isTimeLocked) {
      onOpenParentalControls?.();
      return;
    }

    if (isRecordingClip && mediaRecRef.current) {
      mediaRecRef.current.stop();
      setIsRecordingClip(false);
      return;
    }

    setErrorMsg(null);
    const mic = await acquireMicrophoneWithFallback();
    if (!mic.stream) {
      setErrorMsg(mic.notice || 'Microphone unavailable.');
      return;
    }

    recChunksRef.current = [];
    const rec = new MediaRecorder(mic.stream);
    mediaRecRef.current = rec;

    rec.ondataavailable = e => {
      if (e.data.size > 0) recChunksRef.current.push(e.data);
    };

    rec.onstop = async () => {
      mic.stream!.getTracks().forEach(t => t.stop());
      const blob = new Blob(recChunksRef.current, { type: rec.mimeType || 'audio/webm' });
      const file = new File([blob], `recording-${Date.now()}.webm`, { type: blob.type });
      await handleUploadFile(file);
    };

    rec.start();
    setIsRecordingClip(true);
  };

  const copyText = (which: 'live' | 'file', value: string) => {
    navigator.clipboard.writeText(value).catch(() => {});
    setCopiedKey(which);
    window.setTimeout(() => setCopiedKey(null), 1500);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. Live Real-Time Streaming Transcriber (gemini-3.5-transcribe-live) */}
        <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Radio className={`w-4 h-4 ${liveStatus === 'listening' ? 'text-rose-500 animate-pulse' : 'text-cyan-500'}`} />
                <span>Live Audio Transcription</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Low-latency WebSocket speech-to-text powered by <code className="font-mono text-cyan-500">gemini-3.5-transcribe-live</code>.
              </p>
            </div>

            {liveStatus === 'listening' ? (
              <button
                type="button"
                onClick={stopLiveTranscription}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <MicOff className="w-3.5 h-3.5" />
                <span>Stop Live</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={liveStatus === 'connecting'}
                onClick={() => void startLiveTranscription()}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
              >
                {liveStatus === 'connecting' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Mic className="w-3.5 h-3.5" />
                )}
                <span>{liveStatus === 'connecting' ? 'Connecting...' : 'Start Live Mic'}</span>
              </button>
            )}
          </div>

          {liveStatus === 'listening' && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono text-cyan-500">
                <span>STREAMING 16KHZ PCM</span>
                <span>INPUT GAIN {Math.round(liveMicLevel * 100)}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 to-indigo-500 transition-all duration-75"
                  style={{ width: `${Math.max(4, liveMicLevel * 100)}%` }}
                />
              </div>
            </div>
          )}

          <div className="min-h-[210px] max-h-[320px] overflow-y-auto p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
            {!liveFinalText && !liveInterimText ? (
              <span className="text-slate-400 text-xs">
                Press "Start Live Mic" and speak naturally. Interim and finalized captions appear here in real time.
              </span>
            ) : (
              <>
                <span>{liveFinalText}</span>
                {liveInterimText && (
                  <span className="text-cyan-600 dark:text-cyan-400 italic"> {liveInterimText}</span>
                )}
              </>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={!liveFinalText}
              onClick={() => setLiveFinalText('')}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>

            <button
              type="button"
              disabled={!liveFinalText}
              onClick={() => copyText('live', liveFinalText)}
              className="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-xs font-bold text-cyan-700 dark:text-cyan-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              {copiedKey === 'live' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'live' ? 'Copied' : 'Copy Transcript'}</span>
            </button>
          </div>
        </div>

        {/* 2. Audio File Upload or Clip Recorder Transcription (gemini-3.5-transcribe) */}
        <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <AudioLines className="w-4 h-4 text-emerald-500" />
              <span>Transcribe Audio File or Recording</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Upload podcasts, voice notes, or meetings (<code className="font-mono text-emerald-500">gemini-3.5-transcribe</code>).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={languageHint}
              onChange={e => setLanguageHint(e.target.value)}
              placeholder="Optional language hint (e.g. English, Arabic, Spanish)"
              className="flex-1 min-w-[180px] bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={() => void toggleRecordClip()}
              disabled={isTranscribingFile}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 ${
                isRecordingClip
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {isRecordingClip ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-3.5 h-3.5 text-rose-500" />}
              <span>{isRecordingClip ? 'Stop & Transcribe' : 'Record Memo'}</span>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            onChange={e => void handleUploadFile(e.target.files?.[0])}
            className="hidden"
          />

          <button
            type="button"
            disabled={isTranscribingFile}
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-4 px-3 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-400 bg-slate-50 dark:bg-slate-950/60 text-xs text-slate-700 dark:text-slate-300 flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
          >
            {isTranscribingFile ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
                <span className="font-bold">Transcribing audio...</span>
              </>
            ) : (
              <>
                <Upload className="w-4 h-4 text-emerald-500" />
                <span className="font-bold">Upload MP3, WAV, M4A, OGG, or WEBM</span>
              </>
            )}
          </button>

          <div className="min-h-[145px] max-h-[250px] overflow-y-auto p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
            {fileTranscript || (
              <span className="text-slate-400 text-xs">
                Uploaded or recorded audio transcription will appear here.
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={!fileTranscript}
              onClick={() => setFileTranscript('')}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>

            <button
              type="button"
              disabled={!fileTranscript}
              onClick={() => copyText('file', fileTranscript)}
              className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-bold text-emerald-700 dark:text-emerald-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              {copiedKey === 'file' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'file' ? 'Copied' : 'Copy Text'}</span>
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
};
