# Broadsides — Version Archaeology (`vers.md`)

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **v1 (HTML prototype)** | `turf/broadside.htm` (569 bytes) | 2025-05-18 09:50 | Initial minimal HTML shell referencing missing `style.css` and `game.js`. Displays wind direction/speed and player/AI hull & sail numbers (`windDirection`, `windSpeed`). |
| **v1 (JS prototype)** | `turf/game.js` (13,497 bytes) | 2025-05-18 09:51 | Initial 2D naval combat script: simple rectangle+bow ships (`20×40`), 1 cannonball per side (`2000ms` reload), rudimentary chase/flee AI that turned its bow toward the player rather than aligning broadsides, no game-over UI, no ramming, no wind rose. |
| **v2 (HTML expanded)** | `turf/broadside1.htm` (1,474 bytes) | 2025-05-18 10:14 | Winning HTML baseline: added inline CSS layout, `#playerSailSetting` readout, renamed wind spans to `#windInfo` / `#windSpeedInfo`, added `#gameOverMessage` overlay, loaded `game1.js`. Still kept broken `<link rel="stylesheet" href="style.css">` (404). |
| **v2 (JS expanded)** | `turf/game1.js` (24,553 bytes) | 2025-05-18 10:14 | Winning JS baseline (+23 min): full frigate rendering (bow, stern, mast, damage-tinted sails, furled yardarm, tatter holes, hull cracks, 3 cannons per side), 3-ball staggered broadsides (`3000ms` reload), normalized wind speed (`2–7` knots shifting every `15s`), compass rose & dynamic wind arrow, broadside-seeking AI, ramming collision with knockback & cooldown, and Game Over / Victory state. |
| **IDE metadata** | `turf/Broadsides.iml`, `turf/.idea/`, `turf/src/` | 2025-05-18 09:49–10:33 | IntelliJ IDEA module definition, workspace config, and empty `src/` folder archived out of the project root. |
| **Current modular build** | `index.html` + `broadsides-engine.js` | Current | Built from `broadside1.htm` + `game1.js`; extracted pure zero-DOM `BroadsidesEngine` ES module with seeded PRNG, removed broken `style.css` link, fixed angular wrap-around, NaN division, array-mutation, flicker, and frame-rate bugs, added Restart/Play Again and direct `0`–`5` sail keys, plus Node unit tests and Chromium CDP smoke test. |

## Archaeology & Drift Notes

Comparing `broadside.htm`/`game.js` (v1) against `broadside1.htm`/`game1.js` (v2) confirmed that v2 is a strict, substantial evolution over v1. Detailed code review of v2 uncovered the following bugs fixed in the clean modular build:

1. **Missing `style.css` 404**: Both `broadside.htm` and `broadside1.htm` linked `style.css`, which never existed in the directory, generating a console/network 404 error on every load. Removed and replaced with complete self-contained styles in `index.html`.
2. **Double sail-setting scaling (v1) & unused `deltaTime` (v2)**: v1 multiplied by `currentSailSetting / 5` twice and multiplied by raw `wind.speed` (making ships move 5× faster than intended). v2 fixed the speed formula (`wind.speed / 5`) and computed `deltaTime` in `gameLoop()`, but never applied `deltaTime` to physics, causing high-refresh monitors (120–144 Hz) to run at 2×+ speed. Fixed with 60 fps-normalized `dtScale` clamped to 250 ms.
3. **AI `0 / 2π` angular wrap-around bug**: `game1.js` computed `Math.abs(normalizeAngle(ai.angle + Math.PI / 2) - angleToPlayer)` and `Math.abs(normalizeAngle(ai.angle - idealAngle))`, neither of which wraps across `0 / 2π`. Crossing North caused the AI to refuse to fire and pick the wrong broadside turn direction. Fixed using `shortestAngleDiff(from, to)` in `[-π, π]`.
4. **`NaN` corruption when sails reach 0% or ships overlap exactly**: In `game1.js`, `this.speed / (this.baseMaxSpeed * (this.sailHealth / 100))` divided by zero when `sailHealth === 0`, setting `ship.angle = NaN`. Similarly, ramming knockback divided by `distanceRam` without guarding `0`. Both are now guarded safely.
5. **Mutating `projectiles` inside `forEach()`**: `checkCollisions()` spliced elements out of `projectiles` during `forEach`, silently skipping the next projectile on every hit or expiration. Replaced with reverse-index iteration.
6. **Per-frame `Math.random()` visual flicker**: Hull cracks and sail tatter holes in `game1.js` called `Math.random()` inside `draw()`, flickering at 60 Hz. Replaced with deterministic per-ship offsets generated once at spawn.
7. **Unbounded `setInterval` & missing Play Again**: `game1.js` started an uncanceled `setInterval` for wind shifts and lacked a Play Again / Restart control (noted as a TODO comment). Wind shifting and cannon reload timers now advance deterministically inside `BroadsidesEngine.step(dtMs)`, with a working **Play Again** / **Restart Battle** button and `R` shortcut.
8. **Simultaneous sinking**: If ramming reduced both hulls to `0` on the same tick, v2 always declared `'ai'` the winner because player damage ran first. Now evaluated after all step damage, yielding `'draw'` on simultaneous sinking.

No gameplay features were dropped from `turf/broadside1.htm` or `turf/game1.js`.
