import { getLocalDateKey, useTasbihStore } from '../store/useTasbihStore';
import { BackupSnapshot } from './apiClient';
import { DailyLog, DhikrCounter } from '../types/models';

const DRIVE_BACKUP_FILENAME = 'noor-tasbih-backup.json';

export function buildLocalBackupSnapshot(): BackupSnapshot {
  const state = useTasbihStore.getState();
  return {
    app: 'Noor Tasbih',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    preferences: state.preferences,
    counters: state.counters,
    dailyLogs: state.dailyLogs,
    bioSignatures: state.bioSignatures,
    devices: state.devices,
  };
}

export function parseBackupSnapshotJson(rawJson: string): BackupSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Selected file is not valid JSON.');
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Backup file format is invalid.');
  }

  const candidate = parsed as Partial<BackupSnapshot>;
  if (!Array.isArray(candidate.counters) || candidate.counters.length === 0) {
    throw new Error('Backup file does not contain any counters.');
  }

  const normalizedCounters: DhikrCounter[] = candidate.counters.map(
    (c, index) => ({
      clientId: String(c.clientId || `restored_${index}`),
      title: String(c.title || 'Dhikr'),
      arabicText: typeof c.arabicText === 'string' ? c.arabicText : '',
      lapLimit: Math.max(1, Number(c.lapLimit) || 33),
      currentCount: Math.max(0, Number(c.currentCount) || 0),
      isActive: typeof c.isActive === 'boolean' ? c.isActive : true,
      customOrder:
        typeof c.customOrder === 'number' ? c.customOrder : index,
      defaultOrder:
        typeof c.defaultOrder === 'number' ? c.defaultOrder : undefined,
      isDailyRoutine: Boolean(c.isDailyRoutine),
      isDefault: Boolean(c.isDefault),
      updatedAt:
        typeof c.updatedAt === 'string'
          ? c.updatedAt
          : new Date().toISOString(),
    })
  );

  // Enforce at least 1 active counter invariant
  if (!normalizedCounters.some((c) => c.isActive)) {
    normalizedCounters[0].isActive = true;
  }

  const normalizedLogs: DailyLog[] = Array.isArray(candidate.dailyLogs)
    ? candidate.dailyLogs
        .filter(
          (l) =>
            l &&
            typeof l.dhikrClientId === 'string' &&
            typeof l.dateKey === 'string' &&
            /^\d{4}-\d{2}-\d{2}$/.test(l.dateKey)
        )
        .map((l) => ({
          dhikrClientId: l.dhikrClientId,
          dateKey: l.dateKey,
          count: Math.max(0, Number(l.count) || 0),
          rounds: Math.max(0, Number(l.rounds) || 0),
          durationSec: Math.max(0, Number(l.durationSec) || 0),
          updatedAt:
            typeof l.updatedAt === 'string'
              ? l.updatedAt
              : new Date().toISOString(),
        }))
    : [];

  return {
    app: 'Noor Tasbih',
    schemaVersion: Number(candidate.schemaVersion) || 1,
    exportedAt:
      typeof candidate.exportedAt === 'string'
        ? candidate.exportedAt
        : new Date().toISOString(),
    preferences:
      candidate.preferences ?? useTasbihStore.getState().preferences,
    counters: normalizedCounters,
    dailyLogs: normalizedLogs,
    bioSignatures: Array.isArray(candidate.bioSignatures)
      ? candidate.bioSignatures
      : [],
    devices: Array.isArray(candidate.devices) ? candidate.devices : [],
  };
}

/**
 * Restores a validated backup snapshot into the offline Zustand store.
 * DailyLog is merged non-destructively so permanent history is never erased.
 */
export function restoreBackupSnapshotIntoStore(
  snapshot: BackupSnapshot
): { countersRestored: number; logsMerged: number } {
  const store = useTasbihStore.getState();
  store.mergePulledCloudState({
    serverTime: store.lastSyncedAt ?? new Date().toISOString(),
    preferences: {
      ...store.preferences,
      ...snapshot.preferences,
      audioHaptics: {
        ...store.preferences.audioHaptics,
        ...(snapshot.preferences?.audioHaptics ?? {}),
      },
      updatedAt: new Date().toISOString(),
    },
    counters: snapshot.counters.map((c) => ({
      ...c,
      updatedAt: new Date().toISOString(),
    })),
    dailyLogs: snapshot.dailyLogs,
    bioSignatures: snapshot.bioSignatures ?? [],
    devices: snapshot.devices ?? [],
  });

  return {
    countersRestored: snapshot.counters.length,
    logsMerged: snapshot.dailyLogs.length,
  };
}

export async function exportBackupToLocalFile(): Promise<{
  fileUri: string;
  shared: boolean;
}> {
  // Dynamically require Expo file/sharing packages so Node unit tests remain lightweight
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const FileSystem = require('expo-file-system') as typeof import('expo-file-system');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const Sharing = require('expo-sharing') as typeof import('expo-sharing');

  const snapshot = buildLocalBackupSnapshot();
  const dateKey = getLocalDateKey();
  const baseDir = FileSystem.documentDirectory ?? FileSystem.cacheDirectory ?? '';
  const fileUri = `${baseDir}noor-tasbih-backup-${dateKey}.json`;

  await FileSystem.writeAsStringAsync(
    fileUri,
    JSON.stringify(snapshot, null, 2),
    { encoding: FileSystem.EncodingType.UTF8 }
  );

  let shared = false;
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri, {
      mimeType: 'application/json',
      dialogTitle: 'Save Noor Tasbih Backup',
    });
    shared = true;
  }

  return { fileUri, shared };
}

export async function importBackupFromLocalFile(): Promise<{
  cancelled: boolean;
  countersRestored?: number;
  logsMerged?: number;
}> {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const DocumentPicker = require('expo-document-picker') as typeof import('expo-document-picker');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const FileSystem = require('expo-file-system') as typeof import('expo-file-system');

  const picked = await DocumentPicker.getDocumentAsync({
    type: 'application/json',
    copyToCacheDirectory: true,
  });

  if (picked.canceled || !picked.assets || picked.assets.length === 0) {
    return { cancelled: true };
  }

  const rawJson = await FileSystem.readAsStringAsync(picked.assets[0].uri, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  const snapshot = parseBackupSnapshotJson(rawJson);
  const summary = restoreBackupSnapshotIntoStore(snapshot);
  return { cancelled: false, ...summary };
}

/**
 * Exports full JSON snapshot to the user's Google Drive using Google Drive REST API v3.
 */
export async function exportBackupToGoogleDrive(
  accessToken: string
): Promise<{ fileId: string }> {
  const token = accessToken.trim();
  if (!token) {
    throw new Error('Connect a Google Drive access token first.');
  }

  const snapshot = buildLocalBackupSnapshot();
  const metadata = {
    name: DRIVE_BACKUP_FILENAME,
    mimeType: 'application/json',
  };

  const boundary = 'noor_tasbih_drive_boundary';
  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json',
    '',
    JSON.stringify(snapshot, null, 2),
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (!res.ok) {
    throw new Error(`Google Drive upload failed (${res.status}).`);
  }

  const json = (await res.json()) as { id?: string };
  return { fileId: json.id ?? 'uploaded' };
}

/**
 * Restores the most recent noor-tasbih-backup.json snapshot from the user's Google Drive.
 */
export async function restoreBackupFromGoogleDrive(
  accessToken: string
): Promise<{ countersRestored: number; logsMerged: number }> {
  const token = accessToken.trim();
  if (!token) {
    throw new Error('Connect a Google Drive access token first.');
  }

  const query = encodeURIComponent(
    `name='${DRIVE_BACKUP_FILENAME}' and trashed=false`
  );
  const listRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=modifiedTime desc&pageSize=1&fields=files(id,name,modifiedTime)`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  if (!listRes.ok) {
    throw new Error(`Google Drive lookup failed (${listRes.status}).`);
  }

  const listJson = (await listRes.json()) as {
    files?: Array<{ id: string; name: string }>;
  };
  const latestFile = listJson.files?.[0];
  if (!latestFile) {
    throw new Error('No Noor Tasbih backup found in Google Drive.');
  }

  const fileRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${latestFile.id}?alt=media`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!fileRes.ok) {
    throw new Error(`Failed to download backup from Google Drive (${fileRes.status}).`);
  }

  const rawJson = await fileRes.text();
  const snapshot = parseBackupSnapshotJson(rawJson);
  return restoreBackupSnapshotIntoStore(snapshot);
}
