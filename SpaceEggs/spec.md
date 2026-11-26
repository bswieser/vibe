# Space Eggs — Technical Specification (`spec.md`)

## 1. Overview
Retro Apple II-inspired arcade shooter (`index.html`) backed by a pure, zero-DOM JavaScript state engine (`spaceeggs-engine.js`) and a built-in Web Audio API retro synthesizer.

## 2. Project Layout
```
SpaceEggs/
├── index.html                      # Canvas renderer, HUD, overlays, Web Audio synth, keyboard/touch input
├── spaceeggs-engine.js             # Pure headless simulation engine (zero DOM dependencies)
├── tests/
│   ├── spaceeggs-engine.test.mjs   # Node unit test suite (node:test)
│   └── browser-smoke.mjs           # Automated Chromium CDP browser smoke test
├── spec.md                         # Technical specification
├── vers.md                         # Version archaeology and drift notes
├── readme.md                       # User manual
└── turf/                           # Archived original prototypes (gitignored)
```

## 3. Core Mechanics & Constants
- **Playfield**: `600 × 400` logical canvas (`CONFIG.CANVAS_WIDTH × CONFIG.CANVAS_HEIGHT`).
- **Player Ship**: `30 × 30` triangle, speed `5 px/frame`, `3` starting ships, `200 ms` fire cooldown (`BULLET_SPEED = 7`). Upon losing a ship, an expanding orange/yellow explosion plays (`500 ms`), falling enemy hazards are cleared, and the player respawns with `1500 ms` blink invulnerability while preserving wave progress.
- **Egg Block**: `10` eggs (`2 × 5` grid) marching horizontally (`0.5 px/frame` on Wave 1, scaling `+15%` per wave up to `2.0 px/frame`), reversing and dropping `20 px` at walls. Each egg bobs vertically (`±3 px`) and randomly drops golden little eggs (`EGG_DROP_CHANCE = 0.001`). Game ends immediately if the lowest surviving egg reaches `player.y`.
- **Spider 4-State Lifecycle**: Shooting an egg awards `+5` points and hatches a diving spider immediately:
  1. `diving`: dives diagonally, bounces off side walls, randomly drops spider turds (`SPIDER_TURD_DROP_CHANCE = 0.02`).
  2. `offscreen_cooldown`: exits bottom of canvas and waits `2500 ms`.
  3. `scrolling_into_view`: re-enters from top at `1.5 px/frame` (semi-transparent) down to `y = 40`.
  4. `waiting_at_top`: hovers `1200 ms` before starting a new dive.
  Spiders are shootable in any on-screen state (`+15` points).
- **Wave Clear**: Destroying all eggs and spiders transitions to `wave_won`. Advancing grants `+50` bonus points, increments the wave counter, and spawns a faster egg block.

## 4. Verification
```bash
node --test SpaceEggs/tests/spaceeggs-engine.test.mjs
node SpaceEggs/tests/browser-smoke.mjs
```
