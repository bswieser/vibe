# Space Stations (EOS) — Technical Specification (`spec.md`)

> *An homage to Karl Buiter's 1987 Apple II / Commodore 64 classic **E.O.S.: Earth Orbit Stations** (Electronic Arts).*

## 1. Overview
**Space Stations (SS / EOS)** is a 100% offline, zero-dependency 8-bit retro space program and orbital station tycoon simulation. Up to 4 Space Directors (Human, AI, or All-AI Spectator) design modular orbital stations on a `12×11` docking grid, balance life support / galley-gym / power budgets, manage commercial pricing, advertising, >50% corporate sponsorships, banking, and shuttle manifests, research 16 technology trees, and expand across 30 Solar System worlds to complete any of 7 official missions.

For the exhaustive historical design reference & Appendix A–F tables, see [EOS_REBUILD_SPEC.md](EOS_REBUILD_SPEC.md).

## 2. Project Layout
```
eos/
├── index.html                  # 4-window C64/Apple II cobalt-blue retro workspace & script loader
├── css/
│   └── retro.css               # 8-bit window borders, CRT scanline toggle & responsive layout
├── js/
│   ├── data/
│   │   ├── modules.js          # All 39 orbital, commerce/research, special & advanced cargo modules
│   │   └── world.js            # 16 activities, 10 advanced station classes, 30 Solar System bodies & 7 missions
│   ├── engine/
│   │   ├── grid.js             # 12×11 orthogonal docking grid, 90° rotation, port-snap & class evaluation
│   │   ├── sim.js              # Deterministic Mulberry32 simulation engine & dispatchAction() bus
│   │   ├── ai.js               # 3-phase AI Space Director (commerce growth, tech push, mission victory)
│   │   └── storage.js          # Auto-save, 5 localStorage Mission Disks, JSON import/export & MP bridge
│   ├── audio/
│   │   └── sfx.js              # Zero-dependency Web Audio API 8-bit chiptune / SID synthesizer
│   └── ui/
│       ├── sprites.js          # Procedural 16×16 pixel-art module blueprints & scan-dithered Earth title splash
│       └── app.js              # 3-menu (Tools / Goodies / View) UI controller & keyboard bindings
├── tests/
│   ├── eos-engine.test.mjs     # Headless Node.js unit test suite (node:test)
│   └── browser-smoke.mjs       # Automated Chromium CDP end-to-end smoke test
├── spec.md                     # Vibe Hub technical specification (this file)
├── vers.md                     # Version history & Vibe integration notes
├── README.md                   # Operations manual & quick-start guide
├── EOS_REBUILD_SPEC.md         # Full 1987 E.O.S. rebuild design specification
└── reference/                  # Local research archive (1987 manual, reviews, original C64/Apple II captures)
```

## 3. Core Simulation Architecture
- **12×11 Docking Grid (`js/engine/grid.js`)**:
  - Supports multi-cell and L-shaped module footprints with `0° / 90° / 180° / 270°` clockwise rotation (`R`), cardinal docking-port matching (`N`/`E`/`S`/`W`), whole-station shifting (`Shift + Arrows`), and live resource evaluation (`Life`, `GGym`, `Power`, `Mass`).
  - Automatic station class detection: `FreeForm`, `Modular` (Command + Logistics), specializations (`Sci Lab`, `Com Base`, `Life Sci`, `Trans Base`, `Const Base`, `Class 1`), `Cargoliner`, and `Advanced` classes (`Space Hospital`, `Dry Dock`, `Settlement`, `Fuel Depot`, `Ore Mine`, `Catcher`, `Materials Plant`, `Fabrication Plant`, `Space Colony`, `Jupiter Explorer`).
- **Deterministic Action Bus (`js/engine/sim.js`)**:
  - Seeded Mulberry32 PRNG (`state.rngState`) keeps single-player, hot-seat, All-AI spectate, and replay states deterministic.
  - All mutations pass through `dispatchAction(state, directorId, action)`: module placement/removal/status changes, bulk status toggles (`G`), pricing, advertising, research goals (`Enhancement` vs `Breakthrough`), EOS Bank deposits/withdrawals/loans (`7%` savings / `10%` loans), Shuttle & SD/HLV cargo booking (`14t` / `24t`), inter-director trading, Cargoliner transit, Probe launches, and quarterly turn resolution (`advanceQuarter`).
  - Same-quarter Undo stack (optionally disabled via *Classic Irreversible Mode*).
- **Economy, Research & Solar System (`js/data/world.js`, `js/engine/sim.js`)**:
  - **16 Activities** (`Eng`, `Sci`, `Phy`, `Inf`, `Com`, `Ent`, `Res`, `For`, `Ag`, `Bio`, `Pha`, `Med`, `Tra`, `Mat`, `Fab`, `Con`) with dynamic quarterly demand, permanent advertising market-share boosts, >50% corporate Sponsorship operating discounts, and `A-00` through `F-99` tech levels.
  - **30 Worlds** across Mercury, Venus, Earth/Moon, Mars/Phobos/Deimos, Jupiter + 4 Galilean moons, Saturn + 10 moons, Uranus + 3 moons, Neptune/Triton, and Pluto, with Com Base relay requirements (Earth Com Base up to Jupiter; Jupiter Com Base for Saturn and beyond) and the 4-stage Ore-to-Space-Colony pipeline (`Ore Mine → Catcher → Materials Plant → Fabrication Plant → Space Colony`).
  - **7 Official Missions**: *Research* (2 yrs), *Dry Dock* (Race), *Shuttle!* (4 yrs), *Mars Rescue* (3.5 yrs), *Lunar Base* (Race), *Space Colony* (Grand Race), and *Search For Life* (10 yrs).
- **AI Director (`js/engine/ai.js`)**:
  - Multi-phase AI evaluates cashflow, support balance, docking topology, commercial price tuning, research transitions, shuttle reservations, and mission-specific advanced station construction.

## 4. Verification
```bash
node --test eos/tests/eos-engine.test.mjs
node eos/tests/browser-smoke.mjs
```
