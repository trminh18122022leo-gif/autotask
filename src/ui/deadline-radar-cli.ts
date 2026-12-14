/** Interactive Deadline Radar Terminal Console — Obsidian Night UI.
 * Displays strictly truthful urgency statuses derived from existing stored reports.
 */
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import {
  header,
  section,
  renderBreadcrumb
} from './tokyo.js';
import { loadTheme } from './themes.js';
import {
  renderCardLines,
  renderDataTableLines,
  renderEmptyStateLines,
  renderStatusIndicator
} from './components/primitives.js';
import { recentReports, deadlineSeverity } from './dashboard.js';
import type { Deadline } from '../types.js';

export async function runDeadlineRadarCli(): Promise<void> {
  await loadTheme();
  header('DEADLINE RADAR · HẠN NỘP THỰC TẾ');
  renderBreadcrumb(['Command Deck', 'Organization', 'Deadline Radar']);

  const reports = await recentReports(10);
  const rawDeadlines: Deadline[] = [];
  for (const r of reports) {
    rawDeadlines.push(...(r.report.deadlines || []));
  }

  const dedupMap = new Map<string, Deadline>();
  for (const d of rawDeadlines) {
    const key = `${d.source}|${d.dueAt}|${d.label}`;
    if (!dedupMap.has(key)) {
      dedupMap.set(key, d);
    }
  }
  const allDeadlines = Array.from(dedupMap.values());

  const now = Date.now();
  const processed = allDeadlines.map(d => {
    const target = Date.parse(d.dueAt);
    const diffHours = isNaN(target) ? null : (target - now) / 3600000;
    const severity = deadlineSeverity(diffHours);
    return {
      ...d,
      remainingHours: diffHours,
      severity
    };
  });

  const severityOrder = { overdue: 0, urgent: 1, soon: 2, future: 3, unknown: 4 };
  processed.sort((a, b) => {
    const diff = (severityOrder[a.severity] ?? 5) - (severityOrder[b.severity] ?? 5);
    if (diff !== 0) return diff;
    return (a.remainingHours ?? 99999) - (b.remainingHours ?? 99999);
  });

  const overdueCount = processed.filter(d => d.severity === 'overdue').length;
  const urgentCount = processed.filter(d => d.severity === 'urgent').length;
  const soonCount = processed.filter(d => d.severity === 'soon').length;
  const unknownCount = processed.filter(d => d.severity === 'unknown').length;

  const summaryCard = renderCardLines({
    title: 'DEADLINE SUMMARY',
    rightTag: `${processed.length} ITEMS`,
    tone: overdueCount > 0 ? 'error' : urgentCount > 0 ? 'warning' : 'default',
    lines: [
      `${renderStatusIndicator(overdueCount > 0 ? 'error' : 'success', `Quá hạn: ${overdueCount}`)}   ` +
      `${renderStatusIndicator(urgentCount > 0 ? 'warning' : 'success', `≤ 24h: ${urgentCount}`)}   ` +
      `${renderStatusIndicator('info', `≤ 72h: ${soonCount}`)}   ` +
      `${renderStatusIndicator('unknown', `Không rõ: ${unknownCount}`)}`
    ]
  });
  console.log('');
  for (const l of summaryCard) console.log(l);

  section('CHI TIẾT DANH SÁCH DEADLINE');
  if (!processed.length) {
    for (const l of renderEmptyStateLines(
      'Chưa có dữ liệu deadline nào được lưu',
      'Deadline Radar hiển thị hạn nộp trích xuất từ các báo cáo trong thư mục reports/.',
      'Chạy LMS Discovery ([3]) hoặc Browser Agent ([1]) để quét hạn nộp từ các môn học.'
    )) console.log(l);
  } else {
    const tableLines = renderDataTableLines(
      [
        { header: 'Mức độ', minWidth: 12, maxWidth: 16, priority: 1 },
        { header: 'Hoạt động / Bài tập', minWidth: 20, maxWidth: 38, priority: 1 },
        { header: 'Thời hạn (Due At)', minWidth: 16, maxWidth: 22, priority: 2 },
        { header: 'Còn lại', align: 'right', minWidth: 12, maxWidth: 18, priority: 1 },
        { header: 'Nguồn', minWidth: 12, maxWidth: 24, priority: 3 }
      ],
      processed.map(d => {
        const sevLabel =
          d.severity === 'overdue'
            ? renderStatusIndicator('error', 'QUÁ HẠN')
            : d.severity === 'urgent'
            ? renderStatusIndicator('warning', 'KHẨN CẤP')
            : d.severity === 'soon'
            ? renderStatusIndicator('info', 'SẮP TỚI')
            : d.severity === 'future'
            ? renderStatusIndicator('available', 'TƯƠNG LAI')
            : renderStatusIndicator('unknown', 'KHÔNG RÕ');
        const rem =
          d.remainingHours === null
            ? 'Không rõ'
            : d.remainingHours < 0
            ? `Quá ${Math.abs(Math.round(d.remainingHours))}h`
            : `${Math.round(d.remainingHours)}h (${Math.round((d.remainingHours / 24) * 10) / 10}d)`;
        return [sevLabel, d.label, d.dueAt, rem, d.source];
      }),
      { indent: 2 }
    );
    for (const l of tableLines) console.log(l);
  }

  const cli = createInterface({ input: stdin, output: stdout });
  try {
    await cli.question('\n  Nhấn Enter để quay về Command Deck... ');
  } finally {
    cli.close();
  }
}

if (process.argv[1] && /(?:^|[\\/])deadline-radar-cli\.(?:ts|js)$/.test(process.argv[1])) {
  void runDeadlineRadarCli();
}
