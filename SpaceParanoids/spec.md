# Space Paranoids — Technical Specification (`spec.md`)

## 1. Overview
First-person 3D neon wireframe vector tank battle (`index.html`) inspired by *TRON*'s Space Paranoids, powered by a pure zero-DOM 3D physics/AI engine (`spaceparanoids-engine.js`) and a built-in Canvas 2D perspective wireframe renderer.

## 2. Project Layout
```
SpaceParanoids/
├── index.html                           # 3D wireframe Canvas renderer, 2D minimap, HUD, Web Audio synth
├── spaceparanoids-engine.js             # Pure headless 3D physics, collision, LOS raycast & AI engine
├── tests/
│   ├── spaceparanoids-engine.test.mjs   # Node unit test suite (node:test)
│   └── browser-smoke.mjs                # Automated Chromium CDP browser smoke test
├── spec.md                              # Technical specification
├── vers.md                              # Version archaeology and drift notes
├── readme.md                            # User manual
└── turf/                                # Archived v1–v4 originals (gitignored)
```

## 3. Core Mechanics & Architecture
- **Maze & World Scale**: `15 × 9` grid (`MAZE_LAYOUT`), `CELL_SIZE = 5`, `WALL_HEIGHT = 5`, `6` Recognizer enemies (`3` HP each). Player spawns in open corridor `(r=1, c=1)` facing South (`+Z`).
- **Movement & Aiming**: Tank speed `3.5 u/s`, turn speed `90°/s`, independent X/Z wall-sliding against solid wall AABBs, turret pitch `-20°` to `+35°` at `45°/s` with dynamic reticle tracking.
- **Player Ballistics**: Wireframe puck (`PROJECTILE_SPEED = 22 u/s`, `250 ms` cooldown, `3500 ms` lifetime) flies straight for `4.0` horizontal units before activating `GRAVITY = 9.8 u/s²`. Close-range shots detonate cleanly on adjacent walls instead of tunneling.
- **Recognizer AI & LOS**: Enemies continuously track the player's bearing, verify unobstructed visibility using exact 3D Ray–AABB slab intersection (`hasLineOfSight`) against all solid maze walls, and fire expanding green octagonal plasma rings (`12 u/s`, `0.3 × GRAVITY`, `10%` integrity damage, `2500 ms` cooldown, `0.15` spread).
- **Renderer**: Self-contained Canvas 2D perspective projector (`70°` vertical FOV, `Z_NEAR = 0.15` frustum clipping, linear distance fog from `15` to `70` units) plus live top-right 2D minimap with player heading indicator and Web Audio synth effects.

## 4. Verification
```bash
node --test SpaceParanoids/tests/spaceparanoids-engine.test.mjs
node SpaceParanoids/tests/browser-smoke.mjs
```
