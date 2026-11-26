# SnakeChase (Multi-Snake Showdown) — Technical Specification (`spec.md`)

## Architecture

- **`index.html`**: Browser entry point, dark retro UI, HTML5 2D Canvas renderer, keyboard input handler (`Arrow` keys, `WASD`, `Enter`/`Space` restart), and single guarded `setInterval` game loop. Imports `snakechase-engine.js` via `<script type="module">`.
- **`snakechase-engine.js`**: Zero-DOM ES module containing constants, `Snake`, `SnakeChaseEngine`, collision resolution, food spawning, and AI path-selection logic. Supports optional deterministic seeding via Mulberry32 PRNG (`new SnakeChaseEngine({ seed })`).
- **`turf/`**: Archived original `snakes.htm` (gitignored).
- **`tests/`**:
  - `tests/snakechase-engine.test.mjs`: Node `node:test` unit suite covering initialization, movement, input buffering, wall/self/head-on/body/tail-eating collisions, dead-food conversion, fruit replenishment, AI safety, and win/loss conditions.
  - `tests/browser-smoke.mjs`: Headless Chromium/Edge CDP smoke test via `../../tests/cdp-harness.mjs`.

## Constants & Grid Layout

| Parameter | Default | Description |
| :--- | :---: | :--- |
| `GRID_SIZE` | `40` | 40&times;40 discrete cell arena |
| `SEGMENT_SIZE` | `10` | 10 px per cell (`CANVAS_SIZE = 400`) |
| `GAME_SPEED_MS` | `100` | Simulation tick interval (10 ticks/sec) |
| `INITIAL_SNAKE_LENGTH` | `3` | Starting segments for human and AI snakes |
| `NUM_AI_SNAKES` | `3` | Red, Blue, and Yellow AI opponents |
| `MAX_FRUITS` | `5` | Maximum simultaneous orange fruits on grid |

## Mechanics

1. **Human Snake (Green, White Head)**: Spawns at `(10, 20)` facing `'right'` with 3 segments. One valid turn is buffered per tick to prevent same-tick self-reversal.
2. **AI Snakes (Red / Blue / Yellow, White Head)**: Spawn inside safe interior bounds with body laid out opposite their initial heading. Each tick before moving, each AI picks the Manhattan-closest fruit or dead-food scrap, prefers axes toward it, avoids walls/self/other bodies, and only attacks another snake's tail when strictly longer.
3. **Simultaneous Collision Resolution**:
   - **Wall / Self**: Snake dies.
   - **Head-on-Head**: Both snakes die.
   - **Head-on-Tail**: If attacker length &gt; target length, target dies and attacker grows `+1`; otherwise attacker dies.
   - **Head-on-Body** (excluding head and tail): Attacker dies.
4. **Food & Corpses**:
   - Eating an orange fruit or brown dead-food scrap grows the snake by 1 segment on the following move.
   - Dead snakes convert all in-bounds segments into brown `deadFood` scraps (deduplicated per cell).
   - Fruit spawns up to `MAX_FRUITS` on unoccupied cells.
5. **Win / Loss**:
   - Human dies &rarr; `status = 'lost'` (`"Game Over! You died."`).
   - Human is the last snake alive &rarr; `status = 'won'` (`"You won! Your score: <length>"`).

## Verification & Test Commands

Run from repository root (`D:\Arlene\vibe`):

```bash
node --test SnakeChase/tests/*.test.mjs
node SnakeChase/tests/browser-smoke.mjs
```
