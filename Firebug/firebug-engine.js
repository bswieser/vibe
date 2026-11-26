/**
 * @file Firebug/firebug-engine.js
 * @description Pure headless game logic, state, and constants for Firebug Maze Game.
 * Zero DOM dependencies — importable directly by both index.html and Node.js unit tests.
 */

export const CELL_SIZE = 30;
export const MAZE_WIDTH_CELLS = 22;
export const MAZE_HEIGHT_CELLS = 15;

// Maze cell types
export const EMPTY = 0;
export const WALL = 1;
export const GAS_CAN = 2;
export const DROPPED_GAS = 3;
export const EXIT = 4;

export const PLAYER_START_CHAR = 'S';
export const EXIT_CHAR = 'E';

// Gameplay constants
export const MAX_FIRE_INTENSITY = 3;
export const MAX_WALL_HEALTH = 5;
export const GAS_CAN_SCORE = 5;
export const WALL_BURN_SCORE = 10;
export const LEVEL_COMPLETE_BONUS = 50;

// Timing constants (ms / seconds)
export const INITIAL_GAME_TIME = 120;
export const FUSE_START_DELAY = 2000;
export const FUSE_SPEED = 250;
export const FIRE_LOGIC_INTERVAL = 200;

/**
 * Canonical 22x15 maze layout (normalized from original firebug1.htm where rows 1-13
 * were 21-22 chars wide and truncated at column 20, hiding two exits and the right border).
 */
export const INITIAL_MAZE_LAYOUT = [
    '1111111111111111111111',
    '1S00020011002001102001',
    '1001110011011100110001',
    '10012000000021100001E1',
    '1001011100111011110101',
    '1000002110021100001001',
    '1111110011100111011111',
    '1E00011000112000000021',
    '1001011111101111111101',
    '1201000000000000200101',
    '1001111100111011110101',
    '1000200112011010000001',
    '1011100111011101111101',
    '12000000000000000200E1',
    '1111111111111111111111'
];

const CARDINAL_DIRS = [
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 }
];

/**
 * Parses an ASCII maze layout array into a 2D cell grid, exit coordinates, and player start.
 * @param {string[]} layout
 */
export function parseMaze(layout = INITIAL_MAZE_LAYOUT) {
    const height = layout.length;
    const width = layout[0]?.length || 0;
    const maze = [];
    const exits = [];
    let playerStartX = 1;
    let playerStartY = 1;
    let startFound = false;

    for (let r = 0; r < height; r++) {
        maze[r] = [];
        const rowStr = layout[r] || '';
        for (let c = 0; c < width; c++) {
            const char = rowStr[c];
            if (char === PLAYER_START_CHAR && !startFound) {
                maze[r][c] = EMPTY;
                playerStartX = c;
                playerStartY = r;
                startFound = true;
            } else if (char === EXIT_CHAR) {
                maze[r][c] = EXIT;
                exits.push({ x: c, y: r });
            } else {
                const parsed = Number.parseInt(char, 10);
                maze[r][c] = Number.isNaN(parsed) ? EMPTY : parsed;
            }
        }
    }

    if (!startFound && height > 0 && width > 0) {
        if (maze[playerStartY]?.[playerStartX] === WALL) {
            outer: for (let r = 0; r < height; r++) {
                for (let c = 0; c < width; c++) {
                    if (maze[r][c] === EMPTY) {
                        playerStartX = c;
                        playerStartY = r;
                        break outer;
                    }
                }
            }
        }
    }

    return {
        maze,
        exits,
        startPos: { x: playerStartX, y: playerStartY },
        width,
        height
    };
}

export class FirebugGame {
    /**
     * @param {string[]} [layout]
     */
    constructor(layout = INITIAL_MAZE_LAYOUT) {
        this.layout = layout;
        this.width = layout[0]?.length || MAZE_WIDTH_CELLS;
        this.height = layout.length || MAZE_HEIGHT_CELLS;
        this.maze = [];
        this.exits = [];
        this.player = null;
        this.score = 0;
        this.timeLeft = INITIAL_GAME_TIME;
        this.gasCarried = 0;
        this.currentLevel = 1;
        this.playerPath = [];
        this.fuseHeadIndex = -1;
        this.fuseActive = false;
        this.fuseDone = false;
        this.fuseDelayElapsed = false;
        this.activeFireEffects = [];
        /** @type {'idle' | 'playing' | 'exiting' | 'level_complete' | 'game_over'} */
        this.status = 'idle';
        this.gameOverReason = null;
    }

    get gameRunning() {
        return this.status === 'playing';
    }

    get isExiting() {
        return this.status === 'exiting' && Boolean(this.player?.isExiting);
    }

    startNewGame() {
        this.score = 0;
        this.timeLeft = INITIAL_GAME_TIME;
        this.gasCarried = 0;
        this.currentLevel = 1;
        return this.startLevel();
    }

    startLevel() {
        const parsed = parseMaze(this.layout);
        this.maze = parsed.maze;
        this.exits = parsed.exits;
        this.width = parsed.width;
        this.height = parsed.height;
        this.player = { x: parsed.startPos.x, y: parsed.startPos.y, isExiting: false };
        this.playerPath = [{ x: this.player.x, y: this.player.y }];
        this.fuseHeadIndex = -1;
        this.fuseActive = false;
        this.fuseDone = false;
        this.fuseDelayElapsed = false;
        this.activeFireEffects = [];
        this.status = 'playing';
        this.gameOverReason = null;
        return this.player;
    }

    advanceToNextLevel() {
        this.timeLeft = INITIAL_GAME_TIME;
        return this.startLevel();
    }

    /**
     * Attempts to move the player by (dx, dy) one cell.
     */
    movePlayer(dx, dy) {
        if (this.status !== 'playing' || !this.player || this.player.isExiting) {
            return { moved: false, pickedGas: false, reachedExit: false };
        }

        const newX = this.player.x + dx;
        const newY = this.player.y + dy;

        if (
            newX < 0 || newX >= this.width ||
            newY < 0 || newY >= this.height ||
            this.maze[newY][newX] === WALL
        ) {
            return { moved: false, pickedGas: false, reachedExit: false };
        }

        this.player.x = newX;
        this.player.y = newY;

        const lastPathPos = this.playerPath[this.playerPath.length - 1];
        if (!lastPathPos || lastPathPos.x !== newX || lastPathPos.y !== newY) {
            this.playerPath.push({ x: newX, y: newY });
        }

        // If the start delay already elapsed while the player was still at spawn, ignite fuse now.
        if (this.fuseDelayElapsed && !this.fuseActive && !this.fuseDone && this.playerPath.length > 1) {
            this._activateFuse();
        }

        let pickedGas = false;
        let reachedExit = false;

        if (this.maze[newY][newX] === GAS_CAN) {
            this.maze[newY][newX] = EMPTY;
            this.gasCarried++;
            this.score += GAS_CAN_SCORE;
            pickedGas = true;
        } else if (this.maze[newY][newX] === EXIT) {
            this._initiateExit();
            reachedExit = true;
        }

        return { moved: true, pickedGas, reachedExit };
    }

    /**
     * Drops one unit of carried gas onto the player's current EMPTY cell.
     */
    dropGas() {
        if (this.status !== 'playing' || !this.player || this.player.isExiting) {
            return false;
        }
        if (this.gasCarried > 0 && this.maze[this.player.y][this.player.x] === EMPTY) {
            this.maze[this.player.y][this.player.x] = DROPPED_GAS;
            this.gasCarried--;
            return true;
        }
        return false;
    }

    /**
     * Called when FUSE_START_DELAY has elapsed.
     */
    triggerFuseStartDelay() {
        if (this.status !== 'playing' && this.status !== 'exiting') {
            return false;
        }
        this.fuseDelayElapsed = true;
        if (!this.fuseActive && !this.fuseDone && this.playerPath.length > 1) {
            this._activateFuse();
            return true;
        }
        return this.fuseActive;
    }

    _activateFuse() {
        this.fuseActive = true;
        if (this.fuseHeadIndex === -1) {
            this.fuseHeadIndex = 0;
        }
        const startPos = this.playerPath[this.fuseHeadIndex];
        if (startPos && this.maze[startPos.y][startPos.x] === DROPPED_GAS) {
            this.igniteGasRecursive(startPos.x, startPos.y);
        }
    }

    _initiateExit() {
        if (!this.player || this.player.isExiting) return;
        this.player.isExiting = true;
        this.status = 'exiting';
        // If player reached exit before fuse delay expired, ignite fuse immediately to burn dropped gas.
        if (!this.fuseActive && !this.fuseDone) {
            if (this.playerPath.length > 1) {
                this._activateFuse();
            } else {
                this.fuseDone = true;
            }
        }
    }

    /**
     * Advances the fuse by one step along playerPath.
     */
    stepFuse() {
        if ((this.status !== 'playing' && this.status !== 'exiting') || !this.player) {
            this.fuseActive = false;
            return { event: 'inactive' };
        }
        if (!this.fuseActive || this.fuseDone || this.fuseHeadIndex === -1) {
            return { event: 'inactive' };
        }

        if (this.fuseHeadIndex < this.playerPath.length - 1) {
            this.fuseHeadIndex++;
        } else {
            // Already at end of path
            if (this.player.isExiting) {
                this.fuseActive = false;
                this.fuseDone = true;
                return { event: 'fuse_done' };
            }
        }

        if (this.fuseHeadIndex >= this.playerPath.length) {
            this.fuseActive = false;
            this.fuseDone = true;
            return { event: 'fuse_done' };
        }

        const headPos = this.playerPath[this.fuseHeadIndex];

        // Check if fuse caught player (only while not safely exiting)
        if (headPos.x === this.player.x && headPos.y === this.player.y && !this.player.isExiting) {
            this.endGame('Fuse caught you!');
            return { event: 'caught_player', headPos };
        }

        let ignited = false;
        if (this.maze[headPos.y][headPos.x] === DROPPED_GAS) {
            ignited = this.igniteGasRecursive(headPos.x, headPos.y) > 0;
        }

        // During exit burnout, stop the fuse once it reaches the end of the player's path
        if (this.player.isExiting && this.fuseHeadIndex >= this.playerPath.length - 1) {
            this.fuseActive = false;
            this.fuseDone = true;
            return { event: 'fuse_done', headPos, ignited };
        }

        return { event: 'moved', headPos, ignited };
    }

    /**
     * Flood-fills orthogonally adjacent DROPPED_GAS cells into active gas_fire effects.
     * @returns {number} Number of gas cells ignited.
     */
    igniteGasRecursive(startX, startY) {
        const queue = [{ x: startX, y: startY }];
        const visited = new Set([`${startX},${startY}`]);
        let ignitedCount = 0;

        while (queue.length > 0) {
            const curr = queue.shift();
            if (
                this.maze[curr.y][curr.x] === DROPPED_GAS &&
                !this._hasEffect(curr.x, curr.y, 'gas_fire')
            ) {
                this.maze[curr.y][curr.x] = EMPTY;
                this.activeFireEffects.push({
                    x: curr.x,
                    y: curr.y,
                    type: 'gas_fire',
                    value: MAX_FIRE_INTENSITY,
                    maxValue: MAX_FIRE_INTENSITY
                });
                ignitedCount++;

                for (const dir of CARDINAL_DIRS) {
                    const nx = curr.x + dir.dx;
                    const ny = curr.y + dir.dy;
                    const key = `${nx},${ny}`;
                    if (
                        nx >= 0 && nx < this.width &&
                        ny >= 0 && ny < this.height &&
                        this.maze[ny][nx] === DROPPED_GAS &&
                        !visited.has(key)
                    ) {
                        visited.add(key);
                        queue.push({ x: nx, y: ny });
                    }
                }
            }
        }
        return ignitedCount;
    }

    _hasEffect(x, y, type, plannedList = []) {
        return (
            this.activeFireEffects.some(ef => ef.x === x && ef.y === y && ef.type === type) ||
            plannedList.some(pl => pl.x === x && pl.y === y && pl.type === type)
        );
    }

    /**
     * Runs one fire tick: decays flames, spreads fire to adjacent walls & gas,
     * awards wall-burn score, and checks for post-exit burnout completion.
     */
    stepFireLogic() {
        if (this.status !== 'playing' && this.status !== 'exiting') {
            return { event: 'inactive', wallsBurned: 0 };
        }

        const newEffectsToAdd = [];
        const effectsToRemove = [];
        let wallsBurned = 0;

        for (const effect of [...this.activeFireEffects]) {
            if (effect.type === 'gas_fire') {
                effect.value--;
                if (effect.value <= 0) {
                    effectsToRemove.push(effect);
                } else {
                    this._spreadFrom(effect.x, effect.y, newEffectsToAdd);
                }
            } else if (effect.type === 'wall_fire') {
                effect.value--;
                if (effect.value <= 0) {
                    if (this.maze[effect.y][effect.x] === WALL) {
                        this.maze[effect.y][effect.x] = EMPTY;
                        this.score += WALL_BURN_SCORE;
                        wallsBurned++;
                    }
                    effectsToRemove.push(effect);
                } else {
                    this._spreadFrom(effect.x, effect.y, newEffectsToAdd);
                }
            }
        }

        this.activeFireEffects = this.activeFireEffects.filter(eff => !effectsToRemove.includes(eff));

        for (const newEff of newEffectsToAdd) {
            if (!this._hasEffect(newEff.x, newEff.y, newEff.type)) {
                this.activeFireEffects.push(newEff);
            }
        }

        if (this.status === 'exiting' && this.player?.isExiting) {
            if (this.activeFireEffects.length === 0 && this.fuseDone) {
                this.player.isExiting = false;
                this.score += LEVEL_COMPLETE_BONUS;
                const completedLevel = this.currentLevel;
                this.currentLevel++;
                this.status = 'level_complete';
                return {
                    event: 'level_complete',
                    completedLevel,
                    score: this.score,
                    wallsBurned
                };
            }
        }

        return {
            event: 'tick',
            activeCount: this.activeFireEffects.length,
            wallsBurned
        };
    }

    _spreadFrom(x, y, newEffectsToAdd) {
        for (const dir of CARDINAL_DIRS) {
            const nx = x + dir.dx;
            const ny = y + dir.dy;
            if (nx >= 0 && nx < this.width && ny >= 0 && ny < this.height) {
                if (this.maze[ny][nx] === WALL && !this._hasEffect(nx, ny, 'wall_fire', newEffectsToAdd)) {
                    newEffectsToAdd.push({
                        x: nx,
                        y: ny,
                        type: 'wall_fire',
                        value: MAX_WALL_HEALTH,
                        maxValue: MAX_WALL_HEALTH
                    });
                } else if (this.maze[ny][nx] === DROPPED_GAS && !this._hasEffect(nx, ny, 'gas_fire', newEffectsToAdd)) {
                    this.maze[ny][nx] = EMPTY;
                    newEffectsToAdd.push({
                        x: nx,
                        y: ny,
                        type: 'gas_fire',
                        value: MAX_FIRE_INTENSITY,
                        maxValue: MAX_FIRE_INTENSITY
                    });
                }
            }
        }
    }

    /**
     * Decrements the 1-second level countdown while actively playing.
     */
    tickTimer() {
        if (this.status !== 'playing') {
            return { event: 'inactive', timeLeft: this.timeLeft };
        }
        this.timeLeft = Math.max(0, this.timeLeft - 1);
        if (this.timeLeft <= 0) {
            this.endGame("Time's up!");
            return { event: 'timeout', timeLeft: 0 };
        }
        return { event: 'tick', timeLeft: this.timeLeft };
    }

    endGame(reason) {
        this.status = 'game_over';
        this.gameOverReason = reason;
        this.fuseActive = false;
        if (this.player) {
            this.player.isExiting = false;
        }
    }
}
