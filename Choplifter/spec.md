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
- **Flight Physics & Orientations**:
  - Thrust (`0.15`) + drag (`0.97`) capped at `3.5` horizontal / `2.5` vertical px/frame.
  - Three logical orientations: **Forward** (strafe at `0.6×` thrust, drops bombs downward), **Left**, and **Right** (fires horizontal rounds tilted by roll angle), with 12-frame visual turn transitions.
  - Touching ground with `|velocityY| > 1.5` deals `10` hard-landing damage.
- **Rescue Loop**:
  - Each level spawns `currentLevel` bunkers (`100 HP`, `8` hostages each). Shooting/bombing a bunker to `0 HP` opens it and releases wandering hostages.
  - Landing within `100px` of hostages while `< 8` are onboard draws them to board the helicopter. If the chopper takes off or fills up, remaining hostages return to wandering.
  - Landing at **BASE** (`worldX ∈ [0, 150]`) disembarks onboard hostages who sprint to the base door and increment `rescued` / `hostagesRescuedThisLevel`.
- **Enemies & Safe Zone**:
  - **Safe Zone** (`worldX < 200`): Protects player helicopter and hostages from enemy targeting and enemy fire.
  - **Enemy Tank**: Patrols outside the safe zone, prioritizes hostages (`priority 5`) over the chopper (`priority 1`), fires turret shells, and crushes ground hostages on contact.
  - **Enemy Chopper (Level 2+)**: Hunts hostages (`priority 25`) and player (`priority 10`), switches between side cannon fire and forward bombing passes, and actively tracks player altitude.
- **Level Progression & Game Over**:
  - When zero hostages remain in bunkers, on the ground, onboard, or disembarking: if `hostagesRescuedThisLevel > 0`, displays a 180-frame level-cleared banner and advances to `currentLevel + 1`; otherwise triggers Mission Failed Game Over.
  - Reaching `0 HP` triggers Game Over with a Restart option.

## 4. Verification
```bash
node --test Choplifter/tests/choplifter-engine.test.mjs
node Choplifter/tests/browser-smoke.mjs
```
