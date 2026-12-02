# Space Wars — Vector AI Duel Technical Specification (`spec.md`)

## Overview & Goals
**Space Wars** is a 100% offline, 1962 *Spacewar!*-inspired twin-ship vector dogfight (`800×600` canvas) pitting the player's **Needle** ship against an autonomous **Wedge** AI opponent in a **Best-of-7** match (first to `4` points).

Promoted from `turf/spacewar.htm`, this build extracts a pure zero-DOM simulation engine (`spacewars-engine.js`) with deterministic seeded RNG, toroidal screen wrapping, Newtonian inertia, an optional **Central Gravity Star**, **Hyperspace Jump** with cooldown gauge, **3 AI difficulties** (`Cadet`, `Commander`, `Ace`), particle bursts, Pause, and retro Web Audio synthesis.

## Core Mechanics / Architecture

### Architectural Boundary
- **Headless Engine**: [spacewars-engine.js](file:///D:/Arlene/vibe/SpaceWars/spacewars-engine.js) — Zero-DOM ES module exporting `SpaceWarsEngine`, physics/match constants, `AI_DIFFICULTIES`, `createSeededRng` (Mulberry32 PRNG), `wrappedDelta`, `normalizeAngle`, and `checkCircleCollision`.
- **Browser Shell**: [index.html](file:///D:/Arlene/vibe/SpaceWars/index.html) — Glowing vector CRT UI, seeded 95-star twinkling starfield, fixed `60 Hz` (`STEP_MS = 1000 / 60`) accumulator loop, offline Web Audio SFX synth, and `window.__spacewarsApp` test hook.

### Physics, Toroidal Space & Weapons
- **Arena**: `CANVAS_WIDTH = 800`, `CANVAS_HEIGHT = 600`; full toroidal position wrapping for ships and bullets.
- **Ship Physics**: `FRICTION = 0.985`, `ROTATION_SPEED = 0.08` rad/tick, `THRUST = 0.16`, `MAX_SHIP_SPEED = 7.2`, collision `radius = 14`.
  - Round spawn positions: Player at `(140, 300)` (`rotation = 0`, `#38bdf8`); AI at `(660, 300)` (`rotation = π`, `#fb7185`), each with `invulnFrames = 24`.
- **Plasma Cannon (`fireShip`)**: `BULLET_SPEED = 7.6`, `BULLET_LIFE = 95` ticks, `MAX_BULLETS = 5` per ship, `FIRE_COOLDOWN = 18` ticks (player; AI uses difficulty cooldown), `radius = 2.5`. Spawns at `radius + 3` ahead of nose, inheriting `0.25 × ship velocity`. Emits `fire`.

### Central Gravity Star (`gravityEnabled`, default `true`)
- Centered at `(width / 2, height / 2)` with `STAR_RADIUS = 18` and `STAR_GRAVITY_STRENGTH = 240`.
- **Inverse-Square Gravity (`_applyGravity`)**:
  $$\text{accel} = \frac{240 \cdot \text{scale}}{\max(d^2, 1400)}$$
  Applied with `scale = 1.0` on ships and `scale = 0.35` on bullets.
- **Star Hazards**:
  - Absorbs bullets when `dist < star.radius + bullet.radius` (spawning a 6-particle yellow burst).
  - Destroys any non-invulnerable ship colliding with the star core (`radius = star.radius * 0.85`), awarding `+1` point to the opponent.

### Hyperspace Jump (`triggerHyperspace`)
- Cooldown: `HYPERSPACE_COOLDOWN = 180` ticks (`3 s` at `60 Hz`).
- Searches up to `24` candidate destinations inside `[60, width - 60] × [60, height - 60]` maintaining `starDist > 115` (when gravity is enabled) and `otherDist > 125` (fallback `(width * 0.25, height * 0.25)`).
- Damps ship velocity `×0.2`, grants `invulnFrames = 20` and `warpFlash = 24`, emits departure (`#a78bfa`) and arrival (`#38bdf8`) particle bursts, and enqueues `hyperspace` SFX.

### AI Controller (`_updateAI`) & Difficulty Tiers
Computes shortest toroidal displacement via `wrappedDelta`, adds velocity lead (`flightTime = (dist / BULLET_SPEED) * leadFactor`), overrides target heading radially away from the star when `gravityEnabled && starDist < 125`, thrusts when avoiding the star or `dist > 230`, strafes perpendicularly away from player bullets within `evadeRadius`, and fires when `!avoidingStar && |angleDiff| < aimTolerance && dist < fireRange`.

| Difficulty | `turnRate` | `thrustMult` | `aimTolerance` | `fireRange` | `fireCooldown` | `evadeRadius` | `evadeThrust` | `leadFactor` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `cadet` | `0.038` | `0.62` | `0.30` | `380` | `34` | `68` | `0.65` | `0.00` |
| `commander` *(default)* | `0.058` | `0.84` | `0.20` | `440` | `22` | `92` | `0.95` | `0.35` |
| `ace` | `0.082` | `1.00` | `0.14` | `520` | `15` | `118` | `1.15` | `0.85` |

### Best-of-7 Match Lifecycle & Audio Events
- Destroying a ship (`_awardPoint`) spawns dual explosion bursts (`32` ship-colored + `14` yellow particles), enqueues `hit`, and increments `p1Score` or `aiScore`.
- Reaching `MATCH_WIN_SCORE = 4` sets `status = 'MATCH_OVER'`, `winner = 'PLAYER' | 'AI'`, and enqueues `victory`. Otherwise increments `round` and waits `ROUND_RESET_DELAY = 42` ticks before respawning ships.
- **Web Audio SFX (`drainSoundEvents()` → `playSfx`)**: `fire` (sawtooth `860→190 Hz`), `thrust` (triangle `72→52 Hz`, 7-tick throttle), `hit` (sawtooth `160→34 Hz`), `hyperspace` (sine `240→1320→320 Hz`), `victory` (4-note square chord `440, 554.37, 659.25, 880 Hz`).

## Data Model & State
- **Engine State**: `width`, `height`, `status` (`'PLAYING' | 'PAUSED' | 'MATCH_OVER'`), `winner` (`'PLAYER' | 'AI' | null`), `p1Score`, `aiScore`, `round`, `frames`, `roundResetTimer`, `gravityEnabled`, `difficulty`, `star` (`{ x, y, radius }`), `player`, `ai`, `particles[]`, `soundEvents[]`.
- **Ship Record**: `{ x, y, vx, vy, rotation, color, radius, isAI, alive, thrusting, cooldown, hyperspaceCooldown, invulnFrames, warpFlash, bullets[] }`.
- **Bullet Record**: `{ x, y, vx, vy, color, radius, life }`.
- **Snapshot (`getState()`)**: Returns a cloned snapshot of all match, star, ship, bullet, and particle fields.

## UI & Controls
- **Arcade HUD**: Top toolbar (`Gravity Star: ON/OFF`, `AI` difficulty `<select>`, `Pause (P)`, `New Match (R)`, `SFX: ON/OFF (M)`), Best-of-7 scoreboard with numeric scores + `4` win pips per side, round/match banner, and **HYPER** readiness bar, above the `800×600` `#gameBoard` CRT viewport (with scanline overlay, Needle vs Wedge ships, gravity rings, and `PAUSED` / `MATCH_OVER` canvas overlays).
- **Controls**:
  | Input | Action |
  | :--- | :--- |
  | `←` / `→` or `A` / `D` | Rotate ship left / right |
  | `↑` / `W` | Fire main thruster |
  | `Space` | Fire plasma cannon |
  | `Shift` / `H` | Trigger Hyperspace Jump |
  | `G` / button | Toggle Central Gravity Star |
  | `P` / button | Pause / resume |
  | `M` / button | Mute / unmute Web Audio SFX |
  | `R` / **New Match** | Start a fresh Best-of-7 match |
  | `Enter` | Resume when `PAUSED`; restart when `MATCH_OVER` |
- Window `blur` clears held directional/fire input states.
- **Automation Hook**: `window.__spacewarsApp` exposes `engine`, `getState()`, `togglePause()`, `restartMatch()`, `toggleGravity()`, `setDifficulty()`, `toggleMute()`, `isMuted()`, `setKey()`, and `step()`.

## Offline & Test Verification
- **Offline Guarantee**: Zero external CDN scripts or stylesheets; 100% local ES modules, CSS, and Web Audio synthesis.
- **Headless Engine Unit Tests** (`7` suites: movement/inertia/wrap, firing/cooldown/SFX queue, gravity pull/toggle/star hazard, hyperspace & cooldown, difficulty switching & AI maneuvering, Best-of-7 victory & restart, pause freeze):
  ```bash
  node SpaceWars/tests/spacewars-engine.test.mjs
  ```
- **CDP Browser Smoke Test** (verifies `800×600` canvas, 0 external links, keyboard thrust & fire, gravity toggle button, `H` hyperspace cooldown, `Ace` difficulty switch, `P` pause/resume, and `M` mute toggle via `tests/cdp-harness.mjs`):
  ```bash
  node SpaceWars/tests/browser-smoke.mjs
  ```
