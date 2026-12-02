# Multi-Snake Showdown — Version Archaeology (`vers.md`)

| Version / File | Location | Size | Notes |
| :--- | :--- | :--- | :--- |
| **Original Single-File Prototype (`snakes.htm`)** | `turf/snakes.htm` | 31,262 B | Monolithic HTML/JS arcade prototype on a `40×40` grid (`400×400` canvas, 1 Human vs 3 AI snakes, orange fruits + brown dead-snake carrion). Contained multiple gameplay bugs documented below. |
| **Current Offline Modular Build** | `index.html` + `multisnake-engine.js` | Current | Extracted pure zero-DOM ES module `MultiSnakeEngine`, upgraded to a vibrant `600×600` neon-grid arena with live **Snake Standings** leaderboard, configurable `3`/`4`/`5` AI opponents, `Normal`/`Fast` speed presets, Pause (`P`), Web Audio SFX + Mute (`M`), High Score persistence, and full headless + CDP smoke test coverage. |

## Prototype Bugs Fixed from `turf/snakes.htm`
1. **Fixed Out-of-Bounds & Self-Crashing AI Spawns**: `snakes.htm` spawned AI bodies horizontally at `[x, x-1, x-2]` without clamping `x >= 2` and assigned a random `initialDirection` (including `'left'`, immediately driving into its own neck on tick 1). `_findSafeAiSpawn()` now aligns trailing segments behind the initial direction, enforces safe margins and a 4-cell clear forward runway, and prevents overlap.
2. **Restored Unreachable Tail-Bite Elimination Mechanic**: In `snakes.htm`, the body-collision loop (`i = 1; i < otherSnake.segments.length`) killed the snake before reaching the head-vs-tail check (`otherSnake.getTail()`), making tail-biting dead code. Limiting body checks to `1 .. length - 2` restores the intended predatory tail-bite rule for strictly longer snakes.
3. **Fixed Double `setInterval` Leak on Load**: `initGame()` called `resetGame()` (which called `startGameLoop()`) and immediately called `startGameLoop()` a second time, running two overlapping intervals on first load. Replaced with a single fixed-timestep `requestAnimationFrame` accumulator.
4. **Upgraded Input Buffer**: Replaced single-slot `humanInputBuffer` (where rapid two-key turns could overwrite the first turn and drop input or risk reversal) with a 2-slot `inputQueue` strictly rejecting 180° self-reversals.
5. **Upgraded AI Decision Timing & Pathing**: Moved AI direction selection BEFORE movement (instead of after movement), eliminated unused `nextPos` calculations, and added bounded BFS open-space awareness plus contested-head avoidance so AI snakes hunt fruit/carrion intelligently without trivially trapping themselves.
6. **Eliminated `forEach` + `splice` Mutations**: Replaced in-loop array mutations on `fruits` and `deadFood` with safe reverse-indexed loops.
