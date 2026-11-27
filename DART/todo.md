# DART (Orbital Asteroid Defense) — TODO & Done-ness Review

- **Status**: `Playable — Needs High-Refresh-Rate Fix & Polish`
- **Type**: Game (Newtonian Gravity Orbital Defense Arcade)
- **Requirements / Design Spec Needed?**: **No** — Arcade mechanics, physics, and wave progression are complete and well-specified in `spec.md`.

## Technical & Gameplay Polish
- [ ] **Frame-rate dependent loop (`index.html`)**: `loop()` calls `engine.step()` once per `requestAnimationFrame` with no fixed-timestep accumulator—runs 2×–2.4× too fast on 120Hz/144Hz displays. Add a 60Hz fixed-timestep accumulator.
- [ ] **Viewport-only Orbital Capture check (`dart-engine.js`)**: `Asteroid.update()` increments `timeInOrbit` whenever an asteroid stays inside the canvas bounds, so a very slow escaping asteroid can trigger "Orbital Capture" without genuinely orbiting Earth. Require bounded orbital energy or angular sweep around Earth.
- [ ] **Minor restart UI detail**: Clear any active `#notifications` banner timer/opacity inside `handleRestart()`.

## Quality-of-Life & Audio
- [ ] Add procedural Web Audio SFX (impactor charge hum, launch thump, kinetic impact/shatter, mining laser capture, Earth hit alarm, Game Over) + Mute toggle.
- [ ] Add a Title/Start overlay, Pause (`P`), and `localStorage` High Score / Best Wave tracking.

## What Already Works
- Strong Newtonian gravity simulation (`dart-engine.js`) with curved collision-course spawning, 300-frame live trajectory prediction (impact vs. safe/orbital color-coding), hold-to-charge kinetic impactors, momentum deflection + asteroid fragmentation, Orbital Capture mining laser (`+1000`), endless scaling waves, Earth Integrity + screen shake, and Game Over / Restart (`Enter`/`R`).
