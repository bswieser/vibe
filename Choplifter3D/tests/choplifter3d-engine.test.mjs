import test from 'node:test';
import assert from 'node:assert/strict';
import {
    Choplifter3DGame,
    BASE_HELICOPTER_SPEED,
    TURNING_SPEED_PENALTY_FACTOR,
    VERTICAL_SPEED,
    EFFECTIVE_MIN_ALTITUDE,
    MAX_ALTITUDE,
    INITIAL_ALTITUDE,
    MAX_ONBOARD_CAPACITY,
    PICKUP_RADIUS,
    PERSON_DETECTION_RADIUS,
    ROTOR_SPIN_SPEED,
    HELIPAD_POS
} from '../choplifter3d-engine.js';

test('seeded PRNG produces deterministic spawns and reset restores initial state', () => {
    const g1 = new Choplifter3DGame({ seed: 4242 });
    const g2 = new Choplifter3DGame({ seed: 4242 });

    assert.equal(g1.people.length, 10);
    assert.deepEqual(g1.people, g2.people);
    assert.deepEqual(g1.trees, g2.trees);

    // Mutate state then reset
    for (let i = 0; i < 15; i++) g1.step({ arrowup: true, a: true });
    g1.rescued = 5;
    g1.onboard = 3;
    g1.reset();

    assert.equal(g1.tick, 0);
    assert.equal(g1.rescued, 0);
    assert.equal(g1.onboard, 0);
    assert.equal(g1.helicopter.x, HELIPAD_POS.x);
    assert.equal(g1.helicopter.z, HELIPAD_POS.z);
    assert.equal(g1.helicopter.y, INITIAL_ALTITUDE);
    assert.deepEqual(g1.people, g2.people);
});

test('8-way flight works with Arrows, Numpad 1-9 diagonals, and WASD mode', () => {
    const g = new Choplifter3DGame({ seed: 100 });
    // Align yaw South (+Z = 0) and fly South with ArrowDown
    g.helicopter.yaw = 0;
    const z0 = g.helicopter.z;
    g.step({ arrowdown: true });
    assert.ok(g.helicopter.z > z0, 'ArrowDown moves +Z (South)');

    // Fly North-West using Numpad 7 pure diagonal
    const xBefore7 = g.helicopter.x;
    const zBefore7 = g.helicopter.z;
    g.step({ numpad7: true });
    assert.ok(g.helicopter.x < xBefore7 && g.helicopter.z < zBefore7, 'Numpad7 moves NW (-X, -Z)');

    // Fly South-East using Numpad 3
    const xBefore3 = g.helicopter.x;
    const zBefore3 = g.helicopter.z;
    g.step({ '3': true });
    assert.ok(g.helicopter.x > xBefore3 && g.helicopter.z > zBefore3, 'Numpad 3 moves SE (+X, +Z)');

    // Classic mode W/S/D flight
    const xBeforeD = g.helicopter.x;
    g.step({ d: true });
    assert.ok(g.helicopter.x > xBeforeD, 'D moves East (+X)');

    // Full WASD mode allows A to fly West (-X) without ascending
    g.toggleWasdMode();
    assert.equal(g.wasdMode, true);
    const xBeforeA = g.helicopter.x;
    const yBeforeA = g.helicopter.y;
    g.step({ a: true });
    assert.ok(g.helicopter.x < xBeforeA, 'In WASD mode, A moves West (-X)');
    assert.equal(g.helicopter.y, yBeforeA, 'In WASD mode, A does not ascend');
});

test('smooth yaw lerping and sharp-turn speed penalty match cl3d.htm', () => {
    const g = new Choplifter3DGame({ seed: 7 });
    // Facing South (yaw = 0), command North (-Z -> targetAngle = PI) -> sharp turn!
    g.helicopter.yaw = 0;
    const z0 = g.helicopter.z;
    g.step({ arrowup: true });

    assert.equal(g.helicopter.isTurningSharply, true, '180-degree reversal triggers sharp-turn penalty');
    assert.ok(
        Math.abs(g.helicopter.currentSpeed - BASE_HELICOPTER_SPEED * TURNING_SPEED_PENALTY_FACTOR) < 1e-6,
        'Speed is reduced by turningSpeedPenaltyFactor during sharp turn'
    );
    assert.ok(Math.abs(g.helicopter.z - (z0 - BASE_HELICOPTER_SPEED * TURNING_SPEED_PENALTY_FACTOR)) < 1e-6);
    assert.ok(g.helicopter.yaw > 0, 'Yaw lerps smoothly toward target angle rather than snapping');

    // Align directly North and verify full speed
    g.helicopter.yaw = Math.PI;
    g.step({ arrowup: true });
    assert.equal(g.helicopter.isTurningSharply, false);
    assert.ok(Math.abs(g.helicopter.currentSpeed - BASE_HELICOPTER_SPEED) < 1e-6);
});

test('altitude bounds, rotor spinning, and ground-lock behavior', () => {
    const g = new Choplifter3DGame({ seed: 9 });
    const startY = g.helicopter.y;

    // Ascend with A, Q, and PageUp
    g.step({ a: true });
    assert.ok(Math.abs(g.helicopter.y - (startY + VERTICAL_SPEED)) < 1e-6);
    g.step({ q: true });
    assert.ok(Math.abs(g.helicopter.y - (startY + VERTICAL_SPEED * 2)) < 1e-6);
    g.step({ pageup: true });
    assert.ok(Math.abs(g.helicopter.y - (startY + VERTICAL_SPEED * 3)) < 1e-6);

    // Rotors spin continuously
    assert.ok(Math.abs(g.helicopter.mainRotorAngle - ROTOR_SPIN_SPEED * 3) < 1e-6);
    assert.ok(Math.abs(g.helicopter.tailRotorAngle - ROTOR_SPIN_SPEED * 3) < 1e-6);

    // Descend all the way to ground using Z / E / PageDown
    for (let i = 0; i < 150; i++) g.step({ z: true });
    assert.equal(g.helicopter.y, EFFECTIVE_MIN_ALTITUDE);
    assert.equal(g.getAltitudeAGL(), 0);
    assert.equal(g.helicopter.isOnGround, true);
    assert.equal(g.helicopter.isLanded, true);

    // Horizontal movement is locked while sitting on the ground
    const gx = g.helicopter.x;
    const gz = g.helicopter.z;
    g.step({ arrowright: true, arrowup: true });
    assert.equal(g.helicopter.x, gx);
    assert.equal(g.helicopter.z, gz);

    // Upper ceiling clamp
    for (let i = 0; i < 400; i++) g.step({ a: true });
    assert.equal(g.helicopter.y, MAX_ALTITUDE);
});

test('person detection, running, pickup, capacity cap, and Home Helipad drop-off', () => {
    const g = new Choplifter3DGame({ seed: 55, initialPeople: 0, initialTrees: 0 });

    // Place helicopter landed away from the helipad
    g.helicopter.x = 30;
    g.helicopter.z = 0;
    g.helicopter.y = EFFECTIVE_MIN_ALTITUDE;

    // Place a person within detection radius (distance = 10 < 15)
    g.people.push({
        uid: 100,
        x: 40,
        y: 0.32,
        z: 0,
        isPickedUp: false,
        isRunning: false,
        facingYaw: 0,
        runPhase: 0
    });

    // Step once while landed -> person detects chopper and starts running toward it
    g.step({});
    assert.equal(g.people.length, 1);
    assert.equal(g.people[0].isRunning, true);
    assert.ok(g.people[0].x < 40, 'Detected survivor runs toward landed helicopter');

    // Lift off -> survivor stops running
    g.helicopter.y = 8;
    g.step({});
    assert.equal(g.people[0].isRunning, false);

    // Land again and let survivor run all the way into pickup radius
    g.helicopter.y = EFFECTIVE_MIN_ALTITUDE;
    for (let i = 0; i < 200 && g.people.length > 0; i++) {
        g.step({});
    }
    assert.equal(g.onboard, 1, 'Survivor boarded the helicopter');
    assert.equal(g.rescued, 0, 'In Base Drop-Off mode, rescued stays 0 until Home Helipad');

    // Fill cabin to MAX_ONBOARD_CAPACITY (8) and verify 9th person cannot board
    for (let i = 0; i < MAX_ONBOARD_CAPACITY; i++) {
        g.people.push({
            uid: 200 + i,
            x: 30 + (PICKUP_RADIUS * 0.4),
            y: 0.32,
            z: 0,
            isPickedUp: false,
            isRunning: false,
            facingYaw: 0,
            runPhase: 0
        });
    }
    g.step({});
    assert.equal(g.onboard, MAX_ONBOARD_CAPACITY, 'Onboard is capped at 8');
    assert.ok(g.people.length >= 1, 'Extra survivor waits on ground when cabin is full');

    // Fly back and land on Home Helipad (0, 0) -> all 8 onboard bank into rescued!
    g.helicopter.x = HELIPAD_POS.x;
    g.helicopter.z = HELIPAD_POS.z;
    g.helicopter.y = EFFECTIVE_MIN_ALTITUDE;
    g.step({});
    assert.equal(g.onboard, 0, 'All onboard passengers disembark at Home Helipad');
    assert.equal(g.rescued, MAX_ONBOARD_CAPACITY, 'All 8 passengers banked as rescued');
});

test('instant rescue toggle and wireframe toggle work cleanly', () => {
    const g = new Choplifter3DGame({ seed: 12, initialPeople: 0, initialTrees: 0 });
    assert.equal(g.wireframe, false);
    assert.equal(g.toggleWireframe(), true);
    assert.equal(g.wireframe, true);
    assert.equal(g.toggleWireframe(), false);

    assert.equal(g.instantRescue, false);
    assert.equal(g.toggleInstantRescue(), true);

    g.helicopter.x = 25;
    g.helicopter.z = 0;
    g.helicopter.y = EFFECTIVE_MIN_ALTITUDE;
    g.people.push({
        uid: 500,
        x: 25.5,
        y: 0.32,
        z: 0,
        isPickedUp: false,
        isRunning: false,
        facingYaw: 0,
        runPhase: 0
    });
    g.step({});
    assert.equal(g.rescued, 1, 'Instant Rescue immediately increments rescued');
    assert.equal(g.onboard, 0, 'Instant Rescue leaves onboard at 0');

    // Verify automatic wave respawn when ground + onboard hit zero
    assert.ok(g.people.length > 0, 'Auto-respawns new survivors when field empties');
    assert.ok(PERSON_DETECTION_RADIUS > PICKUP_RADIUS);
});

test('ground raiders hunt survivors, kill them on contact, and trigger all_lost game over', () => {
    const g = new Choplifter3DGame({ seed: 77, initialPeople: 0, initialTrees: 0, initialEnemies: 0 });
    g.people.push({
        uid: 900,
        x: 35,
        y: 0.32,
        z: 0,
        isPickedUp: false,
        isRunning: false,
        facingYaw: 0,
        runPhase: 0
    });
    g.enemies.push({
        uid: 901,
        type: 'tank',
        x: 41,
        y: 0.55,
        z: 0,
        yaw: 0,
        turretYaw: 0,
        pitch: 0,
        roll: 0,
        hp: 2,
        maxHp: 2,
        fireCooldown: 999,
        hitFlash: 0,
        radius: 1.85
    });

    const startDist = Math.hypot(g.enemies[0].x - g.people[0].x, g.enemies[0].z - g.people[0].z);
    g.step({});
    const afterDist = Math.hypot(g.enemies[0].x - g.people[0].x, g.enemies[0].z - g.people[0].z);
    assert.ok(afterDist < startDist, 'Ground Raider should actively move toward nearest survivor');

    // Advance until Raider reaches and eliminates the sole survivor
    for (let i = 0; i < 200 && !g.gameOver; i++) {
        g.step({});
    }
    assert.equal(g.killed, 1, 'Raider should eliminate the survivor');
    assert.equal(g.gameOver, true, 'Losing all survivors without saving any should trigger Game Over');
    assert.equal(g.gameOverReason, 'all_lost');
});

test('rescuing all living survivors advances level and spawns an Enemy Attack Chopper on Level 2+', () => {
    const g = new Choplifter3DGame({ seed: 101, initialPeople: 0, initialTrees: 0, initialEnemies: 0 });
    assert.equal(g.level, 1);

    // Place 1 survivor right next to landed chopper on Home Helipad (so Instant Mode or Helipad banks immediately)
    g.instantRescue = true;
    g.helicopter.x = 22;
    g.helicopter.z = 0;
    g.helicopter.y = EFFECTIVE_MIN_ALTITUDE;
    g.people.push({
        uid: 1001,
        x: 22.5,
        y: 0.32,
        z: 0,
        isPickedUp: false,
        isRunning: false,
        facingYaw: 0,
        runPhase: 0
    });

    g.step({});
    assert.equal(g.level, 2, 'Saving all living survivors should advance to Level 2');
    assert.ok(g.people.length >= 12, 'Level 2 should spawn an expanded survivor roster');
    assert.ok(
        g.enemies.some(e => e.type === 'chopper'),
        'Level 2+ must spawn an Enemy Attack Chopper'
    );
    assert.ok(
        g.enemies.some(e => e.type === 'tank'),
        'Level 2+ must also spawn Ground Raider tanks'
    );
});

test('player nose cannon destroys hostiles, helipad repairs hull, and 0 HP crashes helicopter', () => {
    const g = new Choplifter3DGame({ seed: 202, initialPeople: 0, initialTrees: 0, initialEnemies: 0 });
    g.helicopter.x = 0;
    g.helicopter.y = 8;
    g.helicopter.z = 0;
    g.helicopter.yaw = 0; // facing +Z

    // Place enemy tank directly ahead along +Z
    g.enemies.push({
        uid: 1200,
        type: 'tank',
        x: 0,
        y: 0.55,
        z: 18,
        yaw: 0,
        turretYaw: 0,
        pitch: 0,
        roll: 0,
        hp: 2,
        maxHp: 2,
        fireCooldown: 999,
        hitFlash: 0,
        radius: 1.85
    });

    // Fire nose cannon repeatedly until tank is destroyed
    for (let i = 0; i < 60 && g.enemies.length > 0; i++) {
        g.step({ ' ': true });
    }
    assert.equal(g.enemies.length, 0, 'Player nose cannon should destroy targeted Raider Tank');
    assert.equal(g.enemiesDestroyed, 1);

    // Damage hull, land on Home Helipad, and confirm repair
    g.helicopter.health = 50;
    g.helicopter.x = HELIPAD_POS.x;
    g.helicopter.z = HELIPAD_POS.z;
    g.helicopter.y = EFFECTIVE_MIN_ALTITUDE;
    g.step({});
    assert.ok(g.helicopter.health > 50, 'Landing on Home Helipad should repair helicopter hull');

    // Critical damage triggers crashed Game Over
    g._damageHelicopter(200, 'crashed');
    assert.equal(g.helicopter.health, 0);
    assert.equal(g.gameOver, true);
    assert.equal(g.gameOverReason, 'crashed');
});

test('camera modes switch cleanly between tactical, chase, and pov with cockpit steering', () => {
    const g = new Choplifter3DGame({ seed: 303 });
    assert.equal(g.cameraMode, 'tactical');

    assert.equal(g.cycleCameraMode(), 'chase');
    assert.equal(g.cameraMode, 'chase');
    // Chase camera sits behind helicopter tail when yaw = 0 (+Z forward -> camera at -Z)
    assert.ok(g.camera.z < g.helicopter.z, 'Chase cam should position behind helicopter tail');

    assert.equal(g.cycleCameraMode(), 'pov');
    assert.equal(g.cameraMode, 'pov');
    // POV camera sits inside nose canopy ahead of helicopter center
    assert.ok(g.camera.z > g.helicopter.z, 'POV cam should sit inside front nose canopy');

    // Steering in POV mode turns yaw left/right and moves forward along nose
    const yaw0 = g.helicopter.yaw;
    const z0 = g.helicopter.z;
    g.step({ arrowup: true });
    assert.ok(g.helicopter.z > z0, 'ArrowUp in POV mode flies forward along nose heading');
    g.step({ arrowleft: true });
    assert.notEqual(g.helicopter.yaw, yaw0, 'ArrowLeft in POV mode turns helicopter yaw');

    assert.equal(g.cycleCameraMode(), 'tactical');
});
