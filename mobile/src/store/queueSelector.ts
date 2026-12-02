import { DEFAULT_DHIKR_IDS } from '../constants/defaultDhikr';
import {
  DailyLog,
  DhikrCounter,
  ListSortMode,
  RingQueueRecord,
  RingSyncQueuePayload,
} from '../types/models';

const DEFAULT_ID_RANK = new Map<string, number>(
  DEFAULT_DHIKR_IDS.map((id, idx) => [id, idx])
);

/**
 * Aggregates lifetime historical counts per dhikrClientId from DailyLog entries.
 * History is preserved even when a counter is reset to 0 or disabled.
 */
export function selectLifetimeTotalsByCounter(
  dailyLogs: readonly DailyLog[]
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const log of dailyLogs) {
    totals[log.dhikrClientId] = (totals[log.dhikrClientId] ?? 0) + log.count;
  }
  return totals;
}

function getDefaultRank(counter: DhikrCounter): number {
  if (typeof counter.defaultOrder === 'number') {
    return counter.defaultOrder;
  }
  const canonical = DEFAULT_ID_RANK.get(counter.clientId);
  if (typeof canonical === 'number') {
    return canonical;
  }
  return 1000 + counter.customOrder;
}

/**
 * Returns a comparator implementing all 7 queue sort modes defined in the spec:
 * 'custom' | 'default' | 'az' | 'za' | '33_first' | '100_first' | 'most_repeated'
 */
export function createCounterComparator(
  sortMode: ListSortMode,
  lifetimeTotals: Record<string, number> = {}
): (a: DhikrCounter, b: DhikrCounter) => number {
  return (a: DhikrCounter, b: DhikrCounter): number => {
    switch (sortMode) {
      case 'custom': {
        if (a.customOrder !== b.customOrder) {
          return a.customOrder - b.customOrder;
        }
        return a.clientId.localeCompare(b.clientId);
      }

      case 'default': {
        const rankDiff = getDefaultRank(a) - getDefaultRank(b);
        if (rankDiff !== 0) return rankDiff;
        return a.customOrder - b.customOrder;
      }

      case 'az': {
        const titleDiff = a.title.localeCompare(b.title, undefined, {
          sensitivity: 'base',
        });
        if (titleDiff !== 0) return titleDiff;
        return a.customOrder - b.customOrder;
      }

      case 'za': {
        const titleDiff = b.title.localeCompare(a.title, undefined, {
          sensitivity: 'base',
        });
        if (titleDiff !== 0) return titleDiff;
        return a.customOrder - b.customOrder;
      }

      case '33_first': {
        const aIs33 = a.lapLimit === 33 ? 0 : 1;
        const bIs33 = b.lapLimit === 33 ? 0 : 1;
        if (aIs33 !== bIs33) return aIs33 - bIs33;
        if (a.lapLimit !== b.lapLimit) return a.lapLimit - b.lapLimit;
        return a.customOrder - b.customOrder;
      }

      case '100_first': {
        const aIs100 = a.lapLimit === 100 ? 0 : 1;
        const bIs100 = b.lapLimit === 100 ? 0 : 1;
        if (aIs100 !== bIs100) return aIs100 - bIs100;
        if (a.lapLimit !== b.lapLimit) return b.lapLimit - a.lapLimit;
        return a.customOrder - b.customOrder;
      }

      case 'most_repeated': {
        const aTotal =
          (lifetimeTotals[a.clientId] ?? 0) > 0
            ? lifetimeTotals[a.clientId]
            : a.currentCount;
        const bTotal =
          (lifetimeTotals[b.clientId] ?? 0) > 0
            ? lifetimeTotals[b.clientId]
            : b.currentCount;
        if (aTotal !== bTotal) return bTotal - aTotal;
        return a.customOrder - b.customOrder;
      }
    }
  };
}

/**
 * Unified Active Queue Selector:
 * Filters counters where isActive === true and sorts by preferences.listSortMode.
 * Automatically skips all disabled counters without touching their DailyLog history.
 */
export function selectActiveQueue(
  counters: readonly DhikrCounter[],
  sortMode: ListSortMode,
  dailyLogs: readonly DailyLog[] = []
): DhikrCounter[] {
  const lifetimeTotals =
    sortMode === 'most_repeated'
      ? selectLifetimeTotalsByCounter(dailyLogs)
      : {};
  const comparator = createCounterComparator(sortMode, lifetimeTotals);

  return counters
    .filter((counter) => counter.isActive)
    .slice()
    .sort(comparator);
}

/**
 * Returns disabled counters ordered using the same comparator for display in the Counter List.
 */
export function selectDisabledCounters(
  counters: readonly DhikrCounter[],
  sortMode: ListSortMode,
  dailyLogs: readonly DailyLog[] = []
): DhikrCounter[] {
  const lifetimeTotals =
    sortMode === 'most_repeated'
      ? selectLifetimeTotalsByCounter(dailyLogs)
      : {};
  const comparator = createCounterComparator(sortMode, lifetimeTotals);

  return counters
    .filter((counter) => !counter.isActive)
    .slice()
    .sort(comparator);
}

/**
 * Returns active Daily Routine counters in the exact live activeQueue order
 * for Auto-Chain Routine playback.
 */
export function selectAutoChainQueue(
  counters: readonly DhikrCounter[],
  sortMode: ListSortMode,
  dailyLogs: readonly DailyLog[] = []
): DhikrCounter[] {
  return selectActiveQueue(counters, sortMode, dailyLogs).filter(
    (counter) => counter.isDailyRoutine
  );
}

/**
 * Resolves the currently active counter. If currentClientId was disabled or removed,
 * falls back to the first item in activeQueue.
 */
export function resolveCurrentCounter(
  activeQueue: readonly DhikrCounter[],
  currentClientId: string | null
): DhikrCounter | null {
  if (activeQueue.length === 0) {
    return null;
  }
  if (!currentClientId) {
    return activeQueue[0];
  }
  return (
    activeQueue.find((counter) => counter.clientId === currentClientId) ??
    activeQueue[0]
  );
}

/**
 * Returns the next active counter in activeQueue (wraps around from end to start).
 * Used by Next button (›), swipe left, Auto-Chain, and Ring Side Button (HID_KEY_RIGHT_ARROW).
 */
export function getNextCounterInQueue(
  activeQueue: readonly DhikrCounter[],
  currentClientId: string | null
): DhikrCounter | null {
  if (activeQueue.length === 0) {
    return null;
  }
  if (!currentClientId) {
    return activeQueue[0];
  }
  const currentIndex = activeQueue.findIndex(
    (counter) => counter.clientId === currentClientId
  );
  if (currentIndex === -1) {
    return activeQueue[0];
  }
  const nextIndex = (currentIndex + 1) % activeQueue.length;
  return activeQueue[nextIndex];
}

/**
 * Returns the previous active counter in activeQueue (wraps around from start to end).
 * Used by Prev button (‹) and swipe right.
 */
export function getPrevCounterInQueue(
  activeQueue: readonly DhikrCounter[],
  currentClientId: string | null
): DhikrCounter | null {
  if (activeQueue.length === 0) {
    return null;
  }
  if (!currentClientId) {
    return activeQueue[0];
  }
  const currentIndex = activeQueue.findIndex(
    (counter) => counter.clientId === currentClientId
  );
  if (currentIndex === -1) {
    return activeQueue[0];
  }
  const prevIndex =
    (currentIndex - 1 + activeQueue.length) % activeQueue.length;
  return activeQueue[prevIndex];
}

/**
 * Computes continuous counter metrics for display on the Main Counter screen.
 * Per-lap progress shows lapLimit on exact lap completion (e.g. 33 / 33).
 */
export function getCounterProgressMetrics(
  currentCount: number,
  lapLimit: number
): {
  totalCount: number;
  completedRounds: number;
  beadsInLap: number;
  lapProgressPercent: number;
  isExactLapComplete: boolean;
} {
  const safeLimit = Math.max(1, lapLimit);
  const safeCount = Math.max(0, currentCount);
  const completedRounds = Math.floor(safeCount / safeLimit);
  const remainder = safeCount % safeLimit;
  const isExactLapComplete = safeCount > 0 && remainder === 0;
  const beadsInLap = isExactLapComplete ? safeLimit : remainder;
  const lapProgressPercent = Math.round((beadsInLap / safeLimit) * 100);

  return {
    totalCount: safeCount,
    completedRounds,
    beadsInLap,
    lapProgressPercent,
    isExactLapComplete,
  };
}

/**
 * Formats a Dhikr title into a compact ASCII string (max 24 bytes) for the
 * XIAO ESP32C3 Smart Ring OLED display and NVS/LittleFS flash records.
 */
export function toRingAsciiTitle(title: string, maxBytes: number = 24): string {
  const ascii = title
    .replace(/ﷺ/g, '(SAW)')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!ascii) {
    return 'Dhikr';
  }
  return ascii.slice(0, maxBytes);
}

/**
 * Builds the compact active queue payload to push over BLE GATT SYNC_RX
 * to "Noor Ring" (capped at 100 active counters per spec).
 */
export function buildRingSyncQueuePayload(
  activeQueue: readonly DhikrCounter[],
  currentClientId: string | null,
  maxItems: number = 100
): RingSyncQueuePayload {
  const sliced = activeQueue.slice(0, maxItems);
  const activeIdx = currentClientId
    ? sliced.findIndex((counter) => counter.clientId === currentClientId)
    : 0;

  const items: RingQueueRecord[] = sliced.map((counter, index) => ({
    index,
    clientId: counter.clientId,
    shortAsciiTitle: toRingAsciiTitle(counter.title, 24),
    lapLimit: counter.lapLimit,
    currentCount: counter.currentCount,
  }));

  return {
    activeIndex: activeIdx >= 0 ? activeIdx : 0,
    items,
  };
}
