export interface ThinkingLevelPreset {
  value: number;
  shortLabel: string;
  title: string;
  description: string;
  badgeClass: string;
}

export const THINKING_LEVEL_MIN = 1.0;
export const THINKING_LEVEL_MAX = 5.5;
export const THINKING_LEVEL_STEP = 0.5;

export function clampThinkingLevel(raw: number): number {
  if (!Number.isFinite(raw)) return 2.5;
  const clamped = Math.min(THINKING_LEVEL_MAX, Math.max(THINKING_LEVEL_MIN, raw));
  return Math.round(clamped * 2) / 2;
}

export function getThinkingLevelMeta(level: number): ThinkingLevelPreset {
  const safe = clampThinkingLevel(level);
  if (safe <= 1.5) {
    return {
      value: safe,
      shortLabel: 'Fast',
      title: 'Instant & Direct',
      description: 'Quick, concise replies with minimal reasoning overhead.',
      badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
    };
  }
  if (safe <= 2.5) {
    return {
      value: safe,
      shortLabel: 'Balanced',
      title: 'Balanced Everyday Mode',
      description: 'Smart speed-to-depth ratio for daily writing, coding, and Q&A.',
      badgeClass: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/35',
    };
  }
  if (safe <= 4.0) {
    return {
      value: safe,
      shortLabel: 'Deep',
      title: 'Deep Reasoning',
      description: 'Structured analysis, careful trade-off checks, and stronger accuracy.',
      badgeClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/35',
    };
  }
  return {
    value: safe,
    shortLabel: 'Ultra',
    title: 'Ultra Analytical',
    description: 'Maximum step-by-step reasoning, verification, and edge-case critique.',
    badgeClass: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/35',
  };
}

export const THINKING_PRESETS: ThinkingLevelPreset[] = [
  getThinkingLevelMeta(1.0),
  getThinkingLevelMeta(2.5),
  getThinkingLevelMeta(4.0),
  getThinkingLevelMeta(5.5),
];

export interface SavedPersona {
  id: string;
  name: string;
  shortDesc: string;
  instruction: string;
  builtIn?: boolean;
}

export const BUILTIN_PERSONAS: SavedPersona[] = [
  {
    id: 'default',
    name: 'Standard NeXuS',
    shortDesc: 'Warm, clear & versatile assistant',
    instruction: '',
    builtIn: true,
  },
  {
    id: 'concise',
    name: 'Concise Brief',
    shortDesc: 'Short, punchy bullet answers',
    instruction: 'Keep every answer tight, scannable, and concise using crisp bullet points where helpful.',
    builtIn: true,
  },
  {
    id: 'tutor',
    name: 'Patient Tutor',
    shortDesc: 'Simple step-by-step teaching',
    instruction: 'Explain concepts step by step like a patient tutor using simple everyday analogies and a quick recap question.',
    builtIn: true,
  },
  {
    id: 'engineer',
    name: 'Senior Engineer',
    shortDesc: 'Production code & architecture',
    instruction: 'Respond as a senior software engineer: prioritize clean, typed, secure, copy-paste-ready solutions and highlight edge cases.',
    builtIn: true,
  },
  {
    id: 'analyst',
    name: 'Research Analyst',
    shortDesc: 'Structured pros/cons & metrics',
    instruction: 'Analyze topics objectively using structured sections, trade-offs, risks, concrete recommendations, and assumptions.',
    builtIn: true,
  },
  {
    id: 'creative',
    name: 'Storyteller',
    shortDesc: 'Vivid narrative & creative voice',
    instruction: 'Write with rich imagery, memorable phrasing, and engaging narrative pacing tailored to the reader.',
    builtIn: true,
  },
];

export function buildFollowUpSuggestions(lastModelText: string, lastUserText = ''): string[] {
  const text = `${lastUserText}\n${lastModelText}`.toLowerCase();
  if (/```|function |const |import |class |python|typescript|javascript|html|css|sql|error|bug/.test(text)) {
    return [
      'Explain how this works line by line',
      'Review this for edge cases and security issues',
      'Refactor this to be cleaner and faster',
    ];
  }
  if (/plan|strategy|business|budget|marketing|launch|project|roadmap/.test(text)) {
    return [
      'Turn this into a 7-day action checklist',
      'What are the biggest risks and how do I prevent them?',
      'Make a shorter executive summary of this',
    ];
  }
  if (/learn|explain|what is|how does|history|science|math|physics|study/.test(text)) {
    return [
      'Explain that even more simply with an analogy',
      'Quiz me with 3 quick questions to test my understanding',
      'Give me a real-world example',
    ];
  }
  if (/write|email|draft|essay|article|story|speech|script|letter/.test(text)) {
    return [
      'Make it more concise and confident',
      'Give me 3 alternative headlines or openings',
      'Adjust the tone to be warmer and more engaging',
    ];
  }
  return [
    'Give me 3 practical next steps',
    'Summarize the key points in bullets',
    'Go deeper with specific examples',
  ];
}

export interface ModifyActionOption {
  id: string;
  label: string;
  prompt: (snippet: string) => string;
}

export const MODIFY_RESPONSE_OPTIONS: ModifyActionOption[] = [
  {
    id: 'shorter',
    label: 'Shorter',
    prompt: snippet => `Rewrite your previous answer so it is much shorter and more concise while keeping every key fact:\n\n${snippet}`,
  },
  {
    id: 'longer',
    label: 'Longer & deeper',
    prompt: snippet => `Expand your previous answer with richer detail, examples, and deeper explanation:\n\n${snippet}`,
  },
  {
    id: 'simpler',
    label: 'Simpler language',
    prompt: snippet => `Rewrite your previous answer in simple, everyday language anyone can understand immediately:\n\n${snippet}`,
  },
  {
    id: 'professional',
    label: 'More professional',
    prompt: snippet => `Polish your previous answer into a clear, executive, professional tone:\n\n${snippet}`,
  },
  {
    id: 'tone',
    label: 'Fix tone & clarity',
    prompt: snippet => `Improve the flow, clarity, and natural tone of your previous answer without changing the meaning:\n\n${snippet}`,
  },
  {
    id: 'translate_en',
    label: 'Translate → English',
    prompt: snippet => `Translate your previous answer accurately into clear natural English:\n\n${snippet}`,
  },
  {
    id: 'translate_ar',
    label: 'Translate → Arabic',
    prompt: snippet => `Translate your previous answer accurately into natural Arabic:\n\n${snippet}`,
  },
  {
    id: 'translate_am',
    label: 'Translate → Amharic',
    prompt: snippet => `Translate your previous answer accurately into natural Amharic:\n\n${snippet}`,
  },
  {
    id: 'translate_fr',
    label: 'Translate → French',
    prompt: snippet => `Translate your previous answer accurately into natural French:\n\n${snippet}`,
  },
];

export function markdownToSafeHtmlDocument(title: string, markdown: string): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const safeTitle = esc(title || 'NeXuS Draft');
  const safeBody = esc(markdown)
    .replace(/\n{2,}/g, '</p><p>')
    .replace(/\n/g, '<br/>');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeTitle}</title>
<style>
  body{font-family:Georgia,Cambria,'Times New Roman',serif;max-width:760px;margin:48px auto;padding:0 24px;line-height:1.75;color:#111827;background:#fafaf9;}
  h1{font-size:1.75rem;margin-bottom:1.5rem;border-bottom:1px solid #e5e7eb;padding-bottom:.75rem;}
  p{margin:0 0 1rem;white-space:normal;}
</style>
</head>
<body>
<h1>${safeTitle}</h1>
<p>${safeBody}</p>
</body>
</html>`;
}
