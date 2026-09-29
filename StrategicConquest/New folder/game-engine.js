import { generateNewMap } from './map-generator.js';
import { aiTurn } from './ai-controller.js';

// --- CORE GAME CONSTANTS ---
export const TILE_SIZE = 16;
export const WORLD_WIDTH_TILES = 100;
export const WORLD_HEIGHT_TILES = 60;
export const WORLD_WIDTH_PX = WORLD_WIDTH_TILES * TILE_SIZE;
export const WORLD_HEIGHT_PX = WORLD_HEIGHT_TILES * TILE_SIZE;
export const BATTLE_FLASH_DURATION = 500;
export const TERRAIN_TYPES = { WATER: 0, LAND: 1 };
export const PLAYER_ID = 'player';
export const AI_ID = 'ai';
export const NEUTRAL_ID = 'neutral';

export const UNIT_TYPES_CONFIG = {
    ARMY:      { name: "Army",      strength: 1, maxMoves: 6,  cost: 4,  isLand: true, isAir: false, isSea: false, canCapture: true,  fuel: 0,  cargoCapacity: 0, productionGroup: 'ground' },
    FIGHTER:   { name: "Fighter",   strength: 1,  maxMoves: 20, cost: 10, isLand: false, isAir: true,  isSea: false, canCapture: false, fuel: 20, cargoCapacity: 0, attackBonusVsAir: 2, productionGroup: 'air' },
    TRANSPORT: { name: "Transport", strength: 3,  maxMoves: 8,  cost: 15, isLand: false, isAir: false, isSea: true,  canCapture: false, fuel: 0,  cargoCapacity: 8, canCarry: ['ARMY'], productionGroup: 'naval' },
    CARRIER:   { name: "Carrier",   strength: 8, maxMoves: 3, cost: 25, isLand: false, isAir: false, isSea: true, canCapture: false, fuel: 0, cargoCapacity: 10, canCarry: ['FIGHTER'], productionGroup: 'naval' },
    SUBMARINE: { name: "Submarine", strength: 3,  maxMoves: 2,  cost: 15, isLand: false, isAir: false, isSea: true,  canCapture: false, fuel: 0,  cargoCapacity: 0, isStealth: true, attackBonusVsSea: 2, productionGroup: 'naval' },
    DESTROYER: { name: "Destroyer", strength: 3,  maxMoves: 4,  cost: 15, isLand: false, isAir: false, isSea: true,  canCapture: false, fuel: 0,  cargoCapacity: 0, detectsSubmarines: true, attackBonusVsSub: 2, productionGroup: 'naval' },
    BATTLESHIP:{ name: "Battleship",strength: 15, maxMoves: 3,  cost: 25, isLand: false, isAir: false, isSea: true,  canCapture: false, fuel: 0,  cargoCapacity: 0, productionGroup: 'naval' },
    BOMBER:    { name: "Bomber",    strength: 2,  maxMoves: 10, cost: 20, isLand: false, isAir: true,  isSea: false, canCapture: false, fuel: 30, cargoCapacity: 0, isSingleUseAttacker: true, productionGroup: 'air' }
};

// --- GAME STATE VARIABLES ---
export let gameMap = [], cities = {}, units = {};
export let currentPlayer = PLAYER_ID, currentDay = 1, difficulty = 3;
export let selectedUnitId = null, selectedCityId = null;
export let gameRunning = false, unitCounter = 0, cityCounter = 0;
export let pendingProductionChange = { cityId: null, unitType: null };
export let lastSelectedIdleUnitIndex = -1;

// --- EXPORTED UI/LOGGING HOOKS (to be set by UI) ---
export let logMessage = () => {};
export let flashTile = () => {};
export let updateUI = () => {};
export let redrawAll = () => {};
export let gameOver = () => {};
export let centerViewOn = () => {};
export let selectNextIdlePlayerUnit = () => {};
export let preRenderMinimapBackground = () => {};
export let updateFogOfWarForMinimap = () => {};

export function setHooks(hooks) {
    logMessage = hooks.logMessage;
    flashTile = hooks.flashTile;
    updateUI = hooks.updateUI;
    redrawAll = hooks.redrawAll;
    gameOver = hooks.gameOver;
    centerViewOn = hooks.centerViewOn;
    selectNextIdlePlayerUnit = hooks.selectNextIdlePlayerUnit;
    preRenderMinimapBackground = hooks.preRenderMinimapBackground;
    updateFogOfWarForMinimap = hooks.updateFogOfWarForMinimap;
}

export function setDifficulty(d) {
    difficulty = d;
}

export function setSelectedUnitId(id) {
    selectedUnitId = id;
}

export function setSelectedCityId(id) {
    selectedCityId = id;
}

export function setLastSelectedIdleUnitIndex(index) {
    lastSelectedIdleUnitIndex = index;
}

export function setPendingProductionChange(data) {
    pendingProductionChange = data;
}

// --- CORE GAME LOOP & TURN MANAGEMENT ---
export async function initializeGame() {
    logMessage("---------------------------------", "system");
    logMessage("Starting new game...");
    gameRunning = true;
    currentPlayer = PLAYER_ID;
    currentDay = 1;
    unitCounter = 0;
    cityCounter = 0;
    cities = {};
    units = {};
    selectedUnitId = null;
    selectedCityId = null;
    lastSelectedIdleUnitIndex = -1;

    const { gameMapData, citiesData, unitsData } = generateNewMap(difficulty);
    gameMap = gameMapData;

    citiesData.forEach(cityData => {
        createCity(cityData.x, cityData.y, cityData.owner, cityData.name);
    });

    unitsData.forEach(unitData => {
        createUnit(unitData.type, unitData.owner, unitData.x, unitData.y);
    });

    Object.values(cities).forEach(city => city.isPort = checkIsPort(city.x, city.y));

    // Initial Fog of War reveal
    Object.values(units).forEach(unit => updateFogOfWar(unit.owner, unit.x, unit.y, 2));
    Object.values(cities).forEach(city => updateFogOfWar(city.owner, city.x, city.y, 3));

    preRenderMinimapBackground();

    const playerStartCity = Object.values(cities).find(c => c.owner === PLAYER_ID);
    if (playerStartCity) {
        centerViewOn(playerStartCity.x, playerStartCity.y);
    } else {
        centerViewOn(Math.floor(WORLD_WIDTH_TILES / 2), Math.floor(WORLD_HEIGHT_TILES / 2));
    }

    updateUI();
    logMessage(`Game started. Difficulty: ${difficulty}. Player turn.`);
    redrawAll();
}

export async function endTurn() {
    if (!gameRunning) return;
    logMessage(`Player ${currentPlayer} ends turn.`);

    if (currentPlayer === PLAYER_ID) {
        selectedUnitId = null;
        selectedCityId = null;
        currentPlayer = AI_ID;
        updateUI();
        redrawAll();
        setTimeout(aiTurn, 250);
    } else { // AI's turn is ending
        currentPlayer = PLAYER_ID;
        currentDay++;
        logMessage(`Day ${currentDay} begins.`, 'system');

        Object.values(units).filter(u => u.owner === PLAYER_ID).forEach(unit => {
            const unitConfig = UNIT_TYPES_CONFIG[unit.type];
            if (!unit.madeOpportunityAttack) {
                unit.movesRemaining = unit.crippled ? Math.floor(unitConfig.maxMoves / 2) : unitConfig.maxMoves;
            }
            unit.madeOpportunityAttack = false;
            unit.hasAttackedThisTurn = false;

            const tile = gameMap[unit.y]?.[unit.x];
            const cityOnTile = tile?.cityId ? cities[tile.cityId] : null;

            if (unit.crippled && cityOnTile && cityOnTile.owner === PLAYER_ID) {
                unit.currentStrength++;
                if(unit.currentStrength >= unit.strength) {
                    unit.currentStrength = unit.strength;
                    unit.crippled = false;
                    logMessage(`${unit.type} ${unit.id} fully repaired.`, 'success');
                }
            }

            if (unitConfig.isAir) {
                const isLanded = (cityOnTile && cityOnTile.owner === PLAYER_ID) || (unit.transportedBy && units[unit.transportedBy]?.type === 'CARRIER');
                if (isLanded) {
                    unit.fuelRemaining = unit.maxFuel;
                } else if (!unit.hasMovedThisTurn) {
                    unit.fuelRemaining--;
                    logMessage(`${unit.type} ${unit.id} used 1 fuel to hover.`, 'info');
                    if (unit.fuelRemaining <= 0) {
                        logMessage(`${unit.type} ${unit.id} crashed out of fuel!`, 'error');
                        destroyUnit(unit.id);
                    }
                }
            }
            unit.hasMovedThisTurn = false;
            if (unit.status === 'sleeping') unit.movesRemaining = 0;
        });

        handleCityProduction(PLAYER_ID);
        await processAllAutomatedMoves(PLAYER_ID);
        logMessage("Player's turn.");
        selectNextIdlePlayerUnit();
    }
    updateUI();
    redrawAll();
}


// --- MOVEMENT & COMBAT ---
export function checkForInterrupts(unit) {
    if (!unit) return false;
    const adjacentTiles = getAdjacentTiles(unit.x, unit.y);
    let interrupt = false;
    for (const tilePos of adjacentTiles) {
        const tile = gameMap[tilePos.y][tilePos.x];
        const hasEnemyUnit = tile.units.some(uid => {
            const otherUnit = units[uid];
            if (!otherUnit || otherUnit.owner === unit.owner) return false;
            if (otherUnit.type === 'SUBMARINE' && unit.type !== 'DESTROYER') return false;
            return true;
        });
        const nonPlayerCity = tile.cityId && cities[tile.cityId] && cities[tile.cityId].owner !== unit.owner;

        if (hasEnemyUnit || nonPlayerCity) {
            interrupt = true;
            break;
        }
    }

    if (interrupt && unit.destination) {
        logMessage(`${unit.type} ${unit.id} halted: encountered new situation.`, 'important');
        unit.destination = null;
        unit.status = 'idle';
        return true;
    }
    return false;
}

export async function executeMove(unitId, path) {
    let unit = units[unitId];
    if (!unit) return;

    const stepsToTake = Math.min(path.length, unit.movesRemaining);
    if (stepsToTake === 0) return;

    let stepsTaken = 0;
    for(let i = 0; i < stepsToTake; i++) {
        unit = units[unitId];
        if (!unit) break;

        const step = path[i];
        const enemyOnTile = gameMap[step.y]?.[step.x]?.units.map(id => units[id]).find(u => u && u.owner !== unit.owner);

        if (enemyOnTile) {
            if(enemyOnTile.type === 'SUBMARINE' && unit.type !== 'DESTROYER') {
                logMessage(`${unit.type} ${unit.id} move blocked.`, 'info');
                unit.destination = null;
                unit.status = 'idle';
                break;
            }
            initiateCombat(unitId, enemyOnTile.id);
            break;
        }

        if (isMoveValid(unit, step.x, step.y)) {
            stepsTaken++;
            const moveResult = moveUnitOnDataLayer(unitId, step.x, step.y);
            if (!moveResult) {
                break;
            }
            if (checkForInterrupts(units[unitId])) {
                break;
            }
        } else {
            break;
        }
    }

    unit = units[unitId];
    if (unit && stepsTaken > 0) {
        unit.movesRemaining -= stepsTaken;
        unit.hasMovedThisTurn = true;

        const finalTile = gameMap[unit.y][unit.x];
        if (finalTile.cityId && cities[finalTile.cityId]?.owner !== unit.owner) {
            if (!finalTile.units.some(uid => units[uid] && units[uid].owner !== unit.owner && uid !== unitId)) {
                captureCity(unitId, finalTile.cityId);
            }
        }
    }
    updateUI();
    redrawAll();
}

export function moveUnitOnDataLayer(unitId, targetX, targetY) {
    const unit = units[unitId];
    if (!unit) return false;

    const oldTileUnits = gameMap[unit.y][unit.x].units;
    const unitIndex = oldTileUnits.indexOf(unitId);
    if (unitIndex > -1) oldTileUnits.splice(unitIndex, 1);

    unit.x = targetX;
    unit.y = targetY;
    gameMap[targetY][targetX].units.push(unitId);

    const unitConfig = UNIT_TYPES_CONFIG[unit.type];
    if (unit.cargo && unit.cargo.length > 0) {
        unit.cargo.forEach(cargoId => {
            if(units[cargoId]) {
                units[cargoId].x = targetX;
                units[cargoId].y = targetY;
            }
        });
    }

    if (unitConfig.isAir) {
        const tile = gameMap[targetY]?.[targetX];
        const cityOnTile = tile?.cityId ? cities[tile.cityId] : null;
        const carrierOnTile = tile?.units.map(id => units[id]).find(u => u && u.owner === unit.owner && u.type === 'CARRIER');
        const isLanded = (cityOnTile && cityOnTile.owner === unit.owner) || carrierOnTile;

        if (isLanded) {
            if (unit.fuelRemaining < unit.maxFuel) {
                unit.fuelRemaining = unit.maxFuel;
                logMessage(`${unit.type} refueled.`, 'success');
            }
        } else {
            unit.fuelRemaining--;
            if (unit.fuelRemaining <= 0) {
                logMessage(`${unit.type} ${unit.id} crashed out of fuel!`, 'error');
                destroyUnit(unitId);
                return false;
            }
        }
    }

    updateFogOfWar(unit.owner, unit.x, unit.y);
    return true;
}

export function isMoveValid(unit, targetX, targetY) {
    if (targetX < 0 || targetX >= WORLD_WIDTH_TILES || targetY < 0 || targetY >= WORLD_HEIGHT_TILES) return false;

    const unitConfig = UNIT_TYPES_CONFIG[unit.type];
    const targetTile = gameMap[targetY][targetX];

    if (unitConfig.isLand && targetTile.terrain === TERRAIN_TYPES.WATER) return false;
    if (unitConfig.isSea && targetTile.terrain === TERRAIN_TYPES.LAND && !(targetTile.cityId && cities[targetTile.cityId]?.isPort)) return false;

    if (targetTile.units.some(uid => {
        const otherUnit = units[uid];
        if (!otherUnit || otherUnit.owner === unit.owner) return false;
        if (otherUnit.type === 'SUBMARINE' && unit.type !== 'DESTROYER') return true;
        if (otherUnit.owner !== unit.owner) return true;
        return false;
    })) {
        return false;
    }

    return true;
}

export async function processAllAutomatedMoves(ownerId) {
    const unitsToProcess = Object.values(units).filter(u => u.owner === ownerId && u.destination && u.status === 'movingToDestination');
    for (const unit of unitsToProcess) {
        if (!units[unit.id] || !unit.destination) continue;

        const path = getPath(unit.x, unit.y, unit.destination.x, unit.destination.y);
        if (path.length > 0) {
            await executeMove(unit.id, path);
            if (units[unit.id] && unit.destination && unit.x === unit.destination.x && unit.y === unit.destination.y) {
                unit.destination = null;
                unit.status = 'idle';
                logMessage(`${unit.type} ${unit.id} reached its destination.`, 'info');
            }
        } else {
            unit.destination = null;
            unit.status = 'idle';
            logMessage(`No path found for ${unit.type} ${unit.id}, destination cancelled.`, 'info');
        }
    }
}

export function initiateCombat(attackerId, defenderId) {
    const attacker = units[attackerId];
    const defender = units[defenderId];
    if (!attacker || !defender) return;

    if(attacker.crippled && attacker.hasAttackedThisTurn) {
        logMessage(`${attacker.type} is crippled and cannot attack again this turn.`);
        return;
    }

    if (attacker.type === 'BOMBER' && (UNIT_TYPES_CONFIG[defender.type].isLand || UNIT_TYPES_CONFIG[defender.type].isSea)) {
        logMessage(`Bomber ${attacker.id} attacks tile (${defender.x}, ${defender.y})!`, 'combat');
        const blastRadius = getBomberStats().blastRadius;
        const tilesToBomb = getTilesInRadius(defender.x, defender.y, blastRadius);

        destroyUnit(attackerId);

        tilesToBomb.forEach(tilePos => {
            flashTile(tilePos.x, tilePos.y, 'neutral');
            const tile = gameMap[tilePos.y][tilePos.x];
            [...tile.units].forEach(uid => {
                logMessage(`${units[uid].type} destroyed in bombing!`, 'error');
                destroyUnit(uid);
            });
            if (tile.cityId && cities[tile.cityId]) {
                logMessage(`City ${cities[tile.cityId].name} neutralized by bombing!`, 'error');
                cities[tile.cityId].owner = NEUTRAL_ID;
                cities[tile.cityId].productionQueue = null;
                cities[tile.cityId].productionProgress = 0;
            }
        });
        updateUI();
        redrawAll();
        return;
    }

    logMessage(`${attacker.owner}'s ${attacker.type} attacks ${defender.owner}'s ${defender.type}!`, 'combat');
    flashTile(defender.x, defender.y, defender.owner);

    attacker.movesRemaining = 0;
    attacker.hasAttackedThisTurn = true;

    let attackerStrength = attacker.currentStrength;
    let defenderStrength = defender.currentStrength;

    if(attacker.type === 'FIGHTER' && (defender.type === 'FIGHTER' || defender.type === 'BOMBER')) attackerStrength *= 2;
    if(attacker.type === 'DESTROYER' && defender.type === 'SUBMARINE') attackerStrength *= 2;
    if(attacker.type === 'SUBMARINE' && UNIT_TYPES_CONFIG[defender.type].isSea) attackerStrength *= 2;

    const defenderCity = cities[gameMap[defender.y][defender.x].cityId];
    if(UNIT_TYPES_CONFIG[defender.type].isSea && defenderCity && defenderCity.isPort){
        defenderStrength /= 8;
        logMessage('Defender caught in port! Strength reduced.', 'info');
    }

    const attackerRoll = Math.random() * attackerStrength;
    const defenderRoll = Math.random() * defenderStrength;

    if (attackerRoll > defenderRoll) {
        logMessage(`Attacker wins! (${attackerRoll.toFixed(1)} vs ${defenderRoll.toFixed(1)})`, 'success');
        const defenderTile = {x: defender.x, y: defender.y};
        destroyUnit(defenderId);

        const otherUnitsOnDefenderTile = gameMap[defenderTile.y][defenderTile.x].units.length > 0;
        if(!otherUnitsOnDefenderTile) {
            moveUnitOnDataLayer(attackerId, defenderTile.x, defenderTile.y);
        }

    } else {
        logMessage(`Defender holds! (${defenderRoll.toFixed(1)} vs ${attackerRoll.toFixed(1)})`, 'error');
        attacker.currentStrength = Math.max(1, Math.floor(attacker.currentStrength / 2));
        attacker.crippled = true;
        if (attacker.currentStrength < 1) {
            logMessage(`${attacker.type} was destroyed in the counter-attack.`, 'error');
            destroyUnit(attackerId);
        } else {
            logMessage(`${attacker.type} was damaged and is now crippled. Strength: ${attacker.currentStrength}.`, 'combat');
        }
    }
    updateUI();
    redrawAll();
}

export function captureCity(unitId, cityId) {
    const unit = units[unitId];
    const city = cities[cityId];
    if (!unit || !city || !UNIT_TYPES_CONFIG[unit.type].canCapture || city.owner === unit.owner) return;

    if (city.owner === NEUTRAL_ID) {
        logMessage(`${unit.owner}'s ${unit.type} captures Neutral city ${city.name}!`, 'important');
        city.owner = unit.owner;
        destroyUnit(unitId);
    } else {
        if (Math.random() < 0.5) {
            logMessage(`${unit.owner}'s ${unit.type} successfully captures ${city.name}!`, 'important');
            city.owner = unit.owner;
            city.productionQueue = null;
            city.productionProgress = 0;
            destroyUnit(unitId);
        } else {
            logMessage(`${unit.owner}'s ${unit.type} failed to capture ${city.name} and was destroyed!`, 'error');
            destroyUnit(unitId);
        }
    }
    flashTile(city.x, city.y, city.owner);
    updateUI();
    checkWinCondition();
}

// --- UNIT/CITY MANAGEMENT & ACTIONS ---
export function createCity(x, y, owner, name) {
    const id = `city_${cityCounter++}`;
    cities[id] = { id, x, y, owner, name: name || `City ${id}`, isPort: false, productionQueue: null, productionProgress: 0 };
    gameMap[y][x].cityId = id;
    return cities[id];
}

export function createUnit(type, owner, x, y) {
    const id = `unit_${unitCounter++}`;
    const config = { ...UNIT_TYPES_CONFIG[type] };
    if (type === 'BOMBER') config.cost = getBomberStats().cost;
    units[id] = { id, type, owner, x, y, strength: config.strength, currentStrength: config.strength, maxMoves: config.maxMoves, movesRemaining: config.maxMoves, fuelRemaining: config.fuel, maxFuel: config.fuel, cargo: [], status: 'idle', productionCost: config.cost, destination: null, transportedBy: null, hasMovedThisTurn: false, hasAttackedThisTurn: false, crippled: false };
    gameMap[y][x].units.push(id);
    return units[id];
}

export function destroyUnit(unitId) {
    const unit = units[unitId];
    if (!unit) return;
    if (gameMap[unit.y]?.[unit.x]?.units.includes(unitId)) {
        gameMap[unit.y][unit.x].units.splice(gameMap[unit.y][unit.x].units.indexOf(unitId), 1);
    }
    Object.values(units).forEach(u => {
        if ((u.type === 'TRANSPORT' || u.type === 'CARRIER') && u.cargo.includes(unitId)) {
            u.cargo.splice(u.cargo.indexOf(unitId), 1);
        }
    });
    delete units[unitId];
    if (selectedUnitId === unitId) selectedUnitId = null;
}

export function handleCityProduction(ownerId) {
    Object.values(cities).filter(c => c.owner === ownerId).forEach(city => {
        if (city.productionQueue) {
            city.productionProgress++;
            const unitConfig = UNIT_TYPES_CONFIG[city.productionQueue.type];
            let cost = unitConfig.cost;
            if (city.productionQueue.type === 'BOMBER') cost = getBomberStats().cost;
            if (city.productionProgress >= cost) {
                createUnit(city.productionQueue.type, ownerId, city.x, city.y);
                logMessage(`${unitConfig.name} produced in ${city.name}.`, ownerId === PLAYER_ID ? 'success' : 'ai');
                city.productionProgress = 0;
            }
        }
    });
}

export function setCityProduction(cityId, unitType) {
    const city = cities[cityId];
    if (!city || (city.owner !== PLAYER_ID && city.owner !== AI_ID)) return;
    if (city.owner === PLAYER_ID && city.productionQueue && city.productionProgress > 0 && city.productionQueue.type !== unitType) {
        pendingProductionChange = { cityId, unitType };
        return 'confirm_needed';
    }
    _applyProductionChange(cityId, unitType);
    return 'applied';
}

export function _applyProductionChange(cityId, unitType) {
    const city = cities[cityId];
    if (!city) return;
    const unitConfig = UNIT_TYPES_CONFIG[unitType];
    if (unitConfig.productionGroup === 'naval' && !city.isPort) {
        logMessage(`Cannot build ${unitType} in non-port city ${city.name}.`, 'error');
        return;
    }
    city.productionQueue = { type: unitType };
    city.productionProgress = 0;
    logMessage(`${city.name} production set to ${unitType}.`, city.owner === PLAYER_ID ? 'info' : 'ai');
    if (city.owner === PLAYER_ID) updateUI();
}

export function sleepUnit() {
    if (!selectedUnitId || !units[selectedUnitId] || units[selectedUnitId].owner !== PLAYER_ID) return;
    const unit = units[selectedUnitId];
    unit.status = 'sleeping';
    unit.movesRemaining = 0;
    logMessage(`${unit.type} ${unit.id} is now sleeping.`, 'info');
    selectedUnitId = null;
    updateUI();
    redrawAll();
}

export function wakeUnit() {
    if (!selectedUnitId || !units[selectedUnitId] || units[selectedUnitId].owner !== PLAYER_ID) return;
    const unit = units[selectedUnitId];
    unit.status = 'idle';
    unit.movesRemaining = UNIT_TYPES_CONFIG[unit.type].maxMoves;
    logMessage(`${unit.type} ${unit.id} has woken up.`, 'info');
    updateUI();
    redrawAll();
}

export function loadTransport() {
    if (!selectedUnitId || !units[selectedUnitId] || units[selectedUnitId].owner !== PLAYER_ID) return;
    const transport = units[selectedUnitId];
    const transportConfig = UNIT_TYPES_CONFIG[transport.type];
    if (!transportConfig.cargoCapacity > 0) return;
    const adjacentTiles = getAdjacentTiles(transport.x, transport.y);
    let cargoUnit = null;
    for (const tilePos of adjacentTiles) {
        const tile = gameMap[tilePos.y][tilePos.x];
        const loadableUnit = tile.units.map(uid => units[uid]).find(u => u && u.owner === PLAYER_ID && transportConfig.canCarry.includes(u.type) && u.status !== 'transported');
        if (loadableUnit) { cargoUnit = loadableUnit; break; }
    }
    if (cargoUnit && transport.cargo.length < transportConfig.cargoCapacity) {
        logMessage(`Loading ${cargoUnit.type} onto ${transport.type}...`, 'success');
        const tile = gameMap[cargoUnit.y][cargoUnit.x];
        tile.units.splice(tile.units.indexOf(cargoUnit.id), 1);
        cargoUnit.status = 'transported';
        cargoUnit.transportedBy = transport.id;
        cargoUnit.x = transport.x;
        cargoUnit.y = transport.y;
        transport.cargo.push(cargoUnit.id);
        transport.movesRemaining--;
        updateUI();
        redrawAll();
    } else {
        logMessage('No valid unit to load nearby or transport is full.', 'error');
    }
}

export function unloadTransport() {
    if (!selectedUnitId || !units[selectedUnitId] || units[selectedUnitId].owner !== PLAYER_ID) return;
    const transport = units[selectedUnitId];
    if (transport.cargo.length === 0) {
        logMessage('Transport is empty.', 'info');
        return;
    }
    const cargoUnitId = transport.cargo[0];
    const cargoUnit = units[cargoUnitId];
    const cargoUnitConfig = UNIT_TYPES_CONFIG[cargoUnit.type];
    const adjacentTiles = getAdjacentTiles(transport.x, transport.y);
    let dropTile = null;
    for (const tilePos of adjacentTiles) {
        const tile = gameMap[tilePos.y][tilePos.x];
        const canDropHere = (cargoUnitConfig.isLand && tile.terrain === TERRAIN_TYPES.LAND) || (cargoUnitConfig.isSea && tile.terrain === TERRAIN_TYPES.WATER) || (cargoUnitConfig.isAir);
        if(canDropHere) { dropTile = tilePos; break; }
    }
    if (dropTile) {
        logMessage(`Unloading ${cargoUnit.type} from ${transport.type}.`, 'success');
        transport.cargo.splice(transport.cargo.indexOf(cargoUnitId), 1);
        cargoUnit.status = 'idle';
        cargoUnit.transportedBy = null;
        cargoUnit.x = dropTile.x;
        cargoUnit.y = dropTile.y;
        cargoUnit.movesRemaining = 0;
        gameMap[dropTile.y][dropTile.x].units.push(cargoUnitId);
        transport.movesRemaining--;
        updateUI();
        redrawAll();
    } else {
        logMessage('No valid adjacent tile to unload unit.', 'error');
    }
}

export function cancelUnitDestination() {
    if (!selectedUnitId || !units[selectedUnitId] || units[selectedUnitId].owner !== PLAYER_ID) return;
    const unit = units[selectedUnitId];
    if(unit.destination){
        unit.status = 'idle';
        unit.destination = null;
        logMessage(`Destination cancelled for ${unit.type} ${unit.id}.`, 'info');
        updateUI();
        redrawAll();
    }
}

export function haltProduction() {
    if (!selectedCityId || !cities[selectedCityId]) return;
    const city = cities[selectedCityId];
    city.productionQueue = null;
    city.productionProgress = 0;
    logMessage(`Production halted in ${city.name}.`, 'info');
    updateUI();
    redrawAll();
}

// --- UTILITIES ---
export function getDistance(x1, y1, x2, y2) { return Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2)); }

export function getPath(startX, startY, endX, endY) {
    const path = [];
    let currentX = startX;
    let currentY = startY;
    let maxPathLength = Math.max(WORLD_WIDTH_TILES, WORLD_HEIGHT_TILES) * 2;
    for (let i = 0; i < maxPathLength; i++) {
        if (currentX === endX && currentY === endY) break;
        const dx = Math.sign(endX - currentX);
        const dy = Math.sign(endY - currentY);
        let moved = false;
        if (dx !== 0 && dy !== 0) { currentX += dx; currentY += dy; moved = true; }
        else if (dx !== 0) { currentX += dx; moved = true; }
        else if (dy !== 0) { currentY += dy; moved = true; }
        if (!moved) break;
        path.push({ x: currentX, y: currentY });
    }
    return path;
}

export function getTilesInRadius(x, y, radius) {
    const tiles = [];
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            const checkX = x + dx;
            const checkY = y + dy;
            if (checkX >= 0 && checkX < WORLD_WIDTH_TILES && checkY >= 0 && checkY < WORLD_HEIGHT_TILES) {
                tiles.push({x: checkX, y: checkY});
            }
        }
    }
    return tiles;
}

export function getAdjacentTiles(x,y) {
    const tiles = [];
    const neighbors = [[0,1], [0,-1], [1,0], [-1,0], [-1,-1], [-1,1], [1,-1], [1,1]];
    for (const [dx, dy] of neighbors) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < WORLD_WIDTH_TILES && ny >= 0 && ny < WORLD_HEIGHT_TILES) {
            tiles.push({x: nx, y: ny});
        }
    }
    return tiles;
}

export function getBomberStats() {
    const gameDayHundred = Math.floor(Math.max(0, currentDay -1) / 100);
    const cost = UNIT_TYPES_CONFIG.BOMBER.cost + (gameDayHundred * 5);
    const blastRadius = gameDayHundred;
    return { cost, blastRadius };
}

export function checkIsPort(cityX, cityY) {
    const neighbors = [[0,1], [0,-1], [1,0], [-1,0]];
    for (const [dx, dy] of neighbors) {
        const waterX = cityX + dx;
        const waterY = cityY + dy;
        if (waterX >= 0 && waterX < WORLD_WIDTH_TILES && waterY >= 0 && waterY < WORLD_HEIGHT_TILES && gameMap[waterY]?.[waterX]?.terrain === TERRAIN_TYPES.WATER) {
            if (getWaterBodySize(waterX, waterY) >= 5) { // MIN_WATER_BODY_FOR_PORT
                return true;
            }
        }
    }
    return false;
}

export function getWaterBodySize(startX, startY) {
    if (gameMap[startY]?.[startX]?.terrain !== TERRAIN_TYPES.WATER) return 0;
    const q = [{x: startX, y: startY}];
    const visited = new Set([`${startX},${startY}`]);
    let count = 0;
    const maxWaterTilesToExplore = 5 + 10;
    while (q.length > 0) {
        const curr = q.shift();
        count++;
        if (count >= maxWaterTilesToExplore) return count;
        const neighbors = [[0,1], [0,-1], [1,0], [-1,0]];
        for (const [dx, dy] of neighbors) {
            const nx = curr.x + dx;
            const ny = curr.y + dy;
            const key = `${nx},${ny}`;
            if (nx >= 0 && nx < WORLD_WIDTH_TILES && ny >= 0 && ny < WORLD_HEIGHT_TILES && gameMap[ny]?.[nx]?.terrain === TERRAIN_TYPES.WATER && !visited.has(key)) {
                visited.add(key);
                q.push({x: nx, y: ny});
            }
        }
    }
    return count;
}

export function checkWinCondition() {
    const playerCitiesCount = Object.values(cities).filter(c => c.owner === PLAYER_ID).length;
    const aiCitiesCount = Object.values(cities).filter(c => c.owner === AI_ID).length;
    const neutralCitiesCount = Object.values(cities).filter(c => c.owner === 'neutral').length;
    const totalCities = playerCitiesCount + aiCitiesCount + neutralCitiesCount;
    if (gameRunning && totalCities > 0) {
        if (playerCitiesCount > 0 && (aiCitiesCount + neutralCitiesCount === 0)) {
            gameOver("VICTORY! You have conquered all cities!");
        } else if (aiCitiesCount > 0 && (playerCitiesCount + neutralCitiesCount === 0)) {
            gameOver("DEFEAT! The AI has conquered all cities!");
        } else if (playerCitiesCount === 0) {
            gameOver("DEFEAT! You have lost all your cities!");
        }
    }
}

export function updateFogOfWar(playerId, x, y, radius = 2) {
    if (playerId !== PLAYER_ID) return;
    let fogChanged = false;
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            const checkX = x + dx;
            const checkY = y + dy;
            if (checkX >= 0 && checkX < WORLD_WIDTH_TILES && checkY >= 0 && checkY < WORLD_HEIGHT_TILES && gameMap[checkY]?.[checkX]) {
                if (!gameMap[checkY][checkX].exploredByPlayer) {
                    gameMap[checkY][checkX].exploredByPlayer = true;
                    fogChanged = true;
                }
            }
        }
    }
    if (fogChanged && gameRunning) {
        updateFogOfWarForMinimap();
    }
}

export function getGameStateForSave() {
    return {
        gameMap,
        cities,
        units,
        currentPlayer,
        currentDay,
        unitCounter,
        cityCounter,
        difficulty,
        selectedUnitId,
        selectedCityId
    };
}

export function loadGameState(loadedState) {
    gameMap = loadedState.gameMap;
    cities = loadedState.cities;
    units = loadedState.units;
    currentPlayer = loadedState.currentPlayer;
    currentDay = loadedState.currentDay;
    unitCounter = loadedState.unitCounter;
    cityCounter = loadedState.cityCounter;
    difficulty = loadedState.difficulty || 3;
    selectedUnitId = loadedState.selectedUnitId || null;
    selectedCityId = loadedState.selectedCityId || null;
    gameRunning = true;

    Object.values(cities).forEach(city => city.isPort = checkIsPort(city.x, city.y));
    preRenderMinimapBackground();
    updateUI();
    redrawAll();
}
