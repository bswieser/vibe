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

console.log(`ALL ${passed} WIZARDS QUEST ENGINE TESTS PASSED.`);
