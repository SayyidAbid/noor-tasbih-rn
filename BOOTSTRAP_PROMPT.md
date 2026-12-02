You are building **Noor Tasbih**, a mobile-first smart Dhikr/Tasbih ecosystem consisting of:
1. A multi-file **React Native (TypeScript)** mobile app (`mobile/`) with offline-first local storage, customizable Active/Disabled drag-and-drop counter queue ordering, native Android BLE HID key listening, and two-way BLE GATT sync with `"Noor Ring"`.
2. A **Node.js + Express + MongoDB (Mongoose)** cloud sync & backup backend (`server/`).
3. Companion DIY hardware firmware (`firmware/`) for the **Seeed Studio XIAO ESP32C3 Smart Display Ring** (dual BLE HID + GATT queue sync + Flash persistence) and **XIAO ESP32S3 Neck Bio-Sensor**.

Read the 4 modular Markdown specification files inside `docs/` (`01_ARCHITECTURE_AND_MONGODB.md` through `04_XIAO_HARDWARE_AND_FIRMWARE.md`) and scaffold the complete multi-file codebase (`mobile/`, `server/`, `firmware/`), strictly obeying every design rule, theme hex code, pricing tier, gesture behavior, audio rule, queue-sync rule, and hardware pinout defined in those 4 specs. Do NOT use any green, teal, or emerald colors anywhere in the UI, and do NOT expose internal version labels or developer jargon in end-user text.
