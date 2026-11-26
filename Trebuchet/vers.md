# Trebuchet Lab — Version Archaeology (`vers.md`)

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **Original simulator** | `turf/pie-original.htm` (originally `pie.htm` in repo root) | 2026-06-03 | Single-file Trebuchet Simulator Pro with Verlet physics, live prediction HUD, and a Firebase Cloud Save stub that depended on unavailable `__firebase_config` globals. |
| **Original drill blueprint** | `turf/trbb-original.htm` (originally `trbb.htm` in repo root) | 2026-06-08 | Standalone 54" 2×4 fir throwing arm SVG drill map showing eye bolts, 1.25" OD pipe cradle, and release spike angles. |
| **Current modular build** | `index.html` + `trebuchet-engine.js` + `blueprint.html` | Current | Grouped both root files into `Trebuchet/`; extracted pure headless `trebuchet-engine.js`; **replaced broken Firebase Cloud Save with working `localStorage` Save/Load/Delete** (and removed external Firebase CDN imports); added direct **Arm Drill Map** button linking to `blueprint.html`; clamped `autoScaleParams` to slider ranges; added unit & CDP smoke tests. |

No features were dropped; Cloud Save was upgraded to functional local persistence.
