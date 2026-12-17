/** Core State & Navigation Types for AutoTask AI — Persistent Interactive TUI. */
import type { AccountRecord } from '../../accounts.js';
import type { KeySlotTelemetryView } from '../../model-center/model-router.js';
import type { QuotaCheckReport, SingleKeySpecReport } from '../../model-center/quota-checker.js';
import type { ModelProfilesDb } from '../../model-center/types.js';
import type { TaskCheckpoint } from '../../task-manager.js';
import type { StoredReport } from '../dashboard.js';
import type { RunLogSummaryItem } from '../../agent/run-logger.js';
import type { Check as DoctorCheck } from '../../doctor.js';
import type { ThemeName } from '../themes.js';

export type TuiNavId =
  | 'overview'
  | 'workspace'
  | 'queue'
  | 'deadlines'
  | 'review'
  | 'models'
  | 'quota'
  | 'accounts'
  | 'history'
  | 'appearance'
  | 'doctor';

export type TuiFocusRegion = 'sidebar' | 'workspace' | 'input';

export interface TuiNavItem {
  id: TuiNavId;
  group: 'Workspace' | 'Management';
  label: string;
  shortLabel: string;
  shortcut: string;
  description: string;
}

export const TUI_NAV_ITEMS: readonly TuiNavItem[] = [
  // Workspace
  { id: 'overview', group: 'Workspace', label: 'Overview', shortLabel: 'Over', shortcut: '1', description: 'Session summary, active model & status' },
  { id: 'workspace', group: 'Workspace', label: 'AI Workspace', shortLabel: 'AI', shortcut: '2', description: 'Autonomous agent activity & browser state' },
  { id: 'queue', group: 'Workspace', label: 'Task Queue', shortLabel: 'Queue', shortcut: '3', description: 'Browser & desktop jobs and checkpoints' },
  { id: 'deadlines', group: 'Workspace', label: 'Deadlines', shortLabel: 'Due', shortcut: '4', description: 'Upcoming & overdue LMS deadlines' },
  { id: 'review', group: 'Workspace', label: 'Review', shortLabel: 'Rev', shortcut: '5', description: 'Recent agent run logs & quiz details' },
  // Management
  { id: 'models', group: 'Management', label: 'Model Center', shortLabel: 'Mod', shortcut: '6', description: 'Profiles, providers, routing & key slots' },
  { id: 'quota', group: 'Management', label: 'Quota Monitor', shortLabel: 'Quota', shortcut: '7', description: 'Live RPM/TPM/RPD measurement & Key×Model matrix' },
  { id: 'accounts', group: 'Management', label: 'Account Vault', shortLabel: 'Acct', shortcut: '8', description: 'OS Credential Manager accounts & sessions' },
  { id: 'history', group: 'Management', label: 'History', shortLabel: 'Hist', shortcut: '9', description: 'Stored job reports & observed scores' },
  { id: 'appearance', group: 'Management', label: 'Appearance', shortLabel: 'Theme', shortcut: '0', description: 'Live 8-theme preview & display settings' },
  { id: 'doctor', group: 'Management', label: 'System Doctor', shortLabel: 'Doc', shortcut: 'd', description: 'Runtime, Keyring, Chromium & TLS checks' }
] as const;

export interface TuiActivityEntry {
  timestamp: string;
  category: 'SYSTEM' | 'BROWSER' | 'AI' | 'TASK' | 'MODEL' | 'ACCOUNT' | 'SECURITY' | 'REVIEW' | 'WARNING' | 'ERROR' | 'SUCCESS';
  text: string;
}

export interface TuiAccountSelectorState {
  active: boolean;
  step: 'account' | 'url';
  selectedAccountIdx: number;
  selectedUrlIdx: number;
  chosenAccountId?: string;
  accountIds: string[];
  urlEntries: Array<{ url: string; owners: string[] }>;
}

export interface TuiQuotaState {
  measuring: boolean;
  measureMode: 'standard' | 'full' | 'single_key';
  measureStartedAt: number;
  measureTick: number;
  lastReport: QuotaCheckReport | null;
  lastSingleKeyReport: SingleKeySpecReport | null;
  lastError?: string;
  selectedRow: number;
  detailOpen: boolean;
  providerFilter: string; // 'ALL' | 'gemini' | 'openai' | 'groq' | 'anthropic' | 'custom'
  stateFilter: string;    // 'ALL' | 'AVAILABLE' | 'DAILY_EXHAUSTED' | 'RPM_TPM_LIMITED' | 'NOT_FOUND'
  scrollOffset: number;
}

export type ModelStudioCategory = 'all' | 'auto' | 'flash' | 'lite' | 'pro' | 'text' | 'other';

export interface TuiModelStudioState {
  active: boolean;
  focusZone: 'search' | 'categories' | 'list';
  searchQuery: string;
  activeCategory: ModelStudioCategory;
  selectedIdx: number;
  scrollOffset: number;
  narrowDetailOpen: boolean;
  pendingPrompt?: string;
}
export type LiveLineKind =
  | 'step'
  | 'model'
  | 'rotate'
  | 'failover'
  | 'action'
  | 'observation'
  | 'thought'
  | 'math'
  | 'progress'
  | 'result'
  | 'error'
  | 'info';

export interface LiveStreamLine {
  timestamp: string;
  kind: LiveLineKind;
  text: string;
}

export interface TuiLiveRunState {
  active: boolean;
  running: boolean;
  splitView: boolean;
  kind: 'agent' | 'login';
  prompt: string;
  startedAt: number;
  finishedAt?: number;
  tick: number;
  autoFollow: boolean;
  scrollOffset: number;
  lines: LiveStreamLine[];
  currentStep?: string;
  activeModel?: string;
  activeKeySlot?: string;
  rotateCount: number;
  failoverCount: number;
  lastFailoverReason?: string;
  domProgressPct?: number;
  runLogPath?: string;
  resultStatus?: string;
  resultSummary?: string;
  resultDurationMs?: number;
  resultModelCalls?: number;
}

export interface TuiPaletteState {
  open: boolean;
  query: string;
  selectedIdx: number;
}

export interface TuiQueueJobView {
  id: string;
  type: 'BROWSER' | 'DESKTOP';
  status: string;
  steps: string;
  website: string;
  model: string;
  priority: number;
  error?: string;
}

export interface TuiDeadlineView {
  label: string;
  dueAt: string;
  source: string;
  remainingHours: number | null;
  severity: 'overdue' | 'urgent' | 'soon' | 'future' | 'unknown';
}

export interface TuiDataSnapshot {
  profilesDb: ModelProfilesDb;
  totalKeySlots: number;
  telemetry: KeySlotTelemetryView[];
  accounts: Record<string, AccountRecord>;
  defaultAccountId: string | null;
  savedSessionIds: string[];
  browserConfigExists: boolean;
  queueJobs: TuiQueueJobView[];
  checkpoints: TaskCheckpoint[];
  reports: Array<{ file: string; report: StoredReport }>;
  deadlines: TuiDeadlineView[];
  runLogs: RunLogSummaryItem[];
  selectedRunLogDetail?: string;
  doctorChecks: DoctorCheck[] | null;
  doctorRunning: boolean;
}

export interface TuiState {
  activeNav: TuiNavId;
  sidebarIdx: number;
  focus: TuiFocusRegion;
  // Session & Agent context mirror (read-only reflection of real AgentContext)
  activeAccountId?: string;
  targetWebUrl: string;
  isLoggedIn: boolean;
  browserOpen: boolean;
  activeUrl?: string;
  modelOverride?: string;
  profileOverride?: string;
  // Scroll & selection state per workspace view
  workspaceScroll: number;
  workspaceSelectedIdx: number;
  queueFilter: string;
  queueSort: 'original' | 'priority' | 'status';
  // Live activity feed & notifications
  activities: TuiActivityEntry[];
  statusMessage?: { tone: 'info' | 'success' | 'warning' | 'error'; text: string };
  // Dedicated command input state
  inputBuffer: string;
  inputCursor: number;
  commandHistory: string[];
  historyIdx: number;
  // Overlays / specialized views
  accountSelector: TuiAccountSelectorState;
  modelStudio: TuiModelStudioState;
  liveRun: TuiLiveRunState;
  quota: TuiQuotaState;
  palette: TuiPaletteState;
  helpOpen: boolean;
  // Appearance live preview index
  themePreviewIdx: number;
  activeTheme: ThemeName;
  // Snapshot of existing data
  data: TuiDataSnapshot;
}

export const KNOWN_REPL_COMMANDS: readonly { cmd: string; hint: string }[] = [
  { cmd: 'quota', hint: 'Measure live quota & rate limits (all configured keys)' },
  { cmd: 'quota full', hint: 'Scan full model catalog across all configured keys' },
  { cmd: 'quota watch', hint: 'Periodic live quota watch (e.g. quota watch 30)' },
  { cmd: 'key stats', hint: 'Inspect specs & limits for a pasted API key' },
  { cmd: 'login', hint: 'Authenticate into target LMS with active account' },
  { cmd: 'switch', hint: 'Switch account & target LMS URL' },
  { cmd: 'model', hint: 'Select active AI model or attach API key' },
  { cmd: 'models', hint: 'Open Model Center management view' },
  { cmd: 'key add', hint: 'Attach extra API key(s) to a profile for rotation' },
  { cmd: 'key', hint: 'Scan and link a personal API key' },
  { cmd: 'theme', hint: 'Switch theme (obsidian, tokyo, cyber, aurora, emerald, oled, light, hc)' },
  { cmd: 'logs', hint: 'Inspect recent agent execution logs' },
  { cmd: 'playbooks', hint: 'List remembered site/course playbooks' },
  { cmd: 'account list', hint: 'View saved accounts in OS Credential Manager' },
  { cmd: 'account add', hint: 'Add and save a new LMS account' },
  { cmd: 'account forget', hint: 'Clear browser session cookies for active account' },
  { cmd: 'status', hint: 'Refresh browser & session status' },
  { cmd: 'close', hint: 'Close active Chromium browser' },
  { cmd: 'help', hint: 'Toggle keyboard shortcuts & command reference' },
  { cmd: 'exit', hint: 'Exit AutoTask AI safely' }
] as const;
