/** AutoTask AI — Command Deck Main Launcher.
 * Preserves all existing entry points, flags (--deck/--menu), allowlisted npm-runner invocations, and default agent mode.
 */
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import {
  header,
  section,
  info,
  warn,
  success,
  fail,
  close,
  renderBreadcrumb,
  paint,
  introAnimation,
  setupTerminalCleanup
} from './ui/tokyo.js';
import { loadTheme, theme, THEME_META, activeTokens } from './ui/themes.js';
import { selectMenu, type MenuItem } from './ui/menu.js';
import {
  renderResponsiveCardPair,
  renderStatusIndicator,
  renderQuotaBar,
  renderDataTableLines,
  formatKeyValueLine
} from './ui/components/primitives.js';
import { styleFg } from './ui/design-system/capabilities.js';
import { getViewport } from './ui/layout/responsive.js';
import { dashboardAlerts, showReports, recentReports } from './ui/dashboard.js';
import { checkFirstRunStatus, browserSetupInteractive } from './setup.js';
import { runModelCenter } from './ui/model-center-cli.js';
import { readProfilesDb } from './model-center/routing.js';
import { countTotalProfileKeySlots } from './model-center/key-manager.js';
import { getKeySlotTelemetrySnapshot } from './model-center/model-router.js';
import { formatTokenShort } from './model-center/quota-checker.js';
import { runAppearanceStudio } from './ui/appearance-cli.js';
import { runTaskQueueCli } from './ui/task-queue-cli.js';
import { runDeadlineRadarCli } from './ui/deadline-radar-cli.js';
import { runAccountsConsole } from './ui/accounts-cli.js';
import { listAccounts } from './accounts.js';
import { listAllCheckpoints } from './task-manager.js';
import { bootstrapIntermediateCa } from './ca-bootstrap.js';
import { npmRunInvocation } from './npm-runner.js';
import { runAgentCli } from './agent/cli.js';
import { runInteractiveTui } from './ui/tui/app.js';

type RecordAny = Record<string, any>;

const menu: MenuItem[] = [
  // WORKSPACE
  { id: '13', group: 'WORKSPACE', label: 'Autonomous Agent', description: 'Điều khiển bằng ngôn ngữ tự nhiên theo phiên tương tác' },
  { id: '1', group: 'WORKSPACE', label: 'Browser Agent', description: 'Web tasks, Moodle, Forms, an toàn có xác nhận nộp' },
  { id: '2', group: 'WORKSPACE', label: 'Desktop Computer Use', description: 'Quan sát và điều khiển cửa sổ Windows UI Automation' },
  { id: '3', group: 'WORKSPACE', label: 'LMS & Course Discovery', description: 'Quét tự động khóa học, môn học, bài tập & deadline' },
  { id: '4', group: 'WORKSPACE', label: 'Task Queue', description: 'Quản lý tác vụ, tiến độ, checkpoint, tạm dừng & thử lại' },
  // INTELLIGENCE
  { id: '5', group: 'INTELLIGENCE', label: 'Model Center', description: 'Quota Intelligence, My Models, Catalog, Key Pool & Routing' },
  // ORGANIZATION
  { id: '8', group: 'ORGANIZATION', label: 'Deadline Radar', description: 'Theo dõi hạn chót bài tập theo mức độ ưu tiên thực tế' },
  { id: '9', group: 'ORGANIZATION', label: 'Task History & Reports', description: 'Lịch sử thực thi, điểm số đã quan sát & báo cáo chi tiết' },
  { id: '7', group: 'ORGANIZATION', label: 'AI Notes', description: 'Ghi chú chỉ dẫn riêng cho AI (Global, Host & Task scoped)' },
  // SYSTEM
  { id: '6', group: 'SYSTEM', label: 'Account Vault', description: 'Tài khoản LMS, mật khẩu Windows Keyring & Sessions' },
  { id: '10', group: 'SYSTEM', label: 'Appearance Studio', description: '8 theme (Obsidian Night mặc định), font, opacity & cursor' },
  { id: '11', group: 'SYSTEM', label: 'Setup Wizard', description: 'Tạo & chỉnh sửa cấu hình multi-site, multi-account' },
  { id: '12', group: 'SYSTEM', label: 'System Doctor', description: 'Chẩn đoán môi trường, dependencies, Keyring & TLS' },
  { id: '0', group: 'SYSTEM', label: 'Exit', description: 'Đóng Command Deck an toàn' }
];

async function collectWorkspaceState() {
  let defaultModel = 'Chưa cấu hình';
  let defaultProvider = 'N/A';
  let modelProfilesCount = 0;
  let totalKeySlots = 0;

  try {
    const db = await readProfilesDb();
    const profiles = db.profiles || {};
    modelProfilesCount = Object.keys(profiles).length;
    totalKeySlots = countTotalProfileKeySlots(db);
    if (db.default && profiles[db.default]) {
      defaultModel = db.default;
      defaultProvider = profiles[db.default].provider || 'custom';
    }
  } catch {}

  const accounts = await listAccounts();
  const accountsCount = Object.keys(accounts).length;

  const browserConfigExists = existsSync('.private/browser-task.json');
  const browserAgentStatus = browserConfigExists ? 'READY' : 'NOT CONFIGURED';

  let queuedTasks = 0;
  let runningTasks = 0;

  try {
    const q = JSON.parse(await readFile('.private/desktop-queue.json', 'utf8')) as RecordAny;
    const jobs = q.jobs || [];
    queuedTasks += jobs.filter((x: RecordAny) => x.status === 'PENDING').length;
    runningTasks += jobs.filter((x: RecordAny) => x.status === 'RUNNING').length;
  } catch {}

  const checkpoints = await listAllCheckpoints();
  queuedTasks += checkpoints.filter(c => c.status === 'PENDING').length;
  runningTasks += checkpoints.filter(c => c.status === 'RUNNING').length;

  const reports = await recentReports(10);
  const reportsCount = reports.length;

  const alerts = await dashboardAlerts();

  return {
    defaultModel,
    defaultProvider,
    modelProfilesCount,
    totalKeySlots,
    accountsCount,
    browserAgentStatus,
    browserConfigExists,
    queuedTasks,
    runningTasks,
    reportsCount,
    alerts
  };
}

function renderCommandDeckHelp(): void {
  header('HELP · KEYBOARD SHORTCUTS & COMMANDS');
  renderBreadcrumb(['Command Deck', 'Help']);
  section('Điều hướng bàn phím');
  const keyLines = renderDataTableLines(
    [
      { header: 'Phím tắt', minWidth: 16, maxWidth: 22 },
      { header: 'Chức năng', minWidth: 32, maxWidth: 68 }
    ],
    [
      ['↑ / ↓ hoặc j / k', 'Di chuyển giữa các mục menu'],
      ['Home / End', 'Nhảy về mục đầu hoặc cuối danh sách'],
      ['PgUp / PgDn', 'Cuộn nhanh 5 mục trong danh sách dài'],
      ['0 – 13', 'Chọn nhanh theo số thứ tự truyền thống'],
      ['Enter', 'Kích hoạt thao tác đang chọn'],
      ['Ctrl+K hoặc /', 'Mở Command Palette tìm nhanh thao tác hiện có'],
      ['F1 hoặc ?', 'Mở màn hình trợ giúp phím tắt'],
      ['Esc / Ctrl+C', 'Quay lại hoặc đóng Command Deck an toàn']
    ],
    { indent: 2 }
  );
  for (const l of keyLines) console.log(l);

  section('Lệnh CLI trực tiếp');
  const cmdLines = renderDataTableLines(
    [
      { header: 'Lệnh', minWidth: 22, maxWidth: 28 },
      { header: 'Màn hình / Chức năng', minWidth: 32, maxWidth: 64 }
    ],
    [
      ['npm start', 'Mở chế độ Autonomous Agent mặc định'],
      ['npm start -- --deck', 'Mở giao diện Command Deck 4 nhóm phân hệ'],
      ['npm run models', 'Mở Model Center & Quota Intelligence Center'],
      ['npm run accounts', 'Mở Account Vault (Windows Credential Manager)'],
      ['npm run queue', 'Mở Task Queue & Checkpoint Inspector'],
      ['npm run radar', 'Mở Deadline Radar theo dõi hạn nộp'],
      ['npm run appearance', 'Mở Appearance Studio (8 theme & tùy chỉnh)'],
      ['npm run doctor', 'Chạy System Doctor kiểm tra môi trường & TLS']
    ],
    { indent: 2 }
  );
  for (const l of cmdLines) console.log(l);
}

function execute(args: string[], label: string): void {
  info('Mở ' + label + '…');
  // Phase 9C: no shell. Only "npm run <allowlisted script>" is accepted; it is executed as "node npm-cli.js run <script>".
  let inv;
  try {
    if (args.length !== 3 || args[0] !== 'npm' || args[1] !== 'run') throw new Error('launcher only runs: npm run <script>');
    inv = npmRunInvocation(args[2]);
  } catch (e) { fail(e instanceof Error ? e.message : String(e)); return; }
  const res = spawnSync(inv.command, inv.args, { stdio: 'inherit' });
  if (res.error) fail(res.error.message);
  else if (res.status !== 0) warn(`${label}: mã thoát ${res.status ?? 'unknown'}`);
  else success(`${label} đã hoàn tất`);
}

async function pause(): Promise<void> {
  if (!stdin.isTTY) return;
  const r = createInterface({ input: stdin, output: stdout });
  try {
    await r.question('\n  Nhấn Enter để quay về Command Deck… ');
  } finally {
    r.close();
  }
}

export async function launch(): Promise<void> {
  bootstrapIntermediateCa();
  setupTerminalCleanup();
  await loadTheme();

  // Interactive TTY default: launch the full-screen persistent TUI (unless --classic/--legacy/AUTOTASK_CLASSIC=1 or single-prompt arg)
  const args = process.argv.slice(2);
  const wantClassic = args.includes('--classic') || args.includes('--legacy') || process.env.AUTOTASK_CLASSIC === '1';
  const hasPositionalPrompt = args.some(a => !a.startsWith('-'));
  const isInteractiveTty = Boolean(stdin.isTTY && stdout.isTTY && stdin.setRawMode);

  if (!wantClassic && !hasPositionalPrompt && isInteractiveTty) {
    await runInteractiveTui({
      initialNav: 'overview',
      openAccountSelectorOnStart: !args.includes('--deck') && !args.includes('--menu')
    });
    return;
  }

  // Non-TTY, single-prompt CLI, or explicit classic mode: preserve traditional workflow identically
  if (!args.includes('--deck') && !args.includes('--menu')) {
    await runAgentCli();
    return;
  }

  await introAnimation();

  // First-run setup check
  const firstRun = await checkFirstRunStatus();
  if (!firstRun.browserTaskConfigured) {
    header('FIRST-RUN SETUP ASSISTANT');
    renderBreadcrumb(['Command Deck', 'First-Run Onboarding']);
    info('Chào mừng bạn đến với AutoTask AI Command Deck.');
    firstRun.details.forEach(d => warn(d));
    info('Bạn có thể cấu hình nhanh Browser Agent ngay bây giờ hoặc tiếp tục vào Command Deck.');

    if (stdin.isTTY) {
      const cli = createInterface({ input: stdin, output: stdout });
      try {
        const answer = (await cli.question('  ❯ Bạn có muốn khởi chạy Setup Wizard ngay bây giờ không? (Y/n)  ›  ')).trim();
        if (answer.toLowerCase() !== 'n') {
          cli.close();
          await browserSetupInteractive();
        }
      } finally {
        try { cli.close(); } catch {}
      }
    }
  }

  let lastSelectedId: string | undefined;

  while (true) {
    const curTheme = theme();
    const meta = THEME_META[curTheme.theme] || THEME_META['obsidian-night'];
    const tok = activeTokens();
    const vp = getViewport();

    header('COMMAND DECK');
    renderBreadcrumb(['AutoTask AI', 'Command Deck']);

    const s = await collectWorkspaceState();
    const telSlots = getKeySlotTelemetrySnapshot();
    const reqToday = telSlots.reduce((sum, x) => sum + (x.usedRpdToday || 0), 0);
    const tokToday = telSlots.reduce((sum, x) => sum + (x.usedTokensToday || 0), 0);
    const knownRpdCap = telSlots.reduce((sum, x) => sum + (x.limits?.rpd || 0), 0);

    const intelligenceLines = [
      formatKeyValueLine('Model mặc định', `${s.defaultModel} (${s.defaultProvider.toUpperCase()})`, s.modelProfilesCount > 0 ? tok.textHigh : tok.statusWarning, 18),
      formatKeyValueLine('Hồ sơ & Key Pool', `${s.modelProfilesCount} profile · ${s.totalKeySlots} key slot`, tok.accentSecondary, 18),
      `  ${styleFg('Sử dụng phiên   ', tok.textMuted)}  ${renderQuotaBar({ used: reqToday, limit: knownRpdCap > 0 ? knownRpdCap : undefined, width: 12, unit: 'req', labelWhenUnknown: 'chưa có giới hạn' })}`,
      formatKeyValueLine('Token phiên', `${formatTokenShort(tokToday)} tok (quan sát cục bộ)`, tok.textSecondary, 18)
    ];

    const browserStatus = s.browserConfigExists
      ? renderStatusIndicator('available', 'READY', false)
      : renderStatusIndicator('not_configured', 'NOT CONFIGURED', false);
    const deadlineStatus = s.alerts.overdue > 0
      ? renderStatusIndicator('error', `${s.alerts.overdue} quá hạn / ${s.alerts.urgent} ≤24h`, false)
      : s.alerts.urgent > 0
        ? renderStatusIndicator('warning', `${s.alerts.urgent} ≤24h`, false)
        : renderStatusIndicator('success', 'Không có hạn gấp', false);

    const workspaceLines = [
      formatKeyValueLine('Account Vault', `${s.accountsCount} tài khoản (OS Keyring)`, tok.textPrimary, 18),
      `  ${styleFg('Browser Config  ', tok.textMuted)}  ${browserStatus}`,
      formatKeyValueLine('Hàng đợi tác vụ', `${s.runningTasks} chạy · ${s.queuedTasks} chờ · ${s.reportsCount} báo cáo`, tok.textPrimary, 18),
      `  ${styleFg('Deadline Radar  ', tok.textMuted)}  ${deadlineStatus}`
    ];

    console.log('');
    const cards = renderResponsiveCardPair(
      {
        title: 'INTELLIGENCE & QUOTA',
        lines: intelligenceLines,
        rightTag: `${s.totalKeySlots} KEYS`,
        tone: 'accent'
      },
      {
        title: 'WORKSPACE & SYSTEM',
        lines: workspaceLines,
        rightTag: `${meta.shortTag} · ${vp.breakpoint.toUpperCase()}`,
        tone: 'default'
      }
    );
    for (const l of cards) console.log(l);

    if (!s.browserConfigExists) {
      console.log('');
      warn('Chưa có cấu hình tác vụ trình duyệt (.private/browser-task.json). Chọn [11] Setup Wizard để thiết lập.');
    }

    console.log('');
    const action = await selectMenu('NAVIGATION · AUTOTASK COMMAND DECK', menu, {
      enablePalette: true,
      enableHelpKey: true,
      initialId: lastSelectedId
    });

    if (action === '__help__') {
      renderCommandDeckHelp();
      await pause();
      continue;
    }

    if (action === '0' || action.toLowerCase() === 'exit') {
      close('PHIÊN LÀM VIỆC ĐÃ ĐÓNG AN TOÀN');
      break;
    }

    lastSelectedId = action;

    if (action === '1') {
      if (!s.browserConfigExists) {
        warn('Chưa có cấu hình .private/browser-task.json. Mở Setup Wizard...');
        await browserSetupInteractive();
      } else {
        execute(['npm', 'run', 'browser'], 'Browser Agent');
      }
    } else if (action === '2') {
      execute(['npm', 'run', 'desktop'], 'Desktop Computer Use');
    } else if (action === '3') {
      execute(['npm', 'run', 'discover'], 'LMS & Course Discovery');
    } else if (action === '4') {
      await runTaskQueueCli();
    } else if (action === '5') {
      await runModelCenter();
    } else if (action === '6') {
      await runAccountsConsole();
    } else if (action === '7') {
      execute(['npm', 'run', 'notes'], 'AI Notes');
    } else if (action === '8') {
      await runDeadlineRadarCli();
    } else if (action === '9') {
      await showReports();
    } else if (action === '10') {
      await runAppearanceStudio();
      await loadTheme();
    } else if (action === '11') {
      const { main: runSetup } = await import('./setup.js');
      await runSetup();
    } else if (action === '12') {
      execute(['npm', 'run', 'doctor'], 'System Doctor');
    } else if (action === '13' || action.toLowerCase() === 'a') {
      execute(['npm', 'run', 'agent'], 'Autonomous Agent');
    } else {
      warn('Lựa chọn không hợp lệ.');
    }

    await pause();
  }
}

if (process.argv[1] && /(?:^|[\\/])launcher\.(?:ts|js)$/.test(process.argv[1])) {
  launch().catch(e => {
    fail(String(e));
    process.exitCode = 1;
  });
}
