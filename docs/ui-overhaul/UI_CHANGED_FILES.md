# AutoTask AI — Changed Files Report (Pass 2 Persistent TUI)

## 1. Newly Added Presentation & UI Test Files
| File | Layer | Purpose |
|---|---|---|
| `src/ui/tui/types.ts` | Presentation | Persistent TUI state, 11 navigation items, overlay & quota/account state types |
| `src/ui/tui/screen.ts` | Presentation | Alternate-screen virtual framebuffer, line-diff renderer, `surfaceSlice`, `clipAnsi`, `suspend`/`resume` |
| `src/ui/tui/layout.ts` | Presentation | 5-region responsive frame compositor (`80×24`..`200×55`), Command Input, Command Palette & Help overlays |
| `src/ui/tui/views/quota-view.ts` | Presentation | Dedicated Quota Monitor: indeterminate Measuring view, truthful counters, Key×Model matrix, expandable Key Detail |
| `src/ui/tui/views/account-selector.ts` | Presentation | Compact 2-step in-place Account → Saved URL interactive selector |
| `src/ui/tui/views/workspace-views.ts` | Presentation | All 11 Center Workspace screen renderers |
| `src/ui/tui/app.ts` | Presentation | Interactive TUI keyboard controller wiring exclusively to existing handlers |
| `src/ui/design-system/tokens.ts` | Presentation | Centralized 8-theme semantic token definitions (Section 5 Obsidian Night exact hexes + `sidebarBg`) |
| `src/ui/design-system/capabilities.ts` | Presentation | Color depth downgrade (`truecolor`/`256`/`16`/`none`), Unicode & ASCII icon sets |
| `src/ui/layout/responsive.ts` | Presentation | ANSI/Vietnamese display-width calculations, wrapping, clipping, breakpoints |
| `src/ui/components/primitives.ts` | Presentation | Reusable terminal UI primitives (`renderQuotaBar`, tables, cards, error/empty/confirm states) |
| `src/ui/components/quota-intelligence.ts` | Presentation | Quota scope resolver & classic CLI quota display helpers |
| `src/ui/components/command-palette.ts` | Presentation | Action filter helper for Command Palette |
| `terminal/schemes/obsidian-night.json` | Presentation | Windows Terminal scheme matching Section 5 Obsidian Night hexes |
| `tests/ui-overhaul.test.ts` | UI Tests | 12 automated tests (`UI-01..07`, `TUI-01..05`) verifying tokens, 5 resolutions, NO_COLOR, Account/URL, Quota & Vietnamese width |
| `docs/ui-overhaul/*.md` | Docs | UI/UX audit, design system, captures, regression, backend preservation & acceptance reports |

## 2. Modified Presentation & Minimal Entrypoint Integration Files (16 files)
| File | Classification | Scope of Change |
|---|---|---|
| `src/ui/themes.ts` | Presentation | Added 6 themes + Obsidian Night Section 5 hexes; **preserved `COLORS['tokyo-night']` & `COLORS['cyberpunk']` verbatim** |
| `src/ui/tokyo.ts` | Presentation | Removed legacy pixel/ASCII logos & 夜空/NEON CITY art; delegated styling to semantic tokens |
| `src/ui/menu.ts` | Presentation | Enhanced keyboard navigation (`Home`/`End`/`PgUp`/`PgDn`/`Tab`) & Command Deck styling for classic fallback |
| `src/ui/dashboard.ts` | Presentation | Upgraded classic dashboard tables/cards using semantic tokens (unchanged report parsing/deadline math) |
| `src/ui/model-center-cli.ts` | Presentation | Integrated Quota Intelligence overview/matrix/detail views in classic Model Center console |
| `src/ui/accounts-cli.ts` | Presentation | Unified Account Vault visual formatting (zero auth/keyring change) |
| `src/ui/appearance-cli.ts` | Presentation | Added 8-theme live swatches & reduced-motion presentation controls |
| `src/ui/task-queue-cli.ts` | Presentation | Presentation-only filtering/sorting & semantic status indicators (unchanged queue order) |
| `src/ui/deadline-radar-cli.ts` | Presentation | Semantic severity formatting & aligned deadline table |
| `desktop/terminal.py` | Presentation | Unified Python terminal colors/icons with Obsidian Night + `NO_COLOR` + ASCII fallback (zero worker logic change) |
| `src/launcher.ts` | Mixed (Entrypoint) | Launches `runInteractiveTui()` on interactive TTY when no positional prompt or `--classic`/`--legacy`; preserves classic launcher path 100% |
| `src/agent/cli.ts` | Mixed (Entrypoint) | Launches `runInteractiveTui()` on interactive TTY before Mode 2 classic REPL; preserves single-prompt & classic REPL 100% |
| `src/doctor.ts` | Mixed (Presentation only) | Styled diagnostic table output; `collectChecks()` diagnostic checks completely untouched |
| `src/discover-cli.ts` | Mixed (Presentation only) | Styled discovery output; discovery engine untouched |
| `src/notes-cli.ts` | Mixed (Presentation only) | Styled notes output; document processing untouched |
| `src/model-center/quota-checker.ts` | Mixed (10 lines in `formatQuotaReport` only) | Uses `renderQuotaBar` in classic text report; **zero change to probing, concurrency, timeouts, headers, or `checkAllProfilesQuota()` logic** |

## 3. Removed Files
None (`0` files deleted).
