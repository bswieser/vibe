import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_SIZE,
  ARENA_PRESETS,
  CYCLE_ROSTER,
  BASE_SPEED,
  BOOST_SPEED,
  LightCyclesEngine,
  CameraRig,
  buildCameraBasis,
  worldToCamera,
  clipPolyNearPlane,
  projectCamPoint,
} from '../lightcycles-engine.js';

describe('LightCycles3D — Simulation, Physics & AI', () => {
  it('provides 4 arena presets and spawns player + 1..5 AI rivals cleanly', () => {
    assert.equal(ARENA_PRESETS.length, 4);
    assert.equal(CYCLE_ROSTER.length, 6);
    for (const preset of ARENA_PRESETS) {
      const eng = new LightCyclesEngine({ preset: preset.id, aiCount: 4, seed: 1982 });
      assert.equal(eng.cycles.length, 5);
      assert.equal(eng.cycles[0].isHuman, true);
      assert.equal(eng.cycles.every((c) => c.alive), true);
    }
  });

  it('holds cycles stationary during the 3-2-1 launch countdown and launches cleanly at zero', () => {
    const eng = new LightCyclesEngine({ preset: 'open-grid', aiCount: 2, seed: 1982 });
    const p = eng.getPlayerCycle();
    const startZ = p.z;
    assert.ok(eng.countdown >= 2.9, 'Human round must begin with 3-second orientation countdown');
    // Advance 1.5s: cycles must remain stationary on grid
    for (let i = 0; i < 90; i++) eng.step(1 / 60);
    assert.equal(p.z, startZ, 'Cycles must stay stationary during countdown');
    assert.ok(eng.countdown > 1.0 && eng.countdown < 2.0);
    // Skip or finish countdown -> cycles launch immediately!
    eng.skipCountdown();
    assert.equal(eng.countdown, 0);
    for (let i = 0; i < 15; i++) eng.step(1 / 60);
    assert.ok(p.z < startZ - 4, 'Cycles must launch once countdown ends');
  });

  it('executes 90-degree snap turns, extrudes jet-wall segments, and supports boost speed', () => {
    const eng = new LightCyclesEngine({ preset: 'open-grid', aiCount: 1, seed: 101, countdown: 0 });
    const p = eng.getPlayerCycle();
    assert.equal(p.dir, 0); // North

    // Drive forward 0.3s -> extrudes first vertical segment
    for (let i = 0; i < 18; i++) eng.step(1 / 60);
    assert.ok(p.z < 174 - 5, 'Player should advance North');
    assert.equal(p.segments.length, 1);

    // Queue right turn -> East (+X), starts 2nd segment
    eng.queueTurn(0, 1);
    eng.setBoost(0, true);
    for (let i = 0; i < 18; i++) eng.step(1 / 60);
    assert.equal(p.dir, 1, 'Right turn from North must face East');
    assert.equal(p.segments.length, 2, 'Turning must anchor a new jet-wall segment');
    assert.equal(p.boosting, true);
    assert.equal(p.speed, BOOST_SPEED);
    assert.ok(p.boostEnergy < 100);

    eng.setBoost(0, false);
    eng.step(1 / 60);
    assert.equal(p.speed, BASE_SPEED);
  });

  it('triggers perimeter derez, spawns 3D shards, dissolves jet-wall, and ends 1P round immediately', () => {
    const eng = new LightCyclesEngine({ preset: 'open-grid', aiCount: 3, seed: 77, countdown: 0 });
    // Turn South (two right turns) straight into southern perimeter wall
    eng.queueTurn(0, 1);
    for (let i = 0; i < 6; i++) eng.step(1 / 60);
    eng.queueTurn(0, 1);
    for (let i = 0; i < 140 && !eng.roundOver; i++) eng.step(1 / 60);

    const p = eng.getPlayerCycle();
    assert.equal(p.alive, false);
    assert.equal(eng.roundOver, true);
    assert.equal(eng.roundEndReason, 'player_derezzed');
    assert.ok(eng.particles.length > 0, 'Derez must spawn 3D shrapnel particles');

    // Advance 1s so dead jet-wall dissolves smoothly downward
    for (let i = 0; i < 60; i++) eng.step(1 / 60);
    assert.ok(p.wallScale < 0.4, `Dissolving jet-wall scale should shrink (got ${p.wallScale})`);
  });

  it('computes accurate Left / Ahead / Right raycast proximity sensors', () => {
    const eng = new LightCyclesEngine({ preset: 'open-grid', aiCount: 1, seed: 42, countdown: 0 });
    const p = eng.getPlayerCycle();
    p.x = 18;
    p.z = 30;
    p.dir = 0; // North: ahead=30 (z=0), left=18 (x=0), right=60 (capped at 60)
    const sens = eng.getProximitySensors(p);
    assert.ok(Math.abs(sens.ahead - 30) < 0.5, `Expected ahead ~30, got ${sens.ahead}`);
    assert.ok(Math.abs(sens.left - 18) < 0.5, `Expected left ~18, got ${sens.left}`);
    assert.ok(sens.right >= 59, `Expected right ~60, got ${sens.right}`);
  });

  it('completes an AI Spectator showdown cleanly without stalling', () => {
    const eng = new LightCyclesEngine({ preset: 'four-pillars', aiCount: 3, spectator: true, seed: 1982, countdown: 0 });
    let steps = 0;
    while (!eng.roundOver && steps < 5400) {
      eng.step(1 / 60);
      steps++;
    }
    assert.equal(eng.roundOver, true, 'AI Spectator match should finish cleanly');
    assert.ok(eng.cycles.filter((c) => c.alive).length <= 1);
  });
});

describe('LightCycles3D — 3D Projection, Near-Plane Clipping & 3-Mode CameraRig', () => {
  it('clips polygons crossing behind the camera near-plane without NaN or inversion', () => {
    const basis = buildCameraBasis({ x: 50, y: 1.5, z: 50 }, { x: 50, y: 1.5, z: 30 }, 0);
    // Wall quad stretching from behind the camera (z=60) to far ahead (z=20)
    const worldQuad = [
      { x: 48, y: 0, z: 60 },
      { x: 48, y: 0, z: 20 },
      { x: 48, y: 2.6, z: 20 },
      { x: 48, y: 2.6, z: 60 },
    ];
    const camPts = worldQuad.map((p) => worldToCamera(p, basis));
    const clipped = clipPolyNearPlane(camPts, 0.35);
    assert.ok(clipped.length >= 3, 'Partially behind-camera quad must clip cleanly into >=3 vertices');
    for (const cp of clipped) {
      assert.ok(cp.z >= 0.349, `Clipped vertex z=${cp.z} must be >= zNear`);
      const sp = projectCamPoint(cp, 1280, 800, 72);
      assert.ok(Number.isFinite(sp.sx) && Number.isFinite(sp.sy), 'Projected screen coords must be finite');
    }
  });

  it('updates CameraRig smoothly across POV, Chase, and Panning Drone modes', () => {
    const eng = new LightCyclesEngine({ preset: 'open-grid', aiCount: 3, seed: 9 });
    const rig = new CameraRig();
    const p = eng.getPlayerCycle();
    rig.snapToCycle(p);

    const pov = rig.update(1 / 60, eng, p);
    assert.equal(pov.mode, 'pov');
    assert.ok(pov.basis.eye.y < 2.2, 'POV eye must sit inside cycle cockpit');

    rig.setMode('chase');
    for (let i = 0; i < 40; i++) rig.update(1 / 60, eng, p);
    const chase = rig.update(1 / 60, eng, p);
    assert.equal(chase.mode, 'chase');
    assert.ok(chase.basis.eye.y > 3.5 && chase.basis.eye.y < 8, 'Chase cam should float behind/above cycle');

    rig.setMode('drone');
    for (let i = 0; i < 60; i++) rig.update(1 / 60, eng, p);
    const drone = rig.update(1 / 60, eng, p);
    assert.equal(drone.mode, 'drone');
    assert.ok(drone.basis.eye.y > 24, `Drone cam should orbit high over 200x200 arena (got y=${drone.basis.eye.y.toFixed(1)})`);
    assert.equal(ARENA_SIZE, 200);
  });
});
