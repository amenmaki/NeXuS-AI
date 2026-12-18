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
  BrainCircuit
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

async function acquireCameraWithFallback(
  preferredDeviceId: string,
  facingMode: 'user' | 'environment'
): Promise<{ stream: MediaStream; label: string }> {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    throw new Error('Webcam API unavailable in this browser or context (HTTPS required).');
  }

  const attempts: MediaStreamConstraints[] = [];
  if (preferredDeviceId && preferredDeviceId !== 'auto') {
    attempts.push({ video: { deviceId: { exact: preferredDeviceId }, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    attempts.push({ video: { deviceId: { exact: preferredDeviceId } }, audio: false });
  }
  attempts.push({ video: { facingMode, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
  attempts.push({ video: { facingMode }, audio: false });
  attempts.push({ video: true, audio: false });

  let lastErr: any = null;
  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      const trackLabel = stream.getVideoTracks()[0]?.label || 'Camera Ready';
      return { stream, label: trackLabel };
    } catch (err: any) {
      lastErr = err;
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        throw new Error(
          'Camera permission blocked. Click the lock/camera icon in your browser bar to allow Camera, or open NeXuS in a full tab.'
        );
      }
      if (err?.name === 'NotReadableError' || err?.name === 'TrackStartError') {
        throw new Error('Camera is currently busy in another app or tab. Close the other camera stream and retry.');
      }
    }
  }

  if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
    try {
      const devs = await navigator.mediaDevices.enumerateDevices();
      const cams = devs.filter(d => d.kind === 'videoinput' && d.deviceId);
      for (const cam of cams) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { deviceId: { exact: cam.deviceId } },
            audio: false,
          });
          return { stream, label: cam.label || 'USB/Integrated Camera' };
        } catch (err: any) {
          lastErr = err;
        }
      }
    } catch {
      // ignore enumeration errors
    }
  }

  throw new Error(
    lastErr?.message ||
      'No accessible webcam found. Connect a camera or switch to Python OpenCV / Drag Cards mode.'
  );
}

const INTERACTIVE_SELECTOR =
  'button:not(:disabled), a[href], [role="button"], [role="tab"], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, label[for], [data-jarvis-clickable]';

function countExtendedFingers(lm: LandmarkPoint[]): number {
  let count = 0;
  const thumbSpan = Math.hypot(lm[4].x - lm[17].x, lm[4].y - lm[17].y);
  const thumbBase = Math.hypot(lm[3].x - lm[17].x, lm[3].y - lm[17].y);
  if (thumbSpan > thumbBase) count += 1;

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
  if (aria) return aria.slice(0, 28);
  const title = el.getAttribute('title')?.trim();
  if (title) return title.slice(0, 28);
  if (el instanceof HTMLInputElement) {
    return el.placeholder?.trim().slice(0, 24) || el.type.toUpperCase();
  }
  if (el instanceof HTMLTextAreaElement) {
    return el.placeholder?.trim().slice(0, 24) || 'TEXT INPUT';
  }
  const txt = el.textContent?.replace(/\s+/g, ' ').trim();
  if (txt) return txt.slice(0, 26);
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
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string>('Ready for full-app hand control');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gesture, setGesture] = useState<JarvisGestureState>('OFFLINE');
  const [fps, setFps] = useState<number>(0);
  const [pinchDist, setPinchDist] = useState<number>(1);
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
  const [availableCameras, setAvailableCameras] = useState<Array<{ deviceId: string; label: string }>>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('auto');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [mirrorFeed, setMirrorFeed] = useState<boolean>(true);
  const [isStartingCamera, setIsStartingCamera] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const mirrorFeedRef = useRef<boolean>(mirrorFeed);
  mirrorFeedRef.current = mirrorFeed;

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

  useEffect(() => {
    if (isOpen) {
      void refreshCameraList();
    }
  }, [isOpen, refreshCameraList]);

  const actionModeRef = useRef<JarvisActionMode>(actionMode);
  actionModeRef.current = actionMode;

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
    setGesture('OFFLINE');
    wasPinchingRef.current = false;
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
    wasPinchingRef.current = false;
    clearGrabState();
  }, [clearGrabState]);

  useEffect(() => {
    if (!isOpen) {
      stopCameraPipeline();
      stopPythonBridge();
    }
    return () => {
      stopCameraPipeline();
      stopPythonBridge();
      if (rippleTimerRef.current) window.clearTimeout(rippleTimerRef.current);
    };
  }, [isOpen, stopCameraPipeline, stopPythonBridge]);

  const triggerClickVisual = useCallback((x: number, y: number, label: string) => {
    setClickRipple({ id: Date.now(), x, y, label });
    if (rippleTimerRef.current) window.clearTimeout(rippleTimerRef.current);
    rippleTimerRef.current = window.setTimeout(() => {
      setClickRipple(null);
    }, 650);
  }, []);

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

      // Move-Chats Priority Mode or Explicit Move Handle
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

      // Interactive control (Slider or Button/Tab/Input/Link)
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

      // Smart Auto: clicking non-button body of a chat card grabs & moves the chat card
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

  const drawOverlayCanvas = useCallback(
    (
      landmarks: LandmarkPoint[] | null,
      activeGesture: JarvisGestureState,
      mirroredCoords: boolean,
      videoEl?: HTMLVideoElement | null
    ) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
        ctx.save();
        if (mirroredCoords) {
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(videoEl, 0, 0, w, h);
        ctx.restore();
        ctx.fillStyle = 'rgba(4, 10, 22, 0.24)';
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.fillStyle = '#060c1a';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.14)';
        for (let gx = 24; gx < w; gx += 28) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, h);
          ctx.stroke();
        }
        for (let gy = 24; gy < h; gy += 28) {
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(w, gy);
          ctx.stroke();
        }
      }

      if (!landmarks || landmarks.length < 21) return;

      const mapX = (nx: number) => (mirroredCoords ? (1 - nx) * w : nx * w);
      const mapY = (ny: number) => ny * h;

      const strokeColor =
        activeGesture === 'PINCH_GRAB' || activeGesture === 'PINCH_CLICK' || activeGesture === 'PINCH_SLIDER'
          ? '#f59e0b'
          : activeGesture === 'PALM_RESET'
            ? '#10b981'
            : '#22d3ee';

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2;
      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.beginPath();
        ctx.moveTo(mapX(landmarks[a].x), mapY(landmarks[a].y));
        ctx.lineTo(mapX(landmarks[b].x), mapY(landmarks[b].y));
        ctx.stroke();
      }

      for (let i = 0; i < landmarks.length; i++) {
        const px = mapX(landmarks[i].x);
        const py = mapY(landmarks[i].y);
        ctx.beginPath();
        ctx.arc(px, py, i === 4 || i === 8 ? 5 : 2.5, 0, Math.PI * 2);
        ctx.fillStyle = i === 4 || i === 8 ? '#fbbf24' : '#f8fafc';
        ctx.fill();
      }

      const tipX = mapX(landmarks[8].x);
      const tipY = mapY(landmarks[8].y);
      ctx.beginPath();
      ctx.arc(tipX, tipY, 14, 0, Math.PI * 2);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2;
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
        setTargetLock(null);
        palmResetStartRef.current = 0;
        wasPinchingRef.current = false;
        clearGrabState();
        return;
      }

      let normX = 0.5;
      let normY = 0.5;
      let isPinching = false;
      let pDist = 1;
      let nextGesture: JarvisGestureState = 'HOVER';

      if (overrideNorm) {
        normX = overrideNorm.x;
        normY = overrideNorm.y;
        isPinching = overrideNorm.pinch;
        pDist = overrideNorm.pinchDist;
        nextGesture = overrideGesture || (isPinching ? 'PINCH_GRAB' : 'HOVER');
      } else if (landmarks && landmarks.length >= 21) {
        const idx = landmarks[8];
        const thm = landmarks[4];
        const mid = landmarks[12];
        pDist = Math.hypot(idx.x - thm.x, idx.y - thm.y);
        isPinching = pDist < 0.055;

        const rawX = isPinching ? (idx.x + thm.x) * 0.5 : idx.x;
        const rawY = isPinching ? (idx.y + thm.y) * 0.5 : idx.y;
        normX = mirroredCoords ? 1 - rawX : rawX;
        normY = rawY;

        const extended = countExtendedFingers(landmarks);
        const now = performance.now();

        if (isPinching) {
          nextGesture = 'PINCH_GRAB';
          palmResetStartRef.current = 0;
        } else if (extended === 2 && idx.y < landmarks[6].y && mid.y < landmarks[10].y) {
          nextGesture = 'SCROLL';
          palmResetStartRef.current = 0;
        } else if (extended === 5) {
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
        }
      }

      smoothPosRef.current.x += 0.36 * (Math.max(0, Math.min(1, normX)) - smoothPosRef.current.x);
      smoothPosRef.current.y += 0.36 * (Math.max(0, Math.min(1, normY)) - smoothPosRef.current.y);

      const screenX = Math.max(2, Math.min(window.innerWidth - 2, smoothPosRef.current.x * window.innerWidth));
      const screenY = Math.max(2, Math.min(window.innerHeight - 2, smoothPosRef.current.y * window.innerHeight));

      setPinchDist(pDist);
      setCursorPos({ x: screenX, y: screenY, visible: true });

      if (nextGesture === 'PALM_RESET' && overrideGesture === 'PALM_RESET') {
        const now = performance.now();
        if (now - lastResetTriggerRef.current > 2000) {
          lastResetTriggerRef.current = now;
          onResetChats();
        }
      }

      // App-wide Two-Finger Scroll over whichever scrollable container is under cursor
      if (nextGesture === 'SCROLL') {
        const deltaFromCenter = smoothPosRef.current.y - 0.5;
        if (Math.abs(deltaFromCenter) > 0.08) {
          const scrollTarget = findScrollableAt(screenX, screenY);
          const scrollPx = deltaFromCenter * 42;
          if (scrollTarget) {
            scrollTarget.scrollBy({ top: scrollPx, behavior: 'auto' });
          } else {
            window.scrollBy({ top: scrollPx, behavior: 'auto' });
          }
        }
      }

      const hoveredTarget = resolveTargetAt(screenX, screenY);
      setTargetLock(hoveredTarget.box);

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
            const el = hoveredTarget.element;
            const label = hoveredTarget.box?.label || 'ACTIVATE';
            triggerClickVisual(screenX, screenY, label);
            if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
              el.focus();
            }
            el.click();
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
      setGesture(nextGesture);
    },
    [clearGrabState, emitGrabChange, emitMoveChat, onResetChats, resolveTargetAt, triggerClickVisual]
  );

  const startBrowserCamera = useCallback(async (overrideDeviceId?: string, overrideFacing?: 'user' | 'environment') => {
    stopPythonBridge();
    stopCameraPipeline();
    setErrorMsg(null);
    setIsStartingCamera(true);
    setStatusMsg('Requesting webcam permission...');

    const targetDevId = overrideDeviceId ?? selectedCameraId;
    const targetFacing = overrideFacing ?? facingMode;

    try {
      // Step 1: Acquire webcam immediately on user click so gesture activation never expires
      const { stream, label } = await acquireCameraWithFallback(targetDevId, targetFacing);
      streamRef.current = stream;
      void refreshCameraList();

      const videoEl = videoRef.current;
      if (!videoEl) {
        throw new Error('Video element unavailable. Keep NeXuLa HUD open and retry.');
      }

      videoEl.srcObject = stream;
      await videoEl.play().catch(() => {});

      // Ensure dimensions are populated on tablets/mobile before inference
      if (videoEl.readyState < 2 || videoEl.videoWidth === 0) {
        await new Promise<void>(resolve => {
          const timer = window.setTimeout(resolve, 1800);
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
      setStatusMsg(landmarkerRef.current ? `${label.slice(0, 20)} · Online` : 'Camera live · Loading AI Hand Model...');

      // Step 2: Start live video canvas preview loop immediately while MediaPipe initializes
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
              // Skip transient frame inference error while continuing live video
            }
          } else {
            setFps(Math.round(1000 / dt));
          }

          const drawState: JarvisGestureState = grabbedIdRef.current
            ? 'PINCH_GRAB'
            : pinchClickConsumedRef.current
              ? 'PINCH_CLICK'
              : firstHand
                ? 'HOVER'
                : 'SCANNING';
          drawOverlayCanvas(firstHand, drawState, isMirrored, vEl);
        }

        rafRef.current = requestAnimationFrame(detectLoop);
      };

      rafRef.current = requestAnimationFrame(detectLoop);

      // Step 3: Load MediaPipe WASM + HandLandmarker model (same-origin cached endpoint with CDN fallback)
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
                // try next delegate / model source
              }
            }
          }

          if (!created) {
            throw new Error('Could not load MediaPipe Hand Landmarker model.');
          }
          landmarkerRef.current = created;
          if (streamRef.current) {
            setStatusMsg('NeXuLa App-Wide Hand Control Online');
          }
        } catch (modelErr: any) {
          if (streamRef.current) {
            setErrorMsg(
              modelErr?.message ||
                'Camera stream is active, but MediaPipe hand tracking model failed to initialize.'
            );
            setStatusMsg('Camera live (Hand AI error)');
          }
        }
      }
    } catch (err: any) {
      setIsStartingCamera(false);
      stopCameraPipeline();
      setErrorMsg(
        err?.message ||
          'Could not access webcam. Switch to Drag Cards or use the Python OpenCV bridge.'
      );
      setStatusMsg('Camera standby');
    }
  }, [
    drawOverlayCanvas,
    facingMode,
    processHandObservation,
    refreshCameraList,
    selectedCameraId,
    stopCameraPipeline,
    stopPythonBridge,
  ]);

  const connectPythonBridge = useCallback(() => {
    stopCameraPipeline();
    stopPythonBridge();
    setErrorMsg(null);

    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${wsProto}//${window.location.host}/api/jarvis-ws?role=web&channel=${encodeURIComponent(pythonChannel || 'default')}`;
    setStatusMsg('Listening for Python OpenCV script...');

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
            drawOverlayCanvas(null, 'SCANNING', false, null);
          } else {
            const lms = Array.isArray(msg.landmarks) ? (msg.landmarks as LandmarkPoint[]) : null;
            const incGesture = (msg.gesture as JarvisGestureState) || 'HOVER';
            processHandObservation(lms, false, Number(msg.fps || 30), incGesture, {
              x: Number(msg.x ?? 0.5),
              y: Number(msg.y ?? 0.5),
              pinch: Boolean(msg.pinch),
              pinchDist: Number(msg.pinchDist ?? 1),
            });
            drawOverlayCanvas(lms, incGesture, false, null);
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
  }, [drawOverlayCanvas, processHandObservation, pythonChannel, stopCameraPipeline, stopPythonBridge]);

  if (!isOpen) return null;

  const pythonRunCmd = `pip install opencv-python mediapipe websockets && python nexus_nexula_opencv.py --url ${
    window.location.protocol === 'https:' ? 'wss' : 'ws'
  }://${window.location.host}/api/jarvis-ws --channel ${pythonChannel || 'default'}`;

  const isPinchActive =
    gesture === 'PINCH_GRAB' || gesture === 'PINCH_CLICK' || gesture === 'PINCH_SLIDER';

  return (
    <>
      {/* Global Fullscreen Tony Stark Arc-Reactor Hand Cursor, Target-Lock & Click Ripple Overlay */}
      <div
        data-jarvis-cursor-overlay="true"
        className="fixed inset-0 pointer-events-none z-[80] overflow-hidden"
        aria-hidden="true"
      >
        {/* Target Lock Highlight Box around locked UI feature or chat bubble */}
        {cursorPos.visible && targetLock && (
          <div
            style={{
              left: targetLock.left - 3,
              top: targetLock.top - 3,
              width: targetLock.width + 6,
              height: targetLock.height + 6,
            }}
            className={`fixed rounded-xl border-2 transition-all duration-75 ${
              isPinchActive
                ? 'border-amber-400 bg-amber-400/10 shadow-[0_0_24px_rgba(245,158,11,0.45)]'
                : targetLock.kind === 'chat'
                  ? 'border-cyan-400 bg-cyan-400/5 shadow-[0_0_18px_rgba(34,211,238,0.3)]'
                  : 'border-emerald-400 bg-emerald-400/10 shadow-[0_0_18px_rgba(16,185,129,0.35)]'
            }`}
          />
        )}

        {/* Holographic Pinch Click Ripple */}
        {clickRipple && (
          <div
            key={clickRipple.id}
            style={{
              transform: `translate3d(${clickRipple.x - 28}px, ${clickRipple.y - 28}px, 0)`,
            }}
            className="w-14 h-14 relative"
          >
            <div className="absolute inset-0 rounded-full border-2 border-amber-300 animate-ping" />
            <div className="absolute left-16 top-3 px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-extrabold whitespace-nowrap shadow-lg">
              PINCHED · {clickRipple.label}
            </div>
          </div>
        )}

        {/* Arc-Reactor Cursor */}
        {cursorPos.visible && (
          <div
            style={{
              transform: `translate3d(${cursorPos.x - 24}px, ${cursorPos.y - 24}px, 0)`,
            }}
            className="w-12 h-12 relative transition-transform duration-75"
          >
            <div
              className={`absolute inset-0 rounded-full border-2 ${
                isPinchActive
                  ? 'border-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.85)] scale-90'
                  : gesture === 'PALM_RESET'
                    ? 'border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.8)] scale-110'
                    : 'border-cyan-400 shadow-[0_0_18px_rgba(34,211,238,0.75)]'
              } transition-all`}
            />
            <div
              className={`absolute inset-2.5 rounded-full border border-dashed ${
                isPinchActive ? 'border-amber-300' : 'border-cyan-300'
              }`}
            />
            <div
              className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full ${
                isPinchActive ? 'bg-amber-400' : 'bg-cyan-300'
              }`}
            />
            <div
              className={`absolute left-14 top-2 px-2 py-0.5 rounded bg-slate-950/90 border text-[10px] font-mono font-bold whitespace-nowrap ${
                isPinchActive
                  ? 'border-amber-400/60 text-amber-300'
                  : targetLock
                    ? 'border-emerald-400/60 text-emerald-300'
                    : 'border-cyan-400/50 text-cyan-300'
              }`}
            >
              {gesture === 'PINCH_GRAB'
                ? 'PINCH · MOVING'
                : gesture === 'PINCH_CLICK'
                  ? `CLICKED · ${targetLock?.label || 'ACTION'}`
                  : gesture === 'PINCH_SLIDER'
                    ? 'PINCH · SLIDER'
                    : targetLock
                      ? `TARGET · ${targetLock.label}`
                      : gesture}
            </div>
          </div>
        )}
      </div>

      {/* Offscreen active video element (never display:none so mobile/desktop Chromium keeps decoding frames) */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="fixed top-0 left-0 w-px h-px opacity-0 pointer-events-none"
      />

      {/* Floating J.A.R.V.I.S. Spatial HUD Control Panel (App-Wide Persistent) */}
      <div
        data-jarvis-hud-panel="true"
        style={{
          transform: `translate3d(${hudOffset.x}px, ${hudOffset.y}px, 0)`,
        }}
        className="fixed bottom-20 left-3 sm:left-5 z-[60] w-[min(380px,calc(100vw-1.5rem))] rounded-2xl bg-slate-950/95 border border-cyan-500/40 text-slate-100 shadow-2xl shadow-cyan-950/50 backdrop-blur-md overflow-hidden"
      >
        {/* HUD Header (Pinchable to move HUD anywhere) */}
        <div
          data-jarvis-hud-drag="true"
          className="px-3.5 py-2.5 border-b border-cyan-500/25 flex items-center justify-between gap-2 bg-gradient-to-r from-cyan-950/85 via-slate-950 to-indigo-950/75"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Cpu className="w-4 h-4 text-cyan-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-extrabold tracking-wide text-cyan-200 truncate">
                NeXuLa Full-App Hand HUD
              </div>
              <div className="text-[10px] font-mono text-cyan-400/80 tabular-nums truncate">
                {gesture} · {fps} FPS · {movedCount} chats moved
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {movedCount > 0 && (
              <button
                type="button"
                onClick={onResetChats}
                title="Reset moved chat cards"
                className="p-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/30 border border-cyan-500/30 text-cyan-300 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsMinimized(m => !m)}
              title={isMinimized ? 'Expand HUD' : 'Minimize HUD'}
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
            >
              {isMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close NeXuLa Hand HUD"
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {!isMinimized && (
          <div className="p-3 space-y-2.5">
            {/* Gesture Action Mode Switcher (Smart Auto vs App Click vs Move Chats) */}
            <div className="grid grid-cols-3 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setActionMode('smart')}
                className={`py-1.5 px-1.5 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                  actionMode === 'smart'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>Smart Auto</span>
              </button>
              <button
                type="button"
                onClick={() => setActionMode('control')}
                className={`py-1.5 px-1.5 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                  actionMode === 'control'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <MousePointerClick className="w-3 h-3" />
                <span>App Click</span>
              </button>
              <button
                type="button"
                onClick={() => setActionMode('move-chats')}
                className={`py-1.5 px-1.5 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                  actionMode === 'move-chats'
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Move className="w-3 h-3" />
                <span>Move Chats</span>
              </button>
            </div>

            {/* Engine Switcher */}
            <div className="grid grid-cols-3 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMode('browser-cv');
                  stopPythonBridge();
                }}
                className={`py-1.5 px-2 rounded-lg text-[10px] font-bold cursor-pointer whitespace-nowrap ${
                  mode === 'browser-cv' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Webcam CV
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('python-opencv');
                  stopCameraPipeline();
                }}
                className={`py-1.5 px-2 rounded-lg text-[10px] font-bold cursor-pointer whitespace-nowrap ${
                  mode === 'python-opencv' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Python OpenCV
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('manual');
                  stopCameraPipeline();
                  stopPythonBridge();
                }}
                className={`py-1.5 px-2 rounded-lg text-[10px] font-bold cursor-pointer whitespace-nowrap ${
                  mode === 'manual' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Drag Cards
              </button>
            </div>

            {errorMsg && (
              <div className="p-2 rounded-xl bg-rose-500/15 border border-rose-500/40 text-[11px] text-rose-200 flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
                {typeof window !== 'undefined' && window.self !== window.top && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2 py-1 rounded bg-rose-500/30 hover:bg-rose-500/50 text-white text-[10px] font-bold whitespace-nowrap shrink-0"
                  >
                    Full Tab
                  </a>
                )}
              </div>
            )}

            {/* Live HUD Skeleton Canvas */}
            {mode !== 'manual' && (
              <div className="relative rounded-xl overflow-hidden border border-cyan-500/35 bg-[#060c1a] aspect-[16/10]">
                <canvas
                  ref={canvasRef}
                  width={320}
                  height={200}
                  className="w-full h-full object-cover block"
                />
                <div className="absolute top-2 left-2 right-2 flex items-center justify-between text-[10px] font-mono pointer-events-none gap-1">
                  <span className="px-1.5 py-0.5 rounded bg-slate-950/80 border border-cyan-500/40 text-cyan-300 truncate">
                    {statusMsg}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-950/80 border border-cyan-500/40 text-amber-300 tabular-nums shrink-0">
                    Pinch {pinchDist.toFixed(2)}
                  </span>
                </div>
              </div>
            )}

            {mode === 'browser-cv' && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  {isCameraActive ? (
                    <button
                      type="button"
                      onClick={stopCameraPipeline}
                      className="flex-1 min-h-[36px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CameraOff className="w-3.5 h-3.5" />
                      <span>Stop Camera</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isStartingCamera}
                      onClick={() => void startBrowserCamera()}
                      className="flex-1 min-h-[36px] px-3 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:brightness-110 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{isStartingCamera ? 'Starting Camera...' : 'Start Hand Control Camera'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const nextFacing = facingMode === 'user' ? 'environment' : 'user';
                      setFacingMode(nextFacing);
                      setMirrorFeed(nextFacing === 'user');
                      setSelectedCameraId('auto');
                      if (isCameraActive) {
                        void startBrowserCamera('auto', nextFacing);
                      }
                    }}
                    title="Flip Front / Rear Camera"
                    className="min-h-[36px] px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{facingMode === 'user' ? 'Front' : 'Back'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMirrorFeed(m => !m)}
                    title={mirrorFeed ? 'Mirror ON' : 'Mirror OFF'}
                    className={`min-h-[36px] px-2.5 rounded-xl border text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0 ${
                      mirrorFeed
                        ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-200'
                        : 'bg-slate-900 border-slate-700 text-slate-400'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {availableCameras.length > 1 && (
                  <select
                    value={selectedCameraId}
                    onChange={e => {
                      const nextId = e.target.value;
                      setSelectedCameraId(nextId);
                      if (isCameraActive) {
                        void startBrowserCamera(nextId, facingMode);
                      }
                    }}
                    className="w-full rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-[11px] text-slate-300"
                  >
                    <option value="auto">Auto Camera ({facingMode === 'user' ? 'Front' : 'Rear'})</option>
                    {availableCameras.map(cam => (
                      <option key={cam.deviceId} value={cam.deviceId}>
                        {cam.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {mode === 'python-opencv' && (
              <div className="space-y-2 text-[11px]">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={pythonChannel}
                    onChange={e => setPythonChannel(e.target.value)}
                    placeholder="Channel ID (default)"
                    className="flex-1 min-h-[34px] rounded-lg bg-slate-900 border border-slate-700 px-2.5 text-xs font-mono text-cyan-200"
                  />
                  <button
                    type="button"
                    onClick={pythonConnected ? stopPythonBridge : connectPythonBridge}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-bold cursor-pointer ${
                      pythonConnected
                        ? 'bg-emerald-600 text-white'
                        : 'bg-cyan-600 hover:bg-cyan-500 text-white'
                    }`}
                  >
                    {pythonConnected ? 'Connected' : 'Listen'}
                  </button>
                </div>

                <div className="p-2 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-cyan-300 flex items-center gap-1">
                      <Terminal className="w-3 h-3" /> OpenCV Python Bridge
                    </span>
                    <div className="flex items-center gap-1">
                      <a
                        href="/nexus_nexula_opencv.py"
                        download="nexus_nexula_opencv.py"
                        className="px-2 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 text-[10px] font-bold flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" /> .py
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(pythonRunCmd).catch(() => {});
                          setCopiedCmd(true);
                          window.setTimeout(() => setCopiedCmd(false), 1600);
                        }}
                        className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        {copiedCmd ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedCmd ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                  <code className="block text-[10px] font-mono text-slate-300 break-all leading-relaxed">
                    {pythonRunCmd}
                  </code>
                </div>
              </div>
            )}

            {mode === 'manual' && (
              <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-[11px] text-cyan-100 leading-relaxed flex items-start gap-2">
                <Hand className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <span>
                  Spatial Drag Active: Grab the move handle on any chat message in Omni Lab to arrange cards anywhere on screen.
                </span>
              </div>
            )}

            {/* Quick Gesture Launcher Dock for ALL NeXuS Features */}
            <div className="pt-2 border-t border-slate-800">
              <div className="text-[10px] font-semibold text-slate-400 mb-1.5">
                Pinch any tile below or aim anywhere in NeXuS:
              </div>
              <div className="grid grid-cols-4 gap-1">
                <button
                  type="button"
                  onClick={() => onNavigateTab('ailab')}
                  className={`py-1.5 px-1 rounded-lg text-[10px] font-bold flex flex-col items-center gap-0.5 cursor-pointer border ${
                    activeTab === 'ailab'
                      ? 'bg-indigo-600/30 border-indigo-400 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Sparkles className="w-3 h-3 text-cyan-400" />
                  <span>Omni Lab</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('live')}
                  className={`py-1.5 px-1 rounded-lg text-[10px] font-bold flex flex-col items-center gap-0.5 cursor-pointer border ${
                    activeTab === 'live'
                      ? 'bg-cyan-600/30 border-cyan-400 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <AudioLines className="w-3 h-3 text-cyan-300" />
                  <span>Talk Live</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('studio', 'voice')}
                  className="py-1.5 px-1 rounded-lg text-[10px] font-bold flex flex-col items-center gap-0.5 cursor-pointer border bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800"
                >
                  <Mic className="w-3 h-3 text-purple-400" />
                  <span>Voice Gen</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('studio', 'video')}
                  className={`py-1.5 px-1 rounded-lg text-[10px] font-bold flex flex-col items-center gap-0.5 cursor-pointer border ${
                    activeTab === 'studio'
                      ? 'bg-purple-600/30 border-purple-400 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Clapperboard className="w-3 h-3 text-purple-400" />
                  <span>Media</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('studio', 'music')}
                  className="py-1.5 px-1 rounded-lg text-[10px] font-bold flex flex-col items-center gap-0.5 cursor-pointer border bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800"
                >
                  <Music className="w-3 h-3 text-fuchsia-400" />
                  <span>Music</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('explore')}
                  className={`py-1.5 px-1 rounded-lg text-[10px] font-bold flex flex-col items-center gap-0.5 cursor-pointer border ${
                    activeTab === 'explore'
                      ? 'bg-cyan-600/30 border-cyan-400 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Compass className="w-3 h-3 text-cyan-400" />
                  <span>Maps/AI</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('asi')}
                  className={`py-1.5 px-1 rounded-lg text-[10px] font-bold flex flex-col items-center gap-0.5 cursor-pointer border ${
                    activeTab === 'asi'
                      ? 'bg-violet-600/30 border-violet-400 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <BrainCircuit className="w-3 h-3 text-fuchsia-400" />
                  <span>ASI</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('dev')}
                  className={`py-1.5 px-1 rounded-lg text-[10px] font-bold flex flex-col items-center gap-0.5 cursor-pointer border ${
                    activeTab === 'dev'
                      ? 'bg-emerald-600/30 border-emerald-400 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Terminal className="w-3 h-3 text-emerald-400" />
                  <span>Dev/APK</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('security')}
                  className={`py-1.5 px-1 rounded-lg text-[10px] font-bold flex flex-col items-center gap-0.5 cursor-pointer border ${
                    activeTab === 'security'
                      ? 'bg-indigo-600/30 border-indigo-400 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Shield className="w-3 h-3 text-emerald-400" />
                  <span>Security</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenHelper}
                  className="py-1.5 px-1 rounded-lg text-[10px] font-bold flex flex-col items-center gap-0.5 cursor-pointer border bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800"
                >
                  <Bot className="w-3 h-3 text-cyan-400" />
                  <span>Helper</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="py-1.5 px-1 rounded-lg text-[10px] font-bold flex flex-col items-center gap-0.5 cursor-pointer border bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800"
                >
                  {themeMode === 'dark' ? (
                    <Sun className="w-3 h-3 text-amber-400" />
                  ) : (
                    <Moon className="w-3 h-3 text-indigo-400" />
                  )}
                  <span>{themeMode === 'dark' ? 'Light' : 'Dark'}</span>
                </button>
              </div>
            </div>

            {/* Gesture Legend */}
            <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-300 pt-1.5 border-t border-slate-800">
              <div><strong className="text-cyan-300">Index Finger:</strong> Aim Cursor</div>
              <div><strong className="text-amber-300">Pinch Thumb+Idx:</strong> Click / Move</div>
              <div><strong className="text-cyan-300">2 Fingers Up:</strong> Scroll Any View</div>
              <div><strong className="text-emerald-300">Open Palm 1.2s:</strong> Reset Chats</div>
            </div>
          </div>
        )}
      </div>
    </>
  );
};
