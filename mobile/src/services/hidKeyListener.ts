export type HidAction = 'increment' | 'next_dhikr' | 'reset';

export interface HidKeyEventPayload {
  keyCode: number;
  hidUsageHex: string;
  action: HidAction;
  deviceName: string;
  timestamp: number;
  simulated?: boolean;
}

// Android KeyEvent keycodes mapped to USB/BLE HID usage codes
export const ANDROID_KEYCODE_SPACE = 62; // HID 0x2C
export const ANDROID_KEYCODE_DPAD_RIGHT = 22; // HID 0x4F
export const ANDROID_KEYCODE_R = 46; // HID 0x15

export function mapAndroidKeyCodeToHidEvent(
  keyCode: number,
  deviceName: string = 'Noor Ring',
  simulated: boolean = false
): HidKeyEventPayload | null {
  switch (keyCode) {
    case ANDROID_KEYCODE_SPACE:
      return {
        keyCode,
        hidUsageHex: '0x2C',
        action: 'increment',
        deviceName,
        timestamp: Date.now(),
        simulated,
      };
    case ANDROID_KEYCODE_DPAD_RIGHT:
      return {
        keyCode,
        hidUsageHex: '0x4F',
        action: 'next_dhikr',
        deviceName,
        timestamp: Date.now(),
        simulated,
      };
    case ANDROID_KEYCODE_R:
      return {
        keyCode,
        hidUsageHex: '0x15',
        action: 'reset',
        deviceName,
        timestamp: Date.now(),
        simulated,
      };
    default:
      return null;
  }
}

type HidListener = (event: HidKeyEventPayload) => void;

const listeners = new Set<HidListener>();
const recentEvents: HidKeyEventPayload[] = [];
const MAX_RECENT_EVENTS = 25;

let nativeSubscription: { remove: () => void } | null = null;

function dispatchEvent(event: HidKeyEventPayload): void {
  recentEvents.unshift(event);
  if (recentEvents.length > MAX_RECENT_EVENTS) {
    recentEvents.length = MAX_RECENT_EVENTS;
  }
  for (const listener of listeners) {
    listener(event);
  }
}

function ensureNativeBridgeAttached(): void {
  if (nativeSubscription) {
    return;
  }
  try {
    // Dynamically require react-native so pure Node/Jest unit tests stay clean
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const RN = require('react-native') as typeof import('react-native');
    const nativeModule = RN.NativeModules?.NoorHidKeyModule;
    if (!nativeModule) {
      return;
    }
    const emitter = new RN.NativeEventEmitter(nativeModule);
    nativeSubscription = emitter.addListener(
      'NoorHardwareHidKey',
      (raw: Partial<HidKeyEventPayload>) => {
        if (typeof raw?.keyCode === 'number') {
          const mapped = mapAndroidKeyCodeToHidEvent(
            raw.keyCode,
            raw.deviceName || 'Noor Ring',
            false
          );
          if (mapped) {
            dispatchEvent(mapped);
          }
        }
      }
    );
  } catch {
    // Native bridge unavailable (e.g. Jest/Node or Expo Go without dev client)
  }
}

/**
 * Subscribe globally to BLE HID keystrokes from Noor Ring / Noor Bio.
 */
export function subscribeToHidKeyEvents(listener: HidListener): () => void {
  ensureNativeBridgeAttached();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Triggers a test HID keystroke through the exact same listener pipeline.
 * Used by the live HID Key Tester inside the Smart Ring collapsed hardware drawer.
 */
export function simulateHidKeyPress(
  keyCode: number,
  deviceName: string = 'Noor Ring'
): HidKeyEventPayload | null {
  const mapped = mapAndroidKeyCodeToHidEvent(keyCode, deviceName, true);
  if (!mapped) {
    return null;
  }
  dispatchEvent(mapped);
  return mapped;
}

export function getRecentHidKeyEvents(): HidKeyEventPayload[] {
  return recentEvents.slice();
}

export function clearRecentHidKeyEvents(): void {
  recentEvents.length = 0;
}
