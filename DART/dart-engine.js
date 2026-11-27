/**
 * @file DART/dart-engine.js
 * @description Pure headless physics & simulation engine for Project DART: Orbital Defense.
 * Implements Newtonian gravity, curved collision-course spawning (from dart2.htm),
 * 300-frame trajectory prediction, charged kinetic impactors, momentum transfer,
 * asteroid fragmentation, and orbital capture mechanics with zero DOM dependencies.
 */

export const GRAVITY_CONSTANT = 0.3;
export const EARTH_MASS = 10000;
export const EARTH_RADIUS = 50;
export const MAX_CHARGE = 100;
export const CHARGE_RATE = 2;

export const ORBIT_RING_START_FRAMES = 300;
export const ORBIT_CAPTURE_FRAMES = 600;
export const ORBIT_CAPTURE_MIN_SWEEP = 2.2;
export const LEVEL_TRANSITION_FRAMES = 180;
export const TRAJECTORY_STEPS = 300;
export const SPAWN_SIM_TRIALS = 20;
export const SPAWN_SIM_STEPS = 400;

export class Vec2 {
    constructor(x, y) {
        this.x = x;
        this.y = y;
    }
    add(v) { return new Vec2(this.x + v.x, this.y + v.y); }
    sub(v) { return new Vec2(this.x - v.x, this.y - v.y); }
    mult(n) { return new Vec2(this.x * n, this.y * n); }
    mag() { return Math.sqrt(this.x * this.x + this.y * this.y); }
    normalize() {
        const m = this.mag();
        return m === 0 ? new Vec2(0, 0) : new Vec2(this.x / m, this.y / m);
    }
    copy() { return new Vec2(this.x, this.y); }
}

export class Earth {
    constructor(x, y) {
        this.pos = new Vec2(x, y);
        this.radius = EARTH_RADIUS;
        this.mass = EARTH_MASS;
    }
}

export class Asteroid {
    constructor(x, y, vx, vy, radius, rng = Math.random) {
        this.pos = new Vec2(x, y);
        this.vel = new Vec2(vx, vy);
        this.radius = radius;
        this.originalRadius = radius;
        this.mass = radius * radius;

        this.maxHealth = radius * 6;
        this.health = this.maxHealth;
        this.color = '#ffaa00';
        this.timeInOrbit = 0;
        this.orbitSweep = 0;
        this.lastOrbitAngle = null;

        this.vertices = [];
        const numPoints = Math.floor(rng() * 5) + 7;
        for (let i = 0; i < numPoints; i++) {
            const angle = (i / numPoints) * Math.PI * 2;
            const r = this.radius * (0.7 + rng() * 0.6);
            this.vertices.push(new Vec2(Math.cos(angle) * r, Math.sin(angle) * r));
        }
        this.rotation = rng() * Math.PI * 2;
        this.rotSpeed = (rng() - 0.5) * 0.05;
    }

    applyGravity(target) {
        const dir = target.pos.sub(this.pos);
        const dist = dir.mag();
        if (dist < 10) return;

        const forceMag = (GRAVITY_CONSTANT * target.mass) / (dist * dist);
        const force = dir.normalize().mult(forceMag);
        this.vel = this.vel.add(force);
    }

    update(earth, width, height) {
        this.applyGravity(earth);
        this.pos = this.pos.add(this.vel);
        this.rotation += this.rotSpeed;

        const inViewport = this.pos.x > 0 && this.pos.x < width && this.pos.y > 0 && this.pos.y < height;
        const dx = this.pos.x - earth.pos.x;
        const dy = this.pos.y - earth.pos.y;
        const dist = Math.hypot(dx, dy);
        const captureRange = Math.max(width, height) * 0.48;
        const angle = Math.atan2(dy, dx);

        if (inViewport && dist > earth.radius + this.radius && dist <= captureRange) {
            if (this.lastOrbitAngle !== null) {
                let delta = angle - this.lastOrbitAngle;
                while (delta > Math.PI) delta -= Math.PI * 2;
                while (delta < -Math.PI) delta += Math.PI * 2;
                this.orbitSweep += Math.abs(delta);
            }
            this.timeInOrbit += 1;
        } else {
            this.timeInOrbit = Math.max(0, this.timeInOrbit - 2);
            if (dist > Math.max(width, height) * 0.6) {
                this.orbitSweep = 0;
            }
        }
        this.lastOrbitAngle = angle;
    }
}

export class Missile {
    constructor(x, y, targetX, targetY, charge) {
        this.pos = new Vec2(x, y);
        const target = new Vec2(targetX, targetY);
        let dir = target.sub(this.pos).normalize();
        // If clicked directly on Earth's center, default upward rather than zero velocity
        if (dir.mag() === 0) {
            dir = new Vec2(0, -1);
        }

        const clampedCharge = Math.max(0, Math.min(MAX_CHARGE, charge));
        const speed = 6 + (clampedCharge * 0.15);
        this.vel = dir.mult(speed);

        this.mass = 10 + (clampedCharge * 2.5);
        this.radius = 3 + (clampedCharge * 0.08);
        this.charge = clampedCharge;
        this.trail = [];
    }

    update() {
        this.trail.push(this.pos.copy());
        if (this.trail.length > 10) this.trail.shift();
        this.pos = this.pos.add(this.vel);
    }
}

export class Particle {
    constructor(x, y, vx, vy, color, life, rng = Math.random) {
        this.pos = new Vec2(x, y);
        this.vel = new Vec2(vx, vy);
        this.color = color;
        this.life = life;
        this.maxLife = life;
        this.size = rng() * 3 + 1;
    }

    update() {
        this.pos = this.pos.add(this.vel);
        this.life -= 1;
    }
}

/**
 * Predict an asteroid's future gravitational path around Earth.
 * @param {Vec2} pos
 * @param {Vec2} vel
 * @param {number} radius
 * @param {Earth} earth
 * @param {number} [steps=TRAJECTORY_STEPS]
 * @returns {{ points: Vec2[], willHit: boolean, impactPoint: Vec2 | null }}
 */
export function predictTrajectory(pos, vel, radius, earth, steps = TRAJECTORY_STEPS) {
    let simPos = pos.copy();
    let simVel = vel.copy();
    const points = [simPos.copy()];
    let willHit = false;
    let impactPoint = null;

    for (let i = 0; i < steps; i++) {
        const dir = earth.pos.sub(simPos);
        const dist = dir.mag();

        if (dist < earth.radius + radius) {
            willHit = true;
            impactPoint = simPos.copy();
            points.push(impactPoint);
            break;
        }
        if (dist < 10) break;

        const forceMag = (GRAVITY_CONSTANT * earth.mass) / (dist * dist);
        simVel = simVel.add(dir.normalize().mult(forceMag));
        simPos = simPos.add(simVel);

        if (i % 5 === 0) {
            points.push(simPos.copy());
        }
    }

    return { points, willHit, impactPoint };
}

export function getLevelParams(lvl) {
    const level = Math.max(1, Math.floor(lvl));
    const numRocks = Math.floor((level - 1) / 3) + 1;
    const speedMod = 1 + ((level - 1) % 3) * 0.5 + (level * 0.15);
    return { numRocks, speedMod };
}

export class DartEngine {
    /**
     * @param {{ width?: number, height?: number, rng?: () => number }} [options]
     */
    constructor(options = {}) {
        this.rng = typeof options.rng === 'function' ? options.rng : Math.random;
        this.width = options.width || 1280;
        this.height = options.height || 900;
        this.center = { x: this.width / 2, y: this.height / 2 };
        this.earth = new Earth(this.center.x, this.center.y);
        this.startGame();
    }

    resize(width, height) {
        this.width = Math.max(1, width);
        this.height = Math.max(1, height);
        this.center = { x: this.width / 2, y: this.height / 2 };
        this.earth.pos = new Vec2(this.center.x, this.center.y);
    }

    startGame() {
        this.asteroids = [];
        this.missiles = [];
        this.particles = [];
        this.miningLasers = [];

        this.score = 0;
        this.level = 1;
        this.levelsCleared = 0;
        this.earthHealth = 100;
        this.frameCount = 0;
        this.isGameOver = false;
        this.chargeLevel = 0;
        this.isCharging = false;
        this.isTransitioning = false;
        this.levelTransitionTimer = 0;
        this.shakeFrames = 0;
        this.shakeIntensity = 0;

        this.startLevel(this.level);
    }

    startLevel(lvl) {
        this.level = lvl;
        this.isTransitioning = false;
        const { numRocks, speedMod } = getLevelParams(lvl);
        for (let i = 0; i < numRocks; i++) {
            this.spawnAsteroid(speedMod);
        }
    }

    /**
     * Spawn an asteroid along the most curved trajectory out of SPAWN_SIM_TRIALS
     * that is still guaranteed to impact Earth under gravity (dart2.htm algorithm).
     * @param {number} speedMultiplier
     */
    spawnAsteroid(speedMultiplier) {
        const angle = this.rng() * Math.PI * 2;
        const dist = Math.max(this.width, this.height) * 0.6;
        const spawnX = this.center.x + Math.cos(angle) * dist;
        const spawnY = this.center.y + Math.sin(angle) * dist;

        const radius = 15 + this.rng() * 25 + (speedMultiplier * 2);

        const toEarth = new Vec2(this.center.x - spawnX, this.center.y - spawnY).normalize();
        const tangent = new Vec2(-toEarth.y, toEarth.x);
        const speed = (0.5 + this.rng() * 0.4) * speedMultiplier;

        let bestVel = null;
        let maxCurve = -1;

        for (let i = 0; i < SPAWN_SIM_TRIALS; i++) {
            const tangentSpeed = (this.rng() - 0.5) * 2.0 * speedMultiplier;
            const testVel = new Vec2(
                toEarth.x * speed + tangent.x * tangentSpeed,
                toEarth.y * speed + tangent.y * tangentSpeed
            );

            let simPos = new Vec2(spawnX, spawnY);
            let simVel = testVel.copy();
            let willHit = false;

            for (let step = 0; step < SPAWN_SIM_STEPS; step++) {
                const dir = this.earth.pos.sub(simPos);
                const d = dir.mag();
                if (d < this.earth.radius + radius) {
                    willHit = true;
                    break;
                }
                if (d < 10) break;

                const forceMag = (GRAVITY_CONSTANT * this.earth.mass) / (d * d);
                simVel = simVel.add(dir.normalize().mult(forceMag));
                simPos = simPos.add(simVel);

                if (
                    simPos.x < -this.width ||
                    simPos.x > this.width * 2 ||
                    simPos.y < -this.height ||
                    simPos.y > this.height * 2
                ) {
                    break;
                }
            }

            if (willHit) {
                const curveMagnitude = Math.abs(tangentSpeed);
                if (curveMagnitude > maxCurve) {
                    maxCurve = curveMagnitude;
                    bestVel = testVel;
                }
            }
        }

        if (!bestVel) {
            bestVel = new Vec2(toEarth.x * speed, toEarth.y * speed);
        }

        const asteroid = new Asteroid(spawnX, spawnY, bestVel.x, bestVel.y, radius, this.rng);
        this.asteroids.push(asteroid);
        return asteroid;
    }

    createExplosion(x, y, color, count, speedFactor) {
        for (let i = 0; i < count; i++) {
            const angle = this.rng() * Math.PI * 2;
            const speed = this.rng() * speedFactor;
            this.particles.push(
                new Particle(
                    x,
                    y,
                    Math.cos(angle) * speed,
                    Math.sin(angle) * speed,
                    color,
                    20 + this.rng() * 30,
                    this.rng
                )
            );
        }
    }

    beginCharge() {
        if (this.isGameOver) return false;
        this.isCharging = true;
        return true;
    }

    cancelCharge() {
        this.isCharging = false;
        this.chargeLevel = 0;
    }

    releaseFire(targetX, targetY) {
        if (this.isGameOver || !this.isCharging) return null;
        const missile = new Missile(
            this.earth.pos.x,
            this.earth.pos.y,
            targetX,
            targetY,
            this.chargeLevel
        );
        this.missiles.push(missile);
        this.chargeLevel = 0;
        this.isCharging = false;
        this.triggerShake(4, 3);
        return missile;
    }

    triggerShake(frames, intensity) {
        this.shakeFrames = Math.max(this.shakeFrames, frames);
        this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    }

    triggerGameOver() {
        if (this.isGameOver) return;
        this.isGameOver = true;
        this.isCharging = false;
        this.chargeLevel = 0;
        this.createExplosion(this.earth.pos.x, this.earth.pos.y, '#3388ff', 200, 15);
        this.createExplosion(this.earth.pos.x, this.earth.pos.y, '#ff3366', 100, 10);
    }

    /**
     * Advance simulation by one tick (60Hz frame).
     * @returns {Array<{ type: string, [key: string]: any }>} Events triggered during this tick
     */
    step() {
        const events = [];

        // Keep particles, mining lasers, and screen shake animating even after game over
        if (this.shakeFrames > 0) {
            this.shakeFrames -= 1;
            if (this.shakeFrames === 0) this.shakeIntensity = 0;
        }

        for (let i = this.miningLasers.length - 1; i >= 0; i--) {
            this.miningLasers[i].life -= 1;
            if (this.miningLasers[i].life <= 0) {
                this.miningLasers.splice(i, 1);
            }
        }

        for (let i = this.particles.length - 1; i >= 0; i--) {
            this.particles[i].update();
            if (this.particles[i].life <= 0) {
                this.particles.splice(i, 1);
            }
        }

        if (this.isGameOver) return events;

        this.frameCount += 1;

        if (this.isCharging && this.chargeLevel < MAX_CHARGE) {
            this.chargeLevel = Math.min(MAX_CHARGE, this.chargeLevel + CHARGE_RATE);
        }

        // Level transition logic
        if (this.asteroids.length === 0 && !this.isTransitioning) {
            this.isTransitioning = true;
            this.levelTransitionTimer = LEVEL_TRANSITION_FRAMES;
            this.levelsCleared += 1;
            const bonus = 100 * this.level;
            this.score += bonus;
            events.push({ type: 'level_cleared', level: this.level, bonus });
        }

        if (this.isTransitioning) {
            this.levelTransitionTimer -= 1;
            if (this.levelTransitionTimer <= 0) {
                this.startLevel(this.level + 1);
                events.push({ type: 'level_started', level: this.level });
            }
        }

        // Update missiles
        for (let i = this.missiles.length - 1; i >= 0; i--) {
            const m = this.missiles[i];
            m.update();
            if (
                m.pos.x < -100 ||
                m.pos.x > this.width + 100 ||
                m.pos.y < -100 ||
                m.pos.y > this.height + 100
            ) {
                this.missiles.splice(i, 1);
            }
        }

        // Update asteroids & collisions
        for (let i = this.asteroids.length - 1; i >= 0; i--) {
            const a = this.asteroids[i];
            a.update(this.earth, this.width, this.height);

            // Orbital capture mechanic (600 frames + genuine angular sweep around Earth)
            if (a.timeInOrbit > ORBIT_CAPTURE_FRAMES && a.orbitSweep >= ORBIT_CAPTURE_MIN_SWEEP) {
                this.score += 1000;
                this.miningLasers.push({ target: a.pos.copy(), life: 30, maxLife: 30 });
                this.createExplosion(a.pos.x, a.pos.y, '#00ffcc', 60, 6);
                this.asteroids.splice(i, 1);
                events.push({ type: 'orbital_capture', points: 1000, message: 'ORBITAL CAPTURE +1000' });
                continue;
            }

            // 1. Earth collision
            const distToEarth = a.pos.sub(this.earth.pos).mag();
            if (distToEarth < this.earth.radius + a.radius) {
                const damage = Math.max(1, Math.floor(a.mass * a.vel.mag() * 0.05));
                this.earthHealth = Math.max(0, this.earthHealth - damage);
                this.createExplosion(a.pos.x, a.pos.y, '#ff3366', 50, 8);
                this.asteroids.splice(i, 1);
                this.triggerShake(8, 12);
                events.push({ type: 'earth_hit', damage, earthHealth: this.earthHealth });

                if (this.earthHealth <= 0) {
                    this.triggerGameOver();
                    events.push({ type: 'game_over', score: this.score, levelsCleared: this.levelsCleared });
                }
                continue;
            }

            // 2. Missile collisions
            let destroyed = false;
            for (let j = this.missiles.length - 1; j >= 0; j--) {
                const m = this.missiles[j];
                const dist = a.pos.sub(m.pos).mag();

                if (dist < a.radius + m.radius) {
                    const missileMomentum = m.vel.mult(m.mass);
                    const deltaV = missileMomentum.mult(1 / a.mass);

                    a.vel = a.vel.add(deltaV.mult(2.5));
                    a.timeInOrbit = 0;
                    a.orbitSweep = 0;
                    a.lastOrbitAngle = null;

                    this.createExplosion(
                        m.pos.x,
                        m.pos.y,
                        m.charge > 90 ? '#ff3366' : '#00ffcc',
                        20,
                        3
                    );

                    const damage = 5 + (m.charge * 1.5);
                    a.health -= damage;
                    this.missiles.splice(j, 1);

                    if (a.health <= 0) {
                        const pts = Math.floor(a.originalRadius * 2);
                        this.score += pts;
                        this.createExplosion(a.pos.x, a.pos.y, '#ffaa00', 40, 5);

                        if (a.originalRadius > 25) {
                            for (let k = 0; k < 2; k++) {
                                const fragVel = a.vel.add(
                                    new Vec2((this.rng() - 0.5) * 2, (this.rng() - 0.5) * 2)
                                );
                                this.asteroids.push(
                                    new Asteroid(
                                        a.pos.x,
                                        a.pos.y,
                                        fragVel.x,
                                        fragVel.y,
                                        a.originalRadius * 0.5,
                                        this.rng
                                    )
                                );
                            }
                        }

                        this.asteroids.splice(i, 1);
                        destroyed = true;
                        events.push({ type: 'asteroid_destroyed', points: pts });
                        break;
                    } else {
                        const healthPercent = Math.max(0, a.health / a.maxHealth);
                        a.color = `rgb(255, ${Math.floor(170 * healthPercent)}, 0)`;
                        a.radius = a.originalRadius * (0.7 + 0.3 * healthPercent);
                        a.mass = a.radius * a.radius;
                        this.score += 10;
                        events.push({ type: 'asteroid_hit', points: 10, charge: m.charge });
                    }
                }
            }

            if (destroyed) continue;

            // 3. Escaped out of bounds
            if (
                a.pos.x < -this.width ||
                a.pos.x > this.width * 2 ||
                a.pos.y < -this.height ||
                a.pos.y > this.height * 2
            ) {
                this.asteroids.splice(i, 1);
                this.score += 5;
                events.push({ type: 'asteroid_escaped', points: 5 });
            }
        }

        return events;
    }
}
