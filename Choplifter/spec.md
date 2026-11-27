# Wireframe Choplifter Enhanced — Technical Specification (`spec.md`)

## 1. Overview
Side-scrolling retro vector-wireframe arcade rescue game inspired by *Choplifter*. Pilot a momentum-driven helicopter from your base safe zone across an expanding hostile battlefield, breach hostage bunkers, airlift up to 8 hostages at a time back to base, and survive enemy tanks and (from Level 2 onward) enemy gunship choppers.

## 2. Project Layout
```
Choplifter/
├── index.html                        # Vector Canvas renderer (3D wireframe Apache), radar minimap, HUD & controls
├── modeler.html                      # Interactive 3D Apache wireframe modeler & SVG animation film-strip studio
├── apache-model.js                   # Pure zero-DOM 3D Apache geometry, perspective projector & SVG exporter
├── choplifter-engine.js              # Pure headless ChoplifterGame simulation engine
├── tests/
│   ├── choplifter-engine.test.mjs    # Headless Node.js unit test suite (game + 3D Apache geometry)
│   └── browser-smoke.mjs             # Automated Chromium CDP end-to-end smoke test (game + modeler)
├── spec.md                           # Technical specification
├── vers.md                           # Version archaeology (including 3D Apache tools & promotion of Choplifter3D/)
├── readme.md                         # User manual
└── turf/                             # Archived original 15 files (gitignored)
```

> **Related standalone project**: The 3D chase-camera game originally archived as `turf/cl3d.htm` has been promoted into its own standalone project at `../Choplifter3D/`.

## 3. Core Mechanics & Rules
- **3D Wireframe Apache Model (`apache-model.js`)**:
  - Shared zero-DOM 3D vector model used by both `index.html` (real-time gameplay) and `modeler.html` (interactive inspection & SVG film-strip export).
  - Properly tapered tail boom (`fuselageRootRadius = 0.58` at `x = -3.0` tapering down to `tailTipRadius = 0.22` at `x = -8.0`), backward-swept tail fin with horizontal stabilizer and 4-blade tail rotor, 4-strut landing skids rigidly connected to the fuselage underside (`y = -0.25` to `y = -1.15`), and a horizontal 4-blade overhead main rotor spinning in the 3D XZ plane.
  - Smooth 3D yaw interpolation across `LEFT ↔ 3/4 ↔ FORWARD ↔ 3/4 ↔ RIGHT` with live pitch/roll bank tilt.
- **World & Camera**: Main viewport `800 × 550` (`GROUND_LEVEL = 500`). World width scales per level: `800 * (2 + currentLevel)` (2400px on Level 1, 3200px on Level 2, etc.). A top-right `200 × 60` radar minimap displays the base, enemy base, bunkers, tank, enemy chopper, player helicopter, and camera viewport.
- **Flight Physics, Base & Orientations**:
  - **Base & Helipad (`Safe Zone: worldX < 280`)**: BASE building sits at `x = 15..125` with a dedicated **`HELIPAD [H]`** beside it (`x = 140..250`). The player helicopter spawns centered above the Helipad (`worldX = 195, worldY = groundLevel - 95`) facing **Right** toward the battlefield.
  - Thrust (`0.16`) + drag (`0.965`) capped at `3.8` horizontal / `2.6` vertical px/frame.
  - Three logical orientations: **Right**, **Left** (side cannons with slight natural `9°` downward depression + flight tilt, holding `F` auto-fires), and **Forward** (strafe at `0.65×` thrust, drops bombs with `55px` ground splash damage).
  - **Landing & Takeoff**: Holding `↓` for a gentle touchdown (`|velocityY| <= 2.0`) auto-lands; pressing `↑` while landed auto-takes-off; `Space` toggles Land/Takeoff within a forgiving `30px` clearance window. Slamming down with `|velocityY| > 2.0` deals `15` hard-landing damage.
- **Rescue Loop**:
  - Each level spawns `currentLevel` bunkers (`75 HP`, `8` hostages each, with live HP bars). Shooting/bombing a bunker to `0 HP` breaches it and releases waving/wandering hostages standing on `groundLevel`.
  - Landing within `180px` of hostages while `< 8` are onboard draws them to sprint aboard. Taking off or filling the cabin causes remaining hostages to resume wandering.
  - Landing on the **HELIPAD `[H]` / BASE** zone (`worldX ∈ [0, 265]`) disembarks onboard hostages who sprint into the BASE door and increment `rescued` / `hostagesRescuedThisLevel`.
- **Enemies, Tank Waves & Safe Zone**:
  - **Safe Zone** (`worldX < 280`): Protects player helicopter and hostages from enemy targeting and enemy fire.
  - **Enemy Tanks (`this.tanks`)**: Level-scaled waves deploying from `ENEMY BASE` (`Level 1`: max `1` active / `2` total; `Level 2`: max `2` active / `4` total; `Level 3+`: up to `3` active / `2 × level` total). Tanks maintain a `115px` standoff distance from the player so their turret shells (`20` dmg, swept-segment hit detection) never overshoot a low or landed chopper; direct hull collisions deal `25` dmg + knockback.
  - **Enemy Chopper (Level 2+)**: Hunts hostages (`priority 25`) and player (`priority 10`), switches between side cannon fire and forward bombing passes, and actively tracks player altitude.
- **Level Progression & Game Over**:
  - When zero hostages remain in bunkers, on the ground, onboard, or disembarking: if `hostagesRescuedThisLevel > 0`, displays a 180-frame level-cleared banner and advances to `currentLevel + 1`; otherwise triggers Mission Failed Game Over.
  - Reaching `0 HP` plays a visible `75`-frame destruction explosion sequence (`playerDying`) with screen shake before displaying the Game Over screen.

## 4. Verification
```bash
node --test Choplifter/tests/choplifter-engine.test.mjs
node Choplifter/tests/browser-smoke.mjs
```
