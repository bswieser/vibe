# Choplifter 3D — Technical Specification (`spec.md`)

## 1. Overview
Standalone, zero-dependency 3D helicopter rescue game promoted from the May 2025 Three.js experiment (`Choplifter/turf/cl3d.htm`). Pilot a 3D red-and-grey rescue helicopter over a gridded forest landscape using 8-way flight and altitude controls, land near stranded yellow survivors so they sprint aboard (up to 8 onboard), and airlift them back to the glowing blue **Home Helipad** to bank your rescues—or switch on **Instant Rescue** mode for classic prototype scoring.

## 2. Project Layout
```
Choplifter3D/
├── index.html                           # Offline Canvas 2D 3D perspective renderer, radar minimap, HUD & input bindings
├── choplifter3d-engine.js               # Pure zero-DOM Choplifter3DGame simulation engine & seeded PRNG
├── tests/
│   ├── choplifter3d-engine.test.mjs     # Headless Node.js unit test suite (node:test)
│   └── browser-smoke.mjs                # Automated Chromium CDP end-to-end smoke test
├── spec.md                              # Technical specification
├── vers.md                              # Version archaeology & promotion notes
├── readme.md                            # User manual
└── turf/
    └── cl3d-original.htm                # Verbatim archived original Three.js demo (cl3d.htm)
```

## 3. Core Simulation & Physics (`choplifter3d-engine.js`)
- **World & Coordinates**: Right-handed 3D space (`X` East/West, `Y` Up, `Z` South/North) on a `200 × 200` terrain (`FLIGHT_BOUND = 95`, `GROUND_LEVEL = 0`).
- **Helicopter Flight**:
  - `BASE_HELICOPTER_SPEED = 0.2`, `VERTICAL_SPEED = 0.1`, `ROTOR_SPIN_SPEED = 0.3`.
  - **8-Way Flight**: Supports Arrow keys, Numpad `1`–`9` (preserving pure diagonal overrides on `7`/`9`/`1`/`3`), and `W`/`S`/`D` (plus full `W`/`A`/`S`/`D` when **WASD Mode** is toggled on via `C`).
  - **Altitude & Clearance**: `A` / `Q` / `PageUp` ascend, `Z` / `E` / `PageDown` descend (in WASD mode `Q` / `PageUp` ascend and `E` / `Z` / `PageDown` descend). Altitude clamps to `[EFFECTIVE_MIN_ALTITUDE (0.525), MAX_ALTITUDE (32)]`. Horizontal translation and yaw turning are locked while skids rest on the ground (`isOnGround`).
  - **Smooth Yaw & Turning Penalty**: Yaw smoothly interpolates toward the desired heading (`ROTATION_LERP_FACTOR = 0.07`). When heading error exceeds `SHARP_TURN_ANGLE_THRESHOLD` (`π/4`), speed scales by `TURNING_SPEED_PENALTY_FACTOR` (`0.4`). Visual pitch and roll banking react smoothly to flight speed and turn rate.
- **Rescue Loop & Home Helipad**:
  - **Home Helipad** sits at `(0, 0)` with `HELIPAD_RADIUS = 7.0`; trees and survivors spawn outside the helipad clearance radius.
  - **Detection & Boarding**: When landed (`y <= EFFECTIVE_MIN_ALTITUDE + 0.5`), survivors within `PERSON_DETECTION_RADIUS` (`15`) sprint toward the chopper at `PERSON_SPEED = 0.05` with deterministic bobbing motion. Within `PICKUP_RADIUS` (`2.5`), they board up to `MAX_ONBOARD_CAPACITY = 8` (or immediately increment `rescued` in **Instant Rescue** mode).
  - **Base Drop-Off**: Landing on the Home Helipad while carrying onboard survivors banks them into `rescued` and triggers a helipad pulse + HUD notification.
  - **Respawning**: When fewer than 5 survivors remain on the ground, new survivors spawn stochastically (`1%`/tick via seeded Mulberry32 PRNG), with an automatic 5-survivor wave whenever ground + onboard reach zero.

## 4. Offline 3D Canvas Renderer (`index.html`)
- **Zero External Dependencies**: Pure Canvas 2D perspective camera (`FOV = 64°`, near-plane Sutherland–Hodgman clipping, world-space backface culling, Lambert directional + ambient flat shading, and Painter's algorithm depth sorting).
- **3D Models**:
  - **Helicopter**: Faceted red/grey fuselage, tinted tapered cockpit canopy, **tapered tail boom** (thick at fuselage → thin at tail) with stabilizers and swept fin, **connected landing skids** joined to the fuselage belly by 4 angled struts + crossbars, and spinning overhead main & side tail rotors.
  - **Environment**: Dark green terrain with 40×40 grid, pulsing glowing blue octagonal Home Helipad with `H` marking and 4 corner beacons, multi-faceted green cone trees on brown trunks, yellow animated survivors, and soft ground shadows directly beneath the chopper, trees, and people.
- **Wireframe Toggle (`T`)**: Switches cleanly between solid shaded fills and vector wireframe rendering across the entire scene.
- **Radar Minimap**: Top-right `156 × 156` chopper-centered radar displaying heading-accurate red helicopter chevron, yellow survivors, green trees, and blue Home Helipad (with an edge-clamped directional pointer whenever the pad lies off-radar).

## 5. Verification
```bash
node --test Choplifter3D/tests/choplifter3d-engine.test.mjs
node Choplifter3D/tests/browser-smoke.mjs
```
