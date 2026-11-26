/**
 * @file StickmanStreetFight/ssf-engine.js
 * @description Pure headless game simulation engine for Stickman Street Fight.
 * Zero DOM dependencies — can be imported by index.html or Node.js tests.
 */

export const GRAVITY = 0.9;
export const GROUND_OFFSET = 40;
export const WORLD_SCROLL_SPEED = 4;
export const DOOR_HEIGHT = 60;
export const DOOR_WIDTH = 40;
export const WINDOW_SIZE = 20;
export const BUILDING_WIDTH_MIN = 150;
export const BUILDING_WIDTH_MAX = 300;
export const BUILDING_HEIGHT_MIN = 100;
export const BUILDING_HEIGHT_MAX = 250;

export const BUS_WIDTH = 120;
export const BUS_HEIGHT = 70;
export const BUS_EVENT_INTERVAL = 25000;
export const BUS_HIT_DAMAGE = 50;
export const BUS_HIT_COOLDOWN_MS = 650;

export const HELICOPTER_SPAWN_INTERVAL = 20000;
export const HEALTH_BONUS_RATIO = 0.05;

export const PARTICLE_LIFESPAN = 500;
export const PARTICLE_COUNT_ON_HIT = 7;
export const BLOOD_POOL_LIFESPAN = 3000;
export const BLOOD_POOL_MAX_SIZE = 15;
export const HIT_FLASH_DURATION_MS = 180;

export const MOB_TYPES = [
    { color: '#FF8C00', widthScale: 0.25, health: 60, damage: 10, points: 10 },
    { color: '#FF00FF', widthScale: 0.28, health: 90, damage: 15, points: 20 }
];

export const DEFAULT_PLAYER_POSES = {
    fightingStance: {
        torsoLean: -0.07,
        arm1: { angle: 2.02, bend: 1.5 },
        arm2: { angle: 0.23, bend: 1.5 },
        leg1: { angle: 0.93, bend: 0.74 },
        leg2: { angle: 1.64, bend: 0.68 }
    },
    walkFrame0: {
        torsoLean: 0.07,
        dynamicHipOffsetYFactor: -0.02,
        leg1: { angle: 0.79, bend: 0.7 },
        arm1: { angle: 2.32, bend: 0.8 },
        leg2: { angle: 1.87, bend: 0.9 },
        arm2: { angle: 0.96, bend: 0.8 }
    },
    walkFrame1: {
        torsoLean: 0.07,
        dynamicHipOffsetYFactor: 0,
        leg1: { angle: 1.2, bend: 0.85 },
        arm1: { angle: 1.67, bend: 0.9 },
        leg2: { angle: 1.67, bend: 0.85 },
        arm2: { angle: 1.47, bend: 0.9 }
    },
    walkFrame2: {
        torsoLean: 0.07,
        dynamicHipOffsetYFactor: -0.02,
        leg1: { angle: 1.87, bend: 0.9 },
        arm1: { angle: 0.97, bend: 0.8 },
        leg2: { angle: 1.02, bend: 0.7 },
        arm2: { angle: 2.17, bend: 0.8 }
    },
    walkFrame3: {
        torsoLean: 0.07,
        dynamicHipOffsetYFactor: 0,
        leg1: { angle: 1.67, bend: 0.85 },
        arm1: { angle: 1.47, bend: 0.9 },
        leg2: { angle: 1.47, bend: 0.85 },
        arm2: { angle: 1.67, bend: 0.9 }
    },
    punch: {
        torsoLean: -0.5,
        arm1: { angle: 0.25, bend: 0.25 },
        arm2: { angle: 2.37, bend: 1.5 },
        leg1: { angle: 0.95, bend: 0.58 },
        leg2: { angle: 1.48, bend: 0.8 }
    },
    kick: {
        torsoLean: 0.15,
        arm1: { angle: 2.43, bend: 0.8 },
        arm2: { angle: 0.14, bend: 1.46 },
        leg1: { angle: -0.29, bend: 0.3 },
        leg2: { angle: 1.62, bend: 0.49 }
    },
    jump: {
        torsoLean: 0.03,
        arm1: { angle: 1.04, bend: 0.76 },
        arm2: { angle: 0.61, bend: 0.66 },
        leg1: { angle: 2.64, bend: 1.2 },
        leg2: { angle: 0, bend: 0.62 }
    }
};

export function clonePoses(poses = DEFAULT_PLAYER_POSES) {
    return JSON.parse(JSON.stringify(poses));
}

let nextEntityId = 1;

export class Stickman {
    constructor(worldX, y, width, height, color, health, isPlayer = false, rng = Math.random) {
        this.id = nextEntityId++;
        this.x = worldX;
        this.y = y;
        this.worldX = worldX;
        this.width = width;
        this.height = height;
        this.color = color;
        this.originalColor = color;
        this.health = health;
        this.maxHealth = health;
        this.isPlayer = isPlayer;
        this.dxScreen = 0;
        this.knockbackVx = 0;
        this.dy = 0;
        this.speed = isPlayer ? 5 : rng() * 1.0 + 1.5;
        this.jumpPower = 17;
        this.isJumping = false;
        this.onGround = false;
        this.direction = 'right';
        this.isMoving = false;
        this.animFrame = 0;
        this.animTimer = 0;
        this.animSpeed = 90;
        this.isPunching = false;
        this.punchDuration = 220;
        this.punchTimer = 0;
        this.isKicking = false;
        this.kickDuration = 350;
        this.kickTimer = 0;
        this.isAttacking = false;
        this.aggroRange = 450;
        this.attackCooldown = 0;
        this.maxAttackCooldown = 800 + rng() * 700;
        this.hitFlashTimer = 0;
        this.busHitCooldown = 0;
        this.hitTargets = new Set();
        this.points = 10;
        this.damage = 10;
        this.recalculateProportions();
    }

    recalculateProportions() {
        if (typeof this.height !== 'number' || Number.isNaN(this.height) || this.height <= 0) {
            this.headRadius = 10;
            this.internalHeadCenterY = 10;
            this.internalNeckBaseY = 20;
            this.internalTorsoLength = 30;
            this.internalHipCenterY = 50;
            this.internalShoulderY = 25;
            this.armLength = 25;
            this.legLength = 30;
            return;
        }
        this.headRadius = this.height * 0.1;
        this.internalHeadCenterY = this.headRadius;
        this.internalNeckBaseY = this.internalHeadCenterY + this.headRadius;
        this.internalTorsoLength = this.height * 0.35;
        this.internalHipCenterY = this.internalNeckBaseY + this.internalTorsoLength;
        this.internalShoulderY = this.internalNeckBaseY + this.height * 0.05;
        this.armLength = this.height * 0.33;
        this.legLength = this.height - this.internalHipCenterY;
        if (this.legLength <= this.height * 0.2) {
            this.legLength = this.height * 0.4;
            this.internalHipCenterY = this.height - this.legLength;
        }
    }

    getActivePoseKey() {
        if (this.isPunching) return 'punch';
        if (this.isKicking) return 'kick';
        if (this.isJumping) return 'jump';
        if (this.isMoving && this.onGround) return `walkFrame${this.animFrame}`;
        if (this.onGround) return 'fightingStance';
        return 'jump';
    }

    jump() {
        if (this.onGround && !this.isJumping) {
            this.dy = -this.jumpPower;
            this.isJumping = true;
            this.onGround = false;
            return true;
        }
        return false;
    }

    punch() {
        if (!this.isPunching && !this.isKicking && this.onGround) {
            this.isPunching = true;
            this.punchTimer = this.punchDuration;
            this.animFrame = 0;
            this.hitTargets.clear();
            return true;
        }
        return false;
    }

    kick() {
        if (!this.isKicking && !this.isPunching && this.onGround) {
            this.isKicking = true;
            this.kickTimer = this.kickDuration;
            this.animFrame = 0;
            this.hitTargets.clear();
            return true;
        }
        return false;
    }

    update(deltaTime, ctx) {
        const dtMs = deltaTime * 1000;
        const { player, cameraX, canvasWidth, canvasHeight, groundOffset, gravity, rng } = ctx;
        this.aggroRange = canvasWidth ? canvasWidth * 0.85 : 450;

        if (this.hitFlashTimer > 0) {
            this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dtMs);
            this.color = this.hitFlashTimer > 0 ? '#FF4444' : this.originalColor;
        }

        if (this.busHitCooldown > 0) {
            this.busHitCooldown = Math.max(0, this.busHitCooldown - dtMs);
        }

        if (!this.isPlayer) {
            const distToPlayerWorldX = player.worldX - this.worldX;
            const absDistToPlayerWorldX = Math.abs(distToPlayerWorldX);
            this.isMoving = false;

            if (this.attackCooldown > 0) {
                this.attackCooldown = Math.max(0, this.attackCooldown - dtMs);
            }

            if (absDistToPlayerWorldX < this.aggroRange && this.attackCooldown <= 0) {
                this.direction = distToPlayerWorldX > 0 ? 'right' : 'left';
                if (absDistToPlayerWorldX > this.width * 1.2 && !this.isPunching && !this.isKicking) {
                    this.isMoving = true;
                }
            } else if (this.attackCooldown <= 0) {
                if (rng() < 0.005) {
                    this.isMoving = !this.isMoving;
                }
                if (rng() < 0.002) {
                    this.direction = rng() < 0.5 ? 'left' : 'right';
                }
            }

            if (this.isMoving && !this.isPunching && !this.isKicking) {
                const moveX = this.speed * (this.direction === 'right' ? 1 : -1) * deltaTime * 60;
                this.worldX += moveX;
            }

            const screenX = this.worldX - cameraX;
            if (screenX < -this.width * 10 || screenX > canvasWidth + this.width * 10) {
                return { shouldRemove: true };
            }
        } else {
            const totalDx = (this.dxScreen + this.knockbackVx) * deltaTime * 60;
            this.x += totalDx;
            this.worldX += totalDx;
            if (Math.abs(this.knockbackVx) > 0.1) {
                this.knockbackVx *= Math.pow(0.82, deltaTime * 60);
            } else {
                this.knockbackVx = 0;
            }
        }

        // Common gravity & ground collision
        this.dy += gravity * deltaTime * 60;
        this.y += this.dy * deltaTime * 60;
        this.onGround = false;

        const floorY = canvasHeight - groundOffset - this.height;
        if (this.y >= floorY) {
            this.y = floorY;
            this.dy = 0;
            this.isJumping = false;
            this.onGround = true;
        }

        if (this.isPlayer) {
            if (this.x < 0) {
                const delta = -this.x;
                this.x = 0;
                this.worldX += delta;
            }
            if (this.x + this.width > canvasWidth) {
                const delta = this.x + this.width - canvasWidth;
                this.x = canvasWidth - this.width;
                this.worldX -= delta;
            }
        }

        // Walk cycle animation
        if (this.isMoving && this.onGround && !this.isPunching && !this.isKicking) {
            this.animTimer += dtMs;
            if (this.animTimer >= this.animSpeed) {
                this.animTimer = 0;
                this.animFrame = (this.animFrame + 1) % 4;
            }
        } else if (!this.isMoving && this.onGround) {
            this.animFrame = 0;
            this.animTimer = 0;
        }

        // Attack timers
        if (this.isPunching) {
            this.punchTimer -= dtMs;
            if (this.punchTimer <= 0) {
                this.punchTimer = 0;
                this.isPunching = false;
                this.isAttacking = false;
                this.hitTargets.clear();
            }
        }
        if (this.isKicking) {
            this.kickTimer -= dtMs;
            if (this.kickTimer <= 0) {
                this.kickTimer = 0;
                this.isKicking = false;
                this.isAttacking = false;
                this.hitTargets.clear();
            }
        }

        return { shouldRemove: false };
    }
}

export class Helicopter {
    constructor(startX, startY, direction, rng = Math.random) {
        this.width = 100;
        this.height = 40;
        this.worldX = startX;
        this.y = startY;
        this.speed = 2.2 + rng() * 0.8;
        // 1: right-to-left (nose left), -1: left-to-right (nose right)
        this.direction = direction;
        this.isPresentDropped = false;
        this.dropAttempted = false;
        this.rotorAngle = 0;
        this.rotorSpeed = 0.7;
        this.tailRotorAngle = 0;
        this.tailRotorSpeed = 1.1;
    }

    update(deltaTime, ctx) {
        const { cameraX, canvasWidth, player } = ctx;
        this.worldX -= this.direction * this.speed * deltaTime * 60;
        this.rotorAngle += this.rotorSpeed;
        this.tailRotorAngle += this.tailRotorSpeed;

        let dropBonus = null;
        if (!this.isPresentDropped && !this.dropAttempted) {
            const currentScreenX = this.worldX - cameraX;
            const playerScreenX = player.x;
            const helicopterMidPoint = currentScreenX + this.width / 2;
            const helicopterOnScreen = currentScreenX < canvasWidth && currentScreenX + this.width > 0;
            const playerOnScreen = playerScreenX < canvasWidth && playerScreenX + player.width > 0;

            if (helicopterOnScreen && playerOnScreen) {
                const screenMidX = canvasWidth / 2;
                if (Math.abs(helicopterMidPoint - screenMidX) < this.width * 0.5) {
                    dropBonus = {
                        worldX: this.worldX + this.width / 2,
                        y: this.y + this.height
                    };
                    this.isPresentDropped = true;
                    this.dropAttempted = true;
                }
            }
        }

        const screenX = this.worldX - cameraX;
        const offScreen =
            (this.direction === 1 && screenX + this.width < -150) ||
            (this.direction === -1 && screenX > canvasWidth + 150);

        return { dropBonus, offScreen };
    }
}

export class HealthBonus {
    constructor(startX, startY, rng = Math.random) {
        this.worldX = startX;
        this.y = startY;
        this.width = 15;
        this.height = 15;
        this.speedY = 0.3 + rng() * 0.3;
        this.glideXFactor = (rng() - 0.5) * 0.3;
        this.rotation = 0;
        this.rotationSpeed = (rng() - 0.5) * 0.03;
        this.onGround = false;
        this.color = '#FFD700';
        this.bowColor = '#FF6347';
        this.hasParachute = true;
        this.parachuteColor = '#ADD8E6';
        this.parachuteWidth = this.width * 2.5;
        this.parachuteHeight = this.height * 1.5;
    }

    update(deltaTime, ctx) {
        const { canvasHeight, groundOffset, gravity } = ctx;
        if (!this.onGround) {
            if (this.hasParachute) {
                this.speedY += gravity * 0.02 * deltaTime * 60;
                this.speedY = Math.min(this.speedY, 1.5);
            } else {
                this.speedY += gravity * 0.07 * deltaTime * 60;
            }
            this.y += this.speedY * deltaTime * 60;
            this.worldX += this.glideXFactor * deltaTime * 60;
            this.rotation += this.rotationSpeed * deltaTime * 60;

            if (this.y + this.height >= canvasHeight - groundOffset) {
                this.y = canvasHeight - groundOffset - this.height;
                this.onGround = true;
                this.hasParachute = false;
                this.speedY = 0;
                this.glideXFactor = 0;
                this.rotationSpeed = 0;
                this.rotation = 0;
            }
        }
    }
}

export class Bus {
    constructor(cameraX, canvasWidth, canvasHeight, groundOffset = GROUND_OFFSET, rng = Math.random) {
        this.width = BUS_WIDTH;
        this.height = BUS_HEIGHT;
        this.worldX = canvasWidth > 0 ? cameraX + canvasWidth + this.width : 0;
        this.y = canvasHeight > 0 ? canvasHeight - groundOffset - this.height : 0;
        this.speed = 3.5;
        this.state = 'entering';
        this.color = '#4444FF';
        this.wheelColor = '#222222';
        this.wheelRadius = 10;
        this.passengersToDeploy = Math.floor(rng() * 2) + 2;
        this.deployedCount = 0;
        this.deployTimer = 0;
        this.deployInterval = 600;
        this.stopPosition = cameraX + canvasWidth / 2 - this.width / 2;
    }

    update(deltaTime, ctx) {
        const dtMs = deltaTime * 1000;
        const { cameraX, canvasWidth, canvasHeight, groundOffset, player, rng } = ctx;
        if (!canvasWidth || !canvasHeight) return { spawnMobRequest: null, done: false };

        this.stopPosition = cameraX + canvasWidth / 2 - this.width / 2;
        let spawnMobRequest = null;

        if (this.state === 'entering') {
            this.worldX -= this.speed * deltaTime * 60;
            if (this.worldX <= this.stopPosition) {
                this.worldX = this.stopPosition;
                this.state = 'stopped';
                this.deployTimer = this.deployInterval;
            }
        } else if (this.state === 'stopped' || this.state === 'deploying') {
            this.state = 'deploying';
            this.deployTimer -= dtMs;
            if (this.deployTimer <= 0 && this.deployedCount < this.passengersToDeploy) {
                const mobHeight = DOOR_HEIGHT * (rng() * 0.15 + 0.85);
                const spawnX = this.worldX + this.width * 0.7;
                const spawnY = canvasHeight - groundOffset - mobHeight;
                spawnMobRequest = {
                    worldX: spawnX,
                    y: spawnY,
                    height: mobHeight,
                    direction: player.worldX < spawnX ? 'left' : 'right'
                };
                this.deployedCount++;
                this.deployTimer = this.deployInterval;
            }
            if (this.deployedCount >= this.passengersToDeploy) {
                this.state = 'leaving';
            }
        } else if (this.state === 'leaving') {
            this.worldX -= this.speed * deltaTime * 60;
            if (this.worldX + this.width < cameraX - 100) {
                return { spawnMobRequest: null, done: true };
            }
        }

        const done = this.worldX + this.width < cameraX - 200;
        return { spawnMobRequest, done };
    }
}

export class SSFGame {
    constructor({ width = 600, height = 400, rng = Math.random } = {}) {
        this.rng = rng;
        this.width = width;
        this.height = height;
        this.gravity = GRAVITY;
        this.groundOffset = GROUND_OFFSET;
        this.scrollThresholdLeft = width / 3;
        this.scrollThresholdRight = (width * 2) / 3;

        this.playerEditablePoses = clonePoses(DEFAULT_PLAYER_POSES);
        this.currentEditingPoseKey = 'fightingStance';
        this.isEditorActive = false;
        this._savedPlayerPoseState = null;

        this.keys = { ArrowLeft: false, ArrowRight: false, Space: false };
        this.player = new Stickman(width / 3, height - this.groundOffset - 80, 20, 80, '#00FF00', 100, true, this.rng);
        this.mobs = [];
        this.particles = [];
        this.bloodPools = [];
        this.buildings = [];
        this.bus = null;
        this.busEventTimer = 0;
        this.helicopters = [];
        this.healthBonuses = [];
        this.helicopterSpawnTimer = HELICOPTER_SPAWN_INTERVAL / 3;
        this.nextHelicopterDirection = 1;

        this.cameraX = 0;
        this.score = 0;
        this.gameOver = false;
        this.gameOverMessage = '';
        this.gamePaused = false;

        this.reset();
    }

    resize(width, height) {
        if (!width || !height || width <= 0 || height <= 0) return false;
        this.width = width;
        this.height = height;
        this.scrollThresholdLeft = width / 3;
        this.scrollThresholdRight = (width * 2) / 3;

        if (this.player) {
            this.player.height = 80;
            this.player.y = this.height - this.groundOffset - this.player.height;
            this.player.recalculateProportions();
            if (this.player.x + this.player.width > this.width) {
                this.player.x = this.width - this.player.width;
            }
            if (this.player.x < 0) this.player.x = 0;
            this.player.worldX = this.player.x + this.cameraX;
        }
        if (this.buildings.length === 0) {
            this.initBackground();
        }
        return true;
    }

    reset() {
        this.gameOver = false;
        this.gameOverMessage = '';
        this.gamePaused = false;
        this.isEditorActive = false;
        this._savedPlayerPoseState = null;
        this.score = 0;
        this.cameraX = 0;
        this.keys = { ArrowLeft: false, ArrowRight: false, Space: false };

        this.player.maxHealth = 100;
        this.player.health = this.player.maxHealth;
        this.player.x = this.width / 3;
        this.player.worldX = this.player.x;
        this.player.height = 80;
        this.player.y = this.height - this.groundOffset - this.player.height;
        this.player.recalculateProportions();
        this.player.dxScreen = 0;
        this.player.knockbackVx = 0;
        this.player.dy = 0;
        this.player.isJumping = false;
        this.player.isKicking = false;
        this.player.isPunching = false;
        this.player.punchTimer = 0;
        this.player.kickTimer = 0;
        this.player.isAttacking = false;
        this.player.hitTargets.clear();
        this.player.hitFlashTimer = 0;
        this.player.busHitCooldown = 0;
        this.player.direction = 'right';
        this.player.color = this.player.originalColor;
        this.player.onGround = true;
        this.player.animFrame = 0;
        this.player.animTimer = 0;
        this.player.isMoving = false;

        this.mobs = [];
        this.particles = [];
        this.bloodPools = [];
        this.bus = null;
        this.busEventTimer = 0;
        this.helicopters = [];
        this.healthBonuses = [];
        this.helicopterSpawnTimer = HELICOPTER_SPAWN_INTERVAL / 3;
        this.nextHelicopterDirection = 1;

        this.initBackground();
    }

    setKey(keyName, pressed) {
        if (keyName in this.keys) {
            this.keys[keyName] = Boolean(pressed);
        }
    }

    triggerPunch() {
        if (this.gameOver || this.gamePaused || this.isEditorActive) return false;
        return this.player.punch();
    }

    triggerKick() {
        if (this.gameOver || this.gamePaused || this.isEditorActive) return false;
        return this.player.kick();
    }

    togglePause() {
        if (this.gameOver) return this.gamePaused;
        if (this.isEditorActive) {
            this.setEditorActive(false);
            return this.gamePaused;
        }
        this.gamePaused = !this.gamePaused;
        return this.gamePaused;
    }

    _applyEditorPreviewPose(poseKey) {
        this.player.isPunching = poseKey === 'punch';
        this.player.isKicking = poseKey === 'kick';
        this.player.isJumping = poseKey === 'jump';
        this.player.isMoving = poseKey.startsWith('walkFrame');
        this.player.animFrame = this.player.isMoving ? parseInt(poseKey.slice(-1), 10) || 0 : 0;
        this.player.onGround = poseKey !== 'jump';
        this.player.direction = 'right';
    }

    setEditorActive(active) {
        const nextState = Boolean(active);
        if (nextState === this.isEditorActive) return this.isEditorActive;

        if (nextState) {
            this._savedPlayerPoseState = {
                isPunching: this.player.isPunching,
                isKicking: this.player.isKicking,
                isJumping: this.player.isJumping,
                isMoving: this.player.isMoving,
                animFrame: this.player.animFrame,
                onGround: this.player.onGround,
                direction: this.player.direction
            };
            this.isEditorActive = true;
            this.gamePaused = true;
            this.keys = { ArrowLeft: false, ArrowRight: false, Space: false };
            this._applyEditorPreviewPose(this.currentEditingPoseKey);
        } else {
            this.isEditorActive = false;
            this.gamePaused = false;
            if (this._savedPlayerPoseState) {
                Object.assign(this.player, this._savedPlayerPoseState);
                this._savedPlayerPoseState = null;
            } else {
                this.player.isPunching = false;
                this.player.isKicking = false;
                this.player.isJumping = false;
                this.player.isMoving = false;
                this.player.onGround = true;
            }
        }
        return this.isEditorActive;
    }

    selectEditingPose(poseKey) {
        if (!this.playerEditablePoses[poseKey]) return null;
        this.currentEditingPoseKey = poseKey;
        if (this.isEditorActive) {
            this._applyEditorPreviewPose(poseKey);
        }
        return this.playerEditablePoses[poseKey];
    }

    updateEditingPose(patch) {
        const pose = this.playerEditablePoses[this.currentEditingPoseKey];
        if (!pose || !patch) return null;

        if (typeof patch.torsoLean === 'number' && !Number.isNaN(patch.torsoLean)) {
            pose.torsoLean = patch.torsoLean;
        }
        for (const limb of ['arm1', 'arm2', 'leg1', 'leg2']) {
            if (patch[limb]) {
                if (typeof patch[limb].angle === 'number' && !Number.isNaN(patch[limb].angle)) {
                    pose[limb].angle = patch[limb].angle;
                }
                if (typeof patch[limb].bend === 'number' && !Number.isNaN(patch[limb].bend)) {
                    pose[limb].bend = patch[limb].bend;
                }
            }
        }
        if (this.isEditorActive) {
            this._applyEditorPreviewPose(this.currentEditingPoseKey);
        }
        return pose;
    }

    resetEditingPose(poseKey = this.currentEditingPoseKey) {
        if (!DEFAULT_PLAYER_POSES[poseKey]) return null;
        this.playerEditablePoses[poseKey] = JSON.parse(JSON.stringify(DEFAULT_PLAYER_POSES[poseKey]));
        if (this.isEditorActive && poseKey === this.currentEditingPoseKey) {
            this._applyEditorPreviewPose(poseKey);
        }
        return this.playerEditablePoses[poseKey];
    }

    exportPosesJson() {
        return JSON.stringify(this.playerEditablePoses, null, 2);
    }

    createBuilding(xPos) {
        if (!this.height || this.height <= 0) return null;
        const width = this.rng() * (BUILDING_WIDTH_MAX - BUILDING_WIDTH_MIN) + BUILDING_WIDTH_MIN;
        const height = this.rng() * (BUILDING_HEIGHT_MAX - BUILDING_HEIGHT_MIN) + BUILDING_HEIGHT_MIN;
        const yPos = this.height - this.groundOffset - height;
        const color = `rgb(${Math.floor(this.rng() * 50)}, ${Math.floor(this.rng() * 100 + 50)}, ${Math.floor(this.rng() * 50)})`;
        const building = { worldX: xPos, y: yPos, width, height, color, windows: [], doors: [] };

        for (let wy = 20; wy < height - WINDOW_SIZE - 20; wy += WINDOW_SIZE + 20 + this.rng() * 10) {
            for (let wx = 20; wx < width - WINDOW_SIZE - 20; wx += WINDOW_SIZE + 40 + this.rng() * 20) {
                if (this.rng() > 0.3) {
                    building.windows.push({ x: wx, y: wy, w: WINDOW_SIZE, h: WINDOW_SIZE });
                }
            }
        }

        if (this.rng() > 0.25) {
            const doorX = (width - DOOR_WIDTH) * this.rng();
            building.doors.push({
                x: doorX,
                y: height - DOOR_HEIGHT,
                w: DOOR_WIDTH,
                h: DOOR_HEIGHT,
                worldX: building.worldX + doorX,
                worldY: yPos + height - DOOR_HEIGHT,
                canSpawn: true,
                spawnCooldown: 1500 + this.rng() * 2000,
                spawnInterval: 5000 + this.rng() * 5000
            });
        }
        return building;
    }

    initBackground() {
        this.buildings = [];
        let currentX = -200;
        if (!this.width || !this.height) return;
        while (currentX < this.width + 400) {
            const b = this.createBuilding(currentX);
            if (b) {
                this.buildings.push(b);
                currentX += b.width + this.rng() * 50 + 20;
            } else {
                currentX += BUILDING_WIDTH_MIN;
            }
        }
    }

    spawnMob(worldX, worldY, mobHeight = 60, typeIndex = null) {
        const idx =
            typeIndex !== null && MOB_TYPES[typeIndex]
                ? typeIndex
                : Math.floor(this.rng() * MOB_TYPES.length);
        const type = MOB_TYPES[idx];
        const mobWidth = mobHeight * type.widthScale;
        const mob = new Stickman(worldX, worldY, mobWidth, mobHeight, type.color, type.health, false, this.rng);
        mob.points = type.points;
        mob.damage = type.damage;
        mob.direction = this.player.worldX > mob.worldX ? 'right' : 'left';
        mob.onGround = true;
        this.mobs.push(mob);
        return mob;
    }

    removeMob(mobToRemove) {
        this.mobs = this.mobs.filter(m => m !== mobToRemove);
    }

    createParticles(x, y, color = '#FF0000', count = PARTICLE_COUNT_ON_HIT) {
        for (let i = 0; i < count; i++) {
            this.particles.push({
                x,
                y,
                dx: (this.rng() - 0.5) * 5,
                dy: (this.rng() - 0.5) * 4 - 2,
                size: this.rng() * 2.5 + 1,
                color,
                life: PARTICLE_LIFESPAN * (this.rng() * 0.5 + 0.75),
                initialLife: PARTICLE_LIFESPAN
            });
        }
    }

    createBloodPool(worldX, groundY) {
        if (!this.height) return;
        this.bloodPools.push({
            worldX,
            y: groundY,
            currentSize: 2,
            maxSize: BLOOD_POOL_MAX_SIZE * (this.rng() * 0.5 + 0.5),
            life: BLOOD_POOL_LIFESPAN,
            initialLife: BLOOD_POOL_LIFESPAN,
            color: 'rgba(180, 0, 0, 0.7)'
        });
    }

    damageCharacter(target, amount, attackerDirection) {
        target.health -= amount;
        const impactX = (target.isPlayer ? target.x : target.worldX - this.cameraX) + target.width / 2;
        const impactY = target.y + target.height / 2;
        this.createParticles(impactX, impactY, '#FF0000');
        if (this.height > 0) {
            this.createBloodPool(target.worldX + target.width / 2, this.height - this.groundOffset + this.rng() * 4 - 2);
        }

        target.hitFlashTimer = HIT_FLASH_DURATION_MS;
        target.color = '#FF4444';

        if (target.health <= 0) {
            target.health = 0;
            if (target.isPlayer) {
                this.triggerGameOver('Player defeated!');
            } else {
                this.score += target.points || 10;
                this.removeMob(target);
            }
            return;
        }

        if (!target.isPlayer) {
            const knockbackStrength = attackerDirection === target.direction ? 4 : 7;
            target.worldX += attackerDirection === 'right' ? knockbackStrength : -knockbackStrength;
            target.dy = -3;
            target.isPunching = false;
            target.isKicking = false;
            target.isAttacking = false;
            target.attackCooldown = 500;
        }
    }

    triggerGameOver(message) {
        this.gameOver = true;
        this.gameOverMessage = message;
    }

    _processInput(deltaTime) {
        this.player.dxScreen = 0;
        let worldMovement = 0;
        let playerWantsToMove = false;

        if (this.keys.ArrowLeft) {
            this.player.direction = 'left';
            playerWantsToMove = true;
            if (this.player.x > this.scrollThresholdLeft || this.cameraX <= 0) {
                this.player.dxScreen = -this.player.speed;
            } else if (this.cameraX > 0) {
                worldMovement = -WORLD_SCROLL_SPEED * deltaTime * 60;
            }
        }
        if (this.keys.ArrowRight) {
            this.player.direction = 'right';
            playerWantsToMove = true;
            if (this.player.x < this.scrollThresholdRight - this.player.width) {
                this.player.dxScreen = this.player.speed;
            } else {
                worldMovement = WORLD_SCROLL_SPEED * deltaTime * 60;
            }
        }

        this.player.isMoving =
            playerWantsToMove && (Math.abs(this.player.dxScreen) > 0.01 || Math.abs(worldMovement) > 0.01);

        if (worldMovement !== 0) {
            this.cameraX += worldMovement;
            this.player.worldX += worldMovement;
            if (this.cameraX < 0) {
                const overshoot = this.cameraX;
                this.cameraX = 0;
                this.player.worldX -= overshoot;
            }
        }

        if (this.keys.Space && this.player.onGround && !this.player.isJumping) {
            this.player.jump();
            this.keys.Space = false;
        }
    }

    _updateBackgroundAndSpawn(deltaTime) {
        if (!this.width || !this.height) return;
        let minWorldX = Infinity;
        let maxWorldX = -Infinity;
        for (const b of this.buildings) {
            minWorldX = Math.min(minWorldX, b.worldX);
            maxWorldX = Math.max(maxWorldX, b.worldX + b.width);
        }

        this.buildings = this.buildings.filter(b => b.worldX + b.width - this.cameraX > -(BUILDING_WIDTH_MAX * 2));

        if (maxWorldX - this.cameraX < this.width + BUILDING_WIDTH_MAX + 200) {
            const startX = Number.isFinite(maxWorldX) ? maxWorldX + this.rng() * 50 + 20 : this.cameraX + this.width;
            const newBuilding = this.createBuilding(startX);
            if (newBuilding) this.buildings.push(newBuilding);
        }
        if (minWorldX - this.cameraX > -BUILDING_WIDTH_MIN - 200 && this.cameraX > 0) {
            const newBuildingWidth = this.rng() * (BUILDING_WIDTH_MAX - BUILDING_WIDTH_MIN) + BUILDING_WIDTH_MIN;
            const newBuilding = this.createBuilding(minWorldX - newBuildingWidth - (this.rng() * 50 + 20));
            if (newBuilding) this.buildings.unshift(newBuilding);
        }

        for (const b of this.buildings) {
            for (const door of b.doors) {
                if (!door.canSpawn) continue;
                door.spawnCooldown -= deltaTime * 1000;
                if (door.spawnCooldown <= 0) {
                    const doorScreenX = door.worldX - this.cameraX;
                    if (doorScreenX > -door.w && doorScreenX < this.width + door.w) {
                        if (this.rng() < 0.55 && this.mobs.length < 7) {
                            const mobHeight = DOOR_HEIGHT * (this.rng() * 0.15 + 0.9);
                            this.spawnMob(door.worldX + door.w / 2, this.height - this.groundOffset - mobHeight, mobHeight);
                            door.spawnCooldown = door.spawnInterval * (0.5 + this.rng());
                        } else {
                            door.spawnCooldown = 1200;
                        }
                    } else {
                        door.spawnCooldown = 800;
                    }
                }
            }
        }
    }

    _updateSpecialEvents(deltaTime, simCtx) {
        if (!this.bus) {
            this.busEventTimer += deltaTime * 1000;
            if (this.busEventTimer >= BUS_EVENT_INTERVAL) {
                this.bus = new Bus(this.cameraX, this.width, this.height, this.groundOffset, this.rng);
                this.busEventTimer = 0;
            }
        } else {
            const res = this.bus.update(deltaTime, simCtx);
            if (res.spawnMobRequest) {
                const req = res.spawnMobRequest;
                const mob = this.spawnMob(req.worldX, req.y, req.height);
                mob.direction = req.direction;
            }
            if (res.done) {
                this.bus = null;
            }
        }

        this.helicopterSpawnTimer -= deltaTime * 1000;
        if (this.helicopterSpawnTimer <= 0 && this.helicopters.length < 1) {
            const startY = this.height * 0.05 + this.rng() * (this.height * 0.1);
            const startX =
                this.nextHelicopterDirection === 1
                    ? this.cameraX + this.width + 100
                    : this.cameraX - 200;
            this.helicopters.push(new Helicopter(startX, startY, this.nextHelicopterDirection, this.rng));
            this.nextHelicopterDirection *= -1;
            this.helicopterSpawnTimer = HELICOPTER_SPAWN_INTERVAL + (this.rng() * 10000 - 5000);
        }

        for (let i = this.helicopters.length - 1; i >= 0; i--) {
            const res = this.helicopters[i].update(deltaTime, simCtx);
            if (res.dropBonus) {
                this.healthBonuses.push(new HealthBonus(res.dropBonus.worldX, res.dropBonus.y, this.rng));
            }
            if (res.offScreen) {
                this.helicopters.splice(i, 1);
            }
        }

        for (let i = this.healthBonuses.length - 1; i >= 0; i--) {
            this.healthBonuses[i].update(deltaTime, simCtx);
            if (this.healthBonuses[i].y > this.height + 50) {
                this.healthBonuses.splice(i, 1);
            }
        }
    }

    _checkCollisions() {
        const snapshotMobs = [...this.mobs];
        for (const mob of snapshotMobs) {
            if (mob.health <= 0) continue;

            const mobScreenX = mob.worldX - this.cameraX;

            // Player attacks mob (at most once per swing per mob!)
            if ((this.player.isPunching || this.player.isKicking) && !this.player.hitTargets.has(mob.id)) {
                const isPunch = this.player.isPunching;
                const reach = isPunch ? this.player.armLength * 0.6 : this.player.legLength * 0.7;
                const attackWidth = isPunch ? 35 : 45;
                const attackHeight = isPunch ? 30 : 35;
                const attackOriginY =
                    this.player.y + (isPunch ? this.player.internalShoulderY : this.player.internalHipCenterY);

                const hitbox = {
                    x:
                        this.player.direction === 'right'
                            ? this.player.x + this.player.width * 0.3
                            : this.player.x + this.player.width * 0.7 - attackWidth - reach,
                    y: attackOriginY - attackHeight / 2,
                    width: attackWidth + reach,
                    height: attackHeight
                };

                if (
                    mobScreenX < hitbox.x + hitbox.width &&
                    mobScreenX + mob.width > hitbox.x &&
                    mob.y < hitbox.y + hitbox.height &&
                    mob.y + mob.height > hitbox.y
                ) {
                    this.player.hitTargets.add(mob.id);
                    this.damageCharacter(mob, isPunch ? 15 : 25, this.player.direction);
                    if (mob.health > 0 && mob.onGround && this.rng() < 0.15) {
                        mob.jump();
                    }
                    if (mob.health <= 0) continue;
                }
            }

            // Mob decision to attack
            const distToPlayerWorldX = this.player.worldX - mob.worldX;
            const absDistToPlayerWorldX = Math.abs(distToPlayerWorldX);
            const distToPlayerY = Math.abs(mob.y - this.player.y);

            if (
                absDistToPlayerWorldX < mob.width + 60 &&
                distToPlayerY < mob.height * 0.9 &&
                mob.attackCooldown <= 0 &&
                mob.onGround &&
                !mob.isAttacking &&
                !mob.isPunching &&
                !mob.isKicking
            ) {
                if (this.rng() < 0.055) {
                    mob.isAttacking = true;
                    mob.direction = distToPlayerWorldX > 0 ? 'right' : 'left';
                    if (this.rng() < 0.65) {
                        mob.isPunching = true;
                        mob.punchTimer = mob.punchDuration;
                    } else {
                        mob.isKicking = true;
                        mob.kickTimer = mob.kickDuration;
                    }
                    mob.attackCooldown = mob.maxAttackCooldown;
                }
            }

            // Mob attack execution
            if (mob.isPunching || mob.isKicking) {
                const isMobPunch = mob.isPunching;
                const mobReach = isMobPunch ? mob.armLength * 0.6 : mob.legLength * 0.7;
                const mobAttackWidth = isMobPunch ? 30 : 40;
                const mobAttackHeight = isMobPunch ? 25 : 30;
                const mobAttackOriginY = mob.y + (isMobPunch ? mob.internalShoulderY : mob.internalHipCenterY);

                const mobHitbox = {
                    x:
                        mob.direction === 'right'
                            ? mobScreenX + mob.width * 0.3
                            : mobScreenX + mob.width * 0.7 - mobAttackWidth - mobReach,
                    y: mobAttackOriginY - mobAttackHeight / 2,
                    width: mobAttackWidth + mobReach,
                    height: mobAttackHeight
                };

                if (
                    this.player.x < mobHitbox.x + mobHitbox.width &&
                    this.player.x + this.player.width > mobHitbox.x &&
                    this.player.y < mobHitbox.y + mobHitbox.height &&
                    this.player.y + this.player.height > mobHitbox.y
                ) {
                    this.damageCharacter(this.player, mob.damage || (isMobPunch ? 8 : 12), mob.direction);
                    if (isMobPunch) {
                        mob.punchTimer = 0;
                        mob.isPunching = false;
                    } else {
                        mob.kickTimer = 0;
                        mob.isKicking = false;
                    }
                    mob.isAttacking = false;
                }
                if ((isMobPunch && mob.punchTimer <= 0) || (!isMobPunch && mob.kickTimer <= 0)) {
                    mob.isAttacking = false;
                    mob.isPunching = false;
                    mob.isKicking = false;
                }
            }

            // Basic body separation pushing
            if (
                mobScreenX < this.player.x + this.player.width &&
                mobScreenX + mob.width > this.player.x &&
                mob.y < this.player.y + this.player.height &&
                mob.y + mob.height > this.player.y &&
                !mob.isAttacking &&
                !mob.isPunching &&
                !mob.isKicking &&
                !this.player.isPunching &&
                !this.player.isKicking
            ) {
                const pushBack = 0.2;
                if (this.player.worldX < mob.worldX) {
                    this.player.worldX -= pushBack;
                    this.player.x -= pushBack;
                    mob.worldX += pushBack;
                } else {
                    this.player.worldX += pushBack;
                    this.player.x += pushBack;
                    mob.worldX -= pushBack;
                }
            }
        }

        // Health bonus pickups
        for (let i = this.healthBonuses.length - 1; i >= 0; i--) {
            const bonus = this.healthBonuses[i];
            if (!bonus.onGround) continue;
            const bonusScreenX = bonus.worldX - this.cameraX;
            if (
                this.player.x < bonusScreenX + bonus.width &&
                this.player.x + this.player.width > bonusScreenX &&
                this.player.y < bonus.y + bonus.height &&
                this.player.y + this.player.height > bonus.y
            ) {
                this.player.health = Math.min(
                    this.player.maxHealth,
                    this.player.health + this.player.maxHealth * HEALTH_BONUS_RATIO
                );
                this.createParticles(bonusScreenX + bonus.width / 2, bonus.y + bonus.height / 2, '#FFFF00', 10);
                this.healthBonuses.splice(i, 1);
            }
        }

        // Player collides with Bus (respects invulnerability cooldown so it isn't a 2-frame instant KO)
        if (
            this.bus &&
            this.player.busHitCooldown <= 0 &&
            (this.bus.state === 'entering' || this.bus.state === 'leaving' || this.bus.state === 'stopped')
        ) {
            const busScreenX = this.bus.worldX - this.cameraX;
            if (
                this.player.x < busScreenX + this.bus.width &&
                this.player.x + this.player.width > busScreenX &&
                this.player.y < this.bus.y + this.bus.height &&
                this.player.y + this.player.height > this.bus.y
            ) {
                this.player.busHitCooldown = BUS_HIT_COOLDOWN_MS;
                this.damageCharacter(
                    this.player,
                    BUS_HIT_DAMAGE,
                    this.bus.worldX < this.player.worldX ? 'left' : 'right'
                );
                this.player.dy = -8;
                this.player.onGround = false;
                this.player.knockbackVx = this.player.x < busScreenX + this.bus.width / 2 ? -12 : 12;
            }
        }
    }

    _updateParticles(deltaTime) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.dy += this.gravity * 0.3 * deltaTime * 60;
            p.x += p.dx * deltaTime * 60;
            p.y += p.dy * deltaTime * 60;
            p.life -= deltaTime * 1000;
            if (p.life <= 0) this.particles.splice(i, 1);
        }
    }

    _updateBloodPools(deltaTime) {
        for (let i = this.bloodPools.length - 1; i >= 0; i--) {
            const bp = this.bloodPools[i];
            bp.life -= deltaTime * 1000;
            if (bp.life <= 0) {
                this.bloodPools.splice(i, 1);
            } else if (bp.currentSize < bp.maxSize && bp.life > bp.initialLife * 0.7) {
                bp.currentSize += (bp.maxSize / (bp.initialLife * 0.3)) * (deltaTime * 1000);
            }
        }
    }

    step(rawDeltaTime) {
        if (this.gameOver || this.gamePaused || this.isEditorActive) return;
        const deltaTime = Math.min(Math.max(rawDeltaTime, 0), 0.1);
        const simCtx = {
            player: this.player,
            cameraX: this.cameraX,
            canvasWidth: this.width,
            canvasHeight: this.height,
            groundOffset: this.groundOffset,
            gravity: this.gravity,
            rng: this.rng
        };

        this._processInput(deltaTime);
        simCtx.cameraX = this.cameraX;

        this.player.update(deltaTime, simCtx);
        this._updateBackgroundAndSpawn(deltaTime);

        for (let i = this.mobs.length - 1; i >= 0; i--) {
            const res = this.mobs[i].update(deltaTime, simCtx);
            if (res.shouldRemove) {
                this.mobs.splice(i, 1);
            }
        }

        this._updateSpecialEvents(deltaTime, simCtx);
        this._checkCollisions();
        this._updateParticles(deltaTime);
        this._updateBloodPools(deltaTime);
    }

    getSnapshot() {
        return {
            score: this.score,
            health: Math.ceil(this.player.health),
            maxHealth: this.player.maxHealth,
            gameOver: this.gameOver,
            gameOverMessage: this.gameOverMessage,
            gamePaused: this.gamePaused,
            isEditorActive: this.isEditorActive,
            currentEditingPoseKey: this.currentEditingPoseKey,
            playerX: this.player.x,
            playerWorldX: this.player.worldX,
            playerY: this.player.y,
            playerDirection: this.player.direction,
            cameraX: this.cameraX,
            mobCount: this.mobs.length,
            busActive: Boolean(this.bus),
            helicopterCount: this.helicopters.length,
            healthBonusCount: this.healthBonuses.length
        };
    }
}
