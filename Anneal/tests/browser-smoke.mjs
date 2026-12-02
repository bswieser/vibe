import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Anneal/index.html', async ({ cdp, saveScreenshot }) => {
    // 1. Verify 100% offline readiness (zero external CDN scripts/links/stylesheets)
    const externalRefs = await cdp.eval(`
        (() => {
            const tags = Array.from(document.querySelectorAll('script[src], link[href]'))
                .map(el => el.src || el.href)
                .filter(u => /^https?:\\/\\//i.test(u) && !u.includes('127.0.0.1'));
            const styleImports = Array.from(document.querySelectorAll('style'))
                .map(el => el.textContent || '')
                .filter(css => /https?:\\/\\//i.test(css));
            return { tags, styleImports };
        })()
    `);
    assert.equal(externalRefs.tags.length, 0, `Unexpected external refs: ${externalRefs.tags.join(', ')}`);
    assert.equal(externalRefs.styleImports.length, 0, 'Unexpected external URL in <style> block');

    // 2. Verify app boots and main canvas renders cleanly
    await cdp.waitForCondition(`Boolean(window.__annealApp && window.__annealApp.cities.length >= 8)`);
    const initCheck = await cdp.eval(`
        (() => {
            const c = document.getElementById('mainCanvas');
            const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            let brightPixels = 0;
            for (let i = 0; i < data.length; i += 4) {
                if (data[i] > 28 || data[i + 1] > 45 || data[i + 2] > 70) brightPixels++;
            }
            return {
                width: c.width,
                height: c.height,
                brightPixels,
                state: window.__annealApp.getState()
            };
        })()
    `);
    assert.ok(initCheck.width > 200 && initCheck.height > 200, 'Main canvas should have valid dimensions');
    assert.ok(initCheck.brightPixels > 1000, `Expected glowing tour/nodes on main canvas, got ${initCheck.brightPixels}`);
    assert.equal(initCheck.state.mode, 'sa');

    // 3. Run Simulated Annealing and confirm significant convergence
    await cdp.eval(`
        document.getElementById('speedSlider').value = '50';
        document.getElementById('speedSlider').dispatchEvent(new Event('input'));
        document.getElementById('startPauseBtn').click();
    `);
    await cdp.waitForCondition(`window.__annealApp.sa.iteration >= 800`, 8000);
    await cdp.eval(`document.getElementById('startPauseBtn').click()`); // Pause

    const saAfter = await cdp.eval(`window.__annealApp.getState().sa`);
    assert.ok(
        saAfter.bestDistance < saAfter.initialDistance * 0.72,
        `Expected SA to significantly reduce tour distance (init=${saAfter.initialDistance.toFixed(1)}, best=${saAfter.bestDistance.toFixed(1)})`
    );

    // 4. Test click-to-add city live on mainCanvas
    const addCityCheck = await cdp.eval(`
        (() => {
            const before = window.__annealApp.cities.length;
            const c = document.getElementById('mainCanvas');
            const rect = c.getBoundingClientRect();
            // Pick a corner point unlikely to collide with an existing city
            c.dispatchEvent(new PointerEvent('pointerdown', {
                bubbles: true,
                clientX: rect.left + 26,
                clientY: rect.top + 26,
                pointerId: 1
            }));
            c.dispatchEvent(new PointerEvent('pointerup', {
                bubbles: true,
                clientX: rect.left + 26,
                clientY: rect.top + 26,
                pointerId: 1
            }));
            return {
                before,
                after: window.__annealApp.cities.length,
                saTourLen: window.__annealApp.sa.bestTour.length,
                raceSaTourLen: window.__annealApp.raceSa.bestTour.length,
                raceGaTourLen: window.__annealApp.raceGa.bestTour.length
            };
        })()
    `);
    assert.equal(addCityCheck.after, addCityCheck.before + 1, 'Clicking empty canvas should add a city live');
    assert.equal(addCityCheck.saTourLen, addCityCheck.after, 'SA tour length must match new city count');
    assert.equal(addCityCheck.raceSaTourLen, addCityCheck.after, 'Race SA tour length must match new city count');
    assert.equal(addCityCheck.raceGaTourLen, addCityCheck.after, 'Race GA tour length must match new city count');

    // 5. Switch to SA vs GA Race mode, click Start, and let both solvers converge
    await cdp.eval(`document.getElementById('tab-race').click()`);
    await cdp.waitForCondition(`window.__annealApp.mode === 'race'`);
    await cdp.eval(`
        document.getElementById('speedSlider').value = '48';
        document.getElementById('speedSlider').dispatchEvent(new Event('input'));
        document.getElementById('startPauseBtn').click();
    `);

    await cdp.waitForCondition(
        `window.__annealApp.raceSa.iteration >= 1000 && window.__annealApp.raceGa.generation >= 40`,
        10000
    );

    const raceCheck = await cdp.eval(`
        (() => {
            const countBright = (id) => {
                const c = document.getElementById(id);
                const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                let n = 0;
                for (let i = 0; i < data.length; i += 4) {
                    if (data[i] > 30 || data[i + 1] > 45 || data[i + 2] > 65) n++;
                }
                return { width: c.width, height: c.height, bright: n };
            };
            return {
                state: window.__annealApp.getState().race,
                historyLen: window.__annealApp.raceHistory.length,
                leaderText: document.getElementById('raceLeaderBadge').textContent.trim(),
                saCanvas: countBright('raceSaCanvas'),
                gaCanvas: countBright('raceGaCanvas'),
                chartCanvas: countBright('chartCanvas')
            };
        })()
    `);

    assert.ok(
        raceCheck.state.saBest < raceCheck.state.saInit * 0.75,
        `Race SA should converge (init=${raceCheck.state.saInit.toFixed(1)}, best=${raceCheck.state.saBest.toFixed(1)})`
    );
    assert.ok(
        raceCheck.state.gaBest < raceCheck.state.gaInit * 0.85,
        `Race GA should converge (init=${raceCheck.state.gaInit.toFixed(1)}, best=${raceCheck.state.gaBest.toFixed(1)})`
    );
    assert.ok(raceCheck.historyLen > 10, `Expected convergence history samples, got ${raceCheck.historyLen}`);
    assert.ok(raceCheck.saCanvas.bright > 800, `Expected rendered SA race canvas, got ${raceCheck.saCanvas.bright}`);
    assert.ok(raceCheck.gaCanvas.bright > 800, `Expected rendered GA race canvas, got ${raceCheck.gaCanvas.bright}`);
    assert.ok(raceCheck.chartCanvas.bright > 300, `Expected rendered convergence chart, got ${raceCheck.chartCanvas.bright}`);
    assert.ok(raceCheck.leaderText.length > 0, 'Race leader badge should display live status');

    await saveScreenshot('race');
    await cdp.eval(`document.getElementById('startPauseBtn').click()`); // Pause cleanly
    console.log(
        `PASS: Anneal browser smoke test passed (SA=${raceCheck.state.saBest.toFixed(1)}, GA=${raceCheck.state.gaBest.toFixed(1)}, leader="${raceCheck.leaderText}").`
    );
});
