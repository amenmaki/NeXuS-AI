import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  AudioLines,
  Send,
  Loader2,
  Lock,
  Volume2,
  AlertCircle,
  MessageSquare,
  X,
  ExternalLink,
  ArrowLeftRight
} from 'lucide-react';
import { GEMINI_VOICES, GeminiVoiceName } from './VoiceStudioModal';
import { AgeProfile } from './AgeGateParentalModal';
import { acquireMicrophoneWithFallback } from '../utils/audioDevice';
import { loadCustomRules, buildCustomInstructionPrompt } from '../data/nexusCustomization';
import { NexusTalkingFaceCanvas, FacialAudioMetrics } from './NexusTalkingFaceCanvas';

const NEXUS_LIVE_PORTRAITS = [
  {
    id: 'marble_gold',
    name: 'NeXuS Marble & Gold',
    shortName: 'Marble Gold',
    imageUrl: '/assets/aistudio/Gemini_Generated_Image_67f3ce0a241bd76f_766e1b6f.jpeg',
    barBg: 'bg-amber-300',
  },
  {
    id: 'cyber_titanium',
    name: 'NeXuS Cyber Titanium',
    shortName: 'Cyber Titanium',
    imageUrl: '/assets/aistudio/Gemini_Generated_Image_a40097154ddf4730_24dc191b.jpeg',
    barBg: 'bg-cyan-300',
  },
] as const;

const LIVE_RING_BAR_COUNT = 24;
const INITIAL_BARS = Array.from({ length: LIVE_RING_BAR_COUNT }, () => 0.12);

interface TranscriptEntry {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

interface NexusLiveStudioProps {
  ageProfile?: AgeProfile | null;
  isTimeLocked?: boolean;
  onOpenParentalControls?: () => void;
  defaultVoice?: GeminiVoiceName;
  userId?: string | null;
}

function float32ToPcm16Base64(float32: Float32Array, sourceRate = 16000): string {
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

function base64Pcm24kToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}

function createSafeAudioContext(preferredRate: number): AudioContext {
  try {
    return new AudioContext({ sampleRate: preferredRate });
  } catch {
    return new AudioContext();
  }
}

export const NexusLiveStudio: React.FC<NexusLiveStudioProps> = ({
  ageProfile = null,
  isTimeLocked = false,
  onOpenParentalControls,
  defaultVoice = 'Zephyr',
  userId = null,
}) => {
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live'>('idle');
  const [selectedVoice, setSelectedVoice] = useState<GeminiVoiceName>(defaultVoice);
  const [portraitIdx, setPortraitIdx] = useState<0 | 1>(() => {
    try {
      return localStorage.getItem('nexus_live_portrait_idx') === '1' ? 1 : 0;
    } catch {
      return 0;
    }
  });
  const [hasMic, setHasMic] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [screenSharingOn, setScreenSharingOn] = useState(false);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [aiVoiceLevel, setAiVoiceLevel] = useState(0);
  const [voiceBars, setVoiceBars] = useState<number[]>(INITIAL_BARS);
  const [micLevel, setMicLevel] = useState(0);
  const [previewVoiceActive, setPreviewVoiceActive] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [availableMics, setAvailableMics] = useState<Array<{ deviceId: string; label: string }>>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>('default');
  const [textNudge, setTextNudge] = useState('');
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);

  const isEmbeddedFrame = (() => {
    try {
      return typeof window !== 'undefined' && window.self !== window.top;
    } catch {
      return true;
    }
  })();

  const refreshMicDevices = useCallback(async () => {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== 'function') return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices
        .filter(d => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId || `mic_${idx}`,
          label: d.label || `Desktop Microphone ${idx + 1}`,
        }));
      setAvailableMics(inputs);
    } catch {
      // ignore enumeration errors
    }
  }, []);

  useEffect(() => {
    refreshMicDevices();
    const md = navigator.mediaDevices;
    if (md && typeof md.addEventListener === 'function') {
      md.addEventListener('devicechange', refreshMicDevices);
      return () => md.removeEventListener('devicechange', refreshMicDevices);
    }
  }, [refreshMicDevices]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const voiceRafRef = useRef<number | null>(null);
  const aiSpeakingRef = useRef<boolean>(false);
  const micLevelRef = useRef<number>(0);
  const facialMetricsRef = useRef<FacialAudioMetrics>({
    amplitude: 0,
    vowelEnergy: 0,
    lipSpread: 0,
    isSpeaking: false,
    listeningLevel: 0,
  });
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenIntervalRef = useRef<number | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const speechHoldTimerRef = useRef<number | null>(null);
  const previewCtxRef = useRef<AudioContext | null>(null);
  const isMutedRef = useRef<boolean>(false);
  const transcriptsEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    aiSpeakingRef.current = aiSpeaking;
  }, [aiSpeaking]);

  useEffect(() => {
    micLevelRef.current = micLevel;
  }, [micLevel]);

  const handleSelectPortrait = useCallback((idx: 0 | 1) => {
    setPortraitIdx(idx);
    try {
      localStorage.setItem('nexus_live_portrait_idx', String(idx));
    } catch {
      // ignore storage failure
    }
  }, []);

  const handleTogglePortrait = useCallback(() => {
    handleSelectPortrait(portraitIdx === 0 ? 1 : 0);
  }, [portraitIdx, handleSelectPortrait]);

  useEffect(() => {
    transcriptsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  // Exact real-time audio-to-phoneme lip-sync & facial telemetry loop synced to output playback & mic
  useEffect(() => {
    if (status !== 'live' && !previewVoiceActive) {
      if (voiceRafRef.current) {
        cancelAnimationFrame(voiceRafRef.current);
        voiceRafRef.current = null;
      }
      facialMetricsRef.current = {
        amplitude: 0,
        vowelEnergy: 0,
        lipSpread: 0,
        isSpeaking: false,
        listeningLevel: 0,
      };
      setAiVoiceLevel(0);
      setVoiceBars(INITIAL_BARS);
      return;
    }

    const analyser = outputAnalyserRef.current;
    const freqData = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    const timeData = analyser ? new Uint8Array(analyser.fftSize) : null;
    let smoothed = 0;

    const tick = () => {
      let peakLevel = 0;
      const bars: number[] = new Array(LIVE_RING_BAR_COUNT);
      const t = performance.now() / 160;
      const speakingNow = Boolean(aiSpeakingRef.current && analyser && freqData && timeData);

      if (speakingNow && analyser && freqData && timeData) {
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);

        // Instantaneous time-domain RMS locks lip opening to exact waveform syllable bursts
        let sqSum = 0;
        for (let i = 0; i < timeData.length; i += 2) {
          const norm = (timeData[i] - 128) / 128;
          sqSum += norm * norm;
        }
        const timeRms = Math.sqrt(sqSum / (timeData.length / 2));

        // Split formants across 24kHz or 48kHz AudioContext cleanly
        let vowelSum = 0;
        const vEnd = Math.min(10, freqData.length);
        for (let i = 1; i < vEnd; i++) vowelSum += freqData[i];
        const lowMidVowel = vEnd > 1 ? vowelSum / ((vEnd - 1) * 255) : 0;

        let consSum = 0;
        const cEnd = Math.min(34, freqData.length);
        for (let i = 10; i < cEnd; i++) consSum += freqData[i];
        const highMidConsonant = cEnd > 10 ? consSum / ((cEnd - 10) * 255) : 0;

        const rawAmp = Math.min(1, timeRms * 4.8 + lowMidVowel * 1.45);
        const amp = rawAmp < 0.035 ? 0 : rawAmp;
        const rawVowel = Math.min(1, timeRms * 4.6 + lowMidVowel * 2.05);
        const vowelEnergy = rawVowel < 0.04 ? 0 : rawVowel;
        const lipSpread = Math.max(-1, Math.min(1, (highMidConsonant - lowMidVowel * 0.62) * 3.8));

        peakLevel = amp;
        facialMetricsRef.current = {
          amplitude: amp,
          vowelEnergy,
          lipSpread,
          isSpeaking: true,
          listeningLevel: 0,
        };

        for (let b = 0; b < LIVE_RING_BAR_COUNT; b++) {
          const bin = Math.min(freqData.length - 1, Math.floor((b / LIVE_RING_BAR_COUNT) * Math.min(30, freqData.length)));
          const val = (freqData[bin] || 0) / 255;
          bars[b] = Math.min(1, 0.14 + val * 0.92);
        }
      } else {
        const micBoost = isMutedRef.current ? 0 : micLevelRef.current;
        peakLevel = micBoost;
        facialMetricsRef.current = {
          amplitude: 0,
          vowelEnergy: 0,
          lipSpread: 0,
          isSpeaking: false,
          listeningLevel: micBoost,
        };
        for (let b = 0; b < LIVE_RING_BAR_COUNT; b++) {
          const wave = (Math.sin(t + b * 0.65) + 1) * 0.5;
          bars[b] = Math.min(1, 0.1 + micBoost * (0.35 + wave * 0.65));
        }
      }

      smoothed = smoothed * 0.42 + peakLevel * 0.58;
      setAiVoiceLevel(smoothed);
      setVoiceBars(bars);
      voiceRafRef.current = requestAnimationFrame(tick);
    };

    voiceRafRef.current = requestAnimationFrame(tick);
    return () => {
      if (voiceRafRef.current) {
        cancelAnimationFrame(voiceRafRef.current);
        voiceRafRef.current = null;
      }
    };
  }, [status, previewVoiceActive]);

  const clearPlaybackQueue = useCallback(() => {
    if (speechHoldTimerRef.current) {
      window.clearTimeout(speechHoldTimerRef.current);
      speechHoldTimerRef.current = null;
    }
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    setAiSpeaking(false);
    setAiVoiceLevel(0);
    setPreviewVoiceActive(false);
  }, []);

  const stopScreenShare = useCallback(() => {
    if (screenIntervalRef.current) {
      window.clearInterval(screenIntervalRef.current);
      screenIntervalRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(t => t.stop());
      screenStreamRef.current = null;
    }
    if (videoElRef.current) {
      videoElRef.current.srcObject = null;
    }
    setScreenSharingOn(false);
  }, []);

  const endLiveSession = useCallback(() => {
    clearPlaybackQueue();
    stopScreenShare();

    if (voiceRafRef.current) {
      cancelAnimationFrame(voiceRafRef.current);
      voiceRafRef.current = null;
    }
    if (outputAnalyserRef.current) {
      try {
        outputAnalyserRef.current.disconnect();
      } catch {}
      outputAnalyserRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {}
      processorRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach(t => t.stop());
      micStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    const existingWs = wsRef.current;
    wsRef.current = null;
    if (existingWs) {
      try {
        existingWs.close();
      } catch {}
    }

    setMicLevel(0);
    setAiVoiceLevel(0);
    setVoiceBars(INITIAL_BARS);
    setHasMic(false);
    setIsMuted(false);
    setStatus('idle');
  }, [clearPlaybackQueue, stopScreenShare]);

  useEffect(() => {
    return () => {
      endLiveSession();
    };
  }, [endLiveSession]);

  useEffect(() => {
    if (isTimeLocked && status !== 'idle') {
      endLiveSession();
    }
  }, [isTimeLocked, status, endLiveSession]);

  const scheduleAudioChunk = useCallback((base64Pcm: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const float32 = base64Pcm24kToFloat32(base64Pcm);
    if (float32.length === 0) return;

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(outputAnalyserRef.current || ctx.destination);

    const startTime = Math.max(ctx.currentTime, nextStartTimeRef.current);
    source.start(startTime);
    nextStartTimeRef.current = startTime + buffer.duration;

    if (speechHoldTimerRef.current) {
      window.clearTimeout(speechHoldTimerRef.current);
      speechHoldTimerRef.current = null;
    }
    activeSourcesRef.current.add(source);
    setAiSpeaking(true);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        // Hold speaking state for 150ms across network chunk jitter so lips stay fluid
        speechHoldTimerRef.current = window.setTimeout(() => {
          if (activeSourcesRef.current.size === 0) {
            setAiSpeaking(false);
          }
          speechHoldTimerRef.current = null;
        }, 150);
      }
    };
  }, []);

  const handlePreviewVoiceSync = useCallback(async () => {
    if (status !== 'idle' || previewVoiceActive) return;
    setErrorMsg(null);

    try {
      const ctx = previewCtxRef.current || createSafeAudioContext(24000);
      previewCtxRef.current = ctx;
      if (ctx.state === 'suspended') await ctx.resume();

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.42;
      analyser.connect(ctx.destination);
      outputCtxRef.current = ctx;
      outputAnalyserRef.current = analyser;

      setPreviewVoiceActive(true);

      let playedRealAudio = false;
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: 'Hello! I am NeXuS. My face and lips are now synchronized live with my voice.',
            voiceName: selectedVoice,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const b64 = data?.base64Audio || data?.audioBase64;
          if (b64) {
            const binary = atob(b64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
            let audioBuf: AudioBuffer;
            try {
              audioBuf = await ctx.decodeAudioData(bytes.buffer.slice(0));
            } catch {
              const f32 = base64Pcm24kToFloat32(b64);
              audioBuf = ctx.createBuffer(1, Math.max(1, f32.length), 24000);
              audioBuf.getChannelData(0).set(f32);
            }
            if (ctx.state === 'suspended') await ctx.resume();
            const src = ctx.createBufferSource();
            src.buffer = audioBuf;
            src.connect(analyser);
            activeSourcesRef.current.add(src);
            src.onended = () => {
              activeSourcesRef.current.delete(src);
              setAiSpeaking(false);
              setPreviewVoiceActive(false);
            };
            setAiSpeaking(true);
            src.start();
            playedRealAudio = true;
          }
        }
      } catch {
        // fallback cleanly to local formant speech test below
      }

      if (!playedRealAudio) {
        if (ctx.state === 'suspended') await ctx.resume();
        const sr = ctx.sampleRate;
        const dur = 3.2;
        const len = Math.floor(sr * dur);
        const buf = ctx.createBuffer(1, len, sr);
        const ch = buf.getChannelData(0);
        const syllables = [
          [0.05, 0.28, 175, 0.85],
          [0.34, 0.62, 210, 0.98],
          [0.72, 0.96, 190, 0.82],
          [1.02, 1.38, 225, 1.00],
          [1.46, 1.78, 185, 0.88],
          [1.86, 2.28, 205, 0.96],
          [2.38, 2.75, 195, 0.84],
          [2.82, 3.12, 170, 0.68],
        ];
        for (let i = 0; i < len; i++) {
          const t = i / sr;
          let sample = 0;
          for (const [s0, s1, f0, amp] of syllables) {
            if (t >= s0 && t <= s1) {
              const norm = (t - s0) / (s1 - s0);
              const env = Math.sin(norm * Math.PI);
              sample =
                (Math.sin(2 * Math.PI * f0 * t) * 0.55 +
                  Math.sin(2 * Math.PI * (f0 * 2.4) * t) * 0.28 +
                  Math.sin(2 * Math.PI * (f0 * 4.1) * t) * 0.14) *
                env *
                amp *
                0.55;
              break;
            }
          }
          ch[i] = sample;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(analyser);
        activeSourcesRef.current.add(src);
        src.onended = () => {
          activeSourcesRef.current.delete(src);
          setAiSpeaking(false);
          setPreviewVoiceActive(false);
        };
        setAiSpeaking(true);
        src.start();

        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          try {
            window.speechSynthesis.cancel();
            const utt = new SpeechSynthesisUtterance('Hello! I am NeXuS, synchronized live and ready to assist you.');
            utt.rate = 1.02;
            window.speechSynthesis.speak(utt);
          } catch {}
        }
      }
    } catch {
      setAiSpeaking(false);
      setPreviewVoiceActive(false);
    }
  }, [status, previewVoiceActive, selectedVoice]);

  const appendTranscriptChunk = useCallback((role: 'user' | 'model', chunkText: string) => {
    if (!chunkText) return;
    setTranscripts(prev => {
      const last = prev[prev.length - 1];
      if (last && last.role === role && Date.now() - last.timestamp < 5000) {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          text: `${last.text}${chunkText}`,
          timestamp: Date.now(),
        };
        return updated;
      }
      return [
        ...prev.slice(-40),
        {
          id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          role,
          text: chunkText,
          timestamp: Date.now(),
        },
      ];
    });
  }, []);

  const attachMicPipeline = useCallback((ws: WebSocket, inputCtx: AudioContext, micStream: MediaStream) => {
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {}
      processorRef.current = null;
    }
    const source = inputCtx.createMediaStreamSource(micStream);
    const processor = inputCtx.createScriptProcessor(4096, 1, 1);
    processorRef.current = processor;

    processor.onaudioprocess = audioEvt => {
      if (isMutedRef.current || ws.readyState !== WebSocket.OPEN) {
        setMicLevel(0);
        return;
      }
      const channel = audioEvt.inputBuffer.getChannelData(0);
      let sumSq = 0;
      for (let i = 0; i < channel.length; i += 8) {
        sumSq += channel[i] * channel[i];
      }
      const rms = Math.sqrt(sumSq / (channel.length / 8));
      setMicLevel(Math.min(1, rms * 6));

      const base64Audio = float32ToPcm16Base64(channel, inputCtx.sampleRate);
      ws.send(JSON.stringify({ audio: base64Audio }));
    };

    source.connect(processor);
    processor.connect(inputCtx.destination);
  }, []);

  const startLiveSession = async () => {
    if (isTimeLocked) {
      onOpenParentalControls?.();
      return;
    }
    setErrorMsg(null);
    setMicNotice(null);
    setStatus('connecting');

    try {
      const { stream: micStream, notice: fallbackNotice } = await acquireMicrophoneWithFallback(selectedMicId);

      if (micStream) {
        micStreamRef.current = micStream;
        setHasMic(true);
        setIsMuted(false);
        refreshMicDevices();
        const inputCtx = createSafeAudioContext(16000);
        if (inputCtx.state === 'suspended') await inputCtx.resume();
        inputCtxRef.current = inputCtx;
      } else {
        setHasMic(false);
        setIsMuted(true);
        setMicNotice(fallbackNotice);
      }

      const outputCtx = createSafeAudioContext(24000);
      if (outputCtx.state === 'suspended') await outputCtx.resume();
      outputCtxRef.current = outputCtx;
      const analyser = outputCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.42;
      analyser.connect(outputCtx.destination);
      outputAnalyserRef.current = analyser;
      nextStartTimeRef.current = 0;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/api/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        const customInstruction = buildCustomInstructionPrompt(loadCustomRules(userId));
        ws.send(
          JSON.stringify({
            type: 'start',
            voiceName: selectedVoice,
            safeMode: Boolean(ageProfile?.ageGroup === 'under18' && ageProfile?.safeModeEnabled),
            ...(customInstruction ? { customInstruction } : {}),
          })
        );
      };

      ws.onmessage = event => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ready') {
            setStatus('live');
            if (micStreamRef.current && inputCtxRef.current) {
              attachMicPipeline(ws, inputCtxRef.current, micStreamRef.current);
            }
          } else if (msg.type === 'audio' && msg.data) {
            scheduleAudioChunk(msg.data);
          } else if (msg.type === 'inputTranscript' && msg.text) {
            appendTranscriptChunk('user', msg.text);
          } else if (msg.type === 'outputTranscript' && msg.text) {
            appendTranscriptChunk('model', msg.text);
          } else if (msg.type === 'interrupted') {
            clearPlaybackQueue();
          } else if (msg.type === 'error') {
            setErrorMsg(msg.error || 'Live voice session error.');
            endLiveSession();
          } else if (msg.type === 'closed') {
            endLiveSession();
          }
        } catch {
          // ignore malformed WS frames
        }
      };

      ws.onerror = () => {
        setErrorMsg('WebSocket connection to NeXuS Live failed.');
        endLiveSession();
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          endLiveSession();
        }
      };
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to start NeXuS Live session.');
      endLiveSession();
    }
  };

  const handleMicToggle = async () => {
    if (hasMic) {
      setIsMuted(m => !m);
      return;
    }
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    const { stream: micStream, notice } = await acquireMicrophoneWithFallback(selectedMicId);
    if (!micStream) {
      setMicNotice(notice);
      return;
    }

    try {
      micStreamRef.current = micStream;
      refreshMicDevices();
      const inputCtx = inputCtxRef.current || createSafeAudioContext(16000);
      if (inputCtx.state === 'suspended') await inputCtx.resume();
      inputCtxRef.current = inputCtx;
      attachMicPipeline(ws, inputCtx, micStream);
      setHasMic(true);
      setIsMuted(false);
      setMicNotice(null);
    } catch {
      setMicNotice('Could not start microphone audio pipeline — Listen & Type mode stays active.');
    }
  };

  const toggleScreenShare = async () => {
    setErrorMsg(null);
    if (screenSharingOn) {
      stopScreenShare();
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      setErrorMsg('Screen sharing is not supported in this browser or frame.');
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      screenStreamRef.current = displayStream;
      setScreenSharingOn(true);

      const videoTrack = displayStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          stopScreenShare();
        };
      }

      setTimeout(() => {
        if (videoElRef.current) {
          videoElRef.current.srcObject = displayStream;
        }
      }, 50);

      // Stream 1 FPS max per live visual rules
      screenIntervalRef.current = window.setInterval(() => {
        const videoEl = videoElRef.current;
        const canvasEl = canvasElRef.current;
        const ws = wsRef.current;
        if (!videoEl || !canvasEl || !ws || ws.readyState !== WebSocket.OPEN) return;
        if (videoEl.videoWidth === 0 || videoEl.videoHeight === 0) return;

        const targetW = Math.min(960, videoEl.videoWidth);
        canvasEl.width = targetW;
        canvasEl.height = Math.round((videoEl.videoHeight / videoEl.videoWidth) * targetW);
        const ctx = canvasEl.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(videoEl, 0, 0, canvasEl.width, canvasEl.height);
        const jpegDataUrl = canvasEl.toDataURL('image/jpeg', 0.72);
        const base64Jpeg = jpegDataUrl.split(',')[1];
        if (base64Jpeg) {
          ws.send(JSON.stringify({ video: base64Jpeg }));
        }
      }, 1000);
    } catch (err: any) {
      if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') {
        setErrorMsg('Screen share was cancelled or blocked in this preview frame. Try "Open in app" top-right if blocked.');
      } else if (err?.name !== 'AbortError') {
        setErrorMsg(err?.message || 'Unable to share screen.');
      }
      stopScreenShare();
    }
  };

  const handleSendTextNudge = (e: React.FormEvent) => {
    e.preventDefault();
    const ws = wsRef.current;
    const trimmed = textNudge.trim();
    if (!trimmed || !ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ text: trimmed }));
    setTranscripts(prev => [
      ...prev.slice(-40),
      { id: `tr_txt_${Date.now()}`, role: 'user', text: trimmed, timestamp: Date.now() },
    ]);
    setTextNudge('');
  };

  return (
    <div className="bg-[#0f1629] border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col lg:flex-row min-h-[76vh]">
      {/* Left Stage: Full-Cover Animated Talking Portrait, Screen Vision & Floating Controls */}
      {(() => {
        const activePortrait = NEXUS_LIVE_PORTRAITS[portraitIdx];
        const syncLevel =
          status === 'live' || previewVoiceActive
            ? aiSpeaking
              ? Math.max(0.16, aiVoiceLevel)
              : !isMuted
                ? micLevel * 0.85
                : 0
            : 0;

        return (
      <div className="relative flex-1 min-h-[560px] lg:min-h-[78vh] flex flex-col justify-between bg-[#080d1a] overflow-hidden">
        {/* FULL-COVER REAL-TIME LIP-SYNC & FACIAL ANIMATION STAGE */}
        <div className="absolute inset-0 z-0">
          <NexusTalkingFaceCanvas
            imageUrl={activePortrait.imageUrl}
            alt={activePortrait.name}
            status={status === 'live' || previewVoiceActive ? 'live' : status}
            metricsRef={facialMetricsRef}
            portraitPreset={activePortrait.id}
          />
          {/* Slim top & bottom vignettes keep controls legible while leaving eyes, nose, mouth & chin clear */}
          <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-slate-950/85 via-slate-950/35 to-transparent pointer-events-none" />
          <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/92 via-slate-950/45 to-transparent pointer-events-none" />
        </div>

        {/* Hidden canvas for 1 FPS screen-share encoding */}
        {!screenSharingOn && <canvas ref={canvasElRef} className="hidden" />}

        {/* Top Floating Status Header, Live Audio Meter & Voice/Mic Selectors */}
        <div className="relative z-10 px-4 pt-3.5 pb-2 space-y-2">
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950/75 backdrop-blur-md border border-slate-700/80 shadow">
                <AudioLines className="w-4 h-4 text-cyan-300 shrink-0" />
                <span className="text-xs sm:text-sm font-extrabold text-white">NeXuS Live</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    status === 'live' || previewVoiceActive
                      ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                      : status === 'connecting'
                        ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                        : 'bg-slate-800 text-slate-300 border border-slate-600'
                  }`}
                >
                  {status === 'live' || previewVoiceActive ? (aiSpeaking ? 'SPEAKING' : 'LIVE') : status === 'connecting' ? 'CONNECTING' : 'READY'}
                </span>
              </div>

              {/* Compact Audio Sync Meter positioned at top-left so chin & lips remain 100% visible */}
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950/75 backdrop-blur-md border border-slate-700/80 shadow">
                <div className="flex items-end gap-0.5 h-3.5" aria-hidden="true">
                  {voiceBars.slice(0, 10).map((barVal, idx) => (
                    <span
                      key={idx}
                      style={{ height: `${status === 'live' || previewVoiceActive ? Math.round(3 + barVal * 11) : 3}px` }}
                      className={`w-1 rounded-full transition-[height] duration-75 ${
                        status === 'live' || previewVoiceActive
                          ? aiSpeaking
                            ? activePortrait.barBg
                            : 'bg-indigo-400/80'
                          : 'bg-slate-600'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-200 hidden sm:inline">
                  {aiSpeaking ? `Lip Sync ${Math.round(Math.max(0.2, syncLevel) * 100)}%` : activePortrait.shortName}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {availableMics.length > 0 && (
                <div className="flex items-center gap-1.5 bg-slate-950/75 backdrop-blur-md border border-slate-700/80 rounded-xl px-2 py-1">
                  <Mic className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <select
                    value={selectedMicId}
                    onChange={e => setSelectedMicId(e.target.value)}
                    disabled={status !== 'idle'}
                    title="Select Desktop Microphone"
                    className="bg-transparent text-xs font-semibold text-slate-100 max-w-[140px] truncate disabled:opacity-60 focus:outline-none"
                  >
                    <option value="default" className="bg-slate-900">Auto Mic</option>
                    {availableMics.map(m => (
                      <option key={m.deviceId} value={m.deviceId} className="bg-slate-900">
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center gap-1.5 bg-slate-950/75 backdrop-blur-md border border-slate-700/80 rounded-xl px-2.5 py-1">
                <Volume2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <select
                  value={selectedVoice}
                  onChange={e => setSelectedVoice(e.target.value as GeminiVoiceName)}
                  disabled={status !== 'idle'}
                  className="bg-transparent text-xs font-semibold text-slate-100 disabled:opacity-60 focus:outline-none"
                >
                  {GEMINI_VOICES.map(v => (
                    <option key={v.name} value={v.name} className="bg-slate-900">
                      {v.name} ({v.tag})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {isEmbeddedFrame && (
            <div className="px-3 py-1.5 rounded-xl bg-slate-950/75 backdrop-blur-md border border-indigo-400/35 text-[11px] text-indigo-100 flex flex-wrap items-center justify-between gap-2">
              <span>Preview frame active? Open Full Tab if your browser blocks Screen Share or Desktop Mic.</span>
              <a
                href={typeof window !== 'undefined' ? window.location.href : '/'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/35 hover:bg-indigo-500/55 text-cyan-200 font-bold transition-colors"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Open Full Tab</span>
              </a>
            </div>
          )}

          {/* Picture-in-Picture Shared Screen Monitor (keeps talking face full-cover underneath) */}
          {screenSharingOn && (
            <div className="w-52 sm:w-64 aspect-video rounded-xl overflow-hidden border border-cyan-400/60 bg-black shadow-2xl relative ml-auto">
              <video
                ref={videoElRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-contain bg-black"
              />
              <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-black/80 text-[9px] font-bold text-cyan-300 border border-cyan-500/30">
                SCREEN LIVE · 1 FPS
              </span>
              <canvas ref={canvasElRef} className="hidden" />
            </div>
          )}

          {status === 'connecting' && (
            <div className="mx-auto w-fit px-4 py-1.5 rounded-full bg-slate-950/80 backdrop-blur-md border border-cyan-400/40 text-xs font-bold text-cyan-200 flex items-center gap-2 shadow-lg">
              <Loader2 className="w-4 h-4 animate-spin text-cyan-300" />
              <span>Connecting Live Voice Stream...</span>
            </div>
          )}
        </div>

        {/* Bottom Floating Portrait Switcher & Call Controls tucked cleanly below chin */}
        <div className="relative z-10 px-4 pb-3 pt-1 flex flex-col items-center gap-2">
          {micNotice && !errorMsg && (
            <div className="w-full max-w-xl p-2 rounded-xl bg-slate-950/85 backdrop-blur-md border border-cyan-500/35 text-xs text-cyan-100 flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2">
                <Volume2 className="w-4 h-4 shrink-0 text-cyan-400 mt-0.5" />
                <span>{micNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setMicNotice(null)}
                aria-label="Dismiss notice"
                className="text-cyan-300/70 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="w-full max-w-xl p-2 rounded-xl bg-rose-950/85 backdrop-blur-md border border-rose-500/40 text-xs text-rose-100 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {isTimeLocked && (
            <div className="w-full max-w-xl p-2.5 rounded-xl bg-amber-950/85 backdrop-blur-md border border-amber-500/45 text-xs text-amber-100 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                Daily Under-18 limit / curfew reached.
              </span>
              <button
                type="button"
                onClick={onOpenParentalControls}
                className="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold cursor-pointer"
              >
                Unlock (PIN)
              </button>
            </div>
          )}

          {/* 2-Photo Portrait Selector + Switch Button + Test Voice + Call Action Bar */}
          <div className="flex flex-wrap items-center justify-center gap-2 w-full">
            <div className="flex flex-wrap items-center justify-center gap-1.5 bg-slate-950/80 backdrop-blur-md border border-slate-700/80 rounded-2xl p-1 shadow-xl">
              {NEXUS_LIVE_PORTRAITS.map((portrait, idx) => {
                const isSelected = portraitIdx === idx;
                return (
                  <button
                    key={portrait.id}
                    type="button"
                    onClick={() => handleSelectPortrait(idx as 0 | 1)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-600/40 border-cyan-400 text-white shadow'
                        : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:text-white hover:border-slate-600'
                    }`}
                  >
                    <img
                      src={portrait.imageUrl}
                      alt={portrait.shortName}
                      className="w-5 h-5 rounded-md object-cover object-top border border-white/25"
                    />
                    <span className="hidden sm:inline">{portrait.shortName}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={handleTogglePortrait}
                title="Switch between both NeXuS portraits"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-200 text-xs font-extrabold cursor-pointer transition-all"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Switch Photo</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {status === 'idle' ? (
                <>
                  <button
                    type="button"
                    onClick={handlePreviewVoiceSync}
                    disabled={previewVoiceActive || isTimeLocked}
                    className="px-3.5 py-2.5 rounded-2xl bg-slate-950/85 hover:bg-slate-800 border border-cyan-400/50 text-cyan-200 font-bold text-xs flex items-center gap-1.5 shadow-lg cursor-pointer disabled:opacity-45 transition-all"
                  >
                    <Volume2 className={`w-4 h-4 ${previewVoiceActive ? 'animate-pulse text-emerald-300' : 'text-cyan-300'}`} />
                    <span>{previewVoiceActive ? 'Speaking...' : 'Test Voice'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={startLiveSession}
                    disabled={isTimeLocked}
                    className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-xl shadow-cyan-500/25 cursor-pointer disabled:opacity-40"
                  >
                    <Phone className="w-4 h-4" />
                    <span>Start Live Talk</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleMicToggle}
                    className={`px-3.5 py-2.5 rounded-2xl border backdrop-blur-md font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all ${
                      !hasMic || isMuted
                        ? 'bg-amber-500/25 border-amber-400/60 text-amber-100'
                        : 'bg-slate-950/80 hover:bg-slate-800 border-slate-700 text-white'
                    }`}
                  >
                    {!hasMic || isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-emerald-400" />}
                    <span>{!hasMic ? 'Connect Mic' : isMuted ? 'Unmute Mic' : 'Mic Live'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleScreenShare}
                    disabled={status !== 'live'}
                    className={`px-3.5 py-2.5 rounded-2xl border backdrop-blur-md font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-40 ${
                      screenSharingOn
                        ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-100'
                        : 'bg-slate-950/80 hover:bg-slate-800 border-slate-700 text-slate-100'
                    }`}
                  >
                    {screenSharingOn ? <Monitor className="w-4 h-4 text-cyan-300" /> : <MonitorOff className="w-4 h-4" />}
                    <span>{screenSharingOn ? 'Stop Screen' : 'Share Screen'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={endLiveSession}
                    className="px-4 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-rose-600/30 cursor-pointer"
                  >
                    <PhoneOff className="w-4 h-4" />
                    <span>End Call</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
        );
      })()}

      {/* Right Column: Live Captions & Text Nudge */}
      <aside className="w-full lg:w-96 border-t lg:border-t-0 lg:border-l border-slate-800 bg-[#0a0f1d] flex flex-col max-h-[76vh]">
        <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <MessageSquare className="w-3.5 h-3.5 text-cyan-400" />
            Live Transcript
          </span>
          {transcripts.length > 0 && (
            <button
              type="button"
              onClick={() => setTranscripts([])}
              className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {transcripts.length === 0 ? (
            <div className="text-xs text-slate-500 text-center py-10 leading-relaxed">
              Start a Live call and speak naturally—you can interrupt NeXuS anytime, or toggle Share Screen so NeXuS can see your screen.
            </div>
          ) : (
            transcripts.map(entry => (
              <div
                key={entry.id}
                className={`p-3 rounded-xl text-xs leading-relaxed ${
                  entry.role === 'user'
                    ? 'bg-indigo-600/20 border border-indigo-500/30 text-indigo-100 ml-6'
                    : 'bg-slate-900 border border-slate-800 text-slate-200 mr-6'
                }`}
              >
                <div className="text-[10px] font-bold uppercase tracking-wider mb-1 text-slate-400">
                  {entry.role === 'user' ? 'You' : `NeXuS Live (${selectedVoice})`}
                </div>
                <div>{entry.text}</div>
              </div>
            ))
          )}
          <div ref={transcriptsEndRef} />
        </div>

        <form onSubmit={handleSendTextNudge} className="p-3 border-t border-slate-800 flex gap-2 bg-[#0c1224]">
          <input
            type="text"
            value={textNudge}
            onChange={e => setTextNudge(e.target.value)}
            disabled={status !== 'live'}
            placeholder={
              status === 'live'
                ? hasMic
                  ? 'Send a live text note...'
                  : 'No mic? Type here to talk to NeXuS live...'
                : 'Start live call to type...'
            }
            className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 disabled:opacity-50 focus:outline-none focus:border-cyan-500"
          />
          <button
            type="submit"
            disabled={status !== 'live' || !textNudge.trim()}
            className="px-3 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white disabled:opacity-40 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </aside>
    </div>
  );
};
