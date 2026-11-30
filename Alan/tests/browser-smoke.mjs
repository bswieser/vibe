import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Alan/index.html', async ({ cdp }) => {
    // 1. Verify 0 external CDN script/link tags and core DOM mounts cleanly
    const initial = await cdp.eval(`(() => {
        const extScripts = Array.from(document.querySelectorAll('script[src]'))
            .map(s => s.getAttribute('src'))
            .filter(src => /^https?:\\/\\//i.test(src));
        const extLinks = Array.from(document.querySelectorAll('link[href]'))
            .map(l => l.getAttribute('href'))
            .filter(href => /^https?:\\/\\//i.test(href));
        return {
            extScripts,
            extLinks,
            hasHook: Boolean(window.__alanApp),
            vizTabs: document.querySelectorAll('.viz-tab').length,
            trackPills: document.querySelectorAll('.track-pill').length,
            hasFaceSvg: Boolean(document.getElementById('face-svg')),
            mode: window.__alanApp.getState().mode
        };
    })()`);

    assert.equal(initial.extScripts.length, 0, `Expected 0 external scripts, found: ${initial.extScripts}`);
    assert.equal(initial.extLinks.length, 0, `Expected 0 external stylesheet links, found: ${initial.extLinks}`);
    assert.equal(initial.hasHook, true, 'Expected window.__alanApp to be exposed');
    assert.equal(initial.vizTabs, 5, 'Expected all 5 visualizer tabs');
    assert.equal(initial.trackPills, 4, 'Expected 4 demo track buttons');
    assert.equal(initial.hasFaceSvg, true, 'Expected ALAN Face SVG');
    assert.equal(initial.mode, 'idle');

    // 2. Play first Demo Track & wait for metrics/face/memory to update
    await cdp.eval(`document.getElementById('play-demo-btn').click()`);
    await cdp.waitForCondition(`window.__alanApp.getState().metrics.energy > 5`, 4000);
    await new Promise(r => setTimeout(r, 600));

    const demoState1 = await cdp.eval(`({
        state: window.__alanApp.getState(),
        energyText: document.getElementById('val-energy')?.textContent,
        emotionText: document.getElementById('emotion-label')?.textContent,
        mouthD: document.getElementById('face-mouth')?.getAttribute('d')
    })`);
    assert.equal(demoState1.state.mode, 'demo');
    assert.ok(demoState1.state.metrics.energy > 5, 'Demo track should produce live energy > 5');
    assert.ok(demoState1.state.memory.instruments.length > 0, 'Listening should populate instrument memory');
    assert.ok(demoState1.mouthD && demoState1.mouthD.startsWith('M '), 'Face mouth path should be valid SVG');

    // 3. Switch across demo tracks
    for (const trackId of ['ambient-dream', 'jazz-rhodes', 'chaotic-glitch']) {
        await cdp.eval(`document.querySelector('.track-pill[data-track="${trackId}"]').click()`);
        await new Promise(r => setTimeout(r, 250));
        const activeTrack = await cdp.eval(`window.__alanApp.getState().activeTrackId`);
        assert.equal(activeTrack, trackId, `Expected active track to switch to ${trackId}`);
    }

    // 4. Switch across all 5 visualizers + test Component Isolator toggles
    const vizIds = ['spectral', 'isolator', 'wave', 'river', 'score'];
    for (const viz of vizIds) {
        await cdp.eval(`document.querySelector('.viz-tab[data-viz="${viz}"]').click()`);
        await new Promise(r => setTimeout(r, 150));
        const activeViz = await cdp.eval(`window.__alanApp.getState().activeViz`);
        assert.equal(activeViz, viz, `Expected visualizer to switch to ${viz}`);
    }

    // Toggle Rhythm isolation off and back on
    await cdp.eval(`document.querySelector('.viz-tab[data-viz="isolator"]').click()`);
    await cdp.eval(`document.getElementById('iso-rhythm').click()`);
    assert.equal(await cdp.eval(`window.__alanApp.getState().isolation.rhythm`), false);
    await cdp.eval(`document.getElementById('iso-rhythm').click()`);
    assert.equal(await cdp.eval(`window.__alanApp.getState().isolation.rhythm`), true);

    // 5. Switch to Score Visualizer and verify Dream Mode toggle
    await cdp.eval(`document.querySelector('.viz-tab[data-viz="score"]').click()`);
    await cdp.eval(`document.getElementById('dream-btn').click()`);
    await new Promise(r => setTimeout(r, 550));
    const dreamState = await cdp.eval(`window.__alanApp.getState()`);
    assert.equal(dreamState.mode, 'dream', 'Dream Mode button should activate dream state');
    assert.ok(dreamState.metrics.energy > 0, 'Dream Mode should drive live metrics');

    // Switch back to Spectral Decomposer for final screenshot beauty
    await cdp.eval(`document.querySelector('.viz-tab[data-viz="spectral"]').click()`);
    await new Promise(r => setTimeout(r, 250));

    console.log('PASS: ALAN browser smoke test passed with 0 errors.');
});
