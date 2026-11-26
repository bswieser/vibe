# Stickman Street Fight

A retro neon-green side-scrolling stickman beat-'em-up featuring procedural limb animation, enemy-spawning city streets, reinforcement buses, helicopter supply drops, and a built-in Pose Editor.

## Running Locally
Start the local Vibe server from the repository root:
```bash
python server.py
```
Then open:
- `http://127.0.0.1:8080/StickmanStreetFight/`

## Controls
- **Move Left / Right**: `A` / `D` or `ArrowLeft` / `ArrowRight` (or on-screen **Left** / **Right** buttons)
- **Jump**: `W` or `Space` (or **Jump** button)
- **Punch**: `J` or `Left Ctrl` (or **Punch** button) — fast `15` damage strike
- **Kick**: `K` or `Left Alt` (or **Kick** button) — longer-reach `25` damage strike
- **Pause / Resume**: `P`
- **Restart (on Game Over)**: `R`

## Gameplay & Pose Editor
- Fight waves of stickman mobs emerging from building doorways and arriving via blue city buses — watch out, getting hit by the bus deals heavy damage and knocks you back!
- Catch golden supply packages parachuted in by overhead helicopters to recover health.
- Click **Toggle Pose Editor** to pause the brawl and customize every stance, walk frame, punch, kick, and jump joint angle in real time, then click **Export All Poses** to copy the JSON or **Reset Pose** to revert the active pose.
