# AutoTask AI — Screen Inventory & Real Terminal Rendering Captures (Pass 2 Persistent TUI)

> **Evidence Classification:** All blocks below are **real terminal rendering snapshots** captured directly from `renderTuiFrame()` (`src/ui/tui/layout.ts`) with `NO_COLOR=1` against deterministic local fixtures (zero live API quota consumed, zero graphical mockups).

## 1. Architectural Shift — Pass 1 (Rejected) vs Pass 2 (Implemented)
| Dimension | Pass 1 (Rejected) | Pass 2 (Implemented Persistent TUI) |
|---|---|---|
| Screen Model | Sequential scrolling `console.log()` + `readline` | Alternate-screen (`\x1b[?1049h`) persistent 5-region TUI with line-diff flush |
| Navigation | Repeated numbered console menus | Persistent Left Sidebar (11 grouped items) + `Tab`/`↑↓`/`1–9,0,d` + `Ctrl+K` Palette |
| Account & URL Selection | Sequential numbered prompts reprinted on screen | Compact 2-step in-place selector (`Step 1: Account` → `Step 2: Saved URLs`) |
| Quota Measurement | Single-line text spinner | Dedicated in-place Measuring view (indeterminate pulse bar + live elapsed clock, zero fake `%`) |
| Quota Results | Flat console list + overcrowded pool line | Separated counters (`API keys`, `Profiles`, `Models`, `Key×Model slots`, `Observed`), Shared Scope banner, filterable Key×Model matrix, inline expandable Key Detail drawer |
| Command Prompt | Bare `>` line with long truncated shortcut text | Elevated Command Input with focus rail, inline ghost autocomplete (no auto-exec), and responsive contextual Footer |
| Classic / Script Support | Only mode | Preserved automatically for non-TTY, piped I/O, single-prompt CLI, and `--classic`/`--legacy` |

## 2. Screen Coverage Matrix (11 Sidebar Views + 3 In-Place Flows/Overlays)
1. **Overview** (`1`) — Session summary, active model, key pool, observed usage, queue/deadlines, quick actions
2. **AI Workspace** (`2`) — Active target URL, browser state, chronological session activity stream
3. **Task Queue** (`3`) — Browser/Desktop jobs, checkpoints, presentation-only filter & sort
4. **Deadlines** (`4`) — Severity-grouped LMS deadlines (`Overdue`, `≤24h`, `≤72h`, `Later`)
5. **Review** (`5`) — Recent agent run logs (`.private/logs`) + inline redacted Markdown detail reader
6. **Model Center** (`6`) — Routing chain, profile table, live masked key slots from OS Keyring
7. **Quota Monitor** (`7`) — Live Measuring view, truthful separated summary, Key×Model matrix, expandable Key Detail drawer
8. **Account Vault** (`8`) — Encrypted OS Credential Manager account table + saved session indicators
9. **History** (`9`) — Stored job reports & observed scores
10. **Appearance** (`0`) — Live 8-theme preview across the entire TUI + reduced-motion toggle
11. **System Doctor** (`d`) — Read-only preflight checklist (`PASS`/`WARN`/`FAIL`)
12. **In-Place Account & Saved-URL Selector** — 2-step selector on startup or `switch`
13. **Command Palette (`Ctrl+K`)** — Centered floating search overlay over all views & REPL commands
14. **Help Overlay (`F1` / `?`)** — Contextual keyboard shortcuts & preserved REPL commands

---

## 3. Verbatim Terminal Rendering Snapshots (`renderTuiFrame()`)

### 3.1. Main 5-Region Overview (`120×35`) with Inline Command Autocomplete
```text
  AutoTask AI › Overview  v1.1.7-rc.2                                                  ● hust_sv_minh · Obsidian Night  
────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  Workspace          │  Workspace overview                             ● Authenticated   │  Model                       
▎ Overview        1  │  ──────────────────────────────────────────────────────────────   │  gemini-3-flash-preview      
  AI Workspace    2  │                                                                   │  GEMINI · prf_gem            
  Task Queue      3  │  Active account      hust_sv_minh (Windows Credential Manager)    │                              
  Deadlines       4  │  Target website      https://lms.hust.edu.vn                      │  Key pool & usage            
  Review          5  │  Browser state       Idle (launches on demand)                    │  API keys    3               
                     │                                                                   │  Slots       2/2 ready       
  Management         │  Active model        prf_gem · gemini-3-flash-preview (GEMINI)    │  Observed    7 req · 4.1K    
  Model Center    6  │  Key pool            2 profile(s) · 3 API key slot(s)             │                              
  Quota Monitor   7  │  Observed usage      7 req · 4.1K tok (local session)             │  Quota status                
  Account Vault   8  │  Quota check         Measured at 08:00:00 UTC                     │  ✓ 2/4 available             
  History         9  │                                                                   │  Reset in 4h10m              
  Appearance      0  │  Task queue          2 job(s) · 0 checkpoint(s) · 0 report(s)     │  ! Shared scope              
  System Doctor   d  │  Deadlines           1 tracked · none urgent                      │                              
                     │                                                                   │  Session & browser           
                     │  ──────────────────────────────────────────────────────────────   │  Account     hust_sv_minh    
                     │  Quick actions                                                    │  Auth        ✓ Signed in     
                     │    switch    Select saved account & LMS URL in-place              │  Browser     ○ Idle          
                     │    quota     Run live quota & rate-limit probe in Quota Monitor   │  https://lms.hust.edu.vn     
                     │    login     Authenticate on target LMS with active account       │                              
                     │    model     Pick active AI model or attach extra API keys        │                              
                     │    Prompt    Type any task prompt in Command input below          │                              
 Command input ──────────────────────────────────────────────────────────────────── Ready · Obsidian Night Command Deck 
  › quota  · Measure live quota & rate limits (all configured keys)                                                     
  Enter Run · Tab Complete/Next · ↑↓ History · Esc Unfocus · Ctrl+C Exit                                          120c  
```

### 3.2. Compact Layout (`80×24` — Horizontal Nav Strip + Full-Width Center + Scrollbar)
```text
  AutoTask AI › Overview                                        ● hust_sv_minh  
────────────────────────────────────────────────────────────────────────────────
   1:Over  2:AI 3:Queue 4:Due 5:Rev 6:Mod 7:Quota 8:Acct 9:Hist 0:Theme d:Doc   
  Workspace overview                                          ● Authenticated  ┃
  ───────────────────────────────────────────────────────────────────────────  ┃
                                                                               ┃
  Active account      hust_sv_minh (Windows Credential Manager)                ┃
  Target website      https://lms.hust.edu.vn                                  ┃
  Browser state       Idle (launches on demand)                                ┃
                                                                               ┃
  Active model        prf_gem · gemini-3-flash-preview (GEMINI)                ┃
  Key pool            2 profile(s) · 3 API key slot(s)                         ┃
  Observed usage      7 req · 4.1K tok (local session)                         ┃
  Quota check         Not yet measured (run quota or open Quota Monitor)       ┃
                                                                               ┃
  Task queue          2 job(s) · 0 checkpoint(s) · 0 report(s)                 ┃
  Deadlines           1 tracked · none urgent                                  ┃
                                                                               ┃
  ───────────────────────────────────────────────────────────────────────────  │
  Quick actions                                                                │
    switch    Select saved account & LMS URL in-place                          │
 Command input ──────────────────────────── Ready · Obsidian Night Command Deck 
  › Type command (quota, switch, login, model, theme, help) or natural-langua…  
  Enter Run · Tab Complete/Next · ↑↓ History · Esc Unfocus                 80c  
```

### 3.3. In-Place Account Selector (Step 1) & Saved-URL Selector (Step 2) (`120×30`)
```text
  Workspace          │  Select account   Step 1 of 2 · Account -> Target website         │  Model                       
  Overview        1  │  Credentials stay encrypted in Windows Credential Manager.        │  gemini-3-flash-preview      
  AI Workspace    2  │  ──────────────────────────────────────────────────────────────   │  GEMINI · prf_gem            
  Task Queue      3  │                                                                   │                              
  Deadlines       4  │    #   Account         Saved LMS URL                 Status       │  Key pool & usage            
  Review          5  │  ▎ [1] hust_sv_minh    https://lms.hust.edu.vn       ● active     │  API keys    3               
                     │    [2] id_2            https://courses.example.edu                │  Slots       2/2 ready       
  Management         │                                                                   │  Observed    7 req · 4.1K    
  Model Center    6  │  ──────────────────────────────────────────────────────────────   │                              
  Quota Monitor   7  │  [Enter] Continue · [1–9] Pick · [n] Add · [g] Guest · [Esc] Can… │  Quota status                
```
```text
  Workspace          │  Select target website for id_2   Step 2 of 2                     │  Model                       
  Overview        1  │  Account-to-URL bindings remain preserved in Account Vault.       │  gemini-3-flash-preview      
  AI Workspace    2  │  ──────────────────────────────────────────────────────────────   │  GEMINI · prf_gem            
  Task Queue      3  │                                                                   │                              
  Deadlines       4  │    #   Saved URL                        Linked account Role       │  Key pool & usage            
  Review          5  │  ▎ [1] https://courses.example.edu      id_2         default      │  API keys    3               
                     │    [2] https://lms.hust.edu.vn          hust_sv_minh              │  Slots       2/2 ready       
  Management         │                                                                   │  Observed    7 req · 4.1K    
  Model Center    6  │  ──────────────────────────────────────────────────────────────   │                              
  Quota Monitor   7  │  [Enter] Confirm session · [1–9] Pick · [b/Esc] Back              │  Quota status                
```

### 3.4. Quota Monitor — Dedicated Live Measuring View (`120×30`)
```text
  Workspace          │  Quota Monitor  ↻ Measuring                                       │  Model                       
  Overview        1  │  ──────────────────────────────────────────────────────────────   │  gemini-3-flash-preview      
  AI Workspace    2  │                                                                   │  GEMINI · prf_gem            
  Task Queue      3  │  Operation   Standard quota probe (configured profiles & key s…   │                              
  Deadlines       4  │  Stage       Waiting for provider probes (indeterminate)          │  Key pool & usage            
  Review          5  │  Elapsed     00:04.2                                              │  API keys    3               
                     │                                                                   │  Slots       2/2 ready       
  Management         │  ──────━━━━━━━━━━────────────────────────────  in progress        │  Observed    7 req · 4.1K    
  Model Center    6  │                                                                   │                              
▎ Quota Monitor   7  │  Configured scope                                                 │  Quota status                
  Account Vault   8  │    Profiles: 2   Configured API key slots: 3                      │  ↻ Measuring live...         
  History         9  │    Status: Awaiting unified batch result from quota engine        │                              
  Appearance      0  │                                                                   │  Session & browser           
  System Doctor   d  │  ◇ Existing quota engine returns a unified batch report on        │  Account     hust_sv_minh    
                     │  completion. No artificial percentages, extra requests, or        │  Auth        ✓ Signed in     
                     │  retry overrides.                                                 │  Browser     ○ Idle          
```

### 3.5. Quota Monitor — Results Matrix, Shared Quota Scope & Expanded Key Detail (`160×40`)
```text
  Workspace             │  Quota Monitor  Checked 2026-12-14 08:00:00 UTC · Reset in 4h10m                                 │  Model                             
  Overview           1  │  ─────────────────────────────────────────────────────────────────────────────────────────────   │  gemini-3-flash-preview            
  AI Workspace       2  │  API keys: 2  Profiles: 2  Models: 4  Key×Model slots: 4                                         │  GEMINI · prf_gem                  
  Task Queue         3  │  ✓ 2 available  ! 0 rate limited  × 1 exhausted  ○ 1 unavail/unsupp                              │                                    
  Deadlines          4  │  Observed (local): 7 req · 4100 tok  (local telemetry ≠ provider remaining quota)                │  Key pool & usage                  
  Review             5  │                                                                                                  │  API keys    3                     
                        │  ! Shared quota scope: prf_gem và prf_gem_2 nghi chung 1 Google Cloud Project — hạn mức không    │  Slots       2/2 ready             
  Management            │    cộng dồn                                                                                      │  Observed    7 req · 4.1K          
  Model Center       6  │                                                                                                  │                                    
▎ Quota Monitor      7  │  Filters  [f] Provider: ALL   [s] State: ALL   [Enter] Key detail · [r] Re-probe · [a] Probe all │  Quota status                      
  Account Vault      8  │                                                                                                  │  ✓ 2/4 available                   
  History            9  │    Key Slot     Prov    Model                State         Quota / Usage       Lat Scope         │  Reset in 4h10m                    
  Appearance         0  │  ▎ prf_gem      GEMINI  gemini-3-flash-prev… Available     ██░░░░░░  25%     210ms Project/Key…  │  ! Shared scope                    
  System Doctor      d  │  ─────────────────────────────────────────────────────────────────────────────────────────────   │                                    
                        │   Key Detail · prf_gem  gemini-3-flash-preview  [Enter / Esc to close]                           │  Session & browser                 
                        │   Identity: AIzaSy...9999   Provider: GEMINI   Scope: Project / Key (Gemini)                     │  Account     hust_sv_minh          
                        │   Connection: ✓ Valid   Quota state: Available   Listed models: 12                               │  Auth        ✓ Signed in           
                        │   RPM: 1/5 (tier ref)   RPD: 5/20 (tier ref)                                                     │  Browser     ○ Idle                
                        │   TPM: 5 RPM | 250K TPM | 20 RPD   TPD: Not supported                                            │  https://lms.hust.edu.vn           
                        │   Observed (local): 5 req · 3200 tok   Errors: 0   Cost: Not supported                           │                                    
                        │   Latency: █▆▁ (90–210ms)   Cooldown: None   Reset: 4h10m                                        │                                    
                        │  ─────────────────────────────────────────────────────────────────────────────────────────────   │                                    
                        │    prf_gem      GEMINI  gemini-3.6-flash     Exhausted     ████████ 100%     180ms Project/Key…  │                                    
                        │    prf_gem      GEMINI  gemini-legacy        Not supported Not supported      90ms Project/Key…  │                                    
                        │    prf_groq     GROQ    llama-3.3-70b-versa… Available     ░░░░░░░░   0%     140ms Org / Key (…  │                                    
```

### 3.6. Model Center & Command Palette Overlay (`120×32`)
```text
  Workspace          │  Model center                      2 profile(s) · 3 key slot(s)   │  Model                       
  Overview        1  │  ──────────────────────────────────────────────────────────────   │  gemini-3-flash-preview      
  AI Workspace    2  │  Routing: prf_gem  ›  prf_groq                                    │  GEMINI · prf_gem            
  Task Queue      3  │  [q] Quota · [t] Test selected · [a] Add key · [m] Full Model Ce… │                              
  Deadlines       4  │                                                                   │  Key pool & usage            
  Review          5  │    Profile     Prov    Model                      Keys  Status    │  API keys    3               
                     │  ──────────────────────────────────────────────────────────────   │  Slots       2/2 ready       
  Management         │ ▸ prf_gem *   GEMINI  gemini-3-flash-preview     2k    VERIFIED   │  Observed    7 req · 4.1K    
▎ Model Center    6  │   prf_groq    GROQ    llama-3.3-70b-versatile    1k    VERIFIED   │                              
  Quota Monitor   7  │                                                                   │  Quota status                
  Account Vault   8  │  Key slots for prf_gem (masked):                                  │  ○ Not measured              
  History         9  │    prf_gem                [missing]  Not configured               │                              
  Appearance      0  │    prf_gem_2              [missing]  Not configured               │  Session & browser           
```
```text
                      ╭─ Command Palette ─────────────────────────────────────────────────── Esc ╮                      
                      │                                                                          │                      
                      │ › quota                                                                  │                      
                      │ ────────────────────────────────────────────────────────────             │                      
                      │  ▸ Management · Quota Moni… Live RPM/TPM/RPD measurement & Key×…         │                      
                      │    quota                    Measure live quota & rate limits (a…         │                      
                      │    quota full               Scan full model catalog across all …         │                      
                      │    quota watch              Periodic live quota watch (e.g. quo…         │                      
                      ╰──────────────────────────────────────────────────────────────────────────╯                      
```
