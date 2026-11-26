import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Trebuchet/index.html', async ({ cdp }) => {
    const predDist = await cdp.eval(`parseFloat(document.getElementById('pred-dist').textContent)`);
    assert.ok(predDist > 10, `Expected positive live prediction distance, got ${predDist}`);

    // Save a design to localStorage and verify dropdown populates
    await cdp.eval(`(() => {
        localStorage.clear();
        document.getElementById('saveName').value = 'Smoke Test Rig';
        document.getElementById('btnSave').click();
    })()`);
    const optionCount = await cdp.eval(`document.getElementById('loadSelect').options.length`);
    assert.equal(optionCount, 2, 'Saved design should appear in dropdown');

    // Click Auto-Scale and FIRE
    await cdp.eval(`document.getElementById('btnAutoScale').click()`);
    await cdp.eval(`document.getElementById('btnFire').click()`);
    await new Promise(r => setTimeout(r, 300));
    const simVisible = await cdp.eval(`!document.getElementById('simMetrics').classList.contains('hidden')`);
    assert.equal(simVisible, true, 'Sim metrics HUD should be visible after firing');

    // Reset cleanly
    await cdp.eval(`document.getElementById('btnReset').click()`);
    console.log('PASS: Trebuchet simulator smoke test passed with 0 errors.');
});

await runBrowserSmoke('/Trebuchet/blueprint.html', async ({ cdp }) => {
    const title = await cdp.eval(`document.querySelector('h1').textContent.trim()`);
    assert.ok(title.includes('Throwing Arm Drill Map'), `Unexpected blueprint heading: ${title}`);
    const svgPresent = await cdp.eval(`!!document.querySelector('svg')`);
    assert.equal(svgPresent, true, 'Blueprint SVG should render');
    console.log('PASS: Trebuchet blueprint smoke test passed with 0 errors.');
});
