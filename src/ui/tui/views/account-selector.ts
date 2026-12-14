/** Compact In-Place Account & Saved-URL Selection View (Section 8).
 * Replaces sequential numbered CLI prompts while preserving 100% of account/URL selection semantics.
 */
import { activeTokens } from '../../themes.js';
import { icons } from '../../design-system/capabilities.js';
import { clipText, padEndDisplay } from '../../layout/responsive.js';
import { span, surfaceSlice } from '../screen.js';
import type { TuiState } from '../types.js';

export function buildSavedUrlEntriesForAccount(
  state: TuiState,
  chosenAccountId: string
): Array<{ url: string; owners: string[] }> {
  const accounts = state.data.accounts;
  const chosenAcc = accounts[chosenAccountId];
  const entries: Array<{ url: string; owners: string[] }> = [];

  const pushUrl = (rawUrl: string | undefined, ownerId: string) => {
    const url = (rawUrl || '').trim();
    if (!url) return;
    const found = entries.find(e => e.url === url);
    if (found) {
      if (!found.owners.includes(ownerId)) found.owners.push(ownerId);
    } else {
      entries.push({ url, owners: [ownerId] });
    }
  };

  pushUrl(chosenAcc?.loginUrl || 'https://lms.hust.edu.vn', chosenAccountId);
  for (const id of Object.keys(accounts)) {
    pushUrl(accounts[id]?.loginUrl || 'https://lms.hust.edu.vn', id);
  }
  return entries;
}

export function renderAccountSelectorWorkspace(state: TuiState, width: number, bgHex: string): string[] {
  const tok = activeTokens();
  const ic = icons();
  const sel = state.accountSelector;
  const accounts = state.data.accounts;
  const defaultId = state.data.defaultAccountId;
  const lines: string[] = [];

  if (sel.step === 'account') {
    lines.push(`  ${span('Select account', tok.textPrimary, { bold: true, restoreBgHex: bgHex })}   ${span('Step 1 of 2 · Account -> Target website', tok.textMuted, { restoreBgHex: bgHex })}`);
    lines.push(`  ${span('Credentials stay encrypted in Windows Credential Manager.', tok.textMuted, { restoreBgHex: bgHex })}`);
    lines.push(`  ${span(ic.hRule.repeat(Math.max(12, width - 4)), tok.borderSubtle, { restoreBgHex: bgHex })}`);
    lines.push('');

    if (sel.accountIds.length === 0) {
      lines.push(`  ${span(`${ic.pending} No saved accounts yet.`, tok.textSecondary, { restoreBgHex: bgHex })}`);
      lines.push('');
    } else {
      const idW = Math.min(20, Math.max(12, Math.floor(width * 0.24)));
      const urlW = Math.max(22, width - idW - 22);
      lines.push(`    ${span('#  ', tok.textMuted, { restoreBgHex: bgHex })} ${span(padEndDisplay('Account', idW), tok.textMuted, { bold: true, restoreBgHex: bgHex })} ${span(padEndDisplay('Saved LMS URL', urlW), tok.textMuted, { bold: true, restoreBgHex: bgHex })} ${span('Status', tok.textMuted, { bold: true, restoreBgHex: bgHex })}`);

      sel.accountIds.forEach((id, idx) => {
        const acc = accounts[id];
        const isSel = idx === sel.selectedAccountIdx;
        const rowBg = isSel ? tok.selectionBg : bgHex;
        const marker = isSel ? span('▎', tok.accentPrimary, { bold: true, restoreBgHex: rowBg }) : ' ';
        const num = span(`[${idx + 1}]`, isSel ? tok.accentPrimary : tok.textMuted, { bold: isSel, restoreBgHex: rowBg });
        const badgeTxt = id === state.activeAccountId
          ? span(`${ic.active} active`, tok.statusSuccess, { restoreBgHex: rowBg })
          : id === defaultId
            ? span('default', tok.accentSecondary, { restoreBgHex: rowBg })
            : '';

        const rowStr =
          `  ${marker} ${num} ` +
          `${span(padEndDisplay(clipText(id, idW), idW), isSel ? tok.selectionFg : tok.textPrimary, { bold: isSel, restoreBgHex: rowBg })} ` +
          `${span(padEndDisplay(clipText(acc?.loginUrl || 'https://lms.hust.edu.vn', urlW), urlW), isSel ? tok.textPrimary : tok.textSecondary, { restoreBgHex: rowBg })} ` +
          badgeTxt;
        lines.push(surfaceSlice(rowStr, width, rowBg));
      });
      lines.push('');
    }

    lines.push(`  ${span(ic.hRule.repeat(Math.max(12, width - 4)), tok.borderSubtle, { restoreBgHex: bgHex })}`);
    lines.push(`  ${span('[Enter]', tok.accentPrimary, { bold: true, restoreBgHex: bgHex })} ${span('Continue', tok.textPrimary, { restoreBgHex: bgHex })} · ${span('[1–9]', tok.accentSecondary, { restoreBgHex: bgHex })} ${span('Pick', tok.textMuted, { restoreBgHex: bgHex })} · ${span('[n]', tok.accentSecondary, { restoreBgHex: bgHex })} ${span('Add', tok.textMuted, { restoreBgHex: bgHex })} · ${span('[g]', tok.accentSecondary, { restoreBgHex: bgHex })} ${span('Guest', tok.textMuted, { restoreBgHex: bgHex })} · ${span('[Esc]', tok.textMuted, { restoreBgHex: bgHex })} ${span('Cancel', tok.textMuted, { restoreBgHex: bgHex })}`);
    return lines;
  }

  // Step 2: Saved URL Selection for the chosen account
  const chosenId = sel.chosenAccountId || sel.accountIds[0] || '';
  lines.push(`  ${span(`Select target website for ${chosenId}`, tok.textPrimary, { bold: true, restoreBgHex: bgHex })}   ${span('Step 2 of 2', tok.textMuted, { restoreBgHex: bgHex })}`);
  lines.push(`  ${span('Account-to-URL bindings remain preserved in Account Vault.', tok.textMuted, { restoreBgHex: bgHex })}`);
  lines.push(`  ${span(ic.hRule.repeat(Math.max(12, width - 4)), tok.borderSubtle, { restoreBgHex: bgHex })}`);
  lines.push('');

  const urlW = Math.max(22, Math.min(38, width - 34));
  const ownerW = Math.max(12, width - urlW - 22);
  lines.push(`    ${span('#  ', tok.textMuted, { restoreBgHex: bgHex })} ${span(padEndDisplay('Saved URL', urlW), tok.textMuted, { bold: true, restoreBgHex: bgHex })} ${span(padEndDisplay('Linked account', ownerW), tok.textMuted, { bold: true, restoreBgHex: bgHex })} ${span('Role', tok.textMuted, { bold: true, restoreBgHex: bgHex })}`);

  sel.urlEntries.forEach((entry, idx) => {
    const isSel = idx === sel.selectedUrlIdx;
    const rowBg = isSel ? tok.selectionBg : bgHex;
    const marker = isSel ? span('▎', tok.accentPrimary, { bold: true, restoreBgHex: rowBg }) : ' ';
    const num = span(`[${idx + 1}]`, isSel ? tok.accentPrimary : tok.textMuted, { bold: isSel, restoreBgHex: rowBg });
    const roleTag = idx === 0 ? span('default', tok.statusSuccess, { restoreBgHex: rowBg }) : '';
    const rowStr =
      `  ${marker} ${num} ` +
      `${span(padEndDisplay(clipText(entry.url, urlW), urlW), isSel ? tok.selectionFg : tok.textPrimary, { bold: isSel, restoreBgHex: rowBg })} ` +
      `${span(padEndDisplay(clipText(entry.owners.join(', '), ownerW), ownerW), tok.textMuted, { restoreBgHex: rowBg })} ` +
      roleTag;
    lines.push(surfaceSlice(rowStr, width, rowBg));
  });

  lines.push('');
  lines.push(`  ${span(ic.hRule.repeat(Math.max(12, width - 4)), tok.borderSubtle, { restoreBgHex: bgHex })}`);
  lines.push(`  ${span('[Enter]', tok.accentPrimary, { bold: true, restoreBgHex: bgHex })} ${span('Confirm session', tok.textPrimary, { restoreBgHex: bgHex })} · ${span('[1–9]', tok.accentSecondary, { restoreBgHex: bgHex })} ${span('Pick', tok.textMuted, { restoreBgHex: bgHex })} · ${span('[b/Esc]', tok.textMuted, { restoreBgHex: bgHex })} ${span('Back', tok.textMuted, { restoreBgHex: bgHex })}`);
  return lines;
}
