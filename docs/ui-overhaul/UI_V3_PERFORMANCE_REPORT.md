# AutoTask AI — UI V3 Performance Report

## 1. Benchmark Method
- **Script:** `capture-v3-screens.ts` (executed via `npx tsx` on Windows PowerShell 5.1 after the final V3 edit).
- **Workload:** 20-frame warmup + 200 consecutive arrow-key navigation updates cycling `selectedIdx` across Model Studio (`renderTuiFrame` + `computeDiffPayload` with DEC 2026 synchronized output enabled) at `120×35` and `160×45`, plus identical-frame idle flush check.
- **API / Network Calls During Benchmark:** `0` requests (strictly local data).

## 2. Measured Results vs Section 13 Targets

| Metric | Target (Section 13) | Measured V3 Result | Status |
|---|---|---|---|
| Key-to-frame render latency (`120×35` Model Studio split-pane) | `<= 16 ms` | **0.523 ms / keypress** (200-iter avg) | **PASS** (30× faster than target) |
| Key-to-frame render latency (`160×45` Ultrawide split-pane) | `<= 16 ms` | **0.494 ms / keypress** (200-iter avg) | **PASS** |
| Differential rows updated per arrow keypress (`120×35`) | Skip unchanged rows | **16.0 / 35 rows changed · 19.0 / 35 rows skipped** | **PASS** (54.3% rows skipped) |
| Stdout payload per arrow keypress (`120×35`) | Batched single write | **2,312 bytes** (single atomic `\x1b[?2026h...\x1b[?2026l` write) | **PASS** |
| Idle redraw output (`computeDiffPayload` on unchanged frame) | `0` bytes / no redraws | **0 bytes** (`idle_bytes=0B`) | **PASS** |
| Idle UI timers / CPU polling loops | `~0–1%` CPU | **0 active timers when idle** | **PASS** |
| Process RSS (Node + `tsx` + full TUI + AgentContext) | Low incremental overhead | **201.8 MB** total process RSS (0 extra GUI/Electron/WASM runtime; 0 npm packages added) | **PASS** |
| Bounded memory caches | No unbounded growth | `displayWidth` cache capped at 4,096 entries; `activities` capped at 200 | **PASS** |
