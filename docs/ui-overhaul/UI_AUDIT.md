# AutoTask AI — Phase 0 Source & UI Audit

- **Project Version:** `1.1.7-rc.2` (`package.json`)
- **Audit Scope:** Presentation layer, terminal UI/UX, theme engine, interactive menus, Model Center & Quota presentation, Python terminal presentation (`desktop/terminal.py`).
- **Protected Scope:** Backend logic, AI routing/providers/prompts, Playwright/Chromium automation, credential vault, security policies, persistence schemas, release gates.

---

## 1. File Classification Inventory

### 1.1 Presentation-Only Files (Safe to Redesign)
| File | Current Role | Key UI Issues Identified |
|---|---|---|
| `src/ui/themes.ts` | Theme definitions (`tokyo-night`, `cyberpunk`), persistence `.private/theme.json`, Windows Terminal profile generator | Only 2 themes; no `obsidian-night` default; lacks semantic tokens (`surfacePrimary`, `borderFocused`, `selectionBg`, etc.) |
| `src/ui/tokyo.ts` | ANSI TrueColor renderer, gradients, headers, panels, tables, spinners, `introAnimation`, `preview` | Contains legacy block ASCII-art logo & fake 4-stage boot progress in `introAnimation`; oversized retro headers (`✦ A U T O T A S K A I ✦`, `夜空 // KEY-POOL ENGINE`); excessive emoji; fixed max width 112; no 256/16-color or ASCII fallback; no responsive breakpoint model |
| `src/ui/menu.ts` | Interactive raw-mode menu (`selectMenu`, `nextSelection`) | Flat menu without category headers, no `Ctrl+K` command palette, no `Home`/`End`/`PageUp`/`PageDown`, no `F1` help, no resize redraw |
| `src/ui/dashboard.ts` | Report history presentation & deadline severity helper | Plain ungrouped list output; lacks structured cards/tables and filtering |
| `src/ui/appearance-cli.ts` | Interactive Appearance Studio | Only exposes 2 themes; lacks theme gallery, semantic token preview, display density & reduced-motion controls |
| `src/ui/theme-cli.ts` | Entry wrapper delegating to `runAppearanceStudio` | Wrapper only; keep intact |
| `src/ui/preview.ts` | Standalone showcase runner | Calls `preview()` |
| `src/ui/accounts-cli.ts` | Account Vault terminal console | Basic flat menu + table; lacks clear empty/security summary states |
| `src/ui/task-queue-cli.ts` | Task Queue console | Flat table without presentation-only filter/sort or responsive compact columns |
| `src/ui/deadline-radar-cli.ts` | Deadline Radar console | Unstructured entry dump + single table; lacks visual urgency grouping and compact layout |
| `src/ui/model-center-cli.ts` | Model Center console | Basic menus; fabricates `Math.max(20, totalKeys * 20)` denominator on RPD meter; lacks unified Quota Intelligence dashboard, dedicated API Key detail & Key-by-Model comparison views, presentation-only filtering/sorting |
| `desktop/terminal.py` | Python CLI presentation (`accounts_cli.py`, `models_cli.py`) | Legacy `✦ A U T O T A S K A I ✦` + `夜空` subtitle; only knows `tokyo-night` and `cyberpunk`; no ASCII fallback |
| `terminal/schemes/*.json` | Reference Windows Terminal color schemes | Missing `obsidian-night.json` and additional theme schemes |

### 1.2 Mixed Presentation + Orchestration Files (Modify Presentation Only; Preserve Logic)
| File | Presentation Parts | Protected Logic (DO NOT ALTER) |
|---|---|---|
| `src/launcher.ts` | Command Deck header, live HUD panel, grouped navigation, responsive layout, help/palette | `bootstrapIntermediateCa`, `runAgentCli` default path, `--deck`/`--menu` flags, `npmRunInvocation` allowlist execution, `collectWorkspaceState` read logic |
| `src/agent/cli.ts` | Ready banner (`printReadyBanner`), result banner (`renderAgentResultBanner`), REPL HUD prompt, `theme`/`fx`/`help` commands, startup account table chrome | `parseAgentCliArgs`, `promptStartupAccount` account/URL selection & `allowedHosts`, `promptModelSelection`, `runAgentLoop` dispatch, `AGENT-12`/`AGENT-30`/`AGENT-35`/`KEYMGR-01` string contracts |
| `src/model-center/quota-checker.ts` | `formatQuotaReport`, `formatSingleKeySpecReport` | All probing, telemetry merging, Pacific midnight reset calculation, cross-key shared-project detection, `QUOTA-01` & `QUOTA-02` contracts |
| `src/doctor.ts` | Diagnostic checklist table & summary presentation | `collectChecks()` 11 preflight checks and TLS verification |
| `src/history-cli.ts` | Report history screen wrapper | `showReports` read-only reporting |
| `src/notes-cli.ts` | AI Notes Vault menu/prompt styling | `loadNotes`, `saveNotes`, `cleanNote`, validation & DELETE confirmation |
| `src/discover-cli.ts` | Discovery result table presentation | Playwright context, login, `discoverActivities`, `originTrustFromConfig` |
| `src/setup.ts` | Setup Wizard headers/sections/prompts | `checkFirstRunStatus`, `browserSetupInteractive` schema, validation & `.private/browser-task.json` |

### 1.3 Protected Backend & Security Files (Zero Unauthorized Changes)
- `src/providers.ts`, `src/provider-fallback.ts`, `src/ai.ts`, `src/answer-routing.ts`, `src/answer-bank.ts`
- `src/model-center/catalog.ts`, `src/model-center/key-manager.ts`, `src/model-center/keyring.ts`, `src/model-center/model-router.ts`, `src/model-center/routing.ts`, `src/model-center/tester.ts`, `src/model-center/types.ts`
- `src/agent/loop.ts`, `src/agent/planner.ts`, `src/agent/tools.ts`, `src/agent/quiz-solver.ts`, `src/agent/quiz-answer-parser.ts`, `src/agent/quiz-rag.ts`, `src/agent/quiz-review.ts`, `src/agent/assignment-solver.ts`, `src/agent/activity-inspector.ts`, `src/agent/activity-tracking.ts`, `src/agent/math-verifier.ts`, `src/agent/multimedia-interactive.ts`, `src/agent/playbooks.ts`, `src/agent/run-logger.ts`, `src/agent/lms-catalog.ts`, `src/agent/handwriting.ts`, `src/agent/word-desktop.ts`
- `src/main.ts`, `src/fill.ts`, `src/scanner.ts`, `src/interaction.ts`, `src/discovery.ts`, `src/observations.ts`, `src/access-gates.ts`, `src/quiz-start-policy.ts`, `src/workflow-guards.ts`, `src/operation-mode.ts`, `src/browser/*`, `src/lms/*`
- `src/accounts.ts`, `src/config.ts`, `src/ca-bootstrap.ts`, `src/npm-runner.ts`, `src/task-manager.ts`, `src/desktop-queue.ts`, `src/desktop.ts`, `src/capture-cli.ts`, `src/security/*`
- `desktop/worker.py`, `desktop/policy.py`, `desktop/secrets.py`, `desktop/vault_bridge.py`, `desktop/accounts_cli.py`, `desktop/models_cli.py`, `desktop/math_verify_worker.py`, `desktop/document_*.py`, `desktop/word_worker.py`, `desktop/handwriting_worker.py`, `desktop/speech_audio_worker.py`

---

## 2. Quota Data Availability Matrix (Section 26.1)

| Field | Existing Source Module | Data Source | Provider Coverage | Scope | Update Frequency | Limitations / Truthfulness Status |
|---|---|---|---|---|---|---|
| `profileId`, `provider`, `model`, `endpoint`, `verifiedStatus`, `lastTestedAt`, `lastLatencyMs` | `src/model-center/routing.ts` | `.private/model-profiles.json` | All (`openai`, `gemini`, `anthropic`, `groq`, `custom`) | Profile | On config save / connection test | **VERIFIED** (persisted local metadata) |
| `keySlot`, `keyHint` (masked), `keyValid`, `keyFingerprint` | `src/model-center/keyring.ts`, `quota-checker.ts` | OS Keyring (`Windows Credential Manager`) + SHA-256 hash | All | API Key Slot | On demand / live probe | **VERIFIED** (never exposes plaintext secret) |
| `usedRpm60s`, `usedTpm60s`, `usedRpdToday`, `usedTokensToday`, `avgLatencyMs` | `src/model-center/model-router.ts` (`getKeySlotTelemetrySnapshot`) | In-process sliding-window telemetry | All routed calls | `(profileId, keySlot, model)` | Real-time per request in current process | **LOCAL OBSERVED** (resets when process restarts; does not include usage from outside AutoTask) |
| `limits.rpm`, `limits.tpm`, `limits.rpd`, `limitSource` | `src/model-center/model-router.ts`, `quota-checker.ts` | `API_HEADER` (HTTP rate-limit headers), `API_ERROR` (HTTP 429 QuotaFailure), or `TIER_DEFAULT` (known free-tier defaults) | OpenAI/Groq/Anthropic headers; Gemini 429/tier defaults | Key/Model (or Project for Gemini) | Per API response / live probe | **MIXED**: `API_HEADER` & `API_ERROR` are **PROVIDER_REPORTED**; `TIER_DEFAULT` is **ESTIMATED** (must be explicitly labeled) |
| `rpmRemaining`, `tpmRemaining`, `rpdRemaining` | `src/model-center/quota-checker.ts` (`mergeTelemetryIntoResults`) | Provider headers (`remainingRequestsHeader`/`remainingTokensHeader`) or `limit - localUsed` | Headers on OpenAI/Groq/Anthropic; local diff on Gemini | `(keySlot, model)` | On probe / response | **PROVIDER_REPORTED** when from headers; **LOCAL ESTIMATE** otherwise; never fabricate % when limit is missing or 0 |
| `state` (`AVAILABLE`, `RPM_TPM_LIMITED`, `DAILY_EXHAUSTED`, `NOT_FOUND`, `AUTH_ERROR`, `ERROR`) | `src/model-center/quota-checker.ts` (`probeSingleModelForKey`) | Live minimal probe (`checkAllProfilesQuota` / `inspectSingleApiKeySpecs`) | All | `(keySlot, model)` | Explicit user-triggered probe only | **VERIFIED AT PROBE TIME** (may become **STALE** over time; show `checkedAt`) |
| `cooldownRemainingMs`, `cooldownScope` | `src/model-center/model-router.ts` | Router cooldown state | All | `(profileId, keySlot, model)` | Live in-memory | **VERIFIED** (in-process) |
| `vietnamResetTimeText`, `nextResetInText`, `retryAfterText` | `src/model-center/quota-checker.ts` | Pacific Midnight UTC-8/UTC-7 calculation + HTTP `Retry-After` / `retryDelay` | Gemini RPD midnight PT; all providers for Retry-After | Provider / Model | Computed on check | **VERIFIED** (deterministic timezone math / provider header) |
| `sharedProjectSuspected`, `sharedProjectReason` | `src/model-center/quota-checker.ts` (`analyzeCrossKeyRelationships`) | Duplicate key fingerprint & synchronized Gemini exhaustion pattern | Gemini & duplicate keys across all | Shared Project / Duplicate Key | On multi-key probe | **HEURISTIC / EXACT** (exact for duplicate fingerprint; suspected heuristic for Google Cloud Project since Google does not expose Project ID via API key) |
| `inputTokenLimit`, `outputTokenLimit`, `supportsVision`, `supportsThinking` | `src/model-center/catalog.ts`, `quota-checker.ts` | `VERIFIED_CAPABILITIES`, live `/models` listing, or `inferCapabilities` | All | Model | Live listing or static catalog | **VERIFIED / PROVIDER_REPORTED / INFERRED** (explicit `capabilitySource`) |
| Input vs Output token breakdown, Cached tokens, Reasoning tokens, Cost ($), Persistent multi-day history | N/A | **Not collected by current backend** | None | N/A | N/A | **NOT SUPPORTED / UNAVAILABLE** — must NEVER be fabricated; show honest unavailable state |
