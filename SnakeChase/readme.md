# SnakeChase — Multi-Snake Showdown

An arena-style multi-snake survival game where you pilot the green snake against three AI snakes (red, blue, and yellow). Grow longer by eating orange fruit and the brown remains of fallen snakes, outlast the competition, or eliminate smaller rivals by biting their tails!

## How to Launch

From the repository root, start the local dev server:

```bash
python server.py
```

Then open in your browser:

```text
http://127.0.0.1:8080/SnakeChase/
```

## Controls

| Key | Action |
| :--- | :--- |
| `ArrowUp` / `W` | Turn Up |
| `ArrowDown` / `S` | Turn Down |
| `ArrowLeft` / `A` | Turn Left |
| `ArrowRight` / `D` | Turn Right |
| `Enter` / `Space` (on Game Over) | Restart Game |

You can also click the **Restart Game** button after a match ends.

## Gameplay Rules

- **Your Snake**: Green body with a white head. Your score equals your current length.
- **Growth**: Eat orange **fruits** or brown **dead-snake scraps** to grow by 1 segment.
- **Hazards**: Hitting the arena walls, your own body, another snake's body, or colliding head-on with another snake is fatal.
- **Tail Biting**: If your snake is **strictly longer** than an opponent, biting the tip of its tail eliminates it and grows your snake by 1 segment.
- **Victory**: Be the last snake slithering in the arena!
