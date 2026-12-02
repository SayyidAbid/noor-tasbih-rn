import { createDefaultPreferences } from '../constants/defaultPreferences';
import { resolveAudioHapticsAction } from '../services/audioHapticsService';
import { THEME_LIST, THEMES } from '../theme/themes';
import {
  detectHorizontalSwipe,
  DrawnStroke,
  isCircleGesture,
  isTwoStrokeCrossGesture,
  recognizeResetGesture,
} from '../utils/gestureRecognizer';

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) return null;
  const num = parseInt(match[1], 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function isGreenishHex(hex: string): boolean {
  const rgb = hexToRgb(hex);
  if (!rgb) return false;
  // Detect green, emerald, or teal (green channel clearly dominant over red, with noticeable saturation)
  const max = Math.max(rgb.r, rgb.g, rgb.b);
  const min = Math.min(rgb.r, rgb.g, rgb.b);
  if (max - min < 20) return false; // greyscale/monochrome is fine
  // Pure green/emerald (G > R and G > B) or teal (G and B high, R low, G >= B * 0.9)
  if (rgb.g > rgb.r + 18 && rgb.g >= rgb.b) return true;
  if (rgb.g > rgb.r + 40 && rgb.b > rgb.r + 40 && rgb.g >= rgb.b * 0.9) {
    return true;
  }
  return false;
}

describe('Stage 2 — Zero-Green 6 Themes', () => {
  it('defines all 6 themes with exact spec hex codes and zero green/teal/emerald colors', () => {
    expect(THEME_LIST).toHaveLength(6);
    expect(THEMES.mono_color.background).toBe('#09090b');
    expect(THEMES.mono_color.surface).toBe('#18181b');
    expect(THEMES.mono_color.surfaceElevated).toBe('#222227');
    expect(THEMES.mono_color.accent).toBe('#f4f4f5');
    expect(THEMES.mono_color.monochromeIcons).toBe(false);

    expect(THEMES.mono_grey.background).toBe('#09090b');
    expect(THEMES.mono_grey.monochromeIcons).toBe(true);

    expect(THEMES.sand.background).toBe('#1c1512');
    expect(THEMES.sand.accent).toBe('#e09f5a');

    expect(THEMES.royal.background).toBe('#140d26');
    expect(THEMES.royal.accent).toBe('#f5b041');

    expect(THEMES.calm.background).toBe('#0f172a');
    expect(THEMES.calm.accent).toBe('#38bdf8');

    expect(THEMES.stealth_amoled.background).toBe('#000000');
    expect(THEMES.stealth_amoled.surface).toBe('#000000');
    expect(THEMES.stealth_amoled.stealthDimOpacity).toBe(0.45);
    expect(THEMES.stealth_amoled.textPrimary).toBe('#3f3f46');
    expect(THEMES.stealth_amoled.isStealth).toBe(true);
    expect(THEMES.stealth_amoled.monochromeIcons).toBe(true);

    for (const theme of THEME_LIST) {
      const hexValues = [
        theme.background,
        theme.surface,
        theme.surfaceElevated,
        theme.accent,
        theme.accentMuted,
        theme.accentContrast,
        theme.textPrimary,
        theme.textSecondary,
        theme.border,
        theme.beadBase,
        theme.beadHighlight,
        theme.beadShadow,
        theme.cordColor,
        ...Object.values(theme.iconColors),
      ];
      for (const hex of hexValues) {
        expect(isGreenishHex(hex)).toBe(false);
      }
    }
  });
});

describe('Stage 2 — Independent Audio & Vibration Studio', () => {
  it('NEVER mutes or blocks Lap Completion chimes when Bead Tap sound is muted', () => {
    const base = createDefaultPreferences().audioHaptics;
    const mutedTapPrefs = {
      ...base,
      tapSoundOn: false,
      lapChimeOn: true,
      lapChimeType: 'crystal_bowl',
      lapVolume: 85,
      lapVibration: 'triple' as const,
    };

    const tapAction = resolveAudioHapticsAction('tap', mutedTapPrefs);
    expect(tapAction.shouldPlaySound).toBe(false);
    expect(tapAction.soundPresetId).toBeNull();

    const lapAction = resolveAudioHapticsAction('lap', mutedTapPrefs);
    expect(lapAction.shouldPlaySound).toBe(true);
    expect(lapAction.soundPresetId).toBe('crystal_bowl');
    expect(lapAction.volumeNormalized).toBeCloseTo(0.85, 2);
    expect(lapAction.vibrationPattern).toEqual([0, 50, 60, 50, 60, 75]);
  });

  it('respects tap and lap volume bounds and off vibration modes independently', () => {
    const base = createDefaultPreferences().audioHaptics;
    const customPrefs = {
      ...base,
      tapSoundOn: true,
      tapVolume: 5,
      tapVibration: 'off' as const,
      lapChimeOn: false,
      lapVibration: 'long240' as const,
    };

    const tapAction = resolveAudioHapticsAction('tap', customPrefs);
    expect(tapAction.shouldPlaySound).toBe(true);
    expect(tapAction.volumeNormalized).toBeCloseTo(0.05, 2);
    expect(tapAction.vibrationPattern).toBeNull();

    const lapAction = resolveAudioHapticsAction('lap', customPrefs);
    expect(lapAction.shouldPlaySound).toBe(false);
    expect(lapAction.vibrationPattern).toEqual([0, 240]);
  });
});

describe('Stage 2 — Drawn Circle (◯), Cross (✕) & Swipe Gestures', () => {
  const buildCircleStroke = (radius = 60, steps = 28): DrawnStroke => {
    const pts: DrawnStroke = [];
    for (let i = 0; i <= steps; i += 1) {
      const theta = (i / steps) * 2 * Math.PI;
      pts.push({
        x: 120 + radius * Math.cos(theta),
        y: 120 + radius * Math.sin(theta),
      });
    }
    return pts;
  };

  it('recognizes drawn circle gesture and respects resetGestureMode', () => {
    const circle = buildCircleStroke();
    expect(isCircleGesture(circle)).toBe(true);
    expect(recognizeResetGesture([circle], 'both')).toBe('circle');
    expect(recognizeResetGesture([circle], 'circle')).toBe('circle');
    expect(recognizeResetGesture([circle], 'cross')).toBeNull();
    expect(recognizeResetGesture([circle], 'off')).toBeNull();
  });

  it('recognizes two-stroke drawn cross (✕) gesture and respects resetGestureMode', () => {
    const stroke1: DrawnStroke = [
      { x: 60, y: 60 },
      { x: 100, y: 100 },
      { x: 150, y: 150 },
    ];
    const stroke2: DrawnStroke = [
      { x: 150, y: 60 },
      { x: 105, y: 105 },
      { x: 60, y: 150 },
    ];

    expect(isTwoStrokeCrossGesture(stroke1, stroke2)).toBe(true);
    expect(recognizeResetGesture([stroke1, stroke2], 'both')).toBe('cross');
    expect(recognizeResetGesture([stroke1, stroke2], 'cross')).toBe('cross');
    expect(recognizeResetGesture([stroke1, stroke2], 'circle')).toBeNull();
    expect(recognizeResetGesture([stroke1, stroke2], 'off')).toBeNull();
  });

  it('detects clean horizontal swipes left and right without confusing circles', () => {
    const swipeLeft: DrawnStroke = [
      { x: 200, y: 120 },
      { x: 150, y: 122 },
      { x: 90, y: 118 },
    ];
    const swipeRight: DrawnStroke = [
      { x: 80, y: 120 },
      { x: 140, y: 123 },
      { x: 200, y: 121 },
    ];

    expect(detectHorizontalSwipe(swipeLeft)).toBe('left');
    expect(detectHorizontalSwipe(swipeRight)).toBe('right');
    expect(detectHorizontalSwipe(buildCircleStroke())).toBeNull();
  });
});
