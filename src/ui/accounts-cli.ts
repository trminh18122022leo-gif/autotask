/** Interactive Account Vault console — Obsidian Night UI.
 * Preserves Windows Credential Manager storage, hidden password input, and session cookie isolation.
 */
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  header,
  section,
  choice,
  warn,
  renderBreadcrumb,
  toast
} from './tokyo.js';
import { loadTheme, activeTokens } from './themes.js';
import {
  renderCardLines,
  renderDataTableLines,
  renderEmptyStateLines,
  renderStatusIndicator
} from './components/primitives.js';
import { styleFg } from './design-system/capabilities.js';
import { listAccounts, forgetSession } from '../accounts.js';

const python = process.env.AUTOTASK_PYTHON || 'python';

export async function runAccountsConsole(): Promise<void> {
  await loadTheme();
  while (true) {
    header('ACCOUNT VAULT · CREDENTIALS & SESSIONS');
    renderBreadcrumb(['Command Deck', 'System', 'Account Vault']);

    const accounts = await listAccounts();
    const accountIds = Object.keys(accounts);
    const savedSessionCount = accountIds.filter(id => existsSync(resolve('.private', 'sessions', id))).length;
    const tok = activeTokens();

    const vaultCard = renderCardLines({
      title: 'OS CREDENTIAL VAULT SUMMARY',
      rightTag: `${accountIds.length} ACCOUNTS`,
      tone: 'accent',
      lines: [
        `${renderStatusIndicator('available', `${accountIds.length} tài khoản lưu trong Windows Credential Manager`)}  ·  ${styleFg(`${savedSessionCount} phiên cookies`, tok.textSecondary)}`,
        styleFg('Mật khẩu được mã hóa bởi OS Keyring; không ghi plaintext ra JSON hoặc terminal.', tok.textMuted)
      ]
    });
    console.log('');
    for (const l of vaultCard) console.log(l);

    section('DANH SÁCH TÀI KHOẢN ĐÃ LƯU');
    if (!accountIds.length) {
      for (const l of renderEmptyStateLines(
        'Chưa có tài khoản nào trong Account Vault',
        'Thêm tài khoản LMS để đăng nhập an toàn mà không cần nhập mật khẩu vào tệp cấu hình.',
        'Chọn [1] Thêm Tài Khoản Mới để lưu vào Windows Credential Manager.'
      )) console.log(l);
    } else {
      const tableLines = renderDataTableLines(
        [
          { header: 'Account ID', minWidth: 12, maxWidth: 22, priority: 1 },
          { header: 'Login Host', minWidth: 16, maxWidth: 28, priority: 1 },
          { header: 'Trusted SSO Hosts', minWidth: 16, maxWidth: 34, priority: 2 },
          { header: 'Session', minWidth: 10, maxWidth: 16, priority: 1 }
        ],
        accountIds.map(id => {
          const acc = accounts[id];
          const sDir = resolve('.private', 'sessions', id);
          const hasSession = existsSync(sDir)
            ? renderStatusIndicator('available', 'SAVED')
            : renderStatusIndicator('pending', 'NONE');
          const trusted = (acc.trustedLoginHosts || []).join(', ') || 'None';
          return [id, acc.loginHost, trusted, hasSession];
        }),
        { indent: 2 }
      );
      for (const l of tableLines) console.log(l);
    }

    section('THAO TÁC');
    choice('1', 'Thêm Tài Khoản Mới (Add Account)', 'Nhập URL, username và mật khẩu ẩn lưu vào OS Keyring');
    choice('2', 'Xóa Tài Khoản (Remove Account)', 'Gỡ tài khoản và mật khẩu khỏi Windows Credential Manager');
    choice('3', 'Xóa Phiên Đăng Nhập / Cookies (Forget Session)', 'Xóa cache cookies của một tài khoản');
    choice('0', 'Quay lại', 'Trở về Command Deck');

    const cli = createInterface({ input: stdin, output: stdout });
    const sel = (await cli.question('  ❯ Chọn (0–3)  ›  ')).trim();
    cli.close();

    if (sel === '0') break;

    if (sel === '1') {
      spawnSync(python, ['desktop/accounts_cli.py'], { stdio: 'inherit' });
    } else if (sel === '2') {
      spawnSync(python, ['desktop/accounts_cli.py'], { stdio: 'inherit' });
    } else if (sel === '3') {
      const pCli = createInterface({ input: stdin, output: stdout });
      const target = (await pCli.question(`  ❯ Nhập Account ID muốn xóa session (${accountIds.join(', ')}): `)).trim();
      pCli.close();
      if (accounts[target]) {
        await forgetSession(target);
        toast('success', `Đã xóa session cookies của tài khoản ${target}.`);
      } else {
        warn('Tài khoản không tồn tại');
      }
    }
  }
}

if (process.argv[1] && /(?:^|[\\/])accounts-cli\.(?:ts|js)$/.test(process.argv[1])) {
  void runAccountsConsole();
}
