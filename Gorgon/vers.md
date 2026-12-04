# Gorgon — Version Archaeology (`vers.md`)

## Version History

| Version | Location | Last Modified | Size | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **v1 — Base Prototype** | `turf/gorgon.htm` | 2025-05-18 09:26 | 25,801 B | Initial side-scrolling Defender/Gorgon homage (`LEVEL_WIDTH = 2400`). Flat non-wrapping world, simple rectangle primitives, right-facing ship only, 5 humans, radar minimap, and basic Gorgon abduction/rescue loop. |
| **v2 — Enhanced Visuals & Flip** | `turf/gorgon2.htm` | 2025-05-18 09:26 | 32,791 B | Expanded world (`3200px`), dark-blue space theme, Courier New HUD, bidirectional ship flipping (`X` key with 200ms cooldown), directional camera lead, plane vector silhouette, stick-figure humans, diamond Gorgons with eyes, 3-layer parallax jagged mountains, varying-opacity stars, persistent Game Over overlay, and friendly-fire safeguard for captured humans. |
| **v3 — Wrapping World (Winning Base)** | `turf/gorgon3.htm` | 2025-05-18 09:26 | 35,071 B | Converted the world into a seamless cylindrical `2800px` loop (`wrapValue`, `checkWrappedCollision`, triple-drawn `drawEntities`, wrapping radar viewport), updated ship to a delta-wing polygon, and increased laser speed (`9`) and Gorgon spawn rate (`0.007`). |
| **Current modular build** | `index.html` + `gorgon-engine.js` | Current | — | Built on `gorgon3.htm`. Extracted pure headless `GorgonGame` engine (`gorgon-engine.js`) with deterministic RNG support; fixed infinite laser slot lockup, camera wrap snap, player hitbox/draw offset, broken negative-modulo wrap distance, `forEach` splice bugs, parallax mountain drift, and added Restart button, `ArrowUp`/`ArrowDown` & uppercase key support, spawn invulnerability, and unit + CDP smoke tests. |

| **Defender/Gorgon Arcade Overhaul (v2.0)** | `index.html` + `gorgon-engine.js` | Current | — | Replaced inverted V-dip mountain polygons with 3 seamless periodic jagged Defender/Gorgon mountain ranges + glowing amber ridge outline mirrored onto the top radar; upgraded ship, flickering thruster jet, long streaking multi-color plasma beams, animated winged Gorgons with abduction tractor beams, Mutant hunters, Smart Bombs (`B`), auto-facing directional thrust, opening squadron wave, and fairer freefall catch timing. |

## Archaeology & Drift Notes

1. **Progression across v1 → v2 → v3**:
   - `gorgon.htm` established core mechanics (thrust + friction, vertical control, Gorgons abducting humans, mid-air rescue catches, radar) but had a sign error in `loseLife()` (`width/4 - cameraX`) and a one-frame-only Game Over overlay.
   - `gorgon2.htm` introduced bidirectional flight (`X` flip), parallax mountain terrain, and vector sprites.
   - `gorgon3.htm` introduced cylindrical horizontal world wrapping and generalized wrapped rendering/collisions.
2. **Bugs in `gorgon3.htm` fixed in current build**:
   - **Permanent laser lockup**: `updateLasers()` wrapped lasers indefinitely in X and only checked Y bounds (never changing), so missing 7 shots permanently exhausted the `lasers.length < 7` pool. Fixed by adding `LASER_MAX_RANGE = 760` (`distanceTraveled` tracking).
   - **Camera snap across wrap seam**: `updateCamera()` lerped `cameraX` directly toward `player.x - lead`, causing a violent `-2800px` whip whenever the player crossed `x = 0 / 2800`. Fixed using shortest signed wrapped delta (`wrappedDelta()`).
   - **Broken signed wrap distance in JavaScript `%`**: `gorgon3.htm` used `(dx + W/2) % W - W/2`, which yields wrong values when `dx + W/2 < 0` because JS `%` preserves negative sign. Replaced with `wrappedDelta(from, to, max)`.
   - **Player hitbox vs. draw origin mismatch**: `drawPlayer()` translated to `(screenX, player.y)` (center) while `checkWrappedCollision()`, laser spawn, and Y-clamping treated `(player.x, player.y)` as top-left. Unified on top-left coordinates and translated `drawPlayer()` to `(screenX + width/2, player.y + height/2)`.
   - **Mutating arrays inside `.forEach()`**: `updateHumans()`, `updateGorgons()`, and falling-human rescue spliced arrays inside `forEach`, skipping adjacent entries. Replaced with backward `for` loops.
   - **Disappearing parallax mountains after multiple laps**: `layerEffectiveCamX` was not wrapped modulo `LEVEL_WIDTH`, causing mountain strips to scroll permanently off-screen after wrapping the planet. Fixed via `wrapValue(cameraX * parallaxFactor, LEVEL_WIDTH)`.
   - **Missing restart, uppercase keys, and Game Over freeze**: Added Restart button + `R`/`Enter` restart, uppercase `A`/`Z` and `ArrowUp`/`ArrowDown` support, halted active flight on Game Over, and added 90-frame post-respawn invulnerability.

No features were dropped from `turf/gorgon3.htm`.
