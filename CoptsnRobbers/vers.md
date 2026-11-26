# Copts and Robbers — Version Archaeology (`vers.md`)

This document records the complete version history across `CoptsnRobbers/`, `untitled/`, and `projectx/`, explaining which builds were selected as the canonical winners for the active game ([index.html](file:///D:/Arlene/vibe/CoptsnRobbers/index.html)) and map editor ([editor.html](file:///D:/Arlene/vibe/CoptsnRobbers/editor.html)), what bugs were fixed, and why all legacy files and overlapping folders were archived into `CoptsnRobbers/turf/`.

---

## 1. Active Canonical Architecture

| Active File | Role | Derived From |
|---|---|---|
| `index.html` | Multi-Level Game UI & Canvas/Audio Runner | `turf/car3a.txt` (May 19, 2026) |
| `copts-engine.js` | Pure Zero-DOM Game Engine (3 levels, hex/CSV codec, AI, collisions) | Extracted from `turf/car3a.txt` |
| `editor.html` | Map Master Pro — 4-Tab Map Recomposition Studio | `turf/mapomatic14.htm` (May 30, 2026) + `nudgeTemplate` restored from `turf/mapomatic11.htm` |
| `editor-engine.js` | Pure Zero-DOM Editor Engine (pixel slicing, A* routing, force layout, JS export) | Extracted from `turf/mapomatic14.htm` |
| `tests/copts-engine.test.mjs` | Node `node:test` unit suite for both engines | New |
| `tests/browser-smoke.mjs` | Headless CDP smoke suite testing both `index.html` and `editor.html` | New |

---

## 2. Game Lineage (`cr1.htm` → `car3a.txt` → `index.html`)

### Phase A: Early Prototypes (`cr1.htm` – `cr4.htm`, May 18, 2025)
- `cr1.htm` (29 KB, 645 lines) — First playable prototype with basic room walls, movement, and item interactions (no Web Audio).
- `cr2.htm` (13 KB, 314 lines) — Stripped-down "Basic Demo" variant.
- `cr3.htm` (42 KB, 793 lines) — "Multi-Room Dev Base": introduced full item set (Ring, Killer Stone, Magnet, Key, Stars, Vase), difficulty toggles, speed control, and key remapping.
- `cr4.htm` (41 KB, 909 lines) — "Testable Multi-Room": refinement of multi-room layout and vault testing.

### Phase B: Apple II Recreation (`cr5.htm` – `cr10.htm`, May 8–9, 2026)
- `cr5.htm` (39 KB) → `cr6.htm` (43 KB) → `cr7.htm` (46 KB) → `cr8.htm` (47 KB) — "Apple II Recreation" series adding Web Audio retro synthesizer (`playSound`), Apple II stripe patterns, topological minimap, coffins, ghosts, and mummies.
- `mapmatic.htm` (46,835 bytes, SHA-256 `A93621E76511`) — **Exact byte-for-byte duplicate of `cr8.htm`**, accidentally saved under an editor-like name.
- `cr8ahtm.txt` (54 KB, 1,091 lines) — "Perfect Labyrinth": complete HTML file saved with `.txt` extension; introduced `LEVELS` multi-level selection scaffold.
- `cr10.htm` (46 KB, 809 lines) — "Graph Map Edition": transitioned from fixed 2D grid rooms to explicit directed graph transitions (`handleTransition` with N/E/S/W room IDs).

### Phase C: Graph-Engine & Multi-Level Era (`car.htm` → `car3a.txt`, May 9–19, 2026)
- `car.htm` (69 KB, 1,214 lines) — "Map Developer Edition": combined playable game with an inline map/template editor.
- `car1.htm` (48 KB, 823 lines) — "Level 1" (**previously linked by `vibe.htm`**): clean standalone 140×96 grid game engine with Level 1 (The Crypt) reverse-engineered via Map-o-matic (`level1_final.json`).
- `car2.htm` (58 KB, 862 lines) — "Multi-Level": introduced Hex-packed `decodeTemplates()` and CSV-packed `decodeMapState()`, adding **Level 2: Wings** (spelled "Wigngs" from `wigngs.txt`, 16 high-resolution 46×32 rooms).
- **`car3a.txt` (72 KB, 1,073 lines, May 19, 2026) — WINNING GAME BUILD**: Complete HTML game saved with `.txt` extension! Strictly supersedes `car1.htm` and `car2.htm` by retaining Levels 1 & 2 and adding **Level 3: Adventure** (14-room Atari 2600 Adventure tribute extracted from `adventure.jpg`/`adventure2.jpg`), Castle Portcullis Gates (`GATE_CLOSED = 15`, `isGateOpen()`), random unlinked-edge warps (`getRandomWarp()`), and the Chalice-to-Room-1 victory objective.

### Bugs Fixed When Promoting `car3a.txt` → `index.html` + `copts-engine.js`
1. **Unpassable Level 3 Castle Doorway**: In `car3a.txt`, `Tmpl_8` placed `GATE_CLOSED` only on `sourceR` 10–13 (`sourceC` 18–21), leaving rows 6–9 directly above the portcullis as solid `WALL`. That made walking north through the open castle gate to Rooms 6 and 1 impossible without random warps. Fixed by spanning `GATE_CLOSED` across `sourceR` 6–13 (`sourceC` 18–21) so opening the gate with the Key connects the south entrance cleanly to the north doorway.
2. **Instant Mummy Double-Touch Death**: `updatePlayerPos()` ran at 60fps and `updateMummies()` every 50ms without any invulnerability window after the first touch (`mTouch = true`), causing the second frame (16ms later) to trigger immediate Game Over before the player could react. Added `MUMMY_TOUCH_GRACE_MS = 1000` so the first touch genuinely warns `"Mummy touched you! RUN!"` and gives a fair escape window.
3. **Post-Game Input Leak**: `handleAction()` did not guard against `isGameOver || hasWon`, allowing item pickup/drop after victory or death. Added guard in `performAction()`.
4. **Level 3 Vault Wall Recoloring Artifact**: `renderPlay()` recolored wall tiles in Room 1 cyan even on Level 3 (where Room 1 is the Adventure trophy chamber, not a 4-Star Vault). Guarded with `levelId !== 3`.
5. **Dropdown Focus Hijack**: Changing `<select id="levelSelect">` kept focus on the dropdown, causing arrow keys to switch levels instead of moving the player. Added `.blur()` on UI controls.
6. **Offline & Audio Safety**: Removed external Tailwind/Google Fonts CDN dependencies with crisp inline retro CSS, and lazily initialized `AudioContext` inside `try/catch` for headless/autoplay-restricted browsers. Fixed `"Wigngs"` label typo to `"Level 2: Wings"`.

---

## 3. Map Editor Lineage (`map_extract.htm` → `mapomatic14.htm` → `editor.html`)

### Phase A: Standalone Reverse-Engineering Utilities (May 8–9, 2026)
- `map_extract.htm` (28 KB, 701 lines) — "Tile Ingestion Tool": slices raw screenshots into pixel grids.
- `mapassemble1.htm` (23 KB, 576 lines) — "Map Assembler": combines extracted room templates into a 2D map.
- `mammaker1.htm` (30 KB, 648 lines) — "Map Master - Full Suite Editor": first unified 4-tab shell (`tab-extract`, `tab-templates`, `tab-state`, `tab-map`).

### Phase B: Map-o-matic / Map Master Pro Series (May 9–30, 2026)
- `mapomatic.htm` (41 KB) → `mapomatic1.htm` (44 KB) → `mapomatic2.htm` (61 KB) — "Map Master - Intelligent Recomposer": added JSON project save/load (`map_project.json`), buffer fusion, and template editing.
- `mapomatic3.htm` (61 KB) → `mapomatic4.txt` (48 KB, complete HTML saved as `.txt`) → `mapomatic5.htm` (55 KB) → `mapomatic6.htm` (66 KB) → `mapomatic7.htm` (67 KB) — Renamed "Map Master Pro - Recomposition Studio": added click-and-drag painting, template resize/rename, topology canvas + table views, and force-directed preview layout.
- `mapomatic8.htm` (71 KB) → `mapomatic9.htm` (72 KB) → `mapomatic10.htm` (73 KB, **previously linked by `vibe.htm`**) → `mapomatic11.htm` (75 KB) — Added zoom controls, arrow-key template cycling, template nudging (`nudgeTemplate`), auto-reconstruction with wrap-around decycling, and Hex/CSV JS export (`showExport`).
- `mapomatic12.htm` & `mapomatic13.htm` (77,606 bytes each, SHA-256 `868DFDE4C839`, **exact byte-for-byte duplicates**) — Replaced `alert()` with toast notifications (`showToast`) and added the `Vault` checkbox (`toggleVault`), but accidentally deleted the `nudgeTemplate()` function while leaving its 4 UI buttons wired to `onclick="nudgeTemplate(...)"`.
- **`mapomatic14.htm` (87 KB, 1,674 lines, May 30, 2026) — WINNING EDITOR BUILD**: Added global grid snapping (`snapToGrid`, `CS = 15`) and full obstacle-avoiding **A\* Orthogonal Link Routing** on the Topology canvas.

### Bugs Fixed When Promoting `mapomatic14.htm` → `editor.html` + `editor-engine.js`
1. **Restored Missing `nudgeTemplate` Function**: Clicking the Up/Down/Left/Right nudge buttons in `mapomatic12`–`14.htm` threw `ReferenceError: nudgeTemplate is not defined`. Restored `nudgeTemplateGrid(tmpl, dx, dy)` from `mapomatic11.htm`.
2. **Vault Flag Export Compatibility**: `mapomatic14.htm` saved `tmpl.vault` at the top level while `copts-engine.js` checked `t.metadata.vault`. Unified both in `exportGameConfigJs()` (writing `metadata.vault: true` and preserving `edX,edY` coordinates in CSV export) so exported JS drops straight into `copts-engine.js`.
3. **Empty Row `BigInt('0b')` Crash Guard**: Guarded `encodeTemplateDataToHex` against empty rows (`binStr || '0'`).
4. **Dangling Selection on Delete**: Deleting a selected node from the Topology table left `topoSelectedNode` referencing the deleted node. Now cleared cleanly.
5. **Self-Contained Offline Styling & Modern Clipboard API**: Replaced Tailwind CDN classes with clean inline dark-studio CSS and upgraded `copyConfig()` to `navigator.clipboard.writeText` with fallback.

---

## 4. Reference Assets & Intermediate Data Archived in `turf/`

All non-runtime source screenshots, intermediate exports, and walkthrough notes were archived in `CoptsnRobbers/turf/`:
- **Screenshots** (fed manually into Map Master Pro's file uploader; never fetched at runtime by `index.html` or `editor.html`): `4692.png` (1120×384), `4693.png` (800×500), `4694.png` (1120×480), `adventure.jpg` (721×768), `adventure2.jpg` (1200×1476).
- **Intermediate Map Exports & Projects**: `level1.json`, `level1_final.json`, `level2.json`, `level3.json`, `lvl2scropt.txt`, `wigngs.txt`, `advsnip.txt`, `state_transition_table1.json`, `map_project.json`, `map_project_1.json`, `map_project2.json`, `map_project_l2.json`.
- **Walkthrough Reference**: `mapetc.txt` (Andrew Schultz's 2001 Apple II *Copts and Robbers* GameFAQs walkthrough).

---

## 5. Cross-Folder Archaeology: `untitled/` and `projectx/`

### `D:\Arlene\vibe\untitled\` → Archived to `CoptsnRobbers/turf/untitled/`
- **Finding**: Created May 30, 2026 at 19:51 as a default WebStorm HTML5 Boilerplate project (`package.json`, `webpack.*.js`, `404.html`, 882-byte boilerplate `index.html`, empty `js/app.js`, `css/style.css`, `.idea/`, `node_modules/`), with the entire contents of `CoptsnRobbers/` copied into it.
- **SHA-256 Verification**: 50 of 51 copied files had **100% identical SHA-256 hashes** to `CoptsnRobbers/`. The sole differing file was `untitled/mapomatic14.htm` (4,273 bytes, modified 2026-05-30 22:00:57), which was **not valid HTML** — it was a pasted LLM markdown snippet (`"To integrate the updated getAnchorPoint function..."`) saved 5 minutes before the full 87,077-byte `CoptsnRobbers/mapomatic14.htm` (22:06:12).
- **Disposition**: Safely archived in full to `CoptsnRobbers/turf/untitled/`. No unique code or newer work was lost.

### `D:\Arlene\vibe\projectx\` → Archived to `CoptsnRobbers/turf/projectx/`
- **Finding**: An unrelated June 2026 Java/Ollama semantic filesystem indexing experiment (**"Project HotSauce"**), consisting of:
  - `projectx.java` & `SemanticGraphBuilder.java` (June 14, 2026): Java 21 virtual-thread directory crawler that computes SHA-256 hashes, queries a local Ollama server (`gemma2:2b`) for semantic tags, persists `graph_state.ser`, and exports `semantic_graph.json`.
  - `projectx.htm` (7.7 KB, June 14, 2026): 155-line CDN-dependent (`unpkg.com/3d-force-graph`, `cdn.tailwindcss.com`) 3D force-graph viewer requiring manual upload of `semantic_graph.json`.
  - `simdm1.txt` (10.9 KB, June 23, 2026): Standalone React JSX mockup (`DMPrepStudio`) for a tabletop RPG DM Knowledge Graph Builder.
  - **Test Fixtures**: `mapomatic14.htm` & `mapomatic14 - Copy.htm` (**byte-for-byte identical**, SHA-256 `DA2FD3F3965C64C6`, to `CoptsnRobbers/mapomatic14.htm`), alongside duplicate pairs `can2.jpg`/`can2 - Copy.jpg`, `canc1.jpg`/`canc1 - Copy.jpg`, `gunk.jpg`/`gunk - Copy.jpg`, and `vowl.pdf`/`vowl - Copy.pdf` placed in `projectx/` specifically to exercise SHA-256 duplicate-hash edges in `SemanticGraphBuilder.java`.
- **Disposition**: Because `projectx` is an unrelated Java/Ollama + CDN prototype rather than a standalone browser game, it was archived intact to `CoptsnRobbers/turf/projectx/`.
