# Interactive Treasure Chests SVG — Version Archaeology (`vers.md`)

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **Original single-file** | `turf/chest-original.htm` (originally `chest.htm` in repo root) | 2025-05-23 | Standalone SVG animation prototype with 3 chests (closed, open with sliders, animated lid). |
| **Current modular build** | `index.html` + `chest-engine.js` | Current | Moved out of repo root into `TreasureChest/`; extracted wall geometry and lid interpolation math into `chest-engine.js`; added responsive SVG scaling; added headless unit & browser smoke tests. |

No features were dropped from `turf/chest-original.htm`.
