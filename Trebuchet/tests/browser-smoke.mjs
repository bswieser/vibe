import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Trebuchet/index.html', async ({ cdp }) => {
    // Verify offline readiness (no external CDN scripts/links)
    const externalRefs = await cdp.eval(`
        Array.from(document.querySelectorAll('script[src], link[href]'))
            .map(el => el.src || el.href)
            .filter(u => /^https?:\\/\\//i.test(u) && !u.includes('127.0.0.1'))
    `);
    assert.equal(externalRefs.length, 0, `Unexpected external CDN dependencies: ${externalRefs.join(', ')}`);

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

    // Click Auto-Scale and verify Drill Map link syncs query params
    await cdp.eval(`document.getElementById('btnAutoScale').click()`);
    const drillHref = await cdp.eval(`document.getElementById('linkDrillMap').getAttribute('href')`);
    assert.ok(drillHref.includes('blueprint.html?'), `Expected drill map link with query params, got ${drillHref}`);

    // Toggle mute button cleanly
    await cdp.eval(`document.getElementById('btnMute').click()`);
    const muted = await cdp.eval(`document.getElementById('btnMute').getAttribute('aria-pressed')`);
    assert.equal(muted, 'true', 'Mute button should toggle aria-pressed');

    // Click FIRE and verify simMetrics HUD
    await cdp.eval(`document.getElementById('btnFire').click()`);
    await new Promise(r => setTimeout(r, 300));
    const simVisible = await cdp.eval(`!document.getElementById('simMetrics').classList.contains('hidden')`);
    assert.equal(simVisible, true, 'Sim metrics HUD should be visible after firing');

    // Reset cleanly
    await cdp.eval(`document.getElementById('btnReset').click()`);
    console.log('PASS: Trebuchet simulator smoke test passed with 0 errors.');
});

await runBrowserSmoke('/Trebuchet/blueprint.html?m1=200&m2=1.5&L1=1.5&L2=5.5&L3=5.0&h=7.5&pinAngle=40', async ({ cdp }) => {
    const externalRefs = await cdp.eval(`
        Array.from(document.querySelectorAll('script[src], link[href]'))
            .map(el => el.src || el.href)
            .filter(u => /^https?:\\/\\//i.test(u) && !u.includes('127.0.0.1'))
    `);
    assert.equal(externalRefs.length, 0, `Unexpected external CDN dependencies on blueprint: ${externalRefs.join(', ')}`);

    const title = await cdp.eval(`document.querySelector('h1').textContent.trim()`);
    assert.ok(title.includes('Throwing Arm Drill Map'), `Unexpected blueprint heading: ${title}`);
    const subtitle = await cdp.eval(`document.getElementById('bpSubtitle').textContent`);
    assert.ok(subtitle.includes('84.0-inch'), `Expected dynamic 84.0-inch arm length from query params, got: ${subtitle}`);
    assert.ok(subtitle.includes('2x6'), `Expected heavy-duty 2x6 lumber spec, got: ${subtitle}`);
    const svgPresent = await cdp.eval(`document.querySelectorAll('#blueprintSvg line, #blueprintSvg rect').length > 10`);
    assert.equal(svgPresent, true, 'Dynamic blueprint SVG elements should render');
    console.log('PASS: Trebuchet blueprint smoke test passed with 0 errors.');
});
