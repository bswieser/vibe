# Multi-Snake Showdown — User Manual (`readme.md`)

## Launching
Start the repository server from the Vibe root directory:
```bash
python server.py
```
Then open **http://127.0.0.1:8080/MultiSnake/** in your browser (or launch **Multi-Snake Showdown** from `vibe.htm`). Runs **100% offline** with zero external CDNs.

## Controls
| Input | Action |
| :--- | :--- |
| `↑` `↓` `←` `→` or `W` `A` `S` `D` | Steer your neon emerald snake (2-turn input buffer prevents accidental 180° self-reversal) |
| `P` or **Pause** button | Pause / resume match |
| `M` or **SFX** button | Mute / unmute Web Audio synthesizer |
| `Enter` / `Space` or **New Match** | Start or restart match |
| **AI Opponents (`3` / `4` / `5`)** | Choose number of rival AI snakes in the arena |
| **Arena Speed (`Normal` / `Fast`)** | Switch simulation cadence (`100ms` vs `65ms` per tick) |

## Rules & Mechanics
- **40×40 Neon Grid Arena**: Compete against 3–5 intelligent AI snakes (**Viper**, **Cobalt**, **Solar**, **Orchid**, **Tangerine**) that hunt fruit, scavenge carrion, and use open-space flood-fill pathing to avoid traps.
- **Food & Carrion**:
  - **Neon Fruit**: `+10` pts and `+1` length.
  - **Dead-Snake Carrion**: When any snake is eliminated, every one of its in-bounds body segments turns into glowing carrion (`+15` pts and `+1` length each).
- **Eliminations & Tail-Bite**:
  - Hitting an arena wall, your own body, or another snake's body eliminates your snake.
  - Head-on-head collisions eliminate both snakes.
  - **Predatory Tail-Bite**: If your snake is strictly longer than a rival and bites their tail tip, the rival is eliminated immediately and you gain `+30` pts and `+1` length!
- **Victory**: Survive as the last snake standing for a `+100` pt Victory Bonus.
