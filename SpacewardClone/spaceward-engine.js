/**
 * @file SpacewardClone/spaceward-engine.js
 * @description Full-featured, zero-DOM 4X Galactic Frontier Strategy Engine (Spaceward Ho!).
 * Supports 1 Human vs 1..7 AI opponents (or AI-vs-AI Auto Play), 4 galaxy topologies,
 * global Money/Reserve Metal & Ship Savings/Debt, proportional 100% Budget Allocator,
 * diminishing-returns Terraforming/Mining/Research, 6 Tech tracks (incl. Mini & Radical),
 * Custom Ship Designer (Colony, Satellite, Scout, Fighter), Fog of War snapshots,
 * multi-round Speed-initiative combat with Planetary Bombardment & Battle Replays,
 * Diplomacy/Alliances/Gifts, 1,000-Year History Graphs, Optional Nova, and JSON Save/Load.
 */

export const CANVAS_WIDTH = 2000;
export const CANVAS_HEIGHT = 1500;
export const RANGE_UNIT_PX = 68;
export const SPEED_UNIT_PX = 68;
export const COLONY_BASE_UPKEEP = 7500;

export const TECH_TYPES = Object.freeze(['range', 'speed', 'weapons', 'shields', 'mini', 'radical']);
export const CLASSIC_HULL_CLASSES = Object.freeze(['Colony', 'Satellite', 'Scout', 'Fighter']);
export const HULL_CLASSES = Object.freeze(['Colony', 'Satellite', 'Scout', 'Fighter', 'Tanker', 'Dreadnought', 'Biological', 'Decoy']);
export const RULE_SETS = Object.freeze(['3.0', '5.0']);
export const GALAXY_SIZES = Object.freeze({ Small: 20, Medium: 36, Large: 56, Huge: 80 });
export const MAP_STYLES = Object.freeze(['Ring', 'Spiral', 'Cluster', 'Random']);

export const AI_PRESETS = Object.freeze([
    { name: 'Bob',    faction: 'Klingon',    hat: 'bandit_mask', color: '#ef5350', personality: 'Militarist' },
    { name: 'Zaphod', faction: 'Romulan',    hat: 'dark_shades', color: '#66bb6a', personality: 'Technocrat' },
    { name: 'Gort',   faction: 'Gorn',       hat: 'mohawk',      color: '#ffa726', personality: 'Expansionist' },
    { name: 'Klaatu', faction: 'Cardassian', hat: 'sombrero',    color: '#ab47bc', personality: 'Balanced' },
    { name: 'Hal',    faction: 'Borg',       hat: 'top_hat',     color: '#26c6da', personality: 'Technocrat' },
    { name: 'Vader',  faction: 'Dominion',   hat: 'viking',      color: '#ec407a', personality: 'Militarist' },
    { name: 'Ming',   faction: 'Ferengi',    hat: 'crown',       color: '#ffee58', personality: 'Expansionist' }
]);

export const CANNED_MESSAGES = Object.freeze([
    { id: 'like',      text: 'I like you. Let us explore the stars in peace.',        relDelta: +18 },
    { id: 'ally',      text: 'Let us form an Alliance against our mutual enemies!',   relDelta: +24, proposeAlly: true },
    { id: 'warn',      text: 'Stay out of my sector, or my fighters will greet you.', relDelta: -14 },
    { id: 'hate',      text: 'I hate you. Your colonies will burn!',                  relDelta: -30 },
    { id: 'taunt',     text: 'Your obsolete ships are scrap metal waiting to happen!',relDelta: -18 },
    { id: 'surrender', text: 'Surrender now and spare your colonists!',               relDelta: -12 }
]);

const STAR_NAMES = [
    'Sol', 'Dweezil', 'Vulcan', 'Andoria', "Qo'noS", 'Risa', 'Regor', 'Ozworld',
    'Atlas', 'Yed', 'Bajor', 'Cardassia', 'Xindus', 'Zaphod', 'Proxima', 'Vega',
    'Altair', 'Rigel', 'Deneb', 'Aldebaran', 'Antares', 'Polaris', 'Sirius', 'Capella',
    'Arcturus', 'Betelgeuse', 'Canopus', 'Spica', 'Fomalhaut', 'Kessel', 'Tatooine', 'Arrakis',
    'Trantor', 'Terminus', 'Hyperion', 'Seldon', 'Caladan', 'Giedi', 'Hoth', 'Dagobah',
    'Naboo', 'Endor', 'Coruscant', 'Ceti Alpha', 'Talos', 'Rura Penthe', 'Ferenginar', 'Romulus',
    'Remus', 'Nibiru', 'Pandora', 'Acheron', 'Tau Ceti', 'Wolf 359', 'Luyten', 'Ross 128',
    'Kapteyn', 'Gliese', 'Kepler', 'Krypton', 'Gallifrey', 'Skaro', 'Mondas', 'Magrathea',
    'Vogsphere', 'Damogran', 'Persephone', 'Miranda', 'Ariel', 'Osiris', 'Sihnon', 'Londinium',
    'Haven', 'Helios', 'Eos', 'Orion', 'Draco', 'Cygnus', 'Lyra', 'Pegasus',
    'Hydra', 'Centauri', 'Cassiopeia', 'Andromeda', 'Perseus', 'Aquila', 'Scorpius', 'Phoenix'
];

export function createSeededRng(seed = 1337) {
    let s = (seed >>> 0) || 1;
    return () => {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
}

export function computeHabitability(temperature, gravity) {
    if (gravity < 0.40 || gravity > 2.50) return 0;
    const gFactor = Math.max(0, 1 - Math.abs(Math.log(gravity)) / Math.log(2.65));
    const tFactor = Math.max(0.06, 1 - Math.abs(temperature - 72) / 280);
    return clamp(gFactor * tFactor, 0, 1);
}

export function computeMaxPopulation(temperature, gravity) {
    const h = computeHabitability(temperature, gravity);
    return h > 0 ? Math.round(250 + 1750 * h) : 60;
}

export function computePlanetIncome(population, temperature, gravity) {
    const h = computeHabitability(temperature, gravity);
    const gross = Math.floor(population * 26 * h);
    return gross - COLONY_BASE_UPKEEP;
}

export function getHullHitPoints(hullClass, rulesVersion = '5.0') {
    switch (hullClass) {
        case 'Dreadnought': return 400; // 25x Fighter HP (Spaceward Ho! v4/v5)
        case 'Fighter':     return 16;
        case 'Biological':  return 14;
        case 'Tanker':      return 14;
        case 'Scout':       return 10;
        case 'Colony':      return 8;
        case 'Satellite':   return rulesVersion === '5.0' ? 14 : 7; // 2x stronger in v4/v5!
        case 'Decoy':       return 5;
        default:            return 10;
    }
}

export function getHullFireMultiplier(hullClass) {
    if (hullClass === 'Dreadnought') return 25; // Fires 25x per round in v4/v5!
    if (hullClass === 'Tanker' || hullClass === 'Colony' || hullClass === 'Decoy') return 0.4;
    return 1;
}

export function calculateDesignCosts(hullClass, stats, rulesVersion = '5.0') {
    const r = Math.max(0, Number(stats.range || 0));
    const sp = Math.max(0, Number(stats.speed || 0));
    const w = Math.max(1, Number(stats.weapons || 1));
    const sh = Math.max(1, Number(stats.shields || 1));
    const mini = Math.max(0, Number(stats.mini || 0));

    let baseMoney = 1000;
    let baseMetal = 200;

    if (hullClass === 'Colony') {
        baseMoney = 9500 + r * 650 + sp * 750;
        baseMetal = 1600 + r * 110 + sp * 110;
        const metalCost = Math.max(900, Math.round(baseMetal * Math.pow(0.98, mini)));
        const moneyCost = Math.round(baseMoney * Math.pow(1.06, mini));
        const protoFee = Math.round(moneyCost * (0.25 + mini * 0.12));
        return { moneyCost, metalCost, protoFee };
    }

    if (hullClass === 'Biological') {
        // Organic non-metal warship (0 Fe! Money only!)
        baseMoney = 6800 + r * 950 + sp * 1050 + w * 1400 + sh * 1350 + (w * w + sh * sh) * 85;
        const moneyCost = Math.round(baseMoney);
        const protoFee = Math.round(moneyCost * 0.35);
        return { moneyCost, metalCost: 0, protoFee };
    }

    if (hullClass === 'Decoy') {
        // Ultra-cheap Radical Tech dummy hull
        baseMoney = 480 + r * 95 + sp * 110;
        baseMetal = 45 + r * 12 + sp * 12;
        const metalCost = Math.max(15, Math.round(baseMetal * Math.pow(0.86, mini)));
        const moneyCost = Math.round(baseMoney * Math.pow(1.10, mini));
        const protoFee = Math.round(moneyCost * 0.30);
        return { moneyCost, metalCost, protoFee };
    }

    if (hullClass === 'Tanker') {
        baseMoney = 5200 + r * 680 + sp * 560 + sh * 420;
        baseMetal = 680 + r * 95 + sp * 70 + sh * 55;
    } else if (hullClass === 'Dreadnought') {
        // 25x combat power super-capital ship (~19x cost for economy of scale)
        baseMoney = (2800 + r * 420 + sp * 520 + w * 650 + sh * 620 + (w * w + sh * sh) * 42) * 18;
        baseMetal = (320 + r * 60 + sp * 75 + w * 95 + sh * 90) * 18;
    } else if (hullClass === 'Satellite') {
        const satMult = rulesVersion === '5.0' ? 1.8 : 1.0;
        baseMoney = (1200 + w * 480 + sh * 460 + (w * w + sh * sh) * 28) * satMult;
        baseMetal = (120 + w * 55 + sh * 50) * satMult;
    } else if (hullClass === 'Scout') {
        baseMoney = 1800 + Math.max(0, r - 2) * 320 + sp * 420 + w * 380 + sh * 360;
        baseMetal = 180 + Math.max(0, r - 2) * 45 + sp * 55 + w * 45 + sh * 45;
    } else {
        // Fighter
        baseMoney = 2800 + r * 420 + sp * 520 + w * 650 + sh * 620 + (w * w + sh * sh) * 42;
        baseMetal = 320 + r * 60 + sp * 75 + w * 95 + sh * 90;
    }

    const metalCost = Math.max(40, Math.round(baseMetal * Math.pow(0.86, mini)));
    const moneyCost = Math.round(baseMoney * Math.pow(1.13, mini));
    const protoFee = Math.round(moneyCost * (0.35 + mini * 0.16));
    return { moneyCost, metalCost, protoFee };
}

export function computeWeaponDamage(attackerWeapons, defenderShields) {
    const delta = attackerWeapons - defenderShields;
    if (delta >= 0) {
        return 4.2 * Math.pow(1.48, Math.min(9, delta));
    }
    return Math.max(0.18, 4.2 * Math.pow(0.50, Math.min(9, -delta)));
}

export function getTechLevelUpCost(level, techType = 'weapons') {
    if (techType === 'radical') {
        return Math.round(200 * Math.pow(1.24, Math.max(0, level)));
    }
    const mult = techType === 'mini' ? 1.15 : (techType === 'speed' ? 0.95 : 1.0);
    return Math.round(115 * mult * Math.pow(1.40, Math.max(0, level - 1)));
}

export class SpacewardGame {
    constructor(options = {}) {
        this.seed = options.seed ?? 1337;
        this.rng = options.rng || createSeededRng(this.seed);
        this.width = options.width ?? CANVAS_WIDTH;
        this.height = options.height ?? CANVAS_HEIGHT;
        this.reset(options);
    }

    reset(options = {}) {
        this.seed = options.seed ?? this.seed ?? 1337;
        this.rng = options.rng || createSeededRng(this.seed);
        this.width = options.width ?? this.width ?? CANVAS_WIDTH;
        this.height = options.height ?? this.height ?? CANVAS_HEIGHT;

        this.galaxySize = options.galaxySize && GALAXY_SIZES[options.galaxySize] ? options.galaxySize : 'Medium';
        this.starCount = options.starCount ?? GALAXY_SIZES[this.galaxySize];
        this.mapStyle = MAP_STYLES.includes(options.mapStyle) ? options.mapStyle : 'Spiral';
        this.rulesVersion = RULE_SETS.includes(options.rulesVersion) ? options.rulesVersion : '5.0';
        this.aiCount = clamp(options.aiCount ?? 3, 1, 7);
        this.aiSkill = options.aiSkill ?? 'Normal'; // 'Dumb' | 'Normal' | 'Smart'
        this.humanSkill = options.humanSkill ?? 'Normal'; // 'Novice' | 'Normal' | 'Expert'
        this.allAI = Boolean(options.allAI ?? false);
        this.novaEnabled = Boolean(options.novaEnabled ?? false);
        this.novaCooldown = 0;
        this.novaCount = 0;

        this.turn = 0;
        this.year = 2000;
        this.gameOver = false;
        this.winnerId = null;
        this.victorySummary = '';
        this.nextDesignId = 1;
        this.nextFleetId = 1;
        this.nextEventId = 1;
        this.nextBattleId = 1;

        this.players = [];
        this.stars = [];
        this.shipDesigns = [];
        this.fleets = [];
        this.events = [];
        this.battles = [];
        this.history = [];
        this.audioEvents = [];

        this._initPlayers(options);
        this._generateGalaxy();
        this._placeHomeworlds();
        this._seedStartingDesignsAndFleets();
        this._recordHistorySnapshot();

        this._addEvent('news', `Welcome to Spaceward Ho! (v${this.rulesVersion} Rules) Year ${this.year} — Conquer the ${this.galaxySize} ${this.mapStyle} galaxy (${this.starCount} stars, ${this.players.length} empires).`, null, null);
        return this;
    }

    _emitAudio(type) {
        this.audioEvents.push(type);
        if (this.audioEvents.length > 32) this.audioEvents.shift();
    }

    drainAudioEvents() {
        const copy = this.audioEvents.slice();
        this.audioEvents.length = 0;
        return copy;
    }

    _initPlayers(options) {
        const humanName = (options.humanName || 'Captain').trim() || 'Captain';
        const makePlayer = (id, name, faction, hat, color, isHuman, personality, skill) => {
            const startMoney = skill === 'Novice' || skill === 'Smart' ? 42000 : (skill === 'Expert' || skill === 'Dumb' ? 20000 : 30000);
            const startMetal = skill === 'Novice' || skill === 'Smart' ? 7500 : (skill === 'Expert' || skill === 'Dumb' ? 2800 : 5000);
            const startPop = skill === 'Novice' || skill === 'Smart' ? 1400 : (skill === 'Expert' || skill === 'Dumb' ? 950 : 1200);
            return {
                id,
                name,
                faction,
                hat,
                color,
                isHuman,
                personality,
                skill,
                alive: true,
                money: startMoney,
                shipSavings: Math.round(startMoney * 0.55),
                lastShipSavingsDelta: 0,
                lastInterest: 0,
                lastIncome: 0,
                lastIncomeDelta: 0,
                reserveMetal: startMetal,
                lastMetalDelta: 0,
                startPop,
                techLevels: { range: 2, speed: 2, weapons: 2, shields: 2, mini: 0, radical: 0 },
                tempTechBonus: { range: 0, speed: 0, weapons: 0, shields: 0, mini: 0 },
                tempBonusTurns: 0,
                miningBonusTurns: 0,
                initiativeBonusTurns: 0,
                techProgress: { range: 0, speed: 0, weapons: 0, shields: 0, mini: 0, radical: 0 },
                techAllocation: { range: 22, speed: 18, weapons: 24, shields: 22, mini: 8, radical: 6 },
                budgetAllocation: { shipSavings: 30, tech: 35, planets: {} },
                likedPlayers: [],
                relations: {}, // playerId -> -100..+100
                betrayedBy: [],
                unlockedHulls: [], // v5.0 Radical Tech unlocks: 'Biological', 'Decoy'
                explored: {}, // starId -> { year, ownerId, temperature, gravity, metal, population, battleScar }
                autoPlay: false
            };
        };

        this.players.push(makePlayer(
            'p1',
            this.allAI ? 'Cmdr. Nova' : humanName,
            'Federation',
            'white_cowboy',
            '#4fc3f7',
            !this.allAI,
            'Balanced',
            this.allAI ? this.aiSkill : this.humanSkill
        ));

        for (let i = 0; i < this.aiCount; i++) {
            const preset = AI_PRESETS[i % AI_PRESETS.length];
            const p = makePlayer(
                `p${i + 2}`,
                preset.name,
                preset.faction,
                preset.hat,
                preset.color,
                false,
                preset.personality,
                this.aiSkill
            );
            // Personality-flavored initial tech allocation
            if (preset.personality === 'Militarist') {
                p.techAllocation = { range: 18, speed: 20, weapons: 30, shields: 24, mini: 5, radical: 3 };
            } else if (preset.personality === 'Technocrat') {
                p.techAllocation = { range: 18, speed: 16, weapons: 20, shields: 20, mini: 14, radical: 12 };
            } else if (preset.personality === 'Expansionist') {
                p.techAllocation = { range: 30, speed: 22, weapons: 18, shields: 18, mini: 8, radical: 4 };
            }
            this.players.push(p);
        }

        // Initialize bilateral relations
        for (const a of this.players) {
            for (const b of this.players) {
                if (a.id !== b.id) a.relations[b.id] = 0;
            }
        }
    }

    _generateGalaxy() {
        const margin = 110;
        const cx = this.width / 2;
        const cy = this.height / 2;
        const rx = (this.width - margin * 2) / 2;
        const ry = (this.height - margin * 2) / 2;
        const minDist = this.starCount > 60 ? 82 : (this.starCount > 40 ? 98 : 118);

        const names = STAR_NAMES.slice();
        for (let i = names.length - 1; i > 0; i--) {
            const j = Math.floor(this.rng() * (i + 1));
            [names[i], names[j]] = [names[j], names[i]];
        }

        const clusterCenters = [];
        if (this.mapStyle === 'Cluster') {
            const cCount = Math.max(3, Math.min(6, this.players.length));
            for (let c = 0; c < cCount; c++) {
                const ang = (c / cCount) * Math.PI * 2 + this.rng() * 0.4;
                clusterCenters.push({
                    x: cx + Math.cos(ang) * rx * 0.58,
                    y: cy + Math.sin(ang) * ry * 0.58
                });
            }
        }

        const samplePoint = (idx) => {
            if (this.mapStyle === 'Ring') {
                const ang = (idx / this.starCount) * Math.PI * 2 + (this.rng() - 0.5) * 0.25;
                const rad = 0.58 + this.rng() * 0.36;
                return { x: cx + Math.cos(ang) * rx * rad, y: cy + Math.sin(ang) * ry * rad };
            }
            if (this.mapStyle === 'Spiral') {
                const arms = 3;
                const arm = idx % arms;
                const frac = Math.sqrt((idx + 0.5) / this.starCount);
                const ang = arm * ((Math.PI * 2) / arms) + frac * 3.1 + (this.rng() - 0.5) * 0.55;
                return {
                    x: clamp(cx + Math.cos(ang) * rx * (0.14 + frac * 0.84), margin, this.width - margin),
                    y: clamp(cy + Math.sin(ang) * ry * (0.14 + frac * 0.84), margin, this.height - margin)
                };
            }
            if (this.mapStyle === 'Cluster') {
                const cc = clusterCenters[idx % clusterCenters.length];
                const ang = this.rng() * Math.PI * 2;
                const dist = Math.sqrt(this.rng()) * 270;
                return {
                    x: clamp(cc.x + Math.cos(ang) * dist, margin, this.width - margin),
                    y: clamp(cc.y + Math.sin(ang) * dist, margin, this.height - margin)
                };
            }
            return {
                x: margin + this.rng() * (this.width - margin * 2),
                y: margin + this.rng() * (this.height - margin * 2)
            };
        };

        for (let i = 0; i < this.starCount; i++) {
            let best = samplePoint(i);
            for (let attempt = 0; attempt < 45; attempt++) {
                const cand = samplePoint(i);
                const ok = this.stars.every(s => Math.hypot(s.x - cand.x, s.y - cand.y) >= minDist);
                if (ok) { best = cand; break; }
            }
            const name = i < names.length ? names[i] : `Star-${i + 1}`;
            // Varied realistic habitability mix (some lush, some arid/icy, some inhospitable metal mines)
            const roll = this.rng();
            let temp, grav, metal;
            if (roll < 0.34) {
                // Potentially profitable / lush
                temp = 20 + this.rng() * 115;
                grav = 0.65 + this.rng() * 0.85;
                metal = 4500 + Math.floor(this.rng() * 14000);
            } else if (roll < 0.68) {
                // Semi-habitable (needs terraforming)
                temp = -90 + this.rng() * 340;
                grav = 0.42 + this.rng() * 1.95;
                metal = 6000 + Math.floor(this.rng() * 17000);
            } else {
                // Inhospitable metal-rich strip-mine rock!
                temp = -170 + this.rng() * 520;
                grav = this.rng() < 0.5 ? (0.15 + this.rng() * 0.22) : (2.60 + this.rng() * 1.15);
                metal = 9000 + Math.floor(this.rng() * 19000);
            }

            this.stars.push({
                id: `star_${i + 1}`,
                name,
                x: Math.round(best.x),
                y: Math.round(best.y),
                seed: Math.floor(this.rng() * 100000),
                ownerId: null,
                temperature: Number(temp.toFixed(1)),
                gravity: Number(grav.toFixed(2)),
                metal,
                initialMetal: metal,
                population: 0,
                income: 0,
                localSplit: { mining: 35, terraforming: 65 },
                battleScar: false,
                novaScar: false
            });
        }
    }

    _placeHomeworlds() {
        // Spread homeworlds as far apart as possible (greedy max-min distance!)
        const chosen = [];
        const cx = this.width / 2, cy = this.height / 2;
        // Start P1 near outer sector so expansion radiates cleanly
        let first = this.stars[0];
        let bestDist = -1;
        for (const s of this.stars) {
            const d = Math.hypot(s.x - cx, s.y - cy);
            if (d > bestDist) { bestDist = d; first = s; }
        }
        chosen.push(first);

        while (chosen.length < this.players.length && chosen.length < this.stars.length) {
            let bestStar = null;
            let bestMinD = -1;
            for (const s of this.stars) {
                if (chosen.includes(s)) continue;
                const minD = Math.min(...chosen.map(c => Math.hypot(s.x - c.x, s.y - c.y)));
                if (minD > bestMinD) { bestMinD = minD; bestStar = s; }
            }
            if (bestStar) chosen.push(bestStar);
            else break;
        }

        chosen.forEach((star, idx) => {
            const p = this.players[idx];
            star.ownerId = p.id;
            star.temperature = 72.0;
            star.gravity = 1.00;
            star.metal = 18000;
            star.initialMetal = 18000;
            star.population = p.startPop;
            star.income = computePlanetIncome(star.population, star.temperature, star.gravity);
            star.localSplit = { mining: 100, terraforming: 0 };
            p.homeStarId = star.id;
            p.budgetAllocation.planets[star.id] = 35;
            this._recordExploration(p, star);

            // Guarantee at least 2 nearby stars within initial Scout range (4*68 = 272px) and 1 habitable nearby
            const neighbors = this.stars
                .filter(s => s.id !== star.id && !s.ownerId)
                .sort((a, b) => Math.hypot(a.x - star.x, a.y - star.y) - Math.hypot(b.x - star.x, b.y - star.y));
            if (neighbors[0]) {
                const dist = Math.hypot(neighbors[0].x - star.x, neighbors[0].y - star.y);
                if (dist > RANGE_UNIT_PX * 3.4) {
                    const ang = Math.atan2(neighbors[0].y - star.y, neighbors[0].x - star.x);
                    neighbors[0].x = Math.round(clamp(star.x + Math.cos(ang) * RANGE_UNIT_PX * 2.5, 90, this.width - 90));
                    neighbors[0].y = Math.round(clamp(star.y + Math.sin(ang) * RANGE_UNIT_PX * 2.5, 90, this.height - 90));
                }
                // Make sure at least one adjacent star is habitable
                if (computeHabitability(neighbors[0].temperature, neighbors[0].gravity) < 0.35) {
                    neighbors[0].gravity = Number((0.85 + this.rng() * 0.45).toFixed(2));
                    neighbors[0].temperature = Number((45 + this.rng() * 65).toFixed(1));
                }
            }
            this._normalizeGlobalBudget(p);
        });
    }

    _seedStartingDesignsAndFleets() {
        for (const p of this.players) {
            const scout = this.createShipDesign(p.id, {
                name: 'Pathfinder', hullClass: 'Scout', range: 4, speed: 2, weapons: 1, shields: 1, mini: 0
            }, true);
            const colony = this.createShipDesign(p.id, {
                name: 'Minnow', hullClass: 'Colony', range: 2, speed: 2, weapons: 1, shields: 1, mini: 0
            }, true);
            const fighter = this.createShipDesign(p.id, {
                name: 'Viper', hullClass: 'Fighter', range: 2, speed: 2, weapons: 2, shields: 2, mini: 0
            }, true);
            this.createShipDesign(p.id, {
                name: 'Aegis Sat', hullClass: 'Satellite', range: 0, speed: 0, weapons: 2, shields: 2, mini: 0
            }, true);
            if (this.rulesVersion === '5.0') {
                this.createShipDesign(p.id, {
                    name: 'Exxon', hullClass: 'Tanker', range: 4, speed: 2, weapons: 1, shields: 1, mini: 0
                }, true);
            }

            // Spawn starter exploration & defense ships
            const home = this.getStar(p.homeStarId);
            if (home) {
                this._spawnFleet(p, scout, 1, home);
                this._spawnFleet(p, scout, 1, home);
                if (p.skill === 'Novice' || p.skill === 'Smart') {
                    this._spawnFleet(p, colony, 1, home);
                    this._spawnFleet(p, fighter, 1, home);
                } else if (p.skill === 'Normal') {
                    this._spawnFleet(p, colony, 1, home);
                }
            }
        }
    }

    // --- Accessors ---
    getPlayer(id) { return this.players.find(p => p.id === id) || null; }
    getHumanPlayer() { return this.players.find(p => p.isHuman) || this.players[0]; }
    getStar(id) { return this.stars.find(s => s.id === id) || null; }
    getDesign(id) { return this.shipDesigns.find(d => d.id === id) || null; }
    getFleet(id) { return this.fleets.find(f => f.id === id) || null; }
    getOwnedStars(playerId) { return this.stars.filter(s => s.ownerId === playerId); }
    getPlayerFleets(playerId) { return this.fleets.filter(f => f.ownerId === playerId && f.count > 0); }
    getStationedFleets(starId, playerId = null) {
        return this.fleets.filter(f => f.currentStarId === starId && f.count > 0 && (!playerId || f.ownerId === playerId));
    }

    getEffectiveTech(player, techType) {
        const base = player.techLevels[techType] || 0;
        const bonus = (player.tempBonusTurns > 0 && player.tempTechBonus?.[techType]) ? player.tempTechBonus[techType] : 0;
        return base + bonus;
    }

    areAllied(idA, idB) {
        if (!idA || !idB || idA === idB) return false;
        const a = this.getPlayer(idA), b = this.getPlayer(idB);
        if (!a || !b) return false;
        return a.likedPlayers.includes(idB) && b.likedPlayers.includes(idA);
    }

    getMaxDebt(player) {
        const gross = this.getOwnedStars(player.id).reduce((sum, s) => {
            const h = computeHabitability(s.temperature, s.gravity);
            return sum + Math.floor(s.population * 26 * h);
        }, 0);
        return Math.max(25000, gross * 5);
    }

    getShipPower(playerId) {
        let power = 0;
        for (const f of this.getPlayerFleets(playerId)) {
            const d = this.getDesign(f.designId);
            if (!d) continue;
            const mult = getHullFireMultiplier(d.hullClass);
            const unitVal = d.hullClass === 'Colony' ? 2 : (d.weapons + d.shields + d.speed * 0.5 + d.range * 0.25) * mult;
            power += unitVal * f.count;
        }
        return Math.round(power);
    }

    getAvailableHulls(playerId) {
        if (this.rulesVersion === '3.0') return [...CLASSIC_HULL_CLASSES];
        const p = this.getPlayer(playerId);
        const list = ['Colony', 'Satellite', 'Scout', 'Fighter', 'Tanker', 'Dreadnought'];
        if (p?.unlockedHulls?.includes('Biological')) list.push('Biological');
        if (p?.unlockedHulls?.includes('Decoy')) list.push('Decoy');
        return list;
    }

    hasRefuelAtStar(playerId, starId) {
        const star = this.getStar(starId);
        if (!star) return false;
        if (star.ownerId === playerId || this.areAllied(playerId, star.ownerId)) return true;
        if (this.rulesVersion === '5.0') {
            return this.getStationedFleets(starId).some(f =>
                (f.ownerId === playerId || this.areAllied(playerId, f.ownerId)) &&
                this.getDesign(f.designId)?.hullClass === 'Tanker'
            );
        }
        return false;
    }

    _recordExploration(player, star) {
        player.explored[star.id] = {
            year: this.year,
            ownerId: star.ownerId,
            temperature: star.temperature,
            gravity: star.gravity,
            metal: star.metal,
            population: star.population,
            battleScar: star.battleScar
        };
    }

    _addEvent(icon, text, starId = null, playerId = null, battleId = null) {
        this.events.unshift({
            id: `ev_${this.nextEventId++}`,
            year: this.year,
            turn: this.turn,
            icon, // 'metal' | 'boom' | 'colony' | 'terra' | 'diplo' | 'news' | 'warn' | 'battle' | 'tech' | 'nova'
            text,
            starId,
            playerId,
            battleId
        });
        if (this.events.length > 160) this.events.length = 160;
    }

    // --- Global 100% Budget Allocator & Tech Spending ---
    _normalizeGlobalBudget(player) {
        const owned = this.getOwnedStars(player.id);
        const nextPlanets = {};
        for (const s of owned) {
            // Only allocate to planets that still need terraforming or still have metal
            const needsWork = s.metal > 0 || Math.abs(s.temperature - 72) > 0.1;
            const prev = player.budgetAllocation.planets[s.id];
            nextPlanets[s.id] = needsWork ? (prev ?? 12) : 0;
        }
        player.budgetAllocation.planets = nextPlanets;
        let sum = Math.max(0, player.budgetAllocation.shipSavings) + Math.max(0, player.budgetAllocation.tech);
        for (const v of Object.values(nextPlanets)) sum += Math.max(0, v);
        if (sum <= 0.0001) {
            player.budgetAllocation.shipSavings = 50;
            player.budgetAllocation.tech = 50;
            return;
        }
        const scale = 100 / sum;
        player.budgetAllocation.shipSavings = Number((Math.max(0, player.budgetAllocation.shipSavings) * scale).toFixed(2));
        player.budgetAllocation.tech = Number((Math.max(0, player.budgetAllocation.tech) * scale).toFixed(2));
        for (const sid of Object.keys(nextPlanets)) {
            player.budgetAllocation.planets[sid] = Number((Math.max(0, nextPlanets[sid]) * scale).toFixed(2));
        }
    }

    /**
     * Adjusts one budget bar (`'shipSavings'`, `'tech'`, or a `starId`) to `newPct` (0..100)
     * and scales all other bars proportionally so total always equals 100%.
     */
    setGlobalBudgetBar(playerId, key, newPct) {
        const p = this.getPlayer(playerId);
        if (!p) return false;
        this._normalizeGlobalBudget(p);
        const target = clamp(Number(newPct) || 0, 0, 100);
        const rem = 100 - target;

        const otherKeys = ['shipSavings', 'tech', ...Object.keys(p.budgetAllocation.planets)].filter(k => k !== key);
        const getVal = (k) => (k === 'shipSavings' || k === 'tech') ? p.budgetAllocation[k] : (p.budgetAllocation.planets[k] ?? 0);
        const setVal = (k, v) => {
            if (k === 'shipSavings' || k === 'tech') p.budgetAllocation[k] = Number(v.toFixed(2));
            else if (k in p.budgetAllocation.planets) p.budgetAllocation.planets[k] = Number(v.toFixed(2));
        };

        const otherSum = otherKeys.reduce((acc, k) => acc + Math.max(0, getVal(k)), 0);
        setVal(key, target);
        if (otherKeys.length > 0) {
            if (otherSum > 0.001) {
                for (const ok of otherKeys) setVal(ok, (Math.max(0, getVal(ok)) / otherSum) * rem);
            } else {
                const eq = rem / otherKeys.length;
                for (const ok of otherKeys) setVal(ok, eq);
            }
        }
        return true;
    }

    setTechAllocationBar(playerId, techKey, newPct) {
        const p = this.getPlayer(playerId);
        if (!p || !TECH_TYPES.includes(techKey)) return false;
        const target = clamp(Number(newPct) || 0, 0, 100);
        const rem = 100 - target;
        const others = TECH_TYPES.filter(t => t !== techKey);
        const otherSum = others.reduce((acc, t) => acc + Math.max(0, p.techAllocation[t] || 0), 0);
        p.techAllocation[techKey] = Number(target.toFixed(2));
        for (const t of others) {
            p.techAllocation[t] = Number((otherSum > 0.001 ? ((p.techAllocation[t] || 0) / otherSum) * rem : rem / others.length).toFixed(2));
        }
        return true;
    }

    setPlanetLocalSplit(playerId, starId, miningPct) {
        const star = this.getStar(starId);
        if (!star || star.ownerId !== playerId) return false;
        const m = clamp(Math.round(Number(miningPct) || 0), 0, 100);
        star.localSplit = { mining: m, terraforming: 100 - m };
        return true;
    }

    abandonColony(playerId, starId) {
        const star = this.getStar(starId);
        const p = this.getPlayer(playerId);
        if (!star || !p || star.ownerId !== playerId) return { ok: false, reason: 'You do not own this colony.' };
        star.ownerId = null;
        star.population = 0;
        star.income = 0;
        delete p.budgetAllocation.planets[starId];
        this._normalizeGlobalBudget(p);
        this._recordExploration(p, star);
        if (p.isHuman) {
            this._addEvent('warn', `You evacuated and abandoned ${star.name}. Orbital satellites remain active.`, star.id, p.id);
        }
        this._checkVictory();
        return { ok: true };
    }

    // --- Custom Ship Designer, Construction, Organization & Scrapping ---
    getMaxAllowedStats(playerId, hullClass) {
        const p = this.getPlayer(playerId);
        if (!p) return { range: 1, speed: 1, weapons: 1, shields: 1, mini: 0 };
        const tr = this.getEffectiveTech(p, 'range');
        const tsp = this.getEffectiveTech(p, 'speed');
        const tw = this.getEffectiveTech(p, 'weapons');
        const tsh = this.getEffectiveTech(p, 'shields');
        const tm = this.getEffectiveTech(p, 'mini');

        if (hullClass === 'Satellite') {
            return { range: 0, speed: 0, weapons: tw, shields: tsh, mini: tm };
        }
        if (hullClass === 'Scout') {
            return { range: tr + 2, speed: tsp, weapons: Math.max(1, tw - 1), shields: Math.max(1, tsh - 1), mini: tm };
        }
        if (hullClass === 'Colony') {
            return { range: tr, speed: tsp, weapons: 1, shields: 1, mini: tm };
        }
        if (hullClass === 'Tanker') {
            return { range: tr + 2, speed: tsp, weapons: 1, shields: Math.max(1, tsh - 1), mini: tm };
        }
        if (hullClass === 'Biological') {
            return { range: tr + 1, speed: tsp, weapons: Math.max(1, tw - 1), shields: Math.max(1, tsh - 1), mini: 0 };
        }
        if (hullClass === 'Decoy') {
            return { range: tr + 1, speed: tsp, weapons: 1, shields: 1, mini: tm };
        }
        return { range: tr, speed: tsp, weapons: tw, shields: tsh, mini: tm };
    }

    createShipDesign(playerId, spec, isStarter = false) {
        const p = this.getPlayer(playerId);
        if (!p || !HULL_CLASSES.includes(spec.hullClass)) return null;
        if (!isStarter && !this.getAvailableHulls(playerId).includes(spec.hullClass)) return null;
        const maxS = this.getMaxAllowedStats(playerId, spec.hullClass);
        const range = spec.hullClass === 'Satellite' ? 0 : clamp(Math.round(spec.range ?? maxS.range), 1, maxS.range);
        const speed = spec.hullClass === 'Satellite' ? 0 : clamp(Math.round(spec.speed ?? maxS.speed), 1, maxS.speed);
        const weapons = (spec.hullClass === 'Colony' || spec.hullClass === 'Tanker' || spec.hullClass === 'Decoy')
            ? 1 : clamp(Math.round(spec.weapons ?? maxS.weapons), 1, maxS.weapons);
        const shields = (spec.hullClass === 'Colony' || spec.hullClass === 'Decoy')
            ? 1 : clamp(Math.round(spec.shields ?? maxS.shields), 1, maxS.shields);
        const mini = spec.hullClass === 'Biological' ? 0 : clamp(Math.round(spec.mini ?? 0), 0, maxS.mini);

        const costs = calculateDesignCosts(spec.hullClass, { range, speed, weapons, shields, mini }, this.rulesVersion);
        const design = {
            id: `des_${this.nextDesignId++}`,
            ownerId: playerId,
            name: (spec.name || `${spec.hullClass} Mk${this.nextDesignId}`).trim(),
            hullClass: spec.hullClass,
            range,
            speed,
            weapons,
            shields,
            mini,
            moneyCost: costs.moneyCost,
            metalCost: costs.metalCost,
            protoFee: costs.protoFee,
            builtCount: isStarter ? 1 : 0,
            scrapping: false
        };
        this.shipDesigns.push(design);
        return design;
    }

    buildShips(playerId, starId, designId, quantity = 1) {
        if (this.gameOver) return { ok: false, reason: 'Game is over.' };
        const p = this.getPlayer(playerId);
        const star = this.getStar(starId);
        const design = this.getDesign(designId);
        const qty = Math.max(1, Math.floor(quantity));
        if (!p || !star || !design || star.ownerId !== playerId || design.ownerId !== playerId) {
            return { ok: false, reason: 'Invalid shipyard or ship design.' };
        }
        const proto = design.builtCount === 0 ? design.protoFee : 0;
        const totalMoney = design.moneyCost * qty + proto;
        const totalMetal = design.metalCost * qty;

        if (p.reserveMetal < totalMetal) {
            return { ok: false, reason: `Insufficient Reserve Metal (need ${totalMetal} Fe, have ${p.reserveMetal} Fe).` };
        }
        const maxDebt = this.getMaxDebt(p);
        if (p.shipSavings - totalMoney < -maxDebt) {
            return { ok: false, reason: `Exceeds credit limit ($${maxDebt.toLocaleString()} max debt).` };
        }

        p.shipSavings -= totalMoney;
        p.reserveMetal -= totalMetal;
        design.builtCount += qty;

        let created = null;
        if (design.hullClass === 'Scout') {
            // Scouts spawn individually so each can chart a different star!
            for (let i = 0; i < qty; i++) created = this._spawnFleet(p, design, 1, star);
        } else {
            // Fighters, Satellites, Colony ships group with any unlaunched identical design at this star
            const existing = this.fleets.find(f =>
                f.ownerId === playerId && f.designId === designId && f.currentStarId === starId && !f.destinationStarId && !f.scrapping
            );
            if (existing) {
                existing.count += qty;
                existing.fuel = design.range;
                created = existing;
            } else {
                created = this._spawnFleet(p, design, qty, star);
            }
        }

        if (p.isHuman) this._emitAudio('build');
        return { ok: true, fleet: created, totalMoney, totalMetal, protoPaid: proto };
    }

    _spawnFleet(player, design, count, star) {
        const fleet = {
            id: `flt_${this.nextFleetId++}`,
            ownerId: player.id,
            designId: design.id,
            count,
            currentStarId: star.id,
            originStarId: star.id,
            destinationStarId: null,
            waypoints: [], // Multi-planet hop queue!
            groupSpeed: null,
            turnsRemaining: 0,
            totalTurns: 0,
            fuel: design.range,
            x: star.x,
            y: star.y,
            scrapping: false
        };
        this.fleets.push(fleet);
        return fleet;
    }

    splitFleet(playerId, fleetId, splitCount) {
        const f = this.getFleet(fleetId);
        if (!f || f.ownerId !== playerId || !f.currentStarId) return { ok: false, reason: 'Fleet must be stationed to split.' };
        const n = Math.floor(splitCount);
        if (n <= 0 || n >= f.count) return { ok: false, reason: `Split count must be between 1 and ${f.count - 1}.` };
        f.count -= n;
        const copy = {
            ...f,
            id: `flt_${this.nextFleetId++}`,
            count: n,
            destinationStarId: null
        };
        this.fleets.push(copy);
        return { ok: true, newFleet: copy };
    }

    mergeStationedFleets(playerId, starId, designId) {
        const matching = this.fleets.filter(f =>
            f.ownerId === playerId && f.currentStarId === starId && f.designId === designId && !f.destinationStarId && !f.scrapping
        );
        if (matching.length < 2) return { ok: false, reason: 'Need 2+ idle fleets of the same design to merge.' };
        const primary = matching[0];
        let minFuel = primary.fuel;
        for (let i = 1; i < matching.length; i++) {
            primary.count += matching[i].count;
            minFuel = Math.min(minFuel, matching[i].fuel);
            matching[i].count = 0;
        }
        primary.fuel = minFuel;
        this.fleets = this.fleets.filter(f => f.count > 0);
        return { ok: true, fleet: primary };
    }

    toggleScrapFleet(playerId, fleetId) {
        const f = this.getFleet(fleetId);
        if (!f || f.ownerId !== playerId || !f.currentStarId) return { ok: false, reason: 'Cannot scrap fleet in transit.' };
        f.scrapping = !f.scrapping;
        if (f.scrapping) f.destinationStarId = null;
        return { ok: true, scrapping: f.scrapping };
    }

    toggleScrapDesign(playerId, designId) {
        const d = this.getDesign(designId);
        if (!d || d.ownerId !== playerId) return { ok: false };
        d.scrapping = !d.scrapping;
        return { ok: true, scrapping: d.scrapping };
    }

    // --- Fleet Movement Orders, Multi-Planet Hops, Combined Groups & Refueling ---
    getStarDistanceUnits(starA, starB) {
        return Math.hypot(starB.x - starA.x, starB.y - starA.y) / RANGE_UNIT_PX;
    }

    evaluateMoveOrder(fleetId, targetStarId) {
        const f = this.getFleet(fleetId);
        const dest = this.getStar(targetStarId);
        if (!f || !dest || !f.currentStarId || f.currentStarId === targetStarId) {
            return { valid: false, reason: 'Invalid origin or destination.' };
        }
        const design = this.getDesign(f.designId);
        if (!design || design.hullClass === 'Satellite' || design.range <= 0) {
            return { valid: false, reason: 'Satellites are immobile orbital defenders.' };
        }
        const origin = this.getStar(f.currentStarId);
        const distUnits = this.getStarDistanceUnits(origin, dest);
        if (distUnits > f.fuel + 0.001) {
            return { valid: false, distUnits, fuel: f.fuel, reason: `Out of range (${distUnits.toFixed(1)} > ${f.fuel.toFixed(1)} fuel).` };
        }
        const destRefuels = design.hullClass === 'Biological' || this.hasRefuelAtStar(f.ownerId, dest.id);
        const roundTrip = destRefuels || (distUnits * 2 <= f.fuel + 0.001);
        const eta = Math.max(1, Math.ceil((Math.hypot(dest.x - origin.x, dest.y - origin.y)) / (Math.max(1, design.speed) * SPEED_UNIT_PX)));
        return { valid: true, distUnits, fuel: f.fuel, roundTrip, destRefuels, eta };
    }

    /**
     * Evaluates a multi-planet hop chain `[starB, starC, ...]` starting from a stationed fleet.
     * Automatically accounts for refueling at owned colonies, allied colonies, Biological hulls,
     * or stars with a friendly/group Tanker (v5.0).
     */
    evaluateMultiHopRoute(fleetId, waypointStarIds, { groupSpeed = null, groupHasTanker = false } = {}) {
        const f = this.getFleet(fleetId);
        if (!f || !f.currentStarId || !Array.isArray(waypointStarIds) || waypointStarIds.length === 0) {
            return { valid: false, legs: [], totalDist: 0, totalEta: 0, reason: 'No waypoints.' };
        }
        const design = this.getDesign(f.designId);
        if (!design || design.hullClass === 'Satellite' || design.range <= 0) {
            return { valid: false, legs: [], totalDist: 0, totalEta: 0, reason: 'Immobile hull.' };
        }
        const effSpeed = Math.max(1, groupSpeed ? Math.min(design.speed, groupSpeed) : design.speed);
        let curId = f.currentStarId;
        let simFuel = f.fuel;
        let totalDist = 0;
        let totalEta = 0;
        let allValid = true;
        let failReason = '';
        const legs = [];

        for (const nextId of waypointStarIds) {
            if (!nextId || nextId === curId) continue;
            const a = this.getStar(curId), b = this.getStar(nextId);
            if (!a || !b) { allValid = false; failReason = 'Invalid star.'; break; }
            const distUnits = this.getStarDistanceUnits(a, b);
            const legValid = distUnits <= simFuel + 0.001;
            const eta = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (effSpeed * SPEED_UNIT_PX)));
            const refuelsAtDest = design.hullClass === 'Biological' || groupHasTanker || this.hasRefuelAtStar(f.ownerId, nextId);
            const roundTrip = refuelsAtDest || (distUnits * 2 <= simFuel + 0.001);
            const fuelBefore = simFuel;
            simFuel = legValid ? (refuelsAtDest ? design.range : Math.max(0, Number((simFuel - distUnits).toFixed(2)))) : 0;
            if (!legValid && allValid) {
                allValid = false;
                failReason = `Leg to ${b.name} out of range (${distUnits.toFixed(1)} > ${fuelBefore.toFixed(1)} fuel).`;
            }
            legs.push({ fromId: curId, toId: nextId, distUnits, eta, fuelBefore, fuelAfter: simFuel, refuelsAtDest, roundTrip, valid: legValid });
            totalDist += distUnits;
            totalEta += eta;
            curId = nextId;
        }
        const lastLeg = legs[legs.length - 1];
        return {
            valid: allValid && legs.length > 0,
            legs,
            totalDist,
            totalEta,
            roundTripFinal: lastLeg ? lastLeg.roundTrip : false,
            reason: failReason
        };
    }

    orderFleetRoute(playerId, fleetId, waypointStarIds, { groupSpeed = null, groupHasTanker = false } = {}) {
        const f = this.getFleet(fleetId);
        if (!f || f.ownerId !== playerId || !f.currentStarId) return { ok: false, reason: 'Fleet is in transit or not yours.' };
        const clean = (waypointStarIds || []).filter(Boolean);
        if (clean.length === 0 || (clean.length === 1 && clean[0] === f.currentStarId)) {
            f.destinationStarId = null;
            f.waypoints = [];
            f.groupSpeed = null;
            if (this.getPlayer(playerId)?.isHuman) this._emitAudio('cancel');
            return { ok: true, cancelled: true };
        }
        const evalRes = this.evaluateMultiHopRoute(fleetId, clean, { groupSpeed, groupHasTanker });
        if (!evalRes.valid) return { ok: false, reason: evalRes.reason };

        f.scrapping = false;
        f.destinationStarId = evalRes.legs[0].toId;
        f.waypoints = evalRes.legs.slice(1).map(l => l.toId);
        f.originStarId = f.currentStarId;
        f.groupSpeed = groupSpeed || null;
        f.totalTurns = evalRes.legs[0].eta;
        f.turnsRemaining = evalRes.legs[0].eta;
        if (this.getPlayer(playerId)?.isHuman) this._emitAudio('launch');
        return { ok: true, hops: evalRes.legs.length, eta: evalRes.totalEta, roundTrip: evalRes.roundTripFinal };
    }

    orderFleetMove(playerId, fleetId, targetStarId) {
        if (targetStarId === null) return this.orderFleetRoute(playerId, fleetId, []);
        return this.orderFleetRoute(playerId, fleetId, [targetStarId]);
    }

    /**
     * Combined Fleet Group Launch (Spaceward Ho! v5.0): dispatches multiple mixed-class fleets
     * stationed at the same star along one synchronized multi-hop route at the group's shared speed.
     */
    orderGroupRoute(playerId, fleetIds, waypointStarIds) {
        const fleets = fleetIds.map(id => this.getFleet(id)).filter(f =>
            f && f.ownerId === playerId && f.currentStarId && this.getDesign(f.designId)?.hullClass !== 'Satellite'
        );
        if (!fleets.length) return { ok: false, reason: 'No mobile fleets selected in group.' };
        const originId = fleets[0].currentStarId;
        if (!fleets.every(f => f.currentStarId === originId)) return { ok: false, reason: 'All group fleets must be at the same star.' };

        const clean = (waypointStarIds || []).filter(Boolean);
        if (clean.length === 0 || (clean.length === 1 && clean[0] === originId)) {
            for (const f of fleets) this.orderFleetRoute(playerId, f.id, []);
            return { ok: true, cancelled: true, count: fleets.length };
        }

        const minSpeed = Math.min(...fleets.map(f => Math.max(1, this.getDesign(f.designId)?.speed || 1)));
        const groupHasTanker = this.rulesVersion === '5.0' && fleets.some(f => this.getDesign(f.designId)?.hullClass === 'Tanker');

        for (const f of fleets) {
            const check = this.evaluateMultiHopRoute(f.id, clean, { groupSpeed: minSpeed, groupHasTanker });
            if (!check.valid) return { ok: false, reason: `${this.getDesign(f.designId)?.name}: ${check.reason}` };
        }
        let lastRes = null;
        for (const f of fleets) {
            lastRes = this.orderFleetRoute(playerId, f.id, clean, { groupSpeed: minSpeed, groupHasTanker });
        }
        return { ok: true, count: fleets.length, groupSpeed: minSpeed, groupHasTanker, ...(lastRes || {}) };
    }

    // --- Diplomacy, Messages & Gifts ---
    setLikePlayer(fromId, targetId, likes) {
        const a = this.getPlayer(fromId), b = this.getPlayer(targetId);
        if (!a || !b || fromId === targetId) return { ok: false };
        const wasAllied = this.areAllied(fromId, targetId);
        if (likes) {
            if (!a.likedPlayers.includes(targetId)) a.likedPlayers.push(targetId);
        } else {
            a.likedPlayers = a.likedPlayers.filter(id => id !== targetId);
            if (wasAllied) {
                if (!b.betrayedBy.includes(fromId)) b.betrayedBy.push(fromId);
                b.likedPlayers = b.likedPlayers.filter(id => id !== fromId);
                b.relations[fromId] = -100;
                this._addEvent('diplo', `${a.name} broke their alliance with ${b.name}! Permanent distrust ensues.`, null, fromId);
            }
        }
        if (this.areAllied(fromId, targetId) && !wasAllied) {
            this._addEvent('diplo', `${a.name} and ${b.name} formed a mutual Alliance! Shared refueling active.`, null, fromId);
        }
        return { ok: true, allied: this.areAllied(fromId, targetId) };
    }

    sendMessage(fromId, toId, messageId) {
        const a = this.getPlayer(fromId), b = this.getPlayer(toId);
        const msg = CANNED_MESSAGES.find(m => m.id === messageId);
        if (!a || !b || !msg || fromId === toId) return { ok: false };
        const betrayed = b.betrayedBy.includes(fromId);
        const delta = betrayed && msg.relDelta > 0 ? 2 : msg.relDelta;
        b.relations[fromId] = clamp((b.relations[fromId] || 0) + delta, -100, 100);

        // AI reacts dynamically
        if (!b.isHuman) {
            if (msg.proposeAlly && !betrayed && b.relations[fromId] >= 20 && b.personality !== 'Militarist') {
                if (!b.likedPlayers.includes(fromId)) b.likedPlayers.push(fromId);
                this._addEvent('diplo', `${b.name} says, "Deal! I have placed you in my Like column."`, null, fromId);
            } else if (msg.relDelta < 0) {
                b.likedPlayers = b.likedPlayers.filter(id => id !== fromId);
                this._addEvent('diplo', `${b.name} says, "You will regret those words, ${a.name}!"`, null, fromId);
            } else {
                this._addEvent('diplo', `${b.name} says, "${b.relations[fromId] >= 15 ? 'Your friendship is noted.' : 'Actions speak louder than words.'}"`, null, fromId);
            }
        }
        return { ok: true, relation: b.relations[fromId] };
    }

    sendGift(fromId, toId, moneyAmount = 0, metalAmount = 0) {
        const a = this.getPlayer(fromId), b = this.getPlayer(toId);
        const m = Math.max(0, Math.floor(moneyAmount));
        const fe = Math.max(0, Math.floor(metalAmount));
        if (!a || !b || fromId === toId || (m === 0 && fe === 0)) return { ok: false, reason: 'Specify a positive Money or Metal gift.' };
        if (a.shipSavings < m) return { ok: false, reason: 'Not enough Ship Savings to gift that much Money.' };
        if (a.reserveMetal < fe) return { ok: false, reason: 'Not enough Reserve Metal to gift.' };
        a.shipSavings -= m;
        b.shipSavings += m;
        a.reserveMetal -= fe;
        b.reserveMetal += fe;
        const boost = Math.min(35, Math.round(m / 1200 + fe / 250));
        b.relations[fromId] = clamp((b.relations[fromId] || 0) + (b.betrayedBy.includes(fromId) ? Math.floor(boost * 0.3) : boost), -100, 100);
        if (!b.isHuman && !b.betrayedBy.includes(fromId) && b.relations[fromId] >= 30 && !b.likedPlayers.includes(fromId)) {
            b.likedPlayers.push(fromId);
        }
        this._addEvent('diplo', `${a.name} gifted $${m.toLocaleString()} and ${fe} Fe to ${b.name}.`, null, fromId);
        return { ok: true, relation: b.relations[fromId] };
    }

    // --- Turn Resolution Engine (+10 Years) ---
    endTurn() {
        if (this.gameOver) return this.turn;

        // 1. Run AI planning for all living AI empires (and Human if Auto Play is enabled)
        for (const p of this.players) {
            if (!p.alive) continue;
            if (!p.isHuman || p.autoPlay) {
                this.runAITurn(p.id);
            }
        }

        this.turn++;
        this.year += 10;

        // 2. Process Scrapped Fleets & Designs (Conservation of Metal!)
        this._processScrapping();

        // 3. Launch queued fleets & advance all in-transit fleets
        const arrivingStars = new Set();
        for (const f of this.fleets) {
            if (f.count <= 0) continue;
            const design = this.getDesign(f.designId);
            if (!design) continue;
            if (f.currentStarId && f.destinationStarId && f.destinationStarId !== f.currentStarId) {
                // Depart into hyperspace (Course Lock!)
                const orig = this.getStar(f.currentStarId);
                const dest = this.getStar(f.destinationStarId);
                const distUnits = this.getStarDistanceUnits(orig, dest);
                f.fuel = Math.max(0, Number((f.fuel - distUnits).toFixed(2)));
                f.originStarId = f.currentStarId;
                f.currentStarId = null;
                const effSpeed = Math.max(1, f.groupSpeed ? Math.min(design.speed, f.groupSpeed) : design.speed);
                f.totalTurns = Math.max(1, Math.ceil(Math.hypot(dest.x - orig.x, dest.y - orig.y) / (effSpeed * SPEED_UNIT_PX)));
                f.turnsRemaining = f.totalTurns;
            }
            if (!f.currentStarId && f.destinationStarId) {
                f.turnsRemaining--;
                const orig = this.getStar(f.originStarId);
                const dest = this.getStar(f.destinationStarId);
                const progress = clamp((f.totalTurns - f.turnsRemaining) / Math.max(1, f.totalTurns), 0, 1);
                f.x = orig.x + (dest.x - orig.x) * progress;
                f.y = orig.y + (dest.y - orig.y) * progress;
                if (f.turnsRemaining <= 0) {
                    f.currentStarId = dest.id;
                    f.originStarId = dest.id;
                    f.destinationStarId = null;
                    f.turnsRemaining = 0;
                    f.x = dest.x;
                    f.y = dest.y;
                    arrivingStars.add(dest.id);
                    const owner = this.getPlayer(f.ownerId);
                    if (owner) {
                        const firstVisit = !owner.explored[dest.id];
                        this._recordExploration(owner, dest);
                        if (firstVisit && owner.isHuman) {
                            const hab = computeHabitability(dest.temperature, dest.gravity);
                            const quality = hab >= 0.45 ? 'Lush & Promising!' : (hab > 0 ? 'Semi-Habitable' : 'Inhospitable (Metal Mine)');
                            this._addEvent('colony', `Explored ${dest.name}: ${dest.temperature}°F, ${dest.gravity}G, ${dest.metal} Fe — ${quality}`, dest.id, owner.id);
                        }
                    }
                }
            }
        }

        // 4. Resolve Combat & Planetary Bombardment at every contested star
        const combatStars = new Set(arrivingStars);
        for (const s of this.stars) {
            const st = this.getStationedFleets(s.id);
            if (st.length > 0) combatStars.add(s.id);
        }
        for (const sid of combatStars) {
            this._resolveStarCombat(sid);
        }

        // 5. Colonize unowned stars where surviving Colony Ships arrived
        //    - Rule Set 3.0: Colony Ship is consumed on landing (f.count--)
        //    - Rule Set 5.0: Colony Ship is REUSABLE — drains fuel to 0 and refuels at the new colony!
        const justColonizedByFleet = new Set();
        for (const f of this.fleets.slice()) {
            if (f.count <= 0 || !f.currentStarId) continue;
            const design = this.getDesign(f.designId);
            if (!design || design.hullClass !== 'Colony') continue;
            const star = this.getStar(f.currentStarId);
            if (star && !star.ownerId) {
                const owner = this.getPlayer(f.ownerId);
                if (!owner || !owner.alive) continue;
                star.ownerId = owner.id;
                star.population = 15;
                star.income = computePlanetIncome(star.population, star.temperature, star.gravity);
                star.localSplit = computeHabitability(72, star.gravity) > 0
                    ? { mining: 30, terraforming: 70 }
                    : { mining: 100, terraforming: 0 };
                if (this.rulesVersion === '3.0') {
                    f.count--;
                } else {
                    // v5.0 Reusable Colony Ship: uses its fuel to settle the colony; refuels on the NEXT turn!
                    f.fuel = 0;
                    f.waypoints = [];
                    f.destinationStarId = null;
                    justColonizedByFleet.add(f.id);
                }
                this._recordExploration(owner, star);
                owner.budgetAllocation.planets[star.id] = 20;
                this._normalizeGlobalBudget(owner);
                if (owner.isHuman) {
                    const v5Note = this.rulesVersion === '5.0' ? ' (Colony Ship will refuel in orbit next turn!)' : '';
                    this._addEvent('colony', `You have colonized ${star.name}!${v5Note}`, star.id, owner.id);
                    this._emitAudio('colonize');
                }
            }
        }
        this.fleets = this.fleets.filter(f => f.count > 0);

        // 6. Auto-refuel fleets at owned/allied colonies, Tanker-supported stars (v5.0), or Biological self-refuel
        //    AND queue next leg for Multi-Planet Hop waypoints!
        for (const f of this.fleets) {
            if (!f.currentStarId || f.count <= 0) continue;
            const star = this.getStar(f.currentStarId);
            const design = this.getDesign(f.designId);
            if (star && design && !justColonizedByFleet.has(f.id)) {
                if (design.hullClass === 'Biological' || this.hasRefuelAtStar(f.ownerId, star.id)) {
                    f.fuel = design.range;
                }
            }
            const owner = this.getPlayer(f.ownerId);
            if (owner && star) this._recordExploration(owner, star);

            // Auto-continue Multi-Planet Hop queue if fleet arrived and has remaining waypoints!
            if (arrivingStars.has(f.currentStarId) && !f.destinationStarId && Array.isArray(f.waypoints) && f.waypoints.length > 0) {
                const nextId = f.waypoints[0];
                const evalNext = this.evaluateMoveOrder(f.id, nextId);
                if (evalNext.valid) {
                    f.waypoints.shift();
                    f.destinationStarId = nextId;
                    f.originStarId = f.currentStarId;
                    const effSpeed = Math.max(1, f.groupSpeed ? Math.min(design.speed, f.groupSpeed) : design.speed);
                    const nextStar = this.getStar(nextId);
                    f.totalTurns = Math.max(1, Math.ceil(Math.hypot(nextStar.x - star.x, nextStar.y - star.y) / (effSpeed * SPEED_UNIT_PX)));
                    f.turnsRemaining = f.totalTurns;
                } else {
                    f.waypoints = [];
                    f.groupSpeed = null;
                }
            } else if (!f.destinationStarId && (!f.waypoints || f.waypoints.length === 0)) {
                f.groupSpeed = null;
            }
        }

        // 7. Economic Resolution: Income, Savings/Debt Interest, Diminishing-Returns Terraforming/Mining/Tech
        for (const p of this.players) {
            if (!p.alive) continue;
            this._resolvePlayerEconomy(p);
        }

        // 8. Optional Spaceward Ho! Nova / Anti-Snowball Calamity
        if (this.novaEnabled) {
            this._checkNovaEvent();
        }

        // 9. Check Eliminations, Victory & Record History Snapshot
        this._checkVictory();
        this._recordHistorySnapshot();
        return this.turn;
    }

    _processScrapping() {
        for (const f of this.fleets) {
            if (f.count <= 0 || !f.currentStarId) continue;
            const d = this.getDesign(f.designId);
            if (!d) continue;
            if (!f.scrapping && !d.scrapping) continue;
            const star = this.getStar(f.currentStarId);
            const p = this.getPlayer(f.ownerId);
            const metalWorth = Math.round(d.metalCost * f.count * 0.75);
            if (star && star.ownerId === f.ownerId && p) {
                p.reserveMetal += metalWorth;
                if (p.isHuman) this._addEvent('metal', `Scrapped ${f.count} ${d.name} at ${star.name}: +${metalWorth} Fe recycled.`, star.id, p.id);
            } else if (star) {
                star.metal += Math.round(d.metalCost * f.count * 0.5);
                if (p?.isHuman) this._addEvent('metal', `Scrapped ${f.count} ${d.name} over ${star.name}: metal fell to the surface.`, star.id, p.id);
            }
            f.count = 0;
        }
        this.fleets = this.fleets.filter(f => f.count > 0);
    }

    _resolvePlayerEconomy(p) {
        const owned = this.getOwnedStars(p.id);
        this._normalizeGlobalBudget(p);

        // Decrement temporary Radical Tech buffs
        if (p.tempBonusTurns > 0) {
            p.tempBonusTurns--;
            if (p.tempBonusTurns === 0) p.tempTechBonus = { range: 0, speed: 0, weapons: 0, shields: 0, mini: 0 };
        }
        if (p.miningBonusTurns > 0) p.miningBonusTurns--;
        if (p.initiativeBonusTurns > 0) p.initiativeBonusTurns--;

        // 1. Planetary Net Income
        let totalNetIncome = 0;
        for (const s of owned) {
            s.income = computePlanetIncome(s.population, s.temperature, s.gravity);
            totalNetIncome += s.income;
        }

        // 2. Ship Savings Interest (+5%) or Debt Interest (-15%)
        let interest = 0;
        if (p.shipSavings > 0) {
            interest = Math.floor(p.shipSavings * 0.05);
            p.shipSavings += interest;
        } else if (p.shipSavings < 0) {
            interest = Math.floor(p.shipSavings * 0.15); // negative
            totalNetIncome += interest; // debt interest deducted directly from gross income!
        }
        p.lastInterest = interest;
        p.lastIncomeDelta = totalNetIncome - p.lastIncome;
        p.lastIncome = totalNetIncome;

        // Handle bankruptcy if net income after debt interest is deeply negative
        if (totalNetIncome <= 0) {
            p.shipSavings += totalNetIncome;
            const maxDebt = this.getMaxDebt(p);
            if (p.shipSavings < -maxDebt && owned.length > 0) {
                // Emergency bankruptcy austerity: scrap oldest non-Colony fleet or warn
                const scrapVictim = this.getPlayerFleets(p.id).find(f => f.currentStarId && this.getDesign(f.designId)?.hullClass !== 'Colony');
                if (scrapVictim) {
                    const d = this.getDesign(scrapVictim.designId);
                    p.shipSavings += Math.round((d?.moneyCost || 1000) * scrapVictim.count * 0.5);
                    scrapVictim.count = 0;
                    this.fleets = this.fleets.filter(f => f.count > 0);
                }
                if (p.isHuman) {
                    this._addEvent('warn', `Debt crisis! Interest exceeds income ($${totalNetIncome.toLocaleString()}). Put budget into Ship Savings or abandon unprofitable colonies!`, owned[0]?.id, p.id);
                }
            }
            // Still grow population naturally on habitable worlds
            for (const s of owned) this._growStarPopulation(s, 0, p);
            return;
        }

        const prevSavings = p.shipSavings;
        const prevMetal = p.reserveMetal;

        // 3. Allocate positive spendable budget across Ship Savings, Tech, and Colonies
        const savingsSpend = totalNetIncome * (p.budgetAllocation.shipSavings / 100);
        const techSpend = totalNetIncome * (p.budgetAllocation.tech / 100);
        p.shipSavings += Math.floor(savingsSpend);
        p.money = Math.round(totalNetIncome);

        let overflowToSavings = 0;

        // 4. Per-Planet Terraforming & Mining (Diminishing Returns: C * sqrt(spend))
        for (const s of owned) {
            const pct = p.budgetAllocation.planets[s.id] || 0;
            const pBudget = totalNetIncome * (pct / 100);
            const mineShare = pBudget * ((s.localSplit?.mining ?? 50) / 100);
            const terraShare = pBudget * ((s.localSplit?.terraforming ?? 50) / 100);

            // Terraforming toward 72.0°F
            const tempDiff = Math.abs(s.temperature - 72.0);
            let actualTerraUsed = 0;
            if (tempDiff > 0.05 && terraShare > 0) {
                const maxDelta = 0.45 * Math.sqrt(terraShare);
                if (maxDelta >= tempDiff) {
                    // Needed spend to hit exactly 72°F; excess rolls into Ship Savings!
                    actualTerraUsed = Math.pow(tempDiff / 0.45, 2);
                    overflowToSavings += Math.max(0, terraShare - actualTerraUsed);
                    s.temperature = 72.0;
                    s.localSplit = { mining: 100, terraforming: 0 };
                    if (p.isHuman) this._addEvent('terra', `You have completely terraformed ${s.name} to 72.0°F!`, s.id, p.id);
                } else {
                    actualTerraUsed = terraShare;
                    s.temperature = Number((s.temperature + (s.temperature < 72 ? maxDelta : -maxDelta)).toFixed(1));
                }
            } else {
                overflowToSavings += terraShare;
            }

            // Mining finite Metal
            if (s.metal > 0 && mineShare > 0) {
                const mineMult = p.miningBonusTurns > 0 ? 1.35 : 1.0;
                const rawMined = Math.floor(15 * mineMult * Math.sqrt(mineShare));
                if (rawMined >= s.metal) {
                    const neededSpend = Math.pow(s.metal / (15 * mineMult), 2);
                    overflowToSavings += Math.max(0, mineShare - neededSpend);
                    p.reserveMetal += s.metal;
                    s.metal = 0;
                    if (p.isHuman) {
                        const inhosp = computeHabitability(72, s.gravity) === 0;
                        this._addEvent('warn', `${s.name} has run out of metal.${inhosp ? ' You should probably evacuate it.' : ''}`, s.id, p.id);
                    }
                } else {
                    p.reserveMetal += rawMined;
                    s.metal -= rawMined;
                }
            } else {
                overflowToSavings += mineShare;
            }

            // Population growth (boosted by Terraforming investment, NOT Mining!)
            this._growStarPopulation(s, actualTerraUsed, p);
            s.income = computePlanetIncome(s.population, s.temperature, s.gravity);
            this._recordExploration(p, s);
        }

        p.shipSavings += Math.floor(overflowToSavings);
        p.lastShipSavingsDelta = p.shipSavings - prevSavings;
        p.lastMetalDelta = p.reserveMetal - prevMetal;

        // 5. Technology Research (6 tracks with sqrt diminishing returns!)
        if (techSpend > 0) {
            for (const t of TECH_TYPES) {
                const tShare = techSpend * ((p.techAllocation[t] || 0) / 100);
                if (tShare <= 0) continue;
                const gain = Math.sqrt(tShare) * 1.75;
                p.techProgress[t] = (p.techProgress[t] || 0) + gain;

                if (t === 'radical') {
                    const need = getTechLevelUpCost(p.techLevels.radical, 'radical');
                    if (p.techProgress.radical >= need) {
                        p.techProgress.radical -= need;
                        p.techLevels.radical++;
                        this._triggerRadicalBreakthrough(p);
                    }
                } else {
                    let need = getTechLevelUpCost(p.techLevels[t], t);
                    while (p.techProgress[t] >= need) {
                        p.techProgress[t] -= need;
                        p.techLevels[t]++;
                        if (p.isHuman) {
                            const label = t.charAt(0).toUpperCase() + t.slice(1);
                            this._addEvent('tech', `${label} Tech advanced to Level ${p.techLevels[t]}!`, p.homeStarId, p.id);
                            this._emitAudio('tech');
                        }
                        need = getTechLevelUpCost(p.techLevels[t], t);
                    }
                }
            }
        }
    }

    _growStarPopulation(star, terraSpend, player) {
        const maxPop = computeMaxPopulation(star.temperature, star.gravity);
        if (star.population >= maxPop) return;
        const h = computeHabitability(star.temperature, star.gravity);
        const terraBoost = terraSpend > 0 ? Math.min(0.18, Math.sqrt(terraSpend) * 0.0014) : 0;
        const rate = 0.04 + 0.14 * h + terraBoost;
        const minStep = h > 0 ? Math.max(8, Math.round(18 * h)) : 1;
        // Occasional random Baby Boom!
        let boom = 1;
        if (h >= 0.45 && star.population < maxPop * 0.8 && this.rng() < 0.025) {
            boom = 1.65;
            if (player.isHuman) {
                this._addEvent('boom', `It's a baby boom! The population at ${star.name} has started growing quickly.`, star.id, player.id);
            }
        }
        const delta = Math.max(minStep, Math.round(star.population * rate * boom));
        star.population = Math.min(maxPop, star.population + delta);
    }

    _triggerRadicalBreakthrough(p) {
        // In v5.0, Radical Tech can unlock Biological (0 Fe) and Decoy hulls!
        if (this.rulesVersion === '5.0') {
            if (!p.unlockedHulls.includes('Biological') && this.rng() < 0.45) {
                p.unlockedHulls.push('Biological');
                if (p.isHuman) {
                    this._addEvent('tech', `RADICAL BREAKTHROUGH! Unlocked BIOLOGICAL STARSHIPS (0 Metal cost, self-refueling organic hull)!`, p.homeStarId, p.id);
                    this._emitAudio('tech');
                }
                return;
            }
            if (!p.unlockedHulls.includes('Decoy') && this.rng() < 0.45) {
                p.unlockedHulls.push('Decoy');
                if (p.isHuman) {
                    this._addEvent('tech', `RADICAL BREAKTHROUGH! Unlocked DECOY HULLS (ultra-cheap scouts & bluff ships)!`, p.homeStarId, p.id);
                    this._emitAudio('tech');
                }
                return;
            }
        }
        const roll = Math.floor(this.rng() * 5);
        if (roll === 0) {
            const pick = ['weapons', 'shields', 'range', 'speed'][Math.floor(this.rng() * 4)];
            p.tempTechBonus[pick] = (p.tempTechBonus[pick] || 0) + 2;
            p.tempBonusTurns = 5;
            if (p.isHuman) this._addEvent('tech', `RADICAL BREAKTHROUGH! Experimental ${pick.toUpperCase()} surge (+2 temporary level for 5 turns)!`, p.homeStarId, p.id);
        } else if (roll === 1) {
            p.miningBonusTurns = 6;
            if (p.isHuman) this._addEvent('metal', `RADICAL BREAKTHROUGH! Plasma Drills boost mining extraction by +35% for 6 turns!`, p.homeStarId, p.id);
        } else if (roll === 2) {
            // Weather Control pulse across all colonies
            for (const s of this.getOwnedStars(p.id)) {
                const diff = 72 - s.temperature;
                s.temperature = Number((s.temperature + clamp(diff, -35, 35)).toFixed(1));
            }
            if (p.isHuman) this._addEvent('terra', `RADICAL BREAKTHROUGH! Orbital Weather Control shifts all colonies up to 35°F closer to 72°F!`, p.homeStarId, p.id);
        } else if (roll === 3) {
            // Bio-boom across colonies
            for (const s of this.getOwnedStars(p.id)) {
                const maxP = computeMaxPopulation(s.temperature, s.gravity);
                s.population = Math.min(maxP, Math.round(s.population * 1.25) + 40);
            }
            if (p.isHuman) this._addEvent('boom', `RADICAL BREAKTHROUGH! Bio-Cloners trigger a galaxy-wide Baby Boom (+25% pop)!`, p.homeStarId, p.id);
        } else {
            p.initiativeBonusTurns = 5;
            p.reserveMetal += 2200;
            if (p.isHuman) this._addEvent('tech', `RADICAL BREAKTHROUGH! Matter Replicator yields +2,200 Fe & Tactical Overdrive (+1 combat initiative)!`, p.homeStarId, p.id);
        }
        if (p.isHuman) this._emitAudio('tech');
    }

    // --- Multi-Round Speed-Initiative Combat & Planetary Bombardment ---
    _resolveStarCombat(starId) {
        const star = this.getStar(starId);
        if (!star) return;
        const present = this.getStationedFleets(starId);
        const ownerIds = new Set(present.map(f => f.ownerId));
        if (star.ownerId) ownerIds.add(star.ownerId);

        // Check whether any two present owners are hostile (non-allied)
        const ownersArr = Array.from(ownerIds);
        let hostilePairExists = false;
        for (let i = 0; i < ownersArr.length && !hostilePairExists; i++) {
            for (let j = i + 1; j < ownersArr.length; j++) {
                if (!this.areAllied(ownersArr[i], ownersArr[j])) {
                    hostilePairExists = true;
                    break;
                }
            }
        }
        if (!hostilePairExists) return;

        // Build combatant groups
        const groups = present.map(f => {
            const d = this.getDesign(f.designId);
            const p = this.getPlayer(f.ownerId);
            const initBonus = p?.initiativeBonusTurns > 0 ? 1 : 0;
            return {
                fleet: f,
                ownerId: f.ownerId,
                ownerName: p?.name || f.ownerId,
                color: p?.color || '#fff',
                designName: d.name,
                hullClass: d.hullClass,
                weapons: d.weapons,
                shields: d.shields,
                speed: d.hullClass === 'Satellite' ? 0.5 : (d.speed + initBonus),
                metalCost: d.metalCost,
                hpPerShip: getHullHitPoints(d.hullClass, this.rulesVersion),
                fireMult: getHullFireMultiplier(d.hullClass),
                initialCount: f.count,
                count: f.count,
                damageOnLead: 0,
                wipedRound: null
            };
        });

        const startOwnerId = star.ownerId;
        const startPop = star.population;
        const replayRounds = [];
        let totalDestroyedMetal = 0;

        const targetPriority = { Colony: 0, Tanker: 1, Dreadnought: 2, Fighter: 3, Biological: 4, Scout: 5, Decoy: 6, Satellite: 7 };

        const hasHostileShips = () => {
            const alive = groups.filter(g => g.count > 0);
            for (let i = 0; i < alive.length; i++) {
                for (let j = i + 1; j < alive.length; j++) {
                    if (alive[i].ownerId !== alive[j].ownerId && !this.areAllied(alive[i].ownerId, alive[j].ownerId)) {
                        return true;
                    }
                }
            }
            return false;
        };

        // Space Battle Phase (up to 35 rounds)
        for (let round = 1; round <= 35 && hasHostileShips(); round++) {
            const order = groups.filter(g => g.count > 0).sort((a, b) => (b.speed - a.speed) || (this.rng() - 0.5));
            const shots = [];

            for (const atk of order) {
                if (atk.count <= 0) continue;
                const enemies = groups.filter(g => g.count > 0 && g.ownerId !== atk.ownerId && !this.areAllied(atk.ownerId, g.ownerId));
                if (!enemies.length) break;
                enemies.sort((a, b) => (targetPriority[a.hullClass] - targetPriority[b.hullClass]) || (b.weapons - a.weapons));
                const target = enemies[0];

                const dmgPerShip = computeWeaponDamage(atk.weapons, target.shields) * (atk.fireMult || 1);
                const totalDmg = dmgPerShip * atk.count * (0.85 + this.rng() * 0.30);
                target.damageOnLead += totalDmg;
                const killed = Math.min(target.count, Math.floor(target.damageOnLead / target.hpPerShip));
                if (killed > 0) {
                    target.count -= killed;
                    target.damageOnLead -= killed * target.hpPerShip;
                    totalDestroyedMetal += killed * target.metalCost;
                    if (target.count <= 0) {
                        target.count = 0;
                        target.wipedRound = round;
                    }
                }
                shots.push({
                    fromOwner: atk.ownerId,
                    fromName: atk.designName,
                    fromHull: atk.hullClass,
                    toOwner: target.ownerId,
                    toName: target.designName,
                    toHull: target.hullClass,
                    killed,
                    targetLeft: target.count
                });
            }

            replayRounds.push({ round, shots });
        }

        // Sync surviving fleet counts
        for (const g of groups) {
            g.fleet.count = g.count;
        }
        this.fleets = this.fleets.filter(f => f.count > 0);

        // Planetary Bombardment Phase (surviving hostile ships pound enemy colony!)
        let planetDestroyed = false;
        let popKilled = 0;
        if (star.ownerId) {
            const attackers = groups.filter(g =>
                g.count > 0 && g.ownerId !== star.ownerId && !this.areAllied(g.ownerId, star.ownerId) && g.hullClass !== 'Colony'
            );
            const defendersStillAlive = groups.some(g =>
                g.count > 0 && (g.ownerId === star.ownerId || this.areAllied(g.ownerId, star.ownerId))
            );
            if (attackers.length > 0 && !defendersStillAlive) {
                for (let bRound = 1; bRound <= 12 && star.population > 0; bRound++) {
                    const liveAtks = attackers.filter(g => g.fleet.count > 0);
                    if (!liveAtks.length) break;
                    let roundPopDmg = 0;
                    for (const a of liveAtks) {
                        const mult = a.hullClass === 'Dreadnought' ? 2375 : (a.hullClass === 'Scout' || a.hullClass === 'Decoy' || a.hullClass === 'Tanker' ? 28 : 95);
                        roundPopDmg += a.fleet.count * a.weapons * mult;
                    }
                    const killedPop = Math.min(star.population, Math.max(15, Math.round(roundPopDmg)));
                    star.population -= killedPop;
                    popKilled += killedPop;

                    // Light planetary militia resistance (can destroy weak lone Scouts, rarely hurts strong Fighters)
                    if (star.population > 0) {
                        const targetAtk = liveAtks[0];
                        const militiaDmg = computeWeaponDamage(1, targetAtk.shields) * (1 + star.population / 900);
                        targetAtk.damageOnLead += militiaDmg;
                        const lost = Math.min(targetAtk.fleet.count, Math.floor(targetAtk.damageOnLead / targetAtk.hpPerShip));
                        if (lost > 0) {
                            targetAtk.fleet.count -= lost;
                            targetAtk.count = targetAtk.fleet.count;
                            targetAtk.damageOnLead -= lost * targetAtk.hpPerShip;
                            totalDestroyedMetal += lost * targetAtk.metalCost;
                        }
                    }
                }
                this.fleets = this.fleets.filter(f => f.count > 0);
                if (star.population <= 0) {
                    const prevOwner = this.getPlayer(star.ownerId);
                    star.ownerId = null;
                    star.population = 0;
                    star.income = 0;
                    planetDestroyed = true;
                    if (prevOwner) {
                        delete prevOwner.budgetAllocation.planets[star.id];
                        this._normalizeGlobalBudget(prevOwner);
                    }
                }
            }
        }

        // Battle Scars & Conservation of Metal (40% of destroyed ship metal falls onto the planet!)
        const debrisMetal = Math.round(totalDestroyedMetal * 0.40);
        if (debrisMetal > 0) {
            star.metal += debrisMetal;
        }
        if (totalDestroyedMetal >= 400 || planetDestroyed) {
            star.battleScar = true;
        }

        // Determine Round-1 Annihilation Fog per participant
        const round1WipeFor = [];
        for (const oid of ownersArr) {
            const myGroups = groups.filter(g => g.ownerId === oid);
            if (myGroups.length > 0 && myGroups.every(g => g.count === 0 && g.wipedRound === 1) && startOwnerId !== oid) {
                round1WipeFor.push(oid);
            }
        }

        const survivorsByOwner = new Set(groups.filter(g => g.count > 0).map(g => g.ownerId));
        const battleRecord = {
            id: `bat_${this.nextBattleId++}`,
            year: this.year,
            starId: star.id,
            starName: star.name,
            startOwnerId,
            planetDestroyed,
            popKilled,
            debrisMetal,
            round1WipeFor,
            winnerIds: Array.from(survivorsByOwner),
            participants: groups.map(g => ({
                ownerId: g.ownerId,
                ownerName: g.ownerName,
                color: g.color,
                designName: g.designName,
                hullClass: g.hullClass,
                weapons: g.weapons,
                shields: g.shields,
                initialCount: g.initialCount,
                survivingCount: g.count
            })),
            rounds: replayRounds
        };
        this.battles.unshift(battleRecord);
        if (this.battles.length > 50) this.battles.length = 50;

        // Notify involved Human player (and update exploration intel)
        const human = this.getHumanPlayer();
        const humanInvolved = human && (ownersArr.includes(human.id) || startOwnerId === human.id);
        for (const oid of ownersArr) {
            const pl = this.getPlayer(oid);
            if (pl && !round1WipeFor.includes(oid)) this._recordExploration(pl, star);
        }
        if (humanInvolved) {
            const wipedR1 = round1WipeFor.includes(human.id);
            const humanWon = survivorsByOwner.has(human.id) && !planetDestroyed;
            let summary = wipedR1
                ? `Battle at ${star.name}: Your forces were annihilated in Round 1! Enemy strength unknown.`
                : `Battle at ${star.name}: ${planetDestroyed ? `Colony at ${star.name} was wiped out!` : (humanWon ? 'Victory!' : 'Defeat!')}`;
            this._addEvent('battle', summary, star.id, human.id, battleRecord.id);
            if (debrisMetal > 0 && !wipedR1) {
                this._addEvent('metal', `${debrisMetal.toLocaleString()} metal has fallen onto ${star.name} from your recent battle.`, star.id, human.id);
            }
            this._emitAudio(planetDestroyed || !humanWon ? 'explosion' : 'laser');
        } else if (totalDestroyedMetal >= 1500 && human) {
            // Far-off major battle scar visible as a galactic news hint
            this._addEvent('battle', `Sensors detected a massive space battle near ${star.name}.`, star.id, null, battleRecord.id);
        }
    }

    // --- Optional Spaceward Ho! Nova (Anti-Snowball Calamity) ---
    _checkNovaEvent() {
        if (this.turn < 10) return false;
        if (this.novaCooldown > 0) { this.novaCooldown--; return false; }
        const alive = this.players.filter(p => p.alive);
        if (alive.length < 2) return false;

        const ranked = alive.map(p => ({
            p,
            colonies: this.getOwnedStars(p.id),
            power: this.getOwnedStars(p.id).length * 25 + this.getShipPower(p.id) * 0.4 + Math.max(0, p.lastIncome) / 3000
        })).sort((a, b) => b.power - a.power);

        const leader = ranked[0], runner = ranked[1];
        if (leader.colonies.length < 5 || (leader.colonies.length - runner.colonies.length < 3 && leader.power < runner.power * 1.55)) {
            return false;
        }
        const candidates = leader.colonies.filter(s => s.id !== leader.p.homeStarId);
        if (!candidates.length) return false;

        this.novaCooldown = 4;
        this.novaCount++;
        const victim = candidates[Math.floor(this.rng() * candidates.length)];
        victim.ownerId = null;
        victim.population = 0;
        victim.income = 0;
        victim.temperature = 380.0;
        victim.novaScar = true;
        victim.battleScar = true;
        // Destroy fleets caught in the Nova blast
        for (const f of this.getStationedFleets(victim.id)) f.count = 0;
        this.fleets = this.fleets.filter(f => f.count > 0);
        delete leader.p.budgetAllocation.planets[victim.id];
        this._normalizeGlobalBudget(leader.p);

        this._addEvent('nova', `SOLAR NOVA! ${victim.name} (owned by ${leader.p.name}) exploded in a blinding flare, scorching the world to 380°F!`, victim.id, null);
        this._emitAudio('explosion');
        return true;
    }

    _checkVictory() {
        if (this.gameOver) return;
        for (const p of this.players) {
            if (!p.alive) continue;
            const colonies = this.getOwnedStars(p.id).length;
            const hasColonyShip = this.getPlayerFleets(p.id).some(f => this.getDesign(f.designId)?.hullClass === 'Colony');
            if (colonies === 0 && !hasColonyShip) {
                p.alive = false;
                for (const f of this.fleets) {
                    if (f.ownerId === p.id) f.count = 0;
                }
                this.fleets = this.fleets.filter(f => f.count > 0);
                this._addEvent('news', `NEWS EXTRA! ${p.name} has just been eliminated from the galaxy!`, p.homeStarId, null);
            }
        }

        const alive = this.players.filter(p => p.alive);
        if (alive.length === 1) {
            this.gameOver = true;
            this.winnerId = alive[0].id;
            this.victorySummary = `${alive[0].name} conquered the galaxy in Year ${this.year} (${this.turn} turns)!`;
            this._addEvent('news', `GALACTIC VICTORY! ${this.victorySummary}`, alive[0].homeStarId, alive[0].id);
            this._emitAudio('victory');
            return;
        }
        // Allied coalition victory: all remaining living players are mutually allied!
        if (alive.length > 1) {
            let allAllied = true;
            for (let i = 0; i < alive.length && allAllied; i++) {
                for (let j = i + 1; j < alive.length; j++) {
                    if (!this.areAllied(alive[i].id, alive[j].id)) allAllied = false;
                }
            }
            if (allAllied) {
                this.gameOver = true;
                this.winnerId = alive.find(p => p.isHuman)?.id || alive[0].id;
                this.victorySummary = `Allied Victory in Year ${this.year}: ${alive.map(p => p.name).join(' & ')} rule the galaxy together!`;
                this._addEvent('news', `ALLIED VICTORY! ${this.victorySummary}`, null, null);
                this._emitAudio('victory');
            }
        }
    }

    _recordHistorySnapshot() {
        const snap = { year: this.year, turn: this.turn, players: {} };
        for (const p of this.players) {
            const cols = this.getOwnedStars(p.id);
            const pop = cols.reduce((s, c) => s + c.population, 0);
            const inc = cols.reduce((s, c) => s + Math.max(0, c.income), 0);
            const techAvg = Number(((p.techLevels.range + p.techLevels.speed + p.techLevels.weapons + p.techLevels.shields) / 4).toFixed(2));
            snap.players[p.id] = {
                alive: p.alive,
                colonies: cols.length,
                pop,
                income: inc,
                shipPower: this.getShipPower(p.id),
                techAvg
            };
        }
        this.history.push(snap);
        if (this.history.length > 120) this.history.shift();
    }

    // --- Smart Multi-Archetype AI & Auto-Play Controller ---
    runAITurn(playerId) {
        const p = this.getPlayer(playerId);
        if (!p || !p.alive || this.gameOver) return;
        const owned = this.getOwnedStars(p.id);
        if (!owned.length) {
            // Try to land any surviving ColonyShip on an unowned star
            for (const f of this.getPlayerFleets(p.id)) {
                if (!f.currentStarId || f.destinationStarId) continue;
                const d = this.getDesign(f.designId);
                if (d?.hullClass === 'Colony') {
                    const target = this.stars.find(s => !s.ownerId && this.evaluateMoveOrder(f.id, s.id).valid);
                    if (target) this.orderFleetMove(p.id, f.id, target.id);
                }
            }
            return;
        }

        // 1. Abandon depleted inhospitable strip-mines
        for (const s of owned) {
            if (owned.length > 1 && s.metal <= 0 && computeHabitability(72, s.gravity) === 0) {
                this.abandonColony(p.id, s.id);
            }
        }
        const activeOwned = this.getOwnedStars(p.id);

        // 2. Tune Global Budget & Local Planet Splits (never touch Human's tech bars on Auto Play!)
        const shipShare = p.personality === 'Militarist' ? 40 : (p.personality === 'Technocrat' ? 28 : 34);
        const techShare = p.personality === 'Technocrat' ? 42 : (p.personality === 'Militarist' ? 26 : 32);
        const developing = activeOwned.filter(s => s.metal > 0 || Math.abs(s.temperature - 72) > 0.5);
        p.budgetAllocation.shipSavings = shipShare;
        p.budgetAllocation.tech = techShare;
        p.budgetAllocation.planets = {};
        const perPlanet = developing.length > 0 ? (100 - shipShare - techShare) / developing.length : 0;
        for (const s of activeOwned) {
            p.budgetAllocation.planets[s.id] = developing.includes(s) ? perPlanet : 0;
            const habitable = computeHabitability(72, s.gravity) > 0;
            if (!habitable) s.localSplit = { mining: 100, terraforming: 0 };
            else if (Math.abs(s.temperature - 72) <= 0.5) s.localSplit = { mining: 100, terraforming: 0 };
            else if (s.metal <= 0) s.localSplit = { mining: 0, terraforming: 100 };
            else s.localSplit = { mining: p.reserveMetal < 2500 ? 65 : 30, terraforming: p.reserveMetal < 2500 ? 35 : 70 };
        }
        this._normalizeGlobalBudget(p);

        // 3. Ensure up-to-date ship designs when tech improves
        const ensureBestDesign = (hullClass) => {
            const maxS = this.getMaxAllowedStats(p.id, hullClass);
            const mine = this.shipDesigns.filter(d => d.ownerId === p.id && d.hullClass === hullClass && !d.scrapping);
            const best = mine.sort((a, b) => (b.weapons + b.shields + b.range + b.speed) - (a.weapons + a.shields + a.range + a.speed))[0];
            if (!best) return this.createShipDesign(p.id, { hullClass, ...maxS });
            const gap = (maxS.weapons - best.weapons) + (maxS.shields - best.shields) + (maxS.range - best.range) + (maxS.speed - best.speed);
            if (gap >= 2) {
                return this.createShipDesign(p.id, {
                    name: `${hullClass.slice(0, 3)}-${maxS.weapons}/${maxS.shields}R${maxS.range}`,
                    hullClass,
                    ...maxS
                });
            }
            return best;
        };

        const scoutDes = ensureBestDesign('Scout');
        const colDes = ensureBestDesign('Colony');
        const ftrDes = ensureBestDesign('Fighter');
        const satDes = ensureBestDesign('Satellite');

        // Adaptive Tech Spending for AI (push Range if isolated, Mini if low metal, or Weapons/Shields if outgunned!)
        const enemyStars = this.stars.filter(s => s.ownerId && s.ownerId !== p.id && !this.areAllied(p.id, s.ownerId) && p.explored[s.id]);
        if (!p.isHuman) {
            const anyReachableEnemy = enemyStars.some(es => activeOwned.some(os => this.getStarDistanceUnits(os, es) <= ftrDes.range));
            const maxOtherPower = Math.max(0, ...this.players.filter(o => o.alive && o.id !== p.id).map(o => this.getShipPower(o.id)));
            if (!anyReachableEnemy && p.techLevels.range < 14) {
                p.techAllocation = { range: 48, speed: 15, weapons: 16, shields: 13, mini: 5, radical: 3 };
            } else if (p.reserveMetal < 2000 && p.techLevels.mini < 8) {
                p.techAllocation = { range: 16, speed: 14, weapons: 24, shields: 20, mini: 22, radical: 4 };
            } else if (maxOtherPower > this.getShipPower(p.id) * 1.15) {
                p.techAllocation = { range: 16, speed: 18, weapons: 32, shields: 26, mini: 5, radical: 3 };
            }
        }

        // 4. Build Ships cleanly from Ship Savings (avoid reckless debt unless under threat)
        const shipyard = activeOwned[Math.floor(this.rng() * activeOwned.length)];
        const myFleets = this.getPlayerFleets(p.id);
        const scoutCount = myFleets.filter(f => this.getDesign(f.designId)?.hullClass === 'Scout').length;
        const colShipCount = myFleets.filter(f => this.getDesign(f.designId)?.hullClass === 'Colony').reduce((s, f) => s + f.count, 0);
        const unexplored = this.stars.filter(s => !p.explored[s.id]);

        const goodUnowned = this.stars.filter(s =>
            !s.ownerId && p.explored[s.id] && (computeHabitability(72, s.gravity) >= 0.25 || (p.reserveMetal < 3000 && s.metal > 7000))
        );
        const unprofitableCount = activeOwned.filter(s => s.income < 0).length;
        const maxColonyBurst = p.skill === 'Smart' ? 3 : 2;

        if (unexplored.length > 0 && scoutCount < 3 && p.shipSavings >= scoutDes.moneyCost && p.reserveMetal >= scoutDes.metalCost) {
            this.buildShips(p.id, shipyard.id, scoutDes.id, 1);
        }
        if (goodUnowned.length > 0 && colShipCount < 1 && unprofitableCount < maxColonyBurst && p.shipSavings >= colDes.moneyCost && p.reserveMetal >= colDes.metalCost) {
            this.buildShips(p.id, shipyard.id, colDes.id, 1);
        }
        // Build defensive Satellite on undefended homeworld / rich frontier
        for (const s of activeOwned) {
            const sats = this.getStationedFleets(s.id, p.id).filter(f => this.getDesign(f.designId)?.hullClass === 'Satellite')
                .reduce((acc, f) => acc + f.count, 0);
            if (sats < (s.id === p.homeStarId ? 2 : 1) && p.shipSavings >= satDes.moneyCost + 4000 && p.reserveMetal >= satDes.metalCost) {
                this.buildShips(p.id, s.id, satDes.id, 1);
                break;
            }
        }
        // Build Warships on frontier shipyard (Dreadnought or Biological when v5.0 conditions fit, else Fighters!)
        const frontierYard = enemyStars.length > 0
            ? activeOwned.slice().sort((a, b) => Math.hypot(a.x - enemyStars[0].x, a.y - enemyStars[0].y) - Math.hypot(b.x - enemyStars[0].x, b.y - enemyStars[0].y))[0]
            : shipyard;
        if (this.rulesVersion === '5.0' && p.unlockedHulls.includes('Biological') && p.reserveMetal < 1500 && p.shipSavings > 24000) {
            const bioDes = ensureBestDesign('Biological');
            if (bioDes) this.buildShips(p.id, frontierYard.id, bioDes.id, 1);
        }
        if (this.rulesVersion === '5.0' && p.shipSavings > 220000 && p.reserveMetal > 18000 && this.rng() < 0.3) {
            const dreadDes = ensureBestDesign('Dreadnought');
            if (dreadDes) this.buildShips(p.id, frontierYard.id, dreadDes.id, 1);
        }
        let buildGuard = 0;
        while (buildGuard++ < 6 && p.shipSavings >= ftrDes.moneyCost + (ftrDes.builtCount === 0 ? ftrDes.protoFee : 0) && p.reserveMetal >= ftrDes.metalCost) {
            const res = this.buildShips(p.id, frontierYard.id, ftrDes.id, 1);
            if (!res.ok) break;
        }

        // Merge idle identical Fighter fleets at the same star before launching
        for (const s of activeOwned) {
            const designIds = new Set(this.getStationedFleets(s.id, p.id)
                .filter(f => !f.destinationStarId && this.getDesign(f.designId)?.hullClass === 'Fighter')
                .map(f => f.designId));
            for (const did of designIds) this.mergeStationedFleets(p.id, s.id, did);
        }

        // 5. Issue Fleet Movement Orders
        const targetedUnexplored = new Set(this.getPlayerFleets(p.id).filter(f => f.destinationStarId).map(f => f.destinationStarId));
        for (const f of this.getPlayerFleets(p.id)) {
            if (!f.currentStarId || f.destinationStarId) continue;
            const d = this.getDesign(f.designId);
            if (!d || d.hullClass === 'Satellite') continue;
            const here = this.getStar(f.currentStarId);

            if (d.hullClass === 'Scout') {
                // Chart nearest unexplored star within range (preferring round-trip when possible)
                const cands = this.stars.filter(s => !p.explored[s.id] && !targetedUnexplored.has(s.id) && this.evaluateMoveOrder(f.id, s.id).valid)
                    .sort((a, b) => Math.hypot(a.x - here.x, a.y - here.y) - Math.hypot(b.x - here.x, b.y - here.y));
                if (cands[0]) {
                    this.orderFleetMove(p.id, f.id, cands[0].id);
                    targetedUnexplored.add(cands[0].id);
                } else if (here.ownerId !== p.id) {
                    // Return home to refuel if maroon-risk
                    const home = activeOwned.slice().sort((a, b) => Math.hypot(a.x - here.x, a.y - here.y) - Math.hypot(b.x - here.x, b.y - here.y))[0];
                    if (home && this.evaluateMoveOrder(f.id, home.id).valid) this.orderFleetMove(p.id, f.id, home.id);
                }
            } else if (d.hullClass === 'Colony') {
                const cands = goodUnowned.filter(s => !targetedUnexplored.has(s.id) && this.evaluateMoveOrder(f.id, s.id).valid)
                    .sort((a, b) => computeHabitability(72, b.gravity) - computeHabitability(72, a.gravity));
                if (cands[0]) {
                    this.orderFleetMove(p.id, f.id, cands[0].id);
                    targetedUnexplored.add(cands[0].id);
                }
            } else if (d.hullClass === 'Fighter' || d.hullClass === 'Dreadnought' || d.hullClass === 'Biological') {
                const strikeThreshold = d.hullClass === 'Dreadnought' ? 1 : (p.skill === 'Dumb' ? 2 : 3);
                if (f.count < strikeThreshold && activeOwned.some(s => s.id === f.currentStarId)) continue;
                // Attack nearest known enemy colony in range!
                const enemyTargets = this.stars.filter(s =>
                    s.ownerId && s.ownerId !== p.id && !this.areAllied(p.id, s.ownerId) && p.explored[s.id] && this.evaluateMoveOrder(f.id, s.id).valid
                ).sort((a, b) => Math.hypot(a.x - here.x, a.y - here.y) - Math.hypot(b.x - here.x, b.y - here.y));

                if (enemyTargets[0]) {
                    this.orderFleetMove(p.id, f.id, enemyTargets[0].id);
                } else if (enemyStars.length > 0) {
                    // Forward-stage toward the closest owned colony to the enemy
                    const staging = activeOwned.filter(s => s.id !== f.currentStarId && this.evaluateMoveOrder(f.id, s.id).valid)
                        .sort((a, b) => Math.hypot(a.x - enemyStars[0].x, a.y - enemyStars[0].y) - Math.hypot(b.x - enemyStars[0].x, b.y - enemyStars[0].y))[0];
                    if (staging && Math.hypot(staging.x - enemyStars[0].x, staging.y - enemyStars[0].y) < Math.hypot(here.x - enemyStars[0].x, here.y - enemyStars[0].y) - 40) {
                        this.orderFleetMove(p.id, f.id, staging.id);
                    }
                } else {
                    // If no enemies discovered yet, scout with idle Fighter!
                    const unk = this.stars.filter(s => !p.explored[s.id] && this.evaluateMoveOrder(f.id, s.id).valid)
                        .sort((a, b) => Math.hypot(a.x - here.x, a.y - here.y) - Math.hypot(b.x - here.x, b.y - here.y))[0];
                    if (unk) this.orderFleetMove(p.id, f.id, unk.id);
                }
            }
        }
    }

    // --- Serialization (Save / Load) ---
    serializeState() {
        return JSON.stringify({
            version: 2,
            seed: this.seed,
            width: this.width,
            height: this.height,
            galaxySize: this.galaxySize,
            starCount: this.starCount,
            mapStyle: this.mapStyle,
            rulesVersion: this.rulesVersion,
            aiCount: this.aiCount,
            aiSkill: this.aiSkill,
            humanSkill: this.humanSkill,
            allAI: this.allAI,
            novaEnabled: this.novaEnabled,
            novaCooldown: this.novaCooldown,
            novaCount: this.novaCount,
            turn: this.turn,
            year: this.year,
            gameOver: this.gameOver,
            winnerId: this.winnerId,
            victorySummary: this.victorySummary,
            nextDesignId: this.nextDesignId,
            nextFleetId: this.nextFleetId,
            nextEventId: this.nextEventId,
            nextBattleId: this.nextBattleId,
            players: this.players,
            stars: this.stars,
            shipDesigns: this.shipDesigns,
            fleets: this.fleets,
            events: this.events,
            battles: this.battles,
            history: this.history
        });
    }

    loadState(raw) {
        const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!data || data.version !== 2 || !Array.isArray(data.players) || !Array.isArray(data.stars)) {
            throw new Error('Invalid Spaceward Ho! save file.');
        }
        Object.assign(this, {
            seed: data.seed ?? 1337,
            rng: createSeededRng((data.seed ?? 1337) + (data.turn ?? 0) * 131),
            width: data.width ?? CANVAS_WIDTH,
            height: data.height ?? CANVAS_HEIGHT,
            galaxySize: data.galaxySize ?? 'Medium',
            starCount: data.starCount ?? data.stars.length,
            mapStyle: data.mapStyle ?? 'Spiral',
            rulesVersion: data.rulesVersion ?? '5.0',
            aiCount: data.aiCount ?? Math.max(1, data.players.length - 1),
            aiSkill: data.aiSkill ?? 'Normal',
            humanSkill: data.humanSkill ?? 'Normal',
            allAI: Boolean(data.allAI),
            novaEnabled: Boolean(data.novaEnabled),
            novaCooldown: data.novaCooldown ?? 0,
            novaCount: data.novaCount ?? 0,
            turn: data.turn ?? 0,
            year: data.year ?? 2000,
            gameOver: Boolean(data.gameOver),
            winnerId: data.winnerId ?? null,
            victorySummary: data.victorySummary ?? '',
            nextDesignId: data.nextDesignId ?? 1,
            nextFleetId: data.nextFleetId ?? 1,
            nextEventId: data.nextEventId ?? 1,
            nextBattleId: data.nextBattleId ?? 1,
            players: data.players,
            stars: data.stars,
            shipDesigns: data.shipDesigns ?? [],
            fleets: data.fleets ?? [],
            events: data.events ?? [],
            battles: data.battles ?? [],
            history: data.history ?? [],
            audioEvents: []
        });
        return true;
    }

    findStarAt(x, y, radius = 24) {
        let best = null, bestD = Infinity;
        for (const s of this.stars) {
            const d = Math.hypot(s.x - x, s.y - y);
            if (d <= radius && d < bestD) { bestD = d; best = s; }
        }
        return best;
    }
}
