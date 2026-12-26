import './style.css';
import { CameraViewMode, EagleModelSource, EaglePodType } from './eagle/types';
import { MISSION_DURATION, MissionSnapshot } from './mission/orbitDemo';
import { CameraPreset, EagleViewerScene } from './viewer/viewerScene';

const canvas = document.getElementById('viewport') as HTMLCanvasElement;

// HUD DOM references
const povHud = document.getElementById('pov-hud') as HTMLElement;
const povHorizon = document.getElementById('pov-horizon') as HTMLElement;
const povPitchReadout = document.getElementById('pov-pitch-readout') as HTMLElement;
const povAltReadout = document.getElementById('pov-alt-readout') as HTMLElement;

const phaseTitleEl = document.getElementById('phase-title') as HTMLElement;
const phaseDetailEl = document.getElementById('phase-detail') as HTMLElement;
const phaseSubtitleEl = document.getElementById('phase-subtitle') as HTMLElement;
const missionBannerEl = document.getElementById('mission-banner') as HTMLElement;
const countdownEl = document.getElementById('countdown-callout') as HTMLElement;
const countdownNumEl = document.getElementById('countdown-num') as HTMLElement;

const valMissionTime = document.getElementById('val-mission-time') as HTMLElement;
const timelineSlider = document.getElementById('slider-timeline') as HTMLInputElement;
const playPauseBtn = document.getElementById('btn-play-pause') as HTMLButtonElement;
const restartBtn = document.getElementById('btn-restart') as HTMLButtonElement;
const speedBtn = document.getElementById('btn-speed') as HTMLButtonElement;
const orbitGuideBtn = document.getElementById('btn-orbit-guide') as HTMLButtonElement;
const loopBtn = document.getElementById('btn-loop') as HTMLButtonElement;

const missionControlsGroup = document.getElementById('mission-controls-group') as HTMLElement;
const hangarControlsGroup = document.getElementById('hangar-controls') as HTMLElement;

const telAlt = document.getElementById('tel-alt') as HTMLElement;
const telSpd = document.getElementById('tel-spd') as HTMLElement;
const telVs = document.getElementById('tel-vs') as HTMLElement;
const telOrbit = document.getElementById('tel-orbit') as HTMLElement;
const telGear = document.getElementById('tel-gear') as HTMLElement;

const barMain = document.getElementById('bar-main') as HTMLElement;
const barVtol = document.getElementById('bar-vtol') as HTMLElement;
const barRcs = document.getElementById('bar-rcs') as HTMLElement;
const barRetro = document.getElementById('bar-retro') as HTMLElement;

let scrubbing = false;
let lastMissionSnap: MissionSnapshot | null = null;

function updateMissionHud(snap: MissionSnapshot, mode: CameraViewMode): void {
  lastMissionSnap = snap;
  phaseTitleEl.textContent = snap.phaseName;
  phaseDetailEl.textContent = snap.phaseDetail;

  if (snap.countdown !== null) {
    countdownEl.hidden = false;
    countdownNumEl.textContent = String(snap.countdown);
  } else {
    countdownEl.hidden = true;
  }

  if (!scrubbing) {
    timelineSlider.value = snap.time.toFixed(1);
  }
  valMissionTime.textContent = `${snap.time.toFixed(1).padStart(4, '0')}s / ${MISSION_DURATION.toFixed(0)}s`;

  // Telemetry strip
  telAlt.textContent = `${snap.altitude.toFixed(1)} m`;
  telSpd.textContent = `${snap.speed.toFixed(1)} m/s`;
  const vsSign = snap.verticalSpeed >= 0 ? '+' : '';
  telVs.textContent = `${vsSign}${snap.verticalSpeed.toFixed(1)}`;
  telOrbit.textContent = `${Math.round(snap.orbitAngleDeg)}°`;
  telGear.textContent = snap.gearExtended ? 'DOWN' : 'UP';

  // Live thruster bars
  const rcsMag = Math.min(
    1,
    Math.max(Math.abs(snap.rcs.pitch), Math.abs(snap.rcs.yaw), Math.abs(snap.rcs.roll))
  );
  barMain.style.width = `${Math.round(snap.mainThrust * 100)}%`;
  barVtol.style.width = `${Math.round(snap.vtolThrust * 100)}%`;
  barRcs.style.width = `${Math.round(rcsMag * 100)}%`;
  barRetro.style.width = `${Math.round(snap.rcs.retro * 100)}%`;

  // POV Cockpit Horizon & Pitch Ladder
  const isPov = mode === 'pov';
  povHud.hidden = !isPov;
  if (isPov) {
    const pitchPx = Math.max(-42, Math.min(42, snap.pitchDeg * 1.45));
    povHorizon.style.transform = `translateY(${pitchPx}px)`;
    const pSign = snap.pitchDeg >= 0 ? '+' : '';
    povPitchReadout.textContent = `PITCH ${pSign}${snap.pitchDeg.toFixed(0)}°`;
    povAltReadout.textContent = `ALT ${snap.altitude.toFixed(0)}m`;
  }
}

const viewer = new EagleViewerScene(canvas, {
  onMissionTick: updateMissionHud
});

// Collapsible control panel
const togglePanelBtn = document.getElementById('toggle-panel') as HTMLButtonElement;
const panelBody = document.getElementById('panel-body') as HTMLElement;
togglePanelBtn.addEventListener('click', () => {
  const collapsed = panelBody.classList.toggle('collapsed');
  togglePanelBtn.textContent = collapsed ? '+' : '−';
});

// View Mode Switcher (1: POV · 2: Chase · 3: Drone · 4: Hangar)
const viewButtons = document.querySelectorAll<HTMLButtonElement>('#view-buttons button');
const setViewMode = (mode: CameraViewMode) => {
  viewer.setViewMode(mode);
  viewButtons.forEach((b) => b.classList.toggle('active', b.dataset.view === mode));

  const isHangar = mode === 'hangar';
  hangarControlsGroup.hidden = !isHangar;
  missionControlsGroup.hidden = isHangar;
  missionBannerEl.hidden = isHangar;
  if (isHangar) {
    povHud.hidden = true;
    countdownEl.hidden = true;
    phaseSubtitleEl.textContent = 'Hangar Inspector · Pad 2';
  } else {
    phaseSubtitleEl.textContent = `Lunar Orbit Demo · ${mode.toUpperCase()} CAM`;
  }
};

viewButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    setViewMode(btn.dataset.view as CameraViewMode);
  });
});

// Mission Demo Playback Controls
const syncPlayPauseBtn = () => {
  playPauseBtn.textContent = viewer.mission.playing ? '⏸ Pause' : '▶ Play';
  playPauseBtn.classList.toggle('active', viewer.mission.playing);
};

playPauseBtn.addEventListener('click', () => {
  viewer.mission.playing = !viewer.mission.playing;
  syncPlayPauseBtn();
});

restartBtn.addEventListener('click', () => {
  viewer.mission.reset(true);
  syncPlayPauseBtn();
});

const speeds = [1, 2, 0.5];
let speedIdx = 0;
speedBtn.addEventListener('click', () => {
  speedIdx = (speedIdx + 1) % speeds.length;
  viewer.mission.speedMultiplier = speeds[speedIdx];
  speedBtn.textContent = `${speeds[speedIdx]}× Speed`;
  speedBtn.classList.toggle('active', speeds[speedIdx] !== 1);
});

timelineSlider.addEventListener('pointerdown', () => {
  scrubbing = true;
});
timelineSlider.addEventListener('pointerup', () => {
  scrubbing = false;
});
timelineSlider.addEventListener('input', () => {
  viewer.mission.seek(Number(timelineSlider.value));
});

let orbitGuideOn = true;
orbitGuideBtn.addEventListener('click', () => {
  orbitGuideOn = !orbitGuideOn;
  viewer.world.setOrbitGuideVisible(orbitGuideOn);
  orbitGuideBtn.classList.toggle('active', orbitGuideOn);
});

loopBtn.addEventListener('click', () => {
  viewer.mission.loop = !viewer.mission.loop;
  loopBtn.textContent = viewer.mission.loop ? 'Loop: ON' : 'Loop: OFF';
  loopBtn.classList.toggle('active', viewer.mission.loop);
});

// Model source switcher (Eagle.3ds vs Procedural)
const modelButtons = document.querySelectorAll<HTMLButtonElement>('#model-buttons button');
modelButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const source = btn.dataset.model as EagleModelSource;
    viewer.setModelSource(source);
    modelButtons.forEach((b) => b.classList.toggle('active', b === btn));
  });
});

// Mission Pod selector
const podButtons = document.querySelectorAll<HTMLButtonElement>('#pod-buttons button');
podButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const pod = btn.dataset.pod as EaglePodType;
    viewer.eagle.setPodType(pod);
    podButtons.forEach((b) => b.classList.toggle('active', b === btn));
  });
});

// Hangar Inspector Controls
const detachBtn = document.getElementById('btn-detach-pod') as HTMLButtonElement;
let podDetached = false;
detachBtn.addEventListener('click', () => {
  podDetached = !podDetached;
  viewer.eagle.setPodDetached(podDetached);
  detachBtn.classList.toggle('active', podDetached);
  detachBtn.textContent = podDetached ? 'Pod Clamps: RELEASED' : 'Pod Clamps: LOCKED';
});

const gearBtn = document.getElementById('btn-gear') as HTMLButtonElement;
let gearExtended = true;
gearBtn.addEventListener('click', () => {
  gearExtended = !gearExtended;
  viewer.eagle.setGearExtended(gearExtended);
  gearBtn.classList.toggle('active', gearExtended);
  gearBtn.textContent = gearExtended ? 'Landing Gear: DOWN' : 'Landing Gear: RETRACTED';
});

const mainSlider = document.getElementById('slider-main-thrust') as HTMLInputElement;
const mainVal = document.getElementById('val-main-thrust') as HTMLElement;
mainSlider.addEventListener('input', () => {
  const v = Number(mainSlider.value);
  mainVal.textContent = `${v}%`;
  viewer.eagle.setMainThrust(v / 100);
  barMain.style.width = `${v}%`;
});

const vtolSlider = document.getElementById('slider-vtol-thrust') as HTMLInputElement;
const vtolVal = document.getElementById('val-vtol-thrust') as HTMLElement;
let savedVtolBeforeSpace = 0;

vtolSlider.addEventListener('input', () => {
  const v = Number(vtolSlider.value);
  vtolVal.textContent = `${v}%`;
  viewer.eagle.setVtolThrust(v / 100);
  barVtol.style.width = `${v}%`;
});

const explodedBtn = document.getElementById('btn-exploded') as HTMLButtonElement;
let exploded = false;
explodedBtn.addEventListener('click', () => {
  exploded = !exploded;
  viewer.eagle.setExploded(exploded);
  explodedBtn.classList.toggle('active', exploded);
});

const wireframeBtn = document.getElementById('btn-wireframe') as HTMLButtonElement;
let wireframe = false;
wireframeBtn.addEventListener('click', () => {
  wireframe = !wireframe;
  viewer.eagle.setWireframe(wireframe);
  wireframeBtn.classList.toggle('active', wireframe);
});

const camButtons = document.querySelectorAll<HTMLButtonElement>('#camera-buttons button');
camButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const preset = btn.dataset.cam as CameraPreset;
    viewer.setCameraPreset(preset);
    camButtons.forEach((b) => b.classList.toggle('active', b === btn));
  });
});

// Keyboard shortcuts (matching LightCycles3D: 1/2/3/V views, Q/E drone orbit, P pause, R replay)
const keysHeld = new Set<string>();
const updateDroneInput = () => {
  const dir = (keysHeld.has('e') ? 1 : 0) - (keysHeld.has('q') ? 1 : 0);
  viewer.setDroneOrbitInput(dir);
};

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keysHeld.add(k);
  updateDroneInput();

  if (k === '1') {
    setViewMode('pov');
  } else if (k === '2') {
    setViewMode('chase');
  } else if (k === '3') {
    setViewMode('drone');
  } else if (k === '4') {
    setViewMode('hangar');
  } else if (k === 'v') {
    const cycle: CameraViewMode[] = ['pov', 'chase', 'drone'];
    const idx = cycle.indexOf(viewer.getViewMode());
    setViewMode(cycle[(idx + 1) % cycle.length]);
  } else if (k === 'p') {
    viewer.mission.playing = !viewer.mission.playing;
    syncPlayPauseBtn();
  } else if (k === 'r') {
    viewer.mission.reset(true);
    syncPlayPauseBtn();
  } else if (e.code === 'Space' && !e.repeat && viewer.getViewMode() === 'hangar') {
    e.preventDefault();
    savedVtolBeforeSpace = Number(vtolSlider.value);
    viewer.setVtolTestHeld(true);
    vtolSlider.value = String(Math.max(savedVtolBeforeSpace, 85));
    vtolVal.textContent = `${vtolSlider.value}%`;
  }
});

window.addEventListener('keyup', (e) => {
  keysHeld.delete(e.key.toLowerCase());
  updateDroneInput();

  if (e.code === 'Space' && viewer.getViewMode() === 'hangar') {
    e.preventDefault();
    viewer.setVtolTestHeld(false);
    vtolSlider.value = String(savedVtolBeforeSpace);
    vtolVal.textContent = `${savedVtolBeforeSpace}%`;
    viewer.eagle.setVtolThrust(savedVtolBeforeSpace / 100);
  }
});

// Expose viewer handle for automated verification & Vibe Hub screenshot capture
(window as unknown as Record<string, unknown>).__EAGLE_VIEWER__ = {
  viewer,
  setViewMode,
  getMissionSnapshot: () => lastMissionSnap
};
