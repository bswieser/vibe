/**
 * @file ShadowsOverSahran/sahran-engine.js
 * @description Pure zero-DOM tactical RPG engine for Shadows over Sahran: Act 1 — The Traitor's Return.
 * Supports deterministic seeded RNG, isometric grid state, AP movement & pathfinding,
 * abilities (Power Cleave, Bulwark, Fireball, Arcane Shift, Acid Dagger),
 * destructible acidic cover & acid pool hazards, Passive Reveal clues,
 * the Deduction Board with tactical bonuses, enemy AI, and win/loss/restart.
 */

export const TILE_W = 64;
export const TILE_H = 32;
export const GRID_SIZE = 12;

export const COLORS = Object.freeze({
    GRASS: '#3a4a2a',
    DIRT: '#4a3a2a',
    WATER: '#1e3a5f',
    CULT_IRON: '#2d2d2d',
    ACID: '#4ade80',
    PLAYER: '#c5a059',
    ENEMY: '#9e1b1b',
    BOSS: '#6d28d9',
    COVER: '#5d4037'
});

export const TEAM = Object.freeze({
    PLAYER: 'PLAYER',
    ENEMY: 'ENEMY'
});

export const GAME_STATUS = Object.freeze({
    PLAYING: 'PLAYING',
    VICTORY: 'VICTORY',
    DEFEAT: 'DEFEAT'
});

export const CLUE_DEFS = Object.freeze([
    {
        id: 'clue_1',
        title: 'Silt-Stained Journal',
        text: "Blake's journal found in the silt."
    },
    {
        id: 'clue_2',
        title: 'Alchemical Residue',
        text: 'Scent of burnt honey and vinegar near the docks.'
    },
    {
        id: 'clue_3',
        title: 'Patrol Roster',
        text: 'A list of village patrol shifts.'
    }
]);

export const DEDUCTION_DEFS = Object.freeze([
    {
        id: 'alchemical_sabotage',
        pair: ['clue_1', 'clue_2'],
        title: 'The Alchemical Sabotage',
        summary: "Blake's journal logs shipments of burnt-honey reagents — the exact corrosive brew coating the Black Dragon Boys' blades.",
        bonusKey: 'acidWard',
        bonusLabel: 'Acid Ward: Halves acid hazard damage & reduces Acid Dagger hits by 3.'
    },
    {
        id: 'inside_betrayal',
        pair: ['clue_1', 'clue_3'],
        title: 'Inside Betrayal',
        summary: 'Blake annotated the village watch shifts in his own hand, guiding the cultists past every lantern post.',
        bonusKey: 'blakeWeakness',
        bonusLabel: "Traitor's Tell: Champions deal +10 bonus damage against Blake (Traitor)."
    },
    {
        id: 'dockside_ambush',
        pair: ['clue_2', 'clue_3'],
        title: 'The Dockside Ambush',
        summary: 'The acid raid was timed to the dock watch turnover. Anticipating their rhythm gives your champions the initiative.',
        bonusKey: 'tacticalSurge',
        bonusLabel: 'Tactical Surge: Living Champions immediately gain +2 AP.'
    }
]);

/**
 * Deterministic Mulberry32 PRNG.
 * @param {number} seed
 * @returns {() => number}
 */
export function createRng(seed = 1337) {
    let a = (seed >>> 0) || 1;
    return function nextRandom() {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Manhattan distance between two grid coordinates.
 */
export function manhattanDistance(ax, ay, bx, by) {
    return Math.abs(ax - bx) + Math.abs(ay - by);
}

/**
 * Return canonical ability definitions for a unit.
 */
export function createAbilitiesForUnit(name, team) {
    if (team === TEAM.ENEMY) {
        const isBoss = name.includes('Blake');
        return [
            {
                id: 'acid_dagger',
                name: 'Acid Dagger',
                kind: 'attack',
                cost: 2,
                range: 1,
                dmg: isBoss ? 18 : 15,
                variance: 0,
                icon: '🗡️',
                canHitCover: false,
                description: 'Corrosive melee strike that splashes acid onto nearby cover.'
            }
        ];
    }
    if (name === 'Kaelen (Warrior)') {
        return [
            {
                id: 'power_cleave',
                name: 'Power Cleave',
                kind: 'attack',
                cost: 3,
                range: 1,
                dmg: 35,
                variance: 10,
                icon: '⚔️',
                canHitCover: true,
                description: 'Heavy melee strike (35-44 dmg) against an adjacent enemy or cover.'
            },
            {
                id: 'bulwark',
                name: 'Bulwark',
                kind: 'buff',
                cost: 2,
                range: 0,
                dmg: 0,
                variance: 0,
                shieldAmount: 20,
                icon: '🛡️',
                canHitCover: false,
                description: 'Raise tower shield: halves incoming damage & absorbs 20 dmg until next turn.'
            }
        ];
    }
    if (name === 'Mira (Mage)') {
        return [
            {
                id: 'fireball',
                name: 'Fireball',
                kind: 'attack',
                cost: 4,
                range: 5,
                dmg: 40,
                variance: 10,
                icon: '🔥',
                canHitCover: true,
                description: 'Hurl arcane fire up to 5 tiles away (40-49 dmg) at a foe or cover.'
            },
            {
                id: 'arcane_shift',
                name: 'Arcane Shift',
                kind: 'teleport',
                cost: 2,
                range: 4,
                dmg: 0,
                variance: 0,
                icon: '✨',
                canHitCover: false,
                description: 'Teleport instantly to any unoccupied tile within 4 tiles.'
            }
        ];
    }
    return [
        {
            id: 'strike',
            name: 'Strike',
            kind: 'attack',
            cost: 2,
            range: 1,
            dmg: 20,
            variance: 10,
            icon: '🗡️',
            canHitCover: true,
            description: 'Basic melee strike (20-29 dmg).'
        }
    ];
}

export class Cover {
    constructor(x, y, hp = 40) {
        this.x = x;
        this.y = y;
        this.hp = hp;
        this.maxHp = hp;
        this.isAcidic = false;
    }
}

export class Unit {
    constructor(id, name, x, y, type, hp, maxHp, ap, team) {
        this.id = id;
        this.name = name;
        this.x = x;
        this.y = y;
        this.type = type;
        this.hp = hp;
        this.maxHp = maxHp;
        this.ap = ap;
        this.maxAp = ap;
        this.team = team;
        this.isDead = false;
        this.bulwarkActive = false;
        this.shieldHp = 0;
        this.abilities = createAbilitiesForUnit(name, team);
    }
}

const RESERVED_SPAWNS = [
    [1, 1], [1, 2], [2, 1], [2, 2], [1, 3],
    [8, 8], [9, 5], [10, 10],
    [7, 8], [8, 7], [9, 6], [9, 10], [10, 9]
];

function isReserved(x, y) {
    return RESERVED_SPAWNS.some(([rx, ry]) => rx === x && ry === y);
}

/**
 * Pure zero-DOM tactical RPG engine for Shadows over Sahran.
 */
export class SahranEngine {
    constructor(options = {}) {
        this.gridSize = GRID_SIZE;
        this.logLimit = options.logLimit || 80;
        this.reset(options);
    }

    reset(options = {}) {
        const seed = typeof options.seed === 'number'
            ? (options.seed >>> 0)
            : ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);
        this.seed = seed || 1337;
        this.rng = createRng(this.seed);

        this.grid = [];
        this.units = [];
        this.selectedUnitId = 1; // Auto-select Kaelen at start
        this.armedAbilityIndex = null;
        this.turn = TEAM.PLAYER;
        this.turnNumber = 1;
        this.status = GAME_STATUS.PLAYING;
        this.enemyQueue = [];
        this.logs = [];
        this.events = []; // Recent visual FX events consumed by UI

        this.clues = CLUE_DEFS.map(c => ({
            ...c,
            discovered: false,
            tile: null
        }));
        this.selectedClueIds = [];
        this.solvedDeductions = [];
        this.bonuses = {
            acidWard: false,
            blakeWeakness: false,
            tacticalSurge: false
        };

        this._buildGrid();
        this._spawnUnits();
        this._placeGuaranteedClues();
        this._pushLog('Welcome, Warden. Defend the fishing village against the Black Dragon Boys.', 'info');

        // Run initial passive reveal around starting champions
        for (const u of this.getLivingUnits(TEAM.PLAYER)) {
            this.checkPassiveReveal(u);
        }

        return this.getSnapshot();
    }

    _buildGrid() {
        this.grid = [];
        for (let x = 0; x < this.gridSize; x++) {
            const col = [];
            for (let y = 0; y < this.gridSize; y++) {
                const isDirt = this.rng() > 0.8;
                const hasCover = !isReserved(x, y) && this.rng() > 0.85;
                col.push({
                    x,
                    y,
                    type: isDirt ? 'DIRT' : 'GRASS',
                    clueId: null,
                    revealed: false,
                    acidPool: false,
                    cover: hasCover ? new Cover(x, y, 40) : null
                });
            }
            this.grid.push(col);
        }
    }

    _spawnUnits() {
        this.units = [
            new Unit(1, 'Kaelen (Warrior)', 1, 1, 'WARRIOR', 120, 120, 6, TEAM.PLAYER),
            new Unit(2, 'Mira (Mage)', 1, 2, 'MAGE', 80, 80, 8, TEAM.PLAYER),
            new Unit(3, 'Cultist Grunt', 8, 8, 'CULTIST', 45, 45, 4, TEAM.ENEMY),
            new Unit(4, 'Cultist Grunt', 9, 5, 'CULTIST', 45, 45, 4, TEAM.ENEMY),
            new Unit(5, 'Blake (Traitor)', 10, 10, 'BOSS', 200, 200, 6, TEAM.ENEMY)
        ];
    }

    _placeGuaranteedClues() {
        // Place all 3 clues on distinct open, non-spawn tiles distributed across the map
        const zones = [
            { id: 'clue_1', minX: 2, maxX: 5, minY: 1, maxY: 5 },
            { id: 'clue_2', minX: 4, maxX: 8, minY: 4, maxY: 9 },
            { id: 'clue_3', minX: 6, maxX: 10, minY: 1, maxY: 7 }
        ];

        const occupied = new Set(this.units.map(u => `${u.x},${u.y}`));
        const usedClueTiles = new Set();

        for (const z of zones) {
            const candidates = [];
            for (let x = z.minX; x <= z.maxX; x++) {
                for (let y = z.minY; y <= z.maxY; y++) {
                    const cell = this.grid[x][y];
                    const key = `${x},${y}`;
                    if (!occupied.has(key) && !usedClueTiles.has(key) && !cell.cover) {
                        candidates.push(cell);
                    }
                }
            }
            // Fallback: any open non-spawn tile
            if (candidates.length === 0) {
                for (let x = 2; x < this.gridSize; x++) {
                    for (let y = 0; y < this.gridSize; y++) {
                        const cell = this.grid[x][y];
                        const key = `${x},${y}`;
                        if (!occupied.has(key) && !usedClueTiles.has(key) && !cell.cover) {
                            candidates.push(cell);
                        }
                    }
                }
            }
            if (candidates.length > 0) {
                const chosen = candidates[Math.floor(this.rng() * candidates.length)];
                chosen.clueId = z.id;
                usedClueTiles.add(`${chosen.x},${chosen.y}`);
                const clueObj = this.clues.find(c => c.id === z.id);
                if (clueObj) clueObj.tile = { x: chosen.x, y: chosen.y };
            }
        }
    }

    _pushLog(text, kind = 'info') {
        const entry = {
            id: this.logs.length + 1,
            turn: this.turnNumber,
            phase: this.turn,
            text,
            kind
        };
        this.logs.unshift(entry);
        if (this.logs.length > this.logLimit) {
            this.logs.length = this.logLimit;
        }
        return entry;
    }

    _emitEvent(type, payload) {
        this.events.push({ type, ...payload });
    }

    consumeEvents() {
        const copy = this.events.slice();
        this.events.length = 0;
        return copy;
    }

    inBounds(x, y) {
        return Number.isInteger(x) && Number.isInteger(y) &&
            x >= 0 && x < this.gridSize && y >= 0 && y < this.gridSize;
    }

    getCell(x, y) {
        if (!this.inBounds(x, y)) return null;
        return this.grid[x][y];
    }

    getUnit(unitId) {
        return this.units.find(u => u.id === unitId) || null;
    }

    getUnitAt(x, y) {
        return this.units.find(u => !u.isDead && u.x === x && u.y === y) || null;
    }

    getLivingUnits(team = null) {
        return this.units.filter(u => !u.isDead && (team ? u.team === team : true));
    }

    isWalkable(x, y, ignoreUnitId = null) {
        if (!this.inBounds(x, y)) return false;
        const cell = this.grid[x][y];
        if (cell.cover && cell.cover.hp > 0) return false;
        const occupant = this.getUnitAt(x, y);
        if (occupant && occupant.id !== ignoreUnitId) return false;
        return true;
    }

    selectUnit(unitId) {
        if (this.status !== GAME_STATUS.PLAYING || this.turn !== TEAM.PLAYER) {
            return { ok: false, reason: 'not_player_turn' };
        }
        const unit = this.getUnit(unitId);
        if (!unit || unit.isDead || unit.team !== TEAM.PLAYER) {
            return { ok: false, reason: 'invalid_unit' };
        }
        this.selectedUnitId = unit.id;
        this.armedAbilityIndex = null;
        this._pushLog(`Selected ${unit.name}.`, 'select');
        return { ok: true, unit };
    }

    deselectUnit() {
        this.selectedUnitId = null;
        this.armedAbilityIndex = null;
    }

    armAbility(abilityIndex) {
        if (this.status !== GAME_STATUS.PLAYING || this.turn !== TEAM.PLAYER) {
            return { ok: false, reason: 'not_player_turn' };
        }
        const unit = this.getUnit(this.selectedUnitId);
        if (!unit || unit.isDead || unit.team !== TEAM.PLAYER) {
            return { ok: false, reason: 'no_unit_selected' };
        }
        const abi = unit.abilities[abilityIndex];
        if (!abi) {
            return { ok: false, reason: 'invalid_ability' };
        }
        if (unit.ap < abi.cost) {
            this._pushLog(`Not enough AP for ${abi.name}.`, 'warn');
            return { ok: false, reason: 'insufficient_ap' };
        }

        // Self-buffs activate immediately
        if (abi.kind === 'buff') {
            return this.useAbility(unit.id, abilityIndex);
        }

        // Toggle off if clicking the same armed ability without auto-firing
        const targets = this.getAbilityTargets(unit.id, abilityIndex);
        if (targets.length === 0) {
            this._pushLog(`No valid target in range for ${abi.name}.`, 'warn');
            this.armedAbilityIndex = null;
            return { ok: false, reason: 'no_target_in_range' };
        }

        this.armedAbilityIndex = abilityIndex;
        return { ok: true, armed: true, ability: abi, targets };
    }

    cancelArmedAbility() {
        this.armedAbilityIndex = null;
    }

    /**
     * Shortest-path BFS reachable tiles for a unit within its AP budget.
     * @returns {Array<{x: number, y: number, cost: number}>}
     */
    getReachableTiles(unitId, maxStepsOverride = null) {
        const unit = this.getUnit(unitId);
        if (!unit || unit.isDead) return [];
        const maxSteps = maxStepsOverride !== null ? Math.min(unit.ap, maxStepsOverride) : unit.ap;
        if (maxSteps <= 0) return [];

        const visited = new Map();
        const startKey = `${unit.x},${unit.y}`;
        visited.set(startKey, 0);
        const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
        const results = [];
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

        while (queue.length > 0) {
            const cur = queue.shift();
            if (cur.cost >= maxSteps) continue;

            for (const [dx, dy] of dirs) {
                const nx = cur.x + dx;
                const ny = cur.y + dy;
                const key = `${nx},${ny}`;
                if (visited.has(key)) continue;
                if (!this.isWalkable(nx, ny, unit.id)) continue;

                const nextCost = cur.cost + 1;
                visited.set(key, nextCost);
                results.push({ x: nx, y: ny, cost: nextCost });
                queue.push({ x: nx, y: ny, cost: nextCost });
            }
        }
        return results;
    }

    /**
     * Move a player unit to (targetX, targetY) along a valid walkable path within AP.
     */
    moveUnit(unitId, targetX, targetY) {
        if (this.status !== GAME_STATUS.PLAYING) {
            return { ok: false, reason: 'game_over' };
        }
        const unit = this.getUnit(unitId);
        if (!unit || unit.isDead) {
            return { ok: false, reason: 'invalid_unit' };
        }
        if (unit.team === TEAM.PLAYER && this.turn !== TEAM.PLAYER) {
            return { ok: false, reason: 'not_player_turn' };
        }
        if (!this.inBounds(targetX, targetY)) {
            return { ok: false, reason: 'out_of_bounds' };
        }

        const reachable = this.getReachableTiles(unit.id);
        const dest = reachable.find(t => t.x === targetX && t.y === targetY);
        if (!dest) {
            return { ok: false, reason: 'unreachable' };
        }

        const from = { x: unit.x, y: unit.y };
        unit.x = targetX;
        unit.y = targetY;
        unit.ap -= dest.cost;
        this.armedAbilityIndex = null;

        this._pushLog(`${unit.name} moves to [${targetX}, ${targetY}] (-${dest.cost} AP).`, 'move');
        this._emitEvent('move', { unitId: unit.id, from, to: { x: targetX, y: targetY } });

        // Acid pool hazard check
        let acidDamage = 0;
        const cell = this.grid[targetX][targetY];
        if (cell.acidPool) {
            acidDamage = this._applyDamage(unit, 8, { isAcid: true });
            this._pushLog(`${unit.name} steps into sizzling acid for ${acidDamage} damage!`, 'acid');
            this._emitEvent('floatingText', { x: targetX, y: targetY, text: `-${acidDamage} ACID`, color: COLORS.ACID });
            if (unit.isDead) {
                this._pushLog(`${unit.name} has fallen to the acid!`, 'death');
                if (this.selectedUnitId === unit.id) this._autoSelectNextChampion();
                this._checkGameOver();
            }
        }

        const revealedClues = unit.team === TEAM.PLAYER && !unit.isDead
            ? this.checkPassiveReveal(unit)
            : [];

        return { ok: true, cost: dest.cost, acidDamage, revealedClues };
    }

    /**
     * Compute valid target descriptors for a unit's ability.
     */
    getAbilityTargets(unitId, abilityIndex) {
        const unit = this.getUnit(unitId);
        if (!unit || unit.isDead) return [];
        const abi = unit.abilities[abilityIndex];
        if (!abi) return [];

        if (abi.kind === 'buff') {
            return [{ x: unit.x, y: unit.y, targetType: 'self', unitId: unit.id }];
        }

        if (abi.kind === 'teleport') {
            const tiles = [];
            for (let x = 0; x < this.gridSize; x++) {
                for (let y = 0; y < this.gridSize; y++) {
                    const d = manhattanDistance(unit.x, unit.y, x, y);
                    if (d >= 1 && d <= abi.range && this.isWalkable(x, y)) {
                        tiles.push({ x, y, targetType: 'tile' });
                    }
                }
            }
            return tiles;
        }

        // Attack targets: enemies in range + destructible cover in range (if canHitCover)
        const targets = [];
        const enemyTeam = unit.team === TEAM.PLAYER ? TEAM.ENEMY : TEAM.PLAYER;
        for (const other of this.getLivingUnits(enemyTeam)) {
            if (manhattanDistance(unit.x, unit.y, other.x, other.y) <= abi.range) {
                targets.push({ x: other.x, y: other.y, targetType: 'unit', unitId: other.id });
            }
        }
        if (abi.canHitCover) {
            for (let x = 0; x < this.gridSize; x++) {
                for (let y = 0; y < this.gridSize; y++) {
                    const cell = this.grid[x][y];
                    if (cell.cover && cell.cover.hp > 0 && manhattanDistance(unit.x, unit.y, x, y) <= abi.range) {
                        targets.push({ x, y, targetType: 'cover' });
                    }
                }
            }
        }
        return targets;
    }

    /**
     * Execute a unit's ability on an optional target coordinate {x, y}.
     */
    useAbility(unitId, abilityIndex, targetCoord = null) {
        if (this.status !== GAME_STATUS.PLAYING) {
            return { ok: false, reason: 'game_over' };
        }
        const unit = this.getUnit(unitId);
        if (!unit || unit.isDead) {
            return { ok: false, reason: 'invalid_unit' };
        }
        if (unit.team === TEAM.PLAYER && this.turn !== TEAM.PLAYER) {
            return { ok: false, reason: 'not_player_turn' };
        }
        const abi = unit.abilities[abilityIndex];
        if (!abi) {
            return { ok: false, reason: 'invalid_ability' };
        }
        if (unit.ap < abi.cost) {
            this._pushLog(`Not enough AP for ${abi.name}.`, 'warn');
            return { ok: false, reason: 'insufficient_ap' };
        }

        // 1. Buff ability (Bulwark)
        if (abi.kind === 'buff') {
            unit.ap -= abi.cost;
            unit.bulwarkActive = true;
            unit.shieldHp = Math.max(unit.shieldHp, abi.shieldAmount || 20);
            this.armedAbilityIndex = null;
            this._pushLog(`${unit.name} raises ${abi.name}! (50% damage reduction + ${unit.shieldHp} shield until next turn).`, 'buff');
            this._emitEvent('floatingText', { x: unit.x, y: unit.y, text: 'BULWARK', color: COLORS.PLAYER });
            return { ok: true, kind: 'buff', shieldHp: unit.shieldHp };
        }

        // 2. Teleport ability (Arcane Shift)
        if (abi.kind === 'teleport') {
            if (!targetCoord || !this.inBounds(targetCoord.x, targetCoord.y)) {
                return { ok: false, reason: 'target_required' };
            }
            const dist = manhattanDistance(unit.x, unit.y, targetCoord.x, targetCoord.y);
            if (dist < 1 || dist > abi.range || !this.isWalkable(targetCoord.x, targetCoord.y)) {
                this._pushLog(`Cannot ${abi.name} to [${targetCoord.x}, ${targetCoord.y}].`, 'warn');
                return { ok: false, reason: 'invalid_target' };
            }
            const from = { x: unit.x, y: unit.y };
            unit.ap -= abi.cost;
            unit.x = targetCoord.x;
            unit.y = targetCoord.y;
            this.armedAbilityIndex = null;
            this._pushLog(`${unit.name} casts ${abi.name} to [${targetCoord.x}, ${targetCoord.y}]!`, 'magic');
            this._emitEvent('floatingText', { x: unit.x, y: unit.y, text: 'SHIFT', color: '#38bdf8' });

            let acidDamage = 0;
            const destCell = this.grid[unit.x][unit.y];
            if (destCell.acidPool) {
                acidDamage = this._applyDamage(unit, 8, { isAcid: true });
                this._pushLog(`${unit.name} lands in sizzling acid for ${acidDamage} damage!`, 'acid');
                this._emitEvent('floatingText', { x: unit.x, y: unit.y, text: `-${acidDamage} ACID`, color: COLORS.ACID });
                if (unit.isDead) {
                    this._pushLog(`${unit.name} has fallen!`, 'death');
                    if (this.selectedUnitId === unit.id) this._autoSelectNextChampion();
                    this._checkGameOver();
                }
            }

            const revealedClues = !unit.isDead ? this.checkPassiveReveal(unit) : [];
            return { ok: true, kind: 'teleport', from, to: { x: unit.x, y: unit.y }, acidDamage, revealedClues };
        }

        // 3. Attack ability (Power Cleave, Fireball, Strike, Acid Dagger)
        const validTargets = this.getAbilityTargets(unit.id, abilityIndex);
        let chosen = null;

        if (targetCoord) {
            chosen = validTargets.find(t => t.x === targetCoord.x && t.y === targetCoord.y) || null;
            if (!chosen) {
                this._pushLog(`Target [${targetCoord.x}, ${targetCoord.y}] is out of range for ${abi.name}.`, 'warn');
                return { ok: false, reason: 'invalid_target' };
            }
        } else {
            // Auto-pick nearest enemy target if no coordinate specified (preserves original quick-cast behavior)
            const enemyTargets = validTargets.filter(t => t.targetType === 'unit');
            if (enemyTargets.length > 0) {
                enemyTargets.sort((a, b) =>
                    manhattanDistance(unit.x, unit.y, a.x, a.y) - manhattanDistance(unit.x, unit.y, b.x, b.y)
                );
                chosen = enemyTargets[0];
            } else {
                this._pushLog(`No enemy in range for ${abi.name}.`, 'warn');
                return { ok: false, reason: 'no_target_in_range' };
            }
        }

        unit.ap -= abi.cost;
        this.armedAbilityIndex = null;

        const variance = abi.variance ? Math.floor(this.rng() * abi.variance) : 0;
        let rawDmg = abi.dmg + variance;

        if (chosen.targetType === 'cover') {
            const cell = this.grid[chosen.x][chosen.y];
            cell.cover.hp = Math.max(0, cell.cover.hp - rawDmg);
            const destroyed = cell.cover.hp <= 0;
            this._pushLog(
                `${unit.name} uses ${abi.name} on cover at [${chosen.x}, ${chosen.y}] for ${rawDmg} damage${destroyed ? ' — shattered!' : '.'}`,
                'combat'
            );
            this._emitEvent('floatingText', { x: chosen.x, y: chosen.y, text: `-${rawDmg}`, color: '#fbbf24' });
            if (destroyed && cell.cover.isAcidic) {
                cell.acidPool = true;
                this._pushLog(`Acidic cover ruptures into a sizzling acid pool at [${chosen.x}, ${chosen.y}]!`, 'acid');
            }
            return { ok: true, kind: 'attack', targetType: 'cover', damage: rawDmg, destroyed };
        }

        // Unit target
        const target = this.getUnit(chosen.unitId);
        if (unit.team === TEAM.PLAYER && target.type === 'BOSS' && this.bonuses.blakeWeakness) {
            rawDmg += 10;
        }

        const dealt = this._applyDamage(target, rawDmg, { isAcidDagger: abi.id === 'acid_dagger' });
        this._pushLog(`${unit.name} uses ${abi.name} on ${target.name} for ${dealt} damage!`, 'combat');
        this._emitEvent('floatingText', { x: target.x, y: target.y, text: `-${dealt}`, color: '#f87171' });

        let splashedCovers = [];
        if (abi.id === 'acid_dagger') {
            splashedCovers = this._applyAcidSplash(unit.x, unit.y);
        }

        if (target.isDead) {
            this._pushLog(`${target.name} has fallen.`, 'death');
            if (this.selectedUnitId === target.id) {
                this._autoSelectNextChampion();
            }
        }

        const gameStatus = this._checkGameOver();
        return {
            ok: true,
            kind: 'attack',
            targetType: 'unit',
            targetId: target.id,
            damage: dealt,
            targetDefeated: target.isDead,
            splashedCovers,
            status: gameStatus
        };
    }

    _applyDamage(target, rawAmount, opts = {}) {
        let dmg = rawAmount;
        if (target.team === TEAM.PLAYER && this.bonuses.acidWard) {
            if (opts.isAcid) dmg = Math.max(1, Math.floor(dmg / 2));
            if (opts.isAcidDagger) dmg = Math.max(1, dmg - 3);
        }
        if (target.bulwarkActive) {
            dmg = Math.ceil(dmg * 0.5);
            if (target.shieldHp > 0) {
                const absorbed = Math.min(target.shieldHp, dmg);
                target.shieldHp -= absorbed;
                dmg -= absorbed;
            }
        }
        target.hp = Math.max(0, target.hp - dmg);
        if (target.hp <= 0) {
            target.isDead = true;
            target.bulwarkActive = false;
            target.shieldHp = 0;
        }
        return dmg;
    }

    _applyAcidSplash(cx, cy) {
        const affected = [];
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                const nx = cx + dx;
                const ny = cy + dy;
                if (!this.inBounds(nx, ny)) continue;
                const cell = this.grid[nx][ny];
                if (cell.cover && cell.cover.hp > 0) {
                    cell.cover.isAcidic = true;
                    cell.cover.hp = Math.max(0, cell.cover.hp - 10);
                    const dissolved = cell.cover.hp <= 0;
                    if (dissolved) {
                        cell.acidPool = true;
                        this._pushLog(`Acid dissolves cover at [${nx}, ${ny}] into a sizzling pool!`, 'acid');
                    } else {
                        this._pushLog(`Acid splashes onto cover at [${nx}, ${ny}] (${cell.cover.hp} HP left)!`, 'acid');
                    }
                    this._emitEvent('floatingText', { x: nx, y: ny, text: 'SIZZLE!', color: COLORS.ACID });
                    affected.push({ x: nx, y: ny, hp: cell.cover.hp, dissolved });
                }
            }
        }
        return affected;
    }

    checkPassiveReveal(unit) {
        const found = [];
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                const nx = unit.x + dx;
                const ny = unit.y + dy;
                if (!this.inBounds(nx, ny)) continue;
                const cell = this.grid[nx][ny];
                if (cell.clueId && !cell.revealed) {
                    cell.revealed = true;
                    const clue = this.discoverClue(cell.clueId);
                    if (clue) {
                        found.push(clue);
                        this._pushLog(`Passive Reveal: Discovered "${clue.title}" — ${clue.text}`, 'clue');
                        this._emitEvent('floatingText', { x: nx, y: ny, text: 'CLUE FOUND!', color: '#facc15' });
                    }
                }
            }
        }
        return found;
    }

    discoverClue(clueId) {
        const clue = this.clues.find(c => c.id === clueId);
        if (!clue) return null;
        clue.discovered = true;
        return clue;
    }

    toggleClueSelection(clueId) {
        const clue = this.clues.find(c => c.id === clueId && c.discovered);
        if (!clue) return { ok: false, reason: 'clue_not_discovered' };

        const idx = this.selectedClueIds.indexOf(clueId);
        if (idx >= 0) {
            this.selectedClueIds.splice(idx, 1);
            return { ok: true, selectedClueIds: [...this.selectedClueIds] };
        }
        if (this.selectedClueIds.length >= 2) {
            this.selectedClueIds.shift();
        }
        this.selectedClueIds.push(clueId);
        return { ok: true, selectedClueIds: [...this.selectedClueIds] };
    }

    clearClueSelection() {
        this.selectedClueIds = [];
    }

    deduceSelected() {
        if (this.selectedClueIds.length !== 2) {
            return { ok: false, reason: 'need_two_clues' };
        }
        const [a, b] = this.selectedClueIds;
        const result = this.deducePair(a, b);
        this.selectedClueIds = [];
        return result;
    }

    deducePair(clueIdA, clueIdB) {
        if (!clueIdA || !clueIdB || clueIdA === clueIdB) {
            return { ok: false, reason: 'invalid_pair' };
        }
        const clueA = this.clues.find(c => c.id === clueIdA && c.discovered);
        const clueB = this.clues.find(c => c.id === clueIdB && c.discovered);
        if (!clueA || !clueB) {
            return { ok: false, reason: 'clue_not_discovered' };
        }

        const sorted = [clueIdA, clueIdB].sort();
        const def = DEDUCTION_DEFS.find(d => {
            const p = [...d.pair].sort();
            return p[0] === sorted[0] && p[1] === sorted[1];
        });

        if (!def) {
            return { ok: false, reason: 'no_match' };
        }
        if (this.solvedDeductions.includes(def.id)) {
            return { ok: true, alreadySolved: true, realization: def };
        }

        this.solvedDeductions.push(def.id);
        this.bonuses[def.bonusKey] = true;

        if (def.bonusKey === 'tacticalSurge') {
            for (const u of this.getLivingUnits(TEAM.PLAYER)) {
                u.ap = Math.min(u.maxAp + 2, u.ap + 2);
            }
        }

        this._pushLog(`Deduction Unlocked: "${def.title}" — ${def.bonusLabel}`, 'clue');
        return { ok: true, alreadySolved: false, realization: def };
    }

    /**
     * Begin the Enemy Phase. Safe even if 0 enemies remain (immediately triggers victory / returns).
     */
    endPlayerTurn() {
        if (this.status !== GAME_STATUS.PLAYING || this.turn !== TEAM.PLAYER) {
            return { ok: false, reason: 'not_player_turn' };
        }
        this.selectedUnitId = null;
        this.armedAbilityIndex = null;

        const gameStatus = this._checkGameOver();
        if (gameStatus !== GAME_STATUS.PLAYING) {
            return { ok: true, status: gameStatus, enemyCount: 0 };
        }

        this.turn = TEAM.ENEMY;
        this.enemyQueue = this.getLivingUnits(TEAM.ENEMY).map(u => u.id);

        if (this.enemyQueue.length === 0) {
            this._finishEnemyPhase();
            return { ok: true, status: this.status, enemyCount: 0 };
        }

        return { ok: true, status: this.status, enemyCount: this.enemyQueue.length };
    }

    /**
     * Execute the next queued enemy's turn (used for animated stepping in UI or sequential tests).
     */
    stepEnemyAction() {
        if (this.status !== GAME_STATUS.PLAYING || this.turn !== TEAM.ENEMY) {
            return { done: true, status: this.status };
        }

        while (this.enemyQueue.length > 0) {
            const enemyId = this.enemyQueue.shift();
            const enemy = this.getUnit(enemyId);
            if (!enemy || enemy.isDead) continue;

            const actionReport = this._executeEnemyAI(enemy);
            const status = this._checkGameOver();

            if (status !== GAME_STATUS.PLAYING) {
                this.enemyQueue = [];
                return { done: true, status, action: actionReport };
            }

            if (this.enemyQueue.length === 0) {
                this._finishEnemyPhase();
                return { done: true, status: this.status, action: actionReport };
            }

            return { done: false, status: this.status, action: actionReport };
        }

        this._finishEnemyPhase();
        return { done: true, status: this.status };
    }

    /**
     * Synchronously execute the entire Enemy Phase (all queued enemies + transition back to Player).
     */
    runEnemyTurn() {
        const actions = [];
        if (this.turn === TEAM.PLAYER) {
            const started = this.endPlayerTurn();
            if (!started.ok) return { ok: false, reason: started.reason, actions };
        }
        while (this.turn === TEAM.ENEMY && this.status === GAME_STATUS.PLAYING) {
            const step = this.stepEnemyAction();
            if (step.action) actions.push(step.action);
            if (step.done) break;
        }
        return { ok: true, actions, status: this.status, turn: this.turn, turnNumber: this.turnNumber };
    }

    _executeEnemyAI(enemy) {
        const players = this.getLivingUnits(TEAM.PLAYER);
        if (players.length === 0) {
            return { enemyId: enemy.id, moved: false, attacked: false };
        }

        // Target nearest living player (tie-break by lowest HP, then ID)
        players.sort((a, b) => {
            const da = manhattanDistance(enemy.x, enemy.y, a.x, a.y);
            const db = manhattanDistance(enemy.x, enemy.y, b.x, b.y);
            if (da !== db) return da - db;
            if (a.hp !== b.hp) return a.hp - b.hp;
            return a.id - b.id;
        });
        const target = players[0];

        let moved = false;
        const from = { x: enemy.x, y: enemy.y };
        let dist = manhattanDistance(enemy.x, enemy.y, target.x, target.y);

        // Move toward target using BFS pathfinding (max 3 tiles/turn, reserving 2 AP if melee reachable)
        if (dist > 1 && enemy.ap > 0) {
            const path = this._findPathTowards(enemy, target.x, target.y);
            if (path.length > 0) {
                const maxMove = Math.min(3, enemy.ap);
                const attackCost = enemy.abilities[0]?.cost || 2;
                let steps = Math.min(path.length, maxMove);

                // If moving `path.length` puts us adjacent and leaves enough AP to attack, do so
                if (path.length <= enemy.ap - attackCost && path.length <= maxMove) {
                    steps = path.length;
                }

                for (let i = 0; i < steps; i++) {
                    const stepTile = path[i];
                    if (!this.isWalkable(stepTile.x, stepTile.y, enemy.id)) break;
                    enemy.x = stepTile.x;
                    enemy.y = stepTile.y;
                    enemy.ap -= 1;
                    moved = true;
                }
                if (moved) {
                    this._pushLog(`${enemy.name} advances to [${enemy.x}, ${enemy.y}].`, 'enemy');
                    this._emitEvent('move', { unitId: enemy.id, from, to: { x: enemy.x, y: enemy.y } });
                }
            }
        }

        // Attack if adjacent and enough AP
        let attacked = false;
        let attackResult = null;
        dist = manhattanDistance(enemy.x, enemy.y, target.x, target.y);
        const dagger = enemy.abilities[0];
        if (dagger && dist <= dagger.range && enemy.ap >= dagger.cost) {
            attackResult = this.useAbility(enemy.id, 0, { x: target.x, y: target.y });
            attacked = Boolean(attackResult.ok);
        }

        return {
            enemyId: enemy.id,
            targetId: target.id,
            moved,
            to: { x: enemy.x, y: enemy.y },
            attacked,
            attackResult
        };
    }

    /**
     * BFS shortest path from `unit` to any walkable tile adjacent to (goalX, goalY).
     */
    _findPathTowards(unit, goalX, goalY) {
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        const startKey = `${unit.x},${unit.y}`;
        const parent = new Map([[startKey, null]]);
        const queue = [{ x: unit.x, y: unit.y }];
        let bestGoal = null;
        let bestHeuristic = manhattanDistance(unit.x, unit.y, goalX, goalY);

        while (queue.length > 0) {
            const cur = queue.shift();
            const d = manhattanDistance(cur.x, cur.y, goalX, goalY);
            if (d === 1 && !(cur.x === unit.x && cur.y === unit.y)) {
                bestGoal = cur;
                break;
            }
            if (d < bestHeuristic && !(cur.x === unit.x && cur.y === unit.y)) {
                bestHeuristic = d;
                bestGoal = cur;
            }

            for (const [dx, dy] of dirs) {
                const nx = cur.x + dx;
                const ny = cur.y + dy;
                const key = `${nx},${ny}`;
                if (parent.has(key)) continue;
                if (!this.isWalkable(nx, ny, unit.id)) continue;
                parent.set(key, cur);
                queue.push({ x: nx, y: ny });
            }
        }

        if (!bestGoal) return [];
        const path = [];
        let node = bestGoal;
        while (node && !(node.x === unit.x && node.y === unit.y)) {
            path.unshift(node);
            node = parent.get(`${node.x},${node.y}`);
        }
        return path;
    }

    _finishEnemyPhase() {
        if (this._checkGameOver() !== GAME_STATUS.PLAYING) return;
        this.turn = TEAM.PLAYER;
        this.turnNumber += 1;
        for (const u of this.units) {
            if (!u.isDead) {
                u.ap = u.maxAp;
                if (u.team === TEAM.PLAYER) {
                    u.bulwarkActive = false;
                    u.shieldHp = 0;
                }
            }
        }
        this._autoSelectNextChampion();
        this._pushLog(`Turn ${this.turnNumber}: Player Phase begins. AP restored.`, 'turn');
    }

    _autoSelectNextChampion() {
        const alive = this.getLivingUnits(TEAM.PLAYER);
        this.selectedUnitId = alive.length > 0 ? alive[0].id : null;
        this.armedAbilityIndex = null;
    }

    _checkGameOver() {
        const alivePlayers = this.getLivingUnits(TEAM.PLAYER);
        const aliveEnemies = this.getLivingUnits(TEAM.ENEMY);

        if (aliveEnemies.length === 0) {
            if (this.status !== GAME_STATUS.VICTORY) {
                this.status = GAME_STATUS.VICTORY;
                this._pushLog('Victory! Blake and the Black Dragon Boys have been routed from Sahran!', 'victory');
            }
        } else if (alivePlayers.length === 0) {
            if (this.status !== GAME_STATUS.DEFEAT) {
                this.status = GAME_STATUS.DEFEAT;
                this._pushLog('Defeat! The Wardens of Sahran have fallen.', 'defeat');
            }
        }
        return this.status;
    }

    getSnapshot() {
        return {
            seed: this.seed,
            gridSize: this.gridSize,
            turn: this.turn,
            turnNumber: this.turnNumber,
            status: this.status,
            selectedUnitId: this.selectedUnitId,
            armedAbilityIndex: this.armedAbilityIndex,
            units: this.units.map(u => ({
                id: u.id,
                name: u.name,
                x: u.x,
                y: u.y,
                type: u.type,
                hp: u.hp,
                maxHp: u.maxHp,
                ap: u.ap,
                maxAp: u.maxAp,
                team: u.team,
                isDead: u.isDead,
                bulwarkActive: u.bulwarkActive,
                shieldHp: u.shieldHp,
                abilities: u.abilities.map(a => ({ ...a }))
            })),
            clues: this.clues.map(c => ({ ...c, tile: c.tile ? { ...c.tile } : null })),
            selectedClueIds: [...this.selectedClueIds],
            solvedDeductions: [...this.solvedDeductions],
            bonuses: { ...this.bonuses },
            logs: this.logs.slice(0, 20)
        };
    }
}
