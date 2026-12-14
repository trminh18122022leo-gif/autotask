import { mkdir, readFile, writeFile } from 'node:fs/promises';
import {
  ALL_THEMES,
  DESIGN_TOKENS,
  THEME_META,
  getTokens,
  resolveThemeAlias,
  type SemanticTokens,
  type ThemeMeta,
  type ThemeName
} from './design-system/tokens.js';
import type { DisplayMode } from './layout/responsive.js';

export type { ThemeName, SemanticTokens, ThemeMeta, DisplayMode };
export { ALL_THEMES, DESIGN_TOKENS, THEME_META, getTokens, resolveThemeAlias };

export type CursorShape = 'bar' | 'vintage' | 'underscore' | 'filledBox' | 'emptyBox';

export interface ThemeSettings {
  theme: ThemeName;
  font: string;
  fontSize: number;
  opacity: number;
  animations?: boolean;
  cursorShape?: CursorShape;
  density?: DisplayMode;
}

export const DEFAULT_THEME: ThemeSettings = {
  theme: 'obsidian-night',
  font: 'Cascadia Code',
  fontSize: 12,
  opacity: 96,
  animations: true,
  cursorShape: 'bar',
  density: 'standard'
};

/**
 * Legacy-compatible palette lookup across all 8 themes.
 * IMPORTANT: Exact hex values for 'tokyo-night' and 'cyberpunk' are preserved verbatim.
 */
export const COLORS = {
  'obsidian-night': {
    midnight: '#0B0E14',
    panel: '#141925',
    border: '#30384E',
    fg: '#E2E5F0',
    muted: '#8996AE',
    purple: '#B49AF4',
    violet: '#7163A0',
    cyan: '#7DCFFF',
    aqua: '#7DCFFF',
    blue: '#7DCFFF',
    orange: '#E4BD83',
    red: '#F7768E',
    green: '#8FD5AE',
    yellow: '#E4BD83'
  },
  'tokyo-night': {
    midnight: '#1a1b26',
    panel: '#24283b',
    border: '#414868',
    fg: '#c0caf5',
    muted: '#9aa5ce',
    purple: '#bb9af7',
    violet: '#9d7cd8',
    cyan: '#7dcfff',
    aqua: '#73daca',
    blue: '#7aa2f7',
    orange: '#ff9e64',
    red: '#f7768e',
    green: '#73daca',
    yellow: '#e0af68'
  },
  cyberpunk: {
    midnight: '#0b0614',
    panel: '#150d27',
    border: '#452b69',
    fg: '#f2eaff',
    muted: '#a89bc2',
    purple: '#ff2bd6', // Neon Pink
    violet: '#a855f7', // Purple
    cyan: '#00f5ff',   // Neon Cyan
    aqua: '#00f5ff',
    blue: '#a855f7',
    orange: '#fcee0a', // Yellow / Accent
    red: '#ff2a5f',
    green: '#73daca',
    yellow: '#fcee0a'  // Yellow
  },
  'midnight-aurora': {
    midnight: '#0A1020',
    panel: '#10182C',
    border: '#2C426B',
    fg: '#CBD8F5',
    muted: '#738AB8',
    purple: '#818CF8',
    violet: '#5E8CE6',
    cyan: '#5CE1E6',
    aqua: '#6EE7B7',
    blue: '#7AA2F7',
    orange: '#F2C97D',
    red: '#FB7185',
    green: '#6EE7B7',
    yellow: '#F2C97D'
  },
  'emerald-matrix': {
    midnight: '#0A1311',
    panel: '#101D1A',
    border: '#2C4F47',
    fg: '#CBE6DC',
    muted: '#6E9689',
    purple: '#34D399',
    violet: '#42B883',
    cyan: '#67E8F9',
    aqua: '#34D399',
    blue: '#38BDF8',
    orange: '#EAB308',
    red: '#F87171',
    green: '#4ADE80',
    yellow: '#EAB308'
  },
  'pure-oled': {
    midnight: '#000000',
    panel: '#0A0C12',
    border: '#2F364A',
    fg: '#D2DAF0',
    muted: '#78829E',
    purple: '#C4A7F7',
    violet: '#8E7CC3',
    cyan: '#7DCFFF',
    aqua: '#8CE08A',
    blue: '#7DB1FF',
    orange: '#F0BD6E',
    red: '#FF6B84',
    green: '#8CE08A',
    yellow: '#F0BD6E'
  },
  'porcelain-light': {
    midnight: '#F7F8FA',
    panel: '#FFFFFF',
    border: '#BFC8DA',
    fg: '#1E2433',
    muted: '#64708A',
    purple: '#6246EA',
    violet: '#6D4AFF',
    cyan: '#0284C7',
    aqua: '#0D9488',
    blue: '#1D4ED8',
    orange: '#B45309',
    red: '#BE123C',
    green: '#15803D',
    yellow: '#B45309'
  },
  'high-contrast': {
    midnight: '#000000',
    panel: '#0D0D0D',
    border: '#A3A3A3',
    fg: '#FFFFFF',
    muted: '#BDBDBD',
    purple: '#D8B4FE',
    violet: '#E879F9',
    cyan: '#67E8F9',
    aqua: '#4ADE80',
    blue: '#60A5FA',
    orange: '#FACC15',
    red: '#FF5C77',
    green: '#4ADE80',
    yellow: '#FACC15'
  }
} as const;

export const VALID_CURSORS: CursorShape[] = ['bar', 'vintage', 'underscore', 'filledBox', 'emptyBox'];
export const VALID_DENSITIES: DisplayMode[] = ['standard', 'compact', 'focus', 'detailed'];

export function validThemeSettings(o: any): o is ThemeSettings {
  return (
    !!o &&
    (ALL_THEMES as readonly string[]).includes(o.theme) &&
    typeof o.font === 'string' &&
    o.font.length > 0 &&
    o.font.length < 90 &&
    Number.isInteger(o.fontSize) &&
    o.fontSize >= 8 &&
    o.fontSize <= 24 &&
    Number.isInteger(o.opacity) &&
    o.opacity >= 40 &&
    o.opacity <= 100 &&
    (o.animations === undefined || typeof o.animations === 'boolean') &&
    (o.cursorShape === undefined || VALID_CURSORS.includes(o.cursorShape)) &&
    (o.density === undefined || VALID_DENSITIES.includes(o.density))
  );
}

let active: ThemeSettings = { ...DEFAULT_THEME };

export function theme(): ThemeSettings {
  return { ...active };
}

export function activeTokens(): SemanticTokens {
  return getTokens(active.theme);
}

export function setTheme(next: ThemeSettings): void {
  if (!validThemeSettings(next)) throw new Error('Theme settings invalid');
  active = {
    ...DEFAULT_THEME,
    ...next,
    animations: next.animations !== false,
    cursorShape: next.cursorShape || 'bar',
    density: next.density || 'standard'
  };
}

export async function readTheme(): Promise<ThemeSettings> {
  try {
    const v = JSON.parse(await readFile('.private/theme.json', 'utf8'));
    return validThemeSettings(v)
      ? {
          ...DEFAULT_THEME,
          ...v,
          animations: v.animations !== false,
          cursorShape: v.cursorShape || 'bar',
          density: v.density || 'standard'
        }
      : { ...DEFAULT_THEME };
  } catch {
    return { ...DEFAULT_THEME };
  }
}

export async function loadTheme(): Promise<ThemeSettings> {
  const v = await readTheme();
  setTheme(v);
  return v;
}

export async function saveTheme(v: ThemeSettings): Promise<void> {
  setTheme(v);
  await mkdir('.private', { recursive: true });
  await writeFile('.private/theme.json', JSON.stringify(active, null, 2) + '\n', { mode: 0o600 });
}

export function windowsTerminalProfile(t: ThemeSettings) {
  const p = COLORS[t.theme] || COLORS['obsidian-night'];
  const meta = THEME_META[t.theme] || THEME_META['obsidian-night'];
  return {
    name: meta.windowsTerminalName,
    background: p.midnight,
    foreground: p.fg,
    cursorColor: p.cyan,
    black: p.midnight,
    red: p.red,
    green: p.green,
    yellow: p.yellow,
    blue: p.blue,
    purple: p.purple,
    cyan: p.cyan,
    white: p.fg,
    brightBlack: p.border,
    brightRed: p.red,
    brightGreen: p.green,
    brightYellow: p.yellow,
    brightBlue: p.blue,
    brightPurple: p.violet,
    brightCyan: p.aqua,
    brightWhite: meta.isLight ? '#0F131C' : '#ffffff'
  };
}
