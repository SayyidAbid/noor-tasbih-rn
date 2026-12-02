import { ThemeId } from '../types/models';

export interface ThemeIconColors {
  counter: string;
  list: string;
  stats: string;
  ring: string;
  bio: string;
  settings: string;
  sound: string;
  group: string;
}

export interface AppTheme {
  id: ThemeId;
  name: string;
  subtitle: string;
  background: string;
  surface: string;
  surfaceElevated: string;
  accent: string;
  accentMuted: string;
  accentContrast: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  beadBase: string;
  beadHighlight: string;
  beadShadow: string;
  cordColor: string;
  monochromeIcons: boolean;
  isStealth: boolean;
  stealthDimOpacity: number;
  iconColors: ThemeIconColors;
}

// Strict Zero-Green Policy: zero green, teal, or emerald colors anywhere.
const COLORED_ICONS: ThemeIconColors = {
  counter: '#f5b041', // champagne gold
  list: '#38bdf8', // sky slate
  stats: '#a78bfa', // soft violet
  ring: '#e09f5a', // warm bronze
  bio: '#fb7185', // soft coral rose
  settings: '#d4d4d8', // zinc
  sound: '#fbbf24', // amber
  group: '#60a5fa', // sky blue
};

const MONO_ICONS: ThemeIconColors = {
  counter: '#e4e4e7',
  list: '#e4e4e7',
  stats: '#e4e4e7',
  ring: '#e4e4e7',
  bio: '#e4e4e7',
  settings: '#d4d4d8',
  sound: '#e4e4e7',
  group: '#e4e4e7',
};

const STEALTH_ICONS: ThemeIconColors = {
  counter: '#3f3f46',
  list: '#3f3f46',
  stats: '#3f3f46',
  ring: '#3f3f46',
  bio: '#3f3f46',
  settings: '#3f3f46',
  sound: '#3f3f46',
  group: '#3f3f46',
};

export const THEMES: Record<ThemeId, AppTheme> = {
  mono_color: {
    id: 'mono_color',
    name: 'Monochrome + Color Icons',
    subtitle: 'Obsidian & zinc with subtle icon accents',
    background: '#09090b',
    surface: '#18181b',
    surfaceElevated: '#222227',
    accent: '#f4f4f5',
    accentMuted: '#3f3f46',
    accentContrast: '#09090b',
    textPrimary: '#fafafa',
    textSecondary: '#a1a1aa',
    border: '#27272a',
    beadBase: '#27272a',
    beadHighlight: '#71717a',
    beadShadow: '#09090b',
    cordColor: '#52525b',
    monochromeIcons: false,
    isStealth: false,
    stealthDimOpacity: 1,
    iconColors: COLORED_ICONS,
  },
  mono_grey: {
    id: 'mono_grey',
    name: 'Monochrome Pure Greyscale',
    subtitle: 'Obsidian & zinc with monochrome icons',
    background: '#09090b',
    surface: '#18181b',
    surfaceElevated: '#222227',
    accent: '#f4f4f5',
    accentMuted: '#3f3f46',
    accentContrast: '#09090b',
    textPrimary: '#fafafa',
    textSecondary: '#a1a1aa',
    border: '#27272a',
    beadBase: '#27272a',
    beadHighlight: '#71717a',
    beadShadow: '#09090b',
    cordColor: '#52525b',
    monochromeIcons: true,
    isStealth: false,
    stealthDimOpacity: 1,
    iconColors: MONO_ICONS,
  },
  sand: {
    id: 'sand',
    name: 'Sand',
    subtitle: 'Desert sandstone & warm bronze',
    background: '#1c1512',
    surface: '#281e1a',
    surfaceElevated: '#332722',
    accent: '#e09f5a',
    accentMuted: '#593d26',
    accentContrast: '#1c1512',
    textPrimary: '#f7ece1',
    textSecondary: '#c4ab97',
    border: '#3f3029',
    beadBase: '#453126',
    beadHighlight: '#e09f5a',
    beadShadow: '#140e0c',
    cordColor: '#7a5a43',
    monochromeIcons: false,
    isStealth: false,
    stealthDimOpacity: 1,
    iconColors: {
      ...COLORED_ICONS,
      counter: '#e09f5a',
      ring: '#f0b878',
    },
  },
  royal: {
    id: 'royal',
    name: 'Royal',
    subtitle: 'Imperial velvet & champagne gold',
    background: '#140d26',
    surface: '#1f1538',
    surfaceElevated: '#2b1e4a',
    accent: '#f5b041',
    accentMuted: '#543c1a',
    accentContrast: '#140d26',
    textPrimary: '#f8f4ff',
    textSecondary: '#bcb0d4',
    border: '#352659',
    beadBase: '#312154',
    beadHighlight: '#f5b041',
    beadShadow: '#0d081a',
    cordColor: '#7a63a8',
    monochromeIcons: false,
    isStealth: false,
    stealthDimOpacity: 1,
    iconColors: {
      ...COLORED_ICONS,
      counter: '#f5b041',
      ring: '#f7c56b',
    },
  },
  calm: {
    id: 'calm',
    name: 'Calm',
    subtitle: 'Nordic slate & clear sky accent',
    background: '#0f172a',
    surface: '#1e293b',
    surfaceElevated: '#273549',
    accent: '#38bdf8',
    accentMuted: '#1e425e',
    accentContrast: '#0f172a',
    textPrimary: '#f1f5f9',
    textSecondary: '#94a3b8',
    border: '#334155',
    beadBase: '#273549',
    beadHighlight: '#38bdf8',
    beadShadow: '#090f1d',
    cordColor: '#475569',
    monochromeIcons: false,
    isStealth: false,
    stealthDimOpacity: 1,
    iconColors: {
      ...COLORED_ICONS,
      counter: '#38bdf8',
      ring: '#7dd3fc',
    },
  },
  stealth_amoled: {
    id: 'stealth_amoled',
    name: 'Stealth AMOLED Saver',
    subtitle: 'True black low-power night mode',
    background: '#000000',
    surface: '#000000',
    surfaceElevated: '#000000',
    accent: '#3f3f46',
    accentMuted: '#18181b',
    accentContrast: '#000000',
    textPrimary: '#3f3f46',
    textSecondary: '#3f3f46',
    border: '#27272a',
    beadBase: '#0a0a0a',
    beadHighlight: '#3f3f46',
    beadShadow: '#000000',
    cordColor: '#27272a',
    monochromeIcons: true,
    isStealth: true,
    stealthDimOpacity: 0.45,
    iconColors: STEALTH_ICONS,
  },
};

export const THEME_LIST: AppTheme[] = [
  THEMES.mono_color,
  THEMES.mono_grey,
  THEMES.sand,
  THEMES.royal,
  THEMES.calm,
  THEMES.stealth_amoled,
];

export function getTheme(id: ThemeId): AppTheme {
  return THEMES[id] ?? THEMES.mono_color;
}
