import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Eagle3dsModel } from '../eagle/eagle3dsModel';
import { EagleModel } from '../eagle/eagleModel';
import { CameraViewMode, EagleCraft, EagleModelSource } from '../eagle/types';
import { LunarWorld } from '../mission/lunarWorld';
import { LunarOrbitDemo, MissionSnapshot } from '../mission/orbitDemo';

export type CameraPreset = 'hero' | 'beak' | 'engines' | 'side' | 'top' | 'pad';

interface CameraGoal {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

const CAMERA_PRESETS: Record<CameraPreset, CameraGoal> = {
  hero: {
    position: new THREE.Vector3(15.5, 8.2, -17.5),
    target: new THREE.Vector3(0, 2.0, 0)
  },
  beak: {
    position: new THREE.Vector3(3.1, 4.15, -13.8),
    target: new THREE.Vector3(0, 3.15, -9.2)
  },
  engines: {
    position: new THREE.Vector3(7.2, 4.0, 16.4),
    target: new THREE.Vector3(0, 2.4, 7.6)
  },
  side: {
    position: new THREE.Vector3(24.0, 3.0, 0),
    target: new THREE.Vector3(0, 2.0, 0)
  },
  top: {
    position: new THREE.Vector3(0.01, 27.0, -0.01),
    target: new THREE.Vector3(0, 1.8, 0)
  },
  pad: {
    position: new THREE.Vector3(11.4, 1.35, -13.2),
    target: new THREE.Vector3(0, 2.0, -1.2)
  }
};

const SUN_DIRECTION = new THREE.Vector3(0.56, 0.68, -0.47).normalize();
const WORLD_UP = new THREE.Vector3(0, 1, 0);

export interface ViewerCallbacks {
  onReady?: () => void;
  onMissionTick?: (snapshot: MissionSnapshot, viewMode: CameraViewMode) => void;
}

export class EagleViewerScene {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly controls: OrbitControls;

  public readonly eagle3ds: Eagle3dsModel;
  public readonly eagleProcedural: EagleModel;
  public readonly world: LunarWorld;
  public readonly mission = new LunarOrbitDemo();

  private activeSource: EagleModelSource = '3ds';
  private viewMode: CameraViewMode = 'chase';

  private readonly craftAnchor = new THREE.Group();
  private readonly sunLight: THREE.DirectionalLight;
  private readonly sunTarget = new THREE.Object3D();
  private readonly vtolGlowLight: THREE.PointLight;
  private readonly mainGlowLight: THREE.PointLight;

  // Camera rig state (POV / Chase / Drone)
  private droneOrbitAngle = 0.62;
  private droneOrbitInput = 0; // -1 (Q) .. +1 (E)
  private camPosSmooth = new THREE.Vector3(16, 10, 26);
  private camLookSmooth = new THREE.Vector3(0, 2, 0);
  private camUpSmooth = new THREE.Vector3(0, 1, 0);
  private camInitialized = false;

  // Hangar inspection state
  private vtolTestHeld = false;
  private hoverHeight = 0;
  private transitionGoal: CameraGoal | null = null;

  private readonly callbacks: ViewerCallbacks;
  private clock = new THREE.Clock();
  private rafId = 0;

  // Reusable scratch vectors (zero per-frame GC churn)
  private readonly vDesiredPos = new THREE.Vector3();
  private readonly vDesiredLook = new THREE.Vector3();
  private readonly vDesiredUp = new THREE.Vector3();
  private readonly vLocalRight = new THREE.Vector3();
  private readonly vEyeOffset = new THREE.Vector3();
  private readonly vLookOffset = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, callbacks: ViewerCallbacks = {}) {
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene.background = new THREE.Color(0x020409);

    this.camera = new THREE.PerspectiveCamera(
      50,
      window.innerWidth / window.innerHeight,
      0.22,
      4500
    );
    this.camera.position.set(16, 10, 28);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.maxDistance = 120;
    this.controls.minDistance = 4.5;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.target.copy(CAMERA_PRESETS.hero.target);
    this.controls.enabled = false; // Enabled automatically in Hangar mode

    this.controls.addEventListener('start', () => {
      this.transitionGoal = null;
    });

    // Lighting (sunlight shadow frustum follows the Eagle smoothly around the Moon!)
    const hemi = new THREE.HemisphereLight(0xaec8e8, 0x161a24, 0.56);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff6e8, 2.75);
    this.sunLight.position.copy(SUN_DIRECTION).multiplyScalar(95);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 15;
    this.sunLight.shadow.camera.far = 210;
    const d = 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunTarget);
    this.sunLight.target = this.sunTarget;
    this.scene.add(this.sunLight);

    const rim = new THREE.DirectionalLight(0x5282cf, 0.72);
    rim.position.set(-40, 18, 55);
    this.scene.add(rim);

    // Spherical Moon, Moonbase Alpha Complex, Starfield, Earth & Orbit Guide
    this.world = new LunarWorld();
    this.world.setOrbitGuideVisible(true);
    this.scene.add(this.world.root);

    // Mount both Eagle models inside craftAnchor
    this.eagle3ds = new Eagle3dsModel();
    this.eagleProcedural = new EagleModel();
    this.eagleProcedural.root.visible = false;

    this.craftAnchor.add(this.eagle3ds.root, this.eagleProcedural.root);
    this.scene.add(this.craftAnchor);

    // Dynamic thruster lights attached to the Eagle
    this.vtolGlowLight = new THREE.PointLight(0xffb866, 0, 24, 1.6);
    this.vtolGlowLight.position.set(0, 0.8, 0);
    this.craftAnchor.add(this.vtolGlowLight);

    this.mainGlowLight = new THREE.PointLight(0x7cc8ff, 0, 30, 1.5);
    this.mainGlowLight.position.set(0, 2.5, 13.0);
    this.craftAnchor.add(this.mainGlowLight);

    // Load studio Eagle.3ds immediately
    this.eagle3ds
      .load('./Eagle.3ds')
      .then(() => {
        this.callbacks.onReady?.();
      })
      .catch((err) => {
        console.error('Could not load Eagle.3ds, falling back to procedural model:', err);
        this.setModelSource('procedural');
        this.callbacks.onReady?.();
      });

    window.addEventListener('resize', this.onResize);
    this.animate();
  }

  public get eagle(): EagleCraft {
    return this.activeSource === '3ds' ? this.eagle3ds : this.eagleProcedural;
  }

  public getViewMode(): CameraViewMode {
    return this.viewMode;
  }

  public setViewMode(mode: CameraViewMode): void {
    if (mode === this.viewMode) return;
    this.viewMode = mode;

    const isHangar = mode === 'hangar';
    this.controls.enabled = isHangar;

    if (isHangar) {
      // Snap cleanly back onto Moonbase Alpha Pad 2 for free inspection
      this.craftAnchor.position.set(0, 0, 0);
      this.craftAnchor.quaternion.identity();
      this.eagle.setRcs({ pitch: 0, yaw: 0, roll: 0, retro: 0 });
      this.camera.up.copy(WORLD_UP);
      this.camera.fov = 44;
      this.camera.updateProjectionMatrix();
      this.setCameraPreset('hero');
      this.world.setOrbitGuideVisible(false);
    } else {
      this.transitionGoal = null;
      this.camInitialized = false; // Snap smoothly to the newly selected flight camera
      this.world.setOrbitGuideVisible(true);
    }
  }

  public setDroneOrbitInput(dir: number): void {
    this.droneOrbitInput = dir;
  }

  public setModelSource(source: EagleModelSource): void {
    if (source === this.activeSource) return;
    const prevState = this.eagle.getState();

    this.activeSource = source;
    this.eagle3ds.root.visible = source === '3ds';
    this.eagleProcedural.root.visible = source === 'procedural';

    const next = this.eagle;
    next.setPodType(prevState.podType);
    next.setPodDetached(prevState.podDetached);
    next.setGearExtended(prevState.gearExtended);
    next.setMainThrust(prevState.mainThrust);
    next.setVtolThrust(prevState.vtolThrust);
    next.setRcs(prevState.rcs);
    next.setExploded(prevState.exploded);
    next.setWireframe(prevState.wireframe);
  }

  public setCameraPreset(preset: CameraPreset): void {
    const goal = CAMERA_PRESETS[preset];
    this.transitionGoal = {
      position: goal.position.clone(),
      target: goal.target.clone()
    };
  }

  public setVtolTestHeld(held: boolean): void {
    this.vtolTestHeld = held;
  }

  private onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  private updateFlightCamera(snap: MissionSnapshot, dt: number, elapsed: number): void {
    const pos = snap.position;
    const quat = snap.quaternion;

    // Subtle cockpit/camera rumble during heavy Main or VTOL engine burns
    const thrustLoad = Math.max(snap.mainThrust, snap.vtolThrust * 0.85);
    const rumble = thrustLoad > 0.08 ? thrustLoad * 0.045 : 0;

    if (this.viewMode === 'pov') {
      // 1st-Person Cockpit POV right at the front twin Eagle windshield brow, unobstructed over the lunar horizon
      this.vEyeOffset.set(0, 3.48, -11.75).applyQuaternion(quat).add(pos);
      this.vLookOffset.set(0, 2.55, -36.0).applyQuaternion(quat).add(pos);
      this.vDesiredUp.set(0, 1, 0).applyQuaternion(quat).normalize();

      if (rumble > 0) {
        this.vEyeOffset.x += Math.sin(elapsed * 67) * rumble * 0.6;
        this.vEyeOffset.y += Math.cos(elapsed * 83) * rumble * 0.6;
      }

      this.camera.position.copy(this.vEyeOffset);
      this.camera.up.copy(this.vDesiredUp);
      this.camera.lookAt(this.vLookOffset);

      // Dynamic FOV surge on Main Engine burn (just like LightCycles3D boost FOV!)
      const targetFov = 58 + snap.mainThrust * 7.5;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-5 * dt));
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // 3rd-Person Chase or Panning Drone Cam (both keep Moon-radial localUp aligned smoothly!)
    this.vLocalRight.crossVectors(snap.localForward, snap.localUp).normalize();

    if (this.viewMode === 'chase') {
      // Low-slung cinematic pursuit camera trailing behind the flight path (so you watch the 180-deg retro flip!)
      this.vDesiredPos
        .copy(pos)
        .addScaledVector(snap.localForward, -28.0)
        .addScaledVector(snap.localUp, 8.6)
        .addScaledVector(this.vLocalRight, 4.2);

      this.vDesiredLook
        .copy(pos)
        .addScaledVector(snap.localForward, 6.5)
        .addScaledVector(snap.localUp, 1.8);

      this.vDesiredUp.copy(snap.localUp);
    } else {
      // Panning Orbital Action Drone Cam (auto-orbits gently + manual Q/E orbit offset!)
      this.droneOrbitAngle += dt * (0.20 + this.droneOrbitInput * 1.45);
      const radius = 32.0;
      const height = 10.5 + 3.2 * Math.sin(this.droneOrbitAngle * 0.7);
      const ca = Math.cos(this.droneOrbitAngle);
      const sa = Math.sin(this.droneOrbitAngle);

      this.vDesiredPos
        .copy(pos)
        .addScaledVector(this.vLocalRight, ca * radius)
        .addScaledVector(snap.localForward, sa * radius)
        .addScaledVector(snap.localUp, height);

      this.vDesiredLook.copy(pos).addScaledVector(snap.localUp, 1.6);
      this.vDesiredUp.copy(snap.localUp);
    }

    if (!this.camInitialized) {
      this.camPosSmooth.copy(this.vDesiredPos);
      this.camLookSmooth.copy(this.vDesiredLook);
      this.camUpSmooth.copy(this.vDesiredUp);
      this.camInitialized = true;
    } else {
      const kPos = 1 - Math.exp(-6.5 * dt);
      const kLook = 1 - Math.exp(-9.0 * dt);
      this.camPosSmooth.lerp(this.vDesiredPos, kPos);
      this.camLookSmooth.lerp(this.vDesiredLook, kLook);
      this.camUpSmooth.lerp(this.vDesiredUp, kPos).normalize();
    }

    this.camera.position.copy(this.camPosSmooth);
    if (rumble > 0) {
      this.camera.position.x += Math.sin(elapsed * 58) * rumble * 1.4;
      this.camera.position.y += Math.cos(elapsed * 71) * rumble * 1.4;
    }
    this.camera.up.copy(this.camUpSmooth);
    this.camera.lookAt(this.camLookSmooth);

    const targetFov = this.viewMode === 'chase' ? 50 + snap.mainThrust * 5.0 : 46;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-5 * dt));
      this.camera.updateProjectionMatrix();
    }
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;
    const active = this.eagle;

    let padAlt = 0;
    let vtolEff = 0;
    let mainEff = 0;

    if (this.viewMode === 'hangar') {
      // Free Hangar Inspection Mode on Pad 2
      const targetHover = this.vtolTestHeld ? 2.6 : 0;
      this.hoverHeight = THREE.MathUtils.lerp(this.hoverHeight, targetHover, 1 - Math.exp(-3.8 * dt));
      const hoverBob = this.hoverHeight > 0.15 ? Math.sin(elapsed * 2.8) * 0.09 : 0;
      this.craftAnchor.position.set(0, this.hoverHeight + hoverBob, 0);
      this.craftAnchor.quaternion.identity();

      const st = active.getState();
      if (this.vtolTestHeld && st.vtolThrust < 0.85) {
        active.setVtolThrust(0.85);
      }
      padAlt = this.craftAnchor.position.y;
      vtolEff = active.getState().vtolThrust;
      mainEff = active.getState().mainThrust;

      if (this.transitionGoal) {
        const k = 1 - Math.exp(-5.5 * dt);
        this.camera.position.lerp(this.transitionGoal.position, k);
        this.controls.target.lerp(this.transitionGoal.target, k);
        if (
          this.camera.position.distanceTo(this.transitionGoal.position) < 0.05 &&
          this.controls.target.distanceTo(this.transitionGoal.target) < 0.05
        ) {
          this.transitionGoal = null;
        }
      }
      this.controls.update();
    } else {
      // Live Realistic Lunar Orbit Mission Demo!
      const snap = this.mission.advance(dt);
      this.craftAnchor.position.copy(snap.position);
      this.craftAnchor.quaternion.copy(snap.quaternion);

      active.setMainThrust(snap.mainThrust);
      active.setVtolThrust(snap.vtolThrust);
      active.setRcs(snap.rcs);
      active.setGearExtended(snap.gearExtended);

      padAlt = snap.padProximity;
      vtolEff = snap.vtolThrust;
      mainEff = snap.mainThrust;

      this.updateFlightCamera(snap, dt, elapsed);
      this.callbacks.onMissionTick?.(snap, this.viewMode);
    }

    // Keep sunlight shadow frustum tightly tracking the Eagle anywhere around the Moon!
    this.sunTarget.position.copy(this.craftAnchor.position);
    this.sunLight.position
      .copy(this.craftAnchor.position)
      .addScaledVector(SUN_DIRECTION, 95);

    // Update Eagle animations, plumes & Moonbase Alpha dust/beacons
    active.update(dt, elapsed);
    this.world.update(elapsed, padAlt, vtolEff);

    const flicker = 0.9 + 0.15 * Math.sin(elapsed * 48);
    this.vtolGlowLight.intensity = vtolEff * 16 * flicker;
    this.mainGlowLight.intensity = mainEff * 22 * flicker;

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
