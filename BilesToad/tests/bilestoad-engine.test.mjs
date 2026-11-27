import test from 'node:test';
import assert from 'node:assert/strict';

import {
    WORLD_MIN_X,
    WORLD_MAX_X,
    WORLD_MIN_Y,
    WORLD_MAX_Y,
    AXE_DAMAGE,
    BEAM_ANIMATION_DURATION,
    DEFAULT_PRESETS,
    WALK_ANIMATION,
    Player,
    createButtons,
    createDefaultExtents,
    dtor,
    rtod,
    normalizeAngle,
    rotatePoint,
    getRect,
    checkPolygonCollision,
    clampAngleToLimits,
    stepAngleToward,
    getPresetData,
    createExitDoor,
    checkPlayerExit,
    computeAIButtons,
    resolveFighterBodyCollisions,
    getAiDifficultyProfile,
    FIGHTER_BODY_RADIUS_FACTOR,
    resolveCombatFrame,
    checkWinCondition,
    createMatchPlayers,
    createSimulationState,
    enterEscapePhaseState,
    stepSimulation
} from '../bilestoad-engine.js';

function makeSeededRng(seed = 42) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

test('angle & geometry helpers: normalizeAngle and fixed clockwise rotatePoint', () => {
    assert.equal(normalizeAngle(0), 0);
    assert.equal(normalizeAngle(180), 180);
    assert.equal(normalizeAngle(-180), 180);
    assert.equal(normalizeAngle(270), -90);
    assert.equal(normalizeAngle(-270), 90);
    assert.ok(Math.abs(rtod(dtor(135)) - 135) < 1e-9);

    // Clockwise +90° in Y-down canvas coords maps (10, 0) -> (0, +10)
    const rotated = rotatePoint({ x: 10, y: 0 }, { x: 0, y: 0 }, 90);
    assert.ok(Math.abs(rotated.x - 0) < 1e-9, `Expected x≈0, got ${rotated.x}`);
    assert.ok(Math.abs(rotated.y - 10) < 1e-9, `Expected y≈10 (clockwise Y-down), got ${rotated.y}`);

    // +45° around (100, 100) for offset (10, 0) -> (100 + 7.071, 100 + 7.071)
    const r45 = rotatePoint({ x: 110, y: 100 }, { x: 100, y: 100 }, 45);
    assert.ok(Math.abs(r45.x - (100 + Math.SQRT1_2 * 10)) < 1e-9);
    assert.ok(Math.abs(r45.y - (100 + Math.SQRT1_2 * 10)) < 1e-9);
});

test('SAT polygon collision detects overlap, separation, and rotated intersections', () => {
    const a = getRect(20, 20, 100, 100, 0);
    const b = getRect(20, 20, 115, 100, 0);
    const c = getRect(20, 20, 130, 100, 0);
    assert.equal(checkPolygonCollision(a, b), true);
    assert.equal(checkPolygonCollision(a, c), false);

    // Rotated long bar at 45° intersecting a box along diagonal (+x, +y)
    const bar = getRect(100, 6, 100, 100, 45);
    const targetHit = getRect(10, 10, 130, 130, 0);
    const targetMiss = getRect(10, 10, 130, 70, 0);
    assert.equal(checkPolygonCollision(bar, targetHit), true);
    assert.equal(checkPolygonCollision(bar, targetMiss), false);
});

test('clampAngleToLimits handles normal ranges and ±180° wrapped ranges', () => {
    // Normal arc [-80, 0]
    assert.equal(clampAngleToLimits(-40, -80, 0), -40);
    assert.equal(clampAngleToLimits(-100, -80, 0), -80);
    assert.equal(clampAngleToLimits(25, -80, 0), 0);

    // Wrapped arc leftUpperArm [-190 -> +170, 270 -> -90]
    assert.equal(clampAngleToLimits(180, -190, 270), 180);
    assert.equal(clampAngleToLimits(-135, -190, 270), -135);
    assert.equal(clampAngleToLimits(0, -190, 270), -90); // 0 is closer to -90 (90°) than +170 (170°)
});

test('Player kinematics, movement, wall clamping, and presets work cleanly', () => {
    const ext = createDefaultExtents();
    const p = new Player(1500, 1500, 0, 'p0', ext, { skipBeamIn: true });

    // Initially at 100% HP and all parts attached with valid bounds
    assert.equal(Math.round(p.getTotalHpPercent()), 100);
    assert.equal(p.axeHead.bounds.length, 4);
    assert.equal(p.shield.bounds.length, 4);

    // Move forward (angle 0 -> North -> -Y)
    const moveRes = p.updateState(createButtons({ move: 1 }), { rng: makeSeededRng(1) });
    assert.equal(moveRes.moved, true);
    assert.equal(p.bodyData.x, 1500);
    assert.equal(p.bodyData.y, 1490);
    assert.equal(p.walkFrame, 1);

    // Wall clamping near top wall during PLAYING
    p.bodyData.y = WORLD_MIN_Y + ext.body.height / 2 + 2;
    p.updateState(createButtons({ move: 1 }), { gameState: 'PLAYING', rng: makeSeededRng(1) });
    assert.equal(p.bodyData.y, WORLD_MIN_Y + ext.body.height / 2);

    // Pose preset activation & interpolation
    assert.ok(getPresetData(2, DEFAULT_PRESETS));
    p.updateState(createButtons({ button: 2 }), { constraintsEnabled: false, rng: makeSeededRng(1) });
    assert.ok(p.activePresetData !== null);
    for (let i = 0; i < 40; i++) {
        p.updateState(createButtons(), { constraintsEnabled: false, rng: makeSeededRng(1) });
    }
    assert.equal(p.activePresetData, null);
    assert.equal(p.rightUpperArmData.angle, -90);
});

test('Dismemberment hierarchy severs hands, arms, equipment, and kills on head/body loss', () => {
    const ext = createDefaultExtents();
    const rng = makeSeededRng(7);

    // 1. Direct rightHand severing detaches hand + axeShaft + axeHead
    const p1 = new Player(500, 500, 0, 'p1', ext, { skipBeamIn: true });
    const handRes = p1.takeDamage('rightHand', ext.rightHand.hitPoints, { playerIndex: 0, rng });
    assert.equal(handRes.damaged, true);
    assert.equal(handRes.died, false);
    assert.equal(p1.rightHandData.attached, false);
    assert.equal(p1.axeHead.bounds, undefined);
    const severedKeys1 = handRes.detachedLimbs.map(l => l.imageKey);
    assert.ok(severedKeys1.includes('rightHand'));
    assert.ok(severedKeys1.includes('axeShaft'));
    assert.ok(severedKeys1.includes('axeHead'));

    // 2. Direct leftHand severing detaches hand + shield
    const leftHandRes = p1.takeDamage('leftHand', ext.leftHand.hitPoints, { playerIndex: 0, rng });
    assert.equal(p1.leftHandData.attached, false);
    assert.equal(p1.shield.bounds, undefined);
    assert.ok(leftHandRes.detachedLimbs.some(l => l.imageKey === 'shield'));

    // 3. Upper arm severing cascades down to lower arm, hand, and weapon
    const p2 = new Player(600, 600, 0, 'p2', ext, { skipBeamIn: true });
    const upperRes = p2.takeDamage('rightUpperArm', ext.rightUpperArm.hitPoints, { playerIndex: 1, rng });
    assert.equal(p2.rightUpperArmData.attached, false);
    assert.equal(p2.rightLowerArmData.attached, false);
    assert.equal(p2.rightHandData.attached, false);
    assert.ok(upperRes.detachedLimbs.some(l => l.imageKey === 'rightUpperArm'));
    assert.ok(upperRes.detachedLimbs.some(l => l.imageKey === 'rightLowerArm'));
    assert.ok(upperRes.detachedLimbs.some(l => l.imageKey === 'axeHead'));

    // 4. Fatal head hit kills fighter and detaches remaining limbs & feet
    const killRes = p2.takeDamage('head', ext.head.hitPoints, { playerIndex: 1, rng });
    assert.equal(killRes.died, true);
    assert.equal(p2.isAlive, false);
    assert.equal(p2.getTotalHpPercent(), 0);
    assert.ok(killRes.detachedLimbs.some(l => l.imageKey === 'leftFoot'));
    assert.ok(killRes.detachedLimbs.some(l => l.imageKey === 'rightFoot'));
});

test('resolveCombatFrame handles shield blocking and direct axe hits', () => {
    const ext = createDefaultExtents();
    const attacker = new Player(1000, 1000, 0, 'att', ext, { skipBeamIn: true });
    const defender = new Player(1000, 1000, 0, 'def', ext, { skipBeamIn: true });

    // Place defender's shield directly on top of attacker's axeHead
    defender.shield.bounds = getRect(40, 40, attacker.axeHead.x, attacker.axeHead.y, 0);
    defender.shield.x = attacker.axeHead.x;
    defender.shield.y = attacker.axeHead.y;
    const shieldHpBefore = defender.shieldData.hp;

    const blockEvents = resolveCombatFrame([attacker, defender], { rng: makeSeededRng(3) });
    assert.equal(blockEvents.hits.length, 1);
    assert.equal(blockEvents.hits[0].blocked, true);
    assert.equal(defender.shieldData.hp, shieldHpBefore - AXE_DAMAGE / 2);
    assert.ok(blockEvents.sparkles.length >= 1);

    // Now break shield and place defender body directly under attacker axeHead
    attacker.axeHitCooldown = 0;
    defender.shieldData.hp = 0;
    defender.calculatePosition();
    defender.bodyData.x = attacker.axeHead.x;
    defender.bodyData.y = attacker.axeHead.y;
    defender.calculatePosition();
    const bodyHpBefore = defender.bodyData.hp;

    const hitEvents = resolveCombatFrame([attacker, defender], { rng: makeSeededRng(3) });
    assert.equal(hitEvents.hits.length, 1);
    assert.equal(hitEvents.hits[0].blocked, false);
    assert.ok(defender.bodyData.hp < bodyHpBefore || defender.headData.hp < ext.head.hitPoints);
    assert.ok(hitEvents.bloodSplatters.length >= 1);
});

test('AI controller: collaborative, antagonistic FFA, friendly avoidance, flee, and escape', () => {
    const ext = createDefaultExtents();
    const human = new Player(1500, 1500, 0, 'human', ext, { isAi: false, skipBeamIn: true });
    const ai1 = new Player(1500, 1700, 0, 'ai1', ext, { isAi: true, skipBeamIn: true });
    const ai2 = new Player(1500, 1720, 0, 'ai2', ext, { isAi: true, skipBeamIn: true });

    // Collaborative friendly separation avoidance when two AIs are < 70px apart
    const avoidBtns = computeAIButtons(ai1, [human, ai1, ai2], { isAiAntagonistic: false, rng: makeSeededRng(5) });
    assert.equal(avoidBtns.move, 1);
    assert.ok(ai1.aiAvoidanceCooldown > 0);

    // Move ai2 far away; ai1 should attack human
    ai1.aiAvoidanceCooldown = 0;
    ai2.bodyData.x = 2200;
    ai2.calculatePosition();
    const atkBtns = computeAIButtons(ai1, [human, ai1, ai2], { isAiAntagonistic: false, rng: makeSeededRng(5) });
    assert.equal(ai1.aiMode, 'attacking');
    assert.equal(ai1.aiTarget, human);
    assert.equal(atkBtns.move, 1);

    // Disarmed AI flees even at high HP
    ai1.rightHandData.attached = false;
    computeAIButtons(ai1, [human, ai1, ai2], { isAiAntagonistic: false, rng: makeSeededRng(5) });
    assert.equal(ai1.aiMode, 'fleeing');

    // Antagonistic mode allows targeting another AI (especially lowest HP)
    ai1.rightHandData.attached = true;
    ai1.aiTarget = null;
    ai2.bodyData.hp = 10;
    computeAIButtons(ai1, [human, ai1, ai2], { isAiAntagonistic: true, rng: () => 0 });
    assert.equal(ai1.aiTarget, ai2);

    // Escape phase overrides targeting and steers toward exitDoor
    const door = { wall: 'top', x: 1400, y: WORLD_MIN_Y, width: 108, height: 10 };
    const escBtns = computeAIButtons(ai1, [human, ai1], { gameState: 'ESCAPE_PHASE', exitDoor: door, rng: makeSeededRng(5) });
    assert.equal(ai1.aiMode, 'escaping');
    assert.equal(escBtns.move, 1);
});

test('Escape Phase exit door detection prevents wall tunneling and ends game', () => {
    const rng = makeSeededRng(99);
    const sim = createSimulationState({ numAiOpponents: 1, now: 0, rng, skipBeamIn: true });
    assert.equal(enterEscapePhaseState(sim, () => 0.1), true); // wallChoice 0 -> 'top'
    assert.equal(sim.gameState, 'ESCAPE_PHASE');
    assert.equal(sim.exitDoor.wall, 'top');

    // Place human right at top door and step straight through beyond WORLD_MIN_Y
    const human = sim.players[0];
    human.bodyData.x = sim.exitDoor.x + sim.exitDoor.width / 2;
    human.bodyData.y = WORLD_MIN_Y + 4;
    human.bodyData.angle = 0; // facing North
    human.calculatePosition();

    const ev = stepSimulation(sim, createButtons({ move: 1 }), 5000, rng);
    assert.ok(human.bodyData.y < WORLD_MIN_Y, 'Player should pass through open top exit door');
    assert.equal(ev.escapedPlayerIndex, 0);
    assert.equal(ev.gameEnded, true);
    assert.equal(sim.gameState, 'GAME_OVER');
    assert.equal(sim.winnerIndex, 0);
    assert.equal(sim.winReason, 'Escape');
});

test('Simulation beam-in completion, ring spawn, and win condition checks', () => {
    const rng = makeSeededRng(12);
    const sim = createSimulationState({ numAiOpponents: 3, now: 1000, rng });
    assert.equal(sim.players.length, 4);
    assert.equal(sim.players[0].isBeamingIn, true);

    // Before BEAM_ANIMATION_DURATION, fighter stays beaming in
    stepSimulation(sim, createButtons(), 1000 + BEAM_ANIMATION_DURATION - 10, rng);
    assert.equal(sim.players[0].isBeamingIn, true);

    // At BEAM_ANIMATION_DURATION, fighter finishes beaming in cleanly without needing draw()
    stepSimulation(sim, createButtons(), 1000 + BEAM_ANIMATION_DURATION, rng);
    assert.equal(sim.players[0].isBeamingIn, false);

    // KO win condition when only 1 survivor remains
    sim.players[1].isAlive = false;
    sim.players[2].isAlive = false;
    sim.players[3].isAlive = false;
    const wc = checkWinCondition(sim.players, 'PLAYING');
    assert.equal(wc.isOver, true);
    assert.equal(wc.winnerIndex, 0);
    assert.equal(wc.reason, 'KO');

    // Verify stepAngleToward wraps shortest path across ±180°
    const step = stepAngleToward(175, -175, 5);
    assert.equal(step.angle, 180);
    assert.equal(step.actualChange, 5);

    // Verify createExitDoor works for all 4 walls
    const ext = createDefaultExtents();
    const walls = [0.0, 0.3, 0.6, 0.9].map(v => createExitDoor(ext, () => v).wall);
    assert.deepEqual(walls, ['top', 'bottom', 'left', 'right']);

    // Verify 0-AI solo practice spawns 1 human
    const solo = createMatchPlayers(0, ext, { rng });
    assert.equal(solo.length, 1);
    assert.equal(solo[0].isAi, false);
    assert.equal(WALK_ANIMATION.length, 8);
});

test('Fighter-to-fighter body collision separates overlapping living fighters without NaN', () => {
    const ext = createDefaultExtents();
    const minDist = 2 * ext.body.width * FIGHTER_BODY_RADIUS_FACTOR;

    // 1. Overlapping fighters pushed apart to >= minDist
    const p1 = new Player(1500, 1500, 0, 'p1', ext, { skipBeamIn: true });
    const p2 = new Player(1510, 1500, 180, 'p2', ext, { skipBeamIn: true });
    const sepCount = resolveFighterBodyCollisions([p1, p2]);
    assert.ok(sepCount >= 1, 'Expected separation to trigger for overlapping fighters');
    const distAfter = Math.hypot(p2.bodyData.x - p1.bodyData.x, p2.bodyData.y - p1.bodyData.y);
    assert.ok(distAfter >= minDist - 0.5, `Expected separated distance >= ${minDist}, got ${distAfter}`);

    // 2. Exact zero-distance overlap separates cleanly with finite coordinates
    const p3 = new Player(1500, 1500, 0, 'p3', ext, { skipBeamIn: true });
    const p4 = new Player(1500, 1500, 0, 'p4', ext, { skipBeamIn: true });
    resolveFighterBodyCollisions([p3, p4]);
    assert.ok(Number.isFinite(p3.bodyData.x) && Number.isFinite(p3.bodyData.y));
    assert.ok(Number.isFinite(p4.bodyData.x) && Number.isFinite(p4.bodyData.y));
    assert.ok(Math.hypot(p4.bodyData.x - p3.bodyData.x, p4.bodyData.y - p3.bodyData.y) >= minDist - 0.5);

    // 3. Dead or beaming fighters are not separated
    const dead = new Player(1500, 1500, 0, 'dead', ext, { skipBeamIn: true });
    dead.isAlive = false;
    const alive = new Player(1505, 1500, 0, 'alive', ext, { skipBeamIn: true });
    const noSep = resolveFighterBodyCollisions([dead, alive]);
    assert.equal(noSep, 0);
    assert.equal(alive.bodyData.x, 1505);

    // 4. stepSimulation prevents walking straight through an opponent torso
    const rng = makeSeededRng(101);
    const sim = createSimulationState({ numAiOpponents: 1, allAiEnabled: false, rng, skipBeamIn: true });
    sim.players[0].bodyData.x = 1500;
    sim.players[0].bodyData.y = 1540;
    sim.players[0].bodyData.angle = 0; // facing North toward AI
    sim.players[0].calculatePosition();
    sim.players[1].bodyData.x = 1500;
    sim.players[1].bodyData.y = 1500;
    sim.players[1].calculatePosition();

    for (let i = 0; i < 6; i++) {
        stepSimulation(sim, createButtons({ move: 1 }), 1000 + i * 100, rng);
    }
    const finalDist = Math.hypot(
        sim.players[1].bodyData.x - sim.players[0].bodyData.x,
        sim.players[1].bodyData.y - sim.players[0].bodyData.y
    );
    assert.ok(finalDist >= minDist - 1.0, `Fighters must not pass through torsos (dist=${finalDist})`);
});

test('AI difficulty scales reaction/aggression and AI actively blocks with left shield arm', () => {
    const ext = createDefaultExtents();
    const easyProfile = getAiDifficultyProfile('easy');
    const normalProfile = getAiDifficultyProfile('normal');
    const hardProfile = getAiDifficultyProfile('hard');

    assert.ok(hardProfile.attackCycleFrames < normalProfile.attackCycleFrames);
    assert.ok(normalProfile.attackCycleFrames < easyProfile.attackCycleFrames);
    assert.ok(hardProfile.fleeHpThreshold < easyProfile.fleeHpThreshold);
    assert.ok(hardProfile.shieldEngageDist > easyProfile.shieldEngageDist);

    // Verify difficulty propagates through createSimulationState and player.difficulty
    const sim = createSimulationState({ numAiOpponents: 1, aiDifficulty: 'hard', skipBeamIn: true, rng: makeSeededRng(5) });
    assert.equal(sim.players[1].difficulty, 'hard');
    assert.equal(sim.players[1].aiDifficulty, 'hard');

    // At 40% total HP: 'easy' flees (threshold 55%), 'hard' keeps attacking (threshold 30%)
    const human = new Player(1500, 1500, 180, 'human', ext, { isAi: false, skipBeamIn: true });
    const easyAi = new Player(1500, 1600, 0, 'easyAi', ext, { isAi: true, difficulty: 'easy', skipBeamIn: true });
    const hardAi = new Player(1500, 1600, 0, 'hardAi', ext, { isAi: true, difficulty: 'hard', skipBeamIn: true });

    // Reduce both AIs to ~40% total HP (keeping body/head alive and arms attached)
    for (const ai of [easyAi, hardAi]) {
        ai.bodyData.hp = 40;
        ai.headData.hp = 30;
        ai.leftUpperArmData.hp = 20;
        ai.leftLowerArmData.hp = 12;
        ai.leftHandData.hp = 8;
        ai.rightUpperArmData.hp = 20;
        ai.rightLowerArmData.hp = 12;
        ai.rightHandData.hp = 8;
    }

    computeAIButtons(easyAi, [human, easyAi], { rng: makeSeededRng(9) });
    computeAIButtons(hardAi, [human, hardAi], { rng: makeSeededRng(9) });
    assert.equal(easyAi.aiMode, 'fleeing', 'Easy AI should flee at 40% HP');
    assert.equal(hardAi.aiMode, 'attacking', 'Hard AI should stay aggressive at 40% HP');

    // Active shield defense: AI facing nearby opponent raises/angles left shield arm
    const shieldAi = new Player(1500, 1610, 0, 'shieldAi', ext, { isAi: true, difficulty: 'hard', skipBeamIn: true });
    // Put left arm out of guard position
    shieldAi.leftUpperArmData.angle = 175;
    shieldAi.leftLowerArmData.angle = 5;
    shieldAi.leftHandData.angle = 50;
    shieldAi.calculatePosition();

    const shieldBtns = computeAIButtons(shieldAi, [human, shieldAi], { rng: makeSeededRng(11) });
    assert.ok(
        shieldBtns.leftUpperArm !== 0 || shieldBtns.leftLowerArm !== 0 || shieldBtns.leftHand !== 0,
        'AI must actively move its left shield arm to block nearby opponents'
    );
});
