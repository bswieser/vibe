# E.O.S.: Earth Orbit Stations — Complete Game Design & Rebuild Specification

> **Based on primary archival sources:** Original 1987 Electronic Arts *Manual of Operations* (`eosmanualc64.pdf`), original C64 & Apple II screenshots, module docking sheet (`modules.PNG`), and contemporary 1987–1988 reviews from *Computer Gaming World* (#40), *Compute!* (#93), and *Compute!'s Gazette* (#54).

---

## 1. Executive Summary & Design Identity

**E.O.S.: Earth Orbit Stations** (designed & programmed by Karl Buiter, produced by Joe Ybarra, published by Electronic Arts in 1987 for Apple II and Commodore 64) is a **hard-science, turn-based commercial space-program simulation and economic strategy game** for 1–4 players (human and/or AI).

### What Makes EOS Unique
1. **Commercial Space, Not Military Sci-Fi:** Zero combat, zero aliens shooting lasers. Players are private **Space Directors** chartered by the Federation of Earth Orbit Stations starting in **Spring 1996**, grounded in realistic 1980s NASA 50-year space-development plans.
2. **Spatial Engineering Puzzle Meets Quarterly Corporate Finance:** Every station is assembled tile-by-tile on a **12 × 11 grid** where modules have strict directional **docking ports**, **irreversible placement** (in classic mode), and strict **Life / Galley & Gym / Power** resource budgets.
3. **Dual-Use Modules (Commerce vs. Research):** Non-support modules can flip any quarter between **Commerce** (generating cash by pricing services into a dynamic 16-sector supply-and-demand market) and **Research** (generating Enhancements or risky 4× Breakthroughs to climb a multi-branch tech tree).
4. **Escalating Scale from LEO to the Outer Solar System:** Short scenarios take 2 years (8 quarters) in Low Earth Orbit; grand campaigns span 10+ years, culminating in Dry Docks, interplanetary Cargoliners, Lunar Ore Mines + Mass Drivers + Catchers + Materials/Fabrication Plants building an O'Neill-style Space Colony, or searching the moons of Jupiter and Saturn for extraterrestrial life.

---

## 2. Core Game Loop & Time Structure

### 2.1 Calendar & Turn Cadence
- **Start Date:** `Spring 1996` (Quarter 0) for all 7 missions.
- **Turn Increment:** 1 **Fiscal Quarter** (`Spring` → `Summer` → `Fall` → `Winter`).
- **Time-Limited Missions:** Run until the *start* of the specified final quarter (no player actions occur in the final quarter itself; victory evaluation fires immediately on entering that quarter).
- **Post-Victory Sandbox:** After a winner is declared, players may continue playing indefinitely for as many quarters as desired.

### 2.2 Players & Turn Order
- **Player Slots:** Up to **4 Space Directors** (Human, Computer AI, or Empty/Ignored).
- **Dynamic Drop-In / AI Takeover:** New human or computer Directors can be added at any quarter via `Tools → Players`, and human players can be handed over to Computer AI mid-game.
- **Flexible Intra-Quarter Turns:** Directors choose their player slot from `Players` to act. In classic hot-seat mode, turns may be taken in any order, and a Director may re-enter their turn after another player acts (useful for negotiating trades) before anyone clicks **Next Quarter**.
- **Modern Multiplayer Note:** For online or simultaneous play, lock intra-quarter actions per player with an explicit "Ready / End Quarter" commit, plus an optional bilateral trade modal.

### 2.3 Canonical Quarter Checklist (Player Turn)
1. Review **Income Summary** (last quarter profits, operating expenses, bank savings/loans, Cash On Hand `COH`).
2. Read **EOS News** (dynamic module/operating price changes, market rumors, shuttle events, breakthroughs, emergency loan notices).
3. Inspect **Commerce → Activities** (16 market sectors, current Demand Index, delta from last quarter, 4-color trend code) and optionally purchase permanent **Advertising**.
4. Inspect **Commerce → Modules** (percentage utilization last quarter, current asking price, expected vs. received revenue, operating cost, net profit) and adjust asking prices (`Chrg Up` / `Chrg Dn`).
5. Inspect **Research → Modules & Activities** (Enhancements/Breakthroughs achieved, accumulated tech points, active Sponsors) and toggle per-module **Research Goal** (`Enhancements` vs. `Breakthroughs`).
6. Open **Stations** (up to **32 stations** per Director):
   - Start new stations (requires **0 bank loan debt** and **250+ credits** license reserve; max `1 + count(Trans Bases)` new stations per quarter).
   - Buy, rotate (`90°` increments), and dock **New Modules** (or place modules arriving via Shuttle if `Shuttles ON`).
   - Toggle each module's operational status (`Active` / `Inactive` for support; `Commerce` / `Research` / `Inactive` for functional modules; hotkey `G` applies status to all modules of the same type).
   - Convert stations to **Advanced Classes** or **Cargoliners**, set destinations via **Planets**, and deliver cargo (`Deliver` + `G` for bulk delivery of a cargo type).
7. Schedule **Shuttles** (if `Shuttles ON`): buy modules 1+ quarters ahead and load them onto scheduled Shuttle / SD-HLV flights within tonnage capacity.
8. Launch **Probes** (if unlocked/mission applicable): select destination planet/moon.
9. Manage **Goodies → EOS Bank** (deposit excess cash at 7%/qtr, borrow up to credit limit at 10%/qtr, or pay off loans) and optional **Trades** (cash, tech points, or delivered modules).
10. End Turn → **Next Quarter** triggers the deterministic quarter-resolution engine.

---

## 3. Station Grid, Placement & Structural Rules

### 3.1 Grid Geometry (Measured from Original C64 320×200 Build)
- **Viewport Grid:** **12 columns × 11 rows** (`192 × 176 px` at `16 × 16 px` per tile).
- **Station Shifting:** `Goodies → Station Up / Down / Left / Right` shifts the entire placed station by 1 tile in any direction as long as no occupied tile leaves the `12 × 11` bounds.
- **No Overlap:** Every tile in a module's occupied mask must be empty (`grid[x][y] == null`).
- **Docking Connectivity Rule:**
  - The **first module** placed on a Free Form station may be placed anywhere inside the `12 × 11` grid.
  - Every **subsequent module** must have **at least one docking port** aligned directly opposite an existing placed module's docking port on an adjacent edge:
    - Module cell `(x, y)` with port `N` connects to `(x, y-1)` with port `S` (and symmetrically `E ↔ W`).
  - **Rotation:** `Rotate It` rotates both the module's occupied tile mask and all port directions clockwise by `90°` (`N → E → S → W`).
  - **Permanence:** In authentic Classic Mode, **once a module is placed, it cannot be removed or moved**. *(Modern Mode recommendation: allow undo within the same quarter before committing turn, or paid deconstruction.)*

### 3.2 Station Support Resource Model
Every modular station tracks **3 local capacity pools** (viewed via `Tools → Life/Pwr`):
1. **Life (`Life`)** — Life support & crew quarters capacity. Functional modules also report `Crew = |Life_used|` (e.g., Shuttle Port uses 5 Life → requires 5 Crew).
2. **Galley & Gym (`GGym`)** — Crew food, recreation, and physical conditioning capacity.
3. **Power (`Pwr`)** — Electrical power generation vs. consumption.

**Operational Validity Rules:**
- **Inactive modules** consume `0 Life`, `0 GGym`, `0 Power`, and produce `0` revenue / `0` research (check whether operating cost still applies or drops—in EOS, inactive modules still incur base/partial upkeep or zero support load; recommended implementation: inactive modules consume 0 Life/GGym/Power and 0% output, with configurable 0% or 50% upkeep).
- **Support Modules** (`Command`, `Logistics`, `Life A/B/LH2`, `Galley & Gym`, `Station Power`, `Solar Collector`, `Short/Long Connectors`) are set to `Active` (Support) or `Inactive`.
- **Minimum Viable Basic Station** (Manual p. 2):
  - `1 Command` (`25 cr`, `0/0/0`)
  - `1 Logistics` (`15 cr`, `0/0/0`)
  - `1 Station Power` (`10 cr`, `0/0/+35`) or `Solar Collector` (`60 cr`, `0/0/+100`)
  - `1 Life A` (`10 cr`, `+4/0/-5`) or `Life B` (`18 cr`, `+8/0/-10`)
  - `1 Galley & Gym` (`25 cr`, `0/+24/-10`)
  - `1+ Short/Long Connector` (`5` / `8 cr`, `0/0/0`)
  - *Net base surplus with Life A + Station Power:* `+4 Life`, `+24 GGym`, `+20 Power` (cost: `90 cr`, upkeep: `18 cr/qtr`). With Life B: `+8 Life`, `+24 GGym`, `+15 Power` (cost: `98 cr`, upkeep: `19.6 cr/qtr`).
- **Resource Deficit Enforcement:** A module cannot be activated to `Commerce` or `Research` (or operates at 0% efficiency) if total station `Life < 0`, `GGym < 0`, or `Power < 0`, or if `Command` / `Logistics` are missing/inactive.

### 3.3 Module Visual Status Color Coding (From Original C64 Screenshots)
- **White:** Support / Active structural modules (and Inactive non-support modules).
- **Light Green:** Module set to **Commerce**.
- **Light Blue / Periwinkle:** Module set to **Research**.

---

## 4. Complete Catalog of All 39 Modules

All numeric stats below are verified directly against **Appendix A (Manual pp. 9–10)** and module sprites/ports against **Appendix F (`reference/screenshots/modules.PNG`)**.
*Note: `Cost Buy` and `Cost Op` are starting base values (Spring 1996); both drift dynamically during gameplay and are announced in EOS News.*

### 4.1 Support Modules (9) — Station Class: `All Mod`

| ID | Module Type | Cost Buy | Cost Op | Base Chrg | Life | GGym | Power | Mass (t) | Tech Prereq | Footprint (W×H) | Docking Ports at 0° `(x,y): dirs` |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---|---|---|
| 1 | **Command** | 25.0 | 5.0 | — | 0 | 0 | 0 | 2 | None | 2×1 | `(0,0): W,N,S`; `(1,0): E` |
| 2 | **Logistics** | 15.0 | 3.0 | — | 0 | 0 | 0 | 2 | None | 2×1 | `(0,0): W` |
| 3 | **Station Power** | 10.0 | 2.0 | — | 0 | 0 | +35 | 1 | None | 2×1 | `(0,0): W` |
| 4 | **Life A** | 10.0 | 2.0 | — | +4 | 0 | -5 | 1 | None | 1×1 | `(0,0): W,E` |
| 5 | **Life B** | 18.0 | 3.6 | — | +8 | 0 | -10 | 2 | None | 2×1 | `(0,0): W`; `(1,0): E` |
| 6 | **Life LH2** | 12.0 | 2.4 | — | +16 | 0 | -15 | 2 | Con A-50 | 3×1 | `(0,0): W` |
| 7 | **Galley & Gym** | 25.0 | 5.0 | — | 0 | +24 | -10 | 2 | None | 2×1 | `(0,0): W` |
| 8 | **Short Connector** | 5.0 | 1.0 | — | 0 | 0 | 0 | 1 | None | 1×1 | `(0,0): N,S,E,W` |
| 9 | **Long Connector** | 8.0 | 1.6 | — | 0 | 0 | 0 | 2 | None | 2×1 | `(0,0): W,N,S`; `(1,0): E,N,S` |

### 4.2 Commerce & Research Modules (18)

| ID | Module Type | Cost Buy | Cost Op | Base Chrg | Life | GGym | Power | Mass (t) | Tech Prereq | Station Class | Activities | Footprint (W×H) | Docking Ports at 0° `(x,y): dirs` |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---|---|---|---|---|
| 10 | **Solar Collector**\* | 60.0 | 2.0 | 20.0 | 0 | 0 | +100 | 4 | None | All Mod | Eng | 4×2 | `(0,1): W` |
| 11 | **Energy Platform** | 30.0 | 2.5 | 23.0 | -1 | -1 | -20 | 2 | Eng A-50 | Sci | Eng | 2×2 (L) | `(0,1): W` |
| 12 | **Chemical Lab** | 26.0 | 2.5 | 18.0 | -3 | -3 | -10 | 2 | None | Sci | Sci, Mat | 2×1 | `(0,0): W` |
| 13 | **Computer Lab** | 40.0 | 4.0 | 31.0 | -4 | -4 | -20 | 4 | None | Sci | Inf | 2×2 | `(0,0): N`; `(0,1): W,S` |
| 14 | **Communications** | 36.0 | 2.5 | 16.0 | -1 | -1 | -20 | 2 | None | Com | Inf, Com, Ent | 1×1† | `(0,0): W` |
| 15 | **Deep Space Relay** | 40.0 | 3.0 | 30.0 | -2 | -2 | -20 | 4 | Com A-50 | Com | Com | 2×2 | `(0,1): W` |
| 16 | **Space Telescope** | 37.0 | 4.0 | 27.0 | -4 | -4 | -20 | 4 | None | Sci | Sci, Phy | 2×2 | `(0,1): W`; `(1,1): E` |
| 17 | **Weather Center** | 17.0 | 1.5 | 10.0 | -2 | -2 | -5 | 1 | None | Sci | Phy, Ag | 1×1 | `(0,0): W` |
| 18 | **Resource Platform** | 21.0 | 1.5 | 10.0 | -1 | -1 | -10 | 2 | None | Life | Res, For, Ag | 2×1 | `(0,0): W` |
| 19 | **Forestry Lab** | 14.0 | 1.0 | 10.0 | -1 | -1 | -5 | 1 | For A-50 | Life | Res, For | 1×1 | `(0,0): W` |
| 20 | **Agriculture Lab** | 56.0 | 6.5 | 40.0 | -5 | -5 | -40 | 4 | Ag A-50 | Life | Res, Ag | 3×2 | `(0,1): W` |
| 21 | **Biology Lab** | 36.0 | 2.5 | 26.0 | -3 | -3 | -10 | 2 | Sci A-50 | Life | Sci, Bio, Pha | 2×1 | `(0,0): W`; `(1,0): E` |
| 22 | **Pharmaceutic Lab** | 32.0 | 2.5 | 20.0 | -3 | -3 | -10 | 2 | None | Life | Pha, Med | 2×1 | `(0,0): N,S` |
| 23 | **Shuttle Port** | 77.0 | 9.5 | 74.0 | -5 | -5 | -70 | 4 | None | Tra | Tra | 4×3 | `(0,2): W` |
| 24 | **Space Tug** | 23.0 | 1.5 | 19.0 | -1 | -1 | -10 | 2 | Tra B-00 | Tra | Tra | 2×1 | `(0,0): W` |
| 25 | **Space Alloys Lab** | 44.0 | 4.0 | 33.0 | -4 | -4 | -20 | 4 | Mat B-00 | Con | Mat | 2×2 | `(0,0): N`; `(0,1): W`; `(1,1): E` |
| 26 | **Fabrication Lab** | 41.0 | 4.0 | 29.0 | -4 | -4 | -20 | 4 | Con B-00 | Con | Con, Fab | 2×2 | `(0,1): W`; `(1,1): E` |
| 27 | **Building Platform** | 34.0 | 2.5 | 26.0 | -2 | -2 | -20 | 2 | None | Con | Con | 2×2 (L) | `(0,1): W` |

*\* **Solar Collector** is a hybrid: it supplies `+100 Power` to the station AND can be switched to `Commerce` (selling power) or `Research` (researching Energy).*
*† **Communications** occupies a `1×1` docking core tile with diagonal antenna booms visually overhanging adjacent tiles.*

### 4.3 Advanced Station Cargo Modules & Propulsion (12)

All 11 cargo modules (#28–#38) share the generic `a Cargo Module` `2×1` sprite (`(0,0): W` port) when loaded onto a Cargoliner, or are delivered directly in LEO.

| ID | Module Type | Cost Buy | Cost Op | Base Chrg | Life | GGym | Power | Mass (t) | Tech Prereq | Target Class | Activities |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---|---|---|
| 28 | **Space Hospital** | 60.0 | 50.0 | 100.0 | +2 | +2 | +40 | 2 | Med B-50 | Spa Hos | Pha, Med |
| 29 | **Dry Dock** | 10.0 | 7.0 | 0 | +2 | +2 | +20 | 2 | Con B-50 | Dry Doc | — |
| 30 | **Settlement Life** | 20.0 | 10.0 | 0 | +4 | +4 | +10 | 2 | Fab C-00 | Setl | — |
| 31 | **Settlement Power** | 15.0 | 2.0 | 0 | 0 | 0 | +20 | 2 | Eng C-00 | Setl | — |
| 32 | **Mine/Ore** | 35.0 | 14.0 | 0 | -1 | -1 | -5 | 2 | Res C-00 | Setl | — |
| 33 | **Mass Driver** | 50.0 | 8.0 | 0 | -1 | -1 | -15 | 2 | Phy C-00 | Mass Dr | — |
| 34 | **Catcher** | 25.0 | 15.0 | 0 | +1 | +1 | +100 | 2 | Tra C-50 | Cat | — |
| 35 | **Materials Plant** | 35.0 | 25.0 | 0 | +2 | +2 | +25 | 2 | Mat D-00 | Mat | — |
| 36 | **Fabrication Plant** | 30.0 | 21.0 | 0 | +2 | +2 | +20 | 2 | Fab D-00 | Fab | — |
| 37 | **Space Colony** | 70.0 | 44.0 | 0 | +25 | +25 | +100 | 2 | Con D-00 | Spa Col | — |
| 38 | **Jupiter Explorer** | 25.0 | 14.0 | 0 | +1 | +1 | +30 | 2 | Tra C-00 | Jup Exp | — |
| 39 | **Propulsion Unit** | 55.0 | 20.0 | 0 | 0 | 0 | -30 | 4 | Tra B-50 | Car, Jup | — (`2×3`, `(0,1): W`) |

---

## 5. Station Classes, Specialization Bonuses & Advanced Construction

### 5.1 Modular Station Classes (Appendix B & C)
All operational modular stations require at least `1 Command` + `1 Logistics` + connectors + sufficient `Life`/`GGym`/`Power`.

| Station Class | Qualification Requirement | Mechanical Effect / Bonus |
|---|---|---|
| **Free Form** | 0 installed modules | Empty station slot; can become Modular OR converted to an Advanced Station shell |
| **Class 2** | `1 Command` + `1 Logistics` | Standard modular station (no class bonus yet) |
| **Sci Lab** | `≥ 7` Science modules (`Energy Platform`, `Chemical Lab`, `Computer Lab`, `Space Telescope`, `Weather Center`) | Increases probability of **Breakthroughs** in research |
| **Com Base** | `≥ 7` Communications modules (`Communications`, `Deep Space Relay`) | Comms relay for up to **7 Probes** or **3 Stations** out to Jupiter; a Com Base in the **Jupiter system** relays for Saturn and beyond |
| **Life Sci** | `≥ 7` Life Science modules (`Resource Platform`, `Forestry Lab`, `Agriculture Lab`, `Biology Lab`, `Pharmaceutic Lab`) | Increases **Percentage Use** across all Commerce modules |
| **Trans Base** | `≥ 3 Shuttle Ports` **OR** `≥ 7 Space Tugs` | Each Trans Base grants **+1 extra new station license per quarter** |
| **Const Base** | `≥ 7` Construction modules (`Space Alloys Lab`, `Fabrication Lab`, `Building Platform`) | Increases **Breakthrough** chance in Advanced Station techs (`Materials`, `Fabrication`, `Construction`) |
| **Class 1** | Qualifies for **any 2 or more** of the 5 specialized classes above | Combines all qualified class bonuses |
| **Cargoliner** | Functioning **Dry Dock** + Class 1/2 station + `1 Propulsion Unit` + loaded cargo modules (converted via `New Class → Advanced → Cargoliner`) | Interplanetary freighter/explorer; carries cargo beyond LEO (and if qualifying as `Sci Lab` / `Life Sci` / `Const Base`, generates major exploration discoveries!) |

### 5.2 Advanced Stations & Cargo Recipes
To construct an Advanced Station: start with a **Free Form** station → `Tools → Station Icon → New Class → Advanced → <Class>` → choose destination via `Planets` (stations go in **orbit**, settlements go on the **surface**; class/destination remain mutable until the first cargo module is delivered).
- **LEO destinations:** Buy and `Deliver` cargo modules directly (or via Shuttles if `Shuttles ON`).
- **Non-LEO destinations:** Must be transported and delivered by a **Cargoliner**.

| Advanced Station | Required Cargo Deliveries | Default Placement | Effect |
|---|---|---|---|
| **Space Hospital** | `12 Space Hospital` | Orbit (Mars in Mars Rescue) | Generates high revenue (`Base 100.0`) & `Pha, Med` research; wins *Mars Rescue* |
| **Dry Dock** | `20 Dry Dock` | Low Earth Orbit | Enables building **Cargoliners** and **Jupiter Explorers**; wins *Dry Dock* |
| **Settlement** | `4 Settlement Life` + `8 Settlement Power` | Surface (any planet/moon) | Highest discovery yield in *Search For Life*; wins *Lunar Base* |
| **Fuel Depot** | `4 Settlement Life` + `8 Settlement Power` + `8 Mine/Ore` | Surface (any planet/moon) | Refuels visiting Cargoliners to `20 fuel` in 1 quarter; bonus pts in *Lunar Base* |
| **Ore Mine** | `4 Settlement Life` + `8 Settlement Power` + `8 Mine/Ore` + `16 Mass Driver` | Surface (Moon/world) | Produces `1 ore/qtr` and catapults it to Catcher; bonus pts in *Lunar Base* |
| **Catcher** | `8 Catcher` | Orbit | Catches & relays `1 ore/qtr` from Ore Mine to Materials Plant |
| **Materials Plant** | `32 Materials Plant` | Orbit | Processes up to `4 ore/qtr` from Catcher → Fabrication Plant |
| **Fabrication Plant** | `40 Fabrication Plant` | Orbit | Processes up to `4 ore/qtr` from Materials Plant → Space Colony |
| **Space Colony** | `100 Space Colony` + `40 processed ore`\* | Orbit | Wins *Space Colony* mission |
| **Jupiter Explorer** | `15 Jupiter Explorer` in LEO + functioning **Dry Dock** | Built in LEO, launched anywhere | Fast scout ship (`2×` Cargoliner/Probe speed), no refueling required, earns mission points & discoveries |

> **Original Manual Errata Flag:** Manual Chapter 2 (p. 8) writes *"100 units of processed ore and 40 Space Colony cargo modules"*, whereas Appendix B (p. 11) writes *"100 Space Colony cargo modules and 40 tons of processed ore"*. Make this configurable in scenario JSON (defaulting to Appendix B's `100 modules + 40 ore`, or Chapter 2's `40 modules + 100 ore` as a "Classic P8" toggle).

---

## 6. Economic & Market Simulation Engine

### 6.1 The 16 Market / Research Activities
Confirmed in exact UI order from `earth-orbit-stations_04.png` and `10.png`:

| # | Activity | Code | Contributing Modules |
|---:|---|---|---|
| 1 | **Energy** | `Eng` | Solar Collector, Energy Platform |
| 2 | **Sciences** | `Sci` | Chemical Lab, Space Telescope, Biology Lab |
| 3 | **Physics** | `Phy` | Space Telescope, Weather Center |
| 4 | **Information** | `Inf` | Computer Lab, Communications |
| 5 | **Communications** | `Com` | Communications, Deep Space Relay |
| 6 | **Entertainment** | `Ent` | Communications |
| 7 | **Resources** | `Res` | Resource Platform, Forestry Lab, Agriculture Lab |
| 8 | **Forestry** | `For` | Resource Platform, Forestry Lab |
| 9 | **Agriculture** | `Ag` | Weather Center, Resource Platform, Agriculture Lab |
| 10 | **Biology** | `Bio` | Biology Lab |
| 11 | **Pharmaceutics** | `Pha` | Pharmaceutic Lab, Biology Lab, Space Hospital |
| 12 | **Medical** | `Med` | Pharmaceutic Lab, Space Hospital |
| 13 | **Transportation** | `Tra` | Shuttle Port, Space Tug |
| 14 | **Materials** | `Mat` | Chemical Lab, Space Alloys Lab |
| 15 | **Fabrication** | `Fab` | Fabrication Lab |
| 16 | **Construction** | `Con` | Building Platform, Fabrication Lab |

### 6.2 Demand Index & Market Trend Colors
- Every Activity `a` has a floating-point **`demandIndex[a]`**, initialized at **`200.0`** in Spring 1996.
- Each quarter, `demandIndex[a]` undergoes a mean-reverting random walk + news-event shocks (clamped e.g. `[50.0, 600.0]`, typical fluctuations `±5%` to `±25%` per quarter; screenshots show Agriculture reaching `470.7`, `+56.2`).
- **4-Color Trend Indicator** (from `earth-orbit-stations_04.png`):
  - **Light Green:** `deltaPct > +10%` ("Demand Up over 10%")
  - **Periwinkle Blue:** `0% <= deltaPct <= +10%` ("Demand Up or Even")
  - **Magenta/Pink:** `-10% <= deltaPct < 0%` ("Demand Down")
  - **Maroon/Dark Red:** `deltaPct < -10%` ("Demand Down over 10%")

### 6.3 Pricing, Supply/Demand & Utilization Formula
For any module type `m` associated with activities `A(m)`:
1. **Fair Market Price:**
   $$\text{avgIndex}(m) = \frac{1}{|A(m)|}\sum_{a \in A(m)} \text{demandIndex}[a]$$
   $$\text{fairPrice}(m) = \text{baseCharge}(m) \times \frac{\text{avgIndex}(m)}{200.0}$$
   *(Matches Manual p. 4: "If Science and Materials both go to 400, you can probably double the asking price for Chemical Lab products. If they fall to 100, you can probably only get half the base price.")*
2. **Market Capacity (Supply Saturation):**
   - Each activity has a total quarterly market demand capacity proportional to `demandIndex[a]` (e.g., `marketSlots(a) = baseSlots * (demandIndex[a] / 200.0)`).
   - When total active Commerce modules across all players exceed `marketSlots`, market share is allocated preferentially to **lower-priced** (better value-ratio `askPrice / fairPrice`) providers first, then proportionally among tied bids.
3. **Price Elasticity:**
   - Pricing above `fairPrice(m)` reduces utilization smoothly (e.g., `priceFactor = clamp(1.0 - k * (askPrice / fairPrice - 1.0), 0, 1)` where `k ≈ 1.5–2.0`).
   - Undercutting a competitor steals utilization from higher-priced competitors.
4. **Advertising Modifier (when `Ads ON`):**
   - Advertising is purchased per Activity `a` and persists for the **entire remainder of the mission**!
   - Every **10 credits** spent on advertising in Activity `a` grants **`+1%` Percentage Use** to the buyer and **`-1%` Percentage Use** to competitors, **capped at `±50%`** (`500 credits` max effective spend per activity).
   - Can be countered by competitors spending on ads or aggressively undercutting price.
5. **Life Sci Station Bonus:**
   - Each operational **Life Sci** station increases Commerce utilization across the Director's modules (e.g., `+5%` to `+10%` additive bonus, capped at `100%` utilization).
6. **Quarterly Module P&L:**
   - `expectedIncome = countInCommerce * askPrice`
   - `receivedIncome = expectedIncome * (percentUse / 100.0)`
   - `totalOpCost = countInCommerce * currentOpCost(m)`
   - `netProfit = receivedIncome - totalOpCost`

### 6.4 Dynamic Cost Inflation
As shown in `earth-orbit-stations_12.png` (Shuttle Port rising from `77.0 buy / 9.5 op` to `104.8 buy / 12.3 op`) and `08.png` (Weather Center rising from `1.5 op` to `1.9 op`), module purchase and operating costs drift upward (or shift via EOS News events) over multi-year missions. Implement a per-quarter inflation/cost-index multiplier (`~1%–3%` per quarter + occasional sector-specific news shocks).

### 6.5 EOS Bank, Sponsors, Trading & Bankruptcy
- **Savings Account:** Leftover cash deposited into EOS Bank earns **7% interest per quarter**.
- **Loans:** Borrow at **10% interest per quarter**.
  - **Credit Limit:** Scales dynamically with recent gross/net income (e.g., `creditLimit = max(100, 3.0 * trailingQuarterlyRevenue)`).
  - **Station License Lock:** **All loans must be fully repaid (`loanBalance == 0`)** AND the player must hold **`≥ 250 credits`** before the Federation grants a license for a new station.
  - **Emergency Auto-Loan:** If end-of-quarter operating expenses + interest push Cash On Hand below `0`, the EOS Bank automatically issues an emergency loan (announced in EOS News!) if within credit limit.
  - **Bankruptcy:** If negative cash exceeds maximum credit limit (or sustained insolvency occurs), the Director goes bankrupt and forfeits their station / loses the mission.
- **Commercial Sponsors (`Sponsors ON`):**
  - If a Director accounts for **`> 50%`** of all active Research effort (modules in Research) in Activity `a` across all players, a corporate sponsor covers **100% of quarterly operating costs** for that Director's research modules contributing to Activity `a`.
- **Player-to-Player Trading (`Goodies → Trade`):**
  - Directors can transfer **Cash**, **Technology Points** (for a selected Activity), or **Modules** (especially spare delivered Shuttle modules) to another Director.
  - *Classic rule:* EOS does **not** enforce bilateral escrow—payment is on the honor system (which enables backstabbing in 3–4 player games!). Modern mode can optionally offer an atomic trade-offer toggle.

---

## 7. Research & Technology Tree

### 7.1 Tech Level Representation
Verified from `eosmanualc64.pdf` and `earth-orbit-stations_10.png` / `11.png`:
- Every Activity has an independent Tech Level displayed as **`<Letter>-<TwoDigits>`**:
  - `A-00` (starting level, `0`) → `A-50` (`50`) → `B-00` (`100`) → `B-50` (`150`) → `C-00` (`200`) → `C-50` (`250`) → `D-00` (`300`), etc.
  - Internally: store integer `techLevel` (`0..400+`) where `letter = ['A','B','C','D','E'][floor(lvl / 100)]`, `sub = lvl % 100`.
- Each Activity defines `techPointsPerLevel` (e.g., `Pharmaceutics = 20 Tech Points per Level`, from `earth-orbit-stations_10.png`). Total accumulated Tech Points across all 16 activities determine victory in *Research* and *Shuttle!* missions.

### 7.2 Enhancements vs. Breakthroughs
Each quarter, for each module type `m` with `N` units set to **Research**, players choose one Research Goal:
- **Enhancements (Low Risk, Steady):** High per-module success probability (e.g., `p_enh ≈ 60%–75%`), yielding **`1×` base tech points** per enhancement.
- **Breakthroughs (High Risk, High Reward):** Lower per-module success probability (e.g., `p_brk ≈ 15%–20%`, boosted by **Sci Lab** stations globally and **Const Base** stations specifically for `Mat`, `Fab`, `Con`), yielding **`4×` base tech points** per breakthrough!
- **Multi-Activity Module Scaling (Manual p. 4–5 & Appendix E):**
  - Modules tied to multiple activities (e.g., `Resource Platform → Res, For, Ag`; `Communications → Inf, Com, Ent`; `Biology Lab → Sci, Bio, Pha`) award tech points across **every** linked Activity!
  - The tech points earned in an Activity depend on how many distinct module types can research that Activity (preserving balance while making multi-activity modules especially valuable in total-tech-point races like *Research*).

### 7.3 Complete Tech Unlock Progression Graph

```
TIER 0 (A-00 — Available Spring 1996)
├─ Support: Command, Logistics, Station Power, Life A, Life B, Galley & Gym, Short/Long Connector
├─ Commerce/Research: Solar Collector (Eng), Chemical Lab (Sci,Mat), Computer Lab (Inf),
│   Communications (Inf,Com,Ent), Space Telescope (Sci,Phy), Weather Center (Phy,Ag),
│   Resource Platform (Res,For,Ag), Pharmaceutic Lab (Pha,Med), Shuttle Port (Tra), Building Platform (Con)

TIER 1 (A-50 — Early Unlocks)
├─ Con A-50 ──► Life LH2 (+16 Life!)
├─ Eng A-50 ──► Energy Platform (Eng)
├─ Com A-50 ──► Deep Space Relay (Com)
├─ For A-50 ──► Forestry Lab (Res,For)
├─ Ag  A-50 ──► Agriculture Lab (Res,Ag)
└─ Sci A-50 ──► Biology Lab (Sci,Bio,Pha)

TIER 2 (B-00 — Industrial Unlocks)
├─ Tra B-00 ──► Space Tug (Tra)
├─ Mat B-00 ──► Space Alloys Lab (Mat)
└─ Con B-00 ──► Fabrication Lab (Con,Fab)

TIER 3 (B-50 — Orbital Infrastructure & Propulsion)
├─ Con B-50 ──► Dry Dock (Cargo)          ──► Enables Cargoliners & Jupiter Explorers!
├─ Tra B-50 ──► Propulsion Unit           ──► Enables Cargoliner interplanetary travel!
└─ Med B-50 ──► Space Hospital (Cargo)    ──► Objective of Mars Rescue!

TIER 4 (C-00 / C-50 — Planetary Settlements & Outer System)
├─ Fab C-00 ──► Settlement Life (Cargo)   ┐
├─ Eng C-00 ──► Settlement Power (Cargo)  ├─► Lunar / Planetary Settlements
├─ Res C-00 ──► Mine/Ore (Cargo)          ├─► Fuel Depots
├─ Phy C-00 ──► Mass Driver (Cargo)       ┘──► Ore Mines
├─ Tra C-00 ──► Jupiter Explorer (Cargo)  ──► Fast Outer-System Scout
└─ Tra C-50 ──► Catcher (Cargo)           ──► Orbital Ore Catcher

TIER 5 (D-00 — Megastructures)
├─ Mat D-00 ──► Materials Plant (Cargo)   ┐
├─ Fab D-00 ──► Fabrication Plant (Cargo) ├─► Space Colony Supply Chain
└─ Con D-00 ──► Space Colony (Cargo)      ┘──► Objective of Space Colony!
```

---

## 8. Shuttles, Solar System, Interplanetary Logistics & Exploration

### 8.1 Shuttles & Heavy Lift Vehicles (`Shuttles ON`)
- Every quarter, a schedule of upcoming launches is listed: **Shuttle Name & Mission #** (e.g., `Enterprise 100`, `Columbia`, `Atlantis`, `Discovery`, plus **SD/HLV** Shuttle-Derived Heavy Lift Vehicles), **Launch Quarter**, **Owner**, and **Available Cargo Capacity (tons)**.
- Players buy modules at least **1 quarter in advance** and load them onto a launch (`module.mass` = `1`, `2`, or `4` tons).
- During the delivery quarter, only delivered modules can be placed onto LEO stations.
- **Expiration Rule:** Any delivered module not placed onto a station (or traded/sold to another Director) by the end of its delivery quarter is **lost**.
- *Strategic Note (Appendix E):* Players can monopolize shuttle tonnage by lifting excess support modules (`Life`, `GGym`, `Power`, `Connectors`) and reselling them at markup to rivals who miscalculated.

### 8.2 Solar System Graph (Orbit Library)
EOS models the full Solar System (planets + major moons, e.g., Saturn alone has **10 moons**: Janus, Mimas, Enceladus, Tethys, Dione, Rhea, Titan, Hyperion, Iapetus, Phoebe — see `earth-orbit-stations_13.png`).
Define a data-driven `SolarSystem` dataset with:
- **Inner System:** Mercury; Venus; Earth (`LEO`, `GEO`/`L5`, `Moon`); Mars (`Phobos`, `Deimos`); Asteroid Belt (optional/Ceres).
- **Jupiter System:** Jupiter (`Amalthea`, `Io`, `Europa`, `Ganymede`, `Callisto`).
- **Saturn System:** Saturn (`Janus`, `Mimas`, `Enceladus`, `Tethys`, `Dione`, `Rhea`, `Titan`, `Hyperion`, `Iapetus`, `Phoebe`).
- **Outer System:** Uranus (`Miranda`, `Ariel`, `Umbriel`, `Titania`, `Oberon`); Neptune (`Triton`, `Nereid`); Pluto (`Charon`).
- Each world has: `parentBody`, `type` (`planet | moon | orbit`), `gravityWellFuelCost` (~`10` for planets, ~`2` for moons), `distanceAU`, `orbitLibraryDescription` (flavor text + subtle *Search For Life* hints, e.g. Titan's organic compounds, Europa's subsurface ocean), and `lifePotentialScore`.

### 8.3 Cargoliner Lifecycle & Fuel Math
1. **Prerequisite:** Functioning **Dry Dock** in LEO.
2. **Assembly:** Build a Class 1 or 2 station with support modules + `1 Propulsion Unit` + open docking ports, then dock cargo modules onto it.
3. **Conversion:** `Tools → Station Icon → New Class → Advanced → Cargoliner`. Starts with **`20 fuel units`**.
4. **Launch:** Select destination via `Tools → Planets`. Once set, the Cargoliner is **committed in transit** (cannot be recalled or altered until arrival). Transit time scales with orbital distance (e.g., Earth↔Moon: `1 qtr`; Earth↔Mars: `2–3 qtrs`; Earth↔Jupiter: `4–5 qtrs`; Earth↔Saturn+: `6–8 qtrs`).
5. **Fuel Consumption:** Consumes fuel escaping gravity wells — **avg `10 fuel` per planet**, **`2 fuel` per moon**.
   - Returns to `20 fuel` automatically upon returning to Earth orbit.
   - Away from Earth, refuels to `20 fuel` by remaining **1 quarter** at any world with a player-built **Fuel Depot**.
6. **Delivery & Reconversion:** Upon arrival, cargo delivers automatically/on-command (`Deliver`, `G` for all of type) to stations/settlements at that world. After returning empty to Earth orbit, convert back to `Class 2` (`New Class → Class 2`) to reload new cargo.

### 8.4 Ore-to-Colony Industrial Pipeline (*Space Colony* Mission)
Once all 4 links are constructed, ore transfer executes automatically every quarter:
1. **Ore Mine** (surface settlement, e.g. Moon): produces **`1 ore/qtr`** (can build multiple mines!).
2. **Catcher** (orbit): catches & relays **`1 ore/qtr`** per Catcher.
3. **Materials Plant** (orbit): processes up to **`4 ore/qtr`** per plant.
4. **Fabrication Plant** (orbit): processes up to **`4 ore/qtr`** per plant and routes finished structural ore directly into the **Space Colony**.
- *Throughput bottleneck:* Notice the exact `4:4:1:1` ratio! To feed a Materials Plant + Fabrication Plant at full capacity (`4 ore/qtr`, completing 40 ore in 10 quarters), you need **4 Ore Mines** and **4 Catchers**!

### 8.5 Communications Relays, Probes, Jupiter Explorers & *Search For Life*
- **Com Base Limits:**
  - Each **Com Base in Earth orbit** supports up to **7 Probes** or **3 Stations** between Mercury and Jupiter.
  - A **Com Base in the Jupiter system** is required to receive telemetry from **Saturn and beyond**.
- **Unmanned Probes:** Cheap, single-use planetary scouts launched from `Tools → Probes`; require Com Base coverage to report discoveries & mission points.
- **Jupiter Explorers:** Built at Dry Dock (`15 Jupiter Explorer` cargo modules in LEO). Travel **`2×` faster** than Cargoliners or Probes, **never need refueling**, and gather higher-tier discoveries.
- **Discovery Tier Hierarchy (Manual p. 8):**
  1. **Unmanned Probe** — fewest discoveries (initial screening).
  2. **Jupiter Explorer** — moderate/high discoveries (fast deep-system survey).
  3. **Lab Cargoliner** (Cargoliner qualifying as `Sci Lab`, `Life Sci`, or `Const Base`) — major discoveries.
  4. **Surface Settlement** — maximum discoveries (definitive life detection!).

---

## 9. All 7 Missions / Scenarios (Appendix D & E)

All missions start in **Spring 1996**.

| # | Mission | Duration / Deadline | Starting Cash & Options | Victory Condition | Estimated Playtime |
|---:|---|---|---|---|---|
| 1 | **Research** | 8 quarters (ends start of **Spring 1998**) | Standard (~`200–250 cr`), Shuttles OFF | Highest total **Technology Points** by Spring 1998 | ~1–2 hrs |
| 2 | **Dry Dock** | Unlimited (race) | Standard | First Director to complete a **Dry Dock** (`20` cargo mods) in LEO | ~2–4 hrs |
| 3 | **Shuttle!** | 16 quarters (ends start of **Spring 2000**) | Standard, **Shuttles ON** | Highest total **Technology Points** by Spring 2000 | ~3–6 hrs |
| 4 | **Mars Rescue** | 14 quarters (by **Fall 1999**) | **`1,000 credits`** emergency grant each | First Director to build a **Space Hospital** (`12` cargo mods) in **Mars orbit** by Fall 1999 | ~4–8 hrs |
| 5 | **Lunar Base** | Unlimited (race) | Standard | First Director to build a **Lunar Settlement** (`4 Life + 8 Power` on Moon); extra mission points for **Fuel Depots** & **Ore Mines** | ~6–12 hrs |
| 6 | **Space Colony** | Unlimited (race) | Standard | First Director to complete an orbiting **Space Colony** (`100` cargo mods + `40` processed ore via Mine→Catcher→Materials→Fabrication) | ~12–25 hrs |
| 7 | **Search For Life** | 40 quarters (10 years, **Spring 2006**) | Standard | Highest **Discovery / Mission Points** across the Solar System (probes, Jupiter Explorers, Lab Cargoliners, Settlements, Com Bases) | ~15–40 hrs |

---

## 10. EOS News & Procedural Events System

Every quarter, `View → EOS News` presents 3–6 satellite bulletins (`Spring YYYY - #`, `From: Space Center / Market Wire / Unnamed Source`, `Topic: Technology / Commerce / Shuttles / Finance`):
- **Factual Announcements:** Module purchase/operating price changes, Shuttle schedule disruptions or added SD/HLV flights, emergency bank loans issued, rival station milestones, major breakthroughs, Sponsor awards.
- **Market Signals & Rumors:** Forward-looking hints about upcoming demand booms/busts in specific Activities — *some attributed to unnamed sources may be false or noisy* (as noted in Russell Fisher's 1988 *Compute!* review!).

---

## 11. UI/UX Blueprint: Classic Fidelity vs. Modern Redesign

### 11.1 Original 1987 4-Window Screen Layout (320×200 C64 / 280×192 Apple II)
```
+---------------------------+----------------------------------------+
| TOOLS   GOODIES   VIEW    | INFORMATION WINDOW (Player / Prompt)   |
+---------------------------+----------------------------------------+
|                           |                                        |
|     STATION WINDOW        |          COMMAND WINDOW                |
|   (12x11 Grid / Graphs /  |     (Context Menus, Module Specs,      |
|    News / EOS Library)    |      Activity List, Planet List)       |
|                           |                                        |
+---------------------------+----------------------------------------+
```
- **Visual Identity:** Cobalt blue outer frame, stark white window chrome with crisp black borders, deep black space viewport with pixel starfield, distinctive geometric squared sans-serif typography, 16×16 pixel-art technical blueprints for modules, high-contrast status tinting (White = Support, Green = Commerce, Periwinkle = Research).

### 11.2 Fixing the Famous 1987 UX Flaws (Gregg Williams / CGW #40 Critique)
Gregg Williams famously called EOS's original interface *"a textbook case of how not to design a window/menu/graphics interface."* A modern rebuild should preserve the **retro-futuristic NASA-blueprint aesthetic and 100% of the mechanical depth** while fixing every documented UX pain point:

| 1987 Original Pain Point | Modern Rebuild Fix |
|---|---|
| Switching to `Commerce` or `Research` silently deselected the active station and hid `Life/Pwr` & `Place Mod` | **Persistent Top/Left Navigation Tabs** (`Stations`, `Commerce`, `Research`, `Fleet & Solar System`, `Shuttles`, `Bank`, `News`, `Library`) — never lose station selection |
| Clicking an invalid option silently did nothing | **Explicit Inline Validation Tooltips** (e.g., *"Need 0 bank debt and 250 cr for a new station license"*, *"Requires 10 more Power"*) |
| Cryptic truncated text (`250@`, `Agricultur`, `Enhncmnts`) | Full readable labels, crisp vector/pixel UI scaling, hover cards for every module & activity |
| No live resource preview while placing modules | **Ghost placement preview** showing valid docking ports (green snap diamonds), collisions (red), and live `Life / GGym / Power` deltas *before* purchase |
| Irreversible mis-clicks on placement | **Same-Quarter Undo Stack** before ending turn (with optional "Ironman Classic" toggle) |
| Slow 4-player hot-seat waiting while players read shared market data | **Shared Market Dashboard** + simultaneous turn planning or fast async turn handoff |
| Manual switching of dozens of modules one-by-one | Preserve `G` bulk-toggle AND add **Station-wide & Global Module Matrix** (Commerce/Research/Inactive sliders + price auto-tune helpers) |

---

## 12. Recommended Technical Architecture & Data Schemas

### 12.1 Recommended Tech Stack
- **Web-First (Playable Immediately Anywhere):** **TypeScript + React (or Svelte) + HTML5 Canvas / PixiJS** for the interactive 12×11 station grid & Solar System map, with a **100% pure, deterministic TypeScript simulation core (`src/sim/`)** completely decoupled from UI rendering.
- **Why Pure Deterministic Core?** Enables instant automated balancing tests, AI self-play, save/load via single JSON snapshots, undo/redo, and future multiplayer sync.

### 12.2 Core TypeScript Data Model

```ts
export type ActivityId =
  | 'Eng' | 'Sci' | 'Phy' | 'Inf' | 'Com' | 'Ent' | 'Res' | 'For'
  | 'Ag'  | 'Bio' | 'Pha' | 'Med' | 'Tra' | 'Mat' | 'Fab' | 'Con';

export type Dir = 'N' | 'E' | 'S' | 'W';
export type ModuleStatus = 'Active' | 'Commerce' | 'Research' | 'Inactive';
export type ResearchGoal = 'Enhancement' | 'Breakthrough';

export interface PortDef { x: number; y: number; dir: Dir; }

export interface ModuleDef {
  id: string;
  name: string;
  category: 'Support' | 'CommerceResearch' | 'Cargo' | 'Propulsion';
  baseCostBuy: number;
  baseCostOp: number;
  baseCharge: number;        // 0 for non-commerce
  life: number;              // + provides, - consumes
  ggym: number;
  power: number;
  massTons: 1 | 2 | 4;
  techPrereq?: { activity: ActivityId; level: number }; // e.g. { activity: 'Con', level: 50 } = Con A-50
  stationClassTag: string;
  activities: ActivityId[];
  footprint: { w: number; h: number; mask?: boolean[][] };
  ports: PortDef[];
}

export interface PlacedModule {
  uid: string;
  defId: string;
  x: number;                 // 0..11
  y: number;                 // 0..10
  rotation: 0 | 90 | 180 | 270;
  status: ModuleStatus;
}

export interface Station {
  id: string;
  name: string;              // e.g. "E 100"
  ownerId: string;
  orbitBodyId: string;       // e.g. "earth_leo", "moon_surface", "mars_orbit"
  createdQuarter: number;
  kind: 'FreeForm' | 'Modular' | 'Advanced' | 'Cargoliner';
  advancedClass?: string;
  modules: PlacedModule[];
  // Advanced construction & Cargoliner state:
  cargoDelivered: Record<string, number>;
  processedOreDelivered: number;
  fuel: number;              // 0..20 for Cargoliners
  transit?: { destBodyId: string; arrivalQuarter: number };
}

export interface DirectorState {
  id: string;
  name: string;
  isAI: boolean;
  cash: number;
  savings: number;
  loan: number;
  trailingRevenue: number;
  techPoints: Record<ActivityId, number>;
  techLevel: Record<ActivityId, number>;   // 0 = A-00, 50 = A-50, 100 = B-00...
  prices: Record<string, number>;          // moduleDefId -> asking price
  researchGoal: Record<string, ResearchGoal>;
  advertising: Record<ActivityId, number>; // cumulative credits spent
  stations: Station[];
  missionPoints: number;
  deliveredShuttleCargo: Record<string, number>; // expires at quarter end
}

export interface GameState {
  missionId: string;
  quarter: number;           // 0 = Spring 1996
  options: { shuttles: boolean; sponsors: boolean; ads: boolean; sound: boolean };
  costMultiplier: number;
  market: Record<ActivityId, { demandIndex: number; prevDelta: number }>;
  shuttleSchedule: Array<{
    flightId: string; shuttleName: string; launchQuarter: number;
    ownerId?: string; capacityTons: number;
    manifest: Array<{ directorId: string; moduleDefId: string }>;
  }>;
  probes: Array<{
    id: string; ownerId: string; destBodyId: string; arrivalQuarter: number; resolved: boolean;
  }>;
  directors: DirectorState[];
  newsFeed: Array<{ quarter: number; source: string; topic: string; headline: string }>;
  winnerId?: string;
}
```

### 12.3 Deterministic Quarter-Resolution Order (`advanceQuarter(state)`)
Execute in this exact sequence on **Next Quarter** so financial and logistics dependencies stay consistent:
1. **Expire Unplaced Shuttle Cargo** (if `Shuttles ON`) and advance newly arriving shuttle manifests into `deliveredShuttleCargo`.
2. **Resolve Commerce Markets:** For each Activity & Module Type across all Directors, compute demand capacity, fair price, competitor undercutting, Advertising modifiers (`±50%` cap), Life Sci bonuses, Utilization %, and gross revenue.
3. **Resolve Research & Sponsors:** Determine `>50%` Research Share Sponsors (if `Sponsors ON`), roll Enhancements & Breakthroughs (with `Sci Lab` and `Const Base` bonuses), award Tech Points, and advance `techLevel`.
4. **Resolve Operating Costs & Bank Interest:**
   - Deduct active module operating costs (waiving sponsored research modules).
   - Apply `+7%` interest on `savings`, `+10%` interest on `loan`.
   - Issue **Emergency Auto-Loan** if `cash < 0` within credit limit; flag **Bankruptcy** if insolvent.
5. **Resolve Interplanetary Movement & Pipelines:**
   - Advance Cargoliners, Jupiter Explorers, and Probes in transit; refuel Cargoliners parked 1 quarter at a Fuel Depot or Earth.
   - Execute automatic **Ore Mine → Catcher → Materials Plant → Fabrication Plant → Space Colony** ore transfers.
   - Resolve *Search For Life* discoveries (gated by Com Base relay coverage in Earth / Jupiter orbit) and award Mission Points.
6. **Update Macro Economy & Generate EOS News:**
   - Step all 16 `demandIndex` values, update `costMultiplier`, spawn next shuttle flights, and generate quarterly EOS News items (including occasional noisy rumors).
7. **Evaluate Victory Conditions** & advance `quarter += 1`.
8. **Run AI Directors** for the new quarter (rule-based economic + mission-goal planner).

### 12.4 AI Space Director Heuristics
A solid EOS AI can be built cleanly with a 3-phase mission planner:
- **Phase 1 (Cash Engine):** Pick top 2 rising Activities (`demandIndex > 200`), build a lean Class 2 station (`Command + Logistics + Station Power/Solar + Life + GGym + Connectors`), pack profitable Commerce modules, borrow up to 60% of credit limit early, and dynamically tune prices (`+5%` if `use == 100%`, `-8%` if `use < 75%`).
- **Phase 2 (Tech Sprint):** Once cash reserve covers `target_op_cost * 4 + target_cargo_cost`, flip modules aligned with the mission's critical tech path (e.g., `Con` for Dry Dock; `Med + Con + Tra` for Mars Rescue) to `Research`, choosing `Breakthroughs` if owning a `Sci Lab`/`Const Base` else `Enhancements`.
- **Phase 3 (Objective Execution):** Build required Dry Dock / Cargoliner / Cargo Modules and dispatch immediately upon unlocking prerequisites.

---

## 13. Phased Implementation Roadmap

1. **Phase 1 — Vertical Slice (Playable *Research* Mission):**
   - Pure TS simulation engine (`advanceQuarter`), all 16 Activities, Starter + Tier-1 modules, `12×11` Canvas grid with rotation + port-snap validation, Commerce pricing, Research Enh/Brk, EOS Bank, EOS News, and *Research* victory check.
2. **Phase 2 — Full LEO Economy (*Dry Dock* & *Shuttle!* Missions):**
   - Complete 39-module catalog, all 5 Modular Station Specializations + Class 1, dynamic cost inflation, Shuttles & SD/HLV cargo manifest scheduling, Advertising, Sponsors, Player Trading, and AI Director opponent.
3. **Phase 3 — Interplanetary & Megastructures (*Mars Rescue*, *Lunar Base*, *Space Colony*, *Search For Life*):**
   - Full Solar System dataset & Orbit Library, Dry Dock → Cargoliner conversion & fuel/transit engine, Fuel Depots, Ore-to-Colony 4-stage pipeline, Com Base relay rules, Probes, Jupiter Explorers, and Discovery scoring.
4. **Phase 4 — Visual Polish & Retro/Modern Modes:**
   - Authentic 16×16 pixel-art module sprites (modeled on `reference/screenshots/modules.PNG`), C64/Apple II retro theme toggle + modern high-DPI HUD theme, sound effects toggle, save/load JSON export, and interactive tutorial walkthrough.
