/**
 * @file trumpman/trumpman-engine.js
 * @description Pure zero-DOM game engine for Trumpman (Pac-Man-style maze arcade).
 * Consolidated from p9.htm with all critical bugs fixed:
 *  - Decoupled Supreme Court trigger from WASD 'S' movement
 *  - Fixed Tax Collector missing-braces vertical persistence bug
 *  - Fixed double-life-loss collision guard & eaten-cop return clamping
 *  - Replaced unmanaged setTimeouts with deterministic engine timers
 *  - Fixed cop proximity evasion grid-distance comparison bug
 *  - Deterministic seeded PRNG for reproducible tests
 */

export const TILE_SIZE = 28;
export const MIN_MAP_WIDTH = 5;
export const MIN_MAP_HEIGHT = 5;

export const TILE = Object.freeze({
    CASH_BAG: 0,
    WALL: 1,
    POWER_UP: 2,
    TRUMPMAN_START: 3,
    JAIL_FLOOR: 4,
    COP_SPAWN: 5,
    JAIL_DOOR: 6,
    EMPTY_PATH: 7
});

export const GAME_STATE = Object.freeze({
    INIT: 'INIT',
    COUNTDOWN: 'COUNTDOWN',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    SUPREME_COURT: 'SUPREME_COURT',
    LIFE_LOST_ANIM: 'LIFE_LOST_ANIM',
    LEVEL_CLEAR: 'LEVEL_CLEAR',
    GAME_OVER: 'GAME_OVER',
    EDITOR: 'EDITOR'
});

export const COP_COLORS = Object.freeze(['#FF4136', '#0074D9', '#FF851B', '#B10DC9']);
export const TAX_COLLECTOR_COLOR = '#4B0082';
export const TAX_COLLECTOR_SYMBOL_COLOR = '#FFFF00';
export const JUDGE_COLOR = '#D4AF37';
export const JUDGE_SYMBOL = '⚖️';

export const TAX_COLLECTOR_SPAWN_TIME = 20000;
export const TAX_COLLECTOR_SPEED = 2.5;
export const TAX_COLLECTOR_PAUSE_DURATION = 1000;
export const TC_SPAWN_MESSAGE_DURATION = 2500;

export const POWER_UP_DURATION = 12000;
export const INVULNERABLE_DURATION = 3000;
export const CAUGHT_ANIMATION_DURATION = 2400;
export const LEVEL_CLEAR_DURATION = 2400;
export const COUNTDOWN_INTERVAL = 700;

export const MAX_PHEROMONE_TRAIL_LENGTH = 8;
export const MAX_PHEROMONE_STRENGTH = 100;
export const PHEROMONE_DECAY_PER_STEP = MAX_PHEROMONE_STRENGTH / MAX_PHEROMONE_TRAIL_LENGTH;
export const COP_PHEROMONE_DEPOSIT_STRENGTH = 50;
export const MAX_COP_PHEROMONE_STRENGTH = 200;
export const PHEROMONE_DECAY_PER_SECOND = 10;
export const TC_PHEROMONE_DEPOSIT_STRENGTH = 40;
export const MAX_TC_PHEROMONE_STRENGTH = 180;

export const COP_RELEASE_TIMERS = Object.freeze([0, 2500, 5000, 7500]);
export const COP_PROXIMITY_THRESHOLD = TILE_SIZE * 1.5;
export const PROXIMITY_EVASION_DURATION = 2000;
export const COP_EATEN_RESPAWN_PENALTY = 3000;
export const K_COLLISION_SCALE = 0.95;

export const JUDGE_SPEED = 5.5;
export const JUDGE_SIZE = TILE_SIZE * 0.95;
export const JUDGE_ATTACK_DURATION = 450;
export const JUDGE_ATTACK_RADIUS = TILE_SIZE * 0.75;

export const MAZE_LEVELS = Object.freeze([
    // Level 1 (with left-right warp tunnel on row 4; 4 cop spawns)
    [
        [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
        [1,3,0,0,0,0,2,0,0,0,1,0,0,0,0,2,0,0,0,0,1],
        [1,0,1,1,1,0,1,1,1,0,0,0,1,1,1,0,1,1,1,0,1],
        [1,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,1],
        [0,0,1,0,1,1,0,1,1,6,6,6,1,1,0,1,1,0,1,0,0],
        [1,0,0,0,0,1,0,1,4,5,5,5,4,1,0,1,0,0,0,0,1],
        [1,0,1,0,1,1,0,1,4,4,5,4,4,1,0,1,1,0,1,0,1],
        [1,0,1,0,1,1,0,1,1,1,1,1,1,1,0,1,1,0,1,0,1],
        [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
        [1,0,1,1,1,0,1,1,1,0,1,0,1,1,1,0,1,1,1,0,1],
        [1,2,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,2,1],
        [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
    ],
    // Level 2 (fixed right jail wall at col 13 rows 5-6; 4 cop spawns)
    [
        [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
        [1,3,0,0,2,0,0,0,1,0,0,0,1,0,0,0,2,0,0,0,1],
        [1,0,1,1,0,1,1,0,1,0,1,0,1,0,1,1,0,1,1,0,1],
        [1,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,1],
        [1,0,1,1,0,1,0,1,1,6,6,6,1,0,1,0,1,1,0,1,1],
        [1,2,0,0,0,1,0,1,4,5,5,5,4,1,1,0,0,0,0,2,1],
        [1,0,1,1,0,1,0,1,4,4,5,4,4,1,1,0,1,1,0,1,1],
        [1,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,1],
        [1,0,1,1,0,1,1,0,1,0,1,0,1,0,1,1,0,1,1,0,1],
        [1,0,0,0,2,0,0,0,1,0,0,0,1,0,0,0,2,0,0,0,1],
        [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
    ],
    // Level 3 (all 3 jail pockets equipped with JAIL_DOOR exits; 4 cop spawns)
    [
        [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
        [1,3,0,1,0,0,0,0,0,0,6,0,0,0,0,0,0,1,0,0,1],
        [1,0,0,1,0,1,1,1,1,1,6,1,1,1,1,1,0,1,0,0,1],
        [1,0,1,1,0,0,0,2,0,0,6,0,0,2,0,0,0,1,1,0,1],
        [1,0,1,4,6,6,1,0,1,1,5,1,1,0,1,6,6,4,1,0,1],
        [1,0,1,4,5,4,1,0,0,0,5,0,0,0,1,4,5,4,1,0,1],
        [1,0,1,4,6,6,1,0,1,1,6,1,1,0,1,6,6,4,1,0,1],
        [1,0,1,1,0,0,0,2,0,0,0,0,0,2,0,0,0,1,1,0,1],
        [1,0,0,1,0,1,1,1,1,1,0,1,1,1,1,1,0,1,0,0,1],
        [1,2,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,2,1],
        [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
    ],
    // Level 4 (4 cop spawns)
    [
        [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
        [1,3,0,0,0,1,2,1,0,0,0,0,0,1,2,1,0,0,0,0,1],
        [1,0,1,1,0,1,0,1,0,1,6,1,0,1,0,1,0,1,1,0,1],
        [1,0,0,0,0,0,0,0,0,1,6,1,0,0,0,0,0,0,0,0,1],
        [1,1,1,0,1,1,0,1,1,1,6,1,1,1,0,1,1,0,1,1,1],
        [1,0,0,0,0,0,0,1,4,5,5,5,4,1,0,0,0,0,0,0,1],
        [1,2,1,1,1,1,0,1,4,4,5,4,4,1,0,1,1,1,1,2,1],
        [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
        [1,0,1,1,0,1,0,1,1,1,0,1,1,1,0,1,0,1,1,0,1],
        [1,0,0,0,0,1,2,1,0,0,0,0,0,1,2,1,0,0,0,0,1],
        [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
    ]
]);

export function createRng(seed) {
    let a = (seed >>> 0) || 1;
    return function next() {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function cloneGrid(grid) {
    return grid.map(row => row.slice());
}

export function isJailTileValue(tileValue) {
    return tileValue === TILE.JAIL_FLOOR || tileValue === TILE.COP_SPAWN || tileValue === TILE.JAIL_DOOR;
}

export function circlesOverlap(x1, y1, s1, x2, y2, s2, scale = K_COLLISION_SCALE) {
    const dx = x1 - x2;
    const dy = y1 - y2;
    const r = ((s1 / 2) + (s2 / 2)) * scale;
    return (dx * dx + dy * dy) <= (r * r);
}

/**
 * Continuous swept-circle collision test over t in [0, 1] for two linearly moving entities.
 * Prevents high-speed or lag-frame head-on tunneling.
 */
export function sweptCirclesOverlap(ax0, ay0, ax1, ay1, sA, bx0, by0, bx1, by1, sB, scale = K_COLLISION_SCALE) {
    const dx0 = ax0 - bx0;
    const dy0 = ay0 - by0;
    const dvx = (ax1 - ax0) - (bx1 - bx0);
    const dvy = (ay1 - ay0) - (by1 - by0);
    const r = ((sA / 2) + (sB / 2)) * scale;
    const rSq = r * r;

    const a = dvx * dvx + dvy * dvy;
    let t = 0;
    if (a > 1e-9) {
        t = Math.max(0, Math.min(1, -(dx0 * dvx + dy0 * dvy) / a));
    }
    const cx = dx0 + dvx * t;
    const cy = dy0 + dvy * t;
    return (cx * cx + cy * cy) <= rSq;
}

export class TrumpmanEngine {
    constructor({ seed = null, highScore = 0, onEvent = null } = {}) {
        this.seed = seed;
        this.rng = seed !== null ? createRng(seed) : Math.random;
        this.highScore = highScore;
        this.onEvent = typeof onEvent === 'function' ? onEvent : null;
        this.gameSpeedMultiplier = 2.0;
        this._editorWarnedExit = false;
        this.resetAllState();
    }

    _emit(type, detail = {}) {
        if (this.onEvent) {
            try {
                this.onEvent(type, detail);
            } catch {
                // Keep engine pure/deterministic even if listener throws
            }
        }
    }

    resetAllState() {
        this.score = 0;
        this.lives = 3;
        this.currentLevel = 1;
        this.wonGame = false;
        this.gameState = GAME_STATE.INIT;
        this.copBaseSpeed = 1.6;
        this.copSpeed = this.copBaseSpeed;
        this.copFrightenedSpeed = this.copBaseSpeed * 0.5;
        this.copEyesSpeed = this.copBaseSpeed * 2.5;
        this.gameMapInitial = cloneGrid(MAZE_LEVELS[0]);
        this.gameMap = cloneGrid(MAZE_LEVELS[0]);
        this.copPheromoneMap = [];
        this.taxCollectorPheromoneMap = [];
        this.totalCashBags = 0;
        this.powerUpTimer = 0;
        this.invulnerableTimer = 0;
        this.caughtAnimationTimer = 0;
        this.caughtAnimationRotation = 0;
        this.levelClearTimer = 0;
        this.taxCollectorSpawnTimer = TAX_COLLECTOR_SPAWN_TIME;
        this.countdownValue = 0;
        this.countdownTimer = 0;
        this.countdownStage = 'INTRO';
        this.supremeCourtUsed = false;
        this.judgeEntity = null;
        this.cops = [];
        this.taxCollector = null;
        this.editorCursor = { x: 0, y: 0, visible: true, blinkTimer: 0 };
        this.message = { text: '', timer: 0 };
        this.trumpman = this.createTrumpman(1, 1);
    }

    createTrumpman(gx, gy) {
        const c = this.getCenteredPixelCoords(gx, gy);
        return {
            id: 'trumpman',
            x: gx,
            y: gy,
            pixelX: c.pixelX,
            pixelY: c.pixelY,
            targetGridX: gx,
            targetGridY: gy,
            isMovingBetweenTiles: false,
            dx: 0,
            dy: 0,
            requestedDx: 0,
            requestedDy: 0,
            persistentDx: 0,
            persistentDy: 0,
            facingDx: 1,
            facingDy: 0,
            size: TILE_SIZE * 0.7,
            speed: 2.5,
            mouthOpen: true,
            mouthAngle: 0.25 * Math.PI,
            animationTimer: 0,
            isPoweredUp: false,
            isInvulnerable: false,
            pheromoneTrail: [],
            prevGridX: gx,
            prevGridY: gy
        };
    }

    getCanvasWidth() {
        return (this.gameMap?.[0]?.length || 21) * TILE_SIZE;
    }

    getCanvasHeight() {
        return (this.gameMap?.length || 12) * TILE_SIZE;
    }

    getCenteredPixelCoords(gridX, gridY) {
        return {
            pixelX: gridX * TILE_SIZE + TILE_SIZE / 2,
            pixelY: gridY * TILE_SIZE + TILE_SIZE / 2
        };
    }

    setMessage(text, durationMs = 0) {
        this.message = { text: text || '', timer: durationMs };
    }

    addScore(delta) {
        this.score = Math.max(0, this.score + delta);
        if (this.score > this.highScore) {
            this.highScore = this.score;
        }
    }

    setSpeedMultiplier(val) {
        const n = Number(val);
        if (Number.isFinite(n)) {
            this.gameSpeedMultiplier = Math.max(0.5, Math.min(3.0, n));
        }
    }

    startNewGame({ skipCountdown = false } = {}) {
        if (this.seed !== null) this.rng = createRng(this.seed);
        this.score = 0;
        this.lives = 3;
        this.currentLevel = 1;
        this.wonGame = false;
        this.copBaseSpeed = 1.6;
        this.loadLevel(0, false);
        if (skipCountdown) {
            this.gameState = GAME_STATE.PLAYING;
            this.setMessage('', 0);
        } else {
            this.startCountdown('Get Ready!');
        }
    }

    startCountdown(initialMessage = 'Get Ready!') {
        this.gameState = GAME_STATE.COUNTDOWN;
        this.countdownStage = 'INTRO';
        this.countdownValue = 3;
        this.countdownTimer = COUNTDOWN_INTERVAL;
        this.setMessage(initialMessage, 0);
    }

    loadLevel(levelIndex, useEditedMap = false) {
        if (!useEditedMap && levelIndex >= MAZE_LEVELS.length) {
            this.wonGame = true;
            this.gameState = GAME_STATE.GAME_OVER;
            this.setMessage('YOU WON THE GAME! Press R to Restart.', 0);
            return false;
        }
        if (!useEditedMap) {
            this.gameMapInitial = cloneGrid(MAZE_LEVELS[levelIndex]);
        } else {
            this.gameMapInitial = cloneGrid(this.gameMap);
        }

        if (levelIndex > 0 && !useEditedMap) {
            this.copBaseSpeed = Math.min(2.5, 1.6 + levelIndex * 0.15);
        }
        this.copSpeed = this.copBaseSpeed;
        this.copFrightenedSpeed = this.copBaseSpeed * 0.5;
        this.copEyesSpeed = this.copBaseSpeed * 2.5;

        this.resetLevel();
        return true;
    }

    resetLevel() {
        this.gameMap = cloneGrid(this.gameMapInitial);
        this.initializePheromoneMaps();
        this.totalCashBags = 0;
        this.powerUpTimer = 0;
        this.invulnerableTimer = 0;
        this.levelClearTimer = 0;
        this.supremeCourtUsed = false;
        this.judgeEntity = null;
        this.taxCollector = null;
        this.taxCollectorSpawnTimer = TAX_COLLECTOR_SPAWN_TIME;
        this.editorCursor = { x: 0, y: 0, visible: true, blinkTimer: 0 };

        let startX = 1;
        let startY = 1;
        let placed = false;
        const copSpawns = [];

        for (let r = 0; r < this.gameMap.length; r++) {
            for (let c = 0; c < this.gameMap[0].length; c++) {
                const tile = this.gameMap[r][c];
                if (tile === TILE.TRUMPMAN_START && !placed) {
                    startX = c;
                    startY = r;
                    placed = true;
                } else if (tile === TILE.CASH_BAG) {
                    this.totalCashBags++;
                } else if (tile === TILE.COP_SPAWN) {
                    copSpawns.push({ x: c, y: r });
                }
            }
        }
        if (!placed && this.gameMap[1] && this.gameMap[1][1] === TILE.WALL) {
            this.gameMap[1][1] = TILE.EMPTY_PATH;
        }
        this.trumpman = this.createTrumpman(startX, startY);

        if (copSpawns.length === 0) {
            copSpawns.push({
                x: Math.floor(this.gameMap[0].length / 2),
                y: Math.floor(this.gameMap.length / 2)
            });
        }

        this.cops = [];
        const copCount = Math.min(COP_COLORS.length, copSpawns.length);
        for (let i = 0; i < copCount; i++) {
            const sp = copSpawns[i % copSpawns.length];
            const px = this.getCenteredPixelCoords(sp.x, sp.y);
            this.cops.push({
                id: i,
                x: sp.x,
                y: sp.y,
                pixelX: px.pixelX,
                pixelY: px.pixelY,
                targetGridX: sp.x,
                targetGridY: sp.y,
                isMovingBetweenTiles: false,
                dx: 0,
                dy: 0,
                persistentDx: 0,
                persistentDy: 0,
                size: TILE_SIZE * 0.75,
                speed: this.copSpeed,
                color: COP_COLORS[i],
                state: 'IN_JAIL',
                frightenedTimer: 0,
                releaseTimer: COP_RELEASE_TIMERS[i],
                targetTile: null,
                isEaten: false,
                evasionTimer: 0,
                evadingCopId: null,
                pheromoneTrail: [],
                prevGridX: sp.x,
                prevGridY: sp.y
            });
        }
    }

    initializePheromoneMaps() {
        const rows = this.gameMap.length;
        const cols = this.gameMap[0].length;
        this.copPheromoneMap = Array.from({ length: rows }, () => Array(cols).fill(0));
        this.taxCollectorPheromoneMap = Array.from({ length: rows }, () => Array(cols).fill(0));
    }

    decayAllPheromones(effectiveDt) {
        const decay = PHEROMONE_DECAY_PER_SECOND * (effectiveDt / 1000);
        const decayGrid = (map) => {
            for (let r = 0; r < map.length; r++) {
                for (let c = 0; c < map[0].length; c++) {
                    if (map[r][c] > 0) map[r][c] = Math.max(0, map[r][c] - decay);
                }
            }
        };
        decayGrid(this.copPheromoneMap);
        decayGrid(this.taxCollectorPheromoneMap);
    }

    setDirection(dx, dy) {
        if (this.gameState !== GAME_STATE.PLAYING && this.gameState !== GAME_STATE.SUPREME_COURT) return false;
        this.trumpman.requestedDx = Math.sign(dx);
        this.trumpman.requestedDy = Math.sign(dy);
        return true;
    }

    togglePause() {
        if (this.gameState === GAME_STATE.PLAYING || this.gameState === GAME_STATE.SUPREME_COURT) {
            this.gameState = GAME_STATE.PAUSED;
            this.setMessage('PAUSED — Press P to Resume', 0);
            return true;
        }
        if (this.gameState === GAME_STATE.PAUSED) {
            this.gameState = this.judgeEntity ? GAME_STATE.SUPREME_COURT : GAME_STATE.PLAYING;
            this.setMessage('', 0);
            return true;
        }
        return false;
    }

    triggerSupremeCourt() {
        if (this.gameState !== GAME_STATE.PLAYING || this.supremeCourtUsed) return false;
        this.supremeCourtUsed = true;
        this.gameState = GAME_STATE.SUPREME_COURT;
        this.judgeEntity = {
            pixelX: -TILE_SIZE,
            pixelY: -TILE_SIZE,
            size: JUDGE_SIZE,
            speed: JUDGE_SPEED * TILE_SIZE,
            color: JUDGE_COLOR,
            symbol: JUDGE_SYMBOL,
            state: 'FLYING_IN',
            targetEntity: null,
            attackTimer: 0,
            targetPixelX: this.getCanvasWidth() / 2,
            targetPixelY: this.getCanvasHeight() / 2
        };
        this.setMessage('⚖️ Supreme Court Intervention!', 2500);
        this._emit('supreme_court_gavel', { phase: 'start' });
        return true;
    }

    validateMap(map = this.gameMap) {
        let hasPlayerSpawn = false;
        let hasJailDoor = false;
        if (Array.isArray(map)) {
            for (let r = 0; r < map.length; r++) {
                for (let c = 0; c < (map[r]?.length || 0); c++) {
                    if (map[r][c] === TILE.TRUMPMAN_START) hasPlayerSpawn = true;
                    if (map[r][c] === TILE.JAIL_DOOR) hasJailDoor = true;
                }
            }
        }
        const warnings = [];
        if (!hasPlayerSpawn) warnings.push('Missing PLAYER_SPAWN (3)');
        if (!hasJailDoor) warnings.push('Missing JAIL_DOOR (6)');
        return {
            valid: warnings.length === 0,
            hasPlayerSpawn,
            hasJailDoor,
            warnings
        };
    }

    toggleEditor({ force = false } = {}) {
        if (this.gameState === GAME_STATE.EDITOR) {
            const check = this.validateMap();
            if (!check.valid && !force && !this._editorWarnedExit) {
                this._editorWarnedExit = true;
                this.setMessage(`Warning: ${check.warnings.join(', ')} — Fix or press \` again to play anyway`, 4500);
                return GAME_STATE.EDITOR;
            }
            this._editorWarnedExit = false;
            this.loadLevel(this.currentLevel - 1, true);
            this.startCountdown('Exiting Editor...');
            return GAME_STATE.COUNTDOWN;
        }
        if ([GAME_STATE.PLAYING, GAME_STATE.COUNTDOWN, GAME_STATE.PAUSED, GAME_STATE.INIT, GAME_STATE.GAME_OVER, GAME_STATE.SUPREME_COURT].includes(this.gameState)) {
            this.judgeEntity = null;
            this.gameState = GAME_STATE.EDITOR;
            this._editorWarnedExit = false;
            this.editorCursor.x = Math.max(0, Math.min(this.gameMap[0].length - 1, Math.floor(this.trumpman.x)));
            this.editorCursor.y = Math.max(0, Math.min(this.gameMap.length - 1, Math.floor(this.trumpman.y)));
            this.editorCursor.visible = true;
            this.editorCursor.blinkTimer = 0;
            this.setMessage('EDITOR MODE — Click/Drag or Keys 0–7, Space, E (Export), Ctrl+Arrows (Resize), ` (Play)', 0);
            return GAME_STATE.EDITOR;
        }
        return this.gameState;
    }

    handleEditorAction(action) {
        if (this.gameState !== GAME_STATE.EDITOR) return null;
        const rows = this.gameMap.length;
        const cols = this.gameMap[0].length;

        if (action.type === 'move') {
            this.editorCursor.x = Math.max(0, Math.min(cols - 1, this.editorCursor.x + action.dx));
            this.editorCursor.y = Math.max(0, Math.min(rows - 1, this.editorCursor.y + action.dy));
            this.editorCursor.visible = true;
            this.editorCursor.blinkTimer = 0;
            return { cursor: { ...this.editorCursor } };
        }
        if (action.type === 'paint' || action.type === 'paintAt') {
            const tileType = action.tile;
            if (!Number.isInteger(tileType) || tileType < 0 || tileType > 7) return null;
            const targetX = action.type === 'paintAt' ? action.x : this.editorCursor.x;
            const targetY = action.type === 'paintAt' ? action.y : this.editorCursor.y;
            if (!Number.isInteger(targetX) || !Number.isInteger(targetY) || targetX < 0 || targetX >= cols || targetY < 0 || targetY >= rows) {
                return null;
            }
            this.editorCursor.x = targetX;
            this.editorCursor.y = targetY;
            this.editorCursor.visible = true;
            this.editorCursor.blinkTimer = 0;
            if (tileType === TILE.TRUMPMAN_START) {
                for (let r = 0; r < rows; r++) {
                    for (let c = 0; c < cols; c++) {
                        if (this.gameMap[r][c] === TILE.TRUMPMAN_START) this.gameMap[r][c] = TILE.EMPTY_PATH;
                    }
                }
            }
            this.gameMap[targetY][targetX] = tileType;
            this._editorWarnedExit = false;
            this.recountCashBags();
            return { tile: tileType, x: targetX, y: targetY };
        }
        if (action.type === 'resize') {
            const newRows = Math.max(MIN_MAP_HEIGHT, Math.min(50, rows + (action.dRows || 0)));
            const newCols = Math.max(MIN_MAP_WIDTH, Math.min(50, cols + (action.dCols || 0)));
            if (newRows !== rows || newCols !== cols) {
                const oldMap = cloneGrid(this.gameMap);
                this.gameMap = Array.from({ length: newRows }, () => Array(newCols).fill(TILE.WALL));
                for (let r = 0; r < Math.min(newRows, oldMap.length); r++) {
                    for (let c = 0; c < Math.min(newCols, oldMap[0].length); c++) {
                        this.gameMap[r][c] = oldMap[r][c];
                    }
                }
                this.editorCursor.x = Math.min(this.editorCursor.x, newCols - 1);
                this.editorCursor.y = Math.min(this.editorCursor.y, newRows - 1);
                this._editorWarnedExit = false;
                this.initializePheromoneMaps();
                this.recountCashBags();
            }
            return { rows: newRows, cols: newCols };
        }
        if (action.type === 'export') {
            this.setMessage('Map exported to JSON box!', 2500);
            return { json: JSON.stringify(this.gameMap, null, 2) };
        }
        if (action.type === 'import') {
            let parsed = action.map;
            if (parsed === undefined) {
                try {
                    parsed = JSON.parse(action.json);
                } catch (err) {
                    const msg = `Invalid JSON: ${err.message}`;
                    this.setMessage(msg, 3000);
                    return { ok: false, error: msg };
                }
            }
            if (!Array.isArray(parsed) || parsed.length < MIN_MAP_HEIGHT || parsed.length > 50) {
                const msg = `Invalid map: expected ${MIN_MAP_HEIGHT}–50 rows`;
                this.setMessage(msg, 3000);
                return { ok: false, error: msg };
            }
            const firstLen = Array.isArray(parsed[0]) ? parsed[0].length : 0;
            if (firstLen < MIN_MAP_WIDTH || firstLen > 50) {
                const msg = `Invalid map: expected ${MIN_MAP_WIDTH}–50 columns`;
                this.setMessage(msg, 3000);
                return { ok: false, error: msg };
            }
            for (let r = 0; r < parsed.length; r++) {
                if (!Array.isArray(parsed[r]) || parsed[r].length !== firstLen) {
                    const msg = 'Invalid map: all rows must have equal length';
                    this.setMessage(msg, 3000);
                    return { ok: false, error: msg };
                }
                for (let c = 0; c < firstLen; c++) {
                    const cell = parsed[r][c];
                    if (!Number.isInteger(cell) || cell < 0 || cell > 7) {
                        const msg = `Invalid tile value at (${c},${r}): must be integer 0–7`;
                        this.setMessage(msg, 3000);
                        return { ok: false, error: msg };
                    }
                }
            }
            this.gameMap = cloneGrid(parsed);
            this.editorCursor.x = Math.min(this.editorCursor.x, firstLen - 1);
            this.editorCursor.y = Math.min(this.editorCursor.y, parsed.length - 1);
            this._editorWarnedExit = false;
            this.initializePheromoneMaps();
            this.recountCashBags();
            this.setMessage(`Imported ${firstLen}×${parsed.length} map!`, 2500);
            return { ok: true, rows: parsed.length, cols: firstLen };
        }
        return null;
    }

    recountCashBags() {
        let count = 0;
        for (let r = 0; r < this.gameMap.length; r++) {
            for (let c = 0; c < this.gameMap[0].length; c++) {
                if (this.gameMap[r][c] === TILE.CASH_BAG) count++;
            }
        }
        this.totalCashBags = count;
    }

    step(rawDtMs) {
        const rawDt = Math.max(0, Math.min(100, rawDtMs || 0));
        const effectiveDt = rawDt * this.gameSpeedMultiplier;

        // Timed message expiration
        if (this.message.timer > 0) {
            this.message.timer -= rawDt;
            if (this.message.timer <= 0) {
                this.message.timer = 0;
                this.message.text = '';
            }
        }

        if (this.gameState === GAME_STATE.PAUSED || this.gameState === GAME_STATE.GAME_OVER || this.gameState === GAME_STATE.INIT) {
            return;
        }

        if (this.gameState === GAME_STATE.COUNTDOWN) {
            this.updateCountdown(rawDt);
            return;
        }

        if (this.gameState === GAME_STATE.EDITOR) {
            this.editorCursor.blinkTimer += rawDt;
            if (this.editorCursor.blinkTimer >= 450) {
                this.editorCursor.visible = !this.editorCursor.visible;
                this.editorCursor.blinkTimer = 0;
            }
            return;
        }

        if (this.gameState === GAME_STATE.LIFE_LOST_ANIM) {
            this.caughtAnimationTimer -= rawDt;
            this.caughtAnimationRotation += (Math.PI * 4) * (effectiveDt / 1000);
            if (this.caughtAnimationTimer <= 0) {
                this.handleLifeLostEnd();
            }
            return;
        }

        if (this.gameState === GAME_STATE.LEVEL_CLEAR) {
            this.levelClearTimer -= rawDt;
            if (this.levelClearTimer <= 0) {
                if (this.currentLevel - 1 < MAZE_LEVELS.length) {
                    this.loadLevel(this.currentLevel - 1, false);
                    this.startCountdown(`Level ${this.currentLevel}!`);
                } else {
                    this.wonGame = true;
                    this.gameState = GAME_STATE.GAME_OVER;
                    this.setMessage('YOU WON THE GAME! Press R to Restart.', 0);
                }
            }
            return;
        }

        if (this.gameState === GAME_STATE.SUPREME_COURT) {
            this.updateJudge(effectiveDt);
        }

        if (this.gameState === GAME_STATE.PLAYING || this.gameState === GAME_STATE.SUPREME_COURT) {
            this.updateGameplay(effectiveDt);
        }
    }

    updateCountdown(rawDt) {
        this.countdownTimer -= rawDt;
        if (this.countdownTimer > 0) return;

        if (this.countdownStage === 'INTRO') {
            this.countdownStage = 'NUMBERS';
            this.countdownValue = 3;
            this.setMessage('3', 0);
            this.countdownTimer = COUNTDOWN_INTERVAL;
        } else if (this.countdownStage === 'NUMBERS') {
            this.countdownValue--;
            if (this.countdownValue > 0) {
                this.setMessage(String(this.countdownValue), 0);
                this.countdownTimer = COUNTDOWN_INTERVAL;
            } else {
                this.countdownStage = 'GO';
                this.setMessage('GO!', Math.round(COUNTDOWN_INTERVAL * 0.7));
                this.countdownTimer = Math.round(COUNTDOWN_INTERVAL * 0.65);
            }
        } else {
            this.gameState = GAME_STATE.PLAYING;
            this.trumpman.requestedDx = 0;
            this.trumpman.requestedDy = 0;
            this.trumpman.persistentDx = 0;
            this.trumpman.persistentDy = 0;
        }
    }

    snapshotMotionOrigin(entity) {
        if (!entity) return;
        entity._prevPixelX = entity.pixelX;
        entity._prevPixelY = entity.pixelY;
        entity._prevTileX = entity.x;
        entity._prevTileY = entity.y;
        entity._wrappedThisTick = false;
    }

    updateGameplay(effectiveDt) {
        this.snapshotMotionOrigin(this.trumpman);
        for (const cop of this.cops) this.snapshotMotionOrigin(cop);
        this.snapshotMotionOrigin(this.taxCollector);

        if (!this.trumpman.isMovingBetweenTiles) {
            this.decideNextGridMoveTrumpman();
        }
        this.animateToTargetTile(this.trumpman, effectiveDt);
        this.updateTrumpmanAnimation(effectiveDt);

        for (const cop of this.cops) {
            if (cop.state === 'EATEN') {
                this.moveEatenCop(cop, effectiveDt);
            } else if (this.gameState !== GAME_STATE.SUPREME_COURT || cop.state !== 'BEING_JUDGED') {
                if (!cop.isMovingBetweenTiles) {
                    this.decideNextGridMoveCop(cop);
                }
                this.animateToTargetTile(cop, effectiveDt);
            }
        }

        if (this.taxCollector && (this.gameState !== GAME_STATE.SUPREME_COURT || this.taxCollector.state !== 'BEING_JUDGED')) {
            if (!this.taxCollector.isMovingBetweenTiles) {
                this.decideNextGridMoveTaxCollector(this.taxCollector);
            }
            this.animateToTargetTile(this.taxCollector, effectiveDt);
        } else if (!this.taxCollector && this.gameState === GAME_STATE.PLAYING) {
            this.taxCollectorSpawnTimer -= effectiveDt;
            if (this.taxCollectorSpawnTimer <= 0) {
                this.spawnTaxCollector();
            }
        }

        if (this.gameState !== GAME_STATE.SUPREME_COURT) {
            this.decayAllPheromones(effectiveDt);
        }

        this.checkCollisions();
        if (this.gameState !== GAME_STATE.PLAYING && this.gameState !== GAME_STATE.SUPREME_COURT) {
            return;
        }

        if (this.trumpman.isPoweredUp) {
            this.powerUpTimer -= effectiveDt;
            if (this.powerUpTimer <= 0) this.deactivatePowerUp();
        }
        if (this.trumpman.isInvulnerable) {
            this.invulnerableTimer -= effectiveDt;
            if (this.invulnerableTimer <= 0) this.trumpman.isInvulnerable = false;
        }

        for (const cop of this.cops) {
            if (cop.state === 'FRIGHTENED') {
                cop.frightenedTimer -= effectiveDt;
                if (cop.frightenedTimer <= 0) {
                    cop.state = 'NORMAL';
                    cop.speed = this.copSpeed;
                }
            } else if (cop.state === 'EVADING_PROXIMITY') {
                cop.evasionTimer -= effectiveDt;
                if (cop.evasionTimer <= 0) {
                    cop.state = 'NORMAL';
                    cop.evadingCopId = null;
                    cop.persistentDx = 0;
                    cop.persistentDy = 0;
                }
            } else if (cop.state === 'IN_JAIL') {
                if (cop.releaseTimer > 0) cop.releaseTimer -= effectiveDt;
                if (cop.releaseTimer <= 0 && !cop.isMovingBetweenTiles) {
                    cop.state = 'EXITING_JAIL';
                    if (!cop.targetTile) this.findJailExitPath(cop);
                }
            }
        }

        if (this.taxCollector && this.taxCollector.pauseTimer > 0) {
            this.taxCollector.pauseTimer -= effectiveDt;
        }

        if (this.totalCashBags <= 0 && this.gameState === GAME_STATE.PLAYING && this.gameMapInitial.some(row => row.includes(TILE.CASH_BAG))) {
            this.handleLevelClear();
        }
    }

    spawnTaxCollector() {
        const spawns = [];
        for (let r = 0; r < this.gameMap.length; r++) {
            for (let c = 0; c < this.gameMap[0].length; c++) {
                if (this.gameMap[r][c] === TILE.COP_SPAWN) spawns.push({ x: c, y: r });
            }
        }
        if (spawns.length === 0) {
            spawns.push({ x: Math.floor(this.gameMap[0].length / 2), y: Math.floor(this.gameMap.length / 2) });
        }
        const sp = spawns[Math.floor(this.rng() * spawns.length)];
        const px = this.getCenteredPixelCoords(sp.x, sp.y);
        this.taxCollector = {
            id: 'TC',
            x: sp.x,
            y: sp.y,
            pixelX: px.pixelX,
            pixelY: px.pixelY,
            targetGridX: sp.x,
            targetGridY: sp.y,
            isMovingBetweenTiles: false,
            dx: 0,
            dy: 0,
            persistentDx: 0,
            persistentDy: 0,
            size: TILE_SIZE * 0.8,
            speed: TAX_COLLECTOR_SPEED,
            color: TAX_COLLECTOR_COLOR,
            symbolColor: TAX_COLLECTOR_SYMBOL_COLOR,
            state: 'EXITING_JAIL',
            targetTile: null,
            mode: 'RANDOM',
            isActive: false,
            pauseTimer: 0,
            pheromoneTrail: [],
            prevGridX: sp.x,
            prevGridY: sp.y
        };
        this.findJailExitPath(this.taxCollector);
        this.setMessage('Tax Collector has spawned!', TC_SPAWN_MESSAGE_DURATION);
        this._emit('tax_collector_spawn');
    }

    findJailExitPath(entity) {
        let bestDoor = null;
        let minDist = Infinity;
        for (let r = 0; r < this.gameMap.length; r++) {
            for (let c = 0; c < this.gameMap[0].length; c++) {
                if (this.gameMap[r][c] === TILE.JAIL_DOOR) {
                    const dist = Math.abs(entity.x - c) + Math.abs(entity.y - r);
                    if (dist < minDist) {
                        minDist = dist;
                        bestDoor = { x: c, y: r };
                    }
                }
            }
        }
        entity.targetTile = bestDoor;
    }

    wrapCoords(gx, gy) {
        const cols = this.gameMap[0].length;
        const rows = this.gameMap.length;
        let x = gx;
        let y = gy;
        if (x < 0) x = cols - 1;
        else if (x >= cols) x = 0;
        if (y < 0) y = rows - 1;
        else if (y >= rows) y = 0;
        return { x, y };
    }

    canMoveToGrid(targetGridX, targetGridY, entity) {
        if (!this.gameMap || this.gameMap.length === 0) return false;
        const { x: checkX, y: checkY } = this.wrapCoords(targetGridX, targetGridY);
        const tileType = this.gameMap[checkY][checkX];
        if (tileType === TILE.WALL) return false;

        if (entity.id === 'trumpman') {
            return !isJailTileValue(tileType);
        }
        if (entity.state === 'IN_JAIL' || entity.state === 'EXITING_JAIL') {
            return true;
        }
        return !isJailTileValue(tileType);
    }

    isJailTile(gridX, gridY) {
        if (gridY < 0 || gridY >= this.gameMap.length || gridX < 0 || gridX >= this.gameMap[0].length) return false;
        return isJailTileValue(this.gameMap[gridY][gridX]);
    }

    getValidMoves(gridX, gridY, entity) {
        const dirs = [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }];
        const moves = [];
        for (const d of dirs) {
            if (this.canMoveToGrid(gridX + d.dx, gridY + d.dy, entity)) {
                moves.push({ dx: d.dx, dy: d.dy, desirability: 100 });
            }
        }
        return moves;
    }

    animateToTargetTile(entity, effectiveDt) {
        if (!entity.isMovingBetweenTiles) {
            const center = this.getCenteredPixelCoords(entity.x, entity.y);
            entity.pixelX = center.pixelX;
            entity.pixelY = center.pixelY;
            return;
        }

        const targetPixelX = entity.targetGridX * TILE_SIZE + TILE_SIZE / 2;
        const targetPixelY = entity.targetGridY * TILE_SIZE + TILE_SIZE / 2;
        const stepPx = entity.speed * TILE_SIZE * (effectiveDt / 1000);

        let arrivedX = false;
        if (Math.abs(targetPixelX - entity.pixelX) <= stepPx + 0.05) {
            entity.pixelX = targetPixelX;
            arrivedX = true;
        } else {
            entity.pixelX += Math.sign(targetPixelX - entity.pixelX) * stepPx;
        }

        let arrivedY = false;
        if (Math.abs(targetPixelY - entity.pixelY) <= stepPx + 0.05) {
            entity.pixelY = targetPixelY;
            arrivedY = true;
        } else {
            entity.pixelY += Math.sign(targetPixelY - entity.pixelY) * stepPx;
        }

        if (!arrivedX || !arrivedY) return;

        const oldX = entity.x;
        const oldY = entity.y;
        entity.x = entity.targetGridX;
        entity.y = entity.targetGridY;

        const cols = this.gameMap[0].length;
        const rows = this.gameMap.length;
        let wrapped = false;
        if (entity.x < 0) { entity.x = cols - 1; wrapped = true; }
        else if (entity.x >= cols) { entity.x = 0; wrapped = true; }
        if (entity.y < 0) { entity.y = rows - 1; wrapped = true; }
        else if (entity.y >= rows) { entity.y = 0; wrapped = true; }

        if (wrapped) {
            const c = this.getCenteredPixelCoords(entity.x, entity.y);
            entity.pixelX = c.pixelX;
            entity.pixelY = c.pixelY;
            entity.targetGridX = entity.x;
            entity.targetGridY = entity.y;
            entity._wrappedThisTick = true;
        }

        entity.isMovingBetweenTiles = false;
        entity.dx = 0;
        entity.dy = 0;

        if (oldX !== entity.x || oldY !== entity.y || wrapped) {
            if (entity.id === 'trumpman' || (entity.id === 'TC' && entity.isActive) ||
                (typeof entity.id === 'number' && (entity.state === 'NORMAL' || entity.state === 'FRIGHTENED'))) {
                this.updateVisualPheromoneTrail(entity);
            }
            if (typeof entity.id === 'number' && entity.state === 'NORMAL') {
                this.copPheromoneMap[entity.y][entity.x] = Math.min(
                    MAX_COP_PHEROMONE_STRENGTH,
                    this.copPheromoneMap[entity.y][entity.x] + COP_PHEROMONE_DEPOSIT_STRENGTH
                );
            } else if (entity.id === 'TC' && entity.isActive) {
                this.taxCollectorPheromoneMap[entity.y][entity.x] = Math.min(
                    MAX_TC_PHEROMONE_STRENGTH,
                    this.taxCollectorPheromoneMap[entity.y][entity.x] + TC_PHEROMONE_DEPOSIT_STRENGTH
                );
            }
            entity.prevGridX = entity.x;
            entity.prevGridY = entity.y;
        }

        // Tile collection
        const tileType = this.gameMap[entity.y][entity.x];
        if (entity.id === 'trumpman') {
            if (tileType === TILE.CASH_BAG) {
                this.gameMap[entity.y][entity.x] = TILE.EMPTY_PATH;
                this.addScore(10);
                this.totalCashBags--;
                this._emit('cash_pickup');
            } else if (tileType === TILE.POWER_UP) {
                this.gameMap[entity.y][entity.x] = TILE.EMPTY_PATH;
                this.addScore(50);
                this.activatePowerUp();
                this._emit('burger_powerup');
            }
        } else if (entity.id === 'TC' && entity.isActive && tileType === TILE.CASH_BAG) {
            this.gameMap[entity.y][entity.x] = TILE.EMPTY_PATH;
            this.addScore(-10);
            this.totalCashBags--;
        }

        // Leaving jail state transition
        if ((entity.id === 'TC' || typeof entity.id === 'number') && entity.state === 'EXITING_JAIL' && !this.isJailTile(entity.x, entity.y)) {
            entity.state = entity.id === 'TC' ? 'ACTIVE_RANDOM' : 'NORMAL';
            if (entity.id === 'TC') entity.isActive = true;
            entity.targetTile = null;
            entity.persistentDx = 0;
            entity.persistentDy = 0;
        }
    }

    decideNextGridMoveTrumpman() {
        const tm = this.trumpman;
        let nextDx = 0;
        let nextDy = 0;
        let byRequest = false;
        let byPersist = false;

        if (tm.requestedDx !== 0 || tm.requestedDy !== 0) {
            if (this.canMoveToGrid(tm.x + tm.requestedDx, tm.y + tm.requestedDy, tm)) {
                nextDx = tm.requestedDx;
                nextDy = tm.requestedDy;
                byRequest = true;
            }
        }
        if (!byRequest && (tm.persistentDx !== 0 || tm.persistentDy !== 0)) {
            if (this.canMoveToGrid(tm.x + tm.persistentDx, tm.y + tm.persistentDy, tm)) {
                nextDx = tm.persistentDx;
                nextDy = tm.persistentDy;
                byPersist = true;
            } else {
                tm.persistentDx = 0;
                tm.persistentDy = 0;
            }
        }

        if (byRequest || byPersist) {
            tm.targetGridX = tm.x + nextDx;
            tm.targetGridY = tm.y + nextDy;
            tm.dx = nextDx;
            tm.dy = nextDy;
            tm.facingDx = nextDx;
            tm.facingDy = nextDy;
            tm.persistentDx = nextDx;
            tm.persistentDy = nextDy;
            tm.isMovingBetweenTiles = true;
            if (byRequest) {
                tm.requestedDx = 0;
                tm.requestedDy = 0;
            }
        } else {
            tm.dx = 0;
            tm.dy = 0;
            tm.isMovingBetweenTiles = false;
        }
    }

    chooseJailExitMove(entity) {
        entity.persistentDx = 0;
        entity.persistentDy = 0;
        const dirs = [
            { dx: 0, dy: -1 },
            { dx: 0, dy: 1 },
            { dx: -1, dy: 0 },
            { dx: 1, dy: 0 }
        ];

        // BFS through jail tiles to find shortest path exiting via a JAIL_DOOR into an open corridor.
        // Fallback: shortest path to any non-wall, non-jail tile (for custom maps without doors).
        const runBfs = (requireDoor) => {
            const visited = new Set([`${entity.x},${entity.y}`]);
            const queue = [{ x: entity.x, y: entity.y, firstMove: null }];
            while (queue.length > 0) {
                const cur = queue.shift();
                const curTile = this.gameMap[cur.y][cur.x];
                for (const d of dirs) {
                    const { x: nx, y: ny } = this.wrapCoords(cur.x + d.dx, cur.y + d.dy);
                    const key = `${nx},${ny}`;
                    if (visited.has(key)) continue;
                    const nt = this.gameMap[ny][nx];
                    if (nt === TILE.WALL) continue;
                    const firstMove = cur.firstMove || d;
                    if (!isJailTileValue(nt)) {
                        if (!requireDoor || curTile === TILE.JAIL_DOOR) {
                            return firstMove;
                        }
                        continue;
                    }
                    visited.add(key);
                    queue.push({ x: nx, y: ny, firstMove });
                }
            }
            return null;
        };

        return runBfs(true) || runBfs(false) || { dx: 0, dy: 0 };
    }

    decideNextGridMoveCop(cop) {
        if (cop.state === 'IN_JAIL') {
            cop.dx = 0;
            cop.dy = 0;
            cop.isMovingBetweenTiles = false;
            return;
        }

        if (cop.state === 'EXITING_JAIL') {
            const m = this.chooseJailExitMove(cop);
            cop.dx = m.dx;
            cop.dy = m.dy;
        } else if (cop.state === 'EVADING_PROXIMITY') {
            const other = this.cops.find(c => c.id === cop.evadingCopId && c.state !== 'EATEN');
            if (!other || cop.evasionTimer <= 0) {
                cop.state = 'NORMAL';
                cop.evadingCopId = null;
                cop.persistentDx = 0;
                cop.persistentDy = 0;
                cop.dx = 0;
                cop.dy = 0;
            } else {
                const moves = this.getValidMoves(cop.x, cop.y, cop);
                let best = null;
                if (cop.x === other.x && cop.y === other.y) {
                    const nonRev = moves.filter(m => moves.length === 1 || !(m.dx === -cop.persistentDx && m.dy === -cop.persistentDy));
                    const pool = nonRev.length > 0 ? nonRev : moves;
                    best = pool.length > 0 ? pool[Math.floor(this.rng() * pool.length)] : null;
                } else {
                    const curDist = Math.hypot(cop.x - other.x, cop.y - other.y);
                    // Fixed grid-unit threshold (+0.1 tiles instead of +TILE_SIZE*0.1)
                    if ((cop.persistentDx !== 0 || cop.persistentDy !== 0) &&
                        moves.some(m => m.dx === cop.persistentDx && m.dy === cop.persistentDy) &&
                        Math.hypot((cop.x + cop.persistentDx) - other.x, (cop.y + cop.persistentDy) - other.y) > curDist + 0.1) {
                        best = { dx: cop.persistentDx, dy: cop.persistentDy };
                    } else {
                        moves.sort((a, b) =>
                            Math.hypot((cop.x + b.dx) - other.x, (cop.y + b.dy) - other.y) -
                            Math.hypot((cop.x + a.dx) - other.x, (cop.y + a.dy) - other.y)
                        );
                        if (moves.length > 1 && (cop.persistentDx !== 0 || cop.persistentDy !== 0) &&
                            moves[0].dx === -cop.persistentDx && moves[0].dy === -cop.persistentDy) {
                            best = moves[1];
                        } else {
                            best = moves[0] || null;
                        }
                    }
                }
                cop.dx = best ? best.dx : 0;
                cop.dy = best ? best.dy : 0;
            }
        } else if (cop.state === 'FRIGHTENED') {
            const moves = this.getValidMoves(cop.x, cop.y, cop);
            moves.sort((a, b) =>
                Math.hypot((cop.x + b.dx) - this.trumpman.x, (cop.y + b.dy) - this.trumpman.y) -
                Math.hypot((cop.x + a.dx) - this.trumpman.x, (cop.y + a.dy) - this.trumpman.y)
            );
            cop.dx = moves[0] ? moves[0].dx : 0;
            cop.dy = moves[0] ? moves[0].dy : 0;
        } else if (cop.state === 'NORMAL') {
            let madePersistent = false;
            const possibleAtCurrent = this.getValidMoves(cop.x, cop.y, cop);
            if ((cop.persistentDx !== 0 || cop.persistentDy !== 0) &&
                this.canMoveToGrid(cop.x + cop.persistentDx, cop.y + cop.persistentDy, cop) &&
                possibleAtCurrent.length <= 2) {
                cop.dx = cop.persistentDx;
                cop.dy = cop.persistentDy;
                madePersistent = true;
            } else {
                cop.persistentDx = 0;
                cop.persistentDy = 0;
            }

            if (!madePersistent) {
                const moves = possibleAtCurrent;
                const nonRev = moves.filter(m =>
                    !(m.dx === -cop.persistentDx && m.dy === -cop.persistentDy && (cop.persistentDx !== 0 || cop.persistentDy !== 0) && moves.length > 1)
                );
                for (const m of moves) {
                    const { x: nx, y: ny } = this.wrapCoords(cop.x + m.dx, cop.y + m.dy);
                    m.desirability = 100 - (this.copPheromoneMap[ny]?.[nx] || 0);
                    m.desirability -= Math.hypot(nx - this.trumpman.x, ny - this.trumpman.y) * 5;
                    for (const other of this.cops) {
                        if (other.id !== cop.id && other.state === 'NORMAL' && other.x === nx && other.y === ny) {
                            m.desirability -= 1500;
                            break;
                        }
                    }
                }
                const targetMoves = nonRev.length > 0 ? nonRev : moves;
                targetMoves.sort((a, b) => b.desirability - a.desirability);
                cop.dx = targetMoves[0] ? targetMoves[0].dx : 0;
                cop.dy = targetMoves[0] ? targetMoves[0].dy : 0;
            }
        }

        if (cop.dx !== 0 || cop.dy !== 0) {
            cop.targetGridX = cop.x + cop.dx;
            cop.targetGridY = cop.y + cop.dy;
            cop.isMovingBetweenTiles = true;
        } else {
            cop.isMovingBetweenTiles = false;
        }

        if (cop.state === 'NORMAL' || cop.state === 'FRIGHTENED') {
            cop.persistentDx = cop.dx;
            cop.persistentDy = cop.dy;
        } else if (cop.state !== 'EVADING_PROXIMITY') {
            cop.persistentDx = 0;
            cop.persistentDy = 0;
        }
    }

    decideNextGridMoveTaxCollector(tc) {
        if (tc.pauseTimer > 0) {
            tc.dx = 0;
            tc.dy = 0;
            tc.isMovingBetweenTiles = false;
            return;
        }

        if (tc.state === 'EXITING_JAIL') {
            const m = this.chooseJailExitMove(tc);
            tc.dx = m.dx;
            tc.dy = m.dy;
        } else if (tc.isActive) {
            let onTrail = this.trumpman.pheromoneTrail.some(p => p.x === tc.x && p.y === tc.y && p.strength > PHEROMONE_DECAY_PER_STEP * 2);
            if (!onTrail) {
                for (const d of [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }]) {
                    if (this.trumpman.pheromoneTrail.some(p => p.x === tc.x + d.dx && p.y === tc.y + d.dy && p.strength > MAX_PHEROMONE_STRENGTH / 2)) {
                        onTrail = true;
                        break;
                    }
                }
            }
            tc.mode = onTrail ? 'HUNTING_PHEROMONE' : 'RANDOM';

            if (tc.mode === 'HUNTING_PHEROMONE') {
                const moves = this.getValidMoves(tc.x, tc.y, tc);
                let bestScore = -Infinity;
                let bestMove = null;
                for (const m of moves) {
                    const { x: nx, y: ny } = this.wrapCoords(tc.x + m.dx, tc.y + m.dy);
                    const tp = this.trumpman.pheromoneTrail.find(p => p.x === nx && p.y === ny);
                    const score = (tp ? tp.strength * 10 : 0) - Math.hypot(nx - this.trumpman.x, ny - this.trumpman.y);
                    if (score > bestScore) {
                        bestScore = score;
                        bestMove = m;
                    }
                }
                if (bestMove) {
                    tc.dx = bestMove.dx;
                    tc.dy = bestMove.dy;
                } else {
                    tc.mode = 'RANDOM';
                }
            }

            if (tc.mode === 'RANDOM') {
                let madePersistent = false;
                const movesAtCurrent = this.getValidMoves(tc.x, tc.y, tc);
                // Fixed missing braces bug from p9.htm so vertical persistence is preserved!
                if ((tc.persistentDx !== 0 || tc.persistentDy !== 0) &&
                    this.canMoveToGrid(tc.x + tc.persistentDx, tc.y + tc.persistentDy, tc) &&
                    movesAtCurrent.length <= 2) {
                    tc.dx = tc.persistentDx;
                    tc.dy = tc.persistentDy;
                    madePersistent = true;
                } else {
                    tc.persistentDx = 0;
                    tc.persistentDy = 0;
                }

                if (!madePersistent) {
                    const moves = movesAtCurrent;
                    const nonRev = moves.filter(m =>
                        !(m.dx === -tc.persistentDx && m.dy === -tc.persistentDy && (tc.persistentDx !== 0 || tc.persistentDy !== 0) && moves.length > 1)
                    );
                    for (const m of moves) {
                        const { x: nx, y: ny } = this.wrapCoords(tc.x + m.dx, tc.y + m.dy);
                        m.desirability = 100 - (this.taxCollectorPheromoneMap[ny]?.[nx] || 0) * 0.8 - Math.hypot(nx - this.trumpman.x, ny - this.trumpman.y);
                    }
                    const pool = nonRev.length > 0 ? nonRev : moves;
                    pool.sort((a, b) => b.desirability - a.desirability);
                    tc.dx = pool[0] ? pool[0].dx : 0;
                    tc.dy = pool[0] ? pool[0].dy : 0;
                }
            }
            tc.persistentDx = tc.dx;
            tc.persistentDy = tc.dy;
        } else {
            tc.dx = 0;
            tc.dy = 0;
        }

        if (tc.dx !== 0 || tc.dy !== 0) {
            tc.targetGridX = tc.x + tc.dx;
            tc.targetGridY = tc.y + tc.dy;
            tc.isMovingBetweenTiles = true;
        } else {
            tc.isMovingBetweenTiles = false;
        }
    }

    findCopSpawnPoint(copId) {
        const spawns = [];
        for (let r = 0; r < this.gameMapInitial.length; r++) {
            for (let c = 0; c < this.gameMapInitial[0].length; c++) {
                if (this.gameMapInitial[r][c] === TILE.COP_SPAWN) spawns.push({ x: c, y: r });
            }
        }
        return spawns[copId % spawns.length] || spawns[0] || { x: 1, y: 1 };
    }

    moveEatenCop(cop, effectiveDt) {
        const sp = this.findCopSpawnPoint(cop.id);
        const target = this.getCenteredPixelCoords(sp.x, sp.y);
        const stepPx = this.copEyesSpeed * TILE_SIZE * (effectiveDt / 1000);
        const dx = target.pixelX - cop.pixelX;
        const dy = target.pixelY - cop.pixelY;
        const dist = Math.hypot(dx, dy);

        if (dist <= stepPx + 0.5) {
            cop.x = sp.x;
            cop.y = sp.y;
            cop.pixelX = target.pixelX;
            cop.pixelY = target.pixelY;
            cop.targetGridX = sp.x;
            cop.targetGridY = sp.y;
            cop.isMovingBetweenTiles = false;
            cop.state = 'IN_JAIL';
            cop.isEaten = false;
            cop.speed = this.copSpeed;
            cop.releaseTimer = (COP_RELEASE_TIMERS[cop.id % COP_RELEASE_TIMERS.length] || 0) + COP_EATEN_RESPAWN_PENALTY;
        } else {
            cop.pixelX += (dx / dist) * stepPx;
            cop.pixelY += (dy / dist) * stepPx;
        }
    }

    updateTrumpmanAnimation(effectiveDt) {
        this.trumpman.animationTimer += effectiveDt;
        if (this.trumpman.animationTimer > 150) {
            this.trumpman.mouthOpen = !this.trumpman.mouthOpen;
            this.trumpman.animationTimer = 0;
        }
        this.trumpman.mouthAngle = this.trumpman.mouthOpen ? 0.25 * Math.PI : 0.02 * Math.PI;
    }

    updateVisualPheromoneTrail(entity) {
        for (let i = entity.pheromoneTrail.length - 1; i >= 0; i--) {
            entity.pheromoneTrail[i].strength -= PHEROMONE_DECAY_PER_STEP;
            if (entity.pheromoneTrail[i].strength <= 0) entity.pheromoneTrail.splice(i, 1);
        }
        const layTrail = !(typeof entity.id === 'number' && entity.state === 'FRIGHTENED');
        if (layTrail && entity.x >= 0 && entity.x < this.gameMap[0].length && entity.y >= 0 && entity.y < this.gameMap.length) {
            entity.pheromoneTrail.unshift({ x: entity.x, y: entity.y, strength: MAX_PHEROMONE_STRENGTH });
        }
        while (entity.pheromoneTrail.length > MAX_PHEROMONE_TRAIL_LENGTH) {
            entity.pheromoneTrail.pop();
        }
    }

    isEntityOutsideJail(entity) {
        const gx = Math.floor(entity.pixelX / TILE_SIZE);
        const gy = Math.floor(entity.pixelY / TILE_SIZE);
        return !this.isJailTile(gx, gy);
    }

    entitiesCollide(a, b) {
        // Endpoint overlap check (handles direct placement in tests and normal ticks)
        if (circlesOverlap(a.pixelX, a.pixelY, a.size, b.pixelX, b.pixelY, b.size)) {
            return true;
        }

        const ax0 = a._prevPixelX ?? a.pixelX;
        const ay0 = a._prevPixelY ?? a.pixelY;
        const bx0 = b._prevPixelX ?? b.pixelX;
        const by0 = b._prevPixelY ?? b.pixelY;

        // Continuous swept-circle collision prevents head-on tunneling at high speeds or lag frames
        if (!a._wrappedThisTick && !b._wrappedThisTick) {
            const aJump = Math.hypot(a.pixelX - ax0, a.pixelY - ay0);
            const bJump = Math.hypot(b.pixelX - bx0, b.pixelY - by0);
            if (aJump <= TILE_SIZE * 2 && bJump <= TILE_SIZE * 2) {
                if (sweptCirclesOverlap(ax0, ay0, a.pixelX, a.pixelY, a.size, bx0, by0, b.pixelX, b.pixelY, b.size)) {
                    return true;
                }
            }
        } else if (a._wrappedThisTick && b._wrappedThisTick && (a._prevTileY === b._prevTileY || a._prevTileX === b._prevTileX)) {
            // Both entities crossed the same warp edge in opposite directions
            if (a._prevTileX === b.x && a._prevTileY === b.y && b._prevTileX === a.x && b._prevTileY === a.y) {
                return true;
            }
        }

        // Grid tile-swap fallback (prevents swapping adjacent tiles in one step)
        if (a._prevTileX !== undefined && b._prevTileX !== undefined) {
            if (a._prevTileX === b.x && a._prevTileY === b.y && b._prevTileX === a.x && b._prevTileY === a.y) {
                return true;
            }
        }
        return false;
    }

    checkCollisions() {
        const courtProtected = this.gameState === GAME_STATE.SUPREME_COURT;
        // 1. Trumpman vs Cops
        for (const cop of this.cops) {
            if (cop.state === 'EATEN' || cop.state === 'IN_JAIL' || cop.state === 'BEING_JUDGED') continue;
            if (cop.state === 'EXITING_JAIL' && !this.isEntityOutsideJail(cop)) continue;

            if (this.entitiesCollide(this.trumpman, cop)) {
                if (this.trumpman.isPoweredUp && cop.state === 'FRIGHTENED') {
                    this.addScore(200);
                    cop.state = 'EATEN';
                    cop.isEaten = true;
                    cop.pheromoneTrail = [];
                    this._emit('cop_eaten');
                } else if (!courtProtected && !this.trumpman.isInvulnerable && cop.state !== 'FRIGHTENED') {
                    this.handleLifeLost();
                    return; // Prevent double life loss in the same tick
                }
            }
        }

        // 2. Trumpman vs Tax Collector (immune to Burger power-up; only Supreme Court or respawn invulnerability protects)
        if (this.taxCollector && this.taxCollector.state !== 'IN_JAIL' && this.taxCollector.state !== 'BEING_JUDGED') {
            const tcOutsideJail = this.taxCollector.isActive || this.isEntityOutsideJail(this.taxCollector);
            if (tcOutsideJail && !courtProtected && !this.trumpman.isInvulnerable &&
                this.entitiesCollide(this.trumpman, this.taxCollector)) {
                this.taxCollector.pauseTimer = TAX_COLLECTOR_PAUSE_DURATION;
                this.handleLifeLost('TAXED!');
                return;
            }
        }

        // 3. Cop vs Cop proximity evasion
        const threshSq = COP_PROXIMITY_THRESHOLD * COP_PROXIMITY_THRESHOLD;
        for (let i = 0; i < this.cops.length; i++) {
            for (let j = i + 1; j < this.cops.length; j++) {
                const c1 = this.cops[i];
                const c2 = this.cops[j];
                if (['IN_JAIL', 'EATEN', 'EXITING_JAIL', 'FRIGHTENED', 'BEING_JUDGED'].includes(c1.state) ||
                    ['IN_JAIL', 'EATEN', 'EXITING_JAIL', 'FRIGHTENED', 'BEING_JUDGED'].includes(c2.state)) {
                    continue;
                }
                const distSq = (c1.pixelX - c2.pixelX) ** 2 + (c1.pixelY - c2.pixelY) ** 2;
                if (distSq < threshSq) {
                    if (c1.state !== 'EVADING_PROXIMITY' || c1.evadingCopId !== c2.id) {
                        c1.state = 'EVADING_PROXIMITY';
                        c1.evasionTimer = PROXIMITY_EVASION_DURATION;
                        c1.evadingCopId = c2.id;
                        c1.persistentDx = 0;
                        c1.persistentDy = 0;
                    }
                    if (c2.state !== 'EVADING_PROXIMITY' || c2.evadingCopId !== c1.id) {
                        c2.state = 'EVADING_PROXIMITY';
                        c2.evasionTimer = PROXIMITY_EVASION_DURATION;
                        c2.evadingCopId = c1.id;
                        c2.persistentDx = 0;
                        c2.persistentDy = 0;
                    }
                }
            }
        }
    }

    activatePowerUp() {
        this.trumpman.isPoweredUp = true;
        this.powerUpTimer = POWER_UP_DURATION;
        this.setMessage('🍔 POWER-UP ACTIVE!', 2000);
        for (const cop of this.cops) {
            if (cop.state !== 'EATEN' && cop.state !== 'IN_JAIL' && cop.state !== 'BEING_JUDGED') {
                cop.state = 'FRIGHTENED';
                cop.frightenedTimer = POWER_UP_DURATION;
                cop.speed = this.copFrightenedSpeed;
                cop.persistentDx = 0;
                cop.persistentDy = 0;
            }
        }
    }

    deactivatePowerUp() {
        this.trumpman.isPoweredUp = false;
        this.powerUpTimer = 0;
        for (const cop of this.cops) {
            if (cop.state === 'FRIGHTENED') {
                cop.state = 'NORMAL';
                cop.speed = this.copSpeed;
            }
        }
    }

    handleLifeLost(reasonLabel = 'CAUGHT!') {
        this.lives--;
        this.gameState = GAME_STATE.LIFE_LOST_ANIM;
        this.caughtAnimationTimer = CAUGHT_ANIMATION_DURATION;
        this.caughtAnimationRotation = 0;
        this.trumpman.dx = 0;
        this.trumpman.dy = 0;
        this.trumpman.isMovingBetweenTiles = false;
        this.setMessage(this.lives <= 0 ? 'GAME OVER!' : reasonLabel, 0);
        this._emit('death', { reason: reasonLabel, livesLeft: this.lives });
    }

    handleLifeLostEnd() {
        if (this.lives <= 0) {
            this.wonGame = false;
            this.gameState = GAME_STATE.GAME_OVER;
            this.setMessage('GAME OVER! Press R to Restart.', 0);
            return;
        }
        this.resetEntitiesPostLifeLoss();
        this.trumpman.isInvulnerable = true;
        this.invulnerableTimer = INVULNERABLE_DURATION;
        this.startCountdown('Get Ready!');
    }

    resetEntitiesPostLifeLoss() {
        this.initializePheromoneMaps();
        let startX = 1;
        let startY = 1;
        for (let r = 0; r < this.gameMapInitial.length; r++) {
            for (let c = 0; c < this.gameMapInitial[0].length; c++) {
                if (this.gameMapInitial[r][c] === TILE.TRUMPMAN_START) {
                    startX = c;
                    startY = r;
                }
            }
        }
        this.trumpman = this.createTrumpman(startX, startY);

        this.cops.forEach((cop, idx) => {
            const sp = this.findCopSpawnPoint(cop.id);
            const px = this.getCenteredPixelCoords(sp.x, sp.y);
            cop.x = sp.x;
            cop.y = sp.y;
            cop.pixelX = px.pixelX;
            cop.pixelY = px.pixelY;
            cop.targetGridX = sp.x;
            cop.targetGridY = sp.y;
            cop.isMovingBetweenTiles = false;
            cop.dx = 0;
            cop.dy = 0;
            cop.persistentDx = 0;
            cop.persistentDy = 0;
            cop.state = 'IN_JAIL';
            cop.isEaten = false;
            cop.frightenedTimer = 0;
            cop.speed = this.copSpeed;
            cop.releaseTimer = COP_RELEASE_TIMERS[idx % COP_RELEASE_TIMERS.length];
            cop.evasionTimer = 0;
            cop.evadingCopId = null;
            cop.pheromoneTrail = [];
        });

        if (this.taxCollector) {
            const sp = this.findCopSpawnPoint(this.cops.length);
            const px = this.getCenteredPixelCoords(sp.x, sp.y);
            this.taxCollector.x = sp.x;
            this.taxCollector.y = sp.y;
            this.taxCollector.pixelX = px.pixelX;
            this.taxCollector.pixelY = px.pixelY;
            this.taxCollector.targetGridX = sp.x;
            this.taxCollector.targetGridY = sp.y;
            this.taxCollector.isMovingBetweenTiles = false;
            this.taxCollector.dx = 0;
            this.taxCollector.dy = 0;
            this.taxCollector.persistentDx = 0;
            this.taxCollector.persistentDy = 0;
            this.taxCollector.state = 'EXITING_JAIL';
            this.taxCollector.isActive = false;
            this.taxCollector.mode = 'RANDOM';
            this.taxCollector.pauseTimer = 0;
            this.taxCollector.pheromoneTrail = [];
            this.findJailExitPath(this.taxCollector);
        }
    }

    handleLevelClear() {
        this.gameState = GAME_STATE.LEVEL_CLEAR;
        this.levelClearTimer = LEVEL_CLEAR_DURATION;
        this.trumpman.dx = 0;
        this.trumpman.dy = 0;
        this.trumpman.isMovingBetweenTiles = false;
        this.currentLevel++;
        this.setMessage('LEVEL CLEARED!', 0);
        this._emit('level_clear', { nextLevel: this.currentLevel });
    }

    updateJudge(effectiveDt) {
        const j = this.judgeEntity;
        if (!j) {
            this.gameState = GAME_STATE.PLAYING;
            return;
        }
        const moveAmount = j.speed * (effectiveDt / 1000);

        if (j.state === 'FLYING_IN') {
            const dx = j.targetPixelX - j.pixelX;
            const dy = j.targetPixelY - j.pixelY;
            const dist = Math.hypot(dx, dy);
            if (dist <= moveAmount) {
                j.pixelX = j.targetPixelX;
                j.pixelY = j.targetPixelY;
                j.state = 'HUNTING';
            } else {
                j.pixelX += (dx / dist) * moveAmount;
                j.pixelY += (dy / dist) * moveAmount;
            }
        } else if (j.state === 'HUNTING') {
            if (!j.targetEntity) {
                if (this.taxCollector && this.taxCollector.isActive && this.taxCollector.state !== 'BEING_JUDGED') {
                    j.targetEntity = this.taxCollector;
                } else {
                    let closest = null;
                    let minDistSq = Infinity;
                    for (const cop of this.cops) {
                        if (cop.state !== 'EATEN' && cop.state !== 'IN_JAIL' && cop.state !== 'BEING_JUDGED') {
                            const dSq = (cop.pixelX - j.pixelX) ** 2 + (cop.pixelY - j.pixelY) ** 2;
                            if (dSq < minDistSq) {
                                minDistSq = dSq;
                                closest = cop;
                            }
                        }
                    }
                    j.targetEntity = closest;
                }
                if (j.targetEntity) {
                    j.targetEntity.state = 'BEING_JUDGED';
                }
            }

            if (j.targetEntity) {
                j.targetPixelX = j.targetEntity.pixelX;
                j.targetPixelY = j.targetEntity.pixelY;
                const dx = j.targetPixelX - j.pixelX;
                const dy = j.targetPixelY - j.pixelY;
                const dist = Math.hypot(dx, dy);
                if (dist <= JUDGE_ATTACK_RADIUS) {
                    j.state = 'ATTACKING';
                    j.attackTimer = JUDGE_ATTACK_DURATION;
                    this._emit('supreme_court_gavel', { phase: 'strike' });
                } else {
                    j.pixelX += (dx / dist) * moveAmount;
                    j.pixelY += (dy / dist) * moveAmount;
                }
            } else {
                j.state = 'FLYING_OUT';
                j.targetPixelX = -TILE_SIZE * 2;
                j.targetPixelY = -TILE_SIZE * 2;
            }
        } else if (j.state === 'ATTACKING') {
            j.attackTimer -= effectiveDt;
            if (j.attackTimer <= 0) {
                if (j.targetEntity) {
                    if (j.targetEntity.id === 'TC') {
                        this.taxCollector = null;
                        this.taxCollectorSpawnTimer = TAX_COLLECTOR_SPAWN_TIME;
                        this.addScore(500);
                    } else if (typeof j.targetEntity.id === 'number') {
                        j.targetEntity.state = 'EATEN';
                        j.targetEntity.isEaten = true;
                        j.targetEntity.pheromoneTrail = [];
                        this.addScore(100);
                    }
                    j.targetEntity = null;
                }
                j.state = 'HUNTING';
            }
        } else if (j.state === 'FLYING_OUT') {
            const dx = j.targetPixelX - j.pixelX;
            const dy = j.targetPixelY - j.pixelY;
            const dist = Math.hypot(dx, dy);
            if (dist <= moveAmount || j.pixelX < -TILE_SIZE || j.pixelY < -TILE_SIZE) {
                this.judgeEntity = null;
                this.gameState = GAME_STATE.PLAYING;
                this.setMessage('The Court has adjourned.', 2000);
            } else {
                j.pixelX += (dx / dist) * moveAmount;
                j.pixelY += (dy / dist) * moveAmount;
            }
        }
    }

    getSnapshot() {
        return {
            score: this.score,
            highScore: this.highScore,
            lives: this.lives,
            currentLevel: this.currentLevel,
            gameState: this.gameState,
            wonGame: this.wonGame,
            totalCashBags: this.totalCashBags,
            supremeCourtUsed: this.supremeCourtUsed,
            hasJudge: Boolean(this.judgeEntity),
            hasTaxCollector: Boolean(this.taxCollector),
            trumpman: {
                x: this.trumpman.x,
                y: this.trumpman.y,
                isPoweredUp: this.trumpman.isPoweredUp,
                isInvulnerable: this.trumpman.isInvulnerable
            },
            cops: this.cops.map(c => ({ id: c.id, x: c.x, y: c.y, state: c.state }))
        };
    }
}
