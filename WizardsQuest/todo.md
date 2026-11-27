# Wizard's Quest (3rd Ed.) — TODO & Done-ness Review

- **Status**: `Playable — Needs Rules Fidelity & Polish`
- **Type**: Game (Fantasy Conquest Board Game)
- **Requirements / Design Spec Needed?**: **YES — Formal Rules-Fidelity Design Spec Needed**
  > Currently a playable "lite" adaptation that diverges materially from the Avalon Hill 3rd Edition rulebook. A spec is needed to lock target fidelity:
  > 1. **Petition Cards**: Implement authentic special powers (Wizard/Dragon movement control, combat blessings, sea crossings from `cards.xml`) **vs.** keep current numeric reinforcement cards.
  > 2. **Heroes & Sorcerers**: Make them movable unit tokens with distinct combat/spell rules **vs.** keep current immobile territory booleans.
  > 3. **Turn Sub-Phases**: Separate Reinforce → Attack → Regroup with per-unit movement limits **vs.** keep current unlimited single-turn chained moves/attacks.
  > 4. **Sea & Treasure Escort**: Add Sea of Marnon crossings and require escorting discovered treasures back to a Castle **vs.** keep instant capture recovery.
  > 5. **Extinction Rule**: Define outcome when Orcs/Dragon wipe out all players (`alive.length === 0`).

## Critical Bugs & Rules Gaps
- [ ] **Total-extinction infinite loop (`wizardsquest-engine.js`)**: `checkWinCondition()` only checks `alive.length === 1`. If Orcs/Dragon eliminate all players (`alive.length === 0`), the game never ends and `advanceToNextLivingPlayer()` loops forever.
- [ ] **Petition Cards are numeric-only**: Only 10 cards exist and they only alter reinforcements (`-2` to `+4`); flavor text referencing *"rally fervor"*, *"battle blessing"*, and *"coastal supplies"* has zero mechanical effect.
- [ ] **Immobile Heroes & Sorcerers**: Moving armies or capturing territories never brings `hero`/`sorcerer` along—they remain stuck on their recruitment territory.
- [ ] **Unlimited single-turn chaining**: No Attack vs. Movement phase separation or per-unit move cap; players can shuttle armies across the whole continent 1 click at a time and attack infinitely in one turn.
- [ ] **AI frontline & Sorcerer blind spots**: `runAIStep()` skips friendly transfers (`dst.owner === actor.id`), stranding interior armies away from the front, never recruits Sorcerers, and doesn't target unsearched territories for its hidden treasures.

## Polish & Quality-of-Life
- [ ] Add a hotseat privacy handoff prompt between human players during `SETUP_TREASURE` so hidden placements aren't revealed on shared screens.
- [ ] Add batch unit transfer (Shift-click or slider) instead of 1-unit-per-click transfers.
- [ ] Add `localStorage` Save/Load, optional Undo for accidental clicks, and Web Audio combat/phase SFX.

## What Already Works
- Complete offline-safe digital board-game loop: 2–4 Human/AI players, Classic 5-step setup + Quick Start, `ORC → DRAGON → WIZARD → PLAYER` phases, 100% symmetric 44-node Marnon map (36 territories, 8 castles, bridges, tunnel) with board calibration controls, 3rd Ed. die-range combat modifiers, treasure recovery win, and replay.
