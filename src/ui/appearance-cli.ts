/** Appearance Studio: 8 semantic themes (Obsidian Night default), live preview, density, font, cursor & WT exporter. */
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  ALL_THEMES,
  THEME_META,
  VALID_CURSORS,
  VALID_DENSITIES,
  DEFAULT_THEME,
  loadTheme,
  saveTheme,
  windowsTerminalProfile,
  type ThemeSettings
} from './themes.js';
import {
  header,
  entry,
  section,
  choice,
  success,
  info,
  warn,
  renderBreadcrumb,
  toast,
  renderThemeSwatches,
  preview
} from './tokyo.js';
import { renderCardLines, renderStatusIndicator } from './components/primitives.js';

async function ask(promptText: string, def = ''): Promise<string> {
  const cli = createInterface({ input: stdin, output: stdout });
  try {
    const hint = def ? ` [${def}]` : '';
    const ans = (await cli.question(`  ❯ ${promptText}${hint}  ›  `)).trim();
    return ans || def;
  } finally {
    cli.close();
  }
}

export async function runAppearanceStudio(): Promise<void> {
  while (true) {
    const current = await loadTheme();
    const curMeta = THEME_META[current.theme] || THEME_META['obsidian-night'];

    header('APPEARANCE STUDIO · DESIGN SYSTEM');
    renderBreadcrumb(['Command Deck', 'System', 'Appearance Studio']);

    const summaryCard = renderCardLines({
      title: 'ACTIVE APPEARANCE',
      rightTag: curMeta.shortTag,
      tone: 'accent',
      lines: [
        `Theme      : ${curMeta.displayName}  ${renderThemeSwatches(current.theme)}`,
        `Density    : ${(current.density || 'standard').toUpperCase()}   ·   Motion: ${current.animations !== false ? renderStatusIndicator('available', 'ON') : renderStatusIndicator('pending', 'REDUCED')}`,
        `Terminal   : ${current.font} (${current.fontSize}pt) · Opacity ${current.opacity}% · Cursor ${current.cursorShape || 'bar'}`
      ]
    });
    console.log('');
    for (const l of summaryCard) console.log(l);

    section('CÁC TÙY CHỌN CÀI ĐẶT');
    choice('1', 'Đổi Theme (8 theme chuẩn Semantic Tokens)', 'Obsidian Night, Tokyo Night, Cyberpunk, Aurora, Emerald, OLED, Light, High Contrast');
    choice('2', 'Xem Live Preview Hệ Thống Thiết Kế', 'Kiểm tra bảng màu, thanh quota, bảng dữ liệu & trạng thái');
    choice('3', 'Đổi Font Chữ (Windows Terminal)');
    choice('4', 'Đổi Kích Thước Font (8–24pt)');
    choice('5', 'Điều Chỉnh Opacity (40–100%)');
    choice('6', 'Đổi Kiểu Con Trỏ (bar, vintage, underscore, filledBox, emptyBox)');
    choice('7', `Bật/Tắt Hiệu Ứng Chuyển Động (Hiện tại: ${current.animations !== false ? 'BẬT' : 'TẮT — Reduced Motion'})`);
    choice('D', `Đổi Mật Độ Hiển Thị (Hiện tại: ${(current.density || 'standard').toUpperCase()})`, 'standard / compact / focus / detailed');
    choice('8', 'Cài Đặt Vào Windows Terminal (Tạo Profile Riêng & Backup)');
    choice('9', 'Reset Về Mặc Định Ban Đầu (Obsidian Night)');
    choice('H', 'Hướng Dẫn Cài Đặt Thủ Công');
    choice('0', 'Lưu & Thoát');

    const sel = (await ask('Chọn hành động (0–9, D, H)')).toUpperCase();
    if (sel === '0') {
      await saveTheme(current);
      toast('success', 'Đã lưu thiết lập ngoại hình.');
      break;
    }

    if (sel === '1') {
      section('CHỌN THEME (8 SEMANTIC THEMES)');
      ALL_THEMES.forEach((tName, idx) => {
        const meta = THEME_META[tName];
        const activeMark = tName === current.theme ? ' [ĐANG DÙNG]' : '';
        choice(String(idx + 1), `${meta.displayName}${activeMark}`, `${renderThemeSwatches(tName)}  ${meta.description}`);
      });
      const defIdx = String(Math.max(1, ALL_THEMES.indexOf(current.theme) + 1));
      const tSel = await ask(`Chọn 1–${ALL_THEMES.length}`, defIdx);
      const pickedIdx = parseInt(tSel, 10) - 1;
      if (!isNaN(pickedIdx) && pickedIdx >= 0 && pickedIdx < ALL_THEMES.length) {
        current.theme = ALL_THEMES[pickedIdx];
        await saveTheme(current);
        toast('success', `Đã chuyển sang ${THEME_META[current.theme].displayName}`);
      } else {
        warn('Lựa chọn theme không hợp lệ.');
      }
    } else if (sel === '2') {
      preview();
      await ask('Nhấn Enter để quay lại Appearance Studio...');
    } else if (sel === '3') {
      section('CHỌN FONT CHỮ');
      info('Gợi ý: JetBrains Mono, Cascadia Code, Cascadia Mono, Fira Code, Consolas');
      const font = await ask('Nhập tên font đã cài trên máy', current.font);
      if (font) {
        current.font = font;
        await saveTheme(current);
        toast('success', `Đã đổi font thành "${current.font}"`);
      }
    } else if (sel === '4') {
      const sizeInput = await ask('Nhập kích thước font (8–24)', String(current.fontSize));
      const size = parseInt(sizeInput, 10);
      if (!isNaN(size) && size >= 8 && size <= 24) {
        current.fontSize = size;
        await saveTheme(current);
        toast('success', `Đã đổi kích thước font thành ${current.fontSize}pt`);
      } else {
        warn('Kích thước phải từ 8 đến 24');
      }
    } else if (sel === '5') {
      const opInput = await ask('Nhập opacity (40–100%)', String(current.opacity));
      const op = parseInt(opInput, 10);
      if (!isNaN(op) && op >= 40 && op <= 100) {
        current.opacity = op;
        await saveTheme(current);
        toast('success', `Đã đổi opacity thành ${current.opacity}%`);
      } else {
        warn('Opacity phải từ 40 đến 100%');
      }
    } else if (sel === '6') {
      section('CHỌN KIỂU CON TRỎ (CURSOR SHAPE)');
      VALID_CURSORS.forEach((c, idx) => choice(String(idx + 1), c));
      const cSel = await ask('Chọn kiểu con trỏ (1–5)', '1');
      const cIdx = parseInt(cSel, 10) - 1;
      if (!isNaN(cIdx) && cIdx >= 0 && cIdx < VALID_CURSORS.length) {
        current.cursorShape = VALID_CURSORS[cIdx];
        await saveTheme(current);
        toast('success', `Đã chọn kiểu cursor: ${current.cursorShape}`);
      }
    } else if (sel === '7') {
      current.animations = current.animations === false;
      await saveTheme(current);
      toast('success', `Hiệu ứng chuyển động đã được ${current.animations ? 'BẬT' : 'TẮT (Reduced Motion)'}`);
    } else if (sel === 'D') {
      section('CHỌN MẬT ĐỘ HIỂN THỊ (DISPLAY MODE)');
      VALID_DENSITIES.forEach((d, idx) => choice(String(idx + 1), d.toUpperCase()));
      const dSel = await ask('Chọn chế độ (1–4)', '1');
      const dIdx = parseInt(dSel, 10) - 1;
      if (!isNaN(dIdx) && dIdx >= 0 && dIdx < VALID_DENSITIES.length) {
        current.density = VALID_DENSITIES[dIdx];
        await saveTheme(current);
        toast('success', `Đã chuyển mật độ hiển thị sang ${current.density.toUpperCase()}`);
      }
    } else if (sel === '8') {
      await exportAndInstallTerminalProfile(current);
    } else if (sel === '9') {
      const confirm = await ask('Bạn có chắc muốn reset tất cả về mặc định (Obsidian Night)? (y/n)', 'n');
      if (confirm.toLowerCase() === 'y') {
        await saveTheme({ ...DEFAULT_THEME });
        toast('success', 'Đã khôi phục thiết lập mặc định Obsidian Night.');
      }
    } else if (sel === 'H') {
      showManualInstructions(current);
      await ask('Nhấn Enter để quay lại...');
    }
  }
}

async function exportAndInstallTerminalProfile(t: ThemeSettings): Promise<void> {
  section('XUẤT CẤU HÌNH & CÀI ĐẶT WINDOWS TERMINAL');
  await mkdir('terminal', { recursive: true });

  const profile = windowsTerminalProfile(t);
  const schemeFile = join('terminal', 'windows-terminal-scheme.json');
  const settingsFile = join('terminal', 'windows-terminal-profile-settings.json');

  await writeFile(schemeFile, JSON.stringify(profile, null, 2) + '\n');
  await writeFile(
    settingsFile,
    JSON.stringify(
      {
        colorScheme: profile.name,
        font: { face: t.font, size: t.fontSize },
        opacity: t.opacity,
        useAcrylic: t.opacity < 100,
        cursorShape: t.cursorShape || 'bar'
      },
      null,
      2
    ) + '\n'
  );

  success(`Đã xuất snippet: ${schemeFile}`);
  success(`Đã xuất snippet: ${settingsFile}`);

  if (process.platform === 'win32') {
    info('Tạo profile riêng "AutoTask AI" trong Windows Terminal (có backup settings.json cũ; chỉ áp dụng khi bạn đồng ý).');
    const apply = await ask('Tiến hành cài đặt vào Windows Terminal? (y/N)', 'n');
    if (apply.toLowerCase() === 'y') {
      const pwsh = spawnSync('where', ['pwsh'], { stdio: 'ignore', windowsHide: true }).status === 0 ? 'pwsh' : 'powershell.exe';
      const run = spawnSync(
        pwsh,
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/apply-windows-terminal-theme.ps1', '-Apply'],
        { stdio: 'inherit', windowsHide: false }
      );
      if (run.error || run.status !== 0) {
        warn('Không thể cài đặt tự động (có thể do file settings.json chứa comment JSONC).');
        showManualInstructions(t);
      } else {
        toast('success', 'Đã cài đặt profile AutoTask AI vào Windows Terminal.');
      }
    }
  } else {
    info('Cài đặt Windows Terminal chỉ khả dụng trên hệ điều hành Windows.');
  }
}

function showManualInstructions(_t: ThemeSettings): void {
  section('HƯỚNG DẪN CÀI ĐẶT THỦ CÔNG WINDOWS TERMINAL');
  info('1. Mở Windows Terminal, nhấn Ctrl + , (Settings).');
  info('2. Nhấn "Open JSON file" ở góc dưới bên trái.');
  info('3. Trong mảng "schemes": [], sao chép nội dung từ file:');
  entry('FILE SCHEME', 'terminal/windows-terminal-scheme.json', 'aqua');
  info('4. Trong "profiles" -> "list": [], thêm profile AutoTask AI từ file:');
  entry('FILE PROFILE', 'terminal/windows-terminal-profile-settings.json', 'aqua');
  info('5. Lưu settings.json và chọn profile "AutoTask AI" trong danh sách tab.');
}

if (process.argv[1] && /(?:^|[\\/])appearance-cli\.(?:ts|js)$/.test(process.argv[1])) {
  void runAppearanceStudio();
}
