# Match (Badminton Round-Robin Scheduler) — TODO & Done-ness Review

- **Status**: `Playable — Needs Tie-Breaker Fix & Offline Polish`
- **Type**: Tool (Round-Robin Tournament Scheduler)
- **Requirements / Design Spec Needed?**: **YES — Tournament Rules & Tool Scope Spec Needed**
  > Define exact tournament behavior:
  > 1. **Tie-Breaking Rules**: Head-to-head result, set/point differential (requiring optional score entry like `21–18`), or declaring Co-Champions / Tiebreaker Match Needed instead of alphabetical sorting.
  > 2. **Tournament Features**: Display per-round `BYE` resting team, optional double round-robin / court assignments, and CSV/JSON/Print schedule export.

## Critical Bugs & Gaps
- [ ] **Alphabetical tie-breaker crowns a false champion (`match-engine.js`)**: `calculateStandings()` breaks win/loss ties using `a.team.name.localeCompare(b.team.name)`, and `getChampion()` blindly crowns `standings[0].team`. In a 3-way tie (`1W–1L` each), `"Alpha"` wins purely by alphabet, ignoring head-to-head results or shared ties.
- [ ] **External CDN dependencies break offline (`index.html`)**: Loads Tailwind CSS (`cdn.tailwindcss.com`), Google Fonts, and Phosphor Icons (`unpkg.com`) externally—layout and icons break completely offline.
- [ ] **Hidden `BYE` assignments**: When team count is odd, `BYE` pairings are dropped silently instead of displaying which team rests each round.
- [ ] **Touch & modal usability bugs**: Team edit/delete buttons rely on `opacity-0 group-hover:opacity-100` (invisible on touch screens); custom modal lacks `Escape`/backdrop dismissal and can overwrite `resolvePromise` if opened concurrently.

## Polish & Enhancements
- [ ] Replace Tailwind/Phosphor/Font CDN links with self-contained CSS + inline SVG icons.
- [ ] Add optional badminton set-score entry (`21–18`) for point-differential tiebreaks and CSV/JSON/Printable schedule export.

## What Already Works
- Complete 2-phase round-robin lifecycle (`match-engine.js`): 2–10 team setup with duplicate/empty validation, inline rename, unbiased Fisher-Yates shuffle + Circle Method schedule generation, interactive winner toggling, live `P / W / L` standings, champion banner, reset preserving teams, and `localStorage` persistence.
