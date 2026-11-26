/**
 * @file map-generator.js
 * @description Procedural generation of game worlds (islands, coastlines, lakes,
 * cities, ports, and player starting positions). Pure logic with optional seeded RNG.
 *
 * Placement invariants guaranteed:
 * 1. Player and AI capitals NEVER share the same tile or city.
 * 2. Every city is placed on LAND with at least 1 cardinal adjacent empty LAND tile
 *    (no 1-tile city-islands in the ocean).
 * 3. Capitals prefer interior land tiles (so both sides start fairly and explore to find a coast),
 *    and every starting island is guaranteed to contain a coastal Port City bordering the
 *    same main ocean (either a discoverable neutral port on that island, or the capital itself
 *    if the island is too narrow for an interior start), ensuring every game is winnable.
 */

export const TILE_TYPE = { WATER: 0, LAND: 1, CITY: 2, PORT: 3 };

const EDGE_BUFFER = 3;
const CITY_MIN_DISTANCE = 5;
const EROSION_BUFFER_RATIO = 0.10;
const PLAYER_ISLAND_MIN_SIZE = 50;
const MIN_MAIN_OCEAN_SIZE = 5;

export function createSeededRng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function getNeighbors(x, y, mapSize) {
    const n = [];
    if (x > 0) n.push({ x: x - 1, y });
    if (x < mapSize - 1) n.push({ x: x + 1, y });
    if (y > 0) n.push({ x, y: y - 1 });
    if (y < mapSize - 1) n.push({ x, y: y + 1 });
    return n;
}

function getNeighbors8(x, y, mapSize) {
    const n = [];
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && nx < mapSize && ny >= 0 && ny < mapSize) {
                n.push({ x: nx, y: ny });
            }
        }
    }
    return n;
}

function distance(p1, p2) {
    return Math.hypot(p1.x - p2.x, p1.y - p2.y);
}

function weightedRandom(items, weights, rng) {
    if (items.length === 0) return null;
    let total = 0;
    for (let i = 0; i < weights.length; i++) total += weights[i];
    if (total <= 0) return items[Math.floor(rng() * items.length)];
    let r = rng() * total;
    for (let i = 0; i < items.length; i++) {
        r -= weights[i];
        if (r <= 0) return items[i];
    }
    return items[items.length - 1];
}

function shuffleInPlace(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
    }
    return arr;
}

/**
 * Checks whether (x, y) is LAND and has at least one cardinal adjacent empty LAND tile.
 */
function hasAdjacentEmptyLand(grid, x, y, mapSize) {
    if (grid[y][x].type !== TILE_TYPE.LAND) return false;
    return getNeighbors(x, y, mapSize).some(n => grid[n.y][n.x].type === TILE_TYPE.LAND);
}

/**
 * Finds the largest 8-connected water body (the main ocean).
 */
function computeMainOceanSet(grid, mapSize) {
    const visited = Array.from({ length: mapSize }, () => Array(mapSize).fill(false));
    let largestOcean = new Set();

    for (let y = 0; y < mapSize; y++) {
        for (let x = 0; x < mapSize; x++) {
            if (grid[y][x].type === TILE_TYPE.WATER && !visited[y][x]) {
                const body = new Set();
                const queue = [{ x, y }];
                visited[y][x] = true;
                let head = 0;
                while (head < queue.length) {
                    const curr = queue[head++];
                    body.add(`${curr.x},${curr.y}`);
                    for (const n of getNeighbors8(curr.x, curr.y, mapSize)) {
                        if (!visited[n.y][n.x] && grid[n.y][n.x].type === TILE_TYPE.WATER) {
                            visited[n.y][n.x] = true;
                            queue.push(n);
                        }
                    }
                }
                if (body.size > largestOcean.size) {
                    largestOcean = body;
                }
            }
        }
    }
    return largestOcean;
}

function bordersMainOcean(x, y, mapSize, mainOcean) {
    if (mainOcean.size < MIN_MAIN_OCEAN_SIZE) return false;
    return getNeighbors8(x, y, mapSize).some(n => mainOcean.has(`${n.x},${n.y}`));
}

/**
 * Checks if a tile is strictly inland (no 8-way water neighbors, so it is NOT a port city).
 */
function isStrictlyInland(grid, x, y, mapSize) {
    return !getNeighbors8(x, y, mapSize).some(n => grid[n.y][n.x].type === TILE_TYPE.WATER);
}

function generateIslands(grid, mapSize, numIslands, landRatio, seedAdherence, rng) {
    const buffer = Math.min(EDGE_BUFFER, Math.floor((mapSize - 1) / 3));
    const span = Math.max(1, mapSize - 2 * buffer);
    const requiredLandTiles = Math.min(
        Math.floor(mapSize * mapSize * 0.85),
        Math.floor(mapSize * mapSize * (landRatio + EROSION_BUFFER_RATIO))
    );

    const seeds = [];
    for (let i = 0; i < numIslands; i++) {
        seeds.push({
            x: buffer + Math.floor(rng() * span),
            y: buffer + Math.floor(rng() * span)
        });
    }

    const islandData = seeds.map((seed, id) => ({ id, seed, activePoints: [{ ...seed }] }));
    let totalLandTiles = 0;

    for (const island of islandData) {
        if (grid[island.seed.y][island.seed.x].type === TILE_TYPE.WATER) {
            grid[island.seed.y][island.seed.x] = { type: TILE_TYPE.LAND, islandId: island.id };
            totalLandTiles++;
        }
    }

    let growthCycles = 0;
    const maxCycles = mapSize * mapSize * 2;
    while (totalLandTiles < requiredLandTiles && growthCycles < maxCycles) {
        let anyActive = false;
        for (const island of islandData) {
            if (island.activePoints.length === 0) continue;
            anyActive = true;

            const growthPointIndex = Math.floor(rng() * island.activePoints.length);
            const currentPoint = island.activePoints[growthPointIndex];

            const potentialNeighbors = getNeighbors(currentPoint.x, currentPoint.y, mapSize)
                .filter(n => grid[n.y][n.x].type === TILE_TYPE.WATER);

            if (potentialNeighbors.length > 0) {
                let chosen;
                if (rng() < seedAdherence) {
                    const weights = potentialNeighbors.map(n => 1 / (distance(n, island.seed) + 0.1));
                    chosen = weightedRandom(potentialNeighbors, weights, rng);
                } else {
                    chosen = potentialNeighbors[Math.floor(rng() * potentialNeighbors.length)];
                }

                if (chosen) {
                    grid[chosen.y][chosen.x] = { type: TILE_TYPE.LAND, islandId: island.id };
                    totalLandTiles++;
                    island.activePoints.push(chosen);
                    if (totalLandTiles >= requiredLandTiles) break;
                }
            } else {
                island.activePoints.splice(growthPointIndex, 1);
            }
        }
        if (!anyActive) break;
        growthCycles++;
    }
}

function erodeCoastlines(grid, mapSize, targetLandRatio, rng) {
    let currentLandTiles = 0;
    const coastalMap = new Map();

    const updateCoastal = (x, y) => {
        const key = `${x},${y}`;
        if (grid[y][x].type !== TILE_TYPE.LAND) {
            coastalMap.delete(key);
            return;
        }
        const waterNeighbors = getNeighbors(x, y, mapSize)
            .filter(n => grid[n.y][n.x].type === TILE_TYPE.WATER).length;
        if (waterNeighbors > 0) {
            coastalMap.set(key, { x, y, weight: waterNeighbors * waterNeighbors });
        } else {
            coastalMap.delete(key);
        }
    };

    for (let y = 0; y < mapSize; y++) {
        for (let x = 0; x < mapSize; x++) {
            if (grid[y][x].type === TILE_TYPE.LAND) {
                currentLandTiles++;
                updateCoastal(x, y);
            }
        }
    }

    const targetLandTiles = Math.floor(mapSize * mapSize * targetLandRatio);
    let tilesToErode = currentLandTiles - targetLandTiles;

    while (tilesToErode > 0 && coastalMap.size > 0) {
        const coastalTiles = Array.from(coastalMap.values());
        const weights = coastalTiles.map(t => t.weight);
        const tileToErode = weightedRandom(coastalTiles, weights, rng);
        if (!tileToErode) break;

        grid[tileToErode.y][tileToErode.x].type = TILE_TYPE.WATER;
        coastalMap.delete(`${tileToErode.x},${tileToErode.y}`);
        tilesToErode--;

        for (const n of getNeighbors(tileToErode.x, tileToErode.y, mapSize)) {
            updateCoastal(n.x, n.y);
        }
    }
}

function fillLakes(grid, mapSize) {
    const visited = Array.from({ length: mapSize }, () => Array(mapSize).fill(false));
    const queue = [];

    const enqueueIfWater = (x, y) => {
        if (!visited[y][x] && grid[y][x].type === TILE_TYPE.WATER) {
            visited[y][x] = true;
            queue.push({ x, y });
        }
    };

    for (let i = 0; i < mapSize; i++) {
        enqueueIfWater(0, i);
        enqueueIfWater(mapSize - 1, i);
        enqueueIfWater(i, 0);
        enqueueIfWater(i, mapSize - 1);
    }

    let head = 0;
    while (head < queue.length) {
        const { x, y } = queue[head++];
        for (const n of getNeighbors(x, y, mapSize)) {
            if (!visited[n.y][n.x] && grid[n.y][n.x].type === TILE_TYPE.WATER) {
                visited[n.y][n.x] = true;
                queue.push(n);
            }
        }
    }

    for (let y = 0; y < mapSize; y++) {
        for (let x = 0; x < mapSize; x++) {
            if (grid[y][x].type === TILE_TYPE.WATER && !visited[y][x]) {
                grid[y][x].type = TILE_TYPE.LAND;
            }
        }
    }
}

function identifyIslands(grid, mapSize) {
    const islands = [];
    const visited = Array.from({ length: mapSize }, () => Array(mapSize).fill(false));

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
                    const isCoastal = neighbors.some(n => grid[n.y][n.x].type === TILE_TYPE.WATER);
                    if (isCoastal) newIsland.coastalTiles.push(current);
                    else newIsland.interiorTiles.push(current);

                    for (const n of neighbors) {
                        if (grid[n.y][n.x].type === TILE_TYPE.LAND && !visited[n.y][n.x]) {
                            visited[n.y][n.x] = true;
                            queue.push(n);
                        }
                    }
                }
                islands.push(newIsland);
            }
        }
    }
    return islands;
}

function placeCitiesAndPorts(grid, mapSize, islands, cityDensity, playerCount, rng) {
    const allCities = [];
    const startingPositions = [];
    const minDist = Math.max(2, Math.min(CITY_MIN_DISTANCE, Math.floor(mapSize / 6)));
    const mainOcean = computeMainOceanSet(grid, mapSize);

    const canPlaceCityAt = (tile, requireMainOceanPort = false) => {
        if (!tile) return false;
        if (!hasAdjacentEmptyLand(grid, tile.x, tile.y, mapSize)) return false;
        if (allCities.some(c => distance(c, tile) < minDist)) return false;
        if (requireMainOceanPort && !bordersMainOcean(tile.x, tile.y, mapSize, mainOcean)) return false;
        return true;
    };

    const findPortCandidateOnIsland = (island, extraForbidden = null) => {
        const candidates = shuffleInPlace([...island.coastalTiles], rng);
        return candidates.find(t =>
            canPlaceCityAt(t, true) &&
            (!extraForbidden || distance(t, extraForbidden) >= minDist)
        ) || null;
    };

    /**
     * Picks a starting capital on an island:
     * - Prefers an inland (non-port) tile that STILL leaves a valid neutral coastal port
     *   on the same island bordering the main ocean (classic SC II explore-for-port gameplay!).
     * - Falls back to a coastal main-ocean tile if the island is too narrow for both.
     */
    const placeCapitalOnIsland = (island) => {
        const strictInterior = shuffleInPlace(
            island.interiorTiles.filter(t => isStrictlyInland(grid, t.x, t.y, mapSize)),
            rng
        );
        for (const tile of strictInterior) {
            if (!canPlaceCityAt(tile, false)) continue;
            const neutralPortSpot = findPortCandidateOnIsland(island, tile);
            if (neutralPortSpot) {
                grid[tile.y][tile.x].type = TILE_TYPE.CITY;
                startingPositions.push({ x: tile.x, y: tile.y });
                allCities.push(tile);
                // Immediately reserve the guaranteed neutral coastal port on this starting island!
                grid[neutralPortSpot.y][neutralPortSpot.x].type = TILE_TYPE.PORT;
                allCities.push(neutralPortSpot);
                return { capital: tile, hasPort: true };
            }
        }
        // Fallback for narrow islands: place capital directly on a coastal main-ocean port tile
        const coastalStart = findPortCandidateOnIsland(island);
        if (coastalStart) {
            grid[coastalStart.y][coastalStart.x].type = TILE_TYPE.PORT;
            startingPositions.push({ x: coastalStart.x, y: coastalStart.y });
            allCities.push(coastalStart);
            return { capital: coastalStart, hasPort: true };
        }
        return null;
    };

    islands.sort((a, b) => b.tiles.length - a.tiles.length);
    const usedIslandIndices = new Set();
    const islandsWithGuaranteedPort = new Set();

    // 1. Place capitals on distinct large islands bordering the main ocean
    for (let i = 0; i < islands.length && startingPositions.length < playerCount; i++) {
        const island = islands[i];
        if (island.tiles.length < PLAYER_ISLAND_MIN_SIZE) continue;
        const placed = placeCapitalOnIsland(island);
        if (placed) {
            usedIslandIndices.add(i);
            islandsWithGuaranteedPort.add(island);
        }
    }

    // 2. Fallback: distinct smaller islands (>= 2 tiles) bordering the main ocean
    for (let i = 0; i < islands.length && startingPositions.length < playerCount; i++) {
        if (usedIslandIndices.has(i)) continue;
        const island = islands[i];
        if (island.tiles.length < 2) continue;
        const placed = placeCapitalOnIsland(island);
        if (placed) {
            usedIslandIndices.add(i);
            islandsWithGuaranteedPort.add(island);
        }
    }

    // 3. Single-continent fallback: place remaining capitals maximally far apart on the largest island(s)
    if (startingPositions.length < playerCount) {
        const validIslands = islands.filter(isl => isl.tiles.length >= 2);
        while (startingPositions.length < playerCount && validIslands.length > 0) {
            // Prefer interior tile far from existing capitals on an island that has a main-ocean port
            let bestChoice = null;
            let bestMinDist = -1;
            for (const isl of validIslands) {
                const alreadyHasPort = islandsWithGuaranteedPort.has(isl);
                const candidates = [
                    ...isl.interiorTiles.filter(t => isStrictlyInland(grid, t.x, t.y, mapSize)),
                    ...isl.coastalTiles
                ];
                for (const tile of candidates) {
                    const isInland = isStrictlyInland(grid, tile.x, tile.y, mapSize);
                    if (!canPlaceCityAt(tile, !isInland && !alreadyHasPort)) continue;
                    if (isInland && !alreadyHasPort && !findPortCandidateOnIsland(isl, tile)) continue;
                    const d = allCities.length === 0
                        ? Infinity
                        : Math.min(...allCities.map(c => distance(c, tile)));
                    if (d > bestMinDist) {
                        bestMinDist = d;
                        bestChoice = { isl, tile, isInland };
                    }
                }
            }
            if (!bestChoice) break;
            const { isl, tile, isInland } = bestChoice;
            grid[tile.y][tile.x].type = isInland ? TILE_TYPE.CITY : TILE_TYPE.PORT;
            startingPositions.push({ x: tile.x, y: tile.y });
            allCities.push(tile);
            if (!islandsWithGuaranteedPort.has(isl)) {
                if (!isInland) {
                    islandsWithGuaranteedPort.add(isl);
                } else {
                    const p = findPortCandidateOnIsland(isl, tile);
                    if (p) {
                        grid[p.y][p.x].type = TILE_TYPE.PORT;
                        allCities.push(p);
                        islandsWithGuaranteedPort.add(isl);
                    }
                }
            }
        }
    }

    // 4. Place Neutral ports & cities across all islands with >= 2 tiles
    for (const island of islands) {
        if (island.tiles.length < 2) continue;

        if (!islandsWithGuaranteedPort.has(island)) {
            const portTile = findPortCandidateOnIsland(island);
            if (portTile) {
                grid[portTile.y][portTile.x].type = TILE_TYPE.PORT;
                allCities.push(portTile);
                islandsWithGuaranteedPort.add(island);
            }
        }

        const numCities = Math.floor(island.tiles.length / cityDensity);
        const availableCityTiles = shuffleInPlace([...island.interiorTiles, ...island.coastalTiles], rng);
        let placed = 0;
        for (const tile of availableCityTiles) {
            if (placed >= numCities) break;
            if (canPlaceCityAt(tile, false)) {
                grid[tile.y][tile.x].type = TILE_TYPE.CITY;
                allCities.push(tile);
                placed++;
            }
        }
    }

    return startingPositions;
}

export function generateProceduralMap(options = {}) {
    const mapSize = Math.max(15, Math.min(250, Math.floor(Number(options.mapSize) || 100)));
    const numIslands = Math.max(1, Math.min(100, Math.floor(Number(options.numIslands) || 15)));
    const landRatio = Math.max(0.1, Math.min(0.75, Number(options.landRatio) || 0.3));
    const seedAdherence = options.seedAdherence !== undefined ? Number(options.seedAdherence) : 0.5;
    const cityDensity = Math.max(10, Math.floor(Number(options.cityDensity) || 120));
    const playerCount = Math.max(2, Math.floor(Number(options.playerCount) || 2));
    const rng = options.rng || (options.seed !== undefined ? createSeededRng(options.seed) : Math.random);

    const grid = Array.from({ length: mapSize }, () =>
        Array.from({ length: mapSize }, () => ({ type: TILE_TYPE.WATER }))
    );

    generateIslands(grid, mapSize, numIslands, landRatio, seedAdherence, rng);
    erodeCoastlines(grid, mapSize, landRatio, rng);
    fillLakes(grid, mapSize);
    const finalIslands = identifyIslands(grid, mapSize);
    const startingPositions = placeCitiesAndPorts(grid, mapSize, finalIslands, cityDensity, playerCount, rng);

    // Final safety guarantee: strictly distinct tiles, never overlapping an existing start,
    // never a 1-tile city-island.
    if (startingPositions.length < playerCount) {
        const mainOcean = computeMainOceanSet(grid, mapSize);
        const isDistinct = (x, y, minSep = 3) =>
            !startingPositions.some(p => (p.x === x && p.y === y) || distance(p, { x, y }) < minSep);

        let safety = 0;
        while (startingPositions.length < playerCount && safety < mapSize * mapSize) {
            const x = 1 + Math.floor(rng() * (mapSize - 2));
            const y = 1 + Math.floor(rng() * (mapSize - 2));
            if (hasAdjacentEmptyLand(grid, x, y, mapSize) && bordersMainOcean(x, y, mapSize, mainOcean) && isDistinct(x, y, 3)) {
                grid[y][x].type = TILE_TYPE.PORT;
                startingPositions.push({ x, y });
            }
            safety++;
        }

        // Last-resort deterministic scan that strictly avoids all existing startingPositions
        for (let y = 1; y < mapSize - 2 && startingPositions.length < playerCount; y += 4) {
            for (let x = 1; x < mapSize - 2 && startingPositions.length < playerCount; x += 4) {
                if (isDistinct(x, y, 3)) {
                    grid[y][x].type = TILE_TYPE.PORT;
                    grid[y][x + 1].type = TILE_TYPE.LAND;
                    startingPositions.push({ x, y });
                }
            }
        }
    }

    return {
        grid,
        startingPositions,
        islands: finalIslands
    };
}
