import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Creates a single cylindrical strut connecting two 3D points.
 */
export function createStrut(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  material: THREE.Material,
  radialSegments = 8
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const length = dir.length();

  const geo = new THREE.CylinderGeometry(radius, radius, length, radialSegments, 1);
  const mesh = new THREE.Mesh(geo, material);

  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  if (length > 1e-5) {
    mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export interface BoxTrussOptions {
  zStart: number;
  zEnd: number;
  bays: number;
  bottomHalfWidth: number;
  topHalfWidth: number;
  yBottom: number;
  yTop: number;
  mainRadius?: number;
  braceRadius?: number;
  includeBottomBracing?: boolean;
  includeEndFrames?: boolean;
  includeNodes?: boolean;
}

/**
 * Builds a classic Space: 1999 tubular girder space-frame truss along the Z axis.
 * Cross-section is a rectangle or trapezoid (wider at bottom or top).
 */
export function createBoxTruss(
  opts: BoxTrussOptions,
  material: THREE.Material,
  nodeMaterial?: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const mainR = opts.mainRadius ?? 0.068;
  const braceR = opts.braceRadius ?? 0.044;
  const includeBottom = opts.includeBottomBracing ?? false;
  const includeEnds = opts.includeEndFrames ?? true;
  const includeNodes = opts.includeNodes ?? true;

  const dz = (opts.zEnd - opts.zStart) / opts.bays;

  const getCorners = (z: number): [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] => [
    new THREE.Vector3(-opts.bottomHalfWidth, opts.yBottom, z), // 0: bottom-left
    new THREE.Vector3(opts.bottomHalfWidth, opts.yBottom, z),  // 1: bottom-right
    new THREE.Vector3(opts.topHalfWidth, opts.yTop, z),        // 2: top-right
    new THREE.Vector3(-opts.topHalfWidth, opts.yTop, z)        // 3: top-left
  ];

  // 4 continuous longitudinal rails
  const startC = getCorners(opts.zStart);
  const endC = getCorners(opts.zEnd);
  for (let i = 0; i < 4; i++) {
    group.add(createStrut(startC[i], endC[i], mainR, material, 10));
  }

  const nodeGeo = includeNodes ? new THREE.SphereGeometry(mainR * 1.32, 8, 6) : null;
  const nodeMat = nodeMaterial ?? material;

  for (let i = 0; i <= opts.bays; i++) {
    const z = opts.zStart + i * dz;
    const c = getCorners(z);

    // Transverse frame rings
    const isEnd = i === 0 || i === opts.bays;
    if (!isEnd || includeEnds) {
      group.add(createStrut(c[0], c[1], braceR * 1.15, material));
      group.add(createStrut(c[1], c[2], braceR * 1.15, material));
      group.add(createStrut(c[2], c[3], braceR * 1.15, material));
      group.add(createStrut(c[3], c[0], braceR * 1.15, material));
    }

    if (nodeGeo) {
      for (const pt of c) {
        const node = new THREE.Mesh(nodeGeo, nodeMat);
        node.position.copy(pt);
        node.castShadow = true;
        group.add(node);
      }
    }

    // Diagonal Warren-truss bracing for each bay
    if (i < opts.bays) {
      const next = getCorners(opts.zStart + (i + 1) * dz);
      const flip = i % 2 === 1;

      // Left wall diagonal
      group.add(createStrut(flip ? c[3] : c[0], flip ? next[0] : next[3], braceR, material));
      // Right wall diagonal
      group.add(createStrut(flip ? c[2] : c[1], flip ? next[1] : next[2], braceR, material));
      // Top wall diagonal
      group.add(createStrut(flip ? c[2] : c[3], flip ? next[3] : next[2], braceR, material));

      if (includeBottom) {
        group.add(createStrut(flip ? c[1] : c[0], flip ? next[0] : next[1], braceR, material));
      }
    }
  }

  return group;
}
