/** Interactive Task Queue Command Center — Obsidian Night UI.
 * Presentation-only filter/sort controls never alter underlying queue or checkpoint execution order.
 */
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  header,
  section,
  choice,
  entry,
  warn,
  renderBreadcrumb,
  renderErrorCard,
  toast,
  pill
} from './tokyo.js';
import { loadTheme, activeTokens } from './themes.js';
import {
  renderDataTableLines,
  renderEmptyStateLines,
  renderCardLines,
  renderStatusIndicator
} from './components/primitives.js';
import { styleFg } from './design-system/capabilities.js';
import {
  listAllCheckpoints,
  loadCheckpoint,
  saveCheckpoint,
  clearCheckpoint,
  type ExtendedJobStatus
} from '../task-manager.js';
import { QueueStore } from '../desktop-queue.js';
import type { AppConfig } from '../types.js';

async function promptInput(msg: string, def = ''): Promise<string> {
  const cli = createInterface({ input: stdin, output: stdout });
  try {
    const hint = def ? ` [${def}]` : '';
    const ans = (await cli.question(`  ❯ ${msg}${hint}  ›  `)).trim();
    return ans || def;
  } finally {
    cli.close();
  }
}

export async function runTaskQueueCli(): Promise<void> {
  await loadTheme();
  let filterStatus = 'ALL';
  let sortMode: 'original' | 'priority' | 'status' = 'original';

  while (true) {
    header('TASK QUEUE · JOB MANAGEMENT');
    renderBreadcrumb(['Command Deck', 'Workspace', 'Task Queue']);

    const checkpoints = await listAllCheckpoints();
    const cpMap = new Map(checkpoints.map(cp => [cp.taskId, cp]));

    let browserConfig: AppConfig | undefined;
    try {
      browserConfig = JSON.parse(await readFile('.private/browser-task.json', 'utf8'));
    } catch {}

    const store = new QueueStore(resolve('.private', 'desktop-queue.json'));
    const desktopQueue = await store.load();

    const allJobs: {
      id: string;
      type: 'BROWSER' | 'DESKTOP';
      status: ExtendedJobStatus;
      steps: string;
      website: string;
      deadline: string;
      model: string;
      priority: number;
      error?: string;
    }[] = [];

    if (browserConfig && Array.isArray(browserConfig.tasks)) {
      for (const t of browserConfig.tasks) {
        const cp = cpMap.get(t.id);
        let host = t.url;
        try { host = new URL(t.url).hostname; } catch {}
        allJobs.push({
          id: t.id,
          type: 'BROWSER',
          status: cp?.status || 'PENDING',
          steps: cp ? `${cp.questionsFilled}/${cp.questionsFound || t.maxPages || '?'}` : `0/${t.maxPages || 1}`,
          website: host,
          deadline: cp?.deadline || 'N/A',
          model: cp?.modelUsed || browserConfig.provider.profileId || browserConfig.provider.model || 'default',
          priority: cp?.priority || 1,
          error: cp?.error
        });
      }
    }

    if (desktopQueue && Array.isArray(desktopQueue.jobs)) {
      for (const j of desktopQueue.jobs) {
        const cp = cpMap.get(j.id);
        allJobs.push({
          id: j.id,
          type: 'DESKTOP',
          status: cp?.status || (j.status as ExtendedJobStatus),
          steps: `${j.steps} bước`,
          website: 'Windows UIA',
          deadline: 'N/A',
          model: cp?.modelUsed || 'default',
          priority: 2,
          error: j.error || cp?.error
        });
      }
    }

    const tok = activeTokens();
    const runningCount = allJobs.filter(j => j.status === 'RUNNING').length;
    const pendingCount = allJobs.filter(j => j.status === 'PENDING').length;
    const failedCount = allJobs.filter(j => j.status === 'FAILED').length;
    const doneCount = allJobs.filter(j => j.status === 'COMPLETED').length;

    const summaryCard = renderCardLines({
      title: 'QUEUE SUMMARY',
      rightTag: `VIEW: ${filterStatus} · SORT: ${sortMode.toUpperCase()}`,
      tone: failedCount > 0 ? 'warning' : 'default',
      lines: [
        `${renderStatusIndicator('running', `${runningCount} running`)}   ` +
        `${renderStatusIndicator('pending', `${pendingCount} pending`)}   ` +
        `${renderStatusIndicator('completed', `${doneCount} completed`)}   ` +
        `${renderStatusIndicator(failedCount > 0 ? 'error' : 'info', `${failedCount} failed`)}`,
        styleFg('Chế độ lọc/sắp xếp chỉ thay đổi hiển thị, không thay đổi thứ tự thực thi hàng đợi.', tok.textMuted)
      ]
    });
    console.log('');
    for (const l of summaryCard) console.log(l);

    // Presentation-only filter & sort (never mutates underlying queue/checkpoint data)
    let viewJobs = filterStatus === 'ALL'
      ? [...allJobs]
      : allJobs.filter(j => String(j.status).toUpperCase() === filterStatus);
    if (sortMode === 'priority') {
      viewJobs.sort((a, b) => a.priority - b.priority);
    } else if (sortMode === 'status') {
      viewJobs.sort((a, b) => String(a.status).localeCompare(String(b.status)));
    }

    section(`DANH SÁCH TÁC VỤ (${viewJobs.length}/${allJobs.length})`);
    if (!allJobs.length) {
      for (const l of renderEmptyStateLines(
        'Chưa có tác vụ nào trong hàng đợi',
        'Hiện không có tác vụ trình duyệt hoặc desktop nào được lên lịch.',
        'Dùng Setup Wizard ([11]) hoặc LMS Discovery ([3]) để tạo cấu hình tác vụ.'
      )) console.log(l);
    } else {
      const tableLines = renderDataTableLines(
        [
          { header: 'Task ID', minWidth: 12, maxWidth: 24, priority: 1 },
          { header: 'Loại', minWidth: 8, maxWidth: 10, priority: 2 },
          { header: 'Trạng thái', minWidth: 12, maxWidth: 18, priority: 1 },
          { header: 'Tiến độ', align: 'right', minWidth: 8, maxWidth: 12, priority: 1 },
          { header: 'Nền tảng', minWidth: 14, maxWidth: 26, priority: 2 },
          { header: 'Model', minWidth: 10, maxWidth: 20, priority: 3 },
          { header: 'Ưu tiên', align: 'right', minWidth: 7, maxWidth: 9, priority: 3 }
        ],
        viewJobs.map(j => [
          j.id,
          j.type,
          pill(j.status),
          j.steps,
          j.website,
          j.model,
          `P${j.priority}`
        ]),
        { indent: 2, emptyMessage: `Không có tác vụ khớp bộ lọc "${filterStatus}".` }
      );
      for (const l of tableLines) console.log(l);
    }

    section('THAO TÁC QUẢN LÝ');
    choice('1', 'Xem Chi Tiết Tác Vụ & Checkpoint', 'Xem câu hỏi, thời gian thực thi & nguyên nhân lỗi');
    choice('2', 'Tiếp Tục Tác Vụ (Resume from Checkpoint)', 'Khôi phục và chạy tiếp tác vụ từ điểm dừng');
    choice('3', 'Thử Lại Tác Vụ (Retry Failed Task)', 'Đặt lại trạng thái PENDING để chạy lại');
    choice('4', 'Tạm Dừng Tác Vụ (Pause Task)', 'Chuyển sang trạng thái PAUSED');
    choice('5', 'Dọn Dẹp Checkpoint Đã Xong (Clear Completed)', 'Xóa các checkpoint của tác vụ đã hoàn thành');
    choice('F', `Lọc hiển thị theo trạng thái (hiện: ${filterStatus})`, 'Chỉ lọc hiển thị: ALL / PENDING / RUNNING / PAUSED / COMPLETED / FAILED');
    choice('S', `Sắp xếp hiển thị (hiện: ${sortMode})`, 'Chỉ đổi thứ tự bảng: original / priority / status');
    choice('0', 'Quay lại', 'Trở về Command Deck');

    const sel = (await promptInput('Lựa chọn (0–5, F, S)')).toUpperCase();
    if (sel === '0') break;

    if (sel === 'F') {
      const f = (await promptInput('Trạng thái lọc (ALL, PENDING, RUNNING, PAUSED, COMPLETED, FAILED)', 'ALL')).toUpperCase();
      filterStatus = f || 'ALL';
      continue;
    }
    if (sel === 'S') {
      const order: Array<'original' | 'priority' | 'status'> = ['original', 'priority', 'status'];
      sortMode = order[(order.indexOf(sortMode) + 1) % order.length];
      continue;
    }

    if (sel === '1') {
      const tId = await promptInput('Nhập Task ID muốn xem');
      const cp = await loadCheckpoint(tId);
      if (cp) {
        section(`CHI TIẾT CHECKPOINT · ${tId}`);
        entry('STATUS', cp.status, cp.status === 'COMPLETED' ? 'green' : cp.status === 'FAILED' ? 'red' : 'orange');
        entry('URL', cp.url, 'cyan');
        entry('QUESTIONS', `${cp.questionsFilled}/${cp.questionsFound}`, 'aqua');
        entry('MODEL USED', cp.modelUsed || 'default', 'purple');
        entry('CẬP NHẬT LẦN CUỐI', cp.lastUpdated, 'muted');
        if (cp.runtimeMs) entry('RUNTIME', `${Math.round(cp.runtimeMs / 1000)}s`, 'fg');
        if (cp.error) {
          renderErrorCard(
            `Lỗi tác vụ: ${cp.error}`,
            cp.cause || 'Không rõ nguyên nhân',
            'Sử dụng tùy chọn [3] Thử lại sau khi kiểm tra kết nối mạng hoặc model.'
          );
        }
      } else {
        warn(`Không tìm thấy checkpoint cho tác vụ "${tId}".`);
      }
      await promptInput('Nhấn Enter để tiếp tục...');
    } else if (sel === '2') {
      const tId = await promptInput('Nhập Task ID muốn tiếp tục (Resume)');
      const cp = await loadCheckpoint(tId);
      if (cp) {
        cp.status = 'PENDING';
        await saveCheckpoint(cp);
        toast('success', `Tác vụ "${tId}" đã được đưa trở lại trạng thái PENDING để tiếp tục.`);
      } else {
        warn('Không tìm thấy checkpoint');
      }
    } else if (sel === '3') {
      const tId = await promptInput('Nhập Task ID muốn thử lại (Retry)');
      const cp = await loadCheckpoint(tId);
      if (cp) {
        cp.status = 'PENDING';
        cp.error = undefined;
        cp.cause = undefined;
        await saveCheckpoint(cp);
        toast('success', `Đã reset trạng thái tác vụ "${tId}" về PENDING.`);
      } else {
        warn('Không tìm thấy tác vụ');
      }
    } else if (sel === '4') {
      const tId = await promptInput('Nhập Task ID muốn tạm dừng (Pause)');
      const cp = await loadCheckpoint(tId);
      if (cp) {
        cp.status = 'PAUSED';
        await saveCheckpoint(cp);
        toast('warn', `Tác vụ "${tId}" đã tạm dừng.`);
      }
    } else if (sel === '5') {
      for (const cp of checkpoints) {
        if (cp.status === 'COMPLETED') {
          await clearCheckpoint(cp.taskId);
        }
      }
      toast('success', 'Đã dọn dẹp các checkpoint đã hoàn thành.');
    }
  }
}

if (process.argv[1] && /(?:^|[\\/])task-queue-cli\.(?:ts|js)$/.test(process.argv[1])) {
  void runTaskQueueCli();
}
