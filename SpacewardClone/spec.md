# Spaceward Ho! Lite — Technical Specification (`spec.md`)

## 1. Overview
Turn-based 4X galactic strategy game inspired by *Spaceward Ho!*, featuring a 2000×1500 scrollable star map, floating interactive minimap, planetary economy & mining management, four research tracks, drag-and-drop fleet navigation, colonization, fleet-vs-fleet combat, and a Klingon AI opponent.

## 2. Project Layout
```
SpacewardClone/
├── index.html                      # Canvas renderer, minimap, HUD controls & input wiring
├── spaceward-engine.js             # Pure headless SpacewardGame, Player, Planet & Fleet classes
├── tests/
│   ├── spaceward-engine.test.mjs   # Headless Node.js unit test suite
│   └── browser-smoke.mjs           # Automated Chromium CDP end-to-end smoke test
├── spec.md                         # Technical specification
├── vers.md                         # Version archaeology
├── readme.md                       # User manual
└── turf/                           # Archived original sc1.htm and sc2.htm snapshots (gitignored)
```

## 3. Core Mechanics & Formulas
- **Galaxy Map**: `2000 × 1500` coordinate space containing 8 named core worlds (Earth, Vulcan, Andoria, Qo'noS, Rura Penthe, Bajor, Xindus, Cardassia) plus 20 procedurally generated worlds (`Alpha-1`..`Upsilon-1`) separated by at least 75px.
- **Economy & Mining**:
  - Profitable planets (`0.4 <= gravity <= 2.5`) earn `floor(population * (2.5 / (gravity + 0.1)) * tempMultiplier)` Money/turn (`1.2` for 50°–90°, else `0.6`); unprofitable colonies cost `10` Money/turn upkeep.
  - Population grows each turn up to `1000` (`+3%` base, `+8%` if profitable, `+4%` bonus if temperature is 60°–80°).
  - Active mining extracts `max(1, floor(population / 10))` Metal/turn while reserves remain.
- **Research & Technology**:
  - Four tracks (`range`, `speed`, `weapons`, `shields`) with base level-up costs `500 / 400 / 600 / 700` scaling by `1.5^(level - 1)`.
  - Max research budget per turn is `min(500, floor(money * 0.20))`; slider allocations normalize proportionally so total spending never exceeds the cap.
- **Ship Classes & Tech Scaling**:
  - **Scout**: `100M / 50Fe` — Base Range `300`, Speed `60`, Weapons `5`, Shields `4`.
  - **Fighter**: `250M / 120Fe` — Base Range `250`, Speed `50`, Weapons `10`, Shields `8`.
  - **ColonyShip**: `500M / 200Fe` — Base Range `200`, Speed `40`, Weapons `1`, Shields `1`. Consumed on arrival at an unowned world to establish a colony (`pop = 10`).
  - Effective stats scale per tech level: Range `+25%/lvl`, Speed `+20%/lvl`, Weapons `+30%/lvl`, Shields `+30%/lvl`.
- **Combat**: When a fleet arrives at a planet with hostile stationed fleets, damage is compared via `max(0, attacker.weaponPower - defender.shieldPower)` vs `max(0, defender.weaponPower - attacker.shieldPower)`, with a randomized tiebreaker on equal damage.

## 4. Verification
```bash
node --test SpacewardClone/tests/spaceward-engine.test.mjs
node SpacewardClone/tests/browser-smoke.mjs
```
