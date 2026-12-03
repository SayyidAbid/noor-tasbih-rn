import { createDefaultDhikrCounters } from '../constants/defaultDhikr';
import {
  buildRingSyncQueuePayload,
  getCounterProgressMetrics,
  getNextCounterInQueue,
  getPrevCounterInQueue,
  resolveCurrentCounter,
  selectActiveQueue,
  selectAutoChainQueue,
  toRingAsciiTitle,
} from '../store/queueSelector';
import { useTasbihStore } from '../store/useTasbihStore';
import { DailyLog } from '../types/models';

describe('queueSelector', () => {
  const baseTimestamp = '2026-01-01T00:00:00.000Z';

  it('filters out disabled counters while preserving order', () => {
    const counters = createDefaultDhikrCounters(baseTimestamp).map((c) =>
      c.clientId === 'default_alhamdulillah' ? { ...c, isActive: false } : c
    );

    const queue = selectActiveQueue(counters, 'custom');
    expect(queue.length).toBe(7);
    expect(queue.some((c) => c.clientId === 'default_alhamdulillah')).toBe(
      false
    );

    // Next after SubhanAllah skips disabled Alhamdulillah and lands on Allahu Akbar
    const next = getNextCounterInQueue(queue, 'default_subhanallah');
    expect(next?.clientId).toBe('default_allahu_akbar');

    // Prev from Allahu Akbar wraps back to SubhanAllah
    const prev = getPrevCounterInQueue(queue, 'default_allahu_akbar');
    expect(prev?.clientId).toBe('default_subhanallah');
  });

  it('supports all 7 sort modes cleanly', () => {
    const counters = createDefaultDhikrCounters(baseTimestamp);
    const logs: DailyLog[] = [
      {
        dhikrClientId: 'default_astaghfirullah',
        dateKey: '2026-01-01',
        count: 500,
        rounds: 5,
        durationSec: 120,
        updatedAt: baseTimestamp,
      },
      {
        dhikrClientId: 'default_salawat',
        dateKey: '2026-01-01',
        count: 250,
        rounds: 2,
        durationSec: 80,
        updatedAt: baseTimestamp,
      },
    ];

    const az = selectActiveQueue(counters, 'az');
    expect(az[0].title).toBe('Alhamdulillah');

    const za = selectActiveQueue(counters, 'za');
    expect(za[0].title).toBe('SubhanAllahi wa bihamdihi');

    const first33 = selectActiveQueue(counters, '33_first');
    expect(first33.slice(0, 4).every((c) => c.lapLimit === 33)).toBe(true);

    const first100 = selectActiveQueue(counters, '100_first');
    expect(first100.slice(0, 4).every((c) => c.lapLimit === 100)).toBe(true);

    const mostRepeated = selectActiveQueue(counters, 'most_repeated', logs);
    expect(mostRepeated[0].clientId).toBe('default_astaghfirullah');
    expect(mostRepeated[1].clientId).toBe('default_salawat');
  });

  it('wraps around at ends of activeQueue and handles Auto-Chain subset', () => {
    const counters = createDefaultDhikrCounters(baseTimestamp);
    const active = selectActiveQueue(counters, 'custom');
    const lastId = active[active.length - 1].clientId;

    expect(getNextCounterInQueue(active, lastId)?.clientId).toBe(
      active[0].clientId
    );
    expect(getPrevCounterInQueue(active, active[0].clientId)?.clientId).toBe(
      lastId
    );

    const autoChain = selectAutoChainQueue(counters, 'custom');
    expect(autoChain.map((c) => c.clientId)).toEqual([
      'default_subhanallah',
      'default_alhamdulillah',
      'default_allahu_akbar',
    ]);
  });

  it('builds compact <=24B ASCII Ring GATT sync payload capped at 100 items', () => {
    const counters = createDefaultDhikrCounters(baseTimestamp);
    const active = selectActiveQueue(counters, 'custom');
    const payload = buildRingSyncQueuePayload(active, 'default_salawat');

    expect(payload.activeIndex).toBe(6);
    expect(payload.items).toHaveLength(8);
    expect(payload.items[6].shortAsciiTitle.length).toBeLessThanOrEqual(24);
    expect(toRingAsciiTitle('Salawat upon the Prophet ﷺ')).toBe(
      'Salawat upon the Prophet'
    );
  });

  it('computes continuous counter progress with exact lap completion', () => {
    expect(getCounterProgressMetrics(0, 33)).toEqual({
      totalCount: 0,
      completedRounds: 0,
      beadsInLap: 0,
      lapProgressPercent: 0,
      isExactLapComplete: false,
    });
    expect(getCounterProgressMetrics(33, 33)).toEqual({
      totalCount: 33,
      completedRounds: 1,
      beadsInLap: 33,
      lapProgressPercent: 100,
      isExactLapComplete: true,
    });
    expect(getCounterProgressMetrics(35, 33)).toEqual({
      totalCount: 35,
      completedRounds: 1,
      beadsInLap: 2,
      lapProgressPercent: 6,
      isExactLapComplete: false,
    });
  });

  it('falls back to first active counter when current counter is disabled', () => {
    const counters = createDefaultDhikrCounters(baseTimestamp).map((c) =>
      c.clientId === 'default_subhanallah' ? { ...c, isActive: false } : c
    );
    const active = selectActiveQueue(counters, 'custom');
    expect(resolveCurrentCounter(active, 'default_subhanallah')?.clientId).toBe(
      'default_alhamdulillah'
    );
  });
});

describe('useTasbihStore offline queue & reset invariants', () => {
  beforeEach(() => {
    const fresh = createDefaultDhikrCounters();
    useTasbihStore.setState({
      counters: fresh,
      dailyLogs: [],
      currentCounterId: fresh[0].clientId,
      ringSyncPending: false,
      lastResetSnapshot: null,
    });
  });

  it('flags ringSyncPending on sort, reorder, and Active/Disabled toggle while preserving DailyLog on reset', () => {
    const store = useTasbihStore.getState();

    // Tap twice -> updates both currentCount and DailyLog
    store.incrementCounter();
    store.incrementCounter();
    expect(useTasbihStore.getState().getCurrentCounter()?.currentCount).toBe(2);
    expect(useTasbihStore.getState().dailyLogs[0]?.count).toBe(2);

    // Reset sets currentCount = 0 but NEVER deletes or decrements DailyLog
    useTasbihStore.getState().resetCounter();
    expect(useTasbihStore.getState().getCurrentCounter()?.currentCount).toBe(0);
    expect(useTasbihStore.getState().dailyLogs[0]?.count).toBe(2);

    // Undo restores previous count within 3.5s
    expect(useTasbihStore.getState().undoLastReset()).toBe(true);
    expect(useTasbihStore.getState().getCurrentCounter()?.currentCount).toBe(2);

    // Sort change returns a new sorted counters reference, bumps queueVersion, and updates nextCounter() immediately
    const beforeSortCounters = useTasbihStore.getState().counters;
    const beforeVersion = useTasbihStore.getState().queueVersion;
    useTasbihStore.getState().clearRingSyncPending();
    useTasbihStore.getState().setListSortMode('az');
    expect(useTasbihStore.getState().ringSyncPending).toBe(true);
    expect(useTasbihStore.getState().counters).not.toBe(beforeSortCounters);
    expect(useTasbihStore.getState().counters[0].title).toBe('Alhamdulillah');
    expect(useTasbihStore.getState().queueVersion).toBe(beforeVersion + 1);

    // Reorder returns a new sorted counters reference, switches to custom, and updates nextCounter() immediately
    const beforeReorderCounters = useTasbihStore.getState().counters;
    useTasbihStore.getState().clearRingSyncPending();
    useTasbihStore
      .getState()
      .reorderActiveCounters([
        'default_allahu_akbar',
        'default_subhanallah',
        'default_alhamdulillah',
        'default_la_ilaha_illallah',
        'default_astaghfirullah',
        'default_subhanallahi_wa_bihamdihi',
        'default_salawat',
        'default_la_hawla',
      ]);
    expect(useTasbihStore.getState().ringSyncPending).toBe(true);
    expect(useTasbihStore.getState().preferences.listSortMode).toBe('custom');
    expect(useTasbihStore.getState().counters).not.toBe(beforeReorderCounters);
    expect(useTasbihStore.getState().counters[0].clientId).toBe(
      'default_allahu_akbar'
    );
    expect(useTasbihStore.getState().getActiveQueue()[0].clientId).toBe(
      'default_allahu_akbar'
    );

    // Next counter immediately follows the newly reordered activeQueue without restarting
    useTasbihStore.getState().selectCounter('default_allahu_akbar');
    expect(useTasbihStore.getState().nextCounter()?.clientId).toBe(
      'default_subhanallah'
    );

    // Enforces at least 1 active counter
    const allIds = useTasbihStore.getState().counters.map((c) => c.clientId);
    for (let i = 0; i < allIds.length - 1; i += 1) {
      expect(useTasbihStore.getState().toggleCounterActive(allIds[i])).toBe(
        true
      );
    }
    expect(
      useTasbihStore.getState().toggleCounterActive(allIds[allIds.length - 1])
    ).toBe(false);
  });
});
