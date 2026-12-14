# AutoTask AI — Keyboard Shortcuts & Interaction Guide

## 1. Persistent TUI Global Navigation
| Shortcut | Action |
|---|---|
| `Tab` / `Shift+Tab` | Cycle focus across `Sidebar` → `Workspace` → `Command Input` |
| `↑` / `↓` (or `k` / `j` outside input) | Move selection or scroll active workspace |
| `PgUp` / `PgDn` | Page scroll inside long workspace views |
| `Home` / `End` | Jump to top or bottom of list/view |
| `Enter` | Activate selected item or expand inline detail drawer |
| `1–9`, `0`, `d` (outside input) | Jump directly to any of the 11 sidebar screens |
| `/` | Focus dedicated Command Input bar |
| `Ctrl+K` | Open searchable Command Palette overlay (views + existing REPL commands) |
| `F1` or `?` (outside input) | Open contextual Keyboard Shortcuts & Commands overlay |
| `Esc` | Close overlay / collapse key detail / unfocus input / step back in Account Selector |
| `Ctrl+C` | Exit cleanly, restoring alternate screen, cursor visibility, and raw mode |

## 2. Contextual View Shortcuts
- **Account & URL Selector (In-Place):** `↑↓` select row · `1–9` quick pick · `Enter` continue/confirm · `n` add new account (suspends to secure OS Keyring CLI) · `g` guest mode · `b`/`Esc` back.
- **Quota Monitor:** `r` run standard probe · `a` run full scan (`quota --all`) · `w` open live watch console · `f` cycle provider filter · `s` cycle state filter · `↑↓` select Key×Model row · `Enter` toggle inline Key Detail drawer.
- **Model Center:** `↑↓` select profile (auto-shows masked key slots) · `q` jump to Quota Monitor · `t` test selected profile · `a` attach API key · `m` open full Model Center wizard.
- **Appearance:** `↑↓` live-preview all 8 themes across the entire TUI · `Enter` save theme · `m` toggle reduced motion · `o` open Appearance Studio.
- **System Doctor:** `r` re-run read-only preflight diagnostics.
- **Review & Run Logs:** `↑↓` select recent agent run · `Enter` view redacted Markdown summary · `Esc` return to run list.

## 3. Command Input & Preserved REPL Commands
- Ghost inline autocomplete (`getCommandSuggestion`) previews matching commands on input; `Tab` completes suggestion without ever auto-executing.
- `↑↓` navigates session command history.
- Preserves 100% of existing commands: `login`, `switch`, `account`, `key`, `key add`, `key stats`, `model`, `models`, `quota`, `quota full`, `quota watch`, `theme`, `logs`, `playbooks`, `status`, `close`, `help`, `exit`, plus natural-language agent tasks.
- Classic scrolling CLI fallback remains available anytime via `--classic`, `--legacy`, `AUTOTASK_CLASSIC=1`, single-prompt invocation, or non-TTY/piped I/O.
