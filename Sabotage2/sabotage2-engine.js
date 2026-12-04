/**
 * @file sabotage2-engine.js
 * @description Pure headless ES module engine for Sabotage 2 — Apple II 8-Bit Edition.
 * Preserves the authentic 280x192 Apple II HGR coordinate system and 6502 disassembly
 * 7-bit sprite byte masks, plus Wave 2+ jet bombers, bombs, march/sabotage overrun,
 * progressive waves, pause, injectable RNG, and sound event queue.
 */

export const HGR_WIDTH = 280;
export const HGR_HEIGHT = 192;
export const GROUND_Y = 190;
export const COLS = 40;
export const COL_WIDTH = 7;

export const TURRET_X = 140;
export const TURRET_Y = 178;
export const TURRET_PIVOT_Y = 184;
export const TURRET_COL_MIN = 17;
export const TURRET_COL_MAX = 22;
export const MIN_TURRET_ANGLE = -Math.PI + 0.15;
export const MAX_TURRET_ANGLE = -0.15;

export const SCORES = Object.freeze({
    SHOT_COST: 1,
    HELICOPTER: 10,
    PARATROOPER: 5,
    CHUTE: 2,
    BOMBER: 25,
    BOMB: 5
});

export const OVERRUN_SIDE_LIMIT = 4;
export const MAX_ACTIVE_BULLETS = 8;

/**
 * Authentic 7-bit Apple II HGR sprite byte masks.
 * Each byte encodes 7 horizontal pixels (bit 0 = leftmost, bit 6 = rightmost).
 */
export const SPRITES = Object.freeze({
    // Paratrooper: Precise 10-row mask. Rows 0-3: Chute, Rows 4-9: Man
    PARA_BODY: Object.freeze([0x1c, 0x3e, 0x7f, 0x41, 0x2a, 0x3e, 0x5d, 0x1c, 0x14, 0x22]),

    // Helicopter Right: 4 bytes x 10 rows (Apple II 6502 $642a hull + symmetric rotor centered on mast x=12)
    HELI_R: Object.freeze([
        Object.freeze([0x60, 0x7F, 0x3F, 0x00]), // Wide symmetric rotor (x=5..19: 7px left + mast x=12 + 7px right)
        Object.freeze([0x00, 0x20, 0x00, 0x00]), // Rotor mast (x=12)
        Object.freeze([0x04, 0x70, 0x00, 0x00]),
        Object.freeze([0x06, 0x7C, 0x1F, 0x00]), // Cabin top
        Object.freeze([0x0C, 0x78, 0x30, 0x00]), // Cabin mid
        Object.freeze([0x78, 0x7F, 0x7F, 0x00]), // Cabin bottom + Tail start
        Object.freeze([0x78, 0x7F, 0x3F, 0x00]), // Tail boom
        Object.freeze([0x00, 0x7F, 0x0F, 0x00]), // Tail boom end
        Object.freeze([0x00, 0x10, 0x42, 0x00]), // Tail rotor
        Object.freeze([0x00, 0x7C, 0x3F, 0x00])  // Landing gear/Skid
    ]),

    // Helicopter Left: 4 bytes x 10 rows (Apple II 6502 $6542 hull + symmetric rotor centered on mast x=8)
    HELI_L: Object.freeze([
        Object.freeze([0x7E, 0x7F, 0x03, 0x00]), // Wide symmetric rotor (x=1..15: 7px left + mast x=8 + 7px right)
        Object.freeze([0x00, 0x02, 0x00, 0x00]), // Rotor mast (x=8)
        Object.freeze([0x00, 0x07, 0x10, 0x00]),
        Object.freeze([0x7C, 0x1F, 0x30, 0x00]),
        Object.freeze([0x06, 0x0F, 0x18, 0x00]),
        Object.freeze([0x7F, 0x7F, 0x0F, 0x00]),
        Object.freeze([0x7E, 0x7F, 0x0F, 0x00]),
        Object.freeze([0x78, 0x7F, 0x00, 0x00]),
        Object.freeze([0x21, 0x04, 0x00, 0x00]),
        Object.freeze([0x7E, 0x1F, 0x00, 0x00])
    ]),

    // Alternate narrow rotor pulse symmetrically centered on mast (2px left + mast + 2px right)
    HELI_R_ROTOR_ALT: Object.freeze([0x00, 0x78, 0x01, 0x00]),
    HELI_L_ROTOR_ALT: Object.freeze([0x40, 0x0F, 0x00, 0x00]),

    // Jet Bomber Right: 4 bytes x 8 rows (Wave 2+ Apple II 8-bit HGR jet silhouette)
    BOMBER_R: Object.freeze([
        Object.freeze([0x03, 0x00, 0x00, 0x00]), // Vertical tail tip
        Object.freeze([0x07, 0x00, 0x00, 0x00]), // Tail fin
        Object.freeze([0x0F, 0x70, 0x03, 0x00]), // Fin + cockpit canopy
        Object.freeze([0x7F, 0x7F, 0x3F, 0x00]), // Upper fuselage
        Object.freeze([0x7F, 0x7F, 0x7F, 0x0F]), // Main fuselage + nose
        Object.freeze([0x3E, 0x7F, 0x7F, 0x03]), // Lower fuselage + delta wing
        Object.freeze([0x00, 0x7E, 0x1F, 0x00]), // Bomb bay / wing root
        Object.freeze([0x00, 0x38, 0x03, 0x00])  // Ordnance pylons
    ]),

    // Jet Bomber Left: Exact 28-bit horizontal mirror of BOMBER_R
    BOMBER_L: Object.freeze([
        Object.freeze([0x00, 0x00, 0x00, 0x60]),
        Object.freeze([0x00, 0x00, 0x00, 0x70]),
        Object.freeze([0x00, 0x60, 0x07, 0x78]),
        Object.freeze([0x00, 0x7E, 0x7F, 0x7F]),
        Object.freeze([0x78, 0x7F, 0x7F, 0x7F]),
        Object.freeze([0x60, 0x7F, 0x7F, 0x3F]),
        Object.freeze([0x00, 0x7C, 0x3F, 0x00]),
        Object.freeze([0x00, 0x60, 0x0E, 0x00])
    ]),

    // Aerial Bomb: 1 byte x 6 rows (7-bit HGR mask)
    BOMB: Object.freeze([0x2A, 0x1C, 0x3E, 0x3E, 0x1C, 0x08])
});

function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}

export class Sabotage2Engine {
    constructor({ rng = Math.random } = {}) {
        this.rng = rng;
        this.events = [];
        this.resetToTitle();
    }

    resetToTitle() {
        this._initBaseState();
        this.mode = 'TITLE';
    }

    startGame() {
        this._initBaseState();
        this.mode = 'PLAYING';
        this.waveBannerTicks = 75;
    }

    _initBaseState() {
        this.mode = 'TITLE'; // 'TITLE' | 'PLAYING' | 'OVERRUN' | 'GAMEOVER'
        this.paused = false;
        this.score = 0;
        this.wave = 1;
        this.waveKills = 0;
        this.waveTarget = 6;
        this.waveBannerTicks = 0;
        this.tick = 0;
        this.spawnCooldown = 36;
        this.fireCooldown = 0;

        this.turretAngle = -Math.PI / 2;
        this.turretDestroyed = false;

        this.bullets = [];
        this.helicopters = [];
        this.bombers = [];
        this.bombs = [];
        this.paratroopers = [];
        this.shrapnel = [];
        this.groundHeight = new Array(COLS).fill(0);

        // Overrun march/climb sequence state
        this.overrunSide = null; // 'left' | 'right' | null
        this.overrunTicks = 0;
        this.marchers = [];
        this.gameOverReason = '';

        // Held key states
        this.input = { left: false, right: false };
        this.events = [];
    }

    emit(type, payload = {}) {
        this.events.push({ type, tick: this.tick, ...payload });
    }

    consumeEvents() {
        const out = this.events;
        this.events = [];
        return out;
    }

    get leftLanded() {
        let total = 0;
        for (let c = 0; c < TURRET_COL_MIN; c++) total += this.groundHeight[c];
        return total;
    }

    get rightLanded() {
        let total = 0;
        for (let c = TURRET_COL_MAX + 1; c < COLS; c++) total += this.groundHeight[c];
        return total;
    }

    togglePause() {
        if (this.mode !== 'PLAYING') return this.paused;
        this.paused = !this.paused;
        return this.paused;
    }

    setInput(key, pressed) {
        if (key === 'left' || key === 'right') {
            this.input[key] = Boolean(pressed);
        }
    }

    clearInputs() {
        this.input.left = false;
        this.input.right = false;
    }

    rotateTurret(deltaRadians) {
        if (this.mode !== 'PLAYING' || this.paused) return this.turretAngle;
        this.turretAngle = clamp(this.turretAngle + deltaRadians, MIN_TURRET_ANGLE, MAX_TURRET_ANGLE);
        return this.turretAngle;
    }

    aimAt(hgrX, hgrY) {
        if (this.mode !== 'PLAYING' || this.paused) return this.turretAngle;
        const angle = Math.atan2(hgrY - TURRET_Y, hgrX - TURRET_X);
        this.turretAngle = clamp(angle, MIN_TURRET_ANGLE, MAX_TURRET_ANGLE);
        return this.turretAngle;
    }

    fireBullet() {
        if (this.mode !== 'PLAYING' || this.paused) return false;
        if (this.bullets.length >= MAX_ACTIVE_BULLETS) return false;

        const angle = this.turretAngle;
        this.bullets.push({
            x: TURRET_X + Math.cos(angle) * 22,
            y: 176 + Math.sin(angle) * 22,
            vx: Math.cos(angle) * 5.2,
            vy: Math.sin(angle) * 5.2
        });
        this.score = Math.max(0, this.score - SCORES.SHOT_COST);
        this.fireCooldown = 4;
        this.emit('fire', { angle });
        return true;
    }

    createExplosion(x, y, count = 12) {
        for (let i = 0; i < count; i++) {
            this.shrapnel.push({
                x,
                y,
                vx: (this.rng() - 0.5) * 4.2,
                vy: (this.rng() - 1.2) * 4.0,
                life: 18 + Math.floor(this.rng() * 20)
            });
        }
    }

    spawnHelicopter(options = {}) {
        const dir = options.dir ?? (this.rng() > 0.5 ? 1 : -1);
        const lanes = [20, 38, 56, 74];
        const y = options.y ?? lanes[Math.floor(this.rng() * lanes.length)];
        const speed = options.speed ?? (1.6 + Math.min(1.0, (this.wave - 1) * 0.16));
        const heli = {
            x: options.x ?? (dir === 1 ? -32 : HGR_WIDTH + 32),
            y,
            vx: dir * speed,
            dropped: false
        };
        this.helicopters.push(heli);
        return heli;
    }

    spawnBomber(options = {}) {
        const dir = options.dir ?? (this.rng() > 0.5 ? 1 : -1);
        const lanes = [18, 30, 44];
        const y = options.y ?? lanes[Math.floor(this.rng() * lanes.length)];
        const speed = options.speed ?? (2.35 + Math.min(1.1, Math.max(0, this.wave - 2) * 0.2));
        const bomber = {
            x: options.x ?? (dir === 1 ? -36 : HGR_WIDTH + 36),
            y,
            vx: dir * speed,
            dropped: false
        };
        this.bombers.push(bomber);
        return bomber;
    }

    dropBombFrom(bomber) {
        const startX = bomber.x + 10;
        const startY = bomber.y + 8;
        const targetX = TURRET_X + (this.rng() - 0.5) * 14;
        const targetY = 182;
        const gravity = 0.018;
        const flightTicks = Math.max(68, Math.min(105, Math.floor((targetY - startY) / 1.75)));
        const vx = (targetX - startX) / flightTicks;
        const vy = (targetY - startY - 0.5 * gravity * flightTicks * flightTicks) / flightTicks;

        const bomb = {
            x: startX,
            y: startY,
            vx,
            vy,
            gravity
        };
        this.bombs.push(bomb);
        bomber.dropped = true;
        this.emit('bomb', { x: startX, y: startY });
        return bomb;
    }

    _recordWaveKill() {
        this.waveKills++;
        if (this.waveKills >= this.waveTarget) {
            this.wave++;
            this.waveKills = 0;
            this.waveTarget = 6 + (this.wave - 1) * 2;
            this.waveBannerTicks = 90;
            this.emit('wave', { wave: this.wave });
        }
    }

    _triggerInstantGameOver(reason, explodeX = TURRET_X, explodeY = 182) {
        if (this.mode === 'GAMEOVER') return;
        this.mode = 'GAMEOVER';
        this.turretDestroyed = true;
        this.gameOverReason = reason;
        this.createExplosion(explodeX, explodeY, 34);
        this.emit('gameover', { reason });
    }

    _startOverrun(side) {
        if (this.mode === 'OVERRUN' || this.mode === 'GAMEOVER') return;
        this.mode = 'OVERRUN';
        this.overrunSide = side;
        this.overrunTicks = 0;
        this.marchers = [];
        this.bullets = [];

        const startCol = side === 'left' ? 0 : TURRET_COL_MAX + 1;
        const endCol = side === 'left' ? TURRET_COL_MIN - 1 : COLS - 1;

        // Collect landed troopers on the overrunning side into marching squad
        const colsOrder = [];
        if (side === 'left') {
            for (let c = endCol; c >= startCol; c--) colsOrder.push(c);
        } else {
            for (let c = startCol; c <= endCol; c++) colsOrder.push(c);
        }

        let order = 0;
        for (const c of colsOrder) {
            const count = this.groundHeight[c];
            for (let j = 0; j < count; j++) {
                this.marchers.push({
                    x: c * COL_WIDTH,
                    y: 184 - j * 6,
                    targetX: side === 'left' ? 124 - Math.min(order, 2) * 3 : 150 + Math.min(order, 2) * 3,
                    order,
                    phase: 'march', // 'march' -> 'climb' -> 'sabotage'
                    stepTick: 0
                });
                order++;
            }
            this.groundHeight[c] = 0;
        }

        this.emit('overrun', { side, count: this.marchers.length });
    }

    _updateOverrun() {
        this.overrunTicks++;
        const isLeft = this.overrunSide === 'left';
        let saboteurReached = false;

        for (let i = 0; i < this.marchers.length; i++) {
            const m = this.marchers[i];
            m.stepTick++;

            if (m.phase === 'march') {
                // Drop to ground level first if previously stacked
                if (m.y < 184) {
                    m.y = Math.min(184, m.y + 1.5);
                } else {
                    const dir = isLeft ? 1 : -1;
                    m.x += dir * 1.45;
                    const reached = isLeft ? m.x >= m.targetX : m.x <= m.targetX;
                    if (reached) {
                        m.x = m.targetX;
                        m.phase = m.order === 0 ? 'anchor' : 'climb';
                    }
                }
            } else if (m.phase === 'climb') {
                // Climb onto turret dome over earlier troopers
                const climbY = Math.max(172, 184 - m.order * 5);
                if (m.y > climbY) {
                    m.y = Math.max(climbY, m.y - 0.9);
                } else {
                    const dir = isLeft ? 1 : -1;
                    m.x += dir * 1.1;
                    if (Math.abs(m.x - TURRET_X) <= 6) {
                        m.phase = 'sabotage';
                        saboteurReached = true;
                    }
                }
            } else if (m.phase === 'sabotage') {
                saboteurReached = true;
            }
        }

        if (saboteurReached || this.overrunTicks >= 150) {
            this._triggerInstantGameOver('SABOTAGE! TROOPERS OVERRAN TURRET', TURRET_X, 180);
        }
    }

    _updateShrapnel() {
        for (let i = this.shrapnel.length - 1; i >= 0; i--) {
            const sh = this.shrapnel[i];
            sh.x += sh.vx;
            sh.y += sh.vy;
            sh.vy += 0.15;
            sh.life--;
            if (sh.life <= 0 || sh.y > HGR_HEIGHT + 6) {
                this.shrapnel.splice(i, 1);
            }
        }
    }

    step() {
        if (this.mode === 'TITLE') {
            this.tick++;
            return;
        }
        if (this.paused) return;

        this.tick++;
        this._updateShrapnel();

        if (this.mode === 'GAMEOVER') return;

        if (this.mode === 'OVERRUN') {
            this._updateOverrun();
            return;
        }

        // Playing mode
        if (this.waveBannerTicks > 0) this.waveBannerTicks--;
        if (this.fireCooldown > 0) this.fireCooldown--;

        // Continuous turret rotation while holding keys
        const turnSpeed = 0.065;
        if (this.input.left) this.rotateTurret(-turnSpeed);
        if (this.input.right) this.rotateTurret(turnSpeed);

        // Spawn aircraft (Helicopters in Wave 1+, Jet Bombers join in Wave 2+)
        this.spawnCooldown--;
        if (this.spawnCooldown <= 0) {
            const bomberChance = this.wave >= 2 ? Math.min(0.48, 0.28 + (this.wave - 2) * 0.07) : 0;
            if (this.rng() < bomberChance) {
                this.spawnBomber();
            } else {
                this.spawnHelicopter();
            }
            const baseInterval = Math.max(42, 84 - (this.wave - 1) * 7);
            this.spawnCooldown = baseInterval + Math.floor(this.rng() * 14);
        }

        // Update Helicopters
        for (let i = this.helicopters.length - 1; i >= 0; i--) {
            const h = this.helicopters[i];
            h.x += h.vx;
            const inPlayableX = h.x >= 10 && h.x <= HGR_WIDTH - 24;
            const outsideCenterBuffer = Math.abs((h.x + 7) - TURRET_X) > 22;
            const dropProb = 0.018 + Math.min(0.015, (this.wave - 1) * 0.003);
            if (!h.dropped && inPlayableX && outsideCenterBuffer && this.rng() < dropProb) {
                this.paratroopers.push({
                    x: clamp(h.x + 7, 4, HGR_WIDTH - 6),
                    y: h.y + 10,
                    chute: true,
                    landed: false
                });
                h.dropped = true;
            }
            if (h.x < -64 || h.x > HGR_WIDTH + 64) {
                this.helicopters.splice(i, 1);
            }
        }

        // Update Jet Bombers
        for (let i = this.bombers.length - 1; i >= 0; i--) {
            const bm = this.bombers[i];
            bm.x += bm.vx;
            const distToCenter = Math.abs((bm.x + 10) - TURRET_X);
            if (!bm.dropped && bm.x > 16 && bm.x < HGR_WIDTH - 32 && distToCenter < 75 && this.rng() < 0.06) {
                this.dropBombFrom(bm);
            }
            if (bm.x < -70 || bm.x > HGR_WIDTH + 70) {
                this.bombers.splice(i, 1);
            }
        }

        // Update Falling Bombs
        for (let i = this.bombs.length - 1; i >= 0; i--) {
            const bomb = this.bombs[i];
            bomb.x += bomb.vx;
            bomb.y += bomb.vy;
            bomb.vy += bomb.gravity;

            // Check turret/ground impact
            const hitTurret = Math.abs(bomb.x - TURRET_X) <= 16 && bomb.y >= 176;
            if (hitTurret || bomb.y >= 186) {
                this.bombs.splice(i, 1);
                this._triggerInstantGameOver(
                    hitTurret ? 'DIRECT BOMB HIT! TURRET DESTROYED' : 'BOMB DETONATED ON GROUND!',
                    bomb.x,
                    Math.min(184, bomb.y)
                );
                return;
            }
        }

        // Update Paratroopers
        for (let i = this.paratroopers.length - 1; i >= 0; i--) {
            const p = this.paratroopers[i];
            if (p.landed) continue;

            p.y += p.chute ? 0.8 : 3.8;
            const col = clamp(Math.floor(p.x / COL_WIDTH), 0, COLS - 1);
            const stopRow = 184 - (this.groundHeight[col] * 6);

            if (p.y >= stopRow) {
                if (p.chute) {
                    p.landed = true;
                    p.y = stopRow;
                    this.groundHeight[col]++;
                    this.paratroopers.splice(i, 1);

                    // Turret zone instant overrun
                    if (col >= TURRET_COL_MIN && col <= TURRET_COL_MAX) {
                        this._triggerInstantGameOver('TURRET ZONE BREACHED!', col * COL_WIDTH + 3, stopRow);
                        return;
                    }
                    // 4 troopers on left or right side trigger authentic march/sabotage overrun
                    if (this.leftLanded >= OVERRUN_SIDE_LIMIT) {
                        this._startOverrun('left');
                        return;
                    }
                    if (this.rightLanded >= OVERRUN_SIDE_LIMIT) {
                        this._startOverrun('right');
                        return;
                    }
                } else {
                    // Death splat on impact without chute!
                    this.createExplosion(p.x, stopRow, 7);
                    this.paratroopers.splice(i, 1);
                    this.emit('splat', { x: p.x, y: stopRow });
                }
            }
        }

        // Update Bullets & Check Collisions (reverse loops — safe removals, 1 hit per bullet)
        for (let bi = this.bullets.length - 1; bi >= 0; bi--) {
            const b = this.bullets[bi];
            b.x += b.vx;
            b.y += b.vy;

            if (b.y < -2 || b.x < -2 || b.x > HGR_WIDTH + 2 || b.y > HGR_HEIGHT) {
                this.bullets.splice(bi, 1);
                continue;
            }

            let bulletConsumed = false;

            // 1. Bullets vs Bombs (+5)
            for (let bmi = this.bombs.length - 1; bmi >= 0; bmi--) {
                const bomb = this.bombs[bmi];
                if (Math.abs(b.x - bomb.x) < 8 && Math.abs(b.y - bomb.y) < 8) {
                    this.bombs.splice(bmi, 1);
                    this.bullets.splice(bi, 1);
                    this.score += SCORES.BOMB;
                    this.createExplosion(bomb.x, bomb.y, 12);
                    this.emit('explode', { target: 'bomb', x: bomb.x, y: bomb.y });
                    bulletConsumed = true;
                    break;
                }
            }
            if (bulletConsumed) continue;

            // 2. Bullets vs Jet Bombers (+25)
            for (let ji = this.bombers.length - 1; ji >= 0; ji--) {
                const bm = this.bombers[ji];
                const cx = bm.x + 10;
                const cy = bm.y + 4;
                if (Math.abs(b.x - cx) < 16 && Math.abs(b.y - cy) < 8) {
                    this.bombers.splice(ji, 1);
                    this.bullets.splice(bi, 1);
                    this.score += SCORES.BOMBER;
                    this.createExplosion(cx, cy, 20);
                    this.emit('explode', { target: 'bomber', x: cx, y: cy });
                    this._recordWaveKill();
                    bulletConsumed = true;
                    break;
                }
            }
            if (bulletConsumed) continue;

            // 3. Bullets vs Helicopters (+10)
            for (let hi = this.helicopters.length - 1; hi >= 0; hi--) {
                const h = this.helicopters[hi];
                const cx = h.x + 7;
                const cy = h.y + 5;
                if (Math.abs(b.x - cx) < 16 && Math.abs(b.y - cy) < 9) {
                    this.helicopters.splice(hi, 1);
                    this.bullets.splice(bi, 1);
                    this.score += SCORES.HELICOPTER;
                    this.createExplosion(cx, cy, 16);
                    this.emit('explode', { target: 'helicopter', x: cx, y: cy });
                    this._recordWaveKill();
                    bulletConsumed = true;
                    break;
                }
            }
            if (bulletConsumed) continue;

            // 4. Bullets vs Paratroopers (+2 chute shot / +5 body hit)
            for (let pi = this.paratroopers.length - 1; pi >= 0; pi--) {
                const p = this.paratroopers[pi];
                if (p.landed) continue;

                // Chute hitbox: rows 0..3 sit above p.y (drawY from p.y - 4 to p.y)
                if (p.chute && b.y < p.y && b.y >= p.y - 8 && Math.abs(b.x - p.x) < 9) {
                    p.chute = false;
                    this.bullets.splice(bi, 1);
                    this.score += SCORES.CHUTE;
                    this.createExplosion(p.x, p.y - 3, 4);
                    this.emit('chute', { x: p.x, y: p.y - 3 });
                    bulletConsumed = true;
                    break;
                }

                // Trooper body hitbox
                if (Math.abs(b.x - p.x) < 6 && Math.abs(b.y - (p.y + 3)) < 7) {
                    this.paratroopers.splice(pi, 1);
                    this.bullets.splice(bi, 1);
                    this.score += SCORES.PARATROOPER;
                    this.createExplosion(p.x, p.y + 2, 9);
                    this.emit('explode', { target: 'paratrooper', x: p.x, y: p.y + 2 });
                    bulletConsumed = true;
                    break;
                }
            }
        }
    }

    getSnapshot() {
        return {
            mode: this.mode,
            paused: this.paused,
            score: this.score,
            wave: this.wave,
            waveKills: this.waveKills,
            waveTarget: this.waveTarget,
            waveBannerTicks: this.waveBannerTicks,
            tick: this.tick,
            turretAngle: this.turretAngle,
            turretDestroyed: this.turretDestroyed,
            leftLanded: this.leftLanded,
            rightLanded: this.rightLanded,
            bullets: this.bullets.length,
            helicopters: this.helicopters.length,
            bombers: this.bombers.length,
            bombs: this.bombs.length,
            paratroopers: this.paratroopers.length,
            shrapnel: this.shrapnel.length,
            overrunSide: this.overrunSide,
            gameOverReason: this.gameOverReason
        };
    }
}
