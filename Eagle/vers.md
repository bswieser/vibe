# Version History — Eagle One Mk-IX (`Eagle`)

## v1.1.0 — Vibe Hub Portal Integration (2026-12-26)
- **Relative Subpath Bundle**: Updated `vite.config.ts` (`base: './'`) and `Eagle.3ds` loader URLs (`'./Eagle.3ds'`) so the built app serves cleanly from `/Eagle/index.html` with zero broken paths and 100% offline execution.
- **Automation & Telemetry Hook**: Exposed `window.__EAGLE_VIEWER__` (`viewer`, `setViewMode`, `getMissionSnapshot`) from `src/main.ts` for headless CDP verification and multi-angle hub screenshot capture.
- **Standardized Vibe Documentation**: Added `spec.md`, `vers.md`, and `readme.md`.
- **Automated Test Suite**: Added headless unit tests (`tests/eagle-mission.test.mjs`) validating bundle integrity, `Eagle.3ds` binary header, UI DOM contract, and C2-continuous lunar orbit math, plus a Chromium CDP WebGL smoke test (`tests/browser-smoke.mjs`).
- **Hub & Deploy Integration**: Registered as the 55th project in `vibe.htm` with 3 custom gameplay/hangar screenshots (`tests/capture-all-screenshots.mjs`) and updated `deploy.py` to exclude TypeScript sources (`src/`, `*.ts`, `package.json`, `tsconfig.json`) from SFTP deployment.

## v1.0.0 — Standalone Space: 1999 Studio Viewer & Lunar Orbit Demo
- Initial Vite + TypeScript + Three.js implementation featuring the 108k-triangle studio `Eagle.3ds` model via `FixedTDSLoader`, procedural fallback model, 4 mission pods (`Passenger`, `Cargo`, `Rescue`, `Lab`), exploded & wireframe inspection, Hangar Pad 2 presets, and the full 68-second C2-continuous Lunar Orbit Demo with POV, Chase, Drone, and Hangar cameras.
