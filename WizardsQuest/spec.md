# Wizard's Quest — Technical & Gameplay Specification (`spec.md`)

## 1. Overview
**Wizard's Quest** is a digital adaptation of the classic Avalon Hill 3rd Edition fantasy board game set in the realm of **Marnon**. Two to four players (Human or AI) claim castles and territories, secretly hide their opponents' three treasures (`Crown`, `Ring`, `Chest`), recruit reinforcements, Heroes, and Sorcerers, battle invading Orc hordes, dodge the roaming Dragon, seek the Wizard's blessing, and race to recover all three of their own hidden treasures (or eliminate all rival kingdoms).

---

## 2. Architecture
The project is split cleanly into a pure zero-DOM game engine and a thin SVG/HTML browser UI:

| File | Role |
| :--- | :--- |
| `wizardsquest-engine.js` | Pure ES module (zero DOM, zero timers, deterministic seeded PRNG via Mulberry32) holding map topology, Petition card deck, state machine, combat math, world phases, AI decision logic, and win checks. |
| `index.html` | Interactive SVG map layered over `wizardsquest.png`, player setup modal, territory inspector, Hero/Sorcerer recruitment controls, calibration panel, game log, and victory overlay. |
| `wizardsquest.png` | Scanned Marnon board backdrop used beneath the interactive SVG polygon overlay. |
| `Wizard's_Quest_Rulebook_3rd_Edition.pdf` | Reference rulebook for the 3rd Edition tabletop game. |

---

## 3. Map Topology & Terrain
- **6 Regions (36 Named Territories)**:
  1. **Golden Dunes** (`plain`, `+0`): `1,1` Lair of the Lizard – `1,6` Red Dune
  2. **Whispery Meadow** (`plain`, `+0`): `2,1` Heatherlawn – `2,6` Orc Hill
  3. **Misty Forest** (`forest`, `+1` defense): `3,1` Moss Glen – `3,6` South Hemp
  4. **Field of the Fallen** (`plain`, `+0`): `4,1` Cattle Meade – `4,6` Fernham
  5. **Ancient Forest** (`forest`, `+1` defense): `5,1` Spruceton – `5,6` Earthen Pass
  6. **Crystal Mountains** (`mountain`, `+1` defense): `6,1` Blood Rock – `6,6` Brecknock
- **8 Castles (`C1`–`C8`)**: Provide `+2` defensive die-range bonus.
- **3 Special Crossings (`+2` defense when attacked across)**:
  - Dewbury Bridge (`1,2` ↔ `1,4`)
  - Portston Bridge (`2,2` ↔ `2,3`)
  - The Great Tunnel (`3,2` ↔ `5,6`)
- **Graph Integrity**: All 44 nodes (`36` territories + `8` castles) form a 100% symmetric adjacency graph (`u ∈ adj[v] ⇔ v ∈ adj[u]`).

---

## 4. Phase State Machine
1. `SETUP_PLAYERS (-1)`: Configure 2–4 players (`human`, `ai`, or `none`) and names.
2. `SETUP_CASTLE (0)`: Each player claims one empty Castle (`C1`–`C8`) with 1 starting unit.
3. `SETUP_ORC_FILL (1)`: Automatic — all unclaimed castles and 2 random territories per region receive 2 Orcs each.
4. `SETUP_PLAYER_CLAIM (2)`: Players alternate claiming remaining empty territories (1 unit each) until none remain.
5. `SETUP_TREASURE (3)`: Each player secretly hides the next player's 3 treasures (`Crown`, `Ring`, `Chest`) in territories not owned by that target player.
6. `SETUP_REINFORCE (4)`: Each player places 5 initial reinforcements on owned territories.
   - *Convenience*: `autoFinishSetup()` allows skipping manual setup directly to Turn 1.
7. **Turn Loop** (repeats until `GAME_OVER`):
   - `ORC_PHASE (5)`: Existing Orc territories grow `+1` up to `4`; Orc territories already at `4` frenzy-attack an adjacent non-Orc territory.
   - `DRAGON_PHASE (6)`: Dragon moves to a random territory and devours 1–2 non-Orc units; territories reduced to `0` become unclaimed.
   - `WIZARD_PHASE (7)`: Wizard moves to a random territory and grants `+2` reinforcements if owned by a player.
   - `PLAYER_TURN (8)`: Each surviving player:
     - Receives `max(4, ownedTerritories) + petitionCard.men` (clamped `>= 1`) reinforcements drawn from the 10-card Petition Deck (derived from `cards.xml`).
     - Places reinforcements, optionally spending `2` men for a **Hero (`+1`)** or `3` men for a **Sorcerer (`+2`)** on an owned territory.
     - Selects any owned territory with `>= 2` units to transfer units to adjacent friendly land, claim empty land, or attack adjacent enemies.
     - Clicks **End Turn** when done.
8. `GAME_OVER (9)`: Triggered immediately when a player recovers all 3 of their hidden treasures or is the sole remaining kingdom.

---

## 5. Combat Rules (Die-Range System)
- **Attacker Range**: `clamp(1, 6, min(count, 4) + (hero ? 1 : 0) + (sorcerer ? 2 : 0))`
- **Defender Range**: `clamp(1, 6, min(count, 4) + (hero ? 1 : 0) + (sorcerer ? 2 : 0) + (forest/mountain ? 1 : 0) + (castle ? 2 : 0) + (bridge/tunnel ? 2 : 0))`
- Both sides roll `1d6`. A roll `<= range` scores 1 hit simultaneously.
- A defending territory reduced to `0` is captured (moving `1` attacking unit in and recovering any of the attacker's hidden treasures there) if the attacker still has `>= 2` units; otherwise it becomes vacant (`owner = null`).
- Attacking territories can never drop below `1` unit via movement or occupation.

---

## 6. AI Behavior
AI players participate automatically in every phase:
- **Setup**: Claims open castles, expands adjacently, hides opponents' treasures in fortified Orc castles/mountains, and reinforces borders.
- **Reinforce**: Strengthens weakest border territories and occasionally recruits Heroes.
- **Combat**: Claims adjacent empty tiles first, then launches favorable attacks where it outnumbers the defender and holds a competitive combat range before ending its turn.
