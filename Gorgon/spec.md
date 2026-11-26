# Gorgon — Technical Specification (`spec.md`)

## 1. Overview
Cylindrical-world side-scrolling arcade shooter inspired by *Gorgon* / *Defender*. Pilot a bidirectional starfighter over a `2800px` wrapping alien mountain range, track threats on a top-mounted full-world radar, destroy diving Gorgons, and catch abducted humans mid-air before they fall to the surface.

## 2. Project Layout
```
Gorgon/
├── index.html                 # Dual-canvas (radar + viewport) renderer, HUD, Restart & input loop
├── gorgon-engine.js           # Pure headless GorgonGame engine, wrapping math, physics & collisions
├── tests/
│   ├── gorgon-engine.test.mjs # Headless Node.js unit test suite (node:test)
│   └── browser-smoke.mjs      # Automated Chromium CDP end-to-end smoke test
├── spec.md                    # Technical specification
├── vers.md                    # Version archaeology & drift notes
├── readme.md                  # User manual
└── turf/                      # Archived pre-cleanup snapshots (gitignored)
    ├── gorgon.htm
    ├── gorgon2.htm
    └── gorgon3.htm
```

## 3. World Geometry & Mechanics
- **Canvases**: Main playfield `800 × 400`, full-world radar `800 × 50`.
- **Cylindrical Wrapping**: World width `LEVEL_WIDTH = 2800`. All horizontal positions wrap via `wrapValue(x, 2800)`, shortest signed distances via `wrappedDelta(from, to, 2800)`, and collisions via `checkWrappedCollision(a, b, 2800)` across offsets `0, -2800, +2800`.
- **Player Ship**:
  - Horizontal acceleration `0.25`, max speed `±6`, friction `0.96`; vertical speed `3.5`.
  - Bidirectional facing (`direction: 1 | -1`) toggled with `X` (`200ms` cooldown). Camera leads ahead (`0.4` facing right, `0.6` facing left) smoothly across the wrap seam.
  - Up to `7` concurrent lasers (`speed = 9`, `maxRange = 760px`).
  - `3` lives; ship collisions grant `90` frames of respawn invulnerability.
- **Gorgons & Pellets**:
  - Up to `9` active Gorgons (`spawn chance = 0.007/frame`). Each targets an available ground human, aligns horizontally across the shortest wrapped path, dives (`speed = 1.2`), captures the human, and ascends (`1.8`) toward the top of the screen.
  - Non-returning Gorgons fire aimed yellow pellets (`chance = 0.015/frame`, `dy = 2.5`).
- **Humans & Scoring**:
  - `6` humans populate the surface (replenished when rescued, lost, or shot).
  - Destroy Gorgon: **+100** (releases any captured human into freefall at `4px/frame`).
  - Catch falling human mid-air: **+250** (increments `Saved`).
  - Human abducted off top of screen or impacts ground after release: **-1 Life**.
  - Friendly fire (shooting a ground human): **-500** (clamped at `0`).

## 4. Verification
```bash
node --test Gorgon/tests/gorgon-engine.test.mjs
node Gorgon/tests/browser-smoke.mjs
```
