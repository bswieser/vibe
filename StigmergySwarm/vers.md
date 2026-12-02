# Stigmergy & Liquid Nets Simulation — Version Archaeology (`vers.md`)

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **Early ACO v1 Prototype** | `turf/stig v1.htm` (19.8 KB, 584 L, from `anneal.zip`) | Pre-v3 archive | Earliest *Stigmergy: Ant Colony Optimization* two-canvas (`pheromones` + `agents`) `Simulation`/`Ant` engine with dual `"ToHome"` / `"ToFood"` pheromone grids and 4 sliders (`inp-ants`, `inp-decay`, `inp-stamina`, `inp-sensor`). |
| **Colony OS 7.1 (Long Decay)** | `turf/stig v7.txt` & `turf/antworks.txt` (24.8 KB, 721 L, from `anneal.zip`) | Pre-v3 archive | Byte-identical copies (`sha256: b630d3ed32f8`) of *Colony OS 7.1 (Long Decay)* saved as `.txt`. Upgraded pheromone evaporation to high-precision long-memory decay (`0.900–0.999`) with independent Home/Food decay sliders (`inp-decay-home`, `inp-decay-food`), dynamic colony population cap & spawn cost (`inp-max-ants`, `inp-cost`), and pheromone potency (`inp-potency`). |
| **Original single-file prototype** | `turf/stig3.htm` (originally `todo/stig3.htm`) | 2026-11-30 | Single-file 450-ant heterogeneous Scout/Recruit LTC swarm with BFS Queen's Concentric Aura, directional pheromone grids, click-to-drop food, and sidebar architecture cards. Relied on external Tailwind CSS CDN. |
| **Current offline modular build** | `index.html` + `swarm-engine.js` | Current | Promoted into `StigmergySwarm/`; extracted headless `StigmergySwarmSimulation` engine into pure ES module `swarm-engine.js`; replaced Tailwind CDN with 100% offline CSS preserving the dark `#030712` / `#111827` glassmorphic HUD & sidebar layout; added **Pause / Resume** and **Speed 1x / 2x** controls alongside **Restart Swarm**; exposed `window.__swarmApp` for testing; added unit tests and CDP browser smoke test. |

No features from the original prototype were dropped.
