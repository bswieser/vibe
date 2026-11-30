import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    LiquidTimeConstantNetwork,
    LnnSimulation,
    activation,
    dist
} from '../lnn-engine.js';

function makeSeededRng(seed = 42) {
    let s = seed >>> 0;
    return () => {
        s = (1664525 * s + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe('LiquidTimeConstantNetwork', () => {
    it('maintains bounded, finite ODE stability over extended integration', () => {
        const lnn = new LiquidTimeConstantNetwork(4, 4, 4, makeSeededRng(7));
        for (let step = 0; step < 500; step++) {
            const inputs = [
                Math.max(0, Math.sin(step * 0.05) * 3),
                Math.max(0, -Math.sin(step * 0.05) * 3),
                Math.max(0, Math.cos(step * 0.03) * 3),
                Math.max(0, -Math.cos(step * 0.03) * 3)
            ];
            const outputs = lnn.step(inputs, 0.05 / 3);
            assert.equal(outputs.length, 4);
            for (const o of outputs) {
                assert.equal(Number.isFinite(o), true, 'Output must remain finite');
                assert.ok(o >= 0 && o <= 5, `Output out of range: ${o}`);
            }
            for (let n = 0; n < lnn.totalNodes; n++) {
                assert.equal(Number.isFinite(lnn.v[n]), true, `Potential v[${n}] must remain finite`);
                assert.ok(lnn.v[n] >= -5 && lnn.v[n] <= 5, `Potential v[${n}] exceeded clamp: ${lnn.v[n]}`);
            }
        }
    });

    it('uses capped ReLU activation in [0, 1] and computes signed dynamic weights', () => {
        assert.equal(activation(-2), 0);
        assert.equal(activation(0.4), 0.4);
        assert.equal(activation(3.5), 1);

        const lnn = new LiquidTimeConstantNetwork(4, 4, 4, makeSeededRng(11));
        lnn.step([1.0, 0, 0, 0], 0.05);
        // Sensory R (0) -> Hidden R (4) is excitatory (+4.0 * 1.0 = +4.0)
        assert.equal(lnn.getDynamicWeight(0, 4), 4.0);
        // Inactive Sensory L (1) -> Hidden L (5) has 0 dynamic weight
        assert.equal(lnn.getDynamicWeight(1, 5), 0);
    });

    it('exhibits lateral inhibition between opposing interneurons', () => {
        // Use zero background noise so we isolate the core lateral inhibition circuit
        const lnn = new LiquidTimeConstantNetwork(4, 4, 4, () => 0.99);
        // Strong Right stimulus should excite Int R (4) and inhibit Int L (5)
        for (let i = 0; i < 60; i++) {
            lnn.step([1.0, 0.0, 0.0, 0.0], 0.05);
        }
        assert.ok(lnn.v[4] > 0.5, `Expected Int R excited, got ${lnn.v[4]}`);
        assert.ok(lnn.v[5] < -0.2, `Expected Int L laterally inhibited below 0, got ${lnn.v[5]}`);
        assert.ok(lnn.getDynamicWeight(4, 5) < 0, 'Expected negative inhibitory dynamic weight from Int R -> Int L');
        assert.ok(lnn.v[8] > lnn.v[9], 'Expected Motor R output to dominate Motor L');
    });
});

describe('LnnSimulation', () => {
    it('steers the C. elegans agent toward the food target and records trail history', () => {
        const sim = new LnnSimulation({ width: 800, height: 600, rng: makeSeededRng(101) });
        const startDist = dist(sim.agent.x, sim.agent.y, sim.target.x, sim.target.y);
        assert.ok(startDist > 300, `Expected large initial separation, got ${startDist}`);

        let minDist = startDist;
        for (let i = 0; i < 240; i++) {
            const { distanceToTarget } = sim.step(16);
            if (distanceToTarget < minDist) minDist = distanceToTarget;
        }
        assert.ok(minDist < 40, `Expected agent to reach within 40px of target, closest was ${minDist.toFixed(1)}px`);
        assert.equal(sim.agent.history.length, 40, 'Trail history should cap at 40 points');

        // Relocate food target to the upper-left corner and verify agent re-tracks toward it
        sim.setTarget(140, 120);
        const relocatedStart = dist(sim.agent.x, sim.agent.y, sim.target.x, sim.target.y);
        let relocatedMin = relocatedStart;
        for (let i = 0; i < 240; i++) {
            const { distanceToTarget } = sim.step(16);
            if (distanceToTarget < relocatedMin) relocatedMin = distanceToTarget;
        }
        assert.ok(
            relocatedMin < relocatedStart * 0.5,
            `Expected agent to track relocated target (${relocatedMin.toFixed(1)}px vs start ${relocatedStart.toFixed(1)}px)`
        );
    });

    it('applies smooth environmental wind currents and samples vector field when enabled', () => {
        const sim = new LnnSimulation({ width: 400, height: 300, rng: makeSeededRng(5) });
        assert.deepEqual(sim.getWindForce(100, 100, 0), { x: 0, y: 0 });
        assert.equal(sim.sampleVectorField(40).length, 0);

        sim.windEnabled = true;
        const w1 = sim.getWindForce(100, 100, 100);
        const w2 = sim.getWindForce(101, 100, 100);
        const mag1 = Math.hypot(w1.x, w1.y);
        assert.ok(Math.abs(mag1 - 0.15) < 1e-6, `Expected wind magnitude 0.15, got ${mag1}`);
        // Spatial continuity check
        assert.ok(Math.hypot(w2.x - w1.x, w2.y - w1.y) < 0.05, 'Wind field should vary smoothly across adjacent pixels');

        const field = sim.sampleVectorField(50);
        assert.ok(field.length > 0, 'Vector field samples should populate when wind is enabled');
    });

    it('applies radial impulse push and resets cleanly', () => {
        const sim = new LnnSimulation({ width: 800, height: 600, rng: makeSeededRng(19) });
        const prevVx = sim.agent.vx;
        sim.applyPush(sim.agent.x - 50, sim.agent.y);
        assert.ok(sim.agent.vx > prevVx + 10, 'Push from left should accelerate agent rightward');
        assert.equal(sim.bursts.length, 1);

        sim.step(16);
        sim.reset();
        assert.equal(sim.agent.vx, 0);
        assert.equal(sim.agent.vy, 0);
        assert.equal(sim.agent.history.length, 0);
        assert.equal(sim.bursts.length, 0);
    });
});
