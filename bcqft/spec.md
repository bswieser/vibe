# Thor's Patrol (B.C.'s Quest for Tires) — Technical Specification (`spec.md`)

## 1. Overview
Side-scrolling prehistoric runner inspired by *B.C.'s Quest for Tires*. Ride Thor's stone unicycle across scrolling mountains, dodging ground rocks, cacti, pits, and low-hanging branches using jumping, ducking, and manual speed control.

## 2. Project Layout
```
bcqft/
├── index.html                 # SVG renderer, HUD, keyboard/pointer controls, rAF loop
├── bcqft-engine.js            # Pure headless BcqftEngine (physics, spawning, AABB collisions, death ragdoll)
├── tests/
│   ├── bcqft-engine.test.mjs  # Headless Node.js unit test suite
│   └── browser-smoke.mjs      # Automated Chromium CDP end-to-end smoke test
├── spec.md                    # Technical specification
├── vers.md                    # Version archaeology & drift log
├── readme.md                  # User manual
└── turf/                      # Archived pre-cleanup snapshots (gitignored)
    ├── bcqft.htm
    └── bcqft1-original.htm
```

## 3. Coordinate System & Physics
- **Viewport**: `800 × 450` logical units (`x` from left, `y` from bottom).
- **Ground Surface**: `GROUND_Y = 60`.
- **Player (`Thor`)**:
  - Horizontal anchor: `x = 70`, `width = 60`.
  - Standing height: `75` (`y = 60..135`); Ducking height: `42` (`y = 60..102`).
  - Jump physics: `INITIAL_JUMP_VELOCITY = 18`, `GRAVITY = 0.7`, normalized to 60fps (`scale = clamp(dtMs, 0, 50) / 16.667`).
  - Manual speed: `DEFAULT_SPEED = 3.5`, adjustable in `±0.25` steps within `[1.5, 7.0]`.
- **Obstacles**:
  - `rock` (30%): `50×50` at `y = 60` (jump).
  - `cactus` (25%): `40×60` at `y = 60` (jump).
  - `pit` (20%): `60–100 × 60` at `y = 0` (jump; triggers crash if Thor is grounded with center inside pit).
  - `branch` (25%): `64–92 × 26` at `y = 108` (duck cleanly under, or high-jump over).
- **Scoring & Scaling**: `+1` point when an obstacle's trailing edge passes Thor's center (`x = 100`). Every `7` points, `baseSpeed` increments by `+0.1` (up to `7.0`) and `spawnIntervalMs` scales by `×0.96` (down to `950ms`). High score persists in `localStorage`.
- **Death Sequence**: Collision hides the intact player, spawns tumbling `fallenThor` and bouncing `bouncingWheel` physics bodies, and displays the Game Over modal after `1400ms` (or once bodies settle).

## 4. Verification
```bash
node --test bcqft/tests/bcqft-engine.test.mjs
node bcqft/tests/browser-smoke.mjs
```
