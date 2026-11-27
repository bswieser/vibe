# Spaceward Ho! Lite (SpacewardClone) — TODO & Done-ness Review

- **Status**: `Work-in-Progress / Incomplete`
- **Type**: Game (Turn-Based 4X Galactic Strategy)
- **Requirements / Design Spec Needed?**: **YES — Formal 4X Game Design Spec Required**
  > `spec.md` only describes the current early-game economy/movement prototype. A formal 4X spec is required to define:
  > 1. **Planetary Conquest & Victory/Defeat**: How armed fleets bombard, invade, or capture enemy colonies so opponents can actually be eliminated and Victory/Defeat screens can trigger.
  > 2. **Fleet Stacking & Combat Math**: Merging/splitting `fleet.count`, multi-round ship combat (Weapon/Shield/HP/casualties), and whether custom ship class design is in scope.
  > 3. **Fog of War & Scouting**: Exploration visibility rules so Scout ships have a real gameplay role.
  > 4. **Planetary Economy & Upkeep**: Terraforming (gravity/temperature), colony abandonment, planetary spending sliders, and bankruptcy handling.
  > 5. **Galaxy Setup & AI Strategy**: New-game setup screen (player count, factions including already-drawn Romulan/Gorn hulls, map size, difficulty) and AI military/economic priorities.

## Critical Bugs & Incomplete Mechanics
- [ ] **Game CANNOT be won or lost in normal play**: `Planet.colonize()` (`spaceward-engine.js`) only claims unowned planets (`!this.owner`), and `Fleet.arrive()` only resolves fleet-vs-fleet combat—**there is zero planetary bombardment, invasion, or capture mechanic**. `checkVictory()` is unreachable, and `index.html` never reads `game.winner` or renders any Victory/Defeat modal.
- [ ] **Unused `fleet.count` & shallow single-roll combat**: `buildShip()` hardcodes `count = 1` with no fleet stacking; `Fleet.arrive()` ignores `count` entirely and resolves combat in one `weapon - shield` roll with duplicated 50/50 stalemate branches.
- [ ] **Missing core *Spaceward Ho!* 4X mechanics**: No Fog of War (all 28 worlds & enemy fleets are visible Turn 0, making Scouts pointless), no terraforming or colony abandonment (bad colonies permanently drain `-10` Money/turn), and no bankruptcy recovery.
- [ ] **Very weak AI & unused factions**: `aiTurn()` never builds `Fighter`s, leaves `shields` research at `0`, and sends fleets to random reachable planets (`rng() < 0.3`). `Romulan` and `Gorn` ship silhouettes exist in `index.html`, but `setup()` hardcodes only 2 players (Federation vs. Klingon).

## Polish & Tech Debt
- [ ] Wire `game.winner` to a Victory/Defeat overlay in `index.html` and disable `End Turn` after game end.
- [ ] Remove duplicate stalemate branch in `Fleet.arrive()` and add Save/Load (`localStorage`) + sound/turn feedback.

## What Already Works
- Clean headless 4X foundation (`spaceward-engine.js`) with scrollable `2000×1500` star map, 28 worlds (8 named + 20 procedural), draggable minimap, population/mining economy, normalized 4-slider tech research, drag-and-drop fleet range orders, ColonyShip colonization, and turn event log.
