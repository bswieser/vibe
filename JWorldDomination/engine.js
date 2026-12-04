/**
 * JWorld Domination — Hex-Map Strategy Engine (ES Module)
 * Implements Bernie Wieser's 1999 JWorld Domination specification.
 */

export const TERRAIN = {
  grass: { id: 'grass', name: 'Grass', sprite: 'grass.gif', defBonus: 0, h: 11 },
  water: { id: 'water', name: 'Water', sprite: 'water.gif', defBonus: 0, h: 11 },
  trees: { id: 'trees', name: 'Trees', sprite: 'trees.gif', defBonus: 0.25, h: 14 },
  mountains: { id: 'mountains', name: 'Mountains', sprite: 'mountains.gif', defBonus: 0.35, h: 17 },
  city: { id: 'city', name: 'City', sprite: 'city.gif', defBonus: 0.35, h: 18 },
};

export const UNIT_TYPES = {
  infantry: {
    id: 'infantry',
    name: 'Infantry',
    domain: 'land',
    sprite: 'infantry.gif',
    maxHp: 10,
    atk: 4,
    def: 4,
    move: 2,
    maxFuel: null,
    cost: 2,
    vision: 2,
    attackRange: 1,
    canCapture: true,
    desc: 'Base land unit. Captures cities & moves freely in trees.',
  },
  artillery: {
    id: 'artillery',
    name: 'Armoured',
    domain: 'land',
    sprite: 'artillery.gif',
    maxHp: 12,
    atk: 7,
    def: 5,
    move: 3,
    maxFuel: null,
    cost: 3,
    vision: 2,
    attackRange: 1,
    canCapture: false,
    slowInTrees: true,
    desc: 'Fast armoured tanks on grass, slowed in trees. Strong vs infantry.',
  },
  missile: {
    id: 'missile',
    name: 'Cruise Missile',
    domain: 'air',
    sprite: 'missile.gif',
    maxHp: 6,
    atk: 14,
    def: 1,
    move: 4,
    maxFuel: 8,
    cost: 3,
    vision: 2,
    attackRange: 1,
    oneShot: true,
    desc: 'Single-use devastating aerial strike. Refuels at cities & carriers.',
  },
  plane: {
    id: 'plane',
    name: 'Aircraft',
    domain: 'air',
    sprite: 'plane.gif',
    maxHp: 10,
    atk: 6,
    def: 4,
    move: 5,
    maxFuel: 12,
    cost: 4,
    vision: 4,
    attackRange: 1,
    spotsSub: true,
    desc: 'Long-range fighter/recon. Spots submarines; refuels at cities & carriers.',
  },
  destroyer: {
    id: 'destroyer',
    name: 'Destroyer',
    domain: 'naval',
    sprite: 'destroyer.gif',
    maxHp: 12,
    atk: 6,
    def: 5,
    move: 4,
    maxFuel: 20,
    cost: 4,
    vision: 3,
    attackRange: 1,
    spotsSub: true,
    desc: 'Fast anti-submarine escort. Spots & counters hidden submarines.',
  },
  transport: {
    id: 'transport',
    name: 'Transport',
    domain: 'naval',
    sprite: 'transport.gif',
    maxHp: 10,
    atk: 2,
    def: 3,
    move: 3,
    maxFuel: 24,
    cost: 3,
    vision: 2,
    attackRange: 1,
    capacity: 2,
    desc: 'Carries up to 2 land units across water to invade distant shores.',
  },
  sub: {
    id: 'sub',
    name: 'Submarine',
    domain: 'naval',
    sprite: 'sub.gif',
    maxHp: 10,
    atk: 8,
    def: 4,
    move: 3,
    maxFuel: 22,
    cost: 4,
    vision: 3,
    attackRange: 1,
    stealth: true,
    desc: 'Stealth naval hunter. Hidden unless adjacent or spotted; deadly vs capital ships.',
  },
  carrier: {
    id: 'carrier',
    name: 'Carrier',
    domain: 'naval',
    sprite: 'carrier.gif',
    maxHp: 16,
    atk: 3,
    def: 7,
    move: 2,
    maxFuel: 28,
    cost: 6,
    vision: 3,
    attackRange: 1,
    refuelsAir: true,
    desc: 'Mobile airfield. Extends range & refuels adjacent planes and missiles.',
  },
  warship: {
    id: 'warship',
    name: 'Warship',
    domain: 'naval',
    sprite: 'warship.gif',
    maxHp: 18,
    atk: 10,
    def: 8,
    move: 3,
    maxFuel: 24,
    cost: 6,
    vision: 3,
    attackRange: 2,
    desc: 'Heavy battleship. Pounds both sea targets & coastal land positions (range 2).',
  },
};

export const UNIT_TYPE_LIST = Object.values(UNIT_TYPES);

export const FACTIONS = [
  { id: 0, name: 'Neutral', color: '#94a3b8', dark: '#475569', isAI: false },
  { id: 1, name: 'Azure Alliance', color: '#38bdf8', dark: '#0369a1', isAI: false },
  { id: 2, name: 'Crimson Empire', color: '#f43f5e', dark: '#9f1239', isAI: true },
  { id: 3, name: 'Emerald Syndicate', color: '#22c55e', dark: '#15803d', isAI: true },
];

export const WORLD_SIZES = [
  { id: 'compact',  name: 'Compact (22×14)',  cols: 22, rows: 14, cities: 10 },
  { id: 'standard', name: 'Standard (34×22)', cols: 34, rows: 22, cities: 18 },
  { id: 'large',    name: 'Large (46×30)',    cols: 46, rows: 30, cities: 28 },
  { id: 'epic',     name: 'Epic (58×36)',     cols: 58, rows: 36, cities: 38 },
];

export const MAP_PRESETS = [
  { id: 'archipelago', name: 'Archipelago', cols: 34, rows: 22, desc: 'Island chains & open oceans built for naval, carrier & amphibious warfare.' },
  { id: 'continents',  name: 'Twin Continents', cols: 34, rows: 22, desc: 'Two vast sculpted continents divided by navigable seas & contested mid-ocean isles.' },
  { id: 'strait',      name: 'The Strait', cols: 34, rows: 22, desc: 'Two continental empires separated by a high-stakes navigable strait & fortress isles.' },
];

/**
 * Deterministic Mulberry32 PRNG.
 */
export function createRng(seed = 1999) {
  let a = (seed >>> 0) || 1;
  return {
    next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    nextInt(max) {
      return Math.floor(this.next() * max);
    },
  };
}

// ============================================================================
// Flat-topped Odd-Q Hex Math (6 directions: N, NE, SE, S, SW, NW)
// ============================================================================

export const HEX_DIRS_EVEN = [
  { name: 'N', dc: 0, dr: -1 },
  { name: 'NE', dc: 1, dr: -1 },
  { name: 'SE', dc: 1, dr: 0 },
  { name: 'S', dc: 0, dr: 1 },
  { name: 'SW', dc: -1, dr: 0 },
  { name: 'NW', dc: -1, dr: -1 },
];

export const HEX_DIRS_ODD = [
  { name: 'N', dc: 0, dr: -1 },
  { name: 'NE', dc: 1, dr: 0 },
  { name: 'SE', dc: 1, dr: 1 },
  { name: 'S', dc: 0, dr: 1 },
  { name: 'SW', dc: -1, dr: 1 },
  { name: 'NW', dc: -1, dr: 0 },
];

export function wrapCol(col, cols) {
  return ((col % cols) + cols) % cols;
}

export function offsetToCube(col, row) {
  const x = col;
  const z = row - ((col - (col & 1)) >> 1);
  const y = -x - z;
  return { x, y, z };
}

export function cubeDistance(a, b) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z));
}

export function hexDistance(a, b, cols = 0, wrapX = false) {
  const ca = offsetToCube(a.col, a.row);
  let best = cubeDistance(ca, offsetToCube(b.col, b.row));
  if (wrapX && cols > 0) {
    // Compare shifted copies across the wraparound seam (preserving odd/even column parity when cols is even)
    const dLeft = cubeDistance(ca, offsetToCube(b.col - cols, b.row));
    const dRight = cubeDistance(ca, offsetToCube(b.col + cols, b.row));
    if (dLeft < best) best = dLeft;
    if (dRight < best) best = dRight;
  }
  return best;
}

export function hexNeighbors(col, row, cols, rows, wrapX = true) {
  const dirs = (col & 1) === 0 ? HEX_DIRS_EVEN : HEX_DIRS_ODD;
  const out = [];
  for (const d of dirs) {
    let nc = col + d.dc;
    const nr = row + d.dr;
    if (nr < 0 || nr >= rows) continue;
    if (nc < 0 || nc >= cols) {
      if (!wrapX) continue;
      nc = wrapCol(nc, cols);
    }
    out.push({ col: nc, row: nr, dir: d.name });
  }
  return out;
}

export function hexKey(col, row) {
  return `${col},${row}`;
}

/**
 * Combat matchup multiplier (attackerType -> defenderType).
 */
export function getMatchupMultiplier(attackerType, defenderType) {
  if (attackerType === 'missile') return 1.65;
  if (attackerType === 'destroyer' && defenderType === 'sub') return 1.85;
  if (attackerType === 'sub' && (defenderType === 'warship' || defenderType === 'carrier' || defenderType === 'transport')) {
    return 1.7;
  }
  if (attackerType === 'sub' && defenderType === 'destroyer') return 0.7;
  if (attackerType === 'artillery' && defenderType === 'infantry') return 1.4;
  if (attackerType === 'plane' && (defenderType === 'artillery' || defenderType === 'infantry' || defenderType === 'transport')) {
    return 1.35;
  }
  if (attackerType === 'plane' && defenderType === 'sub') return 1.25;
  if (attackerType === 'warship') return 1.25;
  if (attackerType === 'infantry' && defenderType === 'artillery') return 0.85;
  return 1.0;
}

// ============================================================================
// Main Strategy Engine
// ============================================================================

export class JWorldEngine {
  /**
   * @param {object} options
   * @param {'archipelago'|'continents'|'strait'} [options.preset='archipelago']
   * @param {number} [options.seed=1999]
   * @param {number} [options.factionCount=2] 2 or 3 active factions (1=Human, 2..3=AI)
   * @param {boolean} [options.wrapX=true]
   * @param {boolean} [options.fogEnabled=false]
   */
  constructor(options = {}) {
    this.presetId = options.preset ?? 'archipelago';
    this.worldSizeId = options.worldSize ?? 'standard';
    const presetMeta = MAP_PRESETS.find((p) => p.id === this.presetId) || MAP_PRESETS[0];
    const sizeMeta = WORLD_SIZES.find((s) => s.id === this.worldSizeId) || WORLD_SIZES[1];
    this.cols = options.cols ?? sizeMeta.cols ?? presetMeta.cols;
    this.rows = options.rows ?? sizeMeta.rows ?? presetMeta.rows;
    this.wrapX = options.wrapX ?? true;
    this.fogEnabled = options.fogEnabled ?? false;
    this.seed = options.seed ?? 1999;
    this.rng = createRng(this.seed);

    this.activeFactions = options.factionCount === 3 ? [1, 2, 3] : [1, 2];
    this.turn = 1;
    this.currentFaction = 1;
    this.nextUnitId = 1;
    this.winner = 0; // 0 = ongoing, factionId = winner
    this.news = [];

    this.tiles = []; // row-major: tiles[row * cols + col] = { col, row, terrain }
    this.mainOcean = new Set(); // Connected navigable ocean hexKeys (excludes landlocked puddles!)
    this.cities = new Map(); // hexKey -> { col, row, name, owner, coastal, producing, progress }
    this.units = new Map(); // unitId -> unit object
    this.explored = new Map(); // factionId -> Set<hexKey>
    for (const f of this.activeFactions) {
      this.explored.set(f, new Set());
    }

    if (!options.emptyMap) {
      this._generatePresetMap(this.presetId);
    } else {
      this._initEmptyGrid('grass');
    }

    this.updateFog(1);
    this.pushNews(`War Room initialized (${this.cols}×${this.rows}, ${this.cities.size} cities). Capture all cities or eliminate rival forces!`);
  }

  _initEmptyGrid(defaultTerrain = 'water') {
    this.tiles = new Array(this.rows * this.cols);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        this.tiles[r * this.cols + c] = { col: c, row: r, terrain: defaultTerrain };
      }
    }
  }

  getTile(col, row) {
    if (row < 0 || row >= this.rows) return null;
    const c = this.wrapX ? wrapCol(col, this.cols) : col;
    if (c < 0 || c >= this.cols) return null;
    return this.tiles[row * this.cols + c];
  }

  setTerrain(col, row, terrain) {
    const t = this.getTile(col, row);
    if (t) t.terrain = terrain;
  }

  getCity(col, row) {
    const c = this.wrapX ? wrapCol(col, this.cols) : col;
    return this.cities.get(hexKey(c, row)) || null;
  }

  getUnitsAt(col, row) {
    const c = this.wrapX ? wrapCol(col, this.cols) : col;
    const out = [];
    for (const u of this.units.values()) {
      if (!u.loadedOn && u.col === c && u.row === row) out.push(u);
    }
    return out;
  }

  getUnitAt(col, row, preferredFaction = null) {
    const list = this.getUnitsAt(col, row);
    if (list.length === 0) return null;
    if (preferredFaction !== null) {
      const match = list.find((u) => u.owner === preferredFaction);
      if (match) return match;
    }
    return list[0];
  }

  pushNews(text, kind = 'info') {
    this.news.push({ turn: this.turn, text, kind });
    if (this.news.length > 60) this.news.shift();
  }

  /**
   * Flood-fills all water hexes to identify navigable main ocean bodies,
   * preventing naval units or coastal ports from ever being orphaned in inland puddles.
   */
  computeMainOcean() {
    const visited = new Set();
    const components = [];
    let totalWater = 0;

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const t = this.getTile(c, r);
        if (!t || t.terrain !== 'water') continue;
        totalWater++;
        const startKey = hexKey(c, r);
        if (visited.has(startKey)) continue;

        const comp = [];
        const queue = [{ col: c, row: r }];
        visited.add(startKey);
        while (queue.length > 0) {
          const cur = queue.shift();
          comp.push(hexKey(cur.col, cur.row));
          for (const nb of hexNeighbors(cur.col, cur.row, this.cols, this.rows, this.wrapX)) {
            const nt = this.getTile(nb.col, nb.row);
            if (!nt || nt.terrain !== 'water') continue;
            const k = hexKey(nb.col, nb.row);
            if (!visited.has(k)) {
              visited.add(k);
              queue.push({ col: nb.col, row: nb.row });
            }
          }
        }
        components.push(comp);
      }
    }

    this.mainOcean = new Set();
    if (components.length === 0) return this.mainOcean;
    components.sort((a, b) => b.length - a.length);
    const minOceanSize = Math.max(12, Math.floor(totalWater * 0.25));
    // Always include the largest ocean body plus any major connected sea meeting the threshold
    for (let i = 0; i < components.length; i++) {
      if (i === 0 || components[i].length >= minOceanSize) {
        for (const k of components[i]) this.mainOcean.add(k);
      }
    }
    return this.mainOcean;
  }

  isMainOcean(col, row) {
    const t = this.getTile(col, row);
    if (!t || t.terrain !== 'water') return false;
    if (this.mainOcean.size === 0) return true; // Small synthetic test grids without preset generation
    return this.mainOcean.has(hexKey(t.col, t.row));
  }

  isCoastal(col, row) {
    const nbs = hexNeighbors(col, row, this.cols, this.rows, this.wrapX);
    return nbs.some((nb) => this.isMainOcean(nb.col, nb.row));
  }

  addCity(col, row, owner = 0, name = null) {
    const c = this.wrapX ? wrapCol(col, this.cols) : col;
    this.setTerrain(c, row, 'city');
    const coastal = this.isCoastal(c, row);
    const cityNames = [
      'Octavia', 'Port Wieser', 'Calgary Bay', 'Bucky Prime', 'Ironhaven',
      'Coral Reach', 'Valhalla', 'Nova Strait', 'Aegis', 'Redoubt',
      'Solstice', 'Bastion', 'Trident', 'Highwatch', 'Vanguard', 'Meridian',
      'Stormport', 'Ambergris', 'Dreadspire', 'Sunhaven', 'Kestrel', 'Citadel Prime',
      'Northgate', 'Seawatch', 'Frostholm', 'Cinderfall', 'Oakhaven', 'Wyrmbay',
      'Galehold', 'Dawnbreak', 'Starlight', 'Blackwater', 'Rivenrock', 'Thornwall',
      'Crescent', 'Halcyon', 'Tidewater', 'Beacon', 'Driftwood', 'Goldcrest',
    ];
    const city = {
      col: c,
      row,
      owner,
      coastal,
      name: name || cityNames[this.cities.size % cityNames.length],
      producing: 'infantry',
      progress: 0,
    };
    this.cities.set(hexKey(c, row), city);
    return city;
  }

  spawnUnit(typeId, owner, col, row) {
    const spec = UNIT_TYPES[typeId];
    if (!spec) throw new Error(`Unknown unit type: ${typeId}`);
    const c = this.wrapX ? wrapCol(col, this.cols) : col;
    const unit = {
      id: this.nextUnitId++,
      type: typeId,
      owner,
      col: c,
      row,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      movesLeft: spec.move,
      maxMoves: spec.move,
      fuel: spec.maxFuel,
      maxFuel: spec.maxFuel,
      hasAttacked: false,
      cargo: [], // unitIds carried by transport
      loadedOn: null, // transport unitId if embarked
    };
    this.units.set(unit.id, unit);
    return unit;
  }

  _generatePresetMap(preset) {
    this._initEmptyGrid('water');
    const W = this.cols;
    const H = this.rows;
    const area = W * H;

    // Organic random-walk landmass grower (Strategic Conquest style)
    const growLandmass = (startC, startR, targetTiles, bounds = null) => {
      const placed = [];
      const frontier = [{ col: startC, row: startR }];
      const seen = new Set([hexKey(startC, startR)]);
      while (placed.length < targetTiles && frontier.length > 0) {
        const idx = this.rng.nextInt(frontier.length);
        const cur = frontier.splice(idx, 1)[0];
        if (cur.row < 1 || cur.row >= H - 1) continue;
        if (bounds && (cur.col < bounds.minC || cur.col > bounds.maxC || cur.row < bounds.minR || cur.row > bounds.maxR)) {
          continue;
        }
        this.setTerrain(cur.col, cur.row, 'grass');
        placed.push(cur);
        for (const nb of hexNeighbors(cur.col, cur.row, W, H, this.wrapX)) {
          const k = hexKey(nb.col, nb.row);
          if (seen.has(k) || nb.row < 1 || nb.row >= H - 1) continue;
          if (bounds && (nb.col < bounds.minC || nb.col > bounds.maxC || nb.row < bounds.minR || nb.row > bounds.maxR)) {
            continue;
          }
          if (this.rng.next() < 0.72) {
            seen.add(k);
            frontier.push({ col: nb.col, row: nb.row });
          }
        }
      }
      return placed;
    };

    if (preset === 'archipelago') {
      // Rich island chains spanning the entire globe with navigable open sea lanes
      const islandCount = Math.max(9, Math.round(area / 46));
      const baseSize = Math.max(12, Math.round((area * 0.42) / islandCount));
      // Seed well-spaced primary islands across grid sectors first
      const sectorCols = Math.max(3, Math.round(W / 9));
      const sectorRows = Math.max(2, Math.round(H / 7));
      const centers = [];
      for (let sr = 0; sr < sectorRows; sr++) {
        for (let sc = 0; sc < sectorCols; sc++) {
          const cx = Math.min(W - 2, Math.max(1, Math.floor(((sc + 0.25 + this.rng.next() * 0.5) * W) / sectorCols)));
          const cy = Math.min(H - 2, Math.max(1, Math.floor(((sr + 0.25 + this.rng.next() * 0.5) * H) / sectorRows)));
          centers.push({ col: cx, row: cy });
        }
      }
      for (let i = 0; i < islandCount; i++) {
        const pt = centers[i] || { col: this.rng.nextInt(W), row: 2 + this.rng.nextInt(Math.max(1, H - 4)) };
        const sz = Math.max(9, Math.round(baseSize * (0.75 + this.rng.next() * 0.65)));
        growLandmass(pt.col, pt.row, sz);
      }
    } else if (preset === 'continents') {
      // Two vast sculpted continents divided by navigable oceans + contested mid-ocean islands
      const westMaxC = Math.max(4, Math.floor(W * 0.40));
      const eastMinC = Math.min(W - 5, Math.ceil(W * 0.60));
      const contTiles = Math.max(40, Math.round(area * 0.24));
      growLandmass(Math.floor(W * 0.20), Math.floor(H * 0.50), contTiles, {
        minC: 1, maxC: westMaxC, minR: 1, maxR: H - 2,
      });
      growLandmass(Math.floor(W * 0.80), Math.floor(H * 0.50), contTiles, {
        minC: eastMinC, maxC: W - 2, minR: 1, maxR: H - 2,
      });
      // Contested central ocean archipelago (guarantees naval stepping stones)
      const midC = Math.floor(W * 0.50);
      const midIsles = Math.max(2, Math.round(H / 8));
      for (let i = 0; i < midIsles; i++) {
        const mr = Math.max(2, Math.min(H - 3, Math.round(((i + 0.5) * H) / midIsles)));
        const mc = Math.max(westMaxC + 2, Math.min(eastMinC - 2, midC + (i % 2 === 0 ? -1 : 1)));
        growLandmass(mc, mr, Math.max(7, Math.round(area / 95)), {
          minC: westMaxC + 2, maxC: eastMinC - 2, minR: 1, maxR: H - 2,
        });
      }
    } else {
      // The Strait: two large opposing continental mainlands with a navigable central sea channel + fortress isle
      const chanLeft = Math.floor(W * 0.44);
      const chanRight = Math.ceil(W * 0.56);
      const sideTiles = Math.max(45, Math.round(area * 0.27));
      growLandmass(Math.floor(W * 0.22), Math.floor(H * 0.50), sideTiles, {
        minC: 1, maxC: chanLeft - 1, minR: 1, maxR: H - 2,
      });
      growLandmass(Math.floor(W * 0.78), Math.floor(H * 0.50), sideTiles, {
        minC: chanRight + 1, maxC: W - 2, minR: 1, maxR: H - 2,
      });
      // Carve crisp navigable central strait + polar shipping corridors
      for (let r = 0; r < H; r++) {
        for (let c = chanLeft; c <= chanRight; c++) {
          this.setTerrain(c, r, 'water');
        }
      }
      // Mid-strait fortress island (with wide navigable channels on both sides!)
      const midC = Math.floor((chanLeft + chanRight) / 2);
      const midR = Math.floor(H / 2);
      this.setTerrain(midC, midR, 'grass');
      this.setTerrain(midC, Math.max(2, midR - 1), 'grass');
      if (chanRight - chanLeft >= 4) {
        this.setTerrain(midC + 1, midR, 'grass');
      }
    }

    // Open navigable northern & southern shipping lanes so fleets never get trapped at poles
    for (let c = 0; c < W; c++) {
      this.setTerrain(c, 0, 'water');
      this.setTerrain(c, H - 1, 'water');
    }

    // Eliminate isolated 1-2 hex inland puddles by converting tiny non-ocean lakes back to grass!
    this.computeMainOcean();
    for (const tile of this.tiles) {
      if (tile.terrain === 'water' && !this.mainOcean.has(hexKey(tile.col, tile.row))) {
        tile.terrain = 'grass';
      }
    }
    this.computeMainOcean();

    // Scatter forests & mountain ranges organically on land
    for (const tile of this.tiles) {
      if (tile.terrain !== 'grass') continue;
      const roll = this.rng.next();
      if (roll < 0.22) tile.terrain = 'trees';
      else if (roll < 0.30) tile.terrain = 'mountains';
    }

    // Collect candidate city sites: distinguish true ocean-front ports vs inland sites
    const allLand = this.tiles.filter((t) => t.terrain !== 'water' && t.row >= 1 && t.row <= H - 2);
    const oceanPorts = allLand.filter((t) => {
      const nbs = hexNeighbors(t.col, t.row, W, H, this.wrapX);
      const oceanNbs = nbs.filter((nb) => this.isMainOcean(nb.col, nb.row));
      const landNbs = nbs.filter((nb) => {
        const nt = this.getTile(nb.col, nb.row);
        return nt && nt.terrain !== 'water';
      });
      return oceanNbs.length >= 2 && landNbs.length >= 2;
    });

    const placedCities = [];
    const minDistFromPlaced = (c, r) => {
      if (placedCities.length === 0) return Infinity;
      let best = Infinity;
      for (const pc of placedCities) {
        const d = hexDistance({ col: c, row: r }, pc, W, this.wrapX);
        if (d < best) best = d;
      }
      return best;
    };

    const prepareCityTile = (col, row, owner, customName = null) => {
      this.setTerrain(col, row, 'grass');
      // Clear adjacent mountains so land units can always exit freely
      for (const nb of hexNeighbors(col, row, W, H, this.wrapX)) {
        const nt = this.getTile(nb.col, nb.row);
        if (nt && nt.terrain === 'mountains') nt.terrain = 'grass';
      }
      const city = this.addCity(col, row, owner, customName);
      placedCities.push(city);
      return city;
    };

    // 1. Place starting coastal capitals maximally far apart on true main-ocean ports!
    const capitalNames = { 1: 'Azure Port', 2: 'Crimson Haven', 3: 'Emerald Atoll' };
    const portPool = oceanPorts.length >= this.activeFactions.length ? oceanPorts : allLand;

    for (let i = 0; i < this.activeFactions.length; i++) {
      const fId = this.activeFactions[i];
      let chosen = null;
      if (i === 0) {
        // Pick a western-hemisphere ocean port for Player 1
        const westPorts = portPool.filter((t) => t.col < Math.floor(W * 0.45));
        const pool = westPorts.length > 0 ? westPorts : portPool;
        chosen = pool[this.rng.nextInt(pool.length)];
      } else {
        // Farthest-point sampling maximizes fairness and strategic distance across the map
        let bestDist = -1;
        for (const cand of portPool) {
          const d = minDistFromPlaced(cand.col, cand.row);
          if (d > bestDist) {
            bestDist = d;
            chosen = cand;
          }
        }
      }
      if (chosen) {
        prepareCityTile(chosen.col, chosen.row, fId, capitalNames[fId]);
      }
    }

    // 2. Place strategic neutral cities across all islands & continents (scaled by world size!)
    const sizeMeta = WORLD_SIZES.find((s) => s.cols === W && s.rows === H);
    const targetCityCount = sizeMeta ? sizeMeta.cities : Math.max(7, Math.min(40, Math.round(area / 42)));
    const minSpacing = Math.max(3, Math.min(5, Math.floor(Math.min(W, H) / 5)));

    // Shuffle land candidates deterministically
    const candidates = [...allLand];
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = this.rng.nextInt(i + 1);
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    // Prefer coastal ports for ~65% of neutral cities so naval warfare stays rich
    candidates.sort((a, b) => {
      const ca = this.isCoastal(a.col, a.row) ? 1 : 0;
      const cb = this.isCoastal(b.col, b.row) ? 1 : 0;
      return cb - ca;
    });

    for (const spacing of [minSpacing, Math.max(3, minSpacing - 1), 2]) {
      for (const cand of candidates) {
        if (placedCities.length >= targetCityCount) break;
        if (minDistFromPlaced(cand.col, cand.row) >= spacing) {
          prepareCityTile(cand.col, cand.row, 0, null);
        }
      }
      if (placedCities.length >= targetCityCount) break;
    }

    // Recompute coastal flags cleanly against mainOcean (guaranteeing ZERO inland-puddle ports)
    this.computeMainOcean();
    for (const city of this.cities.values()) {
      city.coastal = this.isCoastal(city.col, city.row);
    }

    // 3. Spawn initial combined-arms forces for each active faction (strictly validated domains!)
    for (const fId of this.activeFactions) {
      const cap = [...this.cities.values()].find((c) => c.owner === fId);
      if (!cap) continue;
      this.spawnUnit('infantry', fId, cap.col, cap.row);

      const nbs = hexNeighbors(cap.col, cap.row, W, H, this.wrapX);
      const landNbs = nbs.filter((nb) => {
        const t = this.getTile(nb.col, nb.row)?.terrain;
        return t === 'grass' || t === 'trees';
      });
      if (landNbs[0]) {
        this.spawnUnit('artillery', fId, landNbs[0].col, landNbs[0].row);
      }
      if (landNbs[1]) {
        this.spawnUnit('infantry', fId, landNbs[1].col, landNbs[1].row);
      }

      // Naval units ONLY spawn on verified mainOcean water hexes!
      const oceanNbs = nbs.filter((nb) => this.isMainOcean(nb.col, nb.row));
      if (oceanNbs[0]) {
        this.spawnUnit('destroyer', fId, oceanNbs[0].col, oceanNbs[0].row);
      }
      if (oceanNbs[1]) {
        this.spawnUnit('transport', fId, oceanNbs[1].col, oceanNbs[1].row);
      }
      // Air recon starts fueled at capital
      this.spawnUnit('plane', fId, cap.col, cap.row);
    }
  }

  /**
   * Movement cost for a given unit entering (col, row), or Infinity if impassable.
   */
  getMoveCost(unit, col, row, ignoreUnits = false) {
    const tile = this.getTile(col, row);
    if (!tile) return Infinity;
    const spec = UNIT_TYPES[unit.type];
    const t = tile.terrain;

    // Check enemy units occupying destination
    if (!ignoreUnits) {
      const occupants = this.getUnitsAt(col, row);
      const hasEnemy = occupants.some((u) => u.owner !== unit.owner);
      if (hasEnemy) return Infinity;

      // Prevent stacking two non-carrier/non-transport same-domain combat units unless in a city
      if (t !== 'city' && occupants.length > 0) {
        const friendlyTransport = occupants.find(
          (u) => u.owner === unit.owner && u.type === 'transport' && u.cargo.length < UNIT_TYPES.transport.capacity
        );
        const friendlyCarrier = occupants.find((u) => u.owner === unit.owner && u.type === 'carrier');
        if (spec.domain === 'land' && friendlyTransport) {
          return 1; // Embark onto friendly transport!
        }
        if (spec.domain === 'air' && friendlyCarrier) {
          return 1; // Land/hover over friendly carrier
        }
        // Allow air over naval/land, disallow same-domain collision outside cities
        if (occupants.some((u) => UNIT_TYPES[u.type].domain === spec.domain)) {
          return Infinity;
        }
      }
    }

    if (spec.domain === 'air') {
      return 1; // Air flies over grass, water, trees, mountains, cities
    }

    if (spec.domain === 'land') {
      if (t === 'water' || t === 'mountains') {
        // Check if a friendly transport with space is in water!
        if (t === 'water' && !ignoreUnits) {
          const tr = this.getUnitsAt(col, row).find(
            (u) => u.owner === unit.owner && u.type === 'transport' && u.cargo.length < UNIT_TYPES.transport.capacity
          );
          if (tr) return 1;
        }
        return Infinity;
      }
      if (t === 'trees' && spec.slowInTrees) return 2;
      return 1;
    }

    if (spec.domain === 'naval') {
      if (t === 'water') return 1;
      if (t === 'city') {
        const city = this.getCity(col, row);
        if (city && city.coastal && city.owner === unit.owner) return 1;
      }
      return Infinity;
    }

    return Infinity;
  }

  /**
   * Compute all reachable hexes for a unit given its remaining moves & fuel.
   * Returns Map<hexKey, { col, row, cost, prevKey }>
   */
  getReachableHexes(unit) {
    const reached = new Map();
    if (!unit || unit.movesLeft <= 0 || unit.loadedOn) return reached;

    const maxBudget = unit.fuel !== null ? Math.min(unit.movesLeft, unit.fuel) : unit.movesLeft;
    const startKey = hexKey(unit.col, unit.row);
    const dist = new Map([[startKey, 0]]);
    const queue = [{ col: unit.col, row: unit.row, cost: 0 }];

    while (queue.length > 0) {
      queue.sort((a, b) => a.cost - b.cost);
      const cur = queue.shift();
      const curKey = hexKey(cur.col, cur.row);
      if (cur.cost > (dist.get(curKey) ?? Infinity)) continue;

      for (const nb of hexNeighbors(cur.col, cur.row, this.cols, this.rows, this.wrapX)) {
        const stepCost = this.getMoveCost(unit, nb.col, nb.row, false);
        if (!Number.isFinite(stepCost)) continue;
        const nextCost = cur.cost + stepCost;
        if (nextCost > maxBudget) continue;

        const nbKey = hexKey(nb.col, nb.row);
        if (nextCost < (dist.get(nbKey) ?? Infinity)) {
          dist.set(nbKey, nextCost);
          reached.set(nbKey, { col: nb.col, row: nb.row, cost: nextCost, prevKey: curKey });
          queue.push({ col: nb.col, row: nb.row, cost: nextCost });
        }
      }
    }
    return reached;
  }

  /**
   * Find attackable enemy units from unit's current position.
   */
  getAttackableTargets(unit) {
    if (!unit || unit.hasAttacked || unit.loadedOn) return [];
    const spec = UNIT_TYPES[unit.type];
    const targets = [];

    for (const other of this.units.values()) {
      if (other.owner === unit.owner || other.loadedOn) continue;
      const dist = hexDistance(unit, other, this.cols, this.wrapX);
      if (dist < 1 || dist > spec.attackRange) continue;

      // Domain targeting constraints
      const otherSpec = UNIT_TYPES[other.type];
      if (spec.domain === 'land' && otherSpec.domain === 'naval' && this.getTile(other.col, other.row)?.terrain === 'water') {
        continue; // Infantry/tanks cannot melee ships at sea
      }
      if (unit.type === 'sub' && otherSpec.domain !== 'naval') {
        continue; // Submarines engage naval targets
      }
      if ((unit.type === 'destroyer' || unit.type === 'transport' || unit.type === 'carrier') && otherSpec.domain === 'land') {
        continue; // Only warships bombard land positions!
      }
      if (!this.isUnitVisibleTo(other, unit.owner)) continue;

      targets.push(other);
    }
    return targets;
  }

  /**
   * Move a unit to a reachable hex (handles embarking, city capture, fuel & fog).
   */
  moveUnit(unitId, destCol, destRow) {
    const unit = this.units.get(unitId);
    if (!unit || this.winner) return { ok: false, reason: 'Invalid unit' };

    const c = this.wrapX ? wrapCol(destCol, this.cols) : destCol;
    const reachable = this.getReachableHexes(unit);
    const step = reachable.get(hexKey(c, destRow));
    if (!step) return { ok: false, reason: 'Destination not reachable' };

    // Check embarkation onto friendly transport
    const spec = UNIT_TYPES[unit.type];
    if (spec.domain === 'land' && this.getTile(c, destRow)?.terrain === 'water') {
      const transport = this.getUnitsAt(c, destRow).find(
        (u) => u.owner === unit.owner && u.type === 'transport' && u.cargo.length < UNIT_TYPES.transport.capacity
      );
      if (transport) {
        unit.col = c;
        unit.row = destRow;
        unit.movesLeft = 0;
        unit.loadedOn = transport.id;
        transport.cargo.push(unit.id);
        this.pushNews(`${FACTIONS[unit.owner].name} embarked ${spec.name} onto Transport.`);
        this.updateFog(unit.owner);
        return { ok: true, embarked: true, cost: step.cost };
      }
    }

    unit.col = c;
    unit.row = destRow;
    unit.movesLeft = Math.max(0, unit.movesLeft - step.cost);
    if (unit.fuel !== null) {
      unit.fuel = Math.max(0, unit.fuel - step.cost);
    }

    // Move embarked cargo along with transport
    if (unit.cargo.length > 0) {
      for (const cid of unit.cargo) {
        const passenger = this.units.get(cid);
        if (passenger) {
          passenger.col = c;
          passenger.row = destRow;
        }
      }
    }

    // Refuel immediately if entering friendly city or carrier
    this._tryRefuelUnit(unit);

    // City capture check (Infantry captures neutral/enemy cities)
    let capturedCity = null;
    const city = this.getCity(c, destRow);
    if (city && city.owner !== unit.owner && spec.canCapture) {
      const enemyDefenders = this.getUnitsAt(c, destRow).filter((u) => u.owner !== unit.owner);
      if (enemyDefenders.length === 0) {
        const oldOwner = FACTIONS[city.owner]?.name || 'Neutral';
        city.owner = unit.owner;
        city.progress = 0;
        city.producing = 'infantry';
        capturedCity = city;
        this.pushNews(`${FACTIONS[unit.owner].name} captured ${city.name} from ${oldOwner}!`, 'capture');
      }
    }

    this.updateFog(unit.owner);
    this.checkVictory();
    return { ok: true, cost: step.cost, capturedCity };
  }

  /**
   * Unload carried land units from a Transport onto an adjacent grass/trees/city hex.
   */
  unloadTransport(transportId, destCol, destRow) {
    const transport = this.units.get(transportId);
    if (!transport || transport.type !== 'transport' || transport.cargo.length === 0) {
      return { ok: false, reason: 'No cargo to unload' };
    }
    const c = this.wrapX ? wrapCol(destCol, this.cols) : destCol;
    if (hexDistance(transport, { col: c, row: destRow }, this.cols, this.wrapX) !== 1) {
      return { ok: false, reason: 'Must unload to adjacent hex' };
    }
    const tile = this.getTile(c, destRow);
    if (!tile || (tile.terrain !== 'grass' && tile.terrain !== 'trees' && tile.terrain !== 'city')) {
      return { ok: false, reason: 'Cannot unload onto water or mountains' };
    }
    if (this.getUnitsAt(c, destRow).some((u) => u.owner !== transport.owner)) {
      return { ok: false, reason: 'Landing zone occupied by enemy' };
    }

    const passengerId = transport.cargo.shift();
    const passenger = this.units.get(passengerId);
    if (!passenger) return { ok: false, reason: 'Missing passenger' };

    passenger.loadedOn = null;
    passenger.col = c;
    passenger.row = destRow;
    passenger.movesLeft = Math.max(0, passenger.maxMoves - 1);

    const city = this.getCity(c, destRow);
    if (city && city.owner !== passenger.owner && UNIT_TYPES[passenger.type].canCapture) {
      city.owner = passenger.owner;
      city.progress = 0;
      this.pushNews(`${FACTIONS[passenger.owner].name} landed & captured ${city.name}!`, 'capture');
    }

    this.updateFog(transport.owner);
    this.checkVictory();
    return { ok: true, unloaded: passenger };
  }

  /**
   * Resolve combat between attacker and defender.
   */
  attackUnit(attackerId, defenderId) {
    const atk = this.units.get(attackerId);
    const def = this.units.get(defenderId);
    if (!atk || !def || atk.owner === def.owner || atk.hasAttacked || this.winner) {
      return { ok: false, reason: 'Invalid attack' };
    }

    const validTargets = this.getAttackableTargets(atk);
    if (!validTargets.some((t) => t.id === def.id)) {
      return { ok: false, reason: 'Target out of range or invalid domain' };
    }

    const atkSpec = UNIT_TYPES[atk.type];
    const defSpec = UNIT_TYPES[def.type];
    const defTile = this.getTile(def.col, def.row);
    const defTerrainBonus = TERRAIN[defTile.terrain]?.defBonus || 0;

    const mult = getMatchupMultiplier(atk.type, def.type);
    const atkStrength = atkSpec.atk * mult * (0.6 + 0.4 * (atk.hp / atk.maxHp));
    const defMitigation = 1 + defTerrainBonus + defSpec.def * 0.06;
    const variance = 0.88 + this.rng.next() * 0.24;
    const dmgToDef = Math.max(1, Math.round((atkStrength * 1.45 * variance) / defMitigation));

    def.hp = Math.max(0, def.hp - dmgToDef);
    atk.hasAttacked = true;
    atk.movesLeft = 0;

    let dmgToAtk = 0;
    let attackerDestroyed = false;
    let defenderDestroyed = def.hp <= 0;

    // Cruise missile is single-use
    if (atkSpec.oneShot) {
      atk.hp = 0;
      attackerDestroyed = true;
    } else if (!defenderDestroyed) {
      // Counterfire if defender is in range & can engage attacker's domain
      const dist = hexDistance(atk, def, this.cols, this.wrapX);
      const canCounter =
        dist <= defSpec.attackRange &&
        !(defSpec.domain === 'land' && atkSpec.domain === 'naval') &&
        !(def.type === 'sub' && atkSpec.domain !== 'naval');

      if (canCounter) {
        const counterMult = getMatchupMultiplier(def.type, atk.type);
        const atkTile = this.getTile(atk.col, atk.row);
        const atkTerrainBonus = TERRAIN[atkTile.terrain]?.defBonus || 0;
        const rawCounter = defSpec.atk * counterMult * (0.5 + 0.5 * (def.hp / def.maxHp));
        dmgToAtk = Math.max(1, Math.round((rawCounter * 0.9) / (1 + atkTerrainBonus + atkSpec.def * 0.07)));
        atk.hp = Math.max(0, atk.hp - dmgToAtk);
        if (atk.hp <= 0) attackerDestroyed = true;
      }
    }

    const defCol = def.col;
    const defRow = def.row;

    if (defenderDestroyed) {
      this._removeUnit(def.id);
    }
    if (attackerDestroyed) {
      this._removeUnit(atk.id);
    }

    // Advance into captured city if melee infantry cleared its last defender
    let capturedCity = null;
    if (defenderDestroyed && !attackerDestroyed && atkSpec.canCapture && hexDistance(atk, { col: defCol, row: defRow }, this.cols, this.wrapX) === 1) {
      const city = this.getCity(defCol, defRow);
      if (city && city.owner !== atk.owner && this.getUnitsAt(defCol, defRow).filter((u) => u.owner !== atk.owner).length === 0) {
        atk.col = defCol;
        atk.row = defRow;
        city.owner = atk.owner;
        city.progress = 0;
        city.producing = 'infantry';
        capturedCity = city;
        this.pushNews(`${FACTIONS[atk.owner].name} stormed & captured ${city.name}!`, 'capture');
      }
    }

    this.pushNews(
      `${FACTIONS[atk.owner].name} ${atkSpec.name} dealt ${dmgToDef} dmg to ${FACTIONS[def.owner].name} ${defSpec.name}` +
        (defenderDestroyed ? ' (DESTROYED!)' : dmgToAtk ? ` (took ${dmgToAtk})` : ''),
      defenderDestroyed ? 'combat-kill' : 'combat'
    );

    this.updateFog(atk.owner);
    this.checkVictory();
    return {
      ok: true,
      dmgToDef,
      dmgToAtk,
      defenderDestroyed,
      attackerDestroyed,
      capturedCity,
    };
  }

  _removeUnit(unitId) {
    const u = this.units.get(unitId);
    if (!u) return;
    // If a transport sinks, its cargo sinks with it!
    for (const cid of u.cargo) {
      this.units.delete(cid);
    }
    this.units.delete(unitId);
  }

  setCityProduction(col, row, unitTypeId, factionId = null) {
    const city = this.getCity(col, row);
    const spec = UNIT_TYPES[unitTypeId];
    if (!city || !spec) return false;
    if (factionId !== null && city.owner !== factionId) return false;
    if (spec.domain === 'naval' && !city.coastal) return false;

    if (city.producing !== unitTypeId) {
      city.producing = unitTypeId;
      city.progress = 0;
    }
    return true;
  }

  _tryRefuelUnit(unit) {
    if (unit.fuel === null) return false;
    const spec = UNIT_TYPES[unit.type];
    const city = this.getCity(unit.col, unit.row);
    if (city && city.owner === unit.owner) {
      unit.fuel = unit.maxFuel;
      return true;
    }
    if (spec.domain === 'air') {
      // Friendly carrier on same hex or adjacent hex refuels planes & missiles
      for (const other of this.units.values()) {
        if (other.owner === unit.owner && other.type === 'carrier') {
          if (hexDistance(unit, other, this.cols, this.wrapX) <= 1) {
            unit.fuel = unit.maxFuel;
            return true;
          }
        }
      }
    }
    if (spec.domain === 'naval') {
      // Friendly coastal city adjacent or same hex refuels ships
      for (const nb of hexNeighbors(unit.col, unit.row, this.cols, this.rows, this.wrapX)) {
        const nbCity = this.getCity(nb.col, nb.row);
        if (nbCity && nbCity.owner === unit.owner && nbCity.coastal) {
          unit.fuel = unit.maxFuel;
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Process start-of-turn refresh for a faction: city production, unit repair, fuel check, movement reset.
   */
  _beginFactionTurn(factionId) {
    const toRemove = [];
    for (const unit of this.units.values()) {
      if (unit.owner !== factionId) continue;
      const spec = UNIT_TYPES[unit.type];
      unit.movesLeft = spec.move;
      unit.hasAttacked = false;

      // Refuel or check out-of-fuel crash/sink
      const refueled = this._tryRefuelUnit(unit);
      if (unit.fuel !== null && !refueled && unit.fuel <= 0) {
        toRemove.push(unit);
        continue;
      }

      // Repair in friendly city (+3 HP/turn)
      const city = this.getCity(unit.col, unit.row);
      if (city && city.owner === factionId && unit.hp < unit.maxHp) {
        unit.hp = Math.min(unit.maxHp, unit.hp + 3);
      }
    }

    for (const lost of toRemove) {
      this._removeUnit(lost.id);
      this.pushNews(`${FACTIONS[factionId].name} ${UNIT_TYPES[lost.type].name} ran out of fuel and was lost!`, 'warn');
    }

    // Advance city production
    for (const city of this.cities.values()) {
      if (city.owner !== factionId) continue;
      const spec = UNIT_TYPES[city.producing] || UNIT_TYPES.infantry;
      city.progress += 1;
      if (city.progress >= spec.cost) {
        let spawnCol = city.col;
        let spawnRow = city.row;
        // Naval units spawn ONLY on verified mainOcean water if available, else coastal city dock
        if (spec.domain === 'naval') {
          const waterNb = hexNeighbors(city.col, city.row, this.cols, this.rows, this.wrapX).find(
            (nb) => this.isMainOcean(nb.col, nb.row) && this.getUnitsAt(nb.col, nb.row).length === 0
          );
          if (waterNb) {
            spawnCol = waterNb.col;
            spawnRow = waterNb.row;
          }
        }
        this.spawnUnit(spec.id, factionId, spawnCol, spawnRow);
        city.progress = 0;
        this.pushNews(`${city.name} completed ${spec.name} for ${FACTIONS[factionId].name}.`);
      }
    }

    this.updateFog(factionId);
  }

  /**
   * Fog of War & Stealth visibility computation.
   */
  getVisibleHexSet(factionId) {
    const visible = new Set();
    for (const city of this.cities.values()) {
      if (city.owner !== factionId) continue;
      this._markVisionCircle(visible, city.col, city.row, 2);
    }
    for (const unit of this.units.values()) {
      if (unit.owner !== factionId || unit.loadedOn) continue;
      const spec = UNIT_TYPES[unit.type];
      this._markVisionCircle(visible, unit.col, unit.row, spec.vision);
    }
    return visible;
  }

  _markVisionCircle(set, col, row, radius) {
    for (let r = Math.max(0, row - radius); r <= Math.min(this.rows - 1, row + radius); r++) {
      for (let dc = -radius; dc <= radius; dc++) {
        const c = this.wrapX ? wrapCol(col + dc, this.cols) : col + dc;
        if (c < 0 || c >= this.cols) continue;
        if (hexDistance({ col, row }, { col: c, row: r }, this.cols, this.wrapX) <= radius) {
          set.add(hexKey(c, r));
        }
      }
    }
  }

  updateFog(factionId) {
    const exp = this.explored.get(factionId);
    if (!exp) return;
    const vis = this.getVisibleHexSet(factionId);
    for (const k of vis) exp.add(k);
  }

  isUnitVisibleTo(unit, viewerFaction) {
    if (unit.owner === viewerFaction) return true;
    const spec = UNIT_TYPES[unit.type];

    // Stealth submarines require adjacent unit OR destroyer/plane within vision
    if (spec.stealth) {
      for (const other of this.units.values()) {
        if (other.owner !== viewerFaction || other.loadedOn) continue;
        const d = hexDistance(unit, other, this.cols, this.wrapX);
        if (d <= 1) return true;
        const oSpec = UNIT_TYPES[other.type];
        if (oSpec.spotsSub && d <= oSpec.vision) return true;
      }
      return false;
    }

    if (!this.fogEnabled) return true;

    const tile = this.getTile(unit.col, unit.row);
    // Trees obscure land units from distant airborne planes (unless within 1 hex or spotted by land/city)
    for (const city of this.cities.values()) {
      if (city.owner === viewerFaction && hexDistance(unit, city, this.cols, this.wrapX) <= 2) return true;
    }
    for (const other of this.units.values()) {
      if (other.owner !== viewerFaction || other.loadedOn) continue;
      const oSpec = UNIT_TYPES[other.type];
      const d = hexDistance(unit, other, this.cols, this.wrapX);
      if (d > oSpec.vision) continue;
      if (tile?.terrain === 'trees' && oSpec.domain === 'air' && d > 1) continue;
      return true;
    }
    return false;
  }

  /**
   * End current player's turn, run AI factions, and advance to next turn.
   */
  endTurn() {
    if (this.winner) return { winner: this.winner };

    for (const fId of this.activeFactions) {
      if (fId === 1) continue; // human faction
      this._beginFactionTurn(fId);
      this.runAITurn(fId);
      this.checkVictory();
      if (this.winner) return { winner: this.winner };
    }

    this.turn += 1;
    this._beginFactionTurn(1);
    this.checkVictory();
    return { turn: this.turn, winner: this.winner };
  }

  /**
   * AI Commander for faction `factionId`.
   */
  runAITurn(factionId) {
    if (this.winner) return;

    // 1. Choose smart city production
    const ownedUnits = [...this.units.values()].filter((u) => u.owner === factionId);
    const infCount = ownedUnits.filter((u) => u.type === 'infantry').length;
    const navalCount = ownedUnits.filter((u) => UNIT_TYPES[u.type].domain === 'naval').length;
    const airCount = ownedUnits.filter((u) => UNIT_TYPES[u.type].domain === 'air').length;

    for (const city of this.cities.values()) {
      if (city.owner !== factionId) continue;
      if (city.progress === 0) {
        if (infCount < 3) {
          city.producing = 'infantry';
        } else if (city.coastal && navalCount < 3) {
          const navalPool = ['destroyer', 'sub', 'warship', 'carrier', 'transport'];
          city.producing = navalPool[this.rng.nextInt(navalPool.length)];
        } else if (airCount < 2) {
          city.producing = this.rng.next() < 0.65 ? 'plane' : 'missile';
        } else {
          city.producing = this.rng.next() < 0.5 ? 'artillery' : 'infantry';
        }
      }
    }

    // 2. Act with each unit belonging to factionId
    const unitIds = [...this.units.values()].filter((u) => u.owner === factionId && !u.loadedOn).map((u) => u.id);
    for (const uid of unitIds) {
      const unit = this.units.get(uid);
      if (!unit || unit.loadedOn) continue;
      const spec = UNIT_TYPES[unit.type];

      // Attack if a juicy target is already in range
      const immediateTargets = this.getAttackableTargets(unit);
      if (immediateTargets.length > 0) {
        immediateTargets.sort((a, b) => a.hp - b.hp);
        this.attackUnit(unit.id, immediateTargets[0].id);
        continue;
      }

      // Otherwise choose best reachable hex toward nearest objective
      const reachable = this.getReachableHexes(unit);
      if (reachable.size === 0) continue;

      // Low fuel? Return to friendly city/carrier!
      const needFuel = unit.fuel !== null && unit.fuel <= Math.ceil(unit.maxFuel * 0.45);
      const goals = [];

      if (needFuel) {
        for (const c of this.cities.values()) {
          if (c.owner === factionId && (spec.domain !== 'naval' || c.coastal)) {
            goals.push({ col: c.col, row: c.row, weight: 50 });
          }
        }
        if (spec.domain === 'air') {
          for (const u of this.units.values()) {
            if (u.owner === factionId && u.type === 'carrier') {
              goals.push({ col: u.col, row: u.row, weight: 45 });
            }
          }
        }
      } else {
        if (spec.canCapture) {
          for (const c of this.cities.values()) {
            if (c.owner !== factionId) {
              goals.push({ col: c.col, row: c.row, weight: c.owner === 0 ? 40 : 35 });
            }
          }
        }
        for (const other of this.units.values()) {
          if (other.owner !== factionId && !other.loadedOn) {
            goals.push({ col: other.col, row: other.row, weight: 25 });
          }
        }
      }

      if (goals.length === 0) continue;

      let bestStep = null;
      let bestScore = -Infinity;
      for (const cand of reachable.values()) {
        // Immediate city capture is top priority for infantry!
        const city = this.getCity(cand.col, cand.row);
        if (city && city.owner !== factionId && spec.canCapture) {
          bestStep = cand;
          break;
        }
        let score = -Infinity;
        for (const g of goals) {
          const d = hexDistance(cand, g, this.cols, this.wrapX);
          const s = g.weight - d * 4;
          if (s > score) score = s;
        }
        // Slight preference for trees defense for infantry
        const t = this.getTile(cand.col, cand.row)?.terrain;
        if (spec.domain === 'land' && t === 'trees' && !spec.slowInTrees) score += 2;

        if (score > bestScore) {
          bestScore = score;
          bestStep = cand;
        }
      }

      if (bestStep) {
        this.moveUnit(unit.id, bestStep.col, bestStep.row);
        // Check if an enemy is now in range after moving
        const afterTargets = this.getAttackableTargets(unit);
        if (afterTargets.length > 0 && !unit.hasAttacked) {
          afterTargets.sort((a, b) => a.hp - b.hp);
          this.attackUnit(unit.id, afterTargets[0].id);
        }
      }
    }
  }

  /**
   * Check global victory conditions.
   */
  checkVictory() {
    if (this.winner) return this.winner;

    const totalCities = this.cities.size;
    const stats = this.getFactionStats();
    const aliveFactions = stats.filter((s) => s.cities > 0 || s.units > 0);

    for (const s of stats) {
      if (totalCities > 0 && s.cities === totalCities) {
        this.winner = s.id;
        this.pushNews(`🏆 ${s.name} captured all cities and achieved World Domination!`, 'victory');
        return this.winner;
      }
    }

    if (aliveFactions.length === 1) {
      this.winner = aliveFactions[0].id;
      this.pushNews(`🏆 ${aliveFactions[0].name} eliminated all rivals and achieved World Domination!`, 'victory');
      return this.winner;
    }

    return 0;
  }

  getFactionStats() {
    return this.activeFactions.map((id) => {
      let cities = 0;
      for (const c of this.cities.values()) if (c.owner === id) cities++;
      let units = 0;
      for (const u of this.units.values()) if (u.owner === id) units++;
      return {
        id,
        name: FACTIONS[id].name,
        color: FACTIONS[id].color,
        cities,
        units,
      };
    });
  }

  /**
   * Serializes the full campaign state for localStorage Save/Load.
   */
  serializeState() {
    return {
      version: 2,
      presetId: this.presetId,
      worldSizeId: this.worldSizeId,
      cols: this.cols,
      rows: this.rows,
      wrapX: this.wrapX,
      fogEnabled: this.fogEnabled,
      seed: this.seed,
      activeFactions: [...this.activeFactions],
      turn: this.turn,
      currentFaction: this.currentFaction,
      nextUnitId: this.nextUnitId,
      winner: this.winner,
      news: this.news.slice(-30),
      tiles: this.tiles.map((t) => t.terrain),
      cities: [...this.cities.values()].map((c) => ({ ...c })),
      units: [...this.units.values()].map((u) => ({ ...u, cargo: [...u.cargo] })),
      explored: Object.fromEntries([...this.explored.entries()].map(([f, set]) => [f, [...set]])),
    };
  }

  /**
   * Restores a saved campaign snapshot cleanly.
   */
  loadState(raw) {
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!data || !Array.isArray(data.tiles) || !data.cols || !data.rows) {
      throw new Error('Invalid JWorld Domination save payload');
    }
    this.presetId = data.presetId || 'archipelago';
    this.worldSizeId = data.worldSizeId || 'standard';
    this.cols = data.cols;
    this.rows = data.rows;
    this.wrapX = data.wrapX ?? true;
    this.fogEnabled = Boolean(data.fogEnabled);
    this.seed = data.seed ?? 1999;
    this.activeFactions = Array.isArray(data.activeFactions) ? [...data.activeFactions] : [1, 2];
    this.turn = data.turn ?? 1;
    this.currentFaction = data.currentFaction ?? 1;
    this.nextUnitId = data.nextUnitId ?? 1;
    this.winner = data.winner ?? 0;
    this.news = Array.isArray(data.news) ? data.news.slice(-30) : [];

    this.tiles = new Array(this.rows * this.cols);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        this.tiles[r * this.cols + c] = { col: c, row: r, terrain: data.tiles[r * this.cols + c] || 'water' };
      }
    }
    this.computeMainOcean();

    this.cities = new Map();
    for (const c of data.cities || []) {
      this.cities.set(hexKey(c.col, c.row), { ...c, coastal: this.isCoastal(c.col, c.row) });
    }
    this.units = new Map();
    for (const u of data.units || []) {
      this.units.set(u.id, { ...u, cargo: Array.isArray(u.cargo) ? [...u.cargo] : [] });
    }
    this.explored = new Map();
    for (const f of this.activeFactions) {
      const saved = data.explored?.[f] || data.explored?.[String(f)] || [];
      this.explored.set(f, new Set(saved));
    }
    this.updateFog(1);
    return true;
  }
}
