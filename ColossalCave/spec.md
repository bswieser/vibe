# Colossal Cave Adventure — Technical Specification (`spec.md`)

## 1. Overview
Browser-based classic text-adventure homage inspired by Crowther & Woods' *Colossal Cave Adventure*. Players navigate an 8-room surface and underground map, examine scenery and items, manage a brass lamp with fuel, unlock a steel grate into the subterranean cave, and discover the `XYZZY` magic word.

## 2. Project Layout
```
ColossalCave/
├── index.html                     # Self-contained UI shell, status bar, history & event bindings
├── adventure-engine.js            # Pure headless AdventureGame engine, room/item graph & parser
├── tests/
│   ├── adventure-engine.test.mjs  # Headless Node.js unit test suite
│   └── browser-smoke.mjs          # Automated Chromium CDP end-to-end smoke test
├── spec.md                        # Technical specification
├── vers.md                        # Version archaeology & drift notes
├── readme.md                      # User manual
└── turf/                          # Archived original adven.htm (gitignored)
```

## 3. World & Mechanics
- **Rooms (8)**:
  - Surface: `outside` (End of a Road), `insideBuilding` (Inside Well House), `forest1` (Forest Path), `forest2` (Deep Forest — dark), `clearing` (Small Clearing).
  - Underground (all dark): `grateTop` (Top of Grate Chamber), `cobbleCrawl` (Cobble Crawl), `debrisRoom` (Debris Room).
- **Items (5)**:
  - `flyer` (outside, takeable, readable), `keys` (insideBuilding, unlocks `grate`), `lamp` (insideBuilding, lightable, 200 turns of fuel, warning at 15), `grate` (shared between `insideBuilding` & `grateTop`, locked/closed initially), `note` (clearing, takeable, readable).
- **Lighting**: A dark room is illuminated whenever `lamp.properties.isLit` is `true` and the lamp is either carried in inventory or dropped in the player's current room.
- **Parser (`parseInput`)**: Supports single-word directions (`N/S/E/W/U/D`), verb aliases (`GET/GRAB`, `I/INV`, `EXAMINE/X/L`), phrasal verbs (`TURN ON/OFF`, `PICK UP`), article/preposition stripping (`THE/A/AN/AT/TO/IN/ON`), and `WITH <instrument>` parsing.
- **Magic Word (`XYZZY`)**: Teleports between `debrisRoom` (when illuminated) and `insideBuilding`; prints classic hollow-voice flavor elsewhere.

## 4. Verification
```bash
node --test ColossalCave/tests/adventure-engine.test.mjs
node ColossalCave/tests/browser-smoke.mjs
```
