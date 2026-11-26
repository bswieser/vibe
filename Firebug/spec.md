# Firebug — Technical Specification (`spec.md`)

## 1. Overview
Retro arcade maze game inspired by classic *Firebug*. Navigate a 22×15 cell maze, collect gasoline cans (`G`), drop fuel behind you, and outrun a burning fuse that follows your exact trail. When the fuse hits dropped gas, flames spread into adjacent maze walls for points. Reach any blue Exit (`E`) to enter the post-exit burnout phase where remaining fuse and fires finish burning before advancing to the next level.

## 2. Project Layout
```
Firebug/
├── index.html                  # Retro Canvas UI, HUD, modal dialog, timer loop & keyboard bindings
├── firebug-engine.js           # Pure headless FirebugGame state machine, maze parser & fire/fuse rules
├── tests/
│   ├── firebug-engine.test.mjs # Headless Node.js unit tests (node:test)
│   └── browser-smoke.mjs       # Automated Chromium CDP end-to-end smoke test
├── spec.md                     # Technical specification
├── vers.md                     # Version archaeology & drift notes
├── readme.md                   # User manual
└── turf/                       # Archived pre-cleanup snapshots (gitignored)
    ├── firebug.htm
    └── firebug1.htm
```

## 3. Data Model & Mechanics
- **Grid**: `22 × 15` cells rendered at `30px` per cell (`660 × 450` canvas).
- **Cell Types**:
  - `EMPTY (0)` — walkable floor
  - `WALL (1)` — impassable until burned down (`MAX_WALL_HEALTH = 5` fire ticks)
  - `GAS_CAN (2)` — collectible yellow `G` cell (`+1` gas carried, `+5` score)
  - `DROPPED_GAS (3)` — cyan puddle placed on an `EMPTY` cell via Spacebar
  - `EXIT (4)` — blue `E` cells at `(20, 3)`, `(1, 7)`, and `(20, 13)`
- **Fuse Rules**:
  - Every move appends the new cell coordinate to `playerPath`.
  - After `FUSE_START_DELAY` (`2000ms`), the fuse head ignites at index `0` (or immediately upon the first move if the player stayed at spawn during the delay) and advances one cell every `FUSE_SPEED` (`250ms`).
  - Only the unburnt portion of `playerPath` from `fuseHeadIndex` to the player is drawn (erasing fuse).
  - If the fuse head reaches the player's current cell while `status === 'playing'`, the game ends (`"Fuse caught you!"`).
  - If the fuse head steps onto `DROPPED_GAS`, `igniteGasRecursive()` performs a 4-way BFS to ignite all orthogonally connected gas cells simultaneously.
- **Fire Spread & Scoring**:
  - Runs every `FIRE_LOGIC_INTERVAL` (`200ms`).
  - `gas_fire` lasts `MAX_FIRE_INTENSITY` (`3`) ticks, igniting adjacent `WALL` cells (`wall_fire`, health `5`) and adjacent `DROPPED_GAS` cells.
  - `wall_fire` decays over `5` ticks while spreading to neighboring walls/gas; upon reaching `0`, the wall becomes `EMPTY` and awards `+10` points.
- **Post-Exit Burnout**:
  - Stepping onto `EXIT` switches `status` to `'exiting'`, pauses the `120s` countdown timer, locks player input, and immediately lights the fuse if it has not started yet.
  - Once `fuseDone === true` and `activeFireEffects.length === 0`, the player receives `+50` level completion bonus, `currentLevel` increments, and the Next Level prompt appears.

## 4. Verification
```bash
node --test Firebug/tests/firebug-engine.test.mjs
node Firebug/tests/browser-smoke.mjs
```
