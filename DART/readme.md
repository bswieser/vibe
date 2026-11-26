# Project DART: Orbital Defense — User Manual (`readme.md`)

## Launching
Start the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/DART/** (or select **Project DART** from `vibe.htm`).

## Controls
- **Aim**: Move the **Mouse** cursor to aim your targeting reticle from Earth.
- **Charge & Fire**: Hold **Left Click** (or hold **Space**) to build kinetic impactor mass (`0–100%`), then release to launch.
  - **Quick Taps**: Low-mass nudges ideal for fine orbital adjustments.
  - **Full Charges**: High-mass crimson impactors delivering heavy momentum transfer and damage.
- **Restart (after Game Over)**: Click **Initialize Restart** or press `Enter` / `R`.

## Gameplay Tips
- **Red dashed trajectories** indicate an asteroid is on a collision course with Earth (with a red dot marking the predicted impact site).
- **Cyan dashed trajectories** indicate the asteroid will safely miss or orbit Earth.
- **Orbital Capture (+1000)**: Nudge an asteroid into a stable on-screen orbit for 10 seconds to fill its cyan capture ring and harvest it with Earth's mining laser.
- **Watch for Fragments**: Shattering large asteroids splits them into two smaller rocks—sometimes a gentle deflection is safer than brute-force destruction.
