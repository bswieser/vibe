# JSnakes — TODO & Done-ness Review

- **Status**: `Playable — Needs Mid-Game Switch Fix & Polish`
- **Type**: Game (Dual-Mode Arcade: Classic Snakes & Light Cycles)
- **Requirements / Design Spec Needed?**: **No** — Scope as a faithful HTML5 port of the 1998 JSnakes / JCycleClient arcade game is clear and well-defined.

## Bugs & Edge Cases
- [ ] **Mid-game theme mutation bug (`index.html`)**: Changing `#gameTheme` during an active match directly overwrites `engine.theme` without restarting or reloading sprites—switching `cycles` → `snakes` mid-run leaves `engine.currentFood === null` (no fruit ever spawns) and mismatches sprite keys. Disable mode/theme dropdowns while `engine.gameRunning` is true (or prompt/trigger clean restart).
- [ ] **0-AI mode edge cases (`jsnakes-engine.js`)**: In Snakes with `0 AI`, filling the board silently sets `Food` to `(-1, -1)` instead of awarding victory; in Cycles with `0 AI`, HUD shows `Score: N/A` with no survival timer/length metric.
- [ ] **Cycles victory cuts off final disintegration (`jsnakes-engine.js`)**: Eliminating the last AI immediately triggers `gameOver = true` and pops the modal on the same tick before its trail finishes disintegrating.

## Polish & Quality-of-Life
- [ ] Add Pause/Resume (`Space`/`P`) and `localStorage` High Score persistence per mode/speed.
- [ ] Add optional Web Audio retro SFX toggle (eat fruit, crash/disintegrate, victory).

## What Already Works
- Complete dual-mode zero-DOM engine (`jsnakes-engine.js`) + Canvas renderer loading 260 authentic 1998 `.gif` sprites (with geometry fallbacks), 4 scored fruits, corpse obstacles, bouncing `Happy` hazard, Light Cycles tail disintegration, 0–7 AI opponents, 4 speed presets, and clean Victory / Game Over modal flow.
