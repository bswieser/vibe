# Standalone Kanban Board — User Manual (`readme.md`)

## Launching
Run the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/kanban/** in your browser (or launch **Kanban** from `vibe.htm`).

## Controls & Usage
- **Switch or Create Projects**: Click the current project name in the top bar to switch boards or click **Create New Project**.
- **Project Settings**: Click the gear icon (top right) to rename the active project, paste a custom background URL or select one of 5 preset backgrounds, adjust **Due Date Color Rules** (yellow warning and red danger day thresholds), or delete the project (when more than one exists).
- **Lists (Lanes)**:
  - Click **Add another list** at the right edge of the board to add a new column.
  - Click any list title to rename it inline (`Enter` to save, `Escape` to cancel).
  - Hover over a list header and click the trash icon to delete the list (with confirmation).
- **Cards**:
  - Click **Add a card** at the bottom of any list (`Enter` to add, `Shift+Enter` for newline, `Escape` to cancel).
  - Click a card to open the **Card Details** modal to edit its title, description, or due date, or delete the card.
  - **Drag & Drop** cards onto another card to insert before it, or onto a list body to append to the bottom of that list.
- **Persistence**: All changes are saved automatically to browser `localStorage` (`kanban-v1`).
