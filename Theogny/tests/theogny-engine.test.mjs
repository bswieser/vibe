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
import { getHexNeighbors, hexIdToCoord, K_WATER, K_CITY } from '../theogny-map.js';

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
    assert.ok(Object.keys(game.territory).length > 10, 'Marching armies should organically stake countryside territory');
});

test('connected territory production prevents double-counting across adjacent cities and detects severed supply lines', () => {
    const game = new TheognyGame({ seed: 808, playerCount: 2 });
    const athensCity = Object.values(game.cities).find(c => c.name === 'ATHENS');
    const piraeusCity = Object.values(game.cities).find(c => c.name === 'PIRAEUS');
    // Give Athens ownership of BOTH adjacent cities (ATHENS and PIRAEUS)
    piraeusCity.ownerId = 'athens';

    const athensNbs = getHexNeighbors(athensCity.col, athensCity.row).filter(n => n.baseType !== K_WATER && n.baseType !== K_CITY);
    const piraeusNbs = getHexNeighbors(piraeusCity.col, piraeusCity.row).filter(n => n.baseType !== K_WATER && n.baseType !== K_CITY);
    // Find a shared countryside hex touching BOTH Athens and Piraeus
    const shared = athensNbs.find(a => piraeusNbs.some(p => p.hexId === a.hexId));
    assert.ok(shared, 'Expected a shared land hex adjacent to both Athens and Piraeus');

    // Claim the shared hex + 2 more unique land hexes adjacent to Athens (3 unique hexes total)
    const others = athensNbs.filter(n => n.hexId !== shared.hexId).slice(0, 2);
    game.territory[shared.hexId] = 'athens';
    game.territory[others[0].hexId] = 'athens';
    game.territory[others[1].hexId] = 'athens';

    const conn = game.getConnectedTerritory('athens');
    assert.equal(conn.connected.size, 3, 'Shared hex bordering 2 owned cities must NEVER be double-counted');
    assert.equal(conn.disconnected.size, 0);
    const inc = game.calculateFactionIncome('athens');
    assert.equal(inc.territoryIncome, 1, '3 unique connected hexes yield exactly +1 Pt/turn');

    // Now test supply line severing: build a chain h1 -> h2 -> h3 off Athens, then cut h2!
    const h1 = others[0].hexId;
    const h1c = hexIdToCoord(h1);
    const h2 = getHexNeighbors(h1c.col, h1c.row).find(n =>
        n.baseType !== K_WATER && n.baseType !== K_CITY &&
        !athensNbs.some(a => a.hexId === n.hexId) && !piraeusNbs.some(p => p.hexId === n.hexId)
    );
    assert.ok(h2, 'Expected outer neighbor h2');
    const h3 = getHexNeighbors(h2.col, h2.row).find(n =>
        n.baseType !== K_WATER && n.baseType !== K_CITY &&
        n.hexId !== h1 && !athensNbs.some(a => a.hexId === n.hexId) && !piraeusNbs.some(p => p.hexId === n.hexId)
    );
    assert.ok(h3, 'Expected further neighbor h3');

    game.territory[h2.hexId] = 'athens';
    game.territory[h3.hexId] = 'athens';
    assert.equal(game.getConnectedTerritory('athens').connected.size, 5);
    assert.equal(game.getConnectedTerritory('athens').disconnected.size, 0);

    // Enemy raids h2 -> h3 is now severed and stops producing!
    game.territory[h2.hexId] = 'sparta';
    const severed = game.getConnectedTerritory('athens');
    assert.equal(severed.connected.size, 3);
    assert.equal(severed.disconnected.size, 1);
    assert.equal(severed.disconnected.has(h3.hexId), true, 'Severed outer hex must be flagged disconnected');

    // Verify foreign unit entry:
    // 1) Allied unit marching across Athens's planted flag respects it (does NOT steal territory)
    game.alliances.push({ a: 'athens', b: 'sparta', turnsLeft: 5 });
    game.currentFactionIndex = 1; // Sparta's turn
    const spartaStack = game._createStack('sparta', h2.hexId, { horse: 1 }, { mpLeft: 6 });
    const allyMove = game.moveOrAttackStack(spartaStack.id, h1);
    assert.equal(allyMove.ok, true);
    assert.equal(game.territory[h1], 'athens', 'Allied unit must NOT steal an ally\'s planted flag');

    // 2) Hostile foreign unit marching onto an undefended enemy hex immediately flips the flag!
    game.alliances = [];
    const spartaRaider = game._createStack('sparta', h2.hexId, { horse: 1 }, { mpLeft: 6 });
    const hostileMove = game.moveOrAttackStack(spartaRaider.id, h3.hexId);
    assert.equal(hostileMove.ok, true);
    assert.equal(game.territory[h3.hexId], 'sparta', 'Hostile foreign unit entering undefended territory flips it');
});

test('Opening Territory Draft stakes 6 contiguous hexes per faction then transitions cleanly to Round 1 Play', () => {
    const game = new TheognyGame({ seed: 909, playerCount: 4, allAI: true, openingDraft: true, draftTokens: 6, maxTurns: 30 });
    assert.equal(game.phase, 'DRAFT');
    assert.equal(game.draftRemaining.athens, 6);

    // Manually draft 1 hex for Athens
    const firstPick = Array.from(game.getDraftableHexes('athens'))[0];
    assert.ok(firstPick);
    const dRes = game.draftTerritoryHex('athens', firstPick);
    assert.equal(dRes.ok, true);
    assert.equal(game.territory[firstPick], 'athens');
    assert.equal(game.draftRemaining.athens, 5);

    // Auto-complete remaining draft turns via runAITurn
    let guard = 0;
    while (game.phase === 'DRAFT' && guard++ < 60) {
        game.runAITurn(game.getCurrentFaction().id);
    }
    assert.equal(game.phase, 'PLAY', 'Game should transition cleanly from DRAFT to PLAY');
    for (const f of game.factions) {
        const conn = game.getConnectedTerritory(f.id);
        assert.equal(conn.connected.size, 6, `${f.name} should start Round 1 with 6 connected drafted hexes`);
        assert.equal(game.calculateFactionIncome(f.id).territoryIncome, 2, '6 connected hexes = +2 Pts/turn');
    }
});

test('optional Wrath of the Gods punishes an overwhelming runaway leader and respects wrathOfGods: false', () => {
    // 1) Disabled: never triggers even with huge city disparity
    const offGame = new TheognyGame({ seed: 1001, playerCount: 4, wrathOfGods: false });
    offGame.round = 8;
    const neutralsOff = Object.values(offGame.cities).filter(c => !c.ownerId).slice(0, 6);
    for (const c of neutralsOff) c.ownerId = 'sparta';
    assert.equal(offGame._checkWrathOfTheGods(), false);
    assert.equal(offGame.wrathTriggers, 0);

    // 2) Enabled: triggers Wrath of the Gods on runaway Sparta (7 cities vs 1 each)
    const onGame = new TheognyGame({ seed: 1001, playerCount: 4, wrathOfGods: true });
    onGame.round = 8;
    const sparta = onGame.getFaction('sparta');
    sparta.points = 60;
    const neutralsOn = Object.values(onGame.cities).filter(c => !c.ownerId).slice(0, 6);
    for (const c of neutralsOn) c.ownerId = 'sparta';
    const beforeCities = onGame.getOwnedCities('sparta').length;

    const triggered = onGame._checkWrathOfTheGods();
    assert.equal(triggered, true, 'Wrath of the Gods must strike overwhelming runaway leader');
    assert.equal(onGame.wrathTriggers, 1);
    assert.equal(onGame.getOwnedCities('sparta').length, beforeCities - 1, 'A frontier city should revolt back to neutral rebels');
    assert.ok(sparta.points < 60, 'Runaway leader treasury should be drained');
    assert.ok(['nemesis', 'zeus', 'hades', 'thanatos'].includes(onGame.activeGod?.id), 'A wrathful Presiding God should manifest');
    assert.ok(onGame.log.some(l => l.text.includes('WRATH OF THE GODS')));

    // Save/Load preserves wrathOfGods & wrathTriggers
    const saved = onGame.serializeState();
    const restored = new TheognyGame({ seed: 1, playerCount: 2 });
    restored.loadState(saved);
    assert.equal(restored.wrathOfGods, true);
    assert.equal(restored.wrathTriggers, 1);
});
