import fs from 'fs';
import path from 'path';
import { createDefaultDhikrCounters } from '../constants/defaultDhikr';
import {
  ANDROID_KEYCODE_DPAD_RIGHT,
  ANDROID_KEYCODE_R,
  ANDROID_KEYCODE_SPACE,
  clearRecentHidKeyEvents,
  getRecentHidKeyEvents,
  mapAndroidKeyCodeToHidEvent,
  simulateHidKeyPress,
  subscribeToHidKeyEvents,
} from '../services/hidKeyListener';
import {
  base64ToBytes,
  bytesToBase64,
  decodeRingNotifyFrame,
  encodeQueueSyncFrames,
  encodeRequestOfflineDeltasFrame,
  NOOR_RING_SYNC_RX_UUID,
  NOOR_RING_SYNC_SERVICE_UUID,
  NOOR_RING_SYNC_TX_UUID,
  RING_OPCODE,
} from '../services/ringBleSync';
import {
  buildRingSyncQueuePayload,
  selectActiveQueue,
} from '../store/queueSelector';

describe('Stage 4 — Global BLE HID Key Listener', () => {
  beforeEach(() => {
    clearRecentHidKeyEvents();
  });

  it('maps Space (0x2C), Dpad Right (0x4F), and R (0x15) to exact HID actions', () => {
    expect(mapAndroidKeyCodeToHidEvent(ANDROID_KEYCODE_SPACE)).toMatchObject({
      hidUsageHex: '0x2C',
      action: 'increment',
    });
    expect(
      mapAndroidKeyCodeToHidEvent(ANDROID_KEYCODE_DPAD_RIGHT)
    ).toMatchObject({
      hidUsageHex: '0x4F',
      action: 'next_dhikr',
    });
    expect(mapAndroidKeyCodeToHidEvent(ANDROID_KEYCODE_R)).toMatchObject({
      hidUsageHex: '0x15',
      action: 'reset',
    });
    expect(mapAndroidKeyCodeToHidEvent(999)).toBeNull();
  });

  it('delivers simulated HID keystrokes to subscribers and records recent events', () => {
    const received: string[] = [];
    const unsubscribe = subscribeToHidKeyEvents((evt) => {
      received.push(`${evt.action}:${evt.hidUsageHex}`);
    });

    simulateHidKeyPress(ANDROID_KEYCODE_SPACE, 'Noor Ring');
    simulateHidKeyPress(ANDROID_KEYCODE_DPAD_RIGHT, 'Noor Ring');
    simulateHidKeyPress(ANDROID_KEYCODE_R, 'Noor Ring');
    unsubscribe();

    expect(received).toEqual([
      'increment:0x2C',
      'next_dhikr:0x4F',
      'reset:0x15',
    ]);
    expect(getRecentHidKeyEvents()).toHaveLength(3);
  });
});

describe('Stage 4 — Two-Way BLE GATT Queue Sync Binary Framing', () => {
  it('encodes QUEUE_BEGIN, compact QUEUE_ITEM frames (<=32B), and QUEUE_COMMIT', () => {
    const counters = createDefaultDhikrCounters('2026-05-15T00:00:00.000Z');
    counters[1].currentCount = 27;
    const activeQueue = selectActiveQueue(counters, 'custom');
    const payload = buildRingSyncQueuePayload(
      activeQueue,
      'default_alhamdulillah',
      100
    );

    const frames = encodeQueueSyncFrames(payload);
    // 1 begin + 8 items + 1 commit = 10 frames
    expect(frames).toHaveLength(10);

    // Frame 0: QUEUE_BEGIN
    expect(Array.from(frames[0])).toEqual([RING_OPCODE.QUEUE_BEGIN, 8, 1]);

    // Frame 2: Alhamdulillah (index 1, lapLimit 33, currentCount 27)
    const itemFrame = frames[2];
    expect(itemFrame[0]).toBe(RING_OPCODE.QUEUE_ITEM);
    expect(itemFrame[1]).toBe(1);
    const view = new DataView(itemFrame.buffer);
    expect(view.getUint16(2, true)).toBe(33);
    expect(view.getUint32(4, true)).toBe(27);
    const decodedTitle = String.fromCharCode(...itemFrame.slice(8));
    expect(decodedTitle).toBe('Alhamdulillah');
    expect(itemFrame.length).toBeLessThanOrEqual(32);

    // Final Frame: QUEUE_COMMIT
    expect(Array.from(frames[frames.length - 1])).toEqual([
      RING_OPCODE.QUEUE_COMMIT,
    ]);

    // Base64 round-trip matches byte-for-byte
    const roundTripped = base64ToBytes(bytesToBase64(itemFrame));
    expect(Array.from(roundTripped)).toEqual(Array.from(itemFrame));

    // Request offline deltas frame
    expect(Array.from(encodeRequestOfflineDeltasFrame())).toEqual([
      RING_OPCODE.REQUEST_OFFLINE_DELTAS,
    ]);
  });

  it('decodes Ring -> App SYNC_TX notifications (offline deltas, done, commit ack)', () => {
    const deltaFrame = new Uint8Array(7);
    const view = new DataView(deltaFrame.buffer);
    deltaFrame[0] = RING_OPCODE.OFFLINE_DELTA_ITEM;
    deltaFrame[1] = 2; // index 2
    deltaFrame[2] = 3; // activeIndex 3
    view.setUint32(3, 145, true);

    expect(decodeRingNotifyFrame(deltaFrame)).toEqual({
      type: 'offline_delta',
      index: 2,
      activeIndex: 3,
      countDelta: 145,
    });

    expect(
      decodeRingNotifyFrame(
        new Uint8Array([RING_OPCODE.OFFLINE_SYNC_DONE, 3, 8])
      )
    ).toEqual({
      type: 'offline_sync_done',
      activeIndex: 3,
      totalCounters: 8,
    });

    expect(
      decodeRingNotifyFrame(
        new Uint8Array([RING_OPCODE.QUEUE_COMMIT_ACK, 1, 8])
      )
    ).toEqual({
      type: 'queue_commit_ack',
      activeIndex: 1,
      totalCounters: 8,
    });
  });
});

describe('Stage 4 — XIAO ESP32C3 & ESP32S3 Firmware Spec Audit', () => {
  const repoRoot = path.resolve(__dirname, '..', '..', '..');
  const ringInoPath = path.join(
    repoRoot,
    'firmware',
    'xiao_esp32c3_smart_ring',
    'noor_tasbih_esp32c3_ring.ino'
  );
  const bioInoPath = path.join(
    repoRoot,
    'firmware',
    'xiao_esp32s3_bio_sensor',
    'noor_tasbih_esp32s3_bio.ino'
  );

  it('uses ONLY ESP32 Core 3.3.x native BLE headers & security (no forbidden libraries or removed APIs)', () => {
    const ringCode = fs.readFileSync(ringInoPath, 'utf8');
    const bioCode = fs.readFileSync(bioInoPath, 'utf8');

    for (const code of [ringCode, bioCode]) {
      expect(code).toContain('#include <BLEDevice.h>');
      expect(code).toContain('#include <BLEServer.h>');
      expect(code).toContain('#include <BLEHIDDevice.h>');
      expect(code).toContain('#include <BLESecurity.h>');
      expect(code).toContain('ESP_LE_AUTH_BOND');
      expect(code).toContain('ESP_IO_CAP_NONE');
      expect(code).toContain('ESP_BLE_ENC_KEY_MASK | ESP_BLE_ID_KEY_MASK');

      // Strictly forbidden libraries / removed APIs
      expect(code).not.toContain('ESP32-BLE-Keyboard');
      expect(code).not.toContain('NimBLE');
      expect(code).not.toContain('BLEDevice::setEncryptionLevel');
    }

    // Ring-specific GATT UUIDs, MTU 512, Core 3.3.x String getValue(), dual OLED switch, and 60s sleep
    expect(ringCode).toContain(NOOR_RING_SYNC_SERVICE_UUID);
    expect(ringCode).toContain(NOOR_RING_SYNC_RX_UUID);
    expect(ringCode).toContain(NOOR_RING_SYNC_TX_UUID);
    expect(ringCode).toContain('BLEDevice::setMTU(512)');
    expect(ringCode).toContain('String value = pCharacteristic->getValue()');
    expect(ringCode).not.toContain('std::string');
    expect(ringCode).toContain('BENCH_OLED_091');
    expect(ringCode).toContain('U8G2_SSD1306_128X32_UNIVISION_F_HW_I2C');
    expect(ringCode).toContain('U8G2_SSD1306_72X40_ER_F_HW_I2C');
    expect(ringCode).toContain('60000UL');

    // Bio-sensor specific 1000Hz GPIO 2 & 128-byte DTW
    expect(bioCode).toContain('PIN_BIO_ADC        = 2');
    expect(bioCode).toContain('SAMPLE_RATE_HZ    = 1000');
    expect(bioCode).toContain('DTW_TEMPLATE_BYTES  = 128');
    expect(bioCode).toContain('HID_KEY_SPACE      = 0x2C');
  });
});
