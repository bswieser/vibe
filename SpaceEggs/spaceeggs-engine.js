/**
 * @file SpaceEggs/spaceeggs-engine.js
 * @description Pure, zero-DOM game logic and state engine for Space Eggs.
 */

export const CONFIG = Object.freeze({
    CANVAS_WIDTH: 600,
    CANVAS_HEIGHT: 400,

    PLAYER_WIDTH: 30,
    PLAYER_HEIGHT: 30,
    PLAYER_SPEED: 5,
    PLAYER_BOTTOM_MARGIN: 20,
    STARTING_SHIPS: 3,
    RESPAWN_INVULNERABLE_MS: 1500,

    EGG_COUNT: 10,
    EGG_WIDTH: 25,
    EGG_HEIGHT: 30,
    EGGS_PER_ROW: 5,
    EGG_ROW_SPACING_X: 60,
    EGG_ROW_SPACING_Y: 40,
    EGG_START_X: 50,
    EGG_START_Y_OFFSET: 50,
    EGG_BOB_SPEED: 0.2,
    EGG_BOB_RANGE: 3,
    EGG_BLOCK_BASE_SPEED: 0.5,
    EGG_BLOCK_MAX_SPEED: 2.0,
    EGG_BLOCK_WAVE_SPEED_STEP: 0.15,
    EGG_BLOCK_DROP_DISTANCE: 20,
    EGG_HATCH_POINTS: 5,
    WAVE_CLEAR_BONUS: 50,

    LITTLE_EGG_WIDTH: 8,
    LITTLE_EGG_HEIGHT: 12,
    LITTLE_EGG_SPEED: 2.5,
    EGG_DROP_CHANCE: 0.001,

    SPIDER_WIDTH: 30,
    SPIDER_HEIGHT: 20,
    SPIDER_SPEED_MIN: 0.8,
    SPIDER_DIVE_BOMB_BASE_SPEED: 2.0,
    SPIDER_POINTS: 15,
    SPIDER_REAPPEAR_DELAY_MS: 2500,
    SPIDER_WAIT_AT_TOP_DELAY_MS: 1200,
    SPIDER_SCROLL_IN_SPEED: 1.5,
    SPIDER_HOVER_Y_POSITION: 40,

    TURD_WIDTH: 6,
    TURD_HEIGHT: 6,
    TURD_SPEED: 3,
    SPIDER_TURD_DROP_CHANCE: 0.02,

    BULLET_WIDTH: 3,
    BULLET_HEIGHT: 10,
    BULLET_SPEED: 7,
    FIRE_RATE_MS: 200,

    EXPLOSION_DURATION_MS: 500,
    EXPLOSION_MAX_RADIUS: 40,
    GAME_OVER_DELAY_MS: 333
});

let nextEntityId = 1;

/**
 * Axis-aligned bounding box overlap check.
 */
export function aabbOverlap(r1, r2) {
    return (
        r1.x < r2.x + r2.width &&
        r1.x + r1.width > r2.x &&
        r1.y < r2.y + r2.height &&
        r1.y + r1.height > r2.y
    );
}

/**
 * Computes subtle per-wave formation & aggression variety (Wave 1 preserves classic baseline).
 */
export function getWaveProfile(wave = 1) {
    const w = Math.max(1, Math.floor(wave));
    const tier = w - 1;
    const formations = ['classic', 'staggered', 'chevron', 'wide_arc'];
    const formation = formations[tier % formations.length];

    return {
        wave: w,
        formation,
        blockSpeed: getWaveBlockSpeed(w),
        bobRange: Math.min(8, Number((CONFIG.EGG_BOB_RANGE + tier * 0.75).toFixed(3))),
        bobSpeed: Math.min(0.45, Number((CONFIG.EGG_BOB_SPEED + tier * 0.03).toFixed(3))),
        eggDropChance: Math.min(
            0.0035,
            Number((CONFIG.EGG_DROP_CHANCE * (1 + tier * 0.2)).toFixed(6))
        ),
        spiderDiveScale: Math.min(1.55, Number((1 + tier * 0.075).toFixed(4))),
        spiderTurdDropChance: Math.min(
            0.045,
            Number((CONFIG.SPIDER_TURD_DROP_CHANCE * (1 + tier * 0.12)).toFixed(5))
        )
    };
}

/**
 * Generates a fresh wave of eggs relative to eggBlock origin.
 */
export function createEggs(rng = Math.random, wave = 1) {
    const profile = getWaveProfile(wave);
    const eggs = [];
    for (let i = 0; i < CONFIG.EGG_COUNT; i++) {
        const row = Math.floor(i / CONFIG.EGGS_PER_ROW);
        const col = i % CONFIG.EGGS_PER_ROW;

        let relX = col * CONFIG.EGG_ROW_SPACING_X;
        let relY = row * CONFIG.EGG_ROW_SPACING_Y;

        if (profile.formation === 'staggered') {
            relX += row % 2 === 1 ? 22 : 0;
        } else if (profile.formation === 'chevron') {
            relY += Math.abs(col - 2) * 7;
        } else if (profile.formation === 'wide_arc') {
            relX = col * (CONFIG.EGG_ROW_SPACING_X + 8);
            relY += (2 - Math.abs(col - 2)) * 6;
        }

        eggs.push({
            id: nextEntityId++,
            x: relX,
            y: relY,
            width: CONFIG.EGG_WIDTH,
            height: CONFIG.EGG_HEIGHT,
            bobOffset: rng() * profile.bobRange * 2 - profile.bobRange,
            bobDirection: rng() < 0.5 ? 1 : -1
        });
    }
    return eggs;
}

/**
 * Returns an egg's world-space bounding box.
 */
export function getEggWorldRect(egg, eggBlock) {
    return {
        x: eggBlock.x + egg.x,
        y: eggBlock.y + egg.y + egg.bobOffset,
        width: egg.width,
        height: egg.height
    };
}

/**
 * Computes the true lowest world Y edge of the remaining eggs.
 */
export function computeEggBlockBottomY(eggs, eggBlock) {
    if (!eggs.length) return eggBlock.y;
    let maxRelBottom = 0;
    for (const egg of eggs) {
        const relBottom = egg.y + egg.height;
        if (relBottom > maxRelBottom) maxRelBottom = relBottom;
    }
    return eggBlock.y + maxRelBottom;
}

/**
 * Creates dive velocity components for a spider, scaled subtly by wave aggression.
 */
export function createSpiderDiveVelocity(rng = Math.random, wave = 1) {
    const scale = getWaveProfile(wave).spiderDiveScale;
    const dy = CONFIG.SPIDER_DIVE_BOMB_BASE_SPEED * (0.8 + rng() * 0.4) * scale;
    let dx =
        (rng() < 0.5 ? -1 : 1) *
        (CONFIG.SPIDER_SPEED_MIN + rng() * (CONFIG.SPIDER_DIVE_BOMB_BASE_SPEED - CONFIG.SPIDER_SPEED_MIN)) *
        scale;
    if (Math.abs(dx) > dy) {
        dx = Math.sign(dx) * dy * (0.6 + rng() * 0.3);
    }
    return { dx, dy };
}

/**
 * Computes egg block horizontal speed for a given 1-based wave number.
 */
export function getWaveBlockSpeed(wave) {
    const raw = CONFIG.EGG_BLOCK_BASE_SPEED * (1 + Math.max(0, wave - 1) * CONFIG.EGG_BLOCK_WAVE_SPEED_STEP);
    return Math.min(CONFIG.EGG_BLOCK_MAX_SPEED, Number(raw.toFixed(4)));
}

/**
 * Creates a brand-new Space Eggs game state.
 */
export function createInitialState(options = {}) {
    const rng = options.rng || Math.random;
    const profile = getWaveProfile(1);
    const eggs = createEggs(rng, 1);
    const eggBlock = {
        x: CONFIG.EGG_START_X,
        y: CONFIG.EGG_START_Y_OFFSET,
        speed: profile.blockSpeed,
        direction: 1,
        dropDistance: CONFIG.EGG_BLOCK_DROP_DISTANCE,
        formation: profile.formation,
        nextDropY: 0
    };
    eggBlock.nextDropY = computeEggBlockBottomY(eggs, eggBlock);

    return {
        score: 0,
        ships: CONFIG.STARTING_SHIPS,
        wave: 1,
        phase: 'playing', // 'playing' | 'paused' | 'wave_won' | 'game_over'
        player: {
            x: CONFIG.CANVAS_WIDTH / 2 - CONFIG.PLAYER_WIDTH / 2,
            y: CONFIG.CANVAS_HEIGHT - CONFIG.PLAYER_HEIGHT - CONFIG.PLAYER_BOTTOM_MARGIN,
            width: CONFIG.PLAYER_WIDTH,
            height: CONFIG.PLAYER_HEIGHT,
            speed: CONFIG.PLAYER_SPEED,
            visible: true,
            respawnAt: null,
            invulnerableUntil: 0,
            lastShotTime: -Infinity
        },
        bullets: [],
        eggBlock,
        eggs,
        spiders: [],
        eggDroppings: [],
        spiderTurds: [],
        explosions: [],
        pendingGameOverAt: null
    };
}

/**
 * Resets an existing state object in-place to a fresh game.
 */
export function resetGame(state, rng = Math.random) {
    const fresh = createInitialState({ rng });
    Object.assign(state, fresh);
    return state;
}

/**
 * Toggles pause during active play.
 */
export function togglePause(state) {
    if (state.phase === 'playing') {
        state.phase = 'paused';
    } else if (state.phase === 'paused') {
        state.phase = 'playing';
    }
    return state.phase;
}

/**
 * Advances from 'wave_won' into the next wave with bonus points and higher speed.
 */
export function proceedToNextWave(state, rng = Math.random) {
    if (state.phase !== 'wave_won') return false;

    state.wave += 1;
    state.score += CONFIG.WAVE_CLEAR_BONUS;
    state.phase = 'playing';
    state.player.visible = true;
    state.bullets = [];
    state.eggDroppings = [];
    state.spiderTurds = [];
    state.spiders = [];

    const profile = getWaveProfile(state.wave);
    state.eggBlock.x = CONFIG.EGG_START_X;
    state.eggBlock.y = CONFIG.EGG_START_Y_OFFSET;
    state.eggBlock.direction = 1;
    state.eggBlock.speed = profile.blockSpeed;
    state.eggBlock.formation = profile.formation;
    state.eggs = createEggs(rng, state.wave);
    state.eggBlock.nextDropY = computeEggBlockBottomY(state.eggs, state.eggBlock);
    return true;
}

/**
 * Internal helper to process a player hit deterministically (no setTimeout).
 */
function applyPlayerHit(state, now, events) {
    if (!state.player.visible || state.phase !== 'playing') return;
    if (now < state.player.invulnerableUntil) return;

    state.explosions.push({
        x: state.player.x + state.player.width / 2,
        y: state.player.y + state.player.height / 2,
        startTime: now
    });
    state.player.visible = false;
    state.ships = Math.max(0, state.ships - 1);
    events.push('player_hit');

    if (state.ships <= 0) {
        state.pendingGameOverAt = now + CONFIG.GAME_OVER_DELAY_MS;
    } else {
        state.player.respawnAt = now + CONFIG.EXPLOSION_DURATION_MS;
    }
}

/**
 * Advances the simulation by one frame (~16.67ms at 60 FPS).
 * @param {object} state - Mutable Space Eggs state object
 * @param {{ left?: boolean, right?: boolean, fire?: boolean }} input
 * @param {number} now - Monotonic timestamp in milliseconds
 * @param {() => number} [rng=Math.random]
 * @returns {string[]} Events emitted during this step
 */
export function stepGame(state, input = {}, now = 0, rng = Math.random) {
    const events = [];

    // Always expire finished explosions (including on win/gameover screens)
    for (let i = state.explosions.length - 1; i >= 0; i--) {
        if (now - state.explosions[i].startTime > CONFIG.EXPLOSION_DURATION_MS) {
            state.explosions.splice(i, 1);
        }
    }

    if (state.phase !== 'playing') {
        return events;
    }

    // Handle pending delayed game over after final explosion
    if (state.pendingGameOverAt !== null && now >= state.pendingGameOverAt) {
        state.pendingGameOverAt = null;
        state.phase = 'game_over';
        state.player.visible = false;
        events.push('game_over');
        return events;
    }

    // Handle player respawn after explosion duration
    if (!state.player.visible && state.player.respawnAt !== null && now >= state.player.respawnAt) {
        state.player.x = CONFIG.CANVAS_WIDTH / 2 - state.player.width / 2;
        state.player.y = CONFIG.CANVAS_HEIGHT - state.player.height - CONFIG.PLAYER_BOTTOM_MARGIN;
        state.player.visible = true;
        state.player.respawnAt = null;
        state.player.invulnerableUntil = now + CONFIG.RESPAWN_INVULNERABLE_MS;
        state.bullets = [];
        // Clear falling hazards so player doesn't instantly die on respawn
        state.eggDroppings = [];
        state.spiderTurds = [];
        events.push('player_respawn');
    }

    // 1. Player update
    if (state.player.visible) {
        if (input.left) state.player.x -= state.player.speed;
        if (input.right) state.player.x += state.player.speed;
        state.player.x = Math.max(0, Math.min(CONFIG.CANVAS_WIDTH - state.player.width, state.player.x));

        if (input.fire && now - state.player.lastShotTime > CONFIG.FIRE_RATE_MS) {
            state.bullets.push({
                x: state.player.x + state.player.width / 2 - CONFIG.BULLET_WIDTH / 2,
                y: state.player.y,
                width: CONFIG.BULLET_WIDTH,
                height: CONFIG.BULLET_HEIGHT
            });
            state.player.lastShotTime = now;
            events.push('shoot');
        }
    }

    // 2. Bullets update
    for (let i = state.bullets.length - 1; i >= 0; i--) {
        state.bullets[i].y -= CONFIG.BULLET_SPEED;
        if (state.bullets[i].y + state.bullets[i].height < 0) {
            state.bullets.splice(i, 1);
        }
    }

    const waveProfile = getWaveProfile(state.wave);

    // 3. Egg block & egg update
    if (state.eggs.length > 0) {
        state.eggBlock.x += state.eggBlock.speed * state.eggBlock.direction;

        let minEggX = Infinity;
        let maxEggRight = -Infinity;
        for (const egg of state.eggs) {
            if (egg.x < minEggX) minEggX = egg.x;
            if (egg.x + egg.width > maxEggRight) maxEggRight = egg.x + egg.width;
        }

        const leftmostWorld = state.eggBlock.x + minEggX;
        const rightmostWorld = state.eggBlock.x + maxEggRight;
        let hitWall = false;

        if (rightmostWorld > CONFIG.CANVAS_WIDTH && state.eggBlock.direction === 1) {
            hitWall = true;
            state.eggBlock.x = CONFIG.CANVAS_WIDTH - maxEggRight;
        } else if (leftmostWorld < 0 && state.eggBlock.direction === -1) {
            hitWall = true;
            state.eggBlock.x = -minEggX;
        }

        if (hitWall) {
            state.eggBlock.direction *= -1;
            state.eggBlock.y += state.eggBlock.dropDistance;
        }

        state.eggBlock.nextDropY = computeEggBlockBottomY(state.eggs, state.eggBlock);

        if (state.eggBlock.nextDropY >= state.player.y) {
            state.phase = 'game_over';
            state.player.visible = false;
            events.push('game_over');
            return events;
        }

        for (const egg of state.eggs) {
            egg.bobOffset += egg.bobDirection * waveProfile.bobSpeed;
            if (egg.bobOffset > waveProfile.bobRange || egg.bobOffset < -waveProfile.bobRange) {
                egg.bobDirection *= -1;
                egg.bobOffset = Math.max(-waveProfile.bobRange, Math.min(waveProfile.bobRange, egg.bobOffset));
            }
            if (rng() < waveProfile.eggDropChance) {
                state.eggDroppings.push({
                    x: state.eggBlock.x + egg.x + egg.width / 2 - CONFIG.LITTLE_EGG_WIDTH / 2,
                    y: state.eggBlock.y + egg.y + egg.bobOffset + egg.height,
                    width: CONFIG.LITTLE_EGG_WIDTH,
                    height: CONFIG.LITTLE_EGG_HEIGHT
                });
                events.push('egg_drop');
            }
        }
    }

    // 4. Egg droppings update
    for (let i = state.eggDroppings.length - 1; i >= 0; i--) {
        state.eggDroppings[i].y += CONFIG.LITTLE_EGG_SPEED;
        if (state.eggDroppings[i].y > CONFIG.CANVAS_HEIGHT) {
            state.eggDroppings.splice(i, 1);
        }
    }

    // 5. Spiders update (4-state lifecycle)
    for (const spider of state.spiders) {
        switch (spider.status) {
            case 'diving':
                spider.x += spider.dx;
                spider.y += spider.dy;
                if (spider.x < 0 || spider.x + spider.width > CONFIG.CANVAS_WIDTH) {
                    spider.dx *= -1;
                    spider.x = Math.max(0, Math.min(CONFIG.CANVAS_WIDTH - spider.width, spider.x));
                }
                if (rng() < waveProfile.spiderTurdDropChance) {
                    state.spiderTurds.push({
                        x: spider.x + spider.width / 2 - CONFIG.TURD_WIDTH / 2,
                        y: spider.y + spider.height,
                        width: CONFIG.TURD_WIDTH,
                        height: CONFIG.TURD_HEIGHT
                    });
                    events.push('turd_drop');
                }
                if (spider.y > CONFIG.CANVAS_HEIGHT) {
                    spider.status = 'offscreen_cooldown';
                    spider.reappearAt = now + CONFIG.SPIDER_REAPPEAR_DELAY_MS;
                }
                break;

            case 'offscreen_cooldown':
                if (now >= spider.reappearAt) {
                    spider.y = -CONFIG.SPIDER_HEIGHT * 1.5;
                    spider.x = rng() * (CONFIG.CANVAS_WIDTH - CONFIG.SPIDER_WIDTH);
                    spider.status = 'scrolling_into_view';
                }
                break;

            case 'scrolling_into_view':
                spider.y += CONFIG.SPIDER_SCROLL_IN_SPEED;
                if (spider.y >= CONFIG.SPIDER_HOVER_Y_POSITION) {
                    spider.y = CONFIG.SPIDER_HOVER_Y_POSITION;
                    spider.status = 'waiting_at_top';
                    spider.diveAt = now + CONFIG.SPIDER_WAIT_AT_TOP_DELAY_MS;
                }
                break;

            case 'waiting_at_top':
                if (now >= spider.diveAt) {
                    const vel = createSpiderDiveVelocity(rng, state.wave);
                    spider.status = 'diving';
                    spider.dx = vel.dx;
                    spider.dy = vel.dy;
                }
                break;
        }
    }

    // 6. Spider turds update
    for (let i = state.spiderTurds.length - 1; i >= 0; i--) {
        state.spiderTurds[i].y += CONFIG.TURD_SPEED;
        if (state.spiderTurds[i].y > CONFIG.CANVAS_HEIGHT) {
            state.spiderTurds.splice(i, 1);
        }
    }

    // 7. Collisions (only when player is visible)
    if (state.player.visible) {
        // 7a. Player bullets vs Eggs
        for (let i = state.bullets.length - 1; i >= 0; i--) {
            const bullet = state.bullets[i];
            let hit = false;
            for (let j = state.eggs.length - 1; j >= 0; j--) {
                const eggRect = getEggWorldRect(state.eggs[j], state.eggBlock);
                if (aabbOverlap(bullet, eggRect)) {
                    state.bullets.splice(i, 1);
                    state.eggs.splice(j, 1);
                    state.score += CONFIG.EGG_HATCH_POINTS;

                    const vel = createSpiderDiveVelocity(rng, state.wave);
                    state.spiders.push({
                        id: nextEntityId++,
                        x: eggRect.x,
                        y: eggRect.y,
                        width: CONFIG.SPIDER_WIDTH,
                        height: CONFIG.SPIDER_HEIGHT,
                        status: 'diving',
                        dx: vel.dx,
                        dy: vel.dy,
                        reappearAt: 0,
                        diveAt: 0
                    });
                    events.push('egg_hatch');
                    hit = true;
                    break;
                }
            }
            if (hit) continue;
        }

        // 7b. Player bullets vs Spiders (any visible on-screen state)
        for (let i = state.bullets.length - 1; i >= 0; i--) {
            const bullet = state.bullets[i];
            for (let j = state.spiders.length - 1; j >= 0; j--) {
                const spider = state.spiders[j];
                if (
                    (spider.status === 'diving' ||
                        spider.status === 'waiting_at_top' ||
                        spider.status === 'scrolling_into_view') &&
                    aabbOverlap(bullet, spider)
                ) {
                    state.bullets.splice(i, 1);
                    state.spiders.splice(j, 1);
                    state.score += CONFIG.SPIDER_POINTS;
                    events.push('spider_hit');
                    break;
                }
            }
        }

        // 7c. Diving spiders vs Player (safe reverse loop)
        if (state.player.visible && now >= state.player.invulnerableUntil) {
            for (let i = state.spiders.length - 1; i >= 0; i--) {
                const spider = state.spiders[i];
                if (spider.status === 'diving' && aabbOverlap(state.player, spider)) {
                    state.spiders.splice(i, 1);
                    applyPlayerHit(state, now, events);
                    break;
                }
            }
        }

        // 7d. Egg droppings vs Player
        if (state.player.visible && now >= state.player.invulnerableUntil) {
            for (let i = state.eggDroppings.length - 1; i >= 0; i--) {
                if (aabbOverlap(state.player, state.eggDroppings[i])) {
                    state.eggDroppings.splice(i, 1);
                    applyPlayerHit(state, now, events);
                    break;
                }
            }
        }

        // 7e. Spider turds vs Player
        if (state.player.visible && now >= state.player.invulnerableUntil) {
            for (let i = state.spiderTurds.length - 1; i >= 0; i--) {
                if (aabbOverlap(state.player, state.spiderTurds[i])) {
                    state.spiderTurds.splice(i, 1);
                    applyPlayerHit(state, now, events);
                    break;
                }
            }
        }
    }

    // 8. Wave clear check
    if (
        state.phase === 'playing' &&
        state.eggs.length === 0 &&
        state.spiders.length === 0 &&
        state.player.visible &&
        state.ships > 0 &&
        state.pendingGameOverAt === null
    ) {
        state.phase = 'wave_won';
        events.push('wave_won');
    }

    return events;
}
