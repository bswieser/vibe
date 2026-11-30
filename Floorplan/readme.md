# 2D / 3D Floorplan Editor — User Manual (`readme.md`)

## Launching
Run the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/Floorplan/** in your browser (or launch **Floorplan** from `vibe.htm`).

The application is **100% offline** — zero external CDNs, zero Firebase dependencies. Opening it immediately loads the preserved 41-element floorplan (`floorplan.json` / embedded `DEFAULT_ELEMENTS`) and auto-saves any edits to browser `localStorage` (`vibe-floorplan-v1`).

## 2D Editor Controls
- **Add Elements (Left Toolbar)**:
  - `🧱` Wall, `🚪` Door, `🪟` Window, `🔥` Fireplace, `🔲` Region / Connecting Joint, `📷` 3D Camera.
- **Select, Move & Snap**:
  - Click any element to select it and inspect or edit it in the **Properties** sidebar.
  - Drag elements to move them. Doors, windows, and fireplaces **magnetically snap** and auto-rotate onto nearby walls (`SNAP_THRESHOLD = 20`).
  - Moving a wall carries objects mounted on it; moving a Region with **Acts as Connecting Joint** enabled carries overlapping elements with it.
  - Hold **`Ctrl`** while dragging a wall to snap corners and rubber-band stretch connected perpendicular walls.
- **Resize, Rotate & Nudge**:
  - Drag any of the **8 resize handles** around the selected element.
  - Click `🔄` in Properties to **Flip / Rotate 90°** (rotating a wall also rotates attached doors/windows around its center; rotating a camera increments its yaw by 90°).
  - Use **Arrow Keys** to nudge by 1 unit (`Shift + Arrow` for 10 units).
- **Navigation & History**:
  - Drag empty canvas background or middle-click drag to **Pan**.
  - Use `➕` / `➖`, **`Ctrl + Scroll`**, or `🏠` (**Fit / Reset View**) to zoom and center the floorplan.
  - **`Ctrl + Z`** / `↩️` to Undo; **`Ctrl + Y`** or **`Ctrl + Shift + Z`** / `↪️` to Redo; **`Delete`** / **`Backspace`** to delete the selected element.

## Offline 3D Viewer (`🧊`)
- Click **`🧊`** in the left toolbar (or **`👁️ Look Through Camera`** when a camera element is selected) to launch the pure-Canvas 3D renderer.
- **Orbit / Iso Mode**:
  - **Left-drag**: orbit around the floorplan.
  - **Right-drag**: pan target across the floor plane.
  - **Scroll wheel**: zoom in/out.
  - **WASD / Arrow keys**: pan target.
- **Camera POV Mode (`📷 Camera POV`)**:
  - Places you inside the selected (or first) 3D camera at its configured `elevation`, `angle` (yaw), and `fov`.
  - **Left-drag**: look around (yaw syncs live back to the 2D floorplan).
  - **WASD / Arrow keys**: walk through the floorplan (position syncs live back to 2D).
- **Interactive Swinging Doors**:
  - Click any door in 3D (Orbit or POV mode) to smoothly swing it open or closed.
- Press **`Escape`** or click **`✕ Close 3D`** to return to 2D.

## Properties, Data & Exports
- **Properties Sidebar**: Edit Label, X, Y, Length (W), Depth (H), Vertical Height (`zHeight`), Elevation (`elevation`), Region Connecting Joint toggle, Door Type / Swing (`open`, `in-left`, `in-right`, `out-left`, `out-right`, `double-in`, `double-out`), and Camera Yaw/FOV sliders.
- **Exports & Persistence**:
  - **📊 Export Takeoff (CSV)**: Downloads `takeoff.csv` with dimensions, heights, elevations, door swing types, and overlapping `Related` IDs.
  - **🖼️ Export SVG**: Downloads a clean standalone `floorplan.svg` (no interactive handles).
  - **💾 Save JSON / 📂 Load JSON**: Save or load floorplans locally as JSON.
  - **🔄 Reset to Saved Floorplan**: Restores the embedded 41-element saved floorplan (undoable via `Ctrl+Z`).
