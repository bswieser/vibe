// E.O.S.: Earth Orbit Stations — Local Mission Disk Saves + Multiplayer Transport Hook
window.EOS = window.EOS || {};

window.EOS.Storage = (function () {
  const PREFIX = 'ss_mission_disk_v1_';
  const AUTOSAVE_KEY = PREFIX + 'autosave';
  const SLOTS = ['slot1', 'slot2', 'slot3', 'slot4', 'slot5'];

  function buildMeta(state, label) {
    const mission = window.EOS.MISSION_BY_ID[state.missionId];
    return {
      label: label || (mission ? mission.name : state.missionId),
      missionId: state.missionId,
      missionName: mission ? mission.name : state.missionId,
      quarter: state.quarter,
      dateStr: window.EOS.formatQuarter(state.quarter),
      directors: state.directors.map(d => `${d.name}${d.isAI ? ' [AI]' : ''}`).join(', '),
      savedAt: new Date().toISOString()
    };
  }

  function saveSlot(slotId, state, customLabel) {
    try {
      const payload = { meta: buildMeta(state, customLabel), state };
      localStorage.setItem(PREFIX + slotId, JSON.stringify(payload));
      return { ok: true };
    } catch (e) {
      return { ok: false, error: 'Local storage full or unavailable: ' + e.message };
    }
  }

  function autoSave(state) {
    try {
      const payload = { meta: buildMeta(state, 'AUTO-SAVE'), state };
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
      return true;
    } catch (_) {
      return false;
    }
  }

  function loadSlot(slotId) {
    try {
      const key = slotId === 'autosave' ? AUTOSAVE_KEY : PREFIX + slotId;
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.state ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function deleteSlot(slotId) {
    const key = slotId === 'autosave' ? AUTOSAVE_KEY : PREFIX + slotId;
    localStorage.removeItem(key);
  }

  function listSlots() {
    const out = [];
    const auto = loadSlot('autosave');
    out.push({ slotId: 'autosave', name: 'Auto-Save Mission Disk', meta: auto ? auto.meta : null });
    SLOTS.forEach((id, i) => {
      const rec = loadSlot(id);
      out.push({ slotId: id, name: `Mission Disk ${i + 1}`, meta: rec ? rec.meta : null });
    });
    return out;
  }

  function exportJson(state) {
    const payload = { format: 'SS_MISSION_DISK_V1', meta: buildMeta(state), state };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ss_${state.missionId}_q${state.quarter}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function importJsonText(text) {
    const parsed = JSON.parse(text);
    const state = parsed.state || parsed;
    if (!state || !state.missionId || !Array.isArray(state.directors)) {
      throw new Error('Invalid SS Mission Disk JSON.');
    }
    return state;
  }

  return { saveSlot, autoSave, loadSlot, deleteSlot, listSlots, exportJson, importJsonText };
})();

// Multiplayer-ready transport bridge (future WebSocket / WebRTC room sync plugs straight in here!)
window.EOS.Multiplayer = (function () {
  let _transport = null;
  let _onRemote = null;

  return {
    isConnected() { return !!_transport; },
    registerTransport(transport, onRemoteAction) {
      _transport = transport;
      _onRemote = onRemoteAction;
    },
    disconnect() {
      _transport = null;
      _onRemote = null;
    },
    sendAction(action) {
      if (_transport && typeof _transport.send === 'function') {
        _transport.send(JSON.stringify({ kind: 'EOS_ACTION', action }));
      }
    },
    receiveRaw(raw) {
      const msg = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (msg && msg.kind === 'EOS_ACTION' && _onRemote) {
        _onRemote(msg.action);
      }
    }
  };
})();
