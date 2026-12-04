# Choplifter 3D — User Manual (`readme.md`)

> *An homage to Dan Gorlin's 1982 Apple II classic **Choplifter**.*

## Launching
Start the repository development server from the workspace root:
```bash
python server.py
```
Then open **http://127.0.0.1:8080/Choplifter3D/** in your browser. Everything runs 100% offline with zero external CDN dependencies.

## Controls
- **Flight (8-Way)**:
  - **Arrow Keys** (combine adjacent arrows for diagonals)
  - **Numpad `1`–`9`** (`8`/`2`/`4`/`6` cardinals, `7`/`9`/`1`/`3` pure diagonals)
  - **`W` / `S` / `D`** (or full **`W` / `A` / `S` / `D`** when **Controls: WASD** mode is active via **`C`**)
- **Altitude**:
  - **Ascend**: **`A`** (Classic mode), **`Q`**, or **`PageUp`**
  - **Descend**: **`Z`**, **`E`**, or **`PageDown`**
- **Toggles & Mission Actions**:
  - **`T`** (or **Toggle Fill** button): Switch between **Solid** shaded 3D and **Wireframe** vector mode.
  - **`M`** (or **Mode** button): Switch between **Base Drop-Off** (carry up to 8 aboard and land on the blue **Home Helipad**) and **Instant Rescue** (original prototype instant scoring).
  - **`C`** (or **Controls** button): Toggle between **Classic (`A`/`Z`)** and **WASD (`Q`/`E`)** control schemes.
  - **`R`** (or **Reset Mission** button): Reset helicopter, survivors, and score.

## How to Play
1. Use the top-right **Radar Minimap** to spot yellow ground survivors scattered across the forested terrain.
2. Fly over a survivor and descend with **`Z`** / **`E`** / **`PageDown`** until your skids settle near the ground (watch your soft ground shadow directly beneath the helicopter to align your landing).
3. Nearby survivors will wave and run toward your landed helicopter to climb aboard (up to **8** passengers at once).
4. Take off with **`A`** / **`Q`** / **`PageUp`**, follow the blue **`H`** marker (or edge arrow) on the radar back to the glowing blue **Home Helipad**, and touch down to bank all onboard survivors!
