# FishAO — TODO & Done-ness Review

- **Status**: `Work-in-Progress / Incomplete`
- **Type**: Game (HTML5 Canvas Fishing Prototype)
- **Requirements / Design Spec Needed?**: **YES — Formal Game Design Spec Required**
  > Currently a single-mechanic fishing prototype (`spec.md` only describes the existing 6-state loop). Define what "done" means:
  > 1. **Game Loop & Win/Loss Structure**: Timed arcade tournament / limited-bait session with Game Over & High Score **vs.** cozy progression loop (currency, rod/line/bait upgrades, multiple fishing spots).
  > 2. **Reeling & Tension Mechanics**: Replace the end-of-timer snapshot check with true continuous reel-in progress + line-snap failure at gauge extremes, plus cast-power aiming and an interactive bite-hook reaction window (`!` splash).
  > 3. **Fish Roster & Progression**: Expanded species list with rarity weights, size/weight variation, and a Fishopedia / Catch Log UI.
  > 4. **Persistence & Audio**: `localStorage` save data and Web Audio SFX.

## Critical Gaps & Incomplete Mechanics
- [ ] **No win condition, loss/Game Over state, or Reset button**: Endless casting loop with no bait limit, session clock, goal, unlockables, or even a score/streak reset control.
- [ ] **Exploitable fight resolution**: `checkCatchResult()` (`fishao-engine.js`) only checks whether `indicatorPos` sits in the green zone at the exact final millisecond when `fightTimer <= 0`. Pinning the gauge at `0` or `200` for 9 seconds has zero penalty (no line snap and no continuous reel progress).
- [ ] **No casting aim or bite-hook reaction**: Casting always lands at the same spot and fish auto-hook when `biteTimer <= 0` with no player reaction timing.
- [ ] **Very thin content**: Only 3 fish (`Minnow`, `Bass`, `Tuna`) chosen with uniform `1/3` RNG.
- [ ] **Unrendered engine state**: `state.escapes` and `state.catchHistory` (last 10 catches) are tracked in `fishao-engine.js` but never displayed anywhere in `index.html`.

## Polish & Tech Debt
- [ ] Surface `catchHistory` and `escapes` in a Catch Log / Stats panel and add a Reset Session button.
- [ ] Add `localStorage` persistence for high score, best streak, and caught species.
- [ ] Add procedural Web Audio SFX (cast swoosh/splash, bite alert, reel ticks, catch fanfare, line snap).

## What Already Works
- Clean zero-DOM state machine (`IDLE → CASTING → WAITING_FOR_BITE → FIGHTING_FISH → CAUGHT | LOST → IDLE`) with clamped `dt` stepping and zero `setTimeout` races.
- Animated bending rod, bobbing float, struggling fish visual, and working keyboard (`Space`, `←/→`, `A/D`) + touch/mouse hold controls.
