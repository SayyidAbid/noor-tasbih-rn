# Noor Tasbih — Starter Docs & Multi-File Build Guide

Unzip this folder (`noor-tasbih-rn/`) and open it in your AI code editor (Cursor, Windsurf, or VS Code with GitHub Copilot / Claude Code / Gemini CLI).

## Included Spec Files
- `BOOTSTRAP_PROMPT.md` — Master kickoff prompt.
- `docs/01_ARCHITECTURE_AND_MONGODB.md` — Tech stack, offline-first sync, `activeQueue` selector, MongoDB schemas & REST API.
- `docs/02_UI_THEMES_AND_COUNTER.md` — 6 zero-green themes, 4 dial styles (`-20°` bead-string fix), gestures, independent audio/haptics.
- `docs/03_LIST_STATS_AND_MONETIZATION.md` — Customizable Counter List (`Custom Order` drag-and-drop + Active/Disabled queue toggles), Statistics, Backup & Subscription Poster.
- `docs/04_XIAO_HARDWARE_AND_FIRMWARE.md` — Native Android BLE HID listener, two-way BLE GATT Ring Queue Sync (`react-native-ble-plx`), XIAO ESP32C3 & ESP32S3 firmware.

## Step-by-Step Prompts to Run in Your AI Code Editor
1. **Stage 1 (Backend + Skeleton):**
   > "Read `BOOTSTRAP_PROMPT.md` and `docs/01_ARCHITECTURE_AND_MONGODB.md`. Create the `server/` Node.js + Express + MongoDB backend and the `mobile/` React Native TypeScript project skeleton with `queueSelector.ts`."
2. **Stage 2 (Themes, Dials & Main Counter):**
   > "Read `docs/02_UI_THEMES_AND_COUNTER.md`. Build the 6 zero-green themes, 4 dial styles, gestures, independent Sound & Vibration Studio, and Main Counter screen."
3. **Stage 3 (Customizable Queue List, Stats & Subscription):**
   > "Read `docs/03_LIST_STATS_AND_MONETIZATION.md`. Build the Counter List with Custom Order drag-and-drop and Active/Disabled queue toggles, Statistics screen, Backup hub, and Subscription Poster."
4. **Stage 4 (Dual BLE Sync & XIAO Firmware):**
   > "Read `docs/04_XIAO_HARDWARE_AND_FIRMWARE.md`. Add the native Android BLE HID bridge, `ringBleSync.ts` two-way GATT queue sync, and the `firmware/` files for XIAO ESP32C3 and XIAO ESP32S3."
