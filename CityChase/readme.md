# CityChase — City Runner Game

A fast-paced geometric strategy game where you race a Genetic-Algorithm AI to claim neutral cities while weaving trails across the map without ever crossing a line!

## How to Launch

From the root `vibe` repository directory, start the local HTTP server:

```bash
python server.py
```

Then open in your browser:

- **Direct URL**: `http://127.0.0.1:8080/CityChase/` (or `http://127.0.0.1:8080/CityChase/index.html`)

## How to Play

1. Each level starts with a **5-second countdown** so you can survey the map.
2. You start on a **blue** city; the AI starts on a **red** city; **gray** circles are neutral cities.
3. **Click any neutral gray city** to dispatch your blue runner in a straight line toward it (hovering shows a dashed aiming line).
4. Once your runner arrives, the city turns blue and your trail becomes a **permanent barrier**.
5. **Never cross any line** (yours or the AI's, permanent or in-progress) and **never enter a red AI city** — doing so ends the round immediately!
6. If the AI crosses a line or enters one of your blue cities, you win immediately.
7. When all neutral cities are captured, the side with the most cities wins the level.

## Controls & Progression

- **Left Click**: Select your next target city (when your runner is stationary).
- **Next Level**: Appears whenever you win a level — each new level adds **+2 cities** and increases AI speed by **+0.1**.
- **Restart Game**: Resets back to Level 1 at any time.
