# Ape Ascend — Technical Specification

## Overview & Goals
Ape Ascend is an offline, retro arcade climb-and-rescue platformer built with HTML5 Canvas and a decoupled, deterministic simulation engine. Players climb four tiers of zig-zagging steel girders and ladders to rescue the Princess while jumping over rolling barrels hurled by the Ape across progressively harder stages.

**Architectural Boundary:**
- `ape-engine.js` — Pure headless ES module (zero DOM or Web Audio dependencies) implementing 60 Hz fixed-timestep physics, girder/ladder collision, barrel AI with deterministic injectable RNG (`createSeededRng`), scoring, lives/invulnerability, progressive stage scaling, sound event queuing, and visual effect particles/popups.
- `index.html` — Arcade cabinet UI shell driving a `60 Hz` accumulator loop (`STEP_MS = 1000 / 60`), custom retro canvas sprite renderer (`800 × 600`), offline Web Audio retro SFX synthesizer, keyboard + responsive touch D-pad input, `localStorage` high-score persistence, and the `window.__apeApp` automation hook.

---

## Core Mechanics / Architecture

### 1. Physics & World Geometry Constants (`ape-engine.js`)
- **Playfield:** `CANVAS_WIDTH = 800`, `CANVAS_HEIGHT = 600`.
- **Physics:** `GRAVITY = 0.6`, `JUMP_FORCE = -10`, `PLAYER_SPEED = 4`, `CLIMB_SPEED = 3.2`.
- **Scoring & Lives:** `INITIAL_LIVES = 3`, `INVULN_FRAMES = 90`, `JUMP_OVER_SCORE = 100`, `STAGE_CLEAR_BONUS = 500`.
- **Barrel Defaults:** `BASE_BARREL_SPEED = 3`, `BASE_BARREL_INTERVAL = 90`, `MIN_BARREL_INTERVAL = 36`.
- **Level Layout:**
  - 5 `DEFAULT_PLATFORMS` (Ground `y=550, w=800, h=50`; L1 `x=0, y=430, w=700, h=20`; L2 `x=100, y=310, w=700, h=20`; L3 `x=0, y=190, w=700, h=20`; Top `x=250, y=70, w=550, h=20`).
  - 4 `DEFAULT_LADDERS` (`w=40, h=120` at `(600,430)`, `(200,310)`, `(600,190)`, `(300,70)`).
  - Static entities: `APE_RECT = { x: 40, y: 130, w: 60, h: 60 }`, `PRINCESS_RECT = { x: 450, y: 26, w: 34, h: 44 }`.
- **Deterministic PRNG:** `createSeededRng(seed = 1337)` implements Mulberry32 returning floats in `[0, 1)`.

### 2. Progressive Stage Scaling (`getStageConfig(stage)`)
For stage `s >= 1`:
- `barrelInterval = Math.max(36, 90 - (s - 1) * 10)` frames.
- `barrelSpeed = Math.min(5.2, 3 + (s - 1) * 0.28)` px/frame.
- `ladderDropChance = Math.min(0.62, 0.4 + (s - 1) * 0.04)`.

### 3. Player Movement, Ladder Climbing & Collisions (`ApeAscendEngine.step`)
- **Spawning:** Player (`24 × 32`) spawns at `(50, 518)` (`y = 550 - 32`).
- **One-Way Platforms:** Landing occurs only when `!isClimbing`, `vy >= 0`, and `(oldY + h) <= plat.y + 10`.
- **Smooth Ladder Grab & Top/Bottom Clamping:** Each ladder uses a grab rect `{ x: l.x + 4, y: l.y - 4, w: l.w - 8, h: l.h + 4 }` so pressing `down` from the top girder grabs the ladder without snapping back onto the platform. Reaching the top or bottom clamps `player.y`, clears `isClimbing`, and sets `onGround = true`.
- **Jump-Over Bonus (`+100`):** While airborne (`!onGround && !isClimbing`), a barrel not yet marked `jumpedOver` awards `+100` and emits `'score'` when `|pCenterX - bCenterX| < (p.w + b.w) * 0.55` and `verticalGap = b.y - (p.y + p.h)` is in `[-4, 72]`.
- **Forgiving Hitboxes & Invulnerability:** Barrel collision uses inset hitboxes (`+4` px on each edge, `-8` px width/height) skipped while `invulnFrames > 0`. Falling below `y > 600` also triggers `_handleHit()`. On non-fatal hit, player respawns with `90` invulnerability frames and barrels within `160 px` Euclidean distance of spawn are cleared.
- **Win Condition:** Intersecting `princess` awards `STAGE_CLEAR_BONUS` (`+500`), emits `'win'`, spawns 26 gold particles, and sets `status = 'STAGE_CLEAR'`. Calling `nextStage()` increments `stage`, clears barrels, and respawns player with `30` invulnerability frames.

### 4. Barrel AI & Physics
- Spawned every `barrelInterval` frames from `(ape.x + ape.w, ape.y + ape.h - 24)` (`24 × 24`, `vx = barrelSpeed`, `ape.throwTimer = 18`).
- Rolls with gravity (`0.6`), rotates by `vx * 0.08`, bounces off left/right walls (despawning at left edge when `y > 500` or off-bottom `y > 600`).
- When grounded above a ladder top (`|(b.y + b.h) - l.y| < 5`, horizontally within `|b.vx|` of ladder center, `ladderDelay <= 0`), rolls `rng() < ladderDropChance` to drop `b.y += 15`, zero `vx`, store `-vx` in `storedVx` (restored upon landing on the lower girder), and sets `ladderDelay = 30`.

### 5. Web Audio Retro SFX (`index.html`)
Engine enqueues symbolic events (`'jump'`, `'score'`, `'win'`, `'hit'`) drained per tick by `drainSoundEvents()` and synthesized offline via `AudioContext`:
- `jump`: square wave `220 → 580 Hz` (`0.14 s`).
- `score`: two-tone triangle chime `660 Hz`, `880 Hz`.
- `win`: 4-note square fanfare (`C5` 523.25, `E5` 659.25, `G5` 783.99, `C6` 1046.5 Hz).
- `hit`: sawtooth pitch drop `190 → 48 Hz` (`0.31 s`).

---

## Data Model & Persistence
- **Engine Snapshot (`engine.getState()`):** Returns serializable state: `{ width, height, status, score, highScore, stage, lives, frames, barrelInterval, barrelSpeed, platforms, ladders, ape, princess, player, barrels, particles, popups }`.
- **Game States (`status`):** `'PLAYING' | 'PAUSED' | 'STAGE_CLEAR' | 'GAME_OVER'`.
- **Persistence:** `highScore` is persisted in browser `localStorage` under key `apeAscend.highScore` via the `onHighScoreChange` callback. No file import/export formats.

---

## UI & Controls
- **Arcade Cabinet HUD:** 4-card header displaying `Score`, `High Score`, `Stage`, and `Lives` (`♥♥♥`), plus status banner and 3 header action buttons (`#btn-pause`, `#btn-restart`, `#btn-mute`).
- **Canvas Viewport:** `800 × 600` (`#gameCanvas`, `4:3` aspect ratio) rendering truss girders, ladders, animated Ape/Princess/Player/Barrels, invulnerability blink, particles, floating `+100`/`+500` score popups, and modal canvas overlays for `PAUSED`, `STAGE CLEAR`, and `GAME OVER`.
- **Keyboard Controls:**
  - `←`/`→` or `A`/`D`: Run left/right
  - `↑`/`↓` or `W`/`S`: Climb ladders up/down
  - `Space`: Jump
  - `P`: Pause / Resume
  - `R`: Restart from Stage 1
  - `M`: Mute / Unmute SFX
  - `Enter`: Advance stage (`STAGE_CLEAR`), restart (`GAME_OVER`), or resume (`PAUSED`)
- **Touch Controls:** Responsive D-Pad (`▲ ◀ ▼ ▶`) and `JUMP` button automatically revealed on `@media (max-width: 720px), (pointer: coarse)` using pointer events.
- **Automation Hook (`window.__apeApp`):** Exposes `engine`, `getState()`, `togglePause()`, `restart()`, `nextStage()`, `toggleMute()`, `isMuted()`, `setKey(key, pressed)`, and `step(overrideInput)`.

---

## Offline & Test Verification
- **Zero External Dependencies:** Verified 0 external CDN `<link>` or `<script>` tags; runs 100% offline via `python server.py` at `http://127.0.0.1:8080/ApeAscend/index.html`.
- **Unit Tests (`ApeAscend/tests/ape-engine.test.mjs`):** Run via `node ApeAscend/tests/ape-engine.test.mjs` (8 test suites):
  1. Initial state & horizontal movement
  2. Jump arc, landing, and `drainSoundEvents()` queue
  3. Ladder climb up, step onto L1 (`y + h === 430`), and smooth climb back down through top girder
  4. Barrel spawning on `barrelInterval`, rolling, and deterministic ladder drop with reversed `storedVx`
  5. Jump-over `+100` scoring, high-score callback, and single-award deduplication
  6. Lives decrement, `INVULN_FRAMES` protection, and void fall to `GAME_OVER`
  7. Princess rescue (`STAGE_CLEAR`, `+500`) and Stage 2 progressive cadence/speed scaling
  8. Pause freeze, resume, and full `restart()`
- **Browser Smoke Test (`ApeAscend/tests/browser-smoke.mjs`):** Run via `tests/cdp-harness.mjs`. Asserts `800 × 600` canvas, 0 external links, initial `PLAYING` state, keyboard right+jump movement and frame advancement, `KeyP` pause/resume, `KeyM` mute toggle, and `#btn-restart` reset.
