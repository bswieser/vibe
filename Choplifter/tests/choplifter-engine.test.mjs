import test from 'node:test';
import assert from 'node:assert/strict';
import {
    ChoplifterGame,
    ORIENTATION_RIGHT,
    ORIENTATION_LEFT,
    ORIENTATION_FORWARD,
    HOSTAGES_PER_BUILDING,
    LEVEL_TRANSITION_FRAMES,
    createSeededRng
} from '../choplifter-engine.js';

test('initial Level 1 state sets up base, player helicopter, bunker, tank, and no enemy chopper', () => {
    const game = new ChoplifterGame({ rng: createSeededRng(10) });
    assert.equal(game.currentLevel, 1);
    assert.equal(game.worldWidth, 2400);
    assert.equal(game.helicopter.type, 'player');
    assert.equal(game.helicopter.health, 100);
    assert.equal(game.hostageBuildings.length, 1);
    assert.equal(game.totalHostagesInLevel, HOSTAGES_PER_BUILDING);
    assert.ok(game.tank && game.tank.health === 100);
    assert.equal(game.enemyChopper, null);
});

test('orientation turning works via both double-tap arrows and R-key cycle', () => {
    const game = new ChoplifterGame({ rng: createSeededRng(11) });
    assert.equal(game.helicopter.logicalOrientation, ORIENTATION_FORWARD);

    // Double-tap Right turns Forward -> Right
    game.handleTapRight(1000);
    const turnedRight = game.handleTapRight(1150);
    assert.equal(turnedRight, true);
    assert.equal(game.helicopter.isTurning, true);
    for (let i = 0; i < 15; i++) game.step({});
    assert.equal(game.helicopter.isTurning, false);
    assert.equal(game.helicopter.logicalOrientation, ORIENTATION_RIGHT);

    // Double-tap Left turns Right -> Forward
    game.handleTapLeft(2000);
    assert.equal(game.handleTapLeft(2100), true);
    for (let i = 0; i < 15; i++) game.step({});
    assert.equal(game.helicopter.logicalOrientation, ORIENTATION_FORWARD);

    // Convenience rotatePlayerOrientation cycles Forward -> Right
    assert.equal(game.rotatePlayerOrientation(), true);
    for (let i = 0; i < 15; i++) game.step({});
    assert.equal(game.helicopter.logicalOrientation, ORIENTATION_RIGHT);
});

test('breaching bunker, boarding hostages, resuming wander on takeoff, and rescuing at base advances level', () => {
    const game = new ChoplifterGame({ rng: createSeededRng(22) });
    const bldg = game.hostageBuildings[0];
    // Neutralize tank for isolated rescue test
    game.tank.health = 0;

    // Damage bunker until open
    game.damageBuilding(bldg, 100);
    assert.equal(bldg.isOpen, true);
    assert.equal(game.hostages.length, HOSTAGES_PER_BUILDING);

    // Move chopper near bunker and land gently
    game.helicopter.worldX = bldg.worldX + bldg.width / 2;
    game.helicopter.worldY = game.groundLevel - game.helicopter.height / 2 - 8;
    assert.equal(game.toggleLanding(), true);
    assert.equal(game.helicopter.landed, true);

    // Step until at least 1 hostage starts running, then take off to verify they resume wandering
    game.step({});
    const runners = game.hostages.filter(h => h.isRunningToChopper);
    assert.ok(runners.length > 0, 'Hostages near landed chopper should run to board');
    game.toggleLanding(); // Take off
    game.step({});
    assert.equal(game.hostages.some(h => h.isRunningToChopper), false, 'Hostages should resume wandering when chopper takes off');

    // Land again and board all 8 hostages
    game.helicopter.worldY = game.groundLevel - game.helicopter.height / 2 - 8;
    game.toggleLanding();
    for (let i = 0; i < 120 && game.helicopter.hostages.length < HOSTAGES_PER_BUILDING; i++) {
        game.step({});
    }
    assert.equal(game.helicopter.hostages.length, HOSTAGES_PER_BUILDING);
    assert.equal(game.score.onboard, HOSTAGES_PER_BUILDING);

    // Lift off, fly to base, land to release hostages
    game.toggleLanding();
    game.helicopter.worldX = 80;
    game.helicopter.worldY = game.groundLevel - game.helicopter.height / 2 - 8;
    game.toggleLanding();
    assert.equal(game.helicopter.hostages.length, 0);
    assert.equal(game.disembarkingHostages.length, HOSTAGES_PER_BUILDING);

    // Step until all hostages reach base door -> triggers Level 1 Cleared transition
    for (let i = 0; i < 120 && !game.levelTransitionActive; i++) {
        game.step({});
    }
    assert.equal(game.score.rescued, HOSTAGES_PER_BUILDING);
    assert.equal(game.levelTransitionActive, true);
    assert.match(game.levelMessage, /Level 1 Cleared/, 'Banner must show completed level 1, not off-by-one Level 2');

    // Step through transition timer to enter Level 2
    for (let i = 0; i < LEVEL_TRANSITION_FRAMES + 2; i++) {
        game.step({});
    }
    assert.equal(game.levelTransitionActive, false);
    assert.equal(game.currentLevel, 2);
    assert.equal(game.hostageBuildings.length, 2);
    assert.ok(game.enemyChopper, 'Level 2 should spawn an enemy chopper');
});

test('Level 2 enemy chopper recognizes player target and actively tracks player altitude', () => {
    const game = new ChoplifterGame({ rng: createSeededRng(33) });
    game.initLevel(2);
    assert.ok(game.enemyChopper);

    // Place player outside safe zone and lower than enemy chopper
    game.helicopter.worldX = game.enemyChopper.worldX - 300;
    game.helicopter.worldY = game.groundLevel - 40;
    const startEnemyY = game.enemyChopper.worldY;

    for (let i = 0; i < 30; i++) {
        game.step({});
    }

    assert.equal(game.enemyChopper.aiState, 'engaging_player');
    assert.equal(game.enemyChopper.targetEntity, game.helicopter);
    assert.ok(game.enemyChopper.worldY > startEnemyY, 'Enemy chopper should descend toward player altitude instead of holding optimalAltitude');
});

test('weapons firing, tank destruction, hard landing, and bullet game-over reasons work accurately', () => {
    const game = new ChoplifterGame({ rng: createSeededRng(44) });

    // Fire bomb in Forward orientation
    const bomb = game.firePlayerWeapon();
    assert.ok(bomb && bomb.isBomb === true);

    // Damage tank to destruction
    game.damageTank(200);
    assert.equal(game.tank.health, 0);

    // Hard landing damage & message
    game.helicopter.health = 10;
    game.helicopter.worldY = game.groundLevel - game.helicopter.height / 2 - 7;
    game.helicopter.velocityY = 2.4;
    game.step({});
    assert.equal(game.gameOver, true);
    assert.match(game.gameOverMessage, /hard landing/i);

    // Restart clears gameOver and allows shot-down reason test
    game.restart();
    assert.equal(game.gameOver, false);
    assert.equal(game.helicopter.health, 100);

    game.helicopter.worldX = 500; // Outside safe zone
    game.helicopter.health = 10;
    game.bullets.push({
        worldX: game.helicopter.worldX,
        worldY: game.helicopter.worldY,
        width: 5,
        height: 5,
        speedX: 0,
        speedY: 0,
        isPlayerBullet: false,
        isBomb: false,
        color: 'orangered',
        remove: false
    });
    game.step({});
    assert.equal(game.gameOver, true);
    assert.match(game.gameOverMessage, /shot down/i);
});
