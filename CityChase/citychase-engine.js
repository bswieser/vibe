/**
 * @file CityChase/citychase-engine.js
 * @description Pure, zero-DOM game engine and Genetic Algorithm path planner for CityChase.
 */

export const DEFAULT_CONFIG = Object.freeze({
    width: 800,
    height: 600,
    cityRadius: 14,
    clickHitRadius: 18,
    minCityDistanceMultiplier: 6,
    playerColor: '#3b82f6',
    aiColor: '#ef4444',
    neutralColor: '#94a3b8',
    playerSpeed: 2,
    baseAiSpeed: 1.5,
    aiSpeedPerLevel: 0.1,
    initialCities: 12,
    citiesPerLevelAddition: 2,
    maxCities: 48,
    lineWidth: 3,
    countdownSeconds: 5,
    gaPopulationSize: 80,
    gaMutationRate: 0.2,
    gaMaxGenerations: 45,
    gaTournamentSize: 5
});

/**
 * Mulberry32 deterministic PRNG.
 * @param {number} seed
 * @returns {() => number}
 */
export function createSeededRng(seed = 4242) {
    let a = seed >>> 0;
    return function nextRandom() {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Strict open-segment intersection test.
 * Returns true iff segments (x1,y1)-(x2,y2) and (x3,y3)-(x4,y4) cross strictly in their interiors,
 * allowing paths to meet cleanly at shared city center endpoints without false positives.
 */
export function lineIntersect(x1, y1, x2, y2, x3, y3, x4, y4, eps = 1e-4) {
    const dx1 = x2 - x1;
    const dy1 = y2 - y1;
    const dx2 = x4 - x3;
    const dy2 = y4 - y3;

    if (Math.abs(dx1) < eps && Math.abs(dy1) < eps) return false;
    if (Math.abs(dx2) < eps && Math.abs(dy2) < eps) return false;

    const denominator = dx1 * dy2 - dy1 * dx2;
    if (Math.abs(denominator) < 1e-10) return false;

    const rx = x3 - x1;
    const ry = y3 - y1;
    const t = (rx * dy2 - ry * dx2) / denominator;
    const u = (rx * dy1 - ry * dx1) / denominator;

    return t > eps && t < 1 - eps && u > eps && u < 1 - eps;
}

export class City {
    constructor(id, x, y, neutralColor = DEFAULT_CONFIG.neutralColor) {
        this.id = id;
        this.x = x;
        this.y = y;
        this.owner = null; // null | 'player' | 'ai'
        this.color = neutralColor;
    }
}

export class Runner {
    constructor(role, x, y, color, speed) {
        this.role = role; // 'player' | 'ai'
        this.x = x;
        this.y = y;
        this.color = color;
        this.speed = speed;
        this.targetCity = null;
        this.path = []; // Points along active movement leg
        this.currentLineSegments = []; // Active movement segments
        this.ownedCities = 1;
    }

    setTarget(city) {
        if (!city) {
            this.targetCity = null;
            return;
        }
        this.targetCity = city;
        this.path = [{ x: this.x, y: this.y }];
        this.currentLineSegments = [];
    }

    /**
     * Advances runner toward targetCity by speed * dtScale.
     * Returns { moved, segment, arrivedCity } without mutating permanent lines yet,
     * so collision detection can check the final arriving step first!
     */
    advance(dtScale) {
        if (!this.targetCity) {
            return { moved: false, segment: null, arrivedCity: null };
        }

        const dx = this.targetCity.x - this.x;
        const dy = this.targetCity.y - this.y;
        const distance = Math.hypot(dx, dy);

        if (!Number.isFinite(distance)) {
            this.targetCity = null;
            return { moved: false, segment: null, arrivedCity: null };
        }

        const stepDist = this.speed * dtScale;
        const oldX = this.x;
        const oldY = this.y;

        if (distance <= stepDist || distance < 0.001) {
            this.x = this.targetCity.x;
            this.y = this.targetCity.y;
            const last = this.path[this.path.length - 1];
            if (!last || last.x !== this.x || last.y !== this.y) {
                this.path.push({ x: this.x, y: this.y });
            }
            const segment =
                Math.hypot(this.x - oldX, this.y - oldY) > 1e-6
                    ? { x1: oldX, y1: oldY, x2: this.x, y2: this.y, ownerColor: this.color, owner: this.role }
                    : null;
            if (segment) this.currentLineSegments.push(segment);
            return { moved: true, segment, arrivedCity: this.targetCity };
        }

        const ratio = stepDist / distance;
        const newX = this.x + dx * ratio;
        const newY = this.y + dy * ratio;

        const segment = { x1: oldX, y1: oldY, x2: newX, y2: newY, ownerColor: this.color, owner: this.role };
        this.currentLineSegments.push(segment);
        this.x = newX;
        this.y = newY;
        this.path.push({ x: newX, y: newY });

        return { moved: true, segment, arrivedCity: null };
    }
}

/**
 * Pure Genetic Algorithm path planner using Order Crossover (OX1), tournament selection,
 * elitism, swap mutation, and direct segment-intersection checks.
 */
export class GeneticPathPlanner {
    constructor(config = DEFAULT_CONFIG, rng = Math.random) {
        this.populationSize = config.gaPopulationSize;
        this.mutationRate = config.gaMutationRate;
        this.maxGenerations = config.gaMaxGenerations;
        this.tournamentSize = config.gaTournamentSize;
        this.rng = rng;
    }

    initializePopulation(numCities) {
        const population = [];
        for (let i = 0; i < this.populationSize; i++) {
            const chromosome = Array.from({ length: numCities }, (_, idx) => idx);
            for (let k = chromosome.length - 1; k > 0; k--) {
                const j = Math.floor(this.rng() * (k + 1));
                [chromosome[k], chromosome[j]] = [chromosome[j], chromosome[k]];
            }
            population.push(chromosome);
        }
        return population;
    }

    /**
     * Evaluates total path distance; returns Infinity if any leg crosses existingLines
     * or any earlier leg in the candidate tour.
     */
    calculateFitness(startPos, chromosome, availableCities, existingLines) {
        if (!chromosome || chromosome.length === 0) return Infinity;

        let totalDistance = 0;
        let currentX = startPos.x;
        let currentY = startPos.y;
        const plannedEdges = [];

        for (let i = 0; i < chromosome.length; i++) {
            const targetCity = availableCities[chromosome[i]];
            if (!targetCity) return Infinity;

            const dx = targetCity.x - currentX;
            const dy = targetCity.y - currentY;
            const dist = Math.hypot(dx, dy);
            if (dist === 0 && i > 0) return Infinity;

            // Direct straight-line check against permanent lines
            for (let e = 0; e < existingLines.length; e++) {
                const line = existingLines[e];
                if (lineIntersect(currentX, currentY, targetCity.x, targetCity.y, line.x1, line.y1, line.x2, line.y2)) {
                    return Infinity;
                }
            }

            // Self-intersection check against earlier legs in this candidate tour
            for (let p = 0; p < plannedEdges.length; p++) {
                const edge = plannedEdges[p];
                if (lineIntersect(currentX, currentY, targetCity.x, targetCity.y, edge.x1, edge.y1, edge.x2, edge.y2)) {
                    return Infinity;
                }
            }

            plannedEdges.push({ x1: currentX, y1: currentY, x2: targetCity.x, y2: targetCity.y });
            totalDistance += dist;
            currentX = targetCity.x;
            currentY = targetCity.y;
        }

        return totalDistance;
    }

    selectParents(population, fitnessScores) {
        const selected = [];
        for (let i = 0; i < this.populationSize; i++) {
            let bestIndex = -1;
            let bestFitness = Infinity;
            for (let t = 0; t < this.tournamentSize; t++) {
                const idx = Math.floor(this.rng() * population.length);
                if (fitnessScores[idx] < bestFitness) {
                    bestFitness = fitnessScores[idx];
                    bestIndex = idx;
                }
            }
            if (bestIndex !== -1) {
                selected.push(population[bestIndex]);
            }
        }
        return selected;
    }

    crossover(parent1, parent2) {
        const len = parent1.length;
        if (len === 0 || parent2.length !== len) return [[], []];
        if (len === 1) return [[parent1[0]], [parent2[0]]];

        const a = Math.floor(this.rng() * len);
        const b = Math.floor(this.rng() * len);
        const [s, e] = a <= b ? [a, b] : [b, a];

        const child1 = new Array(len).fill(-1);
        const child2 = new Array(len).fill(-1);
        const used1 = new Set();
        const used2 = new Set();

        for (let i = s; i <= e; i++) {
            child1[i] = parent1[i];
            used1.add(parent1[i]);
            child2[i] = parent2[i];
            used2.add(parent2[i]);
        }

        let idx1 = (e + 1) % len;
        let idx2 = (e + 1) % len;

        for (let i = 0; i < len; i++) {
            const g2 = parent2[(e + 1 + i) % len];
            if (!used1.has(g2)) {
                while (child1[idx1] !== -1) idx1 = (idx1 + 1) % len;
                child1[idx1] = g2;
                used1.add(g2);
            }
            const g1 = parent1[(e + 1 + i) % len];
            if (!used2.has(g1)) {
                while (child2[idx2] !== -1) idx2 = (idx2 + 1) % len;
                child2[idx2] = g1;
                used2.add(g1);
            }
        }

        return [child1, child2];
    }

    mutate(chromosome) {
        if (chromosome.length > 1 && this.rng() < this.mutationRate) {
            const i1 = Math.floor(this.rng() * chromosome.length);
            let i2 = Math.floor(this.rng() * chromosome.length);
            while (i2 === i1) {
                i2 = Math.floor(this.rng() * chromosome.length);
            }
            [chromosome[i1], chromosome[i2]] = [chromosome[i2], chromosome[i1]];
        }
        return chromosome;
    }

    /**
     * Plans a collision-free multi-city tour over neutralCities, falling back to
     * the closest directly reachable city if no complete tour is collision-free.
     * @returns {City[]}
     */
    planPath(startPos, neutralCities, existingLines) {
        if (neutralCities.length === 0) return [];
        if (neutralCities.length === 1) {
            const only = neutralCities[0];
            return this.isDirectPathClear(startPos, only, existingLines) ? [only] : [];
        }

        let population = this.initializePopulation(neutralCities.length);
        let bestChromosome = null;
        let bestFitness = Infinity;

        for (let gen = 0; gen < this.maxGenerations; gen++) {
            const fitnessScores = population.map(chrom =>
                this.calculateFitness(startPos, chrom, neutralCities, existingLines)
            );

            for (let i = 0; i < population.length; i++) {
                if (fitnessScores[i] < bestFitness) {
                    bestFitness = fitnessScores[i];
                    bestChromosome = population[i].slice();
                }
            }

            const selected = this.selectParents(population, fitnessScores);
            if (selected.length < this.populationSize / 2) {
                population = this.initializePopulation(neutralCities.length);
                if (bestChromosome) population[0] = bestChromosome.slice();
                continue;
            }

            const nextPop = [];
            // Elitism: preserve best known valid tour
            if (bestChromosome) nextPop.push(bestChromosome.slice());

            for (let k = 0; k < selected.length && nextPop.length < this.populationSize; k += 2) {
                if (selected[k + 1]) {
                    const [c1, c2] = this.crossover(selected[k], selected[k + 1]);
                    nextPop.push(this.mutate(c1));
                    if (nextPop.length < this.populationSize) nextPop.push(this.mutate(c2));
                } else {
                    nextPop.push(selected[k].slice());
                }
            }
            population = nextPop;
        }

        if (bestChromosome && Number.isFinite(bestFitness)) {
            return bestChromosome.map(idx => neutralCities[idx]);
        }

        // Fallback: closest neutral city reachable without crossing existing lines
        const fallback = this.findClosestValidTarget(startPos, neutralCities, existingLines);
        return fallback ? [fallback] : [];
    }

    isDirectPathClear(startPos, city, existingLines) {
        for (let i = 0; i < existingLines.length; i++) {
            const l = existingLines[i];
            if (lineIntersect(startPos.x, startPos.y, city.x, city.y, l.x1, l.y1, l.x2, l.y2)) {
                return false;
            }
        }
        return true;
    }

    findClosestValidTarget(startPos, neutralCities, existingLines) {
        let bestCity = null;
        let minDist = Infinity;

        for (const city of neutralCities) {
            if (!this.isDirectPathClear(startPos, city, existingLines)) continue;
            const d = Math.hypot(city.x - startPos.x, city.y - startPos.y);
            if (d < minDist) {
                minDist = d;
                bestCity = city;
            }
        }
        return bestCity;
    }
}

export class CityChaseEngine {
    constructor(options = {}) {
        this.config = { ...DEFAULT_CONFIG, ...(options.config || {}) };
        this.seed = options.seed ?? null;
        this.rng = this.seed !== null ? createSeededRng(this.seed) : (options.rng || Math.random);
        this.planner = new GeneticPathPlanner(this.config, this.rng);

        this.level = 1;
        this.phase = 'countdown'; // 'countdown' | 'playing' | 'ended'
        this.paused = false;
        this.outcome = null; // 'win' | 'loss' | 'draw' | null
        this.endReason = '';
        this.message = '';
        this.countdownRemainingMs = 0;

        this.cities = [];
        this.player = null;
        this.ai = null;
        this.aiPlannedPath = [];
        this.aiPathIndex = 0;
        this.aiTrapped = false;
        this.playerTrapped = false;

        this.playerLines = [];
        this.aiLines = [];
        this.allLines = [];

        this.resetGame(options);
    }

    resetGame(options = {}) {
        if (options.seed !== undefined && options.seed !== null) {
            this.seed = options.seed;
            this.rng = createSeededRng(this.seed);
            this.planner = new GeneticPathPlanner(this.config, this.rng);
        }
        this.level = options.level ?? 1;
        this._setupLevel(options);
    }

    nextLevel(options = {}) {
        this.level += 1;
        this._setupLevel(options);
    }

    retryLevel(options = {}) {
        this._setupLevel(options);
    }

    setPaused(paused) {
        if (this.phase === 'ended') {
            this.paused = false;
            return this.paused;
        }
        this.paused = Boolean(paused);
        return this.paused;
    }

    togglePause() {
        return this.setPaused(!this.paused);
    }

    _setupLevel(options = {}) {
        this.cities = [];
        this.playerLines = [];
        this.aiLines = [];
        this.allLines = [];
        this.aiPlannedPath = [];
        this.aiPathIndex = 0;
        this.aiTrapped = false;
        this.playerTrapped = false;
        this.paused = false;
        this.outcome = null;
        this.endReason = '';

        const rawNumCities =
            this.config.initialCities + this.config.citiesPerLevelAddition * (this.level - 1);
        const numCities =
            options.numCities ?? Math.min(rawNumCities, this.config.maxCities ?? 48);

        if (options.customCities) {
            this.cities = options.customCities.map((c, idx) => new City(c.id ?? `c${idx}`, c.x, c.y, this.config.neutralColor));
        } else {
            this._generateCities(numCities);
        }

        this._placeRunners(options.playerStartIndex, options.aiStartIndex);

        if (options.skipCountdown) {
            this.phase = 'playing';
            this.countdownRemainingMs = 0;
            this.message = 'GO!';
            this.planAiRoute();
        } else {
            this.phase = 'countdown';
            this.countdownRemainingMs = this.config.countdownSeconds * 1000;
            this.message = `Level ${this.level} starts in ${this.config.countdownSeconds}...`;
        }
    }

    _generateCities(numCities) {
        const { width, height, cityRadius, minCityDistanceMultiplier } = this.config;
        const margin = cityRadius * 2.5;
        const floorMultiplier = 2.3;
        let currentMultiplier = minCityDistanceMultiplier;
        const maxAttemptsPerScale = 400;

        for (let i = 0; i < numCities; i++) {
            let placed = false;
            let multiplier = currentMultiplier;

            while (!placed) {
                const minDist = cityRadius * Math.max(floorMultiplier, multiplier);
                for (let attempt = 0; attempt < maxAttemptsPerScale; attempt++) {
                    const x = this.rng() * (width - margin * 2) + margin;
                    const y = this.rng() * (height - margin * 2) + margin;

                    let ok = true;
                    for (let j = 0; j < this.cities.length; j++) {
                        if (Math.hypot(this.cities[j].x - x, this.cities[j].y - y) < minDist) {
                            ok = false;
                            break;
                        }
                    }
                    if (ok) {
                        this.cities.push(new City(`city-${i + 1}`, x, y, this.config.neutralColor));
                        placed = true;
                        currentMultiplier = multiplier;
                        break;
                    }
                }

                if (!placed) {
                    if (multiplier <= floorMultiplier + 1e-6) break;
                    multiplier = Math.max(floorMultiplier, multiplier - 0.4);
                }
            }

            if (!placed) break;
        }
    }

    _placeRunners(playerStartIndex, aiStartIndex) {
        if (this.cities.length < 2) {
            this._endGame('draw', 'Not enough cities generated to start.');
            return;
        }

        const pIdx =
            playerStartIndex !== undefined
                ? playerStartIndex
                : Math.floor(this.rng() * this.cities.length);
        let aIdx =
            aiStartIndex !== undefined
                ? aiStartIndex
                : Math.floor(this.rng() * this.cities.length);
        while (aIdx === pIdx) {
            aIdx = Math.floor(this.rng() * this.cities.length);
        }

        const playerStart = this.cities[pIdx];
        const aiStart = this.cities[aIdx];

        this.player = new Runner('player', playerStart.x, playerStart.y, this.config.playerColor, this.config.playerSpeed);
        playerStart.owner = 'player';
        playerStart.color = this.config.playerColor;
        this.player.ownedCities = 1;

        const aiSpeed = this.config.baseAiSpeed + this.config.aiSpeedPerLevel * (this.level - 1);
        this.ai = new Runner('ai', aiStart.x, aiStart.y, this.config.aiColor, aiSpeed);
        aiStart.owner = 'ai';
        aiStart.color = this.config.aiColor;
        this.ai.ownedCities = 1;
    }

    planAiRoute() {
        if (this.phase !== 'playing' || !this.ai) return null;
        const neutral = this.cities.filter(c => c.owner === null);
        if (neutral.length === 0) {
            this.ai.targetCity = null;
            this.aiPlannedPath = [];
            this.aiPathIndex = 0;
            return null;
        }

        // Consider both permanent lines and player's active trail when planning
        const obstacleLines = this.allLines.concat(this.player ? this.player.currentLineSegments : []);
        const planned = this.planner.planPath({ x: this.ai.x, y: this.ai.y }, neutral, obstacleLines);

        if (planned.length > 0 && planned[0].owner === null) {
            this.aiPlannedPath = planned;
            this.aiPathIndex = 0;
            this.aiTrapped = false;
            this.ai.setTarget(planned[0]);
            return planned[0];
        }

        // Retry against permanent lines only if player's moving trail momentarily blocked
        const fallback = this.planner.findClosestValidTarget({ x: this.ai.x, y: this.ai.y }, neutral, this.allLines);
        if (fallback) {
            this.aiPlannedPath = [fallback];
            this.aiPathIndex = 0;
            this.aiTrapped = false;
            this.ai.setTarget(fallback);
            return fallback;
        }

        const wasTrapped = this.aiTrapped;
        this.aiPlannedPath = [];
        this.aiPathIndex = 0;
        this.ai.targetCity = null;
        this.aiTrapped = true;
        if (!wasTrapped && this.phase === 'playing') {
            this.message = 'AI Trapped! Capture the remaining cities!';
        }
        return null;
    }

    _hasAnyReachableNeutral(runner) {
        if (!runner) return false;
        for (let i = 0; i < this.cities.length; i++) {
            const city = this.cities[i];
            if (city.owner !== null) continue;
            if (this.planner.isDirectPathClear(runner, city, this.allLines)) {
                return true;
            }
        }
        return false;
    }

    findCityAt(x, y) {
        let best = null;
        let bestDist = this.config.clickHitRadius;
        for (const city of this.cities) {
            const d = Math.hypot(city.x - x, city.y - y);
            if (d <= bestDist) {
                bestDist = d;
                best = city;
            }
        }
        return best;
    }

    selectCityAt(x, y) {
        if (this.paused) return { accepted: false, reason: 'paused' };
        if (this.phase !== 'playing' || !this.player || this.player.targetCity) {
            return { accepted: false, reason: 'busy' };
        }
        const city = this.findCityAt(x, y);
        if (!city) return { accepted: false, reason: 'miss' };
        return this.selectCity(city);
    }

    selectCity(city) {
        if (this.paused) return { accepted: false, reason: 'paused' };
        if (this.phase !== 'playing' || !this.player || this.player.targetCity) {
            return { accepted: false, reason: 'busy' };
        }
        if (!city) return { accepted: false, reason: 'invalid' };

        if (city.owner === null) {
            this.player.setTarget(city);
            this.message = 'Moving to city...';
            return { accepted: true, target: city };
        }
        if (city.owner === 'player') {
            this.message = 'You already own this city!';
            return { accepted: false, reason: 'owned' };
        }
        // Entering opponent's city is allowed to start moving (loss occurs on arrival, matching v4/v5)
        this.player.setTarget(city);
        this.message = "Heading toward opponent's city — be careful!";
        return { accepted: true, target: city, warning: 'opponent' };
    }

    _commitSegments(runner) {
        for (const seg of runner.currentLineSegments) {
            this.allLines.push(seg);
            if (runner.role === 'player') this.playerLines.push(seg);
            else this.aiLines.push(seg);
        }
        runner.currentLineSegments = [];
        runner.path = [];
    }

    _checkSegmentVsList(seg, list) {
        for (let i = 0; i < list.length; i++) {
            const other = list[i];
            if (other === seg) continue;
            if (lineIntersect(seg.x1, seg.y1, seg.x2, seg.y2, other.x1, other.y1, other.x2, other.y2)) {
                return true;
            }
        }
        return false;
    }

    _resolveCollisions(playerSeg, aiSeg) {
        let playerCrashed = false;
        let playerReason = '';
        let aiCrashed = false;
        let aiReason = '';

        // 1. Check against all locked-in permanent lines (own and opponent's)
        if (playerSeg && this._checkSegmentVsList(playerSeg, this.allLines)) {
            playerCrashed = true;
            playerReason = 'Player crossed a permanent line!';
        }
        if (aiSeg && this._checkSegmentVsList(aiSeg, this.allLines)) {
            aiCrashed = true;
            aiReason = 'AI crossed a permanent line!';
        }

        // 2. Check against active moving lines (older segments first, then simultaneous)
        if (!playerCrashed && playerSeg && this.ai.currentLineSegments.length > 0) {
            const aiPrior = aiSeg
                ? this.ai.currentLineSegments.slice(0, -1)
                : this.ai.currentLineSegments;
            if (this._checkSegmentVsList(playerSeg, aiPrior)) {
                playerCrashed = true;
                playerReason = "Player crossed AI's moving line!";
            }
        }

        if (!aiCrashed && aiSeg && this.player.currentLineSegments.length > 0) {
            const playerPrior = playerSeg
                ? this.player.currentLineSegments.slice(0, -1)
                : this.player.currentLineSegments;
            if (this._checkSegmentVsList(aiSeg, playerPrior)) {
                aiCrashed = true;
                aiReason = "AI crossed Player's moving line!";
            }
        }

        // Simultaneous crossing of the two newly laid segments this tick
        if (
            !playerCrashed &&
            !aiCrashed &&
            playerSeg &&
            aiSeg &&
            lineIntersect(playerSeg.x1, playerSeg.y1, playerSeg.x2, playerSeg.y2, aiSeg.x1, aiSeg.y1, aiSeg.x2, aiSeg.y2)
        ) {
            this._endGame('draw', 'Head-on line collision!');
            return true;
        }

        if (playerCrashed && aiCrashed) {
            this._endGame('draw', 'Both runners crossed lines simultaneously!');
            return true;
        }
        if (playerCrashed) {
            this._endGame('loss', playerReason);
            return true;
        }
        if (aiCrashed) {
            this._endGame('win', aiReason);
            return true;
        }
        return false;
    }

    _handleArrival(runner, city) {
        if (this.phase !== 'playing') return;

        if (city.owner === null) {
            city.owner = runner.role;
            city.color = runner.color;
            runner.ownedCities += 1;
            this._commitSegments(runner);
            runner.targetCity = null;

            if (runner.role === 'ai') {
                this._advanceAiPlan();
            } else {
                this.message = `Captured city! (${this.player.ownedCities} vs ${this.ai.ownedCities})`;
            }
            return;
        }

        const opponent = runner.role === 'player' ? 'ai' : 'player';
        if (city.owner === opponent) {
            this._commitSegments(runner);
            runner.targetCity = null;
            if (runner.role === 'player') {
                this._endGame('loss', "Player entered opponent's city!");
            } else {
                this._endGame('win', "AI entered Player's city!");
            }
            return;
        }

        // Own city fallback
        this._commitSegments(runner);
        runner.targetCity = null;
    }

    _advanceAiPlan() {
        if (this.aiPlannedPath.length > 0 && this.aiPathIndex < this.aiPlannedPath.length - 1) {
            this.aiPathIndex += 1;
            const nextCity = this.aiPlannedPath[this.aiPathIndex];
            if (nextCity && nextCity.owner === null && this.planner.isDirectPathClear(this.ai, nextCity, this.allLines)) {
                this.ai.setTarget(nextCity);
                return;
            }
        }
        this.planAiRoute();
    }

    _checkEndConditions() {
        if (this.phase !== 'playing') return;
        const neutralCount = this.cities.filter(c => c.owner === null).length;

        if (neutralCount === 0) {
            if (this.player.ownedCities > this.ai.ownedCities) {
                this._endGame('win', `All cities captured! You win ${this.player.ownedCities}–${this.ai.ownedCities}.`);
            } else if (this.ai.ownedCities > this.player.ownedCities) {
                this._endGame('loss', `All cities captured! AI wins ${this.ai.ownedCities}–${this.player.ownedCities}.`);
            } else {
                this._endGame('draw', `All cities captured! Draw at ${this.player.ownedCities}–${this.ai.ownedCities}.`);
            }
            return;
        }

        const playerIdle = !this.player.targetCity;
        const aiIdle = !this.ai.targetCity;
        const playerCanReach = this._hasAnyReachableNeutral(this.player);
        const aiCanReach = this._hasAnyReachableNeutral(this.ai);

        if (aiIdle && !aiCanReach && !this.aiTrapped) {
            this.aiTrapped = true;
            this.message = 'AI Trapped! Capture the remaining cities!';
        }
        if (playerIdle) {
            this.playerTrapped = !playerCanReach;
        }

        if (playerIdle && aiIdle && !playerCanReach && !aiCanReach) {
            if (this.player.ownedCities > this.ai.ownedCities) {
                this._endGame('win', `All remaining cities blocked! Player wins ${this.player.ownedCities}–${this.ai.ownedCities}.`);
            } else if (this.ai.ownedCities > this.player.ownedCities) {
                this._endGame('loss', `All remaining cities blocked! AI wins ${this.ai.ownedCities}–${this.player.ownedCities}.`);
            } else {
                this._endGame('draw', `All remaining cities blocked! Draw at ${this.player.ownedCities}–${this.ai.ownedCities}.`);
            }
        }
    }

    _endGame(outcome, reason) {
        this.phase = 'ended';
        this.paused = false;
        this.outcome = outcome;
        this.endReason = reason;
        if (outcome === 'win') {
            this.message = `${reason} Proceed to Level ${this.level + 1}?`;
        } else if (outcome === 'loss') {
            this.message = `${reason} Game Over!`;
        } else {
            this.message = `${reason} Draw!`;
        }
    }

    /**
     * Advances game state by dtMs milliseconds.
     * @param {number} dtMs
     * @param {{ clamp?: boolean }} [options]
     */
    step(dtMs, options = {}) {
        const clampedDt = options.clamp === false ? Math.max(0, dtMs) : Math.max(0, Math.min(250, dtMs));
        if (this.paused || clampedDt === 0 || this.phase === 'ended') return;

        if (this.phase === 'countdown') {
            this.countdownRemainingMs = Math.max(0, this.countdownRemainingMs - clampedDt);
            if (this.countdownRemainingMs > 0) {
                const secs = Math.ceil(this.countdownRemainingMs / 1000);
                this.message = `Level ${this.level} starts in ${secs}...`;
            } else {
                this.phase = 'playing';
                this.message = 'GO!';
                this.planAiRoute();
            }
            return;
        }

        const dtScale = clampedDt / (1000 / 60);
        const pStep = this.player.advance(dtScale);
        const aStep = this.ai.advance(dtScale);

        // Check line collisions BEFORE arrival commits/clears currentLineSegments!
        if (this._resolveCollisions(pStep.segment, aStep.segment)) {
            return;
        }

        // Resolve city arrivals (if both arrive at the same neutral city on the exact same tick, faster/closer tie-break)
        if (pStep.arrivedCity && aStep.arrivedCity && pStep.arrivedCity === aStep.arrivedCity) {
            // Player wins exact same-frame tie, AI then sees it as player-owned -> AI loses
            this._handleArrival(this.player, pStep.arrivedCity);
            if (this.phase === 'playing') {
                this._handleArrival(this.ai, aStep.arrivedCity);
            }
        } else {
            if (pStep.arrivedCity) this._handleArrival(this.player, pStep.arrivedCity);
            if (this.phase === 'playing' && aStep.arrivedCity) this._handleArrival(this.ai, aStep.arrivedCity);
        }

        // If AI had no target (e.g., player finished moving), check if it should re-plan
        if (this.phase === 'playing' && !this.ai.targetCity && !this.aiTrapped) {
            this.planAiRoute();
        }

        this._checkEndConditions();
    }

    getSnapshot() {
        return {
            level: this.level,
            phase: this.phase,
            paused: this.paused,
            outcome: this.outcome,
            endReason: this.endReason,
            message: this.message,
            countdownRemainingMs: this.countdownRemainingMs,
            playerCities: this.player ? this.player.ownedCities : 0,
            aiCities: this.ai ? this.ai.ownedCities : 0,
            neutralCities: this.cities.filter(c => c.owner === null).length,
            totalCities: this.cities.length,
            aiSpeed: this.ai ? this.ai.speed : 0,
            aiTrapped: this.aiTrapped,
            playerTrapped: this.playerTrapped,
            playerMoving: Boolean(this.player?.targetCity),
            aiMoving: Boolean(this.ai?.targetCity),
            permanentLineCount: this.allLines.length
        };
    }
}
