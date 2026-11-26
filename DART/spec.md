# Project DART: Orbital Defense — Technical Specification (`spec.md`)

## 1. Overview
Physics-based arcade planetary defense game inspired by NASA's DART mission. Defend Earth from gravitationally curving asteroids by launching charged kinetic impactors to deflect threats into deep space, shatter them into fragments, or nudge them into stable Earth orbit for bonus orbital-capture harvesting.

## 2. Project Layout
```
DART/
├── index.html                 # Full-viewport Canvas renderer, neon HUD, mouse/keyboard bindings
├── dart-engine.js             # Pure headless DartEngine, Vec2, Earth/Asteroid/Missile/Particle, trajectory predictor
├── tests/
│   ├── dart-engine.test.mjs   # Headless Node.js unit test suite
│   └── browser-smoke.mjs      # Automated Chromium CDP end-to-end smoke test
├── spec.md                    # Technical specification
├── vers.md                    # Version archaeology & drift log
├── readme.md                  # User manual
└── turf/                      # Archived pre-cleanup snapshots (gitignored)
    ├── dart.htm
    └── dart2-original.htm
```

## 3. Physics & Mechanics
- **Gravity**: `F = (G * EARTH_MASS) / dist²` with `G = 0.3`, `EARTH_MASS = 10000`, `EARTH_RADIUS = 50`, singularity clamp at `dist < 10`.
- **Curved Collision-Course Spawning**: Spawns at radius `0.6 × max(width, height)` from Earth. Runs `20` candidate simulations (`400` gravity steps each) with random tangential velocity offsets and selects the highest-curvature trajectory guaranteed to strike Earth (falling back to a direct inward vector if needed).
- **Trajectory Prediction**: `predictTrajectory()` integrates up to `300` frames ahead, rendering dashed cyan arcs for safe orbits/escapes and dashed crimson arcs with an impact dot for collision courses.
- **Kinetic Impactors**:
  - Charge `0 → 100` at `+2` per frame while holding left mouse button or `Space`.
  - Speed `6 + 0.15 × charge`, Mass `10 + 2.5 × charge`, Radius `3 + 0.08 × charge`, Damage `5 + 1.5 × charge`.
  - Momentum transfer: `Δv = (m_missile · v_missile / m_asteroid) × 2.5`; resets asteroid's `timeInOrbit` to `0`.
- **Asteroid Damage & Splitting**: `maxHealth = radius × 6`. Surviving hits shrink radius down to `70%` and shift color orange→red (`+10` pts). Destruction awards `floor(originalRadius × 2)` pts and splits rocks with `originalRadius > 25` into `2` half-radius fragments.
- **Orbital Capture**: Keeping an asteroid within viewport bounds for `600` frames (`10s` at 60fps; cyan progress ring appears at `300` frames) harvests it with a mining laser for `+1000` pts.
- **Progression**: Level `L` spawns `floor((L - 1) / 3) + 1` asteroids with `speedMod = 1 + ((L - 1) % 3) × 0.5 + 0.15 × L`. Clearing a level awards `100 × L` bonus points and triggers a `180`-frame transition banner.
- **Earth Integrity**: Starts at `100%`. Impacts deal `max(1, floor(mass × |v| × 0.05))` damage; reaching `0%` triggers Game Over.

## 4. Verification
```bash
node --test DART/tests/dart-engine.test.mjs
node DART/tests/browser-smoke.mjs
```
