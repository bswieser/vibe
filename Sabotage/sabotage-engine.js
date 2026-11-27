/**
 * @file sabotage-engine.js
 * @description Pure, DOM-independent simulation engine for Vector Sabotage.
 */

export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 600;
export const GROUND_LINE_THICKNESS = 10;
export const GROUND_SURFACE_Y = CANVAS_HEIGHT - GROUND_LINE_THICKNESS;

export const TURRET_ROTATION_SPEED = 0.05;
export const BULLET_SPEED = 7;
export const FIRE_RATE_FRAMES = 9; // ~150ms at 60 FPS
export const PARATROOPER_FALL_SPEED = 1;
export const PARATROOPER_DRIFT_SPEED = 0.2;
export const PARATROOPER_RUN_SPEED = 0.35;
export const BOMB_FALL_SPEED = 4;
export const HELICOPTER_SPEED = 1.5;
export const PLANE_SPEED = 2.5;

export const FIRE_COST = 1;
export const PARATROOPER_SCORE = 10;
export const HELICOPTER_SCORE = 25;
export const PLANE_SCORE = 50;
export const BOMB_SCORE = 5;
export const MAX_LANDED_SIDE_TROOPERS = 5;

export const GAME_OVER_ANIMATION_FRAMES = 180; // 3 seconds at 60 FPS
export const WAVE_NOTICE_FRAMES = 120; // 2 seconds at 60 FPS

export const COLORS = Object.freeze({
    PLAYER: '#00ffff',
    BULLET: '#ffffff',
    HELICOPTER: '#00cc00',
    PARATROOPER: '#ffff00',
    PARACHUTE: '#cccccc',
    PLANE: '#ff8800',
    BOMB: '#ff4444',
    GROUND: '#008800',
    BLOOD: '#ff0000',
    EXPLOSION: ['#FFA500', '#FF8C00', '#FFD700', '#FF6347', '#FF4500', '#FF0000'],
    SPLAT: ['#8B4513', '#A0522D', '#D2691E', '#CD853F'],
    FALLING_SPLAT: ['#B22222', '#DC143C', '#FF0000', '#CD5C5C'],
    POW: ['#FFFFFF', '#FFFF00', '#FFD700'],
    JET_TRAIL: 'rgba(200, 200, 255, 0.5)',
    MUSHROOM_CLOUD: ['#FFDEAD', '#F5DEB3', '#DEB887', '#D2B48C', '#BC8F8F', '#A0522D', '#8B4513'],
    TURRET_FLAME: ['rgba(255,0,0,0.6)', 'rgba(255,100,0,0.7)', 'rgba(255,165,0,0.6)', 'rgba(255,220,0,0.5)']
});

export const DEBUG_POSE_KEYS = Object.freeze([
    'default',
    'falling_parachute_0',
    'falling_parachute_1',
    'falling_no_parachute',
    'running_0',
    'running_1',
    'attacking_idle',
    'attacking_punch',
    'attacking_kick'
]);

export function createDefaultParatrooperPoses() {
    return {
        default: {
            torsoLean: 0,
            arm1: { angle: 0.63, bend: 0.5 },
            arm2: { angle: -0.63, bend: 0.5 },
            leg1: { angle: 1.87, bend: -0.2 },
            leg2: { angle: 1.27, bend: -0.2 }
        },
        falling_parachute_0: {
            torsoLean: -0.06,
            arm1: { angle: 0.128407346410207, bend: -0.56 },
            arm2: { angle: -3.14159265358979, bend: 0.3 },
            leg1: { angle: 1.88840734641021, bend: -0.19 },
            leg2: { angle: 1.37, bend: 0.1 }
        },
        falling_parachute_1: {
            torsoLean: 0.11,
            arm1: { angle: 0.258407346410207, bend: -0.91 },
            arm2: { angle: -3.13159265358979, bend: 0.52 },
            leg1: { angle: 0.918407346410207, bend: 0.31 },
            leg2: { angle: 2.18840734641021, bend: -0.36 }
        },
        falling_no_parachute: {
            torsoLean: -0.92,
            arm1: { angle: 3.13840734641021, bend: 0.71 },
            arm2: { angle: 0.148407346410207, bend: -0.77 },
            leg1: { angle: 3.13840734641021, bend: 1.09 },
            leg2: { angle: 2.10840734641021, bend: 0.9 }
        },
        running_0: {
            torsoLean: -0.18,
            arm1: { angle: 2.69840734641021, bend: -0.33 },
            arm2: { angle: 0.698407346410207, bend: -1.42 },
            leg1: { angle: -0.121592653589793, bend: 1.05 },
            leg2: { angle: 1.68840734641021, bend: 0.49 }
        },
        running_1: {
            torsoLean: -0.14,
            arm1: { angle: 0.638407346410207, bend: -0.22 },
            arm2: { angle: 2.47840734641021, bend: -0.46 },
            leg1: { angle: 2.08840734641021, bend: 0.39 },
            leg2: { angle: 0.838407346410207, bend: 0.7 }
        },
        attacking_idle: {
            torsoLean: -0.05,
            arm1: { angle: 0.708407346410207, bend: 1 },
            arm2: { angle: 2.53840734641021, bend: -0.73 },
            leg1: { angle: 2.03840734641021, bend: -0.27 },
            leg2: { angle: 0.888407346410207, bend: 0.68 }
        },
        attacking_punch: {
            torsoLean: -0.36,
            arm1: { angle: 0, bend: 0.01 },
            arm2: { angle: 2.34840734641021, bend: 0.27 },
            leg1: { angle: 1.92840734641021, bend: -0.02 },
            leg2: { angle: 0.558407346410207, bend: 1 }
        },
        attacking_kick: {
            torsoLean: 0.25,
            arm1: { angle: 2.25840734641021, bend: -0.69 },
            arm2: { angle: 0.108407346410207, bend: -0.7 },
            leg1: { angle: -0.221592653589793, bend: -0.08 },
            leg2: { angle: 1.91840734641021, bend: 1.01 }
        }
    };
}

export function createDefaultHelicopterShapeData() {
    return {
        mainRotorAngle: 0,
        tailRotorAngle: 0,
        parts: [
            { type: 'polygon', id: 'fuselage', x: 0, y: 0, points: [{ x: -45, y: 0 }, { x: -35, y: -8 }, { x: 30, y: -10 }, { x: 48, y: -3 }, { x: 48, y: 3 }, { x: 30, y: 10 }, { x: -35, y: 8 }], color: COLORS.HELICOPTER },
            { type: 'polygon', id: 'cockpitGlass', x: 0, y: 0, points: [{ x: 25, y: -9 }, { x: 45, y: -3 }, { x: 45, y: 0 }, { x: 30, y: 0 }, { x: 22, y: -4 }], color: '#ADD8E6' },
            { type: 'ellipse', id: 'engineHousing1', x: 0, y: -12, rx: 10, ry: 6, color: '#556B2F' },
            { type: 'ellipse', id: 'engineHousing2', x: -15, y: -11, rx: 8, ry: 5, color: '#556B2F' },
            { type: 'polygon', id: 'tailBoom', x: 0, y: 0, points: [{ x: -45, y: 0 }, { x: -75, y: -2 }, { x: -80, y: -8 }, { x: -82, y: -7 }, { x: -75, y: 2 }, { x: -45, y: 4 }], color: COLORS.HELICOPTER },
            { type: 'polygon', id: 'tailFinVertical', x: 0, y: 0, points: [{ x: -80, y: -8 }, { x: -85, y: -15 }, { x: -78, y: -7 }], color: COLORS.HELICOPTER },
            { type: 'ellipse', id: 'tailRotorHousing', x: -81, y: -11, rx: 6, ry: 6, color: '#A0A0A0' },
            { type: 'line', id: 'tailRotorBlade1', x1: -10, y1: 0, x2: 10, y2: 0, parentX: -81, parentY: -11, rotationGroup: 'tailRotor', color: '#333333', lineWidth: 3 },
            { type: 'line', id: 'tailRotorBlade2', x1: 0, y1: -10, x2: 0, y2: 10, parentX: -81, parentY: -11, rotationGroup: 'tailRotor', color: '#333333', lineWidth: 3 },
            { type: 'ellipse', id: 'mainRotorHub', x: -5, y: -15, rx: 6, ry: 6, color: '#404040' },
            { type: 'line', id: 'mainRotorBlade1', x1: -40, y1: 0, x2: 40, y2: 0, parentX: -5, parentY: -15, rotationGroup: 'mainRotor', color: '#333333', lineWidth: 5 },
            { type: 'line', id: 'mainRotorBlade2', x1: 0, y1: -40, x2: 0, y2: 40, parentX: -5, parentY: -15, rotationGroup: 'mainRotor', color: '#333333', lineWidth: 5 },
            { type: 'line', id: 'mainRotorBlade3', x1: -28, y1: -28, x2: 28, y2: 28, parentX: -5, parentY: -15, rotationGroup: 'mainRotor', color: '#333333', lineWidth: 5 },
            { type: 'line', id: 'mainRotorBlade4', x1: -28, y1: 28, x2: 28, y2: -28, parentX: -5, parentY: -15, rotationGroup: 'mainRotor', color: '#333333', lineWidth: 5 },
            { type: 'polygon', id: 'skidSupportFront', x: 0, y: 0, points: [{ x: 15, y: 8 }, { x: 18, y: 15 }, { x: 12, y: 15 }], color: '#666666' },
            { type: 'polygon', id: 'skidSupportRear', x: 0, y: 0, points: [{ x: -10, y: 8 }, { x: -7, y: 15 }, { x: -13, y: 15 }], color: '#666666' },
            { type: 'line', id: 'skidBar', x: 0, y: 0, x1: -20, y1: 15, x2: 25, y2: 15, color: '#505050', lineWidth: 3 }
        ]
    };
}

export function createDefaultPlaneShapeData() {
    return {
        parts: [
            { type: 'polygon', id: 'fuselage', x: 0, y: 0, points: [{ x: -50, y: 0 }, { x: 30, y: -5 }, { x: 50, y: 0 }, { x: 30, y: 5 }], color: COLORS.PLANE },
            { type: 'polygon', id: 'wing', x: 0, y: 0, points: [{ x: 0, y: -2 }, { x: -20, y: -15 }, { x: 10, y: -15 }, { x: 20, y: -2 }], color: COLORS.PLANE },
            { type: 'polygon', id: 'tailFin', x: 0, y: 0, points: [{ x: -45, y: 0 }, { x: -55, y: -10 }, { x: -50, y: 0 }], color: COLORS.PLANE }
        ]
    };
}

export function formatPoseForDisplay(poseObject) {
    const formattedPose = JSON.parse(JSON.stringify(poseObject));
    if (typeof formattedPose.torsoLean === 'number' && !Number.isNaN(formattedPose.torsoLean)) {
        formattedPose.torsoLean = parseFloat(formattedPose.torsoLean.toFixed(2));
    } else if (formattedPose.torsoLean !== undefined) {
        formattedPose.torsoLean = 0;
    }
    for (const limbKey of ['arm1', 'arm2', 'leg1', 'leg2']) {
        if (formattedPose[limbKey]) {
            if (typeof formattedPose[limbKey].angle === 'number' && !Number.isNaN(formattedPose[limbKey].angle)) {
                formattedPose[limbKey].angle = parseFloat(formattedPose[limbKey].angle.toFixed(2));
            } else if (formattedPose[limbKey].angle !== undefined) {
                formattedPose[limbKey].angle = 0;
            }
            if (typeof formattedPose[limbKey].bend === 'number' && !Number.isNaN(formattedPose[limbKey].bend)) {
                formattedPose[limbKey].bend = parseFloat(formattedPose[limbKey].bend.toFixed(2));
            } else if (formattedPose[limbKey].bend !== undefined) {
                formattedPose[limbKey].bend = 0;
            }
        }
    }
    return formattedPose;
}

export function computePlaneDimensions(planeShapeData) {
    let minX = 0, maxX = 0, minY = 0, maxY = 0;
    if (planeShapeData && Array.isArray(planeShapeData.parts)) {
        for (const part of planeShapeData.parts) {
            if (part.type === 'polygon' && Array.isArray(part.points)) {
                for (const p of part.points) {
                    const px = p.x + (part.x || 0);
                    const py = p.y + (part.y || 0);
                    if (px < minX) minX = px;
                    if (px > maxX) maxX = px;
                    if (py < minY) minY = py;
                    if (py > maxY) maxY = py;
                }
            } else if (part.type === 'ellipse') {
                const x = part.x || 0;
                const y = part.y || 0;
                const rx = part.rx || 0;
                const ry = part.ry || 0;
                if (x - rx < minX) minX = x - rx;
                if (x + rx > maxX) maxX = x + rx;
                if (y - ry < minY) minY = y - ry;
                if (y + ry > maxY) maxY = y + ry;
            }
        }
    }
    return {
        width: Math.abs(maxX - minX) || 100,
        height: Math.abs(maxY - minY) || 30
    };
}

export function getHelicopterDropOffsetY(helicopterShapeData) {
    const fuselagePart = helicopterShapeData?.parts?.find(p => p.id === 'fuselage');
    if (fuselagePart && Array.isArray(fuselagePart.points) && fuselagePart.points.length > 0) {
        const maxY = fuselagePart.points.reduce((max, p) => Math.max(max, p.y), -Infinity);
        if (maxY !== -Infinity) return maxY;
    }
    return 15;
}

export class Turret {
    constructor(canvasWidth = CANVAS_WIDTH, canvasHeight = CANVAS_HEIGHT) {
        this.width = 60;
        this.height = 20;
        this.platformRaise = 30;
        this.x = canvasWidth / 2;
        this.y = canvasHeight - this.height / 2 - 5 - this.platformRaise;
        this.barrelLength = 40;
        this.barrelWidth = 8;
        this.angle = -Math.PI / 2;
        this.platformWidth = 80;
        this.platformHeight = 10;
        this.isTracking = false;
        this.targetAngle = -Math.PI / 2;
        this.shattered = false;
        this.shatterPieces = [];
        this.isOnFire = false;
        this.flameShapes = [];
        this.flameAnimationTime = 0;
    }

    aimAndShootAt(targetX, targetY, blocked = false) {
        if (this.shattered || blocked) return false;
        let nextTargetAngle = Math.atan2(targetY - this.y, targetX - this.x);
        nextTargetAngle = Math.max(-Math.PI, Math.min(0, nextTargetAngle));
        this.targetAngle = nextTargetAngle;
        this.isTracking = true;
        return true;
    }

    shatter(rng = Math.random) {
        this.shattered = true;
        this.shatterPieces = [];
        const baseX = this.x;
        const baseY = this.y + this.height / 4;
        for (let i = 0; i < 10; i++) {
            this.shatterPieces.push({
                x: baseX + (rng() - 0.5) * this.width,
                y: baseY + (rng() - 0.5) * this.height,
                w: rng() * 15 + 5,
                h: rng() * 10 + 5,
                angle: rng() * Math.PI * 2
            });
        }
    }

    activateFireEffect(rng = Math.random) {
        this.isOnFire = true;
        this.flameShapes = [];
        this.flameAnimationTime = 0;
        const numFlames = 5 + Math.floor(rng() * 3);
        for (let i = 0; i < numFlames; i++) {
            this.flameShapes.push({
                color: COLORS.TURRET_FLAME[Math.floor(rng() * COLORS.TURRET_FLAME.length)],
                baseX: this.x + (rng() - 0.5) * (this.platformWidth * 0.7),
                baseWidth: 8 + rng() * 8,
                baseHeight: 12 + rng() * 12,
                bleedAmount: 4 + rng() * 4,
                alpha: 0.4 + rng() * 0.3,
                offset: rng() * Math.PI * 2
            });
        }
    }
}

export class Bullet {
    constructor(x, y, angle) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.radius = 4;
        this.speed = BULLET_SPEED;
        this.active = true;
    }

    update(canvasWidth = CANVAS_WIDTH, canvasHeight = CANVAS_HEIGHT) {
        this.x += Math.cos(this.angle) * this.speed;
        this.y += Math.sin(this.angle) * this.speed;
        if (this.x < 0 || this.x > canvasWidth || this.y < 0 || this.y > canvasHeight) {
            this.active = false;
        }
    }
}

export class Particle {
    constructor(x, y, color, size, type, rng = Math.random) {
        this.x = x;
        this.y = y;
        this.size = rng() * size + size / 2;
        this.color = color;
        this.type = type;
        this.life = type.includes('splat')
            ? 80 + rng() * 40
            : (type === 'pow'
                ? 10 + rng() * 10
                : (type === 'jet_trail'
                    ? 20 + rng() * 10
                    : (type === 'mushroom' ? 100 + rng() * 50 : 30 + rng() * 30)));
        this.initialLife = this.life;
        this.active = true;
        this.alpha = 1;

        if (type === 'explosion') {
            this.vx = (rng() - 0.5) * (rng() * 6 + 2);
            this.vy = (rng() - 0.5) * (rng() * 6 + 2);
        } else if (type === 'blood') {
            this.vx = (rng() - 0.5) * 3;
            this.vy = (rng() - 0.5) * 3 - 1;
        } else if (type === 'pow') {
            this.vx = (rng() - 0.5) * 4;
            this.vy = (rng() - 0.5) * 4;
            this.size = rng() * 2 + 1;
        } else if (type === 'jet_trail') {
            this.vx = (rng() - 0.5) * 0.5;
            this.vy = (rng() - 0.5) * 0.5;
            this.size = rng() * 2 + 1;
        } else if (type === 'mushroom') {
            this.vx = (rng() - 0.5) * 1.5;
            this.vy = -(rng() * 1 + 0.5);
            this.initialSize = this.size;
            this.maxSize = this.size * (2 + rng() * 2);
            this.growthRate = 0.1 + rng() * 0.1;
        } else {
            this.vx = (rng() - 0.5) * (type === 'splat_platform_squash' ? 2.5 : 1.5);
            this.vy = (rng() - 0.5) * (type === 'splat_platform_squash' ? 1 : 0.5);
            this.size += type === 'splat_platform_squash' ? 2 : 1;
        }
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        if (this.type === 'explosion' || this.type === 'blood') {
            this.vy += 0.1;
        } else if (this.type.includes('splat')) {
            this.size *= 0.99;
            if (this.size < 0.5) this.active = false;
        } else if (this.type === 'pow') {
            this.size *= 0.90;
            if (this.size < 0.2) this.active = false;
        } else if (this.type === 'jet_trail') {
            this.size *= 0.95;
            if (this.size < 0.1) this.active = false;
        } else if (this.type === 'mushroom') {
            if (this.size < this.maxSize) this.size += this.growthRate;
            this.vy *= 0.97;
            if (this.vy > -0.1 && this.vy < 0.1 && this.life < 50) this.vy += 0.02;
            this.alpha = Math.max(0, this.life / this.initialLife);
        }
        this.life--;
        if (this.life <= 0) this.active = false;
    }
}

export class Helicopter {
    constructor(wave, canvasWidth = CANVAS_WIDTH, rng = Math.random) {
        this.width = 80;
        this.height = 30;
        this.speed = HELICOPTER_SPEED + wave * 0.1 + rng() * 0.5 - 0.25;
        this.direction = rng() < 0.5 ? 1 : -1;
        this.x = this.direction === 1 ? canvasWidth + this.width : -this.width;
        this.y = 50 + rng() * 100;
        this.active = true;
        this.dropCooldownBase = 120;
        if (wave === 1) {
            this.timeToDrop = 45 + rng() * 30;
        } else {
            this.timeToDrop = Math.max(30, this.dropCooldownBase - wave * 5) + rng() * 30;
        }
        this.mainRotorAngle = 0;
        this.tailRotorAngle = 0;
    }
}

export class Paratrooper {
    constructor(x, y, rng = Math.random) {
        this.x = x;
        this.y = y;
        this.width = 10;
        this.height = 30;
        this.parachuteRadius = 20;
        this.active = true;
        this.fallSpeed = PARATROOPER_FALL_SPEED;
        this.drift = (rng() - 0.5) * PARATROOPER_DRIFT_SPEED * 2;
        this.state = 'falling_parachute';
        this.runTargetX = 0;
        this.cycleFrame = 0;
        this.isFallingFastFromShotChute = false;
        this.originalLandingSide = null;
        this.attackTimer = 0;
        this.attackType = 'idle';
        this.attackActionFrame = 0;
        this.direction = this.drift > 0 ? 'right' : 'left';
    }

    hitParachute() {
        if (this.state === 'falling_parachute') {
            this.state = 'falling_no_parachute';
            this.isFallingFastFromShotChute = true;
            return true;
        }
        return false;
    }
}

export class Plane {
    constructor(wave, planeShapeData, canvasWidth = CANVAS_WIDTH, rng = Math.random) {
        const dims = computePlaneDimensions(planeShapeData);
        this.width = dims.width;
        this.height = dims.height;
        this.speed = PLANE_SPEED + wave * 0.05 + rng() * 0.5 - 0.25;
        this.direction = rng() < 0.5 ? 1 : -1;
        this.x = this.direction === 1 ? canvasWidth + this.width : -this.width;
        this.y = 30 + rng() * 50;
        this.active = true;
        this.dropCooldownBase = 150;
        this.dropCooldown = Math.max(60, this.dropCooldownBase - wave * 7) + rng() * 40;
        this.timeToDrop = this.dropCooldown;
        this.jetTrailParticles = [];
    }
}

export class Bomb {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radius = 8;
        this.active = true;
        this.fallSpeed = BOMB_FALL_SPEED;
    }
}

export class SabotageEngine {
    constructor(options = {}) {
        this.canvasWidth = options.canvasWidth ?? CANVAS_WIDTH;
        this.canvasHeight = options.canvasHeight ?? CANVAS_HEIGHT;
        this.groundSurfaceY = this.canvasHeight - GROUND_LINE_THICKNESS;
        this.rng = options.rng ?? Math.random;
        this.onEvent = typeof options.onEvent === 'function' ? options.onEvent : null;

        this.paratrooperPoses = createDefaultParatrooperPoses();
        this.helicopterShapeData = createDefaultHelicopterShapeData();
        this.planeShapeData = createDefaultPlaneShapeData();

        this.reset();
    }

    _emit(type, detail = {}) {
        if (this.onEvent) {
            try {
                this.onEvent(type, detail);
            } catch {
                // Keep engine deterministic even if an external listener throws
            }
        }
    }

    reset() {
        this.score = 0;
        this.wave = 1;
        this.gameOver = false;
        this.gameRunning = true;
        this.gamePaused = false;
        this.waveNoticeActive = false;
        this.waveNoticeFrames = 0;
        this.gameOverAnimationActive = false;
        this.gameOverAnimationFrames = 0;
        this.gameOverReason = '';
        this.frameCount = 0;
        this.lastFireFrame = -FIRE_RATE_FRAMES;

        this.turret = new Turret(this.canvasWidth, this.canvasHeight);
        this.bullets = [];
        this.helicopters = [];
        this.paratroopers = [];
        this.planes = [];
        this.bombs = [];
        this.particles = [];
        this.landedCounts = { left: 0, platform: 0, right: 0 };
        this.spawnQueue = [];

        this.queueWaveSpawns(this.wave);
    }

    togglePause() {
        if (this.gameOver || this.gameOverAnimationActive) return this.gamePaused;
        this.gamePaused = !this.gamePaused;
        this.gameRunning = !this.gamePaused;
        return this.gamePaused;
    }

    queueWaveSpawns(waveNum) {
        const numHelis = waveNum === 1 ? 3 : 2 + Math.floor(waveNum * 1.2);
        const baseHeliIntervalMs = 2500;
        const heliDecrementMs = 100;
        const heliStepMs = Math.max(800, baseHeliIntervalMs - waveNum * heliDecrementMs);

        for (let i = 0; i < numHelis; i++) {
            const delayMs = i * heliStepMs + (waveNum === 1 ? 500 : 0);
            this.spawnQueue.push({
                type: 'helicopter',
                framesLeft: Math.max(1, Math.round(delayMs / (1000 / 60)))
            });
        }

        if (waveNum >= 5) {
            const numPlanes = 1 + Math.floor((waveNum - 4) / 2);
            const basePlaneIntervalMs = 4000;
            const planeDecrementMs = 150;
            const planeStepMs = Math.max(1500, basePlaneIntervalMs - (waveNum - 4) * planeDecrementMs);
            for (let i = 0; i < numPlanes; i++) {
                const delayMs = i * planeStepMs + numHelis * 500;
                this.spawnQueue.push({
                    type: 'plane',
                    framesLeft: Math.max(1, Math.round(delayMs / (1000 / 60)))
                });
            }
        }
    }

    spawnPlane() {
        if (this.gameOver || this.gameOverAnimationActive || this.gamePaused) return null;
        const plane = new Plane(this.wave, this.planeShapeData, this.canvasWidth, this.rng);
        this.planes.push(plane);
        return plane;
    }

    spawnHelicopter() {
        const heli = new Helicopter(this.wave, this.canvasWidth, this.rng);
        this.helicopters.push(heli);
        return heli;
    }

    canFire() {
        return (this.frameCount - this.lastFireFrame) >= FIRE_RATE_FRAMES;
    }

    shootTurret() {
        if (this.turret.shattered || this.gameOverAnimationActive || this.gameOver || this.gamePaused) return false;
        if (this.score >= FIRE_COST || this.bullets.length === 0) {
            const bulletX = this.turret.x + Math.cos(this.turret.angle) * this.turret.barrelLength;
            const bulletY = this.turret.y + Math.sin(this.turret.angle) * this.turret.barrelLength;
            this.bullets.push(new Bullet(bulletX, bulletY, this.turret.angle));
            if (this.score >= FIRE_COST) this.score -= FIRE_COST;
            this.lastFireFrame = this.frameCount;
            this._emit('cannon_fire');
            return true;
        }
        return false;
    }

    aimAndShootAt(targetX, targetY) {
        if (this.gameOver || this.waveNoticeActive || !this.gameRunning || this.gamePaused || this.gameOverAnimationActive) {
            return false;
        }
        return this.turret.aimAndShootAt(targetX, targetY, this.gameOverAnimationActive);
    }

    createExplosion(x, y, sizeType = 'medium') {
        let count, particleSize;
        switch (sizeType) {
            case 'small': count = 10 + Math.floor(this.rng() * 5); particleSize = 3; break;
            case 'medium': count = 20 + Math.floor(this.rng() * 10); particleSize = 4; break;
            case 'large': count = 30 + Math.floor(this.rng() * 15); particleSize = 5; break;
            default: count = 15; particleSize = 3;
        }
        for (let i = 0; i < count; i++) {
            const color = COLORS.EXPLOSION[Math.floor(this.rng() * COLORS.EXPLOSION.length)];
            this.particles.push(new Particle(x, y, color, particleSize, 'explosion', this.rng));
        }
    }

    createBloodBurst(x, y) {
        const count = 8 + Math.floor(this.rng() * 5);
        for (let i = 0; i < count; i++) {
            this.particles.push(new Particle(x, y, COLORS.BLOOD, 2, 'blood', this.rng));
        }
    }

    createSplat(x, y, type) {
        let count = 12 + Math.floor(this.rng() * 6);
        let size = 4;
        let palette = COLORS.SPLAT;
        if (type === 'platform_squash') {
            count = 20 + Math.floor(this.rng() * 10);
            size = 6;
        } else if (type === 'chute_shot_ground') {
            palette = COLORS.FALLING_SPLAT;
        }
        const particleType = type === 'platform_squash' ? 'splat_platform_squash' : 'splat_chute_shot_ground';
        for (let i = 0; i < count; i++) {
            const color = palette[Math.floor(this.rng() * palette.length)];
            this.particles.push(new Particle(x, y, color, size, particleType, this.rng));
        }
        this._emit('ground_splat', { type });
    }

    createPowEffect(x, y) {
        const count = 3 + Math.floor(this.rng() * 3);
        for (let i = 0; i < count; i++) {
            const color = COLORS.POW[Math.floor(this.rng() * COLORS.POW.length)];
            this.particles.push(new Particle(x, y, color, 1.5, 'pow', this.rng));
        }
    }

    createMushroomCloud(x, y) {
        const baseParticles = 30 + Math.floor(this.rng() * 15);
        const stemHeight = 50 + this.rng() * 30;
        for (let i = 0; i < baseParticles / 2; i++) {
            const color = COLORS.MUSHROOM_CLOUD[Math.floor(this.rng() * COLORS.MUSHROOM_CLOUD.length)];
            this.particles.push(new Particle(
                x + (this.rng() - 0.5) * 15,
                y - this.rng() * stemHeight,
                color,
                10 + this.rng() * 10,
                'mushroom',
                this.rng
            ));
        }
        for (let i = 0; i < baseParticles; i++) {
            const color = COLORS.MUSHROOM_CLOUD[Math.floor(this.rng() * COLORS.MUSHROOM_CLOUD.length)];
            this.particles.push(new Particle(
                x + (this.rng() - 0.5) * 50,
                y - stemHeight - this.rng() * 30,
                color,
                15 + this.rng() * 15,
                'mushroom',
                this.rng
            ));
        }
    }

    startGameOverAnimation(reason) {
        if (this.gameOver || this.gameOverAnimationActive) return;
        this.gameOverReason = reason || 'Game Over!';
        this.gameOverAnimationActive = true;
        this.gameRunning = false;
        this.gameOverAnimationFrames = GAME_OVER_ANIMATION_FRAMES;
    }

    endGame() {
        if (this.gameOver) return;
        this.gameOver = true;
        this.gameRunning = false;
        this.gameOverAnimationActive = false;
        this.waveNoticeActive = false;
        if (!this.gameOverReason) this.gameOverReason = 'Game Over!';
    }

    _updateTurret(keys) {
        if (this.turret.isOnFire && this.turret.shattered) {
            this.turret.flameAnimationTime += 0.1;
        }
        if (this.turret.shattered || this.gameOverAnimationActive) return;

        if (this.turret.isTracking) {
            const angleDiff = this.turret.targetAngle - this.turret.angle;
            let normDiff = ((angleDiff + Math.PI) % (2 * Math.PI)) - Math.PI;
            if (normDiff < -Math.PI) normDiff += 2 * Math.PI;
            if (Math.abs(normDiff) < TURRET_ROTATION_SPEED * 1.1) {
                this.turret.angle = this.turret.targetAngle;
                this.turret.isTracking = false;
                if (this.canFire()) {
                    this.shootTurret();
                }
            } else {
                this.turret.angle += Math.sign(normDiff) * TURRET_ROTATION_SPEED;
            }
        } else {
            if (keys.ArrowLeft) this.turret.angle -= TURRET_ROTATION_SPEED;
            if (keys.ArrowRight) this.turret.angle += TURRET_ROTATION_SPEED;
        }
        this.turret.angle = Math.max(-Math.PI, Math.min(0, this.turret.angle));
    }

    _updateHelicopters() {
        const dropOffsetY = getHelicopterDropOffsetY(this.helicopterShapeData);
        for (const h of this.helicopters) {
            if (!h.active) continue;
            if (h.direction === 1) h.x -= h.speed;
            else h.x += h.speed;

            h.mainRotorAngle += 0.6;
            h.tailRotorAngle += 0.8;

            if (this.gameOverAnimationActive) {
                if ((h.direction === 1 && h.x < -h.width * 2) || (h.direction === -1 && h.x > this.canvasWidth + h.width * 2)) {
                    h.active = false;
                }
                continue;
            }

            if ((h.direction === 1 && h.x < -h.width - 50) || (h.direction === -1 && h.x > this.canvasWidth + h.width + 50)) {
                h.active = false;
            }
            h.timeToDrop--;
            if (h.timeToDrop <= 0 && h.y < this.canvasHeight / 2 && h.x > 0 && h.x < this.canvasWidth) {
                this.paratroopers.push(new Paratrooper(h.x, h.y + dropOffsetY, this.rng));
                h.timeToDrop = Math.max(30, h.dropCooldownBase - this.wave * 5) + this.rng() * 30;
            }
        }
    }

    _updateParatroopers() {
        for (const pt of this.paratroopers) {
            if (!pt.active) continue;
            pt.cycleFrame++;

            if (this.gameOverAnimationActive) {
                if (pt.state === 'falling_parachute' || pt.state === 'falling_no_parachute') {
                    pt.y += pt.fallSpeed;
                    if (pt.state === 'falling_parachute') pt.x += pt.drift;
                    else pt.y += pt.fallSpeed * 3;
                    if (pt.y > this.canvasHeight + pt.height) pt.active = false;
                } else if (pt.state === 'landed_running') {
                    const mD = Math.sign(pt.runTargetX - pt.x);
                    if (mD !== 0) pt.x += PARATROOPER_RUN_SPEED * mD;
                    if (pt.x < -pt.width || pt.x > this.canvasWidth + pt.width) pt.active = false;
                }
                continue;
            }

            if (pt.state === 'falling_parachute' || pt.state === 'falling_no_parachute') {
                pt.y += pt.fallSpeed;
                if (pt.state === 'falling_parachute') pt.x += pt.drift;
                else pt.y += pt.fallSpeed * 3;
                pt.direction = pt.drift > 0 ? 'right' : 'left';
                if (pt.x < pt.width / 2) pt.x = pt.width / 2;
                if (pt.x > this.canvasWidth - pt.width / 2) pt.x = this.canvasWidth - pt.width / 2;

                if (pt.y + pt.height / 2 >= this.groundSurfaceY) {
                    pt.y = this.groundSurfaceY - pt.height / 2;
                    const pBL = this.turret.x - this.turret.platformWidth / 2;
                    const pBR = this.turret.x + this.turret.platformWidth / 2;
                    const pTY = this.turret.y - this.turret.height / 2;

                    if (pt.x >= pBL && pt.x <= pBR && pt.y + pt.height / 2 > pTY - 5) {
                        pt.state = 'landed_squashed_on_platform';
                        pt.active = false;
                        this.createSplat(pt.x, pt.y + pt.height / 2, 'platform_squash');
                    } else if (pt.isFallingFastFromShotChute) {
                        this.createSplat(pt.x, pt.y + pt.height / 2, 'chute_shot_ground');
                        pt.active = false;
                        pt.state = 'shot_dead';
                    } else {
                        pt.state = 'landed_running';
                        if (pt.x < pBL) {
                            this.landedCounts.left++;
                            pt.originalLandingSide = 'left';
                            pt.runTargetX = pBL - 5;
                            pt.direction = 'right';
                        } else {
                            this.landedCounts.right++;
                            pt.originalLandingSide = 'right';
                            pt.runTargetX = pBR + 5;
                            pt.direction = 'left';
                        }
                        this.checkGameOverConditions();
                    }
                }
            } else if (pt.state === 'landed_running') {
                const mD = Math.sign(pt.runTargetX - pt.x);
                pt.direction = mD > 0 ? 'right' : 'left';
                if (mD === 0 || Math.abs(pt.x - pt.runTargetX) < PARATROOPER_RUN_SPEED * 1.5) {
                    pt.x = pt.runTargetX + (pt.originalLandingSide === 'left' ? 2 : -2);
                    pt.state = 'landed_attacking';
                    pt.attackTimer = 500 + this.rng() * 500;
                } else {
                    pt.x += PARATROOPER_RUN_SPEED * mD;
                }
            } else if (pt.state === 'landed_attacking') {
                pt.attackActionFrame++;
                if (pt.attackTimer <= 0) {
                    pt.attackType = this.rng() < 0.6 ? 'punch' : 'kick';
                    pt.attackTimer = 700 + this.rng() * 600;
                    const pXO = pt.direction === 'right' ? 10 : -10;
                    this.createPowEffect(pt.x + pXO, pt.y);
                    pt.x += (this.rng() - 0.5) * 8;
                    const pEX = pt.originalLandingSide === 'left'
                        ? (this.turret.x - this.turret.platformWidth / 2 - 5)
                        : (this.turret.x + this.turret.platformWidth / 2 + 5);
                    if (pt.originalLandingSide === 'left' && pt.x > pEX + 8) pt.x = pEX + this.rng() * 8;
                    if (pt.originalLandingSide === 'right' && pt.x < pEX - 8) pt.x = pEX - this.rng() * 8;
                } else {
                    pt.attackTimer -= 1000 / 60;
                    if (pt.attackActionFrame > 25) {
                        pt.attackType = 'idle';
                        pt.attackActionFrame = 0;
                    }
                }
            }
        }
    }

    _updatePlanes() {
        const fuselage = this.planeShapeData?.parts?.find(p => p.id === 'fuselage');
        for (const pl of this.planes) {
            if (!pl.active) continue;
            if (pl.direction === 1) pl.x -= pl.speed;
            else pl.x += pl.speed;

            if (this.gameOverAnimationActive) {
                if ((pl.direction === 1 && pl.x < -pl.width * 2) || (pl.direction === -1 && pl.x > this.canvasWidth + pl.width * 2)) {
                    pl.active = false;
                }
            } else {
                if ((pl.direction === 1 && pl.x < -pl.width - 50) || (pl.direction === -1 && pl.x > this.canvasWidth + pl.width + 50)) {
                    pl.active = false;
                }
                pl.timeToDrop--;
                if (pl.timeToDrop <= 0 && pl.x > 0 && pl.x < this.canvasWidth) {
                    this.bombs.push(new Bomb(pl.x, pl.y + pl.height / 2));
                    this._emit('jet_bomb_whistle');
                    pl.timeToDrop = Math.max(60, pl.dropCooldownBase - this.wave * 7) + this.rng() * 40;
                }
            }

            if (pl.active && this.rng() < 0.5) {
                let trailOffsetX = -pl.width / 2;
                if (fuselage && Array.isArray(fuselage.points) && fuselage.points.length > 0) {
                    trailOffsetX = Math.min(...fuselage.points.map(p => p.x + (fuselage.x || 0)));
                }
                const actualTrailX = pl.x + trailOffsetX * (pl.direction === 1 ? -1 : 1);
                pl.jetTrailParticles.push(new Particle(actualTrailX, pl.y, COLORS.JET_TRAIL, 3, 'jet_trail', this.rng));
            }
            for (const p of pl.jetTrailParticles) p.update();
            pl.jetTrailParticles = pl.jetTrailParticles.filter(p => p.active);
        }
    }

    _updateBombs() {
        for (const bo of this.bombs) {
            if (!bo.active) continue;
            bo.y += bo.fallSpeed;
            if (bo.y >= this.groundSurfaceY - bo.radius) {
                bo.y = this.groundSurfaceY - bo.radius;
                bo.active = false;
                if (!this.gameOver && !this.gameOverAnimationActive) {
                    this.createMushroomCloud(bo.x, this.groundSurfaceY);
                    this.turret.shatter(this.rng);
                    this._emit('mushroom_cloud');
                    this._emit('turret_shatter');
                    this.startGameOverAnimation('Bomb Hit The Ground! Base Destroyed!');
                }
            }
        }
    }

    _checkCollisions() {
        if (this.gamePaused || this.gameOverAnimationActive) return;

        for (const b of this.bullets) {
            if (!b.active) continue;

            for (const h of this.helicopters) {
                if (b.active && h.active && Math.hypot(b.x - h.x, b.y - h.y) < (h.width / 2 || 20) + b.radius) {
                    b.active = false;
                    h.active = false;
                    this.score += HELICOPTER_SCORE;
                    this.createExplosion(h.x, h.y, 'large');
                    this._emit('helicopter_explosion');
                }
            }
            if (!b.active) continue;

            for (const pt of this.paratroopers) {
                // Classic Sabotage design: only airborne paratroopers can be shot; landed troopers are below the turret arc
                if (!b.active || !pt.active || (pt.state !== 'falling_parachute' && pt.state !== 'falling_no_parachute')) continue;
                const manTop = pt.y - pt.height / 2;
                const manBottom = pt.y + pt.height / 2;
                if (b.x > pt.x - pt.width / 2 && b.x < pt.x + pt.width / 2 && b.y > manTop && b.y < manBottom) {
                    b.active = false;
                    pt.active = false;
                    pt.state = 'shot_dead';
                    this.score += PARATROOPER_SCORE;
                    this.createBloodBurst(pt.x, pt.y);
                    this._emit('paratrooper_hit');
                    break;
                }
                if (pt.state === 'falling_parachute') {
                    const stickHeight = pt.height;
                    const headRadius = stickHeight * 0.15;
                    const torsoLength = stickHeight * 0.35;
                    const headTopY = pt.y - torsoLength / 2 - headRadius * 2;
                    const canopyCenterY = headTopY - 5;
                    const canopyRadius = 18;
                    if (Math.hypot(b.x - pt.x, b.y - canopyCenterY) < canopyRadius + b.radius) {
                        b.active = false;
                        pt.hitParachute();
                        this._emit('parachute_pop');
                        break;
                    }
                }
            }
            if (!b.active) continue;

            for (const p of this.planes) {
                if (!b.active || !p.active) continue;
                const pL = p.x - p.width / 2;
                const pR = p.x + p.width / 2;
                const pT = p.y - p.height / 2;
                const pB = p.y + p.height / 2;
                if (b.x > Math.min(pL, pR) && b.x < Math.max(pL, pR) && b.y > pT && b.y < pB) {
                    b.active = false;
                    p.active = false;
                    this.score += PLANE_SCORE;
                    this.createExplosion(p.x, p.y, 'large');
                    this._emit('plane_explosion');
                }
            }
            if (!b.active) continue;

            for (const bo of this.bombs) {
                if (b.active && bo.active && Math.hypot(b.x - bo.x, b.y - bo.y) < bo.radius + b.radius) {
                    b.active = false;
                    bo.active = false;
                    this.score += BOMB_SCORE;
                    this.createExplosion(bo.x, bo.y, 'small');
                    this._emit('bomb_explosion');
                }
            }
        }
    }

    checkGameOverConditions() {
        if (this.gamePaused || this.gameOver || this.gameOverAnimationActive) return false;
        if (this.landedCounts.left >= MAX_LANDED_SIDE_TROOPERS || this.landedCounts.right >= MAX_LANDED_SIDE_TROOPERS) {
            const side = this.landedCounts.left >= MAX_LANDED_SIDE_TROOPERS ? 'Left' : 'Right';
            this.turret.shatter(this.rng);
            this.turret.activateFireEffect(this.rng);
            this._emit('turret_shatter');
            this.startGameOverAnimation(`Turret Overrun! ${MAX_LANDED_SIDE_TROOPERS} Paratroopers on the ${side} Side! Game Over!`);
            return true;
        }
        return false;
    }

    _checkWaveCompletion() {
        if (this.gamePaused || this.gameOverAnimationActive || this.gameOver || this.waveNoticeActive) return;
        if (this.spawnQueue.length > 0) return;
        if (this.helicopters.length === 0 && this.planes.length === 0) {
            const activeFalling = this.paratroopers.some(p => p.state === 'falling_parachute' || p.state === 'falling_no_parachute')
                || this.bombs.some(b => b.active);
            if (!activeFalling) {
                this.waveNoticeActive = true;
                this.waveNoticeFrames = WAVE_NOTICE_FRAMES;
            }
        }
    }

    _processSpawnQueue() {
        if (this.spawnQueue.length === 0) return;
        const remaining = [];
        for (const item of this.spawnQueue) {
            item.framesLeft--;
            if (item.framesLeft <= 0) {
                if (item.type === 'helicopter') this.spawnHelicopter();
                else if (item.type === 'plane') this.spawnPlane();
            } else {
                remaining.push(item);
            }
        }
        this.spawnQueue = remaining;
    }

    step(keys = {}) {
        if (this.gameOver && !this.gameOverAnimationActive) {
            return;
        }

        if (this.gamePaused && !this.gameOverAnimationActive) {
            if (this.turret.isOnFire && this.turret.shattered) {
                this.turret.flameAnimationTime += 0.1;
            }
            return;
        }

        this.frameCount++;

        if (this.gameOverAnimationActive) {
            this._updateTurret(keys);
            this._updateHelicopters();
            this._updateParatroopers();
            this._updatePlanes();
            this._updateBombs();
            for (const b of this.bullets) b.update(this.canvasWidth, this.canvasHeight);
            for (const p of this.particles) p.update();
            this._pruneInactive();

            this.gameOverAnimationFrames--;
            if (this.gameOverAnimationFrames <= 0) {
                this.endGame();
            }
            return;
        }

        if (this.waveNoticeActive) {
            if (!this.turret.isTracking && (keys.ArrowLeft || keys.ArrowRight)) {
                this._updateTurret(keys);
            }
            this.waveNoticeFrames--;
            if (this.waveNoticeFrames <= 0) {
                this.waveNoticeActive = false;
                this.score += this.wave * 10;
                this.wave++;
                this._emit('wave_clear', { completedWave: this.wave - 1, nextWave: this.wave });
                this.queueWaveSpawns(this.wave);
            }
            return;
        }

        if (!this.gameRunning) return;

        // Keyboard firing
        if (!this.turret.isTracking && (keys.Space || keys.ArrowUp) && this.canFire()) {
            this.shootTurret();
        }

        this._processSpawnQueue();
        this._updateTurret(keys);
        this._updateHelicopters();
        this._updateParatroopers();
        this._updatePlanes();
        this._updateBombs();
        for (const b of this.bullets) b.update(this.canvasWidth, this.canvasHeight);
        for (const p of this.particles) p.update();

        this._checkCollisions();
        this._pruneInactive();
        this.checkGameOverConditions();

        if (!this.gameOver && !this.gameOverAnimationActive) {
            this._checkWaveCompletion();
        }
    }

    _pruneInactive() {
        this.bullets = this.bullets.filter(b => b.active);
        this.helicopters = this.helicopters.filter(h => h.active);
        this.paratroopers = this.paratroopers.filter(p => p.active);
        this.planes = this.planes.filter(pl => pl.active);
        this.bombs = this.bombs.filter(b => b.active);
        this.particles = this.particles.filter(p => p.active);
    }
}
