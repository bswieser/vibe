# Trumpman — Version Archaeology (`vers.md`)

This document chronicles the complete evolution of **Trumpman** across all files archived in `trumpman/turf/`, including the historical `jwd/` folder (`trumpman/turf/jwd/`) and how it became linked to `trumpman/`.

---

## What Was `D:\Arlene\vibe\jwd/`? (Now `trumpman/turf/jwd/`)

Before `trumpman` existed, `D:\Arlene\vibe\jwd/` held **JWorld Domination** (`© 1999 Octavian Micro Development Inc.`, timestamps `2000-02-12`):
- `jwd/jwd.html` (7.8 KB): Bernie Wieser's 1999 design specification for a real-time 8-player Java multiplayer world-conquest game (the spiritual predecessor to `StrategicConquest/`).
- `jwd/*.gif` (15 files: `grass.gif`, `water.gif`, `trees.gif`, `mountains.gif`, `city.gif`, `infantry.gif`, `artillery.gif`, `missile.gif`, `plane.gif`, `destroyer.gif`, `transport.gif`, `sub.gif`, `carrier.gif`, `warship.gif`, `jworld.gif`): Tiny retro terrain/unit GIF sprites (the same set also archived in `StrategicConquest/turf/unused-images/`).
- `jwd/trump.htm` (9,300 B, `2025-05-23`): An LLM-generated static SVG tile sheet titled *"JWorld Domination - Square Tile SVGs (Revised)"* converting those 1999 GIFs into SVG tiles (complete with a trailing markdown fence and truncated chat commentary on line 197). It was saved under the filename `trump.htm` inside `jwd/`, then copied **byte-for-byte identically** into `trumpman/jwd_svg.htm` when starting the `trumpman/` folder a week later.

**Key finding**: None of the playable Trumpman builds (`trumpman.htm`, `tm1`–`tm5`, `p1`–`p9`) reference any `.gif` or `.svg` assets from `jwd/` — Trumpman renders 100% procedurally on an HTML5 `<canvas>`. Therefore, the entire `jwd/` directory has been archived cleanly inside `trumpman/turf/jwd/`.

---

## Timeline & Lineage (`trumpman/turf/`)

| Stage | Archived Files (`turf/`) | Dates | Key Characteristics | Drift / Findings |
| :--- | :--- | :--- | :--- | :--- |
| **0. Unrelated JWD SVG Tile Sheet** | `turf/jwd/` (`jwd.html`, `trump.htm`, 15 `*.gif`) & `turf/jwd_svg.htm` | 2000-02-12 & 2025-05-23 | 1999 JWorld Domination spec + GIFs, plus LLM SVG tile sheet (`jwd/trump.htm` === `trumpman/jwd_svg.htm`, 9,300 B). | Not used by Trumpman; preserved in `turf/jwd/` for historical completeness. |
| **1. First Prototype** | `turf/trumpman.htm` (31.7 KB, 683 L) | 2025-05-30 01:10 | Single-level Pac-Man maze on Canvas; `💰` cash bags, `🍔` burgers, 4 Cops, basic chase/frightened AI. | No lives, no Tax Collector, no editor, no levels. |
| **2. Generation 1 (`tm1`–`tm5` & `temp.html`)** | `turf/tm1.htm` (51 KB), `tm2.htm` (84 KB), `tm3.htm` (86 KB), `tm4.htm` (108 KB), `tm5.htm` (117 KB), `temp.html` (186 KB) | 2025-05-30 – 2025-06-01 | `tm1` added 4 levels, 3 lives, caught spin animation, invulnerability, proximity evasion, and Level Editor. `tm2`–`tm5` added the **Tax Collector (`T$`)**, Cop pheromone dispersion maps, and inline `runMotionUnitTests()`. | `temp.html` (186 KB) is a corrupted scratch paste of `tm5.htm` where `updateTrumpman`..`runMotionUnitTests` was pasted **twice** in one `<script>` block. |
| **3. Design Spec Capture** | `turf/Trumpman.rtf` (2.84 MB) | 2025-06-01 18:52 | Rich-text specification (*"Trumpman: Game Rules and Dynamics"*) exported with embedded PNG screenshots, bridging `tm5` and the clean `p1` rewrite. | Superseded by clean markdown `spec.md`; kept in `turf/` for archival screenshots. |
| **4. Generation 2 Clean Rewrite (`p1`–`p8`)** | `turf/p1.htm` (57 KB) – `turf/p8.htm` (82 KB) | 2025-06-01 – 2025-06-03 | `p1` rebuilt the game cleanly from `Trumpman.rtf`. `p2`–`p5` refactored movement into deterministic tile-to-tile grid animation (`animateToTargetTile`, `decideNextGridMove*`) + Speed Slider (`0.5x–3.0x`). `p6` upgraded collisions to `circlesOverlap`. `p7`–`p8` added translucent overlay banner and `3-2-1-GO!` countdown. | Iterative stabilization culminating in `p9.htm`. |
| **5. Supreme Court Edition (Pre-Edit Winner)** | `turf/p9.htm` (92 KB, 1,997 L) | 2025-06-03 19:13 | Added once-per-level **Supreme Court Intervention** (`spawnJudge`, `updateJudge`, `drawJudge`, golden `⚖️` Judge clearing Tax Collector for `+500` and Cops for `+100`) and crisp gold circle cash bags. | Winning pre-edit build archived intact in `turf/p9.htm`; had several critical bugs fixed below. |

---

## Bugs Fixed in Active Build (`index.html` + `trumpman-engine.js`)
1. **CRITICAL — `S` Key Collision Broke WASD Down Movement**: In `p9.htm`, `S` triggered Supreme Court Intervention and returned unconditionally, making WASD Down (`S`) completely unusable. Rebound Supreme Court to **`J`** / **`Space`** (plus a clickable HUD button), restoring full `WASD` movement.
2. **CRITICAL — Duplicate `requestAnimationFrame` Loops on Restart / Respawn**: Resetting `lastTime = 0` inside `fullRestartGame`, `handleLifeLostEnd`, and `handleLevelClear` caused `startCountdown()` to launch a *new* parallel `requestAnimationFrame` loop every time, compounding game speed to 2×/3×/4×. Replaced with a single guarded RAF loop and `dt` clamping.
3. **CRITICAL — Tax Collector Missing Braces Bug**: Lines 1175–1176 of `p9.htm` lacked `{}` around `else tc.persistentDx = 0; tc.persistentDy = 0;`, unconditionally zeroing vertical persistence every tile in `RANDOM` mode. Fixed cleanly.
4. **BUG — Uncancelled `setTimeout` on Level Clear**: Pressing Restart (`R`) during the 3-second level-clear banner left a stray timer that hijacked the restarted game. Replaced with deterministic engine `levelClearTimer`.
5. **BUG — Double Life Loss in Same Frame**: Two enemies overlapping Trumpman on the same tick deducted 2 lives in `p9.htm`. Guarded `checkCollisions()` to return immediately on life loss.
6. **BUG — Cop Proximity Evasion Threshold Unit Mismatch**: Compared grid-tile distances against `TILE_SIZE * 0.1` (`2.8` tiles — unreachable in 1 step). Corrected to `0.1` grid tiles.
7. **BUG — Eaten Cop Axis Overshoot & Incomplete Fallback Spawn**: Normalized eaten-cop return vector toward jail spawn and completed `resetEntitiesPostLifeLoss()` fallback initialization.
8. **BUG — Supreme Court Allowed During Countdown & Console Debug Spam**: Restricted Supreme Court trigger to active `PLAYING` state and removed noisy 60-line pause/collision console dumps. Added `localStorage` Best Score persistence and clickable HUD controls.
