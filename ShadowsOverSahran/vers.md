# Shadows over Sahran — Version Archaeology (`vers.md`)

This document records the origin of `ShadowsOverSahran` from the archived prototype in `turf/patty-original.htm` (copied verbatim from `myna/turf/patty.htm`) and details every bug, soft-lock, and stub resolved in the standalone build (`index.html` + `sahran-engine.js`).

---

## Lineage

| Stage | File | Size | Summary |
| :--- | :--- | :---: | :--- |
| **1. Original Tactical Demo** | `turf/patty-original.htm` (from `myna/turf/patty.htm`) | 22.9 KB (601 L) | Single-file prototype featuring a 12×12 isometric canvas, Kaelen & Mira vs 2 Cultist Grunts + Blake (Traitor), AP movement, Acid Dagger cover splash, Passive Reveal clue tiles, and a Deduction Board UI shell using Tailwind CDN + Google Fonts. |
| **2. Standalone Engine & UI** | `sahran-engine.js` + `index.html` | Current | Extracted pure zero-DOM `SahranEngine` with seeded Mulberry32 RNG, fully self-contained offline CSS, working Bulwark & Arcane Shift abilities, working Deduction Board with tactical bonuses, BFS pathfinding & enemy AI, destructible cover/acid pool hazards, and full win/loss/restart lifecycle. |

---

## Bugs, Soft-Locks, & Stubs Resolved from `patty-original.htm`

1. **Enemy Turn Soft-Lock when 0 Enemies Alive**:
   - In `patty-original.htm` (`processEnemyTurn`, L482–531), `enemies.forEach(...)` only returned to `PLAYER` turn inside the callback of `index === enemies.length - 1`. If all enemies were already dead, the turn never returned to the player.
   - **Fix**: `endPlayerTurn()` and `stepEnemyAction()` explicitly check victory/empty queue and transition cleanly without ever hanging.
2. **Player Units Could Never Die (Negative HP Bug)**:
   - `patty-original.htm` L501 subtracted `target.hp -= 15` without clamping to `0` or setting `target.isDead = true`, and never checked for Victory or Defeat.
   - **Fix**: Unified `_applyDamage()` clamps HP to `0`, sets `isDead = true`, auto-selects the next living champion, and triggers `VICTORY` / `DEFEAT` states with a Game Over summary modal and `Play Again` button.
3. **Broken Champion Abilities (`Bulwark` & `Arcane Shift`)**:
   - `Bulwark` had `range: 0, dmg: 0`, so `useAbility` searched for an enemy at distance 0 and always logged *"No enemy in range for Bulwark."*
   - `Arcane Shift` had `range: 4, dmg: 0`, so `useAbility` dealt `0–9` damage to an enemy instead of teleporting Mira.
   - **Fix**: Implemented typed ability kinds (`attack`, `buff`, `teleport`): `Bulwark` activates a 50% damage reduction + 20 HP shield until next turn; `Arcane Shift` teleports Mira to any walkable tile within 4 tiles.
4. **Deduction Board Stub (`alert(...)`)**:
   - Clicking a clue in `patty-original.htm` L586 showed `alert("Logic linking logic would go here in the full game.")`, and `#linking-zone` / `#solve-btn` had no handlers.
   - **Fix**: Implemented full clue linking across all 3 pairs (`The Alchemical Sabotage`, `Inside Betrayal`, `The Dockside Ambush`), each unlocking narrative text and a real tactical bonus (`Acid Ward`, `Traitor's Tell`, `Tactical Surge`).
5. **Random Map Generation Soft-Locks (Cover on Spawns & Missing Clues)**:
   - Random cover (`Math.random() > 0.85`) could spawn directly on Kaelen, Mira, or enemies; random clue rolls (`> 0.95`) frequently failed to spawn all 3 unique clues.
   - **Fix**: Reserved spawn neighborhoods from cover and guaranteed deterministic placement of all 3 unique clues on open tiles via seeded RNG.
6. **Enemy Pathing Through Obstacles & Unit Stacking**:
   - Original enemy AI moved 1 tile straight toward the first player unit regardless of cover or unit occupancy, allowing enemies to walk through crates and stack on top of other units.
   - **Fix**: Implemented BFS pathfinding toward the nearest living player, respecting cover and unit occupancy, advancing up to 3 tiles per turn while reserving AP for `Acid Dagger`.
7. **Destroyed Cover Continuously Sizzling**:
   - `patty-original.htm` L510 splashed `cover.hp -= 10` even when `cover.hp <= 0`.
   - **Fix**: Acid splash only hits intact cover (`cover.hp > 0`), and when cover dissolves to `0 HP` it leaves a walkable **Acid Pool** hazard (`-8 HP` on entry). Also implemented player attack targeting of cover (previously an unimplemented `// Check if we hit cover instead` comment).
8. **Missing `End Turn` When No Unit Selected & Double-Trigger Guard**:
   - `End Turn` previously disappeared whenever `selectedUnitId` was `null`, and had no guard against firing overlapping enemy turns.
   - **Fix**: `End Turn` is always rendered and cleanly disabled during Enemy Turn / Game Over; `Restart` is always available in the header.
9. **Offline Compatibility & Canvas Hit-Testing**:
   - Removed external Tailwind CDN `<script>` and Google Fonts `@import` so the game renders cleanly offline with zero console/network errors, and fixed `screenToIso` to account for `canvas.getBoundingClientRect()` and centered board framing.
