import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  NOOR_RING_BLE_NAME,
  NOOR_RING_SYNC_RX_UUID,
  NOOR_RING_SYNC_SERVICE_UUID,
  NOOR_RING_SYNC_TX_UUID,
  ringBleSync,
  RingLiveButtonEvent,
  RingSyncStatusSnapshot,
} from '../services/ringBleSync';
import {
  buildRingSyncQueuePayload,
  selectActiveQueue,
} from '../store/queueSelector';
import { useTasbihStore } from '../store/useTasbihStore';
import { AppTheme } from '../theme/themes';

export interface SmartRingScreenProps {
  theme: AppTheme;
}

export function SmartRingScreen({
  theme,
}: SmartRingScreenProps): React.JSX.Element {
  const counters = useTasbihStore((s) => s.counters);
  const dailyLogs = useTasbihStore((s) => s.dailyLogs);
  const preferences = useTasbihStore((s) => s.preferences);
  const currentCounterId = useTasbihStore((s) => s.currentCounterId);
  const ringConnected = useTasbihStore((s) => s.ringConnected);
  const ringSyncPending = useTasbihStore((s) => s.ringSyncPending);

  const [bleStatus, setBleStatus] = useState<RingSyncStatusSnapshot>(() =>
    ringBleSync.getStatus()
  );
  const [recentEvents, setRecentEvents] = useState<RingLiveButtonEvent[]>(() =>
    ringBleSync.getRecentLiveButtonEvents()
  );

  // All hardware drawers / testers / wiring diagrams / firmware viewers start COLLAPSED by default
  const [testerDrawerOpen, setTesterDrawerOpen] = useState(false);
  const [wiringDrawerOpen, setWiringDrawerOpen] = useState(false);
  const [firmwareDrawerOpen, setFirmwareDrawerOpen] = useState(false);

  const activeQueue = useMemo(
    () => selectActiveQueue(counters, preferences.listSortMode, dailyLogs),
    [counters, preferences.listSortMode, dailyLogs]
  );

  const queuePayload = useMemo(
    () => buildRingSyncQueuePayload(activeQueue, currentCounterId, 100),
    [activeQueue, currentCounterId]
  );

  useEffect(() => {
    const unsubBle = ringBleSync.subscribeStatus((next) => setBleStatus(next));
    const unsubBtn = ringBleSync.subscribeLiveButtonEvents(() => {
      setRecentEvents(ringBleSync.getRecentLiveButtonEvents());
    });
    return () => {
      unsubBle();
      unsubBtn();
    };
  }, []);

  const isConnected = ringConnected || bleStatus.connected;

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Header & Primary Connection Card */}
      <View style={styles.headerRow}>
        <Text
          style={[
            styles.screenTitle,
            { color: theme.textPrimary, opacity: theme.stealthDimOpacity },
          ]}
        >
          💍 Smart Ring
        </Text>
        <Text style={[styles.statusBadge, { color: theme.accent }]}>
          {isConnected ? '● Connected' : '○ Disconnected'}
        </Text>
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
          {NOOR_RING_BLE_NAME}
        </Text>
        <Text style={[styles.cardDesc, { color: theme.textSecondary }]}>
          Pure custom Bluetooth GATT connection — clicks stay 100% inside Noor
          Tasbih without interfering with your phone keyboard, with automatic
          two-way queue sync ({queuePayload.items.length} active counters).
        </Text>

        <View style={styles.btnRow}>
          <Pressable
            disabled={bleStatus.scanning}
            onPress={() => {
              if (isConnected) {
                void ringBleSync.disconnect();
              } else {
                void ringBleSync.scanAndConnect();
              }
            }}
            style={[
              styles.primaryBtn,
              { backgroundColor: theme.accent, borderColor: theme.accent },
            ]}
          >
            <Text
              style={[styles.primaryBtnText, { color: theme.accentContrast }]}
            >
              {bleStatus.scanning
                ? 'Scanning...'
                : isConnected
                  ? 'Disconnect'
                  : 'Connect to Noor Ring'}
            </Text>
          </Pressable>

          <Pressable
            disabled={!isConnected || bleStatus.syncing}
            onPress={() => void ringBleSync.pushActiveQueueToRing()}
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
                opacity: isConnected ? 1 : 0.45,
              },
            ]}
          >
            <Text
              style={[styles.secondaryBtnText, { color: theme.textPrimary }]}
            >
              {bleStatus.syncing ? 'Syncing...' : 'Sync Queue'}
            </Text>
          </Pressable>
        </View>

        {/* Clear Connection & Error Status directly under Connect button */}
        {(bleStatus.statusMessage || bleStatus.lastError) && (
          <View
            style={[
              styles.statusBox,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: bleStatus.lastError ? theme.accent : theme.border,
              },
            ]}
          >
            {bleStatus.statusMessage && (
              <Text
                style={[styles.statusLineText, { color: theme.textPrimary }]}
              >
                {bleStatus.statusMessage}
              </Text>
            )}
            {bleStatus.lastError && (
              <Text style={[styles.errorLineText, { color: theme.accent }]}>
                {bleStatus.lastError}
              </Text>
            )}
          </View>
        )}
      </View>

      {/* Accordion 1 (Collapsed by default): Ring Button Tester & Queue Sync Status */}
      <View
        style={[
          styles.accordionCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Pressable
          onPress={() => setTesterDrawerOpen((prev) => !prev)}
          style={styles.accordionHeader}
        >
          <Text style={[styles.accordionTitle, { color: theme.textPrimary }]}>
            {testerDrawerOpen ? '▾' : '▸'} Ring Button Tester & Queue Sync
            Status
          </Text>
        </Pressable>

        {testerDrawerOpen && (
          <View
            style={[styles.accordionBody, { borderTopColor: theme.border }]}
          >
            <View style={styles.metaGrid}>
              <Text style={[styles.metaLine, { color: theme.textSecondary }]}>
                Queue sync state:{' '}
                <Text style={{ color: theme.accent, fontWeight: '700' }}>
                  {ringSyncPending ? 'Pending push to Ring' : 'Up to date'}
                </Text>
              </Text>
              <Text style={[styles.metaLine, { color: theme.textSecondary }]}>
                Active index on Ring: #{queuePayload.activeIndex + 1} of{' '}
                {queuePayload.items.length}
              </Text>
              <Text style={[styles.metaLine, { color: theme.textSecondary }]}>
                Last synced:{' '}
                {bleStatus.lastQueueSyncedAt
                  ? new Date(bleStatus.lastQueueSyncedAt).toLocaleTimeString()
                  : 'Not synced in this session'}
              </Text>
            </View>

            <Text style={[styles.subHeading, { color: theme.textSecondary }]}>
              Test Live GATT Button Actions
            </Text>
            <View style={styles.testerButtons}>
              <Pressable
                onPress={() =>
                  ringBleSync.simulateLiveButtonClick('increment')
                }
                style={[
                  styles.testChip,
                  {
                    backgroundColor: theme.surfaceElevated,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Text
                  style={[styles.testChipText, { color: theme.textPrimary }]}
                >
                  D9 Click (+1)
                </Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  ringBleSync.simulateLiveButtonClick('next_dhikr')
                }
                style={[
                  styles.testChip,
                  {
                    backgroundColor: theme.surfaceElevated,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Text
                  style={[styles.testChipText, { color: theme.textPrimary }]}
                >
                  D8 (Next)
                </Text>
              </Pressable>

              <Pressable
                onPress={() => ringBleSync.simulateLiveButtonClick('reset')}
                style={[
                  styles.testChip,
                  {
                    backgroundColor: theme.surfaceElevated,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Text
                  style={[styles.testChipText, { color: theme.textPrimary }]}
                >
                  D9 Hold (Reset)
                </Text>
              </Pressable>
            </View>

            <View style={styles.logHeaderRow}>
              <Text style={[styles.subHeading, { color: theme.textSecondary }]}>
                Recent Ring GATT Events ({recentEvents.length})
              </Text>
              {recentEvents.length > 0 && (
                <Pressable
                  onPress={() => {
                    ringBleSync.clearRecentLiveButtonEvents();
                    setRecentEvents([]);
                  }}
                >
                  <Text style={[styles.clearText, { color: theme.accent }]}>
                    Clear
                  </Text>
                </Pressable>
              )}
            </View>

            {recentEvents.length === 0 ? (
              <Text style={[styles.metaLine, { color: theme.textSecondary }]}>
                Press D9/D8 on Noor Ring or tap a test button above to verify
                live GATT notifications.
              </Text>
            ) : (
              recentEvents.slice(0, 6).map((evt, idx) => (
                <View
                  key={`${evt.timestamp}-${idx}`}
                  style={[
                    styles.logRow,
                    {
                      backgroundColor: theme.surfaceElevated,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[styles.logText, { color: theme.textPrimary }]}
                  >
                    {evt.action.toUpperCase()} ({evt.opcodeHex})
                  </Text>
                  <Text
                    style={[styles.logSubText, { color: theme.textSecondary }]}
                  >
                    {evt.simulated
                      ? 'Test'
                      : `#${evt.ringIndex + 1}${evt.ringCount !== null ? ` • ${evt.ringCount}` : ''}`}
                  </Text>
                </View>
              ))
            )}
          </View>
        )}
      </View>

      {/* Accordion 2 (Collapsed by default): Ring Wiring & Pinout Guide */}
      <View
        style={[
          styles.accordionCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Pressable
          onPress={() => setWiringDrawerOpen((prev) => !prev)}
          style={styles.accordionHeader}
        >
          <Text style={[styles.accordionTitle, { color: theme.textPrimary }]}>
            {wiringDrawerOpen ? '▾' : '▸'} Smart Ring Wiring & Pinout
          </Text>
        </Pressable>

        {wiringDrawerOpen && (
          <View
            style={[styles.accordionBody, { borderTopColor: theme.border }]}
          >
            <Text style={[styles.metaLine, { color: theme.textPrimary }]}>
              • D2 / GPIO 4 — Coin vibration motor (1kΩ + 2N2222 + 1N4007)
            </Text>
            <Text style={[styles.metaLine, { color: theme.textPrimary }]}>
              • D3 / GPIO 5 — OLED SDA
            </Text>
            <Text style={[styles.metaLine, { color: theme.textPrimary }]}>
              • D4 / GPIO 6 — OLED SCL
            </Text>
            <Text style={[styles.metaLine, { color: theme.textPrimary }]}>
              • D8 / GPIO 8 — Side Button (Next counter in synced queue)
            </Text>
            <Text style={[styles.metaLine, { color: theme.textPrimary }]}>
              • D9 / GPIO 9 — Main Thumb Button (Short click +1, Hold 600ms
              Reset)
            </Text>
            <Text style={[styles.metaLine, { color: theme.textSecondary }]}>
              Note: Do not hold the Main Thumb Button (GPIO 9 / BOOT) while
              plugging in USB-C.
            </Text>
          </View>
        )}
      </View>

      {/* Accordion 3 (Collapsed by default): Firmware & GATT Service Reference */}
      <View
        style={[
          styles.accordionCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Pressable
          onPress={() => setFirmwareDrawerOpen((prev) => !prev)}
          style={styles.accordionHeader}
        >
          <Text style={[styles.accordionTitle, { color: theme.textPrimary }]}>
            {firmwareDrawerOpen ? '▾' : '▸'} Ring Firmware & GATT Service
          </Text>
        </Pressable>

        {firmwareDrawerOpen && (
          <View
            style={[styles.accordionBody, { borderTopColor: theme.border }]}
          >
            <Text style={[styles.metaLine, { color: theme.textPrimary }]}>
              Board: XIAO_ESP32C3 • Partition: Huge APP (3MB No OTA / 1MB
              SPIFFS)
            </Text>
            <Text style={[styles.metaLine, { color: theme.textSecondary }]}>
              USB CDC On Boot: Enabled • Serial Monitor: 115200 baud • MTU: 512
            </Text>
            <Text style={[styles.metaLine, { color: theme.textSecondary }]}>
              OLED Auto-Sleep: 60s inactivity to conserve 50mAh LiPo battery.
            </Text>
            <Text style={[styles.uuidLine, { color: theme.textSecondary }]}>
              Service: {NOOR_RING_SYNC_SERVICE_UUID}
            </Text>
            <Text style={[styles.uuidLine, { color: theme.textSecondary }]}>
              RX (Write): {NOOR_RING_SYNC_RX_UUID}
            </Text>
            <Text style={[styles.uuidLine, { color: theme.textSecondary }]}>
              TX (Notify): {NOOR_RING_SYNC_TX_UUID}
            </Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    gap: 12,
    paddingBottom: 60,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  screenTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  statusBadge: {
    fontSize: 12,
    fontWeight: '700',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 15,
    gap: 10,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  cardDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  primaryBtn: {
    flex: 1.4,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  statusBox: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 4,
  },
  statusLineText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  errorLineText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  accordionCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  accordionHeader: {
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  accordionTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  accordionBody: {
    borderTopWidth: 1,
    padding: 14,
    gap: 8,
  },
  metaGrid: {
    gap: 4,
  },
  metaLine: {
    fontSize: 12,
    lineHeight: 18,
  },
  uuidLine: {
    fontSize: 10.5,
  },
  subHeading: {
    fontSize: 11,
    fontWeight: '800',
    marginTop: 4,
  },
  testerButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  testChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  testChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  logHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  clearText: {
    fontSize: 12,
    fontWeight: '700',
  },
  logRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  logText: {
    fontSize: 12,
    fontWeight: '700',
  },
  logSubText: {
    fontSize: 11,
  },
});
