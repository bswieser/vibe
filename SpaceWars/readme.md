# Space Wars — User Manual (`readme.md`)

## Launching
Start the repository development server from the root directory:
```bash
python server.py
```
Then open **http://127.0.0.1:8080/SpaceWars/** in your browser (or launch **Space Wars** from `vibe.htm`).

## Controls
| Input | Action |
| :--- | :--- |
| `←` / `→` or `A` / `D` | Rotate ship left / right |
| `↑` / `W` | Fire main thruster |
| `Space` | Fire vector plasma cannon |
| `Shift` / `H` | Trigger **Hyperspace Jump** (with cooldown) |
| `G` | Toggle **Central Gravity Star** on / off |
| `P` | Pause / resume |
| `M` | Mute / unmute retro Web Audio SFX |
| `R` / `Enter` | Start a new Best-of-7 match |

## Gameplay
- Duel the AI Commander in a **Best-of-7** (first to `4`) zero-gravity vector dogfight with toroidal screen wrapping and Newtonian inertia.
- Toggle the authentic 1962 **Central Gravity Star** for inverse-square slingshot orbits — beware colliding with the star core, which destroys your ship and awards a point to your opponent!
- Use **Hyperspace Jump** (`Shift` / `H`) to escape incoming fire or a decaying orbit around the star; monitor the **HYPER** charge gauge in the scoreboard.
- Switch between three **AI Difficulties**: `Cadet`, `Commander`, and `Ace` (which predicts your velocity vector and aggressively evades bullets).
