import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/MimusLTC/index.html', async ({ cdp, saveScreenshot }) => {
    await cdp.waitForCondition(`window.__mimusLtcApp && window.__mimusLtcApp.state.targetFrames.length >= 40`, 8000);

    // 1. Verify zero external CDN links and initial Whistle preset
    const init = await cdp.eval(`(() => {
        const app = window.__mimusLtcApp;
        return {
            externalLinks: document.querySelectorAll('link[href^="http"], script[src^="http"]').length,
            head: app.state.head,
            preset: app.state.activePresetId,
            neurons: app.brain.numNeurons
        };
    })()`);
    assert.equal(init.externalLinks, 0, 'MimusLTC must have 0 external CDN links');
    assert.equal(init.head, 'whistle');
    assert.equal(init.neurons, 64);

    // 2. Train Whistle preset via FORCE, verify Elder fidelity, save to Songbook
    const train1 = await cdp.eval(`(() => {
        document.getElementById('btnTrain').click();
        document.getElementById('btnSaveEngram').click();
        const app = window.__mimusLtcApp;
        return {
            fidelity: app.brain.fidelity,
            stage: app.brain.stage,
            songbookLen: app.state.songbook.length
        };
    })()`);
    assert.ok(train1.fidelity >= 75, `Whistle FORCE training should achieve >= 75% fidelity (got ${train1.fidelity}%)`);
    assert.equal(train1.songbookLen, 1);

    await new Promise(r => setTimeout(r, 150));
    await saveScreenshot('1');

    // 3. Switch to Music head & train cleanly
    const musicRes = await cdp.eval(`(() => {
        document.getElementById('tabMusic').click();
        document.getElementById('btnTrain').click();
        const app = window.__mimusLtcApp;
        return { head: app.state.head, fidelity: app.brain.fidelity };
    })()`);
    assert.equal(musicRes.head, 'music');
    assert.ok(musicRes.fidelity >= 75, `Music Synth FORCE training should achieve >= 75% fidelity (got ${musicRes.fidelity}%)`);

    // 4. Switch to Formant Speech ("Hello!"), train via FORCE, run closed-loop Mimic playback
    const speechRes = await cdp.eval(`(() => {
        document.getElementById('tabSpeech').click();
        document.getElementById('btnTrain').click();
        document.getElementById('btnMimic').click();
        const app = window.__mimusLtcApp;
        return {
            head: app.state.head,
            preset: app.state.activePresetId,
            fidelity: app.brain.fidelity,
            mode: app.state.mode
        };
    })()`);
    assert.equal(speechRes.head, 'speech');
    assert.ok(speechRes.fidelity >= 75, `Formant Speech FORCE training should achieve >= 75% fidelity (got ${speechRes.fidelity}%)`);
    assert.equal(speechRes.mode, 'mimic');

    await new Promise(r => setTimeout(r, 420));
    await saveScreenshot('2');

    console.log(`PASS: Mimus-LTC browser smoke test passed (Whistle=${train1.fidelity}%, Music=${musicRes.fidelity}%, Speech=${speechRes.fidelity}%, 0 errors).`);
});
