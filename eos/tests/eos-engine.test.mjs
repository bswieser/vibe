import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const EOS_ROOT = path.resolve(import.meta.dirname, '..');

function loadEOSEngine() {
  const store = new Map();
  const sandbox = {
    console,
    Math,
    Date,
    JSON,
    Object,
    Array,
    Set,
    Map,
    Number,
    String,
    Boolean,
    RegExp,
    Error,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k)
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);

  const scripts = [
    'js/data/modules.js',
    'js/data/world.js',
    'js/engine/grid.js',
    'js/engine/sim.js',
    'js/engine/ai.js',
    'js/engine/storage.js'
  ];
  for (const rel of scripts) {
    const code = fs.readFileSync(path.join(EOS_ROOT, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return sandbox.EOS;
}

test('catalog integrity: 39 modules, 16 activities, 10 advanced classes, 30 worlds, 7 missions', () => {
  const EOS = loadEOSEngine();
  assert.equal(EOS.MODULES.length, 39, 'All 39 Appendix A/F modules should be loaded');
  assert.equal(EOS.ACTIVITIES.length, 16, 'All 16 activities should be loaded');
  assert.equal(Object.keys(EOS.ADVANCED_CLASSES).length, 10, 'All 10 advanced station classes should exist');
  assert.equal(EOS.SOLAR_SYSTEM.length, 30, 'All 30 Solar System bodies should exist');
  assert.equal(
    EOS.SOLAR_SYSTEM.filter((b) => b.system === 'Saturn' && b.type === 'moon').length,
    10,
    'Saturn system should include all 10 moons'
  );
  assert.equal(EOS.MISSIONS.length, 7, 'All 7 official EOS missions should be present');
  assert.equal(EOS.formatQuarter(0), 'Spring 1996');
  assert.equal(EOS.formatQuarter(8), 'Spring 1998');
  assert.equal(EOS.formatTechLevel(0), 'A-00');
  assert.equal(EOS.formatTechLevel(150), 'B-50');
});

test('12x11 grid docking validates port snapping, rotation, overlap rejection, shift, and undo', () => {
  const EOS = loadEOSEngine();
  const state = EOS.Sim.createInitialState({
    missionId: 'research',
    players: [{ name: 'Commander', isAI: false }],
    shuttles: false
  });
  const dir = state.directors[0];
  const st = dir.stations[0];
  const startCash = dir.cash;

  // Place Command at (4, 5), occupying (4,5) and (5,5) with ports N/S/W on (4,5) and E on (5,5)
  const r1 = EOS.Sim.dispatchAction(state, {
    type: 'PLACE_MODULE',
    directorId: dir.id,
    stationId: st.id,
    defId: 'command',
    x: 4,
    y: 5,
    rotation: 0
  });
  assert.equal(r1.ok, true, `First module Command should place cleanly (${r1.error || ''})`);
  assert.equal(st.modules.length, 1);
  assert.ok(dir.cash < startCash, 'Placing module should deduct cash');

  // Trying to place Logistics disconnected at (0, 0) must fail port-docking validation
  const badDock = EOS.Sim.dispatchAction(state, {
    type: 'PLACE_MODULE',
    directorId: dir.id,
    stationId: st.id,
    defId: 'logistics',
    x: 0,
    y: 0,
    rotation: 0
  });
  assert.equal(badDock.ok, false, 'Disconnected module must fail docking validation');

  // Dock Logistics directly to Command's East port at (6, 5) (Logistics has W port at local (0,0))
  const r2 = EOS.Sim.dispatchAction(state, {
    type: 'PLACE_MODULE',
    directorId: dir.id,
    stationId: st.id,
    defId: 'logistics',
    x: 6,
    y: 5,
    rotation: 0
  });
  assert.equal(r2.ok, true, `Logistics should snap to Command East port (${r2.error || ''})`);

  // Overlapping existing cell (5, 5) must fail
  const overlap = EOS.Sim.dispatchAction(state, {
    type: 'PLACE_MODULE',
    directorId: dir.id,
    stationId: st.id,
    defId: 'short_connector',
    x: 5,
    y: 5,
    rotation: 0
  });
  assert.equal(overlap.ok, false, 'Overlapping placement must be rejected');

  // Shift entire station right by +1
  const shifted = EOS.Sim.dispatchAction(state, {
    type: 'SHIFT_STATION',
    directorId: dir.id,
    stationId: st.id,
    dx: 1,
    dy: 0
  });
  assert.equal(shifted.ok, true);
  assert.equal(st.modules[0].x, 5);

  // Undo last placement refunds cost and removes Logistics
  const cashBeforeUndo = dir.cash;
  const undo = EOS.Sim.dispatchAction(state, { type: 'UNDO_LAST_PLACEMENT', directorId: dir.id });
  assert.equal(undo.ok, true);
  assert.equal(st.modules.length, 1);
  assert.ok(dir.cash > cashBeforeUndo, 'Undo should refund module purchase cost');
});

test('commerce, research, and EOS Bank deposit/borrow/repay resolve cleanly across quarters', () => {
  const EOS = loadEOSEngine();
  const state = EOS.Sim.createInitialState({
    missionId: 'research',
    players: [{ name: 'Commander', isAI: false }],
    shuttles: false
  });
  const dir = state.directors[0];
  const st = dir.stations[0];

  // Build operational starter station: Command + Logistics + Station Power + Life B + Galley&Gym + Chemical Lab
  assert.equal(EOS.Sim.dispatchAction(state, { type: 'PLACE_MODULE', stationId: st.id, defId: 'command', x: 4, y: 5, rotation: 0 }).ok, true);
  assert.equal(EOS.Sim.dispatchAction(state, { type: 'PLACE_MODULE', stationId: st.id, defId: 'logistics', x: 6, y: 5, rotation: 0 }).ok, true);
  assert.equal(EOS.Sim.dispatchAction(state, { type: 'PLACE_MODULE', stationId: st.id, defId: 'station_power', x: 4, y: 3, rotation: 270 }).ok, true);
  assert.equal(EOS.Sim.dispatchAction(state, { type: 'PLACE_MODULE', stationId: st.id, defId: 'life_b', x: 2, y: 5, rotation: 0 }).ok, true);
  assert.equal(EOS.Sim.dispatchAction(state, { type: 'PLACE_MODULE', stationId: st.id, defId: 'galley_gym', x: 4, y: 6, rotation: 90 }).ok, true);
  const labRes = EOS.Sim.dispatchAction(state, { type: 'PLACE_MODULE', stationId: st.id, defId: 'chemical_lab', x: 0, y: 5, rotation: 180 });
  assert.equal(labRes.ok, true, `Chemical Lab should dock to Life B West port (${labRes.error || ''})`);

  // EOS Bank: deposit & borrow
  const dep = EOS.Sim.dispatchAction(state, { type: 'BANK_DEPOSIT', amount: 40 });
  assert.equal(dep.ok, true);
  assert.equal(dir.savings, 40);
  const brw = EOS.Sim.dispatchAction(state, { type: 'BANK_BORROW', amount: 50 });
  assert.equal(brw.ok, true);
  assert.equal(dir.loan, 50);

  // Advance 1 quarter in Commerce -> generates revenue & interest
  EOS.Sim.dispatchAction(state, { type: 'ADVANCE_QUARTER' });
  assert.equal(state.quarter, 1);
  assert.ok(dir.lastQuarterSummary.revenue > 0, 'Operational Commerce lab should earn quarterly revenue');
  assert.ok(dir.lastQuarterSummary.interestEarned > 0, 'Savings should earn quarterly bank interest');

  // Flip Chemical Lab to Research and advance quarter -> earns Tech Points
  const flip = EOS.Sim.dispatchAction(state, {
    type: 'SET_MODULE_STATUS',
    stationId: st.id,
    moduleUid: labRes.moduleUid,
    status: 'Research'
  });
  assert.equal(flip.ok, true);
  EOS.Sim.dispatchAction(state, { type: 'ADVANCE_QUARTER' });
  assert.ok(EOS.Sim.getTotalTechPoints(dir) > 0, 'Researching Chemical Lab should accumulate Tech Points');
});

test('shuttles mode requires booking manifest and delivers cargo next quarter', () => {
  const EOS = loadEOSEngine();
  const state = EOS.Sim.createInitialState({
    missionId: 'shuttle',
    players: [{ name: 'Commander', isAI: false }],
    shuttles: true
  });
  const dir = state.directors[0];
  const st = dir.stations[0];

  // Direct placement without shuttle delivery must be blocked
  const blocked = EOS.Sim.dispatchAction(state, {
    type: 'PLACE_MODULE',
    stationId: st.id,
    defId: 'command',
    x: 4,
    y: 5,
    rotation: 0
  });
  assert.equal(blocked.ok, false, 'Shuttles ON must block unbooked placement');

  // Book Command on next quarter's shuttle flight
  const flight = state.shuttleSchedule.find((f) => f.launchQuarter === state.quarter + 1);
  assert.ok(flight, 'Next-quarter shuttle flight should exist');
  const booked = EOS.Sim.dispatchAction(state, {
    type: 'LOAD_SHUTTLE',
    flightId: flight.flightId,
    defId: 'command'
  });
  assert.equal(booked.ok, true, `Booking Command on shuttle manifest should succeed (${booked.error || ''})`);

  // Advance quarter -> cargo arrives in LEO and can now be placed!
  EOS.Sim.dispatchAction(state, { type: 'ADVANCE_QUARTER' });
  assert.equal(dir.deliveredShuttleCargo.command, 1, 'Booked Command module should arrive in orbit');
  const placed = EOS.Sim.dispatchAction(state, {
    type: 'PLACE_MODULE',
    stationId: st.id,
    defId: 'command',
    x: 4,
    y: 5,
    rotation: 0
  });
  assert.equal(placed.ok, true, 'Delivered shuttle module should place onto station');
});

test('AI vs AI deterministic Research mission completes all 8 quarters and round-trips storage slots', () => {
  const EOS = loadEOSEngine();
  const state = EOS.Sim.createInitialState({
    missionId: 'research',
    players: [
      { name: 'ARIA-7', isAI: true },
      { name: 'VECTRA', isAI: true }
    ],
    shuttles: false
  });

  // Save/load slot + JSON import round-trip check
  assert.equal(EOS.Storage.saveSlot('slot1', state, 'Test Disk').ok, true);
  const loaded = EOS.Storage.loadSlot('slot1');
  assert.equal(loaded.state.missionId, 'research');
  const imported = EOS.Storage.importJsonText(JSON.stringify({ format: 'SS_MISSION_DISK_V1', state }));
  assert.equal(imported.directors.length, 2);

  for (let q = 0; q < 8 && !state.winnerId; q++) {
    EOS.Sim.advanceQuarter(state);
  }
  assert.equal(state.quarter, 8, 'Research mission should reach Spring 1998 (quarter 8)');
  assert.ok(state.winnerId, 'A winner should be declared at the end of the 2-year Research mission');
  assert.ok(
    state.directors.some((d) => d.stations.some((s) => s.modules.length >= 4)),
    'AI Directors should build multi-module orbital stations'
  );
  assert.ok(
    state.directors.some((d) => EOS.Sim.getTotalTechPoints(d) > 0),
    'AI Directors should accumulate Technology Points'
  );
});
