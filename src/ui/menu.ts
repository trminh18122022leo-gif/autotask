/** Keyboard-first grouped terminal menu with Command Palette (Ctrl+K), F1 help, Home/End/PgUp/PgDn & resize handling. */
import { createInterface, emitKeypressEvents } from 'node:readline';
import { activeTokens } from './themes.js';
import { detectColorDepth, icons, styleBgFg, styleFg } from './design-system/capabilities.js';
import { clipText, displayWidth, getViewport, padEndDisplay } from './layout/responsive.js';
import { openCommandPalette } from './components/command-palette.js';
import { renderKeyboardHintsLine } from './components/primitives.js';

export interface MenuItem {
  id: string;
  label: string;
  description?: string;
  group?: string;
  shortcut?: string;
}

export interface SelectMenuOptions {
  enablePalette?: boolean;
  enableHelpKey?: boolean;
  initialId?: string;
  footerHints?: Array<[string, string]>;
}

export function nextSelection(current: number, key: string, size: number): number {
  if (size < 1) return -1;
  if (key === 'up' || key === 'k' || key === 'left') return (current + size - 1) % size;
  if (key === 'down' || key === 'j' || key === 'right' || key === 'tab') return (current + 1) % size;
  if (key === 'home') return 0;
  if (key === 'end') return size - 1;
  if (key === 'pageup') return Math.max(0, current - 5);
  if (key === 'pagedown') return Math.min(size - 1, current + 5);
  const n = Number(key);
  if (Number.isInteger(n) && n >= 0 && n < size) return n;
  return current;
}

export async function selectMenu(
  title: string,
  items: MenuItem[],
  options: SelectMenuOptions = {}
): Promise<string> {
  if (!items.length) throw new Error('Menu is empty');

  const tok = activeTokens();
  const ic = icons();

  // Non-TTY / piped fallback: preserve full script & automation compatibility
  if (!process.stdin.isTTY || !process.stdout.isTTY || !process.stdin.setRawMode) {
    const ui = createInterface({ input: process.stdin, output: process.stdout });
    try {
      console.log('\n' + styleFg(title, tok.textHigh, { bold: true }));
      let lastGroup = '';
      items.forEach(item => {
        if (item.group && item.group !== lastGroup) {
          lastGroup = item.group;
          console.log(styleFg(`  ${lastGroup}`, tok.accentPrimary, { bold: true }));
        }
        console.log(
          styleFg(`  [${item.id}] `, tok.accentPrimary) +
          styleFg(item.label, tok.textHigh) +
          (item.description ? styleFg(`  · ${item.description}`, tok.textMuted) : '')
        );
      });
      const answer = await new Promise<string>(resolve => ui.question(`  ${ic.nav} Choose ${ic.nav} `, resolve));
      const trimmed = answer.trim();
      return items.find(x => x.id.toLowerCase() === trimmed.toLowerCase())?.id || '';
    } finally {
      ui.close();
    }
  }

  const originalRaw = process.stdin.isRaw || false;
  let selected = options.initialId
    ? Math.max(0, items.findIndex(x => x.id === options.initialId))
    : 0;
  let digitBuffer = '';
  let digitTimer: ReturnType<typeof setTimeout> | null = null;
  let lastLineCount = 0;

  const buildLines = (): string[] => {
    const curTok = activeTokens();
    const curIc = icons();
    const vp = getViewport();
    const w = vp.contentWidth;
    const isCompact = vp.breakpoint === 'compact';

    const lines: string[] = [];
    const headerLeft = styleFg(title, curTok.textHigh, { bold: true });
    const headerCounter = styleFg(`${selected + 1}/${items.length}`, curTok.textMuted);
    const padHead = Math.max(2, w - displayWidth(headerLeft) - displayWidth(headerCounter) - 2);
    lines.push(`  ${headerLeft}${' '.repeat(padHead)}${headerCounter}`);

    let lastGroup = '';
    items.forEach((item, i) => {
      if (item.group && item.group !== lastGroup) {
        lastGroup = item.group;
        lines.push(`  ${styleFg(lastGroup.toUpperCase(), curTok.textMuted, { bold: true })}`);
      }

      const idTag = `[${item.id.padStart(2)}]`;
      const descText = !isCompact && item.description ? `  ${item.description}` : '';
      const labelWidth = Math.min(26, Math.max(16, Math.floor(w * 0.28)));

      if (i === selected) {
        const plainPrefix = ` ${curIc.pointer} ${idTag} ${padEndDisplay(clipText(item.label, labelWidth), labelWidth)}`;
        const maxDesc = Math.max(0, w - 4 - displayWidth(plainPrefix));
        const fullPlain = padEndDisplay(
          plainPrefix + (descText && maxDesc > 4 ? clipText(descText, maxDesc) : ''),
          Math.max(20, w - 2)
        );
        const styled = detectColorDepth() === 'none'
          ? fullPlain
          : styleBgFg(fullPlain, curTok.selectionBg, curTok.selectionFg, true);
        lines.push(`  ${styled}`);
      } else {
        const paddedLabel = padEndDisplay(clipText(item.label, labelWidth), labelWidth);
        const maxDesc = Math.max(0, w - 10 - labelWidth);
        const clippedDesc = descText && maxDesc > 4 ? clipText(descText, maxDesc) : '';
        lines.push(
          `    ${styleFg(idTag, curTok.accentPrimary)} ` +
          `${styleFg(paddedLabel, curTok.textPrimary)}` +
          (clippedDesc ? styleFg(clippedDesc, curTok.textMuted) : '')
        );
      }
    });

    const hints: Array<[string, string]> = options.footerHints || [
      ['↑↓/jk', 'Di chuyển'],
      ['Enter', 'Mở'],
      ...(options.enablePalette !== false ? [['Ctrl+K', 'Tìm nhanh'] as [string, string]] : []),
      ...(options.enableHelpKey ? [['F1', 'Trợ giúp'] as [string, string]] : []),
      ['Esc', 'Thoát']
    ];
    lines.push(`  ${renderKeyboardHintsLine(hints, w - 2)}`);
    return lines;
  };

  const draw = (first: boolean) => {
    const lines = buildLines();
    if (!first && lastLineCount > 0) {
      process.stdout.write(`\x1b[${lastLineCount}A`);
    }
    for (const line of lines) {
      process.stdout.write(`\x1b[2K${line}\n`);
    }
    if (!first && lastLineCount > lines.length) {
      for (let i = lines.length; i < lastLineCount; i++) {
        process.stdout.write('\x1b[2K\n');
      }
      process.stdout.write(`\x1b[${lastLineCount - lines.length}A`);
    }
    lastLineCount = lines.length;
  };

  return new Promise<string>(resolve => {
    let ended = false;
    let pausedForPalette = false;

    const cleanupListeners = () => {
      if (digitTimer) { clearTimeout(digitTimer); digitTimer = null; }
      process.stdin.removeListener('keypress', onKey);
      process.stdout.removeListener('resize', onResize);
    };

    const end = (value: string) => {
      if (ended) return;
      ended = true;
      cleanupListeners();
      process.stdin.setRawMode(originalRaw);
      process.stdout.write('\x1b[?25h\n');
      process.stdin.pause();
      resolve(value);
    };

    const onResize = () => {
      if (!ended && !pausedForPalette) draw(false);
    };

    const onKey = async (s: string, key: { name?: string; ctrl?: boolean; shift?: boolean }) => {
      if (pausedForPalette || ended) return;
      if (key.ctrl && key.name === 'c') { end('0'); return; }
      if (key.name === 'escape') { end('0'); return; }
      if (key.name === 'return' || key.name === 'enter') { end(items[selected].id); return; }

      if (options.enableHelpKey && (key.name === 'f1' || s === '?')) {
        end('__help__');
        return;
      }

      if (options.enablePalette !== false && ((key.ctrl && key.name === 'k') || s === '/')) {
        pausedForPalette = true;
        cleanupListeners();
        process.stdin.setRawMode(originalRaw);
        process.stdout.write('\x1b[?25h\n');
        const picked = await openCommandPalette(
          items.map(it => ({
            id: it.id,
            label: it.label,
            description: it.description,
            group: it.group,
            shortcut: it.shortcut || it.id
          }))
        );
        if (picked !== null) {
          ended = true;
          resolve(picked);
          return;
        }
        // Resume menu cleanly
        pausedForPalette = false;
        lastLineCount = 0;
        emitKeypressEvents(process.stdin);
        process.stdin.setRawMode(true);
        process.stdin.resume();
        process.stdin.on('keypress', onKey);
        process.stdout.on('resize', onResize);
        process.stdout.write('\x1b[?25l');
        draw(true);
        return;
      }

      if (key.name === 'tab' && key.shift) {
        selected = nextSelection(selected, 'up', items.length);
        draw(false);
        return;
      }

      // Multi-digit numeric shortcut support (e.g. "10", "11", "12", "13")
      if (s && /^[0-9]$/.test(s)) {
        digitBuffer += s;
        if (digitTimer) clearTimeout(digitTimer);
        const exact = items.findIndex(it => it.id === digitBuffer);
        if (exact >= 0) {
          selected = exact;
          draw(false);
        } else {
          const single = items.findIndex(it => it.id === s);
          if (single >= 0) {
            selected = single;
            draw(false);
          }
          digitBuffer = s;
        }
        digitTimer = setTimeout(() => { digitBuffer = ''; }, 650);
        return;
      }

      const updated = nextSelection(selected, key.name || '', items.length);
      if (updated !== selected) {
        selected = updated;
        draw(false);
      }
    };

    emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on('keypress', onKey);
    process.stdout.on('resize', onResize);
    process.stdout.write('\x1b[?25l');
    draw(true);
  });
}
