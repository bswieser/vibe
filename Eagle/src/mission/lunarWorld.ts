import * as THREE from 'three';

export const MOON_RADIUS = 420;
export const MOON_CENTER = new THREE.Vector3(0, -MOON_RADIUS, 0);

interface CraterDef {
  dir: THREE.Vector3;
  angRadius: number; // angular radius on sphere (radians)
  depth: number;
}

/**
 * Deterministic pseudo-random generator so the Moon's crater field is consistent every load.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds the full 3D spherical cratered Moon (centered at (0, -MOON_RADIUS, 0) so
 * Moonbase Alpha Pad 2 sits flush at world (0, 0, 0)), Moonbase Alpha complex,
 * starfield, distant Earth, subtle orbital track guide, and animated pad landing dust!
 */
export class LunarWorld {
  public readonly root = new THREE.Group();
  public readonly surfaceGroup = new THREE.Group();
  public readonly orbitGuideLine: THREE.Line;

  private readonly dustRing: THREE.Mesh;
  private readonly dustMat: THREE.MeshBasicMaterial;
  private readonly padBeacons: THREE.MeshStandardMaterial;

  constructor() {
    this.root.name = 'LunarWorld';

    this.padBeacons = new THREE.MeshStandardMaterial({
      color: 0xffb338,
      emissive: 0xff9911,
      emissiveIntensity: 1.8,
      roughness: 0.2
    });

    this.buildStarfieldAndEarth();
    this.buildSphericalMoon();
    this.buildMoonbaseAlphaComplex();

    // Subtle lunar regolith dust ring blown outward when VTOL fires close to Pad 2
    const dustGeo = new THREE.RingGeometry(2.8, 14.5, 40, 1);
    dustGeo.rotateX(-Math.PI / 2);
    this.dustMat = new THREE.MeshBasicMaterial({
      color: 0xb9bec6,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.dustRing = new THREE.Mesh(dustGeo, this.dustMat);
    this.dustRing.position.y = 0.22;
    this.surfaceGroup.add(this.dustRing);

    this.root.add(this.surfaceGroup);

    // Subtle glowing orbital path reference ring around the Moon (helpful in Drone/Chase views)
    const orbitPts: THREE.Vector3[] = [];
    const orbitR = MOON_RADIUS + 135;
    for (let i = 0; i <= 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      orbitPts.push(new THREE.Vector3(0, -MOON_RADIUS + Math.cos(a) * orbitR, -Math.sin(a) * orbitR));
    }
    const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPts);
    const orbitMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16
    });
    this.orbitGuideLine = new THREE.Line(orbitGeo, orbitMat);
    this.orbitGuideLine.visible = false;
    this.root.add(this.orbitGuideLine);
  }

  private buildStarfieldAndEarth(): void {
    const rand = mulberry32(1999);
    const starCount = 2600;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);

    for (let i = 0; i < starCount; i++) {
      const u = rand() * 2 - 1;
      const theta = rand() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const r = 1750 + rand() * 750;

      positions[i * 3] = r * s * Math.cos(theta);
      positions[i * 3 + 1] = -MOON_RADIUS + r * u;
      positions[i * 3 + 2] = r * s * Math.sin(theta);

      const tint = 0.72 + rand() * 0.28;
      colors[i * 3] = tint;
      colors[i * 3 + 1] = tint;
      colors[i * 3 + 2] = Math.min(1, tint + (rand() > 0.7 ? 0.14 : 0.04));
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const starMat = new THREE.PointsMaterial({
      size: 3.4,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      sizeAttenuation: true
    });
    this.root.add(new THREE.Points(starGeo, starMat));

    // Distant blue-marble Earth hanging majestically off the lunar sunrise limb!
    const earthGroup = new THREE.Group();
    earthGroup.position.set(-420, 140, 1180);

    const earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(95, 36, 28),
      new THREE.MeshStandardMaterial({
        color: 0x2f6cb5,
        roughness: 0.78,
        metalness: 0.04
      })
    );
    earthGroup.add(earthMesh);

    // Thin atmospheric halo shell around Earth
    const haloMesh = new THREE.Mesh(
      new THREE.SphereGeometry(100, 32, 24),
      new THREE.MeshBasicMaterial({
        color: 0x6ec3ff,
        transparent: true,
        opacity: 0.14,
        side: THREE.BackSide
      })
    );
    earthGroup.add(haloMesh);
    this.root.add(earthGroup);
  }

  private buildSphericalMoon(): void {
    const rand = mulberry32(421999);

    // Generate 42 procedural craters distributed across the sphere (keeping North Pole Pad basin clear)
    const craters: CraterDef[] = [];
    for (let i = 0; i < 42; i++) {
      const u = rand() * 2 - 1;
      const theta = rand() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const dir = new THREE.Vector3(s * Math.cos(theta), u, s * Math.sin(theta)).normalize();

      // Keep Moonbase Alpha plateau around North Pole (y > 0.955) crater-free
      if (dir.y > 0.955) continue;

      const isLarge = i < 10;
      craters.push({
        dir,
        angRadius: isLarge ? 0.12 + rand() * 0.14 : 0.035 + rand() * 0.07,
        depth: isLarge ? 5.5 + rand() * 5.0 : 2.2 + rand() * 3.2
      });
    }

    // Add a few iconic dramatic craters visible near the Moonbase horizon & orbit track
    craters.push(
      { dir: new THREE.Vector3(-0.18, 0.94, -0.28).normalize(), angRadius: 0.065, depth: 4.0 },
      { dir: new THREE.Vector3(0.24, 0.92, -0.31).normalize(), angRadius: 0.08, depth: 4.8 },
      { dir: new THREE.Vector3(0.06, 0.72, -0.69).normalize(), angRadius: 0.15, depth: 7.5 },
      { dir: new THREE.Vector3(-0.08, 0.12, -0.99).normalize(), angRadius: 0.17, depth: 8.2 },
      { dir: new THREE.Vector3(0.11, -0.48, -0.87).normalize(), angRadius: 0.16, depth: 7.2 },
      { dir: new THREE.Vector3(-0.05, 0.55, 0.83).normalize(), angRadius: 0.14, depth: 6.8 }
    );

    const geo = new THREE.IcosahedronGeometry(MOON_RADIUS, 5);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const dir = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
      dir.fromBufferAttribute(pos, i).normalize();

      // Angular distance from North Pole (Moonbase Alpha site)
      const northAngle = Math.acos(THREE.MathUtils.clamp(dir.y, -1, 1));
      // Smoothly keep the base basin flat inside ~0.18 rad (~75m radius around Pad 2)
      const baseMask = THREE.MathUtils.smoothstep(northAngle, 0.06, 0.18);

      // Multi-octave trigonometric lunar highlands / maria noise
      const n1 =
        Math.sin(dir.x * 5.2 + dir.z * 4.1) * Math.cos(dir.y * 4.8 - dir.x * 2.3) +
        0.5 * Math.sin(dir.z * 11.3 - dir.y * 9.7);
      const n2 =
        Math.sin(dir.x * 19.0 + dir.y * 17.5) * Math.cos(dir.z * 21.0) * 0.45 +
        Math.cos(dir.x * 34.0 - dir.z * 29.0) * 0.2;

      // Maria basins (darker flat plains) vs bright cratered highlands
      const mariaFactor = THREE.MathUtils.smoothstep(n1, -0.35, 0.55);
      let h = (n1 * 3.8 + n2 * 1.9) * baseMask;
      let rimBrightness = 0;

      for (const c of craters) {
        const dot = dir.dot(c.dir);
        if (dot > 0.8) {
          const ang = Math.acos(THREE.MathUtils.clamp(dot, -1, 1));
          if (ang < c.angRadius * 1.38) {
            const norm = ang / c.angRadius;
            if (norm < 1) {
              h -= Math.cos(norm * Math.PI * 0.5) * c.depth * baseMask;
              rimBrightness -= 0.04 * (1 - norm);
            } else {
              const rimT = 1 - (norm - 1) / 0.38;
              const rimH = Math.sin(rimT * Math.PI);
              h += rimH * c.depth * 0.34 * baseMask;
              rimBrightness += 0.085 * rimH;
            }
          }
        }
      }

      // Slightly sink the outer terrain by 0.45m right under the base pad slab so the pad never Z-fights
      const r = MOON_RADIUS - 0.45 + h;
      pos.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);

      // Lunar regolith shading: dark basaltic maria (~0.24) to bright dusty highlands (~0.48)
      const shade = THREE.MathUtils.clamp(
        THREE.MathUtils.lerp(0.24, 0.46, mariaFactor) + n2 * 0.05 + rimBrightness,
        0.18,
        0.62
      );
      colors[i * 3] = shade;
      colors[i * 3 + 1] = shade * 1.01;
      colors[i * 3 + 2] = shade * 1.04;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const moonMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.02,
      flatShading: true
    });

    const moonMesh = new THREE.Mesh(geo, moonMat);
    moonMesh.position.copy(MOON_CENTER);
    moonMesh.receiveShadow = true;
    this.surfaceGroup.add(moonMesh);
  }

  /**
   * Builds Moonbase Alpha right on the North Pole plateau around Pad 2 (0, 0, 0):
   * Main Launch Pad 2, Command Center Tower, Geodesic White Habitat Clusters,
   * Ribbed Travel Tubes, and Auxiliary Pads 1 & 3 with glowing beacons.
   */
  private buildMoonbaseAlphaComplex(): void {
    const padMetal = new THREE.MeshStandardMaterial({
      color: 0x3b4048,
      roughness: 0.74,
      metalness: 0.36
    });
    const padDeck = new THREE.MeshStandardMaterial({
      color: 0x2b2f36,
      roughness: 0.84,
      metalness: 0.24
    });
    const padYellow = new THREE.MeshStandardMaterial({
      color: 0xd9a126,
      roughness: 0.52,
      metalness: 0.16
    });
    const padWhite = new THREE.MeshStandardMaterial({
      color: 0xcfd4dc,
      roughness: 0.6,
      metalness: 0.1
    });
    const baseWhite = new THREE.MeshStandardMaterial({
      color: 0xe6e5de,
      roughness: 0.45,
      metalness: 0.14
    });
    const baseGrey = new THREE.MeshStandardMaterial({
      color: 0x89909a,
      roughness: 0.55,
      metalness: 0.28
    });
    const windowLit = new THREE.MeshStandardMaterial({
      color: 0x25384c,
      emissive: 0xffd28a,
      emissiveIntensity: 0.85,
      roughness: 0.2
    });
    const towerBeacon = new THREE.MeshStandardMaterial({
      color: 0xff453a,
      emissive: 0xff2d20,
      emissiveIntensity: 2.2,
      roughness: 0.2
    });

    // Helper: place an object tangent to the lunar sphere at local (x, z) offset from Pad 2
    const placeOnMoon = (obj: THREE.Object3D, x: number, z: number, yOffset = 0) => {
      const radial = new THREE.Vector3(x, MOON_RADIUS, z).normalize();
      const surfPos = radial.clone().multiplyScalar(MOON_RADIUS + yOffset).add(MOON_CENTER);
      obj.position.copy(surfPos);
      obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), radial);
      this.surfaceGroup.add(obj);
    };

    // Helper: create a Moonbase Alpha octagonal launch pad
    const createLaunchPad = (radius: number, detailed: boolean): THREE.Group => {
      const pad = new THREE.Group();
      const slab = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius * 1.09, 0.75, 8),
        padDeck
      );
      slab.position.y = -0.375;
      slab.rotation.y = Math.PI / 8;
      slab.receiveShadow = true;
      pad.add(slab);

      const plate = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.73, radius * 0.75, 0.05, 8),
        padMetal
      );
      plate.position.y = -0.015;
      plate.rotation.y = Math.PI / 8;
      plate.receiveShadow = true;
      pad.add(plate);

      const ringGeo = new THREE.RingGeometry(radius * 0.73, radius * 0.76, 8);
      ringGeo.rotateX(-Math.PI / 2);
      ringGeo.rotateY(Math.PI / 8);
      const ring = new THREE.Mesh(ringGeo, padYellow);
      ring.position.y = 0.012;
      ring.receiveShadow = true;
      pad.add(ring);

      if (detailed) {
        // Crosshair alignment tracks matching Eagle.3ds cross-footpad footprint
        for (const x of [-3.13, 3.13]) {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 14.2), padWhite);
          strip.position.set(x, 0.012, 0);
          strip.receiveShadow = true;
          pad.add(strip);
        }
        for (const z of [-5.90, 5.90]) {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.018, 0.18), padWhite);
          strip.position.set(0, 0.012, z);
          strip.receiveShadow = true;
          pad.add(strip);
        }
      }

      // 8 Perimeter Glowing Approach Guide Beacons
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const r = radius * 0.93;
        const bx = Math.cos(angle) * r;
        const bz = Math.sin(angle) * r;

        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.55, 8), padMetal);
        bollard.position.set(bx, 0.26, bz);
        bollard.castShadow = true;
        bollard.receiveShadow = true;
        pad.add(bollard);

        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), this.padBeacons);
        lamp.position.set(bx, 0.60, bz);
        pad.add(lamp);
      }

      return pad;
    };

    // 1. Main Launch Pad 2 at (0, 0, 0)
    const pad2 = createLaunchPad(16.8, true);
    this.surfaceGroup.add(pad2);

    // 2. Auxiliary Launch Pads (Pad 1 & Pad 3) flanking the base
    placeOnMoon(createLaunchPad(13.5, false), -48, -28);
    placeOnMoon(createLaunchPad(13.5, false), 52, -22);

    // 3. Iconic Moonbase Alpha Main Command Tower (right-rear of Pad 2 so it frames hero shots!)
    const commandCenter = new THREE.Group();
    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(11, 13.5, 4.5, 8), baseGrey);
    basePlinth.position.y = 2.0;
    basePlinth.castShadow = true;
    basePlinth.receiveShadow = true;
    commandCenter.add(basePlinth);

    const towerMid = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 8.2, 7.5, 8), baseWhite);
    towerMid.position.y = 7.6;
    towerMid.castShadow = true;
    towerMid.receiveShadow = true;
    commandCenter.add(towerMid);

    // Command Center Observation Deck with glowing warm panoramic windows
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 7.6, 3.2, 8), baseWhite);
    deck.position.y = 12.8;
    deck.castShadow = true;
    commandCenter.add(deck);

    const winBand = new THREE.Mesh(new THREE.CylinderGeometry(9.05, 8.6, 1.35, 8), windowLit);
    winBand.position.y = 12.9;
    commandCenter.add(winBand);

    const roof = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 9.2, 1.8, 8), baseGrey);
    roof.position.y = 15.2;
    commandCenter.add(roof);

    // Communications Spire & Red Aviation Warning Beacon
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.45, 9.5, 8), baseGrey);
    spire.position.y = 20.5;
    commandCenter.add(spire);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), towerBeacon);
    beacon.position.y = 25.5;
    commandCenter.add(beacon);

    placeOnMoon(commandCenter, 34, 32, -0.3);

    // 4. Modular Moonbase Alpha White Habitat Clusters & Ribbed Travel Tubes
    const habCoords: [number, number, number][] = [
      [-36, 26, 7.5],
      [-54, 14, 6.2],
      [-26, 48, 6.8],
      [14, 54, 7.2],
      [56, 18, 6.5],
      [44, 52, 6.0],
      [-62, -4, 5.8]
    ];

    for (const [hx, hz, hr] of habCoords) {
      const hab = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.85, hr, 4.2, 8), baseWhite);
      body.position.y = 1.9;
      body.castShadow = true;
      body.receiveShadow = true;
      hab.add(body);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.55, hr * 0.85, 1.6, 8), baseGrey);
      cap.position.y = 4.8;
      hab.add(cap);

      const lit = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.94, hr * 0.96, 0.65, 8), windowLit);
      lit.position.y = 2.6;
      hab.add(lit);

      placeOnMoon(hab, hx, hz, -0.35);
    }

    // Elevated white Travel Tube corridors linking Moonbase Alpha modules
    const links: [[number, number], [number, number]][] = [
      [[34, 32], [14, 54]],
      [[34, 32], [56, 18]],
      [[34, 32], [44, 52]],
      [[-36, 26], [-54, 14]],
      [[-36, 26], [-26, 48]],
      [[-26, 48], [14, 54]],
      [[-54, 14], [-62, -4]]
    ];

    const up = new THREE.Vector3(0, 1, 0);
    for (const [[x1, z1], [x2, z2]] of links) {
      const p1 = new THREE.Vector3(x1, MOON_RADIUS, z1)
        .normalize()
        .multiplyScalar(MOON_RADIUS + 2.2)
        .add(MOON_CENTER);
      const p2 = new THREE.Vector3(x2, MOON_RADIUS, z2)
        .normalize()
        .multiplyScalar(MOON_RADIUS + 2.2)
        .add(MOON_CENTER);
      const dir = new THREE.Vector3().subVectors(p2, p1);
      const len = dir.length();

      const tube = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, len, 10), baseWhite);
      tube.position.addVectors(p1, p2).multiplyScalar(0.5);
      tube.quaternion.setFromUnitVectors(up, dir.normalize());
      tube.castShadow = true;
      tube.receiveShadow = true;
      this.surfaceGroup.add(tube);
    }
  }

  public setVisible(visible: boolean): void {
    this.surfaceGroup.visible = visible;
  }

  public setOrbitGuideVisible(visible: boolean): void {
    this.orbitGuideLine.visible = visible;
  }

  /**
   * Animates pad beacons & lunar dust wash whenever VTOL thrusters fire close to Pad 2.
   */
  public update(elapsedTime: number, eagleAltitudeOverPad: number, vtolThrust: number): void {
    this.padBeacons.emissiveIntensity = 1.4 + 0.7 * Math.sin(elapsedTime * 3.8);

    // Regolith dust kickup when hovering/launching/landing within 26m of Pad 2
    const proximity = Math.max(0, 1 - eagleAltitudeOverPad / 26);
    const dustStrength = proximity * vtolThrust;
    this.dustRing.visible = dustStrength > 0.02;
    if (this.dustRing.visible) {
      this.dustMat.opacity = Math.min(0.45, dustStrength * 0.5);
      const wave = 0.88 + 0.24 * ((elapsedTime * 2.2) % 1);
      this.dustRing.scale.setScalar(wave * (0.75 + 0.55 * (1 - proximity * 0.4)));
      this.dustRing.rotation.y = elapsedTime * 0.8;
    }
  }
}
