# Wireframe Choplifter Enhanced — User Manual (`readme.md`)

> *An homage to Dan Gorlin's 1982 Apple II classic **Choplifter**.*

## Launching
Run the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/Choplifter/** (or select **Wireframe Choplifter** from `vibe.htm`).

To open the companion **3D Apache Modeler & SVG Animation Studio**, visit **http://127.0.0.1:8080/Choplifter/modeler.html**, click the **3D Apache Modeler ↗** button in the game HUD, or select **3D Apache Modeler** from `vibe.htm`.

For the separate 3D chase-camera helicopter game, see **Choplifter 3D** (`../Choplifter3D/`).

## Controls
- **Arrow Keys** (or on-screen **Up / Down / Left / Right** buttons): Fly with momentum-driven helicopter thrust.
- **Hold `↓` gently near ground** or press **`Space`** (or **Land/Takeoff**): Land smoothly to board or drop off hostages; press **`↑`** or **`Space`** to lift off.
- **`R`** (or **Rotate** / double-tap `←` or `→`): Rotate helicopter between facing **Right**, **Forward** (camera-facing bomb mode), and **Left**.
- **Hold `F`** (or **Fire**): Auto-fire angled cannons when facing Right/Left, or drop splash-damage bombs when facing Forward.

## Objective & Gameplay Tips
1. You launch right above the cyan **HELIPAD `[H]`** inside the green **SAFE ZONE**, facing **Right** toward the mission.
2. Fly right to locate the hostage bunkers (`HOSTAGES: 8`) shown in yellow on the top-right **radar minimap**, and hold **`F`** to breach a bunker and release the hostages inside.
3. Watch for patrolling **Enemy Tanks** (orange dots on radar — reinforcements roll out from `ENEMY BASE` over time) and the **Enemy Chopper** starting on Level 2. Destroy tanks with 3 cannon shots or 2 bombs before landing!
4. Descend gently near liberated hostages (hold **`↓`** until touchdown or press **`Space`**) — hostages within `180px` will sprint aboard (up to **8 onboard**).
5. Fly back to the **HELIPAD `[H]`** next to **BASE** and land to disembark your passengers safely inside. Rescue at least one hostage before all hostages in the level are accounted for to advance to the next level.
