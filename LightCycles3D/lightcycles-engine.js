/**
 * @file LightCycles3D/lightcycles-engine.js
 * @description Pure zero-DOM simulation, lookahead flood-fill AI, raycast proximity sensors,
 * and low-poly 3D camera/projection math (with exact Sutherland–Hodgman near-plane clipping)
 * for TRON POV: Light Cycles 3D.
 */

export const ARENA_SIZE = 200; // World units: X in [0..200], Z in [0..200] (2x linear / 4x area!)
export const WALL_HEIGHT = 3.2;
export const BASE_SPEED = 24;
export const BOOST_SPEED = 40;
export const TURN_COOLDOWN = 0.065; // seconds minimum between turns
export const DEFAULT_COUNTDOWN_SEC = 3.0; // 3-2-1-GO launch orientation countdown

// Headings: 0 = North (-Z), 1 = East (+X), 2 = South (+Z), 3 = West (-X)
export const DIR_VEC = Object.freeze([
  { dx: 0, dz: -1, yaw: 0 },
  { dx: 1, dz: 0, yaw: Math.PI / 2 },
  { dx: 0, dz: 1, yaw: Math.PI },
  { dx: -1, dz: 0, yaw: -Math.PI / 2 },
]);

export const CYCLE_ROSTER = Object.freeze([
  { id: 0, name: 'USER-1',  color: '#00f0ff', fill: 'rgba(0, 240, 255, 0.34)', edge: '#7ef9ff', glow: '#00e5ff' },
  { id: 1, name: 'SARK',    color: '#ff3b30', fill: 'rgba(255, 59, 48, 0.34)',  edge: '#ff8a80', glow: '#ff2d20' },
  { id: 2, name: 'CLU',     color: '#ff9500', fill: 'rgba(255, 149, 0, 0.34)',  edge: '#ffd180', glow: '#ff9100' },
  { id: 3, name: 'YORI',    color: '#e84393', fill: 'rgba(232, 67, 147, 0.34)', edge: '#ff9ff3', glow: '#ff2e93' },
  { id: 4, name: 'RAM',     color: '#32ff7e', fill: 'rgba(50, 255, 126, 0.34)', edge: '#a3ffcb', glow: '#00e676' },
  { id: 5, name: 'BIT',     color: '#ffd32a', fill: 'rgba(255, 211, 42, 0.34)', edge: '#fff2a6', glow: '#ffea00' },
]);

export const ARENA_PRESETS = Object.freeze([
  {
    id: 'open-grid',
    name: 'The Grid (Classic 1982)',
    desc: 'Vast 200×200 unobstructed 1982 Tron Light Cycle arena.',
    obstacles: [],
  },
  {
    id: 'four-pillars',
    name: 'Four Monoliths',
    desc: 'Four towering obsidian monoliths creating sweeping urban canyons.',
    obstacles: [
      { x1: 48, z1: 48, x2: 68, z2: 68, h: 18 },
      { x1: 132, z1: 48, x2: 152, z2: 68, h: 18 },
      { x1: 48, z1: 132, x2: 68, z2: 152, h: 18 },
      { x1: 132, z1: 132, x2: 152, z2: 152, h: 18 },
    ],
  },
  {
    id: 'cross-sector',
    name: 'Cross Sector',
    desc: 'Segmented neon barriers forcing razor-sharp lane snaps.',
    obstacles: [
      { x1: 94, z1: 56, x2: 106, z2: 82, h: 10 },
      { x1: 94, z1: 118, x2: 106, z2: 144, h: 10 },
      { x1: 56, z1: 94, x2: 82, z2: 106, h: 10 },
      { x1: 118, z1: 94, x2: 144, z2: 106, h: 10 },
    ],
  },
  {
    id: 'mcp-vault',
    name: 'MCP Vault',
    desc: 'Central citadel monolith with four perimeter choke corridors.',
    obstacles: [
      { x1: 86, z1: 86, x2: 114, z2: 114, h: 24 },
      { x1: 28, z1: 28, x2: 40, z2: 40, h: 13 },
      { x1: 160, z1: 28, x2: 172, z2: 40, h: 13 },
      { x1: 28, z1: 160, x2: 40, z2: 172, h: 13 },
      { x1: 160, z1: 160, x2: 172, z2: 172, h: 13 },
    ],
  },
]);

export function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

export function createRng(seed = 1982) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getPresetById(id) {
  return ARENA_PRESETS.find((p) => p.id === id) || ARENA_PRESETS[0];
}

// ============================================================================
// Exact 2D Swept Segment & Ray Intersection Helpers
// ============================================================================

/**
 * Checks whether axis-aligned or arbitrary segment AB intersects segment CD.
 */
export function segmentsIntersect(ax, az, bx, bz, cx, cz, dx, dz, pad = 0.12) {
  // Fast AABB reject with small collision padding
  const minA_x = Math.min(ax, bx) - pad;
  const maxA_x = Math.max(ax, bx) + pad;
  const minA_z = Math.min(az, bz) - pad;
  const maxA_z = Math.max(az, bz) + pad;
  const minC_x = Math.min(cx, dx);
  const maxC_x = Math.max(cx, dx);
  const minC_z = Math.min(cz, dz);
  const maxC_z = Math.max(cz, dz);
  if (maxA_x < minC_x || minA_x > maxC_x || maxA_z < minC_z || minA_z > maxC_z) {
    return false;
  }

  // Exact distance between axis-aligned motion segment and axis-aligned wall segment
  // Since both are axis-aligned in Tron Light Cycles, padded AABB overlap IS exact intersection!
  return true;
}

export function pointInObstacle(x, z, obs, pad = 0.45) {
  return x >= obs.x1 - pad && x <= obs.x2 + pad && z >= obs.z1 - pad && z <= obs.z2 + pad;
}

/**
 * Casts an axis-aligned ray from (ox, oz) along direction (dx, dz) and returns
 * distance to the nearest obstacle, arena boundary, or active jet-wall.
 */
export function raycastDistance(ox, oz, dirIdx, maxDist, obstacles, cycles, ignoreCycleId = -1) {
  const { dx, dz } = DIR_VEC[dirIdx];
  let best = maxDist;

  // 1. Arena boundaries
  if (dx > 0) best = Math.min(best, Math.max(0, ARENA_SIZE - ox));
  else if (dx < 0) best = Math.min(best, Math.max(0, ox));
  else if (dz > 0) best = Math.min(best, Math.max(0, ARENA_SIZE - oz));
  else if (dz < 0) best = Math.min(best, Math.max(0, oz));

  // 2. Monolith AABBs
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (dx > 0 && oz >= o.z1 - 0.4 && oz <= o.z2 + 0.4 && o.x1 >= ox) {
      best = Math.min(best, o.x1 - ox);
    } else if (dx < 0 && oz >= o.z1 - 0.4 && oz <= o.z2 + 0.4 && o.x2 <= ox) {
      best = Math.min(best, ox - o.x2);
    } else if (dz > 0 && ox >= o.x1 - 0.4 && ox <= o.x2 + 0.4 && o.z1 >= oz) {
      best = Math.min(best, o.z1 - oz);
    } else if (dz < 0 && ox >= o.x1 - 0.4 && ox <= o.x2 + 0.4 && o.z2 <= oz) {
      best = Math.min(best, oz - o.z2);
    }
  }

  // 3. Active jet-wall segments
  for (let c = 0; c < cycles.length; c++) {
    const cyc = cycles[c];
    if (cyc.wallScale <= 0.05) continue;
    const segs = cyc.segments;
    const limit = cyc.id === ignoreCycleId ? Math.max(0, segs.length - 1) : segs.length;
    for (let s = 0; s < limit; s++) {
      const seg = segs[s];
      const minX = Math.min(seg.x1, seg.x2);
      const maxX = Math.max(seg.x1, seg.x2);
      const minZ = Math.min(seg.z1, seg.z2);
      const maxZ = Math.max(seg.z1, seg.z2);

      if (dx > 0 && oz >= minZ - 0.45 && oz <= maxZ + 0.45 && minX > ox + 0.15) {
        best = Math.min(best, minX - ox);
      } else if (dx < 0 && oz >= minZ - 0.45 && oz <= maxZ + 0.45 && maxX < ox - 0.15) {
        best = Math.min(best, ox - maxX);
      } else if (dz > 0 && ox >= minX - 0.45 && ox <= maxX + 0.45 && minZ > oz + 0.15) {
        best = Math.min(best, minZ - oz);
      } else if (dz < 0 && ox >= minX - 0.45 && ox <= maxX + 0.45 && maxZ < oz - 0.15) {
        best = Math.min(best, oz - maxZ);
      }
    }
  }

  return Math.max(0, best);
}

// ============================================================================
// Pure-JS 3D Camera Basis, Near-Plane Clipping & Projection
// ============================================================================

export function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(a, b, t) {
  const diff = normalizeAngle(b - a);
  return a + diff * clamp(t, 0, 1);
}

/**
 * Builds an orthonormal 3D camera basis (right, up, forward) from eye, target, and roll.
 */
export function buildCameraBasis(eye, target, roll = 0) {
  let fx = target.x - eye.x;
  let fy = target.y - eye.y;
  let fz = target.z - eye.z;
  const fLen = Math.hypot(fx, fy, fz) || 1;
  fx /= fLen; fy /= fLen; fz /= fLen;

  // World up = (0, 1, 0); right = normalize(forward x worldUp) -> actually right = cross(forward, up) or cross(up, forward)
  // Using right-handed screen space where +X is right, +Y is up, +Z is forward into screen:
  // forward = (fx, fy, fz). right = normalize(worldUp x forward)? Let's verify:
  // If forward = (0, 0, -1) (North), we want right = (+1, 0, 0) (East)!
  // cross((0,0,-1), (0,1,0)) = (0*0 - (-1)*1, (-1)*0 - 0*0, 0*1 - 0*0) = (+1, 0, 0)! Exact!
  let rx = fy * 0 - fz * 1;
  let ry = fz * 0 - fx * 0;
  let rz = fx * 1 - fy * 0;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen; ry /= rLen; rz /= rLen;

  // True up = right x forward -> cross((1,0,0), (0,0,-1)) = (0, 1, 0)! Exact!
  let ux = ry * fz - rz * fy;
  let uy = rz * fx - rx * fz;
  let uz = rx * fy - ry * fx;

  // Apply cockpit roll around forward axis
  if (Math.abs(roll) > 1e-5) {
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const nrx = rx * cr + ux * sr;
    const nry = ry * cr + uy * sr;
    const nrz = rz * cr + uz * sr;
    const nux = ux * cr - rx * sr;
    const nuy = uy * cr - ry * sr;
    const nuz = uz * cr - rz * sr;
    rx = nrx; ry = nry; rz = nrz;
    ux = nux; uy = nuy; uz = nuz;
  }

  return {
    eye,
    right: { x: rx, y: ry, z: rz },
    up: { x: ux, y: uy, z: uz },
    forward: { x: fx, y: fy, z: fz },
  };
}

export function worldToCamera(pt, basis) {
  const dx = pt.x - basis.eye.x;
  const dy = pt.y - basis.eye.y;
  const dz = pt.z - basis.eye.z;
  return {
    x: dx * basis.right.x + dy * basis.right.y + dz * basis.right.z,
    y: dx * basis.up.x + dy * basis.up.y + dz * basis.up.z,
    z: dx * basis.forward.x + dy * basis.forward.y + dz * basis.forward.z,
  };
}

/**
 * Exact Sutherland–Hodgman clipping of a 3D camera-space polygon against z >= zNear.
 * Guarantees zero wrap-around / division-by-zero glitches when light-walls pass inches from POV!
 */
export function clipPolyNearPlane(camPts, zNear = 0.35) {
  const out = [];
  const n = camPts.length;
  if (n === 0) return out;

  for (let i = 0; i < n; i++) {
    const cur = camPts[i];
    const nxt = camPts[(i + 1) % n];
    const curIn = cur.z >= zNear;
    const nxtIn = nxt.z >= zNear;

    if (curIn) out.push(cur);
    if (curIn !== nxtIn) {
      const t = (zNear - cur.z) / (nxt.z - cur.z);
      out.push({
        x: cur.x + (nxt.x - cur.x) * t,
        y: cur.y + (nxt.y - cur.y) * t,
        z: zNear,
      });
    }
  }
  return out;
}

export function projectCamPoint(camPt, width, height, fovDeg = 72) {
  const focal = (height * 0.5) / Math.tan((fovDeg * Math.PI) / 360);
  const invZ = focal / camPt.z;
  return {
    sx: width * 0.5 + camPt.x * invZ,
    sy: height * 0.5 - camPt.y * invZ,
    z: camPt.z,
  };
}

// ============================================================================
// 3-Mode Camera Rig (1st-Person POV, 3rd-Person Chase, Panning Action Drone)
// ============================================================================

export class CameraRig {
  constructor() {
    this.mode = 'pov'; // 'pov' | 'chase' | 'drone'
    this.eye = { x: 50, y: 1.5, z: 80 };
    this.target = { x: 50, y: 1.2, z: 60 };
    this.yaw = 0;
    this.roll = 0;
    this.fov = 74;
    this.droneAngle = 0.65;
    this.droneManualOffset = 0;
    this.droneFocus = { x: 50, z: 50 };
    this.shake = 0;
  }

  setMode(mode) {
    if (mode === 'pov' || mode === 'chase' || mode === 'drone') {
      this.mode = mode;
    }
  }

  cycleMode() {
    const order = ['pov', 'chase', 'drone'];
    this.mode = order[(order.indexOf(this.mode) + 1) % order.length];
    return this.mode;
  }

  orbitDrone(deltaRad) {
    this.droneManualOffset += deltaRad;
  }

  triggerShake(amount = 0.6) {
    this.shake = Math.max(this.shake, amount);
  }

  snapToCycle(cycle) {
    if (!cycle) return;
    const dir = DIR_VEC[cycle.dir];
    this.yaw = dir.yaw;
    this.roll = 0;
    this.eye = { x: cycle.x, y: 1.45, z: cycle.z };
    this.target = { x: cycle.x + dir.dx * 16, y: 1.2, z: cycle.z + dir.dz * 16 };
    this.droneFocus = { x: cycle.x, z: cycle.z };
  }

  update(dt, engine, focusCycle) {
    this.shake = Math.max(0, this.shake - dt * 1.9);

    // Pick best active target if focusCycle is dead
    let targetCycle = focusCycle && focusCycle.alive ? focusCycle : engine.cycles.find((c) => c.alive) || focusCycle;
    const effectiveMode = !focusCycle || (!focusCycle.alive && this.mode === 'pov') ? 'drone' : this.mode;

    if (effectiveMode === 'pov' && targetCycle) {
      const targetYaw = DIR_VEC[targetCycle.dir].yaw;
      const yawDiff = normalizeAngle(targetYaw - this.yaw);
      this.yaw = lerpAngle(this.yaw, targetYaw, 1 - Math.exp(-16 * dt));
      const targetRoll = clamp(-yawDiff * 0.28, -0.22, 0.22);
      this.roll += (targetRoll - this.roll) * (1 - Math.exp(-12 * dt));

      const targetFov = targetCycle.boosting ? 84 : 74;
      this.fov += (targetFov - this.fov) * (1 - Math.exp(-10 * dt));

      const fx = Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      this.eye = {
        x: targetCycle.x + fx * 0.45,
        y: 1.48,
        z: targetCycle.z + fz * 0.45,
      };
      this.target = {
        x: this.eye.x + fx * 20,
        y: 1.28,
        z: this.eye.z + fz * 20,
      };
    } else if (effectiveMode === 'chase' && targetCycle) {
      const targetYaw = DIR_VEC[targetCycle.dir].yaw;
      const yawDiff = normalizeAngle(targetYaw - this.yaw);
      this.yaw = lerpAngle(this.yaw, targetYaw, 1 - Math.exp(-9 * dt));
      const targetRoll = clamp(-yawDiff * 0.16, -0.14, 0.14);
      this.roll += (targetRoll - this.roll) * (1 - Math.exp(-10 * dt));

      const targetFov = targetCycle.boosting ? 76 : 68;
      this.fov += (targetFov - this.fov) * (1 - Math.exp(-8 * dt));

      const fx = Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      const dist = targetCycle.boosting ? 11.2 : 9.4;
      const desiredEye = {
        x: targetCycle.x - fx * dist,
        y: 4.9,
        z: targetCycle.z - fz * dist,
      };
      const k = 1 - Math.exp(-12 * dt);
      this.eye.x += (desiredEye.x - this.eye.x) * k;
      this.eye.y += (desiredEye.y - this.eye.y) * k;
      this.eye.z += (desiredEye.z - this.eye.z) * k;

      this.target = {
        x: targetCycle.x + fx * 8,
        y: 1.4,
        z: targetCycle.z + fz * 8,
      };
    } else {
      // Panning Action Drone Cam: smoothly orbits centroid of active cycles (weighted toward leader/player)
      this.droneAngle += dt * 0.26;
      this.roll += (0 - this.roll) * (1 - Math.exp(-6 * dt));
      this.fov += (62 - this.fov) * (1 - Math.exp(-6 * dt));

      const alive = engine.cycles.filter((c) => c.alive);
      let cx = ARENA_SIZE * 0.5;
      let cz = ARENA_SIZE * 0.5;
      if (alive.length > 0) {
        cx = alive.reduce((s, c) => s + c.x, 0) / alive.length;
        cz = alive.reduce((s, c) => s + c.z, 0) / alive.length;
        // Blend slightly toward arena center so the whole grid stays framed heroically
        cx = cx * 0.65 + ARENA_SIZE * 0.5 * 0.35;
        cz = cz * 0.65 + ARENA_SIZE * 0.5 * 0.35;
      }
      const fk = 1 - Math.exp(-3.2 * dt);
      this.droneFocus.x += (cx - this.droneFocus.x) * fk;
      this.droneFocus.z += (cz - this.droneFocus.z) * fk;

      const ang = this.droneAngle + this.droneManualOffset;
      const radius = 66;
      const desiredEye = {
        x: this.droneFocus.x + Math.cos(ang) * radius,
        y: 42 + Math.sin(ang * 1.5) * 5.0,
        z: this.droneFocus.z + Math.sin(ang) * radius,
      };
      const ek = 1 - Math.exp(-4.5 * dt);
      this.eye.x += (desiredEye.x - this.eye.x) * ek;
      this.eye.y += (desiredEye.y - this.eye.y) * ek;
      this.eye.z += (desiredEye.z - this.eye.z) * ek;
      this.target = { x: this.droneFocus.x, y: 1.2, z: this.droneFocus.z };
    }

    // Apply subtle impact shake
    let eyeOut = { ...this.eye };
    if (this.shake > 0.01) {
      const s = this.shake * 0.45;
      eyeOut.x += Math.sin(engine.time * 75) * s;
      eyeOut.y += Math.cos(engine.time * 63) * s;
    }

    return {
      mode: effectiveMode,
      basis: buildCameraBasis(eyeOut, this.target, this.roll),
      fov: this.fov,
    };
  }
}

// ============================================================================
// Core Light Cycles 3D Simulation Engine
// ============================================================================

export class LightCyclesEngine {
  /**
   * @param {object} [options]
   * @param {string} [options.preset='open-grid']
   * @param {number} [options.aiCount=3] 1..5 AI rivals
   * @param {boolean} [options.spectator=false] AI-only drone showdown
   * @param {number} [options.seed=1982]
   */
  constructor(options = {}) {
    this.presetId = options.preset ?? 'open-grid';
    this.aiCount = clamp(Math.floor(options.aiCount ?? 3), 1, 5);
    this.spectator = Boolean(options.spectator);
    this.seed = options.seed ?? 1982;
    this.rng = createRng(this.seed);

    this.scores = new Array(CYCLE_ROSTER.length).fill(0);
    this.round = 0;
    this.events = [];
    this.startRound({ countdown: options.countdown ?? DEFAULT_COUNTDOWN_SEC });
  }

  startRound(opts = {}) {
    if (opts.preset) this.presetId = opts.preset;
    if (opts.aiCount !== undefined) this.aiCount = clamp(Math.floor(opts.aiCount), 1, 5);
    if (opts.spectator !== undefined) this.spectator = Boolean(opts.spectator);
    if (opts.resetScores) {
      this.scores.fill(0);
      this.round = 0;
    }
    if (opts.seed !== undefined) {
      this.seed = opts.seed;
      this.rng = createRng(this.seed);
    }

    this.round += 1;
    this.preset = getPresetById(this.presetId);
    this.obstacles = this.preset.obstacles.map((o) => ({ ...o }));
    this.time = 0;
    this.countdown = Math.max(0, opts.countdown ?? (this.spectator ? 0 : DEFAULT_COUNTDOWN_SEC));
    this._lastCountdownInt = Math.ceil(this.countdown);
    this.paused = false;
    this.roundOver = false;
    this.winnerId = null;
    this.roundEndReason = '';
    this.particles = [];
    this.killFeed = [];
    this.events = [];

    const totalCycles = Math.min(CYCLE_ROSTER.length, 1 + this.aiCount);
    // Symmetric spacious 200x200 starting positions with generous forward orientation runways
    const spawns = [
      { x: 100, z: 174, dir: 0 }, // South facing North (USER-1)
      { x: 100, z: 26,  dir: 2 }, // North facing South
      { x: 26,  z: 100, dir: 1 }, // West facing East
      { x: 174, z: 100, dir: 3 }, // East facing West
      { x: 48,  z: 174, dir: 0 }, // SW facing North
      { x: 152, z: 26,  dir: 2 }, // NE facing South
    ];

    this.cycles = [];
    for (let i = 0; i < totalCycles; i++) {
      const meta = CYCLE_ROSTER[i];
      const sp = spawns[i];
      const isHuman = i === 0 && !this.spectator;
      this.cycles.push({
        id: meta.id,
        name: isHuman ? 'USER-1' : meta.name,
        color: meta.color,
        fill: meta.fill,
        edge: meta.edge,
        glow: meta.glow,
        isHuman,
        x: sp.x,
        z: sp.z,
        dir: sp.dir,
        speed: BASE_SPEED,
        alive: true,
        boosting: false,
        boostRequested: false,
        boostEnergy: 100,
        wallGrinding: false,
        turnCooldown: 0,
        turnQueue: [],
        aiThinkTimer: 0.08 + i * 0.03,
        wallScale: 1.0, // shrinks to 0 after derez!
        segments: [{ x1: sp.x, z1: sp.z, x2: sp.x, z2: sp.z }],
        kills: 0,
        survivalTime: 0,
      });
    }
  }

  getPlayerCycle() {
    return this.cycles[0] || null;
  }

  consumeEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  /**
   * Queues a 90° relative turn (-1 = Left, +1 = Right) for cycleId.
   */
  queueTurn(cycleId, turnDelta) {
    const cyc = this.cycles.find((c) => c.id === cycleId);
    if (!cyc || !cyc.alive) return false;
    const d = turnDelta < 0 ? -1 : 1;
    if (cyc.turnQueue.length < 2) {
      cyc.turnQueue.push(d);
    }
    return true;
  }

  setBoost(cycleId, active) {
    const cyc = this.cycles.find((c) => c.id === cycleId);
    if (!cyc) return;
    cyc.boostRequested = Boolean(active);
  }

  skipCountdown() {
    if (this.countdown > 0) {
      this.countdown = 0;
      this._lastCountdownInt = 0;
      this.events.push({ type: 'launch' });
    }
  }

  /**
   * Returns Left, Ahead, and Right raycast clearances (in world units, 0..60) for HUD & AI.
   */
  getProximitySensors(cyc) {
    if (!cyc) return { left: 60, ahead: 60, right: 60 };
    const leftDir = (cyc.dir + 3) % 4;
    const rightDir = (cyc.dir + 1) % 4;
    return {
      left: raycastDistance(cyc.x, cyc.z, leftDir, 60, this.obstacles, this.cycles, cyc.id),
      ahead: raycastDistance(cyc.x, cyc.z, cyc.dir, 60, this.obstacles, this.cycles, cyc.id),
      right: raycastDistance(cyc.x, cyc.z, rightDir, 60, this.obstacles, this.cycles, cyc.id),
    };
  }

  _executeTurn(cyc, turnDelta) {
    cyc.dir = (cyc.dir + (turnDelta < 0 ? 3 : 1)) % 4;
    cyc.turnCooldown = TURN_COOLDOWN;
    // Start a fresh jet-wall segment anchored at the corner vertex
    cyc.segments.push({ x1: cyc.x, z1: cyc.z, x2: cyc.x, z2: cyc.z });
    this.events.push({ type: 'turn', cycleId: cyc.id, dir: cyc.dir });
  }

  _derezCycle(cyc, killerId = null, reason = 'wall') {
    if (!cyc.alive) return;
    cyc.alive = false;
    cyc.boosting = false;
    cyc.wallGrinding = false;

    let killerName = null;
    if (killerId !== null && killerId !== cyc.id) {
      const killer = this.cycles.find((c) => c.id === killerId);
      if (killer) {
        killer.kills += 1;
        this.scores[killer.id] += 100;
        killerName = killer.name;
      }
    }

    const msg = killerName
      ? `${killerName} derezzed ${cyc.name}!`
      : `${cyc.name} derezzed into ${reason}.`;
    this.killFeed.unshift({ time: this.time, text: msg, color: cyc.color });
    if (this.killFeed.length > 6) this.killFeed.pop();

    this.events.push({ type: 'derez', cycleId: cyc.id, killerId, text: msg });

    // Burst 26 glowing low-poly derez shards in 3D space
    for (let i = 0; i < 26; i++) {
      const ang = this.rng() * Math.PI * 2;
      const spd = 6 + this.rng() * 18;
      this.particles.push({
        x: cyc.x,
        y: 0.6 + this.rng() * 1.6,
        z: cyc.z,
        vx: Math.cos(ang) * spd,
        vy: 4 + this.rng() * 12,
        vz: Math.sin(ang) * spd,
        size: 0.35 + this.rng() * 0.55,
        color: cyc.color,
        life: 0.75 + this.rng() * 0.65,
        maxLife: 1.4,
      });
    }
  }

  _checkCollision(cyc, prevX, prevZ, nextX, nextZ) {
    // 1. Arena bounds
    const margin = 0.6;
    if (nextX < margin || nextX > ARENA_SIZE - margin || nextZ < margin || nextZ > ARENA_SIZE - margin) {
      return { hit: true, killerId: null, reason: 'perimeter wall' };
    }

    // 2. Monolith obstacles
    for (let i = 0; i < this.obstacles.length; i++) {
      if (pointInObstacle(nextX, nextZ, this.obstacles[i], 0.5)) {
        return { hit: true, killerId: null, reason: 'monolith' };
      }
    }

    // 3. All active jet-wall segments
    for (let c = 0; c < this.cycles.length; c++) {
      const other = this.cycles[c];
      if (other.wallScale <= 0.15) continue;
      const segs = other.segments;
      // Ignore own current trailing segment AND previous corner stub within 1.2u
      const limit = other.id === cyc.id ? Math.max(0, segs.length - 2) : segs.length;
      for (let s = 0; s < limit; s++) {
        const seg = segs[s];
        // For enemy cycles, also skip tiny newborn tip right under their nose
        if (other.id !== cyc.id && s === segs.length - 1) {
          const tipLen = Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1);
          if (tipLen < 0.3) continue;
        }
        if (segmentsIntersect(prevX, prevZ, nextX, nextZ, seg.x1, seg.z1, seg.x2, seg.z2, 0.36)) {
          return {
            hit: true,
            killerId: other.id === cyc.id ? null : other.id,
            reason: other.id === cyc.id ? 'own jet-wall' : `${other.name}'s jet-wall`,
          };
        }
      }
    }

    return { hit: false };
  }

  /**
   * Coarse-grid flood-fill reachable open area from a probe point (used by AI to avoid traps).
   */
  _floodOpenSpace(startX, startZ, maxCells = 48) {
    const CELL = 6;
    const N = Math.floor(ARENA_SIZE / CELL); // 33x33 coarse grid across 200x200 arena
    const sx = clamp(Math.floor(startX / CELL), 0, N - 1);
    const sz = clamp(Math.floor(startZ / CELL), 0, N - 1);

    const blocked = new Uint8Array(N * N);
    // Mark obstacles
    for (const o of this.obstacles) {
      const x0 = clamp(Math.floor(o.x1 / CELL), 0, N - 1);
      const x1 = clamp(Math.floor(o.x2 / CELL), 0, N - 1);
      const z0 = clamp(Math.floor(o.z1 / CELL), 0, N - 1);
      const z1 = clamp(Math.floor(o.z2 / CELL), 0, N - 1);
      for (let gz = z0; gz <= z1; gz++) {
        for (let gx = x0; gx <= x1; gx++) blocked[gz * N + gx] = 1;
      }
    }
    // Mark active jet-wall segments
    for (const cyc of this.cycles) {
      if (cyc.wallScale <= 0.15) continue;
      for (const seg of cyc.segments) {
        const x0 = clamp(Math.floor(Math.min(seg.x1, seg.x2) / CELL), 0, N - 1);
        const x1 = clamp(Math.floor(Math.max(seg.x1, seg.x2) / CELL), 0, N - 1);
        const z0 = clamp(Math.floor(Math.min(seg.z1, seg.z2) / CELL), 0, N - 1);
        const z1 = clamp(Math.floor(Math.max(seg.z1, seg.z2) / CELL), 0, N - 1);
        for (let gz = z0; gz <= z1; gz++) {
          for (let gx = x0; gx <= x1; gx++) blocked[gz * N + gx] = 1;
        }
      }
    }

    const visited = new Uint8Array(N * N);
    const queue = [sz * N + sx];
    visited[sz * N + sx] = 1;
    let count = 0;

    while (queue.length > 0 && count < maxCells) {
      const idx = queue.shift();
      count++;
      const gx = idx % N;
      const gz = (idx / N) | 0;
      const nbs = [
        gx > 0 ? idx - 1 : -1,
        gx < N - 1 ? idx + 1 : -1,
        gz > 0 ? idx - N : -1,
        gz < N - 1 ? idx + N : -1,
      ];
      for (let k = 0; k < 4; k++) {
        const ni = nbs[k];
        if (ni >= 0 && !visited[ni] && !blocked[ni]) {
          visited[ni] = 1;
          queue.push(ni);
        }
      }
    }
    return count;
  }

  _updateAI(cyc, dt) {
    cyc.aiThinkTimer -= dt;
    const sens = this.getProximitySensors(cyc);
    const urgent = sens.ahead < 7.5;
    if (!urgent && cyc.aiThinkTimer > 0) return;
    cyc.aiThinkTimer = urgent ? 0.04 : 0.14 + this.rng() * 0.14;

    const options = [
      { turn: 0,  dir: cyc.dir,            clear: sens.ahead },
      { turn: -1, dir: (cyc.dir + 3) % 4,  clear: sens.left },
      { turn: 1,  dir: (cyc.dir + 1) % 4,  clear: sens.right },
    ];

    let bestTurn = 0;
    let bestScore = -Infinity;
    for (const opt of options) {
      if (opt.clear < 2.2) {
        const s = -1000 + opt.clear * 10;
        if (s > bestScore) { bestScore = s; bestTurn = opt.turn; }
        continue;
      }
      const dv = DIR_VEC[opt.dir];
      const probeDist = Math.min(opt.clear * 0.55, 8);
      const px = clamp(cyc.x + dv.dx * probeDist, 2, ARENA_SIZE - 2);
      const pz = clamp(cyc.z + dv.dz * probeDist, 2, ARENA_SIZE - 2);
      const openArea = this._floodOpenSpace(px, pz, 36);

      // Keep straight slightly preferred when safe so AI draws clean Tron corridors
      let score = opt.clear * 3.1 + openArea * 3.4 + (opt.turn === 0 && opt.clear > 10 ? 18 : 0);
      // Slight aggression toward nearest living rival to cut across their path
      const rival = this.cycles.find((o) => o.alive && o.id !== cyc.id);
      if (rival && opt.clear > 12) {
        const dBefore = Math.hypot(rival.x - cyc.x, rival.z - cyc.z);
        const dAfter = Math.hypot(rival.x - px, rival.z - pz);
        if (dAfter < dBefore && dBefore < 45) score += 8;
      }
      score += (this.rng() - 0.5) * 4;
      if (score > bestScore) {
        bestScore = score;
        bestTurn = opt.turn;
      }
    }

    if (bestTurn !== 0 && cyc.turnCooldown <= 0) {
      this._executeTurn(cyc, bestTurn);
    }

    // Smart AI boost when clear runway ahead & good capacitor
    cyc.boostRequested = sens.ahead > 22 && cyc.boostEnergy > 45 && this.rng() < 0.35;
  }

  /**
   * Advances the entire Light Cycles 3D world by `dt` seconds.
   */
  step(dt) {
    const safeDt = clamp(dt, 0, 0.05);
    if (this.paused) return;

    this.time += safeDt;

    // 1. Update derez shrapnel particles & dissolving dead jet-walls
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= safeDt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 24 * safeDt;
      p.x += p.vx * safeDt;
      p.y = Math.max(0.05, p.y + p.vy * safeDt);
      p.z += p.vz * safeDt;
      if (p.y <= 0.06 && p.vy < 0) p.vy *= -0.45;
    }

    for (const cyc of this.cycles) {
      if (!cyc.alive && cyc.wallScale > 0) {
        cyc.wallScale = Math.max(0, cyc.wallScale - safeDt / 1.4);
      }
    }

    if (this.roundOver) return;

    // 1b. Launch Orientation Countdown (cycles idle on starting grid until 3-2-1-GO completes!)
    if (this.countdown > 0) {
      this.countdown = Math.max(0, this.countdown - safeDt);
      const curInt = Math.ceil(this.countdown);
      if (curInt < this._lastCountdownInt) {
        this._lastCountdownInt = curInt;
        if (curInt > 0) {
          this.events.push({ type: 'countdown_tick', value: curInt });
        } else {
          this.events.push({ type: 'launch' });
        }
      }
      return;
    }

    // 2. Process turns, boost, wall-grinding, movement & collisions for living cycles
    const prevPositions = new Map();
    for (const cyc of this.cycles) {
      if (!cyc.alive) continue;
      cyc.survivalTime += safeDt;
      cyc.turnCooldown = Math.max(0, cyc.turnCooldown - safeDt);

      if (cyc.isHuman) {
        if (cyc.turnQueue.length > 0 && cyc.turnCooldown <= 0) {
          this._executeTurn(cyc, cyc.turnQueue.shift());
        }
      } else {
        this._updateAI(cyc, safeDt);
      }

      // Check flank wall-grinding proximity (< 4.5 units beside a wall)
      const sens = this.getProximitySensors(cyc);
      cyc.wallGrinding = Math.min(sens.left, sens.right) < 4.5;

      // Boost capacitor management
      if (cyc.boostRequested && cyc.boostEnergy > 4) {
        cyc.boosting = true;
        cyc.boostEnergy = Math.max(0, cyc.boostEnergy - 34 * safeDt);
      } else {
        cyc.boosting = false;
        const recharge = cyc.wallGrinding ? 38 : 8;
        cyc.boostEnergy = Math.min(100, cyc.boostEnergy + recharge * safeDt);
      }
      cyc.speed = cyc.boosting ? BOOST_SPEED : BASE_SPEED;

      const prevX = cyc.x;
      const prevZ = cyc.z;
      prevPositions.set(cyc.id, { x: prevX, z: prevZ });

      const dv = DIR_VEC[cyc.dir];
      const nextX = prevX + dv.dx * cyc.speed * safeDt;
      const nextZ = prevZ + dv.dz * cyc.speed * safeDt;

      const hit = this._checkCollision(cyc, prevX, prevZ, nextX, nextZ);
      if (hit.hit) {
        cyc.x = clamp(nextX, 0.5, ARENA_SIZE - 0.5);
        cyc.z = clamp(nextZ, 0.5, ARENA_SIZE - 0.5);
        const lastSeg = cyc.segments[cyc.segments.length - 1];
        if (lastSeg) { lastSeg.x2 = cyc.x; lastSeg.z2 = cyc.z; }
        this._derezCycle(cyc, hit.killerId, hit.reason);
      } else {
        cyc.x = nextX;
        cyc.z = nextZ;
        const lastSeg = cyc.segments[cyc.segments.length - 1];
        if (lastSeg) { lastSeg.x2 = cyc.x; lastSeg.z2 = cyc.z; }
      }
    }

    // 3. Head-on cycle-to-cycle collision check
    const aliveList = this.cycles.filter((c) => c.alive);
    for (let i = 0; i < aliveList.length; i++) {
      for (let j = i + 1; j < aliveList.length; j++) {
        const a = aliveList[i];
        const b = aliveList[j];
        if (Math.hypot(a.x - b.x, a.z - b.z) < 1.25) {
          this._derezCycle(a, b.id, 'head-on collision');
          this._derezCycle(b, a.id, 'head-on collision');
        }
      }
    }

    // 4. Round victory / defeat evaluation
    const remaining = this.cycles.filter((c) => c.alive);
    const player = this.getPlayerCycle();

    if (!this.spectator && player && !player.alive) {
      this.roundOver = true;
      this.roundEndReason = 'player_derezzed';
      this.winnerId = remaining.length === 1 ? remaining[0].id : null;
      if (this.winnerId !== null) this.scores[this.winnerId] += 150;
      this.events.push({ type: 'round_end', winnerId: this.winnerId, reason: this.roundEndReason });
    } else if (remaining.length <= 1) {
      this.roundOver = true;
      this.winnerId = remaining.length === 1 ? remaining[0].id : null;
      this.roundEndReason = this.winnerId === 0 && !this.spectator ? 'player_victory' : 'last_program';
      if (this.winnerId !== null) this.scores[this.winnerId] += 250;
      this.events.push({ type: 'round_end', winnerId: this.winnerId, reason: this.roundEndReason });
    }
  }
}
