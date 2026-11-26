# The Obsidian Labyrinth — Technical Specification (`spec.md`)

## 1. Overview
A retro party-based first-person dungeon crawler RPG featuring 1–4 adventurer party creation, Oakhaven Village hub, 9×9 grid-based labyrinth exploration with fog-of-war mini-map, and turn-based tactical combat culminating in The Obsidian Warden boss encounter.

## 2. Project Layout
```
Obsidian/
├── index.html                    # Retro RPG UI shell, CSS, keyboard/button bindings
├── obsidian-engine.js            # Pure headless RPG rules, dungeon map & combat engine
├── tests/
│   ├── obsidian-engine.test.mjs  # Headless Node.js unit test suite (node:test)
│   └── browser-smoke.mjs         # Automated Chromium CDP end-to-end smoke test
├── spec.md                       # Technical specification
├── vers.md                       # Version archaeology & drift notes
├── readme.md                     # User manual
└── turf/                         # Archived originals & empty folder (gitignored)
```

## 3. Core Mechanics (`obsidian-engine.js`)
- **Character Creation**:
  - **Races**: `HUMAN` (+1 to two distinct player-chosen stats, +1 HP/lvl), `ELF` (+2 DEX), `DWARF` (+2 CON, +2 HP/lvl), `HALFLING` (+2 DEX).
  - **Classes**: `WARRIOR` (10 base HP, STR, Second Wind), `ROGUE` (8 base HP, DEX, Sneak Attack), `MAGE` (6 base HP, INT, Magic Missile), `CLERIC` (8 base HP, WIS, Cure Light Wounds / Sacred Flame).
  - **Stats**: 3d6 raw rolls per stat (`STR`, `DEX`, `CON`, `INT`, `WIS`, `CHA`); modifier `floor((score - 10) / 2)`; derived `HP = max(1, base_hp + CON mod + race_hp_bonus)`, `AC = 10 + DEX mod + gear bonuses`.
- **Dungeon Exploration (`DEFAULT_DUNGEON_MAP`, 9×9)**:
  - Tile legend: `#` wall, `.` floor, `E` entrance, `T` treasure chest (gold + Health Potion), `F` luminous spring (full HP/MP restore), `G` monster ambush, `B` Obsidian Warden boss.
  - Supports `moveForward`, `moveBackward`, `turnLeft`, `turnRight`, first-person ASCII view generation (`getFirstPersonView`), and explored-tile tracking.
- **Turn-Based Combat**:
  - Actions: `attack` (d20 vs enemy AC, nat-20 crit), `spell` (class signature spell/ability costing 1 MP), `item` (Health Potion restoring `8 + 1d4` HP), `defend` (+3 AC until next round), `flee` (disabled on boss).
  - Victory awards party gold and XP (level up at `level * 100` XP); party defeat allows recovery in Oakhaven.
- **Persistence**: Serialized to `localStorage` under `obsidian-labyrinth-v1`.

## 4. Verification
```bash
node --test Obsidian/tests/obsidian-engine.test.mjs
node Obsidian/tests/browser-smoke.mjs
```
