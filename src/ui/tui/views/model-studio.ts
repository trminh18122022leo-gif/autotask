/** AutoTask AI — Model Studio (V3 Section 6).
 * Premium split-pane interactive model selector replacing legacy scrolling numbered menus.
 * Strictly presentation-only: reads existing buildSelectableModelOptions, VERIFIED_CAPABILITIES,
 * DEFAULT_MODEL_RATE_LIMITS, local telemetry, and latest QuotaCheckReport.
 * ZERO network requests while opening, searching, filtering, or browsing.
 */
import { activeTokens } from '../../themes.js';
import { icons } from '../../design-system/capabilities.js';
import { clipText } from '../../layout/responsive.js';
import { describeQuotaScope } from '../../components/quota-intelligence.js';
import { buildSelectableModelOptions, type SelectableModelOption } from '../../../agent/cli.js';
import { VERIFIED_CAPABILITIES, inferCapabilities } from '../../../model-center/catalog.js';
import { DEFAULT_MODEL_RATE_LIMITS } from '../../../model-center/model-router.js';
import { getProfileKeySlots } from '../../../model-center/routing.js';
import type { ModelQuotaProbeResult } from '../../../model-center/quota-checker.js';
import { fitBox, joinPanelsHorizontal, span, surfaceSlice } from '../screen.js';
import {
  renderContextInspector,
  renderSearchableList,
  type InspectorSection,
  type SelectOptionItem,
  type StatusTone
} from '../components.js';
import type { ModelStudioCategory, TuiState } from '../types.js';

export const MODEL_STUDIO_CATEGORIES: ReadonlyArray<{ id: ModelStudioCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'auto', label: 'Auto' },
  { id: 'flash', label: 'Flash' },
  { id: 'lite', label: 'Lite' },
  { id: 'pro', label: 'Pro' },
  { id: 'text', label: 'Text' },
  { id: 'other', label: 'Other' }
] as const;

export interface ModelStudioEntry {
  option: SelectableModelOption;
  id: string;
  displayName: string;
  provider: string;
  category: Exclude<ModelStudioCategory, 'all'>;
  categoryLabel: string;
  isCurrent: boolean;
  isRecommended: boolean;
  description: string;
  visionLabel: string;
  visionTone: StatusTone;
  thinkingLabel: string;
  contextWindowLabel: string;
  configuredKeySlots: number;
  quotaScope: string;
  quotaStatusLabel: string;
  quotaStatusTone: StatusTone;
  isUnavailable: boolean;
  rpmText: string;
  rpdText: string;
  tpmText: string;
  tpdText: string;
  limitSourceLabel: string;
  observedUsageText: string;
  latencyText: string;
}

function classifyModelCategory(opt: SelectableModelOption, supportsVision: boolean): { cat: Exclude<ModelStudioCategory, 'all'>; label: string } {
  if (opt.mode === 'auto') return { cat: 'auto', label: 'Auto' };
  const id = (opt.modelId || opt.label).toLowerCase();
  if (/flash-lite|\bmini\b|\bhaiku\b|\binstant\b|\bnano\b/.test(id)) return { cat: 'lite', label: 'Lite' };
  if (/flash/.test(id)) return { cat: 'flash', label: 'Flash' };
  if (/\bpro\b|\bo1\b|\bo3\b|\bo4\b|opus|sonnet|gpt-4o|gpt-5|70b|r1/.test(id)) return { cat: 'pro', label: 'Pro' };
  if (!supportsVision || id.startsWith('gemma-')) return { cat: 'text', label: 'Text' };
  return { cat: 'other', label: 'Other' };
}

function resolveProviderForOption(opt: SelectableModelOption, state: TuiState): { provider: string; endpoint?: string; keySlots: number } {
  const db = state.data.profilesDb;
  if (opt.mode === 'auto') {
    const defId = db.default || Object.keys(db.profiles)[0];
    const defProf = defId ? db.profiles[defId] : undefined;
    return {
      provider: defProf?.provider || 'multi',
      endpoint: defProf?.endpoint,
      keySlots: state.data.totalKeySlots
    };
  }
  if (opt.profileId && db.profiles[opt.profileId]) {
    const prof = db.profiles[opt.profileId];
    return {
      provider: prof.provider,
      endpoint: prof.endpoint,
      keySlots: getProfileKeySlots(opt.profileId, prof).length
    };
  }
  const lowerId = (opt.modelId || '').toLowerCase();
  const inferredProv = lowerId.startsWith('gemini') || lowerId.startsWith('gemma')
    ? 'gemini'
    : lowerId.startsWith('claude')
      ? 'anthropic'
      : lowerId.startsWith('gpt') || /^o[134]\b/.test(lowerId)
        ? 'openai'
        : lowerId.includes('llama') || lowerId.includes('mixtral')
          ? 'groq'
          : 'custom';
  let slots = 0;
  let endpoint: string | undefined;
  for (const [pid, prof] of Object.entries(db.profiles)) {
    if (prof.provider === inferredProv && prof.verifiedStatus !== 'FAILED') {
      slots += getProfileKeySlots(pid, prof).length;
      if (!endpoint) endpoint = prof.endpoint;
    }
  }
  return { provider: inferredProv, endpoint, keySlots: slots };
}

function formatContextWindow(tokens?: number): string {
  if (!tokens || tokens <= 0) return 'Unknown';
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(tokens % 1_000_000 === 0 ? 0 : 1)}M tok`;
  if (tokens >= 1_000) return `${Math.round(tokens / 1_000)}K tok`;
  return `${tokens} tok`;
}

function formatCompactTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

/** Builds complete local Model Studio entries without making ANY network/API requests. */
export function buildModelStudioEntries(state: TuiState): ModelStudioEntry[] {
  const options = buildSelectableModelOptions(state.data.profilesDb);
  const currentOverride = state.modelOverride?.trim().toLowerCase();
  const currentProfile = state.profileOverride;
  const lastReport = state.quota.lastReport;
  const telemetry = state.data.telemetry;

  return options.map((opt, idx) => {
    const modelId = opt.modelId || 'auto';
    const provInfo = resolveProviderForOption(opt, state);
    const verified = opt.modelId ? VERIFIED_CAPABILITIES[opt.modelId] : undefined;
    const inferred = opt.modelId ? inferCapabilities(opt.modelId) : undefined;
    const supportsVision = opt.mode === 'auto'
      ? true
      : Boolean(verified ? verified.vision : inferred?.vision);

    const { cat, label: categoryLabel } = classifyModelCategory(opt, supportsVision);

    const isCurrent = opt.mode === 'auto'
      ? !currentOverride
      : Boolean(
          currentOverride &&
          opt.modelId?.toLowerCase() === currentOverride &&
          (!currentProfile || !opt.profileId || currentProfile === opt.profileId)
        );

    // Match local telemetry & latest probe results if available (strictly local read)
    const matchedTel = opt.mode === 'auto'
      ? telemetry
      : telemetry.filter(t => t.model.toLowerCase() === modelId.toLowerCase());
    const probeResults: ModelQuotaProbeResult[] = [];
    if (lastReport) {
      for (const p of lastReport.profiles) {
        for (const r of p.results) {
          if (opt.mode === 'auto' || r.model.toLowerCase() === modelId.toLowerCase()) {
            probeResults.push(r);
          }
        }
      }
    }

    // Honest Quota Status (never infers availability merely because model ID is in config)
    let quotaStatusLabel = 'Unprobed';
    let quotaStatusTone: StatusTone = 'muted';
    let isUnavailable = false;
    if (opt.mode === 'auto') {
      if (probeResults.length > 0) {
        const avail = probeResults.filter(r => r.state === 'AVAILABLE').length;
        quotaStatusLabel = `${avail}/${probeResults.length} avail`;
        quotaStatusTone = avail > 0 ? 'success' : 'warning';
      } else {
        quotaStatusLabel = 'Auto pool';
        quotaStatusTone = 'accent';
      }
    } else if (probeResults.length > 0) {
      if (probeResults.some(r => r.state === 'AVAILABLE')) {
        quotaStatusLabel = 'Available';
        quotaStatusTone = 'success';
      } else if (probeResults.some(r => r.state === 'RPM_TPM_LIMITED')) {
        quotaStatusLabel = 'Rate limited';
        quotaStatusTone = 'warning';
      } else if (probeResults.some(r => r.state === 'DAILY_EXHAUSTED')) {
        quotaStatusLabel = 'Exhausted';
        quotaStatusTone = 'error';
        isUnavailable = true;
      } else if (probeResults.some(r => r.state === 'NOT_FOUND')) {
        quotaStatusLabel = 'Not supported';
        quotaStatusTone = 'muted';
        isUnavailable = true;
      } else {
        quotaStatusLabel = 'Unavailable';
        quotaStatusTone = 'warning';
        isUnavailable = true;
      }
    } else if (matchedTel.some(t => t.cooldownRemainingMs > 0 && t.cooldownScope === 'DAILY')) {
      quotaStatusLabel = 'Exhausted';
      quotaStatusTone = 'error';
      isUnavailable = true;
    } else if (matchedTel.some(t => t.cooldownRemainingMs > 0)) {
      quotaStatusLabel = 'Cooldown';
      quotaStatusTone = 'warning';
    }

    // Rate limits: clearly separate provider-reported vs tier reference vs unknown
    const refLim = opt.modelId ? DEFAULT_MODEL_RATE_LIMITS[opt.modelId] : undefined;
    const sampleProbe = probeResults[0];
    const sampleTel = matchedTel[0];
    const rpmUsed = matchedTel.reduce((s, t) => s + t.usedRpm60s, 0);
    const rpdUsed = matchedTel.reduce((s, t) => s + t.usedRpdToday, 0);
    const tpmUsed = matchedTel.reduce((s, t) => s + t.usedTpm60s, 0);
    const tokUsed = matchedTel.reduce((s, t) => s + t.usedTokensToday, 0);

    const rpmLim = sampleProbe?.rpmLimit ?? sampleTel?.limits.rpm ?? refLim?.rpm;
    const rpdLim = sampleProbe?.rpdLimit ?? sampleTel?.limits.rpd ?? refLim?.rpd;
    const tpmLim = sampleProbe?.tpmLimit ?? sampleTel?.limits.tpm ?? refLim?.tpm;
    const rawSource = sampleProbe?.limitSource ?? sampleTel?.limitSource;
    const limitSourceLabel = opt.mode === 'auto'
      ? 'Per-model active pool'
      : rawSource === 'API_HEADER'
        ? 'Verified (provider header)'
        : rawSource === 'API_ERROR'
          ? 'Observed (provider 429)'
          : refLim
            ? 'Ref limit (tier default)'
            : 'Unknown (not probed)';

    const rpmText = opt.mode === 'auto'
      ? 'Dynamic by active model'
      : rpmLim != null
        ? `${rpmUsed}/${rpmLim} req/min`
        : (rpmUsed > 0 ? `${rpmUsed} obs / Unknown limit` : 'Unknown');
    const rpdText = opt.mode === 'auto'
      ? 'Dynamic by active model'
      : rpdLim != null
        ? `${rpdUsed}/${rpdLim} req/day`
        : (rpdUsed > 0 ? `${rpdUsed} obs / Unknown limit` : 'Unknown');
    const tpmText = opt.mode === 'auto'
      ? 'Dynamic by active model'
      : tpmLim != null
        ? `${formatCompactTokens(tpmUsed)}/${formatCompactTokens(tpmLim)} tok/min`
        : 'Unknown';
    const tpdText = 'Not supported';

    const latencies = [
      ...probeResults.filter(r => r.latencyMs > 0).map(r => r.latencyMs),
      ...matchedTel.filter(t => (t.avgLatencyMs ?? 0) > 0).map(t => Math.round(t.avgLatencyMs!))
    ];
    const latencyText = latencies.length > 0
      ? `${Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)} ms (observed)`
      : 'Not measured yet';

    const observedUsageText = rpdUsed > 0 || tokUsed > 0
      ? `${rpdUsed} req · ${formatCompactTokens(tokUsed)} tok (local)`
      : '0 req · 0 tok (local)';

    const visionLabel = opt.mode === 'auto'
      ? 'Auto-routes Vision & Text'
      : verified
        ? (verified.vision ? 'Vision + Text (Verified)' : 'Text only (Verified)')
        : (inferred?.vision ? 'Vision (Inferred)' : 'Text / Unverified');
    const visionTone: StatusTone = opt.mode === 'auto' || (verified?.vision) ? 'success' : (verified && !verified.vision ? 'muted' : 'warning');

    const thinkingLabel = opt.mode === 'auto'
      ? 'Enabled for complex tasks'
      : (sampleProbe?.supportsThinking || /pro|3\.6|3\.7|3\.8|o1|o3|o4|sonnet|r1/i.test(modelId))
        ? 'Supported'
        : 'Standard';

    return {
      option: opt,
      id: opt.mode === 'auto' ? '__auto__' : `${opt.profileId || provInfo.provider}:${modelId}`,
      displayName: opt.mode === 'auto' ? 'Auto Smart Routing' : opt.label,
      provider: provInfo.provider.toUpperCase(),
      category: cat,
      categoryLabel,
      isCurrent,
      isRecommended: idx === 0 && opt.mode === 'auto',
      description: opt.description,
      visionLabel,
      visionTone,
      thinkingLabel,
      contextWindowLabel: opt.mode === 'auto' ? 'Up to 1M tok' : formatContextWindow(verified?.contextWindow ?? sampleProbe?.inputTokenLimit),
      configuredKeySlots: provInfo.keySlots,
      quotaScope: opt.mode === 'auto' ? 'Multi-provider / Project pool' : describeQuotaScope(provInfo.provider, provInfo.endpoint),
      quotaStatusLabel,
      quotaStatusTone,
      isUnavailable,
      rpmText,
      rpdText,
      tpmText,
      tpdText,
      limitSourceLabel,
      observedUsageText,
      latencyText
    };
  });
}

/** Local, instant presentation-only filtering by category + search query. */
export function filterModelStudioEntries(
  entries: ModelStudioEntry[],
  category: ModelStudioCategory,
  searchQuery: string
): ModelStudioEntry[] {
  const q = searchQuery.trim().toLowerCase();
  return entries.filter(e => {
    if (category !== 'all' && e.category !== category) return false;
    if (!q) return true;
    return (
      e.displayName.toLowerCase().includes(q) ||
      (e.option.modelId || '').toLowerCase().includes(q) ||
      e.provider.toLowerCase().includes(q) ||
      e.categoryLabel.toLowerCase().includes(q) ||
      e.description.toLowerCase().includes(q)
    );
  });
}

function buildInspectorSections(entry: ModelStudioEntry): InspectorSection[] {
  return [
    {
      title: 'Capabilities',
      rows: [
        { label: 'Category', value: entry.isRecommended ? `${entry.categoryLabel} (Recommended)` : entry.categoryLabel, tone: entry.isRecommended ? 'accent' : undefined },
        { label: 'Modalities', value: entry.visionLabel, tone: entry.visionTone },
        { label: 'Reasoning', value: entry.thinkingLabel },
        { label: 'Context', value: entry.contextWindowLabel }
      ]
    },
    {
      title: 'Rate limits & quota',
      rows: [
        { label: 'Status', value: entry.quotaStatusLabel, tone: entry.quotaStatusTone, bold: true },
        { label: 'Limit source', value: entry.limitSourceLabel, tone: 'muted' },
        { label: 'RPM', value: entry.rpmText },
        { label: 'RPD', value: entry.rpdText },
        { label: 'TPM', value: entry.tpmText },
        { label: 'TPD', value: entry.tpdText, tone: 'muted' }
      ]
    },
    {
      title: 'Keys & local telemetry',
      rows: [
        { label: 'Key slots', value: entry.configuredKeySlots > 0 ? `${entry.configuredKeySlots} configured` : 'None configured', tone: entry.configuredKeySlots > 0 ? 'info' : 'warning' },
        { label: 'Quota scope', value: entry.quotaScope, tone: 'muted' },
        { label: 'Observed', value: entry.observedUsageText, tone: 'info' },
        { label: 'Latency', value: entry.latencyText, tone: 'muted' }
      ]
    }
  ];
}

/** Renders the full responsive Model Studio (Wide split-pane / Standard stacked / Narrow single-col + toggle detail). */
export function renderModelStudioScreen(state: TuiState, width: number, height: number): { lines: string[]; clampedSelected: number; scrollStart: number } {
  const tok = activeTokens();
  const ic = icons();
  const ms = state.modelStudio;
  const bg = tok.bg;

  const allEntries = buildModelStudioEntries(state);
  const filtered = filterModelStudioEntries(allEntries, ms.activeCategory, ms.searchQuery);
  const clampedIdx = filtered.length > 0 ? Math.max(0, Math.min(filtered.length - 1, ms.selectedIdx)) : 0;
  const focusedEntry = filtered[clampedIdx];

  // 1. Compact Header (2 lines)
  const currentText = state.modelOverride
    ? `${state.modelOverride}${state.profileOverride ? ` (${state.profileOverride})` : ''}`
    : 'Auto Smart Routing';
  const leftTitle = `  ${span('Model Studio', tok.textPrimary, { bold: true, restoreBgHex: bg })}  ${span(`Current: ${clipText(currentText, Math.max(14, Math.floor(width * 0.32)))}`, tok.statusSuccess, { restoreBgHex: bg })}`;
  const rightMeta = ms.pendingPrompt
    ? `${span(`Task: ${clipText(ms.pendingPrompt, Math.max(12, Math.floor(width * 0.28)))}`, tok.accentSecondary, { restoreBgHex: bg })}  `
    : `${span(`${allEntries.length} models · local`, tok.textMuted, { restoreBgHex: bg })}  `;
  const hdrLine = surfaceSlice(`${leftTitle}   ${rightMeta}`, width, bg);
  const divLine = surfaceSlice(`  ${span(ic.hRule.repeat(Math.max(10, width - 4)), tok.borderSubtle, { restoreBgHex: bg })}`, width, bg);

  const bodyH = Math.max(8, height - 2);

  // Category tabs with live local counts
  const categoryTabs = MODEL_STUDIO_CATEGORIES.map(c => ({
    id: c.id,
    label: c.label,
    count: c.id === 'all' ? allEntries.length : allEntries.filter(e => e.category === c.id).length
  })).filter(c => c.id === 'all' || c.count > 0);

  // Build compact 1-row-per-model SelectOptionItems (ZERO multiline descriptions in list!)
  const showMetaCols = width >= 88;
  const listItems: SelectOptionItem[] = filtered.map((e, i) => ({
    id: e.id,
    label: e.displayName,
    shortcut: i < 9 ? `[${i + 1}]` : undefined,
    isCurrent: e.isCurrent,
    isDisabled: e.isUnavailable,
    badge: showMetaCols ? e.provider : undefined,
    badgeTone: 'info',
    meta: showMetaCols ? e.categoryLabel : undefined,
    status: e.quotaStatusLabel,
    statusTone: e.quotaStatusTone
  }));

  const customMatchHint = ms.searchQuery.trim().length >= 3 && !/\s/.test(ms.searchQuery.trim())
    ? `Press Enter to use custom model ID "${ms.searchQuery.trim()}" directly, or Esc to clear.`
    : 'Type a model name/provider to filter, or press ←→ to change category.';

  let bodyLines: string[];
  let scrollStart = 0;

  if (width >= 94) {
    // WIDE SPLIT-PANE: Left Searchable Model List + Right Live Contextual Inspector
    const inspectorW = Math.min(52, Math.max(36, Math.floor(width * 0.42)));
    const listW = Math.max(42, width - inspectorW - 1);

    const listRes = renderSearchableList({
      searchQuery: ms.searchQuery,
      searchPlaceholder: 'Filter by name, provider, category or type direct model ID...',
      searchFocused: ms.focusZone === 'search',
      categories: categoryTabs,
      activeCategoryId: ms.activeCategory,
      items: listItems,
      selectedIdx: clampedIdx,
      scrollOffset: ms.scrollOffset,
      width: listW,
      height: bodyH,
      bgHex: bg,
      listFocused: ms.focusZone === 'list',
      emptyTitle: 'No models match filter',
      emptyHint: customMatchHint
    });
    scrollStart = listRes.scrollStart;

    const inspLines = focusedEntry
      ? renderContextInspector({
          title: focusedEntry.displayName,
          subtitle: `${focusedEntry.provider}${focusedEntry.option.profileId ? ` · ${focusedEntry.option.profileId}` : ''} · ${focusedEntry.isCurrent ? '★ Active' : 'Focused (Enter to apply)'}`,
          badges: [
            { text: focusedEntry.quotaStatusLabel, tone: focusedEntry.quotaStatusTone },
            { text: focusedEntry.categoryLabel, tone: focusedEntry.isRecommended ? 'accent' : 'info' }
          ],
          description: focusedEntry.description,
          sections: buildInspectorSections(focusedEntry),
          footnote: 'Moving focus never changes the active model or sends API requests. Shared GCP projects do not stack key quota.',
          width: inspectorW,
          height: bodyH,
          bgHex: tok.sidebarBg
        })
      : renderContextInspector({
          title: ms.searchQuery.trim() ? `Direct ID: ${ms.searchQuery.trim()}` : 'No model selected',
          subtitle: 'Custom / unmatched filter',
          description: customMatchHint,
          sections: [],
          width: inspectorW,
          height: bodyH,
          bgHex: tok.sidebarBg
        });

    bodyLines = joinPanelsHorizontal(
      [
        { lines: listRes.lines, width: listW },
        { lines: inspLines, width: inspectorW }
      ],
      bodyH,
      ic.vRule,
      tok.borderSubtle,
      bg
    );
  } else {
    // STANDARD / NARROW: Single-column searchable list + compact detail bar (or on-demand [i] inspector)
    if (ms.narrowDetailOpen && focusedEntry) {
      bodyLines = renderContextInspector({
        title: `${focusedEntry.displayName}  ([i] back to list)`,
        subtitle: `${focusedEntry.provider} · ${focusedEntry.isCurrent ? '★ Active' : 'Focused'}`,
        badges: [{ text: focusedEntry.quotaStatusLabel, tone: focusedEntry.quotaStatusTone }],
        description: focusedEntry.description,
        sections: buildInspectorSections(focusedEntry),
        width,
        height: bodyH,
        bgHex: tok.surfacePrimary
      });
    } else {
      const compactCardH = bodyH >= 14 ? 4 : 0;
      const listH = Math.max(6, bodyH - compactCardH);
      const listRes = renderSearchableList({
        searchQuery: ms.searchQuery,
        searchPlaceholder: 'Search model or type ID...',
        searchFocused: ms.focusZone === 'search',
        categories: categoryTabs,
        activeCategoryId: ms.activeCategory,
        items: listItems,
        selectedIdx: clampedIdx,
        scrollOffset: ms.scrollOffset,
        width,
        height: listH,
        bgHex: bg,
        listFocused: ms.focusZone === 'list',
        emptyTitle: 'No models match filter',
        emptyHint: customMatchHint
      });
      scrollStart = listRes.scrollStart;
      const compactDetail: string[] = [];
      if (compactCardH > 0 && focusedEntry) {
        compactDetail.push(surfaceSlice(`  ${span(ic.hRule.repeat(Math.max(8, width - 4)), tok.borderSubtle, { restoreBgHex: tok.surfacePrimary })}`, width, tok.surfacePrimary));
        compactDetail.push(surfaceSlice(`  ${span(focusedEntry.displayName, tok.textPrimary, { bold: true, restoreBgHex: tok.surfacePrimary })}  ${span(`${focusedEntry.provider} · ${focusedEntry.visionLabel}`, tok.accentSecondary, { restoreBgHex: tok.surfacePrimary })}`, width, tok.surfacePrimary));
        compactDetail.push(surfaceSlice(`  ${span(clipText(focusedEntry.description, Math.max(16, width - 4)), tok.textSecondary, { restoreBgHex: tok.surfacePrimary })}`, width, tok.surfacePrimary));
        compactDetail.push(surfaceSlice(`  ${span(`RPM: ${focusedEntry.rpmText} · RPD: ${focusedEntry.rpdText} · ${focusedEntry.limitSourceLabel} · [i] more`, tok.textMuted, { restoreBgHex: tok.surfacePrimary })}`, width, tok.surfacePrimary));
      }
      bodyLines = fitBox([...listRes.lines, ...compactDetail], width, bodyH, bg);
    }
  }

  const full = fitBox([hdrLine, divLine, ...bodyLines], width, height, bg);
  return { lines: full, clampedSelected: clampedIdx, scrollStart };
}
