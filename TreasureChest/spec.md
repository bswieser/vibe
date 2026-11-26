# Interactive Treasure Chests SVG — Technical Specification (`spec.md`)

## 1. Overview
Interactive SVG graphic studio demonstrating three treasure chest states (closed, parametric open, and animated opening) with live slider controls for lid foreshortening and wall height.

## 2. Project Layout
```
TreasureChest/
├── index.html                # SVG scene, range sliders, requestAnimationFrame driver
├── chest-engine.js           # Pure headless geometry & lid interpolation functions
├── tests/
│   ├── chest-engine.test.mjs # Headless Node.js unit test suite
│   └── browser-smoke.mjs     # Automated Chromium CDP smoke test
├── spec.md                   # Technical specification
├── vers.md                   # Version archaeology
├── readme.md                 # User manual
└── turf/                     # Archived original chest.htm (gitignored)
```

## 3. Verification
```bash
node --test TreasureChest/tests/chest-engine.test.mjs
node TreasureChest/tests/browser-smoke.mjs
```
