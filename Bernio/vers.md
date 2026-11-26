# Bernio — Version Archaeology & Drift Notes

This document records the complete version archaeology of `Bernio/` conducted during cleanup, tracing its evolution from its early **SuperPaint** prototype (`superpaint.htm`) through the **Bernio** modular refactor (`bernio.htm`), an abandoned June 8 rewrite (`garbage/`), and the stabilized June 10 root version that became the canonical `index.html`.

All original pre-edit files, superseded directories, IDE metadata, and stray unrelated files have been archived intact under `Bernio/turf/` (gitignored).

---

## 1. Chronological Version Table

| Era / Location (Archived Path) | Dates (2025) | Entry File | Key Files & Sizes | Status & Summary |
|---|---|---|---|---|
| **v1 / New folder** (`turf/v1/New folder/`, `turf/v1 - Copy/New folder/`) | May 28–29 | `superpaint.htm` (9,374 B) | `main-setup.js` (91,159 B), `shapes.js` (30,540 B), `lines.js` (14,023 B), `spstyle.css` (7,329 B) | Earliest modular split of the SVG editor ("SuperPaint"). Basic shapes, lines, history, no externalized examples or importer module. |
| **v1 / bak** (`turf/v1/bak/`, `turf/v1 - Copy/bak/`) | May 28–29 | `superpaint.htm` (9,374 B) | `main-setup.js` (104,907 B), `shapes.js` (30,540 B), `state.js` (4,678 B) | Expanded interaction logic in `main-setup.js` prior to May 30 refactor. |
| **v1 - Copy** (`turf/v1 - Copy/`) | May 29–30 (22:39) | `superpaint.htm` (9,371 B) | `main-setup.js` (121,708 B), `shapes.js` (39,253 B), `dom.js` (5,906 B), `utils.js` (7,296 B) | Pre-midnight May 30 snapshot. Contains HTML typo `<label ="fillColorCtrl"` (missing `for`). |
| **v1** (`turf/v1/`) | May 29–30 (23:37) | `superpaint.htm` (9,374 B) | `main-setup.js` (129,538 B), `shapes.js` (39,253 B) | Fixed `<label for="fillColorCtrl"` typo; grew `main-setup.js` with inline diagram examples and import/export handlers. |
| **bak (intermediate backups)** (`turf/bak/main-setup-1.js`, `main-setup - Copy.js`, `main-setup - Copy (2).js`, `tools-1.js`) | May 31 (22:40–23:05) | `bernio.htm` (9,367 B) | `main-setup*.js` (135–139 KB), `tools-1.js` (3,445 B), `diagram-examples.js` (15,707 B) | Renamed to `bernio.htm`. Extracted `diagram-examples.js` (6 AI/ML diagrams). `tools-1.js` added `text-tool-active` class but called unimported `updateTextControlsForSelected()`, so it was left unused. |
| **bak (June 7 stable)** (`turf/bak/`) | May 31 – Jun 7 (21:37) | `bernio.htm` (9,367 B) | `main-setup.js` (106,580 B), `import_export.js` (20,041 B), `shapes.js` (47,690 B), `lines.js` (21,203 B), `spstyle.css` (12,992 B) | Extracted `import_export.js` (Jun 1, 00:14), expanded `spstyle.css`, and fixed keyboard shortcut guard for text overlay. |
| **garbage (June 8 rewrite)** (`turf/garbage/`) | Jun 8 (07:41–23:01) | `bernio.htm` (9,888 B) | `main-setup.js` (45,041 B), `2025-06-08.js` (40,326 B), `shapes.js` (32,585 B), `lines.js` (21,731 B), `utils.js` (10,986 B), `import_export.js` (12,188 B) | Experimental rewrite adding curved Bezier lines (`lineTypeCtrl`), circular alignment (`alignInCircle`), and `lineIntersectsRect`, but severely truncated `main-setup.js` (-61 KB), `shapes.js` (-16 KB), and `import_export.js` (-8 KB), breaking grouping/multi-drag/editing. Quarantined by author into `garbage/`. |
| **Pre-edit Root** (`turf/pre-edit-root/`) | May 28 – Jun 10 (21:53) | `bernio.htm` (9,367 B) | `main-setup.js` (106,873 B), `shapes.js` (48,681 B), `state.js` (5,145 B), + identical `bak/` modules | **Winning active codebase.** Restored from Jun 7 `bak/` and patched on Jun 10 with `isDrawingLine` state flag (fixing line-drawing glitches), robust `ungroupSelectedElements()` rewrite, Data Model Philosophy documentation, and `getPointsFromPath` export. |
| **Canonical Active Release** (`Bernio/index.html`) | Cleaned | `index.html` | `bernio-engine.js` + modular ES files + self-contained `spstyle.css` + `tests/` | Canonical single entry point built from the winning Jun 10 root, salvaging good geometry/alignment features from `garbage/`, extracting pure headless `bernio-engine.js`, and fixing 14 discovered bugs. |

---

## 2. Stray, Unrelated & IDE Files Archived to `turf/`

During archaeology, several unrelated or non-runtime artifacts were discovered in `Bernio/`, `bak/`, and `garbage/`:

- **`turf/bak/sc.htm.html` & `turf/garbage/sc.htm.html`** (80,752 B, Jun 4, 2025): Stray copy of an unrelated game (*Strategic Conquest - Destination Movement*).
- **`turf/bak/e.svg` & `turf/garbage/e.svg`** (58,168 B, Jun 7, 2025): Misnamed `.svg` file — actually a plain-text Gemini conversation transcript about `tm1.htm` (a Pac-Man/Trumpman maze game).
- **`turf/bak/diagrams.htm` & `turf/garbage/diagrams.htm`** (19,667 B, May 31, 2025): Static HTML showcase *"SVG Diagrams for 'Vibing: An Everyday Guide to AI-Powered Creation'"* — the source artwork that inspired Bernio's built-in `diagram-examples.js`.
- **`turf/bak/e1.svg` & `turf/garbage/e1.svg`** (2,490 B, May 31, 2025): Standalone exported SVG of the Maze diagram (`id="diagram2"`).
- **`turf/.idea/`** & **`turf/ide-files/`** (`untitled.iml`, `v1.iml`): JetBrains WebStorm/IntelliJ project metadata files.

---

## 3. Drift Analysis & Salvaged Features

### Winning Base Selection
Root `Bernio/` (June 10, 2025) strictly superseded `bak/` (June 7) and `v1/` (May 30):
- Over `bak/`: added `isDrawingLine` / `setIsDrawingLine` in `state.js` and `main-setup.js` (fixing stray line-drawing state) and completely rewrote `ungroupSelectedElements()` in `shapes.js` to reconstruct child shape/line metadata from the DOM instead of crashing.
- Over `garbage/`: preserved all full-featured multi-drag, resize, grouping, inspector, and import/export logic that the June 8 rewrite accidentally dropped.

### Good Ideas Salvaged from `garbage/` & `bak/tools-1.js`
1. **Exact line-vs-rectangle marquee intersection** (`lineIntersectsRect` from `garbage/utils.js`) — diagonal lines are now selected accurately by marquee drag rather than by crude bounding boxes.
2. **Align in Circle** (`alignInCircle` from `garbage/shapes.js`) — arranges selected items evenly around their collective centroid; now implemented cleanly in `bernio-engine.js` (`computeAlignmentDeltas(items, 'circle')`) and exposed in the Align dropdown.
3. **Select-mode text interactivity & `text-tool-active` class** (from `garbage/tools.js` and `bak/tools-1.js`) — standalone `.text-shape` elements remain directly selectable and draggable in Select mode, while `body.text-tool-active` properly toggles the text formatting bar.

### Bugs Fixed in the Winning June 10 Root
1. **Shape misclassification on load/import/examples (`main-setup.js`)**: `initializeElementsFromSVG` previously checked `tagName === 'g'` before checking whether the `<g>` was a single-shape wrapper (`<g class="shape"><rect/><text/></g>`), causing all loaded diagram examples to be misclassified as `'group'` with `visualEl = null` and no connection points. Fixed to distinguish single-shape wrappers, multi-element groups, and bare `<rect>` elements (e.g. `mazeAnalogy`).
2. **Broken JSON line import (`import_export.js`)**: `importJSON` called an unimported `createLineElement`, omitted `addLineData`, mutated `gEl.id` without updating `AppState.shapes`, and used mismatched style keys (`nextLineColor` vs `lineColor`). All fixed via `normalizeImportedJSON()` in `bernio-engine.js`.
3. **Line label lookup (`main-setup.js`)**: `initializeElementsFromSVG` queried `el.querySelector(...)` inside `<line>` instead of `DOM.svgCanvas.querySelector(...)`.
4. **Blocking `window.prompt()` on every line draw (`main-setup.js`)**: Removed intrusive blocking prompt on line pointerup; lines are labeled non-blockingly via double-click or the Text tool.
5. **Marquee selection scroll offset (`main-setup.js`)**: Subtracted `scrollLeft`/`scrollTop` when transforming container coordinates back to SVG coordinates.
6. **Zoom-aware global bounding box (`utils.js`)**: Normalized `el.getCTM()` against `svgCanvas.getCTM()` in `getGlobalBBox`.
7. **Handle cleanup order on delete (`main-setup.js`)**: Captured `parentNode` before calling `.remove()`.
8. **History baseline undo (`history.js`)**: Delegated stack management to `HistoryManager` so Undo disables cleanly at the initial baseline snapshot instead of requiring an extra no-op undo.
9. **Text overlay blur & offline CSS (`main-setup.js`, `spstyle.css`, `index.html`)**: Fixed blur visibility check (`!classList.contains('hidden')`) and replaced external Tailwind CDN dependency with self-contained CSS in `spstyle.css`.
10. **Shortcut collisions (`main-setup.js`)**: Guarded single-key tool shortcuts (`V/T/R/C/E/L`) against modifier keys (`Ctrl/Meta/Alt`) and active form inputs.
11. **Shared arrow marker color mutation (`lines.js`, `index.html`)**: Used `fill="context-stroke"` on `#arrowEnd` marker so each line arrow matches its own stroke color without mutating other arrows.
