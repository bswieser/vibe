/**
 * @file WizardsQuest/tests/wizardsquest-engine.test.mjs
 * @description Pure Node.js unit tests for WizardsQuestEngine (zero DOM).
 */

import assert from 'node:assert/strict';
import {
    WizardsQuestEngine,
    PHASE,
    MAP_DATA,
    ADJACENCY,
    TREASURE_TYPES,
    SPECIAL_COSTS,
    getAllTerritoryIds,
    getTerritoryMeta,
    isStructureCrossing
} from '../wizardsquest-engine.js';

let passed = 0;
function test(name, fn) {
    fn();
    passed++;
    console.log(`  PASS: ${name}`);
}

console.log('Running WizardsQuest Engine Tests...');

test('Map data has 6 regions, 36 named territories, and 8 castles', () => {
    assert.equal(MAP_DATA.regions.length, 6);
    const terrCount = MAP_DATA.regions.reduce((s, r) => s + r.territories.length, 0);
    assert.equal(terrCount, 36);
    assert.equal(MAP_DATA.castles.length, 8);
    assert.equal(getAllTerritoryIds().length, 44);
    assert.equal(getTerritoryMeta('2,3').name, 'Sheep Meade');
    assert.equal(getTerritoryMeta('1,1').name, 'Lair of the Lizard');
    assert.equal(getTerritoryMeta('6,6').name, 'Brecknock');
});

test('Adjacency graph is 100% symmetric across all 44 nodes', () => {
    const ids = getAllTerritoryIds();
    assert.equal(Object.keys(ADJACENCY).length, 44);
    for (const u of ids) {
        assert.ok(Array.isArray(ADJACENCY[u]) && ADJACENCY[u].length > 0, `Missing adjacency for ${u}`);
        for (const v of ADJACENCY[u]) {
            assert.ok(ADJACENCY[v]?.includes(u), `Asymmetric edge: ${u} -> ${v}`);
        }
    }
    assert.equal(isStructureCrossing('1,2', '1,4'), true);
    assert.equal(isStructureCrossing('3,2', '5,6'), true);
    assert.equal(isStructureCrossing('1,1', '1,2'), false);
});

test('Start game requires at least 2 players', () => {
    const eng = new WizardsQuestEngine({ seed: 42 });
    const bad = eng.startGame([{ name: 'Solo', type: 'human', color: '#3498db' }]);
    assert.equal(bad.ok, false);

    const good = eng.startGame([
        { name: 'Blue', type: 'human', color: '#3498db' },
        { name: 'Red', type: 'ai', color: '#e74c3c' }
    ]);
    assert.equal(good.ok, true);
    assert.equal(eng.phase, PHASE.SETUP_CASTLE);
    assert.equal(eng.players.length, 2);
});

test('Full classic setup transitions cleanly to Turn 1', () => {
    const eng = new WizardsQuestEngine({ seed: 101 });
    eng.startGame([
        { name: 'Blue', type: 'human', color: '#3498db' },
        { name: 'Red', type: 'human', color: '#e74c3c' }
    ]);

    // Claim castles
    assert.equal(eng.handleTerritoryClick('1,1').ok, false, 'Cannot claim non-castle during SETUP_CASTLE');
    assert.equal(eng.handleTerritoryClick('C1').ok, true);
    assert.equal(eng.handleTerritoryClick('C2').ok, true);

    // Orc setup runs automatically, moving to SETUP_PLAYER_CLAIM
    assert.equal(eng.phase, PHASE.SETUP_PLAYER_CLAIM);
    const orcCount = Object.values(eng.territoryState).filter(t => t.owner === 'orc').length;
    assert.equal(orcCount, 6 + 12, '6 remaining castles + 2 territories per 6 regions = 18 orc territories');

    // Auto-finish remaining setup
    eng.autoFinishSetup();
    assert.equal(eng.phase, PHASE.ORC_PHASE);
    assert.equal(eng.hasEmptyTerritories(), false);

    // Verify 6 total hidden treasures (3 per player), never in owner's own land
    let totalTreasures = 0;
    for (const t of Object.values(eng.territoryState)) {
        for (const tr of t.treasures) {
            totalTreasures++;
            assert.notEqual(t.owner, tr.owner, 'Treasure must not start in owner territory');
        }
    }
    assert.equal(totalTreasures, 6);
});

test('Combat die-range scoring accounts for units, hero, sorcerer, terrain, castle, and bridge', () => {
    const eng = new WizardsQuestEngine({ seed: 7 });
    eng.startGame([
        { name: 'Blue', type: 'human', color: '#3498db' },
        { name: 'Red', type: 'human', color: '#e74c3c' }
    ]);
    // 1,2 is plain; 1,4 is plain across bridge from 1,2; 6,1 is mountain; C1 is castle
    eng.setOwner('1,2', 0, 2);
    eng.setOwner('1,4', 1, 2);
    eng.setOwner('6,1', 1, 2);
    eng.setOwner('C1', 1, 2);

    assert.equal(eng.calculateCombatScore('1,2', false), 2);
    eng.territoryState['1,2'].hero = true;
    assert.equal(eng.calculateCombatScore('1,2', false), 3);
    eng.territoryState['1,2'].sorcerer = true;
    assert.equal(eng.calculateCombatScore('1,2', false), 5);

    // Defender across bridge: 2 + 2 = 4
    assert.equal(eng.calculateCombatScore('1,4', true, '1,2'), 4);
    // Defender on mountain: 2 + 1 = 3
    assert.equal(eng.calculateCombatScore('6,1', true, '2,3'), 3);
    // Defender in castle: 2 + 2 = 4
    assert.equal(eng.calculateCombatScore('C1', true, '1,1'), 4);
});

test('Hero and Sorcerer recruitment deducts men and marks territory', () => {
    const eng = new WizardsQuestEngine({ seed: 12 });
    eng.startGame([
        { name: 'Blue', type: 'human', color: '#3498db' },
        { name: 'Red', type: 'human', color: '#e74c3c' }
    ]);
    eng.autoFinishSetup();
    eng.runAllAutoPhases();
    assert.equal(eng.phase, PHASE.PLAYER_TURN);

    const p0 = eng.players[0];
    p0.menAvailable = 6;
    const owned = eng.getPlayerTerritories(0)[0];

    assert.equal(eng.setPlacementMode('hero'), true);
    const resHero = eng.handleTerritoryClick(owned.id);
    assert.equal(resHero.ok, true);
    assert.equal(owned.hero, true);
    assert.equal(p0.menAvailable, 6 - SPECIAL_COSTS.hero);

    assert.equal(eng.setPlacementMode('sorcerer'), true);
    const resSorc = eng.handleTerritoryClick(owned.id);
    assert.equal(resSorc.ok, true);
    assert.equal(owned.sorcerer, true);
    assert.equal(p0.menAvailable, 6 - SPECIAL_COSTS.hero - SPECIAL_COSTS.sorcerer);
});

test('Source territory cannot drop below 1 unit and empty territory captures cleanly', () => {
    const eng = new WizardsQuestEngine({ seed: 99 });
    eng.startGame([
        { name: 'Blue', type: 'human', color: '#3498db' },
        { name: 'Red', type: 'human', color: '#e74c3c' }
    ]);
    eng.autoFinishSetup();
    eng.runAllAutoPhases();
    eng.players[0].menAvailable = 0;

    eng.setOwner('1,1', 0, 2);
    eng.setOwner('1,2', null, 0);

    const moveRes = eng.resolveMove('1,1', '1,2');
    assert.equal(moveRes.ok, true);
    assert.equal(moveRes.action, 'capture_empty');
    assert.equal(eng.territoryState['1,1'].count, 1);
    assert.equal(eng.territoryState['1,2'].owner, 0);
    assert.equal(eng.territoryState['1,2'].count, 1);

    // Attempting to move again with only 1 unit must fail
    const blocked = eng.resolveMove('1,1', '1,2');
    assert.equal(blocked.ok, false);
    assert.equal(eng.territoryState['1,1'].count, 1);
});

test('Recovering all 3 treasures triggers immediate GAME_OVER victory', () => {
    const eng = new WizardsQuestEngine({ seed: 55 });
    eng.startGame([
        { name: 'Blue', type: 'human', color: '#3498db' },
        { name: 'Red', type: 'human', color: '#e74c3c' }
    ]);
    eng.autoFinishSetup();
    eng.runAllAutoPhases();
    eng.players[0].menAvailable = 0;
    eng.players[0].treasuresFound = 2;

    eng.setOwner('1,1', 0, 3);
    eng.setOwner('1,2', null, 0);
    eng.territoryState['1,2'].treasures = [{ type: 'Crown', owner: 0 }];

    eng.resolveMove('1,1', '1,2');
    assert.equal(eng.players[0].treasuresFound, 3);
    assert.equal(eng.phase, PHASE.GAME_OVER);
    assert.equal(eng.winner.player.id, 0);
});

test('AI vs AI simulation advances multiple full turns cleanly without stalling', () => {
    const eng = new WizardsQuestEngine({ seed: 2026 });
    eng.startGame([
        { name: 'AI Blue', type: 'ai', color: '#3498db' },
        { name: 'AI Red', type: 'ai', color: '#e74c3c' }
    ]);

    let steps = 0;
    while (eng.turnCount < 4 && eng.phase !== PHASE.GAME_OVER && steps < 800) {
        if (eng.phase === PHASE.ORC_PHASE || eng.phase === PHASE.DRAGON_PHASE || eng.phase === PHASE.WIZARD_PHASE) {
            eng.stepAutoPhase();
        } else {
            const acted = eng.runAIStep();
            assert.equal(acted, true, `AI stalled at phase ${eng.phase}`);
        }
        steps++;
    }
    assert.ok(eng.turnCount >= 3 || eng.phase === PHASE.GAME_OVER, 'Expected simulation to advance turns or finish');
    for (const t of Object.values(eng.territoryState)) {
        assert.ok(t.count >= 0, `Territory ${t.id} count went negative: ${t.count}`);
    }
});

test('Total extinction (alive.length === 0) ends game cleanly without infinite loop', () => {
    const eng = new WizardsQuestEngine({ seed: 77 });
    eng.startGame([
        { name: 'Blue', type: 'human', color: '#3498db' },
        { name: 'Red', type: 'ai', color: '#e74c3c' }
    ]);
    eng.autoFinishSetup();
    eng.runAllAutoPhases();

    // Wipe out all players (Orcs & Dragon take everything)
    for (const id of getAllTerritoryIds()) {
        eng.setOwner(id, 'orc', 2);
    }

    const ended = eng.checkWinCondition();
    assert.equal(ended, true, 'checkWinCondition should return true on total extinction');
    assert.equal(eng.phase, PHASE.GAME_OVER, 'Phase must transition to GAME_OVER');
    assert.equal(eng.winner, null, 'Winner must be null on total extinction');
    assert.ok(
        eng.logs.some(l => l.text.includes('All kingdoms have fallen to the Orcs and Dragon!')),
        'Expected total-extinction log entry'
    );

    // Calling advanceToNextLivingPlayer must immediately return false and never loop
    assert.equal(eng.advanceToNextLivingPlayer(true), false);
    assert.equal(eng.phase, PHASE.GAME_OVER);
});

test('AI transfers surplus men from safe interior territories toward the frontline', () => {
    const eng = new WizardsQuestEngine({ seed: 303 });
    eng.startGame([
        { name: 'AI Blue', type: 'ai', color: '#3498db' },
        { name: 'Red', type: 'human', color: '#e74c3c' }
    ]);
    eng.autoFinishSetup();
    eng.runAllAutoPhases();

    // Clear board to a clean test topology:
    // 1,1 is only adjacent to 1,2 and C1. Give AI Blue 1,1 (5 men), 1,2 (1 man), C1 (1 man).
    // Give Red 1,3, 1,4, 5,1 (so 1,2 and C1 are frontline borders, while 1,1 is a safe interior).
    for (const id of getAllTerritoryIds()) {
        eng.setOwner(id, 'orc', 2);
    }
    eng.setOwner('1,1', 0, 5);
    eng.setOwner('1,2', 0, 1);
    eng.setOwner('C1', 0, 1);
    eng.setOwner('1,3', 1, 4);
    eng.setOwner('1,4', 1, 4);
    eng.setOwner('5,1', 1, 4);
    eng.currentPlayerIdx = 0;
    eng.phase = PHASE.PLAYER_TURN;
    eng.players[0].menAvailable = 0;

    const acted = eng.runAIStep();
    assert.equal(acted, true);
    assert.equal(eng.territoryState['1,1'].count, 1, 'Interior territory should leave exactly 1 guard behind');
    assert.equal(
        eng.territoryState['1,2'].count + eng.territoryState['C1'].count,
        6,
        'Surplus 4 interior men should transfer to adjacent frontline territory'
    );
});

test('AI recruits Sorcerers when facing tough border castles/Sorcerers and prefers unsearched targets', () => {
    const eng = new WizardsQuestEngine({ seed: 404 });
    eng.startGame([
        { name: 'AI Blue', type: 'ai', color: '#3498db' },
        { name: 'Red', type: 'human', color: '#e74c3c' }
    ]);
    eng.autoFinishSetup();
    eng.runAllAutoPhases();

    for (const id of getAllTerritoryIds()) {
        eng.setOwner(id, 'orc', 2);
    }
    // AI Blue owns 1,2 (adjacent to Castle C1 owned by Red with strong garrison)
    eng.setOwner('1,2', 0, 3);
    eng.setOwner('C1', 1, 3);
    eng.currentPlayerIdx = 0;
    eng.phase = PHASE.PLAYER_TURN;
    eng.players[0].menAvailable = SPECIAL_COSTS.sorcerer + 1;

    const acted = eng.runAIStep();
    assert.equal(acted, true);
    assert.equal(eng.territoryState['1,2'].sorcerer, true, 'AI should recruit a Sorcerer facing an enemy castle');
    assert.equal(eng.players[0].menAvailable, 1);

    // Now test unsearched preference when hunting treasures:
    // 1,2 is adjacent to 1,1 (searched) and 1,3 (unsearched), both empty.
    eng.setOwner('1,2', 0, 4);
    eng.setOwner('1,1', null, 0);
    eng.setOwner('1,3', null, 0);
    eng.setOwner('1,4', 1, 4);
    eng.setOwner('C1', 1, 4);
    eng.players[0].menAvailable = 0;
    eng.players[0].treasuresFound = 0;
    eng.players[0].searchedTerritories = ['1,2', '1,1'];

    const attacked = eng.runAIStep();
    assert.equal(attacked, true);
    assert.equal(eng.territoryState['1,3'].owner, 0, 'AI should prefer unsearched territory 1,3 over already-searched 1,1');
});

test('Batch unit transfers support 1, half, max, and numeric amounts while leaving 1 unit behind', () => {
    const eng = new WizardsQuestEngine({ seed: 505 });
    eng.startGame([
        { name: 'Blue', type: 'human', color: '#3498db' },
        { name: 'Red', type: 'human', color: '#e74c3c' }
    ]);
    eng.autoFinishSetup();
    eng.runAllAutoPhases();
    eng.players[0].menAvailable = 0;

    eng.setOwner('1,1', 0, 7);
    eng.setOwner('1,2', 0, 1);

    // Half of 6 movable = 3
    const halfRes = eng.resolveMove('1,1', '1,2', 'half');
    assert.equal(halfRes.ok, true);
    assert.equal(halfRes.amount, 3);
    assert.equal(eng.territoryState['1,1'].count, 4);
    assert.equal(eng.territoryState['1,2'].count, 4);

    // Max of 3 movable = 3 (leaves 1 behind)
    const maxRes = eng.resolveMove('1,1', '1,2', 'max');
    assert.equal(maxRes.ok, true);
    assert.equal(maxRes.amount, 3);
    assert.equal(eng.territoryState['1,1'].count, 1);
    assert.equal(eng.territoryState['1,2'].count, 7);
});

test('serializeState() and loadState() round-trip full game state cleanly', () => {
    const eng1 = new WizardsQuestEngine({ seed: 808 });
    eng1.startGame([
        { name: 'Blue', type: 'human', color: '#3498db' },
        { name: 'Red', type: 'ai', color: '#e74c3c' }
    ]);
    eng1.autoFinishSetup();
    eng1.runAllAutoPhases();
    eng1.players[0].treasuresFound = 2;
    eng1.players[0].menAvailable = 3;
    eng1.territoryState['C1'].hero = true;
    eng1.territoryState['C1'].sorcerer = true;
    eng1.territoryState['1,2'].treasures = [{ type: 'Ring', owner: 0 }];
    eng1.turnCount = 5;

    const json = JSON.stringify(eng1.serializeState());

    const eng2 = new WizardsQuestEngine();
    const badRes = eng2.loadState('{not valid json');
    assert.equal(badRes.ok, false);

    const loadRes = eng2.loadState(json);
    assert.equal(loadRes.ok, true);
    assert.equal(eng2.phase, eng1.phase);
    assert.equal(eng2.turnCount, 5);
    assert.equal(eng2.players.length, 2);
    assert.equal(eng2.players[0].treasuresFound, 2);
    assert.equal(eng2.players[0].menAvailable, 3);
    assert.equal(eng2.territoryState['C1'].hero, true);
    assert.equal(eng2.territoryState['C1'].sorcerer, true);
    assert.deepEqual(eng2.territoryState['1,2'].treasures, [{ type: 'Ring', owner: 0 }]);
    assert.deepEqual(eng2.serializeState(), eng1.serializeState());
});

console.log(`ALL ${passed} WIZARDS QUEST ENGINE TESTS PASSED.`);
