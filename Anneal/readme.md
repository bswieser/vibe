# ANNEAL // TSP Simulated Annealing & Genetic Algorithm Workbench

An offline, interactive Traveling Salesman Problem (TSP) optimization laboratory featuring **Simulated Annealing**, a rationalized **Genetic Algorithm (OX1 Ordered Crossover)**, a deterministic **2-Opt Local Search** baseline, and a live side-by-side **SA vs GA Race** mode.

Promoted and modernized from Bernie Wieser's late-1990s Java Swing / CodeWarrior `anneal` application and subsequent `script.js` browser port (archived verbatim in [`turf/`](turf/)).

## Features

- **4 Interactive Modes**:
  - **Simulated Annealing (`SA`)**: Proper Metropolis acceptance criterion ($\exp(-\Delta E / T)$), configurable $T_0$ and cooling factor $\alpha$, plus the classic **Metropolis Acceptance** toggle (uncheck to compare against a pure greedy hill-climber). Overlays dashed live thermal exploration beneath the glowing best-so-far tour.
  - **Genetic Algorithm (`GA`)**: Fixes the city-dropping crossover bug in the legacy `script.js` port with true **OX1 Ordered Crossover** (guaranteed permutation of all $N$ cities), **Tournament Selection**, **Elitism (Top 2)**, configurable population & mutation rate, and optional **2-Opt Memetic Polish**.
  - **2-Opt Local Search**: Deterministic first-improvement edge-uncrossing baseline.
  - **SA vs GA Race**: Dual synchronized canvases racing SA and GA side-by-side on the exact same city coordinates and identical starting tour, with a live **Winner / Delta HUD** and overlaid convergence curves.
- **All 4 Classic Neighbor Operators** (preserved from `AnnealModel.java` & `script.js`):
  - `Swap`, `2-Opt Reverse`, `Splice (Or-Opt)`, and `Shuffle` — individually toggleable live.
- **Interactive City Editing**:
  - Click empty canvas space to **add a city live**; drag any city node to **reposition it live** while solvers dynamically re-optimize.
  - 5 geometric layout presets: **Random**, **Circle**, **Grid**, **Clustered**, and **Spiral** (`8..80` cities).
- **Live Convergence Chart**: Plots best distance, current/population average, and temperature curves in real time.
- **100% Offline & Headless Engine**: Pure ES module [`anneal-engine.js`](anneal-engine.js) with zero DOM dependencies and zero external CDN links.

## Running Locally & Tests

Serve from the Vibe repository root via `server.py` and open `/Anneal/index.html`.

```bash
# Headless engine unit tests
node --test Anneal/tests/anneal-engine.test.mjs

# Headless Chromium CDP browser smoke test
node Anneal/tests/browser-smoke.mjs
```

## Project Structure

- [`index.html`](index.html) — Self-contained offline dark scientific-lab UI
- [`anneal-engine.js`](anneal-engine.js) — Pure headless ES module (PRNG, city presets, 4 neighbor operators, OX1 crossover, SA / GA / 2-Opt solvers)
- [`tests/anneal-engine.test.mjs`](tests/anneal-engine.test.mjs) — Node `node:test` unit suite
- [`tests/browser-smoke.mjs`](tests/browser-smoke.mjs) — End-to-end CDP browser smoke test
- [`turf/`](turf/) — Original late-1990s Java Swing source (`src/anneal/*.java`), CodeWarrior form/IDE metadata, screenshot (`anneal.PNG`), and `tsp.htm`/`script.js` port
- [`vers.md`](vers.md) — Version archaeology & changelog
