import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    RACES,
    CLASSES,
    ABILITY_SCORES,
    ObsidianGame,
    calculateModifier,
    rollRawAbilityScores,
    applyRacialBonuses,
    calculateDerivedStats,
    buildCharacter
} from '../obsidian-engine.js';

function makeSeededRng(values) {
    let i = 0;
    return () => values[i++ % values.length];
}

describe('Obsidian Engine - Character Creation', () => {
    it('calculates D&D-style ability modifiers accurately', () => {
        assert.equal(calculateModifier(8), -1);
        assert.equal(calculateModifier(10), 0);
        assert.equal(calculateModifier(11), 0);
        assert.equal(calculateModifier(14), 2);
        assert.equal(calculateModifier(18), 4);
    });

    it('rolls raw 3d6 scores for all six abilities within [3, 18]', () => {
        const minScores = rollRawAbilityScores(() => 0);
        const maxScores = rollRawAbilityScores(() => 0.999);
        for (const stat of ABILITY_SCORES) {
            assert.equal(minScores[stat], 3);
            assert.equal(maxScores[stat], 18);
        }
    });

    it('enforces distinct Human bonus stats and applies non-Human racial bonuses cleanly', () => {
        const raw = { STR: 12, DEX: 12, CON: 12, INT: 10, WIS: 10, CHA: 10 };

        const invalidHuman = applyRacialBonuses(raw, 'HUMAN', ['STR', 'STR']);
        assert.equal(invalidHuman.ok, false);

        const validHuman = applyRacialBonuses(raw, 'HUMAN', ['STR', 'CON']);
        assert.equal(validHuman.ok, true);
        assert.equal(validHuman.scores.STR, 13);
        assert.equal(validHuman.scores.CON, 13);
        assert.equal(raw.STR, 12, 'Raw scores must not be mutated');

        const dwarf = applyRacialBonuses(raw, 'DWARF');
        assert.equal(dwarf.ok, true);
        assert.equal(dwarf.scores.CON, 14);
    });

    it('builds complete characters with derived HP, MP, AC, spells, and abilities', () => {
        const raw = { STR: 14, DEX: 12, CON: 14, INT: 14, WIS: 12, CHA: 10 };
        const res = buildCharacter({
            slotIndex: 0,
            name: 'Thorin',
            raceKey: 'DWARF',
            classKey: 'WARRIOR',
            rawScores: raw
        });
        assert.equal(res.ok, true);
        const c = res.character;
        assert.equal(c.name, 'Thorin');
        // Dwarf CON 14+2=16 (+3), Warrior base 10 + 3 + Dwarf 2 = 15 HP
        assert.equal(c.hp, 15);
        assert.equal(c.max_hp, 15);
        // Leather Armor (+2) + Shield (+2) + DEX mod (+1) + 10 = 15 AC
        assert.equal(c.ac, 15);
        assert.ok(c.abilities.length > 0);
        assert.equal(c.potions, 1);

        // Derived HP never drops below 1 even with minimum CON
        const lowStats = calculateDerivedStats({ STR: 3, DEX: 3, CON: 3, INT: 3, WIS: 3, CHA: 3 }, 'ELF', 'MAGE');
        assert.ok(lowStats.hp >= 1);
    });
});

describe('Obsidian Engine - Town, Dungeon & Combat', () => {
    function makeParty() {
        const raw = { STR: 14, DEX: 14, CON: 14, INT: 14, WIS: 14, CHA: 10 };
        const w = buildCharacter({ slotIndex: 0, name: 'Aldric', raceKey: 'HUMAN', classKey: 'WARRIOR', rawScores: raw, humanBonusStats: ['STR', 'CON'] }).character;
        const m = buildCharacter({ slotIndex: 1, name: 'Lyra', raceKey: 'ELF', classKey: 'MAGE', rawScores: raw }).character;
        return [w, m];
    }

    it('transitions from creation -> town -> dungeon, navigates walls & corridors, and updates first-person view', () => {
        const game = new ObsidianGame(makeSeededRng([0.5]));
        assert.equal(game.screen, 'character-creation');

        assert.equal(game.setParty(makeParty()).ok, true);
        assert.equal(game.screen, 'town');
        assert.ok(game.visitTavern().includes('Stout Barrel'));

        game.enterLabyrinth();
        assert.equal(game.screen, 'dungeon');
        assert.equal(game.dungeon.x, 4);
        assert.equal(game.dungeon.y, 7);
        assert.equal(game.getFacingDirection().key, 'N');

        // Directly north of (4,7) is wall '#' at (4,6)
        const hitWall = game.moveForward();
        assert.equal(hitWall.ok, false);
        assert.equal(hitWall.reason, 'wall');

        // Turn right -> East, move forward to (5,7)
        game.turnRight();
        assert.equal(game.getFacingDirection().key, 'E');
        const stepped = game.moveForward();
        assert.equal(stepped.ok, true);
        assert.equal(game.dungeon.x, 5);
        assert.equal(game.dungeon.y, 7);

        const view = game.getFirstPersonView();
        assert.equal(view.facing, 'East');
        assert.ok(view.ascii.includes('+------------------+'));
    });

    it('runs turn-based combat to victory, awards XP/gold, and persists via JSON serialization', () => {
        const game = new ObsidianGame(makeSeededRng([0.9, 0.8, 0.7, 0.2]));
        game.setParty(makeParty());
        game.enterLabyrinth();

        game.startCombat(['GOBLIN'], { isBoss: false, tileKey: '4,5' });
        assert.equal(game.screen, 'combat');
        assert.equal(game.combat.enemies.length, 1);

        // Warrior attacks, Mage casts Magic Missile (guaranteed hit) until victory
        let turns = 0;
        while (game.combat.status === 'ongoing' && turns < 20) {
            const active = game.getActiveCombatant();
            const action = active.class === 'MAGE' && active.mp > 0 ? 'spell' : 'attack';
            const res = game.performCombatAction(action);
            assert.equal(res.ok, true);
            turns++;
        }
        assert.equal(game.combat.status, 'victory');
        assert.ok(game.gold > 25);
        assert.ok(game.dungeon.clearedTiles.includes('4,5'));

        // Serialize and restore
        const saved = game.serialize();
        const restored = ObsidianGame.fromJSON(saved);
        assert.equal(restored.party.length, 2);
        assert.equal(restored.gold, game.gold);

        game.finishCombat();
        assert.equal(game.screen, 'dungeon');
    });

    it('supports defend, potions, fleeing non-bosses, and Tavern full heal', () => {
        const game = new ObsidianGame(makeSeededRng([0.5]));
        game.setParty(makeParty());
        game.party[0].hp = 4;
        game.enterLabyrinth();

        game.startCombat(['GOBLIN']);
        const itemRes = game.performCombatAction('item');
        assert.equal(itemRes.ok, true);
        assert.ok(game.party[0].hp > 4);
        assert.equal(game.party[0].potions, 0);

        const fleeRes = game.performCombatAction('flee');
        assert.equal(fleeRes.ok, true);
        assert.equal(fleeRes.status, 'fled');
        assert.equal(game.screen, 'dungeon');

        game.returnToTown();
        game.party[0].hp = 1;
        game.restAtTavern();
        assert.equal(game.party[0].hp, game.party[0].max_hp);
    });
});
