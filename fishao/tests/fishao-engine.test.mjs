import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    GAME_STATES,
    FISH_TYPES,
    createFishaoState,
    startCasting,
    setPlayerInput,
    tryToHookFish,
    checkCatchResult,
    stepFishao,
    getStatusText
} from '../fishao-engine.js';

function makeRng(values) {
    let idx = 0;
    return () => {
        const v = values[idx % values.length];
        idx += 1;
        return v;
    };
}

describe('FishAO Engine', () => {
    it('initializes in IDLE with valid rod tip geometry and zero score', () => {
        const state = createFishaoState();
        assert.equal(state.gameState, GAME_STATES.IDLE);
        assert.equal(state.score, 0);
        assert.equal(state.catches, 0);
        assert.equal(state.hook.isInWater, false);
        assert.ok(state.rod.tipX > state.rod.x);
        assert.ok(state.rod.tipY < state.rod.y);
        assert.match(getStatusText(state), /Cast/i);
    });

    it('casts line into water and transitions to WAITING_FOR_BITE', () => {
        const state = createFishaoState();
        assert.equal(startCasting(state), true);
        assert.equal(state.gameState, GAME_STATES.CASTING);
        // Casting again while already casting should be ignored
        assert.equal(startCasting(state), false);

        const rng = makeRng([0.5]);
        let landed = false;
        for (let i = 0; i < 30; i++) {
            const ev = stepFishao(state, 0.05, rng);
            if (ev?.type === 'HOOK_LANDED') {
                landed = true;
                break;
            }
        }
        assert.equal(landed, true);
        assert.equal(state.gameState, GAME_STATES.WAITING_FOR_BITE);
        assert.equal(state.hook.isInWater, true);
        assert.ok(state.biteTimer >= state.config.biteWaitMinSec);
        assert.ok(state.biteTimer <= state.config.biteWaitMaxSec);
    });

    it('returns to IDLE with NO_BITE status when bite roll fails', () => {
        const state = createFishaoState();
        state.gameState = GAME_STATES.WAITING_FOR_BITE;
        state.biteTimer = 0.05;

        // 0.95 >= biteChance (0.7) => no bite
        const ev = stepFishao(state, 0.06, makeRng([0.95]));
        assert.equal(ev?.type, 'NO_BITE');
        assert.equal(state.gameState, GAME_STATES.IDLE);
        assert.equal(state.lastOutcome, 'NO_BITE');
        assert.match(getStatusText(state), /Nothing bit/i);
    });

    it('hooks a fish and allows player counter-pull to overpower fish pull', () => {
        const state = createFishaoState();
        state.gameState = GAME_STATES.WAITING_FOR_BITE;

        // 0.1 < 0.7 (bite), 0.99 -> Tuna (index 2, strength 8), 0.8 -> pullDirection +1, 0.9 -> long change timer
        const res = tryToHookFish(state, makeRng([0.1, 0.99, 0.8, 0.9]));
        assert.equal(res.hooked, true);
        assert.equal(state.gameState, GAME_STATES.FIGHTING_FISH);
        assert.equal(state.currentFish.name, 'Tuna');
        assert.equal(state.currentFish.pullDirection, 1);

        // Without player input, fish pulls indicator right (> 100)
        stepFishao(state, 0.1, makeRng([0.9]));
        assert.ok(state.gauge.indicatorPos > 100, 'Fish pulling right should push indicator right');
        const posAfterFishPull = state.gauge.indicatorPos;

        // Counter-pulling left must genuinely move indicator back left
        setPlayerInput(state, { left: true, right: false });
        stepFishao(state, 0.1, makeRng([0.9]));
        assert.ok(state.gauge.indicatorPos < posAfterFishPull, 'Player counter-pull must overpower fish pull');
        assert.ok(state.rod.angle < 0, 'Rod should bend left when pulling left');
    });

    it('clamps gauge indicator to [0, gauge.width] and reverses fish pull direction', () => {
        const state = createFishaoState();
        state.gameState = GAME_STATES.WAITING_FOR_BITE;
        tryToHookFish(state, makeRng([0.1, 0.99, 0.8, 0.0])); // Tuna pulling right (+1)
        state.currentFish.pullChangeTimer = 0.05;

        // First step triggers direction flip to -1
        stepFishao(state, 0.06, makeRng([0.5]));
        assert.equal(state.currentFish.pullDirection, -1);

        // Many steps with no counter-pull should clamp cleanly at 0
        for (let i = 0; i < 40; i++) {
            state.currentFish.pullChangeTimer = 10;
            stepFishao(state, 0.05, makeRng([0.5]));
        }
        assert.equal(state.gauge.indicatorPos, 0);
    });

    it('records CAUGHT outcome, adds points, preserves lastOutcomeFish, and resets to IDLE after resultTimer', () => {
        const state = createFishaoState();
        state.gameState = GAME_STATES.WAITING_FOR_BITE;
        tryToHookFish(state, makeRng([0.1, 0.5, 0.2, 0.9])); // Bass (50 pts)
        state.gauge.indicatorPos = state.gauge.width / 2; // Dead center of sweet spot

        const res = checkCatchResult(state);
        assert.equal(res.caught, true);
        assert.equal(state.gameState, GAME_STATES.CAUGHT);
        assert.equal(state.score, FISH_TYPES[1].points);
        assert.equal(state.catches, 1);
        assert.equal(state.streak, 1);
        assert.equal(state.bestStreak, 1);
        assert.equal(state.currentFish, null);
        assert.equal(state.lastOutcomeFish?.name, 'Bass');

        // Advance past resultDisplaySec (2.0s)
        for (let i = 0; i < 25; i++) {
            stepFishao(state, 0.1);
        }
        assert.equal(state.gameState, GAME_STATES.IDLE);
        assert.equal(state.lastOutcomeFish, null);
    });

    it('records LOST outcome when indicator is outside sweet spot and allows immediate recast without stale timer wipe', () => {
        const state = createFishaoState();
        state.gameState = GAME_STATES.WAITING_FOR_BITE;
        tryToHookFish(state, makeRng([0.1, 0.0, 0.2, 0.9])); // Minnow
        state.streak = 3;
        state.gauge.indicatorPos = 0; // Outside sweet spot [50, 150]

        const res = checkCatchResult(state);
        assert.equal(res.caught, false);
        assert.equal(state.gameState, GAME_STATES.LOST);
        assert.equal(state.score, 0);
        assert.equal(state.escapes, 1);
        assert.equal(state.streak, 0);
        assert.equal(state.lastOutcomeFish?.name, 'Minnow');

        // Immediately recast during LOST without waiting 2 seconds
        assert.equal(startCasting(state), true);
        assert.equal(state.gameState, GAME_STATES.CASTING);
        assert.equal(state.resultTimer, 0);

        // Stepping well past 2 seconds should NOT wipe the active wait/fight back to IDLE via stale timer
        for (let i = 0; i < 25; i++) {
            stepFishao(state, 0.05, makeRng([0.99])); // long wait timer, still waiting
        }
        assert.equal(state.gameState, GAME_STATES.WAITING_FOR_BITE);
    });

    it('clamps huge or invalid deltaTime values safely', () => {
        const state = createFishaoState();
        state.gameState = GAME_STATES.WAITING_FOR_BITE;
        tryToHookFish(state, makeRng([0.1, 0.0, 0.2, 0.9]));

        stepFishao(state, 999, makeRng([0.5]));
        assert.ok(state.fightTimer >= state.config.fightDurationSec - state.config.maxDt - 1e-6);

        const prevTime = state.elapsedTime;
        stepFishao(state, Number.NaN);
        stepFishao(state, -5);
        assert.equal(state.elapsedTime, prevTime);
    });
});
