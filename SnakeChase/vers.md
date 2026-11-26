# SnakeChase (Multi-Snake Showdown) — Version Archaeology (`vers.md`)

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **Original single-file** | `turf/snakes.htm` (31,262 bytes) | 2025-05-17 | Complete single-file HTML5 Canvas arena snake game ("Multi-Snake Showdown") with 1 human snake, 3 AI snakes, fruit, dead-snake food scraps, and head-on-tail eating design. |
| **Current modular build** | `index.html` + `snakechase-engine.js` | Current | Extracted pure zero-DOM `SnakeChaseEngine` ES module with seeded PRNG support, fixed all gameplay/loop bugs found during archaeology, preserved full retro aesthetic and mechanics, and added Node unit tests + Chromium CDP browser smoke test. |

## Archaeology & Drift Notes

Only a single pre-existing file (`snakes.htm`) existed in `SnakeChase/`. Detailed inspection uncovered several latent bugs in `turf/snakes.htm` that were fixed in the modular build:

1. **Leaked double `setInterval` loop on page load**: `initGame()` called `resetGame()` (which called `startGameLoop()`), and then immediately called `startGameLoop()` a second time without clearing the first interval. That left an orphaned interval running permanently at 2&times; speed even after `endGame()` or `resetGame()`. Fixed via a single guarded `stopGameLoop()` / `startGameLoop()` lifecycle.
2. **AI spawn out-of-bounds and instant self-collision**: `resetGame()` picked any random `(x, y)` in `[0, 39]` and placed body segments at `(x-1, y)` and `(x-2, y)` while assigning a random direction from all 4 directions. Spawning at `x < 2` placed body segments off-grid, and spawning with direction `'left'` caused the AI snake to turn straight into its own neck on tick 1. Fixed by spawning AI snakes inside a safe interior margin and building each snake's body opposite its initial heading.
3. **Unreachable head-on-tail eating mechanic**: In `checkSnakeCollisions()`, the body-collision loop ran `for (let i = 1; i < otherSnake.segments.length; i++)`, which included `otherSnake.getTail()` (`length - 1`) and immediately killed the attacking snake before execution could ever reach the tail-eating block below it. Fixed by checking head-on-head, head-on-tail (strictly larger snake eats smaller snake and grows), and head-on-body (`1 .. length - 2`) cleanly and simultaneously.
4. **AI head-on suicide & restricted turn fallback**: `aiSnakeLogic()` treated another smaller snake's head as safe to hit (causing mutual head-on death) and excluded continuing straight (`dir !== aiSnake.direction`) when searching for fallback directions. Also, AI logic ran *after* `move()`, leaving AI blind on tick 1. Fixed so AI only targets smaller tails (not heads), considers continuing straight when safe, and decides before moving.
5. **Out-of-bounds dead food & array mutation during `forEach`**: Wall-crash snakes turned their off-grid head (`x = -1` or `x = 40`) into unreachable `DeadFood` that AI could target indefinitely, and fruit/deadFood consumption spliced arrays inside `forEach`. Fixed with in-bounds filtering, deduplication, and `findIndex` removal.
6. **Score desync & Caps-Lock WASD**: `score` stayed `0` until eating while the HUD displayed `humanSnake.segments.length`, causing `You won! Your score: 0` if AI eliminated themselves first; WASD only checked lowercase keys. Fixed by syncing `score` directly with human length and handling case-insensitive WASD plus Arrow keys.

No features were dropped from `turf/snakes.htm`.
