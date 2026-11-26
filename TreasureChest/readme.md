# Interactive Treasure Chests SVG — User Manual (`readme.md`)

## Launching
Run the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/TreasureChest/** (or select **Treasure Chest SVG** from `vibe.htm`).

## Controls
- **Open Chest Lid Y-Scale**: Scales the middle chest's lid vertically (`0.5`–`2.0`) to experiment with perspective foreshortening.
- **Open Chest Wall Height**: Dynamically adjusts the middle chest's interior wall height (`20`–`70`) while keeping the front lip, metal bands, lock plate, and keyhole aligned.
- **Animate Lid**: Plays a 1-second opening animation on the right-hand chest, smoothly lifting and foreshortening the lid while revealing the chest interior.
