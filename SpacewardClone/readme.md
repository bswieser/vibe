# Spaceward Ho! — Galactic Frontier Strategy (`readme.md`)

A full-featured, 100% offline 4X turn-based galactic strategy game for **1 Human vs. 1–7 AI Opponents** (plus **Watch AI vs AI** and mid-game **Auto Play**), supporting selectable **Spaceward Ho! v3.0 Classic** and **v5.0 Enhanced** rule sets.

## Launching
Start the root development server:
```bash
python server.py
```
Open **http://127.0.0.1:8080/SpacewardClone/** (or click **Spaceward Ho!** in `vibe.htm`).

## Selectable Rule Sets (`v5.0 Enhanced` vs `v3.0 Classic`)
Pick your rule set in **New Galaxy**:
- **v5.0 Enhanced (Default)**: **Reusable Colony Ships** (colonization drains fuel to `0`; refuels in orbit next turn), **Tankers** (mobile refueling at any star, even unowned!), **Dreadnoughts** (`25×` HP & `25×` firepower per round), **2× stronger Satellites** (`14 HP`), Radical-Tech **Biologicals** (`0 Fe`, self-refueling) & **Decoys** (`¼` cost dummy hulls), and **Combined Fleet Groups** (checkboxes / `Group All` to dispatch mixed fleets together at synchronized speed).
- **v3.0 Classic**: Authentic 1993 rules — **Colony Ships are consumed** upon landing, `7 HP` Satellites, and the 4 classic hull classes (`Colony`, `Satellite`, `Scout`, `Fighter`).

## Controls & Gameplay
- **Star Trek-Style Vector Starships**: Distinct faction vector starships (Federation saucer+nacelles, Klingon Bird-of-Prey, Romulan Warbird, Borg Cube, Cardassian Galor, etc.) orbit planets and fly visibly along active flight lines with ion trails and `ETA` badges. Toggle **`Ships: Vector`** ↔ **`Ships: Classic`** anytime in the top bar.
- **Navigate Galaxy**: Drag empty space or the floating **Minimap** to pan; scroll wheel or **`+` / `-`** to zoom; **`Fit`** / **`Home`** or **Arrow Keys** to frame the galaxy.
- **Launch Fleets & Multi-Planet Hops (Drag-to-Move)**: Click and drag from any star with your fleets. A live **Range / Fuel / ETA Readout Pill** rides directly on the move line (`2.4 / 4.0 Fuel • 2t • Round-Trip` / `ONE-WAY` / `OUT OF RANGE`):
  - **Multi-Planet Hops**: Sweep your drag cursor across intermediate stars to chain multi-hop waypoints (`Star A → Star B → Star C`), with **`⛽ Refuel`** indicators at owned/allied/Tanker pit-stops! Drag back over a previous star to pop a waypoint, or drop onto the origin star to cancel (`"Whoa!"`).
  - **Combined Fleet Groups (v5.0)**: Check multiple stationed fleets (or click **`Group All`**) before dragging to launch Fighters, Colony Ships, and Tankers together at synchronized speed.
  - Press **`Tab`** to cycle fleets at the selected star.
- **Build & Custom-Design Ships (`+` / Double-Click Colony)**: Open the **Shipyard** modal to build existing classes instantly or design custom hulls using your current tech levels.
- **Global 100% Budget & Local Mine/Terra Split**: Drag any bar in the **Global 100% Budget** allocator (`Ships`, `Tech`, or each owned colony) — the others scale proportionally. Use the **Mine ↔ Terra** slider (in the top bar or Colony panel) to steer each colony between **Mining** finite Metal and **Terraforming** toward `72°F`. Excess spending rolls cleanly into **Ship Savings**.
- **6 Tech Tracks**: Open the **Tech (6)** tab to allocate logarithmic spending across **Range**, **Speed** (travel speed + combat initiative), **Weapons**, **Shields**, **Miniaturization** (less Metal, more Money), and **Radical Tech** (breakthrough surges!).
- **Diplomacy, Star List & History Graphs**: Use the right-edge dock to sort all explored stars, toggle AI empires between **Like** and **Don't Like** (mutual `Like` = Alliance + shared refueling!), send messages or Money/Metal gifts, and inspect the **1,000-Year History Graph & Compare Players** table.
- **Battle Replays**: Click any battle entry in the **Events** tab (or double-click a battle-scarred star) to watch the animated round-by-round replay.
- **Auto Play (`A`) & Utilities**: Press **`A`** to toggle **Auto Play** (`1x / 2x / 4x`), **`Space`** to **End Turn** (`+10 Years`), **`M`** to mute Web Audio SFX, **Save / Load**, or **New Galaxy** (`1–7` AIs, `Small`–`Huge`, `Ring / Spiral / Cluster / Random`, optional **Solar Novas**).
