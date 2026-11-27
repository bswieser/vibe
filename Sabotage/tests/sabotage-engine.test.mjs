import test from 'node:test';
import assert from 'node:assert/strict';
import {
    CANVAS_WIDTH,
    CANVAS_HEIGHT,
    GROUND_SURFACE_Y,
    HELICOPTER_SCORE,
    PARATROOPER_SCORE,
    PLANE_SCORE,
    BOMB_SCORE,
    FIRE_COST,
    MAX_LANDED_SIDE_TROOPERS,
    GAME_OVER_ANIMATION_FRAMES,
    WAVE_NOTICE_FRAMES,
    Bullet,
    Helicopter,
    Paratrooper,
    Plane,
    Bomb,
    SabotageEngine,
    formatPoseForDisplay
} from '../sabotage-engine.js';

function fixedRng(val = 0.4) {
    return () => val;
}

test('SabotageEngine initializes Wave 1 cleanly and spawns helicopters via deterministic queue', () => {
    const engine = new SabotageEngine({ rng: fixedRng(0.4) });
    assert.equal(engine.wave, 1);
    assert.equal(engine.score, 0);
    assert.equal(engine.gameOver, false);
    assert.equal(engine.spawnQueue.length, 3, 'Wave 1 should queue 3 helicopters');

    // Stepping while paused must NOT drain spawn queue
    engine.togglePause();
    assert.equal(engine.gamePaused, true);
    for (let i = 0; i < 60; i++) engine.step();
    assert.equal(engine.helicopters.length, 0, 'Paused game must not spawn enemies');

    engine.togglePause();
    assert.equal(engine.gamePaused, false);
    for (let i = 0; i < 40; i++) engine.step();
    assert.ok(engine.helicopters.length >= 1, 'First helicopter should spawn after wave 1 delay');
});

test('Turret rotation, click-tracking, firing cost, and bullet hits work accurately', () => {
    const engine = new SabotageEngine({ rng: fixedRng(0.4) });
    engine.spawnQueue = [{ type: 'helicopter', framesLeft: 9999 }];
    engine.score = 10;

    // Keyboard rotation left
    const initialAngle = engine.turret.angle;
    engine.step({ ArrowLeft: true });
    assert.ok(engine.turret.angle < initialAngle);

    // Fire bullet deducts FIRE_COST
    const fired = engine.shootTurret();
    assert.equal(fired, true);
    assert.equal(engine.score, 10 - FIRE_COST);
    assert.equal(engine.bullets.length, 1);

    // Direct bullet vs Helicopter collision
    const heli = new Helicopter(1, CANVAS_WIDTH, fixedRng(0.4));
    heli.x = 400;
    heli.y = 200;
    engine.helicopters = [heli];
    engine.bullets = [new Bullet(400, 207, -Math.PI / 2)];
    engine.step();
    assert.equal(engine.helicopters.length, 0);
    assert.equal(engine.score, 10 - FIRE_COST + HELICOPTER_SCORE);

    // Direct bullet vs Plane and Bomb collisions
    const plane = new Plane(5, engine.planeShapeData, CANVAS_WIDTH, fixedRng(0.4));
    plane.x = 300;
    plane.y = 100;
    const bomb = new Bomb(500, 250);
    engine.planes = [plane];
    engine.bombs = [bomb];
    engine.bullets = [
        new Bullet(300, 107, -Math.PI / 2),
        new Bullet(500, 261, -Math.PI / 2)
    ];
    engine.step();
    assert.equal(engine.planes.length, 0);
    assert.equal(engine.bombs.length, 0);
    assert.equal(engine.score, 10 - FIRE_COST + HELICOPTER_SCORE + PLANE_SCORE + BOMB_SCORE);
});

test('Paratrooper parachute shot causes fast-fall splat without incrementing landed count', () => {
    const engine = new SabotageEngine({ rng: fixedRng(0.5) });
    engine.spawnQueue = [];
    const pt = new Paratrooper(200, 200, fixedRng(0.5));
    pt.drift = 0;
    engine.paratroopers = [pt];

    // Bullet aimed at parachute canopy above trooper
    engine.bullets = [new Bullet(200, 178, -Math.PI / 2)];
    engine.step();
    assert.equal(pt.state, 'falling_no_parachute');
    assert.equal(pt.isFallingFastFromShotChute, true);

    // Step until trooper hits ground
    for (let i = 0; i < 150 && engine.paratroopers.length > 0; i++) {
        engine.step();
    }
    assert.equal(engine.paratroopers.length, 0, 'Fast-falling trooper should splat on ground');
    assert.equal(engine.landedCounts.left, 0);
    assert.equal(engine.landedCounts.right, 0);
});

test('5 landed paratroopers on one side trigger turret shatter, flames, and 3s game over animation', () => {
    const engine = new SabotageEngine({ rng: fixedRng(0.5) });
    engine.spawnQueue = [];

    for (let i = 0; i < MAX_LANDED_SIDE_TROOPERS; i++) {
        const pt = new Paratrooper(100 + i * 20, GROUND_SURFACE_Y - 15, fixedRng(0.5));
        pt.drift = 0;
        engine.paratroopers.push(pt);
    }

    engine.step();
    assert.equal(engine.landedCounts.left, MAX_LANDED_SIDE_TROOPERS);
    assert.equal(engine.turret.shattered, true);
    assert.equal(engine.turret.isOnFire, true);
    assert.equal(engine.gameOverAnimationActive, true);
    assert.equal(engine.gameOver, false, 'Game Over modal waits until 3s animation finishes');

    for (let i = 0; i < GAME_OVER_ANIMATION_FRAMES; i++) {
        engine.step();
    }
    assert.equal(engine.gameOverAnimationActive, false);
    assert.equal(engine.gameOver, true);
    assert.match(engine.gameOverReason, /Turret Overrun/);
});

test('Bomb hitting ground triggers mushroom cloud and game over without double-resetting animation', () => {
    const engine = new SabotageEngine({ rng: fixedRng(0.5) });
    engine.spawnQueue = [];
    engine.bombs = [new Bomb(250, GROUND_SURFACE_Y - 10), new Bomb(550, GROUND_SURFACE_Y - 30)];

    engine.step();
    assert.equal(engine.gameOverAnimationActive, true);
    assert.equal(engine.turret.shattered, true);
    assert.ok(engine.particles.some(p => p.type === 'mushroom'), 'Bomb impact should spawn mushroom cloud particles');
    const framesAfterFirst = engine.gameOverAnimationFrames;

    // Step 10 frames so second bomb hits ground during animation
    for (let i = 0; i < 10; i++) engine.step();
    assert.equal(engine.gameOverAnimationFrames, framesAfterFirst - 10, 'Second bomb must not reset animation countdown');
});

test('Wave completes only after spawnQueue and active airborne threats clear, awarding completed wave * 10 bonus', () => {
    const engine = new SabotageEngine({ rng: fixedRng(0.5) });
    engine.spawnQueue = [];
    engine.helicopters = [];
    engine.planes = [];
    engine.paratroopers = [];
    engine.bombs = [];

    engine.step();
    assert.equal(engine.waveNoticeActive, true);
    assert.equal(engine.wave, 1);

    for (let i = 0; i < WAVE_NOTICE_FRAMES; i++) engine.step();
    assert.equal(engine.waveNoticeActive, false);
    assert.equal(engine.wave, 2);
    assert.equal(engine.score, 10, 'Wave 1 completion must award +10 (completed wave * 10)');
    assert.ok(engine.spawnQueue.length > 0, 'Wave 2 spawns should be queued');

    // Clear Wave 2 as well -> +20 bonus (total 30)
    engine.spawnQueue = [];
    engine.helicopters = [];
    engine.planes = [];
    engine.paratroopers = [];
    engine.bombs = [];
    engine.step();
    assert.equal(engine.waveNoticeActive, true);
    for (let i = 0; i < WAVE_NOTICE_FRAMES; i++) engine.step();
    assert.equal(engine.wave, 3);
    assert.equal(engine.score, 30, 'Wave 2 completion must award +20 (total 30)');
});

test('Landed paratroopers stay unshootable (classic Sabotage rule), while airborne troopers remain shootable', () => {
    const engine = new SabotageEngine({ rng: fixedRng(0.5) });
    engine.spawnQueue = [{ type: 'helicopter', framesLeft: 9999 }];
    const landed = new Paratrooper(200, GROUND_SURFACE_Y - 15, fixedRng(0.5));
    landed.drift = 0;
    engine.paratroopers = [landed];
    engine.step();
    assert.equal(landed.state, 'landed_running');
    assert.equal(engine.landedCounts.left, 1);

    // Bullet overlapping landed paratrooper must NOT kill them or decrement landedCounts
    engine.bullets = [new Bullet(landed.x, landed.y + 7, -Math.PI / 2)];
    engine.step();
    assert.equal(landed.active, true, 'Landed paratrooper must stay alive');
    assert.equal(engine.landedCounts.left, 1, 'landedCounts must not be decremented');
    assert.equal(engine.score, 0, 'Shooting a landed paratrooper must award 0 points');

    // Airborne paratrooper is still shootable for PARATROOPER_SCORE
    const airborne = new Paratrooper(300, 200, fixedRng(0.5));
    airborne.drift = 0;
    engine.paratroopers.push(airborne);
    engine.bullets = [new Bullet(300, 207, -Math.PI / 2)];
    engine.step();
    assert.equal(airborne.state, 'shot_dead');
    assert.equal(engine.score, PARATROOPER_SCORE);
});

test('formatPoseForDisplay rounds pose numbers cleanly', () => {
    const formatted = formatPoseForDisplay({
        torsoLean: -0.18123,
        arm1: { angle: 2.6984, bend: -0.334 }
    });
    assert.equal(formatted.torsoLean, -0.18);
    assert.equal(formatted.arm1.angle, 2.7);
    assert.equal(formatted.arm1.bend, -0.33);
});
