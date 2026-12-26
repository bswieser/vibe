import * as THREE from 'three';

export type EaglePodType = 'passenger' | 'cargo' | 'rescue' | 'lab';
export type EagleModelSource = '3ds' | 'procedural';
export type CameraViewMode = 'pov' | 'chase' | 'drone' | 'hangar';

export interface RcsThrusterCommand {
  pitch: number; // -1 (pitch down / nose down) .. +1 (pitch up / nose up)
  yaw: number;   // -1 (yaw left) .. +1 (yaw right)
  roll: number;  // -1 (roll left) .. +1 (roll right)
  retro: number; // 0..1 (forward-firing braking verniers)
}

export interface EagleControlState {
  podType: EaglePodType;
  podDetached: boolean;
  gearExtended: boolean;
  mainThrust: number; // 0..1
  vtolThrust: number; // 0..1
  rcs: RcsThrusterCommand;
  exploded: boolean;
  wireframe: boolean;
}

export interface EagleModelStats {
  meshCount: number;
  triangleCount: number;
}

/**
 * Shared interface implemented by both the studio Eagle.3ds model and the
 * lightweight procedural Eagle model so Viewer, Mission Demo, and Game can use either seamlessly.
 */
export interface EagleCraft {
  readonly root: THREE.Group;
  setPodType(type: EaglePodType): void;
  setPodDetached(detached: boolean): void;
  setGearExtended(extended: boolean): void;
  setMainThrust(level: number): void;
  setVtolThrust(level: number): void;
  setRcs(cmd: Partial<RcsThrusterCommand>): void;
  setExploded(exploded: boolean): void;
  setWireframe(enabled: boolean): void;
  getState(): Readonly<EagleControlState>;
  getStats(): EagleModelStats;
  update(dt: number, elapsedTime: number): void;
}
