import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    GRID_WIDTH,
    GRID_HEIGHT,
    CYCLES_VICTORY_GRACE_TICKS,
    DIR_UP,
    DIR_DOWN,
    DIR_LEFT,
    DIR_RIGHT,
    Snake,
    Food,
    Happy,
    JSnakesEngine,
    buildSpritePaths,
    getBodySpriteName,
    getSegmentDirection,
    getHeadColor,
    isSafeForAIMove
} from '../jsnakes-engine.js';

const PROJECT_DIR = path.resolve(import.meta.dirname, '..');

test('buildSpritePaths maps every referenced sprite to an existing asset file on disk', () => {
    for (const theme of ['snakes', 'cycles']) {
        const paths = buildSpritePaths(theme, 7);
        const entries = Object.entries(paths);
        assert.ok(entries.length >= 126, `Expected >= 126 sprites for ${theme}, got ${entries.length}`);
        for (const [key, relPath] of entries) {
            const abs = path.join(PROJECT_DIR, relPath);
            assert.ok(fs.existsSync(abs), `Missing sprite for ${theme}.${key}: ${relPath}`);
        }
    }
});

test('getSegmentDirection and getBodySpriteName compute all straight and bend sprites accurately', () => {
    assert.equal(getSegmentDirection({ x: 5, y: 5 }, { x: 6, y: 5 }), DIR_RIGHT);
    assert.equal(getSegmentDirection({ x: 5, y: 5 }, { x: 4, y: 5 }), DIR_LEFT);
    assert.equal(getSegmentDirection({ x: 5, y: 5 }, { x: 5, y: 4 }), DIR_UP);
    assert.equal(getSegmentDirection({ x: 5, y: 5 }, { x: 5, y: 6 }), DIR_DOWN);

    // Straight segments
    assert.equal(getBodySpriteName({ x: 5, y: 5 }, { x: 6, y: 5 }, { x: 4, y: 5 }, 'player'), 'player_body_horizontal');
    assert.equal(getBodySpriteName({ x: 5, y: 5 }, { x: 5, y: 4 }, { x: 5, y: 6 }, 'player'), 'player_body_vertical');

    // Four 90-degree bends
    assert.equal(getBodySpriteName({ x: 5, y: 5 }, { x: 5, y: 4 }, { x: 4, y: 5 }, 'player'), 'player_body_bend_nw');
    assert.equal(getBodySpriteName({ x: 5, y: 5 }, { x: 5, y: 4 }, { x: 6, y: 5 }, 'player'), 'player_body_bend_ne');
    assert.equal(getBodySpriteName({ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 4, y: 5 }, 'player'), 'player_body_bend_sw');
    assert.equal(getBodySpriteName({ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 6, y: 5 }, 'player'), 'player_body_bend_se');

    assert.equal(getHeadColor('#000000'), '#323232');
});

test('Snake prevents 180-degree reversal and grows differently in snakes vs cycles mode', () => {
    const snake = new Snake(10, 10, DIR_RIGHT, '#00FF00', false, 'player');
    assert.equal(snake.setDirection(DIR_LEFT), false);
    assert.equal(snake.newDirection, DIR_RIGHT);
    assert.equal(snake.setDirection(DIR_UP), true);

    snake.move('snakes');
    assert.deepEqual(snake.body[0], { x: 10, y: 9 });
    assert.equal(snake.body.length, 2, 'Snakes mode maintains lengthScore until eating');

    const cycle = new Snake(10, 10, DIR_RIGHT, '#00FF00', false, 'player');
    cycle.move('cycles');
    cycle.move('cycles');
    assert.equal(cycle.body.length, 4, 'Cycles mode leaves permanent trail');

    cycle.kill('cycles');
    assert.equal(cycle.alive, false);
    assert.equal(cycle.isDisintegrating, true);
    assert.equal(cycle.disintegrateSegment('cycles'), true);
    assert.equal(cycle.body.length, 3);
});

test('JSnakesEngine handles food eating, scoring, growth, and wall collisions', () => {
    const engine = new JSnakesEngine({ theme: 'snakes', numAIOpponents: 0, addHappy: false });
    engine.start({ theme: 'snakes', numAIOpponents: 0, addHappy: false });

    // Place player safely in center heading right and put Apple directly ahead
    engine.playerSnake = new Snake(10, 10, DIR_RIGHT, '#00FF00', false, 'player');
    engine.currentFood = new Food();
    engine.currentFood.x = 11;
    engine.currentFood.y = 10;
    engine.currentFood.currentFoodDetails = { name: 'Apple', points: 4, configFileKey: 'FRUIT41', spriteKey: 'food_apple' };

    const res = engine.step();
    assert.equal(engine.score, 4);
    assert.equal(engine.playerSnake.lengthScore, 3);
    assert.ok(res.events.some(e => e.type === 'food_eaten' && e.points === 4));

    // Next move keeps the grown segment
    engine.step();
    assert.equal(engine.playerSnake.body.length, 3);

    // Move straight into right wall
    engine.playerSnake = new Snake(GRID_WIDTH - 1, 5, DIR_RIGHT, '#00FF00', false, 'player');
    const crashRes = engine.step();
    assert.equal(crashRes.gameOver, true);
    assert.equal(crashRes.playerWon, false);
    assert.equal(engine.playerSnake.alive, false);
});

test('JSnakesEngine detects inter-snake head-on, trail hits, and cycles victory disintegration grace period', () => {
    const engine = new JSnakesEngine({ theme: 'cycles', numAIOpponents: 1 });
    engine.start({ theme: 'cycles', numAIOpponents: 1 });

    // AI crashes into wall while player stays safe -> enters disintegration grace period before victory
    engine.playerSnake = new Snake(10, 10, DIR_RIGHT, '#00FF00', false, 'player');
    engine.aiSnakes = [new Snake(0, 0, DIR_LEFT, '#FF0000', true, 'ai1')];
    // Surround AI at (0,0) with trail so all moves are fatal
    engine.aiSnakes[0].body = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }];
    engine.aiSnakes[0].direction = DIR_LEFT;
    engine.aiSnakes[0].newDirection = DIR_LEFT;

    const firstRes = engine.step();
    assert.equal(firstRes.gameOver, false, 'Cycles victory should wait for AI disintegration grace period');
    assert.equal(firstRes.victoryPending, true);
    assert.equal(engine.aiSnakes[0].isDisintegrating, true);
    assert.ok(firstRes.events.some(e => e.type === 'victory_pending'));

    // Step until AI trail finishes disintegrating -> triggers Victory
    let finalRes = firstRes;
    let graceSteps = 0;
    while (!finalRes.gameOver && graceSteps < CYCLES_VICTORY_GRACE_TICKS + 2) {
        finalRes = engine.step();
        graceSteps++;
    }
    assert.equal(finalRes.gameOver, true);
    assert.equal(finalRes.playerWon, true);
    assert.equal(engine.aiSnakes[0].body.length, 0, 'Short AI trail should finish disintegrating before modal');
    assert.ok(finalRes.events.some(e => e.type === 'victory'));
});

test('Cycles victory grace period caps at CYCLES_VICTORY_GRACE_TICKS for long trails and protects player', () => {
    const engine = new JSnakesEngine({ theme: 'cycles', numAIOpponents: 1 });
    engine.start({ theme: 'cycles', numAIOpponents: 1 });

    // Place player right at the right edge facing the wall so player would die if moved during grace period
    engine.playerSnake = new Snake(GRID_WIDTH - 1, 10, DIR_RIGHT, '#00FF00', false, 'player');
    engine.playerSnake.body = [{ x: GRID_WIDTH - 2, y: 10 }, { x: GRID_WIDTH - 3, y: 10 }];
    const longAi = new Snake(0, 0, DIR_LEFT, '#FF0000', true, 'ai1');
    // Build a 25-segment AI trail (> CYCLES_VICTORY_GRACE_TICKS)
    longAi.body = [];
    for (let i = 0; i < 25; i++) {
        longAi.body.push({ x: i % 5, y: Math.floor(i / 5) });
    }
    longAi.direction = DIR_LEFT;
    longAi.newDirection = DIR_LEFT;
    engine.aiSnakes = [longAi];

    // Step 1: player steps safely to x = GRID_WIDTH - 1; AI crashes into wall -> victoryPending
    const r1 = engine.step();
    assert.equal(r1.victoryPending, true);
    assert.equal(r1.gameOver, false);

    // Next CYCLES_VICTORY_GRACE_TICKS ticks must NOT kill the player and must resolve Victory on tick 15
    let res = r1;
    for (let t = 1; t <= CYCLES_VICTORY_GRACE_TICKS; t++) {
        res = engine.step();
        if (t < CYCLES_VICTORY_GRACE_TICKS) {
            assert.equal(res.gameOver, false, `Should still be in grace period on tick ${t}`);
        }
    }
    assert.equal(res.gameOver, true);
    assert.equal(res.playerWon, true);
    assert.equal(engine.playerSnake.alive, true, 'Player must remain safe during victory grace period');
    assert.ok(res.events.some(e => e.type === 'victory'));
});

test('0-AI Snakes full board awards Board Cleared victory instead of (-1, -1) food', () => {
    const engine = new JSnakesEngine({ gridWidth: 3, gridHeight: 2, theme: 'snakes', numAIOpponents: 0, addHappy: false });
    engine.start({ theme: 'snakes', numAIOpponents: 0, addHappy: false });

    // Occupy 5 of 6 cells on a 3x2 board with lengthScore=6 (pending growth), leaving only (2,1) with food ahead
    engine.playerSnake = new Snake(1, 1, DIR_RIGHT, '#00FF00', false, 'player');
    engine.playerSnake.body = [
        { x: 1, y: 1 },
        { x: 0, y: 1 },
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 }
    ];
    engine.playerSnake.lengthScore = 6;
    engine.currentFood = new Food();
    engine.currentFood.x = 2;
    engine.currentFood.y = 1;
    engine.currentFood.currentFoodDetails = { name: 'Apple', points: 4, configFileKey: 'FRUIT41', spriteKey: 'food_apple' };

    const res = engine.step();
    assert.equal(engine.playerSnake.body.length, 6, 'Snake should now occupy all 6 cells of the 3x2 board');
    assert.equal(res.gameOver, true);
    assert.equal(res.playerWon, true);
    assert.equal(engine.boardCleared, true);
    assert.equal(res.message, 'Board Cleared! You Win!');
    assert.equal(engine.score, 4);
    assert.ok(res.events.some(e => e.type === 'board_cleared'));
    assert.ok(res.events.some(e => e.type === 'victory'));
});

test('0-AI Cycles tracks survivalTicks and playerTrailLength cleanly', () => {
    const engine = new JSnakesEngine({ theme: 'cycles', numAIOpponents: 0 });
    engine.start({ theme: 'cycles', numAIOpponents: 0 });
    engine.playerSnake = new Snake(5, 5, DIR_RIGHT, '#00FF00', false, 'player');

    assert.equal(engine.survivalTicks, 0);
    assert.equal(engine.playerTrailLength, 2);

    engine.step();
    engine.step();
    engine.step();
    assert.equal(engine.survivalTicks, 3);
    assert.equal(engine.playerTrailLength, 5);
    assert.equal(engine.gameOver, false);
});

test('Happy enemy stays strictly in bounds, deflects off body, and zaps snake heads', () => {
    const happy = new Happy();
    happy.isActive = true;
    happy.x = 0;
    happy.y = 0;
    happy.dx = -1;
    happy.dy = -1;

    happy.move(GRID_WIDTH, GRID_HEIGHT);
    assert.ok(happy.x >= 0 && happy.x < GRID_WIDTH, `Happy x out of bounds: ${happy.x}`);
    assert.ok(happy.y >= 0 && happy.y < GRID_HEIGHT, `Happy y out of bounds: ${happy.y}`);
    assert.equal(happy.dx, 1);
    assert.equal(happy.dy, 1);

    // Body deflection test
    const snake = new Snake(10, 10, DIR_RIGHT, '#00FF00', false, 'player');
    snake.body = [{ x: 12, y: 10 }, { x: 11, y: 10 }, { x: 10, y: 10 }];
    happy.x = 10;
    happy.y = 9;
    happy.dx = 1;
    happy.dy = 1;
    happy.move(GRID_WIDTH, GRID_HEIGHT); // lands on (11, 10) body segment
    const bounceEv = happy.checkCollisions([snake], 'snakes', GRID_WIDTH, GRID_HEIGHT);
    assert.equal(bounceEv?.type, 'body_bounce');
    assert.equal(snake.alive, true, 'Body bounce should not kill the snake');
    assert.equal(happy.dy, -1, 'Happy should reflect vertically off horizontal body');
    assert.notDeepEqual({ x: happy.x, y: happy.y }, { x: 11, y: 10 }, 'Happy should step back off body cell');

    // Head zap test
    happy.x = 12;
    happy.y = 10;
    const zapEv = happy.checkCollisions([snake], 'snakes', GRID_WIDTH, GRID_HEIGHT);
    assert.equal(zapEv?.type, 'head_zap');
    assert.equal(snake.alive, false, 'Head contact with Happy must eliminate snake');
});

test('AI chooses safe moves toward food and avoids hazards', () => {
    const ai = new Snake(5, 5, DIR_RIGHT, '#FF0000', true, 'ai1');
    const food = { x: 5, y: 2 };
    const happy = { isActive: true, x: 6, y: 5 };
    assert.equal(isSafeForAIMove(6, 5, ai, [ai], happy, GRID_WIDTH, GRID_HEIGHT), false);

    ai.aiMove(food, [ai], happy, 'snakes', GRID_WIDTH, GRID_HEIGHT);
    assert.equal(ai.newDirection, DIR_UP, 'AI should steer toward food at (5,2) and away from Happy at (6,5)');
});
