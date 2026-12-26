import * as THREE from 'three';
import { createEagleMaterials, EagleMaterials } from './materials';
import { createBoxTruss, createStrut } from './truss';
import {
  EagleControlState,
  EagleCraft,
  EagleModelStats,
  EaglePodType,
  RcsThrusterCommand
} from './types';

interface LoftStation {
  z: number;
  yCenter: number;
  halfWidth: number;
  halfHeight: number;
  chamferX: number;
  chamferY: number;
  topWidthScale?: number; // Allows sloped-wall trapezoidal hulls (iconic Eagle passenger pod & pods!)
}

/**
 * Generates a crisp, flat-faceted octagonal/trapezoidal lofted hull along Z.
 * Stations MUST be ordered in increasing Z (nose -Z toward tail +Z).
 */
function createLoftedHullGeometry(stations: LoftStation[]): THREE.BufferGeometry {
  const positions: number[] = [];

  const ringPoints = (s: LoftStation): THREE.Vector3[] => {
    const w = s.halfWidth;
    const tw = w * (s.topWidthScale ?? 1.0);
    const h = s.halfHeight;
    const cx = Math.min(s.chamferX, tw * 0.9);
    const cy = Math.min(s.chamferY, h * 0.9);
    const yc = s.yCenter;
    const z = s.z;

    return [
      new THREE.Vector3(tw - cx, yc + h, z),      // 0: top-right
      new THREE.Vector3(tw, yc + h - cy, z),      // 1: right-top
      new THREE.Vector3(w, yc - h + cy, z),       // 2: right-bottom
      new THREE.Vector3(w - cx, yc - h, z),       // 3: bottom-right
      new THREE.Vector3(-w + cx, yc - h, z),      // 4: bottom-left
      new THREE.Vector3(-w, yc - h + cy, z),      // 5: left-bottom
      new THREE.Vector3(-tw, yc + h - cy, z),     // 6: left-top
      new THREE.Vector3(-tw + cx, yc + h, z)      // 7: top-left
    ];
  };

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  const rings = stations.map(ringPoints);

  for (let i = 0; i < rings.length - 1; i++) {
    const rA = rings[i];
    const rB = rings[i + 1];
    for (let k = 0; k < 8; k++) {
      const kNext = (k + 1) % 8;
      pushTri(rA[k], rB[k], rB[kNext]);
      pushTri(rA[k], rB[kNext], rA[kNext]);
    }
  }

  // Front cap (-Z outward normal)
  const first = stations[0];
  const frontCenter = new THREE.Vector3(0, first.yCenter, first.z);
  const rFirst = rings[0];
  for (let k = 0; k < 8; k++) {
    pushTri(frontCenter, rFirst[k], rFirst[(k + 1) % 8]);
  }

  // Rear cap (+Z outward normal)
  const last = stations[stations.length - 1];
  const rearCenter = new THREE.Vector3(0, last.yCenter, last.z);
  const rLast = rings[rings.length - 1];
  for (let k = 0; k < 8; k++) {
    pushTri(rearCenter, rLast[(k + 1) % 8], rLast[k]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates the iconic plump egg-shaped Space: 1999 Eagle Command Module shell.
 * True studio ratio: ~3.92m wide x ~3.96m long x ~2.46m tall (nearly 1:1 width-to-length egg!),
 * smoothly bulging bulbous ovoid rear tapering into a rounded nose cone with a sculpted
 * recessed brow pocket for the twin angled cockpit viewports.
 */
function createTeardropBeakGeometry(): THREE.BufferGeometry {
  const zTip = -11.55;
  const zRear = -7.58;
  const length = zRear - zTip; // 3.97 m — authentic plump 1:1 egg proportions!

  const slices = 34;
  const radialSegs = 44;

  const sampleProfile = (t: number) => {
    const z = zTip + t * length;

    // Classic plump egg curve: swells broadly to max half-width 1.96m (~3.92m beam) at t = 0.64,
    // then rounds cleanly back like the blunt end of an egg!
    let rx: number;
    if (t <= 0.64) {
      const u = t / 0.64;
      rx = 1.96 * Math.pow(Math.sin(u * Math.PI * 0.5), 0.70);
    } else {
      const u = (t - 0.64) / 0.36;
      rx = THREE.MathUtils.lerp(1.96, 1.12, Math.pow(u, 1.45));
    }

    // Symmetrical bulbous egg vertical profile (2.46m tall, slightly domed upper forehead)
    let yTop: number;
    if (t <= 0.64) {
      const u = t / 0.64;
      yTop = 1.96 + 1.24 * Math.pow(Math.sin(u * Math.PI * 0.5), 0.68);
    } else {
      const u = (t - 0.64) / 0.36;
      yTop = THREE.MathUtils.lerp(3.20, 2.74, Math.pow(u, 1.45));
    }

    let yBot: number;
    if (t <= 0.62) {
      const u = t / 0.62;
      yBot = 1.96 - 1.18 * Math.pow(Math.sin(u * Math.PI * 0.5), 0.74);
    } else {
      const u = (t - 0.62) / 0.38;
      yBot = THREE.MathUtils.lerp(0.78, 1.22, Math.pow(u, 1.55));
    }

    const yMid = 0.5 * (yTop + yBot);
    const ryTop = Math.max(0.001, yTop - yMid);
    const ryBot = Math.max(0.001, yMid - yBot);

    return { z, rx, yMid, ryTop, ryBot };
  };

  const vertices: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= slices; i++) {
    const rawT = i / slices;
    const t = Math.pow(rawT, 1.12);
    const p = sampleProfile(t);

    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const x = cosT * p.rx;
      let y =
        sinT >= 0
          ? p.yMid + Math.pow(sinT, 0.96) * p.ryTop
          : p.yMid - Math.pow(-sinT, 0.92) * p.ryBot;
      let z = p.z;

      // Sculpt a crisp recessed window pocket cleanly into the upper-front egg curve
      if (t > 0.14 && t < 0.48 && sinT > 0.30) {
        const tWeight =
          THREE.MathUtils.smoothstep(t, 0.14, 0.22) *
          (1 - THREE.MathUtils.smoothstep(t, 0.40, 0.48));
        const maxWinX = 1.05 * (0.58 + 0.65 * t);
        const xWeight = 1 - THREE.MathUtils.smoothstep(Math.abs(x), maxWinX * 0.72, maxWinX);
        const upWeight = THREE.MathUtils.smoothstep(sinT, 0.30, 0.58);
        const recess = tWeight * xWeight * upWeight;

        if (recess > 0) {
          y -= recess * 0.26;
          z += recess * 0.14;
        }
      }

      vertices.push(x, y, z);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < slices; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);

      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Close the rear bulkhead cap (+Z)
  const rearCenterIdx = vertices.length / 3;
  const rearP = sampleProfile(1);
  vertices.push(0, rearP.yMid, rearP.z);
  const lastRowStart = slices * stride;
  for (let j = 0; j < radialSegs; j++) {
    indices.push(rearCenterIdx, lastRowStart + j, lastRowStart + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an authentic Space: 1999 Eagle cruciform (cross-shaped `+`) landing footpad
 * resting flush on the ground at y = 0.0.
 */
function createCrossFootpad(mats: EagleMaterials): THREE.Group {
  const foot = new THREE.Group();

  // Fore-aft cross arm (longer axis along Z)
  foot.add(makeBox(0.74, 0.12, 2.08, mats.hullPanel, 0, 0.06, 0));
  foot.add(makeBox(0.78, 0.03, 2.12, mats.hullDark, 0, 0.015, 0));
  foot.add(makeBox(0.50, 0.09, 1.72, mats.gunmetal, 0, 0.15, 0));

  // Left-right cross arm (transverse axis along X)
  foot.add(makeBox(1.74, 0.12, 0.74, mats.hullPanel, 0, 0.06, 0));
  foot.add(makeBox(1.78, 0.03, 0.78, mats.hullDark, 0, 0.015, 0));
  foot.add(makeBox(1.44, 0.09, 0.50, mats.gunmetal, 0, 0.15, 0));

  // Central octagonal shock-socket boss
  const boss = makeCyl(0.42, 0.50, 0.18, mats.gunmetal, 8);
  boss.position.set(0, 0.21, 0);
  foot.add(boss);

  return foot;
}

/**
 * Creates a flared parabolic rocket nozzle bell oriented along +Y (throat at y=0, exit at y=length).
 */
function createRocketBell(
  length: number,
  throatRadius: number,
  exitRadius: number,
  mats: EagleMaterials,
  segments = 24
): THREE.Group {
  const group = new THREE.Group();

  const pts: THREE.Vector2[] = [];
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r =
      t < 0.16
        ? THREE.MathUtils.lerp(throatRadius * 1.06, throatRadius * 0.84, t / 0.16)
        : THREE.MathUtils.lerp(
            throatRadius * 0.84,
            exitRadius,
            Math.pow((t - 0.16) / 0.84, 0.72)
          );
    pts.push(new THREE.Vector2(r, t * length));
  }

  const outerGeo = new THREE.LatheGeometry(pts, segments);
  const outer = new THREE.Mesh(outerGeo, mats.bellOuter);
  outer.castShadow = true;
  outer.receiveShadow = true;
  group.add(outer);

  const inner = new THREE.Mesh(outerGeo, mats.bellInner);
  inner.scale.set(0.95, 0.99, 0.95);
  group.add(inner);

  for (const frac of [0.38, 0.72, 0.97]) {
    const idx = Math.round(frac * steps);
    const ringR = pts[idx].x + 0.014;
    const ringGeo = new THREE.TorusGeometry(ringR, 0.018, 6, segments);
    ringGeo.rotateX(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, mats.gunmetal);
    ring.position.y = pts[idx].y;
    group.add(ring);
  }

  return group;
}

/**
 * Creates a dual-layer additive thruster plume cone oriented along +Y starting at y=0.
 */
function createThrusterPlume(
  baseRadius: number,
  maxLength: number,
  mats: EagleMaterials
): THREE.Group {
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

function makeBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeCyl(
  rTop: number,
  rBot: number,
  h: number,
  mat: THREE.Material,
  segs = 16
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Creates an iconic Eagle 4-way corner RCS attitude thruster blister cluster.
 */
function createRcsCluster(side: number, isForward: boolean, mats: EagleMaterials): THREE.Group {
  const rcs = new THREE.Group();

  // Sleek rounded fairing pod
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.42, 12), mats.hullPanel);
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;
  rcs.add(body);

  const nozzleDirs: [number, number, number, number, number][] = [
    [0, 0.23, 0, 0, 0],                              // up
    [0, -0.23, 0, Math.PI, 0],                       // down
    [side * 0.23, 0, 0, 0, side * -Math.PI / 2],     // outward lateral
    [0, 0, isForward ? -0.26 : 0.26, isForward ? -Math.PI / 2 : Math.PI / 2, 0] // fore/aft
  ];

  for (const [dx, dy, dz, rx, rz] of nozzleDirs) {
    const nozzle = makeCyl(0.032, 0.072, 0.16, mats.gunmetal, 8);
    nozzle.position.set(dx, dy, dz);
    nozzle.rotation.set(rx, 0, rz);
    rcs.add(nozzle);
  }

  return rcs;
}

export class EagleModel implements EagleCraft {
  public readonly root = new THREE.Group();
  public readonly materials: EagleMaterials;

  // Major modular assemblies (for exploded view & future gameplay modularity)
  private readonly beakGroup = new THREE.Group();
  private readonly fwdModuleGroup = new THREE.Group();
  private readonly spineGroup = new THREE.Group();
  private readonly podHolderGroup = new THREE.Group();
  private readonly aftModuleGroup = new THREE.Group();
  private readonly engineGroup = new THREE.Group();

  // Swappable center mission pods
  private readonly pods: Record<EaglePodType, THREE.Group>;
  private labRadarDish: THREE.Group | null = null;

  // Animated sub-assemblies
  private readonly landingLegs: THREE.Group[] = [];
  private readonly mainPlumes: THREE.Group[] = [];
  private readonly vtolPlumes: THREE.Group[] = [];
  private readonly rcsJets: Array<{
    mesh: THREE.Group;
    side: -1 | 1;
    end: -1 | 1;
    dir: 'up' | 'down' | 'out' | 'fwd';
  }> = [];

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

  private gearProgress = 1;
  private podDropProgress = 0;
  private explodeProgress = 0;

  constructor() {
    this.root.name = 'EagleTransporter';
    this.materials = createEagleMaterials();

    this.buildCommandBeak();
    this.buildShoulderAssembly(this.fwdModuleGroup, -4.55, true);
    this.buildSpineTruss();
    this.buildShoulderAssembly(this.aftModuleGroup, 4.55, false);
    this.buildRearEngineAssembly();

    this.pods = {
      passenger: this.buildPassengerPod(false),
      cargo: this.buildCargoPod(),
      rescue: this.buildPassengerPod(true),
      lab: this.buildLabPod()
    };

    (Object.keys(this.pods) as EaglePodType[]).forEach((key) => {
      this.pods[key].visible = key === this.state.podType;
      this.podHolderGroup.add(this.pods[key]);
    });

    this.root.add(
      this.beakGroup,
      this.fwdModuleGroup,
      this.spineGroup,
      this.podHolderGroup,
      this.aftModuleGroup,
      this.engineGroup
    );
  }

  /**
   * Builds the iconic smooth teardrop / bird-beak Command Module and ribbed walkway collar.
   */
  private buildCommandBeak(): void {
    const m = this.materials;

    // 1. Ribbed cylindrical/oval docking corridor neck connecting to forward shoulder (z = -5.65..-7.60)
    const neck = makeCyl(0.86, 0.92, 2.0, m.hullWhite, 20);
    neck.rotation.x = Math.PI / 2;
    neck.scale.set(1.12, 1.0, 0.94);
    neck.position.set(0, 1.98, -6.58);
    this.beakGroup.add(neck);

    // Recessed dark charcoal docking seam collar right behind the egg cockpit
    const collar = makeCyl(1.12, 1.12, 0.24, m.hullDark, 24);
    collar.rotation.x = Math.PI / 2;
    collar.scale.set(1.06, 1.0, 0.86);
    collar.position.set(0, 1.98, -7.54);
    this.beakGroup.add(collar);

    // Classic ribbed rings around the forward walkway tunnel
    for (const zRib of [-5.88, -6.34, -6.80, -7.24]) {
      const rib = makeCyl(0.96, 0.96, 0.08, m.hullGrey, 20);
      rib.rotation.x = Math.PI / 2;
      rib.scale.set(1.12, 1.0, 0.94);
      rib.position.set(0, 1.98, zRib);
      this.beakGroup.add(rib);
    }

    // Circular overhead airlock hatch atop the forward walkway
    const topHatch = makeCyl(0.46, 0.50, 0.12, m.hullPanel, 18);
    topHatch.position.set(0, 2.86, -6.42);
    this.beakGroup.add(topHatch);

    // 2. Smooth Plump Egg Command Module ("Beak") main hull
    const beakGeo = createTeardropBeakGeometry();
    const beakMesh = new THREE.Mesh(beakGeo, m.hullWhite);
    beakMesh.castShadow = true;
    beakMesh.receiveShadow = true;
    this.beakGroup.add(beakMesh);

    // 3. Recessed Twin Angled Cockpit Viewports nested flush inside the sculpted egg brow
    const cockpitPocket = new THREE.Group();
    cockpitPocket.position.set(0, 2.74, -10.30);
    cockpitPocket.rotation.x = -0.44;

    cockpitPocket.add(makeBox(1.52, 0.08, 1.04, m.hullDark, 0, -0.02, 0));

    for (const side of [-1, 1]) {
      const win = new THREE.Group();
      win.position.set(side * 0.39, 0.03, 0.0);
      win.rotation.y = side * 0.16;
      win.rotation.z = side * -0.14;

      const bezel = makeBox(0.62, 0.04, 0.80, m.gunmetal);
      const glass = makeBox(0.52, 0.055, 0.68, m.cockpitGlass, 0, 0.008, 0);
      const innerGlow = makeBox(0.40, 0.02, 0.22, m.windowGlow, 0, 0.036, 0.16);
      win.add(bezel, glass, innerGlow);
      cockpitPocket.add(win);
    }

    cockpitPocket.add(makeBox(0.14, 0.10, 1.08, m.hullWhite, 0, 0.03, 0.02));
    this.beakGroup.add(cockpitPocket);

    // 4. Subtle dark vertical nose-tip docking sensor slot right at the rounded egg nose
    this.beakGroup.add(makeBox(0.32, 0.22, 0.12, m.hullDark, 0, 1.96, -11.50));
    this.beakGroup.add(makeBox(0.10, 0.14, 0.14, m.sensorCyan, 0, 1.96, -11.51));

    // 5. Subtle studio-miniature cheek blisters & markings
    for (const side of [-1, 1]) {
      const blister = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), m.hullGrey);
      blister.scale.set(0.65, 0.65, 2.0);
      blister.position.set(side * 1.88, 1.98, -8.85);
      blister.castShadow = true;
      this.beakGroup.add(blister);

      const stripe = makeBox(0.05, 0.11, 0.66, m.accentOrange, side * 1.90, 2.26, -8.72);
      stripe.rotation.y = side * -0.14;
      this.beakGroup.add(stripe);
    }
  }

  /**
   * Builds the sleek, low-slung Forward (z = -4.55) or Aft (z = +4.55) shoulder walkway,
   * angled wedge shoulder fairings, 2 outer landing pods, short telescopic landing gear,
   * downward VTOL thrusters, corner 4-way RCS pods, and open upper shoulder truss.
   */
  private buildShoulderAssembly(target: THREE.Group, zCenter: number, isForward: boolean): void {
    const m = this.materials;

    // 1. Sleek low-profile central walkway bulkhead (y = 1.05..2.75)
    const centerGeo = createLoftedHullGeometry([
      { z: zCenter - 1.08, yCenter: 1.92, halfWidth: 1.48, halfHeight: 0.84, chamferX: 0.24, chamferY: 0.24, topWidthScale: 0.86 },
      { z: zCenter + 1.08, yCenter: 1.92, halfWidth: 1.48, halfHeight: 0.84, chamferX: 0.24, chamferY: 0.24, topWidthScale: 0.86 }
    ]);
    const centerMesh = new THREE.Mesh(centerGeo, m.hullWhite);
    centerMesh.castShadow = true;
    centerMesh.receiveShadow = true;
    target.add(centerMesh);

    // Pressurized airlock mating collar facing the central mission pod
    const airlockZ = isForward ? zCenter + 1.12 : zCenter - 1.12;
    const airlock = makeCyl(0.66, 0.66, 0.18, m.hullDark, 16);
    airlock.rotation.x = Math.PI / 2;
    airlock.position.set(0, 1.85, airlockZ);
    target.add(airlock);

    // Open white tubular structural transition truss over the shoulder (keeps skeletal Eagle profile!)
    const shoulderTruss = createBoxTruss(
      {
        zStart: zCenter - 0.95,
        zEnd: zCenter + 0.95,
        bays: 2,
        bottomHalfWidth: 1.24,
        topHalfWidth: 0.72,
        yBottom: 2.82,
        yTop: 3.84,
        mainRadius: 0.056,
        braceRadius: 0.036,
        includeBottomBracing: false,
        includeEndFrames: true,
        includeNodes: true
      },
      m.trussMetal,
      m.hullPanel
    );
    target.add(shoulderTruss);

    // Subtle dorsal beacon & whip antenna on forward shoulder
    if (isForward) {
      const mast = makeCyl(0.025, 0.04, 0.56, m.trussMetal, 8);
      mast.position.set(0.36, 4.10, zCenter - 0.25);
      target.add(mast);

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), m.beaconAmber);
      beacon.position.set(0, 3.92, zCenter);
      target.add(beacon);
    }

    // 2. Left (-1) and Right (+1) Sloped Shoulder Wings + Outer Landing Pods + Short Gear + VTOL Bells
    for (const side of [-1, 1]) {
      const podX = side * 3.88;

      // Iconic sloped wedge shoulder beam bridging center corridor to outer landing pod!
      // Built as a tilted wedge with upper & lower diagonal tubular reinforcement struts
      const shoulderCore = makeBox(1.95, 0.96, 1.56, m.hullWhite, side * 2.28, 1.72, zCenter);
      shoulderCore.rotation.z = side * -0.14;
      target.add(shoulderCore);

      // Grey technical recess panel on top of sloped shoulder
      const shoulderTopPanel = makeBox(1.55, 0.10, 1.18, m.hullGrey, side * 2.28, 2.22, zCenter);
      shoulderTopPanel.rotation.z = side * -0.14;
      target.add(shoulderTopPanel);

      // Iconic angled white tubular cross-braces spanning from dorsal spine down to outer landing pods!
      for (const dz of [-0.66, 0.66]) {
        target.add(
          createStrut(
            new THREE.Vector3(side * 1.18, 2.82, zCenter + dz),
            new THREE.Vector3(side * 3.45, 2.24, zCenter + dz),
            0.054,
            m.trussMetal
          ),
          createStrut(
            new THREE.Vector3(side * 0.85, 3.74, zCenter + dz * 0.7),
            new THREE.Vector3(side * 3.15, 2.26, zCenter + dz),
            0.044,
            m.trussMetal
          )
        );
      }

      // Outer Chamfered Trapezoidal Landing Pod Housing (sleek, low-slung y = 0.86..2.26)
      const podGeo = createLoftedHullGeometry([
        { z: zCenter - 1.38, yCenter: 1.56, halfWidth: 0.84, halfHeight: 0.64, chamferX: 0.24, chamferY: 0.22, topWidthScale: 0.84 },
        { z: zCenter - 0.96, yCenter: 1.56, halfWidth: 0.96, halfHeight: 0.72, chamferX: 0.24, chamferY: 0.24, topWidthScale: 0.84 },
        { z: zCenter + 0.96, yCenter: 1.56, halfWidth: 0.96, halfHeight: 0.72, chamferX: 0.24, chamferY: 0.24, topWidthScale: 0.84 },
        { z: zCenter + 1.38, yCenter: 1.56, halfWidth: 0.84, halfHeight: 0.64, chamferX: 0.24, chamferY: 0.22, topWidthScale: 0.84 }
      ]);
      const podMesh = new THREE.Mesh(podGeo, m.hullWhite);
      podMesh.position.x = podX;
      podMesh.castShadow = true;
      podMesh.receiveShadow = true;
      target.add(podMesh);

      // Studio-model grey recessed outer side panel + subtle orange stripe
      target.add(
        makeBox(0.08, 0.48, 1.62, m.hullGrey, podX + side * 0.92, 1.48, zCenter),
        makeBox(0.09, 0.11, 1.48, m.accentOrange, podX + side * 0.91, 1.82, zCenter)
      );

      // Iconic 4-way RCS attitude thruster clusters mounted on the outer fore/aft corners of all 4 landing pods!
      const rcs = createRcsCluster(side, isForward, m);
      rcs.position.set(podX + side * 0.78, 1.72, zCenter + (isForward ? -1.16 : 1.16));
      target.add(rcs);

      const makeRcsCone = () => {
        const g = new THREE.Group();
        const geo = new THREE.ConeGeometry(0.18, 2.0, 10, 1, true);
        geo.translate(0, 1.0, 0);
        g.add(new THREE.Mesh(geo, m.rcsPlume));
        g.visible = false;
        return g;
      };
      const endSign: -1 | 1 = isForward ? 1 : -1;
      const sideSign: -1 | 1 = side < 0 ? -1 : 1;

      const jUp = makeRcsCone();
      jUp.position.set(0, 0.3, 0);
      rcs.add(jUp);
      this.rcsJets.push({ mesh: jUp, side: sideSign, end: endSign, dir: 'up' });

      const jDown = makeRcsCone();
      jDown.rotation.x = Math.PI;
      jDown.position.set(0, -0.3, 0);
      rcs.add(jDown);
      this.rcsJets.push({ mesh: jDown, side: sideSign, end: endSign, dir: 'down' });

      const jOut = makeRcsCone();
      jOut.rotation.z = sideSign < 0 ? Math.PI / 2 : -Math.PI / 2;
      jOut.position.set(sideSign * 0.3, 0, 0);
      rcs.add(jOut);
      this.rcsJets.push({ mesh: jOut, side: sideSign, end: endSign, dir: 'out' });

      if (isForward) {
        const jFwd = makeRcsCone();
        jFwd.rotation.x = -Math.PI / 2;
        jFwd.position.set(0, 0, -0.32);
        rcs.add(jFwd);
        this.rcsJets.push({ mesh: jFwd, side: sideSign, end: endSign, dir: 'fwd' });
      }

      // Port (red) / Starboard (green) nav lights on forward landing pods
      if (isForward) {
        const navLight = new THREE.Mesh(
          new THREE.SphereGeometry(0.075, 10, 8),
          side < 0 ? m.beaconRed : m.beaconGreen
        );
        navLight.position.set(podX + side * 0.94, 1.56, zCenter - 0.95);
        target.add(navLight);
      }

      // Dark thruster bay under the landing pod
      target.add(makeBox(1.26, 0.14, 1.68, m.hullDark, podX, 0.88, zCenter));

      // Downward VTOL Landing Thruster Bell (mounted slightly inboard under the shoulder pod)
      const vtolX = podX - side * 0.42;
      const vtolBell = createRocketBell(0.62, 0.15, 0.34, m, 18);
      vtolBell.rotation.x = Math.PI;
      vtolBell.position.set(vtolX, 0.98, zCenter);
      target.add(vtolBell);

      const vtolPlume = createThrusterPlume(0.30, 2.5, m);
      vtolPlume.rotation.x = Math.PI;
      vtolPlume.position.set(vtolX, 0.40, zCenter);
      target.add(vtolPlume);
      this.vtolPlumes.push(vtolPlume);

      // Short, sturdy, authentic Eagle telescopic landing gear leg & flat trapezoidal footpad (y = 0.0)
      const legGroup = new THREE.Group();
      legGroup.position.set(podX + side * 0.16, 0, zCenter);

      // Central heavy vertical hydraulic shock strut
      const shockOuter = makeCyl(0.14, 0.16, 0.46, m.gunmetal, 12);
      shockOuter.position.set(0, 0.72, 0);
      legGroup.add(shockOuter);

      const shockInner = makeCyl(0.095, 0.095, 0.56, m.tankSilver, 12);
      shockInner.position.set(0, 0.42, 0);
      legGroup.add(shockInner);

      // Twin fore/aft A-frame diagonal stabilizer struts
      for (const dz of [-0.66, 0.66]) {
        legGroup.add(
          createStrut(
            new THREE.Vector3(0, 0.18, dz * 0.62),
            new THREE.Vector3(-side * 0.25, 0.88, dz),
            0.048,
            m.gunmetal
          )
        );
      }

      // Authentic cross-shaped (`+`) Eagle footpad resting cleanly at y = 0.0
      legGroup.add(createCrossFootpad(m));

      target.add(legGroup);
      this.landingLegs.push(legGroup);
    }
  }

  /**
   * Builds the signature continuous bright off-white tubular girder spine truss
   * arching low and wide over the mission pod (z = -3.6..+3.6, y = 2.82..3.84).
   */
  private buildSpineTruss(): void {
    const m = this.materials;

    // Sleek trapezoidal open tubular spine truss (narrower peak, wider lower shoulders!)
    const mainSpine = createBoxTruss(
      {
        zStart: -3.62,
        zEnd: 3.62,
        bays: 7,
        bottomHalfWidth: 1.24,
        topHalfWidth: 0.72,
        yBottom: 2.82,
        yTop: 3.84,
        mainRadius: 0.058,
        braceRadius: 0.036,
        includeBottomBracing: true,
        includeEndFrames: true,
        includeNodes: true
      },
      m.trussMetal,
      m.hullPanel
    );
    this.spineGroup.add(mainSpine);

    // Classic outer arched skeletal cradle ribs wrapping neatly over the mission pod's upper bevels
    const ribCount = 6;
    for (let i = 0; i <= ribCount; i++) {
      const z = -3.1 + (i / ribCount) * 6.2;
      for (const side of [-1, 1]) {
        const pSpine = new THREE.Vector3(side * 1.24, 2.82, z);
        const pShoulder = new THREE.Vector3(side * 1.72, 2.60, z);
        const pSkirt = new THREE.Vector3(side * 1.78, 2.12, z);
        this.spineGroup.add(
          createStrut(pSpine, pShoulder, 0.042, m.trussMetal),
          createStrut(pShoulder, pSkirt, 0.038, m.trussMetal)
        );
      }
    }

    // Longitudinal outer cage rails connecting the arched ribs
    for (const side of [-1, 1]) {
      this.spineGroup.add(
        createStrut(
          new THREE.Vector3(side * 1.72, 2.60, -3.2),
          new THREE.Vector3(side * 1.72, 2.60, 3.2),
          0.038,
          m.trussMetal
        )
      );
    }

    // Twin central propellant/conduit transfer pipes tucked inside the spine truss
    for (const side of [-0.30, 0.30]) {
      const pipe = makeCyl(0.085, 0.085, 7.35, m.tankSilver, 12);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(side, 3.32, 0);
      this.spineGroup.add(pipe);
    }

    // 4 subtle pod-locking clamps beneath the spine
    for (const z of [-2.35, 2.35]) {
      for (const side of [-0.82, 0.82]) {
        this.spineGroup.add(makeBox(0.28, 0.14, 0.36, m.gunmetal, side, 2.75, z));
      }
    }
  }

  /**
   * Builds the authentic low-slung Eagle Passenger Pod (or high-vis Rescue Pod variant)
   * with sloped upper walls, external vertical hull ribs, and recessed central airlock doors.
   */
  private buildPassengerPod(isRescue: boolean): THREE.Group {
    const pod = new THREE.Group();
    const m = this.materials;

    // Authentic sloped-wall hexagonal/beveled Eagle Passenger Pod (y = 0.72..2.74, z = -3.38..+3.38)
    const hullGeo = createLoftedHullGeometry([
      { z: -3.38, yCenter: 1.73, halfWidth: 1.48, halfHeight: 0.92, chamferX: 0.28, chamferY: 0.26, topWidthScale: 0.80 },
      { z: -3.02, yCenter: 1.73, halfWidth: 1.62, halfHeight: 1.01, chamferX: 0.30, chamferY: 0.28, topWidthScale: 0.80 },
      { z: 3.02, yCenter: 1.73, halfWidth: 1.62, halfHeight: 1.01, chamferX: 0.30, chamferY: 0.28, topWidthScale: 0.80 },
      { z: 3.38, yCenter: 1.73, halfWidth: 1.48, halfHeight: 0.92, chamferX: 0.28, chamferY: 0.26, topWidthScale: 0.80 }
    ]);
    const hull = new THREE.Mesh(hullGeo, m.hullWhite);
    hull.castShadow = true;
    hull.receiveShadow = true;
    pod.add(hull);

    // Iconic raised exterior structural hull ribs wrapping around the Passenger Pod bays
    for (const rz of [-2.45, -1.05, 1.05, 2.45]) {
      const ribGeo = createLoftedHullGeometry([
        { z: rz - 0.08, yCenter: 1.73, halfWidth: 1.65, halfHeight: 1.04, chamferX: 0.30, chamferY: 0.28, topWidthScale: 0.80 },
        { z: rz + 0.08, yCenter: 1.73, halfWidth: 1.65, halfHeight: 1.04, chamferX: 0.30, chamferY: 0.28, topWidthScale: 0.80 }
      ]);
      const rib = new THREE.Mesh(ribGeo, m.hullPanel);
      rib.castShadow = true;
      rib.receiveShadow = true;
      pod.add(rib);
    }

    // Ventral skid baseplate
    pod.add(makeBox(2.25, 0.08, 5.9, m.hullGrey, 0, 0.72, 0));

    // Fore & aft mating airlock rings
    for (const z of [-3.40, 3.40]) {
      const ring = makeCyl(0.64, 0.64, 0.14, m.gunmetal, 16);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 1.85, z);
      pod.add(ring);
    }

    // Side boarding airlock doors, sloped windows & studio markings
    for (const side of [-1, 1]) {
      const wallX = side * 1.47;
      const wallTilt = side * 0.16; // Matches the inward-sloping side wall of the pod!

      // Central boarding hatch assembly
      const door = new THREE.Group();
      door.position.set(wallX, 1.72, 0);
      door.rotation.z = wallTilt;

      door.add(makeBox(0.10, 1.12, 1.18, m.hullPanel));
      door.add(makeBox(0.13, 0.96, 0.94, m.hullDark));
      door.add(makeBox(0.15, 0.86, 0.82, m.hullWhite));
      door.add(makeBox(0.17, 0.24, 0.34, m.windowGlow, 0, 0.18, 0));

      if (isRescue) {
        door.add(makeBox(0.17, 0.30, 0.09, m.accentRed, 0, -0.16, 0));
        door.add(makeBox(0.17, 0.09, 0.30, m.accentRed, 0, -0.16, 0));
      }
      pod.add(door);

      // Side passenger windows (2 fore, 2 aft)
      for (const wz of [-1.75, 1.75]) {
        const win = new THREE.Group();
        win.position.set(wallX, 1.84, wz);
        win.rotation.z = wallTilt;
        win.add(makeBox(0.10, 0.36, 0.72, m.hullDark));
        win.add(makeBox(0.13, 0.24, 0.58, m.windowGlow));
        pod.add(win);
      }

      // Rescue vs Standard side striping
      const stripe = new THREE.Group();
      stripe.position.set(side * 1.54, 1.24, 0);
      stripe.rotation.z = wallTilt;
      if (isRescue) {
        stripe.add(makeBox(0.08, 0.28, 5.92, m.accentRed));
      } else {
        stripe.add(makeBox(0.07, 0.12, 5.88, m.hullGrey));
        stripe.add(makeBox(0.08, 0.05, 5.88, m.accentOrange, 0, -0.09, 0));
      }
      pod.add(stripe);
    }

    if (isRescue) {
      for (const bz of [-2.75, 0, 2.75]) {
        pod.add(makeBox(2.05, 0.07, 0.44, m.accentRed, 0, 2.75, bz));
      }
      for (const bz of [-1.65, 1.65]) {
        const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.13, 0.15, 12), m.beaconAmber);
        beacon.position.set(0, 2.80, bz);
        pod.add(beacon);
      }
    }

    return pod;
  }

  /**
   * Builds the Heavy Cargo / Nuclear Waste Disposal Flatbed Pod (low-slung y = 0.72..2.74).
   */
  private buildCargoPod(): THREE.Group {
    const pod = new THREE.Group();
    const m = this.materials;

    // Industrial flatbed deck
    pod.add(makeBox(3.04, 0.24, 6.55, m.gunmetal, 0, 0.84, 0));
    pod.add(makeBox(2.74, 0.08, 6.22, m.hullDark, 0, 0.99, 0));

    for (const side of [-1, 1]) {
      pod.add(makeBox(0.11, 0.14, 6.4, m.hazardYellow, side * 1.54, 0.88, 0));
      for (const z of [-2.6, -0.85, 0.85, 2.6]) {
        pod.add(makeBox(0.14, 1.76, 0.16, m.trussMetal, side * 1.32, 1.84, z));
      }
      pod.add(makeBox(0.16, 0.12, 5.6, m.gunmetal, side * 1.32, 2.70, 0));
    }

    for (const z of [-3.18, 3.18]) {
      pod.add(makeBox(2.68, 1.54, 0.20, m.hullPanel, 0, 1.74, z));
      pod.add(makeBox(2.38, 0.16, 0.24, m.hazardYellow, 0, 2.40, z));
    }

    // 4 Hazard-Yellow Nuclear Waste Canisters
    for (const z of [-2.05, -0.75]) {
      for (const x of [-0.62, 0.62]) {
        const can = makeCyl(0.45, 0.45, 1.10, m.hazardYellow, 16);
        can.rotation.z = Math.PI / 2;
        can.position.set(x, 1.50, z);
        pod.add(can);

        for (const dx of [-0.34, 0.34]) {
          const band = makeCyl(0.48, 0.48, 0.11, m.hullDark, 16);
          band.rotation.z = Math.PI / 2;
          band.position.set(x + dx, 1.50, z);
          pod.add(band);
        }
      }
    }

    // 2 Equipment Crates
    pod.add(makeBox(1.10, 1.02, 2.15, m.hullWhite, -0.62, 1.54, 1.52));
    pod.add(makeBox(1.15, 0.15, 2.20, m.accentOrange, -0.62, 1.88, 1.52));

    pod.add(makeBox(1.10, 0.88, 2.15, m.hullPanel, 0.62, 1.47, 1.52));
    pod.add(makeBox(1.15, 0.12, 2.20, m.gunmetal, 0.62, 1.20, 1.52));

    for (const z of [-2.6, 0, 2.6]) {
      pod.add(makeBox(2.74, 0.10, 0.14, m.gunmetal, 0, 2.72, z));
    }

    return pod;
  }

  /**
   * Builds the Recon / Survey Laboratory Pod (low-slung y = 0.72..2.74).
   */
  private buildLabPod(): THREE.Group {
    const pod = new THREE.Group();
    const m = this.materials;

    const hullGeo = createLoftedHullGeometry([
      { z: -3.35, yCenter: 1.73, halfWidth: 1.46, halfHeight: 0.90, chamferX: 0.28, chamferY: 0.26, topWidthScale: 0.80 },
      { z: -2.95, yCenter: 1.73, halfWidth: 1.60, halfHeight: 1.00, chamferX: 0.30, chamferY: 0.28, topWidthScale: 0.80 },
      { z: 2.95, yCenter: 1.73, halfWidth: 1.60, halfHeight: 1.00, chamferX: 0.30, chamferY: 0.28, topWidthScale: 0.80 },
      { z: 3.35, yCenter: 1.73, halfWidth: 1.46, halfHeight: 0.90, chamferX: 0.28, chamferY: 0.26, topWidthScale: 0.80 }
    ]);
    const hull = new THREE.Mesh(hullGeo, m.hullWhite);
    hull.castShadow = true;
    hull.receiveShadow = true;
    pod.add(hull);

    for (const side of [-1, 1]) {
      const wallX = side * 1.47;
      const wallTilt = side * 0.16;

      const bay = new THREE.Group();
      bay.position.set(wallX, 1.74, -1.15);
      bay.rotation.z = wallTilt;
      bay.add(makeBox(0.11, 0.88, 2.35, m.hullDark));
      bay.add(makeBox(0.14, 0.28, 0.82, m.sensorCyan, 0, 0.10, 0));
      pod.add(bay);

      for (const z of [1.1, 2.05]) {
        const tank = makeCyl(0.22, 0.22, 1.05, m.tankSilver, 12);
        tank.position.set(side * 1.68, 1.68, z);
        pod.add(tank);
      }
    }

    // Ventral planetary survey optical scanner dome
    const domeBase = makeCyl(0.58, 0.44, 0.18, m.gunmetal, 16);
    domeBase.position.set(0, 0.72, -0.35);
    pod.add(domeBase);

    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), m.sensorCyan);
    lens.scale.set(1, 0.42, 1);
    lens.position.set(0, 0.65, -0.35);
    pod.add(lens);

    // Starboard-mounted rotating parabolic survey dish
    const dishMount = new THREE.Group();
    dishMount.position.set(2.04, 2.38, 0.15);
    pod.add(createStrut(new THREE.Vector3(1.38, 2.08, 0.15), new THREE.Vector3(2.04, 2.38, 0.15), 0.055, m.trussMetal));

    const dishPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.24, 0.05),
      new THREE.Vector2(0.52, 0.18),
      new THREE.Vector2(0.72, 0.35)
    ];
    const dishMesh = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 20), m.hullPanel);
    dishMesh.rotation.z = -Math.PI * 0.32;
    dishMesh.castShadow = true;
    dishMount.add(dishMesh);

    const feedHorn = makeCyl(0.036, 0.055, 0.46, m.accentOrange, 8);
    feedHorn.rotation.z = -Math.PI * 0.32;
    feedHorn.position.set(0.21, 0.15, 0);
    dishMount.add(feedHorn);

    pod.add(dishMount);
    this.labRadarDish = dishMount;

    return pod;
  }

  /**
   * Builds the airy open off-white tubular Rear Engine Truss Cage,
   * 4 prominent spherical propellant bottles, and tightly-clustered 4 Main Rocket Bells.
   */
  private buildRearEngineAssembly(): void {
    const m = this.materials;

    // 1. Sleek open tubular rear engine frame (z = +5.6..+8.9)
    const aftTruss = createBoxTruss(
      {
        zStart: 5.58,
        zEnd: 8.95,
        bays: 3,
        bottomHalfWidth: 1.48,
        topHalfWidth: 1.48,
        yBottom: 1.05,
        yTop: 3.38,
        mainRadius: 0.058,
        braceRadius: 0.036,
        includeBottomBracing: true,
        includeEndFrames: true,
        includeNodes: true
      },
      m.trussMetal,
      m.hullPanel
    );
    this.engineGroup.add(aftTruss);

    // Tapered upper dorsal truss transition down from spine height (3.84 -> 3.38)
    for (const side of [-1, 1]) {
      this.engineGroup.add(
        createStrut(
          new THREE.Vector3(side * 0.72, 3.84, 5.50),
          new THREE.Vector3(side * 1.48, 3.38, 6.68),
          0.048,
          m.trussMetal
        )
      );
    }

    // 2. 4 Prominent Spherical Propellant Bottles visible through the open truss cage!
    const tankGeo = new THREE.SphereGeometry(0.80, 22, 16);
    const weldGeo = new THREE.TorusGeometry(0.805, 0.022, 6, 26);

    const tankCoords: [number, number][] = [
      [-1.02, 1.56],
      [1.02, 1.56],
      [-1.02, 2.86],
      [1.02, 2.86]
    ];

    for (const [tx, ty] of tankCoords) {
      const tank = new THREE.Mesh(tankGeo, m.tankSilver);
      tank.position.set(tx, ty, 7.22);
      tank.castShadow = true;
      tank.receiveShadow = true;
      this.engineGroup.add(tank);

      const weld = new THREE.Mesh(weldGeo, m.gunmetal);
      weld.position.set(tx, ty, 7.22);
      this.engineGroup.add(weld);

      // Propellant feed line to engine manifold
      const pipe = makeCyl(0.11, 0.11, 1.55, m.gunmetal, 10);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(tx * 0.82, ty, 8.18);
      this.engineGroup.add(pipe);
    }

    // Central reactor drum (slim & cylindrical, keeping the open skeletal rear silhouette)
    const reactor = makeCyl(0.46, 0.46, 3.15, m.hullGrey, 16);
    reactor.rotation.x = Math.PI / 2;
    reactor.position.set(0, 2.21, 7.35);
    this.engineGroup.add(reactor);

    // Compact skeletal aft thrust ring / cruciform mount at z = +8.98 (NO heavy solid box slab!)
    const thrustRing = makeCyl(1.42, 1.42, 0.24, m.hullDark, 8);
    thrustRing.rotation.x = Math.PI / 2;
    thrustRing.rotation.y = Math.PI / 8;
    thrustRing.position.set(0, 2.21, 8.98);
    this.engineGroup.add(thrustRing);

    // 3. 4 Closely-Clustered Large Iconic Main Rocket Engine Bells (2x2 tight quad!)
    const bellCoords: [number, number][] = [
      [-0.84, 1.54],
      [0.84, 1.54],
      [-0.84, 2.88],
      [0.84, 2.88]
    ];

    for (const [bx, by] of bellCoords) {
      const bell = createRocketBell(2.38, 0.28, 0.72, m, 24);
      bell.rotation.x = Math.PI / 2;
      bell.position.set(bx, by, 9.06);
      this.engineGroup.add(bell);

      const plume = createThrusterPlume(0.58, 6.4, m);
      plume.rotation.x = Math.PI / 2;
      plume.position.set(bx, by, 11.28);
      this.engineGroup.add(plume);
      this.mainPlumes.push(plume);
    }
  }

  // --- Public API ---

  public setPodType(type: EaglePodType): void {
    this.state.podType = type;
    (Object.keys(this.pods) as EaglePodType[]).forEach((key) => {
      this.pods[key].visible = key === type;
    });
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

    // 1. Landing gear extension/retraction
    const targetGear = this.state.gearExtended ? 1 : 0;
    this.gearProgress = THREE.MathUtils.lerp(this.gearProgress, targetGear, lerpRate);
    const legRetractY = (1 - this.gearProgress) * 0.72;
    for (const leg of this.landingLegs) {
      leg.position.y = legRetractY;
    }

    // 2. Pod detach/drop onto pad (bottom at y = 0.72 -> drops 0.70 to sit gently on pad)
    const targetDrop = this.state.podDetached ? 1 : 0;
    this.podDropProgress = THREE.MathUtils.lerp(this.podDropProgress, targetDrop, lerpRate);

    // 3. Exploded inspection view
    const targetExplode = this.state.exploded ? 1 : 0;
    this.explodeProgress = THREE.MathUtils.lerp(this.explodeProgress, targetExplode, lerpRate);

    const e = this.explodeProgress;
    this.beakGroup.position.set(0, 0, -2.8 * e);
    this.fwdModuleGroup.position.set(0, 0, -1.1 * e);
    this.spineGroup.position.set(0, 1.65 * e, 0);
    this.podHolderGroup.position.set(0, -0.70 * this.podDropProgress - 1.45 * e, 0);
    this.aftModuleGroup.position.set(0, 0, 1.1 * e);
    this.engineGroup.position.set(0, 0, 2.8 * e);

    // 4. Main engine thruster plumes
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

    // 5. VTOL thruster plumes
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

    const { pitch, yaw, roll, retro } = this.state.rcs;
    for (let i = 0; i < this.rcsJets.length; i++) {
      const jet = this.rcsJets[i];
      let strength = 0;
      if (jet.dir === 'down') {
        if (pitch * jet.end > 0) strength = Math.max(strength, Math.abs(pitch));
        if (roll * -jet.side > 0) strength = Math.max(strength, Math.abs(roll));
      } else if (jet.dir === 'up') {
        if (pitch * jet.end < 0) strength = Math.max(strength, Math.abs(pitch));
        if (roll * jet.side > 0) strength = Math.max(strength, Math.abs(roll));
      } else if (jet.dir === 'out') {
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

    // 6. Beacons & Lab radar dish
    this.materials.beaconAmber.emissiveIntensity = Math.sin(elapsedTime * 5.2) > 0.55 ? 2.4 : 0.25;
    if (this.labRadarDish && this.pods.lab.visible) {
      this.labRadarDish.rotation.y = elapsedTime * 0.75;
    }
  }
}
