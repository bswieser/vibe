# Eagle One Mk-IX — Space: 1999 Lunar Orbit Demo & Hangar Inspector

Launch **Eagle One** off **Moonbase Alpha Pad 2** on a full 68-second lunar orbit flight—complete with VTOL vertical liftoff, gravity-turn orbital insertion, nightside free-fall coast, a 180° RCS retrograde attitude flip, main-engine de-orbit retro-burn, and controlled VTOL touchdown back on Pad 2—or switch to **Hangar** mode to inspect the 108,000-triangle studio `Eagle.3ds` model up close.

---

## Quick Start
1. Start the Vibe local server from the repo root:
   ```powershell
   py -3 server.py
   ```
2. Open `http://127.0.0.1:8080/Eagle/index.html` (or click **Launch ↗** on the **Eagle One (Space: 1999)** card in the Vibe Hub).

---

## Camera Views & Keyboard Controls
| Key | Action |
| :--- | :--- |
| `1` | **POV Cockpit** — 1st-person view through the Eagle dual-viewport brow with live artificial horizon, pitch & altitude readouts |
| `2` | **Chase Cam** — Dynamic trailing camera following liftoff, orbit, retrograde flip & landing (default) |
| `3` | **Drone Cam** — Cinematic orbital camera (`Q` / `E` to orbit left/right around the craft) |
| `4` | **Hangar Inspector** — Free mouse orbit/zoom on Moonbase Alpha Pad 2 with 6 camera presets (`3/4 Hero`, `Beak`, `Engines`, `Profile`, `Top`, `Pad Low`) |
| `V` | Cycle flight cameras (`POV` → `Chase` → `Drone`) |
| `P` | Pause / resume the 68s Lunar Orbit Demo |
| `R` | Replay the mission from `T-3s` countdown |
| `Space` *(hold in Hangar)* | Test-fire the 4× ventral VTOL thrusters |

---

## Craft & Visualization Options
- **Model Source**: Switch instantaneously between the high-detail studio **`Eagle.3ds`** mesh (60 named sub-meshes, cockpit astronauts, PBR material upgrades) and the **`Procedural`** Three.js build.
- **Mission Pods**: Swap between **`Passenger`**, **`Cargo`**, **`Rescue`**, and **`Lab`** pods at any time (even mid-orbit!).
- **Orbit Playback**: Scrub anywhere along the `0–68s` mission timeline, toggle `0.5× / 1× / 2×` playback speed, toggle the orbital track guide, or turn continuous looping on/off.
- **Hangar Mechanisms**: Release/lock the **Pod Clamps**, extend/retract the **Landing Gear**, and test **Main Engines (4×)** or **VTOL Thrusters (4×)** via sliders.
- **Visualization**: Toggle **Exploded View** to separate the command module, spine frame, engine cluster, landing gear, and mission pod, or inspect topology with **Wireframe**.

---

## Tests
```powershell
node --test Eagle/tests/eagle-mission.test.mjs
node Eagle/tests/browser-smoke.mjs
```
