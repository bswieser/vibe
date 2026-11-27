/**
 * @file tests/game-engine.test.mjs
 * @description Headless player-simulation and rules test suite for Strategic Conquest.
 * Runs directly in Node.js (zero browser or external dependencies):
 *     node --test tests/game-engine.test.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
    GameEngine,
    PLAYER_ID,
    AI_ID,
    NEUTRAL_ID,
    TERRAIN_TYPES,
    UNIT_TYPES_CONFIG
} from '../game-engine.js';
import { generateProceduralMap, createSeededRng } from '../map-generator.js';

const W = TERRAIN_TYPES.WATER;
const L = TERRAIN_TYPES.LAND;

/** Helper to create an open land map with optional water strip */
function makeGrid(width, height, fill = L) {
    return Array.from({ length: height }, () => Array(width).fill(fill));
}

/** Verifies fundamental state invariants across all tiles, units, and cities */
function assertStateInvariants(engine) {
    const unitIds = new Set(Object.keys(engine.units));

    // 1. Every tile's unit list references live, non-transported units at those exact coords
    for (let y = 0; y < engine.worldHeight; y++) {
        for (let x = 0; x < engine.worldWidth; x++) {
            const tile = engine.gameMap[y][x];
            for (const uid of tile.units) {
                const u = engine.units[uid];
                assert.ok(u, `Ghost unit ${uid} found on tile (${x},${y})`);
                assert.equal(u.x, x, `Unit ${uid} x mismatch`);
                assert.equal(u.y, y, `Unit ${uid} y mismatch`);
                assert.notEqual(u.status, 'transported', `Transported unit ${uid} should not be in tile.units`);
            }
        }
    }

    // 2. Every unit has valid coords, non-negative moves, valid cargo links
    for (const u of Object.values(engine.units)) {
        assert.ok(u.x >= 0 && u.x < engine.worldWidth, `Unit ${u.id} x out of bounds: ${u.x}`);
        assert.ok(u.y >= 0 && u.y < engine.worldHeight, `Unit ${u.id} y out of bounds: ${u.y}`);
        assert.ok(u.movesRemaining >= 0, `Unit ${u.id} has negative movesRemaining: ${u.movesRemaining}`);
        assert.ok(u.currentStrength >= 1, `Live unit ${u.id} has strength < 1`);

        if (u.status === 'transported') {
            assert.ok(u.transportedBy && engine.units[u.transportedBy], `Orphaned transported unit ${u.id}`);
            assert.ok(engine.units[u.transportedBy].cargo.includes(u.id), `Parent cargo missing ${u.id}`);
        } else {
            assert.ok(
                engine.gameMap[u.y][u.x].units.includes(u.id),
                `Active unit ${u.id} missing from tile (${u.x},${u.y})`
            );
        }

        for (const cid of u.cargo) {
            assert.ok(unitIds.has(cid), `Transport ${u.id} references dead cargo ${cid}`);
            assert.equal(engine.units[cid].transportedBy, u.id);
        }
    }
}

test('Map generator: deterministic with seed, valid starts, and handles small/edge inputs', () => {
    const opts = { mapSize: 40, numIslands: 6, landRatio: 0.35, cityDensity: 40, playerCount: 2, seed: 12345 };
    const mapA = generateProceduralMap(opts);
    const mapB = generateProceduralMap(opts);

    assert.equal(mapA.grid.length, 40);
    assert.equal(mapA.startingPositions.length, 2);
    assert.deepEqual(mapA.startingPositions, mapB.startingPositions, 'Same seed must produce identical starting positions');
    assert.deepEqual(mapA.grid, mapB.grid, 'Same seed must produce identical grid');

    // Degenerate tiny mapSize should clamp safely and not hang
    const tiny = generateProceduralMap({ mapSize: 5, numIslands: 1, landRatio: 0.1, cityDensity: 5, playerCount: 2, seed: 7 });
    assert.equal(tiny.grid.length, 15);
    assert.equal(tiny.startingPositions.length, 2);
});

test('Movement, A* pathfinding around water, arrival clearing, and mid-path city capture', () => {
    // 8x5 land map with a water peninsula blocking straight-line movement at x=3, y=0..3
    const grid = makeGrid(8, 5, L);
    for (let y = 0; y <= 3; y++) grid[y][3] = W;

    const engine = new GameEngine({ seed: 1 });
    engine.initializeCustomMap(grid);
    engine.createCity(0, 1, PLAYER_ID, 'Player Capital');
    const neutral = engine.createCity(6, 1, NEUTRAL_ID, 'Target Town');
    engine.createCity(7, 4, AI_ID, 'AI Capital');

    const army = engine.createUnit('ARMY', PLAYER_ID, 1, 1);

    // Order army to move to (6,1) around the water wall at x=3,y=0..3 (must go via y=4)
    const r1 = engine.orderMoveUnit(army.id, 6, 1);
    assert.ok(r1.movedSteps > 0, 'Army should move along A* path around water');
    assert.equal(army.destination.x, 6, 'Multi-turn destination preserved while in transit');
    assert.equal(army.status, 'movingToDestination');

    // Advance next turn so automated movement finishes journey and captures neutral city
    engine.endTurnAndProcessAI();
    // May take 1-2 turns depending on path length
    if (neutral.owner === NEUTRAL_ID && engine.units[army.id]) {
        engine.endTurnAndProcessAI();
    }
    assert.equal(neutral.owner, PLAYER_ID, 'Army should navigate around water and capture neutral city');
    assert.equal(engine.units[army.id], undefined, 'Capturing Army is consumed');
    assertStateInvariants(engine);
});

test('Unexpected neutral city interrupts destination; stepping through neutral city captures mid-path', () => {
    const grid = makeGrid(10, 3, L);
    const engine = new GameEngine({ seed: 2 });
    engine.initializeCustomMap(grid);
    engine.createCity(0, 1, PLAYER_ID, 'Home');
    const midCity = engine.createCity(3, 1, NEUTRAL_ID, 'Midway');
    engine.createCity(9, 1, AI_ID, 'Enemy');

    // 1. Army starting at (1,1) ordered to (5,1) halts at (2,1) when spotting unexpected neutral city at (3,1)
    const army = engine.createUnit('ARMY', PLAYER_ID, 1, 1);
    engine.orderMoveUnit(army.id, 5, 1);
    assert.equal(army.x, 2, 'Army halts adjacent to unexpected neutral city');
    assert.equal(army.destination, null, 'Destination cleared on interrupt');
    assert.equal(midCity.owner, NEUTRAL_ID);

    // 2. From (2,1), ordering move to (5,1) steps onto (3,1) on step 1 and captures Midway mid-path immediately
    engine.orderMoveUnit(army.id, 5, 1);
    assert.equal(midCity.owner, PLAYER_ID, 'Army stepping through undefended neutral city captures it mid-path');
    assert.equal(engine.units[army.id], undefined, 'Army consumed upon capturing Midway');
    assertStateInvariants(engine);
});

test('Combat: reachable on move, strength-1 attacker dies on loss, winner captures defended city', () => {
    const grid = makeGrid(6, 4, L);

    // Deterministic RNG: roll sequence controls attacker vs defender rolls
    let rolls = [0.1, 0.9]; // attacker loses (0.1 vs 0.9)
    const engine = new GameEngine({ rng: () => rolls.shift() ?? 0.5 });
    engine.initializeCustomMap(grid);
    engine.createCity(0, 0, PLAYER_ID, 'Home');
    const aiCity = engine.createCity(3, 1, AI_ID, 'Fortress');

    const pArmy1 = engine.createUnit('ARMY', PLAYER_ID, 2, 1);
    const aiArmy = engine.createUnit('ARMY', AI_ID, 3, 1);

    // Attack 1: Player Army loses -> strength-1 attacker MUST be destroyed (fixes rf3 invincibility bug!)
    const res1 = engine.orderMoveUnit(pArmy1.id, 3, 1);
    assert.equal(res1.combatOccurred, true, 'Combat must actually execute (fixes rf3 unreachable combat bug)');
    assert.equal(engine.units[pArmy1.id], undefined, 'Strength-1 attacker must die on defeat');
    assert.ok(engine.units[aiArmy.id], 'Defending AI army survives');

    // Attack 2: Second Player Army wins combat (0.9 vs 0.1) AND wins 50% city capture (0.2 < 0.5)
    rolls = [0.9, 0.1, 0.2];
    const pArmy2 = engine.createUnit('ARMY', PLAYER_ID, 2, 1);
    const res2 = engine.orderMoveUnit(pArmy2.id, 3, 1);
    assert.equal(res2.combatOccurred, true);
    assert.equal(engine.units[aiArmy.id], undefined, 'Defending AI army destroyed');
    assert.equal(aiCity.owner, PLAYER_ID, 'Winning Army advancing into enemy city must capture it');
    assert.equal(engine.gameRunning, false, 'Capturing last AI city triggers immediate victory');
    assert.equal(engine.winner, PLAYER_ID);
    assertStateInvariants(engine);
});

test('Combat: Army winning vs coastal Ship does NOT walk onto water', () => {
    const grid = makeGrid(6, 4, L);
    for (let y = 0; y < 4; y++) {
        for (let x = 3; x < 6; x++) grid[y][x] = W;
    }

    const engine = new GameEngine({ rng: () => { const v = seq.shift(); return v ?? 0.5; } });
    const seq = [0.99, 0.01]; // Army wins vs Transport
    engine.initializeCustomMap(grid);
    engine.createCity(0, 0, PLAYER_ID, 'Home');
    engine.createCity(0, 3, AI_ID, 'Foe');

    const army = engine.createUnit('ARMY', PLAYER_ID, 2, 1);
    const ship = engine.createUnit('TRANSPORT', AI_ID, 3, 1);

    engine.orderMoveUnit(army.id, 3, 1);
    assert.equal(engine.units[ship.id], undefined, 'Enemy transport destroyed');
    assert.ok(engine.units[army.id], 'Player army survives');
    assert.equal(army.x, 2, 'Army must remain on land tile x=2 and NOT step into water x=3');
    assert.equal(army.y, 1);
    assertStateInvariants(engine);
});

test('Combat: Multi-strength ship cripples on defeat and repairs in friendly port city', () => {
    const grid = makeGrid(6, 6, W);
    grid[1][1] = L; // Player port city surrounded by water
    grid[5][5] = L; // AI city

    let rolls = [0.1, 0.9]; // Player battleship loses to AI battleship
    const engine = new GameEngine({ rng: () => rolls.shift() ?? 0.5 });
    engine.initializeCustomMap(grid);
    const pPort = engine.createCity(1, 1, PLAYER_ID, 'Naval Base');
    engine.createCity(5, 5, AI_ID, 'AI Island');
    assert.equal(pPort.isPort, true);

    const pBB = engine.createUnit('BATTLESHIP', PLAYER_ID, 2, 1);
    const aiBB = engine.createUnit('BATTLESHIP', AI_ID, 3, 1);

    engine.orderMoveUnit(pBB.id, 3, 1);
    assert.ok(engine.units[pBB.id], 'Battleship survives first loss crippled');
    assert.equal(pBB.crippled, true);
    assert.equal(pBB.currentStrength, 7, '15 / 2 = 7 strength');

    // Move crippled battleship into port city on next turn; verify half moves (floor(3/2)=1)
    engine.endTurnAndProcessAI();
    // Ensure AI battleship didn't sink it by removing AI battleship before docking test
    if (engine.units[aiBB.id]) engine.destroyUnit(aiBB.id);
    if (engine.units[pBB.id]) {
        assert.equal(pBB.movesRemaining, 1, 'Crippled battleship has halved movement');
        engine.orderMoveUnit(pBB.id, 1, 1); // dock in Naval Base
        assert.equal(pBB.x, 1);
        assert.equal(pBB.y, 1);

        const strBefore = pBB.currentStrength;
        engine.endTurnAndProcessAI();
        assert.equal(pBB.currentStrength, strBefore + 1, 'Crippled unit repairs +1 strength/day in friendly city');
    }
    assertStateInvariants(engine);
});

test('Aircraft fuel: refuels on friendly city/carrier, burns fuel in air, crashes at 0', () => {
    const grid = makeGrid(30, 5, L);
    const engine = new GameEngine({ seed: 4 });
    engine.initializeCustomMap(grid);
    engine.createCity(1, 2, PLAYER_ID, 'Airbase A');
    engine.createCity(12, 2, PLAYER_ID, 'Airbase B');
    engine.createCity(29, 2, AI_ID, 'AI Base');

    const fighter = engine.createUnit('FIGHTER', PLAYER_ID, 1, 2);
    assert.equal(fighter.fuelRemaining, 20);

    // Fly 10 tiles out over land -> burns 10 fuel (10 remaining)
    engine.orderMoveUnit(fighter.id, 11, 2);
    assert.equal(fighter.x, 11);
    assert.equal(fighter.fuelRemaining, 10);

    // Fly 1 tile into Airbase B -> MUST refuel to 20 (even if fuel was 1!)
    fighter.fuelRemaining = 1;
    engine.orderMoveUnit(fighter.id, 12, 2);
    assert.ok(engine.units[fighter.id], 'Fighter landing on friendly city with 1 fuel must NOT crash');
    assert.equal(fighter.fuelRemaining, 20, 'Fighter refueled to maxFuel on friendly city');

    // Fly out into open air with 1 fuel remaining -> crashes on next step
    fighter.fuelRemaining = 1;
    engine.orderMoveUnit(fighter.id, 13, 2);
    assert.equal(engine.units[fighter.id], undefined, 'Fighter running out of fuel over open land crashes');
    assertStateInvariants(engine);
});

test('Strategic Bomber: blast area scales 9 -> 16 -> 25 tiles over game days, bombs empty enemy city, spares airborne fighters', () => {
    const grid = makeGrid(12, 12, L);
    const engine = new GameEngine({ seed: 5 });
    engine.initializeCustomMap(grid, { day: 1 });

    // Verify 9 -> 16 -> 25 -> 36 tile blast area progression as game progresses
    assert.equal(engine.getBomberStats().blastArea, 9, 'Days 1-50: 3x3 = 9-tile blast');
    assert.equal(engine.getBomberStats().cost, 20);
    assert.equal(engine.getTilesInBlastSquare(6, 6, 3).length, 9);

    engine.currentDay = 51;
    assert.equal(engine.getBomberStats().blastArea, 16, 'Days 51-100: 4x4 = 16-tile blast');
    assert.equal(engine.getBomberStats().cost, 25);
    assert.equal(engine.getTilesInBlastSquare(6, 6, 4).length, 16);

    engine.currentDay = 101;
    assert.equal(engine.getBomberStats().blastArea, 25, 'Days 101-150: 5x5 = 25-tile blast');
    assert.equal(engine.getBomberStats().cost, 30);
    assert.equal(engine.getTilesInBlastSquare(6, 6, 5).length, 25);

    // Detonate on Day 101 (5x5 = 25-tile blast centered on 5,5 -> covers x=3..7, y=3..7)
    engine.createCity(0, 0, PLAYER_ID, 'Home');
    const enemyCity = engine.createCity(5, 5, AI_ID, 'Target City');
    engine.createCity(11, 11, AI_ID, 'Backup AI City');

    const landedFighter = engine.createUnit('FIGHTER', AI_ID, 5, 5); // Inside city -> destroyed
    const airborneFighter = engine.createUnit('FIGHTER', AI_ID, 6, 5); // Outside city -> survives!
    const edgeArmy = engine.createUnit('ARMY', AI_ID, 7, 7); // Corner of 5x5 blast -> destroyed!
    const outsideArmy = engine.createUnit('ARMY', AI_ID, 8, 8); // Outside 5x5 blast -> survives!
    const bomber = engine.createUnit('BOMBER', PLAYER_ID, 3, 5);

    let bombPayload = null;
    engine.on('bomb', payload => { bombPayload = payload; });
    engine.orderMoveUnit(bomber.id, 5, 5);

    assert.equal(engine.units[bomber.id], undefined, 'Bomber is single-use and destroyed on detonation');
    assert.equal(bombPayload?.blastArea, 25, 'Bomb event reports 25-tile blast');
    assert.equal(bombPayload?.tiles.length, 25, 'Bomb event includes all 25 bombed tiles');
    assert.equal(enemyCity.owner, NEUTRAL_ID, 'Bombed city is neutralized');
    assert.equal(engine.units[landedFighter.id], undefined, 'Fighter landed inside bombed city is destroyed');
    assert.equal(engine.units[edgeArmy.id], undefined, 'Army at corner of 5x5 blast is destroyed');
    assert.ok(engine.units[outsideArmy.id], 'Army outside 5x5 blast survives');
    assert.ok(engine.units[airborneFighter.id], 'Airborne fighter outside city survives blast');
    assertStateInvariants(engine);
});

test('Transport toggle Load/Unload, movement rules, stack-move embark, and cargo destruction on sink', () => {
    const grid = makeGrid(10, 5, W);
    grid[2][1] = L; // Home island port
    grid[2][2] = L; // Home shore
    grid[2][7] = L; // Target island coast
    grid[2][8] = L; // Target island city
    grid[4][9] = L; // Distant AI island

    const engine = new GameEngine({ seed: 6 });
    engine.initializeCustomMap(grid);
    engine.createCity(1, 2, PLAYER_ID, 'Home Port');
    engine.createCity(8, 2, NEUTRAL_ID, 'Overseas');
    engine.createCity(9, 4, AI_ID, 'Far AI');

    const transport = engine.createUnit('TRANSPORT', PLAYER_ID, 3, 2); // offshore in water adjacent to (2,2)
    const armyTired = engine.createUnit('ARMY', PLAYER_ID, 2, 2);
    armyTired.movesRemaining = 0; // NO MOVES -> CANNOT be loaded!
    const army1 = engine.createUnit('ARMY', PLAYER_ID, 2, 2);
    const army2 = engine.createUnit('ARMY', PLAYER_ID, 2, 2);

    // 1. Toggle Load ON: loads army1 & army2 (with moves), skips armyTired (0 moves), stays in 'loading' mode (2/8)
    const toggleRes = engine.toggleTransportLoad(transport.id);
    assert.equal(toggleRes.ok, true);
    assert.equal(toggleRes.loadedCount, 2, 'Loads only armies with movesRemaining > 0');
    assert.equal(transport.status, 'loading', 'Stays in loading toggle mode until full');
    assert.equal(transport.cargo.length, 2);
    assert.equal(armyTired.status, 'idle', 'Army with 0 moves must NOT be loaded');
    assert.equal(army1.movesRemaining, 5, 'Boarding costs 1 move from the boarding army');

    // 2. Next turn: armyTired refreshes moves and is automatically loaded by the 'loading' transport!
    engine.endTurnAndProcessAI();
    assert.equal(transport.cargo.length, 3, 'Loading transport automatically picks up newly movable army next turn');
    assert.equal(armyTired.status, 'transported');

    // 3. Direct stack-move of tanks onto the transport tile embarks them!
    const army3 = engine.createUnit('ARMY', PLAYER_ID, 1, 2);
    const army4 = engine.createUnit('ARMY', PLAYER_ID, 1, 2);
    engine.orderStackMove([army3.id, army4.id], 3, 2);
    assert.equal(transport.cargo.length, 5, 'Stack-moving armies onto transport embarks them');
    assert.equal(army3.status, 'transported');
    assert.equal(army4.status, 'transported');

    // 4. Sail across ocean to (6,2) adjacent to target island (7,2) (wakes from 'loading' automatically)
    engine.orderMoveUnit(transport.id, 6, 2);
    assert.equal(transport.x, 6);
    assert.equal(transport.y, 2);
    assert.equal(army1.x, 6, 'Cargo coordinates travel with transport');

    // 5. Tank with 0 moves CANNOT be unloaded!
    army1.movesRemaining = 0;
    const blockedUnload = engine.disembarkUnit(transport.id, army1.id);
    assert.equal(blockedUnload.ok, false, 'Tank with 0 moves cannot be unloaded');
    assert.equal(army1.status, 'transported');

    // 6. Toggle Unload ON: unloads all carried tanks that HAVE moves, keeps army1 (0 moves) aboard & stays 'unloading'
    const unloadToggle = engine.toggleTransportUnload(transport.id);
    assert.equal(unloadToggle.ok, true);
    assert.equal(unloadToggle.unloadedCount, 4, 'Unloads all 4 movable armies, leaves 0-move army1 aboard');
    assert.equal(transport.cargo.length, 1);
    assert.equal(transport.status, 'unloading', 'Stays in unloading toggle mode until empty');

    // 7. Sinking transport destroys any remaining cargo aboard
    const remainingCargoId = transport.cargo[0];
    engine.destroyUnit(transport.id, 'combat');
    assert.equal(engine.units[remainingCargoId], undefined, 'Cargo aboard destroyed transport must also be destroyed');
    assertStateInvariants(engine);
});

test('Submarines: spawn in port, sail out into open water, navigate around land, stealth & combat', () => {
    // 10x6 water map with a port island at (1,2) and a land barrier at x=4, y=0..3
    const grid = makeGrid(10, 6, W);
    grid[2][1] = L; // Player port city
    for (let y = 0; y <= 3; y++) grid[y][4] = L; // Peninsula blocking straight line
    grid[5][9] = L; // AI city

    const engine = new GameEngine({ rng: () => { const v = rolls.shift(); return v ?? 0.5; } });
    let rolls = [0.5, 0.5];
    engine.initializeCustomMap(grid);
    const port = engine.createCity(1, 2, PLAYER_ID, 'Sub Base');
    engine.createCity(9, 5, AI_ID, 'AI Island');
    assert.equal(port.isPort, true);

    const sub = engine.createUnit('SUBMARINE', PLAYER_ID, 1, 2);
    const moveEvents = [];
    engine.on('unitMoved', ev => moveEvents.push(ev));

    // Order submarine across the peninsula to (7,2) -> must navigate south around y=4..5!
    const r1 = engine.orderMoveUnit(sub.id, 7, 2);
    assert.equal(r1.movedSteps, 2, 'Submarine moves its full 2 tiles out of port');
    assert.equal(moveEvents.length, 2, 'Emits 2 step-by-step unitMoved animation events');
    assert.equal(engine.gameMap[sub.y][sub.x].terrain, W, 'Submarine sailed into open water');

    // Verify clicking directly on a LAND tile still sails sub as close as possible instead of stalling at 0
    sub.movesRemaining = 2;
    const rLand = engine.orderMoveUnit(sub.id, 4, 1); // land tile
    assert.ok(rLand.movedSteps > 0, 'Submarine ordered toward land approaches closest coastal water instead of freezing');

    // Verify stealth visibility + Destroyer detection + God Mode reveal
    const aiSub = engine.createUnit('SUBMARINE', AI_ID, 7, 2);
    engine.gameMap[2][7].exploredByPlayer = true;
    assert.equal(engine.isUnitVisibleToPlayer(aiSub), false, 'Enemy sub is hidden without adjacent destroyer');

    engine.toggleGodMode();
    assert.equal(engine.isUnitVisibleToPlayer(aiSub), true, 'God Mode reveals enemy stealth submarine');
    assert.equal(engine.isTileVisibleToPlayer(9, 5), true, 'God Mode removes fog of war');
    engine.toggleGodMode();
    assert.equal(engine.isUnitVisibleToPlayer(aiSub), false, 'Turning off God Mode restores stealth & fog');
    assert.equal(engine.gameMap[5][9].exploredByPlayer, false, 'God Mode does not permanently overwrite exploredByPlayer');

    // Adjacent Destroyer detects enemy submarine
    engine.createUnit('DESTROYER', PLAYER_ID, 6, 2);
    assert.equal(engine.isUnitVisibleToPlayer(aiSub), true, 'Adjacent friendly destroyer detects enemy sub');

    // Submarine vs Air = draw
    const aiFighter = engine.createUnit('FIGHTER', AI_ID, sub.x + 1, sub.y);
    sub.movesRemaining = 2;
    const airRes = engine.initiateCombat(sub.id, aiFighter.id);
    assert.equal(airRes.outcome, 'draw', 'Submarine attacking aircraft draws');
    assert.ok(engine.units[sub.id] && engine.units[aiFighter.id]);

    // AI aircraft must NOT see or target a stealthed Player Submarine without an adjacent AI Destroyer
    const stealthedSub = engine.createUnit('SUBMARINE', PLAYER_ID, 2, 5);
    const aiScoutFighter = engine.createUnit('FIGHTER', AI_ID, 5, 5);
    const aiPlan = engine.aiController.executeTurn(engine, AI_ID);
    const fighterMove = aiPlan.moveCommands.find(c => c.unitId === aiScoutFighter.id);
    assert.ok(
        !fighterMove || fighterMove.destination.x !== stealthedSub.x || fighterMove.destination.y !== stealthedSub.y,
        'AI Fighter must not target a stealthed Player Submarine without an adjacent AI Destroyer'
    );

    assertStateInvariants(engine);
});

test('Map placement invariants: distinct capitals, no 1-tile city-islands, inland starts with guaranteed reachable coastal port on main ocean', () => {
    const presets = [
        { name: 'islands', mapSize: 60, numIslands: 15, landRatio: 0.30, cityDensity: 80 },
        { name: 'archipelago', mapSize: 60, numIslands: 25, landRatio: 0.20, cityDensity: 60 },
        { name: 'continent', mapSize: 60, numIslands: 4, landRatio: 0.50, cityDensity: 100 }
    ];

    let inlandCapitalsObserved = 0;

    for (const preset of presets) {
        for (let seed = 1; seed <= 8; seed++) {
            const engine = new GameEngine({ seed: seed * 101 });
            engine.initializeNewGame({ ...preset, difficulty: 3 });

            const allCities = Object.values(engine.cities);
            assert.ok(allCities.length >= 2, `${preset.name} seed=${seed} must have at least 2 cities`);

            // 1. Player and AI capitals MUST exist and NEVER share the same tile/city
            const pCap = allCities.find(c => c.owner === PLAYER_ID);
            const aiCap = allCities.find(c => c.owner === AI_ID);
            assert.ok(pCap && aiCap, 'Both capitals must exist');
            assert.notEqual(pCap.id, aiCap.id, 'Player and AI cannot share the same city');
            assert.ok(pCap.x !== aiCap.x || pCap.y !== aiCap.y, 'Player and AI capitals cannot be on the same tile');

            if (!pCap.isPort) inlandCapitalsObserved++;

            // 2. Every single city must be on LAND and have >= 1 cardinal adjacent EMPTY land tile (no city-islands!)
            for (const city of allCities) {
                const tile = engine.gameMap[city.y][city.x];
                assert.equal(tile.terrain, L, `City ${city.name} at (${city.x},${city.y}) must be on LAND`);
                const cardinalNeighbors = [
                    { x: city.x - 1, y: city.y },
                    { x: city.x + 1, y: city.y },
                    { x: city.x, y: city.y - 1 },
                    { x: city.x, y: city.y + 1 }
                ].filter(p => p.x >= 0 && p.x < engine.worldWidth && p.y >= 0 && p.y < engine.worldHeight);

                const hasEmptyLandNeighbor = cardinalNeighbors.some(p => {
                    const nt = engine.gameMap[p.y][p.x];
                    return nt.terrain === L && !nt.cityId;
                });
                assert.equal(
                    hasEmptyLandNeighbor,
                    true,
                    `City ${city.name} at (${city.x},${city.y}) on ${preset.name} seed=${seed} must have >= 1 adjacent empty land tile`
                );
            }

            // 3. Helper: find all cities reachable by land (8-way) from a capital
            const getReachablePorts = (startCity) => {
                const visited = new Set([`${startCity.x},${startCity.y}`]);
                const q = [{ x: startCity.x, y: startCity.y }];
                const ports = [];
                let head = 0;
                while (head < q.length) {
                    const curr = q[head++];
                    const cId = engine.gameMap[curr.y][curr.x].cityId;
                    if (cId && engine.cities[cId]?.isPort) ports.push(engine.cities[cId]);
                    for (const n of engine.getAdjacentTiles(curr.x, curr.y)) {
                        const k = `${n.x},${n.y}`;
                        if (!visited.has(k) && engine.gameMap[n.y][n.x].terrain === L) {
                            visited.add(k);
                            q.push(n);
                        }
                    }
                }
                return ports;
            };

            const playerIslandPorts = getReachablePorts(pCap);
            const aiIslandPorts = getReachablePorts(aiCap);
            assert.ok(playerIslandPorts.length >= 1, `Player starting island must have >= 1 reachable coastal port (${preset.name} seed=${seed})`);
            assert.ok(aiIslandPorts.length >= 1, `AI starting island must have >= 1 reachable coastal port (${preset.name} seed=${seed})`);

            // 4. Verify naval connectivity over the main ocean between Player's island port(s) and AI's island port(s)
            const visited = new Set();
            const q = [];
            for (const port of playerIslandPorts) {
                for (const n of engine.getAdjacentTiles(port.x, port.y)) {
                    if (engine.gameMap[n.y][n.x].terrain === W) {
                        const k = `${n.x},${n.y}`;
                        if (!visited.has(k)) { visited.add(k); q.push(n); }
                    }
                }
            }
            const aiWaters = new Set();
            for (const port of aiIslandPorts) {
                for (const n of engine.getAdjacentTiles(port.x, port.y)) {
                    if (engine.gameMap[n.y][n.x].terrain === W) aiWaters.add(`${n.x},${n.y}`);
                }
            }
            let reachable = false;
            let head = 0;
            while (head < q.length) {
                const curr = q[head++];
                if (aiWaters.has(`${curr.x},${curr.y}`)) { reachable = true; break; }
                for (const n of engine.getAdjacentTiles(curr.x, curr.y)) {
                    const k = `${n.x},${n.y}`;
                    if (!visited.has(k) && engine.gameMap[n.y][n.x].terrain === W) {
                        visited.add(k);
                        q.push(n);
                    }
                }
            }
            assert.equal(reachable, true, `Starting island ports must share a connected ocean (${preset.name} seed=${seed})`);
        }
    }

    assert.ok(inlandCapitalsObserved > 0, 'Standard maps should generate inland capitals so players explore to find a coastal port');
});

test('Patrol mode: ping-pongs A <-> B, refuels aircraft at city, halts on threat, and same-turn subsequent move escapes without re-blocking', () => {
    const grid = makeGrid(14, 5, L);
    const engine = new GameEngine({ seed: 77 });
    engine.initializeCustomMap(grid);
    engine.createCity(1, 2, PLAYER_ID, 'Airbase');
    engine.createCity(13, 4, AI_ID, 'Far AI');

    // 1. Fighter patrolling (1,2) <-> (6,2) (distance 5 -> 10 round-trip) ping-pongs and refuels!
    const fighter = engine.createUnit('FIGHTER', PLAYER_ID, 1, 2);
    const pRes = engine.setUnitPatrol(fighter.id, 6, 2);
    assert.equal(pRes.ok, true);
    assert.equal(fighter.status, 'patrolling');
    assert.equal(fighter.movesRemaining, 0, 'Fighter uses all 20 moves patrolling 5+5+5+5');
    assert.equal(fighter.x, 1, 'After 2 full round trips (20 moves), fighter ends back at Airbase (1,2)');
    assert.equal(fighter.fuelRemaining, 20, 'Refueled cleanly at Airbase during patrol');

    // 2. Army patrolling (2,4) <-> (7,4) hits proximity of a neutral city at (5,2) -> halts patrol!
    // Place neutral city at (5,3) so army stepping to (4,4) spots it (adjacent!)
    engine.createCity(5, 3, NEUTRAL_ID, 'Neutral Outpost');
    const army = engine.createUnit('ARMY', PLAYER_ID, 2, 4);
    engine.setUnitPatrol(army.id, 7, 4);

    assert.equal(army.x, 4, 'Patrolling army halts at (4,4) upon entering proximity of Neutral Outpost (5,3)');
    assert.equal(army.status, 'idle', 'Patrol halted on proximity hit');
    assert.equal(army.patrol, null, 'Patrol cleared on halt');
    assert.equal(army.movesRemaining, 4, 'Army still has 4 moves left this turn');

    // 3. Same-turn subsequent move past/away from Neutral Outpost MUST NOT re-block on the same city!
    // Move from (4,4) -> (6,4) -> (7,4): step (5,4) and (6,4) are BOTH still adjacent to (5,3),
    // yet must glide straight through in ONE click without halting again!
    const escapeRes = engine.orderMoveUnit(army.id, 7, 4);
    assert.equal(army.x, 7, 'Subsequent move on same turn glides out of proximity without re-blocking!');
    assert.equal(escapeRes.arrived, true);

    // 4. Waking a sleeping unit next to an enemy also lets it move out of proximity on the same turn without re-blocking
    const scout = engine.createUnit('ARMY', PLAYER_ID, 4, 2);
    engine.sleepUnit(scout.id);
    engine.wakeUnit(scout.id); // adjacent to Neutral Outpost (5,3)
    const wakeEscape = engine.orderMoveUnit(scout.id, 6, 1); // passes (5,2) which is still adjacent to (5,3)
    assert.equal(scout.x, 6, 'Unit woken next to threat moves away in one click without re-halting');
    assert.equal(wakeEscape.arrived, true);

    // 5. Next turn resets acknowledgedInterrupts so fresh alerts work on future days
    engine.endTurnAndProcessAI();
    assert.deepEqual(army.acknowledgedInterrupts, [], 'Acknowledged interrupts clear at start of new turn');
    assertStateInvariants(engine);
});

test('Carrier 3-state mode (idle/loading/unloading): plane within 1 cell lands & stops, strict 10-plane limit', () => {
    const grid = makeGrid(12, 6, W);
    grid[0][0] = L; // Player capital
    grid[5][11] = L; // AI capital

    const engine = new GameEngine({ seed: 42 });
    engine.initializeCustomMap(grid);
    engine.createCity(0, 0, PLAYER_ID, 'Home');
    engine.createCity(11, 5, AI_ID, 'Enemy');

    const carrier = engine.createUnit('CARRIER', PLAYER_ID, 6, 3);
    assert.equal(carrier.status, 'idle', 'Starts in Do Nothing (idle) state');

    // Switch Carrier to Loading state
    const loadRes = engine.setTransportMode(carrier.id, 'loading');
    assert.equal(loadRes.ok, true);
    assert.equal(carrier.status, 'loading');

    // 1. A Fighter flying past (destination beyond carrier) enters within 1 cell -> automatically lands, refuels, & stops!
    const scout = engine.createUnit('FIGHTER', PLAYER_ID, 2, 3);
    scout.fuelRemaining = 8;
    const moveRes = engine.orderMoveUnit(scout.id, 10, 3);
    assert.equal(moveRes.embarkedOn, carrier.id, 'Fighter flying within 1 cell of loading Carrier lands on it');
    assert.equal(scout.status, 'transported');
    assert.equal(scout.transportedBy, carrier.id);
    assert.equal(scout.x, 6);
    assert.equal(scout.y, 3);
    assert.equal(scout.fuelRemaining, 20, 'Fighter refuels to maxFuel on landing');
    assert.equal(scout.movesRemaining, 0, 'Fighter stops movement upon landing on Carrier');

    // 2. Load 9 more Fighters -> reaches strict limit of 10, Carrier auto-switches back to 'idle' (Do Nothing)
    for (let i = 0; i < 9; i++) {
        const f = engine.createUnit('FIGHTER', PLAYER_ID, 5, 3);
        const emb = engine.embarkUnit(f.id, carrier.id);
        assert.equal(emb.ok, true, `Fighter #${i + 2} should land on carrier`);
    }
    assert.equal(carrier.cargo.length, 10, 'Carrier holds exactly 10 planes');
    assert.equal(carrier.status, 'idle', 'Full Carrier switches back to Do Nothing (idle)');

    // 3. Verify 11th Fighter CANNOT land on a full Carrier (limit = 10 strictly enforced!)
    const eleventh = engine.createUnit('FIGHTER', PLAYER_ID, 5, 3);
    const overCap = engine.embarkUnit(eleventh.id, carrier.id);
    assert.equal(overCap.ok, false, '11th fighter must be rejected when Carrier is at 10/10');
    assert.equal(carrier.cargo.length, 10);
    assert.equal(eleventh.status, 'idle');

    const loadWhenFull = engine.setTransportMode(carrier.id, 'loading');
    assert.equal(loadWhenFull.ok, false, 'Cannot enter loading mode when Carrier is already full');

    // 4. Next turn: landed planes refresh moves -> Unloading state launches them until empty, then switches to 'idle'
    engine.endTurnAndProcessAI();
    const unloadRes = engine.setTransportMode(carrier.id, 'unloading');
    assert.equal(unloadRes.ok, true);
    assert.equal(unloadRes.unloadedCount, 10, 'All 10 refreshed fighters launch when unloading');
    assert.equal(carrier.cargo.length, 0);
    assert.equal(carrier.status, 'idle', 'Empty Carrier returns to Do Nothing (idle)');

    // 5. Explicit Do Nothing state cancels active loading on a partially loaded Carrier
    const carrier2 = engine.createUnit('CARRIER', PLAYER_ID, 2, 1);
    const fAgain = engine.createUnit('FIGHTER', PLAYER_ID, 1, 1);
    engine.setTransportMode(carrier2.id, 'loading');
    assert.equal(carrier2.cargo.length, 1, 'Loads the 1 nearby fighter');
    assert.equal(carrier2.status, 'loading', 'Stays loading while below 10/10 capacity');
    engine.setTransportMode(carrier2.id, 'idle');
    assert.equal(carrier2.status, 'idle', 'Explicit Do Nothing cancels loading');
    assert.ok(fAgain);
    assertStateInvariants(engine);
});

test('Carrier sinking by Battleship/Submarine destroys all landed planes (airborne overhead survives); Bomber drops load on Battleship & Transport', () => {
    const grid = makeGrid(12, 8, W);
    grid[0][0] = L;
    grid[7][11] = L;
    grid[3][8] = L; // shore for transport embark

    let rolls = [0.99, 0.01, 0.99, 0.01];
    const engine = new GameEngine({ rng: () => rolls.shift() ?? 0.5 });
    engine.initializeCustomMap(grid);
    engine.createCity(0, 0, PLAYER_ID, 'Home');
    engine.createCity(11, 7, AI_ID, 'AI');

    const destroyedReasons = new Map();
    engine.on('unitDestroyed', ({ unitId, reason }) => destroyedReasons.set(unitId, reason));

    // 1. Submarine sinks Carrier even when an airborne Fighter is hovering in the same tile!
    //    All landed planes in carrier.cargo sink; airborne fighter overhead remains in the air.
    const aiCarrier1 = engine.createUnit('CARRIER', AI_ID, 4, 2);
    const landedIds1 = [];
    for (let i = 0; i < 4; i++) {
        const f = engine.createUnit('FIGHTER', AI_ID, 4, 2);
        assert.equal(engine.embarkUnit(f.id, aiCarrier1.id).ok, true);
        landedIds1.push(f.id);
    }
    // Put an airborne Fighter into tile.units BEFORE the Carrier to verify target selection picks Carrier!
    const airborneOverhead = engine.createUnit('FIGHTER', AI_ID, 4, 2);
    engine.gameMap[2][4].units = [airborneOverhead.id, aiCarrier1.id];

    const pSub = engine.createUnit('SUBMARINE', PLAYER_ID, 3, 2);
    const subAtk = engine.attackAdjacentTile(pSub.id, 4, 2);
    assert.equal(subAtk.outcome, 'attacker_win', 'Submarine targets Carrier (not overhead Fighter) and sinks it');
    assert.equal(engine.units[aiCarrier1.id], undefined, 'Carrier sunk by Submarine');
    for (const fid of landedIds1) {
        assert.equal(engine.units[fid], undefined, `Landed plane ${fid} lost when Carrier sinks`);
        assert.equal(destroyedReasons.get(fid), 'transport_destroyed');
    }
    assert.ok(engine.units[airborneOverhead.id], 'Un-embarked airborne Fighter overhead survives in the air');

    // 2. Battleship sinks Carrier -> all landed planes lost
    const aiCarrier2 = engine.createUnit('CARRIER', AI_ID, 4, 5);
    const landedPlane2 = engine.createUnit('FIGHTER', AI_ID, 4, 5);
    assert.equal(engine.embarkUnit(landedPlane2.id, aiCarrier2.id).ok, true);
    const pBB = engine.createUnit('BATTLESHIP', PLAYER_ID, 3, 5);
    const bbAtk = engine.attackAdjacentTile(pBB.id, 4, 5);
    assert.equal(bbAtk.outcome, 'attacker_win');
    assert.equal(engine.units[aiCarrier2.id], undefined, 'Carrier sunk by Battleship');
    assert.equal(engine.units[landedPlane2.id], undefined, 'Landed plane lost with Battleship-sunk Carrier');
    assert.equal(destroyedReasons.get(landedPlane2.id), 'transport_destroyed');

    // 3. Bomber attacking Battleship drops its full bomb load (destroys Battleship, Bomber, & nearby ship in blast)
    const aiBB = engine.createUnit('BATTLESHIP', AI_ID, 7, 5);
    const escortDestroyer = engine.createUnit('DESTROYER', AI_ID, 8, 5); // inside 3x3 blast
    const bomber1 = engine.createUnit('BOMBER', PLAYER_ID, 6, 5);
    let bombEvents = [];
    engine.on('bomb', ev => bombEvents.push(ev));

    const bRes1 = engine.attackAdjacentTile(bomber1.id, 7, 5);
    assert.equal(bRes1.outcome, 'bomb', 'Bomber attacking Battleship detonates and drops its load');
    assert.equal(engine.units[bomber1.id], undefined, 'Bomber consumed');
    assert.equal(engine.units[aiBB.id], undefined, 'Battleship destroyed by Bomber');
    assert.equal(engine.units[escortDestroyer.id], undefined, 'Nearby escort inside 3x3 blast destroyed');
    assert.equal(bombEvents.length, 1);
    assert.equal(bombEvents[0].blastArea, 9);

    // 4. Bomber attacking loaded Transport drops its load -> destroys Transport AND all carried tanks!
    const aiTrans = engine.createUnit('TRANSPORT', AI_ID, 7, 3);
    const cargoTank1 = engine.createUnit('ARMY', AI_ID, 8, 3);
    const cargoTank2 = engine.createUnit('ARMY', AI_ID, 8, 3);
    assert.equal(engine.embarkUnit(cargoTank1.id, aiTrans.id).ok, true);
    assert.equal(engine.embarkUnit(cargoTank2.id, aiTrans.id).ok, true);

    const bomber2 = engine.createUnit('BOMBER', PLAYER_ID, 6, 3);
    const bRes2 = engine.attackAdjacentTile(bomber2.id, 7, 3);
    assert.equal(bRes2.outcome, 'bomb', 'Bomber attacking Transport detonates and drops its load');
    assert.equal(engine.units[bomber2.id], undefined, 'Bomber consumed');
    assert.equal(engine.units[aiTrans.id], undefined, 'Transport destroyed by Bomber');
    assert.equal(engine.units[cargoTank1.id], undefined, 'Carried tank 1 destroyed with bombed Transport');
    assert.equal(engine.units[cargoTank2.id], undefined, 'Carried tank 2 destroyed with bombed Transport');
    assert.equal(bombEvents.length, 2);
    assertStateInvariants(engine);
});

test('Attacking a loaded Transport never engages carried tanks; sinking Transport destroys all tanks aboard', () => {
    const grid = makeGrid(8, 5, W);
    grid[2][5] = L; // Shore next to AI transport so armies can embark
    grid[0][0] = L;
    grid[4][7] = L;

    // Roll 1: attacker loses (0.05 vs 0.99) -> transport survives with all 5 tanks intact
    // Roll 2: attacker wins (0.99 vs 0.01) -> transport sinks & all 5 tanks are lost
    let rolls = [0.05, 0.99, 0.99, 0.01];
    const engine = new GameEngine({ rng: () => rolls.shift() ?? 0.5 });
    engine.initializeCustomMap(grid);
    engine.createCity(0, 0, PLAYER_ID, 'Home');
    engine.createCity(7, 4, AI_ID, 'AI');

    const transport = engine.createUnit('TRANSPORT', AI_ID, 4, 2);
    const cargoIds = [];
    for (let i = 0; i < 5; i++) {
        const tank = engine.createUnit('ARMY', AI_ID, 5, 2);
        assert.equal(engine.embarkUnit(tank.id, transport.id).ok, true);
        cargoIds.push(tank.id);
    }
    assert.equal(transport.cargo.length, 5);
    assert.equal(engine.gameMap[2][4].units.length, 1, 'Only the Transport (not its 5 tanks) occupies the water tile');

    const destroyer = engine.createUnit('DESTROYER', PLAYER_ID, 3, 2);
    const combatLog = [];
    const destroyedReasons = new Map();
    engine.on('combat', ev => combatLog.push(ev));
    engine.on('unitDestroyed', ({ unitId, reason }) => destroyedReasons.set(unitId, reason));

    // Even direct initiateCombat against a transported tank is blocked
    assert.equal(engine.initiateCombat(destroyer.id, cargoIds[0]), null, 'Carried tank cannot be engaged directly');

    // Attack 1 (Destroyer repelled): ONLY engages Transport, never any tank; all 5 tanks remain aboard
    const atk1 = engine.attackAdjacentTile(destroyer.id, 4, 2);
    assert.equal(atk1.combatOccurred, true);
    assert.equal(combatLog.length, 1);
    assert.equal(combatLog[0].defenderId, transport.id, 'Combat engages the Transport itself, not the tanks');
    assert.equal(transport.cargo.length, 5, 'Surviving Transport keeps all 5 tanks');

    // Attack 2 (Destroyer sinks Transport): Transport AND all 5 carried tanks are destroyed; Destroyer advances cleanly
    const atk2 = engine.attackAdjacentTile(destroyer.id, 4, 2);
    assert.equal(atk2.combatOccurred, true);
    assert.equal(combatLog.length, 2);
    assert.equal(combatLog[1].defenderId, transport.id, 'Second attack also engages only the Transport');
    assert.equal(engine.units[transport.id], undefined, 'Transport sunk');
    for (const cid of cargoIds) {
        assert.equal(engine.units[cid], undefined, `Carried tank ${cid} must be lost when Transport sinks`);
        assert.equal(destroyedReasons.get(cid), 'transport_destroyed');
    }
    assert.equal(destroyer.x, 4, 'Victorious Destroyer advances onto cleared water tile without fighting tanks');
    assert.equal(destroyer.y, 2);
    assertStateInvariants(engine);
});

test('Adjacent attack logic: 1-cell drag or direct click attacks without pathing, deducts 1 move per attack, allows multi-attack while moves remain', () => {
    const grid = makeGrid(8, 5, W);
    for (let y = 1; y <= 3; y++) {
        for (let x = 4; x <= 6; x++) grid[y][x] = L;
    }
    grid[0][0] = L;

    let rolls = [0.99, 0.01, 0.99, 0.01]; // Battleship wins both coastal bombardments
    const engine = new GameEngine({ rng: () => rolls.shift() ?? 0.5 });
    engine.initializeCustomMap(grid);
    engine.createCity(0, 0, PLAYER_ID, 'Home');
    engine.createCity(6, 2, AI_ID, 'AI Inland');

    const bb = engine.createUnit('BATTLESHIP', PLAYER_ID, 3, 2); // 3 moves, 1 cell from (4,2)
    const enemy1 = engine.createUnit('ARMY', AI_ID, 4, 2);
    const enemy2 = engine.createUnit('ARMY', AI_ID, 4, 2);

    // 1. 1-cell drag (orderMoveUnit at distance 1) treats it directly as an attack, NOT a path/destination!
    const dragAtk = engine.orderMoveUnit(bb.id, 4, 2);
    assert.equal(dragAtk.combatOccurred, true, '1-cell drag onto enemy triggers direct attack');
    assert.equal(bb.destination, null, '1-cell drag attack must NOT set a path destination');
    assert.equal(bb.status, 'idle', 'Unit remains idle after direct attack');
    assert.equal(bb.movesRemaining, 2, 'Attack deducts 1 move from movesRemaining (3 -> 2)');
    assert.equal(engine.units[enemy1.id], undefined, 'First enemy destroyed');
    assert.ok(engine.units[enemy2.id], 'Second enemy in stack still alive');

    // 2. Direct adjacent click attack (attackAdjacentTile) attacks again using remaining moves!
    const clickAtk = engine.attackAdjacentTile(bb.id, 4, 2);
    assert.equal(clickAtk.ok, true);
    assert.equal(clickAtk.combatOccurred, true);
    assert.equal(bb.movesRemaining, 1, 'Second attack deducts 1 more move (2 -> 1)');
    assert.equal(engine.units[enemy2.id], undefined, 'Second enemy destroyed');

    // 3. Cannot attack when movesRemaining === 0
    const enemy3 = engine.createUnit('ARMY', AI_ID, 4, 2);
    bb.movesRemaining = 0;
    const noMoveAtk = engine.attackAdjacentTile(bb.id, 4, 2);
    assert.equal(noMoveAtk.ok, false, 'Unit with 0 moves remaining cannot attack');
    assert.equal(noMoveAtk.combatOccurred, false);
    assert.ok(engine.units[enemy3.id], 'Enemy untouched when attacker has 0 moves');
    assertStateInvariants(engine);
});

test('Naval units attack coastal land units (manual player drag AND AI/Auto-Play)', () => {
    const grid = makeGrid(10, 5, W);
    for (let y = 1; y <= 3; y++) {
        for (let x = 5; x <= 8; x++) grid[y][x] = L;
    }
    grid[0][0] = L;

    // 1. Manual player Battleship attacks coastal AI Army and stays in water
    let rolls = [0.99, 0.01];
    const engine = new GameEngine({ rng: () => rolls.shift() ?? 0.5 });
    engine.initializeCustomMap(grid);
    engine.createCity(0, 0, PLAYER_ID, 'Home');
    engine.createCity(8, 2, AI_ID, 'AI Inland');

    const pBB = engine.createUnit('BATTLESHIP', PLAYER_ID, 3, 2);
    const aiCoastArmy = engine.createUnit('ARMY', AI_ID, 5, 2);

    const manualRes = engine.orderMoveUnit(pBB.id, 5, 2);
    assert.equal(manualRes.combatOccurred, true, 'Player Battleship must attack coastal land unit');
    assert.equal(engine.units[aiCoastArmy.id], undefined, 'Coastal AI Army destroyed by naval bombardment');
    assert.equal(engine.gameMap[pBB.y][pBB.x].terrain, W, 'Battleship stays in water after destroying land unit');

    // 2. AI / Auto-Play Battleship also actively sails up and attacks coastal enemy Army
    const aiCity = Object.values(engine.cities).find(c => c.owner === AI_ID);
    engine.forceCityProduction(aiCity.id, 'ARMY'); // avoid consuming test combat RNG on city production
    rolls = [0.99, 0.01];
    const aiBB = engine.createUnit('BATTLESHIP', AI_ID, 2, 2);
    const pCoastArmy = engine.createUnit('ARMY', PLAYER_ID, 5, 2);
    engine.destroyUnit(pBB.id);

    engine.endTurnAndProcessAI();
    assert.equal(engine.units[pCoastArmy.id], undefined, 'AI Battleship must attack coastal Player Army instead of parking offshore');
    assert.equal(engine.gameMap[aiBB.y][aiBB.x].terrain, W, 'AI Battleship remains on water');
    assertStateInvariants(engine);
});

test('Transport anti-loop & exploration priority: unloaded army explores unexplored island instead of re-boarding transport', () => {
    // 14x6 water map with home island (left, fully explored) and unexplored target island (right, x=7..12)
    const grid = makeGrid(14, 6, W);
    for (let y = 1; y <= 4; y++) {
        for (let x = 1; x <= 3; x++) grid[y][x] = L;
        for (let x = 7; x <= 12; x++) grid[y][x] = L;
    }

    const engine = new GameEngine({ seed: 303 });
    engine.initializeCustomMap(grid);
    engine.createCity(2, 2, PLAYER_ID, 'Home');
    engine.createCity(12, 4, AI_ID, 'Far AI'); // keep game alive

    // Mark home island explored; leave target island (x=7..12) unexplored!
    for (let y = 1; y <= 4; y++) {
        for (let x = 1; x <= 3; x++) engine.gameMap[y][x].exploredByPlayer = true;
    }

    // Place a loaded Player Transport right off the unexplored island shore at (6, 2)
    const transport = engine.createUnit('TRANSPORT', PLAYER_ID, 6, 2);
    const army = engine.createUnit('ARMY', PLAYER_ID, 7, 2);
    // Embark army onto transport (reset island tiles back to unexplored after spawn)
    engine.embarkUnit(army.id, transport.id);
    for (let y = 1; y <= 4; y++) {
        for (let x = 7; x <= 12; x++) engine.gameMap[y][x].exploredByPlayer = false;
    }

    // Turn 1 (Auto Play): Transport unloads army onto unexplored island (x=7)
    engine.runAutoPlayerTurn();
    assert.equal(transport.cargo.length, 0, 'Transport unloads army onto unexplored island');
    assert.equal(army.status, 'idle', 'Army is ashore on unexplored island');
    const unloadedPos = { x: army.x, y: army.y };
    assert.equal(engine.gameMap[unloadedPos.y][unloadedPos.x].terrain, L);

    // Next 2 turns (Auto Play): Transport must NOT suck the army back on board, and army must explore inland!
    engine.endTurnAndProcessAI();
    engine.runAutoPlayerTurn();
    assert.equal(transport.cargo.length, 0, 'Transport must NOT re-load unloaded army into a loop');
    assert.notEqual(army.status, 'transported', 'Army must prefer exploring unexplored island rather than re-boarding transport');
    assert.ok(army.x > unloadedPos.x || army.y !== unloadedPos.y, 'Army actively moves inward to explore the island');
    assertStateInvariants(engine);
});

test('Auto Play (AI vs AI): both sides build, move, and maintain invariants across turns', () => {
    const engine = new GameEngine({ seed: 99 });
    engine.initializeNewGame({
        mapSize: 30,
        numIslands: 2,
        landRatio: 0.45,
        cityDensity: 30,
        difficulty: 4
    });

    const initialUnits = Object.keys(engine.units).length;
    for (let i = 0; i < 15 && engine.gameRunning; i++) {
        engine.runAutoPlayerTurn();
        if (!engine.gameRunning) break;
        engine.endTurnAndProcessAI();
        assertStateInvariants(engine);
    }

    assert.ok(engine.currentDay >= 10 || !engine.gameRunning, 'Auto play advances game cleanly');
    assert.ok(Object.keys(engine.units).length > initialUnits || !engine.gameRunning, 'Auto play produces and maneuvers units');
});

test('Sleep/Wake cannot be exploited for infinite moves', () => {
    const grid = makeGrid(12, 3, L);
    const engine = new GameEngine({ seed: 7 });
    engine.initializeCustomMap(grid);
    engine.createCity(0, 1, PLAYER_ID, 'Home');
    engine.createCity(11, 1, AI_ID, 'Foe');

    const army = engine.createUnit('ARMY', PLAYER_ID, 1, 1);
    engine.orderMoveUnit(army.id, 5, 1); // uses 4 of 6 moves -> 2 remaining
    assert.equal(army.movesRemaining, 2);

    engine.sleepUnit(army.id);
    assert.equal(army.movesRemaining, 0);
    assert.equal(army.status, 'sleeping');

    engine.wakeUnit(army.id);
    assert.equal(army.status, 'idle');
    assert.equal(army.movesRemaining, 2, 'Waking must restore only unused moves (2), NOT full 6!');
    assertStateInvariants(engine);
});

test('City production: continuous queue, port restriction, confirmation logic, and save/load preserves fog', () => {
    const grid = makeGrid(10, 10, L);
    const engine = new GameEngine({ seed: 8 });
    engine.initializeCustomMap(grid);
    const inland = engine.createCity(5, 5, PLAYER_ID, 'Inland');
    engine.createCity(9, 9, AI_ID, 'AI');

    assert.equal(inland.isPort, false);
    assert.equal(engine.setCityProduction(inland.id, 'DESTROYER'), 'invalid', 'Inland city cannot build ships');
    assert.equal(engine.setCityProduction(inland.id, 'ARMY'), 'applied');
    assert.equal(engine.setCityProduction(inland.id, 'ARMY'), 'unchanged', 'Selecting same unit must not ask confirmation');

    // Advance 1 day -> progress = 1
    engine.endTurnAndProcessAI();
    assert.equal(inland.productionProgress, 1);
    assert.equal(engine.setCityProduction(inland.id, 'FIGHTER'), 'confirm_needed', 'Switching mid-build asks confirmation');

    // Advance 3 more days (total 4) -> produces first Army AND keeps queue active for continuous production!
    engine.endTurnAndProcessAI();
    engine.endTurnAndProcessAI();
    engine.endTurnAndProcessAI();
    const playerArmies = Object.values(engine.units).filter(u => u.owner === PLAYER_ID && u.type === 'ARMY');
    assert.equal(playerArmies.length, 1, 'First Army produced on day 4 of build');
    assert.equal(inland.productionQueue?.type, 'ARMY', 'Production continues automatically after unit finishes');
    assert.equal(inland.productionProgress, 0);

    // Reveal a distant tile, save, load into a fresh engine -> fog must be preserved!
    engine.gameMap[0][0].exploredByPlayer = true;
    const saved = engine.getSaveState();
    const restored = new GameEngine({ seed: 8 });
    restored.loadFromState(saved);
    assert.equal(restored.gameMap[0][0].exploredByPlayer, true, 'Loading save must preserve explored fog of war');
    assert.equal(restored.currentDay, engine.currentDay);
    assert.equal(Object.keys(restored.units).length, Object.keys(engine.units).length);
    assertStateInvariants(restored);
});

test('Full player-vs-AI multi-turn simulation: AI refreshes moves, expands, produces, and invariants hold', () => {
    const engine = new GameEngine({ seed: 2025 });
    engine.initializeNewGame({
        mapSize: 35,
        numIslands: 3,
        landRatio: 0.45,
        cityDensity: 35,
        difficulty: 4
    });

    const playerCapital = Object.values(engine.cities).find(c => c.owner === PLAYER_ID);
    const aiCapital = Object.values(engine.cities).find(c => c.owner === AI_ID);
    assert.ok(playerCapital && aiCapital);

    // Player sets initial production to ARMY
    engine.setCityProduction(playerCapital.id, 'ARMY');

    let aiEverMoved = false;
    let aiEverProduced = false;
    const initialAiUnit = Object.values(engine.units).find(u => u.owner === AI_ID);
    const aiStartPos = { x: initialAiUnit.x, y: initialAiUnit.y };

    for (let turn = 0; turn < 25 && engine.gameRunning; turn++) {
        // Automated player behavior: set idle cities to produce, move idle armies to nearest non-player city
        for (const city of Object.values(engine.cities).filter(c => c.owner === PLAYER_ID)) {
            if (!city.productionQueue) {
                engine.setCityProduction(city.id, city.isPort && turn > 10 ? 'TRANSPORT' : 'ARMY');
            }
        }

        const targets = Object.values(engine.cities).filter(c => c.owner !== PLAYER_ID);
        for (const unit of Object.values(engine.units).filter(u => u.owner === PLAYER_ID && u.movesRemaining > 0 && u.status === 'idle')) {
            if (!engine.units[unit.id] || !engine.gameRunning) break;
            if (targets.length > 0 && unit.type === 'ARMY') {
                targets.sort((a, b) => engine.getDistance(unit.x, unit.y, a.x, a.y) - engine.getDistance(unit.x, unit.y, b.x, b.y));
                engine.orderMoveUnit(unit.id, targets[0].x, targets[0].y);
            }
        }

        if (!engine.gameRunning) break;
        engine.endTurnAndProcessAI();

        const aiUnitsNow = Object.values(engine.units).filter(u => u.owner === AI_ID);
        if (aiUnitsNow.length > 1) aiEverProduced = true;
        if (aiUnitsNow.some(u => u.x !== aiStartPos.x || u.y !== aiStartPos.y)) aiEverMoved = true;

        assertStateInvariants(engine);
    }

    assert.equal(aiEverMoved, true, 'AI must move its units across turns');
    assert.equal(aiEverProduced, true, 'AI must produce new units across turns');
    assert.ok(engine.currentDay > 1, 'Game clock advances properly');
});

test('Mutual zero-city Draw: Strategic Bomber neutralizing both final cities ends game as DRAW', () => {
    const grid = makeGrid(10, 10, L);
    const engine = new GameEngine({ seed: 55 });
    engine.initializeCustomMap(grid);

    const playerLastCity = engine.createCity(4, 5, PLAYER_ID, 'Last Hope');
    const aiLastCity = engine.createCity(6, 5, AI_ID, 'Final Bastion');
    const bomber = engine.createUnit('BOMBER', PLAYER_ID, 5, 4);

    let gameOverEvent = null;
    engine.on('gameOver', ev => { gameOverEvent = ev; });

    // 3x3 blast centered on (5,5) covers x=4..6, y=4..6 -> neutralizes BOTH cities simultaneously!
    engine.detonateBomber(bomber.id, 5, 5);

    assert.equal(playerLastCity.owner, NEUTRAL_ID, 'Player final city neutralized');
    assert.equal(aiLastCity.owner, NEUTRAL_ID, 'AI final city neutralized');
    assert.equal(engine.gameRunning, false, 'Game stops on mutual zero-city draw');
    assert.equal(engine.gameOver, true, 'gameOver flag set to true on draw');
    assert.equal(engine.winner, 'DRAW', 'winner is DRAW when both sides have 0 cities');
    assert.equal(gameOverEvent?.winner, 'DRAW', 'gameOver event emits DRAW winner');
    assert.match(gameOverEvent?.message || '', /DRAW/i);
    assertStateInvariants(engine);
});

test('AI fog-of-war filtering: AI ignores unexplored player cities/units when fairFog=true, targets them once explored or fairFog=false', () => {
    const grid = makeGrid(20, 8, L);
    const engine = new GameEngine({ seed: 88 });
    engine.initializeCustomMap(grid);

    // Ensure fairFog defaults to true
    assert.equal(engine.aiController.fairFog, true, 'AIController.fairFog defaults to true');

    engine.createCity(18, 4, AI_ID, 'AI Capital');
    const playerCity = engine.createCity(1, 4, PLAYER_ID, 'Hidden Player Capital');
    const playerArmy = engine.createUnit('ARMY', PLAYER_ID, 2, 4);

    // Place an AI Bomber within fuel range of (1,4) and (2,4), but those tiles are NOT exploredByAI
    const aiBomber = engine.createUnit('BOMBER', AI_ID, 12, 4);
    assert.equal(engine.gameMap[playerCity.y][playerCity.x].exploredByAI, false);
    assert.equal(engine.gameMap[playerArmy.y][playerArmy.x].exploredByAI, false);

    // 1. With fairFog=true and unexplored player assets, AI Bomber must NOT target hidden city/army
    const fogPlan = engine.aiController.executeTurn(engine, AI_ID);
    const bomberCmdHidden = fogPlan.moveCommands.find(c => c.unitId === aiBomber.id);
    assert.equal(bomberCmdHidden, undefined, 'AI Bomber must not target unexplored player cities or units');

    // 2. With fairFog=false, AI Bomber immediately targets the hidden player asset
    engine.aiController.fairFog = false;
    const omniscientPlan = engine.aiController.executeTurn(engine, AI_ID);
    const bomberCmdOmni = omniscientPlan.moveCommands.find(c => c.unitId === aiBomber.id);
    assert.ok(bomberCmdOmni, 'With fairFog=false, AI targets unseen enemy assets');
    assert.ok(
        (bomberCmdOmni.destination.x === playerCity.x && bomberCmdOmni.destination.y === playerCity.y) ||
        (bomberCmdOmni.destination.x === playerArmy.x && bomberCmdOmni.destination.y === playerArmy.y)
    );

    // 3. Re-enable fairFog=true and explore the player city -> AI Bomber now legitimately targets it
    engine.aiController.fairFog = true;
    engine.gameMap[playerCity.y][playerCity.x].exploredByAI = true;
    const scoutedPlan = engine.aiController.executeTurn(engine, AI_ID);
    const bomberCmdScouted = scoutedPlan.moveCommands.find(c => c.unitId === aiBomber.id);
    assert.ok(bomberCmdScouted, 'Once exploredByAI is true, AI Bomber legitimately targets scouted city');
    assert.deepEqual(bomberCmdScouted.destination, { x: playerCity.x, y: playerCity.y });
    assertStateInvariants(engine);
});

test('Carrier AI airbase behavior: keeps naval standoff range, launches/refuels Fighters, and retreats when damaged', () => {
    const grid = makeGrid(20, 12, W);
    // Player coastal island on the left (x=1..3, y=4..6)
    for (let y = 4; y <= 6; y++) {
        for (let x = 1; x <= 3; x++) grid[y][x] = L;
    }
    // AI port island on the right (x=17..18, y=5..6)
    grid[5][17] = L;
    grid[5][18] = L;
    grid[6][17] = L;

    const engine = new GameEngine({ seed: 123 });
    engine.initializeCustomMap(grid);

    const pCity = engine.createCity(2, 5, PLAYER_ID, 'Player Coast');
    const pCoastArmy = engine.createUnit('ARMY', PLAYER_ID, 3, 5);
    const aiPort = engine.createCity(17, 5, AI_ID, 'AI Naval Base');
    assert.equal(aiPort.isPort, true);

    // Explore the ocean and player coastal front for AI
    for (let y = 0; y < 12; y++) {
        for (let x = 0; x < 20; x++) engine.gameMap[y][x].exploredByAI = true;
    }

    // 1. Healthy Carrier too close to enemy (distance 2 at (5,5)) evades to standoff water (>= 4 tiles away) instead of attacking
    const carrier = engine.createUnit('CARRIER', AI_ID, 5, 5);
    const planClose = engine.aiController.executeTurn(engine, AI_ID);
    const closeMove = planClose.moveCommands.find(c => c.unitId === carrier.id);
    assert.ok(closeMove, 'Carrier too close to enemy should reposition to standoff water');
    assert.notDeepEqual(closeMove.destination, { x: pCoastArmy.x, y: pCoastArmy.y }, 'Carrier must NOT charge coastal enemy unit');
    assert.equal(engine.gameMap[closeMove.destination.y][closeMove.destination.x].terrain, W, 'Carrier standoff destination must be water');
    assert.ok(
        engine.getDistance(closeMove.destination.x, closeMove.destination.y, pCoastArmy.x, pCoastArmy.y) >= 4,
        'Carrier standoff tile must be >= 4 tiles from enemy threat'
    );

    // 2. Carrier at standoff range (8,5) carrying a ready Fighter launches it toward the explored front
    engine.moveUnitOnDataLayer(carrier.id, 8, 5);
    const carriedFighter = engine.createUnit('FIGHTER', AI_ID, 8, 5);
    assert.equal(engine.embarkUnit(carriedFighter.id, carrier.id).ok, true);
    carriedFighter.movesRemaining = carriedFighter.maxMoves; // refreshed & ready to launch

    const planLaunch = engine.aiController.executeTurn(engine, AI_ID);
    const unloadCmd = planLaunch.unloadCommands.find(c => c.transportId === carrier.id);
    assert.ok(unloadCmd, 'Carrier at standoff range near explored front should launch carried Fighters');

    // 3. Carrier with an adjacent low-fuel friendly Fighter loads/refuels it and holds station
    engine.processTransportUnload(carrier.id);
    carriedFighter.fuelRemaining = 4;
    carriedFighter.movesRemaining = 10;
    const planRefuel = engine.aiController.executeTurn(engine, AI_ID);
    const loadCmd = planRefuel.loadCommands.find(c => c.transportId === carrier.id);
    assert.ok(loadCmd, 'Carrier should load/refuel nearby low-fuel friendly Fighter');

    // 4. Damaged Carrier retreats toward nearest friendly port city
    carrier.currentStrength = 4;
    carrier.crippled = true;
    const planRetreat = engine.aiController.executeTurn(engine, AI_ID);
    const retreatMove = planRetreat.moveCommands.find(c => c.unitId === carrier.id);
    assert.ok(retreatMove, 'Damaged Carrier should issue retreat move');
    assert.deepEqual(retreatMove.destination, { x: aiPort.x, y: aiPort.y }, 'Damaged Carrier retreats to nearest friendly port');
    assertStateInvariants(engine);
});
