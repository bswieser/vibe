# Gorgon — User Manual (`readme.md`)

> *An homage to Nasir Gebelli's 1981 Apple II classic **Gorgon**.*

## Launching
Run the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/Gorgon/** (or select **Gorgon** from `vibe.htm`).

## Controls
- **Left / Right Arrows**: Accelerate left or right across the wrapping planet.
- **A** or **Up Arrow**: Fly upward.
- **Z** or **Down Arrow**: Fly downward.
- **Spacebar**: Fire horizontal laser in the direction you are facing.
- **X**: Flip ship facing direction (left ↔ right).
- **R** (or **Enter** on Game Over / **Restart** button): Restart the game.

## Gameplay & Scoring
1. Watch the **top radar strip** to spot purple **Gorgons** descending anywhere around the wrapping `2800px` world and track cyan **humans** on the surface. The white rectangle marks your current screen viewport.
2. Shoot diving Gorgons (**+100 points**) before they abduct humans off the top of the screen.
3. If you destroy a Gorgon that is carrying a human, the human begins falling — **fly into them mid-air to catch and rescue them (+250 points)**! Letting a rescued human hit the ground or letting a Gorgon carry one off-screen costs **1 life**.
4. Watch your fire near the ground: accidentally shooting a standing human incurs a **-500 point** penalty.
5. You start with **3 lives**; when all lives are lost, press **R**, **Enter**, or click **Restart** to play again.
