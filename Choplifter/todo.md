# Wireframe Choplifter Enhanced (+ 3D Apache Modeler) — TODO & Done-ness Review

- **Status**: `Playable — Needs High-Refresh-Rate Fix & Polish`
- **Type**: Game (2D Vector Rescue Arcade with 3D Projected Apache) + Companion Tool (`modeler.html`)
- **Requirements / Design Spec Needed?**: **No** — Game design, combat, tank waves, Helipad rescue loop, and companion 3D Modeler are all clearly specified and implemented.

## Technical & Polish TODOs
- [ ] **Frame-rate dependent game loop (`index.html` & `modeler.html`)**: `gameLoop()` calls `game.step(keys)` once per `requestAnimationFrame` with no `deltaTime` accumulator—on 120Hz/144Hz monitors the entire game runs 2×–2.4× too fast. Add a fixed 60Hz timestep accumulator.
- [ ] **No Pause, Start screen, High Score, or Audio**: Starts immediately on load; add Pause (`P`), Title/Start overlay, `localStorage` Best Rescued / Highest Level, and procedural retro Web Audio SFX (rotor hum, cannon fire, bomb drop, explosions, hostage boarding chime).
- [ ] **Unexposed mission stats**: `game.score.tanksDestroyed` and `game.score.choppersDestroyed` are tracked in `choplifter-engine.js` but not shown on the HUD or Game Over summary; also track & show Hostages Lost (KIA).
- [ ] **Input & mobile responsiveness**: Add `window.blur` listener to release held `keys`, switch on-screen buttons from `mousedown`/`mouseup` to Pointer Events (`pointerdown`/`pointerup`/`pointercancel`) for touch screens, and scale the `800px` canvas cleanly on narrow viewports.
- [ ] **Modeler polish (`modeler.html`)**: Add **Delete Frame**, **Reorder**, and **Clear Film Strip** buttons.

## What Already Works
- Complete multi-level rescue arcade loop (`choplifter-engine.js` + `apache-model.js` + `index.html`): fixed 3D wireframe Apache (proper tail taper, connected skids, horizontal 3D main rotor, smooth yaw transitions), dedicated `HELIPAD [H]` + `SAFE ZONE`, destructible bunkers (`75 HP`), level-scaled tank waves with standoff AI & hull collision, Level 2+ enemy gunship, swept-segment bullets, bomb splash, auto-land/auto-takeoff, visible explosions + player death sequence, radar minimap, and companion `modeler.html` SVG/film-strip studio.
