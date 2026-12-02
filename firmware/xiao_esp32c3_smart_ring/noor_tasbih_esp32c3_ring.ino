/*
 * ============================================================================
 * Noor Tasbih — Seeed Studio XIAO ESP32C3 Smart Display Ring Firmware
 * ============================================================================
 * Mandatory BLE Stack: ESP32 Arduino Core 3.3.x Native BLE ONLY
 *   - Headers: <BLEDevice.h>, <BLEServer.h>, <BLEHIDDevice.h>, <BLESecurity.h>
 *   - Dual BLE Services on one server:
 *       1) Standard BLE HID Keyboard ("Noor Ring")
 *       2) Noor Ring Sync GATT Service (SYNC_RX Write + SYNC_TX Notify)
 *
 * Exact Pinout (Seeed Studio XIAO ESP32C3):
 *   - D2 / GPIO 4 : Coin vibration motor (1k ohm base resistor + 2N2222 NPN + 1N4007 flyback diode)
 *   - D3 / GPIO 5 : OLED SDA
 *   - D4 / GPIO 6 : OLED SCL
 *   - D8 / GPIO 8 : Side Button (INPUT_PULLUP) -> Next active counter + HID_KEY_RIGHT_ARROW (0x4F)
 *   - D9 / GPIO 9 : Main Thumb Button (INPUT_PULLUP) -> Short click +1 + HID_KEY_SPACE (0x2C);
 *                   Long hold >= 600ms resets active counter + HID_KEY_R (0x15)
 *                   NOTE: GPIO 9 is the ESP32C3 BOOT pin — do NOT hold while plugging in USB-C.
 *
 * Flashing Settings (Arduino IDE & ArduinoDroid):
 *   - Board:            XIAO_ESP32C3
 *   - Partition Scheme: Huge APP (3MB No OTA/1MB SPIFFS)
 *   - USB CDC On Boot:  Enabled
 *   - Upload Speed:     460800 (or 115200 on Android OTG / ArduinoDroid)
 * ============================================================================
 */

#include <Arduino.h>
#include <Wire.h>
#include <U8g2lib.h>
#include <LittleFS.h>
#include <Preferences.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEHIDDevice.h>
#include <BLESecurity.h>
#include <BLE2902.h>

// ----------------------------------------------------------------------------
// Dual OLED Display Compile-Time Switch (U8g2)
// Uncomment BENCH_OLED_091 for 0.91" 128x32 bench display.
// Leave commented for 0.42" 72x40 wearable ring display.
// ----------------------------------------------------------------------------
// #define BENCH_OLED_091

#ifdef BENCH_OLED_091
U8G2_SSD1306_128X32_UNIVISION_F_HW_I2C u8g2(U8G2_R0, U8X8_PIN_NONE);
#else
U8G2_SSD1306_72X40_ER_F_HW_I2C u8g2(U8G2_R0, U8X8_PIN_NONE);
#endif

// ----------------------------------------------------------------------------
// Pinout & Timing Constants
// ----------------------------------------------------------------------------
static constexpr uint8_t PIN_MOTOR    = 4;  // D2 / GPIO 4
static constexpr uint8_t PIN_OLED_SDA = 5;  // D3 / GPIO 5
static constexpr uint8_t PIN_OLED_SCL = 6;  // D4 / GPIO 6
static constexpr uint8_t PIN_BTN_SIDE = 8;  // D8 / GPIO 8
static constexpr uint8_t PIN_BTN_MAIN = 9;  // D9 / GPIO 9 (BOOT pin)

static constexpr uint32_t DEBOUNCE_MS       = 35;
static constexpr uint32_t LONG_HOLD_MS      = 600;
static constexpr uint32_t OLED_SLEEP_MS     = 60000UL; // 60s auto-sleep for 50mAh LiPo

// ----------------------------------------------------------------------------
// BLE HID Keyboard Constants & Noor Ring Sync GATT UUIDs
// ----------------------------------------------------------------------------
static const char* BLE_DEVICE_NAME          = "Noor Ring"; // <= 15 chars
static const char* SYNC_SERVICE_UUID        = "6e6f6f72-5269-6e67-5379-6e6300000001";
static const char* SYNC_RX_CHAR_UUID        = "6e6f6f72-5269-6e67-5379-6e6300000002";
static const char* SYNC_TX_CHAR_UUID        = "6e6f6f72-5269-6e67-5379-6e6300000003";

static constexpr uint8_t HID_KEY_SPACE       = 0x2C;
static constexpr uint8_t HID_KEY_RIGHT_ARROW = 0x4F;
static constexpr uint8_t HID_KEY_R           = 0x15;

// Sync protocol opcodes (matches mobile/src/services/ringBleSync.ts)
static constexpr uint8_t OP_QUEUE_BEGIN          = 0x01;
static constexpr uint8_t OP_QUEUE_ITEM           = 0x02;
static constexpr uint8_t OP_QUEUE_COMMIT         = 0x03;
static constexpr uint8_t OP_REQUEST_OFFLINE      = 0x04;
static constexpr uint8_t OP_OFFLINE_DELTA_ITEM   = 0x10;
static constexpr uint8_t OP_OFFLINE_SYNC_DONE    = 0x11;
static constexpr uint8_t OP_QUEUE_COMMIT_ACK     = 0x12;

// Standard USB HID Boot Keyboard Report Descriptor (Report ID 1)
static const uint8_t HID_KEYBOARD_REPORT_MAP[] = {
  0x05, 0x01,       // Usage Page (Generic Desktop)
  0x09, 0x06,       // Usage (Keyboard)
  0xA1, 0x01,       // Collection (Application)
  0x85, 0x01,       //   Report ID (1)
  0x05, 0x07,       //   Usage Page (Key Codes)
  0x19, 0xE0,       //   Usage Minimum (224)
  0x29, 0xE7,       //   Usage Maximum (231)
  0x15, 0x00,       //   Logical Minimum (0)
  0x25, 0x01,       //   Logical Maximum (1)
  0x75, 0x01,       //   Report Size (1)
  0x95, 0x08,       //   Report Count (8)
  0x81, 0x02,       //   Input (Data, Variable, Absolute) - Modifier byte
  0x95, 0x01,       //   Report Count (1)
  0x75, 0x08,       //   Report Size (8)
  0x81, 0x01,       //   Input (Constant) - Reserved byte
  0x95, 0x06,       //   Report Count (6)
  0x75, 0x08,       //   Report Size (8)
  0x15, 0x00,       //   Logical Minimum (0)
  0x25, 0x65,       //   Logical Maximum (101)
  0x05, 0x07,       //   Usage Page (Key Codes)
  0x19, 0x00,       //   Usage Minimum (0)
  0x29, 0x65,       //   Usage Maximum (101)
  0x81, 0x00,       //   Input (Data, Array) - Key array (6 keys)
  0xC0              // End Collection
};

// ----------------------------------------------------------------------------
// On-Ring Active Queue Storage (up to 100 compact records persisted in Flash)
// ----------------------------------------------------------------------------
static constexpr uint8_t MAX_RING_COUNTERS = 100;
static const char* QUEUE_FILE_PATH = "/noor_queue.bin";

struct __attribute__((packed)) RingCounterRecord {
  uint16_t lapLimit;
  uint32_t currentCount;
  uint32_t offlineDelta;
  char title[25]; // max 24 ASCII chars + null terminator
};

struct __attribute__((packed)) RingQueueBlob {
  uint32_t magic;
  uint8_t count;
  uint8_t activeIndex;
  RingCounterRecord items[MAX_RING_COUNTERS];
};

static constexpr uint32_t QUEUE_MAGIC = 0x4E525131; // "NRQ1"

static RingQueueBlob ringQueue;
static RingQueueBlob stagingQueue;
static bool stagingInProgress = false;
static bool littleFsReady = false;
static Preferences prefs;

// BLE Global Handles
static BLEServer* bleServer = nullptr;
static BLEHIDDevice* hidDevice = nullptr;
static BLECharacteristic* hidInputReport = nullptr;
static BLECharacteristic* syncRxChar = nullptr;
static BLECharacteristic* syncTxChar = nullptr;
static volatile bool bleConnected = false;
static volatile bool oledDirty = true;
static volatile bool flashSavePending = false;
static volatile bool sendOfflineDeltasPending = false;

// OLED & Button State
static uint32_t lastActivityMs = 0;
static bool oledSleeping = false;

static bool mainPrevPressed = false;
static uint32_t mainPressStartMs = 0;
static bool mainLongHoldTriggered = false;

static bool sidePrevPressed = false;
static uint32_t sideLastChangeMs = 0;

// ----------------------------------------------------------------------------
// Haptic Motor Helpers (D2 / GPIO 4)
// ----------------------------------------------------------------------------
void vibratePulse(uint16_t durationMs) {
  digitalWrite(PIN_MOTOR, HIGH);
  delay(durationMs);
  digitalWrite(PIN_MOTOR, LOW);
}

void vibrateLapComplete() {
  vibratePulse(65);
  delay(65);
  vibratePulse(95);
}

// ----------------------------------------------------------------------------
// Flash Persistence (LittleFS + Preferences metadata)
// ----------------------------------------------------------------------------
void loadDefault8Dhikr() {
  struct DefaultItem { const char* title; uint16_t limit; };
  static const DefaultItem defaults[8] = {
    {"SubhanAllah", 33},
    {"Alhamdulillah", 33},
    {"Allahu Akbar", 33},
    {"La ilaha illallah", 100},
    {"Astaghfirullah", 100},
    {"SubhanAllahi wa bihamdi", 100},
    {"Salawat upon the Prophet", 100},
    {"La hawla wa la quwwata", 33}
  };

  memset(&ringQueue, 0, sizeof(ringQueue));
  ringQueue.magic = QUEUE_MAGIC;
  ringQueue.count = 8;
  ringQueue.activeIndex = 0;

  for (uint8_t i = 0; i < 8; i++) {
    ringQueue.items[i].lapLimit = defaults[i].limit;
    ringQueue.items[i].currentCount = 0;
    ringQueue.items[i].offlineDelta = 0;
    strncpy(ringQueue.items[i].title, defaults[i].title, 24);
    ringQueue.items[i].title[24] = '\0';
  }
}

void saveQueueToFlash() {
  if (littleFsReady) {
    File f = LittleFS.open(QUEUE_FILE_PATH, FILE_WRITE);
    if (f) {
      f.write(reinterpret_cast<const uint8_t*>(&ringQueue), sizeof(ringQueue));
      f.close();
    }
  }
  prefs.begin("noor_ring", false);
  prefs.putUChar("activeIdx", ringQueue.activeIndex);
  prefs.putUChar("qCount", ringQueue.count);
  prefs.end();
}

void loadQueueFromFlash() {
  bool loaded = false;
  if (littleFsReady && LittleFS.exists(QUEUE_FILE_PATH)) {
    File f = LittleFS.open(QUEUE_FILE_PATH, FILE_READ);
    if (f && f.size() == sizeof(ringQueue)) {
      f.read(reinterpret_cast<uint8_t*>(&ringQueue), sizeof(ringQueue));
      if (ringQueue.magic == QUEUE_MAGIC &&
          ringQueue.count > 0 &&
          ringQueue.count <= MAX_RING_COUNTERS) {
        if (ringQueue.activeIndex >= ringQueue.count) {
          ringQueue.activeIndex = 0;
        }
        loaded = true;
      }
    }
    if (f) f.close();
  }

  if (!loaded) {
    loadDefault8Dhikr();
    saveQueueToFlash();
  }
}

// ----------------------------------------------------------------------------
// OLED Rendering & 60s Auto-Sleep
// ----------------------------------------------------------------------------
void wakeOled() {
  lastActivityMs = millis();
  if (oledSleeping) {
    u8g2.setPowerSave(0);
    oledSleeping = false;
  }
  oledDirty = true;
}

void renderOled() {
  if (oledSleeping || ringQueue.count == 0) {
    return;
  }

  const RingCounterRecord& rec = ringQueue.items[ringQueue.activeIndex];
  uint16_t safeLimit = rec.lapLimit == 0 ? 33 : rec.lapLimit;
  uint32_t rounds = rec.currentCount / safeLimit;
  uint32_t rem = rec.currentCount % safeLimit;
  uint32_t inLap = (rec.currentCount > 0 && rem == 0) ? safeLimit : rem;

  u8g2.clearBuffer();

#ifdef BENCH_OLED_091
  // 128x32 Bench OLED layout
  u8g2.setFont(u8g2_font_6x10_tf);
  char header[32];
  snprintf(header, sizeof(header), "%s", rec.title);
  u8g2.drawStr(0, 10, header);

  u8g2.setFont(u8g2_font_logisoso18_tn);
  char countBuf[16];
  snprintf(countBuf, sizeof(countBuf), "%lu", (unsigned long)rec.currentCount);
  u8g2.drawStr(0, 31, countBuf);

  u8g2.setFont(u8g2_font_5x8_tf);
  char metaBuf[24];
  snprintf(metaBuf, sizeof(metaBuf), "R:%lu %lu/%u",
           (unsigned long)rounds, (unsigned long)inLap, (unsigned int)safeLimit);
  u8g2.drawStr(64, 29, metaBuf);
#else
  // 72x40 Ring OLED layout
  u8g2.setFont(u8g2_font_5x8_tf);
  char shortTitle[15];
  strncpy(shortTitle, rec.title, 14);
  shortTitle[14] = '\0';
  u8g2.drawStr(0, 8, shortTitle);

  u8g2.setFont(u8g2_font_logisoso18_tn);
  char countBuf[12];
  snprintf(countBuf, sizeof(countBuf), "%lu", (unsigned long)rec.currentCount);
  u8g2.drawStr(0, 29, countBuf);

  u8g2.setFont(u8g2_font_4x6_tf);
  char footerBuf[20];
  snprintf(footerBuf, sizeof(footerBuf), "R%lu %lu/%u %s",
           (unsigned long)rounds, (unsigned long)inLap,
           (unsigned int)safeLimit, bleConnected ? "BT" : "--");
  u8g2.drawStr(0, 39, footerBuf);
#endif

  u8g2.sendBuffer();
  oledDirty = false;
}

// ----------------------------------------------------------------------------
// Native BLE HID Key Press Sender
// ----------------------------------------------------------------------------
void sendHidKeyStroke(uint8_t keyCode) {
  if (!bleConnected || !hidInputReport) {
    return;
  }
  uint8_t pressReport[8]   = {0x00, 0x00, keyCode, 0x00, 0x00, 0x00, 0x00, 0x00};
  uint8_t releaseReport[8] = {0x00, 0x00, 0x00,    0x00, 0x00, 0x00, 0x00, 0x00};

  hidInputReport->setValue(pressReport, sizeof(pressReport));
  hidInputReport->notify();
  delay(12);
  hidInputReport->setValue(releaseReport, sizeof(releaseReport));
  hidInputReport->notify();
}

// ----------------------------------------------------------------------------
// Two-Way BLE GATT Queue Sync Notifications (Ring -> App)
// ----------------------------------------------------------------------------
void flushOfflineDeltasToApp() {
  if (!bleConnected || !syncTxChar) {
    return;
  }

  for (uint8_t i = 0; i < ringQueue.count; i++) {
    uint32_t delta = ringQueue.items[i].offlineDelta;
    if (delta > 0) {
      uint8_t frame[7];
      frame[0] = OP_OFFLINE_DELTA_ITEM;
      frame[1] = i;
      frame[2] = ringQueue.activeIndex;
      frame[3] = (uint8_t)(delta & 0xFF);
      frame[4] = (uint8_t)((delta >> 8) & 0xFF);
      frame[5] = (uint8_t)((delta >> 16) & 0xFF);
      frame[6] = (uint8_t)((delta >> 24) & 0xFF);
      syncTxChar->setValue(frame, sizeof(frame));
      syncTxChar->notify();
      delay(15);
      ringQueue.items[i].offlineDelta = 0;
    }
  }

  uint8_t doneFrame[3] = {
    OP_OFFLINE_SYNC_DONE,
    ringQueue.activeIndex,
    ringQueue.count
  };
  syncTxChar->setValue(doneFrame, sizeof(doneFrame));
  syncTxChar->notify();
  flashSavePending = true;
}

void sendQueueCommitAck() {
  if (!bleConnected || !syncTxChar) {
    return;
  }
  uint8_t ack[3] = {
    OP_QUEUE_COMMIT_ACK,
    ringQueue.activeIndex,
    ringQueue.count
  };
  syncTxChar->setValue(ack, sizeof(ack));
  syncTxChar->notify();
}

// ----------------------------------------------------------------------------
// BLE Server & GATT Sync Callbacks
// ----------------------------------------------------------------------------
class NoorServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer* pServer) override {
    bleConnected = true;
    wakeOled();
  }

  void onDisconnect(BLEServer* pServer) override {
    bleConnected = false;
    oledDirty = true;
    BLEDevice::startAdvertising();
  }
};

class SyncRxCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* pCharacteristic) override {
    String value = pCharacteristic->getValue();
    size_t len = value.length();
    if (len == 0) return;

    const uint8_t* data = reinterpret_cast<const uint8_t*>(value.c_str());
    uint8_t opcode = data[0];

    if (opcode == OP_QUEUE_BEGIN && len >= 3) {
      uint8_t total = data[1];
      uint8_t activeIdx = data[2];
      if (total == 0 || total > MAX_RING_COUNTERS) return;

      memset(&stagingQueue, 0, sizeof(stagingQueue));
      stagingQueue.magic = QUEUE_MAGIC;
      stagingQueue.count = total;
      stagingQueue.activeIndex = activeIdx < total ? activeIdx : 0;
      stagingInProgress = true;
      return;
    }

    if (opcode == OP_QUEUE_ITEM && stagingInProgress && len >= 8) {
      uint8_t idx = data[1];
      if (idx >= stagingQueue.count) return;

      uint16_t lapLimit = (uint16_t)data[2] | ((uint16_t)data[3] << 8);
      uint32_t currentCount =
        (uint32_t)data[4] |
        ((uint32_t)data[5] << 8) |
        ((uint32_t)data[6] << 16) |
        ((uint32_t)data[7] << 24);

      RingCounterRecord& rec = stagingQueue.items[idx];
      rec.lapLimit = lapLimit == 0 ? 33 : lapLimit;
      rec.currentCount = currentCount;
      rec.offlineDelta = 0;

      size_t titleLen = len - 8;
      if (titleLen > 24) titleLen = 24;
      memcpy(rec.title, data + 8, titleLen);
      rec.title[titleLen] = '\0';
      return;
    }

    if (opcode == OP_QUEUE_COMMIT && stagingInProgress) {
      memcpy(&ringQueue, &stagingQueue, sizeof(ringQueue));
      stagingInProgress = false;
      flashSavePending = true;
      wakeOled();
      sendQueueCommitAck();
      return;
    }

    if (opcode == OP_REQUEST_OFFLINE) {
      sendOfflineDeltasPending = true;
      return;
    }
  }
};

// ----------------------------------------------------------------------------
// Native ESP32 Core 3.3.x Dual-Service BLE Initialization
// ----------------------------------------------------------------------------
void initDualBleServices() {
  BLEDevice::init(BLE_DEVICE_NAME);
  BLEDevice::setMTU(185);

  // Mandatory native ESP32 Core 3.3.x bonding security (NO setEncryptionLevel)
  BLESecurity* security = new BLESecurity();
  security->setAuthenticationMode(ESP_LE_AUTH_BOND);
  security->setCapability(ESP_IO_CAP_NONE);
  security->setInitEncryptionKey(ESP_BLE_ENC_KEY_MASK | ESP_BLE_ID_KEY_MASK);
  security->setRespEncryptionKey(ESP_BLE_ENC_KEY_MASK | ESP_BLE_ID_KEY_MASK);

  bleServer = BLEDevice::createServer();
  bleServer->setCallbacks(new NoorServerCallbacks());

  // Service 1: Standard BLE HID Keyboard
  hidDevice = new BLEHIDDevice(bleServer);
  hidInputReport = hidDevice->inputReport(1);
  hidDevice->manufacturer()->setValue("Noor Tasbih");
  hidDevice->pnp(0x02, 0x05AC, 0x820A, 0x0100);
  hidDevice->hidInfo(0x00, 0x01);
  hidDevice->reportMap(
    const_cast<uint8_t*>(HID_KEYBOARD_REPORT_MAP),
    sizeof(HID_KEYBOARD_REPORT_MAP)
  );
  hidDevice->startServices();
  hidDevice->setBatteryLevel(100);

  // Service 2: Custom Noor Ring Sync GATT Service
  BLEService* syncService = bleServer->createService(SYNC_SERVICE_UUID);

  syncRxChar = syncService->createCharacteristic(
    SYNC_RX_CHAR_UUID,
    BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR
  );
  syncRxChar->setCallbacks(new SyncRxCallbacks());

  syncTxChar = syncService->createCharacteristic(
    SYNC_TX_CHAR_UUID,
    BLECharacteristic::PROPERTY_NOTIFY
  );
  syncTxChar->addDescriptor(new BLE2902());

  syncService->start();

  BLEAdvertising* advertising = BLEDevice::getAdvertising();
  advertising->setAppearance(HID_KEYBOARD);
  advertising->addServiceUUID(hidDevice->hidService()->getUUID());
  advertising->addServiceUUID(SYNC_SERVICE_UUID);
  advertising->setScanResponse(true);
  advertising->start();
}

// ----------------------------------------------------------------------------
// Button Handlers
// ----------------------------------------------------------------------------
void handleMainShortClick() {
  wakeOled();
  RingCounterRecord& rec = ringQueue.items[ringQueue.activeIndex];
  rec.currentCount += 1;
  if (!bleConnected) {
    rec.offlineDelta += 1;
  }

  uint16_t safeLimit = rec.lapLimit == 0 ? 33 : rec.lapLimit;
  if (rec.currentCount % safeLimit == 0) {
    vibrateLapComplete();
  } else {
    vibratePulse(22);
  }

  sendHidKeyStroke(HID_KEY_SPACE);
  flashSavePending = true;
  oledDirty = true;
}

void handleMainLongReset() {
  wakeOled();
  RingCounterRecord& rec = ringQueue.items[ringQueue.activeIndex];
  rec.currentCount = 0;
  vibratePulse(80);
  sendHidKeyStroke(HID_KEY_R);
  flashSavePending = true;
  oledDirty = true;
}

void handleSideNextCounter() {
  wakeOled();
  if (ringQueue.count > 0) {
    ringQueue.activeIndex = (ringQueue.activeIndex + 1) % ringQueue.count;
  }
  vibratePulse(16);
  sendHidKeyStroke(HID_KEY_RIGHT_ARROW);
  flashSavePending = true;
  oledDirty = true;
}

void pollButtons() {
  uint32_t now = millis();

  // Main Thumb Button (D9 / GPIO 9) — Short click (+1) / Long hold >= 600ms (Reset)
  bool mainPressed = (digitalRead(PIN_BTN_MAIN) == LOW);
  if (mainPressed && !mainPrevPressed) {
    mainPressStartMs = now;
    mainLongHoldTriggered = false;
  } else if (mainPressed && mainPrevPressed) {
    if (!mainLongHoldTriggered && (now - mainPressStartMs >= LONG_HOLD_MS)) {
      mainLongHoldTriggered = true;
      handleMainLongReset();
    }
  } else if (!mainPressed && mainPrevPressed) {
    if (!mainLongHoldTriggered && (now - mainPressStartMs >= DEBOUNCE_MS)) {
      handleMainShortClick();
    }
  }
  mainPrevPressed = mainPressed;

  // Side Button (D8 / GPIO 8) — Step Next Active Counter
  bool sidePressed = (digitalRead(PIN_BTN_SIDE) == LOW);
  if (sidePressed != sidePrevPressed && (now - sideLastChangeMs >= DEBOUNCE_MS)) {
    sideLastChangeMs = now;
    sidePrevPressed = sidePressed;
    if (sidePressed) {
      handleSideNextCounter();
    }
  }
}

// ----------------------------------------------------------------------------
// Arduino Setup & Loop
// ----------------------------------------------------------------------------
void setup() {
  pinMode(PIN_MOTOR, OUTPUT);
  digitalWrite(PIN_MOTOR, LOW);

  pinMode(PIN_BTN_SIDE, INPUT_PULLUP);
  pinMode(PIN_BTN_MAIN, INPUT_PULLUP);

  Wire.begin(PIN_OLED_SDA, PIN_OLED_SCL);
  u8g2.begin();
  u8g2.setContrast(180);

  littleFsReady = LittleFS.begin(true);
  loadQueueFromFlash();

  initDualBleServices();

  lastActivityMs = millis();
  oledDirty = true;
  renderOled();
}

void loop() {
  pollButtons();

  if (sendOfflineDeltasPending) {
    sendOfflineDeltasPending = false;
    flushOfflineDeltasToApp();
  }

  if (flashSavePending) {
    flashSavePending = false;
    saveQueueToFlash();
  }

  if (oledDirty && !oledSleeping) {
    renderOled();
  }

  // Auto-sleep OLED after 60s inactivity to conserve 50mAh LiPo battery
  if (!oledSleeping && (millis() - lastActivityMs >= OLED_SLEEP_MS)) {
    u8g2.setPowerSave(1);
    oledSleeping = true;
  }

  delay(5);
}
