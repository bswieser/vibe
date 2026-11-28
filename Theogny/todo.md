# Theogny — TODO & Game Spec Checklist

- **Status**: `Work-in-Progress / Incomplete` *(Hex map system & renderer operational; reconstructed game rules manual ready at [manual.md](manual.md) for review)*
- **Type**: Game (Ancient Greece Mythological Strategy)
- **Requirements / Design Spec Needed?**: **Draft Ready (`manual.md`) — Awaiting Approval / Tuning**
  > A complete reconstructed rules manual ([manual.md](manual.md)) has been drafted combining your recalled *Wizard's Quest* × *Strategic Conquest* mechanics (Hoplites, Horse, Archers, Boats, Wagons, Flagged Cities & Point allocation, Mythic Relics like the Golden Fleece, and the 18 Gods' appearances & petitions) with authentic details recovered from Classic Mac `Theogny.r` (Hero/Oracle leaders & Delegation diplomacy). Review/edit `manual.md`, then green-light building `theogny-engine.js`!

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
