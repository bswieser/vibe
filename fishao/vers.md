# FishAO (Fishing Game AO) — Version Archaeology (`vers.md`)

| Version / File | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **Original HTML (`fiahao.htm`)** | `turf/fiahao.htm` | 2025-05-18 | Original entry page with filename typo (`fiahao.htm`); linked `style.css` and `game.js` with an 800×600 `<canvas>`, `#scoreDisplay`, and `#timerDisplay`. |
| **Original Engine (`game.js`)** | `turf/game.js` | 2025-05-18 | Monolithic canvas loop implementing `IDLE → CASTING → WAITING_FOR_BITE → FIGHTING_FISH → CAUGHT / LOST`, 3 fish tiers (Minnow 10 pts, Bass 50 pts, Tuna 100 pts), and a tension sweet-spot fight gauge. |
| **Original Styles (`style.css`)** | `turf/style.css` | 2025-05-18 | Minimal flex layout with sky-blue canvas background. |
| **IntelliJ Metadata (`fishao.iml`, `.idea/`, `src/`)** | `turf/fishao.iml`, `turf/.idea/`, `turf/src/` | 2025-05-18 | Unused IntelliJ IDEA Java module descriptor and empty `src/` folder; archived to keep the web project clean. |
| **Current Modular Build** | `index.html` + `fishao-engine.js` | Current | Canonical `index.html` entry point with pure headless ES module `fishao-engine.js`, bug fixes, on-screen controls, enhanced visuals, and full Node + CDP test coverage. |

## Drift & Bug Fixes Applied from `turf/game.js`
1. **Fixed invisible catch/loss outcome screen**: `turf/game.js` cleared `currentFish = null` inside `checkCatchResult()` immediately before `drawFish()` checked `gameState === 'CAUGHT' && currentFish`, so the caught fish graphic and result banner never displayed. `fishao-engine.js` now preserves `lastOutcomeFish` until the result timer expires or a new cast starts.
2. **Eliminated `setTimeout` race conditions**: `turf/game.js` scheduled uncancelled `setTimeout` callbacks for both bite arrival and the 2-second post-catch reset, causing rapid Spacebar recasts to get wiped mid-cast back to `IDLE`. All timers (`biteTimer`, `resultTimer`, `fightTimer`, `pullChangeTimer`) are now stepped deterministically via `stepFishao(state, dt)`.
3. **Fixed unwinnable counter-pull math**: `turf/game.js` multiplied `PLAYER_PULL_STRENGTH (0.8) * (strength * 0.8) = 0.64 * strength` against `fishPullEffect = 1.0 * strength`, making it mathematically impossible for a player to overpower a fish's pull. Upgraded `playerPullMultiplier` to `1.35` so active counter-pulling reliably returns the indicator to the sweet spot.
4. **Fixed initial frame & tab-switch `deltaTime` spikes**: `turf/game.js` called `gameLoop(0)` synchronously before `requestAnimationFrame` timestamps began and did not clamp `deltaTime`. `stepFishao` clamps `dt` to `maxDt = 0.1s` and initializes `lastTimestamp` lazily.
5. **Separated geometry from rendering & added feedback**: Moved `computeRodTip()` into `fishao-engine.js`, added `A`/`D` keys plus touch/mouse Cast & Pull buttons, prevented Space/Arrow page scrolling, rendered a struggling fish during fights, and surfaced "Nothing bit" feedback cleanly in `#statusDisplay`.
