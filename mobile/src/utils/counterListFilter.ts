import {
  selectActiveQueue,
  selectDisabledCounters,
} from '../store/queueSelector';
import { DailyLog, DhikrCounter, ListSortMode } from '../types/models';

export type CounterFilterId =
  | 'all'
  | 'active'
  | 'disabled'
  | 'tasbih_33'
  | 'count_100'
  | 'daily_routine'
  | 'done';

export interface CounterFilterOption {
  id: CounterFilterId;
  label: string;
}

export const COUNTER_FILTER_OPTIONS: CounterFilterOption[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'disabled', label: 'Disabled' },
  { id: 'tasbih_33', label: '33× Tasbih' },
  { id: 'count_100', label: '100× Count' },
  { id: 'daily_routine', label: 'Daily Routine' },
  { id: 'done', label: 'Done ✔' },
];

export interface SortModeOption {
  id: ListSortMode;
  label: string;
}

export const SORT_MODE_OPTIONS: SortModeOption[] = [
  { id: 'custom', label: 'Custom Order (Drag & Drop)' },
  { id: 'default', label: 'Default' },
  { id: 'az', label: 'A→Z' },
  { id: 'za', label: 'Z→A' },
  { id: '33_first', label: '33 Counts First' },
  { id: '100_first', label: '100 Counts First' },
  { id: 'most_repeated', label: 'Most Repeated' },
];

export function matchesCounterSearch(
  counter: DhikrCounter,
  rawQuery: string
): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) {
    return true;
  }
  const inTitle = counter.title.toLowerCase().includes(query);
  const inArabic = counter.arabicText.toLowerCase().includes(query);
  return inTitle || inArabic;
}

export function matchesCounterFilter(
  counter: DhikrCounter,
  filterId: CounterFilterId
): boolean {
  switch (filterId) {
    case 'all':
      return true;
    case 'active':
      return counter.isActive;
    case 'disabled':
      return !counter.isActive;
    case 'tasbih_33':
      return counter.lapLimit === 33;
    case 'count_100':
      return counter.lapLimit === 100;
    case 'daily_routine':
      return counter.isDailyRoutine;
    case 'done':
      return counter.currentCount >= counter.lapLimit;
  }
}

export interface FilteredCounterSections {
  activeItems: DhikrCounter[];
  disabledItems: DhikrCounter[];
  allVisible: DhikrCounter[];
  canDragReorder: boolean;
}

/**
 * Computes ordered active & disabled counter lists matching search + filter pills.
 * Active counters always follow the exact live activeQueue order from queueSelector.ts.
 */
export function filterAndSortCounters(
  counters: readonly DhikrCounter[],
  dailyLogs: readonly DailyLog[],
  sortMode: ListSortMode,
  filterId: CounterFilterId,
  searchQuery: string
): FilteredCounterSections {
  const orderedActive = selectActiveQueue(counters, sortMode, dailyLogs);
  const orderedDisabled = selectDisabledCounters(counters, sortMode, dailyLogs);

  const activeItems = orderedActive.filter(
    (c) => matchesCounterSearch(c, searchQuery) && matchesCounterFilter(c, filterId)
  );
  const disabledItems = orderedDisabled.filter(
    (c) => matchesCounterSearch(c, searchQuery) && matchesCounterFilter(c, filterId)
  );

  const canDragReorder =
    sortMode === 'custom' &&
    searchQuery.trim().length === 0 &&
    (filterId === 'all' || filterId === 'active');

  return {
    activeItems,
    disabledItems,
    allVisible: [...activeItems, ...disabledItems],
    canDragReorder,
  };
}

/**
 * Pure array reorder helper for both drag-and-drop and accessible up/down arrows.
 */
export function moveItemInList<T>(
  items: readonly T[],
  fromIndex: number,
  toIndex: number
): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items.slice();
  }
  const copy = items.slice();
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}
