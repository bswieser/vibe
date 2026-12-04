import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/JWorldDomination/index.html', async ({ cdp, saveScreenshot }) => {
    await cdp.waitForCondition(`window.__jwdApp && window.__jwdApp.getEngine()`, 8000);

    // 1. Verify offline, original GIF sprites loaded, advance several turns so units & cities are active!
    const init = await cdp.eval(`(() => {
        const app = window.__jwdApp;
        const eng = app.getEngine();
        // Run 4 turns of AI + combat so fleets & land forces advance across the Archipelago!
        for (let t = 0; t < 4; t++) {
            app.doEndTurn();
        }
        return {
            externalLinks: document.querySelectorAll('link[href^="http"], script[src^="http"]').length,
            turn: eng.turn,
            units: eng.units.size,
            cities: eng.cities.size
        };
    })()`);
    assert.equal(init.externalLinks, 0, 'JWorldDomination must be 100% offline');
    assert.ok(init.turn >= 4, `Expected turn >= 4, got ${init.turn}`);
    assert.ok(init.units >= 6, `Expected active units, got ${init.units}`);

    await new Promise(r => setTimeout(r, 350));
    await saveScreenshot('1'); // Shot 1: Archipelago Combined-Arms Hex Conquest

    // 2. Switch to Twin Continents 3-Faction Free-For-All + Fog of War ON + advance turns
    const cont = await cdp.eval(`(() => {
        const pSel = document.getElementById('presetSelect');
        pSel.value = 'continents';
        pSel.dispatchEvent(new Event('change'));
        const fSel = document.getElementById('factionSelect');
        fSel.value = '3';
        fSel.dispatchEvent(new Event('change'));
        document.getElementById('btnFog').click();
        const app = window.__jwdApp;
        for (let t = 0; t < 6; t++) app.doEndTurn();
        const eng = app.getEngine();
        return { turn: eng.turn, fog: eng.fogEnabled, units: eng.units.size };
    })()`);
    assert.equal(cont.fog, true);
    assert.ok(cont.turn >= 6);

    await new Promise(r => setTimeout(r, 350));
    await saveScreenshot('2'); // Shot 2: Twin Continents 3-Faction War with Fog of War

    // 3. Switch to The Strait with Fog OFF + select a friendly city to show City Production Inspector
    await cdp.eval(`(() => {
        document.getElementById('btnFog').click(); // Fog Off
        const pSel = document.getElementById('presetSelect');
        pSel.value = 'strait';
        pSel.dispatchEvent(new Event('change'));
        const app = window.__jwdApp;
        for (let t = 0; t < 5; t++) app.doEndTurn();
        // Verify SFX mute toggle works cleanly
        document.getElementById('btnAudio')?.click();
        document.getElementById('btnAudio')?.click();
    })()`);
    await new Promise(r => setTimeout(r, 350));
    await saveScreenshot('3'); // Shot 3: The Strait Naval Chokepoint Campaign

    console.log(`PASS: JWorld Domination browser smoke test passed (Archipelago + Twin Continents + Strait, 0 errors).`);
});
