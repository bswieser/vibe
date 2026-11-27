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

    // 6. Regression: + Frame creates a blank/BG frame (distinct from Duplicate), per-frame history survives switching,
    //    and Resize in Animation Mode normalizes ALL frames to identical dimensions.
    const animRegression = await cdp.eval(`(() => {
        // Frame 0 still has red pixel at (32, 32); Frame 1 (added via + Frame) should be blank white!
        const f0Pixel = window.__superpaint.getFramePixelAt(0, 32, 32);
        const f1Pixel = window.__superpaint.getFramePixelAt(1, 32, 32);

        // Switch to Frame 0, duplicate it -> Frame 1 should now be a clone with red pixel!
        window.__superpaint.loadFrameForEditing(0);
        const f0HistAfterSwitch = window.__superpaint.getHistoryCounts();
        document.getElementById('duplicateFrameBtn').click();
        const dupPixel = window.__superpaint.getFramePixelAt(1, 32, 32);

        // Resize canvas to 32x24 while in Animation Mode -> ALL frames must become 32x24
        document.getElementById('canvasWidth').value = '32';
        document.getElementById('canvasHeight').value = '24';
        document.getElementById('resizeCanvas').click();
        const allDims = window.__superpaint.getFrameDimensions();
        const resizedGif = window.__superpaint.buildCurrentGifBytes();

        // Check .gif extension fallback helper
        const gifFallbackOk =
            window.__superpaint.isGifFile({ type: '', name: 'anim.gif' }) &&
            !window.__superpaint.isGifFile({ type: '', name: 'photo.png' });

        return {
            f0Pixel,
            f1Pixel,
            f0HistAfterSwitch,
            dupPixel,
            allDims,
            resizedGifLen: resizedGif.length,
            gifFallbackOk,
        };
    })()`);

    assert.deepEqual(animRegression.f0Pixel, [255, 0, 0, 255], 'Frame 0 should preserve drawn red pixel');
    assert.deepEqual(animRegression.f1Pixel, [255, 255, 255, 255], '+ Frame must create a fresh blank/BG frame');
    assert.ok(animRegression.f0HistAfterSwitch.undo >= 2, 'Switching frames should preserve per-frame Undo history');
    assert.deepEqual(animRegression.dupPixel, [255, 0, 0, 255], 'Duplicate Frame should clone active frame pixels');
    assert.equal(animRegression.allDims.length, 3);
    for (const d of animRegression.allDims) {
        assert.deepEqual(d, { width: 32, height: 24 }, 'All frames must resize consistently in Animation Mode');
    }
    assert.ok(animRegression.resizedGifLen > 40);
    assert.equal(animRegression.gifFallbackOk, true);

    // 7. Regression: Selection drag commits cleanly on window mouseup outside canvas & swatch input doesn't flood undo
    const uiRegression = await cdp.eval(`(() => {
        const canvas = document.getElementById('spriteCanvas');
        const rect = canvas.getBoundingClientRect();
        document.getElementById('selectTool').click();

        // Draw selection marquee from (25%, 25%) to (75%, 75%)
        const x1 = rect.left + rect.width * 0.25;
        const y1 = rect.top + rect.height * 0.25;
        const x2 = rect.left + rect.width * 0.75;
        const y2 = rect.top + rect.height * 0.75;
        canvas.dispatchEvent(new MouseEvent('mousedown', { clientX: x1, clientY: y1, button: 0, bubbles: true }));
        canvas.dispatchEvent(new MouseEvent('mousemove', { clientX: x2, clientY: y2, button: 0, bubbles: true }));
        window.dispatchEvent(new MouseEvent('mouseup', { clientX: x2, clientY: y2, button: 0, bubbles: true }));

        // Start dragging selection inside marquee, move outside canvas, release mouseup on window
        const mx = rect.left + rect.width * 0.5;
        const my = rect.top + rect.height * 0.5;
        canvas.dispatchEvent(new MouseEvent('mousedown', { clientX: mx, clientY: my, button: 0, bubbles: true }));
        const wasDragging = window.__superpaint.isDraggingSelection();
        window.dispatchEvent(new MouseEvent('mousemove', { clientX: rect.right + 40, clientY: rect.bottom + 40, button: 0, bubbles: true }));
        window.dispatchEvent(new MouseEvent('mouseup', { clientX: rect.right + 40, clientY: rect.bottom + 40, button: 0, bubbles: true }));
        const stuckDragging = window.__superpaint.isDraggingSelection();

        // Palette swatch remap: multiple 'input' events must NOT flood undo or destroy picker; 'change' commits once
        document.getElementById('showPaletteBtn').click();
        const histBefore = window.__superpaint.getHistoryCounts().undo;
        const firstInput = document.querySelector('#paletteGrid .palette-swatch input[type="color"]');
        firstInput.value = '#112233';
        firstInput.dispatchEvent(new Event('input', { bubbles: true }));
        firstInput.value = '#445566';
        firstInput.dispatchEvent(new Event('input', { bubbles: true }));
        const stillConnected = firstInput.isConnected;
        const histAfterInput = window.__superpaint.getHistoryCounts().undo;
        firstInput.dispatchEvent(new Event('change', { bubbles: true }));
        const histAfterChange = window.__superpaint.getHistoryCounts().undo;

        return { wasDragging, stuckDragging, stillConnected, histBefore, histAfterInput, histAfterChange };
    })()`);

    assert.equal(uiRegression.wasDragging, true, 'Dragging inside selection should enter drag state');
    assert.equal(uiRegression.stuckDragging, false, 'Releasing mouse outside canvas must commit selection cleanly');
    assert.equal(uiRegression.stillConnected, true, 'Palette swatch input must not destroy picker DOM on live input');
    assert.equal(uiRegression.histAfterInput, uiRegression.histBefore, 'Live swatch input must not flood Undo stack');
    assert.equal(uiRegression.histAfterChange, uiRegression.histBefore + 1, 'Swatch change must commit exactly one Undo step');

    console.log('SuperPaint browser smoke test PASSED:', {
        effects: initInfo.effectButtons,
        frames: animResult.frames,
        gifBytes: animResult.byteLen,
    });
});
