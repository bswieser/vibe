# Thor's Patrol (B.C.'s Quest for Tires) — Version Archaeology (`vers.md`)

| Version | Location | Date | Size | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **v0 Prototype ("Mini Quest for Tires")** | `turf/bcqft.htm` | 2025-05-19 | 6,800 B | Early DOM-div prototype (600×300 viewport, pink block Thor, grey ground rocks, brown flying branch obstacles). Introduced jumping (`Space`/`↑`), **ducking (`↓`) under overhead branches**, and progressive `spawnInterval` tightening every 10 points. No restart button (refresh required); called unused `clearInterval(gameLoopInterval)` despite using `requestAnimationFrame`. |
| **v1 Enhanced ("Quest for Tires - Enhanced")** | `turf/bcqft1-original.htm` (originally `bcqft1.htm`) | 2025-05-20 | 33,399 B | Major visual & physics overhaul: 800×450 viewport, sky + drifting SVG clouds, seamless tileable parallax mountains, SVG Thor on a stone wheel, rock/cactus/pit obstacles, gravity-driven jump physics, manual speed controls (`←`/`→`, 1.5–7.0), on-screen touch buttons, crash ragdoll animation (tumbling Thor + bouncing stone wheel), and Game Over overlay with Restart (`Enter`/`R`). |
| **Current modular build** | `index.html` + `bcqft-engine.js` | Current | — | Canonical entry point with pure headless ES module `BcqftEngine`. Restores dropped v0 features and fixes all v1 bugs listed below. |

## Drift & Bug Fixes Applied
1. **Restored Ducking & Overhead Branches (dropped in `bcqft1.htm`)**: Re-introduced `ArrowDown` / `S` (and an on-screen `↓` button) to crouch with a dedicated crouching Thor SVG and reduced hitbox (`42px` vs `75px`), plus overhead prehistoric `branch` obstacles (`y = 108px`) that hit standing Thor and cleanly clear ducking Thor.
2. **Frame-Rate Independent Physics**: Normalized jump gravity, obstacle scroll, mountain/cloud parallax, and death ragdoll physics against `deltaTime` (clamped to 50ms) so gameplay runs identically on 60Hz, 120Hz, and 144Hz monitors.
3. **Fixed Speed Progression & Spawn Tightening**: In `bcqft1.htm`, every 7 points bumped `gameSpeed` without updating `baseGameSpeed` (so pressing `←`/`→` snapped speed backward), and `spawnInterval` never tightened. Both now scale smoothly together with a safe minimum inter-obstacle gap.
4. **Fixed Distinct 4-Frame Pedaling Animation**: `bcqft1.htm` duplicated SVG frame 1 into frame 3 and frame 2 into frame 4. All 4 frames now alternate left/right leg strokes and rotate the stone wheel spoke.
5. **Fixed Game Over Layout & Timer Race**: Added `flex-direction: column` to `#gameOverMessage` (so title, reason, score, and Restart button stack vertically instead of horizontally) and moved the Game Over modal delay into deterministic engine time (eliminating uncancelled `setTimeout` races on fast restarts).
6. **Fixed Bouncing Wheel Floor**: Wheel now bounces along ground level (`y = 60px`) instead of underground (`y = 0px`) unless Thor fell into a pit.
7. **Zero-DOM Collision Detection & Keyboard Polish**: Replaced DOM `getBoundingClientRect()` collision checks with deterministic world-space AABB checks inside `bcqft-engine.js`, prevented default browser scrolling on Space/Arrow keys, and added persistent `Best` score tracking.
