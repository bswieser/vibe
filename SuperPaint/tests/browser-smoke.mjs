import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/SuperPaint/index.html', async ({ cdp }) => {
    // 1. Verify initial state & all 25 effects mounted
    const initInfo = await cdp.eval(`(() => ({
        title: document.title,
        dims: window.__superpaint.getDimensions(),
        effectButtons: document.querySelectorAll('#effects-list button').length,
        centerPixel: window.__superpaint.getPixelAt(32, 32),
        history: window.__superpaint.getHistoryCounts()
    }))()`);

    assert.match(initInfo.title, /Pixel Genie/i);
    assert.deepEqual(initInfo.dims, { width: 64, height: 64 });
    assert.equal(initInfo.effectButtons, 25, 'All 25 Photo Genie effects should be mounted');
    assert.deepEqual(initInfo.centerPixel, [255, 255, 255, 255], 'Canvas starts white');
    assert.equal(initInfo.history.undo, 1);

    // 2. Draw a real pencil stroke on the visible canvas using pointer coordinates
    const drawResult = await cdp.eval(`(() => {
        const canvas = document.getElementById('spriteCanvas');
        const rect = canvas.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;

        document.getElementById('foregroundColorPicker').value = '#ff0000';
        document.getElementById('foregroundColorPicker').dispatchEvent(new Event('input', { bubbles: true }));
        document.getElementById('pencil').click();

        canvas.dispatchEvent(new MouseEvent('mousedown', { clientX: cx, clientY: cy, button: 0, bubbles: true }));
        canvas.dispatchEvent(new MouseEvent('mousemove', { clientX: cx + 20, clientY: cy, button: 0, bubbles: true }));
        canvas.dispatchEvent(new MouseEvent('mouseup', { clientX: cx + 20, clientY: cy, button: 0, bubbles: true }));

        return {
            pixel: window.__superpaint.getPixelAt(32, 32),
            history: window.__superpaint.getHistoryCounts()
        };
    })()`);

    assert.deepEqual(drawResult.pixel, [255, 0, 0, 255], 'Pencil stroke should paint red pixel');
    assert.equal(drawResult.history.undo, 2, 'Stroke should push exactly one undo state');

    // 3. Switch to Effects tab and apply Invert + Contrast (verifying effects2.js crash is gone)
    const effectResult = await cdp.eval(`(() => {
        document.querySelector('[data-tab="tab-effects"]').click();
        document.getElementById('btn-invertEffectSimple').click();
        const afterInvert = window.__superpaint.getPixelAt(32, 32);

        const contrastSlider = document.getElementById('contrastLevel');
        contrastSlider.value = '40';
        contrastSlider.dispatchEvent(new Event('input', { bubbles: true }));
        document.getElementById('btn-contrastEffect').click();
        const afterContrast = window.__superpaint.getPixelAt(32, 32);

        return {
            afterInvert,
            afterContrast,
            history: window.__superpaint.getHistoryCounts()
        };
    })()`);

    assert.deepEqual(effectResult.afterInvert, [0, 255, 255, 255], 'Invert turns red to cyan');
    assert.deepEqual(effectResult.afterContrast, [0, 255, 255, 255], 'Contrast runs cleanly without throwing');
    assert.equal(effectResult.history.undo, 4);

    // 4. Undo twice back to the red pencil stroke, then undo once more back to white, then Redo
    const undoRedo = await cdp.eval(`(() => {
        document.getElementById('quickUndoBtn').click(); // undo contrast
        document.getElementById('quickUndoBtn').click(); // undo invert
        const backToRed = window.__superpaint.getPixelAt(32, 32);

        document.getElementById('quickUndoBtn').click(); // undo pencil
        const backToWhite = window.__superpaint.getPixelAt(32, 32);

        document.getElementById('quickRedoBtn').click(); // redo pencil
        const redoneRed = window.__superpaint.getPixelAt(32, 32);

        return { backToRed, backToWhite, redoneRed };
    })()`);

    assert.deepEqual(undoRedo.backToRed, [255, 0, 0, 255]);
    assert.deepEqual(undoRedo.backToWhite, [255, 255, 255, 255]);
    assert.deepEqual(undoRedo.redoneRed, [255, 0, 0, 255]);

    // 5. Enable Animation Mode, add a second frame, and build animated GIF89a bytes
    const animResult = await cdp.eval(`(() => {
        document.querySelector('[data-tab="tab-canvas"]').click();
        const toggle = document.getElementById('animationModeToggle');
        toggle.checked = true;
        toggle.dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('addFrameBtn').click();
        const frames = window.__superpaint.getFrameCount();
        const gifBytes = window.__superpaint.buildCurrentGifBytes();
        const header = String.fromCharCode(...gifBytes.slice(0, 6));
        const trailer = gifBytes[gifBytes.length - 1];
        return { frames, byteLen: gifBytes.length, header, trailer };
    })()`);

    assert.equal(animResult.frames, 2, 'Animation mode should hold 2 frames');
    assert.equal(animResult.header, 'GIF89a');
    assert.equal(animResult.trailer, 0x3b);
    assert.ok(animResult.byteLen > 40);

    console.log('SuperPaint browser smoke test PASSED:', {
        effects: initInfo.effectButtons,
        frames: animResult.frames,
        gifBytes: animResult.byteLen,
    });
});
