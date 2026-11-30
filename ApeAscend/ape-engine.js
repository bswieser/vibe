/**
 * @file ape-engine.js
 * @description Pure headless ES module engine for Ape Ascend — a retro arcade
 * climb-and-rescue platformer with rolling barrels, ladders, lives, scoring,
 * progressive stages, pause support, and deterministic RNG injection.
 */

export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 600;
export const GRAVITY = 0.6;
export const JUMP_FORCE = -10;
export const PLAYER_SPEED = 4;
export const CLIMB_SPEED = 3.2;
export const BASE_BARREL_SPEED = 3;
export const BASE_BARREL_INTERVAL = 90;
export const MIN_BARREL_INTERVAL = 36;
export const INITIAL_LIVES = 3;
export const INVULN_FRAMES = 90;
export const JUMP_OVER_SCORE = 100;
export const STAGE_CLEAR_BONUS = 500;

export const DEFAULT_PLATFORMS = Object.freeze([
    Object.freeze({ x: 0, y: 550, w: 800, h: 50 }),   // Ground
    Object.freeze({ x: 0, y: 430, w: 700, h: 20 }),   // L1 (gap on right)
    Object.freeze({ x: 100, y: 310, w: 700, h: 20 }), // L2 (gap on left)
    Object.freeze({ x: 0, y: 190, w: 700, h: 20 }),   // L3 (gap on right)
    Object.freeze({ x: 250, y: 70, w: 550, h: 20 })   // Top
]);

export const DEFAULT_LADDERS = Object.freeze([
    Object.freeze({ x: 600, y: 430, w: 40, h: 120 }),
    Object.freeze({ x: 200, y: 310, w: 40, h: 120 }),
    Object.freeze({ x: 600, y: 190, w: 40, h: 120 }),
    Object.freeze({ x: 300, y: 70, w: 40, h: 120 })
]);

export const APE_RECT = Object.freeze({ x: 40, y: 130, w: 60, h: 60 });
export const PRINCESS_RECT = Object.freeze({ x: 450, y: 26, w: 34, h: 44 });

/**
 * Mulberry32 deterministic PRNG for reproducible tests and replays.
 * @param {number} seed
 * @returns {() => number}
 */
export function createSeededRng(seed = 1337) {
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
 * Axis-aligned bounding box intersection.
 */
export function intersect(r1, r2) {
    return !(
        r2.x > r1.x + r1.w ||
        r2.x + r2.w < r1.x ||
        r2.y > r1.y + r1.h ||
        r2.y + r2.h < r1.y
    );
}

/**
 * Compute stage-scaled barrel cadence, speed, and ladder drop probability.
 * @param {number} stage
 */
export function getStageConfig(stage = 1) {
    const s = Math.max(1, Math.floor(stage));
    return {
        stage: s,
        barrelInterval: Math.max(MIN_BARREL_INTERVAL, BASE_BARREL_INTERVAL - (s - 1) * 10),
        barrelSpeed: Math.min(5.2, BASE_BARREL_SPEED + (s - 1) * 0.28),
        ladderDropChance: Math.min(0.62, 0.4 + (s - 1) * 0.04)
    };
}

export class ApeAscendEngine {
    /**
     * @param {object} [options]
     * @param {() => number} [options.rng]
     * @param {number} [options.width]
     * @param {number} [options.height]
     * @param {number} [options.highScore]
     * @param {(score: number) => void} [options.onHighScoreChange]
     */
    constructor(options = {}) {
        this.width = options.width ?? CANVAS_WIDTH;
        this.height = options.height ?? CANVAS_HEIGHT;
        this.rng = typeof options.rng === 'function' ? options.rng : Math.random;
        this.onHighScoreChange = typeof options.onHighScoreChange === 'function'
            ? options.onHighScoreChange
            : null;

        this.platforms = DEFAULT_PLATFORMS.map(p => ({ ...p }));
        this.ladders = DEFAULT_LADDERS.map(l => ({ ...l }));
        this.ape = { ...APE_RECT, throwTimer: 0 };
        this.princess = { ...PRINCESS_RECT };

        this.highScore = Math.max(0, Number(options.highScore) || 0);
        this.soundEvents = [];
        this.particles = [];
        this.popups = [];

        this.restart();
    }

    /**
     * Reset the entire run back to Stage 1, 0 score, 3 lives.
     */
    restart() {
        this.status = 'PLAYING'; // PLAYING | PAUSED | STAGE_CLEAR | GAME_OVER
        this.score = 0;
        this.stage = 1;
        this.lives = INITIAL_LIVES;
        this.frames = 0;
        this.stageFrames = 0;
        this.barrels = [];
        this.particles = [];
        this.popups = [];
        this.soundEvents = [];
        this.ape.throwTimer = 0;
        this._spawnPlayer(0);
    }

    /**
     * Advance to the next stage after rescuing the Princess.
     */
    nextStage() {
        this.stage += 1;
        this.status = 'PLAYING';
        this.stageFrames = 0;
        this.barrels = [];
        this.ape.throwTimer = 0;
        this._spawnPlayer(30);
    }

    /**
     * Toggle pause while actively playing.
     * @returns {string} updated status
     */
    togglePause() {
        if (this.status === 'PLAYING') {
            this.status = 'PAUSED';
        } else if (this.status === 'PAUSED') {
            this.status = 'PLAYING';
        }
        return this.status;
    }

    /**
     * Drain queued sound effect events (`jump`, `score`, `win`, `hit`).
     * @returns {string[]}
     */
    drainSoundEvents() {
        if (this.soundEvents.length === 0) return [];
        const events = this.soundEvents.slice();
        this.soundEvents.length = 0;
        return events;
    }

    _emitSound(name) {
        this.soundEvents.push(name);
    }

    _addScore(points, x, y) {
        this.score += points;
        if (this.score > this.highScore) {
            this.highScore = this.score;
            if (this.onHighScoreChange) {
                this.onHighScoreChange(this.highScore);
            }
        }
        if (typeof x === 'number' && typeof y === 'number') {
            this.popups.push({
                x,
                y,
                text: `+${points}`,
                life: 48,
                maxLife: 48
            });
        }
    }

    _spawnParticles(x, y, color, count = 14) {
        for (let i = 0; i < count; i++) {
            const angle = this.rng() * Math.PI * 2;
            const speed = 1.2 + this.rng() * 3.8;
            this.particles.push({
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 1.2,
                color,
                life: 24 + Math.floor(this.rng() * 18),
                size: 2 + this.rng() * 3
            });
        }
    }

    _spawnPlayer(invulnFrames = 0) {
        this.player = {
            x: 50,
            y: 550 - 32,
            w: 24,
            h: 32,
            vx: 0,
            vy: 0,
            onGround: true,
            isClimbing: false,
            facing: 1, // 1 = facing right, -1 = facing left
            invulnFrames,
            walkCycle: 0
        };
    }

    /**
     * Spawn a barrel from the ape's platform.
     */
    spawnBarrel() {
        const cfg = getStageConfig(this.stage);
        this.ape.throwTimer = 18;
        this.barrels.push({
            x: this.ape.x + this.ape.w,
            y: this.ape.y + this.ape.h - 24,
            w: 24,
            h: 24,
            vx: cfg.barrelSpeed,
            vy: 0,
            onGround: false,
            ladderDelay: 0,
            storedVx: 0,
            jumpedOver: false,
            rotation: 0
        });
    }

    _handleHit() {
        if (this.status !== 'PLAYING') return;
        this._emitSound('hit');
        this._spawnParticles(
            this.player.x + this.player.w / 2,
            this.player.y + this.player.h / 2,
            '#ff3366',
            18
        );

        this.lives -= 1;
        if (this.lives <= 0) {
            this.lives = 0;
            this.status = 'GAME_OVER';
            return;
        }

        // Respawn at start with brief invulnerability and clear barrels right on top of spawn
        this._spawnPlayer(INVULN_FRAMES);
        this.barrels = this.barrels.filter(b => {
            const dx = b.x - this.player.x;
            const dy = b.y - this.player.y;
            return Math.hypot(dx, dy) > 160;
        });
    }

    _handleStageClear() {
        this._addScore(STAGE_CLEAR_BONUS, this.princess.x + this.princess.w / 2, this.princess.y);
        this._emitSound('win');
        this._spawnParticles(
            this.princess.x + this.princess.w / 2,
            this.princess.y + this.princess.h / 2,
            '#ffd700',
            26
        );
        this.status = 'STAGE_CLEAR';
    }

    /**
     * Advance the simulation by one fixed frame (60Hz).
     * @param {object} [input]
     * @param {boolean} [input.left]
     * @param {boolean} [input.right]
     * @param {boolean} [input.up]
     * @param {boolean} [input.down]
     * @param {boolean} [input.jump]
     */
    step(input = {}) {
        // Always update visual particles/popups when not paused
        if (this.status !== 'PAUSED') {
            this._updateEffects();
        }

        if (this.status !== 'PLAYING') {
            return;
        }

        this.frames += 1;
        this.stageFrames += 1;
        if (this.ape.throwTimer > 0) this.ape.throwTimer -= 1;
        if (this.player.invulnFrames > 0) this.player.invulnFrames -= 1;

        const p = this.player;
        const oldY = p.y;
        const cfg = getStageConfig(this.stage);

        // --- PLAYER JUMP ---
        if (input.jump && p.onGround && !p.isClimbing) {
            p.vy = JUMP_FORCE;
            p.onGround = false;
            this._emitSound('jump');
        }

        // --- HORIZONTAL MOVEMENT ---
        p.vx = 0;
        if (input.left) {
            p.vx = -PLAYER_SPEED;
            p.facing = -1;
        }
        if (input.right) {
            p.vx = PLAYER_SPEED;
            p.facing = 1;
        }
        p.x += p.vx;
        if (p.vx !== 0 && p.onGround) {
            p.walkCycle += 0.25;
        }

        // --- LADDER LOGIC ---
        let activeLadder = null;
        for (const l of this.ladders) {
            // Allow grabbing a ladder slightly above its top edge when pressing down
            const grabRect = { x: l.x + 4, y: l.y - 4, w: l.w - 8, h: l.h + 4 };
            if (intersect(p, grabRect)) {
                activeLadder = l;
                break;
            }
        }

        if (activeLadder && (input.up || input.down)) {
            const pBottom = p.y + p.h;
            const atLadderBottom = pBottom >= activeLadder.y + activeLadder.h - 2;
            const atLadderTop = pBottom <= activeLadder.y + 4;
            if ((input.up && !atLadderTop) || (input.down && !atLadderBottom)) {
                p.isClimbing = true;
            }
        }
        if (!activeLadder) {
            p.isClimbing = false;
        }

        if (p.isClimbing) {
            p.vy = 0;
            p.onGround = false;
            if (input.up) {
                p.y -= CLIMB_SPEED;
                p.walkCycle += 0.2;
            }
            if (input.down) {
                p.y += CLIMB_SPEED;
                p.walkCycle += 0.2;
            }

            // Clamp smoothly to top/bottom of ladder
            if (activeLadder) {
                if (p.y + p.h <= activeLadder.y) {
                    p.y = activeLadder.y - p.h;
                    p.isClimbing = false;
                    p.onGround = true;
                } else if (p.y + p.h >= activeLadder.y + activeLadder.h) {
                    p.y = activeLadder.y + activeLadder.h - p.h;
                    p.isClimbing = false;
                    p.onGround = true;
                }
            }
        } else {
            p.vy += GRAVITY;
            p.y += p.vy;
            p.onGround = false;
        }

        // --- PLATFORM COLLISIONS (only from above, skipped while actively climbing down) ---
        if (!p.isClimbing) {
            for (const plat of this.platforms) {
                if (intersect(p, plat)) {
                    if (p.vy >= 0 && (oldY + p.h) <= plat.y + 10) {
                        p.y = plat.y - p.h;
                        p.vy = 0;
                        p.onGround = true;
                    }
                }
            }
        }

        // --- SCREEN BOUNDS & VOID ---
        if (p.x < 0) p.x = 0;
        if (p.x + p.w > this.width) p.x = this.width - p.w;
        if (p.y > this.height) {
            this._handleHit();
            return;
        }

        // --- BARREL SPAWNING ---
        if (this.stageFrames % cfg.barrelInterval === 0) {
            this.spawnBarrel();
        }

        // --- BARREL PHYSICS & COLLISIONS ---
        for (let i = this.barrels.length - 1; i >= 0; i--) {
            const b = this.barrels[i];
            const bOldY = b.y;

            b.vy += GRAVITY;
            b.x += b.vx;
            b.y += b.vy;
            b.rotation += b.vx * 0.08;
            b.onGround = false;

            for (const plat of this.platforms) {
                if (intersect(b, plat)) {
                    if (b.vy >= 0 && (bOldY + b.h) <= plat.y + 10) {
                        b.y = plat.y - b.h;
                        b.vy = 0;
                        b.onGround = true;

                        if (b.storedVx !== 0) {
                            b.vx = b.storedVx;
                            b.storedVx = 0;
                        }
                    }
                }
            }

            // Random chance to roll down ladders
            if (b.onGround) {
                for (const l of this.ladders) {
                    if (Math.abs((b.y + b.h) - l.y) < 5) {
                        const bCenter = b.x + b.w / 2;
                        const lCenter = l.x + l.w / 2;
                        if (Math.abs(bCenter - lCenter) <= Math.abs(b.vx)) {
                            if (b.ladderDelay <= 0) {
                                if (this.rng() < cfg.ladderDropChance) {
                                    b.y += 15;
                                    b.storedVx = -b.vx;
                                    b.vx = 0;
                                    b.onGround = false;
                                }
                                b.ladderDelay = 30;
                            }
                        }
                    }
                }
            }
            if (b.ladderDelay > 0) b.ladderDelay -= 1;

            // Bounce off side walls so barrels zig-zag down
            if (b.x + b.w > this.width) {
                b.x = this.width - b.w;
                b.vx = -Math.abs(b.vx);
            } else if (b.x < 0) {
                if (b.y > 500) {
                    this.barrels.splice(i, 1);
                    continue;
                } else {
                    b.x = 0;
                    b.vx = Math.abs(b.vx);
                }
            }

            // Cleanup offscreen barrels
            if (b.y > this.height) {
                this.barrels.splice(i, 1);
                continue;
            }

            // --- JUMP-OVER BONUS (+100) ---
            if (!b.jumpedOver && !p.onGround && !p.isClimbing) {
                const pCenterX = p.x + p.w / 2;
                const bCenterX = b.x + b.w / 2;
                const verticalGap = b.y - (p.y + p.h);
                if (
                    Math.abs(pCenterX - bCenterX) < (p.w + b.w) * 0.55 &&
                    verticalGap >= -4 &&
                    verticalGap <= 72
                ) {
                    b.jumpedOver = true;
                    this._addScore(JUMP_OVER_SCORE, pCenterX, p.y - 6);
                    this._emitSound('score');
                }
            }

            // --- PLAYER HIT CHECK ---
            if (p.invulnFrames <= 0) {
                const bHitbox = { x: b.x + 4, y: b.y + 4, w: b.w - 8, h: b.h - 8 };
                const pHitbox = { x: p.x + 4, y: p.y + 4, w: p.w - 8, h: p.h - 8 };
                if (intersect(bHitbox, pHitbox)) {
                    this._handleHit();
                    return;
                }
            }
        }

        // --- WIN CONDITION (REACH PRINCESS) ---
        if (intersect(p, this.princess)) {
            this._handleStageClear();
        }
    }

    _updateEffects() {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const pt = this.particles[i];
            pt.x += pt.vx;
            pt.y += pt.vy;
            pt.vy += 0.12;
            pt.life -= 1;
            if (pt.life <= 0) this.particles.splice(i, 1);
        }
        for (let i = this.popups.length - 1; i >= 0; i--) {
            const pop = this.popups[i];
            pop.y -= 0.7;
            pop.life -= 1;
            if (pop.life <= 0) this.popups.splice(i, 1);
        }
    }

    /**
     * Return a serializable snapshot of the game state for rendering and testing.
     */
    getState() {
        const cfg = getStageConfig(this.stage);
        return {
            width: this.width,
            height: this.height,
            status: this.status,
            score: this.score,
            highScore: this.highScore,
            stage: this.stage,
            lives: this.lives,
            frames: this.frames,
            barrelInterval: cfg.barrelInterval,
            barrelSpeed: cfg.barrelSpeed,
            platforms: this.platforms,
            ladders: this.ladders,
            ape: { ...this.ape },
            princess: { ...this.princess },
            player: { ...this.player },
            barrels: this.barrels.map(b => ({ ...b })),
            particles: this.particles.map(pt => ({ ...pt })),
            popups: this.popups.map(pop => ({ ...pop }))
        };
    }
}
