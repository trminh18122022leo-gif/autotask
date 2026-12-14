# AutoTask AI — Design System (Command Deck · Obsidian Night · Pass 2 Persistent TUI)

## 1. Visual Identity & Architectural Upgrade
- **Product Name:** AutoTask AI
- **Interface Identity:** AutoTask Command Deck (Persistent Full-Screen Terminal-Native TUI)
- **Default Theme:** **Obsidian Night** (applied for new installations; existing user theme configs remain untouched)
- **Visual Direction:** Inspired by OpenCode, Claude Code, Linear, Raycast, Btop, LazyGit, and Apple minimalism — strictly terminal-native, zero legacy pixel-art, zero block ASCII logos, zero scrolling `console.log()` console layout in interactive TTY sessions.
- **Preserved Legacy Themes:** `COLORS['tokyo-night']` and `COLORS['cyberpunk']` hex tables in `src/ui/themes.ts` remain verbatim for backwards compatibility.

## 2. Default Theme Tokens — Obsidian Night (Section 5 Exact Palette)

| Semantic Role | Token Key | Exact Hex | Usage |
|---|---|---|---|
| Canvas Background | `bg` | `#0B0E14` | Center workspace & root canvas |
| Sidebar / Chrome | `sidebarBg` | `#10141D` | Header, Left Sidebar, Right Inspector, Footer |
| Primary Surface | `surfacePrimary` | `#141925` | Cards, panels, subtle data containers |
| Elevated Surface | `surfaceElevated` | `#171B29` | Dedicated Command Input, Key Detail drawer, Command Palette & Help overlays |
| Subtle Border | `borderSubtle` | `#252B39` | Horizontal rules, panel dividers, scrollbar track |
| Standard Border | `borderStandard` | `#30384E` | Secondary separators & progress tracks |
| Focus Border | `borderFocused` | `#7163A0` | Focused panel top border, Command Input active rail, overlay frames |
| Primary Text | `textPrimary` | `#E2E5F0` | Primary readable labels & values |
| Secondary Text | `textSecondary` | `#BBC5DB` | Secondary data columns & descriptions |
| Muted Text | `textMuted` | `#8996AE` | Metadata, hints, headers, timestamps |
| Primary Accent | `accentPrimary` | `#B49AF4` | Active indicator `▎`, focused command prompt, active progress pulse |
| Secondary Accent | `accentSecondary` | `#7DCFFF` | Key hints, provider tags, observed telemetry counters, elapsed timers |
| Success | `statusSuccess` | `#8FD5AE` | `Available`, `Authenticated`, `PASS`, `VERIFIED` |
| Warning | `statusWarning` | `#E4BD83` | `Rate limited`, `Shared quota scope`, `WARN`, `Cooldown` |
| Error | `statusError` | `#F7768E` | `Exhausted`, `Invalid key`, `FAIL`, `Overdue` |
| Selection Background | `selectionBg` | `#28243B` | Selected sidebar item, matrix row, account/URL row, palette item |

## 3. All 8 Complete Semantic Themes
Defined centrally in `src/ui/design-system/tokens.ts` and mirrored across `src/ui/themes.ts`, `terminal/schemes/obsidian-night.json`, and `desktop/terminal.py`:
1. `obsidian-night` (Default)
2. `tokyo-night` (Preserved legacy palette)
3. `cyberpunk` (Preserved legacy palette)
4. `midnight-aurora`
5. `emerald-matrix`
6. `pure-oled`
7. `porcelain-light`
8. `high-contrast` (Accessibility-focused)

## 4. Terminal Capabilities, Accessibility & Width Handling
- **Color Depth Downgrade:** TrueColor (24-bit) → ANSI 256-color → ANSI 16-color → `NO_COLOR` (0 ANSI escape bytes verified by `TUI-01`).
- **Iconography:** Terminal-safe Unicode (`✓`, `×`, `!`, `●`, `○`, `›`, `◇`, `↻`, `▸`, `▎`, `─`, `│`) with full ASCII fallbacks (`AUTOTASK_ASCII=1`). Zero Nerd Font dependency.
- **Unicode & Vietnamese Display Width:** `displayWidth()`, `clipAnsi()`, and `surfaceSlice()` in `src/ui/layout/responsive.ts` & `src/ui/tui/screen.ts` compute grapheme/codepoint cell widths without splitting ANSI SGR sequences.
- **Non-Color Status Clarity:** Every status pairs color with explicit icon and text (`Available`, `Rate limited`, `Exhausted`, `Not supported`, `Unknown`).
