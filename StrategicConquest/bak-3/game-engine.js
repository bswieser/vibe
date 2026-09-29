/**
 * @file game-engine.js
 * @description Core game logic, state management, and rules engine for Strategic Conquest.
 * This module is responsible for how the game works, independent of how it is displayed.
 */

import {generateProceduralMap} from './map-generator.js';
import {AIController} from './ai-controller.js';

// --- GAME STATE & CONSTANTS ---
export let gameMap = [], cities = {}, units = {};
export let WORLD_WIDTH_TILES, WORLD_HEIGHT_TILES;
export let currentPlayer = 'player', currentDay = 1, difficulty = 3;
export let selectedUnitId = null, selectedCityId = null;
export let gameRunning = false;
let unitCounter = 0, cityCounter = 0;
let aiController;

const PLAYER_ID = 'player';
const AI_ID = 'ai';
export const TERRAIN_TYPES = {WATER: 0, LAND: 1};
const MIN_WATER_BODY_FOR_PORT = 5;
export const UNIT_TYPES_CONFIG = {
    ARMY: {name: "Army", strength: 1, maxMoves: 6, cost: 4, isLand: true, canCapture: true, productionGroup: 'ground'},
    FIGHTER: {
        name: "Fighter",
        strength: 1,
        maxMoves: 20,
        cost: 10,
        isAir: true,
        fuel: 20,
        attackBonusVsAir: 2,
        productionGroup: 'air'
    },
    TRANSPORT: {
        name: "Transport",
        strength: 3,
        maxMoves: 8,
        cost: 15,
        isSea: true,
        cargoCapacity: 8,
        canCarry: ['ARMY'],
        productionGroup: 'naval'
    },
    CARRIER: {
        name: "Carrier",
        strength: 8,
        maxMoves: 3,
        cost: 25,
        isSea: true,
        cargoCapacity: 10,
        canCarry: ['FIGHTER'],
        productionGroup: 'naval'
    },
    SUBMARINE: {
        name: "Submarine",
        strength: 3,
        maxMoves: 2,
        cost: 15,
        isSea: true,
        isStealth: true,
        attackBonusVsSea: 2,
        productionGroup: 'naval'
    },
    DESTROYER: {
        name: "Destroyer",
        strength: 3,
        maxMoves: 4,
        cost: 15,
        isSea: true,
        detectsSubmarines: true,
        attackBonusVsSub: 2,
        productionGroup: 'naval'
    },
    BATTLESHIP: {name: "Battleship", strength: 15, maxMoves: 3, cost: 25, isSea: true, productionGroup: 'naval'},
    BOMBER: {
        name: "Bomber",
        strength: 2,
        maxMoves: 10,
        cost: 20,
        isAir: true,
        fuel: 30,
        isSingleUseAttacker: true,
        productionGroup: 'air'
    }
};

// --- CORE GAME LOOP & TURN MANAGEMENT ---

export function initializeNewGame(mapOptions) {
    WORLD_WIDTH_TILES = mapOptions.mapSize;
    WORLD_HEIGHT_TILES = mapOptions.mapSize;
    gameMap = [];
    cities = {};
    units = {};
    unitCounter = 0;
    cityCounter = 0;

    const newMapData = generateProceduralMap(mapOptions);
    adaptGeneratedMap(newMapData.grid, newMapData.startingPositions);

    currentPlayer = PLAYER_ID;
    currentDay = 1;
    difficulty = mapOptions.difficulty;
    selectedUnitId = null;
    selectedCityId = null;
    gameRunning = true;
    aiController = new AIController();

    Object.values(cities).forEach(city => city.isPort = checkIsPort(city.x, city.y));
    Object.values(units).forEach(unit => updateFogOfWar(unit.owner, unit.x, unit.y, 2));
    Object.values(cities).forEach(city => updateFogOfWar(city.owner, city.x, city.y, 3));

    const playerStartCity = Object.values(cities).find(c => c.owner === PLAYER_ID);
    return playerStartCity ? {x: playerStartCity.x, y: playerStartCity.y} : {
        x: Math.floor(WORLD_WIDTH_TILES / 2),
        y: Math.floor(WORLD_HEIGHT_TILES / 2)
    };
}

export async function endTurn() {
    if (!gameRunning) return;

    if (currentPlayer === PLAYER_ID) {
        selectedUnitId = null;
        selectedCityId = null;
        currentPlayer = AI_ID;
    } else {
        currentPlayer = PLAYER_ID;
        currentDay++;

        Object.values(units).filter(u => u.owner === PLAYER_ID).forEach(unit => {
            if (!units[unit.id]) return;
            const unitConfig = UNIT_TYPES_CONFIG[unit.type];
            unit.movesRemaining = unit.crippled ? Math.floor(unitConfig.maxMoves / 2) : unitConfig.maxMoves;
            unit.hasAttackedThisTurn = false;

            const tile = gameMap[unit.y]?.[unit.x];
            const cityOnTile = tile?.cityId ? cities[tile.cityId] : null;

            if (unit.crippled && cityOnTile?.owner === PLAYER_ID) {
                unit.currentStrength++;
                if (unit.currentStrength >= unit.strength) {
                    unit.currentStrength = unit.strength;
                    unit.crippled = false;
                }
            }
            if (unitConfig.isAir) {
                const isLanded = (cityOnTile?.owner === PLAYER_ID) || (unit.transportedBy && units[unit.transportedBy]?.type === 'CARRIER');
                if (isLanded) {
                    unit.fuelRemaining = unit.maxFuel;
                } else {
                    unit.fuelRemaining--;
                    if (unit.fuelRemaining <= 0) {
                        destroyUnit(unit.id);
                    }
                }
            }
            if (unit.status === 'sleeping') unit.movesRemaining = 0;
        });

        handleCityProduction(PLAYER_ID);
        await processAllAutomatedMoves(PLAYER_ID);
    }
}

export async function aiTurn() {
    const gameState = {cities, units, gameMap};
    const aiActions = aiController.executeTurn(gameState);

    for (const command of aiActions.productionCommands) {
        _applyProductionChange(command.cityId, command.unitType);
    }
    handleCityProduction(AI_ID);
    await processAllAutomatedMoves(AI_ID, aiActions.moveCommands);
    await endTurn();
}

async function processAllAutomatedMoves(ownerId, aiCommands = null) {
    const unitsToProcess = aiCommands
        ? aiCommands.map(cmd => ({unit: units[cmd.unitId], dest: cmd.destination})).filter(item => item.unit)
        : Object.values(units).filter(u => u.owner === ownerId && u.destination && u.status === 'movingToDestination');

    for (const item of unitsToProcess) {
        const unit = aiCommands ? item.unit : item;
        const destination = aiCommands ? item.dest : unit.destination;

        if (!units[unit.id] || !destination) continue;
        const path = getPath(unit.x, unit.y, destination.x, destination.y);

        if (path.length > 0) {
            await executeMove(unit.id, path);
            const currentUnit = units[unit.id];
            if (currentUnit && currentUnit.x === destination.x && currentUnit.y === destination.y) {
                currentUnit.destination = null;
                currentUnit.status = 'idle';
            }
        } else if (unit) {
            unit.destination = null;
            unit.status = 'idle';
        }
    }
}

export async function executeMove(unitId, path) {
    let unit = units[unitId];
    if (!unit) return;

    const stepsToTake = Math.min(path.length, unit.movesRemaining);
    if (stepsToTake === 0) return;

    let stepsTaken = 0;
    for (let i = 0; i < stepsToTake; i++) {
        unit = units[unitId];
        if (!unit) break;

        const step = path[i];
        const tile = gameMap[step.y]?.[step.x];
        if (!tile || !isMoveValid(unit, step.x, step.y)) break;

        const enemyOnTile = tile.units.map(id => units[id]).find(u => u && u.owner !== unit.owner && (u.type !== 'SUBMARINE' || unit.type === 'DESTROYER'));

        if (enemyOnTile) {
            initiateCombat(unitId, enemyOnTile.id);
            break;
        }
        if (!moveUnitOnDataLayer(unitId, step.x, step.y)) break;
        stepsTaken++;

        if (unit.owner === PLAYER_ID && checkForInterrupts(unit)) break;
    }

    unit = units[unitId];
    if (unit && stepsTaken > 0) {
        unit.movesRemaining -= stepsTaken;
        const finalTile = gameMap[unit.y][unit.x];
        if (finalTile.cityId && cities[finalTile.cityId]?.owner !== unit.owner && UNIT_TYPES_CONFIG[unit.type].canCapture) {
            if (!finalTile.units.some(uid => units[uid]?.owner !== unit.owner && uid !== unitId)) {
                captureCity(unitId, finalTile.cityId);
            }
        }
    }
}

function isMoveValid(unit, targetX, targetY) {
    const unitConfig = UNIT_TYPES_CONFIG[unit.type];
    const targetTile = gameMap[targetY]?.[targetX];
    if (!targetTile) return false;

    if (unitConfig.isLand && targetTile.terrain === TERRAIN_TYPES.WATER) return false;
    if (unitConfig.isSea && targetTile.terrain === TERRAIN_TYPES.LAND && !(targetTile.cityId && cities[targetTile.cityId]?.isPort)) return false;

    if (targetTile.units.some(uid => units[uid]?.owner !== unit.owner)) return false;

    return true;
}

function moveUnitOnDataLayer(unitId, targetX, targetY) {
    const unit = units[unitId];
    if (!unit) return false;

    gameMap[unit.y][unit.x].units.splice(gameMap[unit.y][unit.x].units.indexOf(unitId), 1);
    unit.x = targetX;
    unit.y = targetY;
    gameMap[targetY][targetX].units.push(unitId);

    if (unit.cargo?.length > 0) {
        unit.cargo.forEach(cargoId => {
            if (units[cargoId]) {
                units[cargoId].x = targetX;
                units[cargoId].y = targetY;
            }
        });
    }

    if (UNIT_TYPES_CONFIG[unit.type].isAir) {
        unit.fuelRemaining--;
        if (unit.fuelRemaining <= 0) {
            destroyUnit(unitId);
            return false;
        }
    }
    updateFogOfWar(unit.owner, unit.x, unit.y, 2);
    return true;
}

function initiateCombat(attackerId, defenderId) {
    const attacker = units[attackerId];
    const defender = units[defenderId];
    if (!attacker || !defender || attacker.hasAttackedThisTurn) return;

    if (attacker.type === 'BOMBER') {
        const blastRadius = Math.floor(currentDay / 100);
        const tilesToBomb = getTilesInRadius(defender.x, defender.y, blastRadius);
        destroyUnit(attackerId);
        tilesToBomb.forEach(tilePos => {
            const tile = gameMap[tilePos.y][tilePos.x];
            [...tile.units].forEach(uid => destroyUnit(uid));
            if (tile.cityId && cities[tile.cityId]) {
                const city = cities[tile.cityId];
                city.owner = 'neutral';
                city.productionQueue = null;
                city.productionProgress = 0;
            }
        });
        return;
    }

    attacker.movesRemaining = 0;
    attacker.hasAttackedThisTurn = true;
    let attackerStrength = attacker.currentStrength;
    let defenderStrength = defender.currentStrength;

    if (attacker.type === 'FIGHTER' && (defender.type === 'FIGHTER' || defender.type === 'BOMBER')) attackerStrength *= 2;
    if (attacker.type === 'DESTROYER' && defender.type === 'SUBMARINE') attackerStrength *= 2;
    if (attacker.type === 'SUBMARINE' && UNIT_TYPES_CONFIG[defender.type].isSea) attackerStrength *= 2;
    if (UNIT_TYPES_CONFIG[defender.type].isSea && cities[gameMap[defender.y][defender.x].cityId]?.isPort) defenderStrength /= 8;

    const attackerRoll = Math.random() * attackerStrength;
    const defenderRoll = Math.random() * defenderStrength;

    if (attackerRoll > defenderRoll) {
        const defenderTilePos = {x: defender.x, y: defender.y};
        destroyUnit(defenderId);
        if (gameMap[defenderTilePos.y][defenderTilePos.x].units.length === 0) {
            moveUnitOnDataLayer(attackerId, defenderTilePos.x, defenderTilePos.y);
        }
    } else {
        attacker.currentStrength = Math.max(1, Math.floor(attacker.currentStrength / 2));
        attacker.crippled = true;
    }
}

function captureCity(unitId, cityId) {
    const unit = units[unitId];
    const city = cities[cityId];
    if (!unit || !city || city.owner === unit.owner) return;

    const captureSuccess = city.owner === 'neutral' || Math.random() < 0.5;
    if (captureSuccess) {
        city.owner = unit.owner;
        city.productionQueue = null;
        city.productionProgress = 0;
    }
    destroyUnit(unitId);
}

// --- ENTITY & STATE MANAGEMENT ---

export function setSelectedUnit(id) {
    selectedUnitId = id;
    selectedCityId = null;
}

export function setSelectedCity(id) {
    selectedCityId = id;
    selectedUnitId = null;
}

export function clearSelection() {
    selectedUnitId = null;
    selectedCityId = null;
}

export function setUnitDestination(unitId, dest) {
    if (units[unitId]) {
        units[unitId].destination = dest;
        units[unitId].status = 'movingToDestination';
    }
}

function createUnit(type, owner, x, y) {
    const id = `unit_${unitCounter++}`;
    const config = {...UNIT_TYPES_CONFIG[type]};
    units[id] = {
        id,
        type,
        owner,
        x,
        y,
        strength: config.strength,
        currentStrength: config.strength,
        maxMoves: config.maxMoves,
        movesRemaining: config.maxMoves,
        fuelRemaining: config.fuel || 0,
        maxFuel: config.fuel || 0,
        cargo: [],
        status: 'idle',
        destination: null,
        transportedBy: null,
        hasMovedThisTurn: false,
        hasAttackedThisTurn: false,
        crippled: false
    };
    if (gameMap[y]?.[x]) gameMap[y][x].units.push(id);
    return units[id];
}

function createCity(x, y, owner, name) {
    const id = `city_${cityCounter++}`;
    cities[id] = {id, x, y, owner, name, isPort: false, productionQueue: null, productionProgress: 0};
    if (gameMap[y]?.[x]) gameMap[y][x].cityId = id;
    return cities[id];
}

function getOrCreateCityAt(x, y, owner, name) {
    const existingCityId = gameMap[y]?.[x]?.cityId;
    if (existingCityId && cities[existingCityId]) {
        const city = cities[existingCityId];
        city.owner = owner;
        city.name = name;
        city.productionQueue = null;
        city.productionProgress = 0;
        return city;
    }
    return createCity(x, y, owner, name);
}

function destroyUnit(unitId) {
    const unit = units[unitId];
    if (!unit) return;
    if (gameMap[unit.y]?.[unit.x]) {
        gameMap[unit.y][unit.x].units.splice(gameMap[unit.y][unit.x].units.indexOf(unitId), 1);
    }
    Object.values(units).forEach(u => {
        if (u.cargo?.includes(unitId)) {
            u.cargo.splice(u.cargo.indexOf(unitId), 1);
        }
    });
    delete units[unitId];
    if (selectedUnitId === unitId) selectedUnitId = null;
}

function handleCityProduction(ownerId) {
    Object.values(cities).filter(c => c.owner === ownerId).forEach(city => {
        if (city.productionQueue) {
            city.productionProgress++;
            const unitConfig = UNIT_TYPES_CONFIG[city.productionQueue.type];
            if (city.productionProgress >= unitConfig.cost) {
                createUnit(city.productionQueue.type, ownerId, city.x, city.y);
                city.productionProgress = 0;
                city.productionQueue = null; // Simple one-off production
            }
        }
    });
}

export function setCityProduction(cityId, unitType) {
    const city = cities[cityId];
    if (!city) return false;
    if (city.productionQueue && city.productionProgress > 0) {
        return false; // Cannot change if already in progress, return false for UI to handle confirmation
    }
    _applyProductionChange(cityId, unitType);
    return true;
}

export function _applyProductionChange(cityId, unitType) {
    const city = cities[cityId];
    if (!city) return;
    const unitConfig = UNIT_TYPES_CONFIG[unitType];
    if (unitConfig.productionGroup === 'naval' && !city.isPort) return;
    city.productionQueue = {type: unitType};
    city.productionProgress = 0;
}

export function sleepUnit(unitId) {
    if (units[unitId]) {
        units[unitId].status = 'sleeping';
        units[unitId].movesRemaining = 0;
    }
}

export function wakeUnit(unitId) {
    if (units[unitId]) {
        units[unitId].status = 'idle';
        units[unitId].movesRemaining = UNIT_TYPES_CONFIG[units[unitId].type].maxMoves;
    }
}

export function cancelUnitDestination(unitId) {
    if (units[unitId]) {
        units[unitId].destination = null;
        units[unitId].status = 'idle';
    }
}

export function haltProduction(cityId) {
    if (cities[cityId]) {
        cities[cityId].productionQueue = null;
        cities[cityId].productionProgress = 0;
    }
}

export function loadTransport(transportId) {
    const transport = units[transportId];
    const transportConfig = UNIT_TYPES_CONFIG[transport.type];
    if (!transport || !transportConfig.cargoCapacity) return;

    const adjacentTiles = getAdjacentTiles(transport.x, transport.y);
    for (const tilePos of adjacentTiles) {
        const tile = gameMap[tilePos.y]?.[tilePos.x];
        if (tile) {
            const cargoUnit = tile.units.map(uid => units[uid]).find(u => u && u.owner === transport.owner && transportConfig.canCarry.includes(u.type) && u.status !== 'transported');
            if (cargoUnit && transport.cargo.length < transportConfig.cargoCapacity) {
                gameMap[cargoUnit.y][cargoUnit.x].units.splice(gameMap[cargoUnit.y][cargoUnit.x].units.indexOf(cargoUnit.id), 1);
                cargoUnit.status = 'transported';
                cargoUnit.transportedBy = transport.id;
                cargoUnit.x = transport.x;
                cargoUnit.y = transport.y;
                transport.cargo.push(cargoUnit.id);
                transport.movesRemaining--;
                return; // Load one unit and finish
            }
        }
    }
}

export function unloadTransport(transportId) {
    const transport = units[transportId];
    if (!transport || transport.cargo.length === 0) return;

    const cargoUnitId = transport.cargo[0]; // Unload first unit in cargo
    const cargoUnit = units[cargoUnitId];
    const cargoUnitConfig = UNIT_TYPES_CONFIG[cargoUnit.type];
    const adjacentTiles = getAdjacentTiles(transport.x, transport.y);

    for (const tilePos of adjacentTiles) {
        const tile = gameMap[tilePos.y]?.[tilePos.x];
        const canDropHere = tile && ((cargoUnitConfig.isLand && tile.terrain === TERRAIN_TYPES.LAND) || (cargoUnitConfig.isSea && tile.terrain === TERRAIN_TYPES.WATER) || cargoUnitConfig.isAir);
        if (canDropHere) {
            transport.cargo.shift(); // Remove from cargo
            cargoUnit.status = 'idle';
            cargoUnit.transportedBy = null;
            cargoUnit.x = tilePos.x;
            cargoUnit.y = tilePos.y;
            cargoUnit.movesRemaining = 0;
            gameMap[tilePos.y][tilePos.x].units.push(cargoUnitId);
            transport.movesRemaining--;
            return; // Unload one unit and finish
        }
    }
}


// --- UTILITIES ---

export function getPath(startX, startY, endX, endY) {
    const path = [];
    let currentX = startX;
    let currentY = startY;
    let maxPathLength = (Math.abs(startX - endX) + Math.abs(startY - endY)) * 2;
    let count = 0;
    while ((currentX !== endX || currentY !== endY) && count < maxPathLength) {
        const dx = Math.sign(endX - currentX);
        const dy = Math.sign(endY - currentY);
        currentX += dx;
        currentY += dy;
        path.push({x: currentX, y: currentY});
        count++;
    }
    return path;
}

export function getDistance(x1, y1, x2, y2) {
    return Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2));
}

function checkIsPort(cityX, cityY) {
    const q = [];
    const neighbors = getAdjacentTiles(cityX, cityY);
    for (const n of neighbors) {
        if (gameMap[n.y]?.[n.x]?.terrain === TERRAIN_TYPES.WATER) q.push(n);
    }
    const visited = new Set(q.map(t => `${t.x},${t.y}`));
    let count = 0;
    while (q.length > 0) {
        const curr = q.shift();
        count++;
        if (count >= MIN_WATER_BODY_FOR_PORT) return true;
        const waterNeighbors = getAdjacentTiles(curr.x, curr.y);
        for (const wn of waterNeighbors) {
            if (gameMap[wn.y]?.[wn.x]?.terrain === TERRAIN_TYPES.WATER && !visited.has(`${wn.x},${wn.y}`)) {
                visited.add(`${wn.x},${wn.y}`);
                q.push(wn);
            }
        }
    }
    return false;
}

function updateFogOfWar(playerId, x, y, radius = 2) {
    if (playerId !== PLAYER_ID) return;
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            const checkX = x + dx;
            const checkY = y + dy;
            if (checkX >= 0 && checkX < WORLD_WIDTH_TILES && checkY >= 0 && checkY < WORLD_HEIGHT_TILES && gameMap[checkY]?.[checkX]) {
                if (!gameMap[checkY][checkX].exploredByPlayer) {
                    gameMap[checkY][checkX].exploredByPlayer = true;
                }
            }
        }
    }
}

function getAdjacentTiles(x, y, radius = 1) {
    const tiles = [];
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && nx < WORLD_WIDTH_TILES && ny >= 0 && ny < WORLD_HEIGHT_TILES) {
                tiles.push({x: nx, y: ny});
            }
        }
    }
    return tiles;
}

function getTilesInRadius(x, y, radius) {
    const tiles = [{x, y}];
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            const checkX = x + dx;
            const checkY = y + dy;
            if (checkX >= 0 && checkX < WORLD_WIDTH_TILES && checkY >= 0 && checkY < WORLD_HEIGHT_TILES) {
                if (!tiles.some(t => t.x === checkX && t.y === checkY)) tiles.push({x: checkX, y: checkY});
            }
        }
    }
    return tiles;
}

export function isFriendlyDestroyerAdjacent(x, y) {
    return getAdjacentTiles(x, y).some(pos => gameMap[pos.y][pos.x].units.some(uid => units[uid]?.owner === PLAYER_ID && units[uid]?.type === 'DESTROYER'));
}

export function checkWinCondition() {
    const playerCitiesCount = Object.values(cities).filter(c => c.owner === PLAYER_ID).length;
    const aiCitiesCount = Object.values(cities).filter(c => c.owner === AI_ID).length;
    if (gameRunning) {
        if (playerCitiesCount > 0 && aiCitiesCount === 0) {
            return "VICTORY! You have conquered the AI!";
        } else if (aiCitiesCount > 0 && playerCitiesCount === 0) {
            return "DEFEAT! You have lost all your cities!";
        }
    }
    return null;
}

function checkForInterrupts(unit) {
    if (!unit) return false;
    const adjacentTiles = getAdjacentTiles(unit.x, unit.y, 1);
    let interrupt = false;
    for (const tilePos of adjacentTiles) {
        const tile = gameMap[tilePos.y]?.[tilePos.x];
        if (!tile) continue;
        const hasEnemyUnit = tile.units.some(uid => {
            const otherUnit = units[uid];
            return otherUnit && otherUnit.owner !== unit.owner && (otherUnit.type !== 'SUBMARINE' || unit.type === 'DESTROYER');
        });
        if (hasEnemyUnit) {
            interrupt = true;
            break;
        }
    }

    if (interrupt && unit.destination) {
        unit.destination = null;
        unit.status = 'idle';
        return true;
    }
    return false;
}

function adaptGeneratedMap(generatedGrid, startingPositions) {
    const generatorTileTypes = {WATER: 0, LAND: 1, CITY: 2, PORT: 3};
    for (let y = 0; y < generatedGrid.length; y++) {
        gameMap[y] = [];
        for (let x = 0; x < generatedGrid[y].length; x++) {
            const genTile = generatedGrid[y][x];
            let terrainType = (genTile.type === generatorTileTypes.WATER) ? TERRAIN_TYPES.WATER : TERRAIN_TYPES.LAND;
            gameMap[y][x] = {terrain: terrainType, exploredByPlayer: false, cityId: null, units: []};
            if (genTile.type === generatorTileTypes.CITY || genTile.type === generatorTileTypes.PORT) {
                createCity(x, y, 'neutral', `City #${cityCounter}`);
            }
        }
    }
    if (startingPositions[0]) {
        const city = getOrCreateCityAt(startingPositions[0].x, startingPositions[0].y, PLAYER_ID, "Player Capital");
        createUnit('ARMY', PLAYER_ID, city.x, city.y);
    }
    if (startingPositions[1]) {
        const city = getOrCreateCityAt(startingPositions[1].x, startingPositions[1].y, AI_ID, "AI Capital");
        createUnit('ARMY', AI_ID, city.x, city.y);
    }
}

// --- PERSISTENCE ---

export function getSaveState() {
    return {
        WORLD_WIDTH_TILES,
        WORLD_HEIGHT_TILES,
        gameMap,
        cities,
        units,
        currentPlayer,
        currentDay,
        unitCounter,
        cityCounter,
        difficulty
    };
}

export function loadFromState(state) {
    WORLD_WIDTH_TILES = state.WORLD_WIDTH_TILES;
    WORLD_HEIGHT_TILES = state.WORLD_HEIGHT_TILES;
    gameMap = state.gameMap;
    cities = state.cities;
    units = state.units;
    currentPlayer = state.currentPlayer;
    currentDay = state.currentDay;
    unitCounter = state.unitCounter;
    cityCounter = state.cityCounter;
    difficulty = state.difficulty;
    gameRunning = true;
    selectedUnitId = null;
    selectedCityId = null;

    Object.values(cities).forEach(city => city.isPort = checkIsPort(city.x, city.y));
    gameMap.forEach(row => row.forEach(tile => tile.exploredByPlayer = false)); // Reset fog
    Object.values(units).filter(u => u.owner === PLAYER_ID).forEach(unit => updateFogOfWar(PLAYER_ID, unit.x, unit.y, 2));
    Object.values(cities).filter(c => c.owner === PLAYER_ID).forEach(city => updateFogOfWar(PLAYER_ID, city.x, city.y, 3));
}
