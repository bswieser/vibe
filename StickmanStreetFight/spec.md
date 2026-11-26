# Stickman Street Fight — Technical Specification (`spec.md`)

## 1. Overview
Side-scrolling retro stickman beat-'em-up with procedural inverse-kinematic limb rendering, an interactive live Pose Editor with JSON export, procedurally generated urban blocks with enemy-spawning doorways, a reinforcement Bus hazard, and overhead Helicopters that air-drop parachuting health kits.

## 2. Project Layout
```
StickmanStreetFight/
├── index.html                 # Canvas 2D renderer, touch/keyboard input & Pose Editor UI
├── ssf-engine.js              # Pure headless simulation (SSFGame, Stickman, Bus, Helicopter, HealthBonus)
├── tests/
│   ├── ssf-engine.test.mjs    # Headless Node.js unit test suite
│   └── browser-smoke.mjs      # Automated Chromium CDP end-to-end smoke test
├── spec.md                    # Technical specification
├── vers.md                    # Version archaeology & drift notes
├── readme.md                  # User manual
└── turf/                      # Archived ssf.htm, ssf1.htm, ssf2.htm (gitignored)
```

## 3. Core Systems
- **Physics & Camera**: `600×400` logical playfield (`GROUND_OFFSET = 40`, `GRAVITY = 0.9`). Moving past the left/right one-third thresholds scrolls `cameraX` at `WORLD_SCROLL_SPEED = 4` (clamped at `cameraX >= 0`).
- **Combat**:
  - Player `punch` (`15` dmg, `220ms`) and `kick` (`25` dmg, `350ms`) each hit any given mob at most once per swing (`hitTargets` set).
  - Two enemy tiers: Orange (`60 HP`, `10 dmg`, `10 pts`) and Magenta (`90 HP`, `15 dmg`, `20 pts`), capped at 7 active door-spawned mobs.
  - Knockback, hit flash (`180ms`), red hit particles, and expanding fading blood pools.
- **Special Events**:
  - **Bus** (every `25s`): enters from the right, stops mid-screen, deploys `2–3` mobs at `600ms` intervals, then exits left. Colliding with the player deals `50` damage with upward + horizontal knockback and a `650ms` bus-hit cooldown.
  - **Helicopter** (every `20s ± 5s`, alternating directions): flies across the top of the screen and air-drops a parachuting `HealthBonus` near screen center (`+5%` max HP on ground pickup).
- **Pose Editor**: Pauses simulation, zooms player preview `2×`, exposes 9 joint parameters (`torsoLean`, `arm1/arm2/leg1/leg2` angle `[-3.14, 6.28]` & bend `[-1.5, 1.5]`), per-pose reset, and full JSON export. Restores clean player combat flags on exit.

## 4. Verification
```bash
node --test StickmanStreetFight/tests/ssf-engine.test.mjs
node StickmanStreetFight/tests/browser-smoke.mjs
```
