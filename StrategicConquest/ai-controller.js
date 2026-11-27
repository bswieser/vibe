/**
 * @file ai-controller.js
 * @description Symmetric AI controller capable of playing for either 'ai' or 'player' (Auto Play).
 * Handles production, exploration-first landmass expansion, anti-loop transport ferrying,
 * surface naval bombardment of coastal land units, and aircraft refueling/scouting.
 */

export class AIController {
    /**
     * @param {() => number} [rng=Math.random]
     * @param {{ fairFog?: boolean }} [options]
     */
    constructor(rng = Math.random, options = {}) {
        this.rng = rng;
        this.fairFog = options.fairFog ?? true;
    }

    /**
     * Computes turn commands for the given owner ('ai' or 'player').
     * @param {object} engine - GameEngine instance.
     * @param {string} [ownerId='ai'] - Faction to compute commands for.
     * @returns {{ productionCommands: Array, loadCommands: Array, unloadCommands: Array, moveCommands: Array }}
     */
    executeTurn(engine, ownerId = 'ai') {
        const enemyId = ownerId === 'ai' ? 'player' : 'ai';
        const exploredKey = ownerId === 'player' ? 'exploredByPlayer' : 'exploredByAI';
        const { cities, units, gameMap, difficulty, TERRAIN_TYPES, UNIT_TYPES_CONFIG } = engine;
        const useFairFog = this.fairFog && engine.fairFog !== false;
        const isTileExplored = (x, y) => !useFairFog || Boolean(gameMap[y]?.[x]?.[exploredKey]);

        const productionCommands = [];
        const loadCommands = [];
        const unloadCommands = [];
        const moveCommands = [];

        const myCities = Object.values(cities).filter(c => c.owner === ownerId);
        const myUnits = Object.values(units).filter(u => u.owner === ownerId);
        const neutralCities = Object.values(cities).filter(
            c => c.owner === 'neutral' && isTileExplored(c.x, c.y)
        );
        const enemyCities = Object.values(cities).filter(
            c => c.owner === enemyId && isTileExplored(c.x, c.y)
        );
        const enemyUnits = Object.values(units).filter(
            u => u.owner === enemyId && u.status !== 'transported' && isTileExplored(u.x, u.y)
        );
        const nonMyCities = [...neutralCities, ...enemyCities];

        // Connected land components (8-way) + per-component unexplored land tiles
        const { comp: landComponentMap, unexploredByComp } = this._analyzeLandComponents(
            gameMap, TERRAIN_TYPES.LAND, exploredKey
        );

        // Helper: returns true if a land component still needs local armies (targets OR unexplored territory)
        const islandNeedsArmies = (compId) => {
            if (compId < 0) return false;
            if (nonMyCities.some(c => (landComponentMap[c.y]?.[c.x] ?? -2) === compId)) return true;
            if (enemyUnits.some(u => UNIT_TYPES_CONFIG[u.type].isLand && (landComponentMap[u.y]?.[u.x] ?? -2) === compId)) return true;
            if ((unexploredByComp.get(compId)?.length || 0) > 0) return true;
            return false;
        };

        // 1. City Production Decisions
        const myArmies = myUnits.filter(u => u.type === 'ARMY').length;
        const myTransports = myUnits.filter(u => u.type === 'TRANSPORT').length;
        const myFighters = myUnits.filter(u => u.type === 'FIGHTER').length;

        for (const city of myCities) {
            const compId = landComponentMap[city.y]?.[city.x] ?? -1;
            const localWorkRemaining = islandNeedsArmies(compId);

            if (city.productionQueue) {
                if (city.isPort && !localWorkRemaining && city.productionQueue.type === 'ARMY' &&
                    myTransports < Math.max(1, Math.ceil(myCities.length / 2)) && myArmies >= 2 && city.productionProgress === 0) {
                    productionCommands.push({ cityId: city.id, unitType: 'TRANSPORT' });
                }
                continue;
            }

            let choice;
            if (localWorkRemaining && myArmies < myCities.length * 2 + difficulty) {
                choice = this.rng() < (0.65 + difficulty * 0.05) ? 'ARMY' : 'FIGHTER';
            } else if (city.isPort && myTransports < Math.max(1, Math.ceil(myCities.length / 2)) && myArmies >= 1) {
                choice = 'TRANSPORT';
            } else if (myFighters < Math.max(1, myCities.length) && this.rng() < 0.35) {
                choice = 'FIGHTER';
            } else {
                const choices = ['ARMY', 'FIGHTER'];
                if (difficulty >= 3 && engine.currentDay >= 15) choices.push('BOMBER');
                if (city.isPort) {
                    choices.push('TRANSPORT', 'DESTROYER', 'SUBMARINE');
                    if (difficulty >= 2) choices.push('BATTLESHIP');
                    if (difficulty >= 4) choices.push('CARRIER');
                }
                choice = choices[Math.floor(this.rng() * choices.length)];
            }

            productionCommands.push({ cityId: city.id, unitType: choice });
        }

        // 2. Unit Action Decisions
        const activeUnits = myUnits.filter(
            u => u.movesRemaining > 0 && u.status !== 'sleeping' && u.status !== 'transported'
        );

        for (const unit of activeUnits) {
            const config = UNIT_TYPES_CONFIG[unit.type];

            // --- AIR UNITS ---
            if (config.isAir) {
                const nearestBase = this._findClosest(unit, [
                    ...myCities,
                    ...myUnits.filter(u => u.type === 'CARRIER' && u.status !== 'transported')
                ]);
                const distToBase = nearestBase
                    ? engine.getDistance(unit.x, unit.y, nearestBase.x, nearestBase.y)
                    : Infinity;

                if (nearestBase && unit.fuelRemaining <= distToBase + 3) {
                    moveCommands.push({ unitId: unit.id, destination: { x: nearestBase.x, y: nearestBase.y } });
                    continue;
                }

                const visibleAirEnemyUnits = enemyUnits.filter(u =>
                    u.type !== 'SUBMARINE' || engine.isFriendlyDestroyerAdjacent(u.x, u.y, ownerId)
                );
                const airTargets = unit.type === 'BOMBER'
                    ? [...enemyCities, ...visibleAirEnemyUnits]
                    : [...visibleAirEnemyUnits, ...enemyCities, ...neutralCities];
                const reachableTargets = airTargets.filter(t => {
                    const d = engine.getDistance(unit.x, unit.y, t.x, t.y);
                    if (unit.type === 'BOMBER') return d <= unit.fuelRemaining;
                    return difficulty >= 2 ? d * 2 <= unit.maxFuel : d <= unit.fuelRemaining;
                });

                const target = this._findClosest(unit, reachableTargets.length > 0 ? reachableTargets : airTargets);
                if (target) {
                    moveCommands.push({ unitId: unit.id, destination: { x: target.x, y: target.y } });
                } else if (unit.type === 'FIGHTER') {
                    // Scout unexplored fog within safe fuel range so AI discovers hidden cities & fleets
                    const scoutTile = this._findClosestUnexploredTile(unit, gameMap, exploredKey, null, (tx, ty) => {
                        if (!nearestBase) return true;
                        const dOut = engine.getDistance(unit.x, unit.y, tx, ty);
                        const dHome = engine.getDistance(tx, ty, nearestBase.x, nearestBase.y);
                        return dOut + dHome + 3 <= unit.fuelRemaining;
                    });
                    if (scoutTile) {
                        moveCommands.push({ unitId: unit.id, destination: scoutTile });
                    }
                }
                continue;
            }

            // --- TRANSPORTS (anti-loop: never re-load from islands that still need armies or just unloaded!) ---
            if (unit.type === 'TRANSPORT') {
                const justUnloadedRecently = unit.lastUnloadDay !== undefined &&
                    (engine.currentDay - unit.lastUnloadDay) <= 1;

                const adjacentToTargetIsland = this._isAdjacentToActiveIsland(
                    unit, gameMap, landComponentMap, islandNeedsArmies, TERRAIN_TYPES.LAND, engine
                );

                // If carrying armies and adjacent to an island that needs armies (targets or unexplored land), UNLOAD!
                if (unit.cargo.length > 0 && adjacentToTargetIsland) {
                    unloadCommands.push({ transportId: unit.id });
                    continue;
                }

                // Only load armies from FULLY CONQUERED & EXPLORED islands, and never right after unloading!
                if (!justUnloadedRecently && !adjacentToTargetIsland && unit.cargo.length < config.cargoCapacity) {
                    const loadable = this._findIdleIslandArmyNearby(
                        unit, units, gameMap, engine, ownerId, landComponentMap, islandNeedsArmies
                    );
                    if (loadable) {
                        loadCommands.push({ transportId: unit.id });
                        // If we now only had 0 cargo before loading, stay to finish loading; if we already have >= 2, sail!
                        if (unit.cargo.length < 2) continue;
                    }
                }

                if (unit.cargo.length > 0) {
                    // Sail toward nearest island needing armies (preferring non-my cities, then unexplored land)
                    const destinationTarget = this._findClosest(unit, nonMyCities) ||
                        this._findClosestUnexploredLand(unit, unexploredByComp);
                    if (destinationTarget) {
                        const coastalWater = this._findNearestWaterTileNear(
                            destinationTarget.x, destinationTarget.y, gameMap, TERRAIN_TYPES.WATER
                        );
                        if (coastalWater) {
                            moveCommands.push({ unitId: unit.id, destination: coastalWater });
                        }
                    }
                } else {
                    // Empty transport: sail back to pick up stranded armies on fully conquered/explored islands
                    const strandedArmies = myUnits.filter(a => {
                        if (a.type !== 'ARMY' || a.status === 'transported') return false;
                        const comp = landComponentMap[a.y]?.[a.x] ?? -1;
                        return !islandNeedsArmies(comp);
                    });
                    const conqueredPorts = myCities.filter(c => c.isPort && !islandNeedsArmies(landComponentMap[c.y]?.[c.x] ?? -1));
                    const pickup = this._findClosest(unit, strandedArmies.length > 0 ? strandedArmies : (conqueredPorts.length > 0 ? conqueredPorts : myCities.filter(c => c.isPort)));
                    if (pickup) {
                        const isOwnPort = gameMap[pickup.y][pickup.x].cityId &&
                            cities[gameMap[pickup.y][pickup.x].cityId]?.isPort &&
                            cities[gameMap[pickup.y][pickup.x].cityId]?.owner === ownerId;
                        const waterDest = isOwnPort
                            ? { x: pickup.x, y: pickup.y }
                            : this._findNearestWaterTileNear(pickup.x, pickup.y, gameMap, TERRAIN_TYPES.WATER);
                        if (waterDest && (waterDest.x !== unit.x || waterDest.y !== unit.y)) {
                            moveCommands.push({ unitId: unit.id, destination: waterDest });
                        }
                    }
                }
                continue;
            }

            // --- CARRIER (mobile airbase: standoff range, carry/refuel/launch Fighters, retreat if damaged) ---
            if (unit.type === 'CARRIER') {
                const friendlyPorts = myCities.filter(c => c.isPort);

                // 1. Retreat to nearest friendly port if damaged/crippled
                if (unit.crippled || unit.currentStrength < unit.strength) {
                    const nearestPort = this._findClosest(unit, friendlyPorts);
                    if (nearestPort && (nearestPort.x !== unit.x || nearestPort.y !== unit.y)) {
                        moveCommands.push({ unitId: unit.id, destination: { x: nearestPort.x, y: nearestPort.y } });
                    }
                    continue;
                }

                // 2. Detect close enemy threats (surface warships, spotted subs, or coastal threats)
                const nearbyThreats = enemyUnits.filter(e => {
                    if (e.type === 'SUBMARINE' && !engine.isFriendlyDestroyerAdjacent(e.x, e.y, ownerId)) return false;
                    return engine.getDistance(unit.x, unit.y, e.x, e.y) <= 3;
                });

                // 3. Check for nearby friendly airborne fighters low on fuel that need carrier recovery
                const nearbyLowFuelFighters = myUnits.filter(f =>
                    f.type === 'FIGHTER' &&
                    f.status !== 'transported' &&
                    engine.getDistance(unit.x, unit.y, f.x, f.y) <= 4 &&
                    f.fuelRemaining <= Math.floor(f.maxFuel * 0.5)
                );

                // 4. Identify explored enemy/front targets within Fighter sortie radius
                const airFrontTargets = [...enemyCities, ...enemyUnits];
                const nearestFront = this._findClosest(unit, airFrontTargets) ||
                    this._findClosestUnexploredLand(unit, unexploredByComp);
                const distToFront = nearestFront
                    ? engine.getDistance(unit.x, unit.y, nearestFront.x, nearestFront.y)
                    : Infinity;
                const fighterSortieRange = Math.floor(UNIT_TYPES_CONFIG.FIGHTER.fuel / 2) - 2; // 8 tiles

                // 5. Launch carried Fighters when within sortie range; otherwise load nearby/low-fuel Fighters
                const hasReadyFighters = unit.cargo.some(cid => units[cid]?.movesRemaining > 0);
                if (unit.cargo.length > 0 && hasReadyFighters && distToFront <= fighterSortieRange) {
                    unloadCommands.push({ transportId: unit.id });
                } else if (unit.cargo.length < config.cargoCapacity) {
                    const loadableFighter = this._findAdjacentCarrierFighter(
                        unit, units, gameMap, engine, ownerId, distToFront > fighterSortieRange
                    );
                    if (loadableFighter) {
                        loadCommands.push({ transportId: unit.id });
                    }
                }

                // 6. Evade close threats rather than charging into naval/coastal combat
                if (nearbyThreats.length > 0) {
                    const primaryThreat = this._findClosest(unit, nearbyThreats);
                    const safeTile = this._findCarrierStandoffTile(
                        unit, primaryThreat, gameMap, TERRAIN_TYPES.WATER, exploredKey, enemyUnits, 4, 7, engine
                    ) || this._findClosest(unit, friendlyPorts);
                    if (safeTile && (safeTile.x !== unit.x || safeTile.y !== unit.y)) {
                        moveCommands.push({ unitId: unit.id, destination: { x: safeTile.x, y: safeTile.y } });
                    }
                    continue;
                }

                // 7. Hold station if low-fuel friendly fighters are inbound to land & refuel
                if (nearbyLowFuelFighters.length > 0) {
                    continue;
                }

                // 8. Maintain safe naval standoff range (4-7 tiles) near explored ocean fronts
                if (nearestFront) {
                    const alreadyAtStandoff = distToFront >= 4 && distToFront <= 7 &&
                        gameMap[unit.y]?.[unit.x]?.terrain === TERRAIN_TYPES.WATER;
                    if (!alreadyAtStandoff) {
                        const standoffTile = this._findCarrierStandoffTile(
                            unit, nearestFront, gameMap, TERRAIN_TYPES.WATER, exploredKey, enemyUnits, 4, 7, engine
                        );
                        if (standoffTile && (standoffTile.x !== unit.x || standoffTile.y !== unit.y)) {
                            moveCommands.push({ unitId: unit.id, destination: standoffTile });
                        }
                    }
                }
                continue;
            }

            // --- OTHER SEA UNITS (Destroyer, Submarine, Battleship) ---
            if (config.isSea) {
                const seaTargets = enemyUnits.filter(u => {
                    const uCfg = UNIT_TYPES_CONFIG[u.type];
                    if (u.type === 'SUBMARINE' && unit.type !== 'DESTROYER') return false;
                    // Submarines cannot attack land units; surface ships CAN bombard coastal land units!
                    if (unit.type === 'SUBMARINE') return uCfg.isSea;
                    return uCfg.isSea || this._isAdjacentToWater(u.x, u.y, gameMap, TERRAIN_TYPES.WATER);
                });

                if (seaTargets.length > 0) {
                    const targetUnit = this._findClosest(unit, seaTargets);
                    // Target the enemy unit's exact tile (even if coastal LAND!) so findPath sails
                    // to the adjacent water tile and executeMove initiates coastal naval combat!
                    moveCommands.push({ unitId: unit.id, destination: { x: targetUnit.x, y: targetUnit.y } });
                } else {
                    // No visible enemy targets: blockade/patrol near explored enemy port cities, or scout unexplored water
                    const fallbackPorts = enemyCities.filter(c => c.isPort);
                    const port = this._findClosest(unit, fallbackPorts);
                    if (port) {
                        const coastalWater = this._findNearestWaterTileNear(port.x, port.y, gameMap, TERRAIN_TYPES.WATER);
                        if (coastalWater) {
                            moveCommands.push({ unitId: unit.id, destination: coastalWater });
                        }
                    } else {
                        const scoutWater = this._findClosestUnexploredTile(unit, gameMap, exploredKey, TERRAIN_TYPES.WATER);
                        if (scoutWater) {
                            moveCommands.push({ unitId: unit.id, destination: scoutWater });
                        }
                    }
                }
                continue;
            }

            // --- LAND UNITS (ARMY): 1. Conquer/Fight -> 2. Explore unexplored land -> 3. Embark ---
            const unitComp = landComponentMap[unit.y]?.[unit.x] ?? -1;
            const sameLandTargets = [
                ...nonMyCities.filter(c => landComponentMap[c.y]?.[c.x] === unitComp),
                ...enemyUnits.filter(u => UNIT_TYPES_CONFIG[u.type].isLand && landComponentMap[u.y]?.[u.x] === unitComp)
            ];

            if (sameLandTargets.length > 0) {
                const target = this._findClosest(unit, sameLandTargets);
                if (target) {
                    moveCommands.push({ unitId: unit.id, destination: { x: target.x, y: target.y } });
                }
                continue;
            }

            // Prefer exploring any unexplored land on this island over getting back onto a transport!
            const unexploredHere = unexploredByComp.get(unitComp) || [];
            if (unexploredHere.length > 0) {
                const exploreTile = this._findClosest(unit, unexploredHere);
                if (exploreTile) {
                    moveCommands.push({ unitId: unit.id, destination: { x: exploreTile.x, y: exploreTile.y } });
                }
                continue;
            }

            // Island is completely conquered AND fully explored: board a ready transport or rally at a local port.
            const readyTransports = myUnits.filter(t => {
                if (t.type !== 'TRANSPORT') return false;
                if (t.status === 'unloading') return false;
                if (t.lastUnloadDay !== undefined && (engine.currentDay - t.lastUnloadDay) <= 1) return false;
                if (t.cargo.length >= UNIT_TYPES_CONFIG.TRANSPORT.cargoCapacity) return false;
                return engine.getDistance(unit.x, unit.y, t.x, t.y) <= 10;
            });
            const nearestTransport = this._findClosest(unit, readyTransports);
            if (nearestTransport) {
                moveCommands.push({ unitId: unit.id, destination: { x: nearestTransport.x, y: nearestTransport.y } });
            } else {
                const localPorts = myCities.filter(c => c.isPort && landComponentMap[c.y]?.[c.x] === unitComp);
                const rally = this._findClosest(unit, localPorts);
                if (rally && (rally.x !== unit.x || rally.y !== unit.y)) {
                    moveCommands.push({ unitId: unit.id, destination: { x: rally.x, y: rally.y } });
                }
            }
        }

        return { productionCommands, loadCommands, unloadCommands, moveCommands };
    }

    _isAdjacentToActiveIsland(unit, gameMap, landComponentMap, islandNeedsArmies, LAND, engine) {
        return engine.getAdjacentTiles(unit.x, unit.y).some(pos => {
            const tile = gameMap[pos.y]?.[pos.x];
            if (!tile || tile.terrain !== LAND) return false;
            return islandNeedsArmies(landComponentMap[pos.y][pos.x]);
        });
    }

    _findIdleIslandArmyNearby(transport, units, gameMap, engine, ownerId, landComponentMap, islandNeedsArmies) {
        const tilesToCheck = [{ x: transport.x, y: transport.y }, ...engine.getAdjacentTiles(transport.x, transport.y)];
        for (const pos of tilesToCheck) {
            const tile = gameMap[pos.y]?.[pos.x];
            if (!tile) continue;
            const army = tile.units
                .map(id => units[id])
                .find(u =>
                    u &&
                    u.owner === ownerId &&
                    u.type === 'ARMY' &&
                    u.status !== 'transported' &&
                    u.movesRemaining > 0 &&
                    !islandNeedsArmies(landComponentMap[u.y]?.[u.x] ?? -1)
                );
            if (army) return army;
        }
        return null;
    }

    _findAdjacentCarrierFighter(carrier, units, gameMap, engine, ownerId, allowStagingLoad) {
        const tilesToCheck = [{ x: carrier.x, y: carrier.y }, ...engine.getAdjacentTiles(carrier.x, carrier.y)];
        for (const pos of tilesToCheck) {
            const tile = gameMap[pos.y]?.[pos.x];
            if (!tile) continue;
            const fighter = tile.units
                .map(id => units[id])
                .find(u =>
                    u &&
                    u.owner === ownerId &&
                    u.type === 'FIGHTER' &&
                    u.status !== 'transported' &&
                    u.movesRemaining > 0 &&
                    (allowStagingLoad || u.fuelRemaining <= Math.floor(u.maxFuel * 0.6))
                );
            if (fighter) return fighter;
        }
        return null;
    }

    _findCarrierStandoffTile(carrier, anchor, gameMap, WATER, exploredKey, enemyUnits, minRange, maxRange, engine) {
        const height = gameMap.length;
        const width = gameMap[0]?.length || 0;
        let bestExplored = null;
        let bestExploredScore = Infinity;
        let bestAny = null;
        let bestAnyScore = Infinity;

        for (let radius = minRange; radius <= maxRange; radius++) {
            for (let dy = -radius; dy <= radius; dy++) {
                for (let dx = -radius; dx <= radius; dx++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
                    const nx = anchor.x + dx;
                    const ny = anchor.y + dy;
                    if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
                    const tile = gameMap[ny][nx];
                    if (tile.terrain !== WATER) continue;

                    // Keep safe standoff distance (>= minRange) from all visible enemy units
                    const tooCloseToEnemy = enemyUnits.some(
                        e => engine.getDistance(nx, ny, e.x, e.y) < minRange
                    );
                    if (tooCloseToEnemy) continue;

                    const score = Math.hypot(nx - carrier.x, ny - carrier.y) + Math.abs(radius - 5) * 0.5;
                    if (tile[exploredKey]) {
                        if (score < bestExploredScore) {
                            bestExploredScore = score;
                            bestExplored = { x: nx, y: ny };
                        }
                    } else if (score < bestAnyScore) {
                        bestAnyScore = score;
                        bestAny = { x: nx, y: ny };
                    }
                }
            }
        }
        return bestExplored || bestAny;
    }

    _findClosestUnexploredTile(origin, gameMap, exploredKey, terrainFilter = null, predicate = null) {
        const h = gameMap.length;
        const w = gameMap[0]?.length || 0;
        const step = Math.max(1, Math.floor(Math.max(w, h) / 30));
        let best = null;
        let bestDist = Infinity;

        for (let y = 0; y < h; y += step) {
            for (let x = 0; x < w; x += step) {
                const tile = gameMap[y][x];
                if (tile[exploredKey]) continue;
                if (terrainFilter !== null && tile.terrain !== terrainFilter) continue;
                if (predicate && !predicate(x, y)) continue;
                const d = Math.hypot(x - origin.x, y - origin.y);
                if (d < bestDist) {
                    bestDist = d;
                    best = { x, y };
                }
            }
        }
        return best;
    }

    _findClosestUnexploredLand(origin, unexploredByComp) {
        let best = null;
        let bestDist = Infinity;
        for (const tiles of unexploredByComp.values()) {
            // Sample stride for speed on very large maps
            const step = Math.max(1, Math.floor(tiles.length / 40));
            for (let i = 0; i < tiles.length; i += step) {
                const t = tiles[i];
                const d = Math.hypot(t.x - origin.x, t.y - origin.y);
                if (d < bestDist) {
                    bestDist = d;
                    best = t;
                }
            }
        }
        return best;
    }

    _findClosest(origin, candidates) {
        let best = null;
        let bestDist = Infinity;
        for (const c of candidates) {
            const d = Math.hypot(c.x - origin.x, c.y - origin.y);
            if (d < bestDist) {
                bestDist = d;
                best = c;
            }
        }
        return best;
    }

    _isAdjacentToWater(x, y, gameMap, WATER) {
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (dx === 0 && dy === 0) continue;
                if (gameMap[y + dy]?.[x + dx]?.terrain === WATER) return true;
            }
        }
        return false;
    }

    _findNearestWaterTileNear(x, y, gameMap, WATER) {
        const height = gameMap.length;
        const width = gameMap[0]?.length || 0;
        for (let radius = 1; radius <= 12; radius++) {
            for (let dy = -radius; dy <= radius; dy++) {
                for (let dx = -radius; dx <= radius; dx++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
                    const nx = x + dx;
                    const ny = y + dy;
                    if (nx >= 0 && nx < width && ny >= 0 && ny < height && gameMap[ny][nx].terrain === WATER) {
                        return { x: nx, y: ny };
                    }
                }
            }
        }
        return null;
    }

    _analyzeLandComponents(gameMap, LAND, exploredKey) {
        const h = gameMap.length;
        const w = gameMap[0]?.length || 0;
        const comp = Array.from({ length: h }, () => Array(w).fill(-1));
        const unexploredByComp = new Map();
        let nextId = 0;

        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                if (gameMap[y][x].terrain === LAND && comp[y][x] === -1) {
                    const id = nextId++;
                    const unexplored = [];
                    const queue = [{ x, y }];
                    comp[y][x] = id;
                    let head = 0;
                    while (head < queue.length) {
                        const curr = queue[head++];
                        if (!gameMap[curr.y][curr.x][exploredKey]) {
                            unexplored.push(curr);
                        }
                        for (let dy = -1; dy <= 1; dy++) {
                            for (let dx = -1; dx <= 1; dx++) {
                                if (dx === 0 && dy === 0) continue;
                                const nx = curr.x + dx;
                                const ny = curr.y + dy;
                                if (nx >= 0 && nx < w && ny >= 0 && ny < h &&
                                    gameMap[ny][nx].terrain === LAND && comp[ny][nx] === -1) {
                                    comp[ny][nx] = id;
                                    queue.push({ x: nx, y: ny });
                                }
                            }
                        }
                    }
                    if (unexplored.length > 0) {
                        unexploredByComp.set(id, unexplored);
                    }
                }
            }
        }
        return { comp, unexploredByComp };
    }
}
