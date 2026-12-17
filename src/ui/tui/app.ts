/** AutoTask AI — Persistent Interactive TUI Controller.
 * Connects the 5-region full-screen TUI exclusively to existing AutoTask handlers without altering backend behavior.
 */
import { performance } from 'node:perf_hooks';
import { createInterface as createRlPromises } from 'node:readline/promises';
import { emitKeypressEvents } from 'node:readline';
import { stdin, stdout } from 'node:process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  ALL_THEMES,
  THEME_META,
  loadTheme,
  resolveThemeAlias,
  saveTheme,
  setTheme,
  theme
} from '../themes.js';
import { setupTerminalCleanup } from '../tokyo.js';
import { readProfilesDb } from '../../model-center/routing.js';
import { countTotalProfileKeySlots, addApiKeysToProfile } from '../../model-center/key-manager.js';
import { getKeySlotTelemetrySnapshot } from '../../model-center/model-router.js';
import {
  checkAllProfilesQuota,
  inspectSingleApiKeySpecs
} from '../../model-center/quota-checker.js';
import { testConnection } from '../../model-center/tester.js';
import { getModelKey } from '../../model-center/keyring.js';
import { listAccounts, getDefaultAccountId, setDefaultAccount, forgetSession } from '../../accounts.js';
import { listAllCheckpoints } from '../../task-manager.js';
import { QueueStore } from '../../desktop-queue.js';
import { recentReports, deadlineSeverity } from '../dashboard.js';
import { listRecentRunLogs, readRunLog, formatRunLogMarkdown } from '../../agent/run-logger.js';
import { collectChecks } from '../../doctor.js';
import { createAgentContext, runAgentLoop } from '../../agent/loop.js';
import { executeAgentTool } from '../../agent/tools.js';
import { registerAllowedUrlHost, listPlaybooks, deletePlaybook } from '../../agent/playbooks.js';
import type { AgentContext } from '../../agent/types.js';
import { runModelCenter, runLiveQuotaWatchUi } from '../model-center-cli.js';
import { runAppearanceStudio } from '../appearance-cli.js';
import { runTaskQueueCli } from '../task-queue-cli.js';
import { promptSecret } from '../../security/secure-input.js';
import { scanAndSelectModelFromApiKey } from '../../agent/cli.js';
import { TuiScreen } from './screen.js';
import { FocusManager } from './components.js';
import { LiveOutputInterceptor, ingestLiveOutputLine } from './live-capture.js';
import { getCommandSuggestion, renderTuiFrame } from './layout.js';
import { buildSavedUrlEntriesForAccount } from './views/account-selector.js';
import { buildQuotaMatrixRows } from './views/quota-view.js';
import {
  MODEL_STUDIO_CATEGORIES,
  buildModelStudioEntries,
  filterModelStudioEntries
} from './views/model-studio.js';
import {
  KNOWN_REPL_COMMANDS,
  TUI_NAV_ITEMS,
  type TuiActivityEntry,
  type TuiDataSnapshot,
  type TuiNavId,
  type TuiQueueJobView,
  type TuiState
} from './types.js';

const pythonCmd = process.env.AUTOTASK_PYTHON || 'python';

export interface RunInteractiveTuiOptions {
  initialNav?: TuiNavId;
  openAccountSelectorOnStart?: boolean;
  initialContext?: AgentContext;
}

export async function loadTuiDataSnapshot(prev?: Partial<TuiDataSnapshot>): Promise<TuiDataSnapshot> {
  const profilesDb = await readProfilesDb().catch(() => ({ profiles: {}, fallbacks: [] }));
  const totalKeySlots = countTotalProfileKeySlots(profilesDb);
  const telemetry = getKeySlotTelemetrySnapshot();
  const accounts = await listAccounts().catch(() => ({}));
  const defaultAccountId = await getDefaultAccountId().catch(() => null);
  const savedSessionIds = Object.keys(accounts).filter(id => existsSync(resolve('.private', 'sessions', id)));
  const browserConfigExists = existsSync('.private/browser-task.json');

  const checkpoints = await listAllCheckpoints().catch(() => []);
  const cpMap = new Map(checkpoints.map(cp => [cp.taskId, cp]));
  const queueJobs: TuiQueueJobView[] = [];

  try {
    const bCfg = JSON.parse(await readFile('.private/browser-task.json', 'utf8'));
    if (Array.isArray(bCfg?.tasks)) {
      for (const t of bCfg.tasks) {
        const cp = cpMap.get(t.id);
        let host = String(t.url || '');
        try { host = new URL(host).hostname; } catch {}
        queueJobs.push({
          id: t.id,
          type: 'BROWSER',
          status: cp?.status || 'PENDING',
          steps: cp ? `${cp.questionsFilled}/${cp.questionsFound || t.maxPages || '?'}` : `0/${t.maxPages || 1}`,
          website: host,
          model: cp?.modelUsed || bCfg.provider?.profileId || bCfg.provider?.model || 'default',
          priority: cp?.priority || 1,
          error: cp?.error
        });
      }
    }
  } catch {}

  try {
    const store = new QueueStore(resolve('.private', 'desktop-queue.json'));
    const dq = await store.load();
    for (const j of dq?.jobs || []) {
      const cp = cpMap.get(j.id);
      queueJobs.push({
        id: j.id,
        type: 'DESKTOP',
        status: cp?.status || j.status,
        steps: `${j.steps} steps`,
        website: 'Windows UIA',
        model: cp?.modelUsed || 'default',
        priority: 2,
        error: j.error || cp?.error
      });
    }
  } catch {}

  const reports = await recentReports(10).catch(() => []);
  const dedupDue = new Map<string, { label: string; dueAt: string; source: string }>();
  for (const r of reports) {
    for (const d of r.report.deadlines || []) {
      const key = `${d.source}|${d.dueAt}|${d.label}`;
      if (!dedupDue.has(key)) dedupDue.set(key, { label: d.label, dueAt: d.dueAt, source: d.source });
    }
  }
  const now = Date.now();
  const deadlines = Array.from(dedupDue.values())
    .map(d => {
      const ms = Date.parse(d.dueAt);
      const diffHours = Number.isNaN(ms) ? null : (ms - now) / 3600000;
      return { ...d, remainingHours: diffHours, severity: deadlineSeverity(diffHours) };
    })
    .sort((a, b) => {
      const ord = { overdue: 0, urgent: 1, soon: 2, future: 3, unknown: 4 };
      return (ord[a.severity] - ord[b.severity]) || ((a.remainingHours ?? 99999) - (b.remainingHours ?? 99999));
    });

  const runLogs = await listRecentRunLogs(12).catch(() => []);

  return {
    profilesDb,
    totalKeySlots,
    telemetry,
    accounts,
    defaultAccountId,
    savedSessionIds,
    browserConfigExists,
    queueJobs,
    checkpoints,
    reports,
    deadlines,
    runLogs,
    selectedRunLogDetail: prev?.selectedRunLogDetail,
    doctorChecks: prev?.doctorChecks ?? null,
    doctorRunning: prev?.doctorRunning ?? false
  };
}

export function createInitialTuiState(data: TuiDataSnapshot, ctx: AgentContext, opts?: RunInteractiveTuiOptions): TuiState {
  const curTheme = theme().theme;
  const accountIds = Object.keys(data.accounts);
  const initialNav = opts?.initialNav || 'overview';
  const navIdx = Math.max(0, TUI_NAV_ITEMS.findIndex(n => n.id === initialNav));
  const openAccountSel = opts?.openAccountSelectorOnStart ?? (accountIds.length > 0 && !ctx.activeAccountId);

  const defIdx = data.defaultAccountId ? Math.max(0, accountIds.indexOf(data.defaultAccountId)) : 0;

  return {
    activeNav: initialNav,
    sidebarIdx: navIdx,
    focus: openAccountSel ? 'workspace' : 'input',
    activeAccountId: ctx.activeAccountId,
    targetWebUrl: ctx.config.targetWebUrl || (data.defaultAccountId ? data.accounts[data.defaultAccountId]?.loginUrl : undefined) || 'https://lms.hust.edu.vn',
    isLoggedIn: Boolean(ctx.isLoggedIn),
    browserOpen: Boolean(ctx.browser),
    activeUrl: ctx.activeUrl,
    modelOverride: ctx.config.modelOverride,
    profileOverride: ctx.config.profileOverride,
    workspaceScroll: 0,
    workspaceSelectedIdx: 0,
    queueFilter: 'ALL',
    queueSort: 'original',
    activities: [],
    statusMessage: { tone: 'info', text: 'Ready · Obsidian Night Command Deck' },
    inputBuffer: '',
    inputCursor: 0,
    commandHistory: [],
    historyIdx: -1,
    accountSelector: {
      active: openAccountSel,
      step: 'account',
      selectedAccountIdx: defIdx,
      selectedUrlIdx: 0,
      accountIds,
      urlEntries: []
    },
    modelStudio: {
      active: false,
      focusZone: 'list',
      searchQuery: '',
      activeCategory: 'all',
      selectedIdx: 0,
      scrollOffset: 0,
      narrowDetailOpen: false
    },
    liveRun: {
      active: false,
      running: false,
      splitView: true,
      kind: 'agent',
      prompt: '',
      startedAt: 0,
      tick: 0,
      autoFollow: true,
      scrollOffset: 0,
      lines: [],
      rotateCount: 0,
      failoverCount: 0
    },
    quota: {
      measuring: false,
      measureMode: 'standard',
      measureStartedAt: 0,
      measureTick: 0,
      lastReport: null,
      lastSingleKeyReport: null,
      selectedRow: 0,
      detailOpen: false,
      providerFilter: 'ALL',
      stateFilter: 'ALL',
      scrollOffset: 0
    },
    palette: { open: false, query: '', selectedIdx: 0 },
    helpOpen: false,
    themePreviewIdx: Math.max(0, ALL_THEMES.indexOf(curTheme)),
    activeTheme: curTheme,
    data
  };
}

function nowStamp(): string {
  return new Date().toLocaleTimeString('vi-VN', { hour12: false });
}

export async function runInteractiveTui(opts: RunInteractiveTuiOptions = {}): Promise<void> {
  setupTerminalCleanup();
  await loadTheme();

  const ctx = opts.initialContext || createAgentContext({ headless: false });
  const initialData = await loadTuiDataSnapshot();

  // Pre-seed default account host into allowedHosts if none set yet
  if (!ctx.activeAccountId && initialData.defaultAccountId && initialData.accounts[initialData.defaultAccountId]) {
    const defAcc = initialData.accounts[initialData.defaultAccountId];
    registerAllowedUrlHost(ctx.config.allowedHosts, defAcc.loginUrl || defAcc.loginHost, [
      defAcc.loginHost,
      ...(defAcc.trustedLoginHosts || [])
    ]);
  }

  const state = createInitialTuiState(initialData, ctx, opts);
  const screen = new TuiScreen();
  let measureTimer: ReturnType<typeof setInterval> | null = null;
  let liveTickTimer: ReturnType<typeof setInterval> | null = null;
  let activeInterceptor: LiveOutputInterceptor | null = null;
  let resizeTimer: ReturnType<typeof setTimeout> | null = null;
  let lastViewportHeight = 16;
  let lastTotalLines = 0;

  const pushActivity = (category: TuiActivityEntry['category'], text: string) => {
    state.activities.push({ timestamp: nowStamp(), category, text });
    if (state.activities.length > 200) state.activities.splice(0, state.activities.length - 200);
  };

  const setStatus = (tone: 'info' | 'success' | 'warning' | 'error', text: string) => {
    state.statusMessage = { tone, text };
  };

  const syncFromCtx = () => {
    state.activeAccountId = ctx.activeAccountId;
    if (ctx.config.targetWebUrl) state.targetWebUrl = ctx.config.targetWebUrl;
    state.isLoggedIn = Boolean(ctx.isLoggedIn);
    state.browserOpen = Boolean(ctx.browser);
    state.activeUrl = ctx.activeUrl;
    state.modelOverride = ctx.config.modelOverride;
    state.profileOverride = ctx.config.profileOverride;
  };

  const renderNow = () => {
    if (!screen.isActive) return;
    const t0 = performance.now();
    const { cols, rows } = screen.getSize();
    const frame = renderTuiFrame(state, cols, rows);
    lastViewportHeight = frame.workspaceViewportHeight;
    lastTotalLines = frame.workspaceTotalLines;
    screen.flush(frame.lines, frame.cursorPos, performance.now() - t0);
  };

  const scheduleRender = () => {
    screen.schedule(renderNow);
  };

  const refreshData = async () => {
    state.data = await loadTuiDataSnapshot(state.data);
    syncFromCtx();
    renderNow();
  };

  const stopMeasureTimer = () => {
    if (measureTimer) {
      clearInterval(measureTimer);
      measureTimer = null;
    }
  };

  const stopLiveTimer = () => {
    if (liveTickTimer) {
      clearInterval(liveTickTimer);
      liveTickTimer = null;
    }
  };

  /** Runs live quota probe inside the dedicated in-place Quota Measurement View (zero extra requests). */
  const triggerLiveQuota = async (includeAllListedModels = false) => {
    if (state.quota.measuring) return;
    state.accountSelector.active = false;
    state.activeNav = 'quota';
    state.sidebarIdx = TUI_NAV_ITEMS.findIndex(n => n.id === 'quota');
    state.focus = 'workspace';
    state.workspaceScroll = 0;
    state.quota.measuring = true;
    state.quota.measureMode = includeAllListedModels ? 'full' : 'standard';
    state.quota.measureStartedAt = Date.now();
    state.quota.measureTick = 0;
    state.quota.lastError = undefined;
    state.quota.detailOpen = false;
    setStatus('info', includeAllListedModels ? 'Scanning full model catalog...' : 'Measuring live quota...');
    renderNow();

    stopMeasureTimer();
    measureTimer = setInterval(() => {
      state.quota.measureTick++;
      renderNow();
    }, 120);

    try {
      const rep = await checkAllProfilesQuota({ includeAllListedModels });
      state.quota.lastReport = rep;
      state.quota.selectedRow = 0;
      const totalAvail = rep.profiles.reduce((s, p) => s + p.results.filter(r => r.state === 'AVAILABLE').length, 0);
      const totalPairs = rep.profiles.reduce((s, p) => s + p.results.length, 0);
      pushActivity('MODEL', `Live quota check complete: ${totalAvail}/${totalPairs} key×model slots available.`);
      setStatus('success', `Quota measured: ${totalAvail}/${totalPairs} available`);
    } catch (err: any) {
      state.quota.lastError = err?.message || String(err);
      pushActivity('ERROR', `Quota check failed: ${state.quota.lastError}`);
      setStatus('error', `Quota check failed`);
    } finally {
      stopMeasureTimer();
      state.quota.measuring = false;
      await refreshData();
    }
  };

  const triggerDoctorChecks = async () => {
    if (state.data.doctorRunning) return;
    state.data.doctorRunning = true;
    setStatus('info', 'Running preflight diagnostics...');
    renderNow();
    try {
      state.data.doctorChecks = await collectChecks();
      const failed = state.data.doctorChecks.filter(c => c.level === 'FAIL').length;
      const warn = state.data.doctorChecks.filter(c => c.level === 'WARN').length;
      setStatus(failed > 0 ? 'error' : warn > 0 ? 'warning' : 'success', `Doctor: ${state.data.doctorChecks.length} checks (${failed} fail, ${warn} warn)`);
    } finally {
      state.data.doctorRunning = false;
      renderNow();
    }
  };

  const openModelStudio = (pendingPrompt?: string) => {
    if (state.liveRun.running) return;
    state.liveRun.active = false;
    state.accountSelector.active = false;
    state.palette.open = false;
    state.helpOpen = false;
    const entries = buildModelStudioEntries(state);
    const curIdx = Math.max(0, entries.findIndex(e => e.isCurrent));
    state.modelStudio = {
      active: true,
      focusZone: 'list',
      searchQuery: '',
      activeCategory: 'all',
      selectedIdx: curIdx,
      scrollOffset: Math.max(0, curIdx - 3),
      narrowDetailOpen: false,
      pendingPrompt
    };
    setStatus('info', pendingPrompt ? 'Model Studio · Confirm model to start task' : 'Model Studio · ↑↓ browse · Enter apply · Esc cancel');
    renderNow();
  };

  const openAccountSelector = () => {
    if (state.liveRun.running) return;
    state.liveRun.active = false;
    state.modelStudio.active = false;
    const ids = Object.keys(state.data.accounts);
    const curIdx = state.activeAccountId ? Math.max(0, ids.indexOf(state.activeAccountId)) : 0;
    state.accountSelector = {
      active: true,
      step: 'account',
      selectedAccountIdx: curIdx,
      selectedUrlIdx: 0,
      accountIds: ids,
      urlEntries: []
    };
    state.focus = 'workspace';
    state.workspaceScroll = 0;
    setStatus('info', 'Select account and target website');
    renderNow();
  };

  const selectNav = (id: TuiNavId) => {
    if (state.liveRun.running) return;
    state.liveRun.active = false;
    state.accountSelector.active = false;
    state.modelStudio.active = false;
    state.activeNav = id;
    const idx = TUI_NAV_ITEMS.findIndex(n => n.id === id);
    if (idx >= 0) state.sidebarIdx = idx;
    state.workspaceScroll = 0;
    state.workspaceSelectedIdx = 0;
    state.data.selectedRunLogDetail = undefined;
    if (id === 'appearance') {
      state.themePreviewIdx = Math.max(0, ALL_THEMES.indexOf(theme().theme));
    }
    if (id === 'doctor' && !state.data.doctorChecks && !state.data.doctorRunning) {
      void triggerDoctorChecks();
    }
    renderNow();
  };

  return new Promise<void>(resolveExit => {
    let exited = false;
    let suspendedForOp = false;

    const cleanup = async () => {
      if (exited) return;
      exited = true;
      stopMeasureTimer();
      stopLiveTimer();
      if (activeInterceptor) {
        activeInterceptor.stop();
        activeInterceptor = null;
      }
      if (resizeTimer) { clearTimeout(resizeTimer); resizeTimer = null; }
      stdin.removeListener('keypress', onKey);
      stdout.removeListener('resize', onResize);
      screen.leave();
      if (ctx.browser) {
        await ctx.browser.close().catch(() => {});
        ctx.browser = undefined;
      }
      resolveExit();
    };

    /** Suspends TUI cleanly so interactive subprocesses, promptSecret, or live browser agent own terminal I/O. */
    const runSuspended = async (fn: () => Promise<void>, waitForEnter = false) => {
      suspendedForOp = true;
      stdin.removeListener('keypress', onKey);
      screen.suspend();
      try {
        await fn();
        if (waitForEnter && stdin.isTTY) {
          const rl = createRlPromises({ input: stdin, output: stdout });
          try {
            await rl.question('\n  Press Enter to return to AutoTask Command Deck... ');
          } finally {
            rl.close();
          }
        }
      } finally {
        suspendedForOp = false;
        emitKeypressEvents(stdin);
        screen.resume();
        stdin.resume();
        stdin.on('keypress', onKey);
        await refreshData();
      }
    };

    /** Runs an agent task or login LIVE inside Command Deck Multiview (no alt-screen suspend, zero backend changes). */
    const startLiveMultiviewRun = async (
      kind: 'agent' | 'login',
      labelPrompt: string,
      executor: () => Promise<{ status: string; summary: string; durationMs?: number; modelCalls?: number }>
    ) => {
      if (state.liveRun.running) return;
      state.accountSelector.active = false;
      state.modelStudio.active = false;
      state.palette.open = false;
      state.helpOpen = false;
      state.activeNav = 'workspace';
      state.sidebarIdx = TUI_NAV_ITEMS.findIndex(n => n.id === 'workspace');
      state.focus = 'workspace';

      state.liveRun = {
        active: true,
        running: true,
        splitView: state.liveRun.splitView,
        kind,
        prompt: labelPrompt,
        startedAt: Date.now(),
        tick: 0,
        autoFollow: true,
        scrollOffset: 0,
        lines: [],
        rotateCount: 0,
        failoverCount: 0
      };
      setStatus('info', kind === 'login' ? 'Live Run · Authenticating on target LMS...' : 'Live Run · Autonomous agent executing in Multiview');
      renderNow();

      const interceptor = new LiveOutputInterceptor(state.liveRun, () => scheduleRender());
      activeInterceptor = interceptor;
      interceptor.start();

      stopLiveTimer();
      liveTickTimer = setInterval(() => {
        if (!state.liveRun.running || exited) return;
        state.liveRun.tick++;
        syncFromCtx();
        state.data.telemetry = getKeySlotTelemetrySnapshot();
        scheduleRender();
      }, 200);

      try {
        const res = await executor();
        state.liveRun.resultStatus = res.status;
        state.liveRun.resultSummary = res.summary;
        state.liveRun.resultDurationMs = res.durationMs;
        state.liveRun.resultModelCalls = res.modelCalls;
        pushActivity(
          res.status === 'DONE' ? 'SUCCESS' : res.status === 'FAILED' ? 'ERROR' : 'REVIEW',
          `[${res.status}] ${res.summary.slice(0, 180)}`
        );
        setStatus(
          res.status === 'DONE' ? 'success' : res.status === 'FAILED' ? 'error' : 'warning',
          `${res.status} · Press / for next command or c to close Multiview`
        );
      } catch (err: any) {
        const msg = err?.message || String(err);
        ingestLiveOutputLine(state.liveRun, `✖ ${msg}`);
        state.liveRun.resultStatus = 'FAILED';
        state.liveRun.resultSummary = msg;
        pushActivity('ERROR', msg.slice(0, 180));
        setStatus('error', `Run failed · Press c to close Multiview`);
      } finally {
        stopLiveTimer();
        interceptor.stop();
        if (activeInterceptor === interceptor) activeInterceptor = null;
        state.liveRun.running = false;
        state.liveRun.finishedAt = Date.now();
        syncFromCtx();
        await refreshData();
      }
    };

    const runPendingPromptWithCurrentModel = async (promptText: string) => {
      pushActivity('AI', `Prompt: ${promptText}`);
      await startLiveMultiviewRun('agent', promptText, async () => {
        const result = await runAgentLoop(promptText, ctx);
        return {
          status: result.status,
          summary: result.summary,
          durationMs: result.durationMs,
          modelCalls: result.modelCalls
        };
      });
    };

    const executeCommandString = async (rawCmd: string) => {
      const query = rawCmd.trim();
      if (!query) return;
      if (state.commandHistory[state.commandHistory.length - 1] !== query) {
        state.commandHistory.push(query);
        if (state.commandHistory.length > 50) state.commandHistory.shift();
      }
      state.historyIdx = -1;
      const lower = query.toLowerCase();

      if (lower === 'exit' || lower === 'quit') {
        await cleanup();
        return;
      }
      if (lower === 'help' || lower === '/help') {
        state.helpOpen = !state.helpOpen;
        renderNow();
        return;
      }
      if (lower === 'clear') {
        state.activities = [];
        screen.invalidate();
        setStatus('info', 'Activity view cleared');
        renderNow();
        return;
      }
      if (lower === 'switch' || lower === '/switch' || lower === 'account switch') {
        await refreshData();
        openAccountSelector();
        return;
      }
      if (lower === 'quota') {
        await triggerLiveQuota(false);
        return;
      }
      if (lower === 'quota full') {
        await triggerLiveQuota(true);
        return;
      }
      if (lower.startsWith('quota watch')) {
        const parts = lower.split(/\s+/);
        const sec = Math.max(5, Math.min(600, Number(parts[2] || 30)));
        const iters = Math.max(1, Math.min(120, Number(parts[3] || 6)));
        await runSuspended(async () => {
          await runLiveQuotaWatchUi({ intervalSec: sec, maxIterations: iters });
        }, true);
        return;
      }
      if (lower === 'models' || lower === '/models') {
        selectNav('models');
        return;
      }
      if (lower === 'account list' || lower === 'accounts') {
        await refreshData();
        selectNav('accounts');
        return;
      }
      if (lower === 'account add' || lower === 'add account') {
        await runSuspended(async () => {
          spawnSync(pythonCmd, ['desktop/accounts_cli.py'], { stdio: 'inherit' });
        });
        pushActivity('ACCOUNT', 'Account Vault updated.');
        setStatus('success', 'Accounts refreshed');
        return;
      }
      if (lower.startsWith('account forget') || lower.startsWith('account logout')) {
        const target = query.split(/\s+/)[2]?.trim() || ctx.activeAccountId || state.data.defaultAccountId;
        if (target) {
          await forgetSession(target);
          if (ctx.browser) {
            await ctx.browser.close().catch(() => {});
            ctx.browser = undefined;
            ctx.context = undefined;
            ctx.page = undefined;
            ctx.isLoggedIn = false;
          }
          pushActivity('ACCOUNT', `Cleared browser session cookies for "${target}".`);
          setStatus('success', `Cleared session for ${target}`);
          await refreshData();
        }
        return;
      }
      if (lower.startsWith('account use ')) {
        const target = query.split(/\s+/)[2]?.trim();
        if (target && state.data.accounts[target]) {
          await setDefaultAccount(target);
          ctx.activeAccountId = target;
          ctx.config.accountId = target;
          ctx.config.targetWebUrl = state.data.accounts[target].loginUrl;
          registerAllowedUrlHost(ctx.config.allowedHosts, ctx.config.targetWebUrl);
          pushActivity('ACCOUNT', `Active account set to "${target}" (${ctx.config.targetWebUrl}).`);
          setStatus('success', `Switched account to ${target}`);
          await refreshData();
        } else {
          setStatus('error', `Account "${target || ''}" not found`);
          renderNow();
        }
        return;
      }
      if (lower === 'theme' || lower.startsWith('theme ') || lower === '/theme' || lower.startsWith('/theme ')) {
        const arg = lower.replace(/^\/?theme\s*/, '').trim();
        const cur = theme();
        if (arg === 'anim on' || arg === 'fx on') {
          await saveTheme({ ...cur, animations: true });
          setStatus('success', 'Animations enabled');
          renderNow();
          return;
        }
        if (arg === 'anim off' || arg === 'fx off') {
          await saveTheme({ ...cur, animations: false });
          setStatus('success', 'Reduced motion enabled');
          renderNow();
          return;
        }
        const next = arg ? resolveThemeAlias(arg) : ALL_THEMES[(ALL_THEMES.indexOf(cur.theme) + 1) % ALL_THEMES.length];
        if (!next) {
          setStatus('warning', `Themes: ${ALL_THEMES.join(', ')}`);
          renderNow();
          return;
        }
        await saveTheme({ ...cur, theme: next });
        state.activeTheme = next;
        state.themePreviewIdx = ALL_THEMES.indexOf(next);
        screen.invalidate();
        setStatus('success', `Theme switched to ${THEME_META[next].displayName}`);
        renderNow();
        return;
      }
      if (lower === 'status') {
        await refreshData();
        pushActivity('SYSTEM', `Browser=${ctx.browser ? 'open' : 'idle'} | Auth=${ctx.isLoggedIn ? 'signed-in' : 'pending'} | Target=${state.targetWebUrl}`);
        setStatus('info', 'Status refreshed');
        renderNow();
        return;
      }
      if (lower === 'close') {
        if (ctx.browser) {
          await ctx.browser.close().catch(() => {});
          ctx.browser = undefined;
          ctx.context = undefined;
          ctx.page = undefined;
          ctx.isLoggedIn = false;
          pushActivity('BROWSER', 'Closed Chromium browser.');
          setStatus('info', 'Browser closed');
          await refreshData();
        } else {
          setStatus('info', 'Browser is already closed');
          renderNow();
        }
        return;
      }
      if (lower === 'logs' || lower.startsWith('logs ')) {
        await refreshData();
        selectNav('review');
        const idxArg = query.split(/\s+/)[1]?.trim();
        if (idxArg) {
          const item = idxArg === 'latest' ? state.data.runLogs[0] : state.data.runLogs[(parseInt(idxArg, 10) || 1) - 1];
          if (item) {
            const log = await readRunLog(item.runId);
            if (log) state.data.selectedRunLogDetail = formatRunLogMarkdown(log);
            renderNow();
          }
        }
        return;
      }
      if (lower === 'playbooks' || lower === 'playbook list') {
        const pbs = await listPlaybooks();
        pushActivity('SYSTEM', `Playbooks stored: ${pbs.length}${pbs.length ? ' · ' + pbs.slice(0, 4).map(p => p.courseCode || p.host).join(', ') : ''}`);
        selectNav('workspace');
        return;
      }
      if (lower.startsWith('playbook forget ')) {
        const arg = query.split(/\s+/)[2]?.trim();
        if (arg) {
          const res = await deletePlaybook(arg);
          pushActivity('SYSTEM', `Removed ${res.removed} playbook(s).`);
          setStatus('success', `Removed ${res.removed} playbook(s)`);
          renderNow();
        }
        return;
      }
      if (lower === 'key stats' || lower.startsWith('key stats ')) {
        let rawKey = query.replace(/^key\s+stats\s*/i, '').trim();
        if (!rawKey) {
          await runSuspended(async () => {
            rawKey = (await promptSecret('  Enter API key to inspect (hidden): ', { allowEmpty: true, maskChar: '•' })).trim();
          });
        }
        if (rawKey) {
          state.activeNav = 'quota';
          state.quota.measuring = true;
          state.quota.measureMode = 'single_key';
          state.quota.measureStartedAt = Date.now();
          state.quota.measureTick = 0;
          renderNow();
          stopMeasureTimer();
          measureTimer = setInterval(() => { state.quota.measureTick++; renderNow(); }, 120);
          try {
            state.quota.lastSingleKeyReport = await inspectSingleApiKeySpecs(rawKey);
            setStatus('success', `Inspected ${state.quota.lastSingleKeyReport.providerName} key`);
          } catch (e: any) {
            state.quota.lastError = e?.message || String(e);
            setStatus('error', 'Key inspection failed');
          } finally {
            stopMeasureTimer();
            state.quota.measuring = false;
            renderNow();
          }
        }
        return;
      }
      if (lower === 'key add' || lower.startsWith('key add ')) {
        const parts = query.split(/\s+/);
        const profileArg = parts[2];
        const keyArg = parts.slice(3).join(' ').trim();
        await runSuspended(async () => {
          const db = await readProfilesDb();
          const ids = Object.keys(db.profiles || {});
          const target = profileArg && db.profiles[profileArg] ? profileArg : ids[0];
          if (!target) {
            console.log('No profile configured yet. Run "models" to create a profile first.');
            return;
          }
          const rawKeys = keyArg || (await promptSecret(`  API key(s) to add to "${target}" (hidden): `, { allowEmpty: true, maskChar: '•' })).trim();
          if (rawKeys) {
            const res = await addApiKeysToProfile(target, rawKeys);
            console.log(`Added ${res.addedSlots.length} key(s) to ${res.profileId} (total ${res.totalSlots} slots).`);
          }
        }, true);
        pushActivity('MODEL', 'Updated profile API keys.');
        return;
      }
      if (lower === 'model' || lower === '/model') {
        openModelStudio();
        return;
      }
      if (lower === 'key' || lower.startsWith('key ')) {
        const inlineKey = query.replace(/^key\s*/i, '').trim();
        await runSuspended(async () => {
          const rl = createRlPromises({ input: stdin, output: stdout });
          try {
            const rawKey = inlineKey || (await promptSecret('  Enter API key to scan (hidden): ', { allowEmpty: true, maskChar: '•' })).trim();
            if (rawKey) {
              await scanAndSelectModelFromApiKey(rawKey, ctx, rl);
            }
          } finally {
            rl.close();
          }
        });
        syncFromCtx();
        pushActivity('MODEL', `Active model: ${ctx.config.modelOverride || 'auto-pool'}`);
        setStatus('success', `Model updated: ${ctx.config.modelOverride || 'auto'}`);
        await refreshData();
        return;
      }
      if (lower === 'login' || lower === 'dang nhap' || lower === 'signin') {
        const targetUrl = ctx.config.targetWebUrl || state.targetWebUrl;
        await startLiveMultiviewRun('login', `Sign in · ${targetUrl}`, async () => {
          const t0 = Date.now();
          const res = await executeAgentTool({ tool: 'account.login', args: {} }, ctx);
          ingestLiveOutputLine(state.liveRun, res.observationText);
          return {
            status: res.success ? 'DONE' : 'WAITING_FOR_AUTH',
            summary: res.observationText,
            durationMs: Date.now() - t0
          };
        });
        return;
      }

      // Natural language prompt -> open interactive Model Studio in-place (zero legacy scrolling menu!)
      openModelStudio(query);
    };

    const onResize = () => {
      if (exited || suspendedForOp) return;
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        resizeTimer = null;
        if (!exited && !suspendedForOp) {
          screen.invalidate();
          renderNow();
        }
      }, 35);
    };

    const onKey = async (str: string, key: { name?: string; ctrl?: boolean; shift?: boolean; meta?: boolean }) => {
      if (exited || suspendedForOp) return;

      if (key.ctrl && key.name === 'c') {
        await cleanup();
        return;
      }

      // 1. Help overlay handling
      if (state.helpOpen) {
        if (key.name === 'escape' || key.name === 'f1' || str === '?' || key.name === 'return') {
          state.helpOpen = false;
          renderNow();
        }
        return;
      }

      // 2. Command Palette overlay handling (Ctrl+K)
      if (state.palette.open) {
        const q = state.palette.query.trim().toLowerCase();
        const matches = [
          ...TUI_NAV_ITEMS.map(n => ({ id: `nav:${n.id}`, label: `${n.group} · ${n.label}`, hint: n.description })),
          ...KNOWN_REPL_COMMANDS.map(c => ({ id: `cmd:${c.cmd}`, label: c.cmd, hint: c.hint }))
        ].filter(x => !q || x.label.toLowerCase().includes(q) || x.hint.toLowerCase().includes(q));

        if (key.name === 'escape') {
          state.palette.open = false;
          renderNow();
          return;
        }
        if (key.name === 'up') {
          if (matches.length) state.palette.selectedIdx = (state.palette.selectedIdx + matches.length - 1) % matches.length;
          renderNow();
          return;
        }
        if (key.name === 'down') {
          if (matches.length) state.palette.selectedIdx = (state.palette.selectedIdx + 1) % matches.length;
          renderNow();
          return;
        }
        if (key.name === 'return' || key.name === 'enter') {
          const picked = matches[state.palette.selectedIdx];
          state.palette.open = false;
          if (picked) {
            if (picked.id.startsWith('nav:')) {
              selectNav(picked.id.slice(4) as TuiNavId);
            } else if (picked.id.startsWith('cmd:')) {
              await executeCommandString(picked.id.slice(4));
            }
          } else {
            renderNow();
          }
          return;
        }
        if (key.name === 'backspace') {
          state.palette.query = state.palette.query.slice(0, -1);
          state.palette.selectedIdx = 0;
          renderNow();
          return;
        }
        if (!key.ctrl && !key.meta && str && str.length === 1 && str >= ' ') {
          state.palette.query += str;
          state.palette.selectedIdx = 0;
          renderNow();
        }
        return;
      }

      // Global shortcuts (Ctrl+K Palette, F1 Help)
      if (key.ctrl && key.name === 'k') {
        state.palette = { open: true, query: '', selectedIdx: 0 };
        renderNow();
        return;
      }
      if (key.name === 'f1') {
        state.helpOpen = true;
        renderNow();
        return;
      }

      // 2.4. Live Execution Multiview keyboard handling (works BOTH during running & after completion)
      if (state.liveRun.active && (state.liveRun.running || state.focus !== 'input')) {
        const lr = state.liveRun;
        const maxScr = Math.max(0, lastTotalLines - lastViewportHeight);
        if (key.name === 'up' || str === 'k') {
          lr.autoFollow = false;
          lr.scrollOffset = Math.max(0, lr.scrollOffset - 1);
          scheduleRender();
          return;
        }
        if (key.name === 'down' || str === 'j') {
          lr.scrollOffset = Math.min(maxScr, lr.scrollOffset + 1);
          if (lr.scrollOffset >= maxScr) lr.autoFollow = true;
          scheduleRender();
          return;
        }
        if (key.name === 'pageup') {
          lr.autoFollow = false;
          lr.scrollOffset = Math.max(0, lr.scrollOffset - Math.max(4, lastViewportHeight - 2));
          scheduleRender();
          return;
        }
        if (key.name === 'pagedown') {
          lr.scrollOffset = Math.min(maxScr, lr.scrollOffset + Math.max(4, lastViewportHeight - 2));
          if (lr.scrollOffset >= maxScr) lr.autoFollow = true;
          scheduleRender();
          return;
        }
        if (key.name === 'home') {
          lr.autoFollow = false;
          lr.scrollOffset = 0;
          scheduleRender();
          return;
        }
        if (key.name === 'end' || str === 'f' || str === 'F') {
          lr.autoFollow = !lr.autoFollow || key.name === 'end';
          if (lr.autoFollow) lr.scrollOffset = maxScr;
          scheduleRender();
          return;
        }
        if (str === 'm' || str === 'M') {
          lr.splitView = !lr.splitView;
          scheduleRender();
          return;
        }
        if (!lr.running && (str === 'c' || str === 'C' || key.name === 'escape')) {
          lr.active = false;
          state.focus = 'input';
          setStatus('info', 'Returned to Command Deck');
          renderNow();
          return;
        }
        if (!lr.running && str === '/') {
          state.focus = 'input';
          renderNow();
          return;
        }
        if (lr.running) return;
      }

      // 2.5. In-Place Interactive Model Studio (V3 Section 6 — zero network calls during browse/search)
      if (state.modelStudio.active) {
        const ms = state.modelStudio;
        const allEntries = buildModelStudioEntries(state);
        const availCats = MODEL_STUDIO_CATEGORIES
          .filter(c => c.id === 'all' || allEntries.some(e => e.category === c.id))
          .map(c => c.id);
        const filtered = filterModelStudioEntries(allEntries, ms.activeCategory, ms.searchQuery);

        const confirmEntry = async (entryIndex: number) => {
          const picked = filtered[entryIndex];
          const pending = ms.pendingPrompt;
          if (picked) {
            if (picked.option.mode === 'auto') {
              ctx.config.modelOverride = undefined;
              ctx.config.profileOverride = undefined;
            } else {
              ctx.config.modelOverride = picked.option.modelId;
              ctx.config.profileOverride = picked.option.profileId;
            }
            ms.active = false;
            ms.pendingPrompt = undefined;
            syncFromCtx();
            state.focus = 'input';
            pushActivity('MODEL', `Model selected: ${picked.displayName}`);
            setStatus('success', `Active model: ${picked.displayName}`);
            renderNow();
            if (pending) {
              await runPendingPromptWithCurrentModel(pending);
            }
            return;
          }
          // Direct custom model ID confirmation when search text matches no list item
          const customId = ms.searchQuery.trim();
          if (customId.length >= 3 && !/\s/.test(customId)) {
            ctx.config.modelOverride = customId;
            ctx.config.profileOverride = undefined;
            ms.active = false;
            ms.pendingPrompt = undefined;
            syncFromCtx();
            state.focus = 'input';
            pushActivity('MODEL', `Custom model ID set: ${customId}`);
            setStatus('success', `Active model: ${customId}`);
            renderNow();
            if (pending) {
              await runPendingPromptWithCurrentModel(pending);
            }
          }
        };

        if (key.name === 'escape') {
          if (ms.narrowDetailOpen) {
            ms.narrowDetailOpen = false;
            scheduleRender();
            return;
          }
          if (ms.focusZone === 'search' && ms.searchQuery) {
            ms.searchQuery = '';
            ms.selectedIdx = 0;
            ms.scrollOffset = 0;
            scheduleRender();
            return;
          }
          const wasPending = Boolean(ms.pendingPrompt);
          ms.active = false;
          ms.pendingPrompt = undefined;
          state.focus = 'input';
          if (wasPending) pushActivity('WARNING', 'Cancelled task before execution.');
          setStatus('info', 'Model selection cancelled (active model unchanged)');
          renderNow();
          return;
        }

        if (key.name === 'tab') {
          ms.focusZone = FocusManager.cycle(['list', 'search', 'categories'] as const, ms.focusZone, Boolean(key.shift));
          scheduleRender();
          return;
        }

        if (key.name === 'left' || key.name === 'right') {
          const curC = Math.max(0, availCats.indexOf(ms.activeCategory));
          const delta = key.name === 'left' ? availCats.length - 1 : 1;
          ms.activeCategory = availCats[(curC + delta) % availCats.length];
          ms.selectedIdx = 0;
          ms.scrollOffset = 0;
          scheduleRender();
          return;
        }

        if (key.name === 'up') {
          if (filtered.length > 0) {
            ms.selectedIdx = (ms.selectedIdx + filtered.length - 1) % filtered.length;
            scheduleRender();
          }
          return;
        }
        if (key.name === 'down') {
          if (filtered.length > 0) {
            ms.selectedIdx = (ms.selectedIdx + 1) % filtered.length;
            scheduleRender();
          }
          return;
        }
        if (key.name === 'pageup') {
          ms.selectedIdx = Math.max(0, ms.selectedIdx - 6);
          scheduleRender();
          return;
        }
        if (key.name === 'pagedown') {
          ms.selectedIdx = Math.min(Math.max(0, filtered.length - 1), ms.selectedIdx + 6);
          scheduleRender();
          return;
        }
        if (key.name === 'home') {
          ms.selectedIdx = 0;
          ms.scrollOffset = 0;
          scheduleRender();
          return;
        }
        if (key.name === 'end') {
          ms.selectedIdx = Math.max(0, filtered.length - 1);
          scheduleRender();
          return;
        }
        if (key.name === 'return' || key.name === 'enter') {
          await confirmEntry(ms.selectedIdx);
          return;
        }

        // Search input handling when focused on Search (or '/' from list)
        if (ms.focusZone === 'search') {
          if (key.name === 'backspace') {
            ms.searchQuery = ms.searchQuery.slice(0, -1);
            ms.selectedIdx = 0;
            ms.scrollOffset = 0;
            scheduleRender();
            return;
          }
          if (!key.ctrl && !key.meta && str && str.length === 1 && str >= ' ') {
            ms.searchQuery += str;
            ms.selectedIdx = 0;
            ms.scrollOffset = 0;
            scheduleRender();
            return;
          }
          return;
        }

        // Shortcuts in list / categories zone
        if (str === '/') {
          ms.focusZone = 'search';
          scheduleRender();
          return;
        }
        if (str === 'i' || str === 'I' || str === ' ') {
          ms.narrowDetailOpen = !ms.narrowDetailOpen;
          scheduleRender();
          return;
        }
        if (str === 'a' || str === 'A') {
          await executeCommandString('key add');
          await refreshData();
          return;
        }
        if (str === 'k' || str === 'K') {
          await executeCommandString('key');
          return;
        }
        if (str && /^[1-9]$/.test(str)) {
          const nIdx = parseInt(str, 10) - 1;
          if (nIdx >= 0 && nIdx < filtered.length) {
            ms.selectedIdx = nIdx;
            await confirmEntry(nIdx);
          }
          return;
        }
        return;
      }

      // 3. In-place Account & URL Selector View
      if (state.accountSelector.active) {
        const sel = state.accountSelector;
        if (sel.step === 'account') {
          if (key.name === 'escape') {
            sel.active = false;
            state.focus = 'input';
            setStatus('info', 'Account selection dismissed');
            renderNow();
            return;
          }
          if (str === 'g' || str === 'G') {
            ctx.activeAccountId = undefined;
            ctx.config.accountId = undefined;
            ctx.config.targetWebUrl = 'https://lms.hust.edu.vn';
            registerAllowedUrlHost(ctx.config.allowedHosts, ctx.config.targetWebUrl);
            sel.active = false;
            syncFromCtx();
            state.focus = 'input';
            pushActivity('ACCOUNT', `Guest mode active (${ctx.config.targetWebUrl}).`);
            setStatus('success', 'Guest mode active');
            renderNow();
            return;
          }
          if (str === 'n' || str === 'N') {
            await runSuspended(async () => {
              spawnSync(pythonCmd, ['desktop/accounts_cli.py'], { stdio: 'inherit' });
            });
            openAccountSelector();
            return;
          }
          if (sel.accountIds.length > 0) {
            if (key.name === 'up' || str === 'k') {
              sel.selectedAccountIdx = (sel.selectedAccountIdx + sel.accountIds.length - 1) % sel.accountIds.length;
              renderNow();
              return;
            }
            if (key.name === 'down' || str === 'j') {
              sel.selectedAccountIdx = (sel.selectedAccountIdx + 1) % sel.accountIds.length;
              renderNow();
              return;
            }
            if (str && /^[1-9]$/.test(str)) {
              const nIdx = parseInt(str, 10) - 1;
              if (nIdx >= 0 && nIdx < sel.accountIds.length) {
                sel.selectedAccountIdx = nIdx;
              }
            }
            if (key.name === 'return' || key.name === 'enter' || (str && /^[1-9]$/.test(str) && parseInt(str, 10) <= sel.accountIds.length)) {
              const chosenId = sel.accountIds[sel.selectedAccountIdx];
              sel.chosenAccountId = chosenId;
              sel.urlEntries = buildSavedUrlEntriesForAccount(state, chosenId);
              sel.selectedUrlIdx = 0;
              sel.step = 'url';
              renderNow();
              return;
            }
          }
          return;
        }

        // Step 2: URL selection
        if (key.name === 'escape' || str === 'b' || str === 'B') {
          sel.step = 'account';
          renderNow();
          return;
        }
        if (key.name === 'up' || str === 'k') {
          sel.selectedUrlIdx = (sel.selectedUrlIdx + sel.urlEntries.length - 1) % Math.max(1, sel.urlEntries.length);
          renderNow();
          return;
        }
        if (key.name === 'down' || str === 'j') {
          sel.selectedUrlIdx = (sel.selectedUrlIdx + 1) % Math.max(1, sel.urlEntries.length);
          renderNow();
          return;
        }
        if (str && /^[1-9]$/.test(str)) {
          const uIdx = parseInt(str, 10) - 1;
          if (uIdx >= 0 && uIdx < sel.urlEntries.length) sel.selectedUrlIdx = uIdx;
        }
        if (key.name === 'return' || key.name === 'enter' || (str && /^[1-9]$/.test(str) && parseInt(str, 10) <= sel.urlEntries.length)) {
          const chosenId = sel.chosenAccountId || sel.accountIds[0];
          const chosenAcc = state.data.accounts[chosenId];
          const chosenUrl = sel.urlEntries[sel.selectedUrlIdx]?.url || chosenAcc?.loginUrl || 'https://lms.hust.edu.vn';
          ctx.activeAccountId = chosenId;
          ctx.config.accountId = chosenId;
          ctx.config.targetWebUrl = chosenUrl;
          const matchedUrlHosts = Object.values(state.data.accounts)
            .filter(a => (a.loginUrl || '').trim() === chosenUrl)
            .flatMap(a => [a.loginHost, ...(a.trustedLoginHosts || [])]);
          registerAllowedUrlHost(ctx.config.allowedHosts, chosenUrl, [
            ...(chosenAcc ? [chosenAcc.loginHost, ...(chosenAcc.trustedLoginHosts || [])] : []),
            ...matchedUrlHosts
          ]);
          await setDefaultAccount(chosenId).catch(() => {});
          sel.active = false;
          state.focus = 'input';
          pushActivity('ACCOUNT', `Selected account "${chosenId}" -> ${chosenUrl}`);
          setStatus('success', `Active: ${chosenId} · ${chosenUrl}`);
          await refreshData();
          return;
        }
        return;
      }

      // 4. Tab Focus Cycling (sidebar <-> workspace <-> input)
      if (key.name === 'tab') {
        if (state.focus === 'input' && !key.shift) {
          const sug = getCommandSuggestion(state.inputBuffer);
          if (sug) {
            state.inputBuffer = sug.cmd;
            state.inputCursor = sug.cmd.length;
            renderNow();
            return;
          }
        }
        const order: Array<'sidebar' | 'workspace' | 'input'> = ['sidebar', 'workspace', 'input'];
        const cur = order.indexOf(state.focus);
        state.focus = order[(cur + (key.shift ? order.length - 1 : 1)) % order.length];
        renderNow();
        return;
      }

      // 5. Command Input Region active
      if (state.focus === 'input') {
        if (key.name === 'escape') {
          if (state.inputBuffer) {
            state.inputBuffer = '';
            state.inputCursor = 0;
          } else {
            state.focus = 'sidebar';
          }
          renderNow();
          return;
        }
        if (key.name === 'return' || key.name === 'enter') {
          const cmd = state.inputBuffer;
          state.inputBuffer = '';
          state.inputCursor = 0;
          renderNow();
          await executeCommandString(cmd);
          return;
        }
        if (key.name === 'backspace') {
          if (state.inputCursor > 0) {
            state.inputBuffer = state.inputBuffer.slice(0, state.inputCursor - 1) + state.inputBuffer.slice(state.inputCursor);
            state.inputCursor--;
            renderNow();
          }
          return;
        }
        if (key.name === 'delete') {
          if (state.inputCursor < state.inputBuffer.length) {
            state.inputBuffer = state.inputBuffer.slice(0, state.inputCursor) + state.inputBuffer.slice(state.inputCursor + 1);
            renderNow();
          }
          return;
        }
        if (key.name === 'left') {
          state.inputCursor = Math.max(0, state.inputCursor - 1);
          renderNow();
          return;
        }
        if (key.name === 'right') {
          state.inputCursor = Math.min(state.inputBuffer.length, state.inputCursor + 1);
          renderNow();
          return;
        }
        if (key.name === 'home') {
          state.inputCursor = 0;
          renderNow();
          return;
        }
        if (key.name === 'end') {
          state.inputCursor = state.inputBuffer.length;
          renderNow();
          return;
        }
        if (key.name === 'up') {
          if (state.commandHistory.length > 0) {
            state.historyIdx = state.historyIdx < 0 ? state.commandHistory.length - 1 : Math.max(0, state.historyIdx - 1);
            state.inputBuffer = state.commandHistory[state.historyIdx];
            state.inputCursor = state.inputBuffer.length;
            renderNow();
          }
          return;
        }
        if (key.name === 'down') {
          if (state.historyIdx >= 0) {
            if (state.historyIdx >= state.commandHistory.length - 1) {
              state.historyIdx = -1;
              state.inputBuffer = '';
            } else {
              state.historyIdx++;
              state.inputBuffer = state.commandHistory[state.historyIdx];
            }
            state.inputCursor = state.inputBuffer.length;
            renderNow();
          }
          return;
        }
        if (!key.ctrl && !key.meta && str && str >= ' ') {
          state.inputBuffer = state.inputBuffer.slice(0, state.inputCursor) + str + state.inputBuffer.slice(state.inputCursor);
          state.inputCursor += str.length;
          renderNow();
        }
        return;
      }

      // Global non-input shortcuts
      if (str === '/') {
        state.focus = 'input';
        renderNow();
        return;
      }
      if (str === '?') {
        state.helpOpen = true;
        renderNow();
        return;
      }

      // Direct numeric / letter jump to sidebar nav
      const directNav = TUI_NAV_ITEMS.find(n => n.shortcut === str);
      if (directNav && state.focus === 'sidebar') {
        selectNav(directNav.id);
        return;
      }

      // 6. Sidebar Navigation Focus
      if (state.focus === 'sidebar') {
        if (key.name === 'up' || str === 'k') {
          state.sidebarIdx = (state.sidebarIdx + TUI_NAV_ITEMS.length - 1) % TUI_NAV_ITEMS.length;
          selectNav(TUI_NAV_ITEMS[state.sidebarIdx].id);
          return;
        }
        if (key.name === 'down' || str === 'j') {
          state.sidebarIdx = (state.sidebarIdx + 1) % TUI_NAV_ITEMS.length;
          selectNav(TUI_NAV_ITEMS[state.sidebarIdx].id);
          return;
        }
        if (key.name === 'return' || key.name === 'enter' || key.name === 'right') {
          selectNav(TUI_NAV_ITEMS[state.sidebarIdx].id);
          state.focus = 'workspace';
          renderNow();
          return;
        }
        if (key.name === 'escape' || str === 'q') {
          await cleanup();
          return;
        }
        return;
      }

      // 7. Workspace Focus (per-screen interactive shortcuts & scrolling)
      if (key.name === 'pageup') {
        state.workspaceScroll = Math.max(0, state.workspaceScroll - Math.max(4, lastViewportHeight - 2));
        renderNow();
        return;
      }
      if (key.name === 'pagedown') {
        state.workspaceScroll = Math.min(Math.max(0, lastTotalLines - lastViewportHeight), state.workspaceScroll + Math.max(4, lastViewportHeight - 2));
        renderNow();
        return;
      }
      if (key.name === 'left' || (key.name === 'escape' && !state.quota.detailOpen && !state.data.selectedRunLogDetail)) {
        state.focus = 'sidebar';
        renderNow();
        return;
      }

      if (state.activeNav === 'quota') {
        const rows = buildQuotaMatrixRows(state);
        if (str === 'r' || str === 'R') { await triggerLiveQuota(false); return; }
        if (str === 'a' || str === 'A') { await triggerLiveQuota(true); return; }
        if (str === 'k' && !rows.length) { await executeCommandString('key stats'); return; }
        if (str === 'f' || str === 'F') {
          const states = ['ALL', 'AVAILABLE', 'DAILY_EXHAUSTED', 'RPM_TPM_LIMITED', 'NOT_FOUND'];
          state.quota.stateFilter = states[(states.indexOf(state.quota.stateFilter) + 1) % states.length];
          state.quota.selectedRow = 0;
          state.quota.detailOpen = false;
          renderNow();
          return;
        }
        if (key.name === 'escape' && state.quota.detailOpen) {
          state.quota.detailOpen = false;
          renderNow();
          return;
        }
        if (rows.length > 0) {
          if (key.name === 'up' || str === 'k') {
            state.quota.selectedRow = (state.quota.selectedRow + rows.length - 1) % rows.length;
            renderNow();
            return;
          }
          if (key.name === 'down' || str === 'j') {
            state.quota.selectedRow = (state.quota.selectedRow + 1) % rows.length;
            renderNow();
            return;
          }
          if (key.name === 'return' || key.name === 'enter') {
            state.quota.detailOpen = !state.quota.detailOpen;
            renderNow();
            return;
          }
        }
        return;
      }

      if (state.activeNav === 'appearance') {
        if (key.name === 'up' || str === 'k') {
          state.themePreviewIdx = (state.themePreviewIdx + ALL_THEMES.length - 1) % ALL_THEMES.length;
          setTheme({ ...theme(), theme: ALL_THEMES[state.themePreviewIdx] });
          screen.invalidate();
          renderNow();
          return;
        }
        if (key.name === 'down' || str === 'j') {
          state.themePreviewIdx = (state.themePreviewIdx + 1) % ALL_THEMES.length;
          setTheme({ ...theme(), theme: ALL_THEMES[state.themePreviewIdx] });
          screen.invalidate();
          renderNow();
          return;
        }
        if (key.name === 'return' || key.name === 'enter') {
          const chosen = ALL_THEMES[state.themePreviewIdx];
          await saveTheme({ ...theme(), theme: chosen });
          state.activeTheme = chosen;
          setStatus('success', `Saved theme: ${THEME_META[chosen].displayName}`);
          renderNow();
          return;
        }
        if (str === 'm' || str === 'M') {
          await saveTheme({ ...theme(), animations: theme().animations === false });
          setStatus('success', theme().animations !== false ? 'Animations enabled' : 'Reduced motion enabled');
          renderNow();
          return;
        }
        if (str === 'o' || str === 'O') {
          await runSuspended(async () => { await runAppearanceStudio(); });
          await loadTheme();
          state.activeTheme = theme().theme;
          state.themePreviewIdx = Math.max(0, ALL_THEMES.indexOf(state.activeTheme));
          renderNow();
          return;
        }
        return;
      }

      if (state.activeNav === 'models') {
        const profileIds = Object.keys(state.data.profilesDb.profiles || {});
        if (str === 's' || str === 'S' || key.name === 'return' || key.name === 'enter') { openModelStudio(); return; }
        if (str === 'q' || str === 'Q') { selectNav('quota'); return; }
        if (str === 'm' || str === 'M') {
          await runSuspended(async () => { await runModelCenter(); });
          return;
        }
        if (str === 'a' || str === 'A') {
          await executeCommandString('key add');
          return;
        }
        if (str === 't' || str === 'T') {
          const pid = profileIds[state.workspaceSelectedIdx];
          if (pid) {
            const p = state.data.profilesDb.profiles[pid];
            setStatus('info', `Testing ${pid}...`);
            renderNow();
            const res = await testConnection({
              provider: p.provider,
              kind: p.kind,
              model: p.model,
              endpoint: p.endpoint,
              apiKey: getModelKey(pid) || ''
            });
            setStatus(res.success ? 'success' : 'error', res.success ? `${pid}: OK (${res.latencyMs}ms)` : `${pid}: ${res.category}`);
            pushActivity(res.success ? 'SUCCESS' : 'ERROR', `Test ${pid}: ${res.success ? `OK ${res.latencyMs}ms` : res.errorMessage}`);
            await refreshData();
          }
          return;
        }
        if (profileIds.length > 0 && (key.name === 'up' || str === 'k')) {
          state.workspaceSelectedIdx = (state.workspaceSelectedIdx + profileIds.length - 1) % profileIds.length;
          renderNow();
          return;
        }
        if (profileIds.length > 0 && (key.name === 'down' || str === 'j')) {
          state.workspaceSelectedIdx = (state.workspaceSelectedIdx + 1) % profileIds.length;
          renderNow();
          return;
        }
        return;
      }

      if (state.activeNav === 'accounts') {
        const ids = Object.keys(state.data.accounts);
        if (str === 'a' || str === 'A') { await executeCommandString('account add'); return; }
        if (str === 'f' || str === 'F') {
          const target = ids[state.workspaceSelectedIdx];
          if (target) await executeCommandString(`account forget ${target}`);
          return;
        }
        if (key.name === 'return' || key.name === 'enter') {
          openAccountSelector();
          return;
        }
        if (ids.length > 0 && (key.name === 'up' || str === 'k')) {
          state.workspaceSelectedIdx = (state.workspaceSelectedIdx + ids.length - 1) % ids.length;
          renderNow();
          return;
        }
        if (ids.length > 0 && (key.name === 'down' || str === 'j')) {
          state.workspaceSelectedIdx = (state.workspaceSelectedIdx + 1) % ids.length;
          renderNow();
          return;
        }
        return;
      }

      if (state.activeNav === 'queue') {
        if (str === 'f' || str === 'F') {
          const filters = ['ALL', 'PENDING', 'RUNNING', 'PAUSED', 'COMPLETED', 'FAILED'];
          state.queueFilter = filters[(filters.indexOf(state.queueFilter) + 1) % filters.length];
          renderNow();
          return;
        }
        if (str === 's' || str === 'S') {
          const sorts: Array<'original' | 'priority' | 'status'> = ['original', 'priority', 'status'];
          state.queueSort = sorts[(sorts.indexOf(state.queueSort) + 1) % sorts.length];
          renderNow();
          return;
        }
        if (str === 'o' || str === 'O') {
          await runSuspended(async () => { await runTaskQueueCli(); });
          return;
        }
      }

      if (state.activeNav === 'review') {
        if (key.name === 'escape' && state.data.selectedRunLogDetail) {
          state.data.selectedRunLogDetail = undefined;
          state.workspaceScroll = 0;
          renderNow();
          return;
        }
        if (key.name === 'return' || key.name === 'enter') {
          const item = state.data.runLogs[state.workspaceSelectedIdx];
          if (item) {
            const log = await readRunLog(item.runId);
            if (log) {
              state.data.selectedRunLogDetail = formatRunLogMarkdown(log);
              state.workspaceScroll = 0;
              renderNow();
            }
          }
          return;
        }
        if (state.data.runLogs.length > 0 && !state.data.selectedRunLogDetail) {
          if (key.name === 'up' || str === 'k') {
            state.workspaceSelectedIdx = (state.workspaceSelectedIdx + state.data.runLogs.length - 1) % state.data.runLogs.length;
            renderNow();
            return;
          }
          if (key.name === 'down' || str === 'j') {
            state.workspaceSelectedIdx = (state.workspaceSelectedIdx + 1) % state.data.runLogs.length;
            renderNow();
            return;
          }
        }
      }

      if (state.activeNav === 'doctor' && (str === 'r' || str === 'R')) {
        await triggerDoctorChecks();
        return;
      }

      // Generic vertical scroll inside any workspace view
      if (key.name === 'up' || str === 'k') {
        state.workspaceScroll = Math.max(0, state.workspaceScroll - 1);
        renderNow();
      } else if (key.name === 'down' || str === 'j') {
        state.workspaceScroll = Math.min(Math.max(0, lastTotalLines - lastViewportHeight), state.workspaceScroll + 1);
        renderNow();
      }
    };

    emitKeypressEvents(stdin);
    screen.enter();
    if (stdin.setRawMode) stdin.setRawMode(true);
    stdin.resume();
    stdin.on('keypress', onKey);
    stdout.on('resize', onResize);
    renderNow();
  });
}
