/**
 * @file jsnakes-engine.js
 * @description Pure, DOM-independent game engine for JSnakes (Snakes & Cycles modes).
 */

export const CELL_SIZE = 20;
export const GRID_WIDTH = 30;
export const GRID_HEIGHT = 20;
export const CANVAS_WIDTH = GRID_WIDTH * CELL_SIZE;
export const CANVAS_HEIGHT = GRID_HEIGHT * CELL_SIZE;
export const CYCLES_VICTORY_GRACE_TICKS = 15;

export const DIR_UP = Object.freeze({ x: 0, y: -1, name: 'UP' });
export const DIR_DOWN = Object.freeze({ x: 0, y: 1, name: 'DOWN' });
export const DIR_LEFT = Object.freeze({ x: -1, y: 0, name: 'LEFT' });
export const DIR_RIGHT = Object.freeze({ x: 1, y: 0, name: 'RIGHT' });

export const DIRECTIONS = Object.freeze([DIR_UP, DIR_DOWN, DIR_LEFT, DIR_RIGHT]);
export const DIRECTION_BY_NAME = Object.freeze({
    UP: DIR_UP,
    DOWN: DIR_DOWN,
    LEFT: DIR_LEFT,
    RIGHT: DIR_RIGHT
});

export const PLAYER_COLOR = '#00FF00';
export const AI_COLORS = Object.freeze([
    '#FF0000', '#0000FF', '#FFFF00', '#FF00FF', '#00FFFF', '#FFA500', '#FFFFFF'
]);
export const FOOD_FALLBACK_COLOR = '#FF69B4';
export const HAPPY_FALLBACK_COLOR = '#FFA500';

export function generateSnakeSpriteSet(snakeNumber) {
    const parts = {};
    const prefix = `SNAKE${snakeNumber}`;
    const filePrefix = `s${snakeNumber}`;
    for (let i = 1; i <= 14; i++) {
        parts[`${prefix}${i}`] = `${filePrefix}${i}.gif`;
    }
    return parts;
}

export function generateDeadSpriteSet() {
    const parts = {};
    for (let i = 1; i <= 14; i++) {
        parts[`DEAD${i}`] = `dead${i}.gif`;
    }
    return parts;
}

export const PARSED_GAME_CONFIGS = Object.freeze({
    snakes: {
        imagePath: 'snakes/',
        sprites: {
            ...generateSnakeSpriteSet(1),
            ...generateSnakeSpriteSet(2),
            ...generateSnakeSpriteSet(3),
            ...generateSnakeSpriteSet(4),
            ...generateSnakeSpriteSet(5),
            ...generateSnakeSpriteSet(6),
            ...generateSnakeSpriteSet(7),
            ...generateSnakeSpriteSet(8),
            ...generateDeadSpriteSet(),
            FRUIT11: 'lime.gif',
            FRUIT21: 'cherries.gif',
            FRUIT31: 'plum.gif',
            FRUIT41: 'apple.gif',
            HAPPY1: 'happy1.gif',
            HAPPY2: 'happy2.gif',
            HAPPY3: 'happy3.gif',
            HAPPY4: 'happy4.gif'
        }
    },
    cycles: {
        imagePath: 'cycles/',
        sprites: {
            ...generateSnakeSpriteSet(1),
            ...generateSnakeSpriteSet(2),
            ...generateSnakeSpriteSet(3),
            ...generateSnakeSpriteSet(4),
            ...generateSnakeSpriteSet(5),
            ...generateSnakeSpriteSet(6),
            ...generateSnakeSpriteSet(7),
            ...generateSnakeSpriteSet(8),
            ...generateDeadSpriteSet()
        }
    }
});

export const FOOD_TYPES_SNAKES = Object.freeze([
    { name: 'Lime', points: 1, configFileKey: 'FRUIT11', spriteKey: 'food_lime' },
    { name: 'Cherries', points: 2, configFileKey: 'FRUIT21', spriteKey: 'food_cherries' },
    { name: 'Plum', points: 3, configFileKey: 'FRUIT31', spriteKey: 'food_plum' },
    { name: 'Apple', points: 4, configFileKey: 'FRUIT41', spriteKey: 'food_apple' }
]);

export const PART_TO_CONFIG_SUFFIX = Object.freeze({
    head_up: '1',
    head_left: '2',
    head_right: '3',
    head_down: '4',
    body_bend_se: '5',
    body_bend_sw: '6',
    body_bend_ne: '7',
    body_bend_nw: '8',
    body_horizontal: '9',
    body_vertical: '10',
    tail_up: '11',
    tail_left: '12',
    tail_right: '13',
    tail_down: '14'
});

export const GAME_SPRITE_PARTS = Object.freeze(Object.keys(PART_TO_CONFIG_SUFFIX));

export function getEntityConfigPrefix(entityId) {
    if (entityId === 'player') return 'SNAKE1';
    const aiNum = parseInt(String(entityId).replace('ai', ''), 10);
    return `SNAKE${aiNum + 1}`;
}

export function buildSpritePaths(theme, numAIOpponents) {
    const spritePaths = {};
    const activeConfig = theme === 'snakes' ? PARSED_GAME_CONFIGS.snakes : PARSED_GAME_CONFIGS.cycles;
    const basePath = activeConfig.imagePath;

    if (theme === 'snakes') {
        for (const fruit of FOOD_TYPES_SNAKES) {
            if (activeConfig.sprites[fruit.configFileKey]) {
                spritePaths[fruit.spriteKey] = basePath + activeConfig.sprites[fruit.configFileKey];
            }
        }
        for (const happyKey of ['HAPPY1', 'HAPPY2', 'HAPPY3', 'HAPPY4']) {
            if (activeConfig.sprites[happyKey]) {
                spritePaths[happyKey] = basePath + activeConfig.sprites[happyKey];
            }
        }
    }

    const entities = ['player'];
    const clampedAI = Math.max(0, Math.min(numAIOpponents, 7));
    for (let i = 0; i < clampedAI; i++) {
        entities.push(`ai${i + 1}`);
    }

    for (const entityId of entities) {
        const entityConfigPrefix = getEntityConfigPrefix(entityId);
        for (const partName of GAME_SPRITE_PARTS) {
            const configSuffix = PART_TO_CONFIG_SUFFIX[partName];
            const configSpriteKey = entityConfigPrefix + configSuffix;
            if (activeConfig.sprites[configSpriteKey]) {
                const filename = activeConfig.sprites[configSpriteKey];
                const gameSpriteMapKey = theme === 'cycles'
                    ? `${entityId}_cycle_${partName}`
                    : `${entityId}_${partName}`;
                spritePaths[gameSpriteMapKey] = basePath + filename;
            }
        }
    }

    for (const partName of GAME_SPRITE_PARTS) {
        const configSuffix = PART_TO_CONFIG_SUFFIX[partName];
        const deadKey = `DEAD${configSuffix}`;
        if (activeConfig.sprites[deadKey]) {
            spritePaths[`DEAD_${partName}`] = basePath + activeConfig.sprites[deadKey];
        } else if (theme === 'cycles' && PARSED_GAME_CONFIGS.snakes.sprites[deadKey]) {
            spritePaths[`DEAD_${partName}`] = PARSED_GAME_CONFIGS.snakes.imagePath + PARSED_GAME_CONFIGS.snakes.sprites[deadKey];
        }
    }

    return spritePaths;
}

export function getHeadColor(baseColor) {
    if (typeof baseColor === 'string' && baseColor.startsWith('#') && baseColor.length === 7) {
        const r = Math.min(255, parseInt(baseColor.slice(1, 3), 16) + 50);
        const g = Math.min(255, parseInt(baseColor.slice(3, 5), 16) + 50);
        const b = Math.min(255, parseInt(baseColor.slice(5, 7), 16) + 50);
        if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
            return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
        }
    }
    return baseColor;
}

export function getSegmentDirection(from, to) {
    if (to.x > from.x) return DIR_RIGHT;
    if (to.x < from.x) return DIR_LEFT;
    if (to.y > from.y) return DIR_DOWN;
    if (to.y < from.y) return DIR_UP;
    return DIR_RIGHT;
}

export function getBodySpriteName(currentSeg, prevSeg, nextSeg, spriteKeyPrefix) {
    const dirToPrev = getSegmentDirection(currentSeg, prevSeg);
    const dirFromNext = getSegmentDirection(nextSeg, currentSeg);
    if (dirToPrev.x !== dirFromNext.x && dirToPrev.y !== dirFromNext.y) {
        if ((dirToPrev === DIR_UP && dirFromNext === DIR_RIGHT) || (dirToPrev === DIR_LEFT && dirFromNext === DIR_DOWN)) {
            return `${spriteKeyPrefix}_body_bend_nw`;
        }
        if ((dirToPrev === DIR_UP && dirFromNext === DIR_LEFT) || (dirToPrev === DIR_RIGHT && dirFromNext === DIR_DOWN)) {
            return `${spriteKeyPrefix}_body_bend_ne`;
        }
        if ((dirToPrev === DIR_DOWN && dirFromNext === DIR_RIGHT) || (dirToPrev === DIR_LEFT && dirFromNext === DIR_UP)) {
            return `${spriteKeyPrefix}_body_bend_sw`;
        }
        if ((dirToPrev === DIR_DOWN && dirFromNext === DIR_LEFT) || (dirToPrev === DIR_RIGHT && dirFromNext === DIR_UP)) {
            return `${spriteKeyPrefix}_body_bend_se`;
        }
    }
    if (dirToPrev === DIR_UP || dirToPrev === DIR_DOWN) {
        return `${spriteKeyPrefix}_body_vertical`;
    }
    return `${spriteKeyPrefix}_body_horizontal`;
}

export function isSafeForAIMove(x, y, currentSnake, allSnakes, happyInstance, gridWidth = GRID_WIDTH, gridHeight = GRID_HEIGHT) {
    if (x < 0 || x >= gridWidth || y < 0 || y >= gridHeight) return false;

    for (const otherSnake of allSnakes) {
        if (otherSnake === currentSnake) {
            for (let i = 1; i < currentSnake.body.length; i++) {
                if (currentSnake.body[i].x === x && currentSnake.body[i].y === y) return false;
            }
        } else {
            if (otherSnake.body.some(segment => segment.x === x && segment.y === y)) return false;
        }
    }
    if (happyInstance && happyInstance.isActive && happyInstance.x === x && happyInstance.y === y) {
        return false;
    }
    return true;
}

export class Snake {
    constructor(startX, startY, startDir, color, isAI = false, id = 'player') {
        const head = { x: startX, y: startY };
        const tail = { x: startX - startDir.x, y: startY - startDir.y };
        this.body = [head, tail];
        this.direction = startDir;
        this.newDirection = startDir;
        this.color = color;
        this.isAI = isAI;
        this.id = id;
        this.alive = true;
        this.lengthScore = 2;
        this.isDisintegrating = false;
    }

    setDirection(dir) {
        if (!dir) return false;
        if (dir.x === -this.direction.x && dir.y === -this.direction.y) return false;
        this.newDirection = dir;
        return true;
    }

    move(theme) {
        if (!this.alive || this.isDisintegrating) return;

        this.direction = this.newDirection;
        const head = { x: this.body[0].x + this.direction.x, y: this.body[0].y + this.direction.y };
        this.body.unshift(head);

        if (theme === 'snakes') {
            if (this.body.length > this.lengthScore) {
                this.body.pop();
            }
        }
    }

    kill(theme) {
        this.alive = false;
        if (theme === 'cycles') {
            this.isDisintegrating = true;
        }
    }

    disintegrateSegment(theme) {
        if (this.isDisintegrating && theme === 'cycles' && this.body.length > 0) {
            this.body.pop();
            if (this.body.length === 0) {
                this.isDisintegrating = false;
            }
            return true;
        }
        return false;
    }

    checkSelfCollision(gridWidth, gridHeight, theme) {
        if (!this.alive) return false;
        const head = this.body[0];

        if (head.x < 0 || head.x >= gridWidth || head.y < 0 || head.y >= gridHeight) {
            this.kill(theme);
            return true;
        }
        for (let i = 1; i < this.body.length; i++) {
            if (head.x === this.body[i].x && head.y === this.body[i].y) {
                this.kill(theme);
                return true;
            }
        }
        return false;
    }

    aiMove(foodToTarget, allSnakes, happyTarget, theme, gridWidth = GRID_WIDTH, gridHeight = GRID_HEIGHT) {
        if (!this.alive || this.isDisintegrating) return;
        const head = this.body[0];

        const possibleMoves = DIRECTIONS.filter(move =>
            !(move.x === -this.direction.x && move.y === -this.direction.y)
        );

        const scoredMoves = possibleMoves.map(move => {
            const nextX = head.x + move.x;
            const nextY = head.y + move.y;
            let moveScore = 0;

            if (!isSafeForAIMove(nextX, nextY, this, allSnakes, happyTarget, gridWidth, gridHeight)) {
                moveScore = -Infinity;
            } else {
                if (theme === 'snakes' && foodToTarget && foodToTarget.x !== -1 && foodToTarget.y !== -1) {
                    const distFood = Math.abs(foodToTarget.x - nextX) + Math.abs(foodToTarget.y - nextY);
                    moveScore += (gridWidth + gridHeight - distFood) * 10;
                }
                if (theme === 'snakes' && happyTarget && happyTarget.isActive) {
                    const distHappy = Math.hypot(happyTarget.x - nextX, happyTarget.y - nextY);
                    if (distHappy < 4) {
                        moveScore -= (5 - distHappy) * 50;
                    } else {
                        moveScore += distHappy * 0.5;
                    }
                }
                if (move === this.direction) {
                    moveScore += 5;
                }
            }
            return { move, score: moveScore };
        });

        scoredMoves.sort((a, b) => b.score - a.score);

        if (scoredMoves.length > 0 && scoredMoves[0].score > -Infinity) {
            this.newDirection = scoredMoves[0].move;
        } else if (possibleMoves.length > 0) {
            const anySafeMove = possibleMoves.find(move =>
                isSafeForAIMove(head.x + move.x, head.y + move.y, this, allSnakes, happyTarget, gridWidth, gridHeight)
            );
            this.newDirection = anySafeMove || possibleMoves[0];
        } else {
            this.newDirection = this.direction;
        }
    }

    getRenderSegments(theme) {
        if (this.body.length === 0) return [];
        const spriteKeyBase = !this.alive
            ? 'DEAD'
            : (theme === 'cycles' ? `${this.id}_cycle` : this.id);

        const segments = [];
        const head = this.body[0];
        segments.push({
            x: head.x,
            y: head.y,
            isHead: true,
            spriteKey: `${spriteKeyBase}_head_${this.direction.name.toLowerCase()}`,
            fallbackColor: this.alive ? getHeadColor(this.color) : '#555555'
        });

        for (let i = 1; i < this.body.length; i++) {
            const segment = this.body[i];
            const prevSegment = this.body[i - 1];
            let spriteKey;
            if (i === this.body.length - 1) {
                const tailDirection = getSegmentDirection(segment, prevSegment);
                spriteKey = `${spriteKeyBase}_tail_${tailDirection.name.toLowerCase()}`;
            } else {
                const nextSegment = this.body[i + 1];
                spriteKey = getBodySpriteName(segment, prevSegment, nextSegment, spriteKeyBase);
            }
            segments.push({
                x: segment.x,
                y: segment.y,
                isHead: false,
                spriteKey,
                fallbackColor: this.alive ? this.color : '#444444'
            });
        }
        return segments;
    }
}

export class Food {
    constructor(foodDefinitions = FOOD_TYPES_SNAKES) {
        this.x = -1;
        this.y = -1;
        this.currentFoodDetails = null;
        this.foodDefinitions = foodDefinitions;
    }

    spawn(allEntities = [], gridWidth = GRID_WIDTH, gridHeight = GRID_HEIGHT, rng = Math.random) {
        const occupied = new Set();
        for (const entity of allEntities) {
            if (entity.body) {
                for (const seg of entity.body) {
                    occupied.add(`${seg.x},${seg.y}`);
                }
            } else if (entity.x !== undefined && entity.y !== undefined) {
                occupied.add(`${entity.x},${entity.y}`);
            }
        }

        const foodChoice = this.foodDefinitions[Math.floor(rng() * this.foodDefinitions.length)];

        // Fast random sampling first
        for (let attempts = 0; attempts < 100; attempts++) {
            const x = Math.floor(rng() * gridWidth);
            const y = Math.floor(rng() * gridHeight);
            if (!occupied.has(`${x},${y}`)) {
                this.currentFoodDetails = foodChoice;
                this.x = x;
                this.y = y;
                return true;
            }
        }

        // Deterministic fallback scan for nearly full boards
        const freeCells = [];
        for (let y = 0; y < gridHeight; y++) {
            for (let x = 0; x < gridWidth; x++) {
                if (!occupied.has(`${x},${y}`)) {
                    freeCells.push({ x, y });
                }
            }
        }

        if (freeCells.length > 0) {
            const chosen = freeCells[Math.floor(rng() * freeCells.length)];
            this.currentFoodDetails = foodChoice;
            this.x = chosen.x;
            this.y = chosen.y;
            return true;
        }

        this.x = -1;
        this.y = -1;
        this.currentFoodDetails = null;
        return false;
    }

    get points() {
        return this.currentFoodDetails ? this.currentFoodDetails.points : 0;
    }
}

export class Happy {
    constructor() {
        this.isActive = false;
        this.x = -1;
        this.y = -1;
        this.dx = 0;
        this.dy = 0;
        this.currentFrame = 0;
        this.spriteBaseNames = ['HAPPY1', 'HAPPY2', 'HAPPY3', 'HAPPY4'];
        this.animationCounter = 0;
        this.animationSpeed = 3;
        this.speed = 1;
    }

    spawn(occupiedCells, gridWidth = GRID_WIDTH, gridHeight = GRID_HEIGHT, rng = Math.random) {
        let newPos = null;
        let onOccupied = false;
        let attempts = 0;
        do {
            onOccupied = false;
            newPos = {
                x: Math.floor(rng() * gridWidth),
                y: Math.floor(rng() * gridHeight)
            };
            if (occupiedCells.has(`${newPos.x},${newPos.y}`)) {
                onOccupied = true;
            }
            attempts++;
        } while (onOccupied && attempts < 200);

        if (!onOccupied && newPos) {
            this.x = newPos.x;
            this.y = newPos.y;
            this.dx = (rng() < 0.5 ? 1 : -1) * this.speed;
            this.dy = (rng() < 0.5 ? 1 : -1) * this.speed;
            this.isActive = true;
            return true;
        }
        this.isActive = false;
        return false;
    }

    get currentSpriteKey() {
        return this.spriteBaseNames[this.currentFrame];
    }

    move(gridWidth = GRID_WIDTH, gridHeight = GRID_HEIGHT) {
        if (!this.isActive) return;

        // Bounce off arena boundaries BEFORE moving so Happy never leaves [0, gridWidth-1] x [0, gridHeight-1]
        if (this.x + this.dx < 0 || this.x + this.dx >= gridWidth) {
            this.dx *= -1;
        }
        if (this.y + this.dy < 0 || this.y + this.dy >= gridHeight) {
            this.dy *= -1;
        }

        this.x = Math.max(0, Math.min(gridWidth - 1, this.x + this.dx));
        this.y = Math.max(0, Math.min(gridHeight - 1, this.y + this.dy));

        this.animationCounter++;
        if (this.animationCounter >= this.animationSpeed) {
            this.currentFrame = (this.currentFrame + 1) % this.spriteBaseNames.length;
            this.animationCounter = 0;
        }
    }

    checkCollisions(allLiveSnakes, theme, gridWidth = GRID_WIDTH, gridHeight = GRID_HEIGHT) {
        if (!this.isActive) return null;

        for (const snake of allLiveSnakes) {
            if (!snake.alive || snake.body.length === 0) continue;

            if (this.x === snake.body[0].x && this.y === snake.body[0].y) {
                snake.kill(theme);
                this.dx *= -1;
                this.dy *= -1;
                return { type: 'head_zap', snake };
            }

            for (let i = 1; i < snake.body.length; i++) {
                const segment = snake.body[i];
                if (this.x === segment.x && this.y === segment.y) {
                    // Bounce cleanly back along incoming diagonal and invert heading
                    const prevX = this.x - this.dx;
                    const prevY = this.y - this.dy;
                    const segPrev = snake.body[i - 1];
                    const isHorizontalSegment = segPrev && segPrev.y === segment.y;
                    if (isHorizontalSegment) {
                        this.dy *= -1;
                    } else {
                        this.dx *= -1;
                    }
                    this.x = Math.max(0, Math.min(gridWidth - 1, prevX));
                    this.y = Math.max(0, Math.min(gridHeight - 1, prevY));
                    return { type: 'body_bounce', snake };
                }
            }
        }
        return null;
    }
}

export class JSnakesEngine {
    constructor(options = {}) {
        this.gridWidth = options.gridWidth ?? GRID_WIDTH;
        this.gridHeight = options.gridHeight ?? GRID_HEIGHT;
        this.theme = options.theme ?? 'snakes';
        this.numAIOpponents = options.numAIOpponents ?? 3;
        this.addHappy = Boolean(options.addHappy);
        this.rng = options.rng ?? Math.random;

        this.playerSnake = null;
        this.aiSnakes = [];
        this.currentFood = null;
        this.happyEnemy = null;
        this.score = 0;
        this.survivalTicks = 0;
        this.gameOver = false;
        this.playerWon = false;
        this.gameRunning = false;
        this.victoryPending = false;
        this.victoryGraceTicks = 0;
        this.boardCleared = false;
        this.message = 'Select options and press Start!';
        this.tickCount = 0;
    }

    get playerTrailLength() {
        return this.playerSnake ? this.playerSnake.body.length : 0;
    }

    getOccupiedCells() {
        const occupied = new Set();
        if (this.playerSnake) {
            for (const seg of this.playerSnake.body) occupied.add(`${seg.x},${seg.y}`);
        }
        for (const s of this.aiSnakes) {
            for (const seg of s.body) occupied.add(`${seg.x},${seg.y}`);
        }
        return occupied;
    }

    getAllEntities() {
        const entities = [];
        if (this.playerSnake) entities.push(this.playerSnake);
        entities.push(...this.aiSnakes);
        if (this.happyEnemy && this.happyEnemy.isActive) entities.push(this.happyEnemy);
        return entities;
    }

    _pickSafeSpawn(occupied) {
        const margin = 2;
        const maxX = Math.max(margin + 1, this.gridWidth - margin);
        const maxY = Math.max(margin + 1, this.gridHeight - margin);
        for (let attempt = 0; attempt < 150; attempt++) {
            const startX = Math.floor(this.rng() * (maxX - margin)) + margin;
            const startY = Math.floor(this.rng() * (maxY - margin)) + margin;
            const startDir = DIRECTIONS[Math.floor(this.rng() * DIRECTIONS.length)];
            const tailX = startX - startDir.x;
            const tailY = startY - startDir.y;
            const ahead1X = startX + startDir.x;
            const ahead1Y = startY + startDir.y;
            const ahead2X = startX + startDir.x * 2;
            const ahead2Y = startY + startDir.y * 2;

            const inBounds = (x, y) => x >= 0 && x < this.gridWidth && y >= 0 && y < this.gridHeight;
            if (
                inBounds(tailX, tailY) &&
                inBounds(ahead1X, ahead1Y) &&
                inBounds(ahead2X, ahead2Y) &&
                !occupied.has(`${startX},${startY}`) &&
                !occupied.has(`${tailX},${tailY}`) &&
                !occupied.has(`${ahead1X},${ahead1Y}`)
            ) {
                return { startX, startY, startDir, tailX, tailY };
            }
        }
        return null;
    }

    start(options = {}) {
        if (options.theme !== undefined) this.theme = options.theme;
        if (options.numAIOpponents !== undefined) this.numAIOpponents = Math.max(0, Math.min(7, Number(options.numAIOpponents) || 0));
        if (options.addHappy !== undefined) this.addHappy = Boolean(options.addHappy);

        this.gameOver = false;
        this.playerWon = false;
        this.gameRunning = true;
        this.victoryPending = false;
        this.victoryGraceTicks = 0;
        this.boardCleared = false;
        this.score = 0;
        this.survivalTicks = 0;
        this.tickCount = 0;
        this.message = 'Game On!';

        const occupiedOnStart = new Set();

        const pSpawn = this._pickSafeSpawn(occupiedOnStart) || {
            startX: Math.min(5, this.gridWidth - 3),
            startY: Math.floor(this.gridHeight / 2),
            startDir: DIR_RIGHT,
            tailX: Math.min(5, this.gridWidth - 3) - 1,
            tailY: Math.floor(this.gridHeight / 2)
        };
        occupiedOnStart.add(`${pSpawn.startX},${pSpawn.startY}`);
        occupiedOnStart.add(`${pSpawn.tailX},${pSpawn.tailY}`);
        this.playerSnake = new Snake(pSpawn.startX, pSpawn.startY, pSpawn.startDir, PLAYER_COLOR, false, 'player');

        this.aiSnakes = [];
        for (let i = 0; i < this.numAIOpponents; i++) {
            const aiSpawn = this._pickSafeSpawn(occupiedOnStart);
            if (aiSpawn) {
                occupiedOnStart.add(`${aiSpawn.startX},${aiSpawn.startY}`);
                occupiedOnStart.add(`${aiSpawn.tailX},${aiSpawn.tailY}`);
                this.aiSnakes.push(
                    new Snake(aiSpawn.startX, aiSpawn.startY, aiSpawn.startDir, AI_COLORS[i % AI_COLORS.length], true, `ai${i + 1}`)
                );
            }
        }

        if (this.theme === 'snakes') {
            this.currentFood = new Food();
            this.currentFood.spawn(this.getAllEntities(), this.gridWidth, this.gridHeight, this.rng);
            if (this.addHappy) {
                this.happyEnemy = new Happy();
                this.happyEnemy.spawn(this.getOccupiedCells(), this.gridWidth, this.gridHeight, this.rng);
            } else {
                this.happyEnemy = null;
            }
        } else {
            this.currentFood = null;
            this.happyEnemy = null;
        }
    }

    setPlayerDirection(dirOrName) {
        if (!this.playerSnake || !this.playerSnake.alive || this.playerSnake.isDisintegrating || this.gameOver || !this.gameRunning || this.victoryPending) {
            return false;
        }
        const dir = typeof dirOrName === 'string' ? DIRECTION_BY_NAME[dirOrName.toUpperCase()] : dirOrName;
        return this.playerSnake.setDirection(dir);
    }

    step() {
        const events = [];
        if (!this.gameRunning || this.gameOver || !this.playerSnake) {
            return {
                events,
                gameOver: this.gameOver,
                playerWon: this.playerWon,
                score: this.score,
                survivalTicks: this.survivalTicks,
                victoryPending: this.victoryPending,
                message: this.message
            };
        }

        this.tickCount++;
        const allSnakesThisTurn = [this.playerSnake, ...this.aiSnakes];

        // Cycles victory grace period: let eliminated AI trails finish disintegrating before popping modal
        if (this.victoryPending) {
            if (this.theme === 'cycles') {
                for (const snake of allSnakesThisTurn) {
                    if (snake.isDisintegrating) {
                        snake.disintegrateSegment(this.theme);
                    }
                }
            }
            this.victoryGraceTicks++;
            const anyDisintegrating = this.aiSnakes.some(ai => ai.isDisintegrating && ai.body.length > 0);
            if (!anyDisintegrating || this.victoryGraceTicks >= CYCLES_VICTORY_GRACE_TICKS) {
                this.gameOver = true;
                this.playerWon = true;
                this.gameRunning = false;
                this.victoryPending = false;
                this.message = 'You are the last one standing! VICTORY!';
                events.push({ type: 'victory' });
            }
            return {
                events,
                gameOver: this.gameOver,
                playerWon: this.playerWon,
                score: this.score,
                survivalTicks: this.survivalTicks,
                victoryPending: this.victoryPending,
                message: this.message
            };
        }

        // 0. Handle Cycle Disintegration
        if (this.theme === 'cycles') {
            for (const snake of allSnakesThisTurn) {
                if (snake.isDisintegrating) {
                    snake.disintegrateSegment(this.theme);
                }
            }
        }

        // 1. Move live entities
        if (this.playerSnake.alive && !this.playerSnake.isDisintegrating) {
            this.playerSnake.move(this.theme);
        }
        for (const ai of this.aiSnakes) {
            if (ai.alive && !ai.isDisintegrating) {
                ai.aiMove(this.currentFood, allSnakesThisTurn, this.happyEnemy, this.theme, this.gridWidth, this.gridHeight);
                ai.move(this.theme);
            }
        }

        if (this.happyEnemy && this.happyEnemy.isActive) {
            this.happyEnemy.move(this.gridWidth, this.gridHeight);
            const liveSnakes = allSnakesThisTurn.filter(s => s.alive && !s.isDisintegrating);
            const happyEvent = this.happyEnemy.checkCollisions(liveSnakes, this.theme, this.gridWidth, this.gridHeight);
            if (happyEvent) {
                events.push(happyEvent);
                if (happyEvent.type === 'head_zap') {
                    this.message = `${happyEvent.snake.id.toUpperCase()} zapped by Happy!`;
                    if (happyEvent.snake === this.playerSnake) {
                        this.gameOver = true;
                    }
                }
            }
        }

        // 2. Food eating & self/wall collisions
        for (const snake of allSnakesThisTurn) {
            if (!snake.alive || snake.isDisintegrating) continue;
            const head = snake.body[0];

            if (
                this.theme === 'snakes' &&
                this.currentFood &&
                this.currentFood.currentFoodDetails &&
                head.x === this.currentFood.x &&
                head.y === this.currentFood.y
            ) {
                const points = this.currentFood.points;
                const fruitName = this.currentFood.currentFoodDetails.name;
                snake.lengthScore++;
                if (snake === this.playerSnake) {
                    this.score += points;
                }
                events.push({ type: 'food_eaten', snakeId: snake.id, fruit: fruitName, points });
                const spawned = this.currentFood.spawn(this.getAllEntities(), this.gridWidth, this.gridHeight, this.rng);
                if (!spawned) {
                    this.boardCleared = true;
                }
            }

            if (snake.checkSelfCollision(this.gridWidth, this.gridHeight, this.theme)) {
                events.push({ type: 'self_or_wall_crash', snakeId: snake.id });
                if (this.message === 'Game On!' || snake === this.playerSnake) {
                    this.message = `${snake.id.toUpperCase()} crashed!`;
                }
                if (snake === this.playerSnake) {
                    this.gameOver = true;
                }
            }
        }

        // 3. Inter-snake collisions
        for (const snakeA of allSnakesThisTurn) {
            if (!snakeA.alive || snakeA.isDisintegrating) continue;
            const headA = snakeA.body[0];

            for (const snakeB of allSnakesThisTurn) {
                if (snakeA === snakeB) continue;
                if (snakeB.body.length === 0) continue;

                // Head-on collision with another live snake
                if (snakeB.alive && !snakeB.isDisintegrating && headA.x === snakeB.body[0].x && headA.y === snakeB.body[0].y) {
                    snakeA.kill(this.theme);
                    snakeB.kill(this.theme);
                    this.message = `Head-on: ${snakeA.id.toUpperCase()} & ${snakeB.id.toUpperCase()}`;
                    events.push({ type: 'head_on', snakeA: snakeA.id, snakeB: snakeB.id });
                    if (snakeA === this.playerSnake || snakeB === this.playerSnake) {
                        this.gameOver = true;
                    }
                    break;
                }

                // Head hits body/trail of another snake
                const startIdx = (snakeB.alive && !snakeB.isDisintegrating) ? 1 : 0;
                for (let k = startIdx; k < snakeB.body.length; k++) {
                    if (headA.x === snakeB.body[k].x && headA.y === snakeB.body[k].y) {
                        snakeA.kill(this.theme);
                        this.message = `${snakeA.id.toUpperCase()} hit ${snakeB.id.toUpperCase()}'s trail!`;
                        events.push({ type: 'trail_hit', snakeA: snakeA.id, snakeB: snakeB.id });
                        if (snakeA === this.playerSnake) {
                            this.gameOver = true;
                        }
                        break;
                    }
                }
                if (!snakeA.alive) break;
            }
        }

        // 4. Game over / Victory evaluation
        const stillAlivePlayer = this.playerSnake.alive && !this.playerSnake.isDisintegrating;
        const stillAliveAIs = this.aiSnakes.filter(ai => ai.alive && !ai.isDisintegrating).length;

        if (stillAlivePlayer && this.theme === 'cycles') {
            this.survivalTicks++;
        }

        if (!stillAlivePlayer) {
            this.gameOver = true;
            this.playerWon = false;
            this.gameRunning = false;
            if (this.message === 'Game On!') {
                this.message = 'You were eliminated!';
            }
        } else if (this.theme === 'snakes' && this.boardCleared) {
            this.gameOver = true;
            this.playerWon = true;
            this.gameRunning = false;
            this.message = 'Board Cleared! You Win!';
            events.push({ type: 'board_cleared' }, { type: 'victory' });
        } else if (stillAliveAIs === 0 && this.numAIOpponents > 0) {
            const anyDisintegrating = this.theme === 'cycles' && this.aiSnakes.some(ai => ai.isDisintegrating && ai.body.length > 0);
            if (anyDisintegrating) {
                this.victoryPending = true;
                this.victoryGraceTicks = 0;
                this.message = 'All rivals eliminated! Finishing disintegration...';
                events.push({ type: 'victory_pending' });
            } else {
                this.gameOver = true;
                this.playerWon = true;
                this.gameRunning = false;
                this.message = 'You are the last one standing! VICTORY!';
                events.push({ type: 'victory' });
            }
        }

        return {
            events,
            gameOver: this.gameOver,
            playerWon: this.playerWon,
            score: this.score,
            survivalTicks: this.survivalTicks,
            victoryPending: this.victoryPending,
            message: this.message
        };
    }
}
