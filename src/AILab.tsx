import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Plus, MessageSquare, Trash2, Send, Loader2, Sparkles, Bot, User,
  MessageCircle, CloudOff, ShieldAlert, LogIn, CheckCircle2,
  Mic, Square, Volume2, VolumeX, AudioLines, X,
  Globe, Paperclip, ImagePlus, Search, Pencil, Check, Download,
  Lock, Clock, ExternalLink, Wand2, RotateCcw, Palette, Sun, Moon, WifiOff, Cpu, KeyRound,
  Smile, ArrowUp, SlidersHorizontal, Copy, Link2, Code2, Plug, PanelLeft, Hand, Move,
  MoreVertical, UserCheck, Brain, Bookmark, GitBranch, ThumbsUp, ThumbsDown,
  EyeOff, FileText, ChevronDown, Columns2, Share2, ShieldCheck, Music
} from 'lucide-react';
import {
  VoiceStudioModal,
  VoiceSettings,
  GeminiVoiceName
} from './components/VoiceStudioModal';
import { MarkdownMessage } from './components/MarkdownMessage';
import { CanvasDraftPanel } from './components/CanvasDraftPanel';
import {
  THINKING_LEVEL_MIN,
  THINKING_LEVEL_MAX,
  THINKING_LEVEL_STEP,
  THINKING_PRESETS,
  BUILTIN_PERSONAS,
  MODIFY_RESPONSE_OPTIONS,
  clampThinkingLevel,
  getThinkingLevelMeta,
  buildFollowUpSuggestions,
  SavedPersona,
} from './utils/chatHelpers';
import { buildActiveMemoryPromptBlock } from './utils/encryptedMemory';
import {
  SLASH_COMMANDS,
  parseSlashCommand,
  forgeStudioImagePrompt,
  IMAGE_REMIX_CHIPS,
  CONVERSATION_LANGUAGES,
  ConversationLangCode,
} from './utils/promptForge';
import {
  loadDailyQuota,
  incrementImageUsage,
  incrementTextUsage,
  isImageQuotaReached,
  DailyQuotaState,
} from './utils/quotaTracker';
import { exportNexusShareCard } from './utils/shareCard';
import { InlineCodePreview, extractRunnableHtmlSnippet } from './components/InlineCodePreview';
import {
  NexusThinkingStatus,
  ThinkingStatusMode,
  detectThinkingMode,
  getMoodForThinkingMode,
} from './components/NexusThinkingStatus';
import { ChatDocumentCard } from './components/ChatDocumentCard';
import { SunoAudioCard } from './components/SunoAudioCard';
import {
  SunoTrack,
  isSunoErrorStatus,
  isSunoTerminalStatus,
  pollSunoStatus,
  saveTracksToMusicVault,
  startSunoGeneration,
} from './utils/sunoMusic';
import {
  BOT_THEME_META,
  BOTS_UPDATED_EVENT,
  NexusBot,
  loadActiveBotId,
  loadAllBots,
  saveActiveBotId,
} from './utils/nexusBots';
import {
  DocumentFormat,
  DocumentIntent,
  GeneratedDocMeta,
  buildDocumentBlob,
  buildDocumentFilename,
  buildDocumentPromptInstruction,
  createDocumentMetaAndBlob,
  detectDocumentIntent,
  extractDocumentTitle,
  triggerBlobDownload,
} from './utils/documentGenerator';
import { NexusCustomizeModal } from './components/NexusCustomizeModal';
import { BubbleFrameEmblem, getSuggestedBubbleFrame } from './components/ChatBubbleFrame';
import {
  NexusCustomRule,
  NexusSystemConnector,
  CustomUploadedBubbleFrame,
  CHAT_BACKGROUNDS_13,
  CHAT_FILTERS_40,
  loadCustomRules,
  saveCustomRules,
  loadSystemConnectors,
  saveSystemConnectors,
  SYSTEM_CONNECTORS_UPDATED_EVENT,
  loadCustomBubbleFrames,
  saveCustomBubbleFrames,
  buildCustomInstructionPrompt,
  getBubbleFrameStorageKey,
  getChatFilterStorageKey,
  getChatBgStorageKey,
  getCustomChatBgImageKey,
} from './data/nexusCustomization';
import { saveMediaToLibrary } from './utils/mediaLibraryDb';
import { AgeProfile, formatCountdown } from './components/AgeGateParentalModal';
import { acquireMicrophoneWithFallback } from './utils/audioDevice';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  doc,
  query,
  where,
  onSnapshot,
  writeBatch,
  updateDoc,
  serverTimestamp,
  getDocs,
  getDocsFromServer,
  Timestamp
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from './firebase';

interface GroundingSource {
  title: string;
  uri: string;
}

interface PendingAttachment {
  id: string;
  name: string;
  mimeType: string;
  data: string; // base64 without data: prefix
  previewUrl?: string;
}

interface AgentSlotConfig {
  slot: number;
  name: string;
  provider: 'nexus' | 'gemini' | 'openai' | 'anthropic' | 'groq' | 'xai' | 'openrouter' | 'huggingface';
  apiKey: string;
  persona: string;
  verified?: boolean;
  note?: string;
}

interface AgentReplyItem {
  slot: number;
  agentName: string;
  provider: string;
  text: string;
  ok?: boolean;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
  seq?: number;
  sources?: GroundingSource[];
  attachmentNames?: string[];
  imageDataUrl?: string;
  imagePrompt?: string;
  generatedDoc?: GeneratedDocMeta;
  agentResponses?: AgentReplyItem[];
  sunoTaskId?: string;
  sunoTracks?: SunoTrack[];
  sunoPending?: boolean;
  sunoStatus?: string;
  sunoError?: string;
}

interface ChatSession {
  id: string;
  title: string;
  updatedAt: number;
  messages: ChatMessage[];
}

export type ChatBubbleStyle = 'classic' | 'multibubble' | 'glass' | 'minimal';

interface AILabProps {
  firebaseUser?: FirebaseUser | null;
  authReady?: boolean;
  isCloudConnected?: boolean;
  syncTriggerCount?: number;
  onSyncComplete?: () => void;
  onOpenSecurity?: () => void;
  ageProfile?: AgeProfile | null;
  isTimeLocked?: boolean;
  remainingSeconds?: number;
  inBedtimeLock?: boolean;
  onOpenParentalControls?: () => void;
  themeMode?: 'dark' | 'light';
  onChangeThemeMode?: (mode: 'dark' | 'light') => void;
  jarvisHudOpen?: boolean;
  onToggleJarvisHud?: () => void;
  onOpenBots?: () => void;
  onOpenMusic?: () => void;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const GUEST_STORAGE_KEY = 'nexus_chat_sessions_guest';

function getStorageKey(uid: string | null): string {
  return uid ? `nexus_chat_sessions_${uid}` : GUEST_STORAGE_KEY;
}

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  if (cleaned && VALID_ID_REGEX.test(cleaned)) return cleaned;
  return `${fallbackPrefix}_${Date.now()}`;
}

function sanitizeTitle(raw: string): string {
  const trimmed = raw.trim().slice(0, 120);
  return trimmed.length > 0 ? trimmed : 'New Conversation';
}

function summarizeLocalIdeaTitle(raw: string): string {
  const cleaned = raw
    .replace(/^(please|can you|could you|help me|how to|i want to|tell me about)\s+/i, '')
    .replace(/[*`"'#]/g, '')
    .trim();
  if (!cleaned) return 'New NeXuS Idea';
  const words = cleaned.split(/\s+/).slice(0, 6);
  const titled = words
    .map(w => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
  return sanitizeTitle(titled);
}

function sanitizeMessageText(raw: string): string {
  const sliced = raw.slice(0, 32000);
  return sliced.trim().length > 0 ? sliced : '...';
}

function extractCopyablesFromMessage(
  text: string,
  sources?: GroundingSource[]
): { codeToCopy: string; linkToCopy: string } {
  const fencedMatches: string[] = [];
  const fenceRegex = /```(?:[a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  while ((m = fenceRegex.exec(text)) !== null) {
    if (m[1]?.trim()) fencedMatches.push(m[1].replace(/\n$/, ''));
  }

  let codeToCopy = fencedMatches.join('\n\n').trim();
  if (!codeToCopy) {
    const inlineMatches: string[] = [];
    const inlineRegex = /`([^`\n]{2,})`/g;
    while ((m = inlineRegex.exec(text)) !== null) {
      if (m[1]?.trim()) inlineMatches.push(m[1].trim());
    }
    if (inlineMatches.length > 0) {
      codeToCopy = inlineMatches[0];
    }
  }

  const mdLinkMatch = /\[[^\]]+\]\((https?:\/\/[^\s)]+)\)/.exec(text);
  const rawUrlMatch = /(https?:\/\/[^\s)>\]"']+)/.exec(text);
  const linkToCopy = (
    mdLinkMatch?.[1] ||
    rawUrlMatch?.[1] ||
    sources?.[0]?.uri ||
    ''
  ).trim();

  return { codeToCopy, linkToCopy };
}

function parseSystemActionDirective(rawText: string): {
  displayText: string;
  action?: { connectorId: string; payload: Record<string, any> };
} {
  const markerRegex = /\[NEXUS_SYSTEM_ACTION:(\{[\s\S]*?\})\]/;
  const match = markerRegex.exec(rawText);
  if (!match) {
    return { displayText: rawText };
  }
  const cleanText = rawText.replace(markerRegex, '').trim();
  try {
    const parsed = JSON.parse(match[1]);
    if (parsed && typeof parsed.connectorId === 'string') {
      return {
        displayText: cleanText || 'System action prepared:',
        action: {
          connectorId: parsed.connectorId,
          payload: typeof parsed.payload === 'object' && parsed.payload ? parsed.payload : {},
        },
      };
    }
  } catch {
    // fallback cleanly
  }
  return { displayText: cleanText || rawText };
}

function createWelcomeMessage(idSuffix?: string | number): ChatMessage {
  return {
    id: sanitizeId(`msg_welcome_${idSuffix ?? Date.now()}`, 'msg'),
    role: 'model',
    text: 'Hey there! 👋 Ready whenever you are—type a question, tap the mic, or fire a quick vibe below! ✨',
    timestamp: Date.now(),
    seq: 0,
  };
}

function createDefaultSession(): ChatSession {
  return {
    id: `session_${Date.now()}`,
    title: 'New Conversation',
    updatedAt: Date.now(),
    messages: [createWelcomeMessage(Date.now())],
  };
}

function loadSessionsFromStorage(key: string): ChatSession[] {
  const raw = localStorage.getItem(key) || (key === GUEST_STORAGE_KEY ? localStorage.getItem('nexus_chat_sessions') : null);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    } catch (e) {
      console.error('Failed to parse sessions:', e);
    }
  }
  return [createDefaultSession()];
}

function hintAgentProviderFromKey(
  rawKey: string,
  slot: number
): Pick<AgentSlotConfig, 'name' | 'provider' | 'note'> {
  const k = rawKey.trim();
  if (!k) {
    const defaultNames = ['NeXuS Omni AI', 'NeXuS Architect AI', 'NeXuS Research AI', 'NeXuS Creative AI'];
    return {
      name: defaultNames[(slot - 1) % defaultNames.length],
      provider: 'nexus',
      note: 'Built-in NeXuS host engine',
    };
  }
  if (k.startsWith('sk-ant-')) {
    return { provider: 'anthropic', name: 'Claude (Anthropic)', note: 'Detected Anthropic Claude key' };
  }
  if (k.startsWith('gsk_')) {
    return { provider: 'groq', name: 'Groq LPU AI', note: 'Detected Groq ultra-fast LPU key' };
  }
  if (k.startsWith('xai-')) {
    return { provider: 'xai', name: 'Grok (xAI)', note: 'Detected xAI Grok key' };
  }
  if (k.startsWith('sk-or-')) {
    return { provider: 'openrouter', name: 'OpenRouter Multi-AI', note: 'Detected OpenRouter API key' };
  }
  if (k.startsWith('hf_')) {
    return { provider: 'huggingface', name: 'Hugging Face AI', note: 'Detected Hugging Face token' };
  }
  if (k.startsWith('sk-')) {
    return { provider: 'openai', name: 'ChatGPT (OpenAI)', note: 'Detected OpenAI GPT key' };
  }
  if (k.startsWith('AIza') || k.startsWith('AQ.')) {
    return { provider: 'gemini', name: 'Gemini AI (Custom Key)', note: 'Detected Google Gemini key' };
  }
  return { provider: 'gemini', name: 'Custom Connected AI', note: 'Custom API key attached' };
}

function parseMultiAgentText(text: string): AgentReplyItem[] | undefined {
  if (!text || !text.includes('\n\n---\n\n')) return undefined;
  const parts = text.split('\n\n---\n\n');
  if (parts.length < 2 || parts.length > 4) return undefined;
  const parsed: AgentReplyItem[] = [];
  for (let i = 0; i < parts.length; i++) {
    const match = parts[i].match(/^\[([^\]]+)\]\n([\s\S]*)$/);
    if (!match) return undefined;
    parsed.push({
      slot: i + 1,
      agentName: match[1].trim(),
      provider: 'ai',
      text: match[2].trim(),
      ok: true,
    });
  }
  return parsed.length >= 2 ? parsed : undefined;
}

function toMillis(ts: unknown, fallback: number): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'number') return ts;
  if (ts && typeof (ts as { toMillis?: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

export default function AILab({
  firebaseUser = null,
  authReady = true,
  isCloudConnected = true,
  syncTriggerCount = 0,
  onSyncComplete,
  onOpenSecurity,
  ageProfile = null,
  isTimeLocked = false,
  remainingSeconds = Infinity,
  inBedtimeLock = false,
  onOpenParentalControls,
  themeMode = 'dark',
  onChangeThemeMode,
  jarvisHudOpen: externalJarvisHudOpen,
  onToggleJarvisHud,
  onOpenBots,
  onOpenMusic,
}: AILabProps) {
  const isOnline = useOnlineStatus();
  const uid = firebaseUser?.uid || null;
  const canUseCloudSync = Boolean(
    authReady && isCloudConnected && isOnline && firebaseUser && firebaseUser.emailVerified
  );

  const [sessions, setSessions] = useState<ChatSession[]>(() =>
    loadSessionsFromStorage(getStorageKey(uid))
  );

  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    const initial = loadSessionsFromStorage(getStorageKey(uid));
    return initial[0]?.id || `session_${Date.now()}`;
  });

  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [showMobileSidebar, setShowMobileSidebar] = useState(false);
  const [isCloudSyncing, setIsCloudSyncing] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  // Search, Rename, Edit Message, Theme & Bubble Lab, Image Studio State
  const [chatSearchQuery, setChatSearchQuery] = useState('');
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editingTitleValue, setEditingTitleValue] = useState('');
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgText, setEditingMsgText] = useState('');
  const [showThemeLab, setShowThemeLab] = useState(false);
  const [showChatToolsMenu, setShowChatToolsMenu] = useState(false);
  const chatToolsMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showChatToolsMenu) return;
    const onOutside = (e: MouseEvent) => {
      if (chatToolsMenuRef.current && !chatToolsMenuRef.current.contains(e.target as Node)) {
        setShowChatToolsMenu(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [showChatToolsMenu]);

  // J.A.R.V.I.S. Spatial Hand-Movable Chat State (synced with global App-wide JarvisHandHud)
  const [localJarvisHudOpen, setLocalJarvisHudOpen] = useState(false);
  const jarvisHudOpen = externalJarvisHudOpen ?? localJarvisHudOpen;
  const toggleJarvisHud = useCallback(() => {
    if (onToggleJarvisHud) {
      onToggleJarvisHud();
    } else {
      setLocalJarvisHudOpen(prev => !prev);
    }
  }, [onToggleJarvisHud]);

  const [jarvisGrabbedMsgId, setJarvisGrabbedMsgId] = useState<string | null>(null);
  const [chatOffsets, setChatOffsets] = useState<Record<string, { x: number; y: number; z: number }>>({});
  const jarvisZCounterRef = useRef<number>(30);
  const chatScrollContainerRef = useRef<HTMLDivElement | null>(null);

  const handleMoveChat = useCallback((msgId: string, dx: number, dy: number) => {
    jarvisZCounterRef.current += 1;
    const nextZ = jarvisZCounterRef.current;
    setChatOffsets(prev => {
      const curr = prev[msgId] || { x: 0, y: 0, z: nextZ };
      const clampX = Math.max(-520, Math.min(520, curr.x + dx));
      const clampY = Math.max(-520, Math.min(520, curr.y + dy));
      return {
        ...prev,
        [msgId]: { x: clampX, y: clampY, z: nextZ },
      };
    });
  }, []);

  const handleResetChatPositions = useCallback(() => {
    setChatOffsets({});
    setJarvisGrabbedMsgId(null);
  }, []);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('nexus-jarvis-moved-count', { detail: Object.keys(chatOffsets).length }));
  }, [chatOffsets]);

  useEffect(() => {
    const onMoveEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ msgId?: string; dx?: number; dy?: number }>).detail;
      if (detail?.msgId && typeof detail.dx === 'number' && typeof detail.dy === 'number') {
        handleMoveChat(detail.msgId, detail.dx, detail.dy);
      }
    };
    const onResetEvent = () => handleResetChatPositions();
    const onGrabEvent = (ev: Event) => {
      const msgId = (ev as CustomEvent<string | null>).detail ?? null;
      setJarvisGrabbedMsgId(msgId);
    };
    window.addEventListener('nexus-jarvis-move-chat', onMoveEvent);
    window.addEventListener('nexus-jarvis-reset-chats', onResetEvent);
    window.addEventListener('nexus-jarvis-grab-change', onGrabEvent);
    return () => {
      window.removeEventListener('nexus-jarvis-move-chat', onMoveEvent);
      window.removeEventListener('nexus-jarvis-reset-chats', onResetEvent);
      window.removeEventListener('nexus-jarvis-grab-change', onGrabEvent);
    };
  }, [handleMoveChat, handleResetChatPositions]);

  const handleStartPointerDragChat = useCallback(
    (msgId: string, e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setJarvisGrabbedMsgId(msgId);
      let lastX = e.clientX;
      let lastY = e.clientY;

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - lastX;
        const dy = ev.clientY - lastY;
        lastX = ev.clientX;
        lastY = ev.clientY;
        handleMoveChat(msgId, dx, dy);
      };

      const onUp = () => {
        setJarvisGrabbedMsgId(null);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [handleMoveChat]
  );

  const [bubbleStyle, setBubbleStyle] = useState<ChatBubbleStyle>(() => {
    const saved = localStorage.getItem('nexus_bubble_style');
    if (saved === 'multibubble' || saved === 'glass' || saved === 'minimal' || saved === 'classic') {
      return saved;
    }
    return 'classic';
  });
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [showNanoBanana, setShowNanoBanana] = useState(false);
  const [nanoModel, setNanoModel] = useState<
    | 'free-animator'
    | 'cloudflare-flux'
    | 'cloudflare-lightning'
    | 'cloudflare-sdxl'
    | 'gemini-3.1-flash-lite-image'
    | 'gemini-nano-banana-3'
  >('free-animator');
  const [nanoAspectRatio, setNanoAspectRatio] = useState<'1:1' | '16:9' | '9:16' | '4:3'>('1:1');
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [activeThinkingMode, setActiveThinkingMode] = useState<ThinkingStatusMode>('thinking');
  const [cfImageStatus, setCfImageStatus] = useState<{ configured: boolean; note?: string } | null>(null);
  const [promptForgeEnabled, setPromptForgeEnabled] = useState<boolean>(true);
  const [dailyQuota, setDailyQuota] = useState<DailyQuotaState>(() => loadDailyQuota());
  const [quotaFallbackPrompt, setQuotaFallbackPrompt] = useState<string | null>(null);
  const [chatLang, setChatLang] = useState<ConversationLangCode>(() => {
    try {
      const saved = localStorage.getItem('nexus_chat_lang');
      if (CONVERSATION_LANGUAGES.some(l => l.code === saved)) {
        return saved as ConversationLangCode;
      }
    } catch {
      // ignore storage errors
    }
    return 'en';
  });
  const [compareState, setCompareState] = useState<{
    open: boolean;
    loading: boolean;
    prompt: string;
    fastText: string;
    deepText: string;
    fastError: string;
    deepError: string;
  }>({
    open: false,
    loading: false,
    prompt: '',
    fastText: '',
    deepText: '',
    fastError: '',
    deepError: '',
  });
  const [cardNotice, setCardNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('nexus_chat_lang', chatLang);
    } catch {
      // ignore
    }
  }, [chatLang]);

  // Thinking Level 1.0 → 5.5 (step 0.5)
  const [thinkingLevelNum, setThinkingLevelNum] = useState<number>(() => {
    try {
      const raw = Number(localStorage.getItem('nexus_thinking_level_num'));
      return Number.isFinite(raw) && raw >= 1.0 && raw <= 5.5 ? clampThinkingLevel(raw) : 2.5;
    } catch {
      return 2.5;
    }
  });
  const [showThinkingPopover, setShowThinkingPopover] = useState(false);
  const thinkingPopoverRef = useRef<HTMLDivElement | null>(null);

  // Full Chat Features: Temporary Chat, Personas, Pins, Feedback, Modify Menu, Canvas Panel
  const [tempChatMode, setTempChatMode] = useState(false);
  const [activePersonaId, setActivePersonaId] = useState<string>(() => {
    try {
      return localStorage.getItem('nexus_active_persona_id') || 'default';
    } catch {
      return 'default';
    }
  });
  const [allBots, setAllBots] = useState<NexusBot[]>(() => loadAllBots());
  const [activeBotId, setActiveBotId] = useState<string | null>(() => loadActiveBotId());
  const activeBot = activeBotId ? allBots.find(b => b.id === activeBotId) || null : null;
  const sunoPollTimersRef = useRef<number[]>([]);

  useEffect(() => {
    const syncBots = () => setAllBots(loadAllBots());
    const syncActiveBot = () => setActiveBotId(loadActiveBotId());
    window.addEventListener(BOTS_UPDATED_EVENT, syncBots);
    window.addEventListener('nexus-active-bot-changed', syncActiveBot);
    return () => {
      window.removeEventListener(BOTS_UPDATED_EVENT, syncBots);
      window.removeEventListener('nexus-active-bot-changed', syncActiveBot);
      sunoPollTimersRef.current.forEach(t => window.clearTimeout(t));
      sunoPollTimersRef.current = [];
    };
  }, []);
  const [customPersonas, setCustomPersonas] = useState<SavedPersona[]>(() => {
    try {
      const raw = localStorage.getItem('nexus_custom_personas');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [showPersonasModal, setShowPersonasModal] = useState(false);
  const [newPersonaName, setNewPersonaName] = useState('');
  const [newPersonaInstruction, setNewPersonaInstruction] = useState('');
  const [pinnedMsgIds, setPinnedMsgIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`nexus_pinned_msgs_${uid || 'guest'}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [showPinnedModal, setShowPinnedModal] = useState(false);
  const [msgFeedback, setMsgFeedback] = useState<Record<string, 'up' | 'down'>>(() => {
    try {
      const raw = localStorage.getItem('nexus_msg_feedback');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [openModifyMenuFor, setOpenModifyMenuFor] = useState<string | null>(null);
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [canvasTitle, setCanvasTitle] = useState('Untitled Draft');
  const [canvasContent, setCanvasContent] = useState('');

  // Ephemeral Chat Lab Multi-Agent Arena (Up to 4 AI Agents, RAM-only — never saved to localStorage/Firestore)
  const [agenticMode, setAgenticMode] = useState(false);
  const [activeAgentCount, setActiveAgentCount] = useState<1 | 2 | 3 | 4>(2);
  const [agentSlots, setAgentSlots] = useState<AgentSlotConfig[]>([
    {
      slot: 1,
      name: 'NeXuS Omni AI',
      provider: 'nexus',
      apiKey: '',
      persona: 'Balanced primary executive assistant & clear explainer.',
      verified: true,
      note: 'Built-in NeXuS host engine',
    },
    {
      slot: 2,
      name: 'NeXuS Coder AI',
      provider: 'nexus',
      apiKey: '',
      persona: 'Direct, code-first technical problem solver & engineer.',
      verified: true,
      note: 'Paste any API key to auto-detect another AI (ChatGPT, Claude, Groq, Gemini, Grok)',
    },
    {
      slot: 3,
      name: 'NeXuS Architect AI',
      provider: 'nexus',
      apiKey: '',
      persona: 'Systems architect comparing trade-offs, edge cases, and design.',
      verified: true,
      note: 'Optional 3rd AI slot',
    },
    {
      slot: 4,
      name: 'NeXuS Security AI',
      provider: 'nexus',
      apiKey: '',
      persona: 'Security, debugging, and verification specialist.',
      verified: true,
      note: 'Optional 4th AI slot',
    },
  ]);
  const [detectingSlot, setDetectingSlot] = useState<number | null>(null);
  const [showAgenticModal, setShowAgenticModal] = useState(false);

  // Voice Input & Read-Aloud TTS State
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(() => {
    try {
      const saved = localStorage.getItem('nexus_voice_settings');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return {
      voiceName: 'Kore',
      voiceStyle: '',
      useVoiceDesign: false,
      autoSpeak: false,
    };
  });
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [loadingTtsId, setLoadingTtsId] = useState<string | null>(null);
  const [previewingVoice, setPreviewingVoice] = useState<string | null>(null);
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [isMicLocked, setIsMicLocked] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // TikTok-inspired NeXuS Interactive Creator Chat Box & Message Reactions (local UI state only)
  const [showStickerTray, setShowStickerTray] = useState(false);
  const [openReactionPickerFor, setOpenReactionPickerFor] = useState<string | null>(null);
  const [msgReactions, setMsgReactions] = useState<Record<string, string[]>>(() => {
    try {
      const saved = localStorage.getItem(`nexus_msg_reactions_${uid || 'guest'}`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Customize NeXuS Studio (Custom AI Rules Chat Box, 12 Suggested + Uploaded Bubbles, 13 Backgrounds, 40 Filters, System Connector)
  const [showCustomizeModal, setShowCustomizeModal] = useState(false);
  const [customizeInitialTab, setCustomizeInitialTab] = useState<'rules' | 'bubbles' | 'backgrounds' | 'filters' | 'systems'>('rules');
  const [customRules, setCustomRules] = useState<NexusCustomRule[]>(() => loadCustomRules(uid));
  const [systemConnectors, setSystemConnectors] = useState<NexusSystemConnector[]>(() => loadSystemConnectors(uid));
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [systemActionStatus, setSystemActionStatus] = useState<
    Record<string, { busy: boolean; ok?: boolean; label?: string; preview?: string }>
  >({});
  const [customBubbleFrames, setCustomBubbleFrames] = useState<CustomUploadedBubbleFrame[]>(() => loadCustomBubbleFrames(uid));
  const [selectedBubbleFrameId, setSelectedBubbleFrameId] = useState<string>(() => {
    try {
      return localStorage.getItem(getBubbleFrameStorageKey(uid)) || 'none';
    } catch {
      return 'none';
    }
  });
  const [bubbleApplyMode, setBubbleApplyMode] = useState<'live_all' | 'after_save'>(() => {
    try {
      return localStorage.getItem('nexus_bubble_apply_mode') === 'after_save' ? 'after_save' : 'live_all';
    } catch {
      return 'live_all';
    }
  });
  const [msgBubbleFrames, setMsgBubbleFrames] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem(`nexus_msg_bubble_frames_${uid || 'guest'}`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [selectedBgId, setSelectedBgId] = useState<string>(() => {
    try {
      return localStorage.getItem(getChatBgStorageKey(uid)) || 'default';
    } catch {
      return 'default';
    }
  });
  const [customBgDataUrl, setCustomBgDataUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(getCustomChatBgImageKey(uid)) || '';
    } catch {
      return '';
    }
  });
  const [selectedFilterId, setSelectedFilterId] = useState<string>(() => {
    try {
      return localStorage.getItem(getChatFilterStorageKey(uid)) || 'none';
    } catch {
      return 'none';
    }
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const sessionsRef = useRef<ChatSession[]>(sessions);
  const migratedUidRef = useRef<string | null>(null);
  const prevUidRef = useRef<string | null>(uid);
  const remoteSessionIdsRef = useRef<Set<string>>(new Set());
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const micRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micChunksRef = useRef<Blob[]>([]);
  const micTimerRef = useRef<number | null>(null);
  const discardMicOnStopRef = useRef<boolean>(false);
  const inputElRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  // Helper that updates both React state and sessionsRef synchronously (strip heavy inline images before writing localStorage)
  const persistCompactStorage = useCallback((key: string, nextSessions: ChatSession[]) => {
    try {
      const compact = nextSessions.map(s => ({
        ...s,
        messages: s.messages.map(({ imageDataUrl: _img, ...rest }) => rest),
      }));
      localStorage.setItem(key, JSON.stringify(compact));
    } catch {
      // Ignore quota exceeded on storage
    }
  }, []);

  const updateSessions = useCallback(
    (updater: ChatSession[] | ((prev: ChatSession[]) => ChatSession[])) => {
      setSessions(prev => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        sessionsRef.current = next;
        if (!tempChatMode) {
          persistCompactStorage(getStorageKey(uid), next);
        }
        return next;
      });
    },
    [uid, persistCompactStorage, tempChatMode]
  );

  // Persist Thinking Level, Persona, Pins, Feedback & load Cloudflare Image Engine status
  useEffect(() => {
    try {
      localStorage.setItem('nexus_thinking_level_num', String(thinkingLevelNum));
    } catch {
      // ignore storage errors
    }
  }, [thinkingLevelNum]);

  useEffect(() => {
    try {
      localStorage.setItem('nexus_active_persona_id', activePersonaId);
    } catch {
      // ignore
    }
  }, [activePersonaId]);

  useEffect(() => {
    try {
      localStorage.setItem('nexus_custom_personas', JSON.stringify(customPersonas));
    } catch {
      // ignore
    }
  }, [customPersonas]);

  useEffect(() => {
    try {
      localStorage.setItem(`nexus_pinned_msgs_${uid || 'guest'}`, JSON.stringify(pinnedMsgIds));
    } catch {
      // ignore
    }
  }, [pinnedMsgIds, uid]);

  useEffect(() => {
    try {
      localStorage.setItem('nexus_msg_feedback', JSON.stringify(msgFeedback));
    } catch {
      // ignore
    }
  }, [msgFeedback]);

  useEffect(() => {
    if (!showThinkingPopover && !openModifyMenuFor) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        showThinkingPopover &&
        thinkingPopoverRef.current &&
        !thinkingPopoverRef.current.contains(target)
      ) {
        setShowThinkingPopover(false);
      }
      if (openModifyMenuFor && !target?.closest('[data-modify-menu-root]')) {
        setOpenModifyMenuFor(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowThinkingPopover(false);
        setOpenModifyMenuFor(null);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showThinkingPopover, openModifyMenuFor]);

  // Listen for Command Palette & FLUX Gallery events (Thinking Level, quick prompt, preset image prompt)
  useEffect(() => {
    const applyThinking = (lvl: number) => {
      if (Number.isFinite(lvl)) setThinkingLevelNum(clampThinkingLevel(lvl));
    };
    const onSetThinking = (ev: Event) => {
      delete (window as any).__nexusPendingThinkingLevel;
      applyThinking(Number((ev as CustomEvent<number>).detail));
    };
    const onFluxPreset = (ev: Event) => {
      delete (window as any).__nexusPendingFluxPrompt;
      const prompt = String((ev as CustomEvent<string>).detail || '').trim();
      if (!prompt) return;
      setShowNanoBanana(true);
      setNanoModel('cloudflare-flux');
      setInputMessage(prompt);
    };
    const onRunPrompt = (ev: Event) => {
      delete (window as any).__nexusPendingChatPrompt;
      const prompt = String((ev as CustomEvent<string>).detail || '').trim();
      if (!prompt) return;
      setShowNanoBanana(false);
      setInputMessage(prompt);
    };

    if (typeof (window as any).__nexusPendingThinkingLevel === 'number') {
      applyThinking((window as any).__nexusPendingThinkingLevel);
      delete (window as any).__nexusPendingThinkingLevel;
    }
    if (typeof (window as any).__nexusPendingFluxPrompt === 'string') {
      setShowNanoBanana(true);
      setNanoModel('cloudflare-flux');
      setInputMessage((window as any).__nexusPendingFluxPrompt);
      delete (window as any).__nexusPendingFluxPrompt;
    }
    if (typeof (window as any).__nexusPendingChatPrompt === 'string') {
      setShowNanoBanana(false);
      setInputMessage((window as any).__nexusPendingChatPrompt);
      delete (window as any).__nexusPendingChatPrompt;
    }

    const onQuotaUpdate = (ev: Event) => {
      const next = (ev as CustomEvent<DailyQuotaState>).detail;
      if (next) setDailyQuota(next);
    };
    const onOpenImageMode = () => {
      setShowNanoBanana(true);
      setNanoModel('cloudflare-flux');
    };
    const onToggleVoiceModal = () => {
      setIsVoiceModalOpen(prev => !prev);
    };

    window.addEventListener('nexus-set-thinking-level', onSetThinking);
    window.addEventListener('nexus-flux-preset-prompt', onFluxPreset);
    window.addEventListener('nexus-run-prompt', onRunPrompt);
    window.addEventListener('nexus-quota-updated', onQuotaUpdate);
    window.addEventListener('nexus-open-image-mode', onOpenImageMode);
    window.addEventListener('nexus-toggle-voice-modal', onToggleVoiceModal);
    return () => {
      window.removeEventListener('nexus-set-thinking-level', onSetThinking);
      window.removeEventListener('nexus-flux-preset-prompt', onFluxPreset);
      window.removeEventListener('nexus-run-prompt', onRunPrompt);
      window.removeEventListener('nexus-quota-updated', onQuotaUpdate);
      window.removeEventListener('nexus-open-image-mode', onOpenImageMode);
      window.removeEventListener('nexus-toggle-voice-modal', onToggleVoiceModal);
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/cloudflare/status')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (active && d) setCfImageStatus({ configured: Boolean(d.configured), note: d.note });
      })
      .catch(() => {
        // silent fallback
      });
    return () => {
      active = false;
    };
  }, []);

  // Switch local cache scope when signed-in user UID changes
  useEffect(() => {
    if (prevUidRef.current !== uid) {
      prevUidRef.current = uid;
      const loaded = loadSessionsFromStorage(getStorageKey(uid));
      sessionsRef.current = loaded;
      setSessions(loaded);
      setActiveSessionId(loaded[0]?.id || `session_${Date.now()}`);
      try {
        const rawPins = localStorage.getItem(`nexus_pinned_msgs_${uid || 'guest'}`);
        const parsedPins = rawPins ? JSON.parse(rawPins) : [];
        setPinnedMsgIds(Array.isArray(parsedPins) ? parsedPins : []);
      } catch {
        setPinnedMsgIds([]);
      }
    }
  }, [uid]);

  useEffect(() => {
    sessionsRef.current = sessions;
    if (!tempChatMode) {
      persistCompactStorage(getStorageKey(uid), sessions);
    }
  }, [sessions, uid, persistCompactStorage, tempChatMode]);

  useEffect(() => {
    try {
      localStorage.setItem('nexus_voice_settings', JSON.stringify(voiceSettings));
    } catch {
      // ignore storage quota errors
    }
  }, [voiceSettings]);

  useEffect(() => {
    try {
      localStorage.setItem('nexus_bubble_style', bubbleStyle);
    } catch {
      // ignore storage quota errors
    }
  }, [bubbleStyle]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`nexus_msg_reactions_${uid || 'guest'}`);
      setMsgReactions(saved ? JSON.parse(saved) : {});
    } catch {
      setMsgReactions({});
    }
    setCustomRules(loadCustomRules(uid));
    setSystemConnectors(loadSystemConnectors(uid));
    setCustomBubbleFrames(loadCustomBubbleFrames(uid));
    try {
      setSelectedBubbleFrameId(localStorage.getItem(getBubbleFrameStorageKey(uid)) || 'none');
      setSelectedFilterId(localStorage.getItem(getChatFilterStorageKey(uid)) || 'none');
      setSelectedBgId(localStorage.getItem(getChatBgStorageKey(uid)) || 'default');
      setCustomBgDataUrl(localStorage.getItem(getCustomChatBgImageKey(uid)) || '');
      const savedFrames = localStorage.getItem(`nexus_msg_bubble_frames_${uid || 'guest'}`);
      setMsgBubbleFrames(savedFrames ? JSON.parse(savedFrames) : {});
    } catch {
      // ignore storage errors
    }
  }, [uid]);

  useEffect(() => {
    const syncConnectors = () => setSystemConnectors(loadSystemConnectors(uid));
    window.addEventListener(SYSTEM_CONNECTORS_UPDATED_EVENT, syncConnectors);
    return () => window.removeEventListener(SYSTEM_CONNECTORS_UPDATED_EVENT, syncConnectors);
  }, [uid]);

  const handleUpdateCustomRules = useCallback(
    (nextRules: NexusCustomRule[]) => {
      setCustomRules(nextRules);
      saveCustomRules(uid, nextRules);
    },
    [uid]
  );

  const handleUpdateSystemConnectors = useCallback(
    (nextConnectors: NexusSystemConnector[]) => {
      setSystemConnectors(nextConnectors);
      saveSystemConnectors(uid, nextConnectors);
    },
    [uid]
  );

  const copyWithFeedback = useCallback((value: string, key: string) => {
    if (!value) return;
    navigator.clipboard.writeText(value).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey(prev => (prev === key ? null : prev));
    }, 1800);
  }, []);

  const handleRunSystemConnectorAction = useCallback(
    async (actionKey: string, connectorId: string, payload: Record<string, any>) => {
      const target = systemConnectors.find(c => c.id === connectorId);
      if (!target) {
        setSystemActionStatus(prev => ({
          ...prev,
          [actionKey]: { busy: false, ok: false, label: 'Connector not found or deleted.' },
        }));
        return;
      }
      setSystemActionStatus(prev => ({
        ...prev,
        [actionKey]: { busy: true, label: `Connecting to ${target.name}...` },
      }));
      try {
        let mergedPayload: any = payload || {};
        if (target.defaultPayloadJson) {
          try {
            const baseObj = JSON.parse(target.defaultPayloadJson);
            if (baseObj && typeof baseObj === 'object') {
              mergedPayload = { ...baseObj, ...mergedPayload };
            }
          } catch {
            // keep AI payload
          }
        }
        const res = await fetch('/api/system-connector/execute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            endpointUrl: target.endpointUrl,
            method: target.method,
            authHeaderName: target.authHeaderName,
            authToken: target.authToken,
            payload: mergedPayload,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setSystemActionStatus(prev => ({
            ...prev,
            [actionKey]: { busy: false, ok: false, label: data?.error || `HTTP ${res.status}` },
          }));
          return;
        }
        const preview =
          typeof data.preview === 'string'
            ? data.preview.slice(0, 360)
            : JSON.stringify(data.preview, null, 2).slice(0, 360);
        setSystemActionStatus(prev => ({
          ...prev,
          [actionKey]: {
            busy: false,
            ok: Boolean(data.ok),
            label: `${target.name} responded HTTP ${data.status} (${data.latencyMs}ms)`,
            preview,
          },
        }));
      } catch (err: any) {
        setSystemActionStatus(prev => ({
          ...prev,
          [actionKey]: { busy: false, ok: false, label: err?.message || 'Execution failed.' },
        }));
      }
    },
    [systemConnectors]
  );

  const handleSelectBubbleFrame = useCallback(
    (frameId: string) => {
      setSelectedBubbleFrameId(frameId);
      try {
        localStorage.setItem(getBubbleFrameStorageKey(uid), frameId);
      } catch {
        // ignore quota errors
      }
    },
    [uid]
  );

  const handleAddCustomBubbleFrame = useCallback(
    (frame: CustomUploadedBubbleFrame) => {
      setCustomBubbleFrames(prev => {
        const next = [frame, ...prev];
        saveCustomBubbleFrames(uid, next);
        return next;
      });
    },
    [uid]
  );

  const handleDeleteCustomBubbleFrame = useCallback(
    (frameId: string) => {
      setCustomBubbleFrames(prev => {
        const next = prev.filter(f => f.id !== frameId);
        saveCustomBubbleFrames(uid, next);
        return next;
      });
      if (selectedBubbleFrameId === frameId) {
        handleSelectBubbleFrame('none');
      }
    },
    [uid, selectedBubbleFrameId, handleSelectBubbleFrame]
  );

  const handleSelectBg = useCallback(
    (bgId: string, uploadedDataUrl?: string) => {
      setSelectedBgId(bgId);
      try {
        localStorage.setItem(getChatBgStorageKey(uid), bgId);
        if (uploadedDataUrl) {
          setCustomBgDataUrl(uploadedDataUrl);
          localStorage.setItem(getCustomChatBgImageKey(uid), uploadedDataUrl);
        }
      } catch {
        // ignore quota errors
      }
    },
    [uid]
  );

  const handleChangeBubbleApplyMode = useCallback((mode: 'live_all' | 'after_save') => {
    setBubbleApplyMode(mode);
    try {
      localStorage.setItem('nexus_bubble_apply_mode', mode);
    } catch {
      // ignore quota errors
    }
  }, []);

  const handleSelectFilter = useCallback(
    (filterId: string) => {
      setSelectedFilterId(filterId);
      try {
        localStorage.setItem(getChatFilterStorageKey(uid), filterId);
      } catch {
        // ignore quota errors
      }
    },
    [uid]
  );

  const stampMessageBubbleFrame = useCallback(
    (messageId: string, frameId: string) => {
      if (!frameId || frameId === 'none') return;
      setMsgBubbleFrames(prev => {
        const next = { ...prev, [messageId]: frameId };
        try {
          localStorage.setItem(`nexus_msg_bubble_frames_${uid || 'guest'}`, JSON.stringify(next));
        } catch {
          // ignore quota errors
        }
        return next;
      });
    },
    [uid]
  );

  const toggleReaction = useCallback(
    (targetId: string, emoji: string) => {
      setMsgReactions(prev => {
        const current = prev[targetId] || [];
        const exists = current.includes(emoji);
        const updatedList = exists ? current.filter(e => e !== emoji) : [...current.slice(-4), emoji];
        const next = { ...prev };
        if (updatedList.length === 0) {
          delete next[targetId];
        } else {
          next[targetId] = updatedList;
        }
        try {
          localStorage.setItem(`nexus_msg_reactions_${uid || 'guest'}`, JSON.stringify(next));
        } catch {
          // ignore storage quota
        }
        return next;
      });
      setOpenReactionPickerFor(null);
    },
    [uid]
  );

  // Cleanup active audio playback and mic streams on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (micTimerRef.current) window.clearInterval(micTimerRef.current);
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach(t => t.stop());
      }
    };
  }, []);

  // Scroll to bottom of chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [sessions, activeSessionId, isLoading]);

  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0];

  const stopAudioPlayback = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlayingMsgId(null);
    setPreviewingVoice(null);
    window.dispatchEvent(new CustomEvent('nexus-face-speaking', { detail: { active: false } }));
  }, []);

  const playSpeechText = useCallback(
    async (
      text: string,
      targetId: string,
      overrideVoice?: GeminiVoiceName,
      overrideStyle?: string,
      overrideVoiceDesign?: boolean
    ) => {
      setVoiceError(null);
      if (playingMsgId === targetId) {
        stopAudioPlayback();
        return;
      }

      stopAudioPlayback();
      setLoadingTtsId(targetId);

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            voiceName: overrideVoice ?? voiceSettings.voiceName,
            style: overrideStyle ?? voiceSettings.voiceStyle,
            useVoiceDesign: overrideVoiceDesign ?? voiceSettings.useVoiceDesign,
          }),
        });

        const contentType = res.headers.get('content-type') || '';
        const rawBody = await res.text();
        let data: any = null;
        if (contentType.includes('application/json') || (!rawBody.trimStart().startsWith('<') && rawBody.trim().length > 0)) {
          try {
            data = JSON.parse(rawBody);
          } catch {
            data = null;
          }
        }

        if (!data || !res.ok) {
          throw new Error(data?.error || `Speech synthesis error (HTTP ${res.status})`);
        }

        const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.base64Audio}`);
        audioRef.current = audio;
        setPlayingMsgId(targetId);
        audio.onended = () => {
          setPlayingMsgId(null);
          setPreviewingVoice(null);
          window.dispatchEvent(new CustomEvent('nexus-face-speaking', { detail: { active: false } }));
          if (audioRef.current === audio) audioRef.current = null;
        };
        audio.onerror = () => {
          setPlayingMsgId(null);
          setPreviewingVoice(null);
          window.dispatchEvent(new CustomEvent('nexus-face-speaking', { detail: { active: false } }));
          setVoiceError('Unable to play synthesized audio.');
        };
        window.dispatchEvent(new CustomEvent('nexus-face-speaking', { detail: { active: true, intensity: 0.72 } }));
        await audio.play();
      } catch (err: any) {
        setPlayingMsgId(null);
        setPreviewingVoice(null);
        window.dispatchEvent(new CustomEvent('nexus-face-speaking', { detail: { active: false } }));
        setVoiceError(err?.message || 'Failed to read message aloud.');
      } finally {
        setLoadingTtsId(null);
      }
    },
    [playingMsgId, stopAudioPlayback, voiceSettings]
  );

  const handlePreviewVoice = useCallback(
    async (voiceName: GeminiVoiceName, style?: string, useVoiceDesign?: boolean) => {
      setPreviewingVoice(voiceName);
      await playSpeechText(
        `Hello! This is ${voiceName}, ready inside NeXuS Omni AI.`,
        `preview_${voiceName}`,
        voiceName,
        style,
        useVoiceDesign
      );
      setPreviewingVoice(null);
    },
    [playSpeechText]
  );

  const stopMicRecording = useCallback((discard = false) => {
    discardMicOnStopRef.current = discard;
    if (micTimerRef.current) {
      window.clearInterval(micTimerRef.current);
      micTimerRef.current = null;
    }
    if (micRecorderRef.current && micRecorderRef.current.state !== 'inactive') {
      micRecorderRef.current.stop();
    }
    setIsRecordingMic(false);
    setIsMicLocked(false);
  }, []);

  const toggleMicRecording = useCallback(async () => {
    setVoiceError(null);
    // Interrupt active TTS playback immediately when user speaks (zero-latency hands-free loop)
    stopAudioPlayback();
    if (isRecordingMic) {
      stopMicRecording(false);
      return;
    }

    if (!isOnline) {
      setVoiceError('Offline mode: connect to the internet to transcribe speech, or type directly.');
      return;
    }

    const { stream, notice } = await acquireMicrophoneWithFallback();
    if (!stream) {
      setVoiceError(notice || 'No microphone detected on this device.');
      return;
    }

    try {
      discardMicOnStopRef.current = false;
      micStreamRef.current = stream;
      micChunksRef.current = [];

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      micRecorderRef.current = recorder;

      recorder.ondataavailable = event => {
        if (event.data && event.data.size > 0) {
          micChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        micStreamRef.current = null;

        if (discardMicOnStopRef.current) {
          discardMicOnStopRef.current = false;
          micChunksRef.current = [];
          return;
        }

        const blob = new Blob(micChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 300) {
          setVoiceError('No audio captured. Please speak closer to your microphone.');
          return;
        }

        setIsTranscribing(true);
        try {
          const audioBase64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const result = String(reader.result || '');
              const idx = result.indexOf(',');
              resolve(idx >= 0 ? result.slice(idx + 1) : result);
            };
            reader.onerror = () => reject(new Error('Failed to read microphone audio.'));
            reader.readAsDataURL(blob);
          });

          const res = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64,
              mimeType: blob.type || 'audio/webm',
            }),
          });

          const contentType = res.headers.get('content-type') || '';
          const rawBody = await res.text();
          let data: any = null;
          if (contentType.includes('application/json') || (!rawBody.trimStart().startsWith('<') && rawBody.trim().length > 0)) {
            try {
              data = JSON.parse(rawBody);
            } catch {
              data = null;
            }
          }

          if (!data || !res.ok) {
            throw new Error(data?.error || `Transcription error (HTTP ${res.status})`);
          }

          const spokenText = String(data.text || '').trim();
          if (spokenText) {
            setInputMessage(prev => (prev.trim() ? `${prev.trim()} ${spokenText}` : spokenText));
            setTimeout(() => inputElRef.current?.focus(), 50);
          } else {
            setVoiceError('Could not detect speech in the recording.');
          }
        } catch (err: any) {
          setVoiceError(err?.message || 'Failed to transcribe voice input.');
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      setRecordingSeconds(0);
      setIsRecordingMic(true);
      micTimerRef.current = window.setInterval(() => {
        setRecordingSeconds(s => {
          if (s >= 59) {
            stopMicRecording();
            return 60;
          }
          return s + 1;
        });
      }, 1000);
    } catch (err: any) {
      setVoiceError(err?.message || 'Microphone access denied.');
    }
  }, [isRecordingMic, stopMicRecording]);

  // Helper: capture handleFirestoreError and route to React ErrorBoundary
  const reportFirestoreError = useCallback(
    (err: unknown, op: OperationType, path: string | null) => {
      try {
        handleFirestoreError(err, op, path);
      } catch (wrappedErr) {
        setFatalError(wrappedErr instanceof Error ? wrappedErr : new Error(String(wrappedErr)));
      }
    },
    []
  );

  // Push a full local ChatSession + its ordered messages atomically to Firestore
  const pushSessionToFirestore = useCallback(
    async (userId: string, session: ChatSession) => {
      const chatId = sanitizeId(session.id, 'session');
      const chatPath = `users/${userId}/chats/${chatId}`;
      const batch = writeBatch(db);
      const chatRef = doc(db, 'users', userId, 'chats', chatId);

      batch.set(chatRef, {
        id: chatId,
        userId,
        title: sanitizeTitle(session.title),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const msgs = session.messages.length > 0 ? session.messages : [createWelcomeMessage()];
      msgs.forEach((msg, idx) => {
        const msgId = sanitizeId(msg.id, 'msg');
        const msgRef = doc(db, 'users', userId, 'chats', chatId, 'messages', msgId);
        const seqVal = typeof msg.seq === 'number' ? Math.max(0, Math.min(1000000, Math.floor(msg.seq))) : idx;
        batch.set(msgRef, {
          id: msgId,
          chatId,
          userId,
          role: msg.role === 'user' ? 'user' : 'model',
          text: sanitizeMessageText(msg.text),
          seq: seqVal,
          createdAt: serverTimestamp(),
        });
      });

      try {
        await batch.commit();
        remoteSessionIdsRef.current.add(chatId);
      } catch (err) {
        reportFirestoreError(err, OperationType.WRITE, chatPath);
      }
    },
    [reportFirestoreError]
  );

  // Real-time Firestore listener for User's Chat List (synced across all devices with same email/uid)
  useEffect(() => {
    if (!canUseCloudSync || !uid) {
      migratedUidRef.current = null;
      remoteSessionIdsRef.current = new Set();
      return;
    }

    const chatsPath = `users/${uid}/chats`;
    const chatsQuery = query(collection(db, 'users', uid, 'chats'), where('userId', '==', uid));

    const unsubscribe = onSnapshot(
      chatsQuery,
      async snapshot => {
        const remoteIds = new Set<string>();
        const remoteChats: ChatSession[] = snapshot.docs.map(docSnap => {
          const data = docSnap.data();
          const chatId = sanitizeId(docSnap.id, 'session');
          remoteIds.add(chatId);
          return {
            id: chatId,
            title: typeof data.title === 'string' ? data.title : 'New Conversation',
            updatedAt: toMillis(data.updatedAt, Date.now()),
            messages: [],
          };
        });

        remoteSessionIdsRef.current = remoteIds;

        // First sync for this user: migrate any unsynced guest chats OR user-specific cached chats with user messages
        if (migratedUidRef.current !== uid) {
          migratedUidRef.current = uid;
          const guestRaw = localStorage.getItem(GUEST_STORAGE_KEY) || localStorage.getItem('nexus_chat_sessions');
          let guestChats: ChatSession[] = [];
          if (guestRaw) {
            try {
              const parsed = JSON.parse(guestRaw);
              if (Array.isArray(parsed)) guestChats = parsed;
            } catch {
              guestChats = [];
            }
          }

          const combinedCandidates = [...sessionsRef.current, ...guestChats];
          const seenCandidateIds = new Set<string>();
          const localToUpload = combinedCandidates.filter(localChat => {
            const safeId = sanitizeId(localChat.id, 'session');
            if (seenCandidateIds.has(safeId) || remoteIds.has(safeId)) return false;
            seenCandidateIds.add(safeId);
            const hasUserMsgs = localChat.messages.some(m => m.role === 'user');
            return hasUserMsgs || remoteChats.length === 0;
          });

          if (localToUpload.length > 0) {
            setIsCloudSyncing(true);
            for (const chat of localToUpload) {
              await pushSessionToFirestore(uid, chat);
            }
            localStorage.removeItem(GUEST_STORAGE_KEY);
            localStorage.removeItem('nexus_chat_sessions');
            setIsCloudSyncing(false);
            onSyncComplete?.();
            return; // Snapshot will re-fire with uploaded docs
          }
        }

        if (remoteChats.length > 0) {
          remoteChats.sort((a, b) => b.updatedAt - a.updatedAt);
          updateSessions(prev => {
            const prevMap = new Map(prev.map(s => [s.id, s]));
            return remoteChats.map(rc => {
              const existing = prevMap.get(rc.id);
              return {
                ...rc,
                updatedAt: rc.updatedAt || existing?.updatedAt || Date.now(),
                messages: existing?.messages || [],
              };
            });
          });
          setActiveSessionId(prevId =>
            remoteChats.some(c => c.id === prevId) ? prevId : remoteChats[0].id
          );
        }
        onSyncComplete?.();
      },
      error => {
        reportFirestoreError(error, OperationType.LIST, chatsPath);
      }
    );

    return () => unsubscribe();
  }, [canUseCloudSync, uid, pushSessionToFirestore, reportFirestoreError, onSyncComplete, updateSessions]);

  // Real-time Firestore listener for Active Chat's Messages
  useEffect(() => {
    if (!canUseCloudSync || !uid || !activeSessionId) {
      setIsLoadingMessages(false);
      return;
    }
    const safeChatId = sanitizeId(activeSessionId, 'session');

    // Show loading spinner if switching to a cloud chat whose messages aren't loaded yet
    const current = sessionsRef.current.find(s => s.id === safeChatId);
    if (remoteSessionIdsRef.current.has(safeChatId) && (!current || current.messages.length === 0)) {
      setIsLoadingMessages(true);
    }

    const messagesPath = `users/${uid}/chats/${safeChatId}/messages`;
    const messagesQuery = query(
      collection(db, 'users', uid, 'chats', safeChatId, 'messages'),
      where('userId', '==', uid)
    );

    const unsubscribe = onSnapshot(
      messagesQuery,
      snapshot => {
        setIsLoadingMessages(false);
        if (snapshot.empty) return;

        const remoteMessages: ChatMessage[] = snapshot.docs.map(docSnap => {
          const data = docSnap.data();
          return {
            id: sanitizeId(docSnap.id, 'msg'),
            role: data.role === 'user' ? 'user' : 'model',
            text: typeof data.text === 'string' ? data.text : '',
            timestamp: toMillis(data.createdAt, Date.now()),
            seq: typeof data.seq === 'number' ? data.seq : undefined,
          };
        });

        remoteMessages.sort((a, b) => {
          if (typeof a.seq === 'number' && typeof b.seq === 'number' && a.seq !== b.seq) {
            return a.seq - b.seq;
          }
          return a.timestamp - b.timestamp;
        });

        updateSessions(prev =>
          prev.map(session => {
            if (session.id === safeChatId) {
              return {
                ...session,
                messages: remoteMessages,
              };
            }
            return session;
          })
        );
      },
      error => {
        setIsLoadingMessages(false);
        reportFirestoreError(error, OperationType.LIST, messagesPath);
      }
    );

    return () => unsubscribe();
  }, [canUseCloudSync, uid, activeSessionId, reportFirestoreError, updateSessions]);

  // Respond to manual Sync button trigger from top header
  useEffect(() => {
    if (syncTriggerCount === 0) return;

    const runManualSync = async () => {
      if (!canUseCloudSync || !uid) {
        onSyncComplete?.();
        return;
      }

      setIsCloudSyncing(true);
      const chatsPath = `users/${uid}/chats`;
      try {
        const chatsQ = query(collection(db, 'users', uid, 'chats'), where('userId', '==', uid));
        const snap = await getDocsFromServer(chatsQ);
        const existingRemoteIds = new Set(snap.docs.map(d => d.id));

        for (const localChat of sessionsRef.current) {
          const safeId = sanitizeId(localChat.id, 'session');
          if (!existingRemoteIds.has(safeId) && localChat.messages.some(m => m.role === 'user')) {
            await pushSessionToFirestore(uid, localChat);
          }
        }
        onSyncComplete?.();
      } catch (err) {
        reportFirestoreError(err, OperationType.LIST, chatsPath);
      } finally {
        setIsCloudSyncing(false);
      }
    };

    runManualSync();
  }, [syncTriggerCount, canUseCloudSync, uid, pushSessionToFirestore, reportFirestoreError, onSyncComplete]);

  const handleNewChat = async () => {
    const newSessionId = sanitizeId(`session_${Date.now()}`, 'session');
    const welcomeMsg = createWelcomeMessage(Date.now());
    const newSession: ChatSession = {
      id: newSessionId,
      title: 'New Conversation',
      updatedAt: Date.now(),
      messages: [welcomeMsg],
    };

    updateSessions(prev => [newSession, ...prev]);
    setActiveSessionId(newSessionId);
    setInputMessage('');

    if (canUseCloudSync && uid && !tempChatMode) {
      setIsCloudSyncing(true);
      await pushSessionToFirestore(uid, newSession);
      setIsCloudSyncing(false);
    }
  };

  const handleBranchChatFromMessage = (msgId: string) => {
    if (!activeSession) return;
    const idx = activeSession.messages.findIndex(m => m.id === msgId);
    if (idx < 0) return;
    const branchMessages = activeSession.messages.slice(0, idx + 1).map((m, i) => ({
      ...m,
      id: sanitizeId(`msg_br_${Date.now()}_${i}`, 'msg'),
      seq: i,
    }));
    const newSessionId = sanitizeId(`session_br_${Date.now()}`, 'session');
    const branchSession: ChatSession = {
      id: newSessionId,
      title: `Branch · ${sanitizeTitle(activeSession.title).slice(0, 32)}`,
      updatedAt: Date.now(),
      messages: branchMessages,
    };
    updateSessions(prev => [branchSession, ...prev]);
    setActiveSessionId(newSessionId);
  };

  const togglePinMessage = (msgId: string) => {
    setPinnedMsgIds(prev =>
      prev.includes(msgId) ? prev.filter(id => id !== msgId) : [msgId, ...prev]
    );
  };

  const handleOpenInCanvas = (text: string, titleHint?: string) => {
    const cleanTitle = (titleHint || activeSession?.title || 'NeXuS Draft').slice(0, 60);
    setCanvasTitle(cleanTitle);
    setCanvasContent(text);
    setCanvasOpen(true);
  };

  const handleToggleFeedback = (msgId: string, vote: 'up' | 'down') => {
    setMsgFeedback(prev => {
      const next = { ...prev };
      if (next[msgId] === vote) delete next[msgId];
      else next[msgId] = vote;
      return next;
    });
  };

  const handleSaveCustomPersona = () => {
    const name = newPersonaName.trim();
    const instruction = newPersonaInstruction.trim();
    if (!name || !instruction) return;
    const created: SavedPersona = {
      id: `persona_${Date.now()}`,
      name: name.slice(0, 40),
      shortDesc: instruction.slice(0, 48),
      instruction: instruction.slice(0, 800),
    };
    setCustomPersonas(prev => [created, ...prev]);
    setActivePersonaId(created.id);
    setNewPersonaName('');
    setNewPersonaInstruction('');
  };

  const handleDeleteSession = async (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const safeChatId = sanitizeId(sessionId, 'session');

    if (sessions.length === 1) {
      await handleNewChat();
      updateSessions(prev => prev.filter(s => s.id !== sessionId));
    } else {
      const remaining = sessions.filter(s => s.id !== sessionId);
      updateSessions(remaining);
      if (activeSessionId === sessionId && remaining.length > 0) {
        setActiveSessionId(remaining[0].id);
      }
    }

    if (canUseCloudSync && uid && remoteSessionIdsRef.current.has(safeChatId)) {
      const chatPath = `users/${uid}/chats/${safeChatId}`;
      try {
        setIsCloudSyncing(true);
        const msgsQuery = query(
          collection(db, 'users', uid, 'chats', safeChatId, 'messages'),
          where('userId', '==', uid)
        );
        const msgsSnap = await getDocs(msgsQuery);
        const batch = writeBatch(db);
        msgsSnap.docs.forEach(msgDoc => batch.delete(msgDoc.ref));
        batch.delete(doc(db, 'users', uid, 'chats', safeChatId));
        await batch.commit();
        remoteSessionIdsRef.current.delete(safeChatId);
      } catch (err) {
        reportFirestoreError(err, OperationType.DELETE, chatPath);
      } finally {
        setIsCloudSyncing(false);
      }
    }
  };

  const handleRenameSession = async (sessionId: string) => {
    const clean = sanitizeTitle(editingTitleValue);
    setEditingChatId(null);
    updateSessions(prev =>
      prev.map(s => (s.id === sessionId ? { ...s, title: clean, updatedAt: Date.now() } : s))
    );

    const safeChatId = sanitizeId(sessionId, 'session');
    if (canUseCloudSync && uid && remoteSessionIdsRef.current.has(safeChatId)) {
      const chatPath = `users/${uid}/chats/${safeChatId}`;
      try {
        setIsCloudSyncing(true);
        await updateDoc(doc(db, 'users', uid, 'chats', safeChatId), {
          title: clean,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        reportFirestoreError(err, OperationType.UPDATE, chatPath);
      } finally {
        setIsCloudSyncing(false);
      }
    }
  };

  const handleExportActiveChat = () => {
    if (!activeSession) return;
    const header = `# ${activeSession.title || 'NeXuS Conversation'}\nExported: ${new Date().toLocaleString()}\n\n`;
    const body = activeSession.messages
      .map(m => `### ${m.role === 'user' ? 'You' : 'NeXuS Omni AI'}\n${m.text}\n`)
      .join('\n---\n\n');
    const blob = new Blob([header + body], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeId(activeSession.title || 'nexus_chat', 'nexus_chat')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Respond to Command Palette Clear Chat & Export Notes events
  useEffect(() => {
    const onClearActive = () => {
      void handleNewChat();
    };
    const onExportActive = () => {
      handleExportActiveChat();
    };
    window.addEventListener('nexus-clear-active-chat', onClearActive);
    window.addEventListener('nexus-export-active-chat', onExportActive);
    return () => {
      window.removeEventListener('nexus-clear-active-chat', onClearActive);
      window.removeEventListener('nexus-export-active-chat', onExportActive);
    };
  });

  // Side-by-Side Response Compare: Fast (1.0) vs Enhanced (4.5)
  const handleCompareResponse = async (promptText: string) => {
    const cleanPrompt = promptText.replace(/\n\n\[Attachments:[^\]]+\]$/, '').trim();
    if (!cleanPrompt || !isOnline) return;
    setCompareState({
      open: true,
      loading: true,
      prompt: cleanPrompt,
      fastText: '',
      deepText: '',
      fastError: '',
      deepError: '',
    });
    const langObj = CONVERSATION_LANGUAGES.find(l => l.code === chatLang);
    const runOne = async (level: number) => {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: cleanPrompt,
          history: [],
          stream: false,
          thinkingLevelNum: level,
          safeMode: Boolean(ageProfile?.ageGroup === 'under18' && ageProfile?.safeModeEnabled),
          ...(langObj?.instruction ? { systemInstruction: langObj.instruction } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      return String(data?.reply || data?.text || 'No response returned.');
    };
    const [fastRes, deepRes] = await Promise.allSettled([runOne(1.0), runOne(4.5)]);
    setCompareState(prev => ({
      ...prev,
      loading: false,
      fastText: fastRes.status === 'fulfilled' ? fastRes.value : '',
      fastError: fastRes.status === 'rejected' ? String(fastRes.reason?.message || 'Failed') : '',
      deepText: deepRes.status === 'fulfilled' ? deepRes.value : '',
      deepError: deepRes.status === 'rejected' ? String(deepRes.reason?.message || 'Failed') : '',
    }));
  };

  const handleExportCard = async (msg: ChatMessage) => {
    const ok = await exportNexusShareCard({
      title: activeSession?.title || 'NeXuS Session',
      bodyText: msg.text.replace(/```[\s\S]*?```/g, '[Code snippet included]').slice(0, 420),
      imageDataUrl: msg.imageDataUrl,
      subtitle: msg.imageDataUrl ? 'VISUAL VAULT · FLUX.1 CARD' : 'OMNI AI STUDIO · INSIGHT CARD',
    });
    setCardNotice(ok ? 'PNG Session Card saved!' : 'Could not render card.');
    setTimeout(() => setCardNotice(null), 2200);
  };

  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const handleQuickExportMessage = async (msg: ChatMessage, format: DocumentFormat) => {
    const key = `${msg.id}_${format}`;
    setExportingKey(key);
    try {
      const fallbackTitle = activeSession?.title || 'NeXuS Document';
      const title = extractDocumentTitle(msg.text, fallbackTitle);
      const filename = buildDocumentFilename(title, format);
      const blob = await buildDocumentBlob(format, title, msg.text);
      triggerBlobDownload(blob, filename);
      setCardNotice(`Saved ${filename}`);
      setTimeout(() => setCardNotice(null), 2400);
    } catch (err) {
      setCardNotice(err instanceof Error ? `Export failed: ${err.message}` : 'Export failed.');
      setTimeout(() => setCardNotice(null), 2600);
    } finally {
      setExportingKey(null);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 3 - attachments.length);
    e.target.value = '';
    if (files.length === 0) return;

    for (const file of files) {
      if (file.size > 4 * 1024 * 1024) {
        setVoiceError(`"${file.name}" exceeds 4 MB limit.`);
        continue;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      const commaIdx = dataUrl.indexOf(',');
      const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      const mimeType = file.type || 'application/octet-stream';
      setAttachments(prev => [
        ...prev.slice(0, 2),
        {
          id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          mimeType,
          data: base64Data,
          previewUrl: mimeType.startsWith('image/') ? dataUrl : undefined,
        },
      ]);
    }
  };

  const generateAndApplyExpertTitle = useCallback(
    async (sessionId: string, userMessage: string, assistantReply?: string) => {
      if (!isOnline) return;
      try {
        const res = await fetch('/api/chat/title', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: userMessage, assistantReply }),
        });
        if (!res.ok) return;
        const data = await res.json();
        const expertTitle = sanitizeTitle(String(data?.title || ''));
        if (!expertTitle || expertTitle === 'New Conversation') return;

        updateSessions(prev =>
          prev.map(s => (s.id === sessionId ? { ...s, title: expertTitle } : s))
        );

        const safeChatId = sanitizeId(sessionId, 'session');
        if (canUseCloudSync && uid && !tempChatMode && remoteSessionIdsRef.current.has(safeChatId)) {
          try {
            await updateDoc(doc(db, 'users', uid, 'chats', safeChatId), {
              title: expertTitle,
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            reportFirestoreError(err, OperationType.UPDATE, `users/${uid}/chats/${safeChatId}`);
          }
        }
      } catch {
        // Keep optimistic local idea title silently on failure
      }
    },
    [isOnline, canUseCloudSync, uid, updateSessions, reportFirestoreError]
  );

  const extractAutoImagePrompt = (raw: string): string | null => {
    const t = raw.trim();
    if (!t || t.length < 4) return null;
    const slashMatch = /^\/(?:image|img|draw|art|paint)\s+(.+)$/i.exec(t);
    if (slashMatch?.[1]?.trim()) return slashMatch[1].trim();
    if (/^(how|what|why|can you explain|write (?:a |the )?(?:code|script|function|python|js|html)|explain|tell me about)\b/i.test(t)) {
      return null;
    }
    const naturalMatch =
      /^(?:please\s+)?(?:(?:can|could|would)\s+you\s+)?(?:generate|create|make|draw|paint|illustrate|render|design)\s+(?:me\s+)?(?:an?\s+)?(?:image|picture|photo|illustration|artwork|drawing|painting|portrait|wallpaper|logo|poster|icon|scene|art)\s+(?:of|about|for|showing|with|depicting)\s+(.+)$/i.exec(t) ||
      /^(?:please\s+)?(?:draw|paint|sketch|illustrate)\s+(?:me\s+)?(?:an?\s+)?(.+)$/i.exec(t);
    if (naturalMatch?.[1]?.trim() && naturalMatch[1].trim().length >= 3) {
      return naturalMatch[1].trim();
    }
    return null;
  };

  const handleGenerateNanoBanana = async (
    e?: React.FormEvent,
    overridePrompt?: string,
    forcedAttachments?: PendingAttachment[],
    overrideAspectRatio?: '1:1' | '16:9' | '9:16' | '4:3'
  ) => {
    if (e) e.preventDefault();
    if (isTimeLocked) {
      onOpenParentalControls?.();
      return;
    }
    const rawUserPrompt = (overridePrompt ?? inputMessage).trim();
    if (!rawUserPrompt || isGeneratingImage || isLoading || !activeSession) return;

    // Free-Tier Quota Guard: gracefully switch to prompt-copy fallback if daily soft cap hit
    const isCloudflareTarget =
      nanoModel === 'cloudflare-flux' ||
      nanoModel === 'cloudflare-lightning' ||
      nanoModel === 'cloudflare-sdxl';
    if (isImageQuotaReached() && isCloudflareTarget) {
      const forged = forgeStudioImagePrompt(rawUserPrompt, 'cinematic');
      setQuotaFallbackPrompt(forged);
      return;
    }
    setQuotaFallbackPrompt(null);

    const activeAspect = overrideAspectRatio || nanoAspectRatio;
    const prompt = promptForgeEnabled
      ? forgeStudioImagePrompt(rawUserPrompt, isCloudflareTarget ? 'cinematic' : 'mineral')
      : rawUserPrompt;

    setInputMessage('');
    const currentAttachments = forcedAttachments ?? [...attachments];
    setAttachments([]);
    setShowStickerTray(false);
    setActiveThinkingMode('image');
    window.dispatchEvent(new CustomEvent('nexus-mineral-mood', { detail: 'violet' }));

    const refImage = currentAttachments.find(a => a.mimeType.startsWith('image/'));
    const userMsgId = sanitizeId(`msg_u_${Date.now()}`, 'msg');
    const userSeq = activeSession.messages.length;
    const isFreeEngine = nanoModel === 'free-animator';
    const isCloudflareEngine =
      nanoModel === 'cloudflare-flux' ||
      nanoModel === 'cloudflare-lightning' ||
      nanoModel === 'cloudflare-sdxl';
    const cfModelIdMap: Record<string, string> = {
      'cloudflare-flux': '@cf/black-forest-labs/flux-1-schnell',
      'cloudflare-lightning': '@cf/bytedance/stable-diffusion-xl-lightning',
      'cloudflare-sdxl': '@cf/stabilityai/stable-diffusion-xl-base-1.0',
    };
    const displayEngineLabel = isFreeEngine
      ? 'NeXuS Animator'
      : isCloudflareEngine
        ? 'Cloudflare HD'
        : 'NeXuS HD Image';
    const displayUserText = refImage
      ? `[Image Edit · ${refImage.name}] ${prompt}`
      : `[${displayEngineLabel}] ${prompt}`;

    const newUserMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      text: sanitizeMessageText(displayUserText),
      timestamp: Date.now(),
      seq: userSeq,
      attachmentNames: currentAttachments.map(a => a.name),
    };

    const targetSessionId = sanitizeId(activeSession.id, 'session');
    const isFirstUser = activeSession.messages.filter(m => m.role === 'user').length === 0;
    const computedTitle = isFirstUser ? summarizeLocalIdeaTitle(prompt) : sanitizeTitle(activeSession.title);

    updateSessions(prev =>
      prev.map(s =>
        s.id === activeSession.id
          ? { ...s, title: computedTitle, updatedAt: Date.now(), messages: [...s.messages, newUserMsg] }
          : s
      )
    );

    if (!isOnline) {
      const offlineMsg: ChatMessage = {
        id: sanitizeId(`msg_off_${Date.now()}`, 'msg'),
        role: 'model',
        text: 'Offline Mode: Image generation requires an active connection, or you can use the Media Studio Canvas editor offline.',
        timestamp: Date.now(),
        seq: userSeq + 1,
      };
      updateSessions(prev =>
        prev.map(s =>
          s.id === activeSession.id ? { ...s, messages: [...s.messages, offlineMsg] } : s
        )
      );
      return;
    }

    setIsGeneratingImage(true);
    try {
      const endpoint = isCloudflareEngine
        ? '/api/cloudflare/generate-image'
        : isFreeEngine
          ? refImage
            ? '/api/free/edit-image'
            : '/api/free/generate-image'
          : '/api/generate-image';

      const payload = isCloudflareEngine
        ? {
            prompt,
            model: cfModelIdMap[nanoModel],
            aspectRatio: activeAspect,
          }
        : isFreeEngine
          ? refImage
            ? {
                editPrompt: prompt,
                aspectRatio: activeAspect,
                referenceImageBase64: refImage.data,
                referenceMimeType: refImage.mimeType,
                animationMood: 'Living Anime Motion',
              }
            : {
                prompt,
                aspectRatio: activeAspect,
                style: '3D Cinematic Animation',
                animationMood: 'Living Anime Motion',
              }
          : {
              prompt,
              model: nanoModel,
              aspectRatio: activeAspect,
              imageSize: '1K',
              referenceImageBase64: refImage?.data,
              referenceMimeType: refImage?.mimeType,
            };

      let res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      let data = await res.json();
      let usedFreeFallback = false;

      // If a paid image model requires a billing-enabled key, automatically fall back to Free Animator ($0)
      if (!res.ok && !isFreeEngine && !isCloudflareEngine && (res.status === 429 || /billing|quota|paid/i.test(String(data?.error || '')))) {
        const fbEndpoint = refImage ? '/api/free/edit-image' : '/api/free/generate-image';
        const fbPayload = refImage
          ? {
              editPrompt: prompt,
              aspectRatio: nanoAspectRatio,
              referenceImageBase64: refImage.data,
              referenceMimeType: refImage.mimeType,
              animationMood: 'Living Anime Motion',
            }
          : {
              prompt,
              aspectRatio: nanoAspectRatio,
              style: '3D Cinematic Animation',
              animationMood: 'Living Anime Motion',
            };
        res = await fetch(fbEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(fbPayload),
        });
        data = await res.json();
        usedFreeFallback = true;
      }

      if (!res.ok) {
        throw new Error(data?.error || `Image generation error (HTTP ${res.status})`);
      }

      const modelMsgId = sanitizeId(`msg_m_${Date.now()}`, 'msg');
      const baseCaption = data.text
        ? `${data.text}`
        : refImage
          ? `Edited artwork for: "${prompt}".`
          : `Created artwork for: "${prompt}".`;
      const providerNote =
        typeof data?.note === 'string' && data.note.trim()
          ? ` (${data.note.trim()})`
          : data?.provider === 'cloudflare'
            ? ' (Generated via Cloudflare Workers AI)'
            : usedFreeFallback
              ? ' (Generated with NeXuS Built-in Animator)'
              : '';
      const modelText = `${baseCaption}${providerNote}`;

      const newModelMsg: ChatMessage = {
        id: modelMsgId,
        role: 'model',
        text: sanitizeMessageText(modelText),
        timestamp: Date.now(),
        seq: userSeq + 1,
        imageDataUrl: data.imageDataUrl,
        imagePrompt: rawUserPrompt,
      };

      updateSessions(prev =>
        prev.map(s =>
          s.id === activeSession.id
            ? { ...s, updatedAt: Date.now(), messages: [...s.messages, newModelMsg] }
            : s
        )
      );

      if (data.imageDataUrl) {
        incrementImageUsage();
        window.dispatchEvent(new CustomEvent('nexus-mineral-mood', { detail: 'gold' }));
        void saveMediaToLibrary({
          id: modelMsgId,
          kind: 'image',
          title: rawUserPrompt.slice(0, 70),
          prompt,
          src: data.imageDataUrl,
          mimeType: data.mimeType || 'image/png',
          aspectRatio: activeAspect,
          model: isFreeEngine ? 'Free AI Animator' : nanoModel,
        });
      }

      if (isFirstUser) {
        void generateAndApplyExpertTitle(activeSession.id, prompt, modelText);
      }

      if (canUseCloudSync && uid && !tempChatMode) {
        const batch = writeBatch(db);
        const chatRef = doc(db, 'users', uid, 'chats', targetSessionId);
        if (!remoteSessionIdsRef.current.has(targetSessionId)) {
          await pushSessionToFirestore(uid, {
            ...activeSession,
            id: targetSessionId,
            title: computedTitle,
            messages: [...activeSession.messages, newUserMsg, newModelMsg],
          });
        } else {
          batch.set(doc(db, 'users', uid, 'chats', targetSessionId, 'messages', userMsgId), {
            id: userMsgId,
            chatId: targetSessionId,
            userId: uid,
            role: 'user',
            text: newUserMsg.text,
            seq: userSeq,
            createdAt: serverTimestamp(),
          });
          batch.set(doc(db, 'users', uid, 'chats', targetSessionId, 'messages', modelMsgId), {
            id: modelMsgId,
            chatId: targetSessionId,
            userId: uid,
            role: 'model',
            text: newModelMsg.text,
            seq: userSeq + 1,
            createdAt: serverTimestamp(),
          });
          batch.update(chatRef, { title: computedTitle, updatedAt: serverTimestamp() });
          await batch.commit();
        }
      }
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: sanitizeId(`msg_err_${Date.now()}`, 'msg'),
        role: 'model',
        text: `Image Studio Notice: ${err?.message || 'Unable to generate image.'}`,
        timestamp: Date.now(),
        seq: userSeq + 1,
      };
      updateSessions(prev =>
        prev.map(s =>
          s.id === activeSession.id
            ? { ...s, updatedAt: Date.now(), messages: [...s.messages, errorMsg] }
            : s
        )
      );
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const runChatCompletionTurn = async ({
    sessionId,
    priorMessages,
    userPromptText,
    userSeq,
    currentTitle,
    isFirstUserMessage,
    turnAttachments = [],
    documentIntent = null,
  }: {
    sessionId: string;
    priorMessages: ChatMessage[];
    userPromptText: string;
    userSeq: number;
    currentTitle: string;
    isFirstUserMessage: boolean;
    turnAttachments?: PendingAttachment[];
    documentIntent?: DocumentIntent | null;
  }) => {
    const targetSessionId = sanitizeId(sessionId, 'session');

    if (!isOnline) {
      const offlineReply: ChatMessage = {
        id: sanitizeId(`msg_offline_${Date.now()}`, 'msg'),
        role: 'model',
        text: 'Offline Mode is active. Your message has been saved locally in this workspace. Reconnect to the internet anytime to receive cloud AI answers.',
        timestamp: Date.now(),
        seq: userSeq + 1,
      };
      updateSessions(prev =>
        prev.map(s =>
          s.id === sessionId ? { ...s, updatedAt: Date.now(), messages: [...s.messages, offlineReply] } : s
        )
      );
      return;
    }

    setIsLoading(true);

    try {
      const history = priorMessages.map(m => ({
        role: m.role,
        text: m.text,
      }));

      const activeAgents = agentSlots.slice(0, agenticMode ? activeAgentCount : 1);
      const useMultiAgentEndpoint =
        agenticMode && (activeAgents.length >= 2 || activeAgents.some(a => a.provider !== 'nexus' && Boolean(a.apiKey.trim())));
      const allPersonas = [...BUILTIN_PERSONAS, ...customPersonas];
      const selectedPersona = allPersonas.find(p => p.id === activePersonaId);
      const baseCustomRulePrompt = buildCustomInstructionPrompt(customRules, systemConnectors);
      const encryptedMemoryBlock = tempChatMode ? '' : await buildActiveMemoryPromptBlock(uid);
      const activeLangDef = CONVERSATION_LANGUAGES.find(l => l.code === chatLang);
      const docPromptInstr = documentIntent ? buildDocumentPromptInstruction(documentIntent.format) : '';
      const activeBotBlock = activeBot
        ? `Active NeXuS Bot Identity: ${activeBot.name} — ${activeBot.role}.\n${activeBot.instructions}`
        : '';
      const customRulePrompt = [
        activeBotBlock,
        selectedPersona?.instruction,
        activeLangDef?.instruction || '',
        docPromptInstr,
        encryptedMemoryBlock,
        baseCustomRulePrompt,
      ]
        .filter(Boolean)
        .join('\n\n');

      // Sync mineral face glow softly with the active task (amber thinking, sapphire coding, gold document)
      const detectedMode = documentIntent ? 'document' : detectThinkingMode(userPromptText, false);
      setActiveThinkingMode(detectedMode);
      window.dispatchEvent(
        new CustomEvent('nexus-mineral-mood', { detail: getMoodForThinkingMode(detectedMode) })
      );

      const modelMsgId = sanitizeId(`msg_m_${Date.now()}`, 'msg');
      const modelSeq = userSeq + 1;
      let modelReplyText = '';
      let groundingSources: GroundingSource[] = [];
      let agentResponses: AgentReplyItem[] | undefined;
      let streamedMessageInserted = false;

      if (useMultiAgentEndpoint) {
        const res = await fetch('/api/agentic/multi-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: userPromptText,
            history,
            safeMode: Boolean(ageProfile?.ageGroup === 'under18' && ageProfile?.safeModeEnabled),
            ...(customRulePrompt ? { customInstruction: customRulePrompt } : {}),
            agents: activeAgents.map(ag => ({
              slot: ag.slot,
              name: ag.name,
              provider: ag.provider,
              apiKey: ag.apiKey,
              persona: ag.persona,
            })),
          }),
        });

        const rawBody = await res.text();
        let data: any = null;
        try {
          data = JSON.parse(rawBody);
        } catch {
          data = null;
        }
        if (!data || !res.ok) {
          throw new Error(data?.error || `Multi-agent error (HTTP ${res.status})`);
        }

        const rawList: AgentReplyItem[] = Array.isArray(data.responses)
          ? data.responses.map((r: any, idx: number) => ({
              slot: Number(r.slot || idx + 1),
              agentName: String(r.agentName || `Agent ${idx + 1}`),
              provider: String(r.provider || 'nexus'),
              text: sanitizeMessageText(String(r.text || '')),
              ok: r.ok !== false,
            }))
          : [];

        if (rawList.length >= 2) {
          agentResponses = rawList;
          modelReplyText = rawList
            .map(r => `[${r.agentName}]\n${r.text}`)
            .join('\n\n---\n\n')
            .slice(0, 31000);
        } else {
          modelReplyText = rawList[0]?.text || 'No response generated.';
        }
      } else {
        const chatHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
        if (activeAgents[0]?.apiKey?.trim()) {
          chatHeaders['x-agent-api-key'] = activeAgents[0].apiKey.trim();
        }

        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: chatHeaders,
          body: JSON.stringify({
            message: userPromptText,
            history,
            stream: true,
            thinkingLevelNum,
            webSearch: webSearchEnabled,
            agenticMode: agenticMode || Boolean(activeAgents[0]?.apiKey?.trim()),
            safeMode: Boolean(ageProfile?.ageGroup === 'under18' && ageProfile?.safeModeEnabled),
            ...(customRulePrompt ? { systemInstruction: customRulePrompt } : {}),
            attachments: turnAttachments.map(a => ({
              name: a.name,
              mimeType: a.mimeType,
              data: a.data,
            })),
          }),
        });

        const contentType = res.headers.get('content-type') || '';

        if (res.ok && contentType.includes('text/event-stream') && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let sseBuffer = '';
          let accumulated = '';
          let lastUiFlushAt = 0;

          const upsertStreamingMsg = (nextText: string, finalSources?: GroundingSource[]) => {
            const safeNext = nextText.slice(0, 32000);
            if (!streamedMessageInserted) {
              streamedMessageInserted = true;
              setStreamingMsgId(modelMsgId);
              stampMessageBubbleFrame(modelMsgId, selectedBubbleFrameId);
              const initialMsg: ChatMessage = {
                id: modelMsgId,
                role: 'model',
                text: safeNext,
                timestamp: Date.now(),
                seq: modelSeq,
                ...(finalSources && finalSources.length > 0 ? { sources: finalSources } : {}),
              };
              updateSessions(prev =>
                prev.map(session =>
                  session.id === sessionId
                    ? { ...session, updatedAt: Date.now(), messages: [...session.messages, initialMsg] }
                    : session
                )
              );
            } else {
              updateSessions(prev =>
                prev.map(session =>
                  session.id === sessionId
                    ? {
                        ...session,
                        updatedAt: Date.now(),
                        messages: session.messages.map(m =>
                          m.id === modelMsgId
                            ? {
                                ...m,
                                text: safeNext,
                                ...(finalSources && finalSources.length > 0 ? { sources: finalSources } : {}),
                              }
                            : m
                        ),
                      }
                    : session
                )
              );
            }
          };

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            sseBuffer += decoder.decode(value, { stream: true });
            const lines = sseBuffer.split(/\r?\n/);
            sseBuffer = lines.pop() ?? '';

            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line.startsWith('data:')) continue;
              const jsonPart = line.slice(5).trim();
              if (!jsonPart) continue;

              let evt: any = null;
              try {
                evt = JSON.parse(jsonPart);
              } catch {
                continue;
              }

              if (evt?.error) {
                throw new Error(String(evt.error));
              }
              if (typeof evt?.delta === 'string' && evt.delta.length > 0) {
                accumulated += evt.delta;
                const now = performance.now();
                if (!streamedMessageInserted || now - lastUiFlushAt >= 45) {
                  lastUiFlushAt = now;
                  upsertStreamingMsg(accumulated);
                }
              }
              if (evt?.done) {
                if (Array.isArray(evt.sources)) {
                  groundingSources = evt.sources;
                }
              }
            }
          }

          modelReplyText = sanitizeMessageText(accumulated || 'No response generated.');
          upsertStreamingMsg(modelReplyText, groundingSources);
        } else {
          const rawBody = await res.text();
          let data: any = null;

          if (contentType.includes('application/json') || (!rawBody.trimStart().startsWith('<') && rawBody.trim().length > 0)) {
            try {
              data = JSON.parse(rawBody);
            } catch {
              data = null;
            }
          }

          if (!data) {
            const isHtml = rawBody.trimStart().toLowerCase().startsWith('<!doctype') || rawBody.trimStart().startsWith('<');
            throw new Error(
              isHtml
                ? `Backend returned HTML instead of JSON (HTTP ${res.status}). Refresh the page or verify server connectivity.`
                : `Invalid server response (HTTP ${res.status}).`
            );
          }

          if (!res.ok) {
            throw new Error(data.error || `Server error (HTTP ${res.status})`);
          }

          modelReplyText = sanitizeMessageText(data.text || data.error || 'No response generated.');
          groundingSources = Array.isArray(data.sources) ? data.sources : [];
        }
      }

      if (!streamedMessageInserted) {
        const newModelMsg: ChatMessage = {
          id: modelMsgId,
          role: 'model',
          text: modelReplyText,
          timestamp: Date.now(),
          seq: modelSeq,
          sources: groundingSources.length > 0 ? groundingSources : undefined,
          agentResponses,
        };
        stampMessageBubbleFrame(modelMsgId, selectedBubbleFrameId);

        updateSessions(prev =>
          prev.map(session => {
            if (session.id === sessionId) {
              return {
                ...session,
                updatedAt: Date.now(),
                messages: [...session.messages, newModelMsg],
              };
            }
            return session;
          })
        );
      }

      if (documentIntent && modelReplyText) {
        try {
          const { meta } = await createDocumentMetaAndBlob(
            documentIntent.format,
            documentIntent.titleHint || currentTitle,
            modelReplyText
          );
          updateSessions(prev =>
            prev.map(session => {
              if (session.id !== sessionId) return session;
              return {
                ...session,
                updatedAt: Date.now(),
                messages: session.messages.map(m =>
                  m.id === modelMsgId ? { ...m, generatedDoc: meta } : m
                ),
              };
            })
          );
        } catch (docErr) {
          console.warn('Client document generation warning:', docErr);
        }
      }

      if (canUseCloudSync && uid && !tempChatMode) {
        const msgPath = `users/${uid}/chats/${targetSessionId}/messages/${modelMsgId}`;
        try {
          setIsCloudSyncing(true);
          const batch = writeBatch(db);
          const chatRef = doc(db, 'users', uid, 'chats', targetSessionId);
          const msgRef = doc(db, 'users', uid, 'chats', targetSessionId, 'messages', modelMsgId);

          batch.set(msgRef, {
            id: modelMsgId,
            chatId: targetSessionId,
            userId: uid,
            role: 'model',
            text: modelReplyText,
            seq: modelSeq,
            createdAt: serverTimestamp(),
          });
          batch.update(chatRef, {
            title: currentTitle,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } catch (err) {
          reportFirestoreError(err, OperationType.WRITE, msgPath);
        } finally {
          setIsCloudSyncing(false);
        }
      }

      if (isFirstUserMessage) {
        void generateAndApplyExpertTitle(sessionId, userPromptText, modelReplyText);
      }

      if (modelReplyText) {
        incrementTextUsage();
        const nextMood = /```/.test(modelReplyText)
          ? 'sapphire'
          : webSearchEnabled
            ? 'obsidian'
            : /\b(congrat|awesome|celebrat|brilliant|milestone|well done)\b/i.test(modelReplyText)
              ? 'gold'
              : 'serene';
        window.dispatchEvent(new CustomEvent('nexus-mineral-mood', { detail: nextMood }));
      }

      if (voiceSettings.autoSpeak && modelReplyText) {
        void playSpeechText(modelReplyText, modelMsgId);
      }
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: sanitizeId(`msg_err_${Date.now()}`, 'msg'),
        role: 'model',
        text: `Error connecting to NeXuS AI: ${err.message || 'Network request failed'}`,
        timestamp: Date.now(),
        seq: userSeq + 1,
      };

      updateSessions(prev =>
        prev.map(session => {
          if (session.id === sessionId) {
            return {
              ...session,
              updatedAt: Date.now(),
              messages: [...session.messages, errorMsg],
            };
          }
          return session;
        })
      );
    } finally {
      setStreamingMsgId(null);
      setIsLoading(false);
    }
  };

  const dispatchChatPrompt = async (rawPrompt: string, forcedAttachments?: PendingAttachment[]) => {
    if (isTimeLocked) {
      onOpenParentalControls?.();
      return;
    }
    const currentAttachments = forcedAttachments ?? [...attachments];
    if ((!rawPrompt.trim() && currentAttachments.length === 0) || isLoading || isGeneratingImage || !activeSession) return;

    // Smart Slash Commands (/img, /music, /code, /fix, /sum, /quiz)
    const parsedSlash = parseSlashCommand(rawPrompt);
    if (parsedSlash.command === '/img') {
      const imgQuery = parsedSlash.argument || 'Sculpted marble and lapis lazuli futuristic sanctuary';
      setShowNanoBanana(true);
      await handleGenerateNanoBanana(undefined, imgQuery, currentAttachments);
      return;
    }

    if (parsedSlash.command === '/music') {
      const musicPrompt =
        parsedSlash.argument || 'Dreamy ambient synthwave track with glowing gold synth pads and crisp drums';
      setInputMessage('');
      setShowStickerTray(false);
      const targetSessionId = activeSession.id;
      const userMsgId = sanitizeId(`msg_u_${Date.now()}`, 'msg');
      const modelMsgId = sanitizeId(`msg_music_${Date.now() + 1}`, 'msg');
      const userSeq = activeSession.messages.length;

      const userMusicMsg: ChatMessage = {
        id: userMsgId,
        role: 'user',
        text: `/music ${musicPrompt}`,
        timestamp: Date.now(),
        seq: userSeq,
      };
      const pendingMusicMsg: ChatMessage = {
        id: modelMsgId,
        role: 'model',
        text: `Composing track for: **${musicPrompt}**`,
        timestamp: Date.now() + 1,
        seq: userSeq + 1,
        sunoPending: true,
        sunoStatus: 'PENDING',
      };

      updateSessions(prev =>
        prev.map(session =>
          session.id === targetSessionId
            ? {
                ...session,
                title:
                  session.messages.filter(m => m.role === 'user').length === 0
                    ? summarizeLocalIdeaTitle(`Music: ${musicPrompt}`)
                    : session.title,
                updatedAt: Date.now(),
                messages: [...session.messages, userMusicMsg, pendingMusicMsg],
              }
            : session
        )
      );

      window.dispatchEvent(new CustomEvent('nexus-mineral-mood', { detail: 'violet' }));

      const updateMusicMsg = (patch: Partial<ChatMessage>) => {
        updateSessions(prev =>
          prev.map(session =>
            session.id === targetSessionId
              ? {
                  ...session,
                  updatedAt: Date.now(),
                  messages: session.messages.map(m =>
                    m.id === modelMsgId ? { ...m, ...patch } : m
                  ),
                }
              : session
          )
        );
      };

      try {
        const started = await startSunoGeneration({
          prompt: musicPrompt,
          model: 'V6',
        });
        updateMusicMsg({ sunoTaskId: started.taskId, sunoStatus: started.status || 'PENDING' });

        const startedAt = Date.now();
        const runPoll = async () => {
          if (Date.now() - startedAt > 180_000) {
            updateMusicMsg({
              sunoPending: false,
              sunoError: 'Generation timed out. Check the Music tab or try again.',
            });
            return;
          }
          try {
            const statusRes = await pollSunoStatus(started.taskId);
            if (statusRes.tracks.length > 0) {
              saveTracksToMusicVault(statusRes.tracks);
            }
            if (isSunoErrorStatus(statusRes.status)) {
              updateMusicMsg({
                sunoPending: false,
                sunoStatus: statusRes.status,
                sunoError: statusRes.error || `Music generation ended (${statusRes.status}).`,
              });
              return;
            }
            if (isSunoTerminalStatus(statusRes.status)) {
              updateMusicMsg({
                sunoPending: false,
                sunoStatus: statusRes.status,
                sunoTracks: statusRes.tracks,
                text: `Your track${statusRes.tracks.length > 1 ? 's are' : ' is'} ready! Play or download below — SunoAPI.org retains generated audio temporarily.`,
              });
              return;
            }
            updateMusicMsg({
              sunoStatus: statusRes.status,
              ...(statusRes.tracks.length > 0 ? { sunoTracks: statusRes.tracks } : {}),
            });
            const timerId = window.setTimeout(() => void runPoll(), 3500);
            sunoPollTimersRef.current.push(timerId);
          } catch (pollErr: any) {
            updateMusicMsg({
              sunoPending: false,
              sunoError: pollErr?.message || 'Unable to poll track status.',
            });
          }
        };

        const initTimer = window.setTimeout(() => void runPoll(), 3000);
        sunoPollTimersRef.current.push(initTimer);
      } catch (err: any) {
        updateMusicMsg({
          sunoPending: false,
          sunoError:
            err?.message ||
            'Could not start music generation. Ensure SUNOAPI_KEY is configured in server secrets.',
        });
      }
      return;
    }

    // Auto-route natural-language image requests (e.g. "generate an image of...", "/image ...") directly in Omni Lab
    const autoImgPrompt = extractAutoImagePrompt(rawPrompt);
    if (autoImgPrompt) {
      await handleGenerateNanoBanana(undefined, autoImgPrompt, currentAttachments);
      return;
    }

    const effectivePrompt = parsedSlash.command ? parsedSlash.rewrittenPrompt : rawPrompt;
    const userText = effectivePrompt.trim() || `Analyze attached file(s): ${currentAttachments.map(a => a.name).join(', ')}`;
    setInputMessage('');
    setAttachments([]);
    setShowStickerTray(false);

    const targetSessionId = sanitizeId(activeSession.id, 'session');
    const userMsgId = sanitizeId(`msg_u_${Date.now()}`, 'msg');
    const userSeq = activeSession.messages.length;
    const storedUserText = currentAttachments.length > 0
      ? `${userText}\n\n[Attachments: ${currentAttachments.map(a => a.name).join(', ')}]`
      : userText;

    const newUserMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      text: sanitizeMessageText(storedUserText),
      timestamp: Date.now(),
      seq: userSeq,
      attachmentNames: currentAttachments.map(a => a.name),
    };
    stampMessageBubbleFrame(userMsgId, selectedBubbleFrameId);

    const isFirstUserMessage = activeSession.messages.filter(m => m.role === 'user').length === 0;
    const computedTitle = isFirstUserMessage
      ? summarizeLocalIdeaTitle(userText)
      : sanitizeTitle(activeSession.title);

    const priorMessages = [...activeSession.messages];

    // Update local state optimistically
    updateSessions(prev =>
      prev.map(session => {
        if (session.id === activeSession.id) {
          return {
            ...session,
            title: computedTitle,
            updatedAt: Date.now(),
            messages: [...session.messages, newUserMsg],
          };
        }
        return session;
      })
    );

    // Sync user message to Firestore if cloud sync is active (skipped in Temporary Chat mode)
    if (canUseCloudSync && uid && !tempChatMode) {
      const chatPath = `users/${uid}/chats/${targetSessionId}`;
      try {
        setIsCloudSyncing(true);
        if (!remoteSessionIdsRef.current.has(targetSessionId)) {
          await pushSessionToFirestore(uid, {
            ...activeSession,
            id: targetSessionId,
            title: computedTitle,
            messages: [...activeSession.messages, newUserMsg],
          });
        } else {
          const batch = writeBatch(db);
          const chatRef = doc(db, 'users', uid, 'chats', targetSessionId);
          const msgRef = doc(db, 'users', uid, 'chats', targetSessionId, 'messages', userMsgId);

          batch.set(msgRef, {
            id: userMsgId,
            chatId: targetSessionId,
            userId: uid,
            role: 'user',
            text: newUserMsg.text,
            seq: userSeq,
            createdAt: serverTimestamp(),
          });

          batch.update(chatRef, {
            ...(isFirstUserMessage ? { title: computedTitle } : {}),
            updatedAt: serverTimestamp(),
          });

          await batch.commit();
        }
      } catch (err) {
        reportFirestoreError(err, OperationType.WRITE, chatPath);
      } finally {
        setIsCloudSyncing(false);
      }
    }

    const detectedDocIntent = detectDocumentIntent(userText);

    await runChatCompletionTurn({
      sessionId: activeSession.id,
      priorMessages,
      userPromptText: userText,
      userSeq,
      currentTitle: computedTitle,
      isFirstUserMessage,
      turnAttachments: currentAttachments,
      documentIntent: detectedDocIntent,
    });
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    await dispatchChatPrompt(inputMessage);
  };

  const handleSaveEditedUserMessage = async (msgId: string) => {
    if (!activeSession || isLoading) return;
    const trimmed = editingMsgText.trim();
    if (!trimmed) return;

    const msgIdx = activeSession.messages.findIndex(m => m.id === msgId);
    if (msgIdx < 0) return;

    const targetSessionId = sanitizeId(activeSession.id, 'session');
    const keptPrior = activeSession.messages.slice(0, msgIdx);
    const removedTrailing = activeSession.messages.slice(msgIdx);
    const newUserMsgId = sanitizeId(`msg_u_${Date.now()}`, 'msg');
    const newSeq = keptPrior.length;

    const updatedUserMsg: ChatMessage = {
      id: newUserMsgId,
      role: 'user',
      text: sanitizeMessageText(trimmed),
      timestamp: Date.now(),
      seq: newSeq,
    };

    const isFirstUser = keptPrior.filter(m => m.role === 'user').length === 0;
    const nextTitle = isFirstUser ? summarizeLocalIdeaTitle(trimmed) : sanitizeTitle(activeSession.title);

    setEditingMsgId(null);
    setEditingMsgText('');

    updateSessions(prev =>
      prev.map(s =>
        s.id === activeSession.id
          ? { ...s, title: nextTitle, updatedAt: Date.now(), messages: [...keptPrior, updatedUserMsg] }
          : s
      )
    );

    if (canUseCloudSync && uid && !tempChatMode && remoteSessionIdsRef.current.has(targetSessionId)) {
      const chatPath = `users/${uid}/chats/${targetSessionId}`;
      try {
        setIsCloudSyncing(true);
        const batch = writeBatch(db);
        removedTrailing.forEach(oldMsg => {
          batch.delete(doc(db, 'users', uid, 'chats', targetSessionId, 'messages', sanitizeId(oldMsg.id, 'msg')));
        });
        batch.set(doc(db, 'users', uid, 'chats', targetSessionId, 'messages', newUserMsgId), {
          id: newUserMsgId,
          chatId: targetSessionId,
          userId: uid,
          role: 'user',
          text: updatedUserMsg.text,
          seq: newSeq,
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'users', uid, 'chats', targetSessionId), {
          title: nextTitle,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (err) {
        reportFirestoreError(err, OperationType.WRITE, chatPath);
      } finally {
        setIsCloudSyncing(false);
      }
    }

    await runChatCompletionTurn({
      sessionId: activeSession.id,
      priorMessages: keptPrior,
      userPromptText: trimmed,
      userSeq: newSeq,
      currentTitle: nextTitle,
      isFirstUserMessage: isFirstUser,
    });
  };

  const handleReloadModelResponse = async (modelMsgId: string) => {
    if (!activeSession || isLoading) return;
    const modelIdx = activeSession.messages.findIndex(m => m.id === modelMsgId);
    if (modelIdx <= 0) return;

    // Locate closest preceding user message
    let userIdx = -1;
    for (let i = modelIdx - 1; i >= 0; i--) {
      if (activeSession.messages[i].role === 'user') {
        userIdx = i;
        break;
      }
    }
    if (userIdx < 0) return;

    const promptMsg = activeSession.messages[userIdx];
    const priorBeforePrompt = activeSession.messages.slice(0, userIdx);
    const keptIncludingPrompt = activeSession.messages.slice(0, userIdx + 1);
    const removedTrailing = activeSession.messages.slice(userIdx + 1);
    const targetSessionId = sanitizeId(activeSession.id, 'session');

    updateSessions(prev =>
      prev.map(s =>
        s.id === activeSession.id
          ? { ...s, updatedAt: Date.now(), messages: keptIncludingPrompt }
          : s
      )
    );

    if (canUseCloudSync && uid && !tempChatMode && remoteSessionIdsRef.current.has(targetSessionId)) {
      const chatPath = `users/${uid}/chats/${targetSessionId}`;
      try {
        setIsCloudSyncing(true);
        const batch = writeBatch(db);
        removedTrailing.forEach(oldMsg => {
          batch.delete(doc(db, 'users', uid, 'chats', targetSessionId, 'messages', sanitizeId(oldMsg.id, 'msg')));
        });
        batch.update(doc(db, 'users', uid, 'chats', targetSessionId), {
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (err) {
        reportFirestoreError(err, OperationType.DELETE, chatPath);
      } finally {
        setIsCloudSyncing(false);
      }
    }

    await runChatCompletionTurn({
      sessionId: activeSession.id,
      priorMessages: priorBeforePrompt,
      userPromptText: promptMsg.text,
      userSeq: promptMsg.seq ?? userIdx,
      currentTitle: sanitizeTitle(activeSession.title),
      isFirstUserMessage: false,
    });
  };

  const filteredSessions = chatSearchQuery.trim()
    ? sessions.filter(s => {
        const q = chatSearchQuery.toLowerCase();
        return (
          s.title.toLowerCase().includes(q) ||
          s.messages.some(m => m.text.toLowerCase().includes(q))
        );
      })
    : sessions;

  const getBubbleClass = (role: 'user' | 'model', idx: number) => {
    if (bubbleStyle === 'multibubble') {
      if (role === 'user') {
        const userPalettes = [
          'bg-gradient-to-br from-indigo-600 to-violet-600 text-white rounded-3xl rounded-br-md shadow-md',
          'bg-gradient-to-br from-cyan-600 to-blue-600 text-white rounded-3xl rounded-br-md shadow-md',
        ];
        return userPalettes[idx % userPalettes.length];
      }
      const aiPalettes = [
        'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 border border-slate-700 dark:border-cyan-300 rounded-3xl rounded-bl-md shadow-md',
        'bg-indigo-950 text-white dark:bg-indigo-50 dark:text-slate-950 border border-indigo-700 dark:border-indigo-300 rounded-3xl rounded-bl-md shadow-md',
        'bg-emerald-950 text-white dark:bg-emerald-50 dark:text-slate-950 border border-emerald-700 dark:border-emerald-300 rounded-3xl rounded-bl-md shadow-md',
      ];
      return aiPalettes[idx % aiPalettes.length];
    }

    if (bubbleStyle === 'glass') {
      return role === 'user'
        ? 'bg-white/90 text-slate-950 border border-slate-300 dark:bg-indigo-600/90 dark:border-indigo-400/50 dark:text-white backdrop-blur-md rounded-2xl shadow-lg'
        : 'bg-slate-900/90 text-white border border-slate-700 dark:bg-white/95 dark:border-white dark:text-slate-950 backdrop-blur-md rounded-2xl shadow-lg';
    }

    if (bubbleStyle === 'minimal') {
      return role === 'user'
        ? 'bg-white text-slate-950 dark:bg-slate-900 dark:text-white rounded-xl border border-slate-300 dark:border-slate-700'
        : 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 rounded-xl border border-slate-800 dark:border-slate-200 shadow-sm';
    }

    // Classic Default: Strict polarity inverse between Sender & AI Answer across Light & Black themes
    return role === 'user'
      ? 'bg-white text-slate-950 border border-slate-300 dark:bg-indigo-600 dark:text-white dark:border-indigo-400/50 font-medium rounded-2xl shadow-sm'
      : 'bg-slate-900 text-white border border-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:border-white/90 rounded-2xl shadow-md';
  };

  return (
    <div className="relative flex flex-col md:flex-row h-[calc(100dvh-9.6rem-env(safe-area-inset-bottom))] md:h-[82dvh] min-h-[420px] bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xl transition-colors">
      {/* Mobile Sidebar Backdrop */}
      {showMobileSidebar && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs md:hidden"
          onClick={() => setShowMobileSidebar(false)}
        />
      )}

      {/* Sidebar: New Chat Button, Search & Chat List (Slide-over drawer on mobile, static sidebar on desktop) */}
      <aside
        className={`${
          showMobileSidebar
            ? 'fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] flex shadow-2xl'
            : 'hidden md:flex'
        } md:static md:w-72 lg:w-80 border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0a0f1d] flex-col shrink-0`}
      >
        {/* Header / New Chat Action */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800/80 space-y-2.5">
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                handleNewChat();
                setShowMobileSidebar(false);
              }}
              className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/30 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setShowMobileSidebar(false)}
              aria-label="Close chat list"
              className="md:hidden p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Search Chats Filter */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={chatSearchQuery}
              onChange={e => setChatSearchQuery(e.target.value)}
              placeholder="Search chats..."
              className="w-full bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-lg pl-8 pr-7 py-1.5 text-xs text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            {chatSearchQuery && (
              <button
                type="button"
                onClick={() => setChatSearchQuery('')}
                className="absolute right-2 top-2 text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Chat List Section */}
        <div className="p-3 flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-2 flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
            Chat List ({filteredSessions.length})
          </span>
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-1">
          {filteredSessions.map(session => {
            const isActive = session.id === activeSession?.id;
            const isEditingThis = editingChatId === session.id;

            return (
              <div
                key={session.id}
                onClick={() => {
                  if (!isEditingThis) {
                    setActiveSessionId(session.id);
                    setShowMobileSidebar(false);
                  }
                }}
                className={`group flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-all ${
                  isActive
                    ? 'bg-indigo-600/15 dark:bg-indigo-600/20 text-indigo-950 dark:text-white border border-indigo-500/40 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-200 border border-transparent'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-1.5">
                  <MessageCircle
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-indigo-500 dark:text-indigo-400' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    {isEditingThis ? (
                      <form
                        onSubmit={e => {
                          e.preventDefault();
                          void handleRenameSession(session.id);
                        }}
                        onClick={e => e.stopPropagation()}
                        className="flex items-center gap-1"
                      >
                        <input
                          type="text"
                          value={editingTitleValue}
                          onChange={e => setEditingTitleValue(e.target.value)}
                          maxLength={120}
                          autoFocus
                          className="w-full bg-white dark:bg-slate-950 border border-indigo-500 rounded px-1.5 py-0.5 text-xs text-slate-900 dark:text-white focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="p-1 rounded bg-emerald-600 text-white shrink-0 cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                      </form>
                    ) : (
                      <>
                        <p className="text-xs font-semibold truncate leading-tight">
                          {session.title || 'New Conversation'}
                        </p>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500">
                          {new Date(session.updatedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {!isEditingThis && (
                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        setEditingChatId(session.id);
                        setEditingTitleValue(session.title || 'New Conversation');
                      }}
                      title="Rename Chat"
                      className="p-1.5 rounded-lg hover:bg-indigo-500/20 hover:text-indigo-500 dark:hover:text-indigo-300 text-slate-400 dark:text-slate-500 transition-all cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={e => handleDeleteSession(session.id, e)}
                      title="Delete Chat"
                      className="p-1.5 rounded-lg hover:bg-rose-500/20 hover:text-rose-500 dark:hover:text-rose-400 text-slate-400 dark:text-slate-500 transition-all cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </aside>

      {/* Voice Studio Modal */}
      <VoiceStudioModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        settings={voiceSettings}
        onUpdateSettings={setVoiceSettings}
        onPreviewVoice={handlePreviewVoice}
        previewingVoice={previewingVoice}
        onStopPlayback={stopAudioPlayback}
        isPlayingAudio={Boolean(playingMsgId)}
      />

      {/* Customize NeXuS Studio Modal (Custom Behavior Chat Box, Bubbles + Upload, 13 Backgrounds, 40 Filters, System Connector) */}
      <NexusCustomizeModal
        isOpen={showCustomizeModal}
        onClose={() => setShowCustomizeModal(false)}
        initialTab={customizeInitialTab}
        rules={customRules}
        onUpdateRules={handleUpdateCustomRules}
        systemConnectors={systemConnectors}
        onUpdateSystemConnectors={handleUpdateSystemConnectors}
        selectedBubbleFrameId={selectedBubbleFrameId}
        onSelectBubbleFrame={handleSelectBubbleFrame}
        customBubbleFrames={customBubbleFrames}
        onAddCustomBubbleFrame={handleAddCustomBubbleFrame}
        onDeleteCustomBubbleFrame={handleDeleteCustomBubbleFrame}
        bubbleApplyMode={bubbleApplyMode}
        onChangeBubbleApplyMode={handleChangeBubbleApplyMode}
        selectedBgId={selectedBgId}
        customBgDataUrl={customBgDataUrl}
        onSelectBg={handleSelectBg}
        selectedFilterId={selectedFilterId}
        onSelectFilter={handleSelectFilter}
        safeMode={Boolean(ageProfile?.ageGroup === 'under18' && ageProfile?.safeModeEnabled)}
      />

      {/* Main Chat Interface */}
      <section className="flex-1 flex flex-col bg-slate-50/70 dark:bg-[#0f1629] overflow-hidden min-h-0">
        {/* Chat Top Bar */}
        <div className="px-3 sm:px-6 py-2.5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1224] flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setShowMobileSidebar(true)}
              aria-label="Open chat list"
              className="md:hidden p-2 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
            <div className="w-7 h-7 rounded-lg bg-indigo-500/15 dark:bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                {activeSession?.title || 'New Conversation'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono flex items-center gap-2">
                <span className="truncate">
                  {tempChatMode ? 'Temporary Chat (Not Saved)' : 'NeXuS Omni Assistant'}
                </span>
                {ageProfile?.ageGroup === 'under18' && (
                  <span className="text-amber-600 dark:text-amber-300 flex items-center gap-1 shrink-0">
                    · <Clock className="w-3 h-3" /> {inBedtimeLock ? 'Curfew' : formatCountdown(remainingSeconds)}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Compact Status Badge */}
            {!isOnline ? (
              <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[11px] font-semibold">
                <WifiOff className="w-3 h-3" />
                <span className="hidden sm:inline">Offline</span>
              </div>
            ) : canUseCloudSync ? (
              <div
                title={`All ${sessions.length} chats synced to ${firebaseUser?.email}`}
                className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold max-w-[140px]"
              >
                {isCloudSyncing ? (
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                ) : (
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                )}
                <span className="truncate">{isCloudSyncing ? 'Syncing...' : 'Synced'}</span>
              </div>
            ) : !isCloudConnected ? (
              <div className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                <CloudOff className="w-3 h-3" />
                <span>Cache</span>
              </div>
            ) : !firebaseUser ? (
              <button
                onClick={onOpenSecurity}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold transition-all cursor-pointer"
              >
                <LogIn className="w-3 h-3" />
                <span className="hidden sm:inline">Sign in</span>
              </button>
            ) : (
              <button
                onClick={onOpenSecurity}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-semibold transition-all cursor-pointer"
              >
                <ShieldAlert className="w-3 h-3" />
                <span className="hidden sm:inline">Verify</span>
              </button>
            )}

            {/* Compact Thinking Level Button (1.0 → 5.5) */}
            {(() => {
              const tMeta = getThinkingLevelMeta(thinkingLevelNum);
              return (
                <div ref={thinkingPopoverRef} className="relative">
                  <button
                    type="button"
                    id="chat-thinking-level-btn"
                    onClick={() => setShowThinkingPopover(prev => !prev)}
                    title={`Thinking Level ${thinkingLevelNum.toFixed(1)}/5.5 — ${tMeta.title}`}
                    className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${tMeta.badgeClass}`}
                  >
                    <Brain className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-mono">{thinkingLevelNum.toFixed(1)}</span>
                    <span className="hidden sm:inline">{tMeta.shortLabel}</span>
                    <ChevronDown className="w-3 h-3 opacity-70 hidden sm:inline" />
                  </button>

                  {showThinkingPopover && (
                    <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-72 rounded-2xl bg-white dark:bg-[#0d1425] border border-slate-200 dark:border-slate-700 shadow-2xl p-3.5 space-y-3 text-xs">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <Brain className="w-4 h-4 text-indigo-500" />
                            <span>Thinking Level</span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {tMeta.title}
                          </p>
                        </div>
                        <span className={`px-2 py-0.5 rounded-lg border font-mono font-bold text-xs ${tMeta.badgeClass}`}>
                          {thinkingLevelNum.toFixed(1)} / 5.5
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <input
                          type="range"
                          min={THINKING_LEVEL_MIN}
                          max={THINKING_LEVEL_MAX}
                          step={THINKING_LEVEL_STEP}
                          value={thinkingLevelNum}
                          onChange={e => setThinkingLevelNum(clampThinkingLevel(Number(e.target.value)))}
                          aria-label="Thinking Level from 1.0 to 5.5"
                          className="w-full accent-indigo-600 cursor-pointer"
                        />
                        <div className="flex justify-between text-[10px] font-mono text-slate-400">
                          <span>1.0 Fast</span>
                          <span>2.5</span>
                          <span>4.0</span>
                          <span>5.5 Ultra</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5">
                        {THINKING_PRESETS.map(p => (
                          <button
                            key={p.value}
                            type="button"
                            onClick={() => setThinkingLevelNum(p.value)}
                            className={`py-1.5 rounded-lg border text-[11px] font-bold transition-all cursor-pointer ${
                              thinkingLevelNum === p.value
                                ? 'bg-indigo-600 text-white border-indigo-400 shadow-sm'
                                : 'bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                            }`}
                          >
                            {p.value.toFixed(1)}
                          </button>
                        ))}
                      </div>

                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        {tMeta.description}
                      </p>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Compact Multi-Language Instant Flip Selector */}
            <select
              value={chatLang}
              onChange={e => setChatLang(e.target.value as ConversationLangCode)}
              aria-label="Response language"
              title="Instant Response Language Flip"
              className="hidden sm:block min-h-[38px] px-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-slate-100 cursor-pointer focus:outline-none focus:border-cyan-400"
            >
              {CONVERSATION_LANGUAGES.map(l => (
                <option key={l.code} value={l.code}>
                  {l.short}
                </option>
              ))}
            </select>

            {/* Single Clean 3-Dots Tools Menu Button (holds all hidden message box & chat actions!) */}
            <div ref={chatToolsMenuRef} className="relative">
              <button
                type="button"
                id="chat-top-more-btn"
                onClick={() => setShowChatToolsMenu(prev => !prev)}
                aria-label="Open chat tools menu"
                title="All Chat & Message Tools"
                className={`min-w-[38px] min-h-[38px] rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                  showChatToolsMenu || showNanoBanana || webSearchEnabled || agenticMode
                    ? 'bg-indigo-600 text-white border-indigo-400 shadow-md'
                    : 'bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                }`}
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {showChatToolsMenu && (
                <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-64 max-h-[75dvh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0d1425] border border-slate-200 dark:border-slate-700 shadow-2xl p-1.5 space-y-0.5 text-xs">
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Message Box Tools
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setShowChatToolsMenu(false);
                      fileInputRef.current?.click();
                    }}
                    disabled={isLoading || isGeneratingImage || attachments.length >= 3}
                    className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-slate-800 dark:text-slate-100 font-semibold cursor-pointer disabled:opacity-40"
                  >
                    <span className="flex items-center gap-2.5"><Paperclip className="w-4 h-4 text-slate-500" /> Attach File / Photo</span>
                    {attachments.length > 0 && <span className="font-mono text-[10px] text-cyan-500">{attachments.length}/3</span>}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowChatToolsMenu(false);
                      setShowNanoBanana(prev => !prev);
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5"><ImagePlus className="w-4 h-4 text-amber-500" /> Image Create / Edit</span>
                    <span className={`text-[10px] font-bold ${showNanoBanana ? 'text-amber-500' : 'text-slate-400'}`}>
                      {showNanoBanana ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowChatToolsMenu(false);
                      setShowStickerTray(prev => !prev);
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5"><Smile className="w-4 h-4 text-indigo-400" /> Emojis &amp; Stickers</span>
                    <span className="text-[10px] text-slate-400">{showStickerTray ? 'OPEN' : ''}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowChatToolsMenu(false);
                      setWebSearchEnabled(prev => !prev);
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5"><Globe className="w-4 h-4 text-cyan-500" /> Live Web Search</span>
                    <span className={`text-[10px] font-bold ${webSearchEnabled ? 'text-cyan-500' : 'text-slate-400'}`}>
                      {webSearchEnabled ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Power Features &amp; Controls
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setShowChatToolsMenu(false);
                      window.dispatchEvent(new CustomEvent('nexus-open-age-verify'));
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5"><UserCheck className="w-4 h-4 text-emerald-500" /> Age Verification</span>
                    <span className="text-[10px] text-slate-400">
                      {ageProfile?.ageGroup === 'under18' ? '<18' : '18+'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowChatToolsMenu(false);
                      setShowAgenticModal(true);
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5"><Cpu className="w-4 h-4 text-purple-500" /> Multi-AI Arena</span>
                    <span className="text-[10px] font-bold text-slate-400">{agenticMode ? `${activeAgentCount} AIs` : 'OFF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowChatToolsMenu(false);
                      setCustomizeInitialTab('rules');
                      setShowCustomizeModal(true);
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                  >
                    <SlidersHorizontal className="w-4 h-4 text-purple-400" /> Customize &amp; Style
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowChatToolsMenu(false);
                      setCustomizeInitialTab('systems');
                      setShowCustomizeModal(true);
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5"><Plug className="w-4 h-4 text-emerald-500" /> External Systems</span>
                    <span className="text-[10px] font-mono text-slate-400">
                      {systemConnectors.filter(s => s.active).length || ''}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowChatToolsMenu(false);
                      setShowThemeLab(prev => !prev);
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                  >
                    <Palette className="w-4 h-4 text-pink-400" /> Theme &amp; Bubble Lab
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowChatToolsMenu(false);
                      toggleJarvisHud();
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5"><Hand className="w-4 h-4 text-cyan-400" /> NeXuLa Hand</span>
                    <span className="text-[10px] font-bold text-slate-400">{jarvisHudOpen ? 'ON' : ''}</span>
                  </button>

                  <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

                  <button
                    type="button"
                    onClick={() => {
                      setShowChatToolsMenu(false);
                      setIsVoiceModalOpen(true);
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5"><AudioLines className="w-4 h-4 text-cyan-500" /> Voice Studio</span>
                    <span className="text-[10px] text-slate-400">{voiceSettings.voiceName}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (playingMsgId) stopAudioPlayback();
                      setVoiceSettings(prev => ({ ...prev, autoSpeak: !prev.autoSpeak }));
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      {voiceSettings.autoSpeak ? <Volume2 className="w-4 h-4 text-emerald-500" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
                      Auto-Speak Replies
                    </span>
                    <span className={`text-[10px] font-bold ${voiceSettings.autoSpeak ? 'text-emerald-500' : 'text-slate-400'}`}>
                      {voiceSettings.autoSpeak ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowChatToolsMenu(false);
                      handleExportActiveChat();
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-slate-400" /> Export Chat (.md)
                  </button>

                  <div className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-1.5 my-1">
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400">
                      <span>LIVE BRAIN METER</span>
                      <span className="font-mono text-cyan-500">
                        {dailyQuota.imagesUsed}/{dailyQuota.dailyImageSoftCap} img
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-amber-400 transition-all"
                        style={{
                          width: `${Math.min(100, Math.round((dailyQuota.imagesUsed / Math.max(1, dailyQuota.dailyImageSoftCap)) * 100))}%`,
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowChatToolsMenu(false);
                        window.dispatchEvent(new CustomEvent('nexus-open-privacy-vault'));
                      }}
                      className="w-full pt-1 flex items-center justify-between text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 cursor-pointer"
                    >
                      <span className="flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" /> Protected by NeXuS Shield
                      </span>
                      <span>Vault →</span>
                    </button>
                  </div>

                  {/* Mobile Language Flip inside 3-dots menu */}
                  <div className="sm:hidden px-2.5 py-1.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Language</span>
                    <select
                      value={chatLang}
                      onChange={e => setChatLang(e.target.value as ConversationLangCode)}
                      className="rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-bold text-slate-800 dark:text-slate-100"
                    >
                      {CONVERSATION_LANGUAGES.map(l => (
                        <option key={l.code} value={l.code}>{l.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Smart Workspace
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setShowChatToolsMenu(false);
                      setTempChatMode(prev => !prev);
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <EyeOff className={`w-4 h-4 ${tempChatMode ? 'text-amber-500' : 'text-slate-400'}`} />
                      Temporary Chat
                    </span>
                    <span className={`text-[10px] font-bold ${tempChatMode ? 'text-amber-500' : 'text-slate-400'}`}>
                      {tempChatMode ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowChatToolsMenu(false);
                      setShowPersonasModal(true);
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Sparkles className="w-4 h-4 text-indigo-400" />
                      Custom Personas
                    </span>
                    <span className="text-[10px] text-slate-400 truncate max-w-[78px]">
                      {[...BUILTIN_PERSONAS, ...customPersonas].find(p => p.id === activePersonaId)?.name || 'Standard'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowChatToolsMenu(false);
                      setShowPinnedModal(true);
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Bookmark className="w-4 h-4 text-amber-400" />
                      Pinned Answers
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">{pinnedMsgIds.length || ''}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowChatToolsMenu(false);
                      const lastModel = [...(activeSession?.messages || [])]
                        .reverse()
                        .find(m => m.role === 'model');
                      handleOpenInCanvas(lastModel?.text || '', activeSession?.title);
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-slate-800 dark:text-slate-100 font-semibold cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-cyan-400" /> Open Canvas Draft
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Active Multi-Agent Side-by-Side Banner */}
        {agenticMode && (
          <div className="px-4 sm:px-6 py-2 bg-purple-500/10 dark:bg-[#101631] border-b border-purple-500/25 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-purple-700 dark:text-purple-300">Active AIs:</span>
              {agentSlots.slice(0, activeAgentCount).map((ag, i) => (
                <span
                  key={ag.slot}
                  className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-cyan-200 font-semibold"
                >
                  {i + 1}. {ag.name}
                </span>
              ))}
            </div>
            <div className="flex items-center gap-1">
              {([1, 2, 3, 4] as const).map(cnt => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setActiveAgentCount(cnt)}
                  className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                    activeAgentCount === cnt
                      ? 'bg-purple-600 text-white'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {cnt} AI{cnt > 1 ? 's' : ''}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Chat Lab Multi-Agent (Up to 4 AI Agents) & Auto AI Name Detection Modal */}
        {showAgenticModal && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-700 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-base">
                  <KeyRound className="w-5 h-5 text-purple-500" />
                  <span>Agentic Multi-AI Arena (Up to 4 Agents)</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAgenticModal(false)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Connect 1 to 4 AI Agents side-by-side. Paste any API key (Gemini, ChatGPT OpenAI, Claude, Groq, Grok, OpenRouter) to automatically detect its AI name, then ask one question and see all answers left and right simultaneously. Keys stay in memory only.
              </p>

              {/* Agent Count Switcher (1 to 4) */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 dark:bg-slate-900 p-2 rounded-xl border border-slate-200 dark:border-slate-800">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 px-1">
                  Number of AI Agents:
                </span>
                <div className="flex items-center gap-1.5">
                  {([1, 2, 3, 4] as const).map(count => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setActiveAgentCount(count)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                        activeAgentCount === count
                          ? 'bg-purple-600 text-white shadow'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {count === 2 ? '2 (Left & Right)' : `${count} Agent${count > 1 ? 's' : ''}`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Configured Agent Slots (1..activeAgentCount) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {agentSlots.slice(0, activeAgentCount).map((ag, idx) => (
                  <div
                    key={ag.slot}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase text-purple-600 dark:text-cyan-300">
                        Agent {ag.slot} {activeAgentCount === 2 ? (idx === 0 ? '(Left)' : '(Right)') : ''}
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                        {ag.provider.toUpperCase()} {ag.verified ? '· Verified' : ''}
                      </span>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400 mb-1">
                        Detected AI Name
                      </label>
                      <input
                        type="text"
                        value={ag.name}
                        onChange={e =>
                          setAgentSlots(prev =>
                            prev.map(s => (s.slot === ag.slot ? { ...s, name: e.target.value } : s))
                          )
                        }
                        className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400 mb-1">
                        API Key (Optional — blank uses NeXuS AI)
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="password"
                          value={ag.apiKey}
                          onChange={e => {
                            const val = e.target.value;
                            const hint = hintAgentProviderFromKey(val, ag.slot);
                            setAgentSlots(prev =>
                              prev.map(s =>
                                s.slot === ag.slot
                                  ? {
                                      ...s,
                                      apiKey: val,
                                      name: hint.name,
                                      provider: hint.provider,
                                      verified: false,
                                      note: hint.note,
                                    }
                                  : s
                              )
                            );
                          }}
                          onBlur={async e => {
                            const keyVal = e.target.value.trim();
                            if (!keyVal) return;
                            setDetectingSlot(ag.slot);
                            try {
                              const r = await fetch('/api/agentic/detect', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ apiKey: keyVal }),
                              });
                              if (r.ok) {
                                const info = await r.json();
                                setAgentSlots(prev =>
                                  prev.map(s =>
                                    s.slot === ag.slot
                                      ? {
                                          ...s,
                                          name: info.aiName || s.name,
                                          provider: info.provider || s.provider,
                                          verified: Boolean(info.verified),
                                          note: info.note || s.note,
                                        }
                                      : s
                                  )
                                );
                              }
                            } finally {
                              setDetectingSlot(null);
                            }
                          }}
                          placeholder="Paste API key to detect AI..."
                          className="flex-1 min-w-0 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            setDetectingSlot(ag.slot);
                            try {
                              const r = await fetch('/api/agentic/detect', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ apiKey: ag.apiKey.trim() }),
                              });
                              if (r.ok) {
                                const info = await r.json();
                                setAgentSlots(prev =>
                                  prev.map(s =>
                                    s.slot === ag.slot
                                      ? {
                                          ...s,
                                          name: info.aiName || s.name,
                                          provider: info.provider || s.provider,
                                          verified: Boolean(info.verified),
                                          note: info.note || s.note,
                                        }
                                      : s
                                  )
                                );
                              }
                            } finally {
                              setDetectingSlot(null);
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer shrink-0"
                        >
                          {detectingSlot === ag.slot ? '...' : 'Detect'}
                        </button>
                      </div>
                    </div>

                    {ag.note && (
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate" title={ag.note}>
                        {ag.note}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                {agenticMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setAgenticMode(false);
                      setShowAgenticModal(false);
                    }}
                    className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-bold cursor-pointer"
                  >
                    Back to Single AI
                  </button>
                )}
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setShowAgenticModal(false)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const activeSlice = agentSlots.slice(0, activeAgentCount);
                      const unverifiedWithKeys = activeSlice.filter(a => a.apiKey.trim() && !a.verified);
                      if (unverifiedWithKeys.length > 0) {
                        await Promise.all(
                          unverifiedWithKeys.map(async a => {
                            try {
                              const r = await fetch('/api/agentic/detect', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ apiKey: a.apiKey.trim() }),
                              });
                              if (r.ok) {
                                const info = await r.json();
                                setAgentSlots(prev =>
                                  prev.map(s =>
                                    s.slot === a.slot
                                      ? {
                                          ...s,
                                          name: info.aiName || s.name,
                                          provider: info.provider || s.provider,
                                          verified: Boolean(info.verified),
                                          note: info.note || s.note,
                                        }
                                      : s
                                  )
                                );
                              }
                            } catch {
                              // Keep instant client hint if network probe fails
                            }
                          })
                        );
                      }
                      setAgenticMode(true);
                      setShowAgenticModal(false);
                    }}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold cursor-pointer shadow-lg"
                  >
                    Start {activeAgentCount}-Agent Side-by-Side Chat
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Theme & Multi-Bubble Lab Drawer */}
        {showThemeLab && (
          <div className="px-4 sm:px-6 py-3 bg-indigo-50/70 dark:bg-[#0a1122] border-b border-indigo-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span className="font-bold text-slate-900 dark:text-white">Theme & Bubble Lab</span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Surface Dark / Light Toggle */}
              {onChangeThemeMode && (
                <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => onChangeThemeMode('dark')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                      themeMode === 'dark'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Moon className="w-3 h-3" /> Black
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeThemeMode('light')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                      themeMode === 'light'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Sun className="w-3 h-3" /> Light
                  </button>
                </div>
              )}

              {/* Bubble Style Selector */}
              <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-0.5">
                {(
                  [
                    { id: 'classic', label: 'Classic' },
                    { id: 'multibubble', label: 'Multi-Bubble' },
                    { id: 'glass', label: 'Glass' },
                    { id: 'minimal', label: 'Minimal' },
                  ] as const
                ).map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBubbleStyle(opt.id)}
                    className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                      bubbleStyle === opt.id
                        ? 'bg-cyan-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Quick Jump Shortcuts to Suggested + Uploaded Bubbles, 13 Backgrounds & 40 Filters */}
              <button
                type="button"
                onClick={() => {
                  setCustomizeInitialTab('bubbles');
                  setShowCustomizeModal(true);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-pink-600 text-white font-bold text-[11px] cursor-pointer shadow-sm"
              >
                Bubbles + Upload
              </button>
              <button
                type="button"
                onClick={() => {
                  setCustomizeInitialTab('backgrounds');
                  setShowCustomizeModal(true);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer shadow-sm"
              >
                13 Backgrounds
              </button>
              <button
                type="button"
                onClick={() => {
                  setCustomizeInitialTab('filters');
                  setShowCustomizeModal(true);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[11px] cursor-pointer shadow-sm"
              >
                40 Filters {selectedFilterId !== 'none' ? `(#${CHAT_FILTERS_40.find(f => f.id === selectedFilterId)?.index || 1})` : ''}
              </button>
            </div>
          </div>
        )}

        {/* Message Stream (Applies Selected 13/Device Background + 40-Filter Visual Grading) */}
        {(() => {
          const activeFilterObj = CHAT_FILTERS_40.find(f => f.id === selectedFilterId) || CHAT_FILTERS_40[0];
          const activeBgPreset = CHAT_BACKGROUNDS_13.find(b => b.id === selectedBgId);
          const bgImageSrc =
            selectedBgId === 'custom_upload'
              ? customBgDataUrl
              : activeBgPreset?.imageUrl || '';
          const filterInlineStyle: React.CSSProperties | undefined =
            activeFilterObj.cssFilter !== 'none' || activeFilterObj.overlayStyle
              ? {
                  filter: activeFilterObj.cssFilter !== 'none' ? activeFilterObj.cssFilter : undefined,
                  backgroundColor: activeFilterObj.overlayStyle,
                }
              : undefined;
          return (
        <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
          {selectedBgId !== 'default' && (bgImageSrc || activeBgPreset) && (
            <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
              {bgImageSrc ? (
                <img
                  src={bgImageSrc}
                  alt={activeBgPreset?.name || 'Custom Chat Wallpaper'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div
                  style={{ background: activeBgPreset?.backgroundCss }}
                  className="w-full h-full"
                />
              )}
              <div
                className={`absolute inset-0 ${
                  activeBgPreset?.scrimClass || 'bg-slate-950/55 dark:bg-slate-950/65'
                }`}
              />
            </div>
          )}

          <div
            ref={chatScrollContainerRef}
            style={filterInlineStyle}
            className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-4 transition-[filter] duration-300"
          >
          {/* Active NeXuS Bot Mode Banner */}
          {activeBot && (() => {
            const themeMeta = BOT_THEME_META[activeBot.theme] || BOT_THEME_META['marble-gold'];
            const capLabels = [
              activeBot.capabilities.chat ? 'Chat' : null,
              activeBot.capabilities.webCode ? 'Web/Code' : null,
              activeBot.capabilities.imageFlux ? 'FLUX.1' : null,
              activeBot.capabilities.music ? 'Music' : null,
              activeBot.capabilities.fileExport ? 'Files' : null,
            ].filter(Boolean) as string[];
            const isFreshThread = !activeSession || activeSession.messages.length === 0;
            return (
              <div
                className={`rounded-2xl border bg-gradient-to-r ${themeMeta.bannerClass} p-3 sm:p-3.5 space-y-2.5 shadow-sm`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-white/85 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-lg shrink-0">
                      {activeBot.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {activeBot.name}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-400/40">
                          Bot Mode
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                        {activeBot.role}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onOpenBots && (
                      <button
                        type="button"
                        onClick={onOpenBots}
                        className="min-h-[30px] px-2.5 rounded-lg bg-white/80 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer hover:border-amber-400"
                      >
                        Switch
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        saveActiveBotId(null);
                        setActiveBotId(null);
                      }}
                      className="min-h-[30px] px-2.5 rounded-lg bg-slate-900/10 dark:bg-white/10 hover:bg-rose-500/20 border border-slate-400/30 text-[11px] font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                    >
                      Exit Bot
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {capLabels.map(lbl => (
                    <span
                      key={lbl}
                      className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white/70 dark:bg-slate-950/55 border border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-300"
                    >
                      {lbl}
                    </span>
                  ))}
                  {activeBot.capabilities.music && onOpenMusic && (
                    <button
                      type="button"
                      onClick={onOpenMusic}
                      className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-violet-500/15 border border-violet-400/40 text-violet-700 dark:text-violet-200 cursor-pointer flex items-center gap-1"
                    >
                      <Music className="w-3 h-3" />
                      <span>Open Music Studio</span>
                    </button>
                  )}
                </div>
                {isFreshThread && activeBot.starterPrompts.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {activeBot.starterPrompts.map(sp => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => void dispatchChatPrompt(sp)}
                        className="px-2.5 py-1.5 rounded-xl bg-white/90 dark:bg-slate-900/85 hover:bg-amber-500/15 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-800 dark:text-slate-100 cursor-pointer text-left transition-colors"
                      >
                        {sp}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {isLoadingMessages && (!activeSession?.messages || activeSession.messages.length === 0) && (
            <div className="flex items-center justify-center py-8 text-xs text-slate-500 dark:text-slate-400 gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
              <span>Loading chat messages from cloud...</span>
            </div>
          )}

          {activeSession?.messages.map((msg, msgIndex) => {
            const isPlayingThis = playingMsgId === msg.id;
            const isLoadingThis = loadingTtsId === msg.id;
            const isEditingThisMsg = editingMsgId === msg.id;
            const spatialOffset = chatOffsets[msg.id];
            const isGrabbedByJarvis = jarvisGrabbedMsgId === msg.id;
            const hasPrecedingUser =
              msg.role === 'model' &&
              activeSession.messages.slice(0, msgIndex).some(m => m.role === 'user');
            const effectiveAgentResponses =
              msg.role === 'model'
                ? msg.agentResponses && msg.agentResponses.length >= 2
                  ? msg.agentResponses
                  : parseMultiAgentText(msg.text)
                : undefined;

            return (
              <div
                key={msg.id}
                data-jarvis-msg-id={msg.id}
                style={
                  spatialOffset
                    ? {
                        transform: `translate3d(${spatialOffset.x}px, ${spatialOffset.y}px, 0)`,
                        zIndex: isGrabbedByJarvis ? 999 : spatialOffset.z,
                        position: 'relative',
                      }
                    : isGrabbedByJarvis
                      ? { zIndex: 999, position: 'relative' }
                      : undefined
                }
                className={`group flex items-start gap-3 ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                } ${
                  isGrabbedByJarvis
                    ? 'ring-2 ring-cyan-400 bg-cyan-500/5 rounded-2xl p-1 shadow-[0_0_24px_rgba(34,211,238,0.4)]'
                    : spatialOffset
                      ? 'transition-shadow'
                      : ''
                }`}
              >
                {(jarvisHudOpen || spatialOffset) && (
                  <button
                    type="button"
                    data-jarvis-move-handle="true"
                    onPointerDown={e => handleStartPointerDragChat(msg.id, e)}
                    title="Move chat card (drag or pinch in front of NeXuLa camera)"
                    className={`mt-1.5 p-1.5 rounded-lg border shrink-0 cursor-grab active:cursor-grabbing touch-none ${
                      isGrabbedByJarvis
                        ? 'bg-amber-500 text-slate-950 border-amber-300'
                        : 'bg-cyan-500/15 hover:bg-cyan-500/30 border-cyan-500/40 text-cyan-600 dark:text-cyan-300'
                    }`}
                  >
                    <Move className="w-3.5 h-3.5" />
                  </button>
                )}
                {msg.role === 'model' && (
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-600 to-cyan-500 flex items-center justify-center text-white shrink-0 shadow-md">
                    <Bot className="w-4 h-4" />
                  </div>
                )}

                <div
                  className={`${
                    effectiveAgentResponses && effectiveAgentResponses.length >= 2
                      ? 'flex-1 w-full'
                      : 'max-w-[85%] sm:max-w-[78%]'
                  } flex flex-col gap-1.5 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  {effectiveAgentResponses && effectiveAgentResponses.length >= 2 ? (
                    <div
                      className={`w-full grid gap-3 ${
                        effectiveAgentResponses.length === 2
                          ? 'grid-cols-1 md:grid-cols-2'
                          : effectiveAgentResponses.length === 3
                            ? 'grid-cols-1 md:grid-cols-3'
                            : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4'
                      }`}
                    >
                      {effectiveAgentResponses.map((rep, rIdx) => {
                        const accentBorders = [
                          'border-indigo-400/50 dark:border-indigo-500/40',
                          'border-emerald-400/50 dark:border-emerald-500/40',
                          'border-amber-400/50 dark:border-amber-500/40',
                          'border-cyan-400/50 dark:border-cyan-500/40',
                        ];
                        const colSpeechId = `${msg.id}_ag_${rep.slot}`;
                        const isPlayingCol = playingMsgId === colSpeechId;
                        const isLoadingCol = loadingTtsId === colSpeechId;
                        const colCopyables = extractCopyablesFromMessage(rep.text);
                        const colSurfaceTone: 'light' | 'dark' = themeMode === 'dark' ? 'light' : 'dark';

                        return (
                          <div key={colSpeechId} className="flex flex-col gap-1">
                            {/* Upper Copy Bar Above Multi-Agent Answer */}
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => copyWithFeedback(rep.text, `${colSpeechId}_txt`)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800/80 hover:bg-indigo-600 hover:text-white border border-slate-300 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                              >
                                {copiedKey === `${colSpeechId}_txt` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                                <span>{copiedKey === `${colSpeechId}_txt` ? 'Copied' : 'Copy'}</span>
                              </button>
                              {colCopyables.linkToCopy && (
                                <button
                                  type="button"
                                  onClick={() => copyWithFeedback(colCopyables.linkToCopy, `${colSpeechId}_lnk`)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-600 hover:text-white border border-cyan-500/30 text-[10px] font-bold text-cyan-700 dark:text-cyan-300 transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  {copiedKey === `${colSpeechId}_lnk` ? <Check className="w-3 h-3" /> : <Link2 className="w-3 h-3" />}
                                  <span>{copiedKey === `${colSpeechId}_lnk` ? 'Link Copied' : 'Copy Link'}</span>
                                </button>
                              )}
                              {colCopyables.codeToCopy && (
                                <button
                                  type="button"
                                  onClick={() => copyWithFeedback(colCopyables.codeToCopy, `${colSpeechId}_cod`)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-600 hover:text-white border border-indigo-500/30 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  {copiedKey === `${colSpeechId}_cod` ? <Check className="w-3 h-3" /> : <Code2 className="w-3 h-3" />}
                                  <span>{copiedKey === `${colSpeechId}_cod` ? 'Code Copied' : 'Copy Code'}</span>
                                </button>
                              )}
                            </div>

                            <div
                              className={`flex flex-col justify-between p-3.5 text-xs sm:text-sm leading-relaxed transition-colors ${getBubbleClass(
                                'model',
                                rIdx
                              )} ${accentBorders[rIdx % accentBorders.length]}`}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-current/15">
                                  <span className="font-extrabold text-xs text-current truncate">
                                    {rep.agentName}
                                  </span>
                                  <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-500/20 text-current shrink-0">
                                    {rep.provider}
                                  </span>
                                </div>
                                <MarkdownMessage text={rep.text} isUser={false} surfaceTone={colSurfaceTone} />
                              </div>

                              <div className="pt-2.5 mt-2.5 border-t border-current/15 flex flex-wrap items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => playSpeechText(rep.text, colSpeechId)}
                                  disabled={isLoadingCol}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium opacity-80 hover:opacity-100 cursor-pointer"
                                >
                                  {isLoadingCol ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : isPlayingCol ? (
                                    <Square className="w-3 h-3 fill-current" />
                                  ) : (
                                    <Volume2 className="w-3 h-3" />
                                  )}
                                  <span>{isPlayingCol ? 'Stop' : 'Speak'}</span>
                                </button>

                                {/* Quick One-Tap Emoji Reactions per Agent Column */}
                                <div className="flex items-center gap-1">
                                  {(msgReactions[colSpeechId] || []).map(em => (
                                    <button
                                      key={em}
                                      type="button"
                                      onClick={() => toggleReaction(colSpeechId, em)}
                                      className="px-1.5 py-0.5 rounded-md bg-indigo-500/20 border border-indigo-500/30 text-[11px] leading-none cursor-pointer hover:scale-105 transition-transform"
                                    >
                                      {em}
                                    </button>
                                  ))}
                                  {['❤️', '🔥', '⚡'].map(em => {
                                    if ((msgReactions[colSpeechId] || []).includes(em)) return null;
                                    return (
                                      <button
                                        key={em}
                                        type="button"
                                        onClick={() => toggleReaction(colSpeechId, em)}
                                        title={`React ${em}`}
                                        className="opacity-50 hover:opacity-100 px-1 py-0.5 rounded text-[11px] leading-none cursor-pointer transition-opacity"
                                      >
                                        {em}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (() => {
                    const effectiveBubbleFrameId =
                      bubbleApplyMode === 'live_all'
                        ? selectedBubbleFrameId
                        : msgBubbleFrames[msg.id] || 'none';
                    const activeFrame = getSuggestedBubbleFrame(effectiveBubbleFrameId, customBubbleFrames);
                    const { displayText, action: systemAction } =
                      msg.role === 'model' ? parseSystemActionDirective(msg.text) : { displayText: msg.text };
                    const { codeToCopy, linkToCopy } =
                      msg.role === 'model'
                        ? extractCopyablesFromMessage(displayText, msg.sources)
                        : { codeToCopy: '', linkToCopy: '' };

                    const isFrameLightSurface = activeFrame ? activeFrame.textColorClass.includes('slate-900') : false;
                    const invertModelFrame = Boolean(activeFrame && msg.role === 'model');
                    const modelSurfaceTone: 'light' | 'dark' = activeFrame
                      ? isFrameLightSurface
                        ? 'dark'
                        : 'light'
                      : themeMode === 'dark'
                        ? 'light'
                        : 'dark';

                    return (
                  <>
                    {/* Upper Copy Button Bar Above NeXuS AI Answers (Copy Message, Copy Link, Copy Code) */}
                    {msg.role === 'model' && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => copyWithFeedback(displayText, `${msg.id}_txt`)}
                          title="Copy full NeXuS answer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200/85 dark:bg-slate-800/90 hover:bg-indigo-600 hover:text-white border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap shadow-sm"
                        >
                          {copiedKey === `${msg.id}_txt` ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>

                        {linkToCopy && (
                          <button
                            type="button"
                            onClick={() => copyWithFeedback(linkToCopy, `${msg.id}_lnk`)}
                            title={`Copy link: ${linkToCopy}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-600 hover:text-white border border-cyan-500/40 text-[11px] font-bold text-cyan-800 dark:text-cyan-200 transition-colors cursor-pointer whitespace-nowrap shadow-sm"
                          >
                            {copiedKey === `${msg.id}_lnk` ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                <span>Link Copied</span>
                              </>
                            ) : (
                              <>
                                <Link2 className="w-3 h-3" />
                                <span>Copy Link</span>
                              </>
                            )}
                          </button>
                        )}

                        {codeToCopy && (
                          <button
                            type="button"
                            onClick={() => copyWithFeedback(codeToCopy, `${msg.id}_cod`)}
                            title="Copy code snippet"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-600 hover:text-white border border-indigo-500/40 text-[11px] font-bold text-indigo-800 dark:text-indigo-200 transition-colors cursor-pointer whitespace-nowrap shadow-sm"
                          >
                            {copiedKey === `${msg.id}_cod` ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                <span>Code Copied</span>
                              </>
                            ) : (
                              <>
                                <Code2 className="w-3 h-3" />
                                <span>Copy Code</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}

                    <div
                      style={
                        activeFrame
                          ? invertModelFrame
                            ? {
                                background: isFrameLightSurface ? '#0b1224' : '#ffffff',
                                borderColor: activeFrame.borderColor,
                                boxShadow: activeFrame.glowShadow,
                              }
                            : {
                                background: activeFrame.surfaceBg,
                                borderColor: activeFrame.borderColor,
                                boxShadow: activeFrame.glowShadow,
                              }
                          : undefined
                      }
                      className={`w-full px-4 py-3 text-xs sm:text-sm leading-relaxed transition-colors ${
                        activeFrame
                          ? invertModelFrame
                            ? `rounded-2xl border-2 ${isFrameLightSurface ? 'text-white' : 'text-slate-950'}`
                            : `rounded-2xl border-2 ${activeFrame.textColorClass}`
                          : getBubbleClass(msg.role, msgIndex)
                      }`}
                    >
                      {activeFrame && (
                        <div
                          className={`flex items-center gap-2 mb-1.5 pb-1.5 border-b border-current/15 ${
                            activeFrame.badgeSide === 'right' ? 'flex-row-reverse justify-between' : 'justify-between'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <BubbleFrameEmblem
                              frameId={activeFrame.id}
                              imageDataUrl={'imageDataUrl' in activeFrame ? activeFrame.imageDataUrl : undefined}
                              size="sm"
                            />
                            <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-85">
                              {activeFrame.name}
                            </span>
                          </div>
                          <span className="text-[10px] opacity-60">✨</span>
                        </div>
                      )}

                      {msg.imageDataUrl && (
                        <div className="mb-2.5 space-y-2">
                          <img
                            src={msg.imageDataUrl}
                            alt="Generated visual output"
                            className="rounded-xl max-h-80 w-auto border border-slate-300 dark:border-slate-700/80 shadow-lg"
                          />
                          <div className="flex flex-wrap items-center gap-1.5">
                            <a
                              href={msg.imageDataUrl}
                              download={`nexus_visual_${msg.id}.${msg.imageDataUrl.includes('svg') ? 'svg' : 'png'}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-500/15 hover:bg-slate-500/25 text-[11px] font-semibold"
                            >
                              <Download className="w-3 h-3" /> Save Image
                            </a>
                            <button
                              type="button"
                              onClick={() => void handleExportCard(msg)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 text-[11px] font-semibold cursor-pointer"
                            >
                              <Share2 className="w-3 h-3" /> Share Card
                            </button>
                          </div>
                          {/* In-Chat Image Remix Chips */}
                          <div className="flex flex-wrap items-center gap-1">
                            {IMAGE_REMIX_CHIPS.map(chip => (
                              <button
                                key={chip.id}
                                type="button"
                                disabled={isGeneratingImage || isLoading}
                                onClick={() => {
                                  const base =
                                    msg.imagePrompt ||
                                    msg.text.replace(/\(Generated[^)]*\)/g, '').slice(0, 200).trim() ||
                                    'Sculpted marble futuristic artwork';
                                  const remixed = chip.apply(base);
                                  setShowNanoBanana(true);
                                  void handleGenerateNanoBanana(
                                    undefined,
                                    remixed,
                                    [],
                                    chip.aspectRatio
                                  );
                                }}
                                className="px-2 py-0.5 rounded-md border border-current/20 bg-slate-500/10 hover:bg-cyan-500/20 text-[10px] font-bold cursor-pointer disabled:opacity-40 transition-colors"
                              >
                                {chip.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {isEditingThisMsg ? (
                        <div className="space-y-2 min-w-[240px] sm:min-w-[340px]">
                          <textarea
                            value={editingMsgText}
                            onChange={e => setEditingMsgText(e.target.value)}
                            rows={3}
                            className="w-full bg-slate-900/85 border border-white/30 rounded-xl p-2.5 text-xs sm:text-sm text-white placeholder-white/60 focus:outline-none focus:border-white"
                            autoFocus
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(null);
                                setEditingMsgText('');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 text-white hover:bg-slate-700 text-xs font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleSaveEditedUserMessage(msg.id)}
                              disabled={!editingMsgText.trim() || isLoading}
                              className="px-3 py-1 rounded-lg bg-indigo-600 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                            >
                              Save & Resend
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <MarkdownMessage
                            text={displayText}
                            isUser={msg.role === 'user'}
                            surfaceTone={msg.role === 'model' ? modelSurfaceTone : 'auto'}
                          />
                          {msg.role === 'model' && (() => {
                            const htmlSnippet = extractRunnableHtmlSnippet(displayText);
                            return htmlSnippet ? <InlineCodePreview html={htmlSnippet} /> : null;
                          })()}
                          {msg.role === 'model' && msg.generatedDoc && (
                            <ChatDocumentCard docMeta={msg.generatedDoc} />
                          )}
                          {msg.role === 'model' && msg.sunoPending && (
                            <div className="mt-2.5 space-y-1.5">
                              <NexusThinkingStatus mode="music" compact />
                              {msg.sunoStatus && (
                                <div className="text-[10px] font-mono opacity-75">
                                  Status: {msg.sunoStatus}
                                </div>
                              )}
                            </div>
                          )}
                          {msg.role === 'model' && msg.sunoError && (
                            <div className="mt-2.5 rounded-xl border border-rose-400/45 bg-rose-500/15 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                              {msg.sunoError}
                            </div>
                          )}
                          {msg.role === 'model' && msg.sunoTracks && msg.sunoTracks.length > 0 && (
                            <div className="mt-3 space-y-2.5">
                              {msg.sunoTracks.map(track => (
                                <SunoAudioCard key={track.id} track={track} compact showRetentionNote />
                              ))}
                            </div>
                          )}
                        </>
                      )}

                      {systemAction && (() => {
                        const sysTarget = systemConnectors.find(c => c.id === systemAction.connectorId);
                        const actState = systemActionStatus[msg.id];
                        return (
                          <div className="mt-3 p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 space-y-2 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 font-bold">
                                <Plug className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                <span>
                                  System Action: {sysTarget ? `${sysTarget.name} (${sysTarget.method})` : systemAction.connectorId}
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={actState?.busy}
                                onClick={() =>
                                  void handleRunSystemConnectorAction(
                                    msg.id,
                                    systemAction.connectorId,
                                    systemAction.payload
                                  )
                                }
                                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                              >
                                {actState?.busy ? 'Running...' : 'Execute on System'}
                              </button>
                            </div>
                            {actState?.label && (
                              <div className="text-[11px] font-semibold">
                                {actState.label}
                                {actState.preview && (
                                  <pre className="mt-1.5 p-2 rounded bg-slate-950 text-cyan-200 font-mono text-[10px] overflow-x-auto max-h-28">
                                    {actState.preview}
                                  </pre>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })()}

                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-current/15 flex flex-wrap gap-1.5">
                        {msg.sources.map((src, idx) => (
                          <a
                            key={`${msg.id}_src_${idx}`}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-500/15 hover:bg-slate-500/25 border border-current/20 text-[10px] text-current max-w-[200px] truncate"
                          >
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                            <span className="truncate">{src.title}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                  </>
                    );
                  })()}

                  {/* Active Message Reactions Display */}
                  {(msgReactions[msg.id]?.length ?? 0) > 0 && (
                    <div className={`flex flex-wrap items-center gap-1 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      {msgReactions[msg.id].map(em => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => toggleReaction(msg.id, em)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-500/15 dark:bg-indigo-500/20 border border-indigo-400/40 text-xs cursor-pointer hover:bg-rose-500/15 transition-colors"
                          title="Tap to remove reaction"
                        >
                          <span>{em}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Message Action Controls: Edit (User), Speak / Reload (Model), & TikTok-Style Quick Emoji React */}
                  <div className={`flex flex-wrap items-center gap-1.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    {msg.role === 'user' && !isEditingThisMsg && !isLoading && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMsgId(msg.id);
                          setEditingMsgText(msg.text.replace(/\n\n\[Attachments:[^\]]+\]$/, ''));
                        }}
                        title="Edit sent message & regenerate answer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/60 opacity-80 sm:opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    )}

                    {msg.role === 'model' && (
                      <>
                        <button
                          type="button"
                          onClick={() => playSpeechText(msg.text, msg.id)}
                          disabled={isLoadingThis}
                          title={isPlayingThis ? 'Stop speaking' : `Read aloud with ${voiceSettings.voiceName}`}
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                            isPlayingThis
                              ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/40'
                              : 'text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          {isLoadingThis ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span>Synthesizing...</span>
                            </>
                          ) : isPlayingThis ? (
                            <>
                              <Square className="w-3 h-3 fill-current" />
                              <span>Stop</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3 h-3" />
                              <span>Speak ({voiceSettings.voiceName})</span>
                            </>
                          )}
                        </button>

                        {hasPrecedingUser && (
                          <button
                            type="button"
                            onClick={() => void handleReloadModelResponse(msg.id)}
                            disabled={isLoading}
                            title="Reload / Regenerate this response"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/60 transition-colors cursor-pointer disabled:opacity-40"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reload</span>
                          </button>
                        )}

                        {/* Modify Response Menu */}
                        <div className="relative" data-modify-menu-root="true">
                          <button
                            type="button"
                            onClick={() => setOpenModifyMenuFor(prev => (prev === msg.id ? null : msg.id))}
                            disabled={isLoading}
                            title="Modify response length, tone, or language"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/60 transition-colors cursor-pointer disabled:opacity-40"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            <span>Modify</span>
                          </button>
                          {openModifyMenuFor === msg.id && (
                            <div className="absolute left-0 bottom-[calc(100%+6px)] z-40 w-48 rounded-xl bg-white dark:bg-[#0d1425] border border-slate-200 dark:border-slate-700 shadow-2xl p-1 space-y-0.5 text-[11px]">
                              {MODIFY_RESPONSE_OPTIONS.map(opt => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => {
                                    setOpenModifyMenuFor(null);
                                    void dispatchChatPrompt(opt.prompt(msg.text.slice(0, 4000)));
                                  }}
                                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-500/15 text-slate-800 dark:text-slate-100 font-medium cursor-pointer"
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenInCanvas(msg.text, activeSession?.title)}
                          title="Open this answer in side-by-side Canvas editor"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                        >
                          <FileText className="w-3 h-3" />
                          <span>Canvas</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleBranchChatFromMessage(msg.id)}
                          title="Branch into a new conversation from here"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-purple-600 dark:hover:text-purple-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                        >
                          <GitBranch className="w-3 h-3" />
                          <span className="hidden sm:inline">Branch</span>
                        </button>

                        {hasPrecedingUser && !msg.imageDataUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              const prevUser = activeSession?.messages
                                .slice(0, msgIndex)
                                .reverse()
                                .find(m => m.role === 'user');
                              if (prevUser) void handleCompareResponse(prevUser.text);
                            }}
                            title="Compare Fast (1.0) vs Enhanced (4.5) response side-by-side"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                          >
                            <Columns2 className="w-3 h-3" />
                            <span className="hidden sm:inline">Compare</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => void handleExportCard(msg)}
                          title="Export as shareable PNG Session Card"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-amber-500 hover:bg-slate-200/70 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                        >
                          <Share2 className="w-3 h-3" />
                          <span className="hidden sm:inline">Card</span>
                        </button>

                        {/* Quick One-Tap Export Pills [PDF] [Word] [MD] for longer AI responses */}
                        {!msg.imageDataUrl && !msg.generatedDoc && msg.text.length >= 200 && (
                          <div className="inline-flex items-center gap-1 pl-1 ml-0.5 border-l border-slate-300/60 dark:border-slate-700/70">
                            {([
                              { fmt: 'pdf' as const, label: 'PDF' },
                              { fmt: 'docx' as const, label: 'Word' },
                              { fmt: 'md' as const, label: 'MD' },
                            ]).map(opt => {
                              const busy = exportingKey === `${msg.id}_${opt.fmt}`;
                              return (
                                <button
                                  key={opt.fmt}
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleQuickExportMessage(msg, opt.fmt)}
                                  title={`Download this response as ${opt.label}`}
                                  className="px-1.5 py-0.5 rounded-md border border-slate-300/80 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/70 hover:bg-amber-400/20 hover:border-amber-400/60 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-45 transition-colors"
                                >
                                  {busy ? '...' : opt.label}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => togglePinMessage(msg.id)}
                          title={pinnedMsgIds.includes(msg.id) ? 'Unpin answer' : 'Pin / bookmark answer'}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] transition-colors cursor-pointer ${
                            pinnedMsgIds.includes(msg.id)
                              ? 'text-amber-500 bg-amber-500/15'
                              : 'text-slate-500 dark:text-slate-400 hover:text-amber-500 hover:bg-slate-200/70 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <Bookmark className={`w-3 h-3 ${pinnedMsgIds.includes(msg.id) ? 'fill-current' : ''}`} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleFeedback(msg.id, 'up')}
                          title="Good answer"
                          className={`p-1 rounded-md transition-colors cursor-pointer ${
                            msgFeedback[msg.id] === 'up'
                              ? 'text-emerald-500 bg-emerald-500/15'
                              : 'text-slate-400 hover:text-emerald-500 hover:bg-slate-200/70 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <ThumbsUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleFeedback(msg.id, 'down')}
                          title="Needs improvement"
                          className={`p-1 rounded-md transition-colors cursor-pointer ${
                            msgFeedback[msg.id] === 'down'
                              ? 'text-rose-500 bg-rose-500/15'
                              : 'text-slate-400 hover:text-rose-500 hover:bg-slate-200/70 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <ThumbsDown className="w-3 h-3" />
                        </button>
                      </>
                    )}

                    {/* Quick Reaction Popover Trigger */}
                    <div className="relative flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => setOpenReactionPickerFor(prev => (prev === msg.id ? null : msg.id))}
                        title="Quick emoji reaction"
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] text-slate-500 dark:text-slate-400 hover:text-amber-500 dark:hover:text-amber-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/60 opacity-85 sm:opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
                      >
                        <Smile className="w-3 h-3" />
                      </button>

                      {openReactionPickerFor === msg.id && (
                        <div className="flex items-center gap-1 px-2 py-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 shadow-lg z-20">
                          {['❤️', '🔥', '😂', '👏', '⚡', '💡'].map(em => {
                            const active = (msgReactions[msg.id] || []).includes(em);
                            return (
                              <button
                                key={em}
                                type="button"
                                onClick={() => toggleReaction(msg.id, em)}
                                className={`px-1 py-0.5 rounded-md text-xs transition-transform hover:scale-125 cursor-pointer ${
                                  active ? 'bg-indigo-500/20 ring-1 ring-indigo-400' : ''
                                }`}
                              >
                                {em}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {msg.role === 'user' && (
                  <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-300 shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </div>
            );
          })}

          {((isLoading && !streamingMsgId) || isGeneratingImage) && (
            <NexusThinkingStatus mode={isGeneratingImage ? 'image' : activeThinkingMode} />
          )}

          {isLoading && Boolean(streamingMsgId) && !isGeneratingImage && (
            <div className="pl-11 pt-0.5">
              <NexusThinkingStatus compact mode={activeThinkingMode} />
            </div>
          )}

          {/* Smart Contextual Follow-Up Chips under latest AI reply */}
          {!isLoading && !isGeneratingImage && activeSession && activeSession.messages.length >= 2 && (() => {
            const lastMsg = activeSession.messages[activeSession.messages.length - 1];
            if (!lastMsg || lastMsg.role !== 'model') return null;
            const prevUser = [...activeSession.messages].slice(0, -1).reverse().find(m => m.role === 'user');
            const suggestions = buildFollowUpSuggestions(lastMsg.text, prevUser?.text || '');
            return (
              <div className="flex flex-wrap gap-1.5 pl-11 pt-1">
                {suggestions.map(chip => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => void dispatchChatPrompt(chip)}
                    className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900/85 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 border border-slate-200 dark:border-slate-700/80 hover:border-indigo-400 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            );
          })()}

          <div ref={messagesEndRef} />
          </div>
        </div>
          );
        })()}

        {/* Image Studio Quick Bar (Dual-Engine Prompt Forge + Quota Guard + Free/Cloudflare FLUX.1) */}
        {showNanoBanana && !isTimeLocked && (
          <div className="px-4 py-2.5 bg-amber-50 dark:bg-[#0a1122] border-t border-amber-300 dark:border-indigo-500/30 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold">
                <Wand2 className="w-4 h-4" />
                <span>Image Create &amp; Edit Mode</span>
                <span className="px-1.5 py-0.5 rounded bg-slate-900/10 dark:bg-slate-800 text-[10px] font-mono text-slate-700 dark:text-cyan-300">
                  {dailyQuota.imagesUsed}/{dailyQuota.dailyImageSoftCap} today
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPromptForgeEnabled(p => !p)}
                  title="Dual-Engine Prompt Forge rewrites short prompts into studio-grade FLUX.1 prompts"
                  className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer transition-colors ${
                    promptForgeEnabled
                      ? 'bg-amber-500/20 border-amber-500/50 text-amber-800 dark:text-amber-200'
                      : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  Prompt Forge: {promptForgeEnabled ? 'ON' : 'OFF'}
                </button>
                {cfImageStatus && (
                  <span
                    className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold hidden sm:inline ${
                      cfImageStatus.configured
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                        : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {cfImageStatus.configured ? 'Cloudflare Live' : 'Fallback Ready'}
                  </span>
                )}
                <select
                  value={nanoModel}
                  onChange={e => setNanoModel(e.target.value as any)}
                  className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-900 dark:text-slate-200"
                >
                  <option value="free-animator">NeXuS Animator ($0)</option>
                  <option value="cloudflare-flux">Cloudflare Flux 1 Schnell (HD Free)</option>
                  <option value="cloudflare-lightning">Cloudflare SDXL Lightning (Fast)</option>
                  <option value="cloudflare-sdxl">Cloudflare SDXL Base (Photoreal)</option>
                  <option value="gemini-3.1-flash-lite-image">NeXuS Image Fast</option>
                  <option value="gemini-nano-banana-3">NeXuS Image 3 HD</option>
                </select>
                <select
                  value={nanoAspectRatio}
                  onChange={e => setNanoAspectRatio(e.target.value as any)}
                  className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-900 dark:text-slate-200"
                >
                  <option value="1:1">1:1</option>
                  <option value="16:9">16:9</option>
                  <option value="9:16">9:16</option>
                  <option value="4:3">4:3</option>
                </select>
                <button
                  type="button"
                  onClick={() => setShowNanoBanana(false)}
                  className="p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Live Dual-Engine Prompt Forge Preview */}
            {promptForgeEnabled && inputMessage.trim().length > 0 && (
              <div className="px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/90 border border-amber-400/35 text-[11px] text-slate-700 dark:text-slate-200">
                <span className="font-bold text-amber-700 dark:text-amber-300 mr-1.5">
                  Forged FLUX Prompt:
                </span>
                <span className="font-mono text-[10px] leading-relaxed">
                  {forgeStudioImagePrompt(inputMessage)}
                </span>
              </div>
            )}

            {/* Free-Tier Quota Guard Fallback Card */}
            {quotaFallbackPrompt && (
              <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-400/40 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-rose-700 dark:text-rose-200 font-semibold">
                  Daily free image soft cap ({dailyQuota.dailyImageSoftCap}) reached. Copy your enhanced prompt below or switch to NeXuS Animator ($0):
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(quotaFallbackPrompt);
                      setQuotaFallbackPrompt(null);
                    }}
                    className="px-2.5 py-1 rounded-md bg-rose-600 text-white font-bold cursor-pointer"
                  >
                    Copy Prompt
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuotaFallbackPrompt(null)}
                    className="px-2 py-1 rounded-md bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Pending Attachments Strip */}
        {attachments.length > 0 && !isTimeLocked && (
          <div className="px-4 py-2 bg-slate-100 dark:bg-[#0a1020] border-t border-slate-200 dark:border-slate-800/80 flex flex-wrap gap-2">
            {attachments.map(att => (
              <div
                key={att.id}
                className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200"
              >
                {att.previewUrl && (
                  <img src={att.previewUrl} alt={att.name} className="w-5 h-5 rounded object-cover" />
                )}
                <span className="max-w-[140px] truncate text-[11px]">{att.name}</span>
                <button
                  type="button"
                  onClick={() => setAttachments(prev => prev.filter(a => a.id !== att.id))}
                  className="text-slate-400 hover:text-rose-500 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Voice Error / Recording Status Banner */}
        {(voiceError || isRecordingMic || isTranscribing) && (
          <div className="px-4 py-2 bg-slate-100 dark:bg-[#0a1020] border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between text-xs max-w-full">
            {voiceError ? (
              <span className="text-rose-600 dark:text-rose-300 truncate">{voiceError}</span>
            ) : isRecordingMic ? (
              <span className="text-cyan-700 dark:text-cyan-300 font-semibold flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                Listening... {recordingSeconds}s — tap Stop when done speaking
              </span>
            ) : (
              <span className="text-indigo-700 dark:text-indigo-300 font-medium flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Transcribing your voice...
              </span>
            )}
            {voiceError && (
              <button
                type="button"
                onClick={() => setVoiceError(null)}
                className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white ml-2 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* NeXuS Interactive Creator Chat Box (TikTok-inspired Quick Reactions, Stickers & Inline Voice Note Bar) */}
        <div className="p-3 sm:p-4 bg-white dark:bg-[#0c1224] border-t border-slate-200 dark:border-slate-800">
          {isTimeLocked ? (
            <div className="max-w-4xl mx-auto p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/40 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-200">
                <Lock className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
                <span>
                  {inBedtimeLock
                    ? 'Bedtime Curfew is active. Chatting is paused until morning or Parent PIN unlock.'
                    : 'Daily Under-18 chat time limit reached. Come back tomorrow or ask a parent to grant bonus time.'}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenParentalControls}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shrink-0 cursor-pointer"
              >
                Parent Unlock (PIN)
              </button>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto space-y-2.5">
              {/* Toggleable TikTok-Inspired Emoji & Instant Sticker Bar */}
              {showStickerTray && (
                <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#111933] border border-slate-200 dark:border-slate-700/80 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1">
                      {['❤️', '🔥', '😂', '⚡', '🚀', '💡', '🎨', '👏', '✨', '🙌'].map(em => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => {
                            setInputMessage(prev => `${prev}${em}`);
                            inputElRef.current?.focus();
                          }}
                          className="w-8 h-8 rounded-xl bg-white dark:bg-slate-800/80 hover:bg-indigo-500/15 border border-slate-200 dark:border-slate-700 text-base flex items-center justify-center hover:scale-110 transition-transform cursor-pointer"
                          title={`Insert ${em}`}
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowStickerTray(false)}
                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      aria-label="Close sticker tray"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Quick-Send Action Stickers */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/80 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
                      Instant Send
                    </span>
                    {[
                      { label: '👋 Hi!', prompt: 'Hi!' },
                      { label: '⚡ Top 3 Ideas', prompt: 'Give me 3 creative ideas right now with emojis!' },
                      { label: '🔥 Explain Fast', prompt: 'Explain this super fast in 3 crisp bullet points with emojis.' },
                      { label: '💻 Fix My Code', prompt: 'Help me debug and optimize my code step by step.' },
                      { label: '🎨 Animate Art', prompt: 'Create a colorful animated scene of a neon cyberpunk city', imageMode: true },
                    ].map(sticker => (
                      <button
                        key={sticker.label}
                        type="button"
                        disabled={isLoading || isGeneratingImage}
                        onClick={() => {
                          if (sticker.imageMode) {
                            setShowNanoBanana(true);
                            setShowStickerTray(false);
                            setInputMessage(sticker.prompt);
                            setTimeout(() => inputElRef.current?.focus(), 40);
                          } else {
                            void dispatchChatPrompt(sticker.prompt);
                          }
                        }}
                        className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 hover:bg-indigo-600 hover:text-white border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-40"
                      >
                        {sticker.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Transient Smart Slash Commands Hint Bar (only visible while typing '/') */}
              {inputMessage.startsWith('/') && !showNanoBanana && (
                <div className="mb-1.5 flex flex-wrap gap-1.5 px-1">
                  {SLASH_COMMANDS.filter(s =>
                    s.cmd.startsWith(inputMessage.split(/\s+/)[0].toLowerCase())
                  ).map(s => (
                    <button
                      key={s.cmd}
                      type="button"
                      onClick={() => setInputMessage(`${s.cmd} `)}
                      className="px-2.5 py-1 rounded-lg bg-slate-900/90 dark:bg-slate-800 border border-cyan-500/40 text-[11px] text-white flex items-center gap-1.5 cursor-pointer hover:bg-indigo-600 transition-colors"
                    >
                      <span className="font-mono font-bold text-cyan-300">{s.cmd}</span>
                      <span className="text-slate-300 hidden sm:inline">{s.desc}</span>
                    </button>
                  ))}
                </div>
              )}

              {cardNotice && (
                <div className="mb-1.5 text-center text-[11px] font-bold text-emerald-500">
                  {cardNotice}
                </div>
              )}

              {/* Unified Creator Input Pill */}
              <form
                onSubmit={showNanoBanana ? handleGenerateNanoBanana : handleSendMessage}
                className={`flex items-center gap-1.5 p-1.5 rounded-2xl border transition-colors ${
                  isRecordingMic
                    ? 'bg-rose-500/10 border-rose-500/60 dark:bg-rose-950/30'
                    : showNanoBanana
                      ? 'bg-amber-50/70 dark:bg-[#111933] border-amber-400/60 focus-within:border-amber-500'
                      : 'bg-slate-100 dark:bg-[#111933] border-slate-300 dark:border-slate-700 focus-within:border-indigo-500'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,audio/*,.pdf,.txt,.md,.json,.csv"
                  onChange={handleFileSelect}
                  className="hidden"
                />

                {isRecordingMic ? (
                  /* TikTok-Inspired Inline Voice Note Bar */
                  <div className="flex-1 flex items-center justify-between gap-2 px-1.5 py-0.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => stopMicRecording(true)}
                      title="Cancel & discard voice note"
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>

                    <div className="flex items-center gap-2 min-w-0">
                      <div className="flex items-end gap-0.5 h-4 shrink-0" aria-hidden="true">
                        {[0, 1, 2, 3, 4].map(bar => (
                          <span
                            key={bar}
                            style={{
                              height: `${6 + (((recordingSeconds + bar * 2) % 4) * 3)}px`,
                            }}
                            className="w-1 rounded-sm bg-rose-500 transition-all duration-300"
                          />
                        ))}
                      </div>
                      <span className="font-mono tabular-nums text-xs font-bold text-rose-600 dark:text-rose-300 shrink-0">
                        0:{String(recordingSeconds).padStart(2, '0')}
                      </span>
                      <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate hidden sm:inline">
                        {isMicLocked ? 'Hands-free locked — tap Send when ready' : 'Recording voice note...'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setIsMicLocked(prev => !prev)}
                        title={isMicLocked ? 'Hands-free locked' : 'Lock hands-free recording'}
                        className={`p-2 rounded-xl border text-xs transition-colors cursor-pointer ${
                          isMicLocked
                            ? 'bg-amber-500/20 border-amber-500 text-amber-700 dark:text-amber-300'
                            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Lock className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => stopMicRecording(false)}
                        title="Finish recording & transcribe to chat"
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-sm cursor-pointer"
                      >
                        <ArrowUp className="w-4 h-4" />
                        <span className="hidden sm:inline">Done</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 flex-1 min-w-0 w-full">
                    <input
                      ref={inputElRef}
                      type="text"
                      value={inputMessage}
                      onChange={e => setInputMessage(e.target.value)}
                      placeholder={
                        showNanoBanana
                          ? attachments.some(a => a.mimeType.startsWith('image/'))
                            ? 'Describe edits for your image...'
                            : 'Describe the image to create...'
                          : !isOnline
                            ? 'Offline — save note locally...'
                            : 'Message NeXuS... (tap ⋮ at top for tools)'
                      }
                      className="flex-1 bg-transparent px-3 py-2.5 min-h-[44px] text-base sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none min-w-0"
                      disabled={isLoading || isGeneratingImage || isTranscribing}
                    />

                    <button
                      type="button"
                      onClick={toggleMicRecording}
                      disabled={isLoading || isGeneratingImage || isTranscribing}
                      title="Record voice note"
                      aria-label="Voice microphone input"
                      className="min-w-[44px] min-h-[44px] rounded-xl bg-white/80 dark:bg-slate-800/80 hover:bg-cyan-500/15 border border-slate-200 dark:border-slate-700 text-cyan-700 dark:text-cyan-300 transition-colors flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 active:scale-95"
                    >
                      {isTranscribing ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <Mic className="w-5 h-5" />
                      )}
                    </button>

                    <button
                      type="submit"
                      disabled={
                        isLoading ||
                        isGeneratingImage ||
                        isTranscribing ||
                        (!inputMessage.trim() && attachments.length === 0)
                      }
                      className={`min-w-[46px] min-h-[44px] px-3.5 sm:px-4 rounded-xl font-bold text-xs sm:text-sm transition-all shadow-sm disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 shrink-0 cursor-pointer active:scale-95 ${
                        showNanoBanana
                          ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                          : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                      }`}
                    >
                      {showNanoBanana ? <Wand2 className="w-4 h-4" /> : <ArrowUp className="w-5 h-5 sm:w-4 sm:h-4" />}
                      <span className="hidden sm:inline">{showNanoBanana ? 'Create' : 'Send'}</span>
                    </button>
                  </div>
                )}
              </form>
            </div>
          )}
        </div>
      </section>

      {/* Side-by-Side Canvas Draft Editor */}
      {canvasOpen && (
        <CanvasDraftPanel
          title={canvasTitle}
          content={canvasContent}
          onChangeTitle={setCanvasTitle}
          onChangeContent={setCanvasContent}
          onClose={() => setCanvasOpen(false)}
          onSendBackToChat={draft => {
            setCanvasOpen(false);
            void dispatchChatPrompt(`Please review, polish, and improve this draft:\n\n${draft}`);
          }}
        />
      )}

      {/* Custom Personas Modal */}
      {showPersonasModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-700 rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
                <Sparkles className="w-4 h-4 text-indigo-500" />
                <span>Custom Personas &amp; Saved Prompts</span>
              </div>
              <button
                type="button"
                onClick={() => setShowPersonasModal(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[...BUILTIN_PERSONAS, ...customPersonas].map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setActivePersonaId(p.id);
                    setShowPersonasModal(false);
                  }}
                  className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                    activePersonaId === p.id
                      ? 'bg-indigo-500/15 border-indigo-500 text-indigo-900 dark:text-white'
                      : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                  }`}
                >
                  <div className="text-xs font-bold flex items-center justify-between gap-2">
                    <span className="truncate">{p.name}</span>
                    {!p.builtIn && (
                      <span
                        onClick={e => {
                          e.stopPropagation();
                          setCustomPersonas(prev => prev.filter(x => x.id !== p.id));
                          if (activePersonaId === p.id) setActivePersonaId('default');
                        }}
                        className="text-rose-400 hover:text-rose-500 text-[10px]"
                      >
                        Delete
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                    {p.shortDesc}
                  </div>
                </button>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Create New Persona</div>
              <input
                type="text"
                value={newPersonaName}
                onChange={e => setNewPersonaName(e.target.value)}
                placeholder="Persona name (e.g. Startup Coach)"
                className="w-full rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
              <textarea
                value={newPersonaInstruction}
                onChange={e => setNewPersonaInstruction(e.target.value)}
                rows={3}
                placeholder="How should NeXuS reply in this persona?"
                className="w-full rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={handleSaveCustomPersona}
                disabled={!newPersonaName.trim() || !newPersonaInstruction.trim()}
                className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Save &amp; Activate Persona
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pinned Answers Drawer Modal */}
      {showPinnedModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg max-h-[82vh] overflow-y-auto bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-700 rounded-2xl p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
                <Bookmark className="w-4 h-4 text-amber-500" />
                <span>Pinned Answers ({pinnedMsgIds.length})</span>
              </div>
              <button
                type="button"
                onClick={() => setShowPinnedModal(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {(() => {
              const allMsgs = sessions.flatMap(s =>
                s.messages
                  .filter(m => pinnedMsgIds.includes(m.id))
                  .map(m => ({ ...m, sessionId: s.id, sessionTitle: s.title }))
              );
              if (allMsgs.length === 0) {
                return (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                    Tap the bookmark icon on any NeXuS answer to pin it here for quick access.
                  </p>
                );
              }
              return (
                <div className="space-y-2.5">
                  {allMsgs.map(pm => (
                    <div
                      key={pm.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        <span className="truncate">{pm.sessionTitle}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSessionId(pm.sessionId);
                              setShowPinnedModal(false);
                              handleOpenInCanvas(pm.text, pm.sessionTitle);
                            }}
                            className="text-cyan-500 hover:underline cursor-pointer"
                          >
                            Canvas
                          </button>
                          <button
                            type="button"
                            onClick={() => togglePinMessage(pm.id)}
                            className="text-rose-400 hover:underline cursor-pointer"
                          >
                            Unpin
                          </button>
                        </div>
                      </div>
                      <p className="nexus-answer-font text-xs text-slate-800 dark:text-slate-200 line-clamp-4">
                        {pm.text}
                      </p>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Side-by-Side Response Compare Modal (Fast 1.0 vs Enhanced 4.5) */}
      {compareState.open && (
        <div
          className="fixed inset-0 z-[72] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          onClick={() => setCompareState(prev => ({ ...prev, open: false }))}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Side-by-Side Response Compare"
            onClick={e => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[85dvh] rounded-2xl bg-white dark:bg-[#0b1121] border border-cyan-500/35 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#0e162b]">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Columns2 className="w-4 h-4 text-cyan-500 shrink-0" />
                  <span>Side-by-Side Response Compare</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {compareState.prompt}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompareState(prev => ({ ...prev, open: false }))}
                aria-label="Close Compare Modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
                  Fast Direct (Level 1.0)
                </div>
                {compareState.loading ? (
                  <div className="py-5">
                    <NexusThinkingStatus compact mode={detectThinkingMode(compareState.prompt, false)} />
                  </div>
                ) : compareState.fastError ? (
                  <p className="text-xs text-rose-500">{compareState.fastError}</p>
                ) : (
                  <MarkdownMessage text={compareState.fastText} isUser={false} surfaceTone="auto" />
                )}
              </div>
              <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3.5 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
                  Deep Enhanced (Level 4.5)
                </div>
                {compareState.loading ? (
                  <div className="py-5">
                    <NexusThinkingStatus compact mode={detectThinkingMode(compareState.prompt, false)} />
                  </div>
                ) : compareState.deepError ? (
                  <p className="text-xs text-rose-500">{compareState.deepError}</p>
                ) : (
                  <MarkdownMessage text={compareState.deepText} isUser={false} surfaceTone="auto" />
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
