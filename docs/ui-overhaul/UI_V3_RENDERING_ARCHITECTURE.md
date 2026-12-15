# AutoTask AI — UI V3 Fluid Rendering Architecture

## 1. Renderer Choice & Rationale
AutoTask uses a **custom zero-dependency TypeScript virtual framebuffer + synchronized differential terminal engine** (`src/ui/tui/screen.ts`, `layout.ts`, `components.ts`) over Node's native TTY raw mode and alternate screen buffer (`\x1b[?1049h` / `\x1b[?1049l`).
- **Zero dependency bloat:** `package.json`, `tsconfig.json`, and `scripts/offline-build.cjs` remain untouched (no React/Ink/Yoga WASM bundle overhead).
- **Clean Windows PowerShell 5.1 subprocess handoff:** `TuiScreen.suspend()` / `resume()` yields exclusive stdin/stdout to `desktop/accounts_cli.py`, `promptSecret`, and live Playwright `runAgentLoop` without conflicting readline listeners.

## 2. V3 Rendering Optimizations Implemented
| Optimization | Module | Mechanism |
|---|---|---|
| **Synchronized Terminal Output** | `src/ui/tui/screen.ts` (`computeDiffPayload`) | Wraps batched writes in DEC mode 2026 (`\x1b[?2026h` ... `\x1b[?2026l`) for tear-free atomic frame updates on Windows Terminal (safe no-op on CMD) |
| **Line-Level Differential Rendering** | `src/ui/tui/screen.ts` | Compares `prevFrame[i]` vs `nextFrame[i]` and emits `\x1b[row;1H\x1b[2K` ONLY for dirty lines |
| **Zero-Byte No-Op Idle Flush** | `src/ui/tui/screen.ts` | Emits `0` bytes and skips cursor movement when `changedLines === 0` and cursor position is unchanged |
| **Frame Coalescing** | `src/ui/tui/screen.ts` (`TuiScreen.schedule`) | Coalesces rapid keypress/repeat state changes arriving in the same turn via `setImmediate` into one single `process.stdout.write()` |
| **Dirty-Region Panel Memoization** | `src/ui/tui/screen.ts` (`PanelMemoCache`) & `layout.ts` | Fingerprints Sidebar and Right Inspector inputs; skips rebuilding unchanged panels on Model Studio / Input / Workspace navigation |
| **Bounded Display-Width Cache + ASCII Fast Path** | `src/ui/layout/responsive.ts` (`displayWidth`) | O(1) fast path for printable ASCII + bounded 4,096-entry cache for ANSI/Vietnamese/Unicode strings |
| **Virtualized Windowed Lists** | `src/ui/tui/components.ts` (`computeWindowRange`) | Renders only visible viewport rows around `selectedIdx`, keeping long model & quota lists O(viewportHeight) |
| **Debounced Terminal Resizing** | `src/ui/tui/app.ts` (`onResize`) | 35ms debounce prevents layout storms while dragging Windows Terminal edges |
| **Zero Idle Timers & Reduced Motion** | `src/ui/tui/app.ts` & `components.ts` | 0 background timers when idle; 120ms pulse timer runs ONLY while `quota.measuring === true` |

## 3. Universal Component System (`src/ui/tui/components.ts`)
Exports reusable presentation-only primitives: `FocusManager`, `computeWindowRange`, `renderInteractiveSelect`, `renderSearchableList`, `renderTuiDataTable`, `renderContextInspector`, `renderStatusBar`, `renderStatusBadge`, `renderTuiProgressBar`, `renderSpinnerFrame`, `renderLogViewer`, `renderModalDialog`, `renderInputField`, `renderTuiEmptyState`, `renderTuiErrorState`, `renderTuiLoadingState`, `renderTuiKeyboardHints`.
