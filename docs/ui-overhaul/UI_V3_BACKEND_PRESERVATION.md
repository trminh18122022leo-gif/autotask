# AutoTask AI — UI V3 Backend Preservation Report

## 1. Protected Backend Audit (`git status --short`)
In V3, **ZERO** files outside `src/ui/` and `tests/ui-overhaul.test.ts` were modified. All protected modules remain 100% untouched:
- **AI Engine & Prompts:** `src/providers.ts`, `src/agent/loop.ts`, `src/agent/tools.ts`, `src/agent/planner.ts`, `src/agent/playbooks.ts`, `src/agent/run-logger.ts` — UNTOUCHED.
- **Model Routing, Catalog, Key Management & Quota Engine:** `src/model-center/model-router.ts`, `src/model-center/routing.ts`, `src/model-center/key-manager.ts`, `src/model-center/catalog.ts`, `src/model-center/tester.ts`, `src/model-center/keyring.ts` — UNTOUCHED (`quota-checker.ts` had only a 10-line display update in `formatQuotaReport` from Pass 1, untouched in V3).
- **Browser & Chromium Automation:** `src/browser.ts`, `src/main.ts` — UNTOUCHED (verified by `npm run smoke:local` 11/11 PASS).
- **Authentication, Security & Safeguards:** `src/accounts.ts`, `src/security/redact.ts`, `src/security/secure-input.ts`, `src/config.ts`, `desktop/accounts_cli.py`, `desktop/worker.py` — UNTOUCHED.
- **Startup, Build & Packaging:** `package.json`, `package-lock.json`, `tsconfig.json`, `Start_AutoTask_AI.cmd`, `scripts/offline-build.cjs` — UNTOUCHED.
- **Classic CLI Compatibility:** `src/agent/cli.ts` (`promptModelSelection`, `buildSelectableModelOptions`, `scanAndSelectModelFromApiKey`) — UNTOUCHED in V3.

## 2. Read-Only Presentation Adapters
- `src/ui/tui/views/model-studio.ts` imports `buildSelectableModelOptions`, `VERIFIED_CAPABILITIES`, `inferCapabilities`, `DEFAULT_MODEL_RATE_LIMITS`, and `getProfileKeySlots` strictly as **read-only data sources**.
- Searching, switching categories, and moving focus in Model Studio perform **0 network calls** and **0 mutations** to `ctx.config` or `.private/model-profiles.json`.
- Confirming a selection writes exclusively to `ctx.config.modelOverride` and `ctx.config.profileOverride` using the exact same contract as `promptModelSelection()`.
