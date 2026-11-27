import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    DEFAULT_PARAMS,
    INITIAL_THETA,
    autoScaleParams,
    createInitialState,
    generateBlueprintText,
    getHardwareSpecs,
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

    it('autoScaleParams respects slider bounds and keeps arm above ground across h = 3..12 with clean release', () => {
        for (let h = 3; h <= 12; h++) {
            const scaled = autoScaleParams({ ...DEFAULT_PARAMS, h });
            assert.ok(scaled.L1 >= 0.5 && scaled.L1 <= 5, `L1 out of bounds at h=${h}: ${scaled.L1}`);
            assert.ok(scaled.L2 >= 2 && scaled.L2 <= 15, `L2 out of bounds at h=${h}: ${scaled.L2}`);
            assert.ok(scaled.L3 >= 1 && scaled.L3 <= 12, `L3 out of bounds at h=${h}: ${scaled.L3}`);
            assert.ok(scaled.L1 < h * 0.85, `Expected L1 (${scaled.L1}) < 0.85*h (${h * 0.85}) at h=${h}`);

            const armYInit = h + scaled.L2 * Math.sin(INITIAL_THETA);
            assert.ok(armYInit > 0.3, `Expected armYInit > 0.3 ft at h=${h}, got ${armYInit.toFixed(2)}`);

            const pred = runPrediction(scaled);
            assert.equal(pred.didRelease, true, `Expected clean release at h=${h}`);
            assert.ok(pred.maxDist > 10, `Expected positive forward distance at h=${h}, got ${pred.maxDist}`);
        }
    });

    it('runPrediction does not truncate long-range shots airborne past 4.0 seconds', () => {
        const longRange = {
            m1: 300,
            m2: 0.5,
            L1: 2.5,
            L2: 8.5,
            L3: 8.0,
            h: 10.0,
            pinAngle: 45
        };
        const truncated = runPrediction(longRange, 2400);
        const full = runPrediction(longRange);
        assert.equal(full.didRelease, true);
        assert.ok(full.flightTime > 4.0, `Expected flightTime > 4.0s, got ${full.flightTime}`);
        assert.ok(full.maxDist > truncated.maxDist, `Expected full range (${full.maxDist}) > 4s truncated (${truncated.maxDist})`);
    });

    it('generates custom text blueprint consistent with getHardwareSpecs across standard and heavy builds', () => {
        for (const cfg of [
            DEFAULT_PARAMS,
            { ...DEFAULT_PARAMS, m1: 220, L1: 2.0, L2: 6.0, L3: 5.5, h: 8.0, pinAngle: 40 }
        ]) {
            const pred = runPrediction(cfg);
            const specs = getHardwareSpecs(cfg);
            const text = generateBlueprintText(cfg, pred);
            assert.ok(text.includes('TREBUCHET CUSTOM BLUEPRINT'));
            assert.ok(text.includes(`${cfg.m1} lbs`));
            assert.ok(text.includes(`${pred.maxDist.toFixed(1)} ft`));
            assert.ok(text.includes(`${specs.beamLumberSize} Fir Lumber`));
            assert.ok(text.includes(`${specs.axleOdIn}" OD`));
            assert.ok(text.includes(`${specs.pivotIn.toFixed(1)}"`));
            assert.ok(text.includes(`${specs.pinIn.toFixed(1)}"`));
        }
    });
});
