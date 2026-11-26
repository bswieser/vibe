/**
 * @file Trebuchet/trebuchet-engine.js
 * @description Pure headless Verlet physics engine & blueprint generator for Trebuchet Lab.
 * Zero DOM dependencies — runnable in browsers (ES modules) and Node.js tests.
 */

export const G = 32.174; // Gravity ft/s^2
export const DT = 1 / 600; // Physics timestep (s)
export const INITIAL_THETA = -Math.PI / 2.5;
export const STORAGE_KEY = 'trebuchet_designs_v1';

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

export function runPrediction(p, maxSteps = 2400) {
    let state = createInitialState(p);
    const dropHeight = p.L1 * (1 - Math.sin(INITIAL_THETA));
    const initialPE = p.m1 * G * dropHeight;
    let maxDist = 0;
    let releaseVel = 0;
    let didRelease = false;

    for (let i = 0; i < maxSteps; i++) {
        const wasReleased = state.released;
        state = physicsStep(state, p, DT);

        if (!wasReleased && state.released) {
            didRelease = true;
            releaseVel = Math.sqrt(state.pouch.vx ** 2 + state.pouch.vy ** 2);
        }

        if (state.released) {
            maxDist = Math.max(maxDist, state.pouch.x);
            if (state.pouch.y <= 0 && state.pouch.vx === 0) break;
        }
    }

    const releaseKE = 0.5 * p.m2 * (releaseVel * releaseVel);
    const efficiency = initialPE > 0 ? Math.min(100, (releaseKE / initialPE) * 100) : 0;

    return {
        maxDist,
        releaseVel,
        didRelease,
        efficiency,
        inputEnergyFtLb: initialPE / G
    };
}

export function autoScaleParams(p) {
    const L1 = Math.min(5, Math.max(0.5, parseFloat((p.h * 0.8).toFixed(1))));
    const L2 = Math.min(15, Math.max(2, parseFloat((L1 * 3.8).toFixed(1))));
    const L3 = Math.min(12, Math.max(1, parseFloat((L2 * 0.8).toFixed(1))));
    return { ...p, L1, L2, L3 };
}

export function generateBlueprintText(params, prediction) {
    const { m1, m2, L1, L2, L3, h, pinAngle } = params;
    return [
        '=========================================',
        '      TREBUCHET CUSTOM BLUEPRINT',
        '=========================================',
        'YOUR DIMENSIONS:',
        `- Total Beam Length: ${(L1 + L2).toFixed(2)} ft`,
        `  - Short Arm (L1): ${L1} ft`,
        `  - Long Arm (L2): ${L2} ft`,
        `- Pivot Height (h): ${h} ft`,
        `- Sling Length (L3): ${L3} ft`,
        `- Release Pin Angle: ${pinAngle}°`,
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
        `- 1x 2x6 Lumber (${Math.ceil(L1 + L2)} ft) - Throwing Beam`,
        '- 4x 2x4 Lumber (8 ft) - A-Frame & Base',
        '- 1x Steel Pipe (1" dia, 36" long) - Axle',
        `- 1x 5-Gallon Bucket (fill to ${m1} lbs) - Counterweight`,
        `- ${Math.ceil(L3 * 2 + 2)} ft 550 Paracord - Sling`,
        '========================================='
    ].join('\n');
}
