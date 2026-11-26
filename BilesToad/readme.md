# BilesToad

An articulated top-down axe-and-shield arena combat game inspired by Marc Goodman's 1982 Apple II classic ***The Bilestoad***, featuring independent 6-joint arm control, pose presets, limb dismemberment, multi-fighter AI modes, and a timed Escape Phase.

## How to Launch

1. From the repository root (`D:\Arlene\vibe`), start the local web server:
   ```powershell
   python server.py
   ```
2. Open your browser to:
   ```
   http://127.0.0.1:8080/BilesToad/
   ```

## Controls

### Movement & Body
| Input | Action |
| --- | --- |
| `Arrow Up` / `Arrow Down` | Walk forward / backward (hover top/bottom of **Move** button) |
| `Arrow Left` / `Arrow Right` | Rotate torso left / right (hover left/right of **Body** button) |
| `P` | Pause / Resume match |
| `R` | Restart match |

### Left Arm (Shield)
| Input | Action |
| --- | --- |
| `Q` / `W` | Rotate Left Upper Arm |
| `A` / `S` | Rotate Left Lower Arm |
| `Z` / `X` | Rotate Left Hand / Shield |

### Right Arm (Axe)
| Input | Action |
| --- | --- |
| `[` / `]` | Rotate Right Upper Arm |
| `;` / `'` | Rotate Right Lower Arm |
| `.` / `/` | Rotate Right Hand / Axe |

### Pose Presets
- Press **`1`–`8`** (or click one of the 8 slots on the **Presets** bar) to smoothly transition both arms into a saved combat stance.
- **Click and hold** a slot on the **Presets** bar for **1 second** to save your fighter's current arm pose into that slot.
- All 6 arm buttons plus **Move** and **Body** also respond to hovering left/right (or top/bottom for Move) with the mouse.

## Gameplay

- **Combat & Dismemberment**: Swing your axe head into an opponent's head, torso, or arms. Blocking with your shield absorbs hits at half damage to the shield. Destroying an arm joint severs everything downstream (including the opponent's axe or shield). Destroying the head or torso eliminates the fighter.
- **AI Modes**: Select **0–7 AI Opponents** from the toolbar. By default, AIs fight **Collaboratively** against you while avoiding crowding each other; enable **Antagonistic AI (FFA)** for a free-for-all melee where AIs hunt the weakest fighter.
- **Escape Phase**: Survive the 3-minute countdown (or click **Trigger Escape**) to open a green exit door on one of the arena walls (shown on the top-right minimap). First fighter to cross through the door beams out and wins by Escape!
- **Advanced Tools**: Expand the bottom drawer to test visual effects (Gaussian Blur, Particle Flames, Neon Pulse, Smear Fire) or calibrate/export custom joint angle constraints.
