/**
 * @file spacewars-engine.js
 * @description Pure headless ES module engine for Space Wars: AI Duel — an authentic
 * 1962 Spacewar!-inspired twin-ship vector duel with toroidal screen wrapping,
 * Newtonian inertia, optional inverse-square central gravity star, hyperspace jump
 * with cooldown, 3 AI difficulties (Cadet / Commander / Ace), Best-of-7 match rules,
 * particle bursts, pause support, and sound event queue.
 */

export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 600;
export const FRICTION = 0.985;
export const ROTATION_SPEED = 0.08;
export const THRUST = 0.16;
export const MAX_SHIP_SPEED = 7.2;
export const BULLET_SPEED = 7.6;
export const BULLET_LIFE = 95;
export const MAX_BULLETS = 5;
export const FIRE_COOLDOWN = 18;
export const HYPERSPACE_COOLDOWN = 180;
export const STAR_RADIUS = 18;
export const STAR_GRAVITY_STRENGTH = 240;
export const MATCH_WIN_SCORE = 4; // Best of 7 (first to 4)
export const ROUND_RESET_DELAY = 42;

export const AI_DIFFICULTIES = Object.freeze({
    cadet: Object.freeze({
        id: 'cadet',
        label: 'Cadet',
        turnRate: 0.038,
        thrustMult: 0.62,
        aimTolerance: 0.30,
        fireRange: 380,
        fireCooldown: 34,
        evadeRadius: 68,
        evadeThrust: 0.65,
        leadFactor: 0.0
    }),
    commander: Object.freeze({
        id: 'commander',
        label: 'Commander',
        turnRate: 0.058,
        thrustMult: 0.84,
        aimTolerance: 0.20,
        fireRange: 440,
        fireCooldown: 22,
        evadeRadius: 92,
        evadeThrust: 0.95,
        leadFactor: 0.35
    }),
    ace: Object.freeze({
        id: 'ace',
        label: 'Ace',
        turnRate: 0.082,
        thrustMult: 1.0,
        aimTolerance: 0.14,
        fireRange: 520,
        fireCooldown: 15,
        evadeRadius: 118,
        evadeThrust: 1.15,
        leadFactor: 0.85
    })
});

/**
 * Mulberry32 deterministic PRNG.
 * @param {number} seed
 * @returns {() => number}
 */
export function createSeededRng(seed = 1962) {
    let a = seed >>> 0;
    return function next() {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Shortest toroidal delta from a to b across a wrapped axis of given size.
 */
export function wrappedDelta(a, b, size) {
    let d = b - a;
    if (d > size / 2) d -= size;
    if (d < -size / 2) d += size;
    return d;
}

/**
 * Normalize angle to [-PI, PI].
 */
export function normalizeAngle(angle) {
    let a = angle;
    while (a < -Math.PI) a += Math.PI * 2;
    while (a > Math.PI) a -= Math.PI * 2;
    return a;
}

export function checkCircleCollision(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const r = a.radius + b.radius;
    return (dx * dx + dy * dy) < (r * r);
}

export class SpaceWarsEngine {
    /**
     * @param {object} [options]
     * @param {() => number} [options.rng]
     * @param {number} [options.width]
     * @param {number} [options.height]
     * @param {boolean} [options.gravityEnabled]
     * @param {'cadet'|'commander'|'ace'} [options.difficulty]
     */
    constructor(options = {}) {
        this.width = options.width ?? CANVAS_WIDTH;
        this.height = options.height ?? CANVAS_HEIGHT;
        this.rng = typeof options.rng === 'function' ? options.rng : Math.random;
        this.gravityEnabled = options.gravityEnabled ?? true;
        this.difficulty = AI_DIFFICULTIES[options.difficulty] ? options.difficulty : 'commander';
        this.star = {
            x: this.width / 2,
            y: this.height / 2,
            radius: STAR_RADIUS
        };

        this.soundEvents = [];
        this.particles = [];
        this.restartMatch();
    }

    restartMatch() {
        this.status = 'PLAYING'; // PLAYING | PAUSED | MATCH_OVER
        this.winner = null; // 'PLAYER' | 'AI' | null
        this.p1Score = 0;
        this.aiScore = 0;
        this.round = 1;
        this.frames = 0;
        this.roundResetTimer = 0;
        this.particles = [];
        this.soundEvents = [];
        this._thrustSoundCooldown = 0;
        this._resetShips();
    }

    _createShip(x, y, rotation, color, isAI) {
        return {
            x,
            y,
            vx: 0,
            vy: 0,
            rotation,
            color,
            radius: 14,
            isAI,
            alive: true,
            thrusting: false,
            cooldown: 0,
            hyperspaceCooldown: 0,
            invulnFrames: 24,
            warpFlash: 0,
            bullets: []
        };
    }

    _resetShips() {
        this.player = this._createShip(140, this.height / 2, 0, '#38bdf8', false);
        this.ai = this._createShip(this.width - 140, this.height / 2, Math.PI, '#fb7185', true);
    }

    setDifficulty(level) {
        const key = String(level).toLowerCase();
        if (AI_DIFFICULTIES[key]) {
            this.difficulty = key;
        }
        return this.difficulty;
    }

    setGravityEnabled(enabled) {
        this.gravityEnabled = Boolean(enabled);
        return this.gravityEnabled;
    }

    toggleGravity() {
        this.gravityEnabled = !this.gravityEnabled;
        return this.gravityEnabled;
    }

    togglePause() {
        if (this.status === 'PLAYING') {
            this.status = 'PAUSED';
        } else if (this.status === 'PAUSED') {
            this.status = 'PLAYING';
        }
        return this.status;
    }

    drainSoundEvents() {
        if (this.soundEvents.length === 0) return [];
        const out = this.soundEvents.slice();
        this.soundEvents.length = 0;
        return out;
    }

    _emitSound(name) {
        this.soundEvents.push(name);
    }

    _spawnBurst(x, y, color, count = 18, speedMax = 4.2, lifeBase = 26) {
        for (let i = 0; i < count; i++) {
            const angle = this.rng() * Math.PI * 2;
            const speed = 0.6 + this.rng() * speedMax;
            this.particles.push({
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                color,
                life: lifeBase + Math.floor(this.rng() * 18),
                maxLife: lifeBase + 18,
                size: 1.5 + this.rng() * 2.5
            });
        }
    }

    _spawnThrusterParticle(ship) {
        const backAngle = ship.rotation + Math.PI + (this.rng() - 0.5) * 0.55;
        const speed = 1.6 + this.rng() * 2.2;
        this.particles.push({
            x: ship.x - Math.cos(ship.rotation) * 11,
            y: ship.y - Math.sin(ship.rotation) * 11,
            vx: ship.vx * 0.4 + Math.cos(backAngle) * speed,
            vy: ship.vy * 0.4 + Math.sin(backAngle) * speed,
            color: ship.isAI ? '#fb923c' : '#38bdf8',
            life: 12 + Math.floor(this.rng() * 8),
            maxLife: 20,
            size: 1.5 + this.rng() * 1.6
        });
    }

    /**
     * Fire a projectile from a ship.
     * @returns {boolean} true if a bullet was fired
     */
    fireShip(ship, cooldownOverride = FIRE_COOLDOWN) {
        if (!ship.alive || ship.cooldown > 0 || ship.bullets.length >= MAX_BULLETS) {
            return false;
        }
        const noseX = ship.x + Math.cos(ship.rotation) * (ship.radius + 3);
        const noseY = ship.y + Math.sin(ship.rotation) * (ship.radius + 3);
        ship.bullets.push({
            x: noseX,
            y: noseY,
            vx: Math.cos(ship.rotation) * BULLET_SPEED + ship.vx * 0.25,
            vy: Math.sin(ship.rotation) * BULLET_SPEED + ship.vy * 0.25,
            color: ship.color,
            radius: 2.5,
            life: BULLET_LIFE
        });
        ship.cooldown = cooldownOverride;
        this._emitSound('fire');
        return true;
    }

    /**
     * Trigger a hyperspace jump for the player ship if off cooldown.
     * @returns {boolean} true if hyperspace jump triggered
     */
    triggerHyperspace(ship = this.player) {
        if (this.status !== 'PLAYING' || !ship.alive || ship.hyperspaceCooldown > 0) {
            return false;
        }

        const other = ship === this.player ? this.ai : this.player;
        this._spawnBurst(ship.x, ship.y, '#a78bfa', 18, 3.6, 20);

        let destX = this.width * 0.25;
        let destY = this.height * 0.25;
        for (let attempt = 0; attempt < 24; attempt++) {
            const cx = 60 + this.rng() * (this.width - 120);
            const cy = 60 + this.rng() * (this.height - 120);
            const starDist = Math.hypot(cx - this.star.x, cy - this.star.y);
            const otherDist = Math.hypot(cx - other.x, cy - other.y);
            if ((!this.gravityEnabled || starDist > 115) && otherDist > 125) {
                destX = cx;
                destY = cy;
                break;
            }
        }

        ship.x = destX;
        ship.y = destY;
        ship.vx *= 0.2;
        ship.vy *= 0.2;
        ship.hyperspaceCooldown = HYPERSPACE_COOLDOWN;
        ship.invulnFrames = 20;
        ship.warpFlash = 24;

        this._spawnBurst(ship.x, ship.y, '#38bdf8', 22, 4.0, 22);
        this._emitSound('hyperspace');
        return true;
    }

    _wrapPosition(obj) {
        if (obj.x < 0) obj.x += this.width;
        else if (obj.x > this.width) obj.x -= this.width;
        if (obj.y < 0) obj.y += this.height;
        else if (obj.y > this.height) obj.y -= this.height;
    }

    _applyGravity(obj, scale = 1.0) {
        if (!this.gravityEnabled) return;
        const dx = this.star.x - obj.x;
        const dy = this.star.y - obj.y;
        const distSq = dx * dx + dy * dy;
        const dist = Math.sqrt(distSq);
        if (dist < 1) return;
        // Inverse-square gravity with inner softening so slingshots stay playable
        const softenedSq = Math.max(distSq, 1400);
        const accel = (STAR_GRAVITY_STRENGTH * scale) / softenedSq;
        obj.vx += (dx / dist) * accel;
        obj.vy += (dy / dist) * accel;
    }

    _updateShipPhysics(ship) {
        if (ship.cooldown > 0) ship.cooldown -= 1;
        if (ship.hyperspaceCooldown > 0) ship.hyperspaceCooldown -= 1;
        if (ship.invulnFrames > 0) ship.invulnFrames -= 1;
        if (ship.warpFlash > 0) ship.warpFlash -= 1;

        if (ship.alive) {
            this._applyGravity(ship, 1.0);
            const speed = Math.hypot(ship.vx, ship.vy);
            if (speed > MAX_SHIP_SPEED) {
                ship.vx = (ship.vx / speed) * MAX_SHIP_SPEED;
                ship.vy = (ship.vy / speed) * MAX_SHIP_SPEED;
            }
            ship.x += ship.vx;
            ship.y += ship.vy;
            ship.vx *= FRICTION;
            ship.vy *= FRICTION;
            this._wrapPosition(ship);

            if (ship.thrusting && this.frames % 2 === 0) {
                this._spawnThrusterParticle(ship);
            }
        }

        // Update bullets
        for (let i = ship.bullets.length - 1; i >= 0; i--) {
            const b = ship.bullets[i];
            this._applyGravity(b, 0.35);
            b.x += b.vx;
            b.y += b.vy;
            this._wrapPosition(b);
            b.life -= 1;

            // Star absorbs bullets when gravity star is active
            if (this.gravityEnabled) {
                const sd = Math.hypot(b.x - this.star.x, b.y - this.star.y);
                if (sd < this.star.radius + b.radius) {
                    this._spawnBurst(b.x, b.y, '#fde047', 6, 2.2, 12);
                    ship.bullets.splice(i, 1);
                    continue;
                }
            }

            if (b.life <= 0) {
                ship.bullets.splice(i, 1);
            }
        }
    }

    _updateAI() {
        const ai = this.ai;
        const player = this.player;
        ai.thrusting = false;
        if (!ai.alive || !player.alive) return;

        const cfg = AI_DIFFICULTIES[this.difficulty] || AI_DIFFICULTIES.commander;

        // 1. Toroidal tracking with optional velocity lead
        const rawDx = wrappedDelta(ai.x, player.x, this.width);
        const rawDy = wrappedDelta(ai.y, player.y, this.height);
        const dist = Math.hypot(rawDx, rawDy);

        const flightTime = (dist / BULLET_SPEED) * cfg.leadFactor;
        const aimDx = rawDx + player.vx * flightTime;
        const aimDy = rawDy + player.vy * flightTime;
        let targetAngle = Math.atan2(aimDy, aimDx);

        // 2. Central Gravity Star avoidance if drifting too close
        let avoidingStar = false;
        if (this.gravityEnabled) {
            const sdx = ai.x - this.star.x;
            const sdy = ai.y - this.star.y;
            const starDist = Math.hypot(sdx, sdy);
            if (starDist < 125) {
                targetAngle = Math.atan2(sdy, sdx);
                avoidingStar = true;
            }
        }

        const angleDiff = normalizeAngle(targetAngle - ai.rotation);
        if (angleDiff > 0.06) {
            ai.rotation += Math.min(cfg.turnRate, angleDiff);
        } else if (angleDiff < -0.06) {
            ai.rotation -= Math.min(cfg.turnRate, -angleDiff);
        }

        // 3. Thrust toward target or away from gravity well
        if (avoidingStar || dist > 230) {
            ai.vx += Math.cos(ai.rotation) * THRUST * cfg.thrustMult;
            ai.vy += Math.sin(ai.rotation) * THRUST * cfg.thrustMult;
            ai.thrusting = true;
        }

        // 4. Evasion: strafe away from nearby player bullets
        for (const b of player.bullets) {
            const bdx = wrappedDelta(ai.x, b.x, this.width);
            const bdy = wrappedDelta(ai.y, b.y, this.height);
            const bdist = Math.hypot(bdx, bdy);
            if (bdist < cfg.evadeRadius) {
                const perp = Math.atan2(bdy, bdx) + Math.PI / 2;
                ai.vx += Math.cos(perp) * THRUST * cfg.evadeThrust;
                ai.vy += Math.sin(perp) * THRUST * cfg.evadeThrust;
                ai.thrusting = true;
            }
        }

        // 5. Combat: fire when aligned and in range
        if (!avoidingStar && Math.abs(angleDiff) < cfg.aimTolerance && dist < cfg.fireRange) {
            this.fireShip(ai, cfg.fireCooldown);
        }
    }

    _awardPoint(scorer, loser) {
        if (!loser.alive) return;
        loser.alive = false;
        this._spawnBurst(loser.x, loser.y, loser.color, 32, 5.2, 34);
        this._spawnBurst(loser.x, loser.y, '#fef08a', 14, 3.0, 22);
        this._emitSound('hit');

        if (scorer === 'PLAYER') {
            this.p1Score += 1;
        } else {
            this.aiScore += 1;
        }

        if (this.p1Score >= MATCH_WIN_SCORE) {
            this.status = 'MATCH_OVER';
            this.winner = 'PLAYER';
            this._emitSound('victory');
        } else if (this.aiScore >= MATCH_WIN_SCORE) {
            this.status = 'MATCH_OVER';
            this.winner = 'AI';
            this._emitSound('victory');
        } else {
            this.round += 1;
            this.roundResetTimer = ROUND_RESET_DELAY;
        }
    }

    _updateParticles() {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const pt = this.particles[i];
            pt.x += pt.vx;
            pt.y += pt.vy;
            pt.vx *= 0.97;
            pt.vy *= 0.97;
            pt.life -= 1;
            if (pt.life <= 0) this.particles.splice(i, 1);
        }
    }

    /**
     * Advance simulation by one fixed 60Hz tick.
     * @param {object} [input]
     * @param {boolean} [input.left]
     * @param {boolean} [input.right]
     * @param {boolean} [input.thrust]
     * @param {boolean} [input.fire]
     * @param {boolean} [input.hyperspace]
     */
    step(input = {}) {
        if (this.status === 'PAUSED') return;

        this._updateParticles();

        if (this.status !== 'PLAYING') {
            return;
        }

        this.frames += 1;
        if (this._thrustSoundCooldown > 0) this._thrustSoundCooldown -= 1;

        // Wait briefly between rounds so explosions visibly play out
        if (this.roundResetTimer > 0) {
            this.roundResetTimer -= 1;
            this._updateShipPhysics(this.player);
            this._updateShipPhysics(this.ai);
            if (this.roundResetTimer === 0) {
                this._resetShips();
            }
            return;
        }

        // --- PLAYER CONTROLS ---
        this.player.thrusting = false;
        if (this.player.alive) {
            if (input.left) this.player.rotation -= ROTATION_SPEED;
            if (input.right) this.player.rotation += ROTATION_SPEED;
            if (input.thrust) {
                this.player.vx += Math.cos(this.player.rotation) * THRUST;
                this.player.vy += Math.sin(this.player.rotation) * THRUST;
                this.player.thrusting = true;
                if (this._thrustSoundCooldown <= 0) {
                    this._emitSound('thrust');
                    this._thrustSoundCooldown = 7;
                }
            }
            if (input.fire) {
                this.fireShip(this.player, FIRE_COOLDOWN);
            }
            if (input.hyperspace) {
                this.triggerHyperspace(this.player);
            }
        }

        // --- AI CONTROLLER ---
        this._updateAI();

        // --- PHYSICS ---
        this._updateShipPhysics(this.player);
        this._updateShipPhysics(this.ai);

        // --- BULLET vs SHIP COLLISIONS ---
        if (this.ai.alive && this.ai.invulnFrames <= 0) {
            for (let i = this.player.bullets.length - 1; i >= 0; i--) {
                if (checkCircleCollision(this.player.bullets[i], this.ai)) {
                    this.player.bullets.splice(i, 1);
                    this._awardPoint('PLAYER', this.ai);
                    return;
                }
            }
        }

        if (this.player.alive && this.player.invulnFrames <= 0) {
            for (let i = this.ai.bullets.length - 1; i >= 0; i--) {
                if (checkCircleCollision(this.ai.bullets[i], this.player)) {
                    this.ai.bullets.splice(i, 1);
                    this._awardPoint('AI', this.player);
                    return;
                }
            }
        }

        // --- CENTRAL GRAVITY STAR HAZARD ---
        if (this.gravityEnabled) {
            const starHazard = { x: this.star.x, y: this.star.y, radius: this.star.radius * 0.85 };
            if (this.player.alive && this.player.invulnFrames <= 0 && checkCircleCollision(this.player, starHazard)) {
                this._awardPoint('AI', this.player);
                return;
            }
            if (this.ai.alive && this.ai.invulnFrames <= 0 && checkCircleCollision(this.ai, starHazard)) {
                this._awardPoint('PLAYER', this.ai);
                return;
            }
        }
    }

    getState() {
        return {
            width: this.width,
            height: this.height,
            status: this.status,
            winner: this.winner,
            p1Score: this.p1Score,
            aiScore: this.aiScore,
            matchWinScore: MATCH_WIN_SCORE,
            round: this.round,
            frames: this.frames,
            roundResetTimer: this.roundResetTimer,
            gravityEnabled: this.gravityEnabled,
            difficulty: this.difficulty,
            star: { ...this.star },
            player: {
                ...this.player,
                bullets: this.player.bullets.map(b => ({ ...b }))
            },
            ai: {
                ...this.ai,
                bullets: this.ai.bullets.map(b => ({ ...b }))
            },
            particles: this.particles.map(pt => ({ ...pt }))
        };
    }
}
