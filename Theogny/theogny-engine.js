/**
 * @file Theogny/theogny-engine.js
 * @description Pure zero-DOM strategy game engine & strategic AI / Auto-Play controller
 * for Theogny (Ancient Greece Mythic Strategy — Wizard's Quest x Strategic Conquest).
 * Built on top of theogny-map.js with deterministic seeded PRNG and JSON Save/Load.
 */

import {
    K_WIDTH,
    K_HEIGHT,
    K_WATER,
    K_PLAIN,
    K_TREE,
    K_MOUNTAIN,
    K_CITY,
    TOTAL_HEXES,
    REGION_NAMES,
    REGIONS,
    getAllCities,
    getHexInfo,
    getHexNeighbors,
    getRawTileType,
    getBaseTerrainType,
    hexIdToCoord,
    hexDistance,
    findHexPath
} from './theogny-map.js';

export const HEGEMONY_CITY_TARGET = 12;
export const MYTHIC_RELIC_TARGET = 3;
export const DEFAULT_MAX_TURNS = 40;
export const FIELD_STACK_COMBAT_LIMIT = 12;

export function createSeededRng(seed = 480) {
    let s = (seed >>> 0) || 1;
    return () => {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export const FACTION_PRESETS = Object.freeze([
    { id: 'athens',  name: 'Athens',  capital: 'ATHENS',  flag: 'flag1', color: '#4aa3df' },
    { id: 'sparta',  name: 'Sparta',  capital: 'SPARTA',  flag: 'flag2', color: '#e05555' },
    { id: 'thebes',  name: 'Thebes',  capital: 'THEBES',  flag: 'flag3', color: '#52c47e' },
    { id: 'corinth', name: 'Corinth', capital: 'CORINTH', flag: 'flag4', color: '#e6b85c' },
    { id: 'argos',   name: 'Argos',   capital: 'ARGOS',   flag: 'flag5', color: '#c47be6' },
    { id: 'chalcis', name: 'Chalcis', capital: 'CHALCIS', flag: 'flag6', color: '#4dd0e1' }
]);

export const UNIT_DEFS = Object.freeze({
    hoplite: { id: 'hoplite', name: 'Hoplite', cost: 3,  mp: 3, attack: 3, defense: 4, hp: 2, combat: true,  naval: false, leader: false },
    horse:   { id: 'horse',   name: 'Horse',   cost: 5,  mp: 6, attack: 4, defense: 2, hp: 2, combat: true,  naval: false, leader: false },
    archer:  { id: 'archer',  name: 'Archer',  cost: 4,  mp: 4, attack: 3, defense: 2, hp: 1, combat: true,  naval: false, leader: false },
    boat:    { id: 'boat',    name: 'Boat',    cost: 8,  mp: 7, attack: 4, defense: 3, hp: 3, combat: false, naval: true,  leader: false, capacity: 6 },
    wagon:   { id: 'wagon',   name: 'Wagon',   cost: 6,  mp: 4, attack: 0, defense: 1, hp: 2, combat: false, naval: false, leader: false },
    hero:    { id: 'hero',    name: 'Hero',    cost: 12, mp: 5, attack: 5, defense: 4, hp: 4, combat: false, naval: false, leader: true, maxPerFaction: 2 },
    oracle:  { id: 'oracle',  name: 'Oracle',  cost: 10, mp: 4, attack: 1, defense: 2, hp: 2, combat: false, naval: false, leader: true, maxPerFaction: 2 }
});

export const BUILDING_DEFS = Object.freeze({
    agora:    { id: 'agora',    name: 'Agora',      cost: 12, coastalOnly: false, desc: '+3 Points/turn income from this city.' },
    walls:    { id: 'walls',    name: 'City Walls', cost: 15, coastalOnly: false, desc: '+2 City Defense & halves incoming Archer volley.' },
    barracks: { id: 'barracks', name: 'Barracks',   cost: 12, coastalOnly: false, desc: '-1 troop cost (min 2) & up to 4 recruits/turn.' },
    temple:   { id: 'temple',   name: 'Temple',     cost: 14, coastalOnly: false, desc: '+1 Piety/turn, unlocks Petitions & -20% Petition cost.' },
    shipyard: { id: 'shipyard', name: 'Shipyard',   cost: 14, coastalOnly: true,  desc: 'Boats cost 6 Pts and auto-repair at port.' }
});

export const RELIC_DEFS = Object.freeze({
    golden_fleece:        { id: 'golden_fleece',        name: 'The Golden Fleece',    patron: 'zeus',        victoryWeight: 2, incomeBonus: 8, desc: 'Counts as 2 Relics at Capital! +8 Pts/turn & heals carrier stack.' },
    aegis_of_athena:      { id: 'aegis_of_athena',      name: 'Aegis of Athena',      patron: 'athena',      victoryWeight: 1, incomeBonus: 4, desc: '+2 Defense & blocks enemy Archer volleys and wrathful detriments.' },
    bow_of_apollo:        { id: 'bow_of_apollo',        name: 'Bow of Apollo',        patron: 'apollo',      victoryWeight: 1, incomeBonus: 4, desc: 'Archers fire twice in Opening Volley & 4-hex vision.' },
    winged_sandals:       { id: 'winged_sandals',       name: 'Winged Sandals',       patron: 'hermes',      victoryWeight: 1, incomeBonus: 4, desc: '+3 MP to carrier stack & ignores Forest/Mountain penalties.' },
    trident_of_poseidon:  { id: 'trident_of_poseidon',  name: 'Trident of Poseidon',  patron: 'poseidon',    victoryWeight: 1, incomeBonus: 4, desc: 'All friendly Boats +3 MP & +2 Naval Attack.' },
    helm_of_hades:        { id: 'helm_of_hades',        name: 'Helm of Hades',        patron: 'hades',       victoryWeight: 1, incomeBonus: 4, desc: '+2 ambush Attack when initiating combat.' },
    spear_of_ares:        { id: 'spear_of_ares',        name: 'Spear of Ares',        patron: 'ares',        victoryWeight: 1, incomeBonus: 4, desc: 'Hoplites & Horse gain +2 Attack in melee.' },
    staff_of_aesculapius: { id: 'staff_of_aesculapius', name: 'Staff of Aesculapius', patron: 'aesculapius', victoryWeight: 1, incomeBonus: 4, desc: 'Restores 50% of fallen friendly troops after battle.' }
});

export const GOD_DEFS = Object.freeze({
    zeus:        { id: 'zeus',        name: 'Zeus',        nature: 'supreme',  petitionCost: 18, tileDesc: 'Thunderbolt (-2 hostile units) / +6 Capital Pts',   regionDesc: '+2 Pts/city; Hubris suffers -1 Atk' },
    nemesis:     { id: 'nemesis',     name: 'Nemesis',     nature: 'wrath',    petitionCost: 12, tileDesc: 'Drains -10 Pts & strikes Hubristic stack',          regionDesc: 'Leading faction suffers -1 Atk & -2 city income' },
    ares:        { id: 'ares',        name: 'Ares',        nature: 'wrath',    petitionCost: 14, tileDesc: 'Stack gains +3 Atk / +1 casualty',                  regionDesc: 'All battles deal +1 extra casualty' },
    hera:        { id: 'hera',        name: 'Hera',        nature: 'blessing', petitionCost: 12, tileDesc: 'Doubles City income (+6 Pts) & loyalty',            regionDesc: 'Allied stacks +1 Def; oath-breakers lose 50% income' },
    artemis:     { id: 'artemis',     name: 'Artemis',     nature: 'blessing', petitionCost: 10, tileDesc: '+2 veteran Archers on friendly hex',                regionDesc: 'Forests cost 1 MP for Archers; blocks hostile Horse' },
    apollo:      { id: 'apollo',      name: 'Apollo',      nature: 'blessing', petitionCost: 12, tileDesc: 'Reveals exact City holding a hidden Mythic Relic',  regionDesc: 'Lifts Fog across region; Archers +1 Volley' },
    aphrodite:   { id: 'aphrodite',   name: 'Aphrodite',   nature: 'peace',    petitionCost: 14, tileDesc: 'Enchanted Ground (no combat on hex)',               regionDesc: 'Neutral city defenders weaken; peaceful aura' },
    eros:        { id: 'eros',        name: 'Eros',        nature: 'fickle',   petitionCost: 10, tileDesc: 'Target stack loses orders for 1 turn',              regionDesc: 'Wild morale swings (+/-1)' },
    hades:       { id: 'hades',       name: 'Hades',       nature: 'wrath',    petitionCost: 16, tileDesc: 'Rift (-1 unit; raises 3 spectral Hoplites if summoned)', regionDesc: '+1 MP attrition for marching armies' },
    thanatos:    { id: 'thanatos',    name: 'Thanatos',    nature: 'wrath',    petitionCost: 18, tileDesc: 'Reaper slays 25% of troops on hex (Heroes immune)', regionDesc: 'Healing & Wagon recovery disabled' },
    hypnos:      { id: 'hypnos',      name: 'Hypnos',      nature: 'fickle',   petitionCost: 14, tileDesc: 'Puts stack/garrison to sleep (0 MP, -2 Def)',       regionDesc: 'All land stacks suffer -2 MP' },
    morpheus:    { id: 'morpheus',    name: 'Morpheus',    nature: 'fickle',   petitionCost: 10, tileDesc: 'Cloaks stack & blurs enemy intel',                  regionDesc: 'Veil of Dreams shields regional stacks' },
    themis:      { id: 'themis',      name: 'Themis',      nature: 'blessing', petitionCost: 10, tileDesc: 'Clears 3 Hubris, +2 Piety & +10 Pts',               regionDesc: 'High-Piety stacks gain +1 Def' },
    aesculapius: { id: 'aesculapius', name: 'Aesculapius', nature: 'blessing', petitionCost: 10, tileDesc: 'Full heal + 2 Hoplites reinforcement',              regionDesc: 'All friendly stacks recover +1 HP/turn' },
    hermes:      { id: 'hermes',      name: 'Hermes',      nature: 'blessing', petitionCost: 12, tileDesc: '+3 MP & ignores Forest/Mountain penalties',         regionDesc: '+1 MP land stacks; Agoras pay +3 extra Pts' },
    athena:      { id: 'athena',      name: 'Athena',      nature: 'blessing', petitionCost: 15, tileDesc: 'Builds free City Walls or +2 Def/+1 Atk',           regionDesc: 'Region controller armies gain +1 Atk/+1 Def' },
    poseidon:    { id: 'poseidon',    name: 'Poseidon',    nature: 'fickle',   petitionCost: 14, tileDesc: 'Fair Tide (repairs Boat / +3 MP) or Storm (-2 HP)', regionDesc: 'Pious Boats +2 MP; Hubristic -2 MP' },
    hephaestus:  { id: 'hephaestus',  name: 'Hephaestus',  nature: 'blessing', petitionCost: 14, tileDesc: 'Forges permanent Bronze Armor (+1/+1) or Barracks', regionDesc: 'Buildings & troops cost 25% less in region' }
});

const MAJOR_REGIONS = new Set(['ATTICA', 'LACONIA', 'BOEOTIA', 'ARCADIA', 'EUBOEA']);

function emptyCounts() {
    return { hoplite: 0, horse: 0, archer: 0, boat: 0, wagon: 0, hero: 0, oracle: 0 };
}

export function totalCombatUnits(units) {
    return (units.hoplite || 0) + (units.horse || 0) + (units.archer || 0);
}

export function totalAllUnits(units) {
    return (units.hoplite || 0) + (units.horse || 0) + (units.archer || 0) +
        (units.boat || 0) + (units.wagon || 0) + (units.hero || 0) + (units.oracle || 0);
}

export function getDominantSpriteForStack(stack) {
    const u = stack.units;
    if ((u.boat || 0) > 0) return 'boat';
    if ((u.hero || 0) > 0) return 'hero';
    if ((u.oracle || 0) > 0 && totalCombatUnits(u) === 0) return 'oracle';
    if ((u.horse || 0) >= (u.hoplite || 0) && (u.horse || 0) >= (u.archer || 0) && (u.horse || 0) > 0) return 'horse';
    if ((u.archer || 0) > (u.hoplite || 0) && (u.archer || 0) > 0) return 'archer';
    if ((u.hoplite || 0) > 0) return 'hoplite';
    if ((u.wagon || 0) > 0) return 'wagon';
    return 'hoplite';
}

function getEffectiveRegionForHex(hex) {
    if (!hex) return -1;
    if (hex.regionIndex >= 0) return hex.regionIndex;
    if (hex.isCity) {
        for (const n of getHexNeighbors(hex.col, hex.row)) {
            const info = getHexInfo(n.col, n.row);
            if (info && info.regionIndex >= 0) return info.regionIndex;
        }
    }
    return -1;
}

export class TheognyGame {
    constructor(options = {}) {
        this.seed = options.seed ?? 480;
        this.rng = options.rng || createSeededRng(this.seed);
        this.events = [];
        this.nextStackId = 1;
        this.nextDelegationId = 1;
        this.reset(options);
    }

    reset(options = {}) {
        this.seed = options.seed ?? this.seed ?? 480;
        this.rng = options.rng || createSeededRng(this.seed);
        this.events = [];
        this.nextStackId = 1;
        this.nextDelegationId = 1;

        this.fogOfWar = options.fogOfWar ?? true;
        this.balancedMode = Boolean(options.balancedMode ?? false);
        this.wrathOfGods = Boolean(options.wrathOfGods ?? false);
        this.wrathCooldown = 0;
        this.wrathTriggers = 0;
        this.openingDraft = Boolean(options.openingDraft ?? false);
        this.draftTokensPerPlayer = Math.max(0, options.draftTokens ?? 6);
        this.maxTurns = options.maxTurns ?? DEFAULT_MAX_TURNS;
        this.round = 1;
        this.currentFactionIndex = 0;
        this.phase = (this.openingDraft && this.draftTokensPerPlayer > 0) ? 'DRAFT' : 'PLAY';
        this.draftRemaining = {};
        this.territory = {}; // hexId -> factionId for claimed countryside land hexes
        this.gameOver = false;
        this.winnerId = null;
        this.victoryType = null; // 'MYTHIC_RELICS' | 'HEGEMONY' | 'CONQUEST' | 'TURN_LIMIT'
        this.victorySummary = '';

        // Strictly ONE presiding God on the board at a time!
        this.activeGod = null; // { id, hexId, regionIndex, turnsLeft, summonedBy }
        this.pendingPetitions = []; // { factionId, godId, targetHexId }
        this.delegations = []; // { id, fromFactionId, toFactionId, fromCityHexId, toCityHexId, proposal, message, status }
        this.alliances = []; // { a, b, turnsLeft }
        this.hostages = []; // { holderId, victimId, turnsLeft }
        this.log = [];

        // Configure 2-6 factions
        const presetCount = Math.max(2, Math.min(6, options.playerCount ?? (options.factions ? options.factions.length : 4)));
        const factionSpecs = options.factions || FACTION_PRESETS.slice(0, presetCount).map((p, idx) => ({
            ...p,
            isAI: options.allAI ? true : idx > 0
        }));

        const allCities = getAllCities();
        const cityByName = new Map(allCities.map(c => [c.cityName, c]));

        this.factions = factionSpecs.map((spec, idx) => {
            const preset = FACTION_PRESETS[idx % FACTION_PRESETS.length];
            const capCity = cityByName.get(spec.capital || preset.capital) || allCities[idx];
            return {
                id: spec.id || preset.id,
                name: spec.name || preset.name,
                flag: spec.flag || preset.flag,
                color: spec.color || preset.color,
                isAI: Boolean(spec.isAI),
                alive: true,
                capitalHexId: capCity.hexId,
                capitalName: capCity.cityName,
                points: 20,
                piety: 0, // -10 (Hubris) to +10 (Piety)
                securedRelics: [], // Relic IDs returned to Home Capital
                revealedRelicCities: [], // City hexIds revealed by Oracle/Apollo
                petitionedThisTurn: false,
                explored: new Set()
            };
        });

        // Build 23 City-States
        this.cities = {};
        const capitalIds = new Set(this.factions.map(f => f.capitalHexId));
        for (const c of allCities) {
            const neighbors = getHexNeighbors(c.col, c.row);
            const isCoastal = neighbors.some(n => n.baseType === K_WATER);
            const regionIndex = getEffectiveRegionForHex(c);
            const ownerFaction = this.factions.find(f => f.capitalHexId === c.hexId) || null;
            this.cities[c.hexId] = {
                hexId: c.hexId,
                col: c.col,
                row: c.row,
                name: c.cityName,
                regionIndex,
                isCoastal,
                ownerId: ownerFaction ? ownerFaction.id : null,
                buildings: ownerFaction ? { barracks: true } : {},
                recruitsThisTurn: 0,
                builtThisTurn: false,
                searched: Boolean(ownerFaction),
                hiddenRelicId: null,
                garrison: ownerFaction ? emptyCounts() : {
                    hoplite: this.balancedMode ? 2 : (2 + Math.floor(this.rng() * 2)),
                    horse: 0,
                    archer: this.balancedMode ? 1 : (1 + (this.rng() < 0.45 ? 1 : 0)),
                    boat: 0,
                    wagon: 0,
                    hero: 0,
                    oracle: 0
                }
            };
        }

        // Seed 6 hidden Mythic Relics across non-starting cities (always including The Golden Fleece!)
        const neutralCities = allCities.filter(c => !capitalIds.has(c.hexId));
        const shuffledNeutrals = neutralCities.slice();
        for (let i = shuffledNeutrals.length - 1; i > 0; i--) {
            const j = Math.floor(this.rng() * (i + 1));
            [shuffledNeutrals[i], shuffledNeutrals[j]] = [shuffledNeutrals[j], shuffledNeutrals[i]];
        }
        const otherRelics = Object.keys(RELIC_DEFS).filter(r => r !== 'golden_fleece');
        for (let i = otherRelics.length - 1; i > 0; i--) {
            const j = Math.floor(this.rng() * (i + 1));
            [otherRelics[i], otherRelics[j]] = [otherRelics[j], otherRelics[i]];
        }
        const chosenRelics = ['golden_fleece', ...otherRelics.slice(0, 5)];
        if (this.balancedMode && shuffledNeutrals.length >= 6) {
            // Balanced Rules: place Golden Fleece in a contested central city (furthest min-dist fairness)
            // and spread the remaining 5 Relics evenly across North, Central, and South Greece!
            const capCoords = this.factions.map(f => this.cities[f.capitalHexId]);
            const byContested = shuffledNeutrals.slice().sort((a, b) => {
                const distsA = capCoords.map(c => hexDistance(a.col, a.row, c.col, c.row)).sort((x, y) => x - y);
                const distsB = capCoords.map(c => hexDistance(b.col, b.row, c.col, c.row)).sort((x, y) => x - y);
                // Prefer cities equidistant between the closest two factions (low spread, moderate distance)
                const scoreA = (distsA[1] - distsA[0]) + Math.abs(distsA[0] - 9) * 0.5;
                const scoreB = (distsB[1] - distsB[0]) + Math.abs(distsB[0] - 9) * 0.5;
                return scoreA - scoreB;
            });
            const topPool = byContested.slice(0, Math.min(6, byContested.length));
            const fleeceCity = topPool[Math.floor(this.rng() * topPool.length)];
            this.cities[fleeceCity.hexId].hiddenRelicId = 'golden_fleece';
            const remaining = shuffledNeutrals.filter(c => c.hexId !== fleeceCity.hexId);
            // Sort remaining by latitude (row) and pick evenly spaced bands (North / Central / South)
            const north = remaining.filter(c => c.row <= 16);
            const mid = remaining.filter(c => c.row > 16 && c.row <= 26);
            const south = remaining.filter(c => c.row > 26);
            const picks = [];
            for (const band of [north, mid, south, north, mid, south]) {
                if (picks.length >= 5) break;
                const next = band.find(c => !picks.includes(c));
                if (next) picks.push(next);
            }
            for (const c of remaining) {
                if (picks.length >= 5) break;
                if (!picks.includes(c)) picks.push(c);
            }
            for (let i = 0; i < picks.length; i++) {
                this.cities[picks[i].hexId].hiddenRelicId = otherRelics[i];
            }
        } else {
            for (let i = 0; i < chosenRelics.length && i < shuffledNeutrals.length; i++) {
                this.cities[shuffledNeutrals[i].hexId].hiddenRelicId = chosenRelics[i];
            }
        }

        // Spawn starting armies for each faction at their Home Capital
        this.stacks = [];
        for (const f of this.factions) {
            this.draftRemaining[f.id] = this.phase === 'DRAFT' ? this.draftTokensPerPlayer : 0;
            const cap = this.cities[f.capitalHexId];
            this._createStack(f.id, f.capitalHexId, {
                hoplite: 4, horse: 1, archer: 2, hero: 1
            });
            if (cap.isCoastal && !this.balancedMode) {
                const waterNb = getHexNeighbors(cap.col, cap.row).find(n => n.baseType === K_WATER);
                if (waterNb) {
                    this._createStack(f.id, waterNb.hexId, { boat: 1 });
                }
            }
            this._revealAround(f, cap.col, cap.row, 4);
        }

        // Start with Zeus presiding at Delphi (single active God on board!)
        const delphi = cityByName.get('DELPHI');
        if (delphi) {
            this.summonGod('zeus', delphi.hexId, null, 2, true);
        }

        if (this.phase === 'DRAFT') {
            this._addLog(`Opening Territory Draft! Each polis stakes ${this.draftTokensPerPlayer} connected hexes around its Capital before Round 1 begins.`, 'info');
        } else {
            this._addLog(`Round 1 begins! Recover ${MYTHIC_RELIC_TARGET} Mythic Relics to your Capital or control ${HEGEMONY_CITY_TARGET} City-States to win.`);
        }
        this._refreshFactionStacks(this.getCurrentFaction().id);
    }

    _emit(type, payload = {}) {
        this.events.push({ type, ...payload });
        if (this.events.length > 64) this.events.shift();
    }

    drainEvents() {
        const copy = this.events.slice();
        this.events.length = 0;
        return copy;
    }

    _addLog(text, kind = 'info') {
        this.log.unshift({ round: this.round, text, kind });
        if (this.log.length > 80) this.log.length = 80;
    }

    getFaction(factionId) {
        return this.factions.find(f => f.id === factionId) || null;
    }

    getCurrentFaction() {
        return this.factions[this.currentFactionIndex] || this.factions[0];
    }

    getCity(hexId) {
        return this.cities[hexId] || null;
    }

    getStack(stackId) {
        return this.stacks.find(s => s.id === stackId) || null;
    }

    getStacksAtHex(hexId, ownerId = null) {
        return this.stacks.filter(s => s.hexId === hexId && (!ownerId || s.ownerId === ownerId));
    }

    getOwnedCities(factionId) {
        return Object.values(this.cities).filter(c => c.ownerId === factionId);
    }

    // --- Connected Territory & Regional Control (Zero Double-Counting!) ---
    _claimTerritoryHex(factionId, hexId) {
        if (!factionId || !hexId) return false;
        const { col, row } = hexIdToCoord(hexId);
        const raw = getRawTileType(col, row);
        const base = getBaseTerrainType(raw);
        if (base !== K_PLAIN && base !== K_TREE && base !== K_MOUNTAIN) return false;
        const existingOwner = this.territory[hexId];
        if (existingOwner && existingOwner !== factionId && this.areAllied(existingOwner, factionId)) {
            return false; // Allied armies respect each other's planted flags when marching through!
        }
        this.territory[hexId] = factionId;
        return true;
    }

    /**
     * Single unified BFS starting from ALL owned City-States of `factionId`.
     * Every owned city serves as a production basis for territories adjacent/connected to it,
     * and the unified Set guarantees overlapping city neighborhoods are NEVER double-counted.
     */
    getConnectedTerritory(factionId) {
        const connected = new Set();
        const disconnected = new Set();
        const ownedCities = this.getOwnedCities(factionId);
        const citySet = new Set(ownedCities.map(c => c.hexId));
        const visited = new Set(citySet);
        const queue = ownedCities.map(c => c.hexId);

        while (queue.length > 0) {
            const curId = queue.shift();
            const { col, row } = hexIdToCoord(curId);
            for (const nb of getHexNeighbors(col, row)) {
                if (visited.has(nb.hexId)) continue;
                if (this.territory[nb.hexId] === factionId || citySet.has(nb.hexId)) {
                    visited.add(nb.hexId);
                    if (!citySet.has(nb.hexId)) {
                        connected.add(nb.hexId);
                    }
                    queue.push(nb.hexId);
                }
            }
        }

        for (const [hexStr, owner] of Object.entries(this.territory)) {
            if (owner === factionId) {
                const hid = Number(hexStr);
                if (!connected.has(hid)) disconnected.add(hid);
            }
        }
        return { connected, disconnected, totalClaimed: connected.size + disconnected.size };
    }

    getRegionThreshold(regionIndex) {
        if (regionIndex < 0 || regionIndex >= REGIONS.length) return 1;
        return Math.min(12, Math.max(1, Math.ceil(REGIONS[regionIndex].length * 0.25)));
    }

    getRegionProgress(factionId, regionIndex) {
        const regionCities = Object.values(this.cities).filter(c => c.regionIndex === regionIndex);
        const ownedCities = regionCities.filter(c => c.ownerId === factionId).length;
        const neededHexes = this.getRegionThreshold(regionIndex);
        const { connected } = this.getConnectedTerritory(factionId);
        let connectedHexes = 0;
        let claimedHexes = 0;
        for (const hid of REGIONS[regionIndex]) {
            if (this.territory[hid] === factionId) {
                claimedHexes++;
                if (connected.has(hid)) connectedHexes++;
            }
        }
        let controlled = false;
        if (regionCities.length > 0) {
            controlled = ownedCities === regionCities.length && connectedHexes >= neededHexes;
        } else {
            const hexSet = new Set(REGIONS[regionIndex]);
            const garrisoned = this.stacks.some(s => s.ownerId === factionId && hexSet.has(s.hexId));
            controlled = connectedHexes >= neededHexes || (claimedHexes >= neededHexes && garrisoned);
        }
        return { ownedCities, totalCities: regionCities.length, connectedHexes, claimedHexes, neededHexes, controlled };
    }

    getControlledRegions(factionId) {
        const controlled = [];
        const { connected } = this.getConnectedTerritory(factionId);
        for (let r = 0; r < REGION_NAMES.length; r++) {
            const regionCities = Object.values(this.cities).filter(c => c.regionIndex === r);
            const needed = this.getRegionThreshold(r);
            let connInRgn = 0;
            let claimedInRgn = 0;
            for (const hid of REGIONS[r]) {
                if (this.territory[hid] === factionId) {
                    claimedInRgn++;
                    if (connected.has(hid)) connInRgn++;
                }
            }
            if (regionCities.length > 0) {
                if (regionCities.every(c => c.ownerId === factionId) && connInRgn >= needed) {
                    controlled.push(r);
                }
            } else {
                const hexSet = new Set(REGIONS[r]);
                const garrisoned = this.stacks.some(s => s.ownerId === factionId && hexSet.has(s.hexId));
                if (connInRgn >= needed || (claimedInRgn >= needed && garrisoned)) {
                    controlled.push(r);
                }
            }
        }
        return controlled;
    }

    // --- Optional Wizard's Quest Opening Territory Draft ---
    getDraftableHexes(factionId) {
        const out = new Set();
        if (this.phase !== 'DRAFT' || (this.draftRemaining[factionId] || 0) <= 0) return out;
        const seeds = this.getOwnedCities(factionId).map(c => c.hexId);
        for (const [hidStr, owner] of Object.entries(this.territory)) {
            if (owner === factionId) seeds.push(Number(hidStr));
        }
        for (const sid of seeds) {
            const { col, row } = hexIdToCoord(sid);
            for (const nb of getHexNeighbors(col, row)) {
                if (nb.baseType !== K_PLAIN && nb.baseType !== K_TREE && nb.baseType !== K_MOUNTAIN) continue;
                if (this.territory[nb.hexId]) continue; // Must be unclaimed
                out.add(nb.hexId);
            }
        }
        return out;
    }

    draftTerritoryHex(factionId, hexId) {
        if (this.gameOver || this.phase !== 'DRAFT') return { ok: false, reason: 'Not in Opening Draft phase.' };
        if (this.getCurrentFaction().id !== factionId) return { ok: false, reason: 'Not this faction\'s draft turn.' };
        if ((this.draftRemaining[factionId] || 0) <= 0) return { ok: false, reason: 'No draft tokens remaining.' };
        const draftable = this.getDraftableHexes(factionId);
        if (!draftable.has(hexId)) return { ok: false, reason: 'Pick an unclaimed land hex connected to your territory.' };

        this._claimTerritoryHex(factionId, hexId);
        this.draftRemaining[factionId] -= 1;
        const f = this.getFaction(factionId);
        const { col, row } = hexIdToCoord(hexId);
        this._revealAround(f, col, row, 2);
        this._emit('move', { hexId, draft: true });
        this._advanceDraftTurn();
        return { ok: true, hexId, remaining: this.draftRemaining[factionId], phase: this.phase };
    }

    _advanceDraftTurn() {
        const n = this.factions.length;
        for (let step = 1; step <= n; step++) {
            const idx = (this.currentFactionIndex + step) % n;
            const cand = this.factions[idx];
            if (cand.alive && (this.draftRemaining[cand.id] || 0) > 0 && this.getDraftableHexes(cand.id).size > 0) {
                this.currentFactionIndex = idx;
                return;
            }
        }
        // All factions finished drafting! Start Round 1 Play Phase!
        this.phase = 'PLAY';
        this.currentFactionIndex = 0;
        this._refreshFactionStacks(this.getCurrentFaction().id);
        this._addLog(`Opening Territory Draft complete! Round 1 begins — claim lands, unite regions & seek the Relics!`, 'capture');
    }

    autoDraftStepForFaction(factionId) {
        const draftable = Array.from(this.getDraftableHexes(factionId));
        if (!draftable.length) {
            this.draftRemaining[factionId] = 0;
            this._advanceDraftTurn();
            return { ok: false, reason: 'No draftable hexes.' };
        }
        const f = this.getFaction(factionId);
        const cap = this.getCity(f.capitalHexId);
        const capRgn = cap ? cap.regionIndex : -1;
        // Prefer Plains > Forest > Mountain inside home region to unlock Regional Bonus & fast roads
        draftable.sort((a, b) => {
            const ca = hexIdToCoord(a), cb = hexIdToCoord(b);
            const ia = getHexInfo(ca.col, ca.row), ib = getHexInfo(cb.col, cb.row);
            const score = (info) =>
                (info.regionIndex === capRgn ? 20 : 0) +
                (info.baseType === K_PLAIN ? 10 : (info.baseType === K_TREE ? 5 : 1)) -
                hexDistance(info.col, info.row, cap.col, cap.row) * 1.5;
            return score(ib) - score(ia);
        });
        return this.draftTerritoryHex(factionId, draftable[0]);
    }

    getRelicVictoryScore(factionId) {
        const f = this.getFaction(factionId);
        if (!f) return 0;
        return f.securedRelics.reduce((sum, rid) => sum + (RELIC_DEFS[rid]?.victoryWeight || 1), 0);
    }

    areAllied(idA, idB) {
        if (!idA || !idB || idA === idB) return false;
        return this.alliances.some(al =>
            (al.a === idA && al.b === idB) || (al.a === idB && al.b === idA)
        );
    }

    _adjustPiety(faction, delta) {
        if (!faction) return;
        faction.piety = Math.max(-10, Math.min(10, faction.piety + delta));
    }

    _revealAround(faction, col, row, radius = 3) {
        if (!faction) return;
        for (let r = Math.max(0, row - radius); r <= Math.min(K_HEIGHT - 1, row + radius); r++) {
            for (let c = Math.max(0, col - radius); c <= Math.min(K_WIDTH - 1, col + radius); c++) {
                if (hexDistance(col, row, c, r) <= radius) {
                    faction.explored.add(r * K_WIDTH + c + 1);
                }
            }
        }
    }

    _computeStackMaxMp(stack) {
        const u = stack.units;
        const isNaval = (u.boat || 0) > 0;
        let baseMp = Infinity;
        if (isNaval) {
            baseMp = UNIT_DEFS.boat.mp;
            const owner = this.getFaction(stack.ownerId);
            const hasTrident = this._factionHoldsRelic(stack.ownerId, 'trident_of_poseidon');
            if (hasTrident) baseMp += 3;
            if (this.activeGod?.id === 'poseidon') {
                if (owner && owner.piety >= 0) baseMp += 2;
                else baseMp = Math.max(3, baseMp - 2);
            }
            return baseMp;
        }
        for (const key of ['hoplite', 'horse', 'archer', 'wagon', 'hero', 'oracle']) {
            if ((u[key] || 0) > 0) {
                baseMp = Math.min(baseMp, UNIT_DEFS[key].mp);
            }
        }
        if (!Number.isFinite(baseMp)) baseMp = 3;
        if ((u.wagon || 0) > 0) baseMp += 1;
        if (stack.relics.includes('winged_sandals')) baseMp += 3;

        // Presiding God Tile & Regional movement modifiers
        const { col, row } = hexIdToCoord(stack.hexId);
        const rgn = getEffectiveRegionForHex(getHexInfo(col, row));
        if (this.activeGod) {
            if (this.activeGod.id === 'hermes') {
                if (this.activeGod.hexId === stack.hexId) baseMp += 3;
                else if (this.activeGod.regionIndex >= 0 && this.activeGod.regionIndex === rgn) baseMp += 1;
            } else if (this.activeGod.id === 'hypnos') {
                if (this.activeGod.hexId === stack.hexId) baseMp = 0;
                else if (this.activeGod.regionIndex >= 0 && this.activeGod.regionIndex === rgn) baseMp = Math.max(1, baseMp - 2);
            }
        }
        if (stack.asleepTurns > 0) baseMp = 0;
        return Math.max(0, baseMp);
    }

    _createStack(ownerId, hexId, partialUnits = {}, extra = {}) {
        const units = { ...emptyCounts(), ...partialUnits };
        const stack = {
            id: `stk-${this.nextStackId++}`,
            ownerId,
            hexId,
            units,
            carriedUnits: extra.carriedUnits ? { ...emptyCounts(), ...extra.carriedUnits } : emptyCounts(),
            relics: extra.relics ? extra.relics.slice() : [],
            bronzeArmor: Boolean(extra.bronzeArmor),
            asleepTurns: extra.asleepTurns || 0,
            mpLeft: 0,
            maxMp: 3
        };
        stack.maxMp = this._computeStackMaxMp(stack);
        stack.mpLeft = extra.mpLeft ?? stack.maxMp;
        this.stacks.push(stack);
        const f = this.getFaction(ownerId);
        const { col, row } = hexIdToCoord(hexId);
        const vision = (units.oracle || 0) > 0 || stack.relics.includes('bow_of_apollo') ? 4 : 2;
        this._revealAround(f, col, row, vision);
        return stack;
    }

    _cleanupEmptyStacks() {
        this.stacks = this.stacks.filter(s => totalAllUnits(s.units) > 0);
    }

    _factionHoldsRelic(factionId, relicId) {
        const f = this.getFaction(factionId);
        if (!f) return false;
        if (f.securedRelics.includes(relicId)) return true;
        return this.stacks.some(s => s.ownerId === factionId && s.relics.includes(relicId));
    }

    _countFactionLeaders(factionId, leaderKey) {
        let count = 0;
        for (const s of this.stacks) {
            if (s.ownerId === factionId) {
                count += (s.units[leaderKey] || 0) + (s.carriedUnits[leaderKey] || 0);
            }
        }
        return count;
    }

    // --- Single Presiding God System (Tile + Regional Influence!) ---
    summonGod(godId, hexId, summonedBy = null, duration = 2, silent = false) {
        const god = GOD_DEFS[godId];
        if (!god) return false;
        const { col, row } = hexIdToCoord(hexId);
        const info = getHexInfo(col, row);
        if (!info) return false;
        const regionIndex = getEffectiveRegionForHex(info);

        const prev = this.activeGod;
        // Strictly ONE God on the board at a time — previous God departs back to Olympus!
        this.activeGod = {
            id: godId,
            hexId,
            regionIndex,
            turnsLeft: duration,
            summonedBy
        };

        const locName = info.cityName || `Hex #${hexId}`;
        const rgnName = regionIndex >= 0 ? REGION_NAMES[regionIndex] : 'Aegean Sea';
        if (!silent) {
            const replacedText = prev && prev.id !== godId ? ` (${GOD_DEFS[prev.id].name} departs to Olympus)` : '';
            this._addLog(`⚡ ${god.name} descends upon ${locName} (${rgnName})!${replacedText}`, 'god');
            this._emit('god_manifest', { godId, hexId, regionIndex });
        }

        // Apply immediate Tile Influence effect
        this._applyGodTileEffect(godId, hexId, summonedBy);
        return true;
    }

    _applyGodTileEffect(godId, hexId, summonedBy) {
        const city = this.getCity(hexId);
        const stacksHere = this.getStacksAtHex(hexId);
        const summoner = summonedBy ? this.getFaction(summonedBy) : null;

        if (godId === 'zeus') {
            if (city && city.ownerId && city.hexId === this.getFaction(city.ownerId)?.capitalHexId) {
                this.getFaction(city.ownerId).points += 6;
            } else {
                for (const s of stacksHere) {
                    if (s.ownerId === summonedBy || s.relics.includes('aegis_of_athena')) continue;
                    this._inflictDirectStackLosses(s, 2);
                    this._addLog(`Zeus's thunderbolt strikes ${this.getFaction(s.ownerId)?.name}'s army at #${hexId}!`, 'god');
                }
            }
        } else if (godId === 'nemesis') {
            const leader = this._getLeadingFaction();
            if (leader) {
                leader.points = Math.max(0, leader.points - 10);
                this._addLog(`Nemesis humbles ${leader.name} (-10 Points)!`, 'god');
            }
        } else if (godId === 'hera' && city && city.ownerId) {
            this.getFaction(city.ownerId).points += 6;
        } else if (godId === 'artemis' && city && city.ownerId) {
            this._addUnitsToHex(city.ownerId, hexId, { archer: 2 });
        } else if (godId === 'apollo' && summoner) {
            const hiddenCity = Object.values(this.cities).find(c => c.hiddenRelicId && !summoner.revealedRelicCities.includes(c.hexId));
            if (hiddenCity) {
                summoner.revealedRelicCities.push(hiddenCity.hexId);
                this._revealAround(summoner, hiddenCity.col, hiddenCity.row, 4);
                this._addLog(`Apollo reveals a hidden Mythic Relic inside ${hiddenCity.name}!`, 'god');
            }
        } else if (godId === 'aphrodite' && city && !city.ownerId) {
            city.garrison.hoplite = Math.max(0, city.garrison.hoplite - 2);
        } else if (godId === 'eros') {
            for (const s of stacksHere) {
                if (s.ownerId !== summonedBy) s.asleepTurns = Math.max(s.asleepTurns, 1);
            }
        } else if (godId === 'hades') {
            if (summonedBy) {
                this._addUnitsToHex(summonedBy, hexId, { hoplite: 3 });
            } else {
                for (const s of stacksHere) {
                    if (!s.relics.includes('aegis_of_athena')) this._inflictDirectStackLosses(s, 1);
                }
            }
        } else if (godId === 'thanatos') {
            for (const s of stacksHere) {
                if (s.ownerId === summonedBy || s.relics.includes('aegis_of_athena')) continue;
                const loss = Math.max(1, Math.floor(totalCombatUnits(s.units) * 0.25));
                this._inflictDirectStackLosses(s, loss);
            }
        } else if (godId === 'hypnos') {
            for (const s of stacksHere) {
                if (s.ownerId !== summonedBy) s.asleepTurns = Math.max(s.asleepTurns, 1);
            }
        } else if (godId === 'themis' && summoner) {
            this._adjustPiety(summoner, 3);
            summoner.points += 10;
        } else if (godId === 'aesculapius' && summonedBy) {
            this._addUnitsToHex(summonedBy, hexId, { hoplite: 2 });
        } else if (godId === 'athena') {
            if (city && city.ownerId && !city.buildings.walls) {
                city.buildings.walls = true;
                this._addLog(`Athena raises City Walls around ${city.name}!`, 'god');
            }
        } else if (godId === 'hephaestus') {
            for (const s of stacksHere) {
                if (!summonedBy || s.ownerId === summonedBy) s.bronzeArmor = true;
            }
            if (city && city.ownerId && !city.buildings.barracks) {
                city.buildings.barracks = true;
            }
        } else if (godId === 'poseidon') {
            for (const s of stacksHere) {
                if ((s.units.boat || 0) > 0 && summonedBy && s.ownerId !== summonedBy) {
                    s.units.boat = Math.max(0, s.units.boat - 1);
                }
            }
        }

        // Lift regional fog if Apollo presides
        if (godId === 'apollo' && this.activeGod.regionIndex >= 0) {
            for (const f of this.factions) {
                if (!f.alive) continue;
                for (const id of REGIONS[this.activeGod.regionIndex]) f.explored.add(id);
            }
        }
        this._cleanupEmptyStacks();
    }

    _inflictDirectStackLosses(stack, count) {
        let remaining = count;
        for (const key of ['archer', 'hoplite', 'horse']) {
            if (remaining <= 0) break;
            const take = Math.min(stack.units[key] || 0, remaining);
            stack.units[key] = (stack.units[key] || 0) - take;
            remaining -= take;
        }
    }

    _getLeadingFaction() {
        const alive = this.factions.filter(f => f.alive);
        if (!alive.length) return null;
        return alive.slice().sort((a, b) =>
            (this.getOwnedCities(b.id).length - this.getOwnedCities(a.id).length) || (b.points - a.points)
        )[0];
    }

    getPetitionCost(factionId, godId) {
        const god = GOD_DEFS[godId];
        const f = this.getFaction(factionId);
        if (!god || !f) return Infinity;
        let cost = god.petitionCost;
        const hasTemple = this.getOwnedCities(factionId).some(c => c.buildings.temple);
        const hasOracle = this._countFactionLeaders(factionId, 'oracle') > 0;
        if (hasTemple) cost *= 0.8;
        if (hasOracle) cost *= 0.6;
        if (f.piety >= 5) cost *= 0.85;
        if (f.piety < 0) cost *= 1.25;
        return Math.max(5, Math.round(cost));
    }

    canPetition(factionId) {
        const f = this.getFaction(factionId);
        if (!f || !f.alive || f.petitionedThisTurn) return false;
        const hasTemple = this.getOwnedCities(factionId).some(c => c.buildings.temple);
        const hasOracle = this._countFactionLeaders(factionId, 'oracle') > 0;
        return hasTemple || hasOracle;
    }

    petitionGod(factionId, godId, targetHexId) {
        if (this.gameOver || !this.canPetition(factionId)) return { ok: false, reason: 'Requires a Temple or Oracle (once per turn).' };
        const f = this.getFaction(factionId);
        const cost = this.getPetitionCost(factionId, godId);
        if (f.points < cost) return { ok: false, reason: `Needs ${cost} Points.` };
        f.points -= cost;
        f.petitionedThisTurn = true;
        this._adjustPiety(f, 1);

        const successChance = (f.piety >= 5 || this._countFactionLeaders(factionId, 'oracle') > 0) ? 1.0 : 0.85;
        if (this.rng() <= successChance) {
            this.summonGod(godId, targetHexId, factionId, 2, false);
            return { ok: true, granted: true, cost };
        }
        this._addLog(`${f.name}'s petition to ${GOD_DEFS[godId].name} went unanswered.`, 'god');
        return { ok: true, granted: false, cost };
    }

    // --- City Economy, Building & Recruitment ---
    getBuildingCost(cityHexId, buildingId) {
        const b = BUILDING_DEFS[buildingId];
        const city = this.getCity(cityHexId);
        if (!b || !city) return Infinity;
        let cost = b.cost;
        if (this.activeGod?.id === 'hephaestus' && this.activeGod.regionIndex === city.regionIndex) {
            cost = Math.round(cost * 0.75);
        }
        return cost;
    }

    getUnitCost(cityHexId, unitId) {
        const u = UNIT_DEFS[unitId];
        const city = this.getCity(cityHexId);
        if (!u || !city) return Infinity;
        let cost = u.cost;
        if (city.buildings.barracks && u.combat) cost = Math.max(2, cost - 1);
        if (city.buildings.shipyard && unitId === 'boat') cost = 6;
        if (this.activeGod?.id === 'hephaestus' && this.activeGod.regionIndex === city.regionIndex) {
            cost = Math.max(2, Math.round(cost * 0.75));
        }
        return cost;
    }

    buildCityUpgrade(factionId, cityHexId, buildingId) {
        if (this.gameOver) return { ok: false, reason: 'Game is over.' };
        const f = this.getFaction(factionId);
        const city = this.getCity(cityHexId);
        const b = BUILDING_DEFS[buildingId];
        if (!f || !city || !b || city.ownerId !== factionId) return { ok: false, reason: 'Invalid city or building.' };
        if (city.builtThisTurn) return { ok: false, reason: 'Already built in this city this turn.' };
        if (city.buildings[buildingId]) return { ok: false, reason: `${b.name} already built.` };
        if (b.coastalOnly && !city.isCoastal) return { ok: false, reason: `${b.name} requires a coastal city.` };

        const cost = this.getBuildingCost(cityHexId, buildingId);
        if (f.points < cost) return { ok: false, reason: `Needs ${cost} Points.` };

        f.points -= cost;
        city.buildings[buildingId] = true;
        city.builtThisTurn = true;
        if (buildingId === 'temple') this._adjustPiety(f, 1);
        this._addLog(`${f.name} built ${b.name} in ${city.name} (-${cost} Pts).`, 'build');
        this._emit('build', { factionId, cityHexId, buildingId });
        return { ok: true, cost };
    }

    recruitUnit(factionId, cityHexId, unitId, count = 1) {
        if (this.gameOver) return { ok: false, reason: 'Game is over.' };
        const f = this.getFaction(factionId);
        const city = this.getCity(cityHexId);
        const u = UNIT_DEFS[unitId];
        if (!f || !city || !u || city.ownerId !== factionId) return { ok: false, reason: 'Invalid city or unit.' };
        const maxRecruits = city.buildings.barracks ? 4 : 2;
        if (city.recruitsThisTurn + count > maxRecruits) {
            return { ok: false, reason: `City recruit limit (${maxRecruits}/turn) reached.` };
        }
        if (u.naval && !city.isCoastal) return { ok: false, reason: 'Boats require a coastal city.' };
        if (u.leader) {
            const current = this._countFactionLeaders(factionId, unitId);
            if (current + count > u.maxPerFaction) {
                return { ok: false, reason: `Maximum ${u.maxPerFaction} ${u.name}s per faction.` };
            }
        }

        const unitCost = this.getUnitCost(cityHexId, unitId);
        const totalCost = unitCost * count;
        if (f.points < totalCost) return { ok: false, reason: `Needs ${totalCost} Points.` };

        f.points -= totalCost;
        city.recruitsThisTurn += count;

        if (u.naval) {
            const waterNb = getHexNeighbors(city.col, city.row).find(n => n.baseType === K_WATER);
            const targetHex = waterNb ? waterNb.hexId : cityHexId;
            this._addUnitsToHex(factionId, targetHex, { boat: count }, true);
        } else {
            this._addUnitsToHex(factionId, cityHexId, { [unitId]: count }, false);
        }

        this._addLog(`${f.name} raised ${count} ${u.name}${count > 1 ? 's' : ''} at ${city.name} (-${totalCost} Pts).`, 'recruit');
        this._emit('recruit', { factionId, cityHexId, unitId, count });
        return { ok: true, cost: totalCost };
    }

    _addUnitsToHex(factionId, hexId, deltaUnits, isNaval = false) {
        const existing = this.stacks.find(s =>
            s.ownerId === factionId && s.hexId === hexId && ((s.units.boat || 0) > 0) === isNaval
        );
        if (existing) {
            for (const [k, v] of Object.entries(deltaUnits)) {
                existing.units[k] = (existing.units[k] || 0) + v;
            }
            existing.maxMp = this._computeStackMaxMp(existing);
            return existing;
        }
        return this._createStack(factionId, hexId, deltaUnits);
    }

    calculateFactionIncome(factionId) {
        const f = this.getFaction(factionId);
        if (!f || !f.alive) {
            return { gross: 0, upkeep: 0, net: 0, cityCount: 0, regionCount: 0, connectedHexes: 0, disconnectedHexes: 0, territoryIncome: 0 };
        }
        const owned = this.getOwnedCities(factionId);
        let gross = 0;
        for (const c of owned) {
            let cityInc = c.buildings.agora ? 8 : 5;
            if (this.activeGod?.id === 'zeus' && this.activeGod.regionIndex === c.regionIndex) cityInc += 2;
            if (this.activeGod?.id === 'hermes' && c.buildings.agora && this.activeGod.regionIndex === c.regionIndex) cityInc += 3;
            if (this.activeGod?.id === 'nemesis' && this._getLeadingFaction()?.id === factionId && this.activeGod.regionIndex === c.regionIndex) {
                cityInc = Math.max(1, cityInc - 2);
            }
            gross += cityInc;
        }
        // Connected countryside production (unified BFS across all owned cities — zero double-counting!)
        const { connected, disconnected } = this.getConnectedTerritory(factionId);
        const territoryIncome = Math.floor(connected.size / 3);
        gross += territoryIncome;

        const regions = this.getControlledRegions(factionId);
        for (const rIdx of regions) {
            if (this.balancedMode) {
                const citiesInRgn = Object.values(this.cities).filter(c => c.regionIndex === rIdx).length;
                gross += citiesInRgn >= 3 ? 6 : (citiesInRgn === 2 ? 3 : 2);
            } else {
                gross += MAJOR_REGIONS.has(REGION_NAMES[rIdx]) ? 5 : 3;
            }
        }
        // Relic income bonuses
        const heldRelics = new Set(f.securedRelics);
        for (const s of this.stacks) {
            if (s.ownerId === factionId) s.relics.forEach(r => heldRelics.add(r));
        }
        for (const rid of heldRelics) {
            gross += RELIC_DEFS[rid]?.incomeBonus || 4;
        }

        let combatCount = 0;
        for (const s of this.stacks) {
            if (s.ownerId === factionId) combatCount += totalCombatUnits(s.units) + totalCombatUnits(s.carriedUnits);
        }
        const upkeep = combatCount > 15 ? Math.floor((combatCount - 15) / 3) : 0;
        return {
            gross,
            upkeep,
            net: Math.max(1, gross - upkeep),
            cityCount: owned.length,
            regionCount: regions.length,
            connectedHexes: connected.size,
            disconnectedHexes: disconnected.size,
            territoryIncome
        };
    }

    // --- Stack Movement, Splitting, Embarking & Oracle Divination ---
    _getStepCostForStack(stack, nextHex) {
        const isNaval = (stack.units.boat || 0) > 0;
        const base = nextHex.baseType;
        if (isNaval) {
            if (base === K_WATER) return 1;
            if (base === K_CITY) return 2;
            return Infinity;
        }
        if (base === K_WATER) return Infinity;
        if (stack.relics.includes('winged_sandals') ||
            (this.activeGod?.id === 'hermes' && this.activeGod.hexId === stack.hexId)) {
            return 1;
        }
        if (base === K_PLAIN || base === K_CITY) return 1;
        if (base === K_TREE) {
            if (this.activeGod?.id === 'artemis' && this.activeGod.regionIndex === nextHex.regionIndex && (stack.units.archer || 0) > 0) {
                return 1;
            }
            return 2;
        }
        if (base === K_MOUNTAIN) {
            if ((stack.units.wagon || 0) > 0) return Infinity;
            return (stack.units.horse || 0) > 0 ? 4 : 3;
        }
        return Infinity;
    }

    getReachableHexes(stackId) {
        const stack = this.getStack(stackId);
        if (!stack || stack.mpLeft <= 0) return new Map();

        const isNaval = (stack.units.boat || 0) > 0;
        const dist = new Map([[stack.hexId, 0]]);
        const queue = [{ hexId: stack.hexId, cost: 0 }];
        const reachable = new Map();

        while (queue.length > 0) {
            queue.sort((a, b) => a.cost - b.cost);
            const cur = queue.shift();
            if (cur.cost > (dist.get(cur.hexId) ?? Infinity)) continue;

            const { col, row } = hexIdToCoord(cur.hexId);
            for (const nb of getHexNeighbors(col, row)) {
                const nbInfo = getHexInfo(nb.col, nb.row);
                // Allow land stack to embark onto an adjacent friendly Boat!
                const friendlyBoat = !isNaval && this.stacks.some(s =>
                    s.ownerId === stack.ownerId && s.hexId === nb.hexId && (s.units.boat || 0) > 0
                );
                // Allow Boat carrying troops to disembark onto an adjacent land hex!
                const canDisembark = isNaval && totalAllUnits(stack.carriedUnits) > 0 && nb.baseType !== K_WATER;
                let stepCost = friendlyBoat ? 1 : (canDisembark ? 2 : this._getStepCostForStack(stack, nbInfo));
                if (!Number.isFinite(stepCost)) continue;

                // Hades regional attrition adds +1 MP to marching land stacks
                if (!isNaval && this.activeGod?.id === 'hades' && this.activeGod.regionIndex === nbInfo.regionIndex) {
                    stepCost += 1;
                }

                const nextCost = cur.cost + stepCost;
                if (nextCost > stack.mpLeft) continue;

                const enemyHere = this.stacks.some(s =>
                    s.hexId === nb.hexId && s.ownerId !== stack.ownerId && !this.areAllied(s.ownerId, stack.ownerId)
                );
                const cityHere = this.getCity(nb.hexId);
                const hostileCity = cityHere && cityHere.ownerId !== stack.ownerId && !this.areAllied(cityHere.ownerId, stack.ownerId);

                if (nextCost < (dist.get(nb.hexId) ?? Infinity)) {
                    dist.set(nb.hexId, nextCost);
                    reachable.set(nb.hexId, {
                        cost: nextCost,
                        prev: cur.hexId,
                        isAttack: Boolean(enemyHere || hostileCity),
                        isEmbark: Boolean(friendlyBoat),
                        isDisembark: Boolean(canDisembark)
                    });
                    // Stop expansion past hostile hexes, embarkation, or disembarkation
                    if (!enemyHere && !hostileCity && !friendlyBoat && !canDisembark) {
                        queue.push({ hexId: nb.hexId, cost: nextCost });
                    }
                }
            }
        }
        return reachable;
    }

    _claimPathHexes(factionId, startHexId, targetHexId, reachable, includeTarget = true) {
        const chain = [];
        let cur = targetHexId;
        let guard = 0;
        while (cur && cur !== startHexId && guard++ < 40) {
            if (cur !== targetHexId || includeTarget) chain.push(cur);
            cur = reachable.get(cur)?.prev;
        }
        for (const hid of chain) {
            this._claimTerritoryHex(factionId, hid);
        }
    }

    moveOrAttackStack(stackId, targetHexId) {
        if (this.gameOver) return { ok: false, reason: 'Game is over.' };
        if (this.phase === 'DRAFT') return { ok: false, reason: 'Finish Opening Territory Draft first.' };
        const stack = this.getStack(stackId);
        if (!stack) return { ok: false, reason: 'Stack not found.' };
        if (stack.ownerId !== this.getCurrentFaction().id) return { ok: false, reason: 'Not this faction\'s turn.' };
        if (stack.hexId === targetHexId) return { ok: false, reason: 'Already on target hex.' };

        const reachable = this.getReachableHexes(stackId);
        const entry = reachable.get(targetHexId);
        if (!entry) return { ok: false, reason: 'Target hex is out of movement range.' };

        // Aphrodite Enchanted Ground prevents initiating combat on her hex
        if (entry.isAttack && this.activeGod?.id === 'aphrodite' && this.activeGod.hexId === targetHexId) {
            return { ok: false, reason: 'Aphrodite\'s Enchanted Ground forbids combat on this hex!' };
        }

        const startHexId = stack.hexId;
        const owner = this.getFaction(stack.ownerId);
        const targetCoord = hexIdToCoord(targetHexId);
        const targetInfo = getHexInfo(targetCoord.col, targetCoord.row);

        // 1. Embark land stack onto friendly Boat
        if (entry.isEmbark) {
            const boat = this.stacks.find(s => s.ownerId === stack.ownerId && s.hexId === targetHexId && (s.units.boat || 0) > 0);
            if (!boat) return { ok: false, reason: 'No friendly boat at target.' };
            const cap = (boat.units.boat || 1) * UNIT_DEFS.boat.capacity;
            const aboard = totalCombatUnits(boat.carriedUnits);
            const incoming = totalCombatUnits(stack.units);
            if (aboard + incoming > cap) return { ok: false, reason: `Boat capacity (${cap}) exceeded.` };
            for (const k of Object.keys(boat.carriedUnits)) {
                boat.carriedUnits[k] += (stack.units[k] || 0);
            }
            boat.relics.push(...stack.relics);
            this.stacks = this.stacks.filter(s => s.id !== stack.id);
            this._addLog(`${owner.name} embarked troops aboard a Trireme at #${targetHexId}.`, 'move');
            this._emit('move', { hexId: targetHexId });
            return { ok: true, action: 'embark', stackId: boat.id };
        }

        // 2. Disembark troops from Boat onto land
        if (entry.isDisembark) {
            const landed = this._createStack(stack.ownerId, targetHexId, stack.carriedUnits, {
                relics: stack.relics,
                mpLeft: 1
            });
            stack.carriedUnits = emptyCounts();
            stack.relics = [];
            stack.mpLeft = Math.max(0, stack.mpLeft - entry.cost);
            // Check if landing onto hostile city or enemy stack
            const enemyStacks = this.stacks.filter(s => s.hexId === targetHexId && s.ownerId !== stack.ownerId && !this.areAllied(s.ownerId, stack.ownerId));
            const city = this.getCity(targetHexId);
            if (enemyStacks.length > 0 || (city && city.ownerId !== stack.ownerId && !this.areAllied(city.ownerId, stack.ownerId))) {
                const res = this._resolveAssault(landed, targetHexId);
                if (res.won) this._claimTerritoryHex(stack.ownerId, targetHexId);
                return res;
            }
            this._claimTerritoryHex(stack.ownerId, targetHexId);
            this._checkCityAndRelicArrival(landed, targetHexId);
            this._emit('move', { hexId: targetHexId });
            return { ok: true, action: 'disembark', stackId: landed.id };
        }

        // 3. Hostile Battle / City Siege
        if (entry.isAttack) {
            const isNavalAtk = (stack.units.boat || 0) > 0;
            if (!isNavalAtk) this._claimPathHexes(stack.ownerId, startHexId, targetHexId, reachable, false);
            stack.mpLeft = Math.max(0, stack.mpLeft - entry.cost);
            const res = this._resolveAssault(stack, targetHexId);
            if (!isNavalAtk && res.won) this._claimTerritoryHex(stack.ownerId, targetHexId);
            return res;
        }

        // 4. Peaceful Movement / Friendly Merge
        const isNaval = (stack.units.boat || 0) > 0;
        if (!isNaval) this._claimPathHexes(stack.ownerId, startHexId, targetHexId, reachable, true);
        const friendlySame = this.stacks.find(s =>
            s.id !== stack.id && s.ownerId === stack.ownerId && s.hexId === targetHexId && ((s.units.boat || 0) > 0) === isNaval
        );
        if (friendlySame) {
            const isCity = Boolean(this.getCity(targetHexId));
            if (!isCity && !isNaval && totalCombatUnits(friendlySame.units) + totalCombatUnits(stack.units) > FIELD_STACK_COMBAT_LIMIT) {
                return { ok: false, reason: `Field stack limit (${FIELD_STACK_COMBAT_LIMIT} combat units) reached.` };
            }
            for (const k of Object.keys(friendlySame.units)) {
                friendlySame.units[k] += (stack.units[k] || 0);
                friendlySame.carriedUnits[k] += (stack.carriedUnits[k] || 0);
            }
            friendlySame.relics.push(...stack.relics);
            friendlySame.bronzeArmor = friendlySame.bronzeArmor || stack.bronzeArmor;
            friendlySame.mpLeft = Math.min(friendlySame.mpLeft, Math.max(0, stack.mpLeft - entry.cost));
            friendlySame.maxMp = this._computeStackMaxMp(friendlySame);
            this.stacks = this.stacks.filter(s => s.id !== stack.id);
            this._checkCityAndRelicArrival(friendlySame, targetHexId);
            this._emit('move', { hexId: targetHexId });
            return { ok: true, action: 'merge', stackId: friendlySame.id };
        }

        stack.hexId = targetHexId;
        stack.mpLeft = Math.max(0, stack.mpLeft - entry.cost);
        const vision = (stack.units.oracle || 0) > 0 || stack.relics.includes('bow_of_apollo') ? 4 : 2;
        this._revealAround(owner, targetInfo.col, targetInfo.row, vision);
        this._checkCityAndRelicArrival(stack, targetHexId);
        this._emit('move', { hexId: targetHexId });
        return { ok: true, action: 'move', stackId: stack.id };
    }

    splitStack(stackId, splitUnits, targetHexId) {
        const src = this.getStack(stackId);
        if (!src || src.ownerId !== this.getCurrentFaction().id) return { ok: false, reason: 'Invalid stack.' };
        const detached = emptyCounts();
        let movedAny = false;
        for (const k of Object.keys(detached)) {
            const req = Math.max(0, Math.floor(splitUnits[k] || 0));
            const avail = src.units[k] || 0;
            if (req > avail) return { ok: false, reason: `Not enough ${k} to split.` };
            detached[k] = req;
            if (req > 0) movedAny = true;
        }
        if (!movedAny) return { ok: false, reason: 'Select at least 1 unit to split.' };

        for (const k of Object.keys(detached)) src.units[k] -= detached[k];
        const newStack = this._createStack(src.ownerId, src.hexId, detached, { mpLeft: src.mpLeft, bronzeArmor: src.bronzeArmor });
        src.maxMp = this._computeStackMaxMp(src);
        this._cleanupEmptyStacks();

        if (targetHexId && targetHexId !== newStack.hexId) {
            return this.moveOrAttackStack(newStack.id, targetHexId);
        }
        return { ok: true, action: 'split', stackId: newStack.id };
    }

    divineRelics(stackId) {
        const stack = this.getStack(stackId);
        if (!stack || stack.ownerId !== this.getCurrentFaction().id) return { ok: false, reason: 'Invalid stack.' };
        if ((stack.units.oracle || 0) <= 0) return { ok: false, reason: 'Stack requires an Oracle to Divine.' };
        if (stack.mpLeft < 1) return { ok: false, reason: 'Oracle needs at least 1 MP.' };

        stack.mpLeft = Math.max(0, stack.mpLeft - 1);
        const owner = this.getFaction(stack.ownerId);
        const { col, row } = hexIdToCoord(stack.hexId);
        this._revealAround(owner, col, row, 6);

        let nearest = null;
        let bestDist = Infinity;
        for (const c of Object.values(this.cities)) {
            if (!c.hiddenRelicId) continue;
            const d = hexDistance(col, row, c.col, c.row);
            if (d < bestDist) {
                bestDist = d;
                nearest = c;
            }
        }
        if (!nearest) {
            this._addLog(`Oracle divines: All hidden Mythic Relics have already been uncovered!`, 'relic');
            return { ok: true, found: false };
        }
        if (bestDist <= 6) {
            if (!owner.revealedRelicCities.includes(nearest.hexId)) owner.revealedRelicCities.push(nearest.hexId);
            this._addLog(`🔮 Oracle divines a Mythic Relic hidden inside ${nearest.name} (${bestDist} hexes away)!`, 'relic');
            this._emit('relic_divined', { hexId: nearest.hexId });
            return { ok: true, found: true, exactCity: nearest.name, dist: bestDist };
        }
        const dirY = nearest.row < row ? 'North' : (nearest.row > row ? 'South' : '');
        const dirX = nearest.col < col ? 'West' : (nearest.col > col ? 'East' : '');
        const bearing = (dirY + dirX) || 'nearby';
        this._addLog(`🔮 Oracle senses a Mythic Relic far to the ${bearing} (~${bestDist} hexes).`, 'relic');
        this._emit('relic_divined', { hexId: stack.hexId });
        return { ok: true, found: true, bearing, dist: bestDist };
    }

    // --- 3-Sub-Round Combined-Arms Combat Engine ---
    _resolveAssault(attacker, targetHexId) {
        const atkOwner = this.getFaction(attacker.ownerId);
        const city = this.getCity(targetHexId);
        const targetCoord = hexIdToCoord(targetHexId);
        const targetInfo = getHexInfo(targetCoord.col, targetCoord.row);
        const enemyStacks = this.stacks.filter(s =>
            s.hexId === targetHexId && s.ownerId !== attacker.ownerId && !this.areAllied(s.ownerId, attacker.ownerId)
        );
        const defStack = enemyStacks[0] || null;
        const isNeutralCity = !defStack && city && !city.ownerId;
        const defUnits = defStack ? defStack.units : (isNeutralCity ? city.garrison : emptyCounts());
        const defName = defStack ? (this.getFaction(defStack.ownerId)?.name || 'Enemy') : (city ? `${city.name} Militia` : 'Defenders');

        // Defense bonuses
        let terrainDef = 0;
        if (targetInfo.baseType === K_TREE) terrainDef = 1;
        else if (targetInfo.baseType === K_MOUNTAIN) terrainDef = 2;
        else if (city) terrainDef = city.buildings.walls ? 4 : 2;

        const atkHero = (attacker.units.hero || 0) > 0;
        const defHero = (defUnits.hero || 0) > 0;
        const atkAegis = attacker.relics.includes('aegis_of_athena');
        const defAegis = defStack ? defStack.relics.includes('aegis_of_athena') : false;
        const atkBow = attacker.relics.includes('bow_of_apollo');
        const defBow = defStack ? defStack.relics.includes('bow_of_apollo') : false;
        const atkSpear = attacker.relics.includes('spear_of_ares');
        const atkHelm = attacker.relics.includes('helm_of_hades');
        const defAsleep = defStack && defStack.asleepTurns > 0;

        const rgn = targetInfo.regionIndex;
        const aresBoost = this.activeGod?.id === 'ares' && (this.activeGod.hexId === targetHexId || this.activeGod.regionIndex === rgn);
        const athenaDef = this.activeGod?.id === 'athena' && this.activeGod.regionIndex === rgn;
        const initialAtkCount = totalCombatUnits(attacker.units);
        const initialDefCount = totalCombatUnits(defUnits);

        let atkLossesTotal = 0;
        let defLossesTotal = 0;

        // Up to 3 crisp sub-rounds until one side falls
        for (let round = 0; round < 3; round++) {
            if (totalAllUnits(attacker.units) === 0 || totalAllUnits(defUnits) === 0) break;

            // Sub-Round 1: Opening Archer Volley
            const atkArchers = attacker.units.archer || 0;
            const defArchers = defUnits.archer || 0;
            let volleyToDef = 0;
            let volleyToAtk = 0;
            if (atkArchers > 0 && !defAegis) {
                const shots = atkArchers * (atkBow ? 2 : 1);
                const power = shots * (3 + (this.activeGod?.id === 'apollo' && this.activeGod.regionIndex === rgn ? 1 : 0));
                const wallFactor = city?.buildings.walls ? 0.5 : 1.0;
                volleyToDef = Math.floor((power * wallFactor * (0.35 + this.rng() * 0.35)) / Math.max(2, 3 + terrainDef));
            }
            if (defArchers > 0 && !atkAegis && !defAsleep) {
                const shots = defArchers * (defBow ? 2 : 1);
                const power = shots * (3 + (targetInfo.baseType === K_TREE || targetInfo.baseType === K_MOUNTAIN ? 1 : 0));
                volleyToAtk = Math.floor((power * (0.35 + this.rng() * 0.35)) / 4);
            }
            atkLossesTotal += this._applyCombatCasualties(attacker.units, volleyToAtk);
            defLossesTotal += this._applyCombatCasualties(defUnits, volleyToDef);
            if (totalAllUnits(attacker.units) === 0 || totalAllUnits(defUnits) === 0) break;

            // Sub-Round 2 & 3: Cavalry Flanking + Main Combined-Arms Melee
            const atkPower = this._computeMeleePower(attacker.units, {
                isAttacker: true,
                targetInfo,
                opponentUnits: defUnits,
                hasHero: atkHero,
                hasSpear: atkSpear,
                hasHelm: atkHelm,
                hasBronze: attacker.bronzeArmor,
                aresBoost,
                athenaBoost: athenaDef && this.activeGod.summonedBy === attacker.ownerId
            });
            const defPower = this._computeMeleePower(defUnits, {
                isAttacker: false,
                targetInfo,
                opponentUnits: attacker.units,
                hasHero: defHero,
                hasSpear: defStack?.relics.includes('spear_of_ares'),
                hasBronze: defStack?.bronzeArmor,
                terrainDef: Math.max(0, terrainDef - (defAsleep ? 2 : 0)),
                aresBoost,
                athenaBoost: athenaDef && (!defStack || this.activeGod.summonedBy === defStack.ownerId)
            });

            const atkRoll = atkPower * (0.75 + this.rng() * 0.5);
            const defRoll = defPower * (0.75 + this.rng() * 0.5);

            const hitDef = Math.max(1, Math.round(atkRoll / 5) + (aresBoost ? 1 : 0));
            const hitAtk = Math.max(0, Math.round(defRoll / 5.5) + (aresBoost ? 1 : 0));

            defLossesTotal += this._applyCombatCasualties(defUnits, hitDef);
            atkLossesTotal += this._applyCombatCasualties(attacker.units, hitAtk);
        }

        // Staff of Aesculapius restores 50% of fallen troops!
        if (attacker.relics.includes('staff_of_aesculapius') && atkLossesTotal > 0 && totalAllUnits(attacker.units) > 0) {
            const healed = Math.floor(atkLossesTotal / 2);
            attacker.units.hoplite += healed;
        }

        const defenderDefeated = totalAllUnits(defUnits) === 0;
        const attackerSurvived = totalAllUnits(attacker.units) > 0;

        if (defenderDefeated && attackerSurvived) {
            // Loot relics from defeated stack
            if (defStack) {
                if (defStack.relics.length > 0) {
                    attacker.relics.push(...defStack.relics);
                    this._addLog(`✨ ${atkOwner.name} seized ${defStack.relics.map(r => RELIC_DEFS[r].name).join(', ')} in battle!`, 'relic');
                }
                this.stacks = this.stacks.filter(s => s.id !== defStack.id);
            }
            attacker.hexId = targetHexId;
            this._revealAround(atkOwner, targetCoord.col, targetCoord.row, 3);

            // Capture City-State!
            if (city && city.ownerId !== attacker.ownerId) {
                const prevOwner = city.ownerId ? this.getFaction(city.ownerId) : null;
                city.ownerId = attacker.ownerId;
                city.recruitsThisTurn = 0;
                city.builtThisTurn = false;
                this._addLog(`🚩 ${atkOwner.name} conquered ${city.name}${prevOwner ? ` from ${prevOwner.name}` : ''}!`, 'capture');
                this._emit('capture', { hexId: targetHexId, factionId: attacker.ownerId, cityName: city.name });
            } else {
                this._addLog(`⚔️ ${atkOwner.name} defeated ${defName} at #${targetHexId} (-${atkLossesTotal} vs -${defLossesTotal}).`, 'combat');
                this._emit('combat_win', { hexId: targetHexId });
            }
            this._checkCityAndRelicArrival(attacker, targetHexId);
        } else if (!attackerSurvived) {
            if (defStack && attacker.relics.length > 0) {
                defStack.relics.push(...attacker.relics);
            }
            this._addLog(`💀 ${atkOwner.name}'s assault on ${defName} was repulsed (army lost, enemy -${defLossesTotal}).`, 'combat');
            this._emit('combat_loss', { hexId: targetHexId });
        } else {
            this._addLog(`⚔️ Skirmish vs ${defName} at #${targetHexId} (both sides hold; -${atkLossesTotal} vs -${defLossesTotal}).`, 'combat');
            this._emit('combat_draw', { hexId: targetHexId });
        }

        this._cleanupEmptyStacks();
        this._checkEliminationsAndVictory();
        return {
            ok: true,
            action: 'combat',
            victory: defenderDefeated && attackerSurvived,
            atkLosses: atkLossesTotal,
            defLosses: defLossesTotal,
            initialAtkCount,
            initialDefCount
        };
    }

    _computeMeleePower(units, ctx) {
        const hop = units.hoplite || 0;
        const hor = units.horse || 0;
        const arc = units.archer || 0;
        const boat = units.boat || 0;
        const hero = units.hero || 0;
        const opp = ctx.opponentUnits || emptyCounts();

        let p = 0;
        if (boat > 0) {
            p += boat * (ctx.isAttacker ? 4 : 3.5);
            return Math.max(2, p);
        }

        // Combined-arms rock-paper-scissors: Hoplites brace vs Horse; Horse flanks Archers
        const hopliteBonus = (!ctx.isAttacker && (opp.horse || 0) > 0) ? 2 : 0;
        const horseFlank = (ctx.isAttacker && (opp.archer || 0) > 0 && (opp.hoplite || 0) < hor && ctx.targetInfo.baseType !== K_TREE) ? 2 : 0;
        const plainsHorse = (ctx.targetInfo.baseType === K_PLAIN) ? 1 : 0;

        p += hop * ((ctx.isAttacker ? 3 : 4) + hopliteBonus + (ctx.hasSpear ? 2 : 0));
        p += hor * ((ctx.isAttacker ? 4 : 2.5) + horseFlank + plainsHorse + (ctx.hasSpear ? 2 : 0));
        p += arc * 1.5;
        p += hero * 5;
        if (ctx.hasHero) p += totalCombatUnits(units) * 0.5 + 2;
        if (ctx.hasHelm && ctx.isAttacker) p += 4;
        if (ctx.hasBronze) p += totalCombatUnits(units) * 0.5 + 1;
        if (ctx.athenaBoost) p += totalCombatUnits(units) * 0.5 + 1;
        if (!ctx.isAttacker) p += (ctx.terrainDef || 0) * 2.5;
        return Math.max(1, p);
    }

    _applyCombatCasualties(units, losses) {
        let rem = Math.max(0, Math.floor(losses));
        let actual = 0;
        // Order: Hoplites absorb front line, then Horse, then Archers, then Boats/Wagons, then Leaders last
        for (const key of ['hoplite', 'horse', 'archer', 'boat', 'wagon', 'oracle', 'hero']) {
            if (rem <= 0) break;
            const take = Math.min(units[key] || 0, rem);
            units[key] = (units[key] || 0) - take;
            rem -= take;
            actual += take;
        }
        return actual;
    }

    _checkCityAndRelicArrival(stack, hexId) {
        const city = this.getCity(hexId);
        const owner = this.getFaction(stack.ownerId);
        if (!city || !owner) return;

        // Discover hidden Mythic Relic on first visit/capture!
        if (!city.searched) {
            city.searched = true;
            if (city.hiddenRelicId) {
                const rid = city.hiddenRelicId;
                city.hiddenRelicId = null;
                stack.relics.push(rid);
                this._addLog(`🏆 ${owner.name} uncovered ${RELIC_DEFS[rid].name} inside ${city.name}! Escort it to ${owner.capitalName}!`, 'relic');
                this._emit('relic_found', { factionId: owner.id, relicId: rid, cityName: city.name });
            }
        }

        // Deposit carried Relics at Home Capital (or any owned city with a Temple)
        const isDepositHub = hexId === owner.capitalHexId;
        if (isDepositHub && stack.relics.length > 0) {
            for (const rid of stack.relics) {
                if (!owner.securedRelics.includes(rid)) {
                    owner.securedRelics.push(rid);
                    this._adjustPiety(owner, 2);
                    this._addLog(`👑 ${owner.name} secured ${RELIC_DEFS[rid].name} in ${owner.capitalName}! (${this.getRelicVictoryScore(owner.id)}/${MYTHIC_RELIC_TARGET})`, 'relic');
                    this._emit('relic_secured', { factionId: owner.id, relicId: rid });
                }
            }
            stack.relics = [];
            this._checkEliminationsAndVictory();
        }
    }

    // --- Classic Theogny.r Diplomacy & Delegations ---
    sendDelegation(fromFactionId, toFactionId, proposal = 'alliance', message = '') {
        if (this.gameOver || fromFactionId === toFactionId) return { ok: false, reason: 'Invalid diplomacy target.' };
        const from = this.getFaction(fromFactionId);
        const to = this.getFaction(toFactionId);
        if (!from || !to || !from.alive || !to.alive) return { ok: false, reason: 'Target faction eliminated.' };

        const del = {
            id: `del-${this.nextDelegationId++}`,
            fromFactionId,
            toFactionId,
            fromCityName: from.capitalName,
            toCityName: to.capitalName,
            proposal, // 'message' | 'alliance' | 'surrender'
            message: message || (proposal === 'alliance' ? 'Let our poleis stand united!' : 'Speak of terms.'),
            status: 'pending'
        };
        this.delegations.push(del);
        this._addLog(`📜 ${from.name} dispatched a delegation (${proposal}) to ${to.name}.`, 'diplomacy');
        this._emit('delegation_sent', { delegationId: del.id });
        return { ok: true, delegation: del };
    }

    getPendingDelegationsFor(factionId) {
        return this.delegations.filter(d => d.toFactionId === factionId && d.status === 'pending');
    }

    /**
     * Exact 5 diplomatic responses from Classic Mac Theogny.r MENU (1000):
     * 'accept_alliance' | 'accept_surrender' | 'hold_hostage' | 'kill' | 'release'
     */
    respondToDelegation(delegationId, action) {
        const del = this.delegations.find(d => d.id === delegationId && d.status === 'pending');
        if (!del) return { ok: false, reason: 'Delegation not found.' };
        const sender = this.getFaction(del.fromFactionId);
        const receiver = this.getFaction(del.toFactionId);
        del.status = action;

        if (action === 'accept_alliance') {
            if (!this.areAllied(sender.id, receiver.id)) {
                this.alliances.push({ a: sender.id, b: receiver.id, turnsLeft: 6 });
            }
            this._adjustPiety(sender, 1);
            this._adjustPiety(receiver, 1);
            this._addLog(`🤝 ${receiver.name} accepted an Alliance with ${sender.name} (6 turns).`, 'diplomacy');
        } else if (action === 'accept_surrender') {
            if (del.proposal === 'surrender') {
                // Transfer sender's non-capital cities or tribute
                const gift = Math.min(sender.points, 15);
                sender.points -= gift;
                receiver.points += gift;
                this._adjustPiety(receiver, 1);
                this._addLog(`🏳️ ${receiver.name} accepted surrender tribute (${gift} Pts) from ${sender.name}.`, 'diplomacy');
            } else {
                this._addLog(`${receiver.name} demanded surrender from ${sender.name}.`, 'diplomacy');
            }
        } else if (action === 'hold_hostage') {
            const ransom = Math.min(sender.points, 5);
            sender.points -= ransom;
            receiver.points += ransom;
            this.hostages.push({ holderId: receiver.id, victimId: sender.id, turnsLeft: 2 });
            this._adjustPiety(receiver, -1);
            this._addLog(`⛓️ ${receiver.name} held ${sender.name}'s delegation hostage (+${ransom} Pts ransom, -1 Hubris)!`, 'diplomacy');
        } else if (action === 'kill') {
            // Break any alliance & incur severe Hubris -> draws Nemesis!
            this.alliances = this.alliances.filter(al => !((al.a === sender.id && al.b === receiver.id) || (al.a === receiver.id && al.b === sender.id)));
            this._adjustPiety(receiver, -3);
            this._addLog(`☠️ ${receiver.name} EXECUTED ${sender.name}'s envoys! (-3 Hubris — Nemesis watches!)`, 'diplomacy');
            if (receiver.piety <= -3) {
                this.summonGod('nemesis', receiver.capitalHexId, null, 2, false);
            }
        } else {
            // 'release'
            this._adjustPiety(receiver, 1);
            this._addLog(`🕊️ ${receiver.name} politely released ${sender.name}'s delegation (+1 Piety).`, 'diplomacy');
        }
        return { ok: true, action };
    }

    // --- Turn Progression & Theogony Phase ---
    _refreshFactionStacks(factionId) {
        const f = this.getFaction(factionId);
        if (!f) return;
        f.petitionedThisTurn = false;
        for (const c of this.getOwnedCities(factionId)) {
            c.recruitsThisTurn = 0;
            c.builtThisTurn = false;
            if (c.buildings.temple) this._adjustPiety(f, 0.25);
        }
        for (const s of this.stacks) {
            if (s.ownerId !== factionId) continue;
            if (s.asleepTurns > 0) s.asleepTurns--;
            s.maxMp = this._computeStackMaxMp(s);
            s.mpLeft = s.maxMp;
            // Golden Fleece / Wagon / Aesculapius recovery
            const thanatosHere = this.activeGod?.id === 'thanatos' && this.activeGod.regionIndex === getEffectiveRegionForHex(getHexInfo(...Object.values(hexIdToCoord(s.hexId))));
            if (!thanatosHere && s.relics.includes('golden_fleece') && totalCombatUnits(s.units) < 10) {
                s.units.hoplite += 1;
            }
        }
    }

    _runTheogonyPhase() {
        // Decay alliances & hostages
        for (const al of this.alliances) al.turnsLeft--;
        this.alliances = this.alliances.filter(al => al.turnsLeft > 0);
        for (const h of this.hostages) h.turnsLeft--;
        this.hostages = this.hostages.filter(h => h.turnsLeft > 0);

        // Presiding God drift or departure
        if (this.activeGod) {
            this.activeGod.turnsLeft--;
            if (this.activeGod.turnsLeft <= 0) {
                const oldName = GOD_DEFS[this.activeGod.id].name;
                this.activeGod = null;
                this._addLog(`☁️ ${oldName} ascends back to Mount Olympus.`, 'god');
            } else {
                // Drift 1 hex within current region or adjacent land
                const { col, row } = hexIdToCoord(this.activeGod.hexId);
                const nbs = getHexNeighbors(col, row).filter(n =>
                    this.activeGod.id === 'poseidon' ? n.baseType === K_WATER : n.baseType !== K_WATER
                );
                if (nbs.length > 0) {
                    const pick = nbs[Math.floor(this.rng() * nbs.length)];
                    this.activeGod.hexId = pick.hexId;
                    this.activeGod.regionIndex = getEffectiveRegionForHex(getHexInfo(pick.col, pick.row));
                }
            }
        }

        // Optional Spaceward Ho!-style anti-snowball: Wrath of the Gods humbles overwhelming runaways!
        if (this.wrathOfGods && this._checkWrathOfTheGods()) {
            return;
        }

        // If no God is currently on the board, 55% chance a new God manifests (strictly 1 God at a time!)
        if (!this.activeGod && this.rng() < 0.55) {
            const godIds = Object.keys(GOD_DEFS);
            const chosenGod = godIds[Math.floor(this.rng() * godIds.length)];
            const allCities = Object.values(this.cities);
            let targetHex = allCities[Math.floor(this.rng() * allCities.length)].hexId;
            if (chosenGod === 'poseidon') {
                const coastal = allCities.filter(c => c.isCoastal);
                const pick = coastal[Math.floor(this.rng() * coastal.length)];
                const seaNb = pick && getHexNeighbors(pick.col, pick.row).find(n => n.baseType === K_WATER);
                if (seaNb) targetHex = seaNb.hexId;
            }
            this.summonGod(chosenGod, targetHex, null, 2 + (this.rng() < 0.4 ? 1 : 0), false);
        }
    }

    /**
     * Optional Spaceward Ho!-inspired rubber-band calamity: if one polis grows overwhelmingly
     * dominant over all rivals, Mount Olympus punishes their Hubris with Nemesis, frontier
     * city revolt, thunderbolts on their armies, and a heroic rally for the trailing underdog.
     */
    _checkWrathOfTheGods() {
        if (!this.wrathOfGods || this.round < 5) return false;
        if (this.wrathCooldown > 0) {
            this.wrathCooldown--;
            return false;
        }
        const alive = this.factions.filter(f => f.alive);
        if (alive.length < 2) return false;

        const ranked = alive.map(f => {
            const cities = this.getOwnedCities(f.id);
            const regions = this.getControlledRegions(f.id).length;
            const lands = this.getConnectedTerritory(f.id).connected.size;
            const relicScore = this.getRelicVictoryScore(f.id);
            const power = cities.length * 12 + regions * 6 + lands * 0.35 + relicScore * 14;
            return { f, cities, regions, lands, relicScore, power };
        }).sort((a, b) => b.power - a.power);

        const leader = ranked[0];
        const runnerUp = ranked[1];
        const underdog = ranked[ranked.length - 1];

        const cityLead = leader.cities.length - runnerUp.cities.length;
        const overwhelming = leader.cities.length >= 5 && (
            cityLead >= 3 || leader.power >= runnerUp.power * 1.5
        );
        if (!overwhelming) return false;

        this.wrathCooldown = 2;
        this.wrathTriggers++;

        const f = leader.f;
        this._adjustPiety(f, -3);
        const drained = Math.min(f.points, Math.max(15, Math.round(f.points * 0.5)));
        f.points -= drained;

        // 1. Frontier city cataclysm: farthest conquered city defects to a fortified rebel/rival garrison!
        const capCity = this.getCity(f.capitalHexId);
        const nonCapCities = leader.cities.filter(c => c.hexId !== f.capitalHexId);
        let revoltCity = null;
        if (nonCapCities.length > 0 && capCity) {
            nonCapCities.sort((a, b) =>
                hexDistance(b.col, b.row, capCity.col, capCity.row) - hexDistance(a.col, a.row, capCity.col, capCity.row)
            );
            revoltCity = nonCapCities[0];
            revoltCity.ownerId = null;
            revoltCity.buildings = { walls: true };
            revoltCity.garrison = { hoplite: 5, horse: 0, archer: 3, boat: 0, wagon: 0, hero: 0, oracle: 0 };
            for (const st of this.getStacksAtHex(revoltCity.hexId, f.id)) {
                const loss = Math.max(2, Math.ceil(totalCombatUnits(st.units) * 0.6));
                this._inflictDirectStackLosses(st, loss);
                if (totalAllUnits(st.units) > 0 && capCity) st.hexId = capCity.hexId;
            }
            // Release leader-claimed territory within radius 5 of the revolting city
            for (const [hidStr, owner] of Object.entries(this.territory)) {
                if (owner !== f.id) continue;
                const tc = hexIdToCoord(Number(hidStr));
                if (hexDistance(tc.col, tc.row, revoltCity.col, revoltCity.row) <= 5) {
                    delete this.territory[hidStr];
                }
            }
        }

        // 2. Divine tempest smites the Hegemon's top 2 field stacks (Heroes & Aegis survive)
        const leaderStacks = this.stacks
            .filter(s => s.ownerId === f.id && totalCombatUnits(s.units) > 0 && !s.relics.includes('aegis_of_athena'))
            .sort((a, b) => totalCombatUnits(b.units) - totalCombatUnits(a.units));
        let smitten = 0;
        for (const targetStk of leaderStacks.slice(0, 2)) {
            const dmg = Math.max(2, Math.ceil(totalCombatUnits(targetStk.units) * 0.45));
            this._inflictDirectStackLosses(targetStk, dmg);
            smitten += dmg;
        }
        this._cleanupEmptyStacks();

        // 3. Manifest a wrathful Presiding God on the revolting city (or leader capital)
        const wrathGods = ['nemesis', 'zeus', 'hades', 'thanatos'];
        const chosenGod = wrathGods[Math.floor(this.rng() * wrathGods.length)];
        const strikeHex = revoltCity ? revoltCity.hexId : f.capitalHexId;
        this.summonGod(chosenGod, strikeHex, null, 2, true);

        // 4. Olympian Coalition Rally: bless all trailing living rivals so they can push the Hegemon back!
        const ralliedNames = [];
        for (const entry of ranked.slice(1)) {
            if (entry.cities.length > 0) {
                entry.f.points += 12;
                this._addUnitsToHex(entry.f.id, entry.f.capitalHexId, { hoplite: 2, horse: 1 });
                ralliedNames.push(entry.f.name);
            }
        }
        const rallyNote = ralliedNames.length ? ` ${ralliedNames.join(', ')} rally with Olympus's blessing!` : '';

        const revoltText = revoltCity ? `${revoltCity.name} revolts in rebellion, ` : '';
        this._addLog(
            `⚡ WRATH OF THE GODS! ${GOD_DEFS[chosenGod].name} punishes ${f.name}'s hubris — ${revoltText}-${drained} Pts${smitten > 0 ? `, -${smitten} troops smitten` : ''}!${rallyNote}`,
            'god'
        );
        this._emit('god_manifest', { godId: chosenGod, hexId: strikeHex, wrath: true });
        return true;
    }

    endTurn() {
        if (this.gameOver) return;
        const aliveFactions = this.factions.filter(f => f.alive);
        if (aliveFactions.length <= 1) {
            this._checkEliminationsAndVictory();
            return;
        }

        // Advance to next living faction
        let nextIdx = this.currentFactionIndex;
        let wrappedRound = false;
        for (let step = 0; step < this.factions.length; step++) {
            nextIdx++;
            if (nextIdx >= this.factions.length) {
                nextIdx = 0;
                wrappedRound = true;
            }
            if (this.factions[nextIdx].alive) break;
        }

        this.currentFactionIndex = nextIdx;
        if (wrappedRound) {
            this.round++;
            if (this.maxTurns > 0 && this.round > this.maxTurns) {
                this._resolveTurnLimitVictory();
                return;
            }
            this._runTheogonyPhase();
            // Collect Harvest & Tribute Points for every living faction at start of new round
            for (const f of this.factions) {
                if (!f.alive) continue;
                const inc = this.calculateFactionIncome(f.id);
                f.points += inc.net;
            }
            this._addLog(`— Round ${this.round} begins —`, 'round');
        }

        this._refreshFactionStacks(this.getCurrentFaction().id);
        this._checkEliminationsAndVictory();
    }

    getGloryScore(factionId) {
        const f = this.getFaction(factionId);
        if (!f) return 0;
        const cities = this.getOwnedCities(factionId);
        const regions = this.getControlledRegions(factionId);
        const buildings = cities.reduce((sum, c) => sum + Object.keys(c.buildings).length, 0);
        let carriedRelics = 0;
        for (const s of this.stacks) if (s.ownerId === factionId) carriedRelics += s.relics.length;
        return cities.length * 10 + regions.length * 15 + this.getRelicVictoryScore(factionId) * 40 +
            carriedRelics * 25 + buildings * 5 + Math.floor(f.points / 10);
    }

    _checkEliminationsAndVictory() {
        if (this.gameOver) return;

        for (const f of this.factions) {
            if (!f.alive) continue;
            const cityCount = this.getOwnedCities(f.id).length;
            const stackCount = this.stacks.filter(s => s.ownerId === f.id).length;
            if (cityCount === 0 && stackCount === 0) {
                f.alive = false;
                for (const [hid, owner] of Object.entries(this.territory)) {
                    if (owner === f.id) delete this.territory[hid];
                }
                this._addLog(`☠️ ${f.name} has been eliminated from Greece!`, 'capture');
            }
        }

        // 1. Mythic Quest Victory (3 Relics returned to Home Capital; Golden Fleece = 2!)
        for (const f of this.factions) {
            if (!f.alive) continue;
            if (this.getRelicVictoryScore(f.id) >= MYTHIC_RELIC_TARGET) {
                this.gameOver = true;
                this.winnerId = f.id;
                this.victoryType = 'MYTHIC_RELICS';
                this.victorySummary = `${f.name} achieved Mythic Quest Victory by securing ${f.securedRelics.map(r => RELIC_DEFS[r].name).join(', ')} in ${f.capitalName}!`;
                this._addLog(`🏆 ${this.victorySummary}`, 'victory');
                this._emit('victory', { winnerId: f.id, victoryType: this.victoryType });
                return;
            }
        }

        // 2. Hegemony Victory (12+ of 23 City-States)
        for (const f of this.factions) {
            if (!f.alive) continue;
            const owned = this.getOwnedCities(f.id).length;
            if (owned >= HEGEMONY_CITY_TARGET) {
                this.gameOver = true;
                this.winnerId = f.id;
                this.victoryType = 'HEGEMONY';
                this.victorySummary = `${f.name} achieved Hegemony Victory by ruling ${owned} of 23 Greek City-States!`;
                this._addLog(`🏆 ${this.victorySummary}`, 'victory');
                this._emit('victory', { winnerId: f.id, victoryType: this.victoryType });
                return;
            }
        }

        // 3. Last Faction Standing
        const alive = this.factions.filter(f => f.alive);
        if (alive.length === 1) {
            const w = alive[0];
            this.gameOver = true;
            this.winnerId = w.id;
            this.victoryType = 'CONQUEST';
            this.victorySummary = `${w.name} conquered all rival poleis and stands supreme over Greece!`;
            this._addLog(`🏆 ${this.victorySummary}`, 'victory');
            this._emit('victory', { winnerId: w.id, victoryType: this.victoryType });
        }
    }

    _resolveTurnLimitVictory() {
        const ranked = this.factions.filter(f => f.alive)
            .map(f => ({ f, score: this.getGloryScore(f.id) }))
            .sort((a, b) => b.score - a.score);
        const top = ranked[0];
        this.gameOver = true;
        this.winnerId = top ? top.f.id : null;
        this.victoryType = 'TURN_LIMIT';
        this.victorySummary = top
            ? `Turn ${this.maxTurns} reached — ${top.f.name} wins by Glory Score (${top.score} pts)!`
            : `Turn ${this.maxTurns} reached — Draw.`;
        this._addLog(`🏆 ${this.victorySummary}`, 'victory');
        this._emit('victory', { winnerId: this.winnerId, victoryType: this.victoryType });
    }

    // --- Strategic AI & Full Auto-Play Controller ---
    /**
     * Executes a complete, smart strategic turn for `factionId` (works for both AI rivals
     * and Human Auto-Play!), then calls `endTurn()` if `autoEndTurn` is true.
     */
    runAITurn(factionId = this.getCurrentFaction().id, { autoEndTurn = true } = {}) {
        if (this.gameOver) return;
        if (this.phase === 'DRAFT') {
            this.autoDraftStepForFaction(factionId);
            return;
        }
        const f = this.getFaction(factionId);
        if (!f || !f.alive) {
            if (autoEndTurn) this.endTurn();
            return;
        }

        // 1. Answer any pending delegations
        for (const del of this.getPendingDelegationsFor(factionId)) {
            if (del.proposal === 'alliance' && this.rng() < 0.45) {
                this.respondToDelegation(del.id, 'accept_alliance');
            } else if (del.proposal === 'surrender') {
                this.respondToDelegation(del.id, 'accept_surrender');
            } else {
                this.respondToDelegation(del.id, 'release');
            }
        }

        // 2. City building & combined-arms recruitment
        const ownedCities = this.getOwnedCities(factionId);
        for (const city of ownedCities) {
            // Priority buildings when treasury is healthy
            if (!city.builtThisTurn && f.points >= 20) {
                if (!city.buildings.agora && f.points >= this.getBuildingCost(city.hexId, 'agora') + 6) {
                    this.buildCityUpgrade(factionId, city.hexId, 'agora');
                } else if (!city.buildings.temple && !ownedCities.some(c => c.buildings.temple) && f.points >= this.getBuildingCost(city.hexId, 'temple') + 6) {
                    this.buildCityUpgrade(factionId, city.hexId, 'temple');
                } else if (!city.buildings.barracks && f.points >= this.getBuildingCost(city.hexId, 'barracks') + 8) {
                    this.buildCityUpgrade(factionId, city.hexId, 'barracks');
                } else if (!city.buildings.walls && city.hexId === f.capitalHexId && f.points >= this.getBuildingCost(city.hexId, 'walls') + 10) {
                    this.buildCityUpgrade(factionId, city.hexId, 'walls');
                }
            }

            // Recruit balanced forces (Hoplites + Archers + Horse + Hero/Oracle)
            const maxR = city.buildings.barracks ? 4 : 2;
            while (city.recruitsThisTurn < maxR && f.points >= 3) {
                const needOracle = this._countFactionLeaders(factionId, 'oracle') === 0 && f.points >= 14;
                const needHero = this._countFactionLeaders(factionId, 'hero') === 0 && f.points >= 16;
                const pick = needHero ? 'hero'
                    : (needOracle ? 'oracle'
                        : (this.rng() < 0.5 ? 'hoplite' : (this.rng() < 0.55 ? 'archer' : 'horse')));
                const res = this.recruitUnit(factionId, city.hexId, pick, 1);
                if (!res.ok) break;
            }
        }

        // 3. Strategic Divine Petition (if Temple/Oracle owned & spare points)
        if (this.canPetition(factionId) && f.points >= 18 && this.rng() < 0.45) {
            const godChoices = ['apollo', 'athena', 'hermes', 'ares', 'aesculapius', 'hephaestus'];
            const pickGod = godChoices[Math.floor(this.rng() * godChoices.length)];
            const targetCity = ownedCities[0]?.hexId || f.capitalHexId;
            if (f.points >= this.getPetitionCost(factionId, pickGod)) {
                this.petitionGod(factionId, pickGod, targetCity);
            }
        }

        // 4. Move & attack with all living land & sea stacks
        const stackIds = this.stacks.filter(s => s.ownerId === factionId).map(s => s.id);
        for (const sid of stackIds) {
            if (this.gameOver) break;
            const stack = this.getStack(sid);
            if (!stack || stack.mpLeft <= 0) continue;

            // Oracle Divination if carrying an Oracle and hidden relics remain
            if ((stack.units.oracle || 0) > 0 && stack.mpLeft >= 1 && this.rng() < 0.5) {
                this.divineRelics(stack.id);
            }

            const isNaval = (stack.units.boat || 0) > 0;
            if (isNaval) continue; // Keep boats guarding coastal ports in AI v1

            // Wait to assemble a small striking force if alone at a city with < 3 combat troops and no relics
            const cityHere = this.getCity(stack.hexId);
            if (cityHere && cityHere.ownerId === factionId && stack.relics.length === 0 && totalCombatUnits(stack.units) < 3) {
                continue;
            }

            // Pick strategic destination:
            // Priority A: Escort carried Mythic Relic straight back to Home Capital!
            let goalHexId = null;
            if (stack.relics.length > 0 && stack.hexId !== f.capitalHexId) {
                goalHexId = f.capitalHexId;
            } else {
                // Priority B: Revealed Relic city, else nearest unowned/hostile reachable City-State
                const curCoord = hexIdToCoord(stack.hexId);
                const candidateCities = Object.values(this.cities).filter(c =>
                    c.ownerId !== factionId && !this.areAllied(c.ownerId, factionId)
                );
                candidateCities.sort((a, b) => {
                    const aRelic = f.revealedRelicCities.includes(a.hexId) ? -12 : 0;
                    const bRelic = f.revealedRelicCities.includes(b.hexId) ? -12 : 0;
                    const aUnsearched = !a.searched ? -3 : 0;
                    const bUnsearched = !b.searched ? -3 : 0;
                    const da = hexDistance(curCoord.col, curCoord.row, a.col, a.row) + aRelic + aUnsearched;
                    const db = hexDistance(curCoord.col, curCoord.row, b.col, b.row) + bRelic + bUnsearched;
                    return da - db;
                });

                for (const cand of candidateCities.slice(0, 6)) {
                    const route = findHexPath(stack.hexId, cand.hexId, 'land');
                    if (route.reachable) {
                        goalHexId = cand.hexId;
                        break;
                    }
                }
            }

            if (!goalHexId) continue;
            const pathRes = findHexPath(stack.hexId, goalHexId, 'land');
            if (!pathRes.reachable || pathRes.path.length < 2) continue;

            // Advance along the optimal A* path as far as MP allows
            const reachable = this.getReachableHexes(stack.id);
            let bestStepHex = null;
            for (let i = pathRes.path.length - 1; i >= 1; i--) {
                const hid = pathRes.path[i].hexId;
                const rEntry = reachable.get(hid);
                if (!rEntry) continue;
                // Avoid reckless attack into a strong garrison if heavily outnumbered
                if (rEntry.isAttack) {
                    const c = this.getCity(hid);
                    const enemies = this.stacks.filter(s => s.hexId === hid && s.ownerId !== factionId);
                    const defCount = enemies.length > 0
                        ? enemies.reduce((s, e) => s + totalCombatUnits(e.units), 0)
                        : (c && !c.ownerId ? totalCombatUnits(c.garrison) : 0);
                    if (totalCombatUnits(stack.units) + (stack.units.hero || 0) * 2 < defCount) {
                        continue;
                    }
                }
                bestStepHex = hid;
                break;
            }

            if (bestStepHex) {
                this.moveOrAttackStack(stack.id, bestStepHex);
            }
        }

        if (autoEndTurn && !this.gameOver) {
            this.endTurn();
        }
    }

    // --- Save / Load Serialization ---
    serializeState() {
        return JSON.stringify({
            version: 1,
            seed: this.seed,
            fogOfWar: this.fogOfWar,
            balancedMode: this.balancedMode,
            wrathOfGods: this.wrathOfGods,
            wrathCooldown: this.wrathCooldown,
            wrathTriggers: this.wrathTriggers,
            openingDraft: this.openingDraft,
            draftTokensPerPlayer: this.draftTokensPerPlayer,
            phase: this.phase,
            draftRemaining: this.draftRemaining,
            territory: this.territory,
            maxTurns: this.maxTurns,
            round: this.round,
            currentFactionIndex: this.currentFactionIndex,
            gameOver: this.gameOver,
            winnerId: this.winnerId,
            victoryType: this.victoryType,
            victorySummary: this.victorySummary,
            nextStackId: this.nextStackId,
            nextDelegationId: this.nextDelegationId,
            activeGod: this.activeGod,
            delegations: this.delegations,
            alliances: this.alliances,
            hostages: this.hostages,
            log: this.log,
            factions: this.factions.map(f => ({ ...f, explored: Array.from(f.explored) })),
            cities: this.cities,
            stacks: this.stacks
        });
    }

    loadState(jsonStr) {
        const data = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
        if (!data || data.version !== 1 || !Array.isArray(data.factions) || !data.cities) {
            throw new Error('Invalid Theogny save payload.');
        }
        this.seed = data.seed ?? 480;
        this.rng = createSeededRng(this.seed + (data.round || 1) * 97);
        this.fogOfWar = Boolean(data.fogOfWar);
        this.balancedMode = Boolean(data.balancedMode);
        this.wrathOfGods = Boolean(data.wrathOfGods);
        this.wrathCooldown = data.wrathCooldown ?? 0;
        this.wrathTriggers = data.wrathTriggers ?? 0;
        this.openingDraft = Boolean(data.openingDraft);
        this.draftTokensPerPlayer = data.draftTokensPerPlayer ?? 6;
        this.phase = data.phase || 'PLAY';
        this.draftRemaining = data.draftRemaining || {};
        this.territory = data.territory || {};
        this.maxTurns = data.maxTurns ?? DEFAULT_MAX_TURNS;
        this.round = data.round ?? 1;
        this.currentFactionIndex = data.currentFactionIndex ?? 0;
        this.gameOver = Boolean(data.gameOver);
        this.winnerId = data.winnerId ?? null;
        this.victoryType = data.victoryType ?? null;
        this.victorySummary = data.victorySummary ?? '';
        this.nextStackId = data.nextStackId ?? 1;
        this.nextDelegationId = data.nextDelegationId ?? 1;
        this.activeGod = data.activeGod ?? null;
        this.delegations = data.delegations ?? [];
        this.alliances = data.alliances ?? [];
        this.hostages = data.hostages ?? [];
        this.log = data.log ?? [];
        this.factions = data.factions.map(f => ({ ...f, explored: new Set(f.explored || []) }));
        this.cities = data.cities;
        this.stacks = data.stacks ?? [];
        this.events = [];
        return true;
    }

    getSnapshot() {
        const cur = this.getCurrentFaction();
        return {
            round: this.round,
            currentFactionId: cur?.id,
            currentFactionName: cur?.name,
            gameOver: this.gameOver,
            winnerId: this.winnerId,
            victoryType: this.victoryType,
            activeGod: this.activeGod ? { ...this.activeGod } : null,
            stackCount: this.stacks.length,
            factions: this.factions.map(f => ({
                id: f.id,
                name: f.name,
                alive: f.alive,
                isAI: f.isAI,
                points: f.points,
                piety: Math.round(f.piety),
                cities: this.getOwnedCities(f.id).length,
                regions: this.getControlledRegions(f.id).length,
                relicScore: this.getRelicVictoryScore(f.id),
                securedRelics: f.securedRelics.slice(),
                glory: this.getGloryScore(f.id)
            }))
        };
    }
}
