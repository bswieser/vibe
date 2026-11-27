# Trumpman

A fast-paced 4-level Pac-Man-style arcade maze game with pheromone-guided Cops, a cash-stealing Tax Collector, Burger power-ups, a once-per-level **Supreme Court Intervention**, and a built-in Level Editor.

## How to Play
- **Objective**: Collect all gold cash bags on each of the 4 maze levels without getting caught.
- **Controls**:
  - **Arrow Keys** or **WASD**: Move Trumpman (includes warp tunnels on Level 1).
  - **`J`** or **`Space`** (or **⚖️ Supreme Court** button): Summon the Supreme Court Judge once per level to banish the Tax Collector (`+500`) and all active Cops (`+100` each).
  - **`P`**: Pause / Resume.
  - **`M`**: Mute / Unmute procedural Web Audio retro SFX.
  - **`R`**: Restart game.
  - **`` ` ``**: Toggle built-in **Level Editor** (click/drag or `0–7` to paint tiles, `Space` cash bag, `Ctrl+Arrows` resize map, `E` export JSON, **Import JSON**, **Save/Load Custom** via `localStorage`, exit validation for Player Spawn & Jail Door, `` ` `` test-play your maze).
- **Speed Slider**: Adjust gameplay speed smoothly from `0.5x` to `3.0x`.
- **High Score**: Automatically persisted in `localStorage`.

## Running Locally
Serve the repository root with Python (`python server.py`) and open:
```
http://127.0.0.1:8000/trumpman/index.html
```

## Running Tests
```bash
# Headless pure-engine unit tests
node trumpman/tests/trumpman-engine.test.mjs

# Headless Chromium CDP browser smoke test
node trumpman/tests/browser-smoke.mjs
```

## Files
- `index.html` — Canvas renderer, HUD, controls, and single-RAF game loop.
- `trumpman-engine.js` — Pure zero-DOM game simulation engine and editor logic.
- `spec.md` — Gameplay and technical specification.
- `vers.md` — Version archaeology covering `trumpman.htm`, `tm1`–`tm5`, `p1`–`p9`, `Trumpman.rtf`, and `turf/jwd/`.
- `turf/` — Archived legacy prototypes and the historical `jwd/` folder (`turf/jwd/`).
