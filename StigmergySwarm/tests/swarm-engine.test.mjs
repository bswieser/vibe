import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    COLS,
    GRID_SIZE,
    MAX_AURA,
    NUM_ANTS,
    ROWS,
    StigmergySwarmSimulation,
    getGridIndex
} from '../swarm-engine.js';

function makeSeededRng(seed = 12345) {
    let s = seed >>> 0;
    return () => {
        s = (1664525 * s + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe('StigmergySwarmSimulation', () => {
    it('computes BFS Queen Concentric Aura that peaks at nest and stays zero inside obstacle walls', () => {
        const sim = new StigmergySwarmSimulation({ rng: makeSeededRng(1) });
        const nestIdx = getGridIndex(sim.nest.x, sim.nest.y);
        assert.equal(sim.nestAura[nestIdx], MAX_AURA, 'Nest center must have MAX_AURA');

        // Every cell inside an obstacle must remain 0
        for (const obs of sim.obstacles) {
            const sc = Math.max(0, Math.floor(obs.x / GRID_SIZE));
            const ec = Math.min(COLS, Math.floor((obs.x + obs.width) / GRID_SIZE));
            const sr = Math.max(0, Math.floor(obs.y / GRID_SIZE));
            const er = Math.min(ROWS, Math.floor((obs.y + obs.height) / GRID_SIZE));
            for (let r = sr; r < er; r++) {
                for (let c = sc; c < ec; c++) {
                    assert.equal(
                        sim.nestAura[r * COLS + c],
                        0,
                        `Obstacle cell (${c},${r}) must block Queen Aura`
                    );
                }
            }
        }

        // Open space on the far side of an obstacle should still be reached around the baffle
        const farIdx = getGridIndex(120, 120);
        assert.ok(sim.nestAura[farIdx] > 0 && sim.nestAura[farIdx] < MAX_AURA, 'Aura should wrap around obstacles');
    });

    it('spawns 450 ants with heterogeneous ~20% Scout vs ~80% Recruit ratio', () => {
        const sim = new StigmergySwarmSimulation({ rng: makeSeededRng(42) });
        const stats = sim.getStats();
        assert.equal(stats.totalAnts, NUM_ANTS);
        assert.equal(stats.scoutCount + stats.recruitCount, NUM_ANTS);
        const ratio = stats.scoutCount / NUM_ANTS;
        assert.ok(ratio > 0.12 && ratio < 0.28, `Expected ~20% scout ratio, got ${(ratio * 100).toFixed(1)}%`);
    });

    it('supports addFoodSource and ants drop pheromones and collect food over simulation steps', () => {
        const sim = new StigmergySwarmSimulation({ rng: makeSeededRng(77), numAnts: 120 });
        const initialCount = sim.foodSources.length;
        // Place a close food pile right near the nest so ants reliably harvest & return quickly
        const added = sim.addFoodSource(sim.nest.x + 55, sim.nest.y, 28, 5000);
        assert.equal(sim.foodSources.length, initialCount + 1);
        assert.equal(added.amount, 5000);

        for (let t = 0; t < 260; t++) {
            sim.step();
        }

        // Check home & food pheromone grids have non-zero trails
        let homeNonZero = 0;
        let foodNonZero = 0;
        for (let i = 0; i < sim.homePheromones.length; i++) {
            if (sim.homePheromones[i] > 1) homeNonZero++;
            if (sim.foodPheromones[i] > 1) foodNonZero++;
        }

        assert.ok(sim.activeCount > 0, 'Active ant count should be positive');
        assert.ok(homeNonZero > 20, `Expected home pheromone trails, got ${homeNonZero} cells`);
        assert.ok(foodNonZero > 5, `Expected food pheromone trails, got ${foodNonZero} cells`);
        assert.ok(sim.foodCollected > 0, `Expected ants to collect and return food, got ${sim.foodCollected}`);
        assert.ok(added.amount < 5000, 'Nearby food source should be partially consumed');
    });

    it('fills pheromone RGBA buffer cleanly and resets state completely', () => {
        const sim = new StigmergySwarmSimulation({ rng: makeSeededRng(99), numAnts: 80 });
        for (let t = 0; t < 30; t++) sim.step();

        const rgba = new Uint8ClampedArray(COLS * ROWS * 4);
        sim.fillPheromoneRGBA(rgba);
        let nonZeroAlpha = 0;
        for (let i = 3; i < rgba.length; i += 4) {
            if (rgba[i] > 0) nonZeroAlpha++;
        }
        assert.ok(nonZeroAlpha > 1000, 'RGBA pheromone buffer should have visible alpha values');

        sim.addFoodSource(200, 200);
        sim.reset();
        assert.equal(sim.frameCount, 0);
        assert.equal(sim.foodCollected, 0);
        assert.equal(sim.foodSources.length, 2);
    });
});
