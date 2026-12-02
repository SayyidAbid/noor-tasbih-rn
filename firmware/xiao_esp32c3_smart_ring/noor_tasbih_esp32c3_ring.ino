/*
 * ============================================================================
 * Noor Tasbih — Seeed Studio XIAO ESP32C3 Smart Display Ring Firmware
 * ============================================================================
 * Architecture: Pure Custom BLE GATT ("Noor Ring") — Zero BLE HID Keyboard
 *   - 100% sandboxed to the Noor Tasbih app (never types spaces/r into other apps
 *     and never hides the Android soft keyboard).
 *   - Mandatory BLE Stack: ESP32 Arduino Core 3.3.x Native BLE ONLY
 *       Headers: <BLEDevice.h>, <BLEServer.h>, <BLEUtils.h>, <BLE2902.h>
 *   - Custom Noor Ring Sync GATT Service:
 *       Service : 6e6f6f72-5269-6e67-5379-6e6300000001
 *       SYNC_RX : 6e6f6f72-5269-6e67-5379-6e6300000002 (Write / Write NR: App -> Ring)
 *       SYNC_TX : 6e6f6f72-5269-6e67-5379-6e6300000003 (Notify: Ring -> App)
 *   - MTU: 512 bytes (BLEDevice::setMTU(512))
 *   - Live Button Events over SYNC_TX when connected:
 *       0x20 = +1 Increment (D9 short click)
 *       0x21 = Next Counter (D8 press)
 *       0x22 = Reset Counter (D9 long hold >= 600ms)
 *   - Offline counts buffered in LittleFS Flash when disconnected and flushed on reconnect.
 *   - Verbose Serial logging at 115200 baud for bench verification without an OLED.
 *
 * Exact Pinout (Seeed Studio XIAO ESP32C3):
 *   - D2 / GPIO 4 : Coin vibration motor (1k ohm base resistor + 2N2222 NPN + 1N4007 flyback diode)
 *   - D3 / GPIO 5 : OLED SDA
 *   - D4 / GPIO 6 : OLED SCL
 *   - D8 / GPIO 8 : Side Button (INPUT_PULLUP) -> Next active counter + live GATT 0x21
 *   - D9 / GPIO 9 : Main Thumb Button (INPUT_PULLUP) -> Short click +1 (0x20);
 *                   Long hold >= 600ms resets active counter (0x22)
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
#include <BLEUtils.h>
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

static constexpr uint32_t DEBOUNCE_MS   = 35;
static constexpr uint32_t LONG_HOLD_MS  = 600;
static constexpr uint32_t OLED_SLEEP_MS = 60000UL; // 60s auto-sleep for 50mAh LiPo

// ----------------------------------------------------------------------------
// Pure Custom BLE GATT Constants (Matches mobile/src/services/ringBleSync.ts)
// ----------------------------------------------------------------------------
static const char* BLE_DEVICE_NAME   = "Noor Ring";
static const char* SYNC_SERVICE_UUID = "6e6f6f72-5269-6e67-5379-6e6300000001";
static const char* SYNC_RX_CHAR_UUID = "6e6f6f72-5269-6e67-5379-6e6300000002";
static const char* SYNC_TX_CHAR_UUID = "6e6f6f72-5269-6e67-5379-6e6300000003";

// App -> Ring opcodes (SYNC_RX)
static constexpr uint8_t OP_QUEUE_BEGIN        = 0x01;
static constexpr uint8_t OP_QUEUE_ITEM         = 0x02;
static constexpr uint8_t OP_QUEUE_COMMIT       = 0x03;
static constexpr uint8_t OP_REQUEST_OFFLINE    = 0x04;

// Ring -> App opcodes (SYNC_TX Notify)
static constexpr uint8_t OP_OFFLINE_DELTA_ITEM = 0x10;
static constexpr uint8_t OP_OFFLINE_SYNC_DONE  = 0x11;
static constexpr uint8_t OP_QUEUE_COMMIT_ACK   = 0x12;
static constexpr uint8_t OP_LIVE_BTN_INCREMENT = 0x20;
static constexpr uint8_t OP_LIVE_BTN_NEXT      = 0x21;
static constexpr uint8_t OP_LIVE_BTN_RESET     = 0x22;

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
static BLECharacteristic* syncRxChar = nullptr;
static BLECharacteristic* syncTxChar = nullptr;
static volatile bool bleConnected = false;
static volatile bool oledDirty = true;
static volatile bool flashSavePending = false;
static volatile bool sendOfflineDeltasPending = false;
static volatile bool logReceivedQueuePending = false;

// OLED & Button State
static uint32_t lastActivityMs = 0;
static bool oledSleeping = false;

static bool mainPrevPressed = false;
static uint32_t mainPressStartMs = 0;
static bool mainLongHoldTriggered = false;

static bool sidePrevPressed = false;
static uint32_t sideLastChangeMs = 0;

// ----------------------------------------------------------------------------
// Serial Logging Helpers (115200 baud — verify queue & taps without OLED)
// ----------------------------------------------------------------------------
void logQueueTableToSerial(const char* header) {
  Serial.println("============================================================");
  Serial.printf("[Noor Ring] %s (total=%u, activeIndex=%u)\n",
                header, ringQueue.count, ringQueue.activeIndex);
  for (uint8_t i = 0; i < ringQueue.count; i++) {
    const RingCounterRecord& rec = ringQueue.items[i];
    Serial.printf("  %s [%02u] %-24s | count=%lu | limit=%u | offlineDelta=%lu\n",
                  (i == ringQueue.activeIndex) ? ">>" : "  ",
                  i,
                  rec.title,
                  (unsigned long)rec.currentCount,
                  (unsigned int)rec.lapLimit,
                  (unsigned long)rec.offlineDelta);
  }
  Serial.println("============================================================");
}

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
// Pure Custom BLE GATT Notifications (Ring -> App over SYNC_TX)
// ----------------------------------------------------------------------------
void sendLiveButtonEvent(uint8_t opcode, uint8_t index, uint32_t currentCount) {
  if (!bleConnected || !syncTxChar) {
    return;
  }

  if (opcode == OP_LIVE_BTN_RESET) {
    uint8_t frame[2] = {OP_LIVE_BTN_RESET, index};
    syncTxChar->setValue(frame, sizeof(frame));
    syncTxChar->notify();
    return;
  }

  uint8_t frame[6];
  frame[0] = opcode;
  frame[1] = index;
  frame[2] = (uint8_t)(currentCount & 0xFF);
  frame[3] = (uint8_t)((currentCount >> 8) & 0xFF);
  frame[4] = (uint8_t)((currentCount >> 16) & 0xFF);
  frame[5] = (uint8_t)((currentCount >> 24) & 0xFF);
  syncTxChar->setValue(frame, sizeof(frame));
  syncTxChar->notify();
}

void flushOfflineDeltasToApp() {
  if (!bleConnected || !syncTxChar) {
    return;
  }

  uint8_t sentCount = 0;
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

      Serial.printf("[Noor Ring] Flushed offline delta: [%02u] %s (+%lu)\n",
                    i, ringQueue.items[i].title, (unsigned long)delta);
      ringQueue.items[i].offlineDelta = 0;
      sentCount += 1;
    }
  }

  uint8_t doneFrame[3] = {
    OP_OFFLINE_SYNC_DONE,
    ringQueue.activeIndex,
    ringQueue.count
  };
  syncTxChar->setValue(doneFrame, sizeof(doneFrame));
  syncTxChar->notify();

  Serial.printf("[Noor Ring] Offline sync done (%u delta entries flushed, activeIndex=%u)\n",
                sentCount, ringQueue.activeIndex);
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
// BLE Server & Custom GATT Sync Callbacks
// ----------------------------------------------------------------------------
class NoorServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer* pServer) override {
    bleConnected = true;
    wakeOled();
    Serial.println("[Noor Ring] BLE GATT client connected (Noor Tasbih app)");
  }

  void onDisconnect(BLEServer* pServer) override {
    bleConnected = false;
    oledDirty = true;
    Serial.println("[Noor Ring] BLE GATT client disconnected — restarting advertising");
    BLEDevice::startAdvertising();
  }
};

class SyncRxCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* pCharacteristic) override {
    // ESP32 Arduino Core 3.3.x returns Arduino String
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
      Serial.printf("[Noor Ring] Receiving counter queue: total=%u, activeIndex=%u\n",
                    total, stagingQueue.activeIndex);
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
      logReceivedQueuePending = true;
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
// Pure Custom BLE GATT Initialization (ESP32 Core 3.3.x Native Only)
// ----------------------------------------------------------------------------
void initPureGattService() {
  BLEDevice::init(BLE_DEVICE_NAME);
  BLEDevice::setMTU(512);

  bleServer = BLEDevice::createServer();
  bleServer->setCallbacks(new NoorServerCallbacks());

  // Advertise ONLY the custom Noor Ring Sync GATT Service (no HID keyboard!)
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
  advertising->addServiceUUID(SYNC_SERVICE_UUID);
  advertising->setScanResponse(true);
  advertising->setMinPreferred(0x06); // Helps fast BLE connection intervals
  advertising->setMaxPreferred(0x12);
  BLEDevice::startAdvertising();

  Serial.printf("[Noor Ring] Advertising Pure Custom GATT as \"%s\" (MTU=512)\n",
                BLE_DEVICE_NAME);
  Serial.printf("[Noor Ring] Service UUID: %s\n", SYNC_SERVICE_UUID);
}

// ----------------------------------------------------------------------------
// Button Handlers (Live GATT Notify when connected, Flash buffer when offline)
// ----------------------------------------------------------------------------
void handleMainShortClick() {
  wakeOled();
  RingCounterRecord& rec = ringQueue.items[ringQueue.activeIndex];
  rec.currentCount += 1;

  uint16_t safeLimit = rec.lapLimit == 0 ? 33 : rec.lapLimit;
  if (rec.currentCount % safeLimit == 0) {
    vibrateLapComplete();
  } else {
    vibratePulse(22);
  }

  if (bleConnected) {
    sendLiveButtonEvent(OP_LIVE_BTN_INCREMENT, ringQueue.activeIndex, rec.currentCount);
    Serial.printf("[Noor Ring] D9 SHORT CLICK (+1 LIVE GATT) -> [%02u] %s | count=%lu / %u\n",
                  ringQueue.activeIndex, rec.title,
                  (unsigned long)rec.currentCount, (unsigned int)safeLimit);
  } else {
    rec.offlineDelta += 1;
    Serial.printf("[Noor Ring] D9 SHORT CLICK (+1 OFFLINE FLASH) -> [%02u] %s | count=%lu / %u (offlineDelta=%lu)\n",
                  ringQueue.activeIndex, rec.title,
                  (unsigned long)rec.currentCount, (unsigned int)safeLimit,
                  (unsigned long)rec.offlineDelta);
  }

  flashSavePending = true;
  oledDirty = true;
}

void handleMainLongReset() {
  wakeOled();
  RingCounterRecord& rec = ringQueue.items[ringQueue.activeIndex];
  rec.currentCount = 0;
  vibratePulse(80);

  if (bleConnected) {
    sendLiveButtonEvent(OP_LIVE_BTN_RESET, ringQueue.activeIndex, 0);
    Serial.printf("[Noor Ring] D9 LONG HOLD (RESET LIVE GATT) -> [%02u] %s | count=0\n",
                  ringQueue.activeIndex, rec.title);
  } else {
    Serial.printf("[Noor Ring] D9 LONG HOLD (RESET OFFLINE) -> [%02u] %s | count=0\n",
                  ringQueue.activeIndex, rec.title);
  }

  flashSavePending = true;
  oledDirty = true;
}

void handleSideNextCounter() {
  wakeOled();
  if (ringQueue.count > 0) {
    ringQueue.activeIndex = (ringQueue.activeIndex + 1) % ringQueue.count;
  }
  const RingCounterRecord& rec = ringQueue.items[ringQueue.activeIndex];
  vibratePulse(16);

  if (bleConnected) {
    sendLiveButtonEvent(OP_LIVE_BTN_NEXT, ringQueue.activeIndex, rec.currentCount);
    Serial.printf("[Noor Ring] D8 SIDE CLICK (NEXT LIVE GATT) -> [%02u] %s | count=%lu / %u\n",
                  ringQueue.activeIndex, rec.title,
                  (unsigned long)rec.currentCount, (unsigned int)rec.lapLimit);
  } else {
    Serial.printf("[Noor Ring] D8 SIDE CLICK (NEXT OFFLINE) -> [%02u] %s | count=%lu / %u\n",
                  ringQueue.activeIndex, rec.title,
                  (unsigned long)rec.currentCount, (unsigned int)rec.lapLimit);
  }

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
  Serial.begin(115200);
  delay(200);
  Serial.println();
  Serial.println("[Noor Ring] Booting XIAO ESP32C3 Smart Display Ring (Pure Custom BLE GATT)...");

  pinMode(PIN_MOTOR, OUTPUT);
  digitalWrite(PIN_MOTOR, LOW);

  pinMode(PIN_BTN_SIDE, INPUT_PULLUP);
  pinMode(PIN_BTN_MAIN, INPUT_PULLUP);

  Wire.begin(PIN_OLED_SDA, PIN_OLED_SCL);
  u8g2.begin();
  u8g2.setContrast(180);

  littleFsReady = LittleFS.begin(true);
  Serial.printf("[Noor Ring] LittleFS Flash: %s\n", littleFsReady ? "READY" : "FALLBACK_RAM");
  loadQueueFromFlash();
  logQueueTableToSerial("Loaded Counter Queue from Flash");

  initPureGattService();

  lastActivityMs = millis();
  oledDirty = true;
  renderOled();
}

void loop() {
  pollButtons();

  if (logReceivedQueuePending) {
    logReceivedQueuePending = false;
    logQueueTableToSerial("Synced New Counter Queue from Noor Tasbih App");
  }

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
