# The Obsidian Labyrinth — Version Archaeology (`vers.md`)

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **v0.1 Original Prototype** | `turf/obsidian.htm` | 2025-05-18 23:42 | Single-file retro RPG prototype with 1–4 member party creation (Human/Elf/Dwarf/Halfling; Warrior/Rogue/Mage/Cleric), 3d6 stat rolls, Oakhaven Village screen, and placeholder HTML shells for Dungeon and Combat screens. |
| **Empty artifact folder** | `turf/New folder/` | 2025-05-18 23:41 | Empty directory left in project root; archived into `turf/`. |
| **v1.0 Canonical Modular Build** | `index.html` + `obsidian-engine.js` | Current | Extracted pure zero-DOM RPG engine into `obsidian-engine.js`; fixed all character creation bugs; implemented working dungeon navigation, mini-map, tavern resting/rumors, turn-based combat, and `localStorage` persistence; removed Tailwind CDN dependency with self-contained retro CSS. |

## Drift & Bug Fixes from `turf/obsidian.htm`
1. **Fixed Hidden Human Bonus Selectors Bug**: In `obsidian.htm`, `HUMAN` was the default first `<option>` in the race dropdown, but `#human-bonus-<i>` started with `.hidden` and both bonus dropdowns defaulted to `STR`. Confirming a default Human immediately threw `"Human bonus stats must be different!"` while keeping the selectors invisible. Now `#human-bonus-<i>` renders visible whenever `HUMAN` is selected and defaults to two distinct stats (`STR`, `CON`).
2. **Eliminated Fragile DOM-Scraping for Ability Scores**: `obsidian.htm` scraped rolled scores back out of DOM text nodes inside `confirmCharacter()`, which already had racial bonuses baked in and broke if the player changed Race or Class after rolling. `obsidian-engine.js` stores raw rolled scores separately and recomputes final racial bonuses, HP, MP, and AC cleanly via `applyRacialBonuses()` and `calculateDerivedStats()`.
3. **Completed Dead Dungeon & Combat Stubs**: In `obsidian.htm`, the dungeon buttons (`Move Forward`, `Turn Left`, `Turn Right`, `Move Backward`), `[W][A][S][D]` controls, and all `#combat-screen` controls had no IDs or event listeners. Implemented a 9×9 Obsidian Labyrinth map with first-person ASCII corridor view, fog-of-war mini-map, treasure chests, healing spring, encounters, The Obsidian Warden boss, and full turn-based combat (Attack, Spell/Ability, Potion, Defend, Flee, XP & leveling).
4. **Added Oakhaven Tavern Rest & Persistence**: Added `Rest & Heal`, rotating tavern rumors, `Change Size` reset during party creation, and `localStorage` persistence (`obsidian-labyrinth-v1`).
5. **Fixed Rapid Message Timeout Race**: `showMessage()` now cancels any previous timer before scheduling auto-hide.
6. **Removed Tailwind CDN Dependency**: Replaced CDN utility classes with self-contained retro RPG CSS so the game renders cleanly offline with zero console errors.
