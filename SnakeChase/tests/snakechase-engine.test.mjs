import test from 'node:test';
import assert from 'node:assert/strict';
import {
    COLORS,
    GRID_SIZE,
    INITIAL_SNAKE_LENGTH,
    MAX_FRUITS,
    NUM_AI_SNAKES,
    Snake,
    SnakeChaseEngine,
    isInsideGrid,
    keyToDirection,
    stepPosition
} from '../snakechase-engine.js';

test('initialization spawns human + 3 AI snakes safely inside bounds with valid headings', () => {
    for (let seed = 1; seed <= 25; seed++) {
        const engine = new SnakeChaseEngine({ seed });
        assert.equal(engine.snakes.length, 1 + NUM_AI_SNAKES);
        assert.equal(engine.score, INITIAL_SNAKE_LENGTH);
        assert.equal(engine.gameOver, false);
        assert.equal(engine.status, 'playing');
        assert.equal(engine.fruits.length, 1);

        const occupied = new Set();
        for (const snake of engine.snakes) {
            assert.equal(snake.segments.length, INITIAL_SNAKE_LENGTH);
            // Next head position must not be its own neck (fixes original AI spawn self-collision bug)
            const nextHead = snake.getNextHeadPosition();
            assert.notDeepEqual(nextHead, snake.segments[1], `Snake ${snake.id} faces its own neck`);
            assert.ok(isInsideGrid(nextHead, engine.gridSize), `Snake ${snake.id} faces immediate wall`);

            for (const seg of snake.segments) {
                assert.ok(isInsideGrid(seg, engine.gridSize), `Segment out of bounds for ${snake.id}`);
                const key = `${seg.x},${seg.y}`;
                assert.equal(occupied.has(key), false, `Overlapping spawn at ${key}`);
                occupied.add(key);
            }
        }
    }
});

test('keyToDirection supports Arrow keys and case-insensitive WASD', () => {
    assert.equal(keyToDirection('ArrowUp'), 'up');
    assert.equal(keyToDirection('w'), 'up');
    assert.equal(keyToDirection('W'), 'up');
    assert.equal(keyToDirection('ArrowDown'), 'down');
    assert.equal(keyToDirection('s'), 'down');
    assert.equal(keyToDirection('S'), 'down');
    assert.equal(keyToDirection('ArrowLeft'), 'left');
    assert.equal(keyToDirection('a'), 'left');
    assert.equal(keyToDirection('A'), 'left');
    assert.equal(keyToDirection('ArrowRight'), 'right');
    assert.equal(keyToDirection('d'), 'right');
    assert.equal(keyToDirection('D'), 'right');
    assert.equal(keyToDirection('x'), null);
});

test('human input buffer prevents immediate 180-degree reversal and applies valid turn on tick', () => {
    const engine = new SnakeChaseEngine({ seed: 42, numAiSnakes: 0 });
    const startHead = { ...engine.humanSnake.getHead() };
    assert.equal(engine.humanSnake.direction, 'right');

    // Reversing left should be rejected
    assert.equal(engine.queueHumanDirection('left'), false);
    // Turning up should be accepted
    assert.equal(engine.queueHumanDirection('up'), true);
    // Reversing left afterward should not clobber the valid buffered turn
    assert.equal(engine.queueHumanDirection('left'), false);

    engine.tick();
    assert.equal(engine.humanSnake.direction, 'up');
    assert.deepEqual(engine.humanSnake.getHead(), { x: startHead.x, y: startHead.y - 1 });
});

test('eating fruit grows snake, increments score, removes fruit, and replenishes up to MAX_FRUITS', () => {
    const engine = new SnakeChaseEngine({ seed: 7, numAiSnakes: 0 });
    const head = engine.humanSnake.getHead();
    engine.fruits = [{ x: head.x + 1, y: head.y, color: COLORS.FRUIT }];

    engine.tick(); // eats fruit, growPending = 1
    assert.equal(engine.humanSnake.growPending, 1);

    engine.tick(); // tail kept -> length increases from 3 to 4
    assert.equal(engine.humanSnake.segments.length, 4);
    assert.equal(engine.score, 4);

    for (let i = 0; i < 10; i++) {
        engine.tick();
        if (engine.gameOver) break;
    }
    assert.ok(engine.fruits.length <= MAX_FRUITS);
});

test('wall collision kills snake and never drops out-of-bounds dead food', () => {
    const engine = new SnakeChaseEngine({ seed: 11, numAiSnakes: 1, autoInit: false });
    engine.humanSnake = new Snake('human', COLORS.HUMAN_SNAKE, true, [
        { x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }
    ], 'right');
    const wallAi = new Snake('ai-1', COLORS.AI_SNAKE_1, false, [
        { x: GRID_SIZE - 1, y: 5 }, { x: GRID_SIZE - 2, y: 5 }, { x: GRID_SIZE - 3, y: 5 }
    ], 'right');
    // Force AI to move straight into right wall by overriding decideAiDirection
    engine.decideAiDirection = () => 'right';
    engine.snakes = [engine.humanSnake, wallAi];
    engine.fruits = [];

    engine.tick();
    assert.equal(wallAi.isDead, true);
    assert.equal(engine.status, 'won');
    assert.equal(engine.gameOver, true);
    assert.equal(engine.score, 3);
    assert.match(engine.message, /You won! Your score: 3/);
    // All deadFood must be strictly inside the grid (the off-grid head at x=40 is excluded)
    assert.equal(engine.deadFood.length, 2);
    for (const food of engine.deadFood) {
        assert.ok(isInsideGrid(food, engine.gridSize));
    }
});

test('head-on-tail eating works when attacker is strictly longer, and kills equal/shorter attacker', () => {
    // Case 1: Longer human eats smaller AI tail
    const engine = new SnakeChaseEngine({ seed: 3, numAiSnakes: 0, autoInit: false });
    engine.humanSnake = new Snake('human', COLORS.HUMAN_SNAKE, true, [
        { x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }, { x: 7, y: 10 }
    ], 'right');
    const smallAi = new Snake('ai-1', COLORS.AI_SNAKE_1, false, [
        { x: 13, y: 10 }, { x: 12, y: 10 }, { x: 11, y: 10 }
    ], 'right');
    // After move: human head -> (11,10); smallAi moves right so tail -> (12,10).
    // Let's position smallAi moving right from (12,10),(11,10),(10,10) -> wait, place smallAi at (12,9),(12,10),(11,10) moving up:
    // After move: smallAi segments = (12,8), (12,9), (12,10) -> tail is (12,10). Human at (11,10) moving right -> head (12,10) hits tail!
    engine.humanSnake = new Snake('human', COLORS.HUMAN_SNAKE, true, [
        { x: 11, y: 10 }, { x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }
    ], 'right');
    smallAi.segments = [{ x: 12, y: 9 }, { x: 12, y: 10 }, { x: 12, y: 11 }];
    smallAi.direction = 'up';
    engine.decideAiDirection = () => 'up';
    engine.snakes = [engine.humanSnake, smallAi];

    engine.tick();
    assert.equal(smallAi.isDead, true, 'Smaller AI should die when its tail is bitten');
    assert.equal(engine.humanSnake.isDead, false, 'Longer human should survive');
    assert.equal(engine.humanSnake.growPending, 1, 'Eating tail should grow attacker');
    assert.equal(engine.status, 'won');

    // Case 2: Equal-length attacker dies on tail collision
    const engine2 = new SnakeChaseEngine({ seed: 3, numAiSnakes: 0, autoInit: false });
    engine2.humanSnake = new Snake('human', COLORS.HUMAN_SNAKE, true, [
        { x: 11, y: 10 }, { x: 10, y: 10 }, { x: 9, y: 10 }
    ], 'right');
    const equalAi = new Snake('ai-1', COLORS.AI_SNAKE_1, false, [
        { x: 12, y: 9 }, { x: 12, y: 10 }, { x: 12, y: 11 }
    ], 'up');
    engine2.decideAiDirection = () => 'up';
    engine2.snakes = [engine2.humanSnake, equalAi];

    engine2.tick();
    assert.equal(engine2.humanSnake.isDead, true, 'Equal-length human should die biting tail');
    assert.equal(equalAi.isDead, false);
    assert.equal(engine2.status, 'lost');
});

test('head-on-head collision kills both snakes', () => {
    const engine = new SnakeChaseEngine({ seed: 5, numAiSnakes: 0, autoInit: false });
    engine.humanSnake = new Snake('human', COLORS.HUMAN_SNAKE, true, [
        { x: 9, y: 10 }, { x: 8, y: 10 }, { x: 7, y: 10 }
    ], 'right');
    const ai = new Snake('ai-1', COLORS.AI_SNAKE_1, false, [
        { x: 11, y: 10 }, { x: 12, y: 10 }, { x: 13, y: 10 }
    ], 'left');
    engine.decideAiDirection = () => 'left';
    engine.snakes = [engine.humanSnake, ai];

    engine.tick();
    assert.equal(engine.humanSnake.isDead, true);
    assert.equal(ai.isDead, true);
    assert.equal(engine.status, 'lost');
});

test('self-collision kills human snake and triggers loss', () => {
    const engine = new SnakeChaseEngine({ seed: 9, numAiSnakes: 0, autoInit: false });
    // Loop shape where moving left hits own segment
    engine.humanSnake = new Snake('human', COLORS.HUMAN_SNAKE, true, [
        { x: 10, y: 10 },
        { x: 10, y: 11 },
        { x: 9, y: 11 },
        { x: 9, y: 10 },
        { x: 9, y: 9 }
    ], 'up');
    engine.snakes = [engine.humanSnake];
    engine.queueHumanDirection('left');

    engine.tick();
    assert.equal(engine.humanSnake.isDead, true);
    assert.equal(engine.status, 'lost');
    assert.equal(engine.gameOver, true);
});

test('AI snake steers safely away from walls and toward fruit', () => {
    const engine = new SnakeChaseEngine({ seed: 12, numAiSnakes: 0, autoInit: false });
    engine.humanSnake = new Snake('human', COLORS.HUMAN_SNAKE, true, [
        { x: 5, y: 30 }, { x: 4, y: 30 }, { x: 3, y: 30 }
    ], 'right');
    const ai = new Snake('ai-1', COLORS.AI_SNAKE_1, false, [
        { x: GRID_SIZE - 1, y: 10 }, { x: GRID_SIZE - 2, y: 10 }, { x: GRID_SIZE - 3, y: 10 }
    ], 'right');
    engine.snakes = [engine.humanSnake, ai];
    engine.fruits = [{ x: GRID_SIZE - 1, y: 5, color: COLORS.FRUIT }];

    const chosen = engine.decideAiDirection(ai);
    assert.equal(chosen, 'up', 'AI should turn up along wall toward fruit instead of hitting right wall');
    const nextPos = stepPosition(ai.getHead(), chosen);
    assert.ok(isInsideGrid(nextPos, engine.gridSize));
});

test('seeded simulation runs deterministically over many ticks without throwing', () => {
    const e1 = new SnakeChaseEngine({ seed: 12345 });
    const e2 = new SnakeChaseEngine({ seed: 12345 });

    for (let i = 0; i < 40; i++) {
        if (i % 5 === 0) {
            const dir = ['up', 'right', 'down', 'left'][(i / 5) % 4];
            e1.queueHumanDirection(dir);
            e2.queueHumanDirection(dir);
        }
        e1.tick();
        e2.tick();
    }

    assert.equal(e1.score, e2.score);
    assert.equal(e1.status, e2.status);
    assert.equal(e1.snakes.length, e2.snakes.length);
    assert.deepEqual(e1.humanSnake.segments, e2.humanSnake.segments);
});

test('AI uses flood-fill lookahead to avoid a dead-end pocket even when bait fruit is inside', () => {
    const engine = new SnakeChaseEngine({ seed: 99, numAiSnakes: 0, autoInit: false });
    // Build a long barrier snake forming a closed U-shaped dead-end pocket to the right of (10,10):
    // Pocket interior cells: (11,10) and (12,10), walled on top (y=9), bottom (y=11), and right (x=13)
    const wallSegments = [
        { x: 10, y: 9 }, { x: 11, y: 9 }, { x: 12, y: 9 }, { x: 13, y: 9 },
        { x: 13, y: 10 },
        { x: 13, y: 11 }, { x: 12, y: 11 }, { x: 11, y: 11 }, { x: 10, y: 11 },
        { x: 9, y: 11 }, { x: 8, y: 11 }, { x: 7, y: 11 }
    ];
    engine.humanSnake = new Snake('human', COLORS.HUMAN_SNAKE, true, wallSegments, 'left');

    // AI at (10,10) facing right; going right enters 2-cell dead end, going up? (10,9) is wall, wait:
    // Leave (10,8) open? Let's place AI at (9,10) facing right, with (9,9) open above and pocket at x=10..12
    engine.humanSnake = new Snake('human', COLORS.HUMAN_SNAKE, true, [
        { x: 10, y: 9 }, { x: 11, y: 9 }, { x: 12, y: 9 }, { x: 13, y: 9 },
        { x: 13, y: 10 },
        { x: 13, y: 11 }, { x: 12, y: 11 }, { x: 11, y: 11 }, { x: 10, y: 11 },
        { x: 9, y: 11 }, { x: 8, y: 11 }
    ], 'up');
    const ai = new Snake('ai-1', COLORS.AI_SNAKE_1, false, [
        { x: 9, y: 10 }, { x: 8, y: 10 }, { x: 7, y: 10 }, { x: 6, y: 10 }, { x: 5, y: 10 }
    ], 'right');
    engine.snakes = [engine.humanSnake, ai];
    // Place tempting bait fruit inside the 3-cell dead-end pocket!
    engine.fruits = [{ x: 11, y: 10, color: COLORS.FRUIT }];

    // Going right into (10,10) only has 3 reachable cells: (10,10), (11,10), (12,10).
    // Going up into (9,9) opens into the entire arena (>= 30 cells).
    assert.equal(engine.countReachableCells({ x: 10, y: 10 }, ai, 30), 3);
    assert.equal(engine.countReachableCells({ x: 9, y: 9 }, ai, 30), 30);

    const chosen = engine.decideAiDirection(ai);
    assert.equal(chosen, 'up', 'AI must avoid the 3-cell dead-end pocket even with bait fruit inside');
});

test('AI avoids stepping into another snake immediate next-head cell to prevent head-on collision', () => {
    const engine = new SnakeChaseEngine({ seed: 100, numAiSnakes: 0, autoInit: false });
    // Human at (12,10) facing left -> next head is (11,10)
    engine.humanSnake = new Snake('human', COLORS.HUMAN_SNAKE, true, [
        { x: 12, y: 10 }, { x: 13, y: 10 }, { x: 14, y: 10 }
    ], 'left');
    // AI at (10,10) facing right -> going right to (11,10) would collide head-on!
    const ai = new Snake('ai-1', COLORS.AI_SNAKE_1, false, [
        { x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }
    ], 'right');
    engine.snakes = [engine.humanSnake, ai];
    // Put fruit right on the contested cell (11,10)
    engine.fruits = [{ x: 11, y: 10, color: COLORS.FRUIT }];

    const chosen = engine.decideAiDirection(ai);
    assert.notEqual(chosen, 'right', 'AI must dodge head-on collision cell (11,10)');
    assert.ok(chosen === 'up' || chosen === 'down');
});
