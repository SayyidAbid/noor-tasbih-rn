import { useTasbihStore } from '../store/useTasbihStore';
import { apiClient, SyncPushRequest } from './apiClient';

export interface SyncRunResult {
  synced: boolean;
  reason?: string;
  serverTime?: string;
}

/**
 * Offline-first background sync orchestrator.
 * Pushes dirty counters, preferences, and additive DailyLog deltas to MongoDB,
 * then pulls any remote changes since lastSyncedAt.
 */
export async function syncWithCloudNow(): Promise<SyncRunResult> {
  const state = useTasbihStore.getState();

  if (!state.authToken) {
    return { synced: false, reason: 'Guest offline mode' };
  }

  apiClient.setAuthToken(state.authToken);

  const dirtyCounterSet = new Set(state.pendingSync.dirtyCounterIds);
  const dirtyCounters = state.counters.filter((c) =>
    dirtyCounterSet.has(c.clientId)
  );

  const hasOutgoingChanges =
    state.pendingSync.preferencesDirty ||
    dirtyCounters.length > 0 ||
    state.pendingSync.dailyLogDeltas.length > 0 ||
    state.pendingSync.dirtyBioSignatureKeys.length > 0;

  let serverTime = state.lastSyncedAt ?? new Date().toISOString();

  if (hasOutgoingChanges) {
    const pushPayload: SyncPushRequest = {
      preferences: state.pendingSync.preferencesDirty
        ? state.preferences
        : undefined,
      counters: dirtyCounters,
      dailyLogDeltas: state.pendingSync.dailyLogDeltas,
      bioSignatures:
        state.pendingSync.dirtyBioSignatureKeys.length > 0
          ? state.bioSignatures
          : [],
    };

    const pushResponse = await apiClient.pushSync(pushPayload);
    serverTime = pushResponse.serverTime;
    useTasbihStore.getState().clearPendingSyncAfterPush(serverTime);
  }

  const pullResponse = await apiClient.pullSync(state.lastSyncedAt);
  useTasbihStore.getState().mergePulledCloudState({
    serverTime: pullResponse.serverTime,
    preferences: pullResponse.preferences,
    subscription: pullResponse.subscription,
    counters: pullResponse.counters,
    dailyLogs: pullResponse.dailyLogs,
    bioSignatures: pullResponse.bioSignatures,
    devices: pullResponse.devices,
  });

  return {
    synced: true,
    serverTime: pullResponse.serverTime,
  };
}
