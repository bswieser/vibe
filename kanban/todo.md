# Kanban Board — TODO & Done-ness Review

- **Status**: `Playable — Needs Safety Fixes & v2 Tool Features`
- **Type**: Tool (Offline Multi-Project Kanban Board)
- **Requirements / Design Spec Needed?**: **YES — Lightweight v2 Tool Scope Spec Needed**
  > Clarify whether Kanban should stay a minimal local-only board (adding only JSON backup/import, delete confirmations, and UX bug fixes) **vs.** expand into a fuller task manager (search/filter bar, color labels/tags, card checklists, lane drag-reordering, and optional file/cloud sync).

## Bugs & Safety Gaps
- [ ] **No backup / JSON Export & Import**: All projects and cards live exclusively in `localStorage['kanban-v1']`—clearing browser storage wipes all boards permanently.
- [ ] **No confirmation on Project or Card deletion**: Deleting a lane prompts `ui.confirmDialog`, but `#settings-delete-btn` and `#card-modal-delete` (`index.html`) delete immediately with zero confirmation or undo.
- [ ] **`Escape` in Card Modal silently discards edits (`index.html`)**: Clicking `X` or the backdrop invokes `closeModal()` (which saves edits), while pressing `Escape` clears `ui.editingCard` without saving.
- [ ] **Hardcoded stale sample date (`kanban-engine.js`)**: Default starter card uses literal `dueDate: '2026-05-15'`, showing permanently overdue instead of a date relative to today.

## Missing Standard Kanban UX
- [ ] Add lane card-count badges, text/overdue search & filter bar, and drag-and-drop lane reordering.
- [ ] Add touch/mobile drag-and-drop fallback (or card Move-to-Lane menu) since HTML5 DnD does not work on mobile browsers.
- [ ] Optionally add card labels/tags and checklists per v2 spec.

## What Already Works
- Zero-CDN offline multi-project Kanban app (`kanban-engine.js` + `index.html`) with immutable state operations, defensive `normalizeState` hydration, timezone-safe due dates with configurable yellow/red warning thresholds, preset wallpapers with offline gradients, inline lane/card creation & rename, and index-accurate drag-and-drop.
