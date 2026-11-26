# Badminton Match Scheduler — Version Archaeology (`vers.md`)

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **Original single-file** | `turf/match-original.htm` (originally `match.htm` in repo root) | 2026-11-26 | Standalone Badminton Match Scheduler with Tailwind, Phosphor icons, Circle Method scheduler, custom modal, and `localStorage`. |
| **Current modular build** | `index.html` + `match-engine.js` | Current | Moved out of repo root into `Match/`; extracted pure headless `TournamentState` & scheduler into `match-engine.js`; upgraded team shuffle from biased `.sort(() => 0.5 - Math.random())` to Fisher-Yates; fixed custom modal flex display toggle and deprecated `keypress` → `keydown`; displayed Round number on match cards; added unit & CDP smoke tests. |

No features were dropped from `turf/match-original.htm`.
