import { Types } from 'mongoose';
import { DhikrCounter, IUserPreferences } from '../models';

export interface DefaultDhikrSeed {
  clientId: string;
  title: string;
  arabicText: string;
  lapLimit: number;
  customOrder: number;
  isDailyRoutine: boolean;
}

// 8 Standard Dhikr (all starting at 0, isActive: true)
export const DEFAULT_DHIKR_SEEDS: DefaultDhikrSeed[] = [
  {
    clientId: 'default_subhanallah',
    title: 'SubhanAllah',
    arabicText: 'سُبْحَانَ اللَّهِ',
    lapLimit: 33,
    customOrder: 0,
    isDailyRoutine: true,
  },
  {
    clientId: 'default_alhamdulillah',
    title: 'Alhamdulillah',
    arabicText: 'الْحَمْدُ لِلَّهِ',
    lapLimit: 33,
    customOrder: 1,
    isDailyRoutine: true,
  },
  {
    clientId: 'default_allahu_akbar',
    title: 'Allahu Akbar',
    arabicText: 'اللَّهُ أَكْبَرُ',
    lapLimit: 33,
    customOrder: 2,
    isDailyRoutine: true,
  },
  {
    clientId: 'default_la_ilaha_illallah',
    title: 'La ilaha illallah',
    arabicText: 'لَا إِلَٰهَ إِلَّا اللَّهُ',
    lapLimit: 100,
    customOrder: 3,
    isDailyRoutine: false,
  },
  {
    clientId: 'default_astaghfirullah',
    title: 'Astaghfirullah',
    arabicText: 'أَسْتَغْفِرُ اللَّهَ',
    lapLimit: 100,
    customOrder: 4,
    isDailyRoutine: false,
  },
  {
    clientId: 'default_subhanallahi_wa_bihamdihi',
    title: 'SubhanAllahi wa bihamdihi',
    arabicText: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
    lapLimit: 100,
    customOrder: 5,
    isDailyRoutine: false,
  },
  {
    clientId: 'default_salawat',
    title: 'Salawat upon the Prophet ﷺ',
    arabicText: 'اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ',
    lapLimit: 100,
    customOrder: 6,
    isDailyRoutine: false,
  },
  {
    clientId: 'default_la_hawla',
    title: 'La hawla wa la quwwata illa billah',
    arabicText: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
    lapLimit: 33,
    customOrder: 7,
    isDailyRoutine: false,
  },
];

export function createDefaultPreferences(): IUserPreferences {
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
    updatedAt: new Date(),
  };
}

export async function seedDefaultCountersForUser(
  userId: Types.ObjectId
): Promise<void> {
  const existingCount = await DhikrCounter.countDocuments({ userId });
  if (existingCount > 0) {
    return;
  }

  const now = new Date();
  await DhikrCounter.insertMany(
    DEFAULT_DHIKR_SEEDS.map((seed) => ({
      userId,
      clientId: seed.clientId,
      title: seed.title,
      arabicText: seed.arabicText,
      lapLimit: seed.lapLimit,
      currentCount: 0,
      isActive: true,
      customOrder: seed.customOrder,
      isDailyRoutine: seed.isDailyRoutine,
      isDefault: true,
      isDeleted: false,
      updatedAt: now,
    }))
  );
}
