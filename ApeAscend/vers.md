# Ape Ascend — Version Archaeology (`vers.md`)

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **Prototype v0** | `turf/ape ascend.htm` | 2026 | Original single-file prototype ("Ape Ascend"). Zig-zag girders, 4 ladders, emoji sprites, rolling barrels with random 40% ladder-drop chance, single-life instant death, and static Stage 1 loop. No scoring, no high score, no lives/invulnerability, no progressive stages, no pause, no audio, and climbing downward from the top of a ladder could snap back onto the girder. |
| **Current modular build** | `index.html` + `ape-engine.js` | Current | Extracted pure zero-DOM headless ES module (`ape-engine.js`) with deterministic injectable RNG, fixed smooth ladder top/bottom climbing, jump-over barrel scoring (`+100`), stage clear bonus (`+500`), `localStorage` High Score, 3 lives with invulnerable respawn, progressive stages with faster barrel cadence & speed, Pause (`P`), Web Audio retro SFX with `M` mute toggle, custom crisp retro arcade canvas sprites & cabinet UI, touch controls, headless unit tests, and CDP browser smoke test. |
