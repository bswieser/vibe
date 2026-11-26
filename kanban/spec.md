# Standalone Kanban Board — Technical Specification (`spec.md`)

## 1. Overview
A multi-project, local-first Kanban board with customizable background wallpapers, inline list and card creation, drag-and-drop card reordering across and within lists, card detail editing (title, description, due date), configurable due-date urgency badges, and `localStorage` persistence.

## 2. Project Layout
```
kanban/
├── index.html                  # Self-contained UI shell, CSS, drag-and-drop & modals
├── kanban-engine.js            # Pure headless state operations, date logic & KanbanStore
├── tests/
│   ├── kanban-engine.test.mjs  # Headless Node.js unit test suite (node:test)
│   └── browser-smoke.mjs       # Automated Chromium CDP smoke test
├── spec.md                     # Technical specification
├── vers.md                     # Version archaeology & drift notes
├── readme.md                   # User manual
└── turf/                       # Archived pre-edit originals (gitignored)
```

## 3. Data Model & Persistence
Stored in `localStorage` under key `kanban-v1`:
```json
{
  "currentProjectId": "proj-1",
  "projects": [
    {
      "id": "proj-1",
      "title": "Product Roadmap",
      "bgUrl": "https://...",
      "dateSettings": { "warningThreshold": 30, "dangerThreshold": 0 },
      "lanes": [
        {
          "id": "lane-1",
          "title": "Backlog",
          "cards": [
            { "id": "card-1", "title": "User authentication", "description": "...", "dueDate": "2026-05-15" }
          ]
        }
      ]
    }
  ]
}
```

## 4. Core Mechanics (`kanban-engine.js`)
- **Projects**: `createProject`, `selectProject`, `updateProject`, `deleteProject` (guards against deleting the final remaining project).
- **Lanes**: `addLane`, `updateLaneTitle`, `deleteLane`.
- **Cards**: `addCard`, `updateCard`, `deleteCard`, `moveCard` (cross-lane and same-lane index-accurate moves), `findCard`.
- **Due Date Rules**: `parseLocalDate` parses `YYYY-MM-DD` as local midnight; `getDueDateStatus` classifies cards as `danger` (`diffDays <= dangerThreshold`), `warning` (`diffDays <= warningThreshold`), `normal`, or `none`.
- **Storage**: `serializeState`, `deserializeState`, `normalizeState`, and `KanbanStore` with pluggable storage adapter.

## 5. Verification
```bash
node --test kanban/tests/kanban-engine.test.mjs
node kanban/tests/browser-smoke.mjs
```
