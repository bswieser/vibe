import * as THREE from 'three';
import { TDSLoader } from 'three/examples/jsm/loaders/TDSLoader.js';
import { createEagleMaterials, EagleMaterials } from './materials';
import {
  EagleControlState,
  EagleCraft,
  EagleModelStats,
  EaglePodType,
  RcsThrusterCommand
} from './types';

// Exact normalization from Eagle.3ds native units (363.15 long, Z-up, bottom at z = -40.4)
// into our Three.js scene (23.2m long, Y-up, -Z forward, landing feet resting at y = 0.0)
const SCALE_3DS = 23.2 / 363.151;
const FOOT_BOTTOM_Z_3DS = -40.4;
const MSH_MAT_GROUP = 0x4130;

/**
 * Fixes Three.js's built-in TDSLoader.readFaceArray() bug:
 * Built-in TDSLoader assumes MSH_MAT_GROUP face indices are contiguous and ignores
 * `group.index`, which scrambles multi-material assignments (cockpit glass, black brow,
 * red rescue stripes, astronauts, etc.). This subclass reorders the triangle index buffer
 * to honor each material group's exact face list.
 */
class FixedTDSLoader extends TDSLoader {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public override readFaceArray(chunk: any, mesh: THREE.Mesh): void {
    const faces: number = chunk.readWord();
    const rawFaces = new Uint32Array(faces * 3);

    for (let i = 0; i < faces; ++i) {
      rawFaces[i * 3] = chunk.readWord();
      rawFaces[i * 3 + 1] = chunk.readWord();
      rawFaces[i * 3 + 2] = chunk.readWord();
      chunk.readWord(); // visibility flags
    }

    const groups: Array<{ name: string; index: number[] }> = [];
    while (!chunk.endOfChunk) {
      const subchunk = chunk.readChunk();
      if (subchunk.id === MSH_MAT_GROUP) {
        groups.push(this.readMaterialGroup(subchunk) as { name: string; index: number[] });
      }
    }

    if (groups.length === 0) {
      mesh.geometry.setIndex(Array.from(rawFaces));
      return;
    }

    const sortedIndex: number[] = [];
    const used = new Uint8Array(faces);
    const materials: THREE.Material[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const loaderMats = (this as any).materials as Record<string, THREE.Material | undefined>;
    let materialIndex = 0;

    for (const g of groups) {
      const start = sortedIndex.length;
      for (const f of g.index) {
        if (f < faces) {
          sortedIndex.push(rawFaces[f * 3], rawFaces[f * 3 + 1], rawFaces[f * 3 + 2]);
          used[f] = 1;
        }
      }
      const count = sortedIndex.length - start;
      if (count > 0) {
        mesh.geometry.addGroup(start, count, materialIndex);
        materials.push(loaderMats[g.name] ?? new THREE.MeshPhongMaterial({ name: g.name }));
        materialIndex++;
      }
    }

    // Append any unassigned triangles using the first material
    const leftoverStart = sortedIndex.length;
    for (let f = 0; f < faces; f++) {
      if (!used[f]) {
        sortedIndex.push(rawFaces[f * 3], rawFaces[f * 3 + 1], rawFaces[f * 3 + 2]);
      }
    }
    if (sortedIndex.length > leftoverStart) {
      mesh.geometry.addGroup(leftoverStart, sortedIndex.length - leftoverStart, 0);
    }

    mesh.geometry.setIndex(sortedIndex);
    mesh.material = materials.length === 1 ? materials[0] : materials;
  }
}

const CM_NAMES = new Set([
  'e cm',
  'e cmpanels',
  'e cmbits',
  'e cmsigns',
  'e cmclamps',
  'e intcm',
  'e lastro1',
  'e lastro2'
]);

const ENGINE_NAMES = new Set(['e eng1', 'e eng2', 'e eng3']);

const GEAR_NAMES = new Set([
  'e orfoot1',
  'e orfoot2',
  'e orfoot3',
  'e orfoot4',
  'e or1b',
  'e or1c',
  'e or2a',
  'e or2b',
  'e or2c',
  'e or3b',
  'e or3c',
  'e or4a',
  'e or4b',
  'e or4c',
  'e og1a',
  'e og3a'
]);

function isStandardPodMesh(name: string): boolean {
  return (
    name === 'e pod1' ||
    name === 'e pod3' ||
    name === 'e podeng' ||
    name.startsWith('e podf')
  );
}

function isRescuePodMesh(name: string): boolean {
  return name.startsWith('e redpod') || name.startsWith('e redp');
}

/**
 * Upgrades raw 3DS Phong materials into crisp PBR studio-miniature materials,
 * preserving transparent cockpit glass so the two 3D astronauts inside are visible.
 */
function upgrade3dsMaterial(
  src: THREE.Material,
  cache: Map<string, THREE.Material>
): THREE.Material {
  const name = (src.name || '').trim().toUpperCase();
  const cacheKey = name || `anon_${src.uuid}`;
  const existing = cache.get(cacheKey);
  if (existing) return existing;

  const phong = src as THREE.MeshPhongMaterial;
  const baseHex = phong.color ? phong.color.getHex() : 0xe4e2da;

  let mat: THREE.Material;

  if (name === 'E CM TOPWIN') {
    // Crystal-clear lightly tinted reflective glazing revealing both 3D astronauts inside!
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: 0x8cc8ff,
      roughness: 0.06,
      metalness: 0.08,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      reflectivity: 0.9,
      clearcoat: 1.0,
      side: THREE.DoubleSide
    });
  } else if (name === 'E CM BOTWIN') {
    mat = new THREE.MeshPhysicalMaterial({
      name,
      color: 0x1a2d44,
      roughness: 0.08,
      metalness: 0.14,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      clearcoat: 0.9,
      side: THREE.DoubleSide
    });
  } else if (name === 'E RPOD') {
    mat = new THREE.MeshStandardMaterial({
      name,
      color: 0xc9352b,
      roughness: 0.44,
      metalness: 0.12,
      side: THREE.DoubleSide
    });
  } else if (name === 'E RED METAL' || name === 'E RED MATTE') {
    mat = new THREE.MeshStandardMaterial({
      name,
      color: 0xd44527,
      roughness: 0.46,
      metalness: 0.18,
      side: THREE.DoubleSide
    });
  } else if (name === 'E DASH' || name === 'E DASH2') {
    // Illuminated cockpit instrument console
    mat = new THREE.MeshStandardMaterial({
      name,
      color: 0x1d2530,
      emissive: 0x3ad8ff,
      emissiveIntensity: 0.55,
      roughness: 0.45,
      metalness: 0.3,
      side: THREE.DoubleSide
    });
  } else if (
    name.includes('BLACK') ||
    name === 'E POD BOTTOM' ||
    name === 'E RED BPLSTC'
  ) {
    mat = new THREE.MeshStandardMaterial({
      name,
      color: 0x20242a,
      roughness: 0.66,
      metalness: 0.3,
      side: THREE.DoubleSide
    });
  } else if (name === 'E ENG') {
    mat = new THREE.MeshStandardMaterial({
      name,
      color: 0x6f7782,
      roughness: 0.32,
      metalness: 0.84,
      side: THREE.DoubleSide
    });
  } else if (name.includes('CHROME')) {
    mat = new THREE.MeshStandardMaterial({
      name,
      color: 0xedf1f7,
      emissive: 0x222830,
      emissiveIntensity: 0.25,
      roughness: 0.18,
      metalness: 0.9,
      side: THREE.DoubleSide
    });
  } else if (name.includes('SILVER')) {
    mat = new THREE.MeshStandardMaterial({
      name,
      color: 0xcfd3d8,
      roughness: 0.34,
      metalness: 0.72,
      side: THREE.DoubleSide
    });
  } else if (name === 'E ORANGE PLSTC') {
    // Astronaut spacesuit orange trim (slightly self-lit from cabin glow)
    mat = new THREE.MeshStandardMaterial({
      name,
      color: 0xf27929,
      emissive: 0x5c2408,
      emissiveIntensity: 0.45,
      roughness: 0.42,
      metalness: 0.1,
      side: THREE.DoubleSide
    });
  } else if (name === 'E YELLOW PLSTC') {
    // Classic Space: 1999 Moonbase Alpha cream-yellow astronaut spacesuit!
    mat = new THREE.MeshStandardMaterial({
      name,
      color: 0xf5e59c,
      emissive: 0x4f431e,
      emissiveIntensity: 0.4,
      roughness: 0.4,
      metalness: 0.1,
      side: THREE.DoubleSide
    });
  } else if (name === 'E HELMET FACE') {
    // Pilot face / gold-tinted helmet visor inside the cockpit
    mat = new THREE.MeshStandardMaterial({
      name,
      color: 0xf0c29e,
      emissive: 0x4a3020,
      emissiveIntensity: 0.45,
      roughness: 0.38,
      metalness: 0.12,
      side: THREE.DoubleSide
    });
  } else if (name === 'E CHAIR' || name.startsWith('E INTCM')) {
    mat = new THREE.MeshStandardMaterial({
      name,
      color: 0xd9dce2,
      emissive: 0x202630,
      emissiveIntensity: 0.35,
      roughness: 0.55,
      metalness: 0.15,
      side: THREE.DoubleSide
    });
  } else if (name === 'E ALPHA1' || name === 'E ALPHA SIGN') {
    mat = new THREE.MeshStandardMaterial({
      name,
      color: 0xd95624,
      roughness: 0.45,
      metalness: 0.12,
      side: THREE.DoubleSide
    });
  } else if (name.includes('GREY') || name.includes('BOTTOM')) {
    mat = new THREE.MeshStandardMaterial({
      name,
      color: Math.min(baseHex, 0xbec2c8),
      roughness: 0.52,
      metalness: 0.24,
      side: THREE.DoubleSide
    });
  } else {
    mat = new THREE.MeshStandardMaterial({
      name,
      color: baseHex > 0xd0d0d0 ? 0xe7e5dd : baseHex,
      roughness: 0.45,
      metalness: 0.14,
      side: THREE.DoubleSide
    });
  }

  cache.set(cacheKey, mat);
  return mat;
}

function createPlume(baseRadius: number, maxLength: number, mats: EagleMaterials): THREE.Group {
  const plume = new THREE.Group();

  const outerGeo = new THREE.ConeGeometry(baseRadius, maxLength, 16, 1, true);
  outerGeo.translate(0, maxLength / 2, 0);
  plume.add(new THREE.Mesh(outerGeo, mats.plumeOuter));

  const coreGeo = new THREE.ConeGeometry(baseRadius * 0.52, maxLength * 0.62, 14, 1, true);
  coreGeo.translate(0, (maxLength * 0.62) / 2, 0);
  plume.add(new THREE.Mesh(coreGeo, mats.plumeCore));

  plume.visible = false;
  return plume;
}

interface RcsJet {
  mesh: THREE.Group;
  side: -1 | 1;    // -1 port, +1 starboard
  end: -1 | 1;     // +1 forward, -1 aft
  dir: 'up' | 'down' | 'out' | 'fwd';
}

function createRcsJet(baseRadius: number, maxLength: number, mats: EagleMaterials): THREE.Group {
  const jet = new THREE.Group();
  const geo = new THREE.ConeGeometry(baseRadius, maxLength, 10, 1, true);
  geo.translate(0, maxLength / 2, 0);
  jet.add(new THREE.Mesh(geo, mats.rcsPlume));
  jet.visible = false;
  return jet;
}

/**
 * Loads and rigs the full Studio Eagle.3ds model (60 named sub-meshes, 108k tris)
 * with fixed multi-material face mapping, illuminated twin astronauts inside the egg cockpit,
 * separated Passenger/Rescue pods, fitted Cargo/Lab modules, animated cross-shaped feet,
 * and diamond-aligned 4x Main Engine & 4x Ventral VTOL thruster plumes.
 */
export class Eagle3dsModel implements EagleCraft {
  public readonly root = new THREE.Group();

  private readonly modelFrame = new THREE.Group();
  private readonly cmGroup = new THREE.Group();
  private readonly frameGroup = new THREE.Group();
  private readonly gearGroup = new THREE.Group();
  private readonly engineGroup = new THREE.Group();
  private readonly podHolderGroup = new THREE.Group();

  private readonly podStandardGroup = new THREE.Group();
  private readonly podRescueGroup = new THREE.Group();
  private readonly podCargoGroup = new THREE.Group();
  private readonly podLabGroup = new THREE.Group();

  private readonly materials: EagleMaterials;
  private readonly upgradedMaterials = new Map<string, THREE.Material>();
  private readonly mainPlumes: THREE.Group[] = [];
  private readonly vtolPlumes: THREE.Group[] = [];
  private readonly rcsJets: RcsJet[] = [];
  private labRadarDish: THREE.Group | null = null;

  private state: EagleControlState = {
    podType: 'passenger',
    podDetached: false,
    gearExtended: true,
    mainThrust: 0,
    vtolThrust: 0,
    rcs: { pitch: 0, yaw: 0, roll: 0, retro: 0 },
    exploded: false,
    wireframe: false
  };

  private loaded = false;
  private gearProgress = 1;
  private podDropProgress = 0;
  private explodeProgress = 0;

  constructor() {
    this.root.name = 'EagleTransporter3DS';
    this.materials = createEagleMaterials();

    // Rotate 3DS (X right, Y nose, Z up) -> Three.js (X right, Y up, -Z nose)
    this.modelFrame.rotation.x = -Math.PI / 2;
    this.modelFrame.scale.setScalar(SCALE_3DS);
    // Lift so landing footpads (z = -40.4 in 3DS) sit flush at y = 0.0 on the launch pad
    this.modelFrame.position.y = -FOOT_BOTTOM_Z_3DS * SCALE_3DS;

    this.podHolderGroup.add(
      this.podStandardGroup,
      this.podRescueGroup,
      this.podCargoGroup,
      this.podLabGroup
    );

    this.modelFrame.add(
      this.cmGroup,
      this.frameGroup,
      this.gearGroup,
      this.engineGroup,
      this.podHolderGroup
    );
    this.root.add(this.modelFrame);

    // Warm cockpit cabin light illuminating the two 3D astronauts behind the front viewports
    const cabinLight = new THREE.PointLight(0xffe4b8, 3.6, 5.5, 1.4);
    cabinLight.position.set(0, 145.8, 12.2);
    this.cmGroup.add(cabinLight);

    this.buildSupplementaryCargoAndLabPods();
    this.buildAlignedThrusterPlumes();
  }

  public async load(url = './Eagle.3ds'): Promise<void> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`);
    }
    const buffer = await response.arrayBuffer();

    const manager = new THREE.LoadingManager();
    manager.setURLModifier(
      () => 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
    );

    const loader = new FixedTDSLoader(manager);
    const parsed = loader.parse(buffer, '');

    const meshes: THREE.Mesh[] = [];
    parsed.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        meshes.push(obj);
      }
    });

    for (const mesh of meshes) {
      const name = (mesh.name || '').trim().toLowerCase();

      mesh.castShadow = name !== 'e intcm' && name !== 'e lastro1' && name !== 'e lastro2';
      mesh.receiveShadow = true;

      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => upgrade3dsMaterial(m, this.upgradedMaterials));
      } else if (mesh.material) {
        mesh.material = upgrade3dsMaterial(mesh.material, this.upgradedMaterials);
      }

      if (CM_NAMES.has(name)) {
        this.cmGroup.add(mesh);
      } else if (ENGINE_NAMES.has(name)) {
        this.engineGroup.add(mesh);
      } else if (GEAR_NAMES.has(name)) {
        this.gearGroup.add(mesh);
      } else if (isStandardPodMesh(name)) {
        this.podStandardGroup.add(mesh);
      } else if (isRescuePodMesh(name)) {
        this.podRescueGroup.add(mesh);
      } else {
        this.frameGroup.add(mesh);
      }
    }

    this.loaded = true;
    this.applyPodVisibility();
    this.setWireframe(this.state.wireframe);
  }

  public isLoaded(): boolean {
    return this.loaded;
  }

  private buildSupplementaryCargoAndLabPods(): void {
    const m = this.materials;
    const box = (w: number, l: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, l, h), mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    // --- Cargo / Nuclear Disposal Flatbed Pod ---
    this.podCargoGroup.add(box(64, 120, 4.5, m.gunmetal, 0, 0, -21));
    for (const side of [-1, 1]) {
      this.podCargoGroup.add(box(2.5, 118, 3.2, m.hazardYellow, side * 32.5, 0, -20));
      for (const y of [-46, -15, 15, 46]) {
        this.podCargoGroup.add(box(3.2, 3.2, 33, m.trussMetal, side * 28, y, -4));
      }
      this.podCargoGroup.add(box(3.5, 102, 2.8, m.gunmetal, side * 28, 0, 12));
    }
    for (const y of [-58, 58]) {
      this.podCargoGroup.add(box(58, 4, 28, m.hullPanel, 0, y, -6));
      this.podCargoGroup.add(box(52, 4.6, 3.2, m.hazardYellow, 0, y, 5.5));
    }

    for (const y of [36, 12]) {
      for (const x of [-14, 14]) {
        const can = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 8.8, 22, 18), m.hazardYellow);
        can.rotation.z = Math.PI / 2;
        can.position.set(x, y, -9.5);
        can.castShadow = true;
        this.podCargoGroup.add(can);
        for (const dx of [-6.5, 6.5]) {
          const band = new THREE.Mesh(new THREE.CylinderGeometry(9.3, 9.3, 2.4, 18), m.hullDark);
          band.rotation.z = Math.PI / 2;
          band.position.set(x + dx, y, -9.5);
          this.podCargoGroup.add(band);
        }
      }
    }
    this.podCargoGroup.add(box(24, 42, 20, m.hullWhite, -13, -28, -9));
    this.podCargoGroup.add(box(25, 43, 3.2, m.accentOrange, -13, -28, -2));
    this.podCargoGroup.add(box(24, 42, 17, m.hullPanel, 13, -28, -10.5));

    // --- Lab / Recon Survey Pod ---
    this.podLabGroup.add(box(64, 118, 32, m.hullWhite, 0, 0, -5));
    this.podLabGroup.add(box(50, 106, 3.5, m.hullGrey, 0, 0, -22));
    for (const side of [-1, 1]) {
      this.podLabGroup.add(box(2.8, 46, 16, m.hullDark, side * 32.5, 22, -4));
      this.podLabGroup.add(box(3.4, 18, 5.5, m.sensorCyan, side * 32.8, 22, -2));
      for (const y of [-22, -40]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 20, 14), m.tankSilver);
        tank.rotation.x = Math.PI / 2;
        tank.position.set(side * 34.5, y, -4);
        this.podLabGroup.add(tank);
      }
    }
    const lens = new THREE.Mesh(new THREE.SphereGeometry(8.5, 16, 12), m.sensorCyan);
    lens.scale.set(1, 1, 0.45);
    lens.position.set(0, 10, -24);
    this.podLabGroup.add(lens);

    const dishMount = new THREE.Group();
    dishMount.position.set(42, 0, 6);
    const dishPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(5, 1),
      new THREE.Vector2(11, 4),
      new THREE.Vector2(15, 8)
    ];
    const dish = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 20), m.hullPanel);
    dish.rotation.z = -Math.PI * 0.35;
    dishMount.add(dish);
    this.podLabGroup.add(dishMount);
    this.podLabGroup.add(box(14, 2.2, 2.2, m.trussMetal, 34, 0, 4));
    this.labRadarDish = dishMount;
  }

  /**
   * Aligns main & VTOL thruster plumes directly to the measured bell exits in Eagle.3ds:
   * - 4 Main Engine Bells arranged in a DIAMOND (`+`): Top, Bottom, Left, Right at y = -179.0
   * - 4 Ventral VTOL Rocket Bells under the center pod at x = +/-12, y = +/-46, z = -27
   */
  private buildAlignedThrusterPlumes(): void {
    const m = this.materials;

    // 4 Main Engine Bells in authentic Space: 1999 diamond (`+`) layout
    const mainDiamondCoords: [number, number][] = [
      [0, 12.5],     // Top bell
      [0, -12.5],    // Bottom bell
      [-24.5, 0],    // Port (left) bell
      [24.5, 0]      // Starboard (right) bell
    ];
    for (const [bx, bz] of mainDiamondCoords) {
      const plume = createPlume(9.4, 104, m);
      plume.rotation.z = Math.PI; // Cone +Y -> points -Y (aft in 3DS space)
      plume.position.set(bx, -177.8, bz);
      this.engineGroup.add(plume);
      this.mainPlumes.push(plume);
    }

    // 4 Ventral VTOL Rocket Bells under the center pod (radius ~7.0 in 3DS units)
    const vtolCoords: [number, number][] = [
      [-12, -46],
      [12, -46],
      [-12, 46],
      [12, 46]
    ];
    for (const [vx, vy] of vtolCoords) {
      const plume = createPlume(5.6, 42, m);
      plume.rotation.x = -Math.PI / 2; // Cone +Y -> points -Z (downward in 3DS space)
      plume.position.set(vx, vy, -26.4);
      this.podHolderGroup.add(plume);
      this.vtolPlumes.push(plume);
    }

    // 4-Corner Attitude RCS Thruster Clusters mounted on the outer landing pods (3DS: x=+/-69, y=+/-98, z=-4)
    const corners: Array<{ side: -1 | 1; end: -1 | 1; x: number; y: number; z: number }> = [
      { side: -1, end: 1, x: -69, y: 102, z: -4 },
      { side: 1, end: 1, x: 69, y: 102, z: -4 },
      { side: -1, end: -1, x: -69, y: -102, z: -4 },
      { side: 1, end: -1, x: 69, y: -102, z: -4 }
    ];

    for (const c of corners) {
      // Up jet (+Z in 3DS)
      const up = createRcsJet(3.2, 34, m);
      up.rotation.x = Math.PI / 2;
      up.position.set(c.x, c.y, c.z + 6);
      this.frameGroup.add(up);
      this.rcsJets.push({ mesh: up, side: c.side, end: c.end, dir: 'up' });

      // Down jet (-Z in 3DS)
      const down = createRcsJet(3.2, 34, m);
      down.rotation.x = -Math.PI / 2;
      down.position.set(c.x, c.y, c.z - 6);
      this.frameGroup.add(down);
      this.rcsJets.push({ mesh: down, side: c.side, end: c.end, dir: 'down' });

      // Outward lateral jet (+/-X in 3DS)
      const out = createRcsJet(3.2, 34, m);
      out.rotation.z = c.side < 0 ? Math.PI / 2 : -Math.PI / 2;
      out.position.set(c.x + c.side * 5, c.y, c.z);
      this.frameGroup.add(out);
      this.rcsJets.push({ mesh: out, side: c.side, end: c.end, dir: 'out' });

      // Forward braking / retro vernier jet (+Y in 3DS = forward nose!) on forward pods
      if (c.end > 0) {
        const fwd = createRcsJet(3.6, 42, m);
        fwd.position.set(c.x, c.y + 12, c.z);
        this.frameGroup.add(fwd);
        this.rcsJets.push({ mesh: fwd, side: c.side, end: c.end, dir: 'fwd' });
      }
    }
  }

  private applyPodVisibility(): void {
    const p = this.state.podType;
    this.podStandardGroup.visible = p === 'passenger';
    this.podRescueGroup.visible = p === 'rescue';
    this.podCargoGroup.visible = p === 'cargo';
    this.podLabGroup.visible = p === 'lab';
  }

  public setPodType(type: EaglePodType): void {
    this.state.podType = type;
    this.applyPodVisibility();
  }

  public setPodDetached(detached: boolean): void {
    this.state.podDetached = detached;
  }

  public setGearExtended(extended: boolean): void {
    this.state.gearExtended = extended;
  }

  public setMainThrust(level: number): void {
    this.state.mainThrust = THREE.MathUtils.clamp(level, 0, 1);
  }

  public setVtolThrust(level: number): void {
    this.state.vtolThrust = THREE.MathUtils.clamp(level, 0, 1);
  }

  public setRcs(cmd: Partial<RcsThrusterCommand>): void {
    if (cmd.pitch !== undefined) this.state.rcs.pitch = THREE.MathUtils.clamp(cmd.pitch, -1, 1);
    if (cmd.yaw !== undefined) this.state.rcs.yaw = THREE.MathUtils.clamp(cmd.yaw, -1, 1);
    if (cmd.roll !== undefined) this.state.rcs.roll = THREE.MathUtils.clamp(cmd.roll, -1, 1);
    if (cmd.retro !== undefined) this.state.rcs.retro = THREE.MathUtils.clamp(cmd.retro, 0, 1);
  }

  public setExploded(exploded: boolean): void {
    this.state.exploded = exploded;
  }

  public setWireframe(enabled: boolean): void {
    this.state.wireframe = enabled;
    for (const mat of this.upgradedMaterials.values()) {
      if ('wireframe' in mat) {
        (mat as THREE.MeshStandardMaterial).wireframe = enabled;
      }
    }
    for (const mat of this.materials.allStandard) {
      if ('wireframe' in mat) {
        (mat as THREE.MeshStandardMaterial).wireframe = enabled;
      }
    }
  }

  public getState(): Readonly<EagleControlState> {
    return this.state;
  }

  public getStats(): EagleModelStats {
    let meshCount = 0;
    let triangleCount = 0;

    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.visible) {
        let p: THREE.Object3D | null = obj.parent;
        while (p) {
          if (!p.visible) return;
          p = p.parent;
        }
        meshCount++;
        const geo = obj.geometry;
        if (geo.index) {
          triangleCount += geo.index.count / 3;
        } else if (geo.attributes.position) {
          triangleCount += geo.attributes.position.count / 3;
        }
      }
    });

    return { meshCount, triangleCount: Math.round(triangleCount) };
  }

  public update(dt: number, elapsedTime: number): void {
    const step = Math.min(dt, 0.05);
    const lerpRate = 1 - Math.exp(-6.5 * step);

    const targetGear = this.state.gearExtended ? 1 : 0;
    this.gearProgress = THREE.MathUtils.lerp(this.gearProgress, targetGear, lerpRate);

    const targetDrop = this.state.podDetached ? 1 : 0;
    this.podDropProgress = THREE.MathUtils.lerp(this.podDropProgress, targetDrop, lerpRate);

    const targetExplode = this.state.exploded ? 1 : 0;
    this.explodeProgress = THREE.MathUtils.lerp(this.explodeProgress, targetExplode, lerpRate);

    const e = this.explodeProgress;
    this.cmGroup.position.set(0, 44 * e, 0);
    this.engineGroup.position.set(0, -44 * e, 0);
    this.frameGroup.position.set(0, 0, 22 * e);
    this.gearGroup.position.set(0, 0, (1 - this.gearProgress) * 11.5 - 16 * e);
    this.podHolderGroup.position.set(0, 0, -13.4 * this.podDropProgress - 26 * e);

    const mainT = this.state.mainThrust;
    for (let i = 0; i < this.mainPlumes.length; i++) {
      const plume = this.mainPlumes[i];
      plume.visible = mainT > 0.01;
      if (plume.visible) {
        const flicker = 0.88 + 0.18 * Math.sin(elapsedTime * 52 + i * 1.9);
        const lenScale = (0.28 + 0.85 * mainT) * flicker;
        const radScale = 0.72 + 0.34 * mainT;
        plume.scale.set(radScale, lenScale, radScale);
      }
    }

    const vtolT = this.state.vtolThrust;
    for (let i = 0; i < this.vtolPlumes.length; i++) {
      const plume = this.vtolPlumes[i];
      plume.visible = vtolT > 0.01;
      if (plume.visible) {
        const flicker = 0.86 + 0.2 * Math.sin(elapsedTime * 61 + i * 2.3);
        const lenScale = (0.24 + 0.82 * vtolT) * flicker;
        const radScale = 0.7 + 0.35 * vtolT;
        plume.scale.set(radScale, lenScale, radScale);
      }
    }

    // Physically accurate 4-corner RCS attitude & retro vernier plumes (Newton's 3rd Law)
    const { pitch, yaw, roll, retro } = this.state.rcs;
    for (let i = 0; i < this.rcsJets.length; i++) {
      const jet = this.rcsJets[i];
      let strength = 0;
      if (jet.dir === 'down') {
        // Pitch up (>0) fires fwd-down; Pitch down (<0) fires aft-down; Roll right (>0) fires port-down
        if (pitch * jet.end > 0) strength = Math.max(strength, Math.abs(pitch));
        if (roll * -jet.side > 0) strength = Math.max(strength, Math.abs(roll));
      } else if (jet.dir === 'up') {
        // Pitch down (<0) fires fwd-up; Pitch up (>0) fires aft-up; Roll right (>0) fires stbd-up
        if (pitch * jet.end < 0) strength = Math.max(strength, Math.abs(pitch));
        if (roll * jet.side > 0) strength = Math.max(strength, Math.abs(roll));
      } else if (jet.dir === 'out') {
        // Yaw right (>0) fires fwd-port (-X) & aft-stbd (+X) -> side * end * yaw < 0
        if (yaw * jet.side * jet.end < 0) strength = Math.max(strength, Math.abs(yaw));
      } else if (jet.dir === 'fwd') {
        strength = retro;
      }

      jet.mesh.visible = strength > 0.04;
      if (jet.mesh.visible) {
        const flicker = 0.84 + 0.22 * Math.sin(elapsedTime * 74 + i * 1.7);
        const s = (0.35 + 0.75 * strength) * flicker;
        jet.mesh.scale.set(0.75 + 0.3 * strength, s, 0.75 + 0.3 * strength);
      }
    }

    if (this.labRadarDish && this.podLabGroup.visible) {
      this.labRadarDish.rotation.z = elapsedTime * 0.75;
    }
  }
}
