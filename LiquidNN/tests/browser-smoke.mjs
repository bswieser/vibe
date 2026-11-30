import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/LiquidNN/index.html', async ({ cdp }) => {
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

    // 2. Verify app hook and both canvases have valid dimensions and rendered content
    await cdp.waitForCondition(`Boolean(window.__lnnApp && window.__lnnApp.sim.time > 0)`);
    const canvasInfo = await cdp.eval(`
        (() => {
            const env = document.getElementById('envCanvas');
            const nn = document.getElementById('nnCanvas');
            const envData = env.getContext('2d').getImageData(0, 0, env.width, env.height).data;
            const nnData = nn.getContext('2d').getImageData(0, 0, nn.width, nn.height).data;
            let nnNonEmpty = 0;
            for (let i = 3; i < nnData.length; i += 4) {
                if (nnData[i] > 0) nnNonEmpty++;
            }
            return {
                envW: env.width,
                envH: env.height,
                nnW: nn.width,
                nnH: nn.height,
                envHasPixels: envData.length > 0,
                nnNonEmpty
            };
        })()
    `);
    assert.ok(canvasInfo.envW > 200 && canvasInfo.envH > 200, `Unexpected envCanvas size: ${JSON.stringify(canvasInfo)}`);
    assert.ok(canvasInfo.nnW > 200 && canvasInfo.nnH > 200, `Unexpected nnCanvas size: ${JSON.stringify(canvasInfo)}`);
    assert.ok(canvasInfo.nnNonEmpty > 500, `Expected drawn pixels on nnCanvas, got ${canvasInfo.nnNonEmpty}`);

    // 3. Test Environmental Currents & Show Vector Field toggles
    await cdp.eval(`document.getElementById('btnWind').click()`);
    await cdp.eval(`document.getElementById('btnVectors').click()`);
    const toggleState = await cdp.eval(`({
        wind: window.__lnnApp.sim.windEnabled,
        vectors: window.__lnnApp.sim.vectorsEnabled,
        windBtnActive: document.getElementById('btnWind').classList.contains('active'),
        vecBtnActive: document.getElementById('btnVectors').classList.contains('active')
    })`);
    assert.deepEqual(toggleState, {
        wind: true,
        vectors: true,
        windBtnActive: true,
        vecBtnActive: true
    });

    // 4. Test click-to-push on envCanvas
    const pushCheck = await cdp.eval(`
        (() => {
            const env = document.getElementById('envCanvas');
            const rect = env.getBoundingClientRect();
            const beforeBursts = window.__lnnApp.sim.bursts.length;
            env.dispatchEvent(new MouseEvent('mousedown', {
                bubbles: true,
                clientX: rect.left + 80,
                clientY: rect.top + 80
            }));
            return {
                beforeBursts,
                afterBursts: window.__lnnApp.sim.bursts.length
            };
        })()
    `);
    assert.equal(pushCheck.afterBursts, pushCheck.beforeBursts + 1, 'Clicking arena should spawn a push burst');

    // 5. Test Pause / Resume and Reset Network buttons
    await cdp.eval(`document.getElementById('btnPause').click()`);
    const tPaused1 = await cdp.eval(`window.__lnnApp.sim.time`);
    await new Promise(r => setTimeout(r, 150));
    const tPaused2 = await cdp.eval(`window.__lnnApp.sim.time`);
    assert.equal(tPaused2, tPaused1, 'Simulation time should freeze while paused');

    await cdp.eval(`document.getElementById('btnPause').click()`);
    await new Promise(r => setTimeout(r, 150));
    const tResumed = await cdp.eval(`window.__lnnApp.sim.time`);
    assert.ok(tResumed > tPaused2, 'Simulation time should advance after resuming');

    await cdp.eval(`document.getElementById('btnReset').click()`);
    const afterReset = await cdp.eval(`({
        historyLen: window.__lnnApp.sim.agent.history.length,
        bursts: window.__lnnApp.sim.bursts.length
    })`);
    assert.ok(afterReset.historyLen <= 5, 'Reset should clear trail history');
    assert.equal(afterReset.bursts, 0, 'Reset should clear burst ripples');

    // Let simulation run briefly for active post-test screenshot
    await new Promise(r => setTimeout(r, 250));
    console.log('PASS: LiquidNN browser smoke test passed with 0 errors.');
});
