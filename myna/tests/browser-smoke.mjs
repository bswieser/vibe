import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/myna/index.html', async ({ cdp }) => {
    // 1. Verify initial UI renders and canvas has dimensions
    const init = await cdp.eval(`(() => ({
        w: document.getElementById('visualizer').width,
        h: document.getElementById('visualizer').height,
        trainDisabled: document.getElementById('btnTrain').disabled,
        playDisabled: document.getElementById('btnPlay').disabled
    }))()`);

    assert.ok(init.w >= 300, `Expected canvas width >= 300, got ${init.w}`);
    assert.ok(init.h >= 180, `Expected canvas height >= 180, got ${init.h}`);
    assert.equal(init.trainDisabled, true);
    assert.equal(init.playDisabled, true);

    // 2. Load the Cat-Call Whistle preset (no mic required)
    await cdp.eval(`document.querySelector('[data-preset="catcall"]').click()`);
    const afterPreset = await cdp.eval(`(() => ({
        targetLen: window.__myna.state.targetSequence.length,
        trainDisabled: document.getElementById('btnTrain').disabled,
        status: document.getElementById('statusBadge').textContent
    }))()`);

    assert.equal(afterPreset.targetLen, 2, 'Cat-Call preset should load 2 syllables');
    assert.equal(afterPreset.trainDisabled, false, 'Babble button should enable after loading preset');
    assert.match(afterPreset.status, /Cat-Call Whistle/i);

    // 3. Run Evolutionary Babbling (auditory self-feedback) and wait for completion
    await cdp.eval(`document.getElementById('btnTrain').click()`);
    await cdp.waitForCondition(
        `document.getElementById('trainingOverlay').classList.contains('hidden') && window.__myna.state.learnedMotorSequence.length === 2`,
        15000,
        100
    );

    const afterTrain = await cdp.eval(`(() => ({
        learnedLen: window.__myna.state.learnedMotorSequence.length,
        songbookLen: window.__myna.state.songbook.length,
        playDisabled: document.getElementById('btnPlay').disabled,
        songItems: document.querySelectorAll('#songbookList .song-item').length,
        status: document.getElementById('statusBadge').textContent
    }))()`);

    assert.equal(afterTrain.learnedLen, 2);
    assert.equal(afterTrain.songbookLen, 1);
    assert.equal(afterTrain.songItems, 1, 'Crystallized song should appear in Long-Term Memory list');
    assert.equal(afterTrain.playDisabled, false, 'Mimic playback button should enable after training');
    assert.match(afterTrain.status, /Hardened/i);

    // 4. Trigger Mimic playback and verify it finishes cleanly back to Idle
    await cdp.eval(`document.getElementById('btnPlay').click()`);
    await cdp.waitForCondition(
        `document.getElementById('statusBadge').textContent.includes('Idle')`,
        8000,
        100
    );

    console.log('PASS: Myna / Mimus AI v2 browser smoke test passed with 0 errors.');
});
