import assert from 'node:assert/strict';
import {
    SpaceWarsEngine,
    createSeededRng,
    HYPERSPACE_COOLDOWN,
    MATCH_WIN_SCORE,
    ROUND_RESET_DELAY
} from '../spacewars-engine.js';

function testMovementInertiaAndScreenWrap() {
    const engine = new SpaceWarsEngine({
        rng: createSeededRng(101),
        gravityEnabled: false
    });
    const startRot = engine.player.rotation;
    engine.step({ right: true });
    assert.ok(engine.player.rotation > startRot, 'Player should rotate clockwise');

    const x0 = engine.player.x;
    for (let i = 0; i < 6; i++) engine.step({ thrust: true });
    assert.ok(engine.player.vx > 0 && engine.player.x > x0, 'Thrust should accelerate ship');
    assert.ok(engine.drainSoundEvents().includes('thrust'), 'Thrust should enqueue thrust SFX');

    // Screen wrap right -> left
    engine.player.x = engine.width - 1;
    engine.player.vx = 5;
    engine.player.vy = 0;
    engine.step({});
    assert.ok(engine.player.x < 10, `Expected horizontal wrap, got x=${engine.player.x}`);
}

function testFiringAndSoundQueue() {
    const engine = new SpaceWarsEngine({
        rng: createSeededRng(202),
        gravityEnabled: false
    });
    engine.step({ fire: true });
    assert.equal(engine.player.bullets.length, 1, 'Firing should spawn a bullet');
    assert.ok(engine.drainSoundEvents().includes('fire'), 'Firing should enqueue fire SFX');
    assert.equal(engine.drainSoundEvents().length, 0);

    // Cooldown prevents instant second bullet
    engine.step({ fire: true });
    assert.equal(engine.player.bullets.length, 1, 'Fire cooldown should throttle shots');
}

function testCentralGravityStarPullAndHazard() {
    const engine = new SpaceWarsEngine({
        rng: createSeededRng(303),
        gravityEnabled: true
    });
    // Place player to the left of the star with zero velocity
    engine.player.x = engine.star.x - 100;
    engine.player.y = engine.star.y;
    engine.player.vx = 0;
    engine.player.vy = 0;
    engine.player.invulnFrames = 0;

    engine.step({});
    assert.ok(engine.player.vx > 0, 'Gravity star should pull ship toward center (+x)');

    // Turning gravity off stops pull
    engine.setGravityEnabled(false);
    engine.player.vx = 0;
    engine.player.vy = 0;
    engine.step({});
    assert.equal(engine.player.vx, 0, 'No gravity pull when gravityEnabled is false');

    // Star hazard destroys ship and awards point to opponent
    engine.setGravityEnabled(true);
    engine.player.x = engine.star.x;
    engine.player.y = engine.star.y;
    engine.player.invulnFrames = 0;
    engine.step({});
    assert.equal(engine.aiScore, 1, 'Colliding with gravity star should award point to AI');
    assert.equal(engine.player.alive, false);
    assert.ok(engine.drainSoundEvents().includes('hit'));
}

function testHyperspaceJumpAndCooldown() {
    const engine = new SpaceWarsEngine({
        rng: createSeededRng(404),
        gravityEnabled: true
    });
    const oldX = engine.player.x;
    const oldY = engine.player.y;
    const jumped = engine.triggerHyperspace();
    assert.equal(jumped, true, 'Hyperspace should succeed when off cooldown');
    assert.ok(
        engine.player.x !== oldX || engine.player.y !== oldY,
        'Hyperspace should relocate ship'
    );
    assert.equal(engine.player.hyperspaceCooldown, HYPERSPACE_COOLDOWN);
    assert.ok(engine.drainSoundEvents().includes('hyperspace'));

    // Immediate second jump blocked by cooldown
    assert.equal(engine.triggerHyperspace(), false, 'Hyperspace must respect cooldown');
}

function testDifficultyAndAIBehavior() {
    const engine = new SpaceWarsEngine({
        rng: createSeededRng(505),
        gravityEnabled: false,
        difficulty: 'cadet'
    });
    assert.equal(engine.difficulty, 'cadet');
    assert.equal(engine.setDifficulty('ace'), 'ace');
    assert.equal(engine.setDifficulty('invalid'), 'ace');

    // Run simulation ticks and ensure AI aims, thrusts, or fires
    engine.player.invulnFrames = 0;
    engine.ai.invulnFrames = 0;
    const initAiX = engine.ai.x;
    const initAiY = engine.ai.y;
    for (let i = 0; i < 40; i++) engine.step({});
    assert.ok(
        engine.ai.x !== initAiX || engine.ai.y !== initAiY || engine.ai.bullets.length > 0,
        'AI should actively maneuver and engage'
    );
}

function testBestOf7MatchVictoryAndRestart() {
    const engine = new SpaceWarsEngine({
        rng: createSeededRng(606),
        gravityEnabled: false
    });

    for (let round = 1; round <= MATCH_WIN_SCORE; round++) {
        engine.player.invulnFrames = 0;
        engine.ai.invulnFrames = 0;
        // Put a player bullet right on top of AI
        engine.player.bullets = [{
            x: engine.ai.x,
            y: engine.ai.y,
            vx: 0,
            vy: 0,
            color: '#38bdf8',
            radius: 4,
            life: 20
        }];
        engine.step({});
        assert.equal(engine.p1Score, round);
        assert.ok(engine.particles.length > 0, 'Hit should emit explosion particle burst');

        if (round < MATCH_WIN_SCORE) {
            assert.equal(engine.status, 'PLAYING');
            for (let t = 0; t < ROUND_RESET_DELAY; t++) engine.step({});
            assert.equal(engine.ai.alive, true, 'AI ship should respawn for next round');
        }
    }

    assert.equal(engine.status, 'MATCH_OVER', 'Reaching 4 points should end Best-of-7 match');
    assert.equal(engine.winner, 'PLAYER');
    assert.ok(engine.drainSoundEvents().includes('victory'));

    engine.restartMatch();
    assert.equal(engine.status, 'PLAYING');
    assert.equal(engine.p1Score, 0);
    assert.equal(engine.aiScore, 0);
    assert.equal(engine.winner, null);
}

function testPauseFreezesSimulation() {
    const engine = new SpaceWarsEngine({ rng: createSeededRng(707) });
    engine.togglePause();
    assert.equal(engine.status, 'PAUSED');
    const framesBefore = engine.frames;
    engine.step({ thrust: true, fire: true });
    assert.equal(engine.frames, framesBefore, 'Paused simulation must not advance');
    engine.togglePause();
    assert.equal(engine.status, 'PLAYING');
    engine.step({});
    assert.equal(engine.frames, framesBefore + 1);
}

testMovementInertiaAndScreenWrap();
testFiringAndSoundQueue();
testCentralGravityStarPullAndHazard();
testHyperspaceJumpAndCooldown();
testDifficultyAndAIBehavior();
testBestOf7MatchVictoryAndRestart();
testPauseFreezesSimulation();

console.log('PASS: SpaceWars unit tests (7/7 suites passed)');
