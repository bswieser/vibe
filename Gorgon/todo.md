# Gorgon Defender — TODO & Done-ness Review

- **Status**: `Playable — Needs Polish & Progression`
- **Type**: Game (Cylindrical Side-Scrolling Arcade Shooter)
- **Requirements / Design Spec Needed?**: **YES — Lightweight Scope Spec Needed**
  > The core endless Defender/Gorgon loop works cleanly per `spec.md`. Clarify whether "done" means:
  > 1. **Polished Endless Survival**: Fixed 60Hz timestep, escalating difficulty curve, explosions & Web Audio SFX, Pause, and High Score.
  > 2. **Classic Wave-Based *Defender* / *Gorgon***: Clearable waves with wave bonuses, additional enemy types, Smart Bomb / Hyperspace abilities, and planet-destruction mutant mode when all humans are lost.

## Critical Bugs & Technical Gaps
- [ ] **Frame-rate dependent loop**: `index.html` calls `game.step()` once per `requestAnimationFrame` without a fixed-timestep accumulator—runs 2×–2.4× too fast on 120Hz/144Hz monitors.
- [ ] **Engine events & kill counter discarded by UI**: `game.step()` returns structured events (`gorgon_destroyed`, `human_saved`, `human_lost`, `human_impact`, `friendly_fire`, `life_lost`, `game_over`), **but `index.html` discards the return value**—leaving zero explosion particles, zero score popups, and zero audio. `game.gorgonsDestroyed` is also never displayed on the HUD or Game Over screen.
- [ ] **Flat static difficulty**: `GORGON_DROP_CHANCE`, `MAX_GORGONS` (`9`), `GORGON_SPEED_Y`, and `GORGON_FIRE_CHANCE` never scale up over time, and humans immediately replenish to 6.
- [ ] **Duplicate AI targeting**: `spawnGorgon()` allows multiple Gorgons to pick the exact same human target simultaneously.

## Polish & Quality-of-Life
- [ ] Add Start overlay, Pause (`P`), and `localStorage` High Score persistence.
- [ ] Wire `game.step()` events to explosion particles, floating `+250`/`-500` score popups, and procedural Web Audio SFX.

## What Already Works
- Seamless `2800px` cylindrical wrapping world (`gorgon-engine.js`) with parallax mountains, full-world radar minimap, bidirectional ship flip (`X`) with camera lead, lasers, Gorgon diving/abduction, mid-air human catch (`+250`), friendly-fire penalty (`-500`), 3 lives with invulnerability respawn blink, and Game Over / Restart (`R`/`Enter`).
