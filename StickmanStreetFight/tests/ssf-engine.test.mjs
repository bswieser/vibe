import test from 'node:test';
import assert from 'node:assert/strict';
import {
    SSFGame,
    Bus,
    Helicopter,
    HealthBonus,
    DEFAULT_PLAYER_POSES,
    BUS_HIT_DAMAGE,
    HEALTH_BONUS_RATIO
} from '../ssf-engine.js';

function makeSeededRng(seed = 42) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

test('initial state places player on ground with buildings generated', () => {
    const game = new SSFGame({ width: 600, height: 400, rng: makeSeededRng(1) });
    const snap = game.getSnapshot();
    assert.equal(snap.score, 0);
    assert.equal(snap.health, 100);
    assert.equal(snap.gameOver, false);
    assert.equal(game.player.onGround, true);
    assert.equal(game.player.y, 400 - 40 - 80);
    assert.ok(game.buildings.length > 0);
});

test('movement, camera scrolling, and jumping physics work properly', () => {
    const game = new SSFGame({ width: 600, height: 400, rng: makeSeededRng(2) });
    const startWorldX = game.player.worldX;

    // Move right long enough to cross right scroll threshold and scroll cameraX
    game.setKey('ArrowRight', true);
    for (let i = 0; i < 60; i++) game.step(1 / 60);
    game.setKey('ArrowRight', false);

    assert.ok(game.player.worldX > startWorldX + 100);
    assert.ok(game.cameraX > 0, 'Expected cameraX to scroll right');

    // Jump and land back on ground
    game.setKey('Space', true);
    game.step(1 / 60);
    assert.equal(game.player.isJumping, true);
    assert.equal(game.player.onGround, false);
    assert.ok(game.player.y < 400 - 40 - 80);

    for (let i = 0; i < 90; i++) game.step(1 / 60);
    assert.equal(game.player.onGround, true);
    assert.equal(game.player.isJumping, false);
});

test('player punch deals 15 damage once per swing (no multi-frame instant kill) and awards points on KO', () => {
    const game = new SSFGame({ width: 600, height: 400, rng: makeSeededRng(3) });
    // Spawn an orange mob (60 HP, 10 pts) right in front of the player
    const mob = game.spawnMob(game.player.worldX + 25, game.player.y + 20, 60, 0);
    assert.equal(mob.health, 60);

    assert.equal(game.triggerPunch(), true);
    // Run through the entire 220ms punch animation (15 frames at 60fps)
    for (let i = 0; i < 15; i++) game.step(1 / 60);

    assert.equal(mob.health, 45, 'Single punch should deal exactly 15 damage across the whole swing');
    assert.equal(game.player.isPunching, false);

    // Kick deals 25 damage once
    mob.worldX = game.player.worldX + 25;
    mob.y = game.player.y + 20;
    assert.equal(game.triggerKick(), true);
    for (let i = 0; i < 24; i++) game.step(1 / 60);
    assert.equal(mob.health, 20, 'Single kick should deal exactly 25 damage across the whole swing');

    // Finishing kick KOs the mob and grants 10 points
    mob.worldX = game.player.worldX + 25;
    mob.y = game.player.y + 20;
    game.triggerKick();
    game.step(1 / 60);
    assert.equal(game.mobs.length, 0);
    assert.equal(game.score, 10);
});

test('bus collision deals damage once with cooldown and applies horizontal knockback', () => {
    const game = new SSFGame({ width: 600, height: 400, rng: makeSeededRng(4) });
    game.bus = new Bus(game.cameraX, game.width, game.height, game.groundOffset, game.rng);
    // Position player and entering bus so they overlap right ahead of stopPosition (240)
    game.player.x = 300;
    game.player.worldX = 300;
    game.bus.worldX = 305;
    game.bus.state = 'entering';

    const startX = game.player.x;
    // Step 10 frames — should NOT instant-kill player (cooldown protects subsequent frames)
    for (let i = 0; i < 10; i++) game.step(1 / 60);

    assert.equal(game.player.health, 100 - BUS_HIT_DAMAGE);
    assert.equal(game.gameOver, false);
    assert.notEqual(game.player.x, startX, 'Bus knockback should move player horizontally');
});

test('bus deploys passengers and exits cleanly', () => {
    const game = new SSFGame({ width: 600, height: 400, rng: makeSeededRng(5) });
    game.bus = new Bus(game.cameraX, game.width, game.height, game.groundOffset, game.rng);
    // Give player plenty of HP so bus/deployed mobs don't end the game mid-lifecycle test
    game.player.maxHealth = 1000;
    game.player.health = 1000;

    const expectedPassengers = game.bus.passengersToDeploy;
    for (let i = 0; i < 400; i++) {
        game.step(1 / 30);
        if (!game.bus) break;
    }
    assert.equal(game.bus, null, 'Bus should leave offscreen and clear');
    assert.ok(game.mobs.length >= expectedPassengers || game.score > 0, 'Bus should have deployed mobs');
});

test('helicopter drops parachuting health bonus that heals player on pickup', () => {
    const game = new SSFGame({ width: 600, height: 400, rng: makeSeededRng(6) });
    game.player.health = 50;

    const heli = new Helicopter(game.cameraX + game.width / 2 - 40, 30, 1, game.rng);
    game.helicopters.push(heli);

    // Step until helicopter drops bonus
    for (let i = 0; i < 30; i++) {
        game.step(1 / 60);
        if (game.healthBonuses.length > 0) break;
    }
    assert.equal(game.healthBonuses.length, 1);

    // Place bonus directly above player and step until landed & collected
    const bonus = game.healthBonuses[0];
    bonus.worldX = game.player.worldX + 2;
    bonus.y = game.height - game.groundOffset - bonus.height - 2;
    for (let i = 0; i < 15; i++) game.step(1 / 60);

    assert.equal(game.healthBonuses.length, 0);
    assert.equal(game.player.health, 50 + 100 * HEALTH_BONUS_RATIO);
});

test('pose editor preserves negative angles, edits, exports, resets, and restores gameplay state', () => {
    const game = new SSFGame({ width: 600, height: 400, rng: makeSeededRng(7) });

    game.setEditorActive(true);
    assert.equal(game.isEditorActive, true);
    assert.equal(game.gamePaused, true);
    assert.equal(game.triggerPunch(), false, 'Combat input must be ignored while editor is open');

    // Select kick pose — verify negative leg1 angle (-0.29) is preserved
    const kickPose = game.selectEditingPose('kick');
    assert.equal(kickPose.leg1.angle, DEFAULT_PLAYER_POSES.kick.leg1.angle);
    assert.equal(game.player.isKicking, true);

    // Edit kick pose
    game.updateEditingPose({ torsoLean: 0.25, leg1: { angle: -0.5, bend: 0.4 } });
    const exported = JSON.parse(game.exportPosesJson());
    assert.equal(exported.kick.torsoLean, 0.25);
    assert.equal(exported.kick.leg1.angle, -0.5);

    // Reset kick pose back to default
    game.resetEditingPose('kick');
    assert.equal(game.playerEditablePoses.kick.torsoLean, DEFAULT_PLAYER_POSES.kick.torsoLean);
    assert.equal(game.playerEditablePoses.kick.leg1.angle, DEFAULT_PLAYER_POSES.kick.leg1.angle);

    // Closing editor restores clean gameplay state (isKicking must NOT leak!)
    game.setEditorActive(false);
    assert.equal(game.isEditorActive, false);
    assert.equal(game.gamePaused, false);
    assert.equal(game.player.isKicking, false);
});

test('game over triggers when player health reaches 0 and reset restores full state', () => {
    const game = new SSFGame({ width: 600, height: 400, rng: makeSeededRng(8) });
    game.damageCharacter(game.player, 100, 'left');
    assert.equal(game.gameOver, true);
    assert.equal(game.player.health, 0);

    game.reset();
    assert.equal(game.gameOver, false);
    assert.equal(game.player.health, 100);
    assert.equal(game.score, 0);
});
