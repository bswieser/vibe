import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    DEFAULT_PARAMS,
    autoScaleParams,
    createInitialState,
    generateBlueprintText,
    runPrediction
} from '../trebuchet-engine.js';

describe('Trebuchet Physics Engine', () => {
    it('initializes taut sling geometry without NaN values', () => {
        const s = createInitialState(DEFAULT_PARAMS);
        assert.equal(Number.isFinite(s.pouch.x), true);
        assert.equal(Number.isFinite(s.pouch.y), true);
        assert.equal(s.released, false);
    });

    it('releases projectile and predicts finite positive range & efficiency for baseline params', () => {
        const pred = runPrediction(DEFAULT_PARAMS);
        assert.equal(pred.didRelease, true);
        assert.ok(pred.maxDist > 10, `Expected maxDist > 10 ft, got ${pred.maxDist}`);
        assert.ok(pred.releaseVel > 5, `Expected releaseVel > 5 ft/s, got ${pred.releaseVel}`);
        assert.ok(pred.efficiency >= 0 && pred.efficiency <= 100);
        assert.ok(pred.inputEnergyFtLb > 0);
    });

    it('heavier counterweight increases range compared to lighter counterweight', () => {
        const light = runPrediction({ ...DEFAULT_PARAMS, m1: 30 });
        const heavy = runPrediction({ ...DEFAULT_PARAMS, m1: 200 });
        assert.ok(heavy.maxDist > light.maxDist, `Expected heavy (${heavy.maxDist}) > light (${light.maxDist})`);
    });

    it('autoScaleParams respects slider bounds and updates L1/L2/L3', () => {
        const scaled = autoScaleParams({ ...DEFAULT_PARAMS, h: 6.0 });
        assert.ok(scaled.L1 >= 0.5 && scaled.L1 <= 5);
        assert.ok(scaled.L2 >= 2 && scaled.L2 <= 15);
        assert.ok(scaled.L3 >= 1 && scaled.L3 <= 12);
    });

    it('generates custom text blueprint with dimensions and materials', () => {
        const pred = runPrediction(DEFAULT_PARAMS);
        const text = generateBlueprintText(DEFAULT_PARAMS, pred);
        assert.ok(text.includes('TREBUCHET CUSTOM BLUEPRINT'));
        assert.ok(text.includes(`${DEFAULT_PARAMS.m1} lbs`));
        assert.ok(text.includes(`${pred.maxDist.toFixed(1)} ft`));
    });
});
