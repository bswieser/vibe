# BilesToad — Version Archaeology & Drift Notes

All 44 legacy HTML/JS files and 3 unused alternate sprite files from the original `BilesToad/` workspace have been archived into `BilesToad/turf/` (gitignored). The canonical playable version is now [index.html](file:///D:/Arlene/vibe/BilesToad/index.html) backed by the pure ES module [bilestoad-engine.js](file:///D:/Arlene/vibe/BilesToad/bilestoad-engine.js).

## Branch & Series Archaeology Table

| Series / Files (in `turf/`) | Timestamp Range | Lines | Core Milestones | Drift / Bugs / Notes |
| --- | --- | --- | --- | --- |
| `New folder/bilestoad.htm` | 2025-05-18 16:31 | 607 | Earliest prototype — single articulated fighter with axe & shield, 15 sprites, direct HTML5 port of Bernie Wieser's 2020 *The Bilestoad* homage. | Had the **correct** clockwise `rotatePoint` Y formula (`anchor.y + (dx*sin + dy*cos)`). No presets, no combat, no AI. |
| `New folder/happ2.htm`–`happ8.htm` | 2025-05-18 17:33 – 2025-05-20 10:47 | 327–660 | Sprite vs debug rectangle toggle (`happ2`), tiled background (`happ3`), OOP `Player` class & 2-player hotseat with minimap directional triangles (`happ4`), local sprites & original scaled extents (`happ5`–`happ6`), animated walking legs/feet, zoom slider & layering (`happ7`–`happ8`). | **`rotatePoint` regression introduced in `happ5.htm`**: flipped `pt.y` sign to `anchor.y - (dx*sin + dy*cos)`, rotating SAT collision hitboxes counter-clockwise relative to rendered sprites. |
| `New folder/bt.htm`–`bt8.htm` (+ duplicate `bt2.htm`) | 2025-05-20 11:06 – 16:37 | 613–1024 | SAT polygon collision, per-part HP, limb dismemberment, blood splatters & pools (`bt`–`bt3`), Player 2 AI with attack & flee behaviors + Restart button (`bt4`–`bt5`), arena walls, weapon/shield clash sparkles (`bt6`–`bt8`). | Root `bt2.htm` was an exact byte-for-byte duplicate of `New folder/bt2.htm`. Hand severing (`leftHand`/`rightHand` reaching 0 HP directly) was omitted from `takeDamage`. |
| `New folder/ex1.htm`–`ex5.htm` (+ duplicate `bak/ex2.htm`) | 2025-05-20 18:44 – 22:13 | 607–885 | Joint angle constraint calibration panel, projection line & JSON export (`ex1`), blood trails when HP < 75% (`ex2`–`ex4`), initial visual effects (`ex5`: blur, flame, neon). | `bak/ex2.htm` was an exact byte-for-byte duplicate of `New folder/ex2.htm`. |
| `bak/ef3.htm` | 2025-05-20 23:16 | 1058 | Selectable visual effects (Gaussian Blur, Particle Flames, Neon Pulse, Smear Fire) and Pause/Resume support (`P` key + button). | Introduced a flame-emitter coordinate bug multiplying world coordinate `bounds[2].x * 0.3` as an offset. |
| `bak/lm1.htm`–`lm12.htm` | 2025-05-20 23:48 – 2025-05-22 00:53 | 1088–1818 | "LabMort" arena evolution: 3-minute countdown & **Escape Phase** with random green exit door (`lm3`–`lm4`), beam-in/beam-out teleportation effects (`lm5`), game speed slider (`lm6`), split floor/grid toggles (`lm10`), world-space tiled floor (`lm11`), on-canvas per-fighter health bars replacing DOM bars (`lm12`). | `lm7x.htm` and `lm8x.htm` were experimental branches adding leg/foot HP and referencing **non-existent** `images/leftLeg.png` and `images/rightLeg.png`; reverted cleanly in `lm9.htm`. |
| `a1.htm` | 2025-05-22 07:25 | 386 | **Unrelated stray file**: *"Vector Sabotage - Animation & Wave Start Refinements"* (turret/helicopter/paratrooper arcade game accidentally saved in `BilesToad/`). | Archived to `turf/a1.htm`; not part of BilesToad. |
| `a2.htm`–`a5.htm` | 2025-05-22 08:24 – 11:48 | 1766–2126 | Clean death dismemberment of all limbs & feet (`a2`), multi-AI arena supporting **0–7 AI opponents** spawning in a ring facing center (`a3`, expanded to 7 AIs in `a5`), **Antagonistic (FFA) vs Collaborative** AI modes with friendly-AI separation avoidance (`a4`–`a5`). | **Most complete working legacy monolith (`a5.htm`)**, though still carrying the `rotatePoint` sign bug, missing hand severing, exit tunneling risk, debug rects enabled by default, and external `placehold.co` `onerror` URLs. |
| `labmort.htm` + `game_engine.js` | 2025-05-22 12:30 – 12:36 | 1247 + 1098 | Attempted refactor splitting `a5.htm` into HTML + external `game_engine.js`. | **Broken refactor — crashed on load**: omitted `WORLD_MIN_X`, `WORLD_MAX_X`, `WORLD_MIN_Y`, `WORLD_MAX_Y`, `MAP_CONFIG`, `getPresetData`, `drawMapOverlay`, and `resetPlayer`. |

## Unused Image Assets Archived (`turf/images/`)

Out of 27 original image files in `images/`:
- **24 active images** remain in `BilesToad/images/` (14 fighter/weapon/limb PNGs, `repeatback.jpg` 800×800 tiled floor, and 9 UI control button PNGs).
- **3 unused older alternates** were archived to `turf/images/`: `axeHead1.png`, `body1.png`, and `repeatback1.jpg` (older 600×600 floor texture).

## Summary of Fixes in Canonical Version (`index.html` + `bilestoad-engine.js`)

1. **Restored missing symbols from broken `labmort.htm` split**: Restored `WORLD_MIN_X/MAX_X/MIN_Y/MAX_Y`, `MAP_CONFIG`, `getPresetData`, and `drawMapOverlay` cleanly into the new modular architecture.
2. **Fixed `rotatePoint()` Y-axis rotation sign bug**: Restored clockwise canvas rotation `y = anchor.y + (dx * sin + dy * cos)` so SAT collision polygons match rendered limb/weapon orientations.
3. **Completed limb dismemberment hierarchy**: Added `leftHand` (detaches hand + shield) and `rightHand` (detaches hand + axe shaft + axe head) severing when a hand reaches 0 HP.
4. **Fixed Escape Phase exit detection**: Replaced narrow 10px exit box check with outer half-plane boundary checks so high-speed movement cannot tunnel past the exit trigger.
5. **Decoupled beam-in/beam-out state from rendering**: Moved beam animation completion out of `draw()` into `Player.updateBeamState(now)` inside `stepSimulation()` so headless simulation and rendering stay strictly separated.
6. **Fixed particle flame & smear fire bugs**: Replaced world-coordinate `bounds[2].x * 0.3` flame offset with a local 18px offset, and fixed `createSmearFireParticle` parameter arity.
7. **Sprite mode by default & zero external dependencies**: Defaulted `useRectanglesDebugging` to `false` so authentic *Bilestoad* sprites render immediately (toggleable anytime), made keyboard controls case-insensitive, removed all `https://placehold.co/...` fallbacks, and auto-restarted the arena when changing AI opponent count.
