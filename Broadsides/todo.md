# Broadsides — TODO & Done-ness Review

- **Status**: `Playable — Needs Polish & Tactical Depth`
- **Type**: Game (Age of Sail Naval Combat)
- **Requirements / Design Spec Needed?**: **YES — Lightweight Scope Spec Needed**
  > Clarify target scope:
  > 1. **Polished 1v1 Arcade Duel**: Start/Pause, independent port & starboard broadsides, toroidal-aware AI/projectiles, dismasted stalemate handling, session win/loss tally, difficulty levels, and audio.
  > 2. **Expanded *Broadsides* Adaptation**: Islands/shoals obstacles, round/chain/grape shot ammo selection, boarding actions, and multiple ship classes or multi-battle campaign.

## Critical Bugs & Gameplay Gaps
- [ ] **Unfair immediate ambush on load**: Player spawns at `currentSailSetting = 0` (`broadsides-engine.js`) while the AI starts at `2/5` and maneuvers to attack immediately on page load; no Start screen or Pause (`P`) toggle exists.
- [ ] **Cannot fire Port & Starboard independently**: `Ship.fire()` always fires both broadsides simultaneously on one shared reload timer, removing a core naval tactical choice.
- [ ] **Toroidal world wrap inconsistency**: Ships wrap cleanly across screen edges, **but** `updateAI()` computes raw non-wrapping `dx = player.x - ai.x` and `Projectile.update()` does not wrap shots across edges.
- [ ] **Dismasted (`sailHealth === 0`) stalemate risk**: If ships lose all sails while out of cannon range, the battle can soft-lock indefinitely with no repair, drift-rescue, or surrender/draw resolution.

## Polish & Quality-of-Life
- [ ] Add `localStorage` session Wins/Losses/Draws scoreboard, AI difficulty selector, and on-screen touch controls.
- [ ] Add procedural Web Audio SFX (staggered broadside booms, water splashes, timber impacts, sail rips, victory/defeat).

## What Already Works
- Clean, offline-safe, `dt`-scaled 1v1 sailing combat engine (`broadsides-engine.js`) with shifting wind compass, points-of-sail speed curves, 0–5 sail settings, speed-scaled rudder turning, staggered 3-cannon broadsides, hull/sail damage visuals, ramming knockback, broadside-seeking AI, and Game Over + Restart (`R`).
