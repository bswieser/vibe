# Theogny — TODO & Game Spec Checklist

- **Status**: `Work-in-Progress / Incomplete` *(Hex map system & renderer operational; awaiting full game rules spec)*
- **Type**: Game (Ancient Greece Mythological Strategy)
- **Requirements / Design Spec Needed?**: **YES — Full Game Design Spec Pending**
  > The Ancient Greece hex map engine (`theogny-map.js`), authentic 2004/2016 masked GIF sprites, Color + Classic Mac B&W renderer, hex picking, 25 regions, 23 cities, and Land/Sea A* pathfinding are now operational in HTML5/JS.
  > Once the original **Theogny** game spec is provided, use it to define and implement:
  > 1. **Factions, Players & Victory Conditions**: How city-states / regions are controlled, starting setups, Human vs. AI players, and win/loss conditions.
  > 2. **Turn Loop & Economy**: Turn structure, territory/city production, resource types, and unit recruitment (`Boat`, `Wagon`, `Hero`, `Oracle`, armies).
  > 3. **Gods & Pantheon Mechanics (`18 Gods`)**: How Zeus, Athena, Poseidon, Ares, Aesculapius, Hades, etc. interact with players, blessings, favors, wrath, and divine interventions.
  > 4. **Diplomacy & Delegations** *(hinted in `Theogny.r` `MENU 1000` & `DITL 131–132`)*: Sending delegations between cities with messages, and handling arrivals (`accept alliance`, `accept surrender`, `hold them hostage`, `kill them`, `release them`).
  > 5. **Combat, Movement & Fog of War**: Movement points per turn, land/naval combat resolution, sieges, Hero/Oracle special abilities, and sound effects.

## Operational Foundation (Done)
- [x] Extracted all `63 × 49` (`3,087`) hex tiles, 23 named city-states, 25 historical regions, and 18 Gods from `Greece.java` into zero-DOM `theogny-map.js`.
- [x] Ported `TileLoader.loadMaskedImage()` and `TileImagePanel.blat()` painter's order to offline HTML5 Canvas supporting both Color (`*-c.gif`) and Classic Mac B&W (`*-b.gif`) styles.
- [x] Implemented exact point-in-hex-polygon picking (`pixelToHex`), Even-Q neighbors, cube hex distance, and Land/Sea/Divine A* hex pathfinding.
- [x] Built interactive Explorer UI with pan/zoom, minimap, City/Region jump selectors, Hex Inspector, Path Tester, and authentic unit/god/flag sprite placement.

## Pending Game Implementation (Awaiting Spec)
- [ ] Core game state machine (`theogny-engine.js`) with factions, turns, economy, and victory conditions.
- [ ] Unit roster (`Boat`, `Wagon`, armies, `Hero`, `Oracle`), movement points, embarking/disembarking, and combat resolution.
- [ ] Diplomacy & Delegation system (`accept alliance`, `accept surrender`, `hold hostage`, `kill`, `release`).
- [ ] Pantheon / 18 Greek Gods favor, miracles, and divine event mechanics.
- [ ] AI opponents, `localStorage` Save/Load, and procedural Web Audio SFX.
