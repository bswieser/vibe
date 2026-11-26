import test from 'node:test';
import assert from 'node:assert/strict';
import {
    CELL,
    K_SIZE,
    N_ROBOTS,
    PLAYER_MOVE_INTERVAL,
    ROBOT_MOVE_INTERVAL,
    RobotChaseEngine,
    keyToDirection
} from '../robotchase-engine.js';

test('startNewGame constructs 20x20 double-walled arena with robots and safely spaced player', () => {
    for (let seed = 1; seed <= 15; seed++) {
        const engine = new RobotChaseEngine({ seed });
        engine.startNewGame();

        assert.equal(engine.gamePhase, 'countdown');
        assert.equal(engine.countdownValue, 3);
        assert.equal(engine.robots.length, N_ROBOTS);
        assert.equal(engine.robotsAliveCount, N_ROBOTS);
        assert.equal(engine.player.alive, true);
        assert.equal(engine.outcome, null);

        // Verify double perimeter walls
        for (let i = 0; i < K_SIZE; i++) {
            assert.equal(engine.map[0][i], CELL.WALL);
            assert.equal(engine.map[K_SIZE - 1][i], CELL.WALL);
            assert.equal(engine.map[i][0], CELL.WALL);
            assert.equal(engine.map[i][K_SIZE - 1], CELL.WALL);
        }
        for (let i = 1; i < K_SIZE - 1; i++) {
            assert.equal(engine.map[1][i], CELL.WALL);
            assert.equal(engine.map[K_SIZE - 2][i], CELL.WALL);
            assert.equal(engine.map[i][1], CELL.WALL);
            assert.equal(engine.map[i][K_SIZE - 2], CELL.WALL);
        }

        // Verify player sits on PLAYER tile at distance >= 2 from every robot
        assert.equal(engine.map[engine.player.y][engine.player.x], CELL.PLAYER);
        for (const r of engine.robots) {
            assert.equal(engine.map[r.y][r.x], CELL.ROBOT);
            const chebyshev = Math.max(Math.abs(r.x - engine.player.x), Math.abs(r.y - engine.player.y));
            assert.ok(chebyshev >= 2, `Player spawned too close to robot ${r.id} (dist=${chebyshev})`);
        }
    }
});

test('countdown transitions 3 -> 2 -> 1 -> 0 (Go!) -> playing', () => {
    const engine = new RobotChaseEngine({ seed: 10 });
    engine.startNewGame();

    assert.equal(engine.gamePhase, 'countdown');
    assert.equal(engine.countdownValue, 3);

    engine.step(1000, { clamp: false });
    assert.equal(engine.countdownValue, 2);
    assert.equal(engine.gamePhase, 'countdown');

    engine.step(1000, { clamp: false });
    assert.equal(engine.countdownValue, 1);

    engine.step(1000, { clamp: false });
    assert.equal(engine.countdownValue, 0);
    assert.equal(engine.gamePhase, 'countdown');

    engine.step(1000, { clamp: false });
    assert.equal(engine.gamePhase, 'playing');
    assert.equal(engine.getStatusText(), `Robots Left: ${N_ROBOTS}`);
});

test('keyToDirection maps numpad 8-way, arrows, and WASD correctly', () => {
    assert.deepEqual(keyToDirection('7'), { dx: -1, dy: -1 });
    assert.deepEqual(keyToDirection('8'), { dx: 0, dy: -1 });
    assert.deepEqual(keyToDirection('9'), { dx: 1, dy: -1 });
    assert.deepEqual(keyToDirection('4'), { dx: -1, dy: 0 });
    assert.deepEqual(keyToDirection('6'), { dx: 1, dy: 0 });
    assert.deepEqual(keyToDirection('1'), { dx: -1, dy: 1 });
    assert.deepEqual(keyToDirection('2'), { dx: 0, dy: 1 });
    assert.deepEqual(keyToDirection('3'), { dx: 1, dy: 1 });
    assert.deepEqual(keyToDirection('ArrowUp'), { dx: 0, dy: -1 });
    assert.deepEqual(keyToDirection('W'), { dx: 0, dy: -1 });
    assert.deepEqual(keyToDirection('a'), { dx: -1, dy: 0 });
    assert.equal(keyToDirection('5'), null);
});

test('player movement respects walls and allows diagonal + rubble traversal', () => {
    const engine = new RobotChaseEngine({ seed: 1, numRobots: 1, numBarriers: 0 });
    engine.startNewGame({ skipCountdown: true });

    // Place clean controlled layout
    engine.map = Array.from({ length: K_SIZE }, () => Array(K_SIZE).fill(CELL.EMPTY));
    engine.player = { x: 5, y: 5, alive: true };
    engine.map[5][5] = CELL.PLAYER;
    engine.map[5][6] = CELL.WALL;
    engine.map[6][6] = CELL.RUBBLE;
    engine.robots = [{ x: 15, y: 15, id: 0, alive: true }];
    engine.map[15][15] = CELL.ROBOT;
    engine.robotsAliveCount = 1;

    // Blocked by wall
    assert.equal(engine.attemptPlayerMove(1, 0), false);
    assert.deepEqual({ x: engine.player.x, y: engine.player.y }, { x: 5, y: 5 });

    // Allowed diagonally onto rubble
    assert.equal(engine.attemptPlayerMove(1, 1), true);
    assert.deepEqual({ x: engine.player.x, y: engine.player.y }, { x: 6, y: 6 });
    assert.equal(engine.map[6][6], CELL.PLAYER);
    assert.equal(engine.map[5][5], CELL.EMPTY);
});

test('walking into the LAST remaining robot is a LOSS, never a win (regression test)', () => {
    const engine = new RobotChaseEngine({ seed: 2, numRobots: 1, numBarriers: 0 });
    engine.startNewGame({ skipCountdown: true });

    engine.map = Array.from({ length: K_SIZE }, () => Array(K_SIZE).fill(CELL.EMPTY));
    engine.player = { x: 5, y: 5, alive: true };
    engine.map[5][5] = CELL.PLAYER;
    engine.robots = [{ x: 6, y: 5, id: 0, alive: true }];
    engine.map[5][6] = CELL.ROBOT;
    engine.robotsAliveCount = 1;

    const moved = engine.attemptPlayerMove(1, 0);
    assert.equal(moved, false);
    assert.equal(engine.player.alive, false);
    assert.equal(engine.robotsAliveCount, 0);
    assert.equal(engine.gamePhase, 'over');
    assert.equal(engine.outcome, 'loss');
    assert.match(engine.getStatusText(), /Game Over/);
});

test('robot crashing into wall dies and converts wall to rubble; last crash wins the game', () => {
    const engine = new RobotChaseEngine({ seed: 3, numRobots: 1, numBarriers: 0 });
    engine.startNewGame({ skipCountdown: true });

    engine.map = Array.from({ length: K_SIZE }, () => Array(K_SIZE).fill(CELL.EMPTY));
    engine.player = { x: 10, y: 5, alive: true };
    engine.map[5][10] = CELL.PLAYER;
    engine.map[5][7] = CELL.WALL;
    engine.robots = [{ x: 6, y: 5, id: 0, alive: true }];
    engine.map[5][6] = CELL.ROBOT;
    engine.robotsAliveCount = 1;

    // Robot at (6,5) chasing player at (10,5) must move right into wall at (7,5)
    engine.runRobotLogic();
    assert.equal(engine.robots[0].alive, false);
    assert.equal(engine.robotsAliveCount, 0);
    assert.equal(engine.map[5][7], CELL.RUBBLE);
    assert.equal(engine.gamePhase, 'over');
    assert.equal(engine.outcome, 'win');
    assert.match(engine.getStatusText(), /You Win/);
});

test('robot colliding with another robot destroys moving robot and keeps target alive', () => {
    const engine = new RobotChaseEngine({ seed: 4, numRobots: 2, numBarriers: 0 });
    engine.startNewGame({ skipCountdown: true });

    engine.map = Array.from({ length: K_SIZE }, () => Array(K_SIZE).fill(CELL.EMPTY));
    engine.player = { x: 10, y: 5, alive: true };
    engine.map[5][10] = CELL.PLAYER;
    // Robot 0 at (5,5) will step right into Robot 1 at (6,5)
    engine.robots = [
        { x: 5, y: 5, id: 0, alive: true },
        { x: 6, y: 5, id: 1, alive: true }
    ];
    engine.map[5][5] = CELL.ROBOT;
    engine.map[5][6] = CELL.ROBOT;
    engine.robotsAliveCount = 2;

    engine.runRobotLogic();
    assert.equal(engine.robots[0].alive, false);
    assert.equal(engine.robots[1].alive, true);
    assert.equal(engine.robotsAliveCount, 1);
    assert.equal(engine.gamePhase, 'playing');
});

test('robot stepping onto player catches player and triggers loss', () => {
    const engine = new RobotChaseEngine({ seed: 5, numRobots: 1, numBarriers: 0 });
    engine.startNewGame({ skipCountdown: true });

    engine.map = Array.from({ length: K_SIZE }, () => Array(K_SIZE).fill(CELL.EMPTY));
    engine.player = { x: 7, y: 5, alive: true };
    engine.map[5][7] = CELL.PLAYER;
    engine.robots = [{ x: 6, y: 5, id: 0, alive: true }];
    engine.map[5][6] = CELL.ROBOT;
    engine.robotsAliveCount = 1;

    engine.runRobotLogic();
    assert.equal(engine.player.alive, false);
    assert.equal(engine.gamePhase, 'over');
    assert.equal(engine.outcome, 'loss');
});

test('step() processes queued player move and periodic robot ticks cleanly', () => {
    const engine = new RobotChaseEngine({ seed: 6, numRobots: 1, numBarriers: 0 });
    engine.startNewGame({ skipCountdown: true });

    engine.map = Array.from({ length: K_SIZE }, () => Array(K_SIZE).fill(CELL.EMPTY));
    engine.player = { x: 5, y: 5, alive: true };
    engine.map[5][5] = CELL.PLAYER;
    engine.robots = [{ x: 15, y: 5, id: 0, alive: true }];
    engine.map[5][15] = CELL.ROBOT;
    engine.robotsAliveCount = 1;

    assert.equal(engine.queueMoveByKey('6'), true);
    // Reject second queued move while one is pending
    assert.equal(engine.queueMoveByKey('8'), false);

    engine.step(PLAYER_MOVE_INTERVAL);
    assert.equal(engine.player.x, 6);
    assert.equal(engine.pendingPlayerMove, null);

    // Advance robot interval (clamped steps)
    engine.step(200);
    engine.step(ROBOT_MOVE_INTERVAL);
    assert.equal(engine.robots[0].x, 14, 'Robot should chase left toward player');
});
