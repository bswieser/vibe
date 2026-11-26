# SuperPaint / Pixel Genie — Version Archaeology (`vers.md`)

All legacy HTML/JS prototypes and scratch subdirectories have been archived intact under `SuperPaint/turf/` (gitignored). The canonical clean app lives at [`SuperPaint/index.html`](index.html) backed by the pure, zero-DOM engine [`SuperPaint/superpaint-engine.js`](superpaint-engine.js).

## Why `vibe.htm` Linked `sp11.htm` Instead of `sp12`–`sp17` or `mega4.htm`

Although `sp12.htm`–`sp17.htm` and `mega.htm`–`mega4.htm` were written after `sp11.htm`, `vibe.htm` stayed pinned to `sp11.htm` ("Pixel Genie") because `sp11.htm` was the **last clean, regression-free static editor** before the GIF export, palette-sizing, and multi-frame animation sprint introduced four major regressions:

1. **Duplicate DOM IDs in `sp17.htm`**: Adding `Palette Size` and `Apply Palette to Canvas` duplicated three IDs (`paletteSizeControlGroup`, `paletteSizeSelect`, `applyPaletteToCanvasBtn`) in the Palette modal HTML.
2. **Contrast Effect Crash in `mega3.htm` / `mega4.htm` (`effects2.js` regression)**: `sp10`–`mega1` loaded `effects.js` (which exported `ImageEffectsHelper.trunc` and `trunc2` and cleared selections before `darken`/`lighten`). `mega3` and `mega4` switched to `effects2.js`, which omitted `trunc` from `ImageEffectsHelper`'s return object — causing **Apply Contrast** to throw `TypeError: ImageEffectsHelper.trunc is not a function`.
3. **Broken GIF LZW Decoder in `bswgif.js` / `bswgif2.js`**: `decodeGIF()` called `dataBlockReader.readDataSubBlocks()`, which already stripped sub-block length prefixes and returned a flat LZW byte stream — then passed that flat buffer to `LZWDecoder.getCode()`, which tried to read sub-block length prefixes a *second* time, crashing decompression on every GIF. In addition, `encodeGIF()` emitted `LZW Minimum Code Size = 1` for 2-color palettes (invalid per GIF89a, which requires `>= 2`). This bug directly spawned the entire `gifdebug/` directory (May 25–30, 2025).
4. **Placeholder Animated GIF Export & Static Preview in `mega4.htm`**: Despite adding an Animation Frame Strip, `mega4.htm` only exported a single frame (`console.warn("Full animated GIF export is complex. This will export the current frame as a static GIF for now...")`), left the animation preview thumbnail static instead of playing frames, and inherited double-`saveState()` pushes across Cut/Paste/Crop/Effects plus undo failing to restore dimensions after Crop or Rotate 90°.

`SuperPaint/index.html` + `superpaint-engine.js` unifies the full `sp11` + `sp17` + `mega4` feature set while fixing **every single one** of these bugs and adding genuine multi-frame GIF89a export, live animation preview playback, non-blocking UI controls, and full automated test coverage.

---

## Complete Version History Matrix

### 1. Core `sp*` Series (May 23–24, 2025)

| File (in `turf/`) | Size / Lines | Timestamp | Key Changes & Notes |
| --- | ---: | --- | --- |
| `sp.htm` | 27 KB / 586 L | 2025-05-23 21:38 | "Simple Sprite Editor" — earliest prototype (Pencil, Eraser, Bucket, Line, Rect, Oval, Select, Zoom, Undo, PNG export, Resize). Contains a JS syntax error (`Unexpected identifier 'canvasCenter'`). |
| `sp1.htm` | 47 KB / 833 L | 2025-05-23 22:56 | "Advanced Pixel Editor" — valid syntax; adds Cut/Copy/Paste, Toggle Grid, tabbed right panel. |
| `sp3.htm` | 60 KB / 1130 L | 2025-05-24 00:05 | Adds Eyedropper, FG/BG Swap, 16-color Palette modal, Get Palette from Canvas, and inline Sobel Edge Trace. (`sp2.htm` never existed in repo.) |
| `sp4.htm` | 67 KB / 1249 L | 2025-05-24 07:58 | Adds live Pixel Info hover tooltip, improved zoom/pan and selection dragging. |
| `sp5.htm` | 67 KB / 1265 L | 2025-05-24 11:05 | Refinements to canvas pointer handling and selection bounds. |
| `test1.htm`, `test2.htm` | 68 KB / 1265 L | 2025-05-24 11:17–11:25 | Two identical 7-line scratch forks of `sp5.htm` testing drawing tweaks. |
| `sp6.htm` | 82 KB / 1476 L | 2025-05-24 12:20 | Larger inline iteration preparing for external effects engine. |
| `sp7.htm` | 74 KB / 1427 L | 2025-05-24 12:49 | Externalizes effects to `<script src="effects.js">` and builds dynamic Effects tab UI with sliders. |
| `sp8.htm` | 75 KB / 1446 L | 2025-05-24 13:12 | Points to missing `<script src="effects3.js">` (broken external ref); minor UI tweaks. |
| `sp9.htm` | 78 KB / 1529 L | 2025-05-24 13:33 | Adds Redo button + Ctrl+Z / Ctrl+Y shortcuts; still references missing `effects3.js`. |
| `sp10.htm` | 78 KB / 1526 L | 2025-05-24 13:45 | Fixes `<script src="effects.js">` reference. |
| **`sp11.htm`** | **79 KB / 1565 L** | **2025-05-24 16:31** | **Hub-linked "Pixel Genie" baseline.** Adds **Crop to Selection** (`cropCanvasToSelectionBtn`). Stable static pixel editor with all 25 Photo Genie effects via `effects.js`. |
| `sp12.htm` | 95 KB / 1900 L | 2025-05-24 18:22 | Embeds inline `BSWGIF` (`LZWEncoder` + `encodeGIF`) and adds **Export as GIF** button. |
| `sp13.htm` | 94 KB / 1895 L | 2025-05-24 18:35 | Minor cleanup of inline `BSWGIF` comments and fallback palette handling. |
| `sp14.htm` | 100 KB / 1950 L | 2025-05-24 18:48 | Fixes GIF opaque-pixel mapping around transparent key index; adds checkerboard transparency backdrop and improves undo/redo & palette extraction. |
| `sp15.htm` | 100 KB / 1983 L | 2025-05-24 22:24 | Introduces unified Bresenham `plotLineWithOperation()` for non-AA pencil, eraser, line, rect, and midpoint oval; caps eraser cursor size. |
| `sp16.htm` | 102 KB / 2036 L | 2025-05-24 22:35 | Upgrades palette to dictionary (`palettes.default`, max 256 colors), adds **Add Color** and **Remove Last** buttons. |
| `sp17.htm` | 112 KB / 2191 L | 2025-05-24 23:08 | Adds **Palette Size** dropdown (2–256) and **Apply Palette to Canvas** (nearest-color quantization). *Regression:* duplicates 3 modal DOM IDs (`paletteSizeControlGroup`, `paletteSizeSelect`, `applyPaletteToCanvasBtn`). |

### 2. Animation `mega*` Series (May 25, 2025)

| File (in `turf/`) | Size / Lines | Timestamp | Key Changes & Notes |
| --- | ---: | --- | --- |
| `mega.htm` | 126 KB / 2470 L | 2025-05-25 00:00 | Removes inline `BSWGIF`, loads `<script src="effects.js">` + `<script src="bswgif.js">`. Adds **Animation Mode**, bottom **Animation Frame Strip** (Add/Duplicate/Delete Frame, Loop Count, frame context menu for delay & global/local palette), and GIF import scaffolding. Fixes `sp17` duplicate IDs. |
| `mega1.htm` | 127 KB / 2496 L | 2025-05-25 00:23 | Wraps canvas + animation strip in `#editor-area` flex column; fixes palette swatch pointer listeners and GIF frame assembly canvas. |
| `mega3.htm` | 129 KB / 2525 L | 2025-05-25 09:04 | Replaces palette `alert()` calls with `console.warn`; improves GIF palette RGB normalization. *Regression:* switches `<script src="effects.js">` to `effects2.js`, breaking the Contrast effect. (`mega2.htm` never existed in repo.) |
| `mega4.htm` | 131 KB / 2554 L | 2025-05-25 09:15 | Only invokes GIF animation decoding when Animation Mode is already toggled on; falls back to static `<img>` display on decode errors (which always triggered due to `bswgif.js`'s LZW bug). Still leaves multi-frame GIF export as a static single-frame placeholder. |

### 3. External JS Libraries (Archived in `turf/`)

| File | Size / Lines | Role & Drift Notes |
| --- | ---: | --- |
| `effects0.js` | 47 KB / 1088 L | Early verbose standalone port of Bernie Wieser's 2010 Photo Genie filters (no `imageEffects` UI registry). |
| `effects1.js` | 8 KB / 163 L | Minimal 6-effect prototype (`Sobel`, `Grayscale`, `Invert`, `Brightness`, `Contrast`, `Sepia`) with UI `params` schema. |
| `effects2.js` | 46 KB / 790 L | Combined 25-effect `ImageEffectsHelper` + `imageEffects` array. **Bug:** forgot to expose `trunc` on `ImageEffectsHelper`, breaking Contrast; omitted `clearRect` before `darken`/`lighten`. Used by `mega3`/`mega4`. |
| `effects.js` | 45 KB / 755 L | Cleanest original effects file (`// (c) B. Wieser 2010 to 2025`); fixed `ImageEffectsHelper.trunc`/`trunc2` export and `clearRect` in `darken`/`lighten`. Used by `sp7`, `sp10`–`sp17`, `mega`, `mega1`. |
| `bswgif3.js` | 13 KB / 366 L | Earliest encoder-only GIF89a writer (`LZWEncoder` + `encodeGIF`). |
| `bswgif2.js` | 29 KB / 662 L | Added `LZWDecoder` + `decodeGIF` (with DataView offset tracking). Still contained the double-sub-block-header LZW decode bug. |
| `bswgif.js` | 28 KB / 647 L | Cleaned `dataBlockReader` byte reads in `decodeGIF`, but retained both the LZW decode sub-block bug and `minCodeSize = 1` bug on 2-color palettes. |

### 4. Scratch Subdirectories (Archived in `turf/`)

- **`turf/gifdebug/`** (May 25–30, 2025): Dedicated debugging workbench created to diagnose `bswgif.js`'s broken LZW decoder:
  - `testbswgif.htm`, `test.htm`, `test1.htm`–`test4.htm`, `t1.htm`–`t3.htm`, `bad.htm`, `bad1.htm`: Standalone GIF encoder/decoder test suites and interactive step-by-step LZW debuggers (`LZWDecoderSync`, `LZWStepperDecoder`).
  - `deinterlace.js` & `index.js`: Saved GitHub HTML pages (not raw JS!) of `matt-way/gifuct-js` for reference.
  - `lzw.js`: Raw LZW decompression snippet from `gifuct-js`.
  - `Memory.java` (1998, `(C) 1998 Octavian Micro Development Inc.`): Author's archival Java byte-buffer utility used as reference while porting the Java GIF codec to JS.
- **`turf/svgedit/`** (May 26–31, 2025): Early prototypes of **Bernio SVG Editor** (which graduated to its own top-level `Bernio/` project):
  - `badcode.htm`, `goodcode.htm`: Early SVG diagram editor drafts.
  - `ok1.htm`–`ok7.htm`, `fpe1.htm`–`fpe4.htm`, `possibly_very_busted.htm`, `wtf.txt`: Iterative SVG diagram/line-handle prototypes + IntelliJ `.idea`/`svgedit.iml` project files and `svgedit/Bernio/v1/`.
  - `die.htm`: Copy of the `BSWGIF` test page accidentally saved inside `svgedit/`.
  - `images.htm`: Standalone Tailwind conceptual diagram page ("Chapter 2 Diagrams").
- **`turf/New folder (3)/`**: Empty scratch folder.

---

## Summary of Fixes in Canonical `index.html` + `superpaint-engine.js`

- Extracted 100% of pixel-buffer ops, raster drawing, flood fill, palette management, all 25 Photo Genie effects, undo/redo history, and GIF89a codec into zero-DOM ES module [`superpaint-engine.js`](superpaint-engine.js).
- Fixed **Contrast** (`clampByte`), **Edge Detect / Darken / Lighten** (preserve full buffer dimensions cleanly without 2px shrink), and deterministic RNG injection for procedural effects (`sketch`, `paint`, `noiseSwap`, `mosaic`).
- Fixed **GIF89a LZW Decoder** (reads flat de-blocked LZW stream directly, supports interlaced GIFs via `deinterlace()` and full disposal methods 0–3 via `composeGifFrames()`).
- Fixed **GIF89a LZW Encoder** (`minCodeSize >= 2` for 2-color palettes) and implemented **full multi-frame animated GIF89a export** (`encodeAnimatedGIF` with `NETSCAPE2.0` looping extension, per-frame GCE delays, disposal methods, transparency, and optional local color tables).
- Upgraded **Flood Fill** from slow `Array.shift()` + string-key `Set` to typed-array stack + `Uint8Array` visited mask.
- Fixed **Undo/Redo** double-push bugs and restored full canvas dimensions when undoing Crop, Resize, or Rotate 90°.
- Added **Live Animation Preview Playback** (`Play`/`Pause` button in the animation strip), **Filled Rect/Oval** toggle, drag-and-drop image loading, keyboard shortcuts, and non-blocking filename/delay inputs (zero `alert()`/`prompt()`/`confirm()` calls).
