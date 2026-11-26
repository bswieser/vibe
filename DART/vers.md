# Project DART: Orbital Defense — Version Archaeology (`vers.md`)

| Version | Location | Date | Size | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **v1.1 Baseline** | `turf/dart.htm` | 2026-03-14 | 27,328 B | Full Canvas orbital defense game: Newtonian Earth gravity, hold-to-charge kinetic impactors, momentum transfer + asteroid fragmentation, 150-frame trajectory prediction, 10-second Orbital Capture (+1000 & mining laser), wave progression, and Game Over overlay. Spawned asteroids on direct straight-line trajectories aimed inside `0.8 × EARTH_RADIUS`. |
| **v1.1 Curved Trajectories** | `turf/dart2-original.htm` (originally `dart2.htm`) | 2026-05-07 | 28,730 B | Strict superset of `dart.htm`. Doubled trajectory prediction horizon (`150 → 300` frames) and upgraded `spawnAsteroid` with a 20-trial physics simulation that selects the maximum-curvature tangential velocity still guaranteed to impact Earth within 400 steps (with straight-line fallback). |
| **Current modular build (v1.2)** | `index.html` + `dart-engine.js` | Current | — | Canonical entry point built on `dart2.htm` with pure headless ES module `DartEngine` and bug fixes listed below. |

## Drift & Bug Fixes Applied
1. **No Dropped Features**: Preserved all `dart2.htm` features including 300-frame trajectory prediction, 20-trial curved collision-course spawning, momentum transfer, fragmentation, and 600-frame Orbital Capture mining lasers.
2. **Fixed Out-of-Bounds Double-Splice Bug**: In `dart.htm`/`dart2.htm`, destroying an asteroid inside the missile collision loop spliced `asteroids[i]` and broke out, then fell through to the out-of-bounds check on stale local variable `a`, risking splicing an unrelated asteroid. Fixed with an explicit `destroyed` flag.
3. **Fixed Module Event Binding & Ghost Firing**: Replaced inline `onclick="startGame()"` (incompatible with ES modules) with an explicit `addEventListener('click', ...)`, ignored `mousedown` events on buttons, cleared charge on window blur, and added `Space` charge/fire + `Enter`/`R` restart shortcuts.
4. **Fixed `Levels Cleared` Count**: Previously displayed the current `level` on Game Over (so dying on Level 1 reported "Levels Cleared: 1"). Now accurately tracks completed levels (`levelsCleared`).
5. **Fixed Cumulative Screen Shake & Render-Side Mutation**: Replaced `ctx.translate` + `setTimeout(() => ctx.setTransform(...))` with deterministic frame-scoped `ctx.save()/translate()/restore()`, and moved `miningLasers` lifetime decay out of `draw()` into `engine.step()`.
6. **Hardened Physics Edge Cases**: Guarded `dist < 10` inside trajectory prediction and spawn simulations to prevent singularity division-by-zero, defaulted zero-length aim vectors (clicking Earth center) upward, enforced minimum `1` damage on Earth impacts, and cancelled overlapping notification fade timers.
