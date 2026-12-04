# Vector Sabotage

Arcade turret-defense shooter and homage to Mark Allen's 1981 Apple II classic *Sabotage* (On-Line Systems), built with vector HTML5 Canvas graphics, articulated stick-figure paratroopers, particle effects, and a live Asset Debugger.

## Launching
From the repository root, start the local HTTP server:
```bash
python server.py
```
Then open:
- `http://127.0.0.1:8080/Sabotage/`

## Controls
- **Start / Restart**: Click the overlay or press **Space** / **Enter** on the Start or Game Over screen.
- **Left / Right Arrow**: Rotate the turret barrel.
- **Space** or **Up Arrow**: Fire shells.
- **Mouse Click on Canvas**: Smoothly track turret toward click point and fire.
- **`` ` `` (Backquote)** or **P**: Pause / Resume.
- **M**: Mute / Unmute procedural retro Web Audio SFX.
- **Dev Tools** (collapsible panel below controls):
  - **J**: Spawn a bomber jet on demand.
  - **D**: Toggle the interactive **Asset Debugger** (edit paratrooper pose sliders, helicopter/plane JSON geometry, toggle animations, and export data).
  - **Simple Draw (Rectangles)**: Diagnostic toggle to render bounding boxes instead of vector artwork.

## Gameplay
- Defend your central turret platform against waves of helicopters dropping paratroopers (and high-speed jet bombers starting on Wave 5).
- Shoot helicopters (`25 pts`), planes (`50 pts`), bombs (`5 pts`), or airborne paratroopers (`10 pts`). Shooting a paratrooper's parachute causes them to plummet to the ground. Landed paratroopers cannot be shot (faithful to classic *Sabotage*).
- High scores persist automatically in `localStorage`.
- **Defeat Conditions**:
  - `5` paratroopers land on either the left or right side of the turret (overrun).
  - Any enemy bomb reaches the ground (base destroyed).
