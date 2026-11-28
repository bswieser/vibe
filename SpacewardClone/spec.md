# Spaceward Ho! — Full-Featured 4X Galactic Frontier Strategy Specification (`spec.md`)

## 1. Overview & Design Philosophy
**Spaceward Ho!** is a full-featured, 100% offline HTML5/JS turn-based 4X galactic strategy game faithfully inspired by Delta Tao's *Spaceward Ho! 3.0* (combining `turf/Spaceward Clone.docx`, `Sabotage/turf/spacewardho.txt`, and our consolidated web design spec).

- **Genre**: Single-player vs. **N AI Opponents** (`1` to `7` AIs, up to `8` empires total — plus **Watch AI vs AI** and mid-game **Auto Play (`A`)**).
- **Core Philosophy**: Streamlined, abstract macroeconomics with global **Money** and **Reserve Metal** pools (zero tedious micro-supply lines), diminishing returns on steady investment, cowboy-frontier charm (distinct faction **Hats** & allied **Halos**), deep custom ship design, and decisive multi-round combat with planetary bombardment.
- **Win / Loss Condition**: Eliminate all non-allied enemy colonies in the galaxy to achieve Galactic Supremacy (or lose if all of your colonies and Colony Ships are destroyed). Each turn advances the galactic calendar by **10 years** (`Year 2000 → 2010 → ...`).

## 2. Project Layout
```
SpacewardClone/
├── index.html                      # Full-viewport Star Map Canvas, docked HUD, modals, Battle Replay & Web Audio SFX
├── spaceward-engine.js             # Pure zero-DOM 4X engine (economy, tech, ship designer, combat, diplomacy, N-AI, Auto Play)
├── tests/
│   ├── spaceward-engine.test.mjs   # Headless Node.js unit test suite (economy, combat, bombardment, diplomacy, AI-vs-AI)
│   └── browser-smoke.mjs           # Automated Chromium CDP end-to-end smoke test
├── spec.md                         # Authoritative game design & technical specification
├── vers.md                         # Version archaeology (sc1.htm -> sc2.htm -> Lite -> Full 4X)
├── readme.md                       # Player manual & controls
└── turf/                           # Archived sc1/sc2 snapshots & reference manuals (gitignored)
```

## 3. Galaxy Generation & Visual Representation
- **Galaxy Sizes**: `Small` (20 stars), `Medium` (36 stars), `Large` (56 stars), `Huge` (80 stars) on a pannable/zoomable `2000 × 1500` deep-space canvas.
- **Map Topologies**: `Ring` (evenest starts), `Spiral` (galactic arms), `Cluster` (regional nebulae), and `Random`.
- **Planetary Attributes**:
  - **Temperature (`T`)**: Mutable via Terraforming (`-200°F` to `+400°F`, ideal **`72.0°F`**).
  - **Gravity (`G`)**: Immutable (`0.15G` to `3.80G`, ideal **`1.00G`**; profitable band **`0.40G ≤ G ≤ 2.50G`**).
  - **Metal (`M`)**: Finite non-renewable reserve (`500` to `28,000` Fe; homeworlds start rich).
- **Fog of War & Intel Snapshots**:
  - Each player maintains per-star exploration snapshots (`exploredBy[playerId]`).
  - **Unexplored Star**: Dark shadowy orb with `?`.
  - **En-Route Unexplored Star**: Changes `?` to `!` when one of your fleets is heading there.
  - **Outdated Enemy Intel**: Shows the owner/stats recorded when your ships last visited.
  - **Battle Scars**: Scorched red/orange nebula glow behind stars where a major battle occurred.
- **Faction Hats & Visual Indicators**:
  - **Player Colonies**: Procedural planet texture topped with a **White Cowboy Hat**.
  - **AI Colonies (Up to 7 Rivals)**: Distinct antagonist accessories (`Bandit Mask`, `Dark Shades`, `Mohawk`, `Sombrero`, `Top Hat`, `Viking Helm`, `Iron Crown`) color-coded per empire.
  - **Allied Colonies**: Lighter tint with a **glowing golden Halo** floating above the hat.
  - **Satellites**: Crisp elliptical white/cyan orbital ring encircling defended planets.
  - **Stationed Fleets**: Blue diamond/ship badge at **upper-right** (player) and **upper-left** (allies).
  - **Selected Planet**: Bright green circular corona + quick `+` Ship Designer button + top status pill.

## 4. Macroeconomics & Budget Allocation
- **Money (Replenishable)** & **Metal (Finite)**: Instant global empire pools.
- **Colony Upkeep & Habitability Income**:
  - Every owned colony pays a base upkeep of **`$7,500`/turn**.
  - Habitability $H(T, G) \in [0, 1]$ peaks at `72°F` and `1.00G`, falling to `0` outside `0.40G–2.50G`.
  - Max Population scales with $H$ (up to `2,000` on an ideal world). Population grows logistically each turn, boosted by Terraforming investment (Mining does *not* boost population growth).
  - $\text{Planet Net Income} = \lfloor \text{Pop} \times 25 \times H \rfloor - 7{,}500$.
  - **Abandon Colony**: Evacuate any colony anytime to stop its `$7,500` upkeep; built Satellites remain in orbit and unmined Metal remains on the world.
- **Diminishing Returns (`sqrt` Curve)**:
  - **Terraforming**: $\Delta T = C_T \sqrt{\text{TerraSpend}}$ moving `T` toward `72°F` (excess money rolls cleanly into **Ship Savings**).
  - **Mining**: $\text{Mined Fe} = \min(\text{MetalLeft}, \lfloor C_M \sqrt{\text{MineSpend}} \rfloor)$ (excess money rolls into **Ship Savings**).
  - **Tech Research**: Progress scales with $\sqrt{\text{TechSpend}}$ — steady multi-turn investment outperforms single-turn dumps!
  - **Shipbuilding is exempt** from diminishing returns.
- **Global 100% Budget Allocator**:
  - Interactive horizontal bar chart splitting net spendable income across `Ship Savings`, `Tech`, and every owned colony, strictly normalized to `100%` (with `Linear` / `Log` toggle).
  - Each colony also has a **Local Split (`Mine` vs `Terra`)** slider/pie control.
- **Ship Savings, Interest & Debt**:
  - Positive **Ship Savings** earns **`+5%` interest/turn**.
  - Players may build ships on **Debt** (negative Ship Savings) up to **`5×` total gross planetary income**, paying **`15%` interest/turn** deducted before budget allocation. Exceeding solvency triggers emergency ship scrapping / bankruptcy warning.
- **Conservation of Metal**:
  - Scrapping a fleet over an **owned colony** returns **`75%`** of its Metal to global `Reserve Metal`.
  - Ships destroyed in battle or scrapped over unowned stars drop **`40%`** of their Metal onto the planet's surface to be mined again; the rest is permanently lost from the galaxy.

## 5. Technology Tree (6 Categories)
1. **Range**: Maximum travel distance without refueling (1 Range unit = `65px` on map). Round-trip safe distance is `Range / 2`; exceeding half range risks becoming **marooned** if the target is unowned.
2. **Speed**: Map distance traveled per turn (`Speed × 55px/turn`) AND **combat firing initiative** (higher Speed shoots first).
3. **Weapons**: Offensive firepower rating.
4. **Shields**: Defensive shield/armor rating.
5. **Miniaturization (`Mini`)**: Reduces **Metal** cost of ships (`× 0.86^(mini)`) while increasing **Money** cost (`× 1.14^(mini)`). Minimal effect on Colony Ships.
6. **Radical Tech**: High-variance breakthrough track yielding temporary `+1/+2` tech surges, **Mega-Mining (`+35%` extraction)**, **Weather Control (instant terraforming pulse)**, **Baby Boom (`+25%` colony pop surge)**, or **Tactical Overdrive (`+1` combat initiative)**.

## 6. Custom Ship Designer, Fleets & Movement
- **4 Hull Classes**:
  - **Colony Ship**: High Money & Metal cost; consumed to establish a colony (`Pop = 10`) or act as a temporary refueling **Tanker**. Highest enemy target priority.
  - **Satellite**: Immobile orbital defender (`Range = 0`, `Speed = 0`), lower HP & very cheap in Metal.
  - **Scout**: Gains **`+2` bonus max Range Tech**, suffers **`-1` max Weapons & Shields Tech** (min 1). Spawns as individual 1-ship fleets for multi-star exploration.
  - **Fighter**: Full current `Range`, `Speed`, `Weapons`, `Shields`, and `Mini` tech levels. Auto-groups by design class at each planet.
- **Prototype Development Cost**: First unit of a newly designed ship class incurs a one-time prototype surcharge (scaling with `Mini`); subsequent units cost base price. Ships are built **instantly** and can launch the same turn.
- **Organize / Split & Scrap**: Split any multi-ship fleet into custom sub-fleets, merge identical designs at the same star, or mark fleets/designs to scrap.
- **Drag-to-Move & Refueling**:
  - Drag from any star with a selected fleet to preview its Range circle and trajectory vector: **double-headed green arrow** (round-trip fuel), **single green arrow** (one-way / marooned warning), **dotted red/grey line** (out of range).
  - **Course Lock**: Once launched on End Turn, hyperspace trajectories cannot be altered until arrival.
  - **Refueling**: Fleets automatically refuel to `100%` at any owned or **Allied** planet.

## 7. Multi-Round Combat & Planetary Bombardment
- Resolves automatically at any star containing non-allied fleets or enemy colonies/satellites:
  - **Round-by-Round Fight-to-the-Death** recorded as replayable battle frames!
  - **Initiative**: Ships fire in descending order of **Speed**.
  - **Exponential Tech Differential ($\Delta = W_{\text{atk}} - S_{\text{def}}$)**: $\Delta \gg 0$ shreds obsolete hulls rapidly; $\Delta < 0$ scales damage down exponentially (`Weapon 4 vs Shield 8` barely scratches!).
  - **Target Priority**: `Colony` → `Fighter` → `Scout` → `Satellite` → **Planetary Population Bombardment**.
  - **Planetary Bombardment**: Surviving armed fleets bombard enemy colonies (militia fights back lightly against Scouts, but falls to Fighters), killing population until the colony is **eliminated** (becoming unowned and open for colonization!).
  - **Round-1 Annihilation Fog**: If your fleet is wiped out in Round 1, enemy exact counts/techs are masked (`???`) in the report.
  - **Animated Battle Replay**: Clicking any battle event in the Report Feed or double-clicking a battle-scarred star plays back the laser volleys and explosions round by round!

## 8. Diplomacy, AI Personalities & Optional Nova
- **Diplomacy & Alliances**: Toggle each empire between **Like** and **Don't Like** (mutual `Like` creates an **Alliance** with shared refueling & non-aggression; betrayal triggers instant combat & lasting hatred), send classic canned messages, and **Gift Money / Metal**.
- **N AI Opponents (1–7 AIs)**: Named classic rivals (*Klingon*, *Romulan*, *Gorn*, *Borg*, *Ferengi*, *Cardassian*, *Tholian* or classic *Bob*, *Zaphod*, *Gort*, *Klaatu*, *Hal*, *Vader*, *Ming*) with distinct archetypes (**Expansionist**, **Technocrat**, **Militarist**, **Balanced**) and **Dumb / Normal / Smart** skill tiers.
- **Optional Nova / Anti-Snowball Event**: Classic *Spaceward Ho!* cosmic catastrophe toggle — if one empire becomes overwhelmingly dominant, a frontier star may go **Nova** (scorching a colony or shaking up the frontier) to keep late-game tension alive.

## 9. Verification
```bash
node --test SpacewardClone/tests/spaceward-engine.test.mjs
node SpacewardClone/tests/browser-smoke.mjs
```
