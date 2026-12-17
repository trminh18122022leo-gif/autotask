/** 5-Region Full-Screen Persistent TUI Compositor (Header, Sidebar, Workspace, Inspector, Command Input, Footer).
 * Deterministic renderer verified across 80×24, 100×30, 120×35, 160×45, and 200×55 terminal dimensions.
 */
import { THEME_META, activeTokens, theme } from '../themes.js';
import { icons } from '../design-system/capabilities.js';
import { clipText, displayWidth, padEndDisplay } from '../layout/responsive.js';
import { getRoutePlan } from '../../model-center/routing.js';
import { formatTokenShort } from '../../model-center/quota-checker.js';
import { PRODUCT_VERSION } from '../components/primitives.js';
import {
  PanelMemoCache,
  buildScrollbar,
  fitBox,
  joinPanelsHorizontal,
  span,
  surfaceSlice
} from './screen.js';
import { KNOWN_REPL_COMMANDS, TUI_NAV_ITEMS, type TuiState } from './types.js';
import { renderCenterWorkspaceContent } from './views/workspace-views.js';
import { renderModelStudioScreen } from './views/model-studio.js';
import { renderLiveRunMultiview } from './views/live-run-view.js';

const panelMemo = new PanelMemoCache();

export function clearLayoutMemo(): void {
  panelMemo.clear();
}

export interface RenderedTuiFrame {
  lines: string[];
  cursorPos?: { row: number; col: number };
  workspaceViewportHeight: number;
  workspaceTotalLines: number;
}

export function getCommandSuggestion(buffer: string): { cmd: string; hint: string } | null {
  const q = buffer.trim().toLowerCase();
  if (!q) return null;
  return KNOWN_REPL_COMMANDS.find(c => c.cmd.startsWith(q) && c.cmd !== q) || null;
}

function renderHeader(state: TuiState, cols: number): string[] {
  const tok = activeTokens();
  const ic = icons();
  const bg = tok.sidebarBg;
  const navMeta = TUI_NAV_ITEMS.find(n => n.id === state.activeNav);
  const screenName = state.liveRun.active
    ? (state.liveRun.running ? 'Live Run · Running' : 'Live Run · Completed')
    : state.modelStudio.active
      ? 'Model Studio'
      : state.accountSelector.active
        ? 'Account & URL Setup'
        : (navMeta?.label || 'Overview');
  const curTheme = THEME_META[theme().theme] || THEME_META['obsidian-night'];

  const left =
    `  ${span('AutoTask AI', tok.textPrimary, { bold: true, restoreBgHex: bg })}` +
    `${span(` ${ic.nav} `, tok.borderFocused, { restoreBgHex: bg })}` +
    `${span(screenName, tok.accentSecondary, { restoreBgHex: bg })}` +
    (cols >= 100 ? `  ${span(PRODUCT_VERSION, tok.textMuted, { restoreBgHex: bg })}` : '');

  const acctText = state.activeAccountId || 'guest';
  const authDot = state.isLoggedIn
    ? span(`${ic.active} `, tok.statusSuccess, { restoreBgHex: bg })
    : span(`${ic.pending} `, tok.statusWarning, { restoreBgHex: bg });
  const right =
    `${authDot}${span(clipText(acctText, 16), tok.textSecondary, { restoreBgHex: bg })}` +
    (cols >= 100 ? `${span(' · ', tok.borderStandard, { restoreBgHex: bg })}${span(curTheme.displayName, tok.textMuted, { restoreBgHex: bg })}` : '') +
    '  ';

  const pad = Math.max(2, cols - displayWidth(left) - displayWidth(right));
  const row1 = surfaceSlice(left + ' '.repeat(pad) + right, cols, bg);
  const row2 = surfaceSlice(span(ic.hRule.repeat(cols), tok.borderSubtle, { restoreBgHex: tok.bg }), cols, tok.bg);
  return [row1, row2];
}

function renderSidebar(state: TuiState, width: number, height: number): string[] {
  const tok = activeTokens();
  const ic = icons();
  const bg = tok.sidebarBg;
  const focused = state.focus === 'sidebar' && !state.accountSelector.active && !state.modelStudio.active && !state.liveRun.running && !state.palette.open && !state.helpOpen;
  const lines: string[] = [];

  let lastGroup = '';
  TUI_NAV_ITEMS.forEach((item, idx) => {
    if (item.group !== lastGroup) {
      if (lastGroup) lines.push('');
      lastGroup = item.group;
      lines.push(`  ${span(item.group, tok.textMuted, { bold: true, restoreBgHex: bg })}`);
    }
    const isActive = item.id === state.activeNav && !state.accountSelector.active && !state.modelStudio.active;
    const isCursor = focused && idx === state.sidebarIdx;
    const rowBg = isCursor ? tok.selectionBg : (isActive ? tok.surfacePrimary : bg);
    const bar = isCursor || isActive
      ? span('▎', focused && isCursor ? tok.accentPrimary : tok.borderFocused, { bold: true, restoreBgHex: rowBg })
      : ' ';
    const labelText = clipText(item.label, Math.max(8, width - 8));
    const keyTag = span(item.shortcut, isCursor ? tok.accentSecondary : tok.textDisabled, { restoreBgHex: rowBg });
    const leftPart = `${bar} ${span(labelText, isCursor ? tok.selectionFg : (isActive ? tok.textPrimary : tok.textSecondary), { bold: isActive || isCursor, restoreBgHex: rowBg })}`;
    const pad = Math.max(1, width - displayWidth(leftPart) - displayWidth(keyTag) - 2);
    lines.push(surfaceSlice(`${leftPart}${' '.repeat(pad)}${keyTag} `, width, rowBg));
  });

  return fitBox(lines, width, height, bg);
}

/** Compact single-line horizontal nav strip used on narrow 80–99 col screens so Center Workspace gets full width. */
function renderCompactNavStrip(state: TuiState, cols: number): string {
  const tok = activeTokens();
  const bg = tok.sidebarBg;
  const parts = TUI_NAV_ITEMS.map(item => {
    const isActive = item.id === state.activeNav;
    return isActive
      ? span(` ${item.shortcut}:${item.shortLabel} `, tok.selectionFg, { bold: true, bgHex: tok.selectionBg, restoreBgHex: bg })
      : span(`${item.shortcut}:${item.shortLabel}`, tok.textMuted, { restoreBgHex: bg });
  });
  return surfaceSlice(`  ${parts.join(' ')}`, cols, bg);
}

function renderInspector(state: TuiState, width: number, height: number): string[] {
  const tok = activeTokens();
  const ic = icons();
  const bg = tok.sidebarBg;
  const db = state.data.profilesDb;
  const route = getRoutePlan(db);
  const activeProf = route.primary ? db.profiles[route.primary] : undefined;
  const tel = state.data.telemetry;
  const readySlots = tel.filter(t => t.cooldownRemainingMs === 0).length;
  const reqObs = tel.reduce((s, t) => s + t.usedRpdToday, 0);
  const tokObs = tel.reduce((s, t) => s + t.usedTokensToday, 0);
  const valW = Math.max(10, width - 4);

  const lines: string[] = [];
  const block = (title: string) => {
    if (lines.length > 0) lines.push('');
    lines.push(`  ${span(title, tok.textMuted, { bold: true, restoreBgHex: bg })}`);
  };

  block('Model');
  const modelName = state.modelOverride || activeProf?.model || 'Not configured';
  const providerName = activeProf?.provider ? activeProf.provider.toUpperCase() : '—';
  lines.push(`  ${span(clipText(modelName, valW), tok.textPrimary, { bold: true, restoreBgHex: bg })}`);
  lines.push(`  ${span(clipText(`${providerName} · ${route.primary || 'auto'}`, valW), tok.textMuted, { restoreBgHex: bg })}`);

  block('Key pool & usage');
  lines.push(`  ${span('API keys', tok.textMuted, { restoreBgHex: bg })}    ${span(String(state.data.totalKeySlots), tok.textPrimary, { restoreBgHex: bg })}`);
  lines.push(`  ${span('Slots', tok.textMuted, { restoreBgHex: bg })}       ${span(tel.length > 0 ? `${readySlots}/${tel.length} ready` : 'No traffic yet', tel.length > 0 && readySlots === 0 ? tok.statusWarning : tok.statusSuccess, { restoreBgHex: bg })}`);
  lines.push(`  ${span('Observed', tok.textMuted, { restoreBgHex: bg })}    ${span(`${reqObs} req · ${formatTokenShort(tokObs)}`, tok.accentSecondary, { restoreBgHex: bg })}`);

  block('Quota status');
  if (state.quota.measuring) {
    lines.push(`  ${span(`${ic.processing} Measuring live...`, tok.accentPrimary, { restoreBgHex: bg })}`);
  } else if (state.quota.lastReport) {
    const rep = state.quota.lastReport;
    const avail = rep.profiles.reduce((s, p) => s + p.results.filter(r => r.state === 'AVAILABLE').length, 0);
    const total = rep.profiles.reduce((s, p) => s + p.results.length, 0);
    lines.push(`  ${span(`${ic.success} ${avail}/${total} available`, tok.statusSuccess, { restoreBgHex: bg })}`);
    lines.push(`  ${span(clipText(rep.nextResetInText ? `Reset in ${rep.nextResetInText}` : rep.vietnamResetTimeText, valW), tok.textMuted, { restoreBgHex: bg })}`);
    if (rep.sharedProjectSuspected) {
      lines.push(`  ${span(`${ic.warning} Shared scope`, tok.statusWarning, { restoreBgHex: bg })}`);
    }
  } else {
    lines.push(`  ${span(`${ic.pending} Not measured`, tok.textMuted, { restoreBgHex: bg })}`);
  }

  block('Session & browser');
  lines.push(`  ${span('Account', tok.textMuted, { restoreBgHex: bg })}     ${span(clipText(state.activeAccountId || 'guest', Math.max(8, width - 15)), tok.textPrimary, { restoreBgHex: bg })}`);
  lines.push(`  ${span('Auth', tok.textMuted, { restoreBgHex: bg })}        ${span(state.isLoggedIn ? `${ic.success} Signed in` : `${ic.pending} Pending`, state.isLoggedIn ? tok.statusSuccess : tok.statusWarning, { restoreBgHex: bg })}`);
  lines.push(`  ${span('Browser', tok.textMuted, { restoreBgHex: bg })}     ${span(state.browserOpen ? `${ic.active} Open` : `${ic.pending} Idle`, state.browserOpen ? tok.statusSuccess : tok.textMuted, { restoreBgHex: bg })}`);
  lines.push(`  ${span(clipText(state.targetWebUrl, valW), tok.textMuted, { restoreBgHex: bg })}`);

  return fitBox(lines, width, height, bg);
}

function renderCommandInput(state: TuiState, cols: number): { lines: string[]; cursorCol?: number } {
  const tok = activeTokens();
  const ic = icons();
  const isFocused = state.focus === 'input' && !state.accountSelector.active && !state.modelStudio.active && !state.liveRun.running && !state.palette.open && !state.helpOpen;
  const borderHex = isFocused ? tok.borderFocused : tok.borderSubtle;
  const inputBg = tok.surfaceElevated;

  const statusTag = state.statusMessage
    ? ` ${span(clipText(state.statusMessage.text, Math.max(16, Math.floor(cols * 0.45))), state.statusMessage.tone === 'error' ? tok.statusError : state.statusMessage.tone === 'warning' ? tok.statusWarning : state.statusMessage.tone === 'success' ? tok.statusSuccess : tok.textMuted, { restoreBgHex: tok.bg })} `
    : '';
  const topLabel = isFocused
    ? ` ${span('Command input', tok.accentPrimary, { bold: true, restoreBgHex: tok.bg })} `
    : ` ${span('Command (/ to focus)', tok.textMuted, { restoreBgHex: tok.bg })} `;
  const fillW = Math.max(1, cols - displayWidth(topLabel) - displayWidth(statusTag));
  const line1 = surfaceSlice(topLabel + span(ic.hRule.repeat(fillW), borderHex, { restoreBgHex: tok.bg }) + statusTag, cols, tok.bg);

  const prefix = `  ${span(ic.nav, isFocused ? tok.accentPrimary : tok.textMuted, { bold: isFocused, restoreBgHex: inputBg })} `;
  const prefixW = 4;
  const availW = Math.max(12, cols - prefixW - 2);
  let body: string;
  let cursorCol: number | undefined;

  if (!state.inputBuffer) {
    const placeholder = state.liveRun.running
      ? 'Live run in progress — ↑↓/PgUp/PgDn scroll · f follow · m split/full · Ctrl+C stop'
      : isFocused
        ? 'Type command (quota, switch, login, model, theme, help) or natural-language task...'
        : 'Press / or Tab to enter a command or task prompt...';
    body = span(clipText(placeholder, availW), tok.textMuted, { restoreBgHex: inputBg });
    if (isFocused) cursorCol = prefixW + 1;
  } else {
    const buf = state.inputBuffer;
    const suggestion = getCommandSuggestion(buf);
    const ghost = suggestion ? suggestion.cmd.slice(buf.trim().length) : '';
    const ghostHint = suggestion && cols >= 100 ? `  · ${suggestion.hint}` : '';
    const visibleBuf = displayWidth(buf) > availW ? clipText(buf, availW) : buf;
    const remW = Math.max(0, availW - displayWidth(visibleBuf));
    const ghostText = remW > 2 && ghost ? clipText(ghost + ghostHint, remW) : '';
    body =
      span(visibleBuf, tok.textPrimary, { restoreBgHex: inputBg }) +
      (ghostText ? span(ghostText, tok.textDisabled, { restoreBgHex: inputBg }) : '');
    if (isFocused) {
      const beforeCursor = buf.slice(0, state.inputCursor);
      cursorCol = Math.min(cols - 1, prefixW + 1 + displayWidth(beforeCursor));
    }
  }

  const line2 = surfaceSlice(`${prefix}${body}`, cols, inputBg);
  return { lines: [line1, line2], cursorCol };
}

function renderFooter(state: TuiState, cols: number): string {
  const tok = activeTokens();
  const bg = tok.sidebarBg;
  const hints: Array<[string, string]> = state.liveRun.active
    ? (state.liveRun.running
        ? [['↑↓/PgUp', 'Scroll'], ['f', 'Auto-follow'], ['m', 'Split/Full'], ['Ctrl+C', 'Stop']]
        : [['↑↓/PgUp', 'Scroll'], ['f', 'Follow'], ['m', 'Split/Full'], ['/', 'Command'], ['c', 'Close'], ['Ctrl+K', 'Palette']])
    : state.modelStudio.active
      ? [['↑↓', 'Select'], ['Tab', 'Search/Cat/List'], ['←→', 'Category'], ['Enter', 'Confirm'], ['k', 'API key'], ['a', 'Add key'], ['Esc', 'Cancel']]
      : state.accountSelector.active
        ? [['↑↓', 'Select'], ['Enter', 'Confirm'], ['1-9', 'Pick'], ['n', 'Add'], ['g', 'Guest'], ['Esc', 'Back']]
        : state.focus === 'input'
          ? [['Enter', 'Run'], ['Tab', 'Complete/Next'], ['↑↓', 'History'], ['Esc', 'Unfocus'], ['Ctrl+C', 'Exit']]
          : state.activeNav === 'quota'
            ? [['r', 'Measure'], ['a', 'Full scan'], ['f', 'Filter'], ['Enter', 'Detail'], ['Tab', 'Focus'], ['Ctrl+K', 'Palette']]
            : [['Tab', 'Focus'], ['↑↓', 'Navigate'], ['Enter', 'Open'], ['/', 'Command'], ['Ctrl+K', 'Palette'], ['?', 'Help']];

  const compactHints = cols < 96 ? hints.slice(0, 4) : hints;
  const left = '  ' + compactHints
    .map(([k, l]) => `${span(k, tok.accentSecondary, { bold: true, restoreBgHex: bg })} ${span(l, tok.textMuted, { restoreBgHex: bg })}`)
    .join(span(' · ', tok.borderStandard, { restoreBgHex: bg }));
  const right = `${span(`${cols}c`, tok.textDisabled, { restoreBgHex: bg })}  `;
  const pad = Math.max(1, cols - displayWidth(left) - displayWidth(right));
  return surfaceSlice(left + ' '.repeat(pad) + right, cols, bg);
}

/** Composites a centered floating overlay (Command Palette or Help) without losing underlying screen geometry. */
function applyCenteredOverlay(
  baseLines: string[],
  title: string,
  overlayBody: string[],
  cols: number,
  rows: number
): string[] {
  const tok = activeTokens();
  const ic = icons();
  const boxW = Math.min(cols - 6, Math.max(46, Math.min(76, Math.floor(cols * 0.72))));
  const maxBodyH = Math.max(4, rows - 8);
  const clippedBody = overlayBody.slice(0, maxBodyH);
  const boxH = clippedBody.length + 4;
  const startRow = Math.max(2, Math.floor((rows - boxH) / 2));
  const startCol = Math.max(2, Math.floor((cols - boxW) / 2));
  const elev = tok.surfaceElevated;
  const border = tok.borderFocused;

  const titleSpan = ` ${span(title, tok.textPrimary, { bold: true, restoreBgHex: elev })} `;
  const closeSpan = ` ${span('Esc', tok.textMuted, { restoreBgHex: elev })} `;
  const topDashes = Math.max(1, boxW - 3 - displayWidth(titleSpan) - displayWidth(closeSpan));

  const cardRows: string[] = [
    surfaceSlice(
      span(`${ic.tl}${ic.hRule}`, border, { restoreBgHex: elev }) +
      titleSpan +
      span(ic.hRule.repeat(topDashes), border, { restoreBgHex: elev }) +
      closeSpan +
      span(ic.tr, border, { restoreBgHex: elev }),
      boxW,
      elev
    ),
    surfaceSlice(span(`${ic.vRule}${' '.repeat(boxW - 2)}${ic.vRule}`, border, { restoreBgHex: elev }), boxW, elev),
    ...clippedBody.map(line =>
      surfaceSlice(
        span(`${ic.vRule} `, border, { restoreBgHex: elev }) +
        surfaceSlice(line, boxW - 4, elev) +
        span(` ${ic.vRule}`, border, { restoreBgHex: elev }),
        boxW,
        elev
      )
    ),
    surfaceSlice(span(`${ic.bl}${ic.hRule.repeat(boxW - 2)}${ic.br}`, border, { restoreBgHex: elev }), boxW, elev)
  ];

  const out = [...baseLines];
  const leftPad = ' '.repeat(startCol);
  const rightPadW = Math.max(0, cols - startCol - boxW);
  for (let i = 0; i < cardRows.length; i++) {
    const r = startRow + i;
    if (r >= 0 && r < out.length) {
      out[r] = surfaceSlice(leftPad + cardRows[i] + ' '.repeat(rightPadW), cols, tok.bg);
    }
  }
  return out;
}

/** Pure deterministic frame compositor — outputs EXACTLY `rows` lines × `cols` visible columns. */
export function renderTuiFrame(state: TuiState, cols: number, rows: number): RenderedTuiFrame {
  const safeCols = Math.max(60, cols);
  const safeRows = Math.max(18, rows);
  const tok = activeTokens();
  const ic = icons();

  const headerLines = renderHeader(state, safeCols); // 2 lines
  const showSidebar = safeCols >= 100;
  const showInspector = safeCols >= 120 && !state.modelStudio.active && !state.liveRun.active;
  const compactNavLines = showSidebar ? [] : [renderCompactNavStrip(state, safeCols)];
  const cmd = renderCommandInput(state, safeCols); // 2 lines
  const footerLine = renderFooter(state, safeCols); // 1 line

  const bodyHeight = Math.max(6, safeRows - headerLines.length - compactNavLines.length - cmd.lines.length - 1);
  const sidebarW = showSidebar ? (safeCols >= 140 ? 24 : 21) : 0;
  const inspectorW = showInspector ? (safeCols >= 160 ? 36 : 30) : 0;
  const dividers = (showSidebar ? 1 : 0) + (showInspector ? 1 : 0);
  const centerW = Math.max(36, safeCols - sidebarW - inspectorW - dividers);

  const themeKey = `${theme().theme}|${process.env.NO_COLOR || ''}|${process.env.FORCE_COLOR || ''}|${process.env.AUTOTASK_ASCII || ''}`;
  const sidebarLines = showSidebar
    ? panelMemo.getOrCompute(
        'sidebar',
        `${themeKey}|${sidebarW}x${bodyHeight}|${state.activeNav}|${state.sidebarIdx}|${state.focus}|${state.accountSelector.active}|${state.modelStudio.active}|${state.liveRun.active}|${state.liveRun.running}|${state.palette.open}|${state.helpOpen}`,
        () => renderSidebar(state, sidebarW, bodyHeight)
      )
    : [];

  let centerPanelLines: string[];
  let workspaceTotalLines = bodyHeight;
  let workspaceViewportHeight = bodyHeight;

  if (state.liveRun.active) {
    // Dedicated full-width Live Execution Multiview (Left Live Stream + Right Live Telemetry & Result Panel)
    const liveRes = renderLiveRunMultiview(state, centerW, bodyHeight);
    centerPanelLines = liveRes.lines;
    workspaceTotalLines = liveRes.totalStreamLines;
    workspaceViewportHeight = liveRes.viewportHeight;
    if (state.liveRun.autoFollow) {
      state.liveRun.scrollOffset = liveRes.effectiveScroll;
    }
  } else if (state.modelStudio.active) {
    // Dedicated full-width Split-Pane Model Studio (owns Center + Right area)
    const studioRes = renderModelStudioScreen(state, centerW, bodyHeight);
    centerPanelLines = studioRes.lines;
    workspaceTotalLines = bodyHeight;
  } else {
    const contentW = Math.max(34, centerW - 1); // 1 column reserved for scrollbar
    const allCenterLines = renderCenterWorkspaceContent(state, contentW, tok.bg);
    workspaceTotalLines = allCenterLines.length;
    const maxScroll = Math.max(0, allCenterLines.length - bodyHeight);
    const scroll = Math.max(0, Math.min(maxScroll, state.workspaceScroll));
    const visibleCenter = fitBox(allCenterLines.slice(scroll, scroll + bodyHeight), contentW, bodyHeight, tok.bg);
    const scrollbar = buildScrollbar(allCenterLines.length, bodyHeight, scroll, tok.borderSubtle, tok.borderFocused, tok.bg);
    centerPanelLines = joinPanelsHorizontal(
      [
        { lines: visibleCenter, width: contentW },
        { lines: scrollbar, width: 1 }
      ],
      bodyHeight
    );
  }

  const bodyPanels: Array<{ lines: string[]; width: number }> = [];
  if (showSidebar) bodyPanels.push({ lines: sidebarLines, width: sidebarW });
  bodyPanels.push({ lines: centerPanelLines, width: centerW });
  if (showInspector) {
    const inspFingerprint = `${themeKey}|${inspectorW}x${bodyHeight}|${state.modelOverride || ''}|${state.profileOverride || ''}|${state.activeAccountId || ''}|${state.isLoggedIn}|${state.browserOpen}|${state.targetWebUrl}|${state.data.totalKeySlots}|${state.data.telemetry.length}|${state.quota.measuring}|${state.quota.lastReport?.checkedAt || ''}`;
    const inspLines = panelMemo.getOrCompute('inspector', inspFingerprint, () => renderInspector(state, inspectorW, bodyHeight));
    bodyPanels.push({ lines: inspLines, width: inspectorW });
  }

  const bodyLines = joinPanelsHorizontal(bodyPanels, bodyHeight, ic.vRule, tok.borderSubtle, tok.bg);

  let frame = [
    ...headerLines,
    ...compactNavLines,
    ...bodyLines,
    ...cmd.lines,
    footerLine
  ].slice(0, safeRows);

  while (frame.length < safeRows) {
    frame.push(surfaceSlice('', safeCols, tok.bg));
  }

  // Command Palette overlay (Ctrl+K)
  if (state.palette.open) {
    const q = state.palette.query.trim().toLowerCase();
    const matches = [
      ...TUI_NAV_ITEMS.map(n => ({ id: `nav:${n.id}`, label: `${n.group} · ${n.label}`, hint: n.description })),
      ...KNOWN_REPL_COMMANDS.map(c => ({ id: `cmd:${c.cmd}`, label: c.cmd, hint: c.hint }))
    ].filter(x => !q || x.label.toLowerCase().includes(q) || x.hint.toLowerCase().includes(q));

    const pBody: string[] = [
      `${span(`${ic.nav} `, tok.accentPrimary, { bold: true, restoreBgHex: tok.surfaceElevated })}${state.palette.query ? span(state.palette.query, tok.textPrimary, { restoreBgHex: tok.surfaceElevated }) : span('Search views or existing commands...', tok.textMuted, { restoreBgHex: tok.surfaceElevated })}`,
      span(ic.hRule.repeat(60), tok.borderSubtle, { restoreBgHex: tok.surfaceElevated })
    ];
    const sel = Math.max(0, Math.min(Math.max(0, matches.length - 1), state.palette.selectedIdx));
    matches.slice(0, 10).forEach((m, idx) => {
      const isSel = idx === sel;
      const bg = isSel ? tok.selectionBg : tok.surfaceElevated;
      pBody.push(
        surfaceSlice(
          `${isSel ? span(` ${ic.pointer} `, tok.accentPrimary, { bold: true, restoreBgHex: bg }) : '   '}${span(padEndDisplay(clipText(m.label, 24), 24), isSel ? tok.selectionFg : tok.textPrimary, { bold: isSel, restoreBgHex: bg })} ${span(clipText(m.hint, 36), tok.textMuted, { restoreBgHex: bg })}`,
          68,
          bg
        )
      );
    });
    if (matches.length === 0) {
      pBody.push(span('  No matching commands.', tok.textMuted, { restoreBgHex: tok.surfaceElevated }));
    }
    frame = applyCenteredOverlay(frame, 'Command Palette', pBody, safeCols, safeRows);
  } else if (state.helpOpen) {
    const hBody: string[] = [
      span('Navigation & Focus', tok.accentSecondary, { bold: true, restoreBgHex: tok.surfaceElevated }),
      '  Tab / Shift+Tab    Cycle focus: Sidebar · Workspace · Command Input',
      '  ↑↓ / j k           Navigate items or scroll content',
      '  PgUp / PgDn        Page scroll inside active workspace',
      '  1–9, 0, d          Jump directly to sidebar section (when not typing)',
      '  /                  Focus Command Input bar',
      '  Ctrl+K             Open Command Palette (search views & commands)',
      '  Esc / Ctrl+C       Close overlay, unfocus input, or exit cleanly',
      '',
      span('Existing REPL Commands (typed in Command Input)', tok.accentSecondary, { bold: true, restoreBgHex: tok.surfaceElevated }),
      '  quota | quota full | quota watch | key stats   Live quota inspection',
      '  switch | login | account add/list/forget       Account & URL control',
      '  model | models | key | key add                 Model & key-pool control',
      '  theme <name> | logs | playbooks | status | close | exit'
    ];
    frame = applyCenteredOverlay(frame, 'Keyboard Shortcuts & Commands', hBody, safeCols, safeRows);
  }

  const inputRowIdx = headerLines.length + compactNavLines.length + bodyHeight + 2; // 1-based terminal row for line2 of command input
  let cursorPos: { row: number; col: number } | undefined;
  if (state.modelStudio.active && state.modelStudio.focusZone === 'search' && !state.palette.open && !state.helpOpen) {
    const searchRow = headerLines.length + compactNavLines.length + 3;
    const searchCol = (showSidebar ? sidebarW + 1 : 0) + 11 + displayWidth(state.modelStudio.searchQuery);
    cursorPos = { row: searchRow, col: Math.min(safeCols - 2, searchCol) };
  } else if (cmd.cursorCol && !state.palette.open && !state.helpOpen && !state.accountSelector.active && !state.modelStudio.active && !state.liveRun.running) {
    cursorPos = { row: inputRowIdx, col: cmd.cursorCol };
  }

  return {
    lines: frame,
    cursorPos,
    workspaceViewportHeight,
    workspaceTotalLines
  };
}
