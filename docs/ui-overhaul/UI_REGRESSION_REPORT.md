# AutoTask AI — Regression & Verification Report (Pass 2 Persistent TUI)

All commands below were executed **after the final code edit** on Windows (PowerShell 5.1, host clock `2026-12-14`).

## 1. Executed Test Suites & Directly Observed Results

| Suite / Command | Result | Pass / Total | Notes |
|---|---|---|---|
| `npm run typecheck` | **PASS** | 0 errors | Full workspace TypeScript check including `src/ui/tui/*` |
| `python -m unittest discover -s tests -p "*test.py"` | **PASS** | **14 / 14** | 1.783s — verifies `desktop/terminal.py`, Keyring & Python workers |
| `npm run smoke:local` | **PASS** | **11 / 11** | Verifies Chromium launch, Playwright fills, uploads, Moodle dates, grade readback |
| `tests/ui-overhaul.test.ts` | **PASS** | **12 / 12** | `UI-01..07` + `TUI-01..05` (all 5 resolutions `80×24`..`200×55`, `NO_COLOR`, Account/URL, Quota Matrix & Detail, Vietnamese ANSI width) |
| Core & Domain TS Suites (11 files: `tokyo`, `model-center-and-first-run`, `v09-ux-and-workflow`, `playbooks-and-quota`, `workstation`, `providers`, `observations`, `model-router`, `lms-vision-provenance`, `moodle-advanced-adapters`, `advanced-math-media-tiering`) | **PASS** | **105 / 105** | Combined 12-file run: **117 / 117 PASS** (6.16s) |
| `tests/advanced-upgrades-v12.test.ts` | **PASS** | **16 / 16** | Full isolated Playwright upgrades suite (101.4s) |
| `tests/assignment-writing-upload.test.ts` | **PASS** | **7 / 7** | TinyMCE/Atto/DOCX/file upload + `promptModelSelection` (9.2s) |
| `tests/agent-autonomous.test.ts` | **PARTIAL (Pre-existing)** | **31 / 35** | **0 UI regressions.** `AGENT-12` & `AGENT-35` PASS. 4 failures (`AGENT-25`, `AGENT-27`, `AGENT-28`, `AGENT-30`) are pre-existing expired-date fixtures (`Closes: 29 Nov 2026` vs host clock `2026-12-14`); file intentionally untouched per Section 13. |

## 2. Chromium & Launch Compatibility Verification
- `npm start`, `npm run ui`, `npm run agent`, `Start_AutoTask_AI.cmd`, `package.json`, `tsconfig.json`: **UNCHANGED**.
- `npm run smoke:local` passed **11/11** checks confirming Playwright & Chromium launch identically with zero extra browser instances.
- Non-TTY / piped / single-prompt / `--classic` / `--legacy` / `AUTOTASK_CLASSIC=1` paths automatically bypass the alternate-screen TUI and preserve classic CLI output contracts (`AGENT-12`, `AGENT-35`, `KEYMGR-01`, `QUOTA-01` all PASS).
