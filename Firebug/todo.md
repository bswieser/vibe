# Firebug — TODO & Done-ness Review

- **Status**: `Work-in-Progress / Incomplete`
- **Type**: Game (Retro Arcade Maze)
- **Requirements / Design Spec Needed?**: **YES — Game Progression & Rules Spec Required**
  > `spec.md` describes the single-maze prototype mechanics. A short design spec is needed to define:
  > 1. **Multi-Level Content & Scaling**: Hand-crafted maze pack vs. procedural maze generator, how `FUSE_SPEED`, `INITIAL_GAME_TIME`, and gas pickups scale per level, and whether `gasCarried` resets between levels.
  > 2. **Fire Hazard Rules**: Whether active `gas_fire` / `wall_fire` tiles block movement or kill the player (currently player walks safely through roaring flames).
  > 3. **Exit Unlock Rules**: Prevent the trivial immediate-exit exploit—require a minimum wall-burn %, score target, or key/gas threshold before exits open, vs. pure score-chasing arcade design.
  > 4. **Scoring & Victory**: Endless high-score chase vs. fixed campaign victory screen.

## Critical Bugs & Incomplete Mechanics
- [ ] **Broken `"Play Again?"` Game Over button**: In `index.html`, the Game Over modal's `"Play Again?"` button only sets `startButton.textContent = 'Start Game'` and **does not actually restart the game**.
- [ ] **Multi-level progression is stubbed to 1 identical maze**: `advanceToNextLevel()` (`firebug-engine.js`) reloads the exact same hardcoded `INITIAL_MAZE_LAYOUT` with identical `FUSE_SPEED` (`250ms`), `FUSE_START_DELAY` (`2000ms`), and `INITIAL_GAME_TIME` (`120s`), without resetting `gasCarried`.
- [ ] **Active fire cannot harm the player**: `igniteGasRecursive()` turns burning gas into `EMPTY` and `movePlayer()` never checks `activeFireEffects`, letting the player stroll through active flames.
- [ ] **Trivial exit exploit**: Nothing gates the 3 exits (`E`); the left exit `(1, 7)` is reachable in seconds without picking up gas or burning any walls.

## Polish & Tech Debt
- [ ] Add Pause (`P`), `localStorage` High Score tracking, and procedural Web Audio SFX (gas pickup, puddle drop, fuse crackle, wall burn, exit, death).
- [ ] Remove external Google Fonts `<link>` in `index.html` for full offline parity.

## What Already Works
- Clean zero-DOM `firebug-engine.js` with `22×15` grid, `G` gas pickups, `Space` gas puddles, 2s-delayed burning fuse erasing `playerPath`, 4-way BFS chain ignition (`gas_fire` → `wall_fire`), 120s timer, and post-exit burnout bonus.
