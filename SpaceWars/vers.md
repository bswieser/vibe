# Space Wars — Version Archaeology (`vers.md`)

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **Prototype v0** | `turf/spacewar.htm` | 2026 | Original single-file prototype ("Space Wars: AI Duel"). 1v1 ship duel with screen wrapping, basic inertia/thrust/rotation, bullet firing, and single-tier steering + bullet-evading AI. Endless score counter with no match win condition, no gravity star, no hyperspace, no difficulty tiers, no particles, no audio, and mutated bullet arrays inside `forEach`. |
| **Current modular build** | `index.html` + `spacewars-engine.js` | Current | Extracted pure zero-DOM headless ES module (`spacewars-engine.js`) with deterministic injectable RNG, toroidal shortest-vector AI targeting, optional 1962-authentic Central Gravity Star (inverse-square gravity well + star hazard + AI avoidance), Hyperspace Jump (`Shift`/`H`) with cooldown gauge, 3 AI difficulties (`Cadet` / `Commander` / `Ace`), Best-of-7 match rules + Restart, particle bursts, Pause (`P`), Web Audio retro SFX with `M` mute toggle, glowing vector CRT arcade UI with starfield, headless unit tests, and CDP browser smoke test. |
