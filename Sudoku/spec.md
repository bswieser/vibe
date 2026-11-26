# Sudoku Master — Technical Specification (`spec.md`)

## 1. Overview
Browser-based 9×9 Sudoku puzzle with three difficulty levels, live conflict highlighting, optional pencil-mark candidate grids, move history with undo, cell reveal, unwinnable-state detection, and a Canvas fireworks celebration on completion.

## 2. Project Layout
```
Sudoku/
├── index.html                 # Tailwind UI shell, keyboard/numpad bindings, fireworks canvas
├── sudoku-engine.js           # Pure headless SudokuGame class, generator, solver & validator
├── tests/
│   ├── sudoku-engine.test.mjs # Headless Node.js unit test suite
│   └── browser-smoke.mjs      # Automated Chromium CDP end-to-end smoke test
├── spec.md                    # Technical specification
├── vers.md                    # Version archaeology
├── readme.md                  # User manual
└── turf/                      # Archived original single-file snapshot (gitignored)
```

## 3. Rules & Algorithms
- **Generation**: Starts from a valid canonical 9×9 Latin/Sudoku base grid and applies random invariant-preserving mutations (digit swaps, within-band row swaps, within-stack column swaps), then removes `20` (Easy), `40` (Medium), or `60` (Hard) cells.
- **Solver & Reveal**: Recursive backtracking solver (`solve(grid)`) attempts to solve from the player's current board first, falling back to `solutionGrid[r][c]` if the player already created an unsolvable branch.
- **Conflict & State Detection**:
  - `findConflicts(grid)` flags any cell whose value violates row, column, or 3×3 box uniqueness.
  - **Won**: 0 empty cells, 0 conflicts, and `isBoardValidFully(currentGrid)` is true.
  - **Unwinnable (`lost`)**: 1–8 empty cells remaining, no immediate conflicts, and at least one empty cell has 0 legal candidates.

## 4. Verification
```bash
node --test Sudoku/tests/sudoku-engine.test.mjs
node Sudoku/tests/browser-smoke.mjs
```
