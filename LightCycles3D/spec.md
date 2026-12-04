# TRON POV: Light Cycles 3D (`spec.md`)

## 1. Overview & Vision
**Light Cycles 3D** (`LightCycles3D/index.html` + `LightCycles3D/lightcycles-engine.js`) is a 100% offline, zero-CDN, classic 1982 **TRON-inspired low-poly 3D Light Cycles** arcade arena built on a custom HTML5 Canvas 2D software 3D polygon & neon-edge renderer.

Players pilot a neon **Cyan Light Cycle** from inside a tactical cockpit HUD with instant mid-race switching between **three live 3D camera views**:
1. **1st-Person POV (`V` / `1`)**: Inside the light-cycle cockpit with banking roll into 90° snaps, canopy nose-cone & wireframe struts, dynamic FOV surge on boost, and flank proximity sensors.
2. **3rd-Person Chase (`2`)**: Low-slung cinematic pursuit camera trailing directly behind your faceted wedge cycle as it extrudes its glowing ribbon light-wall.
3. **Panning Drone Cam (`3`)**: Smoothly orbiting and tracking aerial action camera hovering over the 3D arena — ideal for tactical overview, manual orbit (`Q`/`E`), or **AI Spectator** showdowns.

---

## 2. World Geometry & Core Simulation (`lightcycles-engine.js`)

### 2.1 Arena Grid & Presets
- **Coordinate System**: Continuous floating-point world coordinates `(x, z)` inside an expansive **`200 × 200`** arena (`4×` area of the initial prototype, floor grid spacing `8.0` units, jet-wall height `3.2` units).
- **3–2–1–GO! Launch Orientation Countdown**: Human rounds hold cycles stationary on the starting line for `3.0` seconds with glowing HUD countdown numerals (`3 → 2 → 1 → LAUNCH!`) and WebAudio synth tones so players can orient, inspect the radar, switch cameras, or press `Space`/`Enter` to launch immediately.
- **4 Selectable Arena Presets**:
  1. `open-grid` (**The Grid**): Classic unobstructed 1982 TRON floor with towering perimeter containment walls.
  2. `four-pillars` (**Four Monoliths**): Four symmetrical low-poly obsidian monoliths creating tight urban corridors.
  3. `cross-sector` (**Cross Sector**): Central segmented cross-walls forcing high-speed lane switches.
  4. `mcp-vault` (**MCP Vault**): Octagonal central monolith ring with four high-speed entry avenues.

### 2.2 Light Cycle Physics & Controls
- **Cardinal Grid Headings**: `0 = North (-z)`, `1 = East (+x)`, `2 = South (+z)`, `3 = West (-x)`.
- **Responsive Turn Queue**: Pressing **Turn Left (`A` / `←`)** or **Turn Right (`D` / `→`)** snaps the cycle 90° cleanly (with a brief anti-self-collision cooldown `0.06s` and 1-slot turn buffer so rapid double-taps execute crisp U-turns without accidental 180° reversals!).
- **Wall-Grind Boost Capacitor**:
  - Base speed: `24 u/s`; **Turbo Boost (`Space` / `W` / `↑` / `Shift`)**: `38 u/s`.
  - Riding within `4.5` units of an existing jet-wall ("wall-grinding") rapidly recharges the `0..100` boost capacitor (`+38/s` vs `+7/s` passive trickle) and triggers a cockpit spark indicator.
- **Jet-Wall Trails**:
  - Every cycle continuously extrudes connected axis-aligned wall segments `(x1, z1) → (x2, z2)` with height `2.6` units.
  - Crashed cycles shatter into glowing 3D low-poly derez shards (`particles[]`) and their jet-walls smoothly dissolve downward (`wallHeight → 0` over `1.4s`), opening the arena back up just like the 1982 arcade classic!
- **Exact Collision Detection**:
  - Swept segment-intersection against arena boundaries, monolith AABBs, and all active jet-wall segments (excluding the cycle's own currently trailing last `1.5` units).
  - Head-on collision resolves cleanly (both cycles derez if colliding within `1.2` units).

### 2.3 Tactical Proximity Sensors & Lookahead Flood-Fill AI
- **`getProximitySensors(cycle)`**: Casts 3 forward/flank rays (**Left**, **Ahead**, **Right**) returning exact normalized clearance distances (`0..30` units) powering both the **POV Cockpit Threat Bars** and AI steering.
- **Smart Rival Programs (1–5 AI Bots)**:
  - Evaluates Straight, Turn Left, and Turn Right moves using raycast wall clearance + coarse-grid **BFS flood-fill open-area scoring** (up to 48 cells) so AI rivals avoid boxing themselves in, actively cut off nearby opponents, and trigger boost when overtaking.
  - Supports **Player vs AI** and **AI Spectator (Drone Demo)** modes.

---

## 3. Pure-JS Low-Poly 3D Projection & Camera Rig (`lightcycles-engine.js`)
- **Camera Basis (`buildCameraMatrix`)**: Computes orthonormal `(right, up, forward)` vectors from camera position, target, and roll angle (subtle `±9°` cockpit bank on turns!).
- **Exact Near-Plane Polygon Clipping (`clipPolyNearPlane`)**: Sutherland–Hodgman clipping against `z_cam >= zNear (0.35)` BEFORE perspective division — completely eliminating polygon wraparound/flicker when jet-walls rush inches past the POV windshield!
- **3 Camera Modes (`CameraRig`)**:
  - `pov`: Anchored inside the player's cycle (`y = 1.45`), looking forward with smooth yaw interpolation (`18 rad/s`) so 90° turns snap with visceral arcade punch without nausea, plus slight roll bank & FOV surge (`72° → 84°`) under boost.
  - `chase`: Smooth spring-damped behind-and-above camera (`dist = 9.5`, `y = 4.8`), banking softly through turns so the player's full low-poly wedge light cycle and ribbon trail shine.
  - `drone`: High orbiting action drone (`radius = 34`, `height = 24`, slow pan around the centroid of active cycles with optional manual `Q`/`E` orbit offset) that smoothly tracks the hottest duel in the arena!

---

## 4. Classic 1982 TRON Viewport, HUD & Audio (`index.html`)
- **3D Low-Poly Aesthetics**:
  - Deep midnight-indigo horizon sky with wireframe digital mountain silhouette, pulsing distant **MCP Beam Spire**, and a slowly patrolling low-poly **Recognizer** arch on the horizon.
  - Perspective electric-blue arena floor grid, monolithic dark-slate perimeter walls with cyan gridlines, faceted wedge Light Cycles (canopy, hull, front/rear glowing wheels), and translucent neon-filled + bright-white-capped jet-walls sorted back-to-front!
- **Cockpit HUD**:
  - **Top-Down Tactical Radar** with live cycle trails, obstacle footprints, and the active **Camera FOV Cone** in POV/Chase mode!
  - **POV Proximity Threat Strips** (Left / Ahead / Right danger bars pulsing red when `< 6` units from a wall).
  - **Speedometer**, **Boost Capacitor Bar**, **Camera Mode Switcher (`1: POV`, `2: Chase`, `3: Drone`)**, **Alive Programs Roster**, **Kill Feed**, and **Round / Match Scoreboard**.
- **Retro WebAudio Synth** (`M` mute toggle):
  - Continuous pitch-swept Light Cycle turbine oscillator (shifts pitch smoothly on boost and snaps sharply on 90° turns!), crisp turn click, wall-grind hum, and dramatic 1982 resonant derez explosion!
- **Test Hook**: Exposes `window.__lightCyclesApp`.

---

## 5. Verification Plan
- **Unit Tests** (`LightCycles3D/tests/lightcycles-engine.test.mjs`): verifies all 4 arena presets, 90° turning & anti-180° guard, wall-grind boost recharge, exact jet-wall & obstacle collision + derez wall dissolve, proximity raycasts, near-plane 3D polygon clipping (no NaN or behind-camera projection), all 3 camera rig modes, and full AI match completion.
- **Browser Smoke Test** (`LightCycles3D/tests/browser-smoke.mjs`): verifies `0` external CDNs, `0` console/page errors, live 3D rendering across **POV**, **Drone**, and **Chase** camera modes, turn & boost inputs, and saves screenshots to gitignored `LightCycles3D/tests/screenshots/`.
