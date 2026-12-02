/*
 * ============================================================================
 * Noor Tasbih — Seeed Studio XIAO ESP32S3 Neck Bio-Sensor Firmware
 * ============================================================================
 * Mandatory BLE Stack: ESP32 Arduino Core 3.3.x Native BLE ONLY
 *   - Headers: <BLEDevice.h>, <BLEServer.h>, <BLEHIDDevice.h>, <BLESecurity.h>
 *   - Security: ESP_LE_AUTH_BOND + ESP_IO_CAP_NONE +
 *               ESP_BLE_ENC_KEY_MASK | ESP_BLE_ID_KEY_MASK
 *
 * Sensor Front-End (GPIO 2, 1000 Hz ADC Sampling):
 *   - Option A (Default): Dry Piezo Neck Sticker
 *       (1M ohm bias resistor + 3.3V Zener protection clamp; analog front-end 50–1200 Hz)
 *   - Option B: Surface EMG (MyoWare 2.0; bandpass 20–450 Hz)
 *
 * On-Chip Recognition:
 *   - 3-sample user-trained On-Chip DTW (Dynamic Time Warping) template matcher
 *   - Compact 128-byte signature vector per Dhikr (syncable with MongoDB BioSignatureTemplate)
 *   - Emits HID_KEY_SPACE (0x2C) on each matched Dhikr vocalization / throat vibration
 * ============================================================================
 */

#include <Arduino.h>
#include <Preferences.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEHIDDevice.h>
#include <BLESecurity.h>

// Comment out SENSOR_MODE_PIEZO to compile for Surface EMG (MyoWare 2.0, 20–450 Hz)
#define SENSOR_MODE_PIEZO

static constexpr uint8_t PIN_BIO_ADC        = 2;    // GPIO 2 (1000 Hz ADC)
static constexpr uint8_t PIN_TRAIN_BTN      = 3;    // Optional training trigger button (INPUT_PULLUP)
static constexpr uint32_t SAMPLE_RATE_HZ    = 1000; // 1000 Hz ADC sampling
static constexpr uint32_t SAMPLE_PERIOD_US  = 1000000UL / SAMPLE_RATE_HZ;

static constexpr size_t DTW_TEMPLATE_BYTES  = 128;  // 128 bytes per Dhikr signature
static constexpr uint8_t TRAINING_SAMPLES   = 3;    // 3-sample averaged DTW template
static constexpr uint8_t DTW_BAND_RADIUS    = 14;   // Sakoe-Chiba warping band

static constexpr uint8_t HID_KEY_SPACE      = 0x2C;
static const char* BLE_BIO_DEVICE_NAME      = "Noor Bio";

// Standard USB HID Boot Keyboard Report Descriptor (Report ID 1)
static const uint8_t HID_KEYBOARD_REPORT_MAP[] = {
  0x05, 0x01, 0x09, 0x06, 0xA1, 0x01,
  0x85, 0x01,
  0x05, 0x07, 0x19, 0xE0, 0x29, 0xE7,
  0x15, 0x00, 0x25, 0x01, 0x75, 0x01, 0x95, 0x08, 0x81, 0x02,
  0x95, 0x01, 0x75, 0x08, 0x81, 0x01,
  0x95, 0x06, 0x75, 0x08, 0x15, 0x00, 0x25, 0x65,
  0x05, 0x07, 0x19, 0x00, 0x29, 0x65, 0x81, 0x00,
  0xC0
};

// Bandpass filter tuning constants (discrete 1st-order HP + LP cascade at 1000 Hz)
#ifdef SENSOR_MODE_PIEZO
// Dry Piezo Neck Sticker (50–1200 Hz hardware front-end; 50 Hz digital HPF)
static constexpr float HP_ALPHA           = 0.76f;
static constexpr float LP_ALPHA           = 0.85f;
static constexpr float ACTIVITY_THRESHOLD = 42.0f;
static constexpr float DTW_MATCH_LIMIT    = 26.0f;
#else
// Surface EMG (MyoWare 2.0, 20–450 Hz bandpass)
static constexpr float HP_ALPHA           = 0.88f;
static constexpr float LP_ALPHA           = 0.72f;
static constexpr float ACTIVITY_THRESHOLD = 28.0f;
static constexpr float DTW_MATCH_LIMIT    = 28.0f;
#endif

static constexpr uint32_t WINDOW_MS          = 640; // 640ms -> 128 frames @ 5ms/frame
static constexpr uint8_t SAMPLES_PER_FRAME   = 5;   // 5 samples * 128 frames = 640 samples
static constexpr uint32_t REFRACTORY_MS      = 350;

// BLE Handles
static BLEServer* bleServer = nullptr;
static BLEHIDDevice* hidDevice = nullptr;
static BLECharacteristic* hidInputReport = nullptr;
static volatile bool bleConnected = false;

// DSP & DTW State
static Preferences prefs;
static uint8_t trainedTemplate[DTW_TEMPLATE_BYTES];
static bool hasTrainedTemplate = false;

static bool trainingMode = false;
static uint8_t trainingCaptured = 0;
static uint16_t trainingAccumulator[DTW_TEMPLATE_BYTES];

static float dcBaseline = 2048.0f;
static float prevInput = 0.0f;
static float hpOutput = 0.0f;
static float lpOutput = 0.0f;

static bool capturingWindow = false;
static uint8_t captureBuffer[DTW_TEMPLATE_BYTES];
static uint16_t frameIndex = 0;
static uint8_t frameSampleCount = 0;
static float frameEnergySum = 0.0f;
static uint32_t lastTriggerMs = 0;
static uint32_t nextSampleMicros = 0;

// ----------------------------------------------------------------------------
// BLE Callbacks & Native Core 3.3.x HID Setup
// ----------------------------------------------------------------------------
class BioServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer* pServer) override {
    bleConnected = true;
  }

  void onDisconnect(BLEServer* pServer) override {
    bleConnected = false;
    BLEDevice::startAdvertising();
  }
};

void sendHidSpace() {
  if (!bleConnected || !hidInputReport) {
    return;
  }
  uint8_t pressReport[8]   = {0x00, 0x00, HID_KEY_SPACE, 0x00, 0x00, 0x00, 0x00, 0x00};
  uint8_t releaseReport[8] = {0x00, 0x00, 0x00,          0x00, 0x00, 0x00, 0x00, 0x00};

  hidInputReport->setValue(pressReport, sizeof(pressReport));
  hidInputReport->notify();
  delay(12);
  hidInputReport->setValue(releaseReport, sizeof(releaseReport));
  hidInputReport->notify();
}

void initBleHid() {
  BLEDevice::init(BLE_BIO_DEVICE_NAME);

  BLESecurity* security = new BLESecurity();
  security->setAuthenticationMode(ESP_LE_AUTH_BOND);
  security->setCapability(ESP_IO_CAP_NONE);
  security->setInitEncryptionKey(ESP_BLE_ENC_KEY_MASK | ESP_BLE_ID_KEY_MASK);
  security->setRespEncryptionKey(ESP_BLE_ENC_KEY_MASK | ESP_BLE_ID_KEY_MASK);

  bleServer = BLEDevice::createServer();
  bleServer->setCallbacks(new BioServerCallbacks());

  hidDevice = new BLEHIDDevice(bleServer);
  hidInputReport = hidDevice->inputReport(1);
  hidDevice->manufacturer()->setValue("Noor Tasbih");
  hidDevice->pnp(0x02, 0x05AC, 0x820B, 0x0100);
  hidDevice->hidInfo(0x00, 0x01);
  hidDevice->reportMap(
    const_cast<uint8_t*>(HID_KEYBOARD_REPORT_MAP),
    sizeof(HID_KEYBOARD_REPORT_MAP)
  );
  hidDevice->startServices();
  hidDevice->setBatteryLevel(100);

  BLEAdvertising* advertising = BLEDevice::getAdvertising();
  advertising->setAppearance(HID_KEYBOARD);
  advertising->addServiceUUID(hidDevice->hidService()->getUUID());
  advertising->setScanResponse(true);
  advertising->start();
}

// ----------------------------------------------------------------------------
// 128-Byte Template Normalization, NVS Storage & Banded On-Chip DTW Matcher
// ----------------------------------------------------------------------------
void normalizeVector128(uint8_t* vec) {
  uint8_t maxVal = 1;
  for (size_t i = 0; i < DTW_TEMPLATE_BYTES; i++) {
    if (vec[i] > maxVal) maxVal = vec[i];
  }
  for (size_t i = 0; i < DTW_TEMPLATE_BYTES; i++) {
    vec[i] = (uint8_t)(((uint16_t)vec[i] * 255U) / maxVal);
  }
}

float computeBandedDtwDistance(const uint8_t* a, const uint8_t* b) {
  static float prevRow[DTW_TEMPLATE_BYTES + 1];
  static float currRow[DTW_TEMPLATE_BYTES + 1];
  const float INF = 1e9f;

  for (size_t j = 0; j <= DTW_TEMPLATE_BYTES; j++) {
    prevRow[j] = INF;
  }
  prevRow[0] = 0.0f;

  for (size_t i = 1; i <= DTW_TEMPLATE_BYTES; i++) {
    for (size_t j = 0; j <= DTW_TEMPLATE_BYTES; j++) {
      currRow[j] = INF;
    }

    size_t jStart = (i > DTW_BAND_RADIUS) ? (i - DTW_BAND_RADIUS) : 1;
    size_t jEnd = i + DTW_BAND_RADIUS;
    if (jEnd > DTW_TEMPLATE_BYTES) jEnd = DTW_TEMPLATE_BYTES;

    for (size_t j = jStart; j <= jEnd; j++) {
      float cost = fabsf((float)a[i - 1] - (float)b[j - 1]);
      float bestPrev = prevRow[j];
      if (currRow[j - 1] < bestPrev) bestPrev = currRow[j - 1];
      if (prevRow[j - 1] < bestPrev) bestPrev = prevRow[j - 1];
      currRow[j] = cost + bestPrev;
    }

    memcpy(prevRow, currRow, sizeof(prevRow));
  }

  return prevRow[DTW_TEMPLATE_BYTES] / (float)DTW_TEMPLATE_BYTES;
}

void saveTemplateToFlash() {
  prefs.begin("noor_bio", false);
  prefs.putBytes("dtw128", trainedTemplate, DTW_TEMPLATE_BYTES);
  prefs.putBool("valid", true);
  prefs.end();
}

void loadTemplateFromFlash() {
  prefs.begin("noor_bio", true);
  bool valid = prefs.getBool("valid", false);
  if (valid && prefs.getBytesLength("dtw128") == DTW_TEMPLATE_BYTES) {
    prefs.getBytes("dtw128", trainedTemplate, DTW_TEMPLATE_BYTES);
    hasTrainedTemplate = true;
  }
  prefs.end();
}

void startThreeSampleTraining() {
  trainingMode = true;
  trainingCaptured = 0;
  memset(trainingAccumulator, 0, sizeof(trainingAccumulator));
  Serial.println("BIO: Training started. Recite target Dhikr 3 times.");
}

void processCompletedWindow() {
  normalizeVector128(captureBuffer);

  if (trainingMode) {
    for (size_t i = 0; i < DTW_TEMPLATE_BYTES; i++) {
      trainingAccumulator[i] += captureBuffer[i];
    }
    trainingCaptured += 1;
    Serial.printf("BIO: Captured training sample %u / %u\n",
                  trainingCaptured, TRAINING_SAMPLES);

    if (trainingCaptured >= TRAINING_SAMPLES) {
      for (size_t i = 0; i < DTW_TEMPLATE_BYTES; i++) {
        trainedTemplate[i] = (uint8_t)(trainingAccumulator[i] / TRAINING_SAMPLES);
      }
      normalizeVector128(trainedTemplate);
      saveTemplateToFlash();
      hasTrainedTemplate = true;
      trainingMode = false;
      Serial.println("BIO: 128-byte DTW template saved to flash.");
    }
    lastTriggerMs = millis();
    return;
  }

  if (!hasTrainedTemplate) {
    return;
  }

  float dtwDist = computeBandedDtwDistance(captureBuffer, trainedTemplate);
  if (dtwDist <= DTW_MATCH_LIMIT) {
    lastTriggerMs = millis();
    sendHidSpace();
    Serial.printf("BIO: Matched Dhikr (DTW=%.2f) -> HID_KEY_SPACE (0x2C)\n", dtwDist);
  }
}

// ----------------------------------------------------------------------------
// 1000 Hz ADC Acquisition & Digital Bandpass Envelope Extractor
// ----------------------------------------------------------------------------
void sampleAdc1000Hz() {
  int raw = analogRead(PIN_BIO_ADC);

  // Slow DC baseline tracking
  dcBaseline = 0.995f * dcBaseline + 0.005f * (float)raw;
  float centered = (float)raw - dcBaseline;

  // High-pass + Low-pass digital bandpass filter
  hpOutput = HP_ALPHA * (hpOutput + centered - prevInput);
  prevInput = centered;
  lpOutput = lpOutput + LP_ALPHA * (hpOutput - lpOutput);
  float magnitude = fabsf(lpOutput);

  uint32_t nowMs = millis();
  if (!capturingWindow) {
    if (magnitude >= ACTIVITY_THRESHOLD && (nowMs - lastTriggerMs >= REFRACTORY_MS)) {
      capturingWindow = true;
      frameIndex = 0;
      frameSampleCount = 0;
      frameEnergySum = 0.0f;
    }
    return;
  }

  frameEnergySum += magnitude;
  frameSampleCount += 1;

  if (frameSampleCount >= SAMPLES_PER_FRAME) {
    float avgEnergy = frameEnergySum / (float)SAMPLES_PER_FRAME;
    float scaled = avgEnergy * 1.6f;
    if (scaled > 255.0f) scaled = 255.0f;
    captureBuffer[frameIndex] = (uint8_t)scaled;

    frameIndex += 1;
    frameSampleCount = 0;
    frameEnergySum = 0.0f;

    if (frameIndex >= DTW_TEMPLATE_BYTES) {
      capturingWindow = false;
      processCompletedWindow();
    }
  }
}

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  pinMode(PIN_BIO_ADC, INPUT);
  pinMode(PIN_TRAIN_BTN, INPUT_PULLUP);

  loadTemplateFromFlash();
  initBleHid();

  nextSampleMicros = micros();
}

void loop() {
  // Optional hardware button or Serial "TRAIN" command initiates 3-sample DTW training
  if (digitalRead(PIN_TRAIN_BTN) == LOW && !trainingMode) {
    startThreeSampleTraining();
    delay(250);
  }

  if (Serial.available()) {
    String cmd = Serial.readStringUntil('\n');
    cmd.trim();
    if (cmd.equalsIgnoreCase("TRAIN")) {
      startThreeSampleTraining();
    }
  }

  uint32_t nowUs = micros();
  if ((int32_t)(nowUs - nextSampleMicros) >= 0) {
    nextSampleMicros += SAMPLE_PERIOD_US;
    sampleAdc1000Hz();
  }
}
