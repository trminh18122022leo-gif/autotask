"""AutoTask Command Deck Python terminal primitives (Obsidian Night default + 8 themes).
Standard library only; NO_COLOR, FORCE_COLOR, and ASCII fallback compliant.
"""
import json
import os
import shutil
import sys
from pathlib import Path

THEMES = {
    'obsidian-night': {
        'label': 'Obsidian Night',
        'fg': (226, 229, 240), 'high': (226, 229, 240), 'muted': (137, 150, 174),
        'border': (48, 56, 78), 'purple': (180, 154, 244), 'violet': (113, 99, 160),
        'cyan': (125, 207, 255), 'aqua': (125, 207, 255), 'green': (143, 213, 174),
        'orange': (228, 189, 131), 'red': (247, 118, 142),
    },
    'tokyo-night': {
        'label': 'Tokyo Night',
        'fg': (192, 202, 245), 'high': (224, 231, 255), 'muted': (154, 165, 206),
        'border': (65, 72, 104), 'purple': (187, 154, 247), 'violet': (157, 124, 216),
        'cyan': (125, 207, 255), 'aqua': (115, 218, 202), 'green': (115, 218, 202),
        'orange': (255, 158, 100), 'red': (247, 118, 142),
    },
    'cyberpunk': {
        'label': 'Cyberpunk',
        'fg': (242, 234, 255), 'high': (255, 255, 255), 'muted': (168, 155, 194),
        'border': (69, 43, 105), 'purple': (255, 43, 214), 'violet': (168, 85, 247),
        'cyan': (0, 245, 255), 'aqua': (0, 245, 255), 'green': (115, 218, 202),
        'orange': (252, 238, 10), 'red': (255, 42, 95),
    },
    'midnight-aurora': {
        'label': 'Midnight Aurora',
        'fg': (203, 216, 245), 'high': (235, 242, 255), 'muted': (115, 138, 184),
        'border': (44, 66, 107), 'purple': (129, 140, 248), 'violet': (94, 140, 230),
        'cyan': (92, 225, 230), 'aqua': (110, 231, 183), 'green': (110, 231, 183),
        'orange': (242, 201, 125), 'red': (251, 113, 133),
    },
    'emerald-matrix': {
        'label': 'Emerald Matrix',
        'fg': (203, 230, 220), 'high': (232, 247, 241), 'muted': (110, 150, 137),
        'border': (44, 79, 71), 'purple': (52, 211, 153), 'violet': (66, 184, 131),
        'cyan': (103, 232, 249), 'aqua': (52, 211, 153), 'green': (74, 222, 128),
        'orange': (234, 179, 8), 'red': (248, 113, 113),
    },
    'pure-oled': {
        'label': 'Pure OLED',
        'fg': (210, 218, 240), 'high': (245, 247, 255), 'muted': (120, 130, 158),
        'border': (47, 54, 74), 'purple': (196, 167, 247), 'violet': (142, 124, 195),
        'cyan': (125, 207, 255), 'aqua': (140, 224, 138), 'green': (140, 224, 138),
        'orange': (240, 189, 110), 'red': (255, 107, 132),
    },
    'porcelain-light': {
        'label': 'Porcelain Light',
        'fg': (30, 36, 51), 'high': (15, 19, 28), 'muted': (100, 112, 138),
        'border': (191, 200, 218), 'purple': (98, 70, 234), 'violet': (109, 74, 255),
        'cyan': (2, 132, 199), 'aqua': (13, 148, 136), 'green': (21, 128, 61),
        'orange': (180, 83, 9), 'red': (190, 18, 60),
    },
    'high-contrast': {
        'label': 'High Contrast',
        'fg': (255, 255, 255), 'high': (255, 255, 255), 'muted': (189, 189, 189),
        'border': (163, 163, 163), 'purple': (216, 180, 254), 'violet': (232, 121, 249),
        'cyan': (103, 232, 249), 'aqua': (74, 222, 128), 'green': (74, 222, 128),
        'orange': (250, 204, 21), 'red': (255, 92, 119),
    },
}

# Preserve COLORS export for backward compatibility
COLORS = {k: v for k, v in THEMES['obsidian-night'].items() if k != 'label'}


def current_theme_name():
    try:
        state = json.loads((Path(__file__).resolve().parents[1] / '.private' / 'theme.json').read_text('utf-8'))
        name = state.get('theme')
        if name in THEMES:
            return name
    except (OSError, ValueError, TypeError):
        pass
    return 'obsidian-night'


def current_palette():
    t = THEMES.get(current_theme_name(), THEMES['obsidian-night'])
    return {k: v for k, v in t.items() if k != 'label'}


def _use_unicode():
    if os.environ.get('AUTOTASK_ASCII') == '1' or os.environ.get('AUTOTASK_UNICODE') == '0':
        return False
    if sys.platform == 'win32':
        return True
    if os.environ.get('TERM', '').lower() == 'dumb':
        return False
    return True


def _icons():
    if _use_unicode():
        return {'h': '─', 'v': '│', 'nav': '›', 'ok': '✓', 'fail': '×', 'warn': '!', 'info': '◇'}
    return {'h': '-', 'v': '|', 'nav': '>', 'ok': '[OK]', 'fail': '[X]', 'warn': '[!]', 'info': 'i'}


def enabled():
    if os.environ.get('NO_COLOR'):
        return False
    if os.environ.get('FORCE_COLOR') == '0':
        return False
    return sys.stdout.isatty() or os.environ.get('FORCE_COLOR') not in (None, '', '0')


def paint(s, tone='fg', bold=False):
    s = str(s)
    if not enabled():
        return s
    palette = current_palette()
    r, g, b = palette.get(tone, palette['fg'])
    return f'\033[{"1;" if bold else ""}38;2;{r};{g};{b}m{s}\033[0m'


def _width():
    return max(44, min(114, shutil.get_terminal_size((92, 24)).columns - 2))


def section(label):
    w = _width()
    ic = _icons()
    title = str(label)
    rule_len = max(2, w - len(title) - 1)
    print('\n' + paint(title, 'high', True) + ' ' + paint(ic['h'] * rule_len, 'border'))


def header(name='MODEL VAULT'):
    w = _width()
    ic = _icons()
    theme_label = THEMES.get(current_theme_name(), THEMES['obsidian-night'])['label']
    left_plain = f'AutoTask AI {ic["v"]} Command Deck'
    right_plain = f'[{theme_label}]'
    pad_top = max(2, w - len(left_plain) - len(right_plain))
    print('\n' + paint(ic['h'] * w, 'border'))
    print(
        paint('AutoTask AI', 'high', True)
        + paint(f' {ic["v"]} ', 'border')
        + paint('Command Deck', 'purple', True)
        + ' ' * pad_top
        + paint(right_plain, 'cyan')
    )
    print(paint(f'{name}', 'cyan', True))
    print(paint(ic['h'] * w, 'border'))


def entry(key, value, tone='fg'):
    print(paint('  ' + str(key)[:22].ljust(24), 'muted') + paint(value, tone))


def choice(key, label, description=''):
    desc = paint('   ' + description, 'muted') if description else ''
    print(paint(f'  [{key}] ', 'purple', True) + paint(label, 'high', True) + desc)


def notice(text, tone='cyan'):
    ic = _icons()
    glyph = ic['ok'] if tone == 'green' else ic['fail'] if tone == 'red' else ic['warn'] if tone == 'orange' else ic['info']
    print('  ' + paint(glyph + ' ', tone, tone in ('green', 'red', 'orange')) + paint(text, 'fg'))


def prompt(text):
    ic = _icons()
    return input(paint(f'  {ic["nav"]} ', 'purple', True) + paint(f'{text}  {ic["nav"]}  ', 'cyan'))


def preview():
    header('MODEL VAULT · PYTHON TERMINAL PREVIEW')
    section('Configuration')
    entry('THEME', THEMES[current_theme_name()]['label'], 'purple')
    entry('PROFILES', '0 configured', 'orange')
    entry('KEY STORAGE', 'Windows Credential Manager', 'aqua')
    section('Actions')
    choice('1', 'Add Model', 'Provider / model ID / private key')
    choice('2', 'Set Default')
    choice('3', 'Remove Model')
    choice('0', 'Back')
    notice('Empty install: no API key or profile is included')


if __name__ == '__main__':
    preview()
