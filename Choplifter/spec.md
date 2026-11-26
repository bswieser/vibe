# Wireframe Choplifter Enhanced — Technical Specification (`spec.md`)

## 1. Overview
Side-scrolling retro vector-wireframe arcade rescue game inspired by *Choplifter*. Pilot a momentum-driven helicopter from your base safe zone across an expanding hostile battlefield, breach hostage bunkers, airlift up to 8 hostages at a time back to base, and survive enemy tanks and (from Level 2 onward) enemy gunship choppers.

## 2. Project Layout
```
Choplifter/
├── index.html                        # Vector Canvas renderer, radar minimap, HUD & keyboard/button bindings
├── choplifter-engine.js              # Pure headless ChoplifterGame simulation engine
├── tests/
│   ├── choplifter-engine.test.mjs    # Headless Node.js unit test suite
│   └── browser-smoke.mjs             # Automated Chromium CDP end-to-end smoke test
├── spec.md                           # Technical specification
├── vers.md                           # Version archaeology (including 3D Apache tools & cl3d.htm)
├── readme.md                         # User manual
└── turf/                             # Archived original 15 files (gitignored)
```

## 3. Core Mechanics & Rules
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
