// E.O.S.: Earth Orbit Stations — High-Res 1-Bit Monochrome Aerospace Blueprint Renderer
// Faithfully modeled on Appendix F (modules.PNG) at 64x64 architectural units per tile
// with crisp vector ink outlines, MacPaint/Apple IIgs stipple dithering, and subtle status accents.
window.EOS = window.EOS || {};

window.EOS.Sprites = (function () {
  const G = () => window.EOS.Grid;

  // High-contrast monochrome-first palette: crisp white hardware + ultra-subtle phosphor tint for status readability
  const STATUS_COLOR = {
    Active:   '#f2f4fa', // pure blueprint white
    Commerce: '#dcffe4', // monochrome white w/ faint phosphor-green cast
    Research: '#dde6ff', // monochrome white w/ faint electric-ice cast
    Inactive: '#7a8096'  // dimmed low-power slate
  };

  const STATUS_ACCENT = {
    Active:   null,
    Commerce: '#52e078',
    Research: '#7898ff',
    Inactive: '#555b70'
  };

  const BG = '#0b0c12';

  // Cached 1-bit MacPaint-style Bayer / stipple halftone patterns keyed by color + density
  const patternCache = new Map();
  function getStipplePattern(ctx, color, style) {
    const key = `${color}|${style}`;
    if (patternCache.has(key)) return patternCache.get(key);
    const tile = document.createElement('canvas');
    tile.width = 4;
    tile.height = 4;
    const tctx = tile.getContext('2d');
    tctx.fillStyle = BG;
    tctx.fillRect(0, 0, 4, 4);
    tctx.fillStyle = color;

    if (style === 'light') {
      // 25% sparse stipple
      tctx.fillRect(0, 0, 1, 1);
      tctx.fillRect(2, 2, 1, 1);
    } else if (style === 'mid') {
      // 50% crisp 1-bit checkerboard
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          if ((x + y) % 2 === 0) tctx.fillRect(x, y, 1, 1);
        }
      }
    } else if (style === 'dense') {
      // 75% highlight halftone
      tctx.fillStyle = color;
      tctx.fillRect(0, 0, 4, 4);
      tctx.fillStyle = BG;
      tctx.fillRect(1, 1, 1, 1);
      tctx.fillRect(3, 3, 1, 1);
    } else if (style === 'diag') {
      // 45-degree technical blueprint hatch
      for (let i = 0; i < 4; i++) tctx.fillRect(i, (3 - i), 1, 1);
    }
    const pat = ctx.createPattern(tile, 'repeat');
    patternCache.set(key, pat);
    return pat;
  }

  // Draw one module in its unrotated local space (def.footprint.w * S by def.footprint.h * S)
  // Authored on a 64x64 architectural unit grid per tile for razor-sharp high-res detail!
  function drawLocalModule(ctx, def, S, col, isGhost, status) {
    const u = S / 64;
    const lw = Math.max(1, u * 1.35);
    const thin = Math.max(0.75, u * 0.85);
    const patLight = isGhost ? col : getStipplePattern(ctx, col, 'light');
    const patMid = isGhost ? col : getStipplePattern(ctx, col, 'mid');
    const patDense = isGhost ? col : getStipplePattern(ctx, col, 'dense');
    const patDiag = isGhost ? col : getStipplePattern(ctx, col, 'diag');

    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'square';

    const X = (v) => v * u;
    const Y = (v) => v * u;

    // Primitive helpers (all in 64-unit-per-tile coordinates)
    const rect = (x, y, w, h, fill = BG, stroke = true, lineW = lw) => {
      if (fill !== null) {
        ctx.fillStyle = isGhost && fill === BG ? 'rgba(11,12,18,0.35)' : fill;
        ctx.fillRect(X(x), Y(y), X(w), Y(h));
      }
      if (stroke) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lineW;
        ctx.strokeRect(X(x), Y(y), X(w), Y(h));
      }
      ctx.fillStyle = col;
    };

    const rrect = (x, y, w, h, rad, fill = BG, stroke = true, lineW = lw) => {
      const rx = X(x), ry = Y(y), rw = X(w), rh = Y(h), rr = Math.min(X(rad), rw / 2, rh / 2);
      ctx.beginPath();
      ctx.moveTo(rx + rr, ry);
      ctx.lineTo(rx + rw - rr, ry);
      ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rr);
      ctx.lineTo(rx + rw, ry + rh - rr);
      ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rr, ry + rh);
      ctx.lineTo(rx + rr, ry + rh);
      ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rr);
      ctx.lineTo(rx, ry + rr);
      ctx.quadraticCurveTo(rx, ry, rx + rr, ry);
      ctx.closePath();
      if (fill !== null) {
        ctx.fillStyle = isGhost && fill === BG ? 'rgba(11,12,18,0.35)' : fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lineW;
        ctx.stroke();
      }
      ctx.fillStyle = col;
    };

    const line = (x1, y1, x2, y2, lineW = thin) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = lineW;
      ctx.beginPath();
      ctx.moveTo(X(x1), Y(y1));
      ctx.lineTo(X(x2), Y(y2));
      ctx.stroke();
    };

    // High-res geodesic sphere with 1-bit MacPaint terminator shading + lat/lon ribs
    const sphere = (cx, cy, rad, ribStyle = 'geo') => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(X(cx), Y(cy), X(rad), 0, Math.PI * 2);
      ctx.fillStyle = isGhost ? 'rgba(11,12,18,0.35)' : patDense;
      ctx.fill();
      ctx.clip();

      // Lit upper-left highlight crescent
      if (!isGhost) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(X(cx - rad * 0.28), Y(cy - rad * 0.28), X(rad * 0.82), 0, Math.PI * 2);
        ctx.fill();

        // Lower-right 1-bit stipple shadow crescent
        ctx.fillStyle = patMid;
        ctx.beginPath();
        ctx.arc(X(cx + rad * 0.42), Y(cy + rad * 0.44), X(rad * 0.92), 0, Math.PI * 2);
        ctx.fill();

        // Deep rim shadow
        ctx.fillStyle = patLight;
        ctx.beginPath();
        ctx.arc(X(cx + rad * 0.72), Y(cy + rad * 0.72), X(rad * 0.85), 0, Math.PI * 2);
        ctx.fill();
      }

      // Geodesic structural seams
      if (ribStyle === 'geo') {
        ctx.strokeStyle = BG;
        ctx.lineWidth = thin;
        ctx.beginPath();
        ctx.ellipse(X(cx), Y(cy), X(rad * 0.46), X(rad), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(X(cx - rad), Y(cy));
        ctx.lineTo(X(cx + rad), Y(cy));
        ctx.stroke();
      } else if (ribStyle === 'ring') {
        ctx.strokeStyle = BG;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.arc(X(cx), Y(cy), X(rad * 0.56), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Crisp outer hull ink circle
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(X(cx), Y(cy), X(rad), 0, Math.PI * 2);
      ctx.stroke();
    };

    // Pressurized cylinder with top highlight band, bottom 1-bit stipple shadow & panel ribs
    const cylinder = (x, y, w, h, rad = 6, ribs = 3) => {
      rrect(x, y, w, h, rad, col, false);
      if (!isGhost) {
        // Upper bright specular stripe + lower stipple terminator
        ctx.save();
        ctx.beginPath();
        const rx = X(x), ry = Y(y), rw = X(w), rh = Y(h), rr = Math.min(X(rad), rw / 2, rh / 2);
        ctx.moveTo(rx + rr, ry); ctx.lineTo(rx + rw - rr, ry); ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rr);
        ctx.lineTo(rx + rw, ry + rh - rr); ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rr, ry + rh);
        ctx.lineTo(rx + rr, ry + rh); ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rr);
        ctx.lineTo(rx, ry + rr); ctx.quadraticCurveTo(rx, ry, rx + rr, ry); ctx.closePath();
        ctx.clip();

        ctx.fillStyle = patDense;
        ctx.fillRect(X(x), Y(y + h * 0.42), X(w), Y(h * 0.3));
        ctx.fillStyle = patMid;
        ctx.fillRect(X(x), Y(y + h * 0.68), X(w), Y(h * 0.22));
        ctx.fillStyle = patLight;
        ctx.fillRect(X(x), Y(y + h * 0.86), X(w), Y(h * 0.16));
        ctx.restore();
      }
      // Hull seam ribs
      if (ribs > 0) {
        ctx.strokeStyle = BG;
        ctx.lineWidth = thin;
        for (let i = 1; i <= ribs; i++) {
          const rx = x + (w * i) / (ribs + 1);
          ctx.beginPath();
          ctx.moveTo(X(rx), Y(y + 1.5));
          ctx.lineTo(X(rx), Y(y + h - 1.5));
          ctx.stroke();
        }
      }
      rrect(x, y, w, h, rad, null, true, lw);
    };

    // Flanged airlock docking collar at a specific port edge
    const collar = (cx, cy, dir) => {
      if (dir === 'W') {
        rect(cx, cy - 8, 9, 16, patMid, true, thin);
        rect(cx, cy - 10, 3.5, 20, col, true, thin);
        line(cx + 5.5, cy - 8, cx + 5.5, cy + 8, thin);
      } else if (dir === 'E') {
        rect(cx - 9, cy - 8, 9, 16, patMid, true, thin);
        rect(cx - 3.5, cy - 10, 3.5, 20, col, true, thin);
        line(cx - 5.5, cy - 8, cx - 5.5, cy + 8, thin);
      } else if (dir === 'N') {
        rect(cx - 8, cy, 16, 9, patMid, true, thin);
        rect(cx - 10, cy, 20, 3.5, col, true, thin);
        line(cx - 8, cy + 5.5, cx + 8, cy + 5.5, thin);
      } else if (dir === 'S') {
        rect(cx - 8, cy - 9, 16, 9, patMid, true, thin);
        rect(cx - 10, cy - 3.5, 20, 3.5, col, true, thin);
        line(cx - 8, cy - 5.5, cx + 8, cy - 5.5, thin);
      }
    };

    // High-res photovoltaic solar array with razor-sharp cell grid & structural spines
    const solarPanel = (x, y, w, h, cols = 6, rows = 4, horizontalBoom = true) => {
      rrect(x, y, w, h, 2, BG, true, lw);
      ctx.strokeStyle = col;
      ctx.lineWidth = thin * 0.85;
      for (let i = 1; i < cols; i++) {
        const gx = x + (w * i) / cols;
        ctx.beginPath(); ctx.moveTo(X(gx), Y(y)); ctx.lineTo(X(gx), Y(y + h)); ctx.stroke();
      }
      for (let j = 1; j < rows; j++) {
        const gy = y + (h * j) / rows;
        ctx.beginPath(); ctx.moveTo(X(x), Y(gy)); ctx.lineTo(X(x + w), Y(gy)); ctx.stroke();
      }
      // Subtle diagonal shimmer on alternating cells
      if (!isGhost) {
        ctx.fillStyle = patLight;
        ctx.fillRect(X(x + 1), Y(y + 1), X(w - 2), Y(h - 2));
        // Re-stroke grid cleanly on top
        ctx.strokeStyle = col;
        ctx.lineWidth = thin * 0.9;
        for (let i = 1; i < cols; i++) {
          const gx = x + (w * i) / cols;
          ctx.beginPath(); ctx.moveTo(X(gx), Y(y)); ctx.lineTo(X(gx), Y(y + h)); ctx.stroke();
        }
        for (let j = 1; j < rows; j++) {
          const gy = y + (h * j) / rows;
          ctx.beginPath(); ctx.moveTo(X(x), Y(gy)); ctx.lineTo(X(x + w), Y(gy)); ctx.stroke();
        }
      }
      if (horizontalBoom) {
        rect(x, y + h / 2 - 1.5, w, 3, col, false);
      } else {
        rect(x + w / 2 - 1.5, y, 3, h, col, false);
      }
      rrect(x, y, w, h, 2, null, true, lw);
    };

    // Crisp recessed porthole window
    const porthole = (cx, cy, r = 3.2) => {
      ctx.fillStyle = BG;
      ctx.beginPath(); ctx.arc(X(cx), Y(cy), X(r), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = thin;
      ctx.stroke();
      // Tiny specular glint dot
      ctx.fillStyle = col;
      ctx.fillRect(X(cx - r * 0.45), Y(cy - r * 0.45), X(1.2), Y(1.2));
    };

    // High-res stencil label badge (authentic Appendix F markings: Ch, ph, al, W, a, USA, TOMUS)
    const stencil = (txt, cx, cy, size = 13, inverted = true) => {
      ctx.save();
      ctx.font = `bold ${Math.max(8, Math.round(size * u))}px 'Courier New', monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = inverted && !isGhost ? BG : col;
      ctx.fillText(txt, X(cx), Y(cy));
      ctx.restore();
    };

    // ======================== ALL 28+ APPENDIX F MODULE BLUEPRINTS ========================
    switch (def.id) {
      case 'command': {
        // 2x1: Left faceted geodesic command sphere (W, N, S ports) + right bridge nacelle (E port)
        collar(0, 32, 'W');
        collar(32, 0, 'N');
        collar(32, 64, 'S');
        collar(128, 32, 'E');
        // Right command bridge fuselage with observation cupola
        cylinder(52, 16, 68, 32, 8, 2);
        // Sculpted upper cockpit visor bay
        rrect(68, 21, 32, 13, 4, BG, true, thin);
        rect(72, 24, 7, 7, col, false);
        rect(82, 24, 7, 7, col, false);
        rect(92, 24, 5, 7, patMid, false);
        // External attitude thruster pods
        rect(58, 11, 10, 5, col, true, thin);
        rect(58, 48, 10, 5, col, true, thin);
        // Main left geodesic command hub sphere
        sphere(32, 32, 23, 'geo');
        // Central airlock cupola hatch
        porthole(32, 32, 6.5);
        break;
      }

      case 'logistics': {
        // 2x1: W collar + ribbed rectangular supply cargo bay + right stippled sphere tank
        collar(0, 32, 'W');
        cylinder(9, 13, 56, 38, 4, 4);
        // Recessed cargo bay door frame & tie-down straps
        rrect(17, 19, 38, 26, 2, BG, true, thin);
        rect(22, 23, 28, 18, patLight, true, thin);
        line(36, 23, 36, 41, lw);
        line(22, 32, 50, 32, thin);
        // Coupler neck to right storage sphere
        rect(64, 21, 10, 22, patMid, true, thin);
        sphere(96, 32, 23, 'geo');
        porthole(92, 27, 4.5);
        break;
      }

      case 'station_power': {
        // 2x1: W collar + gimbal yoke + large fine-grid photovoltaic solar wing
        collar(0, 32, 'W');
        rect(9, 24, 16, 16, patDense, true, lw);
        rect(13, 28, 8, 8, BG, true, thin);
        // Boom struts
        rect(25, 29, 12, 6, col, true, thin);
        line(23, 24, 38, 11, lw);
        line(23, 40, 38, 53, lw);
        // Huge high-res solar wing
        solarPanel(37, 8, 84, 48, 10, 6, true);
        break;
      }

      case 'life_a': {
        // 1x1: Compact stippled geodesic habitation pod with W & E airlocks + "a" stencil
        collar(0, 32, 'W');
        collar(64, 32, 'E');
        sphere(32, 32, 23, 'geo');
        rrect(21, 21, 22, 22, 6, col, true, thin);
        stencil('a', 32, 33, 18, true);
        porthole(21, 18, 2.8);
        porthole(43, 46, 2.8);
        break;
      }

      case 'life_b': {
        // 2x1: Double-length cylindrical crew habitat with W & E airlocks, thermal ribs & portholes
        collar(0, 32, 'W');
        collar(128, 32, 'E');
        cylinder(9, 12, 110, 40, 12, 5);
        // Side observation gallery & crew windows
        rrect(24, 21, 80, 22, 5, BG, true, thin);
        for (let i = 0; i < 4; i++) {
          const wx = 34 + i * 20;
          rrect(wx - 6, 25, 12, 14, 3, patDense, true, thin);
          rect(wx - 3, 28, 6, 8, BG, false);
        }
        // External handrails along top & bottom
        line(22, 9, 106, 9, thin);
        line(22, 55, 106, 55, thin);
        break;
      }

      case 'life_lh2': {
        // 3x1: Huge converted Space Shuttle External Tank with intertank ring, hatches & windows
        collar(0, 32, 'W');
        // Forward docking adapter & ribbed intertank collar
        cylinder(9, 18, 22, 28, 3, 2);
        // Massive converted LH2 hull
        cylinder(30, 8, 154, 48, 14, 7);
        // Intertank structural flange & pressure bulkheads
        rect(48, 8, 10, 48, patMid, true, thin);
        // Recessed crew deck viewports & airlock hatches
        rrect(68, 18, 34, 28, 4, BG, true, thin);
        stencil('LH2', 85, 32, 14, false);
        for (let i = 0; i < 4; i++) {
          porthole(116 + i * 16, 24, 4.2);
          porthole(116 + i * 16, 40, 4.2);
        }
        // External cryogenic feed line running along top spine
        line(36, 5, 174, 5, lw);
        break;
      }

      case 'galley_gym': {
        // 2x1: W collar + galley drum + twin exercise/radiator bays on right (Appendix F)
        collar(0, 32, 'W');
        cylinder(9, 10, 48, 44, 6, 3);
        rrect(17, 17, 32, 30, 3, BG, true, thin);
        // Galley interior window grid
        for (let gy = 21; gy <= 39; gy += 6) line(20, gy, 46, gy, thin);
        for (let gx = 24; gx <= 42; gx += 6) line(gx, 19, gx, 45, thin);
        // Twin side-by-side gym/centrifuge bays on right
        rect(57, 25, 10, 14, patMid, true, thin);
        rrect(66, 9, 55, 20, 3, BG, true, lw);
        rrect(66, 35, 55, 20, 3, BG, true, lw);
        for (let rx = 74; rx < 118; rx += 8) {
          rect(rx, 12, 4, 14, patDense, true, thin);
          rect(rx, 38, 4, 14, patDense, true, thin);
        }
        line(66, 19, 121, 19, thin);
        line(66, 45, 121, 45, thin);
        break;
      }

      case 'short_connector': {
        // 1x1: Octagonal 4-way bolted docking hub (N, S, E, W)
        collar(0, 32, 'W');
        collar(64, 32, 'E');
        collar(32, 0, 'N');
        collar(32, 64, 'S');
        // Central octagonal core
        ctx.beginPath();
        const pts = [[20, 9], [44, 9], [55, 20], [55, 44], [44, 55], [20, 55], [9, 44], [9, 20]];
        pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(X(px), Y(py)) : ctx.lineTo(X(px), Y(py))));
        ctx.closePath();
        ctx.fillStyle = isGhost ? 'rgba(11,12,18,0.35)' : patDense;
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.stroke();
        // Cross pressurized ribs & center circular hatch
        line(13, 32, 51, 32, thin);
        line(32, 13, 32, 51, thin);
        porthole(32, 32, 9);
        porthole(32, 32, 4);
        break;
      }

      case 'long_connector': {
        // 2x1: Double 6-port structural truss spine (W, N, S on left; E, N, S on right)
        collar(0, 32, 'W');
        collar(32, 0, 'N');
        collar(32, 64, 'S');
        collar(128, 32, 'E');
        collar(96, 0, 'N');
        collar(96, 64, 'S');
        // Central connecting truss corridor with X-bracing
        rect(48, 20, 32, 24, BG, true, lw);
        rect(48, 25, 32, 14, patMid, true, thin);
        line(48, 20, 64, 44, thin);
        line(64, 20, 48, 44, thin);
        line(64, 20, 80, 44, thin);
        line(80, 20, 64, 44, thin);
        // Twin octagonal nodes
        [32, 96].forEach(cx => {
          rrect(cx - 20, 10, 40, 44, 8, patDense, true, lw);
          porthole(cx, 32, 8.5);
        });
        break;
      }

      case 'solar_collector': {
        // 4x2: Giant Appendix F Solar Collector — lower-left hub (W port), upper-left thermal dish, massive 3-tile wing!
        collar(0, 96, 'W');
        // Lower-left power control module
        cylinder(9, 74, 48, 44, 6, 2);
        rrect(17, 83, 30, 26, 3, BG, true, thin);
        rect(22, 88, 20, 16, patMid, true, thin);
        // Vertical conduit up to circular thermal collector dish
        rect(27, 52, 10, 22, patMid, true, thin);
        sphere(32, 30, 22, 'ring');
        porthole(32, 30, 6);
        // Heavy boom connecting to giant photovoltaic array
        rect(57, 89, 16, 14, col, true, thin);
        line(54, 78, 74, 24, lw);
        line(54, 114, 74, 116, lw);
        // Massive stepped multi-panel solar array (matching Appendix F stepped top-right wing!)
        solarPanel(73, 14, 108, 104, 14, 10, true);
        solarPanel(181, 32, 66, 86, 8, 8, true);
        // Top antenna masts on outer bay
        line(196, 10, 196, 32, thin);
        line(218, 16, 218, 32, thin);
        line(238, 20, 238, 32, thin);
        break;
      }

      case 'energy_platform': {
        // 2x2 L-shape (mask [[1,0],[1,1]]): top-left solar sail + bottom-left hub (W port) + bottom-right transmitter deck
        collar(0, 96, 'W');
        // Top-left vertical photovoltaic sail
        solarPanel(10, 6, 44, 52, 6, 8, false);
        rect(28, 58, 8, 16, col, true, thin);
        // Bottom-left power transformer core
        cylinder(9, 72, 50, 48, 8, 2);
        sphere(34, 96, 15, 'geo');
        // Bottom-right beaming platform & capacitor towers
        rect(59, 86, 62, 30, patMid, true, lw);
        rect(63, 92, 54, 18, BG, true, thin);
        for (let bx = 70; bx <= 110; bx += 14) {
          rect(bx - 4, 74, 8, 16, patDense, true, thin);
          ctx.beginPath(); ctx.arc(X(bx), Y(72), X(4.5), Math.PI, 0); ctx.stroke();
        }
        break;
      }

      case 'chemical_lab': {
        // 2x1: W port + left "Ch" pressurized dome + right bank of 4 chemical reactor towers (Appendix F)
        collar(0, 32, 'W');
        cylinder(9, 10, 44, 44, 8, 1);
        rrect(15, 16, 32, 32, 5, col, true, thin);
        stencil('Ch', 31, 33, 17, true);
        // Right horizontal base & 4 vertical chemical distillation columns
        rect(53, 44, 68, 12, patMid, true, lw);
        rect(53, 10, 68, 34, BG, true, lw);
        for (let i = 0; i < 4; i++) {
          const tx = 58 + i * 16;
          cylinder(tx, 13, 12, 30, 4, 0);
          line(tx + 6, 8, tx + 6, 13, thin);
        }
        line(56, 8, 118, 8, thin);
        break;
      }

      case 'computer_lab': {
        // 2x2: Left vertical spine (N, W, S ports) + circular cooling drum + 2 stacked right mainframe bays
        collar(32, 0, 'N');
        collar(0, 96, 'W');
        collar(32, 128, 'S');
        // Left spine pressurized corridor
        cylinder(12, 9, 40, 110, 6, 4);
        sphere(32, 36, 15, 'ring');
        porthole(32, 36, 5);
        rrect(20, 66, 24, 44, 3, BG, true, thin);
        for (let y = 72; y <= 104; y += 6) line(24, y, 40, y, thin);
        // Two stacked supercomputer mainframe banks on right
        [14, 72].forEach(by => {
          rect(52, by + 16, 10, 12, col, true, thin);
          rrect(61, by, 60, 44, 4, patLight, true, lw);
          // 3 horizontal server blade drawers per mainframe
          for (let row = 0; row < 3; row++) {
            const ry = by + 5 + row * 12;
            rect(66, ry, 50, 9, BG, true, thin);
            for (let bx = 70; bx < 112; bx += 6) {
              rect(bx, ry + 2.5, 3, 4, col, false);
            }
          }
        });
        break;
      }

      case 'communications': {
        // 1x1: W port + transponder pod + iconic long diagonal dipole cross-boom antenna (Appendix F)
        collar(0, 32, 'W');
        cylinder(9, 18, 36, 30, 6, 2);
        porthole(27, 33, 6.5);
        // Iconic sweeping diagonal dipole boom across the tile
        line(6, 6, 58, 58, lw * 1.3);
        // Cross elements along dipole boom
        for (let d = 12; d <= 52; d += 10) {
          line(d - 5, d + 5, d + 5, d - 5, thin);
        }
        // Small upper-right feed dish
        ctx.beginPath();
        ctx.arc(X(47), Y(17), X(10), Math.PI * 0.65, Math.PI * 1.85);
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.stroke();
        line(38, 25, 50, 13, thin);
        break;
      }

      case 'deep_space_relay': {
        // 2x2: Lower transceiver hull (W port) + support tripod + huge iconic oval woven wire-mesh parabolic dish!
        collar(0, 96, 'W');
        cylinder(9, 76, 106, 42, 8, 3);
        rrect(22, 84, 34, 24, 3, BG, true, thin);
        for (let gx = 28; gx <= 50; gx += 6) line(gx, 86, gx, 106, thin);
        porthole(88, 96, 8);
        // Support tripod legs to parabolic dish
        line(46, 76, 58, 54, lw);
        line(82, 76, 70, 54, lw);
        rect(60, 54, 8, 22, patMid, true, thin);
        // Huge oval woven wire-mesh dish spanning top half
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(X(64), Y(32), X(54), Y(26), 0, 0, Math.PI * 2);
        ctx.fillStyle = isGhost ? 'rgba(11,12,18,0.35)' : BG;
        ctx.fill();
        ctx.clip();
        // Fine parabolic longitude & latitude wire mesh
        ctx.strokeStyle = col;
        ctx.lineWidth = thin;
        for (let rx = 10; rx <= 118; rx += 8) {
          ctx.beginPath(); ctx.moveTo(X(rx), Y(4)); ctx.lineTo(X(rx), Y(60)); ctx.stroke();
        }
        for (let ry = 10; ry <= 54; ry += 7) {
          ctx.beginPath(); ctx.moveTo(X(8), Y(ry)); ctx.lineTo(X(120), Y(ry)); ctx.stroke();
        }
        // Concentric dish rings
        ctx.beginPath(); ctx.ellipse(X(64), Y(32), X(34), Y(16), 0, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(X(64), Y(32), X(14), Y(7), 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        // Outer dish rim + feed horn spike
        ctx.strokeStyle = col;
        ctx.lineWidth = lw * 1.2;
        ctx.beginPath(); ctx.ellipse(X(64), Y(32), X(54), Y(26), 0, 0, Math.PI * 2); ctx.stroke();
        porthole(64, 32, 4);
        break;
      }

      case 'space_telescope': {
        // 2x2: Bottom pass-through twin-sphere base (W & E ports) + gimbal pylon + large upper optical telescope tube!
        collar(0, 96, 'W');
        collar(128, 96, 'E');
        cylinder(9, 82, 110, 28, 6, 2);
        sphere(36, 96, 21, 'geo');
        sphere(92, 96, 21, 'geo');
        // Gimbal elevation yoke
        rect(46, 52, 14, 28, patMid, true, lw);
        line(46, 72, 60, 56, thin);
        // Huge Hubble-style upper optical barrel
        cylinder(12, 10, 96, 40, 6, 4);
        // Open front aperture sunshade hood on right
        ctx.beginPath();
        ctx.moveTo(X(106), Y(10)); ctx.lineTo(X(122), Y(6));
        ctx.lineTo(X(122), Y(54)); ctx.lineTo(X(106), Y(50));
        ctx.closePath();
        ctx.fillStyle = BG; ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke();
        line(114, 8, 114, 52, thin);
        // Finder scope on top
        cylinder(26, 3, 36, 8, 2, 1);
        break;
      }

      case 'weather_center': {
        // 1x1: W port + ribbed atmospheric sensor drum + micro-dish + "W" stencil
        collar(0, 32, 'W');
        cylinder(9, 10, 46, 44, 6, 2);
        // Side cooling louvers
        for (let y = 14; y <= 50; y += 6) line(47, y, 54, y, thin);
        rrect(15, 16, 30, 32, 4, col, true, thin);
        stencil('W', 30, 33, 18, true);
        // Top meteorological sensor whip
        line(32, 3, 32, 10, lw);
        line(24, 5, 40, 5, thin);
        break;
      }

      case 'resource_platform': {
        // 2x1: W port + left instrumentation sphere + long sensor bar with 4 Earth-facing optical pods
        collar(0, 32, 'W');
        sphere(27, 30, 18, 'geo');
        // Horizontal truss bar
        rect(44, 18, 76, 18, patDense, true, lw);
        rect(48, 22, 68, 10, BG, true, thin);
        // 4 downward-pointing multi-spectral Earth scanner pods
        for (let i = 0; i < 4; i++) {
          const sx = 54 + i * 18;
          rect(sx - 5, 36, 10, 16, patMid, true, thin);
          ctx.beginPath();
          ctx.arc(X(sx), Y(53), X(5), 0, Math.PI);
          ctx.fillStyle = col; ctx.fill();
        }
        break;
      }

      case 'forestry_lab': {
        // 1x1: W port + compact optical canopy survey module with twin lens domes & sensor fin
        collar(0, 32, 'W');
        cylinder(9, 12, 46, 40, 5, 2);
        rrect(16, 18, 32, 28, 3, BG, true, thin);
        // Twin optical sensor lenses
        porthole(25, 28, 6);
        porthole(39, 36, 6);
        // Spectral calibration antenna
        line(46, 6, 54, 14, lw);
        line(46, 58, 54, 50, lw);
        break;
      }

      case 'agriculture_lab': {
        // 3x2: Left bio-control spine (W port + mini solar) + 4 iconic rounded-stadium greenhouse domes (Appendix F!)
        collar(0, 96, 'W');
        // Left spine + mini solar array on top-left
        solarPanel(10, 8, 36, 32, 5, 4, true);
        cylinder(10, 44, 36, 76, 5, 3);
        porthole(28, 62, 6);
        rrect(17, 78, 22, 32, 2, BG, true, thin);
        for (let y = 84; y <= 106; y += 6) line(20, y, 36, y, thin);
        // Central connecting manifold
        rect(46, 56, 10, 16, col, true, thin);
        // 4 large iconic stadium-rounded hydroponic greenhouse domes (2x2 grid)
        const domes = [[56, 8], [122, 8], [56, 66], [122, 66]];
        for (const [dx, dy] of domes) {
          rrect(dx, dy, 62, 54, 18, patLight, true, lw);
          rrect(dx + 6, dy + 6, 50, 42, 13, BG, true, thin);
          // Curved botanical skylight ribs & hydroponic beds
          line(dx + 12, dy + 27, dx + 50, dy + 27, lw);
          for (let rx = dx + 18; rx <= dx + 44; rx += 9) {
            line(rx, dy + 8, rx, dy + 46, thin);
          }
          // Bright stippled crop rows inside dome
          rect(dx + 14, dy + 15, 34, 7, patDense, false);
          rect(dx + 14, dy + 32, 34, 7, patDense, false);
        }
        break;
      }

      case 'biology_lab': {
        // 2x1: W & E pass-through ports + twin bio-centrifuge incubator bays (Appendix F)
        collar(0, 32, 'W');
        collar(128, 32, 'E');
        cylinder(9, 10, 110, 44, 6, 1);
        // Left & right twin specimen/incubator bay panels
        [20, 68].forEach(bx => {
          rrect(bx, 15, 42, 34, 3, BG, true, thin);
          for (let r = 0; r < 3; r++) {
            rect(bx + 4, 19 + r * 10, 34, 7, patMid, true, thin);
            line(bx + 15, 19 + r * 10, bx + 15, 26 + r * 10, thin);
            line(bx + 27, 19 + r * 10, bx + 27, 26 + r * 10, thin);
          }
        });
        break;
      }

      case 'pharmaceutic_lab': {
        // 2x1: N & S ports on left "ph" synthesis pod + twin overlapping spheres on right (Appendix F!)
        collar(32, 0, 'N');
        collar(32, 64, 'S');
        cylinder(10, 9, 44, 46, 8, 1);
        rrect(16, 16, 32, 32, 5, col, true, thin);
        stencil('ph', 32, 33, 17, true);
        // Pipe manifold into twin overlapping electrophoresis spheres
        rect(54, 24, 14, 16, patMid, true, thin);
        sphere(80, 26, 17, 'geo');
        sphere(104, 38, 18, 'geo');
        porthole(104, 38, 4.5);
        break;
      }

      case 'shuttle_port': {
        // 3x3 SHOWSTOPPER: Pressurized docking terminal (W port) + Space Tug + Full-Detail NASA Space Shuttle Orbiter!
        collar(0, 160, 'W');
        // Bottom-left docking terminal building
        cylinder(9, 126, 56, 56, 8, 2);
        rrect(18, 136, 38, 36, 4, BG, true, thin);
        porthole(30, 154, 7);
        rect(41, 142, 10, 24, patMid, true, thin);
        // Mini docked utility tug at bottom-center
        cylinder(68, 148, 52, 26, 6, 2);
        porthole(106, 161, 5);
        rect(120, 153, 8, 16, col, true, thin);
        // Pressurized docking tunnel leading UP into Shuttle mid-deck airlock
        rect(28, 90, 18, 38, patMid, true, lw);
        for (let ty = 96; ty <= 122; ty += 6) line(28, ty, 46, ty, thin);

        // === FULL-DETAIL NASA SPACE SHUTTLE ORBITER (pointing West, matching Appendix F!) ===
        // Swept double-delta wings (upper & lower)
        ctx.beginPath();
        ctx.moveTo(X(56), Y(54));
        ctx.lineTo(X(140), Y(10));
        ctx.lineTo(X(174), Y(10));
        ctx.lineTo(X(170), Y(54));
        ctx.closePath();
        ctx.fillStyle = isGhost ? 'rgba(11,12,18,0.35)' : col;
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(X(56), Y(94));
        ctx.lineTo(X(140), Y(138));
        ctx.lineTo(X(174), Y(138));
        ctx.lineTo(X(170), Y(94));
        ctx.closePath();
        ctx.fillStyle = isGhost ? 'rgba(11,12,18,0.35)' : col;
        ctx.fill();
        ctx.stroke();

        // Dark thermal tile leading edge + wing elevons + "USA" marking on upper wing
        if (!isGhost) {
          ctx.fillStyle = BG;
          ctx.beginPath();
          ctx.moveTo(X(62), Y(54)); ctx.lineTo(X(142), Y(14)); ctx.lineTo(X(148), Y(18)); ctx.lineTo(X(74), Y(54));
          ctx.closePath(); ctx.fill();
          ctx.beginPath();
          ctx.moveTo(X(62), Y(94)); ctx.lineTo(X(142), Y(134)); ctx.lineTo(X(148), Y(130)); ctx.lineTo(X(74), Y(94));
          ctx.closePath(); ctx.fill();
          // Wing elevon seam lines
          ctx.strokeStyle = BG; ctx.lineWidth = lw;
          ctx.beginPath(); ctx.moveTo(X(158), Y(11)); ctx.lineTo(X(156), Y(54)); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(X(158), Y(137)); ctx.lineTo(X(156), Y(94)); ctx.stroke();
        }
        // Vertical "USA" wing stencil
        ctx.save();
        ctx.translate(X(144), Y(35));
        ctx.rotate(-Math.PI / 2);
        ctx.font = `bold ${Math.max(8, Math.round(13 * u))}px 'Courier New', monospace`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = isGhost ? col : BG;
        ctx.fillText('USA', 0, 0);
        ctx.restore();

        // Orbiter fuselage body (tapered nose at left x=12, aft engine bulkhead at x=174)
        ctx.beginPath();
        ctx.moveTo(X(14), Y(74));
        ctx.quadraticCurveTo(X(18), Y(54), X(48), Y(52));
        ctx.lineTo(X(172), Y(52));
        ctx.lineTo(X(172), Y(96));
        ctx.lineTo(X(48), Y(96));
        ctx.quadraticCurveTo(X(18), Y(94), X(14), Y(74));
        ctx.closePath();
        ctx.fillStyle = isGhost ? 'rgba(11,12,18,0.35)' : patDense;
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = lw * 1.1;
        ctx.stroke();

        // Black RCC nose cap & cockpit wraparound windows
        if (!isGhost) {
          ctx.fillStyle = BG;
          ctx.beginPath(); ctx.arc(X(19), Y(74), X(6), Math.PI * 0.55, Math.PI * 1.45); ctx.fill();
          // Cockpit windshield panes
          rrect(32, 62, 12, 24, 3, BG, true, thin);
          line(38, 63, 38, 85, thin);
        }
        // Open ribbed Payload Bay Doors along mid-fuselage
        rrect(54, 57, 94, 34, 3, BG, true, lw);
        line(54, 74, 148, 74, lw);
        for (let px = 70; px < 146; px += 16) line(px, 57, px, 91, thin);

        // Twin OMS thruster pods + vertical tail fin + 3 SSME main engine bells
        rrect(152, 52, 22, 13, 4, col, true, thin);
        rrect(152, 83, 22, 13, 4, col, true, thin);
        rrect(156, 68, 24, 12, 2, BG, true, lw); // dorsal tail fin viewed from above
        [62, 74, 86].forEach(ny => {
          ctx.beginPath();
          ctx.moveTo(X(172), Y(ny - 4)); ctx.lineTo(X(184), Y(ny - 6));
          ctx.lineTo(X(184), Y(ny + 6)); ctx.lineTo(X(172), Y(ny + 4));
          ctx.closePath();
          ctx.fillStyle = patMid; ctx.fill();
          ctx.strokeStyle = col; ctx.lineWidth = thin; ctx.stroke();
        });
        break;
      }

      case 'space_tug': {
        // 2x1: W collar + armored orbital transfer tug with cockpit canopy, fuel drum & RCS thrusters
        collar(0, 32, 'W');
        cylinder(9, 14, 48, 36, 8, 2);
        rrect(18, 20, 26, 24, 4, BG, true, thin);
        porthole(31, 32, 6);
        // Propellant body & aft engine shroud
        cylinder(56, 18, 48, 28, 4, 3);
        rect(104, 12, 14, 40, patMid, true, lw);
        // Twin aft maneuvering nozzles
        [22, 42].forEach(ny => {
          ctx.beginPath();
          ctx.moveTo(X(118), Y(ny - 5)); ctx.lineTo(X(126), Y(ny - 8));
          ctx.lineTo(X(126), Y(ny + 8)); ctx.lineTo(X(118), Y(ny + 5));
          ctx.closePath();
          ctx.fillStyle = col; ctx.fill();
        });
        break;
      }

      case 'space_alloys_lab': {
        // 2x2: N, W, E ports + bottom-left "al" foundry + upper-right vacuum smelting sphere + cooling fins
        collar(32, 0, 'N');
        collar(0, 96, 'W');
        collar(128, 96, 'E');
        // Vertical spine & lower furnace hall
        cylinder(12, 9, 40, 110, 6, 3);
        rrect(16, 78, 32, 34, 4, col, true, thin);
        stencil('al', 32, 96, 17, true);
        // Bottom-right ingot processing bay
        cylinder(52, 76, 68, 40, 5, 3);
        rrect(62, 84, 48, 24, 2, BG, true, thin);
        for (let gx = 70; gx <= 104; gx += 8) rect(gx, 88, 4, 16, patMid, false);
        // Upper-right vacuum smelting sphere crucible
        rect(52, 32, 16, 14, patMid, true, thin);
        sphere(92, 38, 25, 'geo');
        porthole(92, 38, 7);
        break;
      }

      case 'fabrication_lab': {
        // 2x2: Bottom W & E pass-through factory hall + twin truss gantries + upper ribbed radiator/fab bay
        collar(0, 96, 'W');
        collar(128, 96, 'E');
        cylinder(9, 72, 110, 48, 6, 4);
        // Twin arched assembly bay hatches along lower hall
        [34, 94].forEach(bx => {
          rrect(bx - 16, 80, 32, 32, 6, BG, true, thin);
          rect(bx - 10, 86, 20, 20, patMid, true, thin);
          line(bx, 86, bx, 106, thin);
        });
        // Twin vertical truss gantries connecting to upper fabrication frame
        [36, 92].forEach(gx => {
          rect(gx - 7, 50, 14, 22, BG, true, lw);
          line(gx - 7, 50, gx + 7, 72, thin);
          line(gx + 7, 50, gx - 7, 72, thin);
        });
        // Massive upper ribbed fabrication/radiator wing
        solarPanel(14, 8, 100, 42, 12, 4, true);
        break;
      }

      case 'building_platform': {
        // 2x2 L-shape (mask [[1,0],[1,1]]): top-left articulated lattice crane + bottom-left hub (W) + bottom-right gantry deck
        collar(0, 96, 'W');
        // Top-left lattice crane tower & mini solar fin
        rect(14, 8, 22, 60, BG, true, lw);
        for (let y = 10; y < 62; y += 12) {
          line(14, y, 36, y + 12, thin);
          line(36, y, 14, y + 12, thin);
          line(14, y, 36, y, thin);
        }
        solarPanel(38, 14, 18, 36, 3, 6, false);
        // Bottom-left control sphere hub
        cylinder(9, 70, 50, 50, 8, 2);
        sphere(34, 95, 19, 'geo');
        // Bottom-right structural assembly platform & robotic crane arm
        rect(59, 86, 62, 28, patMid, true, lw);
        rect(63, 91, 54, 18, BG, true, thin);
        for (let x = 68; x <= 110; x += 10) line(x, 91, x + 6, 109, thin);
        // Robotic manipulator arm above bed
        line(64, 86, 82, 70, lw);
        line(82, 70, 104, 78, lw);
        porthole(82, 70, 3.2);
        break;
      }

      case 'propulsion_unit': {
        // 2x3: Iconic heavy interplanetary booster (Appendix F) — W port, 5 stippled LOX spheres, ribbed thrust core, triple nozzles!
        collar(0, 96, 'W');
        // Vertical bank of 5 pressurized spherical propellant tanks on left side
        for (let i = 0; i < 5; i++) {
          sphere(27, 24 + i * 36, 16, 'geo');
        }
        // Main heavy ribbed cylindrical propulsion chamber
        cylinder(44, 10, 56, 172, 8, 2);
        rrect(52, 18, 40, 156, 4, BG, true, thin);
        for (let ry = 24; ry <= 168; ry += 8) {
          rect(55, ry, 34, 4, patDense, false);
        }
        // Aft gimbal collar + 3 huge flared interplanetary rocket engine bells
        rect(100, 16, 10, 160, patMid, true, lw);
        [42, 96, 150].forEach(ny => {
          ctx.beginPath();
          ctx.moveTo(X(110), Y(ny - 12));
          ctx.lineTo(X(125), Y(ny - 22));
          ctx.lineTo(X(125), Y(ny + 22));
          ctx.lineTo(X(110), Y(ny + 12));
          ctx.closePath();
          ctx.fillStyle = isGhost ? 'rgba(11,12,18,0.35)' : patMid;
          ctx.fill();
          ctx.strokeStyle = col;
          ctx.lineWidth = lw;
          ctx.stroke();
          line(116, ny - 15, 116, ny + 15, thin);
          line(121, ny - 19, 121, ny + 19, thin);
        });
        break;
      }

      default: {
        // Generic Cargo Module ("TOMUS" pressurized freight canister from Appendix F)
        collar(0, 32, 'W');
        cylinder(9, 11, 110, 42, 6, 4);
        rrect(20, 17, 88, 30, 3, BG, true, thin);
        // Short tag derived from cargo type (or classic TOMUS)
        const tagMap = {
          cargo_space_hospital: 'HOSP',
          cargo_dry_dock: 'DOCK',
          cargo_settlement_life: 'LIFE',
          cargo_settlement_power: 'PWR',
          cargo_mine_ore: 'MINE',
          cargo_mass_driver: 'MDRV',
          cargo_catcher: 'CTCH',
          cargo_materials_plant: 'MATP',
          cargo_fabrication_plant: 'FABP',
          cargo_space_colony: 'COLY',
          cargo_jupiter_explorer: 'JUPX'
        };
        const tag = tagMap[def.id] || 'TOMUS';
        stencil(tag, 56, 33, 14, false);
        porthole(95, 32, 6);
        break;
      }
    }

    // Subtle crisp status beacon pip (keeps the hardware 100% monochrome & vibey while clearly signaling Commerce vs Research!)
    const accent = !isGhost && def.category === 'CommerceResearch' ? STATUS_ACCENT[status] : null;
    if (accent) {
      ctx.fillStyle = accent;
      ctx.strokeStyle = BG;
      ctx.lineWidth = Math.max(1, u * 1.1);
      ctx.beginPath();
      ctx.arc(X(def.footprint.w * 64 - 10), Y(10), X(4.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  // Draw module on grid canvas with exact 90-degree rotation
  function drawPlacedModule(ctx, def, gx, gy, rotation, tileSize, status, opts) {
    const o = opts || {};
    const fp = G().getRotatedFootprint(def, rotation);
    const col = o.colorOverride || STATUS_COLOR[status] || STATUS_COLOR.Active;

    ctx.save();
    if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;

    // Transform so rotated local rect aligns cleanly with (gx*S, gy*S, fp.w*S, fp.h*S)
    const cx = (gx + fp.w / 2) * tileSize;
    const cy = (gy + fp.h / 2) * tileSize;
    ctx.translate(cx, cy);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.translate((-def.footprint.w * tileSize) / 2, (-def.footprint.h * tileSize) / 2);

    drawLocalModule(ctx, def, tileSize, col, !!o.isGhost, status || 'Active');
    ctx.restore();

    // Draw crisp open docking-port diamond markers when requested
    if (o.showPorts) {
      ctx.save();
      ctx.fillStyle = o.portColor || '#f5e663';
      ctx.strokeStyle = BG;
      ctx.lineWidth = 1.2;
      for (const p of fp.ports) {
        const px = (gx + p.x) * tileSize;
        const py = (gy + p.y) * tileSize;
        let dx = px + tileSize / 2, dy = py + tileSize / 2;
        const r = Math.max(3, Math.round(tileSize * 0.095));
        if (p.dir === 'N') dy = py + 2;
        if (p.dir === 'S') dy = py + tileSize - 2;
        if (p.dir === 'W') dx = px + 2;
        if (p.dir === 'E') dx = px + tileSize - 2;
        ctx.beginPath();
        ctx.moveTo(dx, dy - r);
        ctx.lineTo(dx + r, dy);
        ctx.lineTo(dx, dy + r);
        ctx.lineTo(dx - r, dy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Render a standalone high-res module blueprint preview into a preview <canvas>
  function renderModulePreview(canvas, defId, rotation, status) {
    const ctx = canvas.getContext('2d');
    const def = window.EOS.MODULE_BY_ID[defId];
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle blueprint technical registration ticks in corners
    ctx.strokeStyle = 'rgba(240, 244, 255, 0.16)';
    ctx.lineWidth = 1;
    const m = 6;
    ctx.beginPath();
    ctx.moveTo(m, m + 10); ctx.lineTo(m, m); ctx.lineTo(m + 10, m);
    ctx.moveTo(canvas.width - m - 10, m); ctx.lineTo(canvas.width - m, m); ctx.lineTo(canvas.width - m, m + 10);
    ctx.moveTo(m, canvas.height - m - 10); ctx.lineTo(m, canvas.height - m); ctx.lineTo(m + 10, canvas.height - m);
    ctx.moveTo(canvas.width - m - 10, canvas.height - m); ctx.lineTo(canvas.width - m, canvas.height - m); ctx.lineTo(canvas.width - m, canvas.height - m - 10);
    ctx.stroke();

    if (!def) return;

    const rot = rotation || 0;
    const fp = G().getRotatedFootprint(def, rot);
    const pad = Math.max(14, Math.round(Math.min(canvas.width, canvas.height) * 0.1));
    const tileSize = Math.max(20, Math.min(
      Math.floor((canvas.width - pad * 2) / fp.w),
      Math.floor((canvas.height - pad * 2) / fp.h),
      92
    ));
    const offX = (canvas.width - fp.w * tileSize) / 2;
    const offY = (canvas.height - fp.h * tileSize) / 2;

    ctx.save();
    ctx.translate(offX, offY);
    drawPlacedModule(ctx, def, 0, 0, rot, tileSize, status || 'Active', { showPorts: true, portColor: '#f5e663' });
    ctx.restore();
  }

  // Render full 12x11 High-Res Station Grid Canvas
  function renderStationCanvas(canvas, station, uiState, timeSec) {
    const ctx = canvas.getContext('2d');
    const t = timeSec !== undefined ? timeSec : (typeof performance !== 'undefined' ? performance.now() / 1000 : 0);
    const S = Math.floor(canvas.width / window.EOS.GRID_W); // 768 / 12 = 64 px/tile!
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Crisp monochrome 2-layer orbital starfield drifting slowly left -> right
    for (let i = 0; i < 84; i++) {
      const fast = i % 3 === 0;
      const speed = fast ? 14 : 6;
      const baseX = ((i * 113 + 29) * 43) % canvas.width;
      const sx = Math.floor((baseX + t * speed) % canvas.width);
      const sy = ((i * 67 + 17) * 59) % canvas.height;
      ctx.fillStyle = fast ? 'rgba(245, 248, 255, 0.85)' : 'rgba(165, 175, 205, 0.45)';
      const sz = i % 9 === 0 ? 2 : 1.5;
      ctx.fillRect(sx, sy, sz, sz);
    }

    // Crisp technical grid lines (strong in Place mode, understated hairline in Inspect mode)
    const showStrongGrid = uiState.mode === 'place';
    ctx.strokeStyle = showStrongGrid ? 'rgba(240, 245, 255, 0.34)' : 'rgba(180, 195, 230, 0.12)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= window.EOS.GRID_W; x++) {
      ctx.beginPath(); ctx.moveTo(x * S + 0.5, 0); ctx.lineTo(x * S + 0.5, window.EOS.GRID_H * S); ctx.stroke();
    }
    for (let y = 0; y <= window.EOS.GRID_H; y++) {
      ctx.beginPath(); ctx.moveTo(0, y * S + 0.5); ctx.lineTo(window.EOS.GRID_W * S, y * S + 0.5); ctx.stroke();
    }

    if (!station) return;

    if (station.kind === 'Advanced') {
      drawAdvancedStationGraphic(ctx, canvas, station);
      return;
    }

    // Draw all docked high-res monochrome modules
    for (const pm of station.modules) {
      const def = window.EOS.MODULE_BY_ID[pm.defId];
      if (!def) continue;
      drawPlacedModule(ctx, def, pm.x, pm.y, pm.rotation, S, pm.status, {
        showPorts: showStrongGrid,
        portColor: 'rgba(245, 230, 99, 0.85)'
      });

      // Crisp corner selection bracket around selected module
      if (uiState.selectedModuleUid === pm.uid) {
        const fp = G().getRotatedFootprint(def, pm.rotation);
        const bx = pm.x * S + 2, by = pm.y * S + 2;
        const bw = fp.w * S - 4, bh = fp.h * S - 4;
        const cLen = Math.min(14, Math.floor(S * 0.25));
        ctx.strokeStyle = '#f5e663';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(bx, by + cLen); ctx.lineTo(bx, by); ctx.lineTo(bx + cLen, by);
        ctx.moveTo(bx + bw - cLen, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + cLen);
        ctx.moveTo(bx, by + bh - cLen); ctx.lineTo(bx, by + bh); ctx.lineTo(bx + cLen, by + bh);
        ctx.moveTo(bx + bw - cLen, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw, by + bh - cLen);
        ctx.stroke();
      }
    }

    // Hover Ghost Preview when placing a new module
    if (uiState.mode === 'place' && uiState.placingDefId && uiState.hoverCell) {
      const def = window.EOS.MODULE_BY_ID[uiState.placingDefId];
      const { x, y } = uiState.hoverCell;
      const rot = uiState.placingRotation || 0;
      const check = G().validatePlacement(station, def.id, x, y, rot);
      const fp = G().getRotatedFootprint(def, rot);

      ctx.fillStyle = check.ok ? 'rgba(140, 255, 165, 0.16)' : 'rgba(255, 95, 110, 0.22)';
      for (const c of fp.cells) {
        ctx.fillRect((x + c.x) * S, (y + c.y) * S, S, S);
      }

      drawPlacedModule(ctx, def, x, y, rot, S, 'Active', {
        isGhost: true,
        alpha: 0.92,
        colorOverride: check.ok ? '#b8ffc8' : '#ff8a96',
        showPorts: true,
        portColor: check.ok ? '#ffffff' : '#ff6b7a'
      });

      if (check.ok && check.connections) {
        ctx.fillStyle = '#6ef0f5';
        for (const conn of check.connections) {
          let dx = (conn.x + 0.5) * S, dy = (conn.y + 0.5) * S;
          if (conn.dir === 'N') dy = conn.y * S;
          if (conn.dir === 'S') dy = (conn.y + 1) * S;
          if (conn.dir === 'W') dx = conn.x * S;
          if (conn.dir === 'E') dx = (conn.x + 1) * S;
          ctx.fillRect(dx - 5, dy - 5, 10, 10);
        }
      }
    }
  }

  // High-res monochrome blueprint illustrations for Advanced Stations (O'Neill Colony, Dry Dock, Space Hospital, Surface Bases)
  function drawAdvancedStationGraphic(ctx, canvas, station) {
    const adv = window.EOS.ADVANCED_CLASSES[station.advancedClass];
    const complete = G().isAdvancedComplete(station);
    const W = canvas.width, H = canvas.height;
    const cx = W / 2, cy = H / 2 - H * 0.05;
    const sc = W / 384; // scales cleanly whether 384 or 768!
    const col = complete ? '#f2f4fa' : '#b8c0dc';
    const patMid = getStipplePattern(ctx, col, 'mid');

    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = Math.max(1.5, 1.5 * sc);

    if (station.advancedClass === 'space_colony') {
      // Iconic O'Neill Torus Space Colony with radial spoke elevators & central docking hub
      ctx.beginPath(); ctx.ellipse(cx, cy, 128 * sc, 50 * sc, -0.18, 0, Math.PI * 2);
      ctx.fillStyle = patMid; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx, cy, 94 * sc, 34 * sc, -0.18, 0, Math.PI * 2);
      ctx.fillStyle = BG; ctx.fill(); ctx.stroke();
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 3) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * 94 * sc, cy + Math.sin(a) * 34 * sc);
        ctx.stroke();
      }
      ctx.fillStyle = BG;
      ctx.fillRect(cx - 16 * sc, cy - 18 * sc, 32 * sc, 36 * sc);
      ctx.strokeRect(cx - 16 * sc, cy - 18 * sc, 32 * sc, 36 * sc);
      ctx.beginPath(); ctx.moveTo(cx, cy - 60 * sc); ctx.lineTo(cx, cy + 78 * sc); ctx.stroke();
    } else if (station.advancedClass === 'dry_dock') {
      // Massive orbital truss shipyard gantry frame
      ctx.strokeRect(cx - 115 * sc, cy - 64 * sc, 230 * sc, 128 * sc);
      ctx.strokeRect(cx - 98 * sc, cy - 48 * sc, 196 * sc, 96 * sc);
      for (let x = -96; x <= 96; x += 16) {
        ctx.beginPath();
        ctx.moveTo(cx + x * sc, cy - 64 * sc); ctx.lineTo(cx + (x + 12) * sc, cy - 48 * sc);
        ctx.moveTo(cx + x * sc, cy + 48 * sc); ctx.lineTo(cx + (x + 12) * sc, cy + 64 * sc);
        ctx.stroke();
      }
      ctx.fillStyle = patMid;
      ctx.fillRect(cx - 56 * sc, cy - 16 * sc, 112 * sc, 32 * sc);
      ctx.strokeRect(cx - 56 * sc, cy - 16 * sc, 112 * sc, 32 * sc);
    } else if (station.advancedClass === 'space_hospital') {
      ctx.fillStyle = patMid;
      ctx.fillRect(cx - 82 * sc, cy - 26 * sc, 164 * sc, 52 * sc);
      ctx.fillRect(cx - 26 * sc, cy - 82 * sc, 52 * sc, 164 * sc);
      ctx.strokeRect(cx - 82 * sc, cy - 26 * sc, 164 * sc, 52 * sc);
      ctx.strokeRect(cx - 26 * sc, cy - 82 * sc, 52 * sc, 164 * sc);
      ctx.fillStyle = '#f2f4fa';
      ctx.fillRect(cx - 22 * sc, cy - 7 * sc, 44 * sc, 14 * sc);
      ctx.fillRect(cx - 7 * sc, cy - 22 * sc, 14 * sc, 44 * sc);
    } else if (['settlement', 'fuel_depot', 'ore_mine'].includes(station.advancedClass)) {
      // Cratered planetary horizon + stippled geodesic surface domes + optional Mass Driver rail
      ctx.beginPath(); ctx.moveTo(20 * sc, cy + 56 * sc); ctx.lineTo(W - 20 * sc, cy + 56 * sc); ctx.stroke();
      [-64, 0, 64].forEach(dx => {
        ctx.beginPath(); ctx.arc(cx + dx * sc, cy + 56 * sc, 28 * sc, Math.PI, 0);
        ctx.fillStyle = patMid; ctx.fill(); ctx.stroke();
      });
      if (station.advancedClass === 'ore_mine') {
        ctx.lineWidth = 3 * sc;
        ctx.beginPath(); ctx.moveTo(cx + 84 * sc, cy + 56 * sc); ctx.lineTo(cx + 158 * sc, cy - 36 * sc); ctx.stroke();
      }
    } else {
      ctx.fillStyle = patMid;
      ctx.fillRect(cx - 82 * sc, cy - 38 * sc, 164 * sc, 76 * sc);
      ctx.strokeRect(cx - 82 * sc, cy - 38 * sc, 164 * sc, 76 * sc);
      ctx.beginPath(); ctx.arc(cx, cy, 26 * sc, 0, Math.PI * 2); ctx.fillStyle = BG; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 122 * sc, cy); ctx.lineTo(cx - 82 * sc, cy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 82 * sc, cy); ctx.lineTo(cx + 122 * sc, cy); ctx.stroke();
    }

    ctx.fillStyle = '#f2f4fa';
    ctx.font = `bold ${Math.round(15 * sc)}px 'Courier New', monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(adv ? adv.name.toUpperCase() : 'ADVANCED STATION', cx, H - 56 * sc);
    ctx.fillStyle = complete ? '#96f296' : '#f5e663';
    ctx.font = `${Math.round(12 * sc)}px 'Courier New', monospace`;
    const body = window.EOS.BODY_BY_ID[station.orbitBodyId];
    ctx.fillText(`${body ? body.name : station.orbitBodyId} — ${complete ? 'OPERATIONAL' : 'UNDER CONSTRUCTION'}`, cx, H - 32 * sc);
    ctx.restore();
  }

  // Draw authentic C64/Apple II curved Earth horizon on title splash canvas
  function renderTitleCanvas(canvas, timeSec) {
    const ctx = canvas.getContext('2d');
    const t = timeSec !== undefined ? timeSec : (typeof performance !== 'undefined' ? performance.now() / 1000 : 0);
    const W = canvas.width, H = canvas.height;
    ctx.fillStyle = '#111218';
    ctx.fillRect(0, 0, W, H);

    // Slowly drifting 8-bit parallax stars moving left -> right
    for (let i = 0; i < 65; i++) {
      const fast = i % 3 === 0;
      const speed = fast ? 10 : 4.5;
      const baseX = (i * 97 + 13) % W;
      const x = Math.floor((baseX + t * speed) % W);
      const y = (i * 53 + 7) % Math.floor(H * 0.72);
      ctx.fillStyle = fast ? '#ffffff' : '#858db8';
      ctx.fillRect(x, y, i % 6 === 0 ? 2 : 1, 1);
    }

    // Iconic hollow outline "SS" logo
    ctx.save();
    ctx.font = 'bold 76px monospace';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText('SS', W / 2, 86);
    ctx.fillStyle = '#e8ecf8';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('SPACE STATIONS', W / 2, 114);
    ctx.fillStyle = '#969cff';
    ctx.font = '12px monospace';
    ctx.fillText('FEDERATION OF SPACE STATIONS — EST. 1996', W / 2, 134);
    ctx.fillStyle = '#79e6f2';
    ctx.font = '10px monospace';
    ctx.fillText('AN HOMAGE TO KARL BUITER\'S 1987 EARTH ORBIT STATIONS', W / 2, 152);
    ctx.restore();

    // Retro cyan scan-dithered curved Earth limb (exact homage to earth-orbit-stations_02.png!)
    const earthR = W * 1.18;
    const ecx = W * 0.68;
    const ecy = H + earthR - 78;
    for (let x = 14; x < W - 14; x += 3) {
      const dx = x - ecx;
      const under = earthR * earthR - dx * dx;
      if (under <= 0) continue;
      const topY = Math.floor(ecy - Math.sqrt(under));
      if (topY >= H - 10) continue;
      ctx.fillStyle = '#79e6f2';
      for (let y = topY; y < H - 12; y += 2) {
        const wave = Math.sin(x * 0.045 + y * 0.03) + Math.cos(x * 0.09 - y * 0.06);
        if (y - topY < 5 || wave > -0.35) {
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }
  }

  return {
    STATUS_COLOR,
    drawPlacedModule,
    renderModulePreview,
    renderStationCanvas,
    renderTitleCanvas
  };
})();
