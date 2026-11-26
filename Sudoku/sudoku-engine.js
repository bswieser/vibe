/**
 * @file Sudoku/sudoku-engine.js
 * @description Pure headless Sudoku generator, solver, validator, and game state engine.
 * Zero DOM dependencies — runnable in browsers (ES modules) and Node.js tests.
 */

export const BASE_GRID = Object.freeze([
    [1, 2, 3, 4, 5, 6, 7, 8, 9],
    [4, 5, 6, 7, 8, 9, 1, 2, 3],
    [7, 8, 9, 1, 2, 3, 4, 5, 6],
    [2, 3, 1, 5, 6, 4, 8, 9, 7],
    [5, 6, 4, 8, 9, 7, 2, 3, 1],
    [8, 9, 7, 2, 3, 1, 5, 6, 4],
    [3, 1, 2, 6, 4, 5, 9, 7, 8],
    [6, 4, 5, 9, 7, 8, 3, 1, 2],
    [9, 7, 8, 3, 1, 2, 6, 4, 5]
]);

export const DIFFICULTY_REMOVALS = Object.freeze({
    easy: 20,
    medium: 40,
    hard: 60
});

export function createSeededRng(seed = 1) {
    let s = (seed >>> 0) || 1;
    return () => {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function copyGrid(grid) {
    return grid.map(row => [...row]);
}

function randInt(min, max, rng = Math.random) {
    return Math.floor(rng() * (max - min + 1)) + min;
}

export function mutateGrid(grid = BASE_GRID, rng = Math.random, iterations = 15) {
    const g = copyGrid(grid);
    for (let m = 0; m < iterations; m++) {
        const mutationType = randInt(0, 2, rng);
        if (mutationType === 0) {
            const n1 = randInt(1, 9, rng);
            let n2 = randInt(1, 9, rng);
            while (n1 === n2) n2 = randInt(1, 9, rng);
            for (let r = 0; r < 9; r++) {
                for (let c = 0; c < 9; c++) {
                    if (g[r][c] === n1) g[r][c] = n2;
                    else if (g[r][c] === n2) g[r][c] = n1;
                }
            }
        } else if (mutationType === 1) {
            const band = randInt(0, 2, rng) * 3;
            const r1 = band + randInt(0, 2, rng);
            let r2 = band + randInt(0, 2, rng);
            while (r1 === r2) r2 = band + randInt(0, 2, rng);
            const temp = g[r1];
            g[r1] = g[r2];
            g[r2] = temp;
        } else {
            const stack = randInt(0, 2, rng) * 3;
            const c1 = stack + randInt(0, 2, rng);
            let c2 = stack + randInt(0, 2, rng);
            while (c1 === c2) c2 = stack + randInt(0, 2, rng);
            for (let r = 0; r < 9; r++) {
                const temp = g[r][c1];
                g[r][c1] = g[r][c2];
                g[r][c2] = temp;
            }
        }
    }
    return g;
}

export function isValid(grid, r, c, val) {
    for (let i = 0; i < 9; i++) {
        if (grid[r][i] === val) return false;
        if (grid[i][c] === val) return false;
    }
    const br = Math.floor(r / 3) * 3;
    const bc = Math.floor(c / 3) * 3;
    for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
            if (grid[br + i][bc + j] === val) return false;
        }
    }
    return true;
}

export function isBoardValidFully(grid) {
    for (let r = 0; r < 9; r++) {
        const rowSet = new Set();
        const colSet = new Set();
        const blockSet = new Set();
        for (let c = 0; c < 9; c++) {
            const rv = grid[r][c];
            if (rv < 1 || rv > 9 || rowSet.has(rv)) return false;
            rowSet.add(rv);

            const cv = grid[c][r];
            if (cv < 1 || cv > 9 || colSet.has(cv)) return false;
            colSet.add(cv);

            const br = Math.floor(r / 3) * 3 + Math.floor(c / 3);
            const bc = (r % 3) * 3 + (c % 3);
            const bv = grid[br][bc];
            if (bv < 1 || bv > 9 || blockSet.has(bv)) return false;
            blockSet.add(bv);
        }
    }
    return true;
}

export function solve(grid) {
    for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
            if (grid[r][c] === 0) {
                for (let n = 1; n <= 9; n++) {
                    if (isValid(grid, r, c, n)) {
                        grid[r][c] = n;
                        if (solve(grid)) return true;
                        grid[r][c] = 0;
                    }
                }
                return false;
            }
        }
    }
    return true;
}

export function getCandidates(grid, r, c) {
    if (grid[r][c] !== 0) return [];
    const cands = [];
    for (let n = 1; n <= 9; n++) {
        if (isValid(grid, r, c, n)) cands.push(n);
    }
    return cands;
}

export function findConflicts(grid) {
    const conflicts = Array.from({ length: 9 }, () => Array(9).fill(false));
    for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
            const val = grid[r][c];
            if (val === 0) continue;
            grid[r][c] = 0;
            if (!isValid(grid, r, c, val)) {
                conflicts[r][c] = true;
            }
            grid[r][c] = val;
        }
    }
    return conflicts;
}

export function generatePuzzle(difficulty = 'medium', rng = Math.random) {
    const cellsToRemove = DIFFICULTY_REMOVALS[difficulty] ?? DIFFICULTY_REMOVALS.medium;
    const solutionGrid = mutateGrid(BASE_GRID, rng);
    const puzzleGrid = copyGrid(solutionGrid);

    let removed = 0;
    while (removed < cellsToRemove) {
        const r = randInt(0, 8, rng);
        const c = randInt(0, 8, rng);
        if (puzzleGrid[r][c] !== 0) {
            puzzleGrid[r][c] = 0;
            removed++;
        }
    }
    return { solutionGrid, puzzleGrid };
}

export class SudokuGame {
    constructor(rng = Math.random) {
        this.rng = rng;
        this.difficulty = 'medium';
        this.solutionGrid = [];
        this.puzzleGrid = [];
        this.currentGrid = [];
        this.historyStack = [];
        this.gameState = 'playing'; // 'playing' | 'won' | 'lost'
    }

    newGame(difficulty = 'medium') {
        this.difficulty = difficulty;
        const { solutionGrid, puzzleGrid } = generatePuzzle(difficulty, this.rng);
        this.solutionGrid = solutionGrid;
        this.puzzleGrid = puzzleGrid;
        this.currentGrid = copyGrid(puzzleGrid);
        this.historyStack = [];
        this.gameState = 'playing';
        return this.getState();
    }

    restart() {
        if (this.puzzleGrid.length === 0) return this.getState();
        this.currentGrid = copyGrid(this.puzzleGrid);
        this.historyStack = [];
        this.gameState = 'playing';
        return this.getState();
    }

    setCell(r, c, val) {
        if (this.gameState === 'won') return false;
        if (r < 0 || r > 8 || c < 0 || c > 8) return false;
        if (val < 0 || val > 9) return false;
        if (this.puzzleGrid[r][c] !== 0) return false;

        const oldVal = this.currentGrid[r][c];
        if (oldVal === val) return false;

        this.historyStack.push({ r, c, oldVal, newVal: val });
        this.currentGrid[r][c] = val;
        if (this.gameState === 'lost') this.gameState = 'playing';
        this.evaluateState();
        return true;
    }

    undo() {
        if (this.historyStack.length === 0 || this.gameState === 'won') return null;
        const move = this.historyStack.pop();
        this.currentGrid[move.r][move.c] = move.oldVal;
        if (this.gameState === 'lost') this.gameState = 'playing';
        this.evaluateState();
        return move;
    }

    reveal(r, c) {
        if (this.gameState !== 'playing') return false;
        if (r < 0 || r > 8 || c < 0 || c > 8) return false;
        if (this.currentGrid[r][c] !== 0) return false;

        const solveAttempt = copyGrid(this.currentGrid);
        const targetVal = solve(solveAttempt) ? solveAttempt[r][c] : this.solutionGrid[r][c];
        return this.setCell(r, c, targetVal);
    }

    evaluateState() {
        if (this.gameState === 'won') return this.gameState;

        let emptyCount = 0;
        let zeroPossibilityCells = 0;
        let hasErrors = false;

        const conflicts = findConflicts(this.currentGrid);
        for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
                if (conflicts[r][c]) hasErrors = true;
                if (this.currentGrid[r][c] === 0) {
                    emptyCount++;
                    if (getCandidates(this.currentGrid, r, c).length === 0) {
                        zeroPossibilityCells++;
                    }
                }
            }
        }

        if (emptyCount === 0 && !hasErrors && isBoardValidFully(this.currentGrid)) {
            this.gameState = 'won';
            return this.gameState;
        }

        if (emptyCount > 0 && emptyCount <= 8 && !hasErrors && zeroPossibilityCells > 0) {
            this.gameState = 'lost';
            return this.gameState;
        }

        this.gameState = 'playing';
        return this.gameState;
    }

    getState() {
        return {
            difficulty: this.difficulty,
            solutionGrid: copyGrid(this.solutionGrid),
            puzzleGrid: copyGrid(this.puzzleGrid),
            currentGrid: copyGrid(this.currentGrid),
            canUndo: this.historyStack.length > 0 && this.gameState !== 'won',
            gameState: this.gameState
        };
    }
}
