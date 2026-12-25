# Bad Santa — Technical Specification (`spec.md`)

## 1. Overview
**Bad Santa** is a 100% offline, zero-dependency festive Christmas animation loop and arcade comic game. Bad Santa (complete with sunglasses and crooked hat) and his team of 4 bobbing, galloping reindeer (led by glowing-nose Rudolph) fly endlessly across a snowy aurora-lit village, hurling wrapped presents over chimneys with a fair **50/50** chance of a clean **Chimney Delivery** or a chaotic **Roof Crash**—complete with flying toy debris, angry pajama neighbors, and hilarious airspace flybys (NORAD fighter jets, Channel 4 news helicopters, banner biplanes, lost UFOs, and honking geese).

## 2. Project Layout
```
BadSanta/
├── index.html                      # Offline Canvas 2D renderer, Aurora Borealis, comic bubbles & Web Audio SFX
├── badsanta-engine.js              # Pure zero-DOM deterministic simulation engine & Mulberry32 PRNG
├── tests/
│   ├── badsanta-engine.test.mjs    # Headless Node.js unit test suite (node:test)
│   └── browser-smoke.mjs           # Automated Chromium CDP end-to-end smoke test
├── spec.md                         # Technical specification (this file)
├── vers.md                         # Version history
└── readme.md                       # User manual & controls
```

## 3. Simulation & Mechanics (`badsanta-engine.js`)
- **Viewport & Endless Scrolling**: `960 × 540` logical canvas (`GROUND_Y = 478`, `SCROLL_SPEED = 122 px/s`). Houses recycle and spawn continuously on the right edge across 5 architectural styles (`cottage`, `colonial`, `chalet`, `victorian`, `cabin`) with pitched snow roofs, brick chimneys, eaves lights, and optional snowmen.
- **50/50 Auto-Drop Ballistics & Manual Toss**:
  - In **Auto-Drop (`A`)** mode (ON by default), each approaching house triggers a fair `rng() < 0.5` roll:
    - **50% Chimney Delivery**: Computes exact ballistic horizontal velocity under `GRAVITY = 460 px/s²` accounting for house scroll speed so the gift lands directly in the chimney mouth (`+100` pts + streak bonus, golden window flash, celebratory burst & speech bubble).
    - **50% Roof Crash**: Intentionally throws off-target onto the opposite pitched roof slope so the present shatters into tumbling debris (`duck`, `coal`, `sock`, `train`, `shingle`, `ribbon`), dents the roof, triggers an angry shaking-fist neighbor in the window, and spawns Santa's excuses.
  - Players can also toss presents manually anytime (`Space` or canvas click) and steer sleigh altitude (`Up`/`Down` or `W`/`S`).
- **Bobbing Reindeer Team (`REINDEER_COUNT = 4`)**:
  - Staggered sine-wave bobbing, galloping leg kinematics, taut curved golden reins, glowing red headlight cone on Rudolph, and ducking/turbulence reactions when a supersonic fighter jet streaks past.
- **Comic Airspace Flybys (`FLYBY_TYPES`)**:
  - Periodic (and on-demand via `F` / button) flybys: `jet` (NORAD fighter with afterburner + Mach shock cone + sleigh turbulence), `chopper` (Channel 4 News helicopter with sweeping searchlight), `biplane` (holiday sky-banner tow), `ufo` (alien saucer with green tractor beam), and `geese` (honking V-formation).

## 4. Verification
```bash
node --test BadSanta/tests/badsanta-engine.test.mjs
node BadSanta/tests/browser-smoke.mjs
```
