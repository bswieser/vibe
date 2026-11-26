/**
 * @file ai-controller.js
 * @description Symmetric AI controller capable of playing for either 'ai' or 'player' (Auto Play).
 * Handles production, exploration-first landmass expansion, anti-loop transport ferrying,
 * surface naval bombardment of coastal land units, and aircraft refueling/scouting.
 */

export class AIController {
    /**
     * @param {() => number} [rng=Math.random]
     */
    constructor(rng = Math.random) {
        this.rng = rng;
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

        const productionCommands = [];
        const loadCommands = [];
        const unloadCommands = [];
        const moveCommands = [];

        const myCities = Object.values(cities).filter(c => c.owner === ownerId);
        const myUnits = Object.values(units).filter(u => u.owner === ownerId);
        const neutralCities = Object.values(cities).filter(c => c.owner === 'neutral');
        const enemyCities = Object.values(cities).filter(c => c.owner === enemyId);
        const enemyUnits = Object.values(units).filter(u => u.owner === enemyId && u.status !== 'transported');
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

            // --- OTHER SEA UNITS (Destroyer, Submarine, Battleship, Carrier) ---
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
                    // No visible enemy targets: blockade/patrol near enemy port cities
                    const fallbackPorts = enemyCities.filter(c => c.isPort);
                    const port = this._findClosest(unit, fallbackPorts);
                    if (port) {
                        const coastalWater = this._findNearestWaterTileNear(port.x, port.y, gameMap, TERRAIN_TYPES.WATER);
                        if (coastalWater) {
                            moveCommands.push({ unitId: unit.id, destination: coastalWater });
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
