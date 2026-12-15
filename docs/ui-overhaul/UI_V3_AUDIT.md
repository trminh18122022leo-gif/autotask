# AutoTask AI — UI V3 Audit (Legacy Selector & Rendering Bottleneck Analysis)

## 1. Root Cause of Legacy Scrolling Model Selector Observed in Pass 2
When users typed `model`, `/model`, or entered a natural-language task prompt inside the Pass 2 TUI (`src/ui/tui/app.ts`), execution previously invoked `runSuspended(() => promptModelSelection(ctx, rl))`. This exited the alternate screen buffer and dropped back into the legacy scrolling numbered CLI list in `src/agent/cli.ts`, printing 11+ numbered models with multiline descriptions underneath each item.

## 2. Presentation & Rendering Bottlenecks Identified
1. **Legacy Model Selection Suspension:** Both `model` and pre-task prompt confirmation suspended out of the persistent TUI instead of rendering an interactive split-pane Model Studio in-place.
2. **Repeated Display-Width Computation:** `displayWidth()` in `src/ui/layout/responsive.ts` repeatedly stripped ANSI SGR sequences and iterated Unicode codepoints without memoization or printable-ASCII fast paths.
3. **Un-synchronized Diff Flushes & Resize Storms:** `TuiScreen.flush()` wrote line diffs without Synchronized Terminal Output (`\x1b[?2026h` ... `\x1b[?2026l`), without frame coalescing (`setImmediate`), and without resize debouncing (`35ms`).
4. **Un-memoized Static Panels:** Sidebar and Right Inspector were rebuilt on every arrow keypress even when their inputs did not change.
5. **Non-virtualized Long Lists:** Lists needed deterministic windowing (`computeWindowRange`) to keep focused rows smoothly in-view at O(viewportRows) cost.

## 3. Resolution Summary (V3)
- Built **Model Studio** (`src/ui/tui/views/model-studio.ts`) — split-pane interactive model selector with local search, presentation-only categories, 1-row-per-model entries, live Contextual Model Inspector, and zero network calls during browse/search.
- Built **Universal Reusable TUI Component Library** (`src/ui/tui/components.ts`) covering all 17 Section 7 components.
- Upgraded **Fluid Rendering Engine** (`src/ui/tui/screen.ts`, `src/ui/tui/layout.ts`, `src/ui/layout/responsive.ts`) with synchronized terminal output, zero-byte no-op flushes, frame coalescing, `PanelMemoCache`, 4,096-entry width cache, and `35ms` debounced resizing.
- Wired `model`, `/model`, `Model Center [s]/[Enter]`, and pre-task prompt confirmation to **Model Studio in-place** inside `src/ui/tui/app.ts` while preserving `promptModelSelection()` in `src/agent/cli.ts` 100% intact for non-TTY, piped I/O, classic mode, and automated tests.
