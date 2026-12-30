export type MineralThemeId = 'marble-gold' | 'obsidian-cyan' | 'lapis-night' | 'quartz-light';

export interface MineralThemeDef {
  id: MineralThemeId;
  name: string;
  shortDesc: string;
  mode: 'light' | 'dark';
  accentHex: string;
  secondaryHex: string;
  glowRgba: string;
  swatchClass: string;
}

export const MINERAL_THEMES: MineralThemeDef[] = [
  {
    id: 'obsidian-cyan',
    name: 'Obsidian & Cyan',
    shortDesc: 'Deep obsidian night with luminous cyan veins',
    mode: 'dark',
    accentHex: '#22d3ee',
    secondaryHex: '#6366f1',
    glowRgba: 'rgba(34, 211, 238, 0.38)',
    swatchClass: 'from-slate-950 via-cyan-900 to-cyan-400',
  },
  {
    id: 'marble-gold',
    name: 'Marble & Gold',
    shortDesc: 'Sculpted Carrara marble with 24k gilded trim',
    mode: 'light',
    accentHex: '#d97706',
    secondaryHex: '#eab308',
    glowRgba: 'rgba(234, 179, 8, 0.36)',
    swatchClass: 'from-stone-100 via-amber-100 to-amber-500',
  },
  {
    id: 'lapis-night',
    name: 'Lapis Night',
    shortDesc: 'Royal ultramarine lapis with pyrite gold sparks',
    mode: 'dark',
    accentHex: '#60a5fa',
    secondaryHex: '#f5c451',
    glowRgba: 'rgba(59, 130, 246, 0.44)',
    swatchClass: 'from-blue-950 via-indigo-900 to-amber-400',
  },
  {
    id: 'quartz-light',
    name: 'Quartz Light',
    shortDesc: 'Crisp sunlit rose-quartz glass daylight palette',
    mode: 'light',
    accentHex: '#6366f1',
    secondaryHex: '#ec4899',
    glowRgba: 'rgba(99, 102, 241, 0.28)',
    swatchClass: 'from-white via-indigo-50 to-rose-200',
  },
];

export const MINERAL_THEME_STORAGE_KEY = 'nexus_mineral_theme_id';

export function getStoredMineralTheme(): MineralThemeId {
  try {
    const raw = localStorage.getItem(MINERAL_THEME_STORAGE_KEY);
    if (
      raw === 'marble-gold' ||
      raw === 'obsidian-cyan' ||
      raw === 'lapis-night' ||
      raw === 'quartz-light'
    ) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'obsidian-cyan';
}

export function applyMineralTheme(id: MineralThemeId): MineralThemeDef {
  const def = MINERAL_THEMES.find(t => t.id === id) || MINERAL_THEMES[0];
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-mineral-theme', def.id);
    document.documentElement.style.setProperty('--nexus-accent', def.accentHex);
    document.documentElement.style.setProperty('--nexus-secondary', def.secondaryHex);
    document.documentElement.style.setProperty('--nexus-glow', def.glowRgba);
  }
  try {
    localStorage.setItem(MINERAL_THEME_STORAGE_KEY, def.id);
  } catch {
    // ignore
  }
  return def;
}
