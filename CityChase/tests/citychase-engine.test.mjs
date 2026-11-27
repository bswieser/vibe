import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    lineIntersect,
    GeneticPathPlanner,
    CityChaseEngine,
    createSeededRng
} from '../citychase-engine.js';

describe('CityChase geometry (lineIntersect)', () => {
    it('detects strict interior crossings', () => {
        assert.equal(lineIntersect(0, 0, 10, 10, 0, 10, 10, 0), true);
        assert.equal(lineIntersect(0, 5, 10, 5, 5, 0, 5, 10), true);
    });

    it('returns false for non-crossing, parallel, degenerate, and shared-endpoint segments', () => {
        // Shared endpoint at (5,5) — must NOT trigger false crossing at city centers
        assert.equal(lineIntersect(0, 0, 5, 5, 5, 5, 10, 0), false);
        // Parallel segments
        assert.equal(lineIntersect(0, 0, 10, 0, 0, 5, 10, 5), false);
        // Degenerate segment
        assert.equal(lineIntersect(5, 5, 5, 5, 0, 0, 10, 10), false);
        // Disjoint segments
        assert.equal(lineIntersect(0, 0, 4, 0, 6, -2, 6, 2), false);
    });
});

describe('CityChaseEngine setup, countdown & progression', () => {
    it('generates well-spaced cities and scales count and AI speed across levels', () => {
        const engine = new CityChaseEngine({ seed: 101 });
        assert.equal(engine.level, 1);
        assert.equal(engine.cities.length, 12);
        assert.equal(engine.phase, 'countdown');
        assert.equal(engine.ai.speed, 1.5);

        // Verify minimum pairwise city spacing
        const minDist = engine.config.cityRadius * engine.config.minCityDistanceMultiplier;
        for (let i = 0; i < engine.cities.length; i++) {
            for (let j = i + 1; j < engine.cities.length; j++) {
                const d = Math.hypot(
                    engine.cities[i].x - engine.cities[j].x,
                    engine.cities[i].y - engine.cities[j].y
                );
                assert.ok(d >= minDist - 1e-6, `Cities ${i} and ${j} too close: ${d}`);
            }
        }

        engine.nextLevel();
        assert.equal(engine.level, 2);
        assert.equal(engine.cities.length, 14);
        assert.ok(Math.abs(engine.ai.speed - 1.6) < 1e-9);
    });

    it('transitions from countdown to playing after 5000ms and starts AI planning', () => {
        const engine = new CityChaseEngine({ seed: 202 });
        engine.step(2000, { clamp: false });
        assert.equal(engine.phase, 'countdown');
        assert.match(engine.message, /3/);

        engine.step(3000, { clamp: false });
        assert.equal(engine.phase, 'playing');
        assert.ok(engine.ai.targetCity !== null, 'AI should pick a target city immediately when play begins');
    });
});

describe('CityChaseEngine movement, captures & collision rules', () => {
    it('captures neutral city on arrival and locks trail into permanent lines', () => {
        const engine = new CityChaseEngine({
            seed: 1,
            skipCountdown: true,
            customCities: [
                { id: 'p0', x: 100, y: 100 },
                { id: 'a0', x: 700, y: 500 },
                { id: 'n1', x: 140, y: 100 },
                { id: 'n2', x: 700, y: 100 }
            ],
            playerStartIndex: 0,
            aiStartIndex: 1
        });

        // Clicking owned city is rejected
        const ownRes = engine.selectCityAt(100, 100);
        assert.equal(ownRes.accepted, false);

        // Click neutral city n1
        const res = engine.selectCityAt(140, 100);
        assert.equal(res.accepted, true);
        assert.equal(engine.player.targetCity.id, 'n1');

        // Step enough frames to arrive (40px at speed 2 = 20 frames)
        for (let i = 0; i < 25; i++) engine.step(16.67);

        assert.equal(engine.cities[2].owner, 'player');
        assert.equal(engine.player.ownedCities, 2);
        assert.equal(engine.player.targetCity, null);
        assert.ok(engine.playerLines.length > 0, 'Trail should be locked into permanent lines');
    });

    it('detects line crossing even on the final arriving step into a city', () => {
        const engine = new CityChaseEngine({
            seed: 2,
            skipCountdown: true,
            customCities: [
                { id: 'p0', x: 100, y: 100 },
                { id: 'a0', x: 700, y: 500 },
                { id: 'n1', x: 101.5, y: 100 }, // Within single step of p0!
                { id: 'n2', x: 700, y: 100 }
            ],
            playerStartIndex: 0,
            aiStartIndex: 1
        });

        // Permanent barrier directly between x=100 and x=101.5
        engine.allLines.push({ x1: 100.75, y1: 50, x2: 100.75, y2: 150, ownerColor: 'red', owner: 'ai' });

        engine.selectCity(engine.cities[2]);
        engine.step(16.67);

        assert.equal(engine.phase, 'ended');
        assert.equal(engine.outcome, 'loss');
        assert.match(engine.endReason, /permanent line/i);
    });

    it('ends in loss when player enters an AI-owned city', () => {
        const engine = new CityChaseEngine({
            seed: 3,
            skipCountdown: true,
            customCities: [
                { id: 'p0', x: 100, y: 100 },
                { id: 'a0', x: 120, y: 100 },
                { id: 'n1', x: 700, y: 500 }
            ],
            playerStartIndex: 0,
            aiStartIndex: 1
        });

        engine.ai.targetCity = null;
        engine.selectCity(engine.cities[1]);
        for (let i = 0; i < 15; i++) engine.step(16.67);

        assert.equal(engine.phase, 'ended');
        assert.equal(engine.outcome, 'loss');
        assert.match(engine.endReason, /opponent's city/i);
    });

    it('resolves simultaneous same-tick head-on crossing as a draw', () => {
        const engine = new CityChaseEngine({
            seed: 4,
            skipCountdown: true,
            customCities: [
                { id: 'p0', x: 100, y: 100 },
                { id: 'a0', x: 100, y: 102 },
                { id: 'tP', x: 102, y: 102 },
                { id: 'tA', x: 102, y: 100 }
            ],
            playerStartIndex: 0,
            aiStartIndex: 1
        });

        engine.player.speed = 5;
        engine.ai.speed = 5;
        engine.player.setTarget(engine.cities[2]);
        engine.ai.setTarget(engine.cities[3]);

        engine.step(16.67);
        assert.equal(engine.phase, 'ended');
        assert.equal(engine.outcome, 'draw');
        assert.match(engine.endReason, /head-on/i);
    });

    it('declares winner by city count when all neutral cities are captured', () => {
        const engine = new CityChaseEngine({
            seed: 5,
            skipCountdown: true,
            customCities: [
                { id: 'p0', x: 100, y: 100 },
                { id: 'a0', x: 700, y: 500 },
                { id: 'n1', x: 110, y: 100 }
            ],
            playerStartIndex: 0,
            aiStartIndex: 1
        });

        engine.ai.targetCity = null;
        engine.selectCity(engine.cities[2]);
        for (let i = 0; i < 10; i++) engine.step(16.67);

        assert.equal(engine.phase, 'ended');
        assert.equal(engine.outcome, 'win');
        assert.equal(engine.player.ownedCities, 2);
        assert.equal(engine.ai.ownedCities, 1);
    });
});

describe('GeneticPathPlanner', () => {
    it('OX1 crossover and swap mutation always preserve valid permutations', () => {
        const planner = new GeneticPathPlanner(undefined, createSeededRng(77));
        const p1 = [0, 1, 2, 3, 4, 5];
        const p2 = [5, 3, 1, 4, 2, 0];

        for (let trial = 0; trial < 20; trial++) {
            const [c1, c2] = planner.crossover(p1, p2);
            assert.deepEqual([...c1].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5]);
            assert.deepEqual([...c2].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5]);
            const m = planner.mutate([...c1]);
            assert.deepEqual([...m].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5]);
        }
    });

    it('avoids permanent obstacles and falls back cleanly when boxed in', () => {
        const planner = new GeneticPathPlanner(undefined, createSeededRng(88));
        const start = { x: 100, y: 100 };
        const blockedCity = { id: 'b', x: 300, y: 100, owner: null };
        const openCity = { id: 'o', x: 100, y: 250, owner: null };
        const wall = [{ x1: 200, y1: 0, x2: 200, y2: 300 }];

        // Direct path to blockedCity crosses wall -> Infinity fitness
        assert.equal(planner.calculateFitness(start, [0], [blockedCity], wall), Infinity);

        // Planner picks openCity when blockedCity is behind a wall
        const route = planner.planPath(start, [blockedCity, openCity], wall);
        assert.equal(route[0].id, 'o');

        // Completely surrounded -> returns empty array
        const box = [
            { x1: 50, y1: 50, x2: 150, y2: 50 },
            { x1: 150, y1: 50, x2: 150, y2: 150 },
            { x1: 150, y1: 150, x2: 50, y2: 150 },
            { x1: 50, y1: 150, x2: 50, y2: 50 }
        ];
        assert.deepEqual(planner.planPath(start, [blockedCity, openCity], box), []);
    });
});

describe('CityChaseEngine mutual deadlock, deep levels, pause & retry', () => {
    it('automatically resolves mutual deadlock by city count when remaining neutral cities are blocked for both runners', () => {
        // Player has 2 cities, AI has 1, one neutral city remains walled off from both
        const engine = new CityChaseEngine({
            seed: 31,
            skipCountdown: true,
            customCities: [
                { id: 'p0', x: 100, y: 100 },
                { id: 'a0', x: 700, y: 500 },
                { id: 'n1', x: 400, y: 300 }
            ],
            playerStartIndex: 0,
            aiStartIndex: 1
        });

        engine.player.ownedCities = 3;
        engine.ai.ownedCities = 1;
        engine.ai.targetCity = null;
        engine.aiPlannedPath = [];

        // Enclose neutral city n1 inside a permanent box so neither runner has a clear straight path
        engine.allLines.push(
            { x1: 350, y1: 250, x2: 450, y2: 250, ownerColor: '#ef4444', owner: 'ai' },
            { x1: 450, y1: 250, x2: 450, y2: 350, ownerColor: '#ef4444', owner: 'ai' },
            { x1: 450, y1: 350, x2: 350, y2: 350, ownerColor: '#3b82f6', owner: 'player' },
            { x1: 350, y1: 350, x2: 350, y2: 250, ownerColor: '#3b82f6', owner: 'player' }
        );

        assert.equal(engine._hasAnyReachableNeutral(engine.player), false);
        assert.equal(engine._hasAnyReachableNeutral(engine.ai), false);

        engine.step(16.67);
        assert.equal(engine.phase, 'ended');
        assert.equal(engine.outcome, 'win');
        assert.match(engine.endReason, /All remaining cities blocked!/i);

        // Equal city counts resolve as draw
        const drawEngine = new CityChaseEngine({
            seed: 32,
            skipCountdown: true,
            customCities: [
                { id: 'p0', x: 100, y: 100 },
                { id: 'a0', x: 700, y: 500 },
                { id: 'n1', x: 400, y: 300 }
            ],
            playerStartIndex: 0,
            aiStartIndex: 1
        });
        drawEngine.ai.targetCity = null;
        drawEngine.allLines.push(
            { x1: 350, y1: 250, x2: 450, y2: 250, ownerColor: '#ef4444', owner: 'ai' },
            { x1: 450, y1: 250, x2: 450, y2: 350, ownerColor: '#ef4444', owner: 'ai' },
            { x1: 450, y1: 350, x2: 350, y2: 350, ownerColor: '#3b82f6', owner: 'player' },
            { x1: 350, y1: 350, x2: 350, y2: 250, ownerColor: '#3b82f6', owner: 'player' }
        );
        drawEngine.step(16.67);
        assert.equal(drawEngine.phase, 'ended');
        assert.equal(drawEngine.outcome, 'draw');
        assert.match(drawEngine.endReason, /All remaining cities blocked!/i);
    });

    it('surfaces AI Trapped when only AI is blocked and keeps playing while player can still reach neutrals', () => {
        const engine = new CityChaseEngine({
            seed: 33,
            skipCountdown: true,
            customCities: [
                { id: 'p0', x: 100, y: 100 },
                { id: 'a0', x: 700, y: 500 },
                { id: 'n1', x: 200, y: 100 }
            ],
            playerStartIndex: 0,
            aiStartIndex: 1
        });

        engine.ai.targetCity = null;
        // Box in only the AI at (700, 500)
        engine.allLines.push(
            { x1: 650, y1: 450, x2: 750, y2: 450, ownerColor: '#3b82f6', owner: 'player' },
            { x1: 750, y1: 450, x2: 750, y2: 550, ownerColor: '#3b82f6', owner: 'player' },
            { x1: 750, y1: 550, x2: 650, y2: 550, ownerColor: '#3b82f6', owner: 'player' },
            { x1: 650, y1: 550, x2: 650, y2: 450, ownerColor: '#3b82f6', owner: 'player' }
        );

        engine.step(16.67);
        assert.equal(engine.phase, 'playing', 'Game should keep playing while player can still reach neutral cities');
        assert.equal(engine.aiTrapped, true, 'aiTrapped should be set');
        assert.match(engine.message, /AI Trapped!/i);
    });

    it('gracefully adapts spacing on deep levels without under-spawning or overlapping cities', () => {
        const engine = new CityChaseEngine({ seed: 404, level: 25 });
        assert.equal(engine.cities.length, engine.config.maxCities, 'Deep level should reach full capped city count');

        const minNonOverlap = engine.config.cityRadius * 2.2;
        for (let i = 0; i < engine.cities.length; i++) {
            for (let j = i + 1; j < engine.cities.length; j++) {
                const d = Math.hypot(
                    engine.cities[i].x - engine.cities[j].x,
                    engine.cities[i].y - engine.cities[j].y
                );
                assert.ok(d >= minNonOverlap, `Deep level cities ${i} & ${j} overlapped: ${d}`);
            }
        }
    });

    it('supports pause/resume and retryLevel preserving current level', () => {
        const engine = new CityChaseEngine({ seed: 505, level: 3 });
        const beforeMs = engine.countdownRemainingMs;
        assert.equal(engine.togglePause(), true);
        engine.step(1000, { clamp: false });
        assert.equal(engine.countdownRemainingMs, beforeMs, 'Paused engine must not advance');

        assert.equal(engine.togglePause(), false);
        engine.step(1000, { clamp: false });
        assert.equal(engine.countdownRemainingMs, beforeMs - 1000);

        engine._endGame('loss', 'Simulated loss');
        engine.retryLevel();
        assert.equal(engine.level, 3, 'retryLevel should keep the same level');
        assert.equal(engine.phase, 'countdown');
        assert.equal(engine.outcome, null);
    });
});
