import test from 'node:test';
import assert from 'node:assert/strict';
import {
    SpacewardGame,
    GALAXY_SIZES,
    MAP_STYLES,
    TECH_TYPES,
    computeHabitability,
    computePlanetIncome,
    calculateDesignCosts,
    computeWeaponDamage,
    getHullHitPoints,
    getHullFireMultiplier
} from '../spaceward-engine.js';

test('galaxy generation supports 1..7 AI opponents, all 4 topologies & sizes, and Fog of War homeworlds', () => {
    for (const style of MAP_STYLES) {
        const g = new SpacewardGame({ seed: 101, galaxySize: 'Small', mapStyle: style, aiCount: 5 });
        assert.equal(g.players.length, 6, `Expected 1 human + 5 AIs in ${style}`);
        assert.equal(g.stars.length, GALAXY_SIZES.Small);
        const human = g.getHumanPlayer();
        assert.equal(human.isHuman, true);
        assert.equal(g.getOwnedStars(human.id).length, 1);
        const home = g.getStar(human.homeStarId);
        assert.equal(home.temperature, 72.0);
        assert.equal(home.gravity, 1.0);
        assert.equal(Object.keys(human.explored).length, 1, 'Only homeworld should be explored Turn 0 (Fog of War)');
    }
});

test('proportional 100% Global Budget Allocator, diminishing returns Terraforming/Mining, overflow & Colony Abandonment', () => {
    const g = new SpacewardGame({ seed: 202, galaxySize: 'Small', aiCount: 1 });
    const p1 = g.getHumanPlayer();
    g.setGlobalBudgetBar(p1.id, 'shipSavings', 40);
    g.setGlobalBudgetBar(p1.id, 'tech', 30);
    const totalPct = p1.budgetAllocation.shipSavings + p1.budgetAllocation.tech +
        Object.values(p1.budgetAllocation.planets).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(totalPct - 100) < 0.2, `Budget sum must remain 100%, got ${totalPct}`);

    // Colonize an unowned arid planet and verify terraforming moves toward 72°F & mining extracts metal
    const target = g.stars.find(s => !s.ownerId);
    target.ownerId = p1.id;
    target.temperature = 140.0;
    target.gravity = 1.05;
    target.metal = 4000;
    target.population = 50;
    target.localSplit = { mining: 50, terraforming: 50 };
    p1.budgetAllocation.planets[target.id] = 40;
    g._normalizeGlobalBudget(p1);

    const startTemp = target.temperature;
    const startMetal = target.metal;
    const startReserve = p1.reserveMetal;
    g.endTurn();

    assert.ok(target.temperature < startTemp, 'Terraforming must move temperature closer to 72°F');
    assert.ok(target.metal < startMetal, 'Mining must deplete planetary metal');
    assert.ok(p1.reserveMetal > startReserve, 'Mined metal must enter global Reserve Metal');

    // Abandon colony cleanly
    const ab = g.abandonColony(p1.id, target.id);
    assert.equal(ab.ok, true);
    assert.equal(target.ownerId, null);
    assert.equal(target.population, 0);
});

test('6-track tech, Miniaturization cost curve, Custom Ship Designer, Prototype fee, Split/Merge & Scrap conservation', () => {
    const g = new SpacewardGame({ seed: 303, galaxySize: 'Small', aiCount: 1 });
    const p1 = g.getHumanPlayer();
    const home = g.getStar(p1.homeStarId);
    p1.techLevels = { range: 5, speed: 4, weapons: 5, shields: 4, mini: 3, radical: 0 };
    p1.shipSavings = 200000;
    p1.reserveMetal = 50000;

    // Miniaturization reduces Fighter metal cost & increases Money cost
    const lowMini = calculateDesignCosts('Fighter', { range: 4, speed: 3, weapons: 4, shields: 4, mini: 0 });
    const highMini = calculateDesignCosts('Fighter', { range: 4, speed: 3, weapons: 4, shields: 4, mini: 3 });
    assert.ok(highMini.metalCost < lowMini.metalCost, 'Higher Mini must reduce Metal cost');
    assert.ok(highMini.moneyCost > lowMini.moneyCost, 'Higher Mini must increase Money cost');

    // Scout gets +2 Range bonus and -1 max Weapons/Shields
    const scoutMax = g.getMaxAllowedStats(p1.id, 'Scout');
    assert.equal(scoutMax.range, 7);
    assert.equal(scoutMax.weapons, 4);
    assert.equal(scoutMax.shields, 3);

    // Create custom Fighter design and build 4 ships -> first build charges Prototype fee
    const des = g.createShipDesign(p1.id, { name: 'Dreadnought', hullClass: 'Fighter', range: 5, speed: 4, weapons: 5, shields: 4, mini: 2 });
    const b1 = g.buildShips(p1.id, home.id, des.id, 4);
    assert.equal(b1.ok, true);
    assert.equal(b1.protoPaid, des.protoFee);
    assert.equal(b1.fleet.count, 4);

    // Split 4 ships into 2 + 2, then merge back to 4
    const sp = g.splitFleet(p1.id, b1.fleet.id, 2);
    assert.equal(sp.ok, true);
    assert.equal(b1.fleet.count, 2);
    assert.equal(sp.newFleet.count, 2);
    const mg = g.mergeStationedFleets(p1.id, home.id, des.id);
    assert.equal(mg.ok, true);
    assert.equal(mg.fleet.count, 4);

    // Scrap fleet over owned homeworld -> 75% metal returned on End Turn
    const expectedRecycle = Math.round(des.metalCost * 4 * 0.75);
    const metalBefore = p1.reserveMetal;
    g.toggleScrapFleet(p1.id, mg.fleet.id);
    g._processScrapping();
    assert.equal(p1.reserveMetal, metalBefore + expectedRecycle, 'Scrapping over owned planet recycles 75% metal');
});

test('multi-round Speed-initiative combat, exponential Weapon-Shield scaling, Planetary Bombardment & Debris metal', () => {
    // Exponential damage check: W8 vs S4 >> W4 vs S8
    assert.ok(computeWeaponDamage(8, 4) > computeWeaponDamage(4, 8) * 30);

    const g = new SpacewardGame({ seed: 404, galaxySize: 'Small', aiCount: 1 });
    const p1 = g.players[0];
    const p2 = g.players[1];
    const enemyHome = g.getStar(p2.homeStarId);
    const startMetal = enemyHome.metal;

    // Clear enemy ships except 1 weak Satellite, send strong Fighter fleet to obliterate defense & bombard colony!
    g.fleets = g.fleets.filter(f => f.ownerId !== p2.id);
    const weakSat = g.createShipDesign(p2.id, { name: 'OldSat', hullClass: 'Satellite', weapons: 1, shields: 1, mini: 0 }, true);
    g._spawnFleet(p2, weakSat, 1, enemyHome);

    p1.techLevels = { range: 6, speed: 5, weapons: 6, shields: 6, mini: 0, radical: 0 };
    const eliteFtr = g.createShipDesign(p1.id, { name: 'Titan', hullClass: 'Fighter', range: 6, speed: 5, weapons: 6, shields: 6, mini: 0 }, true);
    g._spawnFleet(p1, eliteFtr, 6, enemyHome);

    g._resolveStarCombat(enemyHome.id);
    assert.equal(enemyHome.ownerId, null, 'Planetary bombardment must wipe out enemy colony');
    assert.equal(enemyHome.population, 0);
    assert.ok(enemyHome.metal > startMetal, 'Destroyed ship metal debris must fall onto the star');
    assert.equal(enemyHome.battleScar, true);
    assert.ok(g.battles.length >= 1, 'Battle replay record must be stored');

    g._checkVictory();
    assert.equal(g.gameOver, true, 'Eliminating last enemy colony must trigger Galactic Victory');
    assert.equal(g.winnerId, p1.id);
});

test('Diplomacy: mutual Alliance prevents combat & allows shared refueling; betrayal breaks alliance', () => {
    const g = new SpacewardGame({ seed: 505, galaxySize: 'Small', aiCount: 2 });
    const p1 = g.players[0];
    const p2 = g.players[1];
    const p2Home = g.getStar(p2.homeStarId);

    // Form mutual alliance
    g.setLikePlayer(p1.id, p2.id, true);
    g.setLikePlayer(p2.id, p1.id, true);
    assert.equal(g.areAllied(p1.id, p2.id), true);

    // Station p1 Fighter at p2's homeworld -> NO combat & fleet refuels!
    const ftr = g.shipDesigns.find(d => d.ownerId === p1.id && d.hullClass === 'Fighter');
    const flt = g._spawnFleet(p1, ftr, 2, p2Home);
    flt.fuel = 0.5;
    g._resolveStarCombat(p2Home.id);
    assert.equal(p2Home.ownerId, p2.id, 'Allies must NOT fight each other');
    assert.equal(flt.count, 2);

    // Gift money & metal boosts relation
    p1.shipSavings = 20000;
    p1.reserveMetal = 5000;
    const giftRes = g.sendGift(p1.id, p2.id, 5000, 500);
    assert.equal(giftRes.ok, true);
    assert.ok(giftRes.relation > 0);

    // Betray alliance -> distrust recorded & alliance severed
    g.setLikePlayer(p1.id, p2.id, false);
    assert.equal(g.areAllied(p1.id, p2.id), false);
    assert.ok(p2.betrayedBy.includes(p1.id));
});

test('optional Nova anti-snowball calamity & JSON Save/Load full state round-trip', () => {
    const g = new SpacewardGame({ seed: 606, galaxySize: 'Small', aiCount: 2, novaEnabled: true });
    const p1 = g.players[0];
    g.turn = 14;
    // Give p1 6 colonies vs 1 each to trigger Nova
    const extras = g.stars.filter(s => !s.ownerId).slice(0, 5);
    for (const s of extras) { s.ownerId = p1.id; s.population = 400; }
    const hit = g._checkNovaEvent();
    assert.equal(hit, true, 'Nova should strike overwhelming runaway leader');
    assert.equal(g.novaCount, 1);
    assert.equal(g.getOwnedStars(p1.id).length, 5, 'One runaway frontier colony should be scorched by Nova');

    const saved = g.serializeState();
    const restored = new SpacewardGame({ seed: 1, galaxySize: 'Small', aiCount: 1 });
    restored.loadState(saved);
    assert.equal(restored.players.length, 3);
    assert.equal(restored.novaEnabled, true);
    assert.equal(restored.novaCount, 1);
    assert.equal(restored.turn, g.turn);
    assert.equal(restored.stars.length, g.stars.length);
});

test('full 4-empire AI-vs-AI Auto-Play simulation expands, researches, fights & progresses cleanly', () => {
    const g = new SpacewardGame({ seed: 777, galaxySize: 'Small', mapStyle: 'Ring', aiCount: 3, allAI: true, aiSkill: 'Smart' });
    for (let t = 0; t < 25 && !g.gameOver; t++) {
        g.endTurn();
    }
    const totalColonies = g.stars.filter(s => s.ownerId !== null).length;
    const maxTech = Math.max(...g.players.map(p => p.techLevels.weapons + p.techLevels.range + p.techLevels.shields));
    assert.ok(totalColonies > 4, `Expected AI empires to colonize new stars (got ${totalColonies})`);
    assert.ok(maxTech > 8, `Expected AI empires to advance tech (max sum ${maxTech})`);
    assert.ok(g.history.length >= 10, 'History graph snapshots should be recorded each turn');
    assert.ok(g.fleets.length > 0 || g.gameOver);
});

test('Rule Set 3.0 vs 5.0: Reusable vs Consumed Colony Ships, 2x Satellite HP, Hull unlocks & Save/Load', () => {
    // v3.0 Classic: Colony Ship is consumed on landing, Satellite = 7 HP, only 4 classic hulls
    const g3 = new SpacewardGame({ seed: 801, galaxySize: 'Small', aiCount: 1, rulesVersion: '3.0' });
    const p3 = g3.getHumanPlayer();
    assert.equal(g3.rulesVersion, '3.0');
    assert.deepEqual(g3.getAvailableHulls(p3.id), ['Colony', 'Satellite', 'Scout', 'Fighter']);
    assert.equal(getHullHitPoints('Satellite', '3.0'), 7);
    assert.equal(getHullHitPoints('Satellite', '5.0'), 14);
    assert.equal(getHullHitPoints('Dreadnought', '5.0'), 400);
    assert.equal(getHullFireMultiplier('Dreadnought'), 25);

    const target3 = g3.stars.find(s => !s.ownerId);
    const colDes3 = g3.shipDesigns.find(d => d.ownerId === p3.id && d.hullClass === 'Colony');
    const colFlt3 = g3._spawnFleet(p3, colDes3, 1, target3);
    g3.endTurn();
    assert.equal(target3.ownerId, p3.id, 'v3.0 Colony Ship must colonize star');
    assert.equal(colFlt3.count, 0, 'v3.0 Colony Ship must be consumed on landing');

    // v5.0 Enhanced: Colony Ship stays in orbit with fuel=0 and refuels next turn!
    const g5 = new SpacewardGame({ seed: 801, galaxySize: 'Small', aiCount: 1, rulesVersion: '5.0' });
    const p5 = g5.getHumanPlayer();
    assert.equal(g5.rulesVersion, '5.0');
    assert.ok(g5.getAvailableHulls(p5.id).includes('Tanker'));
    assert.ok(g5.getAvailableHulls(p5.id).includes('Dreadnought'));
    const target5 = g5.stars.find(s => !s.ownerId);
    const colDes5 = g5.shipDesigns.find(d => d.ownerId === p5.id && d.hullClass === 'Colony');
    const colFlt5 = g5._spawnFleet(p5, colDes5, 1, target5);
    g5.endTurn();
    assert.equal(target5.ownerId, p5.id, 'v5.0 Colony Ship must colonize star');
    assert.equal(colFlt5.count, 1, 'v5.0 Colony Ship must survive colonization');
    assert.equal(colFlt5.fuel, 0, 'v5.0 Colony Ship must drain fuel to 0 after landing');

    // Next turn refueling restores full fuel over the newly founded colony
    g5.endTurn();
    assert.equal(colFlt5.fuel, colDes5.range, 'v5.0 Colony Ship must refuel to full range next turn');

    // Verify rulesVersion serializes cleanly
    const raw = g3.serializeState();
    const copy = new SpacewardGame({ seed: 1, rulesVersion: '5.0' });
    copy.loadState(raw);
    assert.equal(copy.rulesVersion, '3.0');
});

test('v5.0 Tanker mobile refueling, Dreadnought 25x supremacy, Biological 0 Fe & Decoy costs', () => {
    const g = new SpacewardGame({ seed: 802, galaxySize: 'Small', aiCount: 1, rulesVersion: '5.0' });
    const p1 = g.players[0];
    const p2 = g.players[1];
    p1.techLevels = { range: 5, speed: 4, weapons: 5, shields: 5, mini: 1, radical: 1 };
    p2.techLevels = { range: 5, speed: 4, weapons: 5, shields: 5, mini: 1, radical: 0 };

    // Tanker stationed at an unowned star refuels a marooned Fighter!
    const unowned = g.stars.find(s => !s.ownerId);
    const ftrDes = g.shipDesigns.find(d => d.ownerId === p1.id && d.hullClass === 'Fighter');
    const tankDes = g.shipDesigns.find(d => d.ownerId === p1.id && d.hullClass === 'Tanker');
    assert.ok(tankDes, 'v5.0 should include starter Exxon Tanker design');
    const ftrFlt = g._spawnFleet(p1, ftrDes, 2, unowned);
    ftrFlt.fuel = 0.2;
    assert.equal(g.hasRefuelAtStar(p1.id, unowned.id), false);
    g._spawnFleet(p1, tankDes, 1, unowned);
    assert.equal(g.hasRefuelAtStar(p1.id, unowned.id), true, 'Friendly Tanker must provide refuel at unowned star');
    g.endTurn();
    assert.equal(ftrFlt.fuel, ftrDes.range, 'Stranded Fighter must be refueled by Tanker');

    // Dreadnought (25x HP & 25x firepower) crushes 8 equal-tech Fighters cleanly
    const arena = g.stars.find(s => !s.ownerId && s.id !== unowned.id);
    const dnDes = g.createShipDesign(p1.id, { name: 'Yamato', hullClass: 'Dreadnought', range: 4, speed: 3, weapons: 5, shields: 5, mini: 0 });
    const p2FtrDes = g.createShipDesign(p2.id, { name: 'Swarm', hullClass: 'Fighter', range: 4, speed: 3, weapons: 5, shields: 5, mini: 0 });
    const dnFlt = g._spawnFleet(p1, dnDes, 1, arena);
    const swarmFlt = g._spawnFleet(p2, p2FtrDes, 8, arena);
    g._resolveStarCombat(arena.id);
    assert.equal(dnFlt.count, 1, 'Dreadnought must survive 8 equal-tech Fighters');
    assert.equal(swarmFlt.count, 0, 'Dreadnought 25x firepower must destroy equal-tech Fighter pack');

    // Biological (0 Fe, self-refuel) & Decoy (1/4 cost) unlocked via Radical Tech
    p1.unlockedHulls.push('Biological', 'Decoy');
    assert.ok(g.getAvailableHulls(p1.id).includes('Biological'));
    assert.ok(g.getAvailableHulls(p1.id).includes('Decoy'));
    const bioDes = g.createShipDesign(p1.id, { name: 'Leviathan', hullClass: 'Biological', range: 5, speed: 4, weapons: 4, shields: 4, mini: 0 });
    const decDes = g.createShipDesign(p1.id, { name: 'Holo', hullClass: 'Decoy', range: 5, speed: 4, weapons: 1, shields: 1, mini: 0 });
    const refFtr = calculateDesignCosts('Fighter', { range: 5, speed: 4, weapons: 1, shields: 1, mini: 0 }, '5.0');
    assert.equal(bioDes.metalCost, 0, 'Biological hull must require 0 Fe metal');
    assert.ok(decDes.moneyCost < refFtr.moneyCost * 0.4, 'Decoy must be drastically cheaper than real hull');
});

test('Multi-Planet Hop routing & v5.0 Combined Fleet Group synchronized launch with Tanker pit-stop', () => {
    const g = new SpacewardGame({ seed: 803, galaxySize: 'Small', aiCount: 1, rulesVersion: '5.0' });
    const p1 = g.getHumanPlayer();
    const sA = g.getStar(p1.homeStarId);
    // Pick two stars and place them cleanly 2.0 range units apart in a chain A -> B -> C
    const others = g.stars.filter(s => s.id !== sA.id && !s.ownerId);
    const sB = others[0];
    const sC = others[1];
    sB.x = Math.min(g.width - 100, sA.x + 130);
    sB.y = sA.y;
    sC.x = Math.min(g.width - 100, sB.x + 130);
    sC.y = sB.y;
    sB.ownerId = null;
    sC.ownerId = null;

    // Fast Fighter (Range 2.2, Speed 4) + Slow Tanker (Range 4, Speed 2)
    p1.techLevels = { range: 4, speed: 4, weapons: 2, shields: 2, mini: 0, radical: 0 };
    const fastFtr = g.createShipDesign(p1.id, { name: 'Dart', hullClass: 'Fighter', range: 2, speed: 4, weapons: 2, shields: 2, mini: 0 });
    const slowTank = g.createShipDesign(p1.id, { name: 'Oiler', hullClass: 'Tanker', range: 4, speed: 2, weapons: 1, shields: 1, mini: 0 });
    const f1 = g._spawnFleet(p1, fastFtr, 3, sA);
    const f2 = g._spawnFleet(p1, slowTank, 1, sA);

    // Alone, the Range-2 Fighter CANNOT do A -> B -> C (1.91 + 1.91 > 2.0 fuel at unowned B)
    const soloCheck = g.evaluateMultiHopRoute(f1.id, [sB.id, sC.id]);
    assert.equal(soloCheck.valid, false, 'Solo Range-2 Fighter should run out of fuel on 2nd hop from unowned star');

    // As a v5.0 Combined Group WITH the Tanker, both legs are valid & synchronized at Speed 2!
    const grpRes = g.orderGroupRoute(p1.id, [f1.id, f2.id], [sB.id, sC.id]);
    assert.equal(grpRes.ok, true, `Combined group with Tanker should succeed: ${grpRes.reason}`);
    assert.equal(grpRes.groupSpeed, 2, 'Group must synchronize to slowest ship speed');
    assert.equal(grpRes.groupHasTanker, true);
    assert.equal(f1.destinationStarId, sB.id);
    assert.deepEqual(f1.waypoints, [sC.id]);
    assert.equal(f2.destinationStarId, sB.id);
    assert.deepEqual(f2.waypoints, [sC.id]);
    assert.equal(f1.turnsRemaining, f2.turnsRemaining, 'Group ships must arrive on exact same turn');

    // Advance turns until both arrive at sC via sB!
    for (let i = 0; i < 6 && (f1.currentStarId !== sC.id || f2.currentStarId !== sC.id); i++) {
        g.endTurn();
    }
    assert.equal(f1.currentStarId, sC.id, 'Fighter must complete full 2-hop chain to sC');
    assert.equal(f2.currentStarId, sC.id, 'Tanker must arrive alongside Fighter at sC');
});
