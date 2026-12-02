# Anneal — Simulated Annealing & Genetic Algorithm TSP Lab (`spec.md`)

## 1. Overview & Goals
**Anneal** (`Anneal/index.html` + `Anneal/anneal-engine.js`) is a 100% offline Traveling Salesman Problem (TSP) optimization workbench modernizing Bernie's late-1990s Java Swing (`AnnealModel.java`) and JS (`tsp.htm`, `script.js`) experiments. It enables direct visual comparison of **Simulated Annealing (SA)**, **Genetic Algorithm (OX1)**, **2-Opt Local Search**, and a synchronized **SA vs GA Race Mode** on identical city graphs.

## 2. Core Algorithms & Engine (`anneal-engine.js`)
Pure headless ES module with zero DOM dependencies and injectable deterministic Mulberry32 PRNG (`createSeededRng`):

- **City Layout Generators** (`generateCities(count, preset, width, height, rng)`):
  - `random`, `circle` (known optimal perimeter), `grid`, `clustered`, `spiral` (8–80 cities + live interactive city addition/dragging).
- **Classic Neighbor Operators** (toggleable flags matching `AnnealModel.java`):
  - `opSwap`: swaps two cities.
  - `opReverse`: 2-Opt sub-tour reversal (guards against full-tour no-op reversal).
  - `opSplice`: Or-Opt contiguous segment relocation.
  - `opShuffle`: Fisher-Yates sub-segment shuffle.
- **Solver 1 — `SimulatedAnnealingSolver`**:
  - Geometric cooling (`T = T * coolingRate`), Metropolis acceptance (`P = exp(-ΔE / T)`) when `useMetropolis = true`, or pure greedy hill-climber when unchecked.
  - **Termination**: `finished = true` when `temperature <= minTemp` (`0.05`).
- **Solver 2 — `GeneticAlgorithmSolver`**:
  - Tournament Selection (`k = 4`), true **OX1 Ordered Crossover** (`ox1Crossover`, guaranteeing valid N-city permutations — fixing the city-dropping bug in legacy `script.js`), Top-2 **Elitism**, operator-based mutation, and optional **2-Opt Memetic Polish** (`twoOptPolish`).
  - **Termination (Early Stopping / Stagnation Patience)**: tracks `stagnantGenerations` (consecutive generations where `bestDistance` fails to improve by at least `minImprovement`, default `0.05 px`). Halts cleanly (`converged = true`, `finished = true`, `stopReason = 'stagnation'`) when `stagnantGenerations >= stagnationLimit` (configurable slider `30..400`, default `120`), or at the `maxGenerations` (`3000`) safety cap. Adding or dragging a city live resets `stagnantGenerations = 0` and wakes the solver.
- **Solver 3 — `TwoOptSolver`**:
  - Deterministic first-improvement edge-uncrossing baseline.
  - **Termination**: `converged = true`, `finished = true` when a full pass finds zero improving 2-Opt swaps.

## 3. UI, Race Mode & Telemetry (`index.html`)
- **4 Modes**: `Simulated Annealing`, `Genetic Algorithm`, `2-Opt Local Search`, and `SA vs GA Race` (dual synchronized canvases starting from the exact same cities and initial tour, declaring `SA WINS!` / `GA WINS!` / `FINAL TIE` once both solvers finish).
- **Interactive Canvas**: Click empty space to append a city live; drag any city node to recompute distances on the fly.
- **Convergence Telemetry Chart**: Live multi-series plot of best distance (SA cyan, GA magenta), average/current exploration distance, and SA temperature on a secondary axis.
- **Test Hook**: Exposes `window.__annealApp` (`getState()`, `setMode()`, `start()`, `pause()`, `step()`, `resetTour()`, `newCities()`).

## 4. Offline & Verification Requirements
- **100% Offline**: Zero external CDN scripts, stylesheets, or font imports.
- **Unit Tests**: `Anneal/tests/anneal-engine.test.mjs` (`11` tests covering all 5 presets, permutation invariants for all 4 operators + OX1 crossover, SA/GA/2-Opt convergence, Metropolis toggle, live `updateCities`, and GA Stagnation Patience early stopping).
- **Browser Smoke**: `Anneal/tests/browser-smoke.mjs` via `tests/cdp-harness.mjs` (0 CDP/console errors, auto-captures screenshots into gitignored `Anneal/tests/screenshots/`).
