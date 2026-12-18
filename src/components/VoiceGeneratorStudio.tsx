import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  Volume2,
  Play,
  Square,
  Loader2,
  Download,
  Users,
  User,
  Plus,
  Trash2,
  AlertCircle,
  Lock,
  Sparkles,
  Check,
  Wand2
} from 'lucide-react';
import { GEMINI_VOICES, GeminiVoiceName } from './VoiceStudioModal';
import { saveMediaToLibrary } from '../utils/mediaLibraryDb';

interface VoiceGeneratorStudioProps {
  isTimeLocked?: boolean;
  onOpenParentalControls?: () => void;
  defaultVoice?: GeminiVoiceName;
}

interface DialogueTurn {
  id: string;
  speakerKey: 'A' | 'B';
  text: string;
}

interface GeneratedVoiceClip {
  id: string;
  mode: 'single' | 'dialogue';
  title: string;
  scriptPreview: string;
  voiceLabel: string;
  model: string;
  audioUrl: string;
  createdAt: number;
  charCount: number;
}

const VOICE_STYLE_PRESETS = [
  { label: 'Natural', value: '' },
  { label: 'Studio Narrator', value: 'Crisp studio narrator with warm balanced pacing' },
  { label: 'Executive Brief', value: 'Clear, confident executive briefing tone' },
  { label: 'Warm & Friendly', value: 'Warm, approachable conversational delivery' },
  { label: 'Calm Documentary', value: 'Deep, calm, measured documentary storytelling' },
  { label: 'Energetic', value: 'Bright, lively, upbeat articulation' },
];

const LANGUAGE_OPTIONS = [
  { code: 'auto', label: 'Auto-Detect Script Language' },
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'am-ET', label: 'Amharic / Multilingual' },
  { code: 'es-ES', label: 'Spanish' },
  { code: 'fr-FR', label: 'French' },
  { code: 'de-DE', label: 'German' },
  { code: 'ar-SA', label: 'Arabic' },
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'ja-JP', label: 'Japanese' },
  { code: 'pt-BR', label: 'Portuguese (Brazil)' },
];

const VOCAL_EXPRESSION_CUES = [
  { tag: '<breath>', label: 'Breath' },
  { tag: '<laugh>', label: 'Laugh' },
  { tag: '<gasp>', label: 'Gasp' },
  { tag: '|yeah|', label: 'Backchannel: Yeah' },
  { tag: '|mhm|', label: 'Backchannel: Mhm' },
];

export const VoiceGeneratorStudio: React.FC<VoiceGeneratorStudioProps> = ({
  isTimeLocked = false,
  onOpenParentalControls,
  defaultVoice = 'Kore',
}) => {
  const [mode, setMode] = useState<'single' | 'dialogue'>('single');

  // Single-speaker state
  const [singleText, setSingleText] = useState('');
  const [selectedVoice, setSelectedVoice] = useState<GeminiVoiceName>(defaultVoice);
  const [voiceFilter, setVoiceFilter] = useState<'all' | 'female' | 'male'>('all');
  const [stylePreset, setStylePreset] = useState('');
  const [customStylePrompt, setCustomStylePrompt] = useState('');
  const [language, setLanguage] = useState('auto');

  // Dual-speaker dialogue state
  const [speakerAName, setSpeakerAName] = useState('Alex');
  const [speakerAVoice, setSpeakerAVoice] = useState<GeminiVoiceName>('Puck');
  const [speakerAStyle, setSpeakerAStyle] = useState('Enthusiastic, bright podcast host');
  const [speakerBName, setSpeakerBName] = useState('Sam');
  const [speakerBVoice, setSpeakerBVoice] = useState<GeminiVoiceName>('Kore');
  const [speakerBStyle, setSpeakerBStyle] = useState('Curious, articulate co-host');
  const [dialogueTurns, setDialogueTurns] = useState<DialogueTurn[]>([
    {
      id: 'turn_1',
      speakerKey: 'A',
      text: 'Welcome back! <breath> Today we are exploring how lifelike studio voices work inside NeXuS.',
    },
    {
      id: 'turn_2',
      speakerKey: 'B',
      text: 'That sounds great, |yeah| and you can switch speakers or add natural expressions in seconds.',
    },
  ]);
  const [focusedTurnId, setFocusedTurnId] = useState<string>('turn_1');

  // Generation & Playback State
  const [isGenerating, setIsGenerating] = useState(false);
  const [previewingVoice, setPreviewingVoice] = useState<GeminiVoiceName | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [clips, setClips] = useState<GeneratedVoiceClip[]>([]);
  const [activeClipId, setActiveClipId] = useState<string | null>(null);
  const [isPlayingActive, setIsPlayingActive] = useState(false);

  const singleTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceConnectedRef = useRef<boolean>(false);
  const rafRef = useRef<number | null>(null);

  const activeClip = clips.find(c => c.id === activeClipId) || clips[0] || null;
  const effectiveStyle = customStylePrompt.trim() || stylePreset.trim();

  // Draw crisp acoustic spectrum synchronized with active playback
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderFrame = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const barCount = 40;
      const gap = 4;
      const barWidth = Math.max(3, Math.floor((width - gap * (barCount - 1)) / barCount));
      const startX = Math.floor((width - (barWidth * barCount + gap * (barCount - 1))) / 2);

      let freqData: Uint8Array<ArrayBuffer> | null = null;
      if (isPlayingActive && analyserRef.current) {
        freqData = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(freqData);
      }

      for (let i = 0; i < barCount; i++) {
        let ratio = 0.08;
        if (freqData) {
          const bin = Math.min(freqData.length - 1, Math.floor((i / barCount) * (freqData.length * 0.65)));
          ratio = Math.max(0.08, freqData[bin] / 255);
        } else if (activeClip) {
          // Static deterministic envelope preview for loaded clip
          const wave = Math.sin(i * 0.45) * 0.25 + Math.cos(i * 0.9) * 0.15 + 0.42;
          ratio = Math.max(0.12, Math.min(0.75, wave));
        }

        const barHeight = Math.max(4, Math.floor(ratio * (height - 12)));
        const x = startX + i * (barWidth + gap);
        const y = Math.floor((height - barHeight) / 2);

        const grad = ctx.createLinearGradient(0, y, 0, y + barHeight);
        if (isPlayingActive) {
          grad.addColorStop(0, '#22d3ee');
          grad.addColorStop(1, '#6366f1');
        } else if (activeClip) {
          grad.addColorStop(0, '#38bdf8');
          grad.addColorStop(1, '#4f46e5');
        } else {
          grad.addColorStop(0, 'rgba(148,163,184,0.35)');
          grad.addColorStop(1, 'rgba(100,116,139,0.25)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 2);
        ctx.fill();
      }

      if (isPlayingActive) {
        rafRef.current = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlayingActive, activeClip]);

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const ensureAudioAnalyser = () => {
    const audioEl = activeAudioRef.current;
    if (!audioEl || sourceConnectedRef.current) return;
    try {
      const AudioContextCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextCtor) return;
      const ctx = new AudioContextCtor();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      const source = ctx.createMediaElementSource(audioEl);
      source.connect(analyser);
      analyser.connect(ctx.destination);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      sourceConnectedRef.current = true;
    } catch {
      // Fallback safely if WebAudio wiring is blocked
    }
  };

  const insertCue = (cue: string) => {
    if (mode === 'single') {
      const el = singleTextareaRef.current;
      if (el && typeof el.selectionStart === 'number') {
        const start = el.selectionStart;
        const end = el.selectionEnd;
        const prefix = singleText.slice(0, start);
        const suffix = singleText.slice(end);
        const spacerBefore = prefix && !prefix.endsWith(' ') ? ' ' : '';
        const spacerAfter = suffix && !suffix.startsWith(' ') ? ' ' : '';
        const nextText = `${prefix}${spacerBefore}${cue}${spacerAfter}${suffix}`;
        setSingleText(nextText);
        requestAnimationFrame(() => {
          const cursorPos = start + spacerBefore.length + cue.length + spacerAfter.length;
          el.focus();
          el.setSelectionRange(cursorPos, cursorPos);
        });
      } else {
        setSingleText(prev => (prev ? `${prev.trim()} ${cue} ` : `${cue} `));
      }
      return;
    }

    setDialogueTurns(prev =>
      prev.map(turn =>
        turn.id === focusedTurnId
          ? { ...turn, text: turn.text ? `${turn.text.trim()} ${cue} ` : `${cue} ` }
          : turn
      )
    );
  };

  const applySamplePreset = (preset: 'brief' | 'story' | 'amharic' | 'podcast') => {
    setVoiceError(null);
    if (preset === 'podcast') {
      setMode('dialogue');
      setSpeakerAName('Alex');
      setSpeakerAVoice('Puck');
      setSpeakerAStyle('Enthusiastic, bright podcast host');
      setSpeakerBName('Sam');
      setSpeakerBVoice('Kore');
      setSpeakerBStyle('Warm, insightful studio co-host');
      setDialogueTurns([
        {
          id: `turn_${Date.now()}_1`,
          speakerKey: 'A',
          text: 'Did you hear the new studio engine test? <breath> The pacing sounds remarkably human.',
        },
        {
          id: `turn_${Date.now()}_2`,
          speakerKey: 'B',
          text: '|yeah| Honestly, <laugh> it catches every pause and inflection cleanly.',
        },
      ]);
      return;
    }

    setMode('single');
    if (preset === 'brief') {
      setLanguage('en-US');
      setStylePreset('Clear, confident executive briefing tone');
      setCustomStylePrompt('');
      setSingleText(
        'Good morning team. Quarterly operations closed twelve percent ahead of forecast, driven by faster cloud automation and zero unplanned downtime.'
      );
    } else if (preset === 'story') {
      setLanguage('en-US');
      setStylePreset('Deep, calm, measured documentary storytelling');
      setCustomStylePrompt('');
      setSingleText(
        'High above the misty valley, <breath> the old observatory dome slowly turned toward the first star of twilight.'
      );
    } else {
      setLanguage('am-ET');
      setStylePreset('Warm, approachable conversational delivery');
      setCustomStylePrompt('');
      setSingleText(
        'ሰላም! እንኳን ወደ ኔክሰስ የድምፅ ስቱዲዮ በደህና መጡ። Welcome to NeXuS Voice Studio, where every message can speak clearly in Amharic and English.'
      );
    }
  };

  const handlePreviewVoice = async (voiceName: GeminiVoiceName) => {
    if (previewingVoice === voiceName) {
      previewAudioRef.current?.pause();
      setPreviewingVoice(null);
      return;
    }

    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }

    setPreviewingVoice(voiceName);
    setVoiceError(null);
    try {
      const voiceInfo = GEMINI_VOICES.find(v => v.name === voiceName);
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `Hello, I am ${voiceName}. ${voiceInfo?.tone || 'Ready to narrate your script clearly.'}`,
          voiceName,
          style: effectiveStyle || undefined,
          useVoiceDesign: Boolean(effectiveStyle),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to preview voice.');
      }

      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.base64Audio}`);
      previewAudioRef.current = audio;
      audio.onended = () => setPreviewingVoice(null);
      audio.onerror = () => setPreviewingVoice(null);
      await audio.play();
    } catch (err: any) {
      setVoiceError(err?.message || 'Could not preview voice right now.');
      setPreviewingVoice(null);
    }
  };

  const handleGenerateVoice = async () => {
    if (isTimeLocked) {
      setVoiceError('Under-18 timer or curfew is active. Ask a parent to unlock with PIN.');
      return;
    }

    setVoiceError(null);
    setSavedToast(null);

    if (mode === 'single' && !singleText.trim()) {
      setVoiceError('Enter some text or a script before generating voice.');
      return;
    }

    if (mode === 'dialogue') {
      const validLines = dialogueTurns.filter(t => t.text.trim().length > 0);
      if (validLines.length === 0) {
        setVoiceError('Add at least one dialogue line before generating audio.');
        return;
      }
    }

    setIsGenerating(true);
    try {
      const payload =
        mode === 'single'
          ? {
              mode: 'single',
              text: singleText.trim(),
              voiceName: selectedVoice,
              style: effectiveStyle || undefined,
              useVoiceDesign: Boolean(effectiveStyle),
              language,
            }
          : {
              mode: 'dialogue',
              speakerA: {
                name: speakerAName.trim() || 'Alex',
                voice: speakerAVoice,
                style: speakerAStyle.trim() || undefined,
              },
              speakerB: {
                name: speakerBName.trim() || 'Sam',
                voice: speakerBVoice,
                style: speakerBStyle.trim() || undefined,
              },
              lines: dialogueTurns
                .filter(t => t.text.trim())
                .map(t => ({
                  speaker: t.speakerKey === 'B' ? speakerBName.trim() || 'Sam' : speakerAName.trim() || 'Alex',
                  text: t.text.trim(),
                })),
            };

      const res = await fetch('/api/voice/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Voice generation failed.');
      }

      const audioUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.base64Audio}`;
      const scriptSummary =
        mode === 'single'
          ? singleText.trim()
          : dialogueTurns
              .filter(t => t.text.trim())
              .map(t => `${t.speakerKey === 'B' ? speakerBName : speakerAName}: ${t.text.trim()}`)
              .join(' · ');

      const newClip: GeneratedVoiceClip = {
        id: `voice_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        mode,
        title: scriptSummary.slice(0, 56) || 'Generated Voice Clip',
        scriptPreview: scriptSummary.slice(0, 220),
        voiceLabel: data.voiceName || selectedVoice,
        model: data.model || 'gemini-3.8-flash-lite-tts',
        audioUrl,
        createdAt: Date.now(),
        charCount: data.charCount || scriptSummary.length,
      };

      setClips(prev => [newClip, ...prev]);
      setActiveClipId(newClip.id);
      setIsPlayingActive(false);

      await saveMediaToLibrary({
        id: newClip.id,
        kind: 'audio',
        title: `${mode === 'dialogue' ? 'Dialogue' : newClip.voiceLabel}: ${newClip.title}`.slice(0, 120),
        prompt: scriptSummary.slice(0, 400),
        src: audioUrl,
        mimeType: 'audio/wav',
        model: newClip.model,
      });
      setSavedToast('Saved to Saved Gallery & ready to download (.wav)');
    } catch (err: any) {
      setVoiceError(err?.message || 'Unable to generate voice audio.');
    } finally {
      setIsGenerating(false);
    }
  };

  const addDialogueTurn = (speakerKey: 'A' | 'B') => {
    const id = `turn_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    setDialogueTurns(prev => [...prev, { id, speakerKey, text: '' }]);
    setFocusedTurnId(id);
  };

  const removeDialogueTurn = (id: string) => {
    setDialogueTurns(prev => (prev.length > 1 ? prev.filter(t => t.id !== id) : prev));
  };

  const filteredVoices = GEMINI_VOICES.filter(
    v => voiceFilter === 'all' || v.gender === voiceFilter
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: COMPOSER & CONTROLS */}
        <div className="lg:col-span-7 bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xl space-y-5">
          {/* Header & Mode Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Mic className="w-4 h-4 text-cyan-500 dark:text-cyan-400 shrink-0" />
                <span>Voice Generator Studio</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Turn scripts, narration, or dual-speaker dialogues into natural 24 kHz WAV studio voices.
              </p>
            </div>

            <div className="inline-flex items-center bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800 self-start shrink-0">
              <button
                type="button"
                onClick={() => setMode('single')}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'single'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>Single Voice</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('dialogue')}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'dialogue'
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Dialogue Studio</span>
              </button>
            </div>
          </div>

          {/* Quick Sample Scripts */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
              Samples:
            </span>
            <button
              type="button"
              onClick={() => applySamplePreset('brief')}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              Executive Brief
            </button>
            <button
              type="button"
              onClick={() => applySamplePreset('story')}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              Cinema Narration
            </button>
            <button
              type="button"
              onClick={() => applySamplePreset('amharic')}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              Amharic + English
            </button>
            <button
              type="button"
              onClick={() => applySamplePreset('podcast')}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              2-Host Podcast
            </button>
          </div>

          {mode === 'single' ? (
            <div className="space-y-4">
              {/* Script Editor */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Voice Script
                  </label>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {singleText.length} / 4000 chars
                  </span>
                </div>
                <textarea
                  ref={singleTextareaRef}
                  rows={5}
                  maxLength={4000}
                  value={singleText}
                  onChange={e => setSingleText(e.target.value)}
                  placeholder="Write or paste text in any language... You can also insert cues like <breath> or <laugh>."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-cyan-500 focus:outline-none rounded-xl px-3.5 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-y"
                />
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">Insert expression:</span>
                  {VOCAL_EXPRESSION_CUES.slice(0, 3).map(item => (
                    <button
                      key={item.tag}
                      type="button"
                      onClick={() => insertCue(item.tag)}
                      className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-700 dark:text-cyan-300 cursor-pointer"
                    >
                      {item.tag}
                    </button>
                  ))}
                </div>
              </div>

              {/* Language & Delivery Style */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    Language Hint
                  </label>
                  <select
                    value={language}
                    onChange={e => setLanguage(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {LANGUAGE_OPTIONS.map(opt => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    Delivery Style Preset
                  </label>
                  <select
                    value={stylePreset}
                    onChange={e => setStylePreset(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {VOICE_STYLE_PRESETS.map(p => (
                      <option key={p.label} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Custom Voice Design Direction */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
                  <span>Custom Voice Direction (Optional)</span>
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={customStylePrompt}
                  onChange={e => setCustomStylePrompt(e.target.value)}
                  placeholder="e.g., Speak like a calm midnight radio host with crisp pauses"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              {/* Voice Catalog Picker */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Select Voice ({selectedVoice})
                  </span>
                  <div className="inline-flex items-center bg-slate-100 dark:bg-slate-950 p-0.5 rounded-lg border border-slate-200 dark:border-slate-800">
                    {(['all', 'female', 'male'] as const).map(f => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setVoiceFilter(f)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold capitalize cursor-pointer ${
                          voiceFilter === f
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                  {filteredVoices.map(voice => {
                    const isSelected = selectedVoice === voice.name;
                    const isPreviewing = previewingVoice === voice.name;
                    return (
                      <div
                        key={voice.name}
                        className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-colors ${
                          isSelected
                            ? 'bg-indigo-500/10 border-indigo-500 text-slate-900 dark:text-white'
                            : 'bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedVoice(voice.name)}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {voice.name}
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              · {voice.gender === 'female' ? 'Female' : 'Male'} · {voice.tag}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {voice.tone}
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handlePreviewVoice(voice.name)}
                          title={`Preview ${voice.name}`}
                          className={`p-2 rounded-lg border shrink-0 cursor-pointer transition-colors ${
                            isPreviewing
                              ? 'bg-cyan-600 border-cyan-500 text-white'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-cyan-500'
                          }`}
                        >
                          {isPreviewing ? (
                            <Square className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            /* DUAL-SPEAKER DIALOGUE COMPOSER */
            <div className="space-y-4">
              {/* Two Speaker Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                    Speaker A
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      maxLength={24}
                      value={speakerAName}
                      onChange={e => setSpeakerAName(e.target.value)}
                      placeholder="Alex"
                      className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                    />
                    <select
                      value={speakerAVoice}
                      onChange={e => setSpeakerAVoice(e.target.value as GeminiVoiceName)}
                      className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                    >
                      {GEMINI_VOICES.map(v => (
                        <option key={v.name} value={v.name}>
                          {v.name} ({v.gender === 'female' ? 'F' : 'M'})
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    maxLength={140}
                    value={speakerAStyle}
                    onChange={e => setSpeakerAStyle(e.target.value)}
                    placeholder="Speaker A delivery style..."
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-700 dark:text-slate-200"
                  />
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    Speaker B
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      maxLength={24}
                      value={speakerBName}
                      onChange={e => setSpeakerBName(e.target.value)}
                      placeholder="Sam"
                      className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                    />
                    <select
                      value={speakerBVoice}
                      onChange={e => setSpeakerBVoice(e.target.value as GeminiVoiceName)}
                      className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                    >
                      {GEMINI_VOICES.map(v => (
                        <option key={v.name} value={v.name}>
                          {v.name} ({v.gender === 'female' ? 'F' : 'M'})
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    maxLength={140}
                    value={speakerBStyle}
                    onChange={e => setSpeakerBStyle(e.target.value)}
                    placeholder="Speaker B delivery style..."
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-700 dark:text-slate-200"
                  />
                </div>
              </div>

              {/* Expression Tags */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">
                  Insert into active turn:
                </span>
                {VOCAL_EXPRESSION_CUES.map(item => (
                  <button
                    key={item.tag}
                    type="button"
                    onClick={() => insertCue(item.tag)}
                    className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-700 dark:text-cyan-300 cursor-pointer"
                  >
                    {item.tag}
                  </button>
                ))}
              </div>

              {/* Turns List */}
              <div className="space-y-2.5">
                {dialogueTurns.map((turn, idx) => (
                  <div
                    key={turn.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                          #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDialogueTurns(prev =>
                              prev.map(t =>
                                t.id === turn.id
                                  ? { ...t, speakerKey: t.speakerKey === 'A' ? 'B' : 'A' }
                                  : t
                              )
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                            turn.speakerKey === 'A'
                              ? 'bg-cyan-600/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30'
                              : 'bg-indigo-600/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30'
                          }`}
                        >
                          {turn.speakerKey === 'A'
                            ? `${speakerAName || 'Alex'} (${speakerAVoice})`
                            : `${speakerBName || 'Sam'} (${speakerBVoice})`}
                        </button>
                      </div>

                      {dialogueTurns.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeDialogueTurn(turn.id)}
                          title="Remove turn"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <textarea
                      rows={2}
                      maxLength={800}
                      value={turn.text}
                      onFocus={() => setFocusedTurnId(turn.id)}
                      onChange={e =>
                        setDialogueTurns(prev =>
                          prev.map(t => (t.id === turn.id ? { ...t, text: e.target.value } : t))
                        )
                      }
                      placeholder="Write dialogue line..."
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-cyan-500 focus:outline-none rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-slate-100 resize-y"
                    />
                  </div>
                ))}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => addDialogueTurn('A')}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-cyan-500" />
                    <span>Add {speakerAName || 'Speaker A'} Line</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addDialogueTurn('B')}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Add {speakerBName || 'Speaker B'} Line</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Error & Saved Feedback */}
          {voiceError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex-1">{voiceError}</div>
              {isTimeLocked && onOpenParentalControls && (
                <button
                  type="button"
                  onClick={onOpenParentalControls}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-[11px] shrink-0 cursor-pointer flex items-center gap-1"
                >
                  <Lock className="w-3 h-3" />
                  <span>Unlock</span>
                </button>
              )}
            </div>
          )}

          {savedToast && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{savedToast}</span>
            </div>
          )}

          {/* Generate CTA */}
          <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {mode === 'dialogue'
                ? 'Model: gemini-3.8-flash-tts · Dual-Speaker WAV'
                : effectiveStyle
                  ? 'Model: gemini-3.8-flash-tts · Voice Design WAV'
                  : 'Model: gemini-3.8-flash-lite-tts · Fast Studio WAV'}
            </div>

            <button
              type="button"
              onClick={() => void handleGenerateVoice()}
              disabled={isGenerating}
              className="px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold shadow-lg shadow-cyan-600/20 flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating Voice...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate Voice</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: ACTIVE AUDIO PLAYER & SESSION HISTORY */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-cyan-500 dark:text-cyan-400" />
                <span>Studio Output Player</span>
              </h3>
              {activeClip && (
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {activeClip.charCount} chars · 24 kHz WAV
                </span>
              )}
            </div>

            {/* Live Acoustic Waveform Display */}
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 flex flex-col items-center justify-center">
              <canvas
                ref={canvasRef}
                width={380}
                height={76}
                className="w-full h-[76px]"
              />
            </div>

            {activeClip ? (
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                    {activeClip.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {activeClip.voiceLabel} · {activeClip.mode === 'dialogue' ? 'Dialogue' : 'Single Voice'} · {activeClip.model}
                  </p>
                </div>

                <audio
                  ref={activeAudioRef}
                  key={activeClip.id}
                  src={activeClip.audioUrl}
                  controls
                  onPlay={() => {
                    ensureAudioAnalyser();
                    if (audioCtxRef.current?.state === 'suspended') {
                      void audioCtxRef.current.resume();
                    }
                    setIsPlayingActive(true);
                  }}
                  onPause={() => setIsPlayingActive(false)}
                  onEnded={() => setIsPlayingActive(false)}
                  className="w-full"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    Stored in Saved Gallery
                  </span>
                  <a
                    href={activeClip.audioUrl}
                    download={`${activeClip.title.replace(/[^a-zA-Z0-9_-]/g, '_') || activeClip.id}.wav`}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download WAV</span>
                  </a>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center space-y-1.5">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  No voice clip generated yet
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Pick a sample or write your script on the left, then click Generate Voice.
                </p>
              </div>
            )}
          </div>

          {/* Session Clips Queue */}
          {clips.length > 0 && (
            <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Recent Generated Voices ({clips.length})
                </h3>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {clips.map(clip => {
                  const isCurrent = clip.id === activeClip?.id;
                  return (
                    <div
                      key={clip.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2.5 transition-colors ${
                        isCurrent
                          ? 'bg-cyan-500/10 border-cyan-500/40'
                          : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveClipId(clip.id);
                          setIsPlayingActive(false);
                        }}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {clip.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {clip.voiceLabel} · {new Date(clip.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </button>

                      <a
                        href={clip.audioUrl}
                        download={`${clip.title.replace(/[^a-zA-Z0-9_-]/g, '_') || clip.id}.wav`}
                        title="Download WAV"
                        className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-cyan-300 hover:border-cyan-500 shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
