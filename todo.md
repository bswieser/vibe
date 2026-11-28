# Vibe Repository — Project Done-ness & Requirements Audit (`todo.md`)

Master done-ness tracker across all **36 active games and tools** in `D:\Arlene\vibe`. Every **Work-in-Progress / Incomplete** project retains its own `<Project>/todo.md` with exact code-backed gaps and open design questions.

---

## Executive Summary

| Category | Count | Projects |
| :--- | :---: | :--- |
| **Complete (v1 Shipped, Polished & Verified)** | **27** | `Hockey`, `RobotChase`, `bcqft`, `Bernio`, `BilesToad`, `Broadsides`, `Choplifter`, `CityChase`, `CoptsnRobbers`, `DART`, `Gorgon`, `JSnakes`, `kanban`, `Match`, `myna`, `Sabotage`, `SnakeChase`, `SpaceEggs`, `SpaceParanoids`, `SpacewardClone`, `StrategicConquest`, `Sudoku`, `SuperPaint`, `Theogny`, `Trebuchet`, `trumpman`, `WizardsQuest` |
| **Work-in-Progress / Incomplete** | **9** | `Choplifter3D`, `ColossalCave`, `Firebug`, `fishao`, `Obsidian`, `ProjectVelocity`, `ShadowsOverSahran`, `StickmanStreetFight`, `TreasureChest` |
| **Needs Formal Requirements / Design Spec** | **9** | All **9** remaining WIP / Incomplete projects below (plus optional v2 expansion specs if extending `WizardsQuest`, `BilesToad`, `Broadsides`, `Gorgon`, `Trebuchet`, `kanban`, `Match`, or `myna`) |

> **Per-project `todo.md` convention**: A `<Project>/todo.md` file now exists **only** inside the 9 projects that are still genuinely Work-in-Progress / Incomplete. All 27 complete projects have passed full bug-fixing, offline hardening, UX polish, procedural Web Audio SFX, unit tests, and Chromium CDP browser smoke tests.

---

## 1. Work-in-Progress / Incomplete (9 Projects — All Need Requirements/Design Spec)

| Project | Type | Needs Spec? | Key Gaps / Why It's Not Done | Per-Project TODO |
| :--- | :--- | :---: | :--- | :--- |
| **Choplifter3D** | Game | **Yes** | 0 enemies, 0 weapons, 0 bunkers, flies through trees, 0 loss/Game Over, hardcoded seed `1337`, 60Hz-locked RAF | [Choplifter3D/todo.md](Choplifter3D/todo.md) |
| **ColossalCave** | Game | **Yes** | 8-room prologue only, 1 puzzle, 0 treasures/score, `isGameOver` never set (grue never kills), blocked canyon dead end | [ColossalCave/todo.md](ColossalCave/todo.md) |
| **Firebug** | Game | **Yes** | Multi-level reloads 1 identical maze, broken `"Play Again?"` button, active fire can't harm player, trivial exit exploit | [Firebug/todo.md](Firebug/todo.md) |
| **fishao** | Game | **Yes** | 1-mechanic prototype: no win/loss/Reset, 3 uniform-RNG fish, fight only checks final millisecond, unrendered catch history | [fishao/todo.md](fishao/todo.md) |
| **Obsidian** | Game | **Yes** | 1 single 9×9 floor, dead gold economy (no shop/inn cost), dead gear/traits/spells, no combat targeting or Victory screen | [Obsidian/todo.md](Obsidian/todo.md) |
| **ProjectVelocity** | Tool | **Yes** | Uninterpolated `[Ticker Symbol]`, mock `XYZ`/`ABC` tickers, no real Action Log, Tailwind CDN breaks offline, stub `spec.md` | [ProjectVelocity/todo.md](ProjectVelocity/todo.md) |
| **ShadowsOverSahran** | Game | **Yes** | Single-skirmish Act 1 demo; cover doesn't affect combat/LOS, enemies ignore Acid Pools, Boss lacks unique kit, silent | [ShadowsOverSahran/todo.md](ShadowsOverSahran/todo.md) |
| **StickmanStreetFight** | Game + Tool | **Yes** | Flat endless sandbox (no waves/bosses/win), 0-frame undodgeable mob attacks, touch soft-lock on Game Over/Pause | [StickmanStreetFight/todo.md](StickmanStreetFight/todo.md) |
| **TreasureChest** | Tool | **Yes** | 244-line SVG animation study: sliders disconnected from animated chest, 1-way open only, lid overlap, mismatched art, no export | [TreasureChest/todo.md](TreasureChest/todo.md) |

---

## 2. Complete (27 Projects — Fixed, Polished, Offline-Ready & Tested)

| Project | Type | Audio / SFX | Highlights & Completed Polish |
| :--- | :--- | :---: | :--- |
| **bcqft** | Game | Web Audio + Mute | Start/Ready overlay, Pause (`P`), `window.blur` cleanup, responsive narrow-screen scaling, 100% offline CSS/fonts |
| **Bernio** | Tool | N/A | Preserves affine `matrix(...)` scale on group drag, live `getCTM()` grouped connectors, curved `<path>` drag/JSON round-trip, Clear Canvas, Copy/Paste/Duplicate, `localStorage` autosave, `start`/`both` arrows, PNG export |
| **BilesToad** | Game | Web Audio + Mute | Smooth 60fps `requestAnimationFrame` + fixed timestep, fighter torso collision, post-death spectator switcher + Play Again, AI difficulty tiers + active shield blocking, touch Pointer Events, Dev Tools cleanup |
| **Broadsides** | Game | Web Audio + Mute | Start overlay, Pause (`P`), `1/5` safe default sail, independent Port (`Q`) & Starboard (`E`) broadsides, toroidal-aware AI & wrapped shots, dismasted jury-rig mobility, difficulty selector, `localStorage` W/L/D |
| **Choplifter** | Game + Tool | Web Audio + Mute | 60Hz fixed-timestep accumulator (`index.html` + `modeler.html`), Start/Pause, `localStorage` Best Score/Level, `hostagesLost` (KIA) + full Mission Summary, Pointer Events + responsive scaling, Modeler Delete/Clear Strip |
| **CityChase** | Game | Web Audio + Mute | Mutual-deadlock auto-resolution, `"AI Trapped!"` HUD badge, adaptive deep-level city spacing, Pause (`P`), Retry Level, keyboard shortcuts, `localStorage` Best Level |
| **CoptsnRobbers** | Game + Tool | Web Audio + Mute | Wall-safe `stepMagnet()`, Canvas Victory/Game Over overlays + Next Level button, Level 3 coffin pool cleanup, aligned Level 2/3 minimaps, Editor `Castle` checkbox + `Fuse (AND)` + `?playtest=1` live playtest bridge |
| **DART** | Game | Web Audio + Mute | 60Hz fixed-timestep accumulator, angular-sweep Orbital Capture (`>= 2.2 rad`), Start/Pause overlays, `localStorage` High Score/Wave, restart banner cleanup |
| **Gorgon** | Game | Web Audio + Mute | 60Hz fixed-timestep accumulator, engine events wired to explosion particles + floating score popups + Web Audio SFX, progressive difficulty scaling, non-duplicate Gorgon targeting, Start/Pause, High Score |
| **Hockey** | Game | Visual | Faithful Newfoundland Hockey card game: 6 modes, 3 fair card-counting AI levels, 3 periods + Sudden Death OT, Best-of-7 series, rules modal, fireworks |
| **JSnakes** | Game | Web Audio + Mute | Mid-game theme/option lock, 0-AI full-board Snakes victory & Cycles survival HUD, Cycles victory disintegration grace period, Pause (`Space`/`P`), `localStorage` best scores |
| **kanban** | Tool | N/A | JSON Backup Export & Import, confirmation dialogs on Project & Card delete, consistent `Escape` save + Discard button, relative starter due date, card-count badges, Search/Overdue filter, Move-to-List dropdown, lane reorder |
| **Match** | Tool | N/A | Recursive head-to-head tie-breaker + Co-Champions / Tiebreaker Needed banner (no alphabetical false champion), 100% offline CSS & inline SVGs, per-round `BYE` badges, touch-visible actions, modal `Escape`/backdrop fix, JSON/CSV/Print export |
| **myna** | Tool | Web Audio Synth | Persistent `localStorage` Songbook with Rename/Delete/JSON Export & HTML escaping, **Play Tutor** A/B playback, exposed Mic Sensitivity / GA Generations / Population sliders, **Stop/Cancel** control, fixed ghost overlay & playback timeout |
| **RobotChase** | Game | Visual | Complete vintage BASIC Chase remake: 20×20 double-walled arena, 10 robots, rubble craters, retro GIF/emoji toggle, 8-way controls, countdown, win/loss |
| **Sabotage** | Game | Web Audio + Mute | Fixed wave bonus (`+wave × 10`), airborne-only collision cleanup (landed troopers intentionally unshootable), Start overlay, `localStorage` High Score, `Enter` restart, collapsible Dev Tools |
| **SnakeChase** | Game | Web Audio + Mute | Start/Ready overlay (no auto-crash), Pause (`P`), flood-fill dead-end + next-head AI lookahead, Speed/AI-count selectors, touch D-pad/swipe, `localStorage` High Score & Wins |
| **SpaceEggs** | Game | Web Audio + Mute | 60Hz fixed-timestep accumulator, per-wave formation/bob/dive scaling, `window.blur` cleanup, 100% offline CSS/fonts, Title/Start overlay, `localStorage` High Score |
| **SpaceParanoids** | Game | Web Audio + Mute | Grid-corridor Recognizer patrol & flanking AI, HP-based wireframe color shift + hit flash, Start/Pause overlays, Score/Time + `localStorage` records, `window.blur` cleanup, 100% offline fonts |
| **SpacewardClone** | Game | Web Audio + Mute | Full-featured *Spaceward Ho!* 4X strategy for 1 Human vs 1–7 AIs: 4 galaxy sizes/topologies, Fog of War, procedural planets with Cowboy & Antagonist Hats + Allied Halos, global Money/Metal & Savings/Debt, 100% proportional Budget & Mine/Terra pie-slider (`sqrt` diminishing returns), 6 Tech tracks (Mini & Radical), Custom Ship Designer, multi-round combat + Planetary Bombardment + Animated Battle Replays, Diplomacy/Alliances/Gifts, 1,000-Yr History Graph, optional Solar Novas, Save/Load & **Auto Play (`A`)** |
| **StrategicConquest** | Game | Web Audio + Mute | Fair-Fog AI (`exploredByAI` filtering), dedicated Carrier mobile-airbase standoff AI, mutual zero-city Draw handling, 100% offline inline CSS |
| **Sudoku** | Game | Web Audio + Mute | Guaranteed unique-solution generator (`countSolutions === 1`), full board randomization, early non-blocking dead-end warning, manual Pencil Notes (`N`) + Undo, Solve Timer & Best Times, 100% offline CSS |
| **SuperPaint** | Tool | N/A | Clean `window` `mouseup`/`blur` selection commit, palette swatch live preview committing on `'change'`, blank `+ Frame`, consistent Animation Mode resize/crop + per-frame Undo history, `.gif` filename fallback |
| **Theogny** | Game | Web Audio + Mute | Full playable Ancient Greece 63×49 hex strategy (*Wizard's Quest* × *Strategic Conquest*): 23 city-states, 25 `gRGN` regions, 49 Color/Mac B&W icons, Hoplites/Horse/Archers/Triremes/Wagons/Heroes/Oracles, 8 Mythic Relics (Golden Fleece), strict Single Presiding God + Tile/Region auras & Petitions, classic `Theogny.r` Delegations, Save/Load, and **Auto Play (`A`) / Watch AI vs AI** |
| **Trebuchet** | Tool | Web Audio + Mute | Ground-clearing `autoScaleParams()`, stall/no-release timeout stopping RAF cleanly, 20s prediction window, dynamic `blueprint.html` synced from simulator params + reconciled hardware specs, 100% offline CSS |
| **trumpman** | Game | Web Audio + Mute | Fixed Level 3 sealed jails + Level 2 jail wall + 4th Cop spawn across all 4 levels + BFS jail exit, synced `spec.md` Tax Collector rule, Level Editor mouse painting + JSON Import + `localStorage` save + exit validation |
| **WizardsQuest** | Game | Web Audio + Mute | Fixed `alive.length === 0` total-extinction Game Over, AI interior-to-frontline transfers + Sorcerer recruitment + unsearched treasure hunting, hotseat privacy interstitial, batch transfers (`1`/`Half`/`Max` + `Shift+Click`), `localStorage` Save/Load |

---

## 3. Optional Future v2 Expansion Ideas (Spec Recommended Before Building)

These 8 shipped v1 projects are fully playable and bug-free today, but have natural v2 expansion paths if you ever want to grow them further:
- **WizardsQuest**: Full Avalon Hill 3rd Edition rules fidelity (special Petition Card powers from `cards.xml`, movable Hero/Sorcerer unit tokens, separated Reinforce → Attack → Regroup sub-phases, Sea of Marnon crossings, treasure escort to Castle).
- **BilesToad**: Multi-floor progression, speed/healing floor pads, lives/score, and 2-player local hotseat.
- **Broadsides**: Islands/shoals obstacles, round/chain/grape shot ammo selection, boarding actions, and multi-ship campaign.
- **Gorgon**: Clearable wave bonuses, Smart Bomb / Hyperspace, additional alien types, and planet-loss mutant mode.
- **Trebuchet**: Hinged hanging counterweight dynamics and aerodynamic drag modeling.
- **kanban**: Card color labels/tags, sub-task checklists, and optional file/cloud sync.
- **Match**: Badminton set-score entry (`21–18`) for point-differential tiebreaks, double round-robin, and court assignments.
- **myna**: Interactive pitch-contour drawing editor and `.wav` audio export.
