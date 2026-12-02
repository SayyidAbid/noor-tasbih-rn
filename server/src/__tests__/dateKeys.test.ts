import { describe, expect, it } from 'vitest';
import {
  buildDateKeyRange,
  calculateStreak,
  formatUtcDateKey,
  getPeriodDaysCount,
} from '../utils/dateKeys';

describe('dateKeys utilities', () => {
  it('formats UTC dates and computes period day counts', () => {
    const date = new Date(Date.UTC(2026, 4, 15));
    expect(formatUtcDateKey(date)).toBe('2026-05-15');
    expect(getPeriodDaysCount('today')).toBe(1);
    expect(getPeriodDaysCount('week')).toBe(7);
    expect(getPeriodDaysCount('month')).toBe(30);
    expect(getPeriodDaysCount('3m')).toBe(90);
    expect(getPeriodDaysCount('6m')).toBe(180);
  });

  it('builds inclusive ascending date key ranges', () => {
    const end = new Date(Date.UTC(2026, 4, 15));
    expect(buildDateKeyRange(end, 3)).toEqual([
      '2026-05-13',
      '2026-05-14',
      '2026-05-15',
    ]);
  });

  it('calculates streaks anchored at today or yesterday', () => {
    const today = new Date(Date.UTC(2026, 4, 15));
    expect(
      calculateStreak(
        new Set(['2026-05-15', '2026-05-14', '2026-05-13']),
        today
      )
    ).toBe(3);

    expect(
      calculateStreak(new Set(['2026-05-14', '2026-05-13']), today)
    ).toBe(2);

    expect(calculateStreak(new Set(['2026-05-10']), today)).toBe(0);
  });
});
