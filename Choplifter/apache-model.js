/**
 * @file Choplifter/apache-model.js
 * @description Pure zero-DOM 3D Wireframe Apache Helicopter model, perspective projector,
 * and SVG exporter shared by Choplifter/index.html and Choplifter/modeler.html.
 *
 * Fixes both geometry defects from turf/chopper5.htm & turf/c4.htm:
 *  1. Tail boom tapers correctly from wide fuselage root (r=0.58 at x=-3.0) to narrow tail tip (r=0.22 at x=-8.0)
 *     with a properly backward-swept tail fin, horizontal stabilizer, and fin-mounted 4-blade tail rotor.
 *  2. Landing skids/legs are firmly bolted to the fuselage underside via 4 angled struts as part of the
 *     rigid 3D hierarchy (never floating/disconnected during pitch, roll, or yaw turns).
 *  3. Overhead 4-blade main rotor spins horizontally in the 3D XZ plane above the mast (never a flat XY pinwheel).
 */

export const APACHE_SPECS = Object.freeze({
    fuselageRootX: -3.0,
    fuselageRootRadius: 0.58,
    tailTipX: -8.0,
    tailTipRadius: 0.22,
    fuselageBottomY: -0.25,
    skidBottomY: -1.15,
    mainRotorY: 2.55,
    mainRotorRadius: 4.5,
    tailRotorCenter: Object.freeze({ x: -8.05, y: 2.25, z: 0.22 }),
    tailRotorRadius: 0.72
});

const BOX_EDGES = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7]
];

function makeBoxSegments(cx, cy, cz, sx, sy, sz, part, detail = false) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const v = [
        { x: cx - hx, y: cy - hy, z: cz - hz },
        { x: cx + hx, y: cy - hy, z: cz - hz },
        { x: cx + hx, y: cy - hy, z: cz + hz },
        { x: cx - hx, y: cy - hy, z: cz + hz },
        { x: cx - hx, y: cy + hy, z: cz - hz },
        { x: cx + hx, y: cy + hy, z: cz - hz },
        { x: cx + hx, y: cy + hy, z: cz + hz },
        { x: cx - hx, y: cy + hy, z: cz + hz }
    ];
    return BOX_EDGES.map(([i, j]) => ({ a: v[i], b: v[j], part, detail }));
}

function makePrismSegments(ptsA, ptsB, part, detail = false) {
    const segs = [];
    const n = ptsA.length;
    for (let i = 0; i < n; i++) {
        const next = (i + 1) % n;
        segs.push({ a: ptsA[i], b: ptsA[next], part, detail });
        segs.push({ a: ptsB[i], b: ptsB[next], part, detail });
        segs.push({ a: ptsA[i], b: ptsB[i], part, detail });
    }
    return segs;
}

function makeHorizontalFrustumSegments(x0, y0, r0, x1, y1, r1, sides, part, detail = false) {
    const ring0 = [];
    const ring1 = [];
    for (let i = 0; i < sides; i++) {
        const ang = (i / sides) * Math.PI * 2 + Math.PI / sides;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        ring0.push({ x: x0, y: y0 + s * r0, z: c * r0 });
        ring1.push({ x: x1, y: y1 + s * r1, z: c * r1 });
    }
    return makePrismSegments(ring0, ring1, part, detail);
}

function makeVerticalCylinderSegments(cx, cz, y0, r0, y1, r1, sides, part, detail = false) {
    const ring0 = [];
    const ring1 = [];
    for (let i = 0; i < sides; i++) {
        const ang = (i / sides) * Math.PI * 2;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        ring0.push({ x: cx + c * r0, y: y0, z: cz + s * r0 });
        ring1.push({ x: cx + c * r1, y: y1, z: cz + s * r1 });
    }
    return makePrismSegments(ring0, ring1, part, detail);
}

/**
 * Builds the static 3D wireframe edges of the Apache airframe (excluding spinning rotor blades).
 * Local coordinate convention: +X = nose, -X = tail, +Y = up, +Z = starboard.
 */
export function buildApacheAirframeSegments() {
    const segs = [];

    // 1. Main Fuselage (x: -3.0 .. +2.0, y: -0.25 .. +1.30, z: +-0.90)
    segs.push(...makeBoxSegments(-0.5, 0.525, 0, 5.0, 1.55, 1.80, 'fuselage', false));

    // Tapered Nose Cone (x: +2.0 -> +3.75)
    const noseRear = [
        { x: 2.0, y: -0.25, z: -0.90 },
        { x: 2.0, y: -0.25, z: 0.90 },
        { x: 2.0, y: 1.15, z: 0.72 },
        { x: 2.0, y: 1.15, z: -0.72 }
    ];
    const noseFront = [
        { x: 3.75, y: 0.05, z: -0.28 },
        { x: 3.75, y: 0.05, z: 0.28 },
        { x: 3.55, y: 0.62, z: 0.25 },
        { x: 3.55, y: 0.62, z: -0.25 }
    ];
    segs.push(...makePrismSegments(noseRear, noseFront, 'nose', false));

    // 2. Stepped Tandem Cockpit Canopy (rear pilot + front gunner)
    segs.push(...makeBoxSegments(0.95, 1.65, 0, 1.85, 0.70, 1.12, 'cockpit', true));
    segs.push(...makeBoxSegments(2.35, 1.38, 0, 1.25, 0.58, 0.96, 'cockpit', true));

    // 3. Dual Side Engine Nacelles
    segs.push(...makeHorizontalFrustumSegments(-1.6, 1.25, 0.42, 0.9, 1.25, 0.48, 6, 'nacelle', false));
    // Offset left & right nacelles cleanly along Z
    for (const side of [-1, 1]) {
        const zOff = side * 1.18;
        const r0 = [], r1 = [];
        for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2;
            r0.push({ x: -1.6, y: 1.22 + Math.sin(ang) * 0.38, z: zOff + Math.cos(ang) * 0.36 });
            r1.push({ x: 0.9, y: 1.22 + Math.sin(ang) * 0.44, z: zOff + Math.cos(ang) * 0.42 });
        }
        segs.push(...makePrismSegments(r0, r1, 'nacelle', false));
    }
    // Remove the centered helper nacelle above (keep only the dual left/right nacelles)
    const filtered = segs.filter(s => !(s.part === 'nacelle' && Math.abs(s.a.z) < 0.6 && Math.abs(s.b.z) < 0.6));
    segs.length = 0;
    segs.push(...filtered);

    // 4. FIXED Tail Boom: wide at fuselage (-3.0, r=0.58) -> narrow at tail tip (-8.0, r=0.22)
    segs.push(...makeHorizontalFrustumSegments(
        APACHE_SPECS.fuselageRootX, 0.72, APACHE_SPECS.fuselageRootRadius,
        APACHE_SPECS.tailTipX, 1.05, APACHE_SPECS.tailTipRadius,
        6, 'tailBoom', false
    ));

    // 5. FIXED Backward-Swept Vertical Tail Fin + Horizontal Stabilizer
    const finLeft = [
        { x: -6.9, y: 1.05, z: -0.09 },
        { x: -8.0, y: 1.05, z: -0.09 },
        { x: -8.65, y: 2.60, z: -0.09 },
        { x: -7.75, y: 2.60, z: -0.09 }
    ];
    const finRight = finLeft.map(p => ({ ...p, z: 0.09 }));
    segs.push(...makePrismSegments(finLeft, finRight, 'tailFin', true));

    // Horizontal tailplane stabilizer
    segs.push(...makeBoxSegments(-7.55, 1.15, 0, 0.75, 0.10, 2.1, 'tailFin', true));

    // Tail rotor drive hub attached directly to tail fin
    const tr = APACHE_SPECS.tailRotorCenter;
    segs.push({ a: { x: tr.x, y: tr.y, z: 0.09 }, b: { x: tr.x, y: tr.y, z: tr.z }, part: 'tailRotorHub', detail: true });

    // 6. Main Rotor Mast, Hub & Longbow Mast Sight
    segs.push(...makeVerticalCylinderSegments(0, 0, 1.30, 0.22, APACHE_SPECS.mainRotorY, 0.20, 6, 'mast', false));
    segs.push(...makeVerticalCylinderSegments(0, 0, APACHE_SPECS.mainRotorY, 0.42, APACHE_SPECS.mainRotorY + 0.34, 0.36, 6, 'mast', true));

    // 7. Stub Wings & Weapon Pylons
    for (const side of [-1, 1]) {
        const zRoot = side * 0.90;
        const zTip = side * 2.45;
        const wRoot = [
            { x: 0.95, y: 0.45, z: zRoot },
            { x: -0.65, y: 0.45, z: zRoot },
            { x: -0.65, y: 0.20, z: zRoot },
            { x: 0.95, y: 0.20, z: zRoot }
        ];
        const wTip = [
            { x: 0.55, y: 0.35, z: zTip },
            { x: -0.45, y: 0.35, z: zTip },
            { x: -0.45, y: 0.20, z: zTip },
            { x: 0.55, y: 0.20, z: zTip }
        ];
        segs.push(...makePrismSegments(wRoot, wTip, 'stubWing', true));
        // Weapon pylon + rocket pod under wing
        segs.push(...makeBoxSegments(0.15, -0.05, side * 1.85, 1.15, 0.32, 0.32, 'pylon', true));
    }

    // 8. Chin Turret & Autocannon Barrel
    segs.push(...makeBoxSegments(2.85, -0.42, 0, 0.72, 0.38, 0.56, 'chinTurret', true));
    segs.push({ a: { x: 3.21, y: -0.46, z: 0 }, b: { x: 4.10, y: -0.50, z: 0 }, part: 'chinTurret', detail: true });

    // 9. FIXED Connected Landing Skids / Legs (bolted directly to fuselage bottom y = -0.25)
    const yFus = APACHE_SPECS.fuselageBottomY;
    const ySkid = APACHE_SPECS.skidBottomY;
    for (const side of [-1, 1]) {
        const zFus = side * 0.74;
        const zSkid = side * 1.12;

        // Front & Rear angled support struts directly joining fuselage bottom to skid runner
        segs.push({ a: { x: 1.35, y: yFus, z: zFus }, b: { x: 1.45, y: ySkid, z: zSkid }, part: 'landingSkid', detail: false });
        segs.push({ a: { x: -1.35, y: yFus, z: zFus }, b: { x: -1.45, y: ySkid, z: zSkid }, part: 'landingSkid', detail: false });
        // Diagonal brace for rigidity
        segs.push({ a: { x: 0.0, y: yFus, z: zFus }, b: { x: 1.45, y: ySkid, z: zSkid }, part: 'landingSkid', detail: true });

        // Skid runner bar + upturned front tip
        segs.push({ a: { x: -2.20, y: ySkid, z: zSkid }, b: { x: 2.35, y: ySkid, z: zSkid }, part: 'landingSkid', detail: false });
        segs.push({ a: { x: 2.35, y: ySkid, z: zSkid }, b: { x: 2.85, y: ySkid + 0.38, z: zSkid }, part: 'landingSkid', detail: false });
    }
    // Crossbar tying left & right struts under fuselage
    segs.push({ a: { x: 1.40, y: (yFus + ySkid) * 0.5, z: -0.93 }, b: { x: 1.40, y: (yFus + ySkid) * 0.5, z: 0.93 }, part: 'landingSkid', detail: true });
    segs.push({ a: { x: -1.40, y: (yFus + ySkid) * 0.5, z: -0.93 }, b: { x: -1.40, y: (yFus + ySkid) * 0.5, z: 0.93 }, part: 'landingSkid', detail: true });

    // Small rear tail wheel strut connected to tail boom
    segs.push({ a: { x: -7.45, y: 0.85, z: 0 }, b: { x: -7.65, y: 0.42, z: 0 }, part: 'landingSkid', detail: true });

    return segs;
}

const CACHED_AIRFRAME = Object.freeze(buildApacheAirframeSegments());

/**
 * Builds spinning 4-blade overhead main rotor (horizontal XZ plane) and 4-blade tail rotor (XY plane).
 */
export function buildRotorSegments(mainRotorAngle = 0, tailRotorAngle = 0, rotorRadiusScale = 1.0) {
    const segs = [];
    const rMain = APACHE_SPECS.mainRotorRadius * rotorRadiusScale;
    const yMain = APACHE_SPECS.mainRotorY + 0.08;
    const bladeHalfW = 0.14;

    // 4 overhead main rotor blades spinning horizontally around Y axis
    for (let i = 0; i < 4; i++) {
        const ang = mainRotorAngle + (i * Math.PI) / 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const px = -sa * bladeHalfW, pz = ca * bladeHalfW;
        const tipX = ca * rMain, tipZ = sa * rMain;
        const p0 = { x: px, y: yMain, z: pz };
        const p1 = { x: tipX + px, y: yMain, z: tipZ + pz };
        const p2 = { x: tipX - px, y: yMain, z: tipZ - pz };
        const p3 = { x: -px, y: yMain, z: -pz };
        segs.push({ a: p0, b: p1, part: 'mainRotor', detail: false });
        segs.push({ a: p1, b: p2, part: 'mainRotor', detail: false });
        segs.push({ a: p2, b: p3, part: 'mainRotor', detail: false });
    }

    // 4 tail rotor blades spinning vertically around Z axis at tail fin hub
    const tr = APACHE_SPECS.tailRotorCenter;
    const rTail = APACHE_SPECS.tailRotorRadius;
    for (let i = 0; i < 4; i++) {
        const ang = tailRotorAngle + (i * Math.PI) / 2;
        const dx = Math.cos(ang) * rTail;
        const dy = Math.sin(ang) * rTail;
        segs.push({
            a: { x: tr.x, y: tr.y, z: tr.z },
            b: { x: tr.x + dx, y: tr.y + dy, z: tr.z },
            part: 'tailRotor',
            detail: true
        });
    }

    return segs;
}

/**
 * Applies pitch (Z), roll (X), and yaw (Y) rotations to a 3D point in local Apache coordinates.
 */
export function transformApachePoint(p, yaw = 0, pitch = 0, roll = 0) {
    // 1. Pitch around Z (nose up/down)
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    let x = p.x * cp - p.y * sp;
    let y = p.x * sp + p.y * cp;
    let z = p.z;

    // 2. Roll around X (wing bank)
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const y2 = y * cr - z * sr;
    const z2 = y * sr + z * cr;
    y = y2;
    z = z2;

    // 3. Yaw around Y (0 = facing Right/+X, -PI/2 = facing Camera/+Z, -PI = facing Left/-X)
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const x3 = x * cy + z * sy;
    const z3 = -x * sy + z * cy;

    return { x: x3, y, z: z3 };
}

/**
 * Projects the 3D Apache wireframe into 2D screen coordinates.
 * @returns {Array<{x1:number,y1:number,x2:number,y2:number,depth:number,part:string,detail:boolean}>}
 */
export function projectApacheWireframe({
    yaw = 0,
    pitch = 0,
    roll = 0,
    mainRotorAngle = 0,
    tailRotorAngle = 0,
    rotorRadiusScale = 1.0,
    centerX = 0,
    centerY = 0,
    scale = 6.2,
    cameraDistance = 24,
    cameraElevation = 0.22
} = {}) {
    const allSegs = [
        ...CACHED_AIRFRAME,
        ...buildRotorSegments(mainRotorAngle, tailRotorAngle, rotorRadiusScale)
    ];

    const ce = Math.cos(cameraElevation);
    const se = Math.sin(cameraElevation);
    const modelCenterY = 0.65;

    const projectPt = (pt) => {
        const w = transformApachePoint({ x: pt.x, y: pt.y - modelCenterY, z: pt.z }, yaw, pitch, roll);
        // Camera looks from (0, +sin(el)*D, +cos(el)*D) toward origin:
        // Rotate world slightly around X by +cameraElevation so overhead rotor shows crisp 3D depth
        const cy = w.y * ce - w.z * se;
        const cz = w.y * se + w.z * ce;
        const dist = Math.max(2.0, cameraDistance - cz);
        const persp = (cameraDistance / dist) * scale;
        return {
            sx: centerX + w.x * persp,
            sy: centerY - cy * persp,
            z: cz
        };
    };

    const out = [];
    for (const seg of allSegs) {
        const p1 = projectPt(seg.a);
        const p2 = projectPt(seg.b);
        out.push({
            x1: p1.sx,
            y1: p1.sy,
            x2: p2.sx,
            y2: p2.sy,
            depth: (p1.z + p2.z) * 0.5,
            part: seg.part,
            detail: seg.detail
        });
    }
    // Painter's sort back-to-front so nearer struts/edges draw crisply on top
    out.sort((a, b) => a.depth - b.depth);
    return out;
}

/**
 * Deduplicates and filters tiny edges for simplified SVG export (ported from chopper5.htm).
 */
export function simplifyProjectedLines(lines, minLength = 1.2) {
    const seen = new Set();
    const minLenSq = minLength * minLength;
    const out = [];
    for (const l of lines) {
        const dx = l.x2 - l.x1;
        const dy = l.y2 - l.y1;
        if (dx * dx + dy * dy < minLenSq) continue;
        const k1 = `${l.x1.toFixed(1)},${l.y1.toFixed(1)}`;
        const k2 = `${l.x2.toFixed(1)},${l.y2.toFixed(1)}`;
        const key = (k1 < k2 ? `${k1};${k2}` : `${k2};${k1}`) + `;${l.color}`;
        if (!seen.has(key)) {
            seen.add(key);
            out.push(l);
        }
    }
    return out;
}

/**
 * Generates an SVG document string for the current 3D Apache pose.
 */
export function generateApacheSVG({
    width = 500,
    height = 320,
    yaw = 0,
    pitch = 0,
    roll = 0,
    mainRotorAngle = 0,
    tailRotorAngle = 0,
    scale = 22,
    cameraDistance = 24,
    cameraElevation = 0.25,
    primaryColor = '#ff4500',
    detailColor = '#ff6347',
    applyDepthEffect = false,
    applyHeuristics = false
} = {}) {
    const projected = projectApacheWireframe({
        yaw,
        pitch,
        roll,
        mainRotorAngle,
        tailRotorAngle,
        centerX: width / 2,
        centerY: height / 2,
        scale,
        cameraDistance,
        cameraElevation
    });

    let minZ = Infinity, maxZ = -Infinity;
    for (const seg of projected) {
        if (seg.depth < minZ) minZ = seg.depth;
        if (seg.depth > maxZ) maxZ = seg.depth;
    }
    const zSpan = Math.max(0.001, maxZ - minZ);

    let lines = projected.map(seg => {
        const opacity = applyDepthEffect
            ? Math.max(0.22, Math.min(1.0, 0.25 + 0.75 * ((seg.depth - minZ) / zSpan)))
            : 1.0;
        return {
            x1: seg.x1,
            y1: seg.y1,
            x2: seg.x2,
            y2: seg.y2,
            color: seg.detail ? detailColor : primaryColor,
            opacity
        };
    });

    if (applyHeuristics) {
        lines = simplifyProjectedLines(lines, 1.5);
    }

    const body = lines.map(l =>
        `  <line x1="${l.x1.toFixed(2)}" y1="${l.y1.toFixed(2)}" x2="${l.x2.toFixed(2)}" y2="${l.y2.toFixed(2)}" stroke="${l.color}" stroke-opacity="${l.opacity.toFixed(2)}" stroke-width="1.2"/>`
    ).join('\n');

    return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">\n  <rect width="100%" height="100%" fill="#101010"/>\n${body}\n</svg>`;
}

/**
 * Maps a ChoplifterGame helicopter's logical/visual orientation to a target 3D yaw angle.
 * 0 = facing Right (+X), -PI/2 = facing Forward/Camera (+Z), -PI = facing Left (-X).
 */
export function getTargetYawForOrientation(orientation) {
    // Matches ORIENTATION_RIGHT=0, ORIENTATION_LEFT=1, ORIENTATION_FORWARD=2,
    // ORIENTATION_TRANSITION_F_R=10, ORIENTATION_TRANSITION_F_L=11
    switch (orientation) {
        case 0: return 0;
        case 10: return -Math.PI / 4;
        case 2: return -Math.PI / 2;
        case 11: return -3 * Math.PI / 4;
        case 1: return -Math.PI;
        default: return -Math.PI / 2;
    }
}
