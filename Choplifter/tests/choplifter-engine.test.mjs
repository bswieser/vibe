import test from 'node:test';
import assert from 'node:assert/strict';
import {
    ChoplifterGame,
    ORIENTATION_RIGHT,
    ORIENTATION_LEFT,
    ORIENTATION_FORWARD,
    HOSTAGES_PER_BUILDING,
    LEVEL_TRANSITION_FRAMES,
    PLAYER_DEATH_FRAMES,
    createSeededRng
} from '../choplifter-engine.js';
import {
    APACHE_SPECS,
    buildApacheAirframeSegments,
    projectApacheWireframe,
    generateApacheSVG,
    getTargetYawForOrientation
} from '../apache-model.js';

test('Level 1 starts cleanly over the Helipad clear of the BASE building, facing right', () => {
    const game = new ChoplifterGame({ rng: createSeededRng(10) });
    assert.equal(game.currentLevel, 1);
    assert.equal(game.worldWidth, 2400);
    assert.equal(game.helicopter.type, 'player');
    assert.equal(game.helicopter.health, 100);
    assert.equal(game.helicopter.logicalOrientation, ORIENTATION_RIGHT);
    assert.ok(
        game.helicopter.worldX - game.helicopter.width / 2 > game.base.worldX + game.base.width,
        'Helicopter must spawn clear of the BASE building wall (centered above Helipad)'
    );
    assert.equal(game.base.isAtBase(game.helicopter.worldX), true, 'Helipad counts as Base drop-off zone');
    assert.equal(game.hostageBuildings.length, 1);
    assert.equal(game.totalHostagesInLevel, HOSTAGES_PER_BUILDING);
    assert.equal(game.tanks.length, 1);
    assert.equal(game.tank.health, 75);
    assert.equal(game.enemyChopper, null);
});

test('orientation turning works via both double-tap arrows and R-key cycle', () => {
    const game = new ChoplifterGame({ rng: createSeededRng(11) });
    assert.equal(game.helicopter.logicalOrientation, ORIENTATION_RIGHT);

    // Double-tap Left turns Right -> Forward
    game.handleTapLeft(1000);
    assert.equal(game.handleTapLeft(1150), true);
    assert.equal(game.helicopter.isTurning, true);
    for (let i = 0; i < 15; i++) game.step({});
    assert.equal(game.helicopter.isTurning, false);
    assert.equal(game.helicopter.logicalOrientation, ORIENTATION_FORWARD);

    // Double-tap Left again turns Forward -> Left
    game.handleTapLeft(2000);
    assert.equal(game.handleTapLeft(2120), true);
    for (let i = 0; i < 15; i++) game.step({});
    assert.equal(game.helicopter.logicalOrientation, ORIENTATION_LEFT);

    // Convenience rotatePlayerOrientation cycles Left -> Right -> Forward
    assert.equal(game.rotatePlayerOrientation(), true);
    for (let i = 0; i < 15; i++) game.step({});
    assert.equal(game.helicopter.logicalOrientation, ORIENTATION_RIGHT);

    assert.equal(game.rotatePlayerOrientation(), true);
    for (let i = 0; i < 15; i++) game.step({});
    assert.equal(game.helicopter.logicalOrientation, ORIENTATION_FORWARD);
});

test('breaching bunker, gentle auto-land, boarding hostages, takeoff, and Helipad rescue advances level', () => {
    const game = new ChoplifterGame({ rng: createSeededRng(22) });
    const bldg = game.hostageBuildings[0];
    // Neutralize tank and prevent reinforcements for isolated rescue test
    game.tank.health = 0;
    game.tankSpawnConfig.spawnedCount = game.tankSpawnConfig.maxTotal;

    // Damage bunker until open
    game.damageBuilding(bldg, 75);
    assert.equal(bldg.isOpen, true);
    assert.equal(game.hostages.length, HOSTAGES_PER_BUILDING);
    assert.equal(game.hostages[0].worldY, game.groundLevel, 'Hostages should stand directly on groundLevel');

    // Move chopper near bunker (~90px to the left) and gently descend with ArrowDown -> auto-lands!
    game.helicopter.worldX = bldg.worldX - 40;
    game.helicopter.worldY = game.groundLevel - game.helicopter.height / 2 - 12;
    game.helicopter.velocityY = 0.6;
    for (let i = 0; i < 20 && !game.helicopter.landed; i++) {
        game.step({ ArrowDown: true });
    }
    assert.equal(game.helicopter.landed, true, 'Gentle descent while holding ArrowDown should auto-land');

    // Step until hostages run toward chopper, then press ArrowUp to verify auto-takeoff + resume wandering
    game.step({});
    assert.ok(game.hostages.some(h => h.isRunningToChopper), 'Hostages near landed chopper should run to board');
    game.step({ ArrowUp: true });
    assert.equal(game.helicopter.landed, false, 'Pressing ArrowUp while landed should automatically take off');
    game.step({});
    assert.equal(game.hostages.some(h => h.isRunningToChopper), false, 'Hostages should resume wandering after takeoff');

    // Land with Space (within 30px forgiving window) and board all 8 hostages
    game.helicopter.worldY = game.groundLevel - game.helicopter.height / 2 - 22;
    assert.equal(game.toggleLanding(), true);
    for (let i = 0; i < 120 && game.helicopter.hostages.length < HOSTAGES_PER_BUILDING; i++) {
        game.step({});
    }
    assert.equal(game.helicopter.hostages.length, HOSTAGES_PER_BUILDING);
    assert.equal(game.score.onboard, HOSTAGES_PER_BUILDING);

    // Lift off, fly to Helipad, land to release hostages
    game.toggleLanding();
    game.helicopter.worldX = game.base.helipadCenterX;
    game.helicopter.worldY = game.groundLevel - game.helicopter.height / 2 - 8;
    game.toggleLanding();
    assert.equal(game.helicopter.hostages.length, 0);
    assert.equal(game.disembarkingHostages.length, HOSTAGES_PER_BUILDING);

    // Step until all hostages reach base door -> triggers Level 1 Cleared transition
    for (let i = 0; i < 160 && !game.levelTransitionActive; i++) {
        game.step({});
    }
    assert.equal(game.score.rescued, HOSTAGES_PER_BUILDING);
    assert.equal(game.levelTransitionActive, true);
    assert.match(game.levelMessage, /Level 1 Cleared/);

    // Step through transition timer to enter Level 2
    for (let i = 0; i < LEVEL_TRANSITION_FRAMES + 2; i++) {
        game.step({});
    }
    assert.equal(game.levelTransitionActive, false);
    assert.equal(game.currentLevel, 2);
    assert.equal(game.hostageBuildings.length, 2);
    assert.ok(game.enemyChopper, 'Level 2 should spawn an enemy chopper');
});

test('tank combat: standoff aiming hits landed chopper, tank contact hurts, explosion timer is ~55 frames, and reinforcements respect caps', () => {
    const game = new ChoplifterGame({ rng: createSeededRng(44) });

    // 1. Tank firing at a landed chopper outside safe zone reliably scores hits (no barrel overshoot!)
    const tank = game.tank;
    game.helicopter.worldX = 700;
    game.helicopter.worldY = game.groundLevel - game.helicopter.height / 2 - 8;
    game.helicopter.landed = true;
    tank.worldX = 830;
    tank.turretAngle = Math.PI;
    tank.fireCooldown = 0;

    const startHp = game.helicopter.health;
    for (let i = 0; i < 60; i++) game.step({});
    assert.ok(game.helicopter.health < startHp, 'Tank shells must reliably hit a landed helicopter outside Safe Zone');

    // 2. Tank direct collision deals contact damage and knocks chopper back
    const hpBeforeBump = game.helicopter.health;
    game.helicopter.contactCooldown = 0;
    game.helicopter.worldX = tank.worldX;
    game.helicopter.worldY = tank.worldY - 6;
    game.step({});
    assert.equal(game.helicopter.health, hpBeforeBump - 25, 'Direct tank collision should deal 25 damage');

    // 3. Bomb splash destroys tank in open ground and spawns properly-timed explosion (not 3500 frames!)
    tank.worldX = 1200;
    game.helicopter.health = 100;
    game.helicopter.worldX = tank.worldX + 35;
    game.helicopter.worldY = game.groundLevel - 80;
    game.helicopter.velocityX = 0;
    game.helicopter.velocityY = 0;
    game.helicopter.landed = false;
    game.helicopter.logicalOrientation = ORIENTATION_FORWARD;
    game.helicopter.fireCooldown = 0;
    tank.health = 40;
    const bomb = game.firePlayerWeapon();
    assert.ok(bomb && bomb.isBomb);
    for (let i = 0; i < 30; i++) game.step({});
    assert.equal(tank.health, 0, 'Bomb splash damage should destroy nearby tank');
    const explosion = game.effects.find(e => e.type === 'explosion');
    assert.ok(explosion, 'Destroyed tank should spawn an explosion effect');
    assert.ok(explosion.maxTimer <= 80, `Explosion maxTimer (${explosion.maxTimer}) must be ~55 frames, not 3500`);

    // 4. Tank reinforcement spawns from Enemy Base after respawnDelayFrames, capped at Level 1 maxTotal (2)
    for (let i = 0; i < game.tankSpawnConfig.respawnDelayFrames + 5; i++) {
        game.step({});
    }
    assert.equal(game.tanks.filter(t => t.health > 0).length, 1, 'Level 1 should deploy 1 reinforcement tank');
    assert.equal(game.tankSpawnConfig.spawnedCount, 2);

    // Destroy second tank -> no 3rd tank should spawn on Level 1
    game.damageTank(200);
    for (let i = 0; i < game.tankSpawnConfig.respawnDelayFrames + 20; i++) {
        game.step({});
    }
    assert.equal(game.tanks.filter(t => t.health > 0).length, 0, 'Level 1 tank reinforcements must respect maxTotal cap');
});

test('player destruction plays visible explosion sequence before Game Over, and hard landing / shot-down reasons stay accurate', () => {
    const game = new ChoplifterGame({ rng: createSeededRng(55) });

    // Hard landing death triggers playerDying explosion first, then Game Over
    game.helicopter.health = 15;
    game.helicopter.worldY = game.groundLevel - game.helicopter.height / 2 - 7;
    game.helicopter.velocityY = 2.5;
    game.step({});
    assert.equal(game.playerDying, true, 'Player death should start visible explosion sequence');
    assert.equal(game.gameOver, false, 'Game Over overlay waits for explosion sequence');
    assert.ok(game.effects.some(e => e.type === 'explosion'), 'Player death must spawn visible explosion');

    for (let i = 0; i < PLAYER_DEATH_FRAMES + 2; i++) game.step({});
    assert.equal(game.gameOver, true);
    assert.match(game.gameOverMessage, /hard landing/i);

    // Restart clears state and allows shot-down test
    game.restart();
    assert.equal(game.gameOver, false);
    assert.equal(game.playerDying, false);
    assert.equal(game.helicopter.health, 100);

    game.helicopter.worldX = 500;
    game.helicopter.health = 20;
    game.bullets.push({
        prevWorldX: game.helicopter.worldX - 5,
        prevWorldY: game.helicopter.worldY,
        worldX: game.helicopter.worldX,
        worldY: game.helicopter.worldY,
        width: 6,
        height: 6,
        speedX: 4,
        speedY: 0,
        damage: 20,
        isPlayerBullet: false,
        isBomb: false,
        isShell: true,
        color: 'orangered',
        remove: false
    });
    game.step({});
    assert.equal(game.playerDying, true);
    for (let i = 0; i < PLAYER_DEATH_FRAMES + 2; i++) game.step({});
    assert.equal(game.gameOver, true);
    assert.match(game.gameOverMessage, /shot down/i);
});

test('Level 2 enemy chopper recognizes player target and actively tracks player altitude', () => {
    const game = new ChoplifterGame({ rng: createSeededRng(33) });
    game.initLevel(2);
    assert.ok(game.enemyChopper);

    game.helicopter.worldX = game.enemyChopper.worldX - 300;
    game.helicopter.worldY = game.groundLevel - 40;
    const startEnemyY = game.enemyChopper.worldY;

    for (let i = 0; i < 30; i++) {
        game.step({});
    }

    assert.equal(game.enemyChopper.aiState, 'engaging_player');
    assert.equal(game.enemyChopper.targetEntity, game.helicopter);
    assert.ok(game.enemyChopper.worldY > startEnemyY, 'Enemy chopper should descend toward player altitude');
});

test('3D Apache model fixes inverted tail boom taper, connects landing skids to fuselage, and spins horizontal overhead rotor', () => {
    assert.ok(
        APACHE_SPECS.fuselageRootRadius > APACHE_SPECS.tailTipRadius,
        'Tail boom must be wider at the fuselage root than at the tail tip'
    );
    const segs = buildApacheAirframeSegments();
    const boomSegs = segs.filter(s => s.part === 'tailBoom');
    assert.ok(boomSegs.length > 0, 'Tail boom segments must exist');

    const rootPts = boomSegs.flatMap(s => [s.a, s.b]).filter(p => Math.abs(p.x - APACHE_SPECS.fuselageRootX) < 0.05);
    const tipPts = boomSegs.flatMap(s => [s.a, s.b]).filter(p => Math.abs(p.x - APACHE_SPECS.tailTipX) < 0.05);
    const maxRootZ = Math.max(...rootPts.map(p => Math.abs(p.z)));
    const maxTipZ = Math.max(...tipPts.map(p => Math.abs(p.z)));
    assert.ok(maxRootZ > maxTipZ * 2, `Expected root half-width (${maxRootZ}) > 2x tip (${maxTipZ})`);

    const skidSegs = segs.filter(s => s.part === 'landingSkid');
    const attachesToFuselage = skidSegs.some(s =>
        Math.abs(s.a.y - APACHE_SPECS.fuselageBottomY) < 0.01 &&
        Math.abs(s.b.y - APACHE_SPECS.skidBottomY) < 0.01
    );
    assert.equal(attachesToFuselage, true, 'Landing struts must directly connect fuselage bottom to skid runners');

    for (const ori of [0, 10, 2, 11, 1]) {
        const proj = projectApacheWireframe({ yaw: getTargetYawForOrientation(ori), mainRotorAngle: 0.7 });
        assert.ok(proj.length > 60, `Expected > 60 projected edges for orientation ${ori}`);
        assert.ok(proj.every(l => Number.isFinite(l.x1) && Number.isFinite(l.y1) && Number.isFinite(l.x2) && Number.isFinite(l.y2)));
    }
    const svg = generateApacheSVG({ applyDepthEffect: true, applyHeuristics: true });
    assert.ok(svg.startsWith('<svg') && svg.includes('<line'));
});

test('tracks hostagesLost (KIA) when enemies shoot, crush, or bomb hostages and resets on restart', () => {
    const game = new ChoplifterGame({ rng: createSeededRng(88) });
    const bldg = game.hostageBuildings[0];
    game.damageBuilding(bldg, 75);
    assert.equal(game.score.hostagesLost, 0);
    assert.equal(game.hostages.length, HOSTAGES_PER_BUILDING);

    // 1. Enemy shell shoots a hostage outside Safe Zone
    const shotTarget = game.hostages[0];
    shotTarget.worldX = 620;
    shotTarget.worldY = game.groundLevel;
    game.bullets.push({
        prevWorldX: shotTarget.worldX - 6,
        prevWorldY: game.groundLevel - 8,
        worldX: shotTarget.worldX + 2,
        worldY: game.groundLevel - 8,
        width: 6,
        height: 6,
        speedX: 2,
        speedY: 0,
        isPlayerBullet: false,
        isBomb: false,
        isShell: true,
        color: 'orangered',
        remove: false
    });
    game.step({});
    assert.equal(game.score.hostagesLost, 1, 'Enemy bullet killing hostage must increment hostagesLost');

    // 2. Enemy tank crushes a hostage
    const crushTarget = game.hostages[0];
    game.tank.health = 75;
    game.tank.worldX = 950;
    crushTarget.worldX = game.tank.worldX;
    crushTarget.worldY = game.groundLevel;
    game.step({});
    assert.equal(game.score.hostagesLost, 2, 'Tank crushing hostage must increment hostagesLost');

    // 3. Enemy bomb splash kills a hostage
    const bombTarget = game.hostages[0];
    bombTarget.worldX = 1150;
    bombTarget.worldY = game.groundLevel;
    game.bullets.push({
        prevWorldX: bombTarget.worldX,
        prevWorldY: game.groundLevel - 10,
        worldX: bombTarget.worldX,
        worldY: game.groundLevel - 2,
        width: 8,
        height: 8,
        speedX: 0,
        speedY: 5,
        isPlayerBullet: false,
        isBomb: true,
        color: 'orangered',
        remove: false
    });
    game.step({});
    assert.equal(game.score.hostagesLost, 3, 'Enemy bomb splash killing hostage must increment hostagesLost');
    assert.equal(game.hostagesLost, 3, 'hostagesLost getter must match score.hostagesLost');

    // 4. Restart resets hostagesLost to 0
    game.restart();
    assert.equal(game.score.hostagesLost, 0, 'restart() must reset hostagesLost to 0');
});
