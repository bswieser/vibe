# Bernio SVG — TODO & Done-ness Review

- **Status**: `Playable — Needs Group/Connector Bug Fixes & Editor Polish`
- **Type**: Tool (Visio-Inspired Offline SVG Diagram Editor)
- **Requirements / Design Spec Needed?**: **No** — Scope as an offline draw.io/Visio-style SVG diagram editor is clear; remaining work is concrete bug fixes and standard editor UX.

## Critical Bugs
- [ ] **Dragging a resized group resets its scale (`main-setup.js`)**: Resizing a group writes a `matrix(a b c d e f)` transform, but single- and multi-shape drag handlers overwrite `transform` with `translate(x, y)`, snapping resized groups back to unscaled dimensions.
- [ ] **Connected lines detach when moving/resizing a group (`shapes.js`, `main-setup.js`)**: `groupSelectedElements()` removes grouped children from `AppState.shapes`, so moving/resizing a group fails `AppState.shapes.find(s => s.id === childId)` and connected lines never update.
- [ ] **Curved `<path class="line connectable">` connectors break on drag & JSON import (`main-setup.js`, `import_export.js`)**: Built-in examples (`mazeAnalogy`, `aiAgentFlow`) include `<path>` connectors, but drag/align handlers write `x1/y1/x2/y2` assuming `<line>`, and `importJSON()` recreates all connectors as `<line>`, destroying curves on round-trip.

## Missing Standard Editor UX & Cleanup
- [ ] Add a visible **New / Clear Canvas** toolbar button (with confirmation; currently only exposed on `window.bernioApp.clearCanvas()` for tests).
- [ ] Add **Copy / Paste / Duplicate** (`Ctrl+C`/`V`/`D`), `localStorage` autosave/draft recovery, optional grid/snap-to-grid, `start`/`both` arrow styles, and PNG export.
- [ ] Remove unused `parsePathPoints` import in `shapes.js` (and decide whether to unify `DiagramModel` in `bernio-engine.js` with `AppState` or keep it strictly as geometry helpers).

## What Already Works
- Rich offline zero-CDN SVG editor: Select/marquee-select, Rect/Circle/Oval/Line/Text creation, resize handles, boundary-snapping connectors, Join/Unjoin, Group/Ungroup, Z-order, 6-way + Circle Align, H/V Distribute, zoom, 30-step Undo/Redo, live editable SVG Code Inspector, 6 AI/ML templates, and SVG/JSON export & import.
