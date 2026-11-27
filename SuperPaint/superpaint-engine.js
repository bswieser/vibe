/**
 * @file SuperPaint/superpaint-engine.js
 * @description Pure, zero-DOM pixel-buffer, raster drawing, flood-fill, palette,
 * image-effects (Photo Genie / Pixel Genie, (c) B. Wieser 2010-2025),
 * undo/redo history, and GIF89a static + animated encoder/decoder engine.
 */

// ---------------------------------------------------------------------------
// Color & Pixel Buffer Primitives
// ---------------------------------------------------------------------------

export const DEFAULT_PALETTE = Object.freeze([
    '#000000', '#FFFFFF', '#FF0000', '#00FF00',
    '#0000FF', '#FFFF00', '#FF00FF', '#00FFFF',
    '#808080', '#C0C0C0', '#800000', '#008000',
    '#000080', '#808000', '#800080', '#008080',
]);

export const MAX_PALETTE_COLORS = 256;

export function clampByte(value) {
    if (Number.isNaN(value)) return 0;
    return Math.min(255, Math.max(0, Math.floor(value)));
}

export function hexToRgba(hex, alpha = 255) {
    if (typeof hex !== 'string') return { r: 0, g: 0, b: 0, a: clampByte(alpha) };
    const clean = hex.trim();
    if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
        return {
            r: parseInt(clean[1] + clean[1], 16),
            g: parseInt(clean[2] + clean[2], 16),
            b: parseInt(clean[3] + clean[3], 16),
            a: clampByte(alpha),
        };
    }
    if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
        return {
            r: parseInt(clean.slice(1, 3), 16),
            g: parseInt(clean.slice(3, 5), 16),
            b: parseInt(clean.slice(5, 7), 16),
            a: clampByte(alpha),
        };
    }
    return { r: 0, g: 0, b: 0, a: clampByte(alpha) };
}

export function rgbaToHex(r, g, b) {
    return (
        '#' +
        clampByte(r).toString(16).padStart(2, '0') +
        clampByte(g).toString(16).padStart(2, '0') +
        clampByte(b).toString(16).padStart(2, '0')
    ).toUpperCase();
}

export function createBuffer(width, height, fillColor = null) {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    const data = new Uint8ClampedArray(w * h * 4);
    if (fillColor) {
        const c = typeof fillColor === 'string' ? hexToRgba(fillColor) : fillColor;
        const r = clampByte(c.r);
        const g = clampByte(c.g);
        const b = clampByte(c.b);
        const a = c.a === undefined ? 255 : clampByte(c.a);
        for (let i = 0; i < data.length; i += 4) {
            data[i] = r;
            data[i + 1] = g;
            data[i + 2] = b;
            data[i + 3] = a;
        }
    }
    return { width: w, height: h, data };
}

export function cloneBuffer(buf) {
    return {
        width: buf.width,
        height: buf.height,
        data: new Uint8ClampedArray(buf.data),
    };
}

export function getPixel(buf, x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= buf.width || iy < 0 || iy >= buf.height) return null;
    const i = (iy * buf.width + ix) * 4;
    return {
        r: buf.data[i],
        g: buf.data[i + 1],
        b: buf.data[i + 2],
        a: buf.data[i + 3],
    };
}

export function getPixelWithBorder(buf, x, y) {
    const p = getPixel(buf, x, y);
    return p || { r: 0, g: 0, b: 0, a: 255 };
}

export function setPixel(buf, x, y, r, g, b, a = 255) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= buf.width || iy < 0 || iy >= buf.height) return;
    const i = (iy * buf.width + ix) * 4;
    buf.data[i] = clampByte(r);
    buf.data[i + 1] = clampByte(g);
    buf.data[i + 2] = clampByte(b);
    buf.data[i + 3] = clampByte(a);
}

export function colorsMatch(c1, c2, tolerance = 0) {
    if (!c1 || !c2) return false;
    if (tolerance <= 0) {
        return c1.r === c2.r && c1.g === c2.g && c1.b === c2.b && c1.a === c2.a;
    }
    return (
        Math.abs(c1.r - c2.r) <= tolerance &&
        Math.abs(c1.g - c2.g) <= tolerance &&
        Math.abs(c1.b - c2.b) <= tolerance &&
        Math.abs(c1.a - c2.a) <= tolerance
    );
}

export function cropBuffer(buf, x, y, width, height) {
    const sx = Math.max(0, Math.round(x));
    const sy = Math.max(0, Math.round(y));
    const sw = Math.max(1, Math.min(buf.width - sx, Math.round(width)));
    const sh = Math.max(1, Math.min(buf.height - sy, Math.round(height)));
    const dst = createBuffer(sw, sh);
    for (let row = 0; row < sh; row++) {
        const srcStart = ((sy + row) * buf.width + sx) * 4;
        const dstStart = row * sw * 4;
        dst.data.set(buf.data.subarray(srcStart, srcStart + sw * 4), dstStart);
    }
    return dst;
}

export function resizeBuffer(buf, newWidth, newHeight, fillColor = null) {
    const nw = Math.max(1, Math.floor(newWidth));
    const nh = Math.max(1, Math.floor(newHeight));
    const dst = createBuffer(nw, nh, fillColor);
    const copyW = Math.min(buf.width, nw);
    const copyH = Math.min(buf.height, nh);
    for (let row = 0; row < copyH; row++) {
        const srcStart = row * buf.width * 4;
        const dstStart = row * nw * 4;
        dst.data.set(buf.data.subarray(srcStart, srcStart + copyW * 4), dstStart);
    }
    return dst;
}

/**
 * Checks whether a File-like object represents a GIF by MIME type OR .gif filename extension fallback.
 */
export function isGifFile(file) {
    if (!file || typeof file !== 'object') return false;
    if (typeof file.type === 'string' && file.type.trim().toLowerCase() === 'image/gif') {
        return true;
    }
    if (typeof file.name === 'string' && /\.gif$/i.test(file.name.trim())) {
        return true;
    }
    return false;
}

/**
 * Normalizes an array of animation frame objects so every frame's imageData
 * shares identical (targetWidth, targetHeight) dimensions.
 */
export function normalizeAnimationFrames(frames, targetWidth, targetHeight, fillColor = null) {
    if (!Array.isArray(frames)) return [];
    const nw = Math.max(1, Math.floor(targetWidth));
    const nh = Math.max(1, Math.floor(targetHeight));
    return frames.map((frame) => {
        if (!frame?.imageData) return frame;
        if (frame.imageData.width === nw && frame.imageData.height === nh) {
            return { ...frame, imageData: cloneBuffer(frame.imageData) };
        }
        return {
            ...frame,
            imageData: resizeBuffer(frame.imageData, nw, nh, fillColor),
        };
    });
}

export function blitBuffer(dst, src, destX = 0, destY = 0, compositeAlpha = false) {
    const dx = Math.round(destX);
    const dy = Math.round(destY);
    for (let y = 0; y < src.height; y++) {
        const ty = dy + y;
        if (ty < 0 || ty >= dst.height) continue;
        for (let x = 0; x < src.width; x++) {
            const tx = dx + x;
            if (tx < 0 || tx >= dst.width) continue;
            const si = (y * src.width + x) * 4;
            const di = (ty * dst.width + tx) * 4;
            if (!compositeAlpha) {
                dst.data[di] = src.data[si];
                dst.data[di + 1] = src.data[si + 1];
                dst.data[di + 2] = src.data[si + 2];
                dst.data[di + 3] = src.data[si + 3];
            } else {
                const sa = src.data[si + 3] / 255;
                if (sa <= 0) continue;
                if (sa >= 1 || dst.data[di + 3] === 0) {
                    dst.data[di] = src.data[si];
                    dst.data[di + 1] = src.data[si + 1];
                    dst.data[di + 2] = src.data[si + 2];
                    dst.data[di + 3] = src.data[si + 3];
                } else {
                    const da = dst.data[di + 3] / 255;
                    const outA = sa + da * (1 - sa);
                    dst.data[di] = clampByte((src.data[si] * sa + dst.data[di] * da * (1 - sa)) / outA);
                    dst.data[di + 1] = clampByte((src.data[si + 1] * sa + dst.data[di + 1] * da * (1 - sa)) / outA);
                    dst.data[di + 2] = clampByte((src.data[si + 2] * sa + dst.data[di + 2] * da * (1 - sa)) / outA);
                    dst.data[di + 3] = clampByte(outA * 255);
                }
            }
        }
    }
    return dst;
}

export function getChannelMetrics(buf) {
    const data = buf.data;
    let Rmin = 255, Rmax = 0, Gmin = 255, Gmax = 0, Bmin = 255, Bmax = 0;
    for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (r < Rmin) Rmin = r; if (r > Rmax) Rmax = r;
        if (g < Gmin) Gmin = g; if (g > Gmax) Gmax = g;
        if (b < Bmin) Bmin = b; if (b > Bmax) Bmax = b;
    }
    return { Rmin, Rmax, Gmin, Gmax, Bmin, Bmax };
}

// ---------------------------------------------------------------------------
// Pixel-Perfect Raster Drawing Primitives
// ---------------------------------------------------------------------------

function stampBrush(buf, cx, cy, color, size, isEraser) {
    const actualSize = Math.max(1, Math.ceil(size));
    const offset = Math.floor(actualSize / 2);
    const startX = cx - offset;
    const startY = cy - offset;
    for (let dy = 0; dy < actualSize; dy++) {
        for (let dx = 0; dx < actualSize; dx++) {
            if (isEraser) {
                setPixel(buf, startX + dx, startY + dy, 0, 0, 0, 0);
            } else {
                setPixel(buf, startX + dx, startY + dy, color.r, color.g, color.b, color.a);
            }
        }
    }
}

export function plotLine(buf, x0, y0, x1, y1, colorInput, size = 1, isEraser = false) {
    const color = typeof colorInput === 'string' ? hexToRgba(colorInput) : (colorInput || { r: 0, g: 0, b: 0, a: 255 });
    let ix0 = Math.floor(x0), iy0 = Math.floor(y0);
    const ix1 = Math.floor(x1), iy1 = Math.floor(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = -Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;
    const maxIter = (dx + Math.abs(dy) + 2) * 2;
    let iter = 0;

    while (iter++ < maxIter) {
        stampBrush(buf, ix0, iy0, color, size, isEraser);
        if (ix0 === ix1 && iy0 === iy1) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; ix0 += sx; }
        if (e2 <= dx) { err += dx; iy0 += sy; }
    }
    return buf;
}

export function plotRect(buf, x, y, w, h, colorInput, size = 1, filled = false) {
    const color = typeof colorInput === 'string' ? hexToRgba(colorInput) : colorInput;
    let x0 = Math.floor(x);
    let y0 = Math.floor(y);
    let x1 = Math.floor(x + w);
    let y1 = Math.floor(y + h);
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (y0 > y1) [y0, y1] = [y1, y0];

    if (filled) {
        for (let py = y0; py <= y1; py++) {
            for (let px = x0; px <= x1; px++) {
                setPixel(buf, px, py, color.r, color.g, color.b, color.a);
            }
        }
    } else {
        plotLine(buf, x0, y0, x1, y0, color, size, false);
        plotLine(buf, x0, y1, x1, y1, color, size, false);
        plotLine(buf, x0, y0, x0, y1, color, size, false);
        plotLine(buf, x1, y0, x1, y1, color, size, false);
    }
    return buf;
}

export function plotOval(buf, xc, yc, rx, ry, colorInput, size = 1, filled = false) {
    const color = typeof colorInput === 'string' ? hexToRgba(colorInput) : colorInput;
    const cX = Math.floor(xc);
    const cY = Math.floor(yc);
    const rX = Math.floor(Math.abs(rx));
    const rY = Math.floor(Math.abs(ry));

    if (rX === 0 && rY === 0) {
        stampBrush(buf, cX, cY, color, size, false);
        return buf;
    }
    if (rX === 0) return plotLine(buf, cX, cY - rY, cX, cY + rY, color, size, false);
    if (rY === 0) return plotLine(buf, cX - rX, cY, cX + rX, cY, color, size, false);

    if (filled) {
        const rx2 = rX * rX;
        const ry2 = rY * rY;
        for (let dy = -rY; dy <= rY; dy++) {
            for (let dx = -rX; dx <= rX; dx++) {
                if ((dx * dx) / rx2 + (dy * dy) / ry2 <= 1) {
                    setPixel(buf, cX + dx, cY + dy, color.r, color.g, color.b, color.a);
                }
            }
        }
        return buf;
    }

    const plot4 = (px, py) => {
        stampBrush(buf, cX + px, cY + py, color, size, false);
        stampBrush(buf, cX - px, cY + py, color, size, false);
        stampBrush(buf, cX + px, cY - py, color, size, false);
        stampBrush(buf, cX - px, cY - py, color, size, false);
    };

    let x = 0;
    let y = rY;
    const rx2 = rX * rX;
    const ry2 = rY * rY;
    let p1 = ry2 - rx2 * rY + 0.25 * rx2;
    let dxVal = 2 * ry2 * x;
    let dyVal = 2 * rx2 * y;

    while (dxVal < dyVal) {
        plot4(x, y);
        if (p1 < 0) {
            x++;
            dxVal += 2 * ry2;
            p1 += dxVal + ry2;
        } else {
            x++;
            y--;
            dxVal += 2 * ry2;
            dyVal -= 2 * rx2;
            p1 += dxVal - dyVal + ry2;
        }
    }

    let p2 = ry2 * (x + 0.5) * (x + 0.5) + rx2 * (y - 1) * (y - 1) - rx2 * ry2;
    while (y >= 0) {
        plot4(x, y);
        if (p2 > 0) {
            y--;
            dyVal -= 2 * rx2;
            p2 += rx2 - dyVal;
        } else {
            y--;
            x++;
            dxVal += 2 * ry2;
            dyVal -= 2 * rx2;
            p2 += dxVal - dyVal + rx2;
        }
    }
    return buf;
}

/**
 * Fast iterative 4-connected flood fill using typed visited mask (no O(n^2) shift).
 * Returns number of pixels filled.
 */
export function floodFill(buf, startX, startY, fillColorInput, tolerance = 0) {
    const sx = Math.floor(startX);
    const sy = Math.floor(startY);
    const { width: w, height: h, data } = buf;
    if (sx < 0 || sx >= w || sy < 0 || sy >= h) return 0;

    const fill = typeof fillColorInput === 'string' ? hexToRgba(fillColorInput) : fillColorInput;
    const target = getPixel(buf, sx, sy);
    if (!target || colorsMatch(target, fill, 0)) return 0;

    const visited = new Uint8Array(w * h);
    const stack = new Int32Array(w * h * 2);
    let sp = 0;
    stack[sp++] = sx;
    stack[sp++] = sy;
    visited[sy * w + sx] = 1;

    let filledCount = 0;
    const fr = clampByte(fill.r);
    const fg = clampByte(fill.g);
    const fb = clampByte(fill.b);
    const fa = fill.a === undefined ? 255 : clampByte(fill.a);

    while (sp > 0) {
        const y = stack[--sp];
        const x = stack[--sp];
        const idx = (y * w + x) * 4;
        const cur = { r: data[idx], g: data[idx + 1], b: data[idx + 2], a: data[idx + 3] };
        if (!colorsMatch(cur, target, tolerance)) continue;

        data[idx] = fr;
        data[idx + 1] = fg;
        data[idx + 2] = fb;
        data[idx + 3] = fa;
        filledCount++;

        if (x + 1 < w) {
            const ni = y * w + (x + 1);
            if (!visited[ni]) { visited[ni] = 1; stack[sp++] = x + 1; stack[sp++] = y; }
        }
        if (x - 1 >= 0) {
            const ni = y * w + (x - 1);
            if (!visited[ni]) { visited[ni] = 1; stack[sp++] = x - 1; stack[sp++] = y; }
        }
        if (y + 1 < h) {
            const ni = (y + 1) * w + x;
            if (!visited[ni]) { visited[ni] = 1; stack[sp++] = x; stack[sp++] = y + 1; }
        }
        if (y - 1 >= 0) {
            const ni = (y - 1) * w + x;
            if (!visited[ni]) { visited[ni] = 1; stack[sp++] = x; stack[sp++] = y - 1; }
        }
    }
    return filledCount;
}

// ---------------------------------------------------------------------------
// Palette Operations
// ---------------------------------------------------------------------------

export function extractPalette(buf, maxColors = MAX_PALETTE_COLORS) {
    const unique = new Set();
    const data = buf.data;
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] >= 128) {
            unique.add(rgbaToHex(data[i], data[i + 1], data[i + 2]));
            if (unique.size >= maxColors) break;
        }
    }
    return Array.from(unique);
}

export function findClosestPaletteIndex(r, g, b, paletteRGB, excludeIndex = -1) {
    let bestIdx = 0;
    let minDist = Infinity;
    for (let j = 0; j < paletteRGB.length; j++) {
        if (j === excludeIndex && paletteRGB.length > 1) continue;
        const dr = r - paletteRGB[j].r;
        const dg = g - paletteRGB[j].g;
        const db = b - paletteRGB[j].b;
        const dist = dr * dr + dg * dg + db * db;
        if (dist < minDist) {
            minDist = dist;
            bestIdx = j;
            if (dist === 0) break;
        }
    }
    return bestIdx;
}

export function quantizeToPalette(buf, paletteHex, transparentKey = -1) {
    const dst = cloneBuffer(buf);
    if (!paletteHex || paletteHex.length === 0) return dst;
    const paletteRGB = paletteHex.map(h => hexToRgba(h));
    const data = dst.data;
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 0) continue;
        const bestIdx = findClosestPaletteIndex(data[i], data[i + 1], data[i + 2], paletteRGB, transparentKey);
        const c = paletteRGB[bestIdx];
        data[i] = c.r;
        data[i + 1] = c.g;
        data[i + 2] = c.b;
        data[i + 3] = 255;
    }
    return dst;
}

export function replaceColor(buf, oldHex, newHex) {
    const oldC = hexToRgba(oldHex);
    const newC = hexToRgba(newHex);
    const dst = cloneBuffer(buf);
    const data = dst.data;
    for (let i = 0; i < data.length; i += 4) {
        if (data[i] === oldC.r && data[i + 1] === oldC.g && data[i + 2] === oldC.b && data[i + 3] === 255) {
            data[i] = newC.r;
            data[i + 1] = newC.g;
            data[i + 2] = newC.b;
        }
    }
    return dst;
}

export function resizePalette(paletteHex, targetSize) {
    const clamped = Math.max(2, Math.min(MAX_PALETTE_COLORS, Math.floor(targetSize)));
    const next = paletteHex.slice(0, clamped);
    while (next.length < clamped) next.push('#FFFFFF');
    return next;
}

// ---------------------------------------------------------------------------
// Photo Genie / Pixel Genie Image Effects ((c) B. Wieser 2010-2025)
// ---------------------------------------------------------------------------

function drawCircleOnBuffer(buf, xc, yc, radius, color) {
    const cx = Math.floor(xc), cy = Math.floor(yc), r = Math.floor(radius);
    const r2 = r * r;
    for (let y = -r; y <= r; y++) {
        for (let x = -r; x <= r; x++) {
            if (x * x + y * y <= r2) {
                setPixel(buf, cx + x, cy + y, color.r, color.g, color.b, color.a);
            }
        }
    }
}

function isPointInTriangle(px, py, x1, y1, x2, y2, x3, y3) {
    const d1 = (px - x2) * (y1 - y2) - (x1 - x2) * (py - y2);
    const d2 = (px - x3) * (y2 - y3) - (x2 - x3) * (py - y3);
    const d3 = (px - x1) * (y3 - y1) - (x3 - x1) * (py - y1);
    const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
    const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
    return !(hasNeg && hasPos);
}

export function effectSobelEdgeTrace(src) {
    const { width, height, data } = src;
    const dst = createBuffer(width, height);
    const out = dst.data;
    const Gx = [[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]];
    const Gy = [[-1, -2, -1], [0, 0, 0], [1, 2, 1]];
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const cpi = (y * width + x) * 4;
            if (x === 0 || x === width - 1 || y === 0 || y === height - 1) {
                out[cpi] = data[cpi]; out[cpi + 1] = data[cpi + 1]; out[cpi + 2] = data[cpi + 2]; out[cpi + 3] = data[cpi + 3];
                continue;
            }
            let sumX = 0, sumY = 0;
            for (let ky = -1; ky <= 1; ky++) {
                for (let kx = -1; kx <= 1; kx++) {
                    const pi = ((y + ky) * width + (x + kx)) * 4;
                    const gray = data[pi] * 0.299 + data[pi + 1] * 0.587 + data[pi + 2] * 0.114;
                    sumX += gray * Gx[ky + 1][kx + 1];
                    sumY += gray * Gy[ky + 1][kx + 1];
                }
            }
            const mag = Math.sqrt(sumX * sumX + sumY * sumY);
            const val = mag > 128 ? 0 : 255;
            out[cpi] = val; out[cpi + 1] = val; out[cpi + 2] = val; out[cpi + 3] = data[cpi + 3];
        }
    }
    return dst;
}

export function effectGrayscale(src, pctR = 29.9, pctG = 58.7, pctB = 11.4) {
    const dst = createBuffer(src.width, src.height);
    const rF = pctR / 100, gF = pctG / 100, bF = pctB / 100;
    for (let i = 0; i < src.data.length; i += 4) {
        const g = clampByte(src.data[i] * rF + src.data[i + 1] * gF + src.data[i + 2] * bF);
        dst.data[i] = g; dst.data[i + 1] = g; dst.data[i + 2] = g; dst.data[i + 3] = src.data[i + 3];
    }
    return dst;
}

export function effectInvert(src) {
    const dst = createBuffer(src.width, src.height);
    for (let i = 0; i < src.data.length; i += 4) {
        dst.data[i] = 255 - src.data[i];
        dst.data[i + 1] = 255 - src.data[i + 1];
        dst.data[i + 2] = 255 - src.data[i + 2];
        dst.data[i + 3] = src.data[i + 3];
    }
    return dst;
}

export function effectReverse(src) {
    const dst = createBuffer(src.width, src.height);
    const m = getChannelMetrics(src);
    for (let i = 0; i < src.data.length; i += 4) {
        dst.data[i] = clampByte(m.Rmax - src.data[i] + m.Rmin);
        dst.data[i + 1] = clampByte(m.Gmax - src.data[i + 1] + m.Gmin);
        dst.data[i + 2] = clampByte(m.Bmax - src.data[i + 2] + m.Bmin);
        dst.data[i + 3] = src.data[i + 3];
    }
    return dst;
}

export function effectBrightness(src, bR = 50, bG = 50, bB = 50) {
    const dst = createBuffer(src.width, src.height);
    const rF = bR / 50, gF = bG / 50, bF = bB / 50;
    for (let i = 0; i < src.data.length; i += 4) {
        dst.data[i] = clampByte(src.data[i] * rF);
        dst.data[i + 1] = clampByte(src.data[i + 1] * gF);
        dst.data[i + 2] = clampByte(src.data[i + 2] * bF);
        dst.data[i + 3] = src.data[i + 3];
    }
    return dst;
}

export function effectContrast(src, amount = 0) {
    const dst = createBuffer(src.width, src.height);
    const factor = (259 * (amount + 255)) / (255 * (259 - amount));
    for (let i = 0; i < src.data.length; i += 4) {
        dst.data[i] = clampByte(factor * (src.data[i] - 128) + 128);
        dst.data[i + 1] = clampByte(factor * (src.data[i + 1] - 128) + 128);
        dst.data[i + 2] = clampByte(factor * (src.data[i + 2] - 128) + 128);
        dst.data[i + 3] = src.data[i + 3];
    }
    return dst;
}

export function effectSepia(src) {
    const dst = createBuffer(src.width, src.height);
    for (let i = 0; i < src.data.length; i += 4) {
        const r = src.data[i], g = src.data[i + 1], b = src.data[i + 2];
        dst.data[i] = clampByte(r * 0.393 + g * 0.769 + b * 0.189);
        dst.data[i + 1] = clampByte(r * 0.349 + g * 0.686 + b * 0.168);
        dst.data[i + 2] = clampByte(r * 0.272 + g * 0.534 + b * 0.131);
        dst.data[i + 3] = src.data[i + 3];
    }
    return dst;
}

export function effectGlobalThreshold(src, tR = 50, tG = 50, tB = 50) {
    const dst = createBuffer(src.width, src.height);
    const m = getChannelMetrics(src);
    for (let i = 0; i < src.data.length; i += 4) {
        const rN = m.Rmax === m.Rmin ? 0 : (100 * (src.data[i] - m.Rmin)) / (m.Rmax - m.Rmin);
        const gN = m.Gmax === m.Gmin ? 0 : (100 * (src.data[i + 1] - m.Gmin)) / (m.Gmax - m.Gmin);
        const bN = m.Bmax === m.Bmin ? 0 : (100 * (src.data[i + 2] - m.Bmin)) / (m.Bmax - m.Bmin);
        dst.data[i] = rN >= tR ? 255 : 0;
        dst.data[i + 1] = gN >= tG ? 255 : 0;
        dst.data[i + 2] = bN >= tB ? 255 : 0;
        dst.data[i + 3] = src.data[i + 3];
    }
    return dst;
}

export function effectLocalThreshold(src, tR = 10, tG = 10, tB = 10, radius = 3) {
    const { width, height, data } = src;
    const dst = createBuffer(width, height);
    const m = Math.max(1, Math.floor(radius));
    const kR = 1.0 + tR / 100, kG = 1.0 + tG / 100, kB = 1.0 + tB / 100;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            let sumR = 0, sumG = 0, sumB = 0, count = 0;
            for (let dy = -m; dy <= m; dy++) {
                for (let dx = -m; dx <= m; dx++) {
                    const p = getPixel(src, x + dx, y + dy);
                    if (p) { sumR += p.r; sumG += p.g; sumB += p.b; count++; }
                }
            }
            const avgR = count ? sumR / count : 0;
            const avgG = count ? sumG / count : 0;
            const avgB = count ? sumB / count : 0;
            const i = (y * width + x) * 4;
            dst.data[i] = data[i] >= avgR * kR ? 255 : 0;
            dst.data[i + 1] = data[i + 1] >= avgG * kG ? 255 : 0;
            dst.data[i + 2] = data[i + 2] >= avgB * kB ? 255 : 0;
            dst.data[i + 3] = data[i + 3];
        }
    }
    return dst;
}

/**
 * Sobel/Prewitt Edge Detect — preserves full input dimensions cleanly.
 */
export function effectEdgeDetect(src, kV = 2) {
    const { width, height } = src;
    const dst = createBuffer(width, height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const c = getPixelWithBorder(src, x, y);
            const idx = (y * width + x) * 4;
            if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
                dst.data[idx] = 0; dst.data[idx + 1] = 0; dst.data[idx + 2] = 0; dst.data[idx + 3] = c.a;
                continue;
            }
            const tl = getPixelWithBorder(src, x - 1, y - 1);
            const tc = getPixelWithBorder(src, x, y - 1);
            const tr = getPixelWithBorder(src, x + 1, y - 1);
            const ml = getPixelWithBorder(src, x - 1, y);
            const mr = getPixelWithBorder(src, x + 1, y);
            const bl = getPixelWithBorder(src, x - 1, y + 1);
            const bc = getPixelWithBorder(src, x, y + 1);
            const br = getPixelWithBorder(src, x + 1, y + 1);

            const d1r = -tl.r - kV * tc.r - tr.r + bl.r + kV * bc.r + br.r;
            const d2r = -tl.r - kV * ml.r - bl.r + tr.r + kV * mr.r + br.r;
            const d1g = -tl.g - kV * tc.g - tr.g + bl.g + kV * bc.g + br.g;
            const d2g = -tl.g - kV * ml.g - bl.g + tr.g + kV * mr.g + br.g;
            const d1b = -tl.b - kV * tc.b - tr.b + bl.b + kV * bc.b + br.b;
            const d2b = -tl.b - kV * ml.b - bl.b + tr.b + kV * mr.b + br.b;

            dst.data[idx] = clampByte(Math.abs(d1r) + Math.abs(d2r));
            dst.data[idx + 1] = clampByte(Math.abs(d1g) + Math.abs(d2g));
            dst.data[idx + 2] = clampByte(Math.abs(d1b) + Math.abs(d2b));
            dst.data[idx + 3] = c.a;
        }
    }
    return dst;
}

export function effectBlur(src, radius = 1) {
    const { width, height } = src;
    const m = Math.max(1, Math.floor(radius));
    const dst = createBuffer(width, height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            let sr = 0, sg = 0, sb = 0, sa = 0, count = 0;
            for (let dy = -m; dy <= m; dy++) {
                for (let dx = -m; dx <= m; dx++) {
                    const p = getPixel(src, x + dx, y + dy);
                    if (p) { sr += p.r; sg += p.g; sb += p.b; sa += p.a; count++; }
                }
            }
            const i = (y * width + x) * 4;
            dst.data[i] = count ? clampByte(sr / count) : 0;
            dst.data[i + 1] = count ? clampByte(sg / count) : 0;
            dst.data[i + 2] = count ? clampByte(sb / count) : 0;
            dst.data[i + 3] = count ? clampByte(sa / count) : 255;
        }
    }
    return dst;
}

export function effectQuantizeUniform(src, bins = 4) {
    const dst = createBuffer(src.width, src.height);
    const n = Math.max(1, Math.floor(bins));
    const binSize = 256 / n;
    const midBin = binSize / 2;
    for (let i = 0; i < src.data.length; i += 4) {
        for (let c = 0; c < 3; c++) {
            const val = src.data[i + c];
            dst.data[i + c] = clampByte(Math.floor(val / binSize) * binSize + ((val % binSize) < midBin ? 0 : binSize));
        }
        dst.data[i + 3] = src.data[i + 3];
    }
    return dst;
}

export function effectPixelate(src, blockSize = 8) {
    const { width, height } = src;
    const n = Math.max(1, Math.floor(blockSize));
    const dst = createBuffer(width, height);
    for (let y = 0; y < height; y += n) {
        for (let x = 0; x < width; x += n) {
            let sr = 0, sg = 0, sb = 0, sa = 0, count = 0;
            for (let dy = 0; dy < n; dy++) {
                for (let dx = 0; dx < n; dx++) {
                    const p = getPixel(src, x + dx, y + dy);
                    if (p) { sr += p.r; sg += p.g; sb += p.b; sa += p.a; count++; }
                }
            }
            const ar = count ? clampByte(sr / count) : 0;
            const ag = count ? clampByte(sg / count) : 0;
            const ab = count ? clampByte(sb / count) : 0;
            const aa = count ? clampByte(sa / count) : 255;
            for (let dy = 0; dy < n; dy++) {
                for (let dx = 0; dx < n; dx++) {
                    if (x + dx < width && y + dy < height) {
                        setPixel(dst, x + dx, y + dy, ar, ag, ab, aa);
                    }
                }
            }
        }
    }
    return dst;
}

export function effectRotateClockwise(src) {
    const { width: sw, height: sh, data: sData } = src;
    const dst = createBuffer(sh, sw);
    const dw = dst.width;
    for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
            const si = (y * sw + x) * 4;
            const dx = sh - 1 - y;
            const dy = x;
            const di = (dy * dw + dx) * 4;
            dst.data[di] = sData[si];
            dst.data[di + 1] = sData[si + 1];
            dst.data[di + 2] = sData[si + 2];
            dst.data[di + 3] = sData[si + 3];
        }
    }
    return dst;
}

export function effectFlipHorizontal(src) {
    const { width: w, height: h, data: sData } = src;
    const dst = createBuffer(w, h);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const si = (y * w + x) * 4;
            const di = (y * w + (w - 1 - x)) * 4;
            dst.data[di] = sData[si];
            dst.data[di + 1] = sData[si + 1];
            dst.data[di + 2] = sData[si + 2];
            dst.data[di + 3] = sData[si + 3];
        }
    }
    return dst;
}

export function effectFlipVertical(src) {
    const { width: w, height: h, data: sData } = src;
    const dst = createBuffer(w, h);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const si = (y * w + x) * 4;
            const di = ((h - 1 - y) * w + x) * 4;
            dst.data[di] = sData[si];
            dst.data[di + 1] = sData[si + 1];
            dst.data[di + 2] = sData[si + 2];
            dst.data[di + 3] = sData[si + 3];
        }
    }
    return dst;
}

export function effectDarkenEdge(src, factor = 2) {
    const n = Math.max(1, factor);
    const edge = effectEdgeDetect(src, n);
    const dst = createBuffer(src.width, src.height);
    for (let i = 0; i < src.data.length; i += 4) {
        dst.data[i] = clampByte(src.data[i] - edge.data[i] / n);
        dst.data[i + 1] = clampByte(src.data[i + 1] - edge.data[i + 1] / n);
        dst.data[i + 2] = clampByte(src.data[i + 2] - edge.data[i + 2] / n);
        dst.data[i + 3] = src.data[i + 3];
    }
    return dst;
}

export function effectLightenEdge(src, factor = 2) {
    const n = Math.max(1, factor);
    const edge = effectEdgeDetect(src, n);
    const dst = createBuffer(src.width, src.height);
    for (let i = 0; i < src.data.length; i += 4) {
        dst.data[i] = clampByte(src.data[i] + edge.data[i] / n);
        dst.data[i + 1] = clampByte(src.data[i + 1] + edge.data[i + 1] / n);
        dst.data[i + 2] = clampByte(src.data[i + 2] + edge.data[i + 2] / n);
        dst.data[i + 3] = src.data[i + 3];
    }
    return dst;
}

export function effectEmboss(src, baseR = 50, baseG = 50, baseB = 50, direction = 1) {
    const { width, height } = src;
    const dst = createBuffer(width, height);
    const bR = clampByte(baseR * 2.55);
    const bG = clampByte(baseG * 2.55);
    const bB = clampByte(baseB * 2.55);
    const dirs = {
        1: [-1, -1], 2: [0, -1], 3: [1, -1], 4: [1, 0],
        5: [1, 1], 6: [0, 1], 7: [-1, 1], 8: [-1, 0],
    };
    const [dx, dy] = dirs[direction] || [-1, -1];
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const p1 = getPixelWithBorder(src, x, y);
            const p2 = getPixelWithBorder(src, x + dx, y + dy);
            let diff = p1.r - p2.r;
            if (Math.abs(p1.g - p2.g) > Math.abs(diff)) diff = p1.g - p2.g;
            if (Math.abs(p1.b - p2.b) > Math.abs(diff)) diff = p1.b - p2.b;
            const i = (y * width + x) * 4;
            dst.data[i] = clampByte(bR + diff);
            dst.data[i + 1] = clampByte(bG + diff);
            dst.data[i + 2] = clampByte(bB + diff);
            dst.data[i + 3] = p1.a;
        }
    }
    return dst;
}

export function effectSketch(src, method = 1, density = 16, rng = Math.random) {
    const { width, height } = src;
    const dst = createBuffer(width, height);
    const lineLength = Math.min(32, Math.max(4, Math.min(width, height)));
    const numLines = Math.max(1, Math.floor((width * height) / (density > 0 ? density : 16)));
    for (let i = 0; i < numLines; i++) {
        const x1 = rng() * width;
        const y1 = rng() * height;
        let x2, y2;
        if (method === 1) {
            const a = rng() * 30 * (Math.PI / 180);
            x2 = x1 + Math.cos(a) * lineLength;
            y2 = y1 + Math.sin(a) * lineLength;
        } else if (method === 2) {
            x2 = x1 + rng() * lineLength + 1;
            y2 = y1 + rng() * lineLength + 1;
        } else if (i % 2 === 0) {
            x2 = x1 + rng() * lineLength + 1;
            y2 = y1;
        } else {
            x2 = x1;
            y2 = y1 + rng() * lineLength + 1;
        }
        x2 = Math.min(width - 1, Math.max(0, x2));
        y2 = Math.min(height - 1, Math.max(0, y2));
        let sr = 0, sg = 0, sb = 0, sa = 0, c = 0;
        const st = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
        if (st > 0) {
            for (let j = 0; j <= st; j++) {
                const t = j / st;
                const p = getPixel(src, x1 + t * (x2 - x1), y1 + t * (y2 - y1));
                if (p) { sr += p.r; sg += p.g; sb += p.b; sa += p.a; c++; }
            }
        } else {
            const p = getPixel(src, x1, y1);
            if (p) { sr = p.r; sg = p.g; sb = p.b; sa = p.a; c = 1; }
        }
        if (c > 0) {
            plotLine(dst, x1, y1, x2, y2, { r: clampByte(sr / c), g: clampByte(sg / c), b: clampByte(sb / c), a: clampByte(sa / c) }, 1, false);
        }
    }
    return dst;
}

export function effectPaint(src, density = 10, rng = Math.random) {
    const { width, height } = src;
    const dst = createBuffer(width, height);
    const circleRadius = Math.max(2, Math.min(16, Math.floor(Math.min(width, height) / 4)));
    const numCircles = Math.max(1, Math.floor((width * height) / (density > 0 ? density * 10 : 160)));
    for (let i = 0; i < numCircles; i++) {
        const cx = rng() * Math.max(1, width - circleRadius * 2) + Math.min(circleRadius, width / 2);
        const cy = rng() * Math.max(1, height - circleRadius * 2) + Math.min(circleRadius, height / 2);
        let sr = 0, sg = 0, sb = 0, sa = 0, c = 0;
        for (let y = Math.floor(cy - circleRadius / 2); y <= Math.floor(cy + circleRadius / 2); y++) {
            for (let x = Math.floor(cx - circleRadius / 2); x <= Math.floor(cx + circleRadius / 2); x++) {
                const p = getPixel(src, x, y);
                if (p) { sr += p.r; sg += p.g; sb += p.b; sa += p.a; c++; }
            }
        }
        if (c > 0) {
            drawCircleOnBuffer(dst, cx, cy, circleRadius, { r: clampByte(sr / c), g: clampByte(sg / c), b: clampByte(sb / c), a: clampByte(sa / c) });
        }
    }
    return dst;
}

export function effectColorDistance(src) {
    const dst = createBuffer(src.width, src.height);
    for (let i = 0; i < src.data.length; i += 4) {
        const r = src.data[i], g = src.data[i + 1], b = src.data[i + 2];
        const d1 = r - g, d2 = r - b, d3 = g - b;
        const dv = clampByte(Math.sqrt(d1 * d1 + d2 * d2 + d3 * d3));
        dst.data[i] = dv; dst.data[i + 1] = dv; dst.data[i + 2] = dv; dst.data[i + 3] = src.data[i + 3];
    }
    return dst;
}

export function effectQuantizeLocal(src, blocks = 4) {
    const { width, height, data } = src;
    const dst = createBuffer(width, height);
    const n = Math.max(1, Math.floor(blocks));
    const blockW = Math.ceil(width / n);
    const blockH = Math.ceil(height / n);
    const avgColors = [];
    for (let by = 0; by < n; by++) {
        for (let bx = 0; bx < n; bx++) {
            let sr = 0, sg = 0, sb = 0, sa = 0, c = 0;
            const sx = bx * blockW, sy = by * blockH;
            for (let y = sy; y < Math.min(sy + blockH, height); y++) {
                for (let x = sx; x < Math.min(sx + blockW, width); x++) {
                    const i = (y * width + x) * 4;
                    sr += data[i]; sg += data[i + 1]; sb += data[i + 2]; sa += data[i + 3]; c++;
                }
            }
            if (c > 0) avgColors.push({ r: sr / c, g: sg / c, b: sb / c, a: sa / c });
        }
    }
    if (avgColors.length === 0) avgColors.push({ r: 0, g: 0, b: 0, a: 255 });
    for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        let bd = Infinity, bc = avgColors[0];
        for (const ac of avgColors) {
            const dr = r - ac.r, dg = g - ac.g, db = b - ac.b;
            const d = dr * dr + dg * dg + db * db;
            if (d < bd) { bd = d; bc = ac; }
        }
        dst.data[i] = clampByte(bc.r);
        dst.data[i + 1] = clampByte(bc.g);
        dst.data[i + 2] = clampByte(bc.b);
        dst.data[i + 3] = data[i + 3];
    }
    return dst;
}

export function effectNoiseSwap(src, displacement = 2, rng = Math.random) {
    const dst = cloneBuffer(src);
    const { width, height, data } = dst;
    const n = Math.max(1, Math.floor(displacement));
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const x1 = x + Math.floor(rng() * (2 * n + 1)) - n;
            const y1 = y + Math.floor(rng() * (2 * n + 1)) - n;
            if (x1 >= 0 && x1 < width && y1 >= 0 && y1 < height) {
                const id1 = (y * width + x) * 4;
                const id2 = (y1 * width + x1) * 4;
                for (let c = 0; c < 4; c++) {
                    const t = data[id1 + c];
                    data[id1 + c] = data[id2 + c];
                    data[id2 + c] = t;
                }
            }
        }
    }
    return dst;
}

export function effectMosaic(src, tileSize = 16, rng = Math.random) {
    const { width, height } = src;
    const dst = createBuffer(width, height, '#FFFFFF');
    const n = Math.max(2, Math.floor(tileSize));
    const numTilesY = Math.max(2, Math.floor(height / n) + 1);
    const numTilesX = Math.max(2, Math.floor(width / n) + 1);
    const tileH = height / (numTilesY - 1);
    const tileW = width / (numTilesX - 1);
    const gridPoints = [];
    for (let r = 0; r < numTilesY; r++) {
        for (let c = 0; c < numTilesX; c++) {
            gridPoints.push({ x: Math.min(width - 1, c * tileW), y: Math.min(height - 1, r * tileH) });
        }
    }
    const p = n * 0.4;
    for (let r = 1; r < numTilesY - 1; r++) {
        for (let c = 1; c < numTilesX - 1; c++) {
            const id = r * numTilesX + c;
            gridPoints[id].x = Math.max(0, Math.min(width - 1, gridPoints[id].x + rng() * p - p / 2));
            gridPoints[id].y = Math.max(0, Math.min(height - 1, gridPoints[id].y + rng() * p - p / 2));
        }
    }
    const lc = { r: 0, g: 0, b: 0, a: 255 };
    for (let r = 0; r < numTilesY - 1; r++) {
        for (let c = 0; c < numTilesX - 1; c++) {
            const p1 = gridPoints[r * numTilesX + c];
            const p2 = gridPoints[r * numTilesX + c + 1];
            const p3 = gridPoints[(r + 1) * numTilesX + c];
            const p4 = gridPoints[(r + 1) * numTilesX + c + 1];
            const minX = Math.floor(Math.min(p1.x, p2.x, p3.x, p4.x));
            const maxX = Math.ceil(Math.max(p1.x, p2.x, p3.x, p4.x));
            const minY = Math.floor(Math.min(p1.y, p2.y, p3.y, p4.y));
            const maxY = Math.ceil(Math.max(p1.y, p2.y, p3.y, p4.y));
            let sr = 0, sg = 0, sb = 0, sa = 0, cnt = 0;
            for (let y = minY; y <= maxY; y++) {
                for (let x = minX; x <= maxX; x++) {
                    if (isPointInTriangle(x, y, p1.x, p1.y, p2.x, p2.y, p4.x, p4.y) ||
                        isPointInTriangle(x, y, p1.x, p1.y, p3.x, p3.y, p4.x, p4.y)) {
                        const pix = getPixel(src, x, y);
                        if (pix) { sr += pix.r; sg += pix.g; sb += pix.b; sa += pix.a; cnt++; }
                    }
                }
            }
            const ac = cnt > 0 ? { r: clampByte(sr / cnt), g: clampByte(sg / cnt), b: clampByte(sb / cnt), a: clampByte(sa / cnt) } : { r: 0, g: 0, b: 0, a: 255 };
            for (let y = minY; y <= maxY; y++) {
                for (let x = minX; x <= maxX; x++) {
                    if (isPointInTriangle(x, y, p1.x, p1.y, p2.x, p2.y, p4.x, p4.y) ||
                        isPointInTriangle(x, y, p1.x, p1.y, p3.x, p3.y, p4.x, p4.y)) {
                        setPixel(dst, x, y, ac.r, ac.g, ac.b, ac.a);
                    }
                }
            }
            plotLine(dst, p1.x, p1.y, p2.x, p2.y, lc, 1, false);
            plotLine(dst, p2.x, p2.y, p4.x, p4.y, lc, 1, false);
            plotLine(dst, p4.x, p4.y, p3.x, p3.y, lc, 1, false);
            plotLine(dst, p3.x, p3.y, p1.x, p1.y, lc, 1, false);
        }
    }
    return dst;
}

export const EFFECT_DEFINITIONS = [
    {
        id: 'sobelEffect', name: 'Sobel Edge Trace', params: [],
        apply: (buf) => effectSobelEdgeTrace(buf),
    },
    {
        id: 'grayscaleEffectWeighted', name: 'Grayscale (Weighted)',
        params: [
            { name: 'Red %', id: 'grayscaleRedPct', type: 'range', min: 0, max: 100, value: 29.9, step: 0.1 },
            { name: 'Green %', id: 'grayscaleGreenPct', type: 'range', min: 0, max: 100, value: 58.7, step: 0.1 },
            { name: 'Blue %', id: 'grayscaleBluePct', type: 'range', min: 0, max: 100, value: 11.4, step: 0.1 },
        ],
        apply: (buf, [rP = 29.9, gP = 58.7, bP = 11.4] = []) => effectGrayscale(buf, rP, gP, bP),
    },
    {
        id: 'invertEffectSimple', name: 'Invert Colors (Simple)', params: [],
        apply: (buf) => effectInvert(buf),
    },
    {
        id: 'reverseEffect', name: 'Reverse (Channel Min/Max Invert)', params: [],
        apply: (buf) => effectReverse(buf),
    },
    {
        id: 'brightnessEffectRGB', name: 'Brightness (RGB Factors)',
        params: [
            { name: 'Red (0-100, 50=none)', id: 'brightnessRed', type: 'range', min: 0, max: 100, value: 50, step: 1 },
            { name: 'Green (0-100, 50=none)', id: 'brightnessGreen', type: 'range', min: 0, max: 100, value: 50, step: 1 },
            { name: 'Blue (0-100, 50=none)', id: 'brightnessBlue', type: 'range', min: 0, max: 100, value: 50, step: 1 },
        ],
        apply: (buf, [bR = 50, bG = 50, bB = 50] = []) => effectBrightness(buf, bR, bG, bB),
    },
    {
        id: 'contrastEffect', name: 'Contrast',
        params: [{ name: 'Level', id: 'contrastLevel', type: 'range', min: -100, max: 100, value: 0, step: 1 }],
        apply: (buf, [amount = 0] = []) => effectContrast(buf, amount),
    },
    {
        id: 'sepiaEffect', name: 'Sepia', params: [],
        apply: (buf) => effectSepia(buf),
    },
    {
        id: 'globalThresholdEffect', name: 'Global Threshold',
        params: [
            { name: 'Red Thresh. %', id: 'globalThreshRed', type: 'range', min: 0, max: 100, value: 50, step: 1 },
            { name: 'Green Thresh. %', id: 'globalThreshGreen', type: 'range', min: 0, max: 100, value: 50, step: 1 },
            { name: 'Blue Thresh. %', id: 'globalThreshBlue', type: 'range', min: 0, max: 100, value: 50, step: 1 },
        ],
        apply: (buf, [tR = 50, tG = 50, tB = 50] = []) => effectGlobalThreshold(buf, tR, tG, tB),
    },
    {
        id: 'localThresholdEffect', name: 'Local Threshold',
        params: [
            { name: 'Red Factor %', id: 'localThreshRed', type: 'range', min: 0, max: 100, value: 10, step: 1 },
            { name: 'Green Factor %', id: 'localThreshGreen', type: 'range', min: 0, max: 100, value: 10, step: 1 },
            { name: 'Blue Factor %', id: 'localThreshBlue', type: 'range', min: 0, max: 100, value: 10, step: 1 },
            { name: 'Radius (m)', id: 'localThreshRadius', type: 'range', min: 1, max: 10, value: 3, step: 1 },
        ],
        apply: (buf, [tR = 10, tG = 10, tB = 10, m = 3] = []) => effectLocalThreshold(buf, tR, tG, tB, m),
    },
    {
        id: 'edgeDetectAdvancedEffect', name: 'Edge Detect (Sobel/Prewitt)',
        params: [{ name: 'Kernel (1:Prewitt, 2:Sobel)', id: 'edgeDetectKernel', type: 'range', min: 1, max: 2, value: 2, step: 1 }],
        apply: (buf, [kV = 2] = []) => effectEdgeDetect(buf, kV),
    },
    {
        id: 'blurBoxEffect', name: 'Blur (Box)',
        params: [{ name: 'Radius', id: 'blurRadius', type: 'range', min: 1, max: 10, value: 1, step: 1 }],
        apply: (buf, [m = 1] = []) => effectBlur(buf, m),
    },
    {
        id: 'quantizeUniformEffect', name: 'Quantize Uniform',
        params: [{ name: 'Bins per Channel', id: 'quantizeBins', type: 'range', min: 1, max: 16, value: 4, step: 1 }],
        apply: (buf, [n = 4] = []) => effectQuantizeUniform(buf, n),
    },
    {
        id: 'pixelateEffect', name: 'Pixelate',
        params: [{ name: 'Block Size', id: 'pixelateBlockSize', type: 'range', min: 2, max: 32, value: 8, step: 1 }],
        apply: (buf, [n = 8] = []) => effectPixelate(buf, n),
    },
    {
        id: 'rotateClockwiseEffect', name: 'Rotate 90° Clockwise', params: [], resizesCanvas: true,
        apply: (buf) => effectRotateClockwise(buf),
    },
    {
        id: 'flipHorizontalEffect', name: 'Flip Horizontal', params: [],
        apply: (buf) => effectFlipHorizontal(buf),
    },
    {
        id: 'flipVerticalEffect', name: 'Flip Vertical', params: [],
        apply: (buf) => effectFlipVertical(buf),
    },
    {
        id: 'darkenEdgeEffect', name: 'Darken (Edge-Based)',
        params: [{ name: 'Factor/Kernel', id: 'darkenFactor', type: 'range', min: 1, max: 5, value: 2, step: 1 }],
        apply: (buf, [n = 2] = []) => effectDarkenEdge(buf, n),
    },
    {
        id: 'lightenEdgeEffect', name: 'Lighten (Edge-Based)',
        params: [{ name: 'Factor/Kernel', id: 'lightenFactor', type: 'range', min: 1, max: 5, value: 2, step: 1 }],
        apply: (buf, [n = 2] = []) => effectLightenEdge(buf, n),
    },
    {
        id: 'embossEffect', name: 'Emboss',
        params: [
            { name: 'Base Red %', id: 'embossBaseR', type: 'range', min: 0, max: 100, value: 50, step: 1 },
            { name: 'Base Green %', id: 'embossBaseG', type: 'range', min: 0, max: 100, value: 50, step: 1 },
            { name: 'Base Blue %', id: 'embossBaseB', type: 'range', min: 0, max: 100, value: 50, step: 1 },
            {
                name: 'Direction', id: 'embossDirection', type: 'select',
                options: [
                    { value: 1, text: 'NW' }, { value: 2, text: 'N' }, { value: 3, text: 'NE' }, { value: 4, text: 'E' },
                    { value: 5, text: 'SE' }, { value: 6, text: 'S' }, { value: 7, text: 'SW' }, { value: 8, text: 'W' },
                ],
                value: 1,
            },
        ],
        apply: (buf, [bR = 50, bG = 50, bB = 50, dir = 1] = []) => effectEmboss(buf, bR, bG, bB, dir),
    },
    {
        id: 'sketchEffect', name: 'Sketch',
        params: [
            {
                name: 'Method', id: 'sketchMethod', type: 'select',
                options: [{ value: 1, text: 'Angled' }, { value: 2, text: 'Random Rect' }, { value: 3, text: 'Crosshatch' }],
                value: 1,
            },
            { name: 'Density', id: 'sketchDensity', type: 'range', min: 2, max: 32, value: 16, step: 1 },
        ],
        apply: (buf, [method = 1, density = 16] = [], rng = Math.random) => effectSketch(buf, method, density, rng),
    },
    {
        id: 'paintEffect', name: 'Paint (Impressionist)',
        params: [{ name: 'Density', id: 'paintDensity', type: 'range', min: 2, max: 32, value: 10, step: 1 }],
        apply: (buf, [density = 10] = [], rng = Math.random) => effectPaint(buf, density, rng),
    },
    {
        id: 'distanceEffect', name: 'Color Distance Metric', params: [],
        apply: (buf) => effectColorDistance(buf),
    },
    {
        id: 'quantizeLocalEffect', name: 'Quantize Local (Block Avg)',
        params: [{ name: 'Blocks per Row/Col', id: 'quantizeLocalBlocks', type: 'range', min: 2, max: 16, value: 4, step: 1 }],
        apply: (buf, [n = 4] = []) => effectQuantizeLocal(buf, n),
    },
    {
        id: 'noiseEffect', name: 'Noise (Pixel Swap)',
        params: [{ name: 'Displacement', id: 'noiseDisplacement', type: 'range', min: 1, max: 10, value: 2, step: 1 }],
        apply: (buf, [n = 2] = [], rng = Math.random) => effectNoiseSwap(buf, n, rng),
    },
    {
        id: 'mosaicEffect', name: 'Mosaic',
        params: [{ name: 'Tile Size Approx.', id: 'mosaicTileSize', type: 'range', min: 8, max: 64, value: 16, step: 1 }],
        apply: (buf, [n = 16] = [], rng = Math.random) => effectMosaic(buf, n, rng),
    },
];

export function getEffectDefinition(effectId) {
    return EFFECT_DEFINITIONS.find(e => e.id === effectId) || null;
}

export function applyEffect(buf, effectId, params = [], rng = Math.random) {
    const def = getEffectDefinition(effectId);
    if (!def) throw new Error(`Unknown effect: ${effectId}`);
    return def.apply(buf, params, rng);
}

export function applyEffectToRegion(buf, region, effectId, params = [], rng = Math.random) {
    const def = getEffectDefinition(effectId);
    if (!def) throw new Error(`Unknown effect: ${effectId}`);
    if (def.resizesCanvas || !region) {
        return def.apply(buf, params, rng);
    }
    const sub = cropBuffer(buf, region.x, region.y, region.width, region.height);
    const processed = def.apply(sub, params, rng);
    const out = cloneBuffer(buf);
    blitBuffer(out, processed, Math.round(region.x), Math.round(region.y), false);
    return out;
}

// ---------------------------------------------------------------------------
// Undo / Redo History Stack (preserves width, height, and pixel data)
// ---------------------------------------------------------------------------

export class HistoryStack {
    constructor(maxEntries = 40) {
        this.maxEntries = Math.max(2, maxEntries);
        this.undoStack = [];
        this.redoStack = [];
    }

    push(buf) {
        this.redoStack = [];
        if (this.undoStack.length >= this.maxEntries) {
            this.undoStack.shift();
        }
        this.undoStack.push(cloneBuffer(buf));
    }

    canUndo() {
        return this.undoStack.length > 1;
    }

    canRedo() {
        return this.redoStack.length > 0;
    }

    current() {
        if (this.undoStack.length === 0) return null;
        return cloneBuffer(this.undoStack[this.undoStack.length - 1]);
    }

    undo() {
        if (!this.canUndo()) return null;
        const popped = this.undoStack.pop();
        this.redoStack.push(popped);
        return cloneBuffer(this.undoStack[this.undoStack.length - 1]);
    }

    redo() {
        if (!this.canRedo()) return null;
        const restored = this.redoStack.pop();
        if (this.undoStack.length >= this.maxEntries) {
            this.undoStack.shift();
        }
        this.undoStack.push(restored);
        return cloneBuffer(restored);
    }

    reset(initialBuf = null) {
        this.undoStack = [];
        this.redoStack = [];
        if (initialBuf) this.push(initialBuf);
    }
}

// ---------------------------------------------------------------------------
// GIF89a Static & Animated Encoder / Decoder (Fixed BSWGIF v2)
// ---------------------------------------------------------------------------

function writeWord(arr, value) {
    arr.push(value & 0xff, (value >> 8) & 0xff);
}

function writeString(arr, str) {
    for (let i = 0; i < str.length; i++) arr.push(str.charCodeAt(i) & 0xff);
}

export class LZWEncoder {
    constructor(indexedPixels, minCodeSize) {
        this.indexedPixels = indexedPixels;
        this.minCodeSize = Math.max(2, minCodeSize); // GIF89a spec: minimum code size >= 2
        this.MAXBITS = 12;
        this.HSIZE = 5003;
        this.htab = new Int32Array(this.HSIZE);
        this.codetab = new Int32Array(this.HSIZE);
        this.curAccum = 0;
        this.curBits = 0;
        this.accum = new Uint8Array(256);
        this.accumCount = 0;
        this.pixelIdx = 0;
        this.masks = [
            0x0000, 0x0001, 0x0003, 0x0007, 0x000f,
            0x001f, 0x003f, 0x007f, 0x00ff,
            0x01ff, 0x03ff, 0x07ff, 0x0fff,
            0x1fff, 0x3fff, 0x7fff, 0xffff,
        ];
        this.maxmaxcode = 1 << this.MAXBITS;
    }

    getNextPixel() {
        if (this.pixelIdx >= this.indexedPixels.length) return -1;
        return this.indexedPixels[this.pixelIdx++] & 0xff;
    }

    charOut(c, outs) {
        this.accum[this.accumCount++] = c;
        if (this.accumCount >= 254) this.flushChar(outs);
    }

    flushChar(outs) {
        if (this.accumCount > 0) {
            outs.push(this.accumCount);
            for (let i = 0; i < this.accumCount; i++) outs.push(this.accum[i]);
            this.accumCount = 0;
        }
    }

    clHash() {
        this.htab.fill(-1);
    }

    clBlock(outs) {
        this.clHash();
        this.freeEnt = this.ClearCode + 2;
        this.clearFlg = true;
        this.output(this.ClearCode, outs);
    }

    output(code, outs) {
        this.curAccum &= this.masks[this.curBits];
        if (this.curBits > 0) this.curAccum |= code << this.curBits;
        else this.curAccum = code;
        this.curBits += this.nBits;

        while (this.curBits >= 8) {
            this.charOut(this.curAccum & 0xff, outs);
            this.curAccum >>= 8;
            this.curBits -= 8;
        }

        if (this.freeEnt > this.maxcode || this.clearFlg) {
            if (this.clearFlg) {
                this.nBits = this.gInitBits;
                this.maxcode = (1 << this.nBits) - 1;
                this.clearFlg = false;
            } else {
                this.nBits++;
                this.maxcode = this.nBits === this.MAXBITS ? this.maxmaxcode : (1 << this.nBits) - 1;
            }
        }

        if (code === this.EOFCode) {
            while (this.curBits > 0) {
                this.charOut(this.curAccum & 0xff, outs);
                this.curAccum >>= 8;
                this.curBits -= 8;
            }
            this.flushChar(outs);
        }
    }

    encode(outs) {
        outs.push(this.minCodeSize);
        this.curAccum = 0;
        this.curBits = 0;
        this.accumCount = 0;
        this.pixelIdx = 0;

        this.gInitBits = this.minCodeSize + 1;
        this.clearFlg = false;
        this.nBits = this.gInitBits;
        this.maxcode = (1 << this.nBits) - 1;
        this.ClearCode = 1 << this.minCodeSize;
        this.EOFCode = this.ClearCode + 1;
        this.freeEnt = this.ClearCode + 2;

        let hshift = 0;
        for (let f = this.HSIZE; f < 65536; f *= 2) hshift++;
        hshift = 8 - hshift;

        this.clHash();
        this.output(this.ClearCode, outs);

        let ent = this.getNextPixel();
        if (ent !== -1) {
            let c;
            outer: while ((c = this.getNextPixel()) !== -1) {
                const fcode = (c << this.MAXBITS) + ent;
                let i = (c << hshift) ^ ent;
                if (this.htab[i] === fcode) {
                    ent = this.codetab[i];
                    continue;
                } else if (this.htab[i] >= 0) {
                    const disp = i === 0 ? 1 : this.HSIZE - i;
                    do {
                        i -= disp;
                        if (i < 0) i += this.HSIZE;
                        if (this.htab[i] === fcode) {
                            ent = this.codetab[i];
                            continue outer;
                        }
                    } while (this.htab[i] >= 0);
                }
                this.output(ent, outs);
                ent = c;
                if (this.freeEnt < this.maxmaxcode) {
                    this.codetab[i] = this.freeEnt++;
                    this.htab[i] = fcode;
                } else {
                    this.clBlock(outs);
                }
            }
            this.output(ent, outs);
        }
        this.output(this.EOFCode, outs);
        outs.push(0x00); // Sub-block terminator
    }
}

/**
 * Fixed GIF LZW Decoder — reads directly from a flat concatenated LZW byte stream
 * (fixing bswgif.js's double-sub-block-length-header bug).
 */
export class LZWDecoder {
    constructor(minCodeSize) {
        this.minCodeSize = minCodeSize;
        this.clearCode = 1 << minCodeSize;
        this.eofCode = this.clearCode + 1;
        this.prefix = new Int32Array(4096);
        this.suffix = new Uint8Array(4096);
        this.pixelStack = new Uint8Array(4097);
    }

    decompress(lzwBytes, expectedPixels) {
        const out = new Uint8Array(expectedPixels);
        let outIdx = 0;
        let bitBuf = 0;
        let bitCount = 0;
        let byteIdx = 0;

        let codeSize = this.minCodeSize + 1;
        let codeMask = (1 << codeSize) - 1;
        let available = this.eofCode + 1;
        let oldCode = -1;
        let firstChar = 0;

        const resetTable = () => {
            codeSize = this.minCodeSize + 1;
            codeMask = (1 << codeSize) - 1;
            available = this.eofCode + 1;
            oldCode = -1;
            for (let i = 0; i < this.clearCode; i++) {
                this.prefix[i] = -1;
                this.suffix[i] = i;
            }
        };

        const readCode = () => {
            while (bitCount < codeSize) {
                if (byteIdx >= lzwBytes.length) return this.eofCode;
                bitBuf |= lzwBytes[byteIdx++] << bitCount;
                bitCount += 8;
            }
            const code = bitBuf & codeMask;
            bitBuf >>= codeSize;
            bitCount -= codeSize;
            return code;
        };

        resetTable();

        while (outIdx < expectedPixels) {
            let code = readCode();
            if (code === this.eofCode) break;
            if (code === this.clearCode) {
                resetTable();
                continue;
            }

            if (oldCode === -1) {
                if (code < this.clearCode) {
                    out[outIdx++] = code;
                    oldCode = code;
                    firstChar = code;
                }
                continue;
            }

            const inCode = code;
            let top = 0;

            if (code >= available) {
                if (code > available) break; // Malformed stream guard
                this.pixelStack[top++] = firstChar;
                code = oldCode;
            }

            while (code >= this.clearCode) {
                if (top >= this.pixelStack.length) break;
                this.pixelStack[top++] = this.suffix[code];
                code = this.prefix[code];
                if (code < 0) break;
            }

            firstChar = code & 0xff;
            this.pixelStack[top++] = firstChar;

            if (available < 4096) {
                this.prefix[available] = oldCode;
                this.suffix[available] = firstChar;
                available++;
                if (available === (1 << codeSize) && codeSize < 12) {
                    codeSize++;
                    codeMask = (1 << codeSize) - 1;
                }
            }

            oldCode = inCode;
            while (top > 0 && outIdx < expectedPixels) {
                out[outIdx++] = this.pixelStack[--top];
            }
        }
        return out;
    }
}

export function deinterlace(pixels, width, height) {
    const out = new Uint8Array(pixels.length);
    const passes = [
        { start: 0, step: 8 },
        { start: 4, step: 8 },
        { start: 2, step: 4 },
        { start: 1, step: 2 },
    ];
    let srcRow = 0;
    for (const pass of passes) {
        for (let y = pass.start; y < height; y += pass.step) {
            const srcOff = srcRow * width;
            const dstOff = y * width;
            out.set(pixels.subarray(srcOff, srcOff + width), dstOff);
            srcRow++;
        }
    }
    return out;
}

function normalizePalette(paletteHex) {
    let list = Array.isArray(paletteHex) ? paletteHex.slice(0, MAX_PALETTE_COLORS) : [];
    if (list.length === 0) list = ['#000000', '#FFFFFF'];
    const rgb = list.map(c => (typeof c === 'string' ? hexToRgba(c) : c));
    let colorDepth = 1;
    while ((1 << colorDepth) < rgb.length) colorDepth++;
    const tableSize = 1 << colorDepth;
    return { rgb, colorDepth, tableSize };
}

function quantizeBufferToIndices(buf, paletteRGB, transparentIndex) {
    const { width, height, data } = buf;
    const indexed = new Uint8Array(width * height);
    const hasTrans = transparentIndex >= 0 && transparentIndex < paletteRGB.length;
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        const a = data[i + 3];
        if (a < 128 && hasTrans) {
            indexed[p] = transparentIndex;
        } else {
            indexed[p] = findClosestPaletteIndex(
                data[i], data[i + 1], data[i + 2],
                paletteRGB,
                hasTrans ? transparentIndex : -1
            );
        }
    }
    return indexed;
}

/**
 * Encodes a single-frame static GIF89a image.
 * @param {{width:number, height:number, data:Uint8ClampedArray}} buf
 * @param {string[]} paletteHex
 * @param {number} [transparentColorIndex=-1]
 * @param {number} [delayCs=0] delay in centiseconds (1/100s)
 * @returns {Uint8Array}
 */
export function encodeGIF(buf, paletteHex, transparentColorIndex = -1, delayCs = 0) {
    return encodeAnimatedGIF(
        [{ imageData: buf, delayCs, transparentColorIndex }],
        paletteHex,
        0,
        false
    );
}

/**
 * Encodes a static or multi-frame animated GIF89a byte stream.
 * @param {Array<{imageData:{width:number,height:number,data:Uint8ClampedArray}, delayCs?:number, delayMs?:number, transparentColorIndex?:number, disposalMethod?:number, paletteHex?:string[]}>} frames
 * @param {string[]} globalPaletteHex
 * @param {number} [loopCount=0] 0 = infinite loop
 * @param {boolean} [includeNetscapeLoop=true]
 * @returns {Uint8Array}
 */
export function encodeAnimatedGIF(frames, globalPaletteHex, loopCount = 0, includeNetscapeLoop = true) {
    if (!frames || frames.length === 0) throw new Error('encodeAnimatedGIF requires at least one frame');
    const width = frames[0].imageData.width;
    const height = frames[0].imageData.height;
    const globalPal = normalizePalette(globalPaletteHex);
    const outs = [];

    // Header
    writeString(outs, 'GIF89a');

    // Logical Screen Descriptor
    writeWord(outs, width);
    writeWord(outs, height);
    const gctSizeField = globalPal.colorDepth - 1;
    const lsdPacked = 0x80 | (gctSizeField << 4) | gctSizeField;
    outs.push(lsdPacked);
    const firstTrans = frames[0].transparentColorIndex ?? -1;
    outs.push(firstTrans >= 0 && firstTrans < globalPal.tableSize ? firstTrans : 0);
    outs.push(0x00); // pixel aspect ratio

    // Global Color Table
    for (let i = 0; i < globalPal.tableSize; i++) {
        if (i < globalPal.rgb.length) {
            outs.push(globalPal.rgb[i].r, globalPal.rgb[i].g, globalPal.rgb[i].b);
        } else {
            outs.push(0, 0, 0);
        }
    }

    // Netscape 2.0 Looping Extension (for multi-frame animations)
    if (includeNetscapeLoop && frames.length > 1) {
        outs.push(0x21, 0xff, 0x0b);
        writeString(outs, 'NETSCAPE2.0');
        outs.push(0x03, 0x01);
        writeWord(outs, Math.max(0, loopCount & 0xffff));
        outs.push(0x00);
    }

    // Frames — normalize any mismatched frame dimensions against the Logical Screen Descriptor
    for (const frame of frames) {
        const rawImg = frame.imageData;
        const img =
            rawImg.width === width && rawImg.height === height
                ? rawImg
                : resizeBuffer(rawImg, width, height);
        const useLocal = Array.isArray(frame.paletteHex) && frame.paletteHex.length > 0;
        const pal = useLocal ? normalizePalette(frame.paletteHex) : globalPal;
        const transIdx = frame.transparentColorIndex !== undefined ? frame.transparentColorIndex : -1;
        const hasTrans = transIdx >= 0 && transIdx < pal.tableSize;
        const delayCs = frame.delayCs !== undefined
            ? Math.max(0, Math.round(frame.delayCs))
            : frame.delayMs !== undefined
                ? Math.max(0, Math.round(frame.delayMs / 10))
                : 0;
        const disposal = frame.disposalMethod !== undefined ? (frame.disposalMethod & 0x07) : (frames.length > 1 ? 2 : 1);

        // Graphic Control Extension
        if (hasTrans || delayCs > 0 || frames.length > 1) {
            outs.push(0x21, 0xf9, 0x04);
            let gcePacked = (disposal << 2);
            if (hasTrans) gcePacked |= 0x01;
            outs.push(gcePacked);
            writeWord(outs, delayCs);
            outs.push(hasTrans ? transIdx : 0);
            outs.push(0x00);
        }

        // Image Descriptor
        outs.push(0x2c);
        writeWord(outs, 0);
        writeWord(outs, 0);
        writeWord(outs, img.width);
        writeWord(outs, img.height);
        outs.push(useLocal ? (0x80 | (pal.colorDepth - 1)) : 0x00);

        if (useLocal) {
            for (let i = 0; i < pal.tableSize; i++) {
                if (i < pal.rgb.length) outs.push(pal.rgb[i].r, pal.rgb[i].g, pal.rgb[i].b);
                else outs.push(0, 0, 0);
            }
        }

        const indexed = quantizeBufferToIndices(img, pal.rgb, hasTrans ? transIdx : -1);
        const minCodeSize = Math.max(2, pal.colorDepth);
        const encoder = new LZWEncoder(indexed, minCodeSize);
        encoder.encode(outs);
    }

    // Trailer
    outs.push(0x3b);
    return new Uint8Array(outs);
}

/**
 * Decodes a GIF87a or GIF89a ArrayBuffer / Uint8Array into structured metadata + frames.
 */
export function decodeGIF(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 0;

    const readByte = () => {
        if (offset >= bytes.length) throw new Error('GIF decode: unexpected end of stream');
        return bytes[offset++];
    };
    const readUint16 = () => {
        if (offset + 2 > bytes.length) throw new Error('GIF decode: unexpected end of stream');
        const v = dv.getUint16(offset, true);
        offset += 2;
        return v;
    };
    const readStr = (len) => {
        let s = '';
        for (let i = 0; i < len; i++) s += String.fromCharCode(readByte());
        return s;
    };
    const readSubBlocks = () => {
        const chunks = [];
        let total = 0;
        while (offset < bytes.length) {
            const size = readByte();
            if (size === 0) break;
            if (offset + size > bytes.length) throw new Error('GIF decode: truncated sub-block');
            chunks.push(bytes.subarray(offset, offset + size));
            offset += size;
            total += size;
        }
        const merged = new Uint8Array(total);
        let pos = 0;
        for (const ch of chunks) {
            merged.set(ch, pos);
            pos += ch.length;
        }
        return merged;
    };

    const signature = readStr(3);
    const version = readStr(3);
    if (signature !== 'GIF') throw new Error('Not a GIF file');

    const width = readUint16();
    const height = readUint16();
    const lsdPacked = readByte();
    const globalColorTableFlag = (lsdPacked & 0x80) !== 0;
    const colorResolution = ((lsdPacked & 0x70) >> 4) + 1;
    const sortFlag = (lsdPacked & 0x08) !== 0;
    const globalColorTableSize = 1 << ((lsdPacked & 0x07) + 1);
    const backgroundColorIndex = readByte();
    const pixelAspectRatio = readByte();

    let globalColorTable = null;
    if (globalColorTableFlag) {
        globalColorTable = [];
        for (let i = 0; i < globalColorTableSize; i++) {
            globalColorTable.push({ r: readByte(), g: readByte(), b: readByte() });
        }
    }

    const gif = {
        header: { signature, version },
        lsd: { width, height, globalColorTableFlag, colorResolution, sortFlag, globalColorTableSize, backgroundColorIndex, pixelAspectRatio },
        globalColorTable,
        frames: [],
        loopCount: 0,
        comments: [],
    };

    let gce = null;

    while (offset < bytes.length) {
        const introducer = readByte();
        if (introducer === 0x3b) break; // Trailer
        if (introducer === 0x2c) {
            const left = readUint16();
            const top = readUint16();
            const fw = readUint16();
            const fh = readUint16();
            const idPacked = readByte();
            const localColorTableFlag = (idPacked & 0x80) !== 0;
            const interlaceFlag = (idPacked & 0x40) !== 0;
            const localSortFlag = (idPacked & 0x20) !== 0;
            const localColorTableSize = 1 << ((idPacked & 0x07) + 1);

            let localColorTable = null;
            if (localColorTableFlag) {
                localColorTable = [];
                for (let i = 0; i < localColorTableSize; i++) {
                    localColorTable.push({ r: readByte(), g: readByte(), b: readByte() });
                }
            }

            const lzwMinCodeSize = readByte();
            const lzwData = readSubBlocks();
            const decoder = new LZWDecoder(lzwMinCodeSize);
            let indexed = decoder.decompress(lzwData, fw * fh);
            if (interlaceFlag) indexed = deinterlace(indexed, fw, fh);

            gif.frames.push({
                left,
                top,
                width: fw,
                height: fh,
                localColorTableFlag,
                interlaceFlag,
                sortFlag: localSortFlag,
                localColorTableSize,
                localColorTable,
                lzwMinCodeSize,
                imageData: indexed,
                delayCs: gce ? gce.delayCs : 0,
                delayMs: gce ? gce.delayCs * 10 : 0,
                disposalMethod: gce ? gce.disposalMethod : 0,
                transparentColorFlag: gce ? gce.transparentColorFlag : false,
                transparentColorIndex: gce ? gce.transparentColorIndex : -1,
            });
            gce = null;
        } else if (introducer === 0x21) {
            const label = readByte();
            if (label === 0xf9) {
                const blockSize = readByte(); // 4
                const packed = readByte();
                const delayCs = readUint16();
                const transIdx = readByte();
                if (blockSize > 4) offset += blockSize - 4;
                readByte(); // terminator 0x00
                gce = {
                    disposalMethod: (packed >> 2) & 0x07,
                    userInputFlag: (packed & 0x02) !== 0,
                    transparentColorFlag: (packed & 0x01) !== 0,
                    delayCs,
                    transparentColorIndex: (packed & 0x01) !== 0 ? transIdx : -1,
                };
            } else if (label === 0xff) {
                const blockSize = readByte();
                const appId = readStr(Math.min(8, blockSize));
                const appAuth = readStr(Math.max(0, blockSize - 8));
                const appData = readSubBlocks();
                if (appId === 'NETSCAPE' && appAuth === '2.0' && appData.length >= 3 && appData[0] === 0x01) {
                    gif.loopCount = appData[1] | (appData[2] << 8);
                }
            } else if (label === 0xfe) {
                const raw = readSubBlocks();
                let txt = '';
                for (let i = 0; i < raw.length; i++) txt += String.fromCharCode(raw[i]);
                gif.comments.push(txt);
            } else {
                readSubBlocks();
            }
        } else {
            break;
        }
    }
    return gif;
}

/**
 * Composites decoded GIF frames into full-canvas RGBA buffers respecting disposal methods 0..3.
 */
export function composeGifFrames(decodedGif) {
    const { width, height } = decodedGif.lsd;
    const canvas = createBuffer(width, height);
    const results = [];
    let prevCanvas = null;

    for (const frame of decodedGif.frames) {
        const beforeFrame = cloneBuffer(canvas);
        const pal = frame.localColorTableFlag && frame.localColorTable
            ? frame.localColorTable
            : (decodedGif.globalColorTable || [{ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }]);

        for (let y = 0; y < frame.height; y++) {
            const dy = frame.top + y;
            if (dy < 0 || dy >= height) continue;
            for (let x = 0; x < frame.width; x++) {
                const dx = frame.left + x;
                if (dx < 0 || dx >= width) continue;
                const idx = frame.imageData[y * frame.width + x];
                if (frame.transparentColorFlag && idx === frame.transparentColorIndex) continue;
                const c = pal[idx] || { r: 0, g: 0, b: 0 };
                setPixel(canvas, dx, dy, c.r, c.g, c.b, 255);
            }
        }

        results.push({
            imageData: cloneBuffer(canvas),
            delayMs: frame.delayMs || 100,
            disposalMethod: frame.disposalMethod,
            transparentColorIndex: frame.transparentColorFlag ? frame.transparentColorIndex : -1,
            localPaletteHex: frame.localColorTableFlag && frame.localColorTable
                ? frame.localColorTable.map(c => rgbaToHex(c.r, c.g, c.b))
                : null,
        });

        // Apply post-frame disposal
        if (frame.disposalMethod === 2) {
            for (let y = 0; y < frame.height; y++) {
                for (let x = 0; x < frame.width; x++) {
                    setPixel(canvas, frame.left + x, frame.top + y, 0, 0, 0, 0);
                }
            }
        } else if (frame.disposalMethod === 3 && prevCanvas) {
            canvas.data.set(prevCanvas.data);
        } else if (frame.disposalMethod === 3) {
            canvas.data.set(beforeFrame.data);
        }
        if (frame.disposalMethod !== 3) {
            prevCanvas = cloneBuffer(canvas);
        }
    }
    return results;
}
