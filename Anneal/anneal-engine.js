/**
 * @file anneal-engine.js
 * @description Pure headless ES module (zero DOM) for Traveling Salesman Problem (TSP)
 * optimization via Simulated Annealing (SA), Genetic Algorithm (GA with true OX1
 * Ordered Crossover), and deterministic 2-Opt Local Search.
 *
 * Rationalized from the late-1990s Java Swing CodeWarrior `AnnealModel.java`
 * and subsequent `script.js` browser port.
 */

/**
 * Deterministic PRNG (Mulberry32) returning floats in [0, 1).
 * @param {number} [seed=1337]
 * @returns {() => number}
 */
export function createSeededRng(seed = 1337) {
    let a = (seed >>> 0) || 1;
    return function next() {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Euclidean distance between two city points.
 * @param {{x: number, y: number}} p1
 * @param {{x: number, y: number}} p2
 * @returns {number}
 */
export function calculateDistance(p1, p2) {
    const dx = p1.x - p2.x;
    const dy = p1.y - p2.y;
    return Math.hypot(dx, dy);
}

/**
 * Cyclic total length of a TSP tour.
 * @param {Array<{x: number, y: number}>} cities
 * @param {number[]} tour
 * @returns {number}
 */
export function calculateTotalDistance(cities, tour) {
    const n = tour.length;
    if (n < 2) return 0;
    let total = 0;
    for (let i = 0; i < n; i++) {
        const a = cities[tour[i]];
        const b = cities[tour[(i + 1) % n]];
        total += calculateDistance(a, b);
    }
    return total;
}

/**
 * Generates a uniform random permutation of [0 .. count - 1].
 * @param {number} count
 * @param {() => number} [rng=Math.random]
 * @returns {number[]}
 */
export function generateRandomTour(count, rng = Math.random) {
    const tour = new Array(count);
    for (let i = 0; i < count; i++) tour[i] = i;
    for (let i = count - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = tour[i];
        tour[i] = tour[j];
        tour[j] = tmp;
    }
    return tour;
}

/**
 * Validates that a tour is a complete permutation of integers 0 .. expectedLength - 1.
 * @param {number[]} tour
 * @param {number} expectedLength
 * @returns {boolean}
 */
export function isValidTour(tour, expectedLength) {
    if (!Array.isArray(tour) || tour.length !== expectedLength) return false;
    const seen = new Uint8Array(expectedLength);
    for (let i = 0; i < expectedLength; i++) {
        const idx = tour[i];
        if (!Number.isInteger(idx) || idx < 0 || idx >= expectedLength) return false;
        if (seen[idx]) return false;
        seen[idx] = 1;
    }
    return true;
}

/**
 * Generates city coordinates according to a geometric preset.
 * @param {number} count
 * @param {'random'|'circle'|'grid'|'clustered'|'spiral'} [preset='random']
 * @param {number} [width=600]
 * @param {number} [height=450]
 * @param {() => number} [rng=Math.random]
 * @returns {Array<{id: number, x: number, y: number}>}
 */
export function generateCities(count, preset = 'random', width = 600, height = 450, rng = Math.random) {
    const n = Math.max(3, Math.floor(count));
    const pad = Math.min(38, Math.min(width, height) * 0.1);
    const innerW = Math.max(20, width - pad * 2);
    const innerH = Math.max(20, height - pad * 2);
    const cx = width / 2;
    const cy = height / 2;
    const cities = [];

    if (preset === 'circle') {
        const rx = innerW * 0.45;
        const ry = innerH * 0.45;
        for (let i = 0; i < n; i++) {
            const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
            cities.push({
                id: i,
                x: cx + Math.cos(angle) * rx,
                y: cy + Math.sin(angle) * ry
            });
        }
    } else if (preset === 'grid') {
        const aspect = innerW / innerH;
        const cols = Math.max(2, Math.ceil(Math.sqrt(n * aspect)));
        const rows = Math.max(2, Math.ceil(n / cols));
        const dx = cols > 1 ? innerW / (cols - 1) : 0;
        const dy = rows > 1 ? innerH / (rows - 1) : 0;
        for (let i = 0; i < n; i++) {
            const col = i % cols;
            const row = Math.floor(i / cols);
            cities.push({
                id: i,
                x: pad + col * dx,
                y: pad + row * dy
            });
        }
    } else if (preset === 'clustered') {
        const clusterCount = Math.max(3, Math.min(6, Math.round(Math.sqrt(n / 2.5))));
        const centers = [];
        for (let c = 0; c < clusterCount; c++) {
            const angle = (c / clusterCount) * Math.PI * 2 + rng() * 0.45;
            const dist = 0.25 + rng() * 0.2;
            centers.push({
                x: cx + Math.cos(angle) * innerW * dist,
                y: cy + Math.sin(angle) * innerH * dist
            });
        }
        const spread = Math.min(innerW, innerH) * 0.11;
        for (let i = 0; i < n; i++) {
            const center = centers[i % clusterCount];
            // Box-Muller-like sum of uniforms for natural cluster density
            const jx = (rng() + rng() - 1) * spread;
            const jy = (rng() + rng() - 1) * spread;
            cities.push({
                id: i,
                x: Math.max(pad, Math.min(width - pad, center.x + jx)),
                y: Math.max(pad, Math.min(height - pad, center.y + jy))
            });
        }
    } else if (preset === 'spiral') {
        const turns = 2.6;
        const maxR = Math.min(innerW, innerH) * 0.46;
        const minR = maxR * 0.1;
        for (let i = 0; i < n; i++) {
            const t = n > 1 ? i / (n - 1) : 0;
            const angle = t * turns * Math.PI * 2;
            const r = minR + t * (maxR - minR);
            cities.push({
                id: i,
                x: cx + Math.cos(angle) * r,
                y: cy + Math.sin(angle) * r
            });
        }
    } else {
        // 'random'
        for (let i = 0; i < n; i++) {
            cities.push({
                id: i,
                x: pad + rng() * innerW,
                y: pad + rng() * innerH
            });
        }
    }

    return cities;
}

/* ============================================================================
 * Classic Neighbor Operators (from AnnealModel.java & script.js)
 * All operators are pure (never mutate input tour) and preserve permutation validity.
 * ============================================================================ */

/**
 * Swap two cities in the tour.
 * @param {number[]} tour
 * @param {() => number} [rng=Math.random]
 * @param {number} [idxA]
 * @param {number} [idxB]
 * @returns {number[]}
 */
export function opSwap(tour, rng = Math.random, idxA, idxB) {
    const n = tour.length;
    const next = tour.slice();
    if (n < 2) return next;
    let i = idxA !== undefined ? ((idxA % n) + n) % n : Math.floor(rng() * n);
    let j = idxB !== undefined ? ((idxB % n) + n) % n : Math.floor(rng() * (n - 1));
    if (idxB === undefined && j >= i) j++;
    const tmp = next[i];
    next[i] = next[j];
    next[j] = tmp;
    return next;
}

/**
 * 2-Opt reversal: reverses a contiguous sub-segment [start..end].
 * @param {number[]} tour
 * @param {() => number} [rng=Math.random]
 * @param {number} [startIdx]
 * @param {number} [endIdx]
 * @returns {number[]}
 */
export function opReverse(tour, rng = Math.random, startIdx, endIdx) {
    const n = tour.length;
    const next = tour.slice();
    if (n < 2) return next;

    let a, b;
    if (startIdx !== undefined && endIdx !== undefined) {
        a = Math.max(0, Math.min(n - 1, Math.min(startIdx, endIdx)));
        b = Math.max(0, Math.min(n - 1, Math.max(startIdx, endIdx)));
    } else {
        a = Math.floor(rng() * n);
        b = Math.floor(rng() * (n - 1));
        if (b >= a) b++;
        if (a > b) {
            const t = a;
            a = b;
            b = t;
        }
        // Avoid reversing the entire tour (no edge change on cyclic tour)
        if (a === 0 && b === n - 1 && n > 3) {
            b = n - 2;
        }
    }

    while (a < b) {
        const tmp = next[a];
        next[a] = next[b];
        next[b] = tmp;
        a++;
        b--;
    }
    return next;
}

/**
 * Or-Opt splice: removes a contiguous segment and reinserts it elsewhere in the tour.
 * @param {number[]} tour
 * @param {() => number} [rng=Math.random]
 * @param {number} [startIdx]
 * @param {number} [segLen]
 * @param {number} [insertIdx]
 * @returns {number[]}
 */
export function opSplice(tour, rng = Math.random, startIdx, segLen, insertIdx) {
    const n = tour.length;
    if (n < 4) return opSwap(tour, rng);

    const maxSeg = Math.max(1, Math.min(n - 2, Math.floor(n / 2)));
    const count = segLen !== undefined
        ? Math.max(1, Math.min(n - 2, segLen))
        : 1 + Math.floor(rng() * maxSeg);

    const maxStart = n - count;
    const start = startIdx !== undefined
        ? Math.max(0, Math.min(maxStart, startIdx))
        : Math.floor(rng() * (maxStart + 1));

    const remaining = n - count;
    let insert;
    if (insertIdx !== undefined) {
        insert = Math.max(0, Math.min(remaining, insertIdx));
    } else {
        insert = Math.floor(rng() * remaining);
        if (insert >= start) insert++;
        if (insert > remaining) insert = 0;
    }

    const next = tour.slice();
    const segment = next.splice(start, count);
    next.splice(insert, 0, ...segment);
    return next;
}

/**
 * Segment shuffle: shuffles a contiguous sub-segment of the tour (inspired by AnnealModel.doShuffle).
 * @param {number[]} tour
 * @param {() => number} [rng=Math.random]
 * @param {number} [startIdx]
 * @param {number} [segLen]
 * @returns {number[]}
 */
export function opShuffle(tour, rng = Math.random, startIdx, segLen) {
    const n = tour.length;
    if (n < 3) return opSwap(tour, rng);

    const maxLen = Math.max(3, Math.min(n, Math.min(10, Math.ceil(n * 0.4))));
    const count = segLen !== undefined
        ? Math.max(2, Math.min(n, segLen))
        : 3 + Math.floor(rng() * Math.max(1, maxLen - 2));

    const start = startIdx !== undefined
        ? Math.max(0, Math.min(n - count, startIdx))
        : Math.floor(rng() * (n - count + 1));

    const next = tour.slice();
    // Fisher-Yates on next[start .. start + count - 1]
    for (let i = start + count - 1; i > start; i--) {
        const j = start + Math.floor(rng() * (i - start + 1));
        const tmp = next[i];
        next[i] = next[j];
        next[j] = tmp;
    }
    return next;
}

const OP_FNS = {
    swap: opSwap,
    reverse: opReverse,
    splice: opSplice,
    shuffle: opShuffle
};

/**
 * Generates a neighbor tour using one of the enabled operators and returns both tour and operator name.
 * @param {number[]} tour
 * @param {{swap?: boolean, reverse?: boolean, splice?: boolean, shuffle?: boolean}} [opsConfig]
 * @param {() => number} [rng=Math.random]
 * @returns {{tour: number[], op: string}}
 */
export function getNeighborWithMeta(tour, opsConfig = { swap: true, reverse: true, splice: false, shuffle: false }, rng = Math.random) {
    if (tour.length < 2) return { tour: tour.slice(), op: 'none' };
    const enabled = [];
    if (opsConfig?.swap) enabled.push('swap');
    if (opsConfig?.reverse) enabled.push('reverse');
    if (opsConfig?.splice) enabled.push('splice');
    if (opsConfig?.shuffle) enabled.push('shuffle');

    const pool = enabled.length > 0 ? enabled : ['reverse'];
    const op = pool[Math.floor(rng() * pool.length)];
    return { tour: OP_FNS[op](tour, rng), op };
}

/**
 * Generates a neighbor tour respecting enabled operator flags (`swap`, `reverse`, `splice`, `shuffle`).
 * @param {number[]} tour
 * @param {{swap?: boolean, reverse?: boolean, splice?: boolean, shuffle?: boolean}} [opsConfig]
 * @param {() => number} [rng=Math.random]
 * @returns {number[]}
 */
export function getNeighbor(tour, opsConfig = { swap: true, reverse: true, splice: false, shuffle: false }, rng = Math.random) {
    return getNeighborWithMeta(tour, opsConfig, rng).tour;
}

/**
 * True OX1 Ordered Crossover for TSP permutations.
 * Fixes the city-dropping crossover bug in the legacy script.js port:
 * copies parent1[a..b] into child[a..b], then fills remaining slots cyclically
 * starting at (b + 1) % n using parent2's unused cities in order.
 *
 * @param {number[]} parent1
 * @param {number[]} parent2
 * @param {() => number} [rng=Math.random]
 * @returns {number[]}
 */
export function ox1Crossover(parent1, parent2, rng = Math.random) {
    const n = parent1.length;
    if (n <= 2) return parent1.slice();

    let a = Math.floor(rng() * n);
    let b = Math.floor(rng() * n);
    if (a > b) {
        const tmp = a;
        a = b;
        b = tmp;
    }

    const child = new Array(n).fill(-1);
    const inChild = new Uint8Array(n);

    for (let i = a; i <= b; i++) {
        const gene = parent1[i];
        child[i] = gene;
        inChild[gene] = 1;
    }

    let writeIdx = (b + 1) % n;
    for (let offset = 0; offset < n; offset++) {
        const readIdx = (b + 1 + offset) % n;
        const gene = parent2[readIdx];
        if (!inChild[gene]) {
            child[writeIdx] = gene;
            inChild[gene] = 1;
            writeIdx = (writeIdx + 1) % n;
        }
    }

    return child;
}

/**
 * Fast bounded 2-Opt polish helper (used by GA memetic polish option).
 * @param {Array<{x: number, y: number}>} cities
 * @param {number[]} tour
 * @param {number} [maxSwaps=2]
 * @returns {number[]}
 */
export function twoOptPolish(cities, tour, maxSwaps = 2) {
    const n = tour.length;
    const next = tour.slice();
    if (n < 4) return next;
    let swaps = 0;

    for (let i = 0; i < n - 1 && swaps < maxSwaps; i++) {
        const a = cities[next[i]];
        const b = cities[next[i + 1]];
        const ab = calculateDistance(a, b);
        for (let k = i + 2; k < n && swaps < maxSwaps; k++) {
            if (i === 0 && k === n - 1) continue;
            const c = cities[next[k]];
            const d = cities[next[(k + 1) % n]];
            const delta = calculateDistance(a, c) + calculateDistance(b, d) - ab - calculateDistance(c, d);
            if (delta < -1e-9) {
                let lo = i + 1;
                let hi = k;
                while (lo < hi) {
                    const tmp = next[lo];
                    next[lo] = next[hi];
                    next[hi] = tmp;
                    lo++;
                    hi--;
                }
                swaps++;
                break;
            }
        }
    }
    return next;
}

/* ============================================================================
 * Solver 1: Simulated Annealing (with Metropolis toggle & operator flags)
 * ============================================================================ */

export class SimulatedAnnealingSolver {
    /**
     * @param {Array<{id: number, x: number, y: number}>} cities
     * @param {object} [options]
     */
    constructor(cities, options = {}) {
        this.cities = cities;
        this.initialTemp = options.initialTemp ?? 450;
        this.coolingRate = options.coolingRate ?? 0.9975;
        this.minTemp = options.minTemp ?? 0.05;
        this.useMetropolis = options.useMetropolis ?? true;
        this.operators = {
            swap: options.operators?.swap ?? true,
            reverse: options.operators?.reverse ?? true,
            splice: options.operators?.splice ?? true,
            shuffle: options.operators?.shuffle ?? false
        };
        this.rng = options.rng ?? Math.random;
        this.historyInterval = options.historyInterval ?? 10;
        this.maxHistory = options.maxHistory ?? 600;
        this.reset(options.initialTour ?? null);
    }

    reset(initialTour = null) {
        const n = this.cities.length;
        this.currentTour = initialTour && isValidTour(initialTour, n)
            ? initialTour.slice()
            : generateRandomTour(n, this.rng);
        this.bestTour = this.currentTour.slice();
        this.currentDistance = calculateTotalDistance(this.cities, this.currentTour);
        this.bestDistance = this.currentDistance;
        this.initialDistance = this.currentDistance;
        this.temperature = this.initialTemp;
        this.iteration = 0;
        this.acceptedMoves = 0;
        this.uphillAccepted = 0;
        this.totalMoves = 0;
        this.finished = n < 3;
        this.operatorCounts = { swap: 0, reverse: 0, splice: 0, shuffle: 0 };
        this.history = [{
            iter: 0,
            best: this.bestDistance,
            current: this.currentDistance,
            temp: this.temperature
        }];
    }

    recalculateDistances() {
        this.currentDistance = calculateTotalDistance(this.cities, this.currentTour);
        this.bestDistance = calculateTotalDistance(this.cities, this.bestTour);
        if (this.currentDistance < this.bestDistance) {
            this.bestTour = this.currentTour.slice();
            this.bestDistance = this.currentDistance;
        }
    }

    updateCities(newCities) {
        this.cities = newCities;
        const n = newCities.length;
        const tourLen = this.currentTour.length;
        if (n > tourLen) {
            for (let i = tourLen; i < n; i++) {
                this.currentTour.push(i);
                if (this.bestTour.length <= i) this.bestTour.push(i);
            }
            if (this.finished) {
                this.temperature = Math.max(this.temperature, this.initialTemp * 0.25);
                this.finished = false;
            }
        } else if (n < tourLen) {
            this.reset();
            return;
        }
        this.recalculateDistances();
    }

    _pushHistory() {
        this.history.push({
            iter: this.iteration,
            best: this.bestDistance,
            current: this.currentDistance,
            temp: this.temperature
        });
        if (this.history.length > this.maxHistory) {
            // Downsample evenly by dropping every second older point
            const compact = [];
            for (let i = 0; i < this.history.length; i += 2) {
                compact.push(this.history[i]);
            }
            if (compact[compact.length - 1] !== this.history[this.history.length - 1]) {
                compact.push(this.history[this.history.length - 1]);
            }
            this.history = compact;
            this.historyInterval = Math.min(200, this.historyInterval * 2);
        }
    }

    /**
     * Advances the annealing schedule by up to `count` iterations.
     * @param {number} [count=1]
     */
    step(count = 1) {
        if (this.finished || this.cities.length < 3) return;

        for (let s = 0; s < count; s++) {
            if (this.temperature <= this.minTemp) {
                this.finished = true;
                this.currentTour = this.bestTour.slice();
                this.currentDistance = this.bestDistance;
                this._pushHistory();
                break;
            }

            const { tour: candidate, op } = getNeighborWithMeta(this.currentTour, this.operators, this.rng);
            const candidateDist = calculateTotalDistance(this.cities, candidate);
            const dE = candidateDist - this.currentDistance;

            this.totalMoves++;
            this.iteration++;

            let accept = false;
            if (dE < 0) {
                accept = true;
            } else if (this.useMetropolis && dE > 0 && this.temperature > 0) {
                const prob = Math.exp(-dE / this.temperature);
                if (this.rng() < prob) {
                    accept = true;
                    this.uphillAccepted++;
                }
            }

            if (accept) {
                this.currentTour = candidate;
                this.currentDistance = candidateDist;
                this.acceptedMoves++;
                if (this.operatorCounts[op] !== undefined) {
                    this.operatorCounts[op]++;
                }
                if (candidateDist < this.bestDistance) {
                    this.bestTour = candidate.slice();
                    this.bestDistance = candidateDist;
                }
            }

            this.temperature *= this.coolingRate;

            if (this.iteration % this.historyInterval === 0) {
                this._pushHistory();
            }
        }
    }
}

/* ============================================================================
 * Solver 2: Genetic Algorithm (OX1 Crossover + Tournament Selection + Elitism)
 * ============================================================================ */

export class GeneticAlgorithmSolver {
    /**
     * @param {Array<{id: number, x: number, y: number}>} cities
     * @param {object} [options]
     */
    constructor(cities, options = {}) {
        this.cities = cities;
        this.populationSize = Math.max(4, Math.floor(options.populationSize ?? 80));
        this.crossoverRate = options.crossoverRate ?? 0.85;
        this.mutationRate = options.mutationRate ?? 0.25;
        this.elitismCount = Math.max(0, Math.min(this.populationSize, options.elitismCount ?? 2));
        this.tournamentSize = Math.max(2, Math.min(this.populationSize, options.tournamentSize ?? 4));
        this.memeticPolish = options.memeticPolish ?? false;
        this.stagnationLimit = Math.max(0, Math.floor(options.stagnationLimit ?? 120));
        this.minImprovement = Math.max(0, Number(options.minImprovement ?? 0.05));
        this.maxGenerations = Math.max(0, Math.floor(options.maxGenerations ?? 3000));
        this.operators = {
            swap: options.operators?.swap ?? true,
            reverse: options.operators?.reverse ?? true,
            splice: options.operators?.splice ?? true,
            shuffle: options.operators?.shuffle ?? false
        };
        this.rng = options.rng ?? Math.random;
        this.maxHistory = options.maxHistory ?? 600;
        this.reset(options.initialTour ?? null);
    }

    reset(initialTour = null) {
        const n = this.cities.length;
        this.generation = 0;
        this.stagnantGenerations = 0;
        this.converged = n < 3;
        this.finished = this.converged;
        this.stopReason = this.converged ? 'trivial' : null;
        this.population = [];
        for (let i = 0; i < this.populationSize; i++) {
            const tour = (i === 0 && initialTour && isValidTour(initialTour, n))
                ? initialTour.slice()
                : generateRandomTour(n, this.rng);
            this.population.push({
                tour,
                distance: calculateTotalDistance(this.cities, tour)
            });
        }
        this._sortAndSyncStats();
        this.initialDistance = this.bestDistance;
        this.lastSignificantBest = this.bestDistance;
        this.history = [{
            gen: 0,
            iter: 0,
            best: this.bestDistance,
            avg: this.avgDistance
        }];
    }

    _sortAndSyncStats() {
        this.population.sort((a, b) => a.distance - b.distance);
        const best = this.population[0];
        this.bestTour = best.tour.slice();
        this.bestDistance = best.distance;
        this.currentTour = this.bestTour;
        this.currentDistance = this.bestDistance;

        let sum = 0;
        for (let i = 0; i < this.population.length; i++) {
            sum += this.population[i].distance;
        }
        this.avgDistance = sum / this.population.length;
    }

    recalculateDistances() {
        for (let i = 0; i < this.population.length; i++) {
            this.population[i].distance = calculateTotalDistance(this.cities, this.population[i].tour);
        }
        this._sortAndSyncStats();
        this.lastSignificantBest = this.bestDistance;
        this.stagnantGenerations = 0;
        this.converged = this.cities.length < 3;
        this.finished = this.converged;
        this.stopReason = this.converged ? 'trivial' : null;
    }

    updateCities(newCities) {
        this.cities = newCities;
        const n = newCities.length;
        const tourLen = this.population[0]?.tour.length ?? 0;
        if (n > tourLen) {
            for (let i = 0; i < this.population.length; i++) {
                for (let c = this.population[i].tour.length; c < n; c++) {
                    this.population[i].tour.push(c);
                }
            }
            this.recalculateDistances();
        } else if (n < tourLen) {
            this.reset();
        } else {
            this.recalculateDistances();
        }
    }

    _tournamentSelect() {
        const popLen = this.population.length;
        const k = Math.min(this.tournamentSize, popLen);
        let winner = this.population[Math.floor(this.rng() * popLen)];
        for (let i = 1; i < k; i++) {
            const contender = this.population[Math.floor(this.rng() * popLen)];
            if (contender.distance < winner.distance) {
                winner = contender;
            }
        }
        return winner;
    }

    /**
     * Evolves the population by `count` generations, stopping early once
     * `stagnantGenerations >= stagnationLimit` (no improvement >= `minImprovement`)
     * or `generation >= maxGenerations`.
     * @param {number} [count=1]
     */
    step(count = 1) {
        if (this.cities.length < 3 || this.finished) return;
        const elites = Math.max(0, Math.min(this.populationSize, this.elitismCount));

        for (let g = 0; g < count; g++) {
            if (this.finished) break;
            const nextPop = [];

            // 1. Elitism: carry forward top elites verbatim
            for (let e = 0; e < elites; e++) {
                const elite = this.population[e];
                nextPop.push({
                    tour: elite.tour.slice(),
                    distance: elite.distance
                });
            }

            // 2. Selection + OX1 Crossover + Mutation (+ optional 2-Opt memetic polish)
            while (nextPop.length < this.populationSize) {
                const p1 = this._tournamentSelect();
                let childTour;
                if (this.rng() < this.crossoverRate) {
                    const p2 = this._tournamentSelect();
                    childTour = ox1Crossover(p1.tour, p2.tour, this.rng);
                } else {
                    childTour = p1.tour.slice();
                }

                if (this.rng() < this.mutationRate) {
                    childTour = getNeighbor(childTour, this.operators, this.rng);
                }

                if (this.memeticPolish) {
                    childTour = twoOptPolish(this.cities, childTour, 2);
                }

                nextPop.push({
                    tour: childTour,
                    distance: calculateTotalDistance(this.cities, childTour)
                });
            }

            this.population = nextPop;
            this.generation++;
            this._sortAndSyncStats();

            // Early stopping / stagnation patience check
            if (this.bestDistance <= this.lastSignificantBest - this.minImprovement) {
                this.lastSignificantBest = this.bestDistance;
                this.stagnantGenerations = 0;
            } else {
                this.stagnantGenerations++;
            }

            if (this.stagnationLimit > 0 && this.stagnantGenerations >= this.stagnationLimit) {
                this.converged = true;
                this.finished = true;
                this.stopReason = 'stagnation';
            } else if (this.maxGenerations > 0 && this.generation >= this.maxGenerations) {
                this.finished = true;
                this.stopReason = 'max-generations';
            }

            this.history.push({
                gen: this.generation,
                iter: this.generation,
                best: this.bestDistance,
                avg: this.avgDistance
            });
            if (this.history.length > this.maxHistory) {
                const compact = [];
                for (let i = 0; i < this.history.length; i += 2) {
                    compact.push(this.history[i]);
                }
                if (compact[compact.length - 1] !== this.history[this.history.length - 1]) {
                    compact.push(this.history[this.history.length - 1]);
                }
                this.history = compact;
            }
        }
    }
}

/* ============================================================================
 * Solver 3: Deterministic 2-Opt Local Search Baseline
 * ============================================================================ */

export class TwoOptSolver {
    /**
     * @param {Array<{id: number, x: number, y: number}>} cities
     * @param {object} [options]
     */
    constructor(cities, options = {}) {
        this.cities = cities;
        this.strategy = options.strategy ?? 'first'; // 'first' | 'steepest'
        this.rng = options.rng ?? Math.random;
        this.maxHistory = options.maxHistory ?? 600;
        this.reset(options.initialTour ?? null);
    }

    reset(initialTour = null) {
        const n = this.cities.length;
        this.currentTour = initialTour && isValidTour(initialTour, n)
            ? initialTour.slice()
            : generateRandomTour(n, this.rng);
        this.bestTour = this.currentTour.slice();
        this.currentDistance = calculateTotalDistance(this.cities, this.currentTour);
        this.bestDistance = this.currentDistance;
        this.initialDistance = this.currentDistance;
        this.iteration = 0;
        this.swapsPerformed = 0;
        this.converged = n < 4;
        this.finished = this.converged;
        this.history = [{
            iter: 0,
            best: this.bestDistance,
            current: this.currentDistance
        }];
    }

    recalculateDistances() {
        this.currentDistance = calculateTotalDistance(this.cities, this.currentTour);
        this.bestTour = this.currentTour.slice();
        this.bestDistance = this.currentDistance;
        this.converged = this.cities.length < 4;
        this.finished = this.converged;
    }

    updateCities(newCities) {
        this.cities = newCities;
        const n = newCities.length;
        const tourLen = this.currentTour.length;
        if (n > tourLen) {
            for (let i = tourLen; i < n; i++) {
                this.currentTour.push(i);
            }
            this.recalculateDistances();
        } else if (n < tourLen) {
            this.reset();
        } else {
            this.recalculateDistances();
        }
    }

    /**
     * Performs up to `count` improving 2-Opt reversals.
     * @param {number} [count=1]
     */
    step(count = 1) {
        if (this.finished || this.cities.length < 4) return;
        const n = this.cities.length;

        for (let s = 0; s < count; s++) {
            let bestI = -1;
            let bestK = -1;
            let bestDelta = -1e-9;

            outer:
            for (let i = 0; i < n - 1; i++) {
                const a = this.cities[this.currentTour[i]];
                const b = this.cities[this.currentTour[i + 1]];
                const ab = calculateDistance(a, b);
                for (let k = i + 2; k < n; k++) {
                    if (i === 0 && k === n - 1) continue;
                    const c = this.cities[this.currentTour[k]];
                    const d = this.cities[this.currentTour[(k + 1) % n]];
                    const delta = calculateDistance(a, c) + calculateDistance(b, d) - ab - calculateDistance(c, d);
                    if (delta < bestDelta) {
                        bestDelta = delta;
                        bestI = i;
                        bestK = k;
                        if (this.strategy === 'first') break outer;
                    }
                }
            }

            if (bestI !== -1) {
                let lo = bestI + 1;
                let hi = bestK;
                while (lo < hi) {
                    const tmp = this.currentTour[lo];
                    this.currentTour[lo] = this.currentTour[hi];
                    this.currentTour[hi] = tmp;
                    lo++;
                    hi--;
                }
                this.currentDistance = calculateTotalDistance(this.cities, this.currentTour);
                this.bestTour = this.currentTour.slice();
                this.bestDistance = this.currentDistance;
                this.swapsPerformed++;
                this.iteration++;
                this.history.push({
                    iter: this.iteration,
                    best: this.bestDistance,
                    current: this.currentDistance
                });
                if (this.history.length > this.maxHistory) {
                    this.history.shift();
                }
            } else {
                this.converged = true;
                this.finished = true;
                break;
            }
        }
    }
}
