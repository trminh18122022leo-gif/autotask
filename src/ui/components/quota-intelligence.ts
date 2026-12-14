/** AUTOTASK — QUOTA INTELLIGENCE CENTER (Presentation-Only Visualization Components).
 * Translates existing Model Center profiles, Key-Slot telemetry, and QuotaCheckReport into
 * truthful, responsive terminal views. Never issues API requests or fabricates missing metrics.
 */
import { activeTokens, theme } from '../themes.js';
import { icons, styleFg } from '../design-system/capabilities.js';
import { getViewport } from '../layout/responsive.js';
import {
  formatKeyValueLine,
  renderCardLines,
  renderDataTableLines,
  renderEmptyStateLines,
  renderQuotaBar,
  renderResponsiveCardPair,
  renderStatusIndicator
} from './primitives.js';
import { renderSparkline } from '../tokyo.js';
import { getProfileKeySlots, getRoutePlan } from '../../model-center/routing.js';
import { countTotalProfileKeySlots } from '../../model-center/key-manager.js';
import { getModelKey, maskApiKey } from '../../model-center/keyring.js';
import {
  formatTokenShort,
  type ModelQuotaProbeResult,
  type ProfileQuotaSummary,
  type QuotaCheckReport
} from '../../model-center/quota-checker.js';
import type { KeySlotTelemetryView } from '../../model-center/model-router.js';
import type { ModelProfilesDb, StoredProfile } from '../../model-center/types.js';

export type HonestQuotaState =
  | 'AVAILABLE'
  | 'NEAR LIMIT'
  | 'EXHAUSTED'
  | 'RATE LIMITED'
  | 'NOT CONFIGURED'
  | 'UNKNOWN'
  | 'UNAVAILABLE'
  | 'NOT SUPPORTED'
  | 'STALE'
  | 'LOCAL';

export function mapProbeStateToIndicator(r: ModelQuotaProbeResult): string {
  if (r.state === 'AVAILABLE') {
    const rpdRatio = r.rpdLimit && r.rpdLimit > 0 ? (r.usedRpdToday || 0) / r.rpdLimit : 0;
    const rpmRatio = r.rpmLimit && r.rpmLimit > 0 ? (r.usedRpm60s || 0) / r.rpmLimit : 0;
    if (rpdRatio >= 0.8 || rpmRatio >= 0.8) {
      return renderStatusIndicator('near_limit', 'NEAR LIMIT', false);
    }
    return renderStatusIndicator('available', 'AVAILABLE', false);
  }
  if (r.state === 'DAILY_EXHAUSTED') {
    return renderStatusIndicator('exhausted', 'EXHAUSTED', false);
  }
  if (r.state === 'RPM_TPM_LIMITED') {
    return renderStatusIndicator('rate_limited', `RATE LIMITED (${r.rateLimitSubScope || 'RPM/TPM'})`, false);
  }
  if (r.state === 'NOT_FOUND') {
    return renderStatusIndicator('not_supported', 'NOT SUPPORTED', false);
  }
  if (r.state === 'AUTH_ERROR') {
    return renderStatusIndicator('auth_required', 'AUTH ERROR', false);
  }
  return renderStatusIndicator('unavailable', 'UNAVAILABLE', false);
}

export function describeQuotaScope(provider?: string, endpoint?: string): string {
  const ep = (endpoint || '').toLowerCase();
  if (/localhost|127\.0\.0\.1|::1/.test(ep)) return 'LOCAL';
  if (provider === 'gemini') return 'Project / Key (Gemini)';
  if (provider === 'openai') return 'Org / Project (OpenAI)';
  if (provider === 'anthropic') return 'Org / Workspace (Anthropic)';
  if (provider === 'groq') return 'Org / Key (Groq)';
  return 'Provider / Unknown';
}

export function describeLimitSource(src?: string): string {
  if (src === 'API_HEADER') return 'Provider Header';
  if (src === 'API_ERROR') return 'Provider 429';
  if (src === 'TIER_DEFAULT') return 'Tier Estimate';
  return 'Local Observed';
}

/** Overview dashboard cards for AUTOTASK — QUOTA INTELLIGENCE CENTER. */
export function renderQuotaIntelligenceOverviewLines(
  db: ModelProfilesDb,
  telemetrySnap: KeySlotTelemetryView[],
  lastReport?: QuotaCheckReport | null,
  cols?: number
): string[] {
  const tok = activeTokens();
  const profileIds = Object.keys(db.profiles || {});
  const totalKeys = countTotalProfileKeySlots(db);
  const providers = Array.from(new Set(profileIds.map(id => db.profiles[id].provider.toUpperCase())));
  const routePlan = getRoutePlan(db);

  const totalReqToday = telemetrySnap.reduce((s, t) => s + t.usedRpdToday, 0);
  const totalTokToday = telemetrySnap.reduce((s, t) => s + t.usedTokensToday, 0);
  const coolingNow = telemetrySnap.filter(t => t.cooldownRemainingMs > 0).length;
  const knownRpdCap = telemetrySnap.reduce((s, t) => s + (t.limits?.rpd || 0), 0);
  const lats = telemetrySnap
    .map(t => t.avgLatencyMs)
    .filter((x): x is number => typeof x === 'number' && x > 0);

  const primaryStatus = routePlan.primary
    ? `${routePlan.primary} (${db.profiles[routePlan.primary]?.model || 'unknown'})`
    : renderStatusIndicator('not_configured', 'NOT CONFIGURED', false);

  const refreshStatus = lastReport?.checkedAt
    ? `${lastReport.checkedAt.replace('T', ' ').slice(0, 19)} UTC`
    : renderStatusIndicator('unknown', 'Chưa đo live (dữ liệu phiên cục bộ)', false);

  const leftLines = [
    formatKeyValueLine('Providers', providers.length > 0 ? providers.join(', ') : 'Chưa cấu hình', providers.length > 0 ? tok.textHigh : tok.textMuted, 16),
    formatKeyValueLine('Profiles / Keys', `${profileIds.length} profile · ${totalKeys} key slot`, tok.accentSecondary, 16),
    `  ${styleFg('Model mặc định  ', tok.textMuted)}  ${routePlan.primary ? styleFg(primaryStatus, tok.statusSuccess, { bold: true }) : primaryStatus}`,
    formatKeyValueLine('Fallbacks', routePlan.fallbacks.length > 0 ? `${routePlan.fallbacks.length} (${routePlan.fallbacks.join(' → ')})` : 'Chưa cấu hình', routePlan.fallbacks.length > 0 ? tok.textPrimary : tok.textMuted, 16),
    `  ${styleFg('Đo live gần nhất', tok.textMuted)}  ${typeof refreshStatus === 'string' && !refreshStatus.includes('\x1b') && lastReport ? styleFg(refreshStatus, tok.textSecondary) : refreshStatus}`
  ];

  const poolHealth = totalKeys === 0
    ? renderStatusIndicator('not_configured', 'NOT CONFIGURED', false)
    : coolingNow > 0
      ? renderStatusIndicator('rate_limited', `${coolingNow} slot đang cooldown`, false)
      : renderStatusIndicator('available', 'SẴN SÀNG (LOCAL)', false);

  const sharedWarn = lastReport?.sharedProjectSuspected
    ? renderStatusIndicator('warning', 'Nghi chung Project / trùng Key', false)
    : lastReport?.sharedProjectReason
      ? renderStatusIndicator('available', 'Phát hiện project tách biệt', false)
      : styleFg('Chưa kiểm tra phạm vi dùng chung', tok.textMuted);

  const rightLines = [
    `  ${styleFg('Trạng thái pool ', tok.textMuted)}  ${poolHealth}`,
    `  ${styleFg('Tiêu thụ phiên  ', tok.textMuted)}  ${renderQuotaBar({ used: totalReqToday, limit: knownRpdCap > 0 ? knownRpdCap : undefined, width: 12, unit: 'req', labelWhenUnknown: 'chưa có tổng cap' })}`,
    formatKeyValueLine('Token phiên', `${formatTokenShort(totalTokToday)} tok (quan sát cục bộ)`, tok.textPrimary, 16),
    `  ${styleFg('Độ trễ gần đây  ', tok.textMuted)}  ${lats.length > 0 ? `${renderSparkline(lats.slice(-14))} ${styleFg(`${Math.round(lats.reduce((a, b) => a + b, 0) / lats.length)}ms avg`, tok.accentSecondary)}` : styleFg('UNAVAILABLE (chưa có request)', tok.textMuted)}`,
    `  ${styleFg('Phạm vi Quota   ', tok.textMuted)}  ${sharedWarn}`
  ];

  return renderResponsiveCardPair(
    {
      title: 'AUTOTASK · QUOTA INTELLIGENCE',
      lines: leftLines,
      rightTag: `${totalKeys} KEYS`,
      tone: 'accent'
    },
    {
      title: 'LOCAL TELEMETRY & SCOPE',
      lines: rightLines,
      rightTag: (theme().density || 'standard').toUpperCase(),
      tone: coolingNow > 0 || lastReport?.sharedProjectSuspected ? 'warning' : 'default'
    },
    cols
  );
}

/** Detailed card for a single API key slot (never exposes plaintext secret). */
export function renderApiKeyDetailLines(opts: {
  profileId: string;
  profile: StoredProfile;
  slotId: string;
  telemetry: KeySlotTelemetryView[];
  probeSummary?: ProfileQuotaSummary;
  cols?: number;
}): string[] {
  const tok = activeTokens();
  const rawKey = getModelKey(opts.slotId);
  const masked = rawKey ? maskApiKey(rawKey) : '[MISSING KEY]';
  const slotTel = opts.telemetry.filter(t => t.profileId === opts.profileId && t.keySlot === opts.slotId);
  const reqToday = slotTel.reduce((s, t) => s + t.usedRpdToday, 0);
  const tokToday = slotTel.reduce((s, t) => s + t.usedTokensToday, 0);
  const lats = slotTel.map(t => t.avgLatencyMs).filter((x): x is number => typeof x === 'number' && x > 0);
  const maxCooldownMs = slotTel.reduce((m, t) => Math.max(m, t.cooldownRemainingMs || 0), 0);
  const scopeLabel = describeQuotaScope(opts.profile.provider, opts.profile.endpoint);

  const keyStatus = !rawKey
    ? renderStatusIndicator('not_configured', 'NOT CONFIGURED', false)
    : maxCooldownMs > 0
      ? renderStatusIndicator('rate_limited', `RATE LIMITED (${Math.ceil(maxCooldownMs / 1000)}s)`, false)
      : opts.profile.verifiedStatus === 'VERIFIED'
        ? renderStatusIndicator('available', 'VERIFIED', false)
        : opts.profile.verifiedStatus === 'FAILED'
          ? renderStatusIndicator('error', 'FAILED', false)
          : renderStatusIndicator('unknown', 'UNTESTED', false);

  const lines = [
    formatKeyValueLine('Key Slot Alias', opts.slotId, tok.textHigh, 20),
    formatKeyValueLine('Masked Identifier', masked, rawKey ? tok.accentSecondary : tok.statusError, 20),
    formatKeyValueLine('Provider / Model', `${opts.profile.provider.toUpperCase()} · ${opts.profile.model}`, tok.textPrimary, 20),
    formatKeyValueLine('Quota Scope', scopeLabel, tok.accentPrimary, 20),
    `  ${styleFg('Trạng thái kết nối  ', tok.textMuted)}  ${keyStatus}`,
    formatKeyValueLine('Local Session Usage', `${reqToday} req · ${formatTokenShort(tokToday)} tok (quan sát cục bộ)`, tok.textPrimary, 20),
    formatKeyValueLine('Latency trung bình', lats.length > 0 ? `${Math.round(lats.reduce((a, b) => a + b, 0) / lats.length)}ms` : 'UNAVAILABLE', tok.textSecondary, 20),
    formatKeyValueLine('Lần test gần nhất', opts.profile.lastTestedAt || 'Chưa test', tok.textMuted, 20),
    formatKeyValueLine('Chi tiết In/Out/Cost', 'NOT SUPPORTED (không thu thập bởi backend hiện tại)', tok.textDisabled, 20)
  ];

  if (opts.probeSummary) {
    const avail = opts.probeSummary.availableModelsCount ?? opts.probeSummary.results.filter(r => r.state === 'AVAILABLE').length;
    lines.push(formatKeyValueLine('Live Probe Models', `${avail}/${opts.probeSummary.results.length} AVAILABLE (${opts.probeSummary.listedModelsCount} listed)`, tok.statusSuccess, 20));
  }

  return renderCardLines({
    title: `API KEY DETAIL · ${opts.slotId}`,
    rightTag: opts.profile.provider.toUpperCase(),
    lines,
    width: getViewport(opts.cols).contentWidth,
    tone: !rawKey || maxCooldownMs > 0 ? 'warning' : 'accent'
  });
}

/** Key-by-model quota comparison table with truthful scope warning & presentation-only filters. */
export function renderQuotaComparisonLines(
  report: QuotaCheckReport,
  opts?: { providerFilter?: string; stateFilter?: string; compact?: boolean; cols?: number }
): string[] {
  const out: string[] = [];
  const tok = activeTokens();
  const ic = icons();
  const vp = getViewport(opts?.cols);
  const compact = opts?.compact ?? (vp.breakpoint === 'compact' || theme().density === 'compact');

  // Shared quota scope warning (Section 26.7: never imply shared keys multiply quota)
  if (report.sharedProjectReason) {
    out.push(
      ...renderCardLines({
        title: report.sharedProjectSuspected ? `${ic.warning} SHARED QUOTA SCOPE WARNING` : 'QUOTA SCOPE ANALYSIS',
        lines: [
          styleFg(report.sharedProjectReason, report.sharedProjectSuspected ? tok.statusWarning : tok.statusSuccess),
          ...(report.sharedProjectSuspected
            ? [styleFg('Các key chung project/khóa KHÔNG cộng dồn hạn mức ngày (RPD).', tok.textMuted)]
            : [])
        ],
        width: vp.contentWidth,
        tone: report.sharedProjectSuspected ? 'warning' : 'success'
      })
    );
    out.push('');
  }

  const rows: string[][] = [];
  const pFilter = (opts?.providerFilter || 'ALL').toLowerCase();
  const sFilter = (opts?.stateFilter || 'ALL').toUpperCase();

  for (const prof of report.profiles) {
    if (pFilter !== 'all' && (prof.provider || 'unknown').toLowerCase() !== pFilter) continue;
    const slotLabel = prof.keySlot && prof.keySlot !== prof.profileId
      ? `${prof.profileId}/${prof.keySlot}`
      : prof.profileId;

    for (const r of prof.results) {
      if (sFilter !== 'ALL' && r.state !== sFilter) continue;
      const rpmStr = r.rpmLimit !== undefined
        ? `${r.usedRpm60s || 0}/${r.rpmLimit}${r.rpmRemaining !== undefined ? ` (${r.rpmRemaining})` : ''}`
        : 'N/A';
      const tpmStr = r.tpmLimit !== undefined
        ? `${formatTokenShort(r.usedTpm60s || 0)}/${formatTokenShort(r.tpmLimit)}`
        : 'N/A';
      const rpdStr = r.rpdLimit !== undefined && r.rpdLimit > 0
        ? `${r.usedRpdToday || 0}/${formatTokenShort(r.rpdLimit)}`
        : `${r.usedRpdToday || 0} (chưa rõ)`;
      const sourceStr = describeLimitSource(r.limitSource);
      const latStr = r.latencyMs > 0 ? `${r.latencyMs}ms` : '—';

      rows.push([
        slotLabel,
        (prof.provider || 'N/A').toUpperCase(),
        r.model,
        mapProbeStateToIndicator(r),
        rpmStr,
        tpmStr,
        rpdStr,
        sourceStr,
        latStr
      ]);
    }
  }

  if (rows.length === 0) {
    out.push(
      ...renderEmptyStateLines(
        'Không có bản ghi quota khớp bộ lọc',
        `Bộ lọc hiện tại: provider=${opts?.providerFilter || 'ALL'}, state=${opts?.stateFilter || 'ALL'}.`,
        'Xóa bộ lọc hoặc chạy [Q] để thực hiện đo live.'
      )
    );
    return out;
  }

  const colsSpec = compact
    ? [
        { header: 'Key Slot', minWidth: 10, maxWidth: 18, priority: 1 },
        { header: 'Provider', minWidth: 7, maxWidth: 10, priority: 3 },
        { header: 'Model', minWidth: 16, maxWidth: 26, priority: 1 },
        { header: 'Trạng thái', minWidth: 12, maxWidth: 20, priority: 1 },
        { header: 'RPM', align: 'right' as const, minWidth: 7, maxWidth: 14, priority: 3 },
        { header: 'TPM', align: 'right' as const, minWidth: 8, maxWidth: 14, priority: 3 },
        { header: 'RPD', align: 'right' as const, minWidth: 8, maxWidth: 16, priority: 1 },
        { header: 'Nguồn', minWidth: 10, maxWidth: 15, priority: 3 },
        { header: 'Lat', align: 'right' as const, minWidth: 6, maxWidth: 8, priority: 2 }
      ]
    : [
        { header: 'Key Slot', minWidth: 12, maxWidth: 20, priority: 1 },
        { header: 'Provider', minWidth: 7, maxWidth: 10, priority: 2 },
        { header: 'Model', minWidth: 18, maxWidth: 28, priority: 1 },
        { header: 'Trạng thái', minWidth: 14, maxWidth: 22, priority: 1 },
        { header: 'RPM (60s)', align: 'right' as const, minWidth: 9, maxWidth: 14, priority: 2 },
        { header: 'TPM (60s)', align: 'right' as const, minWidth: 9, maxWidth: 14, priority: 3 },
        { header: 'RPD (Ngày)', align: 'right' as const, minWidth: 10, maxWidth: 16, priority: 1 },
        { header: 'Nguồn dữ liệu', minWidth: 12, maxWidth: 16, priority: 2 },
        { header: 'Latency', align: 'right' as const, minWidth: 7, maxWidth: 9, priority: 2 }
      ];

  out.push(...renderDataTableLines(colsSpec, rows, { indent: 2, cols: opts?.cols }));
  out.push(
    styleFg(
      `  ${ic.info} Thời điểm đo: ${report.checkedAt} · Reset RPD: ${report.vietnamResetTimeText}${report.nextResetInText ? ` (còn ${report.nextResetInText})` : ''}`,
      tok.textMuted
    )
  );
  return out;
}
