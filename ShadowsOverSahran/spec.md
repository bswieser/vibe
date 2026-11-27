# Shadows over Sahran — Specification (`spec.md`)

**Act 1: The Traitor's Return** is a standalone, offline-ready isometric tactical RPG skirmish with detective investigation mechanics, promoted from `myna/turf/patty.htm`.

---

## 1. Architecture
- **`sahran-engine.js`** — Pure zero-DOM ES module holding all game rules, deterministic Mulberry32 RNG (`createRng`), grid generation, BFS pathfinding, abilities, destructible acidic cover & acid pool hazards, Passive Reveal clues, Deduction Board realizations, enemy AI, and win/loss evaluation.
- **`index.html`** — Self-contained offline UI (no external CDN scripts or font imports) using the gold/obsidian/acid-green palette (`--sahran-gold: #c5a059`, `--sahran-shadow: #1a1a2e`, `--acid-green: #4ade80`), isometric HTML5 Canvas renderer with painter's-order depth sorting, hover tooltips, tactical action bar, Deduction Board modal, and Victory/Defeat modal.

---

## 2. Battlefield & Grid
- **Dimensions**: `12 × 12` isometric diamond grid (`TILE_W = 64`, `TILE_H = 32`).
- **Terrain**: `GRASS` (~80%) and `DIRT` (~20%), deterministically generated from the active `seed` (optional URL parameter `?seed=<number>`).
- **Destructible Cover**: ~15% of non-reserved tiles spawn a `Cover` barricade (`40 HP`). Spawn zones and adjacent exit tiles are kept clear so units never spawn inside cover or get trapped.
- **Clue Placement**: All 3 clues (`clue_1`, `clue_2`, `clue_3`) are guaranteed to spawn on distinct open, cover-free tiles distributed across early, mid, and far battlefield zones.

---

## 3. Units & Abilities

### Player Champions (`TEAM.PLAYER`)
| Unit | Spawn | HP | AP | Abilities |
| :--- | :---: | :---: | :---: | :--- |
| **Kaelen (Warrior)** | `(1, 1)` | 120 | 6 | **Power Cleave** (3 AP, range 1, 35–44 dmg, hits enemy or cover); **Bulwark** (2 AP, self-buff: halves incoming damage & absorbs up to 20 dmg until next player turn) |
| **Mira (Mage)** | `(1, 2)` | 80 | 8 | **Fireball** (4 AP, range 5, 40–49 dmg, hits enemy or cover); **Arcane Shift** (2 AP, range 4 teleport to any walkable tile, bypassing cover) |

### Enemy Forces (`TEAM.ENEMY`)
| Unit | Spawn | HP | AP | Abilities |
| :--- | :---: | :---: | :---: | :--- |
| **Cultist Grunt #1** | `(8, 8)` | 45 | 4 | **Acid Dagger** (2 AP, range 1, 15 dmg + Acid Splash) |
| **Cultist Grunt #2** | `(9, 5)` | 45 | 4 | **Acid Dagger** (2 AP, range 1, 15 dmg + Acid Splash) |
| **Blake (Traitor)** *(Boss)* | `(10, 10)` | 200 | 6 | **Acid Dagger** (2 AP, range 1, 18 dmg + Acid Splash) |

---

## 4. Core Mechanics
1. **AP & Pathfinding Movement**:
   - Living champions move along shortest orthogonal walkable paths (BFS) costing `1 AP` per tile.
   - Units cannot move through intact cover (`cover.hp > 0`) or other living units.
2. **Acid Splash & Acid Pool Hazards**:
   - Whenever an enemy strikes with `Acid Dagger`, every intact cover in the `3 × 3` neighborhood around the attacker becomes `isAcidic = true` and takes `10` corrosion damage.
   - When acidic cover reaches `0 HP` (from acid splash or player attacks), it dissolves into an **Acid Pool** (`cell.acidPool = true`). Walking or teleporting onto an Acid Pool deals `8` acid damage (`4` with Acid Ward).
3. **Passive Reveal & Deduction Board**:
   - Whenever a living champion moves or teleports (and at battle start), their `3 × 3` neighborhood is scanned for unrevealed clue tiles (`checkPassiveReveal`).
   - Discovered clues appear on the **Deduction Board**. Linking any 2 discovered clues unlocks one of 3 narrative realizations and an immediate tactical bonus:
     - `clue_1 + clue_2` (**The Alchemical Sabotage**): **Acid Ward** — halves Acid Pool damage and reduces Acid Dagger hits by 3.
     - `clue_1 + clue_3` (**Inside Betrayal**): **Traitor's Tell** — Champions deal `+10` bonus damage against Blake (Traitor).
     - `clue_2 + clue_3` (**The Dockside Ambush**): **Tactical Surge** — Living Champions immediately gain `+2 AP`.
4. **Turn Cycle & Enemy AI**:
   - On `End Turn`, control switches to `ENEMY`. Living enemies act in sequence: each selects the nearest living champion, advances up to 3 walkable tiles via BFS (reserving 2 AP to strike if melee range is reachable), and attacks with `Acid Dagger` if adjacent.
   - After the final enemy acts (or immediately if 0 enemies remain), control returns to `PLAYER`, `turnNumber` increments, all living units restore `ap = maxAp`, and temporary Bulwark shields expire.
5. **Win / Loss & Restart**:
   - **Victory**: All enemy units are defeated (`status = 'VICTORY'`).
   - **Defeat**: All player champions are defeated (`status = 'DEFEAT'`).
   - **Restart**: Resets map, units, clues, deductions, and log cleanly with a fresh (or specified) seed.
