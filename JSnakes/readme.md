# JSnakes

Classic retro arcade Snakes and Tron-style Light Cycles built with HTML5 Canvas and authentic 1998 pixel-art `.gif` sprites.

## Launching
From the repository root, start the local HTTP server:
```bash
python server.py
```
Then open:
- `http://127.0.0.1:8080/JSnakes/`

## Controls
- **Arrow Keys** or **W / A / S / D**: Steer your snake or cycle (cannot reverse 180° into yourself).
- **Start Game / Restart Game**: Load sprites for the selected options and begin a match.

## Game Options & Modes
- **Theme**:
  - **Snakes**: Eat fruit to grow and score points — Lime (1 pt), Cherries (2 pts), Plum (3 pts), Apple (4 pts). Dead snakes remain as obstacles.
  - **Cycles**: Continuous light-cycle trails with no fruit. Crashed cycles disintegrate tail-first. Be the last cycle standing to win!
- **AI Opponents**: Choose `0` to `7` computer-controlled rivals.
- **Speed**: `Slow` (150 ms), `Normal` (100 ms), `Fast` (60 ms), or `Insane` (30 ms).
- **Add Happy (Snakes)**: Enables the animated bouncing Happy hazard that zaps snake heads on contact and bounces off bodies.
