# AutoTask AI — Phase 0 UI Baseline Report

- **Captured At:** 2026-12-14 (local)
- **Git Status Before Overhaul:** Clean working tree (`main`, zero uncommitted changes).
- **Package Version:** `autotask-ai-workstation@1.1.7-rc.2`
- **Dependencies:** `playwright ^1.56.0`; devDependencies: `@types/node ^22.0.0`, `tsx ^4.20.0`, `typescript ^5.9.0`. Zero additional UI frameworks installed.

---

## 1. Baseline Test Results

| Check | Command | Status | Observed Result | Duration |
|---|---|---|---|---|
| Typecheck | `npm run typecheck` | **PASS** | `tsc --noEmit` exit `0` | `4800ms` |
| Python Unit Tests | `python -m unittest discover -s tests -p "*test.py"` | **PASS** | `14/14 OK` | `2429ms` (shell: `2930ms`) |
| UI, Theme, Model Center, Workflow & Quota Tests | `npx tsx --test --test-concurrency=2 tests/tokyo.test.ts tests/model-center-and-first-run.test.ts tests/v09-ux-and-workflow.test.ts tests/playbooks-and-quota.test.ts` | **PASS** | `31/31 pass, 0 fail, 0 skipped` | `2331ms` |

---

## 2. Baseline Performance Measurements

| Metric | Measured Baseline |
|---|---|
| `npx tsx src/ui/preview.ts` cold startup + execution | `1525ms` |
| In-process `preview()` render time (`NO_COLOR=1`) | `17.96ms` |
| Node RSS memory after `preview()` | `57.56 MB` (`+4840 KB` delta) |

---

## 3. Baseline Terminal Render Captures (Actual `NO_COLOR=1` Output)

### 3.1 TypeScript Preview (`npx tsx src/ui/preview.ts`)
```text
╭━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╮
┃ ✦  A U T O T A S K   A I  ✦                                        [TOKYO NIGHT // OS] ┃
┃ TOKYO NIGHT  //  UI & THEME SHOWCASE                                        ⏱ 14:51:38 ┃
╰━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╯
    ⋆｡˚  local-first autonomous agent  ─  夜空 // KEY-POOL ENGINE   [#1a1b26|#bb9af7|#7dcfff|#73daca]
  ◈ COMMAND DECK › APPEARANCE STUDIO › LIVE PREVIEW
╭─ ◈ KEY-POOL & QUOTA HUD ────────────────────────────────────────────────── TOKYO-NIGHT ╮
│ Mức tải RPD  : ███░░░░░░░░░░░░░ 18%  [3 KEYS ACTIVE]                                   │
│ Latency EMA  : █▄▆▂▃▁▂  172ms avg                                                      │
╰────────────────────────────────────────────────────────────────────────────────────────╯
```

### 3.2 Python Terminal Preview (`python desktop/terminal.py`)
```text
╭────────────────────────────────────────────────────────────────────────────────────╮
│ ✦  A U T O T A S K   A I  ✦                                                        │
│ TOKYO NIGHT  /  MODEL VAULT                                                        │
╰────────────────────────────────────────────────────────────────────────────────────╯
    ⋆｡˚  private keys / local profiles  ─  夜空
```

---

## 4. Baseline UI Defects Logged for Removal
1. Large block ASCII-art logo (`█████╗...`) and fake 4-stage boot meters (`Neural Router`, `Multi-Key Pool`, `Quota Matrix`, `Playwright Grid`) inside `introAnimation()` (`src/ui/tokyo.ts:656-718`).
2. Retro decorative taglines (`✦ A U T O T A S K A I ✦`, `⋆｡˚ ... ─ 夜空 // KEY-POOL ENGINE`, `NEON CITY // KEY-POOL ENGINE`, `✧ READY FOR NEXT COMMAND`).
3. Excessive decorative emoji (`🔑`, `👉`, `🤖`, `💡`, `⏱`, `🌐`) mixed inconsistently with Unicode symbols.
4. Only 2 themes (`tokyo-night`, `cyberpunk`); no `obsidian-night` default, light theme, OLED theme, or high-contrast accessibility theme.
5. Fabricated RPD percentage denominator (`Math.max(20, totalKeys * 20)`) in `src/ui/model-center-cli.ts:1138` and `src/model-center/quota-checker.ts:1229` when true limits are unknown.
6. No responsive breakpoint adaptation (`compact`/`standard`/`wide`/`ultrawide`), no ASCII fallback for non-Unicode terminals, no 256/16-color downgrade.
7. Flat ungrouped 14-item Command Deck menu without `Ctrl+K` Command Palette, `F1` Help, or semantic groups (`WORKSPACE` / `INTELLIGENCE` / `ORGANIZATION` / `SYSTEM`).
