# Wireframe Choplifter Enhanced — User Manual (`readme.md`)

## Launching
Run the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/Choplifter/** (or select **Wireframe Choplifter** from `vibe.htm`).

To open the companion **3D Apache Modeler & SVG Animation Studio**, visit **http://127.0.0.1:8080/Choplifter/modeler.html**, click the **3D Apache Modeler ↗** button in the game HUD, or select **3D Apache Modeler** from `vibe.htm`.

For the separate 3D chase-camera helicopter game, see **Choplifter 3D** (`../Choplifter3D/`).

## Controls
- **Arrow Keys** (or on-screen **Up / Down / Left / Right** buttons): Fly with realistic helicopter thrust and momentum.
- **Double-tap `←` or `→`** (or press **`R`** / click **Rotate**): Turn helicopter between facing **Left**, **Forward** (camera-facing bomb mode), and **Right**.
- **`Space`** (or **Land/Takeoff**): Land when near the ground, or lift off from landed state.
- **`F`** (or **Fire**): Fire cannons horizontally when facing Left/Right, or drop bombs downward when facing Forward.

## Objective & Gameplay Tips
1. Fly right out of your green **BASE** safe zone and locate the hostage bunkers (`H: 8`) using the top-right **radar minimap**.
2. Shoot or bomb a bunker to break it open and release the hostages inside.
3. Eliminate or evade the patrolling **Enemy Tank** (and **Enemy Chopper** starting on Level 2) — enemies will target exposed hostages as well as your helicopter!
4. Descend gently (avoid hard landings!) and press **`Space`** to land near liberated hostages. Up to **8 hostages** can board at once.
5. Fly back to **BASE**, land with **`Space`** to let passengers run safely inside, and rescue at least one hostage before all hostages in the level are accounted for to advance to the next level.
