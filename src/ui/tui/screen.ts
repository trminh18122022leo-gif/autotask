/** Deterministic Full-Screen Virtual Framebuffer & Line-Diff Engine for AutoTask TUI.
 * Uses alternate screen buffer (\x1b[?1049h / \x1b[?1049l), exact surface background fills,
 * ANSI-safe display-width clipping, zero-flicker line diffing, and safe subprocess suspend/resume.
 */
import process from 'node:process';
import {
  detectColorDepth,
  parseHex,
  rgbToAnsi16,
  rgbToAnsi256
} from '../design-system/capabilities.js';
import { displayWidth, stripAnsi } from '../layout/responsive.js';

/** Produces an ANSI SGR background escape sequence for the active color depth. */
export function bgSeq(bgHex?: string): string {
  if (!bgHex) return '';
  const depth = detectColorDepth();
  if (depth === 'none') return '';
  const [r, g, b] = parseHex(bgHex);
  if (depth === 'truecolor') return `\x1b[48;2;${r};${g};${b}m`;
  if (depth === '256') return `\x1b[48;5;${rgbToAnsi256(r, g, b)}m`;
  return `\x1b[${rgbToAnsi16(r, g, b, true)}m`;
}

/** Produces an ANSI SGR foreground escape sequence for the active color depth. */
export function fgSeq(fgHex: string, opts?: { bold?: boolean; dim?: boolean }): string {
  const depth = detectColorDepth();
  if (depth === 'none') return '';
  const [r, g, b] = parseHex(fgHex);
  const mods: string[] = [];
  if (opts?.bold) mods.push('1');
  if (opts?.dim) mods.push('2');
  const modPrefix = mods.length ? `${mods.join(';')};` : '';
  if (depth === 'truecolor') return `\x1b[${modPrefix}38;2;${r};${g};${b}m`;
  if (depth === '256') return `\x1b[${modPrefix}38;5;${rgbToAnsi256(r, g, b)}m`;
  return `\x1b[${modPrefix}${rgbToAnsi16(r, g, b, false)}m`;
}

/** Styled inline text snippet without breaking surrounding background surface fills. */
export function span(
  text: string,
  fgHex: string,
  opts?: { bold?: boolean; dim?: boolean; bgHex?: string; restoreBgHex?: string }
): string {
  if (!text) return '';
  const depth = detectColorDepth();
  if (depth === 'none') return text;
  const start = `${opts?.bgHex ? bgSeq(opts.bgHex) : ''}${fgSeq(fgHex, opts)}`;
  const end = opts?.restoreBgHex ? `\x1b[0m${bgSeq(opts.restoreBgHex)}` : '\x1b[0m';
  return `${start}${text}${end}`;
}

/** ANSI-aware display-width truncation: never splits an escape sequence and never exceeds maxCols. */
export function clipAnsi(input: string, maxCols: number, ellipsis = '…'): string {
  if (maxCols <= 0) return '';
  if (displayWidth(input) <= maxCols) return input;

  const ellW = displayWidth(ellipsis);
  const limit = maxCols > ellW ? maxCols - ellW : maxCols;
  const sgrRe = /\x1b\[[0-9;]*m/g;
  let out = '';
  let used = 0;
  let pos = 0;
  let hasAnsi = false;

  while (pos < input.length) {
    sgrRe.lastIndex = pos;
    const match = sgrRe.exec(input);
    if (match && match.index === pos) {
      out += match[0];
      hasAnsi = true;
      pos += match[0].length;
      continue;
    }

    const cp = input.codePointAt(pos);
    if (cp === undefined) break;
    const ch = String.fromCodePoint(cp);
    const chW = displayWidth(ch);
    if (used + chW > limit) break;
    out += ch;
    used += chW;
    pos += ch.length;
  }

  if (maxCols > ellW) {
    out += ellipsis;
  }
  if (hasAnsi) {
    out += '\x1b[0m';
  }
  return out;
}

/**
 * Renders a single horizontal region slice of EXACT display width `targetCols`
 * with a continuous surface background fill (`bgHex`) across inner ANSI resets.
 */
export function surfaceSlice(content: string, targetCols: number, bgHex?: string): string {
  const safeCols = Math.max(0, targetCols);
  if (safeCols === 0) return '';
  const clipped = displayWidth(content) > safeCols ? clipAnsi(content, safeCols) : content;
  const visibleW = displayWidth(clipped);
  const pad = Math.max(0, safeCols - visibleW);

  const depth = detectColorDepth();
  if (depth === 'none' || !bgHex) {
    return clipped + ' '.repeat(pad);
  }

  const bg = bgSeq(bgHex);
  // Re-apply surface background immediately after any inner reset so no black gaps appear
  const continuous = clipped.replace(/\x1b\[0m/g, `\x1b[0m${bg}`);
  return `${bg}${continuous}${' '.repeat(pad)}\x1b[0m`;
}

/** Fits an array of content lines into an exact (width × height) rectangular region with surface fill. */
export function fitBox(
  lines: string[],
  width: number,
  height: number,
  bgHex?: string
): string[] {
  const out: string[] = [];
  for (let i = 0; i < height; i++) {
    out.push(surfaceSlice(lines[i] ?? '', width, bgHex));
  }
  return out;
}

/** Joins multiple rectangular columns side-by-side with optional thin vertical dividers. */
export function joinPanelsHorizontal(
  panels: Array<{ lines: string[]; width: number }>,
  height: number,
  dividerChar = '',
  dividerFgHex?: string,
  dividerBgHex?: string
): string[] {
  const div = dividerChar
    ? (dividerFgHex
        ? span(dividerChar, dividerFgHex, { bgHex: dividerBgHex })
        : dividerChar)
    : '';
  const out: string[] = [];
  for (let r = 0; r < height; r++) {
    let row = '';
    for (let p = 0; p < panels.length; p++) {
      if (p > 0 && div) row += div;
      row += panels[p].lines[r] ?? ' '.repeat(panels[p].width);
    }
    out.push(row);
  }
  return out;
}

/** Computes a vertical scrollbar column string array for scrollable center panes. */
export function buildScrollbar(
  totalItems: number,
  viewportHeight: number,
  scrollOffset: number,
  trackHex: string,
  thumbHex: string,
  bgHex?: string
): string[] {
  if (viewportHeight <= 0) return [];
  if (totalItems <= viewportHeight) {
    return Array.from({ length: viewportHeight }, () => surfaceSlice(' ', 1, bgHex));
  }
  const thumbSize = Math.max(1, Math.round((viewportHeight / totalItems) * viewportHeight));
  const maxScroll = Math.max(1, totalItems - viewportHeight);
  const ratio = Math.max(0, Math.min(1, scrollOffset / maxScroll));
  const thumbTop = Math.round(ratio * (viewportHeight - thumbSize));

  const out: string[] = [];
  for (let r = 0; r < viewportHeight; r++) {
    const isThumb = r >= thumbTop && r < thumbTop + thumbSize;
    const ch = isThumb ? '┃' : '│';
    const col = isThumb ? span(ch, thumbHex, { bgHex }) : span(ch, trackHex, { bgHex });
    out.push(col);
  }
  return out;
}

/** Live Terminal Alternate-Screen Diff Renderer with safe subprocess suspend/resume. */
export class TuiScreen {
  private active = false;
  private suspended = false;
  private prevFrame: string[] = [];
  private originalRaw = false;

  get isActive(): boolean {
    return this.active && !this.suspended;
  }

  getSize(): { cols: number; rows: number } {
    return {
      cols: Math.max(60, process.stdout.columns || 100),
      rows: Math.max(18, process.stdout.rows || 30)
    };
  }

  enter(): void {
    if (this.active || !process.stdout.isTTY || !process.stdin.isTTY) return;
    this.active = true;
    this.suspended = false;
    this.prevFrame = [];
    this.originalRaw = Boolean(process.stdin.isRaw);
    // Enter alternate screen buffer, hide cursor, clear screen
    process.stdout.write('\x1b[?1049h\x1b[?25l\x1b[2J\x1b[H');
  }

  leave(): void {
    if (!this.active) return;
    this.active = false;
    this.suspended = false;
    this.prevFrame = [];
    try {
      if (process.stdin.setRawMode) {
        process.stdin.setRawMode(this.originalRaw);
      }
    } catch {}
    try {
      if (process.stdout.isTTY) {
        process.stdout.write('\x1b[?25h\x1b[0m\x1b[?1049l');
      }
    } catch {}
  }

  /** Temporarily exits alt-screen and raw mode so interactive subprocesses / promptSecret own stdin/stdout cleanly. */
  suspend(): void {
    if (!this.active || this.suspended) return;
    this.suspended = true;
    this.prevFrame = [];
    try {
      if (process.stdin.setRawMode) {
        process.stdin.setRawMode(false);
      }
    } catch {}
    if (process.stdout.isTTY) {
      process.stdout.write('\x1b[?25h\x1b[0m\x1b[?1049l');
    }
  }

  /** Re-enters alt-screen and forces a full clean repaint after subprocess completes. */
  resume(): void {
    if (!this.active || !this.suspended) return;
    this.suspended = false;
    this.prevFrame = [];
    if (process.stdout.isTTY) {
      process.stdout.write('\x1b[?1049h\x1b[?25l\x1b[2J\x1b[H');
    }
    try {
      if (process.stdin.setRawMode) {
        process.stdin.setRawMode(true);
      }
    } catch {}
  }

  invalidate(): void {
    this.prevFrame = [];
  }

  /** Writes ONLY changed lines to stdout in a single buffered write for zero flicker. */
  flush(frame: string[], cursorPos?: { row: number; col: number }): void {
    if (!this.isActive) return;
    let buf = '';
    const forceAll = this.prevFrame.length !== frame.length;
    if (forceAll) {
      buf += '\x1b[?25l';
    }
    for (let i = 0; i < frame.length; i++) {
      if (forceAll || this.prevFrame[i] !== frame[i]) {
        buf += `\x1b[${i + 1};1H\x1b[2K${frame[i]}`;
      }
    }
    if (cursorPos) {
      buf += `\x1b[${cursorPos.row};${cursorPos.col}H\x1b[?25h`;
    } else {
      buf += '\x1b[?25l';
    }
    if (buf) {
      process.stdout.write(buf);
    }
    this.prevFrame = [...frame];
  }
}

export function stripFrameAnsi(frame: string[]): string[] {
  return frame.map(stripAnsi);
}
