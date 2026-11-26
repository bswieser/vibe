# Strategic Conquest (Web Refactored Edition) — Technical Specification

## 1. Overview
This project is a modern browser-based homage to **Strategic Conquest II** (Peter Merrill / Arthur Britto, 1987), written in vanilla HTML5 Canvas, Tailwind CSS, and native ES Modules with zero build step.

The active implementation (`stratcon-rf3.htm` + 4 ES modules) separates pure game logic from DOM rendering so the rules engine can run headlessly in Node.js for automated player-simulation testing while remaining directly playable in any modern browser.

---

## 2. Project Layout & Module Decomposition

```
StrategicConquest/
├── stratcon-rf3.htm        # Main browser UI shell & modals
├── ui-controller.js        # Canvas renderer, minimap, scrollbars, input, localStorage Save/Load
├── game-engine.js          # Pure headless GameEngine class (zero DOM dependencies)
├── ai-controller.js        # Pure AI decision engine (production, land/sea/air/transport logic)
├── map-generator.js        # Procedural island/continent generator with seeded RNG support
├── sound-engine.js         # Procedural Web Audio synthesizer for unit/combat/capture SFX
├── images/                 # 11 active 20x20 PNG sprites (units, terrain, city)
├── server.py               # Python localhost HTTP server with live JS console error watcher
├── tests/
│   ├── game-engine.test.mjs  # Headless player-simulation & rules unit/integration test suite
│   └── browser-smoke.mjs     # Automated Chromium CDP end-to-end UI & console-error test
├── spec.md                 # This specification
├── readme.md               # Player manual for this implementation
├── vers.md                 # Detailed version archaeology of prototypes archived in turf/
├── strategic_conquest_ii_manual.md  # Original 1987 Apple II manual (reference)
└── turf/                   # Archived older prototypes, backups, and unused assets (gitignored)
```

### Architecture & Decoupling
- **`map-generator.js`**: Exports `generateProceduralMap(options)`, `createSeededRng(seed)`, and `TILE_TYPE`. Pure function with optional deterministic PRNG.
- **`game-engine.js`**: Exports `GameEngine` class and game constants (`UNIT_TYPES_CONFIG`, `TERRAIN_TYPES`, `PLAYER_ID`, `AI_ID`, `NEUTRAL_ID`). Owns all mutable game state, God Mode toggle, Auto Play (`runAutoPlayerTurn`), binary-heap terrain-aware A* pathfinding, transport embark/disembark & toggle modes (`embarkUnit`, `disembarkUnit`, `toggleTransportLoad`, `toggleTransportUnload`), and emits typed events (`log`, `unitMoved`, `combat`, `bomb`, `cityCaptured`, `unitProduced`, `unitDestroyed`, `fogUpdated`, `godModeChanged`, `turnChanged`, `gameOver`, `stateLoaded`).
- **`ai-controller.js`**: Exports symmetric `AIController`. Reads engine state for either `'ai'` or `'player'` (Auto Play) and returns structured command lists (`productionCommands`, `loadCommands`, `unloadCommands`, `moveCommands`) for `GameEngine` to execute.
- **`ui-controller.js`**: Instantiates `new GameEngine()`, subscribes to engine events, renders the zoomed Canvas viewport with smooth step-by-step unit movement animation (`unitMoved`), high-contrast XOR (`globalCompositeOperation = 'difference'`) drag/destination lines, live Fog-of-War / God-Mode minimap, single-click stack cycling, buildable-only production modal, Auto Play scheduler, and `localStorage` Save/Load.

---

## 3. Evolution of the Codebase (Archived in `turf/`)
1. **Early Monolithic Prototypes (`turf/bak/sc1.htm` – `sc8-workin.htm`, `p9` – `p14`, `sc-r1` – `sc-rc6`)**: Single-file HTML prototypes evolving grid rendering, sprites, modals, fog of war, and basic combat.
2. **RC7 Golden Master (`turf/sc-rc7-gm.htm`, 112 KB)**: Full monolithic playable build with Firebase Save/Load stub, simple random map generator, RC7 AI loop, and sprite rendering.
3. **Terrain Generator Experiments (`turf/mapdemo.htm`, `turf/terraingen.htm`)**: Standalone procedural landmass growth, coastline erosion, lake filling, and island classification prototypes — later extracted into `map-generator.js`.
4. **Refactors 1 & 2 (`turf/stratcon-rf1.html`, `turf/stratcon-rf2.html`)**: Integrated the procedural terrain generator and `AIController` class into reorganized single-file HTML builds.
5. **Refactor 3 Modular Split (`turf/New folder/`, `turf/bak-1/`, `turf/bak-3/`, `turf/rf3-original/` -> current root)**: Split into `stratcon-rf3.htm` + 4 ES modules (`ui-controller.js`, `game-engine.js`, `ai-controller.js`, `map-generator.js`). During that split, several regressions were introduced (unreachable combat, frozen AI moves, ES-module const assignment crash on game over, static minimap fog, unwired Next Unit/Save/Load buttons), all of which have been audited and resolved in the current version.

---

## 4. Game Rules & Data Model

### 4.1 World & Map Generation
- Square grid of `mapSize × mapSize` tiles (clamped 15–250; presets: Archipelago 120, Large Continent 150, Scattered Islands 100).
- Each tile: `{ terrain: 0|1, exploredByPlayer: boolean, cityId: string|null, units: string[] }`.
- Generation pipeline:
  1. Grow landmasses from `numIslands` random seeds with `seedAdherence` weighting until `landRatio + 10%` land is created.
  2. Incrementally erode coastal tiles weighted by `(waterNeighbors)^2` down to `landRatio`.
  3. Fill enclosed inland lakes via border flood-fill.
  4. Identify connected islands and the largest connected water body (**main ocean**). Place Player and AI capitals on distinct tiles (preferring **inland** tiles on distinct large islands so neither side gets an unfair coastal head start) while guaranteeing each starting island has at least one reachable coastal Port City bordering the **same main ocean**. Every city is placed on land with at least 1 cardinal adjacent empty land tile (preventing 1-tile city-islands).
- **Port City**: Any city adjacent (8-way) to a connected body of water with at least `MIN_WATER_BODY_FOR_PORT = 5` water tiles. Only port cities may produce naval units or dock friendly ships.

### 4.2 Unit Specifications

| Unit | Group | Strength | Max Moves/Day | Cost (Days) | Fuel | Cargo | Special Rules |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Army** | Ground | 1 | 6 | 4 | — | — | Only unit that can capture cities; land only; draws vs Submarines |
| **Fighter** | Air | 1 | 20 | 10 | 20 | — | 2× attack vs Fighter/Bomber; refuels at friendly cities & Carriers |
| **Transport** | Naval | 3 | 8 | 15 | — | 8 Armies | Carries Armies across water; destroying it destroys its cargo |
| **Carrier** | Naval | 8 | 3 | 25 | — | 10 Fighters | Floating airbase; refuels & carries Fighters |
| **Submarine** | Naval | 3 | 2 | 15 | — | — | Stealth (invisible unless adjacent to friendly Destroyer); 2× attack vs Sea; draws vs Air; lost attacking Land |
| **Destroyer** | Naval | 3 | 4 | 15 | — | — | Detects adjacent Submarines; 2× attack vs Submarine |
| **Battleship** | Naval | 15 | 3 | 25 | — | — | Heavy surface warship |
| **Bomber** | Air | 2 | 10 | 20 + 5/50d | 30 | — | Single-use detonator; blast square grows `3×3 (9)` → `4×4 (16)` → `5×5 (25)` → `6×6 (36)` every 50 days; neutralizes cities; airborne aircraft outside cities survive |

### 4.3 Turn Cycle
1. **Player Turn**: Player selects units/cities, issues drag-moves or stack-moves, sets city production, loads/unloads transports, sleeps/wakes units, then clicks **End Turn** (or presses `Space`).
2. **AI Turn**:
   - AI units refresh `movesRemaining`, `hasAttackedThisTurn`, repairs (+1 strength/day in friendly cities), and aircraft fuel.
   - `AIController` evaluates connected landmasses, assigns city production, loads/unloads transports, and issues move/attack/refuel orders.
   - AI city production increments by 1 day and spawns completed units.
3. **New Day (`currentDay++`)**:
   - Player units refresh moves (halved if crippled, minimum 1), repair in friendly cities, and refuel/burn hover fuel.
   - Player city production ticks (+1 day) and spawns completed units continuously until changed or halted.
   - Automated player destination moves advance along terrain-aware A* paths, halting on visible enemy contact or unexpected non-friendly cities.

### 4.4 Combat & City Capture
- **Combat Trigger**: Moving onto a tile containing an enemy unit initiates combat. Colliding directly with a hidden Submarine spots it and starts combat.
- **Resolution**:
  - Modifiers apply (Fighter vs Air 2×, Destroyer vs Sub 2×, Sub vs Sea 2×, Cross-domain Land↔Sea 0.5×, Bomber defending 0.5×, Sea unit docked in Port 1/8×).
  - `attackerRoll = rng() * attackerStrength` vs `defenderRoll = rng() * defenderStrength`.
  - **Attacker wins**: Defender destroyed. If no enemies remain on the tile and terrain is valid for attacker, attacker advances (and if an Army enters a non-friendly city, attempts capture).
  - **Defender holds**: Attacker strength becomes `floor(currentStrength / 2)`. If `< 1` (e.g., strength-1 Army/Fighter), attacker is destroyed; otherwise attacker becomes `crippled`.
- **City Capture**: Only Armies can capture undefended cities. Neutral cities capture with 100% chance; AI/Player enemy cities capture with 50% chance. The attacking Army is always consumed on attempt.
- **Victory / Defeat**: Checked immediately upon city capture or city neutralization by Bomber. Holding ≥ 1 city while the opponent holds 0 ends the game.

### 4.5 Differences from Original 1987 Strategic Conquest II Manual
| Feature | 1987 SC II Manual | This Web Edition (`stratcon-rf3`) |
| :--- | :--- | :--- |
| Map Size | Fixed 100×60 | Configurable square grid (presets 100–150, custom 20–200) |
| Army / Transport Moves | Army: 1/day, Transport: 3/day | Army: 6/day, Transport: 8/day (faster pacing) |
| Movement Control | Click adjacent tile + Drag Destination + Patrol + Random + CAD | Click-and-drag Destination with A* pathfinding + Right-click/Ctrl Stack Move |
| Neutral City Capture | Probabilistic (~50%) | Deterministic 100% for Neutral; 50% for Enemy cities |
| Combat Attacks/Turn | Up to 2/day (1 if crippled) | 1 move deducted per attack (can attack while `movesRemaining > 0`; adjacent click or 1-cell drag attacks directly) |
| Visibility Memory | Enemy units remembered 1–3 days after spotting | Explored terrain permanently revealed; visible enemy units shown in explored tiles (Submarines require adjacent Destroyer) |
| Persistence | Floppy disk save files | Browser `localStorage` Save/Load (with fog-of-war preserved) |
| Difficulty Scale | 1–15 | 1–5 (scales AI production mix, bomber usage, and fighter safety range) |

---

## 5. Development Harness & Verification

### Running Locally with Live JS Console Watcher
```bash
python server.py --port 8080
```
Open `http://127.0.0.1:8080/` in your browser. Any `console.error`, `console.warn`, `window.onerror`, or `unhandledrejection` in the browser is streamed straight to the `server.py` terminal.

### Running Tests
```bash
# Headless game logic & player-simulation test suite
node --test tests/game-engine.test.mjs

# End-to-end headless Chromium browser + console error smoke test
node tests/browser-smoke.mjs
```
