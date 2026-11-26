# RobotChase

A classic grid-based arcade chase game inspired by vintage BASIC Chase! Outmaneuver ten relentless robots across a walled arena and lure them into brick walls or into each other until none remain.

## How to Launch

From the repository root, start the local dev server:

```bash
python server.py
```

Then open in your browser:

```text
http://127.0.0.1:8080/RobotChase/
```

## Controls

| Input | Action |
| :--- | :--- |
| Numpad `1`–`4`, `6`–`9` | Move in all 8 directions (including diagonals) |
| `Arrow` keys or `WASD` | Move up, down, left, right |
| On-screen 3&times;3 Pad | Click/tap any of the 8 directional buttons |
| **New Game** button | Start or restart a match (3-2-1-Go! countdown) |
| **Use Sprites** checkbox | Toggle live between Emoji graphics and retro 16&times;16 GIF sprites |

## Gameplay Rules

- **Objective**: Destroy all 10 robots (`🤖`) without getting caught.
- **Walls (`🧱`)**: Block your movement, but any robot that walks into a wall crashes and turns the wall into walkable **rubble (`💨`)**.
- **Robot Collisions**: If a robot steps into another robot, the moving robot is destroyed.
- **Defeat**: If a robot catches you—or if you step directly onto a robot—the game ends immediately in defeat.
- **Victory**: Survive until `Robots Left: 0`!
