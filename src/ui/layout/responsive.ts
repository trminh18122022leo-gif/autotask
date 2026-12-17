/** Responsive terminal layout engine: breakpoints (compact/standard/wide/ultrawide), width & text wrapping. */
import process from 'node:process';
import { stripVTControlCharacters } from 'node:util';

export type LayoutBreakpoint = 'compact' | 'standard' | 'wide' | 'ultrawide';
export type DisplayMode = 'standard' | 'compact' | 'focus' | 'detailed';

export interface ViewportMetrics {
  columns: number;
  rows: number;
  breakpoint: LayoutBreakpoint;
  isShort: boolean;
  contentWidth: number;
}

export function getViewport(overrideCols?: number, overrideRows?: number): ViewportMetrics {
  const columns = Math.max(40, overrideCols ?? process.stdout.columns ?? 96);
  const rows = Math.max(12, overrideRows ?? process.stdout.rows ?? 28);
  const breakpoint: LayoutBreakpoint =
    columns >= 160 ? 'ultrawide' :
    columns >= 120 ? 'wide' :
    columns >= 80 ? 'standard' :
    'compact';
  const isShort = rows < 20;
  // Cap ultrawide comfortably so lines remain scannable without extreme horizontal stretch
  const contentWidth =
    breakpoint === 'ultrawide' ? Math.min(144, columns - 4) :
    breakpoint === 'wide' ? Math.min(132, columns - 2) :
    breakpoint === 'standard' ? Math.max(60, Math.min(114, columns - 2)) :
    Math.max(44, columns - 2);
  return { columns, rows, breakpoint, isShort, contentWidth };
}

export function stripAnsi(text: string): string {
  return stripVTControlCharacters(text);
}

const WIDTH_CACHE_MAX = 4096;
const widthCache = new Map<string, number>();

/** Fast check for printable ASCII without ANSI escapes. */
function isPlainPrintableAscii(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x20 || c > 0x7e) return false;
  }
  return true;
}

/** Terminal cell display width supporting ANSI escapes, Vietnamese combining marks, CJK wide chars, and emoji.
 * Memoized with a bounded 4096-entry cache + O(1) printable-ASCII fast path for fluid TUI rendering.
 */
export function displayWidth(text: string): number {
  if (!text) return 0;
  if (isPlainPrintableAscii(text)) return text.length;
  const cached = widthCache.get(text);
  if (cached !== undefined) return cached;

  const clean = stripAnsi(text);
  let w = 0;
  for (const ch of clean) {
    const code = ch.codePointAt(0) || 0;
    // Combining marks & zero-width joiners / variation selectors
    if (
      (code >= 0x0300 && code <= 0x036f) ||
      (code >= 0x1ab0 && code <= 0x1aff) ||
      (code >= 0x1dc0 && code <= 0x1dff) ||
      (code >= 0x20d0 && code <= 0x20ff) ||
      (code >= 0xfe00 && code <= 0xfe0f) ||
      code === 0x200d
    ) {
      continue;
    }
    if (
      (code >= 0x1100 && code <= 0x115f) ||
      (code >= 0x231a && code <= 0x231b) ||
      (code >= 0x23e9 && code <= 0x23f3) ||
      (code >= 0x23f8 && code <= 0x23fa) ||
      code === 0x26a1 ||
      code === 0x2705 ||
      code === 0x274c ||
      code === 0x2b50 ||
      (code >= 0x2e80 && code <= 0xa4cf && code !== 0x303f) ||
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xfe10 && code <= 0xfe19) ||
      (code >= 0xfe30 && code <= 0xfe6f) ||
      (code >= 0xff00 && code <= 0xff60) ||
      (code >= 0xffe0 && code <= 0xffe6) ||
      (code >= 0x1f300 && code <= 0x1f6ff) ||
      (code >= 0x1f900 && code <= 0x1f9ff) ||
      (code >= 0x1fa70 && code <= 0x1faff)
    ) {
      w += 2;
    } else {
      w += 1;
    }
  }
  if (widthCache.size >= WIDTH_CACHE_MAX) {
    // Evict oldest quarter to stay bounded with minimal churn
    let drop = Math.floor(WIDTH_CACHE_MAX / 4);
    for (const k of widthCache.keys()) {
      widthCache.delete(k);
      if (--drop <= 0) break;
    }
  }
  widthCache.set(text, w);
  return w;
}

export function clearDisplayWidthCache(): void {
  widthCache.clear();
}

export function clipText(text: string, maxCols: number, ellipsis = '…'): string {
  if (maxCols <= 0) return '';
  if (displayWidth(text) <= maxCols) return text;
  const plain = stripAnsi(text);
  const chars = Array.from(plain);
  const ellW = displayWidth(ellipsis);
  if (maxCols <= ellW) return chars.slice(0, maxCols).join('');
  let cur = '';
  for (const ch of chars) {
    if (displayWidth(cur + ch) + ellW > maxCols) break;
    cur += ch;
  }
  return cur + ellipsis;
}

export function padEndDisplay(text: string, targetCols: number): string {
  const w = displayWidth(text);
  if (w >= targetCols) return text;
  return text + ' '.repeat(targetCols - w);
}

export function padStartDisplay(text: string, targetCols: number): string {
  const w = displayWidth(text);
  if (w >= targetCols) return text;
  return ' '.repeat(targetCols - w) + text;
}

/** Word-wraps plain or styled text to fit within `maxCols` display cells. */
export function wrapText(text: string, maxCols: number): string[] {
  const safeCols = Math.max(12, maxCols);
  const clean = stripAnsi(text).replace(/\r\n/g, '\n');
  const paragraphs = clean.split('\n');
  const out: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      out.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      if (!current) {
        if (displayWidth(word) <= safeCols) {
          current = word;
        } else {
          // Hard split long token (e.g. URL)
          let chunk = '';
          for (const ch of Array.from(word)) {
            if (displayWidth(chunk + ch) > safeCols) {
              out.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        }
      } else if (displayWidth(current) + 1 + displayWidth(word) <= safeCols) {
        current += ' ' + word;
      } else {
        out.push(current);
        current = displayWidth(word) <= safeCols ? word : clipText(word, safeCols);
      }
    }
    if (current) out.push(current);
  }
  return out.length ? out : [''];
}

/** Places two rendered blocks side-by-side when viewport is wide/ultrawide; stacks vertically otherwise. */
export function joinColumns(
  leftLines: string[],
  rightLines: string[],
  leftWidth: number,
  gap = 2
): string[] {
  const maxLines = Math.max(leftLines.length, rightLines.length);
  const spacer = ' '.repeat(Math.max(1, gap));
  const merged: string[] = [];
  for (let i = 0; i < maxLines; i++) {
    const l = leftLines[i] ?? '';
    const r = rightLines[i] ?? '';
    merged.push(padEndDisplay(l, leftWidth) + spacer + r);
  }
  return merged;
}
