# Sudoku Master — Version Archaeology (`vers.md`)

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **Original single-file** | `turf/sudoku-original.html` (originally `sudoku.html` in repo root) | 2026-09-27 | Complete single-file Tailwind + inline JS Sudoku with Easy/Medium/Hard, pencil marks, undo, reveal, conflict check, unwinnable detection, and fireworks. |
| **Current modular build** | `index.html` + `sudoku-engine.js` | Current | Moved out of repo root into `Sudoku/`; extracted pure headless `SudokuGame` engine with seeded RNG support; fixed `aria-checked` state sync on the pencil-marks switch and `currentTarget` handling on numpad clicks; added headless unit tests and Chromium CDP smoke test. |

No features were dropped from `turf/sudoku-original.html`.
