# Copts and Robbers & Map Master Pro

An HTML5 homage to the classic 1981 Apple II labyrinth adventure **Copts and Robbers** (Sirius Software) — complete with three playable worlds and **Map Master Pro**, the built-in reverse-engineering studio used to slice, wire, and export those maps.

---

## 1. Playing the Game (`index.html`)

Open `index.html` (or click **Copts and Robbers** in the Vibe Hub) to play.

### Controls
| Key | Action |
|---|---|
| **Arrow Keys** or **WASD** | Move Explorer (cross room borders to enter adjacent rooms) |
| **Space** | Pick up / swap item, open a Coffin (while holding the Key), or drop held item |
| **P** | Pause / Resume |
| **R** | Restart current level |

### Levels
1. **Level 1: The Crypt** — Classic 16-room Apple II labyrinth. Find the **Key**, unlock Coffins to recover all **4 Stars**, deposit them in the **Vault** (Room 18) to dissolve the Orange and Green barriers, and place the **Vase** inside the inner vault chamber to win!
2. **Level 2: Wings** — Higher-resolution 16-room labyrinth with randomized coffin contents and tighter corridors. Same 4-Star Vault & Vase victory goal.
3. **Level 3: Adventure** — 14-room tribute to Atari 2600 *Adventure*. Carry the **Key** into a Castle room to raise its gray portcullis gate, retrieve the **Vase (Chalice)**, and carry it into **Room 1** to win! Unlinked room exits warp you to a random chamber.

### Items & Hazards
- **Key** — Opens locked Coffins (and opens Castle Gates in Level 3 whenever present in the Castle room).
- **Star** — Deposit 4 Stars in the Vault to unlock the final treasure barrier.
- **Vase** — Final win treasure (bring to the inner Vault in Levels 1–2, or to Room 1 in Level 3).
- **Ring** — Repels Mummies (works both while carried and when dropped on the floor) and grants touch immunity.
- **Stone** — Smashes and destroys Mummies on contact.
- **Magnet** — Pulls all other items in the current room (except the Ring) toward you.
- **Mummies** — Hide inside Coffins and chase you on sight. First touch warns you (`Mummy touched you! RUN!`); escape to another room to clear the danger or a second touch kills you.
- **Ghosts** — Drift through walls across rooms, stealing loose items, mummies, or whatever you are holding before randomly dropping them elsewhere.

---

## 2. Creating & Reverse-Engineering Maps (`editor.html`)

Open `editor.html` (or click **Map Editor** from the game's top bar) to launch **Map Master Pro**.

### 4-Step Workflow
1. **1. Extractor**
   - Click **Upload Map Image** to load a PNG/JPG map screenshot.
   - Adjust **Origin X/Y** and **Room W/H** until the blue slice grid aligns with the rooms.
   - Click any room and press **Auto-Detect** to measure pixel tile width/height, then press **Extract Selected** or **Auto-Rip All Rooms**.
   - Optionally select multiple extracted cards and click **Fuse (OR)** to combine overlapping wall variants, then click **Commit to Project**.
2. **2. Templates**
   - Select any template to paint/erase walls by clicking and dragging on the pixel grid.
   - Rename IDs, resize Columns/Rows, shift pixels with the **Nudge** arrow buttons (`↑ ↓ ← →`), mark a template as a **Vault**, or edit raw **Library JSON**.
3. **3. Topology**
   - Click **Auto-Reconstruct from Map** to match every room in your uploaded image against your templates and automatically wire both adjacent and torus wrap-around exits.
   - Drag room cards on the **Canvas** (automatically snapped to a 15px grid with A\* orthogonal link routing), drag anchor dots (`N/E/S/W`) to connect rooms, click any link line to sever it, or use **Left/Right** arrow keys while a room is selected to cycle its template.
   - Switch to **Table** view for quick inline template/color edits.
4. **4. Preview**
   - Inspect the force-directed grid recomposition with adjustable **Gap**, **Map Opacity**, **Overlay Opacity**, **Links**, and **Tiles** toggles.

### Saving & Exporting
- **Save JSON / Load JSON**: Save or restore full editable `map_project.json` files.
- **Dump JS**: Generates hex-packed `LEVEL_TEMPLATES` and CSV `MAP_STATE` constants ready to paste directly into `copts-engine.js`.

---

## 3. Running Tests

From the `D:\Arlene\vibe` workspace root:
```bash
node --test CoptsnRobbers/tests/copts-engine.test.mjs
node CoptsnRobbers/tests/browser-smoke.mjs
```
