# JSnakes — Technical Specification (`spec.md`)

## Architecture
- **Entry Point**: [index.html](file:///D:/Arlene/vibe/JSnakes/index.html) — Canvas renderer, sprite loader, keyboard/UI bindings, and modal controller. Imports game logic via `<script type="module">`.
- **Headless Engine**: [jsnakes-engine.js](file:///D:/Arlene/vibe/JSnakes/jsnakes-engine.js) — Zero-DOM ES module exporting grid constants, sprite path builders, entity classes (`Snake`, `Food`, `Happy`), and `JSnakesEngine`.
- **Active Sprite Assets**:
  - `snakes/` (134 GIFs): `s11.gif`–`s814.gif` (8 snakes × 14 parts), `dead1.gif`–`dead14.gif`, `lime.gif`, `cherries.gif`, `plum.gif`, `apple.gif`, `happy1.gif`–`happy4.gif`.
  - `cycles/` (126 GIFs): `s11.gif`–`s814.gif` (8 cycles × 14 parts), `dead1.gif`–`dead14.gif`.

## Grid & Rendering Geometry
- **Grid**: `30 × 20` cells (`GRID_WIDTH = 30`, `GRID_HEIGHT = 20`), `CELL_SIZE = 20` px → `600 × 400` px Canvas.
- **Sprite Mapping (`PART_TO_CONFIG_SUFFIX`)**:
  - Heads: `1` (up), `2` (left), `3` (right), `4` (down)
  - Bends: `5` (SE), `6` (SW), `7` (NE), `8` (NW)
  - Straight body: `9` (horizontal), `10` (vertical)
  - Tails: `11` (up), `12` (left), `13` (right), `14` (down)
- Fallback solid rectangles/circles render cleanly if any sprite fails to load.

## Game Mechanics
1. **Snakes Theme**:
   - Snakes start at length 2 (`lengthScore = 2`) and grow by 1 cell per fruit eaten.
   - Four fruits spawn randomly on unoccupied cells: Lime (`1 pt`), Cherries (`2 pts`), Plum (`3 pts`), Apple (`4 pts`).
   - Dead snakes remain on the arena rendered with `DEAD` sprites as obstacles.
   - Optional **Happy** enemy bounces diagonally at 1 cell/tick, cycles `HAPPY1..4` every 3 ticks, zaps snake heads on contact, and deflects off snake body segments.
2. **Cycles Theme**:
   - Light-cycle mode: trails grow continuously without popping tail segments; no fruit or Happy hazard; score displays `N/A`.
   - Crashed cycles enter `isDisintegrating = true`, render with `cycles/dead*.gif`, and shed 1 tail segment per tick until removed.
3. **AI Opponents (0–7)**:
   - Evaluates non-reversing moves with `isSafeForAIMove`, avoiding walls, own body, other snakes/trails, and Happy.
   - Scores safe moves using Manhattan distance to food (`(W + H - dist) * 10`), Happy proximity repulsion, and a straight-line continuation bonus (`+5`).
4. **Win / Loss**:
   - Wall hit, self-collision, head-on collision, trail impact, or Happy head-zap eliminates the snake.
   - Eliminating all AI opponents (when `numAIOpponents > 0`) while alive triggers Victory.

## Verification & Test Commands
```bash
# Unit tests for the headless engine
node --test JSnakes/tests/jsnakes-engine.test.mjs

# Headless Chromium/Edge CDP browser smoke test
node JSnakes/tests/browser-smoke.mjs
```
