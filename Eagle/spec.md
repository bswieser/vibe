# Eagle One Mk-IX — Space: 1999 Lunar Orbit Demo & Hangar Inspector (`Eagle`)

## 1. Overview
**Eagle One Mk-IX** is an interactive 3D Three.js homage to the iconic *Space: 1999* Eagle Transporter, combining a 68-second C2-continuous **Lunar Orbit Demo** (departing and returning to **Moonbase Alpha Pad 2**) with a full **Hangar Inspector** featuring the 108,000-triangle studio `Eagle.3ds` model and an alternate procedural spacecraft model.

The project is built with Vite + TypeScript + Three.js and deployed as a 100% self-contained, zero-CDN static bundle inside `Eagle/` alongside its TypeScript source tree (`Eagle/src/`).

---

## 2. Architecture & Key Components

### 2.1 Production Runtime & Source Layout
- [index.html](file:///D:/Arlene/vibe/Eagle/index.html): Entry page with relative `./assets/` script & CSS references, dual-viewport POV cockpit canopy SVG HUD, top view-mode bar, mission banner, collapsible controls drawer, and bottom telemetry / thruster matrix.
- [Eagle.3ds](file:///D:/Arlene/vibe/Eagle/Eagle.3ds): 2.72 MB studio 3DS mesh (60 named sub-meshes, ~108k triangles) loaded via relative `./Eagle.3ds` fetch.
- `assets/index-*.js` & `assets/index-*.css`: Bundled Three.js + application code and styling (zero external network calls).
- Source files (excluded from SFTP deploy via `deploy.py`, retained in Git for rebuilds via `npm.cmd run build`):
  - [src/main.ts](file:///D:/Arlene/vibe/Eagle/src/main.ts): DOM/HUD wiring, keyboard shortcuts, and `window.__EAGLE_VIEWER__` test/automation handle.
  - [src/viewer/viewerScene.ts](file:///D:/Arlene/vibe/Eagle/src/viewer/viewerScene.ts): Three.js `WebGLRenderer`, ACES Filmic tone mapping, dynamic sun-following shadow frustum, `OrbitControls`, 4 camera modes, and thruster point lights.
  - [src/mission/orbitDemo.ts](file:///D:/Arlene/vibe/Eagle/src/mission/orbitDemo.ts): 68-second C2-continuous quintic `smootherstep` trajectory, exact numerical integration of orbital angular velocity $\omega(t)$ normalized so $\theta(66\text{s}) = 2\pi$ directly above Pad 2, 180° retrograde yaw flip, and angular-acceleration-driven RCS impulses.
  - [src/mission/lunarWorld.ts](file:///D:/Arlene/vibe/Eagle/src/mission/lunarWorld.ts): Spherical Moon, Moonbase Alpha Pad 2 complex, starfield, Earth backdrop, and toggleable orbital track guide.
  - [src/eagle/eagle3dsModel.ts](file:///D:/Arlene/vibe/Eagle/src/eagle/eagle3dsModel.ts) & [src/eagle/fixedTdsLoader.ts](file:///D:/Arlene/vibe/Eagle/src/eagle/fixedTdsLoader.ts): Custom `FixedTDSLoader` with inline blank-GIF URL modifier (100% offline), sub-mesh grouping (`cmGroup`, `frameGroup`, `gearGroup`, `engineGroup`, `podHolderGroup`), interior astronaut lighting, supplementary Cargo/Lab pods, and aligned thruster plumes.
  - [src/eagle/eagleModel.ts](file:///D:/Arlene/vibe/Eagle/src/eagle/eagleModel.ts): Procedural fallback Eagle Transporter with identical `EagleCraft` API.

### 2.2 Mission Flight Timeline (`MISSION_DURATION = 68.0s`)
| Window (s) | Phase | Key Kinematics & Systems |
| :--- | :--- | :--- |
| `0.0 – 3.5` | **PRE-FLIGHT COUNTDOWN** | Pad 2 `T-3..2..1` callout, RCS pitch check pulse (`1.2–1.8s`), Gear DOWN |
| `3.5 – 10.5` | **VTOL LIFTOFF** | 4× Ventral VTOL rockets at 96%, climb `0 -> 38 m`, Gear retracts at `8.5s` |
| `10.5 – 21.8` | **ORBITAL INSERTION BURN** | Gravity-turn pitch down (`-22°`), 4× Main Engines full thrust, climb `38 -> 135 m` |
| `21.8 – 25.0` | **MECO — ORBIT ACHIEVED** | Main Engine Cutoff, RCS levels attitude into circular lunar orbit |
| `25.0 – 42.5` | **LUNAR ORBIT COAST / NIGHTSIDE** | Free-fall coast around the Moon at `135 m` altitude with subtle roll trim |
| `42.5 – 46.4` | **RETROGRADE ATTITUDE FLIP** | Corner RCS executes smooth 180° tail-first yaw into velocity vector |
| `46.4 – 53.8` | **DE-ORBIT RETRO-BURN** | 4× Main Engines fire against velocity vector (`+11°` flare), descending from `135 m` |
| `53.8 – 57.5` | **FINAL APPROACH TURN** | RCS flips nose-forward (`180° -> 360°`), Landing Gear deploys at `55.2s` |
| `57.5 – 66.0` | **VTOL FINAL DESCENT** | Forward Retro-RCS braking + VTOL landing flare onto Pad 2 (`22 -> 0 m`) |
| `66.0 – 68.0` | **TOUCHDOWN — PAD 2 SECURED** | Exact `360°` return on Pad 2, all engines shutdown |

### 2.3 Camera Modes & Interactive Controls
- **1 — POV (`pov`)**: First-person cockpit view inside the Eagle command module with dual-viewport canopy brow SVG, live pitching artificial horizon, and pitch/altitude HUD readouts.
- **2 — Chase (`chase`)**: Dynamic trailing chase camera (default) tracking the Eagle through liftoff, lunar orbit, retrograde flip, and touchdown.
- **3 — Drone (`drone`)**: Cinematic orbital drone camera with manual `Q` / `E` orbit rotation around the flying craft.
- **4 — Hangar (`hangar`)**: Free `OrbitControls` inspection on Moonbase Alpha Pad 2 with 6 presets (`3/4 Hero`, `Beak`, `Engines`, `Profile`, `Top`, `Pad Low`), manual Main/VTOL thrust sliders, `Space` hold VTOL test, detachable Pod Clamps, Landing Gear toggle, and Exploded / Wireframe modes.

---

## 3. Offline & Subpath Compliance
- Vite configured with `base: './'` so all compiled assets resolve relative to `/Eagle/`.
- `Eagle.3ds` loaded via `'./Eagle.3ds'`.
- `THREE.LoadingManager` redirects any legacy `.3ds` texture references to an inline `data:image/gif` data URI so zero external HTTP requests occur.
- `deploy.py` excludes `src/`, `package.json`, `tsconfig.json`, and `*.ts` so only the runtime bundle (`index.html`, `Eagle.3ds`, `assets/*`) and hub preview screenshots are deployed.

---

## 4. Verification
- **Unit suite**: `node --test Eagle/tests/eagle-mission.test.mjs`
- **Browser CDP smoke test**: `node Eagle/tests/browser-smoke.mjs`
- **Rebuild from source** (optional after editing `Eagle/src/`): run `npm.cmd run build` inside `Eagle/` (or `D:\eagle`) and sync `dist/` outputs to `Eagle/`.
