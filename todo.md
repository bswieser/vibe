# Vibe Repository — Project Done-ness & Requirements Audit (`todo.md`)

Comprehensive code-level done-ness inspection across all **35 active games and tools** in `D:\Arlene\vibe`. Every incomplete or polish-needed project now has its own `<Project>/todo.md` with exact code-backed bugs, missing features, and open design questions.

---

## Executive Summary

| Category | Count | Projects |
| :--- | :---: | :--- |
| **Complete (Ready to Ship)** | **2** | `Hockey`, `RobotChase` |
| **Playable — Needs Polish / Bug Fixes** | **23** | `StrategicConquest`, `SuperPaint`, `Choplifter`, `CoptsnRobbers`, `Bernio`, `Sabotage`, `trumpman`, `CityChase`, `DART`, `JSnakes`, `SpaceEggs`, `SpaceParanoids`, `SnakeChase`, `Sudoku`, `bcqft`, `WizardsQuest`, `BilesToad`, `Broadsides`, `Gorgon`, `Trebuchet`, `kanban`, `Match`, `myna` |
| **Work-in-Progress / Incomplete** | **10** | `Choplifter3D`, `ColossalCave`, `Firebug`, `fishao`, `Obsidian`, `ProjectVelocity`, `ShadowsOverSahran`, `SpacewardClone`, `StickmanStreetFight`, `TreasureChest` |
| **Needs Requirements / Design Spec** | **18** | All **10** WIP/Incomplete projects + **8** Playable projects with open v2/rules scope (`WizardsQuest`, `BilesToad`, `Broadsides`, `Gorgon`, `Trebuchet`, `kanban`, `Match`, `myna`) |

> **Why "Needs Spec" matters**: Every project has a `spec.md` documenting *what the code currently does*, created during repository cleanup. Projects marked **Yes** below did not have a complete product/game requirements spec defining what *"done"* looks like—writing a short requirements/design spec first will prevent guesswork before expanding them.

---

## Master Scorecard (All 35 Projects)

### 1. Work-in-Progress / Incomplete (10 Projects — All Need Requirements/Design Spec)

| Project | Type | Needs Spec? | Key Gaps / Why It's Not Done | Per-Project TODO |
| :--- | :--- | :---: | :--- | :--- |
| **Choplifter3D** | Game | **Yes** | 0 enemies, 0 weapons, 0 bunkers, flies through trees, 0 loss/Game Over, hardcoded seed `1337`, 60Hz-locked RAF | [Choplifter3D/todo.md](Choplifter3D/todo.md) |
| **ColossalCave** | Game | **Yes** | 8-room prologue only, 1 puzzle, 0 treasures/score, `isGameOver` never set (grue never kills), blocked canyon dead end | [ColossalCave/todo.md](ColossalCave/todo.md) |
| **Firebug** | Game | **Yes** | Multi-level reloads 1 identical maze, broken `"Play Again?"` button, active fire can't harm player, trivial exit exploit | [Firebug/todo.md](Firebug/todo.md) |
| **fishao** | Game | **Yes** | 1-mechanic prototype: no win/loss/Reset, 3 uniform-RNG fish, fight only checks final millisecond, unrendered catch history | [fishao/todo.md](fishao/todo.md) |
| **Obsidian** | Game | **Yes** | 1 single 9×9 floor, dead gold economy (no shop/inn cost), dead gear/traits/spells, no combat targeting or Victory screen | [Obsidian/todo.md](Obsidian/todo.md) |
| **ProjectVelocity** | Tool | **Yes** | Uninterpolated `[Ticker Symbol]`, mock `XYZ`/`ABC` tickers, no real Action Log, Tailwind CDN breaks offline, stub `spec.md` | [ProjectVelocity/todo.md](ProjectVelocity/todo.md) |
| **ShadowsOverSahran** | Game | **Yes** | Single-skirmish Act 1 demo; cover doesn't affect combat/LOS, enemies ignore Acid Pools, Boss lacks unique kit, silent | [ShadowsOverSahran/todo.md](ShadowsOverSahran/todo.md) |
| **SpacewardClone** | Game | **Yes** | **Unwinnable/unlosable**: 0 planetary bombardment/capture, `game.winner` unused in UI, no Fog of War/terraforming, weak AI | [SpacewardClone/todo.md](SpacewardClone/todo.md) |
| **StickmanStreetFight** | Game + Tool | **Yes** | Flat endless sandbox (no waves/bosses/win), 0-frame undodgeable mob attacks, touch soft-lock on Game Over/Pause | [StickmanStreetFight/todo.md](StickmanStreetFight/todo.md) |
| **TreasureChest** | Tool | **Yes** | 244-line SVG animation study: sliders disconnected from animated chest, 1-way open only, lid overlap, mismatched art, no export | [TreasureChest/todo.md](TreasureChest/todo.md) |

---

### 2. Playable — Needs Polish, Bug Fixes, or v2 Scope Spec (23 Projects)

#### A. Playable + Needs Requirements/Design Spec to Lock Next Scope (8 Projects)
| Project | Type | Needs Spec? | Key Gaps / Polish Items | Per-Project TODO |
| :--- | :--- | :---: | :--- | :--- |
| **WizardsQuest** | Game | **Yes (rules)** | Petition cards numeric-only, immobile Heroes/Sorcerers, unlimited turn chaining, no sea/treasure escort, total-extinction infinite loop | [WizardsQuest/todo.md](WizardsQuest/todo.md) |
| **BilesToad** | Game | **Yes (light)** | Choppy 10 Hz `setInterval` render, no body collision, post-death camera freeze, unused AI `difficulty` & no shield block, dead calibrator | [BilesToad/todo.md](BilesToad/todo.md) |
| **Broadsides** | Game | **Yes (light)** | Player starts at 0 sail while AI ambushes, no independent port/starboard broadsides, non-wrapping AI/shots, dismasted stalemate | [Broadsides/todo.md](Broadsides/todo.md) |
| **Gorgon** | Game | **Yes (light)** | 60Hz-locked RAF, `index.html` discards `step()` events (0 explosions/SFX), flat difficulty, duplicate Gorgon targeting | [Gorgon/todo.md](Gorgon/todo.md) |
| **Trebuchet** | Tool | **Yes (light)** | `autoScaleParams()` buries arm 9+ ft underground, infinite RAF on failed release, 4s prediction cap, static `blueprint.html` mismatch | [Trebuchet/todo.md](Trebuchet/todo.md) |
| **kanban** | Tool | **Yes (v2)** | No JSON export/import backup, no Project/Card delete confirmation, `Escape` discards edits, stale `'2026-05-15'` starter date | [kanban/todo.md](kanban/todo.md) |
| **Match** | Tool | **Yes (rules)** | Alphabetical tie-breaker crowns false champion, Tailwind/Phosphor CDN breaks offline, hidden `BYE`s, hover-only touch edit/delete | [Match/todo.md](Match/todo.md) |
| **myna** | Tool | **Yes (v2)** | Songbook erased on reload, no **Play Tutor** A/B button, locked DSP/GA params & no Cancel, unescaped `innerHTML` & ghost draw bug | [myna/todo.md](myna/todo.md) |

#### B. Playable — Clear Scope, Needs Targeted Bug Fixes / Polish (15 Projects)
| Project | Type | Needs Spec? | Key Gaps / Polish Items | Per-Project TODO |
| :--- | :--- | :---: | :--- | :--- |
| **StrategicConquest** | Game | No | *(Near-complete)* AI ignores `exploredByAI` fog, Carrier AI lacks air ops, mutual 0-city draw unhandled, Tailwind CDN | [StrategicConquest/todo.md](StrategicConquest/todo.md) |
| **SuperPaint** | Tool | No | *(Near-complete)* Selection drag stuck on `mouseleave`, swatch `'input'` floods undo, `+ Frame` duplicates, animation resize drift | [SuperPaint/todo.md](SuperPaint/todo.md) |
| **Choplifter** | Game + Tool | No | 60Hz-locked RAF (2×+ speed on 120/144Hz), no Pause/Start/High Score/SFX, unshown `tanksDestroyed`/KIA, touch button events | [Choplifter/todo.md](Choplifter/todo.md) |
| **CoptsnRobbers** | Game + Tool | No | Magnet pulls items into walls, no canvas Win/Loss/Next Level overlay, Level 3 unused Stars, Level 2/3 minimap coords | [CoptsnRobbers/todo.md](CoptsnRobbers/todo.md) |
| **Bernio** | Tool | No | Dragging resized group resets scale matrix, grouped children detach from lines, curved `<path>` breaks on drag/JSON, no Clear UI | [Bernio/todo.md](Bernio/todo.md) |
| **Sabotage** | Game | No | Wave bonus off-by-one, dead landed-trooper decrement branch (landed troopers intentionally unshootable), dev UI exposed, silent | [Sabotage/todo.md](Sabotage/todo.md) |
| **trumpman** | Game | No | **Level 3 seals 2 Cops in walled boxes** (no `JAIL_DOOR`), only 3/4 Cops spawn, Level 2 jail wall gap, `spec.md` Tax Collector mismatch | [trumpman/todo.md](trumpman/todo.md) |
| **CityChase** | Game | No | Mutual-deadlock soft-lock when all remaining neutral cities are walled off, silent `aiTrapped`, no Pause/Retry/High Score/SFX | [CityChase/todo.md](CityChase/todo.md) |
| **DART** | Game | No | 60Hz-locked RAF (2×+ speed on 120/144Hz), viewport-only orbital capture check, silent, no Pause/Start/High Score | [DART/todo.md](DART/todo.md) |
| **JSnakes** | Game | No | Mid-game theme switch breaks food/sprites, 0-AI edge cases, Cycles win cuts off disintegration, no Pause/High Score/SFX | [JSnakes/todo.md](JSnakes/todo.md) |
| **SpaceEggs** | Game | No | 60Hz-locked RAF movement, missing `window.blur` key reset, external Google Font, no Start screen/High Score | [SpaceEggs/todo.md](SpaceEggs/todo.md) |
| **SpaceParanoids** | Game | Optional | Recognizers are stationary turrets, 1 static maze, no enemy HP visual, no Pause/Start/score, missing `window.blur` | [SpaceParanoids/todo.md](SpaceParanoids/todo.md) |
| **SnakeChase** | Game | No | Instant-start auto-crash, no Pause, shallow 1-step AI self-eliminates early, silent, no High Score | [SnakeChase/todo.md](SnakeChase/todo.md) |
| **Sudoku** | Game | No | Generated puzzles lack unique-solution verification (Hard often multi-solution), shallow mutation, narrow unwinnable check, Tailwind CDN | [Sudoku/todo.md](Sudoku/todo.md) |
| **bcqft** | Game | No | Instant-start, no Pause, `window.blur` stuck ducking, fixed `800px` clips narrow screens, Google Font CDN, silent | [bcqft/todo.md](bcqft/todo.md) |

---

### 3. Complete (2 Projects — Shipped & Ready)

| Project | Type | Needs Spec? | Summary |
| :--- | :--- | :---: | :--- |
| **Hockey** | Game | No | Faithful Newfoundland Hockey card game: 6 modes, 3 fair card-counting AI levels, 3 periods + Sudden Death OT, Best-of-7 series, rules modal, fireworks. |
| **RobotChase** | Game | No | Complete vintage BASIC Chase remake: 20×20 double-walled arena, 10 robots, rubble craters, retro GIF/emoji toggle, 8-way controls, countdown, win/loss. |

---

## Cross-Cutting Repo-Wide Issues to Tackle in Batches

1. **60Hz-Locked `requestAnimationFrame` Loops (runs 2×–2.4× too fast on 120Hz/144Hz monitors)**
   - Affected: `Choplifter`, `Choplifter3D`, `DART`, `Gorgon`, `SpaceEggs` (plus `BilesToad` stuck at 10 Hz `setInterval`).
2. **High-Severity Functional Bugs Ready for Immediate Fixes (No Spec Needed)**
   - `Sabotage`: Wave bonus off-by-one (note: landed paratroopers being unshootable is intentional classic *Sabotage* design).
   - `trumpman`: Level 3 traps 2 Cops inside sealed walls; Level 2 missing jail wall; 4th Cop missing.
   - `Firebug`: `"Play Again?"` button doesn't restart the game.
   - `Trebuchet`: `autoScaleParams()` starts arm 9+ ft underground; infinite RAF loop on failed release.
   - `Match`: Alphabetical tie-breaker crowns a false champion.
   - `Bernio`: Dragging a resized group wipes its scale; grouped children detach from connected lines.
   - `CoptsnRobbers`: Magnet pulls items inside solid walls.
   - `CityChase`: Mutual-deadlock soft-lock when all remaining cities are walled off.
   - `Sudoku`: Multi-solution Hard puzzles (missing 2-solution uniqueness check).
   - `JSnakes`: Mid-game theme switch breaks food spawning and sprites.
   - `WizardsQuest`: Total-extinction infinite loop when `alive.length === 0`.
3. **Remaining External CDN Dependencies (Break Styling Offline)**
   - Full UI frameworks (Tailwind / Phosphor): `StrategicConquest`, `Sudoku`, `Match`, `ProjectVelocity`, `Trebuchet`.
   - Fonts only (graceful fallback): `bcqft`, `ColossalCave`, `Firebug`, `Hockey`, `SpaceEggs`, `SpaceParanoids`, `StickmanStreetFight`.
4. **Missing Arcade Polish Patterns**
   - Missing `window.blur` key-release resets (`bcqft`, `BilesToad`, `Choplifter`, `SpaceEggs`, `SpaceParanoids`, `StickmanStreetFight`).
   - Missing Pause (`P`) and Start/Ready screens on instant-start arcade games (`bcqft`, `Broadsides`, `Choplifter`, `DART`, `Gorgon`, `JSnakes`, `Sabotage`, `SnakeChase`, `SpaceParanoids`).
   - Silent games lacking procedural Web Audio SFX (`bcqft`, `BilesToad`, `Broadsides`, `Choplifter`, `Choplifter3D`, `CityChase`, `DART`, `Firebug`, `fishao`, `Gorgon`, `JSnakes`, `Sabotage`, `ShadowsOverSahran`, `SnakeChase`, `StickmanStreetFight`, `trumpman`).
