# Space Eggs (Egg Cresta) — TODO & Done-ness Review

- **Status**: `Playable — Needs High-Refresh-Rate Fix & Polish`
- **Type**: Game (Apple II *Space Eggs*-Inspired Retro Arcade Shooter)
- **Requirements / Design Spec Needed?**: **No** — Scope is clear and faithful to `spec.md`. *(Only needed if expanding to include original Apple II enemy tiers like lips/wolves/fuzzballs and multi-stage ship-splitting.)*

## Technical & Polish TODOs
- [ ] **Frame-rate dependent movement (`spaceeggs-engine.js`, `index.html`)**: `stepGame()` moves the player, bullets, egg block, diving spiders, and droppings by fixed per-frame pixel deltas inside `requestAnimationFrame` without `dt` normalization—runs 2×–2.4× too fast on 120Hz/144Hz monitors. Add a 60Hz fixed-timestep accumulator or `dt * 60` scaling.
- [ ] **Stuck keys on tab switch (`index.html`)**: Add a `window.blur` handler to reset `keysPressed`.
- [ ] **External Google Font `<link>` (`index.html`)**: Remove or localize for 100% offline parity.

## Quality-of-Life Enhancements
- [ ] Add a Title/Start overlay (currently starts immediately on page load) and `localStorage` High Score display.
- [ ] Optionally introduce subtle per-wave pattern/formation variety beyond horizontal speed scaling (which caps at `2.0`).

## What Already Works
- Complete arcade loop (`spaceeggs-engine.js` + `index.html`): marching/bobbing 10-egg formation, golden droppings, 4-state dive-bombing spiders, wave-clear overlay (`+50` bonus), post-death hazard clearing + 1500ms respawn invulnerability blink, built-in Web Audio `RetroAudio` synth with mute toggle + ambient heartbeat, Pause (`P`), touch controls, and Game Over / Restart (`Enter`).
