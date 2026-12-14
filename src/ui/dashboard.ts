import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { section, info, warn, pill } from './tokyo.js';
import {
  renderDataTableLines,
  renderEmptyStateLines
} from './components/primitives.js';
import type { TaskResult, Deadline } from '../types.js';

export interface StoredReport {
  createdAt: string;
  results: Omit<TaskResult, 'page'>[];
  deadlines: Deadline[];
}

export function deadlineSeverity(hours: number | null): 'overdue' | 'urgent' | 'soon' | 'future' | 'unknown' {
  if (hours === null || !Number.isFinite(hours)) return 'unknown';
  if (hours < 0) return 'overdue';
  if (hours <= 24) return 'urgent';
  if (hours <= 72) return 'soon';
  return 'future';
}

export async function recentReports(limit = 5): Promise<{ file: string; report: StoredReport }[]> {
  let names: string[] = [];
  try {
    names = (await readdir('reports'))
      .filter(x => /^report-.*\.json$/.test(x))
      .sort()
      .reverse()
      .slice(0, Math.max(0, Math.min(30, limit)));
  } catch {
    return [];
  }
  const out: { file: string; report: StoredReport }[] = [];
  for (const name of names) {
    try {
      const obj = JSON.parse(await readFile(join('reports', name), 'utf8'));
      if (!Array.isArray(obj.results) || !Array.isArray(obj.deadlines)) continue;
      out.push({ file: name, report: obj });
    } catch {}
  }
  return out;
}

export async function showReports(): Promise<void> {
  const reports = await recentReports(10);
  section('Lịch sử thực thi & Báo cáo');
  if (!reports.length) {
    for (const l of renderEmptyStateLines(
      'Chưa có báo cáo thực thi nào',
      'Hệ thống sẽ tự động lưu báo cáo JSON vào thư mục reports/ sau khi chạy Browser Agent hoặc LMS Discovery.',
      'Chạy Browser Agent hoặc Autonomous Agent để tạo phiên báo cáo đầu tiên.'
    )) console.log(l);
    return;
  }

  for (const { file, report } of reports) {
    const sessionTime = report.createdAt ? report.createdAt.replace('T', ' ').slice(0, 19) : file;
    section(`Phiên ${sessionTime} · ${file}`);
    const rows = report.results.slice(0, 12).map(r => [
      pill(r.status),
      r.id,
      `${r.questionsFilled}/${r.questionsFound}`,
      r.scoreObserved || '—'
    ]);
    const tableLines = renderDataTableLines(
      [
        { header: 'Trạng thái', minWidth: 14, maxWidth: 20, priority: 1 },
        { header: 'Task ID', minWidth: 14, maxWidth: 28, priority: 1 },
        { header: 'Câu hỏi', align: 'right', minWidth: 9, maxWidth: 12, priority: 1 },
        { header: 'Điểm quan sát', minWidth: 14, maxWidth: 24, priority: 2 }
      ],
      rows,
      { indent: 2, emptyMessage: 'Phiên không ghi nhận task.' }
    );
    for (const l of tableLines) console.log(l);

    if (report.results.length > 12) {
      warn(`Còn ${report.results.length - 12} tác vụ khác trong ${file}`);
    }
    const due = report.deadlines.filter(d => deadlineSeverity(d.remainingHours) === 'urgent').length;
    if (due) {
      warn(`Có ${due} deadline trong vòng 24 giờ tại thời điểm tạo báo cáo.`);
    }
    info(`Nguồn báo cáo: reports/${file}`);
  }
}

export async function dashboardAlerts(): Promise<{ urgent: number; overdue: number; lastReport?: string }> {
  const reports = await recentReports(1);
  if (!reports.length) return { urgent: 0, overdue: 0 };
  const deadlines = reports[0].report.deadlines;
  // Recompute from current clock; stored remainingHours may be stale.
  const unique = [...new Map(deadlines.map(d => [d.source + '|' + d.dueAt + '|' + d.label, d])).values()];
  const stats = unique.map(d => deadlineSeverity((Date.parse(d.dueAt) - Date.now()) / 3600000));
  return {
    urgent: stats.filter(x => x === 'urgent').length,
    overdue: stats.filter(x => x === 'overdue').length,
    lastReport: reports[0].report.createdAt
  };
}
