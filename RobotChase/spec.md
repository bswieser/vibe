# RobotChase — Technical Specification (`spec.md`)

## Architecture

- **`index.html`**: Self-contained browser entry point with inline CSS (no external CDN dependencies), HTML5 2D Canvas renderer (supporting both Emoji and retro 16&times;16 GIF sprite modes), live sprite toggle, keyboard controls (Numpad 8-way, Arrow keys, `WASD`), on-screen 3&times;3 directional pad, and `requestAnimationFrame` loop. Imports `robotchase-engine.js` via `<script type="module">`.
- **`robotchase-engine.js`**: Zero-DOM ES module containing constants, `keyToDirection`, `createRng`, and `RobotChaseEngine`. Supports deterministic seeded runs (`new RobotChaseEngine({ seed })`) and arbitrary time-stepping (`step(dt)`).
- **`images/`**: Actively used retro 16&times;16 GIF sprites (`grass.gif`, `wall.gif`, `player.gif`, `robot.gif`).
- **`turf/`**: Archived originals `rchase.htm` and `rchase2.htm` (gitignored).
- **`tests/`**:
  - `tests/robotchase-engine.test.mjs`: Node `node:test` unit suite covering board generation, double borders, safe spawn distance, countdown progression, 8-way movement, wall blocking, robot chase AI, wall-to-rubble crashes, robot-on-robot crashes, player capture, and last-robot collision loss precedence.
  - `tests/browser-smoke.mjs`: Headless Chromium/Edge CDP smoke test via `../../tests/cdp-harness.mjs`, exercising startup, countdown/play transition, sprite mode toggle with GIF loading, directional controls, and 0 console/CDP errors.

## Constants & Grid Layout

| Parameter | Default | Description |
| :--- | :---: | :--- |
| `K_SIZE` | `20` | 20&times;20 cell arena |
| `CELL_SIZE` | `25` | 25 px per cell (`500x500` canvas) |
| `N_ROBOTS` | `10` | Initial chasing robots |
| `PLAYER_MOVE_INTERVAL` | `150` ms | Minimum interval between player steps |
| `ROBOT_MOVE_INTERVAL` | `350` ms | Interval between robot AI steps |
| `COUNTDOWN_START` | `3` | Pre-round countdown (`3`, `2`, `1`, `Go!`) |
| `COUNTDOWN_STEP_MS` | `1000` ms | Duration per countdown step |

## Cell Types & Mechanics

- `CELL.EMPTY` (`' '`): Walkable floor.
- `CELL.WALL` (`'X'`): Double-layered perimeter (rows/cols `0`, `1`, `18`, `19`) plus `20` random interior barriers. Blocks the player; destroys any robot that steps onto it and turns into `CELL.RUBBLE`.
- `CELL.RUBBLE` (`'D'`): Destroyed wall debris; walkable by both player and robots.
- `CELL.PLAYER` (`'I'`): Human player; moves 1 cell in any of 8 directions.
- `CELL.ROBOT` (`'*'`): Chases the player orthogonally, randomly prioritizing X or Y axis (50/50) each robot tick.
  - Stepping onto `PLAYER` catches the player (`outcome = 'loss'`, `gamePhase = 'over'`).
  - Stepping onto `WALL` destroys the robot and converts the wall into `RUBBLE`.
  - Stepping onto another `ROBOT` destroys the moving robot while leaving the stationary robot intact.
- **Win / Loss Precedence**:
  - If the player is caught by a robot OR walks onto any robot (even the last remaining robot), `player.alive = false` and `outcome = 'loss'` always takes precedence.
  - If `player.alive === true` and `robotsAliveCount === 0`, `outcome = 'win'`.

## Verification & Test Commands

Run from repository root (`D:\Arlene\vibe`):

```bash
node --test RobotChase/tests/*.test.mjs
node RobotChase/tests/browser-smoke.mjs
```
