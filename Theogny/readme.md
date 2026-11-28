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
- **Single Presiding God & Influence Aura**: Choose any of the **18 Greek Gods** in the **Presiding God** card and click **Summon** + any hex. Only one God presides on the board at a time, automatically highlighting both their direct hex and their entire `gRGN` Historical Region aura.
- **Complete Retro Icon Set (49 Icons)**: Click **Icon Set (49)** in the top bar to inspect all **18 Gods**, **8 Units/Leaders/Delegation** (`Hoplite`, `Horse`, `Archer`, `Boat`, `Wagon`, `Hero`, `Oracle`, `Delegation`), **8 Mythic Relics** (`Golden Fleece`, `Aegis`, etc.), **5 City Buildings**, and **10 Authentic Flags** in both Color and Classic Mac B&W. Click any piece in the gallery or sidebar to place it on the map (placing multiple tiny flags on one hex fans them cleanly to represent stacked soldier units!).

## Full Game Rules Manual
See **[manual.md](manual.md)** for the complete reconstructed rules of play (*Wizard's Quest* × *Strategic Conquest* hybrid: Hoplites, Horse, Archers, Boats, Wagons, Heroes/Oracles, City Point allocation, Mythic Relics including the Golden Fleece, all 18 Gods' appearances & petitions, and Delegations).
