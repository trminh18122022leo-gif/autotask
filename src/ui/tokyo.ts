/** AutoTask Command Deck Terminal Renderer — Obsidian Night Design System (zero external dependencies).
 * Backward-compatible facade preserving all exported helper contracts while eliminating legacy pixel/retro aesthetics.
 */
import process from 'node:process';
import {
  COLORS,
  THEME_META,
  activeTokens,
  theme,
  type ThemeName
} from './themes.js';
import {
  detectColorDepth,
  icons,
  isReducedMotion,
  parseHex,
  styleBgFg,
  styleFg
} from './design-system/capabilities.js';
import {
  clipText,
  displayWidth,
  getViewport,
  stripAnsi
} from './layout/responsive.js';
import {
  renderAppHeaderLines,
  renderCardLines,
  renderDataTableLines,
  renderErrorPanelLines,
  renderQuotaBar,
  renderSectionHeaderLines,
  renderStatusIndicator
} from './components/primitives.js';

export type Tone = keyof typeof COLORS['tokyo-night'];
export const palette = COLORS['tokyo-night'];

export function colorEnabled(): boolean {
  return detectColorDepth() !== 'none';
}

export function isAnimationsEnabled(): boolean {
  return Boolean(!isReducedMotion(theme().animations) && colorEnabled());
}

export function paint(s: unknown, tone: Tone, bold = false): string {
  const text = String(s);
  if (!colorEnabled()) return text;
  const currentTheme = theme().theme;
  const themePalette = COLORS[currentTheme] || COLORS['obsidian-night'];
  const hex = themePalette[tone] || themePalette.fg;
  return styleFg(text, hex, { bold });
}

export function paintBg(s: unknown, bgHex: string, fgHex = '#E2E8F7', bold = false): string {
  const text = String(s);
  if (!colorEnabled()) return text;
  return styleBgFg(text, bgHex, fgHex, bold);
}

export const width = () => getViewport().contentWidth;
export const plain = (x: string) => stripAnsi(x);

/** Calculates visible character width handling Unicode, combining marks, Vietnamese, CJK, and emoji cleanly. */
export function stringWidth(text: string): number {
  return displayWidth(text);
}

export function clip(text: string, size: number): string {
  return clipText(text, size);
}

const fill = (s: string, n: number) => s.repeat(Math.max(0, n));

export function gradientStopsForTheme(variant: 'primary' | 'success' | 'warn' | 'danger' = 'primary'): string[] {
  const tok = activeTokens();
  if (variant === 'success') return [tok.statusSuccess, tok.accentSecondary, tok.statusInfo];
  if (variant === 'warn') return [tok.statusWarning, tok.accentPrimary, tok.statusError];
  if (variant === 'danger') return [tok.statusError, tok.statusWarning];
  return [tok.accentPrimary, tok.accentSecondary, tok.statusInfo];
}

/** Smooth horizontal accent gradient (24-bit TrueColor when available; clean downgrade on 256/16/NO_COLOR). */
export function gradientText(text: unknown, hexStops?: string[], bold = false, phaseShift = 0): string {
  const raw = String(text ?? '');
  if (!raw || !colorEnabled()) return raw;

  const depth = detectColorDepth();
  const stopList = hexStops && hexStops.length >= 2 ? hexStops : gradientStopsForTheme('primary');
  if (depth !== 'truecolor') {
    return styleFg(raw, stopList[0], { bold });
  }

  const stops = stopList.map(parseHex);
  const chars = [...raw];
  const nonSpaceIndices: number[] = [];
  for (let i = 0; i < chars.length; i++) {
    if (chars[i] !== ' ' && chars[i] !== '\n' && chars[i] !== '\r') {
      nonSpaceIndices.push(i);
    }
  }
  if (nonSpaceIndices.length === 0) return raw;

  const prefix = bold ? '\x1b[1m' : '';
  const total = Math.max(1, nonSpaceIndices.length - 1);
  let visibleIdx = 0;
  let out = '';

  for (const ch of chars) {
    if (ch === ' ' || ch === '\n' || ch === '\r') {
      out += ch;
      continue;
    }
    const baseT = nonSpaceIndices.length === 1 ? 0 : visibleIdx / total;
    visibleIdx++;
    const shifted = phaseShift !== 0 ? ((baseT + phaseShift) % 1 + 1) % 1 : baseT;
    const t = phaseShift !== 0 ? (shifted <= 0.5 ? shifted * 2 : (1 - shifted) * 2) : shifted;
    const scaled = t * (stops.length - 1);
    const seg = Math.min(stops.length - 2, Math.floor(scaled));
    const localT = scaled - seg;
    const [r1, g1, b1] = stops[seg];
    const [r2, g2, b2] = stops[seg + 1];
    const r = Math.round(r1 + (r2 - r1) * localT);
    const g = Math.round(g1 + (g2 - g1) * localT);
    const b = Math.round(b1 + (b2 - b1) * localT);
    out += `${prefix}\x1b[38;2;${r};${g};${b}m${ch}\x1b[0m`;
  }
  return out;
}

export function rule(label = ''): string {
  const available = width();
  const ic = icons();
  const tok = activeTokens();
  const left = label ? `${ic.hRule}${ic.hRule} ${label} ` : '';
  const leftLen = stringWidth(left);
  const line = left + fill(ic.hRule, Math.max(0, available - leftLen));
  return colorEnabled() ? styleFg(line, tok.borderSubtle) : line;
}

/** Highlighted semantic badge tag for terminal HUD metrics and status flags. */
export function badge(label: string, tone: Tone | 'cyber' = 'purple'): string {
  if (!colorEnabled()) return `[${label}]`;
  const tok = activeTokens();
  const map: Record<string, [string, string]> = {
    purple: [tok.badgeAccentBg, tok.accentPrimary],
    violet: [tok.badgeAccentBg, tok.borderFocused],
    cyan: [tok.badgeInfoBg, tok.accentSecondary],
    aqua: [tok.badgeInfoBg, tok.accentSecondary],
    green: [tok.badgeSuccessBg, tok.statusSuccess],
    yellow: [tok.badgeWarningBg, tok.statusWarning],
    orange: [tok.badgeWarningBg, tok.statusWarning],
    red: [tok.badgeErrorBg, tok.statusError],
    blue: [tok.badgeInfoBg, tok.statusInfo],
    muted: [tok.badgeNeutralBg, tok.textMuted],
    fg: [tok.badgeNeutralBg, tok.textHigh],
    cyber: [tok.badgeInfoBg, tok.accentSecondary]
  };
  const [bgHex, fgHex] = map[tone] || map.purple;
  return styleBgFg(` ${label} `, bgHex, fgHex, true);
}

/** Renders crisp color palette swatches for Appearance Studio & theme switching feedback. */
export function renderThemeSwatches(themeName: ThemeName = theme().theme): string {
  const c = COLORS[themeName] || COLORS['obsidian-night'];
  if (!colorEnabled()) {
    return `[${c.midnight}|${c.purple}|${c.cyan}|${c.green}]`;
  }
  const tones = [c.midnight, c.panel, c.purple, c.cyan, c.green, c.yellow, c.red];
  const block = icons().barFull.repeat(2);
  return tones.map(hex => styleFg(block, hex)).join(' ');
}

/** Visual utilization meter bar with semantic threshold colors; handles missing/0 max safely. */
export function renderMeterBar(used: number, max: number, length = 14): string {
  if (!Number.isFinite(max) || max <= 0) {
    return renderQuotaBar({ used, limit: undefined, width: length });
  }
  return renderQuotaBar({ used, limit: max, width: length });
}

/** Unicode/ASCII telemetry sparkline for latency / RPM series. */
export function renderSparkline(values: number[]): string {
  const ic = icons();
  if (!values || values.length === 0) return paint(ic.hRule.repeat(3), 'muted');
  const blocks = ic.spark;
  const clean = values.map(v => (Number.isFinite(v) && v >= 0 ? v : 0));
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const chars = clean
    .map(v => {
      if (max === min) return max === 0 ? blocks[0] : blocks[Math.min(3, blocks.length - 1)];
      const norm = (v - min) / (max - min);
      const idx = Math.min(blocks.length - 1, Math.max(0, Math.round(norm * (blocks.length - 1))));
      return blocks[idx];
    })
    .join('');
  return colorEnabled() ? styleFg(chars, activeTokens().accentSecondary) : chars;
}

/** Framed Command Deck panel box with clean restrained borders. */
export function renderPanelBox(
  title: string,
  lines: string[],
  tone: Tone = 'purple',
  rightTag?: string
): void {
  const cardTone =
    tone === 'red' ? 'error' :
    tone === 'yellow' || tone === 'orange' ? 'warning' :
    tone === 'green' ? 'success' :
    tone === 'purple' || tone === 'cyan' ? 'accent' :
    'default';
  const rendered = renderCardLines({
    title,
    lines,
    width: width(),
    rightTag,
    tone: cardTone
  });
  for (const l of rendered) console.log(l);
}

/** Clean surface-framed banner box (replaces heavy neon double-line chrome). */
export function renderNeonBannerBox(
  badgeLabel: string,
  titleText: string,
  rows: string[],
  _borderStops?: string[],
  titleTone: Tone = 'cyan'
): void {
  const w = Math.max(56, Math.min(112, width()));
  const titleWithBadge = `${badge(badgeLabel, titleTone)} ${paint(titleText, titleTone, true)}`;
  const card = renderCardLines({
    title: 'AUTOTASK COMMAND DECK',
    lines: [titleWithBadge, ...rows],
    width: w,
    tone: titleTone === 'red' ? 'error' : titleTone === 'green' ? 'success' : 'accent'
  });
  console.log('');
  for (const l of card) console.log(l);
  console.log('');
}

/** Compact modern Command Deck header (no legacy ASCII/retro banner). */
export function header(sectionTitle = 'COMMAND DECK'): void {
  console.log('');
  const lines = renderAppHeaderLines({
    screenTitle: sectionTitle
  });
  for (const l of lines) console.log(l);
}

/** Render navigation breadcrumbs e.g. Command Deck › Model Center › My Models */
export function renderBreadcrumb(crumbs: string[]): void {
  const ic = icons();
  const tok = activeTokens();
  const formatted = crumbs
    .map((c, i) => (i === crumbs.length - 1 ? styleFg(c, tok.textHigh, { bold: true }) : styleFg(c, tok.textMuted)))
    .join(styleFg(` ${ic.nav} `, tok.borderFocused));
  console.log(`  ${formatted}`);
}

/** Status bar showing system state cleanly aligned across terminal width. */
export function renderStatusBar(left: string, right: string): void {
  const w = Math.max(36, width() - 2);
  const leftLen = stringWidth(left);
  const rightLen = stringWidth(right);
  const space = Math.max(2, w - leftLen - rightLen);
  const tok = activeTokens();
  console.log(`  ${styleFg(left, tok.textSecondary)}${fill(' ', space)}${styleFg(right, tok.textMuted)}`);
}

export function section(label: string): void {
  console.log('');
  for (const l of renderSectionHeaderLines(label)) {
    console.log(l);
  }
}

export function hint(text: string): void {
  const ic = icons();
  console.log(styleFg(`  ${ic.info}  ${text}`, activeTokens().textMuted));
}

export function info(text: string): void {
  const ic = icons();
  const tok = activeTokens();
  console.log(`  ${styleFg(ic.info, tok.statusInfo)} ${styleFg(text, tok.textPrimary)}`);
}

export function success(text: string): void {
  const ic = icons();
  const tok = activeTokens();
  console.log(`  ${styleFg(ic.success, tok.statusSuccess, { bold: true })} ${styleFg(text, tok.textPrimary)}`);
}

export function warn(text: string): void {
  const ic = icons();
  const tok = activeTokens();
  console.log(`  ${styleFg(ic.warning, tok.statusWarning, { bold: true })} ${styleFg(text, tok.textPrimary)}`);
}

export function fail(text: string): void {
  const ic = icons();
  const tok = activeTokens();
  console.log(`  ${styleFg(ic.failure, tok.statusError, { bold: true })} ${styleFg(text, tok.textPrimary)}`);
}

export function toast(type: 'info' | 'success' | 'warn' | 'error', message: string): void {
  const statusMap = { info: 'info', success: 'success', warn: 'warning', error: 'error' } as const;
  const toneMap = { info: 'default', success: 'success', warn: 'warning', error: 'error' } as const;
  const label = renderStatusIndicator(statusMap[type], type.toUpperCase(), false);
  const labelW = stringWidth(label);
  const boxW = Math.min(width(), Math.max(48, stringWidth(message) + labelW + 8));
  const lines = renderCardLines({
    title: type.toUpperCase(),
    lines: [`${label}  ${styleFg(clip(message, Math.max(18, boxW - labelW - 6)), activeTokens().textHigh)}`],
    width: boxW,
    tone: toneMap[type]
  });
  for (const l of lines) console.log(l);
}

export function renderErrorCard(title: string, message: string, suggestion?: string): void {
  console.log('');
  for (const l of renderErrorPanelLines(title, message, suggestion)) {
    console.log(l);
  }
}

export function step(label: string, current: number, total: number): void {
  renderProgressBar(label, current, total);
}

export function renderProgressBar(label: string, current: number, total: number, suffix = ''): void {
  const tok = activeTokens();
  const ic = icons();
  const percent = total > 0 ? Math.min(1, Math.max(0, current / total)) : 0;
  const barLen = Math.min(24, Math.max(12, Math.floor(width() / 4)));
  const done = Math.round(barLen * percent);
  const pctStr = `${Math.round(percent * 100)}%`.padStart(4);
  const extra = suffix ? `  ${suffix}` : '';
  const fillColor = percent >= 1 ? tok.statusSuccess : tok.accentPrimary;
  const doneBar = done > 0 ? styleFg(ic.barFull.repeat(done), fillColor) : '';
  const remBar = styleFg(ic.barEmpty.repeat(Math.max(0, barLen - done)), tok.borderStandard);
  console.log(
    `  ${styleFg(ic.nav, tok.accentPrimary)} ` +
    `${styleFg(clip(label, 22).padEnd(23), tok.textPrimary)} ` +
    `${doneBar}${remBar}` +
    `${styleFg(` ${pctStr}`, percent >= 1 ? tok.statusSuccess : tok.accentSecondary, { bold: true })}` +
    `${styleFg(extra, tok.textMuted)}`
  );
}

export function entry(key: string, value: string, tone: Tone = 'fg'): void {
  const keyCol = Math.min(26, Math.max(16, Math.floor(width() * 0.3)));
  const valCol = Math.max(18, width() - keyCol - 4);
  const cleanKey = clip(key, keyCol - 2);
  const pad = Math.max(1, keyCol - stringWidth(cleanKey));
  console.log(styleFg('  ' + cleanKey + fill(' ', pad), activeTokens().textMuted) + paint(clip(value, valCol), tone));
}

export function choice(key: string, label: string, description = ''): void {
  const tok = activeTokens();
  console.log(
    `  ${styleFg(`[${key}]`, tok.accentPrimary, { bold: true })} ` +
    `${styleFg(label, tok.textHigh, { bold: true })}` +
    (description ? styleFg(`   ${description}`, tok.textMuted) : '')
  );
}

export function pill(status: string): string {
  const t = status.toUpperCase();
  const semantic =
    /COMPLETED|SUBMITTED|READY|PASS|SUCCESS|VERIFIED|SẴN SÀNG|AVAILABLE|PROTECTED/.test(t) ? 'success' :
    /ERROR|FAILED|CANCEL|HẾT RPD|CHƯA CÓ|MISSING|QUÁ HẠN|EXHAUSTED/.test(t) ? 'error' :
    /REVIEW|PARTIAL|WARNING|UNCONFIRMED|WARN|CHẠM|LIMITED|COOL|UNTESTED|KHẨN CẤP|STALE|NEAR/.test(t) ? 'warning' :
    /RUNNING|DEFAULT|PRIMARY|★|●/.test(t) ? 'running' :
    'info';
  return renderStatusIndicator(semantic, status, false);
}

export function row(cols: string[], sizes: number[]): void {
  let line = '  ';
  cols.forEach((c, i) => {
    const size = sizes[i] || 15;
    const str = clip(c, size);
    const pad = Math.max(0, size - stringWidth(str));
    line += str + fill(' ', pad) + ' ';
  });
  console.log(line);
}

function autoColorTableCell(text: string): string {
  if (!colorEnabled() || /\x1b\[/.test(text)) return text;
  const tok = activeTokens();
  const upper = text.toUpperCase();
  if (/✔|✓|VERIFIED|AVAILABLE|SẴN SÀNG|PROTECTED|COMPLETED|DONE|READY|★ ĐANG DÙNG|★ MẶC ĐỊNH|● DEFAULT|PASS/.test(upper)) {
    return styleFg(text, tok.statusSuccess, { bold: true });
  }
  if (/✖|×|FAILED|ERROR|HẾT RPD|EXHAUSTED|MISSING|CHƯA CÓ|QUÁ HẠN|THẤT BẠI/.test(upper)) {
    return styleFg(text, tok.statusError, { bold: true });
  }
  if (/⏳|!|CHẠM|LIMITED|COOL|UNTESTED|PARTIAL|KHẨN CẤP|WARN|CẢNH BÁO|NEAR LIMIT|STALE/.test(upper)) {
    return styleFg(text, tok.statusWarning, { bold: true });
  }
  if (/^\[\d+\]$/.test(text.trim())) {
    return styleFg(text, tok.accentPrimary, { bold: true });
  }
  return text;
}

/** Render a responsive structured table with semantic cell highlighting and clean borders. */
export function renderTable(
  headers: string[],
  rows: (string | number)[][],
  alignments: ('left' | 'right' | 'center')[] = []
): void {
  if (!headers.length) return;
  const coloredRows = rows.map(r => r.map(cell => autoColorTableCell(String(cell ?? ''))));
  const lines = renderDataTableLines(
    headers.map((h, i) => ({
      header: h,
      align: alignments[i] || 'left',
      priority: i < 4 ? 1 : 3
    })),
    coloredRows,
    { indent: 2 }
  );
  for (const l of lines) console.log(l);
}

export interface KeyRotationDisplayInfo {
  from?: string;
  to: string;
  reason?: string;
  slotIndex?: number;
  totalSlots?: number;
  mode?: 'round-robin' | 'telemetry' | 'failover' | 'probe';
}

/** Visual ring dots showing which API key slot in the pool is currently active (e.g. [○ ● ○]). */
export function renderKeySlotDots(slotIndex = 1, totalSlots = 1): string {
  if (!Number.isFinite(totalSlots) || totalSlots <= 1) return '';
  const safeTotal = Math.max(2, Math.floor(totalSlots));
  const safeActive = Math.min(safeTotal, Math.max(1, Math.floor(slotIndex)));
  const ic = icons();
  if (safeTotal > 8) {
    return paint(`[slot ${safeActive}/${safeTotal}]`, 'cyan', true);
  }
  const dots: string[] = [];
  for (let i = 1; i <= safeTotal; i++) {
    dots.push(i === safeActive ? paint(ic.active, 'green', true) : paint(ic.pending, 'muted'));
  }
  return paint('[', 'border') + dots.join(' ') + paint(']', 'border');
}

/** Formats a single-line key-rotation status entry (NO_COLOR & test-contract safe). */
export function formatKeyRotationLine(infoData: KeyRotationDisplayInfo): string {
  const ic = icons();
  const mode = infoData.mode || 'round-robin';
  const tagText = mode === 'failover' ? 'KEY FAILOVER' : 'KEY ROTATE';
  const tagTone: Tone | 'cyber' = mode === 'failover' ? 'yellow' : 'cyan';
  const fromPart = infoData.from ? `${paint(infoData.from, 'muted')} ${paint(ic.arrow, 'purple', true)} ` : '';
  const toPart = paint(infoData.to, 'green', true);
  const dots = renderKeySlotDots(infoData.slotIndex, infoData.totalSlots);
  const cleanReason = infoData.reason ? clip(infoData.reason.replace(/\s+/g, ' ').trim(), 56) : '';
  const reasonPart = cleanReason ? `  ${paint(`(${cleanReason})`, mode === 'failover' ? 'yellow' : 'muted')}` : '';
  return `  ${paint(ic.processing, 'cyan', true)} ${badge(tagText, tagTone)} ${fromPart}${toPart}${dots ? '  ' + dots : ''}${reasonPart}`;
}

/** Subtle non-blocking key-rotation transition (instant in non-TTY / reduced motion). */
export async function animateKeyRotation(infoData: KeyRotationDisplayInfo): Promise<void> {
  const finalLine = formatKeyRotationLine(infoData);
  if (!isAnimationsEnabled()) {
    console.log(finalLine);
    return;
  }
  const ic = icons();
  const tok = activeTokens();
  const fromLabel = infoData.from ? `${infoData.from} ${ic.nav} ` : '';
  process.stdout.write('\x1b[?25l');
  try {
    for (let f = 0; f < 3; f++) {
      const spin = styleFg(ic.spinner[f % ic.spinner.length], tok.accentPrimary, { bold: true });
      process.stdout.write(`\r\x1b[2K  ${spin} ${badge('ROTATING KEY', 'purple')} ${styleFg(fromLabel, tok.textMuted)}${styleFg(infoData.to, tok.accentSecondary)}`);
      await new Promise(r => setTimeout(r, 24));
    }
    process.stdout.write(`\r\x1b[2K${finalLine}\n`);
  } finally {
    process.stdout.write('\x1b[?25h');
  }
}

/** Lightweight indeterminate terminal spinner with live elapsed seconds. */
export async function withSpinner<T>(label: string, action: () => Promise<T>): Promise<T> {
  const ic = icons();
  const tok = activeTokens();
  if (!isAnimationsEnabled()) {
    info(label + '...');
    return await action();
  }
  const startedAt = Date.now();
  let i = 0;
  process.stdout.write('\x1b[?25l');
  const timer = setInterval(() => {
    const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
    const frame = styleFg(ic.spinner[i++ % ic.spinner.length], tok.accentPrimary, { bold: true });
    process.stdout.write(`\r\x1b[2K  ${frame} ${styleFg(label, tok.textPrimary)} ${styleFg(`(${elapsed}s)`, tok.textMuted)}`);
  }, 80);
  try {
    const res = await action();
    clearInterval(timer);
    const totalSec = ((Date.now() - startedAt) / 1000).toFixed(1);
    process.stdout.write(`\r\x1b[2K  ${styleFg(ic.success, tok.statusSuccess, { bold: true })} ${styleFg(label, tok.textPrimary)} ${styleFg(`(${totalSec}s)`, tok.textMuted)}\n`);
    return res;
  } catch (e) {
    clearInterval(timer);
    const totalSec = ((Date.now() - startedAt) / 1000).toFixed(1);
    process.stdout.write(`\r\x1b[2K  ${styleFg(ic.failure, tok.statusError, { bold: true })} ${styleFg(label, tok.textPrimary)} ${styleFg(`(${totalSec}s)`, tok.textMuted)}\n`);
    throw e;
  } finally {
    process.stdout.write('\x1b[?25h');
  }
}

/**
 * Refined startup sequence (replaces legacy block ASCII-art banner & fake boot stages).
 * Returns immediately in non-TTY / reduced-motion environments; never adds artificial delays.
 */
export async function introAnimation(forceSkip = false): Promise<void> {
  if (forceSkip || !theme().animations || !process.stdout.isTTY || !process.stdin.isTTY) return;
  const tok = activeTokens();
  const meta = THEME_META[theme().theme] || THEME_META['obsidian-night'];
  const lines = renderAppHeaderLines({
    screenTitle: 'Command Deck',
    statusText: meta.displayName,
    statusTone: 'info'
  });
  console.clear();
  for (const l of lines) console.log(l);
  console.log(styleFg(`  AutoTask AI Workstation · Terminal-native automation (${meta.displayName})`, tok.textMuted));
}

/** Clean line reveal (instant when reduced-motion or non-TTY). */
export async function animateRevealLines(lines: string[], delayMs = 0): Promise<void> {
  if (!isAnimationsEnabled() || delayMs <= 0) {
    for (const l of lines) console.log(l);
    return;
  }
  for (const l of lines) {
    console.log(l);
    await new Promise(r => setTimeout(r, Math.min(delayMs, 12)));
  }
}

/** Sets up clean exit listeners to restore terminal state and cursor. */
let cleanupRegistered = false;
const exitCleanupHooks: Array<() => Promise<void> | void> = [];

export function registerExitCleanup(fn: () => Promise<void> | void): void {
  if (!exitCleanupHooks.includes(fn)) {
    exitCleanupHooks.push(fn);
  }
}

export function setupTerminalCleanup(): void {
  if (cleanupRegistered) return;
  cleanupRegistered = true;
  let cleaningUp = false;
  const restore = () => {
    try {
      if (process.stdout.isTTY) {
        process.stdout.write('\x1b[?25h');
      }
      if (process.stdin.setRawMode && process.stdin.isRaw) {
        process.stdin.setRawMode(false);
      }
    } catch {}
  };
  const runHooksAndExit = async (msg?: string) => {
    if (cleaningUp) process.exit(0);
    cleaningUp = true;
    restore();
    if (msg) console.log('\n' + paint(msg, 'orange'));
    try {
      await Promise.race([
        Promise.allSettled(exitCleanupHooks.map(fn => Promise.resolve().then(() => fn()))),
        new Promise(resolve => setTimeout(resolve, 3000))
      ]);
    } catch {}
    restore();
    process.exit(0);
  };
  process.on('SIGINT', () => {
    void runHooksAndExit('  [Ctrl+C] AutoTask AI interrupted.');
  });
  process.on('SIGTERM', () => {
    void runHooksAndExit();
  });
  process.on('exit', () => restore());
}

export function close(text = 'READY FOR NEXT COMMAND'): void {
  const meta = THEME_META[theme().theme] || THEME_META['obsidian-night'];
  const tok = activeTokens();
  const ic = icons();
  console.log('\n' + rule());
  console.log(
    `  ${styleFg(ic.active, tok.accentPrimary)} ${styleFg(text, tok.textSecondary, { bold: true })}  ${styleFg('·', tok.borderStandard)}  ${styleFg(meta.displayName, tok.textMuted)}`
  );
}

export function preview(): void {
  const meta = THEME_META[theme().theme] || THEME_META['obsidian-night'];
  header('APPEARANCE STUDIO · LIVE PREVIEW');
  renderBreadcrumb(['Command Deck', 'Appearance Studio', 'Preview']);
  renderPanelBox(
    'QUOTA INTELLIGENCE SUMMARY',
    [
      `Daily RPD (sample) : ${renderQuotaBar({ used: 18, limit: 100, width: 16, showRemaining: true })}  ${renderStatusIndicator('available', 'AVAILABLE', true)}`,
      `Unknown Limit      : ${renderQuotaBar({ used: 12, limit: undefined, width: 16, unit: 'req' })}  ${renderStatusIndicator('unknown', 'UNKNOWN', false)}`,
      `Latency Series     : ${renderSparkline([240, 190, 210, 165, 180, 155, 170])}  ${paint('172ms avg', 'cyan', true)}`
    ],
    'purple',
    meta.shortTag
  );
  section('Design Tokens');
  entry('THEME', `${meta.displayName}  ${renderThemeSwatches()}`, 'purple');
  entry('DISPLAY MODE', (theme().density || 'standard').toUpperCase(), 'cyan');
  entry('TERMINAL WIDTH', `${getViewport().columns}×${getViewport().rows} (${getViewport().breakpoint})`, 'muted');
  section('Navigation Sample');
  choice('1', 'Autonomous Agent', 'Natural language LMS automation');
  choice('2', 'Model Center', 'Quota Intelligence & multi-key pool');
  choice('3', 'Appearance Studio', '8 semantic themes & terminal settings');
  choice('0', 'Exit');
  section('Telemetry & Table');
  step('Synchronizing quota', 8, 10);
  console.log(formatKeyRotationLine({
    from: 'prf_1/gemini-3-flash-preview',
    to: 'prf_1#k2/gemini-3-flash-preview',
    slotIndex: 2,
    totalSlots: 3,
    mode: 'round-robin',
    reason: 'Xoay vòng cân bằng tải'
  }));
  renderTable(
    ['Slot', 'Model', 'RPM (60s)', 'RPD (Ngày)', 'Trạng thái'],
    [
      ['prf_1', 'gemini-3-flash-preview', '1/5 (còn 4)', '3/20 (còn 17)', '✔ SẴN SÀNG'],
      ['prf_1__k2', 'gemini-3.5-flash-lite', '2/15 (còn 13)', '18/500 (còn 482)', '✔ SẴN SÀNG']
    ]
  );
  toast('success', `Obsidian Night design system preview (${meta.displayName})`);
  hint('Preview uses display placeholders only; no jobs or profiles are created.');
  close();
}
