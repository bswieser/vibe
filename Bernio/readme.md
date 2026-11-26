# Bernio — SVG Diagram Editor

**Bernio** is an interactive, zero-dependency browser SVG diagramming tool for sketching architecture diagrams, flowcharts, and AI/ML pipelines. It combines direct manipulation on an infinite-feel SVG canvas with live SVG source inspection, smart connected arrows, alignment/distribution tools, grouping, undo/redo, and clean SVG/JSON import & export.

---

## Quick Start

From the workspace root (`D:\Arlene\vibe`), start the local HTTP server:

```powershell
python server.py
```

Then open in your browser:

- **URL**: `http://127.0.0.1:8080/Bernio/` (loads `Bernio/index.html`)

---

## Tools & Keyboard Shortcuts

| Tool / Action | Button | Shortcut | Behavior |
|---|---|---|---|
| **Select** | `Select` | `V` | Click to select, `Shift+Click` for multi-select, drag empty canvas for marquee box, drag shapes/handles to move or resize. |
| **Text** | `Text` | `T` | Click empty canvas to place standalone text, or click any shape/line label to edit it. |
| **Rectangle** | `Rect` | `R` | Click and drag to draw a rounded rectangle. |
| **Circle** | `Circle` | `C` | Click and drag to draw a circle. |
| **Oval** | `Oval` | `E` | Click and drag to draw an ellipse. |
| **Connector Line** | `Line` | `L` | Drag between two shapes (or connection anchor dots) to auto-snap and bind a connector line. |
| **Join / Unjoin** | `Extras → Join / Unjoin` | `J` / `U` | Attach a selected line to a selected shape, or detach connected lines from selected elements. |
| **Group / Ungroup** | `Extras → Group / Ungroup` | `Ctrl+G` / `Ctrl+Shift+G` | Combine 2+ items into a resizable/movable group, or break a group back into individual elements. |
| **Layer Order** | `Extras → Bring Forward / Send Backward` | — | Reorder z-stacking of selected elements. |
| **Undo / Redo** | `Extras → Undo / Redo` | `Ctrl+Z` / `Ctrl+Y` | Step backward or forward through up to 30 canvas states. |
| **Delete** | `Delete` | `Del` / `Backspace` | Delete selected elements (with confirmation). |
| **Clear / Cancel** | — | `Esc` | Close text editor overlay and clear current selection. |

---

## Key Features

### Smart Connectors
- Selecting the **Line** tool reveals blue anchor dots (`top`, `bottom`, `left`, `right`) on every shape.
- Dragging a line from or into a shape snaps it to the nearest edge anchor. Moving or resizing a connected shape automatically updates all attached line endpoints.
- Select a line to reveal **endpoint handles** (re-attach or move ends) and a green **center handle** (translate the whole line).
- **Double-click** any shape, line, or empty canvas area to edit or add text labels inline.

### Styling & View Controls
- **Line/Border & Fill**: Color pickers apply immediately to selected items and set defaults for newly drawn shapes/lines.
- **Style & Arrow**: Choose `Solid`, `Dashed`, or `Dotted` lines and toggle `End` arrowheads (arrowheads automatically match line stroke color).
- **Text Bar**: Appears whenever the Text tool or a labeled element is active — set font family, font size, **Bold**, *Italic*, and text color.
- **Hide Text** & **Zoom**: Toggle label visibility across the diagram or zoom between `20%` and `300%`.

### Alignment & Distribution (`Align ▾`)
- **Align** (2+ elements): `Left`, `Center (Horiz)`, `Right`, `Top`, `Middle (Vert)`, `Bottom`, and **`Align in Circle`** (arranges elements evenly around a ring).
- **Distribute** (3+ elements): `Distribute Horizontally` and `Distribute Vertically` for equal spacing.

### Live SVG Code Inspector
- Select any single element to view its formatted SVG markup in the resizable bottom pane.
- Edit attributes directly and click **Apply SVG Changes** to update the canvas immediately.

### Import, Export & Built-In Examples
- **Export SVG**: Downloads clean, standalone `diagram.svg` with all editor handles stripped.
- **Export JSON**: Downloads `diagram_data.json` preserving full shape/line metadata, connections, groups, and style defaults.
- **Import SVG / Import JSON**: Loads `.svg` or `.json` files onto the canvas as editable Bernio elements.
- **Load Example**: Instantly load any of 6 built-in architecture diagrams:
  1. *Simplified Neural Network*
  2. *Maze Analogy (Hidden Layers)*
  3. *RAG Flow*
  4. *AI Agent Flow*
  5. *MoE Architecture*
  6. *"Thinking Step" Flow*
