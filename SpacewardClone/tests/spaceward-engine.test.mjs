import test from 'node:test';
import assert from 'node:assert/strict';
import {
    SpacewardGame,
    Player,
    Planet,
    Fleet,
    SHIP_SPECS,
    createSeededRng
} from '../spaceward-engine.js';

test('setup creates 2 players, 28 planets with homeworlds colonized, and non-overlapping extra worlds', () => {
    const game = new SpacewardGame({ rng: createSeededRng(42) }).setup();
    assert.equal(game.players.length, 2);
    assert.equal(game.planets.length, 28);

    const human = game.getCurrentHumanPlayer();
    const ai = game.players.find(p => p.isAI);
    assert.equal(human.name, 'Player 1');
    assert.equal(human.planets.length, 1);
    assert.equal(human.planets[0].name, 'Earth');
    assert.equal(human.planets[0].population, 100);

    assert.equal(ai.name, 'Klingon Empire');
    assert.equal(ai.planets.length, 1);
    assert.equal(ai.planets[0].name, "Qo'noS");
    assert.equal(ai.planets[0].population, 80);
});

test('research budget normalization caps total spending at maxBudget and levels up tech', () => {
    const p = new Player(1, 'Tester', 'blue');
    p.money = 1000; // maxBudget = 200
    assert.equal(p.getMaxResearchBudget(), 200);

    const alloc = p.allocateResearch({ range: 100, speed: 100, weapons: 100, shields: 100 });
    const total = alloc.spending.range + alloc.spending.speed + alloc.spending.weapons + alloc.spending.shields;
    assert.ok(total <= 200, `Total spending ${total} must not exceed maxBudget 200`);
    assert.equal(alloc.spending.range, 50);

    // Advance range tech all the way to level 2 (base cost = 500)
    p.money = 2000;
    p.techSpending = { range: 500, speed: 0, weapons: 0, shields: 0 };
    const logs = [];
    p.researchTurn(msg => logs.push(msg), true);
    assert.equal(p.technologies.range, 2);
    assert.equal(p.techProgress.range, 0);
    assert.equal(p.money, 1500);
    assert.ok(logs.some(l => l.includes('Range Tech advanced to Level 2')));
});

test('building ships deducts resources, stations fleets, and rejects insufficient funds', () => {
    const game = new SpacewardGame({ rng: createSeededRng(7) }).setup();
    const human = game.getCurrentHumanPlayer();
    const earth = human.planets[0];

    const scout = game.buildShip(human, earth, 'Scout');
    assert.ok(scout);
    assert.equal(human.money, 1000 - SHIP_SPECS.Scout.costMoney);
    assert.equal(human.metal, 500 - SHIP_SPECS.Scout.costMetal);
    assert.ok(earth.fleetsStationed.includes(scout));

    const fighter = game.buildShip(human, earth, 'Fighter');
    assert.ok(fighter);
    assert.equal(fighter.weaponPower, 10);
    assert.equal(fighter.shieldPower, 8);

    // Drain funds and ensure ColonyShip fails cleanly
    human.money = 50;
    const failed = game.buildShip(human, earth, 'ColonyShip');
    assert.equal(failed, null);
});

test('fleet movement, range validation, and ColonyShip colonization work across turns', () => {
    const game = new SpacewardGame({ extraPlanetCount: 0, rng: createSeededRng(99) }).setup();
    const human = game.getCurrentHumanPlayer();
    const earth = game.planets[0]; // (150, 200)
    const vulcan = game.planets[1]; // (400, 150) dist ~255
    const qonos = game.planets[3];  // far away

    // Build scout (range 300) and verify far target rejected, Vulcan accepted
    const scout = game.buildShip(human, earth, 'Scout');
    assert.equal(game.isValidFleetTarget(scout, qonos), false);
    assert.equal(game.orderFleetMove(scout, qonos), false);
    assert.equal(game.isValidFleetTarget(scout, vulcan), true);
    assert.equal(game.orderFleetMove(scout, vulcan), true);
    assert.equal(scout.planetLocation, null);
    assert.equal(scout.destinationPlanet, vulcan);

    // Build ColonyShip and increase range tech so it can reach Vulcan (200 * 1.5 = 300)
    human.technologies.range = 3;
    const colony = game.buildShip(human, earth, 'ColonyShip');
    assert.ok(colony);
    assert.equal(game.orderFleetMove(colony, vulcan), true);

    for (let i = 0; i < 10; i++) {
        game.nextTurn();
    }

    assert.equal(vulcan.owner, human);
    assert.ok(human.planets.includes(vulcan));
    assert.ok(vulcan.population >= 10);
    assert.equal(human.fleets.includes(colony), false, 'ColonyShip should be consumed upon colonization');
    assert.equal(vulcan.fleetsStationed.includes(colony), false, 'Consumed ColonyShip should not remain stationed');
    assert.equal(scout.planetLocation, vulcan);
});

test('combat removes defeated fleet from both owner.fleets and planet.fleetsStationed (including stalemate)', () => {
    const game = new SpacewardGame({ extraPlanetCount: 0, rng: createSeededRng(123) }).setup();
    const human = game.getCurrentHumanPlayer();
    const ai = game.players.find(p => p.isAI);
    const bajor = game.planets[5];

    // Fighter (W:10, S:8) vs Scout (W:5, S:4) -> Fighter wins decisively
    const aiScout = new Fleet('AI-1', ai, 'Scout', 1, bajor, game.rng);
    ai.fleets.push(aiScout);
    const humanFighter = new Fleet('H-1', human, 'Fighter', 1, game.planets[0], game.rng);
    human.fleets.push(humanFighter);

    humanFighter.destinationPlanet = bajor;
    humanFighter.arrive(game);

    assert.equal(ai.fleets.includes(aiScout), false);
    assert.equal(bajor.fleetsStationed.includes(aiScout), false);
    assert.equal(human.fleets.includes(humanFighter), true);
    assert.equal(bajor.fleetsStationed.includes(humanFighter), true);

    // Equal strength stalemate (Scout vs Scout) -> loser MUST be removed from BOTH lists
    const aiScout2 = new Fleet('AI-2', ai, 'Scout', 1, bajor, game.rng);
    ai.fleets.push(aiScout2);
    // Clear fighter first so it's pure Scout vs Scout
    game.removeFleet(humanFighter);
    const humanScout = new Fleet('H-2', human, 'Scout', 1, game.planets[0], game.rng);
    human.fleets.push(humanScout);
    humanScout.destinationPlanet = bajor;
    humanScout.arrive(game);

    const aliveCount = (ai.fleets.includes(aiScout2) ? 1 : 0) + (human.fleets.includes(humanScout) ? 1 : 0);
    assert.equal(aliveCount, 1, 'Exactly one fleet should survive a stalemate');
    assert.equal(bajor.fleetsStationed.length, 1, 'Planet stationed list must not retain ghost fleet');
});

test('mining toggle pauses and resumes metal extraction', () => {
    const game = new SpacewardGame({ extraPlanetCount: 0, rng: createSeededRng(5) }).setup();
    const human = game.getCurrentHumanPlayer();
    const earth = human.planets[0];
    const startMetal = earth.metalRemaining;

    assert.equal(earth.isMiningActive, true);
    assert.ok(earth.miningRatePerTurn > 0);
    earth.toggleMining(human, msg => game.log(msg));
    assert.equal(earth.isMiningActive, false);
    assert.equal(earth.miningRatePerTurn, 0);

    const minedWhileOff = earth.mineMetal();
    assert.equal(minedWhileOff, 0);
    assert.equal(earth.metalRemaining, startMetal);

    earth.toggleMining(human, msg => game.log(msg));
    const minedWhileOn = earth.mineMetal();
    assert.ok(minedWhileOn > 0);
    assert.equal(earth.metalRemaining, startMetal - minedWhileOn);
});
