/**
 * @file SpacewardClone/spaceward-engine.js
 * @description Pure headless 4X turn-based space strategy engine for Spaceward Ho! Lite.
 * Zero DOM dependencies; supports injectable deterministic RNG for repeatable testing.
 */

export const CANVAS_WIDTH = 2000;
export const CANVAS_HEIGHT = 1500;

export const TECH_TYPES = ['range', 'speed', 'weapons', 'shields'];

export const SHIP_SPECS = {
    Scout: {
        costMoney: 100,
        costMetal: 50,
        baseSpeed: 60,
        baseRange: 300,
        baseWeaponPower: 5,
        baseShieldPower: 4
    },
    Fighter: {
        costMoney: 250,
        costMetal: 120,
        baseSpeed: 50,
        baseRange: 250,
        baseWeaponPower: 10,
        baseShieldPower: 8
    },
    ColonyShip: {
        costMoney: 500,
        costMetal: 200,
        baseSpeed: 40,
        baseRange: 200,
        baseWeaponPower: 1,
        baseShieldPower: 1
    }
};

export const CORE_PLANETS = [
    { name: 'Earth', x: 150, y: 200, temp: 72, grav: 1.0, metal: 10000 },
    { name: 'Vulcan', x: 400, y: 150, temp: 90, grav: 1.2, metal: 6000 },
    { name: 'Andoria', x: 200, y: 450, temp: 10, grav: 0.9, metal: 7000 },
    { name: "Qo'noS", x: CANVAS_WIDTH - 300, y: CANVAS_HEIGHT - 400, temp: 65, grav: 1.3, metal: 9000 },
    { name: 'Rura Penthe', x: CANVAS_WIDTH - 150, y: CANVAS_HEIGHT - 250, temp: -20, grav: 0.7, metal: 4000 },
    { name: 'Bajor', x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT - 150, temp: 60, grav: 1.0, metal: 5000 },
    { name: 'Xindus', x: CANVAS_WIDTH / 2, y: 100, temp: 80, grav: 1.1, metal: 8000 },
    { name: 'Cardassia', x: CANVAS_WIDTH - 200, y: 200, temp: 75, grav: 1.4, metal: 7500 }
];

const PLANET_NAME_PREFIXES = [
    'Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta',
    'Iota', 'Kappa', 'Lambda', 'Mu', 'Nu', 'Xi', 'Omicron', 'Pi',
    'Rho', 'Sigma', 'Tau', 'Upsilon', 'Phi', 'Chi', 'Psi', 'Omega'
];

export function createSeededRng(seed = 1337) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export class Player {
    constructor(id, name, color, faction = 'Federation', isAI = false) {
        this.id = id;
        this.name = name;
        this.color = color;
        this.faction = faction;
        this.isAI = isAI;
        this.money = 1000;
        this.metal = 500;
        this.technologies = { range: 1, speed: 1, weapons: 1, shields: 1 };
        this.techSpending = { range: 0, speed: 0, weapons: 0, shields: 0 };
        this.techProgress = { range: 0, speed: 0, weapons: 0, shields: 0 };
        this.techLevelBaseCosts = { range: 500, speed: 400, weapons: 600, shields: 700 };
        this.planets = [];
        this.fleets = [];
    }

    getTechLevelUpCost(techType) {
        return Math.floor(this.techLevelBaseCosts[techType] * Math.pow(1.5, this.technologies[techType] - 1));
    }

    getMaxResearchBudget() {
        return Math.min(500, Math.floor(Math.max(0, this.money) * 0.20));
    }

    /**
     * Allocate research spending from 0..100 slider percentages of maxBudget,
     * normalizing down proportionally if the sum exceeds maxBudget.
     */
    allocateResearch(sliderPercents) {
        const maxBudget = this.getMaxResearchBudget();
        const desired = {};
        let totalDesired = 0;

        for (const techType of TECH_TYPES) {
            const pct = Math.max(0, Math.min(100, Number(sliderPercents?.[techType] ?? 0)));
            desired[techType] = Math.floor((pct / 100) * maxBudget);
            totalDesired += desired[techType];
        }

        if (totalDesired > maxBudget && totalDesired > 0) {
            const scale = maxBudget / totalDesired;
            for (const techType of TECH_TYPES) {
                desired[techType] = Math.floor(desired[techType] * scale);
            }
        }

        for (const techType of TECH_TYPES) {
            this.techSpending[techType] = desired[techType];
        }
        return { maxBudget, spending: { ...this.techSpending } };
    }

    updateResources() {
        let income = 0;
        for (const p of this.planets) {
            if (p.owner === this) {
                if (p.isProfitable) income += p.calculateIncome();
                else income -= 10;
            }
        }
        this.money += income;
        return income;
    }

    researchTurn(onLog = () => {}, isHuman = false) {
        let totalTechSpendingThisTurn = 0;
        for (const techType of TECH_TYPES) {
            totalTechSpendingThisTurn += this.techSpending[techType];
        }

        if (this.money >= totalTechSpendingThisTurn) {
            this.money -= totalTechSpendingThisTurn;
            for (const techType of TECH_TYPES) {
                if (this.techSpending[techType] > 0) {
                    this.techProgress[techType] += this.techSpending[techType];
                    let costForNextLevel = this.getTechLevelUpCost(techType);
                    while (this.techProgress[techType] >= costForNextLevel) {
                        this.technologies[techType]++;
                        this.techProgress[techType] -= costForNextLevel;
                        const label = techType.charAt(0).toUpperCase() + techType.slice(1);
                        onLog(`${this.name} ${label} Tech advanced to Level ${this.technologies[techType]}!`);
                        costForNextLevel = this.getTechLevelUpCost(techType);
                    }
                }
            }
            return true;
        }

        if (totalTechSpendingThisTurn > 0 && isHuman) {
            onLog(`${this.name} has insufficient funds for full research this turn.`);
        }
        return false;
    }
}

export class Planet {
    constructor(id, name, x, y, temp, gravity, metal, rng = Math.random) {
        this.id = id;
        this.name = name;
        this.x = x;
        this.y = y;
        this.radius = 12 + rng() * 8;
        this.temperature = temp;
        this.gravity = gravity;
        this.metalRemaining = metal;
        this.population = 0;
        this.owner = null;
        this.isProfitable = false;
        this.isMiningActive = true;
        this.fleetsStationed = [];
    }

    get miningRatePerTurn() {
        if (this.owner && this.population > 0 && this.metalRemaining > 0 && this.isMiningActive) {
            return Math.max(1, Math.floor(this.population / 10));
        }
        return 0;
    }

    mineMetal(onLog = () => {}, isHumanOwner = false) {
        if (this.owner && this.metalRemaining > 0 && this.isMiningActive) {
            const rate = this.miningRatePerTurn;
            const minedAmount = Math.min(this.metalRemaining, rate);
            if (minedAmount > 0) {
                this.owner.metal += minedAmount;
                this.metalRemaining -= minedAmount;
                if (isHumanOwner && this.metalRemaining < 100 && this.metalRemaining + minedAmount >= 100) {
                    onLog(`${this.name} metal reserves are running low (Remaining: ${this.metalRemaining}).`);
                }
                return minedAmount;
            }
        }
        return 0;
    }

    toggleMining(requestingPlayer, onLog = () => {}) {
        if (this.owner && this.owner === requestingPlayer) {
            this.isMiningActive = !this.isMiningActive;
            onLog(`${this.name} mining ${this.isMiningActive ? 'activated' : 'deactivated'}.`);
            return true;
        }
        return false;
    }

    colonize(player, onLog = () => {}) {
        if (!this.owner) {
            this.owner = player;
            this.population = 10;
            if (!player.planets.includes(this)) {
                player.planets.push(this);
            }
            this.isProfitable = this.gravity >= 0.4 && this.gravity <= 2.5;
            this.isMiningActive = true;
            onLog(`${player.name} colonized ${this.name}.`);
            return true;
        }
        return false;
    }

    calculateIncome() {
        if (!this.owner || !this.isProfitable) return 0;
        const tempMult = (this.temperature > 50 && this.temperature < 90) ? 1.2 : 0.6;
        return Math.floor(this.population * (2.5 / (this.gravity + 0.1)) * tempMult);
    }

    growPopulation() {
        if (this.owner && this.population > 0 && this.population < 1000) {
            let growthRate = 0.03;
            if (this.isProfitable) growthRate = 0.08;
            if (this.temperature > 60 && this.temperature < 80) growthRate += 0.04;
            const nextPop = Math.floor(this.population * (1 + growthRate));
            this.population = Math.min(1000, Math.max(this.population + 1, nextPop));
        }
    }
}

export class Fleet {
    constructor(id, owner, type, count, planetLocation, rng = Math.random) {
        const spec = SHIP_SPECS[type] || SHIP_SPECS.Scout;
        this.id = id;
        this.owner = owner;
        this.type = type;
        this.count = count;
        this.planetLocation = planetLocation;
        this.x = planetLocation ? planetLocation.x : 0;
        this.y = planetLocation ? planetLocation.y : 0;
        this.originPlanet = planetLocation;
        this.destinationPlanet = null;
        this.currentPathProgress = 0;
        this.totalTurnsToArrival = 0;
        this.turnsRemaining = 0;
        this.baseSpeed = spec.baseSpeed;
        this.baseRange = spec.baseRange;
        this.baseWeaponPower = spec.baseWeaponPower;
        this.baseShieldPower = spec.baseShieldPower;
        if (planetLocation) {
            planetLocation.fleetsStationed.push(this);
            this.repositionOrbit(planetLocation, rng);
        }
    }

    get range() {
        return Math.floor(this.baseRange * (1 + (this.owner.technologies.range - 1) * 0.25));
    }

    get speed() {
        return Math.floor(this.baseSpeed * (1 + (this.owner.technologies.speed - 1) * 0.20));
    }

    get weaponPower() {
        return Math.floor(this.baseWeaponPower * (1 + (this.owner.technologies.weapons - 1) * 0.30));
    }

    get shieldPower() {
        return Math.floor(this.baseShieldPower * (1 + (this.owner.technologies.shields - 1) * 0.30));
    }

    repositionOrbit(planet, rng = Math.random) {
        if (!planet) return;
        const angle = rng() * Math.PI * 2;
        const orbitDistance = planet.radius + 10 + rng() * 5;
        this.x = planet.x + Math.cos(angle) * orbitDistance;
        this.y = planet.y + Math.sin(angle) * orbitDistance;
    }

    distanceToPlanet(targetPlanet) {
        if (!targetPlanet) return Infinity;
        return Math.hypot(targetPlanet.x - this.x, targetPlanet.y - this.y);
    }

    canReach(targetPlanet) {
        if (!targetPlanet || !this.planetLocation || targetPlanet === this.planetLocation) return false;
        return this.distanceToPlanet(targetPlanet) <= this.range;
    }

    setDestination(targetPlanet, onLog = () => {}) {
        if (!targetPlanet || !this.planetLocation || targetPlanet === this.planetLocation) {
            return false;
        }
        const dist = this.distanceToPlanet(targetPlanet);
        if (dist > this.range) {
            onLog(`Fleet ${this.id} cannot reach ${targetPlanet.name}. Out of range (${dist.toFixed(0)} > ${this.range.toFixed(0)}).`);
            return false;
        }
        this.totalTurnsToArrival = Math.max(1, Math.ceil(dist / this.speed));
        this.turnsRemaining = this.totalTurnsToArrival;
        this.destinationPlanet = targetPlanet;
        this.originPlanet = this.planetLocation;
        this.planetLocation.fleetsStationed = this.planetLocation.fleetsStationed.filter(f => f !== this);
        this.planetLocation = null;
        this.currentPathProgress = 0;
        onLog(`Fleet ${this.id} (${this.type}) moving from ${this.originPlanet.name} to ${targetPlanet.name}. ETA: ${this.totalTurnsToArrival} turns.`);
        return true;
    }

    moveTurn(game) {
        if (!this.destinationPlanet || !this.originPlanet) return;
        const targetX = this.destinationPlanet.x;
        const targetY = this.destinationPlanet.y;
        this.turnsRemaining--;
        this.currentPathProgress = (this.totalTurnsToArrival - this.turnsRemaining) / this.totalTurnsToArrival;
        this.x = this.originPlanet.x + (targetX - this.originPlanet.x) * this.currentPathProgress;
        this.y = this.originPlanet.y + (targetY - this.originPlanet.y) * this.currentPathProgress;
        if (this.turnsRemaining <= 0) {
            this.arrive(game);
        }
    }

    arrive(game) {
        const planet = this.destinationPlanet;
        this.planetLocation = planet;
        this.destinationPlanet = null;
        this.currentPathProgress = 0;
        this.totalTurnsToArrival = 0;
        this.turnsRemaining = 0;
        this.repositionOrbit(planet, game.rng);
        planet.fleetsStationed.push(this);
        game.log(`Fleet ${this.id} arrived at ${planet.name}.`);

        // Colonize unowned planets if ColonyShip
        if (this.type === 'ColonyShip' && !planet.owner) {
            const colonized = planet.colonize(this.owner, msg => game.log(msg));
            if (colonized && planet.owner === this.owner) {
                game.removeFleet(this);
                game.log(`Colony Ship ${this.id} established new colony at ${planet.name} and was consumed.`);
                return;
            }
        }

        // Resolve combat against any stationed enemy fleets
        let enemyFleets = planet.fleetsStationed.filter(f => f.owner !== this.owner && f !== this);
        while (enemyFleets.length > 0 && this.owner.fleets.includes(this)) {
            const otherFleet = enemyFleets[0];
            game.log(`Combat at ${planet.name}! Fleet ${this.id} (W:${this.weaponPower},S:${this.shieldPower}) vs Fleet ${otherFleet.id} (W:${otherFleet.weaponPower},S:${otherFleet.shieldPower})`);
            const myDamage = Math.max(0, this.weaponPower - otherFleet.shieldPower);
            const otherDamage = Math.max(0, otherFleet.weaponPower - this.shieldPower);

            if (myDamage > otherDamage) {
                game.log(`${this.owner.name}'s Fleet ${this.id} destroyed ${otherFleet.owner.name}'s Fleet ${otherFleet.id}!`);
                game.removeFleet(otherFleet);
            } else if (otherDamage > myDamage) {
                game.log(`${otherFleet.owner.name}'s Fleet ${otherFleet.id} destroyed ${this.owner.name}'s Fleet ${this.id}!`);
                game.removeFleet(this);
                break;
            } else if (myDamage === 0 && otherDamage === 0) {
                // Both shields absorb all damage: stalemate coin-flip only if weaponPower > 0, else tiebreak
                if (game.rng() < 0.5) {
                    game.log(`Stalemate broken: ${this.owner.name}'s Fleet ${this.id} destroyed ${otherFleet.owner.name}'s Fleet ${otherFleet.id}!`);
                    game.removeFleet(otherFleet);
                } else {
                    game.log(`Stalemate broken: ${otherFleet.owner.name}'s Fleet ${otherFleet.id} destroyed ${this.owner.name}'s Fleet ${this.id}!`);
                    game.removeFleet(this);
                    break;
                }
            } else {
                if (game.rng() < 0.5) {
                    game.log(`Stalemate broken: ${this.owner.name}'s Fleet ${this.id} destroyed ${otherFleet.owner.name}'s Fleet ${otherFleet.id}!`);
                    game.removeFleet(otherFleet);
                } else {
                    game.log(`Stalemate broken: ${otherFleet.owner.name}'s Fleet ${otherFleet.id} destroyed ${this.owner.name}'s Fleet ${this.id}!`);
                    game.removeFleet(this);
                    break;
                }
            }
            enemyFleets = planet.fleetsStationed.filter(f => f.owner !== this.owner && f !== this);
        }
    }
}

export class SpacewardGame {
    constructor({
        width = CANVAS_WIDTH,
        height = CANVAS_HEIGHT,
        extraPlanetCount = 20,
        rng = Math.random
    } = {}) {
        this.width = width;
        this.height = height;
        this.extraPlanetCount = extraPlanetCount;
        this.rng = rng;
        this.players = [];
        this.planets = [];
        this.turn = 0;
        this.fleetIdCounter = 0;
        this.selectedPlanet = null;
        this.selectedFleet = null;
        this.logs = [];
        this.winner = null;
    }

    getCurrentHumanPlayer() {
        return this.players.find(p => !p.isAI) || null;
    }

    removeFleet(fleet) {
        if (!fleet) return;
        fleet.owner.fleets = fleet.owner.fleets.filter(f => f !== fleet);
        if (fleet.planetLocation) {
            fleet.planetLocation.fleetsStationed = fleet.planetLocation.fleetsStationed.filter(f => f !== fleet);
        }
        // Defensive cleanup across all planets
        for (const p of this.planets) {
            if (p.fleetsStationed.includes(fleet)) {
                p.fleetsStationed = p.fleetsStationed.filter(f => f !== fleet);
            }
        }
        if (this.selectedFleet === fleet) {
            this.selectedFleet = null;
        }
    }

    setup() {
        this.players = [];
        this.planets = [];
        this.turn = 0;
        this.fleetIdCounter = 0;
        this.selectedPlanet = null;
        this.selectedFleet = null;
        this.logs = [];
        this.winner = null;

        const player1 = new Player(1, 'Player 1', 'rgba(0,150,255,0.8)', 'Federation', false);
        const player2 = new Player(2, 'Klingon Empire', 'rgba(220,50,50,0.8)', 'Klingon', true);
        this.players.push(player1, player2);

        CORE_PLANETS.forEach((p, i) => {
            this.planets.push(new Planet(`P${i}`, p.name, p.x, p.y, p.temp, p.grav, p.metal, this.rng));
        });

        const minSeparation = 75;
        for (let i = 0; i < this.extraPlanetCount; i++) {
            const name = `${PLANET_NAME_PREFIXES[i % PLANET_NAME_PREFIXES.length]}-${Math.floor(i / PLANET_NAME_PREFIXES.length) + 1}`;
            let pX = 60 + this.rng() * (this.width - 120);
            let pY = 60 + this.rng() * (this.height - 120);
            for (let attempt = 0; attempt < 25; attempt++) {
                const candidateX = 60 + this.rng() * (this.width - 120);
                const candidateY = 60 + this.rng() * (this.height - 120);
                const tooClose = this.planets.some(existing => Math.hypot(existing.x - candidateX, existing.y - candidateY) < minSeparation);
                if (!tooClose) {
                    pX = candidateX;
                    pY = candidateY;
                    break;
                }
            }
            const pTemp = -50 + this.rng() * 150;
            const pGrav = 0.3 + this.rng() * 2.5;
            const pMetal = 1000 + Math.floor(this.rng() * 14000);
            this.planets.push(new Planet(`NP${i}`, name, pX, pY, pTemp, pGrav, pMetal, this.rng));
        }

        this.planets[0].colonize(player1, msg => this.log(msg));
        this.planets[0].population = 100;
        this.planets[0].isProfitable = true;
        this.log(`${player1.name} (Federation) established on ${this.planets[0].name}.`);

        this.planets[3].colonize(player2, msg => this.log(msg));
        this.planets[3].population = 80;
        this.planets[3].isProfitable = true;
        this.log(`${player2.name} established on ${this.planets[3].name}.`);

        return this;
    }

    buildShip(player, planet, type) {
        const spec = SHIP_SPECS[type];
        if (!spec) return null;
        const { costMoney, costMetal } = spec;
        if (player && planet && planet.owner === player && player.money >= costMoney && player.metal >= costMetal) {
            player.money -= costMoney;
            player.metal -= costMetal;
            const newFleet = new Fleet(`F-${this.fleetIdCounter++}`, player, type, 1, planet, this.rng);
            player.fleets.push(newFleet);
            this.log(`${player.name} built a ${type} at ${planet.name}.`);
            return newFleet;
        }
        this.log(`Failed to build ${type}. Resources: ${player?.money ?? 0}M, ${player?.metal ?? 0}Fe. Need: ${costMoney}M, ${costMetal}Fe.`);
        return null;
    }

    isValidFleetTarget(fleet, targetPlanet) {
        if (!fleet || !targetPlanet) return false;
        return fleet.canReach(targetPlanet);
    }

    orderFleetMove(fleet, targetPlanet) {
        if (!fleet || !targetPlanet) return false;
        return fleet.setDestination(targetPlanet, msg => this.log(msg));
    }

    nextTurn() {
        this.turn++;
        this.log(`--- Turn ${this.turn} ---`);
        const humanPlayer = this.getCurrentHumanPlayer();

        for (const player of this.players) {
            const fleetsSnapshot = [...player.fleets];
            for (const fleet of fleetsSnapshot) {
                if (player.fleets.includes(fleet) && fleet.destinationPlanet) {
                    fleet.moveTurn(this);
                }
            }
            for (const planet of player.planets) {
                if (planet.owner === player) {
                    planet.growPopulation();
                    planet.mineMetal(msg => this.log(msg), player === humanPlayer);
                }
            }
            player.updateResources();
            player.researchTurn(msg => this.log(msg), player === humanPlayer);
            if (player.isAI) {
                this.aiTurn(player);
            }
        }

        this.checkVictory();
        return this.turn;
    }

    aiTurn(player) {
        if (player.planets.length === 0) return;

        // Build ColonyShip occasionally if affordable and unowned planets exist in range
        const hasUnowned = this.planets.some(p => !p.owner);
        if (hasUnowned && player.money >= SHIP_SPECS.ColonyShip.costMoney + 200 && player.metal >= SHIP_SPECS.ColonyShip.costMetal) {
            const shipyard = player.planets.find(p => p.fleetsStationed.length < 3);
            if (shipyard && this.rng() < 0.25) {
                this.buildShip(player, shipyard, 'ColonyShip');
            }
        } else if (player.money >= SHIP_SPECS.Scout.costMoney && player.metal >= SHIP_SPECS.Scout.costMetal) {
            const homePlanet = player.planets.find(p => p.fleetsStationed.length < 2);
            if (homePlanet && this.rng() < 0.25) {
                this.buildShip(player, homePlanet, 'Scout');
            }
        }

        for (const fleet of player.fleets) {
            if (!fleet.planetLocation || fleet.destinationPlanet) continue;
            if (fleet.type === 'ColonyShip') {
                const unownedTargets = this.planets.filter(p => !p.owner && fleet.canReach(p));
                if (unownedTargets.length > 0) {
                    const target = unownedTargets[Math.floor(this.rng() * unownedTargets.length)];
                    fleet.setDestination(target, msg => this.log(msg));
                }
            } else if (this.rng() < 0.3) {
                const potentialTargets = this.planets.filter(p => p.owner !== player && fleet.canReach(p));
                if (potentialTargets.length > 0) {
                    const target = potentialTargets[Math.floor(this.rng() * potentialTargets.length)];
                    fleet.setDestination(target, msg => this.log(msg));
                }
            }
        }

        if (player.money > 200) {
            player.techSpending.range = Math.floor(player.money * 0.02);
            player.techSpending.speed = Math.floor(player.money * 0.02);
            player.techSpending.weapons = Math.floor(player.money * 0.01);
            player.techSpending.shields = 0;
        } else {
            player.techSpending = { range: 0, speed: 0, weapons: 0, shields: 0 };
        }
    }

    checkVictory() {
        const activePlayers = this.players.filter(p => p.planets.length > 0 || p.fleets.length > 0);
        if (activePlayers.length === 1 && !this.winner) {
            this.winner = activePlayers[0];
            this.log(`${this.winner.name} has achieved galactic supremacy!`);
        }
        return this.winner;
    }

    findPlanetAt(x, y, padding = 5) {
        return this.planets.find(p => Math.hypot(p.x - x, p.y - y) < p.radius + padding) || null;
    }

    findFleetAt(x, y, clickRadius = 12) {
        let closestFleet = null;
        let minDist = Infinity;
        for (const player of this.players) {
            for (const fleet of player.fleets) {
                const dist = Math.hypot(fleet.x - x, fleet.y - y);
                if (dist < clickRadius && dist < minDist) {
                    minDist = dist;
                    closestFleet = fleet;
                }
            }
        }
        return closestFleet;
    }

    log(message) {
        const entry = `[T${this.turn}] ${message}`;
        this.logs.push(entry);
        if (this.logs.length > 200) {
            this.logs.splice(0, 50);
        }
        return entry;
    }
}
