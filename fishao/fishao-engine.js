/**
 * @file fishao-engine.js
 * @description Pure headless game state & physics engine for FishAO (Fishing Game AO).
 * Zero DOM dependencies — safe for Node.js unit tests and ES module browser import.
 */

export const GAME_STATES = Object.freeze({
    IDLE: 'IDLE',
    CASTING: 'CASTING',
    WAITING_FOR_BITE: 'WAITING_FOR_BITE',
    FIGHTING_FISH: 'FIGHTING_FISH',
    CAUGHT: 'CAUGHT',
    LOST: 'LOST'
});

export const FISH_TYPES = Object.freeze([
    Object.freeze({ name: 'Minnow', size: 'small', strength: 2, points: 10, sweetSpotWidth: 100, color: '#94a3b8' }),
    Object.freeze({ name: 'Bass', size: 'medium', strength: 5, points: 50, sweetSpotWidth: 70, color: '#16a34a' }),
    Object.freeze({ name: 'Tuna', size: 'large', strength: 8, points: 100, sweetSpotWidth: 40, color: '#1d4ed8' })
]);

export const DEFAULT_CONFIG = Object.freeze({
    canvasWidth: 800,
    canvasHeight: 600,
    waterLevelRatio: 0.6,
    rodLength: 100,
    maxLineLength: 300,
    castSpeedPxPerSec: 300,
    biteChance: 0.7,
    biteWaitMinSec: 1.8,
    biteWaitMaxSec: 4.2,
    fightDurationSec: 10,
    resultDisplaySec: 2.0,
    gaugeWidth: 200,
    gaugeHeight: 30,
    playerPullMultiplier: 1.35,
    gaugeVelocityScale: 20,
    maxRodAngle: Math.PI / 8,
    rodBendRate: 1.2,
    rodReturnRate: 0.6,
    maxDt: 0.1
});

/**
 * Computes rod tip coordinates from the rod base and current bend angle.
 */
export function computeRodTip(rod, rodLength = DEFAULT_CONFIG.rodLength) {
    const angle = rod.angle - Math.PI / 3;
    return {
        tipX: rod.x + rodLength * Math.cos(angle),
        tipY: rod.y + rodLength * Math.sin(angle)
    };
}

/**
 * Creates a fresh FishAO simulation state.
 */
export function createFishaoState(configOverrides = {}) {
    const config = { ...DEFAULT_CONFIG, ...configOverrides };
    const waterLevelY = config.canvasHeight * config.waterLevelRatio;
    const rod = {
        x: config.canvasWidth * 0.3,
        y: waterLevelY - 50,
        tipX: 0,
        tipY: 0,
        angle: 0,
        lineLength: 0,
        maxLineLength: config.maxLineLength,
        isCast: false
    };
    const tip = computeRodTip(rod, config.rodLength);
    rod.tipX = tip.tipX;
    rod.tipY = tip.tipY;

    return {
        config,
        gameState: GAME_STATES.IDLE,
        score: 0,
        catches: 0,
        escapes: 0,
        streak: 0,
        bestStreak: 0,
        waterLevelY,
        rod,
        hook: {
            x: rod.tipX,
            y: rod.tipY,
            isInWater: false
        },
        currentFish: null,
        lastOutcomeFish: null,
        lastOutcome: null, // 'CAUGHT' | 'LOST' | 'NO_BITE' | null
        fightTimer: config.fightDurationSec,
        biteTimer: 0,
        resultTimer: 0,
        gauge: {
            x: config.canvasWidth / 2 - config.gaugeWidth / 2,
            y: 50,
            width: config.gaugeWidth,
            height: config.gaugeHeight,
            indicatorPos: config.gaugeWidth / 2,
            sweetSpotPos: 0,
            sweetSpotWidth: 0
        },
        input: {
            left: false,
            right: false
        },
        playerPullDirection: 0,
        catchHistory: [],
        elapsedTime: 0
    };
}

/**
 * Updates left/right pull input state.
 */
export function setPlayerInput(state, partialInput) {
    if (typeof partialInput.left === 'boolean') state.input.left = partialInput.left;
    if (typeof partialInput.right === 'boolean') state.input.right = partialInput.right;
    state.playerPullDirection = (state.input.right ? 1 : 0) - (state.input.left ? 1 : 0);
    return state.playerPullDirection;
}

/**
 * Transitions from IDLE, CAUGHT, or LOST into CASTING.
 */
export function startCasting(state) {
    if (
        state.gameState !== GAME_STATES.IDLE &&
        state.gameState !== GAME_STATES.CAUGHT &&
        state.gameState !== GAME_STATES.LOST
    ) {
        return false;
    }

    state.gameState = GAME_STATES.CASTING;
    state.rod.isCast = false;
    state.rod.lineLength = 0;
    state.rod.angle = 0;
    const tip = computeRodTip(state.rod, state.config.rodLength);
    state.rod.tipX = tip.tipX;
    state.rod.tipY = tip.tipY;

    state.hook.x = state.rod.tipX;
    state.hook.y = state.rod.tipY;
    state.hook.isInWater = false;

    state.currentFish = null;
    state.lastOutcomeFish = null;
    state.lastOutcome = null;
    state.biteTimer = 0;
    state.resultTimer = 0;
    state.fightTimer = state.config.fightDurationSec;
    return true;
}

/**
 * Resolves a bite attempt when the wait timer expires.
 */
export function tryToHookFish(state, rng = Math.random) {
    if (state.gameState !== GAME_STATES.WAITING_FOR_BITE) {
        return { hooked: false, reason: 'WRONG_STATE' };
    }

    if (rng() < state.config.biteChance) {
        const fishIndex = Math.min(FISH_TYPES.length - 1, Math.floor(rng() * FISH_TYPES.length));
        const template = FISH_TYPES[fishIndex];
        state.currentFish = {
            ...template,
            pullDirection: rng() < 0.5 ? -1 : 1,
            pullChangeTimer: rng() * 2 + 1
        };
        state.gameState = GAME_STATES.FIGHTING_FISH;
        state.fightTimer = state.config.fightDurationSec;
        state.gauge.sweetSpotWidth = state.currentFish.sweetSpotWidth;
        state.gauge.sweetSpotPos = (state.gauge.width - state.gauge.sweetSpotWidth) / 2;
        state.gauge.indicatorPos = state.gauge.width / 2;
        return { hooked: true, fish: state.currentFish };
    }

    state.gameState = GAME_STATES.IDLE;
    state.rod.isCast = false;
    state.rod.lineLength = 0;
    state.hook.isInWater = false;
    state.hook.x = state.rod.tipX;
    state.hook.y = state.rod.tipY;
    state.lastOutcome = 'NO_BITE';
    return { hooked: false, reason: 'NO_BITE' };
}

/**
 * Evaluates whether the tension indicator ended inside the green sweet spot.
 */
export function checkCatchResult(state) {
    if (!state.currentFish) return null;

    const fish = { ...state.currentFish };
    const indicator = state.gauge.indicatorPos;
    const sweetStart = state.gauge.sweetSpotPos;
    const sweetEnd = state.gauge.sweetSpotPos + state.gauge.sweetSpotWidth;
    const caught = indicator >= sweetStart && indicator <= sweetEnd;

    state.lastOutcomeFish = fish;
    state.currentFish = null;
    state.rod.angle = 0;
    const tip = computeRodTip(state.rod, state.config.rodLength);
    state.rod.tipX = tip.tipX;
    state.rod.tipY = tip.tipY;
    state.resultTimer = state.config.resultDisplaySec;

    if (caught) {
        state.gameState = GAME_STATES.CAUGHT;
        state.lastOutcome = 'CAUGHT';
        state.score += fish.points;
        state.catches += 1;
        state.streak += 1;
        state.bestStreak = Math.max(state.bestStreak, state.streak);
        state.catchHistory.unshift({ name: fish.name, points: fish.points, color: fish.color });
        if (state.catchHistory.length > 10) state.catchHistory.pop();
    } else {
        state.gameState = GAME_STATES.LOST;
        state.lastOutcome = 'LOST';
        state.escapes += 1;
        state.streak = 0;
    }

    return { caught, fish };
}

/**
 * Advances the simulation by rawDt seconds (clamped for stability).
 */
export function stepFishao(state, rawDt, rng = Math.random) {
    const dt = Number.isFinite(rawDt) ? Math.max(0, Math.min(state.config.maxDt, rawDt)) : 0;
    state.elapsedTime += dt;
    state.playerPullDirection = (state.input.right ? 1 : 0) - (state.input.left ? 1 : 0);

    // Update rod bend angle
    if (state.gameState === GAME_STATES.FIGHTING_FISH && state.playerPullDirection !== 0) {
        const nextAngle = state.rod.angle + state.playerPullDirection * state.config.rodBendRate * dt;
        state.rod.angle = Math.max(-state.config.maxRodAngle, Math.min(state.config.maxRodAngle, nextAngle));
    } else if (state.rod.angle !== 0) {
        const returnStep = state.config.rodReturnRate * dt;
        if (Math.abs(state.rod.angle) <= returnStep) {
            state.rod.angle = 0;
        } else {
            state.rod.angle -= Math.sign(state.rod.angle) * returnStep;
        }
    }

    const tip = computeRodTip(state.rod, state.config.rodLength);
    state.rod.tipX = tip.tipX;
    state.rod.tipY = tip.tipY;

    let event = null;

    switch (state.gameState) {
        case GAME_STATES.CASTING: {
            state.rod.lineLength += state.config.castSpeedPxPerSec * dt;
            state.hook.x = state.rod.tipX + state.rod.lineLength * Math.SQRT1_2;
            state.hook.y = state.rod.tipY + state.rod.lineLength * Math.SQRT1_2;

            if (state.rod.lineLength >= state.rod.maxLineLength || state.hook.y > state.waterLevelY + 50) {
                state.rod.isCast = true;
                state.hook.isInWater = true;
                state.gameState = GAME_STATES.WAITING_FOR_BITE;
                const span = state.config.biteWaitMaxSec - state.config.biteWaitMinSec;
                state.biteTimer = state.config.biteWaitMinSec + rng() * span;
                event = { type: 'HOOK_LANDED' };
            }
            break;
        }

        case GAME_STATES.WAITING_FOR_BITE: {
            state.biteTimer -= dt;
            if (state.biteTimer <= 0) {
                const outcome = tryToHookFish(state, rng);
                event = outcome.hooked
                    ? { type: 'FISH_HOOKED', fish: outcome.fish }
                    : { type: 'NO_BITE' };
            }
            break;
        }

        case GAME_STATES.FIGHTING_FISH: {
            if (!state.currentFish) break;
            state.fightTimer = Math.max(0, state.fightTimer - dt);

            state.currentFish.pullChangeTimer -= dt;
            if (state.currentFish.pullChangeTimer <= 0) {
                state.currentFish.pullDirection *= -1;
                state.currentFish.pullChangeTimer = rng() * 1.5 + 0.5;
            }

            const fishPullEffect = state.currentFish.strength * state.currentFish.pullDirection;
            const playerEffect =
                state.playerPullDirection *
                state.currentFish.strength *
                state.config.playerPullMultiplier;
            const netForce = fishPullEffect + playerEffect;

            state.gauge.indicatorPos = Math.max(
                0,
                Math.min(
                    state.gauge.width,
                    state.gauge.indicatorPos + netForce * dt * state.config.gaugeVelocityScale
                )
            );

            if (state.fightTimer <= 0) {
                const res = checkCatchResult(state);
                event = { type: res.caught ? 'FISH_CAUGHT' : 'FISH_LOST', fish: res.fish };
            }
            break;
        }

        case GAME_STATES.CAUGHT:
        case GAME_STATES.LOST: {
            state.resultTimer -= dt;
            if (state.resultTimer <= 0) {
                state.gameState = GAME_STATES.IDLE;
                state.rod.isCast = false;
                state.rod.lineLength = 0;
                state.hook.isInWater = false;
                state.hook.x = state.rod.tipX;
                state.hook.y = state.rod.tipY;
                state.lastOutcomeFish = null;
                event = { type: 'RETURN_IDLE' };
            }
            break;
        }

        case GAME_STATES.IDLE:
        default:
            state.hook.x = state.rod.tipX;
            state.hook.y = state.rod.tipY;
            break;
    }

    return event;
}

/**
 * Returns a concise player-facing status prompt for the current state.
 */
export function getStatusText(state) {
    switch (state.gameState) {
        case GAME_STATES.IDLE:
            return state.lastOutcome === 'NO_BITE'
                ? 'Nothing bit! Press SPACE or Cast to try again.'
                : 'Press SPACE or click Cast to throw your line.';
        case GAME_STATES.CASTING:
            return 'Casting line...';
        case GAME_STATES.WAITING_FOR_BITE:
            return 'Bobber in the water... waiting for a bite!';
        case GAME_STATES.FIGHTING_FISH:
            return state.currentFish
                ? `Hooked a ${state.currentFish.name}! Hold ◄ / ► (or A / D) to keep red bar in green!`
                : 'Fighting fish!';
        case GAME_STATES.CAUGHT:
            return state.lastOutcomeFish
                ? `Caught a ${state.lastOutcomeFish.name} (+${state.lastOutcomeFish.points} pts)!`
                : 'Fish caught!';
        case GAME_STATES.LOST:
            return state.lastOutcomeFish
                ? `The ${state.lastOutcomeFish.name} got away!`
                : 'The fish got away!';
        default:
            return '';
    }
}
