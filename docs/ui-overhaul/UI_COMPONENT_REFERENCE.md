# AutoTask AI — Component & TUI Architecture Reference

## 1. Persistent Interactive TUI Engine (`src/ui/tui/`)
Selected architecture: **Zero-dependency virtual framebuffer & line-diff TUI engine** over Node TTY raw mode + alternate screen buffer (`\x1b[?1049h` / `\x1b[?1049l`).
- **Why over React+Ink:** Preserves `package.json`, `tsconfig.json`, and `scripts/offline-build.cjs` with zero new dependencies; allows clean `suspend()` / `resume()` handoff on Windows PowerShell 5.1 whenever an existing subprocess (`desktop/accounts_cli.py`, `promptSecret`, `runAgentLoop`) requires exclusive stdin/stdout; renders deterministic frames in `<0.4ms` with zero flicker.

| Module | Purpose |
|---|---|
| `src/ui/tui/types.ts` | Pure presentation state (`TuiState`, `TuiNavId` 11 items, `TuiFocusRegion`, `TuiQuotaState`, `TuiAccountSelectorState`, `TuiPaletteState`, `KNOWN_REPL_COMMANDS`). |
| `src/ui/tui/screen.ts` | `TuiScreen` alternate-screen controller, line-by-line ANSI diff flusher, `suspend()`/`resume()`, `surfaceSlice()`, `clipAnsi()`, `fitBox()`, `joinPanelsHorizontal()`, `buildScrollbar()`. |
| `src/ui/tui/layout.ts` | Deterministic 5-region frame compositor `renderTuiFrame(state, cols, rows)` + responsive breakpoints (`>=120`, `100–119`, `80–99`) + Command Input inline autocomplete (`getCommandSuggestion`) + centered Command Palette (`Ctrl+K`) and Help (`?`/`F1`) overlays. |
| `src/ui/tui/views/quota-view.ts` | Dedicated Quota Monitor: indeterminate `renderMeasuringView`, truthful separated summary counters, shared-scope banner, responsive Key×Model matrix (`buildQuotaMatrixRows`), expandable inline `renderKeyDetailPanel` with latency sparkline, and `renderSingleKeyReportView`. |
| `src/ui/tui/views/account-selector.ts` | Compact 2-step in-place Account → Saved URL interactive selector (`renderAccountSelectorWorkspace`, `buildSavedUrlEntriesForAccount`). |
| `src/ui/tui/views/workspace-views.ts` | Pure renderers for all 11 Center Workspace views (`overview`, `workspace`, `queue`, `deadlines`, `review`, `models`, `quota`, `accounts`, `history`, `appearance`, `doctor`). |
| `src/ui/tui/app.ts` | `runInteractiveTui`, `loadTuiDataSnapshot`, `createInitialTuiState`, keyboard dispatcher, live 120ms measuring pulse timer (idle = 0 timers), and `runSuspended()` handoff to existing handlers. |

## 2. Shared Design System & Classic Fallback Primitives
- `src/ui/design-system/tokens.ts` — 8 semantic themes + `sidebarBg` + `activeTokens()`.
- `src/ui/design-system/capabilities.ts` — TrueColor / 256 / 16 / `NO_COLOR` + Unicode/ASCII icon sets.
- `src/ui/layout/responsive.ts` — `displayWidth`, `clipText`, `wrapText`, `padEndDisplay`, `padStartDisplay`, `getViewport`.
- `src/ui/components/primitives.ts` — `renderQuotaBar` (honest denominator guard), `renderStatusIndicator`, `renderDataTableLines`, `renderErrorPanelLines`, `renderEmptyStateLines`, `renderConfirmationLines`, `formatSemanticLogLines`.
- `src/ui/components/quota-intelligence.ts` — `describeQuotaScope`, `mapProbeStateToIndicator`, classic CLI quota comparison & key detail panels.
- `src/ui/components/command-palette.ts` — `filterPaletteActions`.
- `desktop/terminal.py` — Unified Python Obsidian Night ANSI + ASCII fallback helper (human-facing terminal output only).
