# City Chase — TODO & Done-ness Review

- **Status**: `Playable — Needs Deadlock Fix & Polish`
- **Type**: Game (Traveling Salesman / Path-Blocking Territory Race vs. Genetic Algorithm AI)
- **Requirements / Design Spec Needed?**: **No** — Rules and multi-level progression are crisp and complete in `spec.md`.

## Bugs & Gameplay Gaps
- [ ] **Mutual-deadlock soft-lock (`citychase-engine.js`)**: `_checkEndConditions()` only ends a round when `neutralCount === 0` or someone crosses a line / enters an enemy city. When permanent trails wall off all remaining neutral cities from *both* the player and AI (`aiTrapped === true` and player also has zero clear paths), the match deadlocks permanently—forcing the player to intentionally crash into a line. Automatically resolve the round by city count when neither runner has any collision-free neutral target left.
- [ ] **Silent `aiTrapped` & unreachable dead code**: Surface `"AI Trapped!"` in the HUD/status bar when `aiTrapped` triggers, and remove the unreachable `ownedCities === 0` branches in `_checkEndConditions()`.
- [ ] **High-level city placement saturation**: On deep levels, `_generateCities()` breaks silently after 1000 attempts when `12 + 2*(L-1)` cities with `84px` spacing can't fit in `800×600`. Gracefully relax minimum spacing or cap city count on high levels.

## Polish & Quality-of-Life
- [ ] Add Pause (`P`), keyboard shortcuts (`R` restart, `Enter`/`Space` Next Level), a **Retry Level** option alongside Restart from Level 1, and `localStorage` Best Level tracking.
- [ ] Add subtle Web Audio SFX (countdown beeps, city capture chime, line-crash buzz, level victory).

## What Already Works
- Complete offline, `dt`-scaled multi-level game (`citychase-engine.js` + `index.html`) with 5-second countdown, hover aiming preview, strict pre-commit segment intersection, simultaneous head-on draw handling, deterministic Genetic Algorithm path planner (`GeneticPathPlanner`) with dynamic re-planning, and scaling levels.
