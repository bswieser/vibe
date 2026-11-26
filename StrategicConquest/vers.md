# Strategic Conquest — Version Archaeology (`vers.md`)

This document tracks the evolution, drift, and archived prototypes stored locally in `StrategicConquest/turf/` so you can see what existed in earlier clone-and-go iterations and whether anything in `turf/` still holds value.

---

## Timeline & Lineage

| Stage | Archived Files (`turf/`) | Dates | Key Characteristics | Drift / Value Notes |
| :--- | :--- | :--- | :--- | :--- |
| **1. Early Monolithic Prototypes** | `turf/bak/stratcon.htm`, `sc1.htm`–`sc8-workin.htm`, `test.htm` | 2025-05-22 – 2025-06-04 | Single-file HTML canvas grid, basic unit sprites, early modals, initial Fog of War and combat loops. | Completely superseded; kept only for historical reference. `stratcon.htm` and `sc1.htm` are byte-identical (74,010 B). |
| **2. Prototype Series `p9`–`p14` & `dingus`** | `turf/bak/p9.htm`, `p10.htm`, `partially11.htm`, `patrially12.htm`, `p12.htm`, `p13.htm`, `p14.htm`, `dingus.htm`, `New Text Document*.txt` | 2025-06-05 – 2025-06-09 | Iterative experiments with AI behavior, transport loading, city modals, and combat balance. | Intermediate scratch snapshots (`New Text Document*.txt` are full HTML dumps); all working features were consolidated into `sc-r1`..`sc-rc7`. |
| **3. Release Candidates `sc-r1` – `sc-rc6`** | `turf/bak/sc-r1.htm` – `sc-r5.htm`, `sc-rc6.htm` | 2025-06-10 – 2025-06-11 | Stabilizing movement, fog of war, bomber blast mechanics, and AI turns. | Superseded by `sc-rc7-gm.htm`. |
| **4. RC7 Golden Master** | `turf/sc-rc7-gm.htm` (112 KB, duplicates in `turf/bak-1/` and `turf/New folder/`) | 2025-06-15 | Complete monolithic playable build with Firebase Save/Load stub, simple random map generator, RC7 AI loop, and GIF/PNG sprites. | Good reference benchmark for classic single-file pacing; Save/Load depended on Firebase sandbox globals (replaced with `localStorage` in current build). |
| **5. Standalone Terrain Generator Experiments** | `turf/mapdemo.htm` (38 KB), `turf/terraingen.htm` (26 KB) | 2025-06-04 – 2025-06-16 | Standalone procedural landmass growth, coastline erosion, lake filling, and island classification sandboxes. | Extracted cleanly into active `map-generator.js` with seeded RNG support. `terraingen.htm` still useful if you ever want a standalone visual map-tuning sandbox. |
| **6. Refactors 1 & 2** | `turf/stratcon-rf1.html`, `turf/stratcon-rf2.html`, `turf/temo.html` | 2025-06-19 | Single-file builds integrating the procedural terrain generator and an early `AIController` class. | Superseded by the modular RF3 split. |
| **7. Refactor 3 Split (Pre-Audit)** | `turf/New folder/*.js`, `turf/bak-1/*.js`, `turf/bak-3/*`, `turf/rf3-original/*` | 2025-06-19 – 2025-06-21 | First split into `stratcon-rf3.htm` + 4 ES modules (`ui-controller.js`, `game-engine.js`, `ai-controller.js`, `map-generator.js`). | **Known regressions introduced during that split** (all fixed in current active version): unreachable combat triggers, frozen AI moves, ES-module `const` assignment crash on game over, static minimap fog, unwired Next Unit / Save / Load buttons. |
| **8. Unused Legacy GIF Sprites** | `turf/unused-images/*.gif` (14 files from 2000-02-12) | 2000-02-12 | Original small `.gif` icons (`artillery.gif`, `warship.gif`, `infantry.gif`, etc., shared with `jwd/`). | Active build uses crisp 20×20 PNG sprites in `images/`. Kept in `turf/` only as nostalgic art assets. |

---

## Active Version (Current Root)

The clean active version (`stratcon-rf3.htm` + `game-engine.js` + `ai-controller.js` + `map-generator.js` + `ui-controller.js` + `sound-engine.js`) resolves all RF3 split regressions and adds:
- Pure headless `GameEngine` and `AIController` (zero DOM dependencies, deterministic seeded RNG).
- Procedural Web Audio sound effects (`sound-engine.js`).
- 3-state Transport/Carrier load/unload bar, Patrol routes (`A ⇄ B`), God Mode (`G`), Auto Play (`A`), and `localStorage` Save/Load.
- Full headless test suite (`tests/game-engine.test.mjs`) and Chromium CDP smoke test (`tests/browser-smoke.mjs`).
