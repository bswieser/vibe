/**
 * @file SpaceParanoids/spaceparanoids-engine.js
 * @description Pure, zero-DOM 3D vector tank simulation engine for Space Paranoids.
 */

export const MAZE_LAYOUT = Object.freeze([
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [1, 2, 0, 0, 1, 0, 3, 0, 0, 0, 1, 0, 3, 0, 1],
    [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1],
    [1, 0, 1, 3, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1],
    [1, 0, 1, 1, 1, 1, 0, 3, 0, 1, 1, 0, 1, 0, 1],
    [1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 1],
    [1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1, 0, 1],
    [1, 3, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 3, 0, 1],
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
]);

export const CONFIG = Object.freeze({
    CELL_SIZE: 5,
    WALL_HEIGHT: 5,

    PLAYER_START_HEIGHT: 1.0,
    CAMERA_HEIGHT_OFFSET: 0.8,
    PLAYER_SPEED: 3.5,
    PLAYER_TURN_SPEED: Math.PI / 2,
    PLAYER_MAX_HEALTH: 100,
    PLAYER_HALF_EXTENT: 0.35,
    PLAYER_HIT_RADIUS: 0.7,
    PLAYER_FIRE_COOLDOWN_MS: 250,
    INITIAL_PLAYER_YAW: Math.PI, // Face South (+Z) down the open corridor

    PROJECTILE_SPEED: 22,
    GRAVITY: 9.8,
    PLAYER_PROJECTILE_LIFETIME_MS: 3500,
    PLAYER_PROJECTILE_STRAIGHT_DISTANCE: 4.0,
    PLAYER_MUZZLE_OFFSET: 0.8,
    PLAYER_PROJECTILE_HALF_SIZE: 0.16,

    TURRET_MIN_ELEVATION: -20,
    TURRET_MAX_ELEVATION: 35,
    TURRET_ELEVATION_SPEED: 45, // degrees per second
    RETICLE_ELEVATION_FACTOR: 0.7,

    ENEMY_HEALTH_POINTS: 3,
    ENEMY_PROJECTILE_SPEED: 12,
    ENEMY_PROJECTILE_DAMAGE: 10,
    ENEMY_FIRE_RATE_MS: 2500,
    ENEMY_AIM_SPREAD: 0.15,
    ENEMY_PROJECTILE_LIFETIME_MS: 4000,
    ENEMY_PROJECTILE_GRAVITY_FACTOR: 0.3,
    ENEMY_PROJECTILE_START_RADIUS: 0.05,
    ENEMY_PROJECTILE_EXPANSION_RATE: 0.6,
    ENEMY_EYE_HEIGHT: 2.0,
    ENEMY_HALF_W: 1.5,
    ENEMY_HALF_H: 1.75,
    ENEMY_HALF_D: 1.25
});

let nextId = 1;

/**
 * Converts a 2D maze grid cell (row, col) to centered 3D world XZ coordinates.
 */
export function gridToWorld(row, col, layout = MAZE_LAYOUT) {
    const numRows = layout.length;
    const numCols = layout[0].length;
    return {
        x: (col - numCols / 2 + 0.5) * CONFIG.CELL_SIZE,
        z: (row - numRows / 2 + 0.5) * CONFIG.CELL_SIZE
    };
}

/**
 * Creates a 3D AABB from center and half-extents.
 */
export function makeAabb(cx, cy, cz, hx, hy, hz) {
    return {
        minX: cx - hx, maxX: cx + hx,
        minY: cy - hy, maxY: cy + hy,
        minZ: cz - hz, maxZ: cz + hz
    };
}

/**
 * Checks whether two 3D AABBs intersect.
 */
export function aabbIntersectsAabb(a, b) {
    return (
        a.minX <= b.maxX && a.maxX >= b.minX &&
        a.minY <= b.maxY && a.maxY >= b.minY &&
        a.minZ <= b.maxZ && a.maxZ >= b.minZ
    );
}

/**
 * Checks whether a 3D AABB intersects a sphere.
 */
export function aabbIntersectsSphere(box, center, radius) {
    const cx = Math.max(box.minX, Math.min(center.x, box.maxX));
    const cy = Math.max(box.minY, Math.min(center.y, box.maxY));
    const cz = Math.max(box.minZ, Math.min(center.z, box.maxZ));
    const dx = cx - center.x;
    const dy = cy - center.y;
    const dz = cz - center.z;
    return dx * dx + dy * dy + dz * dz <= radius * radius;
}

/**
 * Exact 3D Ray-AABB slab intersection test.
 * Returns entry distance t in [0, maxDist] or null if no hit.
 */
export function rayIntersectsAabb(origin, dir, box, maxDist = Infinity) {
    let tmin = 0;
    let tmax = maxDist;

    const axes = [
        [origin.x, dir.x, box.minX, box.maxX],
        [origin.y, dir.y, box.minY, box.maxY],
        [origin.z, dir.z, box.minZ, box.maxZ]
    ];

    for (const [o, d, bMin, bMax] of axes) {
        if (Math.abs(d) < 1e-8) {
            if (o < bMin || o > bMax) return null;
        } else {
            let t1 = (bMin - o) / d;
            let t2 = (bMax - o) / d;
            if (t1 > t2) {
                const tmp = t1;
                t1 = t2;
                t2 = tmp;
            }
            if (t1 > tmin) tmin = t1;
            if (t2 < tmax) tmax = t2;
            if (tmin > tmax) return null;
        }
    }
    return tmin >= 0 && tmin <= maxDist ? tmin : null;
}

/**
 * Checks whether a clear 3D sightline exists between origin and target against solid wall boxes.
 */
export function hasLineOfSight(origin, target, wallBoxes) {
    const dx = target.x - origin.x;
    const dy = target.y - origin.y;
    const dz = target.z - origin.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 1e-6) return true;

    const dir = { x: dx / dist, y: dy / dist, z: dz / dist };
    for (const wall of wallBoxes) {
        const hit = rayIntersectsAabb(origin, dir, wall, dist);
        if (hit !== null && hit < dist - 1e-3) {
            return false;
        }
    }
    return true;
}

/**
 * Computes orthonormal camera basis vectors from yaw (radians) and pitch (degrees).
 * yaw = 0 faces -Z; positive yaw turns left (+counter-clockwise from above).
 * positive pitch looks upward (+Y).
 */
export function getCameraBasis(yaw, pitchDeg) {
    const pitch = (pitchDeg * Math.PI) / 180;
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);

    const forward = {
        x: -sinY * cosP,
        y: sinP,
        z: -cosY * cosP
    };
    const right = {
        x: cosY,
        y: 0,
        z: -sinY
    };
    // up = right x forward
    const up = {
        x: right.y * forward.z - right.z * forward.y,
        y: right.z * forward.x - right.x * forward.z,
        z: right.x * forward.y - right.y * forward.x
    };
    return { forward, right, up };
}

/**
 * Returns the world-space eye/camera position of the player tank.
 */
export function getCameraPosition(player) {
    return {
        x: player.x,
        y: player.y + CONFIG.CAMERA_HEIGHT_OFFSET,
        z: player.z
    };
}

function makePlayerBox(x, y, z) {
    const halfH = CONFIG.PLAYER_START_HEIGHT / 2;
    return makeAabb(x, y - halfH, z, CONFIG.PLAYER_HALF_EXTENT, halfH, CONFIG.PLAYER_HALF_EXTENT);
}

function collidesAnyWall(box, wallBoxes) {
    for (const w of wallBoxes) {
        if (aabbIntersectsAabb(box, w)) return true;
    }
    return false;
}

function spawnHitEffect(state, pos, color, numSparks, size, duration, now, rng) {
    const sparks = [];
    for (let i = 0; i < numSparks; i++) {
        const angle = (i / numSparks) * Math.PI * 2 + (rng() - 0.5) * 0.5;
        const length = size * (0.5 + rng() * 0.5);
        sparks.push({
            dx: Math.cos(angle) * length,
            dy: Math.sin(angle) * length,
            dz: (rng() - 0.5) * length * 0.5
        });
    }
    state.effects.push({
        id: nextId++,
        type: 'hit',
        x: pos.x,
        y: pos.y,
        z: pos.z,
        color,
        spawnTime: now,
        duration,
        sparks
    });
}

function spawnExplosionEffect(state, pos, now, rng, numParticles = 24, color = '#ff0000', size = 0.3, speed = 6, duration = 800) {
    const particles = [];
    for (let i = 0; i < numParticles; i++) {
        const pSize = size * (0.5 + rng());
        particles.push({
            x: 0,
            y: 0,
            z: 0,
            dx: (rng() - 0.5) * pSize,
            dy: (rng() - 0.5) * pSize,
            dz: (rng() - 0.5) * pSize,
            vx: (rng() - 0.5) * speed,
            vy: (rng() - 0.5) * speed,
            vz: (rng() - 0.5) * speed
        });
    }
    state.effects.push({
        id: nextId++,
        type: 'explosion',
        x: pos.x,
        y: pos.y,
        z: pos.z,
        color,
        spawnTime: now,
        duration,
        particles
    });
}

/**
 * Builds initial Space Paranoids game state from a maze layout.
 */
export function createInitialState(layout = MAZE_LAYOUT) {
    const wallBoxes = [];
    const wallCells = [];
    const enemies = [];
    let playerStart = { x: 0, z: 0 };
    let foundStart = false;

    const halfCell = CONFIG.CELL_SIZE / 2;
    const halfWallH = CONFIG.WALL_HEIGHT / 2;

    for (let r = 0; r < layout.length; r++) {
        for (let c = 0; c < layout[r].length; c++) {
            const cell = layout[r][c];
            const { x, z } = gridToWorld(r, c, layout);
            if (cell === 1) {
                wallCells.push({ r, c, x, z });
                wallBoxes.push(makeAabb(x, halfWallH, z, halfCell, halfWallH, halfCell));
            } else if (cell === 2 && !foundStart) {
                playerStart = { x, z };
                foundStart = true;
            } else if (cell === 3) {
                enemies.push({
                    id: nextId++,
                    x,
                    y: 1.0,
                    z,
                    yaw: 0,
                    health: CONFIG.ENEMY_HEALTH_POINTS,
                    isAlive: true,
                    lastShotTime: -Infinity,
                    box: makeAabb(x, 1.75, z, CONFIG.ENEMY_HALF_W, CONFIG.ENEMY_HALF_H, CONFIG.ENEMY_HALF_D)
                });
            }
        }
    }

    return {
        layout,
        wallCells,
        wallBoxes,
        player: {
            x: playerStart.x,
            y: CONFIG.PLAYER_START_HEIGHT,
            z: playerStart.z,
            yaw: CONFIG.INITIAL_PLAYER_YAW,
            turretElevation: 0,
            health: CONFIG.PLAYER_MAX_HEALTH,
            lastShotTime: -Infinity
        },
        enemies,
        enemiesLeft: enemies.length,
        projectiles: [],
        enemyProjectiles: [],
        effects: [],
        phase: 'playing', // 'playing' | 'won' | 'game_over'
        lastHitFlashAt: -Infinity
    };
}

/**
 * Resets an existing state object in-place.
 */
export function resetGame(state, layout = MAZE_LAYOUT) {
    const fresh = createInitialState(layout);
    Object.assign(state, fresh);
    return state;
}

/**
 * Fires a player wireframe puck projectile with distance-delayed gravity.
 */
export function firePlayerProjectile(state, now = 0, rng = Math.random) {
    if (state.phase !== 'playing') return { fired: false };
    if (now - state.player.lastShotTime < CONFIG.PLAYER_FIRE_COOLDOWN_MS) {
        return { fired: false };
    }

    state.player.lastShotTime = now;
    const camPos = getCameraPosition(state.player);
    const { forward } = getCameraBasis(state.player.yaw, state.player.turretElevation);

    const spawnX = camPos.x + forward.x * CONFIG.PLAYER_MUZZLE_OFFSET;
    const spawnY = camPos.y + forward.y * CONFIG.PLAYER_MUZZLE_OFFSET;
    const spawnZ = camPos.z + forward.z * CONFIG.PLAYER_MUZZLE_OFFSET;

    // If firing nose-first into a wall, detonate cleanly on the wall instead of tunneling through
    const muzzleBox = makeAabb(
        spawnX,
        spawnY,
        spawnZ,
        CONFIG.PLAYER_PROJECTILE_HALF_SIZE,
        CONFIG.PLAYER_PROJECTILE_HALF_SIZE,
        CONFIG.PLAYER_PROJECTILE_HALF_SIZE
    );
    if (collidesAnyWall(muzzleBox, state.wallBoxes)) {
        spawnHitEffect(state, { x: spawnX, y: spawnY, z: spawnZ }, '#00ffff', 10, 0.8, 600, now, rng);
        return { fired: true, hitWallImmediately: true };
    }

    const projectile = {
        id: nextId++,
        x: spawnX,
        y: spawnY,
        z: spawnZ,
        spawnX,
        spawnY,
        spawnZ,
        vx: forward.x * CONFIG.PROJECTILE_SPEED,
        vy: forward.y * CONFIG.PROJECTILE_SPEED,
        vz: forward.z * CONFIG.PROJECTILE_SPEED,
        spawnTime: now,
        lifeTime: CONFIG.PLAYER_PROJECTILE_LIFETIME_MS,
        gravityActive: false,
        isPlayerProjectile: true
    };
    state.projectiles.push(projectile);
    return { fired: true, projectile };
}

function fireEnemyProjectile(state, enemy, eyePos, camPos, now, rng) {
    const dx = camPos.x - eyePos.x;
    const dy = camPos.y - eyePos.y;
    const dz = camPos.z - eyePos.z;
    const dist = Math.hypot(dx, dy, dz) || 1;

    let vx = dx / dist + (rng() - 0.5) * CONFIG.ENEMY_AIM_SPREAD;
    let vy = dy / dist + (rng() - 0.5) * CONFIG.ENEMY_AIM_SPREAD;
    let vz = dz / dist + (rng() - 0.5) * CONFIG.ENEMY_AIM_SPREAD;
    const mag = Math.hypot(vx, vy, vz) || 1;

    state.enemyProjectiles.push({
        id: nextId++,
        x: eyePos.x,
        y: eyePos.y,
        z: eyePos.z,
        vx: (vx / mag) * CONFIG.ENEMY_PROJECTILE_SPEED,
        vy: (vy / mag) * CONFIG.ENEMY_PROJECTILE_SPEED,
        vz: (vz / mag) * CONFIG.ENEMY_PROJECTILE_SPEED,
        spawnTime: now,
        lifeTime: CONFIG.ENEMY_PROJECTILE_LIFETIME_MS,
        radius: CONFIG.ENEMY_PROJECTILE_START_RADIUS,
        expansionRate: CONFIG.ENEMY_PROJECTILE_EXPANSION_RATE,
        opacity: 1,
        isPlayerProjectile: false
    });
    enemy.lastShotTime = now;
}

/**
 * Advances the Space Paranoids simulation by deltaTime seconds.
 * @param {object} state
 * @param {{ forward?: boolean, backward?: boolean, turnLeft?: boolean, turnRight?: boolean, elevUp?: boolean, elevDown?: boolean, fire?: boolean }} input
 * @param {number} deltaTime - Seconds since last tick
 * @param {number} now - Monotonic timestamp in milliseconds
 * @param {() => number} [rng=Math.random]
 * @returns {string[]} Events emitted during this step
 */
export function stepGame(state, input = {}, deltaTime = 1 / 60, now = 0, rng = Math.random) {
    const dt = Math.max(0, Math.min(0.1, deltaTime));
    const events = [];

    // 1. Player controls & wall-sliding movement
    if (state.phase === 'playing') {
        const p = state.player;
        if (input.turnLeft) p.yaw += CONFIG.PLAYER_TURN_SPEED * dt;
        if (input.turnRight) p.yaw -= CONFIG.PLAYER_TURN_SPEED * dt;

        if (input.elevUp) {
            p.turretElevation = Math.min(CONFIG.TURRET_MAX_ELEVATION, p.turretElevation + CONFIG.TURRET_ELEVATION_SPEED * dt);
        }
        if (input.elevDown) {
            p.turretElevation = Math.max(CONFIG.TURRET_MIN_ELEVATION, p.turretElevation - CONFIG.TURRET_ELEVATION_SPEED * dt);
        }

        const moveDir = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
        if (moveDir !== 0) {
            const step = moveDir * CONFIG.PLAYER_SPEED * dt;
            const fwdX = -Math.sin(p.yaw);
            const fwdZ = -Math.cos(p.yaw);

            // Independent X and Z resolution for smooth wall sliding
            const candX = p.x + fwdX * step;
            if (!collidesAnyWall(makePlayerBox(candX, p.y, p.z), state.wallBoxes)) {
                p.x = candX;
            }
            const candZ = p.z + fwdZ * step;
            if (!collidesAnyWall(makePlayerBox(p.x, p.y, candZ), state.wallBoxes)) {
                p.z = candZ;
            }
        }

        if (input.fire) {
            const res = firePlayerProjectile(state, now, rng);
            if (res.fired) {
                events.push('player_fire');
                if (res.hitWallImmediately) events.push('wall_hit');
            }
        }

        // 2. Enemy AI (face player, exact solid-wall LOS, fire plasma ring)
        const camPos = getCameraPosition(p);
        for (const enemy of state.enemies) {
            if (!enemy.isAlive) continue;
            enemy.yaw = Math.atan2(camPos.x - enemy.x, camPos.z - enemy.z);

            const eyePos = { x: enemy.x, y: enemy.y + 1.0, z: enemy.z };
            if (now - enemy.lastShotTime > CONFIG.ENEMY_FIRE_RATE_MS && hasLineOfSight(eyePos, camPos, state.wallBoxes)) {
                fireEnemyProjectile(state, enemy, eyePos, camPos, now, rng);
                events.push('enemy_fire');
            }
        }
    }

    // 3. Player projectiles update
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
        const proj = state.projectiles[i];
        const age = now - proj.spawnTime;

        const distXZ = Math.hypot(proj.x - proj.spawnX, proj.z - proj.spawnZ);
        if (!proj.gravityActive && distXZ > CONFIG.PLAYER_PROJECTILE_STRAIGHT_DISTANCE) {
            proj.gravityActive = true;
        }
        if (proj.gravityActive) {
            proj.vy -= CONFIG.GRAVITY * dt;
        }

        proj.x += proj.vx * dt;
        proj.y += proj.vy * dt;
        proj.z += proj.vz * dt;

        // Lifetime or ground impact
        if (age > proj.lifeTime || proj.y < 0) {
            if (proj.y < 0 && age <= proj.lifeTime) {
                spawnHitEffect(state, { x: proj.x, y: 0.05, z: proj.z }, '#888888', 8, 0.6, 500, now, rng);
                events.push('ground_hit');
            }
            state.projectiles.splice(i, 1);
            continue;
        }

        const pBox = makeAabb(
            proj.x,
            proj.y,
            proj.z,
            CONFIG.PLAYER_PROJECTILE_HALF_SIZE,
            CONFIG.PLAYER_PROJECTILE_HALF_SIZE,
            CONFIG.PLAYER_PROJECTILE_HALF_SIZE
        );

        // Wall collision
        if (collidesAnyWall(pBox, state.wallBoxes)) {
            spawnHitEffect(state, { x: proj.x, y: proj.y, z: proj.z }, '#00ffff', 10, 0.8, 800, now, rng);
            state.projectiles.splice(i, 1);
            events.push('wall_hit');
            continue;
        }

        // Enemy collision
        let hitEnemy = false;
        for (let j = state.enemies.length - 1; j >= 0; j--) {
            const enemy = state.enemies[j];
            if (enemy.isAlive && aabbIntersectsAabb(pBox, enemy.box)) {
                spawnHitEffect(state, { x: proj.x, y: proj.y, z: proj.z }, '#ffff00', 8, 0.5, 300, now, rng);
                enemy.health -= 1;
                events.push('enemy_hit');
                if (enemy.health <= 0) {
                    enemy.isAlive = false;
                    spawnExplosionEffect(state, { x: enemy.x, y: enemy.y + 1.0, z: enemy.z }, now, rng);
                    state.enemies.splice(j, 1);
                    state.enemiesLeft = state.enemies.length;
                    events.push('enemy_destroyed');
                    if (state.enemiesLeft === 0 && state.phase === 'playing') {
                        state.phase = 'won';
                        events.push('win');
                    }
                }
                hitEnemy = true;
                break;
            }
        }
        if (hitEnemy) {
            state.projectiles.splice(i, 1);
        }
    }

    // 4. Enemy projectiles update
    const camPos = getCameraPosition(state.player);
    for (let i = state.enemyProjectiles.length - 1; i >= 0; i--) {
        const ep = state.enemyProjectiles[i];
        const age = now - ep.spawnTime;

        ep.vy -= CONFIG.GRAVITY * dt * CONFIG.ENEMY_PROJECTILE_GRAVITY_FACTOR;
        ep.x += ep.vx * dt;
        ep.y += ep.vy * dt;
        ep.z += ep.vz * dt;
        ep.radius += ep.expansionRate * dt;
        ep.opacity = Math.max(0, 1 - age / ep.lifeTime);

        if (age > ep.lifeTime || ep.y < -0.5) {
            state.enemyProjectiles.splice(i, 1);
            continue;
        }

        const r = Math.max(0.1, ep.radius);
        const epBox = makeAabb(ep.x, ep.y, ep.z, r, r, r);

        if (collidesAnyWall(epBox, state.wallBoxes)) {
            spawnHitEffect(state, { x: ep.x, y: ep.y, z: ep.z }, '#00ff00', 6, 0.5, 350, now, rng);
            state.enemyProjectiles.splice(i, 1);
            continue;
        }

        if (state.phase === 'playing' && aabbIntersectsSphere(epBox, camPos, CONFIG.PLAYER_HIT_RADIUS)) {
            state.player.health = Math.max(0, state.player.health - CONFIG.ENEMY_PROJECTILE_DAMAGE);
            state.lastHitFlashAt = now;
            spawnHitEffect(state, camPos, '#ff0000', 10, 0.8, 300, now, rng);
            state.enemyProjectiles.splice(i, 1);
            events.push('player_hit');
            if (state.player.health <= 0) {
                state.phase = 'game_over';
                events.push('game_over');
            }
        }
    }

    // 5. Visual effects update
    for (let i = state.effects.length - 1; i >= 0; i--) {
        const eff = state.effects[i];
        const elapsed = now - eff.spawnTime;
        if (elapsed >= eff.duration) {
            state.effects.splice(i, 1);
            continue;
        }
        if (eff.type === 'explosion') {
            for (const part of eff.particles) {
                part.x += part.vx * dt;
                part.y += part.vy * dt;
                part.z += part.vz * dt;
            }
        }
    }

    return events;
}
