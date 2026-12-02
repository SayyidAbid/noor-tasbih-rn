export type StatsPeriod = 'today' | 'week' | 'month' | '3m' | '6m';

export function formatUtcDateKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addUtcDays(date: Date, deltaDays: number): Date {
  const copy = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
  copy.setUTCDate(copy.getUTCDate() + deltaDays);
  return copy;
}

export function getPeriodDaysCount(period: StatsPeriod): number {
  switch (period) {
    case 'today':
      return 1;
    case 'week':
      return 7;
    case 'month':
      return 30;
    case '3m':
      return 90;
    case '6m':
      return 180;
  }
}

export function buildDateKeyRange(endDate: Date, days: number): string[] {
  const keys: string[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    keys.push(formatUtcDateKey(addUtcDays(endDate, -offset)));
  }
  return keys;
}

export function calculateStreak(
  activeDateKeys: Set<string>,
  todayDate: Date = new Date()
): number {
  const todayKey = formatUtcDateKey(todayDate);
  const yesterdayKey = formatUtcDateKey(addUtcDays(todayDate, -1));

  let cursorOffset = 0;
  if (activeDateKeys.has(todayKey)) {
    cursorOffset = 0;
  } else if (activeDateKeys.has(yesterdayKey)) {
    cursorOffset = -1;
  } else {
    return 0;
  }

  let streak = 0;
  while (true) {
    const key = formatUtcDateKey(addUtcDays(todayDate, cursorOffset));
    if (!activeDateKeys.has(key)) {
      break;
    }
    streak += 1;
    cursorOffset -= 1;
  }
  return streak;
}
