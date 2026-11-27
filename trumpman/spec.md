# Trumpman — Technical & Gameplay Specification (`spec.md`)

## 1. Overview
**Trumpman** is a multi-level Pac-Man-inspired arcade maze game. The player steers Trumpman across four 21×12 mazes to collect every gold cash bag while dodging four patrolling Cops and a pheromone-tracking Tax Collector, eating burger power-ups (`🍔`) to turn the tables on Cops, and calling in a once-per-level **Supreme Court Intervention (`⚖️`)** to clear active pursuers. A built-in **Level Editor** lets players paint, resize, export, and immediately play custom mazes.

---

## 2. Architecture
| File | Role |
| :--- | :--- |
| `trumpman-engine.js` | Pure zero-DOM ES module with deterministic seeded RNG (`mulberry32`), tile-to-tile grid kinematics, pheromone maps, Cop/Tax Collector/Judge AI, state machine, and built-in map editor actions. |
| `index.html` | HTML5 Canvas renderer, single-RAF animation loop, procedural Web Audio retro SFX synthesizer + Mute (`M`), HUD (`Score`, `Best`, `Level`, `Lives`, `⚖️ Court` status), Speed Slider, action buttons, upgraded Level Editor toolbar (tile brush, mouse click/drag painting, JSON Export/Import, `localStorage` custom level save/load, live validation), keyboard controller, and `localStorage` high-score persistence. |

---

## 3. Tile Types & Maze Levels
Each maze is a 2D integer grid (`TILE_SIZE = 28px`, default 21×12 = 588×336px canvas; supports toroidal edge wrapping such as Level 1 Row 4's horizontal tunnel):

| ID | Constant | Meaning |
| :--- | :--- | :--- |
| `0` | `TILE.CASH_BAG` | Gold cash bag (`+10` pts; clearing all advances level; Tax Collector steals for `-10` pts) |
| `1` | `TILE.WALL` | Impassable maze wall |
| `2` | `TILE.POWER_UP` | Burger (`🍔`, `+50` pts; triggers 12s frightened state on active Cops) |
| `3` | `TILE.TRUMPMAN_START` | Trumpman spawn tile |
| `4` | `TILE.JAIL_FLOOR` | Cop/Tax Collector jail interior |
| `5` | `TILE.COP_SPAWN` | Cop & Tax Collector spawn points inside jail |
| `6` | `TILE.JAIL_DOOR` | Jail exit barrier (impassable to Trumpman and roaming enemies; passable while `EXITING_JAIL`) |
| `7` | `TILE.EMPTY_PATH` | Open corridor |

There are **4 built-in levels** (`MAZE_LEVELS[0..3]`), each containing **4 `COP_SPAWN` tiles** so all 4 Cops (red, blue, orange, purple) spawn and exit through `JAIL_DOOR` tiles via BFS pathfinding. Base Cop speed ramps from `1.6` tiles/sec on Level 1 by `+0.15` per level (capped at `2.5`).

---

## 4. Entities & AI Behaviors
- **Trumpman**: Moves tile-to-tile at `2.5` tiles/sec (scaled by `gameSpeedMultiplier` `0.5x–3.0x`), supports queued turn requests + corridor persistence, leaves a decaying green pheromone trail (length 8), and gains 3s post-respawn invulnerability.
- **Cops (4 per level)**:
  - Exit jail on staggered release timers (`0s, 2.5s, 5.0s, 7.5s`) using BFS through jail tiles and `JAIL_DOOR` exits.
  - `NORMAL`: Deposit repelling pheromones on `copPheromoneMap` (preventing clumping), chase Trumpman while avoiding occupied cop tiles, and switch to `EVADING_PROXIMITY` for 2s if two Cops come within `1.5 * TILE_SIZE`.
  - `FRIGHTENED`: Triggered by `🍔` power-up (`12s`, `0.5x` speed), flee from Trumpman; colliding scores `+200` pts and transitions Cop to `EATEN`.
  - `EATEN`: Eyes fly straight back to spawn at `2.5x` speed and re-enter jail with a `+3s` respawn penalty.
- **Tax Collector (`T$`)**:
  - Spawns inside jail after `20s` of gameplay (`speed = 2.5`), exits into the maze, and steals cash bags (`-10` pts each).
  - Switches between `HUNTING_PHEROMONE` (follows Trumpman's green trail) and `RANDOM` (self-repelling pheromone exploration).
  - Immune to burger power-ups: Trumpman cannot eat the Tax Collector, and the Tax Collector **remains lethal during Burger Power-Up** (catching Trumpman with `"TAXED!"`). Only post-respawn invulnerability or an active Supreme Court Intervention protects against it; the Supreme Court Judge can banish it (`+500` pts).
- **Supreme Court Judge (`⚖️`)**:
  - Triggered once per level via **`J`**, **`Space`**, or the HUD button during `PLAYING`.
  - Flies in (`FLYING_IN`), hunts active Tax Collector first (`+500` pts) then all active Cops (`+100` pts each, sending them back to jail as `EATEN`), then departs (`FLYING_OUT`) and returns control to `PLAYING`.

---

## 5. Controls, Audio & State Machine
- **States**: `INIT`, `COUNTDOWN`, `PLAYING`, `PAUSED`, `SUPREME_COURT`, `LIFE_LOST_ANIM`, `LEVEL_CLEAR`, `GAME_OVER`, `EDITOR`.
- **Audio**: Procedural Web Audio API retro arcade SFX (cash pickup, burger power-up, cop eaten, Tax Collector siren, Supreme Court gavel, death, level clear) with Mute toggle (`M`), wrapped in `try/catch` for headless safety.
- **Gameplay Controls**:
  - Move: `Arrow Keys` or `W/A/S/D`
  - Supreme Court Intervention: `J` or `Space` (or HUD button)
  - Pause / Resume: `P`
  - Mute / Unmute SFX: `M` (or HUD button)
  - Restart Game: `R`
  - Toggle Level Editor: `` ` ``
- **Editor Controls**:
  - Move cursor: `Arrow Keys`
  - Paint tile: Mouse click/drag with selected tile brush, or `0–7` (`Space` paints a Cash Bag)
  - Resize grid: `Ctrl + Arrow Keys` (`5×5` up to `50×50`)
  - Export / Import JSON: `E` or toolbar **Export JSON** / **Import JSON** buttons
  - Custom Level Persistence: **Save Custom** / **Load Custom** (`localStorage` key `trumpman_custom_map_v1`)
  - Exit Validation: Warns before leaving editor if the map is missing `TRUMPMAN_START` (`3`) or `JAIL_DOOR` (`6`); pressing `` ` `` a second time overrides and plays anyway.
