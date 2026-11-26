# Bernio — Technical Specification

**Bernio** is a modular, browser-based interactive SVG diagramming editor (inspired by draw.io / SuperPaint) with a pure headless JavaScript diagram engine (`bernio-engine.js`), live SVG code inspector, smart shape-to-line connectors, alignment/distribution tools, grouping, undo/redo history, SVG/JSON import-export, and built-in AI/ML architecture diagram examples.

---

## 1. Architecture & Module Map

```text
Bernio/
├── index.html              # Canonical single entry point (self-contained, no CDN deps)
├── spstyle.css             # Complete editor styling (toolbar, canvas, handles, inspector, modal)
├── bernio-engine.js        # Pure headless ES module (Node & Browser): geometry, alignment,
│                           #   path parser, SVG formatter, JSON normalizer, HistoryManager, DiagramModel
├── state.js                # Shared browser runtime state & style setters
├── dom.js                  # DOM element cache & initDomElements()
├── utils.js                # Browser SVG coordinate/CTM helpers + re-exports from bernio-engine.js
├── tools.js                # Active tool state, cursor & pointer-event mode management
├── shapes.js               # SVG shape creation, handles, connection points, group/ungroup, align/distribute
├── lines.js                # SVG connector lines, endpoints/center handles, live anchor updates
├── history.js              # Canvas snapshot undo/redo backed by HistoryManager
├── import_export.js        # SVG & JSON import/export pipelines
├── diagram-examples.js     # 6 built-in SVG diagram templates
├── main-setup.js           # Event wiring, pointer state machine, inspector, shortcuts, window.bernioApp
├── tests/
│   ├── bernio-engine.test.mjs  # Node unit test suite (node:test)
│   └── browser-smoke.mjs       # Headless Chromium CDP end-to-end smoke test
├── readme.md               # User manual
├── spec.md                 # This technical specification
├── vers.md                 # Version archaeology & drift report
└── turf/                   # Gitignored archive of pre-edit & legacy folders (bak, garbage, v1, .idea)
```

---

## 2. Dual Data Model

Bernio keeps two synchronized representations:

1. **SVG DOM (`#svgCanvas`)**:
   - Standard `<svg>` document with `<defs><marker id="arrowEnd">...</marker></defs>`.
   - Shapes are `<g class="shape draggable <type>" transform="translate(cx, cy)">` wrapping a centered visual primitive (`<rect>`, `<circle>`, `<ellipse>`, or `<path>`), an optional `<text class="svg-text-label">`, 4 `.connection-point` circles, and 4–8 `.resize-handle` circles.
   - Standalone text items are `<text class="text-shape draggable svg-text-label">`.
   - Connectors are `<line class="line connectable">` (or imported `<path class="line connectable">`) with sibling `.line-handle` (start/end), `.line-center-handle`, and optional `<text data-line-id="...">`.
   - Groups are `<g class="shape group draggable">` containing child shapes/lines/text transformed into group-local coordinates.

2. **Application Model (`state.js`)**:
   - `AppState.shapes`: `{ id, type, element, shapeEl, textEl, connections: [{ lineId, end }], textContent, children? }`.
   - `AppState.lines`: `{ id, element, textEl, centerHandleElement, startShapeId, endShapeId, startAnchor, endAnchor, textContent }`.

---

## 3. Headless Engine (`bernio-engine.js`)

`bernio-engine.js` has **zero DOM dependencies** and is imported directly by both the browser modules and Node unit tests:

- **Geometry**:
  - `rectsIntersect(r1, r2)` — AABB overlap test.
  - `lineIntersectsRect(line, rect)` — Exact segment-vs-rectangle intersection (containment + 4-edge orientation test).
  - `computeAnchorCoords(bbox, anchorType)` — `'top' | 'bottom' | 'left' | 'right' | 'center' | 'edge'`.
  - `computeClosestPointOnRect(bbox, pt)` / `computeClosestPointOnEllipse(cx, cy, rx, ry, pt)` — Snap-to-boundary + anchor classification.
- **Layout Solvers**:
  - `computeAlignmentDeltas(items, type)` — Supports `'left'`, `'center'`, `'right'`, `'top'`, `'middle'`, `'bottom'`, and `'circle'`.
  - `computeDistributionDeltas(items, axis)` — Even gap spacing along `'horizontal'` or `'vertical'` with overlap detection.
- **SVG & Serialization Utilities**:
  - `parsePathPoints(d)` — Parses SVG path commands (`M/m`, `L/l`, `H/h`, `V/v`, `Q/q`, `C/c`, `T/t`, `S/s`, `Z/z`).
  - `formatSVGMarkup(svgStr)` — Pure XML/SVG indentation pretty-printer.
  - `rgbToHex(rgb)` — Normalizes `#rgb`, `#rrggbb`, `rgb(...)`, and `rgba(...)` to lowercase `#rrggbb`.
  - `normalizeImportedJSON(rawData)` — Validates and normalizes JSON payloads (including legacy `nextLineColor` -> `lineColor` key mapping).
- **State & History**:
  - `HistoryManager(limit = 30)` — Bounded undo/redo stack preserving baseline snapshot at index `0`.
  - `DiagramModel` — Pure-JS diagram graph supporting shape/line CRUD, anchored line tracking on move, alignment/distribution, undo/redo, and JSON round-trip.

---

## 4. JSON Export Schema

```json
{
  "svgWidth": "2000",
  "svgHeight": "1500",
  "shapes": [
    {
      "id": "group_rect_...",
      "type": "rect",
      "textContent": "Service",
      "transform": "translate(200, 150)",
      "shapeElAttributes": { "x": "-60", "y": "-30", "width": "120", "height": "60", "fill": "#e0f2fe", "stroke": "#000000" },
      "connections": [{ "lineId": "line_...", "end": "start" }]
    }
  ],
  "lines": [
    {
      "id": "line_...",
      "textContent": "HTTP",
      "startShapeId": "group_rect_...",
      "startAnchor": "right",
      "endShapeId": "group_circle_...",
      "endAnchor": "left",
      "lineAttributes": { "x1": "260", "y1": "150", "x2": "400", "y2": "150", "stroke": "#000000" }
    }
  ],
  "nextColorsAndStyles": {
    "nextLineColor": "#000000",
    "nextFillColor": "#e0f2fe",
    "nextLineStyle": "solid",
    "nextArrowStyle": "none",
    "nextFontFamily": "Inter, sans-serif",
    "nextFontSize": 12,
    "nextFontColor": "#1f2937",
    "nextFontBold": false,
    "nextFontItalic": false
  }
}
```

---

## 5. Verification & Test Commands

Run from the repository root (`D:\Arlene\vibe`):

```powershell
# 1. Pure Node unit tests (geometry, alignment, path parser, history, DiagramModel, examples)
node --test Bernio/tests/bernio-engine.test.mjs

# 2. Headless Chromium CDP end-to-end smoke test (serves /Bernio/index.html via server.py)
node Bernio/tests/browser-smoke.mjs
```
