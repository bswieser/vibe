import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/MimusLifecycle/index.html', async ({ cdp }) => {
    // 1. Verify 0 external CDN tags, core DOM mount, 4 instrumentation scopes, and window.__mimusApp
    const initial = await cdp.eval(`(() => {
        const extScripts = Array.from(document.querySelectorAll('script[src]'))
            .map(s => s.getAttribute('src'))
            .filter(src => /^https?:\\/\\//i.test(src));
        const extLinks = Array.from(document.querySelectorAll('link[href]'))
            .map(l => l.getAttribute('href'))
            .filter(href => /^https?:\\/\\//i.test(href));
        const canvases = ['brain-canvas', 'scope-canvas', 'spec-canvas', 'river-canvas'].map(id => {
            const el = document.getElementById(id);
            return { id, ok: Boolean(el && el.width > 0 && el.height > 0), w: el?.width, h: el?.height };
        });
        const state = window.__mimusApp?.getState();
        return {
            extScripts,
            extLinks,
            hasHook: Boolean(window.__mimusApp),
            canvases,
            hasRmsBar: Boolean(document.getElementById('rms-bar')),
            hasGateLine: Boolean(document.getElementById('gate-line')),
            stimButtons: document.querySelectorAll('.stim-btn').length,
            neuronCount: state?.neurons?.length,
            scouts: state?.stats?.counts?.SCOUT
        };
    })()`);

    assert.equal(initial.extScripts.length, 0, `Expected 0 external scripts, found: ${initial.extScripts}`);
    assert.equal(initial.extLinks.length, 0, `Expected 0 external links, found: ${initial.extLinks}`);
    assert.equal(initial.hasHook, true, 'Expected window.__mimusApp hook');
    assert.equal(initial.stimButtons, 4, 'Expected 4 built-in stimulus buttons');
    assert.equal(initial.hasRmsBar, true, 'Expected #rms-bar');
    assert.equal(initial.hasGateLine, true, 'Expected #gate-line');
    assert.equal(initial.neuronCount, 16, 'Expected 16 neurons');
    assert.equal(initial.scouts, 16, 'Expected all 16 neurons to start as SCOUT');
    for (const c of initial.canvases) {
        assert.equal(c.ok, true, `Canvas #${c.id} should have non-zero dimensions (got ${c.w}x${c.h})`);
    }

    // 2. Speed up aging slightly so SCOUT -> LEARNING -> ELDER completes swiftly during smoke test
    await cdp.eval(`window.__mimusApp.setConfig({ agingRate: 0.02 })`);

    // 3. Click Built-In Test Stimulus ("Harmonic Chord") and verify Noise Gate opens + Learning/Elder maturation
    await cdp.eval(`document.querySelector('.stim-btn[data-stimulus="harmonic-chord"]').click()`);
    await cdp.waitForCondition(
        `(() => {
            const s = window.__mimusApp.getState();
            return s.active && s.rms > 0.05 && (s.stats.counts.LEARNING + s.stats.counts.ELDER) > 0;
        })()`,
        6000
    );

    // Wait briefly so at least one neuron reaches ELDER
    await cdp.waitForCondition(
        `window.__mimusApp.getState().stats.counts.ELDER > 0`,
        6000
    );

    const learnedState = await cdp.eval(`({
        state: window.__mimusApp.getState(),
        gateText: document.getElementById('gate-indicator')?.textContent
    })`);
    assert.equal(learnedState.state.sourceMode, 'stimulus');
    assert.equal(learnedState.state.activeStimulus, 'harmonic-chord');
    assert.equal(learnedState.gateText, 'OPEN', 'Noise gate badge should display OPEN during stimulus');
    assert.ok(learnedState.state.stats.counts.ELDER >= 1, 'Expected at least 1 ELDER neuron');
    assert.ok(learnedState.state.stats.rmsHistoryLength > 5, 'Expected Amplitude History buffer to populate');

    // 4. Click the learned ELDER neuron directly on #brain-canvas and verify 24-partial additive playback
    const clickResult = await cdp.eval(`(() => {
        const st = window.__mimusApp.getState();
        const elder = st.neurons.find(n => n.state === 'ELDER' || n.state === 'LEARNING');
        const cv = document.getElementById('brain-canvas');
        const rect = cv.getBoundingClientRect();
        const clientX = rect.left + (elder.x / cv.width) * rect.width;
        const clientY = rect.top + (elder.y / cv.height) * rect.height;
        cv.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX, clientY }));
        return {
            clickedId: elder.id,
            after: window.__mimusApp.getState()
        };
    })()`);

    assert.equal(clickResult.after.playbackCount, 1, 'Clicking a matured neuron should trigger playback');
    assert.equal(clickResult.after.lastPlayback.neuronId, clickResult.clickedId);
    assert.ok(clickResult.after.lastPlayback.partialCount > 0, 'Additive playback should extract >0 partials');
    assert.ok(clickResult.after.lastPlayback.partialCount <= 24, 'Additive playback should cap at 24 partials');

    // 5. Switch to Rising Whistle to recruit additional neurons and verify Kill Silence works cleanly
    await cdp.eval(`document.querySelector('.stim-btn[data-stimulus="rising-whistle"]').click()`);
    await new Promise(r => setTimeout(r, 450));
    const whistleState = await cdp.eval(`window.__mimusApp.getState()`);
    assert.equal(whistleState.activeStimulus, 'rising-whistle');
    assert.ok(whistleState.stats.totalLearningSteps > learnedState.state.stats.totalLearningSteps);

    await cdp.eval(`document.getElementById('btn-kill').click()`);
    await new Promise(r => setTimeout(r, 150));

    // Verify all 4 canvases actually have non-black rendered pixels (visual sanity)
    const nonBlank = await cdp.eval(`(() => {
        return ['brain-canvas', 'scope-canvas', 'spec-canvas', 'river-canvas'].map(id => {
            const cv = document.getElementById(id);
            const ctx = cv.getContext('2d');
            const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
            let lit = 0;
            for (let i = 0; i < data.length; i += 16) {
                if (data[i] + data[i + 1] + data[i + 2] > 30) lit++;
            }
            return { id, lit };
        });
    })()`);
    for (const c of nonBlank) {
        assert.ok(c.lit > 0, `Expected canvas #${c.id} to render visible non-black pixels`);
    }

    console.log('PASS: MimusLifecycle browser smoke test passed with 0 errors.');
});
