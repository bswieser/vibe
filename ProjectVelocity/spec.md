# Project Velocity — Technical Specification (`spec.md`)

## 1. Overview
Human-AI investment research mission control dashboard combining a raw market data dropzone, dynamic AI prompt template pad, editable analysis review pane, and an interactive `localStorage`-persisted watchlist.

## 2. Project Layout
```
ProjectVelocity/
├── index.html                    # Glassmorphism Tailwind dashboard UI
├── velocity-engine.js            # Pure headless prompt builder & watchlist CRUD engine
├── tests/
│   ├── velocity-engine.test.mjs  # Headless Node.js unit test suite
│   └── browser-smoke.mjs         # Automated Chromium CDP smoke test
├── spec.md                       # Technical specification
├── vers.md                       # Version archaeology
├── readme.md                     # User manual
└── turf/                         # Archived original cash.htm (gitignored)
```

## 3. Verification
```bash
node --test ProjectVelocity/tests/velocity-engine.test.mjs
node ProjectVelocity/tests/browser-smoke.mjs
```
