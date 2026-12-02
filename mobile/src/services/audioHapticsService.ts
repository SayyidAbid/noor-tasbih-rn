import {
  AudioHapticsPreferences,
  LapVibrationMode,
  TapVibrationMode,
} from '../types/models';

export interface SoundPresetOption {
  id: string;
  label: string;
  frequencyHz: number;
  durationMs: number;
  harmonicHz?: number;
}

export const TAP_SOUND_PRESETS: SoundPresetOption[] = [
  { id: 'wood_bead', label: 'Wood Bead', frequencyHz: 520, durationMs: 36 },
  { id: 'stone_click', label: 'Stone Click', frequencyHz: 940, durationMs: 24 },
  { id: 'soft_tick', label: 'Soft Tick', frequencyHz: 700, durationMs: 20 },
  { id: 'warm_knock', label: 'Warm Knock', frequencyHz: 340, durationMs: 42 },
];

export const LAP_CHIME_PRESETS: SoundPresetOption[] = [
  {
    id: 'soft_bell',
    label: 'Soft Bell',
    frequencyHz: 660,
    harmonicHz: 990,
    durationMs: 380,
  },
  {
    id: 'warm_chime',
    label: 'Warm Chime',
    frequencyHz: 528,
    harmonicHz: 792,
    durationMs: 420,
  },
  {
    id: 'crystal_bowl',
    label: 'Crystal Bowl',
    frequencyHz: 784,
    harmonicHz: 1176,
    durationMs: 460,
  },
  {
    id: 'resonant_gong',
    label: 'Resonant Tone',
    frequencyHz: 432,
    harmonicHz: 648,
    durationMs: 520,
  },
];

export const TAP_VIBRATION_OPTIONS: Array<{
  id: TapVibrationMode;
  label: string;
  durationMs: number;
}> = [
  { id: '12ms', label: '12ms', durationMs: 12 },
  { id: '25ms', label: '25ms', durationMs: 25 },
  { id: '50ms', label: '50ms', durationMs: 50 },
  { id: 'off', label: 'Off', durationMs: 0 },
];

export const LAP_VIBRATION_OPTIONS: Array<{
  id: LapVibrationMode;
  label: string;
  pattern: number[];
}> = [
  { id: 'double', label: 'Double', pattern: [0, 65, 75, 95] },
  { id: 'long240', label: 'Long 240ms', pattern: [0, 240] },
  { id: 'triple', label: 'Triple', pattern: [0, 50, 60, 50, 60, 75] },
  { id: 'gentle', label: 'Gentle', pattern: [0, 40] },
  { id: 'off', label: 'Off', pattern: [] },
];

export interface ResolvedFeedbackAction {
  shouldPlaySound: boolean;
  soundPresetId: string | null;
  volumeNormalized: number;
  vibrationPattern: number[] | number | null;
}

/**
 * Pure, deterministic feedback resolver enforcing the Critical Audio Rule:
 * Muting Bead Tap Sound (`tapSoundOn === false`) NEVER mutes or blocks Lap Completion Chimes.
 */
export function resolveAudioHapticsAction(
  channel: 'tap' | 'lap',
  prefs: AudioHapticsPreferences
): ResolvedFeedbackAction {
  if (channel === 'tap') {
    const vibOpt = TAP_VIBRATION_OPTIONS.find(
      (opt) => opt.id === prefs.tapVibration
    );
    const durationMs = vibOpt?.durationMs ?? 0;

    return {
      shouldPlaySound: prefs.tapSoundOn,
      soundPresetId: prefs.tapSoundOn ? prefs.tapSoundType : null,
      volumeNormalized: Math.min(1, Math.max(0.05, prefs.tapVolume / 100)),
      vibrationPattern: durationMs > 0 ? durationMs : null,
    };
  }

  // Independent Lap Completion channel — completely ignores prefs.tapSoundOn
  const lapVibOpt = LAP_VIBRATION_OPTIONS.find(
    (opt) => opt.id === prefs.lapVibration
  );
  const pattern = lapVibOpt?.pattern ?? [];

  return {
    shouldPlaySound: prefs.lapChimeOn,
    soundPresetId: prefs.lapChimeOn ? prefs.lapChimeType : null,
    volumeNormalized: Math.min(1, Math.max(0.1, prefs.lapVolume / 100)),
    vibrationPattern: pattern.length > 0 ? pattern : null,
  };
}

// Base64 encoder that works in both React Native JS runtime and Node/Jest
const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function bytesToBase64(bytes: Uint8Array): string {
  let result = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;

    result += BASE64_CHARS[b0 >> 2];
    result += BASE64_CHARS[((b0 & 3) << 4) | (b1 >> 4)];
    result +=
      i + 1 < bytes.length
        ? BASE64_CHARS[((b1 & 15) << 2) | (b2 >> 6)]
        : '=';
    result += i + 2 < bytes.length ? BASE64_CHARS[b2 & 63] : '=';
  }
  return result;
}

const wavUriCache = new Map<string, string>();

/**
 * Generates a lightweight 16-bit mono PCM WAV data URI for synthesized bead clicks and chimes.
 */
function buildToneWavDataUri(preset: SoundPresetOption): string {
  const cached = wavUriCache.get(preset.id);
  if (cached) {
    return cached;
  }

  const sampleRate = 16000;
  const numSamples = Math.max(
    160,
    Math.floor((sampleRate * preset.durationMs) / 1000)
  );
  const dataBytes = numSamples * 2;
  const buffer = new Uint8Array(44 + dataBytes);
  const view = new DataView(buffer.buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      buffer[offset + i] = str.charCodeAt(i);
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const progress = i / numSamples;
    const attack = Math.min(1, i / 48);
    const decay = Math.exp(-5.5 * progress);
    const envelope = attack * decay;

    let sample = Math.sin(2 * Math.PI * preset.frequencyHz * t);
    if (preset.harmonicHz) {
      sample =
        0.65 * sample + 0.35 * Math.sin(2 * Math.PI * preset.harmonicHz * t);
    }

    const int16 = Math.max(
      -32767,
      Math.min(32767, Math.round(sample * envelope * 26000))
    );
    view.setInt16(44 + i * 2, int16, true);
  }

  const uri = `data:audio/wav;base64,${bytesToBase64(buffer)}`;
  wavUriCache.set(preset.id, uri);
  return uri;
}

async function playToneAsync(
  preset: SoundPresetOption,
  volume: number
): Promise<void> {
  try {
    // Dynamically require expo-av so unit tests in Node stay clean and fast
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { Audio } = require('expo-av') as typeof import('expo-av');
    const uri = buildToneWavDataUri(preset);
    const { sound } = await Audio.Sound.createAsync(
      { uri },
      { shouldPlay: true, volume }
    );
    sound.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) {
        sound.unloadAsync().catch(() => undefined);
      }
    });
  } catch {
    // Fail gracefully if audio hardware is unavailable
  }
}

function triggerVibrationSafe(pattern: number[] | number | null): void {
  if (pattern === null) {
    return;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { Vibration } = require('react-native') as typeof import('react-native');
    Vibration.vibrate(pattern);
  } catch {
    // Ignore on platforms without vibrator
  }
}

/**
 * Channel 1 — Bead Tap Feedback (sound + vibration).
 */
export function triggerBeadTapFeedback(prefs: AudioHapticsPreferences): void {
  const action = resolveAudioHapticsAction('tap', prefs);
  triggerVibrationSafe(action.vibrationPattern);

  if (action.shouldPlaySound && action.soundPresetId) {
    const preset =
      TAP_SOUND_PRESETS.find((p) => p.id === action.soundPresetId) ??
      TAP_SOUND_PRESETS[0];
    void playToneAsync(preset, action.volumeNormalized);
  }
}

/**
 * Channel 2 — Lap Completion Feedback (completely independent from Bead Tap Sound mute).
 */
export function triggerLapCompletionFeedback(
  prefs: AudioHapticsPreferences
): void {
  const action = resolveAudioHapticsAction('lap', prefs);
  triggerVibrationSafe(action.vibrationPattern);

  if (action.shouldPlaySound && action.soundPresetId) {
    const preset =
      LAP_CHIME_PRESETS.find((p) => p.id === action.soundPresetId) ??
      LAP_CHIME_PRESETS[0];
    void playToneAsync(preset, action.volumeNormalized);
  }
}
