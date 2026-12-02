# Sabotage 2 — Apple II 8-Bit Edition Technical Specification (`spec.md`)

## Overview & Goals
**Sabotage 2 — Apple II 8-Bit Edition** is a 100% offline vanilla ES module arcade defense game preserving the authentic `280×192` Apple II High-Resolution Graphics (HGR) coordinate system and 6502 disassembly 7-bit sprite byte masks. Players defend a central anti-aircraft turret against paratrooper-dropping helicopters and Wave 2+ jet bombers dropping ballistic ordnance.

Ported from the React/Tailwind/Babel CDN prototype lineage (`turf/sabotage.txt` → `turf/sabotage v2.txt` → `turf/sabotage.html`), this build removes all 4 external CDNs, replaces `Date.now()` spawn timers with deterministic `60 Hz` ticks, eliminates `forEach`+`splice` mutations and React `useEffect` loop teardowns, restores authentic Apple II keyboard aiming alongside mouse aim, and adds Wave 2+ jet bombers, the 4-trooper march/climb Sabotage Overrun sequence, CRT phosphor modes, and `$C030` 1-bit speaker synthesis.

## Core Mechanics / Architecture

### Architectural Boundary
- **Headless Engine**: [sabotage2-engine.js](file:///D:/Arlene/vibe/Sabotage2/sabotage2-engine.js) — Zero-DOM ES module exporting `Sabotage2Engine`, HGR geometry constants, `SCORES`, and authentic 7-bit `SPRITES` byte masks. Accepts an injectable `rng` function.
- **Browser Shell**: [index.html](file:///D:/Arlene/vibe/Sabotage2/index.html) — Retro Apple II CRT monitor bezel, pixel-exact `280×192` HGR bitmask renderer, `AppleSpeakerAudio` 1-bit Web Audio synthesizer, fixed `60 Hz` (`STEP_MS = 1000 / 60`) loop, `localStorage` persistence, and `window.__sabotage2App` test hook.

### HGR Geometry & Authentic 7-Bit Sprites
- **Display Grid**: `HGR_WIDTH = 280`, `HGR_HEIGHT = 192`, `GROUND_Y = 190`, `COLS = 40`, `COL_WIDTH = 7`.
- **Turret**: Centered at `TURRET_X = 140`, `TURRET_Y = 178`, `TURRET_PIVOT_Y = 184`; central breach zone `TURRET_COL_MIN = 17` to `TURRET_COL_MAX = 22`; barrel angle clamped to `[MIN_TURRET_ANGLE = -π + 0.15, MAX_TURRET_ANGLE = -0.15]` (initial `-π / 2`).
- **7-Bit Byte Masks (`SPRITES`)** (each byte encodes 7 horizontal pixels, bit `0` leftmost to bit `6` rightmost, strictly `<= 0x7F`):
  - `PARA_BODY`: `1 byte × 10 rows` (rows `0–3` parachute canopy, rows `4–9` trooper body).
  - `HELI_R` (`$642a`) & `HELI_L` (`$6542`): `4 bytes × 10 rows`, animated via 2-frame rotor toggle (`tick % 4 < 2`) substituting `HELI_R_ROTOR_ALT` / `HELI_L_ROTOR_ALT` on row `0`.
  - `BOMBER_R` & `BOMBER_L`: `4 bytes × 8 rows` (exact 28-bit horizontal mirror, Wave 2+) with 2-tick afterburner pixel flicker.
  - `BOMB`: `1 byte × 6 rows`.

### Combat, Scoring & Wave Escalation
- **Firing (`fireBullet`)**: Up to `MAX_ACTIVE_BULLETS = 8` active shots; bullet spawns at `(140 + cos(a)*22, 176 + sin(a)*22)` with velocity `5.2` px/tick (`fireCooldown = 4`), deducting `1` point floored at `0`.
- **Scoring (`SCORES`)**:
  - `SHOT_COST`: `-1` (floored at `0`)
  - `HELICOPTER`: `+10`
  - `PARATROOPER` (direct body hit): `+5`
  - `CHUTE` (canopy shot): `+2` (detaches chute; trooper plummets and splats)
  - `BOMBER` (Wave 2+): `+25`
  - `BOMB` (intercepted mid-air, Wave 2+): `+5`
- **Waves & Aircraft Spawning**:
  - Wave `1` starts with `waveTarget = 6`, `spawnCooldown = 36`, `waveBannerTicks = 75`.
  - Helicopter and bomber kills increment `waveKills`. When `waveKills >= waveTarget`: `wave++`, `waveKills = 0`, `waveTarget = 6 + (wave - 1) * 2`, `waveBannerTicks = 90`, emits `wave`.
  - Spawn interval: `Math.max(42, 84 - (wave - 1) * 7) + floor(rng() * 14)`.
  - Wave 2+ Jet Bomber spawn probability: `Math.min(0.48, 0.28 + (wave - 2) * 0.07)`.
  - **Helicopters**: Altitude lanes `[20, 38, 56, 74]`, speed `1.6 + min(1.0, (wave - 1) * 0.16)`. Drops 1 paratrooper when `10 <= x <= 256`, `|(x + 7) - 140| > 22`, with probability `0.018 + min(0.015, (wave - 1) * 0.003)`.
  - **Jet Bombers**: Altitude lanes `[18, 30, 44]`, speed `2.35 + min(1.1, max(0, wave - 2) * 0.2)`. Drops 1 ballistic bomb (`gravity = 0.018`, targeted at `TURRET_X ± 7`, `targetY = 182`, `flightTicks` clamped `68..105`) when `16 < x < 248`, `|(x + 10) - 140| < 75`, probability `0.06`.

### Collision Resolution, Paratrooper Stacking & Defeat Rules
- **Bullet Collisions** (reverse-indexed loops, 1 target consumed per bullet, priority order):
  1. Bombs (`|dx| < 8 && |dy| < 8`) → `+5`, 12 shrapnel, `explode`.
  2. Bombers (`|dx| < 16 && |dy| < 8` around `x+10, y+4`) → `+25`, 20 shrapnel, `explode`, wave kill.
  3. Helicopters (`|dx| < 16 && |dy| < 9` around `x+7, y+5`) → `+10`, 16 shrapnel, `explode`, wave kill.
  4. Paratrooper chute (`p.chute && b.y < p.y && b.y >= p.y - 8 && |dx| < 9`) → `+2`, `p.chute = false`, 4 shrapnel, `chute`; else body (`|dx| < 6 && |b.y - (p.y + 3)| < 7`) → `+5`, 9 shrapnel, `explode`.
- **Paratroopers**: Descend at `0.8` px/tick with chute or `3.8` px/tick chuteless into column `clamp(floor(x / 7), 0, 39)` with `stopRow = 184 - groundHeight[col] * 6`. Chuteless impacts splat (`7` shrapnel, emits `splat`) without incrementing `groundHeight`.
- **Defeat Conditions**:
  1. **Turret Zone Breach**: Intact paratrooper lands in `col 17..22` → instant `GAMEOVER` (`TURRET ZONE BREACHED!`).
  2. **Sabotage Overrun (`OVERRUN_SIDE_LIMIT = 4`)**: `4` landed troopers on left (`cols 0..16`) or right (`cols 23..39`) enter `OVERRUN` mode (emits `overrun`). Landed troopers become `marchers` marching toward the base at `1.45` px/tick, climbing over earlier troopers (`climbY = max(172, 184 - order * 5)` at `0.9` px/tick, advancing `1.1` px/tick) until reaching `|x - 140| <= 6` or `overrunTicks >= 150`, detonating the turret (`GAMEOVER`).
  3. **Bomb Impact**: Falling bomb hits turret (`|x - 140| <= 16 && y >= 176`) or ground (`y >= 186`) → instant `GAMEOVER`.
- **Shrapnel**: Gravity-driven `2×2` HGR pixels (`vy += 0.15`, `life = 18 + floor(rng() * 20)`).

### Audio Events (`AppleSpeakerAudio`)
Synthesizes Apple II `$C030` 1-bit speaker audio using square-wave frequency sweeps and 1-bit stepped noise buffers for every engine event consumed via `consumeEvents()`: `fire`, `chute`, `splat`, `explode`, `bomb`, `wave`, `overrun`, and `gameover`.

## Data Model & State
- **Engine State**: `mode` (`'TITLE' | 'PLAYING' | 'OVERRUN' | 'GAMEOVER'`), `paused`, `score`, `wave`, `waveKills`, `waveTarget`, `waveBannerTicks`, `tick`, `spawnCooldown`, `fireCooldown`, `turretAngle`, `turretDestroyed`, `bullets[]`, `helicopters[]`, `bombers[]`, `bombs[]`, `paratroopers[]`, `shrapnel[]`, `groundHeight` (`Array(40)`), `overrunSide` (`'left' | 'right' | null`), `overrunTicks`, `marchers[]`, `gameOverReason`, `input` (`{ left, right }`), `events[]`.
- **Derived State**: `leftLanded`, `rightLanded`, and `getSnapshot()` telemetry object.
- **Persistence**: `localStorage` keys `sabotage2_high_score_v1` (best score) and `sabotage2_phosphor_v1` (`'white' | 'green' | 'amber'`).

## UI & Controls
- **CRT Presentation**: `#hgrCanvas` (`280×192` native) displayed at exact integer pixel scales (`840×576` 3× desktop, `560×384` 2× `<=920px`, `280×192` 1× `<=640px`) with `image-rendering: pixelated`, scanlines, vignette, and 3 CRT phosphor palettes: **Apple White** (`#F5F5F5` / `#000000`), **Green IIe** (`#33FF66` / `#020C05`), and **Amber** (`#FFB000` / `#0F0800`).
- **HUD & Overlays**: Top bar shows `Score`, `Best`, `Wave`, `Landed L/R`, CRT phosphor toggles, `Pause (P)`, `Sound: ON/OFF (M)`, and `Restart`. Canvas draws authentic HGR top line (`SCORE`, `WAVE`, `HI`) plus Title, Wave, `! S A B O T A G E !`, `P A U S E D`, and `G A M E   O V E R` screens.
- **Controls**:
  | Input | Action |
  | :--- | :--- |
  | `D` / `←` and `F` / `→` | Rotate turret left/right (`±0.08` rad tap, `±0.065` rad/tick held) |
  | **Mouse move** on CRT | Aim turret directly to mapped HGR coordinates |
  | `Space` / **Left-Click** | Fire cannon (or start/restart on Title / Game Over) |
  | `P` / **Pause** button | Pause / resume |
  | `M` / **Sound** button | Mute / unmute 1-bit Web Audio speaker |
  | `Enter` / **Restart** button | Start / restart game |
  | **CRT Phosphor** buttons | Switch `Apple White`, `Green IIe`, or `Amber` |
- **Automation Hook**: `window.__sabotage2App` exposes `engine`, `audio`, `getState()`, `setPhosphor()`, `togglePause()`, `toggleMute()`, `startGame()`, and `fire()`.

## Offline & Test Verification
- **Offline Guarantee**: Zero external CDNs; 100% vanilla ES modules, inline CSS, and Web Audio API.
- **Headless Engine Unit Tests** (`6` tests: HGR dimensions & 7-bit sprite mask bounds, firing cost/angle clamp/events, all 5 scoring rules + splat, col 17–22 instant breach, 4-trooper overrun march/climb sequence, Wave 2 jet bombers & bombs, pause freeze):
  ```bash
  node --test Sabotage2/tests/sabotage2-engine.test.mjs
  ```
- **CDP Browser Smoke Test** (verifies 0 external refs, `280×192` canvas, Space start, keyboard + mouse firing, all 3 CRT phosphor switches, `P`/`M` toggles, and helicopter spawning via `tests/cdp-harness.mjs`):
  ```bash
  node Sabotage2/tests/browser-smoke.mjs
  ```
