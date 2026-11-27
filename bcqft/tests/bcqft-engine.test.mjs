import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    BcqftEngine,
    GAME_WIDTH,
    GROUND_Y,
    PLAYER_STAND_HEIGHT,
    PLAYER_DUCK_HEIGHT,
    DEFAULT_SPEED,
    MIN_SPEED,
    MAX_SPEED,
    INITIAL_SPAWN_INTERVAL_MS,
    GAME_OVER_MODAL_DELAY_MS
} from '../bcqft-engine.js';

function makeSeededRng(seed = 42) {
    let s = seed >>> 0;
    return () => {
        s = (1664525 * s + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

describe('BcqftEngine (Thor\'s Patrol)', () => {
    it('initializes with clean default state', () => {
        const engine = new BcqftEngine({ rng: makeSeededRng(1) });
        assert.equal(engine.running, true);
        assert.equal(engine.gameOver, false);
        assert.equal(engine.score, 0);
        assert.equal(engine.speed, DEFAULT_SPEED);
        assert.equal(engine.player.y, GROUND_Y);
        assert.equal(engine.player.height, PLAYER_STAND_HEIGHT);
        assert.equal(engine.clouds.length, 5);
        assert.equal(engine.obstacles.length, 0);
    });

    it('jumps smoothly, prevents double-jump mid-air, and lands back on ground', () => {
        const engine = new BcqftEngine({ rng: makeSeededRng(2) });
        assert.equal(engine.jump(), true);
        assert.equal(engine.player.isJumping, true);
        assert.equal(engine.jump(), false, 'Should not double-jump while airborne');

        let maxY = engine.player.y;
        for (let i = 0; i < 80; i++) {
            engine.step(16.667);
            maxY = Math.max(maxY, engine.player.y);
            if (!engine.player.isJumping) break;
        }
        assert.ok(maxY > GROUND_Y + 150, `Expected high jump apex, got ${maxY}`);
        assert.equal(engine.player.isJumping, false);
        assert.equal(engine.player.y, GROUND_Y);
        assert.equal(engine.player.vy, 0);
    });

    it('supports ducking on ground, blocks ducking mid-air, and stands on jump', () => {
        const engine = new BcqftEngine({ rng: makeSeededRng(3) });
        assert.equal(engine.setDucking(true), true);
        assert.equal(engine.player.isDucking, true);
        assert.equal(engine.player.height, PLAYER_DUCK_HEIGHT);

        // Jumping while ducking should stand up and jump
        assert.equal(engine.jump(), true);
        assert.equal(engine.player.isDucking, false);
        assert.equal(engine.player.height, PLAYER_STAND_HEIGHT);
        assert.equal(engine.setDucking(true), false, 'Cannot duck while airborne');

        // Releasing ducking always resets
        assert.equal(engine.setDucking(false), true);
        assert.equal(engine.player.isDucking, false);
    });

    it('clamps manual speed adjustments between MIN_SPEED and MAX_SPEED', () => {
        const engine = new BcqftEngine({ rng: makeSeededRng(4) });
        engine.adjustSpeed(-100);
        assert.equal(engine.speed, MIN_SPEED);
        engine.adjustSpeed(100);
        assert.equal(engine.speed, MAX_SPEED);
    });

    it('detects collisions with rock, cactus, pit, and standing vs ducking under branch', () => {
        // 1. Rock hits standing Thor
        const eRock = new BcqftEngine({ rng: makeSeededRng(5) });
        const rock = eRock.spawnObstacle('rock');
        rock.x = eRock.player.x + 10;
        const rockCol = eRock.checkCollisions();
        assert.equal(rockCol.collided, true);
        assert.match(rockCol.reason, /rock/i);

        // Jumping Thor clears rock
        eRock.player.y = GROUND_Y + 80;
        eRock.player.isJumping = true;
        assert.equal(eRock.checkCollisions().collided, false);

        // 2. Cactus hits standing Thor
        const eCactus = new BcqftEngine({ rng: makeSeededRng(6) });
        const cactus = eCactus.spawnObstacle('cactus');
        cactus.x = eCactus.player.x + 10;
        assert.equal(eCactus.checkCollisions().collided, true);

        // 3. Pit catches grounded Thor when centered over pit, but misses jumping Thor
        const ePit = new BcqftEngine({ rng: makeSeededRng(7) });
        const pit = ePit.spawnObstacle('pit');
        pit.x = ePit.player.x;
        assert.equal(ePit.checkCollisions().collided, true);
        assert.match(ePit.checkCollisions().reason, /pit/i);

        ePit.jump();
        ePit.step(16.667);
        assert.equal(ePit.checkCollisions().collided, false);

        // 4. Overhead branch (restored from bcqft.htm) hits standing Thor and clears ducking Thor
        const eBranch = new BcqftEngine({ rng: makeSeededRng(8) });
        const branch = eBranch.spawnObstacle('branch');
        branch.x = eBranch.player.x + 5;
        assert.equal(eBranch.checkCollisions().collided, true, 'Standing Thor must hit low branch');
        assert.match(eBranch.checkCollisions().reason, /branch/i);

        eBranch.setDucking(true);
        assert.equal(eBranch.checkCollisions().collided, false, 'Ducking Thor must safely clear low branch');
    });

    it('scores cleared obstacles, updates highScore, and preserves speed scaling across manual adjustments', () => {
        const engine = new BcqftEngine({ rng: makeSeededRng(9) });
        const initialInterval = engine.spawnIntervalMs;
        assert.equal(initialInterval, INITIAL_SPAWN_INTERVAL_MS);

        // Pass 7 branches while ducking to hit milestone
        engine.setDucking(true);
        for (let i = 0; i < 7; i++) {
            const b = engine.spawnObstacle('branch');
            b.x = engine.player.x - b.width + 1; // Just about to clear playerMidX
            engine.step(16.667);
        }

        assert.equal(engine.score, 7);
        assert.equal(engine.highScore, 7);
        assert.ok(engine.speed > DEFAULT_SPEED, 'Speed should increase at 7-point milestone');
        assert.ok(engine.spawnIntervalMs < initialInterval, 'Spawn interval should tighten at milestone');

        // Manual speed nudge should step from updated baseSpeed (fixing bcqft1.htm snap-back bug)
        const expectedAfterNudge = Number((engine.speed + 0.25).toFixed(2));
        engine.adjustSpeed(0.25);
        assert.equal(engine.speed, expectedAfterNudge);
    });

    it('runs death animation, bounces wheel on ground level, shows modal, and resets cleanly', () => {
        const engine = new BcqftEngine({ rng: makeSeededRng(10) });
        engine.score = 12;
        engine.triggerGameOver('Hit a rock!');

        assert.equal(engine.running, false);
        assert.equal(engine.gameOver, true);
        assert.equal(engine.highScore, 12);
        assert.equal(engine.fallenThor.active, true);
        assert.equal(engine.bouncingWheel.active, true);
        assert.equal(engine.bouncingWheel.floorY, GROUND_Y, 'Wheel should bounce on ground surface for rock hit');
        assert.equal(engine.showGameOverModal, false);

        // Advance until modal appears
        const steps = Math.ceil(GAME_OVER_MODAL_DELAY_MS / 16.667) + 5;
        for (let i = 0; i < steps; i++) {
            engine.step(16.667);
            assert.ok(engine.bouncingWheel.y >= GROUND_Y - 0.001, 'Wheel must not sink below groundY');
        }
        assert.equal(engine.showGameOverModal, true);

        // Reset restores active play and keeps highScore
        engine.reset();
        assert.equal(engine.running, true);
        assert.equal(engine.gameOver, false);
        assert.equal(engine.showGameOverModal, false);
        assert.equal(engine.score, 0);
        assert.equal(engine.highScore, 12);
    });

    it('is frame-rate independent between 60Hz and 120Hz steps', () => {
        const e60 = new BcqftEngine({ rng: makeSeededRng(11) });
        const e120 = new BcqftEngine({ rng: makeSeededRng(11) });
        const o60 = e60.spawnObstacle('rock');
        const o120 = e120.spawnObstacle('rock');

        for (let i = 0; i < 30; i++) e60.step(16.6667);
        for (let i = 0; i < 60; i++) e120.step(8.33335);

        assert.ok(Math.abs(o60.x - o120.x) < 0.01, `Obstacle X drifted: ${o60.x} vs ${o120.x}`);
        assert.ok(Math.abs(e60.mountainsX - e120.mountainsX) < 0.01, 'Mountains parallax drifted');
        assert.ok(o60.x < GAME_WIDTH, 'Obstacle should have scrolled left');
    });

    it('supports ready state (autoStart: false), start(), and pause toggling cleanly', () => {
        const engine = new BcqftEngine({ rng: makeSeededRng(12), autoStart: false });
        assert.equal(engine.started, false);
        assert.equal(engine.running, false);
        assert.equal(engine.paused, false);
        assert.equal(engine.jump(), false, 'Cannot jump before starting');

        // Stepping while ready must not spawn obstacles or move mountains
        for (let i = 0; i < 200; i++) engine.step(20);
        assert.equal(engine.obstacles.length, 0);
        assert.equal(engine.mountainsX, 0);
        assert.equal(engine.gameOver, false);

        // Start play
        assert.equal(engine.start(), true);
        assert.equal(engine.started, true);
        assert.equal(engine.running, true);
        assert.equal(engine.setDucking(true), true);

        // Pause freezes simulation and releases ducking
        assert.equal(engine.togglePause(), true);
        assert.equal(engine.paused, true);
        assert.equal(engine.player.isDucking, false);
        const obs = engine.spawnObstacle('rock');
        const obsX = obs.x;
        engine.step(30);
        assert.equal(obs.x, obsX, 'Obstacle must not move while paused');

        // Resume advances simulation again
        assert.equal(engine.togglePause(), false);
        assert.equal(engine.paused, false);
        engine.step(30);
        assert.ok(obs.x < obsX, 'Obstacle should resume scrolling after unpause');
    });

    it('reports milestoneReached on 7th point and wheelBounced during death animation', () => {
        const engine = new BcqftEngine({ rng: makeSeededRng(13) });
        engine.setDucking(true);
        let sawMilestone = false;
        for (let i = 0; i < 7; i++) {
            const b = engine.spawnObstacle('branch');
            b.x = engine.player.x - b.width + 1;
            const res = engine.step(16.667);
            if (res.milestoneReached) sawMilestone = true;
        }
        assert.equal(sawMilestone, true, 'Expected milestoneReached on 7th cleared obstacle');

        engine.triggerGameOver('Hit a rock!');
        let bounces = 0;
        for (let i = 0; i < 120; i++) {
            const res = engine.step(16.667);
            if (res.wheelBounced) bounces++;
        }
        assert.ok(bounces >= 1, `Expected wheelBounced SFX triggers during crash, got ${bounces}`);
    });
});
