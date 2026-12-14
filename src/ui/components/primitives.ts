/** Reusable Terminal UI Component Library for AutoTask Command Deck.
 * Zero external dependencies; semantic tokens, responsive breakpoints, Unicode/ASCII fallback & NO_COLOR compliant.
 */
import { activeTokens, theme, THEME_META, type ThemeName } from '../themes.js';
import {
  detectColorDepth,
  icons,
  styleBgFg,
  styleFg
} from '../design-system/capabilities.js';
import type { SemanticStatus } from '../design-system/tokens.js';
import {
  clipText,
  displayWidth,
  getViewport,
  joinColumns,
  padEndDisplay,
  padStartDisplay,
  wrapText
} from '../layout/responsive.js';

export const PRODUCT_VERSION = 'v1.1.7-rc.2';

export type LogCategory =
  | 'SYSTEM'
  | 'BROWSER'
  | 'AI'
  | 'TASK'
  | 'MODEL'
  | 'ACCOUNT'
  | 'SECURITY'
  | 'REVIEW'
  | 'WARNING'
  | 'ERROR'
  | 'SUCCESS';

export interface StatusBadgeSpec {
  symbol: string;
  label: string;
  fg: string;
  bg: string;
}

export function resolveStatusSpec(status: SemanticStatus, customLabel?: string): StatusBadgeSpec {
  const tok = activeTokens();
  const ic = icons();
  switch (status) {
    case 'success':
    case 'completed':
    case 'available':
      return {
        symbol: ic.success,
        label: customLabel || (status === 'available' ? 'AVAILABLE' : status === 'completed' ? 'COMPLETED' : 'OK'),
        fg: tok.statusSuccess,
        bg: tok.badgeSuccessBg
      };
    case 'warning':
    case 'near_limit':
    case 'review_required':
    case 'auth_required':
    case 'stale':
      return {
        symbol: ic.warning,
        label: customLabel || (
          status === 'near_limit' ? 'NEAR LIMIT' :
          status === 'review_required' ? 'REVIEW REQUIRED' :
          status === 'auth_required' ? 'AUTH REQUIRED' :
          status === 'stale' ? 'STALE' : 'WARNING'
        ),
        fg: tok.statusWarning,
        bg: tok.badgeWarningBg
      };
    case 'error':
    case 'exhausted':
    case 'rate_limited':
      return {
        symbol: status === 'rate_limited' ? ic.warning : ic.failure,
        label: customLabel || (
          status === 'exhausted' ? 'EXHAUSTED' :
          status === 'rate_limited' ? 'RATE LIMITED' : 'ERROR'
        ),
        fg: tok.statusError,
        bg: tok.badgeErrorBg
      };
    case 'running':
      return {
        symbol: ic.processing,
        label: customLabel || 'RUNNING',
        fg: tok.statusProcessing,
        bg: tok.badgeAccentBg
      };
    case 'info':
    case 'local':
      return {
        symbol: status === 'local' ? ic.active : ic.info,
        label: customLabel || (status === 'local' ? 'LOCAL' : 'INFO'),
        fg: status === 'local' ? tok.accentSecondary : tok.statusInfo,
        bg: tok.badgeInfoBg
      };
    case 'pending':
    case 'not_configured':
    case 'disconnected':
    case 'unsupported':
    case 'not_supported':
    case 'unavailable':
    case 'unknown':
    default:
      return {
        symbol: status === 'pending' || status === 'not_configured' ? ic.pending : ic.hRule,
        label: customLabel || status.toUpperCase().replace(/_/g, ' '),
        fg: tok.textMuted,
        bg: tok.badgeNeutralBg
      };
  }
}

/** Accessible status indicator: always conveys status via symbol + text (never color alone). */
export function renderStatusIndicator(status: SemanticStatus, customLabel?: string, pillStyle = false): string {
  const spec = resolveStatusSpec(status, customLabel);
  const text = `${spec.symbol} ${spec.label}`;
  if (detectColorDepth() === 'none') {
    return pillStyle ? `[${text}]` : text;
  }
  if (pillStyle) {
    return styleBgFg(` ${text} `, spec.bg, spec.fg, true);
  }
  return styleFg(text, spec.fg, { bold: status !== 'unknown' && status !== 'unavailable' && status !== 'not_supported' });
}

/** Compact branded Command Deck header — zero ASCII art, zero retro clutter. */
export function renderAppHeaderLines(opts: {
  screenTitle: string;
  breadcrumbs?: string[];
  statusText?: string;
  statusTone?: SemanticStatus;
  themeName?: ThemeName;
  cols?: number;
}): string[] {
  const vp = getViewport(opts.cols);
  const w = vp.contentWidth;
  const tok = activeTokens();
  const ic = icons();
  const currentTheme = opts.themeName || theme().theme;
  const meta = THEME_META[currentTheme] || THEME_META['obsidian-night'];
  const lines: string[] = [];

  const brand = styleFg('AutoTask AI', tok.textHigh, { bold: true });
  const productTag = styleFg('Command Deck', tok.accentPrimary, { bold: true });
  const ver = styleFg(PRODUCT_VERSION, tok.textMuted);
  const sep = styleFg(` ${ic.vRule} `, tok.borderStandard);

  const themeChip = detectColorDepth() === 'none'
    ? `[${meta.displayName}]`
    : styleBgFg(` ${meta.displayName} `, tok.badgeNeutralBg, tok.accentSecondary, false);

  const screenText = styleFg(clipText(opts.screenTitle, Math.max(18, w - 42)), tok.accentSecondary, { bold: true });
  const statusChunk = opts.statusText
    ? '  ' + renderStatusIndicator(opts.statusTone || 'info', opts.statusText, false)
    : '';

  lines.push(styleFg(ic.hRule.repeat(w), tok.borderSubtle));

  if (vp.breakpoint === 'compact') {
    const leftTop = `${brand} ${styleFg(ic.nav, tok.accentPrimary)} ${clipText(opts.screenTitle, Math.max(14, w - 26))}`;
    const padTop = Math.max(1, w - displayWidth(leftTop) - displayWidth(themeChip));
    lines.push(leftTop + ' '.repeat(padTop) + themeChip);
    if (opts.statusText) {
      lines.push(`${ver}${statusChunk}`);
    }
  } else {
    const leftTop = `${brand}${sep}${productTag}  ${ver}`;
    const rightTop = `${themeChip}`;
    const padTop = Math.max(2, w - displayWidth(leftTop) - displayWidth(rightTop));
    lines.push(leftTop + ' '.repeat(padTop) + rightTop);

    const hasCrumbs = Boolean(opts.breadcrumbs && opts.breadcrumbs.length > 0);
    const crumbPart = hasCrumbs
      ? opts.breadcrumbs!
          .map((c, i) => i === opts.breadcrumbs!.length - 1
            ? styleFg(c, tok.textHigh, { bold: true })
            : styleFg(c, tok.textMuted))
          .join(styleFg(` ${ic.nav} `, tok.borderFocused))
      : screenText;
    const rightSub = opts.statusText
      ? renderStatusIndicator(opts.statusTone || 'info', opts.statusText, false)
      : hasCrumbs
        ? styleFg(opts.screenTitle, tok.textSecondary)
        : styleFg(`${vp.columns}×${vp.rows} · ${vp.breakpoint}`, tok.textMuted);
    const padSub = Math.max(2, w - displayWidth(crumbPart) - displayWidth(rightSub));
    lines.push(crumbPart + ' '.repeat(padSub) + rightSub);
  }

  lines.push(styleFg(ic.hRule.repeat(w), tok.borderSubtle));
  return lines;
}

export function renderSectionHeaderLines(title: string, rightMeta = '', cols?: number): string[] {
  const w = getViewport(cols).contentWidth;
  const tok = activeTokens();
  const ic = icons();
  const left = styleFg(title, tok.textHigh, { bold: true });
  const right = rightMeta ? styleFg(rightMeta, tok.textMuted) : '';
  const leftW = displayWidth(left);
  const rightW = displayWidth(right);
  const ruleLen = Math.max(2, w - leftW - rightW - (right ? 2 : 1));
  const line = `${left} ${styleFg(ic.hRule.repeat(ruleLen), tok.borderSubtle)}${right ? ' ' + right : ''}`;
  return [line];
}

/** Framed surface card returning string lines for single or multi-column composition. */
export function renderCardLines(opts: {
  title: string;
  lines: string[];
  width?: number;
  rightTag?: string;
  focused?: boolean;
  tone?: 'default' | 'accent' | 'success' | 'warning' | 'error';
}): string[] {
  const tok = activeTokens();
  const ic = icons();
  const w = Math.max(28, opts.width ?? getViewport().contentWidth);
  const innerW = Math.max(20, w - 4);
  const borderHex =
    opts.tone === 'error' ? tok.statusError :
    opts.tone === 'warning' ? tok.statusWarning :
    opts.tone === 'success' ? tok.statusSuccess :
    opts.focused || opts.tone === 'accent' ? tok.borderFocused :
    tok.borderStandard;

  const titleChunk = ` ${styleFg(clipText(opts.title, Math.max(10, innerW - 14)), tok.textHigh, { bold: true })} `;
  const rightChunk = opts.rightTag ? ` ${styleFg(opts.rightTag, tok.textMuted)} ` : '';
  const dashCount = Math.max(1, w - 3 - displayWidth(titleChunk) - displayWidth(rightChunk));

  const out: string[] = [];
  out.push(
    styleFg(`${ic.tl}${ic.hRule}`, borderHex) +
    titleChunk +
    styleFg(ic.hRule.repeat(dashCount), borderHex) +
    rightChunk +
    styleFg(ic.tr, borderHex)
  );

  for (const raw of opts.lines) {
    const fitted = displayWidth(raw) > innerW ? clipText(raw, innerW) : raw;
    const pad = Math.max(0, innerW - displayWidth(fitted));
    out.push(styleFg(`${ic.vRule} `, borderHex) + fitted + ' '.repeat(pad) + styleFg(` ${ic.vRule}`, borderHex));
  }

  out.push(styleFg(`${ic.bl}${ic.hRule.repeat(w - 2)}${ic.br}`, borderHex));
  return out;
}

/** Renders two cards side-by-side on wide/ultrawide terminals, stacked on compact/standard. */
export function renderResponsiveCardPair(
  leftCard: { title: string; lines: string[]; rightTag?: string; focused?: boolean; tone?: 'default' | 'accent' | 'success' | 'warning' | 'error' },
  rightCard: { title: string; lines: string[]; rightTag?: string; focused?: boolean; tone?: 'default' | 'accent' | 'success' | 'warning' | 'error' },
  cols?: number
): string[] {
  const vp = getViewport(cols);
  if (vp.breakpoint === 'wide' || vp.breakpoint === 'ultrawide') {
    const gap = 2;
    const leftW = Math.floor((vp.contentWidth - gap) / 2);
    const rightW = vp.contentWidth - gap - leftW;
    const leftLines = renderCardLines({ ...leftCard, width: leftW });
    const rightLines = renderCardLines({ ...rightCard, width: rightW });
    return joinColumns(leftLines, rightLines, leftW, gap);
  }
  return [
    ...renderCardLines({ ...leftCard, width: vp.contentWidth }),
    '',
    ...renderCardLines({ ...rightCard, width: vp.contentWidth })
  ];
}

/** Honest quota utilization bar — NEVER fabricates % when denominator/limit is unknown or <= 0. */
export function renderQuotaBar(opts: {
  used: number;
  limit?: number;
  width?: number;
  unit?: string;
  showRemaining?: boolean;
  labelWhenUnknown?: string;
}): string {
  const tok = activeTokens();
  const ic = icons();
  const barLen = Math.max(6, opts.width ?? 12);
  const safeUsed = Number.isFinite(opts.used) && opts.used >= 0 ? opts.used : 0;
  const unitSuffix = opts.unit ? ` ${opts.unit}` : '';

  if (opts.limit === undefined || !Number.isFinite(opts.limit) || opts.limit <= 0) {
    const emptyBar = styleFg(ic.barEmpty.repeat(barLen), tok.textDisabled);
    const note = opts.labelWhenUnknown || 'giới hạn chưa rõ';
    return `${emptyBar} ${styleFg(`${safeUsed}${unitSuffix}`, tok.textSecondary)} ${styleFg(`(${note})`, tok.textMuted)}`;
  }

  const ratio = Math.max(0, Math.min(1, safeUsed / opts.limit));
  const pct = Math.round(ratio * 100);
  const filledCount = Math.round(ratio * barLen);
  const emptyCount = Math.max(0, barLen - filledCount);
  const barHex =
    ratio >= 0.95 ? tok.statusError :
    ratio >= 0.80 ? tok.statusWarning :
    ratio >= 0.55 ? tok.accentPrimary :
    tok.statusSuccess;

  const filled = filledCount > 0 ? styleFg(ic.barFull.repeat(filledCount), barHex) : '';
  const empty = emptyCount > 0 ? styleFg(ic.barEmpty.repeat(emptyCount), tok.borderStandard) : '';
  const pctStr = styleFg(`${String(pct).padStart(3)}%`, barHex, { bold: true });
  const rem = opts.showRemaining ? ` ${styleFg(`(còn ${Math.max(0, opts.limit - safeUsed)})`, tok.textMuted)}` : '';
  return `${filled}${empty} ${pctStr}${rem}`;
}

/** Responsive DataTable with column priority dropping on compact terminals and tabular right-alignment. */
export interface TableColumnSpec {
  header: string;
  align?: 'left' | 'right' | 'center';
  minWidth?: number;
  maxWidth?: number;
  /** Lower number = higher priority; columns with priority >= 3 may hide on compact (<80 col) screens */
  priority?: number;
}

export function renderDataTableLines(
  columns: TableColumnSpec[],
  rows: (string | number)[][],
  opts?: { cols?: number; emptyMessage?: string; indent?: number }
): string[] {
  if (!columns.length) return [];
  const vp = getViewport(opts?.cols);
  const indent = ' '.repeat(opts?.indent ?? 0);
  const maxTableW = Math.max(40, vp.contentWidth - (opts?.indent ?? 0));
  const tok = activeTokens();
  const ic = icons();

  // Select visible columns on compact viewports without hiding primary columns
  let activeIndices = columns.map((_, i) => i);
  if (vp.breakpoint === 'compact' && columns.length > 4) {
    const kept = activeIndices.filter(i => (columns[i].priority ?? 1) <= 2);
    if (kept.length >= 2) activeIndices = kept;
  }

  const visibleCols = activeIndices.map(i => columns[i]);
  const natural = visibleCols.map((col, ci) => {
    const origIdx = activeIndices[ci];
    let maxW = displayWidth(col.header);
    for (const r of rows) {
      const cellStr = String(r[origIdx] ?? '');
      const cw = displayWidth(cellStr);
      if (cw > maxW) maxW = cw;
    }
    const minW = col.minWidth ?? 5;
    const maxCap = col.maxWidth ?? 36;
    return Math.max(minW, Math.min(maxCap, maxW + 2));
  });

  // Fit total width to terminal cleanly
  const chromeW = visibleCols.length + 1;
  let sumW = natural.reduce((a, b) => a + b, 0);
  const widths = [...natural];
  while (sumW + chromeW > maxTableW) {
    let widestIdx = -1;
    let widestVal = 7;
    for (let i = 0; i < widths.length; i++) {
      if (widths[i] > widestVal) {
        widestVal = widths[i];
        widestIdx = i;
      }
    }
    if (widestIdx < 0) break;
    widths[widestIdx] -= 1;
    sumW -= 1;
  }

  const top = `${indent}${ic.tl}${widths.map(w => ic.hRule.repeat(w)).join(ic.tTop)}${ic.tr}`;
  const mid = `${indent}${ic.tLeft}${widths.map(w => ic.hRule.repeat(w)).join(ic.cross)}${ic.tRight}`;
  const bot = `${indent}${ic.bl}${widths.map(w => ic.hRule.repeat(w)).join(ic.tBottom)}${ic.br}`;

  const out: string[] = [];
  out.push(styleFg(top, tok.borderSubtle));

  let headerRow = styleFg(`${indent}${ic.vRule}`, tok.borderSubtle);
  visibleCols.forEach((col, i) => {
    const w = widths[i];
    const hText = clipText(col.header, Math.max(2, w - 2));
    const pad = Math.max(0, w - displayWidth(hText) - 1);
    const cellContent = col.align === 'right'
      ? ' '.repeat(pad) + hText + ' '
      : ' ' + hText + ' '.repeat(pad);
    headerRow += (detectColorDepth() === 'none'
      ? cellContent
      : styleBgFg(cellContent, tok.surfaceSecondary, tok.textHigh, true)) +
      styleFg(ic.vRule, tok.borderSubtle);
  });
  out.push(headerRow);
  out.push(styleFg(mid, tok.borderSubtle));

  if (!rows.length) {
    const innerSpan = widths.reduce((a, b) => a + b, 0) + widths.length - 1;
    const msg = clipText(opts?.emptyMessage || 'Không có dữ liệu', Math.max(10, innerSpan - 2));
    const pad = Math.max(0, innerSpan - displayWidth(msg) - 2);
    out.push(
      styleFg(`${indent}${ic.vRule} `, tok.borderSubtle) +
      styleFg(msg, tok.textMuted) +
      ' '.repeat(pad) +
      styleFg(` ${ic.vRule}`, tok.borderSubtle)
    );
  } else {
    for (const r of rows) {
      let line = styleFg(`${indent}${ic.vRule}`, tok.borderSubtle);
      visibleCols.forEach((col, ci) => {
        const origIdx = activeIndices[ci];
        const w = widths[ci];
        const raw = String(r[origIdx] ?? '');
        const clipped = displayWidth(raw) > w - 2 ? clipText(raw, Math.max(2, w - 2)) : raw;
        const padTotal = Math.max(0, w - displayWidth(clipped) - 1);
        let formatted: string;
        if (col.align === 'right') {
          formatted = ' '.repeat(padTotal) + clipped + ' ';
        } else if (col.align === 'center') {
          const l = Math.floor(padTotal / 2);
          formatted = ' '.repeat(l) + clipped + ' '.repeat(padTotal - l) + ' ';
        } else {
          formatted = ' ' + clipped + ' '.repeat(padTotal);
        }
        line += formatted + styleFg(ic.vRule, tok.borderSubtle);
      });
      out.push(line);
    }
  }

  out.push(styleFg(bot, tok.borderSubtle));
  return out;
}

export function renderEmptyStateLines(title: string, description: string, actionHint?: string, cols?: number): string[] {
  const tok = activeTokens();
  const ic = icons();
  const w = getViewport(cols).contentWidth;
  const body: string[] = [
    `${styleFg(ic.pending, tok.textMuted)} ${styleFg(title, tok.textHigh, { bold: true })}`,
    ...wrapText(description, Math.max(24, w - 6)).map(l => styleFg(l, tok.textSecondary))
  ];
  if (actionHint) {
    body.push(styleFg(`${ic.nav} ${actionHint}`, tok.accentSecondary));
  }
  return renderCardLines({ title: 'EMPTY STATE', lines: body, width: w, tone: 'default' });
}

export function renderErrorPanelLines(title: string, message: string, remediation?: string, cols?: number): string[] {
  const tok = activeTokens();
  const ic = icons();
  const w = getViewport(cols).contentWidth;
  const maxLine = Math.max(24, w - 6);
  const body: string[] = [
    ...wrapText(message, maxLine).map(l => styleFg(l, tok.textPrimary))
  ];
  if (remediation) {
    body.push('');
    for (const rl of wrapText(`Khắc phục: ${remediation}`, maxLine)) {
      body.push(styleFg(`${ic.nav} ${rl}`, tok.statusWarning));
    }
  }
  return renderCardLines({
    title: `${ic.failure} ERROR · ${title}`,
    lines: body,
    width: w,
    tone: 'error'
  });
}

export function renderConfirmationLines(title: string, details: Array<[string, string]>, warningText?: string, cols?: number): string[] {
  const tok = activeTokens();
  const ic = icons();
  const w = getViewport(cols).contentWidth;
  const body: string[] = details.map(([k, v]) =>
    `${styleFg(padEndDisplay(clipText(k, 22), 22), tok.textMuted)} ${styleFg(v, tok.textHigh)}`
  );
  if (warningText) {
    body.push('');
    body.push(styleFg(`${ic.warning} ${warningText}`, tok.statusWarning, { bold: true }));
  }
  return renderCardLines({
    title,
    lines: body,
    width: w,
    tone: warningText ? 'warning' : 'accent'
  });
}

export function renderKeyboardHintsLine(hints: Array<[string, string]>, cols?: number): string {
  const tok = activeTokens();
  const w = getViewport(cols).contentWidth;
  const parts = hints.map(([k, label]) =>
    `${styleFg(k, tok.accentSecondary, { bold: true })} ${styleFg(label, tok.textMuted)}`
  );
  const joined = parts.join(styleFg('  ·  ', tok.borderStandard));
  return displayWidth(joined) > w ? clipText(joined, w) : joined;
}

/** Semantic log formatter preserving timestamp, category alignment, and readable long-text wrapping. */
export function formatSemanticLogLines(
  category: LogCategory,
  message: string,
  opts?: { timestamp?: string; cols?: number }
): string[] {
  const tok = activeTokens();
  const w = getViewport(opts?.cols).contentWidth;
  const ts = opts?.timestamp || new Date().toLocaleTimeString('vi-VN', { hour12: false });
  const catColor =
    category === 'ERROR' ? tok.statusError :
    category === 'WARNING' ? tok.statusWarning :
    category === 'SUCCESS' ? tok.statusSuccess :
    category === 'AI' || category === 'MODEL' ? tok.accentPrimary :
    category === 'BROWSER' || category === 'TASK' ? tok.accentSecondary :
    category === 'SECURITY' || category === 'REVIEW' ? tok.statusInfo :
    tok.textMuted;

  const prefixPlain = `${ts}  ${category.padEnd(8)}  `;
  const prefixStyled = `${styleFg(ts, tok.textDisabled)}  ${styleFg(category.padEnd(8), catColor, { bold: true })}  `;
  const wrapCols = Math.max(24, w - displayWidth(prefixPlain));
  const wrapped = wrapText(message, wrapCols);
  const indent = ' '.repeat(displayWidth(prefixPlain));

  return wrapped.map((line, idx) =>
    (idx === 0 ? prefixStyled : indent) + styleFg(line, category === 'ERROR' ? tok.statusError : tok.textPrimary)
  );
}

export function formatKeyValueLine(label: string, value: string, valueHex?: string, labelWidth = 24): string {
  const tok = activeTokens();
  const cleanLabel = padEndDisplay(clipText(label, labelWidth), labelWidth);
  return `  ${styleFg(cleanLabel, tok.textMuted)}  ${valueHex ? styleFg(value, valueHex) : styleFg(value, tok.textPrimary)}`;
}

export { padStartDisplay, padEndDisplay };
