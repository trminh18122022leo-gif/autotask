/** Dedicated Quota Monitor & Quota Intelligence View for Persistent TUI (Section 10).
 * Presentation-only: consumes existing QuotaCheckReport, SingleKeySpecReport, and KeySlotTelemetryView.
 * Never alters quota measurement logic, routing, or triggers extra API calls.
 */
import { activeTokens } from '../../themes.js';
import { icons } from '../../design-system/capabilities.js';
import { clipText, padEndDisplay, padStartDisplay, wrapText } from '../../layout/responsive.js';
import { describeQuotaScope } from '../../components/quota-intelligence.js';
import { renderQuotaBar } from '../../components/primitives.js';
import type {
  ModelQuotaProbeResult,
  ModelQuotaState,
  ProfileQuotaSummary,
  QuotaCheckReport,
  SingleKeySpecReport
} from '../../../model-center/quota-checker.js';
import { span, surfaceSlice } from '../screen.js';
import type { TuiState } from '../types.js';

export interface QuotaMatrixRow {
  profileId: string;
  keySlot: string;
  keyHint: string;
  provider: string;
  endpoint?: string;
  model: string;
  state: ModelQuotaState;
  latencyMs: number;
  knownTierLimits?: string;
  usedRpm60s?: number;
  rpmLimit?: number;
  usedTpm60s?: number;
  tpmLimit?: number;
  usedRpdToday?: number;
  rpdLimit?: number;
  limitSource?: ModelQuotaProbeResult['limitSource'];
  detail?: string;
  retryAfterText?: string;
  cooldownRemainingSec?: number;
  profileSummary: ProfileQuotaSummary;
}

const SPARK_UNICODE = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
const SPARK_ASCII = ['_', '.', '-', '=', '+', '*', '#', '@'];

function renderSparkline(values: number[]): string {
  if (values.length === 0) return '—';
  const ic = icons();
  const ramp = ic.barFull === '#' ? SPARK_ASCII : SPARK_UNICODE;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const spanVal = Math.max(1, max - min);
  return values.map(v => {
    const idx = Math.min(ramp.length - 1, Math.max(0, Math.round(((v - min) / spanVal) * (ramp.length - 1))));
    return ramp[idx];
  }).join('');
}

function formatElapsed(ms: number): string {
  const sec = Math.max(0, ms) / 1000;
  const mins = Math.floor(sec / 60);
  const rem = (sec - mins * 60).toFixed(1).padStart(4, '0');
  return `${String(mins).padStart(2, '0')}:${rem}`;
}

function stateVisual(state: ModelQuotaState): { label: string; shortLabel: string; colorKey: 'statusSuccess' | 'statusWarning' | 'statusError' | 'textMuted' } {
  switch (state) {
    case 'AVAILABLE':
      return { label: 'Available', shortLabel: 'AVAIL', colorKey: 'statusSuccess' };
    case 'RPM_TPM_LIMITED':
      return { label: 'Rate limited', shortLabel: 'RPM/TPM', colorKey: 'statusWarning' };
    case 'DAILY_EXHAUSTED':
      return { label: 'Exhausted', shortLabel: 'EXHAUST', colorKey: 'statusError' };
    case 'AUTH_ERROR':
      return { label: 'Invalid key', shortLabel: 'BAD KEY', colorKey: 'statusError' };
    case 'NOT_FOUND':
      return { label: 'Not supported', shortLabel: 'UNSUPP', colorKey: 'textMuted' };
    case 'ERROR':
      return { label: 'Unavailable', shortLabel: 'ERROR', colorKey: 'statusWarning' };
    default:
      return { label: 'Unknown', shortLabel: 'UNKNOWN', colorKey: 'textMuted' };
  }
}

export function buildQuotaMatrixRows(state: TuiState): QuotaMatrixRow[] {
  const report = state.quota.lastReport;
  if (!report) return [];
  const rows: QuotaMatrixRow[] = [];
  const profilesMap = state.data.profilesDb.profiles;

  for (const prof of report.profiles) {
    const prov = (prof.provider || profilesMap[prof.profileId]?.provider || 'unknown').toLowerCase();
    if (state.quota.providerFilter !== 'ALL' && prov !== state.quota.providerFilter.toLowerCase()) {
      continue;
    }
    const endpoint = profilesMap[prof.profileId]?.endpoint;
    const keySlot = prof.keySlot || prof.profileId;
    for (const res of prof.results) {
      if (state.quota.stateFilter !== 'ALL' && res.state !== state.quota.stateFilter) {
        continue;
      }
      rows.push({
        profileId: prof.profileId,
        keySlot,
        keyHint: prof.keyHint,
        provider: prov,
        endpoint,
        model: res.model,
        state: res.state,
        latencyMs: res.latencyMs,
        knownTierLimits: res.knownTierLimits,
        usedRpm60s: res.usedRpm60s,
        rpmLimit: res.rpmLimit,
        usedTpm60s: res.usedTpm60s,
        tpmLimit: res.tpmLimit,
        usedRpdToday: res.usedRpdToday,
        rpdLimit: res.rpdLimit,
        limitSource: res.limitSource,
        detail: res.detail,
        retryAfterText: res.retryAfterText,
        cooldownRemainingSec: res.cooldownRemainingSec,
        profileSummary: prof
      });
    }
  }
  return rows;
}

function renderMeasuringView(state: TuiState, width: number, bgHex: string): string[] {
  const tok = activeTokens();
  const ic = icons();
  const q = state.quota;
  const elapsedMs = q.measureStartedAt > 0 ? Math.max(0, Date.now() - q.measureStartedAt) : 0;
  const profileCount = Object.keys(state.data.profilesDb.profiles).length;
  const keySlotCount = state.data.totalKeySlots;
  const modeLabel = q.measureMode === 'full'
    ? 'Full quota probe (all configured keys & models)'
    : q.measureMode === 'single_key'
      ? 'Single API key capability & rate-limit probe'
      : 'Standard quota probe (configured profiles & key slots)';

  const barW = Math.max(20, Math.min(48, width - 22));
  const segW = Math.max(5, Math.floor(barW * 0.24));
  const cycle = Math.max(1, (barW - segW) * 2);
  const posRaw = q.measureTick % cycle;
  const pos = posRaw <= (barW - segW) ? posRaw : cycle - posRaw;
  const fillChar = ic.barFull === '#' ? '=' : '━';
  const emptyChar = ic.barFull === '#' ? '-' : '─';
  const pulseBar =
    span(emptyChar.repeat(pos), tok.borderStandard, { restoreBgHex: bgHex }) +
    span(fillChar.repeat(segW), tok.accentPrimary, { bold: true, restoreBgHex: bgHex }) +
    span(emptyChar.repeat(Math.max(0, barW - pos - segW)), tok.borderStandard, { restoreBgHex: bgHex });

  const lines: string[] = [];
  lines.push(`  ${span('Quota Monitor', tok.textPrimary, { bold: true, restoreBgHex: bgHex })}  ${span(`${ic.processing} Measuring`, tok.accentPrimary, { bold: true, restoreBgHex: bgHex })}`);
  lines.push(`  ${span(ic.hRule.repeat(Math.max(12, width - 4)), tok.borderSubtle, { restoreBgHex: bgHex })}`);
  lines.push('');
  const opW = Math.max(24, width - 16);
  lines.push(`  ${span('Operation', tok.textMuted, { restoreBgHex: bgHex })}   ${span(clipText(modeLabel, opW), tok.textPrimary, { restoreBgHex: bgHex })}`);
  lines.push(`  ${span('Stage', tok.textMuted, { restoreBgHex: bgHex })}       ${span(clipText('Waiting for provider probes (indeterminate)', opW), tok.textSecondary, { restoreBgHex: bgHex })}`);
  lines.push(`  ${span('Elapsed', tok.textMuted, { restoreBgHex: bgHex })}     ${span(formatElapsed(elapsedMs), tok.accentSecondary, { bold: true, restoreBgHex: bgHex })}`);
  lines.push('');
  lines.push(`  ${pulseBar}  ${span('in progress', tok.textMuted, { restoreBgHex: bgHex })}`);
  lines.push('');
  lines.push(`  ${span('Configured scope', tok.textMuted, { bold: true, restoreBgHex: bgHex })}`);
  lines.push(`    ${span('Profiles:', tok.textMuted, { restoreBgHex: bgHex })} ${span(String(profileCount), tok.textPrimary, { bold: true, restoreBgHex: bgHex })}   ${span('Configured API key slots:', tok.textMuted, { restoreBgHex: bgHex })} ${span(String(keySlotCount), tok.textPrimary, { bold: true, restoreBgHex: bgHex })}`);
  lines.push(`    ${span('Status:', tok.textMuted, { restoreBgHex: bgHex })} ${span('Awaiting unified batch result from quota engine', tok.textMuted, { restoreBgHex: bgHex })}`);
  lines.push('');
  for (const w of wrapText(`${ic.info} Existing quota engine returns a unified batch report on completion. No artificial percentages, extra requests, or retry overrides.`, Math.max(24, width - 4))) {
    lines.push(`  ${span(w, tok.textMuted, { restoreBgHex: bgHex })}`);
  }
  return lines;
}

function renderSingleKeyReportView(report: SingleKeySpecReport, width: number, bgHex: string): string[] {
  const tok = activeTokens();
  const ic = icons();
  const lines: string[] = [];
  lines.push(`  ${span('Single-Key Capability Probe', tok.textPrimary, { bold: true, restoreBgHex: bgHex })}  ${span(`${report.provider.toUpperCase()} · ${report.keyHint}`, tok.accentSecondary, { restoreBgHex: bgHex })}`);
  lines.push(`  ${span(ic.hRule.repeat(Math.max(12, width - 4)), tok.borderSubtle, { restoreBgHex: bgHex })}`);
  lines.push(`  ${span('Key valid:', tok.textMuted, { restoreBgHex: bgHex })} ${report.keyValid ? span(`${ic.success} Verified`, tok.statusSuccess, { bold: true, restoreBgHex: bgHex }) : span(`${ic.failure} Invalid`, tok.statusError, { bold: true, restoreBgHex: bgHex })}   ${span('Scope:', tok.textMuted, { restoreBgHex: bgHex })} ${span(describeQuotaScope(report.provider), tok.textSecondary, { restoreBgHex: bgHex })}   ${span('Listed models:', tok.textMuted, { restoreBgHex: bgHex })} ${span(String(report.listedModelsCount), tok.textPrimary, { restoreBgHex: bgHex })}`);
  if (report.note) {
    for (const w of wrapText(report.note, Math.max(24, width - 6))) {
      lines.push(`  ${span(w, tok.textSecondary, { restoreBgHex: bgHex })}`);
    }
  }
  lines.push('');
  if (report.probedSample && report.probedSample.length > 0) {
    for (const res of report.probedSample) {
      const sv = stateVisual(res.state);
      lines.push(
        `  ${span(padEndDisplay(clipText(res.model, 28), 28), tok.textPrimary, { restoreBgHex: bgHex })} ` +
        `${span(padEndDisplay(sv.label, 14), tok[sv.colorKey], { bold: true, restoreBgHex: bgHex })} ` +
        `${span(padStartDisplay(`${res.latencyMs}ms`, 7), tok.textMuted, { restoreBgHex: bgHex })}  ` +
        `${span(clipText(res.knownTierLimits || res.detail || '—', Math.max(12, width - 56)), tok.textSecondary, { restoreBgHex: bgHex })}`
      );
    }
  } else {
    for (const m of report.models.slice(0, 12)) {
      lines.push(
        `  ${span(padEndDisplay(clipText(m.id, 30), 30), tok.textPrimary, { restoreBgHex: bgHex })} ` +
        `${span(padEndDisplay(m.supportsVision ? 'Vision' : 'Text', 8), tok.accentSecondary, { restoreBgHex: bgHex })} ` +
        `${span(clipText(m.tierLimits || 'Unknown', Math.max(12, width - 44)), tok.textSecondary, { restoreBgHex: bgHex })}`
      );
    }
  }
  lines.push('');
  return lines;
}

function renderKeyDetailPanel(row: QuotaMatrixRow, report: QuotaCheckReport, state: TuiState, width: number, bgHex: string): string[] {
  const tok = activeTokens();
  const ic = icons();
  const prof = row.profileSummary;
  const sv = stateVisual(row.state);
  const scopeLabel = describeQuotaScope(row.provider, row.endpoint);
  const telMatches = state.data.telemetry.filter(t => t.keySlot === row.keySlot || t.profileId === row.profileId);
  const cooldownMatch = telMatches.find(t => t.cooldownRemainingMs > 0);
  const cooldownSec = row.cooldownRemainingSec ?? (cooldownMatch ? Math.ceil(cooldownMatch.cooldownRemainingMs / 1000) : 0);
  const totalTelReqs = telMatches.reduce((acc, t) => acc + t.usedRpdToday, 0);
  const errCount = telMatches.filter(t => Boolean(t.lastErrorReason)).length;
  const latencies = prof.results.filter(r => r.latencyMs > 0).map(r => r.latencyMs);
  const spark = latencies.length >= 2 ? `${renderSparkline(latencies)} (${Math.min(...latencies)}–${Math.max(...latencies)}ms)` : (row.latencyMs > 0 ? `${row.latencyMs}ms` : 'Unknown');

  const boxBg = tok.surfaceElevated;
  const innerW = Math.max(24, width - 4);
  const out: string[] = [];
  out.push(`  ${span(ic.hRule.repeat(innerW), tok.borderFocused, { restoreBgHex: bgHex })}`);

  const pushCard = (content: string) => {
    out.push(`  ${surfaceSlice(content, innerW, boxBg)}`);
  };

  pushCard(` ${span(`Key Detail · ${row.keySlot}`, tok.accentPrimary, { bold: true, restoreBgHex: boxBg })}  ${span(`${row.model}`, tok.textPrimary, { bold: true, restoreBgHex: boxBg })}  ${span('[Enter / Esc to close]', tok.textMuted, { restoreBgHex: boxBg })}`);
  pushCard(` ${span('Identity:', tok.textMuted, { restoreBgHex: boxBg })} ${span(row.keyHint || '(masked)', tok.textPrimary, { restoreBgHex: boxBg })}   ${span('Provider:', tok.textMuted, { restoreBgHex: boxBg })} ${span(row.provider.toUpperCase(), tok.accentSecondary, { restoreBgHex: boxBg })}   ${span('Scope:', tok.textMuted, { restoreBgHex: boxBg })} ${span(scopeLabel, tok.textSecondary, { restoreBgHex: boxBg })}`);
  pushCard(` ${span('Connection:', tok.textMuted, { restoreBgHex: boxBg })} ${prof.keyValid ? span(`${ic.success} Valid`, tok.statusSuccess, { restoreBgHex: boxBg }) : span(`${ic.failure} Invalid`, tok.statusError, { restoreBgHex: boxBg })}   ${span('Quota state:', tok.textMuted, { restoreBgHex: boxBg })} ${span(sv.label, tok[sv.colorKey], { bold: true, restoreBgHex: boxBg })}   ${span('Listed models:', tok.textMuted, { restoreBgHex: boxBg })} ${span(String(prof.listedModelsCount), tok.textPrimary, { restoreBgHex: boxBg })}`);

  const rpmText = row.rpmLimit != null
    ? `${row.usedRpm60s ?? 0}/${row.rpmLimit} (${row.limitSource === 'API_ERROR' ? 'provider error' : row.limitSource === 'API_HEADER' ? 'header' : 'tier ref'})`
    : (row.usedRpm60s != null ? `${row.usedRpm60s} observed / Unknown limit` : 'Unknown');
  const rpdText = row.rpdLimit != null
    ? `${row.usedRpdToday ?? 0}/${row.rpdLimit} (${row.limitSource === 'API_ERROR' ? 'provider error' : row.limitSource === 'API_HEADER' ? 'header' : 'tier ref'})`
    : (row.usedRpdToday != null ? `${row.usedRpdToday} observed / Unknown limit` : 'Unknown');
  const tpmText = row.tpmLimit != null
    ? `${row.usedTpm60s ?? 0}/${row.tpmLimit}`
    : (row.knownTierLimits && /TPM/i.test(row.knownTierLimits) ? row.knownTierLimits : 'Unknown (not returned by probe)');

  pushCard(` ${span('RPM:', tok.textMuted, { restoreBgHex: boxBg })} ${span(rpmText, tok.textPrimary, { restoreBgHex: boxBg })}   ${span('RPD:', tok.textMuted, { restoreBgHex: boxBg })} ${span(rpdText, tok.textPrimary, { restoreBgHex: boxBg })}`);
  pushCard(` ${span('TPM:', tok.textMuted, { restoreBgHex: boxBg })} ${span(clipText(tpmText, Math.max(16, innerW - 36)), tok.textSecondary, { restoreBgHex: boxBg })}   ${span('TPD:', tok.textMuted, { restoreBgHex: boxBg })} ${span('Not supported', tok.textMuted, { restoreBgHex: boxBg })}`);
  pushCard(` ${span('Observed (local):', tok.textMuted, { restoreBgHex: boxBg })} ${span(`${prof.totalRequestsToday ?? totalTelReqs} req · ${prof.totalTokensToday ?? 0} tok`, tok.textPrimary, { restoreBgHex: boxBg })}   ${span('Errors:', tok.textMuted, { restoreBgHex: boxBg })} ${span(String(errCount), errCount > 0 ? tok.statusWarning : tok.textMuted, { restoreBgHex: boxBg })}   ${span('Cost:', tok.textMuted, { restoreBgHex: boxBg })} ${span('Not supported', tok.textMuted, { restoreBgHex: boxBg })}`);
  pushCard(` ${span('Latency:', tok.textMuted, { restoreBgHex: boxBg })} ${span(spark, tok.accentSecondary, { restoreBgHex: boxBg })}   ${span('Cooldown:', tok.textMuted, { restoreBgHex: boxBg })} ${span(cooldownSec > 0 ? `${cooldownSec}s` : 'None', cooldownSec > 0 ? tok.statusWarning : tok.textMuted, { restoreBgHex: boxBg })}   ${span('Reset:', tok.textMuted, { restoreBgHex: boxBg })} ${span(row.retryAfterText || report.nextResetInText || 'Unknown', tok.textSecondary, { restoreBgHex: boxBg })}`);

  if (row.detail) {
    for (const w of wrapText(`Detail: ${row.detail}`, Math.max(20, innerW - 2))) {
      pushCard(` ${span(w, tok.statusWarning, { restoreBgHex: boxBg })}`);
    }
  }
  out.push(`  ${span(ic.hRule.repeat(innerW), tok.borderFocused, { restoreBgHex: bgHex })}`);
  return out;
}

export function renderQuotaWorkspace(state: TuiState, width: number, bgHex: string): string[] {
  if (state.quota.measuring) {
    return renderMeasuringView(state, width, bgHex);
  }

  const tok = activeTokens();
  const ic = icons();
  const q = state.quota;
  const lines: string[] = [];

  if (q.lastError) {
    lines.push(`  ${span(`${ic.failure} Quota check error:`, tok.statusError, { bold: true, restoreBgHex: bgHex })} ${span(clipText(q.lastError, Math.max(20, width - 26)), tok.textPrimary, { restoreBgHex: bgHex })}`);
    lines.push('');
  }

  if (q.lastSingleKeyReport && !q.lastReport) {
    lines.push(...renderSingleKeyReportView(q.lastSingleKeyReport, width, bgHex));
  }

  const report = q.lastReport;
  const profilesCount = Object.keys(state.data.profilesDb.profiles).length;
  const totalKeySlots = state.data.totalKeySlots;

  if (!report) {
    // Truthful pre-measurement overview using locally observed telemetry only (zero API requests)
    const tel = state.data.telemetry;
    const readySlots = tel.filter(t => t.cooldownRemainingMs === 0).length;
    const exhaustedSlots = tel.filter(t => t.cooldownRemainingMs > 0 && t.cooldownScope === 'DAILY').length;
    const limitedSlots = tel.filter(t => t.cooldownRemainingMs > 0 && t.cooldownScope !== 'DAILY').length;
    const obsReqs = tel.reduce((s, t) => s + t.usedRpdToday, 0);
    const obsToks = tel.reduce((s, t) => s + t.usedTokensToday, 0);

    lines.push(`  ${span('Quota Monitor', tok.textPrimary, { bold: true, restoreBgHex: bgHex })}  ${span('Idle · no live probe yet', tok.textMuted, { restoreBgHex: bgHex })}`);
    lines.push(`  ${span(ic.hRule.repeat(Math.max(12, width - 4)), tok.borderSubtle, { restoreBgHex: bgHex })}`);
    lines.push('');
    lines.push(`  ${span('Configured inventory (local)', tok.textSecondary, { bold: true, restoreBgHex: bgHex })}`);
    lines.push(
      `    ${span('Profiles:', tok.textMuted, { restoreBgHex: bgHex })} ${span(String(profilesCount), tok.textPrimary, { bold: true, restoreBgHex: bgHex })}   ` +
      `${span('API key slots:', tok.textMuted, { restoreBgHex: bgHex })} ${span(String(totalKeySlots), tok.textPrimary, { bold: true, restoreBgHex: bgHex })}   ` +
      `${span('Tracked key×model slots:', tok.textMuted, { restoreBgHex: bgHex })} ${span(String(tel.length), tok.textPrimary, { bold: true, restoreBgHex: bgHex })}`
    );
    lines.push(
      `    ${span('Session ready:', tok.textMuted, { restoreBgHex: bgHex })} ${span(tel.length > 0 ? `${readySlots}/${tel.length}` : 'Not probed', tok.statusSuccess, { restoreBgHex: bgHex })}   ` +
      `${span('Cooldown:', tok.textMuted, { restoreBgHex: bgHex })} ${span(String(limitedSlots), limitedSlots > 0 ? tok.statusWarning : tok.textMuted, { restoreBgHex: bgHex })}   ` +
      `${span('Exhausted:', tok.textMuted, { restoreBgHex: bgHex })} ${span(String(exhaustedSlots), exhaustedSlots > 0 ? tok.statusError : tok.textMuted, { restoreBgHex: bgHex })}`
    );
    lines.push(
      `    ${span('Observed (local):', tok.textMuted, { restoreBgHex: bgHex })} ${span(`${obsReqs} req · ${obsToks} tok`, tok.accentSecondary, { restoreBgHex: bgHex })}  ` +
      `${span('(0 observed ≠ unlimited quota)', tok.textMuted, { restoreBgHex: bgHex })}`
    );
    lines.push('');
    lines.push(`  ${span(`${ic.info} Press [r] or type "quota" to run standard probe, [a] for "quota --all", or [w] for watch mode.`, tok.textSecondary, { restoreBgHex: bgHex })}`);
    lines.push(`  ${span('  AutoTask never polls provider APIs in the background just to fill this screen.', tok.textMuted, { restoreBgHex: bgHex })}`);
    return lines;
  }

  // Truthful separated summary counters from real QuotaCheckReport (Section 10.3)
  const uniqueKeyHints = new Set(report.profiles.map(p => `${p.provider || 'unknown'}:${p.keyHint}`)).size;
  const uniqueModels = new Set(report.profiles.flatMap(p => p.results.map(r => r.model))).size;
  const allResults = report.profiles.flatMap(p => p.results);
  const availCount = allResults.filter(r => r.state === 'AVAILABLE').length;
  const limitedCount = allResults.filter(r => r.state === 'RPM_TPM_LIMITED').length;
  const exhaustedCount = allResults.filter(r => r.state === 'DAILY_EXHAUSTED').length;
  const unavailCount = allResults.length - availCount - limitedCount - exhaustedCount;
  const obsReqs = report.profiles.reduce((s, p) => s + (p.totalRequestsToday || 0), 0);
  const obsToks = report.profiles.reduce((s, p) => s + (p.totalTokensToday || 0), 0);
  const checkedAtShort = report.checkedAt ? report.checkedAt.replace('T', ' ').slice(0, 19) : 'Unknown';

  lines.push(`  ${span('Quota Monitor', tok.textPrimary, { bold: true, restoreBgHex: bgHex })}  ${span(`Checked ${checkedAtShort} UTC · Reset in ${report.nextResetInText || 'Unknown'}`, tok.textMuted, { restoreBgHex: bgHex })}`);
  lines.push(`  ${span(ic.hRule.repeat(Math.max(12, width - 4)), tok.borderSubtle, { restoreBgHex: bgHex })}`);

  // Separated counters line 1: Inventory
  lines.push(
    `  ${span('API keys:', tok.textMuted, { restoreBgHex: bgHex })} ${span(String(uniqueKeyHints), tok.textPrimary, { bold: true, restoreBgHex: bgHex })}  ` +
    `${span('Profiles:', tok.textMuted, { restoreBgHex: bgHex })} ${span(String(report.profiles.length), tok.textPrimary, { bold: true, restoreBgHex: bgHex })}  ` +
    `${span('Models:', tok.textMuted, { restoreBgHex: bgHex })} ${span(String(uniqueModels), tok.textPrimary, { bold: true, restoreBgHex: bgHex })}  ` +
    `${span('Key×Model slots:', tok.textMuted, { restoreBgHex: bgHex })} ${span(String(allResults.length), tok.accentPrimary, { bold: true, restoreBgHex: bgHex })}`
  );
  // Separated counters line 2: Status
  lines.push(
    `  ${span(`${ic.success} ${availCount} available`, tok.statusSuccess, { restoreBgHex: bgHex })}  ` +
    `${span(`${ic.warning} ${limitedCount} rate limited`, limitedCount > 0 ? tok.statusWarning : tok.textMuted, { restoreBgHex: bgHex })}  ` +
    `${span(`${ic.failure} ${exhaustedCount} exhausted`, exhaustedCount > 0 ? tok.statusError : tok.textMuted, { restoreBgHex: bgHex })}  ` +
    `${span(`${ic.pending} ${unavailCount} unavail/unsupp`, tok.textMuted, { restoreBgHex: bgHex })}`
  );
  // Separated counters line 3: Observed (local)
  lines.push(
    `  ${span('Observed (local):', tok.textMuted, { restoreBgHex: bgHex })} ${span(`${obsReqs} req · ${obsToks} tok`, tok.accentSecondary, { restoreBgHex: bgHex })}  ` +
    `${span('(local telemetry ≠ provider remaining quota)', tok.textMuted, { restoreBgHex: bgHex })}`
  );

  // Shared Quota Scope Banner (Section 10.4)
  if (report.sharedProjectSuspected) {
    const warnMsg = report.sharedProjectReason || 'Multiple API keys appear to share one Google Cloud Project quota pool — limits do NOT stack.';
    lines.push('');
    const wrappedWarn = wrapText(`Shared quota scope: ${warnMsg}`, Math.max(24, width - 6));
    wrappedWarn.forEach((wl, idx) => {
      lines.push(`  ${idx === 0 ? span(`${ic.warning} `, tok.statusWarning, { bold: true, restoreBgHex: bgHex }) : '  '}${span(wl, idx === 0 ? tok.statusWarning : tok.textSecondary, { bold: idx === 0, restoreBgHex: bgHex })}`);
    });
  } else {
    for (const wl of wrapText(`${ic.info} Quota scope: Gemini keys in the same GCP Project share quota; limits do not stack per key.`, Math.max(24, width - 4))) {
      lines.push(`  ${span(wl, tok.textMuted, { restoreBgHex: bgHex })}`);
    }
  }

  // Filter toolbar
  lines.push('');
  lines.push(
    `  ${span('Filters', tok.textMuted, { restoreBgHex: bgHex })}  ` +
    `${span(`[f] Provider: ${q.providerFilter}`, q.providerFilter === 'ALL' ? tok.textSecondary : tok.accentSecondary, { bold: q.providerFilter !== 'ALL', restoreBgHex: bgHex })}   ` +
    `${span(`[s] State: ${q.stateFilter}`, q.stateFilter === 'ALL' ? tok.textSecondary : tok.accentPrimary, { bold: q.stateFilter !== 'ALL', restoreBgHex: bgHex })}   ` +
    `${span('[Enter] Key detail · [r] Re-probe · [a] Probe all', tok.textMuted, { restoreBgHex: bgHex })}`
  );
  lines.push('');

  // Key×Model Matrix Table
  const rows = buildQuotaMatrixRows(state);
  if (rows.length === 0) {
    lines.push(`  ${span(`${ic.pending} No key×model slots match the current filters.`, tok.textSecondary, { restoreBgHex: bgHex })}`);
    return lines;
  }

  const clampedSel = Math.max(0, Math.min(q.selectedRow, rows.length - 1));
  const isCompact = width < 76;
  const showScope = width >= 96;
  const showLatency = width >= 76;

  const slotW = isCompact ? 10 : 12;
  const provW = isCompact ? 6 : 7;
  const stateW = isCompact ? 8 : 13;
  const latW = showLatency ? 6 : 0;
  const scopeW = showScope ? 12 : 0;
  const quotaW = isCompact ? 13 : 16;
  const fixedW = 4 + slotW + 1 + provW + 1 + stateW + 1 + quotaW + (showLatency ? 1 + latW : 0) + (showScope ? 1 + scopeW : 0);
  const modelW = Math.max(14, width - fixedW - 2);

  const hdr =
    `    ` +
    `${span(padEndDisplay('Key Slot', slotW), tok.textMuted, { bold: true, restoreBgHex: bgHex })} ` +
    `${span(padEndDisplay('Prov', provW), tok.textMuted, { bold: true, restoreBgHex: bgHex })} ` +
    `${span(padEndDisplay('Model', modelW), tok.textMuted, { bold: true, restoreBgHex: bgHex })} ` +
    `${span(padEndDisplay('State', stateW), tok.textMuted, { bold: true, restoreBgHex: bgHex })} ` +
    `${span(padEndDisplay('Quota / Usage', quotaW), tok.textMuted, { bold: true, restoreBgHex: bgHex })}` +
    (showLatency ? ` ${span(padStartDisplay('Lat', latW), tok.textMuted, { bold: true, restoreBgHex: bgHex })}` : '') +
    (showScope ? ` ${span(padEndDisplay('Scope', scopeW), tok.textMuted, { bold: true, restoreBgHex: bgHex })}` : '');
  lines.push(hdr);

  rows.forEach((row, idx) => {
    const isSel = idx === clampedSel;
    const rowBg = isSel ? tok.selectionBg : bgHex;
    const marker = isSel ? span('▎', tok.accentPrimary, { bold: true, restoreBgHex: rowBg }) : ' ';
    const sv = stateVisual(row.state);

    // Honest Quota/Usage cell: horizontal bar ONLY when denominator is known
    let quotaCell: string;
    if (row.rpdLimit != null && row.rpdLimit > 0) {
      quotaCell = renderQuotaBar({
        used: row.usedRpdToday ?? 0,
        limit: row.rpdLimit,
        width: isCompact ? 6 : 8,
        unit: 'RPD'
      });
    } else if (row.rpmLimit != null && row.rpmLimit > 0) {
      quotaCell = renderQuotaBar({
        used: row.usedRpm60s ?? 0,
        limit: row.rpmLimit,
        width: isCompact ? 6 : 8,
        unit: 'RPM'
      });
    } else if (row.state === 'NOT_FOUND') {
      quotaCell = 'Not supported';
    } else if (row.usedRpdToday != null) {
      quotaCell = `${row.usedRpdToday} obs / Unk`;
    } else {
      quotaCell = 'Unknown limit';
    }

    const scopeShort = describeQuotaScope(row.provider, row.endpoint).replace('Project / Key', 'Project/Key');
    const rowStr =
      `  ${marker} ` +
      `${span(padEndDisplay(clipText(row.keySlot, slotW), slotW), isSel ? tok.selectionFg : tok.textPrimary, { bold: isSel, restoreBgHex: rowBg })} ` +
      `${span(padEndDisplay(clipText(row.provider.toUpperCase(), provW), provW), tok.accentSecondary, { restoreBgHex: rowBg })} ` +
      `${span(padEndDisplay(clipText(row.model, modelW), modelW), isSel ? tok.textPrimary : tok.textSecondary, { restoreBgHex: rowBg })} ` +
      `${span(padEndDisplay(isCompact ? sv.shortLabel : sv.label, stateW), tok[sv.colorKey], { bold: isSel, restoreBgHex: rowBg })} ` +
      `${span(padEndDisplay(clipText(quotaCell, quotaW), quotaW), tok.textSecondary, { restoreBgHex: rowBg })}` +
      (showLatency ? ` ${span(padStartDisplay(row.latencyMs > 0 ? `${row.latencyMs}ms` : '—', latW), tok.textMuted, { restoreBgHex: rowBg })}` : '') +
      (showScope ? ` ${span(padEndDisplay(clipText(scopeShort, scopeW), scopeW), tok.textMuted, { restoreBgHex: rowBg })}` : '');

    lines.push(surfaceSlice(rowStr, width, rowBg));

    // Inline expandable detail drawer right beneath selected row when detailOpen
    if (isSel && q.detailOpen) {
      lines.push(...renderKeyDetailPanel(row, report, state, width, bgHex));
    }
  });

  if (q.lastSingleKeyReport) {
    lines.push('');
    lines.push(...renderSingleKeyReportView(q.lastSingleKeyReport, width, bgHex));
  }

  return lines;
}
