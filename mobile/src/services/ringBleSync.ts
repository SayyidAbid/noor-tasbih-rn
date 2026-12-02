import type { BleManager, Device, Subscription } from 'react-native-ble-plx';
import {
  buildRingSyncQueuePayload,
  selectActiveQueue,
} from '../store/queueSelector';
import { useTasbihStore } from '../store/useTasbihStore';
import { RingSyncQueuePayload } from '../types/models';

export const NOOR_RING_BLE_NAME = 'Noor Ring';
export const NOOR_RING_SYNC_SERVICE_UUID =
  '6e6f6f72-5269-6e67-5379-6e6300000001';
export const NOOR_RING_SYNC_RX_UUID =
  '6e6f6f72-5269-6e67-5379-6e6300000002'; // Write (App -> Ring)
export const NOOR_RING_SYNC_TX_UUID =
  '6e6f6f72-5269-6e67-5379-6e6300000003'; // Notify (Ring -> App)

export const RING_OPCODE = {
  // App -> Ring (SYNC_RX)
  QUEUE_BEGIN: 0x01,
  QUEUE_ITEM: 0x02,
  QUEUE_COMMIT: 0x03,
  REQUEST_OFFLINE_DELTAS: 0x04,

  // Ring -> App (SYNC_TX Notify) — Offline sync & ACKs
  OFFLINE_DELTA_ITEM: 0x10,
  OFFLINE_SYNC_DONE: 0x11,
  QUEUE_COMMIT_ACK: 0x12,

  // Ring -> App (SYNC_TX Notify) — Sandboxed live button clicks (Pure GATT)
  LIVE_BTN_INCREMENT: 0x20, // D9 short click (+1)
  LIVE_BTN_NEXT: 0x21, // D8 side button (Next counter)
  LIVE_BTN_RESET: 0x22, // D9 long hold >= 600ms (Reset)
} as const;

export type RingLiveButtonAction = 'increment' | 'next_dhikr' | 'reset';

export interface RingLiveButtonEvent {
  action: RingLiveButtonAction;
  opcodeHex: string;
  ringIndex: number;
  ringCount: number | null;
  timestamp: number;
  simulated?: boolean;
}

export type DecodedRingNotification =
  | {
      type: 'offline_delta';
      index: number;
      activeIndex: number;
      countDelta: number;
    }
  | {
      type: 'offline_sync_done';
      activeIndex: number;
      totalCounters: number;
    }
  | {
      type: 'queue_commit_ack';
      activeIndex: number;
      totalCounters: number;
    }
  | {
      type: 'live_button';
      action: RingLiveButtonAction;
      opcodeHex: string;
      ringIndex: number;
      ringCount: number | null;
    }
  | { type: 'unknown'; opcode: number };

const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;

    out += BASE64_CHARS[b0 >> 2];
    out += BASE64_CHARS[((b0 & 3) << 4) | (b1 >> 4)];
    out +=
      i + 1 < bytes.length
        ? BASE64_CHARS[((b1 & 15) << 2) | (b2 >> 6)]
        : '=';
    out += i + 2 < bytes.length ? BASE64_CHARS[b2 & 63] : '=';
  }
  return out;
}

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const outputLen = Math.floor((clean.length * 3) / 4) - padding;
  const bytes = new Uint8Array(Math.max(0, outputLen));

  let outIdx = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = BASE64_CHARS.indexOf(clean[i]);
    const c1 = BASE64_CHARS.indexOf(clean[i + 1]);
    const c2 = clean[i + 2] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 2]);
    const c3 = clean[i + 3] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 3]);

    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (outIdx < bytes.length) bytes[outIdx++] = (triple >> 16) & 0xff;
    if (outIdx < bytes.length) bytes[outIdx++] = (triple >> 8) & 0xff;
    if (outIdx < bytes.length) bytes[outIdx++] = triple & 0xff;
  }
  return bytes;
}

/**
 * Encodes a RingSyncQueuePayload (up to 100 active counters) into compact binary GATT frames:
 * - Frame 0: QUEUE_BEGIN [0x01, totalCount, activeIndex]
 * - Frames 1..N: QUEUE_ITEM [0x02, index, lapLimit(u16 LE), currentCount(u32 LE), asciiTitle(<=24B)]
 * - Final Frame: QUEUE_COMMIT [0x03]
 */
export function encodeQueueSyncFrames(
  payload: RingSyncQueuePayload
): Uint8Array[] {
  const items = payload.items.slice(0, 100);
  const totalCount = items.length;
  const activeIndex = Math.min(
    Math.max(0, payload.activeIndex),
    Math.max(0, totalCount - 1)
  );

  const frames: Uint8Array[] = [];

  frames.push(new Uint8Array([RING_OPCODE.QUEUE_BEGIN, totalCount, activeIndex]));

  for (const item of items) {
    const titleStr = item.shortAsciiTitle.slice(0, 24);
    const frame = new Uint8Array(8 + titleStr.length);
    const view = new DataView(frame.buffer);

    frame[0] = RING_OPCODE.QUEUE_ITEM;
    frame[1] = item.index & 0xff;
    view.setUint16(2, Math.min(65535, Math.max(1, item.lapLimit)), true);
    view.setUint32(4, Math.max(0, item.currentCount), true);

    for (let i = 0; i < titleStr.length; i += 1) {
      frame[8 + i] = titleStr.charCodeAt(i) & 0x7f;
    }

    frames.push(frame);
  }

  frames.push(new Uint8Array([RING_OPCODE.QUEUE_COMMIT]));

  return frames;
}

export function encodeRequestOfflineDeltasFrame(): Uint8Array {
  return new Uint8Array([RING_OPCODE.REQUEST_OFFLINE_DELTAS]);
}

/**
 * Decodes incoming Ring -> App SYNC_TX Notify frames (both live button clicks and offline deltas).
 */
export function decodeRingNotifyFrame(
  bytes: Uint8Array
): DecodedRingNotification {
  if (bytes.length === 0) {
    return { type: 'unknown', opcode: -1 };
  }

  const opcode = bytes[0];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (opcode === RING_OPCODE.OFFLINE_DELTA_ITEM && bytes.length >= 7) {
    return {
      type: 'offline_delta',
      index: bytes[1],
      activeIndex: bytes[2],
      countDelta: view.getUint32(3, true),
    };
  }

  if (opcode === RING_OPCODE.OFFLINE_SYNC_DONE && bytes.length >= 3) {
    return {
      type: 'offline_sync_done',
      activeIndex: bytes[1],
      totalCounters: bytes[2],
    };
  }

  if (opcode === RING_OPCODE.QUEUE_COMMIT_ACK && bytes.length >= 3) {
    return {
      type: 'queue_commit_ack',
      activeIndex: bytes[1],
      totalCounters: bytes[2],
    };
  }

  if (opcode === RING_OPCODE.LIVE_BTN_INCREMENT && bytes.length >= 6) {
    return {
      type: 'live_button',
      action: 'increment',
      opcodeHex: '0x20',
      ringIndex: bytes[1],
      ringCount: view.getUint32(2, true),
    };
  }

  if (opcode === RING_OPCODE.LIVE_BTN_NEXT && bytes.length >= 6) {
    return {
      type: 'live_button',
      action: 'next_dhikr',
      opcodeHex: '0x21',
      ringIndex: bytes[1],
      ringCount: view.getUint32(2, true),
    };
  }

  if (opcode === RING_OPCODE.LIVE_BTN_RESET && bytes.length >= 2) {
    return {
      type: 'live_button',
      action: 'reset',
      opcodeHex: '0x22',
      ringIndex: bytes[1],
      ringCount: 0,
    };
  }

  return { type: 'unknown', opcode };
}

/**
 * Requests Android 12+ runtime Bluetooth permissions (BLUETOOTH_SCAN, BLUETOOTH_CONNECT,
 * ACCESS_FINE_LOCATION) before scanning or connecting.
 */
export async function requestAndroidBlePermissions(): Promise<{
  granted: boolean;
  missingPermissions: string[];
}> {
  try {
    // Dynamically require react-native so Node/Jest unit tests stay clean
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const RN = require('react-native') as typeof import('react-native');
    if (RN.Platform.OS !== 'android') {
      return { granted: true, missingPermissions: [] };
    }

    const apiLevel = Number(RN.Platform.Version) || 0;
    const perms = RN.PermissionsAndroid.PERMISSIONS;

    if (apiLevel >= 31) {
      const required = [
        perms.BLUETOOTH_SCAN,
        perms.BLUETOOTH_CONNECT,
        perms.ACCESS_FINE_LOCATION,
      ];
      const results = await RN.PermissionsAndroid.requestMultiple(required);
      const missing = required.filter(
        (perm) => results[perm] !== RN.PermissionsAndroid.RESULTS.GRANTED
      );
      return { granted: missing.length === 0, missingPermissions: missing };
    }

    const fineResult = await RN.PermissionsAndroid.request(
      perms.ACCESS_FINE_LOCATION
    );
    const granted = fineResult === RN.PermissionsAndroid.RESULTS.GRANTED;
    return {
      granted,
      missingPermissions: granted ? [] : [perms.ACCESS_FINE_LOCATION],
    };
  } catch {
    return { granted: true, missingPermissions: [] };
  }
}

export interface RingSyncStatusSnapshot {
  connected: boolean;
  scanning: boolean;
  syncing: boolean;
  deviceName: string | null;
  statusMessage: string | null;
  lastQueueSyncedAt: string | null;
  lastError: string | null;
}

type StatusListener = (status: RingSyncStatusSnapshot) => void;
type LiveButtonListener = (event: RingLiveButtonEvent) => void;

const MAX_RECENT_LIVE_EVENTS = 25;

class RingBleSyncService {
  private manager: BleManager | null = null;
  private connectedDevice: Device | null = null;
  private notifySub: Subscription | null = null;
  private disconnectSub: Subscription | null = null;
  private pendingOfflineDeltas: Array<{ index: number; countDelta: number }> =
    [];
  private syncedIndexToClientId: string[] = [];
  private statusListeners = new Set<StatusListener>();
  private liveButtonListeners = new Set<LiveButtonListener>();
  private recentLiveEvents: RingLiveButtonEvent[] = [];

  private status: RingSyncStatusSnapshot = {
    connected: false,
    scanning: false,
    syncing: false,
    deviceName: null,
    statusMessage: 'Ready to connect to "Noor Ring".',
    lastQueueSyncedAt: null,
    lastError: null,
  };

  private getBleManager(): BleManager {
    if (!this.manager) {
      // Dynamically require react-native-ble-plx so Node/Jest unit tests stay clean
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { BleManager: BleManagerCtor } = require('react-native-ble-plx') as {
        BleManager: new () => BleManager;
      };
      this.manager = new BleManagerCtor();
    }
    return this.manager;
  }

  private updateStatus(patch: Partial<RingSyncStatusSnapshot>): void {
    this.status = { ...this.status, ...patch };
    for (const listener of this.statusListeners) {
      listener(this.status);
    }
  }

  private emitLiveButtonEvent(event: RingLiveButtonEvent): void {
    this.recentLiveEvents.unshift(event);
    if (this.recentLiveEvents.length > MAX_RECENT_LIVE_EVENTS) {
      this.recentLiveEvents.length = MAX_RECENT_LIVE_EVENTS;
    }
    for (const listener of this.liveButtonListeners) {
      listener(event);
    }
  }

  public getStatus(): RingSyncStatusSnapshot {
    return this.status;
  }

  public subscribeStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  /**
   * Subscribes to sandboxed live Ring button clicks received over SYNC_TX GATT Notify.
   */
  public subscribeLiveButtonEvents(listener: LiveButtonListener): () => void {
    this.liveButtonListeners.add(listener);
    return () => {
      this.liveButtonListeners.delete(listener);
    };
  }

  public getRecentLiveButtonEvents(): RingLiveButtonEvent[] {
    return this.recentLiveEvents.slice();
  }

  public clearRecentLiveButtonEvents(): void {
    this.recentLiveEvents.length = 0;
  }

  /**
   * Simulates a Pure GATT Ring button notification for the collapsed Ring Button Tester.
   */
  public simulateLiveButtonClick(action: RingLiveButtonAction): RingLiveButtonEvent {
    const opcodeHex =
      action === 'increment'
        ? '0x20'
        : action === 'next_dhikr'
          ? '0x21'
          : '0x22';
    const evt: RingLiveButtonEvent = {
      action,
      opcodeHex,
      ringIndex: 0,
      ringCount: null,
      timestamp: Date.now(),
      simulated: true,
    };
    this.emitLiveButtonEvent(evt);
    return evt;
  }

  private async connectAndInitializeDevice(device: Device): Promise<boolean> {
    this.updateStatus({
      scanning: false,
      statusMessage: `Connecting to ${device.name ?? NOOR_RING_BLE_NAME}...`,
      lastError: null,
    });

    const isAlreadyConnected = await device.isConnected().catch(() => false);
    const connected = isAlreadyConnected ? device : await device.connect();

    let isAndroid = false;
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { Platform } = require('react-native') as typeof import('react-native');
      isAndroid = Platform.OS === 'android';
    } catch {
      isAndroid = false;
    }

    if (isAndroid) {
      this.updateStatus({
        statusMessage: 'Negotiating BLE MTU (512 bytes)...',
      });
      try {
        await connected.requestMTU(512);
      } catch {
        // Fallback gracefully if peripheral negotiates a smaller MTU
      }
    }

    this.updateStatus({
      statusMessage: 'Discovering Noor Ring Sync GATT service...',
    });
    await connected.discoverAllServicesAndCharacteristics();
    this.attachConnectedDevice(connected);

    // Pull buffered offline deltas from Ring first, then push latest activeQueue
    await this.requestOfflineDeltasFromRing();
    await this.pushActiveQueueToRing();
    return true;
  }

  public async scanAndConnect(timeoutMs: number = 12000): Promise<boolean> {
    if (this.connectedDevice) {
      this.updateStatus({
        statusMessage: `Connected to ${this.connectedDevice.name ?? NOOR_RING_BLE_NAME}.`,
        lastError: null,
      });
      return true;
    }

    // 1. Request Android 12+ runtime Bluetooth permissions first
    this.updateStatus({
      scanning: true,
      statusMessage: 'Requesting Bluetooth permissions...',
      lastError: null,
    });

    const permResult = await requestAndroidBlePermissions();
    if (!permResult.granted) {
      this.updateStatus({
        scanning: false,
        statusMessage: 'Bluetooth permission required.',
        lastError:
          'Allow Nearby Devices (Bluetooth Scan & Connect) and Location permissions in Android Settings to connect to Noor Ring.',
      });
      return false;
    }

    let manager: BleManager;
    try {
      manager = this.getBleManager();
    } catch (err) {
      this.updateStatus({
        scanning: false,
        statusMessage: 'Bluetooth unavailable.',
        lastError:
          err instanceof Error
            ? err.message
            : 'Bluetooth Low Energy is unavailable on this device.',
      });
      return false;
    }

    // 2. Confirm Bluetooth radio is powered on
    try {
      const bleState = await manager.state();
      if (bleState !== 'PoweredOn') {
        this.updateStatus({
          scanning: false,
          statusMessage: `Bluetooth is ${bleState}.`,
          lastError: 'Please turn on Bluetooth and try connecting again.',
        });
        return false;
      }
    } catch {
      // Continue cleanly if adapter state query is unsupported
    }

    // 3. Check already-connected GATT devices FIRST before scanning
    this.updateStatus({
      scanning: true,
      statusMessage: 'Checking already-connected Noor Ring devices...',
      lastError: null,
    });

    try {
      const existingDevices = await manager.connectedDevices([
        NOOR_RING_SYNC_SERVICE_UUID,
      ]);
      const matchedExisting = existingDevices.find(
        (d) =>
          d.name === NOOR_RING_BLE_NAME ||
          d.localName === NOOR_RING_BLE_NAME ||
          existingDevices.length > 0
      );
      if (matchedExisting) {
        await this.connectAndInitializeDevice(matchedExisting);
        return true;
      }
    } catch {
      // Proceed to BLE scan if connectedDevices query fails
    }

    // 4. Scan for "Noor Ring" by service UUID or advertised name
    this.updateStatus({
      scanning: true,
      statusMessage: 'Scanning for "Noor Ring"...',
      lastError: null,
    });

    return new Promise<boolean>((resolve) => {
      let settled = false;

      const finish = (
        ok: boolean,
        message: string,
        error: string | null = null
      ) => {
        if (settled) return;
        settled = true;
        try {
          manager.stopDeviceScan();
        } catch {
          // Ignore stop scan errors
        }
        this.updateStatus({
          scanning: false,
          statusMessage: message,
          lastError: error,
        });
        resolve(ok);
      };

      const timer = setTimeout(() => {
        finish(
          false,
          'Scan timed out.',
          'Could not find "Noor Ring" nearby. Make sure the ring is powered on, Bluetooth is enabled, and Location is turned on.'
        );
      }, timeoutMs);

      manager.startDeviceScan(
        null,
        { allowDuplicates: false },
        async (error, device) => {
          if (error) {
            clearTimeout(timer);
            finish(false, 'Bluetooth scan error.', error.message);
            return;
          }

          if (!device) return;
          const matchesName =
            device.name === NOOR_RING_BLE_NAME ||
            device.localName === NOOR_RING_BLE_NAME;
          const matchesService = device.serviceUUIDs?.some(
            (u) => u.toLowerCase() === NOOR_RING_SYNC_SERVICE_UUID
          );

          if (!matchesName && !matchesService) {
            return;
          }

          clearTimeout(timer);
          try {
            manager.stopDeviceScan();
          } catch {
            // Ignore stop scan error
          }

          try {
            await this.connectAndInitializeDevice(device);
            finish(
              true,
              `Connected to ${device.name ?? NOOR_RING_BLE_NAME}.`,
              null
            );
          } catch (connectErr) {
            finish(
              false,
              'Connection failed.',
              connectErr instanceof Error
                ? connectErr.message
                : 'Failed to connect to Noor Ring.'
            );
          }
        }
      );
    });
  }

  private attachConnectedDevice(device: Device): void {
    this.connectedDevice = device;
    useTasbihStore.getState().setHardwareConnection('ring', true);
    this.updateStatus({
      connected: true,
      deviceName: device.name ?? NOOR_RING_BLE_NAME,
      statusMessage: `Connected to ${device.name ?? NOOR_RING_BLE_NAME}.`,
      lastError: null,
    });

    this.disconnectSub?.remove();
    this.disconnectSub = device.onDisconnected(() => {
      this.cleanupDeviceState('Noor Ring disconnected.');
    });

    this.notifySub?.remove();
    this.notifySub = device.monitorCharacteristicForService(
      NOOR_RING_SYNC_SERVICE_UUID,
      NOOR_RING_SYNC_TX_UUID,
      (error, characteristic) => {
        if (error || !characteristic?.value) {
          return;
        }
        const bytes = base64ToBytes(characteristic.value);
        this.handleIncomingNotification(decodeRingNotifyFrame(bytes));
      }
    );
  }

  private handleIncomingNotification(msg: DecodedRingNotification): void {
    if (msg.type === 'live_button') {
      this.emitLiveButtonEvent({
        action: msg.action,
        opcodeHex: msg.opcodeHex,
        ringIndex: msg.ringIndex,
        ringCount: msg.ringCount,
        timestamp: Date.now(),
        simulated: false,
      });
      return;
    }

    if (msg.type === 'offline_delta') {
      this.pendingOfflineDeltas.push({
        index: msg.index,
        countDelta: msg.countDelta,
      });
      return;
    }

    if (msg.type === 'offline_sync_done') {
      const state = useTasbihStore.getState();
      const activeQueue = selectActiveQueue(
        state.counters,
        state.preferences.listSortMode,
        state.dailyLogs
      );

      const mappedDeltas = this.pendingOfflineDeltas
        .map((entry) => {
          const clientId =
            this.syncedIndexToClientId[entry.index] ??
            activeQueue[entry.index]?.clientId;
          return clientId
            ? { clientId, countDelta: entry.countDelta }
            : null;
        })
        .filter(
          (item): item is { clientId: string; countDelta: number } =>
            item !== null && item.countDelta > 0
        );

      const activeClientId =
        this.syncedIndexToClientId[msg.activeIndex] ??
        activeQueue[msg.activeIndex]?.clientId ??
        null;

      if (mappedDeltas.length > 0 || activeClientId) {
        state.applyRingOfflineSync({
          activeClientId,
          deltas: mappedDeltas,
        });
      }

      if (mappedDeltas.length > 0) {
        this.updateStatus({
          statusMessage: `Synced ${mappedDeltas.length} offline counter updates from Noor Ring.`,
        });
      }

      this.pendingOfflineDeltas = [];
      return;
    }

    if (msg.type === 'queue_commit_ack') {
      const nowIso = new Date().toISOString();
      useTasbihStore.getState().clearRingSyncPending();
      this.updateStatus({
        lastQueueSyncedAt: nowIso,
        statusMessage: `Synced ${msg.totalCounters} active counters to Noor Ring.`,
      });
    }
  }

  public async requestOfflineDeltasFromRing(): Promise<void> {
    if (!this.connectedDevice) {
      return;
    }
    this.pendingOfflineDeltas = [];
    const payloadB64 = bytesToBase64(encodeRequestOfflineDeltasFrame());
    await this.connectedDevice.writeCharacteristicWithResponseForService(
      NOOR_RING_SYNC_SERVICE_UUID,
      NOOR_RING_SYNC_RX_UUID,
      payloadB64
    );
  }

  /**
   * Pushes the live ordered activeQueue (up to 100 active counters) over BLE GATT SYNC_RX.
   */
  public async pushActiveQueueToRing(): Promise<boolean> {
    if (!this.connectedDevice) {
      return false;
    }

    const state = useTasbihStore.getState();
    const activeQueue = selectActiveQueue(
      state.counters,
      state.preferences.listSortMode,
      state.dailyLogs
    );
    const payload = buildRingSyncQueuePayload(
      activeQueue,
      state.currentCounterId,
      100
    );

    this.syncedIndexToClientId = payload.items.map((item) => item.clientId);
    const frames = encodeQueueSyncFrames(payload);

    this.updateStatus({
      syncing: true,
      statusMessage: `Syncing ${payload.items.length} active counters to Noor Ring...`,
      lastError: null,
    });
    try {
      for (const frame of frames) {
        const b64 = bytesToBase64(frame);
        await this.connectedDevice.writeCharacteristicWithResponseForService(
          NOOR_RING_SYNC_SERVICE_UUID,
          NOOR_RING_SYNC_RX_UUID,
          b64
        );
      }

      const nowIso = new Date().toISOString();
      useTasbihStore.getState().clearRingSyncPending();
      this.updateStatus({
        syncing: false,
        lastQueueSyncedAt: nowIso,
        statusMessage: `Synced ${payload.items.length} active counters to Noor Ring.`,
      });
      return true;
    } catch (err) {
      this.updateStatus({
        syncing: false,
        statusMessage: 'Queue sync failed.',
        lastError:
          err instanceof Error ? err.message : 'Queue sync to Ring failed',
      });
      return false;
    }
  }

  public async syncIfConnectedAndPending(): Promise<void> {
    const { ringSyncPending } = useTasbihStore.getState();
    if (ringSyncPending && this.connectedDevice && !this.status.syncing) {
      await this.pushActiveQueueToRing();
    }
  }

  public async disconnect(): Promise<void> {
    if (this.connectedDevice) {
      try {
        await this.connectedDevice.cancelConnection();
      } catch {
        // Ignore already disconnected
      }
    }
    this.cleanupDeviceState('Disconnected from Noor Ring.');
  }

  private cleanupDeviceState(message: string): void {
    this.notifySub?.remove();
    this.notifySub = null;
    this.disconnectSub?.remove();
    this.disconnectSub = null;
    this.connectedDevice = null;
    useTasbihStore.getState().setHardwareConnection('ring', false);
    this.updateStatus({
      connected: false,
      scanning: false,
      syncing: false,
      deviceName: null,
      statusMessage: message,
    });
  }
}

export const ringBleSync = new RingBleSyncService();
