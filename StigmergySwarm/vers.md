# Stigmergy & Liquid Nets Simulation — Version Archaeology (`vers.md`)

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **Original single-file prototype** | `turf/stig3.htm` (originally `todo/stig3.htm`) | 2026-11-30 | Single-file 450-ant heterogeneous Scout/Recruit LTC swarm with BFS Queen's Concentric Aura, directional pheromone grids, click-to-drop food, and sidebar architecture cards. Relied on external Tailwind CSS CDN. |
| **Current offline modular build** | `index.html` + `swarm-engine.js` | Current | Promoted into `StigmergySwarm/`; extracted headless `StigmergySwarmSimulation` engine into pure ES module `swarm-engine.js`; replaced Tailwind CDN with 100% offline CSS preserving the dark `#030712` / `#111827` glassmorphic HUD & sidebar layout; added **Pause / Resume** and **Speed 1x / 2x** controls alongside **Restart Swarm**; exposed `window.__swarmApp` for testing; added unit tests and CDP browser smoke test. |

No features from the original prototype were dropped.
