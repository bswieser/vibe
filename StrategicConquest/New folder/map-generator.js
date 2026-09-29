const WORLD_WIDTH_TILES = 100;
const WORLD_HEIGHT_TILES = 60;
const TERRAIN_TYPES = { WATER: 0, LAND: 1 };
const PLAYER_ID = 'player';
const AI_ID = 'ai';
const NEUTRAL_ID = 'neutral';

let gameMap = [];
let citiesData = [];
let unitsData = [];
let cityCounter = 0;

function getDistance(x1, y1, x2, y2) {
    return Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2));
}

function isNearLand(x, y, radius, useInitialIslands) {
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && nx < WORLD_WIDTH_TILES && ny >= 0 && ny < WORLD_HEIGHT_TILES) {
                if (useInitialIslands) {
                    if ((nx > 5 && nx < 25 && ny > 5 && ny < 20) || (nx > 40 && nx < 65 && ny > 25 && y < 45) || (nx > 70 && nx < 90 && ny > 10 && y < 25)) {
                        return true;
                    }
                } else if (gameMap[ny] && gameMap[ny][nx] && gameMap[ny][nx].terrain === TERRAIN_TYPES.LAND) {
                    return true;
                }
            }
        }
    }
    return false;
}

function placeStartingCities() {
    let playerCityPos, aiCityPos;

    function findValidLandSpot(preferredIslandIdx) {
        let attempts = 0;
        const islandChecks = [
            (x, y) => (x > 5 && x < 25 && y > 5 && y < 20),
            (x, y) => (x > 40 && x < 65 && y > 25 && y < 45),
            (x, y) => (x > 70 && x < 90 && y > 10 && y < 25)
        ];
        while (attempts < 500) {
            const x = Math.floor(Math.random() * WORLD_WIDTH_TILES);
            const y = Math.floor(Math.random() * WORLD_HEIGHT_TILES);
            if (gameMap[y][x].terrain === TERRAIN_TYPES.LAND && !gameMap[y][x].cityId) {
                if (preferredIslandIdx !== undefined && preferredIslandIdx < islandChecks.length) {
                    if (islandChecks[preferredIslandIdx](x, y)) return { x, y };
                } else {
                    return { x, y };
                }
            }
            attempts++;
        }
        return null;
    }

    playerCityPos = findValidLandSpot(0);
    if (playerCityPos) {
        const cityData = { x: playerCityPos.x, y: playerCityPos.y, owner: PLAYER_ID, name: "Player Capital" };
        citiesData.push(cityData);
        gameMap[playerCityPos.y][playerCityPos.x].cityId = `city_${cityCounter++}`;
        unitsData.push({ type: 'ARMY', owner: PLAYER_ID, x: playerCityPos.x, y: playerCityPos.y });
    }

    aiCityPos = findValidLandSpot(1);
    let placementAttempts = 0;
    while (aiCityPos && playerCityPos && getDistance(playerCityPos.x, playerCityPos.y, aiCityPos.x, aiCityPos.y) < 20 && placementAttempts < 100) {
        aiCityPos = findValidLandSpot(placementAttempts % 2 === 0 ? 2 : undefined);
        placementAttempts++;
    }
    if (!aiCityPos) aiCityPos = findValidLandSpot(2);
    if (!aiCityPos) aiCityPos = findValidLandSpot();

    if (aiCityPos) {
        const cityData = { x: aiCityPos.x, y: aiCityPos.y, owner: AI_ID, name: "AI Capital" };
        citiesData.push(cityData);
        gameMap[aiCityPos.y][aiCityPos.x].cityId = `city_${cityCounter++}`;
        unitsData.push({ type: 'ARMY', owner: AI_ID, x: aiCityPos.x, y: aiCityPos.y });
    } else {
        console.error("Could not place AI starting city.");
    }
}

function placeNeutralCities(count) {
    for (let i = 0; i < count; i++) {
        let attempts = 0;
        while (attempts < 100) {
            const x = Math.floor(Math.random() * WORLD_WIDTH_TILES);
            const y = Math.floor(Math.random() * WORLD_HEIGHT_TILES);
            if (gameMap[y][x].terrain === TERRAIN_TYPES.LAND && !gameMap[y][x].cityId) {
                let tooClose = citiesData.some(c => getDistance(x, y, c.x, c.y) < 8);
                if (!tooClose) {
                    const cityData = { x, y, owner: NEUTRAL_ID, name: `Neutral City ${i + 1}` };
                    citiesData.push(cityData);
                    gameMap[y][x].cityId = `city_${cityCounter++}`;
                    break;
                }
            }
            attempts++;
        }
    }
}

export function generateNewMap(difficulty) {
    gameMap = [];
    citiesData = [];
    unitsData = [];
    cityCounter = 0;

    for (let y = 0; y < WORLD_HEIGHT_TILES; y++) {
        gameMap[y] = [];
        for (let x = 0; x < WORLD_WIDTH_TILES; x++) {
            let terrain = TERRAIN_TYPES.WATER;
            // Define major landmasses
            if ((x > 5 && x < 25 && y > 5 && y < 20) || (x > 40 && x < 65 && y > 25 && y < 45) || (x > 70 && x < 90 && y > 10 && y < 25)) {
                terrain = TERRAIN_TYPES.LAND;
            }
            // Add some noise/coastline variation
            if (Math.random() < 0.15 && terrain === TERRAIN_TYPES.WATER && isNearLand(x, y, 1, true)) {
                terrain = TERRAIN_TYPES.LAND;
            }
            if (Math.random() < 0.05 && terrain === TERRAIN_TYPES.LAND) {
                terrain = TERRAIN_TYPES.WATER;
            }
            gameMap[y][x] = {
                terrain,
                exploredByPlayer: false,
                cityId: null,
                units: []
            };
        }
    }

    placeStartingCities();
    placeNeutralCities(5 + difficulty * 2);

    return { gameMapData: gameMap, citiesData, unitsData };
}
