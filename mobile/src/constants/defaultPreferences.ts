import {
  TerminologyMode,
  UserPreferences,
  UserSubscription,
} from '../types/models';

export function createDefaultPreferences(
  timestamp: string = new Date().toISOString()
): UserPreferences {
  return {
    theme: 'mono_color',
    dialStyle: 'arch_pad',
    terminology: 'beads_rounds',
    listSortMode: 'custom',
    showNavButtons: true,
    resetGestureMode: 'both',
    lapEndLock: false,
    audioHaptics: {
      tapSoundOn: true,
      tapSoundType: 'wood_bead',
      tapVolume: 65,
      tapVibration: '25ms',
      lapChimeOn: true,
      lapChimeType: 'soft_bell',
      lapVolume: 80,
      lapVibration: 'double',
    },
    tutorialCompleted: false,
    updatedAt: timestamp,
  };
}

export function createDefaultSubscription(): UserSubscription {
  return {
    adFreePlan: 'none',
    hardwareUnlockPlan: 'none',
    expiresAt: null,
  };
}

export const TERMINOLOGY_LABELS: Record<
  TerminologyMode,
  { unit: string; round: string }
> = {
  beads_rounds: { unit: 'Beads', round: 'Rounds' },
  count_laps: { unit: 'Count', round: 'Laps' },
  dhikr_cycles: { unit: 'Dhikr', round: 'Cycles' },
};
