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
  ringBleSync,
} from '../services/ringBleSync';
import {
  buildRingSyncQueuePayload,
  selectActiveQueue,
} from '../store/queueSelector';

describe('Stage 4 — Global BLE HID Key Listener (Bio-Sensor / Fallback)', () => {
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

    simulateHidKeyPress(ANDROID_KEYCODE_SPACE, 'Noor Bio');
    simulateHidKeyPress(ANDROID_KEYCODE_DPAD_RIGHT, 'Noor Bio');
    simulateHidKeyPress(ANDROID_KEYCODE_R, 'Noor Bio');
    unsubscribe();

    expect(received).toEqual([
      'increment:0x2C',
      'next_dhikr:0x4F',
      'reset:0x15',
    ]);
    expect(getRecentHidKeyEvents()).toHaveLength(3);
  });
});

describe('Stage 4 — Pure Custom BLE GATT Sync & Live Ring Button Framing', () => {
  beforeEach(() => {
    ringBleSync.clearRecentLiveButtonEvents();
  });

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

  it('decodes Ring -> App SYNC_TX notifications (offline deltas, ACKs, and live D9/D8 clicks)', () => {
    const deltaFrame = new Uint8Array(7);
    const deltaView = new DataView(deltaFrame.buffer);
    deltaFrame[0] = RING_OPCODE.OFFLINE_DELTA_ITEM;
    deltaFrame[1] = 2;
    deltaFrame[2] = 3;
    deltaView.setUint32(3, 145, true);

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

    // Live D9 short click (+1, 0x20)
    const incFrame = new Uint8Array(6);
    incFrame[0] = RING_OPCODE.LIVE_BTN_INCREMENT;
    incFrame[1] = 1;
    new DataView(incFrame.buffer).setUint32(2, 34, true);
    expect(decodeRingNotifyFrame(incFrame)).toEqual({
      type: 'live_button',
      action: 'increment',
      opcodeHex: '0x20',
      ringIndex: 1,
      ringCount: 34,
    });

    // Live D8 press (Next, 0x21)
    const nextFrame = new Uint8Array(6);
    nextFrame[0] = RING_OPCODE.LIVE_BTN_NEXT;
    nextFrame[1] = 2;
    new DataView(nextFrame.buffer).setUint32(2, 0, true);
    expect(decodeRingNotifyFrame(nextFrame)).toEqual({
      type: 'live_button',
      action: 'next_dhikr',
      opcodeHex: '0x21',
      ringIndex: 2,
      ringCount: 0,
    });

    // Live D9 long hold (Reset, 0x22)
    expect(
      decodeRingNotifyFrame(new Uint8Array([RING_OPCODE.LIVE_BTN_RESET, 2]))
    ).toEqual({
      type: 'live_button',
      action: 'reset',
      opcodeHex: '0x22',
      ringIndex: 2,
      ringCount: 0,
    });
  });

  it('delivers simulated live GATT button clicks to subscribers and records recent events', () => {
    const actions: string[] = [];
    const unsub = ringBleSync.subscribeLiveButtonEvents((evt) => {
      actions.push(`${evt.action}:${evt.opcodeHex}`);
    });

    ringBleSync.simulateLiveButtonClick('increment');
    ringBleSync.simulateLiveButtonClick('next_dhikr');
    ringBleSync.simulateLiveButtonClick('reset');
    unsub();

    expect(actions).toEqual([
      'increment:0x20',
      'next_dhikr:0x21',
      'reset:0x22',
    ]);
    expect(ringBleSync.getRecentLiveButtonEvents()).toHaveLength(3);
  });
});

describe('Stage 4 — XIAO ESP32C3 (Pure GATT) & ESP32S3 Firmware Spec Audit', () => {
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

  it('verifies XIAO ESP32C3 ring uses Pure Custom BLE GATT (no HID keyboard), MTU 512, Core 3.3.x String, and 115200 Serial logs', () => {
    const ringCode = fs.readFileSync(ringInoPath, 'utf8');

    // Native Core 3.3.x Pure GATT only — NO BLE HID Keyboard, NO forbidden libraries
    expect(ringCode).toContain('#include <BLEDevice.h>');
    expect(ringCode).toContain('#include <BLEServer.h>');
    expect(ringCode).toContain('#include <BLEUtils.h>');
    expect(ringCode).toContain('#include <BLE2902.h>');
    expect(ringCode).not.toContain('BLEHIDDevice.h');
    expect(ringCode).not.toContain('ESP32-BLE-Keyboard');
    expect(ringCode).not.toContain('NimBLE');
    expect(ringCode).not.toContain('BLEDevice::setEncryptionLevel');

    // Custom GATT UUIDs, MTU 512, Core 3.3.x String getValue(), live button opcodes, and 115200 Serial logs
    expect(ringCode).toContain(NOOR_RING_SYNC_SERVICE_UUID);
    expect(ringCode).toContain(NOOR_RING_SYNC_RX_UUID);
    expect(ringCode).toContain(NOOR_RING_SYNC_TX_UUID);
    expect(ringCode).toContain('BLEDevice::setMTU(512)');
    expect(ringCode).toContain('String value = pCharacteristic->getValue()');
    expect(ringCode).not.toContain('std::string');
    expect(ringCode).toContain('Serial.begin(115200)');
    expect(ringCode).toContain('OP_LIVE_BTN_INCREMENT = 0x20');
    expect(ringCode).toContain('OP_LIVE_BTN_NEXT      = 0x21');
    expect(ringCode).toContain('OP_LIVE_BTN_RESET     = 0x22');
    expect(ringCode).toContain('BENCH_OLED_091');
    expect(ringCode).toContain('U8G2_SSD1306_128X32_UNIVISION_F_HW_I2C');
    expect(ringCode).toContain('U8G2_SSD1306_72X40_ER_F_HW_I2C');
    expect(ringCode).toContain('60000UL');
  });

  it('verifies XIAO ESP32S3 bio-sensor uses native Core 3.3.x BLE HID, 1000Hz GPIO 2 ADC, and 128-byte DTW', () => {
    const bioCode = fs.readFileSync(bioInoPath, 'utf8');

    expect(bioCode).toContain('#include <BLEDevice.h>');
    expect(bioCode).toContain('#include <BLEServer.h>');
    expect(bioCode).toContain('#include <BLEHIDDevice.h>');
    expect(bioCode).toContain('#include <BLESecurity.h>');
    expect(bioCode).toContain('ESP_LE_AUTH_BOND');
    expect(bioCode).toContain('ESP_IO_CAP_NONE');
    expect(bioCode).toContain('ESP_BLE_ENC_KEY_MASK | ESP_BLE_ID_KEY_MASK');
    expect(bioCode).not.toContain('ESP32-BLE-Keyboard');
    expect(bioCode).not.toContain('NimBLE');
    expect(bioCode).not.toContain('BLEDevice::setEncryptionLevel');
    expect(bioCode).toContain('PIN_BIO_ADC        = 2');
    expect(bioCode).toContain('SAMPLE_RATE_HZ    = 1000');
    expect(bioCode).toContain('DTW_TEMPLATE_BYTES  = 128');
    expect(bioCode).toContain('HID_KEY_SPACE      = 0x2C');
  });
});
