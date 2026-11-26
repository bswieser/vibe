import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    TWO_PI,
    normalizeAngle,
    shortestAngleDiff,
    determineTurnDirection,
    windCardinalFromRadians,
    BroadsidesEngine,
    Projectile
} from '../broadsides-engine.js';

describe('Broadsides angle & wind math', () => {
    it('normalizes positive and negative angles into [0, 2*PI)', () => {
        assert.ok(Math.abs(normalizeAngle(0) - 0) < 1e-9);
        assert.ok(Math.abs(normalizeAngle(-Math.PI / 2) - (3 * Math.PI) / 2) < 1e-9);
        assert.ok(Math.abs(normalizeAngle(TWO_PI + 0.5) - 0.5) < 1e-9);
    });

    it('computes shortestAngleDiff and turn direction cleanly across 0/2PI boundary', () => {
        const nearNorthWest = TWO_PI - 0.1;
        const nearNorthEast = 0.1;
        const diff = shortestAngleDiff(nearNorthWest, nearNorthEast);
        assert.ok(Math.abs(diff - 0.2) < 1e-9, `Expected +0.2, got ${diff}`);
        assert.equal(determineTurnDirection(nearNorthWest, nearNorthEast), 1);
        assert.equal(determineTurnDirection(nearNorthEast, nearNorthWest), -1);
        assert.equal(determineTurnDirection(1.0, 1.02), 0);
    });

    it('maps wind radians to 16-point cardinal directions', () => {
        assert.deepEqual(windCardinalFromRadians(0), { degrees: 0, cardinal: 'N' });
        assert.deepEqual(windCardinalFromRadians(Math.PI / 2), { degrees: 90, cardinal: 'E' });
        assert.deepEqual(windCardinalFromRadians(Math.PI), { degrees: 180, cardinal: 'S' });
        assert.deepEqual(windCardinalFromRadians((3 * Math.PI) / 2), { degrees: 270, cardinal: 'W' });
    });
});

describe('BroadsidesEngine sailing physics & safety', () => {
    it('applies wind effectiveness for running, reaching, and in irons', () => {
        const engine = new BroadsidesEngine({ seed: 10, windDirection: 0, windSpeed: 5 });
        const ship = engine.playerShip;
        ship.currentSailSetting = 5;

        // Running with wind (North = 0)
        ship.angle = 0;
        assert.ok(Math.abs(ship.calculateEffectiveMaxSpeed(engine.wind) - 2.5) < 1e-9);

        // Reaching across wind (East = PI/2)
        ship.angle = Math.PI / 2;
        assert.ok(Math.abs(ship.calculateEffectiveMaxSpeed(engine.wind) - 2.5 * 0.7) < 1e-9);

        // In irons directly into wind (South = PI)
        ship.angle = Math.PI;
        assert.ok(Math.abs(ship.calculateEffectiveMaxSpeed(engine.wind) - 2.5 * 0.05) < 1e-9);
    });

    it('never produces NaN angle or position when sailHealth reaches 0', () => {
        const engine = new BroadsidesEngine({ seed: 42, windDirection: 0, windSpeed: 5 });
        engine.playerShip.sailHealth = 0;
        engine.playerShip.currentSailSetting = 5;
        engine.setPlayerInput({ left: true });

        for (let i = 0; i < 30; i++) {
            engine.step(16.67);
        }

        assert.ok(Number.isFinite(engine.playerShip.angle), 'Angle must stay finite at 0 sail health');
        assert.ok(Number.isFinite(engine.playerShip.x), 'X must stay finite at 0 sail health');
        assert.ok(Number.isFinite(engine.playerShip.y), 'Y must stay finite at 0 sail health');
    });

    it('adjusts and clamps player sail settings between 0 and 5', () => {
        const engine = new BroadsidesEngine({ seed: 1 });
        assert.equal(engine.playerShip.currentSailSetting, 0);
        engine.adjustPlayerSail(-2);
        assert.equal(engine.playerShip.currentSailSetting, 0);
        engine.adjustPlayerSail(3);
        assert.equal(engine.playerShip.currentSailSetting, 3);
        engine.setPlayerSailSetting(9);
        assert.equal(engine.playerShip.currentSailSetting, 5);
    });

    it('shifts wind direction and speed within bounds every 15s of simulation time', () => {
        const engine = new BroadsidesEngine({ seed: 77, windDirection: 0, windSpeed: 5 });
        engine.step(15000, { clamp: false });
        assert.ok(engine.wind.speed >= 2 && engine.wind.speed <= 7);
        assert.notEqual(engine.wind.direction, 0);
    });
});

describe('BroadsidesEngine combat, collisions & AI', () => {
    it('fires 6 projectiles per broadside and enforces deterministic 3000ms reload', () => {
        const engine = new BroadsidesEngine({ seed: 99 });
        assert.equal(engine.firePlayerBroadside(), true);
        assert.equal(engine.projectiles.length, 6);
        assert.equal(engine.firePlayerBroadside(), false, 'Cannot fire immediately while reloading');

        engine.step(1500, { clamp: false });
        assert.equal(engine.firePlayerBroadside(), false, 'Still reloading at 1500ms');

        engine.step(1500, { clamp: false });
        assert.equal(engine.firePlayerBroadside(), true, 'Ready again at 3000ms');
    });

    it('resolves multiple simultaneous projectile hits without skipping any (reverse splice)', () => {
        // rng >= 0.3 guarantees all hits strike hull (testing all 3 simultaneous hits are processed)
        const engine = new BroadsidesEngine({ rng: () => 0.99 });
        engine.aiShip.hullHealth = 30;

        // Place 3 player cannonballs directly on AI ship
        for (let i = 0; i < 3; i++) {
            engine.projectiles.push(new Projectile({
                x: engine.aiShip.x,
                y: engine.aiShip.y,
                angle: 0,
                speed: 0,
                owner: 'player',
                damage: 10,
                sailDamage: 15
            }));
        }

        engine.step(16.67);
        assert.equal(engine.stats.playerHits, 3);
        assert.equal(engine.aiShip.hullHealth, 0);
        assert.equal(engine.projectiles.length, 0);
        assert.equal(engine.gameOver, true);
        assert.equal(engine.gameWinner, 'player');
    });

    it('handles exact zero-distance ramming without NaN and detects simultaneous sinking draw', () => {
        const engine = new BroadsidesEngine({ seed: 12 });
        engine.playerShip.x = 400;
        engine.playerShip.y = 300;
        engine.aiShip.x = 400;
        engine.aiShip.y = 300;
        engine.playerShip.hullHealth = 0.1;
        engine.aiShip.hullHealth = 0.1;

        engine.step(16.67);
        assert.ok(Number.isFinite(engine.playerShip.x) && Number.isFinite(engine.aiShip.x));
        assert.equal(engine.gameOver, true);
        assert.equal(engine.gameWinner, 'draw');
    });

    it('AI fires broadside across the 0/2PI North boundary and flees when critically damaged', () => {
        const engine = new BroadsidesEngine({ seed: 21 });
        // Place AI due South of player facing West (~3*PI/2), so starboard broadside points North (~0)
        engine.playerShip.x = 400;
        engine.playerShip.y = 200;
        engine.aiShip.x = 400;
        engine.aiShip.y = 400;
        engine.aiShip.angle = (3 * Math.PI) / 2 + 0.04; // Starboard broadside is 0.04 rad (near 0)
        engine.aiShip.hullHealth = 100;

        engine.step(16.67);
        assert.equal(engine.stats.aiShots, 6, 'AI should fire broadside across North 0/2PI seam');

        // Critically damaged AI within flee range should go full sail (5)
        engine.aiShip.hullHealth = 20;
        engine.step(16.67);
        assert.equal(engine.aiShip.currentSailSetting, 5);
    });

    it('produces deterministic trajectories under identical seeds', () => {
        const a = new BroadsidesEngine({ seed: 2026 });
        const b = new BroadsidesEngine({ seed: 2026 });
        a.setPlayerSailSetting(4);
        b.setPlayerSailSetting(4);
        a.setPlayerInput({ right: true, fire: true });
        b.setPlayerInput({ right: true, fire: true });

        for (let i = 0; i < 60; i++) {
            a.step(16.67);
            b.step(16.67);
        }

        assert.deepEqual(a.getSnapshot(), b.getSnapshot());
    });
});
