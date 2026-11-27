/**
 * @file WizardsQuest/wizardsquest-engine.js
 * @description Pure zero-DOM game engine for Wizard's Quest (3rd Edition Rules).
 * Consolidates map geometry & names from map.xml / wq3-wq4, petition deck from cards.xml,
 * and fixes all gameplay, combat, AI, treasure, and win-condition bugs from wq6-wq7.
 */

export const PHASE = Object.freeze({
    SETUP_PLAYERS: -1,
    SETUP_CASTLE: 0,
    SETUP_ORC_FILL: 1,
    SETUP_PLAYER_CLAIM: 2,
    SETUP_TREASURE: 3,
    SETUP_REINFORCE: 4,
    ORC_PHASE: 5,
    DRAGON_PHASE: 6,
    WIZARD_PHASE: 7,
    PLAYER_TURN: 8,
    GAME_OVER: 9
});

export const TREASURE_TYPES = Object.freeze(['Crown', 'Ring', 'Chest']);

export const SPECIAL_COSTS = Object.freeze({
    hero: 2,
    sorcerer: 3
});

export const STRUCTURES = Object.freeze([
    { type: 'bridge', from: '1,2', to: '1,4', name: 'Dewbury Bridge' },
    { type: 'bridge', from: '2,2', to: '2,3', name: 'Portston Bridge' },
    { type: 'tunnel', from: '3,2', to: '5,6', name: 'The Great Tunnel' }
]);

export const WATER_BODIES = Object.freeze([
    { id: 'sea', name: 'Sea of Marnon', poly: '53,20 54,23 53,27 54,32 58,33 59,36 65,36 70,24 71,19 66,18 59,18' },
    { id: 'river', name: 'Amnon River', poly: '7,36 10,37 17,39 24,40 28,42 29,39 17,36 9,33' }
]);

/**
 * Full 6-region, 36-territory, 8-castle map of Marnon.
 * Restores authentic names from map.xml & wq4, with the wq3 vertex fix on 2,3 (Sheep Meade: 17,36).
 */
export const MAP_DATA = Object.freeze({
    regions: [
        {
            id: 1, name: 'Golden Dunes', type: 'plain', color: '#f1c40f',
            territories: [
                { id: '1,1', name: 'Lair of the Lizard', poly: '4,57 7,60 12,60 11,54 4,50' },
                { id: '1,2', name: 'Dewbury', poly: '4,50 11,54 14,52 10,44 10,37 7,36 3,36 2,42 5,45' },
                { id: '1,3', name: 'Hidden Hollow', poly: '14,52 17,52 17,47 15,43 17,39 10,37 10,44' },
                { id: '1,4', name: 'Melting Sands', poly: '4,32 9,33 17,36 17,33 15,29 6,26' },
                { id: '1,5', name: 'Britton', poly: '6,26 15,29 16,23 13,19 5,21' },
                { id: '1,6', name: 'Red Dune', poly: '5,21 13,19 14,15 12,8 2,17' }
            ]
        },
        {
            id: 2, name: 'Whispery Meadow', type: 'plain', color: '#2ecc71',
            territories: [
                { id: '2,1', name: 'Heatherlawn', poly: '15,43 17,47 21,48 24,40 17,39' },
                { id: '2,2', name: 'Portston Moor', poly: '21,48 26,51 30,60 36,59 36,55 30,48 31,43 28,42 24,40' },
                { id: '2,3', name: 'Sheep Meade', poly: '17,33 17,36 29,39 32,41 32,39 32,35 28,34 29,30 25,31' },
                { id: '2,4', name: 'Gaudy Greene', poly: '17,33 25,31 29,30 31,28 29,24 24,23 16,23 15,29' },
                { id: '2,5', name: 'Oxleaf', poly: '13,19 16,23 24,23 25,20 29,15 26,15 22,16 14,15' },
                { id: '2,6', name: 'Orc Hill', poly: '14,15 22,16 22,10 18,8 12,8' }
            ]
        },
        {
            id: 3, name: 'Misty Forest', type: 'forest', color: '#27ae60',
            territories: [
                { id: '3,1', name: 'Moss Glen', poly: '31,28 39,29 42,28 43,26 38,20 34,22 29,24' },
                { id: '3,2', name: 'Marls Gate', poly: '24,23 29,24 34,22 38,20 39,17 37,12 32,10 31,13 29,15 25,20' },
                { id: '3,3', name: 'Maplevale', poly: '32,10 37,12 42,10 42,8 42,4 40,2 36,1 32,4' },
                { id: '3,4', name: 'Pembroke', poly: '38,20 43,26 45,25 47,25 47,21 45,19 46,15 42,10 37,12 39,17' },
                { id: '3,5', name: 'North Hemp', poly: '42,8 42,10 46,15 50,13 52,14 54,11 52,8' },
                { id: '3,6', name: 'South Hemp', poly: '42,8 52,8 55,2 46,3 42,4' }
            ]
        },
        {
            id: 4, name: 'Field of the Fallen', type: 'plain', color: '#e74c3c',
            territories: [
                { id: '4,1', name: 'Cattle Meade', poly: '45,19 47,21 53,20 59,18 52,14 50,13 46,15' },
                { id: '4,2', name: 'Dread Moor', poly: '52,14 59,18 66,18 69,15 62,11 57,12 54,11' },
                { id: '4,3', name: 'Dragonhead', poly: '62,11 69,15 72,14 73,9 72,4 68,8 63,7' },
                { id: '4,4', name: 'Radner Fen', poly: '66,18 69,15 72,14 76,17 76,23 78,27 78,33 79,38 76,38 72,33 73,27 70,24 71,19' },
                { id: '4,5', name: 'Sadbury', poly: '65,36 70,24 73,27 72,33 69,39 66,39' },
                { id: '4,6', name: 'Fernham', poly: '72,33 76,38 74,41 74,46 72,46 71,42 69,39' }
            ]
        },
        {
            id: 5, name: 'Ancient Forest', type: 'forest', color: '#8e44ad',
            territories: [
                { id: '5,1', name: 'Spruceton', poly: '17,47 21,48 26,51 30,60 30,66 25,64 20,63 21,54 17,52' },
                { id: '5,2', name: 'Fingel', poly: '30,60 36,59 46,59 53,62 53,66 30,66' },
                { id: '5,3', name: 'Sunken Dale', poly: '46,59 46,55 51,49 55,50 59,52 57,57 53,62' },
                { id: '5,4', name: 'Bentwood', poly: '53,62 57,57 59,52 55,50 58,46 64,44 65,48 66,54 65,60 58,64 53,66' },
                { id: '5,5', name: 'Castleton', poly: '65,48 64,44 66,39 69,39 71,42' },
                { id: '5,6', name: 'Earthen Pass', poly: '65,48 71,42 72,46 74,46 77,47 76,52 71,54 66,54' }
            ]
        },
        {
            id: 6, name: 'Crystal Mountains', type: 'mountain', color: '#95a5a6',
            territories: [
                { id: '6,1', name: 'Blood Rock', poly: '32,35 32,39 36,39 42,33 42,28 39,29 37,33' },
                { id: '6,2', name: 'Haven', poly: '32,39 32,41 37,42 31,43 30,48 36,45 43,40 46,33 45,25 43,26 42,28 42,33 36,39' },
                { id: '6,3', name: 'Kilgarren', poly: '30,48 36,45 41,48 49,42 53,40 51,49 46,55 41,53 36,55' },
                { id: '6,4', name: 'Flintshire', poly: '36,45 41,48 49,42 50,33 50,28 48,28 47,25 45,25 46,33 43,40' },
                { id: '6,5', name: 'Windfor', poly: '49,42 50,33 50,28 53,27 54,32 58,33 53,40' },
                { id: '6,6', name: 'Brecknock', poly: '53,40 58,33 59,36 57,43 58,46 55,50 51,49' }
            ]
        }
    ],
    castles: [
        { id: 'C1', name: 'Castle 1 (Westgate)', poly: '12,60 16,63 20,63 21,54 17,52 14,52 11,54' },
        { id: 'C2', name: 'Castle 2 (Northwatch)', poly: '23,6 22,10 22,16 26,15 29,15 31,13 32,10 32,4' },
        { id: 'C3', name: 'Castle 3 (Riverkeep)', poly: '29,30 28,34 32,35 37,33 39,29 31,28' },
        { id: 'C4', name: 'Castle 4 (Southhold)', poly: '36,59 46,59 46,55 41,53 36,55' },
        { id: 'C5', name: 'Castle 5 (Marnon Keep)', poly: '47,21 47,25 48,28 50,28 53,27 54,23 53,20' },
        { id: 'C6', name: 'Castle 6 (Hempstead)', poly: '52,8 55,2 57,5 63,7 62,11 57,12 54,11' },
        { id: 'C7', name: 'Castle 7 (Seacrest)', poly: '57,43 59,36 65,36 66,39 64,44 58,46' },
        { id: 'C8', name: 'Castle 8 (Eastspire)', poly: '74,46 74,41 76,38 79,38 80,43 77,47' }
    ]
});

/**
 * 100% symmetric 44-node adjacency graph (fixes C8 -> 5,5 asymmetry from map.xml / wq6-wq7).
 */
export const ADJACENCY = Object.freeze({
    'C1': ['1,1', '1,2', '1,3', '5,1'],
    'C2': ['2,5', '2,6', '3,2', '3,3'],
    'C3': ['2,3', '2,4', '3,1', '6,1'],
    'C4': ['2,2', '5,2', '5,3', '6,3'],
    'C5': ['3,4', '4,1', '6,4', '6,5'],
    'C6': ['3,5', '3,6', '4,2', '4,3'],
    'C7': ['4,5', '5,4', '5,5', '6,6'],
    'C8': ['4,4', '4,6', '5,6'],
    '1,1': ['1,2', 'C1'],
    '1,2': ['1,1', '1,3', '1,4', 'C1'],
    '1,3': ['1,2', 'C1', '2,1', '5,1'],
    '1,4': ['1,2', '1,5', '2,3', '2,4'],
    '1,5': ['1,4', '1,6', '2,4', '2,5'],
    '1,6': ['1,5', '2,5', '2,6'],
    '2,1': ['1,3', '5,1', '2,2'],
    '2,2': ['2,1', '5,1', '5,2', '2,3', '6,3', '6,2', 'C4'],
    '2,3': ['1,4', '2,4', '2,2', '6,1', '6,2', 'C3'],
    '2,4': ['2,5', '2,3', '3,1', '3,2', '1,4', '1,5', 'C3'],
    '2,5': ['2,4', '2,6', '1,5', '1,6', '3,2', 'C2'],
    '2,6': ['2,5', '1,6', 'C2'],
    '3,1': ['C3', '3,2', '3,4', '6,1', '6,2', '2,4'],
    '3,2': ['C2', '3,3', '3,1', '3,4', '2,4', '2,5', '5,6'],
    '3,3': ['C2', '3,2', '3,4', '3,5', '3,6'],
    '3,4': ['C5', '3,1', '3,2', '3,3', '3,5', '4,1', '6,2', '6,4'],
    '3,5': ['C6', '3,3', '3,4', '3,6', '4,1', '4,2'],
    '3,6': ['C6', '3,3', '3,5'],
    '4,1': ['C5', '3,4', '3,5', '4,2'],
    '4,2': ['C6', '3,5', '4,1', '4,3', '4,4'],
    '4,3': ['C6', '4,2', '4,4'],
    '4,4': ['4,2', '4,3', '4,5', '4,6', 'C8'],
    '4,5': ['4,4', '4,6', '5,5', 'C7'],
    '4,6': ['4,4', '4,5', '5,5', '5,6', 'C8'],
    '5,1': ['C1', '2,1', '2,2', '1,3', '5,2'],
    '5,2': ['C4', '5,3', '5,4', '5,1', '2,2'],
    '5,3': ['C4', '5,2', '5,4', '6,3', '6,6'],
    '5,4': ['C7', '5,2', '5,3', '5,5', '5,6', '6,6'],
    '5,5': ['4,6', '4,5', '5,4', '5,6', 'C7'],
    '5,6': ['4,6', '5,4', '5,5', '3,2', 'C8'],
    '6,1': ['6,2', '2,3', '3,1', 'C3'],
    '6,2': ['6,1', '6,3', '6,4', '2,3', '2,2', '3,1', '3,4'],
    '6,3': ['2,2', '6,4', '6,2', '6,5', '6,6', 'C4', '5,3'],
    '6,4': ['3,4', '6,3', '6,2', '6,5', 'C5'],
    '6,5': ['6,3', '6,4', '6,6', 'C5'],
    '6,6': ['6,3', '6,5', '5,3', '5,4', 'C7']
});

/**
 * Petition Cards adapted from the original 2015 Java prototype's cards.xml.
 */
export const PETITION_CARDS = Object.freeze([
    { id: 1, text: 'Wizard grants +1 man & rally fervor.', men: 1 },
    { id: 2, text: 'Wizard grants +2 men & battle blessing.', men: 2 },
    { id: 3, text: 'Wizard grants +4 reinforcements.', men: 4 },
    { id: 4, text: 'Wizard grants +3 reinforcements.', men: 3 },
    { id: 5, text: 'Wizard grants +2 reinforcements.', men: 2 },
    { id: 6, text: 'Wizard grants +1 reinforcement & coastal supplies.', men: 1 },
    { id: 7, text: 'Wizard favors your banner: +3 reinforcements.', men: 3 },
    { id: 8, text: 'Quiet omen: standard reinforcements this turn.', men: 0 },
    { id: 9, text: 'Wizard levies a tithe: -1 reinforcement this turn.', men: -1 },
    { id: 10, text: 'Wizard levies a heavy tithe: -2 reinforcements this turn.', men: -2 }
]);

// Fast lookup table for territory/castle metadata
const TERRITORY_META = new Map();
for (const region of MAP_DATA.regions) {
    for (const terr of region.territories) {
        TERRITORY_META.set(terr.id, {
            id: terr.id,
            name: terr.name,
            regionId: region.id,
            regionName: region.name,
            terrain: region.type,
            color: region.color,
            poly: terr.poly,
            isCastle: false
        });
    }
}
for (const castle of MAP_DATA.castles) {
    TERRITORY_META.set(castle.id, {
        id: castle.id,
        name: castle.name,
        regionId: 0,
        regionName: 'Fortress',
        terrain: 'castle',
        color: '#34495e',
        poly: castle.poly,
        isCastle: true
    });
}

export function getTerritoryMeta(id) {
    return TERRITORY_META.get(id) || null;
}

export function getAllTerritoryIds() {
    return Array.from(TERRITORY_META.keys());
}

export function isStructureCrossing(fromId, toId) {
    return STRUCTURES.some(s =>
        (s.from === fromId && s.to === toId) || (s.from === toId && s.to === fromId)
    );
}

/** Deterministic PRNG (Mulberry32) */
export function createRng(seed) {
    let a = (seed >>> 0) || 1;
    return function next() {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export class WizardsQuestEngine {
    constructor({ seed = null } = {}) {
        this.seed = seed;
        this.rng = seed !== null ? createRng(seed) : Math.random;
        this.reset();
    }

    reset(seed = this.seed) {
        this.seed = seed;
        this.rng = seed !== null ? createRng(seed) : Math.random;
        this.players = [];
        this.currentPlayerIdx = 0;
        this.phase = PHASE.SETUP_PLAYERS;
        this.territoryState = {};
        this.turnCount = 1;
        this.selectedSource = null;
        this.inspectedId = null;
        this.placementMode = null; // null | 'hero' | 'sorcerer'
        this.hidingPlayerIdx = 0;
        this.winner = null;
        this.lastBattle = null;
        this.lastCard = null;
        this.logs = [];
        this.petitionDeck = [];
        this.initMapState();
        this.refillPetitionDeck();
    }

    initMapState() {
        this.territoryState = {};
        for (const [id, meta] of TERRITORY_META.entries()) {
            this.territoryState[id] = {
                id,
                owner: null, // null | 'orc' | playerId (number)
                count: 0,
                isCastle: meta.isCastle,
                dragon: false,
                wizard: false,
                treasures: [], // [{ type, owner }]
                hero: false,
                sorcerer: false
            };
        }
    }

    refillPetitionDeck() {
        this.petitionDeck = PETITION_CARDS.map(c => ({ ...c }));
        for (let i = this.petitionDeck.length - 1; i > 0; i--) {
            const j = Math.floor(this.rng() * (i + 1));
            [this.petitionDeck[i], this.petitionDeck[j]] = [this.petitionDeck[j], this.petitionDeck[i]];
        }
    }

    drawPetitionCard() {
        if (this.petitionDeck.length === 0) this.refillPetitionDeck();
        const card = this.petitionDeck.pop();
        this.lastCard = card;
        return card;
    }

    rollDie(sides = 6) {
        return Math.floor(this.rng() * sides) + 1;
    }

    log(text, kind = 'entry') {
        this.logs.push({ text, kind, turn: this.turnCount });
        if (this.logs.length > 250) this.logs.shift();
    }

    addPlayer(type, color, name) {
        const player = {
            id: this.players.length,
            type, // 'human' | 'ai'
            color,
            name: (name || `Player ${this.players.length + 1}`).trim(),
            treasuresFound: 0,
            menAvailable: 0,
            treasuresToHide: [],
            isAlive: true,
            searchedTerritories: []
        };
        this.players.push(player);
        return player;
    }

    hasPlayerSearched(playerId, territoryId) {
        const p = this.getPlayerById(playerId);
        if (!p || !Array.isArray(p.searchedTerritories)) return false;
        return p.searchedTerritories.includes(territoryId);
    }

    markTerritorySearched(playerId, territoryId) {
        const p = this.getPlayerById(playerId);
        if (!p) return;
        if (!Array.isArray(p.searchedTerritories)) p.searchedTerritories = [];
        if (!p.searchedTerritories.includes(territoryId)) {
            p.searchedTerritories.push(territoryId);
        }
    }

    startGame(playerConfigs) {
        this.reset(this.seed);
        for (const cfg of playerConfigs) {
            if (cfg.type && cfg.type !== 'none') {
                this.addPlayer(cfg.type, cfg.color, cfg.name);
            }
        }
        if (this.players.length < 2) {
            return { ok: false, error: 'At least 2 players are required.' };
        }
        this.phase = PHASE.SETUP_CASTLE;
        this.currentPlayerIdx = 0;
        this.log('Setup: Claim Castles', 'turn');
        return { ok: true };
    }

    getCurrentPlayer() {
        if (this.phase === PHASE.SETUP_TREASURE) {
            return this.players[this.hidingPlayerIdx] || null;
        }
        return this.players[this.currentPlayerIdx] || null;
    }

    getPlayerById(id) {
        return this.players.find(p => p.id === id) || null;
    }

    setOwner(id, owner, count) {
        const t = this.territoryState[id];
        if (!t) return;
        t.owner = owner;
        t.count = count;
        if (owner === null || count <= 0) {
            t.count = 0;
            t.owner = null;
            t.hero = false;
            t.sorcerer = false;
        }
    }

    hasEmptyTerritories() {
        return Object.values(this.territoryState).some(t => t.owner === null);
    }

    getPlayerTerritories(playerId) {
        return Object.values(this.territoryState).filter(t => t.owner === playerId);
    }

    getValidTargets(fromId) {
        if (this.phase !== PHASE.PLAYER_TURN) return [];
        const p = this.players[this.currentPlayerIdx];
        const source = this.territoryState[fromId];
        if (!p || !source || source.owner !== p.id || source.count <= 1 || p.menAvailable > 0) {
            return [];
        }
        return (ADJACENCY[fromId] || []).slice();
    }

    calculateCombatScore(territoryId, isDefender, fromId = null) {
        const t = this.territoryState[territoryId];
        if (!t) return 0;
        let score = Math.min(Math.max(t.count, 0), 4);
        if (t.hero) score += 1;
        if (t.sorcerer) score += 2;
        if (isDefender) {
            const meta = getTerritoryMeta(territoryId);
            if (meta && (meta.terrain === 'forest' || meta.terrain === 'mountain')) score += 1;
            if (meta && meta.isCastle) score += 2;
            if (fromId && isStructureCrossing(fromId, territoryId)) score += 2;
        }
        return Math.min(6, Math.max(1, score));
    }

    nextPlayerLoop() {
        if (this.players.length === 0) return;
        this.currentPlayerIdx = (this.currentPlayerIdx + 1) % this.players.length;
    }

    performOrcSetup() {
        this.log('Setup: Orc Invasion', 'turn');
        for (const id of getAllTerritoryIds()) {
            const t = this.territoryState[id];
            if (t.isCastle && t.owner === null) {
                this.setOwner(id, 'orc', 2);
            }
        }
        for (const region of MAP_DATA.regions) {
            const empty = region.territories.filter(tr => this.territoryState[tr.id].owner === null);
            let picks = 0;
            while (picks < 2 && empty.length > 0) {
                const idx = Math.floor(this.rng() * empty.length);
                const chosen = empty.splice(idx, 1)[0];
                this.setOwner(chosen.id, 'orc', 2);
                picks++;
            }
        }
        this.phase = PHASE.SETUP_PLAYER_CLAIM;
        this.currentPlayerIdx = 0;
        this.log('Setup: Claim Remaining Territories', 'turn');
    }

    setupTreasurePhase() {
        for (let i = 0; i < this.players.length; i++) {
            const p = this.players[i];
            // A player's own territories cannot hold their hidden treasures
            for (const owned of this.getPlayerTerritories(p.id)) {
                this.markTerritorySearched(p.id, owned.id);
            }
            const target = this.players[(i + 1) % this.players.length];
            p.treasuresToHide = TREASURE_TYPES.map(type => ({
                type,
                owner: target.id
            }));
        }
        this.hidingPlayerIdx = 0;
        this.log('Setup: Hide Treasures', 'turn');
    }

    beginSetupReinforcements() {
        this.phase = PHASE.SETUP_REINFORCE;
        for (const p of this.players) {
            p.menAvailable = 5;
        }
        this.currentPlayerIdx = 0;
        this.placementMode = null;
        this.log('Setup: Initial Reinforcements', 'turn');
    }

    advanceAfterSetupAction() {
        if (this.phase === PHASE.SETUP_CASTLE) {
            const allHaveCastle = this.players.every(p =>
                Object.values(this.territoryState).some(t => t.owner === p.id && t.isCastle)
            );
            if (allHaveCastle) {
                this.phase = PHASE.SETUP_ORC_FILL;
                this.performOrcSetup();
            } else {
                this.nextPlayerLoop();
            }
        } else if (this.phase === PHASE.SETUP_PLAYER_CLAIM) {
            if (!this.hasEmptyTerritories()) {
                this.phase = PHASE.SETUP_TREASURE;
                this.setupTreasurePhase();
            } else {
                this.nextPlayerLoop();
            }
        } else if (this.phase === PHASE.SETUP_TREASURE) {
            if (this.hidingPlayerIdx >= this.players.length) {
                this.beginSetupReinforcements();
            }
        } else if (this.phase === PHASE.SETUP_REINFORCE) {
            if (this.players.every(p => p.menAvailable === 0)) {
                this.log('--- TURN 1 START ---', 'turn');
                this.phase = PHASE.ORC_PHASE;
            } else {
                let guard = 0;
                while (this.players[this.currentPlayerIdx].menAvailable === 0 && guard < this.players.length) {
                    this.nextPlayerLoop();
                    guard++;
                }
            }
        }
    }

    /**
     * Automates all remaining setup phases so players can jump straight into Turn 1 if desired.
     */
    autoFinishSetup() {
        let safety = 0;
        while (this.phase >= PHASE.SETUP_CASTLE && this.phase <= PHASE.SETUP_REINFORCE && safety < 400) {
            this.performAutoSetupStep();
            safety++;
        }
    }

    performAutoSetupStep() {
        if (this.phase === PHASE.SETUP_CASTLE) {
            const emptyCastles = MAP_DATA.castles.filter(c => this.territoryState[c.id].owner === null);
            if (emptyCastles.length > 0) {
                const choice = emptyCastles[Math.floor(this.rng() * emptyCastles.length)];
                this.handleTerritoryClick(choice.id);
            }
        } else if (this.phase === PHASE.SETUP_PLAYER_CLAIM) {
            const p = this.players[this.currentPlayerIdx];
            const emptyIds = getAllTerritoryIds().filter(id => this.territoryState[id].owner === null);
            if (emptyIds.length === 0) {
                this.advanceAfterSetupAction();
                return;
            }
            // Prefer empty territories adjacent to player's existing land
            const owned = new Set(this.getPlayerTerritories(p.id).map(t => t.id));
            const adjEmpty = emptyIds.filter(id => (ADJACENCY[id] || []).some(n => owned.has(n)));
            const pool = adjEmpty.length > 0 ? adjEmpty : emptyIds;
            const choice = pool[Math.floor(this.rng() * pool.length)];
            this.handleTerritoryClick(choice);
        } else if (this.phase === PHASE.SETUP_TREASURE) {
            const hider = this.players[this.hidingPlayerIdx];
            if (!hider || hider.treasuresToHide.length === 0) {
                this.hidingPlayerIdx++;
                this.advanceAfterSetupAction();
                return;
            }
            const treasure = hider.treasuresToHide[0];
            const candidates = getAllTerritoryIds().filter(id => {
                const t = this.territoryState[id];
                return t.owner !== treasure.owner && t.treasures.length === 0;
            });
            // Prefer Orc castles/mountains for tougher defense
            const orcHard = candidates.filter(id => {
                const t = this.territoryState[id];
                const meta = getTerritoryMeta(id);
                return t.owner === 'orc' && (meta.isCastle || meta.terrain === 'mountain');
            });
            const orcAny = candidates.filter(id => this.territoryState[id].owner === 'orc');
            const pool = orcHard.length > 0 ? orcHard : (orcAny.length > 0 ? orcAny : candidates);
            const fallback = getAllTerritoryIds().filter(id => this.territoryState[id].owner !== treasure.owner);
            const list = pool.length > 0 ? pool : fallback;
            const choice = list[Math.floor(this.rng() * list.length)];
            this.handleTerritoryClick(choice);
        } else if (this.phase === PHASE.SETUP_REINFORCE) {
            const p = this.players[this.currentPlayerIdx];
            if (p.menAvailable <= 0) {
                this.advanceAfterSetupAction();
                return;
            }
            const owned = this.getPlayerTerritories(p.id);
            const border = owned.filter(t => (ADJACENCY[t.id] || []).some(n => this.territoryState[n].owner !== p.id));
            const pool = border.length > 0 ? border : owned;
            if (pool.length > 0) {
                const choice = pool[Math.floor(this.rng() * pool.length)];
                this.handleTerritoryClick(choice.id);
            } else {
                p.menAvailable = 0;
                this.advanceAfterSetupAction();
            }
        }
    }

    /**
     * Executes one automated environmental phase (Orc -> Dragon -> Wizard -> Player Turn).
     * Returns the phase that was just executed.
     */
    stepAutoPhase() {
        if (this.phase === PHASE.ORC_PHASE) {
            this.handleOrcPhase();
            if (!this.checkWinCondition()) {
                this.phase = PHASE.DRAGON_PHASE;
            }
            return PHASE.ORC_PHASE;
        }
        if (this.phase === PHASE.DRAGON_PHASE) {
            this.handleDragonPhase();
            if (!this.checkWinCondition()) {
                this.phase = PHASE.WIZARD_PHASE;
            }
            return PHASE.DRAGON_PHASE;
        }
        if (this.phase === PHASE.WIZARD_PHASE) {
            this.handleWizardPhase();
            this.checkWinCondition();
            if (this.phase !== PHASE.GAME_OVER) {
                this.phase = PHASE.PLAYER_TURN;
                this.currentPlayerIdx = 0;
                this.advanceToNextLivingPlayer(false);
                if (this.phase === PHASE.PLAYER_TURN) {
                    this.startPlayerTurn();
                }
            }
            return PHASE.WIZARD_PHASE;
        }
        return null;
    }

    runAllAutoPhases() {
        let guard = 0;
        while ((this.phase === PHASE.ORC_PHASE || this.phase === PHASE.DRAGON_PHASE || this.phase === PHASE.WIZARD_PHASE) && guard < 5) {
            this.stepAutoPhase();
            guard++;
        }
    }

    handleOrcPhase() {
        this.log('Phase: Orc Invasion & Frenzy', 'turn');
        // Snapshot orc territories to avoid mutating newly conquered tiles during same pass
        const orcIds = getAllTerritoryIds().filter(id => this.territoryState[id].owner === 'orc');
        for (const id of orcIds) {
            const t = this.territoryState[id];
            if (t.owner !== 'orc') continue;
            if (t.count < 4) {
                t.count++;
            } else {
                const adj = ADJACENCY[id] || [];
                const enemies = adj.filter(nid => this.territoryState[nid].owner !== 'orc');
                if (enemies.length > 0) {
                    const targetId = enemies[Math.floor(this.rng() * enemies.length)];
                    const target = this.territoryState[targetId];
                    const tName = getTerritoryMeta(targetId)?.name || targetId;
                    const sName = getTerritoryMeta(id)?.name || id;
                    if (target.owner === null || target.count <= 0) {
                        this.setOwner(targetId, 'orc', 2);
                        this.log(`Orcs expand from ${sName} into empty ${tName}.`, 'battle');
                    } else {
                        const orcRoll = this.rollDie();
                        const defScore = this.calculateCombatScore(targetId, true, id);
                        const defRoll = this.rollDie();
                        const orcHit = orcRoll <= 4;
                        const defHit = defRoll <= defScore;
                        if (orcHit) target.count--;
                        if (defHit && t.count > 1) t.count--;
                        if (target.count <= 0) {
                            this.setOwner(targetId, 'orc', 2);
                            this.log(`Orcs frenzy from ${sName} and capture ${tName}!`, 'battle');
                        } else if (orcHit) {
                            this.log(`Orcs raid ${tName} from ${sName} (-1 defender).`, 'battle');
                        }
                    }
                }
            }
        }
    }

    handleDragonPhase() {
        this.log('Phase: Dragon Rampage', 'turn');
        const allIds = getAllTerritoryIds();
        for (const id of allIds) this.territoryState[id].dragon = false;

        const loc = allIds[Math.floor(this.rng() * allIds.length)];
        const t = this.territoryState[loc];
        t.dragon = true;
        const name = getTerritoryMeta(loc)?.name || loc;
        this.log(`Dragon descends on ${name} (${loc})!`, 'battle');

        if (t.owner !== null && t.owner !== 'orc' && t.count > 0) {
            const roll = this.rollDie();
            const eaten = roll <= 5 ? Math.min(2, t.count) : 1;
            t.count -= eaten;
            this.log(`Dragon devours ${eaten} unit${eaten > 1 ? 's' : ''} at ${name}!`, 'battle');
            if (t.count <= 0) {
                this.setOwner(loc, null, 0);
                this.log(`${name} is left abandoned!`, 'battle');
            }
        }
    }

    handleWizardPhase() {
        this.log('Phase: The Wizard Appears', 'turn');
        const allIds = getAllTerritoryIds();
        for (const id of allIds) this.territoryState[id].wizard = false;

        const loc = allIds[Math.floor(this.rng() * allIds.length)];
        const t = this.territoryState[loc];
        t.wizard = true;
        const name = getTerritoryMeta(loc)?.name || loc;
        this.log(`Wizard visits ${name} (${loc}).`, 'setup');

        if (t.owner !== null && t.owner !== 'orc') {
            t.count += 2;
            const owner = this.getPlayerById(t.owner);
            this.log(`Wizard reinforces ${owner ? owner.name : 'player'} with +2 men at ${name}.`, 'setup');
        }
    }

    updateLivingPlayers() {
        for (const p of this.players) {
            p.isAlive = this.getPlayerTerritories(p.id).length > 0;
        }
    }

    advanceToNextLivingPlayer(stepFirst = true) {
        this.updateLivingPlayers();
        if (this.checkWinCondition()) return false;

        if (stepFirst) {
            this.currentPlayerIdx++;
        }
        while (this.currentPlayerIdx < this.players.length && !this.players[this.currentPlayerIdx].isAlive) {
            this.currentPlayerIdx++;
        }
        if (this.currentPlayerIdx >= this.players.length) {
            this.currentPlayerIdx = 0;
            this.turnCount++;
            this.log(`--- TURN ${this.turnCount} ---`, 'turn');
            this.phase = PHASE.ORC_PHASE;
            return false;
        }
        return true;
    }

    startPlayerTurn() {
        const p = this.players[this.currentPlayerIdx];
        if (!p) return;
        this.selectedSource = null;
        this.placementMode = null;
        this.log(`${p.name}'s Turn`, 'turn');

        const terrCount = this.getPlayerTerritories(p.id).length;
        const baseMen = Math.max(4, terrCount);
        const card = this.drawPetitionCard();
        const totalMen = Math.max(1, baseMen + card.men);
        p.menAvailable = totalMen;
        this.log(`Petition Card: "${card.text}" (${baseMen} base ${card.men >= 0 ? '+' : ''}${card.men} = ${totalMen} men)`, 'setup');
    }

    setPlacementMode(mode) {
        if (mode !== null && mode !== 'hero' && mode !== 'sorcerer') return false;
        const p = this.players[this.currentPlayerIdx];
        if (!p) return false;
        if (mode === null) {
            this.placementMode = null;
            return true;
        }
        const cost = SPECIAL_COSTS[mode];
        if (p.menAvailable < cost) {
            this.log(`Need ${cost} reinforcements to recruit a ${mode}.`);
            return false;
        }
        this.placementMode = this.placementMode === mode ? null : mode;
        if (this.placementMode) {
            this.log(`Recruiting ${mode} (${cost} men): click one of your territories to place.`, 'setup');
        }
        return true;
    }

    endPlayerTurn() {
        if (this.phase !== PHASE.PLAYER_TURN) return false;
        const p = this.players[this.currentPlayerIdx];
        if (!p || p.menAvailable > 0) return false;
        this.selectedSource = null;
        this.placementMode = null;

        const hasNextHumanOrAi = this.advanceToNextLivingPlayer(true);
        if (hasNextHumanOrAi && this.phase === PHASE.PLAYER_TURN) {
            this.startPlayerTurn();
        }
        return true;
    }

    handleTerritoryClick(id, options = {}) {
        const t = this.territoryState[id];
        if (!t) return { ok: false, reason: 'invalid_territory' };
        this.inspectedId = id;

        if (this.phase === PHASE.GAME_OVER) {
            return { ok: false, reason: 'game_over' };
        }

        const p = this.players[this.currentPlayerIdx];
        const meta = getTerritoryMeta(id);
        const label = meta ? `${meta.name} (${id})` : id;

        // 1. CASTLE SETUP
        if (this.phase === PHASE.SETUP_CASTLE) {
            if (t.isCastle && t.owner === null) {
                this.setOwner(id, p.id, 1);
                this.log(`${p.name} claims ${label}.`, 'setup');
                this.advanceAfterSetupAction();
                return { ok: true, action: 'claim_castle' };
            }
            return { ok: false, reason: 'must_claim_empty_castle' };
        }

        // 2. CLAIM EMPTY TERRITORY
        if (this.phase === PHASE.SETUP_PLAYER_CLAIM) {
            if (t.owner === null) {
                this.setOwner(id, p.id, 1);
                this.log(`${p.name} claims ${label}.`, 'setup');
                this.advanceAfterSetupAction();
                return { ok: true, action: 'claim_territory' };
            }
            return { ok: false, reason: 'territory_occupied' };
        }

        // 3. HIDE TREASURE
        if (this.phase === PHASE.SETUP_TREASURE) {
            const hider = this.players[this.hidingPlayerIdx];
            if (!hider || hider.treasuresToHide.length === 0) return { ok: false, reason: 'no_treasures_left' };
            const treasure = hider.treasuresToHide[0];
            if (t.owner === treasure.owner) {
                this.log("Cannot hide a treasure in its owner's own territory!");
                return { ok: false, reason: 'cannot_hide_in_owners_land' };
            }
            t.treasures.push(treasure);
            hider.treasuresToHide.shift();
            const ownerPlayer = this.getPlayerById(treasure.owner);
            this.log(`${hider.name} secretly hid ${ownerPlayer ? ownerPlayer.name : 'opponent'}'s ${treasure.type}.`, 'setup');
            if (hider.treasuresToHide.length === 0) {
                this.hidingPlayerIdx++;
            }
            this.advanceAfterSetupAction();
            return { ok: true, action: 'hide_treasure' };
        }

        // 4. REINFORCE (Setup or Turn Start)
        if (this.phase === PHASE.SETUP_REINFORCE || (this.phase === PHASE.PLAYER_TURN && p.menAvailable > 0)) {
            if (t.owner !== p.id) {
                return { ok: false, reason: 'not_your_territory' };
            }
            if (this.placementMode === 'hero') {
                if (t.hero) {
                    this.log(`${label} already has a Hero.`);
                    return { ok: false, reason: 'already_has_hero' };
                }
                if (p.menAvailable < SPECIAL_COSTS.hero) {
                    this.placementMode = null;
                    return { ok: false, reason: 'not_enough_men' };
                }
                t.hero = true;
                p.menAvailable -= SPECIAL_COSTS.hero;
                this.placementMode = null;
                this.log(`${p.name} recruited a Hero (+1) at ${label}.`, 'setup');
                if (p.menAvailable === 0 && this.phase === PHASE.SETUP_REINFORCE) {
                    this.advanceAfterSetupAction();
                }
                return { ok: true, action: 'place_hero' };
            }
            if (this.placementMode === 'sorcerer') {
                if (t.sorcerer) {
                    this.log(`${label} already has a Sorcerer.`);
                    return { ok: false, reason: 'already_has_sorcerer' };
                }
                if (p.menAvailable < SPECIAL_COSTS.sorcerer) {
                    this.placementMode = null;
                    return { ok: false, reason: 'not_enough_men' };
                }
                t.sorcerer = true;
                p.menAvailable -= SPECIAL_COSTS.sorcerer;
                this.placementMode = null;
                this.log(`${p.name} recruited a Sorcerer (+2) at ${label}.`, 'setup');
                if (p.menAvailable === 0 && this.phase === PHASE.SETUP_REINFORCE) {
                    this.advanceAfterSetupAction();
                }
                return { ok: true, action: 'place_sorcerer' };
            }

            t.count++;
            p.menAvailable--;
            this.log(`${p.name} reinforced ${label} (${t.count}).`);
            if (p.menAvailable === 0 && this.phase === PHASE.SETUP_REINFORCE) {
                this.advanceAfterSetupAction();
            }
            return { ok: true, action: 'reinforce' };
        }

        // 5. MOVE / ATTACK
        if (this.phase === PHASE.PLAYER_TURN && p.menAvailable === 0) {
            if (this.selectedSource === null) {
                if (t.owner === p.id && t.count > 1) {
                    this.selectedSource = id;
                    return { ok: true, action: 'select_source' };
                }
                if (t.owner === p.id && t.count <= 1) {
                    this.log(`Need at least 2 units in ${label} to move or attack.`);
                    return { ok: false, reason: 'need_two_units' };
                }
                return { ok: true, action: 'inspect' };
            }

            if (this.selectedSource === id) {
                this.selectedSource = null;
                return { ok: true, action: 'deselect' };
            }

            // Clicking another friendly territory that is NOT adjacent switches selection if it has >1 units
            const adj = ADJACENCY[this.selectedSource] || [];
            if (!adj.includes(id)) {
                if (t.owner === p.id && t.count > 1) {
                    this.selectedSource = id;
                    return { ok: true, action: 'select_source' };
                }
                this.log(`${label} is not adjacent to ${this.selectedSource}.`);
                return { ok: false, reason: 'not_adjacent' };
            }

            return this.resolveMove(this.selectedSource, id, options?.transferAmount ?? 1);
        }

        return { ok: true, action: 'inspect' };
    }

    computeTransferAmount(maxMovable, transferCount = 1) {
        if (maxMovable <= 0) return 0;
        if (transferCount === 'max') return maxMovable;
        if (transferCount === 'half') return Math.max(1, Math.ceil(maxMovable / 2));
        const n = Math.floor(Number(transferCount));
        if (!Number.isFinite(n) || n <= 1) return 1;
        return Math.min(maxMovable, n);
    }

    resolveMove(fromId, toId, transferCount = 1) {
        const adj = ADJACENCY[fromId] || [];
        if (!adj.includes(toId)) {
            return { ok: false, reason: 'not_adjacent' };
        }
        const source = this.territoryState[fromId];
        const target = this.territoryState[toId];
        const p = this.players[this.currentPlayerIdx];

        if (!source || !target || source.owner !== p.id) {
            this.selectedSource = null;
            return { ok: false, reason: 'invalid_source' };
        }
        if (source.count <= 1) {
            this.selectedSource = null;
            this.log('Must leave at least 1 unit behind.');
            return { ok: false, reason: 'need_two_units' };
        }

        // Friendly reinforcement transfer (supports batch transfer: 1, 'half', 'max', or numeric count)
        if (target.owner === p.id) {
            const amount = this.computeTransferAmount(source.count - 1, transferCount);
            source.count -= amount;
            target.count += amount;
            if (source.count <= 1) this.selectedSource = null;
            this.log(`${p.name} moved ${amount} unit${amount > 1 ? 's' : ''} from ${fromId} to ${toId}.`);
            return { ok: true, action: 'move', amount };
        }

        // Empty / unclaimed territory (e.g., cleared by Dragon)
        if (target.owner === null || target.count <= 0) {
            const amount = this.computeTransferAmount(source.count - 1, transferCount);
            const cap = this.captureTerritory(fromId, toId, amount);
            if (source.count <= 1) this.selectedSource = null;
            return { ok: true, action: 'capture_empty', amount: cap.moved, recoveredTreasures: cap.recoveredTreasures };
        }

        // Hostile combat
        const battle = this.resolveBattle(fromId, toId);
        if (source.count <= 1) this.selectedSource = null;
        return { ok: true, action: 'battle', battle };
    }

    resolveBattle(fromId, toId) {
        const source = this.territoryState[fromId];
        const target = this.territoryState[toId];
        const attScore = this.calculateCombatScore(fromId, false, fromId);
        const defScore = this.calculateCombatScore(toId, true, fromId);
        const attRoll = this.rollDie();
        const defRoll = this.rollDie();
        const attHit = attRoll <= attScore;
        const defHit = defRoll <= defScore;

        const fromName = getTerritoryMeta(fromId)?.name || fromId;
        const toName = getTerritoryMeta(toId)?.name || toId;
        this.log(`Battle: ${fromName} -> ${toName} (Att ${attRoll}/${attScore}, Def ${defRoll}/${defScore})`, 'battle');

        let outcome = 'stalemate';
        if (attHit && !defHit) {
            target.count--;
            outcome = 'defender_hit';
            this.log(`Defender hit at ${toName}!`, 'battle');
        } else if (!attHit && defHit) {
            source.count--;
            outcome = 'attacker_hit';
            this.log(`Attacker hit at ${fromName}!`, 'battle');
        } else if (attHit && defHit) {
            target.count--;
            source.count--;
            outcome = 'both_hit';
            this.log('Both sides take 1 hit!', 'battle');
        } else {
            this.log('Stalemate — no hits.');
        }

        let captured = false;
        let recoveredTreasures = 0;
        if (target.count <= 0) {
            if (source.count > 1) {
                const cap = this.captureTerritory(fromId, toId);
                captured = true;
                recoveredTreasures = cap.recoveredTreasures;
            } else {
                // Both sides reduced defender to 0 and attacker down to 1 — territory becomes vacant
                this.setOwner(toId, null, 0);
                this.log(`${toName} defenders wiped out, but attacker lacks spare men to occupy.`, 'battle');
            }
        }

        this.lastBattle = { fromId, toId, attScore, defScore, attRoll, defRoll, attHit, defHit, outcome, captured, recoveredTreasures };
        this.checkWinCondition();
        return this.lastBattle;
    }

    captureTerritory(fromId, toId, moveCount = 1) {
        const source = this.territoryState[fromId];
        const target = this.territoryState[toId];
        const p = this.players[this.currentPlayerIdx];
        const toName = getTerritoryMeta(toId)?.name || toId;
        const moved = Math.min(Math.max(1, source.count - 1), Math.max(1, Math.floor(Number(moveCount) || 1)));

        target.owner = p.id;
        target.count = moved;
        target.hero = false;
        target.sorcerer = false;
        source.count -= moved;
        this.markTerritorySearched(p.id, toId);

        // Check for current player's hidden treasures
        const myTreasures = target.treasures.filter(tr => tr.owner === p.id);
        let recoveredTreasures = 0;
        if (myTreasures.length > 0) {
            for (const tr of myTreasures) {
                p.treasuresFound++;
                recoveredTreasures++;
                this.log(`${p.name} RECOVERED their ${tr.type} in ${toName}! (${p.treasuresFound}/3)`, 'turn');
            }
            target.treasures = target.treasures.filter(tr => tr.owner !== p.id);
        }

        this.log(`${p.name} captured ${toName}!`, 'battle');
        this.checkWinCondition();
        return { moved, recoveredTreasures };
    }

    checkWinCondition() {
        if (this.phase === PHASE.GAME_OVER) return true;
        if (this.phase < PHASE.ORC_PHASE) return false;

        // 1. Treasure Victory: First player to recover all 3 treasures
        const treasureWinner = this.players.find(p => p.treasuresFound >= TREASURE_TYPES.length);
        if (treasureWinner) {
            this.winner = { player: treasureWinner, reason: 'Recovered all 3 hidden treasures!' };
            this.phase = PHASE.GAME_OVER;
            this.log(`VICTORY: ${treasureWinner.name} recovered all 3 treasures!`, 'turn');
            return true;
        }

        // 2. Total Extinction: Orcs & Dragon wiped out all players
        this.updateLivingPlayers();
        const alive = this.players.filter(p => p.isAlive);
        if (this.players.length >= 1 && alive.length === 0) {
            this.winner = null;
            this.phase = PHASE.GAME_OVER;
            this.log('All kingdoms have fallen to the Orcs and Dragon!', 'turn');
            return true;
        }

        // 3. Last Standing Victory (if at least 2 players started and only 1 holds land)
        if (this.players.length >= 2 && alive.length === 1) {
            this.winner = { player: alive[0], reason: 'Last surviving kingdom in Marnon!' };
            this.phase = PHASE.GAME_OVER;
            this.log(`VICTORY: ${alive[0].name} is the last surviving kingdom!`, 'turn');
            return true;
        }

        return false;
    }

    computeFrontlineDistances(playerId) {
        const owned = this.getPlayerTerritories(playerId);
        const ownedSet = new Set(owned.map(t => t.id));
        const dist = new Map();
        const queue = [];

        for (const t of owned) {
            const isBorder = (ADJACENCY[t.id] || []).some(n => !ownedSet.has(n));
            if (isBorder) {
                dist.set(t.id, 0);
                queue.push(t.id);
            }
        }

        let head = 0;
        while (head < queue.length) {
            const cur = queue[head++];
            const d = dist.get(cur);
            for (const nid of (ADJACENCY[cur] || [])) {
                if (ownedSet.has(nid) && !dist.has(nid)) {
                    dist.set(nid, d + 1);
                    queue.push(nid);
                }
            }
        }
        return dist;
    }

    /**
     * Executes one AI action if the active player is an AI.
     * Returns true if an AI action occurred.
     */
    runAIStep() {
        if (this.phase === PHASE.GAME_OVER || this.phase === PHASE.SETUP_PLAYERS) return false;
        if (this.phase === PHASE.ORC_PHASE || this.phase === PHASE.DRAGON_PHASE || this.phase === PHASE.WIZARD_PHASE) {
            return false;
        }

        const actor = this.getCurrentPlayer();
        if (!actor || actor.type !== 'ai') return false;

        if (this.phase <= PHASE.SETUP_REINFORCE) {
            this.performAutoSetupStep();
            return true;
        }

        if (this.phase === PHASE.PLAYER_TURN) {
            // Reinforce phase
            if (actor.menAvailable > 0) {
                const owned = this.getPlayerTerritories(actor.id);
                if (owned.length === 0) {
                    actor.menAvailable = 0;
                    return true;
                }
                const border = owned.filter(t => (ADJACENCY[t.id] || []).some(n => this.territoryState[n].owner !== actor.id));
                const pool = border.length > 0 ? border : owned;
                const ownedHeroes = owned.filter(t => t.hero).length;
                const ownedSorcerers = owned.filter(t => t.sorcerer).length;

                const facesToughEnemy = (t) => (ADJACENCY[t.id] || []).some(n => {
                    const nb = this.territoryState[n];
                    return nb.owner !== actor.id && nb.owner !== null && (nb.isCastle || nb.sorcerer || nb.count >= 4);
                });

                // Recruit Sorcerers (+2) when facing tough border castles/enemy Sorcerers or when already holding Heroes
                if (actor.menAvailable >= SPECIAL_COSTS.sorcerer) {
                    const toughSorcSpot = pool.find(t => !t.sorcerer && facesToughEnemy(t));
                    const heroBackedSpot = ownedHeroes > 0 ? pool.find(t => !t.sorcerer) : null;
                    const shouldBuyTough = toughSorcSpot && (ownedSorcerers === 0 || ownedHeroes > ownedSorcerers || this.rng() < 0.35);
                    const shouldBuyAfterHero = !shouldBuyTough && heroBackedSpot && ownedSorcerers === 0 && (
                        heroBackedSpot.count >= 2 || actor.menAvailable >= SPECIAL_COSTS.sorcerer + 1 || this.rng() < 0.5
                    );
                    const sorcSpot = shouldBuyTough ? toughSorcSpot : (shouldBuyAfterHero ? heroBackedSpot : null);
                    if (sorcSpot) {
                        this.setPlacementMode('sorcerer');
                        this.handleTerritoryClick(sorcSpot.id);
                        return true;
                    }
                }

                // Occasionally buy a Hero (+1) if affordable on a border territory without one
                if (actor.menAvailable >= SPECIAL_COSTS.hero && this.rng() < 0.28) {
                    const heroSpot = pool.find(t => !t.hero);
                    if (heroSpot) {
                        this.setPlacementMode('hero');
                        this.handleTerritoryClick(heroSpot.id);
                        return true;
                    }
                }
                const target = pool.reduce((best, cur) => (cur.count < best.count ? cur : best), pool[0]);
                this.handleTerritoryClick(target.id);
                return true;
            }

            // Interior consolidation: transfer surplus men (men > 1) from safe interior territories toward the frontline
            const distToFront = this.computeFrontlineDistances(actor.id);
            let bestTransfer = null;
            let bestTransferScore = -Infinity;
            for (const src of this.getPlayerTerritories(actor.id)) {
                const srcDist = distToFront.get(src.id);
                if (src.count <= 1 || srcDist === undefined || srcDist <= 0) continue;
                const nextSteps = (ADJACENCY[src.id] || []).filter(nid =>
                    this.territoryState[nid].owner === actor.id && distToFront.get(nid) === srcDist - 1
                );
                for (const nid of nextSteps) {
                    const dst = this.territoryState[nid];
                    const score = (src.count - 1) * 6 + srcDist * 2 - dst.count;
                    if (score > bestTransferScore) {
                        bestTransferScore = score;
                        bestTransfer = { from: src.id, to: nid, amount: src.count - 1 };
                    }
                }
            }
            if (bestTransfer) {
                this.selectedSource = bestTransfer.from;
                this.resolveMove(bestTransfer.from, bestTransfer.to, bestTransfer.amount);
                return true;
            }

            // Combat phase: find best advantageous attack or empty land grab (preferring unsearched territories for treasure hunting)
            const huntingTreasures = actor.treasuresFound < TREASURE_TYPES.length;
            let bestMove = null;
            let bestScore = -Infinity;
            for (const src of this.getPlayerTerritories(actor.id)) {
                if (src.count <= 1) continue;
                for (const nid of (ADJACENCY[src.id] || [])) {
                    const dst = this.territoryState[nid];
                    if (dst.owner === actor.id) continue;
                    const unsearchedBonus = (huntingTreasures && !this.hasPlayerSearched(actor.id, nid)) ? 12 : 0;
                    if (dst.owner === null || dst.count <= 0) {
                        const val = 100 + src.count + unsearchedBonus;
                        if (val > bestScore) {
                            bestScore = val;
                            bestMove = { from: src.id, to: nid };
                        }
                    } else {
                        const att = this.calculateCombatScore(src.id, false, src.id);
                        const def = this.calculateCombatScore(nid, true, src.id);
                        // Attack when outnumbering or having clear score advantage
                        if (src.count >= dst.count + 1 && att >= def - 1) {
                            const val = (src.count - dst.count) * 5 + (att - def) * 4 + (dst.isCastle ? 3 : 0) + unsearchedBonus;
                            if (val > bestScore) {
                                bestScore = val;
                                bestMove = { from: src.id, to: nid };
                            }
                        }
                    }
                }
            }

            if (bestMove) {
                this.selectedSource = bestMove.from;
                this.resolveMove(bestMove.from, bestMove.to);
                return true;
            }

            // No good attacks left -> end turn
            this.endPlayerTurn();
            return true;
        }

        return false;
    }

    serializeState() {
        return {
            version: 1,
            seed: this.seed,
            currentPlayerIdx: this.currentPlayerIdx,
            phase: this.phase,
            turnCount: this.turnCount,
            selectedSource: this.selectedSource,
            inspectedId: this.inspectedId,
            placementMode: this.placementMode,
            hidingPlayerIdx: this.hidingPlayerIdx,
            winner: this.winner
                ? {
                    playerId: this.winner.player ? this.winner.player.id : null,
                    reason: this.winner.reason
                }
                : null,
            lastBattle: this.lastBattle ? { ...this.lastBattle } : null,
            lastCard: this.lastCard ? { ...this.lastCard } : null,
            players: this.players.map(p => ({
                id: p.id,
                type: p.type,
                color: p.color,
                name: p.name,
                treasuresFound: p.treasuresFound,
                menAvailable: p.menAvailable,
                treasuresToHide: (p.treasuresToHide || []).map(tr => ({ type: tr.type, owner: tr.owner })),
                isAlive: Boolean(p.isAlive),
                searchedTerritories: Array.isArray(p.searchedTerritories) ? p.searchedTerritories.slice() : []
            })),
            territoryState: Object.fromEntries(
                Object.entries(this.territoryState).map(([id, t]) => [
                    id,
                    {
                        id: t.id,
                        owner: t.owner,
                        count: t.count,
                        isCastle: Boolean(t.isCastle),
                        dragon: Boolean(t.dragon),
                        wizard: Boolean(t.wizard),
                        treasures: (t.treasures || []).map(tr => ({ type: tr.type, owner: tr.owner })),
                        hero: Boolean(t.hero),
                        sorcerer: Boolean(t.sorcerer)
                    }
                ])
            ),
            petitionDeck: this.petitionDeck.map(c => ({ ...c })),
            logs: this.logs.map(l => ({ ...l }))
        };
    }

    loadState(input) {
        let data = input;
        if (typeof input === 'string') {
            try {
                data = JSON.parse(input);
            } catch {
                return { ok: false, error: 'Saved state is not valid JSON.' };
            }
        }
        if (!data || typeof data !== 'object' || !Array.isArray(data.players) || !data.territoryState || typeof data.territoryState !== 'object') {
            return { ok: false, error: 'Invalid saved state format.' };
        }
        if (typeof data.phase !== 'number' || data.phase < PHASE.SETUP_PLAYERS || data.phase > PHASE.GAME_OVER) {
            return { ok: false, error: 'Invalid saved game phase.' };
        }

        const restoredTerritories = {};
        for (const [id, meta] of TERRITORY_META.entries()) {
            const saved = data.territoryState[id];
            if (!saved || typeof saved !== 'object') {
                return { ok: false, error: `Missing territory ${id} in saved state.` };
            }
            restoredTerritories[id] = {
                id,
                owner: saved.owner === undefined ? null : saved.owner,
                count: Math.max(0, Number(saved.count) || 0),
                isCastle: meta.isCastle,
                dragon: Boolean(saved.dragon),
                wizard: Boolean(saved.wizard),
                treasures: Array.isArray(saved.treasures)
                    ? saved.treasures.map(tr => ({ type: tr.type, owner: tr.owner }))
                    : [],
                hero: Boolean(saved.hero),
                sorcerer: Boolean(saved.sorcerer)
            };
        }

        this.seed = data.seed !== undefined ? data.seed : null;
        this.rng = this.seed !== null ? createRng(this.seed) : Math.random;
        this.players = data.players.map((p, idx) => ({
            id: typeof p.id === 'number' ? p.id : idx,
            type: p.type === 'ai' ? 'ai' : 'human',
            color: p.color || '#3498db',
            name: String(p.name || `Player ${idx + 1}`),
            treasuresFound: Math.max(0, Number(p.treasuresFound) || 0),
            menAvailable: Math.max(0, Number(p.menAvailable) || 0),
            treasuresToHide: Array.isArray(p.treasuresToHide)
                ? p.treasuresToHide.map(tr => ({ type: tr.type, owner: tr.owner }))
                : [],
            isAlive: p.isAlive !== undefined ? Boolean(p.isAlive) : true,
            searchedTerritories: Array.isArray(p.searchedTerritories) ? p.searchedTerritories.slice() : []
        }));
        this.territoryState = restoredTerritories;
        this.phase = data.phase;
        this.turnCount = Math.max(1, Number(data.turnCount) || 1);
        this.currentPlayerIdx = Math.max(0, Number(data.currentPlayerIdx) || 0);
        this.hidingPlayerIdx = Math.max(0, Number(data.hidingPlayerIdx) || 0);
        this.selectedSource = data.selectedSource && restoredTerritories[data.selectedSource] ? data.selectedSource : null;
        this.inspectedId = data.inspectedId && restoredTerritories[data.inspectedId] ? data.inspectedId : null;
        this.placementMode = (data.placementMode === 'hero' || data.placementMode === 'sorcerer') ? data.placementMode : null;
        if (data.winner && typeof data.winner === 'object') {
            const wPlayerId = data.winner.playerId !== undefined
                ? data.winner.playerId
                : (data.winner.player ? data.winner.player.id : null);
            const wPlayer = wPlayerId !== null ? this.getPlayerById(wPlayerId) : null;
            this.winner = wPlayer ? { player: wPlayer, reason: String(data.winner.reason || '') } : null;
        } else {
            this.winner = null;
        }
        this.lastBattle = data.lastBattle ? { ...data.lastBattle } : null;
        this.lastCard = data.lastCard ? { ...data.lastCard } : null;
        this.petitionDeck = Array.isArray(data.petitionDeck) && data.petitionDeck.length > 0
            ? data.petitionDeck.map(c => ({ ...c }))
            : [];
        if (this.petitionDeck.length === 0) this.refillPetitionDeck();
        this.logs = Array.isArray(data.logs) ? data.logs.slice(-250).map(l => ({ ...l })) : [];
        return { ok: true };
    }

    getSnapshot() {
        return {
            phase: this.phase,
            turnCount: this.turnCount,
            currentPlayerIdx: this.currentPlayerIdx,
            hidingPlayerIdx: this.hidingPlayerIdx,
            selectedSource: this.selectedSource,
            inspectedId: this.inspectedId,
            placementMode: this.placementMode,
            winner: this.winner,
            lastBattle: this.lastBattle,
            lastCard: this.lastCard,
            players: this.players.map(p => ({
                ...p,
                territoriesOwned: this.getPlayerTerritories(p.id).length,
                totalUnits: this.getPlayerTerritories(p.id).reduce((s, t) => s + t.count, 0)
            })),
            orcTerritories: Object.values(this.territoryState).filter(t => t.owner === 'orc').length
        };
    }
}
