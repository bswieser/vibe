// E.O.S.: Earth Orbit Stations — Pure Deterministic Simulation Engine & Multiplayer-Ready Action Bus
window.EOS = window.EOS || {};

window.EOS.Sim = (function () {
  const G = () => window.EOS.Grid;
  const MODS = () => window.EOS.MODULES;
  const MOD_BY_ID = () => window.EOS.MODULE_BY_ID;
  const ACTS = () => window.EOS.ACTIVITIES;
  const ACT_BY_ID = () => window.EOS.ACTIVITY_BY_ID;
  const ADV = () => window.EOS.ADVANCED_CLASSES;
  const BODIES = () => window.EOS.BODY_BY_ID;

  // Deterministic PRNG (Mulberry32) so multiplayer / replays stay 100% in sync!
  function nextRand(state) {
    state.rngState = (state.rngState + 0x6D2B79F5) | 0;
    let t = Math.imul(state.rngState ^ (state.rngState >>> 15), 1 | state.rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function round1(n) { return Math.round(n * 10) / 10; }

  function createDirector(index, name, isAI, startingCash) {
    const techPoints = {};
    const techLevel = {};
    const advertising = {};
    const sponsored = {};
    for (const a of ACTS()) {
      techPoints[a.id] = 0;
      techLevel[a.id] = 0;
      advertising[a.id] = 0;
      sponsored[a.id] = false;
    }
    const prices = {};
    const researchGoal = {};
    const commerceStats = {};
    const researchStats = {};
    for (const m of MODS()) {
      if (m.baseCharge > 0) {
        prices[m.id] = m.baseCharge;
        commerceStats[m.id] = {
          lastCount: 0, lastPrice: m.baseCharge, pctUse: 0,
          expected: 0, received: 0, totalOp: 0, profit: 0
        };
      }
      if (m.category === 'CommerceResearch') {
        researchGoal[m.id] = 'Enhancement';
        researchStats[m.id] = {
          lastCount: 0, lastOp: 0, lastEnh: 0, lastBrk: 0, totalEnh: 0, totalBrk: 0
        };
      }
    }

    const stationId = `st_${index}_1`;
    return {
      id: `p${index + 1}`,
      slot: index,
      name: name || `Director ${index + 1}`,
      isAI: !!isAI,
      bankrupt: false,
      cash: startingCash,
      savings: 0,
      loan: 0,
      trailingRevenue: 60,
      lastQuarterSummary: {
        revenue: 0, opCost: 0, interestEarned: 0, interestPaid: 0,
        sponsorSavings: 0, netIncome: 0, emergencyLoan: 0
      },
      techPoints,
      techLevel,
      advertising,
      sponsored,
      prices,
      researchGoal,
      commerceStats,
      researchStats,
      stations: [
        createEmptyStation(stationId, `E ${100 + index * 10}`, `p${index + 1}`, 'earth', 0)
      ],
      newStationsThisQuarter: 0,
      deliveredShuttleCargo: {},
      missionPoints: 0,
      discoveries: [], // { bodyId, source, tier, points, quarter, headline }
      undoStack: []    // same-quarter undo stack (unless Classic Irreversible Mode is ON)
    };
  }

  function createEmptyStation(id, name, ownerId, orbitBodyId, quarter) {
    return {
      id, name, ownerId, orbitBodyId,
      createdQuarter: quarter,
      kind: 'FreeForm', // 'FreeForm' | 'Modular' | 'Advanced' | 'Cargoliner'
      advancedClass: null,
      modules: [],
      cargoDelivered: {},
      processedOreDelivered: 0,
      fuel: 20,
      transit: null, // { destBodyId, launchQuarter, arrivalQuarter }
      refuelWaitQuarter: null
    };
  }

  function spawnShuttleFlightsForQuarter(state, q) {
    const names = window.EOS.SHUTTLE_NAMES;
    // 2 standard shuttles (14 tons each) + 1 SD/HLV (24 tons) per quarter
    for (let i = 0; i < 3; i++) {
      const isHeavy = i === 2;
      const name = isHeavy ? 'SD/HLV' : names[(q * 2 + i) % (names.length - 1)];
      const flightNum = 100 + q * 3 + i;
      state.shuttleSchedule.push({
        flightId: `sh_${q}_${i}`,
        shuttleName: `${name} ${flightNum}`,
        launchQuarter: q,
        ownerName: isHeavy ? 'Federation' : 'NASA/SS',
        capacityTons: isHeavy ? 24 : 14,
        usedTons: 0,
        manifest: [] // { directorId, moduleDefId }
      });
    }
  }

  function createInitialState(config) {
    const mission = window.EOS.MISSION_BY_ID[config.missionId] || window.EOS.MISSIONS[0];
    const seed = config.seed || Math.floor(Math.random() * 1e9);

    const market = {};
    for (const a of ACTS()) {
      market[a.id] = { demandIndex: 200.0, prevDelta: 0 };
    }

    const state = {
      version: 1,
      seed,
      rngState: seed,
      missionId: mission.id,
      quarter: 0, // 0 = Spring 1996
      options: {
        shuttles: config.shuttles !== undefined ? !!config.shuttles : !!mission.shuttlesDefault,
        sponsors: config.sponsors !== undefined ? !!config.sponsors : true,
        ads: config.ads !== undefined ? !!config.ads : true,
        sound: config.sound !== undefined ? !!config.sound : true,
        classicNoUndo: !!config.classicNoUndo
      },
      costMultiplier: 1.0,
      moduleCostDrift: {},
      market,
      shuttleSchedule: [],
      probes: [],
      directors: [],
      activeDirectorId: 'p1',
      newsFeed: [],
      winnerId: null,
      winQuarter: null,
      winReason: null,
      continueSandbox: false,
      actionLog: [] // serializable history for multiplayer sync / debugging
    };

    for (const m of MODS()) {
      state.moduleCostDrift[m.id] = 1.0;
    }

    // Create 1..4 directors from config.players
    const playerConfigs = (config.players && config.players.length > 0)
      ? config.players
      : [
          { name: 'Commander', isAI: false },
          { name: 'ARIA-7 (AI)', isAI: true }
        ];

    playerConfigs.slice(0, 4).forEach((pc, idx) => {
      state.directors.push(createDirector(idx, pc.name, pc.isAI, mission.startingCash));
    });
    state.activeDirectorId = state.directors[0].id;

    // Seed initial market variation slightly so Q0 has interesting trends
    for (const a of ACTS()) {
      const nudge = round1((nextRand(state) - 0.45) * 44);
      state.market[a.id].demandIndex = round1(Math.max(140, Math.min(260, 200 + nudge)));
      state.market[a.id].prevDelta = nudge;
    }

    // Pre-populate shuttle schedule for Q1..Q5
    for (let q = 1; q <= 5; q++) {
      spawnShuttleFlightsForQuarter(state, q);
    }

    state.newsFeed.push({
      quarter: 0,
      source: 'Federation HQ',
      topic: 'Briefing',
      headline: `Welcome to ${mission.name}! All Directors start Spring 1996 with ${mission.startingCash.toFixed(1)} credits.`
    });
    state.newsFeed.push({
      quarter: 0,
      source: 'SS Market Wire',
      topic: 'Commerce',
      headline: 'Check Tools → Commerce → Activities to spot booming sectors before building your first orbital modules.'
    });

    return state;
  }

  // ======================== HELPERS ========================
  function getDirector(state, directorId) {
    return state.directors.find(d => d.id === directorId) || null;
  }

  function getBuyCost(state, modId) {
    const def = MOD_BY_ID()[modId];
    if (!def) return 0;
    return round1(def.baseCostBuy * state.costMultiplier * (state.moduleCostDrift[modId] || 1.0));
  }

  function getOpCost(state, modId) {
    const def = MOD_BY_ID()[modId];
    if (!def) return 0;
    return round1(def.baseCostOp * state.costMultiplier * (state.moduleCostDrift[modId] || 1.0));
  }

  function hasTech(director, modDef) {
    if (!modDef.techPrereq) return true;
    const { activity, level } = modDef.techPrereq;
    return (director.techLevel[activity] || 0) >= level;
  }

  function getCreditLimit(director) {
    return round1(Math.max(120, Math.min(2000, director.trailingRevenue * 3.0 + 100)));
  }

  function hasDryDock(director) {
    return director.stations.some(s =>
      s.kind === 'Advanced' && s.advancedClass === 'dry_dock' && G().isAdvancedComplete(s)
    );
  }

  function countTransBases(director) {
    let n = 0;
    for (const s of director.stations) {
      if (s.kind === 'Modular' || s.kind === 'FreeForm') {
        const cls = G().evaluateStationClasses(s);
        if (cls.specs.includes('Trans Base')) n++;
      }
    }
    return n;
  }

  function getTotalTechPoints(director) {
    return Math.round(Object.values(director.techPoints).reduce((a, b) => a + b, 0));
  }

  function getComBaseCoverage(director) {
    let earthComBases = 0;
    let jupiterComBases = 0;
    for (const s of director.stations) {
      if (s.transit) continue;
      const cls = G().evaluateStationClasses(s);
      if (cls.specs.includes('Com Base')) {
        const body = BODIES()[s.orbitBodyId];
        if (s.orbitBodyId === 'earth') earthComBases++;
        if (body && body.system === 'Jupiter') jupiterComBases++;
      }
    }
    return {
      earthComBases,
      jupiterComBases,
      maxProbesInner: earthComBases * 7,
      maxStationsInner: earthComBases * 3,
      canReachOuter: jupiterComBases > 0
    };
  }

  function computeTransitQuarters(fromBodyId, toBodyId, isJupiterExplorer) {
    const a = BODIES()[fromBodyId] || BODIES().earth;
    const b = BODIES()[toBodyId] || BODIES().earth;
    if (a.id === b.id) return 0;
    if (a.system === b.system) return 1;
    const rawDist = Math.abs(a.dist - b.dist);
    const baseQ = Math.max(1, Math.ceil(rawDist * 0.75));
    return isJupiterExplorer ? Math.max(1, Math.ceil(baseQ / 2)) : baseQ;
  }

  function computeFuelCost(fromBodyId, toBodyId) {
    const a = BODIES()[fromBodyId] || BODIES().earth;
    const b = BODIES()[toBodyId] || BODIES().earth;
    if (a.id === b.id) return 0;
    if (a.system === b.system) return a.type === 'moon' ? 2 : 4;
    return a.fuelEscape || 10;
  }

  // ======================== ACTION DISPATCHER (MULTIPLAYER READY) ========================
  function dispatchAction(state, action) {
    if (!action || !action.type) return { ok: false, error: 'Missing action type.' };
    const res = _executeAction(state, action);
    if (res.ok && action.type !== 'SELECT_DIRECTOR') {
      state.actionLog.push({ q: state.quarter, ...action });
      if (state.actionLog.length > 500) state.actionLog.shift();
    }
    return res;
  }

  function _executeAction(state, action) {
    const dir = action.directorId ? getDirector(state, action.directorId) : getDirector(state, state.activeDirectorId);

    switch (action.type) {
      case 'SELECT_DIRECTOR': {
        const d = getDirector(state, action.directorId);
        if (!d) return { ok: false, error: 'Director not found.' };
        state.activeDirectorId = d.id;
        return { ok: true };
      }

      case 'ADD_DIRECTOR': {
        if (state.directors.length >= 4) return { ok: false, error: 'Maximum 4 Directors allowed.' };
        const mission = window.EOS.MISSION_BY_ID[state.missionId];
        const idx = state.directors.length;
        const nd = createDirector(idx, action.name || `Director ${idx + 1}`, !!action.isAI, mission.startingCash);
        state.directors.push(nd);
        return { ok: true, directorId: nd.id };
      }

      case 'UPDATE_DIRECTOR': {
        if (!dir) return { ok: false, error: 'Director not found.' };
        if (typeof action.name === 'string' && action.name.trim()) dir.name = action.name.trim().slice(0, 18);
        if (typeof action.isAI === 'boolean') dir.isAI = action.isAI;
        return { ok: true };
      }

      case 'TOGGLE_OPTION': {
        const key = action.option;
        if (!['shuttles', 'sponsors', 'ads', 'sound', 'classicNoUndo'].includes(key)) {
          return { ok: false, error: 'Unknown option.' };
        }
        state.options[key] = !state.options[key];
        return { ok: true, value: state.options[key] };
      }

      case 'CREATE_STATION': {
        if (!dir || dir.bankrupt) return { ok: false, error: 'Invalid or bankrupt Director.' };
        if (dir.stations.length >= 32) return { ok: false, error: 'Maximum 32 stations reached.' };
        if (dir.loan > 0.05) return { ok: false, error: 'Repay all SS Bank loans before licensing a new station.' };
        if (dir.cash < 250) return { ok: false, error: 'Federation requires at least 250.0 cr Cash On Hand to license a new station.' };
        const maxPerQtr = 1 + countTransBases(dir);
        if (dir.newStationsThisQuarter >= maxPerQtr) {
          return { ok: false, error: `Limit of ${maxPerQtr} new station(s) per quarter reached (build Trans Bases for more).` };
        }
        const num = 100 + dir.slot * 10 + dir.stations.length;
        const st = createEmptyStation(`st_${dir.id}_${Date.now()}_${dir.stations.length}`, `E ${num}`, dir.id, 'earth', state.quarter);
        dir.stations.push(st);
        dir.newStationsThisQuarter++;
        return { ok: true, stationId: st.id };
      }

      case 'PLACE_MODULE': {
        if (!dir || dir.bankrupt) return { ok: false, error: 'Invalid or bankrupt Director.' };
        const st = dir.stations.find(s => s.id === action.stationId);
        if (!st) return { ok: false, error: 'Station not found.' };
        const def = MOD_BY_ID()[action.defId];
        if (!def) return { ok: false, error: 'Unknown module.' };
        if (!hasTech(dir, def)) {
          return { ok: false, error: `Requires ${def.techPrereq.activity} ${window.EOS.formatTechLevel(def.techPrereq.level)}.` };
        }
        if (st.orbitBodyId !== 'earth') {
          return { ok: false, error: 'New modules can only be docked to stations in Low Earth Orbit.' };
        }

        const check = G().validatePlacement(st, def.id, action.x, action.y, action.rotation || 0);
        if (!check.ok) return { ok: false, error: check.reason };

        let usedShuttleStock = false;
        let costPaid = 0;

        if (state.options.shuttles) {
          const avail = dir.deliveredShuttleCargo[def.id] || 0;
          if (avail <= 0) {
            return { ok: false, error: 'Shuttles ON: Schedule & deliver this module via Shuttles menu first!' };
          }
          dir.deliveredShuttleCargo[def.id] = avail - 1;
          usedShuttleStock = true;
        } else {
          costPaid = getBuyCost(state, def.id);
          if (dir.cash < costPaid - 0.001) {
            return { ok: false, error: `Insufficient cash (need ${costPaid.toFixed(1)} cr, have ${dir.cash.toFixed(1)} cr).` };
          }
          dir.cash = round1(dir.cash - costPaid);
        }

        const defaultStatus = def.category === 'Support' || def.category === 'Propulsion' || def.category === 'Cargo'
          ? 'Active'
          : (action.initialStatus || 'Commerce');

        const pm = {
          uid: `m_${state.quarter}_${st.modules.length}_${Math.floor(nextRand(state) * 1e6)}`,
          defId: def.id,
          x: action.x,
          y: action.y,
          rotation: action.rotation || 0,
          status: defaultStatus
        };
        st.modules.push(pm);
        if (st.kind === 'FreeForm') st.kind = 'Modular';

        if (!state.options.classicNoUndo) {
          dir.undoStack.push({
            quarter: state.quarter,
            stationId: st.id,
            moduleUid: pm.uid,
            defId: def.id,
            costPaid,
            usedShuttleStock
          });
        }
        return { ok: true, moduleUid: pm.uid };
      }

      case 'UNDO_LAST_PLACEMENT': {
        if (!dir) return { ok: false, error: 'Director not found.' };
        if (state.options.classicNoUndo) return { ok: false, error: 'Classic Mode: Placed modules cannot be removed.' };
        const last = dir.undoStack.pop();
        if (!last || last.quarter !== state.quarter) {
          return { ok: false, error: 'Nothing placed this quarter to undo.' };
        }
        const st = dir.stations.find(s => s.id === last.stationId);
        if (!st) return { ok: false, error: 'Station not found.' };
        const idx = st.modules.findIndex(m => m.uid === last.moduleUid);
        if (idx < 0) return { ok: false, error: 'Module already removed.' };
        st.modules.splice(idx, 1);
        if (st.modules.length === 0 && st.kind === 'Modular') st.kind = 'FreeForm';
        if (last.usedShuttleStock) {
          dir.deliveredShuttleCargo[last.defId] = (dir.deliveredShuttleCargo[last.defId] || 0) + 1;
        } else {
          dir.cash = round1(dir.cash + last.costPaid);
        }
        return { ok: true };
      }

      case 'SHIFT_STATION': {
        if (!dir) return { ok: false, error: 'Director not found.' };
        const st = dir.stations.find(s => s.id === action.stationId);
        if (!st) return { ok: false, error: 'Station not found.' };
        const ok = G().shiftStation(st, action.dx || 0, action.dy || 0);
        return ok ? { ok: true } : { ok: false, error: 'Cannot shift station outside the 12x11 grid.' };
      }

      case 'SET_MODULE_STATUS': {
        if (!dir) return { ok: false, error: 'Director not found.' };
        const st = dir.stations.find(s => s.id === action.stationId);
        if (!st) return { ok: false, error: 'Station not found.' };
        const pm = st.modules.find(m => m.uid === action.moduleUid);
        if (!pm) return { ok: false, error: 'Module not found.' };
        const def = MOD_BY_ID()[pm.defId];
        const allowed = def.category === 'CommerceResearch'
          ? ['Commerce', 'Research', 'Inactive']
          : ['Active', 'Inactive'];
        if (!allowed.includes(action.status)) return { ok: false, error: 'Invalid status for module type.' };
        pm.status = action.status;
        return { ok: true };
      }

      case 'BULK_SET_STATUS': {
        if (!dir) return { ok: false, error: 'Director not found.' };
        const def = MOD_BY_ID()[action.defId];
        if (!def) return { ok: false, error: 'Unknown module type.' };
        const allowed = def.category === 'CommerceResearch'
          ? ['Commerce', 'Research', 'Inactive']
          : ['Active', 'Inactive'];
        if (!allowed.includes(action.status)) return { ok: false, error: 'Invalid status.' };
        let count = 0;
        for (const st of dir.stations) {
          if (action.stationId && st.id !== action.stationId) continue;
          for (const pm of st.modules) {
            if (pm.defId === action.defId) {
              pm.status = action.status;
              count++;
            }
          }
        }
        return { ok: true, count };
      }

      case 'CONVERT_STATION_CLASS': {
        if (!dir) return { ok: false, error: 'Director not found.' };
        const st = dir.stations.find(s => s.id === action.stationId);
        if (!st) return { ok: false, error: 'Station not found.' };

        if (action.targetKind === 'Advanced') {
          const adv = ADV()[action.advancedClass];
          if (!adv) return { ok: false, error: 'Unknown Advanced Station class.' };
          const hasDelivered = Object.values(st.cargoDelivered).some(v => v > 0);
          if (st.modules.length > 0 || hasDelivered) {
            return { ok: false, error: 'Only an empty Free Form station (before deliveries) can change Advanced class.' };
          }
          if (adv.requiresDryDock && !hasDryDock(dir)) {
            return { ok: false, error: `Requires a functioning Dry Dock in LEO to build a ${adv.name}.` };
          }
          st.kind = 'Advanced';
          st.advancedClass = adv.id;
          st.orbitBodyId = action.orbitBodyId || adv.defaultBody;
          st.name = `${adv.name.slice(0, 6)} ${st.name.split(' ').pop()}`;
          return { ok: true };
        }

        if (action.targetKind === 'Cargoliner') {
          if (st.kind !== 'Modular') return { ok: false, error: 'Build a Modular station with a Propulsion Unit first.' };
          if (!hasDryDock(dir)) return { ok: false, error: 'A completed Dry Dock in LEO is required to launch a Cargoliner.' };
          const res = G().evaluateResources(st);
          if (!res.operational) return { ok: false, error: 'Station must be operational (Command, Logistics, balanced Life/GGym/Power).' };
          if (!res.hasPropulsion) return { ok: false, error: 'Attach an active Propulsion Unit before converting to a Cargoliner.' };
          st.kind = 'Cargoliner';
          if (st.orbitBodyId === 'earth') st.fuel = 20;
          return { ok: true };
        }

        if (action.targetKind === 'Modular') {
          if (st.kind !== 'Cargoliner') return { ok: false, error: 'Only a Cargoliner in Earth orbit can revert to Class 2.' };
          if (st.transit) return { ok: false, error: 'Cannot convert while in transit.' };
          if (st.orbitBodyId !== 'earth') return { ok: false, error: 'Return to Earth orbit first to reload cargo.' };
          st.kind = 'Modular';
          return { ok: true };
        }

        return { ok: false, error: 'Unsupported conversion.' };
      }

      case 'SET_STATION_DEST': {
        if (!dir) return { ok: false, error: 'Director not found.' };
        const st = dir.stations.find(s => s.id === action.stationId);
        if (!st) return { ok: false, error: 'Station not found.' };
        const dest = BODIES()[action.destBodyId];
        if (!dest) return { ok: false, error: 'Unknown celestial destination.' };

        // Case A: Reassigning unstarted Advanced Station target planet before any delivery
        if (st.kind === 'Advanced' && st.advancedClass !== 'jupiter_explorer') {
          const hasDelivered = Object.values(st.cargoDelivered).some(v => v > 0);
          if (hasDelivered) return { ok: false, error: 'Destination is locked once cargo has been delivered.' };
          st.orbitBodyId = dest.id;
          return { ok: true };
        }

        // Case B: Launching a completed Jupiter Explorer!
        if (st.kind === 'Advanced' && st.advancedClass === 'jupiter_explorer') {
          if (!G().isAdvancedComplete(st)) return { ok: false, error: 'Complete all 15 Jupiter Explorer cargo modules first.' };
          if (st.transit) return { ok: false, error: 'Jupiter Explorer is already in transit.' };
          if (st.orbitBodyId === dest.id) return { ok: false, error: 'Already at that destination.' };
          const qtrs = computeTransitQuarters(st.orbitBodyId, dest.id, true);
          st.transit = { destBodyId: dest.id, launchQuarter: state.quarter, arrivalQuarter: state.quarter + qtrs };
          return { ok: true, arrivalQuarter: st.transit.arrivalQuarter };
        }

        // Case C: Launching a Cargoliner!
        if (st.kind === 'Cargoliner') {
          if (st.transit) return { ok: false, error: 'Cargoliner is already in transit and cannot be recalled.' };
          if (st.orbitBodyId === dest.id) return { ok: false, error: 'Already at that destination.' };
          const fuelCost = computeFuelCost(st.orbitBodyId, dest.id);
          if (st.fuel < fuelCost) {
            return { ok: false, error: `Insufficient fuel (need ${fuelCost}, have ${st.fuel}). Wait 1 qtr at a Fuel Depot or Earth.` };
          }
          const qtrs = computeTransitQuarters(st.orbitBodyId, dest.id, false);
          st.fuel = Math.max(0, st.fuel - fuelCost);
          st.transit = { destBodyId: dest.id, launchQuarter: state.quarter, arrivalQuarter: state.quarter + qtrs };
          return { ok: true, arrivalQuarter: st.transit.arrivalQuarter };
        }

        return { ok: false, error: 'Only Cargoliners, Jupiter Explorers, or unbuilt Advanced shells can change planets.' };
      }

      case 'DELIVER_CARGO': {
        if (!dir || dir.bankrupt) return { ok: false, error: 'Invalid or bankrupt Director.' };
        const target = dir.stations.find(s => s.id === action.stationId);
        if (!target || target.kind !== 'Advanced') return { ok: false, error: 'Select an Advanced Station to receive cargo.' };
        const adv = ADV()[target.advancedClass];
        const modId = action.defId;
        const req = adv.cargo[modId] || 0;
        if (req <= 0) return { ok: false, error: `${adv.name} does not use that cargo module.` };
        const already = target.cargoDelivered[modId] || 0;
        const needed = req - already;
        if (needed <= 0) return { ok: false, error: 'All required units of this cargo type are already delivered!' };

        const qtyRequested = action.all ? needed : Math.min(needed, action.qty || 1);

        // LEO Direct Delivery (buy or use delivered Shuttle stock)
        if (target.orbitBodyId === 'earth' && !action.fromCargolinerId) {
          const def = MOD_BY_ID()[modId];
          if (!hasTech(dir, def)) {
            return { ok: false, error: `Requires ${def.techPrereq.activity} ${window.EOS.formatTechLevel(def.techPrereq.level)}.` };
          }
          let delivered = 0;
          for (let i = 0; i < qtyRequested; i++) {
            if (state.options.shuttles) {
              const avail = dir.deliveredShuttleCargo[modId] || 0;
              if (avail <= 0) break;
              dir.deliveredShuttleCargo[modId] = avail - 1;
              delivered++;
            } else {
              const cost = getBuyCost(state, modId);
              if (dir.cash < cost - 0.001) break;
              dir.cash = round1(dir.cash - cost);
              delivered++;
            }
          }
          if (delivered === 0) {
            return { ok: false, error: state.options.shuttles ? 'No delivered shuttle cargo of this type available.' : 'Insufficient cash.' };
          }
          target.cargoDelivered[modId] = already + delivered;
          checkInstantWin(state);
          return { ok: true, delivered };
        }

        // Deep-Space Delivery from an arrived Cargoliner at the same body!
        const liner = dir.stations.find(s =>
          s.id === action.fromCargolinerId ||
          (s.kind === 'Cargoliner' && !s.transit && s.orbitBodyId === target.orbitBodyId && s.modules.some(m => m.defId === modId))
        );
        if (!liner) {
          return { ok: false, error: `Requires a Cargoliner at ${BODIES()[target.orbitBodyId].name} carrying ${MOD_BY_ID()[modId].name}.` };
        }
        let delivered = 0;
        for (let i = liner.modules.length - 1; i >= 0 && delivered < qtyRequested; i--) {
          if (liner.modules[i].defId === modId) {
            liner.modules.splice(i, 1);
            delivered++;
          }
        }
        target.cargoDelivered[modId] = already + delivered;
        checkInstantWin(state);
        return { ok: true, delivered };
      }

      case 'SET_PRICE': {
        if (!dir) return { ok: false, error: 'Director not found.' };
        const def = MOD_BY_ID()[action.defId];
        if (!def || def.baseCharge <= 0) return { ok: false, error: 'Not a commercial module.' };
        const newPrice = round1(Math.max(1.0, Math.min(999.0, action.price)));
        dir.prices[def.id] = newPrice;
        return { ok: true, price: newPrice };
      }

      case 'BUY_AD': {
        if (!dir || dir.bankrupt) return { ok: false, error: 'Invalid Director.' };
        if (!state.options.ads) return { ok: false, error: 'Advertising is turned OFF in Goodies.' };
        if (!ACT_BY_ID()[action.activityId]) return { ok: false, error: 'Unknown Activity.' };
        const spend = round1(action.amount || 10);
        if (spend <= 0) return { ok: false, error: 'Invalid ad spend.' };
        if (dir.advertising[action.activityId] >= 500) return { ok: false, error: 'Maximum effective advertising (500 cr / +50%) reached!' };
        const actual = Math.min(spend, 500 - dir.advertising[action.activityId]);
        if (dir.cash < actual - 0.001) return { ok: false, error: 'Insufficient cash.' };
        dir.cash = round1(dir.cash - actual);
        dir.advertising[action.activityId] = round1(dir.advertising[action.activityId] + actual);
        return { ok: true, totalAd: dir.advertising[action.activityId] };
      }

      case 'SET_RESEARCH_GOAL': {
        if (!dir) return { ok: false, error: 'Director not found.' };
        if (!['Enhancement', 'Breakthrough'].includes(action.goal)) return { ok: false, error: 'Invalid goal.' };
        dir.researchGoal[action.defId] = action.goal;
        return { ok: true };
      }

      case 'LOAD_SHUTTLE': {
        if (!dir || dir.bankrupt) return { ok: false, error: 'Invalid Director.' };
        if (!state.options.shuttles) return { ok: false, error: 'Shuttles option is OFF.' };
        const flight = state.shuttleSchedule.find(f => f.flightId === action.flightId);
        if (!flight || flight.launchQuarter <= state.quarter) {
          return { ok: false, error: 'Must schedule onto a future shuttle launch.' };
        }
        const def = MOD_BY_ID()[action.defId];
        if (!def) return { ok: false, error: 'Unknown module.' };
        if (!hasTech(dir, def)) return { ok: false, error: 'Tech prerequisite not met.' };
        if (flight.usedTons + def.mass > flight.capacityTons) {
          return { ok: false, error: `Not enough cargo bay space (needs ${def.mass}t, ${flight.capacityTons - flight.usedTons}t free).` };
        }
        const cost = getBuyCost(state, def.id);
        if (dir.cash < cost - 0.001) return { ok: false, error: `Need ${cost.toFixed(1)} cr to buy & manifest this module.` };
        dir.cash = round1(dir.cash - cost);
        flight.usedTons += def.mass;
        flight.manifest.push({ directorId: dir.id, moduleDefId: def.id });
        return { ok: true };
      }

      case 'LAUNCH_PROBE': {
        if (!dir || dir.bankrupt) return { ok: false, error: 'Invalid Director.' };
        const dest = BODIES()[action.destBodyId];
        if (!dest || dest.id === 'earth') return { ok: false, error: 'Select a non-Earth solar system destination.' };
        const cost = round1(15.0 * state.costMultiplier);
        if (dir.cash < cost - 0.001) return { ok: false, error: `Unmanned Probe costs ${cost.toFixed(1)} cr.` };
        dir.cash = round1(dir.cash - cost);
        const qtrs = computeTransitQuarters('earth', dest.id, false);
        state.probes.push({
          id: `pr_${state.quarter}_${state.probes.length}`,
          ownerId: dir.id,
          destBodyId: dest.id,
          launchQuarter: state.quarter,
          arrivalQuarter: state.quarter + qtrs,
          resolved: false
        });
        return { ok: true, arrivalQuarter: state.quarter + qtrs };
      }

      case 'BANK_DEPOSIT': {
        if (!dir) return { ok: false, error: 'Director not found.' };
        const amt = round1(Math.min(dir.cash, Math.max(0, action.amount || 0)));
        if (amt <= 0) return { ok: false, error: 'Nothing to deposit.' };
        dir.cash = round1(dir.cash - amt);
        dir.savings = round1(dir.savings + amt);
        return { ok: true };
      }

      case 'BANK_WITHDRAW': {
        if (!dir) return { ok: false, error: 'Director not found.' };
        const amt = round1(Math.min(dir.savings, Math.max(0, action.amount || 0)));
        if (amt <= 0) return { ok: false, error: 'Nothing to withdraw.' };
        dir.savings = round1(dir.savings - amt);
        dir.cash = round1(dir.cash + amt);
        return { ok: true };
      }

      case 'BANK_BORROW': {
        if (!dir || dir.bankrupt) return { ok: false, error: 'Director not found.' };
        const limit = getCreditLimit(dir);
        const avail = round1(Math.max(0, limit - dir.loan));
        const amt = round1(Math.min(avail, Math.max(0, action.amount || 0)));
        if (amt <= 0) return { ok: false, error: `Credit limit (${limit.toFixed(1)} cr) reached.` };
        dir.loan = round1(dir.loan + amt);
        dir.cash = round1(dir.cash + amt);
        return { ok: true };
      }

      case 'BANK_REPAY': {
        if (!dir) return { ok: false, error: 'Director not found.' };
        const amt = round1(Math.min(dir.cash, dir.loan, Math.max(0, action.amount || 0)));
        if (amt <= 0) return { ok: false, error: 'Nothing to repay.' };
        dir.cash = round1(dir.cash - amt);
        dir.loan = round1(dir.loan - amt);
        return { ok: true };
      }

      case 'TRADE': {
        if (!dir) return { ok: false, error: 'Sender not found.' };
        const to = getDirector(state, action.toDirectorId);
        if (!to || to.id === dir.id) return { ok: false, error: 'Select a different recipient Director.' };

        if (action.asset === 'cash') {
          const amt = round1(Math.min(dir.cash, Math.max(0, action.amount || 0)));
          if (amt <= 0) return { ok: false, error: 'Invalid cash amount.' };
          dir.cash = round1(dir.cash - amt);
          to.cash = round1(to.cash + amt);
          return { ok: true };
        }
        if (action.asset === 'tech') {
          const act = action.activityId;
          const pts = Math.floor(Math.min(dir.techPoints[act] || 0, Math.max(0, action.amount || 0)));
          if (pts <= 0) return { ok: false, error: 'No tech points available to transfer.' };
          dir.techPoints[act] -= pts;
          to.techPoints[act] += pts;
          recalcTechLevel(dir, act);
          recalcTechLevel(to, act);
          return { ok: true };
        }
        if (action.asset === 'module') {
          const avail = dir.deliveredShuttleCargo[action.defId] || 0;
          if (avail <= 0) return { ok: false, error: 'No delivered shuttle module of that type in orbit to trade.' };
          dir.deliveredShuttleCargo[action.defId] = avail - 1;
          to.deliveredShuttleCargo[action.defId] = (to.deliveredShuttleCargo[action.defId] || 0) + 1;
          return { ok: true };
        }
        return { ok: false, error: 'Unknown trade asset.' };
      }

      case 'ADVANCE_QUARTER': {
        advanceQuarter(state);
        return { ok: true, quarter: state.quarter };
      }

      default:
        return { ok: false, error: `Unknown action: ${action.type}` };
    }
  }

  function recalcTechLevel(dir, actId) {
    const act = ACT_BY_ID()[actId];
    // Scale so each ~10-25 tech points lifts tech sub-levels smoothly toward A-50 (50), B-00 (100), B-50 (150), C-00 (200), D-00 (300)
    const ptsPer10 = (act ? act.ptsPerLevel : 20) * 0.1; // e.g., 2 pts per 10 sub-levels -> 10 pts = A-50, 20 pts = B-00!
    // Wait: let's match EOS Activity Library ("20 Tech Points per Level"):
    // 1 level = 50 sub-units (A-00 -> A-50 -> B-00 -> B-50 -> C-00 -> C-50 -> D-00)!
    // So 20 Tech Points = +50 sub-units -> 2.5 sub-units per tech point!
    const subPerPt = 50 / (act ? act.ptsPerLevel : 20);
    dir.techLevel[actId] = Math.floor((dir.techPoints[actId] || 0) * subPerPt);
  }

  // ======================== DETERMINISTIC QUARTER RESOLUTION ========================
  function advanceQuarter(state) {
    const nextQ = state.quarter + 1;
    const news = [];

    // Pre-step: Run AI Directors for the current quarter before resolving it!
    if (window.EOS.AI) {
      for (const dir of state.directors) {
        if (dir.isAI && !dir.bankrupt) {
          window.EOS.AI.takeTurn(state, dir.id);
        }
      }
    }

    // Reset per-quarter counters & undo stacks
    for (const dir of state.directors) {
      dir.undoStack = [];
      dir.newStationsThisQuarter = 0;
    }

    // 1. Resolve Commerce Markets across all Directors
    resolveCommerce(state);

    // 2. Resolve Research & Sponsors (>50% share)
    resolveResearchAndSponsors(state, news);

    // 3. Operating Costs, EOS Bank 7%/10% Interest, Emergency Loans & Bankruptcy
    resolveFinances(state, nextQ, news);

    // 4. Shuttles: expire unplaced old cargo, deliver arriving manifests, spawn new future flights
    resolveShuttles(state, nextQ, news);

    // 5. Interplanetary Movement, Refueling, Ore-to-Colony Pipeline & Search For Life Discoveries
    resolveInterplanetaryAndExploration(state, nextQ, news);

    // 6. Macro Economy: Demand Index Fluctuation, Dynamic Cost Drift & Rumor/Market News
    stepMacroEconomy(state, nextQ, news);

    // Advance calendar
    state.quarter = nextQ;
    for (const item of news) {
      state.newsFeed.unshift({ quarter: nextQ, ...item });
    }
    if (state.newsFeed.length > 80) state.newsFeed.length = 80;

    // 7. Victory Evaluation
    checkVictory(state);
  }

  function resolveCommerce(state) {
    // Count active operational commerce modules per director & module type
    const dirLifeSciBonus = {};
    const offerings = {}; // modId -> [{ dir, count, askPrice }]

    for (const dir of state.directors) {
      if (dir.bankrupt) continue;
      let lifeSciCount = 0;
      const counts = {};

      for (const st of dir.stations) {
        if (st.transit) continue;
        if (st.kind === 'Advanced' && st.advancedClass === 'space_hospital' && G().isAdvancedComplete(st)) {
          counts.cargo_space_hospital = (counts.cargo_space_hospital || 0) + 1;
          continue;
        }
        if (st.kind !== 'Modular' && st.kind !== 'Cargoliner') continue;
        const res = G().evaluateResources(st);
        if (!res.operational) continue;
        const cls = G().evaluateStationClasses(st);
        if (cls.specs.includes('Life Sci')) lifeSciCount++;

        for (const pm of st.modules) {
          if (pm.status !== 'Commerce') continue;
          const def = MOD_BY_ID()[pm.defId];
          if (def && def.baseCharge > 0) {
            counts[def.id] = (counts[def.id] || 0) + 1;
          }
        }
      }
      dirLifeSciBonus[dir.id] = Math.min(25, lifeSciCount * 8);

      // Reset stats for unused modules
      for (const m of MODS()) {
        if (m.baseCharge <= 0) continue;
        const c = counts[m.id] || 0;
        const ask = dir.prices[m.id] || m.baseCharge;
        if (c > 0) {
          offerings[m.id] = offerings[m.id] || [];
          offerings[m.id].push({ dir, count: c, askPrice: ask });
        } else {
          dir.commerceStats[m.id] = {
            lastCount: 0, lastPrice: ask, pctUse: 0, expected: 0, received: 0, totalOp: 0, profit: 0
          };
        }
      }
    }

    // Accumulate revenue per director
    const revByDir = Object.fromEntries(state.directors.map(d => [d.id, 0]));

    for (const [modId, offers] of Object.entries(offerings)) {
      const def = MOD_BY_ID()[modId];
      const avgIdx = def.activities.length > 0
        ? def.activities.reduce((s, a) => s + state.market[a].demandIndex, 0) / def.activities.length
        : 200;
      const fairPrice = Math.max(1, def.baseCharge * (avgIdx / 200.0));

      // Total market capacity for this module type scales with demandIndex & player count
      const playerFactor = Math.max(1, state.directors.filter(d => !d.bankrupt).length * 0.75);
      const marketCap = Math.max(4, Math.round(7 * playerFactor * (avgIdx / 200.0)));
      const totalSupply = offers.reduce((s, o) => s + o.count, 0);

      // Sort by askPrice ascending (undercutters get priority!)
      offers.sort((a, b) => a.askPrice - b.askPrice);
      let remainingCap = marketCap;

      for (const o of offers) {
        const ratio = o.askPrice / fairPrice;
        // Price elasticity curve: <= 1.0 gives 100% base demand; > 1.0 drops sharply
        let basePct = ratio <= 1.0 ? 100 : Math.max(0, 100 - (ratio - 1.0) * 145);

        // Supply saturation share
        if (totalSupply > marketCap) {
          const share = Math.min(1, remainingCap / o.count);
          basePct *= (0.25 + 0.75 * share);
        }
        remainingCap = Math.max(0, remainingCap - o.count);

        // Advertising modifier (10 cr = +1% self, -1% competitor, capped +-50%)
        let adMod = 0;
        if (state.options.ads && def.activities.length > 0) {
          for (const a of def.activities) {
            const selfAd = Math.min(50, Math.floor((o.dir.advertising[a] || 0) / 10));
            const maxOtherAd = state.directors
              .filter(d => d.id !== o.dir.id && !d.bankrupt)
              .reduce((mx, d) => Math.max(mx, Math.min(50, Math.floor((d.advertising[a] || 0) / 10))), 0);
            adMod += (selfAd - maxOtherAd);
          }
          adMod = Math.max(-50, Math.min(50, adMod / def.activities.length));
        }

        // Life Sci bonus
        const lifeBonus = dirLifeSciBonus[o.dir.id] || 0;

        const pctUse = Math.max(0, Math.min(100, Math.round(basePct + adMod + lifeBonus)));
        const expected = round1(o.count * o.askPrice);
        const received = round1(expected * (pctUse / 100));
        const opCost = round1(o.count * getOpCost(state, modId));
        const profit = round1(received - opCost);

        o.dir.commerceStats[modId] = {
          lastCount: o.count, lastPrice: o.askPrice, pctUse,
          expected, received, totalOp: opCost, profit
        };
        revByDir[o.dir.id] = round1(revByDir[o.dir.id] + received);
      }
    }

    for (const dir of state.directors) {
      dir._qtrRevenue = revByDir[dir.id] || 0;
    }
  }

  function resolveResearchAndSponsors(state, news) {
    // Track per-activity research effort across all directors for >50% Sponsor award
    const actEffortByDir = {}; // actId -> { dirId: count }
    const actTotalEffort = {};
    for (const a of ACTS()) {
      actEffortByDir[a.id] = {};
      actTotalEffort[a.id] = 0;
    }

    const resModulesByDir = {}; // dirId -> { modId: count }
    const stationBonuses = {};  // dirId -> { sciLabs, constBases }

    for (const dir of state.directors) {
      if (dir.bankrupt) continue;
      resModulesByDir[dir.id] = {};
      let sciLabs = 0, constBases = 0;

      for (const st of dir.stations) {
        if (st.transit) continue;
        if (st.kind === 'Advanced' && st.advancedClass === 'space_hospital' && G().isAdvancedComplete(st)) {
          // Space Hospital passively generates Pha/Med research too
          dir.techPoints.Pha += 3;
          dir.techPoints.Med += 3;
          recalcTechLevel(dir, 'Pha');
          recalcTechLevel(dir, 'Med');
          continue;
        }
        if (st.kind !== 'Modular' && st.kind !== 'Cargoliner') continue;
        const res = G().evaluateResources(st);
        if (!res.operational) continue;
        const cls = G().evaluateStationClasses(st);
        if (cls.specs.includes('Sci Lab')) sciLabs++;
        if (cls.specs.includes('Const Base')) constBases++;

        for (const pm of st.modules) {
          if (pm.status !== 'Research') continue;
          const def = MOD_BY_ID()[pm.defId];
          if (!def || def.activities.length === 0) continue;
          resModulesByDir[dir.id][def.id] = (resModulesByDir[dir.id][def.id] || 0) + 1;
          for (const a of def.activities) {
            actEffortByDir[a][dir.id] = (actEffortByDir[a][dir.id] || 0) + 1;
            actTotalEffort[a]++;
          }
        }
      }
      stationBonuses[dir.id] = { sciLabs, constBases };
    }

    // Sponsors check: >50% of total research effort in an Activity
    for (const dir of state.directors) {
      for (const a of ACTS()) {
        const myEff = actEffortByDir[a.id][dir.id] || 0;
        const tot = actTotalEffort[a.id] || 0;
        const prev = dir.sponsored[a.id];
        dir.sponsored[a.id] = !!(state.options.sponsors && tot > 0 && myEff / tot > 0.5);
        if (dir.sponsored[a.id] && !prev && state.directors.length > 1) {
          news.push({
            source: 'Corporate Wire',
            topic: 'Sponsors',
            headline: `${dir.name} secured corporate sponsorship covering ${a.name} research upkeep!`
          });
        }
      }
    }

    // Roll Enhancements vs Breakthroughs (Breakthrough = 4x tech points!)
    const ADV_TECH_ACTS = new Set(['Mat', 'Fab', 'Con']);
    for (const dir of state.directors) {
      if (dir.bankrupt) continue;
      const myRes = resModulesByDir[dir.id] || {};
      const { sciLabs, constBases } = stationBonuses[dir.id];

      for (const m of MODS()) {
        if (m.category !== 'CommerceResearch') continue;
        const cnt = myRes[m.id] || 0;
        const stats = dir.researchStats[m.id];
        stats.lastCount = cnt;
        stats.lastOp = round1(cnt * getOpCost(state, m.id));
        stats.lastEnh = 0;
        stats.lastBrk = 0;

        if (cnt <= 0) continue;
        const goal = dir.researchGoal[m.id] || 'Enhancement';
        const isAdvMod = m.activities.some(a => ADV_TECH_ACTS.has(a));

        for (let i = 0; i < cnt; i++) {
          const roll = nextRand(state);
          if (goal === 'Enhancement') {
            // Reliable: 72% chance Enhancement (+2.5 pts/act), small 6% chance surprise Breakthrough (4x = 10 pts)
            if (roll < 0.06) {
              stats.lastBrk++; stats.totalBrk++;
              awardResearchPoints(dir, m, 10);
            } else if (roll < 0.78) {
              stats.lastEnh++; stats.totalEnh++;
              awardResearchPoints(dir, m, 2.5);
            }
          } else {
            // Breakthrough focus: 24% base + 6% per Sci Lab + 8% per Const Base (if Mat/Fab/Con), capped 58%
            const brkChance = Math.min(0.58, 0.24 + sciLabs * 0.06 + (isAdvMod ? constBases * 0.08 : 0));
            if (roll < brkChance) {
              stats.lastBrk++; stats.totalBrk++;
              awardResearchPoints(dir, m, 10); // 4x an Enhancement!
            } else if (roll < brkChance + 0.14) {
              stats.lastEnh++; stats.totalEnh++;
              awardResearchPoints(dir, m, 2.5);
            }
          }
        }

        if (stats.lastBrk > 0) {
          news.push({
            source: 'Space Center',
            topic: 'Technology',
            headline: `${dir.name} achieved ${stats.lastBrk} breakthrough(s) in ${m.name} research!`
          });
        }
      }
    }
  }

  function awardResearchPoints(dir, modDef, basePts) {
    // Award tech points across every Activity linked to this module
    // Slightly weighted by module count in that activity, rewarding multi-activity modules (per Manual p. 4-5)
    for (const actId of modDef.activities) {
      const prevLvl = dir.techLevel[actId] || 0;
      dir.techPoints[actId] = round1((dir.techPoints[actId] || 0) + basePts);
      recalcTechLevel(dir, actId);
      // Small mission point credit for crossing major tech milestones
      if (Math.floor(dir.techLevel[actId] / 50) > Math.floor(prevLvl / 50)) {
        dir.missionPoints += 5;
      }
    }
  }

  function resolveFinances(state, nextQ, news) {
    for (const dir of state.directors) {
      if (dir.bankrupt) continue;

      let totalOp = 0;
      let sponsorSavings = 0;

      for (const st of dir.stations) {
        if (st.kind === 'Advanced') {
          if (G().isAdvancedComplete(st)) {
            totalOp += round1(ADV()[st.advancedClass].opCost * state.costMultiplier);
          }
          continue;
        }
        for (const pm of st.modules) {
          if (pm.status === 'Inactive') continue;
          const def = MOD_BY_ID()[pm.defId];
          if (!def || def.category === 'Cargo') continue;
          const op = getOpCost(state, def.id);
          if (pm.status === 'Research' && state.options.sponsors && def.activities.some(a => dir.sponsored[a])) {
            sponsorSavings = round1(sponsorSavings + op);
          } else {
            totalOp = round1(totalOp + op);
          }
        }
      }

      const revenue = dir._qtrRevenue || 0;
      const interestEarned = round1(dir.savings * 0.07); // 7% per quarter!
      const interestPaid = round1(dir.loan * 0.10);      // 10% per quarter!

      dir.savings = round1(dir.savings + interestEarned);
      const netOperating = round1(revenue - totalOp - interestPaid);
      dir.cash = round1(dir.cash + netOperating);

      // Smooth trailing revenue for credit limit calculation
      dir.trailingRevenue = round1(dir.trailingRevenue * 0.5 + revenue * 0.5);

      let emergencyLoan = 0;
      // Auto-draw from savings first if cash went negative
      if (dir.cash < 0 && dir.savings > 0) {
        const draw = round1(Math.min(dir.savings, -dir.cash));
        dir.savings = round1(dir.savings - draw);
        dir.cash = round1(dir.cash + draw);
      }

      // Emergency Bank Loan if still negative
      if (dir.cash < 0) {
        const deficit = round1(-dir.cash);
        const limit = getCreditLimit(dir);
        if (dir.loan + deficit <= limit * 1.25) {
          emergencyLoan = round1(deficit + 15);
          dir.loan = round1(dir.loan + emergencyLoan);
          dir.cash = round1(dir.cash + emergencyLoan);
          news.push({
            source: 'SS Bank',
            topic: 'Finance',
            headline: `Emergency bank loan of ${emergencyLoan.toFixed(1)} cr issued to ${dir.name} to cover quarterly shortfalls.`
          });
        } else {
          dir.bankrupt = true;
          news.push({
            source: 'Federation HQ',
            topic: 'Bankruptcy',
            headline: `${dir.name} has declared BANKRUPTCY! Orbital assets frozen by the Federation.`
          });
        }
      }

      dir.lastQuarterSummary = {
        revenue, opCost: totalOp, interestEarned, interestPaid,
        sponsorSavings, netIncome: round1(netOperating + interestEarned), emergencyLoan
      };
    }
  }

  function resolveShuttles(state, nextQ, news) {
    // Expire any unplaced delivered cargo from the previous quarter
    for (const dir of state.directors) {
      const expiredCount = Object.values(dir.deliveredShuttleCargo).reduce((a, b) => a + b, 0);
      if (expiredCount > 0 && state.options.shuttles) {
        news.push({
          source: 'Orbital Traffic',
          topic: 'Shuttles',
          headline: `${dir.name} lost ${expiredCount} unplaced shuttle module(s) at quarter end.`
        });
      }
      dir.deliveredShuttleCargo = {};
    }

    // Deliver manifests scheduled for nextQ
    const arriving = state.shuttleSchedule.filter(f => f.launchQuarter === nextQ);
    for (const flight of arriving) {
      for (const item of flight.manifest) {
        const dir = getDirector(state, item.directorId);
        if (dir && !dir.bankrupt) {
          dir.deliveredShuttleCargo[item.moduleDefId] = (dir.deliveredShuttleCargo[item.moduleDefId] || 0) + 1;
        }
      }
    }

    // Prune old flights & ensure 5 upcoming quarters exist
    state.shuttleSchedule = state.shuttleSchedule.filter(f => f.launchQuarter > nextQ);
    const maxQ = state.shuttleSchedule.reduce((m, f) => Math.max(m, f.launchQuarter), nextQ);
    for (let q = maxQ + 1; q <= nextQ + 5; q++) {
      spawnShuttleFlightsForQuarter(state, q);
    }
  }

  function resolveInterplanetaryAndExploration(state, nextQ, news) {
    // 1. Advance transit for Cargoliners & Jupiter Explorers
    for (const dir of state.directors) {
      if (dir.bankrupt) continue;
      const com = getComBaseCoverage(dir);

      for (const st of dir.stations) {
        if (st.transit && nextQ >= st.transit.arrivalQuarter) {
          st.orbitBodyId = st.transit.destBodyId;
          st.transit = null;
          const body = BODIES()[st.orbitBodyId];

          // Auto-refuel at Earth
          if (st.orbitBodyId === 'earth') st.fuel = 20;

          news.push({
            source: 'Deep Space Net',
            topic: 'Navigation',
            headline: `${dir.name}'s ${st.name} arrived at ${body.name}.`
          });

          // Exploration discovery on arrival (Jupiter Explorer or Lab Cargoliner)
          if (st.orbitBodyId !== 'earth') {
            const hasRelay = body.outer ? com.canReachOuter : (com.earthComBases > 0 || state.missionId !== 'search_life');
            if (st.kind === 'Advanced' && st.advancedClass === 'jupiter_explorer' && hasRelay) {
              attemptDiscovery(state, dir, body, 'Jupiter Explorer', 2, nextQ, news);
            } else if (st.kind === 'Cargoliner' && hasRelay) {
              const cls = G().evaluateStationClasses(st);
              if (cls.specs.some(sp => ['Sci Lab', 'Life Sci', 'Const Base'].includes(sp))) {
                attemptDiscovery(state, dir, body, `Lab Cargoliner (${cls.specs[0]})`, 3, nextQ, news);
              }
            }
          }
        } else if (st.kind === 'Cargoliner' && !st.transit && st.fuel < 20) {
          // Refuel if parked 1 quarter at Earth or a world with a Fuel Depot
          const hasDepot = st.orbitBodyId === 'earth' || dir.stations.some(d =>
            d.kind === 'Advanced' && d.advancedClass === 'fuel_depot' &&
            d.orbitBodyId === st.orbitBodyId && G().isAdvancedComplete(d)
          );
          if (hasDepot) {
            st.fuel = 20;
            news.push({
              source: 'Fuel Depot',
              topic: 'Logistics',
              headline: `${dir.name}'s ${st.name} refueled to 20 units at ${BODIES()[st.orbitBodyId].name}.`
            });
          }
        }

        // Ongoing surface Settlement discoveries in Search For Life
        if (st.kind === 'Advanced' && st.advancedClass === 'settlement' && G().isAdvancedComplete(st)) {
          const body = BODIES()[st.orbitBodyId];
          const hasRelay = body.outer ? com.canReachOuter : (com.earthComBases > 0 || state.missionId !== 'search_life');
          if (hasRelay && body.id !== 'earth') {
            attemptDiscovery(state, dir, body, 'Surface Settlement', 4, nextQ, news);
          }
        }
      }

      // 2. Automatic Ore-to-Colony 4-Stage Pipeline!
      const mines = dir.stations.filter(s => s.kind === 'Advanced' && s.advancedClass === 'ore_mine' && G().isAdvancedComplete(s)).length;
      const catchers = dir.stations.filter(s => s.kind === 'Advanced' && s.advancedClass === 'catcher' && G().isAdvancedComplete(s)).length;
      const matPlants = dir.stations.filter(s => s.kind === 'Advanced' && s.advancedClass === 'materials_plant' && G().isAdvancedComplete(s)).length;
      const fabPlants = dir.stations.filter(s => s.kind === 'Advanced' && s.advancedClass === 'fabrication_plant' && G().isAdvancedComplete(s)).length;
      const colonies = dir.stations.filter(s => s.kind === 'Advanced' && s.advancedClass === 'space_colony' && !G().isAdvancedComplete(s));

      if (mines > 0 && catchers > 0 && matPlants > 0 && fabPlants > 0 && colonies.length > 0) {
        const oreThroughput = Math.min(mines * 1, catchers * 1, matPlants * 4, fabPlants * 4);
        colonies[0].processedOreDelivered = Math.min(40, (colonies[0].processedOreDelivered || 0) + oreThroughput);
        news.push({
          source: 'Lunar Mass Driver',
          topic: 'Colony',
          headline: `${dir.name} delivered ${oreThroughput} ton(s) of refined ore to ${colonies[0].name} (${colonies[0].processedOreDelivered}/40).`
        });
      }
    }

    // 3. Resolve arriving Unmanned Probes
    for (const probe of state.probes) {
      if (probe.resolved || nextQ < probe.arrivalQuarter) continue;
      probe.resolved = true;
      const dir = getDirector(state, probe.ownerId);
      if (!dir || dir.bankrupt) continue;
      const body = BODIES()[probe.destBodyId];
      const com = getComBaseCoverage(dir);
      const hasRelay = body.outer ? com.canReachOuter : com.earthComBases > 0;
      if (!hasRelay) {
        news.push({
          source: 'Deep Space Net',
          topic: 'Probes',
          headline: `${dir.name}'s probe reached ${body.name}, but no ${body.outer ? 'Jupiter ' : 'Earth '}Com Base was online to receive telemetry!`
        });
      } else {
        attemptDiscovery(state, dir, body, 'Unmanned Probe', 1, nextQ, news);
      }
    }
  }

  function attemptDiscovery(state, dir, body, source, tier, quarter, news) {
    // Avoid infinite farming of the same body at the same tier
    const existingMaxTier = dir.discoveries
      .filter(d => d.bodyId === body.id)
      .reduce((mx, d) => Math.max(mx, d.tier), 0);
    if (tier <= existingMaxTier) return;

    // Tier 1=Probe, 2=Jupiter Explorer, 3=Lab Cargoliner, 4=Settlement
    const tierPts = [0, 15, 45, 95, 180][tier];
    const lifeRoll = nextRand(state);
    const foundBio = lifeRoll < body.lifeChance * (0.4 + tier * 0.25);
    const pts = foundBio ? Math.round(tierPts * (1.8 + body.lifeChance)) : tierPts;

    const headline = foundBio
      ? `MAJOR DISCOVERY! ${dir.name}'s ${source} detected biological/organic signatures on ${body.name}! (+${pts} pts)`
      : `${dir.name}'s ${source} completed scientific survey of ${body.name}. (+${pts} pts)`;

    dir.discoveries.push({ bodyId: body.id, source, tier, points: pts, foundBio, quarter, headline });
    dir.missionPoints += pts;
    news.push({ source: 'Astrobiology Wire', topic: 'Discovery', headline });
  }

  function stepMacroEconomy(state, nextQ, news) {
    // Gradual inflation (~1.4% per quarter)
    state.costMultiplier = round1(state.costMultiplier * (1.01 + nextRand(state) * 0.01));

    let biggestBoom = null, biggestBust = null;
    for (const a of ACTS()) {
      const m = state.market[a.id];
      const oldVal = m.demandIndex;
      // Mean-reverting stochastic step with momentum
      const reversion = (220 - oldVal) * 0.08;
      const shock = (nextRand(state) - 0.48) * 72;
      const newVal = round1(Math.max(60, Math.min(540, oldVal + reversion + shock)));
      m.prevDelta = round1(newVal - oldVal);
      m.demandIndex = newVal;

      const pct = oldVal > 0 ? m.prevDelta / oldVal : 0;
      if (!biggestBoom || pct > biggestBoom.pct) biggestBoom = { act: a, pct, val: newVal };
      if (!biggestBust || pct < biggestBust.pct) biggestBust = { act: a, pct, val: newVal };
    }

    if (biggestBoom && biggestBoom.pct > 0.10) {
      news.push({
        source: 'SS Market Wire',
        topic: 'Commerce',
        headline: `${biggestBoom.act.name} sector surging! Demand index hit ${biggestBoom.val.toFixed(1)} (+${Math.round(biggestBoom.pct * 100)}%).`
      });
    }
    if (biggestBust && biggestBust.pct < -0.10) {
      news.push({
        source: 'SS Market Wire',
        topic: 'Commerce',
        headline: `${biggestBust.act.name} demand slumped to ${biggestBust.val.toFixed(1)} (${Math.round(biggestBust.pct * 100)}%). Adjust asking prices!`
      });
    }

    // Occasional EOS News rumor (may be true or noisy, just like the 1987 original!)
    if (nextRand(state) < 0.45) {
      const pick = ACTS()[Math.floor(nextRand(state) * ACTS().length)];
      const names = ['William Grager', 'Dr. Elena Vance', 'Dir. Kenji Sato', 'an unnamed industry source'];
      const src = names[Math.floor(nextRand(state) * names.length)];
      news.push({
        source: 'Space Center',
        topic: 'Technology',
        headline: `After a closed-door meeting, ${src} hinted major investment is coming to ${pick.name}.`
      });
    }
  }

  function checkInstantWin(state) {
    if (state.winnerId) return;
    const m = state.missionId;
    for (const dir of state.directors) {
      if (dir.bankrupt) continue;
      if (m === 'dry_dock' && hasDryDock(dir)) {
        declareWinner(state, dir, 'First Space Director to complete a Dry Dock in Low Earth Orbit!');
        return;
      }
      if (m === 'mars_rescue') {
        const won = dir.stations.some(s =>
          s.kind === 'Advanced' && s.advancedClass === 'space_hospital' &&
          s.orbitBodyId === 'mars' && G().isAdvancedComplete(s)
        );
        if (won) {
          declareWinner(state, dir, 'Built an orbital Space Hospital at Mars in time to save Mars 1!');
          return;
        }
      }
      if (m === 'lunar_base') {
        const won = dir.stations.some(s =>
          s.kind === 'Advanced' &&
          ['settlement', 'fuel_depot', 'ore_mine'].includes(s.advancedClass) &&
          s.orbitBodyId === 'moon' && G().isAdvancedComplete(s)
        );
        if (won) {
          // Award bonus points for Fuel Depots and Ore Mines
          const bonus = dir.stations.filter(s => s.orbitBodyId === 'moon' && G().isAdvancedComplete(s)).length * 50;
          dir.missionPoints += bonus;
          declareWinner(state, dir, 'First Space Director to establish a permanent Lunar Base!');
          return;
        }
      }
      if (m === 'space_colony') {
        const won = dir.stations.some(s =>
          s.kind === 'Advanced' && s.advancedClass === 'space_colony' && G().isAdvancedComplete(s)
        );
        if (won) {
          declareWinner(state, dir, 'Completed humanity\'s first self-sustaining O\'Neill Space Colony!');
          return;
        }
      }
    }
  }

  function checkVictory(state) {
    if (state.winnerId) return;
    checkInstantWin(state);
    if (state.winnerId) return;

    const mission = window.EOS.MISSION_BY_ID[state.missionId];
    if (!mission) return;

    // Bankruptcy / last survivor checks
    const alive = state.directors.filter(d => !d.bankrupt);
    if (alive.length === 0) {
      state.winnerId = 'NONE';
      state.winQuarter = state.quarter;
      state.winReason = 'All Space Directors went bankrupt!';
      return;
    }
    if (state.directors.length > 1 && alive.length === 1) {
      declareWinner(state, alive[0], 'All rival Space Directors went bankrupt!');
      return;
    }

    // Time-limited missions evaluate at start of final quarter
    if (mission.maxQuarters && state.quarter >= mission.maxQuarters) {
      if (mission.id === 'research' || mission.id === 'shuttle') {
        const sorted = [...alive].sort((a, b) => getTotalTechPoints(b) - getTotalTechPoints(a));
        if (sorted[0]) {
          declareWinner(state, sorted[0], `Highest Technology Points (${getTotalTechPoints(sorted[0])}) by ${window.EOS.formatQuarter(mission.maxQuarters)}!`);
        }
      } else if (mission.id === 'mars_rescue') {
        state.winnerId = 'NONE';
        state.winQuarter = state.quarter;
        state.winReason = 'Deadline expired (Fall 1999) — no Director completed a Space Hospital at Mars in time.';
      } else if (mission.id === 'search_life') {
        const sorted = [...alive].sort((a, b) => b.missionPoints - a.missionPoints);
        if (sorted[0]) {
          declareWinner(state, sorted[0], `Led Solar System Discovery with ${sorted[0].missionPoints} Mission Points by Spring 2006!`);
        }
      }
    }
  }

  function declareWinner(state, dir, reason) {
    state.winnerId = dir.id;
    state.winQuarter = state.quarter;
    state.winReason = `${dir.name}: ${reason}`;
    state.newsFeed.unshift({
      quarter: state.quarter,
      source: 'Federation HQ',
      topic: 'VICTORY',
      headline: `MISSION COMPLETE! ${state.winReason}`
    });
  }

  return {
    createInitialState,
    dispatchAction,
    advanceQuarter,
    getDirector,
    getBuyCost,
    getOpCost,
    hasTech,
    getCreditLimit,
    hasDryDock,
    countTransBases,
    getTotalTechPoints,
    getComBaseCoverage,
    computeTransitQuarters,
    computeFuelCost,
    round1
  };
})();
