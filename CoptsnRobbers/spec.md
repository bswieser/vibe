# Copts and Robbers — Technical Specification (`spec.md`)

## 1. System Overview

The `CoptsnRobbers/` suite consists of two tightly coupled, zero-dependency, offline-capable browser applications backed by pure zero-DOM ES modules:

1. **Copts and Robbers (Game)** — `index.html` + `copts-engine.js`
2. **Map Master Pro (Map Editor)** — `editor.html` + `editor-engine.js`

Both modules share the same hex-packed template bitmap format and CSV room-graph format, enabling direct round-trip export from the editor into the game engine.

---

## 2. Shared Data Formats

### 2.1 Hex-Packed Room Templates (`LEVEL_TEMPLATES`)
Each template defines a binary wall matrix (`0` = floor, `1` = wall):
```js
{
  id: "Tmpl_2",
  metadata: { cols: 8, rows: 8, width: 140, height: 96, vault: false, castle: false },
  colors: ["#31b52d"],
  data: ["e7", "81", "81", "00", "00", "81", "81", "e7"]
}
```
- **Encoding (`encodeTemplateDataToHex`)**: Each binary row array is joined into a bitstring, converted via `BigInt('0b' + (binStr || '0')).toString(16)`, and left-padded with `'0'` to `Math.ceil(cols / 4)` hex digits.
- **Decoding (`decodeTemplates`)**: Each hex character expands to 4 bits; leading padding bits are stripped by slicing the rightmost `cols` bits (`bits.substring(bits.length - cols)`).

### 2.2 CSV Room Topology Graph (`MAP_STATE`)
Each room is serialized as a comma-separated tuple:
```
"id,templateId,color,n,e,s,w[,edX,edY]"
```
- `id`: Integer room identifier.
- `templateId`: Foreign key into `LEVEL_TEMPLATES`.
- `color`: Hex wall color from the Apple II 6-color palette (`#000000`, `#c247a8`, `#4066e5`, `#31b52d`, `#f26d21`, `#ffffff`).
- `n, e, s, w`: Neighboring room IDs (or blank for `null`).
- `edX, edY` *(optional)*: Topology canvas coordinates used to anchor the minimap layout; when omitted, the minimap projects rooms onto a `(id % 5, Math.floor(id / 5))` grid.

---

## 3. Game Engine Specification (`copts-engine.js`)

### 3.1 Coordinate System & Tile Enums
- **Room Grid**: `140 × 96` tiles (`ROOM_COLS = 140`, `ROOM_ROWS = 96`), rendered at `TILE_SIZE = 4` px (`560 × 384` main canvas).
- **Upscaling**: Every room template (`8×8`, `35×32`, `46×32`, or `40×24`) is nearest-neighbor upscaled into the `140 × 96` tile matrix inside `buildMaze()`.
- **Tile IDs**:
  - `EMPTY = 0`, `WALL = 1`, `DEPOSIT = 2`, `BARRIER_1 = 7` (Orange), `BARRIER_2 = 8` (Green), `WIN_DEPOSIT = 9`, `GATE_CLOSED = 15`.

### 3.2 Levels
| Level | Name | Rooms | Template Resolution | Objective |
|---|---|---|---|---|
| `1` | Level 1: The Crypt | 16 (spawn: `1`, vault: `18`) | 8×8 (Vault 35×32) | Deposit 4 Stars in Vault to dissolve barriers, then place Vase inside Green Vault. |
| `2` | Level 2: Wings | 16 (spawn: `0`, vault: `7`) | 46×32 | Same Vault mechanics on a larger, higher-resolution labyrinth with procedural coffin placement. |
| `3` | Level 3: Adventure | 14 (spawn: `34`, goal: `1`) | 40×24 | Bring Key to Castle room (`Tmpl_8`) to raise portcullis gate (`GATE_CLOSED`), then bring Vase (Chalice) into Room `1`. |

### 3.3 Mechanics & State Transitions
- **Movement (`movePlayer`)**: Axis-separated movement (`PLAYER_SPEED = 2` tiles/tick) with radius `1.0` AABB tile & closed-coffin collision checking.
- **Room Transitions (`handleTransition`)**: Crossing any room boundary wraps into the linked `n`/`e`/`s`/`w` room. Crossing an unlinked (`null`) edge invokes `getRandomWarp()` to warp to a clear tile in a random room. Changing rooms clears `player.mTouch`.
- **Castle Gates (`isGateOpen`)**: On templates flagged `metadata.castle: true`, tiles in `sourceR ∈ [6, 13]` and `sourceC ∈ [18, 21]` become `GATE_CLOSED`. The gate opens dynamically whenever the `Key` is held by the player, carried by a Ghost, or resting on the floor in that room.
- **Actions (`performAction`)**: Guarded against `isGameOver || hasWon`. Priority order:
  1. Pick up (or swap with) ground item within distance `< 5`.
  2. Open closed coffin within distance `< 8` when holding `Key` (spawns either a `Mummy` or the hidden item).
  3. Drop currently held item at player coordinates.
- **Entities & AI**:
  - **Ghosts (`stepGhosts`, 50ms tick)**: Random 8-way wandering across rooms (ignoring walls), stealing ground items, picking up mummies, stealing the player's held item within distance `< 5`, and occasionally dropping carried items/mummies onto clear tiles (`isAreaClear` radius 2) with a pickup cooldown.
  - **Mummies (`stepMummies`, 50ms tick)**: Active in the player's current room; flee away from the `Ring` (whether carried by the player or on the ground in the room) or pursue the player otherwise.
  - **Mummy Collisions (`checkMummyCollision`)**:
    - Holding `Ring`: immune.
    - Holding `Stone`: destroys the mummy.
    - Otherwise: first touch sets `mTouch = true` and `mTouchAt = nowMs`; subsequent touches within `MUMMY_TOUCH_GRACE_MS = 1000` are absorbed as grace frames; a touch after grace triggers `isGameOver = true`.
  - **Magnet (`stepMagnet`, 200ms tick)**: When held by the player, pulls all non-`Ring` ground items in the current room 2 tiles closer per tick.

---

## 4. Map Editor Engine Specification (`editor-engine.js`)

### 4.1 Pixel Classification & Extraction
- **`snapColor(r, g, b)`**: Euclidean RGB nearest-neighbor matching against the 6-color `APPLE_PALETTE`.
- **`isWallPixel(r, g, b, invert)`**: Classifies chromatic pixels (`max(r,g,b) - min(r,g,b) >= 25`) as walls and grayscale pixels as floors, inverted when `invert === true`.
- **`autoDetectTileSize(rgbaData, sw, sh, invert)`**: Computes minimum horizontal and vertical contiguous wall run lengths (`> 1` px) to infer tile width and height.
- **`extractRoomFromPixels`**: Samples the center pixel of each `(gc, gr)` cell to construct the binary wall grid and tallies snapped colors to determine dominant room color.
- **`fuseTemplates(list, mode)`**: Combines selected templates via bitwise `OR` (or `AND`) and unions their color sets.

### 4.2 Template Editing
- **`resizeTemplateGrid(tmpl, newCols, newRows)`**: Allocates a new grid, copies overlapping cells, and updates `metadata.cols`/`rows`.
- **`nudgeTemplateGrid(tmpl, dx, dy)`**: Translates all wall cells by `(dx, dy)` and zero-fills vacated borders.
- **`renameTemplateInProject` / `deleteTemplateFromProject`**: Propagates template ID updates or rebinds orphaned room nodes to the first remaining template (preventing deletion of the last template).

### 4.3 Topology Reconstruction, Routing & Layout
- **`matchTemplate(grid, templates, threshold = 0.6)`**: Resolution-independent nearest-neighbor coordinate projection comparing an extracted room grid against every library template.
- **`linkTopologyAdjacencyAndWrap(stateGraph, templates, sw, sh)`**: Links physically adjacent extracted rooms (`±sw`, `±sh`) and then performs wrap-around decycling: any unlinked cardinal side whose template border center tile is `0` links to the opposite extreme room in that row/column.
- **`routeOrthogonalLinks(stateGraph, cs = 15)`**: Virtual-grid A\* router (`GRID_SNAP_SIZE = 15`) with obstacle inflation around room cards (`90×60`), turn penalty (`+10`), shared-edge overlap penalty (`+1000`), fallback dogleg pathing, and collinear waypoint simplification.
- **`calculateOptimalLayout(stateGraph, sw, sh, rng)`**: 500-iteration damped spring/repulsion physics solver (`K_SPRING = 0.1`, `K_REPULSION = 0.3`, `DAMPING = 0.7`) with spiral-search integer grid snapping.
- **`exportGameConfigJs(templates, stateGraph)`**: Produces copy-pasteable `LEVEL_TEMPLATES` (hex-packed, `metadata.vault` normalized) and `MAP_STATE` (CSV with `edX,edY`) JavaScript constants.

---

## 5. Verification Strategy
- **Unit Tests (`tests/copts-engine.test.mjs`)**: Zero-DOM `node:test` coverage of codec round-trips, all 3 levels' graph reachability, vault & castle gate puzzles, mummy grace/Ring/Stone rules, ghost/magnet AI, pixel slicing, tile auto-detection, template nudge/resize/fusion, wrap-around decycling, A\* routing, force layout, and editor→game JS export round-trip.
- **Browser Smoke Tests (`tests/browser-smoke.mjs`)**: Headless Chromium/Edge CDP tests via `../../tests/cdp-harness.mjs` asserting zero console/CDP exceptions across both `/CoptsnRobbers/index.html` and `/CoptsnRobbers/editor.html`.
