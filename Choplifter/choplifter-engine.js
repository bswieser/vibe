/**
 * @file Choplifter/choplifter-engine.js
 * @description Pure headless simulation engine for Wireframe Choplifter Enhanced.
 * Zero DOM dependencies; supports deterministic seeded RNG and frame-by-frame stepping.
 */

export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 550;
export const GROUND_LEVEL = CANVAS_HEIGHT - 50;

export const WIREFRAME_COLOR = 'lime';
export const ENEMY_COLOR = 'orangered';
export const SAFE_ZONE_COLOR = 'rgba(0, 255, 0, 0.1)';

export const ORIENTATION_RIGHT = 0;
export const ORIENTATION_LEFT = 1;
export const ORIENTATION_FORWARD = 2;
export const ORIENTATION_TRANSITION_F_R = 10;
export const ORIENTATION_TRANSITION_F_L = 11;

export const HOSTAGES_PER_BUILDING = 8;
export const HOSTAGE_WANDER_RADIUS = 60;
export const HOSTAGE_WANDER_INTERVAL = 100;
export const HOSTAGE_HEIGHT = 18;
export const HOSTAGE_WIDTH = 6;

export const DOUBLE_TAP_DELAY = 300;
export const LEVEL_TRANSITION_FRAMES = 180;

export function degreesToRadians(d) {
    return d * Math.PI / 180;
}

export function createSeededRng(seed = 2025) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export class ChoplifterGame {
    constructor({
        canvasWidth = CANVAS_WIDTH,
        canvasHeight = CANVAS_HEIGHT,
        rng = Math.random
    } = {}) {
        this.canvasWidth = canvasWidth;
        this.canvasHeight = canvasHeight;
        this.groundLevel = canvasHeight - 50;
        this.worldWidth = canvasWidth * 3;
        this.worldHeight = canvasHeight;
        this.rng = rng;

        this.camera = { x: 0, y: 0, width: canvasWidth, height: canvasHeight };
        this.base = {
            worldX: 0,
            worldY: this.groundLevel - 80,
            width: 150,
            height: 80,
            safeZoneBoundaryX: 200,
            doorX: 75,
            doorY: this.groundLevel - 10,
            isAtBase(chopperWorldX) {
                return chopperWorldX >= this.worldX && chopperWorldX <= this.worldX + this.width;
            },
            isInSafeZone(objectWorldX) {
                return objectWorldX < this.safeZoneBoundaryX;
            }
        };

        this.score = { rescued: 0, onboard: 0 };
        this.currentLevel = 1;
        this.totalHostagesInLevel = 0;
        this.hostagesRescuedThisLevel = 0;
        this.levelMessage = '';
        this.levelMessageTimer = 0;
        this.gameFrame = 0;
        this.gameOver = false;
        this.gameOverMessage = '';
        this.levelTransitionActive = false;
        this.levelTransitionTimer = 0;

        this.lastLeftTapTime = 0;
        this.lastRightTapTime = 0;

        this.helicopter = null;
        this.hostageBuildings = [];
        this.hostages = [];
        this.disembarkingHostages = [];
        this.tank = null;
        this.enemyBase = null;
        this.enemyChopper = null;
        this.bullets = [];
        this.effects = [];
        this.scenery = [];

        this.initLevel(1);
    }

    _makeBaseChopperProps(overrides = {}) {
        const targetRotorSpeed = 0.5;
        return {
            type: 'player',
            worldX: 150,
            worldY: this.groundLevel - 100,
            width: 60,
            height: 30,
            strafeSpeedMultiplier: 0.6,
            logicalOrientation: ORIENTATION_FORWARD,
            visualOrientation: ORIENTATION_FORWARD,
            isTurning: false,
            turnTimer: 0,
            turnDuration: 12,
            targetLogicalOrientation: ORIENTATION_FORWARD,
            tiltAngle: 0,
            forwardTiltAngle: 0,
            tiltFactor: 0.04,
            maxTilt: degreesToRadians(25),
            maxForwardTilt: degreesToRadians(35),
            transitionTiltAngle: degreesToRadians(20),
            rotorAngle: 0,
            rotorSpeed: targetRotorSpeed,
            targetRotorSpeed,
            defaultRotorSpeed: targetRotorSpeed,
            rotorAcceleration: 0.008,
            landed: false,
            hostages: [],
            maxHostages: 8,
            health: 100,
            maxHealth: 100,
            fireCooldown: 0,
            fireRate: 15,
            isInSafeZone: false,
            isPlayer: true,
            color: WIREFRAME_COLOR,
            velocityX: 0,
            velocityY: 0,
            thrustForce: 0.15,
            dragFactor: 0.97,
            maxHorizontalSpeed: 3.5,
            maxVerticalSpeed: 2.5,
            ...overrides
        };
    }

    createScenery() {
        this.scenery = [];
        const numberOfElements = Math.floor(this.worldWidth / 150);
        for (let i = 0; i < numberOfElements; i++) {
            this.scenery.push({
                worldX: this.rng() * this.worldWidth,
                worldY: this.groundLevel,
                type: this.rng() < 0.6 ? 'pineTree' : 'deciduousTree',
                size: 20 + this.rng() * 30
            });
        }
        this.scenery.sort((a, b) => a.worldX - b.worldX);
    }

    initLevel(level = this.currentLevel) {
        this.currentLevel = level;
        this.worldWidth = this.canvasWidth * (2 + this.currentLevel);

        this.helicopter = this._makeBaseChopperProps();
        this.hostageBuildings = [];
        this.hostages = [];
        this.disembarkingHostages = [];
        this.bullets = [];
        this.effects = [];
        this.enemyChopper = null;
        this.score.onboard = 0;

        this.enemyBase = {
            worldX: this.worldWidth - 250,
            worldY: this.groundLevel - 120,
            width: 250,
            height: 120
        };

        this.totalHostagesInLevel = 0;
        this.hostagesRescuedThisLevel = 0;

        const numberOfBunkers = this.currentLevel;
        const bunkerSpacing = 700;
        const firstBunkerOffset = 600;
        const maxBunkerX = this.enemyBase.worldX - 150;

        for (let i = 0; i < numberOfBunkers; i++) {
            const rawX = this.base.safeZoneBoundaryX + firstBunkerOffset + (i * bunkerSpacing) + (this.rng() * 100 - 50);
            const bldg = {
                id: `bldg-${i}`,
                worldX: Math.max(this.base.safeZoneBoundaryX + 150, Math.min(maxBunkerX, rawX)),
                worldY: this.groundLevel - 70,
                width: 100,
                height: 70,
                hostagesInside: HOSTAGES_PER_BUILDING,
                hostagesReleased: 0,
                health: 100,
                isOpen: false
            };
            this.hostageBuildings.push(bldg);
            this.totalHostagesInLevel += bldg.hostagesInside;
        }

        const initialTankX = Math.max(this.base.safeZoneBoundaryX + 400, this.worldWidth - (this.currentLevel * 200 + 400));
        const tankMaxHealth = 100 + (this.currentLevel - 1) * 20;
        this.tank = {
            type: 'tank',
            worldX: Math.min(this.worldWidth - 150, initialTankX),
            worldY: this.groundLevel - 20,
            width: 50,
            height: 20,
            speed: 0.3 + (this.currentLevel - 1) * 0.05,
            turretAngle: Math.PI,
            targetTurretAngle: Math.PI,
            turretTurnSpeed: 0.01,
            fireCooldown: 0,
            fireRate: Math.max(60, 120 - (this.currentLevel - 1) * 10),
            health: tankMaxHealth,
            maxHealth: tankMaxHealth,
            engagementRange: 400,
            patrolTargetX: this.base.safeZoneBoundaryX + 100,
            isPatrolling: true,
            targetEntity: null
        };

        if (this.currentLevel >= 2) {
            const enemyMaxHealth = 75 + (this.currentLevel - 2) * 25;
            this.enemyChopper = this._makeBaseChopperProps({
                type: 'enemyChopper',
                worldX: this.enemyBase.worldX - 100,
                worldY: this.groundLevel - 150,
                health: enemyMaxHealth,
                maxHealth: enemyMaxHealth,
                maxHorizontalSpeed: 2.2 + (this.currentLevel - 2) * 0.15,
                maxVerticalSpeed: 2.0 + (this.currentLevel - 2) * 0.15,
                thrustForce: 0.11 + (this.currentLevel - 2) * 0.018,
                dragFactor: 0.965,
                fireRate: Math.max(20, 45 - (this.currentLevel - 2) * 5),
                color: ENEMY_COLOR,
                isPlayer: false,
                hostages: [],
                targetEntity: null,
                aiState: 'patrolling',
                patrolTargetX: this.enemyBase.worldX - 300,
                engagementRange: 480,
                optimalAltitude: this.groundLevel - 220,
                aiActionTimer: 0,
                aiBombingOffsetX: 0
            });
        }

        this.createScenery();
        this.camera.x = 0;
        this.updateCamera();
        this.showLevelMessage(`Level ${this.currentLevel}`, 120);
    }

    restart() {
        this.score = { rescued: 0, onboard: 0 };
        this.gameFrame = 0;
        this.gameOver = false;
        this.gameOverMessage = '';
        this.levelTransitionActive = false;
        this.levelTransitionTimer = 0;
        this.lastLeftTapTime = 0;
        this.lastRightTapTime = 0;
        this.initLevel(1);
    }

    showLevelMessage(msg, duration = 120) {
        this.levelMessage = msg;
        this.levelMessageTimer = duration;
    }

    triggerGameOver(message) {
        if (this.gameOver) return;
        this.gameOver = true;
        this.gameOverMessage = message;
    }

    updateCamera() {
        if (!this.helicopter) return;
        const targetCamX = this.helicopter.worldX - this.camera.width / 2;
        this.camera.x = Math.max(0, Math.min(this.worldWidth - this.camera.width, targetCamX));
    }

    initiateTurn(chopper, newTargetLogicalOrientation) {
        if (!chopper || chopper.isTurning || newTargetLogicalOrientation === chopper.logicalOrientation || chopper.landed) {
            return false;
        }
        chopper.targetLogicalOrientation = newTargetLogicalOrientation;
        chopper.isTurning = true;
        chopper.turnTimer = chopper.turnDuration;

        if ((chopper.logicalOrientation === ORIENTATION_FORWARD && newTargetLogicalOrientation === ORIENTATION_RIGHT) ||
            (chopper.logicalOrientation === ORIENTATION_RIGHT && newTargetLogicalOrientation === ORIENTATION_FORWARD)) {
            chopper.visualOrientation = ORIENTATION_TRANSITION_F_R;
        } else if ((chopper.logicalOrientation === ORIENTATION_FORWARD && newTargetLogicalOrientation === ORIENTATION_LEFT) ||
            (chopper.logicalOrientation === ORIENTATION_LEFT && newTargetLogicalOrientation === ORIENTATION_FORWARD)) {
            chopper.visualOrientation = ORIENTATION_TRANSITION_F_L;
        } else {
            chopper.isTurning = false;
            chopper.logicalOrientation = newTargetLogicalOrientation;
            chopper.visualOrientation = newTargetLogicalOrientation;
        }
        return true;
    }

    handleTapLeft(nowMs) {
        if (this.gameOver || this.levelTransitionActive || this.helicopter.landed || this.helicopter.isTurning) return false;
        if (this.lastLeftTapTime !== 0 && nowMs - this.lastLeftTapTime < DOUBLE_TAP_DELAY) {
            this.lastLeftTapTime = 0;
            if (this.helicopter.logicalOrientation === ORIENTATION_FORWARD) {
                return this.initiateTurn(this.helicopter, ORIENTATION_LEFT);
            }
            if (this.helicopter.logicalOrientation === ORIENTATION_RIGHT) {
                return this.initiateTurn(this.helicopter, ORIENTATION_FORWARD);
            }
            return false;
        }
        this.lastLeftTapTime = nowMs;
        return false;
    }

    handleTapRight(nowMs) {
        if (this.gameOver || this.levelTransitionActive || this.helicopter.landed || this.helicopter.isTurning) return false;
        if (this.lastRightTapTime !== 0 && nowMs - this.lastRightTapTime < DOUBLE_TAP_DELAY) {
            this.lastRightTapTime = 0;
            if (this.helicopter.logicalOrientation === ORIENTATION_FORWARD) {
                return this.initiateTurn(this.helicopter, ORIENTATION_RIGHT);
            }
            if (this.helicopter.logicalOrientation === ORIENTATION_LEFT) {
                return this.initiateTurn(this.helicopter, ORIENTATION_FORWARD);
            }
            return false;
        }
        this.lastRightTapTime = nowMs;
        return false;
    }

    /**
     * Convenience single-key rotation cycle (restored from original choplifter.htm KeyR).
     * Cycles Left -> Forward -> Right -> Forward (or Right -> Left via Forward).
     */
    rotatePlayerOrientation() {
        if (this.gameOver || this.levelTransitionActive || this.helicopter.landed || this.helicopter.isTurning) return false;
        const cur = this.helicopter.logicalOrientation;
        const next = cur === ORIENTATION_FORWARD
            ? ORIENTATION_RIGHT
            : (cur === ORIENTATION_RIGHT ? ORIENTATION_LEFT : ORIENTATION_FORWARD);
        return this.initiateTurn(this.helicopter, next);
    }

    toggleLanding() {
        const h = this.helicopter;
        if (!h || this.gameOver || this.levelTransitionActive) return false;
        if (h.worldY + h.height / 2 + 8 >= this.groundLevel - 5 || h.landed) {
            h.landed = !h.landed;
            if (h.landed) {
                h.worldY = this.groundLevel - h.height / 2 - 8;
                h.velocityX = 0;
                h.velocityY = 0;
                h.tiltAngle = 0;
                h.forwardTiltAngle = 0;
                h.targetRotorSpeed = 0;
                if (this.base.isAtBase(h.worldX) && h.hostages.length > 0) {
                    this.releaseHostagesToBase();
                }
            } else {
                h.targetRotorSpeed = h.defaultRotorSpeed;
            }
            return true;
        }
        return false;
    }

    releaseHostagesToBase() {
        const h = this.helicopter;
        const count = h.hostages.length;
        for (let i = 0; i < count; i++) {
            this.disembarkingHostages.push({
                worldX: h.worldX + (this.rng() * 10 - 5),
                worldY: this.groundLevel - 10,
                targetWorldX: this.base.doorX,
                targetWorldY: this.base.doorY,
                speed: 1.2 + this.rng() * 0.3,
                animFrame: 0,
                legAngle: 0,
                isRunning: true,
                remove: false
            });
        }
        h.hostages = [];
        this.score.onboard = 0;
        return count;
    }

    fireWeapon(chopper) {
        if (!chopper || chopper.landed || chopper.fireCooldown > 0 || chopper.isTurning) return null;
        chopper.fireCooldown = chopper.fireRate;
        const bulletSpeed = 7;
        let angle = 0;
        let bulletWorldX = chopper.worldX;
        let bulletWorldY = chopper.worldY;
        const currentVisualAngle = (chopper.logicalOrientation === ORIENTATION_FORWARD)
            ? chopper.forwardTiltAngle
            : chopper.tiltAngle;

        if (chopper.logicalOrientation === ORIENTATION_RIGHT) {
            angle = currentVisualAngle;
            bulletWorldX += (chopper.width / 2) * Math.cos(currentVisualAngle);
            bulletWorldY += (chopper.width / 2) * Math.sin(currentVisualAngle);
        } else if (chopper.logicalOrientation === ORIENTATION_LEFT) {
            angle = Math.PI + currentVisualAngle;
            bulletWorldX += (-chopper.width / 2) * Math.cos(currentVisualAngle);
            bulletWorldY += (-chopper.width / 2) * Math.sin(currentVisualAngle);
        } else {
            angle = Math.PI / 2 + currentVisualAngle * 0.5;
            const cannonOffsetX = Math.sin(currentVisualAngle) * (chopper.height / 2 + 10);
            const cannonOffsetY = Math.cos(currentVisualAngle) * (chopper.height / 2 + 10);
            bulletWorldX -= cannonOffsetX;
            bulletWorldY += cannonOffsetY;
        }

        const isBomb = chopper.logicalOrientation === ORIENTATION_FORWARD;
        const bullet = {
            worldX: bulletWorldX,
            worldY: bulletWorldY,
            width: isBomb ? 8 : 6,
            height: isBomb ? 8 : 2,
            speedX: bulletSpeed * Math.cos(angle),
            speedY: bulletSpeed * Math.sin(angle),
            isPlayerBullet: chopper.isPlayer,
            isBomb,
            color: chopper.color,
            remove: false
        };
        this.bullets.push(bullet);
        return bullet;
    }

    firePlayerWeapon() {
        if (this.gameOver || this.levelTransitionActive) return null;
        return this.fireWeapon(this.helicopter);
    }

    damageBuilding(bldg, amount) {
        if (!bldg || bldg.isOpen) return;
        bldg.health -= amount;
        this.createEffect(bldg.worldX + bldg.width / 2, bldg.worldY + bldg.height / 2, 'spark', WIREFRAME_COLOR, 1);
        if (bldg.health <= 0) {
            bldg.health = 0;
            bldg.isOpen = true;
            this.releaseHostagesFromBuilding(bldg);
            this.createEffect(bldg.worldX + bldg.width / 2, bldg.worldY + bldg.height / 2, 'explosion', 'orange', 30);
        }
    }

    releaseHostagesFromBuilding(bldg) {
        for (let j = 0; j < bldg.hostagesInside; j++) {
            if (bldg.hostagesReleased < bldg.hostagesInside) {
                this.hostages.push({
                    type: 'hostage',
                    worldX: bldg.worldX + (bldg.width / 2) + (this.rng() * 20 - 10),
                    worldY: this.groundLevel - 10,
                    targetWorldX: bldg.worldX + (bldg.width / 2) + (this.rng() * HOSTAGE_WANDER_RADIUS * 2 - HOSTAGE_WANDER_RADIUS),
                    speed: 0.9 + this.rng() * 0.2,
                    isBoarded: false,
                    isRunningToChopper: false,
                    isWandering: true,
                    wanderTimer: Math.floor(this.rng() * HOSTAGE_WANDER_INTERVAL),
                    animFrame: 0,
                    legAngle: 0,
                    originatingBuilding: bldg
                });
                bldg.hostagesReleased++;
            }
        }
    }

    damageChopper(chopper, amount, playerDeathReason = 'Your helicopter was destroyed!') {
        if (!chopper || chopper.health <= 0) return;
        chopper.health -= amount;
        this.createEffect(chopper.worldX, chopper.worldY, 'spark', chopper.color, 1.5);
        if (chopper.health <= 0) {
            chopper.health = 0;
            if (chopper.isPlayer) {
                this.triggerGameOver(playerDeathReason);
            } else {
                this.createEffect(chopper.worldX, chopper.worldY, 'explosion', chopper.color, 60);
                this.enemyChopper = null;
            }
        }
    }

    damageTank(amount) {
        if (!this.tank || this.tank.health <= 0) return;
        this.tank.health -= amount;
        this.createEffect(this.tank.worldX, this.tank.worldY, 'tankHit', ENEMY_COLOR, 1);
        if (this.tank.health <= 0) {
            this.tank.health = 0;
            this.createEffect(this.tank.worldX, this.tank.worldY, 'explosion', ENEMY_COLOR, 50);
        }
    }

    createEffect(worldX, worldY, type = 'spark', color = WIREFRAME_COLOR, sizeMultiplier = 1) {
        const effect = { worldX, worldY, timer: 0, maxTimer: 0, type, color, sizeMultiplier };
        switch (type) {
            case 'spark': {
                effect.timer = 15 * sizeMultiplier;
                effect.maxTimer = effect.timer;
                effect.particles = [];
                const count = Math.floor(8 * Math.max(1, sizeMultiplier));
                for (let i = 0; i < count; i++) {
                    const life = 10 + this.rng() * (10 * sizeMultiplier);
                    effect.particles.push({
                        sx: worldX,
                        sy: worldY,
                        vx: (this.rng() - 0.5) * (4 * sizeMultiplier),
                        vy: (this.rng() - 0.5) * (4 * sizeMultiplier),
                        life,
                        maxLife: life,
                        color: this.rng() < 0.3 ? 'yellow' : (this.rng() < 0.5 ? 'orange' : color)
                    });
                }
                break;
            }
            case 'groundBullet':
                effect.timer = 20 * sizeMultiplier;
                effect.maxTimer = effect.timer;
                effect.radius = 3 * sizeMultiplier;
                effect.maxRadius = 12 * sizeMultiplier;
                break;
            case 'groundBomb':
            case 'enemyGroundBomb':
                effect.timer = 45 * sizeMultiplier;
                effect.maxTimer = effect.timer;
                effect.radius = 10 * sizeMultiplier;
                effect.maxRadius = 45 * sizeMultiplier;
                break;
            case 'tankHit':
                effect.timer = 25 * sizeMultiplier;
                effect.maxTimer = effect.timer;
                break;
            case 'explosion': {
                effect.timer = 70 * sizeMultiplier;
                effect.maxTimer = effect.timer;
                effect.maxRadius = sizeMultiplier;
                effect.particles = [];
                const count = Math.floor(30 * Math.max(1, sizeMultiplier / 20));
                for (let i = 0; i < count; i++) {
                    const life = 40 + this.rng() * 40;
                    effect.particles.push({
                        sx: worldX,
                        sy: worldY,
                        vx: (this.rng() - 0.5) * 7,
                        vy: (this.rng() - 0.5) * 7 - this.rng() * 2.5,
                        life,
                        maxLife: life,
                        size: 3 + this.rng() * 5,
                        color: this.rng() < 0.4 ? 'orange' : (this.rng() < 0.7 ? 'red' : 'yellow')
                    });
                }
                break;
            }
            default:
                return null;
        }
        this.effects.push(effect);
        return effect;
    }

    _updateChopperCommon(chopper) {
        if (chopper.isTurning) {
            chopper.turnTimer--;
            if (chopper.turnTimer <= 0) {
                chopper.isTurning = false;
                chopper.logicalOrientation = chopper.targetLogicalOrientation;
                chopper.visualOrientation = chopper.logicalOrientation;
            }
        }
        if (chopper.fireCooldown > 0) chopper.fireCooldown--;
        if (chopper.rotorSpeed < chopper.targetRotorSpeed) {
            chopper.rotorSpeed = Math.min(chopper.targetRotorSpeed, chopper.rotorSpeed + chopper.rotorAcceleration);
        } else if (chopper.rotorSpeed > chopper.targetRotorSpeed) {
            chopper.rotorSpeed = Math.max(chopper.targetRotorSpeed, chopper.rotorSpeed - chopper.rotorAcceleration);
        }
        if (chopper.rotorSpeed > 0.01) chopper.rotorAngle += chopper.rotorSpeed;
    }

    _clampChopperBounds(chopper) {
        if (chopper.worldY + chopper.height / 2 + 8 >= this.groundLevel) {
            chopper.worldY = this.groundLevel - chopper.height / 2 - 8;
            if (Math.abs(chopper.velocityY) > 1.5 && !chopper.landed) {
                this.damageChopper(chopper, 10, 'Your helicopter was destroyed by a hard landing!');
            }
            chopper.velocityY = 0;
            if (chopper.landed) chopper.velocityX *= 0.8;
        }
        chopper.worldX = Math.max(chopper.width / 2, Math.min(this.worldWidth - chopper.width / 2, chopper.worldX));
        chopper.worldY = Math.max(chopper.height / 2 + 5, chopper.worldY);
    }

    _updatePlayerHelicopter(keys) {
        const h = this.helicopter;
        this._updateChopperCommon(h);
        h.isInSafeZone = this.base.isInSafeZone(h.worldX - h.width / 2);

        if (!h.landed) {
            let appliedThrustX = h.thrustForce;
            if (h.logicalOrientation === ORIENTATION_FORWARD) {
                appliedThrustX *= h.strafeSpeedMultiplier;
            }
            if (keys['ArrowLeft'] && !h.isTurning) {
                h.velocityX -= appliedThrustX;
            } else if (keys['ArrowRight'] && !h.isTurning) {
                h.velocityX += appliedThrustX;
            }
            if (keys['ArrowUp']) {
                h.velocityY -= h.thrustForce;
            } else if (keys['ArrowDown']) {
                h.velocityY += h.thrustForce;
            }

            h.velocityX *= h.dragFactor;
            h.velocityY *= h.dragFactor;
            h.velocityX = Math.max(-h.maxHorizontalSpeed, Math.min(h.maxHorizontalSpeed, h.velocityX));
            h.velocityY = Math.max(-h.maxVerticalSpeed, Math.min(h.maxVerticalSpeed, h.velocityY));

            h.worldX += h.velocityX;
            h.worldY += h.velocityY;

            if (h.logicalOrientation === ORIENTATION_FORWARD) {
                let targetForwardTilt = 0;
                if (keys['ArrowLeft'] && !h.isTurning) targetForwardTilt = -h.maxForwardTilt;
                else if (keys['ArrowRight'] && !h.isTurning) targetForwardTilt = h.maxForwardTilt;
                else if (Math.abs(h.velocityX) > 0.2) targetForwardTilt = (h.velocityX / h.maxHorizontalSpeed) * h.maxForwardTilt * 0.6;
                h.forwardTiltAngle += (targetForwardTilt - h.forwardTiltAngle) * 0.15;
                h.tiltAngle = 0;
            } else {
                h.forwardTiltAngle *= 0.9;
                const targetTilt = (h.velocityX / h.maxHorizontalSpeed) * h.maxTilt;
                h.tiltAngle += (targetTilt - h.tiltAngle) * 0.1;
                if (Math.abs(h.velocityX) < 0.1 && !keys['ArrowLeft'] && !keys['ArrowRight']) {
                    h.tiltAngle *= 0.9;
                }
            }
        } else {
            h.velocityX = 0;
            h.velocityY = 0;
            h.tiltAngle = 0;
            h.forwardTiltAngle = 0;
        }

        this.score.onboard = h.hostages.length;
        this._clampChopperBounds(h);
    }

    _updateEnemyChopper() {
        const ec = this.enemyChopper;
        if (!ec || ec.health <= 0) return;

        this._updateChopperCommon(ec);

        const potentialTargets = [];
        if (this.helicopter.health > 0 && !this.helicopter.isInSafeZone) {
            potentialTargets.push({
                entity: this.helicopter,
                dist: Math.hypot(this.helicopter.worldX - ec.worldX, this.helicopter.worldY - ec.worldY),
                priority: 10
            });
        }
        for (const obj of this.hostages) {
            if (!obj.isBoarded && !this.base.isInSafeZone(obj.worldX)) {
                potentialTargets.push({
                    entity: obj,
                    dist: Math.hypot(obj.worldX - ec.worldX, obj.worldY - ec.worldY),
                    priority: 25
                });
            }
        }

        potentialTargets.sort((a, b) => (b.priority / (b.dist + 10)) - (a.priority / (a.dist + 10)));
        ec.targetEntity = potentialTargets.length > 0 ? potentialTargets[0].entity : null;

        if (ec.targetEntity) {
            const isTargetPlayer = ec.targetEntity.type === 'player';
            const isTargetHostage = ec.targetEntity.type === 'hostage';
            ec.aiState = isTargetPlayer ? 'engaging_player' : 'engaging_hostage';
            let dx = ec.targetEntity.worldX - ec.worldX;
            const dy = ec.targetEntity.worldY - ec.worldY;

            let desiredOrientation = ec.logicalOrientation;
            if (isTargetHostage && dy > ec.height * 1.5) {
                desiredOrientation = ORIENTATION_FORWARD;
            } else if (Math.abs(dx) > ec.width / 1.5) {
                desiredOrientation = dx > 0 ? ORIENTATION_RIGHT : ORIENTATION_LEFT;
            } else if (dy > 0 && isTargetPlayer && Math.abs(dx) < ec.width * 2) {
                desiredOrientation = ORIENTATION_FORWARD;
            }

            if (ec.logicalOrientation !== desiredOrientation && !ec.isTurning) {
                this.initiateTurn(ec, desiredOrientation);
            }

            if (!ec.isTurning) {
                const standoffDistance = isTargetHostage ? 60 : 180;
                const approachFactor = 0.9;
                const retreatFactor = 0.6;
                const verticalAdjustFactor = isTargetPlayer ? 2.2 : 1.0;

                if (ec.logicalOrientation === ORIENTATION_FORWARD && isTargetHostage) {
                    ec.aiActionTimer++;
                    const targetXForBombing = ec.targetEntity.worldX + ec.aiBombingOffsetX;
                    if (ec.aiActionTimer > 90 && this.gameFrame % 60 === 0) {
                        ec.aiBombingOffsetX = (this.rng() - 0.5) * 60;
                    }
                    dx = targetXForBombing - ec.worldX;
                    if (Math.abs(dx) > 10) {
                        ec.velocityX += Math.sign(dx) * ec.thrustForce * 0.75;
                    } else {
                        ec.velocityX *= ec.dragFactor * 0.5;
                        if (ec.aiActionTimer > 180) {
                            ec.aiActionTimer = 0;
                            ec.aiBombingOffsetX = 0;
                        }
                    }
                } else {
                    ec.aiActionTimer = 0;
                    ec.aiBombingOffsetX = 0;
                    if (Math.abs(dx) > standoffDistance + 20) {
                        ec.velocityX += Math.sign(dx) * ec.thrustForce * approachFactor;
                    } else if (Math.abs(dx) < standoffDistance - 20) {
                        ec.velocityX -= Math.sign(dx) * ec.thrustForce * retreatFactor;
                    }
                }

                let idealY;
                if (isTargetHostage) {
                    idealY = Math.max(ec.targetEntity.worldY - 100, this.groundLevel - 380);
                    idealY = Math.min(idealY, this.groundLevel - 120);
                } else if (isTargetPlayer) {
                    idealY = Math.max(ec.height / 2 + 10, Math.min(this.groundLevel - ec.height / 2 - 10, ec.targetEntity.worldY));
                } else {
                    idealY = ec.optimalAltitude;
                }

                if (ec.worldY < idealY) ec.velocityY += ec.thrustForce * verticalAdjustFactor;
                else if (ec.worldY > idealY) ec.velocityY -= ec.thrustForce * verticalAdjustFactor;
            }

            const distToTarget = Math.hypot(dx, dy);
            if (distToTarget < ec.engagementRange && !ec.isTurning && ec.fireCooldown <= 0) {
                let canFire = false;
                if (ec.logicalOrientation === ORIENTATION_RIGHT && dx > 0 && Math.abs(dy / (dx + 0.01)) < 0.6) canFire = true;
                else if (ec.logicalOrientation === ORIENTATION_LEFT && dx < 0 && Math.abs(dy / (dx - 0.01)) < 0.6) canFire = true;
                else if (ec.logicalOrientation === ORIENTATION_FORWARD && dy > ec.height && Math.abs(dx) < ec.width * 2.5) canFire = true;
                if (canFire) this.fireWeapon(ec);
            }
        } else {
            ec.aiState = 'patrolling';
            if (Math.abs(ec.worldX - ec.patrolTargetX) < ec.maxHorizontalSpeed * 5) {
                ec.patrolTargetX = ec.patrolTargetX === (this.enemyBase.worldX - 300)
                    ? (this.enemyBase.worldX - this.worldWidth / 3)
                    : (this.enemyBase.worldX - 300);
            }
            if (ec.worldX < ec.patrolTargetX) ec.velocityX += ec.thrustForce * 0.3;
            else ec.velocityX -= ec.thrustForce * 0.3;

            if (ec.logicalOrientation !== ORIENTATION_RIGHT && ec.velocityX > 0.1 && !ec.isTurning) {
                this.initiateTurn(ec, ORIENTATION_RIGHT);
            }
            if (ec.logicalOrientation !== ORIENTATION_LEFT && ec.velocityX < -0.1 && !ec.isTurning) {
                this.initiateTurn(ec, ORIENTATION_LEFT);
            }

            if (ec.worldY < ec.optimalAltitude - 10) ec.velocityY += ec.thrustForce * 0.2;
            else if (ec.worldY > ec.optimalAltitude + 10) ec.velocityY -= ec.thrustForce * 0.2;
        }

        ec.velocityX *= ec.dragFactor;
        ec.velocityY *= ec.dragFactor;
        ec.velocityX = Math.max(-ec.maxHorizontalSpeed, Math.min(ec.maxHorizontalSpeed, ec.velocityX));
        ec.velocityY = Math.max(-ec.maxVerticalSpeed, Math.min(ec.maxVerticalSpeed, ec.velocityY));
        ec.worldX += ec.velocityX;
        ec.worldY += ec.velocityY;

        if (ec.logicalOrientation === ORIENTATION_FORWARD) {
            ec.forwardTiltAngle = ec.velocityX * 0.02;
            ec.tiltAngle = 0;
        } else {
            ec.forwardTiltAngle *= 0.9;
            ec.tiltAngle = (ec.velocityX / ec.maxHorizontalSpeed) * ec.maxTilt * 0.8;
            if (Math.abs(ec.velocityX) < 0.1) ec.tiltAngle *= 0.9;
        }

        // Prevent enemy chopper from entering player's safe zone
        if (ec.worldX - ec.width / 2 < this.base.safeZoneBoundaryX) {
            ec.worldX = this.base.safeZoneBoundaryX + ec.width / 2 + 1;
            ec.velocityX = Math.max(0, ec.velocityX);
        }
        this._clampChopperBounds(ec);
    }

    _updateTank() {
        const t = this.tank;
        if (!t || t.health <= 0) return;

        const potentialTargets = [];
        if (this.helicopter.health > 0 && !this.helicopter.isInSafeZone) {
            potentialTargets.push({
                entity: this.helicopter,
                dist: Math.hypot(this.helicopter.worldX - t.worldX, this.helicopter.worldY - (t.worldY - t.height / 4)),
                priority: 1
            });
        }
        for (const obj of this.hostages) {
            if (!obj.isBoarded && !this.base.isInSafeZone(obj.worldX)) {
                potentialTargets.push({
                    entity: obj,
                    dist: Math.hypot(obj.worldX - t.worldX, obj.worldY - (t.worldY - t.height / 4)),
                    priority: 5
                });
            }
        }

        potentialTargets.sort((a, b) => (b.priority / (b.dist + 1)) - (a.priority / (a.dist + 1)));
        t.targetEntity = potentialTargets.length > 0 ? potentialTargets[0].entity : null;

        let distToTarget = Infinity;
        if (t.targetEntity) {
            const dx = t.targetEntity.worldX - t.worldX;
            const dy = t.targetEntity.worldY - (t.worldY - t.height / 4);
            distToTarget = Math.hypot(dx, dy);
            t.targetTurretAngle = Math.atan2(dy, dx);
        } else {
            t.targetTurretAngle = (this.helicopter.worldX < t.worldX) ? Math.PI : 0;
        }

        let angleDiff = t.targetTurretAngle - t.turretAngle;
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
        t.turretAngle += Math.sign(angleDiff) * Math.min(Math.abs(angleDiff), t.turretTurnSpeed);

        let desiredMoveX = t.worldX;
        if (this.helicopter.health > 0 && !this.helicopter.isInSafeZone &&
            Math.hypot(this.helicopter.worldX - t.worldX, this.helicopter.worldY - t.worldY) < t.engagementRange * 1.5) {
            t.isPatrolling = false;
            if (this.helicopter.worldX < t.worldX) desiredMoveX = t.worldX - t.speed;
            else if (this.helicopter.worldX > t.worldX) desiredMoveX = t.worldX + t.speed;
        } else {
            t.isPatrolling = true;
            if (Math.abs(t.worldX - t.patrolTargetX) < t.speed * 2) {
                if (t.patrolTargetX > this.base.safeZoneBoundaryX + 100) {
                    t.patrolTargetX = this.base.safeZoneBoundaryX + 100;
                } else {
                    t.patrolTargetX = Math.max(t.worldX + 200, this.worldWidth - t.width - 100);
                }
            }
            if (t.worldX < t.patrolTargetX) desiredMoveX = t.worldX + t.speed * 0.5;
            else if (t.worldX > t.patrolTargetX) desiredMoveX = t.worldX - t.speed * 0.5;
        }

        if (desiredMoveX - t.width / 2 < this.base.safeZoneBoundaryX) {
            desiredMoveX = this.base.safeZoneBoundaryX + t.width / 2 + 1;
        }
        t.worldX = Math.max(t.width / 2, Math.min(this.worldWidth - t.width / 2, desiredMoveX));

        if (t.targetEntity && t.fireCooldown <= 0 && distToTarget < t.engagementRange + 50) {
            if (!(t.targetEntity === this.helicopter && this.helicopter.isInSafeZone) &&
                Math.abs(angleDiff) < degreesToRadians(15)) {
                this.bullets.push({
                    worldX: t.worldX + Math.cos(t.turretAngle) * 30,
                    worldY: (t.worldY - t.height / 4) + Math.sin(t.turretAngle) * 30,
                    width: 5,
                    height: 5,
                    speedX: Math.cos(t.turretAngle) * 4,
                    speedY: Math.sin(t.turretAngle) * 4,
                    isPlayerBullet: false,
                    isBomb: false,
                    isShell: true,
                    color: ENEMY_COLOR,
                    remove: false
                });
                t.fireCooldown = t.fireRate + this.rng() * 30;
            }
        } else {
            t.fireCooldown--;
        }
    }

    _updateHostages() {
        const h = this.helicopter;
        for (let i = this.hostages.length - 1; i >= 0; i--) {
            const hostage = this.hostages[i];
            if (hostage.isBoarded) {
                this.hostages.splice(i, 1);
                continue;
            }
            hostage.animFrame++;

            const chopperReadyForBoarding = h.landed &&
                h.hostages.length < h.maxHostages &&
                Math.abs(h.worldY + h.height / 2 + 8 - this.groundLevel) < 10;

            if (hostage.isRunningToChopper) {
                if (!chopperReadyForBoarding) {
                    // Chopper took off or filled up — resume wandering instead of freezing
                    hostage.isRunningToChopper = false;
                    hostage.isWandering = true;
                    hostage.wanderTimer = 0;
                } else {
                    hostage.targetWorldX = h.worldX;
                    hostage.legAngle = Math.sin(hostage.animFrame * 0.18) * degreesToRadians(45);
                    if (hostage.worldX < hostage.targetWorldX) {
                        hostage.worldX = Math.min(hostage.targetWorldX, hostage.worldX + hostage.speed * 1.5);
                    } else if (hostage.worldX > hostage.targetWorldX) {
                        hostage.worldX = Math.max(hostage.targetWorldX, hostage.worldX - hostage.speed * 1.5);
                    }
                    if (Math.abs(hostage.worldX - h.worldX) < h.width / 2.5) {
                        hostage.isBoarded = true;
                        h.hostages.push({});
                        this.score.onboard = h.hostages.length;
                        this.hostages.splice(i, 1);
                        continue;
                    }
                }
            } else if (hostage.isWandering) {
                hostage.legAngle = Math.sin(hostage.animFrame * 0.12) * degreesToRadians(35);
                if (Math.abs(hostage.worldX - hostage.targetWorldX) < hostage.speed * 1.5) {
                    hostage.wanderTimer = 0;
                }
                if (hostage.wanderTimer <= 0) {
                    const originCenter = hostage.originatingBuilding.worldX + hostage.originatingBuilding.width / 2;
                    hostage.targetWorldX = originCenter + (this.rng() * HOSTAGE_WANDER_RADIUS * 2 - HOSTAGE_WANDER_RADIUS);
                    hostage.wanderTimer = HOSTAGE_WANDER_INTERVAL + this.rng() * 60;
                } else {
                    hostage.wanderTimer--;
                }
                if (hostage.worldX < hostage.targetWorldX) {
                    hostage.worldX = Math.min(hostage.targetWorldX, hostage.worldX + hostage.speed);
                } else if (hostage.worldX > hostage.targetWorldX) {
                    hostage.worldX = Math.max(hostage.targetWorldX, hostage.worldX - hostage.speed);
                }

                if (chopperReadyForBoarding && Math.abs(h.worldX - hostage.worldX) < 100) {
                    hostage.isWandering = false;
                    hostage.isRunningToChopper = true;
                    hostage.targetWorldX = h.worldX;
                }
            } else {
                hostage.legAngle = 0;
            }

            hostage.worldX = Math.max(HOSTAGE_WIDTH / 2, Math.min(this.worldWidth - HOSTAGE_WIDTH / 2, hostage.worldX));
        }

        for (let i = this.disembarkingHostages.length - 1; i >= 0; i--) {
            const dh = this.disembarkingHostages[i];
            dh.animFrame++;
            dh.legAngle = Math.sin(dh.animFrame * 0.18) * degreesToRadians(45);
            if (dh.worldX < dh.targetWorldX) dh.worldX = Math.min(dh.targetWorldX, dh.worldX + dh.speed);
            else if (dh.worldX > dh.targetWorldX) dh.worldX = Math.max(dh.targetWorldX, dh.worldX - dh.speed);
            if (Math.abs(dh.worldX - dh.targetWorldX) < dh.speed) {
                this.score.rescued++;
                this.hostagesRescuedThisLevel++;
                this.disembarkingHostages.splice(i, 1);
            }
        }
    }

    _updateBullets() {
        for (const bullet of this.bullets) {
            bullet.worldX += bullet.speedX;
            bullet.worldY += bullet.speedY;
            if (bullet.isBomb && bullet.worldY + bullet.height / 2 >= this.groundLevel) {
                bullet.worldY = this.groundLevel - bullet.height / 2;
                bullet.speedX = 0;
                bullet.speedY = 0;
                this.createEffect(bullet.worldX, this.groundLevel, bullet.isPlayerBullet ? 'groundBomb' : 'enemyGroundBomb', bullet.color, 1);
                bullet.remove = true;
            }
        }
    }

    _updateEffects() {
        for (let i = this.effects.length - 1; i >= 0; i--) {
            const eff = this.effects[i];
            if (eff.particles) {
                const gravity = eff.type === 'explosion' ? 0.12 : 0;
                for (const p of eff.particles) {
                    p.sx += p.vx;
                    p.sy += p.vy;
                    p.vy += gravity;
                    p.life--;
                }
                eff.particles = eff.particles.filter(p => p.life > 0);
            }
            eff.timer--;
            if (eff.timer <= 0 || (eff.particles && eff.particles.length === 0)) {
                this.effects.splice(i, 1);
            }
        }
    }

    _checkCollisions() {
        // 1. Tank running over hostages
        if (this.tank && this.tank.health > 0) {
            const tankLeft = this.tank.worldX - this.tank.width / 2;
            const tankRight = this.tank.worldX + this.tank.width / 2;
            const tankTop = this.tank.worldY - this.tank.height / 2;
            const tankBottom = this.tank.worldY + this.tank.height / 2;

            for (let j = this.hostages.length - 1; j >= 0; j--) {
                const obj = this.hostages[j];
                const hostageLeft = obj.worldX - HOSTAGE_WIDTH / 2;
                const hostageRight = obj.worldX + HOSTAGE_WIDTH / 2;
                const hostageTop = obj.worldY - HOSTAGE_HEIGHT;
                const hostageBottom = obj.worldY;
                if (tankLeft < hostageRight && tankRight > hostageLeft &&
                    tankTop < hostageBottom && tankBottom > hostageTop) {
                    this.createEffect(obj.worldX, obj.worldY, 'spark', ENEMY_COLOR, 1.0);
                    this.hostages.splice(j, 1);
                }
            }
        }

        // 2. Bullets & Bombs
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];
            let hit = false;

            if (b.isPlayerBullet) {
                if (this.tank && this.tank.health > 0 &&
                    b.worldX > this.tank.worldX - this.tank.width / 2 &&
                    b.worldX < this.tank.worldX + this.tank.width / 2 &&
                    b.worldY > this.tank.worldY - this.tank.height / 2 &&
                    b.worldY < this.tank.worldY + this.tank.height / 2) {
                    this.damageTank(b.isBomb ? 50 : 25);
                    hit = true;
                }
                if (!hit) {
                    for (const bldg of this.hostageBuildings) {
                        if (!bldg.isOpen &&
                            b.worldX > bldg.worldX && b.worldX < bldg.worldX + bldg.width &&
                            b.worldY > bldg.worldY && b.worldY < bldg.worldY + bldg.height) {
                            this.damageBuilding(bldg, b.isBomb ? 50 : 34);
                            hit = true;
                            break;
                        }
                    }
                }
                if (!hit && this.enemyChopper && this.enemyChopper.health > 0 &&
                    b.worldX > this.enemyChopper.worldX - this.enemyChopper.width / 2 &&
                    b.worldX < this.enemyChopper.worldX + this.enemyChopper.width / 2 &&
                    b.worldY > this.enemyChopper.worldY - this.enemyChopper.height / 2 &&
                    b.worldY < this.enemyChopper.worldY + this.enemyChopper.height / 2) {
                    this.damageChopper(this.enemyChopper, b.isBomb ? 40 : 20);
                    hit = true;
                }
                if (!hit && !b.isBomb && b.worldY + b.height / 2 >= this.groundLevel) {
                    this.createEffect(b.worldX, this.groundLevel, 'groundBullet', b.color, 1);
                    hit = true;
                }
            } else {
                const h = this.helicopter;
                if (h.health > 0 && !h.isInSafeZone &&
                    b.worldX > h.worldX - h.width / 2 && b.worldX < h.worldX + h.width / 2 &&
                    b.worldY > h.worldY - h.height / 2 && b.worldY < h.worldY + h.height / 2) {
                    this.damageChopper(h, 10, 'Your helicopter was shot down!');
                    hit = true;
                }
                if (!hit) {
                    for (let j = this.hostages.length - 1; j >= 0; j--) {
                        const obj = this.hostages[j];
                        if (!this.base.isInSafeZone(obj.worldX) &&
                            b.worldX > obj.worldX - HOSTAGE_WIDTH / 2 && b.worldX < obj.worldX + HOSTAGE_WIDTH / 2 &&
                            b.worldY > obj.worldY - HOSTAGE_HEIGHT && b.worldY < obj.worldY) {
                            this.createEffect(obj.worldX, obj.worldY, 'spark', WIREFRAME_COLOR, 0.5);
                            this.hostages.splice(j, 1);
                            hit = true;
                            break;
                        }
                    }
                }
                if (!hit) {
                    for (let j = this.disembarkingHostages.length - 1; j >= 0; j--) {
                        const dh = this.disembarkingHostages[j];
                        if (!this.base.isInSafeZone(dh.worldX) &&
                            b.worldX > dh.worldX - HOSTAGE_WIDTH / 2 && b.worldX < dh.worldX + HOSTAGE_WIDTH / 2 &&
                            b.worldY > dh.worldY - HOSTAGE_HEIGHT && b.worldY < dh.worldY) {
                            this.createEffect(dh.worldX, dh.worldY, 'spark', WIREFRAME_COLOR, 0.5);
                            this.disembarkingHostages.splice(j, 1);
                            hit = true;
                            break;
                        }
                    }
                }
                if (!hit && !b.isBomb && b.worldY + b.height / 2 >= this.groundLevel) {
                    this.createEffect(b.worldX, this.groundLevel, 'groundBullet', b.color, 0.8);
                    hit = true;
                }
            }

            if (hit || b.remove || b.worldX < -20 || b.worldX > this.worldWidth + 20 || b.worldY < -20 || b.worldY > this.worldHeight + 20) {
                this.bullets.splice(i, 1);
            }
        }
    }

    _checkLevelCompletion() {
        if (this.gameOver || this.levelTransitionActive) return;
        let hostagesStillInBuildings = 0;
        for (const bldg of this.hostageBuildings) {
            hostagesStillInBuildings += (bldg.hostagesInside - bldg.hostagesReleased);
        }
        const remaining = this.hostages.length +
            this.helicopter.hostages.length +
            this.disembarkingHostages.length +
            hostagesStillInBuildings;

        if (remaining === 0) {
            if (this.hostagesRescuedThisLevel > 0) {
                this.advanceLevel();
            } else {
                this.triggerGameOver('Mission failed: No hostages rescued this level.');
            }
        }
    }

    advanceLevel() {
        if (this.levelTransitionActive) return;
        this.levelTransitionActive = true;
        const completedLevel = this.currentLevel;
        this.showLevelMessage(`Level ${completedLevel} Cleared! Proceeding...`, LEVEL_TRANSITION_FRAMES);
        this.levelTransitionTimer = LEVEL_TRANSITION_FRAMES;
    }

    step(keys = {}) {
        if (this.gameOver) return;
        this.gameFrame++;

        if (this.levelTransitionActive) {
            this.levelTransitionTimer--;
            if (this.levelMessageTimer > 0) this.levelMessageTimer--;
            this._updateEffects();
            if (this.levelTransitionTimer <= 0) {
                this.levelTransitionActive = false;
                this.initLevel(this.currentLevel + 1);
            }
            return;
        }

        this._updatePlayerHelicopter(keys);
        this.updateCamera();
        this._updateTank();
        this._updateEnemyChopper();
        this._updateHostages();
        this._updateBullets();
        this._checkCollisions();
        this._updateEffects();
        this._checkLevelCompletion();

        if (this.levelMessageTimer > 0) this.levelMessageTimer--;
        if (this.helicopter.health <= 0 && !this.gameOver) {
            this.triggerGameOver('Your helicopter was destroyed!');
        }
    }
}
