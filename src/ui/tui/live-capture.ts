/** Presentation-Only Scoped Live Output Interceptor & Semantic Line Parser for Command Deck Multiview.
 * Captures console & stdout output while runAgentLoop / account.login execute inside the TUI,
 * without touching any backend module or altering execution semantics.
 */
import { format } from 'node:util';
import { stripAnsi } from '../layout/responsive.js';
import type { LiveLineKind, LiveStreamLine, TuiLiveRunState } from './types.js';

const MAX_LIVE_LINES = 400;

function stampNow(): string {
  return new Date().toLocaleTimeString('vi-VN', { hour12: false });
}

/**
 * Strips/normalizes font-dependent wide emojis & box-drawing artifacts into deterministic 1-cell terminal glyphs
 * so split-pane Multiview vertical dividers stay razor-straight across Windows Terminal / Cascadia / Consolas.
 */
export function sanitizeMultiviewText(text: string): string {
  return stripAnsi(text)
    .replace(/\u0000/g, '')
    .replace(/[\uFE0E\uFE0F\u200D]/g, '')
    .replace(/[✅✔]/g, '✓')
    .replace(/[❌✖]/g, '×')
    .replace(/⚠/g, '!')
    .replace(/🔄/g, '↻')
    .replace(/(?:━━▶|──▶|➜|➔|→)/g, '->')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/^[╭╰┌├└│─\s]+/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Classifies a single cleaned output line and extracts real observed execution metadata (zero fabrication). */
export function ingestLiveOutputLine(state: TuiLiveRunState, rawLine: string, timestamp = stampNow()): boolean {
  const cleaned = stripAnsi(rawLine)
    .replace(/\u0000/g, '')
    .replace(/\s+$/g, '');
  const trimmed = cleaned.trim();
  if (!trimmed) return false;

  // Ignore pure decorative separator lines from legacy banners
  if (/^[─━═╭╮╰╯┌┐└┘│\s]+$/.test(trimmed)) return false;

  // Detect live DOM progress bar updates (e.g. "> Điền DOM ████ 100%")
  const domMatch = trimmed.match(/Điền DOM.*?(\d{1,3})%/i);
  if (domMatch) {
    const pct = Math.max(0, Math.min(100, parseInt(domMatch[1], 10)));
    state.domProgressPct = pct;
    const prev = state.lines[state.lines.length - 1];
    const progressText = `Điền DOM · ${pct}%`;
    if (prev && prev.kind === 'progress') {
      prev.text = progressText;
      prev.timestamp = timestamp;
    } else {
      state.lines.push({ timestamp, kind: 'progress', text: progressText });
    }
    trimBuffer(state);
    return true;
  }

  let kind: LiveLineKind = 'info';

  if (/KEY FAILOVER/i.test(trimmed)) {
    kind = 'failover';
    state.failoverCount++;
    const slotM = trimmed.match(/(?:──▶|━━▶|->)\s*([^\s\[]+)(?:\s*\[([^\]]+)\])?/);
    if (slotM) {
      state.activeKeySlot = slotM[2] ? `${slotM[1]} [${slotM[2]}]` : slotM[1];
    }
    const reasonM = trimmed.match(/\(([^)]+)\)\s*$/);
    if (reasonM) state.lastFailoverReason = sanitizeMultiviewText(reasonM[1]).slice(0, 110);
  } else if (/KEY ROTATE/i.test(trimmed)) {
    kind = 'rotate';
    state.rotateCount++;
    const slotM = trimmed.match(/(?:──▶|->|━━▶)\s*([^\s\[]+)(?:\s*\[([^\]]+)\])?/);
    if (slotM) {
      state.activeKeySlot = slotM[2] ? `${slotM[1]} [${slotM[2]}]` : slotM[1];
    }
  } else if (/Bước\s+\d+/i.test(trimmed)) {
    kind = 'step';
    state.currentStep = sanitizeMultiviewText(trimmed).slice(0, 80);
  } else if (/AI Model\s*:/i.test(trimmed)) {
    kind = 'model';
    const modM = trimmed.match(/AI Model\s*:\s*([^\s\[]+)/i);
    if (modM) state.activeModel = modM[1];
  } else if (/Hành động\s*:/i.test(trimmed)) {
    kind = 'action';
  } else if (/Quan sát/i.test(trimmed)) {
    kind = 'observation';
  } else if (/Suy nghĩ\s*:|Kế hoạch\s*:/i.test(trimmed)) {
    kind = 'thought';
  } else if (/Python Math Verifier|phản biện vòng 2/i.test(trimmed)) {
    kind = 'math';
  } else if (/\[Run Log\]/i.test(trimmed)) {
    kind = 'result';
    const pathM = trimmed.match(/tại:\s*(.+)$/i);
    if (pathM) state.runLogPath = pathM[1].trim();
  } else if (/\[Playbook Memory\]|KẾT QUẢ AGENT|DONE|thành công/i.test(trimmed)) {
    kind = 'result';
  } else if (/✖|❌|ERROR|FAILED|Lỗi\b/i.test(trimmed)) {
    kind = 'error';
  }

  // Normalize to deterministic 1-cell terminal text so split-pane columns stay perfectly aligned
  const display = sanitizeMultiviewText(trimmed);
  if (!display) return false;

  const entry: LiveStreamLine = { timestamp, kind, text: display };
  const last = state.lines[state.lines.length - 1];
  // Deduplicate immediate identical progress/status lines
  if (last && last.text === entry.text && last.kind === entry.kind) {
    last.timestamp = timestamp;
    return false;
  }

  state.lines.push(entry);
  trimBuffer(state);
  return true;
}

function trimBuffer(state: TuiLiveRunState): void {
  if (state.lines.length > MAX_LIVE_LINES) {
    state.lines.splice(0, state.lines.length - MAX_LIVE_LINES);
  }
}

/** Temporarily routes console & stdout/stderr text writes into TuiLiveRunState while leaving TuiScreen's raw stdout untouched. */
export class LiveOutputInterceptor {
  private active = false;
  private pendingBuf = '';
  private origLog?: typeof console.log;
  private origInfo?: typeof console.info;
  private origWarn?: typeof console.warn;
  private origError?: typeof console.error;
  private origStdoutWrite?: typeof process.stdout.write;
  private origStderrWrite?: typeof process.stderr.write;

  constructor(
    private readonly target: TuiLiveRunState,
    private readonly onUpdate: () => void
  ) {}

  start(): void {
    if (this.active) return;
    this.active = true;
    this.pendingBuf = '';

    this.origLog = console.log;
    this.origInfo = console.info;
    this.origWarn = console.warn;
    this.origError = console.error;
    this.origStdoutWrite = process.stdout.write;
    this.origStderrWrite = process.stderr.write;

    const pushChunk = (raw: string) => {
      if (!raw) return;
      // Split carriage returns (\r) and newlines (\n) cleanly
      const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
      this.pendingBuf += normalized;
      const parts = this.pendingBuf.split('\n');
      this.pendingBuf = parts.pop() ?? '';
      let changed = false;
      for (const p of parts) {
        if (ingestLiveOutputLine(this.target, p)) changed = true;
      }
      if (changed) this.onUpdate();
    };

    const wrapConsole = (...args: unknown[]) => {
      pushChunk(format(...args) + '\n');
    };

    console.log = wrapConsole;
    console.info = wrapConsole;
    console.warn = wrapConsole;
    console.error = wrapConsole;

    process.stdout.write = ((chunk: unknown, encoding?: unknown, cb?: unknown) => {
      const str = typeof chunk === 'string'
        ? chunk
        : Buffer.isBuffer(chunk)
          ? chunk.toString(typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8')
          : String(chunk ?? '');
      pushChunk(str);
      if (typeof encoding === 'function') (encoding as () => void)();
      else if (typeof cb === 'function') (cb as () => void)();
      return true;
    }) as typeof process.stdout.write;

    process.stderr.write = ((chunk: unknown, encoding?: unknown, cb?: unknown) => {
      const str = typeof chunk === 'string'
        ? chunk
        : Buffer.isBuffer(chunk)
          ? chunk.toString(typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8')
          : String(chunk ?? '');
      pushChunk(str);
      if (typeof encoding === 'function') (encoding as () => void)();
      else if (typeof cb === 'function') (cb as () => void)();
      return true;
    }) as typeof process.stderr.write;
  }

  stop(): void {
    if (!this.active) return;
    this.active = false;
    if (this.pendingBuf.trim()) {
      ingestLiveOutputLine(this.target, this.pendingBuf);
      this.pendingBuf = '';
    }
    if (this.origLog) console.log = this.origLog;
    if (this.origInfo) console.info = this.origInfo;
    if (this.origWarn) console.warn = this.origWarn;
    if (this.origError) console.error = this.origError;
    if (this.origStdoutWrite) process.stdout.write = this.origStdoutWrite;
    if (this.origStderrWrite) process.stderr.write = this.origStderrWrite;
  }
}
