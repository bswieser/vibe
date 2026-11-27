# Choplifter 3D — TODO & Done-ness Review

- **Status**: `Work-in-Progress / Incomplete`
- **Type**: Game (3D Rescue Helicopter Prototype)
- **Requirements / Design Spec Needed?**: **YES — Formal Requirements & Game Design Spec Required**
  > The existing `spec.md` only documents the current flight/rescue prototype extracted from `turf/cl3d.htm`. Before building out gameplay, define what "done" means:
  > 1. **Core Game Identity**: Full 3D combat *Choplifter* (hostage bunkers, 3D aiming/weapons, enemy tanks, AA turrets, enemy choppers, hostage KIA) **vs.** peaceful/timed Search-and-Rescue (fuel/countdown timer, weather/wind, terrain crash hazards, rescue quotas).
  > 2. **Camera & Aiming Scheme**: Keep fixed chase offset (`{0, 35, 30}`) with directional/auto-aim firing, or add rotatable camera / mouse aim.
  > 3. **Damage, Collision & Failure Rules**: Tree/ground/hard-landing collision physics, HP/lives, and Game Over / Mission Complete flows.
  > 4. **Progression & Randomization**: Multi-level mission structure, difficulty scaling, scoring/high-score persistence, and non-static random seeding in normal browser play.

## Critical Gaps & Incomplete Mechanics
- [ ] **No enemies, weapons, or bunkers**: Zero hostile units (no tanks, turrets, or enemy aircraft), zero firing/bombing mechanics, and no bunkers to breach—survivors spawn randomly in the open.
- [ ] **No hazards, health, collisions, or Game Over**: `this.trees` (`choplifter3d-engine.js`) is purely decorative (chopper flies straight through trees); no hard-landing damage, no HP/fuel/lives, and **no way to lose**.
- [ ] **No win condition, levels, or progression**: Survivors respawn endlessly (`choplifter3d-engine.js`) with no wave/level goals, timer, victory screen, or `localStorage` high score.
- [ ] **Frame-rate dependent loop**: `index.html` calls `game.step(keysPressed)` once per `requestAnimationFrame` without `deltaTime` normalization—runs 2×–2.4× too fast on 120Hz/144Hz monitors.
- [ ] **Hardcoded static seed (`1337`)**: `index.html` initializes and resets with seed `1337`, generating the exact same tree/survivor layout every run.

## Polish & Tech Debt
- [ ] Add a 60Hz fixed-timestep accumulator in `index.html` and randomize default/reset seeds in browser play (keeping `seed` injectable for tests).
- [ ] Implement Pause (`P`), procedural Web Audio SFX (rotor hum, pickup chime, helipad fanfare, alerts), and touch/mobile controls.
- [ ] Remove unused legacy `this.light` state in `choplifter3d-engine.js` (or wire it into the renderer's `LIGHT_DIR`).

## What Already Works
- 100% offline Canvas 2D 3D renderer with perspective projection, backface culling, flat Lambert shading, depth sorting, altitude shadows, Solid/Wireframe toggle (`T`), pulsing Home Helipad, and radar minimap.
- Smooth 8-way flight + altitude controls (`Arrow`/Numpad/`WASD`), sharp-turn banking, survivor boarding (up to 8), and Home Helipad drop-off (plus Instant Rescue toggle `M`).
