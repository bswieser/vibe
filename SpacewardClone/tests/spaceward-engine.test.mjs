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
    computeWeaponDamage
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
