/**
 * @file bilestoad-engine.js
 * @description Pure, zero-DOM game engine for BilesToad (homage to The Bilestoad).
 * Contains kinematics, SAT polygon collision, dismemberment, pose presets,
 * multi-fighter AI, escape phase logic, and deterministic simulation stepping.
 */

// --- World & Simulation Constants ---
export const WORLD_MIN_X = 20;
export const WORLD_MAX_X = (600 * 5) - 20; // 2980
export const WORLD_MIN_Y = 20;
export const WORLD_MAX_Y = (600 * 5) - 20; // 2980

export const BASE_SCALE = 3;
export const BASE_GAME_INTERVAL_MS = 100;
export const AXE_DAMAGE = 10;
export const AXE_HIT_COOLDOWN_FRAMES = 5;
export const EFFECT_DURATION = 5000;
export const GAME_DURATION_SECONDS = 180;
export const EXIT_DOOR_WIDTH_FACTOR = 2;
export const EXIT_DOOR_THICKNESS = 10;
export const BEAM_ANIMATION_DURATION = 2000;
export const PLAYER_START_RADIUS = 200;
export const AI_MIN_SEPARATION_DISTANCE = 70;
export const AI_AVOIDANCE_COOLDOWN_FRAMES = 15;
export const AI_FLEE_HP_THRESHOLD = 0.50;
export const FIGHTER_BODY_RADIUS_FACTOR = 0.45;

export const AI_DIFFICULTY_PROFILES = Object.freeze({
    easy: Object.freeze({
        facingTolerance: 20,
        attackCycleFrames: 48,
        windupFrames: 12,
        strikeFrames: 22,
        fleeHpThreshold: 0.55,
        shieldEngageDist: 145,
        shieldDeadzone: 16,
        moveWhileSwinging: false,
        retargetChance: 0.03
    }),
    normal: Object.freeze({
        facingTolerance: 14,
        attackCycleFrames: 36,
        windupFrames: 9,
        strikeFrames: 18,
        fleeHpThreshold: 0.45,
        shieldEngageDist: 200,
        shieldDeadzone: 10,
        moveWhileSwinging: false,
        retargetChance: 0.05
    }),
    hard: Object.freeze({
        facingTolerance: 8,
        attackCycleFrames: 24,
        windupFrames: 6,
        strikeFrames: 14,
        fleeHpThreshold: 0.30,
        shieldEngageDist: 250,
        shieldDeadzone: 5,
        moveWhileSwinging: true,
        retargetChance: 0.08
    })
});

export function getAiDifficultyProfile(difficulty = 'normal') {
    const key = typeof difficulty === 'string' ? difficulty.toLowerCase() : 'normal';
    return AI_DIFFICULTY_PROFILES[key] || AI_DIFFICULTY_PROFILES.normal;
}

export const MAP_CONFIG = Object.freeze({
    x: 475,
    y: 5,
    width: 120,
    height: 120,
    backgroundColor: 'rgba(20, 24, 32, 0.78)',
    borderColor: '#94a3b8',
    worldBorderColor: '#ef4444',
    player1Color: '#38bdf8',
    player2Color: '#f87171',
    activePlayerOutlineColor: '#ffffff',
    playerTriangleBase: 8,
    playerTriangleHeight: 10,
    exitColor: '#22c55e'
});

export const WALK_ANIMATION = Object.freeze([
    [0, 0, 0, 0],
    [0, 4, -20, -30],
    [0, 6, -30, -35],
    [0, 4, -20, -30],
    [0, 0, 0, 0],
    [-20, -30, 0, 4],
    [-30, -35, 0, 6],
    [-20, -30, 0, 4]
]);

// [leftHand, leftLowerArm, leftUpperArm, unusedBody, rightUpperArm, rightLowerArm, rightHand]
export const DEFAULT_PRESETS = [
    [0, 0, 180, 0, 0, 0, 0],
    [0, 0, 180, 0, -90, 0, 0],
    [0, 90, 180, 0, -90, 0, 0],
    [-25, 30, 265, 0, -55, -70, 35],
    [10, 20, 230, 0, -45, -30, -10],
    [-75, 75, 270, 0, 0, 0, 0],
    [-10, 30, 145, 0, -20, -60, 15],
    [45, 90, 220, 0, 34, -1, 90]
];

export const EMPTY_BUTTONS = Object.freeze({
    body: 0,
    move: 0,
    rightUpperArm: 0,
    rightLowerArm: 0,
    rightHand: 0,
    leftUpperArm: 0,
    leftLowerArm: 0,
    leftHand: 0,
    button: 0
});

export function createButtons(overrides = {}) {
    return { ...EMPTY_BUTTONS, ...overrides };
}

export function createDefaultExtents(scale = BASE_SCALE) {
    const raw = {
        axDamage: 5,
        body:          { width: 18, height: 8,  length: 16, hitPoints: 100 },
        rightUpperArm: { width: 12, height: 6,  length: 10, hitPoints: 50, limitA: -90,  limitB: 35 },
        rightLowerArm: { width: 12, height: 4,  length: 10, hitPoints: 30, limitA: -80,  limitB: 0 },
        rightHand:     { width: 5,  height: 5,  length: 3,  hitPoints: 20, limitA: -65,  limitB: 90 },
        axeShaft:      { width: 20, height: 2 },
        axeHead:       { width: 12, height: 12 },
        leftUpperArm:  { width: 12, height: 6,  length: 10, hitPoints: 50, limitA: -190, limitB: 270 },
        leftLowerArm:  { width: 12, height: 4,  length: 10, hitPoints: 30, limitA: 0,    limitB: 90 },
        leftHand:      { width: 5,  height: 5,  length: 3,  hitPoints: 20, limitA: -75,  limitB: 65 },
        shield:        { height: 20, width: 2,  hitPoints: 100 },
        leg:           { width: 14, height: 28 },
        foot:          { width: 12, height: 22 },
        head:          { width: 18, height: 26, hitPoints: 75 }
    };

    for (const partKey of Object.keys(raw)) {
        const part = raw[partKey];
        if (typeof part !== 'object' || part === null) continue;
        for (const dimKey of Object.keys(part)) {
            if (typeof part[dimKey] !== 'number') continue;
            if (['hitPoints', 'limitA', 'limitB', 'axDamage'].includes(dimKey)) continue;
            if (dimKey === 'length') {
                part[dimKey] *= scale;
            } else if ((dimKey === 'width' || dimKey === 'height') && !['leg', 'foot', 'head'].includes(partKey)) {
                part[dimKey] *= scale;
            }
        }
    }
    return raw;
}

// --- Geometry & SAT Collision ---
export function dtor(angleDegrees) {
    return (angleDegrees * Math.PI) / 180.0;
}

export function rtod(radians) {
    return (radians * 180.0) / Math.PI;
}

export function normalizeAngle(angleDegrees) {
    let angle = angleDegrees % 360;
    if (angle <= -180) angle += 360;
    if (angle > 180) angle -= 360;
    return angle === 0 ? 0 : angle; // avoid -0
}

/**
 * Rotates a point clockwise in canvas (Y-down) coordinates around an anchor.
 * Fixes the legacy sign inversion bug introduced in happ5.htm where Y was negated.
 */
export function rotatePoint(point, anchor, angleDegrees) {
    const rads = dtor(angleDegrees);
    const cosAngle = Math.cos(rads);
    const sinAngle = Math.sin(rads);
    const dx = point.x - anchor.x;
    const dy = point.y - anchor.y;
    return {
        x: anchor.x + (dx * cosAngle - dy * sinAngle),
        y: anchor.y + (dx * sinAngle + dy * cosAngle)
    };
}

export function rotateRect(rect, anchor, angleDegrees) {
    for (let i = 0; i < rect.length; i++) {
        rect[i] = rotatePoint(rect[i], anchor, angleDegrees);
    }
    return rect;
}

export function getRect(width, height, x, y, angleDegrees) {
    const hw = width / 2;
    const hh = height / 2;
    const rect = [
        { x: x - hw, y: y - hh },
        { x: x + hw, y: y - hh },
        { x: x + hw, y: y + hh },
        { x: x - hw, y: y + hh }
    ];
    return rotateRect(rect, { x, y }, angleDegrees);
}

export function getAxes(polygon) {
    const axes = [];
    for (let i = 0; i < polygon.length; i++) {
        const p1 = polygon[i];
        const p2 = polygon[(i + 1) % polygon.length];
        const edge = { x: p2.x - p1.x, y: p2.y - p1.y };
        axes.push({ x: -edge.y, y: edge.x });
    }
    return axes;
}

export function projectPolygon(axis, polygon) {
    let min = Infinity;
    let max = -Infinity;
    for (const point of polygon) {
        const dotProduct = point.x * axis.x + point.y * axis.y;
        if (dotProduct < min) min = dotProduct;
        if (dotProduct > max) max = dotProduct;
    }
    return { min, max };
}

export function checkPolygonCollision(poly1, poly2) {
    if (!poly1 || !poly2 || poly1.length < 3 || poly2.length < 3) return false;
    const axes = getAxes(poly1).concat(getAxes(poly2));
    for (const axis of axes) {
        const proj1 = projectPolygon(axis, poly1);
        const proj2 = projectPolygon(axis, poly2);
        if (proj1.max < proj2.min || proj2.max < proj1.min) {
            return false;
        }
    }
    return true;
}

export function getPresetData(buttonIndex, presetsArray = DEFAULT_PRESETS) {
    const i = buttonIndex - 1;
    if (i < 0 || i >= presetsArray.length) return null;
    return presetsArray[i];
}

export function clampAngleToLimits(angleDegrees, limitA, limitB) {
    if (limitA === undefined || limitB === undefined) return normalizeAngle(angleDegrees);
    const angleToClamp = normalizeAngle(angleDegrees);
    const limitA_norm = normalizeAngle(limitA);
    const limitB_norm = normalizeAngle(limitB);
    let clamped = angleToClamp;

    if (limitA_norm <= limitB_norm) {
        if (angleToClamp < limitA_norm) clamped = limitA_norm;
        else if (angleToClamp > limitB_norm) clamped = limitB_norm;
    } else {
        // Wrapped arc passing through ±180°
        if (angleToClamp > limitB_norm && angleToClamp < limitA_norm) {
            const distA = Math.abs(normalizeAngle(angleToClamp - limitA_norm));
            const distB = Math.abs(normalizeAngle(angleToClamp - limitB_norm));
            clamped = distA <= distB ? limitA_norm : limitB_norm;
        }
    }
    return normalizeAngle(clamped);
}

export function stepAngleToward(current, target, maxDelta) {
    const currentNorm = normalizeAngle(current);
    const targetNorm = normalizeAngle(target);
    let delta = targetNorm - currentNorm;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    if (Math.abs(delta) < 0.1) {
        return { angle: targetNorm, reached: true, actualChange: 0 };
    }
    if (Math.abs(delta) <= maxDelta) {
        return { angle: targetNorm, reached: true, actualChange: delta };
    }
    const actualChange = Math.sign(delta) * maxDelta;
    return {
        angle: normalizeAngle(currentNorm + actualChange),
        reached: false,
        actualChange
    };
}

// --- Core Fighter Entity ---
export class Player {
    constructor(
        initialX,
        initialY,
        initialAngle,
        playerId,
        playerExtents = createDefaultExtents(),
        { isAi = false, difficulty = 'easy', now = 0, skipBeamIn = false } = {}
    ) {
        this.id = playerId || `player_${Math.floor(Math.random() * 1e9)}`;
        this.extents = playerExtents;

        this.bodyData          = { attached: true, x: initialX, y: initialY, angle: normalizeAngle(initialAngle), hp: playerExtents.body.hitPoints,          maxHp: playerExtents.body.hitPoints };
        this.rightUpperArmData = { attached: true, angle: normalizeAngle(-45), hp: playerExtents.rightUpperArm.hitPoints, maxHp: playerExtents.rightUpperArm.hitPoints };
        this.rightLowerArmData = { attached: true, angle: normalizeAngle(-30), hp: playerExtents.rightLowerArm.hitPoints, maxHp: playerExtents.rightLowerArm.hitPoints };
        this.rightHandData     = { attached: true, angle: normalizeAngle(-10), hp: playerExtents.rightHand.hitPoints,     maxHp: playerExtents.rightHand.hitPoints };
        this.leftUpperArmData  = { attached: true, angle: normalizeAngle(230), hp: playerExtents.leftUpperArm.hitPoints,  maxHp: playerExtents.leftUpperArm.hitPoints };
        this.leftLowerArmData  = { attached: true, angle: normalizeAngle(20),  hp: playerExtents.leftLowerArm.hitPoints,  maxHp: playerExtents.leftLowerArm.hitPoints };
        this.leftHandData      = { attached: true, angle: normalizeAngle(10),  hp: playerExtents.leftHand.hitPoints,      maxHp: playerExtents.leftHand.hitPoints };
        this.headData          = { attached: true, direction: 5, angle: 0,     hp: playerExtents.head.hitPoints,          maxHp: playerExtents.head.hitPoints };
        this.shieldData        = { hp: playerExtents.shield.hitPoints, maxHp: playerExtents.shield.hitPoints };

        this.body = {};
        this.rightUpperArm = {};
        this.rightLowerArm = {};
        this.rightHand = {};
        this.leftUpperArm = {};
        this.leftLowerArm = {};
        this.leftHand = {};
        this.head = {};
        this.shield = {};
        this.axeShaft = {};
        this.axeHead = {};

        this.isAlive = true;
        this.axeHitCooldown = 0;
        this.activePresetData = null;
        this.currentActivePresetNumber = 0;
        this.framesWithNoSignificantPresetChange = 0;
        this.walkFrame = 0;

        this.isAi = isAi;
        this._difficulty = difficulty || 'normal';
        this.aiMode = 'idle';
        this.aiTarget = null;
        this.aiAttackFrame = 0;
        this.aiButtons = createButtons();
        this.aiAvoidanceCooldown = 0;
        this.avoidanceVector = { x: 0, y: 0 };

        this.bloodTrailCooldown = 0;
        this.activeEffects = [];
        this.particleFlameCooldown = 0;
        this.smearFireCooldown = 0;

        this.isBeamingIn = !skipBeamIn;
        this.beamInStartTime = now;
        this.isBeamingOut = false;
        this.beamOutStartTime = 0;

        this.calculatePosition();
    }

    get difficulty() {
        return this._difficulty;
    }

    set difficulty(value) {
        this._difficulty = value || 'normal';
    }

    get aiDifficulty() {
        return this._difficulty;
    }

    set aiDifficulty(value) {
        this._difficulty = value || 'normal';
    }

    getPartData(partName) {
        switch (partName) {
            case 'body': return this.bodyData;
            case 'head': return this.headData;
            case 'leftUpperArm': return this.leftUpperArmData;
            case 'leftLowerArm': return this.leftLowerArmData;
            case 'leftHand': return this.leftHandData;
            case 'rightUpperArm': return this.rightUpperArmData;
            case 'rightLowerArm': return this.rightLowerArmData;
            case 'rightHand': return this.rightHandData;
            case 'shield': return this.shieldData;
            default: return null;
        }
    }

    getPartRelativeAngle(partName) {
        switch (partName) {
            case 'leftUpperArm': return this.leftUpperArmData.angle;
            case 'leftLowerArm': return this.leftLowerArmData.angle;
            case 'leftHand': return this.leftHandData.angle;
            case 'rightUpperArm': return this.rightUpperArmData.angle;
            case 'rightLowerArm': return this.rightLowerArmData.angle;
            case 'rightHand': return this.rightHandData.angle;
            default: return null;
        }
    }

    getCurrentPoseArray() {
        return [
            this.leftHandData.attached ? normalizeAngle(this.leftHandData.angle) : 0,
            this.leftLowerArmData.attached ? normalizeAngle(this.leftLowerArmData.angle) : 0,
            this.leftUpperArmData.attached ? normalizeAngle(this.leftUpperArmData.angle) : 180,
            0,
            this.rightUpperArmData.attached ? normalizeAngle(this.rightUpperArmData.angle) : 0,
            this.rightLowerArmData.attached ? normalizeAngle(this.rightLowerArmData.angle) : 0,
            this.rightHandData.attached ? normalizeAngle(this.rightHandData.angle) : 0
        ];
    }

    getTotalHpPercent() {
        if (!this.isAlive) return 0;
        let currentTotalHp = 0;
        let maxTotalHp = 0;
        const criticalPartNames = [
            'body', 'head',
            'leftUpperArm', 'leftLowerArm', 'leftHand',
            'rightUpperArm', 'rightLowerArm', 'rightHand'
        ];
        for (const partName of criticalPartNames) {
            if (this.extents[partName] && this.extents[partName].hitPoints) {
                maxTotalHp += this.extents[partName].hitPoints;
            }
            const partData = this.getPartData(partName);
            if (partData && (partData.attached === undefined || partData.attached)) {
                currentTotalHp += Math.max(0, partData.hp);
            }
        }
        return maxTotalHp > 0 ? (currentTotalHp / maxTotalHp) * 100 : 0;
    }

    applyEffect(type, now, duration = EFFECT_DURATION) {
        if (!this.isAlive) return false;
        this.activeEffects = this.activeEffects.filter(e => e.type !== type);
        this.activeEffects.push({ type, startTime: now, duration });
        return true;
    }

    pruneEffects(now) {
        this.activeEffects = this.activeEffects.filter(e => now - e.startTime < e.duration);
    }

    updateBeamState(now) {
        if (this.isBeamingIn && (now - this.beamInStartTime >= BEAM_ANIMATION_DURATION)) {
            this.isBeamingIn = false;
        }
    }

    calculatePosition() {
        const midBody = this.extents.body.length / 2;
        const bodyRads = dtor(this.bodyData.angle);
        const bodyCos = Math.cos(bodyRads);
        const bodySin = Math.sin(bodyRads);

        this.body.x = this.bodyData.x;
        this.body.y = this.bodyData.y;
        this.body.angle = this.bodyData.angle;
        this.body.x1 = this.body.x - midBody * bodyCos;
        this.body.y1 = this.body.y - midBody * bodySin;
        this.body.x2 = this.body.x + midBody * bodyCos;
        this.body.y2 = this.body.y + midBody * bodySin;
        this.body.rads = bodyRads;
        this.body.bounds = getRect(this.extents.body.width, this.extents.body.height, this.body.x, this.body.y, this.body.angle);

        // Right arm + Axe kinematic chain
        if (this.rightUpperArmData.attached) {
            const ruaAngleAbs = this.body.angle + this.rightUpperArmData.angle;
            const ruaRads = dtor(ruaAngleAbs);
            this.rightUpperArm.x1 = this.body.x2;
            this.rightUpperArm.y1 = this.body.y2;
            this.rightUpperArm.x2 = this.body.x2 + this.extents.rightUpperArm.length * Math.cos(ruaRads);
            this.rightUpperArm.y2 = this.body.y2 + this.extents.rightUpperArm.length * Math.sin(ruaRads);
            this.rightUpperArm.x = (this.rightUpperArm.x1 + this.rightUpperArm.x2) / 2;
            this.rightUpperArm.y = (this.rightUpperArm.y1 + this.rightUpperArm.y2) / 2;
            this.rightUpperArm.rads = ruaRads;
            this.rightUpperArm.angle = ruaAngleAbs;
            this.rightUpperArm.bounds = getRect(this.extents.rightUpperArm.width, this.extents.rightUpperArm.height, this.rightUpperArm.x, this.rightUpperArm.y, ruaAngleAbs);

            if (this.rightLowerArmData.attached) {
                const rlaAngleAbs = ruaAngleAbs + this.rightLowerArmData.angle;
                const rlaRads = dtor(rlaAngleAbs);
                this.rightLowerArm.x1 = this.rightUpperArm.x2;
                this.rightLowerArm.y1 = this.rightUpperArm.y2;
                this.rightLowerArm.x2 = this.rightUpperArm.x2 + this.extents.rightLowerArm.length * Math.cos(rlaRads);
                this.rightLowerArm.y2 = this.rightUpperArm.y2 + this.extents.rightLowerArm.length * Math.sin(rlaRads);
                this.rightLowerArm.x = (this.rightLowerArm.x1 + this.rightLowerArm.x2) / 2;
                this.rightLowerArm.y = (this.rightLowerArm.y1 + this.rightLowerArm.y2) / 2;
                this.rightLowerArm.rads = rlaRads;
                this.rightLowerArm.angle = rlaAngleAbs;
                this.rightLowerArm.bounds = getRect(this.extents.rightLowerArm.width, this.extents.rightLowerArm.height, this.rightLowerArm.x, this.rightLowerArm.y, rlaAngleAbs);

                if (this.rightHandData.attached) {
                    const rhAngleAbs = rlaAngleAbs + this.rightHandData.angle;
                    const rhRads = dtor(rhAngleAbs);
                    const rhCos = Math.cos(rhRads);
                    const rhSin = Math.sin(rhRads);
                    this.rightHand.x1 = this.rightLowerArm.x2;
                    this.rightHand.y1 = this.rightLowerArm.y2;
                    this.rightHand.x2 = this.rightLowerArm.x2 + this.extents.rightHand.length * rhCos;
                    this.rightHand.y2 = this.rightLowerArm.y2 + this.extents.rightHand.length * rhSin;
                    this.rightHand.x = (this.rightHand.x1 + this.rightHand.x2) / 2;
                    this.rightHand.y = (this.rightHand.y1 + this.rightHand.y2) / 2;
                    this.rightHand.rads = rhRads;
                    this.rightHand.angle = rhAngleAbs;
                    this.rightHand.bounds = getRect(this.extents.rightHand.width, this.extents.rightHand.height, this.rightHand.x, this.rightHand.y, rhAngleAbs);

                    this.axeShaft.x = this.rightHand.x2 + (this.extents.axeShaft.width / 2) * rhCos;
                    this.axeShaft.y = this.rightHand.y2 + (this.extents.axeShaft.width / 2) * rhSin;
                    this.axeShaft.rads = rhRads;
                    this.axeShaft.angle = rhAngleAbs;
                    this.axeShaft.bounds = getRect(this.extents.axeShaft.width, this.extents.axeShaft.height, this.axeShaft.x, this.axeShaft.y, rhAngleAbs);

                    const shaftEndX = this.rightHand.x2 + this.extents.axeShaft.width * rhCos;
                    const shaftEndY = this.rightHand.y2 + this.extents.axeShaft.width * rhSin;
                    this.axeHead.x = shaftEndX + (this.extents.axeHead.width / 2) * rhCos;
                    this.axeHead.y = shaftEndY + (this.extents.axeHead.width / 2) * rhSin;
                    this.axeHead.rads = rhRads;
                    this.axeHead.angle = rhAngleAbs;
                    this.axeHead.bounds = getRect(this.extents.axeHead.width, this.extents.axeHead.height, this.axeHead.x, this.axeHead.y, rhAngleAbs);
                } else {
                    this.rightHand = {};
                    this.axeShaft = {};
                    this.axeHead = {};
                }
            } else {
                this.rightLowerArm = {};
                this.rightHand = {};
                this.axeShaft = {};
                this.axeHead = {};
            }
        } else {
            this.rightUpperArm = {};
            this.rightLowerArm = {};
            this.rightHand = {};
            this.axeShaft = {};
            this.axeHead = {};
        }

        // Left arm + Shield kinematic chain
        if (this.leftUpperArmData.attached) {
            const luaAngleAbs = this.body.angle + this.leftUpperArmData.angle;
            const luaRads = dtor(luaAngleAbs);
            this.leftUpperArm.x1 = this.body.x1;
            this.leftUpperArm.y1 = this.body.y1;
            this.leftUpperArm.x2 = this.body.x1 + this.extents.leftUpperArm.length * Math.cos(luaRads);
            this.leftUpperArm.y2 = this.body.y1 + this.extents.leftUpperArm.length * Math.sin(luaRads);
            this.leftUpperArm.x = (this.leftUpperArm.x1 + this.leftUpperArm.x2) / 2;
            this.leftUpperArm.y = (this.leftUpperArm.y1 + this.leftUpperArm.y2) / 2;
            this.leftUpperArm.rads = luaRads;
            this.leftUpperArm.angle = luaAngleAbs;
            this.leftUpperArm.bounds = getRect(this.extents.leftUpperArm.width, this.extents.leftUpperArm.height, this.leftUpperArm.x, this.leftUpperArm.y, luaAngleAbs);

            if (this.leftLowerArmData.attached) {
                const llaAngleAbs = luaAngleAbs + this.leftLowerArmData.angle;
                const llaRads = dtor(llaAngleAbs);
                this.leftLowerArm.x1 = this.leftUpperArm.x2;
                this.leftLowerArm.y1 = this.leftUpperArm.y2;
                this.leftLowerArm.x2 = this.leftUpperArm.x2 + this.extents.leftLowerArm.length * Math.cos(llaRads);
                this.leftLowerArm.y2 = this.leftUpperArm.y2 + this.extents.leftLowerArm.length * Math.sin(llaRads);
                this.leftLowerArm.x = (this.leftLowerArm.x1 + this.leftLowerArm.x2) / 2;
                this.leftLowerArm.y = (this.leftLowerArm.y1 + this.leftLowerArm.y2) / 2;
                this.leftLowerArm.rads = llaRads;
                this.leftLowerArm.angle = llaAngleAbs;
                this.leftLowerArm.bounds = getRect(this.extents.leftLowerArm.width, this.extents.leftLowerArm.height, this.leftLowerArm.x, this.leftLowerArm.y, llaAngleAbs);

                if (this.leftHandData.attached) {
                    const lhAngleAbs = llaAngleAbs + this.leftHandData.angle;
                    const lhRads = dtor(lhAngleAbs);
                    const lhCos = Math.cos(lhRads);
                    const lhSin = Math.sin(lhRads);
                    this.leftHand.x1 = this.leftLowerArm.x2;
                    this.leftHand.y1 = this.leftLowerArm.y2;
                    this.leftHand.x2 = this.leftLowerArm.x2 + this.extents.leftHand.length * lhCos;
                    this.leftHand.y2 = this.leftLowerArm.y2 + this.extents.leftHand.length * lhSin;
                    this.leftHand.x = (this.leftHand.x1 + this.leftHand.x2) / 2;
                    this.leftHand.y = (this.leftHand.y1 + this.leftHand.y2) / 2;
                    this.leftHand.rads = lhRads;
                    this.leftHand.angle = lhAngleAbs;
                    this.leftHand.bounds = getRect(this.extents.leftHand.width, this.extents.leftHand.height, this.leftHand.x, this.leftHand.y, lhAngleAbs);

                    if (this.shieldData.hp > 0) {
                        this.shield.x = this.leftHand.x2 + (this.extents.shield.width / 2) * lhCos;
                        this.shield.y = this.leftHand.y2 + (this.extents.shield.width / 2) * lhSin;
                        this.shield.rads = lhRads;
                        this.shield.angle = lhAngleAbs;
                        this.shield.bounds = getRect(this.extents.shield.width, this.extents.shield.height, this.shield.x, this.shield.y, lhAngleAbs);
                    } else {
                        this.shield = {};
                    }
                } else {
                    this.leftHand = {};
                    this.shield = {};
                }
            } else {
                this.leftLowerArm = {};
                this.leftHand = {};
                this.shield = {};
            }
        } else {
            this.leftUpperArm = {};
            this.leftLowerArm = {};
            this.leftHand = {};
            this.shield = {};
        }

        if (this.headData.attached) {
            this.head.x = this.body.x;
            this.head.y = this.body.y;
            this.head.angle = this.body.angle + this.headData.angle;
            this.head.rads = dtor(this.head.angle);
            this.head.bounds = getRect(this.extents.head.width, this.extents.head.height, this.head.x, this.head.y, this.head.angle);
        } else {
            this.head = {};
        }
    }

    takeDamage(partName, amount, { playerIndex = 0, gameState = 'PLAYING', rng = Math.random } = {}) {
        const result = {
            damaged: false,
            partName,
            remainingHp: null,
            died: false,
            bloodSplatters: [],
            bloodPools: [],
            detachedLimbs: []
        };

        if (gameState === 'GAME_OVER' || this.isBeamingIn || this.isBeamingOut) return result;
        if (!this.isAlive && partName !== 'body' && partName !== 'head') return result;

        const partDataObj = this.getPartData(partName);
        if (!partDataObj || (partDataObj.attached !== undefined && !partDataObj.attached) || partDataObj.hp <= 0) {
            return result;
        }

        partDataObj.hp = Math.max(0, partDataObj.hp - amount);
        result.damaged = true;
        result.remainingHp = partDataObj.hp;

        const splatterX = this[partName] && this[partName].x !== undefined ? this[partName].x : this.body.x;
        const splatterY = this[partName] && this[partName].y !== undefined ? this[partName].y : this.body.y;

        if (partName !== 'shield') {
            result.bloodSplatters.push({ x: splatterX, y: splatterY });
            result.bloodPools.push({ x: splatterX, y: splatterY, radius: 2 + rng() * 3, isLimbLoss: false, isDeathExplosion: false, isTrail: false });
        }

        if (partDataObj.hp <= 0) {
            const newlyDetached = [];

            const addDetachedPart = (name, currentPosObj, imageKeyOverride = null) => {
                const extentKey = name.includes('Foot') ? 'foot' : name;
                newlyDetached.push({
                    name,
                    imageKey: imageKeyOverride || name,
                    extentKey,
                    currentPos: currentPosObj,
                    playerIndex
                });
                const pdo = this.getPartData(name);
                if (pdo && pdo.attached !== undefined) pdo.attached = false;
            };

            if (partName === 'leftHand' && this.leftHandData.attached) {
                this.leftHandData.attached = false;
                addDetachedPart('leftHand', this.leftHand);
                if (this.shield.bounds && this.shieldData.hp > 0) {
                    addDetachedPart('shield', this.shield);
                }
            } else if (partName === 'rightHand' && this.rightHandData.attached) {
                this.rightHandData.attached = false;
                addDetachedPart('rightHand', this.rightHand);
                if (this.axeShaft.bounds) addDetachedPart('axeShaft', this.axeShaft);
                if (this.axeHead.bounds) addDetachedPart('axeHead', this.axeHead);
            } else if (partName === 'leftLowerArm' && this.leftLowerArmData.attached) {
                this.leftLowerArmData.attached = false;
                addDetachedPart('leftLowerArm', this.leftLowerArm);
                if (this.leftHandData.attached) {
                    this.leftHandData.attached = false;
                    addDetachedPart('leftHand', this.leftHand);
                    if (this.shield.bounds && this.shieldData.hp > 0) addDetachedPart('shield', this.shield);
                }
            } else if (partName === 'rightLowerArm' && this.rightLowerArmData.attached) {
                this.rightLowerArmData.attached = false;
                addDetachedPart('rightLowerArm', this.rightLowerArm);
                if (this.rightHandData.attached) {
                    this.rightHandData.attached = false;
                    addDetachedPart('rightHand', this.rightHand);
                    if (this.axeShaft.bounds) addDetachedPart('axeShaft', this.axeShaft);
                    if (this.axeHead.bounds) addDetachedPart('axeHead', this.axeHead);
                }
            } else if (partName === 'leftUpperArm' && this.leftUpperArmData.attached) {
                this.leftUpperArmData.attached = false;
                addDetachedPart('leftUpperArm', this.leftUpperArm);
                if (this.leftLowerArmData.attached) {
                    this.leftLowerArmData.attached = false;
                    addDetachedPart('leftLowerArm', this.leftLowerArm);
                    if (this.leftHandData.attached) {
                        this.leftHandData.attached = false;
                        addDetachedPart('leftHand', this.leftHand);
                        if (this.shield.bounds && this.shieldData.hp > 0) addDetachedPart('shield', this.shield);
                    }
                }
            } else if (partName === 'rightUpperArm' && this.rightUpperArmData.attached) {
                this.rightUpperArmData.attached = false;
                addDetachedPart('rightUpperArm', this.rightUpperArm);
                if (this.rightLowerArmData.attached) {
                    this.rightLowerArmData.attached = false;
                    addDetachedPart('rightLowerArm', this.rightLowerArm);
                    if (this.rightHandData.attached) {
                        this.rightHandData.attached = false;
                        addDetachedPart('rightHand', this.rightHand);
                        if (this.axeShaft.bounds) addDetachedPart('axeShaft', this.axeShaft);
                        if (this.axeHead.bounds) addDetachedPart('axeHead', this.axeHead);
                    }
                }
            } else if (partName === 'shield') {
                if (this.shield.bounds) addDetachedPart('shield', this.shield);
            }

            if ((partName === 'head' || partName === 'body') && this.isAlive) {
                this.isAlive = false;
                result.died = true;
                result.bloodPools.push({ x: this.body.x, y: this.body.y, radius: 25, isLimbLoss: false, isDeathExplosion: true, isTrail: false });

                const allBodyPartsToDetach = [
                    { name: 'head', dataObj: this.headData, currentPos: this.head },
                    { name: 'leftUpperArm', dataObj: this.leftUpperArmData, currentPos: this.leftUpperArm },
                    { name: 'leftLowerArm', dataObj: this.leftLowerArmData, currentPos: this.leftLowerArm },
                    { name: 'leftHand', dataObj: this.leftHandData, currentPos: this.leftHand },
                    { name: 'rightUpperArm', dataObj: this.rightUpperArmData, currentPos: this.rightUpperArm },
                    { name: 'rightLowerArm', dataObj: this.rightLowerArmData, currentPos: this.rightLowerArm },
                    { name: 'rightHand', dataObj: this.rightHandData, currentPos: this.rightHand }
                ];

                for (const partInfo of allBodyPartsToDetach) {
                    if (partInfo.dataObj && partInfo.dataObj.attached && partInfo.currentPos && partInfo.currentPos.x !== undefined) {
                        partInfo.dataObj.attached = false;
                        addDetachedPart(partInfo.name, partInfo.currentPos, partInfo.name);
                    }
                }

                const footYOffsetFromBody = this.extents.body.height / 2 + this.extents.foot.height / 2;
                const leftFootX = this.body.x - (this.extents.body.width / 4) * Math.cos(this.body.rads);
                const leftFootY = this.body.y - (this.extents.body.width / 4) * Math.sin(this.body.rads) + footYOffsetFromBody;
                addDetachedPart('leftFoot', { x: leftFootX, y: leftFootY, rads: this.body.rads + (rng() - 0.5) * Math.PI / 3 }, 'leftFoot');

                const rightFootX = this.body.x + (this.extents.body.width / 4) * Math.cos(this.body.rads);
                const rightFootY = this.body.y + (this.extents.body.width / 4) * Math.sin(this.body.rads) + footYOffsetFromBody;
                addDetachedPart('rightFoot', { x: rightFootX, y: rightFootY, rads: this.body.rads + (rng() - 0.5) * Math.PI / 3 }, 'rightFoot');

                if (this.shield.bounds && this.shieldData.hp > 0) addDetachedPart('shield', this.shield);
                if (this.axeShaft.bounds) {
                    addDetachedPart('axeShaft', this.axeShaft);
                    if (this.axeHead.bounds) addDetachedPart('axeHead', this.axeHead);
                }
            }

            for (const info of newlyDetached) {
                if (info.currentPos && info.currentPos.x !== undefined) {
                    result.bloodPools.push({
                        x: info.currentPos.x + (rng() - 0.5) * 15,
                        y: info.currentPos.y + (rng() - 0.5) * 15,
                        radius: 4 + rng() * 5,
                        isLimbLoss: true,
                        isDeathExplosion: false,
                        isTrail: false
                    });
                    const extentToUse = this.extents[info.extentKey] || this.extents.body;
                    result.detachedLimbs.push({
                        x: info.currentPos.x + (rng() - 0.5) * 20,
                        y: info.currentPos.y + (rng() - 0.5) * 20,
                        rads: info.currentPos.rads + (rng() - 0.5) * (Math.PI / 2),
                        imageKey: info.imageKey,
                        playerIndex: info.playerIndex,
                        width: extentToUse ? extentToUse.width : 10,
                        height: extentToUse ? extentToUse.height : 10
                    });
                }
            }

            this.calculatePosition();
        }

        return result;
    }

    updateState(inputButtons, {
        presets = DEFAULT_PRESETS,
        walkAnimation = WALK_ANIMATION,
        constraintsEnabled = true,
        gameState = 'PLAYING',
        exitDoor = null,
        rng = Math.random
    } = {}) {
        const out = { moved: false, bloodPools: [] };
        if (!this.isAlive || gameState === 'GAME_OVER' || this.isBeamingIn || this.isBeamingOut) {
            return out;
        }

        const speedFactor = Math.max(0.3, this.getTotalHpPercent() / 100);
        const manualInputDetected =
            inputButtons.leftUpperArm !== 0 || inputButtons.leftLowerArm !== 0 || inputButtons.leftHand !== 0 ||
            inputButtons.rightUpperArm !== 0 || inputButtons.rightLowerArm !== 0 || inputButtons.rightHand !== 0;

        if (manualInputDetected && this.activePresetData) {
            this.activePresetData = null;
            this.currentActivePresetNumber = 0;
            this.framesWithNoSignificantPresetChange = 0;
        }

        if (inputButtons.button > 0) {
            if (this.activePresetData && this.currentActivePresetNumber !== inputButtons.button) {
                this.activePresetData = null;
                this.framesWithNoSignificantPresetChange = 0;
            }
            if (!this.activePresetData) {
                this.activePresetData = getPresetData(inputButtons.button, presets);
                if (this.activePresetData) {
                    this.currentActivePresetNumber = inputButtons.button;
                    this.framesWithNoSignificantPresetChange = 0;
                }
            }
        }

        if (this.activePresetData != null) {
            const speed = 5;
            let allLimbsReachedTarget = true;
            let totalAngleChange = 0;
            let haltedByConstraint = false;

            const limbAdjustments = [
                { limbData: this.leftHandData,      targetAngle: this.activePresetData[0], ext: this.extents.leftHand },
                { limbData: this.leftLowerArmData,  targetAngle: this.activePresetData[1], ext: this.extents.leftLowerArm },
                { limbData: this.leftUpperArmData,  targetAngle: this.activePresetData[2], ext: this.extents.leftUpperArm },
                { limbData: this.rightUpperArmData, targetAngle: this.activePresetData[4], ext: this.extents.rightUpperArm },
                { limbData: this.rightLowerArmData, targetAngle: this.activePresetData[5], ext: this.extents.rightLowerArm },
                { limbData: this.rightHandData,     targetAngle: this.activePresetData[6], ext: this.extents.rightHand }
            ];

            for (const adj of limbAdjustments) {
                if (adj.limbData.attached && !haltedByConstraint) {
                    const step = stepAngleToward(adj.limbData.angle, adj.targetAngle, speed);
                    let finalAngle = step.angle;
                    if (constraintsEnabled && adj.ext && adj.ext.limitA !== undefined && adj.ext.limitB !== undefined) {
                        finalAngle = clampAngleToLimits(step.angle, adj.ext.limitA, adj.ext.limitB);
                        if (Math.abs(normalizeAngle(finalAngle - step.angle)) > 0.01) {
                            haltedByConstraint = true;
                        }
                    }
                    adj.limbData.angle = finalAngle;
                    if (!step.reached) allLimbsReachedTarget = false;
                    totalAngleChange += Math.abs(step.actualChange);
                }
            }

            if (haltedByConstraint) {
                this.activePresetData = null;
                this.currentActivePresetNumber = 0;
                this.framesWithNoSignificantPresetChange = 0;
            } else {
                if (totalAngleChange < 0.5) this.framesWithNoSignificantPresetChange++;
                else this.framesWithNoSignificantPresetChange = 0;

                if (allLimbsReachedTarget || this.framesWithNoSignificantPresetChange >= 10) {
                    this.activePresetData = null;
                    this.currentActivePresetNumber = 0;
                    this.framesWithNoSignificantPresetChange = 0;
                }
            }
        } else {
            const angleChangeSpeed = 5;
            if (this.rightUpperArmData.attached) this.rightUpperArmData.angle = normalizeAngle(this.rightUpperArmData.angle + angleChangeSpeed * inputButtons.rightUpperArm);
            if (this.rightLowerArmData.attached) this.rightLowerArmData.angle = normalizeAngle(this.rightLowerArmData.angle + angleChangeSpeed * inputButtons.rightLowerArm);
            if (this.rightHandData.attached)     this.rightHandData.angle     = normalizeAngle(this.rightHandData.angle     + angleChangeSpeed * inputButtons.rightHand);
            if (this.leftUpperArmData.attached)  this.leftUpperArmData.angle  = normalizeAngle(this.leftUpperArmData.angle  + angleChangeSpeed * inputButtons.leftUpperArm);
            if (this.leftLowerArmData.attached)  this.leftLowerArmData.angle  = normalizeAngle(this.leftLowerArmData.angle  + angleChangeSpeed * inputButtons.leftLowerArm);
            if (this.leftHandData.attached)      this.leftHandData.angle      = normalizeAngle(this.leftHandData.angle      + angleChangeSpeed * inputButtons.leftHand);
        }

        if (!this.activePresetData && constraintsEnabled) {
            const partsToConstrain = [
                { data: this.rightUpperArmData, ext: this.extents.rightUpperArm },
                { data: this.rightLowerArmData, ext: this.extents.rightLowerArm },
                { data: this.rightHandData,     ext: this.extents.rightHand },
                { data: this.leftUpperArmData,  ext: this.extents.leftUpperArm },
                { data: this.leftLowerArmData,  ext: this.extents.leftLowerArm },
                { data: this.leftHandData,      ext: this.extents.leftHand }
            ];
            for (const item of partsToConstrain) {
                if (item.data.attached && item.ext && item.ext.limitA !== undefined && item.ext.limitB !== undefined) {
                    item.data.angle = clampAngleToLimits(item.data.angle, item.ext.limitA, item.ext.limitB);
                }
            }
        }

        this.bodyData.angle = normalizeAngle(this.bodyData.angle + 5 * inputButtons.body);

        let moved = false;
        if (inputButtons.move !== 0) {
            const dist = inputButtons.move * 10 * speedFactor;
            const moveRads = dtor(this.bodyData.angle);
            let newx = this.bodyData.x + dist * Math.sin(moveRads);
            let newy = this.bodyData.y - dist * Math.cos(moveRads);
            const halfW = this.extents.body.width / 2;
            const halfH = this.extents.body.height / 2;

            let canPassWallX = false;
            let canPassWallY = false;
            if (gameState === 'ESCAPE_PHASE' && exitDoor) {
                if (exitDoor.wall === 'top' && newy - halfH < WORLD_MIN_Y && newx + halfW > exitDoor.x && newx - halfW < exitDoor.x + exitDoor.width) canPassWallY = true;
                if (exitDoor.wall === 'bottom' && newy + halfH > WORLD_MAX_Y && newx + halfW > exitDoor.x && newx - halfW < exitDoor.x + exitDoor.width) canPassWallY = true;
                if (exitDoor.wall === 'left' && newx - halfW < WORLD_MIN_X && newy + halfH > exitDoor.y && newy - halfH < exitDoor.y + exitDoor.height) canPassWallX = true;
                if (exitDoor.wall === 'right' && newx + halfW > WORLD_MAX_X && newy + halfH > exitDoor.y && newy - halfH < exitDoor.y + exitDoor.height) canPassWallX = true;
            }

            if (!canPassWallX) {
                if (newx - halfW < WORLD_MIN_X) newx = WORLD_MIN_X + halfW;
                else if (newx + halfW > WORLD_MAX_X) newx = WORLD_MAX_X - halfW;
            }
            if (!canPassWallY) {
                if (newy - halfH < WORLD_MIN_Y) newy = WORLD_MIN_Y + halfH;
                else if (newy + halfH > WORLD_MAX_Y) newy = WORLD_MAX_Y - halfH;
            }

            if (Math.abs(this.bodyData.x - newx) > 0.01) { this.bodyData.x = newx; moved = true; }
            if (Math.abs(this.bodyData.y - newy) > 0.01) { this.bodyData.y = newy; moved = true; }
        }

        if (moved) {
            this.walkFrame = (this.walkFrame + 1) % walkAnimation.length;
            const currentHpPercent = this.getTotalHpPercent();
            if (this.isAlive && currentHpPercent < 75 && this.bloodTrailCooldown <= 0) {
                const dropChance = 0.2 + (0.5 * ((75 - Math.max(currentHpPercent, 10)) / 65));
                if (rng() < dropChance) {
                    out.bloodPools.push({
                        x: this.bodyData.x + (rng() - 0.5) * 10,
                        y: this.bodyData.y + (rng() - 0.5) * 10,
                        radius: 2,
                        isLimbLoss: false,
                        isDeathExplosion: false,
                        isTrail: true
                    });
                }
                this.bloodTrailCooldown = Math.max(1, Math.floor(1 + (currentHpPercent / 35)));
            }
        } else if (this.walkFrame !== 0 && this.walkFrame !== walkAnimation.length / 2) {
            this.walkFrame = (this.walkFrame + 1) % walkAnimation.length;
        }

        if (this.bloodTrailCooldown > 0) this.bloodTrailCooldown--;
        if (this.aiAvoidanceCooldown > 0) this.aiAvoidanceCooldown--;

        if (this.headData.attached) {
            this.headData.angle += this.headData.direction;
            if (this.headData.angle < -45 || this.headData.angle > 45) this.headData.direction *= -1;
            this.headData.angle = normalizeAngle(this.headData.angle);
        }

        this.calculatePosition();
        out.moved = moved;
        return out;
    }
}

// --- Escape Door & Arena Exit ---
export function createExitDoor(extents = createDefaultExtents(), rng = Math.random) {
    const doorLength = extents.body.width * EXIT_DOOR_WIDTH_FACTOR;
    const wallChoice = Math.floor(rng() * 4);
    switch (wallChoice) {
        case 0:
            return {
                wall: 'top',
                x: WORLD_MIN_X + rng() * (WORLD_MAX_X - WORLD_MIN_X - doorLength),
                y: WORLD_MIN_Y,
                width: doorLength,
                height: EXIT_DOOR_THICKNESS
            };
        case 1:
            return {
                wall: 'bottom',
                x: WORLD_MIN_X + rng() * (WORLD_MAX_X - WORLD_MIN_X - doorLength),
                y: WORLD_MAX_Y - EXIT_DOOR_THICKNESS,
                width: doorLength,
                height: EXIT_DOOR_THICKNESS
            };
        case 2:
            return {
                wall: 'left',
                x: WORLD_MIN_X,
                y: WORLD_MIN_Y + rng() * (WORLD_MAX_Y - WORLD_MIN_Y - doorLength),
                width: EXIT_DOOR_THICKNESS,
                height: doorLength
            };
        default:
            return {
                wall: 'right',
                x: WORLD_MAX_X - EXIT_DOOR_THICKNESS,
                y: WORLD_MIN_Y + rng() * (WORLD_MAX_Y - WORLD_MIN_Y - doorLength),
                width: EXIT_DOOR_THICKNESS,
                height: doorLength
            };
    }
}

/**
 * Checks whether a fighter has stepped across the open exit door during ESCAPE_PHASE.
 * Uses open-ended outer half-plane checks so fast steps cannot tunnel past the exit trigger.
 */
export function checkPlayerExit(player, exitDoor, gameState) {
    if (!exitDoor || !player || !player.isAlive || gameState !== 'ESCAPE_PHASE' || player.isBeamingOut) {
        return false;
    }
    const px = player.bodyData.x;
    const py = player.bodyData.y;
    if (exitDoor.wall === 'top') {
        return py <= WORLD_MIN_Y && px >= exitDoor.x && px <= exitDoor.x + exitDoor.width;
    }
    if (exitDoor.wall === 'bottom') {
        return py >= WORLD_MAX_Y && px >= exitDoor.x && px <= exitDoor.x + exitDoor.width;
    }
    if (exitDoor.wall === 'left') {
        return px <= WORLD_MIN_X && py >= exitDoor.y && py <= exitDoor.y + exitDoor.height;
    }
    if (exitDoor.wall === 'right') {
        return px >= WORLD_MAX_X && py >= exitDoor.y && py <= exitDoor.y + exitDoor.height;
    }
    return false;
}

// --- AI Behavior Controller ---
export function computeAIButtons(aiPlayer, allPlayers, {
    allAiEnabled = true,
    isAiAntagonistic = false,
    gameState = 'PLAYING',
    exitDoor = null,
    rng = Math.random
} = {}) {
    if (!allAiEnabled || !aiPlayer || !aiPlayer.isAlive || gameState === 'GAME_OVER') {
        Object.keys(aiPlayer.aiButtons).forEach(k => { aiPlayer.aiButtons[k] = 0; });
        aiPlayer.aiMode = 'idle';
        aiPlayer.aiTarget = null;
        return aiPlayer.aiButtons;
    }

    const aiButtons = aiPlayer.aiButtons;
    Object.keys(aiButtons).forEach(k => { aiButtons[k] = 0; });

    // Escape Phase Override
    if (gameState === 'ESCAPE_PHASE' && exitDoor) {
        aiPlayer.aiMode = 'escaping';
        aiPlayer.aiTarget = null;
        let doorCenterX, doorCenterY;
        if (exitDoor.wall === 'top') { doorCenterX = exitDoor.x + exitDoor.width / 2; doorCenterY = WORLD_MIN_Y - EXIT_DOOR_THICKNESS; }
        else if (exitDoor.wall === 'bottom') { doorCenterX = exitDoor.x + exitDoor.width / 2; doorCenterY = WORLD_MAX_Y + EXIT_DOOR_THICKNESS; }
        else if (exitDoor.wall === 'left') { doorCenterX = WORLD_MIN_X - EXIT_DOOR_THICKNESS; doorCenterY = exitDoor.y + exitDoor.height / 2; }
        else { doorCenterX = WORLD_MAX_X + EXIT_DOOR_THICKNESS; doorCenterY = exitDoor.y + exitDoor.height / 2; }

        const angleToExit = Math.atan2(doorCenterY - aiPlayer.bodyData.y, doorCenterX - aiPlayer.bodyData.x);
        const targetBodyAngleToExit = (rtod(angleToExit) + 90 + 360) % 360;
        const angleDiffToExit = normalizeAngle(targetBodyAngleToExit - aiPlayer.bodyData.angle);

        aiButtons.body = Math.abs(angleDiffToExit) > 10 ? Math.sign(angleDiffToExit) : 0;
        aiButtons.move = 1;
        return aiButtons;
    }

    // Active Friendly-AI Separation Avoidance
    if (aiPlayer.aiAvoidanceCooldown > 0) {
        const avoidanceTargetX = aiPlayer.bodyData.x + aiPlayer.avoidanceVector.x * 100;
        const avoidanceTargetY = aiPlayer.bodyData.y + aiPlayer.avoidanceVector.y * 100;
        const angleToAvoid = Math.atan2(avoidanceTargetY - aiPlayer.bodyData.y, avoidanceTargetX - aiPlayer.bodyData.x);
        const targetBodyAngleDegAvoid = (rtod(angleToAvoid) + 90 + 360) % 360;
        const angleDiffAvoid = normalizeAngle(targetBodyAngleDegAvoid - aiPlayer.bodyData.angle);

        if (Math.abs(angleDiffAvoid) > 10) aiButtons.body = Math.sign(angleDiffAvoid);
        aiButtons.move = 1;
        return aiButtons;
    }

    const profile = getAiDifficultyProfile(aiPlayer.difficulty || aiPlayer.aiDifficulty);

    // Target Acquisition
    if (!aiPlayer.aiTarget || !aiPlayer.aiTarget.isAlive || rng() < profile.retargetChance) {
        const potentialTargets = allPlayers.filter(p => p !== aiPlayer && p.isAlive);
        if (isAiAntagonistic) {
            if (potentialTargets.length > 0) {
                potentialTargets.sort((a, b) => a.getTotalHpPercent() - b.getTotalHpPercent());
                const poolSize = Math.min(potentialTargets.length, Math.max(1, Math.ceil(potentialTargets.length / 2)));
                aiPlayer.aiTarget = potentialTargets[Math.floor(rng() * poolSize)];
            } else {
                aiPlayer.aiTarget = null;
            }
        } else {
            aiPlayer.aiTarget = allPlayers.find(p => !p.isAi && p.isAlive) || null;
        }
    }

    if (!aiPlayer.aiTarget) {
        aiPlayer.aiMode = 'idle';
        return aiButtons;
    }

    const currentTarget = aiPlayer.aiTarget;
    if (!isAiAntagonistic && currentTarget.isAi) {
        aiPlayer.aiMode = 'idle';
        return aiButtons;
    }

    // Friendly separation check in Collaborative mode
    if (!isAiAntagonistic) {
        for (const otherPlayer of allPlayers) {
            if (otherPlayer !== aiPlayer && otherPlayer.isAi && otherPlayer.isAlive) {
                const distToFriendly = Math.hypot(otherPlayer.bodyData.x - aiPlayer.bodyData.x, otherPlayer.bodyData.y - aiPlayer.bodyData.y);
                if (distToFriendly < AI_MIN_SEPARATION_DISTANCE) {
                    const angleFromFriendly = Math.atan2(aiPlayer.bodyData.y - otherPlayer.bodyData.y, aiPlayer.bodyData.x - otherPlayer.bodyData.x);
                    const avoidAngleDeg = (rtod(angleFromFriendly) + 90 + 360) % 360;
                    const angleDiffAvoid = normalizeAngle(avoidAngleDeg - aiPlayer.bodyData.angle);

                    aiButtons.body = Math.abs(angleDiffAvoid) > 15 ? Math.sign(angleDiffAvoid) : 0;
                    aiButtons.move = 1;
                    aiPlayer.avoidanceVector = { x: Math.cos(angleFromFriendly), y: Math.sin(angleFromFriendly) };
                    aiPlayer.aiAvoidanceCooldown = AI_AVOIDANCE_COOLDOWN_FRAMES;
                    return aiButtons;
                }
            }
        }
    }

    const distToTarget = Math.hypot(currentTarget.bodyData.x - aiPlayer.bodyData.x, currentTarget.bodyData.y - aiPlayer.bodyData.y);
    const angleToTarget = Math.atan2(currentTarget.bodyData.y - aiPlayer.bodyData.y, currentTarget.bodyData.x - aiPlayer.bodyData.x);
    const targetBodyAngleDeg = (rtod(angleToTarget) + 90 + 360) % 360;

    const hpPercent = aiPlayer.getTotalHpPercent() / 100;
    const hasAxe = aiPlayer.rightHandData.attached;
    const hasShield = aiPlayer.leftHandData.attached && aiPlayer.shieldData.hp > 0;

    // Active Shield Defense: raise and angle the left shield arm toward nearby incoming opponents
    if (hasShield && distToTarget < profile.shieldEngageDist) {
        const threatX = (currentTarget.rightHandData.attached && currentTarget.axeHead && currentTarget.axeHead.x !== undefined)
            ? currentTarget.axeHead.x
            : currentTarget.bodyData.x;
        const threatY = (currentTarget.rightHandData.attached && currentTarget.axeHead && currentTarget.axeHead.y !== undefined)
            ? currentTarget.axeHead.y
            : currentTarget.bodyData.y;
        const threatAngleAbsDeg = rtod(Math.atan2(threatY - aiPlayer.bodyData.y, threatX - aiPlayer.bodyData.x));
        const forwardAbsDeg = aiPlayer.bodyData.angle - 90;
        const relThreat = normalizeAngle(threatAngleAbsDeg - forwardAbsDeg);

        // Aim upper arm forward-left, forearm across torso, and shield face directly toward threat
        const desiredLua = clampAngleToLimits(
            -110 + Math.max(-30, Math.min(20, relThreat * 0.5)),
            aiPlayer.extents.leftUpperArm.limitA,
            aiPlayer.extents.leftUpperArm.limitB
        );
        const desiredLla = clampAngleToLimits(
            62 + Math.max(-30, Math.min(26, relThreat * 0.4)),
            aiPlayer.extents.leftLowerArm.limitA,
            aiPlayer.extents.leftLowerArm.limitB
        );
        const currentLlaAbs = aiPlayer.bodyData.angle + aiPlayer.leftUpperArmData.angle + aiPlayer.leftLowerArmData.angle;
        const desiredLh = clampAngleToLimits(
            normalizeAngle(threatAngleAbsDeg - currentLlaAbs),
            aiPlayer.extents.leftHand.limitA,
            aiPlayer.extents.leftHand.limitB
        );

        const dLua = normalizeAngle(desiredLua - aiPlayer.leftUpperArmData.angle);
        const dLla = normalizeAngle(desiredLla - aiPlayer.leftLowerArmData.angle);
        const dLh = normalizeAngle(desiredLh - aiPlayer.leftHandData.angle);

        if (Math.abs(dLua) > profile.shieldDeadzone) aiButtons.leftUpperArm = Math.sign(dLua);
        if (Math.abs(dLla) > profile.shieldDeadzone) aiButtons.leftLowerArm = Math.sign(dLla);
        if (Math.abs(dLh) > profile.shieldDeadzone) aiButtons.leftHand = Math.sign(dLh);
    }

    if (hpPercent > profile.fleeHpThreshold && hasAxe) {
        aiPlayer.aiMode = 'attacking';
        const angleDiff = normalizeAngle(targetBodyAngleDeg - aiPlayer.bodyData.angle);
        if (Math.abs(angleDiff) > profile.facingTolerance) {
            aiButtons.body = Math.sign(angleDiff);
            if (profile.moveWhileSwinging && distToTarget > 125) {
                aiButtons.move = 1;
            }
        } else {
            aiButtons.body = 0;
            if (distToTarget > 120) {
                aiButtons.move = 1;
            } else if (distToTarget < 80 && distToTarget > 10) {
                aiButtons.move = -1;
            } else {
                aiButtons.move = 0;
            }

            if (distToTarget <= (profile.moveWhileSwinging ? 140 : 120) && distToTarget >= 70) {
                aiPlayer.aiAttackFrame = (aiPlayer.aiAttackFrame + 1) % profile.attackCycleFrames;
                if (aiPlayer.aiAttackFrame < profile.windupFrames) {
                    aiButtons.rightUpperArm = 1;
                    aiButtons.rightLowerArm = 1;
                    if (profile.moveWhileSwinging) aiButtons.rightHand = 1;
                } else if (aiPlayer.aiAttackFrame < profile.strikeFrames) {
                    aiButtons.rightUpperArm = -1;
                    aiButtons.rightLowerArm = -1;
                    aiButtons.rightHand = -1;
                }
            }
        }
    } else {
        aiPlayer.aiMode = 'fleeing';
        const fleeAngleDeg = normalizeAngle(targetBodyAngleDeg + 180);
        const angleDiff = normalizeAngle(fleeAngleDeg - aiPlayer.bodyData.angle);
        if (Math.abs(angleDiff) > profile.facingTolerance) aiButtons.body = Math.sign(angleDiff);
        aiButtons.move = 1;
    }

    return aiButtons;
}

// --- Fighter Body-to-Body Separation ---
export function resolveFighterBodyCollisions(players, {
    gameState = 'PLAYING',
    exitDoor = null,
    iterations = 2
} = {}) {
    let separatedCount = 0;
    if (!players || players.length < 2) return separatedCount;

    for (let iter = 0; iter < iterations; iter++) {
        for (let i = 0; i < players.length; i++) {
            const p1 = players[i];
            if (!p1 || !p1.isAlive || !p1.bodyData.attached || p1.isBeamingIn || p1.isBeamingOut) continue;
            const r1 = (p1.extents?.body?.width || 54) * FIGHTER_BODY_RADIUS_FACTOR;

            for (let j = i + 1; j < players.length; j++) {
                const p2 = players[j];
                if (!p2 || !p2.isAlive || !p2.bodyData.attached || p2.isBeamingIn || p2.isBeamingOut) continue;
                const r2 = (p2.extents?.body?.width || 54) * FIGHTER_BODY_RADIUS_FACTOR;

                const minDist = r1 + r2;
                const dx = p2.bodyData.x - p1.bodyData.x;
                const dy = p2.bodyData.y - p1.bodyData.y;
                const dist = Math.hypot(dx, dy);

                if (dist < minDist) {
                    const overlap = minDist - dist;
                    let nx, ny;
                    if (dist > 0.001) {
                        nx = dx / dist;
                        ny = dy / dist;
                    } else {
                        const fallbackAngle = ((i * 7 + j * 13) % 8) * (Math.PI / 4);
                        nx = Math.cos(fallbackAngle);
                        ny = Math.sin(fallbackAngle);
                    }

                    const push = overlap * 0.5;
                    p1.bodyData.x -= nx * push;
                    p1.bodyData.y -= ny * push;
                    p2.bodyData.x += nx * push;
                    p2.bodyData.y += ny * push;

                    for (const p of [p1, p2]) {
                        const halfW = p.extents.body.width / 2;
                        const halfH = p.extents.body.height / 2;
                        const allowEscape = gameState === 'ESCAPE_PHASE' && exitDoor;
                        if (!allowEscape || exitDoor.wall !== 'left') {
                            if (p.bodyData.x - halfW < WORLD_MIN_X) p.bodyData.x = WORLD_MIN_X + halfW;
                        }
                        if (!allowEscape || exitDoor.wall !== 'right') {
                            if (p.bodyData.x + halfW > WORLD_MAX_X) p.bodyData.x = WORLD_MAX_X - halfW;
                        }
                        if (!allowEscape || exitDoor.wall !== 'top') {
                            if (p.bodyData.y - halfH < WORLD_MIN_Y) p.bodyData.y = WORLD_MIN_Y + halfH;
                        }
                        if (!allowEscape || exitDoor.wall !== 'bottom') {
                            if (p.bodyData.y + halfH > WORLD_MAX_Y) p.bodyData.y = WORLD_MAX_Y - halfH;
                        }
                        p.calculatePosition();
                    }
                    separatedCount++;
                }
            }
        }
    }

    return separatedCount;
}

// --- Combat Resolution & Win Condition ---
export function resolveCombatFrame(players, {
    gameState = 'PLAYING',
    axeDamage = AXE_DAMAGE,
    cooldownFrames = AXE_HIT_COOLDOWN_FRAMES,
    rng = Math.random
} = {}) {
    const events = {
        sparkles: [],
        bloodSplatters: [],
        bloodPools: [],
        detachedLimbs: [],
        hits: [],
        deaths: []
    };

    if (gameState === 'GAME_OVER') return events;

    const partsToHit = ['head', 'body', 'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightUpperArm', 'rightLowerArm', 'rightHand'];

    for (let i = 0; i < players.length; i++) {
        const attacker = players[i];
        for (let j = 0; j < players.length; j++) {
            if (i === j) continue;
            const defender = players[j];

            if (!attacker.isAlive || attacker.isBeamingIn || attacker.isBeamingOut ||
                !defender.isAlive || defender.isBeamingIn || defender.isBeamingOut ||
                attacker.axeHitCooldown > 0) {
                continue;
            }

            if (attacker.rightHandData.attached && attacker.axeHead.bounds) {
                let shieldBlocked = false;
                if (defender.leftHandData.attached && defender.shieldData.hp > 0 && defender.shield.bounds) {
                    if (checkPolygonCollision(attacker.axeHead.bounds, defender.shield.bounds)) {
                        shieldBlocked = true;
                        const dmgRes = defender.takeDamage('shield', axeDamage / 2, { playerIndex: j, gameState, rng });
                        events.detachedLimbs.push(...dmgRes.detachedLimbs);
                        events.bloodPools.push(...dmgRes.bloodPools);
                        events.sparkles.push({
                            x: (attacker.axeHead.x + defender.shield.x) / 2,
                            y: (attacker.axeHead.y + defender.shield.y) / 2
                        });
                        events.hits.push({ attackerIndex: i, defenderIndex: j, part: 'shield', blocked: true });
                        attacker.axeHitCooldown = cooldownFrames;
                    }
                }

                if (!shieldBlocked) {
                    for (const partName of partsToHit) {
                        const defenderPartData = defender.getPartData(partName);
                        if (defenderPartData && (defenderPartData.attached === undefined || defenderPartData.attached) && defender[partName] && defender[partName].bounds) {
                            if (checkPolygonCollision(attacker.axeHead.bounds, defender[partName].bounds)) {
                                const dmgRes = defender.takeDamage(partName, axeDamage, { playerIndex: j, gameState, rng });
                                events.bloodSplatters.push(...dmgRes.bloodSplatters);
                                events.bloodPools.push(...dmgRes.bloodPools);
                                events.detachedLimbs.push(...dmgRes.detachedLimbs);
                                events.hits.push({ attackerIndex: i, defenderIndex: j, part: partName, blocked: false });
                                if (dmgRes.died) events.deaths.push(j);
                                attacker.axeHitCooldown = cooldownFrames;
                                break;
                            }
                        }
                    }
                }

                if (defender.rightHandData.attached && defender.axeHead.bounds &&
                    checkPolygonCollision(attacker.axeHead.bounds, defender.axeHead.bounds)) {
                    events.sparkles.push({
                        x: (attacker.axeHead.x + defender.axeHead.x) / 2,
                        y: (attacker.axeHead.y + defender.axeHead.y) / 2
                    });
                    attacker.axeHitCooldown = cooldownFrames;
                    defender.axeHitCooldown = cooldownFrames;
                }
            }

            if (attacker.leftHandData.attached && attacker.shieldData.hp > 0 && attacker.shield.bounds &&
                defender.leftHandData.attached && defender.shieldData.hp > 0 && defender.shield.bounds) {
                if (checkPolygonCollision(attacker.shield.bounds, defender.shield.bounds)) {
                    events.sparkles.push({
                        x: (attacker.shield.x + defender.shield.x) / 2,
                        y: (attacker.shield.y + defender.shield.y) / 2
                    });
                }
            }
        }
    }

    return events;
}

export function checkWinCondition(players, gameState) {
    if (gameState === 'GAME_OVER') return { isOver: false, winnerIndex: null, reason: null };
    const living = players.filter(p => p.isAlive);
    if (players.length > 1 && living.length === 1) {
        return { isOver: true, winnerIndex: players.indexOf(living[0]), reason: 'KO' };
    }
    if (living.length === 0 && gameState !== 'ESCAPE_PHASE') {
        return { isOver: true, winnerIndex: null, reason: 'All Eliminated' };
    }
    return { isOver: false, winnerIndex: null, reason: null };
}

export function createMatchPlayers(numAiOpponents = 1, extents = createDefaultExtents(), {
    now = 0,
    rng = Math.random,
    skipBeamIn = false,
    aiDifficulty = 'normal'
} = {}) {
    const players = [];
    const totalPlayers = 1 + Math.max(0, Math.min(7, numAiOpponents));
    const worldCenterX = (WORLD_MIN_X + WORLD_MAX_X) / 2;
    const worldCenterY = (WORLD_MIN_Y + WORLD_MAX_Y) / 2;
    const angleStep = (2 * Math.PI) / totalPlayers;
    const randomAngleOffsetBase = rng() * Math.PI * 2;

    for (let i = 0; i < totalPlayers; i++) {
        const currentAngle = randomAngleOffsetBase + i * angleStep;
        const startX = worldCenterX + PLAYER_START_RADIUS * Math.cos(currentAngle + Math.PI / 2);
        const startY = worldCenterY + PLAYER_START_RADIUS * Math.sin(currentAngle + Math.PI / 2);
        const bodyAngle = rtod(currentAngle + Math.PI / 2) - 90;
        const isAi = i > 0;
        const id = isAi ? `aiPlayer${i - 1}` : 'player0_human';
        players.push(new Player(startX, startY, bodyAngle, id, extents, { isAi, difficulty: aiDifficulty, now, skipBeamIn }));
    }
    return players;
}

export function createSimulationState({
    numAiOpponents = 1,
    isAiAntagonistic = false,
    allAiEnabled = true,
    constraintsEnabled = true,
    aiDifficulty = 'normal',
    now = 0,
    rng = Math.random,
    skipBeamIn = false
} = {}) {
    const extents = createDefaultExtents();
    const presets = DEFAULT_PRESETS.map(p => [...p]);
    const players = createMatchPlayers(numAiOpponents, extents, { now, rng, skipBeamIn, aiDifficulty });
    return {
        extents,
        presets,
        players,
        activePlayerIndex: 0,
        gameState: 'PLAYING',
        gameTimer: GAME_DURATION_SECONDS,
        exitDoor: null,
        winnerIndex: null,
        winReason: null,
        numAiOpponents,
        allAiEnabled,
        isAiAntagonistic,
        constraintsEnabled,
        aiDifficulty
    };
}

export function enterEscapePhaseState(sim, rng = Math.random) {
    if (sim.gameState !== 'PLAYING') return false;
    sim.gameState = 'ESCAPE_PHASE';
    sim.exitDoor = createExitDoor(sim.extents, rng);
    return true;
}

export function stepSimulation(sim, humanButtons, now, rng = Math.random) {
    const frameEvents = {
        sparkles: [],
        bloodSplatters: [],
        bloodPools: [],
        detachedLimbs: [],
        hits: [],
        deaths: [],
        escapedPlayerIndex: null,
        gameEnded: false
    };

    for (const p of sim.players) {
        p.updateBeamState(now);
        p.pruneEffects(now);
    }

    // Update human fighter(s)
    const controlled = sim.players[sim.activePlayerIndex];
    if (controlled && !controlled.isAi && controlled.isAlive && !controlled.isBeamingOut && !controlled.isBeamingIn) {
        const moveOut = controlled.updateState(humanButtons, {
            presets: sim.presets,
            walkAnimation: WALK_ANIMATION,
            constraintsEnabled: sim.constraintsEnabled,
            gameState: sim.gameState,
            exitDoor: sim.exitDoor,
            rng
        });
        frameEvents.bloodPools.push(...moveOut.bloodPools);
    }

    // Update AI fighters
    for (const currentPlayer of sim.players) {
        if (currentPlayer.isAi && currentPlayer.isAlive && !currentPlayer.isBeamingOut && !currentPlayer.isBeamingIn) {
            const btns = sim.allAiEnabled
                ? computeAIButtons(currentPlayer, sim.players, {
                    allAiEnabled: sim.allAiEnabled,
                    isAiAntagonistic: sim.isAiAntagonistic,
                    gameState: sim.gameState,
                    exitDoor: sim.exitDoor,
                    rng
                })
                : createButtons();
            const moveOut = currentPlayer.updateState(btns, {
                presets: sim.presets,
                walkAnimation: WALK_ANIMATION,
                constraintsEnabled: sim.constraintsEnabled,
                gameState: sim.gameState,
                exitDoor: sim.exitDoor,
                rng
            });
            frameEvents.bloodPools.push(...moveOut.bloodPools);
        }
    }

    // Fighter-to-fighter torso collision separation
    resolveFighterBodyCollisions(sim.players, {
        gameState: sim.gameState,
        exitDoor: sim.exitDoor
    });

    // Combat collision resolution
    const combatEvents = resolveCombatFrame(sim.players, { gameState: sim.gameState, rng });
    frameEvents.sparkles.push(...combatEvents.sparkles);
    frameEvents.bloodSplatters.push(...combatEvents.bloodSplatters);
    frameEvents.bloodPools.push(...combatEvents.bloodPools);
    frameEvents.detachedLimbs.push(...combatEvents.detachedLimbs);
    frameEvents.hits.push(...combatEvents.hits);
    frameEvents.deaths.push(...combatEvents.deaths);

    if (combatEvents.deaths.length > 0) {
        const winCheck = checkWinCondition(sim.players, sim.gameState);
        if (winCheck.isOver) {
            sim.gameState = 'GAME_OVER';
            sim.winnerIndex = winCheck.winnerIndex;
            sim.winReason = winCheck.reason;
            frameEvents.gameEnded = true;
        }
    }

    // Escape phase check
    if (sim.gameState === 'ESCAPE_PHASE' && sim.exitDoor) {
        sim.players.forEach((player, index) => {
            if (player.isAlive && !player.isBeamingOut && checkPlayerExit(player, sim.exitDoor, sim.gameState)) {
                player.isBeamingOut = true;
                player.beamOutStartTime = now;
                player.activeEffects = [];
                if (sim.gameState !== 'GAME_OVER') {
                    sim.gameState = 'GAME_OVER';
                    sim.winnerIndex = index;
                    sim.winReason = 'Escape';
                    frameEvents.escapedPlayerIndex = index;
                    frameEvents.gameEnded = true;
                }
            }
        });
    }

    // Decrement weapon hit cooldowns
    if (sim.gameState !== 'GAME_OVER') {
        for (const p of sim.players) {
            if (p.axeHitCooldown > 0) p.axeHitCooldown--;
        }
    }

    return frameEvents;
}
