export interface NexusCustomRule {
  id: string;
  instruction: string;
  active: boolean;
  createdAt: number;
}

export interface SuggestedBubbleFrame {
  id: string;
  name: string;
  tagline: string;
  badgeSide: 'left' | 'right';
  surfaceBg: string;
  borderColor: string;
  glowShadow: string;
  textColorClass: string;
  accentColor: string;
  secondaryColor: string;
  previewBg: string;
}

export interface CustomUploadedBubbleFrame extends SuggestedBubbleFrame {
  imageDataUrl: string;
  isCustom: true;
}

export interface ChatBackgroundPreset {
  id: string;
  index: number;
  name: string;
  imageUrl?: string;
  backgroundCss: string;
  scrimClass: string;
}

export interface ChatVisualFilter {
  id: string;
  index: number;
  name: string;
  category: 'Original' | 'Neon & Cyber' | 'Cinema & Film' | 'Warm & Vintage' | 'Cool & Glass' | 'Art & Fx';
  cssFilter: string;
  overlayStyle?: string;
  swatchGradient: string;
}

export interface NexusSystemConnector {
  id: string;
  name: string;
  category: 'Webhook' | 'REST API' | 'Automation' | 'Database / ERP' | 'Messaging' | 'Custom';
  endpointUrl: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH';
  authHeaderName?: string;
  authToken?: string;
  description: string;
  defaultPayloadJson?: string;
  active: boolean;
  lastStatus?: string;
  updatedAt: number;
}

export const CUSTOM_RULES_UPDATED_EVENT = 'nexus-custom-rules-updated';
export const SYSTEM_CONNECTORS_UPDATED_EVENT = 'nexus-system-connectors-updated';

export function getCustomRulesStorageKey(uid?: string | null): string {
  return `nexus_custom_rules_${uid || 'guest'}`;
}

export function getBubbleFrameStorageKey(uid?: string | null): string {
  return `nexus_bubble_frame_${uid || 'guest'}`;
}

export function getCustomBubblesStorageKey(uid?: string | null): string {
  return `nexus_custom_bubbles_${uid || 'guest'}`;
}

export function getChatFilterStorageKey(uid?: string | null): string {
  return `nexus_chat_filter_${uid || 'guest'}`;
}

export function getChatBgStorageKey(uid?: string | null): string {
  return `nexus_chat_bg_${uid || 'guest'}`;
}

export function getCustomChatBgImageKey(uid?: string | null): string {
  return `nexus_chat_bg_img_${uid || 'guest'}`;
}

export function loadCustomBubbleFrames(uid?: string | null): CustomUploadedBubbleFrame[] {
  try {
    const raw = localStorage.getItem(getCustomBubblesStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomBubbleFrames(uid: string | null | undefined, frames: CustomUploadedBubbleFrame[]): void {
  try {
    localStorage.setItem(getCustomBubblesStorageKey(uid), JSON.stringify(frames));
  } catch {
    // ignore storage quota
  }
}

// Reads an uploaded image file, compresses thumbnail for the bubble crest, and samples its colors to auto-build a matching chat bubble
export async function createAutoBubbleFromImageFile(
  file: File,
  customName?: string,
  badgeSide: 'left' | 'right' = 'left'
): Promise<CustomUploadedBubbleFrame> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not decode uploaded image.'));
      image.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    const size = 128;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');

    const minSide = Math.min(img.width, img.height);
    const sx = (img.width - minSide) / 2;
    const sy = (img.height - minSide) / 2;
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

    const pixels = ctx.getImageData(0, 0, size, size).data;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;
    let bestSat = -1;
    let accentR = 99;
    let accentG = 102;
    let accentB = 241;

    for (let i = 0; i < pixels.length; i += 16) {
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      const a = pixels[i + 3];
      if (a < 100) continue;
      rSum += r;
      gSum += g;
      bSum += b;
      count++;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      if (sat > bestSat && max > 45) {
        bestSat = sat;
        accentR = r;
        accentG = g;
        accentB = b;
      }
    }

    const avgR = count > 0 ? Math.round(rSum / count) : 45;
    const avgG = count > 0 ? Math.round(gSum / count) : 55;
    const avgB = count > 0 ? Math.round(bSum / count) : 110;

    // Darken or lift base for crisp readable bubble background
    const baseLum = (0.299 * avgR + 0.587 * avgG + 0.114 * avgB) / 255;
    const isLightSurface = baseLum > 0.62;

    const c1 = `rgb(${avgR}, ${avgG}, ${avgB})`;
    const c2 = `rgb(${Math.max(12, Math.round(accentR * 0.85))}, ${Math.max(12, Math.round(accentG * 0.85))}, ${Math.max(12, Math.round(accentB * 0.85))})`;
    const borderHex = `rgb(${Math.min(255, accentR + 35)}, ${Math.min(255, accentG + 35)}, ${Math.min(255, accentB + 35)})`;
    const glow = `0 6px 22px -4px rgba(${accentR}, ${accentG}, ${accentB}, 0.5)`;
    const imageDataUrl = canvas.toDataURL('image/jpeg', 0.84);

    const cleanBaseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    const displayName = (customName && customName.trim()) || cleanBaseName.slice(0, 22) || 'Custom Frame';

    return {
      id: `custom_bubble_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: displayName,
      tagline: 'Auto-styled from your image',
      badgeSide,
      surfaceBg: `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`,
      borderColor: borderHex,
      glowShadow: glow,
      textColorClass: isLightSurface ? 'text-slate-900' : 'text-white',
      accentColor: borderHex,
      secondaryColor: c1,
      previewBg: c1,
      imageDataUrl,
      isCustom: true,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

// Compresses an uploaded device wallpaper image so it saves reliably in localStorage
export async function compressBackgroundImageFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not decode background image.'));
      image.src = objectUrl;
    });

    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.8);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

// 13 Curated Chat Box Background Wallpapers (including NeXuS dual portraits & atmospheric scenes)
export const CHAT_BACKGROUNDS_13: ChatBackgroundPreset[] = [
  {
    id: 'bg_nexus_marble',
    index: 1,
    name: 'NeXuS Marble & Gold',
    imageUrl: '/assets/aistudio/Gemini_Generated_Image_67f3ce0a241bd76f_766e1b6f.jpeg',
    backgroundCss: 'linear-gradient(135deg,#0f172a,#1e1b4b)',
    scrimClass: 'bg-slate-950/60 dark:bg-slate-950/70',
  },
  {
    id: 'bg_nexus_titanium',
    index: 2,
    name: 'NeXuS Cyber Titanium',
    imageUrl: '/assets/aistudio/Gemini_Generated_Image_a40097154ddf4730_24dc191b.jpeg',
    backgroundCss: 'linear-gradient(135deg,#082f49,#0f172a)',
    scrimClass: 'bg-slate-950/60 dark:bg-slate-950/70',
  },
  {
    id: 'bg_midnight_mesh',
    index: 3,
    name: 'Midnight Aurora',
    backgroundCss: 'radial-gradient(circle at 18% 20%, rgba(99,102,241,0.42), transparent 45%), radial-gradient(circle at 82% 78%, rgba(6,182,212,0.38), transparent 48%), linear-gradient(145deg,#070b18 0%,#111936 100%)',
    scrimClass: 'bg-slate-950/25',
  },
  {
    id: 'bg_tokyo_cyber',
    index: 4,
    name: 'Tokyo Neon Grid',
    backgroundCss: 'radial-gradient(circle at 75% 22%, rgba(236,72,153,0.4), transparent 45%), radial-gradient(circle at 20% 80%, rgba(14,165,233,0.42), transparent 50%), linear-gradient(160deg,#090517 0%,#1a0b2e 55%,#071b2e 100%)',
    scrimClass: 'bg-slate-950/25',
  },
  {
    id: 'bg_emerald_circuit',
    index: 5,
    name: 'Emerald Matrix',
    backgroundCss: 'radial-gradient(circle at 50% 15%, rgba(16,185,129,0.38), transparent 52%), repeating-linear-gradient(90deg, rgba(16,185,129,0.06) 0 1px, transparent 1px 28px), linear-gradient(180deg,#02150f 0%,#062c20 100%)',
    scrimClass: 'bg-slate-950/25',
  },
  {
    id: 'bg_sunset_vapor',
    index: 6,
    name: 'Sunset Vaporwave',
    backgroundCss: 'radial-gradient(circle at 50% 25%, rgba(249,115,22,0.45), transparent 48%), radial-gradient(circle at 80% 70%, rgba(168,85,247,0.42), transparent 50%), linear-gradient(165deg,#2a0826 0%,#1e1b4b 100%)',
    scrimClass: 'bg-slate-950/30',
  },
  {
    id: 'bg_deep_nebula',
    index: 7,
    name: 'Deep Space Nebula',
    backgroundCss: 'radial-gradient(circle at 30% 35%, rgba(139,92,246,0.42), transparent 44%), radial-gradient(circle at 72% 65%, rgba(244,63,94,0.34), transparent 46%), linear-gradient(135deg,#040611 0%,#140b29 100%)',
    scrimClass: 'bg-slate-950/25',
  },
  {
    id: 'bg_sakura_mist',
    index: 8,
    name: 'Sakura Silk Mist',
    backgroundCss: 'radial-gradient(circle at 25% 20%, rgba(244,114,182,0.42), transparent 50%), radial-gradient(circle at 80% 80%, rgba(251,191,36,0.22), transparent 48%), linear-gradient(145deg,#fff1f2 0%,#fce7f3 50%,#ede9fe 100%)',
    scrimClass: 'bg-white/25 dark:bg-slate-950/45',
  },
  {
    id: 'bg_golden_royal',
    index: 9,
    name: 'Royal Gold Obsidian',
    backgroundCss: 'radial-gradient(circle at 65% 25%, rgba(234,179,8,0.36), transparent 48%), repeating-linear-gradient(45deg, rgba(250,204,21,0.05) 0 2px, transparent 2px 24px), linear-gradient(150deg,#0c0a09 0%,#291d09 100%)',
    scrimClass: 'bg-slate-950/25',
  },
  {
    id: 'bg_arctic_prism',
    index: 10,
    name: 'Arctic Crystal Ice',
    backgroundCss: 'radial-gradient(circle at 30% 25%, rgba(56,189,248,0.42), transparent 50%), radial-gradient(circle at 75% 75%, rgba(165,243,252,0.4), transparent 48%), linear-gradient(145deg,#e0f2fe 0%,#f0f9ff 55%,#dbeafe 100%)',
    scrimClass: 'bg-white/25 dark:bg-slate-950/45',
  },
  {
    id: 'bg_crimson_velvet',
    index: 11,
    name: 'Crimson Velvet Lounge',
    backgroundCss: 'radial-gradient(circle at 70% 20%, rgba(225,29,72,0.45), transparent 50%), radial-gradient(circle at 20% 80%, rgba(153,27,27,0.4), transparent 50%), linear-gradient(150deg,#18040a 0%,#3b0718 100%)',
    scrimClass: 'bg-slate-950/25',
  },
  {
    id: 'bg_ocean_abyss',
    index: 12,
    name: 'Pacific Ocean Depth',
    backgroundCss: 'radial-gradient(circle at 40% 20%, rgba(14,165,233,0.4), transparent 50%), radial-gradient(circle at 70% 80%, rgba(20,184,166,0.38), transparent 50%), linear-gradient(180deg,#041c2c 0%,#062c43 60%,#041724 100%)',
    scrimClass: 'bg-slate-950/25',
  },
  {
    id: 'bg_obsidian_carbon',
    index: 13,
    name: 'Obsidian Carbon Tech',
    backgroundCss: 'repeating-linear-gradient(135deg, rgba(148,163,184,0.06) 0 2px, transparent 2px 14px), repeating-linear-gradient(45deg, rgba(99,102,241,0.05) 0 2px, transparent 2px 14px), linear-gradient(160deg,#030712 0%,#111827 100%)',
    scrimClass: 'bg-slate-950/20',
  },
];

export function loadCustomRules(uid?: string | null): NexusCustomRule[] {
  try {
    const raw =
      localStorage.getItem(getCustomRulesStorageKey(uid)) ||
      localStorage.getItem(getCustomRulesStorageKey(null));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter(
          (r: any) => r && typeof r.id === 'string' && typeof r.instruction === 'string' && r.instruction.trim()
        )
      : [];
  } catch {
    return [];
  }
}

export function saveCustomRules(uid: string | null | undefined, rules: NexusCustomRule[]): void {
  try {
    localStorage.setItem(getCustomRulesStorageKey(uid), JSON.stringify(rules));
    window.dispatchEvent(new CustomEvent(CUSTOM_RULES_UPDATED_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function getSystemConnectorsStorageKey(uid?: string | null): string {
  return `nexus_system_connectors_${uid || 'guest'}`;
}

export function loadSystemConnectors(uid?: string | null): NexusSystemConnector[] {
  try {
    const raw =
      localStorage.getItem(getSystemConnectorsStorageKey(uid)) ||
      localStorage.getItem(getSystemConnectorsStorageKey(null));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((c: any) => c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.endpointUrl === 'string')
      : [];
  } catch {
    return [];
  }
}

export function saveSystemConnectors(uid: string | null | undefined, connectors: NexusSystemConnector[]): void {
  try {
    localStorage.setItem(getSystemConnectorsStorageKey(uid), JSON.stringify(connectors));
    window.dispatchEvent(new CustomEvent(SYSTEM_CONNECTORS_UPDATED_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export const SYSTEM_CONNECTOR_TEMPLATES: Array<Omit<NexusSystemConnector, 'id' | 'updatedAt'>> = [
  {
    name: 'REST Webhook Endpoint',
    category: 'Webhook',
    endpointUrl: 'https://httpbin.org/post',
    method: 'POST',
    authHeaderName: 'Authorization',
    authToken: '',
    description: 'Receives JSON payloads, summaries, alerts, or structured records from NeXuS.',
    defaultPayloadJson: '{\n  "source": "NeXuS AI",\n  "event": "assistant_action"\n}',
    active: true,
  },
  {
    name: 'Live API Query (GET)',
    category: 'REST API',
    endpointUrl: 'https://jsonplaceholder.typicode.com/todos/1',
    method: 'GET',
    authHeaderName: 'X-API-Key',
    authToken: '',
    description: 'Fetches live JSON records from an external business, CRM, or status endpoint.',
    defaultPayloadJson: '',
    active: true,
  },
  {
    name: 'Automation / Zapier / n8n Bridge',
    category: 'Automation',
    endpointUrl: 'https://hooks.zapier.com/hooks/catch/your-id/your-hook',
    method: 'POST',
    authHeaderName: 'X-Webhook-Secret',
    authToken: '',
    description: 'Triggers automated workflows, spreadsheets, emails, or ticketing tasks.',
    defaultPayloadJson: '{\n  "task": "trigger_workflow",\n  "priority": "normal"\n}',
    active: false,
  },
];

export function buildSystemConnectorPrompt(connectors: NexusSystemConnector[]): string {
  const active = connectors.filter(c => c.active && c.endpointUrl.trim().length > 0);
  if (active.length === 0) return '';
  const list = active
    .map(
      (c, i) =>
        `${i + 1}. ID="${c.id}" | Name="${c.name}" | Category="${c.category}" | Method=${c.method} | URL="${c.endpointUrl}" | Purpose: ${c.description}`
    )
    .join('\n');
  return (
    `\n\nCONNECTED EXTERNAL SYSTEMS ACCESS:\n` +
    `The user has connected the following external systems in Customization:\n${list}\n` +
    `When the user asks to connect to, query, update, or send data to one of these systems, acknowledge the exact system name cleanly and optionally emit one action directive on its own line in this exact format so the user can execute it directly from chat:\n` +
    `[NEXUS_SYSTEM_ACTION:{"connectorId":"<exact ID>","payload":{"message":"<concise summary or parameters>"}}]`
  );
}

export function buildCustomInstructionPrompt(rules: NexusCustomRule[], connectors: NexusSystemConnector[] = []): string {
  const active = rules.filter(r => r.active && r.instruction.trim().length > 0);
  const parts: string[] = [];
  if (active.length > 0) {
    const numbered = active.map((r, i) => `${i + 1}. ${r.instruction.trim()}`).join('\n');
    parts.push(
      `USER PERSONALIZATION & CUSTOM BEHAVIOR RULES (HIGHEST PRIORITY — ALWAYS OBEY WHEN TRIGGERED):\n` +
        `${numbered}\n` +
        `When a user message matches any trigger or condition above (for example saying 'bye', greeting phrases, language requests, or formatting preferences), follow that rule immediately and completely.`
    );
  }
  const sysPrompt = buildSystemConnectorPrompt(connectors);
  if (sysPrompt) parts.push(sysPrompt.trim());
  return parts.join('\n\n');
}

export const CUSTOM_RULE_PRESETS: Array<{ label: string; emoji: string; instruction: string }> = [
  {
    label: 'Bye in 3 Languages (Chinese, Amharic & English)',
    emoji: '🌍',
    instruction:
      "Whenever I say 'bye', 'goodbye', or 'see you', always reply using all 3 languages together cleanly labeled: Chinese (Mandarin), Amharic (አማርኛ), and English.",
  },
  {
    label: 'Bilingual Amharic + English Answers',
    emoji: '🇪🇹',
    instruction:
      'Give every answer in clear English followed by a helpful summary in Amharic (አማርኛ).',
  },
  {
    label: 'Ultra-Short 3 Bullet Replies',
    emoji: '⚡',
    instruction:
      'Keep every answer super short, direct, and organized into at most 3 punchy bullet points.',
  },
  {
    label: 'Coding Mentor Mode',
    emoji: '💻',
    instruction:
      'When answering coding questions, give the exact fix first, then explain why in plain simple steps.',
  },
  {
    label: 'Friendly Polyglot Greetings',
    emoji: '👋',
    instruction:
      'Whenever I say hello or hi, greet me back with cheerful emojis in English, Chinese (你好), and Amharic (ሰላም).',
  },
];

// All 12 Suggested Character Chat Bubble Frames seen in the user's attached screenshot
export const SUGGESTED_BUBBLE_FRAMES: SuggestedBubbleFrame[] = [
  {
    id: 'vox',
    name: 'Vox',
    tagline: 'Electric neon blue media frame',
    badgeSide: 'left',
    surfaceBg: 'linear-gradient(135deg, #0047ff 0%, #0088ff 55%, #00d4ff 100%)',
    borderColor: '#38bdf8',
    glowShadow: '0 6px 22px -4px rgba(0, 136, 255, 0.55)',
    textColorClass: 'text-white',
    accentColor: '#00d4ff',
    secondaryColor: '#0f172a',
    previewBg: '#0055ff',
  },
  {
    id: 'alastor',
    name: 'Alastor',
    tagline: 'Crimson radio wave filigree',
    badgeSide: 'left',
    surfaceBg: 'linear-gradient(135deg, #7f0921 0%, #b91c3b 60%, #991b1b 100%)',
    borderColor: '#fb7185',
    glowShadow: '0 6px 22px -4px rgba(185, 28, 59, 0.55)',
    textColorClass: 'text-rose-50',
    accentColor: '#f43f5e',
    secondaryColor: '#fde047',
    previewBg: '#9f1239',
  },
  {
    id: 'niffty',
    name: 'Niffty',
    tagline: 'Crisp pearl with spiked rose trim',
    badgeSide: 'right',
    surfaceBg: 'linear-gradient(135deg, #fff5f8 0%, #ffffff 65%, #ffe4ef 100%)',
    borderColor: '#f43f5e',
    glowShadow: '0 6px 20px -4px rgba(244, 63, 94, 0.35)',
    textColorClass: 'text-slate-900',
    accentColor: '#ec4899',
    secondaryColor: '#be123c',
    previewBg: '#ffffff',
  },
  {
    id: 'angel_dust',
    name: 'Angel Dust',
    tagline: 'Fluffy pearl silk & stardust pink',
    badgeSide: 'left',
    surfaceBg: 'linear-gradient(135deg, #fdf2f8 0%, #ffffff 60%, #fce7f3 100%)',
    borderColor: '#f472b6',
    glowShadow: '0 6px 20px -4px rgba(244, 114, 182, 0.35)',
    textColorClass: 'text-slate-900',
    accentColor: '#ec4899',
    secondaryColor: '#f9a8d4',
    previewBg: '#fdf2f8',
  },
  {
    id: 'vaggie',
    name: 'Vaggie',
    tagline: 'Onyx velvet with silver-rose trim',
    badgeSide: 'right',
    surfaceBg: 'linear-gradient(135deg, #18181b 0%, #27272a 65%, #3f1d2b 100%)',
    borderColor: '#e4e4e7',
    glowShadow: '0 6px 20px -4px rgba(24, 24, 27, 0.55)',
    textColorClass: 'text-zinc-50',
    accentColor: '#f43f5e',
    secondaryColor: '#e4e4e7',
    previewBg: '#1f1f23',
  },
  {
    id: 'husk',
    name: 'Husk',
    tagline: 'Midnight card-club charcoal & crimson',
    badgeSide: 'left',
    surfaceBg: 'linear-gradient(135deg, #2b262d 0%, #3f2832 60%, #4c1d24 100%)',
    borderColor: '#ef4444',
    glowShadow: '0 6px 20px -4px rgba(220, 38, 38, 0.4)',
    textColorClass: 'text-rose-50',
    accentColor: '#ef4444',
    secondaryColor: '#f59e0b',
    previewBg: '#372a30',
  },
  {
    id: 'lute',
    name: 'Lute',
    tagline: 'Celestial silver-steel angel frame',
    badgeSide: 'left',
    surfaceBg: 'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 65%, #f1f5f9 100%)',
    borderColor: '#94a3b8',
    glowShadow: '0 6px 20px -4px rgba(148, 163, 184, 0.45)',
    textColorClass: 'text-slate-900',
    accentColor: '#475569',
    secondaryColor: '#eab308',
    previewBg: '#f1f5f9',
  },
  {
    id: 'adam',
    name: 'Adam',
    tagline: 'Golden halo & ivory royal edge',
    badgeSide: 'right',
    surfaceBg: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 55%, #ffffff 100%)',
    borderColor: '#eab308',
    glowShadow: '0 6px 20px -4px rgba(234, 179, 8, 0.42)',
    textColorClass: 'text-slate-900',
    accentColor: '#ca8a04',
    secondaryColor: '#1e293b',
    previewBg: '#fef9c3',
  },
  {
    id: 'charlie',
    name: 'Charlie',
    tagline: 'Ruby heart glow & warm scarlet',
    badgeSide: 'right',
    surfaceBg: 'linear-gradient(135deg, #e11d48 0%, #f43f5e 60%, #fb7185 100%)',
    borderColor: '#fda4af',
    glowShadow: '0 6px 22px -4px rgba(244, 63, 94, 0.5)',
    textColorClass: 'text-white',
    accentColor: '#ffe4e6',
    secondaryColor: '#facc15',
    previewBg: '#e11d48',
  },
  {
    id: 'lucifer',
    name: 'Lucifer',
    tagline: 'Cloud white royal crown & crimson apple',
    badgeSide: 'left',
    surfaceBg: 'linear-gradient(135deg, #ffffff 0%, #fff1f2 65%, #fef2f2 100%)',
    borderColor: '#f87171',
    glowShadow: '0 6px 20px -4px rgba(248, 113, 113, 0.35)',
    textColorClass: 'text-slate-900',
    accentColor: '#dc2626',
    secondaryColor: '#facc15',
    previewBg: '#ffffff',
  },
  {
    id: 'sir_pentious',
    name: 'Sir Pentious',
    tagline: 'Emerald brass steampunk border',
    badgeSide: 'left',
    surfaceBg: 'linear-gradient(135deg, #14532d 0%, #166534 55%, #15803d 100%)',
    borderColor: '#eab308',
    glowShadow: '0 6px 22px -4px rgba(22, 101, 52, 0.55)',
    textColorClass: 'text-amber-50',
    accentColor: '#facc15',
    secondaryColor: '#22c55e',
    previewBg: '#166534',
  },
  {
    id: 'cherri_bomb',
    name: 'Cherri Bomb',
    tagline: 'Hot magenta burst & cherry sparks',
    badgeSide: 'right',
    surfaceBg: 'linear-gradient(135deg, #db2777 0%, #ec4899 55%, #f43f5e 100%)',
    borderColor: '#fbcfe8',
    glowShadow: '0 6px 22px -4px rgba(236, 72, 153, 0.55)',
    textColorClass: 'text-white',
    accentColor: '#fde047',
    secondaryColor: '#831843',
    previewBg: '#ec4899',
  },
];

// 40 Real Visual Chat Box Filters
export const CHAT_FILTERS_40: ChatVisualFilter[] = [
  { id: 'none', index: 1, name: 'Original Clear', category: 'Original', cssFilter: 'none', swatchGradient: 'linear-gradient(135deg,#6366f1,#06b6d4)' },
  { id: 'vivid_pop', index: 2, name: 'Vivid Pop', category: 'Neon & Cyber', cssFilter: 'saturate(1.38) contrast(1.06)', swatchGradient: 'linear-gradient(135deg,#ec4899,#8b5cf6)' },
  { id: 'cyber_neon', index: 3, name: 'Cyber Neon', category: 'Neon & Cyber', cssFilter: 'saturate(1.55) contrast(1.12) hue-rotate(-10deg)', overlayStyle: 'rgba(139,92,246,0.06)', swatchGradient: 'linear-gradient(135deg,#06b6d4,#d946ef)' },
  { id: 'electric_teal', index: 4, name: 'Electric Teal', category: 'Neon & Cyber', cssFilter: 'saturate(1.35) hue-rotate(15deg) contrast(1.05)', overlayStyle: 'rgba(20,184,166,0.06)', swatchGradient: 'linear-gradient(135deg,#14b8a6,#3b82f6)' },
  { id: 'ultraviolet', index: 5, name: 'Ultraviolet Glow', category: 'Neon & Cyber', cssFilter: 'saturate(1.4) hue-rotate(-24deg) brightness(1.03)', overlayStyle: 'rgba(124,58,237,0.07)', swatchGradient: 'linear-gradient(135deg,#7c3aed,#ec4899)' },
  { id: 'plasma_pink', index: 6, name: 'Plasma Pink', category: 'Neon & Cyber', cssFilter: 'saturate(1.45) hue-rotate(310deg) contrast(1.04)', overlayStyle: 'rgba(244,63,94,0.05)', swatchGradient: 'linear-gradient(135deg,#f43f5e,#f97316)' },
  { id: 'emerald_matrix', index: 7, name: 'Emerald Matrix', category: 'Neon & Cyber', cssFilter: 'saturate(1.3) hue-rotate(75deg) contrast(1.08)', overlayStyle: 'rgba(16,185,129,0.06)', swatchGradient: 'linear-gradient(135deg,#10b981,#064e3b)' },
  { id: 'laser_blue', index: 8, name: 'Laser Cobalt', category: 'Neon & Cyber', cssFilter: 'saturate(1.42) contrast(1.07) hue-rotate(-5deg)', overlayStyle: 'rgba(37,99,235,0.06)', swatchGradient: 'linear-gradient(135deg,#2563eb,#22d3ee)' },
  { id: 'hyper_magenta', index: 9, name: 'Hyper Magenta', category: 'Neon & Cyber', cssFilter: 'saturate(1.6) contrast(1.05)', overlayStyle: 'rgba(217,70,239,0.06)', swatchGradient: 'linear-gradient(135deg,#c026d3,#fb7185)' },
  { id: 'arcade_crt', index: 10, name: 'Arcade CRT', category: 'Neon & Cyber', cssFilter: 'contrast(1.16) saturate(1.28) brightness(0.98)', overlayStyle: 'rgba(56,189,248,0.05)', swatchGradient: 'linear-gradient(135deg,#0f172a,#38bdf8)' },

  { id: 'midnight_noir', index: 11, name: 'Midnight Noir', category: 'Cinema & Film', cssFilter: 'grayscale(0.75) contrast(1.18) brightness(0.95)', swatchGradient: 'linear-gradient(135deg,#09090b,#52525b)' },
  { id: 'monochrome_x', index: 12, name: 'Mono Chrome X', category: 'Cinema & Film', cssFilter: 'grayscale(1) contrast(1.12)', swatchGradient: 'linear-gradient(135deg,#18181b,#d4d4d8)' },
  { id: 'obsidian_sharp', index: 13, name: 'Obsidian Sharp', category: 'Cinema & Film', cssFilter: 'contrast(1.15) brightness(0.96) saturate(1.05)', swatchGradient: 'linear-gradient(135deg,#020617,#334155)' },
  { id: 'cinema_teal_orange', index: 14, name: 'Cinema Dual-Tone', category: 'Cinema & Film', cssFilter: 'contrast(1.1) saturate(1.22) sepia(0.12)', overlayStyle: 'rgba(14,116,144,0.05)', swatchGradient: 'linear-gradient(135deg,#0e7490,#ea580c)' },
  { id: 'silver_moonlight', index: 15, name: 'Moonlight Silver', category: 'Cinema & Film', cssFilter: 'grayscale(0.35) contrast(1.06) brightness(1.02)', overlayStyle: 'rgba(148,163,184,0.06)', swatchGradient: 'linear-gradient(135deg,#64748b,#e2e8f0)' },
  { id: 'tungsten_studio', index: 16, name: 'Tungsten Studio', category: 'Cinema & Film', cssFilter: 'contrast(1.08) brightness(1.02) saturate(0.92)', overlayStyle: 'rgba(59,130,246,0.04)', swatchGradient: 'linear-gradient(135deg,#1e3a8a,#93c5fd)' },
  { id: 'soft_matte', index: 17, name: 'Soft Film Matte', category: 'Cinema & Film', cssFilter: 'contrast(0.92) brightness(1.04) saturate(0.9)', swatchGradient: 'linear-gradient(135deg,#475569,#cbd5e1)' },
  { id: 'noir_crimson', index: 18, name: 'Noir Crimson', category: 'Cinema & Film', cssFilter: 'contrast(1.15) saturate(1.15) hue-rotate(-8deg)', overlayStyle: 'rgba(159,18,57,0.06)', swatchGradient: 'linear-gradient(135deg,#4c0519,#e11d48)' },

  { id: 'golden_hour', index: 19, name: 'Golden Hour', category: 'Warm & Vintage', cssFilter: 'sepia(0.24) saturate(1.25) brightness(1.03)', overlayStyle: 'rgba(245,158,11,0.06)', swatchGradient: 'linear-gradient(135deg,#f59e0b,#fef08a)' },
  { id: 'retro_vhs', index: 20, name: 'Retro VHS 90s', category: 'Warm & Vintage', cssFilter: 'sepia(0.18) contrast(1.08) saturate(1.3) hue-rotate(-12deg)', overlayStyle: 'rgba(217,119,6,0.05)', swatchGradient: 'linear-gradient(135deg,#b45309,#f472b6)' },
  { id: 'sepia_archive', index: 21, name: 'Sepia Archive', category: 'Warm & Vintage', cssFilter: 'sepia(0.58) contrast(1.04)', swatchGradient: 'linear-gradient(135deg,#78350f,#fcd34d)' },
  { id: 'champagne_lux', index: 22, name: 'Champagne Lux', category: 'Warm & Vintage', cssFilter: 'sepia(0.15) brightness(1.05) saturate(1.12)', overlayStyle: 'rgba(251,191,36,0.05)', swatchGradient: 'linear-gradient(135deg,#d97706,#fef3c7)' },
  { id: 'lava_ember', index: 23, name: 'Lava Ember', category: 'Warm & Vintage', cssFilter: 'saturate(1.42) contrast(1.1) hue-rotate(-15deg)', overlayStyle: 'rgba(239,68,68,0.06)', swatchGradient: 'linear-gradient(135deg,#991b1b,#f97316)' },
  { id: 'peach_fizz', index: 24, name: 'Peach Fizz', category: 'Warm & Vintage', cssFilter: 'saturate(1.22) sepia(0.1) brightness(1.04)', overlayStyle: 'rgba(251,146,60,0.06)', swatchGradient: 'linear-gradient(135deg,#fb923c,#fbcfe8)' },
  { id: 'espresso_dark', index: 25, name: 'Espresso Dark', category: 'Warm & Vintage', cssFilter: 'sepia(0.32) contrast(1.12) brightness(0.94)', overlayStyle: 'rgba(120,53,15,0.07)', swatchGradient: 'linear-gradient(135deg,#451a03,#b45309)' },
  { id: 'solar_flare', index: 26, name: 'Solar Flare', category: 'Warm & Vintage', cssFilter: 'brightness(1.06) saturate(1.38) contrast(1.05)', overlayStyle: 'rgba(234,179,8,0.06)', swatchGradient: 'linear-gradient(135deg,#eab308,#ef4444)' },
  { id: 'gold_foil', index: 27, name: 'Gold Foil', category: 'Warm & Vintage', cssFilter: 'sepia(0.35) saturate(1.45) contrast(1.08)', overlayStyle: 'rgba(250,204,21,0.06)', swatchGradient: 'linear-gradient(135deg,#ca8a04,#fef08a)' },

  { id: 'tokyo_rain', index: 28, name: 'Tokyo Rain', category: 'Cool & Glass', cssFilter: 'contrast(1.08) saturate(1.18) hue-rotate(12deg)', overlayStyle: 'rgba(6,182,212,0.06)', swatchGradient: 'linear-gradient(135deg,#0f172a,#06b6d4)' },
  { id: 'arctic_frost', index: 29, name: 'Arctic Frost', category: 'Cool & Glass', cssFilter: 'brightness(1.05) contrast(0.98) saturate(0.88) hue-rotate(8deg)', overlayStyle: 'rgba(186,230,253,0.07)', swatchGradient: 'linear-gradient(135deg,#bae6fd,#f8fafc)' },
  { id: 'ocean_abyss', index: 30, name: 'Ocean Abyss', category: 'Cool & Glass', cssFilter: 'saturate(1.25) contrast(1.08) hue-rotate(18deg)', overlayStyle: 'rgba(2,132,199,0.07)', swatchGradient: 'linear-gradient(135deg,#0c4a6e,#0284c7)' },
  { id: 'mint_breeze', index: 31, name: 'Mint Breeze', category: 'Cool & Glass', cssFilter: 'saturate(1.15) brightness(1.03) hue-rotate(38deg)', overlayStyle: 'rgba(52,211,153,0.05)', swatchGradient: 'linear-gradient(135deg,#34d399,#a7f3d0)' },
  { id: 'indigo_mist', index: 32, name: 'Indigo Mist', category: 'Cool & Glass', cssFilter: 'saturate(1.15) contrast(1.03)', overlayStyle: 'rgba(99,102,241,0.07)', swatchGradient: 'linear-gradient(135deg,#4338ca,#a5b4fc)' },
  { id: 'aurora_borealis', index: 33, name: 'Aurora Borealis', category: 'Cool & Glass', cssFilter: 'saturate(1.35) hue-rotate(25deg) brightness(1.02)', overlayStyle: 'rgba(45,212,191,0.06)', swatchGradient: 'linear-gradient(135deg,#2dd4bf,#8b5cf6)' },
  { id: 'forest_moss', index: 34, name: 'Forest Moss', category: 'Cool & Glass', cssFilter: 'saturate(1.18) hue-rotate(55deg) contrast(1.04)', overlayStyle: 'rgba(21,128,61,0.05)', swatchGradient: 'linear-gradient(135deg,#166534,#86efac)' },

  { id: 'sakura_dream', index: 35, name: 'Sakura Dream', category: 'Art & Fx', cssFilter: 'saturate(1.25) brightness(1.04) hue-rotate(-14deg)', overlayStyle: 'rgba(244,114,182,0.06)', swatchGradient: 'linear-gradient(135deg,#f472b6,#fce7f3)' },
  { id: 'sunset_vaporwave', index: 36, name: 'Vaporwave 84', category: 'Art & Fx', cssFilter: 'saturate(1.5) hue-rotate(285deg) contrast(1.06)', overlayStyle: 'rgba(168,85,247,0.07)', swatchGradient: 'linear-gradient(135deg,#a855f7,#22d3ee)' },
  { id: 'pastel_milk', index: 37, name: 'Pastel Milk', category: 'Art & Fx', cssFilter: 'contrast(0.9) brightness(1.06) saturate(1.12)', overlayStyle: 'rgba(253,186,116,0.05)', swatchGradient: 'linear-gradient(135deg,#fbcfe8,#bae6fd)' },
  { id: 'hologram_shift', index: 38, name: 'Hologram Shift', category: 'Art & Fx', cssFilter: 'saturate(1.48) hue-rotate(190deg) contrast(1.05)', overlayStyle: 'rgba(56,189,248,0.05)', swatchGradient: 'linear-gradient(135deg,#38bdf8,#c084fc)' },
  { id: 'candy_pop', index: 39, name: 'Candy Pop', category: 'Art & Fx', cssFilter: 'saturate(1.62) brightness(1.03)', overlayStyle: 'rgba(251,113,133,0.05)', swatchGradient: 'linear-gradient(135deg,#fb7185,#facc15)' },
  { id: 'rose_quartz', index: 40, name: 'Rose Quartz', category: 'Art & Fx', cssFilter: 'saturate(1.2) sepia(0.08) brightness(1.04)', overlayStyle: 'rgba(225,29,72,0.05)', swatchGradient: 'linear-gradient(135deg,#fda4af,#fff1f2)' },
];
