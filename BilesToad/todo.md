# The Bilestoad — TODO & Done-ness Review

- **Status**: `Playable — Needs Polish & Technical Upgrades`
- **Type**: Game (Articulated Top-Down Axe & Shield Arena)
- **Requirements / Design Spec Needed?**: **YES — Lightweight Scope Spec Needed**
  > Clarify what "done" means:
  > 1. **Polished Single-Arena Skirmish**: Smooth 60fps rendering, body-to-body collision, AI difficulty/shield defense, spectator flow on death, audio, and hiding dev tools.
  > 2. **Full Classic *Bilestoad* Remake**: Multi-floor progression, lives/score, speed/healing floor pads, and 2-player local hotseat (previously prototyped in `turf/happ4.htm`).

## Critical Bugs & Gameplay Gaps
- [ ] **Choppy 10 Hz render/tick loop**: `index.html` drives both simulation and drawing via `setInterval(tickGame, 100 / gameSpeedMultiplier)` (10 FPS at 1.0×) instead of smooth `requestAnimationFrame` rendering with fixed-timestep simulation.
- [ ] **No fighter-to-fighter body collision**: Fighters can walk straight through each other's torsos without separation.
- [ ] **Post-death camera freeze & missing Play Again button**: When the human dies with `2+` AIs alive, the camera stays locked on the human's corpse while AIs battle off-screen (no spectator toggle or immediate Restart prompt), and `#gameOverMessage` displays static text with no **Play Again** button.
- [ ] **Half-built AI (`difficulty` unused & no shield defense)**: `difficulty: 'easy'` is set in `createMatchPlayers` (`bilestoad-engine.js`) but never read by `computeAIButtons()`, and AI only swings its right axe arm without actively blocking with its shield.
- [ ] **Exposed dev/debug controls**: `Trigger Escape` sits in the main toolbar; `Advanced Tools` includes cosmetic 5s effect buttons and a Joint Constraint Calibrator whose `Export JSON` only runs `console.log()` without applying `manualConstraints` to fighters.

## Polish & Quality-of-Life
- [ ] Add `window.blur` handler to release stuck limb/movement keys, add Web Audio clash/dismember/teleport SFX, and track match wins/streaks.
- [ ] Make limb controls touch-friendly (replace hover-only `mousemove` activation) for mobile play.

## What Already Works
- Rich articulated kinematics & combat (`bilestoad-engine.js`): 6-joint arms + axe + shield + oscillating head, 8 pose presets (1–8 load / 1s hold save), SAT polygon hit detection, shield blocks, cascading limb dismemberment, lethal torso/head kills, blood splatters/trails, 0–7 AIs (Co-op / FFA), 3-minute Escape Phase + teleport door, minimap, Pause (`P`), and Restart (`R`).
