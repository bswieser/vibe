// E.O.S.: Earth Orbit Stations — Complete Interactive 8-Bit Retro UI Controller
window.EOS = window.EOS || {};

window.EOS.App = (function () {
  const S = () => window.EOS.Sim;
  const G = () => window.EOS.Grid;
  const Spr = () => window.EOS.Sprites;
  const SFX = () => window.EOS.SFX;
  const Store = () => window.EOS.Storage;
  const MP = () => window.EOS.Multiplayer;

  let state = null;
  let autoRunTimer = null;
  let victoryShown = false;

  // UI view state (completely separate from pure GameState!)
  const ui = {
    screen: 'title',       // 'title' | 'game'
    topMenu: 'tools',      // 'tools' | 'goodies' | 'view'
    view: 'stations',      // active workspace view
    selectedStationId: null,
    mode: 'inspect',       // 'inspect' | 'place'
    placingDefId: null,
    placingRotation: 0,
    hoverCell: null,
    selectedModuleUid: null,
    commerceSub: 'modules',  // 'modules' | 'activities'
    selectedCommerceMod: 'chemical_lab',
    selectedActivityId: 'Eng',
    researchSub: 'modules',  // 'modules' | 'activities'
    selectedResearchMod: 'chemical_lab',
    selectedShuttleFlightId: null,
    selectedPlanetSystem: 'Earth',
    selectedBodyId: 'moon',
    newsIndex: 0,
    libModuleId: 'command',
    libActivityId: 'Pha',
    libSystem: 'Saturn',
    libBodyId: 'titan',
    crtOn: true,
    // Title setup state
    setupMissionId: 'research',
    setupShuttles: false,
    setupSponsors: true,
    setupAds: true,
    setupClassicNoUndo: false,
    setupPlayers: [
      { name: 'Commander', mode: 'human' },
      { name: 'ARIA-7', mode: 'ai' },
      { name: 'VECTRA', mode: 'off' },
      { name: 'ORION', mode: 'off' }
    ]
  };

  // ======================== BOOT & EVENT WIRING ========================
  function init() {
    document.querySelectorAll('.top-menu-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (ui.screen !== 'game') return;
        SFX().click();
        ui.topMenu = btn.dataset.topmenu;
        if (ui.topMenu === 'tools' && !['stations', 'commerce', 'research', 'shuttles', 'planets', 'players'].includes(ui.view)) {
          ui.view = 'stations';
        } else if (ui.topMenu === 'goodies' && !['bank', 'trade', 'saveload'].includes(ui.view)) {
          ui.view = 'bank';
        } else if (ui.topMenu === 'view' && !['news', 'income', 'winning', 'modsummary', 'missions', 'lib_modules', 'lib_activities', 'lib_orbits', 'lib_classes'].includes(ui.view)) {
          ui.view = 'news';
        }
        render();
      });
    });

    document.getElementById('modal-close-btn').addEventListener('click', closeModal);
    document.getElementById('modal-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'modal-backdrop') closeModal();
    });

    document.getElementById('import-file-input').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const loaded = Store().importJsonText(reader.result);
          loadStateIntoGame(loaded, 'Imported Mission Disk from JSON!');
          closeModal();
        } catch (err) {
          setStatus('Import failed: ' + err.message, 'err');
          SFX().error();
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    // Global Keyboard Controls (R=Rotate, Esc=Cancel Place, G=Bulk Status, Shift+Arrows=Shift Station)
    window.addEventListener('keydown', (e) => {
      if (ui.screen !== 'game' || !state) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;

      if (e.key === 'r' || e.key === 'R') {
        if (ui.view === 'stations' && ui.mode === 'place' && ui.placingDefId) {
          ui.placingRotation = (ui.placingRotation + 90) % 360;
          SFX().rotate();
          render();
        }
      } else if (e.key === 'Escape') {
        if (ui.mode === 'place') {
          ui.mode = 'inspect';
          ui.placingDefId = null;
          SFX().click();
          render();
        } else {
          closeModal();
        }
      } else if ((e.key === 'g' || e.key === 'G') && ui.view === 'stations' && ui.selectedModuleUid) {
        const st = getActiveStation();
        const pm = st && st.modules.find(m => m.uid === ui.selectedModuleUid);
        if (pm) {
          const res = dispatch({ type: 'BULK_SET_STATUS', defId: pm.defId, status: pm.status });
          if (res.ok) {
            SFX().dock();
            setStatus(`Applied '${pm.status}' to all ${res.count} ${window.EOS.MODULE_BY_ID[pm.defId].name} module(s).`, 'ok');
          }
        }
      } else if (e.shiftKey && ui.view === 'stations') {
        const map = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
        if (map[e.key]) {
          e.preventDefault();
          const [dx, dy] = map[e.key];
          const res = dispatch({ type: 'SHIFT_STATION', stationId: ui.selectedStationId, dx, dy });
          if (res.ok) SFX().rotate(); else SFX().error();
        }
      }
    });

    render();
    startStarfieldLoop();
  }

  function startStarfieldLoop() {
    let lastDraw = 0;
    function tick(now) {
      if (now - lastDraw >= 45) { // ~22 fps crisp 8-bit star drift
        lastDraw = now;
        const t = now / 1000;
        if (ui.screen === 'title') {
          const tc = document.getElementById('title-canvas');
          if (tc) Spr().renderTitleCanvas(tc, t);
        } else if (ui.screen === 'game' && ui.view === 'stations') {
          const sc = document.getElementById('station-canvas');
          const st = getActiveStation();
          if (sc && st) Spr().renderStationCanvas(sc, st, ui, t);
        }
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function getActiveDirector() {
    if (!state) return null;
    return S().getDirector(state, state.activeDirectorId) || state.directors[0];
  }

  function getActiveStation() {
    const dir = getActiveDirector();
    if (!dir) return null;
    let st = dir.stations.find(s => s.id === ui.selectedStationId);
    if (!st && dir.stations.length > 0) {
      st = dir.stations[0];
      ui.selectedStationId = st.id;
    }
    return st || null;
  }

  function dispatch(action) {
    if (!state) return { ok: false, error: 'No active game.' };
    const full = { directorId: state.activeDirectorId, ...action };
    const res = S().dispatchAction(state, full);
    if (res.ok) {
      MP().sendAction(full);
      if (action.type === 'ADVANCE_QUARTER') {
        Store().autoSave(state);
        SFX().quarter();
        if (state.winnerId && !victoryShown) {
          victoryShown = true;
          stopAutoRun();
          SFX().victory();
          showVictoryModal();
        }
      }
    } else if (res.error) {
      setStatus(res.error, 'err');
      SFX().error();
    }
    render();
    return res;
  }

  function setStatus(msg, kind) {
    const el = document.getElementById('status-msg');
    if (!el) return;
    el.textContent = msg;
    el.className = kind === 'err' ? 'err' : (kind === 'ok' ? 'ok' : '');
  }

  function openModal(title, html) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = html;
    document.getElementById('modal-backdrop').classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('modal-backdrop').classList.add('hidden');
  }

  function stopAutoRun() {
    if (autoRunTimer) {
      clearInterval(autoRunTimer);
      autoRunTimer = null;
    }
  }

  function toggleAutoRun() {
    if (autoRunTimer) {
      stopAutoRun();
      setStatus('AI Auto-Run paused.', 'ok');
      render();
    } else {
      autoRunTimer = setInterval(() => {
        if (!state || ui.screen !== 'game') { stopAutoRun(); return; }
        if (state.winnerId && !state.continueSandbox) { stopAutoRun(); return; }
        dispatch({ type: 'ADVANCE_QUARTER' });
      }, 900);
      setStatus('AI Auto-Run engaged (stepping 1 quarter/sec)...', 'ok');
      render();
    }
  }

  function loadStateIntoGame(loadedState, statusMsg) {
    stopAutoRun();
    state = loadedState;
    victoryShown = !!state.winnerId;
    SFX().setEnabled(state.options.sound);
    ui.screen = 'game';
    ui.topMenu = 'tools';
    ui.view = 'stations';
    ui.mode = 'inspect';
    ui.placingDefId = null;
    ui.selectedModuleUid = null;
    const d = getActiveDirector();
    ui.selectedStationId = d && d.stations[0] ? d.stations[0].id : null;
    setStatus(statusMsg || `Loaded ${window.EOS.MISSION_BY_ID[state.missionId].name} (${window.EOS.formatQuarter(state.quarter)}).`, 'ok');
    render();
  }

  function startNewMission() {
    const players = ui.setupPlayers
      .filter(p => p.mode !== 'off')
      .map(p => ({ name: p.name.trim() || 'Director', isAI: p.mode === 'ai' }));
    if (players.length === 0) {
      setStatus('Enable at least 1 Human or AI Director!', 'err');
      SFX().error();
      return;
    }
    const newState = S().createInitialState({
      missionId: ui.setupMissionId,
      players,
      shuttles: ui.setupShuttles,
      sponsors: ui.setupSponsors,
      ads: ui.setupAds,
      classicNoUndo: ui.setupClassicNoUndo,
      sound: SFX().isEnabled()
    });
    Store().autoSave(newState);
    SFX().launch();
    loadStateIntoGame(newState, `Mission '${window.EOS.MISSION_BY_ID[newState.missionId].name}' launched! Spring 1996.`);
  }

  function showVictoryModal() {
    const winner = state.directors.find(d => d.id === state.winnerId);
    const rows = state.directors.map(d => `
      <tr>
        <td><b>${esc(d.name)}</b> ${d.isAI ? '<span class="badge research">AI</span>' : ''}</td>
        <td class="num">${S().getTotalTechPoints(d)}</td>
        <td class="num">${d.missionPoints}</td>
        <td class="num">${d.cash.toFixed(1)}</td>
        <td class="num">${d.stations.length}</td>
      </tr>
    `).join('');
    openModal('FEDERATION MISSION REPORT — VICTORY!', `
      <div class="retro-box dark">
        <div style="font-size:15px;color:#96f296;font-weight:bold;margin-bottom:6px;">
          ${winner ? `WINNER: ${esc(winner.name).toUpperCase()}` : 'MISSION ENDED'}
        </div>
        <div>${esc(state.winReason || '')}</div>
        <div class="text-light-muted mt-6">Completed: ${window.EOS.formatQuarter(state.winQuarter || state.quarter)}</div>
      </div>
      <table class="retro-table mb-6">
        <thead><tr><th>Director</th><th class="num">Tech Pts</th><th class="num">Mission Pts</th><th class="num">Cash</th><th class="num">Stations</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="flex-row">
        <button class="retro-btn primary" id="btn-vic-sandbox">Continue Playing (Sandbox)</button>
        <button class="retro-btn" id="btn-vic-title">New Mission / Title</button>
      </div>
    `);
    document.getElementById('btn-vic-sandbox').onclick = () => {
      state.continueSandbox = true;
      closeModal();
      setStatus('Continuing in unlimited Sandbox Mode!', 'ok');
      render();
    };
    document.getElementById('btn-vic-title').onclick = () => {
      stopAutoRun();
      ui.screen = 'title';
      closeModal();
      render();
    };
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ======================== MASTER RENDER ========================
  function render() {
    document.body.classList.toggle('crt-on', ui.crtOn);

    // Highlight top menu buttons
    document.querySelectorAll('.top-menu-btn').forEach(btn => {
      btn.classList.toggle('active', ui.screen === 'game' && btn.dataset.topmenu === ui.topMenu);
      btn.disabled = ui.screen !== 'game';
    });

    if (ui.screen === 'title') {
      renderTitleScreen();
    } else {
      renderTopInfoBar();
      renderBottomControls();
      renderGameScreen();
    }
  }

  // ======================== TITLE & MISSION SETUP SCREEN ========================
  function renderTitleScreen() {
    const mission = window.EOS.MISSION_BY_ID[ui.setupMissionId];
    document.getElementById('top-info-bar').innerHTML = `
      <span><b>SPACE STATIONS (SS)</b> — 8-Bit Retro Space Program Simulation</span>
      <span class="info-pill dark">1-4 DIRECTORS • HUMAN / AI / SPECTATE</span>
    `;
    document.getElementById('left-win-title').textContent = 'SS — SPACE STATIONS';
    document.getElementById('left-win-meta').textContent = mission.difficulty;
    document.getElementById('right-win-title').textContent = 'MISSIONS & ROSTER';
    document.getElementById('right-win-meta').textContent = 'SETUP';

    const left = document.getElementById('left-win-body');
    left.className = 'win-body space-dark';
    const slots = Store().listSlots().filter(s => s.meta);

    left.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:10px;align-items:center;">
        <canvas id="title-canvas" width="460" height="245" style="width:100%;max-width:480px;border:2px solid #fff;"></canvas>
        <div class="retro-box dark" style="width:100%;">
          <div class="flex-between mb-6">
            <b style="color:#96f296;font-size:14px;">MISSION PROFILE: ${esc(mission.name.toUpperCase())}</b>
            <span class="badge sponsor">${esc(mission.difficulty)}</span>
          </div>
          <p style="margin:0 0 8px;">${esc(mission.summary)}</p>
          <div style="color:#969cff;font-size:12px;"><b>Director Hint:</b> ${esc(mission.hint)}</div>
          <div class="text-light-muted mt-6">
            Start: Spring 1996 • Starting Cash: ${mission.startingCash} cr •
            Deadline: ${mission.maxQuarters ? window.EOS.formatQuarter(mission.maxQuarters) : 'First to Complete'}
          </div>
        </div>
        ${slots.length ? `
          <div class="retro-box dark" style="width:100%;">
            <div class="flex-between mb-6">
              <b style="color:#f5e663;">SAVED MISSION DISKS (${slots.length})</b>
              <button class="retro-btn small" id="btn-title-import">Import .JSON</button>
            </div>
            <div style="display:flex;flex-direction:column;gap:4px;">
              ${slots.map(s => `
                <div class="flex-between" style="border-bottom:1px solid #2b2e44;padding:3px 0;">
                  <span><b>${esc(s.name)}</b>: ${esc(s.meta.missionName)} (${esc(s.meta.dateStr)}) — ${esc(s.meta.directors)}</span>
                  <button class="retro-btn small primary" data-load-slot="${s.slotId}">Load</button>
                </div>
              `).join('')}
            </div>
          </div>
        ` : `
          <div class="flex-row" style="width:100%;justify-content:flex-end;">
            <button class="retro-btn small" id="btn-title-import">Import Mission Disk (.JSON)</button>
          </div>
        `}
      </div>
    `;

    Spr().renderTitleCanvas(document.getElementById('title-canvas'));

    left.querySelectorAll('[data-load-slot]').forEach(btn => {
      btn.onclick = () => {
        const rec = Store().loadSlot(btn.dataset.loadSlot);
        if (rec && rec.state) {
          SFX().dock();
          loadStateIntoGame(rec.state);
        }
      };
    });
    const impBtn = document.getElementById('btn-title-import');
    if (impBtn) impBtn.onclick = () => document.getElementById('import-file-input').click();

    // Right window: Mission list + 1-4 Director roster + Launch
    const right = document.getElementById('right-win-body');
    right.className = 'win-body';
    right.innerHTML = `
      <div class="cmd-section-title">1. Select Mission (Appendix D)</div>
      <div class="cmd-list mb-6">
        ${window.EOS.MISSIONS.map((m, i) => `
          <button class="cmd-item ${ui.setupMissionId === m.id ? 'selected' : ''}" data-pick-mission="${m.id}">
            <span>${i + 1}. ${esc(m.name)}</span>
            <span style="font-size:11px;opacity:0.85;">${m.maxQuarters ? `${m.maxQuarters / 4} yrs` : 'Race'}</span>
          </button>
        `).join('')}
      </div>

      <div class="cmd-section-title">2. Space Directors (1-4 Human / AI)</div>
      <div class="retro-box mt-6">
        <div class="flex-row mb-6">
          <button class="retro-btn small" id="preset-solo-ai">1P vs AI</button>
          <button class="retro-btn small" id="preset-solo">Solo</button>
          <button class="retro-btn small" id="preset-hotseat">2P Hot-Seat</button>
          <button class="retro-btn small accent" id="preset-all-ai">3 AI Spectate</button>
        </div>
        ${ui.setupPlayers.map((p, i) => `
          <div class="flex-between" style="margin-bottom:4px;">
            <input type="text" value="${esc(p.name)}" data-pname="${i}" style="width:128px;" maxlength="16" />
            <select data-pmode="${i}">
              <option value="human" ${p.mode === 'human' ? 'selected' : ''}>Human</option>
              <option value="ai" ${p.mode === 'ai' ? 'selected' : ''}>Computer AI</option>
              <option value="off" ${p.mode === 'off' ? 'selected' : ''}>Off</option>
            </select>
          </div>
        `).join('')}
      </div>

      <div class="cmd-section-title">3. Federation Options</div>
      <div class="retro-box mt-6" style="display:flex;flex-direction:column;gap:4px;">
        <label><input type="checkbox" id="opt-shuttles" ${ui.setupShuttles ? 'checked' : ''} /> <b>Shuttles ON</b> (1+ qtr payload manifests)</label>
        <label><input type="checkbox" id="opt-sponsors" ${ui.setupSponsors ? 'checked' : ''} /> <b>Sponsors ON</b> (&gt;50% R&amp;D upkeep paid)</label>
        <label><input type="checkbox" id="opt-ads" ${ui.setupAds ? 'checked' : ''} /> <b>Advertising ON</b> (permanent market ads)</label>
        <label><input type="checkbox" id="opt-classic" ${ui.setupClassicNoUndo ? 'checked' : ''} /> <b>Classic No-Undo</b> (1987 irreversible build)</label>
      </div>

      <button class="retro-btn primary" id="btn-launch-mission" style="width:100%;padding:9px;font-size:14px;">
        ▶ LAUNCH MISSION: ${esc(mission.name.toUpperCase())}
      </button>
    `;

    right.querySelectorAll('[data-pick-mission]').forEach(btn => {
      btn.onclick = () => {
        SFX().click();
        ui.setupMissionId = btn.dataset.pickMission;
        ui.setupShuttles = !!window.EOS.MISSION_BY_ID[ui.setupMissionId].shuttlesDefault;
        render();
      };
    });
    right.querySelectorAll('[data-pname]').forEach(inp => {
      inp.onchange = () => { ui.setupPlayers[Number(inp.dataset.pname)].name = inp.value; };
    });
    right.querySelectorAll('[data-pmode]').forEach(sel => {
      sel.onchange = () => { ui.setupPlayers[Number(sel.dataset.pmode)].mode = sel.value; SFX().click(); };
    });

    document.getElementById('preset-solo-ai').onclick = () => {
      ui.setupPlayers = [
        { name: 'Commander', mode: 'human' }, { name: 'ARIA-7', mode: 'ai' },
        { name: 'VECTRA', mode: 'off' }, { name: 'ORION', mode: 'off' }
      ];
      SFX().click(); render();
    };
    document.getElementById('preset-solo').onclick = () => {
      ui.setupPlayers = [
        { name: 'Commander', mode: 'human' }, { name: 'ARIA-7', mode: 'off' },
        { name: 'VECTRA', mode: 'off' }, { name: 'ORION', mode: 'off' }
      ];
      SFX().click(); render();
    };
    document.getElementById('preset-hotseat').onclick = () => {
      ui.setupPlayers = [
        { name: 'Director 1', mode: 'human' }, { name: 'Director 2', mode: 'human' },
        { name: 'ARIA-7', mode: 'off' }, { name: 'ORION', mode: 'off' }
      ];
      SFX().click(); render();
    };
    document.getElementById('preset-all-ai').onclick = () => {
      ui.setupPlayers = [
        { name: 'ARIA-7', mode: 'ai' }, { name: 'VECTRA', mode: 'ai' },
        { name: 'ORION', mode: 'ai' }, { name: 'HELIOS', mode: 'off' }
      ];
      SFX().click(); render();
    };

    document.getElementById('opt-shuttles').onchange = (e) => { ui.setupShuttles = e.target.checked; };
    document.getElementById('opt-sponsors').onchange = (e) => { ui.setupSponsors = e.target.checked; };
    document.getElementById('opt-ads').onchange = (e) => { ui.setupAds = e.target.checked; };
    document.getElementById('opt-classic').onchange = (e) => { ui.setupClassicNoUndo = e.target.checked; };
    document.getElementById('btn-launch-mission').onclick = startNewMission;

    document.getElementById('bottom-controls').innerHTML = `
      <button class="retro-btn small" id="btn-crt-title">CRT: ${ui.crtOn ? 'ON' : 'OFF'}</button>
      <button class="retro-btn small" id="btn-sfx-title">SFX: ${SFX().isEnabled() ? 'ON' : 'OFF'}</button>
    `;
    document.getElementById('btn-crt-title').onclick = () => { ui.crtOn = !ui.crtOn; render(); };
    document.getElementById('btn-sfx-title').onclick = () => { SFX().setEnabled(!SFX().isEnabled()); SFX().click(); render(); };
  }

  // ======================== TOP & BOTTOM GAME BARS ========================
  function renderTopInfoBar() {
    const dir = getActiveDirector();
    const mission = window.EOS.MISSION_BY_ID[state.missionId];
    const deadline = mission.maxQuarters ? ` / ${window.EOS.formatQuarter(mission.maxQuarters)}` : '';
    const bar = document.getElementById('top-info-bar');
    bar.innerHTML = `
      <div class="flex-row">
        <span class="info-pill dark">${window.EOS.formatQuarter(state.quarter)}${deadline}</span>
        <span class="info-pill ${dir.isAI ? 'ai-tag' : ''}">${esc(dir.name)}${dir.isAI ? ' [AI]' : ''}</span>
        <span class="info-pill cash">COH: ${dir.cash.toFixed(1)}</span>
        ${dir.savings > 0 ? `<span class="info-pill">SAV: ${dir.savings.toFixed(1)}</span>` : ''}
        ${dir.loan > 0 ? `<span class="info-pill debt">LOAN: ${dir.loan.toFixed(1)}</span>` : ''}
        <span class="info-pill">TECH: ${S().getTotalTechPoints(dir)}</span>
        ${state.missionId === 'search_life' ? `<span class="info-pill">PTS: ${dir.missionPoints}</span>` : ''}
      </div>
      <div class="flex-row">
        ${state.directors.some(d => d.isAI) ? `
          <button class="retro-btn small accent" id="btn-autorun">${autoRunTimer ? '⏸ Pause AI' : '▶ Auto AI'}</button>
        ` : ''}
        <button class="retro-btn small primary" id="btn-next-qtr">Next Quarter ▶</button>
      </div>
    `;
    const ar = document.getElementById('btn-autorun');
    if (ar) ar.onclick = toggleAutoRun;
    document.getElementById('btn-next-qtr').onclick = () => {
      dispatch({ type: 'ADVANCE_QUARTER' });
      setStatus(`Advanced to ${window.EOS.formatQuarter(state.quarter)}. Check SS News & Income!`, 'ok');
    };
  }

  function renderBottomControls() {
    const bc = document.getElementById('bottom-controls');
    bc.innerHTML = `
      <span class="text-muted">Keys: [R] Rotate • [G] Bulk Status • [Shift+Arrows] Shift Grid</span>
      <button class="retro-btn small" id="btn-quick-save">Save Disk</button>
      <button class="retro-btn small" id="btn-crt-game">CRT:${ui.crtOn ? 'ON' : 'OFF'}</button>
    `;
    document.getElementById('btn-quick-save').onclick = () => {
      ui.topMenu = 'goodies'; ui.view = 'saveload'; SFX().click(); render();
    };
    document.getElementById('btn-crt-game').onclick = () => { ui.crtOn = !ui.crtOn; render(); };
  }

  // ======================== MAIN GAME SCREEN DISPATCH ========================
  function renderGameScreen() {
    const dir = getActiveDirector();
    const right = document.getElementById('right-win-body');
    right.className = 'win-body';
    document.getElementById('right-win-meta').textContent = ui.topMenu.toUpperCase();

    // Render Right Navigation Sidebar according to topMenu + active view
    if (ui.topMenu === 'tools') renderToolsSidebar(right, dir);
    else if (ui.topMenu === 'goodies') renderGoodiesSidebar(right, dir);
    else renderViewSidebar(right, dir);

    // Render Left Main Station / Data Window
    const left = document.getElementById('left-win-body');
    switch (ui.view) {
      case 'stations':       renderStationsView(left, dir); break;
      case 'commerce':       renderCommerceView(left, dir); break;
      case 'research':       renderResearchView(left, dir); break;
      case 'shuttles':       renderShuttlesView(left, dir); break;
      case 'planets':        renderPlanetsView(left, dir); break;
      case 'players':        renderPlayersView(left, dir); break;
      case 'bank':           renderBankView(left, dir); break;
      case 'trade':          renderTradeView(left, dir); break;
      case 'saveload':       renderSaveLoadView(left, dir); break;
      case 'news':           renderNewsView(left); break;
      case 'income':         renderIncomeView(left, dir); break;
      case 'winning':        renderWinningView(left); break;
      case 'modsummary':     renderModuleSummaryView(left, dir); break;
      case 'missions':       renderMissionGoalView(left); break;
      case 'lib_modules':    renderLibModulesView(left); break;
      case 'lib_activities': renderLibActivitiesView(left); break;
      case 'lib_orbits':     renderLibOrbitsView(left); break;
      case 'lib_classes':    renderLibClassesView(left); break;
      default:               renderStationsView(left, dir);
    }
  }

  // ======================== SIDEBARS (RIGHT COMMAND WINDOW) ========================
  function renderToolsSidebar(el, dir) {
    const st = getActiveStation();
    document.getElementById('right-win-title').textContent = 'TOOLS MENU';

    const navItems = [
      { id: 'stations', icon: '🛰', label: `Stations (${dir.stations.length}/32)` },
      { id: 'commerce', icon: '$$', label: 'Commerce & Markets' },
      { id: 'research', icon: '⚗', label: 'Research & Tech Tree' },
      { id: 'shuttles', icon: '🚀', label: `Shuttles (${state.options.shuttles ? 'ON' : 'OFF'})` },
      { id: 'planets',  icon: '🪐', label: 'Planets, Fleet & Probes' },
      { id: 'players',  icon: '👤', label: `Players (${state.directors.length})` }
    ];

    let subHtml = '';
    if (ui.view === 'stations' && st) {
      subHtml = buildStationCommandSubpanel(dir, st);
    } else if (ui.view === 'commerce') {
      subHtml = buildCommerceSubpanel(dir);
    } else if (ui.view === 'research') {
      subHtml = buildResearchSubpanel(dir);
    } else if (ui.view === 'planets') {
      subHtml = buildPlanetsSubpanel();
    }

    el.innerHTML = `
      <div class="cmd-list mb-6">
        ${navItems.map(n => `
          <button class="cmd-item ${ui.view === n.id ? 'selected' : ''}" data-nav="${n.id}">
            <span>${n.icon} ${n.label}</span><span>›</span>
          </button>
        `).join('')}
      </div>
      ${subHtml}
    `;

    el.querySelectorAll('[data-nav]').forEach(btn => {
      btn.onclick = () => {
        SFX().click();
        ui.view = btn.dataset.nav;
        if (ui.view !== 'stations') ui.mode = 'inspect';
        render();
      };
    });

    if (ui.view === 'stations' && st) wireStationCommandSubpanel(el, dir, st);
    if (ui.view === 'commerce') wireCommerceSubpanel(el);
    if (ui.view === 'research') wireResearchSubpanel(el);
    if (ui.view === 'planets') wirePlanetsSubpanel(el);
  }

  function renderGoodiesSidebar(el) {
    document.getElementById('right-win-title').textContent = 'GOODIES MENU';
    el.innerHTML = `
      <div class="cmd-list mb-6">
        <button class="cmd-item ${ui.view === 'bank' ? 'selected' : ''}" data-gnav="bank"><span>🏦 SS Bank (7% / 10%)</span><span>›</span></button>
        <button class="cmd-item ${ui.view === 'trade' ? 'selected' : ''}" data-gnav="trade"><span>🤝 Trade (Cash/Tech/Mods)</span><span>›</span></button>
        <button class="cmd-item ${ui.view === 'saveload' ? 'selected' : ''}" data-gnav="saveload"><span>💾 Save / Load Mission Disk</span><span>›</span></button>
      </div>
      <div class="cmd-section-title">Simulation Toggles</div>
      <div class="cmd-list mb-6">
        <button class="cmd-item" data-tog="shuttles"><span>Shuttles Mode</span><span>${state.options.shuttles ? 'ON' : 'OFF'}</span></button>
        <button class="cmd-item" data-tog="sponsors"><span>Sponsors (&gt;50% R&amp;D)</span><span>${state.options.sponsors ? 'ON' : 'OFF'}</span></button>
        <button class="cmd-item" data-tog="ads"><span>Advertising</span><span>${state.options.ads ? 'ON' : 'OFF'}</span></button>
        <button class="cmd-item" data-tog="sound"><span>8-Bit Sound SFX</span><span>${state.options.sound ? 'ON' : 'OFF'}</span></button>
        <button class="cmd-item" data-tog="classicNoUndo"><span>Classic No-Undo</span><span>${state.options.classicNoUndo ? 'ON' : 'OFF'}</span></button>
        <button class="cmd-item" id="btn-goodie-crt"><span>CRT Scanlines</span><span>${ui.crtOn ? 'ON' : 'OFF'}</span></button>
      </div>
      <div class="cmd-section-title">Session</div>
      <div class="cmd-list">
        <button class="cmd-item" id="btn-export-json"><span>⬇ Export Mission Disk (.json)</span></button>
        <button class="cmd-item" id="btn-import-json"><span>⬆ Import Mission Disk (.json)</span></button>
        <button class="cmd-item" id="btn-back-title" style="color:#a8001c;"><span>⟲ Exit to Title Screen</span></button>
      </div>
    `;
    el.querySelectorAll('[data-gnav]').forEach(b => {
      b.onclick = () => { ui.view = b.dataset.gnav; SFX().click(); render(); };
    });
    el.querySelectorAll('[data-tog]').forEach(b => {
      b.onclick = () => {
        const res = dispatch({ type: 'TOGGLE_OPTION', option: b.dataset.tog });
        if (b.dataset.tog === 'sound' && res.ok) SFX().setEnabled(res.value);
        SFX().click();
      };
    });
    document.getElementById('btn-goodie-crt').onclick = () => { ui.crtOn = !ui.crtOn; SFX().click(); render(); };
    document.getElementById('btn-export-json').onclick = () => { Store().exportJson(state); setStatus('Exported Mission Disk JSON.', 'ok'); };
    document.getElementById('btn-import-json').onclick = () => document.getElementById('import-file-input').click();
    document.getElementById('btn-back-title').onclick = () => { stopAutoRun(); ui.screen = 'title'; render(); };
  }

  function renderViewSidebar(el) {
    document.getElementById('right-win-title').textContent = 'VIEW & LIBRARIES';
    const items = [
      { id: 'news',           label: `📰 SS News (${state.newsFeed.length})` },
      { id: 'income',         label: '📊 Income Summary' },
      { id: 'winning',        label: '🏆 Who Is Winning' },
      { id: 'modsummary',     label: '📋 Module Summary' },
      { id: 'missions',       label: '🎯 Mission Goal & Hints' },
      { id: 'lib_modules',    label: '📘 Module Library (39)' },
      { id: 'lib_activities', label: '📗 Activity Library (16)' },
      { id: 'lib_orbits',     label: '🪐 Orbit Library (Solar Sys)' },
      { id: 'lib_classes',    label: '🏛 Class & Recipe Library' }
    ];
    el.innerHTML = `
      <div class="cmd-list">
        ${items.map(it => `
          <button class="cmd-item ${ui.view === it.id ? 'selected' : ''}" data-vnav="${it.id}">
            <span>${it.label}</span><span>›</span>
          </button>
        `).join('')}
      </div>
    `;
    el.querySelectorAll('[data-vnav]').forEach(b => {
      b.onclick = () => { ui.view = b.dataset.vnav; SFX().click(); render(); };
    });
  }

  // ======================== 1. STATIONS VIEW & BUILDER ========================
  function buildStationCommandSubpanel(dir, st) {
    const canBuyNew = dir.loan <= 0.05 && dir.cash >= 250 && dir.stations.length < 32;
    const isModular = st.kind === 'FreeForm' || st.kind === 'Modular' || (st.kind === 'Cargoliner' && !st.transit);

    let placingBox = '';
    if (ui.mode === 'place' && ui.placingDefId) {
      const def = window.EOS.MODULE_BY_ID[ui.placingDefId];
      const buyCost = S().getBuyCost(state, def.id);
      const opCost = S().getOpCost(state, def.id);
      const stock = dir.deliveredShuttleCargo[def.id] || 0;
      placingBox = `
        <div class="cmd-section-title">Placing: ${esc(def.name)}</div>
        <div class="retro-box mt-6">
          <div style="display:flex;gap:8px;align-items:center;">
            <canvas id="place-preview-canvas" width="224" height="176" style="width:112px;height:88px;border:2px solid #101118;background:#0b0c12;flex-shrink:0;"></canvas>
            <div style="font-size:11px;">
              <div><b>${state.options.shuttles ? `In LEO Bay: ${stock}` : `Buy: ${buyCost.toFixed(1)} cr`}</b></div>
              <div>Op: ${opCost.toFixed(1)} cr/qtr • Mass: ${def.mass}t</div>
              <div>Life: ${fmtSigned(def.life)} | GGym: ${fmtSigned(def.ggym)}</div>
              <div>Power: ${fmtSigned(def.power)} | Base Chrg: ${def.baseCharge || '-'}</div>
              ${def.activities.length ? `<div>Acts: <b>${def.activities.join(', ')}</b></div>` : ''}
            </div>
          </div>
          <div class="flex-row mt-6">
            <button class="retro-btn small accent" id="btn-rot-mod">Rotate 90° (R)</button>
            <button class="retro-btn small" id="btn-cancel-place">Done Placing</button>
          </div>
        </div>
      `;
    }

    // Module picker grouped cleanly
    let pickerHtml = '';
    if (isModular && st.orbitBodyId === 'earth') {
      const unlocked = window.EOS.MODULES.filter(m => S().hasTech(dir, m));
      const groups = [
        { title: 'Support Modules', list: unlocked.filter(m => m.category === 'Support') },
        { title: 'Commerce / Research', list: unlocked.filter(m => m.category === 'CommerceResearch') },
        { title: 'Propulsion & Cargoliner Cargo', list: unlocked.filter(m => m.category === 'Propulsion' || m.category === 'Cargo') }
      ];
      pickerHtml = `
        <div class="cmd-section-title">New Module (Click to Dock)</div>
        <div style="max-height:230px;overflow-y:auto;border:1px solid #101118;margin-top:4px;">
          ${groups.map(gr => gr.list.length ? `
            <div style="background:#101118;color:#f5e663;padding:2px 6px;font-size:10px;text-transform:uppercase;">${gr.title}</div>
            ${gr.list.map(m => {
              const cost = S().getBuyCost(state, m.id);
              const stock = dir.deliveredShuttleCargo[m.id] || 0;
              const rightTxt = state.options.shuttles ? `[${stock}] ${m.mass}t` : `${cost.toFixed(1)} cr`;
              const dim = state.options.shuttles ? stock <= 0 : dir.cash < cost;
              return `
                <button class="cmd-item ${ui.mode === 'place' && ui.placingDefId === m.id ? 'selected' : ''} ${dim ? 'locked' : ''}" data-pick-mod="${m.id}">
                  <span>${esc(m.name)}</span><span>${rightTxt}</span>
                </button>
              `;
            }).join('')}
          ` : '').join('')}
        </div>
      `;
    }

    return `
      <div class="cmd-section-title">Your Stations (${dir.stations.length}/32)</div>
      <div class="cmd-list mb-6" style="max-height:130px;overflow-y:auto;border:1px solid #101118;margin-top:4px;">
        ${dir.stations.map(s => {
          const cls = G().evaluateStationClasses(s);
          const body = window.EOS.BODY_BY_ID[s.orbitBodyId];
          return `
            <button class="cmd-item ${st.id === s.id ? 'selected' : ''}" data-pick-st="${s.id}">
              <span>${esc(s.name)} (${esc(cls.primary)})</span>
              <span style="font-size:10px;">${s.transit ? '→ ' + window.EOS.BODY_BY_ID[s.transit.destBodyId].name : body.name}</span>
            </button>
          `;
        }).join('')}
      </div>
      <div class="flex-row mb-6">
        <button class="retro-btn small primary" id="btn-new-station" ${canBuyNew ? '' : 'title="Need 0 bank loans and 250+ cr COH"'}>+ New Station</button>
        ${!state.options.classicNoUndo && dir.undoStack.length > 0 ? `<button class="retro-btn small danger" id="btn-undo-place">Undo Place</button>` : ''}
      </div>
      ${placingBox}
      ${pickerHtml}
    `;
  }

  function wireStationCommandSubpanel(el, dir, st) {
    el.querySelectorAll('[data-pick-st]').forEach(b => {
      b.onclick = () => {
        ui.selectedStationId = b.dataset.pickSt;
        ui.selectedModuleUid = null;
        ui.mode = 'inspect';
        SFX().click();
        render();
      };
    });
    const nsBtn = document.getElementById('btn-new-station');
    if (nsBtn) nsBtn.onclick = () => {
      const res = dispatch({ type: 'CREATE_STATION' });
      if (res.ok) {
        ui.selectedStationId = res.stationId;
        ui.mode = 'inspect';
        SFX().dock();
        setStatus('Licensed new Free Form station in LEO!', 'ok');
      }
    };
    const undoBtn = document.getElementById('btn-undo-place');
    if (undoBtn) undoBtn.onclick = () => {
      const res = dispatch({ type: 'UNDO_LAST_PLACEMENT' });
      if (res.ok) { SFX().rotate(); setStatus('Undid last module placement and refunded cost.', 'ok'); }
    };
    el.querySelectorAll('[data-pick-mod]').forEach(b => {
      b.onclick = () => {
        ui.mode = 'place';
        ui.placingDefId = b.dataset.pickMod;
        ui.placingRotation = 0;
        ui.selectedModuleUid = null;
        SFX().click();
        render();
      };
    });
    const rotBtn = document.getElementById('btn-rot-mod');
    if (rotBtn) rotBtn.onclick = () => { ui.placingRotation = (ui.placingRotation + 90) % 360; SFX().rotate(); render(); };
    const canBtn = document.getElementById('btn-cancel-place');
    if (canBtn) canBtn.onclick = () => { ui.mode = 'inspect'; ui.placingDefId = null; SFX().click(); render(); };

    const pCanvas = document.getElementById('place-preview-canvas');
    if (pCanvas && ui.placingDefId) {
      Spr().renderModulePreview(pCanvas, ui.placingDefId, ui.placingRotation, 'Active');
    }
  }

  function renderStationsView(el, dir) {
    const st = getActiveStation();
    if (!st) return;
    const res = G().evaluateResources(st);
    const cls = G().evaluateStationClasses(st);
    const body = window.EOS.BODY_BY_ID[st.orbitBodyId];

    document.getElementById('left-win-title').textContent = `STATION ${st.name} — ${cls.primary.toUpperCase()}`;
    document.getElementById('left-win-meta').textContent = st.transit
      ? `IN TRANSIT → ${window.EOS.BODY_BY_ID[st.transit.destBodyId].name} (ETA ${window.EOS.formatQuarter(st.transit.arrivalQuarter)})`
      : `${body.name.toUpperCase()} • ${cls.specs.length ? cls.specs.join(', ') : (res.operational ? 'OPERATIONAL' : 'NEEDS SUPPORT')}`;

    el.className = 'win-body space-dark';

    // Selected module inspector panel
    let selHtml = '';
    if (st.kind === 'Advanced') {
      selHtml = buildAdvancedStationPanel(dir, st);
    } else {
      const pm = st.modules.find(m => m.uid === ui.selectedModuleUid);
      if (pm) {
        const def = window.EOS.MODULE_BY_ID[pm.defId];
        const statuses = def.category === 'CommerceResearch'
          ? ['Commerce', 'Research', 'Inactive']
          : ['Active', 'Inactive'];
        selHtml = `
          <div class="retro-box" style="margin:8px 0 0;color:#101118;">
            <div class="flex-between mb-6">
              <b>${esc(def.name)}</b>
              <span class="badge ${pm.status.toLowerCase()}">${pm.status}</span>
            </div>
            <div class="text-muted mb-6">${esc(def.desc)}</div>
            <div class="flex-row">
              ${statuses.map(s => `
                <button class="retro-btn small ${pm.status === s ? 'primary' : ''}" data-set-st="${s}">${s}</button>
              `).join('')}
              <button class="retro-btn small accent" id="btn-bulk-st" title="Hotkey G">Apply '${pm.status}' to ALL ${esc(def.shortName)} (G)</button>
            </div>
          </div>
        `;
      } else if (st.modules.length === 0) {
        selHtml = `
          <div class="retro-box" style="margin:8px 0 0;color:#101118;">
            <b>FREE FORM STATION — CHOOSE PATH:</b>
            <div class="text-muted mb-6">
              1) <b>Build Modular Station:</b> Select <b>Command</b>, <b>Logistics</b>, <b>Station Power</b>, <b>Life A/B</b>, <b>Galley &amp; Gym</b>, and <b>Connectors</b> on the right to dock on the 12x11 grid.<br/>
              2) <b>OR Convert to Advanced Station:</b> Turn this empty shell into a Dry Dock, Space Hospital, Settlement, Ore Mine, Catcher, Plants, Space Colony, or Jupiter Explorer!
            </div>
            <div class="flex-row">
              <select id="sel-adv-class">
                ${Object.values(window.EOS.ADVANCED_CLASSES).map(a => `<option value="${a.id}">${esc(a.name)} (${a.placement})</option>`).join('')}
              </select>
              <select id="sel-adv-body">
                ${window.EOS.SOLAR_SYSTEM.map(b => `<option value="${b.id}" ${b.id === 'earth' ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
              </select>
              <button class="retro-btn small accent" id="btn-conv-adv">Convert to Advanced</button>
            </div>
          </div>
        `;
      } else {
        // Helpful Starter Checklist + Cargoliner conversion bar
        const missing = [];
        if (!res.hasCommand) missing.push('Command');
        if (!res.hasLogistics) missing.push('Logistics');
        if (res.powerProd <= 0) missing.push('Station Power / Solar');
        if (res.lifeProd <= 0) missing.push('Life A/B');
        if (res.ggymProd <= 0) missing.push('Galley & Gym');

        const cargoCounts = G().getLoadedCargo(st);
        const totalCargo = Object.values(cargoCounts).reduce((a, b) => a + b, 0);

        selHtml = `
          <div class="retro-box" style="margin:8px 0 0;color:#101118;">
            ${missing.length ? `
              <div style="color:#a8001c;font-weight:bold;margin-bottom:4px;">Missing Support for Operational Status: ${missing.join(', ')}</div>
            ` : `
              <div style="color:#116622;font-weight:bold;margin-bottom:4px;">
                Station Operational! Click any module on the grid to toggle Commerce / Research / Inactive.
              </div>
            `}
            <div class="flex-between">
              <div class="flex-row">
                <span class="badge commerce">Green = Commerce</span>
                <span class="badge research">Blue = Research</span>
                <span class="badge support">White = Support</span>
              </div>
              <div class="flex-row">
                <button class="retro-btn small" data-shift="0,-1" title="Shift Up">↑</button>
                <button class="retro-btn small" data-shift="0,1" title="Shift Down">↓</button>
                <button class="retro-btn small" data-shift="-1,0" title="Shift Left">←</button>
                <button class="retro-btn small" data-shift="1,0" title="Shift Right">→</button>
              </div>
            </div>
            ${st.kind === 'Modular' && res.hasPropulsion ? `
              <div class="flex-row mt-6" style="border-top:1px solid #ccc;padding-top:6px;">
                <span>Propulsion ready (${totalCargo} cargo loaded).</span>
                <button class="retro-btn small primary" id="btn-to-cargoliner">Convert to Cargoliner</button>
              </div>
            ` : ''}
            ${st.kind === 'Cargoliner' ? `
              <div class="flex-between mt-6" style="border-top:1px solid #ccc;padding-top:6px;">
                <span><b>CARGOLINER</b> • Fuel: ${st.fuel}/20 • Cargo: ${totalCargo} mod(s)</span>
                ${!st.transit ? `
                  <div class="flex-row">
                    <select id="sel-liner-dest">
                      ${window.EOS.SOLAR_SYSTEM.filter(b => b.id !== st.orbitBodyId).map(b =>
                        `<option value="${b.id}">${esc(b.name)} (${S().computeTransitQuarters(st.orbitBodyId, b.id, false)}q, ${S().computeFuelCost(st.orbitBodyId, b.id)}f)</option>`
                      ).join('')}
                    </select>
                    <button class="retro-btn small primary" id="btn-launch-liner">Launch!</button>
                    ${st.orbitBodyId === 'earth' ? `<button class="retro-btn small" id="btn-liner-mod">Revert to Class 2</button>` : ''}
                  </div>
                ` : `<span>In transit...</span>`}
              </div>
            ` : ''}
          </div>
        `;
      }
    }

    el.innerHTML = `
      <div class="canvas-stage">
        <canvas id="station-canvas" width="768" height="704"></canvas>
      </div>
      <div class="station-hud-strip">
        <div class="res-meter">
          <span class="${res.lifeNet >= 0 ? 'res-ok' : 'res-bad'}">LIFE: ${res.lifeProd - res.lifeUse >= 0 ? '+' : ''}${res.lifeNet} (${res.lifeUse}/${res.lifeProd})</span>
          <span class="${res.ggymNet >= 0 ? 'res-ok' : 'res-bad'}">GGYM: ${res.ggymNet >= 0 ? '+' : ''}${res.ggymNet} (${res.ggymUse}/${res.ggymProd})</span>
          <span class="${res.powerNet >= 0 ? 'res-ok' : 'res-bad'}">PWR: ${res.powerNet >= 0 ? '+' : ''}${res.powerNet} (${res.powerUse}/${res.powerProd})</span>
          <span>CREW: ${res.crew}</span>
        </div>
        <div>${st.modules.length} MODS</div>
      </div>
      ${selHtml}
    `;

    const canvas = document.getElementById('station-canvas');
    Spr().renderStationCanvas(canvas, st, ui);

    // Interactive Canvas hover & click!
    const tileSize = Math.floor(canvas.width / window.EOS.GRID_W);
    function eventToCell(e) {
      const rect = canvas.getBoundingClientRect();
      const sx = (e.clientX - rect.left) * (canvas.width / rect.width);
      const sy = (e.clientY - rect.top) * (canvas.height / rect.height);
      const x = Math.floor(sx / tileSize);
      const y = Math.floor(sy / tileSize);
      if (x < 0 || x >= window.EOS.GRID_W || y < 0 || y >= window.EOS.GRID_H) return null;
      return { x, y };
    }

    canvas.onmousemove = (e) => {
      if (ui.mode !== 'place' || st.kind === 'Advanced') return;
      const cell = eventToCell(e);
      if (!cell || (ui.hoverCell && ui.hoverCell.x === cell.x && ui.hoverCell.y === cell.y)) return;
      ui.hoverCell = cell;
      Spr().renderStationCanvas(canvas, st, ui);
    };
    canvas.onmouseleave = () => {
      if (ui.hoverCell) { ui.hoverCell = null; Spr().renderStationCanvas(canvas, st, ui); }
    };
    canvas.onclick = (e) => {
      const cell = eventToCell(e);
      if (!cell || st.kind === 'Advanced') return;
      if (ui.mode === 'place' && ui.placingDefId) {
        const res = dispatch({
          type: 'PLACE_MODULE',
          stationId: st.id,
          defId: ui.placingDefId,
          x: cell.x,
          y: cell.y,
          rotation: ui.placingRotation
        });
        if (res.ok) {
          SFX().dock();
          setStatus(`Docked ${window.EOS.MODULE_BY_ID[ui.placingDefId].name} at (${cell.x}, ${cell.y})!`, 'ok');
        }
      } else {
        const { map } = G().buildOccupancyMap(st);
        const hit = map[cell.y][cell.x];
        ui.selectedModuleUid = hit ? hit.uid : null;
        SFX().click();
        render();
      }
    };

    // Wire inspector & conversion buttons
    el.querySelectorAll('[data-set-st]').forEach(b => {
      b.onclick = () => {
        dispatch({ type: 'SET_MODULE_STATUS', stationId: st.id, moduleUid: ui.selectedModuleUid, status: b.dataset.setSt });
        SFX().click();
      };
    });
    const bulkBtn = document.getElementById('btn-bulk-st');
    if (bulkBtn) bulkBtn.onclick = () => {
      const pm = st.modules.find(m => m.uid === ui.selectedModuleUid);
      if (pm) {
        const r = dispatch({ type: 'BULK_SET_STATUS', defId: pm.defId, status: pm.status });
        if (r.ok) { SFX().dock(); setStatus(`Updated ${r.count} module(s) to ${pm.status}.`, 'ok'); }
      }
    };
    el.querySelectorAll('[data-shift]').forEach(b => {
      b.onclick = () => {
        const [dx, dy] = b.dataset.shift.split(',').map(Number);
        const r = dispatch({ type: 'SHIFT_STATION', stationId: st.id, dx, dy });
        if (r.ok) SFX().rotate();
      };
    });
    const convAdv = document.getElementById('btn-conv-adv');
    if (convAdv) {
      const selCls = document.getElementById('sel-adv-class');
      const selBody = document.getElementById('sel-adv-body');
      selCls.onchange = () => { selBody.value = window.EOS.ADVANCED_CLASSES[selCls.value].defaultBody; };
      selBody.value = window.EOS.ADVANCED_CLASSES[selCls.value].defaultBody;
      convAdv.onclick = () => {
        const r = dispatch({
          type: 'CONVERT_STATION_CLASS', stationId: st.id, targetKind: 'Advanced',
          advancedClass: selCls.value, orbitBodyId: selBody.value
        });
        if (r.ok) { SFX().dock(); setStatus(`Converted shell to ${window.EOS.ADVANCED_CLASSES[selCls.value].name}.`, 'ok'); }
      };
    }
    const toLiner = document.getElementById('btn-to-cargoliner');
    if (toLiner) toLiner.onclick = () => {
      const r = dispatch({ type: 'CONVERT_STATION_CLASS', stationId: st.id, targetKind: 'Cargoliner' });
      if (r.ok) { SFX().launch(); setStatus('Converted to Cargoliner! Choose a destination to launch.', 'ok'); }
    };
    const launchLiner = document.getElementById('btn-launch-liner');
    if (launchLiner) launchLiner.onclick = () => {
      const destId = document.getElementById('sel-liner-dest').value;
      const r = dispatch({ type: 'SET_STATION_DEST', stationId: st.id, destBodyId: destId });
      if (r.ok) { SFX().launch(); setStatus(`Cargoliner launched for ${window.EOS.BODY_BY_ID[destId].name}!`, 'ok'); }
    };
    const revMod = document.getElementById('btn-liner-mod');
    if (revMod) revMod.onclick = () => {
      const r = dispatch({ type: 'CONVERT_STATION_CLASS', stationId: st.id, targetKind: 'Modular' });
      if (r.ok) { SFX().click(); setStatus('Converted back to Class 2 Modular station for reloading.', 'ok'); }
    };

    wireAdvancedStationPanel(el, dir, st);
  }

  function buildAdvancedStationPanel(dir, st) {
    const adv = window.EOS.ADVANCED_CLASSES[st.advancedClass];
    const complete = G().isAdvancedComplete(st);
    const hasAnyDelivered = Object.values(st.cargoDelivered).some(v => v > 0);
    const body = window.EOS.BODY_BY_ID[st.orbitBodyId];

    const cargoRows = Object.entries(adv.cargo).map(([modId, req]) => {
      const def = window.EOS.MODULE_BY_ID[modId];
      const have = st.cargoDelivered[modId] || 0;
      const pct = Math.min(100, Math.round((have / req) * 100));
      const cost = S().getBuyCost(state, modId);
      const locked = !S().hasTech(dir, def);
      return `
        <tr>
          <td><b>${esc(def.name)}</b> ${locked ? `<span class="badge inactive">Need ${def.techPrereq.activity} ${window.EOS.formatTechLevel(def.techPrereq.level)}</span>` : ''}</td>
          <td class="num">${have} / ${req} (${pct}%)</td>
          <td class="num">${st.orbitBodyId === 'earth' ? `${cost.toFixed(1)} cr` : 'Cargoliner'}</td>
          <td>
            ${have < req ? `
              <button class="retro-btn small primary" data-deliv="${modId}" data-all="0">+1</button>
              <button class="retro-btn small accent" data-deliv="${modId}" data-all="1">All (G)</button>
            ` : `<span class="badge commerce">DONE</span>`}
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div class="retro-box" style="margin:8px 0 0;color:#101118;">
        <div class="flex-between mb-6">
          <b>${esc(adv.name)} — ${esc(body.name)} (${adv.placement})</b>
          <span class="badge ${complete ? 'commerce' : 'sponsor'}">${complete ? 'OPERATIONAL' : 'BUILDING'}</span>
        </div>
        <div class="text-muted mb-6">${esc(adv.desc)}</div>
        <table class="retro-table mb-6">
          <thead><tr><th>Required Cargo</th><th class="num">Delivered</th><th class="num">Source</th><th>Deliver</th></tr></thead>
          <tbody>
            ${cargoRows}
            ${adv.oreRequired > 0 ? `
              <tr>
                <td><b>Processed Lunar Ore</b> (Auto via Mine→Catcher→Mat→Fab)</td>
                <td class="num">${st.processedOreDelivered || 0} / ${adv.oreRequired}</td>
                <td class="num">Pipeline</td>
                <td>${(st.processedOreDelivered || 0) >= adv.oreRequired ? '<span class="badge commerce">DONE</span>' : 'Auto/Qtr'}</td>
              </tr>
            ` : ''}
          </tbody>
        </table>
        ${!hasAnyDelivered && st.advancedClass !== 'jupiter_explorer' ? `
          <div class="flex-row mb-6">
            <span>Change Target World:</span>
            <select id="sel-adv-retarget">
              ${window.EOS.SOLAR_SYSTEM.map(b => `<option value="${b.id}" ${b.id === st.orbitBodyId ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
            </select>
            <button class="retro-btn small" id="btn-adv-retarget">Set World</button>
          </div>
        ` : ''}
        ${st.advancedClass === 'jupiter_explorer' && complete && !st.transit ? `
          <div class="flex-row">
            <b>Launch Jupiter Explorer (2x speed, 0 fuel!):</b>
            <select id="sel-jup-dest">
              ${window.EOS.SOLAR_SYSTEM.filter(b => b.id !== st.orbitBodyId).map(b =>
                `<option value="${b.id}">${esc(b.name)} (${S().computeTransitQuarters(st.orbitBodyId, b.id, true)} qtr)</option>`
              ).join('')}
            </select>
            <button class="retro-btn small primary" id="btn-launch-jup">Launch Scout!</button>
          </div>
        ` : ''}
      </div>
    `;
  }

  function wireAdvancedStationPanel(el, dir, st) {
    if (st.kind !== 'Advanced') return;
    el.querySelectorAll('[data-deliv]').forEach(b => {
      b.onclick = () => {
        const r = dispatch({
          type: 'DELIVER_CARGO', stationId: st.id,
          defId: b.dataset.deliv, all: b.dataset.all === '1'
        });
        if (r.ok) { SFX().dock(); setStatus(`Delivered ${r.delivered} cargo module(s)!`, 'ok'); }
      };
    });
    const rt = document.getElementById('btn-adv-retarget');
    if (rt) rt.onclick = () => {
      const destId = document.getElementById('sel-adv-retarget').value;
      const r = dispatch({ type: 'SET_STATION_DEST', stationId: st.id, destBodyId: destId });
      if (r.ok) SFX().click();
    };
    const lj = document.getElementById('btn-launch-jup');
    if (lj) lj.onclick = () => {
      const destId = document.getElementById('sel-jup-dest').value;
      const r = dispatch({ type: 'SET_STATION_DEST', stationId: st.id, destBodyId: destId });
      if (r.ok) { SFX().launch(); setStatus(`Jupiter Explorer launched for ${window.EOS.BODY_BY_ID[destId].name}!`, 'ok'); }
    };
  }

  // ======================== 2. COMMERCE VIEW ========================
  function buildCommerceSubpanel(dir) {
    const unlocked = window.EOS.MODULES.filter(m => m.baseCharge > 0 && S().hasTech(dir, m));
    return `
      <div class="flex-row mb-6">
        <button class="retro-btn small ${ui.commerceSub === 'modules' ? 'primary' : ''}" id="btn-com-mods">Modules</button>
        <button class="retro-btn small ${ui.commerceSub === 'activities' ? 'primary' : ''}" id="btn-com-acts">Activities &amp; Ads</button>
      </div>
      ${ui.commerceSub === 'modules' ? `
        <div class="cmd-section-title">Commercial Modules</div>
        <div class="cmd-list" style="max-height:290px;overflow-y:auto;border:1px solid #101118;margin-top:4px;">
          ${unlocked.map(m => {
            const st = dir.commerceStats[m.id];
            return `
              <button class="cmd-item ${ui.selectedCommerceMod === m.id ? 'selected' : ''}" data-cmod="${m.id}">
                <span>${esc(m.shortName)}</span>
                <span>${st && st.lastCount > 0 ? `${st.pctUse}%` : `${(dir.prices[m.id] || m.baseCharge).toFixed(1)}`}</span>
              </button>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="cmd-section-title">16 Market Activities</div>
        <div class="cmd-list" style="max-height:310px;overflow-y:auto;border:1px solid #101118;margin-top:4px;">
          ${window.EOS.ACTIVITIES.map(a => {
            const mk = state.market[a.id];
            const cls = getTrendClass(mk);
            return `
              <button class="cmd-item ${ui.selectedActivityId === a.id ? 'selected' : ''}" data-cact="${a.id}">
                <span class="flex-row"><span class="trend-bar ${cls}"></span>${esc(a.short)}</span>
                <span>${mk.demandIndex.toFixed(1)}</span>
              </button>
            `;
          }).join('')}
        </div>
      `}
    `;
  }

  function wireCommerceSubpanel(el) {
    document.getElementById('btn-com-mods').onclick = () => { ui.commerceSub = 'modules'; SFX().click(); render(); };
    document.getElementById('btn-com-acts').onclick = () => { ui.commerceSub = 'activities'; SFX().click(); render(); };
    el.querySelectorAll('[data-cmod]').forEach(b => {
      b.onclick = () => { ui.selectedCommerceMod = b.dataset.cmod; SFX().click(); render(); };
    });
    el.querySelectorAll('[data-cact]').forEach(b => {
      b.onclick = () => { ui.selectedActivityId = b.dataset.cact; SFX().click(); render(); };
    });
  }

  function getTrendClass(mk) {
    const prev = mk.demandIndex - mk.prevDelta;
    const pct = prev > 0 ? mk.prevDelta / prev : 0;
    if (pct > 0.10) return 'trend-boom';
    if (pct >= 0) return 'trend-up';
    if (pct >= -0.10) return 'trend-down';
    return 'trend-crash';
  }

  function renderCommerceView(el, dir) {
    el.className = 'win-body';
    if (ui.commerceSub === 'activities') {
      const act = window.EOS.ACTIVITY_BY_ID[ui.selectedActivityId];
      const mk = state.market[act.id];
      const cls = getTrendClass(mk);
      const adSpend = dir.advertising[act.id] || 0;
      const adBonus = Math.min(50, Math.floor(adSpend / 10));
      const modsInAct = window.EOS.MODULES.filter(m => m.activities.includes(act.id));

      document.getElementById('left-win-title').textContent = `MARKET ACTIVITY — ${act.name.toUpperCase()}`;
      document.getElementById('left-win-meta').textContent = `INDEX: ${mk.demandIndex.toFixed(1)}`;

      el.innerHTML = `
        <div class="retro-box mb-6">
          <div class="flex-row" style="gap:12px;">
            <span class="flex-row"><span class="trend-bar trend-boom"></span> Up &gt;10%</span>
            <span class="flex-row"><span class="trend-bar trend-up"></span> Up / Even</span>
            <span class="flex-row"><span class="trend-bar trend-down"></span> Down</span>
            <span class="flex-row"><span class="trend-bar trend-crash"></span> Down &gt;10%</span>
          </div>
        </div>
        <div class="retro-box" style="display:grid;grid-template-columns:28px 1fr;gap:12px;">
          <div class="${cls}" style="border:2px solid #101118;"></div>
          <div>
            <h3 style="margin:0 0 6px;">${esc(act.name)}</h3>
            <div class="grid-2 mb-6">
              <div><b>/ Demand Index:</b> ${mk.demandIndex.toFixed(1)} (base 200.0)</div>
              <div><b>/ Change Last Qtr:</b> ${mk.prevDelta >= 0 ? '+' : ''}${mk.prevDelta.toFixed(1)}</div>
            </div>
            <div class="mb-6"><b>Price Multiplier vs Base:</b> ${(mk.demandIndex / 200).toFixed(2)}x</div>
            <div class="mb-6">
              <b>Modules in Activity:</b>
              <ul style="margin:4px 0 0 18px;padding:0;">
                ${modsInAct.map(m => `
                  <li>${esc(m.name)} ${m.techPrereq ? `(${m.techPrereq.activity} ${window.EOS.formatTechLevel(m.techPrereq.level)})` : '(Starter)'}</li>
                `).join('')}
              </ul>
            </div>
            <div style="border-top:2px solid #101118;padding-top:8px;margin-top:8px;">
              <b>PERMANENT ADVERTISING (${state.options.ads ? 'ACTIVE' : 'DISABLED IN GOODIES'}):</b>
              <div class="text-muted mb-6">Every 10 cr grants +1% Use to you and -1% to rivals for the entire mission (max ±50%).</div>
              <div class="flex-between">
                <span>Spent: <b>${adSpend.toFixed(1)} cr</b> (Bonus: <b>+${adBonus}%</b> / 50%)</span>
                <div class="flex-row">
                  <button class="retro-btn small primary" data-buyad="10" ${state.options.ads ? '' : 'disabled'}>Buy +10 cr (+1%)</button>
                  <button class="retro-btn small accent" data-buyad="50" ${state.options.ads ? '' : 'disabled'}>Buy +50 cr (+5%)</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
      el.querySelectorAll('[data-buyad]').forEach(b => {
        b.onclick = () => {
          const r = dispatch({ type: 'BUY_AD', activityId: act.id, amount: Number(b.dataset.buyad) });
          if (r.ok) { SFX().cash(); setStatus(`Purchased advertising in ${act.name}!`, 'ok'); }
        };
      });
      return;
    }

    // Authentic Commerce Module P&L + % Use Bar Graph (modeled on earth-orbit-stations_09.png!)
    const def = window.EOS.MODULE_BY_ID[ui.selectedCommerceMod] || window.EOS.MODULE_BY_ID.chemical_lab;
    const stats = dir.commerceStats[def.id] || { lastCount: 0, lastPrice: def.baseCharge, pctUse: 0, expected: 0, received: 0, totalOp: 0, profit: 0 };
    const price = dir.prices[def.id] || def.baseCharge;
    const opCost = S().getOpCost(state, def.id);
    const avgIdx = def.activities.reduce((s, a) => s + state.market[a].demandIndex, 0) / Math.max(1, def.activities.length);
    const fairPrice = S().round1(def.baseCharge * (avgIdx / 200));

    let currentInCommerce = 0;
    for (const st of dir.stations) {
      if (st.kind === 'Advanced' && st.advancedClass === 'space_hospital' && def.id === 'cargo_space_hospital' && G().isAdvancedComplete(st)) {
        currentInCommerce++;
      } else {
        currentInCommerce += st.modules.filter(m => m.defId === def.id && m.status === 'Commerce').length;
      }
    }

    document.getElementById('left-win-title').textContent = `COMMERCE — ${def.name.toUpperCase()}`;
    document.getElementById('left-win-meta').textContent = `FAIR PRICE ≈ ${fairPrice.toFixed(1)} CR`;

    el.innerHTML = `
      <div class="retro-box">
        <div class="grid-2" style="align-items:center;">
          <div style="text-align:center;">
            <canvas id="com-preview-canvas" width="280" height="200" style="width:140px;height:100px;border:2px solid #101118;background:#0b0c12;"></canvas>
            <div class="text-muted">Activities: <b>${def.activities.join(', ')}</b></div>
          </div>
          <div>
            <div class="pct-chart">
              <div class="pct-chart-fill" style="width:${stats.pctUse}%;"></div>
              <div class="pct-chart-ticks"></div>
            </div>
            <div style="text-align:center;font-weight:bold;margin-top:4px;">${stats.pctUse}% USE LAST QUARTER</div>
          </div>
        </div>
      </div>

      <div class="retro-box">
        <div class="flex-between mb-6">
          <div>
            <div><b>${currentInCommerce}</b> currently in Commerce</div>
            <div><b>${opCost.toFixed(1)}</b> cr to operate each</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:15px;font-weight:bold;">Charging: ${price.toFixed(1)} cr</div>
            <div class="text-muted">Base: ${def.baseCharge.toFixed(1)} • Fair Market: ${fairPrice.toFixed(1)}</div>
          </div>
        </div>
        <div class="flex-row">
          <button class="retro-btn small" data-pdelta="-5">-5.0</button>
          <button class="retro-btn small" data-pdelta="-1">Chrg Dn (-1)</button>
          <button class="retro-btn small" data-pdelta="-0.5">-0.5</button>
          <button class="retro-btn small" data-pdelta="0.5">+0.5</button>
          <button class="retro-btn small" data-pdelta="1">Chrg Up (+1)</button>
          <button class="retro-btn small" data-pdelta="5">+5.0</button>
          <button class="retro-btn small primary" id="btn-match-fair">Match Fair (${fairPrice.toFixed(1)})</button>
        </div>
      </div>

      <div class="retro-box">
        <b>LAST QUARTER PERFORMANCE (${stats.lastCount} in Commerce @ ${stats.lastPrice.toFixed(1)} cr)</b>
        <table class="retro-table mt-6">
          <tbody>
            <tr><td>Expected Income (100% Use)</td><td class="num">${stats.expected.toFixed(1)} cr</td></tr>
            <tr><td>Actual Received (${stats.pctUse}% Use)</td><td class="num">${stats.received.toFixed(1)} cr</td></tr>
            <tr><td>Total Operating Cost</td><td class="num">-${stats.totalOp.toFixed(1)} cr</td></tr>
            <tr><td><b>Net Profit</b></td><td class="num" style="font-weight:bold;color:${stats.profit >= 0 ? '#116622' : '#a8001c'};">${stats.profit >= 0 ? '+' : ''}${stats.profit.toFixed(1)} cr</td></tr>
          </tbody>
        </table>
      </div>
    `;

    Spr().renderModulePreview(document.getElementById('com-preview-canvas'), def.id, 0, 'Commerce');
    el.querySelectorAll('[data-pdelta]').forEach(b => {
      b.onclick = () => {
        dispatch({ type: 'SET_PRICE', defId: def.id, price: S().round1(price + Number(b.dataset.pdelta)) });
        SFX().click();
      };
    });
    document.getElementById('btn-match-fair').onclick = () => {
      dispatch({ type: 'SET_PRICE', defId: def.id, price: fairPrice });
      SFX().cash();
    };
  }

  // ======================== 3. RESEARCH VIEW ========================
  function buildResearchSubpanel(dir) {
    const unlocked = window.EOS.MODULES.filter(m => m.category === 'CommerceResearch' && S().hasTech(dir, m));
    return `
      <div class="flex-row mb-6">
        <button class="retro-btn small ${ui.researchSub === 'modules' ? 'primary' : ''}" id="btn-res-mods">Modules</button>
        <button class="retro-btn small ${ui.researchSub === 'activities' ? 'primary' : ''}" id="btn-res-acts">Tech Levels (16)</button>
      </div>
      ${ui.researchSub === 'modules' ? `
        <div class="cmd-section-title">Research Modules</div>
        <div class="cmd-list" style="max-height:290px;overflow-y:auto;border:1px solid #101118;margin-top:4px;">
          ${unlocked.map(m => `
            <button class="cmd-item ${ui.selectedResearchMod === m.id ? 'selected' : ''}" data-rmod="${m.id}">
              <span>${esc(m.shortName)}</span>
              <span style="font-size:10px;">${(dir.researchGoal[m.id] || 'Enhancement').slice(0, 4)}</span>
            </button>
          `).join('')}
        </div>
      ` : `
        <div class="cmd-section-title">Activity Tech Levels</div>
        <div class="cmd-list" style="max-height:310px;overflow-y:auto;border:1px solid #101118;margin-top:4px;">
          ${window.EOS.ACTIVITIES.map(a => `
            <button class="cmd-item ${ui.selectedActivityId === a.id ? 'selected' : ''}" data-ract="${a.id}">
              <span>${esc(a.short)} ${dir.sponsored[a.id] ? '★' : ''}</span>
              <span>${window.EOS.formatTechLevel(dir.techLevel[a.id])}</span>
            </button>
          `).join('')}
        </div>
      `}
    `;
  }

  function wireResearchSubpanel(el) {
    document.getElementById('btn-res-mods').onclick = () => { ui.researchSub = 'modules'; SFX().click(); render(); };
    document.getElementById('btn-res-acts').onclick = () => { ui.researchSub = 'activities'; SFX().click(); render(); };
    el.querySelectorAll('[data-rmod]').forEach(b => {
      b.onclick = () => { ui.selectedResearchMod = b.dataset.rmod; SFX().click(); render(); };
    });
    el.querySelectorAll('[data-ract]').forEach(b => {
      b.onclick = () => { ui.selectedActivityId = b.dataset.ract; SFX().click(); render(); };
    });
  }

  function renderResearchView(el, dir) {
    el.className = 'win-body';
    if (ui.researchSub === 'activities') {
      const act = window.EOS.ACTIVITY_BY_ID[ui.selectedActivityId];
      const lvl = dir.techLevel[act.id] || 0;
      const pts = dir.techPoints[act.id] || 0;
      const unlocks = window.EOS.MODULES.filter(m => m.techPrereq && m.techPrereq.activity === act.id)
        .sort((a, b) => a.techPrereq.level - b.techPrereq.level);

      document.getElementById('left-win-title').textContent = `RESEARCH TECH — ${act.name.toUpperCase()}`;
      document.getElementById('left-win-meta').textContent = `LEVEL ${window.EOS.formatTechLevel(lvl)}`;

      el.innerHTML = `
        <div class="retro-box mb-6">
          <div class="flex-between mb-6">
            <h3 style="margin:0;">${esc(act.name)} — Level ${window.EOS.formatTechLevel(lvl)}</h3>
            ${dir.sponsored[act.id] ? '<span class="badge sponsor">★ SPONSORED (0 UPKEEP)</span>' : '<span class="text-muted">No Sponsor</span>'}
          </div>
          <div class="mb-6">${esc(act.desc)}</div>
          <div class="mb-6"><b>Accumulated Tech Points:</b> ${pts.toFixed(1)} (${act.ptsPerLevel} pts per half-tier / 50 sub-levels)</div>
          <div class="progress-track mb-6"><div class="progress-fill" style="width:${Math.min(100, (lvl / 300) * 100)}%;background:#969cff;"></div></div>
          <div class="flex-between text-muted"><span>A-00</span><span>A-50</span><span>B-00</span><span>B-50</span><span>C-00</span><span>C-50</span><span>D-00</span></div>
        </div>

        <div class="retro-box">
          <b>TECHNOLOGY UNLOCKS IN ${esc(act.name.toUpperCase())}</b>
          ${unlocks.length ? `
            <table class="retro-table mt-6">
              <thead><tr><th>Tech Req</th><th>Module Unlocked</th><th>Status</th></tr></thead>
              <tbody>
                ${unlocks.map(u => {
                  const ok = lvl >= u.techPrereq.level;
                  return `<tr><td>${act.id} ${window.EOS.formatTechLevel(u.techPrereq.level)}</td><td><b>${esc(u.name)}</b></td><td><span class="badge ${ok ? 'commerce' : 'inactive'}">${ok ? 'UNLOCKED' : 'LOCKED'}</span></td></tr>`;
                }).join('')}
              </tbody>
            </table>
          ` : '<div class="text-muted mt-6">Advances total Tech Points (no gated modules in this branch).</div>'}
        </div>
      `;
      return;
    }

    // Authentic Research Module Panel (modeled on earth-orbit-stations_08.png!)
    const def = window.EOS.MODULE_BY_ID[ui.selectedResearchMod] || window.EOS.MODULE_BY_ID.chemical_lab;
    const stats = dir.researchStats[def.id] || { lastCount: 0, lastOp: 0, lastEnh: 0, lastBrk: 0, totalEnh: 0, totalBrk: 0 };
    const goal = dir.researchGoal[def.id] || 'Enhancement';
    const opCost = S().getOpCost(state, def.id);
    let currentInRes = 0;
    for (const st of dir.stations) {
      currentInRes += st.modules.filter(m => m.defId === def.id && m.status === 'Research').length;
    }

    document.getElementById('left-win-title').textContent = `RESEARCH — ${def.name.toUpperCase()}`;
    document.getElementById('left-win-meta').textContent = `ACTIVITIES: ${def.activities.join(', ')}`;

    const enhIcons = '📄'.repeat(Math.min(24, stats.totalEnh));
    const brkIcons = '⚡'.repeat(Math.min(16, stats.totalBrk));

    el.innerHTML = `
      <div class="grid-2">
        <div class="retro-box">
          <canvas id="res-preview-canvas" width="300" height="210" style="width:150px;height:105px;border:2px solid #101118;background:#0b0c12;display:block;margin:0 auto 8px;"></canvas>
          <div><b>${currentInRes}</b> currently in Research</div>
          <div><b>${opCost.toFixed(1)}</b> cr to operate each</div>
          <hr/>
          <div><b>${stats.lastCount}</b> last quarter (${stats.lastOp.toFixed(1)} total op)</div>
          <div>${stats.lastEnh} Enhancements last qtr</div>
          <div>${stats.lastBrk} Breakthroughs last qtr</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div class="retro-box" style="flex:1;">
            <b>TOTAL ACHIEVEMENTS</b>
            <div class="mt-6">Enhancements (${stats.totalEnh}):</div>
            <div style="font-size:14px;word-break:break-all;">${enhIcons || '<span class="text-muted">None yet</span>'}</div>
            <div class="mt-6">Breakthroughs (${stats.totalBrk}) — 4x Tech Pts:</div>
            <div style="font-size:14px;word-break:break-all;">${brkIcons || '<span class="text-muted">None yet</span>'}</div>
          </div>
          <div class="retro-box">
            <b>RESEARCH GOAL:</b>
            <div class="flex-row mt-6">
              <button class="retro-btn small ${goal === 'Enhancement' ? 'primary' : ''}" id="btn-goal-enh">◉ Enhancements (Steady)</button>
              <button class="retro-btn small ${goal === 'Breakthrough' ? 'accent' : ''}" id="btn-goal-brk">◉ Breakthroughs (4x Risk)</button>
            </div>
          </div>
        </div>
      </div>
    `;

    Spr().renderModulePreview(document.getElementById('res-preview-canvas'), def.id, 0, 'Research');
    document.getElementById('btn-goal-enh').onclick = () => {
      dispatch({ type: 'SET_RESEARCH_GOAL', defId: def.id, goal: 'Enhancement' }); SFX().click();
    };
    document.getElementById('btn-goal-brk').onclick = () => {
      dispatch({ type: 'SET_RESEARCH_GOAL', defId: def.id, goal: 'Breakthrough' }); SFX().click();
    };
  }

  // ======================== 4. SHUTTLES VIEW ========================
  function renderShuttlesView(el, dir) {
    document.getElementById('left-win-title').textContent = 'SHUTTLES & SD/HLV MANIFESTS';
    document.getElementById('left-win-meta').textContent = `SHUTTLES: ${state.options.shuttles ? 'ON' : 'OFF'}`;
    el.className = 'win-body';

    if (!ui.selectedShuttleFlightId && state.shuttleSchedule.length > 0) {
      ui.selectedShuttleFlightId = state.shuttleSchedule[0].flightId;
    }
    const selFlight = state.shuttleSchedule.find(f => f.flightId === ui.selectedShuttleFlightId) || state.shuttleSchedule[0];
    const unlocked = window.EOS.MODULES.filter(m => S().hasTech(dir, m));
    const delivered = Object.entries(dir.deliveredShuttleCargo).filter(([, q]) => q > 0);

    el.innerHTML = `
      ${!state.options.shuttles ? `
        <div class="retro-box" style="background:#fff7d6;">
          <b>Shuttles Mode is currently OFF</b> (modules purchase &amp; dock instantly in LEO).
          <button class="retro-btn small accent" id="btn-turn-shuttles-on" style="margin-left:8px;">Turn Shuttles ON</button>
        </div>
      ` : ''}

      <div class="retro-box mb-6">
        <b>DELIVERED IN LEO THIS QUARTER (Place before quarter end or trade!)</b>
        ${delivered.length ? `
          <div class="flex-row mt-6">
            ${delivered.map(([id, q]) => `<span class="badge commerce">${esc(window.EOS.MODULE_BY_ID[id].name)} x${q}</span>`).join('')}
          </div>
        ` : '<div class="text-muted mt-6">No unplaced shuttle cargo currently in orbit.</div>'}
      </div>

      <div class="retro-box mb-6">
        <b>UPCOMING LAUNCH SCHEDULE (Select a flight to load modules)</b>
        <table class="retro-table mt-6">
          <thead><tr><th>Flight</th><th>Launch</th><th>Owner</th><th class="num">Free Tons</th><th>Your Manifest</th></tr></thead>
          <tbody>
            ${state.shuttleSchedule.slice(0, 9).map(f => {
              const myItems = f.manifest.filter(i => i.directorId === dir.id).length;
              const isSel = selFlight && selFlight.flightId === f.flightId;
              return `
                <tr data-pick-flight="${f.flightId}" style="cursor:pointer;${isSel ? 'outline:2px solid #101118;background:#dfe4ff;' : ''}">
                  <td><b>${esc(f.shuttleName)}</b></td>
                  <td>${window.EOS.formatQuarter(f.launchQuarter)}</td>
                  <td>${esc(f.ownerName)}</td>
                  <td class="num">${f.capacityTons - f.usedTons} / ${f.capacityTons}t</td>
                  <td>${myItems} mod(s)</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>

      ${state.options.shuttles && selFlight ? `
        <div class="retro-box">
          <b>LOAD MODULE ONTO ${esc(selFlight.shuttleName)} (${window.EOS.formatQuarter(selFlight.launchQuarter)} — ${selFlight.capacityTons - selFlight.usedTons}t free)</b>
          <div class="flex-row mt-6">
            <select id="sel-shuttle-mod" style="flex:1;">
              ${unlocked.map(m => `<option value="${m.id}">${esc(m.name)} — ${m.mass}t — ${S().getBuyCost(state, m.id).toFixed(1)} cr</option>`).join('')}
            </select>
            <button class="retro-btn small primary" id="btn-load-shuttle">Buy &amp; Load Module</button>
          </div>
        </div>
      ` : ''}
    `;

    const ton = document.getElementById('btn-turn-shuttles-on');
    if (ton) ton.onclick = () => { dispatch({ type: 'TOGGLE_OPTION', option: 'shuttles' }); SFX().click(); };
    el.querySelectorAll('[data-pick-flight]').forEach(tr => {
      tr.onclick = () => { ui.selectedShuttleFlightId = tr.dataset.pickFlight; SFX().click(); render(); };
    });
    const loadBtn = document.getElementById('btn-load-shuttle');
    if (loadBtn) loadBtn.onclick = () => {
      const defId = document.getElementById('sel-shuttle-mod').value;
      const r = dispatch({ type: 'LOAD_SHUTTLE', flightId: selFlight.flightId, defId });
      if (r.ok) { SFX().dock(); setStatus(`Manifested ${window.EOS.MODULE_BY_ID[defId].name} on ${selFlight.shuttleName}!`, 'ok'); }
    };
  }

  // ======================== 5. PLANETS, FLEET & PROBES VIEW ========================
  function buildPlanetsSubpanel() {
    const systems = [...new Set(window.EOS.SOLAR_SYSTEM.map(b => b.system))];
    return `
      <div class="cmd-section-title">Solar System Bodies</div>
      <div class="cmd-list" style="max-height:280px;overflow-y:auto;border:1px solid #101118;margin-top:4px;">
        ${systems.map(sys => `
          <button class="cmd-item ${ui.selectedPlanetSystem === sys ? 'selected' : ''}" data-psys="${sys}">
            <span>🪐 ${esc(sys)} System</span>
            <span>${window.EOS.SOLAR_SYSTEM.filter(b => b.system === sys).length}</span>
          </button>
        `).join('')}
      </div>
    `;
  }

  function wirePlanetsSubpanel(el) {
    el.querySelectorAll('[data-psys]').forEach(b => {
      b.onclick = () => {
        ui.selectedPlanetSystem = b.dataset.psys;
        const first = window.EOS.SOLAR_SYSTEM.find(w => w.system === ui.selectedPlanetSystem);
        if (first) ui.selectedBodyId = first.id;
        SFX().click();
        render();
      };
    });
  }

  function renderPlanetsView(el, dir) {
    const worlds = window.EOS.SOLAR_SYSTEM.filter(b => b.system === ui.selectedPlanetSystem);
    const body = window.EOS.BODY_BY_ID[ui.selectedBodyId] || worlds[0];
    const com = S().getComBaseCoverage(dir);
    const probeCost = S().round1(15 * state.costMultiplier);

    document.getElementById('left-win-title').textContent = `SOLAR SYSTEM — ${ui.selectedPlanetSystem.toUpperCase()}`;
    document.getElementById('left-win-meta').textContent = `EARTH COM: ${com.earthComBases} | JUPITER COM: ${com.jupiterComBases}`;
    el.className = 'win-body';

    const myProbes = state.probes.filter(p => p.ownerId === dir.id);
    const ships = dir.stations.filter(s => s.kind === 'Cargoliner' || (s.kind === 'Advanced' && s.advancedClass === 'jupiter_explorer'));

    // Ore pipeline counters
    const mines = dir.stations.filter(s => s.kind === 'Advanced' && s.advancedClass === 'ore_mine' && G().isAdvancedComplete(s)).length;
    const catchers = dir.stations.filter(s => s.kind === 'Advanced' && s.advancedClass === 'catcher' && G().isAdvancedComplete(s)).length;
    const matP = dir.stations.filter(s => s.kind === 'Advanced' && s.advancedClass === 'materials_plant' && G().isAdvancedComplete(s)).length;
    const fabP = dir.stations.filter(s => s.kind === 'Advanced' && s.advancedClass === 'fabrication_plant' && G().isAdvancedComplete(s)).length;

    el.innerHTML = `
      <div class="retro-box dark mb-6">
        <div class="flex-row mb-6">
          ${worlds.map(w => `
            <button class="retro-btn small ${w.id === body.id ? 'primary' : ''}" data-pbody="${w.id}">${esc(w.name)}</button>
          `).join('')}
        </div>
        <div style="font-size:14px;font-weight:bold;color:#6ef0f5;">${esc(body.name)} (${body.type.toUpperCase()})</div>
        <p style="margin:4px 0 8px;">${esc(body.desc)}</p>
        <div class="flex-between">
          <span class="text-light-muted">
            Transit from Earth: ${S().computeTransitQuarters('earth', body.id, false)} qtr (Explorer: ${S().computeTransitQuarters('earth', body.id, true)} qtr) •
            Escape Fuel: ${body.fuelEscape} • Relay: ${body.outer ? (com.canReachOuter ? 'JUPITER COM OK' : 'NEEDS JUPITER COM BASE') : (com.earthComBases > 0 ? 'EARTH COM OK' : 'NEEDS EARTH COM BASE')}
          </span>
          ${body.id !== 'earth' ? `<button class="retro-btn small primary" id="btn-launch-probe">Launch Probe (${probeCost.toFixed(1)} cr)</button>` : ''}
        </div>
      </div>

      <div class="retro-box mb-6">
        <b>INTERPLANETARY FLEET (${ships.length} ships) &amp; PROBES (${myProbes.length})</b>
        ${ships.length ? `
          <table class="retro-table mt-6">
            <thead><tr><th>Ship</th><th>Location / Transit</th><th class="num">Fuel</th><th>Action</th></tr></thead>
            <tbody>
              ${ships.map(sh => `
                <tr>
                  <td><b>${esc(sh.name)}</b></td>
                  <td>${sh.transit ? `→ ${window.EOS.BODY_BY_ID[sh.transit.destBodyId].name} (ETA ${window.EOS.formatQuarter(sh.transit.arrivalQuarter)})` : window.EOS.BODY_BY_ID[sh.orbitBodyId].name}</td>
                  <td class="num">${sh.kind === 'Cargoliner' ? `${sh.fuel}/20` : '∞'}</td>
                  <td><button class="retro-btn small" data-open-ship="${sh.id}">Manage</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : '<div class="text-muted mt-6">Build a Dry Dock + Propulsion Unit to launch Cargoliners or Jupiter Explorers.</div>'}
        ${myProbes.length ? `
          <div class="mt-6 text-muted">
            Probes: ${myProbes.slice(-6).map(p => `${window.EOS.BODY_BY_ID[p.destBodyId].name} (${p.resolved ? 'Done' : 'ETA ' + window.EOS.formatQuarter(p.arrivalQuarter)})`).join(' • ')}
          </div>
        ` : ''}
      </div>

      <div class="retro-box">
        <b>ORE-TO-COLONY PIPELINE &amp; DISCOVERIES (${dir.discoveries.length})</b>
        <div class="flex-row mt-6">
          <span class="badge support">Ore Mines: ${mines}</span>
          <span>→</span>
          <span class="badge support">Catchers: ${catchers}</span>
          <span>→</span>
          <span class="badge support">Materials Plants: ${matP}</span>
          <span>→</span>
          <span class="badge support">Fab Plants: ${fabP}</span>
          <span class="badge commerce">Flow: ${Math.min(mines, catchers, matP * 4, fabP * 4)} ore/qtr</span>
        </div>
        ${dir.discoveries.length ? `
          <ul style="margin:6px 0 0 18px;padding:0;font-size:11px;">
            ${dir.discoveries.slice(-5).reverse().map(d => `<li><b>${window.EOS.BODY_BY_ID[d.bodyId].name}:</b> ${esc(d.headline)}</li>`).join('')}
          </ul>
        ` : ''}
      </div>
    `;

    el.querySelectorAll('[data-pbody]').forEach(b => {
      b.onclick = () => { ui.selectedBodyId = b.dataset.pbody; SFX().click(); render(); };
    });
    const lp = document.getElementById('btn-launch-probe');
    if (lp) lp.onclick = () => {
      const r = dispatch({ type: 'LAUNCH_PROBE', destBodyId: body.id });
      if (r.ok) { SFX().launch(); setStatus(`Unmanned Probe launched for ${body.name} (ETA ${window.EOS.formatQuarter(r.arrivalQuarter)})!`, 'ok'); }
    };
    el.querySelectorAll('[data-open-ship]').forEach(b => {
      b.onclick = () => { ui.selectedStationId = b.dataset.openShip; ui.view = 'stations'; SFX().click(); render(); };
    });
  }

  // ======================== 6. PLAYERS & AI SPECTATE VIEW ========================
  function renderPlayersView(el) {
    document.getElementById('left-win-title').textContent = 'SPACE DIRECTORS — TURN & AI CONTROL';
    document.getElementById('left-win-meta').textContent = `${state.directors.length} / 4 SLOTS`;
    el.className = 'win-body';

    el.innerHTML = `
      <div class="retro-box mb-6">
        <div class="text-muted mb-6">
          Switch active Human Director for hot-seat play, toggle any Director between Human &amp; Computer AI mid-game, or let AI play itself with Auto-Run!
        </div>
        <table class="retro-table">
          <thead><tr><th>Director</th><th>Control</th><th class="num">Cash</th><th class="num">Tech</th><th>Actions</th></tr></thead>
          <tbody>
            ${state.directors.map(d => `
              <tr style="${d.id === state.activeDirectorId ? 'background:#dfe4ff;' : ''}">
                <td><b>${esc(d.name)}</b> ${d.bankrupt ? '<span class="badge danger">BANKRUPT</span>' : ''}</td>
                <td><span class="badge ${d.isAI ? 'research' : 'commerce'}">${d.isAI ? 'Computer AI' : 'Human'}</span></td>
                <td class="num">${d.cash.toFixed(1)}</td>
                <td class="num">${S().getTotalTechPoints(d)}</td>
                <td class="flex-row">
                  <button class="retro-btn small ${d.id === state.activeDirectorId ? 'primary' : ''}" data-act-dir="${d.id}">
                    ${d.id === state.activeDirectorId ? 'Active' : 'Select'}
                  </button>
                  <button class="retro-btn small" data-flip-ai="${d.id}">Set ${d.isAI ? 'Human' : 'AI'}</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      ${state.directors.length < 4 ? `
        <div class="retro-box mb-6">
          <b>ADD NEW SPACE DIRECTOR MID-GAME</b>
          <div class="flex-row mt-6">
            <input type="text" id="inp-add-dir-name" placeholder="Director Name" value="Director ${state.directors.length + 1}" />
            <button class="retro-btn small primary" id="btn-add-human">+ Add Human</button>
            <button class="retro-btn small accent" id="btn-add-ai">+ Add Computer AI</button>
          </div>
        </div>
      ` : ''}

      <div class="retro-box">
        <b>AI SPECTATE &amp; MULTIPLAYER HOOK</b>
        <div class="flex-row mt-6">
          <button class="retro-btn small accent" id="btn-pl-autorun">${autoRunTimer ? '⏸ Pause Auto-Run' : '▶ Auto-Run Quarters'}</button>
          <button class="retro-btn small primary" id="btn-pl-step">Step +1 Quarter ▶</button>
          <span class="text-muted">Network Multiplayer Transport: ${MP().isConnected() ? 'CONNECTED' : 'Local Mode (Action Bus Ready)'}</span>
        </div>
      </div>
    `;

    el.querySelectorAll('[data-act-dir]').forEach(b => {
      b.onclick = () => {
        dispatch({ type: 'SELECT_DIRECTOR', directorId: b.dataset.actDir });
        ui.selectedStationId = null;
        SFX().click();
      };
    });
    el.querySelectorAll('[data-flip-ai]').forEach(b => {
      b.onclick = () => {
        const d = S().getDirector(state, b.dataset.flipAi);
        dispatch({ type: 'UPDATE_DIRECTOR', directorId: d.id, isAI: !d.isAI });
        SFX().click();
      };
    });
    const ah = document.getElementById('btn-add-human');
    if (ah) ah.onclick = () => {
      dispatch({ type: 'ADD_DIRECTOR', name: document.getElementById('inp-add-dir-name').value, isAI: false });
      SFX().dock();
    };
    const aa = document.getElementById('btn-add-ai');
    if (aa) aa.onclick = () => {
      dispatch({ type: 'ADD_DIRECTOR', name: document.getElementById('inp-add-dir-name').value, isAI: true });
      SFX().dock();
    };
    document.getElementById('btn-pl-autorun').onclick = toggleAutoRun;
    document.getElementById('btn-pl-step').onclick = () => dispatch({ type: 'ADVANCE_QUARTER' });
  }

  // ======================== 7. GOODIES: BANK, TRADE, SAVE/LOAD ========================
  function renderBankView(el, dir) {
    const limit = S().getCreditLimit(dir);
    const avail = Math.max(0, S().round1(limit - dir.loan));
    document.getElementById('left-win-title').textContent = 'FEDERATION SS BANK';
    document.getElementById('left-win-meta').textContent = 'SAVINGS 7%/QTR • LOANS 10%/QTR';
    el.className = 'win-body';

    el.innerHTML = `
      <div class="grid-2 mb-6">
        <div class="retro-box">
          <b>SAVINGS ACCOUNT (+7% / Qtr)</b>
          <div style="font-size:20px;font-weight:bold;color:#116622;margin:6px 0;">${dir.savings.toFixed(1)} cr</div>
          <div class="text-muted mb-6">Cash On Hand: ${dir.cash.toFixed(1)} cr</div>
          <div class="flex-row mb-6">
            <input type="number" id="inp-sav-amt" value="50" min="1" step="10" style="width:80px;" />
            <button class="retro-btn small primary" id="btn-dep">Deposit</button>
            <button class="retro-btn small" id="btn-wdr">Withdraw</button>
          </div>
          <div class="flex-row">
            <button class="retro-btn small" id="btn-dep-all">Deposit All Cash</button>
            <button class="retro-btn small" id="btn-wdr-all">Withdraw All</button>
          </div>
        </div>
        <div class="retro-box">
          <b>CREDIT LINE (10% Interest / Qtr)</b>
          <div style="font-size:20px;font-weight:bold;color:${dir.loan > 0 ? '#a8001c' : '#101118'};margin:6px 0;">${dir.loan.toFixed(1)} cr</div>
          <div class="text-muted mb-6">Credit Limit: ${limit.toFixed(1)} cr (Available: ${avail.toFixed(1)} cr)</div>
          <div class="flex-row mb-6">
            <input type="number" id="inp-loan-amt" value="50" min="1" step="10" style="width:80px;" />
            <button class="retro-btn small accent" id="btn-borrow">Borrow</button>
            <button class="retro-btn small primary" id="btn-repay">Repay</button>
          </div>
          <div class="flex-row">
            <button class="retro-btn small" id="btn-repay-all" ${dir.loan <= 0 ? 'disabled' : ''}>Repay Full Loan</button>
          </div>
        </div>
      </div>
      <div class="retro-box text-muted">
        <b>Federation Charter Rule:</b> All bank loans must be repaid to 0.0 cr (with at least 250.0 cr Cash On Hand) before a license for a new Space Station will be granted.
      </div>
    `;

    document.getElementById('btn-dep').onclick = () => { dispatch({ type: 'BANK_DEPOSIT', amount: Number(document.getElementById('inp-sav-amt').value) }); SFX().cash(); };
    document.getElementById('btn-wdr').onclick = () => { dispatch({ type: 'BANK_WITHDRAW', amount: Number(document.getElementById('inp-sav-amt').value) }); SFX().cash(); };
    document.getElementById('btn-dep-all').onclick = () => { dispatch({ type: 'BANK_DEPOSIT', amount: dir.cash }); SFX().cash(); };
    document.getElementById('btn-wdr-all').onclick = () => { dispatch({ type: 'BANK_WITHDRAW', amount: dir.savings }); SFX().cash(); };
    document.getElementById('btn-borrow').onclick = () => { dispatch({ type: 'BANK_BORROW', amount: Number(document.getElementById('inp-loan-amt').value) }); SFX().cash(); };
    document.getElementById('btn-repay').onclick = () => { dispatch({ type: 'BANK_REPAY', amount: Number(document.getElementById('inp-loan-amt').value) }); SFX().cash(); };
    document.getElementById('btn-repay-all').onclick = () => { dispatch({ type: 'BANK_REPAY', amount: dir.loan }); SFX().cash(); };
  }

  function renderTradeView(el, dir) {
    document.getElementById('left-win-title').textContent = 'INTER-DIRECTOR TRADE';
    document.getElementById('left-win-meta').textContent = 'UNPOLICED (HONOR SYSTEM)';
    el.className = 'win-body';

    const others = state.directors.filter(d => d.id !== dir.id && !d.bankrupt);
    if (!others.length) {
      el.innerHTML = `<div class="retro-box">No other active Directors to trade with. Add a Director in Tools → Players!</div>`;
      return;
    }

    const delivMods = Object.entries(dir.deliveredShuttleCargo).filter(([, q]) => q > 0);
    el.innerHTML = `
      <div class="retro-box mb-6">
        <div class="flex-row mb-6">
          <b>Transfer To:</b>
          <select id="sel-trade-to">
            ${others.map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}
          </select>
        </div>
        <div class="text-muted">Per classic SS rules, the Federation does not police the payment half of trades — negotiate terms with rival Directors!</div>
      </div>

      <div class="retro-box mb-6">
        <b>1. Transfer Cash</b> (Available: ${dir.cash.toFixed(1)} cr)
        <div class="flex-row mt-6">
          <input type="number" id="inp-tr-cash" value="25" min="1" style="width:90px;" />
          <button class="retro-btn small primary" id="btn-tr-cash">Send Cash</button>
        </div>
      </div>

      <div class="retro-box mb-6">
        <b>2. Transfer Technology Points</b>
        <div class="flex-row mt-6">
          <select id="sel-tr-act">
            ${window.EOS.ACTIVITIES.map(a => `<option value="${a.id}">${esc(a.name)} (${Math.floor(dir.techPoints[a.id] || 0)} pts)</option>`).join('')}
          </select>
          <input type="number" id="inp-tr-tech" value="10" min="1" style="width:70px;" />
          <button class="retro-btn small accent" id="btn-tr-tech">Send Tech</button>
        </div>
      </div>

      <div class="retro-box">
        <b>3. Transfer Delivered LEO Shuttle Module</b>
        ${delivMods.length ? `
          <div class="flex-row mt-6">
            <select id="sel-tr-mod">
              ${delivMods.map(([id, q]) => `<option value="${id}">${esc(window.EOS.MODULE_BY_ID[id].name)} (x${q})</option>`).join('')}
            </select>
            <button class="retro-btn small primary" id="btn-tr-mod">Transfer Module</button>
          </div>
        ` : '<div class="text-muted mt-6">No delivered shuttle modules in orbit right now.</div>'}
      </div>
    `;

    const toId = () => document.getElementById('sel-trade-to').value;
    document.getElementById('btn-tr-cash').onclick = () => {
      const r = dispatch({ type: 'TRADE', toDirectorId: toId(), asset: 'cash', amount: Number(document.getElementById('inp-tr-cash').value) });
      if (r.ok) { SFX().cash(); setStatus('Cash transferred!', 'ok'); }
    };
    document.getElementById('btn-tr-tech').onclick = () => {
      const r = dispatch({ type: 'TRADE', toDirectorId: toId(), asset: 'tech', activityId: document.getElementById('sel-tr-act').value, amount: Number(document.getElementById('inp-tr-tech').value) });
      if (r.ok) { SFX().dock(); setStatus('Technology points transferred!', 'ok'); }
    };
    const tm = document.getElementById('btn-tr-mod');
    if (tm) tm.onclick = () => {
      const r = dispatch({ type: 'TRADE', toDirectorId: toId(), asset: 'module', defId: document.getElementById('sel-tr-mod').value });
      if (r.ok) { SFX().dock(); setStatus('Orbital module transferred!', 'ok'); }
    };
  }

  function renderSaveLoadView(el) {
    document.getElementById('left-win-title').textContent = 'MISSION DISKS — LOCAL STORAGE';
    document.getElementById('left-win-meta').textContent = 'AUTO-SAVE ENABLED';
    el.className = 'win-body';

    const slots = Store().listSlots();
    el.innerHTML = `
      <div class="retro-box mb-6">
        <div class="flex-between">
          <span>Saves are persisted locally in your browser (<code>localStorage</code>) and can also be exported as portable <code>.json</code> Mission Disk files.</span>
          <div class="flex-row">
            <button class="retro-btn small accent" id="btn-sl-exp">Export .JSON</button>
            <button class="retro-btn small" id="btn-sl-imp">Import .JSON</button>
          </div>
        </div>
      </div>
      <table class="retro-table">
        <thead><tr><th>Mission Disk</th><th>Contents</th><th>Actions</th></tr></thead>
        <tbody>
          ${slots.map(s => `
            <tr>
              <td><b>${esc(s.name)}</b></td>
              <td>${s.meta ? `<b>${esc(s.meta.missionName)}</b> (${esc(s.meta.dateStr)})<br/><span class="text-muted">${esc(s.meta.directors)}</span>` : '<span class="text-muted">Empty Disk</span>'}</td>
              <td class="flex-row">
                ${s.slotId !== 'autosave' ? `<button class="retro-btn small primary" data-sv="${s.slotId}">Save</button>` : ''}
                ${s.meta ? `<button class="retro-btn small accent" data-ld="${s.slotId}">Load</button>` : ''}
                ${s.meta ? `<button class="retro-btn small danger" data-dl="${s.slotId}">Erase</button>` : ''}
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    document.getElementById('btn-sl-exp').onclick = () => Store().exportJson(state);
    document.getElementById('btn-sl-imp').onclick = () => document.getElementById('import-file-input').click();
    el.querySelectorAll('[data-sv]').forEach(b => {
      b.onclick = () => {
        const r = Store().saveSlot(b.dataset.sv, state);
        if (r.ok) { SFX().dock(); setStatus(`Saved game to ${b.dataset.sv}!`, 'ok'); render(); }
      };
    });
    el.querySelectorAll('[data-ld]').forEach(b => {
      b.onclick = () => {
        const rec = Store().loadSlot(b.dataset.ld);
        if (rec && rec.state) { SFX().launch(); loadStateIntoGame(rec.state); }
      };
    });
    el.querySelectorAll('[data-dl]').forEach(b => {
      b.onclick = () => { Store().deleteSlot(b.dataset.dl); SFX().click(); render(); };
    });
  }

  // ======================== 8. VIEW & EOS LIBRARIES ========================
  function renderNewsView(el) {
    document.getElementById('left-win-title').textContent = 'SS NEWS — VIA SATELLITE';
    document.getElementById('left-win-meta').textContent = `${state.newsFeed.length} BULLETINS`;
    el.className = 'win-body space-dark';

    const feed = state.newsFeed;
    ui.newsIndex = Math.max(0, Math.min(feed.length - 1, ui.newsIndex));
    const cur = feed[ui.newsIndex];

    el.innerHTML = `
      ${cur ? `
        <div class="retro-box dark mb-6">
          <div style="color:#f5e663;font-weight:bold;">${window.EOS.formatQuarter(cur.quarter)} — #${feed.length - ui.newsIndex}</div>
          <div>From: <b>${esc(cur.source)}</b></div>
          <div>Topic: <b>${esc(cur.topic)}</b></div>
          <p style="font-size:14px;color:#ffffff;margin:10px 0;">${esc(cur.headline)}</p>
          <div class="flex-row">
            <button class="retro-btn small" id="btn-news-prev" ${ui.newsIndex <= 0 ? 'disabled' : ''}>◀ Newer</button>
            <button class="retro-btn small" id="btn-news-next" ${ui.newsIndex >= feed.length - 1 ? 'disabled' : ''}>Older ▶</button>
          </div>
        </div>
      ` : ''}
      <div class="retro-box dark">
        <b style="color:#969cff;">RECENT WIRE FEED</b>
        <div style="max-height:240px;overflow-y:auto;margin-top:6px;">
          ${feed.slice(0, 25).map((n, i) => `
            <div data-pick-news="${i}" style="padding:4px 0;border-bottom:1px solid #26293d;cursor:pointer;${i === ui.newsIndex ? 'color:#96f296;' : ''}">
              <span style="color:#f5e663;">[${window.EOS.formatQuarter(n.quarter)}]</span> <b>${esc(n.topic)}:</b> ${esc(n.headline)}
            </div>
          `).join('')}
        </div>
      </div>
    `;
    const bp = document.getElementById('btn-news-prev');
    const bn = document.getElementById('btn-news-next');
    if (bp) bp.onclick = () => { ui.newsIndex--; SFX().click(); render(); };
    if (bn) bn.onclick = () => { ui.newsIndex++; SFX().click(); render(); };
    el.querySelectorAll('[data-pick-news]').forEach(d => {
      d.onclick = () => { ui.newsIndex = Number(d.dataset.pickNews); SFX().click(); render(); };
    });
  }

  function renderIncomeView(el, dir) {
    const s = dir.lastQuarterSummary;
    document.getElementById('left-win-title').textContent = `INCOME SUMMARY — ${dir.name.toUpperCase()}`;
    document.getElementById('left-win-meta').textContent = window.EOS.formatQuarter(state.quarter);
    el.className = 'win-body';

    el.innerHTML = `
      <div class="retro-box mb-6">
        <b>LAST QUARTER P&amp;L STATEMENT</b>
        <table class="retro-table mt-6">
          <tbody>
            <tr><td>Gross Commerce Revenue</td><td class="num" style="color:#116622;">+${s.revenue.toFixed(1)} cr</td></tr>
            <tr><td>Savings Interest Earned (7%/qtr)</td><td class="num" style="color:#116622;">+${s.interestEarned.toFixed(1)} cr</td></tr>
            <tr><td>Total Module &amp; Station Operating Costs</td><td class="num" style="color:#a8001c;">-${s.opCost.toFixed(1)} cr</td></tr>
            <tr><td>Corporate Sponsor Savings</td><td class="num" style="color:#116622;">(${s.sponsorSavings.toFixed(1)} cr covered)</td></tr>
            <tr><td>Loan Interest Paid (10%/qtr)</td><td class="num" style="color:#a8001c;">-${s.interestPaid.toFixed(1)} cr</td></tr>
            <tr><td><b>Net Quarterly Cash Flow</b></td><td class="num"><b>${s.netIncome >= 0 ? '+' : ''}${s.netIncome.toFixed(1)} cr</b></td></tr>
          </tbody>
        </table>
      </div>
      <div class="retro-box">
        <b>CURRENT BALANCE SHEET</b>
        <table class="retro-table mt-6">
          <tbody>
            <tr><td>Cash On Hand (COH)</td><td class="num"><b>${dir.cash.toFixed(1)} cr</b></td></tr>
            <tr><td>SS Bank Savings</td><td class="num">${dir.savings.toFixed(1)} cr</td></tr>
            <tr><td>SS Bank Loan Debt</td><td class="num">${dir.loan.toFixed(1)} cr</td></tr>
            <tr><td>Credit Limit</td><td class="num">${S().getCreditLimit(dir).toFixed(1)} cr</td></tr>
            <tr><td>Macro Cost Inflation Index</td><td class="num">${(state.costMultiplier * 100).toFixed(0)}%</td></tr>
          </tbody>
        </table>
      </div>
    `;
  }

  function renderWinningView(el) {
    document.getElementById('left-win-title').textContent = 'WHO IS WINNING — FEDERATION STANDINGS';
    document.getElementById('left-win-meta').textContent = window.EOS.MISSION_BY_ID[state.missionId].name.toUpperCase();
    el.className = 'win-body';

    const ranked = [...state.directors].sort((a, b) => {
      if (state.missionId === 'search_life') return b.missionPoints - a.missionPoints;
      return S().getTotalTechPoints(b) - S().getTotalTechPoints(a);
    });

    el.innerHTML = `
      <table class="retro-table mb-6">
        <thead>
          <tr><th>#</th><th>Director</th><th class="num">Tech Pts</th><th class="num">Mission Pts</th><th class="num">Cash+Sav</th><th class="num">Debt</th><th class="num">Stations</th></tr>
        </thead>
        <tbody>
          ${ranked.map((d, i) => `
            <tr>
              <td><b>${i + 1}</b></td>
              <td><b>${esc(d.name)}</b> ${d.isAI ? '<span class="badge research">AI</span>' : ''} ${d.bankrupt ? '<span class="badge inactive">BANKRUPT</span>' : ''}</td>
              <td class="num"><b>${S().getTotalTechPoints(d)}</b></td>
              <td class="num">${d.missionPoints}</td>
              <td class="num">${(d.cash + d.savings).toFixed(1)}</td>
              <td class="num">${d.loan.toFixed(1)}</td>
              <td class="num">${d.stations.length}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      <div class="retro-box">
        <b>KEY TECH LEVELS BY DIRECTOR</b>
        <table class="retro-table mt-6">
          <thead><tr><th>Director</th><th>Con</th><th>Tra</th><th>Med</th><th>Eng</th><th>Mat</th><th>Fab</th></tr></thead>
          <tbody>
            ${ranked.map(d => `
              <tr>
                <td><b>${esc(d.name)}</b></td>
                <td>${window.EOS.formatTechLevel(d.techLevel.Con)}</td>
                <td>${window.EOS.formatTechLevel(d.techLevel.Tra)}</td>
                <td>${window.EOS.formatTechLevel(d.techLevel.Med)}</td>
                <td>${window.EOS.formatTechLevel(d.techLevel.Eng)}</td>
                <td>${window.EOS.formatTechLevel(d.techLevel.Mat)}</td>
                <td>${window.EOS.formatTechLevel(d.techLevel.Fab)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderModuleSummaryView(el, dir) {
    document.getElementById('left-win-title').textContent = 'MODULE SUMMARY MATRIX';
    document.getElementById('left-win-meta').textContent = dir.name.toUpperCase();
    el.className = 'win-body';

    const rows = [];
    for (const m of window.EOS.MODULES) {
      if (m.category !== 'CommerceResearch') continue;
      let com = 0, res = 0, inact = 0;
      for (const st of dir.stations) {
        for (const pm of st.modules) {
          if (pm.defId !== m.id) continue;
          if (pm.status === 'Commerce') com++;
          else if (pm.status === 'Research') res++;
          else inact++;
        }
      }
      if (com + res + inact === 0) continue;
      rows.push(`
        <tr>
          <td><b>${esc(m.name)}</b></td>
          <td class="num">${com}</td>
          <td class="num">${(dir.prices[m.id] || m.baseCharge).toFixed(1)}</td>
          <td class="num">${res}</td>
          <td>${dir.researchGoal[m.id] || 'Enhancement'}</td>
          <td>
            <button class="retro-btn small" data-flip-all-com="${m.id}">All Com</button>
            <button class="retro-btn small accent" data-flip-all-res="${m.id}">All Res</button>
          </td>
        </tr>
      `);
    }

    el.innerHTML = rows.length ? `
      <table class="retro-table">
        <thead><tr><th>Module Type</th><th class="num">Com</th><th class="num">Price</th><th class="num">Res</th><th>R&amp;D Goal</th><th>Quick Flip</th></tr></thead>
        <tbody>${rows.join('')}</tbody>
      </table>
    ` : `<div class="retro-box">No Commerce/Research modules built yet. Place labs on your station first!</div>`;

    el.querySelectorAll('[data-flip-all-com]').forEach(b => {
      b.onclick = () => { dispatch({ type: 'BULK_SET_STATUS', defId: b.dataset.flipAllCom, status: 'Commerce' }); SFX().click(); };
    });
    el.querySelectorAll('[data-flip-all-res]').forEach(b => {
      b.onclick = () => { dispatch({ type: 'BULK_SET_STATUS', defId: b.dataset.flipAllRes, status: 'Research' }); SFX().click(); };
    });
  }

  function renderMissionGoalView(el) {
    const m = window.EOS.MISSION_BY_ID[state.missionId];
    document.getElementById('left-win-title').textContent = `MISSION GOAL — ${m.name.toUpperCase()}`;
    document.getElementById('left-win-meta').textContent = m.difficulty;
    el.className = 'win-body space-dark';

    el.innerHTML = `
      <div class="retro-box dark mb-6">
        <h3 style="margin:0 0 8px;color:#96f296;">${esc(m.name)}</h3>
        <p>${esc(m.summary)}</p>
        <p style="color:#969cff;"><b>Strategy Hint (Appendix E):</b> ${esc(m.hint)}</p>
      </div>
    `;
  }

  function renderLibModulesView(el) {
    const def = window.EOS.MODULE_BY_ID[ui.libModuleId] || window.EOS.MODULES[0];
    document.getElementById('left-win-title').textContent = `SS LIBRARY — ${def.name.toUpperCase()}`;
    document.getElementById('left-win-meta').textContent = `${window.EOS.MODULES.indexOf(def) + 1} / 39`;
    el.className = 'win-body space-dark';

    const idx = window.EOS.MODULES.indexOf(def);
    el.innerHTML = `
      <div class="retro-box dark mb-6">
        <div class="grid-2" style="align-items:center;">
          <canvas id="lib-mod-canvas" width="420" height="280" style="width:210px;height:140px;border:2px solid #fff;background:#0b0c12;margin:0 auto;display:block;"></canvas>
          <div style="font-size:13px;line-height:1.5;">
            <div><b>${def.life < 0 ? `${-def.life} Crew` : '0 Crew'}</b></div>
            <div>${def.life >= 0 ? `Adds ${def.life} Life` : `Uses ${-def.life} Life`}</div>
            <div>${def.ggym >= 0 ? `Adds ${def.ggym} GGym` : `Uses ${-def.ggym} GGym`}</div>
            <div>${def.power >= 0 ? `Adds ${def.power} Pwr` : `Uses ${-def.power} Pwr`}</div>
            <div>${def.mass} Shuttle ton(s)</div>
            <div><b>${S().getBuyCost(state, def.id).toFixed(1)} buy</b> (base ${def.baseCostBuy.toFixed(1)})</div>
          </div>
        </div>
        <hr style="border-color:#3a3e5c;"/>
        <p style="margin:6px 0;">${esc(def.desc)}</p>
        <div class="flex-between" style="color:#96f296;">
          <span>${S().getOpCost(state, def.id).toFixed(1)} to Op • ${def.baseCharge > 0 ? `${def.baseCharge.toFixed(1)} base Chrg` : 'No Commerce'}</span>
          <span style="color:#f5e663;">${def.techPrereq ? `Need ${def.techPrereq.activity} ${window.EOS.formatTechLevel(def.techPrereq.level)}` : 'No Tech Prereq'}</span>
        </div>
      </div>
      <div class="flex-between mb-6">
        <button class="retro-btn small" id="btn-lib-prev">◀ Previous</button>
        <select id="sel-lib-mod">
          ${window.EOS.MODULES.map(m => `<option value="${m.id}" ${m.id === def.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
        </select>
        <button class="retro-btn small" id="btn-lib-next">Next ▶</button>
      </div>
    `;
    Spr().renderModulePreview(document.getElementById('lib-mod-canvas'), def.id, 0, 'Active');
    document.getElementById('btn-lib-prev').onclick = () => {
      ui.libModuleId = window.EOS.MODULES[(idx - 1 + window.EOS.MODULES.length) % window.EOS.MODULES.length].id;
      SFX().click(); render();
    };
    document.getElementById('btn-lib-next').onclick = () => {
      ui.libModuleId = window.EOS.MODULES[(idx + 1) % window.EOS.MODULES.length].id;
      SFX().click(); render();
    };
    document.getElementById('sel-lib-mod').onchange = (e) => { ui.libModuleId = e.target.value; SFX().click(); render(); };
  }

  function renderLibActivitiesView(el) {
    const act = window.EOS.ACTIVITY_BY_ID[ui.libActivityId] || window.EOS.ACTIVITIES[0];
    const mods = window.EOS.MODULES.filter(m => m.activities.includes(act.id));
    document.getElementById('left-win-title').textContent = `ACTIVITY LIBRARY — ${act.name.toUpperCase()}`;
    document.getElementById('left-win-meta').textContent = `${act.ptsPerLevel} TECH PTS / LEVEL`;
    el.className = 'win-body space-dark';

    el.innerHTML = `
      <div class="retro-box dark mb-6">
        <div class="flex-row mb-6">
          ${window.EOS.ACTIVITIES.map(a => `<button class="retro-btn small ${a.id === act.id ? 'primary' : ''}" data-la="${a.id}">${a.id}</button>`).join('')}
        </div>
        <h3 style="margin:6px 0;color:#96f296;">${esc(act.name)}</h3>
        <p>${esc(act.desc)}</p>
        <div style="color:#969cff;font-weight:bold;">${act.ptsPerLevel} Tech Points per Level</div>
        <div class="mt-6"><b>Modules in Activity:</b></div>
        <ul style="margin:4px 0 0 18px;">
          ${mods.map(m => `<li>${esc(m.name)} ${m.techPrereq ? `(${m.techPrereq.activity} ${window.EOS.formatTechLevel(m.techPrereq.level)})` : ''}</li>`).join('')}
        </ul>
      </div>
    `;
    el.querySelectorAll('[data-la]').forEach(b => {
      b.onclick = () => { ui.libActivityId = b.dataset.la; SFX().click(); render(); };
    });
  }

  function renderLibOrbitsView(el) {
    const systems = [...new Set(window.EOS.SOLAR_SYSTEM.map(b => b.system))];
    const worlds = window.EOS.SOLAR_SYSTEM.filter(b => b.system === ui.libSystem);
    const body = window.EOS.BODY_BY_ID[ui.libBodyId] || worlds[0];
    document.getElementById('left-win-title').textContent = `ORBIT LIBRARY — ${body.name.toUpperCase()}`;
    document.getElementById('left-win-meta').textContent = ui.libSystem.toUpperCase();
    el.className = 'win-body space-dark';

    el.innerHTML = `
      <div class="flex-row mb-6">
        ${systems.map(s => `<button class="retro-btn small ${s === ui.libSystem ? 'accent' : ''}" data-ls="${s}">${s}</button>`).join('')}
      </div>
      <div class="grid-2">
        <div class="retro-box dark">
          <b style="color:#6ef0f5;">${esc(body.name)}</b>
          <p style="margin:8px 0;font-size:13px;">${esc(body.desc)}</p>
          <div class="text-light-muted">Type: ${body.type} • Escape Fuel: ${body.fuelEscape} • Relay: ${body.outer ? 'Jupiter Com Base' : 'Earth Com Base'}</div>
        </div>
        <div class="retro-box dark">
          <b>${esc(ui.libSystem)} Worlds</b>
          <div class="cmd-list mt-6">
            ${worlds.map(w => `
              <button class="cmd-item ${w.id === body.id ? 'selected' : ''}" data-lb="${w.id}">
                <span>● ${esc(w.name)}</span><span style="font-size:10px;">${w.type}</span>
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    `;
    el.querySelectorAll('[data-ls]').forEach(b => {
      b.onclick = () => {
        ui.libSystem = b.dataset.ls;
        ui.libBodyId = window.EOS.SOLAR_SYSTEM.find(w => w.system === ui.libSystem).id;
        SFX().click(); render();
      };
    });
    el.querySelectorAll('[data-lb]').forEach(b => {
      b.onclick = () => { ui.libBodyId = b.dataset.lb; SFX().click(); render(); };
    });
  }

  function renderLibClassesView(el) {
    document.getElementById('left-win-title').textContent = 'CLASS & RECIPE LIBRARY (APPENDICES B & C)';
    document.getElementById('left-win-meta').textContent = 'MODULAR + ADVANCED';
    el.className = 'win-body';

    el.innerHTML = `
      <div class="retro-box mb-6">
        <b>MODULAR STATION SPECIALIZATIONS</b>
        <table class="retro-table mt-6">
          <thead><tr><th>Class</th><th>Requirement</th><th>Effect</th></tr></thead>
          <tbody>
            <tr><td><b>Sci Lab</b></td><td>7 Science modules</td><td>Increases Breakthrough probability</td></tr>
            <tr><td><b>Com Base</b></td><td>7 Communications modules</td><td>Relays 7 Probes / 3 Stations (Jupiter Com Base reaches Saturn+)</td></tr>
            <tr><td><b>Life Sci</b></td><td>7 Life Science modules</td><td>Boosts Commerce % Use across all modules</td></tr>
            <tr><td><b>Trans Base</b></td><td>3 Shuttle Ports OR 7 Space Tugs</td><td>+1 extra new station license per quarter</td></tr>
            <tr><td><b>Const Base</b></td><td>7 Construction modules</td><td>Increases Breakthroughs in Mat, Fab, Con</td></tr>
            <tr><td><b>Class 1</b></td><td>Any 2+ classes above</td><td>Combines all earned class bonuses</td></tr>
          </tbody>
        </table>
      </div>
      <div class="retro-box">
        <b>ADVANCED STATION CARGO RECIPES</b>
        <table class="retro-table mt-6">
          <thead><tr><th>Advanced Station</th><th>Required Cargo</th><th>Location</th></tr></thead>
          <tbody>
            ${Object.values(window.EOS.ADVANCED_CLASSES).map(a => `
              <tr>
                <td><b>${esc(a.name)}</b></td>
                <td>${Object.entries(a.cargo).map(([id, n]) => `${n}× ${window.EOS.MODULE_BY_ID[id].name}`).join(', ')}${a.oreRequired ? ` + ${a.oreRequired} ore` : ''}</td>
                <td>${a.placement}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function fmtSigned(n) { return n > 0 ? `+${n}` : `${n}`; }

  return {
    init,
    getState: () => state,
    getUI: () => ui,
    setView: (topMenu, view) => {
      if (topMenu) ui.topMenu = topMenu;
      if (view) ui.view = view;
      render();
    },
    dispatch,
    startNewMission
  };
})();

window.addEventListener('DOMContentLoaded', () => window.EOS.App.init());
