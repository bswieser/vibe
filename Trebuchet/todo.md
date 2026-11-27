# Trebuchet Lab — TODO & Done-ness Review

- **Status**: `Playable — Needs Bug Fixes & Blueprint Sync`
- **Type**: Tool (Verlet Physics Simulator + Throwing-Arm Blueprint)
- **Requirements / Design Spec Needed?**: **YES — Lightweight Engineering Spec Needed**
  > Clarify three tool-scope decisions:
  > 1. **Dynamic Blueprint Sync**: Should `blueprint.html` dynamically compute and render drill marks & lumber specs from the simulator's current `L1`/`L2`/`M1` parameters (reconciling the current `2×4` + `1.25"` pipe vs. `Blueprint.txt`'s `2×6` + `1"` pipe)?
  > 2. **Auto-Scale Physical Constraints**: Define valid ground-clearance & ratio rules (`L1 < h`, arm tip above ground at `INITIAL_THETA`).
  > 3. **Physics Fidelity**: Keep rigid counterweight + vacuum flight **vs.** upgrade to hinged hanging counterweight and aerodynamic drag.

## Critical Bugs & Gaps
- [ ] **`autoScaleParams()` buries the throwing arm 9+ feet underground (`trebuchet-engine.js`)**: Computes `L1 = h * 0.8`, `L2 = L1 * 3.8`, `L3 = L2 * 0.8`. At default `h = 5.0 ft`, `L2 = 15.0 ft` puts `armYInit = 5 + 15 * sin(-PI/2.5) = -9.27 ft` below ground!
- [ ] **Infinite `requestAnimationFrame` loop on failed release (`index.html`)**: `gameLoop()` only stops when `simState.released && pouch.y <= 0 && pouch.vx === 0`. Configurations that fail to release loop forever until manually stopped.
- [ ] **Prediction truncated at 4.0 seconds (`trebuchet-engine.js`)**: `runPrediction(p, maxSteps = 2400)` stops at `4.0s`; long-range throws stay airborne past 4s, causing Live Prediction range to under-report compared to Actual Distance.
- [ ] **`blueprint.html` is hardcoded and contradicts `Blueprint.txt`**: `blueprint.html` hardcodes a static 54" `2×4` fir arm with `1.25"` OD pipe and fixed drill marks, ignoring simulator sliders and contradicting `generateBlueprintText()` (`2×6` lumber, `1"` steel pipe).

## Polish & Tech Debt
- [ ] Move `canvas.width`/`canvas.height` sizing out of `drawCanvas()` (currently reallocates the backing canvas every animation frame) into a resize handler, and expand/un-cap the 200-sample flight trail.
- [ ] Inline CSS in `index.html` and `blueprint.html` to remove the external Tailwind CDN dependency for full offline reliability.

## What Already Works
- Headless fixed-timestep Verlet sling physics (`DT = 1/600s`), live auto-zoom Canvas simulation, real-time range/efficiency prediction HUD, `localStorage` Saved Designs (Save/Load/Delete), `FIRE`/`STOP`/`Reset`, downloadable `Blueprint.txt`, and illustrated SVG drill map.
