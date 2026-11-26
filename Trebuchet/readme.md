# Trebuchet Lab — User Manual (`readme.md`)

## Launching
Run the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/Trebuchet/** (or select **Trebuchet Lab** from `vibe.htm`).

## Controls & Features
- **Mass & Dimensions Sliders**: Adjust Counterweight (`M1`), Projectile (`M2`), Pivot Height (`h`), Short Arm (`L1`), Long Arm (`L2`), Sling Length (`L3`), and Release Pin Angle. The **Live Prediction** HUD updates range, efficiency, and potential energy immediately.
- **Auto-Scale Ratios to Height**: Automatically sets balanced arm and sling ratios from your chosen pivot height `h`.
- **FIRE / STOP / Reset**: Run the live animated Verlet simulation with dynamic camera tracking and landing marker.
- **Saved Designs**: Name and save configurations to browser `localStorage`, reload them from the dropdown, or delete saved entries with `✕`.
- **Blueprints**: Click **Download Blueprint** for a custom text cut/materials list, or **Arm Drill Map ↗** to open the 54" 2×4 throwing-arm SVG drill template (`blueprint.html`).
