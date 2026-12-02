# 02 — UI Themes, 4 Dial Styles, Gestures & Core Counter UX

## 1. Strict Visual & Aesthetic Rules
- **Zero-Green Policy:** Do NOT use any green, teal, or emerald colors anywhere in the app (including status dots, badges, charts, icons, or buttons). Use monochrome white/zinc, champagne gold, bronze, or sky slate depending on the active theme.
- **Uncluttered Front UI:**
  - The Main Counter top bar displays **ONLY** 3 controls: Quick Edit (`✎`), Session Timer Pill (`▶ 00:00 ↻`), and Menu (`⋮`).
  - Do NOT place a Statistics chart icon (`📈`), Pro badge, or Demo button on the front Counter screen.
  - Tapping `⋮` expands a clean collapsible 5-icon navigation bar: `📿` Counter, `📋` Counter List, `📈` Statistics, `💍` Smart Ring, `⚡` Bio-Sensor (plus `⚙ Settings` and `? Tutorial` access).
  - `💍` Smart Ring and `⚡` Bio-Sensor tabs show live status badges: `🔒 PRO` (when locked), or `● Connected` / `○ Disconnected` (when unlocked).
  - All hardware 3D mockups, wiring diagrams, firmware viewers, and raw sensor data drawers stay tucked inside collapsed accordions by default.

## 2. Six Custom Color Themes (Selectable in `⚙ Settings`)
1. **Minimalistic Monochrome + Coloured Icons *(Default)*:** Background `#09090b` (obsidian), surfaces `#18181b` / `#222227` (zinc), accent `#f4f4f5`, UI icons stay coloured (no green).
2. **Minimalistic Monochrome (Pure Greyscale Icons):** Same obsidian/zinc palette, all icons rendered strictly monochrome/greyscale.
3. **Sand Theme:** Background `#1c1512` (desert sandstone), accent `#e09f5a` (warm bronze).
4. **Royal Theme:** Background `#140d26` (imperial velvet), accent `#f5b041` (champagne gold).
5. **Calm Theme:** Background `#0f172a` (Nordic slate), accent `#38bdf8` (sky accent).
6. **Combined Stealth & AMOLED Battery Saver Mode:**
   - `100%` true `#000000` AMOLED black across all backgrounds and cards.
   - Dims **all** writings, labels, titles, borders, and numbers (`opacity: 0.45`, `#3f3f46`).
   - Strictly monochrome icons.
   - Automatically hides the mode icon row, Arabic subtitle, `%` badge, and Quick Edit (`✎`) icon for distraction-free low-power night use.

## 3. Four Copyright-Safe Counter Dial Styles (Selectable in `⚙ Settings`)
1. **Sculpted Arch Pad *(Default)*:** Soft-cornered squircle (`borderRadius: 38`) tap pad with subtle elevation and progress ring.
2. **Minimalist Halo:** Frameless dashed SVG halo surrounding the central count.
3. **Classic Circular Dial:** Circular SVG dial with a clockwise orbiting `%` progress badge starting at 12 o'clock.
4. **Numbered Tasbih Bead String:**
   - Completely hides the circular dial, SVG ring, and `%` badge.
   - Renders **only** numbered 3D-shaded beads gliding smoothly along a slanted cord locked at **`-20°`**.
   - **Critical Animation Implementation Rule (Reanimated):** Apply `transform: [{ rotate: '-20deg' }]` strictly to the **outer static wrapper `View`**, and animate **only `translateX`** on the inner `Animated.View` bead track. Never combine rotation and translation on the same animated node (combining them causes the cord to snap between diagonal and horizontal on tap).

## 4. Core Counter Behavior & Default Dhikr
- **8 Standard Dhikr (All starting at `0` on first launch, `isActive: true`, persisted locally & synced to MongoDB):**
  1. *SubhanAllah* (`33`)
  2. *Alhamdulillah* (`33`)
  3. *Allahu Akbar* (`33`)
  4. *La ilaha illallah* (`100`)
  5. *Astaghfirullah* (`100`)
  6. *SubhanAllahi wa bihamdihi* (`100`)
  7. *Salawat upon the Prophet ﷺ* (`100`)
  8. *La hawla wa la quwwata illa billah* (`33`)
- **Continuous Counter & Terminology:**
  - The large center number counts continuously past the lap limit (e.g., `34, 35...`).
  - Lower-right displays **per-lap progress** (`Beads: Y / Limit`, where `Y = count % limit` or `limit` on exact completion).
  - Lower-left displays **completed rounds** (`Rounds: X`, where `X = Math.floor(count / limit)`).
  - Customizable terminology in `⚙ Settings`: `Beads & Rounds` *(Default)*, `Count & Laps`, or `Dhikr & Cycles`.
- **Queue-Driven Navigation & Gestures:**
  - Prev/Next Dhikr buttons (`‹` / `›`, toggleable in `⚙ Settings`), horizontal swipe left/right on the dial, and hardware keyboard arrow keys (`HID_KEY_RIGHT_ARROW`) all step strictly through the user's current ordered **`activeQueue`** (skipping disabled counters).
  - **Drawn Circle (`◯`) & Cross (`✕`) Reset Gestures:** Using `react-native-gesture-handler` pan path capture over the dial, recognize a drawn circle (`◯`) or cross (`✕`) to reset the current counter. Configurable in `⚙ Settings`: `Both`, `Circle Only`, `Cross Only`, `OFF`.
- **Lap End Lock Option:** When enabled in `⚙ Settings`, reaching the lap limit pauses counting and opens a clean modal offering: *Go to Next Dhikr* (advances to next item in `activeQueue`), *Continue Next Round*, or *Reset to 0*.
- **Group Counter Mode (`👥`):**
  - Hidden in Solo mode (`1×`).
  - When toggled ON, displays People stepper (`− N +`), Individual Count (`+1`), and Group Total (`+N`) side-by-side.
- **Unified Reset & Undo:** Top and bottom reset (`↻`) buttons reset the session count to `0` and show a **3.5-second `Undo` toast**. Permanent `DailyLog` entries are never erased by a reset.
- **First-Install Tutorial & Android Back Navigation:**
  - Automatically show a 5-step interactive onboarding tutorial (`?`) on first install (re-openable anytime).
  - Two-stage Android `BackHandler`: pressing Back from any sub-screen/modal returns to the Main Counter first; pressing Back twice within `2.5s` on the Main Counter exits the app (with a brief toast on the first press).

## 5. Independent Sound & Vibration Studio (in `⚙ Settings`)
- **Bead Tap Feedback:** Sound toggle (`♪`), sound preset picker, volume slider (`5%–100%`), and vibration selector (`12ms`, `25ms`, `50ms`, `Off`).
- **Lap Completion Feedback:** Independent chime toggle, chime preset picker, volume slider (`10%–100%`), and vibration pattern selector (`Double`, `Long 240ms`, `Triple`, `Gentle`, `Off`).
- **Critical Audio Rule:** Muting the Bead Tap Sound (`♪`) must **NEVER** mute or block Lap Completion chimes. Keep two separate audio channels/flags.
