import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    createSeededRng,
    generateCities,
    calculateDistance,
    calculateTotalDistance,
    generateRandomTour,
    isValidTour,
    opSwap,
    opReverse,
    opSplice,
    opShuffle,
    getNeighbor,
    getNeighborWithMeta,
    ox1Crossover,
    SimulatedAnnealingSolver,
    GeneticAlgorithmSolver,
    TwoOptSolver
} from '../anneal-engine.js';

describe('Anneal Engine — Core Geometry & Utilities', () => {
    it('generateCities supports all 5 presets with deterministic RNG and stays in bounds', () => {
        const presets = ['random', 'circle', 'grid', 'clustered', 'spiral'];
        for (const preset of presets) {
            const rng1 = createSeededRng(42);
            const rng2 = createSeededRng(42);
            const cities1 = generateCities(28, preset, 600, 450, rng1);
            const cities2 = generateCities(28, preset, 600, 450, rng2);

            assert.equal(cities1.length, 28, `${preset} count`);
            assert.deepEqual(cities1, cities2, `${preset} determinism`);
            for (const c of cities1) {
                assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y));
                assert.ok(c.x >= 0 && c.x <= 600, `${preset} x in bounds`);
                assert.ok(c.y >= 0 && c.y <= 450, `${preset} y in bounds`);
            }
        }
    });

    it('isValidTour correctly identifies valid and invalid permutations', () => {
        assert.equal(isValidTour([0, 1, 2, 3], 4), true);
        assert.equal(isValidTour([3, 1, 0, 2], 4), true);
        assert.equal(isValidTour([0, 1, 1, 3], 4), false); // duplicate
        assert.equal(isValidTour([0, 1, 2], 4), false);    // dropped city
        assert.equal(isValidTour([0, 1, 2, 4], 4), false); // out of range
    });
});

describe('Anneal Engine — Neighbor Operators & OX1 Crossover', () => {
    it('all 4 neighbor operators always produce valid permutations without mutating input', () => {
        const rng = createSeededRng(2026);
        const sizes = [4, 8, 25, 60];
        const ops = [
            ['opSwap', opSwap],
            ['opReverse', opReverse],
            ['opSplice', opSplice],
            ['opShuffle', opShuffle]
        ];

        for (const n of sizes) {
            const base = generateRandomTour(n, rng);
            const snapshot = base.slice();
            for (const [name, fn] of ops) {
                for (let trial = 0; trial < 40; trial++) {
                    const out = fn(base, rng);
                    assert.ok(isValidTour(out, n), `${name} produced invalid tour for n=${n}`);
                    assert.deepEqual(base, snapshot, `${name} mutated original tour`);
                }
            }
        }
    });

    it('getNeighbor respects enabled operator flags', () => {
        const rng = createSeededRng(99);
        const base = generateRandomTour(20, rng);

        for (const opName of ['swap', 'reverse', 'splice', 'shuffle']) {
            const cfg = { swap: false, reverse: false, splice: false, shuffle: false, [opName]: true };
            for (let i = 0; i < 20; i++) {
                const { tour, op } = getNeighborWithMeta(base, cfg, rng);
                assert.equal(op, opName);
                assert.ok(isValidTour(tour, 20));
            }
            const direct = getNeighbor(base, cfg, rng);
            assert.ok(isValidTour(direct, 20));
        }
    });

    it('ox1Crossover never drops or duplicates cities across hundreds of trials', () => {
        const rng = createSeededRng(777);
        for (const n of [3, 6, 15, 40, 80]) {
            for (let trial = 0; trial < 100; trial++) {
                const p1 = generateRandomTour(n, rng);
                const p2 = generateRandomTour(n, rng);
                const child = ox1Crossover(p1, p2, rng);
                assert.equal(child.length, n, `OX1 length mismatch for n=${n}`);
                assert.ok(isValidTour(child, n), `OX1 invalid permutation for n=${n}: ${child}`);
            }
        }
    });
});

describe('Anneal Engine — Solvers Convergence & Behavior', () => {
    it('SimulatedAnnealingSolver reliably slashes tour length on Random and Circle layouts', () => {
        // Random 30 cities
        const rngR = createSeededRng(101);
        const randomCities = generateCities(30, 'random', 600, 450, rngR);
        const saRandom = new SimulatedAnnealingSolver(randomCities, {
            initialTemp: 500,
            coolingRate: 0.997,
            minTemp: 0.05,
            useMetropolis: true,
            operators: { swap: true, reverse: true, splice: true, shuffle: false },
            rng: rngR
        });
        const initRandom = saRandom.initialDistance;
        saRandom.step(5000);
        assert.ok(isValidTour(saRandom.bestTour, 30));
        assert.ok(
            saRandom.bestDistance < initRandom * 0.5,
            `Expected SA on random to slash tour by >50% (init=${initRandom.toFixed(1)}, best=${saRandom.bestDistance.toFixed(1)})`
        );
        assert.ok(saRandom.history.length > 5);

        // Circle 24 cities
        const rngC = createSeededRng(202);
        const circleCities = generateCities(24, 'circle', 600, 450, rngC);
        const optimalCircleDist = calculateTotalDistance(circleCities, Array.from({ length: 24 }, (_, i) => i));
        const saCircle = new SimulatedAnnealingSolver(circleCities, {
            initialTemp: 400,
            coolingRate: 0.997,
            minTemp: 0.05,
            useMetropolis: true,
            operators: { swap: true, reverse: true, splice: true, shuffle: false },
            rng: rngC
        });
        const initCircle = saCircle.initialDistance;
        saCircle.step(5000);
        assert.ok(isValidTour(saCircle.bestTour, 24));
        assert.ok(saCircle.bestDistance < initCircle * 0.45);
        assert.ok(
            saCircle.bestDistance < optimalCircleDist * 1.15,
            `Expected SA on circle within 15% of optimal (${optimalCircleDist.toFixed(1)}), got ${saCircle.bestDistance.toFixed(1)}`
        );
    });

    it('SimulatedAnnealingSolver Metropolis toggle switches between probabilistic and pure greedy', () => {
        const rng1 = createSeededRng(303);
        const cities = generateCities(25, 'random', 600, 450, rng1);
        const startTour = generateRandomTour(25, rng1);

        const greedy = new SimulatedAnnealingSolver(cities, {
            initialTemp: 500,
            coolingRate: 0.995,
            useMetropolis: false,
            initialTour: startTour,
            rng: createSeededRng(404)
        });
        greedy.step(1200);
        assert.equal(greedy.uphillAccepted, 0, 'Greedy mode (useMetropolis=false) must never accept uphill moves');
        assert.ok(greedy.bestDistance < greedy.initialDistance, 'Greedy mode should still improve tour');

        const metro = new SimulatedAnnealingSolver(cities, {
            initialTemp: 500,
            coolingRate: 0.995,
            useMetropolis: true,
            initialTour: startTour,
            rng: createSeededRng(404)
        });
        metro.step(1200);
        assert.ok(metro.uphillAccepted > 10, `Metropolis mode should accept uphill moves at high T, got ${metro.uphillAccepted}`);
    });

    it('GeneticAlgorithmSolver improves monotonically with elitism and preserves valid tours', () => {
        const rng = createSeededRng(505);
        const cities = generateCities(25, 'random', 600, 450, rng);
        const ga = new GeneticAlgorithmSolver(cities, {
            populationSize: 60,
            crossoverRate: 0.85,
            mutationRate: 0.25,
            elitismCount: 2,
            operators: { swap: true, reverse: true, splice: true, shuffle: false },
            rng
        });

        let prevBest = ga.bestDistance;
        for (let g = 0; g < 120; g++) {
            ga.step(1);
            assert.ok(
                ga.bestDistance <= prevBest + 1e-9,
                `GA bestDistance regressed at gen ${g + 1}: ${prevBest} -> ${ga.bestDistance}`
            );
            prevBest = ga.bestDistance;
        }

        for (const ind of ga.population) {
            assert.ok(isValidTour(ind.tour, 25), 'Every GA individual must remain a valid permutation');
        }
        assert.ok(
            ga.bestDistance < ga.initialDistance * 0.55,
            `Expected GA to cut tour length significantly (init=${ga.initialDistance.toFixed(1)}, best=${ga.bestDistance.toFixed(1)})`
        );
    });

    it('TwoOptSolver uncrosses a tangled Circle tour to near-optimal and converges', () => {
        const rng = createSeededRng(606);
        const n = 28;
        const circleCities = generateCities(n, 'circle', 600, 450, rng);
        const optimalDist = calculateTotalDistance(circleCities, Array.from({ length: n }, (_, i) => i));

        const solver = new TwoOptSolver(circleCities, {
            strategy: 'first',
            rng
        });
        assert.ok(solver.initialDistance > optimalDist * 2.5, 'Initial random tour on circle should be heavily tangled');

        solver.step(1000);
        assert.equal(solver.converged, true, '2-Opt should reach local optimum');
        assert.ok(isValidTour(solver.bestTour, n));
        assert.ok(
            solver.bestDistance <= optimalDist * 1.001,
            `Expected 2-Opt on Circle to reach exact perimeter (${optimalDist.toFixed(2)}), got ${solver.bestDistance.toFixed(2)}`
        );
    });

    it('all solvers stay valid when a new city is appended in-place via updateCities', () => {
        const rng = createSeededRng(808);
        const cities = generateCities(12, 'random', 600, 450, rng);
        const sa = new SimulatedAnnealingSolver(cities, { rng });
        const ga = new GeneticAlgorithmSolver(cities, { populationSize: 20, rng });
        const twoOpt = new TwoOptSolver(cities, { rng });

        // Simulate UI pushing a city in-place to the shared array
        cities.push({ id: 12, x: 100, y: 100 });
        sa.updateCities(cities);
        ga.updateCities(cities);
        twoOpt.updateCities(cities);

        assert.ok(isValidTour(sa.bestTour, 13), 'SA bestTour should include appended city');
        assert.ok(isValidTour(sa.currentTour, 13), 'SA currentTour should include appended city');
        assert.ok(isValidTour(ga.bestTour, 13), 'GA bestTour should include appended city');
        assert.ok(isValidTour(twoOpt.bestTour, 13), '2-Opt bestTour should include appended city');
    });

    it('GeneticAlgorithmSolver terminates cleanly via Stagnation Patience (early stopping) and resets on city edit', () => {
        const rng = createSeededRng(909);
        const cities = generateCities(12, 'circle', 600, 450, rng);
        const ga = new GeneticAlgorithmSolver(cities, {
            populationSize: 40,
            mutationRate: 0.25,
            elitismCount: 2,
            stagnationLimit: 25,
            minImprovement: 0.05,
            rng
        });

        ga.step(600);
        assert.equal(ga.finished, true, 'GA must stop once stagnationLimit consecutive generations show no >= minImprovement gain');
        assert.equal(ga.converged, true);
        assert.equal(ga.stopReason, 'stagnation');
        assert.equal(ga.stagnantGenerations, 25);

        const stoppedGen = ga.generation;
        ga.step(50);
        assert.equal(ga.generation, stoppedGen, 'Finished GA must not evolve further until reset or city edit');

        // Appending a city wakes the GA back up cleanly
        cities.push({ id: 12, x: 300, y: 225 });
        ga.updateCities(cities);
        assert.equal(ga.finished, false);
        assert.equal(ga.stagnantGenerations, 0);
        assert.equal(ga.stopReason, null);
    });
});
