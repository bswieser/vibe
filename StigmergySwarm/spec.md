# Stigmergy & Liquid Nets Simulation — Technical Specification (`spec.md`)

## Overview & Goals
**Stigmergy & Liquid Nets Simulation** is a 100% offline 450-ant heterogeneous swarm simulation combining **Liquid Time-Constant (LTC) continuous-time steering ODEs**, multi-channel directional **stigmergic pheromone grids**, and a **BFS Queen's Concentric Aura** obstacle-routing potential.

Promoted from `turf/stig3.htm` (following earlier ACO prototypes `turf/stig v1.htm` and `turf/stig v7.txt` / `antworks.txt`), this modular build extracts a zero-DOM headless simulation engine (`swarm-engine.js`), replaces the external Tailwind CSS CDN with offline CSS preserving the dark `#030712` / `#111827` HUD and analytics sidebar, and adds **Pause / Resume** and **Speed 1x / 2x** controls.

## Core Mechanics / Architecture

### Architectural Boundary
- **Headless Engine**: [swarm-engine.js](file:///D:/Arlene/vibe/StigmergySwarm/swarm-engine.js) — Zero-DOM ES module exporting `StigmergySwarmSimulation`, `getGridIndex`, `dropTrail`, and all world/pheromone/ant constants. Accepts an injectable `rng` function and optional `numAnts`.
- **Browser Shell**: [index.html](file:///D:/Arlene/vibe/StigmergySwarm/index.html) — Offline CSS layout, `800×600` `#simCanvas` with offscreen `200×150` RGBA pheromone ImageData upscaling, `requestAnimationFrame` loop (`1` or `2` steps per frame, throttled HUD stat updates every 30 frames), click-to-drop food interaction, and `window.__swarmApp` test hook.

### Arena, Grid & Simulation Constants
- **Arena & Pheromone Grid**: `WIDTH = 800`, `HEIGHT = 600`, `GRID_SIZE = 4` → `COLS = 200`, `ROWS = 150` (`30,000` grid cells).
- **Swarm Parameters**: `NUM_ANTS = 450`, `SCOUT_RATIO = 0.20` (~20% `SCOUT`, ~80% `RECRUIT`), `SPEED = 2.0` px/tick, `SENSOR_DIST = 15` px, `SENSOR_ANGLE = Math.PI / 5` (`36°`).
- **Pheromone Constants**: `SEARCH_DECAY = 0.996` (home), `FOOD_DECAY = 0.994` (food), `DEAD_DECAY = 0.985` (wall repellent), `MAX_SIGNAL = 2500`, `MAX_AURA = 10000`.
- **Default World Geometry**:
  - Central Nest: `{ x: 400, y: 300, radius: 30 }`.
  - Obstacles (`DEFAULT_OBSTACLES`): `{ x: 250, y: 0, width: 30, height: 350 }` and `{ x: 520, y: 250, width: 30, height: 350 }`.
  - Initial Food Sources (`DEFAULT_FOOD_SOURCES`): `{ x: 120, y: 120, radius: 25, amount: 8000 }` and `{ x: 680, y: 480, radius: 20, amount: 6000 }`.

### BFS Queen's Concentric Aura (`calculateNestAura`)
Computed on initialization/reset using an 8-connected breadth-first flood originating at the nest cell (`MAX_AURA = 10000`):
- Orthogonal neighbor step drops potential by `10`; diagonal neighbor step drops by `14`.
- Cells inside `obstacles` are marked solid (`isWall = 1`) and remain `0`, forcing the aura potential to wrap geodesically around both baffle walls so returning ants navigate obstacles without local-minima deadlock.

### Simulation Tick Pipeline (`step()`)
1. **Evaporation & Wall Masking**: Multiply all `30,000` cells by `SEARCH_DECAY`, `FOOD_DECAY`, and `DEAD_DECAY`; zero all pheromone channels inside obstacle bounds; pin `homePheromones[nestIdx] = MAX_SIGNAL`.
2. **Staggered Spawning & Metabolism**: Ants emerge after `spawnDelay = i * 2` ticks. Active ants (`energy > 0`) lose `0.03` energy/tick, increment `stepsFromNest` (and `stepsFromFood` if carrying food), and switch from `FORAGING` to `RETURNING` if `energy < 15`.
3. **Pheromone Deposition & Food/Nest Interaction**:
   - `FORAGING`: Deposits `max(0, MAX_SIGNAL - stepsFromNest)` into `homePheromones` + unit heading `(cos θ, sin θ)` into `homeDirX`/`homeDirY` across a 5-cell von Neumann cross (`dropTrail`) whenever stronger than existing cell values. Entering a food pile (`dist < food.radius && food.amount > 0`) harvests `25` units, sets `hasFood = true`, `mode = 'RETURNING'`, `stepsFromFood = 0`, and reverses heading (`angle += π`).
   - `RETURNING`: If `hasFood`, deposits `max(0, MAX_SIGNAL - stepsFromFood)` into `foodPheromones` + heading into `foodDirX`/`foodDirY`. Entering the nest (`dist < 30`) increments `foodCollected`, clears `hasFood`, converts role to `'RECRUIT'`, restores `energy = 100`, resets `mode = 'FORAGING'` and `stepsFromNest = 0`, and reverses heading (`angle += π`).
4. **Staggered LTC Sensing & Ant-to-Ant Communication** (runs when `(frameCount + ant.id) % 2 === 0`):
   - **Local Interactions** (`distSq < 144`, i.e., `< 12 px`):
     - *Path-length sync*: If neighbor `other.stepsFromNest < ant.stepsFromNest - 30`, sets `ant.stepsFromNest = other.stepsFromNest + 20` and `ant.communicating = 8` (gold ring).
     - *Trophallaxis*: If `ant.energy < 20 && other.energy > 60`, transfers `15` energy and sets `sharingEnergy = 10` (violet glow) on both ants.
   - **3-Feeler Sensing**: Samples `dead`, `food`, `home`, and `aura` at `angle + {-SENSOR_ANGLE, 0, +SENSOR_ANGLE}` at distance `SENSOR_DIST = 15`.
   - **Priority Arbitration**:
     1. *Repellent (`dead > 5`)*: Steers away by `±1.5 * SENSOR_ANGLE`.
     2. *Foraging*: Scales food sensitivity by `0.05` for `SCOUT` vs `1.0` for `RECRUIT`. If weighted sum `fSum > 5`, tracks the food gradient and snaps directly toward the reverse of the stored trail vector `atan2(-foodDirY, -foodDirX)` when `foodPheromones[idx] > 5`; otherwise explores down the `home + 0.25 * aura` gradient.
     3. *Returning*: Climbs `nestAura` gradient toward the nest around obstacles.
   - **LTC Continuous-Time Steering ODE**:
     $$\tau_{\text{eff}} = \frac{15.0}{1.0 + 0.05 \cdot \text{sensoryInflux}}, \quad \text{steer} \leftarrow \text{clamp}\!\left(\text{steer} + \frac{\text{desiredSteer} - \text{steer}}{\tau_{\text{eff}}},\ -0.4,\ 0.4\right)$$
5. **Kinematics & Obstacle Collision**: Updates `angle += steer` and moves by `SPEED = 2.0`. Colliding with an obstacle AABB (2 px margin) or outer boundary (`[5, 795] × [5, 595]`) deposits `MAX_SIGNAL` into `deadPheromones`, deflects heading by `±SENSOR_ANGLE + (rng() - 0.5) * 0.5`, zeroes `steer`, and cancels the step.
6. **Cleanup**: Prunes depleted food sources (`amount <= 0`), stores `activeCount`, and increments `frameCount`.

### Pheromone RGBA Visualization (`fillPheromoneRGBA`)
Encodes the `200×150` field into RGBA pixels (`tmpCanvas`, smoothed onto `800×600`):
- **Red**: `deadPheromones` (`min(255, dVal * 1.5)`)
- **Green**: `foodPheromones` (`min(255, fVal * 1.5)`)
- **Blue**: `max(auraVal, min(255, hVal))`
- **Alpha**: `max(auraVal * 0.5, min(255, hVal * 0.8 + fVal + dVal))`

*(Silent scientific simulation — no Web Audio subsystem.)*

## Data Model & State
- **Spatial Grids** (`Float32Array(30000)` each): `homePheromones`, `foodPheromones`, `deadPheromones`, `nestAura`, `homeDirX`, `homeDirY`, `foodDirX`, `foodDirY`.
- **Ant Entity**: `{ id, x, y, angle, steer, mode, role, energy, hasFood, stepsFromNest, stepsFromFood, sharingEnergy, communicating, lastHomePhero, lastFoodPhero, spawnDelay }`.
- **World State**: `nest`, `obstacles[]`, `foodSources[]` (`{ x, y, radius, amount }`), `foodCollected`, `activeCount`, `frameCount`.
- **Telemetry (`getStats()`)**: `{ foodCollected, activeCount, totalAnts, scoutCount, recruitCount, foodSourceCount, frameCount }`.

## UI & Controls
- **Layout**: Full-viewport stage hosting `800×600` `#simCanvas` and floating glassmorphic HUD (`Food Secured`, `Active Swarm`, Recruit/Scout/Aura legend), paired with a `420px` right analytics sidebar (responsive vertical stack below `1024px`) showing the LTC ODE equations, control buttons, and 3 architecture cards.
- **Visual Encoding on Canvas**:
  - Ants (`6×2` rotated rects): Carrying food `#10B981` (emerald), low energy (`< 20`) `#EF4444` (red), `SCOUT` `#06B6D4` (cyan), `RECRUIT` `#9CA3AF` (gray); trophallaxis violet halo (`rgba(192,132,252,0.8)`), step-sync gold ring (`rgba(250,204,21,0.9)`).
  - Food piles scale radius visually as `max(4, radius * (amount / 5000))`.
- **Controls**:
  | Input | Action |
  | :--- | :--- |
  | **Click Canvas** | Drop a new food source (`radius = 25`, `amount = 5000`) at clicked coordinates (renders immediately if paused) |
  | **Restart Swarm** (`#resetBtn`) | Reset all 450 ants, pheromone grids, food sources, and counters |
  | **Pause / Resume** (`#pauseBtn`) | Freeze or resume simulation stepping |
  | **Speed: 1x / 2x** (`#speedBtn`) | Toggle `1` vs `2` simulation steps per animation frame |
- **Automation Hook**: `window.__swarmApp` exposes `sim`, `paused` / `setPaused()`, `speed` / `setSpeed()`, `reset()`, and `render()`.

## Offline & Test Verification
- **Offline Guarantee**: Zero external CDNs or remote stylesheets; 100% local ES modules and inline CSS.
- **Headless Engine Unit Tests** (`4` tests: BFS Queen's Aura peak/wall-blocking/baffle-wrapping, 450-ant ~20% Scout ratio, `addFoodSource` + pheromone trail formation + food collection, RGBA buffer fill & clean `reset()`):
  ```bash
  node --test StigmergySwarm/tests/swarm-engine.test.mjs
  ```
- **CDP Browser Smoke Test** (verifies 0 external refs/CSS URLs, `800×600` canvas with `> 5000` lit pixels, canvas click food drop, `Speed: 2x` toggle, `Pause`/`Resume` frame freeze, and `Restart Swarm` reset via `tests/cdp-harness.mjs`):
  ```bash
  node StigmergySwarm/tests/browser-smoke.mjs
  ```
