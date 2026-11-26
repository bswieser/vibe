# Spaceward Ho! Lite — Version Archaeology (`vers.md`)

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **v4 (`sc1.htm`)** | `turf/sc1.htm` | 2025-05-30 | First saved snapshot ("Spaceward Ho! Lite v4 - Layout Fix"). 8 fixed planets (Earth, Vulcan, Andoria, Qo'noS, Rura Penthe, Bajor, Xindus, Cardassia), 2 players (Federation human vs Klingon AI), scrollable 2000×1500 map, research sliders, mining toggle, Scout & ColonyShip building, drag-to-move orders, faction ship silhouettes, and turn-based combat. |
| **v6 (`sc2.htm`)** | `turf/sc2.htm` | 2025-05-30 | Supersedes `sc1.htm` ("Spaceward Ho! Lite v6 - Floating Minimap, More Planets"). Adds a floating 200×150 top-left minimap with live viewport box, 20 procedurally generated extra planets (`Alpha-1` through `Upsilon-1`, 28 total), dashed yellow flight-path vectors for moving human fleets, and a `totalDesired > 0` guard in research allocation. |
| **Current modular build** | `index.html` + `spaceward-engine.js` | Current | Extracted pure headless `SpacewardGame`, `Player`, `Planet`, and `Fleet` engine with seeded RNG support; fixed bugs found in `sc2.htm` (see drift & fix notes below); added Fighter construction button (matching `Fleet` Fighter stats already present in v4/v6), interactive click/drag minimap panning, and automated unit + browser CDP tests. |

## Drift & Bug Fixes vs `turf/sc2.htm`
1. **Scrolled-canvas click offset bug**: `sc1.htm` and `sc2.htm` added `+ mapPanel.scrollLeft` / `+ mapPanel.scrollTop` onto `event.clientX - canvas.getBoundingClientRect().left`, double-counting the scroll offset whenever the galaxy map was scrolled. Fixed to use `event.clientX - rect.left` and `event.clientY - rect.top`.
2. **Tooltip scroll offset bug**: `#tooltip` was `position: absolute` inside the scrolling `#map-panel` while positioned with viewport `clientX/clientY`. Fixed by using `position: fixed` with viewport clamping.
3. **Combat stalemate ghost fleet leak**: In the stalemate tiebreaker branch of `Fleet.arrive()`, the destroyed fleet was removed from `owner.fleets` but NOT from `planetLocation.fleetsStationed`, leaving ghost fleets in orbit. Fixed via centralized `game.removeFleet()`.
4. **Drag preview vs order range mismatch**: Dragging toward a planet's edge checked distance to the cursor while `setDestination()` checked distance to the planet center. Both now share `fleet.canReach(targetPlanet)`.
5. **Procedural planet overlap**: `sc2.htm` placed 20 random planets without separation checks, allowing planets to spawn on top of each other. Added a 75px minimum separation placement loop.
6. **Minimap & buildable Fighter**: Minimap now renders both player and enemy colonies in their faction colors and supports click/drag viewport panning; added the **Build Fighter** button for the `Fighter` ship class whose stats were already defined in `Fleet` in v4/v6; upgraded AI to also build and dispatch Colony Ships.
7. **No features dropped**: Every planet, faction hull shape (Federation, Klingon, Romulan, Gorn), tech track, mining indicator, flight-path vector, and minimap feature from `sc1.htm` and `sc2.htm` is preserved.
