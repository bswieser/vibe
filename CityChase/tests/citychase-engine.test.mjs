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
