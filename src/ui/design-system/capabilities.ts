/** Terminal capability detection, color downgrade (TrueColor -> 256 -> 16 -> none), and Unicode/ASCII icon sets. */
import process from 'node:process';
import { getTokens, type ThemeName } from './tokens.js';

export type ColorDepth = 'truecolor' | '256' | '16' | 'none';

export interface IconSet {
  success: string;
  failure: string;
  warning: string;
  active: string;
  pending: string;
  nav: string;
  info: string;
  processing: string;
  pointer: string;
  hRule: string;
  vRule: string;
  tl: string;
  tr: string;
  bl: string;
  br: string;
  tLeft: string;
  tRight: string;
  tTop: string;
  tBottom: string;
  cross: string;
  barFull: string;
  barEmpty: string;
  barCap: string;
  arrow: string;
  spark: readonly string[];
  spinner: readonly string[];
}

export const ICONS_UNICODE: IconSet = {
  success: '✓',
  failure: '×',
  warning: '!',
  active: '●',
  pending: '○',
  nav: '›',
  info: '◇',
  processing: '↻',
  pointer: '▸',
  hRule: '─',
  vRule: '│',
  tl: '╭',
  tr: '╮',
  bl: '╰',
  br: '╯',
  tLeft: '├',
  tRight: '┤',
  tTop: '┬',
  tBottom: '┴',
  cross: '┼',
  barFull: '█',
  barEmpty: '░',
  barCap: '╸',
  arrow: '━━▶',
  spark: ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'],
  spinner: ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏']
};

export const ICONS_ASCII: IconSet = {
  success: '[OK]',
  failure: '[X]',
  warning: '[!]',
  active: '*',
  pending: 'o',
  nav: '>',
  info: 'i',
  processing: '~',
  pointer: '>',
  hRule: '-',
  vRule: '|',
  tl: '+',
  tr: '+',
  bl: '+',
  br: '+',
  tLeft: '+',
  tRight: '+',
  tTop: '+',
  tBottom: '+',
  cross: '+',
  barFull: '#',
  barEmpty: '.',
  barCap: '=',
  arrow: '-->',
  spark: ['_', '.', '-', '=', '+', '*', '#', '@'],
  spinner: ['|', '/', '-', '\\']
};

export function detectColorDepth(): ColorDepth {
  if ('NO_COLOR' in process.env && process.env.NO_COLOR !== '') return 'none';
  if (process.env.FORCE_COLOR === '0') return 'none';

  const force = process.env.FORCE_COLOR;
  if (force && force !== '0') {
    if (force === '1') return 'truecolor'; // preserves FORCE_COLOR=1 TrueColor contract
    if (force === '2') return '256';
    if (force === '3') return 'truecolor';
    return 'truecolor';
  }

  if (!process.stdout.isTTY) return 'none';

  const colorterm = (process.env.COLORTERM || '').toLowerCase();
  const term = (process.env.TERM || '').toLowerCase();
  const termProgram = (process.env.TERM_PROGRAM || '').toLowerCase();

  if (
    colorterm.includes('truecolor') ||
    colorterm.includes('24bit') ||
    Boolean(process.env.WT_SESSION) ||
    termProgram === 'vscode' ||
    termProgram === 'wezterm' ||
    termProgram === 'iterm.app' ||
    termProgram === 'hyper' ||
    termProgram === 'warpterminal'
  ) {
    return 'truecolor';
  }

  // Modern Windows 10/11 PowerShell / ConHost supports VT TrueColor
  if (process.platform === 'win32') {
    return 'truecolor';
  }

  if (term.includes('256color')) return '256';
  if (term === 'dumb') return 'none';
  return '16';
}

export function supportsUnicode(): boolean {
  if (process.env.AUTOTASK_ASCII === '1' || process.env.AUTOTASK_UNICODE === '0') return false;
  if (process.env.AUTOTASK_UNICODE === '1') return true;
  if (process.platform === 'win32') {
    return true;
  }
  const lang = `${process.env.LC_ALL || ''}${process.env.LC_CTYPE || ''}${process.env.LANG || ''}`.toLowerCase();
  if (lang.includes('utf-8') || lang.includes('utf8')) return true;
  return (process.env.TERM || '').toLowerCase() !== 'dumb';
}

export function icons(): IconSet {
  return supportsUnicode() ? ICONS_UNICODE : ICONS_ASCII;
}

export function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return [187, 154, 247];
  const n = Number.parseInt(clean, 16);
  if (!Number.isFinite(n)) return [187, 154, 247];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Converts 24-bit RGB to closest xterm 256-color index */
export function rgbToAnsi256(r: number, g: number, b: number): number {
  if (r === g && g === b) {
    if (r < 8) return 16;
    if (r > 248) return 231;
    return Math.round(((r - 8) / 247) * 24) + 232;
  }
  const ri = Math.round((r / 255) * 5);
  const gi = Math.round((g / 255) * 5);
  const bi = Math.round((b / 255) * 5);
  return 16 + 36 * ri + 6 * gi + bi;
}

/** Converts 24-bit RGB to closest basic ANSI 16-color foreground code (30-37, 90-97) */
export function rgbToAnsi16(r: number, g: number, b: number, isBg = false): number {
  const bright = Math.max(r, g, b) > 150;
  const rBit = r > 110 ? 1 : 0;
  const gBit = g > 110 ? 2 : 0;
  const bBit = b > 110 ? 4 : 0;
  const idx = rBit | gBit | bBit;
  const base = isBg ? (bright ? 100 : 40) : (bright ? 90 : 30);
  return base + idx;
}

export function styleFg(text: string, hex: string, opts?: { bold?: boolean; dim?: boolean; italic?: boolean }): string {
  const depth = detectColorDepth();
  if (depth === 'none' || !text) return text;
  const [r, g, b] = parseHex(hex);
  const mods: string[] = [];
  if (opts?.bold) mods.push('1');
  if (opts?.dim) mods.push('2');
  if (opts?.italic) mods.push('3');
  const modStr = mods.length ? `${mods.join(';')};` : '';

  if (depth === 'truecolor') {
    return `\x1b[${modStr}38;2;${r};${g};${b}m${text}\x1b[0m`;
  }
  if (depth === '256') {
    return `\x1b[${modStr}38;5;${rgbToAnsi256(r, g, b)}m${text}\x1b[0m`;
  }
  return `\x1b[${modStr}${rgbToAnsi16(r, g, b, false)}m${text}\x1b[0m`;
}

export function styleBgFg(text: string, bgHex: string, fgHex: string, bold = false): string {
  const depth = detectColorDepth();
  if (depth === 'none' || !text) return text;
  const [br, bg, bb] = parseHex(bgHex);
  const [fr, fg, fb] = parseHex(fgHex);
  const bMod = bold ? '1;' : '';

  if (depth === 'truecolor') {
    return `\x1b[${bMod}48;2;${br};${bg};${bb}m\x1b[38;2;${fr};${fg};${fb}m${text}\x1b[0m`;
  }
  if (depth === '256') {
    return `\x1b[${bMod}48;5;${rgbToAnsi256(br, bg, bb)}m\x1b[38;5;${rgbToAnsi256(fr, fg, fb)}m${text}\x1b[0m`;
  }
  return `\x1b[${bMod}${rgbToAnsi16(br, bg, bb, true)};${rgbToAnsi16(fr, fg, fb, false)}m${text}\x1b[0m`;
}

export function isReducedMotion(themeAnimations?: boolean): boolean {
  if (themeAnimations === false) return true;
  if (process.env.REDUCED_MOTION === '1' || process.env.AUTOTASK_REDUCED_MOTION === '1') return true;
  return !process.stdout.isTTY || !process.stdin.isTTY;
}

export function isInteractiveTerminal(): boolean {
  return Boolean(process.stdin.isTTY && process.stdout.isTTY);
}

export function getThemeTokensSafe(themeName: ThemeName) {
  return getTokens(themeName);
}
