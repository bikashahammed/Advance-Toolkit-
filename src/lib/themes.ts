export type UiThemeId =
  | 'neon-blue'
  | 'purple-galaxy'
  | 'emerald-green'
  | 'golden-amber'
  | 'light-premium'
  | 'ocean-wave';

export type HomeThemeId =
  | 'sapphire-command'
  | 'cosmic-violet'
  | 'emerald-analytics'
  | 'solar-gold'
  | 'clean-frost-light';

export type AllToolsThemeId =
  | 'obsidian-blue'
  | 'neon-aurora'
  | 'emerald-matrix'
  | 'amber-forge'
  | 'crystal-light'
  | 'deep-cyber';

export type ToolInteriorThemeId =
  | 'azure-horizon'
  | 'cyber-emerald'
  | 'nordic-snow'
  | 'royal-amethyst'
  | 'ocean-teal';

export interface UnifiedThemePreset {
  id: UiThemeId;
  badge: string;
  name: string;
  mode: 'dark' | 'light';
  subtitle: string;
  previewGradient: string;
  thumbBg: string;
  thumbSidebar: string;
  thumbCard: string;
  thumbBorder: string;
  accent: string;
  accentSecondary: string;
  glow: string;
  defaultSlideIndex: number;
}

export const UI_THEME_PRESETS: UnifiedThemePreset[] = [
  {
    id: 'neon-blue',
    badge: 'Theme 1',
    name: 'Neon Blue Glow',
    mode: 'dark',
    subtitle: 'Deep navy-black canvas with electric blue & cyan glowing borders and neon icons.',
    previewGradient: 'linear-gradient(135deg, #050b18 0%, #0d2a6b 55%, #0ea5e9 100%)',
    thumbBg: '#060e20',
    thumbSidebar: '#0a1632',
    thumbCard: '#0f2044',
    thumbBorder: '#38bdf8',
    accent: '#2563EB',
    accentSecondary: '#06B6D4',
    glow: 'rgba(14, 165, 233, 0.45)',
    defaultSlideIndex: 0,
  },
  {
    id: 'purple-galaxy',
    badge: 'Theme 2',
    name: 'Purple Galaxy',
    mode: 'dark',
    subtitle: 'Deep black & dark purple cosmos with violet, magenta & electric gradient cards.',
    previewGradient: 'linear-gradient(135deg, #090414 0%, #5b21b6 55%, #ec4899 100%)',
    thumbBg: '#0b0518',
    thumbSidebar: '#14092c',
    thumbCard: '#1e0e40',
    thumbBorder: '#c084fc',
    accent: '#9333EA',
    accentSecondary: '#EC4899',
    glow: 'rgba(192, 132, 252, 0.45)',
    defaultSlideIndex: 1,
  },
  {
    id: 'emerald-green',
    badge: 'Theme 3',
    name: 'Emerald Green',
    mode: 'dark',
    subtitle: 'Deep charcoal-black SaaS canvas with emerald green & neon lime accents.',
    previewGradient: 'linear-gradient(135deg, #040f0b 0%, #065f46 55%, #22c55e 100%)',
    thumbBg: '#05120d',
    thumbSidebar: '#081e16',
    thumbCard: '#0c2c20',
    thumbBorder: '#34d399',
    accent: '#10B981',
    accentSecondary: '#22C55E',
    glow: 'rgba(52, 211, 153, 0.42)',
    defaultSlideIndex: 2,
  },
  {
    id: 'golden-amber',
    badge: 'Theme 4',
    name: 'Golden Amber',
    mode: 'dark',
    subtitle: 'Luxury black-charcoal surface with warm golden, amber & copper highlights.',
    previewGradient: 'linear-gradient(135deg, #0d0904 0%, #92400e 55%, #fbbf24 100%)',
    thumbBg: '#100a04',
    thumbSidebar: '#1b1206',
    thumbCard: '#261a09',
    thumbBorder: '#fbbf24',
    accent: '#F59E0B',
    accentSecondary: '#EA580C',
    glow: 'rgba(251, 191, 36, 0.42)',
    defaultSlideIndex: 3,
  },
  {
    id: 'light-premium',
    badge: 'Theme 5',
    name: 'Light Premium',
    mode: 'light',
    subtitle: 'Clean white & airy sky-blue daylight workspace with sharp cyan-blue depth.',
    previewGradient: 'linear-gradient(135deg, #f8fbff 0%, #dbeafe 55%, #7dd3fc 100%)',
    thumbBg: '#f2f7ff',
    thumbSidebar: '#ffffff',
    thumbCard: '#ffffff',
    thumbBorder: '#3b82f6',
    accent: '#2563EB',
    accentSecondary: '#0284C7',
    glow: 'rgba(37, 99, 235, 0.25)',
    defaultSlideIndex: 4,
  },
  {
    id: 'ocean-wave',
    badge: 'Theme 6',
    name: 'Ocean Wave',
    mode: 'dark',
    subtitle: 'Deep abyssal ocean blue with luminous cyan, turquoise & aqua wave accents.',
    previewGradient: 'linear-gradient(135deg, #031322 0%, #0e7490 55%, #2dd4bf 100%)',
    thumbBg: '#041526',
    thumbSidebar: '#07223a',
    thumbCard: '#0c304f',
    thumbBorder: '#22d3ee',
    accent: '#06B6D4',
    accentSecondary: '#2DD4BF',
    glow: 'rgba(34, 211, 238, 0.45)',
    defaultSlideIndex: 0,
  },
];

export function resolveUiThemePreset(id?: string): UnifiedThemePreset {
  return UI_THEME_PRESETS.find((t) => t.id === id) || UI_THEME_PRESETS[0];
}

export type RecentActivityThemeId = 'auto' | UiThemeId;

export interface RecentActivityThemeMeta {
  id: UiThemeId;
  badge: string;
  name: string;
  subtitle: string;
  layout: 'timeline' | 'split-clock' | 'timeline-bars' | 'split-bell' | 'split-checklist' | 'split-wave';
  isLight: boolean;
  cardBg: string;
  borderColor: string;
  glowColor: string;
  accentHex: string;
  dotColor: string;
  rowBg: string;
  buttonBg: string;
  buttonText: string;
}

export const RECENT_ACTIVITY_THEMES: RecentActivityThemeMeta[] = [
  {
    id: 'neon-blue',
    badge: 'Theme 1',
    name: 'Neon Blue Timeline',
    subtitle: 'Glowing cyan timeline rail with square badges on deep navy glass.',
    layout: 'timeline',
    isLight: false,
    cardBg: 'linear-gradient(155deg, #061332 0%, #091d4a 52%, #050d22 100%)',
    borderColor: 'rgba(56, 189, 248, 0.72)',
    glowColor: 'rgba(14, 165, 233, 0.42)',
    accentHex: '#38BDF8',
    dotColor: '#22D3EE',
    rowBg: 'rgba(12, 31, 74, 0.72)',
    buttonBg: 'linear-gradient(135deg, #2563EB 0%, #06B6D4 100%)',
    buttonText: '#FFFFFF',
  },
  {
    id: 'purple-galaxy',
    badge: 'Theme 2',
    name: 'Purple Galaxy Clock',
    subtitle: 'Glowing violet clock & calendar split with cosmic magenta rows.',
    layout: 'split-clock',
    isLight: false,
    cardBg: 'linear-gradient(145deg, #160733 0%, #2a0c5e 52%, #0d051f 100%)',
    borderColor: 'rgba(217, 70, 239, 0.72)',
    glowColor: 'rgba(192, 132, 252, 0.45)',
    accentHex: '#E879F9',
    dotColor: '#D946EF',
    rowBg: 'rgba(42, 16, 86, 0.72)',
    buttonBg: 'linear-gradient(135deg, #9333EA 0%, #EC4899 100%)',
    buttonText: '#FFFFFF',
  },
  {
    id: 'emerald-green',
    badge: 'Theme 3',
    name: 'Emerald Growth Bars',
    subtitle: 'Charcoal-emerald timeline rail with ascending growth bars accent.',
    layout: 'timeline-bars',
    isLight: false,
    cardBg: 'linear-gradient(150deg, #041d14 0%, #073523 55%, #03120c 100%)',
    borderColor: 'rgba(34, 197, 94, 0.72)',
    glowColor: 'rgba(16, 185, 129, 0.42)',
    accentHex: '#4ADE80',
    dotColor: '#22C55E',
    rowBg: 'rgba(8, 43, 29, 0.75)',
    buttonBg: 'linear-gradient(135deg, #059669 0%, #22C55E 100%)',
    buttonText: '#FFFFFF',
  },
  {
    id: 'golden-amber',
    badge: 'Theme 4',
    name: 'Golden Amber Bell',
    subtitle: 'Obsidian-gold split card with pedestal notification bell & live badge.',
    layout: 'split-bell',
    isLight: false,
    cardBg: 'linear-gradient(145deg, #191003 0%, #3a2306 52%, #110b02 100%)',
    borderColor: 'rgba(251, 191, 36, 0.75)',
    glowColor: 'rgba(245, 158, 11, 0.44)',
    accentHex: '#FBBF24',
    dotColor: '#F59E0B',
    rowBg: 'rgba(44, 28, 7, 0.76)',
    buttonBg: 'linear-gradient(135deg, #D97706 0%, #F59E0B 100%)',
    buttonText: '#FFFFFF',
  },
  {
    id: 'light-premium',
    badge: 'Theme 5',
    name: 'Light Premium Checklist',
    subtitle: 'Crisp white & sky-blue daylight checklist split with sharp blue timeline.',
    layout: 'split-checklist',
    isLight: true,
    cardBg: 'linear-gradient(145deg, #FFFFFF 0%, #EDF5FF 55%, #DBEAFE 100%)',
    borderColor: 'rgba(59, 130, 246, 0.48)',
    glowColor: 'rgba(37, 99, 235, 0.22)',
    accentHex: '#2563EB',
    dotColor: '#2563EB',
    rowBg: 'rgba(255, 255, 255, 0.92)',
    buttonBg: 'linear-gradient(135deg, #DBEAFE 0%, #BFDBFE 100%)',
    buttonText: '#1D4ED8',
  },
  {
    id: 'ocean-wave',
    badge: 'Theme 6',
    name: 'Ocean Wave Tracker',
    subtitle: 'Deep abyssal ocean waves with upward arrows & luminous cyan panel.',
    layout: 'split-wave',
    isLight: false,
    cardBg: 'linear-gradient(150deg, #031526 0%, #09355c 54%, #04192e 100%)',
    borderColor: 'rgba(34, 211, 238, 0.72)',
    glowColor: 'rgba(6, 182, 212, 0.44)',
    accentHex: '#22D3EE',
    dotColor: '#06B6D4',
    rowBg: 'rgba(8, 43, 74, 0.76)',
    buttonBg: 'linear-gradient(135deg, #06B6D4 0%, #2DD4BF 100%)',
    buttonText: '#04202C',
  },
];

export function resolveRecentActivityTheme(
  recentActivityTheme?: string,
  globalUiTheme?: string
): RecentActivityThemeMeta {
  const effectiveId =
    recentActivityTheme && recentActivityTheme !== 'auto'
      ? recentActivityTheme
      : globalUiTheme || 'neon-blue';
  return RECENT_ACTIVITY_THEMES.find((t) => t.id === effectiveId) || RECENT_ACTIVITY_THEMES[0];
}

export interface ThemePresetMeta<T extends string = string> {
  id: T;
  name: string;
  subtitle: string;
  previewGradient: string;
  accent: string;
  glow: string;
  surfaceTint: string;
}

export const HOME_THEME_PRESETS: ThemePresetMeta<HomeThemeId>[] = [
  {
    id: 'sapphire-command',
    name: 'Sapphire Command',
    subtitle: 'Glowing electric blue command canvas',
    previewGradient: 'linear-gradient(135deg, #06132b 0%, #0f2f6d 55%, #0ea5e9 100%)',
    accent: '#2563EB',
    glow: 'rgba(14, 165, 233, 0.42)',
    surfaceTint: '#0b1936',
  },
  {
    id: 'cosmic-violet',
    name: 'Cosmic Violet',
    subtitle: 'Ultraviolet aurora with magenta sheen',
    previewGradient: 'linear-gradient(135deg, #16092f 0%, #4c1d95 55%, #ec4899 100%)',
    accent: '#7C3AED',
    glow: 'rgba(168, 85, 247, 0.44)',
    surfaceTint: '#1b1038',
  },
  {
    id: 'emerald-analytics',
    name: 'Emerald Matrix',
    subtitle: 'Emerald studio with luminous highlights',
    previewGradient: 'linear-gradient(135deg, #041d15 0%, #065f46 55%, #10b981 100%)',
    accent: '#059669',
    glow: 'rgba(16, 185, 129, 0.42)',
    surfaceTint: '#072219',
  },
  {
    id: 'solar-gold',
    name: 'Solar Gold',
    subtitle: 'Warm obsidian executive dashboard',
    previewGradient: 'linear-gradient(135deg, #1f1404 0%, #78350f 55%, #f59e0b 100%)',
    accent: '#D97706',
    glow: 'rgba(245, 158, 11, 0.42)',
    surfaceTint: '#1d1407',
  },
  {
    id: 'clean-frost-light',
    name: 'Clean Frost',
    subtitle: 'Airy frosted daylight glass canvas',
    previewGradient: 'linear-gradient(135deg, #e0f2fe 0%, #eff6ff 55%, #bae6fd 100%)',
    accent: '#0284C7',
    glow: 'rgba(56, 189, 248, 0.34)',
    surfaceTint: '#f0f9ff',
  },
];

export const ALL_TOOLS_THEME_PRESETS: ThemePresetMeta<AllToolsThemeId>[] = [
  {
    id: 'obsidian-blue',
    name: 'Obsidian Blue',
    subtitle: 'Deep blue holographic directory cards',
    previewGradient: 'linear-gradient(135deg, #061534 0%, #1d4ed8 60%, #38bdf8 100%)',
    accent: '#2563EB',
    glow: 'rgba(59, 130, 246, 0.42)',
    surfaceTint: '#0a1c42',
  },
  {
    id: 'neon-aurora',
    name: 'Neon Aurora',
    subtitle: 'Violet-magenta rocket gradient directory',
    previewGradient: 'linear-gradient(135deg, #1b0b3b 0%, #6d28d9 60%, #ec4899 100%)',
    accent: '#9333EA',
    glow: 'rgba(217, 70, 239, 0.42)',
    surfaceTint: '#210e42',
  },
  {
    id: 'emerald-matrix',
    name: 'Emerald Matrix',
    subtitle: 'Forest emerald tiles with luminous border glow',
    previewGradient: 'linear-gradient(135deg, #042117 0%, #047857 60%, #22c55e 100%)',
    accent: '#10B981',
    glow: 'rgba(34, 197, 94, 0.40)',
    surfaceTint: '#05271b',
  },
  {
    id: 'amber-forge',
    name: 'Amber Forge',
    subtitle: 'Burnished gold & copper geometric directory',
    previewGradient: 'linear-gradient(135deg, #1e1304 0%, #b45309 60%, #fbbf24 100%)',
    accent: '#F59E0B',
    glow: 'rgba(251, 191, 36, 0.42)',
    surfaceTint: '#211606',
  },
  {
    id: 'crystal-light',
    name: 'Crystal Light',
    subtitle: 'Daylight frosted directory with sharp blue buttons',
    previewGradient: 'linear-gradient(135deg, #f8fafc 0%, #dbeafe 60%, #7dd3fc 100%)',
    accent: '#2563EB',
    glow: 'rgba(37, 99, 235, 0.25)',
    surfaceTint: '#f1f5f9',
  },
  {
    id: 'deep-cyber',
    name: 'Deep Cyber',
    subtitle: 'Cobalt-indigo cyber globe directory surface',
    previewGradient: 'linear-gradient(135deg, #030b24 0%, #1e40af 55%, #06b6d4 100%)',
    accent: '#0EA5E9',
    glow: 'rgba(6, 182, 212, 0.45)',
    surfaceTint: '#081436',
  },
];

export const TOOL_INTERIOR_THEME_PRESETS: ThemePresetMeta<ToolInteriorThemeId>[] = [
  {
    id: 'azure-horizon',
    name: 'Azure Horizon',
    subtitle: 'Cobalt tool header wave & focused blue controls',
    previewGradient: 'linear-gradient(135deg, #07193c 0%, #1d4ed8 60%, #0ea5e9 100%)',
    accent: '#2563EB',
    glow: 'rgba(37, 99, 235, 0.36)',
    surfaceTint: '#0b1e44',
  },
  {
    id: 'cyber-emerald',
    name: 'Cyber Emerald',
    subtitle: 'Emerald skyline tool header & bright green bar',
    previewGradient: 'linear-gradient(135deg, #041d14 0%, #065f46 60%, #22c55e 100%)',
    accent: '#16A34A',
    glow: 'rgba(34, 197, 94, 0.36)',
    surfaceTint: '#052318',
  },
  {
    id: 'nordic-snow',
    name: 'Nordic Snow',
    subtitle: 'Clean daylight workspace with azure skyline',
    previewGradient: 'linear-gradient(135deg, #f8fafc 0%, #dbeafe 60%, #93c5fd 100%)',
    accent: '#2563EB',
    glow: 'rgba(37, 99, 235, 0.22)',
    surfaceTint: '#eff6ff',
  },
  {
    id: 'royal-amethyst',
    name: 'Royal Amethyst',
    subtitle: 'Ultraviolet graph header & vivid violet CTA',
    previewGradient: 'linear-gradient(135deg, #1b0933 0%, #7e22ce 60%, #ec4899 100%)',
    accent: '#9333EA',
    glow: 'rgba(168, 85, 247, 0.38)',
    surfaceTint: '#220b3d',
  },
  {
    id: 'ocean-teal',
    name: 'Ocean Teal',
    subtitle: 'Deep teal-cyan data horizon & aqua bars',
    previewGradient: 'linear-gradient(135deg, #042430 0%, #0e7490 60%, #22d3ee 100%)',
    accent: '#0891B2',
    glow: 'rgba(34, 211, 238, 0.38)',
    surfaceTint: '#062a38',
  },
];

export const TOOL_ICON_GLOW_MAP: Record<string, { from: string; to: string; glow: string }> = {
  'link-extractor': { from: '#2563EB', to: '#06B6D4', glow: 'rgba(37, 99, 235, 0.55)' },
  'url-cleaner': { from: '#0EA5E9', to: '#38BDF8', glow: 'rgba(14, 165, 233, 0.55)' },
  'duplicate-url-remover': { from: '#7C3AED', to: '#A855F7', glow: 'rgba(124, 58, 237, 0.55)' },
  'redirect-url-analyzer': { from: '#EA580C', to: '#FB923C', glow: 'rgba(234, 88, 12, 0.52)' },
  'website-data-extractor': { from: '#059669', to: '#10B981', glow: 'rgba(5, 150, 105, 0.52)' },
  'website-analyzer': { from: '#1D4ED8', to: '#3B82F6', glow: 'rgba(29, 78, 216, 0.55)' },
  'domain-info': { from: '#0D9488', to: '#2DD4BF', glow: 'rgba(13, 148, 136, 0.52)' },
  'technology-detector': { from: '#9333EA', to: '#EC4899', glow: 'rgba(147, 51, 234, 0.55)' },
  'business-info-collector': { from: '#D97706', to: '#FBBF24', glow: 'rgba(217, 119, 6, 0.52)' },
  'business-website-finder': { from: '#2563EB', to: '#60A5FA', glow: 'rgba(37, 99, 235, 0.52)' },
  'business-contact-research': { from: '#10B981', to: '#6366F1', glow: 'rgba(16, 185, 129, 0.58)' },
  'social-profile-organizer': { from: '#DB2777', to: '#F472B6', glow: 'rgba(219, 39, 119, 0.52)' },
  'profile-name-short-url': { from: '#EC4899', to: '#8B5CF6', glow: 'rgba(168, 85, 247, 0.58)' },
  'business-info-extractor': { from: '#4F46E5', to: '#818CF8', glow: 'rgba(79, 70, 229, 0.55)' },
  'linkedin-mail-hunter': { from: '#0284C7', to: '#38BDF8', glow: 'rgba(2, 132, 199, 0.55)' },
  'mail-hunter': { from: '#059669', to: '#34D399', glow: 'rgba(5, 150, 105, 0.52)' },
  'csv-importer': { from: '#16A34A', to: '#4ADE80', glow: 'rgba(22, 163, 74, 0.52)' },
  'csv-exporter': { from: '#0D9488', to: '#2DD4BF', glow: 'rgba(13, 148, 136, 0.52)' },
  'excel-data-cleaner': { from: '#22C55E', to: '#10B981', glow: 'rgba(34, 197, 94, 0.52)' },
  'data-formatter': { from: '#6366F1', to: '#38BDF8', glow: 'rgba(99, 102, 241, 0.52)' },
  'data-validator': { from: '#2563EB', to: '#14B8A6', glow: 'rgba(37, 99, 235, 0.52)' },
  'bulk-url-checker': { from: '#0891B2', to: '#22D3EE', glow: 'rgba(8, 145, 178, 0.55)' },
  'totp-2fa-analyzer': { from: '#16A34A', to: '#06B6D4', glow: 'rgba(22, 163, 74, 0.52)' },
  'b2b-lead-enrichment': { from: '#2563EB', to: '#7C3AED', glow: 'rgba(99, 102, 241, 0.55)' },
  'email-verification-tool': { from: '#10B981', to: '#06B6D4', glow: 'rgba(16, 185, 129, 0.55)' },
  'advanced-email-finder': { from: '#6366F1', to: '#EC4899', glow: 'rgba(139, 92, 246, 0.55)' },
  'advanced-excel-duplicate-remover': { from: '#059669', to: '#34D399', glow: 'rgba(5, 150, 105, 0.52)' },
  'advanced-identity-generator': { from: '#7C3AED', to: '#3B82F6', glow: 'rgba(124, 58, 237, 0.55)' },
  'linkbridge-linkedin-launcher': { from: '#0A66C2', to: '#38BDF8', glow: 'rgba(10, 102, 194, 0.58)' },
  'bulk-search': { from: '#F59E0B', to: '#EC4899', glow: 'rgba(245, 158, 11, 0.55)' },
  'review-finder': { from: '#06B6D4', to: '#A855F7', glow: 'rgba(56, 189, 248, 0.6)' },
  'gmaps-business-extractor': { from: '#9333EA', to: '#06B6D4', glow: 'rgba(34, 211, 238, 0.62)' },
};

export function getToolGlowStyle(toolId: string, fallbackAccent = '#2563EB') {
  const entry = TOOL_ICON_GLOW_MAP[toolId] || {
    from: fallbackAccent,
    to: '#06B6D4',
    glow: 'rgba(37, 99, 235, 0.5)',
  };
  return {
    background: `linear-gradient(145deg, ${entry.from} 0%, ${entry.to} 100%)`,
    boxShadow: `0 6px 18px -3px ${entry.glow}, inset 0 1px 1px rgba(255, 255, 255, 0.45)`,
  };
}
