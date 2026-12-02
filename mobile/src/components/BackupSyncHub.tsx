import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  exportBackupToGoogleDrive,
  exportBackupToLocalFile,
  importBackupFromLocalFile,
  restoreBackupFromGoogleDrive,
} from '../services/backupService';
import { syncWithCloudNow } from '../services/syncService';
import { useTasbihStore } from '../store/useTasbihStore';
import { AppTheme } from '../theme/themes';

export interface BackupSyncHubProps {
  theme: AppTheme;
}

export function BackupSyncHub({
  theme,
}: BackupSyncHubProps): React.JSX.Element {
  const authUser = useTasbihStore((s) => s.authUser);
  const lastSyncedAt = useTasbihStore((s) => s.lastSyncedAt);
  const pendingSync = useTasbihStore((s) => s.pendingSync);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [driveTokenInput, setDriveTokenInput] = useState('');
  const [showDriveInput, setShowDriveInput] = useState(false);

  const pendingItemsCount =
    pendingSync.dirtyCounterIds.length +
    pendingSync.dailyLogDeltas.length +
    (pendingSync.preferencesDirty ? 1 : 0);

  const formattedLastSync = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleString()
    : 'Not synced yet';

  const handleCloudSync = async () => {
    setBusyAction('cloud');
    setStatusMessage(null);
    try {
      const result = await syncWithCloudNow();
      if (!result.synced) {
        setStatusMessage(
          'Offline guest mode active — sign in to enable cloud sync.'
        );
      } else {
        setStatusMessage('Cloud sync complete.');
      }
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Cloud sync failed.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleLocalExport = async () => {
    setBusyAction('local_export');
    setStatusMessage(null);
    try {
      await exportBackupToLocalFile();
      setStatusMessage('Backup exported as .json file.');
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Local export failed.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleLocalImport = async () => {
    setBusyAction('local_import');
    setStatusMessage(null);
    try {
      const res = await importBackupFromLocalFile();
      if (!res.cancelled) {
        setStatusMessage(
          `Restored ${res.countersRestored ?? 0} counters and merged ${res.logsMerged ?? 0} daily logs.`
        );
      }
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Local import failed.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDriveExport = async () => {
    if (!driveTokenInput.trim()) {
      setShowDriveInput(true);
      setStatusMessage('Enter your Google Drive access token to export.');
      return;
    }
    setBusyAction('drive_export');
    setStatusMessage(null);
    try {
      await exportBackupToGoogleDrive(driveTokenInput);
      setStatusMessage('Backup uploaded to Google Drive.');
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Google Drive export failed.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDriveRestore = async () => {
    if (!driveTokenInput.trim()) {
      setShowDriveInput(true);
      setStatusMessage('Enter your Google Drive access token to restore.');
      return;
    }
    setBusyAction('drive_restore');
    setStatusMessage(null);
    try {
      const res = await restoreBackupFromGoogleDrive(driveTokenInput);
      setStatusMessage(
        `Restored ${res.countersRestored} counters and merged ${res.logsMerged} daily logs from Google Drive.`
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Google Drive restore failed.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <View style={styles.container}>
      {statusMessage && (
        <View
          style={[
            styles.statusBanner,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.accent,
            },
          ]}
        >
          <Text style={[styles.statusText, { color: theme.accent }]}>
            {statusMessage}
          </Text>
        </View>
      )}

      {/* 1. Cloud Sync */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.cardHeader}>
          <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
            ☁ Cloud Sync
          </Text>
          <Text style={[styles.badgeText, { color: theme.accent }]}>
            {authUser ? authUser.email : 'Guest Offline'}
          </Text>
        </View>

        <Text style={[styles.metaLine, { color: theme.textSecondary }]}>
          Last synced: {formattedLastSync}
        </Text>
        <Text style={[styles.metaLine, { color: theme.textSecondary }]}>
          Pending offline updates: {pendingItemsCount}
        </Text>

        <Pressable
          disabled={busyAction !== null}
          onPress={handleCloudSync}
          style={[
            styles.primaryBtn,
            { backgroundColor: theme.accent, borderColor: theme.accent },
          ]}
        >
          <Text style={[styles.primaryBtnText, { color: theme.accentContrast }]}>
            {busyAction === 'cloud' ? 'Syncing...' : 'Sync Now'}
          </Text>
        </Pressable>
      </View>

      {/* 2. Google Drive Export / Restore */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
          Google Drive Backup
        </Text>
        <Text style={[styles.cardDesc, { color: theme.textSecondary }]}>
          Export or restore your complete Counter List, queue order, settings,
          and daily history to Google Drive.
        </Text>

        {showDriveInput && (
          <TextInput
            value={driveTokenInput}
            onChangeText={setDriveTokenInput}
            placeholder="Paste Google OAuth access token"
            placeholderTextColor={theme.textSecondary}
            autoCapitalize="none"
            secureTextEntry
            style={[
              styles.input,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
                color: theme.textPrimary,
              },
            ]}
          />
        )}

        <View style={styles.btnRow}>
          <Pressable
            disabled={busyAction !== null}
            onPress={handleDriveExport}
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
              },
            ]}
          >
            <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>
              {busyAction === 'drive_export' ? 'Uploading...' : 'Export to Drive'}
            </Text>
          </Pressable>

          <Pressable
            disabled={busyAction !== null}
            onPress={handleDriveRestore}
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
              },
            ]}
          >
            <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>
              {busyAction === 'drive_restore'
                ? 'Restoring...'
                : 'Restore from Drive'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* 3. Local Mobile .json Export / Import */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
          Local Phone Backup (.json)
        </Text>
        <Text style={[styles.cardDesc, { color: theme.textSecondary }]}>
          Save a backup file directly to your phone storage and restore it
          offline anytime.
        </Text>

        <View style={styles.btnRow}>
          <Pressable
            disabled={busyAction !== null}
            onPress={handleLocalExport}
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
              },
            ]}
          >
            <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>
              {busyAction === 'local_export'
                ? 'Exporting...'
                : 'Export .json'}
            </Text>
          </Pressable>

          <Pressable
            disabled={busyAction !== null}
            onPress={handleLocalImport}
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
              },
            ]}
          >
            <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>
              {busyAction === 'local_import'
                ? 'Importing...'
                : 'Import .json'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  statusBanner: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
  metaLine: {
    fontSize: 12,
  },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  primaryBtn: {
    marginTop: 4,
    paddingVertical: 11,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
