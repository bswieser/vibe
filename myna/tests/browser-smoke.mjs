import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/myna/index.html', async ({ cdp }) => {
    // 1. Verify initial UI renders and canvas has dimensions
    const init = await cdp.eval(`(() => ({
        w: document.getElementById('visualizer').width,
        h: document.getElementById('visualizer').height,
        trainDisabled: document.getElementById('btnTrain').disabled,
        playDisabled: document.getElementById('btnPlay').disabled,
        tutorDisabled: document.getElementById('btnPlayTutor').disabled,
        stopDisabled: document.getElementById('btnStop').disabled
    }))()`);

    assert.ok(init.w >= 300, `Expected canvas width >= 300, got ${init.w}`);
    assert.ok(init.h >= 180, `Expected canvas height >= 180, got ${init.h}`);
    assert.equal(init.trainDisabled, true);
    assert.equal(init.playDisabled, true);
    assert.equal(init.tutorDisabled, true);
    assert.equal(init.stopDisabled, true);

    // Verify Lab Control sliders update live config
    await cdp.eval(`(() => {
        const vol = document.getElementById('sliderVolume');
        vol.value = '0.045';
        vol.dispatchEvent(new Event('input', { bubbles: true }));
        const gens = document.getElementById('sliderGenerations');
        gens.value = '6';
        gens.dispatchEvent(new Event('input', { bubbles: true }));
        const pop = document.getElementById('sliderPopSize');
        pop.value = '10';
        pop.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    const cfg = await cdp.eval(`({
        vol: window.__myna.config.volumeThreshold,
        gens: window.__myna.config.generations,
        pop: window.__myna.config.populationSize
    })`);
    assert.equal(cfg.vol, 0.045);
    assert.equal(cfg.gens, 6);
    assert.equal(cfg.pop, 10);

    // 2. Load the Cat-Call Whistle preset (no mic required)
    await cdp.eval(`document.querySelector('[data-preset="catcall"]').click()`);
    const afterPreset = await cdp.eval(`(() => ({
        targetLen: window.__myna.state.targetSequence.length,
        trainDisabled: document.getElementById('btnTrain').disabled,
        tutorDisabled: document.getElementById('btnPlayTutor').disabled,
        status: document.getElementById('statusBadge').textContent
    }))()`);

    assert.equal(afterPreset.targetLen, 2, 'Cat-Call preset should load 2 syllables');
    assert.equal(afterPreset.trainDisabled, false, 'Babble button should enable after loading preset');
    assert.equal(afterPreset.tutorDisabled, false, 'Play Tutor button should enable after loading preset');
    assert.match(afterPreset.status, /Cat-Call Whistle/i);

    // 2b. Play Tutor target audio A/B check
    await cdp.eval(`document.getElementById('btnPlayTutor').click()`);
    await cdp.waitForCondition(
        `document.getElementById('statusBadge').textContent.includes('Idle')`,
        8000,
        100
    );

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
        status: document.getElementById('statusBadge').textContent,
        persistedCount: JSON.parse(localStorage.getItem('myna_songbook_v1') || '{"songbook":[]}').songbook.length
    }))()`);

    assert.equal(afterTrain.learnedLen, 2);
    assert.equal(afterTrain.songbookLen, 1);
    assert.equal(afterTrain.songItems, 1, 'Crystallized song should appear in Long-Term Memory list');
    assert.equal(afterTrain.persistedCount, 1, 'Crystallized song should persist in localStorage["myna_songbook_v1"]');
    assert.equal(afterTrain.playDisabled, false, 'Mimic playback button should enable after training');
    assert.match(afterTrain.status, /Hardened/i);

    // 3b. Verify Rename escapes HTML (no XSS) and persists
    await cdp.eval(`(() => {
        document.querySelector('#songbookList .song-rename-btn').click();
        const input = document.querySelector('#songbookList .song-rename-input');
        input.value = '<img src=x onerror=window.__xss=1>Safe Name';
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    })()`);
    const xssCheck = await cdp.eval(`(() => ({
        xssFired: Boolean(window.__xss),
        renderedImg: document.querySelectorAll('#songbookList img').length,
        text: document.querySelector('#songbookList .song-name')?.textContent
    }))()`);
    assert.equal(xssCheck.xssFired, false, 'XSS payload must never execute');
    assert.equal(xssCheck.renderedImg, 0, 'HTML tags in song name must be escaped');
    assert.equal(xssCheck.text, '<img src=x onerror=window.__xss=1>Safe Name');

    // 4. Trigger Mimic playback and verify it finishes cleanly back to Idle
    await cdp.eval(`document.getElementById('btnPlay').click()`);
    await cdp.waitForCondition(
        `document.getElementById('statusBadge').textContent.includes('Idle')`,
        8000,
        100
    );

    // 5. Verify Stop/Cancel cleanly aborts an active Babbling run
    await cdp.eval(`(() => {
        const gens = document.getElementById('sliderGenerations');
        gens.value = '16';
        gens.dispatchEvent(new Event('input', { bubbles: true }));
        document.getElementById('btnTrain').click();
    })()`);
    const stopEnabledDuringTrain = await cdp.eval(`!document.getElementById('btnStop').disabled`);
    assert.equal(stopEnabledDuringTrain, true, 'Stop button must be enabled while training is active');
    await cdp.eval(`document.getElementById('btnStop').click()`);
    await cdp.waitForCondition(
        `document.getElementById('btnStop').disabled && document.getElementById('trainingOverlay').classList.contains('hidden')`,
        5000,
        50
    );

    // 6. Verify Delete songbook item removes from DOM and localStorage
    await cdp.eval(`document.querySelector('#songbookList .song-delete-btn').click()`);
    const afterDelete = await cdp.eval(`({
        domCount: document.querySelectorAll('#songbookList .song-item').length,
        persistedCount: JSON.parse(localStorage.getItem('myna_songbook_v1') || '{"songbook":[]}').songbook.length
    })`);
    assert.equal(afterDelete.domCount, 0);
    assert.equal(afterDelete.persistedCount, 0);

    console.log('PASS: Myna / Mimus AI v2 browser smoke test passed with 0 errors.');
});
