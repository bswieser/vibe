# Copts and Robbers (+ Map Editor) — TODO & Done-ness Review

- **Status**: `Playable — Needs Bug Fixes & UI Polish`
- **Type**: Game (3-Level Action-Adventure) + Companion Map Master Pro Editor (`editor.html`)
- **Requirements / Design Spec Needed?**: **No** — Scope of both the 3-level game and 4-tab map editor is clear and well-documented in `spec.md`.

## Bugs & Gameplay Polish
- [ ] **Magnet can pull items inside solid walls (`copts-engine.js`)**: `stepMagnet()` shifts non-Ring ground items by `±2` toward the player without checking `WALL` tiles, potentially trapping keys/treasures inside unreachable walls.
- [ ] **No canvas Victory / Game Over overlay or Next Level button (`index.html`)**: Winning or dying only updates the small side-panel `#message` text and freezes the canvas; add clear Victory/Game Over canvas overlays and a **Next Level** prompt after clearing Level 1 or 2.
- [ ] **Level 3 spawns 4 useless Stars (`copts-engine.js`)**: `createGameState()` uses the same 12-coffin item pool (including 4 `STAR`s) for Level 3 even though Level 3 has no Vault deposit mechanic.
- [ ] **Sparse/unaligned Level 2 & 3 minimaps**: Add `edX,edY` coordinates to Level 2 & 3 `mapState` CSV rows so `getRoomGridPos()` draws clean topological minimaps matching Level 1.
- [ ] **Minor mummy loop cleanup**: Early-exit `stepMummies()` once `state.isGameOver` becomes `true`.

## Map Editor (`editor.html`) Enhancements
- [ ] Add a `Castle` metadata checkbox (for Level 3 portcullis rooms) and expose `Fuse (AND)` alongside `Fuse (OR)`.
- [ ] Add a one-click **"Playtest Map"** bridge (via `localStorage`) from `editor.html` directly into `index.html` without manual copy-pasting of `Dump JS`.

## What Already Works
- Complete 3-level game (*The Crypt*, *Wings*, *Adventure* with Castle Portcullis), 6 interactive items, 12 coffins, 3 item-stealing Ghosts, chasing Mummies with 1s grace window, Web Audio SFX + mute, Pause (`P`), Restart (`R`), and topological minimap.
- Full 4-tab Map Master Pro Studio (`editor.html`) with screenshot slicing, auto tile-size detection, drag-paint templates, A* orthogonal link routing, torus reconstruction, force-directed preview, JSON save/load, and JS export.
