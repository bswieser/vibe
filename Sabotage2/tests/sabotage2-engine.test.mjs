import assert from 'node:assert/strict';
import test from 'node:test';
import {
    HGR_WIDTH,
    HGR_HEIGHT,
    COLS,
    SCORES,
    SPRITES,
    Sabotage2Engine
} from '../sabotage2-engine.js';

function createDeterministicRng(values) {
    let idx = 0;
    return () => {
        const v = values[idx % values.length];
        idx++;
        return v;
    };
}

test('Authentic HGR dimensions and 7-bit sprite byte masks are preserved', () => {
    assert.equal(HGR_WIDTH, 280);
    assert.equal(HGR_HEIGHT, 192);
    assert.equal(COLS, 40);

    // Exact 6502 disassembly bytes
    assert.deepEqual([...SPRITES.PARA_BODY], [0x1c, 0x3e, 0x7f, 0x41, 0x2a, 0x3e, 0x5d, 0x1c, 0x14, 0x22]);
    assert.equal(SPRITES.HELI_R.length, 10);
    assert.equal(SPRITES.HELI_L.length, 10);
    // Rotor blades are symmetrically balanced around the rotor mast (x=12 for HELI_R, x=8 for HELI_L)
    const decodeRowBits = (row) => {
        const xs = [];
        for (let bi = 0; bi < row.length; bi++) {
            for (let bit = 0; bit < 7; bit++) {
                if (row[bi] & (1 << bit)) xs.push(bi * 7 + bit);
            }
        }
        return xs;
    };
    for (const [heli, alt] of [[SPRITES.HELI_R, SPRITES.HELI_R_ROTOR_ALT], [SPRITES.HELI_L, SPRITES.HELI_L_ROTOR_ALT]]) {
        const mast = decodeRowBits(heli[1])[0];
        for (const bladeRow of [heli[0], alt]) {
            const xs = decodeRowBits(bladeRow);
            const leftSpan = mast - Math.min(...xs);
            const rightSpan = Math.max(...xs) - mast;
            assert.equal(leftSpan, rightSpan, `Rotor blade must be balanced around mast x=${mast} (left=${leftSpan}, right=${rightSpan})`);
        }
    }

    // Wave 2+ bomber & bomb masks stay strictly within 7-bit Apple II HGR range (<= 0x7F)
    assert.equal(SPRITES.BOMBER_R.length, 8);
    assert.equal(SPRITES.BOMBER_L.length, 8);
    assert.equal(SPRITES.BOMB.length, 6);
    for (const row of [...SPRITES.BOMBER_R, ...SPRITES.BOMBER_L]) {
        assert.equal(row.length, 4);
        for (const byte of row) assert.ok(byte >= 0 && byte <= 0x7F);
    }
    for (const byte of SPRITES.BOMB) {
        assert.ok(byte >= 0 && byte <= 0x7F);
    }
});

test('Firing deducts 1 point (floored at 0), clamps turret angle, and emits fire event', () => {
    const engine = new Sabotage2Engine({ rng: createDeterministicRng([0.5]) });
    engine.startGame();
    engine.score = 10;

    engine.rotateTurret(-10);
    assert.ok(engine.turretAngle >= -Math.PI + 0.15 - 1e-9);
    engine.rotateTurret(10);
    assert.ok(engine.turretAngle <= -0.15 + 1e-9);

    assert.equal(engine.fireBullet(), true);
    assert.equal(engine.score, 9);
    assert.equal(engine.bullets.length, 1);

    const events = engine.consumeEvents();
    assert.ok(events.some(e => e.type === 'fire'));

    engine.score = 0;
    engine.fireBullet();
    assert.equal(engine.score, 0, 'Score must not drop below 0');
});

test('Scoring rules: helicopter +10, paratrooper +5, chute +2 + splat, bomber +25, bomb +5', () => {
    const engine = new Sabotage2Engine({ rng: createDeterministicRng([0.5]) });
    engine.startGame();
    engine.spawnCooldown = 9999;

    // 1. Helicopter hit (+10)
    engine.helicopters.push({ x: 100, y: 40, vx: 0, dropped: true });
    engine.bullets.push({ x: 107, y: 45, vx: 0, vy: 0 });
    engine.step();
    assert.equal(engine.score, SCORES.HELICOPTER);
    assert.equal(engine.helicopters.length, 0);
    assert.ok(engine.shrapnel.length > 0);
    assert.ok(engine.consumeEvents().some(e => e.type === 'explode' && e.target === 'helicopter'));

    // 2. Paratrooper chute hit (+2), then plummets and splats on ground
    engine.paratroopers.push({ x: 50, y: 170, chute: true, landed: false });
    engine.bullets.push({ x: 50, y: 167, vx: 0, vy: 0 });
    engine.step();
    assert.equal(engine.score, SCORES.HELICOPTER + SCORES.CHUTE);
    assert.equal(engine.paratroopers.length, 1);
    assert.equal(engine.paratroopers[0].chute, false);
    assert.ok(engine.consumeEvents().some(e => e.type === 'chute'));

    // Advance until chuteless trooper splats
    for (let i = 0; i < 10; i++) engine.step();
    assert.equal(engine.paratroopers.length, 0, 'Chuteless paratrooper should splat on landing');
    assert.equal(engine.leftLanded, 0, 'Splatted trooper must not add to landed count');
    assert.ok(engine.consumeEvents().some(e => e.type === 'splat'));

    // 3. Direct paratrooper body hit (+5)
    engine.paratroopers.push({ x: 60, y: 90, chute: true, landed: false });
    engine.bullets.push({ x: 60, y: 93, vx: 0, vy: 0 });
    engine.step();
    assert.equal(engine.score, SCORES.HELICOPTER + SCORES.CHUTE + SCORES.PARATROOPER);
    assert.equal(engine.paratroopers.length, 0);

    // 4. Jet bomber hit (+25)
    engine.bombers.push({ x: 80, y: 30, vx: 0, dropped: true });
    engine.bullets.push({ x: 90, y: 34, vx: 0, vy: 0 });
    engine.step();
    assert.equal(engine.score, SCORES.HELICOPTER + SCORES.CHUTE + SCORES.PARATROOPER + SCORES.BOMBER);
    assert.equal(engine.bombers.length, 0);

    // 5. Falling bomb hit (+5)
    engine.bombs.push({ x: 140, y: 100, vx: 0, vy: 0, gravity: 0 });
    engine.bullets.push({ x: 140, y: 100, vx: 0, vy: 0 });
    engine.step();
    assert.equal(
        engine.score,
        SCORES.HELICOPTER + SCORES.CHUTE + SCORES.PARATROOPER + SCORES.BOMBER + SCORES.BOMB
    );
    assert.equal(engine.bombs.length, 0);
});

test('Turret zone (col 17..22) landing triggers instant GAMEOVER', () => {
    const engine = new Sabotage2Engine({ rng: createDeterministicRng([0.5]) });
    engine.startGame();
    engine.spawnCooldown = 9999;

    // Column 19 => x = 19 * 7 + 2 = 135
    engine.paratroopers.push({ x: 135, y: 183.5, chute: true, landed: false });
    engine.step();
    assert.equal(engine.mode, 'GAMEOVER');
    assert.equal(engine.turretDestroyed, true);
    assert.ok(engine.consumeEvents().some(e => e.type === 'gameover'));
});

test('4 landed troopers on one side trigger authentic march/sabotage OVERRUN -> GAMEOVER', () => {
    const engine = new Sabotage2Engine({ rng: createDeterministicRng([0.5]) });
    engine.startGame();
    engine.spawnCooldown = 9999;

    // Pre-land 3 troopers on left side (cols 5, 8, 12)
    engine.groundHeight[5] = 1;
    engine.groundHeight[8] = 1;
    engine.groundHeight[12] = 1;
    assert.equal(engine.leftLanded, 3);

    // 4th trooper lands at col 14 (x = 100)
    engine.paratroopers.push({ x: 100, y: 183.5, chute: true, landed: false });
    engine.step();

    assert.equal(engine.mode, 'OVERRUN');
    assert.equal(engine.overrunSide, 'left');
    assert.equal(engine.marchers.length, 4);
    assert.ok(engine.consumeEvents().some(e => e.type === 'overrun'));

    // Run ticks until marchers climb turret and complete sabotage -> GAMEOVER
    for (let i = 0; i < 160 && engine.mode === 'OVERRUN'; i++) {
        engine.step();
    }
    assert.equal(engine.mode, 'GAMEOVER');
    assert.equal(engine.turretDestroyed, true);
    assert.ok(engine.consumeEvents().some(e => e.type === 'gameover'));
});

test('Wave progression advances to Wave 2 and spawns Jet Bombers + Bombs', () => {
    const engine = new Sabotage2Engine({ rng: createDeterministicRng([0.05, 0.5, 0.01]) });
    engine.startGame();
    engine.spawnCooldown = 9999;

    // Destroy 6 helicopters to clear Wave 1
    for (let k = 0; k < 6; k++) {
        engine.helicopters.push({ x: 100, y: 40, vx: 0, dropped: true });
        engine.bullets.push({ x: 107, y: 45, vx: 0, vy: 0 });
        engine.step();
    }
    assert.equal(engine.wave, 2);
    assert.ok(engine.consumeEvents().some(e => e.type === 'wave' && e.wave === 2));

    // With rng returning 0.05 (< bomberChance in Wave 2), next spawn should be a Jet Bomber
    engine.spawnCooldown = 1;
    engine.step();
    assert.equal(engine.bombers.length, 1);

    // Dropping a bomb emits bomb event and destroys turret if unintercepted
    const bomb = engine.dropBombFrom(engine.bombers[0]);
    assert.ok(bomb);
    assert.ok(engine.consumeEvents().some(e => e.type === 'bomb'));

    for (let i = 0; i < 150 && engine.mode === 'PLAYING'; i++) {
        engine.step();
    }
    assert.equal(engine.mode, 'GAMEOVER');
});

test('Pause freezes simulation and blocks firing until resumed', () => {
    const engine = new Sabotage2Engine({ rng: createDeterministicRng([0.5]) });
    engine.startGame();
    engine.spawnHelicopter({ x: 50, y: 40, dir: 1, speed: 2 });
    const startTick = engine.tick;
    const startX = engine.helicopters[0].x;

    assert.equal(engine.togglePause(), true);
    assert.equal(engine.fireBullet(), false);
    engine.step();
    engine.step();
    assert.equal(engine.tick, startTick);
    assert.equal(engine.helicopters[0].x, startX);

    assert.equal(engine.togglePause(), false);
    engine.step();
    assert.equal(engine.tick, startTick + 1);
    assert.ok(engine.helicopters[0].x > startX);
});
