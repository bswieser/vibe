# Thor's Patrol (bcqft — B.C.'s Quest for Tires) — TODO & Done-ness Review

- **Status**: `Playable — Needs Start/Pause & Minor Polish`
- **Type**: Game (Side-Scrolling Endless Runner)
- **Requirements / Design Spec Needed?**: **No** — Endless-runner scope is self-contained and clear *(only needs a spec if expanding into a multi-stage B.C.'s Quest for Tires remake with rivers, lava, dinosaurs, checkpoints, and an ending)*.

## Polish & Technical TODOs
- [ ] **No Start screen or Pause (`bcqft-engine.js`, `index.html`)**: Starts running immediately on page load (`running = true`); add a "Press Space / Click to Start" ready state and Pause (`P`).
- [ ] **Stuck duck input on window blur (`index.html`)**: Add a `window.blur` handler to reset `engine.setDucking(false)` and clear `.pressed` button classes.
- [ ] **Narrow viewport clipping (`index.html`)**: `#gameContainer` uses fixed `800×450` pixel coordinates (`GAME_WIDTH = 800`), clipping the right side on screens `< 800px` wide; add responsive CSS scaling / SVG `viewBox` fit.
- [ ] **Audio & offline cleanliness**: Add procedural Web Audio SFX (jump, duck, score milestone, crash) + mute toggle, and remove the external Google Font `<link>` (`Press Start 2P`) for strict offline consistency.

## What Already Works
- Complete `dt`-normalized endless runner (`bcqft-engine.js` + `index.html`): jump, duck, manual speed control (`1.5–7.0`), 4 obstacle types (`rock`, `cactus`, `pit`, `branch`) with dynamic spawn-gap safety, progressive speed scaling every 7 points, `localStorage` High Score, 4-frame pedaling + ducking SVGs, crash ragdoll animation, on-screen buttons, and Game Over / Restart (`R`/`Enter`).
