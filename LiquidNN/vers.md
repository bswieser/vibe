# Liquid Neural Network (LNN) — Version Archaeology (`vers.md`)

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **Original single-file prototype** | `turf/lnn.htm` (originally `todo/lnn.htm`) | 2026-11-30 | Single-file Liquid Time-Constant (LTC) C. elegans chemotaxis demo with live synaptic visualizer, swirling wind currents, and vector field toggle. Relied on external Tailwind CSS CDN and Google Fonts (`Inter`, `JetBrains Mono`). |
| **Current offline modular build** | `index.html` + `lnn-engine.js` | Current | Promoted into `LiquidNN/`; extracted headless `LiquidTimeConstantNetwork` and `LnnSimulation` into pure ES module `lnn-engine.js`; stripped all external CDNs and Google Fonts in favor of 100% offline CSS; added **Pause / Resume** and **Reset Network** controls; fixed missing `moveTo` on lateral inhibition curves and aligned sensory/hidden/output node colors to the 4-4-4 layout; added `window.__lnnApp` hook, unit tests, and CDP browser smoke test. |

No features from the original prototype were dropped.
