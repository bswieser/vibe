# Snake Chase (Multi-Snake Showdown) — TODO & Done-ness Review

- **Status**: `Playable — Needs Start/Pause & Smarter AI`
- **Type**: Game (Competitive 4-Snake Arcade Arena)
- **Requirements / Design Spec Needed?**: **No** — Classic multi-snake showdown scope is clear and complete in `spec.md`.

## Gameplay & UX Gaps
- [ ] **Instant-start auto-crash & no Pause (`index.html`)**: `startGameLoop()` runs immediately on page load, crashing the player into a wall within ~3 seconds if they aren't poised on the keyboard; add a "Press Any Direction / Start" ready state and Pause (`P`).
- [ ] **Shallow 1-step AI self-eliminates frequently (`snakechase-engine.js`)**: `isDirectionSafeForAi()` checks only 1 cell ahead against current positions—no flood-fill/dead-end lookahead and no avoidance of other snakes' simultaneous next-head cells, causing early AI-vs-AI crashes and easy player wins.
- [ ] **Missing arcade polish**: Add procedural Web Audio SFX (eat fruit, tail-bite elimination, victory, crash), `localStorage` High Score / Win Streak persistence, optional speed/AI-count selector, and touch controls.

## What Already Works
- Clean headless `SnakeChaseEngine` (`snakechase-engine.js`) with seeded PRNG, 1-turn human input buffering, safe interior AI spawns, simultaneous collision resolution (wall, self, head-on, body, strictly-longer head-on-tail elimination), dead-snake food scraps, clean Win/Loss modals, and leak-free restart (`Enter`/`Space`/button).
