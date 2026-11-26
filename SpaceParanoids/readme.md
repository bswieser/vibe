# Space Paranoids — User Manual (`readme.md`)

## Launching
Start the repository development server from the root directory:
```bash
python server.py
```
Then open **http://127.0.0.1:8080/SpaceParanoids/** in your browser (or launch **Space Paranoids** from `vibe.htm`).

## Controls
| Input | Action |
| :--- | :--- |
| `W` / `S` or `↑` / `↓` | Drive tank forward / backward |
| `A` / `D` or `←` / `→` | Turn tank left / right |
| `Q` / `E` | Elevate / depress turret (`-20°` to `+35°`) |
| `Space` | Fire wireframe energy puck |
| `Enter` / **Restart Game** | Restart after Victory or Game Over |
| **Audio: ON/OFF** | Toggle built-in retro synth sound effects |

## Gameplay
- Navigate the glowing blue vector maze using the top-right **Minimap** (green dot + heading line = your tank, red dots = active Recognizers).
- Neutralize all **6 Recognizers** — each takes **3 hits** from your yellow energy puck.
- Your pucks fly flat for short range (`4` units) before curving downward with gravity — use `Q`/`E` turret elevation to lob long-distance shots across corridors!
- Use maze walls as solid cover to break Recognizer line-of-sight and dodge incoming expanding green plasma rings before your **Tank Integrity** drops to `0%`.
