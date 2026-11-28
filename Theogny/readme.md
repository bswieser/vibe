# Theogny — Ancient Greece Mythic Strategy (`readme.md`)

A turn-based strategy game set across Ancient Greece (`63 × 49` isometric hex map, 23 City-States, 25 Historical Regions, 18 Olympian & Chthonic Gods), blending *Wizard's Quest* army stacking and relic questing with *Strategic Conquest* city-state point allocation, combined arms, and naval warfare.

## Launching
Start the root development server:
```bash
python server.py
```
Open **http://127.0.0.1:8080/Theogny/** (or click **Theogny** in `vibe.htm`).

## How to Play
- **Move & Attack**: Click one of your **Army Stacks** on the map to highlight reachable **Green (Move)**, **Red (Assault)**, and **Blue (Embark/Disembark)** hexes, then click a destination hex.
- **Raise Armies & Build**: Click any owned **City-State** to spend **Points** on **Hoplites**, **Horse**, **Archers**, **Triremes (Boats)**, **Wagons**, **Heroes**, and **Oracles**, or construct **Agora**, **Walls**, **Barracks**, **Temple**, and **Shipyard** upgrades.
- **Split Stacks & Oracle Divination**: Select a stack in the right sidebar to **Split Stack** onto an adjacent hex, or trigger an **Oracle's Divine** vision to reveal hidden Mythic Relics within 6 hexes.
- **Single Presiding God & Petitions**: Only **one God** presides on the board at a time, projecting both a **Tile Aura** and a **Regional Aura** across their `gRGN` province. Build a **Temple** or train an **Oracle**, then click **Petition** to summon any of the 18 Gods.
- **Diplomacy**: Click **Send Herald** to dispatch a Delegation proposing an Alliance or demanding Surrender — or decide the fate of incoming delegations (beware **Nemesis** if you slay a herald!).
- **Victory**: Win by securing **3 Mythic Relics** at your Home Capital (the **Golden Fleece** counts as **2**!), holding **12 City-States** (Hegemony), eliminating all rivals, or leading in Glory at the turn limit.

## Auto Play & Controls
- **Auto Play (`A`)**: Toggle **Auto Play** in the top bar (or press **`A`**) and adjust speed (`1x / 2x / 4x`) to let the strategic AI play turns automatically. Choose **New Game → Watch AI vs AI** for a full 4-faction spectator match.
- **End Turn**: Click **End Turn** or press **`Space`** / **`Enter`**.
- **Pan & Zoom**: Drag the map, click/drag the bottom-left **Minimap**, use **Arrow Keys**, scroll the mouse wheel, or press **`+` / `-`**.
- **Connected Territory & Regional Control**: Every faction begins owning only its Home Capital. Land armies organically stake territory along their march — or enable **Opening Draft (6 hexes)** in **New Campaign** for a *Wizard's Quest*-style pre-game territory draft! Only hexes contiguously connected back to an owned **City-State** (counted once per hex — never double-counted between adjacent cities) produce Points (`+1 Pt` per 3 connected hexes); cut-off hexes show a dashed border and produce `0` until reconnected. Owning all City-States in a `gRGN` region plus `min(12, 25%)` of its connected land hexes unlocks the **Regional Control Bonus**.
- **Custom Starting Cities & Options**: Click **New** to pick any of the **23 Greek City-States** for each player (1 Human, multi-Human hotseat, or AI vs AI), toggle **Balanced Rules**, enable **Opening Draft (6 hexes)**, or toggle **Wrath of the Gods** (*Spaceward Ho!*-inspired anti-snowball: if one polis grows overwhelmingly dominant, Olympus humbles their hubris with Nemesis, frontier city revolts, thunderbolts, and an underdog rally).
- **Visual & Utility Toggles**: **Fog (`G`)**, **Color / Classic Mac B&W**, **Grid**, **Lands** (territory borders), **Regions**, **Icons (49)** gallery, **Dev Mode (`D`)**, **SFX Mute (`M`)**, **Save / Load**.
- **Dev Mode / Classic Map Explorer (`D`)**: Press **`D`** (or click **Dev (D)**) to switch into the original pre-game Hex Map Explorer & Sandbox — featuring **Clean Map View**, **Hex & 6-Neighbor Inspector**, **Jump to City/Region**, **A* Pathfinder** (`Shift+Click` with Land/No-Mtn/Sea/Divine Flight), **Instant 18-God Summon**, **Freehand Piece / Multi-Flag / Relic / Building Painter** (also clickable directly from **Icons (49)**), **Reveal All Relics**, and **`+50 Pts`**. Press **`D`** again to return straight to your campaign.

## Full Rules Manual
See **[manual.md](manual.md)** for complete combat tables, unit stats, relic effects, and all 18 Gods' Tile & Regional powers.
