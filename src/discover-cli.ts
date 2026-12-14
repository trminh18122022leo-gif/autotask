import { chromium } from 'playwright';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { resolve } from 'node:path';
import { loadConfig, originTrustFromConfig } from './config.js';
import { listAccounts, accountContext, loginForContext } from './accounts.js';
import { discoverActivities } from './discovery.js';
import { header, section, warn, success, renderBreadcrumb } from './ui/tokyo.js';
import { loadTheme } from './ui/themes.js';
import { renderDataTableLines } from './ui/components/primitives.js';

const ui = createInterface({ input: stdin, output: stdout });

export async function runDiscover() {
  await loadTheme();
  const config = await loadConfig(process.argv[2] || '.private/browser-task.json');
  const accounts = await listAccounts();
  const acct = config.accountId ? accounts[config.accountId] : null;
  const context = acct
    ? await accountContext(config.accountId!, acct)
    : await chromium.launchPersistentContext(resolve('.private/chromium-profile'), { headless: false });
  try {
    header('LMS & COURSE DISCOVERY');
    renderBreadcrumb(['Command Deck', 'Workspace', 'LMS Discovery']);
    if (acct) await loginForContext(context, config.accountId!, acct, q => ui.question(q));
    const urls = config.discoveryStartUrls?.length ? config.discoveryStartUrls : config.tasks.map(t => t.url);
    const found = await discoverActivities(
      context,
      urls,
      config.allowedHosts,
      config.maxDiscoveryPages || 25,
      config.deadlineOffset,
      originTrustFromConfig(config)
    );
    section(`Hoạt động đã quét (${found.activities.length})`);
    for (const l of renderDataTableLines(
      [
        { header: 'Loại', minWidth: 10, maxWidth: 14, priority: 1 },
        { header: 'Tiêu đề hoạt động', minWidth: 28, maxWidth: 66, priority: 1 }
      ],
      found.activities.map(a => [a.kind.toUpperCase(), a.title.slice(0, 66)]),
      { indent: 2, emptyMessage: 'Không tìm thấy hoạt động nào trong phạm vi allowlist.' }
    )) console.log(l);

    section(`Hạn nộp sắp tới (${found.deadlines.length})`);
    for (const l of renderDataTableLines(
      [
        { header: 'Hạn nộp (Due At)', minWidth: 18, maxWidth: 24, priority: 1 },
        { header: 'Hoạt động / Bài tập', minWidth: 26, maxWidth: 64, priority: 1 }
      ],
      found.deadlines.slice(0, 25).map(d => [d.dueAt, d.label.slice(0, 65)]),
      { indent: 2, emptyMessage: 'Không phát hiện deadline nào.' }
    )) console.log(l);

    for (const w of found.warnings) warn(w);
    success(`Đã phát hiện ${found.activities.length} hoạt động trên ${found.pagesVisited} trang.`);
  } finally {
    await context.close();
    ui.close();
  }
}

if (process.argv[1] && /discover-cli\.(?:ts|js)$/.test(process.argv[1])) {
  void runDiscover().catch(e => {
    console.error(e);
    process.exitCode = 1;
  });
}
