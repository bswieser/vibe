/**
 * @file Broadsides/broadsides-engine.js
 * @description Pure, zero-DOM naval combat simulation engine for Broadsides.
 */

export const TWO_PI = Math.PI * 2;
export const CARDINAL_DIRECTIONS = [
    'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
    'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'
];

export const DEFAULT_CONFIG = Object.freeze({
    width: 800,
    height: 600,
    baseMaxSpeed: 2.5,
    turnRateBase: 0.035,
    acceleration: 0.015,
    shipWidth: 22,
    shipHeight: 50,
    reloadTimeMs: 3000,
    cannonsPerSide: 3,
    cannonLength: 8,
    cannonWidth: 4,
    cannonballSpeed: 6,
    cannonballDamage: 10,
    cannonballSailDamage: 15,
    projectileRadius: 3,
    projectileLifeFrames: 120,
    rammingDamage: 0.2,
    rammingCooldownMs: 167,
    windShiftIntervalMs: 15000,
    initialWindSpeed: 5,
    minWindSpeed: 2,
    maxWindSpeed: 7,
    aiFleeHullThreshold: 35,
    aiFleeDistance: 400,
    aiFireDistance: 350,
    aiBroadsideTolerance: Math.PI / 6,
    juryRigSpeedFactor: 0.12,
    juryRigRepairMs: 8000,
    juryRigRestoredSailHealth: 15
});

export const AI_DIFFICULTY_PROFILES = Object.freeze({
    easy: Object.freeze({
        reloadMultiplier: 1.35,
        spreadMultiplier: 1.8,
        fireDistance: 300,
        broadsideTolerance: Math.PI / 5,
        fleeHullThreshold: 45,
        turnDeadzone: 0.1
    }),
    normal: Object.freeze({
        reloadMultiplier: 1.0,
        spreadMultiplier: 1.0,
        fireDistance: 350,
        broadsideTolerance: Math.PI / 6,
        fleeHullThreshold: 35,
        turnDeadzone: 0.05
    }),
    admiral: Object.freeze({
        reloadMultiplier: 0.8,
        spreadMultiplier: 0.55,
        fireDistance: 410,
        broadsideTolerance: Math.PI / 7.5,
        fleeHullThreshold: 22,
        turnDeadzone: 0.03
    })
});

export function getAiDifficultyProfile(difficulty = 'normal') {
    const key = typeof difficulty === 'string' ? difficulty.toLowerCase() : 'normal';
    return AI_DIFFICULTY_PROFILES[key] || AI_DIFFICULTY_PROFILES.normal;
}

/**
 * Computes the shortest signed delta (dx, dy) from (fromX, fromY) to (toX, toY)
 * on a toroidal ocean of dimensions (worldWidth, worldHeight).
 */
export function toroidalDelta(fromX, fromY, toX, toY, worldWidth, worldHeight) {
    let dx = toX - fromX;
    let dy = toY - fromY;
    if (worldWidth > 0) {
        if (dx > worldWidth / 2) dx -= worldWidth;
        else if (dx < -worldWidth / 2) dx += worldWidth;
    }
    if (worldHeight > 0) {
        if (dy > worldHeight / 2) dy -= worldHeight;
        else if (dy < -worldHeight / 2) dy += worldHeight;
    }
    return { dx, dy };
}

/**
 * Mulberry32 seeded PRNG for deterministic simulation & testing.
 * @param {number} seed
 * @returns {() => number}
 */
export function createSeededRng(seed = 1337) {
    let a = seed >>> 0;
    return function nextRandom() {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Wraps an angle in radians into [0, 2*PI).
 * @param {number} angle
 * @returns {number}
 */
export function normalizeAngle(angle) {
    const a = angle % TWO_PI;
    return a < 0 ? a + TWO_PI : a;
}

/**
 * Returns the shortest signed angular delta (target - current) in [-PI, PI].
 * @param {number} currentAngle
 * @param {number} targetAngle
 * @returns {number}
 */
export function shortestAngleDiff(currentAngle, targetAngle) {
    let diff = normalizeAngle(targetAngle - currentAngle);
    if (diff > Math.PI) diff -= TWO_PI;
    return diff;
}

/**
 * Determines rudder direction (-1 left, 0 straight, 1 right) to turn toward targetAngle.
 * @param {number} currentAngle
 * @param {number} targetAngle
 * @param {number} [deadzone=0.05]
 * @returns {-1 | 0 | 1}
 */
export function determineTurnDirection(currentAngle, targetAngle, deadzone = 0.05) {
    const diff = shortestAngleDiff(currentAngle, targetAngle);
    if (Math.abs(diff) < deadzone) return 0;
    return diff > 0 ? 1 : -1;
}

/**
 * Converts wind angle in radians (0 = North, clockwise) into degrees and 16-point cardinal.
 * @param {number} radians
 * @returns {{ degrees: number, cardinal: string }}
 */
export function windCardinalFromRadians(radians) {
    const norm = normalizeAngle(radians);
    const degrees = Math.round((norm * 180) / Math.PI) % 360;
    const cardinal = CARDINAL_DIRECTIONS[Math.round(degrees / 22.5) % 16];
    return { degrees, cardinal };
}

export class Projectile {
    constructor({ x, y, angle, speed, owner, damage, sailDamage, radius = 3, lifeFrames = 120 }) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.speed = speed;
        this.radius = radius;
        this.owner = owner;
        this.lifeFrames = lifeFrames;
        this.damage = damage;
        this.sailDamage = sailDamage;
    }

    update(dtScale, worldWidth = 0, worldHeight = 0) {
        this.x += this.speed * Math.sin(this.angle) * dtScale;
        this.y -= this.speed * Math.cos(this.angle) * dtScale;
        if (worldWidth > 0) {
            this.x = ((this.x % worldWidth) + worldWidth) % worldWidth;
        }
        if (worldHeight > 0) {
            this.y = ((this.y % worldHeight) + worldHeight) % worldHeight;
        }
        this.lifeFrames -= dtScale;
    }
}

export class Ship {
    constructor({ x, y, angle, color, isPlayer = false, config = DEFAULT_CONFIG, rng = Math.random }) {
        this.x = x;
        this.y = y;
        this.angle = normalizeAngle(angle);
        this.speed = 0;
        this.baseMaxSpeed = config.baseMaxSpeed;
        this.turnRateBase = config.turnRateBase;
        this.acceleration = config.acceleration;
        this.sailHealth = 100;
        this.hullHealth = 100;
        this.color = color;
        this.width = config.shipWidth;
        this.height = config.shipHeight;
        this.mastHeight = this.height * 0.9;
        this.maxSailHeight = this.mastHeight * 0.8;
        this.portReloadTimer = 0;
        this.starboardReloadTimer = 0;
        this.juryRigTimerMs = 0;
        this.juryRigSpeedFactor = config.juryRigSpeedFactor ?? DEFAULT_CONFIG.juryRigSpeedFactor;
        this.juryRigRepairMs = config.juryRigRepairMs ?? DEFAULT_CONFIG.juryRigRepairMs;
        this.juryRigRestoredSailHealth = config.juryRigRestoredSailHealth ?? DEFAULT_CONFIG.juryRigRestoredSailHealth;
        const shipRef = this;
        this.cannons = {
            reloadTimeMs: config.reloadTimeMs,
            numCannonsPerSide: config.cannonsPerSide,
            cannonLength: config.cannonLength,
            cannonWidth: config.cannonWidth,
            get portReloadRemainingMs() {
                return shipRef.portReloadTimer;
            },
            set portReloadRemainingMs(v) {
                shipRef.portReloadTimer = Math.max(0, v);
            },
            get starboardReloadRemainingMs() {
                return shipRef.starboardReloadTimer;
            },
            set starboardReloadRemainingMs(v) {
                shipRef.starboardReloadTimer = Math.max(0, v);
            },
            get reloadRemainingMs() {
                return Math.max(shipRef.portReloadTimer, shipRef.starboardReloadTimer);
            },
            set reloadRemainingMs(v) {
                const clamped = Math.max(0, v);
                shipRef.portReloadTimer = clamped;
                shipRef.starboardReloadTimer = clamped;
            }
        };
        this.isPlayer = isPlayer;
        this.currentSailSetting = 0; // 0 (furled) to 5 (full sail)
        this.rudder = 0; // -1 left, 0 straight, 1 right

        // Pre-generated deterministic visual damage offsets (avoids per-frame flicker)
        this.crackLines = Array.from({ length: 5 }, () => ({
            x1: (rng() - 0.5) * 0.75,
            y1: (rng() - 0.5) * 0.75,
            x2: (rng() - 0.5) * 0.75,
            y2: (rng() - 0.5) * 0.75
        }));
        this.tatterHoles = Array.from({ length: 4 }, () => ({
            rx: rng() - 0.5,
            ry: rng() - 0.5,
            r: rng() * 4 + 2
        }));
    }

    /**
     * Computes wind effectiveness multiplier based on angle relative to wind.
     * @param {{ direction: number, speed: number }} wind
     * @returns {number}
     */
    getWindEffectiveness(wind) {
        const angleToWind = normalizeAngle(this.angle - wind.direction);
        // Sailing into wind (within +/- 45 deg of directly opposing wind) -> in irons
        if (angleToWind > Math.PI - Math.PI / 4 && angleToWind < Math.PI + Math.PI / 4) {
            return 0.05;
        }
        // Running with the wind (within +/- 60 deg of wind direction)
        if (angleToWind < Math.PI / 3 || angleToWind > TWO_PI - Math.PI / 3) {
            return 1.0;
        }
        // Reaching across the wind
        return 0.7;
    }

    /**
     * Computes target effective max speed given current sail health, sail setting, and wind.
     * @param {{ direction: number, speed: number }} wind
     * @returns {number}
     */
    calculateEffectiveMaxSpeed(wind) {
        const desiredSpeedFraction = this.currentSailSetting / 5;
        if (desiredSpeedFraction <= 0) return 0;
        const windEffectiveness = this.getWindEffectiveness(wind);
        if (this.sailHealth <= 0) {
            // Emergency jury-rig sail / sweep-oar mobility prevents permanent stalemate
            const juryWind = Math.max(0.4, windEffectiveness);
            return this.baseMaxSpeed * this.juryRigSpeedFactor * juryWind * (wind.speed / 5) * desiredSpeedFraction;
        }
        const sailFactor = this.sailHealth / 100;
        return this.baseMaxSpeed * sailFactor * windEffectiveness * (wind.speed / 5) * desiredSpeedFraction;
    }

    /**
     * Advances ship physics, turning, cooldowns, jury-rig repair, and toroidal world wrap.
     */
    update(dtScale, dtMs, wind, worldWidth, worldHeight) {
        if (this.portReloadTimer > 0) {
            this.portReloadTimer = Math.max(0, this.portReloadTimer - dtMs);
        }
        if (this.starboardReloadTimer > 0) {
            this.starboardReloadTimer = Math.max(0, this.starboardReloadTimer - dtMs);
        }

        // Dismasted auto jury-rig repair timer prevents indefinite stall
        if (this.sailHealth <= 0 && this.hullHealth > 0) {
            this.juryRigTimerMs += dtMs;
            if (this.juryRigTimerMs >= this.juryRigRepairMs) {
                this.sailHealth = this.juryRigRestoredSailHealth;
                this.juryRigTimerMs = 0;
            }
        } else {
            this.juryRigTimerMs = 0;
        }

        // Guard denominator so 0% sails never produces NaN turnRate
        const effectiveDenom = Math.max(0.25, this.baseMaxSpeed * Math.max(0.1, this.sailHealth / 100));
        const speedFactorForTurn = Math.min(1.5, Math.max(0.2, this.speed / effectiveDenom));
        const turnRate = this.turnRateBase * speedFactorForTurn * dtScale;

        if (this.rudder === -1) this.angle -= turnRate;
        if (this.rudder === 1) this.angle += turnRate;
        this.angle = normalizeAngle(this.angle);

        const targetSpeed = this.calculateEffectiveMaxSpeed(wind);
        const accelStep = this.acceleration * dtScale;

        if (this.speed < targetSpeed) {
            this.speed = Math.min(targetSpeed, this.speed + accelStep);
        } else if (this.speed > targetSpeed) {
            this.speed = Math.max(targetSpeed, this.speed - accelStep);
        }
        if (this.speed < 0) this.speed = 0;

        this.x += this.speed * Math.sin(this.angle) * dtScale;
        this.y -= this.speed * Math.cos(this.angle) * dtScale;

        // Toroidal wrap-around across ocean edges
        if (worldWidth > 0) {
            if (this.x > worldWidth) this.x -= worldWidth;
            else if (this.x < 0) this.x += worldWidth;
        }
        if (worldHeight > 0) {
            if (this.y > worldHeight) this.y -= worldHeight;
            else if (this.y < 0) this.y += worldHeight;
        }
    }

    canFire(side = 'both') {
        if (this.hullHealth <= 0) return false;
        if (side === 'port') return this.portReloadTimer <= 0;
        if (side === 'starboard') return this.starboardReloadTimer <= 0;
        return this.portReloadTimer <= 0 || this.starboardReloadTimer <= 0;
    }

    /**
     * Fires port ('port'), starboard ('starboard'), or both ('both') broadsides if reloaded.
     * Supports backwards-compatible fire(config, rng) and fire() -> 'both'.
     * @returns {Projectile[]}
     */
    fire(sideOrConfig = 'both', configOrRng = DEFAULT_CONFIG, rngArg = Math.random, spreadMultiplier = 1.0) {
        let side = 'both';
        let config = DEFAULT_CONFIG;
        let rng = Math.random;
        let spreadMult = spreadMultiplier;

        if (typeof sideOrConfig === 'string') {
            side = sideOrConfig;
            config = configOrRng || DEFAULT_CONFIG;
            rng = typeof rngArg === 'function' ? rngArg : Math.random;
        } else {
            side = 'both';
            config = sideOrConfig || DEFAULT_CONFIG;
            rng = typeof configOrRng === 'function' ? configOrRng : Math.random;
        }

        if (!this.canFire(side)) return [];

        const sidesToFire = [];
        if ((side === 'port' || side === 'both') && this.portReloadTimer <= 0) {
            sidesToFire.push(-1);
            this.portReloadTimer = this.cannons.reloadTimeMs;
        }
        if ((side === 'starboard' || side === 'both') && this.starboardReloadTimer <= 0) {
            sidesToFire.push(1);
            this.starboardReloadTimer = this.cannons.reloadTimeMs;
        }
        if (sidesToFire.length === 0) return [];

        const spawned = [];
        const numPerSide = this.cannons.numCannonsPerSide;
        const owner = this.isPlayer ? 'player' : 'ai';

        for (const sideDir of sidesToFire) {
            for (let i = 0; i < numPerSide; i++) {
                const fireAngle = this.angle + (Math.PI / 2) * sideDir;
                const spread = (rng() - 0.5) * 0.1 * spreadMult;
                const yOffset = (-this.height / 2 + this.height * 0.25) + i * ((this.height * 0.5) / numPerSide);

                const muzzleX = this.x + (this.width / 2) * sideDir * Math.cos(this.angle) - yOffset * Math.sin(this.angle);
                const muzzleY = this.y + (this.width / 2) * sideDir * Math.sin(this.angle) + yOffset * Math.cos(this.angle);

                spawned.push(new Projectile({
                    x: muzzleX,
                    y: muzzleY,
                    angle: fireAngle + spread,
                    speed: config.cannonballSpeed + (rng() - 0.5),
                    owner,
                    damage: config.cannonballDamage,
                    sailDamage: config.cannonballSailDamage,
                    radius: config.projectileRadius,
                    lifeFrames: config.projectileLifeFrames
                }));
            }
        }
        return spawned;
    }

    takeDamage(amount, type = 'hull') {
        if (this.hullHealth <= 0) return false;
        if (type === 'hull') {
            this.hullHealth = Math.max(0, this.hullHealth - amount);
            return this.hullHealth === 0;
        }
        if (type === 'sails') {
            this.sailHealth = Math.max(0, this.sailHealth - amount);
            return false;
        }
        return false;
    }
}

export class BroadsidesEngine {
    constructor(options = {}) {
        this.config = { ...DEFAULT_CONFIG, ...(options.config || {}) };
        this.seed = options.seed ?? null;
        this.rng = this.seed !== null ? createSeededRng(this.seed) : (options.rng || Math.random);
        this.difficulty = options.difficulty || 'normal';
        this.playerShip = null;
        this.aiShip = null;
        this.projectiles = [];
        this.wind = { direction: 0, speed: this.config.initialWindSpeed };
        this.gameOver = false;
        this.gameWinner = null; // 'player' | 'ai' | 'draw' | null
        this.rammingCooldownMs = 0;
        this.windTimerMs = 0;
        this.elapsedMs = 0;
        this.playerInput = { left: false, right: false, fire: false, firePort: false, fireStarboard: false };
        this.stats = { playerShots: 0, aiShots: 0, playerHits: 0, aiHits: 0, rammings: 0 };
        this.recentEffects = []; // Short-lived splashes/smoke cues for renderer
        this.audioEvents = [];

        this.reset(options);
    }

    setDifficulty(difficulty) {
        const key = typeof difficulty === 'string' ? difficulty.toLowerCase() : 'normal';
        this.difficulty = AI_DIFFICULTY_PROFILES[key] ? key : 'normal';
        if (this.aiShip) {
            const profile = getAiDifficultyProfile(this.difficulty);
            this.aiShip.cannons.reloadTimeMs = Math.round(this.config.reloadTimeMs * profile.reloadMultiplier);
        }
        return this.difficulty;
    }

    drainAudioEvents() {
        const events = this.audioEvents;
        this.audioEvents = [];
        return events;
    }

    reset(options = {}) {
        if (options.seed !== undefined && options.seed !== null) {
            this.seed = options.seed;
            this.rng = createSeededRng(this.seed);
        } else if (this.seed !== null && options.preserveSeed !== true) {
            this.rng = createSeededRng(this.seed);
        }
        if (options.difficulty) {
            const key = String(options.difficulty).toLowerCase();
            if (AI_DIFFICULTY_PROFILES[key]) this.difficulty = key;
        }

        const { width, height } = this.config;
        const aiProfile = getAiDifficultyProfile(this.difficulty);

        this.playerShip = new Ship({
            x: 150,
            y: height / 2,
            angle: 0,
            color: 'royalblue',
            isPlayer: true,
            config: this.config,
            rng: this.rng
        });
        this.playerShip.currentSailSetting = options.initialPlayerSail ?? 1;

        this.aiShip = new Ship({
            x: width - 150,
            y: height / 2,
            angle: Math.PI,
            color: 'crimson',
            isPlayer: false,
            config: {
                ...this.config,
                reloadTimeMs: Math.round(this.config.reloadTimeMs * aiProfile.reloadMultiplier)
            },
            rng: this.rng
        });
        this.aiShip.currentSailSetting = 2;

        this.projectiles = [];
        this.wind = {
            direction: options.windDirection ?? this.rng() * TWO_PI,
            speed: options.windSpeed ?? this.config.initialWindSpeed
        };
        this.gameOver = false;
        this.gameWinner = null;
        this.rammingCooldownMs = 0;
        this.windTimerMs = 0;
        this.elapsedMs = 0;
        this.playerInput = { left: false, right: false, fire: false, firePort: false, fireStarboard: false };
        this.stats = { playerShots: 0, aiShots: 0, playerHits: 0, aiHits: 0, rammings: 0 };
        this.recentEffects = [];
        this.audioEvents = [];
    }

    setPlayerInput(partial) {
        Object.assign(this.playerInput, partial);
    }

    setPlayerSailSetting(setting) {
        if (this.gameOver || !this.playerShip) return this.playerShip?.currentSailSetting ?? 0;
        const clamped = Math.max(0, Math.min(5, Math.round(setting)));
        this.playerShip.currentSailSetting = clamped;
        return clamped;
    }

    adjustPlayerSail(delta) {
        if (this.gameOver || !this.playerShip) return this.playerShip?.currentSailSetting ?? 0;
        return this.setPlayerSailSetting(this.playerShip.currentSailSetting + delta);
    }

    firePlayerBroadside(side = 'both') {
        if (this.gameOver || !this.playerShip) return false;
        const spawned = this.playerShip.fire(side, this.config, this.rng);
        if (spawned.length > 0) {
            this.projectiles.push(...spawned);
            this.stats.playerShots += spawned.length;
            this.recentEffects.push({
                type: 'smoke',
                x: this.playerShip.x,
                y: this.playerShip.y,
                ttlMs: 350
            });
            this.audioEvents.push({
                type: 'cannon',
                owner: 'player',
                side,
                count: spawned.length
            });
            return true;
        }
        return false;
    }

    shiftWind() {
        this.wind.direction = this.rng() * TWO_PI;
        const span = this.config.maxWindSpeed - this.config.minWindSpeed + 1;
        this.wind.speed = Math.floor(this.rng() * span) + this.config.minWindSpeed;
    }

    updateAI() {
        const ai = this.aiShip;
        const player = this.playerShip;
        if (this.gameOver || ai.hullHealth <= 0) return;

        const profile = getAiDifficultyProfile(this.difficulty);
        const { dx, dy } = toroidalDelta(ai.x, ai.y, player.x, player.y, this.config.width, this.config.height);
        const distance = Math.hypot(dx, dy);
        const angleToPlayer = normalizeAngle(Math.atan2(dx, -dy));

        ai.rudder = 0;

        // Shortest-angle broadside checks across wrapped ocean
        const angleDiffStarboard = Math.abs(shortestAngleDiff(ai.angle + Math.PI / 2, angleToPlayer));
        const angleDiffPort = Math.abs(shortestAngleDiff(ai.angle - Math.PI / 2, angleToPlayer));

        if (ai.hullHealth < profile.fleeHullThreshold && distance < this.config.aiFleeDistance) {
            const fleeAngle = normalizeAngle(angleToPlayer + Math.PI);
            ai.rudder = determineTurnDirection(ai.angle, fleeAngle, profile.turnDeadzone);
            ai.currentSailSetting = 5;
        } else {
            const idealLeftBroadside = normalizeAngle(angleToPlayer - Math.PI / 2);
            const idealRightBroadside = normalizeAngle(angleToPlayer + Math.PI / 2);

            let diffLeft = Math.abs(shortestAngleDiff(ai.angle, idealLeftBroadside));
            let diffRight = Math.abs(shortestAngleDiff(ai.angle, idealRightBroadside));

            // Admiral prefers turning the loaded broadside toward the player
            if (this.difficulty === 'admiral') {
                if (ai.starboardReloadTimer <= 0 && ai.portReloadTimer > 0) diffLeft -= 0.4;
                else if (ai.portReloadTimer <= 0 && ai.starboardReloadTimer > 0) diffRight -= 0.4;
            }

            if (diffLeft < diffRight) {
                ai.rudder = determineTurnDirection(ai.angle, idealLeftBroadside, profile.turnDeadzone);
            } else {
                ai.rudder = determineTurnDirection(ai.angle, idealRightBroadside, profile.turnDeadzone);
            }

            if (distance > 250) {
                ai.currentSailSetting = 4;
            } else if (distance < 150) {
                ai.currentSailSetting = 2;
            } else {
                ai.currentSailSetting = 3;
            }

            if (distance < profile.fireDistance) {
                let fireSide = null;
                if (angleDiffStarboard < profile.broadsideTolerance && ai.canFire('starboard')) {
                    fireSide = 'starboard';
                } else if (angleDiffPort < profile.broadsideTolerance && ai.canFire('port')) {
                    fireSide = 'port';
                }

                if (fireSide) {
                    const spawned = ai.fire(fireSide, this.config, this.rng, profile.spreadMultiplier);
                    if (spawned.length > 0) {
                        this.projectiles.push(...spawned);
                        this.stats.aiShots += spawned.length;
                        this.recentEffects.push({
                            type: 'smoke',
                            x: ai.x,
                            y: ai.y,
                            ttlMs: 350
                        });
                        this.audioEvents.push({
                            type: 'cannon',
                            owner: 'ai',
                            side: fireSide,
                            count: spawned.length
                        });
                    }
                }
            }
        }
    }

    checkCollisions(dtMs) {
        if (this.gameOver) return;

        // Reverse iteration prevents skipping projectiles when splicing
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const p = this.projectiles[i];
            if (p.lifeFrames <= 0) {
                this.recentEffects.push({
                    type: 'splash',
                    x: p.x,
                    y: p.y,
                    ttlMs: 280
                });
                this.audioEvents.push({ type: 'splash' });
                this.projectiles.splice(i, 1);
                continue;
            }

            const target = p.owner === 'player' ? this.aiShip : this.playerShip;
            if (target.hullHealth <= 0) continue;

            const { dx, dy } = toroidalDelta(p.x, p.y, target.x, target.y, this.config.width, this.config.height);
            const dist = Math.hypot(dx, dy);
            const hitRadius = (Math.max(target.width, target.height) / 2) * 0.8;

            if (dist < hitRadius) {
                const sailHitChance = 0.3 * (target.currentSailSetting / 5);
                const hitType = this.rng() < sailHitChance ? 'sails' : 'hull';
                target.takeDamage(hitType === 'sails' ? p.sailDamage : p.damage, hitType);

                if (p.owner === 'player') this.stats.playerHits++;
                else this.stats.aiHits++;

                const fxType = hitType === 'sails' ? 'sailHit' : 'hullHit';
                this.recentEffects.push({
                    type: fxType,
                    x: p.x,
                    y: p.y,
                    ttlMs: 300
                });
                this.audioEvents.push({ type: fxType });
                this.projectiles.splice(i, 1);
            }
        }

        // Ship-to-ship ramming collision (toroidal-aware)
        if (this.playerShip.hullHealth > 0 && this.aiShip.hullHealth > 0) {
            const { dx: dxRam, dy: dyRam } = toroidalDelta(
                this.aiShip.x,
                this.aiShip.y,
                this.playerShip.x,
                this.playerShip.y,
                this.config.width,
                this.config.height
            );
            const distanceRam = Math.hypot(dxRam, dyRam);
            const collisionThreshold = (this.playerShip.width / 2 + this.aiShip.width / 2) * 1.2;

            if (distanceRam < collisionThreshold && this.rammingCooldownMs <= 0) {
                this.playerShip.takeDamage(this.config.rammingDamage, 'hull');
                this.aiShip.takeDamage(this.config.rammingDamage, 'hull');
                this.stats.rammings++;
                this.audioEvents.push({ type: 'ram' });

                const overlap = collisionThreshold - distanceRam;
                const nx = distanceRam > 0.001 ? dxRam / distanceRam : 1;
                const ny = distanceRam > 0.001 ? dyRam / distanceRam : 0;
                const knockbackX = nx * overlap * 0.1;
                const knockbackY = ny * overlap * 0.1;

                this.playerShip.x += knockbackX;
                this.playerShip.y += knockbackY;
                this.aiShip.x -= knockbackX;
                this.aiShip.y -= knockbackY;

                this.playerShip.speed *= 0.95;
                this.aiShip.speed *= 0.95;

                this.rammingCooldownMs = this.config.rammingCooldownMs;
            }
        }

        if (this.rammingCooldownMs > 0) {
            this.rammingCooldownMs = Math.max(0, this.rammingCooldownMs - dtMs);
        }

        // Evaluate win/loss/draw cleanly after all damage this step
        const playerSunk = this.playerShip.hullHealth <= 0;
        const aiSunk = this.aiShip.hullHealth <= 0;
        if (playerSunk && aiSunk) {
            this.gameOver = true;
            this.gameWinner = 'draw';
            this.audioEvents.push({ type: 'gameOver', winner: 'draw' });
        } else if (aiSunk) {
            this.gameOver = true;
            this.gameWinner = 'player';
            this.audioEvents.push({ type: 'gameOver', winner: 'player' });
        } else if (playerSunk) {
            this.gameOver = true;
            this.gameWinner = 'ai';
            this.audioEvents.push({ type: 'gameOver', winner: 'ai' });
        }
    }

    /**
     * Advances simulation by dtMs milliseconds.
     * @param {number} dtMs
     * @param {{ clamp?: boolean }} [options]
     */
    step(dtMs, options = {}) {
        const clampedDt = options.clamp === false ? Math.max(0, dtMs) : Math.max(0, Math.min(250, dtMs));
        if (clampedDt === 0) return;

        // Age visual effects even if game just ended
        for (let i = this.recentEffects.length - 1; i >= 0; i--) {
            this.recentEffects[i].ttlMs -= clampedDt;
            if (this.recentEffects[i].ttlMs <= 0) this.recentEffects.splice(i, 1);
        }

        if (this.gameOver) return;

        const dtScale = clampedDt / (1000 / 60);
        this.elapsedMs += clampedDt;
        this.windTimerMs += clampedDt;

        while (this.windTimerMs >= this.config.windShiftIntervalMs) {
            this.windTimerMs -= this.config.windShiftIntervalMs;
            this.shiftWind();
        }

        // Apply player rudder & fire inputs
        this.playerShip.rudder = 0;
        if (this.playerInput.left && !this.playerInput.right) this.playerShip.rudder = -1;
        else if (this.playerInput.right && !this.playerInput.left) this.playerShip.rudder = 1;

        if (this.playerInput.fire) {
            this.firePlayerBroadside('both');
        } else {
            if (this.playerInput.firePort) this.firePlayerBroadside('port');
            if (this.playerInput.fireStarboard) this.firePlayerBroadside('starboard');
        }

        this.playerShip.update(dtScale, clampedDt, this.wind, this.config.width, this.config.height);
        this.updateAI();
        this.aiShip.update(dtScale, clampedDt, this.wind, this.config.width, this.config.height);

        for (let i = 0; i < this.projectiles.length; i++) {
            this.projectiles[i].update(dtScale, this.config.width, this.config.height);
        }

        this.checkCollisions(clampedDt);
    }

    getSnapshot() {
        const windDisplay = windCardinalFromRadians(this.wind.direction);
        return {
            elapsedMs: this.elapsedMs,
            gameOver: this.gameOver,
            gameWinner: this.gameWinner,
            difficulty: this.difficulty,
            wind: {
                direction: this.wind.direction,
                speed: this.wind.speed,
                degrees: windDisplay.degrees,
                cardinal: windDisplay.cardinal
            },
            player: {
                x: this.playerShip.x,
                y: this.playerShip.y,
                angle: this.playerShip.angle,
                speed: this.playerShip.speed,
                hullHealth: this.playerShip.hullHealth,
                sailHealth: this.playerShip.sailHealth,
                isDismasted: this.playerShip.sailHealth <= 0,
                sailSetting: this.playerShip.currentSailSetting,
                portReloadTimer: this.playerShip.portReloadTimer,
                starboardReloadTimer: this.playerShip.starboardReloadTimer,
                reloadRemainingMs: this.playerShip.cannons.reloadRemainingMs,
                reloadTimeMs: this.playerShip.cannons.reloadTimeMs
            },
            ai: {
                x: this.aiShip.x,
                y: this.aiShip.y,
                angle: this.aiShip.angle,
                speed: this.aiShip.speed,
                hullHealth: this.aiShip.hullHealth,
                sailHealth: this.aiShip.sailHealth,
                isDismasted: this.aiShip.sailHealth <= 0,
                sailSetting: this.aiShip.currentSailSetting,
                portReloadTimer: this.aiShip.portReloadTimer,
                starboardReloadTimer: this.aiShip.starboardReloadTimer,
                reloadRemainingMs: this.aiShip.cannons.reloadRemainingMs
            },
            projectileCount: this.projectiles.length,
            stats: { ...this.stats }
        };
    }
}
