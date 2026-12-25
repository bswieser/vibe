import test from 'node:test';
import assert from 'node:assert/strict';
import {
    BadSantaEngine,
    REINDEER_COUNT,
    FLYBY_TYPES,
    SLEIGH_MIN_Y,
    SLEIGH_MAX_Y
} from '../badsanta-engine.js';

test('deterministic auto-loop delivers and smashes presents in a balanced ~50/50 split', () => {
    const eng = new BadSantaEngine({ seed: 12252026, autoDrop: true });

    // Simulate ~85 seconds of continuous festive looping at 60Hz
    for (let i = 0; i < 85 * 60; i++) {
        eng.step(1 / 60);
    }

    const totalResolved = eng.delivered + eng.smashed;
    assert.ok(totalResolved >= 24, `Expected at least 24 resolved deliveries/crashes, got ${totalResolved}`);
    assert.ok(eng.delivered >= 6, `Expected multiple chimney deliveries, got ${eng.delivered}`);
    assert.ok(eng.smashed >= 6, `Expected multiple rooftop crashes, got ${eng.smashed}`);

    // Verify fair 50/50 distribution (within generous binomial tolerance 25%..75%)
    const ratio = eng.delivered / totalResolved;
    assert.ok(ratio >= 0.25 && ratio <= 0.75, `Delivery ratio ${ratio.toFixed(2)} should be near 50/50`);
    assert.ok(eng.score > 0, 'Successful chimney deliveries should award score');
    assert.ok(eng.bestStreak >= 1, 'Best delivery streak should track consecutive hits');
});

test('4 bobbing reindeer animate smoothly with Rudolph leading in front', () => {
    const eng = new BadSantaEngine({ seed: 42 });
    const pose0 = eng.getReindeerPositions();
    assert.equal(pose0.length, REINDEER_COUNT);
    assert.equal(pose0[REINDEER_COUNT - 1].isRudolph, true, 'Lead reindeer should be Rudolph');
    assert.equal(pose0[0].isRudolph, false);
    assert.ok(pose0[REINDEER_COUNT - 1].x > pose0[0].x, 'Rudolph should fly ahead of rear reindeer');

    // Step forward and confirm vertical bobbing changes Y positions
    for (let i = 0; i < 20; i++) eng.step(1 / 60);
    const pose1 = eng.getReindeerPositions();
    const bobDelta = Math.abs(pose1[0].y - pose0[0].y) + Math.abs(pose1[3].y - pose0[3].y);
    assert.ok(bobDelta > 1.0, 'Reindeer must visibly bob up and down over time');
});

test('all 5 comic flyby types spawn cleanly and NORAD jet triggers sleigh turbulence', () => {
    const eng = new BadSantaEngine({ seed: 77, autoDrop: false });
    for (const type of FLYBY_TYPES) {
        const f = eng.spawnFlyby(type);
        assert.equal(f.type, type);
        assert.ok(f.quip.length > 0, `Flyby ${type} should carry a comic quip`);
    }
    assert.equal(eng.flybys.length, FLYBY_TYPES.length);

    // Clear and test NORAD jet shaking Santa's sleigh as it blasts past
    eng.flybys = [];
    const jet = eng.spawnFlyby('jet');
    jet.x = eng.sleigh.x + 80;
    eng.step(1 / 60);
    assert.ok(eng.sleigh.turbulence > 0.5, 'Supersonic NORAD jet flyby should shake the sleigh');
});

test('manual tossing, altitude steering, toggles, and reset work cleanly', () => {
    const eng = new BadSantaEngine({ seed: 99, autoDrop: false });

    // Steer altitude up & clamp at SLEIGH_MIN_Y
    for (let i = 0; i < 120; i++) eng.step(1 / 60, { up: true });
    assert.equal(eng.sleigh.targetY, SLEIGH_MIN_Y);

    // Steer altitude down & clamp at SLEIGH_MAX_Y
    for (let i = 0; i < 180; i++) eng.step(1 / 60, { down: true });
    assert.equal(eng.sleigh.targetY, SLEIGH_MAX_Y);

    // Manual present toss spawns projectile & respects cooldown
    const p1 = eng.tossPresent({ manual: true });
    assert.ok(p1, 'Manual present toss should spawn a gift');
    assert.equal(eng.presents.length, 1);
    assert.equal(eng.tossPresent({ manual: true }), null, 'Rapid manual toss respects cooldown');

    // Toggles
    assert.equal(eng.toggleAutoDrop(), true);
    assert.equal(eng.toggleBlizzard(), true);
    assert.equal(eng.togglePause(), true);
    const frozenTime = eng.time;
    eng.step(1 / 60);
    assert.equal(eng.time, frozenTime, 'Paused simulation must freeze time');

    // Reset restores clean baseline
    eng.reset();
    assert.equal(eng.delivered, 0);
    assert.equal(eng.smashed, 0);
    assert.equal(eng.score, 0);
    assert.equal(eng.paused, false);
});
