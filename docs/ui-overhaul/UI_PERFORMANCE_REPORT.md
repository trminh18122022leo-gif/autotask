# AutoTask AI — Performance Comparison Report (Pass 2 Persistent TUI)

## 1. Benchmark Environment & Methodology
- **Platform:** Windows (PowerShell 5.1), Node.js + `tsx`
- **Benchmark Script:** `capture-tui-frames.ts` executing 200 deterministic full-frame compositions via `renderTuiFrame()` at `120×35` (Overview + 5 regions + inline autocomplete) and `160×45` (Quota Monitor Results Matrix + Shared Scope + Expanded Key Detail Drawer).
- **Network / API Overhead:** `0` API calls (zero background polling; idle CPU timer count = `0`).

## 2. Measured Results

| Metric | Measurement | Assessment |
|---|---|---|
| Full-frame composition (`120×35`, 5 regions) | **0.260 ms / frame** (200-frame avg) | Sub-millisecond (~3,800 FPS theoretical; zero input lag) |
| Full-frame composition (`160×45`, Quota Matrix + Key Detail) | **0.356 ms / frame** (200-frame avg) | Sub-millisecond even at ultrawide + expanded drawer |
| Process RSS during capture (tsx + full TUI + agent context) | **181.1 MB** (Node/tsx runtime baseline) | Zero additional GUI/Electron/Yoga WASM runtime overhead |
| Idle timers / background polling loops | **0 active timers when idle** (120ms pulse timer active ONLY while `quota.measuring === true`) | Zero idle CPU burn |
| Screen diffing strategy | Line-by-line delta write (`\x1b[row;1H`) comparing `prevFrame[r]` vs `nextFrame[r]` | Minimal stdout writes, zero full-screen clear flicker |
| Startup dependencies added | **0 npm packages** (`package.json` unchanged) | Zero startup regression |
