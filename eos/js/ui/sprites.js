// E.O.S.: Earth Orbit Stations — 8-Bit Procedural Pixel-Art Module & Station Renderer
// Modeled directly after Appendix F (modules.PNG) and C64 320x200 screenshots
window.EOS = window.EOS || {};

window.EOS.Sprites = (function () {
  const G = () => window.EOS.Grid;

  const STATUS_COLOR = {
    Active: '#f0f2f8',
    Commerce: '#96f296',
    Research: '#969cff',
    Inactive: '#6c7086'
  };

  // Draw one module in its unrotated local space (w*S by h*S) using crisp 8-bit blueprint geometry
  function drawLocalModule(ctx, def, S, col, isGhost) {
    const w = def.footprint.w * S;
    const h = def.footprint.h * S;
    const px = Math.max(1, Math.round(S / 16)); // 1 native C64 pixel unit

    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = px;

    const r = (x, y, rw, rh) => ctx.fillRect(Math.round(x * px), Math.round(y * px), Math.round(rw * px), Math.round(rh * px));
    const o = (x, y, rw, rh) => ctx.strokeRect(Math.round(x * px) + 0.5, Math.round(y * px) + 0.5, Math.round(rw * px) - 1, Math.round(rh * px) - 1);
    const clr = (x, y, rw, rh) => {
      if (isGhost) return;
      ctx.fillStyle = '#111218';
      ctx.fillRect(Math.round(x * px), Math.round(y * px), Math.round(rw * px), Math.round(rh * px));
      ctx.fillStyle = col;
    };
    const hatchSolar = (x, y, rw, rh) => {
      o(x, y, rw, rh);
      for (let gx = x + 3; gx < x + rw; gx += 3) r(gx, y, 1, rh);
      for (let gy = y + 3; gy < y + rh; gy += 3) r(x, gy, rw, 1);
    };
    const label = (txt, cx, cy) => {
      ctx.font = `bold ${Math.max(7, Math.round(7 * px))}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isGhost ? col : '#111218';
      ctx.fillText(txt, Math.round(cx * px), Math.round(cy * px));
      ctx.fillStyle = col;
    };

    switch (def.id) {
      case 'command': {
        // Rounded hub (0..15) + angular cockpit bay (16..31)
        r(2, 3, 12, 10); r(4, 1, 8, 14);
        clr(4, 4, 8, 8);
        r(6, 6, 4, 4);
        // Right command bridge
        r(14, 4, 15, 8); r(28, 6, 3, 4);
        clr(16, 6, 9, 4);
        r(18, 7, 2, 2); r(22, 7, 2, 2);
        break;
      }
      case 'logistics': {
        // Pressurized cylinder + docking collar + spherical end cap
        r(1, 5, 4, 6);
        r(5, 3, 14, 10); clr(7, 5, 10, 6);
        r(9, 6, 6, 4);
        r(19, 4, 9, 8); r(21, 2, 5, 12); clr(21, 5, 5, 6);
        break;
      }
      case 'station_power': {
        // Left coupler + large hatched solar wing
        r(1, 6, 6, 4); r(6, 4, 3, 8);
        hatchSolar(9, 2, 21, 12);
        break;
      }
      case 'life_a': {
        // Compact spherical hab pod with "a"
        r(3, 2, 10, 12); r(1, 4, 14, 8);
        r(0, 6, 2, 4); r(14, 6, 2, 4);
        label('a', 8, 8);
        break;
      }
      case 'life_b': {
        // Longer double-length hab capsule
        r(2, 3, 28, 10); r(0, 6, 32, 4);
        clr(5, 5, 22, 6);
        r(7, 6, 4, 4); r(14, 6, 4, 4); r(21, 6, 4, 4);
        break;
      }
      case 'life_lh2': {
        // Huge 3-tile converted LH2 External Tank
        r(1, 5, 6, 6);
        r(7, 2, 38, 12); clr(9, 4, 34, 8);
        r(12, 6, 6, 4); r(22, 5, 8, 6); r(34, 6, 6, 4);
        break;
      }
      case 'galley_gym': {
        // Docking hub + twin exercise/galley bays
        r(1, 5, 3, 6);
        r(4, 2, 11, 12); clr(6, 4, 7, 8);
        r(15, 3, 15, 4); r(15, 9, 15, 4);
        for (let x = 17; x < 29; x += 3) { r(x, 3, 1, 10); }
        break;
      }
      case 'short_connector': {
        // 4-way cross node
        r(5, 0, 6, 16); r(0, 5, 16, 6);
        clr(6, 6, 4, 4);
        r(7, 7, 2, 2);
        break;
      }
      case 'long_connector': {
        // Double 6-port cross truss
        r(0, 5, 32, 6);
        r(5, 0, 6, 16); r(21, 0, 6, 16);
        clr(6, 6, 4, 4); clr(22, 6, 4, 4);
        clr(12, 6, 8, 4);
        break;
      }
      case 'solar_collector': {
        // 4x2 giant solar collector: left hub/dish + massive 46x24 array wing
        r(2, 18, 12, 11); clr(4, 20, 8, 7); r(0, 21, 3, 5);
        r(3, 3, 10, 10); clr(5, 5, 6, 6); r(7, 13, 2, 5);
        r(14, 22, 4, 3);
        hatchSolar(18, 4, 44, 24);
        break;
      }
      case 'energy_platform': {
        // 2x2 L-shape: top-left vertical solar + bottom hub & equipment deck
        hatchSolar(2, 1, 12, 14);
        r(1, 21, 3, 5);
        r(4, 17, 12, 12); clr(6, 19, 8, 8);
        r(16, 20, 14, 9); clr(18, 22, 10, 5);
        r(20, 16, 2, 4); r(25, 17, 2, 3);
        break;
      }
      case 'chemical_lab': {
        // 2x1: left "Ch" chamber + right chemical tanks
        r(1, 5, 2, 6);
        r(3, 2, 12, 12);
        label('Ch', 9, 8);
        r(15, 3, 15, 10); clr(17, 5, 11, 6);
        r(18, 4, 2, 8); r(22, 4, 2, 8); r(26, 4, 2, 8);
        break;
      }
      case 'computer_lab': {
        // 2x2: vertical left spine (N, W, S ports) + 2 mainframe decks on right
        r(5, 0, 6, 32); r(0, 21, 16, 6);
        r(3, 4, 10, 24); clr(5, 6, 6, 20);
        r(15, 3, 15, 11); clr(17, 5, 11, 7);
        r(15, 18, 15, 11); clr(17, 20, 11, 7);
        for (let y = 6; y <= 10; y += 2) r(18, y, 9, 1);
        for (let y = 21; y <= 25; y += 2) r(18, y, 9, 1);
        break;
      }
      case 'communications': {
        // 1x1 hub + iconic diagonal cross-boom antenna!
        r(1, 6, 3, 4);
        r(4, 4, 9, 9); clr(6, 6, 5, 5);
        ctx.beginPath();
        ctx.moveTo(1 * px, 1 * px); ctx.lineTo(15 * px, 15 * px);
        ctx.moveTo(13 * px, 2 * px); ctx.lineTo(8 * px, 7 * px);
        ctx.stroke();
        break;
      }
      case 'deep_space_relay': {
        // 2x2: large top parabolic dish + lower transceiver base
        r(1, 21, 3, 5);
        r(4, 18, 25, 11); clr(6, 20, 21, 7);
        r(14, 13, 4, 5);
        // Parabolic dish dome on top
        r(6, 2, 20, 11); r(3, 5, 26, 5);
        clr(6, 4, 20, 7);
        hatchSolar(5, 3, 22, 9);
        break;
      }
      case 'space_telescope': {
        // 2x2: top optical tube + bottom pass-through hub (W & E ports)
        r(0, 21, 32, 6);
        r(3, 17, 26, 12); clr(6, 19, 20, 8);
        r(10, 12, 4, 5);
        r(3, 2, 26, 10); clr(5, 4, 22, 6);
        r(26, 1, 3, 12); // aperture ring
        break;
      }
      case 'weather_center': {
        // 1x1 compact pod with "W"
        r(0, 6, 3, 4);
        r(3, 2, 12, 12);
        label('W', 9, 8);
        break;
      }
      case 'resource_platform': {
        // 2x1 sensor bar with downward Earth-facing scanners
        r(0, 6, 3, 4);
        r(3, 3, 27, 8); clr(5, 5, 23, 4);
        for (let x = 6; x <= 26; x += 5) r(x, 11, 3, 3);
        break;
      }
      case 'forestry_lab': {
        // 1x1 compact optical canopy pod
        r(0, 6, 3, 4);
        r(3, 3, 11, 10); clr(5, 5, 7, 6);
        r(7, 6, 3, 4);
        break;
      }
      case 'agriculture_lab': {
        // 3x2: left control hub + 4 large greenhouse domes
        r(0, 21, 3, 5);
        r(3, 4, 10, 25); clr(5, 6, 6, 21);
        const pods = [[15, 2], [31, 2], [15, 17], [31, 17]];
        for (const [bx, by] of pods) {
          r(bx, by, 14, 12); clr(bx + 2, by + 2, 10, 8);
          r(bx + 4, by + 5, 6, 2);
        }
        break;
      }
      case 'biology_lab': {
        // 2x1: twin-port horizontal bio-module
        r(0, 6, 32, 4);
        r(3, 2, 26, 12); clr(5, 4, 22, 8);
        r(8, 5, 5, 6); r(18, 5, 5, 6);
        break;
      }
      case 'pharmaceutic_lab': {
        // 2x1: N & S ports on left "ph" pod + twin spheres on right
        r(5, 0, 6, 16);
        r(2, 2, 12, 12);
        label('ph', 8, 8);
        r(15, 3, 8, 8); r(22, 6, 8, 8);
        clr(17, 5, 4, 4); clr(24, 8, 4, 4);
        break;
      }
      case 'shuttle_port': {
        // 3x3 iconic docked Space Shuttle Orbiter!
        r(0, 36, 4, 6);
        r(4, 30, 14, 15); clr(6, 32, 10, 11);
        r(18, 36, 14, 8); clr(20, 38, 10, 4);
        r(8, 22, 5, 8); // docking tunnel up to shuttle cargo bay
        // Space Shuttle fuselage + delta wings + tail fin
        r(6, 11, 34, 10);
        r(2, 14, 5, 4); // nose
        // Upper & lower delta wings
        ctx.beginPath();
        ctx.moveTo(16 * px, 11 * px); ctx.lineTo(38 * px, 2 * px); ctx.lineTo(42 * px, 11 * px);
        ctx.moveTo(16 * px, 21 * px); ctx.lineTo(38 * px, 30 * px); ctx.lineTo(42 * px, 21 * px);
        ctx.fill();
        clr(12, 13, 20, 6); // payload bay doors
        r(40, 11, 5, 4); r(40, 17, 5, 4); // OMS pods
        break;
      }
      case 'space_tug': {
        // 2x1 orbital transfer tug
        r(0, 6, 3, 4);
        r(3, 4, 12, 8); clr(5, 6, 8, 4);
        r(15, 5, 12, 6); r(27, 3, 3, 10);
        break;
      }
      case 'space_alloys_lab': {
        // 2x2: N, W, E ports + "al" foundry + alloy drums
        r(5, 0, 6, 30); r(0, 21, 32, 6);
        r(3, 17, 12, 12);
        label('al', 9, 23);
        r(15, 18, 14, 10); clr(17, 20, 10, 6);
        r(15, 3, 13, 13); clr(17, 5, 9, 9);
        break;
      }
      case 'fabrication_lab': {
        // 2x2: W & E ports on bottom + dual upper fab gantries
        r(0, 21, 32, 6);
        r(3, 16, 26, 13); clr(5, 18, 22, 9);
        hatchSolar(4, 2, 24, 11);
        r(10, 13, 3, 3); r(19, 13, 3, 3);
        break;
      }
      case 'building_platform': {
        // 2x2 L-shape: vertical crane truss + horizontal work deck
        r(4, 1, 8, 16); clr(6, 3, 4, 12);
        for (let y = 3; y < 16; y += 3) r(4, y, 8, 1);
        r(0, 21, 4, 5);
        r(4, 17, 12, 12); clr(6, 19, 8, 8);
        r(16, 21, 14, 7); clr(18, 23, 10, 3);
        break;
      }
      case 'propulsion_unit': {
        // 2x3 massive triple-nozzle interplanetary drive!
        r(0, 21, 4, 6);
        r(4, 4, 12, 40); clr(6, 6, 8, 36);
        r(16, 2, 10, 44);
        for (let y = 4; y < 44; y += 3) clr(18, y, 6, 1);
        // 3 engine bells on right edge
        [8, 22, 36].forEach(ny => {
          ctx.beginPath();
          ctx.moveTo(26 * px, (ny - 3) * px);
          ctx.lineTo(31 * px, (ny - 6) * px);
          ctx.lineTo(31 * px, (ny + 6) * px);
          ctx.lineTo(26 * px, (ny + 3) * px);
          ctx.closePath();
          ctx.fill();
        });
        break;
      }
      default: {
        // Generic Cargo Module (TOMUS canister) for all 11 Advanced Cargo types
        r(0, 6, 3, 4);
        r(3, 2, 27, 12); clr(5, 4, 23, 8);
        r(7, 5, 19, 6);
        label('CRG', 16, 8);
        break;
      }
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

    drawLocalModule(ctx, def, tileSize, col, !!o.isGhost);
    ctx.restore();

    // Draw open docking-port diamond markers when requested
    if (o.showPorts) {
      ctx.save();
      ctx.fillStyle = o.portColor || '#f0e070';
      for (const p of fp.ports) {
        const px = (gx + p.x) * tileSize;
        const py = (gy + p.y) * tileSize;
        let dx = px + tileSize / 2, dy = py + tileSize / 2;
        const r = Math.max(2, Math.round(tileSize * 0.11));
        if (p.dir === 'N') dy = py + 1;
        if (p.dir === 'S') dy = py + tileSize - 1;
        if (p.dir === 'W') dx = px + 1;
        if (p.dir === 'E') dx = px + tileSize - 1;
        ctx.beginPath();
        ctx.moveTo(dx, dy - r);
        ctx.lineTo(dx + r, dy);
        ctx.lineTo(dx, dy + r);
        ctx.lineTo(dx - r, dy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Render a standalone module blueprint preview into a small <canvas>
  function renderModulePreview(canvas, defId, rotation, status) {
    const ctx = canvas.getContext('2d');
    const def = window.EOS.MODULE_BY_ID[defId];
    ctx.fillStyle = '#111218';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!def) return;

    const rot = rotation || 0;
    const fp = G().getRotatedFootprint(def, rot);
    const pad = 10;
    const tileSize = Math.max(12, Math.min(
      Math.floor((canvas.width - pad * 2) / fp.w),
      Math.floor((canvas.height - pad * 2) / fp.h),
      32
    ));
    const offX = (canvas.width - fp.w * tileSize) / 2;
    const offY = (canvas.height - fp.h * tileSize) / 2;

    ctx.save();
    ctx.translate(offX, offY);
    drawPlacedModule(ctx, def, 0, 0, rot, tileSize, status || 'Active', { showPorts: true, portColor: '#f5e663' });
    ctx.restore();
  }

  // Render full 12x11 Station Grid Canvas (with animated starfield, optional grid, selected module, ghost preview)
  function renderStationCanvas(canvas, station, uiState, timeSec) {
    const ctx = canvas.getContext('2d');
    const t = timeSec !== undefined ? timeSec : (typeof performance !== 'undefined' ? performance.now() / 1000 : 0);
    const S = Math.floor(canvas.width / window.EOS.GRID_W); // e.g., 384 / 12 = 32 px
    ctx.fillStyle = '#101118';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle 2-layer 8-bit parallax starfield drifting slowly left -> right
    for (let i = 0; i < 48; i++) {
      const fast = i % 3 === 0;
      const speed = fast ? 9 : 4; // px/sec left to right
      const baseX = ((i * 73 + 19) * 37) % canvas.width;
      const sx = Math.floor((baseX + t * speed) % canvas.width);
      const sy = ((i * 41 + 11) * 53) % canvas.height;
      ctx.fillStyle = fast ? '#e4eaff' : '#7c84aa';
      ctx.fillRect(sx, sy, i % 6 === 0 ? 2 : 1, 1);
    }

    // Draw grid lines (always visible in Place mode, subtle in Inspect mode)
    const showStrongGrid = uiState.mode === 'place';
    ctx.strokeStyle = showStrongGrid ? 'rgba(235,240,255,0.42)' : 'rgba(130,145,210,0.14)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= window.EOS.GRID_W; x++) {
      ctx.beginPath(); ctx.moveTo(x * S + 0.5, 0); ctx.lineTo(x * S + 0.5, window.EOS.GRID_H * S); ctx.stroke();
    }
    for (let y = 0; y <= window.EOS.GRID_H; y++) {
      ctx.beginPath(); ctx.moveTo(0, y * S + 0.5); ctx.lineTo(window.EOS.GRID_W * S, y * S + 0.5); ctx.stroke();
    }

    if (!station) return;

    // Advanced station visualization (if not modular)
    if (station.kind === 'Advanced') {
      drawAdvancedStationGraphic(ctx, canvas, station);
      return;
    }

    // Draw all placed modules
    for (const pm of station.modules) {
      const def = window.EOS.MODULE_BY_ID[pm.defId];
      if (!def) continue;
      drawPlacedModule(ctx, def, pm.x, pm.y, pm.rotation, S, pm.status, {
        showPorts: showStrongGrid,
        portColor: 'rgba(245, 230, 99, 0.7)'
      });

      // Highlight selected module
      if (uiState.selectedModuleUid === pm.uid) {
        const fp = G().getRotatedFootprint(def, pm.rotation);
        ctx.strokeStyle = '#f5e663';
        ctx.lineWidth = 2;
        ctx.strokeRect(pm.x * S + 1, pm.y * S + 1, fp.w * S - 2, fp.h * S - 2);
      }
    }

    // Hover Ghost Preview when placing a new module
    if (uiState.mode === 'place' && uiState.placingDefId && uiState.hoverCell) {
      const def = window.EOS.MODULE_BY_ID[uiState.placingDefId];
      const { x, y } = uiState.hoverCell;
      const rot = uiState.placingRotation || 0;
      const check = G().validatePlacement(station, def.id, x, y, rot);
      const fp = G().getRotatedFootprint(def, rot);

      // Tint cells
      ctx.fillStyle = check.ok ? 'rgba(110, 245, 130, 0.25)' : 'rgba(255, 85, 100, 0.28)';
      for (const c of fp.cells) {
        ctx.fillRect((x + c.x) * S, (y + c.y) * S, S, S);
      }

      drawPlacedModule(ctx, def, x, y, rot, S, 'Active', {
        isGhost: true,
        alpha: 0.9,
        colorOverride: check.ok ? '#86ff9a' : '#ff6b7a',
        showPorts: true,
        portColor: check.ok ? '#ffffff' : '#ff6b7a'
      });

      // Highlight matched docking connections with bright cyan diamonds
      if (check.ok && check.connections) {
        ctx.fillStyle = '#55ffff';
        for (const conn of check.connections) {
          let dx = (conn.x + 0.5) * S, dy = (conn.y + 0.5) * S;
          if (conn.dir === 'N') dy = conn.y * S;
          if (conn.dir === 'S') dy = (conn.y + 1) * S;
          if (conn.dir === 'W') dx = conn.x * S;
          if (conn.dir === 'E') dx = (conn.x + 1) * S;
          ctx.fillRect(dx - 4, dy - 4, 8, 8);
        }
      }
    }
  }

  function drawAdvancedStationGraphic(ctx, canvas, station) {
    const adv = window.EOS.ADVANCED_CLASSES[station.advancedClass];
    const complete = G().isAdvancedComplete(station);
    const cx = canvas.width / 2, cy = canvas.height / 2 - 15;

    ctx.save();
    ctx.strokeStyle = complete ? '#96f296' : '#969cff';
    ctx.fillStyle = complete ? '#96f296' : '#969cff';
    ctx.lineWidth = 2;

    if (station.advancedClass === 'space_colony') {
      // Iconic O'Neill Wheel / Ring Colony (from C64 box art!)
      ctx.beginPath(); ctx.ellipse(cx, cy, 110, 42, -0.18, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx, cy, 82, 28, -0.18, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 105, cy + 16); ctx.lineTo(cx + 105, cy - 16); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy - 40); ctx.lineTo(cx, cy + 68); ctx.stroke();
      ctx.strokeRect(cx - 16, cy - 14, 32, 28);
    } else if (station.advancedClass === 'dry_dock') {
      // Giant orbital shipyard gantry frame
      ctx.strokeRect(cx - 100, cy - 55, 200, 110);
      ctx.strokeRect(cx - 86, cy - 41, 172, 82);
      for (let x = -80; x <= 80; x += 20) {
        ctx.beginPath(); ctx.moveTo(cx + x, cy - 55); ctx.lineTo(cx + x, cy - 41); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + x, cy + 41); ctx.lineTo(cx + x, cy + 55); ctx.stroke();
      }
    } else if (station.advancedClass === 'space_hospital') {
      // Orbital Red-Cross medical ring
      ctx.strokeRect(cx - 70, cy - 22, 140, 44);
      ctx.strokeRect(cx - 22, cy - 70, 44, 140);
      ctx.fillStyle = '#ff6b7a';
      ctx.fillRect(cx - 18, cy - 6, 36, 12);
      ctx.fillRect(cx - 6, cy - 18, 12, 36);
    } else if (['settlement', 'fuel_depot', 'ore_mine'].includes(station.advancedClass)) {
      // Surface domes + horizon + optional Mass Driver rail
      ctx.beginPath(); ctx.moveTo(20, cy + 50); ctx.lineTo(canvas.width - 20, cy + 50); ctx.stroke();
      [-55, 0, 55].forEach(dx => {
        ctx.beginPath(); ctx.arc(cx + dx, cy + 50, 24, Math.PI, 0); ctx.stroke();
      });
      if (station.advancedClass === 'ore_mine') {
        ctx.beginPath(); ctx.moveTo(cx + 75, cy + 50); ctx.lineTo(cx + 145, cy - 30); ctx.stroke();
      }
    } else {
      // Industrial / Scout ship silhouette
      ctx.strokeRect(cx - 75, cy - 35, 150, 70);
      ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 110, cy); ctx.lineTo(cx - 75, cy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 75, cy); ctx.lineTo(cx + 110, cy); ctx.stroke();
    }

    ctx.fillStyle = '#f0f2f8';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(adv ? adv.name.toUpperCase() : 'ADVANCED STATION', cx, canvas.height - 52);
    ctx.fillStyle = complete ? '#96f296' : '#f5e663';
    ctx.font = '12px monospace';
    const body = window.EOS.BODY_BY_ID[station.orbitBodyId];
    ctx.fillText(`${body ? body.name : station.orbitBodyId} — ${complete ? 'OPERATIONAL' : 'UNDER CONSTRUCTION'}`, cx, canvas.height - 30);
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
      // Vertical cyan scan bars + stylized continent dithering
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
