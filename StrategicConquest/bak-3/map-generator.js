/**
 * @file map-generator.js
 * @description Handles the procedural generation of game worlds.
 * Based on the advanced terrain generator, this module creates islands,
 * continents, and places cities and starting locations.
 */

// --- Internal Constants ---
const TILE_TYPE = { WATER: 0, LAND: 1, CITY: 2, PORT: 3 };
const EDGE_BUFFER = 3; // Don't place island seeds right at the edge.
const CITY_MIN_DISTANCE = 5; // Minimum distance between any two cities.
const EROSION_BUFFER_RATIO = 0.10; // Generate 10% more land than needed, then erode it for a natural look.
const PLAYER_ISLAND_MIN_SIZE = 50; // Minimum size for an island to be considered for a player start.

// --- Helper Functions (not exported) ---

/**
 * Gets valid cardinal neighbors of a tile.
 */
function getNeighbors(x, y, mapSize) {
    const n = [];
    if (x > 0) n.push({ x: x - 1, y });
    if (x < mapSize - 1) n.push({ x: x + 1, y });
    if (y > 0) n.push({ x, y: y - 1 });
    if (y < mapSize - 1) n.push({ x, y: y + 1 });
    return n;
}

/**
 * Calculates Euclidean distance between two points.
 */
function distance(p1, p2) {
    return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
}

/**
 * Selects a random item from a list based on a parallel list of weights.
 */
function weightedRandom(items, weights) {
    if (items.length === 0) return null;
    const total = weights.reduce((s, w) => s + w, 0);
    if (total <= 0) return items[Math.floor(Math.random() * items.length)];
    let r = Math.random() * total;
    for (let i = 0; i < items.length; i++) {
        r -= weights[i];
        if (r <= 0) return items[i];
    }
    return items[items.length - 1]; // Fallback
}


/**
 * Grows landmasses from a number of random seeds.
 */
function generateIslands(grid, mapSize, numIslands, landRatio, seedAdherence) {
    const requiredLandTiles = Math.floor(mapSize * mapSize * (landRatio + EROSION_BUFFER_RATIO));
    const seeds = [];
    for (let i = 0; i < numIslands; i++) {
        seeds.push({
            x: EDGE_BUFFER + Math.floor(Math.random() * (mapSize - 2 * EDGE_BUFFER)),
            y: EDGE_BUFFER + Math.floor(Math.random() * (mapSize - 2 * EDGE_BUFFER))
        });
    }

    const islandData = seeds.map((seed, id) => ({ id, seed, activePoints: [{ ...seed }] }));
    let totalLandTiles = 0;

    islandData.forEach(island => {
        grid[island.seed.y][island.seed.x] = { type: TILE_TYPE.LAND, islandId: island.id };
        totalLandTiles++;
    });

    let growthCycles = 0;
    while (totalLandTiles < requiredLandTiles && growthCycles < (mapSize * mapSize * 2)) {
        for (const island of islandData) {
            if (island.activePoints.length === 0) continue;

            const growthPointIndex = Math.floor(Math.random() * island.activePoints.length);
            const currentPoint = island.activePoints[growthPointIndex];

            const potentialNeighbors = getNeighbors(currentPoint.x, currentPoint.y, mapSize)
                .filter(n => grid[n.y][n.x].type === TILE_TYPE.WATER);

            if (potentialNeighbors.length > 0) {
                let chosen;
                if (Math.random() < seedAdherence) {
                    const weights = potentialNeighbors.map(n => 1 / (distance(n, island.seed) + 0.1));
                    chosen = weightedRandom(potentialNeighbors, weights);
                } else {
                    chosen = potentialNeighbors[Math.floor(Math.random() * potentialNeighbors.length)];
                }

                if (chosen) {
                    grid[chosen.y][chosen.x] = { type: TILE_TYPE.LAND, islandId: island.id };
                    totalLandTiles++;
                    island.activePoints.push(chosen);
                }
            } else {
                island.activePoints.splice(growthPointIndex, 1);
            }
        }
        growthCycles++;
    }
}

/**
 * Erodes coastal tiles to create more natural coastlines.
 */
function erodeCoastlines(grid, mapSize, targetLandRatio) {
    let currentLandTiles = grid.flat().filter(t => t.type === TILE_TYPE.LAND).length;
    const targetLandTiles = Math.floor(mapSize * mapSize * targetLandRatio);
    let tilesToErode = currentLandTiles - targetLandTiles;

    while (tilesToErode > 0) {
        const coastalTiles = [];
        for (let y = 0; y < mapSize; y++) {
            for (let x = 0; x < mapSize; x++) {
                if (grid[y][x].type === TILE_TYPE.LAND) {
                    const waterNeighbors = getNeighbors(x, y, mapSize).filter(n => grid[n.y][n.x].type === TILE_TYPE.WATER).length;
                    if (waterNeighbors > 0) {
                        coastalTiles.push({ x, y, weight: Math.pow(waterNeighbors, 2) });
                    }
                }
            }
        }
        if (coastalTiles.length === 0) break;
        const tileToErode = weightedRandom(coastalTiles, coastalTiles.map(t => t.weight));
        if (tileToErode) {
            grid[tileToErode.y][tileToErode.x].type = TILE_TYPE.WATER;
            tilesToErode--;
        } else {
            break;
        }
    }
}

/**
 * Finds and fills in any fully-enclosed bodies of water (lakes).
 */
function fillLakes(grid, mapSize) {
    const visited = Array(mapSize).fill(null).map(() => Array(mapSize).fill(false));
    const queue = [];
    for (let i = 0; i < mapSize; i++) {
        if (grid[i][0].type === TILE_TYPE.WATER) { queue.push({ x: 0, y: i }); visited[i][0] = true; }
        if (grid[i][mapSize - 1].type === TILE_TYPE.WATER) { queue.push({ x: mapSize - 1, y: i }); visited[i][mapSize - 1] = true; }
        if (grid[0][i].type === TILE_TYPE.WATER) { queue.push({ x: i, y: 0 }); visited[0][i] = true; }
        if (grid[mapSize - 1][i].type === TILE_TYPE.WATER) { queue.push({ x: i, y: mapSize - 1 }); visited[mapSize - 1][i] = true; }
    }
    let head = 0;
    while (head < queue.length) {
        const { x, y } = queue[head++];
        getNeighbors(x, y, mapSize).forEach(n => {
            if (!visited[n.y][n.x] && grid[n.y][n.x].type === TILE_TYPE.WATER) {
                visited[n.y][n.x] = true; queue.push(n);
            }
        });
    }
    for (let y = 0; y < mapSize; y++) {
        for (let x = 0; x < mapSize; x++) {
            if (grid[y][x].type === TILE_TYPE.WATER && !visited[y][x]) grid[y][x].type = TILE_TYPE.LAND;
        }
    }
}

/**
 * After erosion and filling, re-identifies all separate landmasses.
 */
function identifyIslands(grid, mapSize) {
    const islands = [];
    const visited = Array(mapSize).fill(null).map(() => Array(mapSize).fill(false));
    for (let y = 0; y < mapSize; y++) {
        for (let x = 0; x < mapSize; x++) {
            if (grid[y][x].type === TILE_TYPE.LAND && !visited[y][x]) {
                const newIsland = { tiles: [], coastalTiles: [], interiorTiles: [] };
                const queue = [{ x, y }];
                visited[y][x] = true;
                let head = 0;
                while (head < queue.length) {
                    const current = queue[head++];
                    newIsland.tiles.push(current);
                    const neighbors = getNeighbors(current.x, current.y, mapSize);
                    let isCoastal = neighbors.some(n => grid[n.y][n.x].type === TILE_TYPE.WATER);
                    if (isCoastal) newIsland.coastalTiles.push(current); else newIsland.interiorTiles.push(current);
                    neighbors.forEach(n => {
                        if (grid[n.y][n.x].type === TILE_TYPE.LAND && !visited[n.y][n.x]) {
                            visited[n.y][n.x] = true; queue.push(n);
                        }
                    });
                }
                islands.push(newIsland);
            }
        }
    }
    return islands;
}

/**
 * Places player starting positions, neutral cities, and ports on the map.
 */
function placeCitiesAndPorts(grid, mapSize, islands, cityDensity, playerCount) {
    let allCities = [];
    let startingPositions = [];

    // Sort islands by size, largest first, to find player start locations.
    islands.sort((a, b) => b.tiles.length - a.tiles.length);

    // 1. Place Player and AI starting cities on the largest available islands.
    for (let i = 0; i < playerCount; i++) {
        if (islands.length > i && islands[i].tiles.length >= PLAYER_ISLAND_MIN_SIZE) {
            const island = islands[i];
            // Prefer an interior tile for the capital, for defense.
            const startTile = island.interiorTiles[Math.floor(Math.random() * island.interiorTiles.length)] || island.coastalTiles[Math.floor(Math.random() * island.coastalTiles.length)];
            if(startTile) {
                startingPositions.push(startTile);
                allCities.push(startTile);
                // Mark the tile as a port for game logic, even if it's not on the coast.
                // The game logic will determine its actual port status later.
                grid[startTile.y][startTile.x].type = TILE_TYPE.PORT;
            }
        }
    }
    // If we couldn't find enough large islands, place remaining players randomly.
    while (startingPositions.length < playerCount && islands.length > 0) {
        const island = islands.shift(); // take the next biggest
        const startTile = island.tiles[Math.floor(Math.random() * island.tiles.length)];
        if(startTile && !allCities.some(c => distance(c, startTile) < CITY_MIN_DISTANCE)) {
            startingPositions.push(startTile);
            allCities.push(startTile);
            grid[startTile.y][startTile.x].type = TILE_TYPE.PORT;
        }
    }


    // 2. Place Neutral cities and ports on all islands.
    for (const island of islands) {
        if (island.tiles.length === 0) continue;

        // Place one port per island if possible.
        const shuffledCoastal = [...island.coastalTiles].sort(() => 0.5 - Math.random());
        let portPlaced = false;
        while(shuffledCoastal.length > 0 && !portPlaced) {
            const tile = shuffledCoastal.pop();
            if(!allCities.some(c => distance(c, tile) < CITY_MIN_DISTANCE)) {
                grid[tile.y][tile.x].type = TILE_TYPE.PORT;
                allCities.push(tile);
                portPlaced = true;
            }
        }

        // Place neutral cities based on density.
        const numCities = Math.floor(island.tiles.length / cityDensity);
        let availableCityTiles = [...island.interiorTiles, ...island.coastalTiles].sort(() => 0.5 - Math.random());
        for (let i = 0; i < numCities; i++) {
            let cityPlaced = false;
            while(availableCityTiles.length > 0 && !cityPlaced) {
                const tile = availableCityTiles.pop();
                if(!allCities.some(c => distance(c, tile) < CITY_MIN_DISTANCE)) {
                    grid[tile.y][tile.x].type = TILE_TYPE.CITY;
                    allCities.push(tile);
                    cityPlaced = true;
                }
            }
        }
    }
    return startingPositions;
}


// --- Public API ---

/**
 * Generates the entire game map using an advanced procedural algorithm.
 * @param {object} options - Configuration for map generation.
 * @returns {object} An object containing the generated grid and starting locations.
 */
export function generateProceduralMap(options) {
    const { mapSize, numIslands, landRatio, seedAdherence, cityDensity, playerCount } = options;
    console.log("Generating map with options:", options);

    const grid = Array(mapSize).fill(null).map(() => Array(mapSize).fill(null).map(() => ({ type: TILE_TYPE.WATER })));

    generateIslands(grid, mapSize, numIslands, landRatio, seedAdherence);
    erodeCoastlines(grid, mapSize, landRatio);
    fillLakes(grid, mapSize);
    const finalIslands = identifyIslands(grid, mapSize);
    const startingPositions = placeCitiesAndPorts(grid, mapSize, finalIslands, cityDensity, playerCount);

    // Ensure we have enough starting positions, add random ones if needed as a fallback.
    while(startingPositions.length < playerCount) {
        const x = Math.floor(Math.random() * mapSize);
        const y = Math.floor(Math.random() * mapSize);
        if(grid[y][x].type === TILE_TYPE.LAND) {
            startingPositions.push({x, y});
            grid[y][x].type = TILE_TYPE.PORT;
        }
    }

    console.log(`Map generated. Found ${startingPositions.length} starting positions.`);

    return {
        grid: grid,
        startingPositions: startingPositions
    };
}
