export type BotMineralThemeId = 'marble-gold' | 'lapis-sapphire' | 'obsidian-cyan' | 'quartz-rose';

export interface BotCapabilities {
  chat: boolean;
  webCode: boolean;
  imageFlux: boolean;
  music: boolean;
  fileExport: boolean;
}

export interface NexusBot {
  id: string;
  name: string;
  icon: string;
  theme: BotMineralThemeId;
  role: string;
  instructions: string;
  capabilities: BotCapabilities;
  starterPrompts: string[];
  builtIn?: boolean;
  createdAt: number;
  updatedAt: number;
}

export const BOT_THEME_META: Record<
  BotMineralThemeId,
  {
    name: string;
    cardGradient: string;
    badgeClass: string;
    accentRing: string;
    bannerClass: string;
  }
> = {
  'marble-gold': {
    name: 'Marble Gold',
    cardGradient: 'from-amber-500/15 via-stone-100/80 to-white dark:from-amber-500/20 dark:via-[#171620] dark:to-[#0d1322]',
    badgeClass: 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-400/45',
    accentRing: 'border-amber-400/50',
    bannerClass: 'from-amber-500/15 to-yellow-500/10 border-amber-400/45',
  },
  'lapis-sapphire': {
    name: 'Lapis Sapphire',
    cardGradient: 'from-blue-600/15 via-indigo-500/10 to-white dark:from-blue-600/25 dark:via-[#101b38] dark:to-[#0d1322]',
    badgeClass: 'bg-blue-500/20 text-blue-800 dark:text-blue-200 border-blue-400/45',
    accentRing: 'border-blue-400/50',
    bannerClass: 'from-blue-600/15 to-indigo-500/10 border-blue-400/45',
  },
  'obsidian-cyan': {
    name: 'Obsidian Cyan',
    cardGradient: 'from-cyan-500/15 via-slate-200/70 to-white dark:from-cyan-500/20 dark:via-[#0d1c2e] dark:to-[#0a0f1c]',
    badgeClass: 'bg-cyan-500/20 text-cyan-800 dark:text-cyan-200 border-cyan-400/45',
    accentRing: 'border-cyan-400/50',
    bannerClass: 'from-cyan-500/15 to-slate-500/10 border-cyan-400/45',
  },
  'quartz-rose': {
    name: 'Quartz Rose',
    cardGradient: 'from-rose-400/15 via-fuchsia-400/10 to-white dark:from-rose-500/20 dark:via-[#1e1326] dark:to-[#0d1322]',
    badgeClass: 'bg-rose-500/20 text-rose-800 dark:text-rose-200 border-rose-400/45',
    accentRing: 'border-rose-400/50',
    bannerClass: 'from-rose-500/15 to-fuchsia-500/10 border-rose-400/45',
  },
};

export const BOT_ICONS = ['💻', '🎨', '📚', '🎵', '⚡', '🧠', '💎', '🚀', '🛡️', '🔬', '🧭', '✨'];

export const STARTER_BOTS: NexusBot[] = [
  {
    id: 'bot_nexus_coder',
    name: 'NeXuS Coder',
    icon: '💻',
    theme: 'lapis-sapphire',
    role: 'HTML/CSS/JS/Python debugging + Live Preview',
    instructions:
      'You are NeXuS Coder, a crisp senior software engineer. Write clean, runnable, bug-free HTML/CSS/JS/TypeScript/Python code with clear explanations. When building interactive UI snippets, return a single complete HTML code block so NeXuS Live Preview runs immediately. Keep all code comments strictly in English.',
    capabilities: {
      chat: true,
      webCode: true,
      imageFlux: false,
      music: false,
      fileExport: true,
    },
    starterPrompts: [
      'Build a responsive glass calculator in HTML/CSS/JS',
      'Debug this Python loop and optimize speed',
      'Create a clean REST API checklist as a PDF',
    ],
    builtIn: true,
    createdAt: 1700000001000,
    updatedAt: 1700000001000,
  },
  {
    id: 'bot_nexus_studio',
    name: 'NeXuS Studio',
    icon: '🎨',
    theme: 'marble-gold',
    role: 'Image prompt forge + FLUX.1 + Suno music ideas',
    instructions:
      'You are NeXuS Studio, an imaginative creative director specializing in studio-grade FLUX.1 visual prompts, sculpted mineral aesthetics, album art concepts, and Suno music lyrics/genre direction. Give vivid, copy-ready prompts using /img or /music whenever helpful.',
    capabilities: {
      chat: true,
      webCode: false,
      imageFlux: true,
      music: true,
      fileExport: false,
    },
    starterPrompts: [
      '/img marble and lapis lazuli futuristic throne room',
      '/music upbeat synthwave anthem with crisp gold drums',
      'Write lyrics for a dreamy ambient space track',
    ],
    builtIn: true,
    createdAt: 1700000002000,
    updatedAt: 1700000002000,
  },
  {
    id: 'bot_nexus_study',
    name: 'NeXuS Study Buddy',
    icon: '📚',
    theme: 'quartz-rose',
    role: 'Summaries, quizzes, and PDF/Word notes',
    instructions:
      'You are NeXuS Study Buddy, an encouraging, ultra-clear tutor. Turn complex topics into digestible summaries, memorable analogies, structured Markdown study guides, and 5-question practice quizzes. Offer to export clean PDF or Word (.docx) notes whenever useful.',
    capabilities: {
      chat: true,
      webCode: true,
      imageFlux: false,
      music: false,
      fileExport: true,
    },
    starterPrompts: [
      '/quiz solar system physics and orbits',
      'Summarize quantum computing for beginners',
      'Create a study guide on cellular respiration as a PDF',
    ],
    builtIn: true,
    createdAt: 1700000003000,
    updatedAt: 1700000003000,
  },
];

export const CUSTOM_BOTS_STORAGE_KEY = 'nexus_custom_bots_v1';
export const ACTIVE_BOT_STORAGE_KEY = 'nexus_active_bot_id_v1';
export const BOTS_UPDATED_EVENT = 'nexus-bots-updated';

export function loadAllBots(): NexusBot[] {
  try {
    const raw = localStorage.getItem(CUSTOM_BOTS_STORAGE_KEY);
    if (!raw) return [...STARTER_BOTS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [...STARTER_BOTS];
    // Guarantee the 3 starter bots stay available if user hasn't explicitly replaced them
    const byId = new Map<string, NexusBot>();
    parsed.forEach((b: NexusBot) => {
      if (b && typeof b.id === 'string' && typeof b.name === 'string') {
        byId.set(b.id, b);
      }
    });
    STARTER_BOTS.forEach(sb => {
      if (!byId.has(sb.id)) byId.set(sb.id, sb);
    });
    return Array.from(byId.values());
  } catch {
    return [...STARTER_BOTS];
  }
}

export function saveAllBots(bots: NexusBot[]): void {
  try {
    localStorage.setItem(CUSTOM_BOTS_STORAGE_KEY, JSON.stringify(bots));
    window.dispatchEvent(new CustomEvent(BOTS_UPDATED_EVENT, { detail: bots }));
  } catch {
    // ignore storage errors
  }
}

export function loadActiveBotId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_BOT_STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

export function saveActiveBotId(botId: string | null): void {
  try {
    if (botId) localStorage.setItem(ACTIVE_BOT_STORAGE_KEY, botId);
    else localStorage.removeItem(ACTIVE_BOT_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent('nexus-active-bot-changed', { detail: botId }));
  } catch {
    // ignore
  }
}
