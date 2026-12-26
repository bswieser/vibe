import * as THREE from 'three';

export interface EagleMaterials {
  hullWhite: THREE.MeshStandardMaterial;
  hullPanel: THREE.MeshStandardMaterial;
  hullGrey: THREE.MeshStandardMaterial;
  hullDark: THREE.MeshStandardMaterial;
  trussMetal: THREE.MeshStandardMaterial;
  gunmetal: THREE.MeshStandardMaterial;
  bellOuter: THREE.MeshStandardMaterial;
  bellInner: THREE.MeshStandardMaterial;
  tankSilver: THREE.MeshStandardMaterial;
  accentOrange: THREE.MeshStandardMaterial;
  accentRed: THREE.MeshStandardMaterial;
  hazardYellow: THREE.MeshStandardMaterial;
  cockpitGlass: THREE.MeshPhysicalMaterial;
  windowGlow: THREE.MeshStandardMaterial;
  beaconRed: THREE.MeshStandardMaterial;
  beaconGreen: THREE.MeshStandardMaterial;
  beaconAmber: THREE.MeshStandardMaterial;
  sensorCyan: THREE.MeshStandardMaterial;
  plumeOuter: THREE.MeshBasicMaterial;
  plumeCore: THREE.MeshBasicMaterial;
  rcsPlume: THREE.MeshBasicMaterial;
  allStandard: THREE.Material[];
}

export function createEagleMaterials(): EagleMaterials {
  // Authentic Space: 1999 matte off-white studio miniature finish
  const hullWhite = new THREE.MeshStandardMaterial({
    color: 0xeae8e0,
    roughness: 0.46,
    metalness: 0.08
  });

  // Subtle warm light-grey hull plating (characteristic studio miniature panel variation)
  const hullPanel = new THREE.MeshStandardMaterial({
    color: 0xd0cec6,
    roughness: 0.52,
    metalness: 0.14
  });

  // Medium battleship-grey technical panels (beak accents, shoulder bays, ribs)
  const hullGrey = new THREE.MeshStandardMaterial({
    color: 0x8c929a,
    roughness: 0.54,
    metalness: 0.24
  });

  // Deep charcoal/black anti-glare window pockets, collars & recessed bays
  const hullDark = new THREE.MeshStandardMaterial({
    color: 0x1e2228,
    roughness: 0.68,
    metalness: 0.28
  });

  // Authentic Space: 1999 light grey-white painted tubular space-frame spine
  const trussMetal = new THREE.MeshStandardMaterial({
    color: 0xd9dad6,
    roughness: 0.42,
    metalness: 0.28
  });

  // Metallic struts, clamps, RCS nozzles, landing gear hardware
  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x4f5660,
    roughness: 0.42,
    metalness: 0.68
  });

  // Flared metallic rocket engine bells
  const bellOuter = new THREE.MeshStandardMaterial({
    color: 0x6e7580,
    roughness: 0.34,
    metalness: 0.82,
    side: THREE.DoubleSide
  });

  // Carbonized rocket nozzle interior
  const bellInner = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.82,
    metalness: 0.4,
    side: THREE.BackSide
  });

  // Iconic bright metallic spherical propellant bottles
  const tankSilver = new THREE.MeshStandardMaterial({
    color: 0xdce0e5,
    roughness: 0.26,
    metalness: 0.72
  });

  // Moonbase Alpha international orange
  const accentOrange = new THREE.MeshStandardMaterial({
    color: 0xd94e1f,
    roughness: 0.44,
    metalness: 0.12
  });

  // Classic Space: 1999 rescue red
  const accentRed = new THREE.MeshStandardMaterial({
    color: 0xb82924,
    roughness: 0.45,
    metalness: 0.12
  });

  // Nuclear disposal / cargo hazard yellow
  const hazardYellow = new THREE.MeshStandardMaterial({
    color: 0xe3a81e,
    roughness: 0.44,
    metalness: 0.15
  });

  // Deeply tinted reflective cockpit glazing
  const cockpitGlass = new THREE.MeshPhysicalMaterial({
    color: 0x09131e,
    roughness: 0.06,
    metalness: 0.18,
    reflectivity: 0.96,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06
  });

  // Subtle warm cabin glow
  const windowGlow = new THREE.MeshStandardMaterial({
    color: 0x1e2c3b,
    emissive: 0xffc670,
    emissiveIntensity: 0.42,
    roughness: 0.22,
    metalness: 0.18
  });

  const beaconRed = new THREE.MeshStandardMaterial({
    color: 0xff3b30,
    emissive: 0xff261b,
    emissiveIntensity: 1.4,
    roughness: 0.2
  });

  const beaconGreen = new THREE.MeshStandardMaterial({
    color: 0x2ee66b,
    emissive: 0x1fd65a,
    emissiveIntensity: 1.4,
    roughness: 0.2
  });

  const beaconAmber = new THREE.MeshStandardMaterial({
    color: 0xffaa22,
    emissive: 0xff8800,
    emissiveIntensity: 1.8,
    roughness: 0.2
  });

  const sensorCyan = new THREE.MeshStandardMaterial({
    color: 0x3ad8ff,
    emissive: 0x18b7e8,
    emissiveIntensity: 1.2,
    roughness: 0.15
  });

  const plumeOuter = new THREE.MeshBasicMaterial({
    color: 0x55aaff,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const plumeCore = new THREE.MeshBasicMaterial({
    color: 0xfff0d4,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  // Crisp cold-gas cyan-white RCS attitude jet puffs
  const rcsPlume = new THREE.MeshBasicMaterial({
    color: 0xc8eeff,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const allStandard: THREE.Material[] = [
    hullWhite,
    hullPanel,
    hullGrey,
    hullDark,
    trussMetal,
    gunmetal,
    bellOuter,
    bellInner,
    tankSilver,
    accentOrange,
    accentRed,
    hazardYellow,
    cockpitGlass,
    windowGlow,
    beaconRed,
    beaconGreen,
    beaconAmber,
    sensorCyan
  ];

  return {
    hullWhite,
    hullPanel,
    hullGrey,
    hullDark,
    trussMetal,
    gunmetal,
    bellOuter,
    bellInner,
    tankSilver,
    accentOrange,
    accentRed,
    hazardYellow,
    cockpitGlass,
    windowGlow,
    beaconRed,
    beaconGreen,
    beaconAmber,
    sensorCyan,
    plumeOuter,
    plumeCore,
    rcsPlume,
    allStandard
  };
}
