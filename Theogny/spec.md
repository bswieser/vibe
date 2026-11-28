# Theogny — Ancient Greece Hex Map Technical Specification (`spec.md`)

## 1. Overview
**Theogny** is an Ancient Greece mythological strategy game originally authored as a Classic Macintosh resource project (`Theogny.r`, 2004) and later ported to a Java hex map renderer (`Greece.java`, `TileLoader.java`, `TileImagePanel.java`, 2009–2016).

This promoted HTML5/JS project makes the **complete Ancient Greece hex map system and masked isometric tile renderer operational in the browser** (zero external CDN dependencies, zero backend required), ready for full gameplay implementation once the original game design spec is recovered.

## 2. Project Layout
```
Theogny/
├── index.html                  # Offline HTML5 Canvas hex map renderer, icon gallery & explorer
├── theogny-map.js              # Pure zero-DOM hex map data, geometry, picking, regions & A* pathfinder
├── theogny-sprites.js          # Pure zero-DOM Classic Mac 16-color & 1-bit B&W pixel-art icon engine
├── manual.md                   # Reconstructed game rules manual (Wizard's Quest x Strategic Conquest)
├── assets/                     # 60 authentic 2004/2016 GIF terrain/god/flag tiles + masks
│   └── icons/                  # 78 baked lossless PNG icons (39 sprites x Color + Classic Mac B&W)
├── tests/
│   ├── theogny-map.test.mjs    # Headless Node.js unit test suite (hex map + sprite engine)
│   └── browser-smoke.mjs       # Automated Chromium CDP browser smoke test
├── spec.md                     # Technical specification (hex map, renderer & icon set)
├── vers.md                     # Archaeology from Classic Mac Theogny.r -> Java -> HTML5/JS
├── readme.md                   # User manual
└── todo.md                     # Game mechanics checklist awaiting manual approval / engine build
```

## 3. Hex Map Coordinate System & Geometry (`theogny-map.js`)
- **Grid Dimensions**: `63 × 49` (`3,087` hexes, 1-based `hexId = row * 63 + col + 1`).
- **Map Pixel Canvas**: `2034 × 1570` px.
- **Tile Geometry (Even-Q Flat-Top Offset)**:
  - `K_SSIZE = 16`, `K_HSIZE = 48`, `K_VSIZE = 32`.
  - Odd columns (`col & 1 === 1`) sit at vertical offset `0` (shifted UP); even columns (`col & 1 === 0`) sit at vertical offset `+16` (shifted DOWN).
  - Bounding box: `left = col * 32`, `top = row * 32 + offset`, `right = left + 49`, `bottom = top + 33`.
  - Tall sprites (mountains, trees, cities) anchor to `(right - spriteWidth, bottom - spriteHeight)`.
  - Flat-top hex polygon vertices: `(0,16), (16,0), (32,0), (48,16), (32,32), (16,32)` translated by `(left, top)`.
- **Painter's Order (`getDrawOrder`)**: Exact match to `TileImagePanel.blat()` — row by row (`0..48`), odd columns first (`1, 3, 5...`), then even columns (`0, 2, 4...`).
- **World Data**:
  - **Terrain Types**: `0` Invalid, `1` Water, `2` Plain, `3` Forest (`TREE`), `4` Mountain, `5..27` Named City-States (**23 Greek cities**: Argos, Tegea, Sparta, Pylos, Mantinea, Olympia, Corinth, Rhium, Megara, Athens, Piraeus, Marathon, Thebes, Delphi, Thermopylae, Naupactus, Antirrhium, Anactorium, Chalcis, Eretria, Carystus, Elis, Messene).
  - **Historical Regions**: **25 named Greek regions** (`AEGINA` through `TRIPHYLIA`) with exact 1-based hex membership lists and reverse `HEX_TO_REGION` lookup.
  - **Pantheon**: **18 Greek Gods** (`ZEUS`, `NEMISIS`, `ARES`, `HERA`, `ARTEMIS`, `APOLLO`, `APHRODITE`, `EROS`, `HADES`, `THANATOS`, `HYPNOS`, `MORPHEUS`, `THEMIS`, `AESCULAPIUS`, `HERMES`, `ATHENA`, `POSEIDON`, `HEPHAESTUS`).
- **Hex Algorithms**:
  - Exact point-in-polygon picking (`pixelToHex`).
  - Even-Q axial/cube coordinate conversion (`offsetToCube`) and exact hex distance (`hexDistance`).
  - 6-way compass neighbor lookup (`getHexNeighbors`: `N, NE, SE, S, SW, NW`).
  - A* hex pathfinding (`findHexPath`) across 4 movement modes: `land`, `land_no_mtn`, `sea` (water + coastal port calls), and `any`.

## 4. Canvas Renderer (`index.html`)
- Faithful browser port of `TileLoader.loadMaskedImage()`: loads both Color (`*-c.gif`) and Classic Mac B&W (`*-b.gif`) tile sets paired with `*-m.gif` white-transparency masks onto offscreen canvases (`imageSmoothingEnabled = false`), baking the `2034 × 1570` map for smooth 60fps pan & zoom.
- Interactive overlays: Color / Classic Mac B&W toggle, Hex Grid, City-State labels, 25 Region tints & labels, live clickable Minimap, Hex Inspector sidebar, A* Path Tester, and authentic unit/god/flag sprite placement (`zeus`, `boat`, `wagon`, `flag1..10`).

## 5. Verification
```bash
node --test Theogny/tests/theogny-map.test.mjs
node Theogny/tests/browser-smoke.mjs
```
