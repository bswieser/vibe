# Standalone Kanban Board — Version Archaeology (`vers.md`)

| Version | Location | Date | Notes |
| :--- | :--- | :--- | :--- |
| **v0.1 React JSX Draft** | `turf/kanban1.txt` | 2026-05-03 09:38 | Raw React + `lucide-react` JSX component module (not directly runnable in browser without a bundler). Used native `prompt()`, `confirm()`, and `alert()` dialogs for adding/deleting lists, cards, and projects. No due dates or threshold settings. |
| **v0.2 Standalone HTML Prototype** | `turf/kanban.htm` | 2026-05-03 09:58 | Winning pre-edit single-file HTML build. Replaced `lucide-react` with inline SVG icons, replaced native browser dialogs with inline forms and a confirmation modal, added card due dates (`dueDate`) and per-project `dateSettings` (`warningThreshold` / `dangerThreshold`). Relied on four external CDNs (`cdn.tailwindcss.com`, React 18 dev, ReactDOM 18 dev, `@babel/standalone` in-browser JSX compiler). |
| **v1.0 Canonical Modular Build** | `index.html` + `kanban-engine.js` | Current | Extracted pure zero-DOM state engine into `kanban-engine.js`; removed React/Babel/Tailwind CDN dependencies in favor of a self-contained ES module UI with offline-safe gradient fallbacks; preserved `localStorage` schema (`kanban-v1`). |

## Drift & Bug Fixes from `turf/kanban.htm`
1. **Removed Fragile CDN / In-Browser Babel Runtime**: `kanban.htm` loaded React 18 dev builds and `@babel/standalone` from `unpkg.com` inside `<script type="text/babel">`, causing Babel dev warnings, slow startup, offline breakage, and incompatibility with native ES modules. Rebuilt the UI cleanly in `index.html` with `<script type="module">` importing `kanban-engine.js` and self-contained CSS.
2. **Fixed Local Timezone Off-by-One Bug on Due Dates**: `kanban.htm` called `new Date(card.dueDate)` (which parses `YYYY-MM-DD` as UTC midnight, shifting back one day in western timezones before `setHours(0,0,0,0)`). Extracted `parseLocalDate()` and `getDueDateStatus()` to parse local calendar dates accurately.
3. **Fixed Same-Lane Drag-and-Drop Index Bug**: Dragging an earlier card onto the final card in the same lane previously hit `targetIndex >= tLane.cards.length` after splicing and appended after the last card instead of inserting consistently before it. Fixed in `moveCard()` alongside defensive checks for missing lane IDs.
4. **Fixed Missing `dateSettings` on Newly Created Projects**: `createProject()` now initializes `dateSettings: { warningThreshold: 30, dangerThreshold: 0 }`.
5. **Hardened `localStorage` Hydration**: `deserializeState()` / `normalizeState()` safely catch malformed JSON or empty project arrays and fall back to starter defaults instead of crashing on load.
6. **UX Polish**: Card modal now displays the actual lane title (`in list <Lane>`), persists edits on close as well as blur, closes dropdowns on outside click, supports `Escape` to dismiss menus/modals, and provides CSS gradient fallbacks behind preset background images when offline.
