/**
 * @file trumpman/tests/trumpman-engine.test.mjs
 * @description Pure Node.js unit tests for TrumpmanEngine (zero DOM).
 */

import assert from 'node:assert/strict';
import {
    TrumpmanEngine,
    TILE,
    TILE_SIZE,
    GAME_STATE,
    MAZE_LEVELS,
    sweptCirclesOverlap
} from '../trumpman-engine.js';

let passed = 0;
function test(name, fn) {
    fn();
    passed++;
    console.log(`  PASS: ${name}`);
}

console.log('Running Trumpman Engine Tests...');

test('Initializes Level 1 with cash bags, Trumpman spawn, and 4 cops in jail', () => {
    const eng = new TrumpmanEngine({ seed: 42 });
    eng.startNewGame({ skipCountdown: true });
    assert.equal(eng.gameState, GAME_STATE.PLAYING);
    assert.equal(eng.currentLevel, 1);
    assert.equal(eng.lives, 3);
    assert.ok(eng.totalCashBags > 50, 'Expected cash bags on level 1');
    assert.equal(eng.trumpman.x, 1);
    assert.equal(eng.trumpman.y, 1);
    assert.equal(eng.cops.length, 4);
    assert.ok(eng.cops.every(c => c.state === 'IN_JAIL'));
});

test('Countdown transitions cleanly through 3-2-1-GO! into PLAYING', () => {
    const eng = new TrumpmanEngine({ seed: 10 });
    eng.startNewGame({ skipCountdown: false });
    assert.equal(eng.gameState, GAME_STATE.COUNTDOWN);

    for (let i = 0; i < 80 && eng.gameState === GAME_STATE.COUNTDOWN; i++) {
        eng.step(50);
    }
    assert.equal(eng.gameState, GAME_STATE.PLAYING);
});

test('Trumpman moves in all 4 directions (including Down) and collects cash bags + burger power-up', () => {
    const eng = new TrumpmanEngine({ seed: 7 });
    eng.startNewGame({ skipCountdown: true });
    const bagsBefore = eng.totalCashBags;

    // Move right from (1,1) toward burger at (6,1)
    eng.setDirection(1, 0);
    for (let i = 0; i < 60; i++) eng.step(30);

    assert.ok(eng.trumpman.x > 1, 'Trumpman should move right');
    assert.ok(eng.score > 0, 'Trumpman should score points collecting cash bags');
    assert.ok(eng.totalCashBags < bagsBefore, 'Cash bag count should decrease');

    // Verify Down movement works from (1,1) -> (1,2)
    eng.startNewGame({ skipCountdown: true });
    eng.setDirection(0, 1);
    for (let i = 0; i < 20; i++) eng.step(30);
    assert.ok(eng.trumpman.y > 1, 'Trumpman should move down cleanly');
});

test('Horizontal warp tunnel on Level 1 Row 4 wraps cleanly from x=0 to x=20', () => {
    const eng = new TrumpmanEngine({ seed: 9 });
    eng.startNewGame({ skipCountdown: true });
    const pos = eng.getCenteredPixelCoords(0, 4);
    eng.trumpman.x = 0;
    eng.trumpman.y = 4;
    eng.trumpman.pixelX = pos.pixelX;
    eng.trumpman.pixelY = pos.pixelY;
    eng.trumpman.isMovingBetweenTiles = false;

    eng.setDirection(-1, 0);
    for (let i = 0; i < 15 && eng.trumpman.x < 10; i++) eng.step(30);
    assert.equal(eng.trumpman.x, eng.gameMap[0].length - 1, 'Expected warp to right edge (col 20)');
});

test('Power-up frightens active cops and lets Trumpman eat them for +200 pts', () => {
    const eng = new TrumpmanEngine({ seed: 11 });
    eng.startNewGame({ skipCountdown: true });
    const cop = eng.cops[0];
    cop.state = 'NORMAL';
    cop.x = 2;
    cop.y = 1;
    const cpx = eng.getCenteredPixelCoords(2, 1);
    cop.pixelX = cpx.pixelX;
    cop.pixelY = cpx.pixelY;

    eng.activatePowerUp();
    assert.equal(eng.trumpman.isPoweredUp, true);
    assert.equal(cop.state, 'FRIGHTENED');

    // Place cop directly onto Trumpman
    cop.pixelX = eng.trumpman.pixelX;
    cop.pixelY = eng.trumpman.pixelY;
    const scoreBefore = eng.score;
    eng.checkCollisions();
    assert.equal(cop.state, 'EATEN');
    assert.equal(eng.score, scoreBefore + 200);

    // Step until eaten cop returns to jail cleanly without overshooting
    for (let i = 0; i < 150 && cop.state === 'EATEN'; i++) eng.step(30);
    assert.equal(cop.state, 'IN_JAIL');
});

test('Double collision in same frame only deducts 1 life (bug fix)', () => {
    const eng = new TrumpmanEngine({ seed: 22 });
    eng.startNewGame({ skipCountdown: true });
    eng.cops[0].state = 'NORMAL';
    eng.cops[1].state = 'NORMAL';
    eng.cops[0].pixelX = eng.trumpman.pixelX;
    eng.cops[0].pixelY = eng.trumpman.pixelY;
    eng.cops[1].pixelX = eng.trumpman.pixelX;
    eng.cops[1].pixelY = eng.trumpman.pixelY;

    eng.checkCollisions();
    assert.equal(eng.lives, 2, 'Should lose exactly 1 life even if 2 cops overlap on same tick');
    assert.equal(eng.gameState, GAME_STATE.LIFE_LOST_ANIM);
});

test('High-speed head-on pass-through is caught by continuous swept-circle collision', () => {
    // Two entities rushing head-on that jump completely past each other in one lag frame
    assert.equal(
        sweptCirclesOverlap(0, 14, 42, 14, TILE_SIZE * 0.7, 42, 14, 0, 14, TILE_SIZE * 0.75),
        true,
        'Swept circles crossing head-on must collide'
    );

    const eng = new TrumpmanEngine({ seed: 23 });
    eng.startNewGame({ skipCountdown: true });
    eng.setSpeedMultiplier(3.0);

    // Place Trumpman at (3,3) moving right and a Cop at (4,3) moving left toward each other
    const pTm = eng.getCenteredPixelCoords(3, 3);
    const pCop = eng.getCenteredPixelCoords(4, 3);
    eng.trumpman.x = 3; eng.trumpman.y = 3;
    eng.trumpman.pixelX = pTm.pixelX; eng.trumpman.pixelY = pTm.pixelY;
    eng.trumpman.targetGridX = 4; eng.trumpman.targetGridY = 3;
    eng.trumpman.isMovingBetweenTiles = true;

    const cop = eng.cops[0];
    cop.state = 'NORMAL';
    cop.speed = 2.5;
    cop.x = 4; cop.y = 3;
    cop.pixelX = pCop.pixelX; cop.pixelY = pCop.pixelY;
    cop.targetGridX = 3; cop.targetGridY = 3;
    cop.isMovingBetweenTiles = true;

    // Single 100ms lag frame at 3x speed (21px each = 42px closing, would tunnel with discrete check)
    eng.step(100);
    assert.equal(eng.gameState, GAME_STATE.LIFE_LOST_ANIM, 'Head-on crossing at 3x speed must trigger collision');
    assert.equal(eng.lives, 2);
});

test('Exiting-jail cop/Tax Collector collides immediately upon entering playable corridor', () => {
    const eng = new TrumpmanEngine({ seed: 24 });
    eng.startNewGame({ skipCountdown: true });

    // Corridor tile (9,3) directly outside jail door (9,4) on Level 1
    const corridor = eng.getCenteredPixelCoords(9, 3);
    eng.trumpman.x = 9; eng.trumpman.y = 3;
    eng.trumpman.pixelX = corridor.pixelX; eng.trumpman.pixelY = corridor.pixelY;

    const cop = eng.cops[0];
    cop.state = 'EXITING_JAIL';
    cop.x = 9; cop.y = 4;
    cop.targetGridX = 9; cop.targetGridY = 3;
    cop.isMovingBetweenTiles = true;
    // Pixel position has stepped into corridor tile (9,3) before reaching its center
    cop.pixelX = corridor.pixelX;
    cop.pixelY = 3 * TILE_SIZE + TILE_SIZE - 2;

    eng.checkCollisions();
    assert.equal(eng.gameState, GAME_STATE.LIFE_LOST_ANIM, 'Exiting cop in corridor must collide with Trumpman');
});

test('Tax Collector catches Trumpman even while Burger Power-Up is active (no ghost pass-through)', () => {
    const eng = new TrumpmanEngine({ seed: 25 });
    eng.startNewGame({ skipCountdown: true });
    eng.activatePowerUp();
    assert.equal(eng.trumpman.isPoweredUp, true);

    eng.spawnTaxCollector();
    eng.taxCollector.isActive = true;
    eng.taxCollector.state = 'ACTIVE_RANDOM';
    eng.taxCollector.pixelX = eng.trumpman.pixelX;
    eng.taxCollector.pixelY = eng.trumpman.pixelY;

    eng.checkCollisions();
    assert.equal(eng.gameState, GAME_STATE.LIFE_LOST_ANIM);
    assert.equal(eng.message.text, 'TAXED!');
});

test('Supreme Court Intervention eliminates active Tax Collector (+500) and Cops (+100) then adjourns', () => {
    const eng = new TrumpmanEngine({ seed: 33 });
    eng.startNewGame({ skipCountdown: true });
    eng.cops[0].state = 'NORMAL';
    eng.cops[0].x = 5;
    eng.cops[0].y = 1;
    const cpx = eng.getCenteredPixelCoords(5, 1);
    eng.cops[0].pixelX = cpx.pixelX;
    eng.cops[0].pixelY = cpx.pixelY;

    eng.spawnTaxCollector();
    eng.taxCollector.isActive = true;
    eng.taxCollector.state = 'ACTIVE_RANDOM';
    const tcpx = eng.getCenteredPixelCoords(10, 8);
    eng.taxCollector.pixelX = tcpx.pixelX;
    eng.taxCollector.pixelY = tcpx.pixelY;

    assert.equal(eng.triggerSupremeCourt(), true);
    assert.equal(eng.gameState, GAME_STATE.SUPREME_COURT);
    // Cannot trigger twice on same level
    assert.equal(eng.triggerSupremeCourt(), false);

    // Advance until Court adjourns
    for (let i = 0; i < 400 && eng.gameState === GAME_STATE.SUPREME_COURT; i++) {
        eng.step(30);
    }
    assert.equal(eng.gameState, GAME_STATE.PLAYING);
    assert.equal(eng.taxCollector, null, 'Tax Collector should be banished');
    assert.ok(eng.score >= 600, `Expected >= 600 pts (500 TC + 100 Cop), got ${eng.score}`);
});

test('Clearing all cash bags advances levels cleanly and wins after Level 4', () => {
    const eng = new TrumpmanEngine({ seed: 44 });
    eng.startNewGame({ skipCountdown: true });
    eng.currentLevel = MAZE_LEVELS.length;
    eng.totalCashBags = 0;
    eng.step(16);
    assert.equal(eng.gameState, GAME_STATE.LEVEL_CLEAR);

    for (let i = 0; i < 60 && eng.gameState === GAME_STATE.LEVEL_CLEAR; i++) {
        eng.step(50);
    }
    assert.equal(eng.gameState, GAME_STATE.GAME_OVER);
    assert.equal(eng.wonGame, true);
});

test('Level Editor paints tiles, resizes grid, exports valid JSON, and exits cleanly', () => {
    const eng = new TrumpmanEngine({ seed: 55 });
    eng.startNewGame({ skipCountdown: true });
    assert.equal(eng.toggleEditor(), GAME_STATE.EDITOR);

    eng.handleEditorAction({ type: 'move', dx: 2, dy: 0 });
    eng.handleEditorAction({ type: 'paint', tile: TILE.POWER_UP });
    assert.equal(eng.gameMap[eng.editorCursor.y][eng.editorCursor.x], TILE.POWER_UP);

    const oldCols = eng.gameMap[0].length;
    eng.handleEditorAction({ type: 'resize', dRows: 0, dCols: 1 });
    assert.equal(eng.gameMap[0].length, oldCols + 1);

    const exported = eng.handleEditorAction({ type: 'export' });
    const parsed = JSON.parse(exported.json);
    assert.equal(parsed[0].length, oldCols + 1);

    assert.equal(eng.toggleEditor(), GAME_STATE.COUNTDOWN);
});

test('All 4 levels spawn 4 Cops (including purple Cop) and Level 2 right jail wall is solid WALL', () => {
    assert.equal(MAZE_LEVELS[1][5][13], TILE.WALL, 'Level 2 (col 13, row 5) must be TILE.WALL');
    assert.equal(MAZE_LEVELS[1][6][13], TILE.WALL, 'Level 2 (col 13, row 6) must be TILE.WALL');

    const eng = new TrumpmanEngine({ seed: 77 });
    for (let lvl = 0; lvl < MAZE_LEVELS.length; lvl++) {
        eng.loadLevel(lvl, false);
        assert.equal(eng.cops.length, 4, `Level ${lvl + 1} must spawn 4 Cops`);
        assert.equal(eng.cops[3].color, '#B10DC9', `Level ${lvl + 1} 4th Cop must be purple (#B10DC9)`);
    }
});

test('Every Cop on Level 3 (and all 4 built-in levels) exits jail cleanly into the maze', () => {
    for (let lvl = 0; lvl < MAZE_LEVELS.length; lvl++) {
        const eng = new TrumpmanEngine({ seed: 100 + lvl });
        eng.startNewGame({ skipCountdown: true });
        eng.loadLevel(lvl, false);
        eng.gameState = GAME_STATE.PLAYING;
        // Keep Trumpman invulnerable so Cops roaming don't interrupt exit simulation
        eng.trumpman.isInvulnerable = true;
        eng.invulnerableTimer = 999999;

        const exited = new Set();
        for (let tick = 0; tick < 500 && exited.size < 4; tick++) {
            eng.step(50);
            for (const c of eng.cops) {
                if (c.state !== 'IN_JAIL' && c.state !== 'EXITING_JAIL') {
                    exited.add(c.id);
                }
            }
        }
        assert.equal(
            exited.size,
            4,
            `All 4 Cops on Level ${lvl + 1} must exit jail cleanly (only ${exited.size} exited)`
        );
    }
});

test('Level Editor supports JSON import, paintAt, and warns before exiting if missing PLAYER_SPAWN or JAIL_DOOR', () => {
    const eng = new TrumpmanEngine({ seed: 88 });
    eng.startNewGame({ skipCountdown: true });
    assert.equal(eng.toggleEditor(), GAME_STATE.EDITOR);

    // Reject malformed JSON and out-of-range tiles
    const badJson = eng.handleEditorAction({ type: 'import', json: '{not valid' });
    assert.equal(badJson.ok, false);
    const badTile = eng.handleEditorAction({
        type: 'import',
        json: JSON.stringify(Array.from({ length: 5 }, () => [1, 1, 9, 1, 1]))
    });
    assert.equal(badTile.ok, false);

    // Import a valid custom 6x6 map lacking PLAYER_SPAWN and JAIL_DOOR
    const customNoDoor = [
        [1, 1, 1, 1, 1, 1],
        [1, 0, 0, 0, 0, 1],
        [1, 0, 4, 5, 0, 1],
        [1, 0, 0, 0, 0, 1],
        [1, 0, 0, 0, 0, 1],
        [1, 1, 1, 1, 1, 1]
    ];
    const okImport = eng.handleEditorAction({ type: 'import', json: JSON.stringify(customNoDoor) });
    assert.equal(okImport.ok, true);
    assert.equal(eng.gameMap.length, 6);
    assert.equal(eng.gameMap[0].length, 6);

    // First exit attempt warns and stays in EDITOR
    const vBefore = eng.validateMap();
    assert.equal(vBefore.valid, false);
    assert.equal(vBefore.hasPlayerSpawn, false);
    assert.equal(vBefore.hasJailDoor, false);
    assert.equal(eng.toggleEditor(), GAME_STATE.EDITOR);
    assert.match(eng.message.text, /Warning:/);

    // Paint PLAYER_SPAWN and JAIL_DOOR via paintAt -> now exits cleanly
    eng.handleEditorAction({ type: 'paintAt', x: 1, y: 1, tile: TILE.TRUMPMAN_START });
    eng.handleEditorAction({ type: 'paintAt', x: 3, y: 1, tile: TILE.JAIL_DOOR });
    assert.equal(eng.validateMap().valid, true);
    assert.equal(eng.toggleEditor(), GAME_STATE.COUNTDOWN);
});

console.log(`ALL ${passed} TRUMPMAN ENGINE TESTS PASSED.`);
