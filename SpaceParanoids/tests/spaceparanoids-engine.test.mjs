import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    CONFIG,
    MAZE_LAYOUT,
    createInitialState,
    resetGame,
    stepGame,
    firePlayerProjectile,
    hasLineOfSight,
    rayIntersectsAabb,
    makeAabb,
    getCameraPosition
} from '../spaceparanoids-engine.js';

const fixedRng = (v = 0.5) => () => v;

describe('SpaceParanoids Engine', () => {
    it('initializes maze walls, 6 Recognizer enemies, and player facing down open corridor', () => {
        const state = createInitialState(MAZE_LAYOUT);
        assert.equal(state.phase, 'playing');
        assert.equal(state.enemies.length, 6);
        assert.equal(state.enemiesLeft, 6);
        assert.equal(state.player.health, CONFIG.PLAYER_MAX_HEALTH);
        assert.equal(state.player.turretElevation, 0);
        assert.equal(state.player.yaw, CONFIG.INITIAL_PLAYER_YAW);
        assert.ok(state.wallBoxes.length > 40);
    });

    it('moves tank forward with wall collision and slides cleanly along walls', () => {
        const state = createInitialState(MAZE_LAYOUT);
        const startZ = state.player.z;

        // Facing South (+Z), moving forward increases Z along open corridor (r=1..5, c=1)
        stepGame(state, { forward: true }, 0.1, 1000, fixedRng());
        assert.ok(state.player.z > startZ, 'Expected tank to advance south (+Z)');

        // Turning left increases yaw; turret elevation clamps within [-20, 35]
        const startYaw = state.player.yaw;
        stepGame(state, { turnLeft: true, elevUp: true }, 0.1, 1100, fixedRng());
        assert.ok(state.player.yaw > startYaw);
        assert.ok(state.player.turretElevation > 0);

        for (let i = 0; i < 40; i++) stepGame(state, { elevUp: true }, 0.1, 1200 + i * 100, fixedRng());
        assert.equal(state.player.turretElevation, CONFIG.TURRET_MAX_ELEVATION);

        for (let i = 0; i < 60; i++) stepGame(state, { elevDown: true }, 0.1, 6000 + i * 100, fixedRng());
        assert.equal(state.player.turretElevation, CONFIG.TURRET_MIN_ELEVATION);
    });

    it('blocks solid-wall line-of-sight accurately via 3D Ray-AABB slab test', () => {
        const wall = makeAabb(0, 2.5, 0, 2.5, 2.5, 2.5);
        const hit = rayIntersectsAabb({ x: 0, y: 2, z: -10 }, { x: 0, y: 0, z: 1 }, wall, 20);
        assert.ok(hit !== null && Math.abs(hit - 7.5) < 1e-6);

        assert.equal(hasLineOfSight({ x: 0, y: 2, z: -10 }, { x: 0, y: 2, z: 10 }, [wall]), false);
        assert.equal(hasLineOfSight({ x: 0, y: 2, z: -10 }, { x: 0, y: 2, z: -4 }, [wall]), true);
    });

    it('enforces fire cooldown and applies distance-delayed gravity after 4.0 units XZ', () => {
        const state = createInitialState(MAZE_LAYOUT);
        const r1 = firePlayerProjectile(state, 1000, fixedRng());
        assert.equal(r1.fired, true);
        assert.equal(state.projectiles.length, 1);

        // Cooldown prevents instant double-fire
        const r2 = firePlayerProjectile(state, 1050, fixedRng());
        assert.equal(r2.fired, false);

        // First step: < 4 units traveled -> gravity inactive, vy remains 0
        stepGame(state, {}, 0.05, 1050, fixedRng());
        assert.equal(state.projectiles[0].gravityActive, false);
        assert.equal(state.projectiles[0].vy, 0);

        // Advance past 4.0 units (at 22 u/s, 0.25s = 5.5 units)
        for (let i = 1; i <= 5; i++) {
            stepGame(state, {}, 0.05, 1050 + i * 50, fixedRng());
        }
        assert.equal(state.projectiles[0].gravityActive, true);
        assert.ok(state.projectiles[0].vy < 0, 'Expected downward vertical velocity after gravity activates');
    });

    it('detonates point-blank shots into a wall instead of tunneling through', () => {
        const state = createInitialState(MAZE_LAYOUT);
        // Face North (-Z) right up against the north wall at r=0
        state.player.yaw = 0;
        const wallZ = state.wallBoxes.find((b) => b.minX <= state.player.x && b.maxX >= state.player.x && b.maxZ < state.player.z).maxZ;
        state.player.z = wallZ + 0.5;

        const res = firePlayerProjectile(state, 1000, fixedRng());
        assert.equal(res.fired, true);
        assert.equal(res.hitWallImmediately, true);
        assert.equal(state.projectiles.length, 0);
        assert.equal(state.effects.length, 1);
    });

    it('destroys a Recognizer in 3 hits and transitions to won when last enemy dies', () => {
        const state = createInitialState(MAZE_LAYOUT);
        // Isolate a single enemy directly ahead of player
        const enemy = state.enemies[0];
        enemy.x = state.player.x;
        enemy.z = state.player.z + 6;
        enemy.box = makeAabb(enemy.x, 1.75, enemy.z, CONFIG.ENEMY_HALF_W, CONFIG.ENEMY_HALF_H, CONFIG.ENEMY_HALF_D);
        state.enemies = [enemy];
        state.enemiesLeft = 1;

        let t = 1000;
        for (let shot = 0; shot < CONFIG.ENEMY_HEALTH_POINTS; shot++) {
            const fireRes = firePlayerProjectile(state, t, fixedRng());
            assert.equal(fireRes.fired, true);
            for (let step = 0; step < 10 && state.projectiles.length > 0; step++) {
                t += 50;
                stepGame(state, {}, 0.05, t, fixedRng());
            }
            t += CONFIG.PLAYER_FIRE_COOLDOWN_MS;
        }

        assert.equal(state.enemiesLeft, 0);
        assert.equal(state.phase, 'won');
    });

    it('damages player on enemy projectile hit and triggers game_over at 0 integrity', () => {
        const state = createInitialState(MAZE_LAYOUT);
        const cam = getCameraPosition(state.player);

        // Direct hit with 10 health remaining -> game_over
        state.player.health = CONFIG.ENEMY_PROJECTILE_DAMAGE;
        state.enemyProjectiles.push({
            id: 500,
            x: cam.x,
            y: cam.y,
            z: cam.z,
            vx: 0,
            vy: 0,
            vz: 0,
            spawnTime: 1000,
            lifeTime: 4000,
            radius: 0.2,
            expansionRate: 0.6,
            opacity: 1,
            isPlayerProjectile: false
        });

        const events = stepGame(state, {}, 0.016, 1016, fixedRng());
        assert.ok(events.includes('player_hit'));
        assert.ok(events.includes('game_over'));
        assert.equal(state.player.health, 0);
        assert.equal(state.phase, 'game_over');

        resetGame(state, MAZE_LAYOUT);
        assert.equal(state.phase, 'playing');
        assert.equal(state.player.health, CONFIG.PLAYER_MAX_HEALTH);
        assert.equal(state.enemiesLeft, 6);
    });
});
