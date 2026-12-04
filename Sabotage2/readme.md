# Sabotage 2 — Apple II 8-Bit Edition (`readme.md`)

> *An homage to Mark Allen's 1981 Apple II classic **Sabotage** (On-Line Systems).*

## Launching
Start the repository server from the Vibe root directory:
```bash
python server.py
```
Then open **http://127.0.0.1:8080/Sabotage2/** in your browser (or launch **Sabotage 2** from `vibe.htm`). The game runs **100% offline** with zero external CDNs.

## Controls
| Input | Action |
| :--- | :--- |
| `D` / `F` or `←` / `→` | Rotate turret left / right |
| **Mouse move** on CRT | Aim turret directly |
| `Space` or **Left-Click** | Fire cannon (`-1` pt per shot) |
| `P` or **Pause** button | Pause / resume |
| `M` or **Sound** button | Mute / unmute Apple II 1-bit Web Audio speaker |
| `Enter` or **Restart** button | Start / restart game |
| **CRT Phosphor** buttons | Switch between **Apple White**, **Green IIe**, and **Amber** phosphor modes |

## Authentic Apple II HGR Rules & Scoring
- **Display**: Native `280×192` Apple II High-Resolution Graphics (HGR) pixel canvas with exact 6502 disassembly 7-bit sprite byte masks (`PARA_BODY`, `HELI_R` `$642a`, `HELI_L` `$6542`) plus authentic 8-bit `BOMBER_R` / `BOMBER_L` and `BOMB` masks for Wave 2+ escalation.
- **Scoring**:
  - `-1` pt per shot fired (floored at `0`)
  - `+10` pts per Helicopter destroyed
  - `+5` pts per Paratrooper shot directly
  - `+2` pts per Parachute shot (trooper plummets at high speed and splats on impact!)
  - `+25` pts per Jet Bomber destroyed (Wave 2+)
  - `+5` pts per falling Bomb intercepted mid-air (Wave 2+)
- **Defeat Conditions**:
  - A paratrooper landing directly inside the central turret zone (`columns 17–22`) triggers an instant breach (`GAME OVER`).
  - `4` paratroopers landing on either the left side or the right side trigger the authentic **Sabotage Overrun** march & climb sequence, destroying your turret (`GAME OVER`).
  - A falling bomber ordnance hitting the turret or ground detonates the base (`GAME OVER`).
