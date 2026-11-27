import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    CONFIG,
    aabbOverlap,
    createInitialState,
    computeEggBlockBottomY,
    getEggWorldRect,
    getWaveProfile,
    createSpiderDiveVelocity,
    stepGame,
    proceedToNextWave,
    togglePause,
    resetGame
} from '../spaceeggs-engine.js';

const fixedRng = (val = 0.5) => () => val;

describe('SpaceEggs Engine', () => {
    it('initializes with 10 eggs, 3 ships, wave 1, score 0', () => {
        const state = createInitialState({ rng: fixedRng(0.5) });
        assert.equal(state.eggs.length, CONFIG.EGG_COUNT);
        assert.equal(state.ships, CONFIG.STARTING_SHIPS);
        assert.equal(state.wave, 1);
        assert.equal(state.score, 0);
        assert.equal(state.phase, 'playing');
        assert.equal(state.player.visible, true);
    });

    it('moves player within horizontal canvas bounds and enforces fire cooldown', () => {
        const state = createInitialState({ rng: fixedRng(0.9) });
        const startX = state.player.x;

        stepGame(state, { left: true }, 1000, fixedRng(0.9));
        assert.equal(state.player.x, startX - CONFIG.PLAYER_SPEED);

        // Clamp at left edge
        state.player.x = 2;
        stepGame(state, { left: true }, 1016, fixedRng(0.9));
        assert.equal(state.player.x, 0);

        // Clamp at right edge
        state.player.x = CONFIG.CANVAS_WIDTH;
        stepGame(state, { right: true }, 1032, fixedRng(0.9));
        assert.equal(state.player.x, CONFIG.CANVAS_WIDTH - CONFIG.PLAYER_WIDTH);

        // Fire rate enforcement
        const ev1 = stepGame(state, { fire: true }, 2000, fixedRng(0.9));
        assert.ok(ev1.includes('shoot'));
        assert.equal(state.bullets.length, 1);

        const ev2 = stepGame(state, { fire: true }, 2050, fixedRng(0.9));
        assert.ok(!ev2.includes('shoot'));
        assert.equal(state.bullets.length, 1);

        const ev3 = stepGame(state, { fire: true }, 2250, fixedRng(0.9));
        assert.ok(ev3.includes('shoot'));
        assert.equal(state.bullets.length, 2);
    });

    it('hatches an egg into a diving spider (+5 pts) and destroys spider (+15 pts)', () => {
        const state = createInitialState({ rng: fixedRng(0.9) });
        const targetEgg = state.eggs[0];
        const rect = getEggWorldRect(targetEgg, state.eggBlock);

        // Place bullet so after moving up by BULLET_SPEED it overlaps the egg
        state.bullets.push({
            x: rect.x + 5,
            y: rect.y + 5 + CONFIG.BULLET_SPEED,
            width: CONFIG.BULLET_WIDTH,
            height: CONFIG.BULLET_HEIGHT
        });

        const events = stepGame(state, {}, 1000, fixedRng(0.9));
        assert.ok(events.includes('egg_hatch'));
        assert.equal(state.eggs.length, CONFIG.EGG_COUNT - 1);
        assert.equal(state.spiders.length, 1);
        assert.equal(state.spiders[0].status, 'diving');
        assert.equal(state.score, CONFIG.EGG_HATCH_POINTS);

        // Shoot the newly hatched spider
        const s = state.spiders[0];
        state.bullets.push({
            x: s.x + s.dx + 4,
            y: s.y + s.dy + CONFIG.BULLET_SPEED + 4,
            width: CONFIG.BULLET_WIDTH,
            height: CONFIG.BULLET_HEIGHT
        });
        const ev2 = stepGame(state, {}, 1016, fixedRng(0.9));
        assert.ok(ev2.includes('spider_hit'));
        assert.equal(state.spiders.length, 0);
        assert.equal(state.score, CONFIG.EGG_HATCH_POINTS + CONFIG.SPIDER_POINTS);
    });

    it('runs full 4-state spider lifecycle and ignores offscreen_cooldown hits', () => {
        const state = createInitialState({ rng: fixedRng(0.9) });
        state.eggs = []; // isolate spider test
        state.spiders.push({
            id: 99,
            x: 200,
            y: CONFIG.CANVAS_HEIGHT + 2,
            width: CONFIG.SPIDER_WIDTH,
            height: CONFIG.SPIDER_HEIGHT,
            status: 'diving',
            dx: 0,
            dy: 2,
            reappearAt: 0,
            diveAt: 0
        });

        // 1. diving -> offscreen_cooldown
        stepGame(state, {}, 1000, fixedRng(0.9));
        assert.equal(state.spiders[0].status, 'offscreen_cooldown');

        // Bullet overlapping offscreen spider should NOT kill it
        state.bullets.push({
            x: state.spiders[0].x,
            y: state.spiders[0].y + CONFIG.BULLET_SPEED,
            width: 30,
            height: 30
        });
        stepGame(state, {}, 1500, fixedRng(0.9));
        assert.equal(state.spiders.length, 1);

        // 2. offscreen_cooldown -> scrolling_into_view
        stepGame(state, {}, 1000 + CONFIG.SPIDER_REAPPEAR_DELAY_MS, fixedRng(0.5));
        assert.equal(state.spiders[0].status, 'scrolling_into_view');

        // 3. scrolling_into_view -> waiting_at_top
        let t = 4000;
        for (let i = 0; i < 60 && state.spiders[0].status === 'scrolling_into_view'; i++) {
            t += 16;
            stepGame(state, {}, t, fixedRng(0.5));
        }
        assert.equal(state.spiders[0].status, 'waiting_at_top');
        assert.equal(state.spiders[0].y, CONFIG.SPIDER_HOVER_Y_POSITION);

        // 4. waiting_at_top -> diving
        stepGame(state, {}, state.spiders[0].diveAt + 1, fixedRng(0.5));
        assert.equal(state.spiders[0].status, 'diving');
    });

    it('computes accurate egg block bottom Y even when top row is destroyed', () => {
        const state = createInitialState({ rng: fixedRng(0.5) });
        // Remove the entire top row (y === 0), leaving only the bottom row (y === 40)
        state.eggs = state.eggs.filter((e) => e.y > 0);
        const bottomY = computeEggBlockBottomY(state.eggs, state.eggBlock);
        assert.equal(bottomY, state.eggBlock.y + CONFIG.EGG_ROW_SPACING_Y + CONFIG.EGG_HEIGHT);

        // Push block down so bottom row reaches player.y -> immediate game over
        state.eggBlock.y = state.player.y - CONFIG.EGG_ROW_SPACING_Y - CONFIG.EGG_HEIGHT;
        const events = stepGame(state, {}, 1000, fixedRng(0.9));
        assert.ok(events.includes('game_over'));
        assert.equal(state.phase, 'game_over');
    });

    it('handles player hit, explosion, respawn with invulnerability, and final game over', () => {
        const state = createInitialState({ rng: fixedRng(0.9) });
        // Drop a turd directly onto player
        state.spiderTurds.push({
            x: state.player.x + 5,
            y: state.player.y + 5 - CONFIG.TURD_SPEED,
            width: CONFIG.TURD_WIDTH,
            height: CONFIG.TURD_HEIGHT
        });

        const evHit = stepGame(state, {}, 1000, fixedRng(0.9));
        assert.ok(evHit.includes('player_hit'));
        assert.equal(state.ships, 2);
        assert.equal(state.player.visible, false);
        assert.equal(state.explosions.length, 1);

        // Respawn after EXPLOSION_DURATION_MS
        const evRespawn = stepGame(state, {}, 1000 + CONFIG.EXPLOSION_DURATION_MS + 1, fixedRng(0.9));
        assert.ok(evRespawn.includes('player_respawn'));
        assert.equal(state.player.visible, true);
        assert.equal(state.eggs.length, CONFIG.EGG_COUNT); // preserves wave progress

        // Hit during invulnerability window is ignored
        state.spiderTurds.push({
            x: state.player.x + 5,
            y: state.player.y + 5 - CONFIG.TURD_SPEED,
            width: CONFIG.TURD_WIDTH,
            height: CONFIG.TURD_HEIGHT
        });
        const evInvuln = stepGame(state, {}, 1000 + CONFIG.EXPLOSION_DURATION_MS + 50, fixedRng(0.9));
        assert.ok(!evInvuln.includes('player_hit'));
        assert.equal(state.ships, 2);

        // Final ship loss transitions to game_over after delay
        state.ships = 1;
        state.player.invulnerableUntil = 0;
        state.eggDroppings.push({
            x: state.player.x + 5,
            y: state.player.y + 5 - CONFIG.LITTLE_EGG_SPEED,
            width: CONFIG.LITTLE_EGG_WIDTH,
            height: CONFIG.LITTLE_EGG_HEIGHT
        });
        stepGame(state, {}, 5000, fixedRng(0.9));
        assert.equal(state.ships, 0);
        const evOver = stepGame(state, {}, 5000 + CONFIG.GAME_OVER_DELAY_MS + 1, fixedRng(0.9));
        assert.ok(evOver.includes('game_over'));
        assert.equal(state.phase, 'game_over');
    });

    it('detects wave clear, awards +50 bonus, scales speed, pauses and resets cleanly', () => {
        const state = createInitialState({ rng: fixedRng(0.9) });
        const wave1Speed = state.eggBlock.speed;
        state.eggs = [];
        state.spiders = [];

        const evWin = stepGame(state, {}, 1000, fixedRng(0.9));
        assert.ok(evWin.includes('wave_won'));
        assert.equal(state.phase, 'wave_won');

        assert.equal(proceedToNextWave(state, fixedRng(0.5)), true);
        assert.equal(state.wave, 2);
        assert.equal(state.score, CONFIG.WAVE_CLEAR_BONUS);
        assert.equal(state.eggs.length, CONFIG.EGG_COUNT);
        assert.ok(state.eggBlock.speed > wave1Speed);

        assert.equal(togglePause(state), 'paused');
        assert.equal(togglePause(state), 'playing');

        resetGame(state, fixedRng(0.5));
        assert.equal(state.wave, 1);
        assert.equal(state.score, 0);
        assert.equal(state.ships, CONFIG.STARTING_SHIPS);
        assert.equal(aabbOverlap({ x: 0, y: 0, width: 10, height: 10 }, { x: 20, y: 0, width: 10, height: 10 }), false);
    });

    it('varies formations, bobbing amplitude, and spider diving aggression across waves', () => {
        const w1 = getWaveProfile(1);
        const w2 = getWaveProfile(2);
        const w3 = getWaveProfile(3);
        const w4 = getWaveProfile(4);

        assert.equal(w1.formation, 'classic');
        assert.equal(w2.formation, 'staggered');
        assert.equal(w3.formation, 'chevron');
        assert.equal(w4.formation, 'wide_arc');

        assert.ok(w2.bobRange > w1.bobRange);
        assert.ok(w3.spiderDiveScale > w1.spiderDiveScale);
        assert.ok(w4.eggDropChance > w1.eggDropChance);

        const dive1 = createSpiderDiveVelocity(fixedRng(0.5), 1);
        const dive4 = createSpiderDiveVelocity(fixedRng(0.5), 4);
        assert.ok(dive4.dy > dive1.dy, 'Higher wave spiders should dive faster');

        // Verify wave 2 staggered formation actually shifts bottom row X relative to top row
        const state = createInitialState({ rng: fixedRng(0.5) });
        state.phase = 'wave_won';
        proceedToNextWave(state, fixedRng(0.5));
        assert.equal(state.eggBlock.formation, 'staggered');
        assert.notEqual(state.eggs[0].x, state.eggs[CONFIG.EGGS_PER_ROW].x);
    });
});
