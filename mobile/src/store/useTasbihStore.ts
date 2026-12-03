import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { createDefaultDhikrCounters } from '../constants/defaultDhikr';
import {
  createDefaultPreferences,
  createDefaultSubscription,
} from '../constants/defaultPreferences';
import { offlineStorage } from '../storage/localStorage';
import {
  AuthUserProfile,
  BioSignatureTemplate,
  DailyLog,
  DailyLogDelta,
  DhikrCounter,
  HardwareDevice,
  ListSortMode,
  ResetUndoSnapshot,
  UserPreferences,
  UserSubscription,
} from '../types/models';
import {
  getNextCounterInQueue,
  getPrevCounterInQueue,
  resolveCurrentCounter,
  selectActiveQueue,
  selectAutoChainQueue,
  selectDisabledCounters,
} from './queueSelector';

function sortCountersSnapshot(
  counters: readonly DhikrCounter[],
  sortMode: ListSortMode,
  dailyLogs: readonly DailyLog[]
): DhikrCounter[] {
  const orderedActive = selectActiveQueue(counters, sortMode, dailyLogs);
  const orderedDisabled = selectDisabledCounters(counters, sortMode, dailyLogs);
  return [...orderedActive, ...orderedDisabled];
}

const UNDO_WINDOW_MS = 3500;

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export interface PendingSyncState {
  preferencesDirty: boolean;
  dirtyCounterIds: string[];
  dailyLogDeltas: DailyLogDelta[];
  dirtyBioSignatureKeys: string[];
}

export interface IncrementResult {
  counter: DhikrCounter | null;
  lapCompleted: boolean;
  lockedAtLapEnd: boolean;
}

export interface AddCounterInput {
  title: string;
  arabicText?: string;
  lapLimit: number;
  isActive?: boolean;
  isDailyRoutine?: boolean;
}

export interface UpdateCounterPatch {
  title?: string;
  arabicText?: string;
  lapLimit?: number;
  isActive?: boolean;
  isDailyRoutine?: boolean;
}

export interface TasbihState {
  // Core offline-first data
  counters: DhikrCounter[];
  dailyLogs: DailyLog[];
  preferences: UserPreferences;
  subscription: UserSubscription;
  bioSignatures: BioSignatureTemplate[];
  devices: HardwareDevice[];

  // Active session & UI state
  currentCounterId: string | null;
  queueVersion: number;
  autoChainActive: boolean;
  groupModeEnabled: boolean;
  groupSize: number;
  proDemoEnabled: boolean;
  ringConnected: boolean;
  bioConnected: boolean;
  lastResetSnapshot: ResetUndoSnapshot | null;

  // Sync flags
  ringSyncPending: boolean;
  pendingSync: PendingSyncState;
  lastSyncedAt: string | null;
  authToken: string | null;
  authUser: AuthUserProfile | null;

  // Derived helper getters
  getActiveQueue: () => DhikrCounter[];
  getCurrentCounter: () => DhikrCounter | null;

  // Core counting actions (0ms local update)
  incrementCounter: (
    stepOverride?: number,
    durationSecDelta?: number
  ) => IncrementResult;
  selectCounter: (clientId: string) => void;
  nextCounter: () => DhikrCounter | null;
  prevCounter: () => DhikrCounter | null;
  startAutoChain: () => DhikrCounter | null;
  stopAutoChain: () => void;
  advanceAutoChain: () => DhikrCounter | null;
  resetCounter: (clientId?: string) => void;
  resetAllCounters: () => void;
  undoLastReset: () => boolean;
  clearResetUndo: () => void;

  // Group mode
  setGroupMode: (enabled: boolean) => void;
  setGroupSize: (size: number) => void;

  // Queue & Counter List mutations (immediately update activeQueue & set ringSyncPending = true)
  setListSortMode: (mode: ListSortMode) => void;
  reorderActiveCounters: (orderedActiveClientIds: string[]) => void;
  toggleCounterActive: (clientId: string) => boolean;
  addCounter: (input: AddCounterInput) => DhikrCounter;
  updateCounter: (clientId: string, patch: UpdateCounterPatch) => void;
  deleteCounter: (clientId: string) => boolean;

  // Preferences & Hardware / Sync state updates
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  setProDemoEnabled: (enabled: boolean) => void;
  setHardwareConnection: (
    device: 'ring' | 'bio',
    connected: boolean
  ) => void;
  markRingSyncPending: () => void;
  clearRingSyncPending: () => void;
  applyRingOfflineSync: (input: {
    activeClientId?: string | null;
    deltas: Array<{ clientId: string; countDelta: number }>;
  }) => void;

  // Auth & Cloud Sync helpers
  setAuthSession: (
    token: string | null,
    user: AuthUserProfile | null,
    subscription?: UserSubscription
  ) => void;
  clearPendingSyncAfterPush: (serverTime: string) => void;
  mergePulledCloudState: (data: {
    serverTime: string;
    preferences: UserPreferences | null;
    subscription?: UserSubscription;
    counters: DhikrCounter[];
    dailyLogs: DailyLog[];
    bioSignatures: BioSignatureTemplate[];
    devices: HardwareDevice[];
  }) => void;
}

function addUniqueId(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids : [...ids, id];
}

function upsertDailyLogAndDelta(
  dailyLogs: DailyLog[],
  pendingDeltas: DailyLogDelta[],
  dhikrClientId: string,
  dateKey: string,
  countDelta: number,
  roundsDelta: number,
  durationSecDelta: number,
  nowIso: string
): { dailyLogs: DailyLog[]; dailyLogDeltas: DailyLogDelta[] } {
  const nextLogs = dailyLogs.slice();
  const logIdx = nextLogs.findIndex(
    (entry) =>
      entry.dhikrClientId === dhikrClientId && entry.dateKey === dateKey
  );

  if (logIdx >= 0) {
    const existing = nextLogs[logIdx];
    nextLogs[logIdx] = {
      ...existing,
      count: existing.count + countDelta,
      rounds: existing.rounds + roundsDelta,
      durationSec: existing.durationSec + durationSecDelta,
      updatedAt: nowIso,
    };
  } else {
    nextLogs.push({
      dhikrClientId,
      dateKey,
      count: countDelta,
      rounds: roundsDelta,
      durationSec: durationSecDelta,
      updatedAt: nowIso,
    });
  }

  const nextDeltas = pendingDeltas.slice();
  const deltaIdx = nextDeltas.findIndex(
    (entry) =>
      entry.dhikrClientId === dhikrClientId && entry.dateKey === dateKey
  );
  if (deltaIdx >= 0) {
    const existing = nextDeltas[deltaIdx];
    nextDeltas[deltaIdx] = {
      ...existing,
      countDelta: existing.countDelta + countDelta,
      roundsDelta: existing.roundsDelta + roundsDelta,
      durationSecDelta: existing.durationSecDelta + durationSecDelta,
      updatedAt: nowIso,
    };
  } else {
    nextDeltas.push({
      dhikrClientId,
      dateKey,
      countDelta,
      roundsDelta,
      durationSecDelta,
      updatedAt: nowIso,
    });
  }

  return { dailyLogs: nextLogs, dailyLogDeltas: nextDeltas };
}

const initialCounters = createDefaultDhikrCounters();

export const useTasbihStore = create<TasbihState>()(
  persist(
    (set, get) => ({
      counters: initialCounters,
      dailyLogs: [],
      preferences: createDefaultPreferences(),
      subscription: createDefaultSubscription(),
      bioSignatures: [],
      devices: [],

      currentCounterId: initialCounters[0]?.clientId ?? null,
      queueVersion: 0,
      autoChainActive: false,
      groupModeEnabled: false,
      groupSize: 2,
      proDemoEnabled: false,
      ringConnected: false,
      bioConnected: false,
      lastResetSnapshot: null,

      ringSyncPending: false,
      pendingSync: {
        preferencesDirty: false,
        dirtyCounterIds: [],
        dailyLogDeltas: [],
        dirtyBioSignatureKeys: [],
      },
      lastSyncedAt: null,
      authToken: null,
      authUser: null,

      getActiveQueue: () => {
        const state = get();
        return selectActiveQueue(
          state.counters,
          state.preferences.listSortMode,
          state.dailyLogs
        );
      },

      getCurrentCounter: () => {
        const state = get();
        const activeQueue = selectActiveQueue(
          state.counters,
          state.preferences.listSortMode,
          state.dailyLogs
        );
        return resolveCurrentCounter(activeQueue, state.currentCounterId);
      },

      incrementCounter: (stepOverride, durationSecDelta = 0) => {
        const state = get();
        const activeQueue = selectActiveQueue(
          state.counters,
          state.preferences.listSortMode,
          state.dailyLogs
        );
        const current = resolveCurrentCounter(
          activeQueue,
          state.currentCounterId
        );
        if (!current) {
          return { counter: null, lapCompleted: false, lockedAtLapEnd: false };
        }

        const step = Math.max(1, stepOverride ?? 1);
        const prevCount = current.currentCount;
        const nextCount = prevCount + step;
        const prevRounds = Math.floor(prevCount / current.lapLimit);
        const nextRounds = Math.floor(nextCount / current.lapLimit);
        const roundsDelta = Math.max(0, nextRounds - prevRounds);
        const lapCompleted = roundsDelta > 0;
        const logCountDelta = state.groupModeEnabled
          ? step * Math.max(1, state.groupSize)
          : step;

        const nowIso = new Date().toISOString();
        const todayKey = getLocalDateKey();

        const updatedCounter: DhikrCounter = {
          ...current,
          currentCount: nextCount,
          updatedAt: nowIso,
        };

        const updatedCounters = state.counters.map((item) =>
          item.clientId === current.clientId ? updatedCounter : item
        );

        const { dailyLogs, dailyLogDeltas } = upsertDailyLogAndDelta(
          state.dailyLogs,
          state.pendingSync.dailyLogDeltas,
          current.clientId,
          todayKey,
          logCountDelta,
          roundsDelta,
          durationSecDelta,
          nowIso
        );

        set({
          counters: updatedCounters,
          currentCounterId: current.clientId,
          dailyLogs,
          lastResetSnapshot: null,
          pendingSync: {
            ...state.pendingSync,
            dirtyCounterIds: addUniqueId(
              state.pendingSync.dirtyCounterIds,
              current.clientId
            ),
            dailyLogDeltas,
          },
        });

        return {
          counter: updatedCounter,
          lapCompleted,
          lockedAtLapEnd: lapCompleted && state.preferences.lapEndLock,
        };
      },

      selectCounter: (clientId) => {
        const state = get();
        const target = state.counters.find(
          (item) => item.clientId === clientId && item.isActive
        );
        if (!target) {
          return;
        }
        set({
          currentCounterId: target.clientId,
          ringSyncPending: true,
        });
      },

      nextCounter: () => {
        const state = get();
        const queue = state.autoChainActive
          ? selectAutoChainQueue(
              state.counters,
              state.preferences.listSortMode,
              state.dailyLogs
            )
          : selectActiveQueue(
              state.counters,
              state.preferences.listSortMode,
              state.dailyLogs
            );
        const next = getNextCounterInQueue(queue, state.currentCounterId);
        if (next) {
          set({ currentCounterId: next.clientId });
        }
        return next;
      },

      prevCounter: () => {
        const state = get();
        const queue = state.autoChainActive
          ? selectAutoChainQueue(
              state.counters,
              state.preferences.listSortMode,
              state.dailyLogs
            )
          : selectActiveQueue(
              state.counters,
              state.preferences.listSortMode,
              state.dailyLogs
            );
        const prev = getPrevCounterInQueue(queue, state.currentCounterId);
        if (prev) {
          set({ currentCounterId: prev.clientId });
        }
        return prev;
      },

      startAutoChain: () => {
        const state = get();
        const chainQueue = selectAutoChainQueue(
          state.counters,
          state.preferences.listSortMode,
          state.dailyLogs
        );
        const first = chainQueue[0] ?? null;
        if (!first) {
          return null;
        }
        set({
          autoChainActive: true,
          currentCounterId: first.clientId,
          ringSyncPending: true,
        });
        return first;
      },

      stopAutoChain: () => {
        set({ autoChainActive: false });
      },

      advanceAutoChain: () => {
        const state = get();
        const chainQueue = selectAutoChainQueue(
          state.counters,
          state.preferences.listSortMode,
          state.dailyLogs
        );
        if (chainQueue.length === 0) {
          set({ autoChainActive: false });
          return null;
        }
        const next = getNextCounterInQueue(chainQueue, state.currentCounterId);
        if (next) {
          set({ currentCounterId: next.clientId });
        }
        return next;
      },

      // Resetting a counter sets currentCount = 0 on DhikrCounter but NEVER touches DailyLog.
      resetCounter: (clientId) => {
        const state = get();
        const activeQueue = selectActiveQueue(
          state.counters,
          state.preferences.listSortMode,
          state.dailyLogs
        );
        const target = clientId
          ? state.counters.find((c) => c.clientId === clientId) ?? null
          : resolveCurrentCounter(activeQueue, state.currentCounterId);

        if (!target || target.currentCount === 0) {
          return;
        }

        const nowIso = new Date().toISOString();
        const snapshot: ResetUndoSnapshot = {
          type: 'single',
          counters: [
            { clientId: target.clientId, previousCount: target.currentCount },
          ],
          expiresAt: Date.now() + UNDO_WINDOW_MS,
        };

        set({
          counters: state.counters.map((item) =>
            item.clientId === target.clientId
              ? { ...item, currentCount: 0, updatedAt: nowIso }
              : item
          ),
          lastResetSnapshot: snapshot,
          ringSyncPending: true,
          pendingSync: {
            ...state.pendingSync,
            dirtyCounterIds: addUniqueId(
              state.pendingSync.dirtyCounterIds,
              target.clientId
            ),
          },
        });
      },

      resetAllCounters: () => {
        const state = get();
        const nonZero = state.counters.filter((c) => c.currentCount > 0);
        if (nonZero.length === 0) {
          return;
        }

        const nowIso = new Date().toISOString();
        const snapshot: ResetUndoSnapshot = {
          type: 'all',
          counters: nonZero.map((c) => ({
            clientId: c.clientId,
            previousCount: c.currentCount,
          })),
          expiresAt: Date.now() + UNDO_WINDOW_MS,
        };

        let dirtyIds = state.pendingSync.dirtyCounterIds;
        for (const c of nonZero) {
          dirtyIds = addUniqueId(dirtyIds, c.clientId);
        }

        set({
          counters: state.counters.map((item) =>
            item.currentCount > 0
              ? { ...item, currentCount: 0, updatedAt: nowIso }
              : item
          ),
          lastResetSnapshot: snapshot,
          ringSyncPending: true,
          pendingSync: {
            ...state.pendingSync,
            dirtyCounterIds: dirtyIds,
          },
        });
      },

      undoLastReset: () => {
        const state = get();
        const snapshot = state.lastResetSnapshot;
        if (!snapshot || Date.now() > snapshot.expiresAt) {
          set({ lastResetSnapshot: null });
          return false;
        }

        const restoreMap = new Map(
          snapshot.counters.map((item) => [item.clientId, item.previousCount])
        );
        const nowIso = new Date().toISOString();
        let dirtyIds = state.pendingSync.dirtyCounterIds;
        for (const item of snapshot.counters) {
          dirtyIds = addUniqueId(dirtyIds, item.clientId);
        }

        set({
          counters: state.counters.map((counter) => {
            const prev = restoreMap.get(counter.clientId);
            if (typeof prev === 'number') {
              return { ...counter, currentCount: prev, updatedAt: nowIso };
            }
            return counter;
          }),
          lastResetSnapshot: null,
          ringSyncPending: true,
          pendingSync: {
            ...state.pendingSync,
            dirtyCounterIds: dirtyIds,
          },
        });
        return true;
      },

      clearResetUndo: () => {
        set({ lastResetSnapshot: null });
      },

      setGroupMode: (enabled) => {
        set({ groupModeEnabled: enabled });
      },

      setGroupSize: (size) => {
        set({ groupSize: Math.max(2, Math.min(999, Math.round(size))) });
      },

      setListSortMode: (mode) => {
        const state = get();
        const nowIso = new Date().toISOString();
        const sortedCounters = sortCountersSnapshot(
          state.counters,
          mode,
          state.dailyLogs
        );
        const nextActiveQueue = selectActiveQueue(
          sortedCounters,
          mode,
          state.dailyLogs
        );
        const resolved = resolveCurrentCounter(
          nextActiveQueue,
          state.currentCounterId
        );

        set({
          counters: sortedCounters,
          queueVersion: state.queueVersion + 1,
          preferences: {
            ...state.preferences,
            listSortMode: mode,
            updatedAt: nowIso,
          },
          currentCounterId: resolved?.clientId ?? state.currentCounterId,
          ringSyncPending: true,
          pendingSync: {
            ...state.pendingSync,
            preferencesDirty: true,
          },
        });
      },

      reorderActiveCounters: (orderedActiveClientIds) => {
        const state = get();
        const nowIso = new Date().toISOString();
        const orderMap = new Map<string, number>(
          orderedActiveClientIds.map((id, index) => [id, index])
        );

        let nextDisabledOrder = orderedActiveClientIds.length;
        let dirtyIds = state.pendingSync.dirtyCounterIds;

        const updatedCounters = state.counters.map((counter) => {
          const assignedOrder = orderMap.get(counter.clientId);
          if (typeof assignedOrder === 'number') {
            dirtyIds = addUniqueId(dirtyIds, counter.clientId);
            return {
              ...counter,
              customOrder: assignedOrder,
              updatedAt: nowIso,
            };
          }
          const fallbackOrder = nextDisabledOrder++;
          return {
            ...counter,
            customOrder: fallbackOrder,
          };
        });

        const sortedCounters = sortCountersSnapshot(
          updatedCounters,
          'custom',
          state.dailyLogs
        );

        set({
          counters: sortedCounters,
          queueVersion: state.queueVersion + 1,
          preferences: {
            ...state.preferences,
            listSortMode: 'custom',
            updatedAt: nowIso,
          },
          ringSyncPending: true,
          pendingSync: {
            ...state.pendingSync,
            preferencesDirty: true,
            dirtyCounterIds: dirtyIds,
          },
        });
      },

      // Enforces rule: at least 1 counter must remain Active.
      toggleCounterActive: (clientId) => {
        const state = get();
        const target = state.counters.find((c) => c.clientId === clientId);
        if (!target) {
          return false;
        }

        const activeCount = state.counters.filter((c) => c.isActive).length;
        if (target.isActive && activeCount <= 1) {
          return false;
        }

        const nowIso = new Date().toISOString();
        const updatedCounters = state.counters.map((item) =>
          item.clientId === clientId
            ? { ...item, isActive: !item.isActive, updatedAt: nowIso }
            : item
        );

        const sortedCounters = sortCountersSnapshot(
          updatedCounters,
          state.preferences.listSortMode,
          state.dailyLogs
        );
        const nextActiveQueue = selectActiveQueue(
          sortedCounters,
          state.preferences.listSortMode,
          state.dailyLogs
        );
        const resolved = resolveCurrentCounter(
          nextActiveQueue,
          state.currentCounterId
        );

        set({
          counters: sortedCounters,
          queueVersion: state.queueVersion + 1,
          currentCounterId: resolved?.clientId ?? null,
          ringSyncPending: true,
          pendingSync: {
            ...state.pendingSync,
            dirtyCounterIds: addUniqueId(
              state.pendingSync.dirtyCounterIds,
              clientId
            ),
          },
        });
        return true;
      },

      addCounter: (input) => {
        const state = get();
        const nowIso = new Date().toISOString();
        const maxOrder = state.counters.reduce(
          (max, item) => Math.max(max, item.customOrder),
          -1
        );

        const newCounter: DhikrCounter = {
          clientId: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          title: input.title.trim(),
          arabicText: (input.arabicText ?? '').trim(),
          lapLimit: Math.max(1, Math.round(input.lapLimit)),
          currentCount: 0,
          isActive: input.isActive ?? true,
          customOrder: maxOrder + 1,
          isDailyRoutine: input.isDailyRoutine ?? false,
          isDefault: false,
          updatedAt: nowIso,
        };

        const sortedCounters = sortCountersSnapshot(
          [...state.counters, newCounter],
          state.preferences.listSortMode,
          state.dailyLogs
        );

        set({
          counters: sortedCounters,
          queueVersion: state.queueVersion + 1,
          ringSyncPending: true,
          pendingSync: {
            ...state.pendingSync,
            dirtyCounterIds: addUniqueId(
              state.pendingSync.dirtyCounterIds,
              newCounter.clientId
            ),
          },
        });
        return newCounter;
      },

      updateCounter: (clientId, patch) => {
        const state = get();
        const target = state.counters.find((c) => c.clientId === clientId);
        if (!target) {
          return;
        }

        // Prevent disabling the last remaining active counter via patch
        const activeCount = state.counters.filter((c) => c.isActive).length;
        const safeIsActive =
          patch.isActive === false && target.isActive && activeCount <= 1
            ? true
            : patch.isActive ?? target.isActive;

        const nowIso = new Date().toISOString();
        const updatedCounters = state.counters.map((item) =>
          item.clientId === clientId
            ? {
                ...item,
                title:
                  patch.title !== undefined ? patch.title.trim() : item.title,
                arabicText:
                  patch.arabicText !== undefined
                    ? patch.arabicText.trim()
                    : item.arabicText,
                lapLimit:
                  patch.lapLimit !== undefined
                    ? Math.max(1, Math.round(patch.lapLimit))
                    : item.lapLimit,
                isActive: safeIsActive,
                isDailyRoutine:
                  patch.isDailyRoutine !== undefined
                    ? patch.isDailyRoutine
                    : item.isDailyRoutine,
                updatedAt: nowIso,
              }
            : item
        );

        const sortedCounters = sortCountersSnapshot(
          updatedCounters,
          state.preferences.listSortMode,
          state.dailyLogs
        );
        const nextActiveQueue = selectActiveQueue(
          sortedCounters,
          state.preferences.listSortMode,
          state.dailyLogs
        );
        const resolved = resolveCurrentCounter(
          nextActiveQueue,
          state.currentCounterId
        );

        set({
          counters: sortedCounters,
          queueVersion: state.queueVersion + 1,
          currentCounterId: resolved?.clientId ?? null,
          ringSyncPending: true,
          pendingSync: {
            ...state.pendingSync,
            dirtyCounterIds: addUniqueId(
              state.pendingSync.dirtyCounterIds,
              clientId
            ),
          },
        });
      },

      deleteCounter: (clientId) => {
        const state = get();
        const target = state.counters.find((c) => c.clientId === clientId);
        if (!target || target.isDefault) {
          return false;
        }
        const activeCount = state.counters.filter((c) => c.isActive).length;
        if (target.isActive && activeCount <= 1) {
          return false;
        }

        const sortedCounters = sortCountersSnapshot(
          state.counters.filter((c) => c.clientId !== clientId),
          state.preferences.listSortMode,
          state.dailyLogs
        );
        const nextActiveQueue = selectActiveQueue(
          sortedCounters,
          state.preferences.listSortMode,
          state.dailyLogs
        );
        const resolved = resolveCurrentCounter(
          nextActiveQueue,
          state.currentCounterId
        );

        set({
          counters: sortedCounters,
          queueVersion: state.queueVersion + 1,
          currentCounterId: resolved?.clientId ?? null,
          ringSyncPending: true,
        });
        return true;
      },

      updatePreferences: (patch) => {
        const state = get();
        const nowIso = new Date().toISOString();
        const nextPreferences: UserPreferences = {
          ...state.preferences,
          ...patch,
          audioHaptics: {
            ...state.preferences.audioHaptics,
            ...(patch.audioHaptics ?? {}),
          },
          updatedAt: nowIso,
        };

        const sortModeChanged =
          patch.listSortMode !== undefined &&
          patch.listSortMode !== state.preferences.listSortMode;

        const nextCounters = sortModeChanged
          ? sortCountersSnapshot(
              state.counters,
              nextPreferences.listSortMode,
              state.dailyLogs
            )
          : state.counters;

        set({
          counters: nextCounters,
          queueVersion: sortModeChanged
            ? state.queueVersion + 1
            : state.queueVersion,
          preferences: nextPreferences,
          ringSyncPending: state.ringSyncPending || sortModeChanged,
          pendingSync: {
            ...state.pendingSync,
            preferencesDirty: true,
          },
        });
      },

      setProDemoEnabled: (enabled) => {
        set({ proDemoEnabled: enabled });
      },

      setHardwareConnection: (device, connected) => {
        if (device === 'ring') {
          set({ ringConnected: connected });
        } else {
          set({ bioConnected: connected });
        }
      },

      markRingSyncPending: () => {
        set({ ringSyncPending: true });
      },

      clearRingSyncPending: () => {
        set({ ringSyncPending: false });
      },

      applyRingOfflineSync: ({ activeClientId, deltas }) => {
        const state = get();
        const nowIso = new Date().toISOString();
        const todayKey = getLocalDateKey();

        let nextCounters = state.counters.slice();
        let nextLogs = state.dailyLogs;
        let nextDeltas = state.pendingSync.dailyLogDeltas;
        let dirtyCounterIds = state.pendingSync.dirtyCounterIds;

        for (const item of deltas) {
          if (item.countDelta <= 0) continue;
          const idx = nextCounters.findIndex(
            (c) => c.clientId === item.clientId
          );
          if (idx < 0) continue;

          const existing = nextCounters[idx];
          const prevRounds = Math.floor(
            existing.currentCount / existing.lapLimit
          );
          const nextCount = existing.currentCount + item.countDelta;
          const nextRounds = Math.floor(nextCount / existing.lapLimit);
          const roundsDelta = Math.max(0, nextRounds - prevRounds);

          nextCounters[idx] = {
            ...existing,
            currentCount: nextCount,
            updatedAt: nowIso,
          };
          dirtyCounterIds = addUniqueId(dirtyCounterIds, existing.clientId);

          const merged = upsertDailyLogAndDelta(
            nextLogs,
            nextDeltas,
            existing.clientId,
            todayKey,
            item.countDelta,
            roundsDelta,
            0,
            nowIso
          );
          nextLogs = merged.dailyLogs;
          nextDeltas = merged.dailyLogDeltas;
        }

        const activeQueue = selectActiveQueue(
          nextCounters,
          state.preferences.listSortMode,
          nextLogs
        );
        const resolved = resolveCurrentCounter(
          activeQueue,
          activeClientId ?? state.currentCounterId
        );

        set({
          counters: nextCounters,
          dailyLogs: nextLogs,
          currentCounterId: resolved?.clientId ?? state.currentCounterId,
          pendingSync: {
            ...state.pendingSync,
            dirtyCounterIds,
            dailyLogDeltas: nextDeltas,
          },
        });
      },

      setAuthSession: (token, user, subscription) => {
        set((state) => ({
          authToken: token,
          authUser: user,
          subscription: subscription ?? state.subscription,
        }));
      },

      clearPendingSyncAfterPush: (serverTime) => {
        set({
          lastSyncedAt: serverTime,
          pendingSync: {
            preferencesDirty: false,
            dirtyCounterIds: [],
            dailyLogDeltas: [],
            dirtyBioSignatureKeys: [],
          },
        });
      },

      mergePulledCloudState: (data) => {
        const state = get();
        const counterMap = new Map<string, DhikrCounter>(
          state.counters.map((c) => [c.clientId, c])
        );

        for (const incoming of data.counters) {
          const maybeDeleted = (incoming as DhikrCounter & { isDeleted?: boolean }).isDeleted;
          if (maybeDeleted) {
            counterMap.delete(incoming.clientId);
            continue;
          }
          const existing = counterMap.get(incoming.clientId);
          if (
            !existing ||
            new Date(incoming.updatedAt) >= new Date(existing.updatedAt)
          ) {
            counterMap.set(incoming.clientId, incoming);
          }
        }

        const logMap = new Map<string, DailyLog>(
          state.dailyLogs.map((l) => [`${l.dhikrClientId}::${l.dateKey}`, l])
        );
        for (const incoming of data.dailyLogs) {
          const key = `${incoming.dhikrClientId}::${incoming.dateKey}`;
          const existing = logMap.get(key);
          if (!existing) {
            logMap.set(key, incoming);
          } else {
            // Never decrement permanent DailyLog history
            logMap.set(key, {
              ...incoming,
              count: Math.max(existing.count, incoming.count),
              rounds: Math.max(existing.rounds, incoming.rounds),
              durationSec: Math.max(existing.durationSec, incoming.durationSec),
              updatedAt:
                new Date(incoming.updatedAt) > new Date(existing.updatedAt)
                  ? incoming.updatedAt
                  : existing.updatedAt,
            });
          }
        }

        const mergedLogs = Array.from(logMap.values());
        const mergedPreferences =
          data.preferences &&
          new Date(data.preferences.updatedAt) >=
            new Date(state.preferences.updatedAt)
            ? data.preferences
            : state.preferences;

        const mergedCounters = sortCountersSnapshot(
          Array.from(counterMap.values()),
          mergedPreferences.listSortMode,
          mergedLogs
        );

        const activeQueue = selectActiveQueue(
          mergedCounters,
          mergedPreferences.listSortMode,
          mergedLogs
        );
        const resolved = resolveCurrentCounter(
          activeQueue,
          state.currentCounterId
        );

        set({
          counters: mergedCounters,
          queueVersion: state.queueVersion + 1,
          dailyLogs: mergedLogs,
          preferences: mergedPreferences,
          subscription: data.subscription ?? state.subscription,
          bioSignatures:
            data.bioSignatures.length > 0
              ? data.bioSignatures
              : state.bioSignatures,
          devices: data.devices.length > 0 ? data.devices : state.devices,
          currentCounterId: resolved?.clientId ?? state.currentCounterId,
          lastSyncedAt: data.serverTime,
          ringSyncPending: true,
        });
      },
    }),
    {
      name: 'noor-tasbih-store',
      storage: createJSONStorage(() => offlineStorage),
      partialize: (state) => ({
        counters: state.counters,
        dailyLogs: state.dailyLogs,
        preferences: state.preferences,
        subscription: state.subscription,
        bioSignatures: state.bioSignatures,
        devices: state.devices,
        currentCounterId: state.currentCounterId,
        groupModeEnabled: state.groupModeEnabled,
        groupSize: state.groupSize,
        proDemoEnabled: state.proDemoEnabled,
        ringSyncPending: state.ringSyncPending,
        pendingSync: state.pendingSync,
        lastSyncedAt: state.lastSyncedAt,
        authToken: state.authToken,
        authUser: state.authUser,
      }),
    }
  )
);
