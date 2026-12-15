/** Universal Reusable Terminal-Native Interactive Component System (V3 Section 7).
 * Strictly presentation-only: zero business logic, zero network calls, zero state duplication.
 * Provides: InteractiveSelect, SearchableList, DataTable, ContextInspector, CommandPalette,
 * FocusManager, StatusBar, StatusIndicator, ProgressBar, Spinner, LogViewer, ModalDialog,
 * InputField, EmptyState, ErrorState, LoadingState, KeyboardHints.
 */
import { activeTokens, type SemanticTokens } from '../themes.js';
import { icons } from '../design-system/capabilities.js';
import { clipText, displayWidth, padEndDisplay, wrapText } from '../layout/responsive.js';
import { fitBox, span, surfaceSlice } from './screen.js';

export type StatusTone = 'success' | 'warning' | 'error' | 'info' | 'accent' | 'muted';

function toneHex(tok: SemanticTokens, tone: StatusTone): string {
  switch (tone) {
    case 'success': return tok.statusSuccess;
    case 'warning': return tok.statusWarning;
    case 'error': return tok.statusError;
    case 'info': return tok.accentSecondary;
    case 'accent': return tok.accentPrimary;
    default: return tok.textMuted;
  }
}

/** FocusManager — deterministic focus ring helper. */
export const FocusManager = {
  cycle<T extends string>(order: readonly T[], current: T, reverse = false): T {
    const idx = order.indexOf(current);
    if (idx < 0) return order[0];
    return order[(idx + (reverse ? order.length - 1 : 1)) % order.length];
  },
  isFocused<T extends string>(current: T, target: T): boolean {
    return current === target;
  }
};

/** Computes a windowed virtualized slice keeping `selectedIdx` cleanly visible inside `viewportRows`. */
export function computeWindowRange(
  totalItems: number,
  selectedIdx: number,
  viewportRows: number,
  prevOffset = 0
): { start: number; end: number; clampedSelected: number } {
  if (totalItems <= 0 || viewportRows <= 0) {
    return { start: 0, end: 0, clampedSelected: 0 };
  }
  const clampedSelected = Math.max(0, Math.min(totalItems - 1, selectedIdx));
  if (totalItems <= viewportRows) {
    return { start: 0, end: totalItems, clampedSelected };
  }
  let start = Math.max(0, Math.min(prevOffset, totalItems - viewportRows));
  if (clampedSelected < start) {
    start = clampedSelected;
  } else if (clampedSelected >= start + viewportRows) {
    start = clampedSelected - viewportRows + 1;
  }
  return { start, end: Math.min(totalItems, start + viewportRows), clampedSelected };
}

/** StatusIndicator — accessible icon + text badge (never relies on color alone). */
export function renderStatusBadge(
  label: string,
  tone: StatusTone,
  bgHex?: string,
  opts?: { bold?: boolean; icon?: 'success' | 'warning' | 'error' | 'active' | 'pending' | 'processing' | 'info' | 'none' }
): string {
  const tok = activeTokens();
  const ic = icons();
  const hex = toneHex(tok, tone);
  let sym = '';
  switch (opts?.icon) {
    case 'success': sym = `${ic.success} `; break;
    case 'warning': sym = `${ic.warning} `; break;
    case 'error': sym = `${ic.failure} `; break;
    case 'active': sym = `${ic.active} `; break;
    case 'pending': sym = `${ic.pending} `; break;
    case 'processing': sym = `${ic.processing} `; break;
    case 'info': sym = `${ic.info} `; break;
    case 'none': sym = ''; break;
    default: sym = ''; break;
  }
  return span(`${sym}${label}`, hex, { bold: opts?.bold, restoreBgHex: bgHex });
}

/** Spinner — minimal terminal-safe frame selector respecting reduced motion. */
export function renderSpinnerFrame(tick: number, reducedMotion = false): string {
  const ic = icons();
  if (reducedMotion) return ic.processing;
  return ic.spinner[Math.abs(tick) % ic.spinner.length];
}

/** ProgressBar — determinate ONLY when `total > 0`; otherwise indeterminate pulse bar. */
export function renderTuiProgressBar(opts: {
  width: number;
  value?: number;
  total?: number;
  tick?: number;
  reducedMotion?: boolean;
  bgHex: string;
}): string {
  const tok = activeTokens();
  const ic = icons();
  const barW = Math.max(10, opts.width);
  const fillCh = ic.barFull === '#' ? '=' : '━';
  const emptyCh = ic.barFull === '#' ? '-' : '─';

  if (opts.total !== undefined && opts.total > 0 && opts.value !== undefined) {
    const ratio = Math.max(0, Math.min(1, opts.value / opts.total));
    const filled = Math.round(ratio * barW);
    const barColor = ratio >= 0.95 ? tok.statusError : ratio >= 0.75 ? tok.statusWarning : tok.accentPrimary;
    return (
      span(fillCh.repeat(filled), barColor, { bold: true, restoreBgHex: opts.bgHex }) +
      span(emptyCh.repeat(Math.max(0, barW - filled)), tok.borderStandard, { restoreBgHex: opts.bgHex })
    );
  }

  // Indeterminate mode (honest when no total is known)
  if (opts.reducedMotion) {
    return span(emptyCh.repeat(barW), tok.borderStandard, { restoreBgHex: opts.bgHex });
  }
  const segW = Math.max(4, Math.floor(barW * 0.24));
  const cycle = Math.max(1, (barW - segW) * 2);
  const rawPos = Math.abs(opts.tick ?? 0) % cycle;
  const pos = rawPos <= (barW - segW) ? rawPos : cycle - rawPos;
  return (
    span(emptyCh.repeat(pos), tok.borderStandard, { restoreBgHex: opts.bgHex }) +
    span(fillCh.repeat(segW), tok.accentPrimary, { bold: true, restoreBgHex: opts.bgHex }) +
    span(emptyCh.repeat(Math.max(0, barW - pos - segW)), tok.borderStandard, { restoreBgHex: opts.bgHex })
  );
}

/** InputField — elevated single-line text input with focus highlight & placeholder. */
export function renderInputField(opts: {
  label?: string;
  value: string;
  placeholder: string;
  focused: boolean;
  width: number;
  bgHex?: string;
  rightMeta?: string;
}): string {
  const tok = activeTokens();
  const ic = icons();
  const bg = opts.bgHex ?? tok.surfaceElevated;
  const prefix = opts.label
    ? ` ${span(opts.label, opts.focused ? tok.accentPrimary : tok.textMuted, { bold: opts.focused, restoreBgHex: bg })} ${span(ic.nav, opts.focused ? tok.accentPrimary : tok.textMuted, { bold: opts.focused, restoreBgHex: bg })} `
    : ` ${span(ic.nav, opts.focused ? tok.accentPrimary : tok.textMuted, { bold: opts.focused, restoreBgHex: bg })} `;
  const rightStr = opts.rightMeta ? ` ${span(opts.rightMeta, tok.textMuted, { restoreBgHex: bg })} ` : '';
  const bodyW = Math.max(8, opts.width - displayWidth(prefix) - displayWidth(rightStr));
  const body = opts.value
    ? span(clipText(opts.value, bodyW), tok.textPrimary, { restoreBgHex: bg })
    : span(clipText(opts.placeholder, bodyW), tok.textMuted, { restoreBgHex: bg });
  const pad = Math.max(0, bodyW - displayWidth(body));
  return surfaceSlice(`${prefix}${body}${' '.repeat(pad)}${rightStr}`, opts.width, bg);
}

export interface SelectOptionItem {
  id: string;
  label: string;
  badge?: string;
  badgeTone?: StatusTone;
  meta?: string;
  status?: string;
  statusTone?: StatusTone;
  isCurrent?: boolean;
  isDisabled?: boolean;
  shortcut?: string;
}

/** InteractiveSelect — windowed 1-row-per-item interactive list with distinct Focus vs Current styling. */
export function renderInteractiveSelect(opts: {
  items: SelectOptionItem[];
  selectedIdx: number;
  viewportRows: number;
  scrollOffset?: number;
  width: number;
  bgHex: string;
  focused: boolean;
  emptyTitle?: string;
  emptyHint?: string;
}): { lines: string[]; scrollStart: number; scrollEnd: number; clampedSelected: number } {
  const tok = activeTokens();
  const ic = icons();
  const { items, viewportRows, width, bgHex, focused } = opts;

  if (items.length === 0) {
    const empty = renderTuiEmptyState(
      opts.emptyTitle || 'No matching items',
      opts.emptyHint || 'Adjust your search query or category filter.',
      width,
      bgHex
    );
    return { lines: fitBox(empty, width, viewportRows, bgHex), scrollStart: 0, scrollEnd: 0, clampedSelected: 0 };
  }

  const win = computeWindowRange(items.length, opts.selectedIdx, viewportRows, opts.scrollOffset ?? 0);
  const lines: string[] = [];

  for (let i = win.start; i < win.end; i++) {
    const item = items[i];
    const isFocusedRow = i === win.clampedSelected;
    const rowBg = isFocusedRow ? tok.selectionBg : bgHex;
    const marker = isFocusedRow
      ? span('▎', focused ? tok.accentPrimary : tok.borderFocused, { bold: true, restoreBgHex: rowBg })
      : ' ';
    const numStr = item.shortcut
      ? span(padEndDisplay(item.shortcut, 3), isFocusedRow ? tok.accentPrimary : tok.textMuted, { bold: isFocusedRow, restoreBgHex: rowBg })
      : '   ';
    const curMark = item.isCurrent
      ? span('★', tok.statusSuccess, { bold: true, restoreBgHex: rowBg })
      : ' ';

    const statusPart = item.status
      ? span(item.status, toneHex(tok, item.statusTone || 'muted'), { bold: isFocusedRow && item.statusTone !== 'muted', restoreBgHex: rowBg })
      : '';
    const metaPart = item.meta
      ? span(item.meta, tok.textMuted, { restoreBgHex: rowBg })
      : '';
    const badgePart = item.badge
      ? span(item.badge, toneHex(tok, item.badgeTone || 'info'), { restoreBgHex: rowBg })
      : '';

    const rightBlocks = [badgePart, metaPart, statusPart].filter(Boolean);
    const rightJoined = rightBlocks.join(span(' · ', tok.borderStandard, { restoreBgHex: rowBg }));
    const rightW = rightJoined ? displayWidth(rightJoined) + 2 : 0;
    const labelW = Math.max(12, width - 9 - rightW);

    const labelColor = item.isDisabled
      ? tok.textDisabled
      : isFocusedRow
        ? tok.selectionFg
        : item.isCurrent
          ? tok.statusSuccess
          : tok.textPrimary;
    const labelRendered = span(clipText(item.label, labelW), labelColor, { bold: isFocusedRow || item.isCurrent, restoreBgHex: rowBg });
    const leftSide = ` ${marker} ${numStr} ${curMark} ${labelRendered}`;
    const gap = Math.max(1, width - displayWidth(leftSide) - (rightJoined ? displayWidth(rightJoined) + 1 : 0));
    const rowStr = rightJoined ? `${leftSide}${' '.repeat(gap)}${rightJoined} ` : leftSide;
    lines.push(surfaceSlice(rowStr, width, rowBg));
  }

  return {
    lines: fitBox(lines, width, viewportRows, bgHex),
    scrollStart: win.start,
    scrollEnd: win.end,
    clampedSelected: win.clampedSelected
  };
}

/** SearchableList — combines Search InputField + optional Category Pills + windowed InteractiveSelect. */
export function renderSearchableList(opts: {
  searchQuery: string;
  searchPlaceholder: string;
  searchFocused: boolean;
  categories?: Array<{ id: string; label: string; count?: number }>;
  activeCategoryId?: string;
  items: SelectOptionItem[];
  selectedIdx: number;
  scrollOffset?: number;
  width: number;
  height: number;
  bgHex: string;
  listFocused: boolean;
  emptyTitle?: string;
  emptyHint?: string;
}): { lines: string[]; scrollStart: number; scrollEnd: number; clampedSelected: number } {
  const tok = activeTokens();
  const ic = icons();
  const out: string[] = [];

  // 1. Search Input row
  const countMeta = `${opts.items.length} shown`;
  out.push(
    renderInputField({
      label: 'Search',
      value: opts.searchQuery,
      placeholder: opts.searchPlaceholder,
      focused: opts.searchFocused,
      width: opts.width,
      bgHex: tok.surfaceElevated,
      rightMeta: countMeta
    })
  );

  // 2. Category tab pills (optional — adaptive compact padding so all tabs stay visible at 120c)
  if (opts.categories && opts.categories.length > 0) {
    const compactTabs = opts.width < 72;
    const pills = opts.categories.map(cat => {
      const active = cat.id === opts.activeCategoryId;
      const text = cat.count !== undefined
        ? (compactTabs ? `${cat.label}(${cat.count})` : `${cat.label} (${cat.count})`)
        : cat.label;
      return active
        ? span(compactTabs ? ` ${text} ` : ` ${text} `, tok.selectionFg, { bold: true, bgHex: tok.selectionBg, restoreBgHex: opts.bgHex })
        : span(compactTabs ? text : ` ${text} `, tok.textMuted, { restoreBgHex: opts.bgHex });
    });
    out.push(surfaceSlice(` ${pills.join(compactTabs ? ' ' : ' ')}`, opts.width, opts.bgHex));
  }

  // 3. Subtle separator
  out.push(surfaceSlice(` ${span(ic.hRule.repeat(Math.max(8, opts.width - 2)), tok.borderSubtle, { restoreBgHex: opts.bgHex })}`, opts.width, opts.bgHex));

  // 4. Windowed list rows
  const listHeight = Math.max(3, opts.height - out.length);
  const sel = renderInteractiveSelect({
    items: opts.items,
    selectedIdx: opts.selectedIdx,
    viewportRows: listHeight,
    scrollOffset: opts.scrollOffset,
    width: opts.width,
    bgHex: opts.bgHex,
    focused: opts.listFocused,
    emptyTitle: opts.emptyTitle,
    emptyHint: opts.emptyHint
  });
  out.push(...sel.lines);

  return {
    lines: fitBox(out, opts.width, opts.height, opts.bgHex),
    scrollStart: sel.scrollStart,
    scrollEnd: sel.scrollEnd,
    clampedSelected: sel.clampedSelected
  };
}

export interface InspectorSection {
  title?: string;
  rows: Array<{ label: string; value: string; tone?: StatusTone; bold?: boolean }>;
}

/** ContextInspector — right-side structured detail panel updating immediately from local data. */
export function renderContextInspector(opts: {
  title: string;
  subtitle?: string;
  badges?: Array<{ text: string; tone: StatusTone }>;
  description?: string;
  sections: InspectorSection[];
  footnote?: string;
  width: number;
  height: number;
  bgHex: string;
}): string[] {
  const tok = activeTokens();
  const ic = icons();
  const { width, height, bgHex } = opts;
  const innerW = Math.max(16, width - 4);
  const lines: string[] = [];

  lines.push(`  ${span(clipText(opts.title, innerW), tok.textPrimary, { bold: true, restoreBgHex: bgHex })}`);
  if (opts.subtitle) {
    lines.push(`  ${span(clipText(opts.subtitle, innerW), tok.textMuted, { restoreBgHex: bgHex })}`);
  }
  if (opts.badges && opts.badges.length > 0) {
    const rendered = opts.badges
      .map(b => span(b.text, toneHex(tok, b.tone), { bold: b.tone !== 'muted', restoreBgHex: bgHex }))
      .join(span(' · ', tok.borderStandard, { restoreBgHex: bgHex }));
    lines.push(`  ${rendered}`);
  }
  lines.push(`  ${span(ic.hRule.repeat(innerW), tok.borderSubtle, { restoreBgHex: bgHex })}`);

  if (opts.description) {
    for (const wl of wrapText(opts.description, innerW)) {
      lines.push(`  ${span(wl, tok.textSecondary, { restoreBgHex: bgHex })}`);
    }
    lines.push('');
  }

  const labelW = Math.min(13, Math.max(9, Math.floor(innerW * 0.34)));
  const valW = Math.max(10, innerW - labelW - 1);

  for (const sec of opts.sections) {
    if (sec.title) {
      lines.push(`  ${span(sec.title, tok.textMuted, { bold: true, restoreBgHex: bgHex })}`);
    }
    for (const row of sec.rows) {
      const k = span(padEndDisplay(clipText(row.label, labelW), labelW), tok.textMuted, { restoreBgHex: bgHex });
      const vColor = row.tone ? toneHex(tok, row.tone) : tok.textPrimary;
      const v = span(clipText(row.value, valW), vColor, { bold: row.bold, restoreBgHex: bgHex });
      lines.push(`  ${k} ${v}`);
    }
    lines.push('');
  }

  if (opts.footnote) {
    for (const wl of wrapText(opts.footnote, innerW)) {
      lines.push(`  ${span(wl, tok.textMuted, { restoreBgHex: bgHex })}`);
    }
  }

  return fitBox(lines, width, height, bgHex);
}

/** DataTable — reusable windowed responsive table component. */
export function renderTuiDataTable(opts: {
  headers: Array<{ label: string; width: number; align?: 'left' | 'right' }>;
  rows: Array<{ cells: Array<{ text: string; tone?: StatusTone; bold?: boolean }>; isSelected?: boolean }>;
  width: number;
  bgHex: string;
}): string[] {
  const tok = activeTokens();
  const ic = icons();
  const out: string[] = [];

  const headerLine = '    ' + opts.headers
    .map(h => span(padEndDisplay(clipText(h.label, h.width), h.width), tok.textMuted, { bold: true, restoreBgHex: opts.bgHex }))
    .join(' ');
  out.push(surfaceSlice(headerLine, opts.width, opts.bgHex));
  out.push(surfaceSlice(`  ${span(ic.hRule.repeat(Math.max(8, opts.width - 4)), tok.borderSubtle, { restoreBgHex: opts.bgHex })}`, opts.width, opts.bgHex));

  for (const r of opts.rows) {
    const rowBg = r.isSelected ? tok.selectionBg : opts.bgHex;
    const marker = r.isSelected ? span('▎', tok.accentPrimary, { bold: true, restoreBgHex: rowBg }) : ' ';
    const colsStr = opts.headers.map((h, i) => {
      const cell = r.cells[i] || { text: '' };
      const clipped = clipText(cell.text, h.width);
      const padded = h.align === 'right'
        ? ' '.repeat(Math.max(0, h.width - displayWidth(clipped))) + clipped
        : padEndDisplay(clipped, h.width);
      const color = cell.tone ? toneHex(tok, cell.tone) : (r.isSelected ? tok.selectionFg : tok.textPrimary);
      return span(padded, color, { bold: cell.bold || r.isSelected, restoreBgHex: rowBg });
    }).join(' ');
    out.push(surfaceSlice(`  ${marker} ${colsStr}`, opts.width, rowBg));
  }
  return out;
}

/** LogViewer — bounded scrollable log presentation preserving category & timestamp alignment. */
export function renderLogViewer(
  entries: Array<{ timestamp: string; category: string; text: string }>,
  width: number,
  maxLines: number,
  bgHex: string
): string[] {
  const tok = activeTokens();
  const visible = entries.slice(-Math.max(1, maxLines));
  return visible.map(e => {
    const catTone: StatusTone =
      e.category === 'ERROR' ? 'error' :
      e.category === 'WARNING' ? 'warning' :
      e.category === 'SUCCESS' ? 'success' :
      e.category === 'AI' || e.category === 'MODEL' ? 'accent' : 'info';
    const textW = Math.max(12, width - 24);
    return surfaceSlice(
      `  ${span(e.timestamp, tok.textMuted, { restoreBgHex: bgHex })}  ${span(padEndDisplay(e.category, 8), toneHex(tok, catTone), { restoreBgHex: bgHex })}  ${span(clipText(e.text, textW), tok.textPrimary, { restoreBgHex: bgHex })}`,
      width,
      bgHex
    );
  });
}

/** EmptyState, ErrorState, LoadingState, KeyboardHints, StatusBar, ModalDialog. */
export function renderTuiEmptyState(title: string, hint: string, width: number, bgHex: string): string[] {
  const tok = activeTokens();
  const ic = icons();
  return [
    '',
    `  ${span(`${ic.pending} ${clipText(title, Math.max(12, width - 6))}`, tok.textSecondary, { bold: true, restoreBgHex: bgHex })}`,
    ...wrapText(hint, Math.max(16, width - 6)).map(l => `    ${span(l, tok.textMuted, { restoreBgHex: bgHex })}`)
  ];
}

export function renderTuiErrorState(title: string, detail: string, remediation: string | undefined, width: number, bgHex: string): string[] {
  const tok = activeTokens();
  const ic = icons();
  const out = [
    `  ${span(`${ic.failure} ${clipText(title, Math.max(12, width - 6))}`, tok.statusError, { bold: true, restoreBgHex: bgHex })}`,
    ...wrapText(detail, Math.max(16, width - 6)).map(l => `    ${span(l, tok.textPrimary, { restoreBgHex: bgHex })}`)
  ];
  if (remediation) {
    out.push(...wrapText(`Fix: ${remediation}`, Math.max(16, width - 6)).map(l => `    ${span(l, tok.textMuted, { restoreBgHex: bgHex })}`));
  }
  return out;
}

export function renderTuiLoadingState(label: string, tick: number, width: number, bgHex: string, reducedMotion = false): string[] {
  const tok = activeTokens();
  const spin = renderSpinnerFrame(tick, reducedMotion);
  return [
    `  ${span(`${spin} ${clipText(label, Math.max(12, width - 6))}`, tok.accentPrimary, { bold: true, restoreBgHex: bgHex })}`,
    `  ${renderTuiProgressBar({ width: Math.min(36, Math.max(12, width - 6)), tick, reducedMotion, bgHex })}`
  ];
}

export function renderTuiKeyboardHints(hints: Array<[string, string]>, cols: number, rightText?: string, bgHex?: string): string {
  const tok = activeTokens();
  const bg = bgHex ?? tok.sidebarBg;
  const maxItems = cols < 96 ? 4 : hints.length;
  const left = '  ' + hints.slice(0, maxItems)
    .map(([k, l]) => `${span(k, tok.accentSecondary, { bold: true, restoreBgHex: bg })} ${span(l, tok.textMuted, { restoreBgHex: bg })}`)
    .join(span(' · ', tok.borderStandard, { restoreBgHex: bg }));
  const right = rightText ? `${span(rightText, tok.textDisabled, { restoreBgHex: bg })}  ` : '';
  const pad = Math.max(1, cols - displayWidth(left) - displayWidth(right));
  return surfaceSlice(left + ' '.repeat(pad) + right, cols, bg);
}

export function renderStatusBar(leftParts: string[], rightParts: string[], cols: number, bgHex?: string): string {
  const tok = activeTokens();
  const bg = bgHex ?? tok.sidebarBg;
  const left = `  ${leftParts.join('  ')}`;
  const right = `${rightParts.join('  ')}  `;
  const pad = Math.max(1, cols - displayWidth(left) - displayWidth(right));
  return surfaceSlice(left + ' '.repeat(pad) + right, cols, bg);
}

export function renderModalDialog(opts: {
  title: string;
  bodyLines: string[];
  footerHint?: string;
  width: number;
}): string[] {
  const tok = activeTokens();
  const ic = icons();
  const elev = tok.surfaceElevated;
  const border = tok.borderFocused;
  const boxW = Math.max(36, opts.width);
  const titleSpan = ` ${span(opts.title, tok.textPrimary, { bold: true, restoreBgHex: elev })} `;
  const closeSpan = ` ${span('Esc', tok.textMuted, { restoreBgHex: elev })} `;
  const topDashes = Math.max(1, boxW - 3 - displayWidth(titleSpan) - displayWidth(closeSpan));

  const out: string[] = [
    surfaceSlice(
      span(`${ic.tl}${ic.hRule}`, border, { restoreBgHex: elev }) +
      titleSpan +
      span(ic.hRule.repeat(topDashes), border, { restoreBgHex: elev }) +
      closeSpan +
      span(ic.tr, border, { restoreBgHex: elev }),
      boxW,
      elev
    )
  ];

  const innerW = Math.max(10, boxW - 4);
  for (const line of opts.bodyLines) {
    out.push(
      surfaceSlice(
        span(ic.vRule, border, { restoreBgHex: elev }) + ' ' +
        surfaceSlice(line, innerW, elev) + ' ' +
        span(ic.vRule, border, { restoreBgHex: elev }),
        boxW,
        elev
      )
    );
  }
  if (opts.footerHint) {
    out.push(
      surfaceSlice(
        span(ic.vRule, border, { restoreBgHex: elev }) + ' ' +
        surfaceSlice(span(clipText(opts.footerHint, innerW), tok.textMuted, { restoreBgHex: elev }), innerW, elev) + ' ' +
        span(ic.vRule, border, { restoreBgHex: elev }),
        boxW,
        elev
      )
    );
  }
  out.push(
    surfaceSlice(span(`${ic.bl}${ic.hRule.repeat(Math.max(1, boxW - 2))}${ic.br}`, border, { restoreBgHex: elev }), boxW, elev)
  );
  return out;
}
