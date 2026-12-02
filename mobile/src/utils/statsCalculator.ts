import { DailyLog, StatsPeriod } from '../types/models';

export interface ChartBarBucket {
  id: string;
  label: string;
  rangeLabel: string;
  count: number;
  rounds: number;
  durationSec: number;
}

export interface HeatmapDayCell {
  dateKey: string;
  shortDay: string;
  dayOfMonth: string;
  count: number;
  rounds: number;
  /** 0 = inactive, 1..4 = ascending accent opacity ramp (zero green) */
  intensityLevel: 0 | 1 | 2 | 3 | 4;
  accentOpacity: number;
}

export interface LocalStatsSummary {
  period: StatsPeriod;
  dhikrId: string;
  kpis: {
    today: number;
    streak: number;
    lifetime: number;
    lifetimeRounds: number;
    lifetimeDurationSec: number;
  };
  derived: {
    avgPerDay: number;
    activeDays: number;
    totalCount: number;
    rounds: number;
    durationSec: number;
  };
  bars: ChartBarBucket[];
  maxBarCount: number;
  calendar14Days: HeatmapDayCell[];
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function shiftLocalDays(baseDate: Date, deltaDays: number): Date {
  const copy = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate()
  );
  copy.setDate(copy.getDate() + deltaDays);
  return copy;
}

export function getPeriodDays(period: StatsPeriod): number {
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

export function formatDurationCompact(durationSec: number): string {
  const safe = Math.max(0, Math.round(durationSec));
  if (safe < 60) {
    return `${safe}s`;
  }
  const mins = Math.floor(safe / 60);
  if (mins < 60) {
    return `${mins}m`;
  }
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hours}h ${remMins}m` : `${hours}h`;
}

export function computeStreakFromDates(
  activeDateKeys: ReadonlySet<string>,
  now: Date = new Date()
): number {
  const todayKey = formatLocalDateKey(now);
  const yesterdayKey = formatLocalDateKey(shiftLocalDays(now, -1));

  let offset = 0;
  if (activeDateKeys.has(todayKey)) {
    offset = 0;
  } else if (activeDateKeys.has(yesterdayKey)) {
    offset = -1;
  } else {
    return 0;
  }

  let streak = 0;
  while (true) {
    const key = formatLocalDateKey(shiftLocalDays(now, offset));
    if (!activeDateKeys.has(key)) {
      break;
    }
    streak += 1;
    offset -= 1;
  }
  return streak;
}

const HEATMAP_OPACITY_RAMP: Record<0 | 1 | 2 | 3 | 4, number> = {
  0: 0.08,
  1: 0.28,
  2: 0.5,
  3: 0.74,
  4: 1,
};

function computeHeatmapLevel(count: number, maxCount: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0 || maxCount <= 0) {
    return 0;
  }
  const ratio = count / maxCount;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

/**
 * Computes offline-first KPIs, interactive period chart bars, derived metrics,
 * and 14-day heatmap cells from local DailyLog history.
 */
export function computeLocalStatsSummary(
  dailyLogs: readonly DailyLog[],
  period: StatsPeriod,
  dhikrId: string = 'all',
  now: Date = new Date()
): LocalStatsSummary {
  const byDate = new Map<
    string,
    { count: number; rounds: number; durationSec: number }
  >();

  let lifetime = 0;
  let lifetimeRounds = 0;
  let lifetimeDurationSec = 0;

  for (const log of dailyLogs) {
    if (dhikrId !== 'all' && log.dhikrClientId !== dhikrId) {
      continue;
    }
    lifetime += log.count;
    lifetimeRounds += log.rounds;
    lifetimeDurationSec += log.durationSec;

    const existing = byDate.get(log.dateKey) ?? {
      count: 0,
      rounds: 0,
      durationSec: 0,
    };
    existing.count += log.count;
    existing.rounds += log.rounds;
    existing.durationSec += log.durationSec;
    byDate.set(log.dateKey, existing);
  }

  const todayKey = formatLocalDateKey(now);
  const todayCount = byDate.get(todayKey)?.count ?? 0;

  const activeDateKeys = new Set<string>();
  for (const [key, entry] of byDate.entries()) {
    if (entry.count > 0) {
      activeDateKeys.add(key);
    }
  }
  const streak = computeStreakFromDates(activeDateKeys, now);

  const periodDays = getPeriodDays(period);
  const periodDates: Date[] = [];
  for (let offset = periodDays - 1; offset >= 0; offset -= 1) {
    periodDates.push(shiftLocalDays(now, -offset));
  }

  let periodTotalCount = 0;
  let periodRounds = 0;
  let periodDurationSec = 0;
  let periodActiveDays = 0;

  for (const d of periodDates) {
    const key = formatLocalDateKey(d);
    const entry = byDate.get(key);
    if (entry) {
      periodTotalCount += entry.count;
      periodRounds += entry.rounds;
      periodDurationSec += entry.durationSec;
      if (entry.count > 0) {
        periodActiveDays += 1;
      }
    }
  }

  // Group period dates into readable interactive bars
  let bars: ChartBarBucket[] = [];
  if (period === 'today') {
    const entry = byDate.get(todayKey) ?? {
      count: 0,
      rounds: 0,
      durationSec: 0,
    };
    bars = [
      {
        id: todayKey,
        label: 'Today',
        rangeLabel: todayKey,
        count: entry.count,
        rounds: entry.rounds,
        durationSec: entry.durationSec,
      },
    ];
  } else if (period === 'week') {
    bars = periodDates.map((d) => {
      const key = formatLocalDateKey(d);
      const entry = byDate.get(key) ?? {
        count: 0,
        rounds: 0,
        durationSec: 0,
      };
      return {
        id: key,
        label: WEEKDAY_LABELS[d.getDay()],
        rangeLabel: `${MONTH_LABELS[d.getMonth()]} ${d.getDate()}`,
        count: entry.count,
        rounds: entry.rounds,
        durationSec: entry.durationSec,
      };
    });
  } else if (period === 'month') {
    // 10 buckets of 3 days each for clean mobile touch bars
    for (let i = 0; i < periodDates.length; i += 3) {
      const slice = periodDates.slice(i, i + 3);
      let count = 0;
      let rounds = 0;
      let durationSec = 0;
      for (const d of slice) {
        const entry = byDate.get(formatLocalDateKey(d));
        if (entry) {
          count += entry.count;
          rounds += entry.rounds;
          durationSec += entry.durationSec;
        }
      }
      const first = slice[0];
      const last = slice[slice.length - 1];
      bars.push({
        id: formatLocalDateKey(first),
        label: `${first.getDate()}`,
        rangeLabel: `${MONTH_LABELS[first.getMonth()]} ${first.getDate()}–${last.getDate()}`,
        count,
        rounds,
        durationSec,
      });
    }
  } else if (period === '3m') {
    // 10 buckets of 9 days
    for (let i = 0; i < periodDates.length; i += 9) {
      const slice = periodDates.slice(i, i + 9);
      let count = 0;
      let rounds = 0;
      let durationSec = 0;
      for (const d of slice) {
        const entry = byDate.get(formatLocalDateKey(d));
        if (entry) {
          count += entry.count;
          rounds += entry.rounds;
          durationSec += entry.durationSec;
        }
      }
      const first = slice[0];
      const last = slice[slice.length - 1];
      bars.push({
        id: formatLocalDateKey(first),
        label: `${MONTH_LABELS[first.getMonth()]} ${first.getDate()}`,
        rangeLabel: `${MONTH_LABELS[first.getMonth()]} ${first.getDate()} – ${MONTH_LABELS[last.getMonth()]} ${last.getDate()}`,
        count,
        rounds,
        durationSec,
      });
    }
  } else {
    // 6m: 6 buckets of 30 days
    for (let i = 0; i < periodDates.length; i += 30) {
      const slice = periodDates.slice(i, i + 30);
      let count = 0;
      let rounds = 0;
      let durationSec = 0;
      for (const d of slice) {
        const entry = byDate.get(formatLocalDateKey(d));
        if (entry) {
          count += entry.count;
          rounds += entry.rounds;
          durationSec += entry.durationSec;
        }
      }
      const first = slice[0];
      const last = slice[slice.length - 1];
      bars.push({
        id: formatLocalDateKey(first),
        label: MONTH_LABELS[last.getMonth()],
        rangeLabel: `${MONTH_LABELS[first.getMonth()]} ${first.getDate()} – ${MONTH_LABELS[last.getMonth()]} ${last.getDate()}`,
        count,
        rounds,
        durationSec,
      });
    }
  }

  const maxBarCount = bars.reduce((max, b) => Math.max(max, b.count), 0);

  // 14-day activity heatmap
  const raw14 = [];
  let max14 = 0;
  for (let offset = 13; offset >= 0; offset -= 1) {
    const d = shiftLocalDays(now, -offset);
    const key = formatLocalDateKey(d);
    const entry = byDate.get(key) ?? { count: 0, rounds: 0, durationSec: 0 };
    if (entry.count > max14) {
      max14 = entry.count;
    }
    raw14.push({ d, key, entry });
  }

  const calendar14Days: HeatmapDayCell[] = raw14.map(({ d, key, entry }) => {
    const level = computeHeatmapLevel(entry.count, max14);
    return {
      dateKey: key,
      shortDay: WEEKDAY_LABELS[d.getDay()].slice(0, 2),
      dayOfMonth: String(d.getDate()),
      count: entry.count,
      rounds: entry.rounds,
      intensityLevel: level,
      accentOpacity: HEATMAP_OPACITY_RAMP[level],
    };
  });

  const avgPerDay =
    periodDays > 0 ? Math.round(periodTotalCount / periodDays) : 0;

  return {
    period,
    dhikrId,
    kpis: {
      today: todayCount,
      streak,
      lifetime,
      lifetimeRounds,
      lifetimeDurationSec,
    },
    derived: {
      avgPerDay,
      activeDays: periodActiveDays,
      totalCount: periodTotalCount,
      rounds: periodRounds,
      durationSec: periodDurationSec,
    },
    bars,
    maxBarCount,
    calendar14Days,
  };
}
