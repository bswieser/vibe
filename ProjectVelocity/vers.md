# Project Velocity — Version Archaeology (`vers.md`)

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **Original single-file** | `turf/cash-original.htm` (originally `cash.htm` in repo root) | 2025-07-15 | Static glassmorphism dashboard mockup with stubbed prompt text and hardcoded non-interactive `XYZ`/`ABC` rows. |
| **Current modular build** | `index.html` + `velocity-engine.js` | Current | Moved out of repo root into `ProjectVelocity/`; extracted `VelocityState` & prompt merger into `velocity-engine.js`; expanded prompt templates to merge Dropzone data dynamically + added **Copy Prompt** button; made watchlist interactive (add ticker, toggle `BUY`/`SELL` status, remove row) with automatic `localStorage` persistence; added unit & CDP smoke tests. |

No features were dropped from `turf/cash-original.htm`.
