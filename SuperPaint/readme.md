# Pixel Genie — SuperPaint Studio

**Pixel Genie** is an offline pixel-art, sprite-animation, and photo-filter studio ported from the classic Windows Phone *Photo Genie* and *Pixel Genie* apps.

## Quick Start

1. Start the local server from the repository root:
   ```powershell
   python server.py
   ```
2. Open your browser to:
   - `http://127.0.0.1:8080/SuperPaint/` (or launch **Pixel Genie** from `http://127.0.0.1:8080/vibe.htm`).

## Drawing Tools & Shortcuts

| Tool | Shortcut | Description |
| --- | :---: | --- |
| **Pencil** | `B` | Crisp pixel-perfect freehand drawing (or smooth strokes when Anti-aliasing is enabled). |
| **Eraser** | `E` | Erases pixels to full transparency (shown over the checkerboard backdrop). |
| **Bucket** | `G` | Fast 4-connected flood fill using the Foreground color. |
| **Line** | `L` | Click and drag to draw straight lines. |
| **Rect** | `R` | Click and drag to draw rectangle outlines (or filled rectangles via **Stroke → Filled Rect / Oval**). |
| **Oval** | `O` | Click and drag to draw pixel-perfect midpoint ellipses or filled ovals. |
| **Select** | `M` | Drag a marching-ants selection box; drag inside the box to move pixels, or use **Edit → Cut / Copy / Paste / Crop to Selection**. |
| **Pick (Eyedropper)** | `I` | Sample any pixel color on the canvas into the Foreground color. |

### Helpful Shortcuts
- `X`: Swap Foreground and Background colors
- `P`: Open the Color Palette manager
- `Ctrl+Z`: Undo (also restores canvas size after Crop, Resize, or Rotate 90°)
- `Ctrl+Y` or `Ctrl+Shift+Z`: Redo
- `Esc`: Clear active selection / close Palette modal
- **Mouse Wheel**: Zoom in/out around cursor
- **Middle-Mouse Drag** or **Alt + Left-Drag**: Pan the viewport

## Right-Panel Tabs

- **Edit**: Cut, Copy, Paste (click canvas to place), Crop to Selection, Clear to BG Color.
- **View**: Toggle Pixel Grid (visible when zoomed to 400%+), Fit Canvas to View.
- **Stroke**: Toggle Anti-aliasing (default off for crisp pixel art), Filled Rect/Oval toggle, Brush/Line Width (1–50 px), Line Style (Solid / Short Dash / Long Dash in AA mode).
- **Effects**: All 25 classic **Photo Genie** filters (Sobel Edge Trace, Weighted Grayscale, Invert, Reverse, RGB Brightness, Contrast, Sepia, Global & Local Threshold, Prewitt/Sobel Edge Detect, Box Blur, Uniform & Local Quantize, Pixelate, Rotate 90° CW, Flip H/V, Edge Darken/Lighten, 8-Direction Emboss, Sketch, Impressionist Paint, Color Distance, Pixel-Swap Noise, and Mosaic). Applies to the active selection if one exists, or the full canvas.
- **Canvas**: Enable **Animation Mode**, Zoom controls, Undo/Redo, and Canvas Width/Height Resize.
- **File**: Load PNG/GIF/JPEG/WebP (or drag-and-drop directly onto the canvas), set export filename, and export as **PNG** or **GIF** (static or multi-frame animated).

## Palette Manager

Click **Palette** (or press `P`) to open the 2–256 color palette studio:
- **Left-click** a swatch to set Foreground color; **Right-click** to set Background color.
- **Double-click** a swatch to edit its color and remap matching pixels on the canvas.
- Check a swatch's corner box to designate it as the **Transparent Key** for PNG/GIF export.
- Use **Get Palette from Canvas** to extract colors from your artwork, or **Apply Palette to Canvas** to quantize your canvas to the active palette.

## Animation Mode & Animated GIFs

1. Open the **Canvas** tab and check **Animation Mode (GIF Frames)**.
2. Use the bottom **Animation Frame Strip** to **+ Frame**, **Duplicate**, or **Delete** frames, and click **Play** to preview the animation live.
3. **Right-click** any frame thumbnail to adjust its frame delay (in ms) or assign a Global vs. Local palette.
4. Loading a multi-frame `.gif` automatically imports all frames into the strip; clicking **File → Export as GIF** exports a genuine multi-frame animated GIF89a with your loop count and per-frame delays.
