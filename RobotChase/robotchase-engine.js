/**
 * @file RobotChase/robotchase-engine.js
 * @description Pure headless game engine for RobotChase (Chase Game).
 * Zero DOM dependencies; supports deterministic seeded RNG for unit testing.
 */

export const K_SIZE = 20;
export const N_ROBOTS = 10;
export const CELL_SIZE = 25;
export const PLAYER_MOVE_INTERVAL = 150;
export const ROBOT_MOVE_INTERVAL = 350;
export const COUNTDOWN_START = 3;
export const COUNTDOWN_STEP_MS = 1000;
export const MAX_DELTA_MS = 250;

export const CELL = Object.freeze({
    EMPTY: ' ',
    PLAYER: 'I',
    ROBOT: '*',
    WALL: 'X',
    RUBBLE: 'D'
});

export const EMOJI = Object.freeze({
    PLAYER: '🏃',
    ROBOT: '🤖',
    WALL: '🧱',
    RUBBLE: '💨'
});

export const SPRITE_SOURCES = Object.freeze({
    player: 'images/player.gif',
    robot: 'images/robot.gif',
    wall: 'images/wall.gif',
    grass: 'images/grass.gif'
});

/**
 * Deterministic Mulberry32 PRNG when a numeric seed is provided,
 * otherwise delegates to Math.random.
 */
export function createRng(seed) {
    if (seed === undefined || seed === null) {
        return Math.random;
    }
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function keyToDirection(key) {
    if (!key) return null;
    switch (key) {
        case '8':
        case 'ArrowUp':
        case 'w':
        case 'W':
            return { dx: 0, dy: -1 };
        case '2':
        case 'ArrowDown':
        case 's':
        case 'S':
            return { dx: 0, dy: 1 };
        case '4':
        case 'ArrowLeft':
        case 'a':
        case 'A':
            return { dx: -1, dy: 0 };
        case '6':
        case 'ArrowRight':
        case 'd':
        case 'D':
            return { dx: 1, dy: 0 };
        case '7':
            return { dx: -1, dy: -1 };
        case '9':
            return { dx: 1, dy: -1 };
        case '1':
            return { dx: -1, dy: 1 };
        case '3':
            return { dx: 1, dy: 1 };
        default:
            return null;
    }
}

export class RobotChaseEngine {
    constructor(options = {}) {
        this.gridSize = options.gridSize ?? K_SIZE;
        this.numRobots = options.numRobots ?? N_ROBOTS;
        this.numBarriers = options.numBarriers ?? this.gridSize;
        this.playerMoveInterval = options.playerMoveInterval ?? PLAYER_MOVE_INTERVAL;
        this.robotMoveInterval = options.robotMoveInterval ?? ROBOT_MOVE_INTERVAL;
        this.countdownStart = options.countdownStart ?? COUNTDOWN_START;
        this.countdownStepMs = options.countdownStepMs ?? COUNTDOWN_STEP_MS;
        this.rng = options.rng ?? createRng(options.seed);

        this.map = [];
        this.robots = [];
        this.player = { x: -1, y: -1, alive: false };
        this.gamePhase = 'idle'; // 'idle' | 'countdown' | 'playing' | 'over'
        this.outcome = null; // null | 'win' | 'loss'
        this.countdownValue = this.countdownStart;
        this.robotsAliveCount = 0;

        this.timeSinceLastPlayerMove = 0;
        this.timeSinceLastRobotMove = 0;
        this.countdownElapsed = 0;
        this.pendingPlayerMove = null;
    }

    randInt(min, maxInclusive) {
        return Math.floor(this.rng() * (maxInclusive - min + 1)) + min;
    }

    startNewGame({ skipCountdown = false } = {}) {
        const size = this.gridSize;
        this.map = Array.from({ length: size }, () => Array(size).fill(CELL.EMPTY));
        this.robots = [];
        this.pendingPlayerMove = null;
        this.outcome = null;
        this.robotsAliveCount = this.numRobots;

        // Outer boundary walls
        for (let i = 0; i < size; i++) {
            this.map[0][i] = CELL.WALL;
            this.map[size - 1][i] = CELL.WALL;
            this.map[i][0] = CELL.WALL;
            this.map[i][size - 1] = CELL.WALL;
        }
        // Inner border walls
        for (let i = 1; i < size - 1; i++) {
            this.map[1][i] = CELL.WALL;
            this.map[size - 2][i] = CELL.WALL;
            if (i > 1 && i < size - 2) {
                this.map[i][1] = CELL.WALL;
                this.map[i][size - 2] = CELL.WALL;
            }
        }

        // Random interior barriers
        const innerMin = 2;
        const innerMax = size - 3;
        for (let i = 0; i < this.numBarriers; i++) {
            const pos = this._findRandomEmptyCell(innerMin, innerMax);
            if (pos) {
                this.map[pos.y][pos.x] = CELL.WALL;
            }
        }

        // Place robots
        for (let i = 0; i < this.numRobots; i++) {
            const pos = this._findRandomEmptyCell(innerMin, innerMax);
            if (pos) {
                this.robots.push({ x: pos.x, y: pos.y, id: i, alive: true });
                this.map[pos.y][pos.x] = CELL.ROBOT;
            }
        }
        this.robotsAliveCount = this.robots.length;

        // Place player away from robots if possible (Chebyshev distance >= 2)
        const safePos = this._findRandomEmptyCell(innerMin, innerMax, (x, y) =>
            this.robots.every(r => Math.max(Math.abs(r.x - x), Math.abs(r.y - y)) >= 2)
        ) || this._findRandomEmptyCell(innerMin, innerMax);

        this.player = { x: safePos.x, y: safePos.y, alive: true };
        this.map[this.player.y][this.player.x] = CELL.PLAYER;

        if (skipCountdown) {
            this.gamePhase = 'playing';
            this.countdownValue = -1;
            this.countdownElapsed = 0;
            this.timeSinceLastPlayerMove = this.playerMoveInterval;
            this.timeSinceLastRobotMove = 0;
        } else {
            this.gamePhase = 'countdown';
            this.countdownValue = this.countdownStart;
            this.countdownElapsed = 0;
            this.timeSinceLastPlayerMove = 0;
            this.timeSinceLastRobotMove = 0;
        }

        return this.getState();
    }

    _findRandomEmptyCell(min, max, predicate = null) {
        if (max < min) return null;
        for (let attempt = 0; attempt < 400; attempt++) {
            const x = this.randInt(min, max);
            const y = this.randInt(min, max);
            if (this.map[y][x] === CELL.EMPTY && (!predicate || predicate(x, y))) {
                return { x, y };
            }
        }
        for (let y = min; y <= max; y++) {
            for (let x = min; x <= max; x++) {
                if (this.map[y][x] === CELL.EMPTY && (!predicate || predicate(x, y))) {
                    return { x, y };
                }
            }
        }
        return null;
    }

    queuePlayerMove(dx, dy) {
        if (this.gamePhase !== 'playing' || this.pendingPlayerMove) return false;
        if (dx === 0 && dy === 0) return false;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) return false;
        this.pendingPlayerMove = { dx, dy };
        return true;
    }

    queueMoveByKey(key) {
        const dir = keyToDirection(key);
        if (!dir) return false;
        return this.queuePlayerMove(dir.dx, dir.dy);
    }

    step(deltaTimeMs, { clamp = true } = {}) {
        if (this.gamePhase === 'idle' || this.gamePhase === 'over') {
            return this.getState();
        }

        const dt = clamp
            ? Math.max(0, Math.min(deltaTimeMs, MAX_DELTA_MS))
            : Math.max(0, deltaTimeMs);

        if (this.gamePhase === 'countdown') {
            this.countdownElapsed += dt;
            while (this.gamePhase === 'countdown' && this.countdownElapsed >= this.countdownStepMs) {
                this.countdownElapsed -= this.countdownStepMs;
                this.countdownValue--;
                if (this.countdownValue < 0) {
                    this.gamePhase = 'playing';
                    this.timeSinceLastPlayerMove = this.playerMoveInterval;
                    this.timeSinceLastRobotMove = 0;
                    this.countdownElapsed = 0;
                }
            }
            return this.getState();
        }

        if (this.gamePhase === 'playing') {
            this.timeSinceLastPlayerMove += dt;
            this.timeSinceLastRobotMove += dt;

            if (this.pendingPlayerMove && this.timeSinceLastPlayerMove >= this.playerMoveInterval) {
                const { dx, dy } = this.pendingPlayerMove;
                this.pendingPlayerMove = null;
                this.timeSinceLastPlayerMove = 0;
                this.attemptPlayerMove(dx, dy);
            }

            if (this.gamePhase === 'playing' && this.timeSinceLastRobotMove >= this.robotMoveInterval) {
                this.timeSinceLastRobotMove = 0;
                this.runRobotLogic();
            }
        }

        return this.getState();
    }

    attemptPlayerMove(dx, dy) {
        if (this.gamePhase !== 'playing' || !this.player.alive) return false;

        const newX = this.player.x + dx;
        const newY = this.player.y + dy;

        if (newX < 0 || newX >= this.gridSize || newY < 0 || newY >= this.gridSize) {
            return false;
        }

        const targetCell = this.map[newY][newX];
        if (targetCell === CELL.WALL) {
            return false;
        }

        this.map[this.player.y][this.player.x] = CELL.EMPTY;
        this.player.x = newX;
        this.player.y = newY;

        if (targetCell === CELL.ROBOT) {
            this.player.alive = false;
            this.outcome = 'loss';
            this.gamePhase = 'over';
            this.map[this.player.y][this.player.x] = CELL.ROBOT;
            const robotHit = this.robots.find(r => r.x === newX && r.y === newY && r.alive);
            if (robotHit) {
                robotHit.alive = false;
                this.robotsAliveCount--;
            }
            return false;
        }

        this.map[this.player.y][this.player.x] = CELL.PLAYER;
        if (this.robotsAliveCount === 0) {
            this.outcome = 'win';
            this.gamePhase = 'over';
        }
        return true;
    }

    runRobotLogic() {
        if (this.gamePhase !== 'playing') return;

        let playerCaughtThisTurn = false;

        for (let i = 0; i < this.robots.length; i++) {
            const robot = this.robots[i];
            if (!robot.alive) continue;

            const oldRx = robot.x;
            const oldRy = robot.y;
            this.map[oldRy][oldRx] = CELL.EMPTY;

            let rdx = 0;
            let rdy = 0;
            if (this.rng() < 0.5) {
                if (robot.x < this.player.x) rdx = 1;
                else if (robot.x > this.player.x) rdx = -1;
                else if (robot.y < this.player.y) rdy = 1;
                else if (robot.y > this.player.y) rdy = -1;
            } else {
                if (robot.y < this.player.y) rdy = 1;
                else if (robot.y > this.player.y) rdy = -1;
                else if (robot.x < this.player.x) rdx = 1;
                else if (robot.x > this.player.x) rdx = -1;
            }

            const newRx = robot.x + rdx;
            const newRy = robot.y + rdy;
            const inBounds = newRx >= 0 && newRx < this.gridSize && newRy >= 0 && newRy < this.gridSize;
            const targetCell = inBounds ? this.map[newRy][newRx] : CELL.WALL;

            if (targetCell === CELL.PLAYER) {
                playerCaughtThisTurn = true;
                this.player.alive = false;
                robot.x = newRx;
                robot.y = newRy;
                this.map[newRy][newRx] = CELL.ROBOT;
            } else if (targetCell === CELL.WALL) {
                robot.alive = false;
                this.robotsAliveCount--;
                if (inBounds) {
                    this.map[newRy][newRx] = CELL.RUBBLE;
                }
            } else if (targetCell === CELL.ROBOT) {
                robot.alive = false;
                this.robotsAliveCount--;
            } else if (targetCell === CELL.EMPTY || targetCell === CELL.RUBBLE) {
                robot.x = newRx;
                robot.y = newRy;
                this.map[newRy][newRx] = CELL.ROBOT;
            } else {
                this.map[oldRy][oldRx] = CELL.ROBOT;
            }
        }

        if (playerCaughtThisTurn || !this.player.alive) {
            this.outcome = 'loss';
            this.gamePhase = 'over';
        } else if (this.robotsAliveCount === 0) {
            this.outcome = 'win';
            this.gamePhase = 'over';
        }
    }

    getStatusText() {
        switch (this.gamePhase) {
            case 'idle':
                return "Click 'New Game' to Start!";
            case 'countdown':
                return 'Get Ready...';
            case 'playing':
                return `Robots Left: ${this.robotsAliveCount}`;
            case 'over':
                return this.outcome === 'win' ? 'You Win! 🎉' : 'Game Over! 😭';
            default:
                return '';
        }
    }

    getState() {
        return {
            gridSize: this.gridSize,
            map: this.map,
            robots: this.robots,
            player: this.player,
            gamePhase: this.gamePhase,
            outcome: this.outcome,
            countdownValue: this.countdownValue,
            robotsAliveCount: this.robotsAliveCount,
            statusText: this.getStatusText()
        };
    }
}
