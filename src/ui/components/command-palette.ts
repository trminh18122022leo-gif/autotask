/** Presentation-only Command Palette (Ctrl+K / /) for navigating existing AutoTask actions.
 * Invokes only existing menu IDs; never introduces arbitrary command execution or hidden backend operations.
 */
import { createInterface, emitKeypressEvents } from 'node:readline';
import { activeTokens } from '../themes.js';
import { detectColorDepth, icons, styleBgFg, styleFg } from '../design-system/capabilities.js';
import { clipText, displayWidth, getViewport, padEndDisplay } from '../layout/responsive.js';

export interface PaletteAction {
  id: string;
  label: string;
  description?: string;
  group?: string;
  shortcut?: string;
}

export function filterPaletteActions(actions: PaletteAction[], query: string): PaletteAction[] {
  const q = query.trim().toLowerCase();
  if (!q) return actions;
  return actions.filter(a =>
    a.label.toLowerCase().includes(q) ||
    a.id.toLowerCase().includes(q) ||
    (a.description || '').toLowerCase().includes(q) ||
    (a.group || '').toLowerCase().includes(q)
  );
}

export async function openCommandPalette(
  actions: PaletteAction[],
  title = 'COMMAND PALETTE'
): Promise<string | null> {
  if (!actions.length) return null;

  // Non-TTY / non-raw-mode fallback
  if (!process.stdin.isTTY || !process.stdout.isTTY || !process.stdin.setRawMode) {
    const ui = createInterface({ input: process.stdin, output: process.stdout });
    try {
      const q = await new Promise<string>(resolve => ui.question(`  ${title} filter (Enter=cancel): `, resolve));
      if (!q.trim()) return null;
      const matches = filterPaletteActions(actions, q);
      return matches[0]?.id || null;
    } finally {
      ui.close();
    }
  }

  const originalRaw = process.stdin.isRaw || false;
  let query = '';
  let selected = 0;
  const maxVisible = 8;
  let lastRenderedLines = 0;

  const draw = () => {
    const tok = activeTokens();
    const ic = icons();
    const vp = getViewport();
    const w = Math.max(48, Math.min(84, vp.contentWidth));
    const innerW = w - 4;
    const matches = filterPaletteActions(actions, query);
    if (selected >= matches.length) selected = Math.max(0, matches.length - 1);

    const lines: string[] = [];
    const titleStr = ` ${styleFg(title, tok.textHigh, { bold: true })} `;
    const rightStr = ` ${styleFg('Esc đóng', tok.textMuted)} `;
    const topDashes = Math.max(1, w - 3 - displayWidth(titleStr) - displayWidth(rightStr));
    lines.push(
      styleFg(`${ic.tl}${ic.hRule}`, tok.borderFocused) +
      titleStr +
      styleFg(ic.hRule.repeat(topDashes), tok.borderFocused) +
      rightStr +
      styleFg(ic.tr, tok.borderFocused)
    );

    const searchPrompt = `${styleFg(ic.nav, tok.accentPrimary, { bold: true })} ${query ? styleFg(query, tok.textHigh) : styleFg('Gõ để tìm hành động hiện có...', tok.textMuted)}`;
    lines.push(
      styleFg(`${ic.vRule} `, tok.borderFocused) +
      padEndDisplay(clipText(searchPrompt, innerW), innerW) +
      styleFg(` ${ic.vRule}`, tok.borderFocused)
    );
    lines.push(styleFg(`${ic.tLeft}${ic.hRule.repeat(w - 2)}${ic.tRight}`, tok.borderSubtle));

    const start = Math.max(0, Math.min(selected - Math.floor(maxVisible / 2), Math.max(0, matches.length - maxVisible)));
    const slice = matches.slice(start, start + maxVisible);

    if (slice.length === 0) {
      const empty = styleFg('Không có hành động khớp từ khóa.', tok.textMuted);
      lines.push(
        styleFg(`${ic.vRule} `, tok.borderFocused) +
        padEndDisplay(empty, innerW) +
        styleFg(` ${ic.vRule}`, tok.borderFocused)
      );
    } else {
      slice.forEach((item, idx) => {
        const realIdx = start + idx;
        const isSel = realIdx === selected;
        const groupPrefix = item.group ? `[${item.group}] ` : '';
        const shortcutTag = item.shortcut ? ` [${item.shortcut}]` : ` [${item.id}]`;
        const textPlain = `${isSel ? ic.pointer : ' '} ${groupPrefix}${item.label}${item.description ? ` — ${item.description}` : ''}`;
        const clipped = clipText(textPlain, Math.max(12, innerW - displayWidth(shortcutTag) - 1));
        const padMid = Math.max(1, innerW - displayWidth(clipped) - displayWidth(shortcutTag));
        const rowRaw = clipped + ' '.repeat(padMid) + shortcutTag;
        const rowStyled = isSel
          ? (detectColorDepth() === 'none' ? rowRaw : styleBgFg(rowRaw, tok.selectionBg, tok.selectionFg, true))
          : styleFg(clipped, tok.textPrimary) + ' '.repeat(padMid) + styleFg(shortcutTag, tok.textMuted);
        lines.push(
          styleFg(`${ic.vRule} `, tok.borderFocused) +
          rowStyled +
          styleFg(` ${ic.vRule}`, tok.borderFocused)
        );
      });
    }

    lines.push(styleFg(`${ic.bl}${ic.hRule.repeat(w - 2)}${ic.br}`, tok.borderFocused));
    lines.push(styleFg(`  ↑/↓ chọn · Enter mở · Esc hủy (${matches.length}/${actions.length})`, tok.textMuted));

    if (lastRenderedLines > 0) {
      process.stdout.write(`\x1b[${lastRenderedLines}A`);
    }
    for (const l of lines) {
      process.stdout.write(`\x1b[2K${l}\n`);
    }
    // Clear any leftover lines if list shrank
    for (let extra = lines.length; extra < lastRenderedLines; extra++) {
      process.stdout.write('\x1b[2K\n');
    }
    if (lastRenderedLines > lines.length) {
      process.stdout.write(`\x1b[${lastRenderedLines - lines.length}A`);
    }
    lastRenderedLines = lines.length;
  };

  return new Promise<string | null>(resolve => {
    let ended = false;
    const finish = (val: string | null) => {
      if (ended) return;
      ended = true;
      process.stdin.removeListener('keypress', onKey);
      process.stdin.setRawMode(originalRaw);
      process.stdout.write('\x1b[?25h');
      process.stdin.pause();
      resolve(val);
    };

    const onKey = (str: string, key: { name?: string; ctrl?: boolean; meta?: boolean }) => {
      if (key.ctrl && key.name === 'c') { finish(null); return; }
      if (key.name === 'escape') { finish(null); return; }
      const matches = filterPaletteActions(actions, query);
      if (key.name === 'return' || key.name === 'enter') {
        finish(matches[selected]?.id ?? null);
        return;
      }
      if (key.name === 'up') {
        if (matches.length > 0) selected = (selected + matches.length - 1) % matches.length;
        draw();
        return;
      }
      if (key.name === 'down') {
        if (matches.length > 0) selected = (selected + 1) % matches.length;
        draw();
        return;
      }
      if (key.name === 'backspace') {
        query = query.slice(0, -1);
        selected = 0;
        draw();
        return;
      }
      if (!key.ctrl && !key.meta && str && str.length === 1 && str >= ' ') {
        query += str;
        selected = 0;
        draw();
      }
    };

    emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on('keypress', onKey);
    process.stdout.write('\x1b[?25l');
    draw();
  });
}
