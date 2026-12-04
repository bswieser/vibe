# Choplifter 3D — Version Archaeology (`vers.md`)

## Lineage
| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **Original Prototype (`cl3d.htm`)** | `turf/cl3d-original.htm` (copied from `Choplifter/turf/cl3d.htm`) | 2025-05-25 | "3D Choplifter Game Demo - Numpad Fix & Persistent Shadows" (465 lines). Built with Three.js r128 loaded from `cdn.jsdelivr.net`. Introduced 8-way Arrow/Numpad flight, `A`/`Z` altitude, smooth yaw lerping with sharp-turn speed penalty, `T` wireframe toggle, follow camera + shadow frustum, top-right radar minimap, and yellow ground people who run toward a landed helicopter. |
| **Standalone Modular Release (v1.0)** | `index.html` + `choplifter3d-engine.js` | Current | Promoted into a standalone top-level project with zero external CDN dependencies, pure headless 3D simulation engine, Canvas 2D perspective/painter's-algorithm renderer, Home Helipad rescue loop, and full unit + CDP smoke tests. |

| **Combat, Leveling & Multi-Cam Release (v2.0)** | `index.html` + `choplifter3d-engine.js` | Current | Added survivor-hunting Ground Raider tanks, Level 2+ Enemy Attack Choppers, player nose cannon (`Space`), helicopter Hull HP (`100`) with Home Helipad repair, finite per-level waves & automatic level-ups, `crashed` / `all_lost` Game Over modal, and live switchable **Tactical (`1`)**, **3rd-Person Chase (`2`)**, and **1st-Person POV Cockpit (`3`)** 3D camera views (`V` to cycle). |

## Key Improvements & Fixes vs `turf/cl3d-original.htm`
1. **100% Offline Zero-CDN 3D Renderer**: Replaced the `cdn.jsdelivr.net` Three.js dependency with a self-contained Canvas 2D perspective 3D engine featuring near-plane clipping, backface culling, flat directional lighting, soft altitude-responsive ground shadows, and instant `T` Solid/Wireframe toggling.
2. **Upgraded 3D Helicopter Geometry**: Replaced the boxy cylinder/floating-parts prototype mesh with a tapered tail boom (thick at fuselage → thin at tail), horizontal stabilizers + vertical tail fin, and connected landing skids anchored to the fuselage via angled struts and crossbars.
3. **Complete Rescue Gameplay Loop**: Added the glowing blue **Home Helipad** at `(0, 0)`, an 8-passenger onboard capacity counter, base drop-off banking, off-radar helipad edge pointer, and an **Instant Rescue** toggle (`M`) to preserve the original prototype's instant-pickup behavior.
4. **Expanded Controls & Page-Scroll Protection**: Added `Q`/`E` and `PageUp`/`PageDown` altitude bindings, `W`/`S`/`D` + toggleable full **WASD Mode** (`C`), `R` mission reset, `window.blur` key cleanup, and `preventDefault()` on Arrow/Space/Page keys.
5. **Minimap Heading & Determinism Fixes**: Corrected the minimap helicopter chevron rotation so the red nose always points in the true flight direction, replaced `Date.now()` person-bobbing with deterministic simulation ticks, and added a seeded Mulberry32 PRNG for reproducible tests.
