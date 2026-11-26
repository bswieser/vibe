/**
 * @file SnakeChase/snakechase-engine.js
 * @description Pure headless game engine for Multi-Snake Showdown (SnakeChase).
 * Zero DOM dependencies; supports deterministic seeded RNG for unit testing.
 */

export const GRID_SIZE = 40;
export const SEGMENT_SIZE = 10;
export const CANVAS_SIZE = GRID_SIZE * SEGMENT_SIZE;
export const GAME_SPEED_MS = 100;
export const INITIAL_SNAKE_LENGTH = 3;
export const NUM_AI_SNAKES = 3;
export const MAX_FRUITS = 5;

export const DIRECTIONS = ['up', 'down', 'left', 'right'];

export const OPPOSITE_DIRECTIONS = Object.freeze({
    up: 'down',
    down: 'up',
    left: 'right',
    right: 'left'
});

export const COLORS = Object.freeze({
    HUMAN_SNAKE: '#00FF00',
    AI_SNAKE_1: '#FF0000',
    AI_SNAKE_2: '#0000FF',
    AI_SNAKE_3: '#FFFF00',
    FRUIT: '#FF8C00',
    DEAD_FOOD: '#8B4513',
    BACKGROUND: '#000000',
    WALL: '#555555',
    HEAD: '#FFFFFF',
    GRID_STROKE: '#333333'
});

const AI_COLORS = [COLORS.AI_SNAKE_1, COLORS.AI_SNAKE_2, COLORS.AI_SNAKE_3];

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

export function isCollision(p1, p2) {
    return p1.x === p2.x && p1.y === p2.y;
}

export function isInsideGrid(pos, gridSize = GRID_SIZE) {
    return pos.x >= 0 && pos.x < gridSize && pos.y >= 0 && pos.y < gridSize;
}

export function stepPosition(pos, direction) {
    switch (direction) {
        case 'up': return { x: pos.x, y: pos.y - 1 };
        case 'down': return { x: pos.x, y: pos.y + 1 };
        case 'left': return { x: pos.x - 1, y: pos.y };
        case 'right': return { x: pos.x + 1, y: pos.y };
        default: return { x: pos.x, y: pos.y };
    }
}

export function isValidTurn(currentDirection, newDirection) {
    if (!DIRECTIONS.includes(newDirection)) return false;
    return newDirection !== OPPOSITE_DIRECTIONS[currentDirection];
}

export function keyToDirection(key) {
    if (!key) return null;
    switch (key) {
        case 'ArrowUp':
        case 'w':
        case 'W':
            return 'up';
        case 'ArrowDown':
        case 's':
        case 'S':
            return 'down';
        case 'ArrowLeft':
        case 'a':
        case 'A':
            return 'left';
        case 'ArrowRight':
        case 'd':
        case 'D':
            return 'right';
        default:
            return null;
    }
}

export class Snake {
    constructor(id, color, isHuman, startSegments, initialDirection) {
        this.id = id;
        this.color = color;
        this.isHuman = isHuman;
        this.segments = startSegments.map(seg => ({ x: seg.x, y: seg.y }));
        this.direction = initialDirection;
        this.isDead = false;
        this.growPending = 0;
        this.eatenCount = 0;
    }

    getHead() {
        return this.segments[0];
    }

    getTail() {
        return this.segments[this.segments.length - 1];
    }

    getNextHeadPosition(direction = this.direction) {
        return stepPosition(this.getHead(), direction);
    }

    move() {
        if (this.isDead) return;
        const nextHead = this.getNextHeadPosition();
        this.segments.unshift(nextHead);
        if (this.growPending > 0) {
            this.growPending--;
        } else {
            this.segments.pop();
        }
    }

    grow(amount = 1) {
        this.growPending += amount;
        this.eatenCount += amount;
    }

    turn(newDirection) {
        if (newDirection !== this.direction && isValidTurn(this.direction, newDirection)) {
            this.direction = newDirection;
            return true;
        }
        return false;
    }
}

function buildStraightBody(head, direction, length) {
    const backDir = OPPOSITE_DIRECTIONS[direction];
    const segments = [{ x: head.x, y: head.y }];
    let cur = head;
    for (let i = 1; i < length; i++) {
        cur = stepPosition(cur, backDir);
        segments.push(cur);
    }
    return segments;
}

export class SnakeChaseEngine {
    constructor(options = {}) {
        this.gridSize = options.gridSize ?? GRID_SIZE;
        this.numAiSnakes = options.numAiSnakes ?? NUM_AI_SNAKES;
        this.maxFruits = options.maxFruits ?? MAX_FRUITS;
        this.initialLength = options.initialLength ?? INITIAL_SNAKE_LENGTH;
        this.rng = options.rng ?? createRng(options.seed);

        this.snakes = [];
        this.humanSnake = null;
        this.fruits = [];
        this.deadFood = [];
        this.score = 0;
        this.status = 'playing'; // 'playing' | 'won' | 'lost'
        this.gameOver = false;
        this.message = '';
        this.humanInputBuffer = null;
        this.tickCount = 0;

        if (options.autoInit !== false) {
            this.reset();
        }
    }

    randInt(min, maxInclusive) {
        return Math.floor(this.rng() * (maxInclusive - min + 1)) + min;
    }

    getRandomGridPosition() {
        return {
            x: Math.floor(this.rng() * this.gridSize),
            y: Math.floor(this.rng() * this.gridSize)
        };
    }

    reset() {
        this.snakes = [];
        this.fruits = [];
        this.deadFood = [];
        this.gameOver = false;
        this.status = 'playing';
        this.message = '';
        this.humanInputBuffer = null;
        this.tickCount = 0;

        // Create Human Snake facing right
        const humanStartX = Math.max(this.initialLength, Math.floor(this.gridSize / 4));
        const humanStartY = Math.floor(this.gridSize / 2);
        const humanSegments = buildStraightBody({ x: humanStartX, y: humanStartY }, 'right', this.initialLength);
        this.humanSnake = new Snake('human', COLORS.HUMAN_SNAKE, true, humanSegments, 'right');
        this.snakes.push(this.humanSnake);

        // Create AI Snakes safely inside the arena with body behind initial heading
        const margin = Math.max(2, this.initialLength);
        const minCoord = Math.min(margin, Math.floor(this.gridSize / 2));
        const maxCoord = Math.max(minCoord, this.gridSize - 1 - margin);

        for (let i = 0; i < this.numAiSnakes; i++) {
            let placed = null;
            for (let attempt = 0; attempt < 200; attempt++) {
                const startPos = {
                    x: this.randInt(minCoord, maxCoord),
                    y: this.randInt(minCoord, maxCoord)
                };
                const dir = DIRECTIONS[Math.floor(this.rng() * DIRECTIONS.length)];
                const tempSegments = buildStraightBody(startPos, dir, this.initialLength);

                const allInBounds = tempSegments.every(seg => isInsideGrid(seg, this.gridSize));
                if (!allInBounds) continue;

                const collides = this.snakes.some(existing =>
                    existing.segments.some(eSeg =>
                        tempSegments.some(nSeg => isCollision(eSeg, nSeg))
                    )
                );
                if (!collides) {
                    placed = { segments: tempSegments, direction: dir };
                    break;
                }
            }

            if (placed) {
                const aiSnake = new Snake(
                    `ai-${i + 1}`,
                    AI_COLORS[i % AI_COLORS.length],
                    false,
                    placed.segments,
                    placed.direction
                );
                this.snakes.push(aiSnake);
            }
        }

        this.score = this.humanSnake.segments.length;
        this.spawnFruit();
        return this.getState();
    }

    queueHumanDirection(newDirection) {
        if (this.gameOver || !this.humanSnake || this.humanSnake.isDead) return false;
        if (!isValidTurn(this.humanSnake.direction, newDirection)) return false;
        this.humanInputBuffer = newDirection;
        return true;
    }

    queueHumanKey(key) {
        const dir = keyToDirection(key);
        if (!dir) return false;
        return this.queueHumanDirection(dir);
    }

    isCellOccupied(pos) {
        for (const snake of this.snakes) {
            for (const segment of snake.segments) {
                if (isCollision(pos, segment)) return true;
            }
        }
        for (const fruit of this.fruits) {
            if (isCollision(pos, fruit)) return true;
        }
        for (const food of this.deadFood) {
            if (isCollision(pos, food)) return true;
        }
        return false;
    }

    spawnFruit() {
        for (let attempts = 0; attempts < 200; attempts++) {
            const pos = this.getRandomGridPosition();
            if (!this.isCellOccupied(pos)) {
                const fruit = { x: pos.x, y: pos.y, color: COLORS.FRUIT };
                this.fruits.push(fruit);
                return fruit;
            }
        }
        // Fallback scan for any free cell on crowded grids
        for (let y = 0; y < this.gridSize; y++) {
            for (let x = 0; x < this.gridSize; x++) {
                const pos = { x, y };
                if (!this.isCellOccupied(pos)) {
                    const fruit = { x, y, color: COLORS.FRUIT };
                    this.fruits.push(fruit);
                    return fruit;
                }
            }
        }
        return null;
    }

    isDirectionSafeForAi(aiSnake, dir) {
        if (!isValidTurn(aiSnake.direction, dir)) return false;
        const head = aiSnake.getHead();
        const nextPos = stepPosition(head, dir);

        if (!isInsideGrid(nextPos, this.gridSize)) return false;

        // Self-collision check
        for (let i = 1; i < aiSnake.segments.length; i++) {
            if (isCollision(nextPos, aiSnake.segments[i])) {
                return false;
            }
        }

        // Other snakes check
        for (const other of this.snakes) {
            if (other.id === aiSnake.id || other.isDead) continue;
            for (let i = 0; i < other.segments.length; i++) {
                if (isCollision(nextPos, other.segments[i])) {
                    const isOtherTail = other.segments.length >= 2 && i === other.segments.length - 1;
                    if (isOtherTail && aiSnake.segments.length > other.segments.length) {
                        return true;
                    }
                    return false;
                }
            }
        }
        return true;
    }

    decideAiDirection(aiSnake) {
        if (aiSnake.isDead) return aiSnake.direction;

        const head = aiSnake.getHead();
        let target = null;
        let closestDistance = Infinity;

        for (const fruit of this.fruits) {
            const dist = Math.abs(head.x - fruit.x) + Math.abs(head.y - fruit.y);
            if (dist < closestDistance) {
                closestDistance = dist;
                target = fruit;
            }
        }
        for (const food of this.deadFood) {
            const dist = Math.abs(head.x - food.x) + Math.abs(head.y - food.y);
            if (dist < closestDistance) {
                closestDistance = dist;
                target = food;
            }
        }

        const candidateOrder = [];
        if (target) {
            const dx = target.x - head.x;
            const dy = target.y - head.y;
            const horiz = dx > 0 ? 'right' : (dx < 0 ? 'left' : null);
            const vert = dy > 0 ? 'down' : (dy < 0 ? 'up' : null);

            if (Math.abs(dx) >= Math.abs(dy)) {
                if (horiz) candidateOrder.push(horiz);
                if (vert) candidateOrder.push(vert);
            } else {
                if (vert) candidateOrder.push(vert);
                if (horiz) candidateOrder.push(horiz);
            }
        }

        // Remaining valid (non-reverse) directions shuffled (includes continuing straight)
        const remaining = DIRECTIONS.filter(d =>
            !candidateOrder.includes(d) && isValidTurn(aiSnake.direction, d)
        );
        for (let i = remaining.length - 1; i > 0; i--) {
            const j = Math.floor(this.rng() * (i + 1));
            [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
        }
        candidateOrder.push(...remaining);

        for (const dir of candidateOrder) {
            if (this.isDirectionSafeForAi(aiSnake, dir)) {
                aiSnake.turn(dir);
                return dir;
            }
        }
        return aiSnake.direction;
    }

    tick() {
        if (this.gameOver) return this.getState();

        this.tickCount++;
        const hadAiAtTickStart = this.snakes.some(s => !s.isHuman && !s.isDead);

        // 1. Apply buffered human input
        if (this.humanInputBuffer) {
            this.humanSnake.turn(this.humanInputBuffer);
            this.humanInputBuffer = null;
        }

        // 2. AI chooses direction before moving (prevents blind tick-1 deaths)
        for (const snake of this.snakes) {
            if (!snake.isHuman && !snake.isDead) {
                this.decideAiDirection(snake);
            }
        }

        // 3. Move all alive snakes simultaneously
        for (const snake of this.snakes) {
            snake.move();
        }

        // 4. Evaluate fatal collisions simultaneously against active snakes snapshot
        const aliveBeforeCollisions = this.snakes.filter(s => !s.isDead);
        const dyingIds = new Set();
        const tailEatGrowth = new Map();

        for (const snake of aliveBeforeCollisions) {
            const head = snake.getHead();

            // 4a. Wall collision
            if (!isInsideGrid(head, this.gridSize)) {
                dyingIds.add(snake.id);
                continue;
            }

            // 4b. Self collision
            let hitSelf = false;
            for (let i = 1; i < snake.segments.length; i++) {
                if (isCollision(head, snake.segments[i])) {
                    hitSelf = true;
                    break;
                }
            }
            if (hitSelf) {
                dyingIds.add(snake.id);
                continue;
            }

            // 4c. Other snake collisions
            for (const other of aliveBeforeCollisions) {
                if (other.id === snake.id) continue;

                // Head-on-head: both snakes die
                if (isCollision(head, other.getHead())) {
                    dyingIds.add(snake.id);
                    dyingIds.add(other.id);
                    continue;
                }

                // Head-on-tail: strictly larger snake eats smaller snake; otherwise attacker dies
                const otherTailIndex = other.segments.length - 1;
                if (otherTailIndex >= 1 && isCollision(head, other.segments[otherTailIndex])) {
                    if (snake.segments.length > other.segments.length) {
                        dyingIds.add(other.id);
                        tailEatGrowth.set(snake.id, (tailEatGrowth.get(snake.id) || 0) + 1);
                    } else {
                        dyingIds.add(snake.id);
                    }
                    continue;
                }

                // Head-on-body (excluding head at 0 and tail at length-1)
                for (let i = 1; i < otherTailIndex; i++) {
                    if (isCollision(head, other.segments[i])) {
                        dyingIds.add(snake.id);
                        break;
                    }
                }
            }
        }

        // Apply deaths
        for (const snake of aliveBeforeCollisions) {
            if (dyingIds.has(snake.id)) {
                snake.isDead = true;
            }
        }

        // Apply tail-eating growth for surviving snakes
        for (const snake of aliveBeforeCollisions) {
            if (!snake.isDead && tailEatGrowth.has(snake.id)) {
                snake.grow(tailEatGrowth.get(snake.id));
            }
        }

        // 5. Food consumption (fruits & deadFood) for surviving snakes
        for (const snake of aliveBeforeCollisions) {
            if (snake.isDead) continue;
            const head = snake.getHead();

            const fruitIdx = this.fruits.findIndex(f => isCollision(head, f));
            if (fruitIdx !== -1) {
                snake.grow();
                this.fruits.splice(fruitIdx, 1);
            }

            const deadIdx = this.deadFood.findIndex(f => isCollision(head, f));
            if (deadIdx !== -1) {
                snake.grow();
                this.deadFood.splice(deadIdx, 1);
            }
        }

        // 6. Convert newly dead snakes' in-bounds segments into deadFood
        const newlyDead = this.snakes.filter(s => s.isDead && s.segments.length > 0);
        for (const deadSnake of newlyDead) {
            for (const segment of deadSnake.segments) {
                if (!isInsideGrid(segment, this.gridSize)) continue;
                const alreadyExists = this.deadFood.some(f => isCollision(f, segment));
                if (!alreadyExists) {
                    this.deadFood.push({ x: segment.x, y: segment.y, color: COLORS.DEAD_FOOD });
                }
            }
            deadSnake.segments = [];
        }
        this.snakes = this.snakes.filter(s => !s.isDead);

        // 7. Replenish fruit
        if (this.fruits.length < this.maxFruits) {
            this.spawnFruit();
        }

        // 8. Sync human score (current length + pending growth if still alive)
        this.score = this.humanSnake && !this.humanSnake.isDead
            ? this.humanSnake.segments.length
            : this.score;

        // 9. Win / Lose evaluation
        if (this.humanSnake.isDead) {
            this.gameOver = true;
            this.status = 'lost';
            this.message = 'Game Over! You died.';
        } else if (hadAiAtTickStart && this.snakes.length === 1 && this.snakes[0].isHuman) {
            this.gameOver = true;
            this.status = 'won';
            this.message = `You won! Your score: ${this.score}`;
        }

        return this.getState();
    }

    getState() {
        return {
            snakes: this.snakes,
            humanSnake: this.humanSnake,
            fruits: this.fruits,
            deadFood: this.deadFood,
            score: this.score,
            status: this.status,
            gameOver: this.gameOver,
            message: this.message,
            tickCount: this.tickCount,
            aiAliveCount: this.snakes.filter(s => !s.isHuman && !s.isDead).length
        };
    }
}
