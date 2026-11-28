# Theogny — Ancient Greece Hex Map Explorer (`readme.md`)

## Launching
Start the root development server:
```bash
python server.py
```
Open **http://127.0.0.1:8080/Theogny/** (or click **Theogny** in `vibe.htm`).

## Controls & Features
- **Pan**: Drag the map with the mouse, click/drag the bottom-left **Minimap**, or press **Arrow Keys / WASD**.
- **Zoom**: Scroll the mouse wheel, press **`+` / `-`**, or click **Fit Map** / **1:1** in the top bar.
- **Inspect Any Hex**: Hover for live coordinates/terrain/region; **Click** any hex to inspect its ID (`#1..#3087`), `(col, row)`, terrain, city-state, historical region, and all 6 adjacent hexes.
- **Test A* Pathfinding**: Click a starting hex, choose **Land**, **Land (No Mountains)**, **Sea**, or **Divine Flight**, then **`Shift+Click`** any destination hex to compute and draw the optimal hex route across Greece.
- **Visual Toggles**: Switch between **Color** and **Classic Mac B&W** tile sets, toggle the **Hex Grid**, **City Labels**, **25 Region Tints**, and **Unit/God/Flag Pieces**.
- **Place Authentic Sprites**: Pick **Zeus**, **Boat**, **Wagon**, or **Flag 1–10** in the right sidebar and click hexes to preview the original 2004 sprites directly on the map (`Esc` cancels placement).

## Full Game Rules Manual
See **[manual.md](manual.md)** for the complete reconstructed rules of play (*Wizard's Quest* × *Strategic Conquest* hybrid: Hoplites, Horse, Archers, Boats, Wagons, Heroes/Oracles, City Point allocation, Mythic Relics including the Golden Fleece, all 18 Gods' appearances & petitions, and Delegations).
