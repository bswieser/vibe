# Broadsides — Technical Specification (`spec.md`)

## Architecture & File Layout

```text
Broadsides/
├── index.html                  # Canonical single entry point (UI, Canvas 2D renderer, input bindings)
├── broadsides-engine.js        # Pure ES module (zero DOM dependencies): Ship, Projectile, BroadsidesEngine
├── readme.md                   # User manual & controls
├── spec.md                     # Technical specification
├── vers.md                     # Version archaeology & drift notes
├── tests/
│   ├── broadsides-engine.test.mjs  # Node node:test unit suite
│   └── browser-smoke.mjs           # Headless Chromium/Edge CDP smoke test
└── turf/                       # Gitignored archive of original .htm, .js, .iml, .idea, src
```

## Coordinate System & Simulation Constants

- **Canvas**: `800 × 600` px toroidal ocean arena (ships wrap seamlessly across opposite edges with hull margin).
- **Heading convention**: `angle = 0` rad points **North** (`-y`), increasing clockwise (`+π/2` East, `π` South, `3π/2` West). Velocity vector is `(speed * sin(angle), -speed * cos(angle))`.
- **Time step**: `BroadsidesEngine.step(dtMs)` normalizes movement and physics to a 60 fps baseline (`dtScale = dtMs / (1000 / 60)`), clamping `dtMs` to `250` ms by default (overrideable via `{ clamp: false }` in tests).

### Wind & Sailing Model

- Wind consists of `direction` (`[0, 2π)` rad) and `speed` (`2`–`7` knots, starting at `5`), shifting every `15,000` ms of simulation time.
- **Wind effectiveness** by relative angle `normalizeAngle(ship.angle - wind.direction)`:
  - **In irons** (within `±45°` of directly into the wind): `0.05`
  - **Running / broad reach** (within `±60°` of wind direction): `1.0`
  - **Reaching** (across the wind): `0.7`
- **Target max speed**:
  `baseMaxSpeed (2.5) * (sailHealth / 100) * windEffectiveness * (wind.speed / 5) * (currentSailSetting / 5)`
- Ships accelerate/decelerate smoothly at `0.015` units per 60Hz frame toward target speed.
- Rudder turning scales with speed (minimum factor `0.2`, safely guarded when `sailHealth === 0`).

### Combat & Collisions

- **Broadsides**: Each ship mounts `3` cannons per side (`6` projectiles per volley), fired perpendicular (`±π/2`) from staggered side muzzles with small angular spread (`±0.05` rad) and speed variance (`6 ± 0.5`).
- **Reload**: `3,000` ms deterministic cooldown per ship.
- **Projectile hits**: Circular hit radius `Math.max(width, height) / 2 * 0.8` (`20` px). Chance of hitting sails is `0.3 * (target.currentSailSetting / 5)` (`15` sail damage); otherwise hull takes `10` damage.
- **Ramming**: Triggered when ship centers are closer than `(player.width / 2 + ai.width / 2) * 1.2` (`26.4` px) with `167` ms cooldown. Inflicts `0.2` hull damage to both ships, pushes hulls apart safely (guarded against zero distance), and damps speed by `5%`.
- **Win / Loss / Draw**: Checked after all step damage (`ai.hullHealth <= 0` -> `'player'`, `player.hullHealth <= 0` -> `'ai'`, both -> `'draw'`).

### AI Tactical Behavior

- **Flee state**: When `ai.hullHealth < 35` and `distance < 400`, AI sets sail to `5/5` and turns directly away from the player.
- **Combat state**: Computes both perpendicular broadside headings (`angleToPlayer ± π/2`), steers toward the closer one using shortest signed angular difference, adjusts sails by range (`>250 -> 4`, `<150 -> 2`, else `3`), and fires whenever `distance < 350` and either broadside is within `±30°` (`π/6`) of the player.

## Engine API (`broadsides-engine.js`)

- Exports: `DEFAULT_CONFIG`, `CARDINAL_DIRECTIONS`, `createSeededRng`, `normalizeAngle`, `shortestAngleDiff`, `determineTurnDirection`, `windCardinalFromRadians`, `Projectile`, `Ship`, `BroadsidesEngine`.
- `index.html` exposes the live engine instance at `window.__broadsidesEngine` for browser inspection and smoke testing.

## Verification & Test Commands

Run from the repository root (`D:\Arlene\vibe`):

```bash
# Unit tests (Node built-in test runner)
node --test Broadsides/tests/*.test.mjs

# Headless Chromium/Edge CDP browser smoke test
node Broadsides/tests/browser-smoke.mjs
```
