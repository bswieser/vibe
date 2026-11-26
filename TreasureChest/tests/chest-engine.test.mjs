import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ANIM_CONFIG, computeLidAnimationFrame, computeWallGeometry } from '../chest-engine.js';

describe('TreasureChest Geometry & Animation Engine', () => {
    it('computes open chest wall geometry and clamps bounds', () => {
        const g = computeWallGeometry(45);
        assert.equal(g.wallHeight, 45);
        assert.equal(g.interiorHeight, 40);
        assert.equal(g.lipYTop, 45);
        assert.equal(g.lipYBottom, 75);
        assert.equal(g.keyholeY, 52);

        const clampedLow = computeWallGeometry(5);
        assert.equal(clampedLow.wallHeight, 20);
        const clampedHigh = computeWallGeometry(200);
        assert.equal(clampedHigh.wallHeight, 70);
    });

    it('interpolates lid opening animation cleanly from t=0 to t=duration', () => {
        const start = computeLidAnimationFrame(0);
        assert.equal(start.progress, 0);
        assert.equal(start.done, false);
        assert.equal(start.lidTranslateY, -ANIM_CONFIG.translateStartY);
        assert.equal(start.lidScaleY, ANIM_CONFIG.scaleStartY);

        const mid = computeLidAnimationFrame(ANIM_CONFIG.durationMs / 2);
        assert.equal(mid.progress, 0.5);
        assert.equal(mid.lidScaleY, 0.75);

        const end = computeLidAnimationFrame(ANIM_CONFIG.durationMs + 500);
        assert.equal(end.progress, 1);
        assert.equal(end.done, true);
        assert.equal(end.lidTranslateY, -ANIM_CONFIG.translateEndY);
        assert.equal(end.lidScaleY, ANIM_CONFIG.scaleEndY);
        assert.equal(end.interiorTranslateY, ANIM_CONFIG.interiorFinalY);
    });
});
