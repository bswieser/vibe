# Vector Sabotage — Version Archaeology (`vers.md`)

| Version / File | Location | Date | Size | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **v0.1 Prototype (`sabotage.htm`)** | `turf/sabotage.htm` | 2025-05-20 | 32,028 B | Initial "Vector Sabotage" Canvas arcade game: turret rotation/firing (`ArrowLeft`/`ArrowRight`, `Space`/`ArrowUp`), helicopters, paratroopers, planes, bombs, `MAX_LANDED_SIDE = 4`, `MAX_LANDED_PLATFORM = 1`. |
| **v0.2 Landed Troops (`s1.htm`)** | `turf/s1.htm` | 2025-05-22 | 37,696 B | Rebalanced scoring (Paratrooper 10, Helicopter 25, Plane 50, Bomb 5), raised overrun threshold to `MAX_LANDED_SIDE_TROOPERS = 5`, added running/attacking paratrooper phases and turret-platform squash splats. |
| **v0.3 Waves (`s2.htm`)** | `turf/s2.htm` | 2025-05-22 | 38,671 B | Simplified HUD to `Landed (L/R): 0/0` and introduced multi-wave progression with `waveNoticeActive`. |
| **v0.4 UI Refinements (`s3.htm`)** | `turf/s3.htm` | 2025-05-22 | 37,807 B | Added dedicated `waveNoticeOverlay` and formatted Game Over summary (`Final Score`, `Wave Reached`). |
| **v0.5 Click Controls (`s4.htm`)** | `turf/s4.htm` | 2025-05-22 | 32,305 B | Added click-to-aim-and-fire (`aimAndShootAt` smooth turret tracking) and Wave 1 spawn pacing. |
| **v0.6 Animation Fixes (`s5.htm`)** | `turf/s5.htm` | 2025-05-22 | 33,121 B | Refined stick-figure paratrooper animations and ground-landing alignment. |
| **v0.7 Asset Debugger (`d1.htm`)** | `turf/d1.htm` | 2025-05-22 | 47,914 B | Introduced `'D'` Asset Debugger overlay, JSON-driven `paratrooperPoses`, `helicopterShapeData`, `planeShapeData`, `drawShapeFromData`, and `Randomize Paratrooper Angles`. |
| **Recovery Snapshot (`recover.txt`)** | `turf/recover.txt` | 2025-05-22 | 46,475 B | Saved HTML recovery backup ("Debug Animation Refinements") slightly behind `d1.htm` (predates `helicopterShapeData`/`drawShapeFromData` and angle randomization). |
| **v0.8 Diagnostics (`d2.htm`)** | `turf/d2.htm` | 2025-05-22 | 66,298 B | Added `Simple Draw (Rectangles)` toggle, `'J'` on-demand jet spawn hotkey, and expanded aircraft vector polygons. |
| **v0.9 Geometry Tuning (`d3.htm`)** | `turf/d3.htm` | 2025-05-22 | 67,839 B | Refined helicopter rotor pivots and aircraft vector shapes inside drawing diagnostics. |
| **v1.0 Destruction & Sliders (`d4.htm`)** | `turf/d4.htm` | 2025-05-23 | 87,156 B | Added interactive pose sliders + `Copy All Debug Data`, bomb `createMushroomCloud`, `Turret.shatter()` rubble + `activateFireEffect()` flames, and 3-second `startGameOverAnimation` before Game Over modal. |
| **v1.1 Pause & Heli Art (`d5.htm`)** | `turf/d5.htm` | 2025-05-23 | 90,075 B | Added Backquote (`` ` ``) Pause mode with `pauseOverlay` and detailed green military helicopter fuselage, cockpit glass, twin engine housings, and landing skids. |
| **v1.2 Finalized Poses (`fin1.htm`)** | `turf/fin1.htm` | 2025-05-23 | 92,988 B | Winning pre-refactor baseline. Baked in hand-tuned `paratrooperPoses` exported from the pose debugger. |
| **Unrelated Reference (`spacewardho.txt`)** | `turf/spacewardho.txt` | 2025-05-30 | 90,355 B | Unrelated Archive.org OCR text dump of the *Spaceward Ho! 3.0.1 Manual* (Delta Tao Software) — archived as non-project notes. |
| **Unrelated Personal Draft (`ltr.dr`)** | `turf/ltr.dr` | 2025-05-28 | 5,693 B | Unrelated personal draft document mistakenly saved in the folder — archived to `turf/`. |
| **Current modular build** | `index.html` + `sabotage-engine.js` | Current | — | Canonical entry point built on `fin1.htm` with pure headless ES module `SabotageEngine` and bug fixes below. (Empty `New folder/` also removed.) |

## Drift & Bug Fixes Applied
1. **No Dropped Features**: Preserved all `fin1.htm` gameplay, visual effects, and diagnostic tools: turret keyboard + click-aim tracking, helicopter/paratrooper/plane/bomb waves, parachute shooting & fast-fall splats, platform squashes, turret shatter + fire + mushroom cloud 3-second game-over animation, Pause, Jet spawn (`J`), Simple Draw toggle, and the full `'D'` Asset Debugger with sliders, animation toggle, angle randomizer, and JSON copy/apply.
2. **Eliminated Leaked `setTimeout` Wave & Spawn Timers**: In `fin1.htm`, `spawnEnemiesForWave()` and `checkWaveCompletion()` scheduled untracked `setTimeout` callbacks that kept firing while paused or leaked extra helicopters/planes into a newly restarted game. Replaced with deterministic frame-counted `spawnQueue` and `waveNoticeFrames` inside `SabotageEngine.step()`.
3. **Prevented Premature Wave Completion**: `checkWaveCompletion()` now verifies `spawnQueue.length === 0` before advancing waves, preventing early wave transitions when players destroy the first helicopter before subsequent helicopters in the same wave spawn.
4. **Fixed Double-Trigger Bomb Game Over & Stale Message State**: Guarded bomb ground impacts with `!gameOver && !gameOverAnimationActive` so a second bomb cannot reset the 3-second death sequence, and moved `gameOverReason` into `SabotageEngine` so it resets cleanly on every restart.
5. **Fixed Input Edge Cases**: Added `P` alongside Backquote (`` ` ``) for Pause, scaled canvas click coordinates by `canvas.width / rect.width` for responsive displays, cleared held keys on window `blur`, and upgraded clipboard copy to use `navigator.clipboard.writeText` with fallback.
