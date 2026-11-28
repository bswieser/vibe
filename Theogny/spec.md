# Theogny — Mythic Ancient Greece Strategy Technical Specification (`spec.md`)

## 1. Overview
**Theogny** is a complete, 100% offline HTML5/JS Ancient Greece mythological strategy game uniting the original Classic Macintosh resource tables (`Theogny.r`, 2004) and Java isometric hex renderer (`Greece.java` / `TileLoader.java` / `TileImagePanel.java`, 2009–2016) with a full turn-based *Wizard's Quest* × *Strategic Conquest* game engine (`manual.md`).

## 2. Project Layout
```
Theogny/
├── index.html                   # Playable HTML5 Canvas UI, HUD, Modals, Auto Play & Web Audio SFX
├── theogny-map.js               # Pure zero-DOM 63x49 Greece map, geometry, picking, 25 regions & A* pathfinder
├── theogny-sprites.js           # Pure zero-DOM Classic Mac 16-color & 1-bit B&W pixel-art icon engine
├── theogny-engine.js            # Pure zero-DOM game engine (economy, combat, relics, 18 gods, diplomacy, AI)
├── manual.md                    # Complete game rules manual
├── assets/                      # 60 authentic 2004/2016 GIF terrain/god/flag tiles + masks
│   └── icons/                   # 78 baked lossless PNG icons (39 sprites x Color + Classic Mac B&W)
├── tests/
│   ├── theogny-map.test.mjs     # Headless Node.js unit test suite (hex map + sprite engine)
│   ├── theogny-engine.test.mjs  # Headless Node.js unit test suite (rules, AI-vs-AI Auto Play to Victory)
│   └── browser-smoke.mjs        # Automated Chromium CDP browser smoke test (UI + live Auto Play)
├── spec.md                      # Technical specification
├── vers.md                      # Version archaeology (Classic Mac -> Java -> HTML5/JS)
└── readme.md                    # User manual & keyboard controls
```

## 3. Hex Map Coordinate System & Geometry (`theogny-map.js`)
- **Grid Dimensions**: `63 × 49` (`3,087` hexes, 1-based `hexId = row * 63 + col + 1`).
- **Map Pixel Canvas**: `2034 × 1570` px.
- **Tile Geometry (Even-Q Flat-Top Offset)**:
  - `K_SSIZE = 16`, `K_HSIZE = 48`, `K_VSIZE = 32`.
  - Odd columns (`col & 1 === 1`) sit at vertical offset `0`; even columns (`col & 1 === 0`) sit at `+16`.
  - Painter's order (`getDrawOrder`) matches `TileImagePanel.blat()`: row by row (`0..48`), odd columns then even columns.
- **World Data**:
  - **23 City-States** (Argos, Tegea, Sparta, Pylos, Mantinea, Olympia, Corinth, Rhium, Megara, Athens, Piraeus, Marathon, Thebes, Delphi, Thermopylae, Naupactus, Antirrhium, Anactorium, Chalcis, Eretria, Carystus, Elis, Messene).
  - **25 Historical Regions** (`gRGN`, `AEGINA` through `TRIPHYLIA`), with city-to-adjacent-region resolution (`getEffectiveRegionForHex`).
  - **18 Greek Gods** (`ZEUS`, `NEMISIS`, `ARES`, `HERA`, `ARTEMIS`, `APOLLO`, `APHRODITE`, `EROS`, `HADES`, `THANATOS`, `HYPNOS`, `MORPHEUS`, `THEMIS`, `AESCULAPIUS`, `HERMES`, `ATHENA`, `POSEIDON`, `HEPHAESTUS`).
- **Hex Algorithms**: Point-in-polygon picking (`pixelToHex`), cube distance (`hexDistance`), 6-way compass neighbors (`getHexNeighbors`), and A* pathfinding (`findHexPath`).

## 4. Game Engine Architecture (`theogny-engine.js`)
Pure deterministic ES module (seeded PRNG, zero DOM dependencies, serializable JSON state):
- **Factions**: 2–6 players from `FACTION_PRESETS` (Athens, Sparta, Thebes, Corinth, Argos, Chalcis), any Human/AI mix including 100% **Watch AI vs AI** mode.
- **Economy, Connected Territory & Regional Control**: Each city yields `5` Points/turn (`+3` with Agora) and serves as a supply hub for contiguous claimed countryside hexes. A unified BFS across all owned cities (`getConnectedTerritory`) counts each supplied hex **at most once** (preventing double-counting between neighboring cities) for `+1 Pt` per 3 connected hexes, while severed/cut-off hexes yield `0` until reconnected. Claiming happens organically as land stacks march, or optionally via a *Wizard's Quest*-style **Opening Territory Draft** (`openingDraft: true`, `6` hexes/player). Completing a `gRGN` region (owning all its cities + `min(12, ceil(25%))` connected hexes) unlocks the Regional Control Bonus (`+5 / +3` Historical, or `+6 / +3 / +2` with optional `balancedMode`). Five city upgrades (`agora`, `walls`, `barracks`, `temple`, `shipyard`) and 7 unit/leader types (`hoplite`, `horse`, `archer`, `boat`, `wagon`, `hero`, `oracle`).
- **Stack Movement & Naval Transport**: Dijkstra movement range (`getReachableHexes`), stack splitting (`splitStack`), automatic merging, Trireme embarking/disembarking, and Oracle 6-hex Relic Divination (`divineRelics`).
- **3-Sub-Round Combined-Arms Combat**: Opening Archer Volley → Cavalry Flank vs Hoplite Phalanx counter → Main Melee & Siege, incorporating terrain defense, City Walls, Hero morale, Mythic Relic bonuses, and Active God Tile/Regional modifiers.
- **Mythic Relics (`8` defined, `6` seeded per match)**: Always includes the **Golden Fleece** (worth `2` Relics toward the **3-Relic Mythic Quest Victory** at the faction's Home Capital), plus Aegis of Athena, Wings of Hermes, Trident of Poseidon, Caduceus, Bow of Apollo, Helm of Hades, and Lyre of Orpheus.
- **Single Presiding God Rule & Dual-Tier Influence**: Strictly at most **one** God (`activeGod`) occupies the board at any time. Their **Tile Aura** affects the exact hex they stand on, while their **Regional Aura** extends across the entire `gRGN` historical region. Players with a Temple or Oracle may **Petition** (`petitionGod`) any of the 18 Gods; Hubris (such as killing a foreign Delegation) summons **Nemesis**.
- **Classic `Theogny.r` Diplomacy**: `sendDelegation` & `respondToDelegation` (`accept_alliance`, `accept_surrender`, `hold_hostage`, `kill`, `release`).
- **Victory Conditions**: Mythic Quest (`3+` Relic value secured at Home Capital), Hegemony (`12+` cities), Conquest (last faction standing), or Turn-Limit Glory Score.
- **Strategic AI & Auto Play**: `runAITurn(factionId, { autoEndTurn })` evaluates city builds, combined-arms recruitment, petitions, relic divination, city capture, relic escort home, and diplomacy.

## 5. Playable UI, Renderer & Audio (`index.html`)
- Offline Canvas renderer baking `2034 × 1570` Color & Classic Mac B&W maps, Fog of War shroud, Presiding God Tile + Regional Aura, fanned tiny faction flags (`flag1..10`), dominant stack sprites with troop-count pills & Relic stars, clickable minimap, and 49-icon Gallery modal.
- **Auto Play (`A`)** toggle with `1x / 2x / 4x` speed selector (automatically steps both Human and AI turns — usable mid-game or as a full spectator/stress-test mode).
- **Dev Mode / Classic Map Explorer (`D`)**: Collapsible sandbox mode preserving the pre-game hex explorer view (Clean Map View, Hex & 6-Neighbor Inspector, 23 City / 25 Region Jump menus, A* Land/Sea/Divine Flight Pathfinder, Instant 18-God Summon, Freehand Unit/Multi-Flag/Relic/Building Painter integrated with the 49-Icon Gallery, Reveal All Relics, and `+50 Pts`).
- Self-contained procedural Web Audio synthesizer (`TheognyAudio`) with Mute (`M`), plus `localStorage` Save/Load (`theogny_campaign_save_v1`).

## 6. Verification
```bash
node --test Theogny/tests/theogny-map.test.mjs
node --test Theogny/tests/theogny-engine.test.mjs
node Theogny/tests/browser-smoke.mjs
```
