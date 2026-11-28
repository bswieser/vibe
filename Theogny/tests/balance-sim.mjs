import { TheognyGame, FACTION_PRESETS } from '../theogny-engine.js';

function runSuite(label, makeOpts, count = 24) {
    const wins = {};
    const avgLands = {};
    const avgRegions = {};
    const victoryTypes = {};
    let totalWrath = 0;

    for (let i = 0; i < count; i++) {
        const g = new TheognyGame(makeOpts(100 + i * 37));
        let guard = 0;
        while (!g.gameOver && guard++ < 450) {
            g.runAITurn(g.getCurrentFaction().id, { autoEndTurn: true });
        }
        totalWrath += g.wrathTriggers || 0;
        const winner = g.getFaction(g.winnerId)?.name || 'NONE';
        wins[winner] = (wins[winner] || 0) + 1;
        victoryTypes[g.victoryType || 'NONE'] = (victoryTypes[g.victoryType || 'NONE'] || 0) + 1;
        for (const f of g.factions) {
            avgLands[f.name] = (avgLands[f.name] || 0) + g.getConnectedTerritory(f.id).connected.size;
            avgRegions[f.name] = (avgRegions[f.name] || 0) + g.getControlledRegions(f.id).length;
        }
    }

    for (const k of Object.keys(avgLands)) {
        avgLands[k] = Number((avgLands[k] / count).toFixed(1));
        avgRegions[k] = Number((avgRegions[k] / count).toFixed(2));
    }

    console.log(`\n=== ${label} (${count} seeds) ===`);
    console.log('  Wins:', wins);
    console.log('  Victory Types:', victoryTypes, `| Avg Wrath Triggers: ${(totalWrath / count).toFixed(2)}`);
    console.log('  Avg Final Connected Lands:', avgLands);
    console.log('  Avg Final Controlled Regions:', avgRegions);
}

runSuite('1. Classic 4P (Historical, No Wrath)', seed => ({
    seed, playerCount: 4, allAI: true, balancedMode: false, openingDraft: false, wrathOfGods: false, maxTurns: 40
}));

runSuite('2. Classic 4P (Balanced + Draft + WRATH OF THE GODS)', seed => ({
    seed, playerCount: 4, allAI: true, balancedMode: true, openingDraft: true, wrathOfGods: true, maxTurns: 40
}));

runSuite('3. Spread 4P Athens/Sparta/Delphi/Olympia (Balanced + Draft + WRATH OF THE GODS)', seed => ({
    seed,
    factions: ['ATHENS', 'SPARTA', 'DELPHI', 'OLYMPIA'].map((c, i) => ({
        ...FACTION_PRESETS[i], capital: c, name: c[0] + c.slice(1).toLowerCase(), isAI: true
    })),
    balancedMode: true,
    openingDraft: true,
    wrathOfGods: true,
    maxTurns: 40
}));
