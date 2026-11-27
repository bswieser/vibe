# Pixel Genie (SuperPaint) — TODO & Done-ness Review

- **Status**: `Playable — Near-Complete (Minor Editor Edge Cases)`
- **Type**: Tool (Offline Pixel Art, Photo Genie Effects & Animated GIF89a Studio)
- **Requirements / Design Spec Needed?**: **No** — `spec.md` and `vers.md` completely define the tool's scope and all core features are implemented with zero stubs.

## Remaining Edge-Case Bugs
- [ ] **Stuck selection drag on `mouseleave` (`index.html`)**: Canvas `mouseleave` only calls `finishPointerAction(null)` when `isDrawing` is true, omitting `isDraggingSelection` and `isSelecting`. Releasing the mouse outside the canvas while dragging a selection leaves cut pixels uncommitted—bind completion on `window` `mouseup` / `mouseleave`.
- [ ] **Color-picker swatch remap floods Undo & rebuilds DOM mid-drag (`index.html`)**: Palette swatch `<input type="color">` binds `'input'` directly to `commitHistoryState()` + `populatePalette()`, flooding the 40-step undo stack and destroying the active picker while dragging. Move history commit & DOM rebuild to `'change'`.
- [ ] **`+ Frame` duplicates the active frame instead of adding a blank frame (`index.html`)**: `addNewFrame()` pushes `readLogicalBuffer()`, duplicating `duplicateCurrentFrame()` instead of creating a fresh blank/background frame.
- [ ] **Animation Mode frame history & size drift (`index.html`, `superpaint-engine.js`)**: Switching frames resets `HistoryStack` (losing undo per switch), and resizing/cropping a single frame in Animation Mode creates mismatched frame sizes against `frames[0]`'s GIF Logical Screen Descriptor. Normalize/lock dimensions across frames on resize/crop and optionally retain per-frame history.
- [ ] **GIF drag-drop MIME fallback (`index.html`)**: Add `.gif` filename extension check alongside `file.type === 'image/gif'` in `handleImageFile()`.

## What Already Works
- Fully offline zero-CDN pixel studio: all 8 drawing/selection tools, Bresenham/AA/filled shapes, Cut/Copy/Paste/Crop, zoom/pan/grid, 2–256 color palette manager, all 25 Photo Genie filters (full-canvas & selection-scoped), 40-step dimension-preserving Undo/Redo, working GIF89a static & animated encoder/decoder (disposal 0–3, `NETSCAPE2.0` loop, per-frame GCE/local palettes), PNG export with transparency, and live animation preview.
