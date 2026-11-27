# Vector Sabotage — Technical Specification (`spec.md`)

## Architecture
- **Entry Point**: [index.html](file:///D:/Arlene/vibe/Sabotage/index.html) — Canvas vector renderer, procedural Web Audio retro SFX synthesizer + Mute (`M`), Start/Ready overlay, `localStorage` High Score persistence, collapsible Dev Tools (`J`, `D`, Simple Draw), input controller, HUD overlays, and interactive Asset Debugger (`D`). Imports simulation logic via `<script type="module">`.
- **Headless Engine**: [sabotage-engine.js](file:///D:/Arlene/vibe/Sabotage/sabotage-engine.js) — Zero-DOM ES module exporting physics constants, default vector shape & pose datasets, entity classes (`Turret`, `Bullet`, `Helicopter`, `Paratrooper`, `Plane`, `Bomb`, `Particle`), and `SabotageEngine` (with optional `onEvent` callback for audio/UI hooks).

## Canvas & Geometry
- **Arena**: `800 × 600` px Canvas; ground surface at `GROUND_SURFACE_Y = 590` (`GROUND_LINE_THICKNESS = 10`).
- **Turret**: Centered at `x = 400`, raised `30` px on an `80 × 10` platform; barrel length `40` px; rotation clamped to `[-π, 0]`; rotation speed `0.05` rad/frame.

## Mechanics & Scoring
- **Firing**: Bullets travel at `7` px/frame with a `9`-frame (~150 ms) cooldown. Each shot costs `1` point (free when score is `0` and no bullets are in flight).
- **Enemy Points**:
  - Paratrooper direct hit: `+10`
  - Helicopter destroyed: `+25`
  - Jet Plane destroyed: `+50`
  - Bomb intercepted: `+5`
  - Wave completion bonus: `+wave × 10` for the completed wave (e.g., `+10` for clearing Wave 1, `+20` for Wave 2), awarded prior to incrementing `wave`.
- **Paratroopers**:
  - Dropped by helicopters (`Wave 1`: 3 helicopters; `Wave N`: `2 + floor(N * 1.2)`).
  - Shooting the canopy switches state to `falling_no_parachute` (`4×` vertical speed) resulting in a fatal ground splat.
  - Landing on the turret platform squashes the paratrooper harmlessly.
  - Landing to the left or right increments `landedCounts.left` / `landedCounts.right`; troopers run toward the turret base and punch/kick it. By design (faithful to classic *Sabotage*), bullet-vs-paratrooper collision is strictly guarded to airborne states (`falling_parachute`, `falling_no_parachute`); once a paratrooper lands safely on the ground below the turret's firing arc (`[-π, 0]`), they cannot be shot.
- **Jet Planes & Bombs**:
  - Introduced automatically at `Wave 5+` (`1 + floor((wave - 4) / 2)` planes per wave) or spawned on demand with `J`.
  - Drop bombs (`4` px/frame) toward the ground.
- **Game Over & Animation**:
  - Triggered when `5` paratroopers accumulate on either the left or right side (turret shatters & catches fire), or when any bomb hits the ground (mushroom cloud + turret shatters).
  - Plays a 180-frame (3-second) destruction animation before presenting the Game Over overlay (`Enter`/`Space` or button restarts immediately).
- **Audio, Start Flow & Persistence**:
  - Launches on a Start / Ready overlay ("Click or Press Space/Enter to Start") to cleanly unlock Web Audio.
  - Procedural Web Audio API SFX (cannon fire, helicopter/plane/bomb explosions, parachute pop, paratrooper hit, ground splat, jet bomb whistle, mushroom cloud / turret shatter, wave clear) with a Mute toggle (`M`), wrapped in `try/catch` for headless safety.
  - High Score persists in `localStorage` (`vector_sabotage_high_score_v1`).
  - Developer utilities (`J` Spawn Jet, `D` Asset Debugger, `Simple Draw`) are tucked behind a collapsible `Dev Tools` toggle.

## Verification & Test Commands
```bash
# Unit tests for the headless engine
node --test Sabotage/tests/sabotage-engine.test.mjs

# Headless Chromium/Edge CDP browser smoke test
node Sabotage/tests/browser-smoke.mjs
```
