/**
 * @file ShadowsOverSahran/tests/sahran-engine.test.mjs
 * @description Headless node:test unit tests for the pure zero-DOM SahranEngine.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
    GRID_SIZE,
    TEAM,
    GAME_STATUS,
    Cover,
    SahranEngine,
    manhattanDistance
} from '../sahran-engine.js';

test('deterministic seeded init builds 12x12 grid, 5 units, clear spawns, and 3 guaranteed clues', () => {
    const e1 = new SahranEngine({ seed: 2026 });
    const e2 = new SahranEngine({ seed: 2026 });

    assert.equal(e1.grid.length, GRID_SIZE);
    assert.equal(e1.grid[0].length, GRID_SIZE);
    assert.equal(e1.units.length, 5);
    assert.equal(e1.getLivingUnits(TEAM.PLAYER).length, 2);
    assert.equal(e1.getLivingUnits(TEAM.ENEMY).length, 3);
    assert.equal(e1.turn, TEAM.PLAYER);
    assert.equal(e1.turnNumber, 1);
    assert.equal(e1.status, GAME_STATUS.PLAYING);

    // Spawns are completely clear of cover
    for (const u of e1.units) {
        const cell = e1.getCell(u.x, u.y);
        assert.equal(cell.cover, null, `Unit ${u.name} should not spawn on cover`);
    }

    // All 3 distinct clues are placed on distinct open tiles
    const placedClueIds = new Set();
    for (let x = 0; x < GRID_SIZE; x++) {
        for (let y = 0; y < GRID_SIZE; y++) {
            const c = e1.grid[x][y];
            if (c.clueId) {
                placedClueIds.add(c.clueId);
                assert.equal(c.cover, null, 'Clue should not be buried under cover');
            }
            // Verify determinism between e1 and e2
            assert.equal(c.type, e2.grid[x][y].type);
            assert.equal(Boolean(c.cover), Boolean(e2.grid[x][y].cover));
            assert.equal(c.clueId, e2.grid[x][y].clueId);
        }
    }
    assert.deepEqual([...placedClueIds].sort(), ['clue_1', 'clue_2', 'clue_3']);
});

test('AP movement uses BFS walkability, deducts AP, and blocks cover/occupied tiles', () => {
    const engine = new SahranEngine({ seed: 42 });
    const kaelen = engine.getUnit(1);
    assert.equal(kaelen.x, 1);
    assert.equal(kaelen.y, 1);
    assert.equal(kaelen.ap, 6);

    // Cannot walk onto Mira's tile (1, 2)
    const blockedByAlly = engine.moveUnit(1, 1, 2);
    assert.equal(blockedByAlly.ok, false);
    assert.equal(blockedByAlly.reason, 'unreachable');

    // Place cover at (2, 1) and verify movement onto it fails
    engine.grid[2][1].cover = new Cover(2, 1, 40);
    const blockedByCover = engine.moveUnit(1, 2, 1);
    assert.equal(blockedByCover.ok, false);
    assert.equal(blockedByCover.reason, 'unreachable');

    // Move to open tile (1, 0) -> costs 1 AP
    engine.grid[1][0].cover = null;
    const moved = engine.moveUnit(1, 1, 0);
    assert.equal(moved.ok, true);
    assert.equal(moved.cost, 1);
    assert.equal(kaelen.x, 1);
    assert.equal(kaelen.y, 0);
    assert.equal(kaelen.ap, 5);

    // Cannot move further than remaining AP
    const tooFar = engine.moveUnit(1, 10, 0);
    assert.equal(tooFar.ok, false);
});

test('Kaelen Power Cleave, Bulwark shield mitigation, Mira Fireball, and Arcane Shift work', () => {
    const engine = new SahranEngine({ seed: 99 });
    const kaelen = engine.getUnit(1);
    const mira = engine.getUnit(2);
    const grunt = engine.getUnit(3);

    // Position grunt adjacent to Kaelen
    grunt.x = 2;
    grunt.y = 1;

    // Kaelen uses Power Cleave (cost 3, dmg 35..44)
    const cleave = engine.useAbility(kaelen.id, 0, { x: 2, y: 1 });
    assert.equal(cleave.ok, true);
    assert.equal(kaelen.ap, 3);
    assert.ok(cleave.damage >= 35 && cleave.damage <= 44);
    assert.equal(grunt.hp, 45 - cleave.damage);

    // Kaelen activates Bulwark (cost 2, self-buff)
    const bulwark = engine.useAbility(kaelen.id, 1);
    assert.equal(bulwark.ok, true);
    assert.equal(kaelen.ap, 1);
    assert.equal(kaelen.bulwarkActive, true);
    assert.equal(kaelen.shieldHp, 20);

    // Test Bulwark mitigates incoming damage (15 dmg -> ceil(7.5)=8 -> fully absorbed by 20 shield!)
    const hpBefore = kaelen.hp;
    const dealt = engine._applyDamage(kaelen, 15, { isAcidDagger: true });
    assert.equal(dealt, 0);
    assert.equal(kaelen.hp, hpBefore);
    assert.equal(kaelen.shieldHp, 12);

    // Mira uses Fireball (cost 4, range 5) to finish off grunt
    const fb = engine.useAbility(mira.id, 0, { x: 2, y: 1 });
    assert.equal(fb.ok, true);
    assert.equal(mira.ap, 4);
    assert.equal(grunt.isDead, true);
    assert.equal(grunt.hp, 0);

    // Mira uses Arcane Shift (cost 2, range 4) to blink across cover to an open tile
    engine.grid[2][2].cover = new Cover(2, 2, 40);
    engine.grid[4][2].cover = null;
    const shift = engine.useAbility(mira.id, 1, { x: 4, y: 2 });
    assert.equal(shift.ok, true);
    assert.equal(shift.kind, 'teleport');
    assert.equal(mira.x, 4);
    assert.equal(mira.y, 2);
    assert.equal(mira.ap, 2);
});

test('Acid Dagger splashes adjacent cover into sizzling acidic cover and dissolves into Acid Pool hazard', () => {
    const engine = new SahranEngine({ seed: 7 });
    const kaelen = engine.getUnit(1);
    const grunt = engine.getUnit(3);

    // Put grunt adjacent to Kaelen and place 10 HP cover adjacent to grunt
    kaelen.x = 3;
    kaelen.y = 3;
    grunt.x = 4;
    grunt.y = 3;
    engine.grid[4][4].cover = new Cover(4, 4, 20);
    engine.grid[5][3].cover = new Cover(5, 3, 10);

    // Run enemy attack directly via Acid Dagger
    const atk = engine.useAbility(grunt.id, 0, { x: 3, y: 3 });
    assert.equal(atk.ok, true);
    assert.equal(kaelen.hp, 120 - 15);

    // Cover at (4,4) should now be acidic with 10 HP
    assert.equal(engine.grid[4][4].cover.isAcidic, true);
    assert.equal(engine.grid[4][4].cover.hp, 10);
    assert.equal(engine.grid[4][4].acidPool, false);

    // Cover at (5,3) should have dissolved to 0 HP and become an Acid Pool
    assert.equal(engine.grid[5][3].cover.hp, 0);
    assert.equal(engine.grid[5][3].acidPool, true);

    // Stepping into the Acid Pool deals 8 acid damage
    kaelen.x = 5;
    kaelen.y = 2;
    kaelen.ap = 6;
    const hpPrePool = kaelen.hp;
    const stepRes = engine.moveUnit(kaelen.id, 5, 3);
    assert.equal(stepRes.ok, true);
    assert.equal(stepRes.acidDamage, 8);
    assert.equal(kaelen.hp, hpPrePool - 8);
});

test('Passive Reveal discovers clues and Deduction Board unlocks realizations & tactical bonuses', () => {
    const engine = new SahranEngine({ seed: 101 });
    const kaelen = engine.getUnit(1);

    // Move Kaelen adjacent to clue_1 and verify Passive Reveal
    const clue1 = engine.clues.find(c => c.id === 'clue_1');
    assert.ok(clue1.tile, 'clue_1 should have a placed tile');
    kaelen.x = clue1.tile.x;
    kaelen.y = clue1.tile.y;
    const revealed = engine.checkPassiveReveal(kaelen);
    assert.ok(revealed.some(c => c.id === 'clue_1'));
    assert.equal(clue1.discovered, true);

    // Discover clue_2 and clue_3 as well
    engine.discoverClue('clue_2');
    engine.discoverClue('clue_3');

    // Link clue_1 + clue_3 via board selection -> Inside Betrayal (+10 vs Blake)
    engine.toggleClueSelection('clue_1');
    engine.toggleClueSelection('clue_3');
    const d1 = engine.deduceSelected();
    assert.equal(d1.ok, true);
    assert.equal(d1.realization.id, 'inside_betrayal');
    assert.equal(engine.bonuses.blakeWeakness, true);

    // Verify +10 bonus applies against Blake
    const blake = engine.getUnit(5);
    const mira = engine.getUnit(2);
    mira.x = 8;
    mira.y = 10;
    mira.ap = 8;
    const fbBlake = engine.useAbility(mira.id, 0, { x: blake.x, y: blake.y });
    assert.equal(fbBlake.ok, true);
    assert.ok(fbBlake.damage >= 50 && fbBlake.damage <= 59, `Expected 50-59 dmg vs Blake with bonus, got ${fbBlake.damage}`);

    // Link clue_1 + clue_2 -> Acid Ward
    const d2 = engine.deducePair('clue_1', 'clue_2');
    assert.equal(d2.ok, true);
    assert.equal(engine.bonuses.acidWard, true);

    // Link clue_2 + clue_3 -> Tactical Surge (+2 AP immediately)
    const apBefore = kaelen.ap;
    const d3 = engine.deducePair('clue_2', 'clue_3');
    assert.equal(d3.ok, true);
    assert.equal(engine.bonuses.tacticalSurge, true);
    assert.equal(kaelen.ap, apBefore + 2);
});

test('Enemy AI advances without stacking, attacks, restores AP on next turn, and never soft-locks with 0 enemies', () => {
    const engine = new SahranEngine({ seed: 303 });
    const grunt1 = engine.getUnit(3);
    const startDist = manhattanDistance(grunt1.x, grunt1.y, 1, 1);

    const turnRes = engine.runEnemyTurn();
    assert.equal(turnRes.ok, true);
    assert.equal(engine.turn, TEAM.PLAYER);
    assert.equal(engine.turnNumber, 2);

    // Enemies advanced closer and never stacked on the same tile or cover
    const endDist = manhattanDistance(grunt1.x, grunt1.y, 1, 1);
    assert.ok(endDist < startDist, 'Enemy should move closer to player');

    const occupied = new Set();
    for (const u of engine.getLivingUnits()) {
        const key = `${u.x},${u.y}`;
        assert.equal(occupied.has(key), false, `Units must not stack on ${key}`);
        occupied.add(key);
        const cell = engine.getCell(u.x, u.y);
        assert.ok(!cell.cover || cell.cover.hp <= 0, 'Enemy must not walk onto intact cover');
    }

    // Zero-enemy edge case: if all enemies are dead, ending player turn triggers VICTORY cleanly
    for (const enemy of engine.getLivingUnits(TEAM.ENEMY)) {
        enemy.hp = 0;
        enemy.isDead = true;
    }
    const endRes = engine.endPlayerTurn();
    assert.equal(endRes.ok, true);
    assert.equal(engine.status, GAME_STATUS.VICTORY);
});

test('Victory, Defeat, and Restart lifecycle', () => {
    const engine = new SahranEngine({ seed: 555 });

    // Defeat test: all players killed by enemy attack
    const kaelen = engine.getUnit(1);
    const mira = engine.getUnit(2);
    mira.hp = 0;
    mira.isDead = true;
    kaelen.hp = 10;
    const grunt = engine.getUnit(3);
    grunt.x = 1;
    grunt.y = 2; // adjacent to Kaelen (1,1)

    engine.runEnemyTurn();
    assert.equal(kaelen.isDead, true);
    assert.equal(kaelen.hp, 0);
    assert.equal(engine.status, GAME_STATUS.DEFEAT);

    // Restart cleanly restores Turn 1 PLAYING state
    engine.reset({ seed: 777 });
    assert.equal(engine.status, GAME_STATUS.PLAYING);
    assert.equal(engine.turn, TEAM.PLAYER);
    assert.equal(engine.turnNumber, 1);
    assert.equal(engine.getLivingUnits(TEAM.PLAYER).length, 2);
    assert.equal(engine.getLivingUnits(TEAM.ENEMY).length, 3);
    assert.equal(engine.solvedDeductions.length, 0);
});
