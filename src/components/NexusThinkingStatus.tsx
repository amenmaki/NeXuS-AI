import React, { useState, useEffect } from 'react';
import { Sparkles, Code2, Palette, FileText, Music } from 'lucide-react';

export type ThinkingStatusMode = 'thinking' | 'image' | 'coding' | 'document' | 'music';

const STATUS_POOLS: Record<ThinkingStatusMode, string[]> = {
  thinking: [
    'Polishing the marble cortex...',
    'Charging the lapis lazuli...',
    'Waking up the gold circuits...',
    'Asking my quartz crystal...',
    'Connecting two shiny brain cells...',
    'Downloading genius from the cloud...',
    'Brewing fresh intelligence...',
  ],
  image: [
    'Dipping digital brushes in liquid gold...',
    'Carving your image out of pure pixels...',
    'Teaching a robot how to paint...',
    'Sprinkling extra quartz glow...',
  ],
  coding: [
    'Summoning bug-free code (hopefully)...',
    'Negotiating with semicolons...',
    'Compiling pure brilliance...',
  ],
  document: [
    'Engraving your document into marble...',
    'Binding pages with gold thread...',
    'Pressing fresh lapis ink...',
    'Polishing headings & crisp tables...',
  ],
  music: [
    'Tuning lapis strings...',
    'Forging gold beats...',
    'Polishing the audio crystal...',
    'Weaving quartz harmonics...',
  ],
};

const MODE_STYLES: Record<
  ThinkingStatusMode,
  {
    bubble: string;
    avatar: string;
    text: string;
    cursor: string;
    gemColor: string;
    glowClass: string;
  }
> = {
  thinking: {
    bubble:
      'bg-amber-50/90 dark:bg-[#1a1621]/95 border-amber-400/55 dark:border-amber-400/45',
    avatar: 'from-amber-500 via-yellow-500 to-orange-500 shadow-amber-500/35',
    text: 'text-amber-900 dark:text-amber-200',
    cursor: 'bg-amber-500 dark:bg-amber-300',
    gemColor: 'text-amber-500 dark:text-amber-300',
    glowClass: 'nexus-glow-amber',
  },
  coding: {
    bubble:
      'bg-sky-50/90 dark:bg-[#0d1930]/95 border-cyan-400/60 dark:border-sky-400/50',
    avatar: 'from-blue-600 via-cyan-500 to-sky-400 shadow-cyan-500/35',
    text: 'text-sky-900 dark:text-sky-200',
    cursor: 'bg-sky-500 dark:bg-cyan-300',
    gemColor: 'text-sky-500 dark:text-cyan-300',
    glowClass: 'nexus-glow-sapphire',
  },
  image: {
    bubble:
      'bg-violet-50/90 dark:bg-[#1a1130]/95 border-violet-400/60 dark:border-violet-400/50',
    avatar: 'from-violet-600 via-fuchsia-500 to-amber-400 shadow-violet-500/35',
    text: 'text-violet-900 dark:text-violet-200',
    cursor: 'bg-violet-500 dark:bg-amber-300',
    gemColor: 'text-violet-500 dark:text-amber-300',
    glowClass: 'nexus-glow-violet',
  },
  document: {
    bubble:
      'bg-amber-50/95 dark:bg-[#191523]/95 border-amber-400/65 dark:border-amber-300/55',
    avatar: 'from-amber-500 via-yellow-400 to-indigo-600 shadow-amber-500/35',
    text: 'text-amber-950 dark:text-amber-100',
    cursor: 'bg-amber-500 dark:bg-amber-300',
    gemColor: 'text-amber-600 dark:text-amber-300',
    glowClass: 'nexus-glow-amber',
  },
  music: {
    bubble:
      'bg-violet-50/95 dark:bg-[#1b122c]/95 border-amber-400/60 dark:border-violet-400/55',
    avatar: 'from-violet-600 via-indigo-500 to-amber-400 shadow-violet-500/35',
    text: 'text-violet-950 dark:text-amber-100',
    cursor: 'bg-violet-500 dark:bg-amber-300',
    gemColor: 'text-violet-600 dark:text-amber-300',
    glowClass: 'nexus-glow-violet',
  },
};

const CODING_PROMPT_RE =
  /^\s*\/(?:code|fix)\b|```|\b(code|bug|error|debug|typescript|javascript|python|html|css|react|vite|node|express|api|sql|postgres|firestore|function|class|component|compile|regex|algorithm|refactor|syntax|json|endpoint|server|database|tsx|jsx)\b/i;

export function detectThinkingMode(
  prompt: string,
  isGeneratingImage: boolean
): ThinkingStatusMode {
  if (isGeneratingImage) return 'image';
  if (CODING_PROMPT_RE.test(prompt)) return 'coding';
  return 'thinking';
}

export function getMoodForThinkingMode(
  mode: ThinkingStatusMode
): 'amber' | 'sapphire' | 'violet' | 'gold' {
  if (mode === 'image' || mode === 'music') return 'violet';
  if (mode === 'coding') return 'sapphire';
  if (mode === 'document') return 'gold';
  return 'amber';
}

interface NexusThinkingStatusProps {
  mode: ThinkingStatusMode;
  compact?: boolean;
  className?: string;
}

export const NexusThinkingStatus: React.FC<NexusThinkingStatusProps> = ({
  mode,
  compact = false,
  className = '',
}) => {
  const pool = STATUS_POOLS[mode];
  const style = MODE_STYLES[mode];

  const [index, setIndex] = useState<number>(() =>
    Math.floor(Math.random() * pool.length)
  );
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    setIndex(Math.floor(Math.random() * pool.length));
    setVisible(true);
  }, [mode, pool.length]);

  useEffect(() => {
    let swapTimer: number | null = null;
    const interval = window.setInterval(() => {
      // Smooth subtle fade-out before rotating to the next witty status
      setVisible(false);
      swapTimer = window.setTimeout(() => {
        setIndex(prev => (prev + 1) % pool.length);
        setVisible(true);
      }, 220);
    }, 2200);

    return () => {
      window.clearInterval(interval);
      if (swapTimer !== null) window.clearTimeout(swapTimer);
    };
  }, [pool.length]);

  const currentMessage = pool[index % pool.length];

  const Icon =
    mode === 'image'
      ? Palette
      : mode === 'coding'
        ? Code2
        : mode === 'document'
          ? FileText
          : mode === 'music'
            ? Music
            : Sparkles;

  if (compact) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-2 text-[11px] sm:text-xs font-medium ${style.text} ${className}`}
      >
        <span className="relative flex items-center justify-center shrink-0">
          <Icon className={`w-3.5 h-3.5 ${style.gemColor} animate-pulse`} />
        </span>
        <span
          className={`transition-all duration-200 ease-out inline-flex items-center gap-1 ${
            visible ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-0.5'
          }`}
        >
          <span className="nexus-shimmer-text">{currentMessage}</span>
          <span
            aria-hidden="true"
            className={`inline-block w-1.5 h-3.5 rounded-[1px] nexus-mineral-cursor shrink-0 ${style.cursor}`}
          />
        </span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-start gap-2.5 sm:gap-3 justify-start ${className}`}
    >
      {/* Synced glowing mineral avatar orb */}
      <div
        className={`w-8 h-8 rounded-xl bg-gradient-to-tr ${style.avatar} flex items-center justify-center text-white shrink-0 shadow-md ${style.glowClass}`}
      >
        <Icon className="w-4 h-4 animate-pulse" />
      </div>

      {/* Rotating status bubble with subtle mineral shimmer & blinking cursor */}
      <div
        className={`max-w-[85vw] sm:max-w-md rounded-2xl border px-3.5 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-sm font-medium flex items-center gap-2.5 shadow-sm transition-colors duration-300 ${style.bubble} ${style.text} ${style.glowClass}`}
      >
        <span
          aria-hidden="true"
          className={`w-2 h-2 rounded-full shrink-0 animate-ping ${style.cursor}`}
        />
        <span
          className={`min-w-0 inline-flex items-center gap-1.5 transition-all duration-200 ease-out ${
            visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-0.5'
          }`}
        >
          <span className="nexus-shimmer-text leading-snug">{currentMessage}</span>
          <span
            aria-hidden="true"
            className={`inline-block w-[3px] h-3.5 rounded-full nexus-mineral-cursor shrink-0 ${style.cursor}`}
          />
        </span>
      </div>
    </div>
  );
};
