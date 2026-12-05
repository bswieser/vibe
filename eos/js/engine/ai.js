// E.O.S.: Earth Orbit Stations — Smart 3-Phase AI Space Director
window.EOS = window.EOS || {};

window.EOS.AI = (function () {
  const S = () => window.EOS.Sim;
  const G = () => window.EOS.Grid;
  const MODS = () => window.EOS.MODULES;
  const MOD_BY_ID = () => window.EOS.MODULE_BY_ID;

  // Determine mission-critical target activities for this AI
  function getPriorityActivities(state, dir) {
    const m = state.missionId;
    if (m === 'dry_dock') return ['Con'];
    if (m === 'mars_rescue') {
      const need = [];
      if (dir.techLevel.Con < 150) need.push('Con');
      if (dir.techLevel.Tra < 150) need.push('Tra');
      if (dir.techLevel.Med < 150) need.push('Med');
      return need.length ? need : ['Med', 'Con', 'Tra'];
    }
    if (m === 'lunar_base') {
      const need = [];
      if (dir.techLevel.Con < 150) need.push('Con');
      if (dir.techLevel.Fab < 200) need.push('Fab');
      if (dir.techLevel.Eng < 200) need.push('Eng');
      if (dir.techLevel.Tra < 150) need.push('Tra');
      return need.length ? need : ['Fab', 'Eng', 'Con'];
    }
    if (m === 'space_colony') {
      const need = [];
      if (dir.techLevel.Con < 300) need.push('Con');
      if (dir.techLevel.Fab < 300) need.push('Fab');
      if (dir.techLevel.Mat < 300) need.push('Mat');
      if (dir.techLevel.Tra < 250) need.push('Tra');
      if (dir.techLevel.Res < 200) need.push('Res');
      if (dir.techLevel.Phy < 200) need.push('Phy');
      if (dir.techLevel.Eng < 200) need.push('Eng');
      return need;
    }
    if (m === 'search_life') {
      const need = [];
      if (dir.techLevel.Com < 50) need.push('Com');
      if (dir.techLevel.Tra < 200) need.push('Tra');
      if (dir.techLevel.Con < 150) need.push('Con');
      return need.length ? need : ['Sci', 'Com', 'Tra'];
    }
    // Research / Shuttle!: pick multi-activity modules + hottest market sectors
    return ['Sci', 'Pha', 'Inf', 'Com', 'Res', 'Ag'];
  }

  function tryPlace(state, dir, st, defId, initialStatus) {
    const slot = G().findFirstValidSlot(st, defId, true);
    if (!slot) return false;
    const res = S().dispatchAction(state, {
      type: 'PLACE_MODULE',
      directorId: dir.id,
      stationId: st.id,
      defId,
      x: slot.x,
      y: slot.y,
      rotation: slot.rotation,
      initialStatus
    });
    return res.ok;
  }

  function scheduleOnNextShuttle(state, dir, defId) {
    const def = MOD_BY_ID()[defId];
    if (!def || !S().hasTech(dir, def)) return false;
    const flights = state.shuttleSchedule
      .filter(f => f.launchQuarter === state.quarter + 1 && (f.capacityTons - f.usedTons) >= def.mass);
    if (!flights.length) return false;
    return S().dispatchAction(state, {
      type: 'LOAD_SHUTTLE',
      directorId: dir.id,
      flightId: flights[0].flightId,
      defId
    }).ok;
  }

  function countInFlight(state, dir, defId) {
    let n = dir.deliveredShuttleCargo[defId] || 0;
    for (const f of state.shuttleSchedule) {
      for (const item of f.manifest) {
        if (item.directorId === dir.id && item.moduleDefId === defId) n++;
      }
    }
    return n;
  }

  function pickBestModuleToBuild(state, dir, wantResearch) {
    const prioActs = new Set(getPriorityActivities(state, dir));
    const candidates = MODS().filter(m =>
      m.category === 'CommerceResearch' && S().hasTech(dir, m) && m.id !== 'solar_collector'
    );

    // Distinct per-director preference bias so AI vs AI games diverge naturally!
    const styleBias = dir.slot % 3; // 0=profit-focused, 1=multi-activity/tech, 2=low-cost volume
    let best = null, bestScore = -1e9;
    for (let idx = 0; idx < candidates.length; idx++) {
      const m = candidates[idx];
      const buyCost = S().getBuyCost(state, m.id);
      if (buyCost > dir.cash * 0.72) continue;
      const avgDemand = m.activities.reduce((s, a) => s + state.market[a].demandIndex, 0) / Math.max(1, m.activities.length);
      const expectedProfit = (m.baseCharge * (avgDemand / 200)) - S().getOpCost(state, m.id);
      const prioMatch = m.activities.filter(a => prioActs.has(a)).length;
      const multiBonus = m.activities.length * (styleBias === 1 ? 20 : 12);
      const costPenalty = buyCost * (styleBias === 2 ? 0.55 : 0.30);
      const varietyJitter = ((idx + dir.slot * 7 + state.quarter) % 5) * 2.5;

      const score = wantResearch
        ? prioMatch * 55 + multiBonus - costPenalty * 0.7 + varietyJitter
        : expectedProfit * (styleBias === 0 ? 2.6 : 2.0) + prioMatch * 24 + multiBonus - costPenalty + varietyJitter;

      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return best;
  }

  function ensureSupportFor(state, dir, st, targetMod) {
    const res = G().evaluateResources(st);
    const needLife = targetMod ? Math.max(0, -targetMod.life - res.lifeNet) : 0;
    const needGGym = targetMod ? Math.max(0, -targetMod.ggym - res.ggymNet) : 0;
    const needPwr = targetMod ? Math.max(0, -targetMod.power - res.powerNet) : 0;

    // Ensure core Command + Logistics + initial support exist
    if (!res.hasCommand) {
      if (!tryPlace(state, dir, st, 'command')) return false;
    }
    if (!res.hasLogistics) {
      if (!tryPlace(state, dir, st, 'logistics')) return false;
    }

    const r2 = G().evaluateResources(st);
    if (r2.powerNet < 15 || needPwr > 0) {
      const pMod = (dir.cash > 95 && r2.powerUse > 25) ? 'solar_collector' : 'station_power';
      if (!tryPlace(state, dir, st, pMod)) {
        tryPlace(state, dir, st, 'long_connector') || tryPlace(state, dir, st, 'short_connector');
        tryPlace(state, dir, st, pMod);
      }
    }
    const r3 = G().evaluateResources(st);
    if (r3.ggymNet < 4 || needGGym > 0) {
      if (!tryPlace(state, dir, st, 'galley_gym')) {
        tryPlace(state, dir, st, 'short_connector');
        tryPlace(state, dir, st, 'galley_gym');
      }
    }
    const r4 = G().evaluateResources(st);
    if (r4.lifeNet < 3 || needLife > 0) {
      const lMod = S().hasTech(dir, MOD_BY_ID().life_lh2)
        ? 'life_lh2'
        : (dir.cash > 40 ? 'life_b' : 'life_a');
      if (!tryPlace(state, dir, st, lMod)) {
        tryPlace(state, dir, st, 'short_connector');
        tryPlace(state, dir, st, lMod);
      }
    }
    return true;
  }

  function takeTurn(state, directorId) {
    const dir = S().getDirector(state, directorId);
    if (!dir || dir.bankrupt) return;

    // 1. Withdraw savings if cash is low
    if (dir.savings > 0 && dir.cash < 120) {
      S().dispatchAction(state, { type: 'BANK_WITHDRAW', directorId: dir.id, amount: dir.savings });
    }

    // 2. Tune prices for all Commerce modules based on demand index & last quarter utilization
    for (const m of MODS()) {
      if (m.baseCharge <= 0) continue;
      const stats = dir.commerceStats[m.id];
      const avgIdx = m.activities.reduce((s, a) => s + state.market[a].demandIndex, 0) / Math.max(1, m.activities.length);
      const fair = S().round1(m.baseCharge * (avgIdx / 200));
      let nextPrice = dir.prices[m.id] || fair;

      if (stats && stats.lastCount > 0) {
        if (stats.pctUse >= 98) nextPrice = S().round1(Math.min(fair * 1.12, nextPrice * 1.07));
        else if (stats.pctUse < 75) nextPrice = S().round1(Math.max(m.baseCharge * 0.45, Math.min(nextPrice * 0.90, fair * 0.96)));
        else nextPrice = S().round1(nextPrice * 0.5 + fair * 0.5);
      } else {
        nextPrice = S().round1(fair * 0.95);
      }
      S().dispatchAction(state, { type: 'SET_PRICE', directorId: dir.id, defId: m.id, price: nextPrice });
    }

    // 3. Early credit boost to jump-start first station (conservative to avoid debt spiral)
    if (state.quarter <= 1 && dir.cash < 85 && dir.loan < 40) {
      S().dispatchAction(state, { type: 'BANK_BORROW', directorId: dir.id, amount: 50 });
    }

    // 4. Determine whether to emphasize Research vs Commerce this quarter
    const mId = state.missionId;
    const researchPivotQ = mId === 'research' ? (3 + (dir.slot % 2)) : 7;
    const needDryDockCash = mId === 'dry_dock' && dir.techLevel.Con >= 150 && !S().hasDryDock(dir);
    const isResearchSprint =
      !needDryDockCash && (
        (mId === 'research' && state.quarter >= researchPivotQ) ||
        (mId === 'shuttle' && state.quarter >= 8 && dir.cash > 50) ||
        (mId === 'dry_dock' && dir.cash + dir.savings >= 140 && dir.techLevel.Con < 150) ||
        (mId === 'mars_rescue' && (dir.techLevel.Con < 150 || dir.techLevel.Tra < 150 || dir.techLevel.Med < 150) && dir.cash > 240) ||
        (mId === 'lunar_base' && dir.cash > 180 && (dir.techLevel.Fab < 200 || dir.techLevel.Eng < 200 || dir.techLevel.Con < 150))
      );

    // 5. Handle Shuttles ON mode: place arrived cargo & schedule next quarter (no duplicate orders!)
    const primaryStation = dir.stations.find(s => s.kind === 'FreeForm' || s.kind === 'Modular');
    if (state.options.shuttles && primaryStation) {
      const order = Object.keys(dir.deliveredShuttleCargo).sort((a, b) => {
        const rank = id => (id === 'command' ? 0 : id === 'logistics' ? 1 : MOD_BY_ID()[id].category === 'Support' ? 2 : 3);
        return rank(a) - rank(b);
      });
      for (const modId of order) {
        const qty = dir.deliveredShuttleCargo[modId] || 0;
        for (let i = 0; i < qty; i++) {
          const def = MOD_BY_ID()[modId];
          const curRes = G().evaluateResources(primaryStation);
          const fitsBudget = def.category === 'Support' ||
            (curRes.lifeNet + def.life >= 0 && curRes.ggymNet + def.ggym >= 0 && curRes.powerNet + def.power >= 0);
          const initSt = fitsBudget ? (isResearchSprint ? 'Research' : 'Commerce') : 'Inactive';
          if (!tryPlace(state, dir, primaryStation, modId, initSt)) {
            break;
          }
        }
      }
      const res = G().evaluateResources(primaryStation);
      const wantQueue = [];
      if (!res.hasCommand && countInFlight(state, dir, 'command') === 0) wantQueue.push('command');
      if (!res.hasLogistics && countInFlight(state, dir, 'logistics') === 0) wantQueue.push('logistics');
      if (res.powerNet < 20 && countInFlight(state, dir, 'station_power') === 0) wantQueue.push('station_power');
      if (res.lifeNet < 4 && countInFlight(state, dir, 'life_b') === 0) wantQueue.push('life_b');
      if (res.ggymNet < 8 && countInFlight(state, dir, 'galley_gym') === 0) wantQueue.push('galley_gym');
      if (primaryStation.modules.length < 7 && countInFlight(state, dir, 'long_connector') === 0) wantQueue.push('long_connector');
      // Manifest affordable, power-safe labs right away so station earns cash on arrival!
      const pick = pickBestModuleToBuild(state, dir, isResearchSprint);
      if (pick && -pick.power <= Math.max(20, res.powerNet + 25)) wantQueue.push(pick.id);
      if (state.quarter === 0) wantQueue.push('pharmaceutic_lab', 'chemical_lab');
      for (const w of wantQueue) {
        if (dir.cash < S().getBuyCost(state, w) + 20) continue;
        // Try all available next-quarter flights (including SD/HLV Heavy 24t!)
        const def = MOD_BY_ID()[w];
        const fl = state.shuttleSchedule.find(f => f.launchQuarter === state.quarter + 1 && (f.capacityTons - f.usedTons) >= def.mass);
        if (fl) S().dispatchAction(state, { type: 'LOAD_SHUTTLE', directorId: dir.id, flightId: fl.flightId, defId: w });
      }
    } else if (primaryStation) {
      // Shuttles OFF: build directly onto LEO modular station
      ensureSupportFor(state, dir, primaryStation, null);

      if (primaryStation.modules.length <= 6 && dir.cash > 75) {
        tryPlace(state, dir, primaryStation, 'long_connector');
      }

      for (let step = 0; step < 3; step++) {
        const pick = pickBestModuleToBuild(state, dir, isResearchSprint);
        if (!pick) break;
        const cost = S().getBuyCost(state, pick.id);
        if (dir.cash < cost + (needDryDockCash ? 255 : 22)) break;

        ensureSupportFor(state, dir, primaryStation, pick);
        const res = G().evaluateResources(primaryStation);
        if (res.lifeNet + pick.life < 0 || res.ggymNet + pick.ggym < 0 || res.powerNet + pick.power < 0) break;

        if (!tryPlace(state, dir, primaryStation, pick.id, isResearchSprint ? 'Research' : 'Commerce')) {
          tryPlace(state, dir, primaryStation, 'long_connector') || tryPlace(state, dir, primaryStation, 'short_connector');
          tryPlace(state, dir, primaryStation, pick.id, isResearchSprint ? 'Research' : 'Commerce');
        }
      }
    }

    // 6. Toggle Commerce vs Research across modular stations (keep 1 in Commerce for upkeep during Research sprint!)
    const hasSciOrConst = dir.stations.some(s => {
      const c = G().evaluateStationClasses(s);
      return c.specs.includes('Sci Lab') || c.specs.includes('Const Base');
    });
    const prioSet = new Set(getPriorityActivities(state, dir));
    let keptForCash = 0;
    const minCashKeep = needDryDockCash ? 99 : (isResearchSprint ? (dir.cash > 35 ? 1 : 2) : 99);

    for (const st of dir.stations) {
      if (st.kind !== 'Modular') continue;
      for (const pm of st.modules) {
        const def = MOD_BY_ID()[pm.defId];
        if (!def || def.category !== 'CommerceResearch' || def.id === 'solar_collector') continue;
        const matchesPrio = def.activities.some(a => prioSet.has(a));
        let desired = 'Commerce';
        if (keptForCash < minCashKeep) {
          desired = 'Commerce';
          keptForCash++;
        } else if (isResearchSprint && (matchesPrio || mId === 'research' || mId === 'shuttle')) {
          desired = 'Research';
        } else if (!needDryDockCash && dir.cash > 160 && matchesPrio && state.quarter >= 2) {
          desired = 'Research';
        }
        if (pm.status !== desired) {
          S().dispatchAction(state, {
            type: 'SET_MODULE_STATUS', directorId: dir.id, stationId: st.id, moduleUid: pm.uid, status: desired
          });
          // Never allow activating a lab to brown-out the station!
          const checkR = G().evaluateResources(st);
          if (checkR.lifeNet < 0 || checkR.ggymNet < 0 || checkR.powerNet < 0) {
            S().dispatchAction(state, {
              type: 'SET_MODULE_STATUS', directorId: dir.id, stationId: st.id, moduleUid: pm.uid, status: 'Inactive'
            });
          }
        }
        S().dispatchAction(state, {
          type: 'SET_RESEARCH_GOAL',
          directorId: dir.id,
          defId: def.id,
          goal: hasSciOrConst ? 'Breakthrough' : 'Enhancement'
        });
      }
    }

    // 7. Mission-Specific Advanced Station Construction & Exploration!
    runAdvancedMissionAI(state, dir);

    // 8. Occasional Advertising in top commercial sector if wealthy
    if (state.options.ads && dir.cash > 240 && state.quarter >= 2 && state.directors.length > 1) {
      const topAct = [...window.EOS.ACTIVITIES].sort((a, b) => state.market[b.id].demandIndex - state.market[a.id].demandIndex)[0];
      if (topAct && (dir.advertising[topAct.id] || 0) < 100) {
        S().dispatchAction(state, { type: 'BUY_AD', directorId: dir.id, activityId: topAct.id, amount: 20 });
      }
    }

    // 9. Repay loan if cash allows, then deposit surplus into 7% savings
    if (dir.loan > 0 && dir.cash > 120) {
      const pay = S().round1(Math.min(dir.loan, dir.cash - 70));
      if (pay > 5) S().dispatchAction(state, { type: 'BANK_REPAY', directorId: dir.id, amount: pay });
    }
    if (dir.cash > 160 && dir.loan === 0) {
      const reserve = dir.cash >= 260 ? 255 : 100;
      const dep = S().round1(dir.cash - reserve);
      if (dep > 10) S().dispatchAction(state, { type: 'BANK_DEPOSIT', directorId: dir.id, amount: dep });
    }
  }

  function runAdvancedMissionAI(state, dir) {
    const mId = state.missionId;

    // A) Dry Dock construction (needed by Dry Dock, Mars Rescue, Lunar Base, Space Colony, Search Life)
    if (['dry_dock', 'mars_rescue', 'lunar_base', 'space_colony', 'search_life'].includes(mId)) {
      if (dir.techLevel.Con >= 150 && !S().hasDryDock(dir)) {
        let dd = dir.stations.find(s => s.kind === 'Advanced' && s.advancedClass === 'dry_dock');
        if (!dd) {
          let free = dir.stations.find(s => s.kind === 'FreeForm' && s.modules.length === 0);
          if (!free && dir.loan === 0 && dir.cash >= 250) {
            const cr = S().dispatchAction(state, { type: 'CREATE_STATION', directorId: dir.id });
            if (cr.ok) free = dir.stations.find(s => s.id === cr.stationId);
          }
          if (free) {
            const conv = S().dispatchAction(state, {
              type: 'CONVERT_STATION_CLASS', directorId: dir.id, stationId: free.id,
              targetKind: 'Advanced', advancedClass: 'dry_dock', orbitBodyId: 'earth'
            });
            if (conv.ok) dd = free;
          }
        }
        if (dd && !G().isAdvancedComplete(dd)) {
          S().dispatchAction(state, {
            type: 'DELIVER_CARGO', directorId: dir.id, stationId: dd.id, defId: 'cargo_dry_dock', all: true
          });
        }
      }
    }

    // B) Search For Life: Launch unmanned probes when a Com Base is online (or build Com Base & explore!)
    if (mId === 'search_life' && dir.cash > 60) {
      const targets = ['europa', 'titan', 'enceladus', 'mars', 'triton', 'ganymede', 'venus'];
      const surveyed = new Set(state.probes.filter(p => p.ownerId === dir.id).map(p => p.destBodyId));
      const com = S().getComBaseCoverage(dir);
      for (const bodyId of targets) {
        const body = window.EOS.BODY_BY_ID[bodyId];
        if (surveyed.has(bodyId)) continue;
        if (body.outer && !com.canReachOuter) continue;
        if (!body.outer && com.earthComBases === 0) continue;
        if (dir.cash > 40) {
          S().dispatchAction(state, { type: 'LAUNCH_PROBE', directorId: dir.id, destBodyId: bodyId });
          break;
        }
      }
    }

    // C) Mars Rescue / Lunar Base Cargoliner automation once Dry Dock + Propulsion + Cargo Tech unlocked
    if ((mId === 'mars_rescue' && S().hasDryDock(dir) && dir.techLevel.Tra >= 150 && dir.techLevel.Med >= 150) ||
        (mId === 'lunar_base' && S().hasDryDock(dir) && dir.techLevel.Tra >= 150 && dir.techLevel.Fab >= 200 && dir.techLevel.Eng >= 200)) {
      const destBody = mId === 'mars_rescue' ? 'mars' : 'moon';
      const targetClass = mId === 'mars_rescue' ? 'space_hospital' : 'settlement';
      const cargoList = mId === 'mars_rescue'
        ? Array(12).fill('cargo_space_hospital')
        : [...Array(4).fill('cargo_settlement_life'), ...Array(8).fill('cargo_settlement_power')];

      // Ensure target shell exists at destination
      let targetShell = dir.stations.find(s => s.kind === 'Advanced' && s.advancedClass === targetClass && s.orbitBodyId === destBody);
      if (!targetShell && dir.loan === 0 && dir.cash >= 250) {
        const cr = S().dispatchAction(state, { type: 'CREATE_STATION', directorId: dir.id });
        if (cr.ok) {
          S().dispatchAction(state, {
            type: 'CONVERT_STATION_CLASS', directorId: dir.id, stationId: cr.stationId,
            targetKind: 'Advanced', advancedClass: targetClass, orbitBodyId: destBody
          });
          targetShell = dir.stations.find(s => s.id === cr.stationId);
        }
      }

      // Build or operate a Cargoliner
      let liner = dir.stations.find(s => s.kind === 'Cargoliner');
      if (liner && !liner.transit && liner.orbitBodyId === destBody && targetShell) {
        for (const modId of Object.keys(window.EOS.ADVANCED_CLASSES[targetClass].cargo)) {
          S().dispatchAction(state, {
            type: 'DELIVER_CARGO', directorId: dir.id, stationId: targetShell.id,
            defId: modId, all: true, fromCargolinerId: liner.id
          });
        }
        // Return empty liner to Earth if still needed
        if (!G().isAdvancedComplete(targetShell) && liner.fuel >= S().computeFuelCost(destBody, 'earth')) {
          S().dispatchAction(state, { type: 'SET_STATION_DEST', directorId: dir.id, stationId: liner.id, destBodyId: 'earth' });
        }
      } else if (liner && !liner.transit && liner.orbitBodyId === 'earth') {
        // Reload & launch!
        S().dispatchAction(state, { type: 'CONVERT_STATION_CLASS', directorId: dir.id, stationId: liner.id, targetKind: 'Modular' });
      }

      // Look for an LEO modular station ready to become a Cargoliner
      if (targetShell && !G().isAdvancedComplete(targetShell) && !dir.stations.some(s => s.kind === 'Cargoliner' && s.transit)) {
        let loader = dir.stations.find(s => s.kind === 'Modular' && s.orbitBodyId === 'earth' && s.modules.some(m => m.defId === 'propulsion_unit'));
        if (!loader && dir.loan === 0 && dir.cash >= 260) {
          const cr = S().dispatchAction(state, { type: 'CREATE_STATION', directorId: dir.id });
          if (cr.ok) {
            loader = dir.stations.find(s => s.id === cr.stationId);
            ensureSupportFor(state, dir, loader, null);
            tryPlace(state, dir, loader, 'station_power');
            tryPlace(state, dir, loader, 'propulsion_unit');
          }
        }
        if (loader) {
          let loaded = 0;
          for (const cId of cargoList) {
            const need = (window.EOS.ADVANCED_CLASSES[targetClass].cargo[cId] || 0) - (targetShell.cargoDelivered[cId] || 0);
            const alreadyOnBoard = loader.modules.filter(m => m.defId === cId).length;
            if (alreadyOnBoard >= need) continue;
            if (dir.cash < S().getBuyCost(state, cId)) break;
            if (!tryPlace(state, dir, loader, cId)) {
              tryPlace(state, dir, loader, 'long_connector');
              if (!tryPlace(state, dir, loader, cId)) break;
            }
            loaded++;
            if (loaded >= 6) break;
          }
          if (loader.modules.some(m => MOD_BY_ID()[m.defId].category === 'Cargo')) {
            const conv = S().dispatchAction(state, {
              type: 'CONVERT_STATION_CLASS', directorId: dir.id, stationId: loader.id, targetKind: 'Cargoliner'
            });
            if (conv.ok) {
              S().dispatchAction(state, { type: 'SET_STATION_DEST', directorId: dir.id, stationId: loader.id, destBodyId: destBody });
            }
          }
        }
      }
    }
  }

  return { takeTurn };
})();
