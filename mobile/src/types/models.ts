export type ThemeId =
  | 'mono_color'
  | 'mono_grey'
  | 'sand'
  | 'royal'
  | 'calm'
  | 'stealth_amoled';

export type DialStyle =
  | 'arch_pad'
  | 'halo'
  | 'classic_circular'
  | 'bead_string';

export type TerminologyMode =
  | 'beads_rounds'
  | 'count_laps'
  | 'dhikr_cycles';

export type ListSortMode =
  | 'custom'
  | 'default'
  | 'az'
  | 'za'
  | '33_first'
  | '100_first'
  | 'most_repeated';

export type ResetGestureMode = 'both' | 'circle' | 'cross' | 'off';

export type TapVibrationMode = '12ms' | '25ms' | '50ms' | 'off';

export type LapVibrationMode =
  | 'double'
  | 'long240'
  | 'triple'
  | 'gentle'
  | 'off';

export type AdFreePlan =
  | 'none'
  | 'monthly_42'
  | 'yearly_403'
  | 'lifetime_999';

export type HardwareUnlockPlan =
  | 'none'
  | 'ring_plus_126'
  | 'biochip_plus_252';

export type BioSensorType = 'piezo' | 'emg';

export type HardwareDeviceType =
  | 'xiao_esp32c3_ring'
  | 'xiao_esp32s3_biochip';

export type StatsPeriod = 'today' | 'week' | 'month' | '3m' | '6m';

export interface AudioHapticsPreferences {
  tapSoundOn: boolean;
  tapSoundType: string;
  tapVolume: number; // 5–100
  tapVibration: TapVibrationMode;
  lapChimeOn: boolean;
  lapChimeType: string;
  lapVolume: number; // 10–100
  lapVibration: LapVibrationMode;
}

export interface UserPreferences {
  theme: ThemeId;
  dialStyle: DialStyle;
  terminology: TerminologyMode;
  listSortMode: ListSortMode;
  showNavButtons: boolean;
  resetGestureMode: ResetGestureMode;
  lapEndLock: boolean;
  audioHaptics: AudioHapticsPreferences;
  tutorialCompleted: boolean;
  updatedAt: string; // ISO string
}

export interface UserSubscription {
  adFreePlan: AdFreePlan;
  hardwareUnlockPlan: HardwareUnlockPlan;
  expiresAt: string | null;
}

export interface DhikrCounter {
  clientId: string;
  title: string;
  arabicText: string;
  lapLimit: number;
  currentCount: number;
  isActive: boolean;
  customOrder: number;
  defaultOrder?: number;
  isDailyRoutine: boolean;
  isDefault: boolean;
  updatedAt: string; // ISO string
}

export interface DailyLog {
  dhikrClientId: string;
  dateKey: string; // YYYY-MM-DD
  count: number;
  rounds: number;
  durationSec: number;
  updatedAt: string; // ISO string
}

export interface DailyLogDelta {
  dhikrClientId: string;
  dateKey: string; // YYYY-MM-DD
  countDelta: number;
  roundsDelta: number;
  durationSecDelta: number;
  updatedAt: string;
}

export interface BioSignatureTemplate {
  dhikrClientId: string;
  sensorType: BioSensorType;
  dtwVectorBase64: string;
  sampleCount: number;
  trainedAt: string;
}

export interface HardwareDevice {
  id?: string;
  deviceType: HardwareDeviceType;
  bleName: string;
  hardwareSerial: string;
  lastQueueSyncedAt: string | null;
  pairedAt: string;
}

export interface RingQueueRecord {
  index: number;
  clientId: string;
  shortAsciiTitle: string; // Max 24 ASCII bytes for Ring OLED & flash
  lapLimit: number;
  currentCount: number;
}

export interface RingSyncQueuePayload {
  activeIndex: number;
  items: RingQueueRecord[];
}

export interface ResetUndoSnapshot {
  type: 'single' | 'all';
  counters: Array<{ clientId: string; previousCount: number }>;
  expiresAt: number;
}

export interface AuthUserProfile {
  id: string;
  email: string;
  displayName: string;
  googleId: string | null;
}
