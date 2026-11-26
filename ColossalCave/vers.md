# Colossal Cave Adventure — Version Archaeology (`vers.md`)

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **Original single-file** | `turf/adven.htm` (originally `ColossalCave/adven.htm`, 723 lines / 35,012 bytes) | 2025-05-19 | Single-file HTML + Tailwind CDN + inline JS homage with 8 rooms (`outside`, `insideBuilding`, `forest1`, `forest2`, `clearing`, `grateTop`, `cobbleCrawl`, `debrisRoom`), 5 items (`keys`, `lamp`, `flyer`, `grate`, `note`), basic verb-noun parser, darkness check, and grate lock/open puzzle. Already had a comment noting a prior fix for `read` inventory lookup. |
| **Current modular build** | `index.html` + `adventure-engine.js` | Current | Extracted pure zero-DOM `AdventureGame` engine & parser into `adventure-engine.js`; replaced Tailwind CDN with self-contained CSS; added live status bar, command history (`Up`/`Down`), quick-command chips, and restart support; fixed multiple parser/puzzle/security bugs found in `turf/adven.htm`. |

## Drift & Bug-Fix Notes from `turf/adven.htm`
1. **Dropped lit lamp left dark rooms dark**: `drop` printed *"The lamp illuminates the area around where you dropped it"* and called `describeRoom()`, but `describeRoom()` and `processCommand()` only checked `gameState.inventory.includes('lamp')`, immediately reporting pitch black. Fixed via `hasLight(roomId)` checking both inventory and current room floor.
2. **Grate could be unlocked/locked/opened/closed from any room**: `unlock`/`lock`/`open`/`close` checked `noun.includes('grate')` without checking `currentRoom`, letting players manipulate the grate from the forest or debris room. Fixed to require being in `insideBuilding` or `grateTop`, and `grate` status now also displays when examined from `grateTop`.
3. **Empty-noun wildcard bug (`"".includes("")`)**: Commands with no noun (`TAKE`, `DROP`, `READ`) matched the first item via `item.name.includes('')`. Added explicit empty-noun guards across all object verbs.
4. **Incomplete parser vs. `HELP` documentation**: Added single-word direction shortcuts (`N`, `S`, `E`, `W`, `U`, `D`), article/preposition stripping (`TAKE THE LAMP`, `LOOK AT FLYER`), `WITH <instrument>` validation (`UNLOCK GRATE WITH KEYS`), phrasal verbs (`TURN ON LAMP`, `TURN OFF LAMP`, `PICK UP KEYS`), and `L`/`X`/`INV` aliases.
5. **Double dark message on `LOOK`**: In dark rooms, `LOOK` printed both the generic *"It's too dark to do that effectively"* warning and `describeRoom()`'s grue warning. Consolidated to a single room description.
6. **`XYZZY` & lamp fuel**: Wired the unused `lampTurnsLeft` state (200 turns, warning at 15) and implemented classic `XYZZY` teleportation between `debrisRoom` (when lit) and `insideBuilding`, while preserving the `"A hollow voice says 'FOO'"` response in the dark or outside.
7. **XSS via `innerHTML`**: Command echoes previously wrote raw input into `p.innerHTML`. Replaced with `textContent` and structured plain-text engine messages.

No rooms, items, or flavor text were dropped from `turf/adven.htm`.
