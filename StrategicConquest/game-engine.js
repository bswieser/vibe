/**
 * @file game-engine.js
 * @description Pure, headless core game logic, state management, combat, production,
 * pathfinding, transport embark/disembark, god mode, auto-play, and rules engine.
 * Zero DOM or browser dependencies so it can be unit-tested and simulated in Node.js.
 */

import { generateProceduralMap, createSeededRng, TILE_TYPE } from './map-generator.js';
import { AIController } from './ai-controller.js';

// --- CONSTANTS ---
export const PLAYER_ID = 'player';
export const AI_ID = 'ai';
export const NEUTRAL_ID = 'neutral';
export const TERRAIN_TYPES = { WATER: 0, LAND: 1 };
export const MIN_WATER_BODY_FOR_PORT = 5;

export const UNIT_TYPES_CONFIG = {
    ARMY: {
        name: 'Army',
        strength: 1,
        maxMoves: 6,
        cost: 4,
        isLand: true,
        isAir: false,
        isSea: false,
        canCapture: true,
        fuel: 0,
        cargoCapacity: 0,
        productionGroup: 'ground'
    },
    FIGHTER: {
        name: 'Fighter',
        strength: 1,
        maxMoves: 20,
        cost: 10,
        isLand: false,
        isAir: true,
        isSea: false,
        canCapture: false,
        fuel: 20,
        cargoCapacity: 0,
        attackBonusVsAir: 2,
        productionGroup: 'air'
    },
    TRANSPORT: {
        name: 'Transport',
        strength: 3,
        maxMoves: 8,
        cost: 15,
        isLand: false,
        isAir: false,
        isSea: true,
        canCapture: false,
        fuel: 0,
        cargoCapacity: 8,
        canCarry: ['ARMY'],
        productionGroup: 'naval'
    },
    CARRIER: {
        name: 'Carrier',
        strength: 8,
        maxMoves: 3,
        cost: 25,
        isLand: false,
        isAir: false,
        isSea: true,
        canCapture: false,
        fuel: 0,
        cargoCapacity: 10,
        canCarry: ['FIGHTER'],
        productionGroup: 'naval'
    },
    SUBMARINE: {
        name: 'Submarine',
        strength: 3,
        maxMoves: 2,
        cost: 15,
        isLand: false,
        isAir: false,
        isSea: true,
        canCapture: false,
        fuel: 0,
        cargoCapacity: 0,
        isStealth: true,
        attackBonusVsSea: 2,
        productionGroup: 'naval'
    },
    DESTROYER: {
        name: 'Destroyer',
        strength: 3,
        maxMoves: 4,
        cost: 15,
        isLand: false,
        isAir: false,
        isSea: true,
        canCapture: false,
        fuel: 0,
        cargoCapacity: 0,
        detectsSubmarines: true,
        attackBonusVsSub: 2,
        productionGroup: 'naval'
    },
    BATTLESHIP: {
        name: 'Battleship',
        strength: 15,
        maxMoves: 3,
        cost: 25,
        isLand: false,
        isAir: false,
        isSea: true,
        canCapture: false,
        fuel: 0,
        cargoCapacity: 0,
        productionGroup: 'naval'
    },
    BOMBER: {
        name: 'Bomber',
        strength: 2,
        maxMoves: 10,
        cost: 20,
        isLand: false,
        isAir: true,
        isSea: false,
        canCapture: false,
        fuel: 30,
        cargoCapacity: 0,
        isSingleUseAttacker: true,
        productionGroup: 'air'
    }
};

/** Small binary min-heap for fast A* pathfinding across large maps/oceans. */
class MinHeap {
    constructor() { this.data = []; }
    get length() { return this.data.length; }
    push(node) {
        const d = this.data;
        d.push(node);
        let i = d.length - 1;
        while (i > 0) {
            const p = (i - 1) >> 1;
            if (d[p].f <= d[i].f) break;
            [d[p], d[i]] = [d[i], d[p]];
            i = p;
        }
    }
    pop() {
        const d = this.data;
        const top = d[0];
        const last = d.pop();
        if (d.length > 0) {
            d[0] = last;
            let i = 0;
            const n = d.length;
            while (true) {
                let s = i;
                const l = 2 * i + 1;
                const r = 2 * i + 2;
                if (l < n && d[l].f < d[s].f) s = l;
                if (r < n && d[r].f < d[s].f) s = r;
                if (s === i) break;
                [d[i], d[s]] = [d[s], d[i]];
                i = s;
            }
        }
        return top;
    }
}

export class GameEngine {
    /**
     * @param {{ rng?: () => number, seed?: number }} [options]
     */
    constructor(options = {}) {
        this.rng = options.rng || (options.seed !== undefined ? createSeededRng(options.seed) : Math.random);
        this.TERRAIN_TYPES = TERRAIN_TYPES;
        this.UNIT_TYPES_CONFIG = UNIT_TYPES_CONFIG;

        this.gameMap = [];
        this.cities = {};
        this.units = {};
        this.worldWidth = 0;
        this.worldHeight = 0;
        this.currentPlayer = PLAYER_ID;
        this.currentDay = 1;
        this.difficulty = 3;
        this.selectedUnitId = null;
        this.selectedCityId = null;
        this.gameRunning = false;
        this.gameOver = false;
        this.godMode = false;
        this.winner = null;
        this.gameOverMessage = null;
        this.unitCounter = 0;
        this.cityCounter = 0;
        this.aiController = new AIController(this.rng);
        this._listeners = new Map();
    }

    // --- EVENT BUS ---

    on(eventType, handler) {
        if (!this._listeners.has(eventType)) this._listeners.set(eventType, new Set());
        this._listeners.get(eventType).add(handler);
        return () => this.off(eventType, handler);
    }

    off(eventType, handler) {
        this._listeners.get(eventType)?.delete(handler);
    }

    emit(eventType, payload = {}) {
        this._listeners.get(eventType)?.forEach(fn => fn(payload));
        this._listeners.get('*')?.forEach(fn => fn({ type: eventType, ...payload }));
    }

    _log(message, level = 'info') {
        this.emit('log', { message, level, day: this.currentDay });
    }

    setGodMode(enabled) {
        this.godMode = Boolean(enabled);
        this.emit('godModeChanged', { godMode: this.godMode });
        this.emit('fogUpdated', { full: true });
        return this.godMode;
    }

    toggleGodMode() {
        return this.setGodMode(!this.godMode);
    }

    // --- GAME INITIALIZATION ---

    initializeNewGame(mapOptions = {}) {
        const size = Math.max(15, Math.min(250, Math.floor(Number(mapOptions.mapSize) || 100)));
        this.worldWidth = size;
        this.worldHeight = size;
        this.gameMap = [];
        this.cities = {};
        this.units = {};
        this.unitCounter = 0;
        this.cityCounter = 0;
        this.currentPlayer = PLAYER_ID;
        this.currentDay = 1;
        this.difficulty = Math.max(1, Math.min(5, Math.floor(Number(mapOptions.difficulty) || 3)));
        this.selectedUnitId = null;
        this.selectedCityId = null;
        this.gameRunning = true;
        this.gameOver = false;
        this.winner = null;
        this.gameOverMessage = null;
        this.aiController = new AIController(this.rng);

        const newMapData = generateProceduralMap({
            ...mapOptions,
            mapSize: size,
            playerCount: 2,
            rng: this.rng
        });
        this._adaptGeneratedMap(newMapData.grid, newMapData.startingPositions);

        Object.values(this.cities).forEach(city => {
            city.isPort = this.checkIsPort(city.x, city.y);
        });
        Object.values(this.units).forEach(unit => this.updateFogOfWar(unit.owner, unit.x, unit.y, 2));
        Object.values(this.cities).forEach(city => this.updateFogOfWar(city.owner, city.x, city.y, 3));

        const playerStartCity = Object.values(this.cities).find(c => c.owner === PLAYER_ID);
        const startCoords = playerStartCity
            ? { x: playerStartCity.x, y: playerStartCity.y }
            : { x: Math.floor(this.worldWidth / 2), y: Math.floor(this.worldHeight / 2) };

        this.emit('gameInitialized', { startCoords, day: this.currentDay, difficulty: this.difficulty });
        return startCoords;
    }

    initializeCustomMap(terrainGrid, opts = {}) {
        this.worldHeight = terrainGrid.length;
        this.worldWidth = terrainGrid[0].length;
        this.gameMap = terrainGrid.map(row =>
            row.map(terrain => ({ terrain, exploredByPlayer: false, exploredByAI: false, cityId: null, units: [] }))
        );
        this.cities = {};
        this.units = {};
        this.unitCounter = 0;
        this.cityCounter = 0;
        this.currentPlayer = PLAYER_ID;
        this.currentDay = opts.day ?? 1;
        this.difficulty = opts.difficulty ?? 3;
        this.selectedUnitId = null;
        this.selectedCityId = null;
        this.gameRunning = true;
        this.gameOver = false;
        this.winner = null;
        this.gameOverMessage = null;
        this.aiController = new AIController(this.rng);
    }

    // --- TURN MANAGEMENT & AUTO PLAY ---

    endPlayerTurn() {
        if (!this.gameRunning || this.currentPlayer !== PLAYER_ID) return false;
        this.selectedUnitId = null;
        this.selectedCityId = null;
        this.currentPlayer = AI_ID;
        this.emit('turnChanged', { currentPlayer: this.currentPlayer, day: this.currentDay });
        return true;
    }

    /**
     * Runs AI decisions on behalf of the human player (for Auto Play mode).
     */
    runAutoPlayerTurn() {
        if (!this.gameRunning || this.currentPlayer !== PLAYER_ID) return false;

        const actions = this.aiController.executeTurn(this, PLAYER_ID);

        for (const cmd of actions.productionCommands) {
            this.forceCityProduction(cmd.cityId, cmd.unitType);
        }
        for (const cmd of actions.loadCommands) {
            this.processTransportLoad(cmd.transportId);
        }
        for (const cmd of actions.unloadCommands) {
            this.processTransportUnload(cmd.transportId);
        }
        this._processAutomatedMoves(PLAYER_ID, actions.moveCommands);
        this.checkWinCondition();
        return true;
    }

    runAITurn() {
        if (!this.gameRunning || this.currentPlayer !== AI_ID) return false;

        this._refreshUnitsForTurn(AI_ID);

        const aiActions = this.aiController.executeTurn(this, AI_ID);

        for (const cmd of aiActions.productionCommands) {
            this.forceCityProduction(cmd.cityId, cmd.unitType);
        }
        this.handleCityProduction(AI_ID);

        for (const cmd of aiActions.loadCommands) {
            this.processTransportLoad(cmd.transportId);
        }
        for (const cmd of aiActions.unloadCommands) {
            this.processTransportUnload(cmd.transportId);
        }

        this._processAutomatedMoves(AI_ID, aiActions.moveCommands);

        if (!this.gameRunning) return true;

        // Advance to next day (Player's turn).
        this.currentPlayer = PLAYER_ID;
        this.currentDay++;
        this._log(`Day ${this.currentDay} begins.`, 'system');

        this._refreshUnitsForTurn(PLAYER_ID);
        this.handleCityProduction(PLAYER_ID);
        this._processActiveTransports(PLAYER_ID);
        this._processAutomatedMoves(PLAYER_ID);

        this.checkWinCondition();
        this.emit('turnChanged', { currentPlayer: this.currentPlayer, day: this.currentDay });
        return true;
    }

    endTurnAndProcessAI() {
        if (!this.endPlayerTurn()) return false;
        return this.runAITurn();
    }

    _refreshUnitsForTurn(ownerId) {
        const ownedUnits = Object.values(this.units).filter(u => u.owner === ownerId);
        for (const unit of ownedUnits) {
            if (!this.units[unit.id]) continue;
            const config = UNIT_TYPES_CONFIG[unit.type];
            const effectiveMax = this.getEffectiveMaxMoves(unit);

            // Sleeping/loading/unloading units hold position (0 moves while waiting),
            // whereas transported cargo units DO refresh moves so they can disembark next turn!
            const isStationary = unit.status === 'sleeping' || unit.status === 'loading' || unit.status === 'unloading';
            unit.movesRemaining = isStationary ? 0 : effectiveMax;
            unit.movesUsedThisTurn = 0;
            unit.hasAttackedThisTurn = false;
            unit.acknowledgedInterrupts = [];

            const tile = this.gameMap[unit.y]?.[unit.x];
            const cityOnTile = tile?.cityId ? this.cities[tile.cityId] : null;

            if (unit.crippled && cityOnTile?.owner === ownerId) {
                unit.currentStrength = Math.min(unit.strength, unit.currentStrength + 1);
                if (unit.currentStrength >= unit.strength) {
                    unit.crippled = false;
                    this._log(`${config.name} (${unit.id}) fully repaired in ${cityOnTile.name}.`, 'success');
                }
            }

            if (config.isAir) {
                const carrierOnTile = tile?.units
                    .map(id => this.units[id])
                    .find(u => u && u.owner === ownerId && u.type === 'CARRIER');
                const isLanded = (cityOnTile?.owner === ownerId) ||
                    Boolean(unit.transportedBy && this.units[unit.transportedBy]?.type === 'CARRIER') ||
                    Boolean(carrierOnTile);

                if (isLanded) {
                    unit.fuelRemaining = unit.maxFuel;
                } else if (!unit.hasMovedThisTurn) {
                    unit.fuelRemaining--;
                    if (unit.fuelRemaining <= 0) {
                        this._log(`${ownerId === PLAYER_ID ? 'Your' : 'AI'} ${config.name} (${unit.id}) crashed out of fuel!`, 'error');
                        this.destroyUnit(unit.id, 'fuel');
                        continue;
                    }
                }
            }

            unit.hasMovedThisTurn = false;
        }
    }

    _processActiveTransports(ownerId) {
        const transports = Object.values(this.units).filter(
            u => u.owner === ownerId && (u.status === 'loading' || u.status === 'unloading')
        );
        for (const t of transports) {
            if (!this.units[t.id] || !this.gameRunning) continue;
            if (t.status === 'loading') {
                this.processTransportLoad(t.id);
            } else if (t.status === 'unloading') {
                this.processTransportUnload(t.id);
            }
        }
    }

    getEffectiveMaxMoves(unit) {
        const config = UNIT_TYPES_CONFIG[unit.type];
        return unit.crippled ? Math.max(1, Math.floor(config.maxMoves / 2)) : config.maxMoves;
    }

    // --- MOVEMENT & PATHING ---

    findFriendlyCarrierWithRoom(unit, tile) {
        if (!unit || !tile) return null;
        for (const uid of tile.units) {
            const candidate = this.units[uid];
            if (!candidate || candidate.id === unit.id || candidate.owner !== unit.owner) continue;
            const cfg = UNIT_TYPES_CONFIG[candidate.type];
            if (cfg.cargoCapacity > 0 && cfg.canCarry?.includes(unit.type) && candidate.cargo.length < cfg.cargoCapacity) {
                return candidate;
            }
        }
        return null;
    }

    /**
     * Picks the appropriate non-transported enemy defender on a tile based on attacker domain:
     * - Submarines prioritize sea targets (so they torpedo a Carrier/Transport rather than drawing vs overhead Fighters).
     * - Fighters prioritize enemy air units overhead before strafing surface targets.
     * - Surface ships/land/bombers prioritize surface targets (ships/ground) over airborne aircraft.
     */
    _selectDefenderOnTile(attacker, tile) {
        if (!attacker || !tile) return null;
        const candidates = tile.units
            .map(id => this.units[id])
            .filter(u => u && u.owner !== attacker.owner && u.status !== 'transported');
        if (candidates.length === 0) return null;

        if (attacker.type === 'SUBMARINE') {
            return candidates.find(u => UNIT_TYPES_CONFIG[u.type].isSea) || candidates[0];
        }
        if (attacker.type === 'FIGHTER') {
            return candidates.find(u => UNIT_TYPES_CONFIG[u.type].isAir) || candidates[0];
        }
        return candidates.find(u => !UNIT_TYPES_CONFIG[u.type].isAir) || candidates[0];
    }

    /**
     * Direct attack on an adjacent tile (distance === 1) without creating a path/destination.
     * Deducts 1 move from attacker.movesRemaining.
     */
    attackAdjacentTile(unitId, targetX, targetY) {
        const unit = this.units[unitId];
        if (!unit || !this.gameRunning) return { ok: false, combatOccurred: false, reason: 'Unit not found.' };
        if (targetX < 0 || targetX >= this.worldWidth || targetY < 0 || targetY >= this.worldHeight) {
            return { ok: false, combatOccurred: false, reason: 'Target out of bounds.' };
        }
        if (this.getDistance(unit.x, unit.y, targetX, targetY) !== 1) {
            return { ok: false, combatOccurred: false, reason: 'Target tile is not adjacent.' };
        }

        if (unit.status === 'sleeping' || unit.status === 'loading' || unit.status === 'unloading') {
            this.wakeUnit(unitId);
        }
        unit.patrol = null;
        unit.destination = null;
        unit.status = 'idle';

        if (unit.movesRemaining <= 0) {
            return { ok: false, combatOccurred: false, reason: 'No moves remaining to attack.' };
        }

        const tile = this.gameMap[targetY]?.[targetX];
        if (!tile) return { ok: false, combatOccurred: false, reason: 'Invalid tile.' };

        const enemyOnTile = this._selectDefenderOnTile(unit, tile);

        if (enemyOnTile) {
            const combatRes = this.initiateCombat(unitId, enemyOnTile.id);
            return {
                ok: Boolean(combatRes),
                combatOccurred: Boolean(combatRes),
                outcome: combatRes?.outcome ?? null,
                destroyed: !this.units[unitId],
                movedSteps: 0,
                arrived: false
            };
        }

        // Bomber attacking an undefended enemy city directly
        if (unit.type === 'BOMBER' && tile.cityId) {
            const targetCity = this.cities[tile.cityId];
            if (targetCity && targetCity.owner !== unit.owner && targetCity.owner !== NEUTRAL_ID) {
                this.detonateBomber(unitId, targetX, targetY);
                return { ok: true, combatOccurred: true, outcome: 'bomb', destroyed: true, movedSteps: 0, arrived: false };
            }
        }

        return { ok: false, combatOccurred: false, reason: 'No enemy target on adjacent tile.' };
    }

    orderMoveUnit(unitId, destX, destY) {
        const unit = this.units[unitId];
        if (!unit || !this.gameRunning) return { movedSteps: 0, arrived: false };
        if (destX < 0 || destX >= this.worldWidth || destY < 0 || destY >= this.worldHeight) {
            return { movedSteps: 0, arrived: false };
        }

        // Moving manually cancels sleeping, loading/unloading, or patrol mode
        if (unit.status === 'sleeping' || unit.status === 'loading' || unit.status === 'unloading') {
            this.wakeUnit(unitId);
        }
        unit.patrol = null;

        // If 1 cell from an enemy (or enemy city for Bomber) and dragged onto it,
        // treat directly as an attack — NOT a path/destination request!
        if (this.getDistance(unit.x, unit.y, destX, destY) === 1) {
            const targetTile = this.gameMap[destY]?.[destX];
            const hasEnemy = targetTile?.units.some(id => {
                const u = this.units[id];
                return u && u.owner !== unit.owner && u.status !== 'transported';
            });
            const isBomberTargetCity = unit.type === 'BOMBER' && targetTile?.cityId &&
                this.cities[targetTile.cityId]?.owner !== unit.owner &&
                this.cities[targetTile.cityId]?.owner !== NEUTRAL_ID;

            if (hasEnemy || isBomberTargetCity) {
                return this.attackAdjacentTile(unitId, destX, destY);
            }
        }

        if (unit.x === destX && unit.y === destY) {
            // If unit is on the same tile as a friendly transport with room, allow boarding!
            const sameTileCarrier = this.findFriendlyCarrierWithRoom(unit, this.gameMap[destY][destX]);
            if (sameTileCarrier && unit.movesRemaining > 0) {
                const embark = this.embarkUnit(unitId, sameTileCarrier.id);
                return { movedSteps: embark.ok ? 1 : 0, embarkedOn: embark.ok ? sameTileCarrier.id : null, arrived: embark.ok };
            }
            unit.destination = null;
            unit.status = 'idle';
            return { movedSteps: 0, arrived: true };
        }

        unit.destination = { x: destX, y: destY };
        unit.status = 'movingToDestination';

        const path = this.findPath(unit, destX, destY);
        if (path.length === 0) {
            unit.destination = null;
            unit.status = 'idle';
            return { movedSteps: 0, arrived: false };
        }

        const result = this.executeMove(unitId, path);
        const currentUnit = this.units[unitId];
        if (currentUnit && currentUnit.status !== 'transported' && currentUnit.destination &&
            currentUnit.x === currentUnit.destination.x &&
            currentUnit.y === currentUnit.destination.y) {
            currentUnit.destination = null;
            currentUnit.status = 'idle';
            result.arrived = true;
        }
        return result;
    }

    orderStackMove(unitIds, destX, destY) {
        const results = [];
        for (const uid of unitIds) {
            if (!this.units[uid]) continue;
            results.push({ unitId: uid, ...this.orderMoveUnit(uid, destX, destY) });
        }
        return results;
    }

    /**
     * Sets a back-and-forth Patrol route between the unit's current tile (A) and (endX, endY) (B).
     */
    setUnitPatrol(unitId, endX, endY) {
        const unit = this.units[unitId];
        if (!unit || !this.gameRunning) return { ok: false, reason: 'Unit not found.' };
        if (endX < 0 || endX >= this.worldWidth || endY < 0 || endY >= this.worldHeight) {
            return { ok: false, reason: 'Patrol endpoint out of bounds.' };
        }
        if (unit.x === endX && unit.y === endY) {
            return { ok: false, reason: 'Patrol endpoint must be a different tile.' };
        }

        if (unit.status === 'sleeping' || unit.status === 'loading' || unit.status === 'unloading') {
            this.wakeUnit(unitId);
        }

        const config = UNIT_TYPES_CONFIG[unit.type];
        const a = { x: unit.x, y: unit.y };
        const b = { x: endX, y: endY };

        if (config.isAir) {
            const roundTrip = this.getDistance(a.x, a.y, b.x, b.y) * 2;
            if (roundTrip > unit.maxFuel) {
                this._log(`Warning: ${config.name} patrol round-trip (${roundTrip}) exceeds fuel capacity (${unit.maxFuel}).`, 'error');
            }
        }

        unit.patrol = { a, b, heading: 'b' };
        unit.destination = { x: b.x, y: b.y };
        unit.status = 'patrolling';

        if (unit.owner === PLAYER_ID) {
            this._log(`${config.name} (${unit.id}) patrolling (${a.x},${a.y}) <-> (${b.x},${b.y}).`, 'info');
        }

        const res = this.advancePatrolUnit(unitId);
        return { ok: true, ...res };
    }

    /**
     * Advances a patrolling unit along its A <-> B route using available moves this turn.
     */
    advancePatrolUnit(unitId) {
        let totalMoved = 0;
        let legs = 0;
        const MAX_LEGS_PER_TURN = 20;

        while (legs < MAX_LEGS_PER_TURN) {
            const unit = this.units[unitId];
            if (!unit || !this.gameRunning || unit.status !== 'patrolling' || !unit.patrol || unit.movesRemaining <= 0) {
                break;
            }
            const target = unit.patrol.heading === 'b' ? unit.patrol.b : unit.patrol.a;
            if (unit.x === target.x && unit.y === target.y) {
                unit.patrol.heading = unit.patrol.heading === 'b' ? 'a' : 'b';
                const nextTarget = unit.patrol.heading === 'b' ? unit.patrol.b : unit.patrol.a;
                if (unit.x === nextTarget.x && unit.y === nextTarget.y) break;
                unit.destination = { x: nextTarget.x, y: nextTarget.y };
                legs++;
                continue;
            }

            unit.destination = { x: target.x, y: target.y };
            const path = this.findPath(unit, target.x, target.y);
            if (path.length === 0) {
                unit.patrol = null;
                unit.destination = null;
                unit.status = 'idle';
                break;
            }

            const res = this.executeMove(unitId, path);
            totalMoved += res.movedSteps;

            const after = this.units[unitId];
            if (!after || after.status !== 'patrolling' || !after.patrol || res.combatOccurred || res.embarkedOn || res.movedSteps === 0) {
                break;
            }

            // Reached current patrol endpoint -> flip direction and continue if moves remain!
            if (after.x === target.x && after.y === target.y) {
                after.patrol.heading = after.patrol.heading === 'b' ? 'a' : 'b';
                const nextTarget = after.patrol.heading === 'b' ? after.patrol.b : after.patrol.a;
                after.destination = { x: nextTarget.x, y: nextTarget.y };
            } else {
                // Didn't reach endpoint yet (out of moves or blocked)
                break;
            }
            legs++;
        }

        return { movedSteps: totalMoved };
    }

    _processAutomatedMoves(ownerId, aiCommands = null) {
        if (!aiCommands) {
            const patrollingUnits = Object.values(this.units).filter(
                u => u.owner === ownerId && u.status === 'patrolling' && u.patrol && u.movesRemaining > 0
            );
            for (const pUnit of patrollingUnits) {
                if (!this.units[pUnit.id] || !this.gameRunning) continue;
                this.advancePatrolUnit(pUnit.id);
            }
        }

        const items = aiCommands
            ? aiCommands.map(cmd => ({ unit: this.units[cmd.unitId], dest: cmd.destination })).filter(i => i.unit && i.dest)
            : Object.values(this.units)
                .filter(u => u.owner === ownerId && u.destination && u.status === 'movingToDestination' && u.movesRemaining > 0)
                .map(u => ({ unit: u, dest: u.destination }));

        for (const { unit, dest } of items) {
            if (!this.units[unit.id] || !this.gameRunning) continue;
            if (unit.movesRemaining <= 0 || unit.status === 'transported') continue;

            const path = this.findPath(unit, dest.x, dest.y);
            if (path.length > 0) {
                if (aiCommands) {
                    unit.destination = { x: dest.x, y: dest.y };
                }
                this.executeMove(unit.id, path);
                const currentUnit = this.units[unit.id];
                if (currentUnit && currentUnit.status !== 'transported' && currentUnit.status !== 'patrolling') {
                    if (aiCommands || (currentUnit.destination && currentUnit.x === currentUnit.destination.x && currentUnit.y === currentUnit.destination.y)) {
                        currentUnit.destination = null;
                        if (currentUnit.status === 'movingToDestination') currentUnit.status = 'idle';
                    }
                }
            } else if (!aiCommands) {
                unit.destination = null;
                unit.status = 'idle';
            }
        }
    }

    executeMove(unitId, path) {
        let unit = this.units[unitId];
        const result = {
            movedSteps: 0,
            combatOccurred: false,
            capturedCityId: null,
            embarkedOn: null,
            arrived: false,
            destroyed: false
        };
        if (!unit || !this.gameRunning || !Array.isArray(path) || path.length === 0) return result;

        const maxSteps = Math.min(path.length, unit.movesRemaining);
        if (maxSteps <= 0) return result;

        for (let i = 0; i < maxSteps; i++) {
            unit = this.units[unitId];
            if (!unit || !this.gameRunning || unit.movesRemaining <= 0 || unit.status === 'transported') break;

            const step = path[i];
            const tile = this.gameMap[step.y]?.[step.x];
            if (!tile) break;
            if (this.getDistance(unit.x, unit.y, step.x, step.y) !== 1) break;

            // 1. Check for enemy units FIRST (triggers combat with domain-appropriate target selection).
            const enemyOnTile = this._selectDefenderOnTile(unit, tile);

            if (enemyOnTile) {
                this.initiateCombat(unitId, enemyOnTile.id);
                result.combatOccurred = true;
                const surviving = this.units[unitId];
                if (!surviving) {
                    result.destroyed = true;
                } else if (surviving.status === 'movingToDestination' && !this.canUnitOccupyTerrain(surviving, tile)) {
                    // Don't leave a stale land/water destination stuck on a unit after cross-domain bombardment
                    surviving.destination = null;
                    surviving.status = 'idle';
                }
                break;
            }

            // 2. Check boarding a friendly Transport / Carrier when stepping onto it as destination!
            const isStepFinalGoal = (i === path.length - 1) ||
                (unit.destination && unit.destination.x === step.x && unit.destination.y === step.y);
            const friendlyCarrier = this.findFriendlyCarrierWithRoom(unit, tile);
            if (friendlyCarrier && (isStepFinalGoal || !this.canUnitOccupyTerrain(unit, tile))) {
                const embarkRes = this.embarkUnit(unitId, friendlyCarrier.id);
                if (embarkRes.ok) {
                    result.movedSteps++;
                    result.embarkedOn = friendlyCarrier.id;
                    result.arrived = true;
                }
                break;
            }

            // 3. Bomber attacking an undefended enemy city detonates on it.
            if (unit.type === 'BOMBER' && tile.cityId) {
                const targetCity = this.cities[tile.cityId];
                if (targetCity && targetCity.owner !== unit.owner && targetCity.owner !== NEUTRAL_ID) {
                    this.detonateBomber(unitId, step.x, step.y);
                    result.combatOccurred = true;
                    result.destroyed = true;
                    break;
                }
            }

            // 4. Validate terrain & occupancy for normal movement.
            if (!this.isMoveValid(unit, step.x, step.y)) break;

            // 5. Perform single-tile movement.
            const moved = this.moveUnitOnDataLayer(unitId, step.x, step.y);
            if (!moved) {
                result.destroyed = !this.units[unitId];
                break;
            }

            unit = this.units[unitId];
            if (!unit) {
                result.destroyed = true;
                break;
            }

            result.movedSteps++;
            unit.movesRemaining = Math.max(0, unit.movesRemaining - 1);
            unit.movesUsedThisTurn = (unit.movesUsedThisTurn || 0) + 1;
            unit.hasMovedThisTurn = true;

            // 6. Check city capture immediately upon stepping into an undefended non-friendly city.
            const config = UNIT_TYPES_CONFIG[unit.type];
            if (tile.cityId && this.cities[tile.cityId]?.owner !== unit.owner && config.canCapture) {
                const stillDefended = tile.units.some(uid => {
                    const other = this.units[uid];
                    return other && other.owner !== unit.owner && uid !== unitId;
                });
                if (!stillDefended) {
                    const captured = this.captureCity(unitId, tile.cityId);
                    if (captured) result.capturedCityId = tile.cityId;
                    result.destroyed = !this.units[unitId];
                    break;
                }
            }

            // 7. If unit stepped adjacent to a friendly transport in 'loading' mode and still has moves, auto-board!
            if (unit.movesRemaining > 0) {
                const loadingTransport = this._findAdjacentLoadingCarrier(unit);
                if (loadingTransport) {
                    const emb = this.embarkUnit(unitId, loadingTransport.id);
                    if (emb.ok) {
                        result.embarkedOn = loadingTransport.id;
                        break;
                    }
                }
            }

            // 8. Check interrupts for player destination moves.
            if (unit.owner === PLAYER_ID && this.checkForInterrupts(unit)) {
                break;
            }
        }

        unit = this.units[unitId];
        if (unit && unit.status !== 'transported' && unit.status !== 'patrolling' && unit.destination &&
            unit.x === unit.destination.x && unit.y === unit.destination.y) {
            unit.destination = null;
            unit.status = 'idle';
            result.arrived = true;
        }
        return result;
    }

    _findAdjacentLoadingCarrier(unit) {
        const tiles = [{ x: unit.x, y: unit.y }, ...this.getAdjacentTiles(unit.x, unit.y)];
        for (const pos of tiles) {
            const tile = this.gameMap[pos.y]?.[pos.x];
            if (!tile) continue;
            for (const uid of tile.units) {
                const t = this.units[uid];
                if (!t || t.id === unit.id || t.owner !== unit.owner || t.status !== 'loading') continue;
                const cfg = UNIT_TYPES_CONFIG[t.type];
                if (cfg.canCarry?.includes(unit.type) && t.cargo.length < cfg.cargoCapacity) {
                    return t;
                }
            }
        }
        return null;
    }

    canUnitOccupyTerrain(unit, targetTile) {
        if (!targetTile) return false;
        const config = UNIT_TYPES_CONFIG[unit.type];
        if (config.isLand) return targetTile.terrain === TERRAIN_TYPES.LAND;
        if (config.isSea) {
            if (targetTile.terrain === TERRAIN_TYPES.WATER) return true;
            if (targetTile.cityId && this.cities[targetTile.cityId]?.isPort) {
                return this.cities[targetTile.cityId].owner === unit.owner;
            }
            return false;
        }
        return true;
    }

    isMoveValid(unit, targetX, targetY) {
        const targetTile = this.gameMap[targetY]?.[targetX];
        if (!targetTile) return false;
        if (!this.canUnitOccupyTerrain(unit, targetTile)) return false;

        if (targetTile.units.some(uid => {
            const other = this.units[uid];
            return other && other.owner !== unit.owner && other.status !== 'transported';
        })) {
            return false;
        }
        return true;
    }

    moveUnitOnDataLayer(unitId, targetX, targetY) {
        const unit = this.units[unitId];
        if (!unit) return false;

        const fromX = unit.x;
        const fromY = unit.y;

        const oldUnits = this.gameMap[fromY]?.[fromX]?.units;
        if (oldUnits) {
            const idx = oldUnits.indexOf(unitId);
            if (idx > -1) oldUnits.splice(idx, 1);
        }

        unit.x = targetX;
        unit.y = targetY;
        this.gameMap[targetY][targetX].units.push(unitId);

        if (unit.cargo.length > 0) {
            for (const cargoId of unit.cargo) {
                if (this.units[cargoId]) {
                    this.units[cargoId].x = targetX;
                    this.units[cargoId].y = targetY;
                }
            }
        }

        this.emit('unitMoved', {
            unitId: unit.id,
            type: unit.type,
            owner: unit.owner,
            fromX,
            fromY,
            toX: targetX,
            toY: targetY
        });

        const config = UNIT_TYPES_CONFIG[unit.type];
        if (config.isAir) {
            const tile = this.gameMap[targetY][targetX];
            const cityOnTile = tile.cityId ? this.cities[tile.cityId] : null;
            const carrierOnTile = tile.units
                .map(id => this.units[id])
                .find(u => u && u.owner === unit.owner && u.type === 'CARRIER' && u.id !== unitId);
            const isLanded = (cityOnTile?.owner === unit.owner) || Boolean(carrierOnTile);

            if (isLanded) {
                if (unit.fuelRemaining < unit.maxFuel) {
                    unit.fuelRemaining = unit.maxFuel;
                    if (unit.owner === PLAYER_ID) {
                        this._log(`${config.name} (${unit.id}) refueled.`, 'success');
                    }
                }
            } else {
                unit.fuelRemaining--;
                if (unit.fuelRemaining <= 0) {
                    this._log(`${unit.owner === PLAYER_ID ? 'Your' : 'AI'} ${config.name} (${unit.id}) crashed out of fuel!`, 'error');
                    this.destroyUnit(unitId, 'fuel');
                    return false;
                }
            }
        }

        this.updateFogOfWar(unit.owner, unit.x, unit.y, 2);
        return true;
    }

    // --- TRANSPORT / CARRIER EMBARK, DISEMBARK, & TOGGLE MODES ---

    /**
     * Embarks a cargo unit onto a friendly Transport or Carrier.
     * Follows movement rules: cargo unit MUST have movesRemaining > 0 and spends 1 move to board.
     */
    embarkUnit(cargoUnitId, transportId) {
        const cargoUnit = this.units[cargoUnitId];
        const transport = this.units[transportId];
        if (!cargoUnit || !transport) return { ok: false, reason: 'Unit or transport not found.' };
        if (cargoUnit.owner !== transport.owner) return { ok: false, reason: 'Cannot board enemy transport.' };
        if (cargoUnit.status === 'transported') return { ok: false, reason: 'Unit is already transported.' };

        const transportConfig = UNIT_TYPES_CONFIG[transport.type];
        if (!transportConfig?.cargoCapacity || !transportConfig.canCarry?.includes(cargoUnit.type)) {
            return { ok: false, reason: `${transportConfig?.name || 'Unit'} cannot carry ${UNIT_TYPES_CONFIG[cargoUnit.type].name}.` };
        }
        if (transport.cargo.length >= transportConfig.cargoCapacity) {
            return { ok: false, reason: `${transportConfig.name} is full.` };
        }
        if (this.getDistance(cargoUnit.x, cargoUnit.y, transport.x, transport.y) > 1) {
            return { ok: false, reason: 'Unit must be on or adjacent to transport to board.' };
        }
        if (cargoUnit.movesRemaining <= 0) {
            return { ok: false, reason: `${UNIT_TYPES_CONFIG[cargoUnit.type].name} has no moves remaining to board.` };
        }

        const fromX = cargoUnit.x;
        const fromY = cargoUnit.y;
        const tileArr = this.gameMap[fromY]?.[fromX]?.units;
        if (tileArr) {
            const idx = tileArr.indexOf(cargoUnit.id);
            if (idx > -1) tileArr.splice(idx, 1);
        }

        cargoUnit.status = 'transported';
        cargoUnit.destination = null;
        cargoUnit.transportedBy = transport.id;
        cargoUnit.x = transport.x;
        cargoUnit.y = transport.y;

        const isAirCargo = UNIT_TYPES_CONFIG[cargoUnit.type].isAir;
        if (isAirCargo) {
            // Planes landing on a Carrier refuel to full and stop their movement for the turn.
            cargoUnit.fuelRemaining = cargoUnit.maxFuel;
            cargoUnit.movesRemaining = 0;
            cargoUnit.movesUsedThisTurn = this.getEffectiveMaxMoves(cargoUnit);
        } else {
            cargoUnit.movesRemaining = Math.max(0, cargoUnit.movesRemaining - 1);
            cargoUnit.movesUsedThisTurn = (cargoUnit.movesUsedThisTurn || 0) + 1;
        }
        cargoUnit.hasMovedThisTurn = true;

        transport.cargo.push(cargoUnit.id);

        if (fromX !== transport.x || fromY !== transport.y) {
            this.emit('unitMoved', {
                unitId: cargoUnit.id,
                type: cargoUnit.type,
                owner: cargoUnit.owner,
                fromX,
                fromY,
                toX: transport.x,
                toY: transport.y
            });
        }

        if (this.selectedUnitId === cargoUnit.id) {
            this.selectedUnitId = transport.id;
        }

        if (transport.owner === PLAYER_ID) {
            this._log(
                `${UNIT_TYPES_CONFIG[cargoUnit.type].name} boarded ${transportConfig.name} (${transport.cargo.length}/${transportConfig.cargoCapacity}).`,
                'success'
            );
        }

        // If transport was in toggle-load mode and is now full, wake it up ready to sail!
        if (transport.status === 'loading' && transport.cargo.length >= transportConfig.cargoCapacity) {
            this.wakeUnit(transport.id);
            if (transport.owner === PLAYER_ID) {
                this._log(`${transportConfig.name} (${transport.id}) is full and ready to sail!`, 'important');
            }
        }

        return { ok: true, unitId: cargoUnit.id, transportId: transport.id };
    }

    /**
     * Disembarks a single cargo unit from a Transport/Carrier.
     * Follows movement rules: cargo unit MUST have movesRemaining > 0 and spends 1 move to disembark.
     */
    disembarkUnit(transportId, specificCargoId = null, preferredPos = null) {
        const transport = this.units[transportId];
        if (!transport) return { ok: false, reason: 'Transport not found.' };
        if (transport.cargo.length === 0) return { ok: false, reason: 'Transport is empty.' };

        // Pick specified cargo or first carried unit that has moves remaining
        const cargoUnitId = specificCargoId
            ? (transport.cargo.includes(specificCargoId) ? specificCargoId : null)
            : transport.cargo.find(cid => this.units[cid]?.movesRemaining > 0);

        if (!cargoUnitId) {
            return { ok: false, reason: 'No carried unit has moves remaining to unload.' };
        }
        const cargoUnit = this.units[cargoUnitId];
        if (!cargoUnit || cargoUnit.movesRemaining <= 0) {
            return { ok: false, reason: 'Carried unit has no moves remaining to unload.' };
        }

        const cargoConfig = UNIT_TYPES_CONFIG[cargoUnit.type];
        const candidates = preferredPos
            ? [preferredPos]
            : [...this.getAdjacentTiles(transport.x, transport.y), { x: transport.x, y: transport.y }];

        for (const pos of candidates) {
            const tile = this.gameMap[pos.y]?.[pos.x];
            if (!tile) continue;
            if (preferredPos && this.getDistance(transport.x, transport.y, pos.x, pos.y) > 1) continue;

            const terrainOk = (cargoConfig.isLand && tile.terrain === TERRAIN_TYPES.LAND) ||
                (cargoConfig.isSea && tile.terrain === TERRAIN_TYPES.WATER) ||
                cargoConfig.isAir;
            if (!terrainOk) continue;

            const hasEnemy = tile.units.some(uid => {
                const u = this.units[uid];
                return u && u.owner !== transport.owner && u.status !== 'transported';
            });
            if (hasEnemy) continue;

            const cIdx = transport.cargo.indexOf(cargoUnitId);
            if (cIdx > -1) transport.cargo.splice(cIdx, 1);
            transport.lastUnloadDay = this.currentDay;

            const fromX = transport.x;
            const fromY = transport.y;
            cargoUnit.status = 'idle';
            cargoUnit.transportedBy = null;
            cargoUnit.x = pos.x;
            cargoUnit.y = pos.y;
            cargoUnit.movesRemaining = Math.max(0, cargoUnit.movesRemaining - 1);
            cargoUnit.movesUsedThisTurn = (cargoUnit.movesUsedThisTurn || 0) + 1;
            cargoUnit.hasMovedThisTurn = true;
            this.gameMap[pos.y][pos.x].units.push(cargoUnitId);

            if (fromX !== pos.x || fromY !== pos.y) {
                this.emit('unitMoved', {
                    unitId: cargoUnit.id,
                    type: cargoUnit.type,
                    owner: cargoUnit.owner,
                    fromX,
                    fromY,
                    toX: pos.x,
                    toY: pos.y
                });
            }

            this.updateFogOfWar(cargoUnit.owner, pos.x, pos.y, 2);

            if (transport.owner === PLAYER_ID) {
                this._log(`Unloaded ${cargoConfig.name} at (${pos.x}, ${pos.y}).`, 'success');
            }

            if (tile.cityId && this.cities[tile.cityId]?.owner !== cargoUnit.owner && cargoConfig.canCapture) {
                this.captureCity(cargoUnitId, tile.cityId);
            }

            if (transport.status === 'unloading' && transport.cargo.length === 0) {
                this.wakeUnit(transport.id);
                if (transport.owner === PLAYER_ID) {
                    this._log(`${UNIT_TYPES_CONFIG[transport.type].name} (${transport.id}) finished unloading.`, 'info');
                }
            }

            return { ok: true, unitId: cargoUnitId, x: pos.x, y: pos.y };
        }

        return { ok: false, reason: 'No valid adjacent tile to unload.' };
    }

    /**
     * Loads all eligible same-tile & adjacent cargo units with movesRemaining > 0 until transport is full.
     */
    processTransportLoad(transportId) {
        const transport = this.units[transportId];
        if (!transport) return { ok: false, loadedCount: 0, reason: 'Transport not found.' };
        const cfg = UNIT_TYPES_CONFIG[transport.type];
        if (!cfg?.cargoCapacity) return { ok: false, loadedCount: 0, reason: 'Unit cannot carry cargo.' };

        let loadedCount = 0;
        const tilesToCheck = [{ x: transport.x, y: transport.y }, ...this.getAdjacentTiles(transport.x, transport.y)];

        for (const pos of tilesToCheck) {
            if (transport.cargo.length >= cfg.cargoCapacity) break;
            const tile = this.gameMap[pos.y]?.[pos.x];
            if (!tile) continue;

            const eligible = [...tile.units]
                .map(uid => this.units[uid])
                .filter(u =>
                    u &&
                    u.id !== transport.id &&
                    u.owner === transport.owner &&
                    cfg.canCarry.includes(u.type) &&
                    u.status !== 'transported' &&
                    u.movesRemaining > 0
                );

            for (const cargo of eligible) {
                if (transport.cargo.length >= cfg.cargoCapacity) break;
                const res = this.embarkUnit(cargo.id, transport.id);
                if (res.ok) loadedCount++;
            }
        }

        const isFull = transport.cargo.length >= cfg.cargoCapacity;
        if (isFull && transport.status === 'loading') {
            this.wakeUnit(transport.id);
        }
        return {
            ok: loadedCount > 0 || isFull,
            loadedCount,
            full: isFull,
            reason: loadedCount > 0 ? '' : (isFull ? 'Transport is full.' : 'Waiting for adjacent units with moves remaining.')
        };
    }

    /**
     * Unloads all carried units that have movesRemaining > 0 onto valid adjacent tiles until empty.
     */
    processTransportUnload(transportId) {
        const transport = this.units[transportId];
        if (!transport) return { ok: false, unloadedCount: 0, reason: 'Transport not found.' };
        if (transport.cargo.length === 0) {
            if (transport.status === 'unloading') this.wakeUnit(transport.id);
            return { ok: false, unloadedCount: 0, reason: 'Transport is empty.' };
        }

        let unloadedCount = 0;
        let lastReason = '';
        // Snapshot ids so we try every movable unit on board
        for (const cid of [...transport.cargo]) {
            if (!this.units[transport.id] || !this.gameRunning) break;
            const res = this.disembarkUnit(transport.id, cid);
            if (res.ok) {
                unloadedCount++;
            } else {
                lastReason = res.reason;
                // If no valid terrain at all, stop trying remaining units of same domain
                if (res.reason === 'No valid adjacent tile to unload.') break;
            }
        }

        const isEmpty = transport.cargo.length === 0;
        if (isEmpty && transport.status === 'unloading') {
            this.wakeUnit(transport.id);
        }
        return {
            ok: unloadedCount > 0,
            unloadedCount,
            empty: isEmpty,
            reason: unloadedCount > 0 ? '' : (lastReason || 'No carried units can unload yet.')
        };
    }

    /**
     * Explicit 3-state mode setter for Transports and Carriers:
     *   'idle'      -> Do Nothing (normal movement)
     *   'loading'   -> Load eligible units within 1 tile (planes land & stop on Carriers) until full
     *   'unloading' -> Unload eligible cargo with moves remaining until empty
     */
    setTransportMode(transportId, mode) {
        const transport = this.units[transportId];
        if (!transport) return { ok: false, mode: null, reason: 'Transport not found.' };
        const cfg = UNIT_TYPES_CONFIG[transport.type];
        if (!cfg?.cargoCapacity) return { ok: false, mode: null, reason: 'Unit cannot carry cargo.' };

        if (mode === 'idle') {
            this.wakeUnit(transportId);
            this._log(`${cfg.name} set to Do Nothing.`, 'info');
            return { ok: true, mode: 'idle', active: false };
        }

        if (mode === 'loading') {
            if (transport.cargo.length >= cfg.cargoCapacity) {
                this.wakeUnit(transportId);
                return { ok: false, mode: 'idle', active: false, loadedCount: 0, full: true, reason: `${cfg.name} is already full (${cfg.cargoCapacity}/${cfg.cargoCapacity}).` };
            }
            transport.status = 'loading';
            transport.destination = null;
            transport.movesRemaining = 0;
            const res = this.processTransportLoad(transportId);
            const stillLoading = this.units[transportId]?.status === 'loading';
            if (stillLoading) {
                this._log(`${cfg.name} loading (${transport.cargo.length}/${cfg.cargoCapacity}).`, 'info');
            }
            return { ok: true, mode: stillLoading ? 'loading' : 'idle', active: stillLoading, loadedCount: res.loadedCount, full: res.full };
        }

        if (mode === 'unloading') {
            if (transport.cargo.length === 0) {
                this.wakeUnit(transportId);
                return { ok: false, mode: 'idle', active: false, unloadedCount: 0, empty: true, reason: `${cfg.name} is empty.` };
            }
            transport.status = 'unloading';
            transport.destination = null;
            transport.movesRemaining = 0;
            const res = this.processTransportUnload(transportId);
            const stillUnloading = this.units[transportId]?.status === 'unloading';
            if (stillUnloading) {
                this._log(`${cfg.name} unloading (${transport.cargo.length} remaining).`, 'info');
            }
            return { ok: true, mode: stillUnloading ? 'unloading' : 'idle', active: stillUnloading, unloadedCount: res.unloadedCount, empty: res.empty, reason: res.reason };
        }

        return { ok: false, mode: transport.status, reason: `Unknown transport mode: ${mode}` };
    }

    /**
     * Toggles Transport/Carrier Load Mode ON/OFF.
     */
    toggleTransportLoad(transportId) {
        const transport = this.units[transportId];
        if (!transport) return { ok: false, active: false, reason: 'Transport not found.' };
        return this.setTransportMode(transportId, transport.status === 'loading' ? 'idle' : 'loading');
    }

    /**
     * Toggles Transport/Carrier Unload Mode ON/OFF.
     */
    toggleTransportUnload(transportId) {
        const transport = this.units[transportId];
        if (!transport) return { ok: false, active: false, reason: 'Transport not found.' };
        return this.setTransportMode(transportId, transport.status === 'unloading' ? 'idle' : 'unloading');
    }

    // Backwards-compatible aliases
    loadTransport(transportId, specificCargoId = null) {
        if (specificCargoId) return this.embarkUnit(specificCargoId, transportId);
        return this.processTransportLoad(transportId);
    }

    unloadTransport(transportId, preferredPos = null) {
        if (preferredPos) return this.disembarkUnit(transportId, null, preferredPos);
        return this.processTransportUnload(transportId);
    }

    // --- COMBAT & CITY CAPTURE ---

    /**
     * Bomber power & cost scale every 50 days:
     *   Days   1–50 : 3x3 (9-tile blast),  Cost 20
     *   Days  51–100: 4x4 (16-tile blast), Cost 25
     *   Days 101–150: 5x5 (25-tile blast), Cost 30
     *   Days 151–200: 6x6 (36-tile blast), Cost 35
     *   Days 201+   : 7x7 (49-tile blast), Cost 40+
     */
    getBomberStats() {
        const tier = Math.floor(Math.max(0, this.currentDay - 1) / 50);
        const blastSize = 3 + tier;
        return {
            tier,
            cost: UNIT_TYPES_CONFIG.BOMBER.cost + tier * 5,
            blastSize,
            blastArea: blastSize * blastSize,
            blastRadius: Math.floor(blastSize / 2)
        };
    }

    /**
     * Returns all in-bounds tiles in a (blastSize x blastSize) square centered on (x, y).
     * Works cleanly for both odd (3x3=9, 5x5=25) and even (4x4=16, 6x6=36) blast sizes.
     */
    getTilesInBlastSquare(x, y, blastSize) {
        const minOffset = -Math.floor((blastSize - 1) / 2);
        const maxOffset = Math.floor(blastSize / 2);
        const tiles = [];
        for (let dy = minOffset; dy <= maxOffset; dy++) {
            for (let dx = minOffset; dx <= maxOffset; dx++) {
                const nx = x + dx;
                const ny = y + dy;
                if (nx >= 0 && nx < this.worldWidth && ny >= 0 && ny < this.worldHeight) {
                    tiles.push({ x: nx, y: ny });
                }
            }
        }
        return tiles;
    }

    detonateBomber(bomberId, targetX, targetY) {
        const bomber = this.units[bomberId];
        if (!bomber) return;

        const { blastSize, blastArea, blastRadius } = this.getBomberStats();
        const tilesToBomb = this.getTilesInBlastSquare(targetX, targetY, blastSize);
        const owner = bomber.owner;

        this._log(
            `${owner === PLAYER_ID ? 'Player' : 'AI'} Bomber detonates at (${targetX}, ${targetY}) [${blastSize}x${blastSize} / ${blastArea}-tile blast]!`,
            'combat'
        );
        this.destroyUnit(bomberId, 'bomb');

        const destroyedUnits = [];
        const neutralizedCities = [];

        for (const pos of tilesToBomb) {
            const tile = this.gameMap[pos.y]?.[pos.x];
            if (!tile) continue;
            const hasCity = Boolean(tile.cityId && this.cities[tile.cityId]);

            for (const uid of [...tile.units]) {
                const victim = this.units[uid];
                if (!victim) continue;
                const vConfig = UNIT_TYPES_CONFIG[victim.type];
                if (vConfig.isAir && !hasCity) continue;
                destroyedUnits.push({ id: victim.id, type: victim.type, owner: victim.owner });
                this.destroyUnit(uid, 'bomb');
            }

            if (hasCity) {
                const city = this.cities[tile.cityId];
                if (city.owner !== NEUTRAL_ID) {
                    city.owner = NEUTRAL_ID;
                    city.productionQueue = null;
                    city.productionProgress = 0;
                    neutralizedCities.push(city.id);
                    this._log(`City ${city.name} neutralized by bombing!`, 'error');
                }
            }
        }

        this.emit('bomb', {
            x: targetX,
            y: targetY,
            blastSize,
            blastArea,
            radius: blastRadius,
            tiles: tilesToBomb,
            destroyedUnits,
            neutralizedCities
        });
        this.checkWinCondition();
    }

    initiateCombat(attackerId, defenderId) {
        const attacker = this.units[attackerId];
        const defender = this.units[defenderId];
        if (!attacker || !defender || attacker.owner === defender.owner || attacker.movesRemaining <= 0) {
            return null;
        }
        // Carried cargo units (tanks on a Transport / planes on a Carrier) can never be directly engaged.
        if (attacker.status === 'transported' || defender.status === 'transported') {
            return null;
        }

        const atkCfg = UNIT_TYPES_CONFIG[attacker.type];
        const defCfg = UNIT_TYPES_CONFIG[defender.type];
        const defenderTile = this.gameMap[defender.y][defender.x];
        const defenderCity = defenderTile.cityId ? this.cities[defenderTile.cityId] : null;
        const isEnemyCityTile = Boolean(defenderCity && defenderCity.owner !== attacker.owner && defenderCity.owner !== NEUTRAL_ID);

        // Bomber detonates on any land/sea unit OR on any enemy city (even if defended by landed fighters!).
        if (attacker.type === 'BOMBER' && (defCfg.isLand || defCfg.isSea || isEnemyCityTile)) {
            this.detonateBomber(attackerId, defender.x, defender.y);
            return { outcome: 'bomb' };
        }

        // Attacking deducts 1 move from the unit's moves total (instead of wiping all remaining moves).
        attacker.movesRemaining = Math.max(0, attacker.movesRemaining - 1);
        attacker.movesUsedThisTurn = (attacker.movesUsedThisTurn || 0) + 1;
        attacker.hasAttackedThisTurn = true;
        attacker.hasMovedThisTurn = true;

        if ((attacker.type === 'SUBMARINE' && defCfg.isAir) || (attacker.type === 'ARMY' && defender.type === 'SUBMARINE')) {
            this._log(`${atkCfg.name} vs ${defCfg.name}: stalemate (draw).`, 'combat');
            this.emit('combat', { attackerId, defenderId, x: defender.x, y: defender.y, defenderOwner: defender.owner, outcome: 'draw' });
            return { outcome: 'draw' };
        }
        if (attacker.type === 'SUBMARINE' && defCfg.isLand) {
            this._log('Submarine cannot attack land forces and was destroyed!', 'error');
            this.destroyUnit(attackerId, 'combat');
            this.emit('combat', { attackerId, defenderId, x: defender.x, y: defender.y, defenderOwner: defender.owner, outcome: 'defender_win' });
            return { outcome: 'defender_win' };
        }

        let attackerStrength = attacker.currentStrength;
        let defenderStrength = defender.currentStrength;

        if (attacker.type === 'FIGHTER' && (defender.type === 'FIGHTER' || defender.type === 'BOMBER')) {
            attackerStrength *= 2;
        }
        if (attacker.type === 'DESTROYER' && defender.type === 'SUBMARINE') {
            attackerStrength *= 2;
        }
        if (attacker.type === 'SUBMARINE' && defCfg.isSea) {
            attackerStrength *= 2;
        }
        if ((atkCfg.isLand && defCfg.isSea) || (atkCfg.isSea && defCfg.isLand)) {
            attackerStrength *= 0.5;
        }
        if (defender.type === 'BOMBER') {
            defenderStrength *= 0.5;
        }

        if (defCfg.isSea && defenderCity?.isPort) {
            defenderStrength /= 8;
        }

        const attackerRoll = this.rng() * attackerStrength;
        const defenderRoll = this.rng() * defenderStrength;
        const defenderPos = { x: defender.x, y: defender.y };
        const defenderOwner = defender.owner;

        if (attackerRoll > defenderRoll) {
            const cargoLost = defender.cargo?.length || 0;
            const cargoNote = cargoLost > 0 ? ` (${cargoLost} carried unit${cargoLost > 1 ? 's' : ''} lost)` : '';
            this._log(`${attacker.owner === PLAYER_ID ? 'Your' : 'AI'} ${atkCfg.name} destroyed ${defenderOwner === PLAYER_ID ? 'your' : 'AI'} ${defCfg.name}${cargoNote}!`, 'combat');
            this.destroyUnit(defenderId, 'combat');

            const remainingEnemies = defenderTile.units.some(uid => {
                const u = this.units[uid];
                return u && u.owner !== attacker.owner && u.status !== 'transported';
            });

            if (!remainingEnemies && this.units[attackerId]) {
                if (defenderCity && defenderCity.owner !== attacker.owner && atkCfg.canCapture) {
                    this.moveUnitOnDataLayer(attackerId, defenderPos.x, defenderPos.y);
                    this.captureCity(attackerId, defenderCity.id);
                } else if (this.canUnitOccupyTerrain(attacker, defenderTile)) {
                    this.moveUnitOnDataLayer(attackerId, defenderPos.x, defenderPos.y);
                }
            }

            this.emit('combat', {
                attackerId, defenderId, x: defenderPos.x, y: defenderPos.y,
                defenderOwner, outcome: 'attacker_win', attackerRoll, defenderRoll
            });
            return { outcome: 'attacker_win', attackerRoll, defenderRoll };
        } else {
            const newStrength = Math.floor(attacker.currentStrength / 2);
            if (newStrength < 1) {
                this._log(`${attacker.owner === PLAYER_ID ? 'Your' : 'AI'} ${atkCfg.name} was destroyed attacking ${defCfg.name}!`, 'error');
                this.destroyUnit(attackerId, 'combat');
            } else {
                attacker.currentStrength = newStrength;
                attacker.crippled = true;
                this._log(`${attacker.owner === PLAYER_ID ? 'Your' : 'AI'} ${atkCfg.name} was repelled & crippled (Str: ${attacker.currentStrength}).`, 'combat');
            }

            this.emit('combat', {
                attackerId, defenderId, x: defenderPos.x, y: defenderPos.y,
                defenderOwner, outcome: 'defender_win', attackerRoll, defenderRoll
            });
            return { outcome: 'defender_win', attackerRoll, defenderRoll };
        }
    }

    captureCity(unitId, cityId) {
        const unit = this.units[unitId];
        const city = this.cities[cityId];
        if (!unit || !city || city.owner === unit.owner || !UNIT_TYPES_CONFIG[unit.type].canCapture) {
            return false;
        }

        const oldOwner = city.owner;
        const captureSuccess = oldOwner === NEUTRAL_ID || this.rng() < 0.5;
        const attackerOwner = unit.owner;

        if (captureSuccess) {
            city.owner = attackerOwner;
            city.productionQueue = null;
            city.productionProgress = 0;
            this._log(
                `${attackerOwner === PLAYER_ID ? 'You' : 'AI'} captured ${city.name}!`,
                attackerOwner === PLAYER_ID ? 'important' : 'error'
            );
            this.updateFogOfWar(attackerOwner, city.x, city.y, 3);
        } else {
            this._log(
                `${attackerOwner === PLAYER_ID ? 'Your' : 'AI'} Army failed to capture ${city.name}!`,
                'error'
            );
        }

        this.destroyUnit(unitId, 'capture');
        this.emit('cityCaptured', { cityId: city.id, x: city.x, y: city.y, oldOwner, newOwner: city.owner, success: captureSuccess });
        this.checkWinCondition();
        return captureSuccess;
    }

    // --- ENTITY & PRODUCTION MANAGEMENT ---

    setSelectedUnit(id) {
        this.selectedUnitId = this.units[id] ? id : null;
        this.selectedCityId = null;
    }

    setSelectedCity(id) {
        this.selectedCityId = this.cities[id] ? id : null;
        this.selectedUnitId = null;
    }

    clearSelection() {
        this.selectedUnitId = null;
        this.selectedCityId = null;
    }

    setUnitDestination(unitId, dest) {
        const unit = this.units[unitId];
        if (!unit) return false;
        unit.destination = { x: dest.x, y: dest.y };
        unit.status = 'movingToDestination';
        return true;
    }

    createUnit(type, owner, x, y) {
        const config = UNIT_TYPES_CONFIG[type];
        if (!config) throw new Error(`Unknown unit type: ${type}`);
        const id = `unit_${this.unitCounter++}`;
        const unit = {
            id,
            type,
            owner,
            x,
            y,
            strength: config.strength,
            currentStrength: config.strength,
            maxMoves: config.maxMoves,
            movesRemaining: config.maxMoves,
            movesUsedThisTurn: 0,
            fuelRemaining: config.fuel || 0,
            maxFuel: config.fuel || 0,
            cargo: [],
            status: 'idle',
            destination: null,
            patrol: null,
            acknowledgedInterrupts: [],
            transportedBy: null,
            hasMovedThisTurn: false,
            hasAttackedThisTurn: false,
            crippled: false
        };
        this.units[id] = unit;
        if (this.gameMap[y]?.[x]) {
            this.gameMap[y][x].units.push(id);
        }
        this.updateFogOfWar(owner, x, y, 2);
        return unit;
    }

    createCity(x, y, owner, name) {
        const id = `city_${this.cityCounter++}`;
        const city = {
            id,
            x,
            y,
            owner,
            name: name || `City #${this.cityCounter}`,
            isPort: false,
            productionQueue: null,
            productionProgress: 0
        };
        this.cities[id] = city;
        if (this.gameMap[y]?.[x]) {
            this.gameMap[y][x].cityId = id;
            city.isPort = this.checkIsPort(x, y);
            if (owner === PLAYER_ID || owner === AI_ID) {
                this.updateFogOfWar(owner, x, y, 3);
            }
        }
        return city;
    }

    _getOrCreateCityAt(x, y, owner, name) {
        const existingCityId = this.gameMap[y]?.[x]?.cityId;
        if (existingCityId && this.cities[existingCityId]) {
            const city = this.cities[existingCityId];
            city.owner = owner;
            city.name = name;
            city.productionQueue = null;
            city.productionProgress = 0;
            return city;
        }
        return this.createCity(x, y, owner, name);
    }

    destroyUnit(unitId, reason = 'destroyed') {
        const unit = this.units[unitId];
        if (!unit) return false;

        const tileUnits = this.gameMap[unit.y]?.[unit.x]?.units;
        if (tileUnits) {
            const idx = tileUnits.indexOf(unitId);
            if (idx > -1) tileUnits.splice(idx, 1);
        }

        if (unit.transportedBy && this.units[unit.transportedBy]) {
            const parentCargo = this.units[unit.transportedBy].cargo;
            const cIdx = parentCargo.indexOf(unitId);
            if (cIdx > -1) parentCargo.splice(cIdx, 1);
        }

        const carriedIds = [...unit.cargo];
        unit.cargo = [];

        delete this.units[unitId];
        if (this.selectedUnitId === unitId) this.selectedUnitId = null;

        for (const cargoId of carriedIds) {
            this.destroyUnit(cargoId, 'transport_destroyed');
        }

        this.emit('unitDestroyed', { unitId, unit, reason });
        return true;
    }

    handleCityProduction(ownerId) {
        const ownedCities = Object.values(this.cities).filter(c => c.owner === ownerId);
        for (const city of ownedCities) {
            if (!city.productionQueue) continue;
            const unitType = city.productionQueue.type;
            const unitConfig = UNIT_TYPES_CONFIG[unitType];
            if (!unitConfig) continue;

            city.productionProgress++;
            const cost = unitType === 'BOMBER' ? this.getBomberStats().cost : unitConfig.cost;

            if (city.productionProgress >= cost) {
                const created = this.createUnit(unitType, ownerId, city.x, city.y);
                city.productionProgress = 0;
                if (ownerId === PLAYER_ID) {
                    this._log(`${unitConfig.name} produced in ${city.name}.`, 'success');
                }
                this.emit('unitProduced', { city, unit: created });
            }
        }
    }

    setCityProduction(cityId, unitType) {
        const city = this.cities[cityId];
        const unitConfig = UNIT_TYPES_CONFIG[unitType];
        if (!city || !unitConfig) return 'invalid';
        if (unitConfig.productionGroup === 'naval' && !city.isPort) return 'invalid';

        if (city.productionQueue?.type === unitType) return 'unchanged';
        if (city.productionQueue && city.productionProgress > 0) return 'confirm_needed';
        this.forceCityProduction(cityId, unitType);
        return 'applied';
    }

    forceCityProduction(cityId, unitType) {
        const city = this.cities[cityId];
        const unitConfig = UNIT_TYPES_CONFIG[unitType];
        if (!city || !unitConfig) return false;
        if (unitConfig.productionGroup === 'naval' && !city.isPort) return false;
        city.productionQueue = { type: unitType };
        city.productionProgress = 0;
        return true;
    }

    haltProduction(cityId) {
        const city = this.cities[cityId];
        if (!city) return false;
        city.productionQueue = null;
        city.productionProgress = 0;
        return true;
    }

    sleepUnit(unitId) {
        const unit = this.units[unitId];
        if (!unit) return false;
        unit.status = 'sleeping';
        unit.destination = null;
        unit.patrol = null;
        unit.movesRemaining = 0;
        return true;
    }

    wakeUnit(unitId) {
        const unit = this.units[unitId];
        if (!unit) return false;
        unit.status = 'idle';
        unit.patrol = null;
        const effectiveMax = this.getEffectiveMaxMoves(unit);
        unit.movesRemaining = Math.max(0, effectiveMax - (unit.movesUsedThisTurn || 0));
        // Acknowledge any currently adjacent enemy/city threats so moving out of proximity
        // on the same turn won't re-interrupt immediately.
        this._acknowledgeAdjacentThreats(unit);
        return true;
    }

    cancelUnitDestination(unitId) {
        const unit = this.units[unitId];
        if (!unit) return false;
        unit.destination = null;
        unit.patrol = null;
        unit.status = 'idle';
        return true;
    }

    // --- PATHFINDING & UTILITIES ---

    getDistance(x1, y1, x2, y2) {
        return Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2));
    }

    getPath(startX, startY, endX, endY) {
        const path = [];
        let currentX = startX;
        let currentY = startY;
        const maxSteps = Math.max(Math.abs(startX - endX), Math.abs(startY - endY)) * 2;
        let count = 0;
        while ((currentX !== endX || currentY !== endY) && count < maxSteps) {
            currentX += Math.sign(endX - currentX);
            currentY += Math.sign(endY - currentY);
            path.push({ x: currentX, y: currentY });
            count++;
        }
        return path;
    }

    /**
     * Fast binary-heap terrain-aware A* pathfinder for land/sea units; straight-line for air units.
     * Supports boarding a friendly Transport/Carrier at the destination tile, and if the exact goal
     * is unreachable (e.g. clicking on land with a Submarine), returns the path to the closest
     * reachable tile instead of slamming into an obstacle on step 1!
     */
    findPath(unit, endX, endY, maxNodes = 6000) {
        const config = UNIT_TYPES_CONFIG[unit.type];
        if (config.isAir) return this.getPath(unit.x, unit.y, endX, endY);
        if (unit.x === endX && unit.y === endY) return [];

        const startKey = `${unit.x},${unit.y}`;
        const goalKey = `${endX},${endY}`;

        const open = new MinHeap();
        open.push({ x: unit.x, y: unit.y, f: this.getDistance(unit.x, unit.y, endX, endY) });
        const gScore = new Map([[startKey, 0]]);
        const cameFrom = new Map();
        const closed = new Set();

        let bestFallbackKey = startKey;
        let bestFallbackDist = Math.hypot(unit.x - endX, unit.y - endY);

        const reconstruct = (targetKey) => {
            const path = [];
            let k = targetKey;
            while (k && k !== startKey) {
                const [px, py] = k.split(',').map(Number);
                path.push({ x: px, y: py });
                k = cameFrom.get(k);
            }
            path.reverse();
            return path;
        };

        let expanded = 0;
        while (open.length > 0 && expanded < maxNodes) {
            const current = open.pop();
            const currKey = `${current.x},${current.y}`;
            if (closed.has(currKey)) continue;
            closed.add(currKey);
            expanded++;

            if (currKey === goalKey) {
                return reconstruct(goalKey);
            }

            const euclid = Math.hypot(current.x - endX, current.y - endY);
            if (euclid < bestFallbackDist) {
                bestFallbackDist = euclid;
                bestFallbackKey = currKey;
            }

            const currG = gScore.get(currKey);
            for (const neighbor of this.getAdjacentTiles(current.x, current.y)) {
                const nKey = `${neighbor.x},${neighbor.y}`;
                if (closed.has(nKey)) continue;

                const isGoal = neighbor.x === endX && neighbor.y === endY;
                const tile = this.gameMap[neighbor.y][neighbor.x];

                const canStep = isGoal
                    ? (
                        this.canUnitOccupyTerrain(unit, tile) ||
                        tile.units.some(id => this.units[id]?.owner !== unit.owner) ||
                        Boolean(this.findFriendlyCarrierWithRoom(unit, tile))
                    )
                    : this.canUnitOccupyTerrain(unit, tile);

                if (!canStep) continue;

                const tentativeG = currG + 1;
                if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
                    cameFrom.set(nKey, currKey);
                    gScore.set(nKey, tentativeG);
                    const h = this.getDistance(neighbor.x, neighbor.y, endX, endY) +
                        0.001 * Math.hypot(neighbor.x - endX, neighbor.y - endY);
                    open.push({ x: neighbor.x, y: neighbor.y, f: tentativeG + h });
                }
            }
        }

        if (bestFallbackKey !== startKey) {
            return reconstruct(bestFallbackKey);
        }
        return [];
    }

    checkIsPort(cityX, cityY) {
        const q = [];
        for (const n of this.getAdjacentTiles(cityX, cityY)) {
            if (this.gameMap[n.y]?.[n.x]?.terrain === TERRAIN_TYPES.WATER) q.push(n);
        }
        const visited = new Set(q.map(t => `${t.x},${t.y}`));
        let count = 0;
        let head = 0;
        while (head < q.length) {
            const curr = q[head++];
            count++;
            if (count >= MIN_WATER_BODY_FOR_PORT) return true;
            for (const wn of this.getAdjacentTiles(curr.x, curr.y)) {
                const key = `${wn.x},${wn.y}`;
                if (this.gameMap[wn.y]?.[wn.x]?.terrain === TERRAIN_TYPES.WATER && !visited.has(key)) {
                    visited.add(key);
                    q.push(wn);
                }
            }
        }
        return false;
    }

    updateFogOfWar(ownerId, x, y, radius = 2) {
        if (ownerId !== PLAYER_ID && ownerId !== AI_ID) return false;
        const prop = ownerId === PLAYER_ID ? 'exploredByPlayer' : 'exploredByAI';
        let changed = false;
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                const nx = x + dx;
                const ny = y + dy;
                const tile = this.gameMap[ny]?.[nx];
                if (tile && !tile[prop]) {
                    tile[prop] = true;
                    changed = true;
                }
            }
        }
        if (changed && ownerId === PLAYER_ID) {
            this.emit('fogUpdated', { x, y, radius });
        }
        return changed;
    }

    getAdjacentTiles(x, y, radius = 1) {
        const tiles = [];
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                if (dx === 0 && dy === 0) continue;
                const nx = x + dx;
                const ny = y + dy;
                if (nx >= 0 && nx < this.worldWidth && ny >= 0 && ny < this.worldHeight) {
                    tiles.push({ x: nx, y: ny });
                }
            }
        }
        return tiles;
    }

    getTilesInRadius(x, y, radius) {
        const tiles = [];
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                const nx = x + dx;
                const ny = y + dy;
                if (nx >= 0 && nx < this.worldWidth && ny >= 0 && ny < this.worldHeight) {
                    tiles.push({ x: nx, y: ny });
                }
            }
        }
        return tiles;
    }

    isFriendlyDestroyerAdjacent(x, y, ownerId = PLAYER_ID) {
        return this.getAdjacentTiles(x, y).some(pos =>
            this.gameMap[pos.y][pos.x].units.some(uid => {
                const u = this.units[uid];
                return u && u.owner === ownerId && u.type === 'DESTROYER';
            })
        );
    }

    isTileVisibleToPlayer(x, y) {
        const tile = this.gameMap[y]?.[x];
        if (!tile) return false;
        return this.godMode || Boolean(tile.exploredByPlayer);
    }

    isUnitVisibleToPlayer(unit) {
        if (!unit || unit.status === 'transported') return false;
        if (this.godMode) return true;
        if (unit.owner === PLAYER_ID) return true;
        const tile = this.gameMap[unit.y]?.[unit.x];
        if (!tile?.exploredByPlayer) return false;
        if (unit.type === 'SUBMARINE' && !this.isFriendlyDestroyerAdjacent(unit.x, unit.y, PLAYER_ID)) {
            return false;
        }
        return true;
    }

    _collectAdjacentThreats(unit, ignoreDestination = true) {
        const threats = [];
        const adjacent = this.getAdjacentTiles(unit.x, unit.y, 1);

        for (const pos of adjacent) {
            const tile = this.gameMap[pos.y]?.[pos.x];
            if (!tile) continue;

            if (ignoreDestination && unit.destination &&
                unit.destination.x === pos.x && unit.destination.y === pos.y) {
                continue;
            }

            for (const uid of tile.units) {
                const other = this.units[uid];
                if (other && other.owner !== unit.owner && other.status !== 'transported' &&
                    (other.type !== 'SUBMARINE' || unit.type === 'DESTROYER')) {
                    threats.push({ key: `u:${other.id}`, kind: 'enemy unit' });
                }
            }

            if (tile.cityId && this.cities[tile.cityId]?.owner !== unit.owner) {
                threats.push({ key: `c:${tile.cityId}`, kind: 'city' });
            }
        }
        return threats;
    }

    _acknowledgeAdjacentThreats(unit) {
        if (!unit) return;
        if (!Array.isArray(unit.acknowledgedInterrupts)) unit.acknowledgedInterrupts = [];
        const threats = this._collectAdjacentThreats(unit, false);
        for (const t of threats) {
            if (!unit.acknowledgedInterrupts.includes(t.key)) {
                unit.acknowledgedInterrupts.push(t.key);
            }
        }
    }

    checkForInterrupts(unit) {
        if (!unit || (!unit.destination && !unit.patrol)) return false;
        if (!Array.isArray(unit.acknowledgedInterrupts)) unit.acknowledgedInterrupts = [];

        const threats = this._collectAdjacentThreats(unit, true);
        const newThreat = threats.find(t => !unit.acknowledgedInterrupts.includes(t.key));

        if (newThreat) {
            // Acknowledge all threats currently in proximity so a subsequent move on this same
            // turn won't re-block while the player moves out of the area.
            for (const t of threats) {
                if (!unit.acknowledgedInterrupts.includes(t.key)) {
                    unit.acknowledgedInterrupts.push(t.key);
                }
            }
            const wasPatrol = unit.status === 'patrolling';
            unit.destination = null;
            unit.patrol = null;
            unit.status = 'idle';
            this._log(
                `${UNIT_TYPES_CONFIG[unit.type].name} (${unit.id}) ${wasPatrol ? 'patrol halted' : 'halted'}: spotted ${newThreat.kind}.`,
                'important'
            );
            return true;
        }
        return false;
    }

    checkWinCondition() {
        if (!this.gameRunning) return this.gameOverMessage;
        const allCities = Object.values(this.cities);
        if (allCities.length === 0) return null;

        const playerCities = allCities.filter(c => c.owner === PLAYER_ID).length;
        const aiCities = allCities.filter(c => c.owner === AI_ID).length;

        if (playerCities === 0 && aiCities === 0) {
            this.gameRunning = false;
            this.gameOver = true;
            this.winner = 'DRAW';
            this.gameOverMessage = 'DRAW! Both sides have lost all their cities!';
            this.emit('gameOver', { winner: this.winner, message: this.gameOverMessage });
            return this.gameOverMessage;
        }
        if (playerCities > 0 && aiCities === 0) {
            this.gameRunning = false;
            this.gameOver = true;
            this.winner = PLAYER_ID;
            this.gameOverMessage = 'VICTORY! You have conquered all AI cities!';
            this.emit('gameOver', { winner: this.winner, message: this.gameOverMessage });
            return this.gameOverMessage;
        }
        if (aiCities > 0 && playerCities === 0) {
            this.gameRunning = false;
            this.gameOver = true;
            this.winner = AI_ID;
            this.gameOverMessage = 'DEFEAT! You have lost all your cities!';
            this.emit('gameOver', { winner: this.winner, message: this.gameOverMessage });
            return this.gameOverMessage;
        }
        return null;
    }

    _adaptGeneratedMap(generatedGrid, startingPositions) {
        for (let y = 0; y < generatedGrid.length; y++) {
            this.gameMap[y] = [];
            for (let x = 0; x < generatedGrid[y].length; x++) {
                const genTile = generatedGrid[y][x];
                const terrain = genTile.type === TILE_TYPE.WATER ? TERRAIN_TYPES.WATER : TERRAIN_TYPES.LAND;
                this.gameMap[y][x] = { terrain, exploredByPlayer: false, exploredByAI: false, cityId: null, units: [] };
                if (genTile.type === TILE_TYPE.CITY || genTile.type === TILE_TYPE.PORT) {
                    this.createCity(x, y, NEUTRAL_ID, `City #${this.cityCounter + 1}`);
                }
            }
        }
        if (startingPositions[0] && startingPositions[1] &&
            startingPositions[0].x === startingPositions[1].x &&
            startingPositions[0].y === startingPositions[1].y) {
            throw new Error('Map generator placed Player and AI capitals on the same tile.');
        }
        if (startingPositions[0]) {
            const city = this._getOrCreateCityAt(startingPositions[0].x, startingPositions[0].y, PLAYER_ID, 'Player Capital');
            this.createUnit('ARMY', PLAYER_ID, city.x, city.y);
        }
        if (startingPositions[1]) {
            const city = this._getOrCreateCityAt(startingPositions[1].x, startingPositions[1].y, AI_ID, 'AI Capital');
            this.createUnit('ARMY', AI_ID, city.x, city.y);
        }
    }

    // --- PERSISTENCE ---

    getSaveState() {
        return JSON.parse(JSON.stringify({
            version: 1,
            worldWidth: this.worldWidth,
            worldHeight: this.worldHeight,
            gameMap: this.gameMap,
            cities: this.cities,
            units: this.units,
            currentPlayer: this.currentPlayer,
            currentDay: this.currentDay,
            unitCounter: this.unitCounter,
            cityCounter: this.cityCounter,
            difficulty: this.difficulty
        }));
    }

    loadFromState(state) {
        if (!state || !Array.isArray(state.gameMap) || !state.cities || !state.units) {
            throw new Error('Invalid save state.');
        }
        const clone = JSON.parse(JSON.stringify(state));
        this.worldWidth = clone.worldWidth ?? clone.WORLD_WIDTH_TILES ?? clone.gameMap[0].length;
        this.worldHeight = clone.worldHeight ?? clone.WORLD_HEIGHT_TILES ?? clone.gameMap.length;
        this.gameMap = clone.gameMap;
        this.cities = clone.cities;
        this.units = clone.units;
        this.currentPlayer = clone.currentPlayer || PLAYER_ID;
        this.currentDay = clone.currentDay || 1;
        this.unitCounter = clone.unitCounter || Object.keys(this.units).length;
        this.cityCounter = clone.cityCounter || Object.keys(this.cities).length;
        this.difficulty = clone.difficulty || 3;
        this.gameRunning = true;
        this.gameOver = false;
        this.winner = null;
        this.gameOverMessage = null;
        this.selectedUnitId = null;
        this.selectedCityId = null;
        this.aiController = new AIController(this.rng);

        Object.values(this.cities).forEach(city => {
            city.isPort = this.checkIsPort(city.x, city.y);
        });
        for (let y = 0; y < this.worldHeight; y++) {
            for (let x = 0; x < this.worldWidth; x++) {
                if (this.gameMap[y][x].exploredByAI === undefined) {
                    this.gameMap[y][x].exploredByAI = false;
                }
            }
        }
        Object.values(this.units).forEach(u => this.updateFogOfWar(u.owner, u.x, u.y, 2));
        Object.values(this.cities).forEach(c => this.updateFogOfWar(c.owner, c.x, c.y, 3));

        this.emit('stateLoaded', { day: this.currentDay, currentPlayer: this.currentPlayer });
        this.emit('fogUpdated', { full: true });
    }
}
