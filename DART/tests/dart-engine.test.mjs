import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    DartEngine,
    Vec2,
    Earth,
    Asteroid,
    Missile,
    predictTrajectory,
    getLevelParams,
    GRAVITY_CONSTANT,
    EARTH_MASS,
    EARTH_RADIUS,
    MAX_CHARGE,
    ORBIT_CAPTURE_FRAMES,
    ORBIT_CAPTURE_MIN_SWEEP,
    LEVEL_TRANSITION_FRAMES,
    TRAJECTORY_STEPS
} from '../dart-engine.js';

function makeSeededRng(seed = 12345) {
    let s = seed >>> 0;
    return () => {
        s = (1664525 * s + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

describe('DartEngine (Project DART: Orbital Defense)', () => {
    it('performs Vec2 arithmetic and safely normalizes zero vectors', () => {
        const a = new Vec2(3, 4);
        const b = new Vec2(1, -2);
        assert.equal(a.mag(), 5);
        assert.deepEqual(a.add(b), new Vec2(4, 2));
        assert.deepEqual(a.sub(b), new Vec2(2, 6));
        assert.deepEqual(a.mult(2), new Vec2(6, 8));
        const norm = a.normalize();
        assert.ok(Math.abs(norm.mag() - 1) < 1e-9);
        assert.deepEqual(new Vec2(0, 0).normalize(), new Vec2(0, 0));
    });

    it('scales wave count and speed via getLevelParams', () => {
        assert.equal(getLevelParams(1).numRocks, 1);
        assert.equal(getLevelParams(3).numRocks, 1);
        assert.equal(getLevelParams(4).numRocks, 2);
        assert.equal(getLevelParams(7).numRocks, 3);
        assert.ok(getLevelParams(3).speedMod > getLevelParams(1).speedMod);
    });

    it('spawns curved collision-course asteroids that impact Earth under gravity (dart2.htm algorithm)', () => {
        const engine = new DartEngine({ width: 1280, height: 900, rng: makeSeededRng(77) });
        assert.equal(engine.asteroids.length, 1);
        assert.equal(engine.level, 1);
        assert.equal(engine.earthHealth, 100);

        // Verify multiple spawned asteroids are guaranteed to hit Earth within 500 frames
        for (let i = 0; i < 5; i++) {
            const ast = engine.spawnAsteroid(1.2);
            const pred = predictTrajectory(ast.pos, ast.vel, ast.radius, engine.earth, 500);
            assert.equal(pred.willHit, true, `Spawned asteroid #${i} should be on a collision course`);
            assert.ok(pred.impactPoint !== null);
        }
    });

    it('predicts both collision and escape trajectories up to 300 steps without NaN', () => {
        const earth = new Earth(640, 450);

        // Direct collision course
        const hitPred = predictTrajectory(new Vec2(640, 150), new Vec2(0, 3), 20, earth, TRAJECTORY_STEPS);
        assert.equal(hitPred.willHit, true);
        assert.ok(hitPred.impactPoint !== null);

        // Fast escaping tangent far from Earth
        const missPred = predictTrajectory(new Vec2(640, 100), new Vec2(12, 0), 15, earth, TRAJECTORY_STEPS);
        assert.equal(missPred.willHit, false);
        assert.equal(missPred.impactPoint, null);
        assert.ok(missPred.points.length > 50);

        // Singularity guard (starting right at center)
        const centerPred = predictTrajectory(new Vec2(640, 450), new Vec2(1, 0), 10, earth, 10);
        assert.equal(centerPred.willHit, true);
        assert.ok(Number.isFinite(centerPred.impactPoint.x));
    });

    it('charges kinetic impactors up to MAX_CHARGE and fires missiles with charge-scaled stats', () => {
        const engine = new DartEngine({ width: 1000, height: 800, rng: makeSeededRng(10) });
        engine.asteroids = [];
        engine.isTransitioning = true;
        engine.levelTransitionTimer = 9999;

        assert.equal(engine.beginCharge(), true);
        for (let i = 0; i < 60; i++) engine.step();
        assert.equal(engine.chargeLevel, MAX_CHARGE);

        const heavy = engine.releaseFire(engine.earth.pos.x + 200, engine.earth.pos.y);
        assert.ok(heavy instanceof Missile);
        assert.equal(heavy.charge, MAX_CHARGE);
        assert.equal(engine.chargeLevel, 0);
        assert.equal(engine.isCharging, false);

        // Compare with zero-charge tap shot
        engine.beginCharge();
        const tap = engine.releaseFire(engine.earth.pos.x + 200, engine.earth.pos.y);
        assert.ok(heavy.vel.mag() > tap.vel.mag(), 'Charged shot should be faster');
        assert.ok(heavy.mass > tap.mass, 'Charged shot should have greater mass');
        assert.ok(heavy.radius > tap.radius, 'Charged shot should be larger');

        // Zero-length aim vector (clicking Earth center) still produces unit direction
        const centerShot = new Missile(500, 400, 500, 400, 10);
        assert.ok(centerShot.vel.mag() > 0, 'Missile aimed at center must still move');
    });

    it('transfers momentum, damages & shrinks asteroids, and splits large asteroids cleanly without double-splicing', () => {
        const engine = new DartEngine({ width: 1000, height: 800, rng: makeSeededRng(21) });
        engine.asteroids = [];

        // Place a large asteroid (radius 30 -> maxHealth 180) and a bystander asteroid
        const big = new Asteroid(700, 400, 0, 0, 30, makeSeededRng(22));
        big.timeInOrbit = 250;
        const bystander = new Asteroid(200, 200, 0, 0, 18, makeSeededRng(23));
        engine.asteroids.push(bystander, big);

        // Tap hit: survives, gains momentum, shrinks, resets timeInOrbit
        const tap = new Missile(690, 400, 750, 400, 0);
        engine.missiles.push(tap);
        engine.step();

        assert.equal(engine.asteroids.length, 2, 'Large asteroid should survive a single tap');
        assert.equal(big.timeInOrbit, 0, 'Hit should reset orbital capture timer');
        assert.ok(big.vel.x > 0, 'Momentum should push asteroid in missile direction');
        assert.ok(big.radius < 30, 'Damaged asteroid should shrink slightly');

        // Two fully charged hits destroy big (radius 30 > 25) and split it into 2 fragments, preserving bystander
        big.health = 50;
        const killer = new Missile(big.pos.x - 5, big.pos.y, big.pos.x + 100, big.pos.y, MAX_CHARGE);
        engine.missiles.push(killer);
        const events = engine.step();

        assert.ok(events.some(e => e.type === 'asteroid_destroyed'));
        assert.equal(engine.asteroids.includes(bystander), true, 'Bystander must not be accidentally spliced');
        assert.equal(engine.asteroids.length, 3, '1 bystander + 2 half-radius fragments');
        const fragments = engine.asteroids.filter(a => a !== bystander);
        assert.equal(fragments.length, 2);
        assert.equal(fragments[0].originalRadius, 15);
    });

    it('triggers Orbital Capture (+1000 and mining laser) for a genuine orbit and rejects slow non-orbiting drift', () => {
        const engine = new DartEngine({ width: 1000, height: 800, rng: makeSeededRng(33) });
        engine.asteroids = [];

        // 1. Real circular orbit around Earth: r = 200, v_c = sqrt(G * M / r)
        const r = 200;
        const vc = Math.sqrt((GRAVITY_CONSTANT * EARTH_MASS) / r);
        const orbiter = new Asteroid(engine.earth.pos.x + r, engine.earth.pos.y, 0, vc, 18, makeSeededRng(34));
        engine.asteroids.push(orbiter);

        let captured = false;
        let maxSweep = 0;
        for (let i = 0; i < ORBIT_CAPTURE_FRAMES + 5; i++) {
            if (engine.asteroids[0]) {
                maxSweep = Math.max(maxSweep, engine.asteroids[0].orbitSweep);
            }
            const events = engine.step();
            if (events.some(e => e.type === 'orbital_capture')) {
                captured = true;
                break;
            }
        }
        assert.equal(captured, true, 'Real circular orbit should trigger Orbital Capture');
        assert.ok(maxSweep >= ORBIT_CAPTURE_MIN_SWEEP, `Expected orbitSweep >= ${ORBIT_CAPTURE_MIN_SWEEP}, got ${maxSweep}`);
        assert.equal(engine.score, 1000);
        assert.equal(engine.miningLasers.length, 1);
        assert.equal(engine.asteroids.length, 0);

        // Mining laser decays during step()
        for (let i = 0; i < 35; i++) engine.step();
        assert.equal(engine.miningLasers.length, 0);

        // 2. Non-orbiting asteroid with timeInOrbit > ORBIT_CAPTURE_FRAMES but negligible angular sweep must NOT trigger capture
        const engine2 = new DartEngine({ width: 1000, height: 800, rng: makeSeededRng(35) });
        engine2.asteroids = [];
        const drifter = new Asteroid(engine2.earth.pos.x + 250, engine2.earth.pos.y, 0.2, 0, 18, makeSeededRng(36));
        drifter.timeInOrbit = ORBIT_CAPTURE_FRAMES + 50;
        drifter.orbitSweep = 0.2;
        engine2.asteroids.push(drifter);

        const driftEvents = engine2.step();
        assert.equal(driftEvents.some(e => e.type === 'orbital_capture'), false, 'Low-sweep non-orbiting asteroid must not trigger Orbital Capture');
    });

    it('transitions to next level after clearing all asteroids and increments levelsCleared', () => {
        const engine = new DartEngine({ width: 1000, height: 800, rng: makeSeededRng(44) });
        engine.asteroids = [];

        const clearEvents = engine.step();
        assert.ok(clearEvents.some(e => e.type === 'level_cleared' && e.level === 1));
        assert.equal(engine.isTransitioning, true);
        assert.equal(engine.levelsCleared, 1);
        assert.equal(engine.score, 100);

        let startedLevel2 = false;
        for (let i = 0; i < LEVEL_TRANSITION_FRAMES; i++) {
            const evs = engine.step();
            if (evs.some(e => e.type === 'level_started' && e.level === 2)) {
                startedLevel2 = true;
            }
        }
        assert.equal(startedLevel2, true);
        assert.equal(engine.level, 2);
        assert.equal(engine.isTransitioning, false);
        assert.ok(engine.asteroids.length >= 1);
    });

    it('applies Earth damage on impact, triggers Game Over at 0 health, and restarts cleanly', () => {
        const engine = new DartEngine({ width: 1000, height: 800, rng: makeSeededRng(55) });
        engine.asteroids = [];
        // Massive fast rock right at Earth's edge
        const killer = new Asteroid(engine.earth.pos.x + EARTH_RADIUS + 5, engine.earth.pos.y, -15, 0, 40, makeSeededRng(56));
        engine.asteroids.push(killer);

        const events = engine.step();
        assert.ok(events.some(e => e.type === 'earth_hit'));
        assert.ok(events.some(e => e.type === 'game_over'));
        assert.equal(engine.earthHealth, 0);
        assert.equal(engine.isGameOver, true);
        assert.equal(engine.levelsCleared, 0, 'Dying on Level 1 must report 0 levels cleared');
        assert.ok(engine.particles.length >= 300, 'Earth destruction should spawn explosion particles');

        engine.startGame();
        assert.equal(engine.isGameOver, false);
        assert.equal(engine.earthHealth, 100);
        assert.equal(engine.level, 1);
        assert.equal(engine.score, 0);
        assert.equal(engine.asteroids.length, 1);
    });
});
