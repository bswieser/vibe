# SuperPaint / Pixel Genie — Technical Specification (`spec.md`)

## 1. Overview

**Pixel Genie (SuperPaint Studio)** is an offline-capable, zero-dependency HTML5 Canvas pixel-art, image-filter, and animated GIF editor. It merges the classic Windows Phone **Photo Genie / Pixel Genie** 25-filter library ((c) B. Wieser 2010–2025) with pixel-perfect sprite drawing tools, a 2–256 color palette manager, and a multi-frame GIF89a animation strip.

## 2. Architecture & File Layout

```text
SuperPaint/
├── index.html                    # Main browser studio UI (ES module consumer, zero CDN deps)
├── superpaint-engine.js          # Pure, zero-DOM pixel, filter, history, and GIF89a engine
├── readme.md                     # End-user manual
├── spec.md                       # This technical specification
├── vers.md                       # Detailed version archaeology & drift notes
├── tests/
│   ├── superpaint-engine.test.mjs # Node.js unit test suite (node:test)
│   └── browser-smoke.mjs          # Headless Chromium CDP smoke test
└── turf/                         # Gitignored archive of all legacy sp*, mega*, effects*, bswgif*, gifdebug/, svgedit/
```

## 3. Pure Engine Module (`superpaint-engine.js`)

All pixel operations operate on plain `{ width: number, height: number, data: Uint8ClampedArray }` buffers (fully compatible with Canvas `ImageData` and Node.js without DOM globals).

### 3.1 Core Primitives
- **Color & Buffer Helpers**: `clampByte`, `hexToRgba`, `rgbaToHex`, `createBuffer`, `cloneBuffer`, `getPixel`, `getPixelWithBorder`, `setPixel`, `colorsMatch`, `cropBuffer`, `resizeBuffer`, `blitBuffer`, `getChannelMetrics`.
- **Pixel-Perfect Raster Drawing**:
  - `plotLine(buf, x0, y0, x1, y1, color, size, isEraser)` — Bresenham line with square brush/eraser stamp.
  - `plotRect(buf, x, y, w, h, color, size, filled)` — pixel-perfect outline or filled rectangle.
  - `plotOval(buf, xc, yc, rx, ry, color, size, filled)` — midpoint ellipse outline or filled ellipse.
  - `floodFill(buf, startX, startY, fillColor, tolerance)` — iterative 4-connected fill backed by `Int32Array` stack and `Uint8Array` visited bitmask.

### 3.2 Palette Operations
- `DEFAULT_PALETTE` (16 classic EGA/VGA colors), `MAX_PALETTE_COLORS` (`256`).
- `extractPalette(buf, maxColors)` — harvests up to 256 unique opaque colors.
- `findClosestPaletteIndex(r, g, b, paletteRGB, excludeIndex)` — Euclidean RGB nearest-color match.
- `quantizeToPalette(buf, paletteHex, transparentKey)` — maps all opaque pixels to nearest palette swatch.
- `replaceColor(buf, oldHex, newHex)` — live color-index remap across canvas.
- `resizePalette(paletteHex, targetSize)` — resizes palette to 2–256 entries.

### 3.3 Image Effects Registry (`EFFECT_DEFINITIONS`, 25 Effects)
1. `sobelEffect` — Sobel Edge Trace (thresholded B&W edge trace)
2. `grayscaleEffectWeighted` — Grayscale (Weighted RGB %)
3. `invertEffectSimple` — Invert Colors (Simple `255 - c`)
4. `reverseEffect` — Reverse (Channel Min/Max Invert)
5. `brightnessEffectRGB` — Brightness (RGB Factors 0–100, 50 = neutral)
6. `contrastEffect` — Contrast (Level -100..100)
7. `sepiaEffect` — Sepia tone matrix
8. `globalThresholdEffect` — Global Threshold (per-channel normalized %)
9. `localThresholdEffect` — Local Threshold (adaptive neighborhood mean + radius)
10. `edgeDetectAdvancedEffect` — Edge Detect (Prewitt `k=1` / Sobel `k=2`, preserves full dimensions)
11. `blurBoxEffect` — Box Blur (radius 1–10)
12. `quantizeUniformEffect` — Uniform Color Quantization (bins per channel)
13. `pixelateEffect` — Block-average Pixelate
14. `rotateClockwiseEffect` — Rotate 90° Clockwise (`resizesCanvas: true`, swaps width/height)
15. `flipHorizontalEffect` — Flip Horizontal
16. `flipVerticalEffect` — Flip Vertical
17. `darkenEdgeEffect` — Edge-Based Darken (preserves full dimensions)
18. `lightenEdgeEffect` — Edge-Based Lighten (preserves full dimensions)
19. `embossEffect` — 8-direction Emboss with configurable base RGB %
20. `sketchEffect` — Procedural Sketch (Angled / Random Rect / Crosshatch, supports custom `rng`)
21. `paintEffect` — Impressionist Paint Circles (supports custom `rng`)
22. `distanceEffect` — RGB Pairwise Color Distance Metric
23. `quantizeLocalEffect` — Local Block-Average Palette Quantization
24. `noiseEffect` — Pixel-Swap Noise Displacement (supports custom `rng`)
25. `mosaicEffect` — Perturbed Quad/Triangle Mosaic with grout lines (supports custom `rng`)

Dispatchers: `getEffectDefinition(id)`, `applyEffect(buf, id, params, rng)`, `applyEffectToRegion(buf, region, id, params, rng)`.

### 3.4 Undo / Redo (`HistoryStack`)
- Stores up to `maxEntries` (default 40) deep-cloned `{ width, height, data }` snapshots.
- Methods: `push(buf)`, `undo()`, `redo()`, `canUndo()`, `canRedo()`, `current()`, `reset(buf)`.
- Restores both pixel data and canvas dimensions when undoing Crop, Resize, or Rotate 90°.

### 3.5 GIF89a Codec (Static & Animated)
- `LZWEncoder`: Variable-width 3..12-bit LZW compressor with `minCodeSize = Math.max(2, colorDepth)` and <=254-byte sub-block chunking.
- `LZWDecoder`: Variable-width 3..12-bit LZW decompressor reading flat de-blocked streams (handles Clear, EOF, KwKwK, 4096 table cap).
- `deinterlace(pixels, width, height)`: 4-pass GIF89a deinterlacer.
- `encodeGIF(buf, paletteHex, transparentColorIndex, delayCs)`: Single-frame static GIF89a.
- `encodeAnimatedGIF(frames, globalPaletteHex, loopCount, includeNetscapeLoop)`: Multi-frame GIF89a with `NETSCAPE2.0` loop extension, per-frame GCE (delay, disposal method, transparent key), and optional Local Color Tables.
- `decodeGIF(arrayBuffer)`: Full GIF87a/GIF89a binary parser.
- `composeGifFrames(decodedGif)`: Composites frames onto logical screen canvas honoring disposal methods 0, 1, 2, and 3.

## 4. Browser Studio (`index.html`)

- **Top Toolbar**: Tool selector (`Pencil`, `Eraser`, `Bucket`, `Line`, `Rect`, `Oval`, `Select`, `Pick`), FG/BG color pickers, Swap, Palette modal trigger, Undo/Redo, live status pill (`W×H | Zoom% | Frame`).
- **Canvas Viewport**: Offscreen logical canvas composited onto visible canvas with checkerboard transparency, zoom (5%–6400%), pan (middle-drag / Alt+drag), optional pixel grid (visible at >=400% zoom), SVG marching-ants selection marquee, and drag-and-drop image import.
- **Right Tabbed Panel**: `Edit`, `View`, `Stroke`, `Effects`, `Canvas`, `File`.
- **Animation Strip**: Toggleable frame timeline with `Play`/`Pause` live preview, `+ Frame`, `Duplicate`, `Delete`, Loop Count, and right-click frame menu (delay in ms, global/local palette).
- **Test Hook**: `window.__superpaint` exposes non-invasive inspection helpers for automated browser verification.

## 5. Verification & Test Commands

Run from repository root (`D:\Arlene\vibe`):

```powershell
# Pure engine unit tests (Node built-in test runner)
node --test SuperPaint/tests/superpaint-engine.test.mjs

# Headless Chromium CDP browser smoke test
node SuperPaint/tests/browser-smoke.mjs
```
