# Trebuchet Lab & Blueprint — Technical Specification (`spec.md`)

## 1. Overview
Interactive counterweight trebuchet physics simulator (`index.html`) paired with a 54-inch 2×4 fir throwing-arm hardware drill blueprint (`blueprint.html`).

## 2. Project Layout
```
Trebuchet/
├── index.html                     # Live Canvas simulator, parameter sliders, localStorage designs
├── trebuchet-engine.js            # Pure headless Verlet physics engine & blueprint generator
├── blueprint.html                 # 54" 2x4 throwing arm SVG drill map & hardware notes
├── tests/
│   ├── trebuchet-engine.test.mjs  # Headless physics & scaling unit test suite
│   └── browser-smoke.mjs          # Automated Chromium CDP smoke test (simulator + blueprint)
├── spec.md                        # Technical specification
├── vers.md                        # Version archaeology
├── readme.md                      # User manual
└── turf/                          # Archived pie.htm and trbb.htm originals (gitignored)
```

## 3. Physics Model
- Fixed-timestep Verlet sling constraint (`DT = 1/600 s`, `G = 32.174 ft/s²`).
- Counterweight gravitational torque balanced against beam inertia, damping, and sling tension reaction torque.
- Automatic pouch release when beam passes `-45°`, pouch lifts above `0.25 × h`, and projectile velocity vector crosses `pinAngle`.
- Headless predictor runs up to `2400` substeps (4.0 simulated seconds) to display real-time range, efficiency, and input potential energy as sliders move.

## 4. Verification
```bash
node --test Trebuchet/tests/trebuchet-engine.test.mjs
node Trebuchet/tests/browser-smoke.mjs
```
