# 2D / 3D Floorplan Editor — Technical Specification

## Overview & Goals
Floorplan is a 100% offline 2D architectural layout editor and pure-Canvas 3D walkthrough viewer. It loads a preserved 41-element residential floorplan immediately out of the box, supports magnetic wall snapping, Ctrl-stretch connected wall dragging, 8-handle resizing, 90° wall+fixture rotation, connecting-joint regions, 50-step Undo/Redo, CSV takeoff / SVG / JSON exports, and an offline software 3D viewer with Orbit/Iso and first-person Camera POV modes plus clickable swinging doors.

**Architectural Boundary:**
- `floorplan-engine.js` — Pure headless ES module (zero DOM dependencies) owning `DEFAULT_ELEMENTS` (41 preserved elements), normalization, wall snapping, Ctrl-stretch wall math, 8-handle resize, 90° flip/rotation, nudge, 3D opening carving (`computeWallSegments`), 2D SVG path helpers (`getDoorSwingPath`, `getCameraConePath`), immutable undo/redo history, and JSON / CSV / SVG exporters.
- `floorplan-3d.js` — Zero-dependency pure-Canvas 2D software 3D renderer (`Floorplan3DViewer`) with near-plane Sutherland-Hodgman polygon/segment clipping, dual directional+ambient lighting, subdivided quad painter's sorting, carved wall segments, translucent window glass, Orbit/Iso and first-person Camera POV navigation, and clickable animated swinging doors.
- `index.html` — Three-pane browser editor shell (left tool strip, interactive pan/zoom SVG canvas with 3D modal overlay, right Properties & Export sidebar), `localStorage` auto-save, keyboard shortcuts, and `window.__floorplanApp`.
- `floorplan.json` — Standalone canonical copy of the 41-element floorplan matching `DEFAULT_ELEMENTS`.

---

## Core Mechanics / Architecture

### 1. Element Types, Defaults & Snapping Constants (`floorplan-engine.js`)
- **Constants:** `STORAGE_KEY = 'vibe-floorplan-v1'`, `SNAP_THRESHOLD = 20`, `MAX_HISTORY = 50`.
- **`ELEMENT_TYPES` (6):** `'wall'`, `'door'`, `'window'`, `'fireplace'`, `'region'`, `'camera'`.
- **`DOOR_TYPES` (7):** `'open'`, `'in-left'`, `'in-right'`, `'out-left'`, `'out-right'`, `'double-in'`, `'double-out'` (legacy aliases `'in' → 'in-left'`, `'out' → 'out-left'`).
- **Default Dimensions & 2D Colors (`defaultDimsForType`, `getElementColors`):**
  - `wall`: `100 × 10`, `zHeight: 96`, `elevation: 0` (`#475569` / `#1e293b`)
  - `door`: `32 × 10`, `zHeight: 80`, `elevation: 0`, `doorType: 'in-left'` (`#f59e0b` / `#b45309`)
  - `window`: `30 × 10`, `zHeight: 36`, `elevation: 36` (`#3b82f6` / `#1d4ed8`)
  - `fireplace`: `40 × 20`, `zHeight: 96`, `elevation: 0` (`#ef4444` / `#b91c1c`)
  - `region`: `100 × 100`, `zHeight: 0`, `elevation: 0`, `isJoint: true` (`rgba(167,139,250,0.2)` / `#8b5cf6`, dashed `6 4`)
  - `camera`: `16 × 16`, `zHeight: 12`, `elevation: 60`, `angle: 0`, `fov: 60` (`#10b981` / `#047857`, circular `rx = w/2`, `85 px` FOV cone)

### 2. 2D Editing Geometry (`floorplan-engine.js`)
- **Magnetic Wall Snapping (`calculateSnap`):** Applies to `door`, `window`, and `fireplace`. When center `(cx, cy)` falls within `SNAP_THRESHOLD` (`20`) of a wall's centerline along its span, auto-rotates `(w, h)` to align with the wall orientation and centers onto the wall.
- **Move & Carry (`moveElement`):**
  - Moving a `wall` carries all non-wall elements satisfying `isObjectOnWall(o, initEl, threshold)`.
  - Moving a `region` with `isJoint !== false` carries all overlapping elements (`checkOverlap(o, initEl, 0)`).
  - Holding `Ctrl` while moving a `wall` runs corner-to-corner snapping (`snapCorners`, `< 20 px` Euclidean distance) and rubber-band stretches perpendicular connected walls whose endpoints touch within `15 px` (clamping `w`/`h >= 1`).
- **8-Handle Resizing (`resizeElement`):** Supports `resize-n/s/e/w/nw/ne/sw/se`, clamping `w >= 1` and `h >= 1`.
- **90° Flip / Rotation (`flipElement`):**
  - `wall`: swaps `w`/`h` around center and rotates all attached non-wall objects 90° around the wall's center `(newObjCx = cx - (objCy - cy), newObjCy = cy + (objCx - cx))`.
  - `camera`: increments `angle` by `+90°` modulo `360°`.
  - Others: swaps `w`/`h` around center.
- **Nudge (`nudgeElement`):** Shifts element and any attached wall/joint objects by `(dx, dy)` (`1` unit per Arrow press, `10` with `Shift`, debounced `400 ms` into a single undo snapshot).
- **3D Opening Carving (`computeWallSegments`):** Splits each wall along its major axis around overlapping/mounted doors and windows into solid 3D box segments (`{ x, y, w, h, elevation, zHeight }`): full-height jamb pillars, headers (`wallTop > openingTop`), and window sills (`openingBottom > wallElev`), skipping degenerate segments `<= 0.1`. (e.g., `w3` with 4 windows D–G carves into `5` pillars + `4` headers + `4` sills = `13` boxes.)

### 3. Offline Pure-Canvas 3D Renderer (`Floorplan3DViewer` in `floorplan-3d.js`)
- **Camera Pipeline:** Right-handed 3D projection (`focal = (H / 2) / tan(fov / 2)`), near-plane clipping at `NEAR_PLANE = 1.8` using Sutherland-Hodgman (`clipPolygonNear`, `clipSegmentNear`), backface culling (unless `doubleSided`), and painter's sort back-to-front (`b.avgZ - a.avgZ` with `0.5` epsilon tie-breaking opaque `alphaOrder = 0` before translucent `alphaOrder = 1`).
- **Shading & Geometry:** Dual directional lights (`LIGHT_MAIN = norm(0.45, 0.78, 0.42)`, `LIGHT_FILL = norm(-0.5, 0.35, -0.6)`) with luminance `clamp(0.48 + 0.44*d1 + 0.14*d2, 0.36, 1.06)`. Wall faces subdivide into `<= 48` unit quads (`subdivideQuad`, max `8 × 4` grid) for clean depth sorting, drawn with dark slate edge wireframes; windows render as translucent blue glass (`alpha = 0.52`, `doubleSided`); fireplaces render crimson; floor grid renders on `Y = 0` (`step = 28`, `half = 560`).
- **Interactive Swinging Doors:** Each door renders an amber doorway wireframe hitbox plus (for non-`'open'` types) 1 or 2 Y-pivoted wood leaves (`thick = 2.4`) with brass handles that smoothly interpolate (`cur + (target - cur) * 0.14`) between `0°` and `±90°`. Left-clicking (`drag dist < 6 px`) tests front-to-back `doorHitPolys` via `pointInPolygon2D` to toggle open/closed.
- **Modes:**
  - `iso` (Orbit / Iso, `fov = 50°`): Left-drag orbits `theta`/`phi` (`phi ∈ [0.12, π/2 - 0.05]`), right-drag pans `targetX`/`targetZ`, wheel zooms `radius ∈ [80, 1800]`, WASD/Arrows pan at `4.5` units/frame, camera elements appear as green cubes with `32`-unit direction rays.
  - `camera` (Camera POV): Uses selected (or first) camera's `(x + w/2, elevation, y + h/2)`, `angle` (yaw), and `fov`. Left-drag rotates `yaw`/`pitch` (`pitch ∈ [-π/3, π/3]`); WASD/Arrows walk at `3.0` units/frame, syncing `x`, `y`, and `angle` live back to 2D and `localStorage`.

---

## Data Model & Persistence
- **Preserved Default Dataset (`DEFAULT_ELEMENTS` / `floorplan.json`):** 41 elements — **9 walls**, **6 doors** (`A (32x80.5)`, `B (24x84)`, `C (32x84)`, `Garage I`, `Double J`, `Door K`), **4 windows** (`D`, `E`, `F`, `G`), **1 fireplace** (`Fireplace H`), **1 camera** (`camera-1792272590509`, `angle: 273`, `fov: 60`, `elevation: 60`), and **20 regions/joints**.
- **Element Schema (normalized by `normalizeElement`):**
  ```json
  {
    "id": "string",
    "type": "wall|door|window|fireplace|region|camera",
    "label": "string",
    "x": 0, "y": 0, "w": 100, "h": 10,
    "zHeight": 96, "elevation": 0,
    "doorType": "in-left",
    "isJoint": true,
    "angle": 273, "fov": 60
  }
  ```
  Legacy keys `z`/`zh` map to `elevation`/`zHeight`, obsolete `userDataMesh` is stripped, `fov` clamps to `[30, 110]`, `angle` normalizes to `[0, 360)`, and duplicate IDs are deduplicated.
- **Auto-Save Persistence:** Loads from `localStorage.getItem('vibe-floorplan-v1')` on boot (falling back cleanly to `getDefaultElements()`) and auto-saves serialized JSON on every mutation.
- **Undo / Redo (`createHistory`, `commitHistory`, `undoHistory`, `redoHistory`):** Immutable `{ past, future, maxDepth: 50 }` snapshots; committing clears `future`.
- **Export & Import Formats:**
  - **Takeoff CSV (`takeoff.csv`, `exportTakeoffCSV`):** Header `ID,Type,Label,X,Y,Width,Depth,Vertical_Height,Elevation,Door_Type,Related` with `round2` numeric formatting and semicolon-delimited overlapping `Related` IDs.
  - **Standalone SVG (`floorplan.svg`, `exportFloorplanSVG`):** Self-contained XML SVG with `80 px` padded `viewBox`, walls sorted beneath fixtures, door swing arcs, camera FOV cones, labels, and dimension annotations (no selection handles).
  - **Local JSON (`floorplan.json`, `serializeJSON` / `parseJSON`):** Pretty-printed 2-space normalized element array with strict non-empty array validation on load.

---

## UI & Controls
- **Left Toolbar:** Add element buttons (`[data-add="wall|door|window|fireplace|region|camera"]`), **Toggle 3D** (`#btn-3d`), **Zoom In/Out** (`#btn-zoom-in`/`#btn-zoom-out`, `±0.2`, clamped `scale ∈ [0.2, 5]`), **Fit / Reset View** (`#btn-reset-view`, fits bounds with `80 px` padding, `scale ∈ [0.35, 1.35]`), **Undo** (`#btn-undo`), **Redo** (`#btn-redo`).
- **2D SVG Canvas (`#svg-canvas`):** Pan by dragging background or middle-click; `Ctrl + Wheel` zooms (`±0.15`); click element to select and show 8 resize handles (`.handle[data-handle]`); drag to move (`Ctrl` for corner snap + perpendicular wall stretch).
- **Right Properties & Export Sidebar:** Live count badge (`#element-count-badge`), **Flip 90°** (`#btn-flip`), **Delete** (`#btn-delete`), inputs for `Label`, `X`, `Y`, `Length (W)`, `Depth (H)`, `Vert. Height` (`in`), `Elevation` (`in`), plus type-conditional controls: `Acts as Connecting Joint` (`region`), `Door Type / Swing` (`door`), and `View Angle (Yaw)` (`0–360°`, step `5`) / `Field of View (FOV)` (`30–110°`, step `5`) / **Look Through Camera** (`#btn-look-cam`) for `camera`. Footer holds **Export Takeoff (CSV)**, **Export SVG**, **Load JSON**, **Save JSON**, and **Reset to Saved Floorplan** (`#btn-reset-saved`, undoable).
- **3D Viewer Overlay (`#view-3d-container`):** Mode toggles **Orbit / Iso** (`#mode-iso-btn`), **Camera POV** (`#mode-cam-btn`), **Close 3D** (`#btn-close-3d`), and live contextual help bar.
- **Keyboard Shortcuts:** `Escape` (close 3D or deselect), `Arrow` / `Shift+Arrow` (nudge `1` / `10`), `Ctrl/Cmd+Z` (undo), `Ctrl/Cmd+Y` or `Ctrl/Cmd+Shift+Z` (redo), `Delete`/`Backspace` (delete selected).
- **Automation Hook (`window.__floorplanApp`):** Exposes `getElements()`, `getSelectedId()`, `selectElement(id)`, `addElement(type)`, `deleteSelected()`, `flipSelected()`, `undo()`, `redo()`, `resetToSaved()`, `resetView()`, `handleZoom(delta)`, `toggle3DView()`, `set3DMode(mode)`, `openCameraPOV()`, `toggleDoor(id)`, `getDoorState(id)`, `is3DOpen()`, `get3DMode()`, `get3DStats()`, `exportCSVText()`, `exportSVGText()`, `exportJSONText()`, `loadJSONText(text)`.

---

## Offline & Test Verification
- **Zero External Dependencies:** Verified 0 external `http(s)` `<script>` or `<link>` tags; runs 100% offline via `python server.py` at `http://127.0.0.1:8080/Floorplan/index.html`.
- **Unit Tests (`Floorplan/tests/floorplan-engine.test.mjs`):** Run via `node --test Floorplan/tests/floorplan-engine.test.mjs` (12 tests):
  - Exact 41-element preservation & type breakdown (`9` walls, `6` doors, `4` windows, `1` fireplace, `20` regions, `1` camera) matching `floorplan.json`, with `userDataMesh` stripped.
  - Legacy `z`/`zh` and `doorType` alias normalization, add/update/delete, `calculateSnap` alignment & auto-rotation, `moveElement` attached carry + Ctrl-stretch + corner snap, connecting-joint region carry, 8-handle resize & minimum clamps, 90° wall+door flip & camera yaw flip, `nudgeElement`, Undo/Redo history stacks, `computeWallSegments` (`w3` → 13 boxes: 5 pillars, 4 headers, 4 sills), door swing & camera FOV SVG paths, and CSV/SVG/JSON export & validation.
- **Browser Smoke Test (`Floorplan/tests/browser-smoke.mjs`):** Run via `tests/cdp-harness.mjs`. Verifies 0 external CDN refs, 41 rendered SVG elements, adding a wall (`42` items, `8` resize handles), label editing, 90° flip dimension swap, delete, undo, **Reset to Saved Floorplan**, opening 3D Orbit/Iso (`facesDrawn > 40`, `doorsCount === 6`), toggling `Double J` (`d5`) open, switching to Camera POV (`facesDrawn > 5`), closing 3D, and validating CSV (`42` lines), SVG, and JSON (`41` items) export payloads.
