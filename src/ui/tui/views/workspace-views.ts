/** Center Workspace Views for AutoTask AI — Persistent Interactive TUI.
 * Renders Overview, AI Workspace, Task Queue, Deadlines, Review, Model Center,
 * Account Vault, History, Appearance (live 8-theme preview), and System Doctor.
 */
import { ALL_THEMES, THEME_META, activeTokens, theme } from '../../themes.js';
import { icons } from '../../design-system/capabilities.js';
import { clipText, displayWidth, padEndDisplay, padStartDisplay, wrapText } from '../../layout/responsive.js';
import { getProfileKeySlots, getRoutePlan } from '../../../model-center/routing.js';
import { getModelKey, maskApiKey } from '../../../model-center/keyring.js';
import { formatTokenShort } from '../../../model-center/quota-checker.js';
import { renderThemeSwatches } from '../../tokyo.js';
import { span, surfaceSlice } from '../screen.js';
import type { TuiState } from '../types.js';
import { renderQuotaWorkspace } from './quota-view.js';
import { renderAccountSelectorWorkspace } from './account-selector.js';

function hr(width: number, bgHex: string): string {
  const tok = activeTokens();
  const ic = icons();
  return `  ${span(ic.hRule.repeat(Math.max(12, width - 4)), tok.borderSubtle, { restoreBgHex: bgHex })}`;
}

function sectionTitle(title: string, right: string, width: number, bgHex: string): string {
  const tok = activeTokens();
  const l = span(title, tok.textPrimary, { bold: true, restoreBgHex: bgHex });
  const r = right ? span(right, tok.textMuted, { restoreBgHex: bgHex }) : '';
  const pad = Math.max(2, width - 4 - displayWidth(l) - displayWidth(r));
  return `  ${l}${' '.repeat(pad)}${r}`;
}

function kvRow(label: string, value: string, valueHex: string, width: number, bgHex: string, labelW = 18): string {
  const tok = activeTokens();
  const maxVal = Math.max(12, width - labelW - 6);
  return `  ${span(padEndDisplay(label, labelW), tok.textMuted, { restoreBgHex: bgHex })}  ${span(clipText(value, maxVal), valueHex, { restoreBgHex: bgHex })}`;
}

function renderOverviewView(state: TuiState, width: number, bgHex: string): string[] {
  const tok = activeTokens();
  const ic = icons();
  const db = state.data.profilesDb;
  const route = getRoutePlan(db);
  const profileIds = Object.keys(db.profiles || {});
  const tel = state.data.telemetry;
  const reqObs = tel.reduce((s, t) => s + t.usedRpdToday, 0);
  const tokObs = tel.reduce((s, t) => s + t.usedTokensToday, 0);
  const urgentDue = state.data.deadlines.filter(d => d.severity === 'urgent').length;
  const overdueDue = state.data.deadlines.filter(d => d.severity === 'overdue').length;

  const lines: string[] = [];
  lines.push(sectionTitle('Workspace overview', state.isLoggedIn ? `${ic.active} Authenticated` : `${ic.pending} Not signed in`, width, bgHex));
  lines.push(hr(width, bgHex));
  lines.push('');

  // Session block
  const accDisplay = state.activeAccountId
    ? (state.activeAccountId === 'in_memory' ? 'In-memory session credential' : `${state.activeAccountId} (Windows Credential Manager)`)
    : 'Guest mode (no account selected)';
  lines.push(kvRow('Active account', accDisplay, state.activeAccountId ? tok.textPrimary : tok.statusWarning, width, bgHex));
  lines.push(kvRow('Target website', state.targetWebUrl, tok.accentSecondary, width, bgHex));
  lines.push(kvRow('Browser state', state.browserOpen ? `Chromium open · ${state.activeUrl || state.targetWebUrl}` : 'Idle (launches on demand)', state.browserOpen ? tok.statusSuccess : tok.textSecondary, width, bgHex));
  lines.push('');

  // Intelligence block
  const activeModel = state.modelOverride
    ? `${state.modelOverride} (manual override)`
    : route.primary
      ? `${route.primary} · ${db.profiles[route.primary]?.model || 'model'} (${db.profiles[route.primary]?.provider?.toUpperCase() || ''})`
      : 'Not configured';
  lines.push(kvRow('Active model', activeModel, route.primary || state.modelOverride ? tok.textPrimary : tok.statusWarning, width, bgHex));
  lines.push(kvRow('Key pool', `${profileIds.length} profile(s) · ${state.data.totalKeySlots} API key slot(s)`, tok.textSecondary, width, bgHex));
  lines.push(kvRow('Observed usage', `${reqObs} req · ${formatTokenShort(tokObs)} tok (local session)`, tok.textSecondary, width, bgHex));
  lines.push(kvRow('Quota check', state.quota.lastReport ? `Measured at ${state.quota.lastReport.checkedAt.replace('T', ' ').slice(11, 19)} UTC` : 'Not yet measured (run quota or open Quota Monitor)', state.quota.lastReport ? tok.statusSuccess : tok.textMuted, width, bgHex));
  lines.push('');

  // Operations summary
  const queueSummary = `${state.data.queueJobs.length} job(s) · ${state.data.checkpoints.length} checkpoint(s) · ${state.data.reports.length} report(s)`;
  const dueSummary = overdueDue > 0
    ? `${overdueDue} overdue · ${urgentDue} due ≤24h`
    : urgentDue > 0
      ? `${urgentDue} due ≤24h`
      : state.data.deadlines.length > 0
        ? `${state.data.deadlines.length} tracked · none urgent`
        : 'No stored deadlines yet';
  lines.push(kvRow('Task queue', queueSummary, tok.textSecondary, width, bgHex));
  lines.push(kvRow('Deadlines', dueSummary, overdueDue > 0 ? tok.statusError : urgentDue > 0 ? tok.statusWarning : tok.textSecondary, width, bgHex));
  lines.push('');

  // Quick actions (strictly existing commands)
  lines.push(hr(width, bgHex));
  lines.push(`  ${span('Quick actions', tok.textSecondary, { bold: true, restoreBgHex: bgHex })}`);
  lines.push(`    ${span('switch', tok.accentPrimary, { restoreBgHex: bgHex })}    ${span('Select saved account & LMS URL in-place', tok.textMuted, { restoreBgHex: bgHex })}`);
  lines.push(`    ${span('quota', tok.accentPrimary, { restoreBgHex: bgHex })}     ${span('Run live quota & rate-limit probe in Quota Monitor', tok.textMuted, { restoreBgHex: bgHex })}`);
  lines.push(`    ${span('login', tok.accentPrimary, { restoreBgHex: bgHex })}     ${span('Authenticate on target LMS with active account', tok.textMuted, { restoreBgHex: bgHex })}`);
  lines.push(`    ${span('model', tok.accentPrimary, { restoreBgHex: bgHex })}     ${span('Pick active AI model or attach extra API keys', tok.textMuted, { restoreBgHex: bgHex })}`);
  lines.push(`    ${span('Prompt', tok.accentSecondary, { restoreBgHex: bgHex })}    ${span('Type any task prompt in Command input below', tok.textMuted, { restoreBgHex: bgHex })}`);

  if (state.activities.length > 0) {
    lines.push('');
    lines.push(hr(width, bgHex));
    lines.push(`  ${span('Recent activity', tok.textSecondary, { bold: true, restoreBgHex: bgHex })}`);
    for (const act of state.activities.slice(-5).reverse()) {
      const catHex = act.category === 'ERROR' ? tok.statusError : act.category === 'WARNING' ? tok.statusWarning : act.category === 'SUCCESS' ? tok.statusSuccess : tok.accentSecondary;
      lines.push(`    ${span(act.timestamp, tok.textMuted, { restoreBgHex: bgHex })}  ${span(act.category.padEnd(8), catHex, { restoreBgHex: bgHex })}  ${span(clipText(act.text, Math.max(16, width - 26)), tok.textPrimary, { restoreBgHex: bgHex })}`);
    }
  }
  return lines;
}

function renderAiWorkspaceView(state: TuiState, width: number, bgHex: string): string[] {
  const tok = activeTokens();
  const ic = icons();
  const lines: string[] = [];
  lines.push(sectionTitle('AI workspace', state.browserOpen ? `${ic.active} Browser active` : `${ic.pending} Ready`, width, bgHex));
  lines.push(hr(width, bgHex));
  lines.push(`  ${span('Target:', tok.textMuted, { restoreBgHex: bgHex })} ${span(state.targetWebUrl, tok.accentSecondary, { restoreBgHex: bgHex })}   ${span('Account:', tok.textMuted, { restoreBgHex: bgHex })} ${span(state.activeAccountId || 'guest', tok.textPrimary, { restoreBgHex: bgHex })}`);
  lines.push(`  ${span('Press / or Tab to focus the command input and enter a natural-language task or REPL command.', tok.textMuted, { restoreBgHex: bgHex })}`);
  lines.push('');

  if (state.activities.length === 0) {
    lines.push(`  ${span(`${ic.info} No activity in this session yet.`, tok.textSecondary, { restoreBgHex: bgHex })}`);
    lines.push(`  ${span('Examples: "login", "quota", "Vào LMS kiểm tra bài tập tuần này"', tok.textMuted, { restoreBgHex: bgHex })}`);
    return lines;
  }

  for (const act of state.activities) {
    const catHex =
      act.category === 'ERROR' ? tok.statusError :
      act.category === 'WARNING' ? tok.statusWarning :
      act.category === 'SUCCESS' ? tok.statusSuccess :
      act.category === 'AI' || act.category === 'MODEL' ? tok.accentPrimary :
      tok.accentSecondary;
    const prefix = `  ${span(act.timestamp, tok.textMuted, { restoreBgHex: bgHex })}  ${span(act.category.padEnd(8), catHex, { bold: act.category === 'ERROR', restoreBgHex: bgHex })}  `;
    const wrapped = wrapText(act.text, Math.max(18, width - 22));
    wrapped.forEach((wl, idx) => {
      lines.push((idx === 0 ? prefix : ' '.repeat(22)) + span(wl, act.category === 'ERROR' ? tok.statusError : tok.textPrimary, { restoreBgHex: bgHex }));
    });
  }
  return lines;
}

function renderTaskQueueView(state: TuiState, width: number, bgHex: string): string[] {
  const tok = activeTokens();
  const ic = icons();
  const lines: string[] = [];
  let jobs = state.queueFilter === 'ALL'
    ? [...state.data.queueJobs]
    : state.data.queueJobs.filter(j => j.status.toUpperCase() === state.queueFilter);
  if (state.queueSort === 'priority') jobs.sort((a, b) => a.priority - b.priority);
  else if (state.queueSort === 'status') jobs.sort((a, b) => a.status.localeCompare(b.status));

  lines.push(sectionTitle('Task queue', `Filter: ${state.queueFilter} · Sort: ${state.queueSort}`, width, bgHex));
  lines.push(hr(width, bgHex));
  lines.push(`  ${span('[f] cycle filter · [s] visual sort (does not change execution order) · [o] open full queue console', tok.textMuted, { restoreBgHex: bgHex })}`);
  lines.push('');

  if (jobs.length === 0) {
    lines.push(`  ${span(`${ic.pending} No jobs in queue (${state.data.queueJobs.length} total).`, tok.textSecondary, { restoreBgHex: bgHex })}`);
    lines.push(`  ${span('Configure tasks via Setup Wizard or LMS Discovery.', tok.textMuted, { restoreBgHex: bgHex })}`);
    return lines;
  }

  const idW = 16;
  const stW = 12;
  const stepW = 9;
  const siteW = Math.max(14, width - idW - stW - stepW - 14);
  lines.push(span(`    ${padEndDisplay('Task ID', idW)} ${padEndDisplay('Status', stW)} ${padStartDisplay('Progress', stepW)}  ${padEndDisplay('Target', siteW)}`, tok.textMuted, { bold: true, restoreBgHex: bgHex }));
  lines.push(hr(width, bgHex));

  const sel = Math.max(0, Math.min(jobs.length - 1, state.workspaceSelectedIdx));
  jobs.forEach((j, idx) => {
    const isSel = idx === sel;
    const rowBg = isSel ? tok.selectionBg : bgHex;
    const stHex = j.status === 'COMPLETED' ? tok.statusSuccess : j.status === 'FAILED' ? tok.statusError : j.status === 'RUNNING' ? tok.accentPrimary : tok.textSecondary;
    const rowStr =
      `${isSel ? span(` ${ic.pointer} `, tok.accentPrimary, { bold: true, restoreBgHex: rowBg }) : '   '}` +
      `${span(padEndDisplay(clipText(j.id, idW), idW), isSel ? tok.selectionFg : tok.textPrimary, { bold: isSel, restoreBgHex: rowBg })} ` +
      `${span(padEndDisplay(clipText(j.status, stW), stW), stHex, { restoreBgHex: rowBg })} ` +
      `${span(padStartDisplay(clipText(j.steps, stepW), stepW), tok.textSecondary, { restoreBgHex: rowBg })}  ` +
      `${span(padEndDisplay(clipText(j.website, siteW), siteW), tok.textMuted, { restoreBgHex: rowBg })}`;
    lines.push(surfaceSlice(rowStr, width, rowBg));
  });
  return lines;
}

function renderDeadlinesView(state: TuiState, width: number, bgHex: string): string[] {
  const tok = activeTokens();
  const ic = icons();
  const items = state.data.deadlines;
  const lines: string[] = [];
  const overdue = items.filter(d => d.severity === 'overdue').length;
  const urgent = items.filter(d => d.severity === 'urgent').length;
  lines.push(sectionTitle('Deadlines', `${items.length} tracked · ${overdue} overdue · ${urgent} ≤24h`, width, bgHex));
  lines.push(hr(width, bgHex));
  lines.push('');

  if (items.length === 0) {
    lines.push(`  ${span(`${ic.pending} No stored deadlines found in reports/.`, tok.textSecondary, { restoreBgHex: bgHex })}`);
    lines.push(`  ${span('Run LMS Discovery or Browser Agent to extract course deadlines.', tok.textMuted, { restoreBgHex: bgHex })}`);
    return lines;
  }

  const sevW = 11;
  const remW = 12;
  const titleW = Math.max(18, width - sevW - remW - 22);
  lines.push(span(`    ${padEndDisplay('Priority', sevW)} ${padEndDisplay('Activity', titleW)} ${padStartDisplay('Remaining', remW)}  Due`, tok.textMuted, { bold: true, restoreBgHex: bgHex }));
  lines.push(hr(width, bgHex));

  items.forEach((d, idx) => {
    const isSel = idx === state.workspaceSelectedIdx;
    const rowBg = isSel ? tok.selectionBg : bgHex;
    const sevHex = d.severity === 'overdue' ? tok.statusError : d.severity === 'urgent' ? tok.statusWarning : d.severity === 'soon' ? tok.accentSecondary : tok.textMuted;
    const sevTxt = d.severity === 'overdue' ? `${ic.failure} Overdue` : d.severity === 'urgent' ? `${ic.warning} ≤24h` : d.severity === 'soon' ? `${ic.info} ≤72h` : `${ic.pending} Later`;
    const remTxt = d.remainingHours === null ? 'Unknown' : d.remainingHours < 0 ? `-${Math.abs(Math.round(d.remainingHours))}h` : `${Math.round(d.remainingHours)}h`;
    const rowStr =
      `${isSel ? span(` ${ic.pointer} `, tok.accentPrimary, { bold: true, restoreBgHex: rowBg }) : '   '}` +
      `${span(padEndDisplay(sevTxt, sevW), sevHex, { bold: d.severity === 'overdue' || d.severity === 'urgent', restoreBgHex: rowBg })} ` +
      `${span(padEndDisplay(clipText(d.label, titleW), titleW), isSel ? tok.selectionFg : tok.textPrimary, { restoreBgHex: rowBg })} ` +
      `${span(padStartDisplay(remTxt, remW), tok.textSecondary, { restoreBgHex: rowBg })}  ` +
      `${span(clipText(d.dueAt, 16), tok.textMuted, { restoreBgHex: rowBg })}`;
    lines.push(surfaceSlice(rowStr, width, rowBg));
  });
  return lines;
}

function renderReviewView(state: TuiState, width: number, bgHex: string): string[] {
  const tok = activeTokens();
  const ic = icons();
  const logs = state.data.runLogs;
  const lines: string[] = [];
  lines.push(sectionTitle('Review & run logs', `${logs.length} recent run(s)`, width, bgHex));
  lines.push(hr(width, bgHex));
  lines.push(`  ${span('[↑↓] select run · [Enter] open detailed run summary · [Esc] back to list', tok.textMuted, { restoreBgHex: bgHex })}`);
  lines.push('');

  if (state.data.selectedRunLogDetail) {
    for (const raw of state.data.selectedRunLogDetail.split('\n')) {
      for (const wl of wrapText(raw, Math.max(20, width - 4))) {
        lines.push(`  ${span(wl, tok.textPrimary, { restoreBgHex: bgHex })}`);
      }
    }
    return lines;
  }

  if (logs.length === 0) {
    lines.push(`  ${span(`${ic.pending} No agent run logs recorded in .private/logs yet.`, tok.textSecondary, { restoreBgHex: bgHex })}`);
    return lines;
  }

  const sel = Math.max(0, Math.min(logs.length - 1, state.workspaceSelectedIdx));
  logs.forEach((item, idx) => {
    const isSel = idx === sel;
    const rowBg = isSel ? tok.selectionBg : bgHex;
    const stHex = item.status === 'DONE' ? tok.statusSuccess : item.status === 'FAILED' ? tok.statusError : tok.statusWarning;
    const goalW = Math.max(16, width - 40);
    const rowStr =
      `${isSel ? span(` ${ic.pointer} `, tok.accentPrimary, { bold: true, restoreBgHex: rowBg }) : '   '}` +
      `${span(padEndDisplay(item.status, 14), stHex, { restoreBgHex: rowBg })} ` +
      `${span(padEndDisplay(clipText(item.runId, 18), 18), tok.textSecondary, { restoreBgHex: rowBg })} ` +
      `${span(clipText(item.goal, goalW), isSel ? tok.selectionFg : tok.textPrimary, { restoreBgHex: rowBg })}`;
    lines.push(surfaceSlice(rowStr, width, rowBg));
  });
  return lines;
}

function renderModelCenterView(state: TuiState, width: number, bgHex: string): string[] {
  const tok = activeTokens();
  const ic = icons();
  const db = state.data.profilesDb;
  const profileIds = Object.keys(db.profiles || {});
  const route = getRoutePlan(db);
  const lines: string[] = [];

  lines.push(sectionTitle('Model center', `${profileIds.length} profile(s) · ${state.data.totalKeySlots} key slot(s)`, width, bgHex));
  lines.push(hr(width, bgHex));
  lines.push(`  ${span('Routing:', tok.textMuted, { restoreBgHex: bgHex })} ${span(route.primary || 'None', tok.statusSuccess, { bold: true, restoreBgHex: bgHex })}${route.fallbacks.length ? span(`  ${ic.nav}  ${route.fallbacks.join(` ${ic.nav} `)}`, tok.textSecondary, { restoreBgHex: bgHex }) : span('  (no fallbacks)', tok.textMuted, { restoreBgHex: bgHex })}`);
  lines.push(`  ${span('[q] Quota · [t] Test selected · [a] Add key · [m] Full Model Center', tok.textMuted, { restoreBgHex: bgHex })}`);
  lines.push('');

  if (profileIds.length === 0) {
    lines.push(`  ${span(`${ic.pending} No model profiles configured.`, tok.textSecondary, { restoreBgHex: bgHex })}`);
    lines.push(`  ${span('Press [m] to open the full Model Center wizard or run "key <API_KEY>".', tok.textMuted, { restoreBgHex: bgHex })}`);
    return lines;
  }

  const pW = width < 72 ? 11 : 13;
  const provW = 7;
  const showLat = width >= 72;
  const stW = 8;
  const keysW = 5;
  const mW = Math.max(14, width - (4 + pW + 1 + provW + 1 + keysW + 1 + stW + (showLat ? 8 : 0)) - 2);
  lines.push(span(`    ${padEndDisplay('Profile', pW)} ${padEndDisplay('Prov', provW)} ${padEndDisplay('Model', mW)} ${padEndDisplay('Keys', keysW)} ${padEndDisplay('Status', stW)}${showLat ? ' Latency' : ''}`, tok.textMuted, { bold: true, restoreBgHex: bgHex }));
  lines.push(hr(width, bgHex));

  const sel = Math.max(0, Math.min(profileIds.length - 1, state.workspaceSelectedIdx));
  profileIds.forEach((id, idx) => {
    const p = db.profiles[id];
    const isSel = idx === sel;
    const rowBg = isSel ? tok.selectionBg : bgHex;
    const slots = getProfileKeySlots(id, p);
    const st = p.verifiedStatus || 'UNTESTED';
    const stHex = st === 'VERIFIED' ? tok.statusSuccess : st === 'FAILED' ? tok.statusError : tok.textMuted;
    const defMark = id === db.default ? ' *' : '';
    const lat = p.lastLatencyMs ? `${p.lastLatencyMs}ms` : '—';
    const rowStr =
      `${isSel ? span(` ${ic.pointer} `, tok.accentPrimary, { bold: true, restoreBgHex: rowBg }) : '   '}` +
      `${span(padEndDisplay(clipText(id + defMark, pW), pW), isSel ? tok.selectionFg : tok.textPrimary, { bold: isSel, restoreBgHex: rowBg })} ` +
      `${span(padEndDisplay(clipText(p.provider.toUpperCase(), provW), provW), tok.textMuted, { restoreBgHex: rowBg })} ` +
      `${span(padEndDisplay(clipText(p.model, mW), mW), tok.textSecondary, { restoreBgHex: rowBg })} ` +
      `${span(padEndDisplay(`${slots.length}k`, keysW), tok.accentSecondary, { restoreBgHex: rowBg })} ` +
      `${span(padEndDisplay(clipText(st, stW), stW), stHex, { restoreBgHex: rowBg })}` +
      (showLat ? ` ${span(lat, tok.textMuted, { restoreBgHex: rowBg })}` : '');
    lines.push(surfaceSlice(rowStr, width, rowBg));
  });

  // Expand masked key slots for the selected profile
  const chosenId = profileIds[sel];
  if (chosenId) {
    const prof = db.profiles[chosenId];
    const slots = getProfileKeySlots(chosenId, prof);
    lines.push('');
    lines.push(`  ${span(`Key slots for ${chosenId} (masked):`, tok.textSecondary, { bold: true, restoreBgHex: bgHex })}`);
    for (const sId of slots) {
      const k = getModelKey(sId);
      const masked = k ? maskApiKey(k) : '[missing]';
      lines.push(`    ${span(padEndDisplay(clipText(sId, 22), 22), tok.textPrimary, { restoreBgHex: bgHex })} ${span(masked, k ? tok.accentSecondary : tok.statusError, { restoreBgHex: bgHex })}  ${span(k ? 'OS Keyring' : 'Not configured', k ? tok.statusSuccess : tok.statusWarning, { restoreBgHex: bgHex })}`);
    }
  }
  return lines;
}

function renderAccountsVaultView(state: TuiState, width: number, bgHex: string): string[] {
  const tok = activeTokens();
  const ic = icons();
  const ids = Object.keys(state.data.accounts);
  const lines: string[] = [];
  lines.push(sectionTitle('Account vault', `${ids.length} saved · OS Credential Manager`, width, bgHex));
  lines.push(hr(width, bgHex));
  lines.push(`  ${span('[Enter] switch active account & URL · [a] add account · [f] forget session cookies', tok.textMuted, { restoreBgHex: bgHex })}`);
  lines.push('');

  if (ids.length === 0) {
    lines.push(`  ${span(`${ic.pending} No saved accounts in Windows Credential Manager.`, tok.textSecondary, { restoreBgHex: bgHex })}`);
    lines.push(`  ${span('Press [a] to add a new account securely.', tok.textMuted, { restoreBgHex: bgHex })}`);
    return lines;
  }

  const idW = 18;
  const urlW = Math.max(22, width - idW - 24);
  lines.push(span(`    ${padEndDisplay('Account ID', idW)} ${padEndDisplay('Login URL', urlW)} Session`, tok.textMuted, { bold: true, restoreBgHex: bgHex }));
  lines.push(hr(width, bgHex));

  const sel = Math.max(0, Math.min(ids.length - 1, state.workspaceSelectedIdx));
  ids.forEach((id, idx) => {
    const acc = state.data.accounts[id];
    const isSel = idx === sel;
    const rowBg = isSel ? tok.selectionBg : bgHex;
    const hasSess = state.data.savedSessionIds.includes(id);
    const activeTag = id === state.activeAccountId ? ' *' : '';
    const rowStr =
      `${isSel ? span(` ${ic.pointer} `, tok.accentPrimary, { bold: true, restoreBgHex: rowBg }) : '   '}` +
      `${span(padEndDisplay(clipText(id + activeTag, idW), idW), isSel ? tok.selectionFg : tok.textPrimary, { bold: isSel, restoreBgHex: rowBg })} ` +
      `${span(padEndDisplay(clipText(acc.loginUrl, urlW), urlW), tok.textSecondary, { restoreBgHex: rowBg })} ` +
      `${span(hasSess ? `${ic.success} saved` : `${ic.pending} none`, hasSess ? tok.statusSuccess : tok.textMuted, { restoreBgHex: rowBg })}`;
    lines.push(surfaceSlice(rowStr, width, rowBg));
  });
  return lines;
}

function renderHistoryView(state: TuiState, width: number, bgHex: string): string[] {
  const tok = activeTokens();
  const ic = icons();
  const reports = state.data.reports;
  const lines: string[] = [];
  lines.push(sectionTitle('Job history & reports', `${reports.length} stored report(s)`, width, bgHex));
  lines.push(hr(width, bgHex));
  lines.push('');

  if (reports.length === 0) {
    lines.push(`  ${span(`${ic.pending} No saved job reports in reports/ yet.`, tok.textSecondary, { restoreBgHex: bgHex })}`);
    return lines;
  }

  for (const { file, report } of reports.slice(0, 8)) {
    const ts = report.createdAt ? report.createdAt.replace('T', ' ').slice(0, 19) : file;
    lines.push(`  ${span(ts, tok.accentSecondary, { bold: true, restoreBgHex: bgHex })}  ${span(file, tok.textMuted, { restoreBgHex: bgHex })}`);
    for (const r of report.results.slice(0, 4)) {
      const stHex = r.status === 'SUBMITTED' || r.status === 'READY_FOR_REVIEW' ? tok.statusSuccess : r.status === 'ERROR' || r.status === 'NOT_SUBMITTED' ? tok.statusError : tok.statusWarning;
      lines.push(`    ${span(padEndDisplay(r.status, 14), stHex, { restoreBgHex: bgHex })} ${span(padEndDisplay(clipText(r.id, 20), 20), tok.textPrimary, { restoreBgHex: bgHex })} ${span(`${r.questionsFilled}/${r.questionsFound}`, tok.textSecondary, { restoreBgHex: bgHex })}${r.scoreObserved ? span(` · ${r.scoreObserved}`, tok.statusSuccess, { restoreBgHex: bgHex }) : ''}`);
    }
    lines.push('');
  }
  return lines;
}

function renderAppearanceView(state: TuiState, width: number, bgHex: string): string[] {
  const tok = activeTokens();
  const ic = icons();
  const cur = theme();
  const lines: string[] = [];
  lines.push(sectionTitle('Appearance & themes', `Active: ${THEME_META[cur.theme].displayName}`, width, bgHex));
  lines.push(hr(width, bgHex));
  lines.push(`  ${span('[↑↓] live-preview · [Enter] save · [m] motion · [o] full studio', tok.textMuted, { restoreBgHex: bgHex })}`);
  lines.push('');

  ALL_THEMES.forEach((tName, idx) => {
    const meta = THEME_META[tName];
    const isSel = idx === state.themePreviewIdx;
    const isSaved = tName === state.activeTheme;
    const rowBg = isSel ? tok.selectionBg : bgHex;
    const marker = isSel ? span('▎', tok.accentPrimary, { bold: true, restoreBgHex: rowBg }) : ' ';
    const nameStr = padEndDisplay(meta.displayName, 17);
    const savedTag = isSaved ? span(' active', tok.statusSuccess, { restoreBgHex: rowBg }) : '';
    const descW = Math.max(10, width - 48);
    const rowStr =
      `  ${marker} ${span(nameStr, isSel ? tok.selectionFg : tok.textPrimary, { bold: isSel, restoreBgHex: rowBg })} ` +
      `${renderThemeSwatches(tName)}  ` +
      `${span(clipText(meta.description, descW), tok.textMuted, { restoreBgHex: rowBg })}${savedTag}`;
    lines.push(surfaceSlice(rowStr, width, rowBg));
  });

  lines.push('');
  lines.push(hr(width, bgHex));
  lines.push(kvRow('Reduced motion', cur.animations === false ? 'Enabled (static mode)' : 'Off (subtle transitions)', tok.textSecondary, width, bgHex));
  lines.push(kvRow('Terminal font', `${cur.font} ${cur.fontSize}pt · opacity ${cur.opacity}%`, tok.textSecondary, width, bgHex));
  for (const wl of wrapText(`${ic.info} Global Windows Terminal settings are never modified automatically.`, Math.max(24, width - 4))) {
    lines.push(`  ${span(wl, tok.textMuted, { restoreBgHex: bgHex })}`);
  }
  return lines;
}

function renderDoctorView(state: TuiState, width: number, bgHex: string): string[] {
  const tok = activeTokens();
  const ic = icons();
  const lines: string[] = [];
  lines.push(sectionTitle('System doctor', state.data.doctorRunning ? 'Running checks...' : `${state.data.doctorChecks?.length || 0} check(s)`, width, bgHex));
  lines.push(hr(width, bgHex));
  lines.push(`  ${span('[r] re-run preflight diagnostics (read-only)', tok.textMuted, { restoreBgHex: bgHex })}`);
  lines.push('');

  if (state.data.doctorRunning) {
    lines.push(`  ${span(`${ic.processing} Running Node, Python, OS Keyring, Playwright, Config & TLS diagnostics...`, tok.accentPrimary, { restoreBgHex: bgHex })}`);
    return lines;
  }

  const checks = state.data.doctorChecks;
  if (!checks) {
    lines.push(`  ${span(`${ic.pending} Press [r] to run preflight diagnostics.`, tok.textSecondary, { restoreBgHex: bgHex })}`);
    return lines;
  }

  const nameW = 24;
  const stW = 8;
  const detW = Math.max(16, width - nameW - stW - 8);
  for (const c of checks) {
    const stHex = c.level === 'PASS' ? tok.statusSuccess : c.level === 'WARN' ? tok.statusWarning : tok.statusError;
    const glyph = c.level === 'PASS' ? ic.success : c.level === 'WARN' ? ic.warning : ic.failure;
    lines.push(
      `  ${span(padEndDisplay(`${glyph} ${c.level}`, stW), stHex, { bold: c.level !== 'PASS', restoreBgHex: bgHex })} ` +
      `${span(padEndDisplay(clipText(c.name, nameW), nameW), tok.textPrimary, { restoreBgHex: bgHex })} ` +
      `${span(clipText(c.detail, detW), tok.textMuted, { restoreBgHex: bgHex })}`
    );
  }
  return lines;
}

/** Dispatches Center Workspace content rendering based on active view or Account/URL modal. */
export function renderCenterWorkspaceContent(state: TuiState, width: number, bgHex: string): string[] {
  if (state.accountSelector.active) {
    return renderAccountSelectorWorkspace(state, width, bgHex);
  }
  switch (state.activeNav) {
    case 'overview': return renderOverviewView(state, width, bgHex);
    case 'workspace': return renderAiWorkspaceView(state, width, bgHex);
    case 'queue': return renderTaskQueueView(state, width, bgHex);
    case 'deadlines': return renderDeadlinesView(state, width, bgHex);
    case 'review': return renderReviewView(state, width, bgHex);
    case 'models': return renderModelCenterView(state, width, bgHex);
    case 'quota': return renderQuotaWorkspace(state, width, bgHex);
    case 'accounts': return renderAccountsVaultView(state, width, bgHex);
    case 'history': return renderHistoryView(state, width, bgHex);
    case 'appearance': return renderAppearanceView(state, width, bgHex);
    case 'doctor': return renderDoctorView(state, width, bgHex);
    default: return renderOverviewView(state, width, bgHex);
  }
}
