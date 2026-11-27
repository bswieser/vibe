/**
 * @file bcqft/bcqft-engine.js
 * @description Pure headless game state, physics, obstacle spawning, collision detection,
 * and death-ragdoll simulation for Thor's Patrol (B.C.'s Quest for Tires).
 * Zero DOM dependencies so it can be unit-tested directly in Node.js.
 */

export const GAME_WIDTH = 800;
export const GAME_HEIGHT = 450;
export const GROUND_Y = 60;

export const PLAYER_X = 70;
export const PLAYER_WIDTH = 60;
export const PLAYER_STAND_HEIGHT = 75;
export const PLAYER_DUCK_HEIGHT = 42;
export const COLLISION_PADDING = 6;

export const INITIAL_JUMP_VELOCITY = 18;
export const GRAVITY = 0.7;

export const DEFAULT_SPEED = 3.5;
export const MIN_SPEED = 1.5;
export const MAX_SPEED = 7.0;
export const SPEED_STEP = 0.25;

export const INITIAL_SPAWN_INTERVAL_MS = 2200;
export const MIN_SPAWN_INTERVAL_MS = 950;
export const SCORE_SPEED_MILESTONE = 7;

export const PLAYER_ANIM_INTERVAL_MS = 100;
export const PLAYER_BOUNCE_AMOUNT = 2;

export const DEATH_GRAVITY = 0.5;
export const WHEEL_BOUNCE_FACTOR = -0.5;
export const MAX_WHEEL_BOUNCES = 3;
export const WHEEL_SIZE = 24;
export const GAME_OVER_MODAL_DELAY_MS = 1400;

export const OBSTACLE_TYPES = ['rock', 'cactus', 'pit', 'branch'];

const FRAME_MS = 1000 / 60;

export function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}

export class BcqftEngine {
    /**
     * @param {{ rng?: () => number, highScore?: number, autoStart?: boolean }} [options]
     */
    constructor(options = {}) {
        this.rng = typeof options.rng === 'function' ? options.rng : Math.random;
        this.highScore = Number.isFinite(options.highScore) ? Math.max(0, Math.floor(options.highScore)) : 0;
        this._defaultAutoStart = options.autoStart !== false;
        this._nextId = 1;
        this.reset({ autoStart: this._defaultAutoStart });
    }

    reset(options = {}) {
        const autoStart = options.autoStart !== undefined ? Boolean(options.autoStart) : true;
        this.started = autoStart;
        this.paused = false;
        this.running = autoStart;
        this.gameOver = false;
        this.gameOverReason = '';
        this.gameOverElapsedMs = 0;
        this.showGameOverModal = false;

        this.score = 0;
        this.baseSpeed = DEFAULT_SPEED;
        this.speed = DEFAULT_SPEED;
        this.spawnIntervalMs = INITIAL_SPAWN_INTERVAL_MS;
        this.spawnTimerMs = 0;
        this.mountainsX = 0;

        this.player = {
            x: PLAYER_X,
            y: GROUND_Y,
            width: PLAYER_WIDTH,
            height: PLAYER_STAND_HEIGHT,
            vy: 0,
            isJumping: false,
            isDucking: false,
            animFrame: 0,
            animTimerMs: 0,
            bounceOffset: 0
        };

        this.obstacles = [];
        this.clouds = [];
        this._spawnInitialClouds();

        this.fallenThor = {
            active: false,
            x: PLAYER_X,
            y: GROUND_Y,
            angle: 0,
            vy: 0,
            rotSpeed: 0
        };

        this.bouncingWheel = {
            active: false,
            x: PLAYER_X + PLAYER_WIDTH / 2 - WHEEL_SIZE / 2,
            y: GROUND_Y,
            vx: 0,
            vy: 0,
            rotation: 0,
            bounces: 0,
            floorY: GROUND_Y
        };
    }

    _spawnInitialClouds() {
        this.clouds = [];
        for (let i = 0; i < 5; i++) {
            this.clouds.push(this._makeCloud(this.rng() * GAME_WIDTH));
        }
    }

    _makeCloud(startX = GAME_WIDTH + 20) {
        const variant = this.rng() < 0.5 ? 0 : 1;
        return {
            id: this._nextId++,
            x: startX,
            y: 20 + this.rng() * 80,
            width: variant === 0 ? 120 : 150,
            speed: 0.5 + this.rng() * 0.5,
            variant
        };
    }

    start() {
        if (this.started || this.gameOver) return false;
        this.started = true;
        this.paused = false;
        this.running = true;
        return true;
    }

    setPaused(paused) {
        if (!this.started || this.gameOver) return false;
        this.paused = Boolean(paused);
        if (this.paused) {
            this.player.isDucking = false;
            this.player.height = PLAYER_STAND_HEIGHT;
        }
        return this.paused;
    }

    togglePause() {
        return this.setPaused(!this.paused);
    }

    jump() {
        if (!this.running || this.paused || this.player.isJumping) return false;
        this.player.isDucking = false;
        this.player.height = PLAYER_STAND_HEIGHT;
        this.player.isJumping = true;
        this.player.vy = INITIAL_JUMP_VELOCITY;
        this.player.bounceOffset = 0;
        return true;
    }

    setDucking(active) {
        if (!active) {
            this.player.isDucking = false;
            this.player.height = PLAYER_STAND_HEIGHT;
            return true;
        }
        if (!this.running || this.paused || this.player.isJumping) return false;
        this.player.isDucking = true;
        this.player.height = PLAYER_DUCK_HEIGHT;
        this.player.bounceOffset = 0;
        return true;
    }

    adjustSpeed(delta) {
        if (!this.running || this.paused) return this.speed;
        this.baseSpeed = Number(clamp(this.baseSpeed + delta, MIN_SPEED, MAX_SPEED).toFixed(2));
        this.speed = this.baseSpeed;
        return this.speed;
    }

    /**
     * Spawn a new obstacle at the right edge of the viewport.
     * @param {'rock'|'cactus'|'pit'|'branch'} [forcedType]
     */
    spawnObstacle(forcedType) {
        let type = forcedType;
        if (!type) {
            const roll = this.rng();
            if (roll < 0.30) type = 'rock';
            else if (roll < 0.55) type = 'cactus';
            else if (roll < 0.75) type = 'pit';
            else type = 'branch';
        }

        let obs;
        if (type === 'rock') {
            obs = {
                id: this._nextId++,
                type: 'rock',
                x: GAME_WIDTH,
                y: GROUND_Y,
                width: 50,
                height: 50,
                scored: false
            };
        } else if (type === 'cactus') {
            obs = {
                id: this._nextId++,
                type: 'cactus',
                x: GAME_WIDTH,
                y: GROUND_Y,
                width: 40,
                height: 60,
                scored: false
            };
        } else if (type === 'pit') {
            const width = Math.round(60 + this.rng() * 40);
            obs = {
                id: this._nextId++,
                type: 'pit',
                x: GAME_WIDTH,
                y: 0,
                width,
                height: GROUND_Y,
                scored: false
            };
        } else {
            // Overhead branch (restored from bcqft.htm): hits standing Thor (top ~135), clears ducking Thor (top ~102)
            const width = Math.round(64 + this.rng() * 28);
            obs = {
                id: this._nextId++,
                type: 'branch',
                x: GAME_WIDTH,
                y: GROUND_Y + 48,
                width,
                height: 26,
                scored: false
            };
        }

        this.obstacles.push(obs);
        return obs;
    }

    getPlayerHitbox() {
        return {
            left: this.player.x + COLLISION_PADDING,
            right: this.player.x + this.player.width - COLLISION_PADDING,
            bottom: this.player.y,
            top: this.player.y + this.player.height - COLLISION_PADDING
        };
    }

    checkCollisions() {
        if (!this.running) return { collided: false, reason: '', obstacle: null };

        const box = this.getPlayerHitbox();
        const playerCenterX = this.player.x + this.player.width / 2;

        for (const obs of this.obstacles) {
            if (obs.type === 'rock' || obs.type === 'cactus' || obs.type === 'branch') {
                const obsLeft = obs.x + 3;
                const obsRight = obs.x + obs.width - 3;
                const obsBottom = obs.y;
                const obsTop = obs.y + obs.height - 2;

                if (
                    box.left < obsRight &&
                    box.right > obsLeft &&
                    box.bottom < obsTop &&
                    box.top > obsBottom
                ) {
                    const label = obs.type === 'branch' ? 'a low branch' : `a ${obs.type}`;
                    return { collided: true, reason: `Hit ${label}!`, obstacle: obs };
                }
            } else if (obs.type === 'pit') {
                if (!this.player.isJumping && this.player.y <= GROUND_Y) {
                    if (playerCenterX > obs.x + 6 && playerCenterX < obs.x + obs.width - 6) {
                        return { collided: true, reason: 'Fell into a pit!', obstacle: obs };
                    }
                }
            }
        }

        return { collided: false, reason: '', obstacle: null };
    }

    triggerGameOver(reason = 'Crashed!') {
        if (!this.running) return;
        this.running = false;
        this.gameOver = true;
        this.gameOverReason = reason;
        this.gameOverElapsedMs = 0;
        this.showGameOverModal = false;
        this.player.isJumping = false;
        this.player.isDucking = false;

        if (this.score > this.highScore) {
            this.highScore = this.score;
        }

        const isPit = reason.toLowerCase().includes('pit');

        this.fallenThor = {
            active: true,
            x: this.player.x,
            y: this.player.y,
            angle: (this.rng() - 0.5) * 45,
            vy: isPit ? -2 : 7,
            rotSpeed: (this.rng() - 0.5) * 18
        };

        this.bouncingWheel = {
            active: true,
            x: this.player.x + this.player.width / 2 - WHEEL_SIZE / 2,
            y: this.player.y,
            vx: 3 + this.rng() * 2,
            vy: 10,
            rotation: 0,
            bounces: 0,
            floorY: isPit ? 0 : GROUND_Y
        };
    }

    /**
     * Advance simulation by dtMs milliseconds (frame-rate independent).
     * @param {number} dtMs
     * @returns {{ scored: number, milestoneReached: boolean, wheelBounced: boolean, gameOverTriggered: boolean, reason: string }}
     */
    step(dtMs) {
        const safeDt = clamp(Number.isFinite(dtMs) ? dtMs : FRAME_MS, 0, 50);
        const scale = safeDt / FRAME_MS;
        let scored = 0;
        let milestoneReached = false;
        let wheelBounced = false;
        let gameOverTriggered = false;

        if (this.paused) {
            return {
                scored: 0,
                milestoneReached: false,
                wheelBounced: false,
                gameOverTriggered: false,
                reason: this.gameOverReason
            };
        }

        if (!this.started && !this.gameOver) {
            // Ready overlay idle: gently drift clouds only, Thor stays safely poised
            for (const c of this.clouds) {
                c.x -= c.speed * 0.45 * scale;
                if (c.x < -c.width) {
                    c.x = GAME_WIDTH + this.rng() * 180;
                    c.y = 20 + this.rng() * 80;
                }
            }
            return {
                scored: 0,
                milestoneReached: false,
                wheelBounced: false,
                gameOverTriggered: false,
                reason: this.gameOverReason
            };
        }

        if (this.running) {
            // Player jump physics
            if (this.player.isJumping) {
                this.player.y += this.player.vy * scale;
                this.player.vy -= GRAVITY * scale;
                if (this.player.y <= GROUND_Y) {
                    this.player.y = GROUND_Y;
                    this.player.isJumping = false;
                    this.player.vy = 0;
                }
            }

            // Player animation
            this.player.animTimerMs += safeDt;
            const effectiveInterval = clamp(PLAYER_ANIM_INTERVAL_MS * (DEFAULT_SPEED / this.speed), 55, 160);
            if (this.player.animTimerMs >= effectiveInterval) {
                this.player.animTimerMs -= effectiveInterval;
                this.player.animFrame = (this.player.animFrame + 1) % 4;
            }

            if (!this.player.isJumping && !this.player.isDucking) {
                this.player.bounceOffset = (this.player.animFrame % 2 === 0)
                    ? PLAYER_BOUNCE_AMOUNT / 2
                    : -PLAYER_BOUNCE_AMOUNT;
            } else {
                this.player.bounceOffset = 0;
            }

            // Clouds
            if (this.clouds.length < 7 && this.rng() < 0.008 * scale) {
                this.clouds.push(this._makeCloud(GAME_WIDTH + 20));
            }
            for (const c of this.clouds) {
                c.x -= c.speed * scale;
                if (c.x < -c.width) {
                    c.x = GAME_WIDTH + this.rng() * 180;
                    c.y = 20 + this.rng() * 80;
                }
            }

            // Parallax mountains
            this.mountainsX -= this.speed * 0.2 * scale;
            if (this.mountainsX <= -GAME_WIDTH) {
                this.mountainsX += GAME_WIDTH;
            }

            // Obstacle spawning with minimum gap protection
            this.spawnTimerMs += safeDt;
            if (this.spawnTimerMs >= this.spawnIntervalMs) {
                const rightmost = this.obstacles.reduce((max, o) => Math.max(max, o.x + o.width), -Infinity);
                const minGap = 190 + this.speed * 18;
                if (GAME_WIDTH - rightmost >= minGap) {
                    this.spawnObstacle();
                    this.spawnTimerMs = 0;
                }
            }

            // Move obstacles & score cleared ones
            const playerMidX = this.player.x + this.player.width / 2;
            for (let i = this.obstacles.length - 1; i >= 0; i--) {
                const obs = this.obstacles[i];
                obs.x -= this.speed * scale;

                if (!obs.scored && (obs.x + obs.width) < playerMidX) {
                    obs.scored = true;
                    this.score += 1;
                    scored += 1;
                    if (this.score > this.highScore) {
                        this.highScore = this.score;
                    }
                    if (this.score % SCORE_SPEED_MILESTONE === 0) {
                        milestoneReached = true;
                        this.baseSpeed = Number(Math.min(MAX_SPEED, this.baseSpeed + 0.1).toFixed(2));
                        this.speed = this.baseSpeed;
                        this.spawnIntervalMs = Math.max(
                            MIN_SPAWN_INTERVAL_MS,
                            Math.round(this.spawnIntervalMs * 0.96)
                        );
                    }
                }

                if (obs.x < -obs.width - 30) {
                    this.obstacles.splice(i, 1);
                }
            }

            // Collision check
            const col = this.checkCollisions();
            if (col.collided) {
                this.triggerGameOver(col.reason);
                gameOverTriggered = true;
            }
        } else if (this.gameOver) {
            this.gameOverElapsedMs += safeDt;
            wheelBounced = this._updateDeathAnimation(scale);
            if (
                this.gameOverElapsedMs >= GAME_OVER_MODAL_DELAY_MS ||
                (!this.fallenThor.active && !this.bouncingWheel.active)
            ) {
                this.showGameOverModal = true;
            }
        }

        return {
            scored,
            milestoneReached,
            wheelBounced,
            gameOverTriggered,
            reason: this.gameOverReason
        };
    }

    _updateDeathAnimation(scale) {
        let wheelBounced = false;
        if (this.fallenThor.active) {
            this.fallenThor.vy -= DEATH_GRAVITY * scale;
            this.fallenThor.y += this.fallenThor.vy * scale;
            this.fallenThor.angle += this.fallenThor.rotSpeed * scale;
            if (this.fallenThor.y < -60 && this.fallenThor.vy < 0) {
                this.fallenThor.active = false;
            }
        }

        if (this.bouncingWheel.active) {
            this.bouncingWheel.vy -= DEATH_GRAVITY * scale;
            this.bouncingWheel.y += this.bouncingWheel.vy * scale;
            this.bouncingWheel.x += this.bouncingWheel.vx * scale;
            this.bouncingWheel.rotation += 20 * scale;

            if (this.bouncingWheel.y <= this.bouncingWheel.floorY && this.bouncingWheel.vy < 0) {
                this.bouncingWheel.y = this.bouncingWheel.floorY;
                const impactSpeed = Math.abs(this.bouncingWheel.vy);
                this.bouncingWheel.vy *= WHEEL_BOUNCE_FACTOR;
                this.bouncingWheel.bounces += 1;
                if (impactSpeed >= 1.5 && this.bouncingWheel.bounces <= MAX_WHEEL_BOUNCES) {
                    wheelBounced = true;
                }
                if (this.bouncingWheel.bounces >= MAX_WHEEL_BOUNCES || Math.abs(this.bouncingWheel.vy) < 1.5) {
                    this.bouncingWheel.vy = 0;
                    this.bouncingWheel.vx *= Math.pow(0.95, scale);
                    if (Math.abs(this.bouncingWheel.vx) < 0.1) {
                        this.bouncingWheel.vx = 0;
                    }
                }
            }

            if (
                this.bouncingWheel.x > GAME_WIDTH + 50 ||
                this.bouncingWheel.x < -50 ||
                (this.bouncingWheel.y <= this.bouncingWheel.floorY &&
                    this.bouncingWheel.vy === 0 &&
                    this.bouncingWheel.vx === 0)
            ) {
                this.bouncingWheel.active = false;
            }
        }
        return wheelBounced;
    }

    getSnapshot() {
        return {
            started: this.started,
            paused: this.paused,
            running: this.running,
            gameOver: this.gameOver,
            gameOverReason: this.gameOverReason,
            showGameOverModal: this.showGameOverModal,
            score: this.score,
            highScore: this.highScore,
            speed: this.speed,
            spawnIntervalMs: this.spawnIntervalMs,
            mountainsX: this.mountainsX,
            player: { ...this.player },
            obstacles: this.obstacles.map(o => ({ ...o })),
            clouds: this.clouds.map(c => ({ ...c })),
            fallenThor: { ...this.fallenThor },
            bouncingWheel: { ...this.bouncingWheel }
        };
    }
}
