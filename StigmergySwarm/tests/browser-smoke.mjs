import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/StigmergySwarm/index.html', async ({ cdp }) => {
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

    // 2. Verify simulation runs and canvas renders non-black pixels
    await cdp.waitForCondition(`Boolean(window.__swarmApp && window.__swarmApp.sim.frameCount > 5)`);
    const renderCheck = await cdp.eval(`
        (() => {
            const c = document.getElementById('simCanvas');
            const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            let litPixels = 0;
            for (let i = 0; i < data.length; i += 4) {
                if (data[i] > 15 || data[i + 1] > 15 || data[i + 2] > 15) litPixels++;
            }
            return { width: c.width, height: c.height, litPixels };
        })()
    `);
    assert.equal(renderCheck.width, 800);
    assert.equal(renderCheck.height, 600);
    assert.ok(renderCheck.litPixels > 5000, `Expected rendered swarm canvas pixels, got ${renderCheck.litPixels}`);

    // 3. Click canvas to drop a new food source
    const dropCheck = await cdp.eval(`
        (() => {
            const c = document.getElementById('simCanvas');
            const rect = c.getBoundingClientRect();
            const before = window.__swarmApp.sim.foodSources.length;
            c.dispatchEvent(new MouseEvent('click', {
                bubbles: true,
                clientX: rect.left + rect.width * 0.35,
                clientY: rect.top + rect.height * 0.65
            }));
            return {
                before,
                after: window.__swarmApp.sim.foodSources.length
            };
        })()
    `);
    assert.equal(dropCheck.after, dropCheck.before + 1, 'Clicking canvas should drop a new food source');

    // 4. Test Speed 1x/2x toggle and Pause/Resume
    await cdp.eval(`document.getElementById('speedBtn').click()`);
    const speedState = await cdp.eval(`({
        speed: window.__swarmApp.speed,
        label: document.getElementById('speedBtn').textContent.trim()
    })`);
    assert.deepEqual(speedState, { speed: 2, label: 'Speed: 2x' });

    await cdp.eval(`document.getElementById('pauseBtn').click()`);
    const f1 = await cdp.eval(`window.__swarmApp.sim.frameCount`);
    await new Promise(r => setTimeout(r, 150));
    const f2 = await cdp.eval(`window.__swarmApp.sim.frameCount`);
    assert.equal(f2, f1, 'Frame count should freeze while paused');

    await cdp.eval(`document.getElementById('pauseBtn').click()`);
    await new Promise(r => setTimeout(r, 150));
    const f3 = await cdp.eval(`window.__swarmApp.sim.frameCount`);
    assert.ok(f3 > f2, 'Frame count should resume after unpausing');

    // 5. Test Restart Swarm button
    await cdp.eval(`document.getElementById('resetBtn').click()`);
    const resetCheck = await cdp.eval(`({
        foodSources: window.__swarmApp.sim.foodSources.length,
        foodCollected: window.__swarmApp.sim.foodCollected,
        statFood: document.getElementById('stat-food').textContent.trim()
    })`);
    assert.equal(resetCheck.foodSources, 2, 'Restart should restore the 2 default food sources');
    assert.equal(resetCheck.foodCollected, 0, 'Restart should zero foodCollected');
    assert.equal(resetCheck.statFood, '0', 'Restart should reset HUD food counter');

    // Let swarm run briefly at 2x so the post-test screenshot shows active trails
    await new Promise(r => setTimeout(r, 400));
    console.log('PASS: StigmergySwarm browser smoke test passed with 0 errors.');
});
