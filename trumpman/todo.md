# Trumpman — TODO & Done-ness Review

- **Status**: `Playable — Needs Maze Fixes & Editor Polish`
- **Type**: Game (4-Level Arcade Maze Chase + Built-in Level Editor)
- **Requirements / Design Spec Needed?**: **No** — `spec.md` is thorough and clear; remaining items are concrete map-data bugs, a minor spec sync, and editor/audio polish.

## Critical Map & Spec Bugs
- [ ] **Level 3 traps 2 of 3 Cops inside sealed wall boxes (`trumpman-engine.js`)**: `MAZE_LEVELS[2]` places `COP_SPAWN` (`5`) in three jail pockets (`(4,5)`, `(10,5)`, `(16,5)`), but the left (`cols 3–5, rows 4–6`) and right (`cols 15–17, rows 4–6`) pockets are completely enclosed by `TILE.WALL` (`1`) with **no `JAIL_DOOR` (`6`)**, trapping 2 Cops permanently.
- [ ] **4th Cop never spawns & Level 2 jail wall gap**: All 4 mazes only contain three `COP_SPAWN` (`5`) tiles, so the 4th purple Cop (`#B10DC9`) described in `spec.md` never spawns; Level 2's right jail wall (`col 13, rows 5–6`) uses `0` (cash bags) instead of `1` (wall).
- [ ] **Spec vs. Code mismatch on Burger Power-Up vs. Tax Collector**: `spec.md` §4 still says `isPoweredUp` protects against the Tax Collector, whereas `checkCollisions()` intentionally keeps the Tax Collector lethal during Burger power-up (`"TAXED!"`). Update `spec.md` to match.
- [ ] **Tax Collector stealing the final cash bag**: Currently triggers `handleLevelClear()` as a win; confirm whether this should clear the level or penalize/require player pickup.

## Level Editor & Audio Polish
- [ ] Upgrade Level Editor (`` ` ``): add JSON **Import**, `localStorage` custom level persistence, mouse click/drag tile painting, and exit validation (ensure at least one `PLAYER_SPAWN` and `JAIL_DOOR`).
- [ ] Add procedural Web Audio retro arcade SFX (cash pickup, burger chomp, cop eaten, Tax Collector siren, Supreme Court gavel, death, level clear).

## What Already Works
- Zero-CDN offline 4-level maze chase with continuous swept-circle + tile-swap anti-tunneling collision, pheromone-guided Cops & cash-stealing Tax Collector, once-per-level Supreme Court Judge (`⚖️`), warp tunnels, `3-2-1-GO!` countdown, Pause/Restart, `localStorage` Best Score, and working keyboard Level Editor with JSON export.
