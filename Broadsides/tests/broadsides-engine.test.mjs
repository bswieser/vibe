import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    TWO_PI,
    normalizeAngle,
    shortestAngleDiff,
    determineTurnDirection,
    windCardinalFromRadians,
    toroidalDelta,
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

    it('adjusts and clamps player sail settings between 0 and 5 (defaulting to 1)', () => {
        const engine = new BroadsidesEngine({ seed: 1 });
        assert.equal(engine.playerShip.currentSailSetting, 1);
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
        assert.equal(engine.stats.aiShots, 3, 'AI should fire aligned starboard broadside across North 0/2PI seam');
        assert.ok(engine.aiShip.starboardReloadTimer > 0, 'Starboard battery should enter reload');
        assert.equal(engine.aiShip.portReloadTimer, 0, 'Unfired port battery should remain loaded');

        // Critically damaged AI within flee range should go full sail (5)
        engine.aiShip.hullHealth = 20;
        engine.step(16.67);
        assert.equal(engine.aiShip.currentSailSetting, 5);
    });

    it('tracks independent port and starboard reload timers cleanly', () => {
        const engine = new BroadsidesEngine({ seed: 55 });

        // Fire port only -> 3 projectiles, starboard still ready!
        assert.equal(engine.firePlayerBroadside('port'), true);
        assert.equal(engine.projectiles.length, 3);
        assert.ok(engine.playerShip.portReloadTimer > 0);
        assert.equal(engine.playerShip.starboardReloadTimer, 0);
        assert.equal(engine.firePlayerBroadside('port'), false, 'Port should be reloading');

        // Starboard can still fire immediately
        assert.equal(engine.firePlayerBroadside('starboard'), true);
        assert.equal(engine.projectiles.length, 6);
        assert.ok(engine.playerShip.starboardReloadTimer > 0);

        // Wait half reload, ensure still locked; wait full reload -> both ready again
        engine.step(1500, { clamp: false });
        assert.equal(engine.firePlayerBroadside('port'), false);
        assert.equal(engine.firePlayerBroadside('starboard'), false);

        engine.step(1600, { clamp: false });
        assert.equal(engine.playerShip.portReloadTimer, 0);
        assert.equal(engine.playerShip.starboardReloadTimer, 0);
        // Backwards-compatible ship.fire() with no args defaults to 'both' (6 projectiles)
        const bothVolley = engine.playerShip.fire();
        assert.equal(bothVolley.length, 6);
    });

    it('uses toroidal shortest delta for AI targeting and wraps projectiles cleanly within lifeFrames', () => {
        const d = toroidalDelta(770, 300, 30, 300, 800, 600);
        assert.equal(d.dx, 60, 'Shortest horizontal wrap delta from 770 to 30 on width 800 is +60');
        assert.equal(d.dy, 0);

        const engine = new BroadsidesEngine({ seed: 88 });
        // Place player near West edge (x=30) and AI near East edge (x=770), 60px apart across seam
        // Facing North (0), AI starboard broadside (+PI/2) points East across the wrapped seam right at player!
        engine.playerShip.x = 30;
        engine.playerShip.y = 300;
        engine.aiShip.x = 770;
        engine.aiShip.y = 300;
        engine.aiShip.angle = 0;

        engine.step(16.67);
        assert.equal(engine.stats.aiShots, 3, 'AI should target and fire across wrapped ocean edge');

        // Projectile wraps across right boundary and expires after lifeFrames
        const p = new Projectile({
            x: 798,
            y: 300,
            angle: Math.PI / 2, // East
            speed: 6,
            owner: 'player',
            damage: 10,
            sailDamage: 15,
            lifeFrames: 10
        });
        p.update(1, 800, 600);
        assert.ok(p.x >= 0 && p.x < 10, `Projectile should wrap cleanly past x=800, got ${p.x}`);
        for (let i = 0; i < 10; i++) p.update(1, 800, 600);
        assert.ok(p.lifeFrames <= 0, 'Wrapped projectile must still expire by lifeFrames');
    });

    it('grants dismasted ships emergency jury-rig mobility and eventual jury-rig sail patch', () => {
        const engine = new BroadsidesEngine({ seed: 33, windDirection: 0, windSpeed: 5 });
        const ship = engine.playerShip;
        ship.sailHealth = 0;
        ship.currentSailSetting = 5;
        ship.angle = 0;
        ship.speed = 0;

        const maxSpd = ship.calculateEffectiveMaxSpeed(engine.wind);
        assert.ok(maxSpd > 0, `Dismasted ship with sails raised must retain jury-rig speed, got ${maxSpd}`);
        assert.ok(Math.abs(maxSpd - 2.5 * 0.12) < 1e-6, `Expected 0.12x jury-rig speed, got ${maxSpd}`);

        const startY = ship.y;
        for (let i = 0; i < 20; i++) engine.step(16.67);
        assert.ok(ship.y < startY, 'Dismasted ship must still make forward headway under jury-rig');

        // Advancing past juryRigRepairMs restores emergency canvas so battles cannot soft-lock
        engine.step(engine.config.juryRigRepairMs, { clamp: false });
        assert.ok(ship.sailHealth >= engine.config.juryRigRestoredSailHealth, 'Jury-rig repair should restore emergency sails');
    });

    it('scales AI reload time by difficulty (easy / normal / admiral)', () => {
        const easy = new BroadsidesEngine({ seed: 1, difficulty: 'easy' });
        const normal = new BroadsidesEngine({ seed: 1, difficulty: 'normal' });
        const admiral = new BroadsidesEngine({ seed: 1, difficulty: 'admiral' });

        assert.ok(easy.aiShip.cannons.reloadTimeMs > normal.aiShip.cannons.reloadTimeMs);
        assert.ok(admiral.aiShip.cannons.reloadTimeMs < normal.aiShip.cannons.reloadTimeMs);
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
