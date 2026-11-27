# Space Paranoids — TODO & Done-ness Review

- **Status**: `Playable — Needs Enemy Movement & Arcade Polish`
- **Type**: Game (TRON-Inspired 3D Wireframe Vector Tank Battle)
- **Requirements / Design Spec Needed?**: **No** for its current single-arena `spec.md` scope *(optional light spec if expanding into a multi-level arcade game with Recognizer pathfinding, progressive mazes, and scoring)*.

## Gameplay & Polish Gaps
- [ ] **Recognizers are completely stationary turrets (`spaceparanoids-engine.js`)**: Enemies only rotate `enemy.yaw` in place and fire when LOS is clear—they never patrol, advance, or flank through the maze. Adding grid-patrol/pursuit AI would make battles dramatically more dynamic.
- [ ] **No visual enemy damage feedback**: Recognizers take 3 hits to destroy, yet render identically at 3, 2, and 1 HP (add wireframe color shift or flicker as HP drops).
- [ ] **Single static maze with no Pause, Start screen, or Score**: Only one hardcoded `15×9` maze with 6 enemies; add Pause (`P`), Start overlay, and optional wave/maze progression + score/time tracker.
- [ ] **Input & offline cleanup (`index.html`)**: Clear `keys` on `window.blur` to prevent stuck movement, and remove the external Google Font `<link>`.

## What Already Works
- Impressive zero-WebGL Canvas 2D 3D wireframe renderer with near-plane frustum clipping, distance fog, 3D Recognizers/pucks/plasma rings/sparks, live 2D minimap, and built-in Web Audio synth.
- Solid `dt`-scaled 3D physics (`spaceparanoids-engine.js`) with smooth X/Z wall sliding, `Q/E` turret elevation + aiming reticle, projectile gravity, exact 3D Ray–AABB solid-wall LOS, and clean Win / Game Over / Restart (`Enter`).
