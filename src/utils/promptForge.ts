export interface SlashCommandDef {
  cmd: '/img' | '/music' | '/code' | '/fix' | '/sum' | '/quiz';
  label: string;
  desc: string;
}

export const SLASH_COMMANDS: SlashCommandDef[] = [
  { cmd: '/img', label: 'Image', desc: 'Generate artwork via FLUX.1 / Image Studio' },
  { cmd: '/music', label: 'Music', desc: 'Generate a song via SunoAPI.org' },
  { cmd: '/code', label: 'Code', desc: 'Build clean, typed, production-ready code' },
  { cmd: '/fix', label: 'Fix', desc: 'Debug and repair an error or broken snippet' },
  { cmd: '/sum', label: 'Summarize', desc: 'Distill into crisp executive bullets' },
  { cmd: '/quiz', label: 'Quiz', desc: 'Generate 5 interactive study questions' },
];

export interface ParsedSlashResult {
  command: SlashCommandDef['cmd'] | null;
  argument: string;
  rewrittenPrompt: string;
}

export function parseSlashCommand(raw: string): ParsedSlashResult {
  const trimmed = raw.trim();
  const match = /^(\/(?:img|music|code|fix|sum|quiz))\b\s*([\s\S]*)$/i.exec(trimmed);
  if (!match) {
    return { command: null, argument: trimmed, rewrittenPrompt: trimmed };
  }
  const cmd = match[1].toLowerCase() as SlashCommandDef['cmd'];
  const arg = (match[2] || '').trim();

  if (cmd === '/img' || cmd === '/music') {
    return { command: cmd, argument: arg, rewrittenPrompt: arg };
  }
  if (cmd === '/code') {
    return {
      command: cmd,
      argument: arg,
      rewrittenPrompt: `Write clean, complete, well-structured code for: ${arg || 'a modern interactive web component'}. Keep all code comments in English.`,
    };
  }
  if (cmd === '/fix') {
    return {
      command: cmd,
      argument: arg,
      rewrittenPrompt: `Diagnose the root cause, fix the bug cleanly, and explain how the repair strengthens the code:\n\n${arg || '(Ask me to paste the error or broken code.)'}`,
    };
  }
  if (cmd === '/sum') {
    return {
      command: cmd,
      argument: arg,
      rewrittenPrompt: `Summarize the following into a sharp TL;DR plus 3–5 clear bullet takeaways:\n\n${arg || '(Ask me to paste the text to summarize.)'}`,
    };
  }
  return {
    command: cmd,
    argument: arg,
    rewrittenPrompt: `Create an engaging 5-question multiple-choice quiz with an answer key and brief explanations about: ${arg || 'modern science and technology'}.`,
  };
}

/**
 * Dual-Engine Prompt Forge: expands short visual prompts into studio-grade
 * FLUX.1 image generation prompts deterministically (instant zero-latency preview).
 */
export function forgeStudioImagePrompt(shortPrompt: string, styleHint = 'cinematic'): string {
  const clean = shortPrompt.trim().replace(/\s+/g, ' ');
  if (!clean) return '';
  const hasQualityTerms = /\b(8k|4k|octane|unreal|photoreal|lighting|lens|bokeh|cinematic|ultra detailed)\b/i.test(clean);
  if (hasQualityTerms && clean.length > 90) return clean;

  const styleMap: Record<string, string> = {
    cinematic: 'dramatic volumetric rim lighting, 35mm anamorphic lens, rich atmospheric depth, ultra-crisp micro-textures, balanced color grading',
    mineral: 'sculpted Carrara white marble, deep lapis lazuli crystalline inlay, luminous 24k gold filigree veins, museum gallery spotlight, subtle surface reflections',
    cyberpunk: 'rain-slick futuristic cityscape, glowing cyan and magenta neon reflections, wet asphalt bokeh, moody nocturnal atmosphere, hyper-detailed',
    photoreal: 'ultra-realistic editorial studio photograph, 85mm prime lens f/1.8, softbox key light, authentic natural textures, razor-sharp focus',
    widescreen: 'expansive sweeping widescreen panoramic composition, epic scale horizon, golden hour atmospheric haze, cinematic depth of field',
  };

  const suffix = styleMap[styleHint] || styleMap.cinematic;
  return `${clean}, ${suffix}, masterpiece composition, no watermarks, no text overlays`;
}

export interface RemixChipOption {
  id: string;
  label: string;
  aspectRatio?: '1:1' | '16:9' | '9:16' | '4:3';
  apply: (basePrompt: string) => string;
}

export const IMAGE_REMIX_CHIPS: RemixChipOption[] = [
  {
    id: 'gold-marble',
    label: 'Gold & Marble',
    apply: base => `${base}, sculpted Carrara marble with 24k gold kintsugi veins and lapis lazuli accents, museum lighting`,
  },
  {
    id: 'cyberpunk',
    label: 'Cyberpunk',
    apply: base => `${base}, neon cyberpunk noir style, glowing cyan and magenta rain reflections, dramatic night atmosphere`,
  },
  {
    id: 'photoreal',
    label: 'Photorealistic',
    apply: base => `${base}, ultra-realistic 85mm studio photography, natural softbox lighting, crisp micro-detail`,
  },
  {
    id: 'widescreen',
    label: 'Widescreen',
    aspectRatio: '16:9',
    apply: base => `${base}, sweeping 16:9 widescreen cinematic panorama, atmospheric horizon, epic scale`,
  },
  {
    id: 'regenerate',
    label: 'Regenerate',
    apply: base => base,
  },
];

export const CONVERSATION_LANGUAGES = [
  { code: 'en', label: 'English', short: 'EN', instruction: '' },
  { code: 'am', label: 'Amharic (አማርኛ)', short: 'AM', instruction: 'Respond in natural, fluent Amharic (አማርኛ). Keep all code comments strictly in English.' },
  { code: 'om', label: 'Afaan Oromoo', short: 'OM', instruction: 'Respond in natural, fluent Afaan Oromoo. Keep all code comments strictly in English.' },
  { code: 'ar', label: 'Arabic (العربية)', short: 'AR', instruction: 'Respond in clear, natural Arabic. Keep all code comments strictly in English.' },
  { code: 'fr', label: 'French (Français)', short: 'FR', instruction: 'Respond in natural, fluent French. Keep all code comments strictly in English.' },
  { code: 'es', label: 'Spanish (Español)', short: 'ES', instruction: 'Respond in natural, fluent Spanish. Keep all code comments strictly in English.' },
  { code: 'ja', label: 'Japanese (日本語)', short: 'JA', instruction: 'Respond in natural Japanese. Keep all code comments strictly in English.' },
] as const;

export type ConversationLangCode = (typeof CONVERSATION_LANGUAGES)[number]['code'];
