# Sudoku — TODO & Done-ness Review

- **Status**: `Playable — Needs Unique-Solution Generator & Offline CSS`
- **Type**: Game (Classic 9×9 Logic Puzzle)
- **Requirements / Design Spec Needed?**: **No** — Standard Sudoku rules and scope are completely clear.

## Core Puzzle & Tech Fixes
- [ ] **No unique-solution verification (`sudoku-engine.js`)**: `generatePuzzle()` removes 20 / 40 / 60 random cells without counting solutions. On Hard (21 clues), random removal frequently produces multi-solution puzzles where valid deductions conflict with `solutionGrid`. Add a 2-solution backtracking counter before accepting a cell removal.
- [ ] **Shallow board randomization (`sudoku-engine.js`)**: `mutateGrid()` performs only 15 random swaps of digits, within-band rows, or within-stack columns—never swapping bands/stacks or transposing (or replace with randomized backtracking generation).
- [ ] **Narrow unwinnable detection (`sudoku-engine.js`)**: `'lost'` only triggers when `emptyCount <= 8 && !hasErrors && zeroPossibilityCells > 0`, missing dead ends earlier in the puzzle. Flag any zero-candidate empty cell with a non-blocking warning so players can Undo.
- [ ] **External CDN dependency (`index.html`)**: Replace external Tailwind CSS & Google Fonts `<link>`/`<script>` with self-contained inline CSS for offline playability.

## Quality-of-Life Enhancements
- [ ] Add manual pencil-mark note entry mode (alongside global auto-candidates), a solve timer, and `localStorage` save/resume + best times per difficulty.

## What Already Works
- Clean zero-DOM `SudokuGame` engine with Easy/Medium/Hard modes, mouse/arrow-key/numpad input, live row/column/box conflict highlighting, auto-candidate pencil marks, unlimited Undo, solver-backed Reveal, and Canvas victory fireworks.
