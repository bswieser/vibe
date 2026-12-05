# Space Stations (EOS) — Version History (`vers.md`)

> *An homage to Karl Buiter's 1987 Apple II / Commodore 64 classic **E.O.S.: Earth Orbit Stations** (Electronic Arts).*

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **Original Inspiration (1987)** | `reference/` archive | 1987 | Karl Buiter's *E.O.S.: Earth Orbit Stations* published by Electronic Arts for Apple II and Commodore 64. Archival 16-page *Manual of Operations*, 1987–1988 *CGW* / *Compute!* reviews, and Appendix F module reference sheets preserved locally in `eos/reference/`. |
| **v1.0 — Full 8-Bit Web Rebuild** | `index.html`, `css/retro.css`, `js/**` | 2026-12-04 | Complete zero-dependency HTML5/JS/CSS reimagining titled **Space Stations (SS)**: all 39 modules, 12×11 docking grid with 90° rotation, procedural 16×16 pixel-art module blueprints, 16 activities, permanent advertising, >50% sponsors, EOS Bank, Shuttles & SD/HLVs, 30 Solar System worlds, 4-stage Ore-to-Colony pipeline, all 7 missions, 1–4 Human/AI/Spectate directors, Web Audio 8-bit SFX, CRT scanlines, and 5 localStorage Mission Disks + JSON import/export. |
| **v1.1 — Vibe Hub Integration** | `eos/` + `vibe.htm` | Current | Added Karl Buiter / *Earth Orbit Stations* homage credit to title splash, documentation, and Vibe Hub card; exposed clean `window.EOS.App` inspection hooks; added standardized `spec.md`, `vers.md`, and upgraded Operations Manual in `README.md`; built headless Node.js unit test suite (`eos/tests/eos-engine.test.mjs`), automated Chromium CDP browser smoke test (`eos/tests/browser-smoke.mjs`), and 3 live-gameplay Hub screenshots; excluded local `reference/` archive from live SFTP deploys in `deploy.py`. |

| **v1.2 — High-Res 1-Bit Monochrome Blueprints** | `eos/js/ui/sprites.js`, `eos/js/ui/app.js`, `eos/css/retro.css` | Current | Regenerated all 39 component graphics at 2× resolution (`64×64` units per tile, `768×704` station grid & 2× preview canvases) in crisp black-and-white aerospace blueprint style with MacPaint/Apple IIgs 1-bit stipple shading, geodesic spheres, flanged airlocks, photovoltaic meshes, ribbed capsules, portholes, and a full-detail docked Space Shuttle Orbiter modeled after Appendix F. |

## Architecture Notes
- Classic `<script>` loading order (`modules.js` → `world.js` → `grid.js` → `sim.js` → `ai.js` → `storage.js` → `sfx.js` → `sprites.js` → `app.js`) ensures **Space Stations** runs seamlessly both over `http://` (`server.py` / live web) and directly from `file://` with zero build step and zero external CDN calls.
- All simulation logic in `js/data/` and `js/engine/` is strictly DOM-free and deterministic via a Mulberry32 PRNG, enabling direct execution in Node.js headless unit tests.
