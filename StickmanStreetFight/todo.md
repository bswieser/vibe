# Stickman Street Fight — TODO & Done-ness Review

- **Status**: `Work-in-Progress / Incomplete`
- **Type**: Game (Side-Scrolling Beat-'Em-Up) + Embedded Pose Editor Tool
- **Requirements / Design Spec Needed?**: **YES — Formal Game Design Spec Required**
  > Currently an endless flat-difficulty sandbox paired with an exposed Pose Editor. A formal design spec is needed to define:
  > 1. **Game Structure & Progression**: Escalating wave survival **vs.** multi-stage street-clearing beat-'em-up with stage lock zones, bosses, and a Victory condition.
  > 2. **Beat-'Em-Up Combat Feel**: Attack startup/active/recovery frames (telegraphed enemy windups!), air/jump attacks, combos, blocking/dodging, player hit invulnerability frames, enemy archetypes & HP bars, and balanced health-drop vs. bus-damage tuning.
  > 3. **Pose Editor Role**: Hide behind a clean dev/customizer modal toggle **vs.** turn into a full fighter customizer with JSON import and `localStorage` persistence.

## Critical Bugs & Incomplete Mechanics
- [ ] **No progression, stages, waves, bosses, or win condition**: Purely a flat-difficulty endless sandbox—the same 2 mob types (Orange 60 HP / Magenta 90 HP, capped at 7) spawn identically forever regardless of score or distance.
- [ ] **Zero-frame undodgeable enemy attacks**: In `_checkCollisions()` (`ssf-engine.js`), when a mob initiates a punch/kick, hitbox detection executes on the **exact same frame** (`0ms` windup), giving players zero reaction window.
- [ ] **Thin combat kit**: No jump/air attacks (`punch()`/`kick()` require `onGround`), no block/dodge, no combos, no player hit i-frames, no enemy HP bars, and weak `HealthBonus` healing (`+5%` HP vs. `50` bus damage).
- [ ] **Touch/mobile soft-lock on Game Over & Pause**: Despite having on-screen touch movement/attack buttons, `#messageBox` (`index.html`) only prompts `"Press R to Restart"` / `"Press P to Resume"` with **no clickable/tappable buttons**.

## Polish & Tech Debt
- [ ] Add clickable/tappable **Restart** and **Pause/Resume** buttons, a Title/Start overlay, `localStorage` High Score, and `window.blur` key release cleanup.
- [ ] Add procedural Web Audio SFX (punch/kick impact, jump, bus horn, helicopter rotor, KO) and remove external Google Font `<link>` for full offline cleanliness.
- [ ] Tuck the Pose Editor behind a collapsible drawer/modal (and add JSON Import + `localStorage` save) so the gameplay viewport gets full focus.

## What Already Works
- Procedural inverse-kinematic stickman renderer with 4-frame walk cycle, stance/punch/kick/jump poses, per-swing hit deduplication, knockback, hit-flash, blood particles/pools, infinite scrolling street, Bus hazard, Helicopter parachute health drops, and working live 9-joint Pose Editor with JSON export.
