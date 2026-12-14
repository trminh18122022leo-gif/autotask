/** Centralized Semantic Design Token System for AutoTask AI — Command Deck.
 * Obsidian Night is the default identity; preserves exact Tokyo Night & Cyberpunk hex contracts.
 */

export type ThemeName =
  | 'obsidian-night'
  | 'tokyo-night'
  | 'cyberpunk'
  | 'midnight-aurora'
  | 'emerald-matrix'
  | 'pure-oled'
  | 'porcelain-light'
  | 'high-contrast';

export const ALL_THEMES: readonly ThemeName[] = [
  'obsidian-night',
  'tokyo-night',
  'cyberpunk',
  'midnight-aurora',
  'emerald-matrix',
  'pure-oled',
  'porcelain-light',
  'high-contrast'
] as const;

export interface SemanticTokens {
  // Surfaces
  bg: string;
  sidebarBg: string;
  surfacePrimary: string;
  surfaceSecondary: string;
  surfaceElevated: string;
  // Borders
  borderSubtle: string;
  borderStandard: string;
  borderFocused: string;
  // Accents
  accentPrimary: string;
  accentSecondary: string;
  // Text hierarchy
  textPrimary: string;
  textHigh: string;
  textSecondary: string;
  textMuted: string;
  textDisabled: string;
  // Semantic status
  statusSuccess: string;
  statusWarning: string;
  statusError: string;
  statusInfo: string;
  statusProcessing: string;
  // Interactive selection
  selectionBg: string;
  selectionFg: string;
  // Badge surface fills
  badgeSuccessBg: string;
  badgeWarningBg: string;
  badgeErrorBg: string;
  badgeInfoBg: string;
  badgeAccentBg: string;
  badgeNeutralBg: string;
}

export interface ThemeMeta {
  id: ThemeName;
  displayName: string;
  shortTag: string;
  windowsTerminalName: string;
  description: string;
  isLight: boolean;
  isHighContrast: boolean;
  aliases: string[];
}

export const THEME_META: Record<ThemeName, ThemeMeta> = {
  'obsidian-night': {
    id: 'obsidian-night',
    displayName: 'Obsidian Night',
    shortTag: 'OBSIDIAN',
    windowsTerminalName: 'AutoTask Obsidian Night',
    description: 'Mặc định: nền obsidian trầm sâu, chữ rõ nét, nhấn tím-xanh tinh giản',
    isLight: false,
    isHighContrast: false,
    aliases: ['obsidian', 'obsidian-night', 'default', 'obs']
  },
  'tokyo-night': {
    id: 'tokyo-night',
    displayName: 'Tokyo Night',
    shortTag: 'TOKYO',
    windowsTerminalName: 'AutoTask Tokyo Night',
    description: 'Bảng màu Tokyo Night chuẩn (#1a1b26, #bb9af7, #7dcfff, #73daca)',
    isLight: false,
    isHighContrast: false,
    aliases: ['tokyo', 'tokyo-night', 'tn']
  },
  cyberpunk: {
    id: 'cyberpunk',
    displayName: 'Cyberpunk',
    shortTag: 'CYBER',
    windowsTerminalName: 'AutoTask Cyberpunk',
    description: 'Tương phản neon tinh chỉnh (#0b0614, #ff2bd6, #00f5ff, #fcee0a)',
    isLight: false,
    isHighContrast: false,
    aliases: ['cyber', 'cyberpunk', 'cp']
  },
  'midnight-aurora': {
    id: 'midnight-aurora',
    displayName: 'Midnight Aurora',
    shortTag: 'AURORA',
    windowsTerminalName: 'AutoTask Midnight Aurora',
    description: 'Xanh hải quân sâu với điểm nhấn lam-lục cực quang trầm ổn',
    isLight: false,
    isHighContrast: false,
    aliases: ['aurora', 'midnight', 'midnight-aurora']
  },
  'emerald-matrix': {
    id: 'emerald-matrix',
    displayName: 'Emerald Matrix',
    shortTag: 'EMERALD',
    windowsTerminalName: 'AutoTask Emerald Matrix',
    description: 'Nền lục bảo tối chuyên nghiệp, dịu mắt khi theo dõi log dài',
    isLight: false,
    isHighContrast: false,
    aliases: ['emerald', 'matrix', 'emerald-matrix']
  },
  'pure-oled': {
    id: 'pure-oled',
    displayName: 'Pure OLED',
    shortTag: 'OLED',
    windowsTerminalName: 'AutoTask Pure OLED',
    description: 'Đen tuyệt đối #000000 tối ưu màn hình OLED, viền tối giản',
    isLight: false,
    isHighContrast: false,
    aliases: ['oled', 'pure-oled', 'black']
  },
  'porcelain-light': {
    id: 'porcelain-light',
    displayName: 'Porcelain Light',
    shortTag: 'LIGHT',
    windowsTerminalName: 'AutoTask Porcelain Light',
    description: 'Giao diện sáng trung tính cho môi trường ánh sáng mạnh',
    isLight: true,
    isHighContrast: false,
    aliases: ['light', 'porcelain', 'porcelain-light']
  },
  'high-contrast': {
    id: 'high-contrast',
    displayName: 'High Contrast',
    shortTag: 'HC',
    windowsTerminalName: 'AutoTask High Contrast',
    description: 'Tương phản cao hỗ trợ trợ năng và phân biệt trạng thái rõ ràng',
    isLight: false,
    isHighContrast: true,
    aliases: ['hc', 'contrast', 'high-contrast', 'a11y']
  }
};

export const DESIGN_TOKENS: Record<ThemeName, SemanticTokens> = {
  'obsidian-night': {
    bg: '#0B0E14',
    sidebarBg: '#10141D',
    surfacePrimary: '#141925',
    surfaceSecondary: '#141925',
    surfaceElevated: '#171B29',
    borderSubtle: '#252B39',
    borderStandard: '#30384E',
    borderFocused: '#7163A0',
    accentPrimary: '#B49AF4',
    accentSecondary: '#7DCFFF',
    textPrimary: '#E2E5F0',
    textHigh: '#E2E5F0',
    textSecondary: '#BBC5DB',
    textMuted: '#8996AE',
    textDisabled: '#5E687E',
    statusSuccess: '#8FD5AE',
    statusWarning: '#E4BD83',
    statusError: '#F7768E',
    statusInfo: '#7DCFFF',
    statusProcessing: '#B49AF4',
    selectionBg: '#28243B',
    selectionFg: '#E2E5F0',
    badgeSuccessBg: '#162A22',
    badgeWarningBg: '#32291B',
    badgeErrorBg: '#361B25',
    badgeInfoBg: '#16273B',
    badgeAccentBg: '#28243B',
    badgeNeutralBg: '#171B29'
  },
  'tokyo-night': {
    bg: '#1a1b26',
    sidebarBg: '#16161e',
    surfacePrimary: '#1f2335',
    surfaceSecondary: '#24283b',
    surfaceElevated: '#292e42',
    borderSubtle: '#343b58',
    borderStandard: '#414868',
    borderFocused: '#9d7cd8',
    accentPrimary: '#bb9af7',
    accentSecondary: '#7dcfff',
    textPrimary: '#c0caf5',
    textHigh: '#e0e7ff',
    textSecondary: '#a9b1d6',
    textMuted: '#9aa5ce',
    textDisabled: '#565f89',
    statusSuccess: '#73daca',
    statusWarning: '#e0af68',
    statusError: '#f7768e',
    statusInfo: '#7aa2f7',
    statusProcessing: '#bb9af7',
    selectionBg: '#2e3552',
    selectionFg: '#e0e7ff',
    badgeSuccessBg: '#1b3532',
    badgeWarningBg: '#3a2e1d',
    badgeErrorBg: '#3d1e29',
    badgeInfoBg: '#1d2b47',
    badgeAccentBg: '#2e2447',
    badgeNeutralBg: '#24283b'
  },
  cyberpunk: {
    bg: '#0b0614',
    sidebarBg: '#10091e',
    surfacePrimary: '#150d27',
    surfaceSecondary: '#1c1233',
    surfaceElevated: '#251842',
    borderSubtle: '#321f52',
    borderStandard: '#452b69',
    borderFocused: '#a855f7',
    accentPrimary: '#ff2bd6',
    accentSecondary: '#00f5ff',
    textPrimary: '#f2eaff',
    textHigh: '#ffffff',
    textSecondary: '#c7b8e6',
    textMuted: '#a89bc2',
    textDisabled: '#6e5f8a',
    statusSuccess: '#73daca',
    statusWarning: '#fcee0a',
    statusError: '#ff2a5f',
    statusInfo: '#00f5ff',
    statusProcessing: '#a855f7',
    selectionBg: '#321a52',
    selectionFg: '#ffffff',
    badgeSuccessBg: '#163332',
    badgeWarningBg: '#3b3610',
    badgeErrorBg: '#3e1222',
    badgeInfoBg: '#0e323c',
    badgeAccentBg: '#3a1440',
    badgeNeutralBg: '#201536'
  },
  'midnight-aurora': {
    bg: '#0A1020',
    sidebarBg: '#0D1426',
    surfacePrimary: '#10182C',
    surfaceSecondary: '#16213A',
    surfaceElevated: '#1D2B4A',
    borderSubtle: '#223354',
    borderStandard: '#2C426B',
    borderFocused: '#5E8CE6',
    accentPrimary: '#7AA2F7',
    accentSecondary: '#5CE1E6',
    textPrimary: '#CBD8F5',
    textHigh: '#EBF2FF',
    textSecondary: '#9AB0DC',
    textMuted: '#738AB8',
    textDisabled: '#51668E',
    statusSuccess: '#6EE7B7',
    statusWarning: '#F2C97D',
    statusError: '#FB7185',
    statusInfo: '#60A5FA',
    statusProcessing: '#818CF8',
    selectionBg: '#1E3156',
    selectionFg: '#EBF2FF',
    badgeSuccessBg: '#12312A',
    badgeWarningBg: '#352B19',
    badgeErrorBg: '#3A1925',
    badgeInfoBg: '#162A4C',
    badgeAccentBg: '#1D2B4F',
    badgeNeutralBg: '#16213A'
  },
  'emerald-matrix': {
    bg: '#0A1311',
    sidebarBg: '#0D1815',
    surfacePrimary: '#101D1A',
    surfaceSecondary: '#152622',
    surfaceElevated: '#1C322D',
    borderSubtle: '#223D37',
    borderStandard: '#2C4F47',
    borderFocused: '#42B883',
    accentPrimary: '#34D399',
    accentSecondary: '#67E8F9',
    textPrimary: '#CBE6DC',
    textHigh: '#E8F7F1',
    textSecondary: '#98BFB2',
    textMuted: '#6E9689',
    textDisabled: '#4C6E63',
    statusSuccess: '#4ADE80',
    statusWarning: '#EAB308',
    statusError: '#F87171',
    statusInfo: '#38BDF8',
    statusProcessing: '#34D399',
    selectionBg: '#1B3A31',
    selectionFg: '#E8F7F1',
    badgeSuccessBg: '#133322',
    badgeWarningBg: '#332A12',
    badgeErrorBg: '#381B1E',
    badgeInfoBg: '#132D3B',
    badgeAccentBg: '#14332A',
    badgeNeutralBg: '#172824'
  },
  'pure-oled': {
    bg: '#000000',
    sidebarBg: '#06070B',
    surfacePrimary: '#0A0C12',
    surfaceSecondary: '#11141D',
    surfaceElevated: '#181C28',
    borderSubtle: '#222736',
    borderStandard: '#2F364A',
    borderFocused: '#8E7CC3',
    accentPrimary: '#C4A7F7',
    accentSecondary: '#7DCFFF',
    textPrimary: '#D2DAF0',
    textHigh: '#F5F7FF',
    textSecondary: '#9EA8C2',
    textMuted: '#78829E',
    textDisabled: '#545C73',
    statusSuccess: '#8CE08A',
    statusWarning: '#F0BD6E',
    statusError: '#FF6B84',
    statusInfo: '#7DB1FF',
    statusProcessing: '#C4A7F7',
    selectionBg: '#231F35',
    selectionFg: '#F5F7FF',
    badgeSuccessBg: '#122916',
    badgeWarningBg: '#2E2311',
    badgeErrorBg: '#33121A',
    badgeInfoBg: '#12223B',
    badgeAccentBg: '#211936',
    badgeNeutralBg: '#151822'
  },
  'porcelain-light': {
    bg: '#F7F8FA',
    sidebarBg: '#EEF1F6',
    surfacePrimary: '#FFFFFF',
    surfaceSecondary: '#EEF1F6',
    surfaceElevated: '#E4E9F2',
    borderSubtle: '#D6DCE8',
    borderStandard: '#BFC8DA',
    borderFocused: '#6D4AFF',
    accentPrimary: '#6246EA',
    accentSecondary: '#0284C7',
    textPrimary: '#1E2433',
    textHigh: '#0F131C',
    textSecondary: '#47526B',
    textMuted: '#64708A',
    textDisabled: '#94A0B8',
    statusSuccess: '#15803D',
    statusWarning: '#B45309',
    statusError: '#BE123C',
    statusInfo: '#1D4ED8',
    statusProcessing: '#6246EA',
    selectionBg: '#E6E1FC',
    selectionFg: '#1E144D',
    badgeSuccessBg: '#DCFCE7',
    badgeWarningBg: '#FEF3C7',
    badgeErrorBg: '#FFE4E6',
    badgeInfoBg: '#DBEAFE',
    badgeAccentBg: '#EDE9FE',
    badgeNeutralBg: '#E5E9F0'
  },
  'high-contrast': {
    bg: '#000000',
    sidebarBg: '#0A0A0A',
    surfacePrimary: '#0D0D0D',
    surfaceSecondary: '#1A1A1A',
    surfaceElevated: '#262626',
    borderSubtle: '#737373',
    borderStandard: '#A3A3A3',
    borderFocused: '#FFFFFF',
    accentPrimary: '#D8B4FE',
    accentSecondary: '#67E8F9',
    textPrimary: '#FFFFFF',
    textHigh: '#FFFFFF',
    textSecondary: '#E5E5E5',
    textMuted: '#BDBDBD',
    textDisabled: '#8A8A8A',
    statusSuccess: '#4ADE80',
    statusWarning: '#FACC15',
    statusError: '#FF5C77',
    statusInfo: '#60A5FA',
    statusProcessing: '#E879F9',
    selectionBg: '#FFFFFF',
    selectionFg: '#000000',
    badgeSuccessBg: '#0A3316',
    badgeWarningBg: '#3D3000',
    badgeErrorBg: '#450A14',
    badgeInfoBg: '#0B254D',
    badgeAccentBg: '#35144D',
    badgeNeutralBg: '#262626'
  }
};

export type SemanticStatus =
  | 'success'
  | 'warning'
  | 'error'
  | 'info'
  | 'running'
  | 'pending'
  | 'completed'
  | 'disconnected'
  | 'auth_required'
  | 'review_required'
  | 'unsupported'
  | 'unknown'
  // Quota Intelligence states (Section 26.8)
  | 'available'
  | 'near_limit'
  | 'exhausted'
  | 'rate_limited'
  | 'not_configured'
  | 'unavailable'
  | 'not_supported'
  | 'stale'
  | 'local';

export function resolveThemeAlias(input: string): ThemeName | null {
  const norm = input.trim().toLowerCase().replace(/\s+/g, '-');
  if (!norm) return null;
  for (const name of ALL_THEMES) {
    if (name === norm || THEME_META[name].aliases.includes(norm)) {
      return name;
    }
  }
  return null;
}

export function getTokens(themeName: ThemeName): SemanticTokens {
  return DESIGN_TOKENS[themeName] || DESIGN_TOKENS['obsidian-night'];
}
