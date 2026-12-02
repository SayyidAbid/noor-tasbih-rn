# 03 — Customizable Counter List, Queue Ordering, Statistics & Subscription Poster

## 1. Counter List Screen (`📋`) — Customizable Queue & Active/Disabled Controls
- **Search bar:** Matches English & Arabic text.
- **Filter pills:** `All`, `Active`, `Disabled`, `33× Tasbih`, `100× Count`, `Daily Routine`, `Done ✔`.
- **Sort dropdown (Directly controls Next-Counter queue order):**
  - `Custom Order (Drag & Drop)` *(New — lets users arrange their exact queue order)*
  - `Default`
  - `A→Z`
  - `Z→A`
  - `33 Counts First`
  - `100 Counts First`
  - `Most Repeated`
- **Active / Disabled Toggle & Reordering:**
  - Every counter row includes an **Active / Disabled toggle switch**. Disabling a counter removes it from the active Next-Counter rotation queue (on both phone and Smart Ring) while preserving all past `DailyLog` stats. At least 1 counter must remain Active.
  - When `Custom Order` is selected, each active row shows a drag handle (`≡`) powered by `react-native-draggable-flatlist` so users can drag counters into their exact preferred sequence (and optionally tap up/down arrows for accessibility).
  - Editing the sort dropdown, dragging to reorder, or toggling Active/Disabled **immediately updates** the Next-Counter queue (`‹`/`›`, swipe, Auto-Chain, and Ring Side Button) and triggers an automatic BLE sync to `"Noor Ring"` when connected.
- **Action buttons:**
  - `▶ Start Auto-Chain Routine` (steps through active `Daily Routine` items in the user's current queue order).
  - `↻ Reset All to 0` (with confirmation + Undo toast; preserves `DailyLog`).
  - `+ Add Custom Dhikr` (name, optional Arabic text, lap limit, Active toggle, Daily Routine toggle).

## 2. Backup & Sync Hub (in `⚙ Settings` & Counter List)
- **MongoDB Cloud Sync:** Shows sync status, last synced timestamp, and manual `Sync Now` trigger.
- **Google Drive Export / Restore:** Export/restore full Counter List (including `customOrder` & `isActive`), settings, and `DailyLog` JSON snapshot to the user's Google Drive.
- **Local Mobile `.json` Export / Import:** Save a `.json` backup to the phone's Downloads/storage and restore it offline anytime.

## 3. Statistics Screen (`📈`)
- Toggle between **Per-Dhikr Statistics** and **Common (All Dhikr) Statistics**.
- Summary KPI cards: `Today`, `Streak 🔥`, `Lifetime ∞`.
- Interactive `Period` bar chart (`Today`, `Week`, `Month`, `3M`, `6M`) with derived metrics: `Avg/day`, `Active days`, `Rounds`, and `Time`.
- `Calendar` 14-day activity heatmap (using active theme accent opacity ramp — strictly zero green).

## 4. Subscription Poster & Pro Mode Demo (Exact Pricing & Placement)
- **Placement Rule:** The **Pro Mode Demo** toggle lives **inside the Subscription Poster modal ONLY** (never on the front Counter screen). By default, `💍` Smart Ring and `⚡` Bio-Sensor are locked (`🔒 PRO`) until unlocked via Pro Demo or a valid hardware license.
- **Section A — Ad-Free Subscription (App-Only Users):**
  - **Monthly:** `₹42`
  - **Yearly:** `₹403` *(20% Off)*
  - **Lifetime:** `₹999`
- **Section B — Device Purchase (ONLY 2 Plans — Zero Recurring Subscription Ever):**
  - **Plan 1 — Smart Ring:** Ring price at reasonable margin **`+ ₹126`** *(3 months price)* — unlocks Smart Ring features + Ad-Free permanently with zero recurring subscription.
  - **Plan 2 — Bio-Chip:** Bio-Chip price at reasonable margin **`+ ₹126 + ₹126`** *(3+3 months price)* — unlocks Bio-Chip & Smart Ring features + Ad-Free permanently with zero recurring subscription.
