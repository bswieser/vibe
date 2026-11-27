# Vector Sabotage — TODO & Done-ness Review

- **Status**: `Playable — Needs Bug Fixes & Polish`
- **Type**: Game (Classic Turret-Defense Arcade Shooter + Asset Debugger)
- **Requirements / Design Spec Needed?**: **No** — Classic *Sabotage* arcade scope is clear and completely specified in `spec.md`.

## Bugs & Minor Cleanup
- [ ] **Wave completion bonus off-by-one (`sabotage-engine.js`)**: `step()` increments `this.wave++` *before* awarding `this.wave * 10`, paying `+20` for clearing Wave 1 instead of `+10`.
- [ ] **Remove dead `landedCounts` decrement branch (`sabotage-engine.js` L888–889)**: Since landed troopers are intentionally below the turret's firing arc and cannot be shot, clean up the unreachable decrement lines (and optionally guard collision checks to airborne states only).

## Polish & Quality-of-Life
- [ ] Add procedural Web Audio retro SFX (cannon fire, chopper explosion, canopy pop, ground splat, jet bomb whistle, mushroom cloud) + mute toggle.
- [ ] Tuck developer controls (`'J' = Spawn Jet`, `'D' = Debug`, `Simple Draw (Rectangles)` checkbox) behind a collapsible dev toggle instead of displaying them permanently in the player HUD.
- [ ] Add a Start/Ready screen, `localStorage` High Score persistence, and `Enter`/`Space` keyboard shortcut on the Game Over modal.

## What Already Works
- Deterministic zero-DOM simulation (`sabotage-engine.js`) with frame-based `spawnQueue`, responsive keyboard + click-to-aim turret, Pause (`P`/`` ` ``), helicopters, drifting/fast-falling paratroopers, Wave 5+ jet bombers, dramatic 180-frame turret-shatter + mushroom-cloud Game Over sequence, and `'D'` Asset Debugger.
