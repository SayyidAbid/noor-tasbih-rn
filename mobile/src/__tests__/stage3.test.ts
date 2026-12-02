import { createDefaultDhikrCounters } from '../constants/defaultDhikr';
import {
  buildLocalBackupSnapshot,
  parseBackupSnapshotJson,
  restoreBackupSnapshotIntoStore,
} from '../services/backupService';
import { useTasbihStore } from '../store/useTasbihStore';
import { DailyLog } from '../types/models';
import {
  COUNTER_FILTER_OPTIONS,
  filterAndSortCounters,
  moveItemInList,
  SORT_MODE_OPTIONS,
} from '../utils/counterListFilter';
import {
  computeLocalStatsSummary,
  formatDurationCompact,
  formatLocalDateKey,
} from '../utils/statsCalculator';
import {
  AD_FREE_PLAN_CARDS,
  HARDWARE_PURCHASE_PLANS,
} from '../constants/monetization';

describe('Stage 3 — Counter List Search, Filter Pills & Reordering', () => {
  const baseTs = '2026-05-15T10:00:00.000Z';

  it('provides all 7 filter pills and all 7 sort options', () => {
    expect(COUNTER_FILTER_OPTIONS.map((f) => f.label)).toEqual([
      'All',
      'Active',
      'Disabled',
      '33× Tasbih',
      '100× Count',
      'Daily Routine',
      'Done ✔',
    ]);

    expect(SORT_MODE_OPTIONS.map((s) => s.id)).toEqual([
      'custom',
      'default',
      'az',
      'za',
      '33_first',
      '100_first',
      'most_repeated',
    ]);
  });

  it('searches English & Arabic text and filters Active/Disabled/Done/33/100/Daily Routine', () => {
    const counters = createDefaultDhikrCounters(baseTs).map((c) => {
      if (c.clientId === 'default_subhanallah') {
        return { ...c, currentCount: 33 };
      }
      if (c.clientId === 'default_astaghfirullah') {
        return { ...c, isActive: false };
      }
      return c;
    });

    // Arabic search matches SubhanAllah & SubhanAllahi wa bihamdihi
    const arabicSearch = filterAndSortCounters(
      counters,
      [],
      'custom',
      'all',
      'سُبْحَانَ'
    );
    expect(arabicSearch.activeItems.length).toBe(2);
    expect(arabicSearch.canDragReorder).toBe(false);

    // Filter pills
    const disabledOnly = filterAndSortCounters(
      counters,
      [],
      'custom',
      'disabled',
      ''
    );
    expect(disabledOnly.activeItems).toHaveLength(0);
    expect(disabledOnly.disabledItems.map((c) => c.clientId)).toEqual([
      'default_astaghfirullah',
    ]);

    const doneOnly = filterAndSortCounters(counters, [], 'custom', 'done', '');
    expect(doneOnly.activeItems.map((c) => c.clientId)).toEqual([
      'default_subhanallah',
    ]);

    const tasbih33 = filterAndSortCounters(
      counters,
      [],
      'custom',
      'tasbih_33',
      ''
    );
    expect(tasbih33.allVisible.every((c) => c.lapLimit === 33)).toBe(true);

    const count100 = filterAndSortCounters(
      counters,
      [],
      'custom',
      'count_100',
      ''
    );
    expect(count100.allVisible.every((c) => c.lapLimit === 100)).toBe(true);

    const dailyRoutine = filterAndSortCounters(
      counters,
      [],
      'custom',
      'daily_routine',
      ''
    );
    expect(dailyRoutine.activeItems.map((c) => c.clientId)).toEqual([
      'default_subhanallah',
      'default_alhamdulillah',
      'default_allahu_akbar',
    ]);

    // Drag reorder enabled only in custom mode with no search and all/active filter
    const draggableView = filterAndSortCounters(
      counters,
      [],
      'custom',
      'all',
      ''
    );
    expect(draggableView.canDragReorder).toBe(true);
    expect(moveItemInList(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
  });
});

describe('Stage 3 — Statistics Screen Analytics Engine', () => {
  const fixedNow = new Date(2026, 4, 15, 12, 0, 0); // 2026-05-15 local
  const todayKey = formatLocalDateKey(fixedNow);
  const yesterdayKey = formatLocalDateKey(new Date(2026, 4, 14, 12, 0, 0));
  const twoDaysAgoKey = formatLocalDateKey(new Date(2026, 4, 13, 12, 0, 0));

  const sampleLogs: DailyLog[] = [
    {
      dhikrClientId: 'default_subhanallah',
      dateKey: todayKey,
      count: 66,
      rounds: 2,
      durationSec: 120,
      updatedAt: '2026-05-15T10:00:00.000Z',
    },
    {
      dhikrClientId: 'default_alhamdulillah',
      dateKey: todayKey,
      count: 33,
      rounds: 1,
      durationSec: 60,
      updatedAt: '2026-05-15T10:05:00.000Z',
    },
    {
      dhikrClientId: 'default_subhanallah',
      dateKey: yesterdayKey,
      count: 33,
      rounds: 1,
      durationSec: 55,
      updatedAt: '2026-05-14T10:00:00.000Z',
    },
    {
      dhikrClientId: 'default_subhanallah',
      dateKey: twoDaysAgoKey,
      count: 99,
      rounds: 3,
      durationSec: 185,
      updatedAt: '2026-05-13T10:00:00.000Z',
    },
  ];

  it('computes Common (All Dhikr) and Per-Dhikr KPIs, derived metrics, and 14-day heatmap', () => {
    const commonWeek = computeLocalStatsSummary(
      sampleLogs,
      'week',
      'all',
      fixedNow
    );
    expect(commonWeek.kpis.today).toBe(99);
    expect(commonWeek.kpis.streak).toBe(3);
    expect(commonWeek.kpis.lifetime).toBe(231);
    expect(commonWeek.derived.activeDays).toBe(3);
    expect(commonWeek.derived.rounds).toBe(7);
    expect(commonWeek.derived.avgPerDay).toBe(33); // 231 / 7 = 33
    expect(commonWeek.bars).toHaveLength(7);
    expect(commonWeek.calendar14Days).toHaveLength(14);
    expect(formatDurationCompact(commonWeek.derived.durationSec)).toBe('7m');

    const perDhikr = computeLocalStatsSummary(
      sampleLogs,
      'week',
      'default_alhamdulillah',
      fixedNow
    );
    expect(perDhikr.kpis.today).toBe(33);
    expect(perDhikr.kpis.streak).toBe(1);
    expect(perDhikr.kpis.lifetime).toBe(33);

    // Verify all 5 periods produce valid non-empty bar series
    for (const p of ['today', 'week', 'month', '3m', '6m'] as const) {
      const res = computeLocalStatsSummary(sampleLogs, p, 'all', fixedNow);
      expect(res.bars.length).toBeGreaterThan(0);
    }
  });
});

describe('Stage 3 — Backup Snapshot & Non-Destructive Restore', () => {
  beforeEach(() => {
    const fresh = createDefaultDhikrCounters();
    useTasbihStore.setState({
      counters: fresh,
      dailyLogs: [],
      currentCounterId: fresh[0].clientId,
      ringSyncPending: false,
    });
  });

  it('exports and restores customOrder, isActive, and merges DailyLog non-destructively', () => {
    useTasbihStore.getState().incrementCounter();
    useTasbihStore.getState().incrementCounter();
    const snapshot = buildLocalBackupSnapshot();
    const json = JSON.stringify(snapshot);
    const parsed = parseBackupSnapshotJson(json);

    expect(parsed.counters).toHaveLength(8);
    expect(parsed.dailyLogs[0]?.count).toBe(2);

    // Restore a snapshot with lower DailyLog count -> must NEVER decrement existing DailyLog
    const olderSnapshot = {
      ...parsed,
      counters: parsed.counters.map((c) => ({ ...c, isActive: false })), // all disabled -> validator must keep >= 1 active
      dailyLogs: [
        {
          ...parsed.dailyLogs[0],
          count: 1,
        },
      ],
    };
    const validated = parseBackupSnapshotJson(JSON.stringify(olderSnapshot));
    expect(validated.counters.some((c) => c.isActive)).toBe(true);

    restoreBackupSnapshotIntoStore(validated);
    expect(useTasbihStore.getState().dailyLogs[0]?.count).toBe(2);
    expect(useTasbihStore.getState().ringSyncPending).toBe(true);
  });
});

describe('Stage 3 — Subscription Poster Exact Pricing & Hardware Plans', () => {
  it('matches Section A Ad-Free pricing (₹42, ₹403 20% Off, ₹999) and Section B strictly 2 hardware plans', () => {
    expect(AD_FREE_PLAN_CARDS.map((p) => p.priceLabel)).toEqual([
      '₹42',
      '₹403',
      '₹999',
    ]);
    expect(AD_FREE_PLAN_CARDS[1].badge).toBe('20% Off');

    // Strictly ONLY 2 Device Purchase Plans — Zero Recurring Subscription Ever
    expect(HARDWARE_PURCHASE_PLANS).toHaveLength(2);
    expect(HARDWARE_PURCHASE_PLANS[0].id).toBe('ring_plus_126');
    expect(HARDWARE_PURCHASE_PLANS[0].priceLabel).toContain('+ ₹126');
    expect(HARDWARE_PURCHASE_PLANS[1].id).toBe('biochip_plus_252');
    expect(HARDWARE_PURCHASE_PLANS[1].priceLabel).toContain('+ ₹126 + ₹126');
  });
});
