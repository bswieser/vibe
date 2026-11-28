import test from 'node:test';
import assert from 'node:assert/strict';
import {
    TheognyGame,
    HEGEMONY_CITY_TARGET,
    MYTHIC_RELIC_TARGET,
    RELIC_DEFS,
    GOD_DEFS,
    totalCombatUnits
} from '../theogny-engine.js';
import { getHexNeighbors, K_WATER } from '../theogny-map.js';

test('initial 4-faction setup seeds capitals, 6 hidden relics (including Golden Fleece), starting armies, and Zeus at Delphi', () => {
    const game = new TheognyGame({ seed: 480, playerCount: 4 });
    assert.equal(game.factions.length, 4);
    assert.equal(game.round, 1);
    assert.equal(game.activeGod?.id, 'zeus', 'Zeus should preside at start');

    const hiddenRelics = Object.values(game.cities).map(c => c.hiddenRelicId).filter(Boolean);
    assert.equal(hiddenRelics.length, 6, 'Should hide 6 Mythic Relics across neutral cities');
    assert.ok(hiddenRelics.includes('golden_fleece'), 'Golden Fleece must always be seeded');

    const athens = game.getFaction('athens');
    assert.equal(athens.points, 20);
    assert.equal(game.getOwnedCities('athens').length, 1);
    const athensStacks = game.stacks.filter(s => s.ownerId === 'athens');
    assert.ok(athensStacks.length >= 1);

    // No faction starts with a free Regional Control Bonus (every city must conquer territory!)
    for (const f of game.factions) {
        assert.equal(game.getControlledRegions(f.id).length, 0, `${f.name} must start with 0 controlled regions`);
        assert.equal(game.calculateFactionIncome(f.id).net, 5, `${f.name} must start at 5 Pts/turn before conquering`);
    }
});

test('balancedMode option equalizes garrisons, scales province bonuses, and round-trips in Save/Load', () => {
    const bal = new TheognyGame({ seed: 555, playerCount: 4, balancedMode: true });
    assert.equal(bal.balancedMode, true);
    for (const c of Object.values(bal.cities)) {
        if (!c.ownerId) {
            assert.equal(c.garrison.hoplite, 2, 'Balanced mode equalizes neutral hoplite garrisons');
            assert.equal(c.garrison.archer, 1, 'Balanced mode equalizes neutral archer garrisons');
        }
    }
    const saved = bal.serializeState();
    const restored = new TheognyGame({ seed: 1, playerCount: 2, balancedMode: false });
    restored.loadState(saved);
    assert.equal(restored.balancedMode, true, 'Save/Load must preserve balancedMode option');
});

test('city building, unit recruitment, and Point income & upkeep work accurately', () => {
    const game = new TheognyGame({ seed: 101, playerCount: 2 });
    const athens = game.getFaction('athens');
    const cap = athens.capitalHexId;
    athens.points = 40;

    const buildRes = game.buildCityUpgrade('athens', cap, 'agora');
    assert.equal(buildRes.ok, true);
    assert.equal(game.getCity(cap).buildings.agora, true);

    // Cannot build twice in same city on same turn
    assert.equal(game.buildCityUpgrade('athens', cap, 'walls').ok, false);

    // Recruit Hoplites (barracks gives -1 discount -> 2 pts each!)
    const recRes = game.recruitUnit('athens', cap, 'hoplite', 2);
    assert.equal(recRes.ok, true);
    assert.equal(recRes.cost, 4);

    // Income includes Agora (+8 instead of +5)
    const inc = game.calculateFactionIncome('athens');
    assert.ok(inc.gross >= 8);
});

test('Single Presiding God rule replaces previous God and enforces Tile + Regional influence & Petitions', () => {
    const game = new TheognyGame({ seed: 202, playerCount: 2 });
    const athens = game.getFaction('athens');
    const cap = athens.capitalHexId;
    assert.equal(game.activeGod.id, 'zeus');

    // Build Temple so Athens can Petition
    athens.points = 60;
    assert.equal(game.buildCityUpgrade('athens', cap, 'temple').ok, true);
    assert.equal(game.canPetition('athens'), true);

    // Summoning Athena replaces Zeus immediately (strictly 1 active God)
    game.summonGod('athena', cap, 'athens', 2);
    assert.equal(game.activeGod.id, 'athena');
    assert.equal(game.activeGod.hexId, cap);
    assert.equal(game.getCity(cap).buildings.walls, true, 'Athena Tile Influence should grant City Walls');

    // Petitioning Apollo replaces Athena and reveals a hidden Mythic Relic city
    athens.piety = 6; // Guaranteed petition grant
    const pet = game.petitionGod('athens', 'apollo', cap);
    assert.equal(pet.ok, true);
    assert.equal(pet.granted, true);
    assert.equal(game.activeGod.id, 'apollo');
    assert.equal(athens.revealedRelicCities.length, 1, 'Apollo petition should reveal a hidden Relic city');
});

test('stack splitting, movement, combined-arms battle, city capture, and Mythic Relic Victory (Golden Fleece = 2)', () => {
    const game = new TheognyGame({ seed: 303, playerCount: 2 });
    const athens = game.getFaction('athens');
    const cap = athens.capitalHexId;
    const capStack = game.stacks.find(s => s.ownerId === 'athens' && s.hexId === cap);

    // Split 2 Hoplites off into a new stack on an adjacent land hex
    const landNb = getHexNeighbors(game.getCity(cap).col, game.getCity(cap).row).find(n => n.baseType !== K_WATER);
    const splitRes = game.splitStack(capStack.id, { hoplite: 2 }, landNb.hexId);
    assert.equal(splitRes.ok, true);
    const detached = game.getStack(splitRes.stackId);
    assert.equal(detached.hexId, landNb.hexId);
    assert.equal(detached.units.hoplite, 2);

    // Place Golden Fleece + Aegis in a stack and return to Home Capital -> triggers Mythic Quest Victory (2 + 1 = 3)!
    detached.relics.push('golden_fleece', 'aegis_of_athena');
    detached.mpLeft = 6;
    const ret = game.moveOrAttackStack(detached.id, cap);
    assert.equal(ret.ok, true);
    assert.equal(game.gameOver, true);
    assert.equal(game.winnerId, 'athens');
    assert.equal(game.victoryType, 'MYTHIC_RELICS');
    assert.equal(game.getRelicVictoryScore('athens'), MYTHIC_RELIC_TARGET);
});

test('classic Theogny.r Diplomacy Delegations: alliance, hostage, and execution triggers Nemesis wrath', () => {
    const game = new TheognyGame({ seed: 404, playerCount: 2 });
    const sent = game.sendDelegation('athens', 'sparta', 'alliance', 'Stand with Athens!');
    assert.equal(sent.ok, true);
    assert.equal(game.getPendingDelegationsFor('sparta').length, 1);

    const acc = game.respondToDelegation(sent.delegation.id, 'accept_alliance');
    assert.equal(acc.ok, true);
    assert.equal(game.areAllied('athens', 'sparta'), true);

    // Executing an envoy breaks alliance, adds -3 Hubris, and summons Nemesis!
    const sent2 = game.sendDelegation('athens', 'sparta', 'message', 'Pay tribute!');
    game.getFaction('sparta').piety = 0;
    game.respondToDelegation(sent2.delegation.id, 'kill');
    assert.equal(game.areAllied('athens', 'sparta'), false);
    assert.equal(game.getFaction('sparta').piety, -3);
    assert.equal(game.activeGod?.id, 'nemesis', 'Executing envoys at -3 Hubris should draw Nemesis');
});

test('serializeState and loadState cleanly round-trip full campaign state', () => {
    const game = new TheognyGame({ seed: 505, playerCount: 3 });
    game.runAITurn('athens');
    game.runAITurn('sparta');
    const saved = game.serializeState();

    const restored = new TheognyGame({ seed: 1, playerCount: 2 });
    restored.loadState(saved);
    assert.equal(restored.factions.length, 3);
    assert.equal(restored.round, game.round);
    assert.equal(restored.activeGod?.id, game.activeGod?.id);
    assert.equal(restored.stacks.length, game.stacks.length);
});

test('full AI-vs-AI Auto-Play simulation executes multi-round campaigns cleanly to Victory without stalling', () => {
    const game = new TheognyGame({ seed: 777, playerCount: 4, allAI: true, maxTurns: 35 });
    let turnsRun = 0;
    const maxStepCalls = 200;
    while (!game.gameOver && turnsRun < maxStepCalls) {
        game.runAITurn(game.getCurrentFaction().id, { autoEndTurn: true });
        turnsRun++;
    }
    assert.equal(game.gameOver, true, '4-faction AI-vs-AI Auto-Play must reach a decisive Victory');
    assert.ok(game.winnerId, 'Auto-Play must produce a valid winner');
    assert.ok(['MYTHIC_RELICS', 'HEGEMONY', 'CONQUEST', 'TURN_LIMIT'].includes(game.victoryType));
    // Verify active conquest & expansion happened during Auto-Play (not passive stalling!)
    const totalOwnedCities = game.factions.reduce((sum, f) => sum + game.getOwnedCities(f.id).length, 0);
    assert.ok(totalOwnedCities > 6, `Expected AI factions to capture neutral cities during Auto-Play (got ${totalOwnedCities})`);
});
