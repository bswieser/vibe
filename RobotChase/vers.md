# RobotChase — Version Archaeology (`vers.md`)

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **v1 (Emoji only)** | `turf/rchase.htm` (20,671 bytes) | 2025-05-18 18:41 | Initial single-file Tailwind + Canvas implementation of Robot Chase ("Chase Game - Animated") using emoji rendering (`🏃`, `🤖`, `🧱`, `💨`), 20&times;20 double-walled board, 10 robots, 3-2-1-Go countdown, Numpad/Arrow/mobile controls. |
| **v2 (Added GIF sprites)** | `turf/rchase2.htm` (24,240 bytes) | 2025-05-18 18:52 | Direct superset of `rchase.htm` (+11 minutes): added "Use Sprites" toggle and async loader for `images/grass.gif`, `images/wall.gif`, `images/player.gif`, and `images/robot.gif` (classic 16&times;16 GIFs from 1998/2016); removed unused `activeRobotsRemaining` variable. |
| **Stray empty folder** | `New folder` (deleted) | 2025-05-18 18:46 | Empty directory created while assembling `images/`; removed during cleanup. |
| **Active sprite assets** | `images/{grass,player,robot,wall}.gif` | 1998–2016 | Retained in place; actively rendered when **Use Sprites** is checked. |
| **Current modular build** | `index.html` + `robotchase-engine.js` | Current | Built from `rchase2.htm`; extracted pure zero-DOM `RobotChaseEngine` ES module with seeded PRNG, replaced external Tailwind CDN with self-contained CSS, fixed critical win/loss and sprite-loader bugs, added Node unit tests and Chromium CDP smoke test. |

## Archaeology & Drift Notes

Diffing `rchase.htm` against `rchase2.htm` confirmed `rchase2.htm` is strictly newer and preserves every feature of `rchase.htm` while adding GIF sprite mode. Detailed inspection of `rchase2.htm` uncovered the following bugs fixed in the modular build:

1. **False "You Win!" when walking into the last robot**: When the player moved onto the last remaining robot, `attemptPlayerMove()` decremented `robotsAliveCount` to `0` and set `gamePhase = "over"`, but both `gameLoop()` and `drawGame()` determined victory solely via `robotsAliveCount === 0` — declaring `"You Win!"` even though the player died (an acknowledged TODO comment in `rchase.htm` line 262). Fixed with explicit `player.alive` and `outcome: 'win' | 'loss'`.
2. **Broken `allSpritesLoadedSuccessfully` flag**: In `loadSprite()`, if an earlier sprite failed (`onerror`) and the final sprite succeeded (`onload`), `spritesLoadedCount === spritesToLoad` executed inside `onload` and set `allSpritesLoadedSuccessfully = true` despite the failed sprite. Also had race conditions when toggling rapidly. Fixed with a cached Promise-based sprite loader checking exact loaded/failed counts and a start generation guard.
3. **Potential out-of-bounds map write on wall collision**: `runRobotLogic()` mapped out-of-bounds coordinates to `WALL` and then executed `map[newRy][newRx] = RUBBLE` without checking bounds. Fixed by guarding `inBounds` before writing rubble.
4. **External Tailwind CDN dependency**: `rchase2.htm` relied on `https://cdn.tailwindcss.com`, which breaks layout offline. Replaced with clean self-contained inline CSS preserving the exact dark slate/teal/red/blue visual theme.
5. **Unclamped `deltaTime` & blank initial canvas**: Switching tabs caused huge `deltaTime` spikes; initial page load displayed a blank dark box. Fixed by clamping `deltaTime` to 250 ms, drawing an idle arena preview on load, allowing live sprite/emoji toggling without losing game state, rendering subtle rubble indicators over grass in sprite mode, keeping on-screen controls usable across viewports, adding `WASD` keyboard bindings, and keeping initial player spawn at least 2 cells away from robots.

No features were dropped from `turf/rchase.htm` or `turf/rchase2.htm`.
