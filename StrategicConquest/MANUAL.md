# Strategic Conquest — Player Manual

Welcome to **Strategic Conquest (Web Refactored Edition)**, a turn-based game of exploration, logistics, and combined-arms warfare against an AI opponent.

---

## 1. Launching the Game

Because the game uses ES Modules (`<script type="module">`), serve the folder over localhost rather than opening the `.htm` file directly via `file://`:

```bash
python server.py
```

Then open **http://127.0.0.1:8080/** in your browser. (Optional: pass `--port 9000` to choose a different port.)

---

## 2. Starting a New Game

On launch, the **Strategic Conquest** setup modal lets you configure your world:
* **Map Preset**:
  * **Scattered Islands** (100×100, 30% land, 15 islands) — balanced naval and land game.
  * **Archipelago** (120×120, 20% land, 40 islands) — heavy naval/transport focus.
  * **Large Continent** (150×150, 50% land, 5 islands) — large land campaigns.
  * **Custom** — unlock Map Size (20–200), Land Mass (10–70%), and Island Count (1–80).
* **AI Difficulty (1–5)**: Controls AI production aggressiveness, bomber deployment, and air mission planning.
* **Tiles per Neutral City**: Lower values spawn more neutral cities across the world.

Click **Start New Game** to generate the map. You begin on **Day 1** with one **Player Capital** (green overlay) and one **Army**.

---

## 3. Interface Overview

* **Top Bar**:
  * **Day / Turn / City Counts**: Current day, active side, and city totals.
  * **Next Unit (`N`)**: Cycles through idle units with moves remaining and centers the map on them.
  * **City List**: Displays a table of all your cities, coordinates, current production, and progress. Click any row to jump to and select that city.
  * **God Mode (`G`)**: Toggles Fog of War and stealth visibility ON/OFF across the map and minimap without altering your saved exploration state.
  * **Auto Play (`A`)**: Hands control of your forces to the AI so you can watch or fast-forward the war; press `A` or `Esc` anytime to resume manual control.
  * **Sound (`M`)**: Toggles procedural Web Audio sound effects ON/OFF (tank treads, jet/bomber whooshes, naval wakes, submarine sonar pings, combat impacts, white-noise bomber blasts, and city capture chimes).
  * **Zoom Slider & Mouse Wheel**: Zoom between `0.50x` and `3.00x`.
  * **End Turn (`Space`)**: Ends your turn and runs the AI turn.
  * **Save / Load**: Saves and restores your current game in browser `localStorage`.
* **Map Viewport & Minimap**:
  * Green border = your units; Red border = enemy units; Yellow border = current selection.
  * Orange bar at the bottom of a unit = crippled unit (reduced strength & half speed).
  * Top-right badge (`+N`) = stacked units on the tile; Top-left blue badge (`N`) = cargo aboard your Transport/Carrier.
  * Top-right **Minimap** updates live as you explore and shows terrain, cities (green = yours, red = AI, white = neutral), visible units, and your viewport rectangle. Click or drag the minimap to jump anywhere.
* **Bottom Bar**:
  * **Selection Panel**: Shows stats for the selected unit/city plus hovered/clicked tile details.
  * **Actions Panel**: Context buttons for Sleep/Wake, Load/Unload Transport, Cancel Destination, or Set Production.
  * **Log Panel**: Timestamped battle, capture, production, and fuel event feed.

---

## 4. Controls & Shortcuts

| Action | Control |
| :--- | :--- |
| **Select / Cycle tile** | Left-click a tile (repeated clicks cycle stacked units & city on that tile) |
| **Move / Set Destination** | Left-click and drag from a friendly unit to any destination tile |
| **Attack Adjacent Enemy** | Select unit and **single-click** an adjacent enemy tile, **or** drag 1 cell onto the enemy (deducts 1 move per attack) |
| **Patrol Route (`A ⇄ B`)** | Select unit, press `P` (or click **Patrol**), then click endpoint — or `Shift` + Left-click drag |
| **Stack Move** | Right-click drag (or `Ctrl` + Left-click drag) from a friendly stack |
| **Pan Map** | Left-click drag on empty terrain/water, drag scrollbars, or click/drag the Minimap |
| **Zoom** | Mouse wheel or top-bar Zoom slider |
| **Inspect Units / Open City Production** | Double-click a tile (opens Unit Info for stacks, or Set Production for an empty friendly city) |
| **Next Idle Unit** | `N` key or **Next Unit** button |
| **God Mode (Remove Fog)** | `G` key or **God Mode** button |
| **Auto Play (AI vs AI)** | `A` key or **Auto Play** button |
| **End Turn** | `Space` key or **End Turn** button |
| **Cancel Drag / Stop Auto Play / Close Modal / Deselect** | `Esc` key |

---

## 5. Cities & Production

Cities are the engine of your empire. Each owned city builds one unit at a time and **continues building that unit type automatically** until you change or halt production.

* Select a city and click **Set Production** (or double-click an empty friendly city).
* **Port Cities** (adjacent to at least 5 connected water tiles) display ground, air, and naval unit options. Inland cities only display buildable options (Army, Fighter, Bomber).
* Switching to a different unit while production is already underway prompts for confirmation and discards existing progress.
* Capturing a **Neutral city** always succeeds; capturing an **Enemy city** has a 50% chance. In both cases, the attacking Army is consumed.

---

## 6. Transports, Carriers & Embarking

Transports (capacity **8 Armies**) and Carriers (capacity **10 Fighters**) feature an explicit **3-state control bar**:

* **Do Nothing** (`idle`): Normal movement; does not automatically load or unload.
* **Loading** (`LD` badge): Stays stationed until full, then automatically returns to **Do Nothing**.
  * On a **Transport**: loads adjacent/same-tile friendly Armies with moves remaining (and picks up passing Armies).
  * On a **Carrier**: any friendly Fighter within **1 cell** (adjacent or same tile) with moves remaining automatically lands on the Carrier, refuels to full, and stops its movement for the turn (up to the **10-plane** limit).
* **Unloading** (`UL` badge): Disembarks/launches all carried units that have moves remaining onto valid adjacent tiles until empty, then automatically returns to **Do Nothing**.
* **Direct Boarding**: Drag an Army (or right-click / `Ctrl`-drag a stack of Armies) directly onto a friendly Transport tile (or Fighter onto a Carrier) to embark automatically.
* **Deck Visibility**: Loaded Transports and Carriers display a semi-transparent overlay of their carried tank/fighter sprite on deck along with a blue cargo count badge in the top-left corner.
* **Movement Rules**: Boarding and disembarking follow movement rules — a unit with `0` moves remaining cannot board or unload until its moves refresh on the next day.

---

## 6. Units Reference

| Unit | Strength | Moves | Cost | Fuel | Role & Notes |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Army** | 1 | 6 | 4d | — | Land only. The **only** unit that can capture cities. |
| **Fighter** | 1 | 20 | 10d | 20 | Fast scout & interceptor. **2× attack** vs Fighters & Bombers. Refuels at friendly cities & Carriers. |
| **Transport** | 3 | 8 | 15d | — | Naval. Carries up to **8 Armies**. Click **Load** when on/next to friendly Armies, sail to a coast, and click **Unload**. |
| **Carrier** | 8 | 3 | 25d | — | Naval. Floating airbase carrying up to **10 Fighters**. Refuels Fighters landing on or carried by it. |
| **Submarine** | 3 | 2 | 15d | — | Naval. **Stealth** (invisible except adjacent to Destroyers). **2× attack** vs ships. Draws vs Air; cannot attack Land. |
| **Destroyer** | 3 | 4 | 15d | — | Naval. Fast escort. Detects adjacent enemy Submarines and gets **2× attack** against them. |
| **Battleship** | 15 | 3 | 25d | — | Naval. Heavy hitter capable of dominating sea lanes. |
| **Bomber** | 2 | 10 | 20d+ | 30 | Single-use strategic weapon. Blast area grows every 50 days (`3×3 = 9` → `4×4 = 16` → `5×5 = 25` → `6×6 = 36` tiles, +5d cost per tier). Neutralizes cities and wipes ground/sea/landed units in the blast zone. |

### Fuel, Repair & Crippled Units
* **Aircraft Fuel**: Moving over open terrain costs 1 fuel/tile; hovering in place for a turn costs 1 fuel. Landing on a friendly city or Carrier restores full fuel. Running out of fuel destroys the aircraft.
* **Crippled Units**: Multi-strength units that lose an attack drop to half strength and become **Crippled** (half movement speed). Dock them in a friendly city to repair **+1 strength per day**.
* **Ships in Port**: Ships caught defending inside a Port City defend at **1/8 strength** — keep combat escorts outside port when danger is near!

---

## 7. Winning the Game

Victory is achieved the instant you eliminate the enemy's last city (by capture or Bomber neutralization). Likewise, losing all of your own cities results in defeat.
