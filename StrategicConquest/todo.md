# Strategic Conquest — TODO & Done-ness Review

- **Status**: `Playable — Near-Complete (Minor AI & Edge-Case Polish)`
- **Type**: Game (Turn-Based Combined-Arms Strategy)
- **Requirements / Design Spec Needed?**: **No** — `spec.md` thoroughly specifies rules, module boundaries, and intentional divergences from the 1987 Strategic Conquest II manual.

## Remaining Bugs & AI Gaps
- [ ] **AI Fog-of-War omniscience (`ai-controller.js`)**: Although `gameMap` tracks `exploredByAI`, `AIController` queries `Object.values(cities)` and `Object.values(units)` globally without filtering enemy targets by `exploredByAI`, letting AI aircraft, ships, and transports target unseen player assets across the map. Filter enemy targets by `exploredByAI` (or add a Fair Fog toggle).
- [ ] **Carrier AI doesn't operate as a mobile airbase (`ai-controller.js`)**: `CARRIER` falls into the generic `isSea` warship branch and sails directly into combat instead of staying at standoff range to ferry/refuel/launch Fighters.
- [ ] **Mutual zero-city draw unhandled (`game-engine.js`)**: `checkWinCondition()` only ends the game on `(playerCities > 0 && aiCities === 0)` or vice versa. If a Strategic Bomber neutralizes the last city of both sides simultaneously (`0 && 0`), handle it cleanly as a Draw.

## Polish & Tech Debt
- [ ] Replace external Tailwind CSS & Google Fonts CDN links in `stratcon-rf3.htm` with local/inline CSS for 100% offline playability.

## What Already Works
- Full decoupled multi-module architecture (`game-engine.js`, `ai-controller.js`, `map-generator.js`, `ui-controller.js`, `sound-engine.js`) with 8 unit types, binary-heap A* pathfinding, fog of war + God Mode (`G`) + Auto Play (`A`), 3-state Transport/Carrier load/unload modes, `A <-> B` Patrol routes, scaling Strategic Bomber blasts with shockwave VFX & procedural Web Audio SFX, minimap, stack cycling, guaranteed-playable map generation, and `localStorage` Save/Load.
