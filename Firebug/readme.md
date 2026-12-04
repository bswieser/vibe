# Firebug — User Manual (`readme.md`)

> *An homage to Silas Warner's 1982 Apple II classic **Firebug** (Muse Software).*

## Launching
Run the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/Firebug/** (or select **Firebug** from `vibe.htm`).

## Controls
- **Arrow Keys** or **WASD**: Move one cell through the maze.
- **Spacebar**: Drop one unit of carried gas on your current empty cell.
- **Start Game / Reset Game** button: Begin a new run or reset the current level.

## Gameplay & Scoring
1. Press **Start Game** to enter the maze at the top-left corner.
2. Move quickly! After **2 seconds**, a red burning fuse begins chasing your path. If the fuse head touches you, it's Game Over.
3. Walk over yellow **`G`** cans to collect gas (**+5 points** each).
4. Press **Spacebar** on empty floor tiles to drop cyan gas puddles along your trail. When the fuse reaches dropped gas, it ignites all connected puddles and sets neighboring gray walls on fire (**+10 points** for every wall burned down).
5. Reach any blue **`E`** Exit before the **120-second** timer runs out. Your fuse and any active wall fires will safely finish burning out for extra points, and once all fires extinguish you earn a **+50 point** level bonus and advance to the next level.
