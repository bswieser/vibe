import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    BASE_GRID,
    DIFFICULTY_REMOVALS,
    SudokuGame,
    copyGrid,
    countSolutions,
    createSeededRng,
    findConflicts,
    generateFullBoard,
    generatePuzzle,
    getCandidates,
    getDeadEndCells,
    isBoardValidFully,
    mutateGrid,
    solve
} from '../sudoku-engine.js';

describe('Sudoku Engine', () => {
    it('mutates base grid while preserving a completely valid Sudoku solution', () => {
        const rng = createSeededRng(42);
        const mutated = mutateGrid(BASE_GRID, rng, 30);
        assert.equal(isBoardValidFully(mutated), true);
    });

    it('generates puzzles with exact blank counts for easy, medium, and hard', () => {
        for (const [diff, expectedBlanks] of Object.entries(DIFFICULTY_REMOVALS)) {
            const rng = createSeededRng(100);
            const { solutionGrid, puzzleGrid } = generatePuzzle(diff, rng);
            assert.equal(isBoardValidFully(solutionGrid), true);
            let blanks = 0;
            for (let r = 0; r < 9; r++) {
                for (let c = 0; c < 9; c++) {
                    if (puzzleGrid[r][c] === 0) blanks++;
                    else assert.equal(puzzleGrid[r][c], solutionGrid[r][c]);
                }
            }
            assert.equal(blanks, expectedBlanks, `Expected ${expectedBlanks} blanks for ${diff}`);
        }
    });

    it('solves generated puzzles cleanly', () => {
        const { puzzleGrid } = generatePuzzle('medium', createSeededRng(7));
        const attempt = copyGrid(puzzleGrid);
        assert.equal(solve(attempt), true);
        assert.equal(isBoardValidFully(attempt), true);
    });

    it('detects row, column, and 3x3 box conflicts', () => {
        const game = new SudokuGame(createSeededRng(11));
        game.newGame('easy');
        // Find an empty cell and insert a duplicate from its row
        let target = null;
        for (let r = 0; r < 9 && !target; r++) {
            for (let c = 0; c < 9 && !target; c++) {
                if (game.puzzleGrid[r][c] === 0) {
                    const dupVal = game.puzzleGrid[r].find(v => v !== 0);
                    if (dupVal) target = { r, c, dupVal };
                }
            }
        }
        assert.ok(target);
        assert.equal(game.setCell(target.r, target.c, target.dupVal), true);
        const conflicts = findConflicts(game.currentGrid);
        assert.equal(conflicts[target.r][target.c], true);
    });

    it('supports setCell, undo, restart, reveal, and win detection', () => {
        const game = new SudokuGame(createSeededRng(99));
        game.newGame('easy');

        // Cannot overwrite a given cell
        let given = null;
        let empty = null;
        for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
                if (!given && game.puzzleGrid[r][c] !== 0) given = { r, c };
                if (!empty && game.puzzleGrid[r][c] === 0) empty = { r, c };
            }
        }
        assert.equal(game.setCell(given.r, given.c, 1), false);

        // Candidates for empty cell include its solution value
        const cands = getCandidates(game.currentGrid, empty.r, empty.c);
        assert.ok(cands.includes(game.solutionGrid[empty.r][empty.c]));

        // Reveal & Undo
        assert.equal(game.reveal(empty.r, empty.c), true);
        assert.notEqual(game.currentGrid[empty.r][empty.c], 0);
        const undone = game.undo();
        assert.deepEqual({ r: undone.r, c: undone.c }, empty);
        assert.equal(game.currentGrid[empty.r][empty.c], 0);

        // Fill entire solution -> won
        for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
                if (game.puzzleGrid[r][c] === 0) {
                    game.setCell(r, c, game.solutionGrid[r][c]);
                }
            }
        }
        assert.equal(game.gameState, 'won');

        // Restart resets board to playing
        game.restart();
        assert.equal(game.gameState, 'playing');
        assert.equal(game.currentGrid[empty.r][empty.c], 0);
    });

    it('guarantees exactly 1 unique solution for Easy, Medium, and Hard generated puzzles across multiple seeds', () => {
        const seeds = [1, 7, 42, 100, 2025];
        for (const diff of ['easy', 'medium', 'hard']) {
            for (const seed of seeds) {
                const { solutionGrid, puzzleGrid } = generatePuzzle(diff, createSeededRng(seed));
                assert.equal(isBoardValidFully(solutionGrid), true);
                assert.equal(
                    countSolutions(puzzleGrid, 2),
                    1,
                    `Expected unique solution (count === 1) for ${diff} seed=${seed}`
                );
            }
        }

        // Verify countSolutions detects 0 solutions (invalid) and >= 2 solutions (under-constrained)
        const emptyBoard = Array.from({ length: 9 }, () => Array(9).fill(0));
        assert.equal(countSolutions(emptyBoard, 2), 2, 'Empty board has multiple solutions (capped at limit=2)');

        const badBoard = copyGrid(BASE_GRID);
        badBoard[0][0] = badBoard[0][1]; // duplicate in row 0
        assert.equal(countSolutions(badBoard, 2), 0, 'Invalid board has 0 solutions');
    });

    it('generates diverse boards via generateFullBoard and upgraded mutateGrid', () => {
        const b1 = generateFullBoard(createSeededRng(10));
        const b2 = generateFullBoard(createSeededRng(20));
        assert.equal(isBoardValidFully(b1), true);
        assert.equal(isBoardValidFully(b2), true);
        assert.notDeepEqual(b1, b2, 'Different seeds should produce genuinely distinct full boards');

        const m1 = mutateGrid(BASE_GRID, createSeededRng(10));
        const m2 = mutateGrid(BASE_GRID, createSeededRng(20));
        assert.equal(isBoardValidFully(m1), true);
        assert.equal(isBoardValidFully(m2), true);
        assert.notDeepEqual(m1, m2);
    });

    it('supports manual pencil-mark notes, peer auto-clearing, clearNotes, and full Undo restoration', () => {
        const game = new SudokuGame(createSeededRng(33));
        game.newGame('easy');

        // Find two empty cells in the same row
        let cellA = null;
        let cellB = null;
        for (let r = 0; r < 9 && !cellB; r++) {
            const emptiesInRow = [];
            for (let c = 0; c < 9; c++) {
                if (game.puzzleGrid[r][c] === 0) emptiesInRow.push({ r, c });
            }
            if (emptiesInRow.length >= 2) {
                cellA = emptiesInRow[0];
                cellB = emptiesInRow[1];
            }
        }
        assert.ok(cellA && cellB);

        // Toggle notes on cellA and cellB
        assert.equal(game.toggleNote(cellA.r, cellA.c, 3), true);
        assert.equal(game.toggleNote(cellA.r, cellA.c, 7), true);
        assert.deepEqual(game.getNotes(cellA.r, cellA.c), [3, 7]);

        const solValA = game.solutionGrid[cellA.r][cellA.c];
        assert.equal(game.toggleNote(cellB.r, cellB.c, solValA), true);
        assert.deepEqual(game.getNotes(cellB.r, cellB.c), [solValA]);

        // Toggling an existing note removes it, and Undo restores it
        assert.equal(game.toggleNote(cellA.r, cellA.c, 3), true);
        assert.deepEqual(game.getNotes(cellA.r, cellA.c), [7]);
        game.undo();
        assert.deepEqual(game.getNotes(cellA.r, cellA.c), [3, 7]);

        // Entering a digit in cellA clears cellA's notes AND removes that digit from peer cellB's notes
        assert.equal(game.setCell(cellA.r, cellA.c, solValA), true);
        assert.deepEqual(game.getNotes(cellA.r, cellA.c), []);
        assert.deepEqual(game.getNotes(cellB.r, cellB.c), []);

        // Undo restores both cellA's notes and peer cellB's notes!
        game.undo();
        assert.equal(game.currentGrid[cellA.r][cellA.c], 0);
        assert.deepEqual(game.getNotes(cellA.r, cellA.c), [3, 7]);
        assert.deepEqual(game.getNotes(cellB.r, cellB.c), [solValA]);

        // clearNotes clears all notes and Undo restores them
        assert.equal(game.clearNotes(cellA.r, cellA.c), true);
        assert.deepEqual(game.getNotes(cellA.r, cellA.c), []);
        game.undo();
        assert.deepEqual(game.getNotes(cellA.r, cellA.c), [3, 7]);
    });

    it('flags non-blocking dead-end warning whenever any empty cell has 0 candidates even when emptyCount > 8', () => {
        const game = new SudokuGame(createSeededRng(77));
        game.newGame('medium'); // 40 empty cells (> 8)

        // Construct a board state with > 8 empty cells where (0,0) is empty and all digits 1..9 are blocked in its peers
        const grid = copyGrid(BASE_GRID);
        // Clear 12 cells across rows 3..8 so emptyCount > 8 while keeping row 0 & col 0 populated except (0,0)
        grid[0][0] = 0; // solution is 1
        // Put 1 in col 0 or box 0 by swapping in row 1 so (0,0) has 0 candidates
        // Actually BASE_GRID row 0 has 2..9 at cols 1..8, so ONLY digit 1 is legal for (0,0).
        // Put 1 into (1,0) (currently 4) -> now row 0 has 2..9 and col 0 has 1 -> (0,0) has 0 candidates!
        grid[1][0] = 1;
        for (let c = 0; c < 9; c++) grid[8][c] = 0; // +9 empty cells (total 10 empty cells > 8)
        grid[7][8] = 0; // 11 empty cells

        game.puzzleGrid = Array.from({ length: 9 }, () => Array(9).fill(0));
        game.currentGrid = grid;
        game.evaluateState();

        assert.equal(game.gameState, 'playing', 'Non-blocking warning keeps gameState as playing when emptyCount > 8');
        assert.equal(game.hasDeadEndWarning, true, 'Dead-end warning must trigger when any empty cell has 0 candidates');
        assert.ok(
            game.deadEndCells.some(cell => cell.r === 0 && cell.c === 0),
            'deadEndCells includes the zero-candidate cell (0,0)'
        );
        assert.ok(getDeadEndCells(grid).some(cell => cell.r === 0 && cell.c === 0));
    });
});
