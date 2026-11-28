# Spaceward Ho! — Full-Featured 4X Galactic Frontier Strategy Specification (`spec.md`)

## 1. Overview & Selectable Rule Sets (Classic 3.0 vs. Enhanced 5.0)
**Spaceward Ho!** is a full-featured, 100% offline HTML5/JS turn-based 4X galactic strategy game for **1 Human vs. 1–7 AI Opponents** (plus **Watch AI vs AI** and mid-game **Auto Play (`A`)**), faithfully modeling both Delta Tao's **Classic 3.0** and **Enhanced 5.0** (*v4/v5* changelog) rule sets.

- **Rule Set Selector (`rulesVersion: '3.0' | '5.0'`)** in **New Galaxy Setup** (persisted in Save/Load):
  | Feature | **Classic 3.0 Rules** | **Enhanced 5.0 Rules** (Default) |
  | :--- | :--- | :--- |
  | **Colony Ships** | **Consumed** on landing to build colony infrastructure | **Reusable**: establishes colony & drains fuel to `0`, then **refuels** in orbit! |
  | **Hull Classes** | 4 classic hulls (`Colony`, `Satellite`, `Scout`, `Fighter`) | **8 hulls**: adds **Tanker**, **Dreadnought** (`25×` power/HP), plus Radical-unlocked **Biological** (`0 Fe`) & **Decoy** |
  | **Satellites** | Classic orbital platform (`7 HP`) | **2× Stronger Satellites** (`14 HP`, scaled cost) |
  | **Combined Fleet Groups** | Single-design fleets | **Combined Battle Groups**: launch mixed-class fleets (`Fighters + Tanker + Dreadnought + Colony`) synchronized to group speed |
  | **Multi-Hop Waypoints** | Available (drag through stars) | Available (drag through stars; auto-refuels at owned/allied/Tanker pit-stops!) |

- **Win / Loss Condition**: Eliminate all non-allied enemy colonies (and Colony Ships) in the galaxy, or achieve an Allied Coalition victory. Each turn advances the galactic calendar by **10 years** (`Year 2000 → 2010 → ...`).

## 2. Project Layout
```
SpacewardClone/
├── index.html                      # Full-viewport Star Map Canvas, Vector Starships, Multi-Hop Drag, HUD & Modals
├── spaceward-engine.js             # Pure zero-DOM 4X engine (v3/v5 rules, 8 hulls, Groups, Multi-Hop, Combat, N-AI)
├── tests/
│   ├── spaceward-engine.test.mjs   # Headless Node.js unit test suite (v3 vs v5, Tankers, Dreadnoughts, Multi-Hop, Groups)
│   └── browser-smoke.mjs           # Automated Chromium CDP end-to-end smoke test
├── spec.md                         # Authoritative game design & technical specification
├── vers.md                         # Version archaeology (sc1.htm -> sc2.htm -> Lite -> Full v3/v5 4X)
├── readme.md                       # Player manual & controls
└── turf/                           # Archived sc1/sc2 snapshots & Delta Tao reference manuals (gitignored)
```

## 3. Galaxy Generation, Star Map & Vector Starship Rendering
- **Galaxy Sizes**: `Small` (20), `Medium` (36), `Large` (56), `Huge` (80) stars on a pannable/zoomable `2000 × 1500` deep-space canvas.
- **Map Topologies**: `Ring`, `Spiral`, `Cluster`, and `Random`.
- **Fog of War & Visual Indicators**:
  - Unexplored (`?`), En-Route Unexplored (`!`), Outdated enemy snapshots, Battle Scars (scorched red/orange nebula), and Solar Nova scars.
  - Procedural planet textures driven by `temperature`, `gravity`, and remaining `metal`.
  - **Faction Hats & Halos**: **White Cowboy Hat** (Player), 7 distinct **Antagonist Hats** (`Bandit Mask`, `Dark Shades`, `Mohawk`, `Sombrero`, `Top Hat`, `Viking Helm`, `Iron Crown`) for AI rivals, and a **glowing golden Halo** for Allies.
  - **Orbital Satellite Rings**: White/cyan tilted ellipse encircling defended colonies.
- **Star Trek-Style Vector Starships (Orbit & In-Transit Progress)**:
  - Eight distinct vector silhouettes (`Federation` saucer+nacelles, `Klingon` Bird-of-Prey, `Romulan` Warbird, `Gorn` 4-point star, `Cardassian` Galor, `Borg` Cube, `Dominion` Bug, `Ferengi` Marauder), visually differentiated for **Dreadnoughts**, **Tankers**, **Colony Ships**, **Biologicals**, and **Decoys** (with a toolbar toggle between **Vector Ships** and **Classic Diamonds**).
  - **In-Transit Flight Progress**: Every moving fleet draws its **rotated vector ship** directly along its hyperspace path line at its exact fractional progress, complete with an engine wake and live `ETA` badge (`2t`).
- **Live Range / Fuel / ETA Readout & Multi-Planet Hop Dragging**:
  - Dragging from a star with fleets renders the Range Circle, half-range Round-Trip ring, and a live pill directly on the vector line showing exact **`Fuel Used / Available • Turns ETA • Round-Trip / One-Way / Out of Range`**.
  - **Multi-Planet Hops**: Sweep your drag cursor over intermediate stars to chain multi-leg routes (`A → B → C → D`); sweeping back onto the previous star pops the last waypoint. Owned, Allied, or **Tanker-stationed** waypoints display a `⛽` refuel marker and reset fuel for subsequent legs!

## 4. Macroeconomics, 100% Budget Allocator & 6 Tech Tracks
- **Global Money & Reserve Metal** pools; `$7,500`/turn base colony upkeep; Habitability $H(T, G)$ peaks at `72°F` & `1.00G` (`0` outside `0.40G–2.50G`).
- **Diminishing Returns (`sqrt` Curve)** on Terraforming, Mining, and Tech Research (Shipbuilding is exempt). Excess Terraforming/Mining spend automatically rolls into **Ship Savings**.
- **Ship Savings (`+5%`/turn)** & **Debt (`15%`/turn, up to `5×` gross income)** with bankruptcy protection.
- **Conservation of Metal**: Scrapping at owned colony recycles `75%` Metal; battle destruction drops `40%` Metal debris onto the star.
- **6 Tech Tracks**: `Range`, `Speed` (travel + combat initiative), `Weapons`, `Shields`, `Miniaturization` (`-14%` Metal / `+13%` Money per level; minimal effect on Colony Ships), and **Radical Tech** (unlocks **Biological** & **Decoy** hulls in v5.0 plus temporary `+2` tech surges, Plasma Drills, Weather Control, and Baby Booms!).

## 5. Ship Classes, Custom Ship Designer & Combined Groups
- **Colony Ship**: Establishes new colonies (`Pop = 15`). Consumed on landing in **3.0**; drains fuel to `0` and refuels for reuse in **5.0**! Highest combat target priority.
- **Satellite**: Immobile orbital defender (`Range = 0`, `Speed = 0`). `7 HP` in **3.0**, **`14 HP`** (2× stronger) in **5.0**.
- **Scout**: `+2` bonus max Range Tech, `-1` max Weapons & Shields Tech. Spawns as individual exploration ships.
- **Fighter**: Standard warship utilizing full tech levels; auto-groups by design.
- **Tanker *(v5.0)***: Mobile refueling ship — any friendly/allied fleet sharing a star with a Tanker refuels each turn, even at unowned stars!
- **Dreadnought *(v5.0)***: Massive super-capital ship with **`25×` HP (`400 HP`)** and **`25×` firepower per round** at huge Money & Metal cost.
- **Biological *(v5.0 Radical Tech)***: Organic non-metal warship (`0 Fe` cost, self-refueling at any star, `-1` max W/S).
- **Decoy *(v5.0 Radical Tech)***: Ultra-cheap dummy hull (`1/4` cost, `1` W/S, `+1` Range) for cheap scouting or decoying fire.
- **Combined Fleet Groups *(v5.0)***: Toggle checkboxes on stationed fleets at any star (or click **Select Group**) to launch multiple designs together along a single or multi-hop route synchronized to the slowest ship's speed!

## 6. Combat, Bombardment, Diplomacy & Optional Solar Novas
- **Multi-Round Speed-Initiative Combat**: Highest Speed fires first; exponential `Weapons − Shields` damage curve; target priority (`Colony → Tanker → Dreadnought/Fighter → Scout → Decoy → Satellite → Planetary Population Bombardment`); Round-1 Annihilation Fog; **Animated Battle Replay Modal**.
- **Diplomacy**: Mutual `Like` / `Don't Like` Alliances (non-aggression + shared refueling; betrayal distrust), canned messages, and Money/Metal gifts.
- **Optional Solar Novas**: Anti-snowball catastrophe scorching a frontier star of an overwhelming runaway empire.

## 7. Verification
```bash
node --test SpacewardClone/tests/spaceward-engine.test.mjs
node SpacewardClone/tests/browser-smoke.mjs
```
