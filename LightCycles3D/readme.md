# TRON POV: Light Cycles 3D

A 100% offline, zero-dependency, low-poly 3D **Light Cycles** arcade game inspired by the classic **1982 TRON** aesthetic — featuring a tactical cockpit HUD, a custom pure-JS 3D perspective polygon engine, and seamless live switching between **1st-Person POV**, **3rd-Person Chase**, and a **Panning Action Drone** camera.

## Highlights
- **3 Live Camera Modes (`V` or `1 / 2 / 3`)**:
  - **1st-Person POV**: Cockpit windshield struts, banking 90° turns, dynamic boost FOV surge, and Left/Ahead/Right wall-proximity warning bars.
  - **3rd-Person Chase**: Low-slung follow cam showcasing your faceted wedge Light Cycle and glowing ribbon wall.
  - **Panning Drone Cam**: Smoothly orbiting aerial camera tracking the live arena action (with manual `Q`/`E` orbit).
- **4 Classic Arenas**: *The Grid*, *Four Monoliths*, *Cross Sector*, and *MCP Vault*.
- **Wall-Grind Turbo Boost**: Skim close alongside neon jet-walls to supercharge your Boost capacitor (`Space` / `W` / `Shift`).
- **1–5 Flood-Fill AI Rivals + AI Spectator Mode**: Smart lookahead opponents that avoid traps and duel aggressively.
- **Retro WebAudio Synth**: Pitch-modulated Light Cycle turbine hum, 90° turn snaps, and derez explosions (`M` to mute).

## Controls
- **`A` / `←`**: Snap Turn Left (90°)
- **`D` / `→`**: Snap Turn Right (90°)
- **`W` / `↑` / `Space` / `Shift`**: Turbo Boost
- **`V`** (or **`1` / `2` / `3`**): Switch Camera (**POV** / **Chase** / **Drone**)
- **`Q` / `E`**: Orbit Drone Camera manually
- **`P`**: Pause · **`R`**: Restart Round · **`M`**: Mute SFX

## Running Tests
```bash
node --test LightCycles3D/tests/lightcycles-engine.test.mjs
node LightCycles3D/tests/browser-smoke.mjs
```

See [spec.md](./spec.md) for the complete 3D projection, clipping, physics, and AI specification.
