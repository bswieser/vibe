import assert from 'node:assert/strict';
import {
    ApeAscendEngine,
    createSeededRng,
    getStageConfig,
    JUMP_OVER_SCORE,
    STAGE_CLEAR_BONUS,
    INITIAL_LIVES
} from '../ape-engine.js';

function testInitialStateAndMovement() {
    const engine = new ApeAscendEngine({ rng: createSeededRng(42) });
    const s0 = engine.getState();
    assert.equal(s0.status, 'PLAYING');
    assert.equal(s0.lives, INITIAL_LIVES);
    assert.equal(s0.score, 0);
    assert.equal(s0.stage, 1);

    const startX = s0.player.x;
    for (let i = 0; i < 10; i++) engine.step({ right: true });
    assert.ok(engine.getState().player.x > startX, 'Player should move right');

    const midX = engine.getState().player.x;
    for (let i = 0; i < 5; i++) engine.step({ left: true });
    assert.ok(engine.getState().player.x < midX, 'Player should move left');
}

function testJumpAndSoundQueue() {
    const engine = new ApeAscendEngine({ rng: createSeededRng(7) });
    const groundY = engine.getState().player.y;
    engine.step({ jump: true });
    const afterJump = engine.getState();
    assert.ok(afterJump.player.y < groundY, 'Player should rise after jumping');
    assert.equal(afterJump.player.onGround, false);
    const events = engine.drainSoundEvents();
    assert.ok(events.includes('jump'), 'Jumping should enqueue jump sound event');
    assert.equal(engine.drainSoundEvents().length, 0, 'drainSoundEvents should clear queue');

    // Step until landing
    for (let i = 0; i < 50; i++) engine.step({});
    assert.equal(engine.getState().player.onGround, true, 'Player should land back on ground');
}

function testLadderClimbing() {
    const engine = new ApeAscendEngine({ rng: createSeededRng(10) });
    // Position player at base of first ladder (x=600..640, y=430..550)
    engine.player.x = 608;
    engine.player.y = 550 - engine.player.h;
    engine.player.onGround = true;

    const startY = engine.player.y;
    for (let i = 0; i < 20; i++) engine.step({ up: true });
    assert.ok(engine.player.y < startY - 30, 'Player should climb up the ladder');
    assert.equal(engine.player.isClimbing, true);

    // Finish climbing to the top of the ladder
    for (let i = 0; i < 30; i++) engine.step({ up: true });
    assert.equal(engine.player.y + engine.player.h, 430, 'Player should step onto L1 platform');
    assert.equal(engine.player.isClimbing, false);

    // Climb back down through top of ladder
    for (let i = 0; i < 15; i++) engine.step({ down: true });
    assert.ok(engine.player.y + engine.player.h > 435, 'Player should climb down through top of ladder');
}

function testBarrelSpawningRollingAndLadderDrop() {
    // Always return 0.1 so deterministic 40% ladder drop triggers reliably
    const engine = new ApeAscendEngine({ rng: () => 0.1 });
    const cfg = getStageConfig(1);

    for (let i = 0; i < cfg.barrelInterval; i++) engine.step({});
    assert.equal(engine.barrels.length, 1, 'Barrel should spawn on barrelInterval frame');

    const b0x = engine.barrels[0].x;
    for (let i = 0; i < 10; i++) engine.step({});
    assert.ok(engine.barrels[0].x > b0x, 'Barrel should roll right across L3');

    // Place a barrel right before the L3 ladder (x=600..640, y=190) and verify deterministic drop
    engine.barrels = [{
        x: 605,
        y: 190 - 24,
        w: 24,
        h: 24,
        vx: 3,
        vy: 0,
        onGround: true,
        ladderDelay: 0,
        storedVx: 0,
        jumpedOver: false,
        rotation: 0
    }];
    engine.step({});
    assert.equal(engine.barrels[0].vx, 0, 'Barrel should drop straight down ladder when RNG < ladderDropChance');
    assert.equal(engine.barrels[0].storedVx, -3, 'Barrel should reverse stored horizontal velocity');
}

function testJumpOverBarrelScoreAndHighScore() {
    let savedHigh = 0;
    const engine = new ApeAscendEngine({
        rng: createSeededRng(99),
        highScore: 0,
        onHighScoreChange: (v) => { savedHigh = v; }
    });

    // Place player airborne directly above a barrel on the ground
    engine.player.x = 200;
    engine.player.y = 550 - 32 - 34;
    engine.player.vy = 0;
    engine.player.onGround = false;
    engine.barrels = [{
        x: 200,
        y: 550 - 24,
        w: 24,
        h: 24,
        vx: -3,
        vy: 0,
        onGround: true,
        ladderDelay: 0,
        storedVx: 0,
        jumpedOver: false,
        rotation: 0
    }];

    engine.step({});
    assert.equal(engine.score, JUMP_OVER_SCORE, 'Jumping over barrel should award +100');
    assert.equal(engine.highScore, JUMP_OVER_SCORE);
    assert.equal(savedHigh, JUMP_OVER_SCORE, 'High score callback should fire');
    assert.ok(engine.drainSoundEvents().includes('score'));

    // Jumping over the same barrel a second frame should not double-score
    engine.step({});
    assert.equal(engine.score, JUMP_OVER_SCORE);
}

function testLivesInvulnerabilityAndVoidDeath() {
    const engine = new ApeAscendEngine({ rng: createSeededRng(123) });

    // Trigger barrel collision
    engine.barrels = [{
        x: engine.player.x,
        y: engine.player.y,
        w: 24,
        h: 24,
        vx: 0,
        vy: 0,
        onGround: true,
        ladderDelay: 0,
        storedVx: 0,
        jumpedOver: false,
        rotation: 0
    }];
    engine.step({});
    assert.equal(engine.lives, 2, 'Hit should decrement lives to 2');
    assert.equal(engine.status, 'PLAYING');
    assert.ok(engine.player.invulnFrames > 0, 'Respawn should grant brief invulnerability');
    assert.ok(engine.drainSoundEvents().includes('hit'));

    // While invulnerable, barrel overlap should NOT hurt player
    engine.barrels = [{
        x: engine.player.x,
        y: engine.player.y,
        w: 24,
        h: 24,
        vx: 0,
        vy: 0,
        onGround: true,
        ladderDelay: 0,
        storedVx: 0,
        jumpedOver: false,
        rotation: 0
    }];
    engine.step({});
    assert.equal(engine.lives, 2, 'Invulnerability should prevent immediate second hit');

    // Fall into void twice to exhaust remaining lives
    engine.player.invulnFrames = 0;
    engine.player.y = 650;
    engine.step({});
    assert.equal(engine.lives, 1);

    engine.player.invulnFrames = 0;
    engine.player.y = 650;
    engine.step({});
    assert.equal(engine.lives, 0);
    assert.equal(engine.status, 'GAME_OVER');
}

function testStageClearAndProgressiveDifficulty() {
    const engine = new ApeAscendEngine({ rng: createSeededRng(5) });
    // Move player directly onto Princess
    engine.player.x = engine.princess.x;
    engine.player.y = engine.princess.y;
    engine.step({});

    assert.equal(engine.status, 'STAGE_CLEAR');
    assert.equal(engine.score, STAGE_CLEAR_BONUS);
    assert.ok(engine.drainSoundEvents().includes('win'));

    const stage1Cfg = getStageConfig(1);
    engine.nextStage();
    const s2 = engine.getState();
    assert.equal(s2.stage, 2);
    assert.equal(s2.status, 'PLAYING');
    assert.equal(s2.score, STAGE_CLEAR_BONUS, 'Score should persist into next stage');
    assert.ok(s2.barrelInterval < stage1Cfg.barrelInterval, 'Stage 2 should have faster barrel cadence');
    assert.ok(s2.barrelSpeed > stage1Cfg.barrelSpeed, 'Stage 2 should have faster barrels');
}

function testPauseAndRestart() {
    const engine = new ApeAscendEngine({ rng: createSeededRng(11) });
    engine.togglePause();
    assert.equal(engine.status, 'PAUSED');
    const framesBefore = engine.frames;
    engine.step({ right: true });
    assert.equal(engine.frames, framesBefore, 'Paused engine must not advance frames');

    engine.togglePause();
    assert.equal(engine.status, 'PLAYING');
    engine.step({ right: true });
    assert.equal(engine.frames, framesBefore + 1);

    engine.restart();
    assert.equal(engine.stage, 1);
    assert.equal(engine.score, 0);
    assert.equal(engine.lives, INITIAL_LIVES);
}

testInitialStateAndMovement();
testJumpAndSoundQueue();
testLadderClimbing();
testBarrelSpawningRollingAndLadderDrop();
testJumpOverBarrelScoreAndHighScore();
testLivesInvulnerabilityAndVoidDeath();
testStageClearAndProgressiveDifficulty();
testPauseAndRestart();

console.log('PASS: ApeAscend unit tests (8/8 suites passed)');
