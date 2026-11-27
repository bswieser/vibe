/**
 * @file Sudoku/sudoku-engine.js
 * @description Pure headless Sudoku generator, unique-solution verifier, solver, validator,
 * manual pencil-mark notes, dead-end detector, and game state engine.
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

const POPCOUNT_9 = new Uint8Array(512);
for (let i = 0; i < 512; i++) {
    let n = i;
    let c = 0;
    while (n) {
        n &= n - 1;
        c++;
    }
    POPCOUNT_9[i] = c;
}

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

function shuffleInPlace(arr, rng = Math.random) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
    }
    return arr;
}

function transposeGrid(g) {
    const out = Array.from({ length: 9 }, () => Array(9).fill(0));
    for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
            out[c][r] = g[r][c];
        }
    }
    return out;
}

/**
 * Applies full Sudoku symmetry-group randomization:
 * digit permutation, band swaps, stack swaps, within-band row shuffles,
 * within-stack column shuffles, and random grid transposition.
 */
export function mutateGrid(grid = BASE_GRID, rng = Math.random, iterations = 25) {
    let g = copyGrid(grid);

    // 1. Full Fisher-Yates digit permutation (1..9)
    const digitPerm = shuffleInPlace([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
    for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
            if (g[r][c] >= 1 && g[r][c] <= 9) {
                g[r][c] = digitPerm[g[r][c] - 1];
            }
        }
    }

    // 2. Random grid transposition
    if (rng() < 0.5) {
        g = transposeGrid(g);
    }

    // 3. Band permutation + row shuffle within each band
    const bandOrder = shuffleInPlace([0, 1, 2], rng);
    const rowOrder = [];
    for (const b of bandOrder) {
        const rowsInBand = shuffleInPlace([0, 1, 2], rng);
        for (const offset of rowsInBand) {
            rowOrder.push(b * 3 + offset);
        }
    }
    g = rowOrder.map(r => [...g[r]]);

    // 4. Stack permutation + column shuffle within each stack
    const stackOrder = shuffleInPlace([0, 1, 2], rng);
    const colOrder = [];
    for (const s of stackOrder) {
        const colsInStack = shuffleInPlace([0, 1, 2], rng);
        for (const offset of colsInStack) {
            colOrder.push(s * 3 + offset);
        }
    }
    g = g.map(row => colOrder.map(c => row[c]));

    // 5. Optional extra random symmetry moves
    for (let m = 0; m < iterations; m++) {
        const mutationType = randInt(0, 5, rng);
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
        } else if (mutationType === 2) {
            const stack = randInt(0, 2, rng) * 3;
            const c1 = stack + randInt(0, 2, rng);
            let c2 = stack + randInt(0, 2, rng);
            while (c1 === c2) c2 = stack + randInt(0, 2, rng);
            for (let r = 0; r < 9; r++) {
                const temp = g[r][c1];
                g[r][c1] = g[r][c2];
                g[r][c2] = temp;
            }
        } else if (mutationType === 3) {
            const b1 = randInt(0, 2, rng);
            let b2 = randInt(0, 2, rng);
            while (b1 === b2) b2 = randInt(0, 2, rng);
            for (let k = 0; k < 3; k++) {
                const tmp = g[b1 * 3 + k];
                g[b1 * 3 + k] = g[b2 * 3 + k];
                g[b2 * 3 + k] = tmp;
            }
        } else if (mutationType === 4) {
            const s1 = randInt(0, 2, rng);
            let s2 = randInt(0, 2, rng);
            while (s1 === s2) s2 = randInt(0, 2, rng);
            for (let r = 0; r < 9; r++) {
                for (let k = 0; k < 3; k++) {
                    const tmp = g[r][s1 * 3 + k];
                    g[r][s1 * 3 + k] = g[r][s2 * 3 + k];
                    g[r][s2 * 3 + k] = tmp;
                }
            }
        } else {
            g = transposeGrid(g);
        }
    }

    return g;
}

/**
 * Generates a genuinely random complete 9x9 valid Sudoku board via randomized
 * MRV backtracking across the full Sudoku solution space.
 */
export function generateFullBoard(rng = Math.random) {
    const grid = Array.from({ length: 9 }, () => Array(9).fill(0));
    const rowMask = new Int32Array(9);
    const colMask = new Int32Array(9);
    const boxMask = new Int32Array(9);

    // Fill the 3 independent diagonal 3x3 boxes with random permutations
    for (let box = 0; box < 3; box++) {
        const digits = shuffleInPlace([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
        let idx = 0;
        for (let dr = 0; dr < 3; dr++) {
            for (let dc = 0; dc < 3; dc++) {
                const r = box * 3 + dr;
                const c = box * 3 + dc;
                const val = digits[idx++];
                const bit = 1 << (val - 1);
                grid[r][c] = val;
                rowMask[r] |= bit;
                colMask[c] |= bit;
                boxMask[box * 4] |= bit;
            }
        }
    }

    const empties = [];
    for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
            if (grid[r][c] === 0) empties.push(r * 9 + c);
        }
    }

    function fill(idx) {
        if (idx === empties.length) return true;

        let bestPos = idx;
        let bestCount = 10;
        let bestAvail = 0;

        for (let i = idx; i < empties.length; i++) {
            const cell = empties[i];
            const r = (cell / 9) | 0;
            const c = cell % 9;
            const b = ((r / 3) | 0) * 3 + ((c / 3) | 0);
            const avail = 0x1FF & ~(rowMask[r] | colMask[c] | boxMask[b]);
            const cnt = POPCOUNT_9[avail];
            if (cnt === 0) return false;
            if (cnt < bestCount) {
                bestCount = cnt;
                bestPos = i;
                bestAvail = avail;
                if (cnt === 1) break;
            }
        }

        const chosen = empties[bestPos];
        empties[bestPos] = empties[idx];
        empties[idx] = chosen;

        const r = (chosen / 9) | 0;
        const c = chosen % 9;
        const b = ((r / 3) | 0) * 3 + ((c / 3) | 0);

        const cands = [];
        for (let n = 1; n <= 9; n++) {
            if (bestAvail & (1 << (n - 1))) cands.push(n);
        }
        if (cands.length > 1) shuffleInPlace(cands, rng);

        for (let i = 0; i < cands.length; i++) {
            const val = cands[i];
            const bit = 1 << (val - 1);
            grid[r][c] = val;
            rowMask[r] |= bit;
            colMask[c] |= bit;
            boxMask[b] |= bit;

            if (fill(idx + 1)) return true;

            grid[r][c] = 0;
            rowMask[r] ^= bit;
            colMask[c] ^= bit;
            boxMask[b] ^= bit;
        }

        empties[idx] = empties[bestPos];
        empties[bestPos] = chosen;
        return false;
    }

    fill(0);
    return grid;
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

/**
 * Fast bitmask + MRV backtracking solution counter.
 * Counts valid solutions to `board` up to `limit` (default 2) without mutating `board`.
 */
export function countSolutions(board, limit = 2) {
    if (limit <= 0) return 0;

    const rowMask = new Int32Array(9);
    const colMask = new Int32Array(9);
    const boxMask = new Int32Array(9);
    const empties = [];

    for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
            const val = board[r][c];
            if (val === 0) {
                empties.push(r * 9 + c);
            } else if (val >= 1 && val <= 9) {
                const bit = 1 << (val - 1);
                const b = ((r / 3) | 0) * 3 + ((c / 3) | 0);
                if ((rowMask[r] & bit) || (colMask[c] & bit) || (boxMask[b] & bit)) {
                    return 0;
                }
                rowMask[r] |= bit;
                colMask[c] |= bit;
                boxMask[b] |= bit;
            } else {
                return 0;
            }
        }
    }

    let solutions = 0;
    const totalEmpties = empties.length;

    function search(idx) {
        if (idx === totalEmpties) {
            solutions++;
            return;
        }

        let bestPos = idx;
        let bestCount = 10;
        let bestAvail = 0;

        for (let i = idx; i < totalEmpties; i++) {
            const cell = empties[i];
            const r = (cell / 9) | 0;
            const c = cell % 9;
            const b = ((r / 3) | 0) * 3 + ((c / 3) | 0);
            const avail = 0x1FF & ~(rowMask[r] | colMask[c] | boxMask[b]);
            const cnt = POPCOUNT_9[avail];
            if (cnt === 0) return;
            if (cnt < bestCount) {
                bestCount = cnt;
                bestPos = i;
                bestAvail = avail;
                if (cnt === 1) break;
            }
        }

        const chosen = empties[bestPos];
        empties[bestPos] = empties[idx];
        empties[idx] = chosen;

        const r = (chosen / 9) | 0;
        const c = chosen % 9;
        const b = ((r / 3) | 0) * 3 + ((c / 3) | 0);

        let avail = bestAvail;
        while (avail) {
            const bit = avail & -avail;
            avail ^= bit;

            rowMask[r] |= bit;
            colMask[c] |= bit;
            boxMask[b] |= bit;

            search(idx + 1);

            rowMask[r] ^= bit;
            colMask[c] ^= bit;
            boxMask[b] ^= bit;

            if (solutions >= limit) break;
        }

        empties[idx] = empties[bestPos];
        empties[bestPos] = chosen;
    }

    search(0);
    return solutions;
}

export function solve(grid) {
    const rowMask = new Int32Array(9);
    const colMask = new Int32Array(9);
    const boxMask = new Int32Array(9);
    const empties = [];

    for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
            const val = grid[r][c];
            if (val === 0) {
                empties.push(r * 9 + c);
            } else if (val >= 1 && val <= 9) {
                const bit = 1 << (val - 1);
                const b = ((r / 3) | 0) * 3 + ((c / 3) | 0);
                if ((rowMask[r] & bit) || (colMask[c] & bit) || (boxMask[b] & bit)) {
                    return false;
                }
                rowMask[r] |= bit;
                colMask[c] |= bit;
                boxMask[b] |= bit;
            } else {
                return false;
            }
        }
    }

    function dfs(idx) {
        if (idx === empties.length) return true;

        let bestPos = idx;
        let bestCount = 10;
        let bestAvail = 0;

        for (let i = idx; i < empties.length; i++) {
            const cell = empties[i];
            const r = (cell / 9) | 0;
            const c = cell % 9;
            const b = ((r / 3) | 0) * 3 + ((c / 3) | 0);
            const avail = 0x1FF & ~(rowMask[r] | colMask[c] | boxMask[b]);
            const cnt = POPCOUNT_9[avail];
            if (cnt === 0) return false;
            if (cnt < bestCount) {
                bestCount = cnt;
                bestPos = i;
                bestAvail = avail;
                if (cnt === 1) break;
            }
        }

        const chosen = empties[bestPos];
        empties[bestPos] = empties[idx];
        empties[idx] = chosen;

        const r = (chosen / 9) | 0;
        const c = chosen % 9;
        const b = ((r / 3) | 0) * 3 + ((c / 3) | 0);

        for (let n = 1; n <= 9; n++) {
            const bit = 1 << (n - 1);
            if (!(bestAvail & bit)) continue;

            grid[r][c] = n;
            rowMask[r] |= bit;
            colMask[c] |= bit;
            boxMask[b] |= bit;

            if (dfs(idx + 1)) return true;

            grid[r][c] = 0;
            rowMask[r] ^= bit;
            colMask[c] ^= bit;
            boxMask[b] ^= bit;
        }

        empties[idx] = empties[bestPos];
        empties[bestPos] = chosen;
        return false;
    }

    return dfs(0);
}

export function getCandidates(grid, r, c) {
    if (grid[r][c] !== 0) return [];
    const cands = [];
    for (let n = 1; n <= 9; n++) {
        if (isValid(grid, r, c, n)) cands.push(n);
    }
    return cands;
}

export function getDeadEndCells(grid) {
    const deadEnds = [];
    for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
            if (grid[r][c] === 0 && getCandidates(grid, r, c).length === 0) {
                deadEnds.push({ r, c });
            }
        }
    }
    return deadEnds;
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

/**
 * Generates a unique-solution Sudoku puzzle for the requested difficulty.
 * Every returned puzzle is guaranteed to have countSolutions(puzzleGrid, 2) === 1.
 */
export function generatePuzzle(difficulty = 'medium', rng = Math.random) {
    const cellsToRemove = DIFFICULTY_REMOVALS[difficulty] ?? DIFFICULTY_REMOVALS.medium;
    const allCells = Array.from({ length: 81 }, (_, i) => i);

    let bestSolution = null;
    let bestPuzzle = null;
    let bestRemoved = -1;

    const maxBoardAttempts = cellsToRemove >= 55 ? 40 : 10;

    for (let attempt = 0; attempt < maxBoardAttempts; attempt++) {
        const solutionGrid = generateFullBoard(rng);
        const puzzleGrid = copyGrid(solutionGrid);
        const order = shuffleInPlace([...allCells], rng);

        let removed = 0;
        const removedCells = [];

        for (let i = 0; i < 81 && removed < cellsToRemove; i++) {
            const idx = order[i];
            const r = (idx / 9) | 0;
            const c = idx % 9;
            const backup = puzzleGrid[r][c];
            puzzleGrid[r][c] = 0;

            if (countSolutions(puzzleGrid, 2) === 1) {
                removed++;
                removedCells.push(idx);
            } else {
                puzzleGrid[r][c] = backup;
            }
        }

        // Local perturbation for dense hard targets (e.g., 60 blanks / 21 clues):
        // restore a few blanks and re-dig in a fresh random order to escape local maxima.
        if (removed < cellsToRemove && removed >= cellsToRemove - 8) {
            for (let pert = 0; pert < 8 && removed < cellsToRemove; pert++) {
                const restoreCount = Math.min(3, removedCells.length);
                shuffleInPlace(removedCells, rng);
                for (let k = 0; k < restoreCount; k++) {
                    const idx = removedCells.pop();
                    const r = (idx / 9) | 0;
                    const c = idx % 9;
                    puzzleGrid[r][c] = solutionGrid[r][c];
                    removed--;
                }

                const filled = [];
                for (let idx = 0; idx < 81; idx++) {
                    const r = (idx / 9) | 0;
                    const c = idx % 9;
                    if (puzzleGrid[r][c] !== 0) filled.push(idx);
                }
                shuffleInPlace(filled, rng);

                for (let i = 0; i < filled.length && removed < cellsToRemove; i++) {
                    const idx = filled[i];
                    const r = (idx / 9) | 0;
                    const c = idx % 9;
                    const backup = puzzleGrid[r][c];
                    puzzleGrid[r][c] = 0;
                    if (countSolutions(puzzleGrid, 2) === 1) {
                        removed++;
                        removedCells.push(idx);
                    } else {
                        puzzleGrid[r][c] = backup;
                    }
                }
            }
        }

        if (removed > bestRemoved) {
            bestRemoved = removed;
            bestSolution = solutionGrid;
            bestPuzzle = copyGrid(puzzleGrid);
        }

        if (removed === cellsToRemove) {
            return { solutionGrid, puzzleGrid };
        }
    }

    return { solutionGrid: bestSolution, puzzleGrid: bestPuzzle };
}

function createEmptyNotes() {
    return Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => new Set()));
}

export class SudokuGame {
    constructor(rng = Math.random) {
        this.rng = rng;
        this.difficulty = 'medium';
        this.solutionGrid = [];
        this.puzzleGrid = [];
        this.currentGrid = [];
        this.notes = createEmptyNotes();
        this.historyStack = [];
        this.gameState = 'playing'; // 'playing' | 'won' | 'lost'
        this.deadEndCells = [];
        this.hasDeadEndWarning = false;
    }

    newGame(difficulty = 'medium') {
        this.difficulty = difficulty;
        const { solutionGrid, puzzleGrid } = generatePuzzle(difficulty, this.rng);
        this.solutionGrid = solutionGrid;
        this.puzzleGrid = puzzleGrid;
        this.currentGrid = copyGrid(puzzleGrid);
        this.notes = createEmptyNotes();
        this.historyStack = [];
        this.gameState = 'playing';
        this.deadEndCells = [];
        this.hasDeadEndWarning = false;
        return this.getState();
    }

    restart() {
        if (this.puzzleGrid.length === 0) return this.getState();
        this.currentGrid = copyGrid(this.puzzleGrid);
        this.notes = createEmptyNotes();
        this.historyStack = [];
        this.gameState = 'playing';
        this.deadEndCells = [];
        this.hasDeadEndWarning = false;
        return this.getState();
    }

    getNotes(r, c) {
        if (r < 0 || r > 8 || c < 0 || c > 8) return [];
        return [...this.notes[r][c]].sort((a, b) => a - b);
    }

    toggleNote(r, c, val) {
        if (this.gameState === 'won') return false;
        if (r < 0 || r > 8 || c < 0 || c > 8) return false;
        if (val < 1 || val > 9) return false;
        if (this.puzzleGrid[r][c] !== 0) return false;
        if (this.currentGrid[r][c] !== 0) return false;

        const cellNotes = this.notes[r][c];
        let added;
        if (cellNotes.has(val)) {
            cellNotes.delete(val);
            added = false;
        } else {
            cellNotes.add(val);
            added = true;
        }
        this.historyStack.push({ type: 'note', r, c, val, added });
        return true;
    }

    clearNotes(r, c) {
        if (this.gameState === 'won') return false;
        if (r < 0 || r > 8 || c < 0 || c > 8) return false;
        if (this.notes[r][c].size === 0) return false;

        const prevNotes = [...this.notes[r][c]];
        this.notes[r][c].clear();
        this.historyStack.push({ type: 'clearNotes', r, c, prevNotes });
        return true;
    }

    setCell(r, c, val) {
        if (this.gameState === 'won') return false;
        if (r < 0 || r > 8 || c < 0 || c > 8) return false;
        if (val < 0 || val > 9) return false;
        if (this.puzzleGrid[r][c] !== 0) return false;

        const oldVal = this.currentGrid[r][c];
        if (oldVal === val) return false;

        const prevCellNotes = [...this.notes[r][c]];
        const clearedPeerNotes = [];

        if (val !== 0) {
            this.notes[r][c].clear();
            const br = Math.floor(r / 3) * 3;
            const bc = Math.floor(c / 3) * 3;
            for (let i = 0; i < 9; i++) {
                if (i !== c && this.notes[r][i].has(val)) {
                    this.notes[r][i].delete(val);
                    clearedPeerNotes.push({ r, c: i, val });
                }
                if (i !== r && this.notes[i][c].has(val)) {
                    this.notes[i][c].delete(val);
                    clearedPeerNotes.push({ r: i, c, val });
                }
                const pr = br + Math.floor(i / 3);
                const pc = bc + (i % 3);
                if ((pr !== r || pc !== c) && this.notes[pr][pc].has(val)) {
                    this.notes[pr][pc].delete(val);
                    clearedPeerNotes.push({ r: pr, c: pc, val });
                }
            }
        }

        this.historyStack.push({
            type: 'cell',
            r,
            c,
            oldVal,
            newVal: val,
            prevCellNotes,
            clearedPeerNotes
        });
        this.currentGrid[r][c] = val;
        if (this.gameState === 'lost') this.gameState = 'playing';
        this.evaluateState();
        return true;
    }

    undo() {
        if (this.historyStack.length === 0 || this.gameState === 'won') return null;
        const move = this.historyStack.pop();

        if (move.type === 'note') {
            if (move.added) this.notes[move.r][move.c].delete(move.val);
            else this.notes[move.r][move.c].add(move.val);
            return move;
        }

        if (move.type === 'clearNotes') {
            for (const n of move.prevNotes) this.notes[move.r][move.c].add(n);
            return move;
        }

        this.currentGrid[move.r][move.c] = move.oldVal;
        if (move.prevCellNotes) {
            this.notes[move.r][move.c] = new Set(move.prevCellNotes);
        }
        if (move.clearedPeerNotes) {
            for (const p of move.clearedPeerNotes) {
                this.notes[p.r][p.c].add(p.val);
            }
        }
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
        if (this.gameState === 'won') {
            this.deadEndCells = [];
            this.hasDeadEndWarning = false;
            return this.gameState;
        }

        let emptyCount = 0;
        let hasErrors = false;
        const deadEnds = [];

        const conflicts = findConflicts(this.currentGrid);
        for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
                if (conflicts[r][c]) hasErrors = true;
                if (this.currentGrid[r][c] === 0) {
                    emptyCount++;
                    if (getCandidates(this.currentGrid, r, c).length === 0) {
                        deadEnds.push({ r, c });
                    }
                }
            }
        }

        this.deadEndCells = deadEnds;

        if (emptyCount === 0 && !hasErrors && isBoardValidFully(this.currentGrid)) {
            this.gameState = 'won';
            this.hasDeadEndWarning = false;
            return this.gameState;
        }

        this.hasDeadEndWarning = deadEnds.length > 0;

        if (emptyCount > 0 && emptyCount <= 8 && !hasErrors && deadEnds.length > 0) {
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
            notes: this.notes.map(row => row.map(s => [...s].sort((a, b) => a - b))),
            deadEndCells: this.deadEndCells.map(cell => ({ ...cell })),
            hasDeadEndWarning: this.hasDeadEndWarning,
            canUndo: this.historyStack.length > 0 && this.gameState !== 'won',
            gameState: this.gameState
        };
    }
}
