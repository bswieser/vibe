# Multi-Snake Showdown — Technical Specification (`spec.md`)

## Overview & Goals
**Multi-Snake Showdown** is a 100% offline neon-grid arcade arena game pitting **1 human player** against **3–5 intelligent AI snakes** on a `40×40` board. Snakes compete to consume neon fruit and dead-snake carrion while avoiding walls, bodies, and head-on crashes, with a predatory **tail-bite** elimination mechanic rewarding length advantage.

Promoted from `turf/snakes.htm`, this modular build eliminates prototype bugs (self-crashing AI spawns, unreachable tail-bite code, double `setInterval` loop leaks, single-slot reversal-prone input buffering, post-movement AI decisions, and `forEach`+`splice` mutations) while separating simulation from presentation for deterministic unit testing and CDP smoke verification.

## Core Mechanics / Architecture

### Architectural Boundary
- **Headless Engine**: [multisnake-engine.js](file:///D:/Arlene/vibe/MultiSnake/multisnake-engine.js) — Zero-DOM ES module exporting `MultiSnakeEngine`, grid/speed/direction constants, and `SNAKE_ROSTER`. Accepts an injectable `rng` function for deterministic testing.
- **Browser Shell**: [index.html](file:///D:/Arlene/vibe/MultiSnake/index.html) — Offline HTML/CSS UI, `600×600` 2D Canvas renderer (`CELL_PX = 15`), particle burst system, `NeonSynthAudio` Web Audio synthesizer, `localStorage` high-score persistence, fixed-timestep `requestAnimationFrame` accumulator (`dt` clamped to `200 ms`), and `window.__multisnakeApp` test hook.

### Arena, Roster & Speed Constants
- **Grid**: `GRID_SIZE = 40` (`40×40` cells), `INITIAL_SNAKE_LENGTH = 3`.
- **AI Count**: `MIN_AI_SNAKES = 3`, `MAX_AI_SNAKES = 5` (default `3`).
- **Active Fruit Cap**: `maxFruits = 5 + Math.max(0, aiCount - 3)` (`5` for 3 AI, `6` for 4 AI, `7` for 5 AI).
- **Speed Presets (`SPEED_PRESETS`)**:
  - `normal`: `100 ms` per simulation tick (default).
  - `fast`: `65 ms` per simulation tick.
- **Roster (`SNAKE_ROSTER`)**:
  - Human: `YOU` (`id: 'human'`, `#22ff88`).
  - AI rivals: `Viper` (`#ff3b5c`), `Cobalt` (`#38bdf8`), `Solar` (`#facc15`), `Orchid` (`#d946ef`), `Tangerine` (`#fb923c`).

### Safe Spawning & Input Buffering
- **Human Spawn**: Head at `(10, 20)` (`floor(GRID_SIZE / 4), floor(GRID_SIZE / 2)`) facing `'right'`, body extending left to `(8, 20)`.
- **AI Spawn (`_findSafeAiSpawn`)**: Up to `220` randomized attempts within `margin = 4`, placing trailing segments opposite the initial direction, verifying a `4`-cell unobstructed forward runway, and enforcing Manhattan distance `>= 6` from all existing snake heads. Falls back to 5 guaranteed separated anchors if crowded.
- **2-Turn Input Queue (`queueDirection`)**: Buffers up to `2` human turns, rejecting duplicates and `180°` reversals (`OPPOSITE_DIR`) relative to the last queued direction (or current heading). If 2 turns are already queued, a valid new turn replaces slot `[1]`. Consumes at most `1` turn per tick.

### AI Pathfinding (`chooseAiDirection`)
Evaluated **before** movement for each alive AI snake across the `3` non-opposite directions:
1. Excludes out-of-bounds cells, non-tail `bodyCells` (own tail excluded if `growPending === 0`), and rival tail cells unless `aiSnake.segments.length > tailOwner.segments.length`.
2. **Target Selection**: Picks nearest fruit or carrion by Manhattan distance, giving carrion a `-1.5` distance preference.
3. **Candidate Scoring**:
   - Bounded BFS open-space flood-fill (`_measureOpenSpace`, `limit = 24`): `openSpace * 3.5`.
   - Predatory tail-bite bonus: `+22` when stepping onto a strictly shorter rival's tail tip.
   - Contested-head penalty: `-18` for cells orthogonally adjacent to any opponent's head.
   - Wall-hugging penalty: `-2.5` on perimeter cells (`x` or `y` in `{0, 39}`).
   - Target pursuit reward: `Math.max(0, 45 - nextDist * 1.4)`.
   - Tie-breaker jitter: `rng() * 0.6`.

### Fixed-Tick Simulation Pipeline (`step()`)
Runs only when `status === 'PLAYING' && !paused`:
1. Increment `tick` and pop up to `1` buffered human direction (emits `turn`).
2. Compute AI directions via `chooseAiDirection`.
3. Move all alive snakes simultaneously (`unshift` new head; decrement `growPending` or `pop` tail; update `peakLength`).
4. Evaluate simultaneous collisions across all alive snakes:
   - **Wall**: head outside `[0, 39]²` → eliminated.
   - **Self**: head overlaps own segments `1 .. length - 1` → eliminated.
   - **Head-on-head**: mutual elimination of both snakes.
   - **Head vs rival body** (`1 .. length - 2`): attacker eliminated, rival `kills++`.
   - **Head vs rival tail tip** (`length - 1`): if `snake.segments.length > other.segments.length`, rival is eliminated, attacker gets `kills++`, `growPending += 1`, `+30` pts, and emits `kill` (if attacker survives the tick); otherwise attacker is eliminated and rival gets `kills++`.
5. Convert newly eliminated snakes into deduplicated `deadFood` carrion segments for every in-bounds segment, clear `segments`, and emit `ai_death`.
6. Food & carrion consumption (reverse-indexed loops):
   - **Neon Fruit**: `+10` pts, `growPending += 1`, emits `eat`.
   - **Carrion**: `+15` pts, `growPending += 1`, emits `carrion`.
7. Replenish `fruits` up to `maxFruits` (`160` random attempts per spawn).
8. **Win / Lose Evaluation**:
   - Human eliminated → `status = 'LOST'`, emits `lose`.
   - Only human alive (`aliveAfter.length === 1 && aliveAfter[0].isHuman`) → `status = 'WON'`, `+100` pt Victory Bonus, emits `win`.

### Audio & Particle Events
Engine events drained via `consumeEvents()` drive `NeonSynthAudio` (Web Audio API oscillators) and visual burst particles:
- `eat` (human): triangle sweep `520 → 880 Hz` + 7 orange particles (`#ff9500`).
- `carrion` (human): dual sawtooth/triangle chime + 8 amber particles (`#f59e0b`).
- `kill`: dual square fanfare (`440→880 Hz`, `660→1100 Hz`).
- `ai_death` (non-human): sawtooth drop `260 → 90 Hz` + 18 snake-colored particles (particles spawn for any death).
- `win`: 4-note triangle arpeggio (`523, 659, 784, 1046 Hz`).
- `lose`: 2-stage descending sawtooth (`320→160 Hz`, `180→72 Hz`).
- `turn`: emitted on human turn application (consumed without SFX).

## Data Model & State
- **Engine Fields**: `status` (`'READY' | 'PLAYING' | 'WON' | 'LOST'`), `paused`, `tick`, `aiCount`, `speed`, `snakes[]`, `humanSnake`, `fruits[]` (`{ x, y }`), `deadFood[]` (`{ x, y, color }`), `inputQueue[]`, `endMessage`, `events[]`.
- **Snake Entity**: `{ id, name, color, glow, isHuman, segments: [{ x, y }], direction, isDead, growPending, score, kills, peakLength }`. Initial `score = INITIAL_SNAKE_LENGTH * 10` (`30`).
- **Standings (`getStandings()`)**: Sorted by `alive` descending, then `length` (`peakLength` if dead) descending, then `score` descending, then `isHuman` first.
- **Snapshot (`getSnapshot()`)**: Exposes HUD counters (`score`, `humanLength`, `humanPeakLength`, `humanKills`, `humanDirection`, `aliveCount`, `totalSnakes`, `fruitCount`, `carrionCount`, `endMessage`, `standings`).
- **Persistence**: `localStorage` key `multisnake_high_score_v1` (initial floor `30`).

## UI & Controls
- **Layout**: Top HUD header (`Length`, `Score`, `Best`), `600×600` `#arenaCanvas` (responsive `360×360` under `640px`) with pulsing fruit orbs, diamond carrion, directional snake eyes, and state modal overlay (`READY` / `Paused` / `Arena Victory!` / `Game Over`), plus side column with live **Snake Standings** (`#standingsList`, `#aliveSummary`), **Match Setup**, and **Controls & Intel**.
- **Controls**:
  | Input | Action |
  | :--- | :--- |
  | `↑` `↓` `←` `→` or `W` `A` `S` `D` | Queue steering turn (also auto-starts from `READY`) |
  | `P` / **Pause** button | Toggle pause while `PLAYING` |
  | `M` / **SFX** button | Toggle Web Audio mute |
  | `Enter` / `Space` (when not `PLAYING`) / **New Match** | Start or restart match |
  | **AI Opponents (`3` / `4` / `5`)** | Set rival count and reset arena |
  | **Arena Speed (`Normal` / `Fast`)** | Switch tick cadence (`100 ms` / `65 ms`) live |
- **Automation Hook**: `window.__multisnakeApp` exposes `engine`, `audio`, `getState()`, `setAiCount()`, `setSpeed()`, `togglePause()`, `toggleMute()`, `startGame()`, and `restartGame()`.

## Offline & Test Verification
- **Offline Guarantee**: Zero external CDNs, fonts, or network assets; all rendering, styling, and Web Audio synthesis run locally.
- **Headless Engine Unit Tests** (`6` tests: safe 3/4/5-AI spawns, 2-step hairpin buffer & 180° block, fruit/carrion scoring & events, carrion conversion & `WON`, predatory tail-bite KO, wall collision `LOST` & pause freeze):
  ```bash
  node --test MultiSnake/tests/multisnake-engine.test.mjs
  ```
- **CDP Browser Smoke Test** (verifies 0 external refs, `600×600` canvas, AI count `5` & `fast` speed selectors, overlay start, keyboard steering, and `P`/`M` toggles via `tests/cdp-harness.mjs`):
  ```bash
  node MultiSnake/tests/browser-smoke.mjs
  ```
