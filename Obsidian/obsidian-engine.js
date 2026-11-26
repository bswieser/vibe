/**
 * @file Obsidian/obsidian-engine.js
 * @description Pure headless RPG engine for The Obsidian Labyrinth.
 * Covers character creation, Oakhaven tavern, grid dungeon exploration, and turn-based combat.
 * Zero DOM dependencies — safe for Node.js unit tests and browser ES modules.
 */

export const STORAGE_KEY = 'obsidian-labyrinth-v1';

export const ABILITY_SCORES = Object.freeze(['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA']);

export const RACES = Object.freeze({
    HUMAN: Object.freeze({
        name: 'Human',
        bonuses: Object.freeze({ STR: 0, DEX: 0, CON: 0, INT: 0, WIS: 0, CHA: 0 }),
        special: 'Versatile: +1 to any two Ability Scores of choice.',
        hp_bonus_per_level: 1
    }),
    ELF: Object.freeze({
        name: 'Elf',
        bonuses: Object.freeze({ STR: 0, DEX: 2, CON: 0, INT: 0, WIS: 0, CHA: 0 }),
        special: 'Keen Senses, Fey Ancestry. Darkvision.',
        hp_bonus_per_level: 0
    }),
    DWARF: Object.freeze({
        name: 'Dwarf',
        bonuses: Object.freeze({ STR: 0, DEX: 0, CON: 2, INT: 0, WIS: 0, CHA: 0 }),
        special: 'Dwarven Resilience, Stonecunning. Darkvision.',
        hp_bonus_per_level: 2
    }),
    HALFLING: Object.freeze({
        name: 'Halfling',
        bonuses: Object.freeze({ STR: 0, DEX: 2, CON: 0, INT: 0, WIS: 0, CHA: 0 }),
        special: 'Lucky, Brave, Halfling Nimbleness.',
        hp_bonus_per_level: 0
    })
});

export const CLASSES = Object.freeze({
    WARRIOR: Object.freeze({
        name: 'Warrior',
        base_hp: 10,
        base_mp: 2,
        primary_stat: 'STR',
        armor_proficiencies: Object.freeze(['Light', 'Medium', 'Heavy', 'Shields']),
        weapon_proficiencies: Object.freeze(['Simple', 'Martial']),
        starting_gear: Object.freeze(['Short Sword', 'Leather Armor', 'Shield', 'Health Potion']),
        abilities_by_level: Object.freeze({
            1: Object.freeze(['Second Wind (regain 1d10+level HP)'])
        }),
        special_label: 'Second Wind'
    }),
    ROGUE: Object.freeze({
        name: 'Rogue',
        base_hp: 8,
        base_mp: 2,
        primary_stat: 'DEX',
        armor_proficiencies: Object.freeze(['Light']),
        weapon_proficiencies: Object.freeze(['Simple', 'Hand Crossbows', 'Longswords', 'Rapiers', 'Shortswords']),
        starting_gear: Object.freeze(['Short Sword', 'Leather Armor', 'Dagger (x2)', "Thieves' Tools", 'Health Potion']),
        abilities_by_level: Object.freeze({
            1: Object.freeze(['Sneak Attack (extra 1d6+DEX damage)'])
        }),
        special_label: 'Sneak Attack'
    }),
    MAGE: Object.freeze({
        name: 'Mage',
        base_hp: 6,
        base_mp: 5,
        primary_stat: 'INT',
        armor_proficiencies: Object.freeze([]),
        weapon_proficiencies: Object.freeze(['Daggers', 'Darts', 'Slings', 'Quarterstaffs', 'Light Crossbows']),
        starting_gear: Object.freeze(['Quarterstaff', 'Robes', 'Spellbook', 'Health Potion']),
        spells_known_by_level: Object.freeze({
            1: Object.freeze(['Magic Missile', 'Light', 'Ray of Frost'])
        }),
        abilities_by_level: Object.freeze({
            1: Object.freeze(['Spellcasting', 'Arcane Recovery'])
        }),
        special_label: 'Magic Missile'
    }),
    CLERIC: Object.freeze({
        name: 'Cleric',
        base_hp: 8,
        base_mp: 4,
        primary_stat: 'WIS',
        armor_proficiencies: Object.freeze(['Light', 'Medium', 'Shields']),
        weapon_proficiencies: Object.freeze(['Simple']),
        starting_gear: Object.freeze(['Mace', 'Scale Mail', 'Shield', 'Holy Symbol', 'Health Potion']),
        spells_known_by_level: Object.freeze({
            1: Object.freeze(['Cure Light Wounds', 'Guidance', 'Sacred Flame'])
        }),
        abilities_by_level: Object.freeze({
            1: Object.freeze(['Spellcasting', 'Divine Domain (Life)'])
        }),
        special_label: 'Cure / Flame'
    })
});

export const TAVERN_RUMORS = Object.freeze([
    'The Stout Barrel is noisy. You hear rumors of Goblins in the old ruins.',
    'An old miner whispers: "A glowing fountain deep in the east wing mends weary bones."',
    'The barkeep polishes a mug: "The Obsidian Warden guards the northern sanctum. Bring potions!"',
    'A scarred scout mutters: "Check every alcove — ancient chests still hold healing tonics and gold."'
]);

export const DIRECTIONS = Object.freeze([
    Object.freeze({ key: 'N', name: 'North', dx: 0, dy: -1 }),
    Object.freeze({ key: 'E', name: 'East', dx: 1, dy: 0 }),
    Object.freeze({ key: 'S', name: 'South', dx: 0, dy: 1 }),
    Object.freeze({ key: 'W', name: 'West', dx: -1, dy: 0 })
]);

export const ENEMY_TEMPLATES = Object.freeze({
    GOBLIN: Object.freeze({
        key: 'GOBLIN',
        name: 'Goblin Raider',
        max_hp: 9,
        ac: 11,
        atkBonus: 2,
        dmgSides: 4,
        dmgBonus: 1,
        xp: 35,
        gold: 12
    }),
    SKELETON: Object.freeze({
        key: 'SKELETON',
        name: 'Crypt Skeleton',
        max_hp: 12,
        ac: 12,
        atkBonus: 3,
        dmgSides: 6,
        dmgBonus: 1,
        xp: 50,
        gold: 18
    }),
    SHADOW_SLIME: Object.freeze({
        key: 'SHADOW_SLIME',
        name: 'Obsidian Ooze',
        max_hp: 15,
        ac: 10,
        atkBonus: 3,
        dmgSides: 6,
        dmgBonus: 2,
        xp: 60,
        gold: 22
    }),
    OBSIDIAN_WARDEN: Object.freeze({
        key: 'OBSIDIAN_WARDEN',
        name: 'The Obsidian Warden',
        max_hp: 28,
        ac: 13,
        atkBonus: 4,
        dmgSides: 8,
        dmgBonus: 2,
        xp: 150,
        gold: 100
    })
});

// 9x9 Dungeon Map:
// # = Wall, . = Floor, E = Entrance, G = Goblin/Monster, T = Treasure, F = Healing Fountain, B = Boss
export const DEFAULT_DUNGEON_MAP = Object.freeze([
    '#########',
    '#T..B..T#',
    '#.#####.#',
    '#G..#..G#',
    '###.#.###',
    '#T..G..F#',
    '#.#####.#',
    '#...E...#',
    '#########'
]);

export function rollDie(sides, rng = Math.random) {
    return Math.floor(rng() * sides) + 1;
}

export function rollAbilityScore(rng = Math.random) {
    return rollDie(6, rng) + rollDie(6, rng) + rollDie(6, rng);
}

export function rollRawAbilityScores(rng = Math.random) {
    const scores = {};
    for (const stat of ABILITY_SCORES) {
        scores[stat] = rollAbilityScore(rng);
    }
    return scores;
}

export function calculateModifier(score) {
    return Math.floor((score - 10) / 2);
}

/**
 * Applies racial bonuses to raw rolled scores without mutating rawScores.
 */
export function applyRacialBonuses(rawScores, raceKey, humanBonusStats = []) {
    const race = RACES[raceKey];
    if (!race) return { ok: false, error: `Unknown race: ${raceKey}` };

    const scores = {};
    for (const stat of ABILITY_SCORES) {
        const val = Number(rawScores?.[stat]);
        if (!Number.isFinite(val)) {
            return { ok: false, error: 'Please roll stats first!' };
        }
        scores[stat] = val;
    }

    if (raceKey === 'HUMAN') {
        const [stat1, stat2] = humanBonusStats;
        if (!ABILITY_SCORES.includes(stat1) || !ABILITY_SCORES.includes(stat2)) {
            return { ok: false, error: 'Select two valid Human bonus stats.' };
        }
        if (stat1 === stat2) {
            return { ok: false, error: 'Human bonus stats must be different!' };
        }
        scores[stat1] += 1;
        scores[stat2] += 1;
    } else {
        for (const stat of ABILITY_SCORES) {
            scores[stat] += race.bonuses[stat] || 0;
        }
    }

    return { ok: true, scores };
}

export function calculateDerivedStats(finalScores, raceKey, classKey) {
    const race = RACES[raceKey];
    const cls = CLASSES[classKey];
    const conMod = calculateModifier(finalScores.CON);
    const dexMod = calculateModifier(finalScores.DEX);
    const primaryMod = calculateModifier(finalScores[cls.primary_stat]);

    const hp = Math.max(1, cls.base_hp + conMod + race.hp_bonus_per_level);
    const mp = Math.max(1, cls.base_mp + Math.max(0, primaryMod));

    let ac = 10 + dexMod;
    if (cls.starting_gear.includes('Leather Armor')) ac += 2;
    if (cls.starting_gear.includes('Scale Mail')) ac += 4;
    if (cls.starting_gear.includes('Shield')) ac += 2;

    return { hp, mp, ac };
}

export function buildCharacter({ slotIndex = 0, name, raceKey, classKey, rawScores, humanBonusStats = [] }) {
    const race = RACES[raceKey];
    const cls = CLASSES[classKey];
    if (!race) return { ok: false, error: 'Invalid race selected.' };
    if (!cls) return { ok: false, error: 'Invalid class selected.' };

    const bonusResult = applyRacialBonuses(rawScores, raceKey, humanBonusStats);
    if (!bonusResult.ok) return bonusResult;

    const finalScores = bonusResult.scores;
    const { hp, mp, ac } = calculateDerivedStats(finalScores, raceKey, classKey);
    const trimmedName = (typeof name === 'string' && name.trim()) ? name.trim() : `Adventurer ${slotIndex + 1}`;

    return {
        ok: true,
        character: {
            id: `char-${slotIndex + 1}`,
            name: trimmedName,
            race: raceKey,
            class: classKey,
            ability_scores: finalScores,
            hp,
            max_hp: hp,
            mp,
            max_mp: mp,
            ac,
            potions: 1,
            inventory: [...cls.starting_gear],
            spells: cls.spells_known_by_level ? [...cls.spells_known_by_level[1]] : [],
            abilities: cls.abilities_by_level ? [...cls.abilities_by_level[1]] : [],
            level: 1,
            xp: 0,
            defending: false
        }
    };
}

function findEntrance(mapRows) {
    for (let y = 0; y < mapRows.length; y++) {
        const x = mapRows[y].indexOf('E');
        if (x !== -1) return { x, y };
    }
    return { x: 1, y: 1 };
}

export class ObsidianGame {
    constructor(rng = Math.random) {
        this.rng = rng;
        this.reset();
    }

    reset() {
        this.screen = 'character-creation';
        this.party = [];
        this.gold = 25;
        this.rumorIndex = 0;
        this.dungeon = this._createFreshDungeon();
        this.combat = null;
    }

    _createFreshDungeon() {
        const map = [...DEFAULT_DUNGEON_MAP];
        const start = findEntrance(map);
        return {
            map,
            width: map[0].length,
            height: map.length,
            x: start.x,
            y: start.y,
            dirIndex: 0, // Facing North
            visited: [`${start.x},${start.y}`],
            clearedTiles: [],
            bossDefeated: false,
            log: ['You stand at the gaping maw of the Obsidian Labyrinth. Dank air chills your bones.']
        };
    }

    setParty(members) {
        if (!Array.isArray(members) || members.length < 1 || members.length > 4) {
            return { ok: false, error: 'Party must have between 1 and 4 confirmed members.' };
        }
        this.party = members.map(m => ({ ...m, defending: false }));
        this.dungeon = this._createFreshDungeon();
        this.combat = null;
        this.screen = 'town';
        return { ok: true };
    }

    visitTavern() {
        const rumor = TAVERN_RUMORS[this.rumorIndex % TAVERN_RUMORS.length];
        this.rumorIndex++;
        return rumor;
    }

    restAtTavern() {
        for (const member of this.party) {
            member.hp = member.max_hp;
            member.mp = member.max_mp;
            member.defending = false;
        }
        return 'You rest at The Stout Barrel. The party recovers all HP and MP!';
    }

    enterLabyrinth() {
        if (this.party.length === 0) return { ok: false, error: 'Create a party first!' };
        if (this.party.every(m => m.hp <= 0)) {
            this.restAtTavern();
        }
        this.screen = 'dungeon';
        this._pushDungeonLog('You step into the Obsidian Labyrinth. Torches flicker against damp stone.');
        return { ok: true };
    }

    returnToTown() {
        this.combat = null;
        this.screen = 'town';
        return { ok: true };
    }

    _pushDungeonLog(msg) {
        this.dungeon.log.push(msg);
        if (this.dungeon.log.length > 30) {
            this.dungeon.log.shift();
        }
    }

    getTile(x, y) {
        if (y < 0 || y >= this.dungeon.height || x < 0 || x >= this.dungeon.width) return '#';
        return this.dungeon.map[y][x];
    }

    getFacingDirection() {
        return DIRECTIONS[this.dungeon.dirIndex];
    }

    turnLeft() {
        if (this.screen !== 'dungeon') return { ok: false };
        this.dungeon.dirIndex = (this.dungeon.dirIndex + 3) % 4;
        const dir = this.getFacingDirection();
        this._pushDungeonLog(`You turn left to face ${dir.name}.`);
        return { ok: true, dir: dir.name };
    }

    turnRight() {
        if (this.screen !== 'dungeon') return { ok: false };
        this.dungeon.dirIndex = (this.dungeon.dirIndex + 1) % 4;
        const dir = this.getFacingDirection();
        this._pushDungeonLog(`You turn right to face ${dir.name}.`);
        return { ok: true, dir: dir.name };
    }

    moveForward() {
        return this._step(1);
    }

    moveBackward() {
        return this._step(-1);
    }

    _step(sign) {
        if (this.screen !== 'dungeon') return { ok: false, reason: 'not-in-dungeon' };
        const dir = this.getFacingDirection();
        const nx = this.dungeon.x + dir.dx * sign;
        const ny = this.dungeon.y + dir.dy * sign;
        const tile = this.getTile(nx, ny);
        if (tile === '#') {
            this._pushDungeonLog('Solid obsidian blocks your path.');
            return { ok: false, reason: 'wall' };
        }

        this.dungeon.x = nx;
        this.dungeon.y = ny;
        const key = `${nx},${ny}`;
        if (!this.dungeon.visited.includes(key)) {
            this.dungeon.visited.push(key);
        }

        const verb = sign > 0 ? 'advance' : 'step back';
        this._pushDungeonLog(`You ${verb} to (${nx}, ${ny}), facing ${dir.name}.`);

        return this._handleTileEvent(tile, key);
    }

    _handleTileEvent(tile, key) {
        const alreadyCleared = this.dungeon.clearedTiles.includes(key);

        if (tile === 'E') {
            this._pushDungeonLog('Daylight filters from the labyrinth entrance behind you.');
            return { ok: true, event: 'entrance' };
        }

        if (tile === 'T' && !alreadyCleared) {
            this.dungeon.clearedTiles.push(key);
            const foundGold = 15 + rollDie(15, this.rng);
            this.gold += foundGold;
            const recipient = this.party.find(m => m.hp > 0) || this.party[0];
            if (recipient) recipient.potions += 1;
            const msg = `You open a dusty chest! Found ${foundGold} gold and a Health Potion!`;
            this._pushDungeonLog(msg);
            return { ok: true, event: 'treasure', message: msg };
        }

        if (tile === 'F') {
            for (const member of this.party) {
                if (member.hp > 0) {
                    member.hp = member.max_hp;
                    member.mp = member.max_mp;
                }
            }
            const msg = 'You drink from an ancient luminous fountain. Party HP & MP fully restored!';
            this._pushDungeonLog(msg);
            return { ok: true, event: 'fountain', message: msg };
        }

        if (tile === 'G' && !alreadyCleared) {
            const enemyPool = ['GOBLIN', 'SKELETON', 'SHADOW_SLIME'];
            const first = enemyPool[Math.floor(this.rng() * enemyPool.length)];
            const enemies = this.party.length >= 3 ? [first, 'GOBLIN'] : [first];
            this.startCombat(enemies, { isBoss: false, tileKey: key });
            return { ok: true, event: 'combat' };
        }

        if (tile === 'B' && !alreadyCleared) {
            this.startCombat(['OBSIDIAN_WARDEN'], { isBoss: true, tileKey: key });
            return { ok: true, event: 'boss-combat' };
        }

        return { ok: true, event: 'moved' };
    }

    getFirstPersonView() {
        const { x, y, dirIndex } = this.dungeon;
        const fwd = DIRECTIONS[dirIndex];
        const left = DIRECTIONS[(dirIndex + 3) % 4];
        const right = DIRECTIONS[(dirIndex + 1) % 4];

        const aheadTile = this.getTile(x + fwd.dx, y + fwd.dy);
        const aheadTwoTile = this.getTile(x + fwd.dx * 2, y + fwd.dy * 2);
        const leftTile = this.getTile(x + left.dx, y + left.dy);
        const rightTile = this.getTile(x + right.dx, y + right.dy);
        const currentTile = this.getTile(x, y);

        const wallAhead = aheadTile === '#';
        const wallLeft = leftTile === '#';
        const wallRight = rightTile === '#';

        let asciiLines;
        if (wallAhead) {
            asciiLines = [
                '+------------------+',
                '|\\################/|',
                '| \\##############/ |',
                '|  |############|  |',
                '|  |##  WALL  ##|  |',
                '|  |############|  |',
                '| /##############\\ |',
                '|/################\\|',
                '+------------------+'
            ];
        } else {
            const L = wallLeft ? '\\' : ' ';
            const R = wallRight ? '/' : ' ';
            const Lb = wallLeft ? '/' : ' ';
            const Rb = wallRight ? '\\' : ' ';
            const centerLabel = aheadTile === 'B' && !this.dungeon.clearedTiles.includes(`${x + fwd.dx},${y + fwd.dy}`)
                ? 'WARDEN'
                : aheadTile === 'T' && !this.dungeon.clearedTiles.includes(`${x + fwd.dx},${y + fwd.dy}`)
                    ? 'CHEST '
                    : aheadTile === 'F'
                        ? 'SPRING'
                        : aheadTile === 'G' && !this.dungeon.clearedTiles.includes(`${x + fwd.dx},${y + fwd.dy}`)
                            ? 'FOE!  '
                            : aheadTwoTile === '#'
                                ? '......'
                                : ' OPEN ';
            asciiLines = [
                '+------------------+',
                `|${L}   +--------+   ${R}|`,
                `| ${L}  |        |  ${R} |`,
                `|  ${L} | ${centerLabel} | ${R}  |`,
                `|  | |        | |  |`,
                `|  ${Lb} |________| ${Rb}  |`,
                `| ${Lb}              ${Rb} |`,
                `|${Lb}                ${Rb}|`,
                '+------------------+'
            ];
        }

        const exits = [];
        if (!wallAhead) exits.push('Forward');
        if (!wallLeft) exits.push('Left');
        if (!wallRight) exits.push('Right');

        return {
            x,
            y,
            facing: fwd.name,
            currentTile,
            aheadTile,
            leftTile,
            rightTile,
            exits,
            ascii: asciiLines.join('\n')
        };
    }

    startCombat(enemyKeys, { isBoss = false, tileKey = null } = {}) {
        const enemies = enemyKeys.map((key, idx) => {
            const tpl = ENEMY_TEMPLATES[key] || ENEMY_TEMPLATES.GOBLIN;
            return {
                id: `enemy-${idx + 1}`,
                key: tpl.key,
                name: enemyKeys.length > 1 ? `${tpl.name} ${idx + 1}` : tpl.name,
                hp: tpl.max_hp,
                max_hp: tpl.max_hp,
                ac: tpl.ac,
                atkBonus: tpl.atkBonus,
                dmgSides: tpl.dmgSides,
                dmgBonus: tpl.dmgBonus,
                xp: tpl.xp,
                gold: tpl.gold
            };
        });

        for (const m of this.party) m.defending = false;
        const firstLiving = this.party.findIndex(m => m.hp > 0);
        this.combat = {
            enemies,
            activeMemberIndex: firstLiving === -1 ? 0 : firstLiving,
            round: 1,
            isBoss,
            tileKey,
            status: 'ongoing',
            log: [`Encounter! ${enemies.map(e => e.name).join(' and ')} block your path!`]
        };
        this.screen = 'combat';
        return this.combat;
    }

    _pushCombatLog(msg) {
        if (!this.combat) return;
        this.combat.log.push(msg);
        if (this.combat.log.length > 40) this.combat.log.shift();
    }

    getActiveCombatant() {
        if (!this.combat || this.combat.status !== 'ongoing') return null;
        return this.party[this.combat.activeMemberIndex] || null;
    }

    performCombatAction(action) {
        if (this.screen !== 'combat' || !this.combat || this.combat.status !== 'ongoing') {
            return { ok: false, error: 'No active combat.' };
        }

        const actor = this.getActiveCombatant();
        if (!actor || actor.hp <= 0) {
            return { ok: false, error: 'Active adventurer is incapacitated.' };
        }

        const targetEnemy = this.combat.enemies.find(e => e.hp > 0);
        if (!targetEnemy) {
            return this._resolveVictory();
        }

        actor.defending = false;
        const cls = CLASSES[actor.class];
        const primaryMod = calculateModifier(actor.ability_scores[cls.primary_stat]);

        if (action === 'attack') {
            const roll = rollDie(20, this.rng);
            const total = roll + Math.max(0, primaryMod) + 2;
            if (roll === 20 || total >= targetEnemy.ac) {
                const dmg = Math.max(1, rollDie(6, this.rng) + Math.max(0, primaryMod) + (roll === 20 ? 4 : 0));
                targetEnemy.hp = Math.max(0, targetEnemy.hp - dmg);
                this._pushCombatLog(`${actor.name} strikes ${targetEnemy.name} for ${dmg} damage!${roll === 20 ? ' (CRIT!)' : ''}`);
            } else {
                this._pushCombatLog(`${actor.name} swings at ${targetEnemy.name} and misses (${total} vs AC ${targetEnemy.ac}).`);
            }
        } else if (action === 'spell') {
            if (actor.mp <= 0) {
                this._pushCombatLog(`${actor.name} has no MP left!`);
                return { ok: false, error: `${actor.name} has no MP left!` };
            }
            actor.mp -= 1;
            if (actor.class === 'MAGE') {
                const dmg = rollDie(4, this.rng) + rollDie(4, this.rng) + 2 + Math.max(0, primaryMod);
                targetEnemy.hp = Math.max(0, targetEnemy.hp - dmg);
                this._pushCombatLog(`${actor.name} casts Magic Missile at ${targetEnemy.name} for ${dmg} unerring damage!`);
            } else if (actor.class === 'CLERIC') {
                const injured = [...this.party]
                    .filter(m => m.hp > 0 && m.hp < m.max_hp)
                    .sort((a, b) => (a.hp / a.max_hp) - (b.hp / b.max_hp))[0];
                if (injured) {
                    const heal = rollDie(8, this.rng) + Math.max(1, primaryMod + 1);
                    injured.hp = Math.min(injured.max_hp, injured.hp + heal);
                    this._pushCombatLog(`${actor.name} casts Cure Light Wounds on ${injured.name} (+${heal} HP)!`);
                } else {
                    const dmg = rollDie(8, this.rng) + Math.max(0, primaryMod);
                    targetEnemy.hp = Math.max(0, targetEnemy.hp - dmg);
                    this._pushCombatLog(`${actor.name} invokes Sacred Flame on ${targetEnemy.name} for ${dmg} radiant damage!`);
                }
            } else if (actor.class === 'WARRIOR') {
                const heal = rollDie(8, this.rng) + actor.level;
                actor.hp = Math.min(actor.max_hp, actor.hp + heal);
                this._pushCombatLog(`${actor.name} uses Second Wind and recovers ${heal} HP!`);
            } else {
                // Rogue Sneak Attack
                const dmg = rollDie(6, this.rng) + rollDie(6, this.rng) + Math.max(1, primaryMod);
                targetEnemy.hp = Math.max(0, targetEnemy.hp - dmg);
                this._pushCombatLog(`${actor.name} lands a Sneak Attack on ${targetEnemy.name} for ${dmg} damage!`);
            }
        } else if (action === 'item') {
            if (actor.potions <= 0) {
                this._pushCombatLog(`${actor.name} has no Health Potions left!`);
                return { ok: false, error: `${actor.name} has no Health Potions left!` };
            }
            actor.potions -= 1;
            const heal = 8 + rollDie(4, this.rng);
            actor.hp = Math.min(actor.max_hp, actor.hp + heal);
            this._pushCombatLog(`${actor.name} drinks a Health Potion and restores ${heal} HP!`);
        } else if (action === 'defend') {
            actor.defending = true;
            this._pushCombatLog(`${actor.name} raises their guard (+3 AC this round).`);
        } else if (action === 'flee') {
            if (this.combat.isBoss) {
                this._pushCombatLog('There is no escape from The Obsidian Warden!');
                return { ok: false, error: 'Cannot flee from the Boss!' };
            }
            this._pushCombatLog('The party retreats into the shadows of the labyrinth!');
            this.combat = null;
            this.screen = 'dungeon';
            this._pushDungeonLog('You fled safely from battle.');
            return { ok: true, status: 'fled' };
        } else {
            return { ok: false, error: `Unknown combat action: ${action}` };
        }

        // Check victory immediately after hero action
        if (this.combat.enemies.every(e => e.hp <= 0)) {
            return this._resolveVictory();
        }

        // Advance to next living party member, or run enemy turn
        const nextMemberIdx = this._findNextLivingMember(this.combat.activeMemberIndex + 1);
        if (nextMemberIdx !== -1) {
            this.combat.activeMemberIndex = nextMemberIdx;
            return { ok: true, status: 'ongoing' };
        }

        // Enemy Turn
        this._runEnemyTurn();

        if (this.party.every(m => m.hp <= 0)) {
            this.combat.status = 'defeat';
            this._pushCombatLog('Your party has fallen! Retreat to Oakhaven to recover.');
            return { ok: true, status: 'defeat' };
        }

        this.combat.round += 1;
        this.combat.activeMemberIndex = this._findNextLivingMember(0);
        return { ok: true, status: 'ongoing' };
    }

    _findNextLivingMember(startIdx) {
        for (let i = startIdx; i < this.party.length; i++) {
            if (this.party[i].hp > 0) return i;
        }
        return -1;
    }

    _runEnemyTurn() {
        for (const enemy of this.combat.enemies) {
            if (enemy.hp <= 0) continue;
            const livingHeroes = this.party.filter(m => m.hp > 0);
            if (livingHeroes.length === 0) break;

            const target = livingHeroes[Math.floor(this.rng() * livingHeroes.length)];
            const effectiveAc = target.ac + (target.defending ? 3 : 0);
            const roll = rollDie(20, this.rng);
            const total = roll + enemy.atkBonus;

            if (roll === 20 || total >= effectiveAc) {
                const dmg = Math.max(1, rollDie(enemy.dmgSides, this.rng) + enemy.dmgBonus);
                target.hp = Math.max(0, target.hp - dmg);
                this._pushCombatLog(`${enemy.name} hits ${target.name} for ${dmg} damage!${target.hp === 0 ? ` ${target.name} falls!` : ''}`);
            } else {
                this._pushCombatLog(`${enemy.name} attacks ${target.name} but misses!`);
            }
        }
    }

    _resolveVictory() {
        const totalXp = this.combat.enemies.reduce((sum, e) => sum + e.xp, 0);
        const totalGold = this.combat.enemies.reduce((sum, e) => sum + e.gold, 0);
        this.gold += totalGold;

        const xpEach = Math.max(1, Math.floor(totalXp / Math.max(1, this.party.length)));
        for (const member of this.party) {
            if (member.hp > 0) {
                member.xp += xpEach;
                while (member.xp >= member.level * 100) {
                    member.level += 1;
                    const hpGain = 3 + RACES[member.race].hp_bonus_per_level;
                    member.max_hp += hpGain;
                    member.hp = member.max_hp;
                    member.max_mp += 1;
                    member.mp = member.max_mp;
                    this._pushCombatLog(`${member.name} reached Level ${member.level}! (+${hpGain} Max HP, +1 MP)`);
                }
            }
        }

        if (this.combat.tileKey && !this.dungeon.clearedTiles.includes(this.combat.tileKey)) {
            this.dungeon.clearedTiles.push(this.combat.tileKey);
        }
        if (this.combat.isBoss) {
            this.dungeon.bossDefeated = true;
            this._pushCombatLog('VICTORY! The Obsidian Warden shatters! Oakhaven is saved!');
        } else {
            this._pushCombatLog(`Victory! Gained ${xpEach} XP each and ${totalGold} gold.`);
        }
        this.combat.status = 'victory';
        return { ok: true, status: 'victory', xpEach, totalGold, isBoss: this.combat.isBoss };
    }

    finishCombat() {
        if (!this.combat) return;
        const wasDefeat = this.combat.status === 'defeat';
        const wasBoss = this.combat.isBoss && this.combat.status === 'victory';
        this.combat = null;
        if (wasDefeat) {
            this.restAtTavern();
            this.screen = 'town';
        } else {
            this.screen = 'dungeon';
            if (wasBoss) {
                this._pushDungeonLog('The sanctum falls silent. The Obsidian Warden is defeated!');
            }
        }
    }

    serialize() {
        return JSON.stringify({
            screen: this.screen,
            party: this.party,
            gold: this.gold,
            rumorIndex: this.rumorIndex,
            dungeon: this.dungeon,
            combat: this.combat
        });
    }

    static fromJSON(jsonString, rng = Math.random) {
        const game = new ObsidianGame(rng);
        if (typeof jsonString !== 'string' || !jsonString.trim()) return game;
        try {
            const parsed = JSON.parse(jsonString);
            if (!parsed || !Array.isArray(parsed.party) || parsed.party.length === 0) return game;
            game.party = parsed.party;
            game.gold = Number.isFinite(parsed.gold) ? parsed.gold : 25;
            game.rumorIndex = Number.isFinite(parsed.rumorIndex) ? parsed.rumorIndex : 0;
            if (parsed.dungeon && Array.isArray(parsed.dungeon.map)) {
                game.dungeon = parsed.dungeon;
            }
            game.combat = parsed.combat || null;
            game.screen = ['character-creation', 'town', 'dungeon', 'combat'].includes(parsed.screen)
                ? parsed.screen
                : 'town';
            return game;
        } catch {
            return game;
        }
    }
}
