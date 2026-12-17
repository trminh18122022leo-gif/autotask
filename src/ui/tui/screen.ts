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

/** Raw un-intercepted stdout writer so TuiScreen always paints cleanly even while live run capture intercepts stdout. */
const RAW_STDOUT_WRITE: (chunk: string) => boolean = process.stdout.write.bind(process.stdout);

export function writeRawStdout(chunk: string): void {
  RAW_STDOUT_WRITE(chunk);
}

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

export interface TuiRenderMetrics {
  totalFlushes: number;
  coalescedFrames: number;
  lastChangedLines: number;
  totalSkippedLines: number;
  lastFlushBytes: number;
  lastRenderMs: number;
}

/** Bounded dirty-region panel memoizer: avoids recomputing unchanged Sidebar/Inspector panels on rapid input. */
export class PanelMemoCache {
  private cache = new Map<string, { fingerprint: string; lines: string[] }>();

  getOrCompute(slot: string, fingerprint: string, compute: () => string[]): string[] {
    const hit = this.cache.get(slot);
    if (hit && hit.fingerprint === fingerprint) {
      return hit.lines;
    }
    const lines = compute();
    this.cache.set(slot, { fingerprint, lines });
    return lines;
  }

  clear(): void {
    this.cache.clear();
  }
}

/** Computes line-diff ANSI payload without side effects (testable & verifiable for zero-flicker metrics). */
export function computeDiffPayload(
  prevFrame: string[],
  nextFrame: string[],
  prevCursor?: { row: number; col: number },
  nextCursor?: { row: number; col: number },
  useSyncUpdate = true
): { payload: string; changedLines: number; skippedLines: number } {
  const forceAll = prevFrame.length !== nextFrame.length;
  let body = '';
  let changedLines = 0;
  let skippedLines = 0;

  for (let i = 0; i < nextFrame.length; i++) {
    if (forceAll || prevFrame[i] !== nextFrame[i]) {
      body += `\x1b[${i + 1};1H\x1b[2K${nextFrame[i]}`;
      changedLines++;
    } else {
      skippedLines++;
    }
  }

  const cursorSame =
    (prevCursor === undefined && nextCursor === undefined) ||
    (prevCursor !== undefined && nextCursor !== undefined && prevCursor.row === nextCursor.row && prevCursor.col === nextCursor.col);

  if (changedLines === 0 && cursorSame) {
    return { payload: '', changedLines: 0, skippedLines };
  }

  let cursorSeq = '';
  if (nextCursor) {
    cursorSeq = `\x1b[${nextCursor.row};${nextCursor.col}H\x1b[?25h`;
  } else if (forceAll || prevCursor !== undefined || changedLines > 0) {
    cursorSeq = '\x1b[?25l';
  }

  const syncStart = useSyncUpdate ? '\x1b[?2026h' : '';
  const syncEnd = useSyncUpdate ? '\x1b[?2026l' : '';
  const hideFirst = forceAll ? '\x1b[?25l' : '';
  const payload = `${syncStart}${hideFirst}${body}${cursorSeq}${syncEnd}`;
  return { payload, changedLines, skippedLines };
}

/** Live Terminal Alternate-Screen Diff Renderer with synchronized output, frame coalescing & safe suspend/resume. */
export class TuiScreen {
  private active = false;
  private suspended = false;
  private prevFrame: string[] = [];
  private prevCursor: { row: number; col: number } | undefined;
  private originalRaw = false;
  private pendingCoalesce: ReturnType<typeof setImmediate> | null = null;
  private metrics: TuiRenderMetrics = {
    totalFlushes: 0,
    coalescedFrames: 0,
    lastChangedLines: 0,
    totalSkippedLines: 0,
    lastFlushBytes: 0,
    lastRenderMs: 0
  };

  get isActive(): boolean {
    return this.active && !this.suspended;
  }

  getMetrics(): TuiRenderMetrics {
    return { ...this.metrics };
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
    this.prevCursor = undefined;
    this.originalRaw = Boolean(process.stdin.isRaw);
    // Enter alternate screen buffer, hide cursor, clear screen once on entry
    RAW_STDOUT_WRITE('\x1b[?1049h\x1b[?25l\x1b[2J\x1b[H');
  }

  leave(): void {
    if (this.pendingCoalesce) {
      clearImmediate(this.pendingCoalesce);
      this.pendingCoalesce = null;
    }
    if (!this.active) return;
    this.active = false;
    this.suspended = false;
    this.prevFrame = [];
    this.prevCursor = undefined;
    try {
      if (process.stdin.setRawMode) {
        process.stdin.setRawMode(this.originalRaw);
      }
    } catch {}
    try {
      if (process.stdout.isTTY) {
        RAW_STDOUT_WRITE('\x1b[?2026l\x1b[?25h\x1b[0m\x1b[?1049l');
      }
    } catch {}
  }

  /** Temporarily exits alt-screen and raw mode so interactive subprocesses / promptSecret own stdin/stdout cleanly. */
  suspend(): void {
    if (this.pendingCoalesce) {
      clearImmediate(this.pendingCoalesce);
      this.pendingCoalesce = null;
    }
    if (!this.active || this.suspended) return;
    this.suspended = true;
    this.prevFrame = [];
    this.prevCursor = undefined;
    try {
      if (process.stdin.setRawMode) {
        process.stdin.setRawMode(false);
      }
    } catch {}
    if (process.stdout.isTTY) {
      RAW_STDOUT_WRITE('\x1b[?2026l\x1b[?25h\x1b[0m\x1b[?1049l');
    }
  }

  /** Re-enters alt-screen and forces a full clean repaint after subprocess completes. */
  resume(): void {
    if (!this.active || !this.suspended) return;
    this.suspended = false;
    this.prevFrame = [];
    this.prevCursor = undefined;
    if (process.stdout.isTTY) {
      RAW_STDOUT_WRITE('\x1b[?1049h\x1b[?25l\x1b[2J\x1b[H');
    }
    try {
      if (process.stdin.setRawMode) {
        process.stdin.setRawMode(true);
      }
    } catch {}
  }

  invalidate(): void {
    this.prevFrame = [];
    this.prevCursor = undefined;
  }

  /** Coalesces rapid state mutations within the same event-loop turn into a single batched flush. */
  schedule(renderFn: () => void): void {
    if (!this.isActive) return;
    if (this.pendingCoalesce) {
      this.metrics.coalescedFrames++;
      return;
    }
    this.pendingCoalesce = setImmediate(() => {
      this.pendingCoalesce = null;
      if (this.isActive) renderFn();
    });
  }

  /** Writes ONLY changed lines to stdout in a single synchronized buffered write for zero flicker. */
  flush(frame: string[], cursorPos?: { row: number; col: number }, renderMs = 0): void {
    if (!this.isActive) return;
    const useSync = detectColorDepth() !== 'none';
    const { payload, changedLines, skippedLines } = computeDiffPayload(
      this.prevFrame,
      frame,
      this.prevCursor,
      cursorPos,
      useSync
    );

    this.metrics.totalSkippedLines += skippedLines;
    this.metrics.lastChangedLines = changedLines;
    this.metrics.lastRenderMs = renderMs;

    if (payload) {
      RAW_STDOUT_WRITE(payload);
      this.metrics.totalFlushes++;
      this.metrics.lastFlushBytes = Buffer.byteLength(payload, 'utf8');
    } else {
      this.metrics.lastFlushBytes = 0;
    }
    this.prevFrame = [...frame];
    this.prevCursor = cursorPos ? { ...cursorPos } : undefined;
  }
}

export function stripFrameAnsi(frame: string[]): string[] {
  return frame.map(stripAnsi);
}
