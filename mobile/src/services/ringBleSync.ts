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
  QUEUE_BEGIN: 0x01,
  QUEUE_ITEM: 0x02,
  QUEUE_COMMIT: 0x03,
  REQUEST_OFFLINE_DELTAS: 0x04,
  OFFLINE_DELTA_ITEM: 0x10,
  OFFLINE_SYNC_DONE: 0x11,
  QUEUE_COMMIT_ACK: 0x12,
} as const;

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
    out += i + 1 < bytes.length ? BASE64_CHARS[((b1 & 15) << 2) | (b2 >> 6)] : '=';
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

  // 1. Begin transaction frame
  frames.push(new Uint8Array([RING_OPCODE.QUEUE_BEGIN, totalCount, activeIndex]));

  // 2. Compact record frames (max 32 bytes each)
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

  // 3. Commit to ESP32 Flash frame
  frames.push(new Uint8Array([RING_OPCODE.QUEUE_COMMIT]));

  return frames;
}

export function encodeRequestOfflineDeltasFrame(): Uint8Array {
  return new Uint8Array([RING_OPCODE.REQUEST_OFFLINE_DELTAS]);
}

/**
 * Decodes incoming Ring -> App SYNC_TX Notify frames.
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

  return { type: 'unknown', opcode };
}

export interface RingSyncStatusSnapshot {
  connected: boolean;
  scanning: boolean;
  syncing: boolean;
  deviceName: string | null;
  lastQueueSyncedAt: string | null;
  lastError: string | null;
}

type StatusListener = (status: RingSyncStatusSnapshot) => void;

class RingBleSyncService {
  private manager: BleManager | null = null;
  private connectedDevice: Device | null = null;
  private notifySub: Subscription | null = null;
  private disconnectSub: Subscription | null = null;
  private pendingOfflineDeltas: Array<{ index: number; countDelta: number }> =
    [];
  private syncedIndexToClientId: string[] = [];
  private statusListeners = new Set<StatusListener>();

  private status: RingSyncStatusSnapshot = {
    connected: false,
    scanning: false,
    syncing: false,
    deviceName: null,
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

  public async scanAndConnect(timeoutMs: number = 12000): Promise<boolean> {
    if (this.connectedDevice) {
      return true;
    }

    const manager = this.getBleManager();
    this.updateStatus({ scanning: true, lastError: null });

    return new Promise<boolean>((resolve) => {
      let settled = false;

      const finish = (ok: boolean, error?: string) => {
        if (settled) return;
        settled = true;
        try {
          manager.stopDeviceScan();
        } catch {
          // Ignore stop scan errors
        }
        this.updateStatus({
          scanning: false,
          lastError: error ?? null,
        });
        resolve(ok);
      };

      const timer = setTimeout(() => {
        finish(false, 'Could not find "Noor Ring" nearby. Ensure Bluetooth is on.');
      }, timeoutMs);

      manager.startDeviceScan(
        [NOOR_RING_SYNC_SERVICE_UUID],
        { allowDuplicates: false },
        async (error, device) => {
          if (error) {
            clearTimeout(timer);
            finish(false, error.message);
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
          manager.stopDeviceScan();

          try {
            const connected = await device.connect();
            let isAndroid = false;
            try {
              // eslint-disable-next-line @typescript-eslint/no-var-requires
              const { Platform } = require('react-native') as typeof import('react-native');
              isAndroid = Platform.OS === 'android';
            } catch {
              isAndroid = false;
            }
            if (isAndroid) {
              try {
                await connected.requestMTU(512);
              } catch {
                // Fallback gracefully if peripheral negotiates a smaller MTU
              }
            }
            await connected.discoverAllServicesAndCharacteristics();
            this.attachConnectedDevice(connected);
            finish(true);

            // Pull offline counts from Ring first, then push latest activeQueue if pending
            await this.requestOfflineDeltasFromRing();
            await this.pushActiveQueueToRing();
          } catch (connectErr) {
            finish(
              false,
              connectErr instanceof Error
                ? connectErr.message
                : 'Failed to connect to Noor Ring'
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
      lastError: null,
    });

    this.disconnectSub?.remove();
    this.disconnectSub = device.onDisconnected(() => {
      this.cleanupDeviceState();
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

      this.pendingOfflineDeltas = [];
      return;
    }

    if (msg.type === 'queue_commit_ack') {
      const nowIso = new Date().toISOString();
      useTasbihStore.getState().clearRingSyncPending();
      this.updateStatus({ lastQueueSyncedAt: nowIso });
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

    this.updateStatus({ syncing: true, lastError: null });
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
      });
      return true;
    } catch (err) {
      this.updateStatus({
        syncing: false,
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
    this.cleanupDeviceState();
  }

  private cleanupDeviceState(): void {
    this.notifySub?.remove();
    this.notifySub = null;
    this.disconnectSub?.remove();
    this.disconnectSub = null;
    this.connectedDevice = null;
    useTasbihStore.getState().setHardwareConnection('ring', false);
    this.updateStatus({
      connected: false,
      syncing: false,
      deviceName: null,
    });
  }
}

export const ringBleSync = new RingBleSyncService();
