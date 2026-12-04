import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/JSnakes/index.html', async ({ cdp, saveScreenshot }) => {
    await cdp.waitForCondition(`window.__jsnakesApp && window.__jsnakesApp.getMaps().length === 11`, 8000);

    // 1. Verify offline, all 11 legacy maps loaded, and active game running in Classic theme
    const init = await cdp.eval(`(() => {
        const app = window.__jsnakesApp;
        const eng = app.getEngine();
        return {
            externalLinks: document.querySelectorAll('link[href^="http"], script[src^="http"]').length,
            mapsCount: app.getMaps().length,
            snakesCount: eng.activeIds.length,
            theme: document.documentElement.dataset.theme
        };
    })()`);
    assert.equal(init.externalLinks, 0, 'JSnakes must be 100% offline');
    assert.equal(init.mapsCount, 11, 'Expected all 11 legacy 1998 maps');
    assert.ok(init.snakesCount >= 2, 'Expected active snakes in arena');
    assert.equal(init.theme, 'classic');

    // Step several ticks in Classic Garden mode so snakes & Evil Happies are visibly in motion
    await cdp.eval(`(() => {
        const eng = window.__jsnakesApp.getEngine();
        for (let i = 0; i < 8; i++) eng.step();
        window.__jsnakesApp.render();
    })()`);
    await new Promise(r => setTimeout(r, 250));
    await saveScreenshot('1');

    // 2. Switch to Tron Cycles theme & Box Cross / The X map + AI Spectator Demo mode
    const cycles = await cdp.eval(`(() => {
        document.getElementById('btnThemeCycles').click();
        const mapSel = document.getElementById('mapSelect');
        mapSel.value = '5'; // The X
        mapSel.dispatchEvent(new Event('change'));
        const modeSel = document.getElementById('modeSelect');
        modeSel.value = 'demo';
        modeSel.dispatchEvent(new Event('change'));
        const eng = window.__jsnakesApp.getEngine();
        for (let i = 0; i < 12; i++) eng.step();
        window.__jsnakesApp.render();
        return {
            theme: document.documentElement.dataset.theme,
            tick: eng.tickCount,
            mapName: document.getElementById('hudMapName').textContent
        };
    })()`);
    assert.equal(cycles.theme, 'cycles');
    assert.ok(cycles.tick >= 12);

    await new Promise(r => setTimeout(r, 250));
    await saveScreenshot('2');

    console.log(`PASS: JSnakes v5.0 (1998 Edition) smoke test passed (11 maps, Classic + Tron Cycles on "${cycles.mapName}", 0 errors).`);
});
