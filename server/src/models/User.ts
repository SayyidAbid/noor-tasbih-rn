import mongoose, { Document, Schema } from 'mongoose';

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

export interface IAudioHapticsPreferences {
  tapSoundOn: boolean;
  tapSoundType: string;
  tapVolume: number;
  tapVibration: TapVibrationMode;
  lapChimeOn: boolean;
  lapChimeType: string;
  lapVolume: number;
  lapVibration: LapVibrationMode;
}

export interface IUserPreferences {
  theme: ThemeId;
  dialStyle: DialStyle;
  terminology: TerminologyMode;
  listSortMode: ListSortMode;
  showNavButtons: boolean;
  resetGestureMode: ResetGestureMode;
  lapEndLock: boolean;
  audioHaptics: IAudioHapticsPreferences;
  tutorialCompleted: boolean;
  updatedAt: Date;
}

export interface IUserSubscription {
  adFreePlan: AdFreePlan;
  hardwareUnlockPlan: HardwareUnlockPlan;
  expiresAt: Date | null;
}

export interface IUser extends Document {
  email: string;
  passwordHash?: string;
  displayName: string;
  googleId?: string;
  createdAt: Date;
  preferences: IUserPreferences;
  subscription: IUserSubscription;
}

export const THEME_IDS: ThemeId[] = [
  'mono_color',
  'mono_grey',
  'sand',
  'royal',
  'calm',
  'stealth_amoled',
];

export const DIAL_STYLES: DialStyle[] = [
  'arch_pad',
  'halo',
  'classic_circular',
  'bead_string',
];

export const TERMINOLOGY_MODES: TerminologyMode[] = [
  'beads_rounds',
  'count_laps',
  'dhikr_cycles',
];

export const LIST_SORT_MODES: ListSortMode[] = [
  'custom',
  'default',
  'az',
  'za',
  '33_first',
  '100_first',
  'most_repeated',
];

export const RESET_GESTURE_MODES: ResetGestureMode[] = [
  'both',
  'circle',
  'cross',
  'off',
];

export const TAP_VIBRATION_MODES: TapVibrationMode[] = [
  '12ms',
  '25ms',
  '50ms',
  'off',
];

export const LAP_VIBRATION_MODES: LapVibrationMode[] = [
  'double',
  'long240',
  'triple',
  'gentle',
  'off',
];

export const AD_FREE_PLANS: AdFreePlan[] = [
  'none',
  'monthly_42',
  'yearly_403',
  'lifetime_999',
];

export const HARDWARE_UNLOCK_PLANS: HardwareUnlockPlan[] = [
  'none',
  'ring_plus_126',
  'biochip_plus_252',
];

const AudioHapticsSchema = new Schema<IAudioHapticsPreferences>(
  {
    tapSoundOn: { type: Boolean, default: true },
    tapSoundType: { type: String, default: 'wood_bead' },
    tapVolume: { type: Number, min: 5, max: 100, default: 65 },
    tapVibration: {
      type: String,
      enum: TAP_VIBRATION_MODES,
      default: '25ms',
    },
    lapChimeOn: { type: Boolean, default: true },
    lapChimeType: { type: String, default: 'soft_bell' },
    lapVolume: { type: Number, min: 10, max: 100, default: 80 },
    lapVibration: {
      type: String,
      enum: LAP_VIBRATION_MODES,
      default: 'double',
    },
  },
  { _id: false }
);

const PreferencesSchema = new Schema<IUserPreferences>(
  {
    theme: { type: String, enum: THEME_IDS, default: 'mono_color' },
    dialStyle: { type: String, enum: DIAL_STYLES, default: 'arch_pad' },
    terminology: {
      type: String,
      enum: TERMINOLOGY_MODES,
      default: 'beads_rounds',
    },
    listSortMode: {
      type: String,
      enum: LIST_SORT_MODES,
      default: 'custom',
    },
    showNavButtons: { type: Boolean, default: true },
    resetGestureMode: {
      type: String,
      enum: RESET_GESTURE_MODES,
      default: 'both',
    },
    lapEndLock: { type: Boolean, default: false },
    audioHaptics: {
      type: AudioHapticsSchema,
      default: () => ({}),
    },
    tutorialCompleted: { type: Boolean, default: false },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const SubscriptionSchema = new Schema<IUserSubscription>(
  {
    adFreePlan: { type: String, enum: AD_FREE_PLANS, default: 'none' },
    hardwareUnlockPlan: {
      type: String,
      enum: HARDWARE_UNLOCK_PLANS,
      default: 'none',
    },
    expiresAt: { type: Date, default: null },
  },
  { _id: false }
);

const UserSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      select: false,
    },
    displayName: {
      type: String,
      trim: true,
      default: '',
    },
    googleId: {
      type: String,
      sparse: true,
      unique: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
    preferences: {
      type: PreferencesSchema,
      default: () => ({}),
    },
    subscription: {
      type: SubscriptionSchema,
      default: () => ({}),
    },
  },
  {
    versionKey: false,
  }
);

export const User = mongoose.model<IUser>('User', UserSchema);
