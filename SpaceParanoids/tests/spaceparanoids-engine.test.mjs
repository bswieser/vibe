import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    CONFIG,
    MAZE_LAYOUT,
    createInitialState,
    resetGame,
    startGame,
    togglePause,
    stepGame,
    firePlayerProjectile,
    hasLineOfSight,
    rayIntersectsAabb,
    aabbIntersectsAabb,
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

    it('patrols Recognizers cleanly along open corridors without clipping walls', () => {
        const state = createInitialState(MAZE_LAYOUT);
        const startPositions = state.enemies.map((e) => ({ id: e.id, x: e.x, z: e.z }));

        let seed = 12345;
        const seededRng = () => {
            seed = (1664525 * seed + 1013904223) >>> 0;
            return seed / 4294967296;
        };

        // Simulate 12 seconds of patrol at 20Hz
        let t = 1000;
        for (let i = 0; i < 240; i++) {
            t += 50;
            stepGame(state, {}, 0.05, t, seededRng);
            for (const enemy of state.enemies) {
                if (!enemy.isAlive) continue;
                for (const wall of state.wallBoxes) {
                    assert.equal(
                        aabbIntersectsAabb(enemy.box, wall),
                        false,
                        `Enemy ${enemy.id} clipped wall at (${enemy.x.toFixed(2)}, ${enemy.z.toFixed(2)})`
                    );
                }
            }
        }

        // Every Recognizer should have traveled meaningfully along open corridors
        let movedCount = 0;
        for (const sp of startPositions) {
            const e = state.enemies.find((en) => en.id === sp.id);
            const distMoved = Math.hypot(e.x - sp.x, e.z - sp.z);
            if (distMoved > 2.0) movedCount++;
        }
        assert.equal(movedCount, startPositions.length, `Expected all 6 Recognizers to patrol (>2u), only ${movedCount} moved`);
    });

    it('turns Recognizers toward player in LOS, maintains combat distance, and tracks hit flash & score', () => {
        const state = createInitialState(MAZE_LAYOUT);
        const enemy = state.enemies[0];
        // Place enemy in direct corridor south of player, too close (< ENEMY_PREFERRED_MIN_DIST)
        enemy.x = state.player.x;
        enemy.z = state.player.z + 5.0;
        enemy.yaw = Math.PI; // Facing away initially
        enemy.box = makeAabb(enemy.x, 1.75, enemy.z, CONFIG.ENEMY_HALF_W, CONFIG.ENEMY_HALF_H, CONFIG.ENEMY_HALF_D);
        state.enemies = [enemy];
        state.enemiesLeft = 1;

        const startDist = Math.hypot(enemy.x - state.player.x, enemy.z - state.player.z);
        let t = 1000;
        for (let i = 0; i < 30; i++) {
            t += 50;
            stepGame(state, {}, 0.05, t, fixedRng());
        }
        const newDist = Math.hypot(enemy.x - state.player.x, enemy.z - state.player.z);
        assert.ok(newDist > startDist + 0.5, `Expected close enemy in LOS to retreat (${newDist} > ${startDist})`);

        // Enemy should turn to face player (toward -Z => yaw ≈ ±PI? Wait: atan2(dx=0, dz<0) = Math.PI)
        const expectedYaw = Math.atan2(state.player.x - enemy.x, state.player.z - enemy.z);
        let yawErr = Math.abs(enemy.yaw - expectedYaw);
        if (yawErr > Math.PI) yawErr = Math.PI * 2 - yawErr;
        assert.ok(yawErr < 0.2, `Expected enemy to turn toward player in LOS, yaw error=${yawErr}`);

        // Firing and hitting enemy should update lastHitTime and score
        const fireRes = firePlayerProjectile(state, t, fixedRng());
        assert.equal(fireRes.fired, true);
        for (let i = 0; i < 15 && state.projectiles.length > 0; i++) {
            t += 50;
            stepGame(state, {}, 0.05, t, fixedRng());
        }
        assert.equal(enemy.health, CONFIG.ENEMY_HEALTH_POINTS - 1);
        assert.ok(enemy.lastHitTime > 1000, 'Expected enemy.lastHitTime to record hit flash timestamp');
        assert.ok(state.score >= CONFIG.SCORE_ENEMY_HIT, 'Expected score to increase on enemy hit');
    });

    it('supports ready start phase and pause toggling cleanly', () => {
        const state = createInitialState(MAZE_LAYOUT, { initialPhase: 'ready' });
        assert.equal(state.phase, 'ready');
        const initialEnemyPos = state.enemies.map((e) => ({ x: e.x, z: e.z }));

        // Simulation stays frozen while ready
        stepGame(state, { forward: true, fire: true }, 0.1, 1000, fixedRng());
        assert.equal(state.elapsedSec, 0);
        assert.equal(state.projectiles.length, 0);
        assert.deepEqual(state.enemies.map((e) => ({ x: e.x, z: e.z })), initialEnemyPos);

        // Start game
        assert.equal(startGame(state), true);
        assert.equal(state.phase, 'playing');
        stepGame(state, { forward: true }, 0.1, 1100, fixedRng());
        assert.ok(state.elapsedSec > 0);

        // Pause freezes elapsed time and movement
        assert.equal(togglePause(state), true);
        assert.equal(state.phase, 'paused');
        const pausedTime = state.elapsedSec;
        const pausedZ = state.player.z;
        stepGame(state, { forward: true }, 0.1, 1200, fixedRng());
        assert.equal(state.elapsedSec, pausedTime);
        assert.equal(state.player.z, pausedZ);

        // Unpause resumes
        assert.equal(togglePause(state), false);
        assert.equal(state.phase, 'playing');
    });
});
