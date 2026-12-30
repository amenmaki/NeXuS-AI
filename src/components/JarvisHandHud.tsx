import React, { useEffect, useRef, useState, useCallback } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import {
  Camera,
  CameraOff,
  Download,
  Copy,
  Check,
  RotateCcw,
  Hand,
  X,
  Terminal,
  Minimize2,
  Maximize2,
  AlertCircle,
  Cpu,
  MousePointerClick,
  Move,
  Sparkles,
  AudioLines,
  Clapperboard,
  Mic,
  Shield,
  Sun,
  Moon,
  Bot,
  Compass,
  Music,
  RefreshCw,
  FlipHorizontal2,
  BrainCircuit,
  Target,
  SlidersHorizontal,
  Gamepad2,
  Monitor,
  Hammer
} from 'lucide-react';
import type { StudioSubTabId, WorkspaceTabId } from './NexusHelperOverlay';

export type JarvisTrackingMode = 'browser-cv' | 'python-opencv' | 'manual';
export type JarvisActionMode = 'smart' | 'control' | 'move-chats';
export type JarvisGestureState =
  | 'OFFLINE'
  | 'SCANNING'
  | 'HOVER'
  | 'PINCH_GRAB'
  | 'PINCH_CLICK'
  | 'PINCH_SLIDER'
  | 'THUMB_CLICK'
  | 'DWELL_CLICK'
  | 'SCROLL'
  | 'OPEN_PALM'
  | 'PALM_RESET';

interface LandmarkPoint {
  x: number;
  y: number;
}

interface TargetLockBox {
  left: number;
  top: number;
  width: number;
  height: number;
  label: string;
  kind: 'click' | 'chat' | 'slider' | 'hud';
}

interface ClickRipple {
  id: number;
  x: number;
  y: number;
  label: string;
}

interface JarvisHandHudProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: WorkspaceTabId;
  themeMode: 'dark' | 'light';
  movedCount: number;
  onNavigateTab: (tab: WorkspaceTabId, studioSubTab?: StudioSubTabId) => void;
  onOpenHelper: () => void;
  onToggleTheme: () => void;
  onResetChats: () => void;
}

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const DEFAULT_DWELL_CLICK_MS = 700;
const MOTION_SETTINGS_KEY = 'nexus_hand_motion_settings_v1';

interface HandMotionSettings {
  sensitivity: number;
  smoothing: number;
  reachMargin: number;
  pinchThreshold: number;
  dwellMs: number;
  movieVfxEnabled: boolean;
  idleVfxSec: number;
}

const DEFAULT_MOTION_SETTINGS: HandMotionSettings = {
  sensitivity: 1.0,
  smoothing: 0.40,
  reachMargin: 0.13,
  pinchThreshold: 0.44,
  dwellMs: DEFAULT_DWELL_CLICK_MS,
  movieVfxEnabled: true,
  idleVfxSec: 2.2,
};

function loadMotionSettings(): HandMotionSettings {
  try {
    const raw = localStorage.getItem(MOTION_SETTINGS_KEY);
    if (!raw) return DEFAULT_MOTION_SETTINGS;
    const p = JSON.parse(raw);
    return {
      sensitivity: Math.max(0.5, Math.min(2.0, Number(p.sensitivity ?? 1.0))),
      smoothing: Math.max(0.15, Math.min(0.85, Number(p.smoothing ?? 0.40))),
      reachMargin: Math.max(0.05, Math.min(0.28, Number(p.reachMargin ?? 0.13))),
      pinchThreshold: Math.max(0.25, Math.min(0.65, Number(p.pinchThreshold ?? 0.44))),
      dwellMs: Math.max(350, Math.min(1500, Number(p.dwellMs ?? DEFAULT_DWELL_CLICK_MS))),
      movieVfxEnabled: p.movieVfxEnabled !== false,
      idleVfxSec: Math.max(1.2, Math.min(5.0, Number(p.idleVfxSec ?? 2.2))),
    };
  } catch {
    return DEFAULT_MOTION_SETTINGS;
  }
}

type MovieActionKind =
  | 'REPULSOR BLAST'
  | 'SLING PORTAL'
  | 'STORM LIGHTNING'
  | 'FORCE WAVE'
  | 'ENERGY SHIELD'
  | 'COSMIC VORTEX'
  | 'PLASMA CHARGE'
  | 'CYBER CASCADE';

const MOVIE_ACTIONS: MovieActionKind[] = [
  'REPULSOR BLAST',
  'SLING PORTAL',
  'STORM LIGHTNING',
  'FORCE WAVE',
  'ENERGY SHIELD',
  'COSMIC VORTEX',
  'PLASMA CHARGE',
  'CYBER CASCADE',
];

function drawMovieActionVfx(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  kind: MovieActionKind,
  progress: number,
  nowMs: number
) {
  const easeOut = 1 - Math.pow(1 - progress, 3);
  const fade = progress < 0.78 ? 1 : Math.max(0, 1 - (progress - 0.78) / 0.22);
  ctx.save();
  ctx.globalAlpha = fade;

  if (kind === 'REPULSOR BLAST') {
    const coreR = 22 + Math.sin(nowMs * 0.03) * 5;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, coreR * 3.4);
    grad.addColorStop(0, 'rgba(255,255,255,0.98)');
    grad.addColorStop(0.28, 'rgba(56,189,248,0.85)');
    grad.addColorStop(0.6, 'rgba(245,158,11,0.45)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, coreR * 3.4, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 3; i++) {
      const r = 34 + easeOut * (120 + i * 55);
      ctx.strokeStyle = i % 2 === 0 ? '#22d3ee' : '#fbbf24';
      ctx.lineWidth = 4 - i;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (kind === 'SLING PORTAL') {
    const outerR = 45 + easeOut * 88;
    const rot = nowMs * 0.008;
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.strokeStyle = '#f97316';
    ctx.shadowColor = '#fb923c';
    ctx.shadowBlur = 18;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, outerR - 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Orbiting fiery sparks
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + rot * 1.6;
      const dist = outerR + Math.sin(i * 3 + nowMs * 0.02) * 14;
      ctx.fillStyle = i % 2 === 0 ? '#fef08a' : '#fb923c';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  } else if (kind === 'STORM LIGHTNING') {
    ctx.strokeStyle = '#7dd3fc';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 18;
    for (let b = 0; b < 7; b++) {
      let px = cx;
      let py = cy;
      let angle = (b / 7) * Math.PI * 2 + Math.sin(nowMs * 0.05 + b) * 0.5;
      ctx.lineWidth = b % 2 === 0 ? 3.5 : 2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let s = 0; s < 5; s++) {
        angle += (Math.random() - 0.5) * 1.05;
        px += Math.cos(angle) * (24 + easeOut * 18);
        py += Math.sin(angle) * (24 + easeOut * 18);
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(cx, cy, 18 + Math.random() * 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  } else if (kind === 'FORCE WAVE') {
    for (let i = 0; i < 4; i++) {
      const p = (progress * 1.4 - i * 0.16);
      if (p <= 0 || p > 1.1) continue;
      ctx.strokeStyle = `rgba(165,243,252,${Math.max(0, 1 - p)})`;
      ctx.lineWidth = 6 * (1 - Math.min(0.8, p));
      ctx.beginPath();
      ctx.arc(cx, cy, 24 + p * 185, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + progress * 2.2;
      const d = 30 + easeOut * 165;
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(cx + Math.cos(a) * d - 4, cy + Math.sin(a) * d - 4, 8, 8);
    }
  } else if (kind === 'ENERGY SHIELD') {
    const r = 52 + easeOut * 66;
    ctx.translate(cx, cy);
    ctx.rotate(nowMs * 0.0025);
    const drawHex = (rad: number, color: string, lw: number) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.stroke();
    };
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 16;
    drawHex(r, '#22d3ee', 5);
    drawHex(r * 0.72, '#a78bfa', 3);
    drawHex(r * 0.44, '#38bdf8', 2);
    ctx.fillStyle = 'rgba(34,211,238,0.16)';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  } else if (kind === 'COSMIC VORTEX') {
    ctx.translate(cx, cy);
    for (let arm = 0; arm < 4; arm++) {
      ctx.beginPath();
      for (let t = 0; t < 24; t++) {
        const rad = 10 + t * (4 + easeOut * 2);
        const a = arm * (Math.PI / 2) + t * 0.28 - nowMs * 0.007;
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad;
        if (t === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = arm % 2 === 0 ? '#a855f7' : '#22d3ee';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  } else if (kind === 'PLASMA CHARGE') {
    const r = 30 + easeOut * 48 + Math.sin(nowMs * 0.04) * 8;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r * 1.9);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, '#38bdf8');
    g.addColorStop(0.7, '#6366f1');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.9, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + nowMs * 0.005;
      const inR = r * 1.1;
      const outR = r * 2.3 + Math.random() * 20;
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inR, cy + Math.sin(a) * inR);
      ctx.lineTo(cx + Math.cos(a) * outR, cy + Math.sin(a) * outR);
      ctx.stroke();
    }
  } else {
    // CYBER CASCADE
    const chars = '01NEXUS$#%@*';
    ctx.font = 'bold 16px monospace';
    for (let c = -4; c <= 4; c++) {
      const x = cx + c * 22;
      for (let r = 0; r < 6; r++) {
        const y = cy - 40 + ((nowMs * 0.25 + r * 28 + Math.abs(c) * 19) % 180);
        const ch = chars[(r + Math.abs(c) + Math.floor(nowMs / 100)) % chars.length];
        ctx.fillStyle = r === 5 ? '#bbf7d0' : '#22c55e';
        ctx.fillText(ch, x, y);
      }
    }
  }

  // Cinematic action title pill above hand
  const labelY = Math.max(46, cy - 110);
  ctx.font = '800 13px system-ui, sans-serif';
  const textW = ctx.measureText(kind).width + 24;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cx - textW / 2, labelY - 14, textW, 28, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e0f2fe';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(kind, cx, labelY);
  ctx.restore();
}

const INTERACTIVE_SELECTOR =
  'button:not(:disabled), a[href], [role="button"], [role="tab"], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, label[for], [data-jarvis-clickable]';

async function acquireCameraWithFallback(
  preferredDeviceId: string,
  facingMode: 'user' | 'environment'
): Promise<{ stream: MediaStream; label: string; resolution: string }> {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    throw new Error('Webcam API unavailable in this browser or context (HTTPS required).');
  }

  // Request crisp HD resolution first, falling back gracefully on older devices
  const attempts: MediaStreamConstraints[] = [];
  if (preferredDeviceId && preferredDeviceId !== 'auto') {
    attempts.push({
      video: {
        deviceId: { exact: preferredDeviceId },
        width: { ideal: 1920, min: 640 },
        height: { ideal: 1080, min: 480 },
        frameRate: { ideal: 60, min: 24 },
      },
      audio: false,
    });
    attempts.push({
      video: {
        deviceId: { exact: preferredDeviceId },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });
    attempts.push({ video: { deviceId: { exact: preferredDeviceId } }, audio: false });
  }

  attempts.push({
    video: {
      facingMode,
      width: { ideal: 1920, min: 640 },
      height: { ideal: 1080, min: 480 },
      frameRate: { ideal: 60, min: 24 },
    },
    audio: false,
  });
  attempts.push({
    video: {
      facingMode,
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
    audio: false,
  });
  attempts.push({ video: { facingMode }, audio: false });
  attempts.push({ video: true, audio: false });

  let lastErr: any = null;
  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      const track = stream.getVideoTracks()[0];
      const settings = track?.getSettings?.() || {};
      const w = settings.width || 0;
      const h = settings.height || 0;
      const resLabel = w && h ? `${w}×${h}` : 'HD';
      return { stream, label: track?.label || 'Camera Ready', resolution: resLabel };
    } catch (err: any) {
      lastErr = err;
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        throw new Error(
          'Camera permission blocked. Allow Camera access in your browser bar or open NeXuS in a full tab.'
        );
      }
      if (err?.name === 'NotReadableError' || err?.name === 'TrackStartError') {
        throw new Error('Camera is currently busy in another app or tab. Close it and retry.');
      }
    }
  }

  throw new Error(
    lastErr?.message ||
      'No accessible camera found. Connect a camera or switch to Python OpenCV / Drag Cards mode.'
  );
}

function remapCenterRange(v: number, margin = 0.13): number {
  const scaled = (v - margin) / (1 - margin * 2);
  return Math.max(0, Math.min(1, scaled));
}

function countExtendedFingers(lm: LandmarkPoint[]): number {
  let count = 0;
  const thumbSpan = Math.hypot(lm[4].x - lm[17].x, lm[4].y - lm[17].y);
  const thumbBase = Math.hypot(lm[3].x - lm[17].x, lm[3].y - lm[17].y);
  if (thumbSpan > thumbBase * 1.05) count += 1;

  const pairs: Array<[number, number]> = [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18],
  ];
  for (const [tip, pip] of pairs) {
    if (lm[tip].y < lm[pip].y) count += 1;
  }
  return count;
}

function getElementLabel(el: HTMLElement): string {
  const aria = el.getAttribute('aria-label')?.trim();
  if (aria) return aria.slice(0, 26);
  const title = el.getAttribute('title')?.trim();
  if (title) return title.slice(0, 26);
  if (el instanceof HTMLInputElement) {
    return el.placeholder?.trim().slice(0, 22) || el.type.toUpperCase();
  }
  if (el instanceof HTMLTextAreaElement) {
    return el.placeholder?.trim().slice(0, 22) || 'TEXT INPUT';
  }
  const txt = el.textContent?.replace(/\s+/g, ' ').trim();
  if (txt) return txt.slice(0, 24);
  return el.tagName;
}

function findScrollableAt(x: number, y: number): HTMLElement | null {
  const els = document.elementsFromPoint(x, y);
  for (const node of els) {
    let cur: HTMLElement | null = node instanceof HTMLElement ? node : node.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      if (cur.dataset?.jarvisHudIgnore !== 'true') {
        const style = window.getComputedStyle(cur);
        const oy = style.overflowY;
        if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && cur.scrollHeight > cur.clientHeight + 4) {
          return cur;
        }
      }
      cur = cur.parentElement;
    }
  }
  return null;
}

function setRangeValueReactSafe(slider: HTMLInputElement, normRatio: number) {
  const min = Number(slider.min === '' ? 0 : slider.min);
  const max = Number(slider.max === '' ? 100 : slider.max);
  const step = Number(slider.step === '' || slider.step === 'any' ? 1 : slider.step);
  const clampedRatio = Math.max(0, Math.min(1, normRatio));
  const raw = min + clampedRatio * (max - min);
  const stepped = Math.round((raw - min) / step) * step + min;
  const finalVal = Math.max(min, Math.min(max, Number(stepped.toFixed(4))));

  const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (nativeSetter) {
    nativeSetter.call(slider, String(finalVal));
  } else {
    slider.value = String(finalVal);
  }
  slider.dispatchEvent(new Event('input', { bubbles: true }));
  slider.dispatchEvent(new Event('change', { bubbles: true }));
}

export const JarvisHandHud: React.FC<JarvisHandHudProps> = ({
  isOpen,
  onClose,
  activeTab,
  themeMode,
  movedCount,
  onNavigateTab,
  onOpenHelper,
  onToggleTheme,
  onResetChats,
}) => {
  const [mode, setMode] = useState<JarvisTrackingMode>('browser-cv');
  const [actionMode, setActionMode] = useState<JarvisActionMode>('smart');
  const [isFullscreenCam, setIsFullscreenCam] = useState<boolean>(true);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isStartingCamera, setIsStartingCamera] = useState<boolean>(false);
  const [cameraResolution, setCameraResolution] = useState<string>('HD');
  const [statusMsg, setStatusMsg] = useState<string>('Tap Start HD Camera to begin');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gesture, setGesture] = useState<JarvisGestureState>('OFFLINE');
  const [fps, setFps] = useState<number>(0);
  const [pinchRatio, setPinchRatio] = useState<number>(1);
  const [dwellEnabled, setDwellEnabled] = useState<boolean>(true);
  const [dwellProgress, setDwellProgress] = useState<number>(0);
  const [showControlsSheet, setShowControlsSheet] = useState<boolean>(false);

  const [cursorPos, setCursorPos] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  });
  const [targetLock, setTargetLock] = useState<TargetLockBox | null>(null);
  const [clickRipple, setClickRipple] = useState<ClickRipple | null>(null);
  const [hudOffset, setHudOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [pythonChannel, setPythonChannel] = useState<string>('default');
  const [pythonConnected, setPythonConnected] = useState<boolean>(false);
  const [copiedCmd, setCopiedCmd] = useState<boolean>(false);
  const [copiedWinCmd, setCopiedWinCmd] = useState<boolean>(false);
  const [availableCameras, setAvailableCameras] = useState<Array<{ deviceId: string; label: string }>>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('auto');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [mirrorFeed, setMirrorFeed] = useState<boolean>(true);
  const [motionSettings, setMotionSettings] = useState<HandMotionSettings>(() => loadMotionSettings());
  const [activeMovieAction, setActiveMovieAction] = useState<MovieActionKind | null>(null);

  const updateMotionSetting = useCallback(<K extends keyof HandMotionSettings>(key: K, val: HandMotionSettings[K]) => {
    setMotionSettings(prev => {
      const next = { ...prev, [key]: val };
      try {
        localStorage.setItem(MOTION_SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const autoStartAttemptedRef = useRef<boolean>(false);

  const mirrorFeedRef = useRef<boolean>(mirrorFeed);
  mirrorFeedRef.current = mirrorFeed;
  const actionModeRef = useRef<JarvisActionMode>(actionMode);
  actionModeRef.current = actionMode;
  const dwellEnabledRef = useRef<boolean>(dwellEnabled);
  dwellEnabledRef.current = dwellEnabled;
  const motionRef = useRef<HandMotionSettings>(motionSettings);
  motionRef.current = motionSettings;
  const gestureRef = useRef<JarvisGestureState>(gesture);
  gestureRef.current = gesture;

  // Idle hand -> random movie-action VFX state
  const lastHandAnchorRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const handStillSinceRef = useRef<number>(0);
  const activeVfxRef = useRef<{ kind: MovieActionKind; startedAt: number; durationMs: number; anchorX: number; anchorY: number } | null>(null);

  const triggerRandomMovieAction = useCallback((anchorX?: number, anchorY?: number) => {
    const pick = MOVIE_ACTIONS[Math.floor(Math.random() * MOVIE_ACTIONS.length)];
    activeVfxRef.current = {
      kind: pick,
      startedAt: performance.now(),
      durationMs: 2400,
      anchorX: anchorX ?? lastHandAnchorRef.current.x,
      anchorY: anchorY ?? lastHandAnchorRef.current.y,
    };
    setActiveMovieAction(pick);
    handStillSinceRef.current = performance.now();
  }, []);

  const smoothPosRef = useRef({ x: 0.5, y: 0.5 });
  const grabbedIdRef = useRef<string | null>(null);
  const grabbedHudRef = useRef<boolean>(false);
  const grabbedSliderRef = useRef<HTMLInputElement | null>(null);
  const wasPinchingRef = useRef<boolean>(false);
  const pinchClickConsumedRef = useRef<boolean>(false);
  const prevScreenRef = useRef<{ x: number; y: number } | null>(null);
  const palmResetStartRef = useRef<number>(0);
  const lastResetTriggerRef = useRef<number>(0);
  const rippleTimerRef = useRef<number | null>(null);

  // Dwell-to-click & quick-fist-click tracking refs
  const dwellTargetRef = useRef<HTMLElement | null>(null);
  const dwellStartRef = useRef<number>(0);
  const dwellFiredForRef = useRef<HTMLElement | null>(null);
  const lastClickTimeRef = useRef<number>(0);
  const fistHoldStartRef = useRef<number>(0);

  const refreshCameraList = useCallback(async () => {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== 'function') return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices
        .filter(d => d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId || `cam_${idx}`,
          label: d.label || `Camera ${idx + 1}`,
        }));
      setAvailableCameras(cams);
    } catch {
      // ignore enumeration errors
    }
  }, []);

  const emitMoveChat = useCallback((msgId: string, dx: number, dy: number) => {
    window.dispatchEvent(new CustomEvent('nexus-jarvis-move-chat', { detail: { msgId, dx, dy } }));
  }, []);

  const emitGrabChange = useCallback((msgId: string | null) => {
    window.dispatchEvent(new CustomEvent('nexus-jarvis-grab-change', { detail: msgId }));
  }, []);

  const clearGrabState = useCallback(() => {
    if (grabbedIdRef.current) {
      grabbedIdRef.current = null;
      emitGrabChange(null);
    }
    grabbedHudRef.current = false;
    grabbedSliderRef.current = null;
    pinchClickConsumedRef.current = false;
    prevScreenRef.current = null;
  }, [emitGrabChange]);

  const stopCameraPipeline = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
    setCursorPos(prev => ({ ...prev, visible: false }));
    setTargetLock(null);
    setDwellProgress(0);
    setGesture('OFFLINE');
    wasPinchingRef.current = false;
    dwellTargetRef.current = null;
    dwellFiredForRef.current = null;
    clearGrabState();
  }, [clearGrabState]);

  const stopPythonBridge = useCallback(() => {
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setPythonConnected(false);
    setCursorPos(prev => ({ ...prev, visible: false }));
    setTargetLock(null);
    setDwellProgress(0);
    wasPinchingRef.current = false;
    clearGrabState();
  }, [clearGrabState]);

  const triggerClickVisual = useCallback((x: number, y: number, label: string) => {
    try {
      navigator.vibrate?.(22);
    } catch {
      // ignore unsupported vibrate
    }
    setClickRipple({ id: Date.now(), x, y, label });
    if (rippleTimerRef.current) window.clearTimeout(rippleTimerRef.current);
    rippleTimerRef.current = window.setTimeout(() => {
      setClickRipple(null);
    }, 600);
  }, []);

  const performElementClick = useCallback(
    (el: HTMLElement, x: number, y: number, label: string) => {
      const now = performance.now();
      if (now - lastClickTimeRef.current < 260) return;
      lastClickTimeRef.current = now;
      triggerClickVisual(x, y, label);
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
        el.focus();
      }
      el.click();
    },
    [triggerClickVisual]
  );

  const resolveTargetAt = useCallback((x: number, y: number): {
    kind: 'hud' | 'slider' | 'chat' | 'click' | 'none';
    element: HTMLElement | null;
    msgId: string | null;
    box: TargetLockBox | null;
  } => {
    const hitEls = document.elementsFromPoint(x, y);
    const currentActionMode = actionModeRef.current;

    for (const rawNode of hitEls) {
      if (!(rawNode instanceof HTMLElement)) continue;
      if (rawNode.closest('[data-jarvis-cursor-overlay="true"]')) continue;

      const hudDragEl = rawNode.closest('[data-jarvis-hud-drag="true"]') as HTMLElement | null;
      if (hudDragEl) {
        const r = hudDragEl.getBoundingClientRect();
        return {
          kind: 'hud',
          element: hudDragEl,
          msgId: null,
          box: { left: r.left, top: r.top, width: r.width, height: r.height, label: 'DRAG HUD', kind: 'hud' },
        };
      }

      const interactiveEl = rawNode.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
      const chatCardEl = rawNode.closest('[data-jarvis-msg-id]') as HTMLElement | null;

      if (
        chatCardEl &&
        !rawNode.closest('[data-jarvis-hud-panel="true"]') &&
        (currentActionMode === 'move-chats' || Boolean(rawNode.closest('[data-jarvis-move-handle="true"]')))
      ) {
        const r = chatCardEl.getBoundingClientRect();
        const msgId = chatCardEl.dataset?.jarvisMsgId || null;
        if (msgId) {
          return {
            kind: 'chat',
            element: chatCardEl,
            msgId,
            box: { left: r.left, top: r.top, width: r.width, height: r.height, label: 'MOVE CHAT', kind: 'chat' },
          };
        }
      }

      if (interactiveEl) {
        if (interactiveEl instanceof HTMLInputElement && interactiveEl.type === 'range') {
          const r = interactiveEl.getBoundingClientRect();
          return {
            kind: 'slider',
            element: interactiveEl,
            msgId: null,
            box: {
              left: r.left,
              top: r.top,
              width: r.width,
              height: r.height,
              label: `SLIDE · ${getElementLabel(interactiveEl)}`,
              kind: 'slider',
            },
          };
        }

        const r = interactiveEl.getBoundingClientRect();
        return {
          kind: 'click',
          element: interactiveEl,
          msgId: null,
          box: {
            left: r.left,
            top: r.top,
            width: r.width,
            height: r.height,
            label: getElementLabel(interactiveEl),
            kind: 'click',
          },
        };
      }

      if (chatCardEl && currentActionMode !== 'control') {
        const r = chatCardEl.getBoundingClientRect();
        const msgId = chatCardEl.dataset?.jarvisMsgId || null;
        if (msgId) {
          return {
            kind: 'chat',
            element: chatCardEl,
            msgId,
            box: { left: r.left, top: r.top, width: r.width, height: r.height, label: 'MOVE CHAT', kind: 'chat' },
          };
        }
      }
    }

    return { kind: 'none', element: null, msgId: null, box: null };
  }, []);

  // Transparent hand-skeleton-only canvas overlay (native HD <video> renders underneath with zero frame copy!)
  const drawSkeletonOverlay = useCallback(
    (landmarks: LandmarkPoint[] | null, activeGesture: JarvisGestureState, mirroredCoords: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(2, Math.round(rect.width));
      const targetH = Math.max(2, Math.round(rect.height));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, targetW, targetH);

      if (!landmarks || landmarks.length < 21) {
        // If user manually triggered a movie action without hand, still show it at center
        const vfx = activeVfxRef.current;
        if (vfx) {
          const elapsed = performance.now() - vfx.startedAt;
          if (elapsed < vfx.durationMs) {
            drawMovieActionVfx(ctx, vfx.anchorX * targetW, vfx.anchorY * targetH, vfx.kind, elapsed / vfx.durationMs, performance.now());
          } else {
            activeVfxRef.current = null;
            setActiveMovieAction(null);
          }
        }
        return;
      }

      const mapX = (nx: number) => (mirroredCoords ? (1 - nx) * targetW : nx * targetW);
      const mapY = (ny: number) => ny * targetH;

      // Render active cinematic movie-action VFX right from the user's palm!
      const vfx = activeVfxRef.current;
      if (vfx) {
        const nowMs = performance.now();
        const elapsed = nowMs - vfx.startedAt;
        if (elapsed < vfx.durationMs) {
          const px = mapX(landmarks[9].x);
          const py = mapY(landmarks[9].y);
          drawMovieActionVfx(ctx, px, py, vfx.kind, elapsed / vfx.durationMs, nowMs);
        } else {
          activeVfxRef.current = null;
          setActiveMovieAction(null);
        }
      }

      const isAction =
        activeGesture === 'PINCH_GRAB' ||
        activeGesture === 'PINCH_CLICK' ||
        activeGesture === 'PINCH_SLIDER' ||
        activeGesture === 'THUMB_CLICK' ||
        activeGesture === 'DWELL_CLICK';

      const strokeColor = isAction
        ? '#f59e0b'
        : activeGesture === 'PALM_RESET'
          ? '#10b981'
          : '#22d3ee';

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(2.5, Math.min(4, targetW / 320));
      ctx.beginPath();
      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.moveTo(mapX(landmarks[a].x), mapY(landmarks[a].y));
        ctx.lineTo(mapX(landmarks[b].x), mapY(landmarks[b].y));
      }
      ctx.stroke();

      for (let i = 0; i < landmarks.length; i++) {
        const px = mapX(landmarks[i].x);
        const py = mapY(landmarks[i].y);
        ctx.beginPath();
        ctx.arc(px, py, i === 4 || i === 8 ? 6 : 3, 0, Math.PI * 2);
        ctx.fillStyle = i === 4 || i === 8 ? '#fbbf24' : '#f8fafc';
        ctx.fill();
      }

      const tipX = mapX(landmarks[8].x);
      const tipY = mapY(landmarks[8].y);
      ctx.beginPath();
      ctx.arc(tipX, tipY, 18, 0, Math.PI * 2);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    },
    []
  );

  const processHandObservation = useCallback(
    (
      landmarks: LandmarkPoint[] | null,
      mirroredCoords: boolean,
      incomingFps: number,
      overrideGesture?: JarvisGestureState,
      overrideNorm?: { x: number; y: number; pinch: boolean; pinchDist: number }
    ) => {
      setFps(Math.round(incomingFps));

      if (!landmarks && !overrideNorm) {
        setGesture('SCANNING');
        setCursorPos(prev => ({ ...prev, visible: false }));
        window.dispatchEvent(
          new CustomEvent('nexus-jarvis-cursor', {
            detail: { x: 0, y: 0, normX: 0.5, visible: false, gesture: 'SCANNING' },
          })
        );
        setTargetLock(null);
        setDwellProgress(0);
        palmResetStartRef.current = 0;
        fistHoldStartRef.current = 0;
        wasPinchingRef.current = false;
        dwellTargetRef.current = null;
        dwellFiredForRef.current = null;
        handStillSinceRef.current = 0;
        clearGrabState();
        return;
      }

      const now = performance.now();
      let normX = 0.5;
      let normY = 0.5;
      let isPinching = false;
      let ratio = 1;
      let isFistClick = false;
      let nextGesture: JarvisGestureState = 'HOVER';

      if (overrideNorm) {
        normX = overrideNorm.x;
        normY = overrideNorm.y;
        isPinching = overrideNorm.pinch;
        ratio = overrideNorm.pinchDist;
        nextGesture = overrideGesture || (isPinching ? 'PINCH_GRAB' : 'HOVER');
      } else if (landmarks && landmarks.length >= 21) {
        const wrist = landmarks[0];
        const midMcp = landmarks[9];
        const idx = landmarks[8];
        const thm = landmarks[4];
        const mid = landmarks[12];

        // Normalize pinch distance by hand palm size so easy pinch works near OR far!
        const ms = motionRef.current;
        const palmSize = Math.max(0.06, Math.hypot(wrist.x - midMcp.x, wrist.y - midMcp.y));
        const rawDist = Math.hypot(idx.x - thm.x, idx.y - thm.y);
        ratio = rawDist / palmSize;
        isPinching = ratio < ms.pinchThreshold;

        // Detect when user's hand stops moving -> launch random cinematic movie-action VFX!
        const handMove = Math.hypot(midMcp.x - lastHandAnchorRef.current.x, midMcp.y - lastHandAnchorRef.current.y);
        if (handMove > 0.018) {
          lastHandAnchorRef.current = { x: midMcp.x, y: midMcp.y };
          handStillSinceRef.current = now;
        } else if (ms.movieVfxEnabled) {
          if (handStillSinceRef.current === 0) {
            handStillSinceRef.current = now;
          } else if (
            now - handStillSinceRef.current >= ms.idleVfxSec * 1000 &&
            (!activeVfxRef.current || now - activeVfxRef.current.startedAt > activeVfxRef.current.durationMs + 300)
          ) {
            triggerRandomMovieAction(mirroredCoords ? 1 - midMcp.x : midMcp.x, midMcp.y);
          }
        }

        // Remap active center box to full screen so one hand easily reaches every edge
        const aimX = isPinching ? (idx.x + thm.x) * 0.5 : idx.x;
        const aimY = isPinching ? (idx.y + thm.y) * 0.5 : idx.y;
        normX = remapCenterRange(mirroredCoords ? 1 - aimX : aimX, ms.reachMargin);
        normY = remapCenterRange(aimY, ms.reachMargin);

        const extended = countExtendedFingers(landmarks);

        // Quick Closed Fist OR Thumb-Tap click (super easy alternative to pinching)
        const onlyThumbUp =
          extended === 1 &&
          Math.hypot(thm.x - landmarks[17].x, thm.y - landmarks[17].y) >
            Math.hypot(landmarks[3].x - landmarks[17].x, landmarks[3].y - landmarks[17].y) * 1.15;

        if (isPinching) {
          nextGesture = 'PINCH_GRAB';
          palmResetStartRef.current = 0;
          fistHoldStartRef.current = 0;
        } else if (extended === 0 || onlyThumbUp) {
          if (fistHoldStartRef.current === 0) fistHoldStartRef.current = now;
          if (now - fistHoldStartRef.current > 240) {
            isFistClick = true;
            nextGesture = 'THUMB_CLICK';
          }
          palmResetStartRef.current = 0;
        } else if (extended === 2 && idx.y < landmarks[6].y && mid.y < landmarks[10].y) {
          nextGesture = 'SCROLL';
          palmResetStartRef.current = 0;
          fistHoldStartRef.current = 0;
        } else if (extended === 5) {
          fistHoldStartRef.current = 0;
          if (palmResetStartRef.current === 0) palmResetStartRef.current = now;
          if (now - palmResetStartRef.current > 1100) {
            nextGesture = 'PALM_RESET';
            if (now - lastResetTriggerRef.current > 2000) {
              lastResetTriggerRef.current = now;
              onResetChats();
            }
          } else {
            nextGesture = 'OPEN_PALM';
          }
        } else {
          nextGesture = 'HOVER';
          palmResetStartRef.current = 0;
          fistHoldStartRef.current = 0;
        }
      }

      // Adaptive smoothing driven by live Hand Motion Settings
      const msLive = motionRef.current;
      const targetX = Math.max(0, Math.min(1, normX));
      const targetY = Math.max(0, Math.min(1, normY));
      const moveDelta = Math.hypot(targetX - smoothPosRef.current.x, targetY - smoothPosRef.current.y);
      const baseAlpha = moveDelta > 0.08 ? Math.min(0.92, msLive.smoothing + 0.24) : msLive.smoothing;
      const alpha = Math.max(0.12, Math.min(0.95, baseAlpha * msLive.sensitivity));
      smoothPosRef.current.x += alpha * (targetX - smoothPosRef.current.x);
      smoothPosRef.current.y += alpha * (targetY - smoothPosRef.current.y);

      const screenX = Math.max(2, Math.min(window.innerWidth - 2, smoothPosRef.current.x * window.innerWidth));
      const screenY = Math.max(2, Math.min(window.innerHeight - 2, smoothPosRef.current.y * window.innerHeight));

      setPinchRatio(ratio);
      setCursorPos({ x: screenX, y: screenY, visible: true });
      window.dispatchEvent(
        new CustomEvent('nexus-jarvis-cursor', {
          detail: {
            x: screenX,
            y: screenY,
            normX: smoothPosRef.current.x,
            visible: true,
            gesture: nextGesture,
            pinching: isPinching,
          },
        })
      );

      if (nextGesture === 'PALM_RESET' && overrideGesture === 'PALM_RESET') {
        if (now - lastResetTriggerRef.current > 2000) {
          lastResetTriggerRef.current = now;
          onResetChats();
        }
      }

      // Two-Finger Scroll over whichever scrollable container is under cursor
      if (nextGesture === 'SCROLL') {
        const deltaFromCenter = smoothPosRef.current.y - 0.5;
        if (Math.abs(deltaFromCenter) > 0.08) {
          const scrollTarget = findScrollableAt(screenX, screenY);
          const scrollPx = deltaFromCenter * 48;
          if (scrollTarget) {
            scrollTarget.scrollBy({ top: scrollPx, behavior: 'auto' });
          } else {
            window.scrollBy({ top: scrollPx, behavior: 'auto' });
          }
        }
      }

      const hoveredTarget = resolveTargetAt(screenX, screenY);
      setTargetLock(hoveredTarget.box);

      // 1. One-Hand Auto-Dwell Click (hold finger over any button for 0.7s -> automatic click!)
      if (
        dwellEnabledRef.current &&
        !isPinching &&
        !isFistClick &&
        hoveredTarget.kind === 'click' &&
        hoveredTarget.element &&
        nextGesture !== 'SCROLL'
      ) {
        if (dwellTargetRef.current !== hoveredTarget.element) {
          dwellTargetRef.current = hoveredTarget.element;
          dwellStartRef.current = now;
          dwellFiredForRef.current = null;
          setDwellProgress(0);
        } else if (dwellFiredForRef.current !== hoveredTarget.element) {
          const pct = Math.min(1, (now - dwellStartRef.current) / motionRef.current.dwellMs);
          setDwellProgress(pct);
          if (pct >= 1) {
            dwellFiredForRef.current = hoveredTarget.element;
            setDwellProgress(0);
            nextGesture = 'DWELL_CLICK';
            performElementClick(hoveredTarget.element, screenX, screenY, hoveredTarget.box?.label || 'OPEN');
          }
        }
      } else {
        dwellTargetRef.current = null;
        dwellFiredForRef.current = null;
        setDwellProgress(0);
      }

      // 2. Thumb-Up / Quick Fist Click
      if (isFistClick && hoveredTarget.kind === 'click' && hoveredTarget.element) {
        fistHoldStartRef.current = now + 900; // cooldown so one fist = one click
        performElementClick(hoveredTarget.element, screenX, screenY, hoveredTarget.box?.label || 'CLICK');
      }

      // 3. Easy Pinch Click / Drag
      const pinchJustStarted = isPinching && !wasPinchingRef.current;

      if (isPinching) {
        if (pinchJustStarted) {
          prevScreenRef.current = { x: screenX, y: screenY };
          if (hoveredTarget.kind === 'hud') {
            grabbedHudRef.current = true;
            nextGesture = 'PINCH_GRAB';
          } else if (hoveredTarget.kind === 'chat' && hoveredTarget.msgId) {
            grabbedIdRef.current = hoveredTarget.msgId;
            emitGrabChange(hoveredTarget.msgId);
            nextGesture = 'PINCH_GRAB';
          } else if (hoveredTarget.kind === 'slider' && hoveredTarget.element instanceof HTMLInputElement) {
            grabbedSliderRef.current = hoveredTarget.element;
            const r = hoveredTarget.element.getBoundingClientRect();
            setRangeValueReactSafe(hoveredTarget.element, (screenX - r.left) / Math.max(1, r.width));
            nextGesture = 'PINCH_SLIDER';
          } else if (hoveredTarget.kind === 'click' && hoveredTarget.element && !pinchClickConsumedRef.current) {
            pinchClickConsumedRef.current = true;
            nextGesture = 'PINCH_CLICK';
            performElementClick(hoveredTarget.element, screenX, screenY, hoveredTarget.box?.label || 'CLICK');
          }
        } else if (prevScreenRef.current) {
          const dx = screenX - prevScreenRef.current.x;
          const dy = screenY - prevScreenRef.current.y;
          if (grabbedHudRef.current) {
            nextGesture = 'PINCH_GRAB';
            setHudOffset(prev => ({
              x: Math.max(-240, Math.min(window.innerWidth - 320, prev.x + dx)),
              y: Math.max(-window.innerHeight + 220, Math.min(120, prev.y + dy)),
            }));
          } else if (grabbedIdRef.current) {
            nextGesture = 'PINCH_GRAB';
            if (Math.abs(dx) > 0.3 || Math.abs(dy) > 0.3) {
              emitMoveChat(grabbedIdRef.current, dx, dy);
            }
          } else if (grabbedSliderRef.current) {
            nextGesture = 'PINCH_SLIDER';
            const r = grabbedSliderRef.current.getBoundingClientRect();
            setRangeValueReactSafe(grabbedSliderRef.current, (screenX - r.left) / Math.max(1, r.width));
          } else if (pinchClickConsumedRef.current) {
            nextGesture = 'PINCH_CLICK';
          }
          prevScreenRef.current = { x: screenX, y: screenY };
        }
      } else {
        clearGrabState();
      }

      wasPinchingRef.current = isPinching;
      gestureRef.current = nextGesture;
      setGesture(nextGesture);
    },
    [clearGrabState, emitGrabChange, emitMoveChat, onResetChats, performElementClick, resolveTargetAt, triggerRandomMovieAction]
  );

  const startBrowserCamera = useCallback(
    async (overrideDeviceId?: string, overrideFacing?: 'user' | 'environment') => {
      stopPythonBridge();
      stopCameraPipeline();
      setErrorMsg(null);
      setIsStartingCamera(true);
      setStatusMsg('Opening HD camera...');

      const targetDevId = overrideDeviceId ?? selectedCameraId;
      const targetFacing = overrideFacing ?? facingMode;

      try {
        const { stream, label, resolution } = await acquireCameraWithFallback(targetDevId, targetFacing);
        streamRef.current = stream;
        setCameraResolution(resolution);
        void refreshCameraList();

        const videoEl = videoRef.current;
        if (!videoEl) {
          throw new Error('Video element unavailable. Keep NeXuLa Camera open and retry.');
        }

        videoEl.srcObject = stream;
        await videoEl.play().catch(() => {});

        if (videoEl.readyState < 2 || videoEl.videoWidth === 0) {
          await new Promise<void>(resolve => {
            const timer = window.setTimeout(resolve, 1600);
            const onReady = () => {
              window.clearTimeout(timer);
              videoEl.removeEventListener('loadeddata', onReady);
              videoEl.removeEventListener('canplay', onReady);
              resolve();
            };
            videoEl.addEventListener('loadeddata', onReady);
            videoEl.addEventListener('canplay', onReady);
          });
        }

        setIsCameraActive(true);
        setIsStartingCamera(false);
        setGesture('SCANNING');
        setStatusMsg(
          landmarkerRef.current
            ? `${resolution} Live · ${label.slice(0, 18)}`
            : `${resolution} Live · Loading hand AI...`
        );

        let lastTick = performance.now();
        let lastDetectTs = 0;

        const detectLoop = () => {
          const vEl = videoRef.current;
          if (!vEl || !streamRef.current) return;

          const now = performance.now();
          if (vEl.readyState >= 2 && vEl.videoWidth > 0 && vEl.videoHeight > 0) {
            const dt = Math.max(1, now - lastTick);
            lastTick = now;

            const lm = landmarkerRef.current;
            const isMirrored = mirrorFeedRef.current;
            let firstHand: LandmarkPoint[] | null = null;

            if (lm) {
              try {
                const monoTs = Math.max(lastDetectTs + 1, Math.floor(now));
                lastDetectTs = monoTs;
                const results = lm.detectForVideo(vEl, monoTs);
                firstHand = results.landmarks?.[0] || null;
                processHandObservation(firstHand, isMirrored, 1000 / dt);
              } catch {
                // ignore transient frame errors
              }
            } else {
              setFps(Math.round(1000 / dt));
            }

            const drawState: JarvisGestureState = firstHand ? gestureRef.current : 'SCANNING';
            drawSkeletonOverlay(firstHand, drawState, isMirrored);
          }

          rafRef.current = requestAnimationFrame(detectLoop);
        };

        rafRef.current = requestAnimationFrame(detectLoop);

        if (!landmarkerRef.current && streamRef.current) {
          try {
            const vision = await FilesetResolver.forVisionTasks('/mediapipe-wasm');
            const modelUrls = ['/api/hand-landmarker-model', HAND_MODEL_URL];
            let created: HandLandmarker | null = null;

            for (const modelUrl of modelUrls) {
              if (created) break;
              for (const delegate of ['GPU', 'CPU'] as const) {
                try {
                  created = await HandLandmarker.createFromOptions(vision, {
                    baseOptions: { modelAssetPath: modelUrl, delegate },
                    runningMode: 'VIDEO',
                    numHands: 1,
                  });
                  break;
                } catch {
                  // try fallback
                }
              }
            }

            if (!created) {
              throw new Error('Could not initialize hand tracking model.');
            }
            landmarkerRef.current = created;
            if (streamRef.current) {
              setStatusMsg(`${resolution} HD · Hand Control Ready`);
            }
          } catch (modelErr: any) {
            if (streamRef.current) {
              setErrorMsg(
                modelErr?.message || 'Camera is live, but hand tracking model failed to load.'
              );
              setStatusMsg(`${resolution} HD (Hand AI error)`);
            }
          }
        }
      } catch (err: any) {
        setIsStartingCamera(false);
        stopCameraPipeline();
        setErrorMsg(
          err?.message ||
            'Could not access camera. Try Python OpenCV or Drag Cards mode.'
        );
        setStatusMsg('Camera standby');
      }
    },
    [
      drawSkeletonOverlay,
      facingMode,
      processHandObservation,
      refreshCameraList,
      selectedCameraId,
      stopCameraPipeline,
      stopPythonBridge,
    ]
  );

  const connectPythonBridge = useCallback(() => {
    stopCameraPipeline();
    stopPythonBridge();
    setErrorMsg(null);

    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${wsProto}//${window.location.host}/api/jarvis-ws?role=web&channel=${encodeURIComponent(pythonChannel || 'default')}`;
    setStatusMsg('Listening for Python OpenCV...');

    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      setPythonConnected(true);
      setGesture('SCANNING');
      setStatusMsg(`OpenCV Relay Active (${pythonChannel || 'default'})`);
    };

    ws.onmessage = evt => {
      try {
        const msg = JSON.parse(String(evt.data || '{}'));
        if (msg.type === 'hand_frame') {
          if (msg.gesture === 'NONE') {
            processHandObservation(null, false, Number(msg.fps || 30));
            drawSkeletonOverlay(null, 'SCANNING', false);
          } else {
            const lms = Array.isArray(msg.landmarks) ? (msg.landmarks as LandmarkPoint[]) : null;
            const incGesture = (msg.gesture as JarvisGestureState) || 'HOVER';
            processHandObservation(lms, false, Number(msg.fps || 30), incGesture, {
              x: Number(msg.x ?? 0.5),
              y: Number(msg.y ?? 0.5),
              pinch: Boolean(msg.pinch),
              pinchDist: Number(msg.pinchDist ?? 1),
            });
            drawSkeletonOverlay(lms, incGesture, false);
          }
        }
      } catch {
        // ignore malformed packets
      }
    };

    ws.onerror = () => {
      setErrorMsg('WebSocket relay error — check server connection.');
    };

    ws.onclose = () => {
      setPythonConnected(false);
    };
  }, [drawSkeletonOverlay, processHandObservation, pythonChannel, stopCameraPipeline, stopPythonBridge]);

  // Auto-open fullscreen camera immediately when user clicks "NeXuLa Hand"
  useEffect(() => {
    if (isOpen) {
      void refreshCameraList();
      if (mode === 'browser-cv' && !autoStartAttemptedRef.current && !isCameraActive && !isStartingCamera) {
        autoStartAttemptedRef.current = true;
        void startBrowserCamera();
      }
    } else {
      autoStartAttemptedRef.current = false;
      stopCameraPipeline();
      stopPythonBridge();
    }
    return () => {
      if (rippleTimerRef.current) window.clearTimeout(rippleTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    return () => {
      stopCameraPipeline();
      stopPythonBridge();
    };
  }, [stopCameraPipeline, stopPythonBridge]);

  if (!isOpen) return null;

  const pythonRunCmd = `pip install opencv-python mediapipe websockets && python nexus_nexula_opencv.py --url ${
    window.location.protocol === 'https:' ? 'wss' : 'ws'
  }://${window.location.host}/api/jarvis-ws --channel ${pythonChannel || 'default'}`;

  const windowsRunCmd = `pip install opencv-python mediapipe pyautogui && python nexus_nexula_windows.py`;

  const isActionActive =
    gesture === 'PINCH_GRAB' ||
    gesture === 'PINCH_CLICK' ||
    gesture === 'PINCH_SLIDER' ||
    gesture === 'THUMB_CLICK' ||
    gesture === 'DWELL_CLICK';

  const handleFeatureLaunch = (tab: WorkspaceTabId, studioSubTab?: StudioSubTabId) => {
    onNavigateTab(tab, studioSubTab);
    // Drop into compact mini-HUD so user immediately sees the chosen NeXuS feature while keeping hand cursor active
    if (isFullscreenCam) {
      setIsFullscreenCam(false);
    }
  };

  const featureButtons: Array<{
    id: string;
    label: string;
    icon: React.ReactNode;
    active: boolean;
    onClick: () => void;
    tone: string;
  }> = [
    {
      id: 'ailab',
      label: 'Omni Lab',
      icon: <Sparkles className="w-5 h-5 text-cyan-300" />,
      active: activeTab === 'ailab',
      onClick: () => handleFeatureLaunch('ailab'),
      tone: 'bg-indigo-600/70 border-indigo-300',
    },
    {
      id: 'live',
      label: 'Talk Live',
      icon: <AudioLines className="w-5 h-5 text-cyan-200" />,
      active: activeTab === 'live',
      onClick: () => handleFeatureLaunch('live'),
      tone: 'bg-cyan-600/70 border-cyan-300',
    },
    {
      id: 'voice',
      label: 'Voice Gen',
      icon: <Mic className="w-5 h-5 text-purple-200" />,
      active: false,
      onClick: () => handleFeatureLaunch('studio', 'voice'),
      tone: 'bg-purple-600/70 border-purple-300',
    },
    {
      id: 'video',
      label: 'Media',
      icon: <Clapperboard className="w-5 h-5 text-purple-200" />,
      active: activeTab === 'studio',
      onClick: () => handleFeatureLaunch('studio', 'video'),
      tone: 'bg-purple-600/70 border-purple-300',
    },
    {
      id: 'music',
      label: 'Music',
      icon: <Music className="w-5 h-5 text-fuchsia-200" />,
      active: false,
      onClick: () => handleFeatureLaunch('studio', 'music'),
      tone: 'bg-fuchsia-600/70 border-fuchsia-300',
    },
    {
      id: 'explore',
      label: 'Maps/AI',
      icon: <Compass className="w-5 h-5 text-teal-200" />,
      active: activeTab === 'explore',
      onClick: () => handleFeatureLaunch('explore'),
      tone: 'bg-teal-600/70 border-teal-300',
    },
    {
      id: 'asi',
      label: 'ASI Chat',
      icon: <BrainCircuit className="w-5 h-5 text-fuchsia-200" />,
      active: activeTab === 'asi',
      onClick: () => handleFeatureLaunch('asi'),
      tone: 'bg-violet-600/70 border-violet-300',
    },
    {
      id: 'games',
      label: 'Games',
      icon: <Gamepad2 className="w-5 h-5 text-amber-200" />,
      active: activeTab === 'games',
      onClick: () => handleFeatureLaunch('games'),
      tone: 'bg-amber-600/75 border-amber-300',
    },
    {
      id: 'build',
      label: 'Build',
      icon: <Hammer className="w-5 h-5 text-cyan-200" />,
      active: activeTab === 'build',
      onClick: () => handleFeatureLaunch('build'),
      tone: 'bg-cyan-600/70 border-cyan-300',
    },
    {
      id: 'dev',
      label: 'Dev/APK',
      icon: <Terminal className="w-5 h-5 text-emerald-200" />,
      active: activeTab === 'dev',
      onClick: () => handleFeatureLaunch('dev'),
      tone: 'bg-emerald-600/70 border-emerald-300',
    },
    {
      id: 'security',
      label: 'Security',
      icon: <Shield className="w-5 h-5 text-emerald-200" />,
      active: activeTab === 'security',
      onClick: () => handleFeatureLaunch('security'),
      tone: 'bg-indigo-600/70 border-indigo-300',
    },
    {
      id: 'helper',
      label: 'Helper',
      icon: <Bot className="w-5 h-5 text-cyan-200" />,
      active: false,
      onClick: () => {
        onOpenHelper();
        if (isFullscreenCam) setIsFullscreenCam(false);
      },
      tone: 'bg-cyan-600/70 border-cyan-300',
    },
    {
      id: 'theme',
      label: themeMode === 'dark' ? 'Light' : 'Dark',
      icon: themeMode === 'dark' ? <Sun className="w-5 h-5 text-amber-300" /> : <Moon className="w-5 h-5 text-indigo-300" />,
      active: false,
      onClick: onToggleTheme,
      tone: 'bg-amber-600/70 border-amber-300',
    },
    {
      id: 'reset',
      label: 'Reset Chats',
      icon: <RotateCcw className="w-5 h-5 text-cyan-200" />,
      active: false,
      onClick: onResetChats,
      tone: 'bg-cyan-600/70 border-cyan-300',
    },
  ];

  // Dwell ring circumference
  const ringR = 24;
  const ringCirc = 2 * Math.PI * ringR;
  const ringDashOffset = ringCirc * (1 - dwellProgress);

  return (
    <>
      {/* Global Fullscreen Arc-Reactor Hand Cursor, Target-Lock, Dwell Ring & Click Ripple Overlay */}
      <div
        data-jarvis-cursor-overlay="true"
        className="fixed inset-0 pointer-events-none z-[95] overflow-hidden"
        aria-hidden="true"
      >
        {cursorPos.visible && targetLock && (
          <div
            style={{
              left: targetLock.left - 4,
              top: targetLock.top - 4,
              width: targetLock.width + 8,
              height: targetLock.height + 8,
            }}
            className={`fixed rounded-2xl border-2 transition-all duration-75 ${
              isActionActive
                ? 'border-amber-400 bg-amber-400/15 shadow-[0_0_28px_rgba(245,158,11,0.5)]'
                : targetLock.kind === 'chat'
                  ? 'border-cyan-400 bg-cyan-400/10 shadow-[0_0_20px_rgba(34,211,238,0.35)]'
                  : 'border-emerald-400 bg-emerald-400/12 shadow-[0_0_22px_rgba(16,185,129,0.4)]'
            }`}
          />
        )}

        {clickRipple && (
          <div
            key={clickRipple.id}
            style={{
              transform: `translate3d(${clickRipple.x - 32}px, ${clickRipple.y - 32}px, 0)`,
            }}
            className="w-16 h-16 relative"
          >
            <div className="absolute inset-0 rounded-full border-[3px] border-amber-300 animate-ping" />
            <div className="absolute left-[72px] top-4 px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-extrabold whitespace-nowrap shadow-xl">
              CLICKED · {clickRipple.label}
            </div>
          </div>
        )}

        {cursorPos.visible && (
          <div
            style={{
              transform: `translate3d(${cursorPos.x - 28}px, ${cursorPos.y - 28}px, 0)`,
            }}
            className="w-14 h-14 relative"
          >
            {/* Circular Auto-Dwell Progress Ring */}
            {dwellProgress > 0 && (
              <svg className="w-14 h-14 -rotate-90 absolute inset-0" viewBox="0 0 56 56">
                <circle cx="28" cy="28" r={ringR} stroke="rgba(16,185,129,0.28)" strokeWidth="4" fill="none" />
                <circle
                  cx="28"
                  cy="28"
                  r={ringR}
                  stroke="#34d399"
                  strokeWidth="4"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringDashOffset}
                />
              </svg>
            )}

            <div
              className={`absolute inset-1.5 rounded-full border-2 ${
                isActionActive
                  ? 'border-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.9)] scale-90'
                  : gesture === 'PALM_RESET'
                    ? 'border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.9)] scale-110'
                    : 'border-cyan-400 shadow-[0_0_18px_rgba(34,211,238,0.8)]'
              } transition-transform duration-75`}
            />
            <div
              className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full ${
                isActionActive ? 'bg-amber-400' : 'bg-cyan-300'
              }`}
            />
            <div
              className={`absolute left-16 top-3 px-2 py-0.5 rounded-md bg-slate-950/90 border text-[10px] font-mono font-bold whitespace-nowrap shadow-lg ${
                isActionActive
                  ? 'border-amber-400/70 text-amber-300'
                  : targetLock
                    ? 'border-emerald-400/70 text-emerald-300'
                    : 'border-cyan-400/60 text-cyan-300'
              }`}
            >
              {dwellProgress > 0
                ? `HOLD CLICK · ${Math.round(dwellProgress * 100)}%`
                : targetLock
                  ? `${targetLock.label}`
                  : gesture}
            </div>
          </div>
        )}
      </div>

      {/* Main Camera & Controls Container: FULLSCREEN by default, or compact floating mini-HUD */}
      <div
        data-jarvis-hud-panel="true"
        style={
          isFullscreenCam
            ? undefined
            : { transform: `translate3d(${hudOffset.x}px, ${hudOffset.y}px, 0)` }
        }
        className={
          isFullscreenCam
            ? 'fixed inset-0 z-[75] w-screen h-[100dvh] bg-slate-950 text-white overflow-hidden flex flex-col'
            : 'fixed bottom-4 left-3 sm:left-5 z-[75] w-[min(320px,calc(100vw-1.5rem))] rounded-2xl bg-slate-950/92 border border-cyan-500/50 text-white shadow-2xl overflow-hidden backdrop-blur-md'
        }
      >
        {/* LIVE NATIVE HD CAMERA LAYER (Zero frame downscaling, zero dark muddy tint!) */}
        <div
          className={
            isFullscreenCam
              ? 'absolute inset-0 bg-slate-950 overflow-hidden'
              : 'relative w-full aspect-[16/10] bg-slate-950 overflow-hidden'
          }
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`absolute inset-0 w-full h-full object-cover transition-transform ${
              mirrorFeed ? '-scale-x-100' : ''
            } ${isCameraActive ? 'opacity-100' : 'opacity-0'}`}
          />
          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full pointer-events-none"
          />

          {/* Standby background when camera is off */}
          {!isCameraActive && mode !== 'manual' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-slate-900 via-[#060c1a] to-slate-950 gap-4">
              <div className="w-16 h-16 rounded-3xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shadow-xl shadow-cyan-950/50">
                <Camera className="w-8 h-8" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <h2 className="text-lg font-extrabold text-white">NeXuLa Easy Hand Control</h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Use one hand to control NeXuS, play Games, or download the Windows script to control your entire PC desktop.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 max-w-md w-full text-[11px]">
                <div className="p-2.5 rounded-xl bg-white/8 border border-white/15">
                  <div className="font-extrabold text-cyan-300">1. Point</div>
                  <div className="text-slate-300 mt-0.5">Move cursor</div>
                </div>
                <div className="p-2.5 rounded-xl bg-white/8 border border-white/15">
                  <div className="font-extrabold text-emerald-300">2. Hold / Pinch</div>
                  <div className="text-slate-300 mt-0.5">Easy click</div>
                </div>
                <div className="p-2.5 rounded-xl bg-white/8 border border-white/15">
                  <div className="font-extrabold text-amber-300">3. 2 Fingers</div>
                  <div className="text-slate-300 mt-0.5">Scroll page</div>
                </div>
              </div>
              {errorMsg && (
                <div className="max-w-sm px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-500/50 text-xs text-rose-100 flex items-center gap-2 text-left">
                  <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
              {mode === 'browser-cv' ? (
                <button
                  type="button"
                  disabled={isStartingCamera}
                  onClick={() => void startBrowserCamera()}
                  className="min-h-[48px] px-6 rounded-2xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:brightness-110 text-white text-sm font-extrabold flex items-center gap-2 shadow-xl shadow-cyan-500/30 cursor-pointer disabled:opacity-60"
                >
                  <Camera className="w-5 h-5" />
                  <span>{isStartingCamera ? 'Starting HD Camera...' : 'Start HD Camera'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={pythonConnected ? stopPythonBridge : connectPythonBridge}
                  className="min-h-[48px] px-6 rounded-2xl bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-bold cursor-pointer"
                >
                  {pythonConnected ? 'Connected to OpenCV' : 'Connect Python OpenCV'}
                </button>
              )}
            </div>
          )}

          {/* Subtle top & bottom gradients ONLY along edges so center camera stays 100% crisp & bright */}
          {isFullscreenCam && isCameraActive && (
            <>
              <div className="pointer-events-none absolute top-0 inset-x-0 h-24 bg-gradient-to-b from-black/65 to-transparent" />
              <div className="pointer-events-none absolute bottom-0 inset-x-0 h-44 bg-gradient-to-t from-black/75 to-transparent" />
            </>
          )}
        </div>

        {/* TOP BAR INSIDE CAMERA (Touch & Hand Friendly) */}
        <div
          data-jarvis-hud-drag={!isFullscreenCam ? 'true' : undefined}
          className={`relative z-20 flex flex-wrap items-center justify-between gap-2 ${
            isFullscreenCam ? 'p-3 sm:p-4' : 'px-2.5 py-2 bg-slate-950/90 border-b border-cyan-500/30'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 px-3 py-1.5 rounded-2xl bg-black/50 backdrop-blur-md border border-white/15">
            <Cpu className="w-4 h-4 text-cyan-300 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-white truncate">
                {isFullscreenCam ? 'NeXuLa Camera' : 'NeXuLa Mini'} · {cameraResolution}
              </div>
              <div className="text-[10px] font-mono text-cyan-300 tabular-nums truncate">
                {fps} FPS · {gesture} {movedCount > 0 ? `· ${movedCount} moved` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {/* One-Hand Easy Auto-Dwell Click Toggle */}
            <button
              type="button"
              onClick={() => setDwellEnabled(v => !v)}
              title="Auto-click by simply pointing at a button for 0.7s"
              className={`min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 backdrop-blur-md border cursor-pointer transition-colors ${
                dwellEnabled
                  ? 'bg-emerald-500/80 border-emerald-200 text-slate-950'
                  : 'bg-black/50 border-white/20 text-slate-200'
              }`}
            >
              <Target className="w-4 h-4" />
              <span className={isFullscreenCam ? 'inline' : 'hidden'}>
                {dwellEnabled ? 'Easy Click ON' : 'Easy Click OFF'}
              </span>
            </button>

            {mode === 'browser-cv' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
                    setFacingMode(nextFacing);
                    setMirrorFeed(nextFacing === 'user');
                    setSelectedCameraId('auto');
                    if (isCameraActive) void startBrowserCamera('auto', nextFacing);
                  }}
                  title="Flip Front / Rear Camera"
                  className="min-h-[40px] px-3 rounded-xl bg-black/50 hover:bg-black/70 border border-white/20 backdrop-blur-md text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4 text-cyan-300" />
                  {isFullscreenCam && <span>{facingMode === 'user' ? 'Front' : 'Back'}</span>}
                </button>

                <button
                  type="button"
                  onClick={() => setMirrorFeed(m => !m)}
                  title="Mirror Camera"
                  className={`min-h-[40px] w-10 rounded-xl border backdrop-blur-md flex items-center justify-center cursor-pointer ${
                    mirrorFeed
                      ? 'bg-cyan-500/60 border-cyan-200 text-white'
                      : 'bg-black/50 border-white/20 text-slate-300'
                  }`}
                >
                  <FlipHorizontal2 className="w-4 h-4" />
                </button>
              </>
            )}

            {isFullscreenCam && (
              <button
                type="button"
                onClick={() => setShowControlsSheet(v => !v)}
                title="Mode & OpenCV Settings"
                className={`min-h-[40px] px-3 rounded-xl border backdrop-blur-md text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  showControlsSheet
                    ? 'bg-cyan-500/80 border-cyan-200 text-slate-950'
                    : 'bg-black/50 border-white/20 text-white'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span className="hidden sm:inline">Mode</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsFullscreenCam(v => !v)}
              title={isFullscreenCam ? 'Minimize to corner & view app' : 'Expand camera fullscreen'}
              className="min-h-[40px] px-3 rounded-xl bg-black/50 hover:bg-black/70 border border-white/20 backdrop-blur-md text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {isFullscreenCam ? (
                <>
                  <Minimize2 className="w-4 h-4 text-cyan-300" />
                  <span className="hidden sm:inline">Mini</span>
                </>
              ) : (
                <Maximize2 className="w-4 h-4 text-cyan-300" />
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              title="Close NeXuLa Camera"
              className="min-h-[40px] w-10 rounded-xl bg-rose-600/85 hover:bg-rose-500 border border-rose-300/60 backdrop-blur-md text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Optional Mode / Camera Selector Sheet INSIDE Fullscreen Camera */}
        {isFullscreenCam && showControlsSheet && (
          <div className="relative z-20 mx-3 sm:mx-4 p-3 rounded-2xl bg-black/75 backdrop-blur-xl border border-white/20 max-w-md space-y-2.5 shadow-2xl">
            <div className="text-[11px] font-bold text-cyan-200 flex items-center justify-between">
              <span>Tracking &amp; Gesture Controls</span>
              <span className="text-slate-300 font-normal">Pinch: {pinchRatio.toFixed(2)}</span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(['smart', 'control', 'move-chats'] as JarvisActionMode[]).map(m => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setActionMode(m)}
                  className={`min-h-[38px] rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border cursor-pointer ${
                    actionMode === m
                      ? 'bg-emerald-500 text-slate-950 border-emerald-200'
                      : 'bg-white/10 text-white border-white/15'
                  }`}
                >
                  {m === 'smart' ? <Sparkles className="w-3.5 h-3.5" /> : m === 'control' ? <MousePointerClick className="w-3.5 h-3.5" /> : <Move className="w-3.5 h-3.5" />}
                  <span>{m === 'smart' ? 'Smart' : m === 'control' ? 'Click' : 'Move'}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(['browser-cv', 'python-opencv', 'manual'] as JarvisTrackingMode[]).map(m => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    if (m !== 'browser-cv') stopCameraPipeline();
                    if (m !== 'python-opencv') stopPythonBridge();
                  }}
                  className={`min-h-[36px] rounded-xl text-[11px] font-bold border cursor-pointer ${
                    mode === m
                      ? 'bg-cyan-500 text-slate-950 border-cyan-200'
                      : 'bg-white/10 text-slate-200 border-white/15'
                  }`}
                >
                  {m === 'browser-cv' ? 'HD Camera' : m === 'python-opencv' ? 'Python CV' : 'Drag Only'}
                </button>
              ))}
            </div>

            {/* Live Hand Motion Settings (Verified & Persisted) */}
            <div className="pt-2 border-t border-white/15 space-y-2 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-cyan-200">Hand Motion Tuning</span>
                <button
                  type="button"
                  onClick={() => {
                    setMotionSettings(DEFAULT_MOTION_SETTINGS);
                    try { localStorage.setItem(MOTION_SETTINGS_KEY, JSON.stringify(DEFAULT_MOTION_SETTINGS)); } catch {}
                  }}
                  className="text-[10px] text-slate-300 underline cursor-pointer"
                >
                  Reset
                </button>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                <label className="space-y-0.5">
                  <div className="flex justify-between"><span>Speed</span><span className="font-mono">{motionSettings.sensitivity.toFixed(1)}x</span></div>
                  <input type="range" min={0.5} max={2.0} step={0.1} value={motionSettings.sensitivity} onChange={e => updateMotionSetting('sensitivity', Number(e.target.value))} className="w-full accent-cyan-400" />
                </label>
                <label className="space-y-0.5">
                  <div className="flex justify-between"><span>Smooth</span><span className="font-mono">{Math.round(motionSettings.smoothing * 100)}%</span></div>
                  <input type="range" min={0.15} max={0.85} step={0.05} value={motionSettings.smoothing} onChange={e => updateMotionSetting('smoothing', Number(e.target.value))} className="w-full accent-cyan-400" />
                </label>
                <label className="space-y-0.5">
                  <div className="flex justify-between"><span>Pinch Easy</span><span className="font-mono">{motionSettings.pinchThreshold.toFixed(2)}</span></div>
                  <input type="range" min={0.25} max={0.65} step={0.01} value={motionSettings.pinchThreshold} onChange={e => updateMotionSetting('pinchThreshold', Number(e.target.value))} className="w-full accent-amber-400" />
                </label>
                <label className="space-y-0.5">
                  <div className="flex justify-between"><span>Hold Click</span><span className="font-mono">{motionSettings.dwellMs}ms</span></div>
                  <input type="range" min={350} max={1500} step={50} value={motionSettings.dwellMs} onChange={e => updateMotionSetting('dwellMs', Number(e.target.value))} className="w-full accent-emerald-400" />
                </label>
              </div>
              <label className="block space-y-0.5">
                <div className="flex justify-between"><span>Screen Reach Margin</span><span className="font-mono">{Math.round(motionSettings.reachMargin * 100)}%</span></div>
                <input type="range" min={0.05} max={0.28} step={0.01} value={motionSettings.reachMargin} onChange={e => updateMotionSetting('reachMargin', Number(e.target.value))} className="w-full accent-cyan-400" />
              </label>

              {/* Idle Hand Movie-Action VFX Controls */}
              <div className="pt-1.5 border-t border-white/10 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 font-bold text-amber-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={motionSettings.movieVfxEnabled}
                      onChange={e => updateMotionSetting('movieVfxEnabled', e.target.checked)}
                      className="accent-amber-400"
                    />
                    <span>Idle Movie-Action VFX</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => triggerRandomMovieAction(0.5, 0.45)}
                    className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-500 to-fuchsia-500 text-slate-950 font-extrabold text-[10px] cursor-pointer"
                  >
                    Trigger Now
                  </button>
                </div>
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-slate-300">
                    <span>Wait before action{activeMovieAction ? ` · ${activeMovieAction}` : ''}</span>
                    <span className="font-mono">{motionSettings.idleVfxSec.toFixed(1)}s</span>
                  </div>
                  <input type="range" min={1.2} max={5.0} step={0.2} value={motionSettings.idleVfxSec} onChange={e => updateMotionSetting('idleVfxSec', Number(e.target.value))} className="w-full accent-amber-400" />
                </label>
              </div>
            </div>

            {availableCameras.length > 1 && mode === 'browser-cv' && (
              <select
                value={selectedCameraId}
                onChange={e => {
                  const nextId = e.target.value;
                  setSelectedCameraId(nextId);
                  if (isCameraActive) void startBrowserCamera(nextId, facingMode);
                }}
                className="w-full min-h-[38px] rounded-xl bg-slate-900 border border-white/20 px-3 text-xs text-white"
              >
                <option value="auto">Auto Camera ({facingMode === 'user' ? 'Front' : 'Rear'})</option>
                {availableCameras.map(cam => (
                  <option key={cam.deviceId} value={cam.deviceId}>
                    {cam.label}
                  </option>
                ))}
              </select>
            )}

            {mode === 'python-opencv' && (
              <div className="space-y-1.5 text-[11px]">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={pythonChannel}
                    onChange={e => setPythonChannel(e.target.value)}
                    placeholder="Channel ID"
                    className="flex-1 min-h-[36px] rounded-xl bg-slate-900 border border-white/20 px-2.5 text-xs font-mono text-cyan-200"
                  />
                  <button
                    type="button"
                    onClick={pythonConnected ? stopPythonBridge : connectPythonBridge}
                    className="min-h-[36px] px-3 rounded-xl bg-cyan-500 text-slate-950 font-bold cursor-pointer"
                  >
                    {pythonConnected ? 'Stop' : 'Listen'}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href="/nexus_nexula_opencv.py"
                    download="nexus_nexula_opencv.py"
                    className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 text-cyan-200 font-bold flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" /> .py Script
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(pythonRunCmd).catch(() => {});
                      setCopiedCmd(true);
                      window.setTimeout(() => setCopiedCmd(false), 1500);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-white/10 text-white font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedCmd ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCmd ? 'Copied' : 'Copy Cmd'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Whole Windows PC System Control */}
            <div className="pt-2 border-t border-white/15 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-amber-300">
                <Monitor className="w-3.5 h-3.5" />
                <span>Control Whole Windows PC</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-snug">
                Web browsers cannot move the Windows OS cursor outside this tab. Download the helper script to control your entire Windows desktop (cursor, clicks, drag, right-click, scroll).
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="/nexus_nexula_windows.py"
                  download="nexus_nexula_windows.py"
                  className="min-h-[34px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Windows Script (.py)</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(windowsRunCmd).catch(() => {});
                    setCopiedWinCmd(true);
                    window.setTimeout(() => setCopiedWinCmd(false), 1500);
                  }}
                  className="min-h-[34px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedWinCmd ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedWinCmd ? 'Copied!' : 'Copy Run Command'}</span>
                </button>
              </div>
              <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-white/10 text-[10px] font-mono text-cyan-200 overflow-x-auto whitespace-nowrap">
                {windowsRunCmd}
              </div>
            </div>
          </div>
        )}

        {/* Spacer pushing NeXuS Feature Buttons to bottom inside Fullscreen Camera */}
        {isFullscreenCam && <div className="flex-1 pointer-events-none" />}

        {/* BOTTOM DOCK INSIDE FULLSCREEN CAMERA — Big Easy-to-Touch / Easy-to-Hand-Click NeXuS Feature Buttons */}
        {isFullscreenCam ? (
          <div className="relative z-20 p-3 sm:p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-white/90 font-semibold">
              <div className="px-2.5 py-1 rounded-xl bg-black/50 backdrop-blur-md border border-white/15 truncate">
                {statusMsg}
              </div>
              <div className="hidden sm:flex items-center gap-3 px-3 py-1 rounded-xl bg-black/50 backdrop-blur-md border border-white/15 text-[11px]">
                <span><strong className="text-cyan-300">Point:</strong> Aim</span>
                <span><strong className="text-emerald-300">Hold 0.7s / Fist / Pinch:</strong> Click</span>
                <span><strong className="text-amber-300">2 Fingers:</strong> Scroll</span>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2 sm:gap-2.5">
              {featureButtons.map(btn => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={btn.onClick}
                  className={`min-h-[56px] sm:min-h-[64px] px-2 py-2 rounded-2xl border backdrop-blur-md flex flex-col items-center justify-center gap-1 text-xs font-extrabold text-white transition-all cursor-pointer active:scale-95 shadow-lg ${
                    btn.active
                      ? `${btn.tone} shadow-cyan-500/25`
                      : 'bg-black/48 hover:bg-black/68 border-white/20'
                  }`}
                >
                  {btn.icon}
                  <span className="truncate max-w-full">{btn.label}</span>
                </button>
              ))}
            </div>

            {mode === 'browser-cv' && isCameraActive && (
              <div className="flex items-center justify-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={stopCameraPipeline}
                  className="min-h-[42px] px-5 rounded-2xl bg-rose-600/85 hover:bg-rose-500 border border-rose-300/60 backdrop-blur-md text-xs font-bold text-white flex items-center gap-2 cursor-pointer"
                >
                  <CameraOff className="w-4 h-4" />
                  <span>Stop Camera</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreenCam(false)}
                  className="min-h-[42px] px-5 rounded-2xl bg-black/55 hover:bg-black/75 border border-white/25 backdrop-blur-md text-xs font-bold text-cyan-200 flex items-center gap-2 cursor-pointer"
                >
                  <Hand className="w-4 h-4" />
                  <span>Use Hand Cursor on App</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          /* Compact Mini-HUD controls when viewing underlying NeXuS tabs */
          <div className="p-2 flex items-center justify-between gap-1.5 bg-slate-950/95 border-t border-cyan-500/30">
            <button
              type="button"
              onClick={() => setIsFullscreenCam(true)}
              className="flex-1 min-h-[36px] px-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Fullscreen Camera</span>
            </button>
            {isCameraActive ? (
              <button
                type="button"
                onClick={stopCameraPipeline}
                className="min-h-[36px] px-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <CameraOff className="w-3.5 h-3.5" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startBrowserCamera()}
                className="min-h-[36px] px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Start</span>
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
};
