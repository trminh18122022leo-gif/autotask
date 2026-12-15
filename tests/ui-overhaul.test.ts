/** Comprehensive UI/UX Overhaul Regression & Design System Test Suite (Section 20.1). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_THEMES,
  COLORS,
  DEFAULT_THEME,
  DESIGN_TOKENS,
  THEME_META,
  resolveThemeAlias,
  setTheme,
  theme,
  validThemeSettings,
  windowsTerminalProfile
} from '../src/ui/themes.js';
import {
  detectColorDepth,
  icons,
  rgbToAnsi16,
  rgbToAnsi256,
  styleFg
} from '../src/ui/design-system/capabilities.js';
import {
  clipText,
  displayWidth,
  getViewport,
  stripAnsi,
  wrapText
} from '../src/ui/layout/responsive.js';
import {
  formatSemanticLogLines,
  renderAppHeaderLines,
  renderConfirmationLines,
  renderDataTableLines,
  renderEmptyStateLines,
  renderErrorPanelLines,
  renderKeyboardHintsLine,
  renderQuotaBar,
  renderResponsiveCardPair,
  renderStatusIndicator
} from '../src/ui/components/primitives.js';
import { filterPaletteActions } from '../src/ui/components/command-palette.js';
import {
  describeQuotaScope,
  mapProbeStateToIndicator,
  renderApiKeyDetailLines,
  renderQuotaComparisonLines,
  renderQuotaIntelligenceOverviewLines
} from '../src/ui/components/quota-intelligence.js';
import { nextSelection } from '../src/ui/menu.js';
import { header, close, preview, introAnimation } from '../src/ui/tokyo.js';
import type { QuotaCheckReport } from '../src/model-center/quota-checker.js';
import { createInitialTuiState } from '../src/ui/tui/app.js';
import { getCommandSuggestion, renderTuiFrame } from '../src/ui/tui/layout.js';
import {
  PanelMemoCache,
  clipAnsi,
  computeDiffPayload,
  stripFrameAnsi,
  surfaceSlice
} from '../src/ui/tui/screen.js';
import { FocusManager, computeWindowRange } from '../src/ui/tui/components.js';
import {
  buildModelStudioEntries,
  filterModelStudioEntries
} from '../src/ui/tui/views/model-studio.js';
import { buildSavedUrlEntriesForAccount } from '../src/ui/tui/views/account-selector.js';
import { buildQuotaMatrixRows } from '../src/ui/tui/views/quota-view.js';
import { TUI_NAV_ITEMS, type TuiDataSnapshot } from '../src/ui/tui/types.js';
import { createAgentContext } from '../src/agent/loop.js';

function captureConsole(fn: () => void): string {
  const orig = console.log;
  const out: string[] = [];
  console.log = (...args: any[]) => out.push(args.map(String).join(' '));
  try {
    fn();
  } finally {
    console.log = orig;
  }
  return out.join('\n');
}

test('UI-01: Obsidian Night default tokens match exact spec and all 8 themes are complete', () => {
  assert.equal(DEFAULT_THEME.theme, 'obsidian-night');
  const obs = DESIGN_TOKENS['obsidian-night'];
  assert.equal(obs.bg, '#0B0E14');
  assert.equal(obs.sidebarBg, '#10141D');
  assert.equal(obs.surfacePrimary, '#141925');
  assert.equal(obs.surfaceElevated, '#171B29');
  assert.equal(obs.borderSubtle, '#252B39');
  assert.equal(obs.borderStandard, '#30384E');
  assert.equal(obs.borderFocused, '#7163A0');
  assert.equal(obs.accentPrimary, '#B49AF4');
  assert.equal(obs.accentSecondary, '#7DCFFF');
  assert.equal(obs.textPrimary, '#E2E5F0');
  assert.equal(obs.textSecondary, '#BBC5DB');
  assert.equal(obs.textMuted, '#8996AE');
  assert.equal(obs.statusSuccess, '#8FD5AE');
  assert.equal(obs.statusWarning, '#E4BD83');
  assert.equal(obs.statusError, '#F7768E');
  assert.equal(obs.selectionBg, '#28243B');

  assert.equal(ALL_THEMES.length, 8);
  for (const name of ALL_THEMES) {
    assert.ok(DESIGN_TOKENS[name], `Missing DESIGN_TOKENS for ${name}`);
    assert.ok(DESIGN_TOKENS[name].sidebarBg.startsWith('#'), `Missing sidebarBg for ${name}`);
    assert.ok(COLORS[name], `Missing COLORS for ${name}`);
    assert.ok(THEME_META[name], `Missing THEME_META for ${name}`);
    const cfg = { ...DEFAULT_THEME, theme: name };
    assert.equal(validThemeSettings(cfg), true, `Theme ${name} must validate`);
    const wt = windowsTerminalProfile(cfg);
    assert.ok(wt.background.startsWith('#'));
    assert.ok(wt.foreground.startsWith('#'));
  }

  assert.equal(resolveThemeAlias('obsidian'), 'obsidian-night');
  assert.equal(resolveThemeAlias('tokyo'), 'tokyo-night');
  assert.equal(resolveThemeAlias('cyber'), 'cyberpunk');
  assert.equal(resolveThemeAlias('aurora'), 'midnight-aurora');
  assert.equal(resolveThemeAlias('emerald'), 'emerald-matrix');
  assert.equal(resolveThemeAlias('oled'), 'pure-oled');
  assert.equal(resolveThemeAlias('light'), 'porcelain-light');
  assert.equal(resolveThemeAlias('hc'), 'high-contrast');
});

test('UI-02: Theme switching updates active theme without mutating legacy Tokyo Night / Cyberpunk hexes', () => {
  const prev = theme();
  try {
    setTheme({ ...DEFAULT_THEME, theme: 'porcelain-light', density: 'compact' });
    assert.equal(theme().theme, 'porcelain-light');
    assert.equal(theme().density, 'compact');
    assert.equal(COLORS['tokyo-night'].midnight, '#1a1b26');
    assert.equal(COLORS['tokyo-night'].purple, '#bb9af7');
    assert.equal(COLORS['cyberpunk'].purple, '#ff2bd6');
    assert.equal(COLORS['cyberpunk'].cyan, '#00f5ff');
  } finally {
    setTheme(prev);
  }
});

test('UI-03: Color depth downgrade (TrueColor, 256, 16, NO_COLOR) and ASCII fallback work cleanly', () => {
  const oldNo = process.env.NO_COLOR;
  const oldForce = process.env.FORCE_COLOR;
  const oldAscii = process.env.AUTOTASK_ASCII;
  try {
    process.env.NO_COLOR = '1';
    delete process.env.FORCE_COLOR;
    assert.equal(detectColorDepth(), 'none');
    assert.equal(styleFg('Obsidian', '#BB9AF7', { bold: true }), 'Obsidian');

    delete process.env.NO_COLOR;
    process.env.FORCE_COLOR = '2';
    assert.equal(detectColorDepth(), '256');
    assert.match(styleFg('Obsidian', '#BB9AF7'), /\x1b\[38;5;\d+m/);

    process.env.FORCE_COLOR = '1';
    assert.equal(detectColorDepth(), 'truecolor');
    assert.match(styleFg('Obsidian', '#BB9AF7'), /\x1b\[38;2;187;154;247m/);

    assert.ok(rgbToAnsi256(187, 154, 247) >= 16 && rgbToAnsi256(187, 154, 247) <= 255);
    assert.ok(rgbToAnsi16(187, 154, 247) >= 30);

    process.env.AUTOTASK_ASCII = '1';
    assert.equal(icons().success, '[OK]');
    assert.equal(icons().tl, '+');
  } finally {
    if (oldNo === undefined) delete process.env.NO_COLOR; else process.env.NO_COLOR = oldNo;
    if (oldForce === undefined) delete process.env.FORCE_COLOR; else process.env.FORCE_COLOR = oldForce;
    if (oldAscii === undefined) delete process.env.AUTOTASK_ASCII; else process.env.AUTOTASK_ASCII = oldAscii;
  }
});

test('UI-04: Display width, Vietnamese text, wrapping, and responsive breakpoints (compact/standard/wide/ultrawide/short)', () => {
  assert.equal(displayWidth('Tiếng Việt chuẩn'), 16);
  assert.equal(displayWidth('\x1b[38;2;187;154;247mAutoTask\x1b[0m'), 8);
  assert.equal(clipText('Một chuỗi tiếng Việt rất dài cần cắt gọn', 14), 'Một chuỗi tiế…');

  const wrapped = wrapText('Kiểm tra ngắt dòng cho chuỗi dài tiếng Việt trên terminal hẹp', 24);
  assert.ok(wrapped.length >= 3);
  assert.ok(wrapped.every(line => displayWidth(line) <= 24));

  assert.equal(getViewport(68, 24).breakpoint, 'compact');
  assert.equal(getViewport(96, 24).breakpoint, 'standard');
  assert.equal(getViewport(136, 30).breakpoint, 'wide');
  assert.equal(getViewport(180, 40).breakpoint, 'ultrawide');
  assert.equal(getViewport(96, 14).isShort, true);

  const pairCompact = renderResponsiveCardPair(
    { title: 'LEFT', lines: ['A'] },
    { title: 'RIGHT', lines: ['B'] },
    70
  );
  const pairWide = renderResponsiveCardPair(
    { title: 'LEFT', lines: ['A'] },
    { title: 'RIGHT', lines: ['B'] },
    140
  );
  // Stacked compact has more lines than side-by-side wide
  assert.ok(pairCompact.length > pairWide.length);

  // Compact table hides low-priority columns cleanly
  const compactTable = renderDataTableLines(
    [
      { header: 'ID', priority: 1 },
      { header: 'Model', priority: 1 },
      { header: 'Status', priority: 1 },
      { header: 'Extra1', priority: 3 },
      { header: 'Extra2', priority: 3 }
    ],
    [['1', 'gemini', 'OK', 'hidden1', 'hidden2']],
    { cols: 64 }
  ).join('\n');
  assert.ok(stripAnsi(compactTable).includes('Model'));
  assert.ok(!stripAnsi(compactTable).includes('Extra2'));
});

test('UI-05: Keyboard navigation (Home/End/PgUp/PgDn/Tab) and Command Palette filtering', () => {
  assert.equal(nextSelection(2, 'home', 10), 0);
  assert.equal(nextSelection(2, 'end', 10), 9);
  assert.equal(nextSelection(0, 'pagedown', 10), 5);
  assert.equal(nextSelection(6, 'pageup', 10), 1);
  assert.equal(nextSelection(0, 'tab', 5), 1);

  const actions = [
    { id: '5', label: 'Model Center', group: 'INTELLIGENCE', description: 'Quota & keys' },
    { id: '6', label: 'Account Vault', group: 'SYSTEM', description: 'Credentials' },
    { id: '12', label: 'System Doctor', group: 'SYSTEM', description: 'Preflight checks' }
  ];
  assert.equal(filterPaletteActions(actions, 'quota').length, 1);
  assert.equal(filterPaletteActions(actions, 'quota')[0].id, '5');
  assert.equal(filterPaletteActions(actions, 'system').length, 2);
});

test('UI-06: Quota Intelligence never fabricates % on unknown limit, masks keys, and surfaces shared quota scope', () => {
  const oldNo = process.env.NO_COLOR;
  try {
    process.env.NO_COLOR = '1';
    const unknownBar = renderQuotaBar({ used: 14, limit: undefined, width: 10, unit: 'req' });
    assert.ok(!unknownBar.includes('%'), 'Must NEVER fabricate % when limit is unknown');
    assert.ok(unknownBar.includes('14 req'));

    const knownBar = renderQuotaBar({ used: 80, limit: 100, width: 10, showRemaining: true });
    assert.ok(knownBar.includes('80%'));
    assert.ok(knownBar.includes('còn 20'));

    assert.equal(describeQuotaScope('custom', 'http://127.0.0.1:11434/v1'), 'LOCAL');
    assert.match(describeQuotaScope('gemini'), /Project/);

    const mockReport: QuotaCheckReport = {
      checkedAt: '2026-12-14T08:00:00.000Z',
      vietnamResetTimeText: '15:00 giờ Việt Nam',
      nextResetInText: '4h10m',
      sharedProjectSuspected: true,
      sharedProjectReason: 'key1 và key2 nghi chung 1 Google Cloud Project',
      profiles: [
        {
          profileId: 'prf_gem',
          keySlot: 'prf_gem',
          provider: 'gemini',
          configuredModel: 'gemini-3-flash-preview',
          keyHint: 'AIzaSy...9999',
          keyValid: true,
          listedModelsCount: 12,
          totalRequestsToday: 5,
          totalTokensToday: 3200,
          results: [
            { model: 'gemini-3-flash-preview', state: 'AVAILABLE', latencyMs: 210, knownTierLimits: '5 RPM | 20 RPD', usedRpm60s: 1, rpmLimit: 5, usedRpdToday: 5, rpdLimit: 20, limitSource: 'TIER_DEFAULT' },
            { model: 'gemini-3.6-flash', state: 'DAILY_EXHAUSTED', latencyMs: 180, knownTierLimits: '5 RPM | 20 RPD', usedRpdToday: 20, rpdLimit: 20, limitSource: 'API_ERROR' },
            { model: 'gemini-old', state: 'NOT_FOUND', latencyMs: 90, knownTierLimits: 'N/A' }
          ]
        }
      ]
    };

    const overview = renderQuotaIntelligenceOverviewLines(
      {
        default: 'prf_gem',
        profiles: {
          prf_gem: { provider: 'gemini', kind: 'gemini', model: 'gemini-3-flash-preview', endpoint: 'https://generativelanguage.googleapis.com/v1beta', verifiedStatus: 'VERIFIED' }
        },
        fallbacks: []
      },
      [],
      mockReport,
      136
    ).join('\n');
    assert.ok(overview.includes('QUOTA INTELLIGENCE'));
    assert.ok(overview.includes('Nghi chung Project'));

    const comparison = renderQuotaComparisonLines(mockReport, { cols: 130 }).join('\n');
    assert.ok(comparison.includes('SHARED QUOTA SCOPE WARNING'));
    assert.ok(comparison.includes('KHÔNG cộng dồn'));
    assert.ok(comparison.includes('AVAILABLE'));
    assert.ok(comparison.includes('EXHAUSTED'));
    assert.ok(comparison.includes('NOT SUPPORTED'));

    const detail = renderApiKeyDetailLines({
      profileId: 'prf_gem',
      profile: { provider: 'gemini', kind: 'gemini', model: 'gemini-3-flash-preview', endpoint: 'https://generativelanguage.googleapis.com/v1beta', verifiedStatus: 'VERIFIED' },
      slotId: 'prf_nonexistent_test_slot',
      telemetry: [],
      probeSummary: mockReport.profiles[0],
      cols: 100
    }).join('\n');
    assert.ok(detail.includes('API KEY DETAIL'));
    assert.ok(detail.includes('NOT SUPPORTED'));
    assert.ok(mapProbeStateToIndicator(mockReport.profiles[0].results[1]).includes('EXHAUSTED'));
  } finally {
    if (oldNo === undefined) delete process.env.NO_COLOR; else process.env.NO_COLOR = oldNo;
  }
});

test('UI-07: Empty/Error/Confirmation/Log components and complete removal of legacy pixel/retro artifacts', async () => {
  const oldNo = process.env.NO_COLOR;
  try {
    process.env.NO_COLOR = '1';
    const emptyOut = renderEmptyStateLines('No tasks', 'Create a task first', 'Press 11').join('\n');
    const errOut = renderErrorPanelLines('Auth Error', 'Token expired', 'Run login again').join('\n');
    const confirmOut = renderConfirmationLines('Confirm Action', [['Target', 'quiz-1']], 'Requires explicit approval').join('\n');
    const logOut = formatSemanticLogLines('SECURITY', 'Allowlist check passed for lms.hust.edu.vn', { timestamp: '12:00:00' }).join('\n');
    const headerOut = renderAppHeaderLines({ screenTitle: 'Dashboard', breadcrumbs: ['Command Deck', 'Overview'] }).join('\n');
    const hintsOut = renderKeyboardHintsLine([['Ctrl+K', 'Search'], ['Esc', 'Back']]);
    const statusOut = renderStatusIndicator('review_required');

    assert.ok(emptyOut.includes('No tasks'));
    assert.ok(errOut.includes('ERROR'));
    assert.ok(errOut.includes('Khắc phục'));
    assert.ok(confirmOut.includes('Confirm Action'));
    assert.ok(logOut.includes('12:00:00') && logOut.includes('SECURITY'));
    assert.ok(headerOut.includes('AutoTask AI') && headerOut.includes('Command Deck'));
    assert.ok(hintsOut.includes('Ctrl+K'));
    assert.ok(statusOut.includes('REVIEW REQUIRED'));

    const legacyCheck = captureConsole(() => {
      header('COMMAND DECK');
      preview();
      close();
    });
    await introAnimation();

    assert.equal(/█████╗|╔══|╚══/.test(legacyCheck), false, 'Must not contain legacy block ASCII art logo');
    assert.equal(/夜空/.test(legacyCheck), false, 'Must not contain legacy 夜空 tagline');
    assert.equal(/NEON CITY/.test(legacyCheck), false, 'Must not contain legacy NEON CITY tagline');
    assert.equal(/✦\s+A U T O T A S K/.test(legacyCheck), false, 'Must not contain legacy spaced sparkle logo');
  } finally {
    if (oldNo === undefined) delete process.env.NO_COLOR; else process.env.NO_COLOR = oldNo;
  }
});

function buildMockTuiSnapshot(): TuiDataSnapshot {
  return {
    profilesDb: {
      default: 'prf_gem',
      profiles: {
        prf_gem: {
          provider: 'gemini',
          kind: 'gemini',
          model: 'gemini-3-flash-preview',
          endpoint: 'https://generativelanguage.googleapis.com/v1beta',
          verifiedStatus: 'VERIFIED',
          keySlots: ['prf_gem', 'prf_gem_2']
        },
        prf_groq: {
          provider: 'groq',
          kind: 'openai-compatible',
          model: 'llama-3.3-70b-versatile',
          endpoint: 'https://api.groq.com/openai/v1',
          verifiedStatus: 'VERIFIED'
        }
      },
      fallbacks: ['prf_groq']
    },
    totalKeySlots: 3,
    telemetry: [
      {
        key: 'prf_gem::gemini-3-flash-preview',
        profileId: 'prf_gem',
        keySlot: 'prf_gem',
        model: 'gemini-3-flash-preview',
        usedRpm60s: 1,
        usedTpm60s: 1200,
        usedRpdToday: 5,
        usedTokensToday: 3200,
        usedPromptTokensToday: 2000,
        usedOutputTokensToday: 1200,
        limits: { rpm: 5, tpm: 250000, rpd: 20 },
        limitSource: 'TIER_DEFAULT',
        cooldownRemainingMs: 0,
        dailyResetAtMs: Date.now() + 3600_000
      },
      {
        key: 'prf_groq::llama-3.3-70b-versatile',
        profileId: 'prf_groq',
        keySlot: 'prf_groq',
        model: 'llama-3.3-70b-versatile',
        usedRpm60s: 0,
        usedTpm60s: 0,
        usedRpdToday: 2,
        usedTokensToday: 900,
        usedPromptTokensToday: 600,
        usedOutputTokensToday: 300,
        limits: { rpm: 30, tpm: 12000, rpd: 1000 },
        limitSource: 'API_HEADER',
        cooldownRemainingMs: 0,
        dailyResetAtMs: Date.now() + 3600_000
      }
    ],
    accounts: {
      hust_sv_minh: {
        loginUrl: 'https://lms.hust.edu.vn',
        loginHost: 'lms.hust.edu.vn',
        displayName: 'Minh HUST'
      },
      id_2: {
        loginUrl: 'https://courses.example.edu',
        loginHost: 'courses.example.edu',
        displayName: 'Student 2'
      }
    },
    defaultAccountId: 'hust_sv_minh',
    savedSessionIds: ['hust_sv_minh'],
    browserConfigExists: true,
    queueJobs: [
      { id: 'quiz_1', type: 'BROWSER', status: 'PENDING', steps: '0/5', website: 'lms.hust.edu.vn', model: 'gemini-3-flash-preview', priority: 1 }
    ],
    checkpoints: [],
    reports: [],
    deadlines: [
      { label: 'Bài tập Chương 3 — Tối ưu hóa', dueAt: '2026-12-20T16:59:00.000Z', source: 'lms.hust.edu.vn', remainingHours: 144, severity: 'soon' }
    ],
    runLogs: [],
    doctorChecks: [
      { name: 'Node.js runtime', level: 'PASS', detail: 'v22.x detected' },
      { name: 'Chromium executable', level: 'PASS', detail: 'Playwright browser ready' }
    ],
    doctorRunning: false
  };
}

function buildMockQuotaReport(): QuotaCheckReport {
  return {
    checkedAt: '2026-12-14T08:00:00.000Z',
    vietnamResetTimeText: '15:00 giờ Việt Nam',
    nextResetInText: '4h10m',
    sharedProjectSuspected: true,
    sharedProjectReason: 'prf_gem và prf_gem_2 nghi chung 1 Google Cloud Project',
    profiles: [
      {
        profileId: 'prf_gem',
        keySlot: 'prf_gem',
        provider: 'gemini',
        configuredModel: 'gemini-3-flash-preview',
        keyHint: 'AIzaSy...9999',
        keyValid: true,
        listedModelsCount: 12,
        totalRequestsToday: 5,
        totalTokensToday: 3200,
        results: [
          { model: 'gemini-3-flash-preview', state: 'AVAILABLE', latencyMs: 210, knownTierLimits: '5 RPM | 250K TPM | 20 RPD', usedRpm60s: 1, rpmLimit: 5, usedRpdToday: 5, rpdLimit: 20, limitSource: 'TIER_DEFAULT' },
          { model: 'gemini-3.6-flash', state: 'DAILY_EXHAUSTED', latencyMs: 180, knownTierLimits: '5 RPM | 20 RPD', usedRpdToday: 20, rpdLimit: 20, limitSource: 'API_ERROR' },
          { model: 'gemini-legacy', state: 'NOT_FOUND', latencyMs: 90, knownTierLimits: 'N/A' }
        ]
      },
      {
        profileId: 'prf_groq',
        keySlot: 'prf_groq',
        provider: 'groq',
        configuredModel: 'llama-3.3-70b-versatile',
        keyHint: 'gsk_...4242',
        keyValid: true,
        listedModelsCount: 8,
        totalRequestsToday: 2,
        totalTokensToday: 900,
        results: [
          { model: 'llama-3.3-70b-versatile', state: 'AVAILABLE', latencyMs: 140, knownTierLimits: '30 RPM | 12K TPM | 1000 RPD', usedRpm60s: 0, rpmLimit: 30, usedRpdToday: 2, rpdLimit: 1000, limitSource: 'API_HEADER' }
        ]
      }
    ]
  };
}

test('TUI-01: Persistent 5-region frame maintains exact geometry across all 5 required resolutions and NO_COLOR', () => {
  const oldNo = process.env.NO_COLOR;
  try {
    process.env.NO_COLOR = '1';
    const ctx = createAgentContext({ headless: true });
    const snap = buildMockTuiSnapshot();
    const state = createInitialTuiState(snap, ctx, { openAccountSelectorOnStart: false });
    const sizes: Array<[number, number]> = [
      [80, 24],
      [100, 30],
      [120, 35],
      [160, 45],
      [200, 55]
    ];

    for (const [cols, rows] of sizes) {
      const frame = renderTuiFrame(state, cols, rows);
      assert.equal(frame.lines.length, rows, `Expected ${rows} lines at ${cols}×${rows}`);
      for (let i = 0; i < frame.lines.length; i++) {
        assert.equal(frame.lines[i].includes('\x1b['), false, `NO_COLOR must strip ANSI on row ${i} at ${cols}×${rows}`);
        assert.equal(displayWidth(frame.lines[i]), cols, `Row ${i} width mismatch at ${cols}×${rows}`);
      }
      const joined = frame.lines.join('\n');
      assert.ok(joined.includes('AutoTask AI'), `Header brand missing at ${cols}×${rows}`);
      assert.ok(joined.includes('Command'), `Command input missing at ${cols}×${rows}`);
      if (cols >= 120) {
        assert.ok(joined.includes('Key pool & usage'), `Right inspector must be visible at ${cols}×${rows}`);
        assert.ok(joined.includes('Management'), `Left sidebar must be visible at ${cols}×${rows}`);
      } else if (cols >= 100) {
        assert.ok(joined.includes('Management'), `Left sidebar must be visible at ${cols}×${rows}`);
        assert.equal(joined.includes('Key pool & usage'), false, `Inspector should collapse at ${cols}×${rows}`);
      } else {
        assert.ok(joined.includes('1:Over'), `Compact horizontal nav strip must appear at ${cols}×${rows}`);
      }
    }
  } finally {
    if (oldNo === undefined) delete process.env.NO_COLOR; else process.env.NO_COLOR = oldNo;
  }
});

test('TUI-02: In-place Account & Saved-URL selector preserves linked URLs across Step 1 and Step 2', () => {
  const oldNo = process.env.NO_COLOR;
  try {
    process.env.NO_COLOR = '1';
    const ctx = createAgentContext({ headless: true });
    const snap = buildMockTuiSnapshot();
    const state = createInitialTuiState(snap, ctx, { openAccountSelectorOnStart: true });

    const step1 = renderTuiFrame(state, 120, 35).lines.join('\n');
    assert.ok(step1.includes('Select account'));
    assert.ok(step1.includes('hust_sv_minh'));
    assert.ok(step1.includes('id_2'));
    assert.ok(step1.includes('default'));

    const urlEntries = buildSavedUrlEntriesForAccount(state, 'id_2');
    assert.equal(urlEntries.length, 2);
    assert.equal(urlEntries[0].url, 'https://courses.example.edu');
    assert.equal(urlEntries[1].url, 'https://lms.hust.edu.vn');

    state.accountSelector.step = 'url';
    state.accountSelector.chosenAccountId = 'id_2';
    state.accountSelector.urlEntries = urlEntries;
    const step2 = renderTuiFrame(state, 120, 35).lines.join('\n');
    assert.ok(step2.includes('Select target website for id_2'));
    assert.ok(step2.includes('https://courses.example.edu'));
    assert.ok(step2.includes('https://lms.hust.edu.vn'));
  } finally {
    if (oldNo === undefined) delete process.env.NO_COLOR; else process.env.NO_COLOR = oldNo;
  }
});

test('TUI-03: Quota Monitor renders indeterminate measuring view, separated truthful counters, matrix & expandable Key Detail', () => {
  const oldNo = process.env.NO_COLOR;
  try {
    process.env.NO_COLOR = '1';
    const ctx = createAgentContext({ headless: true });
    const snap = buildMockTuiSnapshot();
    const state = createInitialTuiState(snap, ctx, { initialNav: 'quota', openAccountSelectorOnStart: false });

    // 1. Measuring view — indeterminate, NO fabricated %
    state.quota.measuring = true;
    state.quota.measureStartedAt = Date.now() - 2500;
    state.quota.measureTick = 4;
    const measText = renderTuiFrame(state, 120, 35).lines.join('\n');
    assert.ok(measText.includes('Measuring'));
    assert.ok(measText.includes('indeterminate'));
    assert.equal(/\d+%/.test(measText), false, 'Measuring view must never fabricate a progress percentage');

    // 2. Completed results matrix + separated counters + shared scope + key detail drawer
    state.quota.measuring = false;
    state.quota.lastReport = buildMockQuotaReport();
    assert.equal(buildQuotaMatrixRows(state).length, 4);

    state.quota.providerFilter = 'groq';
    assert.equal(buildQuotaMatrixRows(state).length, 1);
    state.quota.providerFilter = 'ALL';

    state.quota.detailOpen = true;
    const resultFrame = renderTuiFrame(state, 160, 45);
    assert.equal(resultFrame.lines.length, 45);
    const resText = resultFrame.lines.join('\n');
    assert.ok(resText.includes('API keys: 2'));
    assert.ok(resText.includes('Key×Model slots: 4'));
    assert.ok(resText.includes('Shared quota scope'));
    assert.ok(resText.includes('Key Detail · prf_gem'));
    assert.ok(resText.includes('AIzaSy...9999'));
    assert.ok(resText.includes('TPD: Not supported'));
    assert.ok(resText.includes('Cost: Not supported'));
  } finally {
    if (oldNo === undefined) delete process.env.NO_COLOR; else process.env.NO_COLOR = oldNo;
  }
});

test('TUI-04: All 11 workspace views, Command Palette, Help overlay and non-auto-executing command suggestions render cleanly', () => {
  const oldNo = process.env.NO_COLOR;
  try {
    process.env.NO_COLOR = '1';
    const ctx = createAgentContext({ headless: true });
    const snap = buildMockTuiSnapshot();
    const state = createInitialTuiState(snap, ctx, { openAccountSelectorOnStart: false });

    assert.equal(getCommandSuggestion('qu')?.cmd, 'quota');
    assert.equal(getCommandSuggestion('sw')?.cmd, 'switch');
    assert.equal(getCommandSuggestion('quota')?.cmd, 'quota full');
    assert.equal(getCommandSuggestion('help'), null);

    for (const nav of TUI_NAV_ITEMS) {
      state.activeNav = nav.id;
      const f120 = renderTuiFrame(state, 120, 35);
      assert.equal(f120.lines.length, 35, `Nav ${nav.id} row mismatch at 120×35`);
      assert.ok(f120.lines.every(l => displayWidth(l) === 120), `Nav ${nav.id} width mismatch at 120×35`);

      const f80 = renderTuiFrame(state, 80, 24);
      assert.equal(f80.lines.length, 24, `Nav ${nav.id} row mismatch at 80×24`);
      assert.ok(f80.lines.every(l => displayWidth(l) === 80), `Nav ${nav.id} width mismatch at 80×24`);
    }

    state.palette.open = true;
    state.palette.query = 'quota';
    const palOut = renderTuiFrame(state, 120, 35);
    assert.ok(palOut.lines.join('\n').includes('Command Palette'));
    assert.ok(palOut.lines.every(l => displayWidth(l) === 120));

    state.palette.open = false;
    state.helpOpen = true;
    const helpOut = renderTuiFrame(state, 120, 35);
    assert.ok(helpOut.lines.join('\n').includes('Keyboard Shortcuts & Commands'));
    assert.ok(helpOut.lines.every(l => displayWidth(l) === 120));
  } finally {
    if (oldNo === undefined) delete process.env.NO_COLOR; else process.env.NO_COLOR = oldNo;
  }
});

test('TUI-05: clipAnsi and surfaceSlice preserve exact display width for Vietnamese text with ANSI escapes', () => {
  const oldForce = process.env.FORCE_COLOR;
  const oldNo = process.env.NO_COLOR;
  try {
    delete process.env.NO_COLOR;
    process.env.FORCE_COLOR = '1';
    const styled = '\x1b[38;2;180;154;244mTiếng Việt chuẩn xác cho AutoTask AI\x1b[0m';
    const clipped = clipAnsi(styled, 18);
    assert.equal(displayWidth(clipped), 18);
    const sliced = surfaceSlice(styled, 24, '#141925');
    assert.equal(displayWidth(sliced), 24);
    assert.equal(stripFrameAnsi([sliced])[0].length, 24);
  } finally {
    if (oldForce === undefined) delete process.env.FORCE_COLOR; else process.env.FORCE_COLOR = oldForce;
    if (oldNo === undefined) delete process.env.NO_COLOR; else process.env.NO_COLOR = oldNo;
  }
});

test('V3-01: Model Studio renders split-pane across all 5 resolutions with exact cell geometry and zero NO_COLOR leaks', () => {
  const oldNo = process.env.NO_COLOR;
  try {
    process.env.NO_COLOR = '1';
    const ctx = createAgentContext({ headless: true });
    const snap = buildMockTuiSnapshot();
    const state = createInitialTuiState(snap, ctx, { openAccountSelectorOnStart: false });
    state.quota.lastReport = buildMockQuotaReport();
    state.modelStudio.active = true;
    state.modelStudio.selectedIdx = 1;

    const sizes: Array<[number, number]> = [
      [80, 24],
      [100, 30],
      [120, 35],
      [160, 45],
      [200, 55]
    ];

    for (const [cols, rows] of sizes) {
      const frame = renderTuiFrame(state, cols, rows);
      assert.equal(frame.lines.length, rows, `Model Studio rows mismatch at ${cols}×${rows}`);
      for (let i = 0; i < frame.lines.length; i++) {
        assert.equal(frame.lines[i].includes('\x1b['), false, `NO_COLOR leak on row ${i} at ${cols}×${rows}`);
        assert.equal(displayWidth(frame.lines[i]), cols, `Model Studio col width mismatch on row ${i} at ${cols}×${rows}`);
      }
      const joined = frame.lines.join('\n');
      assert.ok(joined.includes('Model Studio'), `Model Studio title missing at ${cols}×${rows}`);
      assert.ok(joined.includes('Search'), `Search bar missing at ${cols}×${rows}`);
      if (cols >= 120) {
        assert.ok(joined.includes('Rate limits & quota'), `Right Context Inspector missing at ${cols}×${rows}`);
        assert.ok(joined.includes('TPD') && joined.includes('Not supported'), `Honest TPD marker missing at ${cols}×${rows}`);
      }
    }

    // Narrow on-demand detail view toggle
    state.modelStudio.narrowDetailOpen = true;
    const narrowDetail = renderTuiFrame(state, 80, 24);
    assert.equal(narrowDetail.lines.length, 24);
    assert.ok(narrowDetail.lines.every(l => displayWidth(l) === 80));
    assert.ok(narrowDetail.lines.join('\n').includes('Rate limits & quota'));
  } finally {
    if (oldNo === undefined) delete process.env.NO_COLOR; else process.env.NO_COLOR = oldNo;
  }
});

test('V3-02: Model Studio local search, category filtering & live Context Inspector update without mutating active model', () => {
  const oldNo = process.env.NO_COLOR;
  try {
    process.env.NO_COLOR = '1';
    const ctx = createAgentContext({ headless: true });
    const snap = buildMockTuiSnapshot();
    const state = createInitialTuiState(snap, ctx, { openAccountSelectorOnStart: false });
    state.quota.lastReport = buildMockQuotaReport();
    state.modelStudio.active = true;

    const all = buildModelStudioEntries(state);
    assert.ok(all.length >= 8, 'Should build full local model catalog');
    assert.equal(all[0].isCurrent, true, 'Auto Smart Routing is current when modelOverride is undefined');

    const flashOnly = filterModelStudioEntries(all, 'flash', '');
    assert.ok(flashOnly.length >= 2 && flashOnly.every(e => e.category === 'flash'));

    const searchRes = filterModelStudioEntries(all, 'all', 'gemma');
    assert.ok(searchRes.length >= 1 && searchRes.every(e => e.displayName.toLowerCase().includes('gemma')));

    // Move focus to gemma entry and verify inspector updates immediately while modelOverride stays undefined
    const gemmaIdx = all.findIndex(e => (e.option.modelId || '').includes('gemma'));
    assert.ok(gemmaIdx > 0);
    state.modelStudio.selectedIdx = gemmaIdx;
    const frameText = renderTuiFrame(state, 160, 40).lines.join('\n');
    assert.ok(frameText.includes('gemma-4-31b-it'));
    assert.ok(frameText.includes('Focused (Enter to apply)'));
    assert.equal(state.modelOverride, undefined, 'Moving focus must never mutate active model');
  } finally {
    if (oldNo === undefined) delete process.env.NO_COLOR; else process.env.NO_COLOR = oldNo;
  }
});

test('V3-03: Fluid rendering engine supports synchronized diff, zero-byte no-op flush, and PanelMemoCache', () => {
  const frameA = ['Row 1', 'Row 2', 'Row 3', 'Row 4'];
  const noop = computeDiffPayload(frameA, frameA, undefined, undefined, true);
  assert.equal(noop.payload, '', 'Identical frames must emit 0 bytes');
  assert.equal(noop.changedLines, 0);
  assert.equal(noop.skippedLines, 4);

  const frameB = ['Row 1', 'Row 2 UPDATED', 'Row 3', 'Row 4'];
  const diff = computeDiffPayload(frameA, frameB, undefined, { row: 2, col: 5 }, true);
  assert.equal(diff.changedLines, 1);
  assert.equal(diff.skippedLines, 3);
  assert.ok(diff.payload.startsWith('\x1b[?2026h'), 'Must start with synchronized update start sequence');
  assert.ok(diff.payload.endsWith('\x1b[?2026l'), 'Must end with synchronized update end sequence');
  assert.ok(diff.payload.includes('Row 2 UPDATED'));
  assert.equal(diff.payload.includes('Row 1'), false, 'Unchanged row must not be rewritten');

  let calls = 0;
  const memo = new PanelMemoCache();
  const r1 = memo.getOrCompute('sidebar', 'k1', () => { calls++; return ['A']; });
  const r2 = memo.getOrCompute('sidebar', 'k1', () => { calls++; return ['B']; });
  const r3 = memo.getOrCompute('sidebar', 'k2', () => { calls++; return ['C']; });
  assert.equal(calls, 2);
  assert.strictEqual(r1, r2);
  assert.deepEqual(r3, ['C']);
});

test('V3-04: Virtualized window range & FocusManager handle long lists cleanly', () => {
  const w1 = computeWindowRange(60, 0, 10, 0);
  assert.deepEqual(w1, { start: 0, end: 10, clampedSelected: 0 });
  const w2 = computeWindowRange(60, 25, 10, 0);
  assert.deepEqual(w2, { start: 16, end: 26, clampedSelected: 25 });
  const w3 = computeWindowRange(60, 10, 10, 16);
  assert.deepEqual(w3, { start: 10, end: 20, clampedSelected: 10 });

  const zones = ['list', 'search', 'categories'] as const;
  assert.equal(FocusManager.cycle(zones, 'list', false), 'search');
  assert.equal(FocusManager.cycle(zones, 'list', true), 'categories');
});
