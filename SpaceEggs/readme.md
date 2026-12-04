# Space Eggs — User Manual (`readme.md`)

> *An homage to Nasir Gebelli's 1981 Apple II classic **Space Eggs**.*

## Launching
Start the repository development server from the root directory:
```bash
python server.py
```
Then open **http://127.0.0.1:8080/SpaceEggs/** in your browser (or launch **Space Eggs** from `vibe.htm`).

## Controls
| Input | Action |
| :--- | :--- |
| `←` / `→` or `A` / `D` | Move ship left / right |
| `Space` | Fire laser |
| `P` | Pause / resume |
| `Enter` | Advance to next wave (on Wave Cleared) or restart (on Game Over) |
| **Audio** checkbox | Mute / unmute retro Web Audio effects |
| **Touch buttons** (`◀`, `●`, `▶`) | Automatically shown on touch-capable devices |

## Gameplay
- Shoot the marching multi-colored **Space Eggs** (`+5` pts) to hatch dive-bombing **Spiders**, then shoot the spiders (`+15` pts) before they collide with your ship or bombard you.
- Spiders that dive past the bottom return from the top of the screen after a short cooldown — stay alert and shoot them while they hover!
- Dodge falling golden little eggs and brown spider droppings, and do not let the egg block descend to your ship's altitude.
- Clear every egg and spider to earn a `+50` Wave Cleared bonus and face faster waves.
