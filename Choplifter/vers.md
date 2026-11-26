# Wireframe Choplifter Enhanced — Version Archaeology (`vers.md`)

The `Choplifter/` folder contained **15 files** spanning **three distinct lines of development** from May 20–25, 2025: the 2D Wireframe Choplifter game series (`choplifter*.htm`, `c1..c4.htm`), a Three.js 3D Apache wireframe modeler & SVG sprite exporter tool (`chopper*.htm` + `funk.svg`), and a standalone Three.js 3D rescue prototype (`cl3d.htm`). All 15 originals are preserved in `turf/`.

## 1. 2D Wireframe Choplifter Game Series (Canonical Line)
| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **V1 (`choplifter.htm`)** | `turf/choplifter.htm` | 2025-05-20 | Initial single-level 2D Wireframe Choplifter (705 lines). Featured a dedicated `R` / **Rotate** button, tank enemy, hostage bunkers, landing/pickup/drop-off, and forward bombing. No levels, no minimap, no enemy chopper. |
| **V10 (`choplifter2.htm`)** | `turf/choplifter2.htm` | 2025-05-25 | Adds multi-level progression, expanding world width, enemy base, top-right radar minimap, procedural trees, and double-tap `←`/`→` turning (replacing `R`). |
| **V11 (`choplifter3.htm`)** | `turf/choplifter3.htm` | 2025-05-25 | Refines minimap vertical coordinate mapping (`chopperMinimapY`) and adds `drawMinimap` / `drawDot` / `drawRect` helpers. |
| **V11 (`c1.htm`)** | `turf/c1.htm` | 2025-05-25 | Variant of V11 (10 lines different from `choplifter3.htm`) with an inverted minimap Y formula experiment (`WORLD_HEIGHT - helicopter.worldY`). |
| **V15 (`c2.htm`)** | `turf/c2.htm` | 2025-05-25 | Major expansion (856 lines): introduces Level 2+ **Enemy Chopper AI**, tank running over hostages, hard-landing damage, and centralized `triggerGameOver()`. |
| **V19 (`c3.htm`)** | `turf/c3.htm` | 2025-05-25 | Upgrades helicopter flight from fixed velocity to momentum-based **thrust & drag physics** (`thrustForce`, `dragFactor`), adds hostage target prioritization for tank & enemy chopper, and improves explosion particles. |
| **V21 (`c4.htm`)** | `turf/c4.htm` | 2025-05-25 | Latest 2D snapshot (1060 lines): increases hostage wander speed/frequency, tunes enemy chopper vertical thrust (`maxVerticalSpeed`, `thrustForce`) and strafing bombing offsets (`aiBombingOffsetX`). **Winning baseline.** |
| **Current modular build** | `index.html` + `choplifter-engine.js` | Current | Pure headless `ChoplifterGame` engine extracted from `c4.htm` with seeded RNG, deterministic frame-based transitions, restored `R` / **Rotate** button from `choplifter.htm`, bug fixes below, and full unit + CDP tests. |

## 2. Companion / Tool Experiments (Archived in `turf/`)
| Artifact | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **3D Apache Model & SVG Exporter (`chopper.htm`–`chopper5.htm`)** | `turf/chopper.htm` .. `turf/chopper5.htm` | 2025-05-25 | Progressive Three.js wireframe Apache helicopter authoring tool: `chopper` (controls) → `chopper1` (main rotor) → `chopper2` (tail rotor) → `chopper3` (heuristic SVG line simplification) → `chopper4` (GLB export/import & SVG animation film strip) → `chopper5` (2D film-strip playback controls). |
| **Exported SVG Sprite (`funk.svg`)** | `turf/funk.svg` | 2025-05-25 | 466-line `#ff4500` wireframe Apache helicopter SVG exported from the `chopper3`–`chopper5` SVG tool (`1182×431`). Not loaded by any game file. |
| **3D Choplifter Game Demo (`cl3d.htm`)** | `turf/cl3d.htm` | 2025-05-25 | **Standalone Three.js 3D experiment** ("3D Choplifter Game Demo - Numpad Fix & Persistent Shadows"). Features 8-way numpad/arrow flight, altitude (`A`/`Z`), wireframe toggle (`T`), directional follow-shadows, radar minimap, and yellow ground people who run toward a landed chopper to be picked up. Archived in `turf/` rather than kept as a live companion because it relies on CDN Three.js (`cdn.jsdelivr.net`) and is an early tech demo without enemies, weapons, base drop-off, or win/loss loop—it can be revisited later as its own standalone 3D project. |

## 3. Drift & Bug Fixes vs `turf/c4.htm`
1. **Enemy Chopper player-pursuit AI bug**: `c4.htm` checked `this.targetEntity.type === 'player'` to engage vertical altitude pursuit (`verticalAdjustFactor = 2.2`, `idealY = targetEntity.worldY`) and dive-bombing, but `helicopter` never had a `.type` property (`undefined`), so all three player-pursuit branches were dead code! Fixed by assigning `type: 'player'` to the player helicopter.
2. **Off-by-one Level Cleared banner**: `advanceLevel()` incremented `currentLevel++` *before* calling `showLevelMessage('Level ${currentLevel} Cleared!')`, showing "Level 2 Cleared!" upon finishing Level 1. Fixed to display the completed level number before advancing.
3. **Hostages freezing when chopper takes off or fills up**: In `c4.htm`, once a hostage set `isRunningToChopper = true`, if the chopper lifted off or reached `maxHostages` (8), the hostage remained stuck running in place at the old coordinate forever. Fixed so hostages seamlessly resume wandering until the chopper lands again with open seats.
4. **Game-over reason overwritten**: Bullet kills called `helicopter.damage(10)` (which triggered `"Your helicopter was destroyed!"`) before checking `if (helicopter.health <= 0) triggerGameOver("Your helicopter was shot down!")`, so the shot-down message was unreachable. Fixed by passing the death reason into `damageChopper()`.
5. **Safe-zone protection for disembarking hostages & enemy chopper boundary**: Enemy bullets can no longer kill hostages already inside the base safe zone, and enemy choppers are prevented from drifting into the player's safe zone.
6. **Deterministic level transitions & restored Rotate shortcut**: Replaced `setTimeout(3000)` (which could fire after a restart) with a deterministic 180-frame transition timer, and restored the `R` key / **Rotate** button from `choplifter.htm` alongside the V10–V21 double-tap `←`/`→` turning mechanic.
