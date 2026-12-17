/** AutoTask AI — Live Execution Multiview (Split-Pane Terminal Execution View).
 * Keeps the user inside Command Deck while runAgentLoop / account.login executes,
 * rendering a side-by-side Live Execution Stream (left) and Live Telemetry & Result Inspector (right).
 */
import { activeTokens, theme } from '../../themes.js';
import { icons } from '../../design-system/capabilities.js';
import { clipText, displayWidth, padEndDisplay, wrapText } from '../../layout/responsive.js';
import { formatTokenShort } from '../../../model-center/quota-checker.js';
import { getRoutePlan } from '../../../model-center/routing.js';
import {
  buildScrollbar,
  fitBox,
  joinPanelsHorizontal,
  span,
  surfaceSlice
} from '../screen.js';
import {
  renderSpinnerFrame,
  renderTuiProgressBar,
  type StatusTone
} from '../components.js';
import { sanitizeMultiviewText } from '../live-capture.js';
import type { LiveLineKind, TuiState } from '../types.js';

export interface RenderedLiveRunView {
  lines: string[];
  totalStreamLines: number;
  viewportHeight: number;
  effectiveScroll: number;
}

function formatDuration(ms: number): string {
  const sec = Math.max(0, ms) / 1000;
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const m = Math.floor(sec / 60);
  const rem = Math.floor(sec - m * 60);
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function lineVisual(kind: LiveLineKind): { tag: string; tone: StatusTone } {
  switch (kind) {
    case 'step': return { tag: 'STEP', tone: 'accent' };
    case 'model': return { tag: 'MODEL', tone: 'info' };
    case 'rotate': return { tag: 'ROTATE', tone: 'info' };
    case 'failover': return { tag: 'FAILOVER', tone: 'warning' };
    case 'action': return { tag: 'ACTION', tone: 'accent' };
    case 'observation': return { tag: 'OBS', tone: 'success' };
    case 'thought': return { tag: 'PLAN', tone: 'muted' };
    case 'math': return { tag: 'MATH', tone: 'info' };
    case 'progress': return { tag: 'DOM', tone: 'success' };
    case 'result': return { tag: 'RESULT', tone: 'success' };
    case 'error': return { tag: 'ERROR', tone: 'error' };
    default: return { tag: 'LOG', tone: 'muted' };
  }
}

function toneToHex(tone: StatusTone): string {
  const tok = activeTokens();
  switch (tone) {
    case 'success': return tok.statusSuccess;
    case 'warning': return tok.statusWarning;
    case 'error': return tok.statusError;
    case 'info': return tok.accentSecondary;
    case 'accent': return tok.accentPrimary;
    default: return tok.textMuted;
  }
}

function statusBadgeForRun(state: TuiState): { label: string; hex: string } {
  const tok = activeTokens();
  const ic = icons();
  const lr = state.liveRun;
  if (lr.running) {
    const spin = renderSpinnerFrame(lr.tick, theme().animations === false);
    return { label: `${spin} Running`, hex: tok.accentPrimary };
  }
  const st = (lr.resultStatus || 'DONE').toUpperCase();
  if (st === 'DONE') return { label: `${ic.success} DONE`, hex: tok.statusSuccess };
  if (st === 'FAILED' || st === 'ERROR') return { label: `${ic.failure} ${st}`, hex: tok.statusError };
  return { label: `${ic.warning} ${st}`, hex: tok.statusWarning };
}

function buildWrappedStreamLines(state: TuiState, contentW: number, bgHex: string): string[] {
  const tok = activeTokens();
  const ic = icons();
  const lr = state.liveRun;
  const out: string[] = [];

  if (lr.lines.length === 0) {
    const spin = renderSpinnerFrame(lr.tick, theme().animations === false);
    out.push('');
    out.push(`  ${span(lr.running ? `${spin} Initializing ${lr.kind === 'login' ? 'authentication' : 'autonomous agent'}...` : `${ic.pending} No execution output recorded.`, lr.running ? tok.accentPrimary : tok.textMuted, { restoreBgHex: bgHex })}`);
    return out;
  }

  const tagW = 8;
  const showTime = contentW >= 54;
  const prefixW = (showTime ? 10 : 2) + tagW + 2;
  const textW = Math.max(16, contentW - prefixW - 2);

  for (const item of lr.lines) {
    const vis = lineVisual(item.kind);
    const tagHex = toneToHex(vis.tone);
    const wrapped = wrapText(item.text, textW);
    const textHex =
      item.kind === 'error' ? tok.statusError :
      item.kind === 'failover' ? tok.statusWarning :
      item.kind === 'step' || item.kind === 'result' ? tok.textPrimary :
      item.kind === 'thought' ? tok.textMuted :
      tok.textSecondary;

    wrapped.forEach((wl, idx) => {
      if (idx === 0) {
        const tsPart = showTime ? `${span(item.timestamp, tok.textDisabled, { restoreBgHex: bgHex })} ` : '';
        const badge = span(padEndDisplay(vis.tag, tagW), tagHex, { bold: item.kind === 'step' || item.kind === 'failover' || item.kind === 'error' || item.kind === 'result', restoreBgHex: bgHex });
        out.push(` ${tsPart}${badge} ${span(wl, textHex, { bold: item.kind === 'step' || item.kind === 'result', restoreBgHex: bgHex })}`);
      } else {
        out.push(`${' '.repeat(prefixW)}${span(wl, textHex, { restoreBgHex: bgHex })}`);
      }
    });
  }

  return out;
}

function renderMultiviewSidePanel(state: TuiState, width: number, height: number): string[] {
  const tok = activeTokens();
  const ic = icons();
  const lr = state.liveRun;
  const bg = tok.sidebarBg;
  const innerW = Math.max(16, width - 4);
  const labelW = Math.min(11, Math.max(8, Math.floor(innerW * 0.32)));
  const valW = Math.max(10, innerW - labelW - 1);

  const db = state.data.profilesDb;
  const route = getRoutePlan(db);
  const defProf = route.primary ? db.profiles[route.primary] : undefined;
  const tel = state.data.telemetry;
  const readySlots = tel.filter(t => t.cooldownRemainingMs === 0).length;
  const reqObs = tel.reduce((s, t) => s + t.usedRpdToday, 0);
  const tokObs = tel.reduce((s, t) => s + t.usedTokensToday, 0);

  const elapsedMs = (lr.finishedAt ?? Date.now()) - lr.startedAt;
  const badge = statusBadgeForRun(state);
  const lines: string[] = [];

  const kv = (label: string, value: string, valHex: string, bold = false) => {
    lines.push(
      `  ${span(padEndDisplay(clipText(label, labelW), labelW), tok.textMuted, { restoreBgHex: bg })} ` +
      `${span(clipText(value, valW), valHex, { bold, restoreBgHex: bg })}`
    );
  };

  // Section 1: Execution stage & real progress
  lines.push(`  ${span('Live execution', tok.textPrimary, { bold: true, restoreBgHex: bg })}  ${span(badge.label, badge.hex, { bold: true, restoreBgHex: bg })}`);
  lines.push(`  ${span(ic.hRule.repeat(innerW), tok.borderSubtle, { restoreBgHex: bg })}`);
  kv('Elapsed', formatDuration(lr.resultDurationMs ?? elapsedMs), tok.accentSecondary, true);
  if (lr.resultModelCalls !== undefined) {
    kv('AI calls', String(lr.resultModelCalls), tok.textPrimary);
  }
  kv('Stage', lr.currentStep || (lr.running ? (lr.kind === 'login' ? 'Authenticating...' : 'Planning...') : 'Completed'), tok.textPrimary);

  // Real progress bar: determinate ONLY when DOM % was observed; indeterminate pulse while running
  const barW = Math.max(12, innerW - 8);
  if (lr.domProgressPct !== undefined) {
    const bar = renderTuiProgressBar({ width: barW, value: lr.domProgressPct, total: 100, bgHex: bg });
    lines.push(`  ${bar} ${span(`${lr.domProgressPct}%`, tok.statusSuccess, { bold: true, restoreBgHex: bg })}`);
  } else if (lr.running) {
    const bar = renderTuiProgressBar({ width: barW, tick: lr.tick, reducedMotion: theme().animations === false, bgHex: bg });
    lines.push(`  ${bar} ${span('live', tok.textMuted, { restoreBgHex: bg })}`);
  }
  lines.push('');

  // Section 2: Model & Key Rotation
  lines.push(`  ${span('Model & key rotation', tok.textMuted, { bold: true, restoreBgHex: bg })}`);
  const shownModel = lr.activeModel || state.modelOverride || defProf?.model || 'auto';
  kv('Model', shownModel, tok.textPrimary, true);
  kv('Key slot', lr.activeKeySlot || route.primary || 'auto', tok.accentSecondary);
  kv(
    'Events',
    `${lr.rotateCount} rotate · ${lr.failoverCount} failover`,
    lr.failoverCount > 0 ? tok.statusWarning : tok.textSecondary
  );
  if (lr.lastFailoverReason) {
    kv('Last warn', lr.lastFailoverReason, tok.statusWarning);
  }
  lines.push('');

  // Section 3: Key pool & Browser live state
  lines.push(`  ${span('Pool & browser', tok.textMuted, { bold: true, restoreBgHex: bg })}`);
  kv('API keys', `${state.data.totalKeySlots} configured`, tok.textPrimary);
  kv('Ready', tel.length > 0 ? `${readySlots}/${tel.length} slots` : 'Tracking...', readySlots === 0 && tel.length > 0 ? tok.statusWarning : tok.statusSuccess);
  kv('Observed', `${reqObs} req · ${formatTokenShort(tokObs)}`, tok.accentSecondary);
  kv('Account', `${state.activeAccountId || 'guest'} · ${state.isLoggedIn ? 'Signed in' : 'Pending'}`, state.isLoggedIn ? tok.statusSuccess : tok.statusWarning);
  kv('Browser', state.browserOpen ? `${ic.active} Active` : `${ic.pending} Idle`, state.browserOpen ? tok.statusSuccess : tok.textMuted);
  kv('URL', state.activeUrl || state.targetWebUrl, tok.textMuted);

  // Section 4: Execution Result Summary (shown when finished)
  if (!lr.running && lr.resultSummary) {
    lines.push('');
    lines.push(`  ${span(ic.hRule.repeat(innerW), tok.borderFocused, { restoreBgHex: bg })}`);
    lines.push(`  ${span('Result summary', badge.hex, { bold: true, restoreBgHex: bg })}`);
    for (const rawSeg of lr.resultSummary.split('\n')) {
      const cleanSeg = sanitizeMultiviewText(rawSeg);
      if (!cleanSeg) continue;
      for (const wl of wrapText(cleanSeg, innerW)) {
        lines.push(`  ${span(wl, tok.textPrimary, { restoreBgHex: bg })}`);
      }
    }
    if (lr.runLogPath) {
      lines.push('');
      lines.push(`  ${span('Run log saved · type "logs 1" to inspect', tok.textMuted, { restoreBgHex: bg })}`);
    }
  }

  return fitBox(lines, width, height, bg);
}

/** Renders Live Execution Multiview inside Command Deck (Split-Pane on wide, Stacked compact on narrow). */
export function renderLiveRunMultiview(state: TuiState, width: number, height: number): RenderedLiveRunView {
  const tok = activeTokens();
  const ic = icons();
  const lr = state.liveRun;
  const bg = tok.bg;
  const badge = statusBadgeForRun(state);
  const elapsed = formatDuration(lr.resultDurationMs ?? ((lr.finishedAt ?? Date.now()) - lr.startedAt));

  // Top Header (2 lines)
  const titleLeft =
    `  ${span('Live Execution', tok.textPrimary, { bold: true, restoreBgHex: bg })}  ` +
    `${span(badge.label, badge.hex, { bold: true, restoreBgHex: bg })}  ` +
    `${span(elapsed, tok.accentSecondary, { restoreBgHex: bg })}`;
  const modeTag = lr.splitView && width >= 92 ? 'Multiview' : 'Full Stream';
  const followTag = lr.autoFollow ? 'Follow: ON' : 'Follow: PAUSED';
  const rightMeta = `${span(`${modeTag} · ${followTag}`, tok.textMuted, { restoreBgHex: bg })}  `;
  const pad1 = Math.max(1, width - displayWidth(titleLeft) - displayWidth(rightMeta));
  const hdrLine1 = surfaceSlice(`${titleLeft}${' '.repeat(pad1)}${rightMeta}`, width, bg);

  const goalLabel = `  ${span('Task:', tok.textMuted, { restoreBgHex: bg })} ${span(clipText(sanitizeMultiviewText(lr.prompt), Math.max(18, width - 10)), tok.textSecondary, { restoreBgHex: bg })}`;
  const hdrLine2 = surfaceSlice(goalLabel, width, bg);
  const divLine = surfaceSlice(`  ${span(ic.hRule.repeat(Math.max(10, width - 4)), tok.borderSubtle, { restoreBgHex: bg })}`, width, bg);

  const bodyH = Math.max(6, height - 3);
  const useSplit = lr.splitView && width >= 92;

  if (useSplit) {
    const rightW = Math.min(48, Math.max(34, Math.floor(width * 0.40)));
    const leftW = Math.max(40, width - rightW - 1); // 1 single unified divider+scrollbar column between panes

    const allStream = buildWrappedStreamLines(state, leftW, bg);
    const maxScroll = Math.max(0, allStream.length - bodyH);
    const effectiveScroll = lr.autoFollow ? maxScroll : Math.max(0, Math.min(maxScroll, lr.scrollOffset));
    const visibleStream = fitBox(allStream.slice(effectiveScroll, effectiveScroll + bodyH), leftW, bodyH, bg);

    // Single unified divider column (shows clean thin vertical rule when unscrollable, or integrated scrollbar thumb when scrollable)
    const dividerCol = allStream.length > bodyH
      ? buildScrollbar(allStream.length, bodyH, effectiveScroll, tok.borderSubtle, tok.accentPrimary, bg)
      : Array.from({ length: bodyH }, () => span(ic.vRule, tok.borderSubtle, { bgHex: bg }));

    const rightPane = renderMultiviewSidePanel(state, rightW, bodyH);

    const bodyLines = joinPanelsHorizontal(
      [
        { lines: visibleStream, width: leftW },
        { lines: dividerCol, width: 1 },
        { lines: rightPane, width: rightW }
      ],
      bodyH
    );

    return {
      lines: fitBox([hdrLine1, hdrLine2, divLine, ...bodyLines], width, height, bg),
      totalStreamLines: allStream.length,
      viewportHeight: bodyH,
      effectiveScroll
    };
  }

  // Narrow or Full-Stream single-column mode: compact status strip + full-width scrollable stream
  const compactBar = surfaceSlice(
    `  ${span('Model:', tok.textMuted, { restoreBgHex: tok.surfacePrimary })} ${span(clipText(lr.activeModel || state.modelOverride || 'auto', 22), tok.textPrimary, { restoreBgHex: tok.surfacePrimary })}  ` +
    `${span(`Rot:${lr.rotateCount} Fail:${lr.failoverCount}`, lr.failoverCount > 0 ? tok.statusWarning : tok.textMuted, { restoreBgHex: tok.surfacePrimary })}  ` +
    (lr.domProgressPct !== undefined ? span(`DOM:${lr.domProgressPct}%`, tok.statusSuccess, { bold: true, restoreBgHex: tok.surfacePrimary }) : span(clipText(lr.currentStep || '', 26), tok.textSecondary, { restoreBgHex: tok.surfacePrimary })),
    width,
    tok.surfacePrimary
  );

  const streamH = Math.max(4, bodyH - 1);
  const streamContentW = Math.max(30, width - 1);
  const allStream = buildWrappedStreamLines(state, streamContentW, bg);
  if (!lr.running && lr.resultSummary) {
    allStream.push('');
    allStream.push(`  ${span(`─── ${badge.label} ───`, badge.hex, { bold: true, restoreBgHex: bg })}`);
    for (const seg of lr.resultSummary.split('\n')) {
      if (!seg.trim()) continue;
      for (const wl of wrapText(seg.trim(), Math.max(16, streamContentW - 4))) {
        allStream.push(`  ${span(wl, tok.textPrimary, { restoreBgHex: bg })}`);
      }
    }
  }

  const maxScroll = Math.max(0, allStream.length - streamH);
  const effectiveScroll = lr.autoFollow ? maxScroll : Math.max(0, Math.min(maxScroll, lr.scrollOffset));
  const visibleStream = fitBox(allStream.slice(effectiveScroll, effectiveScroll + streamH), streamContentW, streamH, bg);
  const scrollCol = buildScrollbar(allStream.length, streamH, effectiveScroll, tok.borderSubtle, tok.borderFocused, bg);
  const streamWithBar = joinPanelsHorizontal(
    [
      { lines: visibleStream, width: streamContentW },
      { lines: scrollCol, width: 1 }
    ],
    streamH
  );

  return {
    lines: fitBox([hdrLine1, hdrLine2, divLine, compactBar, ...streamWithBar], width, height, bg),
    totalStreamLines: allStream.length,
    viewportHeight: streamH,
    effectiveScroll
  };
}
