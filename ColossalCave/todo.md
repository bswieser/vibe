# Colossal Cave — TODO & Done-ness Review

- **Status**: `Work-in-Progress / Incomplete`
- **Type**: Game (Interactive Fiction / Text Adventure)
- **Requirements / Design Spec Needed?**: **YES — Formal Game Design Spec Required**
  > `spec.md` only describes the current 8-room opening slice. A formal design spec is needed to define:
  > 1. **Target Scope**: Compact original mini-adventure homage **vs.** faithful port of classic Crowther & Woods Colossal Cave regions (Hall of Mists, Bird/Snake/Troll/Maze, Pirate, Endgame).
  > 2. **Treasure, Scoring & Win Condition**: Treasure roster, point values, deposit location (`insideBuilding`), and Victory ending criteria.
  > 3. **Hazards & Death Rules**: Grue/pit death when moving in darkness, enemy encounters, and resurrection/Game Over rules to wire `isGameOver`.
  > 4. **Parser & Inventory Rules**: Carry capacity, light-source lifecycle, save/load (`SAVE`/`RESTORE`), and data-driven doors/locks.

## Critical Gaps & Incomplete Mechanics
- [ ] **No win condition, 0 treasures, and 0 score**: There is no treasure hunting, scoring, or victory state.
- [ ] **Unreachable Game Over / Death**: `state.isGameOver` (`adventure-engine.js`) is initialized to `false` and checked on input, but **never set to `true` anywhere**. Dark rooms warn *"likely to be eaten by a grue"*, yet moving in the dark never harms the player.
- [ ] **Prologue-only world (8 rooms, 5 items, 1 puzzle)**: Surface has 5 rooms (`outside`, `insideBuilding`, `forest1`, `forest2`, `clearing`) and underground has only 3 (`grateTop`, `cobbleCrawl`, `debrisRoom`). The sole puzzle is unlocking the grate; `debrisRoom`'s canyon exit is hardcoded as `"currently blocked by fallen rock"`.
- [ ] **Unused / hardcoded metadata**: Exits declare `door: 'building_door'` and items declare `unlocks: 'grate_lock'` / `lockId: 'grate_lock'`, yet `unlock`/`lock` hardcode `'grate'` & `'keys'`; `VOCABULARY.verbs` is unused by `parseInput()`.

## Polish & Tech Debt
- [ ] Data-drive lock/door interactions via `lockId`/`unlocks` and clean up dead metadata.
- [ ] Add `SAVE`/`RESTORE` persistence (`localStorage`) and remove the external Google Fonts `<link>` in `index.html` for strict offline parity.

## What Already Works
- Solid headless `AdventureGame` engine with alias/phrasal-verb parser (`N/S/E/W/U/D`, `TURN ON/OFF`, `PICK UP`, `WITH <item>`), 200-turn brass lamp fuel countdown (works carried or dropped), and `XYZZY` teleportation.
- Clean UI with status bar, `ArrowUp`/`ArrowDown` command history, quick-command chips, XSS-safe output, and Restart.
