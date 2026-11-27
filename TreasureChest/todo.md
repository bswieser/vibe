# Treasure Chest SVG — TODO & Done-ness Review

- **Status**: `Work-in-Progress / Incomplete`
- **Type**: Tool (SVG Geometry & Lid Animation Prototype)
- **Requirements / Design Spec Needed?**: **YES — Formal Product / Feature Spec Required**
  > Currently a 244-line SVG animation study with no clear end-user goal or definition of "done". Define whether TreasureChest should become:
  > 1. **Parametric SVG Asset & Animation Generator**: Single unified chest model, wood/metal/trim color & style presets, treasure contents (coins/gems/glow), open/close/scrub/easing/duration controls, and one-click **Export SVG / CSS Animation / PNG**.
  > 2. **Interactive Loot-Chest Widget / Mini-Game**: Click-to-open chest with spring animation, loot-table reveal, sparkle particles, and Web Audio chime/creak SFX.

## Critical Gaps & Incomplete Features
- [ ] **Sliders disconnected from the animated chest**: `lidScaleSlider` and `boxWallHeightSlider` (`index.html`) only update the middle static `#openChest`; `#animationArea` ignores both sliders and plays hardcoded `ANIM_CONFIG` constants (`chest-engine.js`).
- [ ] **One-way animation only**: `Animate Lid` only animates `0 → 1` over `1000ms`—no close/reverse toggle, pause/timeline scrubber, duration slider, or easing curve picker.
- [ ] **Artwork & geometry defects**:
  - Scaling `#open_chest_lid_scalable_content` around local `y = 0` expands the lid **downward over the chest interior** when `lidScaleSlider > 1.0`.
  - `#animatedChestBase` uses trapezoidal `<path>` bands and a diamond lock plate, inconsistent with `#closedChest` and `#openChest`'s rectangular `<rect>` bands/locks.
  - Chest interior is an empty solid-brown rectangle (`#654321`) with no treasure or lighting detail.
- [ ] **No export or interactive utility loop**: Cannot download the customized SVG/animation or edit colors/contents.

## Polish & Tech Debt
- [ ] Unify closed, open, and animated chest SVG markup into one parametric renderer driven by `chest-engine.js`.
- [ ] Fix lid `transform-origin` / anchor math so lid foreshortening pivots cleanly at the rear hinge without overlapping the chest box.

## What Already Works
- Clean, zero-CDN offline HTML/SVG prototype with pure geometry & interpolation math extracted into `chest-engine.js` and clean `requestAnimationFrame` cancellation on repeated clicks.
