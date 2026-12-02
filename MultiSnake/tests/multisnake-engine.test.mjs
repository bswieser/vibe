import assert from 'node:assert/strict';
import test from 'node:test';
import {
    GRID_SIZE,
    INITIAL_SNAKE_LENGTH,
    MultiSnakeEngine
} from '../multisnake-engine.js';

function createLcgRng(seed = 1234567) {
    let s = seed >>> 0;
    return () => {
        s = (1664525 * s + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

test('Safe spawn guarantees all 1+3..5 snakes are strictly in-bounds with zero overlap and clear runway', () => {
    for (const aiCount of [3, 4, 5]) {
        const engine = new MultiSnakeEngine({ aiCount, rng: createLcgRng(42 + aiCount) });
        assert.equal(engine.snakes.length, 1 + aiCount);

        const occupied = new Set();
        for (const snake of engine.snakes) {
            assert.equal(snake.segments.length, INITIAL_SNAKE_LENGTH);
            for (const seg of snake.segments) {
                assert.ok(seg.x >= 0 && seg.x < GRID_SIZE, `Out of bounds x=${seg.x}`);
                assert.ok(seg.y >= 0 && seg.y < GRID_SIZE, `Out of bounds y=${seg.y}`);
                const key = `${seg.x},${seg.y}`;
                assert.equal(occupied.has(key), false, `Overlapping spawn at ${key}`);
                occupied.add(key);
            }
        }

        // First tick must not kill any snake from a bad spawn
        engine.startGame();
        engine.step();
        const alive = engine.snakes.filter(s => !s.isDead);
        assert.equal(alive.length, 1 + aiCount, 'No snake should die on tick 1 after safe spawn');
    }
});

test('Input buffer prevents 180-degree self-reversal and supports crisp 2-step hairpin turns', () => {
    const engine = new MultiSnakeEngine({ aiCount: 3, rng: createLcgRng(99) });
    engine.startGame();
    // Human starts facing 'right'
    assert.equal(engine.humanSnake.direction, 'right');

    // Direct 180 reversal is rejected
    assert.equal(engine.queueDirection('left'), false);

    // Queueing 'up' then 'left' within one tick is legal (90 deg + 90 deg across two ticks)
    assert.equal(engine.queueDirection('up'), true);
    assert.equal(engine.queueDirection('left'), true);

    engine.step();
    assert.equal(engine.humanSnake.direction, 'up');
    assert.equal(engine.humanSnake.isDead, false);

    engine.step();
    assert.equal(engine.humanSnake.direction, 'left');
    assert.equal(engine.humanSnake.isDead, false);
});

test('Fruit and dead-snake carrion consumption grows snake and awards points + sound events', () => {
    const engine = new MultiSnakeEngine({ aiCount: 3, rng: createLcgRng(77) });
    engine.startGame();
    // Park AI snakes dead except 1 far away so we isolate human behavior
    for (let i = 1; i < engine.snakes.length; i++) {
        engine.snakes[i].isDead = i > 1;
    }
    engine.snakes[1].segments = [{ x: 35, y: 35 }, { x: 35, y: 36 }, { x: 35, y: 37 }];
    engine.snakes[1].direction = 'up';

    const head = engine.humanSnake.segments[0];
    engine.fruits = [{ x: head.x + 1, y: head.y }];
    engine.deadFood = [{ x: head.x + 2, y: head.y, color: '#ff3b5c' }];

    const initialScore = engine.humanSnake.score;
    engine.step(); // Eats fruit at head.x + 1
    assert.equal(engine.humanSnake.score, initialScore + 10);
    assert.equal(engine.humanSnake.growPending, 1);
    assert.ok(engine.consumeEvents().some(e => e.type === 'eat' && e.isHuman));

    engine.step(); // Grows from fruit AND eats carrion at head.x + 2
    assert.equal(engine.humanSnake.segments.length, INITIAL_SNAKE_LENGTH + 1);
    assert.equal(engine.humanSnake.score, initialScore + 25);
    assert.ok(engine.consumeEvents().some(e => e.type === 'carrion' && e.isHuman));
});

test('Dead snake converts into carrion segments and triggers WIN when last AI falls', () => {
    const engine = new MultiSnakeEngine({ aiCount: 3, rng: createLcgRng(11) });
    engine.startGame();

    // Kill AI 2 & 3 already; place AI 1 facing straight into right wall
    engine.snakes[2].isDead = true;
    engine.snakes[2].segments = [];
    engine.snakes[3].isDead = true;
    engine.snakes[3].segments = [];

    const lastAi = engine.snakes[1];
    lastAi.segments = [
        { x: GRID_SIZE - 1, y: 5 },
        { x: GRID_SIZE - 2, y: 5 },
        { x: GRID_SIZE - 3, y: 5 }
    ];
    lastAi.direction = 'right';
    // Box in up and down with non-vacating body segments so only wall (right) remains
    lastAi.segments.push(
        { x: GRID_SIZE - 1, y: 4 },
        { x: GRID_SIZE - 1, y: 6 },
        { x: GRID_SIZE - 2, y: 6 }
    );

    engine.step();
    assert.equal(lastAi.isDead, true);
    assert.ok(engine.deadFood.length >= 3, 'Dead AI body segments should convert into carrion');
    assert.equal(engine.status, 'WON');
    assert.ok(engine.consumeEvents().some(e => e.type === 'win'));
});

test('Longer snake tail-biting a shorter snake eliminates the shorter snake', () => {
    const engine = new MultiSnakeEngine({ aiCount: 3, rng: createLcgRng(123) });
    engine.startGame();

    // Disable AI 2 & 3
    engine.snakes[2].isDead = true;
    engine.snakes[2].segments = [];
    engine.snakes[3].isDead = true;
    engine.snakes[3].segments = [];

    // Human length 5 moving right toward (15, 20)
    engine.humanSnake.segments = [
        { x: 14, y: 20 },
        { x: 13, y: 20 },
        { x: 12, y: 20 },
        { x: 11, y: 20 },
        { x: 10, y: 20 }
    ];
    engine.humanSnake.direction = 'right';

    // Shorter AI length 3 whose tail will land at (15, 20) after moving up
    const prey = engine.snakes[1];
    prey.segments = [
        { x: 15, y: 18 },
        { x: 15, y: 19 },
        { x: 15, y: 20 }
    ];
    prey.direction = 'up';
    prey.growPending = 1; // Keep tail anchored at (15, 20) for deterministic bite test

    engine.step();
    assert.equal(prey.isDead, true, 'Shorter snake should be eliminated when its tail is bitten');
    assert.equal(engine.humanSnake.isDead, false, 'Longer snake should survive tail-bite');
    assert.equal(engine.humanSnake.kills, 1);
    assert.equal(engine.status, 'WON');
});

test('Human wall collision triggers LOST status and Pause freezes simulation', () => {
    const engine = new MultiSnakeEngine({ aiCount: 3, rng: createLcgRng(55) });
    engine.startGame();

    assert.equal(engine.togglePause(), true);
    const t0 = engine.tick;
    engine.step();
    assert.equal(engine.tick, t0, 'Paused engine must not advance ticks');
    assert.equal(engine.togglePause(), false);

    // Move human to top wall moving up
    engine.humanSnake.segments = [{ x: 10, y: 0 }, { x: 10, y: 1 }, { x: 10, y: 2 }];
    engine.humanSnake.direction = 'up';
    engine.step();
    assert.equal(engine.humanSnake.isDead, true);
    assert.equal(engine.status, 'LOST');
    assert.ok(engine.consumeEvents().some(e => e.type === 'lose'));
});
