import React, { useState, useEffect, useRef } from 'react';
import { X, Mic, MicOff, Gem } from 'lucide-react';

export type MineralMood = 'serene' | 'sapphire' | 'gold' | 'obsidian' | 'amber' | 'violet';

interface MoodTheme {
  label: string;
  lapisCore: string;
  goldVein: string;
  halo: string;
  jawScale: number;
  browTilt: number;
  marbleTop: string;
  marbleMid: string;
  marbleBot: string;
}

const MOOD_THEMES: Record<MineralMood, MoodTheme> = {
  serene: {
    label: 'Serene',
    lapisCore: '#2563eb',
    goldVein: '#f5c451',
    halo: 'rgba(59, 130, 246, 0.35)',
    jawScale: 1.0,
    browTilt: 0,
    marbleTop: '#f8fafc',
    marbleMid: '#e2e8f0',
    marbleBot: '#94a3b8',
  },
  sapphire: {
    label: 'Coding',
    lapisCore: '#06b6d4',
    goldVein: '#38bdf8',
    halo: 'rgba(6, 182, 212, 0.45)',
    jawScale: 0.92,
    browTilt: -0.14,
    marbleTop: '#f0f9ff',
    marbleMid: '#cbd5e1',
    marbleBot: '#64748b',
  },
  gold: {
    label: 'Celebrate',
    lapisCore: '#1d4ed8',
    goldVein: '#facc15',
    halo: 'rgba(250, 204, 21, 0.48)',
    jawScale: 1.15,
    browTilt: 0.16,
    marbleTop: '#fefce8',
    marbleMid: '#e7e5e4',
    marbleBot: '#a8a29e',
  },
  obsidian: {
    label: 'Research',
    lapisCore: '#6366f1',
    goldVein: '#c084fc',
    halo: 'rgba(99, 102, 241, 0.48)',
    jawScale: 0.88,
    browTilt: -0.18,
    marbleTop: '#cbd5e1',
    marbleMid: '#475569',
    marbleBot: '#1e293b',
  },
  amber: {
    label: 'Thinking',
    lapisCore: '#d97706',
    goldVein: '#fbbf24',
    halo: 'rgba(245, 158, 11, 0.5)',
    jawScale: 1.02,
    browTilt: 0.08,
    marbleTop: '#fffbeb',
    marbleMid: '#e2e8f0',
    marbleBot: '#78716c',
  },
  violet: {
    label: 'Painting',
    lapisCore: '#8b5cf6',
    goldVein: '#facc15',
    halo: 'rgba(139, 92, 246, 0.5)',
    jawScale: 1.06,
    browTilt: 0.1,
    marbleTop: '#f5f3ff',
    marbleMid: '#ddd6fe',
    marbleBot: '#6d28d9',
  },
};

function isValidMood(value: unknown): value is MineralMood {
  return (
    value === 'serene' ||
    value === 'sapphire' ||
    value === 'gold' ||
    value === 'obsidian' ||
    value === 'amber' ||
    value === 'violet'
  );
}

interface MineralFaceHudProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MineralFaceHud: React.FC<MineralFaceHudProps> = ({ isOpen, onClose }) => {
  const [mood, setMood] = useState<MineralMood>('serene');
  const [micActive, setMicActive] = useState(false);
  const [ttsSpeaking, setTtsSpeaking] = useState(false);
  const [micError, setMicError] = useState('');
  const [rmsDisplay, setRmsDisplay] = useState(0);
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const [eyePulseHint, setEyePulseHint] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const moodRef = useRef<MineralMood>(mood);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const draggingRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const micActiveRef = useRef(false);
  const ttsSpeakingRef = useRef(false);
  const ttsIntensityRef = useRef(0.65);

  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);

  // Listen to global mineral mood shifts and TTS speaking events
  useEffect(() => {
    const onMoodEvent = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (isValidMood(detail)) {
        setMood(detail);
      }
    };
    const onSpeakingEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ active?: boolean; intensity?: number }>).detail;
      const active = Boolean(detail?.active);
      ttsSpeakingRef.current = active;
      ttsIntensityRef.current = Math.min(1, Math.max(0.25, Number(detail?.intensity ?? 0.72)));
      setTtsSpeaking(active);
    };
    window.addEventListener('nexus-mineral-mood', onMoodEvent);
    window.addEventListener('nexus-face-speaking', onSpeakingEvent);
    return () => {
      window.removeEventListener('nexus-mineral-mood', onMoodEvent);
      window.removeEventListener('nexus-face-speaking', onSpeakingEvent);
    };
  }, []);

  const stopMic = () => {
    micActiveRef.current = false;
    setMicActive(false);
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setRmsDisplay(0);
  };

  const toggleMic = async () => {
    setMicError('');
    if (micActive) {
      stopMic();
      setEyePulseHint('Voice muted');
      setTimeout(() => setEyePulseHint(''), 1200);
      return;
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMicError('Microphone API unavailable in this browser.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      source.connect(analyser);

      streamRef.current = stream;
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      micActiveRef.current = true;
      setMicActive(true);
      setEyePulseHint('Mic live');
      setTimeout(() => setEyePulseHint(''), 1200);
    } catch {
      setMicError('Microphone access denied. Showing organic idle pulse.');
    }
  };

  // Interactive 3D parallax/tilt around the face on hover or touch drag
  const updateInspectTilt = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = ((clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2;
    const ny = ((clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 2;
    pointerRef.current = {
      x: Math.max(-1, Math.min(1, nx)),
      y: Math.max(-1, Math.min(1, ny)),
    };
    setTilt({
      rx: Math.max(-12, Math.min(12, -ny * 10)),
      ry: Math.max(-14, Math.min(14, nx * 12)),
    });
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / Math.max(rect.width, 1);
    const ry = (e.clientY - rect.top) / Math.max(rect.height, 1);
    // Tap-on-eyes region toggles voice mode mute/unmute
    if (rx >= 0.25 && rx <= 0.75 && ry >= 0.25 && ry <= 0.56) {
      void toggleMic();
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopMic();
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = 320;
    const height = 270;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const freqData = new Uint8Array(64);
    let smoothAmp = 0;
    let blinkTimer = 3.0;
    let blinkProgress = 0;
    let lastTs = performance.now();
    let rafId = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (draggingRef.current) return;
      pointerRef.current = {
        x: (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2,
        y: (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2,
      };
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let rmsUiTick = 0;

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const t = now / 1000;
      const theme = MOOD_THEMES[moodRef.current];

      // Sample real mic FFT, expressive TTS speaking cadence, or idle breathing pulse
      let targetAmp = 0.08 + Math.sin(t * 1.9) * 0.05 + Math.max(0, Math.sin(t * 4.7)) * 0.04;
      if (micActiveRef.current && analyserRef.current) {
        analyserRef.current.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 1; i < 24; i++) sum += freqData[i];
        targetAmp = Math.min(1, sum / (23 * 165));
      } else if (ttsSpeakingRef.current) {
        // Punctuation-aware rhythmic cadence for spoken responses
        const phrasePause = Math.sin(t * 1.35) > 0.72 ? 0.2 : 1.0;
        const syllable =
          0.35 +
          Math.abs(Math.sin(t * 9.5)) * 0.42 +
          Math.abs(Math.sin(t * 15.2)) * 0.22;
        targetAmp = Math.min(1, syllable * ttsIntensityRef.current * phrasePause);
        for (let i = 0; i < freqData.length; i++) {
          freqData[i] = Math.round(
            35 + 150 * targetAmp * (0.4 + 0.6 * Math.abs(Math.sin(t * 6.5 + i * 0.42)))
          );
        }
      } else {
        for (let i = 0; i < freqData.length; i++) {
          freqData[i] = Math.round(
            24 + 28 * Math.abs(Math.sin(t * 2.2 + i * 0.31)) + targetAmp * 90
          );
        }
      }

      smoothAmp += (targetAmp - smoothAmp) * Math.min(1, dt * 15);
      rmsUiTick += dt;
      if (rmsUiTick >= 0.12) {
        rmsUiTick = 0;
        setRmsDisplay(Math.round(smoothAmp * 100));
      }

      // Natural randomized eye blink
      blinkTimer -= dt;
      if (blinkTimer <= 0) {
        blinkProgress = 1;
        blinkTimer = 2.6 + Math.random() * 3.2;
      }
      if (blinkProgress > 0) {
        blinkProgress = Math.max(0, blinkProgress - dt * 5.4);
      }
      const eyeOpen = Math.max(0.08, Math.abs(Math.cos(blinkProgress * Math.PI)));

      ctx.clearRect(0, 0, width, height);
      const cx = width / 2;
      const cy = height / 2 - 8;
      const breath = Math.sin(t * 1.6) * 2.5;
      const gx = pointerRef.current.x * 5.5;
      const gy = pointerRef.current.y * 3.8;

      // Ambient mineral aura synced to waveform amplitude
      const aura = ctx.createRadialGradient(
        cx,
        cy + breath,
        18,
        cx,
        cy + breath,
        128 + smoothAmp * 34
      );
      aura.addColorStop(0, theme.halo);
      aura.addColorStop(0.65, 'rgba(15, 23, 42, 0.15)');
      aura.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy + breath, 138, 0, Math.PI * 2);
      ctx.fill();

      // Circular harmonic waveform ring
      const ringRadius = 92;
      ctx.lineWidth = 2;
      for (let i = 0; i < 48; i++) {
        const angle =
          (i / 48) * Math.PI * 2 +
          (moodRef.current === 'obsidian' || moodRef.current === 'amber' ? t * 0.28 : 0);
        const mag = (freqData[i % 32] / 255) * (10 + smoothAmp * 22);
        const x1 = cx + Math.cos(angle) * ringRadius;
        const y1 = cy + breath + Math.sin(angle) * ringRadius;
        const x2 = cx + Math.cos(angle) * (ringRadius + 3 + mag);
        const y2 = cy + breath + Math.sin(angle) * (ringRadius + 3 + mag);
        ctx.strokeStyle = i % 3 === 0 ? theme.goldVein : theme.lapisCore;
        ctx.globalAlpha = 0.35 + (mag / 32) * 0.65;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Sculpted mineral head silhouette shifting with mood palette
      const faceY = cy + breath;
      const marbleGrad = ctx.createLinearGradient(cx - 56, faceY - 76, cx + 56, faceY + 80);
      marbleGrad.addColorStop(0, theme.marbleTop);
      marbleGrad.addColorStop(0.45, theme.marbleMid);
      marbleGrad.addColorStop(1, theme.marbleBot);

      ctx.save();
      ctx.translate(cx, faceY);
      ctx.beginPath();
      ctx.moveTo(0, -76);
      ctx.lineTo(44, -58);
      ctx.lineTo(56, -12);
      ctx.lineTo(45, 38);
      ctx.lineTo(22, 68 + smoothAmp * 6);
      ctx.lineTo(-22, 68 + smoothAmp * 6);
      ctx.lineTo(-45, 38);
      ctx.lineTo(-56, -12);
      ctx.lineTo(-44, -58);
      ctx.closePath();
      ctx.fillStyle = marbleGrad;
      ctx.fill();
      ctx.lineWidth = 1.65;
      ctx.strokeStyle = theme.goldVein;
      ctx.stroke();

      // Subtle mineral facet shading overlays
      ctx.fillStyle = 'rgba(15, 23, 42, 0.1)';
      ctx.beginPath();
      ctx.moveTo(0, -76);
      ctx.lineTo(44, -58);
      ctx.lineTo(22, -4);
      ctx.lineTo(0, 12);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.beginPath();
      ctx.moveTo(0, -76);
      ctx.lineTo(-44, -58);
      ctx.lineTo(-22, -4);
      ctx.lineTo(0, 12);
      ctx.closePath();
      ctx.fill();

      // 24k Gold / Mineral Kintsugi filigree veins pulsing with voice
      ctx.strokeStyle = theme.goldVein;
      ctx.lineWidth = 1.3;
      ctx.globalAlpha = 0.6 + smoothAmp * 0.4;
      ctx.beginPath();
      ctx.moveTo(-42, -42);
      ctx.lineTo(-14, -30);
      ctx.lineTo(0, -56);
      ctx.lineTo(14, -30);
      ctx.lineTo(42, -42);
      ctx.moveTo(-44, 24);
      ctx.lineTo(-18, 12);
      ctx.lineTo(0, 22);
      ctx.lineTo(18, 12);
      ctx.lineTo(44, 24);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Forehead Lapis Crown Core
      ctx.beginPath();
      ctx.moveTo(0, -64);
      ctx.lineTo(11, -46);
      ctx.lineTo(0, -28);
      ctx.lineTo(-11, -46);
      ctx.closePath();
      ctx.fillStyle = theme.lapisCore;
      ctx.fill();
      ctx.strokeStyle = theme.goldVein;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Expressive micro-expression eyebrow facets synced to mood & speech amplitude
      const browLift = smoothAmp * 4.5;
      const drawBrow = (side: -1 | 1) => {
        ctx.save();
        ctx.translate(side * 23, -24 - browLift);
        ctx.rotate(side * theme.browTilt + side * Math.sin(t * 2.1) * 0.03);
        ctx.strokeStyle = theme.goldVein;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-13, 0);
        ctx.lineTo(13, 0);
        ctx.stroke();
        ctx.restore();
      };
      drawBrow(-1);
      drawBrow(1);

      // Lapis Lazuli Eyes with Gaze Parallax, Blink & Waveform Eye-Glow Pulse
      const drawEye = (ex: number) => {
        ctx.save();
        ctx.translate(ex, -10);

        // Eye glow pulse synced to audio amplitude
        if (smoothAmp > 0.14 || micActiveRef.current || ttsSpeakingRef.current) {
          ctx.fillStyle = theme.halo;
          ctx.globalAlpha = Math.min(0.85, 0.25 + smoothAmp * 0.65);
          ctx.beginPath();
          ctx.ellipse(0, 0, 17 + smoothAmp * 4, 12 * eyeOpen + smoothAmp * 3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.ellipse(0, 0, 14, 9 * eyeOpen, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = theme.goldVein;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Glowing crystalline iris
        ctx.fillStyle = theme.lapisCore;
        ctx.beginPath();
        ctx.arc(gx * 0.55, gy * 0.45, Math.max(1.5, 5.2 * eyeOpen), 0, Math.PI * 2);
        ctx.fill();

        // Pyrite eye spark
        ctx.fillStyle = theme.goldVein;
        ctx.beginPath();
        ctx.arc(gx * 0.7 - 1.5, gy * 0.45 - 1.5, Math.max(0.8, 1.8 * eyeOpen), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawEye(-23);
      drawEye(23);

      // Sculpted nose bridge highlight
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(-4, 15);
      ctx.lineTo(4, 15);
      ctx.stroke();

      // Audio-synchronized Lip-Sync Aperture
      const mouthOpen = (2.5 + smoothAmp * 20) * theme.jawScale;
      const mouthWidth = 22 + smoothAmp * 6;
      ctx.beginPath();
      ctx.moveTo(-mouthWidth, 38);
      ctx.quadraticCurveTo(0, 38 - mouthOpen * 0.45, mouthWidth, 38);
      ctx.quadraticCurveTo(0, 38 + mouthOpen, -mouthWidth, 38);
      ctx.closePath();
      ctx.fillStyle = '#0b1121';
      ctx.fill();
      ctx.strokeStyle = theme.goldVein;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Inner Lapis Voice Core bar synced to RMS
      ctx.fillStyle = theme.lapisCore;
      ctx.globalAlpha = 0.42 + smoothAmp * 0.58;
      ctx.fillRect(-mouthWidth * 0.55, 37.5, mouthWidth * 1.1, Math.min(mouthOpen * 0.45, 5));
      ctx.globalAlpha = 1;

      ctx.restore();

      // Bottom linear equalizer bars
      const barCount = 24;
      const barW = 7;
      const gap = 4;
      const startX = (width - (barCount * barW + (barCount - 1) * gap)) / 2;
      for (let i = 0; i < barCount; i++) {
        const h = 4 + (freqData[i] / 255) * 24;
        ctx.fillStyle = i % 2 === 0 ? theme.lapisCore : theme.goldVein;
        ctx.globalAlpha = 0.72;
        ctx.fillRect(startX + i * (barW + gap), height - 8 - h, barW, h);
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [isOpen]);

  useEffect(() => {
    return () => stopMic();
  }, []);

  if (!isOpen) return null;

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label="NeXuS Mineral Face HUD"
      onPointerMove={e => updateInspectTilt(e.clientX, e.clientY)}
      onPointerDown={() => {
        draggingRef.current = true;
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      onPointerLeave={() => {
        draggingRef.current = false;
        setTilt({ rx: 0, ry: 0 });
      }}
      className={`fixed bottom-20 md:bottom-5 left-3 md:left-5 z-[55] w-[328px] max-w-[calc(100vw-24px)] rounded-2xl bg-[#090f1f]/95 backdrop-blur-xl border shadow-2xl shadow-black/60 overflow-hidden text-white transition-all duration-300 ease-out ${
        mood === 'amber'
          ? 'border-amber-400/60 nexus-glow-amber'
          : mood === 'sapphire'
            ? 'border-sky-400/60 nexus-glow-sapphire'
            : mood === 'violet'
              ? 'border-violet-400/60 nexus-glow-violet'
              : 'border-amber-400/35'
      }`}
      style={{
        transform: `perspective(700px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
      }}
    >
      {/* Top Bar */}
      <div className="px-3.5 py-2.5 border-b border-slate-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Gem className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="text-xs font-bold tracking-wide truncate">
            NeXuS Face · {MOOD_THEMES[mood].label}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {ttsSpeaking && (
            <span className="text-[10px] font-mono text-amber-300 animate-pulse">LIVE</span>
          )}
          <span className="text-[10px] font-mono text-cyan-300">{rmsDisplay}%</span>
          <button
            type="button"
            onClick={() => void toggleMic()}
            title={micActive ? 'Mute Live Lip-Sync Mic (or tap eyes)' : 'Enable Live Mic Lip-Sync (or tap eyes)'}
            className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
              micActive
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            {micActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Mineral Face HUD"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive Canvas — tap eyes to toggle voice mode */}
      <div className="relative bg-gradient-to-b from-[#0b1227] via-[#0d1730] to-[#080d1a]">
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          title="Tilt to inspect · Tap eyes to mute or unmute voice"
          className="w-full h-[250px] block cursor-pointer touch-none"
        />
        {eyePulseHint && (
          <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-md bg-slate-950/85 border border-amber-400/40 text-[10px] font-mono text-amber-200">
            {eyePulseHint}
          </div>
        )}
      </div>

      {/* Dynamic Mineral Mood Selector */}
      <div className="px-3 py-2.5 border-t border-slate-800/80 space-y-1.5">
        <div className="grid grid-cols-3 gap-1.5">
          {(Object.keys(MOOD_THEMES) as MineralMood[]).map(key => (
            <button
              key={key}
              type="button"
              onClick={() => setMood(key)}
              className={`py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                mood === key
                  ? key === 'violet'
                    ? 'bg-violet-500/25 border-violet-400 text-violet-100'
                    : key === 'sapphire'
                      ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                      : 'bg-amber-400/20 border-amber-400 text-amber-200'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {MOOD_THEMES[key].label}
            </button>
          ))}
        </div>
        <p className="text-[10px] text-slate-400 text-center">
          Drag/tilt to inspect · Tap the eyes to toggle voice mic
        </p>
        {micError && (
          <p className="text-[10px] text-amber-300/90 text-center">{micError}</p>
        )}
      </div>
    </div>
  );
};
