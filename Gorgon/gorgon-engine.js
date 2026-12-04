/**
 * @file Gorgon/gorgon-engine.js
 * @description Pure headless game logic, wrapping world math, physics, and collision engine for Gorgon.
 * Zero DOM dependencies — importable directly by both index.html and Node.js unit tests.
 */

export const VIEWPORT_WIDTH = 800;
export const VIEWPORT_HEIGHT = 400;
export const RADAR_WIDTH = 800;
export const RADAR_HEIGHT = 50;

export const LEVEL_WIDTH = 2800;
export const LEVEL_HEIGHT = VIEWPORT_HEIGHT;

export const PLAYER_WIDTH = 40;
export const PLAYER_HEIGHT = 20;
export const PLAYER_COLOR = '#00FF00';
export const PLAYER_MAX_SPEED_X = 6;
export const PLAYER_ACCELERATION = 0.25;
export const PLAYER_FRICTION = 0.96;
export const PLAYER_VERTICAL_SPEED = 3.5;

export const LASER_COLOR = '#FF5555';
export const LASER_SPEED = 9;
export const LASER_WIDTH = 12;
export const LASER_HEIGHT = 3;
export const MAX_LASERS = 7;
export const LASER_MAX_RANGE = 760;

export const HUMAN_HEAD_RADIUS = 4;
export const HUMAN_BODY_HEIGHT = 10;
export const HUMAN_LEG_LENGTH = 6;
export const HUMAN_ARM_LENGTH = 5;
export const HUMAN_WIDTH = HUMAN_HEAD_RADIUS * 2;
export const HUMAN_HEIGHT = HUMAN_HEAD_RADIUS * 2 + HUMAN_BODY_HEIGHT + HUMAN_LEG_LENGTH;
export const HUMAN_COLOR = '#00FFFF';
export const INITIAL_HUMANS = 6;
export const HUMAN_FALL_SPEED = 2.4;

export const GORGON_WIDTH = 28;
export const GORGON_HEIGHT = 28;
export const GORGON_COLOR = '#FF00FF';
export const MUTANT_COLOR = '#FF3366';
export const GORGON_SPEED_Y = 1.2;
export const GORGON_DROP_CHANCE = 0.007;
export const MAX_GORGONS = 9;
export const MAX_GORGONS_CAP = 18;
export const GORGON_SPEED_Y_CAP = 2.6;
export const GORGON_DROP_CHANCE_CAP = 0.025;
export const GORGON_FIRE_CHANCE_CAP = 0.04;
export const GORGONS_PER_WAVE = 5;
export const SCORE_PER_WAVE = 800;

export const PELLET_COLOR = '#FFFF00';
export const PELLET_SIZE = 3.5;
export const PELLET_SPEED = 2.5;
export const GORGON_FIRE_CHANCE = 0.015;

export const STAR_COUNT = 160;
export const MOUNTAIN_LAYERS = 3;
export const GROUND_HEIGHT = 40;
export const GROUND_Y = LEVEL_HEIGHT - GROUND_HEIGHT / MOUNTAIN_LAYERS + 5;

export const INITIAL_LIVES = 3;
export const INITIAL_SMART_BOMBS = 3;
export const MAX_SMART_BOMBS = 5;
export const FLIP_COOLDOWN_MS = 200;
export const INVULNERABILITY_FRAMES = 90;

export const SCORE_GORGON_KILL = 100;
export const SCORE_MUTANT_KILL = 150;
export const SCORE_HUMAN_RESCUE = 250;
export const PENALTY_FRIENDLY_FIRE = 500;

/**
 * Wraps any numeric value into [0, max).
 */
export function wrapValue(value, max) {
    return ((value % max) + max) % max;
}

/**
 * Shortest signed distance from `from` to `to` on a circular domain of length `max`.
 * Result is in (-max/2, max/2].
 */
export function wrappedDelta(from, to, max) {
    let delta = wrapValue(to - from, max);
    if (delta > max / 2) delta -= max;
    return delta;
}

/**
 * Standard axis-aligned bounding box overlap check.
 */
export function rectsOverlap(x1, y1, w1, h1, x2, y2, w2, h2) {
    return (
        x1 < x2 + w2 &&
        x1 + w1 > x2 &&
        y1 < y2 + h2 &&
        y1 + h1 > y2
    );
}

/**
 * Cylindrical-world AABB collision check across the horizontal wrap seam.
 */
export function checkWrappedCollision(entity1, entity2, levelWidth = LEVEL_WIDTH) {
    const w1 = entity1.width ?? entity1.size;
    const h1 = entity1.height ?? entity1.size;
    const w2 = entity2.width ?? entity2.size;
    const h2 = entity2.height ?? entity2.size;

    return (
        rectsOverlap(entity1.x, entity1.y, w1, h1, entity2.x, entity2.y, w2, h2) ||
        rectsOverlap(entity1.x, entity1.y, w1, h1, entity2.x - levelWidth, entity2.y, w2, h2) ||
        rectsOverlap(entity1.x, entity1.y, w1, h1, entity2.x + levelWidth, entity2.y, w2, h2)
    );
}

/**
 * Mulberry32 deterministic PRNG for reproducible tests.
 */
export function createSeededRng(seed = 1337) {
    let state = seed >>> 0;
    return function nextRandom() {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export class GorgonGame {
    constructor({
        rng = Math.random,
        viewportWidth = VIEWPORT_WIDTH,
        viewportHeight = VIEWPORT_HEIGHT
    } = {}) {
        this.rng = rng;
        this.viewportWidth = viewportWidth;
        this.viewportHeight = viewportHeight;
        this.levelWidth = LEVEL_WIDTH;
        this.levelHeight = viewportHeight;
        this.groundY = this.levelHeight - GROUND_HEIGHT / MOUNTAIN_LAYERS + 5;

        this.score = 0;
        this.lives = INITIAL_LIVES;
        this.smartBombs = INITIAL_SMART_BOMBS;
        this.smartBombFlash = 0;
        this.humansSaved = 0;
        this.gorgonsDestroyed = 0;
        this.wave = 1;
        this.difficultyLevel = 1;
        this._highestBombWave = 1;
        this.tick = 0;
        this.gameOver = false;
        this.gameRunning = true;
        this.invulnerableFrames = 0;
        this.lastFlipTime = -FLIP_COOLDOWN_MS;
        this.lastEventDetails = [];

        this.player = null;
        this.lasers = [];
        this.humans = [];
        this.gorgons = [];
        this.pellets = [];
        this.stars = [];
        this.mountains = [];
        this.cameraX = 0;

        this.reset();
    }

    reset() {
        this.score = 0;
        this.lives = INITIAL_LIVES;
        this.smartBombs = INITIAL_SMART_BOMBS;
        this.smartBombFlash = 0;
        this.humansSaved = 0;
        this.gorgonsDestroyed = 0;
        this.wave = 1;
        this.difficultyLevel = 1;
        this._highestBombWave = 1;
        this.tick = 0;
        this.gameOver = false;
        this.gameRunning = true;
        this.invulnerableFrames = 0;
        this.lastFlipTime = -FLIP_COOLDOWN_MS;
        this.lastEventDetails = [];

        this.player = {
            x: this.viewportWidth / 4,
            y: this.levelHeight - PLAYER_HEIGHT - GROUND_HEIGHT - 28,
            dx: 0,
            dy: 0,
            width: PLAYER_WIDTH,
            height: PLAYER_HEIGHT,
            color: PLAYER_COLOR,
            direction: 1,
            isThrusting: false
        };

        this.cameraX = this.player.x - this.viewportWidth * 0.4;
        this.lasers = [];
        this.humans = [];
        this.gorgons = [];
        this.pellets = [];
        this.stars = [];
        this.mountains = [];

        const starTints = ['#ffffff', '#cceeff', '#ffe8aa', '#c9d6ff', '#ffd2e6'];
        for (let i = 0; i < STAR_COUNT; i++) {
            this.stars.push({
                x: this.rng() * this.levelWidth,
                y: this.rng() * (this.levelHeight - GROUND_HEIGHT - 45),
                size: this.rng() * 1.5 + 0.6,
                opacity: this.rng() * 0.55 + 0.3,
                twinklePhase: this.rng() * Math.PI * 2,
                color: starTints[Math.floor(this.rng() * starTints.length)]
            });
        }

        // Distribute surface colonists evenly across the planet with slight jitter
        const sector = this.levelWidth / INITIAL_HUMANS;
        for (let i = 0; i < INITIAL_HUMANS; i++) {
            const hx = i * sector + sector * (0.2 + this.rng() * 0.6);
            this.humans.push(this._createHuman(hx));
        }

        this._generateMountains();
    }

    _createHuman(x = this.rng() * this.levelWidth) {
        return {
            x: wrapValue(x, this.levelWidth),
            y: this.groundY - HUMAN_HEIGHT,
            width: HUMAN_WIDTH,
            height: HUMAN_HEIGHT,
            color: HUMAN_COLOR,
            isCaptured: false,
            isFalling: false,
            capturedBy: null,
            phase: this.rng() * Math.PI * 2
        };
    }

    /**
     * Generates 3 seamless periodic jagged Defender/Gorgon mountain ridge layers.
     * Layer 0 = far distant peaks, Layer 1 = mid-ground crags, Layer 2 = world-locked foreground Defender range.
     */
    _generateMountains() {
        this.mountains = [];
        const configs = [
            // Far cosmic range (tall silhouette, low parallax)
            { segments: 40, minH: 72, maxH: 158, jagged: 0.72, plateauChance: 0.18 },
            // Mid Martian ridge
            { segments: 52, minH: 46, maxH: 122, jagged: 0.82, plateauChance: 0.15 },
            // Foreground world-locked classic Defender/Gorgon range
            { segments: 64, minH: 26, maxH: 96, jagged: 0.90, plateauChance: 0.12 }
        ];

        for (let layer = 0; layer < MOUNTAIN_LAYERS; layer++) {
            const cfg = configs[layer] || configs[configs.length - 1];
            const points = [];
            const step = this.levelWidth / cfg.segments;
            let prevH = cfg.minH + this.rng() * (cfg.maxH - cfg.minH) * 0.6;
            let goingUp = true;

            for (let s = 0; s < cfg.segments; s++) {
                const x = s * step;
                let h;
                if (s === 0) {
                    h = prevH;
                } else if (this.rng() < cfg.plateauChance) {
                    h = prevH; // Flat mesa top like classic Defender mountains
                } else {
                    const span = cfg.maxH - cfg.minH;
                    const delta = (0.22 + this.rng() * 0.58) * span * cfg.jagged;
                    h = goingUp ? prevH + delta : prevH - delta;
                    if (h > cfg.maxH) {
                        h = cfg.maxH - this.rng() * span * 0.12;
                        goingUp = false;
                    } else if (h < cfg.minH) {
                        h = cfg.minH + this.rng() * span * 0.12;
                        goingUp = true;
                    } else if (this.rng() < 0.72) {
                        goingUp = !goingUp;
                    }
                }
                prevH = h;
                points.push({ x, height: Math.round(h) });
            }

            // Seam closure: match final vertex at x = LEVEL_WIDTH seamlessly to points[0]
            points.push({ x: this.levelWidth, height: points[0].height });
            this.mountains.push(points);
        }
    }

    /**
     * Samples the continuous terrain height above the bottom of the viewport at world coordinate x.
     */
    getTerrainHeightAt(x, layerIndex = MOUNTAIN_LAYERS - 1) {
        const layer = this.mountains[layerIndex];
        if (!layer || layer.length < 2) return GROUND_HEIGHT;
        const wx = wrapValue(x, this.levelWidth);
        const segCount = layer.length - 1;
        const segWidth = this.levelWidth / segCount;
        const idx = Math.min(segCount - 1, Math.floor(wx / segWidth));
        const p0 = layer[idx];
        const p1 = layer[idx + 1];
        const t = (wx - p0.x) / Math.max(1e-6, p1.x - p0.x);
        return p0.height + (p1.height - p0.height) * t;
    }

    /**
     * Spawns an opening squadron of Gorgons spread across the planet when a mission launches.
     */
    spawnOpeningWave(count = 3) {
        const spawned = [];
        for (let i = 0; i < count; i++) {
            const g = this.spawnGorgon(true);
            if (g) {
                // Place at visible-to-mid altitudes away from immediate player overlap
                g.y = 22 + this.rng() * 72;
                const distFromPlayer = wrappedDelta(this.player.x, g.x, this.levelWidth);
                if (Math.abs(distFromPlayer) < 220) {
                    g.x = wrapValue(this.player.x + (distFromPlayer >= 0 ? 320 : -320), this.levelWidth);
                }
                spawned.push(g);
            }
        }
        return spawned;
    }

    /**
     * Classic Defender Smart Bomb (B): destroys all enemies & pellets currently on-screen,
     * safely releasing any captured humans into freefall.
     */
    triggerSmartBomb(events = []) {
        if (!this.gameRunning || this.gameOver || this.smartBombs <= 0) return false;
        this.smartBombs--;
        this.smartBombFlash = 18;

        const viewCenter = wrapValue(this.cameraX + this.viewportWidth / 2, this.levelWidth);
        const halfView = this.viewportWidth / 2 + 48;
        let destroyedCount = 0;

        for (let i = this.gorgons.length - 1; i >= 0; i--) {
            const gorgon = this.gorgons[i];
            const gx = gorgon.x + gorgon.width / 2;
            if (Math.abs(wrappedDelta(viewCenter, gx, this.levelWidth)) <= halfView) {
                const gy = gorgon.y + gorgon.height / 2;
                const pts = gorgon.type === 'mutant' ? SCORE_MUTANT_KILL : SCORE_GORGON_KILL;
                this.score += pts;
                this.gorgonsDestroyed++;
                destroyedCount++;
                this._releaseCapturedHuman(gorgon);
                this.gorgons.splice(i, 1);
                this._emitEvent(events, 'gorgon_destroyed', { x: gx, y: gy, points: pts });
            }
        }

        for (let i = this.pellets.length - 1; i >= 0; i--) {
            const p = this.pellets[i];
            if (Math.abs(wrappedDelta(viewCenter, p.x, this.levelWidth)) <= halfView) {
                this.pellets.splice(i, 1);
            }
        }

        this._emitEvent(events, 'smart_bomb', {
            x: this.player.x + this.player.width / 2,
            y: this.player.y + this.player.height / 2,
            destroyedCount
        });
        this.getDifficultyMetrics();
        return true;
    }

    flipDirection(nowMs = 0) {
        if (!this.gameRunning || this.gameOver) return false;
        if (nowMs - this.lastFlipTime < FLIP_COOLDOWN_MS) return false;
        this.player.direction *= -1;
        this.lastFlipTime = nowMs;
        return true;
    }

    fireLaser() {
        if (!this.gameRunning || this.gameOver) return null;
        if (this.lasers.length >= MAX_LASERS) return null;

        const laserY = this.player.y + this.player.height / 2 - LASER_HEIGHT / 2;
        const rawLaserX = this.player.direction === 1
            ? this.player.x + this.player.width
            : this.player.x - LASER_WIDTH;

        const laser = {
            x: wrapValue(rawLaserX, this.levelWidth),
            y: laserY,
            width: LASER_WIDTH,
            height: LASER_HEIGHT,
            color: LASER_COLOR,
            direction: this.player.direction,
            distanceTraveled: 0,
            maxRange: LASER_MAX_RANGE
        };
        this.lasers.push(laser);
        return laser;
    }

    /**
     * Computes progressive difficulty parameters from score and gorgonsDestroyed.
     */
    getDifficultyMetrics() {
        const killTier = Math.floor(this.gorgonsDestroyed / GORGONS_PER_WAVE);
        const scoreTier = Math.floor(this.score / SCORE_PER_WAVE);
        const tier = Math.max(killTier, scoreTier);
        const level = 1 + tier;
        this.difficultyLevel = level;
        this.wave = level;
        if (level >= this._highestBombWave + 2) {
            this._highestBombWave = level;
            this.smartBombs = Math.min(MAX_SMART_BOMBS, this.smartBombs + 1);
        }

        return {
            wave: level,
            difficultyLevel: level,
            maxGorgons: Math.min(MAX_GORGONS_CAP, MAX_GORGONS + tier),
            spawnChance: Math.min(
                GORGON_DROP_CHANCE_CAP,
                Number((GORGON_DROP_CHANCE + tier * 0.0018).toFixed(5))
            ),
            gorgonSpeedY: Math.min(
                GORGON_SPEED_Y_CAP,
                Number((GORGON_SPEED_Y + tier * 0.14).toFixed(4))
            ),
            fireChance: Math.min(
                GORGON_FIRE_CHANCE_CAP,
                Number((GORGON_FIRE_CHANCE + tier * 0.0025).toFixed(5))
            )
        };
    }

    _emitEvent(events, type, detail = null) {
        if (Array.isArray(events)) {
            events.push(type);
        }
        if (detail) {
            this.lastEventDetails.push({ type, ...detail });
        } else {
            this.lastEventDetails.push({ type });
        }
    }

    /**
     * Advances the simulation by one frame (~1/60s).
     * @param {{ left?: boolean, right?: boolean, up?: boolean, down?: boolean, fire?: boolean, flip?: boolean }} input
     * @param {number} nowMs
     */
    step(input = {}, nowMs = 0) {
        this.lastEventDetails = [];
        if (!this.gameRunning || this.gameOver) {
            return { gameOver: this.gameOver, events: [], eventDetails: [] };
        }

        const events = [];
        this.tick++;
        this.getDifficultyMetrics();

        if (this.invulnerableFrames > 0) {
            this.invulnerableFrames--;
        }
        if (this.smartBombFlash > 0) {
            this.smartBombFlash--;
        }

        if (input.smartBomb) {
            this.triggerSmartBomb(events);
        }

        this.updatePlayer(input, nowMs, events);
        this.updateLasers();
        this.spawnGorgon();
        this.updateGorgons(events);
        this.updatePellets();
        this.updateHumans(events);
        this.checkCollisions(events);
        this.getDifficultyMetrics();
        this.updateCamera();

        return { gameOver: this.gameOver, events, eventDetails: this.lastEventDetails.slice() };
    }

    updatePlayer(input = {}, nowMs = 0, events = null) {
        if (input.flip) {
            this.flipDirection(nowMs);
        }

        const thrustLeft = Boolean(input.left);
        const thrustRight = Boolean(input.right);
        this.player.isThrusting = thrustLeft || thrustRight;

        if (thrustLeft && !thrustRight) {
            this.player.dx -= PLAYER_ACCELERATION;
            this.player.direction = -1;
        } else if (thrustRight && !thrustLeft) {
            this.player.dx += PLAYER_ACCELERATION;
            this.player.direction = 1;
        } else {
            this.player.dx *= PLAYER_FRICTION;
        }

        this.player.dx = Math.max(-PLAYER_MAX_SPEED_X, Math.min(PLAYER_MAX_SPEED_X, this.player.dx));
        if (Math.abs(this.player.dx) < 0.01) this.player.dx = 0;

        this.player.x = wrapValue(this.player.x + this.player.dx, this.levelWidth);

        if (input.up) this.player.y -= PLAYER_VERTICAL_SPEED;
        if (input.down) this.player.y += PLAYER_VERTICAL_SPEED;

        const maxPlayerY = this.groundY - this.player.height;
        this.player.y = Math.max(0, Math.min(this.player.y, maxPlayerY));

        if (input.fire) {
            const laser = this.fireLaser();
            if (laser && events) {
                this._emitEvent(events, 'laser_fired', { x: laser.x, y: laser.y });
            }
        }
    }

    updateLasers() {
        for (let i = this.lasers.length - 1; i >= 0; i--) {
            const laser = this.lasers[i];
            laser.x = wrapValue(laser.x + LASER_SPEED * laser.direction, this.levelWidth);
            laser.distanceTraveled += LASER_SPEED;

            if (
                laser.distanceTraveled >= laser.maxRange ||
                laser.y > this.levelHeight ||
                laser.y < -laser.height
            ) {
                this.lasers.splice(i, 1);
            }
        }
    }

    spawnGorgon(force = false) {
        const diff = this.getDifficultyMetrics();
        if (this.gorgons.length >= diff.maxGorgons) return null;
        if (!force && this.rng() >= diff.spawnChance) return null;

        const newGorgon = {
            x: this.rng() * this.levelWidth,
            y: -GORGON_HEIGHT,
            width: GORGON_WIDTH,
            height: GORGON_HEIGHT,
            color: GORGON_COLOR,
            type: 'abductor',
            phase: this.rng() * Math.PI * 2,
            isTargetingHuman: false,
            targetHuman: null,
            isReturning: false
        };

        const availableHumans = this.humans.filter(h => !h.isCaptured && !h.isFalling);
        if (availableHumans.length > 0) {
            const targetedHumans = new Set(
                this.gorgons
                    .filter(g => g.isTargetingHuman && g.targetHuman && !g.isReturning)
                    .map(g => g.targetHuman)
            );
            const untargetedHumans = availableHumans.filter(h => !targetedHumans.has(h));
            // On Wave 2+, once all humans are already targeted, spawn an aggressive Mutant hunter
            if (!force && diff.wave >= 2 && untargetedHumans.length === 0 && this.rng() < 0.45) {
                newGorgon.type = 'mutant';
                newGorgon.color = MUTANT_COLOR;
                newGorgon.y = 18 + this.rng() * 80;
                this.gorgons.push(newGorgon);
                return newGorgon;
            }
            const candidates = untargetedHumans.length > 0 ? untargetedHumans : availableHumans;
            newGorgon.targetHuman = candidates[Math.floor(this.rng() * candidates.length)];
            newGorgon.isTargetingHuman = true;
        }
        this.gorgons.push(newGorgon);
        return newGorgon;
    }

    _spawnMutantAt(x, y) {
        const diff = this.getDifficultyMetrics();
        if (this.gorgons.length >= diff.maxGorgons + 2) return null;
        const mutant = {
            x: wrapValue(x, this.levelWidth),
            y: Math.max(16, Math.min(this.levelHeight - 80, y)),
            width: GORGON_WIDTH,
            height: GORGON_HEIGHT,
            color: MUTANT_COLOR,
            type: 'mutant',
            phase: this.rng() * Math.PI * 2,
            isTargetingHuman: false,
            targetHuman: null,
            isReturning: false
        };
        this.gorgons.push(mutant);
        return mutant;
    }

    updateGorgons(events = null) {
        const diff = this.getDifficultyMetrics();
        const speedY = diff.gorgonSpeedY;
        const fireChance = diff.fireChance;

        for (let i = this.gorgons.length - 1; i >= 0; i--) {
            const gorgon = this.gorgons[i];
            gorgon.x = wrapValue(gorgon.x, this.levelWidth);
            gorgon.phase = (gorgon.phase || 0) + 0.14;

            if (gorgon.type === 'mutant') {
                // Classic Defender Mutant: hunts player relentlessly with erratic vertical jitter
                const dxP = wrappedDelta(
                    gorgon.x + gorgon.width / 2,
                    this.player.x + this.player.width / 2,
                    this.levelWidth
                );
                const dyP = (this.player.y + this.player.height / 2) - (gorgon.y + gorgon.height / 2);
                const chaseSpeedX = Math.min(3.4, speedY * 1.45);
                gorgon.x = wrapValue(
                    gorgon.x + (Math.abs(dxP) > 10 ? Math.sign(dxP) * chaseSpeedX : Math.sin(gorgon.phase) * 1.8),
                    this.levelWidth
                );
                const jitterY = Math.sin(gorgon.phase * 2.1) * 1.6;
                gorgon.y += Math.sign(dyP) * Math.min(Math.abs(dyP) * 0.06, speedY * 1.2) + jitterY;
                gorgon.y = Math.max(14, Math.min(this.groundY - gorgon.height - 8, gorgon.y));

                if (this.rng() < fireChance * 1.55) {
                    const dist = Math.hypot(dxP, dyP) || 1;
                    const pSpeed = PELLET_SPEED * 1.25;
                    this.pellets.push({
                        x: wrapValue(gorgon.x + gorgon.width / 2 - PELLET_SIZE / 2, this.levelWidth),
                        y: gorgon.y + gorgon.height / 2,
                        size: PELLET_SIZE + 0.5,
                        color: '#FF77AA',
                        dx: (dxP / dist) * pSpeed,
                        dy: (dyP / dist) * pSpeed
                    });
                }
                continue;
            }

            if (gorgon.isReturning) {
                gorgon.y -= speedY * 1.5;
                if (gorgon.y < -gorgon.height) {
                    this.gorgons.splice(i, 1);
                    continue;
                }
            } else if (
                gorgon.isTargetingHuman &&
                gorgon.targetHuman &&
                !gorgon.targetHuman.isCaptured &&
                !gorgon.targetHuman.isFalling &&
                this.humans.includes(gorgon.targetHuman)
            ) {
                const target = gorgon.targetHuman;
                const dx = wrappedDelta(
                    gorgon.x + gorgon.width / 2,
                    target.x + target.width / 2,
                    this.levelWidth
                );

                if (Math.abs(dx) > 5) {
                    gorgon.x = wrapValue(
                        gorgon.x + Math.sign(dx) * (speedY * 0.85),
                        this.levelWidth
                    );
                }
                gorgon.y += speedY;

                if (
                    gorgon.y + gorgon.height >= target.y &&
                    Math.abs(dx) < (target.width + gorgon.width) / 2
                ) {
                    target.isCaptured = true;
                    target.capturedBy = gorgon;
                    gorgon.isReturning = true;
                    gorgon.isTargetingHuman = false;
                    if (events) {
                        this._emitEvent(events, 'human_captured', {
                            x: target.x + target.width / 2,
                            y: target.y
                        });
                    }
                }
            } else {
                gorgon.isTargetingHuman = false;
                gorgon.targetHuman = null;
                gorgon.y += speedY;
                if (gorgon.y > this.levelHeight) {
                    this.gorgons.splice(i, 1);
                    continue;
                }
            }

            if (!gorgon.isReturning && this.rng() < fireChance) {
                const dxToPlayer = wrappedDelta(
                    gorgon.x + gorgon.width / 2,
                    this.player.x + this.player.width / 2,
                    this.levelWidth
                );
                const horizontalDir = dxToPlayer === 0 ? 1 : Math.sign(dxToPlayer);
                this.pellets.push({
                    x: wrapValue(gorgon.x + gorgon.width / 2 - PELLET_SIZE / 2, this.levelWidth),
                    y: gorgon.y + gorgon.height,
                    size: PELLET_SIZE,
                    color: PELLET_COLOR,
                    dx: horizontalDir * (PELLET_SPEED / 1.5) * (this.rng() * 0.3 + 0.7),
                    dy: PELLET_SPEED
                });
            }
        }
    }

    updatePellets() {
        for (let i = this.pellets.length - 1; i >= 0; i--) {
            const pellet = this.pellets[i];
            pellet.x = wrapValue(pellet.x + pellet.dx, this.levelWidth);
            pellet.y += pellet.dy;
            if (pellet.y > this.levelHeight || pellet.y < -pellet.size) {
                this.pellets.splice(i, 1);
            }
        }
    }

    updateHumans(events = []) {
        for (let i = this.humans.length - 1; i >= 0; i--) {
            const human = this.humans[i];
            human.x = wrapValue(human.x, this.levelWidth);

            if (human.isCaptured && human.capturedBy) {
                human.x = wrapValue(
                    human.capturedBy.x + GORGON_WIDTH / 2 - human.width / 2,
                    this.levelWidth
                );
                human.y = human.capturedBy.y + GORGON_HEIGHT;
                if (human.y < -human.height) {
                    const lostX = human.x + human.width / 2;
                    this.humans.splice(i, 1);
                    this._emitEvent(events, 'human_lost', { x: lostX, y: 12 });
                    // Classic Defender/Gorgon twist: completed abduction spawns a Mutant hunter!
                    this._spawnMutantAt(lostX, 24);
                    this._replenishHumans();
                    this._penalizeLife(events, lostX, 24);
                }
            } else if (human.isFalling) {
                human.y += HUMAN_FALL_SPEED;
                if (human.y + human.height >= this.groundY) {
                    human.isFalling = false;
                    human.y = this.groundY - human.height;
                    const impactX = human.x + human.width / 2;
                    const impactY = this.groundY - human.height / 2;
                    this._emitEvent(events, 'human_impact', { x: impactX, y: impactY });
                    this._penalizeLife(events, impactX, impactY);
                }
            }
        }
    }

    checkCollisions(events = []) {
        // 1. Laser vs Gorgon
        for (let i = this.lasers.length - 1; i >= 0; i--) {
            const laser = this.lasers[i];
            for (let j = this.gorgons.length - 1; j >= 0; j--) {
                const gorgon = this.gorgons[j];
                if (checkWrappedCollision(laser, gorgon, this.levelWidth)) {
                    const gx = gorgon.x + gorgon.width / 2;
                    const gy = gorgon.y + gorgon.height / 2;
                    const pts = gorgon.type === 'mutant' ? SCORE_MUTANT_KILL : SCORE_GORGON_KILL;
                    this.score += pts;
                    this.gorgonsDestroyed++;
                    this._releaseCapturedHuman(gorgon);
                    this.gorgons.splice(j, 1);
                    this.lasers.splice(i, 1);
                    this._emitEvent(events, 'gorgon_destroyed', { x: gx, y: gy, points: pts });
                    break;
                }
            }
        }

        // 2. Player vs Gorgon
        if (this.invulnerableFrames <= 0 && this.gameRunning) {
            for (let i = this.gorgons.length - 1; i >= 0; i--) {
                const gorgon = this.gorgons[i];
                if (checkWrappedCollision(this.player, gorgon, this.levelWidth)) {
                    const gx = gorgon.x + gorgon.width / 2;
                    const gy = gorgon.y + gorgon.height / 2;
                    this._releaseCapturedHuman(gorgon);
                    this.gorgons.splice(i, 1);
                    this._emitEvent(events, 'gorgon_destroyed', { x: gx, y: gy, points: 0 });
                    this.loseLife(events);
                    break;
                }
            }
        }

        // 3. Player vs Pellet
        if (this.invulnerableFrames <= 0 && this.gameRunning) {
            for (let i = this.pellets.length - 1; i >= 0; i--) {
                const pellet = this.pellets[i];
                if (checkWrappedCollision(this.player, pellet, this.levelWidth)) {
                    this.pellets.splice(i, 1);
                    this.loseLife(events);
                    break;
                }
            }
        }

        // 4. Player catches falling Human
        for (let i = this.humans.length - 1; i >= 0; i--) {
            const human = this.humans[i];
            if (human.isFalling && checkWrappedCollision(this.player, human, this.levelWidth)) {
                const hx = human.x + human.width / 2;
                const hy = human.y + human.height / 2;
                human.isFalling = false;
                this.humans.splice(i, 1);
                this.score += SCORE_HUMAN_RESCUE;
                this.humansSaved++;
                this._emitEvent(events, 'human_saved', { x: hx, y: hy, points: SCORE_HUMAN_RESCUE });
                this._replenishHumans();
            }
        }

        // 5. Laser vs Ground Human (friendly fire)
        for (let i = this.lasers.length - 1; i >= 0; i--) {
            const laser = this.lasers[i];
            for (let j = this.humans.length - 1; j >= 0; j--) {
                const human = this.humans[j];
                if (
                    !human.isFalling &&
                    !human.isCaptured &&
                    checkWrappedCollision(laser, human, this.levelWidth)
                ) {
                    const hx = human.x + human.width / 2;
                    const hy = human.y + human.height / 2;
                    this.score = Math.max(0, this.score - PENALTY_FRIENDLY_FIRE);
                    this.humans.splice(j, 1);
                    this.lasers.splice(i, 1);
                    this._emitEvent(events, 'friendly_fire', { x: hx, y: hy, points: -PENALTY_FRIENDLY_FIRE });
                    this._replenishHumans();
                    break;
                }
            }
        }
    }

    _releaseCapturedHuman(gorgon) {
        if (
            gorgon.targetHuman &&
            gorgon.targetHuman.isCaptured &&
            gorgon.targetHuman.capturedBy === gorgon
        ) {
            gorgon.targetHuman.isCaptured = false;
            gorgon.targetHuman.isFalling = true;
            gorgon.targetHuman.capturedBy = null;
        }
    }

    _replenishHumans() {
        while (this.humans.length < INITIAL_HUMANS) {
            this.humans.push(this._createHuman());
        }
    }

    _penalizeLife(events = [], x = null, y = null) {
        if (!this.gameRunning) return;
        this.lives = Math.max(0, this.lives - 1);
        const px = x ?? (this.player.x + this.player.width / 2);
        const py = y ?? (this.player.y + this.player.height / 2);
        this._emitEvent(events, 'life_lost', { x: px, y: py, cause: 'human' });
        if (this.lives <= 0) {
            this.handleGameOver(events, px, py);
        }
    }

    loseLife(events = []) {
        if (!this.gameRunning) return;
        const px = this.player.x + this.player.width / 2;
        const py = this.player.y + this.player.height / 2;
        this.lives = Math.max(0, this.lives - 1);
        this._emitEvent(events, 'life_lost', { x: px, y: py, cause: 'ship' });
        if (this.lives <= 0) {
            this.handleGameOver(events, px, py);
        } else {
            this.player.x = wrapValue(this.cameraX + this.viewportWidth / 4, this.levelWidth);
            this.player.y = this.levelHeight - PLAYER_HEIGHT - GROUND_HEIGHT - 20;
            this.player.dx = 0;
            this.player.direction = 1;
            this.invulnerableFrames = INVULNERABILITY_FRAMES;
        }
    }

    handleGameOver(events = [], x = null, y = null) {
        if (!this.gameRunning && this.gameOver) return;
        this.gameRunning = false;
        this.gameOver = true;
        const px = x ?? (this.player.x + this.player.width / 2);
        const py = y ?? (this.player.y + this.player.height / 2);
        this._emitEvent(events, 'game_over', { x: px, y: py });
    }

    updateCamera() {
        const targetLeadFactor = this.player.direction === 1 ? 0.4 : 0.6;
        const targetCameraX = this.player.x - this.viewportWidth * targetLeadFactor;
        const delta = wrappedDelta(
            wrapValue(this.cameraX, this.levelWidth),
            wrapValue(targetCameraX, this.levelWidth),
            this.levelWidth
        );
        this.cameraX += delta * 0.08;
    }
}
