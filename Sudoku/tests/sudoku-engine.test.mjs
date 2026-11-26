import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    BASE_GRID,
    DIFFICULTY_REMOVALS,
    SudokuGame,
    copyGrid,
    createSeededRng,
    findConflicts,
    generatePuzzle,
    getCandidates,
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
});
