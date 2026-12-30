import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  Sparkles,
  AudioLines,
  Clapperboard,
  Hammer,
  Compass,
  BrainCircuit,
  Gamepad2,
  Terminal,
  ShieldCheck,
  Sun,
  Moon,
  Hand,
  Database,
  Image,
  Gem,
  Bug,
  Code2,
  RotateCcw,
  Brain,
  CornerDownLeft,
  X,
  Trash2,
  Download,
  Mic,
  Lock,
  Palette,
  Music,
  Bot,
} from 'lucide-react';
import { WorkspaceTabId } from './NexusHelperOverlay';
import { MINERAL_THEMES, MineralThemeId } from '../utils/mineralThemes';

export interface CommandPaletteAction {
  id: string;
  group: 'Navigate' | 'Panels' | 'Modes' | 'Themes' | 'Actions' | 'NeXuS Prompts' | 'System';
  title: string;
  subtitle: string;
  keywords?: string;
  icon: React.ReactNode;
  shortcut?: string;
  run: () => void;
}

interface NexusCommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  themeMode: 'dark' | 'light';
  mineralTheme?: MineralThemeId;
  onSelectMineralTheme?: (id: MineralThemeId) => void;
  onNavigateTab: (tab: WorkspaceTabId) => void;
  onToggleTheme: () => void;
  onToggleJarvis: () => void;
  onOpenMemory: () => void;
  onOpenGallery: () => void;
  onOpenMineralFace: () => void;
  onOpenApi: () => void;
  onOpenDebug: () => void;
  onReplayIntro: () => void;
  onRunPrompt: (prompt: string) => void;
  onSetThinkingLevel: (level: number) => void;
  onClearChat?: () => void;
  onToggleVoice?: () => void;
  onExportNotes?: () => void;
  onStartImageGen?: () => void;
  onOpenPrivacyVault?: () => void;
}

export const NexusCommandPalette: React.FC<NexusCommandPaletteProps> = ({
  isOpen,
  onClose,
  themeMode,
  mineralTheme,
  onSelectMineralTheme,
  onNavigateTab,
  onToggleTheme,
  onToggleJarvis,
  onOpenMemory,
  onOpenGallery,
  onOpenMineralFace,
  onOpenApi,
  onOpenDebug,
  onReplayIntro,
  onRunPrompt,
  onSetThinkingLevel,
  onClearChat,
  onToggleVoice,
  onExportNotes,
  onStartImageGen,
  onOpenPrivacyVault,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const actions = useMemo<CommandPaletteAction[]>(() => {
    const closeAnd = (fn: () => void) => () => {
      onClose();
      fn();
    };
    const items: CommandPaletteAction[] = [
      {
        id: 'panel-mineral-face',
        group: 'Panels',
        title: 'Open Mineral Face & Lip-Sync HUD',
        subtitle: 'Marble, Lapis & Gold live waveform companion',
        keywords: 'face shader marble lapis gold audio waveform lipsync',
        icon: <Gem className="w-4 h-4 text-amber-400" />,
        shortcut: 'HUD',
        run: closeAnd(onOpenMineralFace),
      },
      {
        id: 'panel-memory',
        group: 'Panels',
        title: 'Open Pinned Memory Cards Vault',
        subtitle: 'View, edit, pin, or delete encrypted local memories',
        keywords: 'memory vault encrypt aes storage context remember pin edit',
        icon: <Database className="w-4 h-4 text-cyan-400" />,
        shortcut: 'AES',
        run: closeAnd(onOpenMemory),
      },
      {
        id: 'panel-gallery',
        group: 'Panels',
        title: 'Open NeXuS Visual Vault (Gallery)',
        subtitle: 'Saved FLUX.1 images, prompts, presets & downloads',
        keywords: 'image flux gallery preset download cloudflare art vault',
        icon: <Image className="w-4 h-4 text-indigo-400" />,
        shortcut: 'IMG',
        run: closeAnd(onOpenGallery),
      },
    ];

    // Quick Omni Chat Utility Actions
    if (onStartImageGen) {
      items.push({
        id: 'act-generate-img',
        group: 'Actions',
        title: 'Generate Image (FLUX.1 / Prompt Forge)',
        subtitle: 'Open Image Studio composer bar in Omni Chat',
        keywords: 'generate create image flux picture art photo',
        icon: <Image className="w-4 h-4 text-cyan-400" />,
        shortcut: '/img',
        run: closeAnd(onStartImageGen),
      });
    }
    if (onToggleVoice) {
      items.push({
        id: 'act-toggle-voice',
        group: 'Actions',
        title: 'Toggle Hands-Free Voice Mode',
        subtitle: 'Start or stop continuous voice loop with live lip-sync',
        keywords: 'voice mic talk speak audio hands-free',
        icon: <Mic className="w-4 h-4 text-emerald-400" />,
        run: closeAnd(onToggleVoice),
      });
    }
    if (onExportNotes) {
      items.push({
        id: 'act-export-notes',
        group: 'Actions',
        title: 'Export Current Chat Notes (.md)',
        subtitle: 'Download active conversation as a Markdown file',
        keywords: 'export download markdown notes save chat',
        icon: <Download className="w-4 h-4 text-indigo-400" />,
        run: closeAnd(onExportNotes),
      });
    }
    if (onClearChat) {
      items.push({
        id: 'act-clear-chat',
        group: 'Actions',
        title: 'Clear Active Chat Thread',
        subtitle: 'Start a fresh blank conversation immediately',
        keywords: 'clear reset new delete thread chat',
        icon: <Trash2 className="w-4 h-4 text-rose-400" />,
        run: closeAnd(onClearChat),
      });
    }
    if (onOpenPrivacyVault) {
      items.push({
        id: 'act-privacy-vault',
        group: 'Actions',
        title: 'Local-Only Privacy Vault & Shield',
        subtitle: 'Switch to strict localStorage-only mode or wipe data',
        keywords: 'privacy local vault wipe shield security turnstile',
        icon: <Lock className="w-4 h-4 text-emerald-400" />,
        run: closeAnd(onOpenPrivacyVault),
      });
    }

    // Adaptive Mineral Themes
    if (onSelectMineralTheme) {
      MINERAL_THEMES.forEach(t => {
        items.push({
          id: `theme-${t.id}`,
          group: 'Themes',
          title: `Theme: ${t.name}${mineralTheme === t.id ? ' (Active)' : ''}`,
          subtitle: t.shortDesc,
          keywords: `theme mineral color skin ${t.name.toLowerCase()} ${t.mode}`,
          icon: <Palette className="w-4 h-4" style={{ color: t.accentHex }} />,
          shortcut: t.mode.toUpperCase(),
          run: closeAnd(() => onSelectMineralTheme(t.id)),
        });
      });
    }

    items.push(
      {
        id: 'nav-ailab',
        group: 'Navigate',
        title: 'Omni Chat Lab',
        subtitle: 'Primary color-inverted chat workspace',
        keywords: 'chat home omni messages',
        icon: <Sparkles className="w-4 h-4 text-indigo-400" />,
        run: closeAnd(() => onNavigateTab('ailab')),
      },
      {
        id: 'nav-live',
        group: 'Navigate',
        title: 'Live Voice Studio',
        subtitle: 'Real-time voice dialogue & talking canvas',
        keywords: 'voice live audio mic talk',
        icon: <AudioLines className="w-4 h-4 text-cyan-400" />,
        run: closeAnd(() => onNavigateTab('live')),
      },
      {
        id: 'nav-studio',
        group: 'Navigate',
        title: 'Media & Story Studio',
        subtitle: 'Video generation, storyboarding & media tools',
        keywords: 'video story media',
        icon: <Clapperboard className="w-4 h-4 text-purple-400" />,
        run: closeAnd(() => onNavigateTab('studio')),
      },
      {
        id: 'nav-music',
        group: 'Navigate',
        title: 'Music Studio (SunoAPI)',
        subtitle: 'Compose songs & instrumentals with SunoAPI.org',
        keywords: 'music song audio suno beat track /music',
        icon: <Music className="w-4 h-4 text-violet-400" />,
        shortcut: '/music',
        run: closeAnd(() => onNavigateTab('music')),
      },
      {
        id: 'nav-bots',
        group: 'Navigate',
        title: 'NeXuS Bots Studio',
        subtitle: 'Create, edit & chat with custom AI specialists',
        keywords: 'bots custom agent assistant persona coder study studio',
        icon: <Bot className="w-4 h-4 text-amber-400" />,
        shortcut: 'BOTS',
        run: closeAnd(() => onNavigateTab('bots')),
      },
      {
        id: 'nav-build',
        group: 'Navigate',
        title: 'NeXuS Build Studio',
        subtitle: 'Multi-file app editor with live responsive sandbox',
        keywords: 'code build app editor sandbox',
        icon: <Hammer className="w-4 h-4 text-cyan-400" />,
        run: closeAnd(() => onNavigateTab('build')),
      },
      {
        id: 'nav-explore',
        group: 'Navigate',
        title: 'Maps & Deep Research',
        subtitle: 'Grounded web research and spatial maps',
        keywords: 'maps search research explore',
        icon: <Compass className="w-4 h-4 text-teal-400" />,
        run: closeAnd(() => onNavigateTab('explore')),
      },
      {
        id: 'nav-asi',
        group: 'Navigate',
        title: 'ASI Interest Chat',
        subtitle: 'Focused single-topic mentor mode',
        keywords: 'asi topic lock mentor focus',
        icon: <BrainCircuit className="w-4 h-4 text-fuchsia-400" />,
        run: closeAnd(() => onNavigateTab('asi')),
      },
      {
        id: 'nav-games',
        group: 'Navigate',
        title: 'Comedy Games Arcade',
        subtitle: 'Banana Pong, Hangry Noodle & Bonk the Goober',
        keywords: 'games play arcade fun pong',
        icon: <Gamepad2 className="w-4 h-4 text-amber-400" />,
        run: closeAnd(() => onNavigateTab('games')),
      },
      {
        id: 'nav-dev',
        group: 'Navigate',
        title: 'Dev Portal & Test Screen',
        subtitle: 'Device simulator, auto-update status & wake companion',
        keywords: 'dev portal test apk android update',
        icon: <Terminal className="w-4 h-4 text-emerald-400" />,
        run: closeAnd(() => onNavigateTab('dev')),
      },
      {
        id: 'nav-security',
        group: 'Navigate',
        title: 'Security & Auth Shield',
        subtitle: 'Account, verification, rate limiter & Cloudflare status',
        keywords: 'security auth login shield cloudflare turnstile',
        icon: <ShieldCheck className="w-4 h-4 text-emerald-400" />,
        run: closeAnd(() => onNavigateTab('security')),
      },
      {
        id: 'mode-theme',
        group: 'Modes',
        title: themeMode === 'dark' ? 'Switch to Carrara Light Mode' : 'Switch to Obsidian Black Mode',
        subtitle: 'Invert Omni Chat visual polarity instantly',
        keywords: 'theme light dark black invert color polarity',
        icon: themeMode === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-400" />,
        run: closeAnd(onToggleTheme),
      },
      {
        id: 'mode-jarvis',
        group: 'Modes',
        title: 'Toggle NeXuLa Hand Gesture HUD',
        subtitle: 'Control NeXuS spatially with camera gestures & VFX',
        keywords: 'hand gesture camera vfx nexula jarvis',
        icon: <Hand className="w-4 h-4 text-cyan-400" />,
        run: closeAnd(onToggleJarvis),
      },
      {
        id: 'think-1',
        group: 'Modes',
        title: 'Thinking Level 1.0 — Fast Direct',
        subtitle: 'Swift, concise replies with minimal latency',
        keywords: 'thinking level fast 1.0 instant',
        icon: <Brain className="w-4 h-4 text-emerald-400" />,
        shortcut: '1.0',
        run: closeAnd(() => onSetThinkingLevel(1.0)),
      },
      {
        id: 'think-25',
        group: 'Modes',
        title: 'Thinking Level 2.5 — Balanced',
        subtitle: 'Everyday equilibrium between speed and depth',
        keywords: 'thinking level balanced 2.5 default',
        icon: <Brain className="w-4 h-4 text-cyan-400" />,
        shortcut: '2.5',
        run: closeAnd(() => onSetThinkingLevel(2.5)),
      },
      {
        id: 'think-4',
        group: 'Modes',
        title: 'Thinking Level 4.0 — Deep Reasoning',
        subtitle: 'Structured analysis and trade-off verification',
        keywords: 'thinking level deep 4.0 analysis',
        icon: <Brain className="w-4 h-4 text-indigo-400" />,
        shortcut: '4.0',
        run: closeAnd(() => onSetThinkingLevel(4.0)),
      },
      {
        id: 'think-55',
        group: 'Modes',
        title: 'Thinking Level 5.5 — Ultra Analytical',
        subtitle: 'Maximum multi-step reasoning and self-critique',
        keywords: 'thinking level ultra 5.5 max deep',
        icon: <Brain className="w-4 h-4 text-purple-400" />,
        shortcut: '5.5',
        run: closeAnd(() => onSetThinkingLevel(5.5)),
      },
      {
        id: 'prompt-council',
        group: 'NeXuS Prompts',
        title: 'Lapis Oracle Council Debate',
        subtitle: 'Marble Strategist, Lapis Architect & Gold Critic debate a decision',
        keywords: 'oracle council debate decision strategy',
        icon: <Gem className="w-4 h-4 text-amber-400" />,
        run: closeAnd(() =>
          onRunPrompt(
            'Convene the NeXuS Lapis Oracle Council (Marble Strategist, Lapis Architect, and Gold Critic). Ask me which decision, idea, or system I want debated, then give each archetype a crisp perspective and one gilded final verdict.'
          )
        ),
      },
      {
        id: 'prompt-kintsugi',
        group: 'NeXuS Prompts',
        title: 'Kintsugi Error Healing Review',
        subtitle: 'Turn a bug or failure into a strengthened golden fix',
        keywords: 'kintsugi fix debug error repair code',
        icon: <Sparkles className="w-4 h-4 text-amber-300" />,
        run: closeAnd(() =>
          onRunPrompt(
            'Activate Kintsugi Error Healing mode. Ask me to paste an error log, bug, or broken snippet, and you will trace the exact fracture, apply a resilient fix, and explain how the repair makes the design stronger.'
          )
        ),
      },
      {
        id: 'prompt-temporal',
        group: 'NeXuS Prompts',
        title: 'Temporal Prompt Fork (3 Timelines)',
        subtitle: 'Explore Conservative, Bold & Futuristic futures for any idea',
        keywords: 'temporal fork future scenarios timeline',
        icon: <BrainCircuit className="w-4 h-4 text-cyan-400" />,
        run: closeAnd(() =>
          onRunPrompt(
            'Run a Temporal Prompt Fork on my next message: split my idea into 3 parallel timelines—Conservative, Bold, and Futuristic—showing concrete milestones, risks, and ROI for each.'
          )
        ),
      },
      {
        id: 'sys-api',
        group: 'System',
        title: 'Open NeXuS API Key Manager',
        subtitle: 'Connect external apps and websites to NeXuS',
        keywords: 'api key developer integration',
        icon: <Code2 className="w-4 h-4 text-cyan-400" />,
        run: closeAnd(onOpenApi),
      },
      {
        id: 'sys-debug',
        group: 'System',
        title: 'Open Live Diagnostics & Debugger',
        subtitle: 'Inspect runtime health and system checks',
        keywords: 'debug diagnostics health logs',
        icon: <Bug className="w-4 h-4 text-cyan-400" />,
        run: closeAnd(onOpenDebug),
      },
      {
        id: 'sys-intro',
        group: 'System',
        title: 'Replay Entering Boot Sequence',
        subtitle: 'Watch the cinematic 3D NeXuS intro video',
        keywords: 'intro boot video animation',
        icon: <RotateCcw className="w-4 h-4 text-indigo-400" />,
        run: closeAnd(onReplayIntro),
      }
    );

    return items;
  }, [
    themeMode,
    mineralTheme,
    onSelectMineralTheme,
    onClose,
    onNavigateTab,
    onToggleTheme,
    onToggleJarvis,
    onOpenMemory,
    onOpenGallery,
    onOpenMineralFace,
    onOpenApi,
    onOpenDebug,
    onReplayIntro,
    onRunPrompt,
    onSetThinkingLevel,
    onClearChat,
    onToggleVoice,
    onExportNotes,
    onStartImageGen,
    onOpenPrivacyVault,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(a =>
      `${a.title} ${a.subtitle} ${a.group} ${a.keywords || ''}`.toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  useEffect(() => {
    if (selectedIndex >= filtered.length) {
      setSelectedIndex(0);
    }
  }, [filtered.length, selectedIndex]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault();
        filtered[selectedIndex].run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, filtered, selectedIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-sm flex items-start justify-center pt-[10vh] px-3 sm:px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="NeXuS Command Palette"
        onClick={e => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#0b1121] border border-amber-500/30 dark:border-amber-400/25 shadow-2xl shadow-black/50 overflow-hidden"
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0e162b]">
          <Search className="w-4 h-4 text-amber-500 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Switch themes, clear chat, generate image, toggle voice, export notes..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-300">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Command Palette"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filtered Action Results */}
        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching commands found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={item.run}
                  className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    active
                      ? 'bg-indigo-600/15 dark:bg-gradient-to-r dark:from-indigo-600/30 dark:to-amber-500/15 border border-indigo-400/40 dark:border-amber-400/35'
                      : 'border border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 flex items-center justify-center shrink-0">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-mono uppercase text-slate-400 hidden sm:inline">
                      {item.shortcut || item.group}
                    </span>
                    {active && <CornerDownLeft className="w-3.5 h-3.5 text-amber-400" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hint */}
        <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0e162b] flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 font-mono">
          <span>↑↓ Navigate · Enter Execute</span>
          <span>NeXuS Command Core</span>
        </div>
      </div>
    </div>
  );
};
