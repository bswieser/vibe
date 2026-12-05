// E.O.S.: Earth Orbit Stations — 12x11 Station Grid, Rotation, Docking & Class Engine
window.EOS = window.EOS || {};

window.EOS.GRID_W = 12;
window.EOS.GRID_H = 11;

window.EOS.Grid = (function () {
  const DIRS = ['N', 'E', 'S', 'W'];
  const OPP = { N: 'S', S: 'N', E: 'W', W: 'E' };
  const DELTA = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };

  function rotateDir(dir, rot) {
    const steps = ((rot / 90) % 4 + 4) % 4;
    return DIRS[(DIRS.indexOf(dir) + steps) % 4];
  }

  // Rotate a local cell (lx, ly) inside (w, h) clockwise by rot (0, 90, 180, 270)
  function rotateCell(lx, ly, w, h, rot) {
    const r = ((rot % 360) + 360) % 360;
    if (r === 0) return { x: lx, y: ly, w, h };
    if (r === 90) return { x: h - 1 - ly, y: lx, w: h, h: w };
    if (r === 180) return { x: w - 1 - lx, y: h - 1 - ly, w, h };
    return { x: ly, y: w - 1 - lx, w: h, h: w };
  }

  function getRotatedFootprint(def, rot) {
    const { w, h, mask } = def.footprint;
    const cells = [];
    let rw = w, rh = h;
    for (let ly = 0; ly < h; ly++) {
      for (let lx = 0; lx < w; lx++) {
        if (mask && (!mask[ly] || !mask[ly][lx])) continue;
        const rc = rotateCell(lx, ly, w, h, rot);
        rw = rc.w; rh = rc.h;
        cells.push({ x: rc.x, y: rc.y });
      }
    }
    const ports = def.ports.map(p => {
      const rc = rotateCell(p.x, p.y, w, h, rot);
      return { x: rc.x, y: rc.y, dir: rotateDir(p.dir, rot) };
    });
    return { w: rw, h: rh, cells, ports };
  }

  function buildOccupancyMap(station) {
    const map = Array.from({ length: window.EOS.GRID_H }, () => Array(window.EOS.GRID_W).fill(null));
    const portSet = new Set();
    for (const pm of station.modules) {
      const def = window.EOS.MODULE_BY_ID[pm.defId];
      if (!def) continue;
      const fp = getRotatedFootprint(def, pm.rotation);
      for (const c of fp.cells) {
        const gx = pm.x + c.x, gy = pm.y + c.y;
        if (gx >= 0 && gx < window.EOS.GRID_W && gy >= 0 && gy < window.EOS.GRID_H) {
          map[gy][gx] = pm;
        }
      }
      for (const p of fp.ports) {
        const gx = pm.x + p.x, gy = pm.y + p.y;
        portSet.add(`${gx},${gy},${p.dir}`);
      }
    }
    return { map, portSet };
  }

  function validatePlacement(station, defId, gx, gy, rot) {
    const def = window.EOS.MODULE_BY_ID[defId];
    if (!def) return { ok: false, reason: 'Unknown module type.' };
    if (station.kind === 'Advanced') return { ok: false, reason: 'Advanced stations receive cargo via Deliver, not grid placement.' };
    if (station.kind === 'Cargoliner' && station.transit) return { ok: false, reason: 'Cannot modify a Cargoliner while in transit.' };

    const fp = getRotatedFootprint(def, rot);
    const { map, portSet } = buildOccupancyMap(station);

    // 1. Bounds & overlap check
    for (const c of fp.cells) {
      const tx = gx + c.x, ty = gy + c.y;
      if (tx < 0 || tx >= window.EOS.GRID_W || ty < 0 || ty >= window.EOS.GRID_H) {
        return { ok: false, reason: 'Module extends outside the 12x11 station grid.' };
      }
      if (map[ty][tx]) {
        return { ok: false, reason: 'Collides with an existing module.' };
      }
    }

    // 2. First module can be placed anywhere
    if (station.modules.length === 0) {
      return { ok: true, connections: [] };
    }

    // 3. Subsequent modules must align at least one opposite docking port
    const connections = [];
    for (const p of fp.ports) {
      const px = gx + p.x, py = gy + p.y;
      const [dx, dy] = DELTA[p.dir];
      const nx = px + dx, ny = py + dy;
      const needDir = OPP[p.dir];
      if (portSet.has(`${nx},${ny},${needDir}`)) {
        connections.push({ x: px, y: py, dir: p.dir, toX: nx, toY: ny });
      }
    }
    if (connections.length === 0) {
      return { ok: false, reason: 'Must dock to an open matching connection port (rotate with R).' };
    }
    return { ok: true, connections };
  }

  function canShiftStation(station, dx, dy) {
    if (station.modules.length === 0) return false;
    for (const pm of station.modules) {
      const def = window.EOS.MODULE_BY_ID[pm.defId];
      const fp = getRotatedFootprint(def, pm.rotation);
      for (const c of fp.cells) {
        const nx = pm.x + c.x + dx;
        const ny = pm.y + c.y + dy;
        if (nx < 0 || nx >= window.EOS.GRID_W || ny < 0 || ny >= window.EOS.GRID_H) {
          return false;
        }
      }
    }
    return true;
  }

  function shiftStation(station, dx, dy) {
    if (!canShiftStation(station, dx, dy)) return false;
    for (const pm of station.modules) {
      pm.x += dx;
      pm.y += dy;
    }
    return true;
  }

  // Compute Life, GGym, Power, Crew, and operational readiness
  function evaluateResources(station) {
    let lifeProd = 0, lifeUse = 0;
    let ggymProd = 0, ggymUse = 0;
    let powerProd = 0, powerUse = 0;
    let hasCommand = false, hasLogistics = false, hasPropulsion = false;
    let activeSupportCount = 0;

    for (const pm of station.modules) {
      if (pm.status === 'Inactive') continue;
      const def = window.EOS.MODULE_BY_ID[pm.defId];
      if (!def) continue;
      if (def.id === 'command') hasCommand = true;
      if (def.id === 'logistics') hasLogistics = true;
      if (def.id === 'propulsion_unit') hasPropulsion = true;
      if (def.category === 'Support') activeSupportCount++;

      // Cargo modules carried aboard a Cargoliner do not consume/provide station support while packed
      if (def.category === 'Cargo') continue;

      if (def.life > 0) lifeProd += def.life; else lifeUse += -def.life;
      if (def.ggym > 0) ggymProd += def.ggym; else ggymUse += -def.ggym;
      if (def.power > 0) powerProd += def.power; else powerUse += -def.power;
    }

    const lifeNet = lifeProd - lifeUse;
    const ggymNet = ggymProd - ggymUse;
    const powerNet = powerProd - powerUse;
    const operational = hasCommand && hasLogistics && lifeNet >= 0 && ggymNet >= 0 && powerNet >= 0;

    return {
      lifeProd, lifeUse, lifeNet,
      ggymProd, ggymUse, ggymNet,
      powerProd, powerUse, powerNet,
      crew: lifeUse,
      hasCommand, hasLogistics, hasPropulsion,
      activeSupportCount,
      operational
    };
  }

  // Determine Modular Station specializations (Appendix B)
  function evaluateStationClasses(station) {
    if (station.kind === 'Advanced') {
      const adv = window.EOS.ADVANCED_CLASSES[station.advancedClass];
      return {
        primary: adv ? adv.name : 'Advanced',
        specs: [],
        isClass1: false,
        complete: isAdvancedComplete(station)
      };
    }
    if (station.modules.length === 0) {
      return { primary: 'Free Form', specs: [], isClass1: false, complete: false };
    }

    const res = evaluateResources(station);
    const counts = { Sci: 0, Com: 0, Life: 0, ShuttlePort: 0, SpaceTug: 0, Con: 0 };

    for (const pm of station.modules) {
      if (pm.status === 'Inactive') continue;
      const def = window.EOS.MODULE_BY_ID[pm.defId];
      if (!def) continue;
      if (def.stationClass === 'Sci') counts.Sci++;
      if (def.stationClass === 'Com') counts.Com++;
      if (def.stationClass === 'Life') counts.Life++;
      if (def.stationClass === 'Con') counts.Con++;
      if (def.id === 'shuttle_port') counts.ShuttlePort++;
      if (def.id === 'space_tug') counts.SpaceTug++;
    }

    const specs = [];
    if (res.operational) {
      if (counts.Sci >= 7) specs.push('Sci Lab');
      if (counts.Com >= 7) specs.push('Com Base');
      if (counts.Life >= 7) specs.push('Life Sci');
      if (counts.ShuttlePort >= 3 || counts.SpaceTug >= 7) specs.push('Trans Base');
      if (counts.Con >= 7) specs.push('Const Base');
    }

    if (station.kind === 'Cargoliner') {
      return { primary: 'Cargoliner', specs, isClass1: specs.length >= 2, complete: res.operational && res.hasPropulsion, counts };
    }

    let primary = 'Free Form';
    if (res.hasCommand && res.hasLogistics) {
      if (specs.length >= 2) primary = 'Class 1';
      else if (specs.length === 1) primary = specs[0];
      else primary = 'Class 2';
    }
    return { primary, specs, isClass1: specs.length >= 2, complete: res.operational, counts };
  }

  function isAdvancedComplete(station) {
    if (station.kind !== 'Advanced' || !station.advancedClass) return false;
    const adv = window.EOS.ADVANCED_CLASSES[station.advancedClass];
    if (!adv) return false;
    for (const [modId, req] of Object.entries(adv.cargo)) {
      if ((station.cargoDelivered[modId] || 0) < req) return false;
    }
    if (adv.oreRequired > 0 && (station.processedOreDelivered || 0) < adv.oreRequired) return false;
    return true;
  }

  function getLoadedCargo(station) {
    const counts = {};
    for (const pm of station.modules) {
      const def = window.EOS.MODULE_BY_ID[pm.defId];
      if (def && def.category === 'Cargo') {
        counts[def.id] = (counts[def.id] || 0) + 1;
      }
    }
    return counts;
  }

  // Find a valid free (x, y, rot) slot for a module on a station (used by AI & quick-dock helper)
  function findFirstValidSlot(station, defId, preferCenter) {
    const rots = [0, 90, 180, 270];
    if (station.modules.length === 0) {
      return { x: 5, y: 5, rotation: 0 };
    }
    // Search outward from center (5,5) for compact, neat layouts
    const coords = [];
    for (let y = 0; y < window.EOS.GRID_H; y++) {
      for (let x = 0; x < window.EOS.GRID_W; x++) {
        coords.push({ x, y, d: Math.abs(x - 5.5) + Math.abs(y - 5) });
      }
    }
    if (preferCenter !== false) coords.sort((a, b) => a.d - b.d);

    for (const c of coords) {
      for (const r of rots) {
        const v = validatePlacement(station, defId, c.x, c.y, r);
        if (v.ok) return { x: c.x, y: c.y, rotation: r };
      }
    }
    return null;
  }

  return {
    DIRS, OPP, DELTA,
    rotateDir, rotateCell, getRotatedFootprint,
    buildOccupancyMap, validatePlacement,
    canShiftStation, shiftStation,
    evaluateResources, evaluateStationClasses,
    isAdvancedComplete, getLoadedCargo, findFirstValidSlot
  };
})();
