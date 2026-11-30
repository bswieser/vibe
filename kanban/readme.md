# Standalone Kanban Board — User Manual (`readme.md`)

## Launching
Run the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/kanban/** in your browser (or launch **Kanban** from `vibe.htm`).

## Controls & Usage
- **Switch or Create Projects**: Click the current project name in the top bar to switch boards or click **Create New Project**.
- **Search & Due Filter**: Use the top-center search box to filter cards by title/description, or click **Overdue / Due Soon** to focus on urgent cards.
- **CSV Export & JSON Backup**:
  - Click **Export CSV** to download all lists and cards of the active board (including due dates and `createdAt`/`updatedAt` timestamps) as a spreadsheet-ready `.csv` file.
  - Click **Export JSON** / **Import JSON** to back up or restore all boards.
- **Project Settings & Dark Slate Theme**: Click the gear icon (top right) to rename the active project, paste a custom background URL or select one of 6 presets — including the pure-CSS **Dark Slate (Trello)** dark mode preset — adjust **Due Date Color Rules** (yellow warning and red danger day thresholds), or delete the project (when more than one exists).
- **Lists (Lanes)**:
  - Click **Add another list** at the right edge of the board to add a new column.
  - Click any list title to rename it inline (`Enter` to save, `Escape` to cancel).
  - Use the `◀` / `▶` arrows to reorder lists.
  - Click the **clock icon** on any list header to configure **Auto-Hide Old Cards** (toggle hiding inactive cards older than a customizable number of days, default `30`). When cards are hidden, a banner displays `X old hidden` with a one-click **Show all** toggle.
  - Hover over a list header and click the trash icon to delete the list (with confirmation).
- **Cards**:
  - Click **Add a card** at the bottom of any list (`Enter` to add, `Shift+Enter` for newline, `Escape` to cancel).
  - Hover over any card for **Quick Actions**: quick **Edit** (pencil icon) to open the modal or quick **Delete** (trash icon) to delete with confirmation without opening the modal first.
  - Click a card to open the **Card Details** modal to edit its title, description, list, due date, inspect its `Created` / `Updated` timestamps, or delete the card.
  - **Drag & Drop** cards onto another card to insert before it, or onto a list body to append to the bottom of that list.
- **Persistence**: All changes are saved automatically to browser `localStorage` (`kanban-v1`), with automatic backward-compatible migration for cards missing timestamps or lanes missing auto-hide settings.
