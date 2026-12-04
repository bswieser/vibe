import test from 'node:test';
import assert from 'node:assert/strict';
import {
    LEVEL_WIDTH,
    PLAYER_WIDTH,
    PLAYER_HEIGHT,
    LASER_SPEED,
    LASER_MAX_RANGE,
    MAX_LASERS,
    GORGON_WIDTH,
    GORGON_HEIGHT,
    GORGON_SPEED_Y,
    GORGON_DROP_CHANCE,
    MAX_GORGONS,
    GORGON_FIRE_CHANCE,
    HUMAN_WIDTH,
    HUMAN_HEIGHT,
    INITIAL_HUMANS,
    INITIAL_LIVES,
    SCORE_GORGON_KILL,
    SCORE_HUMAN_RESCUE,
    PENALTY_FRIENDLY_FIRE,
    INVULNERABILITY_FRAMES,
    wrapValue,
    wrappedDelta,
    checkWrappedCollision,
    createSeededRng,
    GorgonGame
} from '../gorgon-engine.js';

test('wrapValue and wrappedDelta handle seam crossings accurately', () => {
    assert.equal(wrapValue(-10, 2800), 2790);
    assert.equal(wrapValue(2810, 2800), 10);
    assert.equal(wrapValue(0, 2800), 0);

    // Shortest signed distance across wrap seam
    assert.equal(wrappedDelta(2700, 100, 2800), 200);
    assert.equal(wrappedDelta(100, 2700, 2800), -200);
    assert.equal(wrappedDelta(500, 900, 2800), 400);
    assert.equal(wrappedDelta(900, 500, 2800), -400);
});

test('checkWrappedCollision detects overlap both directly and across world seam', () => {
    const nearEnd = { x: LEVEL_WIDTH - 10, y: 100, width: 20, height: 20 };
    const nearStart = { x: 5, y: 105, width: 20, height: 20 };
    assert.equal(checkWrappedCollision(nearEnd, nearStart, LEVEL_WIDTH), true);

    const farAway = { x: 500, y: 105, width: 20, height: 20 };
    assert.equal(checkWrappedCollision(nearEnd, farAway, LEVEL_WIDTH), false);
});

test('player wraps seamlessly across world bounds and camera follows without snapping', () => {
    const game = new GorgonGame({ rng: createSeededRng(42) });
    game.player.x = LEVEL_WIDTH - 2;
    game.player.dx = 5;
    game.cameraX = LEVEL_WIDTH - 320;
    const camBefore = game.cameraX;

    game.step({ right: true }, 100);
    assert.ok(game.player.x >= 0 && game.player.x < 10, 'Player X should wrap smoothly past LEVEL_WIDTH');
    assert.ok(
        Math.abs(game.cameraX - camBefore) < 50,
        `Camera must not jump across seam (before=${camBefore}, after=${game.cameraX})`
    );
});

test('direction flip respects cooldown and lasers expire after max range', () => {
    const game = new GorgonGame({ rng: createSeededRng(7) });
    assert.equal(game.player.direction, 1);

    assert.equal(game.flipDirection(100), true);
    assert.equal(game.player.direction, -1);
    // Within 200ms cooldown -> rejected
    assert.equal(game.flipDirection(200), false);
    assert.equal(game.player.direction, -1);
    // After cooldown -> allowed
    assert.equal(game.flipDirection(350), true);
    assert.equal(game.player.direction, 1);

    // Fire up to MAX_LASERS
    for (let i = 0; i < MAX_LASERS + 2; i++) {
        game.fireLaser();
    }
    assert.equal(game.lasers.length, MAX_LASERS);

    // Advance enough ticks for lasers to exceed LASER_MAX_RANGE and expire (fixes infinite wrap lockup)
    const ticksToExpire = Math.ceil(LASER_MAX_RANGE / LASER_SPEED) + 2;
    for (let t = 0; t < ticksToExpire; t++) {
        game.updateLasers();
    }
    assert.equal(game.lasers.length, 0, 'Lasers must expire after maxRange instead of locking laser slots');
});

test('laser destroys gorgon, releases captured human into freefall, and player rescue awards points', () => {
    const game = new GorgonGame({ rng: createSeededRng(99) });
    game.gorgons = [];
    game.pellets = [];

    const captive = game.humans[0];
    const gorgon = {
        x: 600,
        y: 120,
        width: GORGON_WIDTH,
        height: GORGON_HEIGHT,
        color: '#FF00FF',
        isTargetingHuman: false,
        targetHuman: captive,
        isReturning: true
    };
    captive.isCaptured = true;
    captive.capturedBy = gorgon;
    captive.x = 605;
    captive.y = 148;
    game.gorgons.push(gorgon);

    // Place laser overlapping gorgon
    game.lasers.push({
        x: 605,
        y: 130,
        width: 12,
        height: 3,
        color: '#FF5555',
        direction: 1,
        distanceTraveled: 0,
        maxRange: LASER_MAX_RANGE
    });

    const events = [];
    game.checkCollisions(events);

    assert.ok(events.includes('gorgon_destroyed'));
    assert.equal(game.score, SCORE_GORGON_KILL);
    assert.equal(game.gorgons.length, 0);
    assert.equal(captive.isCaptured, false);
    assert.equal(captive.isFalling, true);
    assert.equal(captive.capturedBy, null);

    // Move player onto falling human to rescue
    game.player.x = captive.x;
    game.player.y = captive.y;
    const rescueEvents = [];
    game.checkCollisions(rescueEvents);

    assert.ok(rescueEvents.includes('human_saved'));
    assert.equal(game.score, SCORE_GORGON_KILL + SCORE_HUMAN_RESCUE);
    assert.equal(game.humansSaved, 1);
    assert.equal(game.humans.length, INITIAL_HUMANS, 'Humans should replenish after rescue');
});

test('friendly fire penalizes score and clamps at zero', () => {
    const game = new GorgonGame({ rng: createSeededRng(123) });
    game.score = 300;
    const targetHuman = game.humans[0];
    targetHuman.x = 400;
    targetHuman.y = game.groundY - HUMAN_HEIGHT;
    targetHuman.isCaptured = false;
    targetHuman.isFalling = false;

    game.lasers.push({
        x: 400,
        y: targetHuman.y + 4,
        width: 12,
        height: 3,
        color: '#FF5555',
        direction: 1,
        distanceTraveled: 0,
        maxRange: LASER_MAX_RANGE
    });

    const events = [];
    game.checkCollisions(events);
    assert.ok(events.includes('friendly_fire'));
    assert.equal(game.score, Math.max(0, 300 - PENALTY_FRIENDLY_FIRE));
    assert.equal(game.humans.length, INITIAL_HUMANS);
});

test('pellet and gorgon collisions decrement lives, trigger invulnerability, and reach game over', () => {
    const game = new GorgonGame({ rng: createSeededRng(55) });
    assert.equal(game.lives, INITIAL_LIVES);

    // Hit by pellet
    game.pellets.push({
        x: game.player.x + 5,
        y: game.player.y + 5,
        size: 4,
        color: '#FFFF00',
        dx: 0,
        dy: 2
    });
    game.checkCollisions();
    assert.equal(game.lives, INITIAL_LIVES - 1);
    assert.equal(game.invulnerableFrames, INVULNERABILITY_FRAMES);

    // While invulnerable, another pellet should not take a life
    game.pellets.push({
        x: game.player.x + 5,
        y: game.player.y + 5,
        size: 4,
        color: '#FFFF00',
        dx: 0,
        dy: 2
    });
    game.checkCollisions();
    assert.equal(game.lives, INITIAL_LIVES - 1);

    // Expire invulnerability and lose remaining lives -> gameOver
    game.invulnerableFrames = 0;
    game.loseLife();
    game.invulnerableFrames = 0;
    game.loseLife();
    assert.equal(game.lives, 0);
    assert.equal(game.gameOver, true);
    assert.equal(game.gameRunning, false);

    // Subsequent step calls should not mutate player position while gameOver
    const frozenX = game.player.x;
    game.step({ right: true }, 500);
    assert.equal(game.player.x, frozenX);
    assert.equal(PLAYER_WIDTH, 40);
    assert.equal(PLAYER_HEIGHT, 20);
    assert.equal(HUMAN_WIDTH, 8);
});

test('progressive difficulty scales spawn chance, speed, fire chance, and max gorgons with kills and score', () => {
    const game = new GorgonGame({ rng: createSeededRng(2026) });
    const base = game.getDifficultyMetrics();
    assert.equal(base.wave, 1);
    assert.equal(base.difficultyLevel, 1);
    assert.equal(base.maxGorgons, MAX_GORGONS);
    assert.equal(base.spawnChance, GORGON_DROP_CHANCE);
    assert.equal(base.gorgonSpeedY, GORGON_SPEED_Y);
    assert.equal(base.fireChance, GORGON_FIRE_CHANCE);

    // Advance via gorgonsDestroyed
    game.gorgonsDestroyed = 15;
    const mid = game.getDifficultyMetrics();
    assert.ok(mid.wave > base.wave, 'Wave should climb with gorgonsDestroyed');
    assert.equal(mid.difficultyLevel, mid.wave);
    assert.ok(mid.maxGorgons > base.maxGorgons, 'maxGorgons should increase');
    assert.ok(mid.spawnChance > base.spawnChance, 'spawnChance should increase');
    assert.ok(mid.gorgonSpeedY > base.gorgonSpeedY, 'gorgonSpeedY should increase');
    assert.ok(mid.fireChance > base.fireChance, 'fireChance should increase');

    // Verify diving gorgons actually move faster at higher difficulty
    game.gorgons = [{
        x: 500,
        y: 20,
        width: GORGON_WIDTH,
        height: GORGON_HEIGHT,
        color: '#FF00FF',
        isTargetingHuman: false,
        targetHuman: null,
        isReturning: false
    }];
    game.updateGorgons();
    assert.ok(
        game.gorgons[0].y > 20 + GORGON_SPEED_Y,
        'Gorgon vertical dive speed should reflect scaled difficulty'
    );

    // Advance further via score
    game.gorgonsDestroyed = 0;
    game.score = 4000;
    const high = game.getDifficultyMetrics();
    assert.ok(high.wave > mid.wave, 'Wave should also scale when score climbs');

    // Reset restores baseline difficulty
    game.reset();
    assert.equal(game.wave, 1);
    assert.equal(game.difficultyLevel, 1);
    assert.equal(game.getDifficultyMetrics().maxGorgons, MAX_GORGONS);
});

test('spawnGorgon avoids duplicate human targeting while untargeted humans remain available', () => {
    const game = new GorgonGame({ rng: createSeededRng(777) });
    assert.equal(game.humans.length, INITIAL_HUMANS);

    const targets = new Set();
    for (let i = 0; i < INITIAL_HUMANS; i++) {
        const gorgon = game.spawnGorgon(true);
        assert.ok(gorgon, `Gorgon #${i + 1} should spawn`);
        assert.equal(gorgon.isTargetingHuman, true);
        assert.ok(gorgon.targetHuman, 'Gorgon should target a human');
        targets.add(gorgon.targetHuman);
    }

    assert.equal(
        targets.size,
        INITIAL_HUMANS,
        'Each of the first INITIAL_HUMANS Gorgons must target a distinct untargeted human'
    );

    // Once all humans are already targeted, an additional Gorgon falls back to an available human
    const extraGorgon = game.spawnGorgon(true);
    assert.ok(extraGorgon, 'Additional Gorgon should still spawn below maxGorgons');
    assert.ok(game.humans.includes(extraGorgon.targetHuman), 'Fallback target must be a valid available human');
});

test('seamless periodic mountains close smoothly at LEVEL_WIDTH and support terrain height sampling', () => {
    const game = new GorgonGame({ rng: createSeededRng(314) });
    assert.equal(game.mountains.length, 3);
    for (const layer of game.mountains) {
        assert.ok(layer.length >= 20, 'Mountain ridge should have dense jagged vertices');
        assert.equal(layer[0].x, 0, 'Mountain layer starts at x = 0');
        assert.equal(layer[layer.length - 1].x, LEVEL_WIDTH, 'Mountain layer ends at x = LEVEL_WIDTH');
        assert.equal(
            layer[0].height,
            layer[layer.length - 1].height,
            'Mountain height must match seamlessly across wrap seam'
        );
    }
    const hStart = game.getTerrainHeightAt(0, 2);
    const hWrap = game.getTerrainHeightAt(LEVEL_WIDTH, 2);
    assert.equal(hStart, hWrap, 'Terrain height sampling wraps continuously');
});

test('smart bomb clears on-screen gorgons/pellets, releases captives, and auto-facing thrust works', () => {
    const game = new GorgonGame({ rng: createSeededRng(88) });
    assert.equal(game.smartBombs, 3);

    // Auto-facing thrust: left faces -1, right faces +1
    game.step({ left: true }, 100);
    assert.equal(game.player.direction, -1, 'Thrusting left orients ship left');
    game.step({ right: true }, 120);
    assert.equal(game.player.direction, 1, 'Thrusting right orients ship right');

    // Place an on-screen gorgon carrying a human, plus an off-screen gorgon far away
    const captive = game.humans[0];
    const onScreen = {
        x: wrapValue(game.cameraX + 350, LEVEL_WIDTH),
        y: 110,
        width: GORGON_WIDTH,
        height: GORGON_HEIGHT,
        color: '#FF00FF',
        type: 'abductor',
        isTargetingHuman: false,
        targetHuman: captive,
        isReturning: true
    };
    captive.isCaptured = true;
    captive.capturedBy = onScreen;
    const offScreen = {
        x: wrapValue(game.cameraX + 1600, LEVEL_WIDTH),
        y: 110,
        width: GORGON_WIDTH,
        height: GORGON_HEIGHT,
        color: '#FF00FF',
        type: 'abductor',
        isTargetingHuman: false,
        targetHuman: null,
        isReturning: false
    };
    game.gorgons = [onScreen, offScreen];
    game.pellets = [{ x: onScreen.x, y: 140, size: 4, color: '#FFFF00', dx: 0, dy: 2 }];

    const events = [];
    assert.equal(game.triggerSmartBomb(events), true);
    assert.equal(game.smartBombs, 2);
    assert.ok(events.includes('smart_bomb'));
    assert.equal(game.gorgons.length, 1, 'Only off-screen gorgon survives Smart Bomb');
    assert.equal(game.gorgons[0], offScreen);
    assert.equal(game.pellets.length, 0, 'On-screen pellet cleared by Smart Bomb');
    assert.equal(captive.isFalling, true, 'Captive safely released into freefall by Smart Bomb');
});
