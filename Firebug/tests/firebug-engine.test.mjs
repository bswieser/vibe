import test from 'node:test';
import assert from 'node:assert/strict';
import {
    MAZE_WIDTH_CELLS,
    MAZE_HEIGHT_CELLS,
    EMPTY,
    WALL,
    GAS_CAN,
    DROPPED_GAS,
    EXIT,
    MAX_FIRE_INTENSITY,
    MAX_WALL_HEALTH,
    GAS_CAN_SCORE,
    WALL_BURN_SCORE,
    LEVEL_COMPLETE_BONUS,
    INITIAL_GAME_TIME,
    INITIAL_MAZE_LAYOUT,
    parseMaze,
    FirebugGame
} from '../firebug-engine.js';

test('INITIAL_MAZE_LAYOUT is normalized to 22x15 with intact borders and 3 exits', () => {
    assert.equal(INITIAL_MAZE_LAYOUT.length, MAZE_HEIGHT_CELLS);
    for (let r = 0; r < INITIAL_MAZE_LAYOUT.length; r++) {
        assert.equal(
            INITIAL_MAZE_LAYOUT[r].length,
            MAZE_WIDTH_CELLS,
            `Row ${r} should have length ${MAZE_WIDTH_CELLS}`
        );
        assert.equal(INITIAL_MAZE_LAYOUT[r][0], '1', `Row ${r} left border must be wall`);
        assert.equal(INITIAL_MAZE_LAYOUT[r][MAZE_WIDTH_CELLS - 1], '1', `Row ${r} right border must be wall`);
    }

    const parsed = parseMaze(INITIAL_MAZE_LAYOUT);
    assert.deepEqual(parsed.startPos, { x: 1, y: 1 });
    assert.equal(parsed.maze[1][1], EMPTY);
    assert.equal(parsed.exits.length, 3, 'All 3 exits must be parsed without truncation');
    assert.deepEqual(parsed.exits, [
        { x: 20, y: 3 },
        { x: 1, y: 7 },
        { x: 20, y: 13 }
    ]);
});

test('parseMaze falls back to an empty cell if S is missing', () => {
    const layout = [
        '1111',
        '1101',
        '1111'
    ];
    const parsed = parseMaze(layout);
    assert.deepEqual(parsed.startPos, { x: 2, y: 1 });
});

test('player movement respects walls, collects gas cans, and drops gas', () => {
    const game = new FirebugGame();
    game.startNewGame();

    // Wall above (1,1) at (1,0)
    const blocked = game.movePlayer(0, -1);
    assert.equal(blocked.moved, false);
    assert.deepEqual({ x: game.player.x, y: game.player.y }, { x: 1, y: 1 });

    // Move right 4 times from (1,1) to (5,1) where a GAS_CAN sits
    for (let i = 0; i < 3; i++) {
        const res = game.movePlayer(1, 0);
        assert.equal(res.moved, true);
        assert.equal(res.pickedGas, false);
    }
    const pickup = game.movePlayer(1, 0);
    assert.equal(pickup.moved, true);
    assert.equal(pickup.pickedGas, true);
    assert.equal(game.gasCarried, 1);
    assert.equal(game.score, GAS_CAN_SCORE);
    assert.equal(game.maze[1][5], EMPTY);

    // Drop gas on current empty cell
    assert.equal(game.dropGas(), true);
    assert.equal(game.gasCarried, 0);
    assert.equal(game.maze[1][5], DROPPED_GAS);

    // Cannot drop again with 0 gas
    assert.equal(game.dropGas(), false);
});

test('fuse lights after standing still during initial delay once player moves', () => {
    const game = new FirebugGame([
        '11111',
        '1S0E1',
        '11111'
    ]);
    game.startNewGame();

    // Delay fires while player hasn't moved
    assert.equal(game.triggerFuseStartDelay(), false);
    assert.equal(game.fuseActive, false);

    // Player now moves right: fuse should immediately ignite at start
    game.movePlayer(1, 0);
    assert.equal(game.fuseActive, true);
    assert.equal(game.fuseHeadIndex, 0);
});

test('fuse catches player and triggers game over', () => {
    const game = new FirebugGame([
        '11111',
        '1S0E1',
        '11111'
    ]);
    game.startNewGame();
    game.movePlayer(1, 0); // path: (1,1) -> (2,1)
    assert.equal(game.triggerFuseStartDelay(), true);

    const step = game.stepFuse(); // moves fuseHeadIndex 0 -> 1, hits player at (2,1)
    assert.equal(step.event, 'caught_player');
    assert.equal(game.status, 'game_over');
    assert.equal(game.gameOverReason, 'Fuse caught you!');
});

test('fuse recursively ignites connected dropped gas and burns adjacent walls for points', () => {
    const game = new FirebugGame([
        '111111',
        '1S2001',
        '1000E1',
        '111111'
    ]);
    game.startNewGame();

    // Pick up gas at (2,1)
    game.movePlayer(1, 0);
    assert.equal(game.gasCarried, 1);
    // Give extra gas to test connected puddle BFS
    game.gasCarried = 2;
    assert.equal(game.dropGas(), true); // drops at (2,1)
    game.movePlayer(1, 0); // moves to (3,1)
    assert.equal(game.dropGas(), true); // drops at (3,1)
    game.movePlayer(1, 0); // moves to (4,1)

    game.triggerFuseStartDelay(); // head at index 0 = (1,1)
    const step = game.stepFuse(); // head moves to index 1 = (2,1) -> ignites (2,1) and (3,1)!
    assert.equal(step.event, 'moved');
    assert.equal(step.ignited, true);
    assert.equal(game.maze[1][2], EMPTY);
    assert.equal(game.maze[1][3], EMPTY);
    assert.equal(game.activeFireEffects.filter(e => e.type === 'gas_fire').length, 2);

    // Tick fire logic: gas_fire spreads to adjacent walls on row 0
    game.stepFireLogic();
    const wallFires = game.activeFireEffects.filter(e => e.type === 'wall_fire');
    assert.ok(wallFires.length >= 2, 'Gas fire should ignite adjacent walls');
    assert.equal(wallFires[0].value, MAX_WALL_HEALTH);

    // Burn walls to completion
    const scoreBeforeWalls = game.score;
    for (let t = 0; t < MAX_WALL_HEALTH; t++) {
        game.stepFireLogic();
    }
    assert.ok(game.score >= scoreBeforeWalls + WALL_BURN_SCORE * 2, 'Burning walls must award score');
    assert.equal(game.maze[0][2], EMPTY, 'Burned wall must become EMPTY');
});

test('post-exit burnout pauses timer, runs fuse & fire to completion, and advances level', () => {
    const game = new FirebugGame([
        '11111',
        '1S2E1',
        '11111'
    ]);
    game.startNewGame();
    game.movePlayer(1, 0); // pick gas at (2,1)
    game.dropGas();        // drop gas at (2,1)
    const exitRes = game.movePlayer(1, 0); // step onto exit (3,1) BEFORE fuse delay!

    assert.equal(exitRes.reachedExit, true);
    assert.equal(game.status, 'exiting');
    assert.equal(game.player.isExiting, true);
    assert.equal(game.fuseActive, true, 'Fuse should immediately light on early exit');

    // Timer must not tick during burnout
    const timeBefore = game.timeLeft;
    assert.equal(game.tickTimer().event, 'inactive');
    assert.equal(game.timeLeft, timeBefore);

    // Player cannot move while exiting
    assert.equal(game.movePlayer(-1, 0).moved, false);

    // Advance fuse across (2,1) to (3,1) -> ignites gas and completes fuse safely without killing player
    const s1 = game.stepFuse();
    assert.equal(s1.event, 'moved');
    assert.equal(s1.ignited, true);
    const s2 = game.stepFuse();
    assert.equal(s2.event, 'fuse_done');
    assert.equal(game.fuseDone, true);
    assert.equal(game.status, 'exiting');

    // Run fire logic until all fires burn out
    let completionEvent = null;
    for (let guard = 0; guard < 100; guard++) {
        const res = game.stepFireLogic();
        if (res.event === 'level_complete') {
            completionEvent = res;
            break;
        }
    }
    assert.ok(completionEvent, 'Level should complete once fuse and all fires finish');
    assert.equal(completionEvent.completedLevel, 1);
    assert.equal(game.currentLevel, 2);
    assert.equal(game.status, 'level_complete');
    assert.ok(game.score >= GAS_CAN_SCORE + LEVEL_COMPLETE_BONUS);

    // Advance to next level resets timer and maze
    game.advanceToNextLevel();
    assert.equal(game.status, 'playing');
    assert.equal(game.timeLeft, INITIAL_GAME_TIME);
    assert.equal(game.maze[1][2], GAS_CAN);
});

test('timer reaching zero triggers game over', () => {
    const game = new FirebugGame();
    game.startNewGame();
    game.timeLeft = 1;
    const res = game.tickTimer();
    assert.equal(res.event, 'timeout');
    assert.equal(game.status, 'game_over');
    assert.equal(game.gameOverReason, "Time's up!");
    assert.equal(MAX_FIRE_INTENSITY, 3);
    assert.equal(EXIT, 4);
});
