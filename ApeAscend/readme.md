# Ape Ascend — User Manual (`readme.md`)

## Launching
Start the repository development server from the root directory:
```bash
python server.py
```
Then open **http://127.0.0.1:8080/ApeAscend/** in your browser (or launch **Ape Ascend** from `vibe.htm`).

## Controls
| Input | Action |
| :--- | :--- |
| `←` / `→` or `A` / `D` | Run left / right across girders |
| `↑` / `↓` or `W` / `S` | Climb ladders up / down |
| `Space` | Jump over rolling barrels (`+100` pts per barrel cleared) |
| `P` | Pause / resume |
| `R` | Restart from Stage 1 |
| `M` | Mute / unmute retro Web Audio SFX |
| `Enter` | Advance to next stage (on Stage Clear) or restart (on Game Over) |
| **Touch D-Pad + JUMP** | Automatically shown on narrow screens and touch devices |

## Gameplay
- Ascend the zig-zag steel girders and ladders to rescue the **Princess** at the top platform (`+500` Stage Clear bonus).
- Jump cleanly over rolling barrels to earn `+100` bonus points per barrel.
- Barrels roll across platforms, bounce off side walls, and randomly drop down ladders.
- You start with **3 Lives**; taking a hit respawns you at the base with brief invulnerability and clears barrels crowding the spawn point.
- Each rescue advances to the next **Stage** with faster barrel cadence and quicker rolling speed. Your **High Score** is saved locally via `localStorage`.
