# 01 — Architecture, Offline-First Sync & MongoDB Backend

## 1. Tech Stack
- **Mobile App (`mobile/`):** React Native with TypeScript (Expo Prebuild / Dev Client or Bare React Native so native Android `KeyEvent` interception and BLE GATT sync work cleanly).
  - **Animations & Gestures:** `react-native-reanimated` + `react-native-gesture-handler` + `react-native-svg` + `react-native-draggable-flatlist` (for Custom Order drag-and-drop).
  - **Bluetooth (Dual-Mode):** Native Android `KeyEvent` bridge for BLE HID keystrokes (`KEYCODE_SPACE`, `KEYCODE_DPAD_RIGHT`, `KEYCODE_R`) **plus** `react-native-ble-plx` for two-way BLE GATT list & count synchronization with `"Noor Ring"`.
  - **Local Offline-First Storage:** `react-native-mmkv` (or `@react-native-async-storage/async-storage`) + `zustand` for zero-latency tap counting.
  - **Audio & Haptics:** `expo-av` (or `react-native-sound`) + `react-native-haptic-feedback` / Android `Vibration.vibrate(pattern)`.
  - **Backup / Files:** `expo-file-system` + `expo-sharing` + `expo-document-picker` (local `.json` export/import) and Google Drive REST API integration.
- **Backend (`server/`):** Node.js + Express + TypeScript + `mongoose` connected to **MongoDB Atlas**.
  - **Authentication:** Optional email/password or Google Sign-In (JWT). Users can use the app 100% offline as a guest and optionally link an account to sync to MongoDB.

## 2. Offline-First Sync & Active Queue Architecture
- Every bead tap updates local state immediately (`0ms` UI lag) and writes to local storage.
- **Unified Active Queue (`mobile/src/store/queueSelector.ts`):**
  - Computes the live ordered `activeQueue` by filtering counters where `isActive === true` and sorting by `preferences.listSortMode` (`custom`, `default`, `az`, `za`, `33_first`, `100_first`, `most_repeated`).
  - Whenever the user changes the sort mode, drags to reorder in `Custom Order`, or toggles a counter Active/Disabled, `activeQueue` updates immediately:
    1. Determines the exact **Next / Previous Counter** when pressing `‹` / `›`, swiping, running Auto-Chain, or pressing the Ring Side Button (`HID_KEY_RIGHT_ARROW`).
    2. Automatically skips all `isActive === false` counters without deleting their history.
    3. Flags `ringSyncPending = true` so the updated active queue is pushed to the XIAO ESP32C3 Ring over BLE GATT as soon as it is connected.
- A background sync queue merges changes with MongoDB (`POST /api/sync/push` and `GET /api/sync/pull`), using `updatedAt` timestamps and additive merging for `DailyLog`.
- Resetting a counter sets `currentCount = 0` on `DhikrCounter` but **never** deletes or decrements `DailyLog` history.

## 3. MongoDB / Mongoose Schemas (`server/src/models/`)

1. **`User`**:
   - `email`, `displayName`, `googleId`, `createdAt`
   - `preferences`:
     - `theme`: `'mono_color' | 'mono_grey' | 'sand' | 'royal' | 'calm' | 'stealth_amoled'` (default: `'mono_color'`)
     - `dialStyle`: `'arch_pad' | 'halo' | 'classic_circular' | 'bead_string'` (default: `'arch_pad'`)
     - `terminology`: `'beads_rounds' | 'count_laps' | 'dhikr_cycles'` (default: `'beads_rounds'`)
     - `listSortMode`: `'custom' | 'default' | 'az' | 'za' | '33_first' | '100_first' | 'most_repeated'` (default: `'custom'`)
     - `showNavButtons`: `boolean` (default: `true`)
     - `resetGestureMode`: `'both' | 'circle' | 'cross' | 'off'` (default: `'both'`)
     - `lapEndLock`: `boolean` (default: `false`)
     - `audioHaptics`: `{ tapSoundOn, tapSoundType, tapVolume (5-100), tapVibration ('12ms'|'25ms'|'50ms'|'off'), lapChimeOn, lapChimeType, lapVolume (10-100), lapVibration ('double'|'long240'|'triple'|'gentle'|'off') }`
     - `tutorialCompleted`: `boolean` (default: `false`)
   - `subscription`:
     - `adFreePlan`: `'none' | 'monthly_42' | 'yearly_403' | 'lifetime_999'`
     - `hardwareUnlockPlan`: `'none' | 'ring_plus_126' | 'biochip_plus_252'`
     - `expiresAt`: `Date | null`

2. **`DhikrCounter`**:
   - `userId` (ObjectId, indexed), `clientId` (string), `title`, `arabicText`, `lapLimit` (number, e.g., 33 or 100), `currentCount` (number, default `0`), `isActive` (boolean, default `true`), `customOrder` (number, default index), `isDailyRoutine` (boolean), `isDefault` (boolean), `updatedAt` (Date).

3. **`DailyLog`** (Permanent historical log; survives counter resets & disabling):
   - `userId` (ObjectId, indexed), `dhikrClientId` (string, indexed), `dateKey` (`YYYY-MM-DD`, indexed), `count` (number), `rounds` (number), `durationSec` (number), `updatedAt` (Date).
   - Compound unique index: `{ userId: 1, dhikrClientId: 1, dateKey: 1 }`.

4. **`BioSignatureTemplate`**:
   - `userId`, `dhikrClientId`, `sensorType` (`'piezo' | 'emg'`), `dtwVectorBase64` (`128` bytes per Dhikr), `sampleCount` (default `3`), `trainedAt`.

5. **`HardwareDevice`**:
   - `userId`, `deviceType` (`'xiao_esp32c3_ring' | 'xiao_esp32s3_biochip'`), `bleName` (e.g., `"Noor Ring"`), `hardwareSerial`, `lastQueueSyncedAt` (Date), `pairedAt`.

## 4. REST API Endpoints (`server/src/routes/`)
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google`
- `POST /api/sync/push` & `GET /api/sync/pull?since=<ISO>`
- `GET /api/stats/summary?period=today|week|month|3m|6m&dhikrId=all|<id>`
- `GET /api/backup/export` & `POST /api/backup/restore` (JSON snapshot compatible with Google Drive & local mobile `.json` files)
- `POST /api/devices/register` (links Smart Ring / Bio-Chip hardware unlock)
