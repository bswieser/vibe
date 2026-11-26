# CityChase — Technical Specification (`spec.md`)

## Architecture & File Layout

```text
CityChase/
├── index.html                    # Canonical single entry point (HUD, Canvas 2D renderer, pointer input)
├── citychase-engine.js           # Pure ES module (zero DOM dependencies): City, Runner, GeneticPathPlanner, CityChaseEngine
├── readme.md                     # User manual & rules
├── spec.md                       # Technical specification
├── vers.md                       # Version archaeology & drift notes
├── tests/
│   ├── citychase-engine.test.mjs # Node node:test unit suite
│   └── browser-smoke.mjs         # Headless Chromium/Edge CDP smoke test
└── turf/                         # Gitignored archive of original .htm and game*.js files
```

## Arena & Level Progression

- **Canvas**: `800 × 600` px playfield.
- **Cities**: Rendered at `cityRadius = 14` px (`clickHitRadius = 18` px for forgiving clicks), spaced at least `6 × cityRadius` (`84` px) apart.
- **Level scaling**:
  - Level `L` spawns `12 + 2 * (L - 1)` cities (12 on Level 1, 14 on Level 2, etc.).
  - Player speed is constant at `2.0` px per 60 Hz frame (`dtScale = dtMs / (1000 / 60)`).
  - AI speed starts at `1.5` px per 60 Hz frame and increases by `+0.1` per level (`1.5 + 0.1 * (L - 1)`).
- **Countdown**: Each level begins with a deterministic `5`-second countdown (`phase: 'countdown'`) before transitioning to `'playing'`.

## Core Rules & Collision Semantics

- Both Player (blue) and AI (red) begin on distinct randomly selected starting cities (`ownedCities = 1` each).
- While idle (`targetCity === null`), the player clicks any city to send their runner in a straight line toward it, laying down a live trail (`currentLineSegments`).
- Upon reaching a **neutral** city, the city is captured and all segments of the leg are committed permanently into `allLines` (and `playerLines` or `aiLines`).
- **Line crossing detection** uses strict interior segment intersection (`lineIntersect`, open interval `(eps, 1 - eps)`) so paths departing from or arriving at shared city centers never false-trigger:
  - Crossing any permanent line (your own or opponent's) or the opponent's already-laid active trail immediately loses the round for the crossing runner.
  - Entering an opponent-owned city immediately loses the round for the entering runner.
  - Crossing each other's newest segment simultaneously on the same tick ends in a `'draw'`.
- **All neutral cities captured**: Whoever controls more cities wins (`'win'` unlocks **Next Level**, `'loss'`/`'draw'` offers **Restart Game**).

## Genetic Algorithm AI (`GeneticPathPlanner`)

- Evaluates candidate permutations of remaining neutral cities using:
  - **Fitness**: Total Euclidean path length from the AI's current position; `Infinity` if any leg crosses an existing obstacle line or earlier leg of the candidate tour.
  - **Operators**: Tournament selection (`k = 5`), elitism (preserves best known valid tour), Order Crossover (`OX1`), and swap mutation (`rate = 0.2`).
  - **Tour reuse**: The AI stores its planned sequence of `City` objects (`aiPlannedPath`) and follows it city-by-city, re-planning only if the next target is captured by the player or becomes blocked.
  - **Fallback**: If no complete collision-free tour exists, selects the closest directly reachable neutral city; if none exist, sets `aiTrapped = true`.

## Engine API (`citychase-engine.js`)

- Exports: `DEFAULT_CONFIG`, `createSeededRng`, `lineIntersect`, `City`, `Runner`, `GeneticPathPlanner`, `CityChaseEngine`.
- `index.html` exposes the live engine instance at `window.__cityChaseEngine` for browser inspection and smoke testing.

## Verification & Test Commands

Run from the repository root (`D:\Arlene\vibe`):

```bash
# Unit tests (Node built-in test runner)
node --test CityChase/tests/*.test.mjs

# Headless Chromium/Edge CDP browser smoke test
node CityChase/tests/browser-smoke.mjs
```
