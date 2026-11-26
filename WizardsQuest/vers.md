# Wizard's Quest — Version Archaeology (`vers.md`)

This document records the lineage of every prototype archived in `WizardsQuest/turf/` and details the bugs and dropped features resolved in the active version (`index.html` + `wizardsquest-engine.js`).

---

## Timeline & Lineage

| Stage | Archived Files (`turf/`) | Dates | Key Characteristics | Drift / Findings |
| :--- | :--- | :--- | :--- | :--- |
| **1. Original Java + XML Engine** | `turf/WizardsQuest/` (`src/*.java`, `test/*.java`, `map.xml`, `cards.xml`, `WizardsQuest.iml`), `turf/out/`, `turf/untitled.ipr`, `turf/untitled.iws` | 2005-12-22 (Octavian XML utils), 2015-02-16 – 2016-04-24, 2024-11-29 | IntelliJ Java prototype by Bernie Wieser. Defined the canonical `map.xml` (all 36 named territories, 8 castles, water polygons, terrain modifiers, bridges/tunnel) and `cards.xml` (14 Petition cards), plus `TestMapFile.java` verifying graph symmetry. | `map.xml` had two minor data bugs: territory `2,3` (Sheep Meade) vertex `12,36` instead of `17,36`, and `C8` listing `5,5` asymmetrically. Both are fixed in the active JS engine. |
| **2. First HTML/SVG Map Viewer** | `turf/wq1.txt` (20 KB, 492 L) | 2026-01-01 13:58 | Pure vector SVG prototype converted from `map.xml`. Displayed all 36 named territories, 8 castles, hover/click inspector, and a "Spawn Random Orcs" test button. No board image overlay or Y-axis flip yet. | Still contained the `2,3` `12,36` vertex typo from `map.xml`. |
| **3. Board Backdrop & Calibration** | `turf/wq2.htm` (25.6 KB, 657 L) & `turf/wq3.htm` (25.6 KB, 657 L) | 2026-01-01 15:26 – 15:31 | Layered `wizardsquest.png` under the SVG polygons with Cartesian Y-flip (`70 - y`), pan/scale sliders, and opacity controls. | `wq2.htm` and `wq3.htm` differ on **exactly one line** (L322): `wq3.htm` fixed Sheep Meade (`2,3`) vertex `12,36` → `17,36`. |
| **4. Structures & Polish** | `turf/wq4.htm` (28.7 KB, 733 L) | 2026-01-01 17:58 | Added visual Bridge (`1,2`–`1,4`, `2,2`–`2,3`) and Great Tunnel (`3,2`–`5,6`) lines, independent X/Y scale sliders, `Reset Calibration`, and `DOMContentLoaded` initialization. | Peak of the map-viewer/inspector series; still no turn/combat rules. (Note: `wq5` was never saved.) |
| **5. First Playable Game Loop** | `turf/wq6.htm` (38.9 KB, 979 L) | 2026-01-01 18:25 | Introduced `GameState` class, 2–4 player setup modal, castle/territory claiming, initial reinforcements, Orc/Dragon/Wizard phases, adjacency checks, and simple d6 combat. | **Regressions vs `wq4`**: Stripped all 36 territory names, broke the `#selection-info` inspector (left static placeholder), dropped the `.castle` CSS rule (castles rendered black), and offered an `AI` dropdown option with zero AI code. |
| **6. Expanded Rules Prototype (Pre-Edit Winner)** | `turf/wq7.htm` (42.5 KB, 988 L) | 2026-01-06 07:58 | Added `SETUP_TREASURE` hiding phase, 3rd Edition die-range combat (Hero/Sorcerer/Terrain/Castle/Bridge modifiers), Orc frenzy attacks, treasure recovery on capture, and Petition card stub. | Pre-edit winner archived intact in `turf/wq7.htm`. Had multiple bugs fixed below. |

---

## Bugs & Dropped Features Fixed in Active Build (`index.html` + `wizardsquest-engine.js`)
1. **Restored Territory Names & Live Inspector (`wq4` regression)**: Restored all 36 territory names, region/terrain tags, water polygons, and live hover/click inspection in `#selection-info`.
2. **Fixed Missing `.castle` Styling**: Restored fortress styling and labels for `C1`–`C8`.
3. **Fixed Graph Asymmetry**: Removed the erroneous `C8 -> 5,5` edge (geographically separated by `4,6` and `5,6`), achieving 100% symmetric adjacency across all 44 nodes.
4. **Fixed `source.count <= 1` Regression (`wq7` bug)**: `wq7.htm` dropped `wq6`'s guard in `resolveMove()`, allowing a territory to drop to `0` or negative units after repeated clicks/captures. Enforced strictly and auto-deselects when reduced to 1.
5. **Fixed Empty Territory Combat**: Moving into an empty territory (e.g., cleared by the Dragon) now captures directly instead of fighting a phantom 0-unit defender with terrain bonuses.
6. **Implemented Real AI Players**: AI players now play all setup, reinforcement, Hero recruitment, and attack phases instead of stalling forever.
7. **Implemented Hero & Sorcerer Recruitment UI**: Wired working `Hero (+1)` and `Sorcerer (+2)` recruitment buttons and map badges (`H` / `S`) that `wq7.htm` had stubbed out.
8. **Added Win Condition & Game Over Modal**: Checking 3-treasure recovery victory and last-kingdom-standing victory (previously never checked despite tracking `treasuresFound`).
9. **Fixed Hidden Treasure Spoiler Leak**: Hidden treasures are no longer rendered as visible `💎` icons to all players by default (optional debug checkbox provided in Calibration).
10. **Decoupled Engine from DOM & Timers**: Extracted pure zero-DOM `WizardsQuestEngine` with deterministic seeded RNG, authentic Petition Deck from `cards.xml`, valid-target highlighting, and optional "Quick Start (Auto-Setup)".
