import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    DEFAULT_PALETTE,
    EFFECT_DEFINITIONS,
    HistoryStack,
    clampByte,
    hexToRgba,
    rgbaToHex,
    createBuffer,
    cloneBuffer,
    getPixel,
    setPixel,
    cropBuffer,
    resizeBuffer,
    blitBuffer,
    isGifFile,
    normalizeAnimationFrames,
    plotLine,
    plotRect,
    plotOval,
    floodFill,
    extractPalette,
    quantizeToPalette,
    replaceColor,
    resizePalette,
    applyEffect,
    applyEffectToRegion,
    encodeGIF,
    encodeAnimatedGIF,
    decodeGIF,
    composeGifFrames,
    deinterlace,
} from '../superpaint-engine.js';

function makeSeededRng(seed = 1337) {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe('Color & Buffer Primitives', () => {
    it('clamps bytes and converts hex <-> rgba accurately', () => {
        assert.equal(clampByte(-10), 0);
        assert.equal(clampByte(300), 255);
        assert.equal(clampByte(127.9), 127);
        assert.deepEqual(hexToRgba('#f0a'), { r: 255, g: 0, b: 170, a: 255 });
        assert.deepEqual(hexToRgba('#123456', 128), { r: 18, g: 52, b: 86, a: 128 });
        assert.equal(rgbaToHex(18, 52, 86), '#123456');
    });

    it('crops, resizes, and blits buffers without corrupting pixels', () => {
        const buf = createBuffer(8, 8, '#FFFFFF');
        setPixel(buf, 3, 4, 255, 0, 0, 255);
        const cropped = cropBuffer(buf, 2, 3, 4, 4);
        assert.equal(cropped.width, 4);
        assert.equal(cropped.height, 4);
        assert.deepEqual(getPixel(cropped, 1, 1), { r: 255, g: 0, b: 0, a: 255 });

        const resized = resizeBuffer(cropped, 6, 6, '#000000');
        assert.equal(resized.width, 6);
        assert.deepEqual(getPixel(resized, 1, 1), { r: 255, g: 0, b: 0, a: 255 });
        assert.deepEqual(getPixel(resized, 5, 5), { r: 0, g: 0, b: 0, a: 255 });

        const canvas = createBuffer(10, 10, '#0000FF');
        blitBuffer(canvas, cropped, 4, 4, false);
        assert.deepEqual(getPixel(canvas, 5, 5), { r: 255, g: 0, b: 0, a: 255 });
    });
});

describe('Pixel-Perfect Raster Drawing & Flood Fill', () => {
    it('draws Bresenham lines and erases pixels to alpha 0', () => {
        const buf = createBuffer(16, 16, '#FFFFFF');
        plotLine(buf, 2, 2, 10, 10, '#FF0000', 1, false);
        for (let i = 2; i <= 10; i++) {
            assert.deepEqual(getPixel(buf, i, i), { r: 255, g: 0, b: 0, a: 255 });
        }
        plotLine(buf, 5, 5, 5, 5, '#000000', 1, true);
        assert.equal(getPixel(buf, 5, 5).a, 0);
    });

    it('draws outlined and filled rectangles and ovals', () => {
        const buf = createBuffer(20, 20, '#FFFFFF');
        plotRect(buf, 2, 2, 6, 6, '#0000FF', 1, false);
        assert.deepEqual(getPixel(buf, 2, 2), { r: 0, g: 0, b: 255, a: 255 });
        assert.deepEqual(getPixel(buf, 8, 8), { r: 0, g: 0, b: 255, a: 255 });
        assert.deepEqual(getPixel(buf, 5, 5), { r: 255, g: 255, b: 255, a: 255 });

        plotRect(buf, 10, 10, 4, 4, '#00FF00', 1, true);
        assert.deepEqual(getPixel(buf, 12, 12), { r: 0, g: 255, b: 0, a: 255 });

        const ovalBuf = createBuffer(24, 24, '#FFFFFF');
        plotOval(ovalBuf, 12, 12, 6, 4, '#FF00FF', 1, false);
        assert.deepEqual(getPixel(ovalBuf, 12, 8), { r: 255, g: 0, b: 255, a: 255 });
        assert.deepEqual(getPixel(ovalBuf, 12, 16), { r: 255, g: 0, b: 255, a: 255 });
        assert.deepEqual(getPixel(ovalBuf, 12, 12), { r: 255, g: 255, b: 255, a: 255 });

        plotOval(ovalBuf, 12, 12, 3, 3, '#00FFFF', 1, true);
        assert.deepEqual(getPixel(ovalBuf, 12, 12), { r: 0, g: 255, b: 255, a: 255 });
    });

    it('flood fills strictly inside a closed rectangle barrier', () => {
        const buf = createBuffer(16, 16, '#FFFFFF');
        plotRect(buf, 3, 3, 8, 8, '#000000', 1, false); // interior: 4..10 x 4..10 = 49 px
        const filled = floodFill(buf, 6, 6, '#FF0000');
        assert.equal(filled, 49);
        assert.deepEqual(getPixel(buf, 6, 6), { r: 255, g: 0, b: 0, a: 255 });
        assert.deepEqual(getPixel(buf, 0, 0), { r: 255, g: 255, b: 255, a: 255 });
        // Filling again with same color is a no-op
        assert.equal(floodFill(buf, 6, 6, '#FF0000'), 0);
    });
});

describe('Palette Management', () => {
    it('extracts, resizes, replaces, and quantizes canvas to palette', () => {
        const buf = createBuffer(4, 4, '#FFFFFF');
        setPixel(buf, 0, 0, 250, 10, 10, 255); // near red
        setPixel(buf, 1, 0, 10, 240, 20, 255); // near green
        const extracted = extractPalette(buf);
        assert.equal(extracted.length, 3);
        assert.ok(extracted.includes('#FFFFFF'));

        const quantized = quantizeToPalette(buf, ['#FF0000', '#00FF00', '#FFFFFF']);
        assert.deepEqual(getPixel(quantized, 0, 0), { r: 255, g: 0, b: 0, a: 255 });
        assert.deepEqual(getPixel(quantized, 1, 0), { r: 0, g: 255, b: 0, a: 255 });

        const remapped = replaceColor(quantized, '#FF0000', '#0000FF');
        assert.deepEqual(getPixel(remapped, 0, 0), { r: 0, g: 0, b: 255, a: 255 });

        assert.equal(resizePalette(['#000000', '#FFFFFF'], 8).length, 8);
        assert.equal(resizePalette(DEFAULT_PALETTE, 4).length, 4);
    });
});

describe('Photo Genie 25-Effect Suite', () => {
    function makeTestImage(w = 16, h = 12) {
        const buf = createBuffer(w, h);
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                setPixel(buf, x, y, (x * 16) % 256, (y * 20) % 256, ((x + y) * 10) % 256, 255);
            }
        }
        return buf;
    }

    it('runs all 25 registered effects cleanly without throwing', () => {
        assert.equal(EFFECT_DEFINITIONS.length, 25);
        const src = makeTestImage(16, 12);
        const rng = makeSeededRng(42);

        for (const def of EFFECT_DEFINITIONS) {
            const defaultParams = def.params.map(p => p.value);
            const out = applyEffect(src, def.id, defaultParams, rng);
            if (def.resizesCanvas) {
                assert.equal(out.width, src.height, `${def.id} width`);
                assert.equal(out.height, src.width, `${def.id} height`);
            } else {
                assert.equal(out.width, src.width, `${def.id} preserved width`);
                assert.equal(out.height, src.height, `${def.id} preserved height`);
            }
            assert.equal(out.data.length, out.width * out.height * 4);
        }
    });

    it('verifies key filter mathematics (Invert, Contrast, Grayscale, Flip, Rotate, Selection Scope)', () => {
        const src = createBuffer(4, 2);
        setPixel(src, 0, 0, 200, 100, 50, 255);
        setPixel(src, 3, 1, 10, 20, 30, 255);

        // Invert
        const inv = applyEffect(src, 'invertEffectSimple');
        assert.deepEqual(getPixel(inv, 0, 0), { r: 55, g: 155, b: 205, a: 255 });

        // Contrast regression check (effects2.js previously threw TypeError here!)
        const hiContrast = applyEffect(src, 'contrastEffect', [60]);
        assert.ok(getPixel(hiContrast, 0, 0).r > 200);
        assert.ok(getPixel(hiContrast, 0, 0).b < 50);

        // Flip H & V involutions
        const fh = applyEffect(src, 'flipHorizontalEffect');
        assert.deepEqual(getPixel(fh, 3, 0), { r: 200, g: 100, b: 50, a: 255 });
        const fh2 = applyEffect(fh, 'flipHorizontalEffect');
        assert.deepEqual(fh2.data, src.data);

        const fv = applyEffect(src, 'flipVerticalEffect');
        assert.deepEqual(getPixel(fv, 0, 1), { r: 200, g: 100, b: 50, a: 255 });

        // Rotate 90 CW: (0,0) -> (height-1, 0) = (1, 0) in 2x4 buffer
        const rot = applyEffect(src, 'rotateClockwiseEffect');
        assert.equal(rot.width, 2);
        assert.equal(rot.height, 4);
        assert.deepEqual(getPixel(rot, 1, 0), { r: 200, g: 100, b: 50, a: 255 });

        // Region scoping: invert only top-left 2x1, leaving (3,1) untouched
        const partial = applyEffectToRegion(src, { x: 0, y: 0, width: 2, height: 1 }, 'invertEffectSimple');
        assert.deepEqual(getPixel(partial, 0, 0), { r: 55, g: 155, b: 205, a: 255 });
        assert.deepEqual(getPixel(partial, 3, 1), { r: 10, g: 20, b: 30, a: 255 });
    });
});

describe('HistoryStack Undo / Redo', () => {
    it('tracks snapshots including dimension changes and respects maxEntries', () => {
        const hist = new HistoryStack(3);
        const s1 = createBuffer(8, 8, '#FFFFFF');
        const s2 = createBuffer(8, 8, '#FF0000');
        const s3 = createBuffer(4, 4, '#00FF00');
        hist.push(s1);
        assert.equal(hist.canUndo(), false);
        hist.push(s2);
        hist.push(s3);
        assert.equal(hist.canUndo(), true);

        const backTo2 = hist.undo();
        assert.equal(backTo2.width, 8);
        assert.deepEqual(getPixel(backTo2, 0, 0), { r: 255, g: 0, b: 0, a: 255 });
        assert.equal(hist.canRedo(), true);

        const backTo1 = hist.undo();
        assert.deepEqual(getPixel(backTo1, 0, 0), { r: 255, g: 255, b: 255, a: 255 });
        assert.equal(hist.canUndo(), false);

        const fwd2 = hist.redo();
        assert.deepEqual(getPixel(fwd2, 0, 0), { r: 255, g: 0, b: 0, a: 255 });
        const fwd3 = hist.redo();
        assert.equal(fwd3.width, 4);
        assert.equal(hist.canRedo(), false);
    });
});

describe('GIF89a Encoder & Decoder (Static + Animated)', () => {
    it('roundtrips a 2-color static GIF (enforcing minCodeSize >= 2)', () => {
        const palette = ['#000000', '#FFFFFF'];
        const buf = createBuffer(8, 8, '#000000');
        plotRect(buf, 2, 2, 4, 4, '#FFFFFF', 1, true);

        const gifBytes = encodeGIF(buf, palette, -1, 0);
        assert.equal(String.fromCharCode(...gifBytes.slice(0, 6)), 'GIF89a');
        assert.equal(gifBytes[gifBytes.length - 1], 0x3b);

        const decoded = decodeGIF(gifBytes);
        assert.equal(decoded.lsd.width, 8);
        assert.equal(decoded.lsd.height, 8);
        assert.equal(decoded.frames.length, 1);
        assert.ok(decoded.frames[0].lzwMinCodeSize >= 2);

        const composed = composeGifFrames(decoded);
        assert.equal(composed.length, 1);
        assert.deepEqual(composed[0].imageData.data, buf.data);
    });

    it('roundtrips a multi-frame animated GIF with delays, loop count, and transparency', () => {
        const palette = ['#000000', '#FF0000', '#00FF00', '#0000FF'];
        const f1 = createBuffer(12, 10, '#FF0000');
        plotLine(f1, 0, 0, 11, 9, '#00FF00', 1, false);

        const f2 = createBuffer(12, 10, '#0000FF');
        plotRect(f2, 3, 2, 5, 5, '#FF0000', 1, true);
        setPixel(f2, 0, 0, 0, 0, 0, 0); // transparent pixel

        const gifBytes = encodeAnimatedGIF(
            [
                { imageData: f1, delayMs: 120, transparentColorIndex: -1, disposalMethod: 2 },
                { imageData: f2, delayMs: 250, transparentColorIndex: 0, disposalMethod: 2 },
            ],
            palette,
            3,
            true
        );

        const decoded = decodeGIF(gifBytes);
        assert.equal(decoded.header.version, '89a');
        assert.equal(decoded.loopCount, 3);
        assert.equal(decoded.frames.length, 2);
        assert.equal(decoded.frames[0].delayMs, 120);
        assert.equal(decoded.frames[1].delayMs, 250);
        assert.equal(decoded.frames[1].transparentColorFlag, true);
        assert.equal(decoded.frames[1].transparentColorIndex, 0);

        const composed = composeGifFrames(decoded);
        assert.equal(composed.length, 2);
        assert.deepEqual(composed[0].imageData.data, f1.data);
        assert.deepEqual(getPixel(composed[1].imageData, 5, 4), { r: 255, g: 0, b: 0, a: 255 });
        assert.equal(getPixel(composed[1].imageData, 0, 0).a, 0);
    });

    it('deinterlaces 4-pass GIF scanlines accurately', () => {
        const w = 2, h = 8;
        // Expected logical rows: 0,1,2,3,4,5,6,7
        // Pass order: row 0 (pass 0), row 4 (pass 1), rows 2,6 (pass 2), rows 1,3,5,7 (pass 3)
        const interlaced = new Uint8Array([
            0, 0,
            4, 4,
            2, 2, 6, 6,
            1, 1, 3, 3, 5, 5, 7, 7,
        ]);
        const out = deinterlace(interlaced, w, h);
        for (let y = 0; y < h; y++) {
            assert.equal(out[y * w], y);
            assert.equal(out[y * w + 1], y);
        }
    });

    it('detects GIF files by MIME type or .gif extension fallback', () => {
        assert.equal(isGifFile({ type: 'image/gif', name: 'sprite.bin' }), true);
        assert.equal(isGifFile({ type: '', name: 'walk_cycle.gif' }), true);
        assert.equal(isGifFile({ type: 'application/octet-stream', name: 'ANIM.GIF' }), true);
        assert.equal(isGifFile({ type: 'image/png', name: 'sprite.png' }), false);
        assert.equal(isGifFile(null), false);
    });

    it('normalizes mismatched animation frame dimensions consistently in normalizeAnimationFrames & encodeAnimatedGIF', () => {
        const palette = ['#000000', '#FFFFFF', '#FF0000', '#0000FF'];
        const f1 = createBuffer(12, 10, '#FF0000');
        const f2 = createBuffer(20, 16, '#0000FF');

        const normalized = normalizeAnimationFrames([{ imageData: f1 }, { imageData: f2 }], 8, 8);
        assert.equal(normalized[0].imageData.width, 8);
        assert.equal(normalized[0].imageData.height, 8);
        assert.equal(normalized[1].imageData.width, 8);
        assert.equal(normalized[1].imageData.height, 8);

        // Even if encodeAnimatedGIF receives mismatched frames directly, it normalizes against frames[0]
        const gifBytes = encodeAnimatedGIF(
            [
                { imageData: f1, delayMs: 100 },
                { imageData: f2, delayMs: 100 },
            ],
            palette,
            0,
            true
        );
        const decoded = decodeGIF(gifBytes);
        assert.equal(decoded.lsd.width, 12);
        assert.equal(decoded.lsd.height, 10);
        assert.equal(decoded.frames.length, 2);
        assert.equal(decoded.frames[1].width, 12);
        assert.equal(decoded.frames[1].height, 10);
    });
});
