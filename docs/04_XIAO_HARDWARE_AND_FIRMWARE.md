# 04 — Native BLE HID + Two-Way Ring Queue Sync & Seeed Studio XIAO Firmware

## 1. React Native Dual-Mode Bluetooth Layer (`mobile/android/` + `mobile/src/services/`)
1. **Global BLE HID Key Listener (`MainActivity.kt` + `hidKeyListener.ts`):**
   - Intercepts hardware key events globally even when no `TextInput` is focused:
     - `KEYCODE_SPACE` (`0x2C`) → Trigger `+1` Dhikr count (respecting Group Mode & Lap End Lock) and update hardware status to `● Connected`.
     - `KEYCODE_DPAD_RIGHT` (`0x4F`) → Switch to Next Dhikr in `activeQueue`.
     - `KEYCODE_R` (`0x15`) → Trigger Unified Reset (with 3.5s `Undo` toast).
2. **Two-Way BLE GATT Queue Sync (`ringBleSync.ts` via `react-native-ble-plx`):**
   - Because standard BLE HID Keyboard is one-way (Ring → Phone), the app connects to the Ring's companion **Noor Ring Sync GATT Service** whenever `"Noor Ring"` is connected or when the user edits `activeQueue` (reorders, switches sort mode, adds/edits, or enables/disables counters).
   - **App → Ring (`SYNC_RX` Write Characteristic):** Pushes the active ordered counter list (up to `100` active counters; compact packed records `[index, shortAsciiTitle (max 24B), lapLimit, currentCount]` plus `activeIndex`).
   - **Ring → App (`SYNC_TX` Notify Characteristic):** On reconnect after standalone offline Ring use, the Ring sends any offline count deltas + its current active index so the phone app & MongoDB stay 100% synchronized.
   - Expose a live **HID Key Tester & Ring Queue Sync Status** inside the collapsed hardware drawer of the `💍` Smart Ring tab.

## 2. Firmware 1 — Seeed Studio XIAO ESP32C3 Smart Display Ring (`firmware/xiao_esp32c3_smart_ring/noor_tasbih_esp32c3_ring.ino`)
- **Mandatory BLE Stack (ESP32 Arduino Core `3.3.x` Native Only):**
  - Use **ONLY** the built-in ESP32 Core `3.3.x` BLE headers: `<BLEDevice.h>`, `<BLEServer.h>`, `<BLEHIDDevice.h>`, `<BLESecurity.h>`.
  - **STRICTLY DO NOT USE:** `T-vK/ESP32-BLE-Keyboard`, `NimBLE-Arduino`, or the removed `BLEDevice::setEncryptionLevel(...)`.
- **Dual BLE Services on One Server:**
  - **Service 1:** Standard BLE HID Keyboard (`"Noor Ring"`, `≤ 15` chars, `ESP_LE_AUTH_BOND` + `ESP_IO_CAP_NONE` + `ESP_BLE_ENC_KEY_MASK | ESP_BLE_ID_KEY_MASK`).
  - **Service 2:** Custom **Noor Ring Sync GATT Service** (128-bit UUID) with `SYNC_RX` (Write) and `SYNC_TX` (Notify) characteristics for receiving the App's active ordered counter queue and sending back offline count updates.
- **On-Ring Flash Storage (`Preferences` / `LittleFS`):**
  - Store the synced active ordered counter list in ESP32 non-volatile flash (`LittleFS` on the `1 MB` SPIFFS/LittleFS partition, or `Preferences` NVS for up to ~100 compact 48-byte records) so the Ring retains the user's exact custom queue order, names, lap limits, and counts across reboots and offline sessions.
  - Pressing the Side Button (`D8 / GPIO 8`) steps to the next counter in the Ring's stored active queue, updates the OLED immediately, and sends `HID_KEY_RIGHT_ARROW` (`0x4F`) when connected to the phone.
- **Dual OLED Display Support (`U8g2`):**
  - Compile-time switch: `#define BENCH_OLED_091` (`U8G2_SSD1306_128X32_UNIVISION_F_HW_I2C`) vs `#else` `RING_OLED_042` (`U8G2_SSD1306_72X40_ER_F_HW_I2C`).
  - Auto-sleep OLED after `60s` of inactivity to conserve the `50mAh` LiPo battery (`BAT+` / `BAT-`).
- **Exact Pinout & Controls:**
  - `D2 / GPIO 4`: Coin vibration motor driven via `1kΩ` base resistor + `2N2222` NPN transistor + `1N4007` flyback diode.
  - `D3 / GPIO 5`: OLED `SDA`.
  - `D4 / GPIO 6`: OLED `SCL`.
  - `D8 / GPIO 8`: Side Button (`INPUT_PULLUP`) → Next active counter in synced queue + sends `HID_KEY_RIGHT_ARROW` (`0x4F`).
  - `D9 / GPIO 9`: Main Thumb Button (`INPUT_PULLUP`) → Short click increments active counter + sends `HID_KEY_SPACE` (`0x2C`); Long hold `≥ 600ms` resets active counter + sends `HID_KEY_R` (`0x15`). *(Note: `GPIO 9` is the ESP32C3 `BOOT` pin — do not hold while plugging in USB-C).*
- **Flashing Settings (Arduino IDE & ArduinoDroid):**
  - Board: `XIAO_ESP32C3`
  - Partition Scheme: `Huge APP (3MB No OTA/1MB SPIFFS)`
  - USB CDC On Boot: `Enabled`
  - Upload Speed: `460800` (or `115200` on Android OTG / ArduinoDroid)

## 3. Firmware 2 — Seeed Studio XIAO ESP32S3 Neck Bio-Sensor (`firmware/xiao_esp32s3_bio_sensor/noor_tasbih_esp32s3_bio.ino`)
- **Sensor Front-End:** `GPIO 2` configured for `1000 Hz` ADC sampling, supporting either:
  - **Dry Piezo Neck Sticker** (`1MΩ` bias resistor + `3.3V` Zener clamp, bandpass `50–1200 Hz`), or
  - **Surface EMG** (`MyoWare 2.0`, bandpass `20–450 Hz`).
- **On-Chip Recognition:** 3-sample user-trained **On-Chip DTW (Dynamic Time Warping)** template matcher (`128 bytes` per Dhikr signature, syncable with MongoDB `BioSignatureTemplate`).
- **Output:** Uses the same native ESP32 Core `3.3.x` BLE HID stack (`ESP_LE_AUTH_BOND` + `ESP_IO_CAP_NONE`) to emit `HID_KEY_SPACE` (`0x2C`) on each matched Dhikr vocalization/throat vibration.
