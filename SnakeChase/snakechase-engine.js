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
    AI_SNAKE_4: '#00FFFF',
    FRUIT: '#FF8C00',
    DEAD_FOOD: '#8B4513',
    BACKGROUND: '#000000',
    WALL: '#555555',
    HEAD: '#FFFFFF',
    GRID_STROKE: '#333333'
});

const AI_COLORS = [COLORS.AI_SNAKE_1, COLORS.AI_SNAKE_2, COLORS.AI_SNAKE_3, COLORS.AI_SNAKE_4];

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
        this.lastTickEvents = {
            humanAteFruit: false,
            humanAteDeadFood: false,
            anyAteFood: false,
            tailBites: 0,
            humanTailBite: false,
            aiDiedCount: 0,
            humanDied: false
        };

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
        this.lastTickEvents = {
            humanAteFruit: false,
            humanAteDeadFood: false,
            anyAteFood: false,
            tailBites: 0,
            humanTailBite: false,
            aiDiedCount: 0,
            humanDied: false
        };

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

    _cellKey(x, y) {
        return y * this.gridSize + x;
    }

    _getPostMoveTail(snake) {
        if (snake.segments.length < 2) return null;
        return snake.growPending > 0
            ? snake.segments[snake.segments.length - 1]
            : snake.segments[snake.segments.length - 2];
    }

    _isTailBiteMove(aiSnake, nextPos) {
        for (const other of this.snakes) {
            if (other.id === aiSnake.id || other.isDead) continue;
            if (aiSnake.segments.length <= other.segments.length) continue;
            const postTail = this._getPostMoveTail(other);
            if (postTail && isCollision(nextPos, postTail)) {
                return true;
            }
        }
        return false;
    }

    isDirectionSafeForAi(aiSnake, dir) {
        if (!isValidTurn(aiSnake.direction, dir)) return false;
        const head = aiSnake.getHead();
        const nextPos = stepPosition(head, dir);

        if (!isInsideGrid(nextPos, this.gridSize)) return false;

        // Self-collision check (tail vacates if not growing and length > 2)
        const selfSolidEnd =
            aiSnake.growPending > 0 || aiSnake.segments.length <= 2
                ? aiSnake.segments.length
                : aiSnake.segments.length - 1;
        for (let i = 1; i < selfSolidEnd; i++) {
            if (isCollision(nextPos, aiSnake.segments[i])) {
                return false;
            }
        }

        // Other snakes check (respecting post-move body & tail-bite rule)
        for (const other of this.snakes) {
            if (other.id === aiSnake.id || other.isDead) continue;
            const otherSolidEnd =
                other.growPending > 0 || other.segments.length <= 1
                    ? other.segments.length
                    : other.segments.length - 1;
            const postTailIdx = otherSolidEnd - 1;

            for (let i = 0; i < otherSolidEnd; i++) {
                if (isCollision(nextPos, other.segments[i])) {
                    const isOtherTail = other.segments.length >= 2 && i === postTailIdx;
                    if (isOtherTail && aiSnake.segments.length > other.segments.length) {
                        return true;
                    }
                    return false;
                }
            }
        }
        return true;
    }

    /**
     * Bounded BFS flood-fill counting reachable open cells from startPos (up to maxCells).
     * Helps AI avoid tight pockets and dead ends.
     */
    countReachableCells(startPos, aiSnake, maxCells = 30) {
        if (!isInsideGrid(startPos, this.gridSize)) return 0;

        const blocked = new Set();
        const selfSolidEnd =
            aiSnake.growPending > 0 || aiSnake.segments.length <= 2
                ? aiSnake.segments.length
                : aiSnake.segments.length - 1;
        for (let i = 0; i < selfSolidEnd; i++) {
            const seg = aiSnake.segments[i];
            if (isInsideGrid(seg, this.gridSize)) {
                blocked.add(this._cellKey(seg.x, seg.y));
            }
        }

        for (const other of this.snakes) {
            if (other.id === aiSnake.id || other.isDead) continue;
            const otherSolidEnd =
                other.growPending > 0 || other.segments.length <= 1
                    ? other.segments.length
                    : other.segments.length - 1;
            for (let i = 0; i < otherSolidEnd; i++) {
                const seg = other.segments[i];
                if (isInsideGrid(seg, this.gridSize)) {
                    blocked.add(this._cellKey(seg.x, seg.y));
                }
            }
        }

        const startKey = this._cellKey(startPos.x, startPos.y);
        // Allow starting cell if it was a valid tail-bite cell
        blocked.delete(startKey);

        const visited = new Set([startKey]);
        const queue = [startPos];
        let qIdx = 0;

        while (qIdx < queue.length && visited.size < maxCells) {
            const cur = queue[qIdx++];
            for (let d = 0; d < 4; d++) {
                const next = stepPosition(cur, DIRECTIONS[d]);
                if (!isInsideGrid(next, this.gridSize)) continue;
                const key = this._cellKey(next.x, next.y);
                if (visited.has(key) || blocked.has(key)) continue;
                visited.add(key);
                if (visited.size >= maxCells) break;
                queue.push(next);
            }
        }

        return visited.size;
    }

    _getOtherNextHeadSets(aiSnake) {
        const projectedHeads = new Set();
        const possibleHeads = new Set();

        for (const other of this.snakes) {
            if (other.id === aiSnake.id || other.isDead) continue;
            const proj = other.getNextHeadPosition(other.direction);
            if (isInsideGrid(proj, this.gridSize)) {
                const pKey = this._cellKey(proj.x, proj.y);
                projectedHeads.add(pKey);
                possibleHeads.add(pKey);
            }
            for (const d of DIRECTIONS) {
                if (!isValidTurn(other.direction, d)) continue;
                const cand = stepPosition(other.getHead(), d);
                if (isInsideGrid(cand, this.gridSize)) {
                    possibleHeads.add(this._cellKey(cand.x, cand.y));
                }
            }
        }
        return { projectedHeads, possibleHeads };
    }

    decideAiDirection(aiSnake) {
        if (aiSnake.isDead) return aiSnake.direction;

        const safeDirs = DIRECTIONS.filter(d => this.isDirectionSafeForAi(aiSnake, d));
        if (safeDirs.length === 0) {
            return aiSnake.direction;
        }

        const head = aiSnake.getHead();
        const { projectedHeads, possibleHeads } = this._getOtherNextHeadSets(aiSnake);

        // Gather attractive targets: fruits, dead-food scraps, and huntable shorter snake tails
        const targets = [];
        for (const fruit of this.fruits) {
            targets.push({ x: fruit.x, y: fruit.y, weight: 1.0, bonus: 65 });
        }
        for (const food of this.deadFood) {
            targets.push({ x: food.x, y: food.y, weight: 1.0, bonus: 60 });
        }
        for (const other of this.snakes) {
            if (other.id === aiSnake.id || other.isDead) continue;
            if (aiSnake.segments.length > other.segments.length) {
                const postTail = this._getPostMoveTail(other);
                if (postTail && isInsideGrid(postTail, this.gridSize)) {
                    targets.push({ x: postTail.x, y: postTail.y, weight: 0.9, bonus: 180 });
                }
            }
        }

        const floodCap = 30;
        const minSafeSpace = Math.min(floodCap, Math.max(aiSnake.segments.length + 3, 10));

        let bestDir = safeDirs[0];
        let bestScore = -Infinity;

        for (const dir of safeDirs) {
            const nextPos = stepPosition(head, dir);
            const nextKey = this._cellKey(nextPos.x, nextPos.y);
            const reachable = this.countReachableCells(nextPos, aiSnake, floodCap);
            const hitsProjected = projectedHeads.has(nextKey);
            const hitsPossible = possibleHeads.has(nextKey);
            const tailBite = this._isTailBiteMove(aiSnake, nextPos);

            let score = 0;

            // 1. Strongly avoid stepping into another snake's immediate next-head cell
            if (hitsProjected) {
                score -= 10000;
            } else if (hitsPossible && !tailBite) {
                score -= 2500;
            }

            // 2. Bounded flood-fill dead-end avoidance
            if (reachable < minSafeSpace) {
                score -= 5000 - reachable * 120;
            }
            score += reachable * 5;

            // 3. Opportunistic tail-bite attack when space permits
            if (tailBite && reachable >= Math.min(10, aiSnake.segments.length)) {
                score += 200;
            }

            // 4. Contest closest fruit, dead food, or huntable tail
            if (targets.length > 0) {
                let bestDistScore = -Infinity;
                for (const t of targets) {
                    const dist = Math.abs(nextPos.x - t.x) + Math.abs(nextPos.y - t.y);
                    const val = dist === 0 ? t.bonus : -(dist * 8 * t.weight);
                    if (val > bestDistScore) {
                        bestDistScore = val;
                    }
                }
                score += bestDistScore;
            }

            // 5. Mild interior preference on ties + deterministic tie-break
            if (
                nextPos.x === 0 ||
                nextPos.y === 0 ||
                nextPos.x === this.gridSize - 1 ||
                nextPos.y === this.gridSize - 1
            ) {
                score -= 1.5;
            }
            score += this.rng() * 0.25;

            if (score > bestScore) {
                bestScore = score;
                bestDir = dir;
            }
        }

        aiSnake.turn(bestDir);
        return bestDir;
    }

    tick() {
        if (this.gameOver) return this.getState();

        this.tickCount++;
        const events = {
            humanAteFruit: false,
            humanAteDeadFood: false,
            anyAteFood: false,
            tailBites: 0,
            humanTailBite: false,
            aiDiedCount: 0,
            humanDied: false
        };
        this.lastTickEvents = events;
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
                if (snake.isHuman) events.humanDied = true;
                else events.aiDiedCount++;
            }
        }

        // Apply tail-eating growth for surviving snakes
        for (const snake of aliveBeforeCollisions) {
            if (!snake.isDead && tailEatGrowth.has(snake.id)) {
                const count = tailEatGrowth.get(snake.id);
                snake.grow(count);
                events.tailBites += count;
                if (snake.isHuman) events.humanTailBite = true;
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
                events.anyAteFood = true;
                if (snake.isHuman) events.humanAteFruit = true;
            }

            const deadIdx = this.deadFood.findIndex(f => isCollision(head, f));
            if (deadIdx !== -1) {
                snake.grow();
                this.deadFood.splice(deadIdx, 1);
                events.anyAteFood = true;
                if (snake.isHuman) events.humanAteDeadFood = true;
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
            aiAliveCount: this.snakes.filter(s => !s.isHuman && !s.isDead).length,
            lastTickEvents: this.lastTickEvents
        };
    }
}
