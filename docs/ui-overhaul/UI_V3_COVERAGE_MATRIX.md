# AutoTask AI — UI V3 Coverage Matrix & Verbatim Captures (All 12 Required Screens)

> **Evidence Classification:** All captures below are **real terminal-render snapshots** produced directly by `renderTuiFrame()` (`src/ui/tui/layout.ts`) with `NO_COLOR=1` against deterministic local fixtures (zero live API quota consumed, zero graphical mockups).

## 1. Screen & Feature Coverage Matrix
| # | Required View / Flow | Component / Module | Interactive TUI | Classic / Non-TTY Fallback | Verified |
|---|---|---|---|---|---|
| 1 | Model Studio (Active Focus Split-Pane) | `src/ui/tui/views/model-studio.ts` | Split-pane Left List + Right Context Inspector (`>=120c`) | `promptModelSelection()` preserved | **PASS** (`V3-01`) |
| 2 | Model Search & Category Filtering | `renderSearchableList` + `filterModelStudioEntries` | Instant local search + `All/Auto/Flash/Lite/Pro/Text/Other` tabs | Direct model ID & numbered CLI | **PASS** (`V3-02`) |
| 3 | Live Context Inspector (on Focus Change) | `renderContextInspector` | Updates immediately on `↑↓`; never mutates active model; 0 API calls | N/A | **PASS** (`V3-02`) |
| 4 | Account Selection (Step 1) | `src/ui/tui/views/account-selector.ts` | In-place compact selector (`↑↓`, `Enter`, `1–9`, `n`, `g`, `Esc`) | `promptStartupAccount()` preserved | **PASS** (`TUI-02`, `AGENT-35`) |
| 5 | URL Selection (Step 2) | `src/ui/tui/views/account-selector.ts` | In-place saved-URL picker preserving account-to-URL bindings | `promptStartupAccount()` preserved | **PASS** (`TUI-02`, `AGENT-35`) |
| 6 | Model Center | `src/ui/tui/views/workspace-views.ts` | Routing chain, profile table, live masked key slots, `[s]` Model Studio | `runModelCenter()` preserved | **PASS** (`TUI-04`) |
| 7 | Quota Measurement In Progress | `src/ui/tui/views/quota-view.ts` | Indeterminate pulse bar + elapsed clock (0 fake `%`) | `checkAllProfilesQuota()` preserved | **PASS** (`TUI-03`) |
| 8 | Quota Measurement Results & Key Detail | `src/ui/tui/views/quota-view.ts` | Separated counters, Shared Scope warning, Key×Model matrix, inline Key Detail | `formatQuotaReport()` preserved | **PASS** (`TUI-03`, `QUOTA-01/02`) |
| 9 | Main Workspace Overview | `src/ui/tui/layout.ts` + `workspace-views.ts` | 5-region persistent layout + dedicated Command Input + autocomplete | Classic REPL preserved | **PASS** (`TUI-01`, `TUI-04`) |
| 10 | Compact (`80×24`) & Wide (`120×35`..`200×55`) | `renderTuiFrame` + `renderModelStudioScreen` | Exact cell alignment across all 5 breakpoints + `[i]` narrow detail drawer | Classic responsive tables | **PASS** (`TUI-01`, `V3-01`) |
| 11 | Theme Switching (8 Complete Themes) | `workspace-views.ts` + `tokens.ts` | Live-preview all 8 themes in Appearance; `Tokyo Night` & `Cyberpunk` untouched | `runAppearanceStudio()` preserved | **PASS** (`UI-01`, `UI-02`) |
| 12 | Keyboard Navigation & Command Palette | `layout.ts` + `app.ts` + `components.ts` | `Tab`, `↑↓`, `←→`, `PgUp/PgDn`, `Home/End`, `1–9`, `Ctrl+K`, `F1`/`?`, `Esc` | `nextSelection()` preserved | **PASS** (`UI-05`, `TUI-04`, `V3-04`) |

---

## 2. Verbatim Terminal-Render Captures (V3)

### Capture 1 — Model Studio Split-Pane with Active Focus (`120×32`)
```text
  AutoTask AI › Model Studio  v1.1.7-rc.2                                              ● hust_sv_minh · Obsidian Night  
────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  Workspace          │  Model Studio  Current: Auto Smart Routing   Task: giải bài tập tuần 5 trên l…                   
  Overview        1  │  ──────────────────────────────────────────────────────────────────────────────────────────────  
  AI Workspace    2  │ Search › Filter by name, provider, category … 12 shown │  gemini-3-flash-preview                 
  Task Queue      3  │  All(12)  Auto(1) Flash(6) Lite(2) Pro(2) Text(1)      │  GEMINI · Focused (Enter to apply)      
  Deadlines       4  │ ────────────────────────────────────────────────────── │  Available · Flash                      
  Review          5  │   [1] ★ Auto Smart Routing   GEMINI · Auto · 2/4 avail │  ─────────────────────────────────────  
                     │   [2]   llama-3.3-70b-versatil… GROQ · Pro · Available │  Nhanh + suy luận tốt (~2s, 5 RPM / 20  
  Management         │ ▎ [3]   gemini-3-flash-pre… GEMINI · Flash · Available │  RPD/key) — Hợp giải quiz & thao tác    
  Model Center    6  │   [4]   gemini-3.6-flash    GEMINI · Flash · Exhausted │  chuẩn                                  
  Quota Monitor   7  │   [5]   gemini-3.7-flash     GEMINI · Flash · Unprobed │                                         
  Account Vault   8  │   [6]   gemini-3.8-flash     GEMINI · Flash · Unprobed │  Capabilities                           
  History         9  │   [7]   gemini-3.5-flash     GEMINI · Flash · Unprobed │  Category     Flash                     
  Appearance      0  │   [8]   gemini-3.5-flash-lite GEMINI · Lite · Unprobed │  Modalities   Vision + Text (Verified)  
  System Doctor   d  │   [9]   gemini-3.1-flash-lite GEMINI · Lite · Unprobed │  Reasoning    Standard                  
                     │         gemma-4-31b-it        GEMINI · Text · Unprobed │  Context      1M tok                    
                     │         gemini-flash-latest  GEMINI · Flash · Unprobed │                                         
                     │         gemini-3.1-pro-preview GEMINI · Pro · Unprobed │  Rate limits & quota                    
                     │                                                        │  Status       Available                 
                     │                                                        │  Limit source Ref limit (tier default)  
                     │                                                        │  RPM          1/5 req/min               
                     │                                                        │  RPD          5/20 req/day              
                     │                                                        │  TPM          1.2K/250.0K tok/min       
                     │                                                        │  TPD          Not supported             
                     │                                                        │                                         
                     │                                                        │  Keys & local telemetry                 
                     │                                                        │  Key slots    2 configured              
                     │                                                        │  Quota scope  Project / Key (Gemini)    
 Command (/ to focus) ───────────────────────────────────────────────────────────── Ready · Obsidian Night Command Deck 
  › Press / or Tab to enter a command or task prompt...                                                                 
  ↑↓ Select · Tab Search/Cat/List · ←→ Category · Enter Confirm · k API key · a Add key · Esc Cancel              120c  
```

### Capture 2 — Model Studio Search & Category Filtering (`Flash` + query `"3."`, `120×30`)
```text
  Workspace          │  Model Studio  Current: Auto Smart Routing   12 models · local                                   
  Overview        1  │  ──────────────────────────────────────────────────────────────────────────────────────────────  
  AI Workspace    2  │ Search › 3.                                    4 shown │  gemini-3.7-flash                       
  Task Queue      3  │  All(12)  Auto(1)  Flash(6)  Lite(2) Pro(2) Text(1)    │  GEMINI · Focused (Enter to apply)      
  Deadlines       4  │ ────────────────────────────────────────────────────── │  Unprobed · Flash                       
  Review          5  │   [1]   gemini-3.6-flash    GEMINI · Flash · Exhausted │  ─────────────────────────────────────  
                     │ ▎ [2]   gemini-3.7-flash     GEMINI · Flash · Unprobed │  Gemini 3.7 Flash cân bằng thông minh   
  Management         │   [3]   gemini-3.8-flash     GEMINI · Flash · Unprobed │  (5 RPM / 20 RPD/key)                   
  Model Center    6  │   [4]   gemini-3.5-flash     GEMINI · Flash · Unprobed │                                         
  Quota Monitor   7  │                                                        │  Capabilities                           
  Account Vault   8  │                                                        │  Category     Flash                     
  History         9  │                                                        │  Modalities   Vision + Text (Verified)  
  Appearance      0  │                                                        │  Reasoning    Supported                 
  System Doctor   d  │                                                        │  Context      1M tok                    
```

### Capture 3 — Live Context Inspector Updating on Focus (`gemma-4-31b-it`, `160×34`)
```text
  Workspace             │  Model Studio  Current: Auto Smart Routing   12 models · local                                                                        
  Overview           1  │  ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────  
  AI Workspace       2  │ Search › Filter by name, provider, category or type direct model ID...   1 shown │  gemma-4-31b-it                                    
  Task Queue         3  │  All (12)   Auto (1)   Flash (6)   Lite (2)   Pro (2)   Text (1)                 │  GEMINI · Focused (Enter to apply)                 
  Deadlines          4  │ ──────────────────────────────────────────────────────────────────────────────── │  Unprobed · Text                                   
  Review             5  │ ▎ [1]   gemma-4-31b-it                                  GEMINI · Text · Unprobed │  ────────────────────────────────────────────────  
                        │                                                                                  │  RPD cực cao (30 RPM / 14.4K RPD/key, chỉ text) —  
  Management            │                                                                                  │  Dự phòng nhiều chữ                                
  Model Center       6  │                                                                                  │                                                    
  Quota Monitor      7  │                                                                                  │  Capabilities                                      
  Account Vault      8  │                                                                                  │  Category      Text                                
  History            9  │                                                                                  │  Modalities    Text only (Verified)                
  Appearance         0  │                                                                                  │  Reasoning     Standard                            
  System Doctor      d  │                                                                                  │  Context       128K tok                            
                        │                                                                                  │  Rate limits & quota                               
                        │                                                                                  │  Status        Unprobed                            
                        │                                                                                  │  Limit source  Ref limit (tier default)            
                        │                                                                                  │  RPM           0/30 req/min                        
                        │                                                                                  │  RPD           0/14400 req/day                     
                        │                                                                                  │  TPM           0/15.0K tok/min                     
                        │                                                                                  │  TPD           Not supported                       
```

### Capture 4 — Compact Narrow Model Studio (`80×24`)
```text
  AutoTask AI › Model Studio                                    ● hust_sv_minh  
────────────────────────────────────────────────────────────────────────────────
   1:Over  2:AI 3:Queue 4:Due 5:Rev 6:Mod 7:Quota 8:Acct 9:Hist 0:Theme d:Doc   
  Model Studio  Current: Auto Smart Routing   Task: giải bài tập tuần 5 t…      
  ────────────────────────────────────────────────────────────────────────────  
 Search › Search model or type ID...                                   12 shown 
  All (12)   Auto (1)   Flash (6)   Lite (2)   Pro (2)   Text (1)               
 ────────────────────────────────────────────────────────────────────────────── 
   [1] ★ Auto Smart Routing                                           2/4 avail 
   [2]   llama-3.3-70b-versatile [groq]                               Available 
 ▎ [3]   gemini-3-flash-preview                                       Available 
   [4]   gemini-3.6-flash                                             Exhausted 
   [5]   gemini-3.7-flash                                              Unprobed 
   [6]   gemini-3.8-flash                                              Unprobed 
   [7]   gemini-3.5-flash                                              Unprobed 
   [8]   gemini-3.5-flash-lite                                         Unprobed 
  ────────────────────────────────────────────────────────────────────────────  
  gemini-3-flash-preview  GEMINI · Vision + Text (Verified)                     
  Nhanh + suy luận tốt (~2s, 5 RPM / 20 RPD/key) — Hợp giải quiz & thao tác c…  
  RPM: 1/5 req/min · RPD: 5/20 req/day · Ref limit (tier default) · [i] more    
 Command (/ to focus) ───────────────────── Ready · Obsidian Night Command Deck 
  › Press / or Tab to enter a command or task prompt...                         
  ↑↓ Select · Tab Search/Cat/List · ←→ Category · Enter Confirm            80c  
```

*(Additional full verbatim captures for Captures 5–12 — Account Step 1, URL Step 2, Model Center, Quota Measuring, Quota Results + Key Detail, Main Workspace Overview, Theme Switching, and Command Palette — are also preserved in `docs/ui-overhaul/UI_SCREEN_INVENTORY.md` and `capture-v3-screens.ts`.)*
