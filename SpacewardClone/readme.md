# Spaceward Ho! Lite — User Manual (`readme.md`)

## Launching
Run the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/SpacewardClone/** (or select **Spaceward Ho! Lite** from `vibe.htm`).

## Controls & Gameplay
- **Select Planet / Fleet**: Left-click any planet or orbiting fleet on the galaxy map to inspect its stats in the right-hand panel.
- **Navigate Map**: Scroll the map panel or click/drag directly on the floating **top-left minimap** to jump the viewport.
- **Build Ships**: Select one of your owned planets (starting with **Earth**) and click **Build Scout**, **Build Fighter**, or **Build Colony Ship**.
- **Toggle Mining**: Select an owned planet and click **Mining: ON/OFF** to start or pause metal extraction (a red center dot marks paused mining).
- **Issue Fleet Move Orders**: Click and drag from one of your stationed fleets to any destination planet inside the yellow range ring (dashed line turns green on valid targets, red if out of range), then release to dispatch.
- **Colonize Worlds**: Send a **Colony Ship** to an uninhabited planet; upon arrival it establishes a new colony and is consumed.
- **Research & Development**: Adjust the **Range**, **Speed**, **Weapons**, and **Shields** sliders to allocate your per-turn research budget (capped at 20% of treasury or 500 Money).
- **Advance Turn**: Click **End Turn** to move fleets, grow populations, mine metal, advance research, and let the Klingon Empire AI take its turn.
- **New Galaxy**: Click **New Galaxy** to generate a fresh star map and restart from Turn 0.
