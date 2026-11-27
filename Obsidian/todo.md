# The Obsidian Labyrinth — TODO & Done-ness Review

- **Status**: `Work-in-Progress / Incomplete`
- **Type**: Game (Party-Based Retro Dungeon Crawler RPG)
- **Requirements / Design Spec Needed?**: **YES — Formal RPG Design Spec Required**
  > `spec.md` only documents the current 1-floor vertical slice. A formal RPG design spec is needed to define:
  > 1. **Dungeon Scope & Progression**: Multi-floor or procedural labyrinth generation, locked doors/keys, traps, puzzles, bestiary depth, and level-up scaling beyond Level 1.
  > 2. **Town Economy & Inventory**: Oakhaven Shop inventory (potions, weapons, armor, revives), inn pricing, equipment slots, and how gear modifies AC/damage.
  > 3. **Tactical Combat Depth**: Enemy/ally target selection, selectable spellbooks/class abilities, status effects, and out-of-combat healing/revive rules.
  > 4. **Endgame & Victory**: Dedicated Victory/Epilogue screen upon defeating The Obsidian Warden, plus replay/New Game+ or dungeon reset.

## Critical Gaps & Incomplete Mechanics
- [ ] **Dead gold economy**: Party starts with 25 gold and loots gold from chests and monsters (`obsidian-engine.js`), yet **there is no shop, merchant, or inn cost** anywhere (Tavern rest is free)—gold cannot be spent.
- [ ] **Dead inventory, equipment, racial traits, and spell lists**: Starting gear (`Short Sword`, `Thieves' Tools`, `Spellbook`, `Holy Symbol`), racial specials (`Darkvision`, `Lucky`, `Stonecunning`), and extra spells (`Light`, `Ray of Frost`, `Guidance`) have zero mechanical effect; no inventory/equipment UI exists; every class uses the same hardcoded `1d6 + primaryMod` attack roll.
- [ ] **No combat targeting or out-of-combat healing/revive**: `performCombatAction()` always auto-targets the first living enemy; Cleric auto-decides Heal vs. Sacred Flame with no player choice; potions/spells cannot be used while exploring; healing fountain (`F`) cannot revive fallen (`hp <= 0`) party members.
- [ ] **Thin content & abrupt ending**: Only 1 hardcoded `9×9` floor (3 normal fights, 3 chests, 1 fountain, 1 boss), 4 enemy templates, and Level-1 abilities only. Defeating The Obsidian Warden merely changes a village text banner and leaves the party in an empty map with no Victory screen.
- [ ] **Destructive `New Party` button**: Wipes `localStorage` progress immediately in `index.html` with no confirmation prompt.

## Polish & Tech Debt
- [ ] Add confirmation dialog on `New Party` and add a proper Victory/Epilogue modal with dungeon reset / replay.
- [ ] Add subtle Web Audio retro RPG SFX (step, chest open, hit, spell cast, level-up, boss victory).

## What Already Works
- Clean offline-safe UI and zero-DOM `ObsidianGame` engine with 1–4 adventurer party builder (4 races, 4 classes, 3d6 rolls, Human +1/+1 stat picker), Oakhaven Village hub, first-person ASCII corridor view, fog-of-war mini-map, turn-based combat, and `localStorage` autosave.
