/**
 * @file Trebuchet/trebuchet-engine.js
 * @description Pure headless Verlet physics engine & blueprint generator for Trebuchet Lab.
 * Zero DOM dependencies — runnable in browsers (ES modules) and Node.js tests.
 */

export const G = 32.174; // Gravity ft/s^2
export const DT = 1 / 600; // Physics timestep (s)
export const INITIAL_THETA = -Math.PI / 2.5;
export const STORAGE_KEY = 'trebuchet_designs_v1';
export const ACTIVE_PARAMS_KEY = 'trebuchet_active_params_v1';

export const DEFAULT_PARAMS = Object.freeze({
    m1: 100,
    m2: 1.0,
    L1: 1.0,
    L2: 3.5,
    L3: 3.5,
    h: 5.0,
    pinAngle: 45
});

export function createInitialState(p) {
    const armXInit = p.L2 * Math.cos(INITIAL_THETA);
    const armYInit = p.h + p.L2 * Math.sin(INITIAL_THETA);
    let pxInit;
    let pyInit;

    if (p.L3 >= armYInit) {
        pyInit = 0;
        pxInit = armXInit - Math.sqrt(Math.max(0, p.L3 * p.L3 - armYInit * armYInit));
    } else {
        pxInit = armXInit;
        pyInit = armYInit - p.L3;
    }

    return {
        theta: INITIAL_THETA,
        omega: 0,
        pouch: { x: pxInit, y: pyInit, vx: 0, vy: 0 },
        released: false
    };
}

export function physicsStep(state, p, dt = DT) {
    let { theta, omega, released } = state;
    const pouch = { ...state.pouch };

    const beamInertia = p.m1 * (p.L1 * p.L1) + p.m2 * (p.L2 * p.L2) + 1;
    let torque = p.m1 * G * p.L1 * Math.cos(theta);
    torque -= omega * (100 + p.m1 * 0.5);

    const armX = p.L2 * Math.cos(theta);
    const armY = p.h + p.L2 * Math.sin(theta);

    pouch.vy -= G * dt;

    let nextPx = pouch.x + pouch.vx * dt;
    let nextPy = pouch.y + pouch.vy * dt;

    if (!released) {
        const dx = nextPx - armX;
        const dy = nextPy - armY;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist > p.L3 && dist > 1e-9) {
            const nx = dx / dist;
            const ny = dy / dist;
            nextPx = armX + nx * p.L3;
            nextPy = armY + ny * p.L3;

            const cvx = (nextPx - pouch.x) / dt;
            const cvy = (nextPy - pouch.y) / dt;

            const tensionX = p.m2 * (cvx - pouch.vx) / dt;
            const tensionY = p.m2 * (cvy - pouch.vy) / dt;

            pouch.vx = cvx;
            pouch.vy = cvy;

            torque -= (armX * tensionY - (armY - p.h) * tensionX);
        }

        if (theta > -Math.PI / 4 && pouch.y > p.h * 0.25) {
            const speed = Math.sqrt(pouch.vx ** 2 + pouch.vy ** 2);
            const trajAngle = Math.atan2(pouch.vy, pouch.vx) * 180 / Math.PI;
            if (pouch.vx > 0 && speed > 5 && trajAngle <= p.pinAngle && trajAngle > -30) {
                released = true;
            }
        }
    }

    if (nextPy <= 0) {
        nextPy = 0;
        pouch.vy = Math.max(0, -pouch.vy * 0.4);
        pouch.vx *= 0.8;
        if (Math.abs(pouch.vx) < 0.1) pouch.vx = 0;
    }

    pouch.x = nextPx;
    pouch.y = nextPy;

    const alpha = torque / beamInertia;
    omega += alpha * dt;
    theta += omega * dt;

    if (theta > Math.PI / 2) {
        theta = Math.PI / 2;
        omega *= -0.4;
    }

    return { theta, omega, pouch, released };
}

export function runPrediction(p, maxSteps = 12000) {
    let state = createInitialState(p);
    const dropHeight = p.L1 * (1 - Math.sin(INITIAL_THETA));
    const initialPE = p.m1 * G * dropHeight;
    let maxDist = 0;
    let releaseVel = 0;
    let didRelease = false;
    let flightTime = 0;
    const noReleaseCutoff = Math.min(maxSteps, 3600); // 6.0s stall cutoff if never released

    for (let i = 0; i < maxSteps; i++) {
        const wasReleased = state.released;
        state = physicsStep(state, p, DT);
        flightTime = (i + 1) * DT;

        if (!wasReleased && state.released) {
            didRelease = true;
            releaseVel = Math.sqrt(state.pouch.vx ** 2 + state.pouch.vy ** 2);
        }

        if (state.released) {
            maxDist = Math.max(maxDist, state.pouch.x);
            if (state.pouch.y <= 0 && state.pouch.vx === 0) break;
        } else if (i + 1 >= noReleaseCutoff) {
            break;
        }
    }

    const releaseKE = 0.5 * p.m2 * (releaseVel * releaseVel);
    const efficiency = initialPE > 0 ? Math.min(100, (releaseKE / initialPE) * 100) : 0;

    return {
        maxDist,
        releaseVel,
        didRelease,
        efficiency,
        flightTime,
        inputEnergyFtLb: initialPE / G
    };
}

export function autoScaleParams(p) {
    const h = Number(p.h) || DEFAULT_PARAMS.h;
    const sinAbs = Math.abs(Math.sin(INITIAL_THETA)); // ~0.9511
    const maxSafeL1 = Math.max(0.5, Math.floor((h * 0.84) * 10) / 10);
    const L1 = Math.min(5, Math.min(maxSafeL1, Math.max(0.5, parseFloat((h * 0.25).toFixed(1)))));
    const maxClearL2 = Math.floor(((h - 0.35) / sinAbs) * 10) / 10;
    const targetL2 = parseFloat((h * 0.78).toFixed(1));
    const L2 = Math.min(15, Math.max(2, Math.min(targetL2, Math.max(2, maxClearL2))));
    const L3 = Math.min(12, Math.max(1, parseFloat((L2 * 0.92).toFixed(1))));
    return { ...p, L1, L2, L3 };
}

export function getHardwareSpecs(params) {
    const p = { ...DEFAULT_PARAMS, ...params };
    const totalLengthFt = p.L1 + p.L2;
    const totalLengthIn = parseFloat((totalLengthFt * 12).toFixed(1));
    const pivotIn = parseFloat((p.L1 * 12).toFixed(1));
    const cwIn = parseFloat(Math.min(1.5, Math.max(0.75, pivotIn * 0.2)).toFixed(1));
    const pinIn = parseFloat(Math.max(pivotIn + 3, totalLengthIn - 1.0).toFixed(1));
    const slingIn = parseFloat(Math.max(pivotIn + 2, totalLengthIn - 3.0).toFixed(1));
    const triggerIn = parseFloat(Math.max(pivotIn + 1.5, Math.min(slingIn - 2, totalLengthIn - 9.0)).toFixed(1));

    const heavyDuty = p.m1 > 150 || totalLengthFt > 6.5;
    const beamLumberSize = heavyDuty ? '2x6' : '2x4';
    const beamHeightIn = heavyDuty ? 5.5 : 3.5;
    const beamStockLengthFt = Math.ceil(totalLengthFt);
    const frameStockLengthFt = Math.max(8, Math.ceil(p.h * 1.4));
    const axleNominalIn = heavyDuty ? '1.25"' : '1"';
    const axleOdIn = heavyDuty ? 1.66 : 1.25;
    const axleInsetIn = parseFloat((axleOdIn / 2).toFixed(3));
    const axleLengthIn = Math.max(36, Math.ceil(p.h * 6));
    const paracordFt = Math.ceil(p.L3 * 2 + 2);

    return {
        totalLengthFt,
        totalLengthIn,
        pivotIn,
        cwIn,
        triggerIn,
        slingIn,
        pinIn,
        heavyDuty,
        beamLumberSize,
        beamHeightIn,
        beamStockLengthFt,
        frameStockLengthFt,
        axleNominalIn,
        axleOdIn,
        axleInsetIn,
        axleLengthIn,
        paracordFt
    };
}

export function generateBlueprintText(params, prediction) {
    const p = { ...DEFAULT_PARAMS, ...params };
    const { m1, m2, L1, L2, L3, h, pinAngle } = p;
    const specs = getHardwareSpecs(p);

    return [
        '=========================================',
        '      TREBUCHET CUSTOM BLUEPRINT',
        '=========================================',
        'YOUR DIMENSIONS:',
        `- Total Beam Length: ${specs.totalLengthFt.toFixed(2)} ft (${specs.totalLengthIn.toFixed(1)}")`,
        `  - Short Arm (L1): ${L1} ft (${specs.pivotIn.toFixed(1)}")`,
        `  - Long Arm (L2): ${L2} ft (${(L2 * 12).toFixed(1)}")`,
        `- Pivot Height (h): ${h} ft`,
        `- Sling Length (L3): ${L3} ft`,
        `- Release Pin Angle: ${pinAngle}°`,
        '',
        'DRILL MARKS (FROM BLUNT COUNTERWEIGHT END):',
        `- Counterweight Eye Bolt: ${specs.cwIn.toFixed(1)}"`,
        `- Axle Pivot Cradle: ${specs.pivotIn.toFixed(1)}" (inset ${specs.axleInsetIn}")`,
        `- Trigger Lock Eye Bolt: ${specs.triggerIn.toFixed(1)}"`,
        `- Fixed Sling Tie-Off: ${specs.slingIn.toFixed(1)}"`,
        `- Release Pin Spike: ${specs.pinIn.toFixed(1)}" (pin angle ${pinAngle}°)`,
        '',
        'WEIGHTS:',
        `- Counterweight (M1): ${m1} lbs`,
        `- Projectile (M2): ${m2} lbs`,
        '',
        'PERFORMANCE PREDICTION:',
        `- Estimated Max Range: ${prediction.maxDist.toFixed(1)} ft`,
        `- Estimated Efficiency: ${prediction.efficiency.toFixed(1)}%`,
        '',
        'MATERIALS LIST:',
        `- 1x ${specs.beamLumberSize} Fir Lumber (${specs.beamStockLengthFt} ft) - Throwing Beam`,
        `- 4x 2x4 Lumber (${specs.frameStockLengthFt} ft) - A-Frame & Base`,
        `- 1x Steel Pipe (${specs.axleNominalIn} nominal / ${specs.axleOdIn}" OD, ${specs.axleLengthIn}" long) - Axle`,
        `- 1x 5-Gallon Bucket (fill to ${m1} lbs) - Counterweight`,
        `- ${specs.paracordFt} ft 550 Paracord - Sling`,
        '========================================='
    ].join('\n');
}
