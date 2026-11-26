# FishAO — Fishing Game AO

An arcade-style HTML5 Canvas fishing game where you cast your line, hook Minnows, Bass, and Tuna, and fight their pull to land the catch.

## How to Run
1. From the repository root (`D:\Arlene\vibe`), start the local server:
   ```bash
   python server.py
   ```
2. Open your browser to:
   ```
   http://127.0.0.1:8080/fishao/
   ```

## Controls
- **Cast Line**: Press `Space` or click **Cast Line**.
- **Counter-Pull Left**: Hold `←` (`ArrowLeft`), `A`, or press and hold **◄ Pull Left**.
- **Counter-Pull Right**: Hold `→` (`ArrowRight`), `D`, or press and hold **Pull Right ►**.

## How to Play
1. Cast your bobber into the water and wait a couple of seconds for a bite.
2. When a fish strikes, a **10-second tension gauge** appears at the top of the canvas.
3. The fish will pull left or right and periodically switch directions. Hold the opposite direction to keep the **red tension indicator** inside the **green sweet spot**.
4. Keep the bar inside the green zone when the timer hits `0` to land the fish and build your catch streak:
   - **Minnow**: 10 pts (wide sweet spot)
   - **Bass**: 50 pts (medium sweet spot)
   - **Tuna**: 100 pts (narrow sweet spot, strong pull)
