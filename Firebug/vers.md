# Firebug — Version Archaeology (`vers.md`)

## Version History

| Version | Location | Last Modified | Size | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **v1 — Post-Exit Burnout** | `turf/firebug.htm` | 2025-05-18 11:10 | 31,066 B | Single-file maze game with post-exit burnout phase (`isExiting`), gas pickup/drop, recursive gas ignition, spreading wall fires, and persistent two-tone fuse rendering (`FUSE_UNBURNT_COLOR` light salmon ahead of fuse head + `FUSE_TRAIL_COLOR` dark red burnt trail behind it). |
| **v2 — Erasing Fuse (Winning Base)** | `turf/firebug1.htm` | 2025-05-18 11:50 | 29,324 B | Evolved from `firebug.htm` 40 minutes later. Replaced the persistent dark-red burnt trail behind the fuse head with an erasing fuse line (`FUSE_LINE_COLOR = '#FFA07A'`, drawn only from `fuseHeadIndex` to the player) and cleaned up inline comments. All gameplay logic remained identical to `firebug.htm`. |
| **Current modular build** | `index.html` + `firebug-engine.js` | Current | — | Canonical entry point built on `firebug1.htm`. Extracted pure headless `FirebugGame` engine (`firebug-engine.js`), normalized the maze width to restore truncated exits and right border wall, fixed fuse startup/reset/HUD bugs, added WASD support, and added unit + Chromium CDP smoke tests. |

## Archaeology & Drift Notes

1. **Visual evolution (`firebug.htm` → `firebug1.htm`)**:
   - `firebug.htm` drew both unburnt (`#FFA07A`) and burnt (`#8B0000`) segments of `playerPath`.
   - `firebug1.htm` intentionally removed `FUSE_TRAIL_COLOR` so the fuse visually burns away behind the red fuse head, keeping the maze uncluttered as the player loops around.
2. **Bugs present in both `firebug.htm` and `firebug1.htm` (fixed in current build)**:
   - **Truncated maze rows & missing exits**: `MAZE_WIDTH_CELLS` was hardcoded to `20`, while interior rows of `initialMazeLayout` were `21`–`22` characters wide (`row 2` was 21 chars; `rows 1, 3–13` were 22 chars; `rows 0, 14` were 20 chars). Because `parseMaze()` only read columns `0..19`, the entire right boundary wall and **two of the three exits** (`E` at column 20 on rows 3 and 13) were silently cut off. Fixed by setting `MAZE_WIDTH_CELLS = 22` and normalizing every row to 22 characters.
   - **Fuse permanently dead if player stood still for 2s**: The `FUSE_START_DELAY` `setTimeout` returned permanently if `playerPath.length <= 1` when it fired, so the fuse never started for the rest of the level. Fixed via `fuseDelayElapsed` so the fuse lights on the player's first move after the delay.
   - **Untracked fuse start timeout**: The initial `setTimeout` handle was never saved or cleared on reset/game over, allowing stale timers to fire in subsequent games. Fixed by storing and clearing `fuseStartTimeoutId`.
   - **Early exit skipped fuse burnout**: Exiting before the 2-second fuse delay elapsed saw `fuseMovementIntervalId === null` and immediately completed the level without burning dropped gas. Fixed by lighting the fuse immediately on exit when `playerPath.length > 1`.
   - **Stale score HUD during wall burns**: `updateDisplays()` was omitted after `score += 10` inside `runFireLogic()`, so wall-burn points did not appear until later events. Fixed to refresh HUD immediately when walls finish burning.
   - **Stacked modal click handlers**: `showMessage()` registered a new `addEventListener('click', ...)` each time it was called without clearing previous handlers if dismissed/reopened. Replaced with a single persistent click listener invoking `activeModalCallback`.

No intentional features were dropped from `turf/firebug1.htm`.
