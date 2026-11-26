# Sudoku Master — User Manual (`readme.md`)

## Launching
Run the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/Sudoku/** (or select **Sudoku** from `vibe.htm`).

## Controls & Features
- **Difficulty Selector**: Choose **Easy** (61 clues), **Medium** (41 clues), or **Hard** (21 clues). Changing difficulty starts a fresh puzzle.
- **Selecting Cells**: Click any cell or move the selection with the **Arrow keys**.
- **Entering Numbers**: Press keys `1`–`9` or click the on-screen numpad. Press `Backspace`, `Delete`, `0`, or `⌫` to erase.
- **Show Possibilities (Pencil Marks)**: Toggle the switch above the board to automatically display legal candidate digits inside every empty cell.
- **Buttons**:
  - **New**: Generate a new puzzle at the selected difficulty.
  - **Restart**: Clear your entries and return the current puzzle to its starting state.
  - **Undo**: Step backward through your move history.
  - **Reveal**: Fill the currently selected empty cell with a valid solution digit.
- **Feedback**: Conflicting digits highlight in red; completing a valid grid launches a fireworks celebration.
