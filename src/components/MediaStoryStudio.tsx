import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Film,
  Image as ImageIcon,
  Clapperboard,
  Sparkles,
  Loader2,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Download,
  Volume2,
  Wand2,
  Upload,
  X,
  Plus,
  Users,
  AlertCircle,
  Lock,
  ArrowRight,
  Video,
  SlidersHorizontal,
  Scissors,
  FlipHorizontal2,
  RotateCcw,
  Type as TypeIcon,
  FolderHeart,
  Trash2,
  RefreshCw,
  Mic,
  Music,
  AudioLines
} from 'lucide-react';
import { GEMINI_VOICES, GeminiVoiceName } from './VoiceStudioModal';
import { VoiceGeneratorStudio } from './VoiceGeneratorStudio';
import { MusicGeneratorStudio, AudioTranscriberStudio } from './MusicTranscribeStudio';
import { AgeProfile } from './AgeGateParentalModal';
import {
  saveMediaToLibrary,
  listMediaFromLibrary,
  deleteMediaFromLibrary,
  clearMediaLibrary,
  StoredMediaEntry,
} from '../utils/mediaLibraryDb';

type StudioSubTab = 'story' | 'video' | 'image' | 'voice' | 'music' | 'transcribe' | 'editor' | 'saved';
type EngineTier = 'free' | 'pro';
type EditorMediaKind = 'image' | 'video';

interface StoryCharacter {
  name: string;
  appearance: string;
}

interface StoryScene {
  sceneNumber: number;
  title: string;
  durationSec: number;
  narration: string;
  visualPrompt: string;
  cameraMotion: string;
  audioDataUrl?: string;
  imageDataUrl?: string;
  videoDataUrl?: string;
  interactionId?: string;
  busy?: 'audio' | 'image' | 'video' | null;
  error?: string;
}

interface StoryPlan {
  title: string;
  logline: string;
  visualStylePrompt: string;
  characters: StoryCharacter[];
  scenes: StoryScene[];
}

interface GeneratedImageItem {
  id: string;
  prompt: string;
  dataUrl: string;
  mimeType: string;
  model: string;
}

interface GeneratedVideoItem {
  id: string;
  prompt: string;
  dataUrl: string;
  interactionId?: string;
  duration: string;
  aspectRatio: string;
}

interface MediaStoryStudioProps {
  ageProfile?: AgeProfile | null;
  isTimeLocked?: boolean;
  onOpenParentalControls?: () => void;
  defaultVoice?: GeminiVoiceName;
}

const STORY_STYLES = [
  'Cinematic 3D Animation',
  'Anime Film Studio',
  'Photorealistic Cinema',
  'Storybook Watercolor',
  'Cyberpunk Neon Noir',
  'Documentary Nature',
];

const ANIMATION_MOODS = [
  'Living Anime Fluid',
  '3D Pixar Dynamic',
  'Kinetic Sci-Fi Action',
  'Painterly Storybook Flow',
];

const VIDEO_FILTER_PRESETS: Record<string, { label: string; css: string }> = {
  normal: { label: 'Original', css: 'none' },
  anime: { label: 'Anime Vivid', css: 'saturate(1.45) contrast(1.12) brightness(1.04)' },
  cinema: { label: 'Cinema Teal-Amber', css: 'contrast(1.18) saturate(1.15) sepia(0.14)' },
  golden: { label: 'Warm Sunset', css: 'brightness(1.06) saturate(1.3) hue-rotate(-10deg)' },
  noir: { label: 'Noir Monochrome', css: 'grayscale(1) contrast(1.35)' },
};

const STORY_STARTERS = [
  'A lone clockmaker in a floating sky-city builds a mechanical phoenix to relight the frozen sun',
  'Two best friends discover a glowing subway train under Cairo that travels through lost centuries',
  'A tiny deep-sea robot searches the abyssal trench for the last singing whale',
];

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode scene image frame.'));
    img.src = src;
  });
}

async function decodeAudioDurationAndBuffer(
  audioCtx: AudioContext,
  dataUrl: string
): Promise<AudioBuffer | null> {
  try {
    const res = await fetch(dataUrl);
    const arr = await res.arrayBuffer();
    return await audioCtx.decodeAudioData(arr);
  } catch {
    return null;
  }
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

interface MovieSlideInput {
  imageDataUrl?: string;
  audioDataUrl?: string;
  caption?: string;
  title?: string;
  durationSec: number;
}

async function renderSlidesToWebmMovie(
  slides: MovieSlideInput[],
  width: number,
  height: number,
  animationMood: string,
  onProgress?: (msg: string) => void
): Promise<string> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Your browser does not support video export.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize video canvas.');

  const audioCtx = new AudioContext();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }
  const dest = audioCtx.createMediaStreamDestination();

  // Quiet oscillator keepalive so MediaRecorder keeps audio track synchronized even on silent slides
  const silentGain = audioCtx.createGain();
  silentGain.gain.value = 0.0001;
  const osc = audioCtx.createOscillator();
  osc.connect(silentGain);
  silentGain.connect(dest);
  osc.start();

  const canvasStream = canvas.captureStream(30);
  const combinedTracks = [
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ];
  const combinedStream = new MediaStream(combinedTracks);

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : 'video/webm';

  const recorder = new MediaRecorder(combinedStream, { mimeType });
  const chunks: Blob[] = [];
  recorder.ondataavailable = e => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const stopPromise = new Promise<string>((resolve, reject) => {
    recorder.onstop = () => {
      try {
        osc.stop();
        audioCtx.close().catch(() => {});
        const blob = new Blob(chunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        resolve(url);
      } catch (err) {
        reject(err);
      }
    };
    recorder.onerror = () => reject(new Error('Movie recording failed.'));
  });

  recorder.start(250);

  const isActionMood = animationMood.toLowerCase().includes('action') || animationMood.toLowerCase().includes('sci-fi');
  const isStorybook = animationMood.toLowerCase().includes('storybook');

  for (let idx = 0; idx < slides.length; idx++) {
    const slide = slides[idx];
    onProgress?.(`Animating scene ${idx + 1} of ${slides.length} (${animationMood})...`);

    let img: HTMLImageElement | null = null;
    if (slide.imageDataUrl) {
      try {
        img = await loadImageElement(slide.imageDataUrl);
      } catch {
        img = null;
      }
    }

    let audioBuf: AudioBuffer | null = null;
    if (slide.audioDataUrl) {
      audioBuf = await decodeAudioDurationAndBuffer(audioCtx, slide.audioDataUrl);
    }

    const durMs = Math.max(
      2500,
      audioBuf ? Math.ceil(audioBuf.duration * 1000) + 450 : slide.durationSec * 1000
    );

    if (audioBuf) {
      const srcNode = audioCtx.createBufferSource();
      srcNode.buffer = audioBuf;
      srcNode.connect(dest);
      srcNode.start();
    }

    const startTime = performance.now();
    await new Promise<void>(resolveSlide => {
      const drawFrame = (now: number) => {
        const elapsed = now - startTime;
        const rawProgress = Math.min(1, elapsed / durMs);
        const eased = easeInOutSine(rawProgress);

        ctx.fillStyle = '#060a14';
        ctx.fillRect(0, 0, width, height);

        // Smooth fade-in at scene start
        const fadeAlpha = Math.min(1, elapsed / 420);
        ctx.save();
        ctx.globalAlpha = fadeAlpha;

        if (img) {
          // Real-animation dynamic camera sway & zoom
          const baseZoom = isActionMood ? 1.14 : 1.09;
          const breathing = Math.sin(rawProgress * Math.PI * 3) * (isActionMood ? 0.015 : 0.008);
          const scale = 1.02 + eased * (baseZoom - 1.02) + breathing;
          const dw = width * scale;
          const dh = height * scale;
          const panXFactor = idx % 2 === 0 ? 0.35 + eased * 0.3 : 0.65 - eased * 0.3;
          const panYFactor = 0.5 + Math.sin(rawProgress * Math.PI * 2) * 0.06;
          const dx = (width - dw) * panXFactor;
          const dy = (height - dh) * panYFactor;
          ctx.drawImage(img, dx, dy, dw, dh);
        } else {
          const grad = ctx.createLinearGradient(0, 0, width, height);
          grad.addColorStop(0, '#0f172a');
          grad.addColorStop(1, '#1e1b4b');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, width, height);
        }

        // Dynamic light bloom sweep
        const beamX = width * (-0.2 + rawProgress * 1.4);
        const beamGrad = ctx.createRadialGradient(beamX, height * 0.25, 20, beamX, height * 0.25, width * 0.55);
        beamGrad.addColorStop(0, isStorybook ? 'rgba(253, 224, 71, 0.14)' : 'rgba(56, 189, 248, 0.14)');
        beamGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(0, 0, width, height);

        // Mood-matched animated floating particles / embers
        ctx.fillStyle = isStorybook
          ? 'rgba(254, 240, 138, 0.42)'
          : isActionMood
            ? 'rgba(56, 189, 248, 0.45)'
            : 'rgba(196, 181, 253, 0.38)';
        for (let p = 0; p < 18; p++) {
          const drift = rawProgress * (160 + (p % 4) * 55);
          const px = (p * 197 + drift) % width;
          const py = (p * 113 - drift * 0.75 + height * 2) % height;
          const radius = (p % 3) + 1.5 + Math.sin(rawProgress * Math.PI * 4 + p) * 0.8;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(0.8, radius), 0, Math.PI * 2);
          ctx.fill();
        }

        // Subtle cinematic vignette
        const vig = ctx.createRadialGradient(
          width / 2,
          height / 2,
          width * 0.28,
          width / 2,
          height / 2,
          width * 0.75
        );
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(2,6,18,0.45)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();

        // Subtitle bar
        const captionText = (slide.caption || slide.title || '').trim();
        if (captionText) {
          const barH = Math.round(height * 0.14);
          ctx.fillStyle = 'rgba(4, 7, 15, 0.76)';
          ctx.fillRect(0, height - barH, width, barH);
          ctx.fillStyle = '#f8fafc';
          const fontSize = Math.max(16, Math.round(width * 0.021));
          ctx.font = `600 ${fontSize}px "Meiryo UI", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const clipped = captionText.length > 96 ? `${captionText.slice(0, 93)}...` : captionText;
          ctx.fillText(clipped, width / 2, height - barH / 2, width - 64);
        }

        if (elapsed < durMs) {
          requestAnimationFrame(drawFrame);
        } else {
          resolveSlide();
        }
      };
      requestAnimationFrame(drawFrame);
    });
  }

  recorder.stop();
  return stopPromise;
}

export const MediaStoryStudio: React.FC<MediaStoryStudioProps> = ({
  ageProfile = null,
  isTimeLocked = false,
  onOpenParentalControls,
  defaultVoice = 'Kore',
}) => {
  const [subTab, setSubTab] = useState<StudioSubTab>(() => {
    const pending = (window as any).__nexusPendingStudioSubTab as StudioSubTab | undefined;
    if (pending) {
      delete (window as any).__nexusPendingStudioSubTab;
      return pending;
    }
    return 'story';
  });
  const [engineTier, setEngineTier] = useState<EngineTier>('free');
  const [animationMood, setAnimationMood] = useState<string>(ANIMATION_MOODS[0]);

  useEffect(() => {
    const handleSubTab = (e: Event) => {
      const next = (e as CustomEvent<StudioSubTab>).detail;
      if (next) {
        delete (window as any).__nexusPendingStudioSubTab;
        setSubTab(next);
      }
    };
    window.addEventListener('nexus-studio-subtab', handleSubTab);
    return () => window.removeEventListener('nexus-studio-subtab', handleSubTab);
  }, []);

  const safeMode = Boolean(ageProfile?.ageGroup === 'under18' && ageProfile?.safeModeEnabled);

  // ==================== 1. LONG STORY VIDEO STUDIO (MagicLight Style) ====================
  const [storyTopic, setStoryTopic] = useState('');
  const [storyStyle, setStoryStyle] = useState(STORY_STYLES[0]);
  const [storySceneCount, setStorySceneCount] = useState(5);
  const [storyAspectRatio, setStoryAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [narratorVoice, setNarratorVoice] = useState<GeminiVoiceName>(defaultVoice);
  const [isPlanningStory, setIsPlanningStory] = useState(false);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [batchStatus, setBatchStatus] = useState<string | null>(null);
  const [storyError, setStoryError] = useState<string | null>(null);
  const [storyPlan, setStoryPlan] = useState<StoryPlan | null>(null);
  const [exportedMovieUrl, setExportedMovieUrl] = useState<string | null>(null);
  const [chainVideoContinuity, setChainVideoContinuity] = useState(true);

  const [activePlayIdx, setActivePlayIdx] = useState(0);
  const [isPlayingMovie, setIsPlayingMovie] = useState(false);
  const storyAudioRef = useRef<HTMLAudioElement | null>(null);
  const storyVideoRef = useRef<HTMLVideoElement | null>(null);
  const storyTimerRef = useRef<number | null>(null);

  // ==================== 2. VIDEO STUDIO ====================
  const [videoPrompt, setVideoPrompt] = useState('');
  const [videoAspect, setVideoAspect] = useState<'16:9' | '9:16'>('16:9');
  const [videoDuration, setVideoDuration] = useState<number>(8);
  const [videoResolution, setVideoResolution] = useState<'360p' | '720p' | '1080p'>('720p');
  const [videoModel, setVideoModel] = useState<string>('kling-4.0-flash');
  const [videoProviderStatus, setVideoProviderStatus] = useState<{
    apiframeConfigured: boolean;
    verified?: boolean;
    keyName?: string;
    plan?: string;
    credits?: number;
    models?: { id: string; label: string }[];
  } | null>(null);
  const [videoRefImage, setVideoRefImage] = useState<{ base64: string; mime: string; preview: string } | null>(null);
  const [videoFollowUpId, setVideoFollowUpId] = useState<string | null>(null);
  const [isGeneratingVideo, setIsGeneratingVideo] = useState(false);
  const [videoStatusMsg, setVideoStatusMsg] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [videoGallery, setVideoGallery] = useState<GeneratedVideoItem[]>([]);
  const videoFileRef = useRef<HTMLInputElement | null>(null);

  // ==================== 3. IMAGE STUDIO ====================
  const [imagePrompt, setImagePrompt] = useState('');
  const [imageModel, setImageModel] = useState<'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-3'>('gemini-3.1-flash-lite-image');
  const [imageAspect, setImageAspect] = useState('1:1');
  const [imageSize, setImageSize] = useState<'1K' | '2K' | '4K'>('1K');
  const [imageRef, setImageRef] = useState<{ base64: string; mime: string; preview: string } | null>(null);
  const [isGeneratingImg, setIsGeneratingImg] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageGallery, setImageGallery] = useState<GeneratedImageItem[]>([]);
  const imgFileRef = useRef<HTMLInputElement | null>(null);

  // ==================== 4. IMAGE & VIDEO EDITOR ====================
  const [editorKind, setEditorKind] = useState<EditorMediaKind>('image');
  const [editorError, setEditorError] = useState<string | null>(null);
  const [editorSuccess, setEditorSuccess] = useState<string | null>(null);

  // Image Editor State
  const [editImageSrc, setEditImageSrc] = useState<string | null>(null);
  const [editImageMime, setEditImageMime] = useState<string>('image/png');
  const [imgBrightness, setImgBrightness] = useState(100);
  const [imgContrast, setImgContrast] = useState(100);
  const [imgSaturate, setImgSaturate] = useState(110);
  const [imgHue, setImgHue] = useState(0);
  const [imgBlur, setImgBlur] = useState(0);
  const [imgVignette, setImgVignette] = useState(15);
  const [imgFlipH, setImgFlipH] = useState(false);
  const [imgCropRatio, setImgCropRatio] = useState<'original' | '1:1' | '16:9' | '9:16'>('original');
  const [imgOverlayText, setImgOverlayText] = useState('');
  const [imgOverlayColor, setImgOverlayColor] = useState('#ffffff');
  const [imgAiRemixPrompt, setImgAiRemixPrompt] = useState('');
  const [isRemixingImg, setIsRemixingImg] = useState(false);
  const editorImgInputRef = useRef<HTMLInputElement | null>(null);

  // Video Editor State
  const [editVideoSrc, setEditVideoSrc] = useState<string | null>(null);
  const [videoDurationSec, setVideoDurationSec] = useState(0);
  const [trimStartSec, setTrimStartSec] = useState(0);
  const [trimEndSec, setTrimEndSec] = useState(8);
  const [vidSpeed, setVidSpeed] = useState(1);
  const [vidFilterKey, setVidFilterKey] = useState<string>('normal');
  const [vidOverlayText, setVidOverlayText] = useState('');
  const [isRenderingEditedVideo, setIsRenderingEditedVideo] = useState(false);
  const [vidRenderProgress, setVidRenderProgress] = useState<string | null>(null);
  const editorVidInputRef = useRef<HTMLInputElement | null>(null);
  const editorVideoPlayerRef = useRef<HTMLVideoElement | null>(null);

  // Persistent Stored Videos, Images & Voices Library
  const [savedLibraryItems, setSavedLibraryItems] = useState<StoredMediaEntry[]>([]);
  const [savedFilter, setSavedFilter] = useState<'all' | 'video' | 'image' | 'audio'>('all');
  const [isLoadingLibrary, setIsLoadingLibrary] = useState(false);
  const [confirmClearLibrary, setConfirmClearLibrary] = useState(false);

  const refreshSavedLibrary = useCallback(async () => {
    setIsLoadingLibrary(true);
    try {
      const items = await listMediaFromLibrary();
      setSavedLibraryItems(items);
    } finally {
      setIsLoadingLibrary(false);
    }
  }, []);

  useEffect(() => {
    void refreshSavedLibrary();
    const onUpdated = () => {
      void refreshSavedLibrary();
    };
    window.addEventListener('nexus-media-library-updated', onUpdated);

    fetch('/api/video/provider-status')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (data) {
          setVideoProviderStatus(data);
          if (!data.apiframeConfigured) {
            setVideoModel('gemini-omni-1.2-flash');
          }
        }
      })
      .catch(() => {});

    return () => {
      window.removeEventListener('nexus-media-library-updated', onUpdated);
      if (storyTimerRef.current) window.clearTimeout(storyTimerRef.current);
      if (storyAudioRef.current) storyAudioRef.current.pause();
    };
  }, [refreshSavedLibrary]);

  // Synchronized Story Cinema Playback Controller
  useEffect(() => {
    if (!isPlayingMovie || !storyPlan || storyPlan.scenes.length === 0) {
      if (storyTimerRef.current) window.clearTimeout(storyTimerRef.current);
      if (storyAudioRef.current) storyAudioRef.current.pause();
      if (storyVideoRef.current) storyVideoRef.current.pause();
      return;
    }

    const scene = storyPlan.scenes[activePlayIdx];
    if (!scene) {
      setIsPlayingMovie(false);
      return;
    }

    if (storyTimerRef.current) window.clearTimeout(storyTimerRef.current);

    const advanceToNext = () => {
      setActivePlayIdx(prev => {
        if (!storyPlan || prev + 1 >= storyPlan.scenes.length) {
          setIsPlayingMovie(false);
          return 0;
        }
        return prev + 1;
      });
    };

    if (storyVideoRef.current && scene.videoDataUrl) {
      storyVideoRef.current.currentTime = 0;
      storyVideoRef.current.play().catch(() => {});
    }

    if (scene.audioDataUrl && storyAudioRef.current) {
      storyAudioRef.current.src = scene.audioDataUrl;
      storyAudioRef.current.onended = advanceToNext;
      storyAudioRef.current.play().catch(() => {
        storyTimerRef.current = window.setTimeout(advanceToNext, Math.max(4, scene.durationSec) * 1000);
      });
    } else if (scene.videoDataUrl && storyVideoRef.current) {
      storyVideoRef.current.onended = advanceToNext;
    } else {
      storyTimerRef.current = window.setTimeout(advanceToNext, Math.max(4, scene.durationSec) * 1000);
    }

    return () => {
      if (storyTimerRef.current) window.clearTimeout(storyTimerRef.current);
    };
  }, [isPlayingMovie, activePlayIdx, storyPlan]);

  const checkLock = () => {
    if (isTimeLocked) {
      onOpenParentalControls?.();
      return true;
    }
    return false;
  };

  // ==================== LONG STORY HANDLERS ====================
  const handlePlanStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checkLock() || !storyTopic.trim() || isPlanningStory) return;

    setStoryError(null);
    setExportedMovieUrl(null);
    setIsPlanningStory(true);
    setIsPlayingMovie(false);
    setActivePlayIdx(0);

    try {
      const res = await fetch('/api/story/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: storyTopic.trim(),
          style: `${storyStyle} (${animationMood})`,
          sceneCount: storySceneCount,
          aspectRatio: storyAspectRatio,
          safeMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

      setStoryPlan({
        title: data.title,
        logline: data.logline,
        visualStylePrompt: data.visualStylePrompt,
        characters: data.characters || [],
        scenes: (data.scenes || []).map((s: any, idx: number) => ({
          sceneNumber: s.sceneNumber || idx + 1,
          title: s.title || `Scene ${idx + 1}`,
          durationSec: Number(s.durationSec || 7),
          narration: String(s.narration || ''),
          visualPrompt: String(s.visualPrompt || ''),
          cameraMotion: String(s.cameraMotion || 'Smooth cinematic pan'),
          busy: null,
        })),
      });
    } catch (err: any) {
      setStoryError(err?.message || 'Failed to plan long story.');
    } finally {
      setIsPlanningStory(false);
    }
  };

  const updateSceneField = (idx: number, patch: Partial<StoryScene>) => {
    setStoryPlan(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        scenes: prev.scenes.map((sc, i) => (i === idx ? { ...sc, ...patch } : sc)),
      };
    });
  };

  const renderSceneAudio = async (idx: number, planOverride?: StoryPlan): Promise<string | undefined> => {
    const plan = planOverride || storyPlan;
    const scene = plan?.scenes[idx];
    if (!scene || !scene.narration.trim()) return undefined;
    updateSceneField(idx, { busy: 'audio', error: undefined });
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: scene.narration,
          voiceName: narratorVoice,
          style: 'Expressive cinematic storyteller, warm narrative pacing',
          useVoiceDesign: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `TTS HTTP ${res.status}`);
      const url = `data:${data.mimeType || 'audio/wav'};base64,${data.base64Audio}`;
      updateSceneField(idx, { audioDataUrl: url, busy: null });
      return url;
    } catch (err: any) {
      updateSceneField(idx, { busy: null, error: err?.message || 'Voiceover failed' });
      return undefined;
    }
  };

  const renderSceneImage = async (
    idx: number,
    forceTier?: EngineTier,
    planOverride?: StoryPlan
  ): Promise<string | undefined> => {
    const plan = planOverride || storyPlan;
    if (!plan) return undefined;
    const scene = plan.scenes[idx];
    if (!scene) return undefined;

    const useTier = forceTier || engineTier;
    const charGuide = plan.characters.map(c => `${c.name}: ${c.appearance}`).join('; ');
    const fullPrompt = `${plan.visualStylePrompt}. ${charGuide ? `Characters: ${charGuide}. ` : ''}${scene.visualPrompt}`;

    updateSceneField(idx, { busy: 'image', error: undefined });
    try {
      const endpoint = useTier === 'free' ? '/api/free/generate-image' : '/api/generate-image';
      const bodyPayload =
        useTier === 'free'
          ? { prompt: fullPrompt, aspectRatio: storyAspectRatio, style: storyStyle, animationMood }
          : { prompt: fullPrompt, model: 'gemini-3.1-flash-lite-image', aspectRatio: storyAspectRatio };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Image HTTP ${res.status}`);
      updateSceneField(idx, { imageDataUrl: data.imageDataUrl, busy: null });
      void saveMediaToLibrary({
        kind: 'image',
        title: `${plan.title} · ${scene.title}`,
        prompt: scene.visualPrompt,
        src: data.imageDataUrl,
        mimeType: data.mimeType || 'image/png',
        aspectRatio: storyAspectRatio,
        model: useTier === 'free' ? 'Free Animator' : 'Nano Banana',
      });
      return data.imageDataUrl;
    } catch (err: any) {
      const msg = err?.message || 'Image generation failed';
      updateSceneField(idx, { busy: null, error: msg });
      setStoryError(msg);
      return undefined;
    }
  };

  const renderSceneVideo = async (idx: number): Promise<string | undefined> => {
    if (!storyPlan) return undefined;
    const scene = storyPlan.scenes[idx];
    if (!scene) return undefined;

    if (engineTier === 'free') {
      const imgUrl = scene.imageDataUrl || (await renderSceneImage(idx, 'free'));
      const audUrl = scene.audioDataUrl || (await renderSceneAudio(idx));
      if (!imgUrl) return undefined;
      return audUrl || imgUrl;
    }

    const charGuide = storyPlan.characters.map(c => `${c.name}: ${c.appearance}`).join('; ');
    const prevInteractionId =
      chainVideoContinuity && idx > 0 ? storyPlan.scenes[idx - 1]?.interactionId : undefined;

    const promptText = prevInteractionId
      ? `Continue the story seamlessly. ${scene.visualPrompt}. Camera: ${scene.cameraMotion}.`
      : `${storyPlan.visualStylePrompt}. ${charGuide ? `Characters: ${charGuide}. ` : ''}${scene.visualPrompt}. Camera: ${scene.cameraMotion}.`;

    const refImageBase64 =
      scene.imageDataUrl && scene.imageDataUrl.includes(',') && !scene.imageDataUrl.startsWith('data:image/svg')
        ? scene.imageDataUrl.split(',')[1]
        : undefined;

    updateSceneField(idx, { busy: 'video', error: undefined });
    try {
      const res = await fetch('/api/generate-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptText,
          aspectRatio: storyAspectRatio,
          duration: `${Math.max(4, Math.min(10, scene.durationSec))}s`,
          resolution: '720p',
          provider: videoModel === 'gemini-omni-1.2-flash' ? 'gemini' : 'apiframe',
          model: videoModel,
          referenceImageBase64: !prevInteractionId ? refImageBase64 : undefined,
          previousInteractionId: prevInteractionId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Video HTTP ${res.status}`);
      const renderedVidUrl = data.videoDataUrl || data.videoUri;
      updateSceneField(idx, {
        videoDataUrl: renderedVidUrl,
        interactionId: data.interactionId,
        busy: null,
      });
      if (renderedVidUrl) {
        void saveMediaToLibrary({
          kind: 'video',
          title: `${storyPlan.title} · ${scene.title}`,
          prompt: scene.visualPrompt,
          src: renderedVidUrl,
          aspectRatio: storyAspectRatio,
          duration: `${scene.durationSec}s`,
          model: videoModel,
        });
      }
      return data.interactionId;
    } catch (err: any) {
      const msg = err?.message || 'Video render failed';
      updateSceneField(idx, { busy: null, error: msg });
      setStoryError(msg);
      return undefined;
    }
  };

  const handleBatchNarrateAll = async () => {
    if (checkLock() || !storyPlan || isBatchRunning) return;
    setIsBatchRunning(true);
    setStoryError(null);
    for (let i = 0; i < storyPlan.scenes.length; i++) {
      if (!storyPlan.scenes[i].audioDataUrl) {
        setBatchStatus(`Generating voiceover ${i + 1} / ${storyPlan.scenes.length}...`);
        const ok = await renderSceneAudio(i);
        if (!ok) break;
      }
    }
    setBatchStatus(null);
    setIsBatchRunning(false);
  };

  const handleBatchRenderAllFrames = async () => {
    if (checkLock() || !storyPlan || isBatchRunning) return;
    setIsBatchRunning(true);
    setStoryError(null);
    for (let i = 0; i < storyPlan.scenes.length; i++) {
      setBatchStatus(`Illustrating scene ${i + 1} / ${storyPlan.scenes.length}...`);
      const ok = await renderSceneImage(i);
      if (!ok) break;
    }
    setBatchStatus(null);
    setIsBatchRunning(false);
  };

  const handleExportFullStoryMovie = async () => {
    if (checkLock() || !storyPlan || isBatchRunning) return;
    setIsBatchRunning(true);
    setStoryError(null);
    setExportedMovieUrl(null);

    try {
      const slides: MovieSlideInput[] = [];
      for (let i = 0; i < storyPlan.scenes.length; i++) {
        const sc = storyPlan.scenes[i];
        setBatchStatus(`Preparing Scene ${i + 1} of ${storyPlan.scenes.length}...`);
        const imgUrl = sc.imageDataUrl || (await renderSceneImage(i, 'free'));
        const audUrl = sc.audioDataUrl || (await renderSceneAudio(i));
        slides.push({
          imageDataUrl: imgUrl,
          audioDataUrl: audUrl,
          caption: sc.narration,
          title: sc.title,
          durationSec: sc.durationSec,
        });
      }

      const w = storyAspectRatio === '9:16' ? 720 : 1280;
      const h = storyAspectRatio === '9:16' ? 1280 : 720;
      const url = await renderSlidesToWebmMovie(slides, w, h, animationMood, setBatchStatus);
      setExportedMovieUrl(url);
      void saveMediaToLibrary({
        kind: 'video',
        title: `${storyPlan.title} (Full Story Movie)`,
        prompt: storyPlan.logline || storyPlan.title,
        src: url,
        mimeType: 'video/webm',
        aspectRatio: storyAspectRatio,
        model: 'Full Story Movie',
      });
    } catch (err: any) {
      setStoryError(err?.message || 'Could not export full story video.');
    } finally {
      setBatchStatus(null);
      setIsBatchRunning(false);
    }
  };

  // ==================== 2. VIDEO STUDIO HANDLERS ====================
  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<{ base64: string; mime: string; preview: string } | null>>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.split(',')[1] || '';
      setter({ base64, mime: file.type || 'image/png', preview: dataUrl });
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateStandaloneVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checkLock() || !videoPrompt.trim() || isGeneratingVideo) return;
    setVideoError(null);
    setVideoStatusMsg(null);
    setIsGeneratingVideo(true);

    try {
      if (engineTier === 'free') {
        setVideoStatusMsg(`Directing 4 real-animation beats (${animationMood})...`);
        const res = await fetch('/api/free/generate-video', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: videoPrompt.trim(),
            aspectRatio: videoAspect,
            durationSec: videoDuration,
            animationMood,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

        let narrationAudioUrl: string | undefined;
        if (data.narration) {
          setVideoStatusMsg('Generating voiceover track...');
          const ttsRes = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: data.narration,
              voiceName: narratorVoice,
              useVoiceDesign: false,
            }),
          });
          if (ttsRes.ok) {
            const ttsJson = await ttsRes.json();
            if (ttsJson.base64Audio) {
              narrationAudioUrl = `data:${ttsJson.mimeType || 'audio/wav'};base64,${ttsJson.base64Audio}`;
            }
          }
        }

        const frames = Array.isArray(data.frames) ? data.frames : [];
        const perFrameSec = Math.max(2.2, (data.durationSec || 8) / Math.max(1, frames.length));
        const slides: MovieSlideInput[] = frames.map((f: any, idx: number) => ({
          imageDataUrl: f.imageDataUrl,
          audioDataUrl: idx === 0 ? narrationAudioUrl : undefined,
          caption: f.caption || (idx === 0 ? data.narration : ''),
          durationSec: perFrameSec,
        }));

        const movieUrl = await renderSlidesToWebmMovie(
          slides,
          data.width || 1280,
          data.height || 720,
          animationMood,
          setVideoStatusMsg
        );

        const freeVidId = `vid_free_${Date.now()}`;
        const freeDuration = `${data.durationSec || videoDuration}s`;
        const cleanPrompt = videoPrompt.trim();
        setVideoGallery(prev => [
          {
            id: freeVidId,
            prompt: cleanPrompt,
            dataUrl: movieUrl,
            duration: freeDuration,
            aspectRatio: videoAspect,
          },
          ...prev,
        ]);
        void saveMediaToLibrary({
          id: freeVidId,
          kind: 'video',
          title: cleanPrompt.slice(0, 70),
          prompt: cleanPrompt,
          src: movieUrl,
          mimeType: 'video/webm',
          aspectRatio: videoAspect,
          duration: freeDuration,
          model: 'Free Animator ($0)',
        });
        setVideoPrompt('');
      } else {
        const isOmni = videoModel === 'gemini-omni-1.2-flash';
        setVideoStatusMsg(
          isOmni ? 'Rendering with Omni Flash...' : `Rendering with Apiframe (${videoModel})...`
        );
        const res = await fetch('/api/generate-video', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: `${videoPrompt.trim()} (Style & motion: ${animationMood})`,
            aspectRatio: videoAspect,
            duration: `${videoDuration}s`,
            resolution: videoResolution,
            provider: isOmni ? 'gemini' : 'apiframe',
            model: videoModel,
            referenceImageBase64: videoRefImage?.base64,
            referenceMimeType: videoRefImage?.mime,
            previousInteractionId: videoFollowUpId || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

        const proVidId = `vid_${Date.now()}`;
        const cleanPrompt = videoPrompt.trim();
        const vidSrc = data.videoDataUrl || data.videoUri;
        const vidDur = data.duration || `${videoDuration}s`;
        const vidRatio = data.aspectRatio || videoAspect;
        setVideoGallery(prev => [
          {
            id: proVidId,
            prompt: cleanPrompt,
            dataUrl: vidSrc,
            interactionId: data.interactionId,
            duration: vidDur,
            aspectRatio: vidRatio,
          },
          ...prev,
        ]);
        if (vidSrc) {
          void saveMediaToLibrary({
            id: proVidId,
            kind: 'video',
            title: cleanPrompt.slice(0, 70),
            prompt: cleanPrompt,
            src: vidSrc,
            aspectRatio: vidRatio,
            duration: vidDur,
            model: videoModel,
          });
        }
        setVideoFollowUpId(null);
        setVideoPrompt('');
      }
    } catch (err: any) {
      setVideoError(err?.message || 'Failed to generate video.');
    } finally {
      setVideoStatusMsg(null);
      setIsGeneratingVideo(false);
    }
  };

  // ==================== 3. IMAGE STUDIO HANDLERS ====================
  const handleGenerateStandaloneImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checkLock() || !imagePrompt.trim() || isGeneratingImg) return;
    setImageError(null);
    setIsGeneratingImg(true);

    try {
      const endpoint = engineTier === 'free' ? '/api/free/generate-image' : '/api/generate-image';
      const bodyPayload =
        engineTier === 'free'
          ? { prompt: imagePrompt.trim(), aspectRatio: imageAspect, animationMood }
          : {
              prompt: `${imagePrompt.trim()} (${animationMood})`,
              model: imageModel,
              aspectRatio: imageAspect,
              imageSize,
              referenceImageBase64: imageRef?.base64,
              referenceMimeType: imageRef?.mime,
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

      const imgId = `img_${Date.now()}`;
      const cleanImgPrompt = imagePrompt.trim();
      const usedModel = data.model || (engineTier === 'free' ? 'NeXuS Real-Animation Animator' : imageModel);
      setImageGallery(prev => [
        {
          id: imgId,
          prompt: cleanImgPrompt,
          dataUrl: data.imageDataUrl,
          mimeType: data.mimeType || 'image/png',
          model: usedModel,
        },
        ...prev,
      ]);
      void saveMediaToLibrary({
        id: imgId,
        kind: 'image',
        title: cleanImgPrompt.slice(0, 70),
        prompt: cleanImgPrompt,
        src: data.imageDataUrl,
        mimeType: data.mimeType || 'image/png',
        aspectRatio: imageAspect,
        model: usedModel,
      });
      setImagePrompt('');
    } catch (err: any) {
      setImageError(err?.message || 'Failed to generate image.');
    } finally {
      setIsGeneratingImg(false);
    }
  };

  // ==================== 4. IMAGE & VIDEO EDITOR HANDLERS ====================
  const openImageInEditor = (dataUrl: string, mime = 'image/png') => {
    setEditImageSrc(dataUrl);
    setEditImageMime(mime);
    setImgBrightness(100);
    setImgContrast(100);
    setImgSaturate(110);
    setImgHue(0);
    setImgBlur(0);
    setImgVignette(15);
    setImgFlipH(false);
    setImgCropRatio('original');
    setImgOverlayText('');
    setEditorError(null);
    setEditorSuccess(null);
    setEditorKind('image');
    setSubTab('editor');
  };

  const openVideoInEditor = (url: string) => {
    setEditVideoSrc(url);
    setTrimStartSec(0);
    setTrimEndSec(8);
    setVidSpeed(1);
    setVidFilterKey('normal');
    setVidOverlayText('');
    setEditorError(null);
    setEditorSuccess(null);
    setEditorKind('video');
    setSubTab('editor');
  };

  const handleUploadEditorImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      openImageInEditor(String(reader.result || ''), file.type || 'image/png');
    };
    reader.readAsDataURL(file);
  };

  const handleUploadEditorVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    openVideoInEditor(objectUrl);
  };

  const renderEditedImageToDataUrl = useCallback(async (): Promise<string> => {
    if (!editImageSrc) throw new Error('No image loaded in editor.');
    const img = await loadImageElement(editImageSrc);
    const srcW = img.naturalWidth || 1024;
    const srcH = img.naturalHeight || 1024;

    let cropW = srcW;
    let cropH = srcH;
    if (imgCropRatio === '1:1') {
      const side = Math.min(srcW, srcH);
      cropW = side;
      cropH = side;
    } else if (imgCropRatio === '16:9') {
      if (srcW / srcH > 16 / 9) {
        cropH = srcH;
        cropW = Math.round(srcH * (16 / 9));
      } else {
        cropW = srcW;
        cropH = Math.round(srcW * (9 / 16));
      }
    } else if (imgCropRatio === '9:16') {
      if (srcW / srcH > 9 / 16) {
        cropH = srcH;
        cropW = Math.round(srcH * (9 / 16));
      } else {
        cropW = srcW;
        cropH = Math.round(srcW * (16 / 9));
      }
    }

    const sx = Math.round((srcW - cropW) / 2);
    const sy = Math.round((srcH - cropH) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = cropW;
    canvas.height = cropH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');

    ctx.save();
    ctx.filter = `brightness(${imgBrightness}%) contrast(${imgContrast}%) saturate(${imgSaturate}%) hue-rotate(${imgHue}deg) blur(${imgBlur}px)`;
    if (imgFlipH) {
      ctx.translate(cropW, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, cropW, cropH);
    ctx.restore();

    if (imgVignette > 0) {
      const vig = ctx.createRadialGradient(
        cropW / 2,
        cropH / 2,
        cropW * 0.25,
        cropW / 2,
        cropH / 2,
        Math.max(cropW, cropH) * 0.72
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, `rgba(0,0,0,${Math.min(0.85, imgVignette / 100)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, cropW, cropH);
    }

    if (imgOverlayText.trim()) {
      const fontSize = Math.max(22, Math.round(cropW * 0.048));
      ctx.font = `700 ${fontSize}px "Meiryo UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillText(imgOverlayText.trim(), cropW / 2 + 2, cropH - Math.round(cropH * 0.05) + 2, cropW - 48);
      ctx.fillStyle = imgOverlayColor;
      ctx.fillText(imgOverlayText.trim(), cropW / 2, cropH - Math.round(cropH * 0.05), cropW - 48);
    }

    return canvas.toDataURL('image/png');
  }, [
    editImageSrc,
    imgCropRatio,
    imgBrightness,
    imgContrast,
    imgSaturate,
    imgHue,
    imgBlur,
    imgFlipH,
    imgVignette,
    imgOverlayText,
    imgOverlayColor,
  ]);

  const handleSaveEditedImage = async () => {
    setEditorError(null);
    setEditorSuccess(null);
    try {
      const outUrl = await renderEditedImageToDataUrl();
      const editedImgId = `edited_img_${Date.now()}`;
      const editedImgTitle = imgOverlayText.trim() || 'Edited Studio Image';
      setImageGallery(prev => [
        {
          id: editedImgId,
          prompt: editedImgTitle,
          dataUrl: outUrl,
          mimeType: 'image/png',
          model: 'NeXuS Image Editor',
        },
        ...prev,
      ]);
      void saveMediaToLibrary({
        id: editedImgId,
        kind: 'image',
        title: editedImgTitle,
        prompt: editedImgTitle,
        src: outUrl,
        mimeType: 'image/png',
        model: 'NeXuS Image Editor',
      });
      const a = document.createElement('a');
      a.href = outUrl;
      a.download = `nexus_edited_${Date.now()}.png`;
      a.click();
      setEditorSuccess('Edited PNG exported and saved to Saved Gallery.');
    } catch (err: any) {
      setEditorError(err?.message || 'Failed to export edited image.');
    }
  };

  const handleAiRemixImage = async () => {
    if (!imgAiRemixPrompt.trim() || isRemixingImg || checkLock()) return;
    setEditorError(null);
    setEditorSuccess(null);
    setIsRemixingImg(true);

    try {
      let base64 = '';
      let mime = editImageMime;
      if (editImageSrc && !editImageMime.includes('svg')) {
        base64 = editImageSrc.split(',')[1] || '';
      } else if (editImageSrc) {
        const rasterUrl = await renderEditedImageToDataUrl();
        base64 = rasterUrl.split(',')[1] || '';
        mime = 'image/png';
      }

      if (engineTier === 'free') {
        const res = await fetch('/api/free/edit-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            editPrompt: imgAiRemixPrompt.trim(),
            referenceImageBase64: base64 || undefined,
            referenceMimeType: mime,
            aspectRatio: imgCropRatio === 'original' ? '1:1' : imgCropRatio,
            animationMood,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        setEditImageSrc(data.imageDataUrl);
        setEditImageMime(data.mimeType || 'image/svg+xml');
        setEditorSuccess('AI edit completed for $0 and updated in Editor.');
      } else {
        const res = await fetch('/api/generate-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: imgAiRemixPrompt.trim(),
            model: imageModel,
            aspectRatio: imgCropRatio === 'original' ? '1:1' : imgCropRatio,
            referenceImageBase64: base64 || undefined,
            referenceMimeType: mime,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        setEditImageSrc(data.imageDataUrl);
        setEditImageMime(data.mimeType || 'image/png');
        setEditorSuccess('Pro AI image edit applied in Editor.');
      }
      setImgAiRemixPrompt('');
    } catch (err: any) {
      setEditorError(err?.message || 'AI image edit failed.');
    } finally {
      setIsRemixingImg(false);
    }
  };

  const handleRenderEditedVideo = async () => {
    if (!editVideoSrc || isRenderingEditedVideo || checkLock()) return;
    setEditorError(null);
    setEditorSuccess(null);
    setIsRenderingEditedVideo(true);
    setVidRenderProgress('Initializing video trim & filter engine...');

    const hiddenVid = document.createElement('video');
    hiddenVid.crossOrigin = 'anonymous';
    hiddenVid.src = editVideoSrc;
    hiddenVid.muted = false;
    hiddenVid.playsInline = true;

    let audioCtx: AudioContext | null = null;
    try {
      await new Promise<void>((resolve, reject) => {
        hiddenVid.onloadedmetadata = () => resolve();
        hiddenVid.onerror = () => reject(new Error('Could not load video for editing.'));
      });

      const w = Math.min(1280, hiddenVid.videoWidth || 1280);
      const h = Math.min(1280, hiddenVid.videoHeight || 720);
      const startSec = Math.max(0, Math.min(trimStartSec, Math.max(0, hiddenVid.duration - 0.5)));
      const endSec = Math.max(startSec + 0.5, Math.min(trimEndSec || hiddenVid.duration, hiddenVid.duration));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context failed.');

      audioCtx = new AudioContext();
      if (audioCtx.state === 'suspended') await audioCtx.resume();
      const dest = audioCtx.createMediaStreamDestination();

      const keepOsc = audioCtx.createOscillator();
      const keepGain = audioCtx.createGain();
      keepGain.gain.value = 0.0001;
      keepOsc.connect(keepGain);
      keepGain.connect(dest);
      keepOsc.start();

      try {
        const mediaSource = audioCtx.createMediaElementSource(hiddenVid);
        mediaSource.connect(dest);
      } catch {
        // Video may have no audio or cross-origin restrictions; keepalive stream continues cleanly
      }

      const canvasStream = canvas.captureStream(30);
      const combined = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...dest.stream.getAudioTracks(),
      ]);

      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
          ? 'video/webm;codecs=vp8,opus'
          : 'video/webm';

      const recorder = new MediaRecorder(combined, { mimeType });
      const chunks: Blob[] = [];
      recorder.ondataavailable = e => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const exportedPromise = new Promise<string>((resolve, reject) => {
        recorder.onstop = () => {
          try {
            keepOsc.stop();
            audioCtx?.close().catch(() => {});
            const blob = new Blob(chunks, { type: mimeType });
            resolve(URL.createObjectURL(blob));
          } catch (err) {
            reject(err);
          }
        };
        recorder.onerror = () => reject(new Error('Edited video export failed.'));
      });

      hiddenVid.currentTime = startSec;
      await new Promise<void>(resolve => {
        hiddenVid.onseeked = () => resolve();
      });

      hiddenVid.playbackRate = vidSpeed;
      recorder.start(250);
      await hiddenVid.play();

      const filterCss = VIDEO_FILTER_PRESETS[vidFilterKey]?.css || 'none';

      await new Promise<void>(resolveDraw => {
        const step = () => {
          const cur = hiddenVid.currentTime;
          const pct = Math.min(100, Math.max(0, Math.round(((cur - startSec) / (endSec - startSec)) * 100)));
          setVidRenderProgress(`Exporting edited video: ${pct}% (${vidSpeed}x)`);

          ctx.save();
          ctx.filter = filterCss;
          ctx.drawImage(hiddenVid, 0, 0, w, h);
          ctx.restore();

          if (vidOverlayText.trim()) {
            const barH = Math.round(h * 0.13);
            ctx.fillStyle = 'rgba(5, 9, 20, 0.72)';
            ctx.fillRect(0, h - barH, w, barH);
            ctx.fillStyle = '#ffffff';
            ctx.font = `700 ${Math.max(18, Math.round(w * 0.025))}px "Meiryo UI", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(vidOverlayText.trim(), w / 2, h - barH / 2, w - 48);
          }

          if (cur >= endSec || hiddenVid.ended) {
            hiddenVid.pause();
            resolveDraw();
          } else {
            requestAnimationFrame(step);
          }
        };
        requestAnimationFrame(step);
      });

      recorder.stop();
      const outUrl = await exportedPromise;
      const outSec = Math.max(1, Math.round((endSec - startSec) / vidSpeed));

      const editedVidId = `vid_edited_${Date.now()}`;
      const editedVidTitle = vidOverlayText.trim() || `Edited Video (${VIDEO_FILTER_PRESETS[vidFilterKey]?.label})`;
      const editedRatio = w >= h ? '16:9' : '9:16';
      setEditVideoSrc(outUrl);
      setVideoGallery(prev => [
        {
          id: editedVidId,
          prompt: editedVidTitle,
          dataUrl: outUrl,
          duration: `${outSec}s`,
          aspectRatio: editedRatio,
        },
        ...prev,
      ]);
      void saveMediaToLibrary({
        id: editedVidId,
        kind: 'video',
        title: editedVidTitle,
        prompt: editedVidTitle,
        src: outUrl,
        mimeType: 'video/webm',
        duration: `${outSec}s`,
        aspectRatio: editedRatio,
        model: 'NeXuS Video Editor',
      });
      setEditorSuccess('Edited video rendered cleanly and stored in Saved Gallery.');
    } catch (err: any) {
      audioCtx?.close().catch(() => {});
      setEditorError(err?.message || 'Could not process edited video.');
    } finally {
      setVidRenderProgress(null);
      setIsRenderingEditedVideo(false);
    }
  };

  const activeScene = storyPlan?.scenes[activePlayIdx];

  return (
    <div className="space-y-6">
      <audio ref={storyAudioRef} className="hidden" />

      {isTimeLocked && (
        <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-200">
            <Lock className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
            <span>Under-18 chat/studio timer or bedtime curfew is active. Ask a parent to unlock with PIN.</span>
          </div>
          <button
            type="button"
            onClick={onOpenParentalControls}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer shrink-0"
          >
            Parent Unlock (PIN)
          </button>
        </div>
      )}

      {/* Top Navigation & Free ($0) vs Paid Pro Engine Switcher */}
      <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-2.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3 shadow-xl">
        <div className="flex flex-wrap gap-2 flex-1">
          <button
            type="button"
            onClick={() => setSubTab('story')}
            className={`flex-1 min-w-[160px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'story'
                ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <Clapperboard className="w-4 h-4 shrink-0" />
            <span>Long Story Video</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('video')}
            className={`flex-1 min-w-[135px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'video'
                ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-lg'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <Film className="w-4 h-4 shrink-0" />
            <span>Video Generator</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('image')}
            className={`flex-1 min-w-[130px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'image'
                ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-slate-950 shadow-lg'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <ImageIcon className="w-4 h-4 shrink-0" />
            <span>Image Studio</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('voice')}
            className={`flex-1 min-w-[135px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'voice'
                ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-lg'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <Mic className="w-4 h-4 shrink-0" />
            <span>Voice Generator</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('music')}
            className={`flex-1 min-w-[135px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'music'
                ? 'bg-gradient-to-r from-fuchsia-600 to-indigo-600 text-white shadow-lg'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <Music className="w-4 h-4 shrink-0" />
            <span>Music (Lyria)</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('transcribe')}
            className={`flex-1 min-w-[140px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'transcribe'
                ? 'bg-gradient-to-r from-emerald-600 to-cyan-600 text-white shadow-lg'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <AudioLines className="w-4 h-4 shrink-0" />
            <span>Transcribe Audio</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('editor')}
            className={`flex-1 min-w-[140px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'editor'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            <span>Edit Media</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('saved')}
            className={`flex-1 min-w-[145px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'saved'
                ? 'bg-gradient-to-r from-fuchsia-600 to-indigo-600 text-white shadow-lg'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <FolderHeart className="w-4 h-4 shrink-0" />
            <span>Saved Gallery ({savedLibraryItems.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Real-Animation Mood Selector */}
          <select
            value={animationMood}
            onChange={e => setAnimationMood(e.target.value)}
            title="Real-Animation Motion & Lighting Mood"
            className="bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-cyan-300"
          >
            {ANIMATION_MOODS.map(m => (
              <option key={m} value={m}>Mood: {m}</option>
            ))}
          </select>

          {/* Free ($0) vs Pro Paid Engine Toggle */}
          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setEngineTier('free')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                engineTier === 'free'
                  ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-700 dark:text-emerald-300'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Free Studio ($0)
            </button>
            <button
              type="button"
              onClick={() => setEngineTier('pro')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                engineTier === 'pro'
                  ? 'bg-amber-500/20 border border-amber-400/50 text-amber-700 dark:text-amber-300'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {videoProviderStatus?.apiframeConfigured ? 'Video API / Pro' : 'Pro Paid'}
            </button>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 1. LONG STORY VIDEO STUDIO (MagicLight Style)                         */}
      {/* ===================================================================== */}
      {subTab === 'story' && (
        <div className="space-y-6">
          <form
            onSubmit={handlePlanStory}
            className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Clapperboard className="w-4 h-4 text-purple-500 dark:text-purple-400" />
                  NeXuS Long Story Video Director
                  {engineTier === 'free' && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[10px] text-emerald-700 dark:text-emerald-300">
                      100% Free Mode
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Create multi-scene narrated animated stories in {animationMood} mood with downloadable movie video
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {STORY_STARTERS.map((starter, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setStoryTopic(starter)}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer truncate max-w-full"
                >
                  Idea {i + 1}: {starter.slice(0, 48)}...
                </button>
              ))}
            </div>

            <textarea
              value={storyTopic}
              onChange={e => setStoryTopic(e.target.value)}
              rows={3}
              placeholder="Write your full story idea, script, or prompt..."
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-purple-500"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">Visual Style</label>
                <select
                  value={storyStyle}
                  onChange={e => setStoryStyle(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
                >
                  {STORY_STYLES.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">Story Length</label>
                <select
                  value={storySceneCount}
                  onChange={e => setStorySceneCount(Number(e.target.value))}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
                >
                  <option value={4}>Short Film (4 scenes · ~35s)</option>
                  <option value={5}>Standard Story (5 scenes · ~45s)</option>
                  <option value={8}>Extended Episode (8 scenes · ~1.5 min)</option>
                  <option value={12}>Long Story (12 scenes · ~2 min)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">Format</label>
                <select
                  value={storyAspectRatio}
                  onChange={e => setStoryAspectRatio(e.target.value as '16:9' | '9:16')}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
                >
                  <option value="16:9">16:9 Widescreen Cinema</option>
                  <option value="9:16">9:16 Vertical Shorts / Reels</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">Narrator Voice</label>
                <select
                  value={narratorVoice}
                  onChange={e => setNarratorVoice(e.target.value as GeminiVoiceName)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
                >
                  {GEMINI_VOICES.map(v => (
                    <option key={v.name} value={v.name}>{v.name} · {v.gender} ({v.tag})</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {engineTier === 'pro' ? (
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={chainVideoContinuity}
                    onChange={e => setChainVideoContinuity(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-800 text-purple-500"
                  />
                  <span>Chain consecutive Omni Flash clips for seamless scene continuity</span>
                </label>
              ) : (
                <span className="text-[11px] text-emerald-700 dark:text-emerald-300">
                  Free mode builds animated AI illustrations + voiceovers + real-animation .webm movie
                </span>
              )}

              <button
                type="submit"
                disabled={isPlanningStory || !storyTopic.trim() || isTimeLocked}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg cursor-pointer disabled:opacity-40"
              >
                {isPlanningStory ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{isPlanningStory ? 'Writing Script & Scenes...' : 'Generate Storyboard & Script'}</span>
              </button>
            </div>

            {storyError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 dark:text-rose-400" />
                <span>{storyError}</span>
              </div>
            )}
          </form>

          {storyPlan && (
            <div className="space-y-6">
              {exportedMovieUrl && (
                <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-500/40 rounded-2xl p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                      <Video className="w-4 h-4" />
                      Your Complete Long Story Video Is Ready!
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openVideoInEditor(exportedMovieUrl)}
                        className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Scissors className="w-3.5 h-3.5" /> Edit Movie
                      </button>
                      <a
                        href={exportedMovieUrl}
                        download={`${storyPlan.title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'nexus_story'}.webm`}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" /> Download Full Movie (.webm)
                      </a>
                    </div>
                  </div>
                  <video src={exportedMovieUrl} controls playsInline className="w-full max-h-[420px] rounded-xl bg-black" />
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Cinema Theater */}
                <div className="lg:col-span-2 bg-white dark:bg-[#0b1020] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{storyPlan.title}</h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{storyPlan.logline}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleBatchNarrateAll}
                        disabled={isBatchRunning}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Narrate All</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleBatchRenderAllFrames}
                        disabled={isBatchRunning}
                        className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>Illustrate All</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportFullStoryMovie}
                        disabled={isBatchRunning}
                        className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40 shadow-md"
                      >
                        {isBatchRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
                        <span>Create Full Story Video</span>
                      </button>
                    </div>
                  </div>

                  {batchStatus && (
                    <div className="px-3 py-2 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-xs text-indigo-700 dark:text-indigo-200 flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span>{batchStatus}</span>
                    </div>
                  )}

                  {/* Viewport */}
                  <div
                    className={`w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-800 relative flex items-center justify-center ${
                      storyAspectRatio === '9:16' ? 'aspect-[9/16] max-h-[420px] mx-auto max-w-[260px]' : 'aspect-video'
                    }`}
                  >
                    {activeScene?.videoDataUrl ? (
                      <video
                        ref={storyVideoRef}
                        src={activeScene.videoDataUrl}
                        controls={!isPlayingMovie}
                        playsInline
                        muted={Boolean(activeScene.audioDataUrl)}
                        className="w-full h-full object-cover"
                      />
                    ) : activeScene?.imageDataUrl ? (
                      <img
                        src={activeScene.imageDataUrl}
                        alt={activeScene.title}
                        className={`w-full h-full object-cover transition-transform duration-[7000ms] ${
                          isPlayingMovie ? 'scale-110' : 'scale-100'
                        }`}
                      />
                    ) : (
                      <div className="p-6 text-center space-y-2 max-w-md">
                        <span className="px-2.5 py-0.5 rounded-md bg-purple-500/20 border border-purple-500/30 text-[10px] font-bold text-purple-300 uppercase">
                          Scene {activeScene?.sceneNumber} · {activeScene?.title}
                        </span>
                        <p className="text-xs text-slate-300 leading-relaxed">{activeScene?.visualPrompt}</p>
                        <p className="text-[10px] text-slate-500">
                          Click &ldquo;Illustrate All&rdquo; or &ldquo;Create Full Story Video&rdquo; to render artwork and audio
                        </p>
                      </div>
                    )}

                    {activeScene?.narration && (
                      <div className="absolute bottom-3 left-3 right-3 px-3.5 py-2 rounded-lg bg-black/75 backdrop-blur-sm border border-white/10 text-center">
                        <p className="text-xs text-white font-medium leading-snug">{activeScene.narration}</p>
                      </div>
                    )}
                  </div>

                  {/* Transport Controls */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActivePlayIdx(i => Math.max(0, i - 1))}
                        disabled={activePlayIdx === 0}
                        className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                      >
                        <SkipBack className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPlayingMovie(p => !p)}
                        className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        {isPlayingMovie ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                        <span>{isPlayingMovie ? 'Pause Story' : 'Play Storyboard'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActivePlayIdx(i => Math.min(storyPlan.scenes.length - 1, i + 1))}
                        disabled={activePlayIdx >= storyPlan.scenes.length - 1}
                        className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                      >
                        <SkipForward className="w-4 h-4" />
                      </button>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Scene {activePlayIdx + 1} / {storyPlan.scenes.length}
                    </span>
                  </div>
                </div>

                {/* Recurring Characters Card */}
                <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xl">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-400" />
                    Consistent Cast ({storyPlan.characters.length})
                  </h4>
                  <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                    {storyPlan.characters.map((ch, idx) => (
                      <div key={idx} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 space-y-1">
                        <div className="text-xs font-bold text-cyan-700 dark:text-cyan-300">{ch.name}</div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">{ch.appearance}</p>
                      </div>
                    ))}
                    <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-500/20">
                      <div className="text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300">Art Direction</div>
                      <p className="text-[11px] text-slate-700 dark:text-slate-300 mt-0.5">{storyPlan.visualStylePrompt}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Editable Multi-Scene Storyboard Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {storyPlan.scenes.map((scene, idx) => (
                  <div
                    key={scene.sceneNumber}
                    onClick={() => setActivePlayIdx(idx)}
                    className={`p-4 rounded-2xl border transition-all space-y-3 cursor-pointer ${
                      activePlayIdx === idx
                        ? 'bg-indigo-50/70 dark:bg-[#121b33] border-purple-500/60 shadow-lg'
                        : 'bg-white dark:bg-[#0f1629] border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-700 dark:text-purple-300 font-mono text-[10px] font-bold">
                          SCENE {scene.sceneNumber}
                        </span>
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{scene.title}</span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">{scene.durationSec}s</span>
                    </div>

                    {scene.imageDataUrl && (
                      <img src={scene.imageDataUrl} alt={scene.title} className="w-full h-36 object-cover rounded-xl border border-slate-200 dark:border-slate-800" />
                    )}

                    <div className="space-y-2" onClick={e => e.stopPropagation()}>
                      <textarea
                        value={scene.narration}
                        onChange={e => updateSceneField(idx, { narration: e.target.value })}
                        rows={2}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                        placeholder="Narration script..."
                      />
                      <textarea
                        value={scene.visualPrompt}
                        onChange={e => updateSceneField(idx, { visualPrompt: e.target.value })}
                        rows={2}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-600 dark:text-slate-400 focus:outline-none focus:border-purple-500"
                        placeholder="Visual prompt..."
                      />
                    </div>

                    {scene.error && (
                      <div className="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-1.5">
                        {scene.error}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1" onClick={e => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => renderSceneAudio(idx)}
                        disabled={Boolean(scene.busy)}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        {scene.busy === 'audio' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Volume2 className="w-3 h-3" />}
                        <span>{scene.audioDataUrl ? 'Re-Narrate' : 'Voiceover'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => renderSceneImage(idx)}
                        disabled={Boolean(scene.busy)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        {scene.busy === 'image' ? <Loader2 className="w-3 h-3 animate-spin" /> : <ImageIcon className="w-3 h-3" />}
                        <span>{scene.imageDataUrl ? 'Re-Illustrate' : 'Illustrate Scene'}</span>
                      </button>

                      {scene.imageDataUrl && (
                        <button
                          type="button"
                          onClick={() => openImageInEditor(scene.imageDataUrl!, scene.imageDataUrl!.includes('svg') ? 'image/svg+xml' : 'image/png')}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3 h-3" /> Edit Art
                        </button>
                      )}

                      {engineTier === 'pro' && (
                        <button
                          type="button"
                          onClick={() => renderSceneVideo(idx)}
                          disabled={Boolean(scene.busy)}
                          className="px-2.5 py-1.5 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/30 text-purple-700 dark:text-purple-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                        >
                          {scene.busy === 'video' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Film className="w-3 h-3" />}
                          <span>Render Pro Clip</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2. STANDALONE VIDEO STUDIO                                            */}
      {/* ===================================================================== */}
      {subTab === 'video' && (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerateStandaloneVideo}
            className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                  <Film className="w-4 h-4 text-cyan-500 dark:text-cyan-400" />
                  NeXuS Video Generator
                  <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/30 text-[10px] text-cyan-700 dark:text-cyan-300">
                    {animationMood}
                  </span>
                  {videoProviderStatus?.apiframeConfigured && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[10px] text-emerald-700 dark:text-emerald-300">
                      Apiframe API Connected ({videoProviderStatus.keyName || 'Nexus'} · {videoProviderStatus.credits ?? 0} credits)
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {engineTier === 'free'
                    ? 'Directs 4 fluid animated AI scenes with lighting sweeps, particle motion, subtitles, and voiceover into a downloadable .webm video for $0'
                    : videoProviderStatus?.apiframeConfigured
                      ? 'Generating with your connected Apiframe Video API (Kling 4.0, Veo 3.1, Sora 2, Luma, Wan 3.0, Grok Video) or Gemini Omni Flash'
                      : 'Generate 3–15s clips with Omni Flash or extend/edit existing videos (requires paid key)'}
                </p>
              </div>
              {videoFollowUpId && engineTier === 'pro' && (
                <div className="px-3 py-1 rounded-lg bg-purple-500/20 border border-purple-500/40 text-xs text-purple-700 dark:text-purple-200 flex items-center gap-2">
                  <span>Extending / Editing Selected Clip</span>
                  <button
                    type="button"
                    onClick={() => setVideoFollowUpId(null)}
                    className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <textarea
              value={videoPrompt}
              onChange={e => setVideoPrompt(e.target.value)}
              rows={3}
              placeholder="Describe the animated video scene you want to create..."
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">Video Engine / Model</label>
                {engineTier === 'free' ? (
                  <div className="w-full bg-slate-50 dark:bg-slate-900 border border-emerald-500/30 rounded-xl px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300 font-semibold truncate">
                    Free Animator ($0)
                  </div>
                ) : (
                  <select
                    value={videoModel}
                    onChange={e => setVideoModel(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
                  >
                    {(videoProviderStatus?.models || [
                      { id: 'kling-4.0-flash', label: 'Kling 4.0 Flash (Fast Cinema)' },
                      { id: 'kling-3.0', label: 'Kling 3.0 (Pro Audio & Video)' },
                      { id: 'veo-3.1-fast', label: 'Veo 3.1 Fast (Audio + Video)' },
                      { id: 'sora-2', label: 'Sora 2 (OpenAI Video)' },
                      { id: 'luma-ray-flash-2', label: 'Luma Ray Flash 2' },
                      { id: 'wan-3.0', label: 'Wan 3.0 (1080p + Audio)' },
                      { id: 'grok-imagine-video', label: 'Grok Video (xAI)' },
                    ]).map(m => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                    <option value="gemini-omni-1.2-flash">Gemini Omni Flash (Paid Key)</option>
                  </select>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">Aspect Ratio</label>
                <select
                  value={videoAspect}
                  onChange={e => setVideoAspect(e.target.value as '16:9' | '9:16')}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
                >
                  <option value="16:9">16:9 Widescreen</option>
                  <option value="9:16">9:16 Vertical</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                  Duration ({videoDuration}s)
                </label>
                <input
                  type="range"
                  min={4}
                  max={15}
                  value={videoDuration}
                  onChange={e => setVideoDuration(Number(e.target.value))}
                  className="w-full accent-cyan-500 mt-2"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">Resolution</label>
                <select
                  value={videoResolution}
                  onChange={e => setVideoResolution(e.target.value as '360p' | '720p' | '1080p')}
                  disabled={engineTier === 'free'}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200 disabled:opacity-60"
                >
                  <option value="720p">720p HD</option>
                  <option value="360p">360p Preview</option>
                  <option value="1080p">1080p Full HD</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {engineTier === 'pro' && (
                  <>
                    <input
                      ref={videoFileRef}
                      type="file"
                      accept="image/*"
                      onChange={e => handleFileUpload(e, setVideoRefImage)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => videoFileRef.current?.click()}
                      className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-400" />
                      <span>{videoRefImage ? 'Change Start Frame' : 'Animate Image (Optional)'}</span>
                    </button>
                  </>
                )}
                {videoStatusMsg && (
                  <span className="text-xs text-cyan-700 dark:text-cyan-300 flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {videoStatusMsg}
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={isGeneratingVideo || !videoPrompt.trim() || isTimeLocked}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg cursor-pointer disabled:opacity-40 ml-auto"
              >
                {isGeneratingVideo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Film className="w-4 h-4" />}
                <span>{isGeneratingVideo ? 'Animating Video...' : 'Generate Animated Video'}</span>
              </button>
            </div>

            {videoError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 dark:text-rose-400" />
                <span>{videoError}</span>
              </div>
            )}
          </form>

          {videoGallery.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {videoGallery.map(vid => (
                <div key={vid.id} className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-lg">
                  <video src={vid.dataUrl} controls playsInline className="w-full rounded-xl bg-black aspect-video" />
                  <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">{vid.prompt}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      {vid.duration} · {vid.aspectRatio}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openVideoInEditor(vid.dataUrl)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Scissors className="w-3 h-3" /> Edit Video
                      </button>
                      {vid.interactionId && engineTier === 'pro' && (
                        <button
                          type="button"
                          onClick={() => {
                            setVideoFollowUpId(vid.interactionId || null);
                            setVideoPrompt('Continue the scene seamlessly: ');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/30 text-purple-700 dark:text-purple-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> Extend
                        </button>
                      )}
                      <a
                        href={vid.dataUrl}
                        download={`nexus_video_${vid.id}.${engineTier === 'free' ? 'webm' : 'mp4'}`}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-cyan-700 dark:text-cyan-300 text-[11px] font-semibold flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" /> Save
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* 3. IMAGE STUDIO                                                       */}
      {/* ===================================================================== */}
      {subTab === 'image' && (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerateStandaloneImage}
            className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl"
          >
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                NeXuS Image Studio
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[10px] text-emerald-700 dark:text-emerald-300">
                  {animationMood}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {engineTier === 'free'
                  ? 'Creates living animated AI vector artwork with fluid motion highlights for $0'
                  : 'Create photorealistic images or edit uploaded photos with Nano Banana (requires paid key)'}
              </p>
            </div>

            <textarea
              value={imagePrompt}
              onChange={e => setImagePrompt(e.target.value)}
              rows={2}
              placeholder="Describe the living artwork or photo you want to create..."
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">Engine</label>
                {engineTier === 'free' ? (
                  <div className="w-full bg-slate-50 dark:bg-slate-900 border border-emerald-500/30 rounded-xl px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
                    NeXuS Free Real-Animation Engine
                  </div>
                ) : (
                  <select
                    value={imageModel}
                    onChange={e => setImageModel(e.target.value as any)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
                  >
                    <option value="gemini-3.1-flash-lite-image">Nano Banana Fast</option>
                    <option value="gemini-nano-banana-3">Nano Banana 3 HD</option>
                  </select>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">Aspect Ratio</label>
                <select
                  value={imageAspect}
                  onChange={e => setImageAspect(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
                >
                  <option value="1:1">1:1 Square</option>
                  <option value="16:9">16:9 Wide</option>
                  <option value="9:16">9:16 Portrait</option>
                  <option value="4:3">4:3 Classic</option>
                  <option value="3:4">3:4 Poster</option>
                  <option value="21:9">21:9 Cinema</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">Quality</label>
                <select
                  value={imageSize}
                  onChange={e => setImageSize(e.target.value as any)}
                  disabled={engineTier === 'free' || imageModel !== 'gemini-nano-banana-3'}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200 disabled:opacity-50"
                >
                  <option value="1K">1K Standard</option>
                  <option value="2K">2K High-Res</option>
                  <option value="4K">4K Ultra</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {engineTier === 'pro' && (
                  <>
                    <input
                      ref={imgFileRef}
                      type="file"
                      accept="image/*"
                      onChange={e => handleFileUpload(e, setImageRef)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => imgFileRef.current?.click()}
                      className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                      <span>{imageRef ? 'Change Reference Image' : 'Upload Reference Image'}</span>
                    </button>
                  </>
                )}
                {imageRef && engineTier === 'pro' && (
                  <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1">
                    <img src={imageRef.preview} alt="Edit ref" className="w-6 h-6 rounded object-cover" />
                    <button
                      type="button"
                      onClick={() => setImageRef(null)}
                      className="text-slate-500 hover:text-rose-500 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={isGeneratingImg || !imagePrompt.trim() || isTimeLocked}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-2 shadow-lg cursor-pointer disabled:opacity-40 ml-auto"
              >
                {isGeneratingImg ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                <span>{isGeneratingImg ? 'Creating Artwork...' : 'Generate Animated Image'}</span>
              </button>
            </div>

            {imageError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 dark:text-rose-400" />
                <span>{imageError}</span>
              </div>
            )}
          </form>

          {imageGallery.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {imageGallery.map(img => (
                <div key={img.id} className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-3 space-y-2.5 shadow-lg">
                  <img src={img.dataUrl} alt={img.prompt} className="w-full rounded-xl object-cover border border-slate-200 dark:border-slate-800" />
                  <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">{img.prompt}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openImageInEditor(img.dataUrl, img.mimeType)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3 h-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (engineTier === 'pro') {
                            const b64 = img.dataUrl.split(',')[1] || '';
                            setVideoRefImage({ base64: b64, mime: img.mimeType, preview: img.dataUrl });
                          }
                          setVideoPrompt(`Animate smoothly with real-animation motion: ${img.prompt}`);
                          setSubTab('video');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-cyan-600/15 hover:bg-cyan-600/25 border border-cyan-500/30 text-cyan-700 dark:text-cyan-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <span>Animate</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                    <a
                      href={img.dataUrl}
                      download={`nexus_image_${img.id}.${img.mimeType.includes('svg') ? 'svg' : 'png'}`}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" /> Save
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* 4. IMAGE & VIDEO EDITOR STUDIO (Feature 10)                           */}
      {/* ===================================================================== */}
      {subTab === 'editor' && (
        <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                NeXuS Image & Video Editor
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Color grade, crop, overlay titles, AI remix images, or trim, speed-ramp, and export videos directly in your browser.
              </p>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditorKind('image')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  editorKind === 'image'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Image Editor</span>
              </button>
              <button
                type="button"
                onClick={() => setEditorKind('video')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  editorKind === 'video'
                    ? 'bg-cyan-600 text-white shadow'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Scissors className="w-3.5 h-3.5" />
                <span>Video Editor</span>
              </button>
            </div>
          </div>

          {editorError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{editorError}</span>
            </div>
          )}

          {editorSuccess && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 shrink-0 text-emerald-500" />
              <span>{editorSuccess}</span>
            </div>
          )}

          {editorKind === 'image' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <input
                ref={editorImgInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadEditorImage}
                className="hidden"
              />

              {/* Live Preview Stage */}
              <div className="lg:col-span-7 space-y-3">
                <div className="bg-slate-950 border border-slate-800 rounded-2xl min-h-[340px] flex items-center justify-center relative overflow-hidden p-4">
                  {editImageSrc ? (
                    <div className="relative max-h-[420px] flex items-center justify-center">
                      <img
                        src={editImageSrc}
                        alt="Edited preview"
                        style={{
                          filter: `brightness(${imgBrightness}%) contrast(${imgContrast}%) saturate(${imgSaturate}%) hue-rotate(${imgHue}deg) blur(${imgBlur}px)`,
                          transform: imgFlipH ? 'scaleX(-1)' : undefined,
                          aspectRatio: imgCropRatio === 'original' ? undefined : imgCropRatio.replace(':', '/'),
                        }}
                        className="max-h-[390px] w-auto object-cover rounded-xl shadow-2xl transition-all"
                      />
                      {imgOverlayText.trim() && (
                        <div
                          style={{ color: imgOverlayColor }}
                          className="absolute bottom-4 left-4 right-4 text-center font-bold text-lg sm:text-xl drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] pointer-events-none"
                        >
                          {imgOverlayText}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-center space-y-3">
                      <ImageIcon className="w-10 h-10 text-slate-600 mx-auto" />
                      <p className="text-xs text-slate-400">Upload any image or click Edit on generated artwork</p>
                      <button
                        type="button"
                        onClick={() => editorImgInputRef.current?.click()}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" /> Choose Image File
                      </button>
                    </div>
                  )}
                </div>

                {editImageSrc && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => editorImgInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" /> Load Another Image
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveEditedImage}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Export Edited PNG
                    </button>
                  </div>
                )}
              </div>

              {/* Image Editor Controls */}
              <div className="lg:col-span-5 space-y-4 bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">Adjustments</span>
                  <button
                    type="button"
                    onClick={() => {
                      setImgBrightness(100);
                      setImgContrast(100);
                      setImgSaturate(110);
                      setImgHue(0);
                      setImgBlur(0);
                      setImgVignette(15);
                      setImgFlipH(false);
                      setImgCropRatio('original');
                    }}
                    className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 text-[11px]">
                  <label className="space-y-1 text-slate-600 dark:text-slate-300">
                    <div className="flex justify-between"><span>Brightness</span><span>{imgBrightness}%</span></div>
                    <input type="range" min={50} max={160} value={imgBrightness} onChange={e => setImgBrightness(Number(e.target.value))} className="w-full accent-emerald-500" />
                  </label>
                  <label className="space-y-1 text-slate-600 dark:text-slate-300">
                    <div className="flex justify-between"><span>Contrast</span><span>{imgContrast}%</span></div>
                    <input type="range" min={50} max={170} value={imgContrast} onChange={e => setImgContrast(Number(e.target.value))} className="w-full accent-emerald-500" />
                  </label>
                  <label className="space-y-1 text-slate-600 dark:text-slate-300">
                    <div className="flex justify-between"><span>Saturation</span><span>{imgSaturate}%</span></div>
                    <input type="range" min={0} max={200} value={imgSaturate} onChange={e => setImgSaturate(Number(e.target.value))} className="w-full accent-emerald-500" />
                  </label>
                  <label className="space-y-1 text-slate-600 dark:text-slate-300">
                    <div className="flex justify-between"><span>Hue Shift</span><span>{imgHue}°</span></div>
                    <input type="range" min={-90} max={90} value={imgHue} onChange={e => setImgHue(Number(e.target.value))} className="w-full accent-emerald-500" />
                  </label>
                  <label className="space-y-1 text-slate-600 dark:text-slate-300">
                    <div className="flex justify-between"><span>Soft Blur</span><span>{imgBlur}px</span></div>
                    <input type="range" min={0} max={8} step={0.5} value={imgBlur} onChange={e => setImgBlur(Number(e.target.value))} className="w-full accent-emerald-500" />
                  </label>
                  <label className="space-y-1 text-slate-600 dark:text-slate-300">
                    <div className="flex justify-between"><span>Vignette</span><span>{imgVignette}%</span></div>
                    <input type="range" min={0} max={80} value={imgVignette} onChange={e => setImgVignette(Number(e.target.value))} className="w-full accent-emerald-500" />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={imgCropRatio}
                    onChange={e => setImgCropRatio(e.target.value as any)}
                    className="bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200"
                  >
                    <option value="original">Crop: Original</option>
                    <option value="1:1">Crop: 1:1 Square</option>
                    <option value="16:9">Crop: 16:9 Wide</option>
                    <option value="9:16">Crop: 9:16 Vertical</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setImgFlipH(f => !f)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                      imgFlipH
                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                        : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" /> Flip
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex-1 relative">
                    <TypeIcon className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      value={imgOverlayText}
                      onChange={e => setImgOverlayText(e.target.value)}
                      placeholder="Add text watermark or title..."
                      className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <input
                    type="color"
                    value={imgOverlayColor}
                    onChange={e => setImgOverlayColor(e.target.value)}
                    title="Text Color"
                    className="w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent"
                  />
                </div>

                {/* AI Edit / Remix Prompt */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <label className="block text-[11px] font-bold uppercase text-indigo-600 dark:text-cyan-300">
                    AI Edit & Remix Prompt ({engineTier === 'free' ? '$0 Free AI' : 'Pro Nano Banana'})
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={imgAiRemixPrompt}
                      onChange={e => setImgAiRemixPrompt(e.target.value)}
                      placeholder="e.g. Change background to glowing cyberpunk city at night"
                      className="flex-1 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={handleAiRemixImage}
                      disabled={isRemixingImg || !imgAiRemixPrompt.trim()}
                      className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
                    >
                      {isRemixingImg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                      <span>AI Edit</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <input
                ref={editorVidInputRef}
                type="file"
                accept="video/*"
                onChange={handleUploadEditorVideo}
                className="hidden"
              />

              <div className="lg:col-span-7 space-y-3">
                <div className="bg-slate-950 border border-slate-800 rounded-2xl min-h-[340px] flex items-center justify-center relative overflow-hidden">
                  {editVideoSrc ? (
                    <div className="w-full relative">
                      <video
                        ref={editorVideoPlayerRef}
                        src={editVideoSrc}
                        controls
                        playsInline
                        onLoadedMetadata={e => {
                          const dur = Math.round((e.currentTarget.duration || 8) * 10) / 10;
                          setVideoDurationSec(dur);
                          setTrimStartSec(0);
                          setTrimEndSec(dur);
                        }}
                        style={{
                          filter: VIDEO_FILTER_PRESETS[vidFilterKey]?.css || 'none',
                        }}
                        className="w-full max-h-[400px] bg-black"
                      />
                      {vidOverlayText.trim() && (
                        <div className="absolute bottom-14 left-4 right-4 text-center pointer-events-none">
                          <span className="px-3 py-1 rounded-lg bg-black/75 text-white font-bold text-sm">
                            {vidOverlayText}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-center space-y-3 p-6">
                      <Film className="w-10 h-10 text-slate-600 mx-auto" />
                      <p className="text-xs text-slate-400">Upload a video clip or open any video from Video Generator</p>
                      <button
                        type="button"
                        onClick={() => editorVidInputRef.current?.click()}
                        className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" /> Choose Video File
                      </button>
                    </div>
                  )}
                </div>

                {editVideoSrc && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => editorVidInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" /> Load Another Video
                    </button>
                    <div className="flex items-center gap-2">
                      {vidRenderProgress && (
                        <span className="text-xs text-cyan-700 dark:text-cyan-300 flex items-center gap-1">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          {vidRenderProgress}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleRenderEditedVideo}
                        disabled={isRenderingEditedVideo}
                        className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg cursor-pointer disabled:opacity-40"
                      >
                        {isRenderingEditedVideo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Scissors className="w-3.5 h-3.5" />}
                        <span>Export Edited Video (.webm)</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 space-y-4 bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Trim, Speed & Color Grade
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1 text-slate-600 dark:text-slate-300">
                    <span className="text-[11px] font-semibold">Trim Start ({trimStartSec}s)</span>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0.5, (videoDurationSec || 10) - 0.5)}
                      step={0.5}
                      value={trimStartSec}
                      onChange={e => setTrimStartSec(Math.min(Number(e.target.value), trimEndSec - 0.5))}
                      className="w-full accent-cyan-500"
                    />
                  </label>
                  <label className="space-y-1 text-slate-600 dark:text-slate-300">
                    <span className="text-[11px] font-semibold">Trim End ({trimEndSec}s)</span>
                    <input
                      type="range"
                      min={0.5}
                      max={Math.max(1, videoDurationSec || 10)}
                      step={0.5}
                      value={trimEndSec}
                      onChange={e => setTrimEndSec(Math.max(Number(e.target.value), trimStartSec + 0.5))}
                      className="w-full accent-cyan-500"
                    />
                  </label>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                    Playback Speed ({vidSpeed}x)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map(sp => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => {
                          setVidSpeed(sp);
                          if (editorVideoPlayerRef.current) editorVideoPlayerRef.current.playbackRate = sp;
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer border ${
                          vidSpeed === sp
                            ? 'bg-cyan-600 text-white border-cyan-500'
                            : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {sp}x
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                    Color Mood Filter
                  </label>
                  <select
                    value={vidFilterKey}
                    onChange={e => setVidFilterKey(e.target.value)}
                    className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
                  >
                    {Object.entries(VIDEO_FILTER_PRESETS).map(([k, info]) => (
                      <option key={k} value={k}>{info.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                    Video Caption / Subtitle Overlay
                  </label>
                  <input
                    type="text"
                    value={vidOverlayText}
                    onChange={e => setVidOverlayText(e.target.value)}
                    placeholder="e.g. Directed in NeXuS Studio"
                    className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* 4b. VOICE GENERATOR STUDIO                                            */}
      {/* ===================================================================== */}
      {subTab === 'voice' && (
        <VoiceGeneratorStudio
          isTimeLocked={isTimeLocked}
          onOpenParentalControls={onOpenParentalControls}
          defaultVoice={defaultVoice}
        />
      )}

      {/* ===================================================================== */}
      {/* 4c. MUSIC GENERATOR STUDIO (Lyria 4 & 3.5)                            */}
      {/* ===================================================================== */}
      {subTab === 'music' && (
        <MusicGeneratorStudio
          isTimeLocked={isTimeLocked}
          onOpenParentalControls={onOpenParentalControls}
        />
      )}

      {/* ===================================================================== */}
      {/* 4d. AUDIO TRANSCRIBER STUDIO (Live & File)                            */}
      {/* ===================================================================== */}
      {subTab === 'transcribe' && (
        <AudioTranscriberStudio
          isTimeLocked={isTimeLocked}
          onOpenParentalControls={onOpenParentalControls}
        />
      )}

      {/* ===================================================================== */}
      {/* 5. SAVED VIDEOS, IMAGES & VOICES GALLERY TAB                          */}
      {/* ===================================================================== */}
      {subTab === 'saved' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <FolderHeart className="w-4 h-4 text-fuchsia-500 dark:text-fuchsia-400" />
                  <span>Stored Videos, Images & Voices</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Every video, movie, image, and generated voice clip across Studio and Omni Lab is stored here persistently on your device.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
                  {(
                    [
                      { id: 'all', label: `All (${savedLibraryItems.length})` },
                      {
                        id: 'video',
                        label: `Videos (${savedLibraryItems.filter(i => i.kind === 'video').length})`,
                      },
                      {
                        id: 'image',
                        label: `Images (${savedLibraryItems.filter(i => i.kind === 'image').length})`,
                      },
                      {
                        id: 'audio',
                        label: `Voices (${savedLibraryItems.filter(i => i.kind === 'audio').length})`,
                      },
                    ] as const
                  ).map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSavedFilter(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        savedFilter === tab.id
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void refreshSavedLibrary()}
                  disabled={isLoadingLibrary}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLibrary ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>

                {savedLibraryItems.length > 0 && (
                  confirmClearLibrary ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await clearMediaLibrary();
                          setConfirmClearLibrary(false);
                          await refreshSavedLibrary();
                        }}
                        className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        Confirm Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearLibrary(false)}
                        className="px-2.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearLibrary(true)}
                      className="px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Library</span>
                    </button>
                  )
                )}
              </div>
            </div>

            {savedLibraryItems.filter(item => savedFilter === 'all' || item.kind === savedFilter).length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/50 p-10 text-center space-y-4">
                <FolderHeart className="w-10 h-10 text-slate-400 dark:text-slate-500 mx-auto" />
                <div className="space-y-1 max-w-md mx-auto">
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    No stored media items yet
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Create a video clip, voice recording, or artwork image — it will appear here automatically and remain saved across visits.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSubTab('voice')}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>Open Voice Generator</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubTab('video')}
                    className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>Open Video Generator</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubTab('image')}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Open Image Studio</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {savedLibraryItems
                  .filter(item => savedFilter === 'all' || item.kind === savedFilter)
                  .map(item => (
                    <div
                      key={item.id}
                      className="bg-slate-50 dark:bg-[#0b1122] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between shadow-md"
                    >
                      <div className="relative bg-black aspect-video flex items-center justify-center overflow-hidden">
                        {item.kind === 'video' ? (
                          <video
                            src={item.url}
                            controls
                            playsInline
                            className="w-full h-full object-contain bg-black"
                          />
                        ) : item.kind === 'audio' ? (
                          <div className="w-full h-full bg-slate-950 p-4 flex flex-col items-center justify-center gap-3">
                            <div className="w-11 h-11 rounded-full bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
                              <Volume2 className="w-5 h-5 text-cyan-400" />
                            </div>
                            <audio src={item.url} controls className="w-full max-w-[280px]" />
                          </div>
                        ) : (
                          <img
                            src={item.url}
                            alt={item.title}
                            className="w-full h-full object-contain bg-slate-950"
                          />
                        )}
                      </div>

                      <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                                item.kind === 'video'
                                  ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30'
                                  : item.kind === 'audio'
                                    ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30'
                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                              }`}
                            >
                              {item.kind === 'video' ? 'Video' : item.kind === 'audio' ? 'Voice WAV' : 'Image'}
                            </span>
                            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                              {new Date(item.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                            {item.prompt}
                          </p>
                        </div>

                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-1.5">
                          {item.kind !== 'audio' ? (
                            <button
                              type="button"
                              onClick={() =>
                                item.kind === 'video'
                                  ? openVideoInEditor(item.url)
                                  : openImageInEditor(item.url, item.mimeType)
                              }
                              className="px-2.5 py-1 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Scissors className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[140px]">
                              {item.model || 'Gemini TTS'}
                            </span>
                          )}

                          <div className="flex items-center gap-1.5">
                            <a
                              href={item.url}
                              download={`${item.title.replace(/[^a-zA-Z0-9_-]/g, '_') || item.id}.${
                                item.kind === 'video'
                                  ? item.mimeType.includes('mp4')
                                    ? 'mp4'
                                    : 'webm'
                                  : item.kind === 'audio'
                                    ? 'wav'
                                    : item.mimeType.includes('svg')
                                      ? 'svg'
                                      : 'png'
                              }`}
                              className="px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-indigo-700 dark:text-cyan-300 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                            >
                              <Download className="w-3 h-3" />
                              <span>Save</span>
                            </a>

                            <button
                              type="button"
                              onClick={async () => {
                                await deleteMediaFromLibrary(item.id);
                                await refreshSavedLibrary();
                              }}
                              title="Remove from Saved Gallery"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
