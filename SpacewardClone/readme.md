# Spaceward Ho! — Galactic Frontier Strategy (`readme.md`)

A full-featured, 100% offline 4X turn-based galactic strategy game for **1 Human vs. 1–7 AI Opponents** (plus **Watch AI vs AI** and mid-game **Auto Play**), faithfully inspired by Delta Tao's *Spaceward Ho! 3.0*.

## Launching
Start the root development server:
```bash
python server.py
```
Open **http://127.0.0.1:8080/SpacewardClone/** (or click **Spaceward Ho!** in `vibe.htm`).

## Controls & Gameplay
- **Navigate Galaxy**: Drag empty space or the floating **Minimap** to pan; scroll wheel or **`+` / `-`** to zoom; **`Fit`** / **`Home`** or **Arrow Keys** to frame the galaxy.
- **Launch Fleets (Drag-to-Move)**: Click and drag directly from any star with your fleets to another star. A yellow ring shows fuel range:
  - **Double-headed green arrow**: Safe **round-trip** fuel.
  - **Single gold arrow**: **One-way** trip (warning: may become marooned if destination isn't owned or allied!).
  - **Dotted red line**: Out of range.
  - Drop back onto the origin star to cancel a queued order (`"Whoa!"`). Press **`Tab`** to cycle fleets at the selected star.
- **Build & Custom-Design Ships (`+` / Double-Click Colony)**: Open the **Shipyard** modal to build existing classes instantly or design custom **Fighters**, **Scouts** (`+2` Range, `-1` W/S), **Colony Ships** (also act as Tankers), and immobile **Satellites** (orbital defense rings) using your current tech levels.
- **Global 100% Budget & Local Mine/Terra Split**: Drag any bar in the **Global 100% Budget** allocator (`Ships`, `Tech`, or each owned colony) — the others scale proportionally. Use the **Mine ↔ Terra** slider (in the top bar or Colony panel) to steer each colony between **Mining** finite Metal and **Terraforming** toward `72°F`. Excess spending rolls cleanly into **Ship Savings**.
- **6 Tech Tracks**: Open the **Tech (6)** tab to allocate logarithmic spending across **Range**, **Speed** (travel speed + combat initiative), **Weapons**, **Shields**, **Miniaturization** (less Metal, more Money), and **Radical Tech** (breakthrough surges!).
- **Diplomacy, Star List & History Graphs**: Use the right-edge dock to sort all explored stars, toggle AI empires between **Like** and **Don't Like** (mutual `Like` = Alliance + shared refueling!), send messages or Money/Metal gifts, and inspect the **1,000-Year History Graph & Compare Players** table.
- **Battle Replays**: Click any battle entry in the **Events** tab (or double-click a battle-scarred star) to watch the animated round-by-round replay.
- **Auto Play (`A`) & Utilities**: Press **`A`** to toggle **Auto Play** (`1x / 2x / 4x`), **`Space`** to **End Turn** (`+10 Years`), **`M`** to mute Web Audio SFX, **Save / Load**, or **New Galaxy** (`1–7` AIs, `Small`–`Huge`, `Ring / Spiral / Cluster / Random`, optional **Solar Novas**).
