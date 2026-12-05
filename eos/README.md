# Space Stations (EOS) — Operations Manual (`README.md`)

> *An homage to Karl Buiter's 1987 Apple II / Commodore 64 classic **E.O.S.: Earth Orbit Stations** (Electronic Arts).*

## Launching
Run the Vibe development server from the repository root:
```bash
python server.py
```
Then open **http://127.0.0.1:8080/eos/** (or launch **Space Stations (EOS)** from `vibe.htm`). You can also open `eos/index.html` directly over `file://` — it is **100% offline** with zero external dependencies or build steps.

---

## Quick-Start Mission Guide
1. **Pick a Mission & Roster**: On the Title Screen, choose any of the **7 official missions** (start with **1. Research** for a crisp 2-year introduction) and configure **1–4 Space Directors** as `Human`, `AI`, or `Off` (set all active directors to `AI` for **AI vs. AI Spectate**!).
2. **Build Your First Orbital Station (`Tools → Stations`)**:
   - Click a module in the Command Window to enter **Place Mode** (`R` rotates 90°, `Esc` cancels).
   - Every operational modular station needs a **Command** hub (`4` docking ports), **Logistics** bay, **Power** (`Station Power` or `Solar Collector`), **Life Support** (`Life A`/`Life B`), and **Galley & Gym** so your net `Life`, `GGym`, and `Power` stay `>= 0`.
   - Snap matching docking ports together cleanly on the `12×11` grid; use **`Shift + Arrow Keys`** to shift the entire station if you need room on one edge.
3. **Earn Credits, Then Push Research (`Tools → Commerce` / `Research`)**:
   - Click any placed Commerce/Research module (e.g., *Chemical Lab*, *Pharmaceutics Lab*, *Solar Collector*, *Building Platform*) to toggle it between **Commerce** (green — earns credits), **Research** (blue — earns Tech Points), or **Inactive**.
   - Press **`G`** while a module is selected to bulk-apply its status across all matching modules on your station.
   - Tune service prices in **Commerce**, buy permanent **Advertising** to capture market share, and earn **>50% Sponsorships** to slash operating costs!
4. **Advance Quarters & Expand Across the Solar System**:
   - Click **Next Quarter** (or **Auto-Run** in AI Spectate mode) to collect revenue, resolve breakthroughs, and read the **Space News** bulletin (`View → News`).
   - Use **Goodies → Bank** for `7%` savings or `10%` credit-line loans, **Tools → Shuttles** when Shuttle Manifests are enabled, and **Tools → Planets** to launch Probes, Cargoliners, Jupiter Explorers, Fuel Depots, Ore Mines, and deep-space Settlements!

---

## Controls & Shortcuts
| Input | Action |
| :--- | :--- |
| **Top Menus (`Tools`, `Goodies`, `View`)** | Switch between Station/Commerce/Research/Shuttles/Planets, Bank/Trade/Save-Load, and News/Income/Libraries |
| **Left-Click on `12×11` Grid** | Place selected module (in Place mode) or inspect/toggle existing module |
| **`R`** | Rotate module blueprint `90°` clockwise while placing |
| **`Esc`** | Cancel module placement or close active modal dialog |
| **`G`** | Bulk-apply selected module's Commerce/Research/Inactive status to all identical modules |
| **`Shift + Arrow Keys`** | Shift entire station layout 1 cell across the `12×11` grid |
| **CRT / Audio buttons** | Toggle 8-bit CRT scanline overlay and Web Audio SID/Apple II SFX |

---

## All 7 Missions
1. **Research** *(Beginner, 2 yrs)* — Highest Technology Points by Spring 1998.
2. **Dry Dock** *(Standard, Race)* — First Director to complete an orbital Dry Dock (`20` Dry Dock cargo, requires `Con B-50`).
3. **Shuttle!** *(Intermediate, 4 yrs)* — Schedule Shuttles (`14t`) & SD/HLVs (`24t`) a quarter in advance; highest Tech Points by Spring 2000.
4. **Mars Rescue** *(Hard, 3.5 yrs)* — Build a **Space Hospital** (`12` cargo) in Mars orbit before Fall 1999 (`1,000 cr` start).
5. **Lunar Base** *(Advanced, Race)* — First Director to establish a permanent **Settlement** on the Moon.
6. **Space Colony** *(Expert, Grand Race)* — Complete an O'Neill **Space Colony** (`100` cargo + `40` processed ore via the 4-stage `Ore Mine → Catcher → Materials Plant → Fabrication Plant` chain).
7. **Search For Life** *(Epic, 10 yrs)* — Survey 30 Solar System worlds with Probes, Com Bases (Earth + Jupiter), Jupiter Explorers & Settlements; highest Discovery Points by Spring 2006.

---

## Saves & Local Disks
- Automatic quarter-end **Auto-Save** plus **5 named `localStorage` Mission Disk slots** (`Goodies → Save / Load`), and portable **`.json` Export / Import** for sharing or backing up campaigns.

## Documentation & Research Archive
- **[spec.md](spec.md)** — Technical architecture & verification commands.
- **[vers.md](vers.md)** — Version history & Vibe Hub integration notes.
- **[EOS_REBUILD_SPEC.md](EOS_REBUILD_SPEC.md)** — Exhaustive Appendix A–F design specification.
- **`reference/`** *(local archival folder)* — Transcribed 1987 *Manual of Operations*, original C64 PDF scan, 1987–1988 magazine reviews (*CGW*, *Compute!*), and Appendix F reference sheets.
